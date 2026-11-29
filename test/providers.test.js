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
