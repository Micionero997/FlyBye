'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fr24 = require('../src/providers/fr24');
const adsb = require('../src/providers/adsb');
const { lookupFlight } = require('../src/providers');
const { normalizeCode } = require('../src/providers/util');
const { summarize, fmtDuration, statusLabel } = require('../src/renderer/format');

const ap = (iata, lat, lon, tz) => ({
  name: iata + ' Airport', code: { iata, icao: 'X' + iata },
  position: { latitude: lat, longitude: lon, region: { city: iata + ' City' }, country: { name: 'C' } },
  timezone: { name: tz }, info: { gate: 'A1' },
});
const row = (id, dep, arr, opts = {}) => ({
  identification: { id, number: { default: 'AZ610' }, callsign: 'ITY610' },
  status: { live: !!opts.live, text: 'x', generic: { status: { text: opts.status || 'scheduled' } } },
  airline: { name: 'ITA Airways' }, aircraft: { model: { text: 'A359' } },
  airport: { origin: ap('FCO', 41.8, 12.24, 'Europe/Rome'), destination: ap('JFK', 40.64, -73.78, 'America/New_York') },
  time: { scheduled: { departure: dep, arrival: arr }, real: { departure: opts.realDep || null, arrival: opts.realArr || null }, estimated: {}, other: {} },
});

test('normalizza il codice volo', () => {
  assert.strictEqual(normalizeCode(' az-610 '), 'AZ610');
});

test('fr24: preferisce il volo in corso', () => {
  const now = Date.now() / 1000;
  const f = fr24.pickFlight([
    row('future', now + 86400, now + 86400 + 32400),
    row('live', now - 3600, now + 28800, { live: true, realDep: now - 3500 }),
    row('past', now - 86400, now - 86400 + 32400, { realDep: 1, realArr: 2 }),
  ]);
  assert.strictEqual(f.id, 'live');
  assert.strictEqual(f.origin.iata, 'FCO');
  assert.strictEqual(f.destination.timezone, 'America/New_York');
});

test('fr24: altrimenti il prossimo in partenza', () => {
  const now = Date.now() / 1000;
  const f = fr24.pickFlight([
    row('later', now + 2 * 86400, now + 2 * 86400 + 1000),
    row('next', now + 3600, now + 7200),
    row('past', now - 86400, now - 80000, { realDep: now - 86400, realArr: now - 80000 }),
  ]);
  assert.strictEqual(f.id, 'next');
});

test('lookup usa la fonte di riserva se Flightradar24 fallisce', async () => {
  const fetchJson = async (url) => {
    if (url.includes('flightradar24')) throw new Error('HTTP 403');
    return { response: { flightroute: {
      callsign: 'ITY610', callsign_icao: 'ITY610', callsign_iata: 'AZ610', airline: { name: 'ITA' },
      origin: { name: 'Fiumicino', iata_code: 'FCO', icao_code: 'LIRF', latitude: 41.8, longitude: 12.24, municipality: 'Rome' },
      destination: { name: 'JFK', iata_code: 'JFK', icao_code: 'KJFK', latitude: 40.64, longitude: -73.78, municipality: 'New York' },
    } } };
  };
  const res = await lookupFlight(fetchJson, 'az610');
  assert.strictEqual(res.provider, 'adsb');
  assert.strictEqual(res.flight.callsign, 'ITY610');
  assert.ok(res.flight.estimatedDurationMs > 8 * 3600e3 && res.flight.estimatedDurationMs < 11 * 3600e3);
});

test('lookup: errore se nessuna fonte risponde', async () => {
  await assert.rejects(lookupFlight(async () => { throw new Error('down'); }, 'AZ610'), /Nessuna fonte/);
});

test('adsb.position legge la posizione', async () => {
  const pos = await adsb.position(async () => ({ ac: [{ lat: 45, lon: 9, alt_baro: 35000, gs: 450, track: 300 }] }), { callsign: 'ITY610' });
  assert.deepStrictEqual([pos.lat, pos.lon, pos.heading], [45, 9, 300]);
});

test('summarize: durata, avanzamento e stato', () => {
  const now = Date.UTC(2026, 0, 1, 12);
  const f = { live: true, times: { scheduledDeparture: now - 3600e3, scheduledArrival: now + 3600e3, realDeparture: now - 3600e3 } };
  const s = summarize(f, now);
  assert.strictEqual(s.duration, 2 * 3600e3);
  assert.strictEqual(Math.round(s.progress * 100), 50);
  assert.strictEqual(statusLabel(f, s).text, 'In volo');
  assert.strictEqual(fmtDuration(s.duration), '2 h');
  assert.strictEqual(fmtDuration(150 * 60e3), '2 h 30 min');
});

test('delayAlert: avvisa a 15 minuti e poi ogni 15 in più', () => {
  const { delayAlert } = require('../src/renderer/format');
  const now = Date.UTC(2026, 0, 1, 12);
  const mk = (delayMin) => ({
    id: 'x', number: 'FR9611',
    origin: { iata: 'DUB', timezone: 'Europe/Dublin' }, destination: { iata: 'FCO', timezone: 'Europe/Rome' },
    times: { scheduledDeparture: now, scheduledArrival: now + 3 * 3600e3, estimatedDeparture: now + delayMin * 60e3, estimatedArrival: now + 3 * 3600e3 + delayMin * 60e3 },
  });
  const alert = (d, last) => delayAlert(mk(d), summarize(mk(d), now - 3600e3), last);
  assert.strictEqual(alert(10), null);
  const a = alert(20);
  assert.strictEqual(a.level, 1);
  assert.match(a.title, /FR9611 in ritardo di 20 min/);
  assert.match(a.body, /DUB → FCO/);
  assert.strictEqual(alert(25, 1), null);
  assert.strictEqual(alert(31, 1).level, 2);
  const canceled = { ...mk(0), statusType: 'canceled' };
  assert.strictEqual(delayAlert(canceled, summarize(canceled, now), undefined).level, 'canceled');
  assert.strictEqual(delayAlert(canceled, summarize(canceled, now), 'canceled'), null);
});

test('fixTimezones ricava il fuso dalle coordinate se manca o non è valido', () => {
  const { fixTimezones } = require('../src/providers/util');
  const f = fixTimezones({
    origin: { iata: 'DUB', lat: 53.4213, lon: -6.2701, timezone: null },
    destination: { iata: 'FCO', lat: 41.8003, lon: 12.2389, timezone: 'Non/Esiste' },
  });
  assert.strictEqual(f.origin.timezone, 'Europe/Dublin');
  assert.strictEqual(f.destination.timezone, 'Europe/Rome');
  const kept = fixTimezones({ origin: { lat: 0, lon: 0, timezone: 'Europe/Dublin' }, destination: null });
  assert.strictEqual(kept.origin.timezone, 'Europe/Dublin');
});

test('orari nel fuso dell\'aeroporto, durata in UTC', () => {
  const { fmtTime } = require('../src/renderer/format');
  // 18:50 UTC del 29 novembre: 18:50 a Dublino, 19:50 a Roma.
  const dep = Date.UTC(2026, 10, 29, 18, 50);
  const arr = Date.UTC(2026, 10, 29, 21, 50);
  assert.strictEqual(fmtTime(dep, 'Europe/Dublin'), '18:50');
  assert.strictEqual(fmtTime(dep, 'Europe/Rome'), '19:50');
  assert.strictEqual(fmtTime(arr, 'Europe/Rome'), '22:50');
  const s = summarize({ times: { scheduledDeparture: dep, scheduledArrival: arr } }, dep - 3600e3);
  assert.strictEqual(fmtDuration(s.duration), '3 h');
});

test('interfaccia in inglese e nomi locali delle città', () => {
  const I18N = require('../src/renderer/i18n');
  const { localCity } = require('../src/renderer/cities');
  const { statusLabel } = require('../src/renderer/format');
  try {
    I18N.setLanguage('en-US');
    assert.strictEqual(I18N.t('remaining', { d: '1 h' }), '1 h left');
    assert.strictEqual(statusLabel({}, { departed: true }).text, 'In flight');
    I18N.setLanguage('it-IT');
    assert.strictEqual(statusLabel({}, { departed: true }).text, 'In volo');
  } finally {
    I18N.setLanguage('it-IT');
  }
  assert.strictEqual(localCity('Rome'), 'Roma');
  assert.strictEqual(localCity('Munich'), 'München');
  assert.strictEqual(localCity('Dublin'), 'Dublin');
});

test('arrivo: quello della fonte, così com\'è (reale, poi stimato, poi previsto)', () => {
  const dep = Date.UTC(2026, 10, 29, 18, 50);
  const arr = Date.UTC(2026, 10, 29, 21, 50);
  const late = dep + 40 * 60e3;
  // Partenza in ritardo, nessuna stima di arrivo: resta l'arrivo previsto.
  const f = { times: { scheduledDeparture: dep, scheduledArrival: arr, estimatedDeparture: late } };
  const s = summarize(f, dep - 3600e3);
  assert.strictEqual(s.dep, late);
  assert.strictEqual(s.arr, arr);
  assert.strictEqual(fmtDuration(s.duration), '3 h');
  // Stima di arrivo della fonte: usata senza correzioni.
  const g = { times: { ...f.times, estimatedArrival: arr + 25 * 60e3 } };
  assert.strictEqual(summarize(g, dep).arr, arr + 25 * 60e3);
  assert.strictEqual(Math.round(summarize(g, dep).arrDelay / 60e3), 25);
  // Anche se più corta del previsto (caso FR9611: stima 22:15Z).
  const rd = Date.UTC(2026, 10, 29, 20, 25);
  const k = { live: true, times: { scheduledDeparture: Date.UTC(2026, 10, 29, 19, 50), scheduledArrival: Date.UTC(2026, 10, 29, 22, 50), realDeparture: rd, estimatedArrival: Date.UTC(2026, 10, 29, 22, 15) } };
  const sk = summarize(k, rd + 60e3);
  assert.strictEqual(sk.arr, Date.UTC(2026, 10, 29, 22, 15));
  assert.strictEqual(fmtDuration(sk.duration), '3 h');
  // L'arrivo reale vince su tutto.
  const r = { times: { ...k.times, realArrival: Date.UTC(2026, 10, 29, 22, 41) } };
  assert.strictEqual(summarize(r, rd + 4 * 3600e3).arr, Date.UTC(2026, 10, 29, 22, 41));
  assert.strictEqual(statusLabel(r, summarize(r, rd + 4 * 3600e3)).text, 'Atterrato');
});

test('stati: cancellato, dirottato, atterrato', () => {
  const now = Date.UTC(2026, 10, 29, 12);
  const base = { scheduledDeparture: now - 3600e3, scheduledArrival: now + 3600e3 };
  const c = { statusType: 'canceled', times: base };
  const sc = summarize(c, now);
  assert.strictEqual(statusLabel(c, sc).text, 'Cancellato');
  assert.strictEqual(sc.departed, false);
  // Dirottato: partito, ma lo stato mostrato è "dirottato".
  const d = { statusType: 'diverted', live: true, times: { ...base, realDeparture: now - 3500e3 } };
  assert.strictEqual(statusLabel(d, summarize(d, now)).text, 'Dirottato');
  const l = { statusType: 'landed', times: { ...base, realDeparture: now - 3500e3 } };
  const sl = summarize(l, now);
  assert.strictEqual(sl.landed, true);
  assert.strictEqual(sl.progress, 1);
  assert.strictEqual(sl.remaining, null);
});

test('in volo oltre l\'orario di arrivo stimato: il tempo che manca è zero, non negativo', () => {
  const now = Date.UTC(2026, 10, 29, 23);
  const f = { live: true, times: { scheduledDeparture: now - 4 * 3600e3, scheduledArrival: now - 3600e3, realDeparture: now - 4 * 3600e3, estimatedArrival: now - 10 * 60e3 } };
  const s = summarize(f, now);
  assert.strictEqual(s.remaining, 0);
  assert.strictEqual(s.progress, 1);
});

test('fr24: volo in ritardo senza nuova stima non viene scavalcato da quello del giorno dopo', () => {
  const now = Date.now() / 1000;
  const f = fr24.pickFlight([
    row('tomorrow', now + 86400 - 7200, now + 86400 + 3600),
    row('today', now - 7200, now + 3600),
  ], now * 1000);
  assert.strictEqual(f.id, 'today');
});

test('fr24: volo notturno, arrivo il giorno dopo', () => {
  const dep = Date.UTC(2026, 10, 29, 22, 30) / 1000;
  const f = fr24.flightFrom(row('n', dep, dep + 9 * 3600));
  const s = summarize(f, dep * 1000 - 3600e3);
  assert.strictEqual(fmtDuration(s.duration), '9 h');
  assert.ok(s.arr > s.dep);
});

test('fr24: posizione dal feed se il dettaglio non ha la traccia', async () => {
  const fetchJson = async (url) => {
    if (url.includes('clickhandler')) return { trail: [] };
    if (url.includes('feed.js')) {
      assert.match(url, /flight=FR9611/);
      return { full_count: 1, version: 4, '3a1b2c': ['4CA123', 50.1, -2.5, 120, 37000, 450, '1234', 'T', 'B38M', 'EI-IHA', 1764446000, 'DUB', 'FCO', 'FR9611', 0, 0, 'RYR96CK'] };
    }
    throw new Error('url inattesa ' + url);
  };
  const pos = await fr24.position(fetchJson, { id: '3a1b2c', number: 'FR9611', callsign: 'RYR96CK' });
  assert.deepStrictEqual([pos.lat, pos.lon, pos.heading, pos.altitudeFt], [50.1, -2.5, 120, 37000]);
});

test('adsb: cerca anche per immatricolazione se il nominativo non trova nulla', async () => {
  const seen = [];
  const fetchJson = async (url) => {
    seen.push(url);
    return url.includes('/reg/') ? { ac: [{ lat: 48, lon: 3, track: 140 }] } : { ac: [] };
  };
  const pos = await adsb.position(fetchJson, { callsign: 'RYR9611', registration: 'EI-IHA' });
  assert.strictEqual(pos.lat, 48);
  assert.ok(seen[0].includes('/callsign/RYR9611') && seen[1].includes('/reg/EI-IHA'));
});

test('live ma senza decollo reale: in partenza, non in volo', () => {
  const now = Date.UTC(2026, 10, 29, 20, 10);
  const f = { live: true, times: { scheduledDeparture: now - 20 * 60e3, scheduledArrival: now + 160 * 60e3, estimatedDeparture: now - 6 * 60e3 } };
  let s = summarize(f, now);
  assert.strictEqual(s.departed, false);
  assert.strictEqual(s.onGround, true);
  assert.strictEqual(statusLabel(f, s).text, 'In partenza');
  assert.strictEqual(s.remaining, null);
  f.airborne = true;
  s = summarize(f, now);
  assert.strictEqual(statusLabel(f, s).text, 'In volo');
});
