'use strict';

// Fonte principale: endpoint pubblici (non ufficiali) di Flightradar24.
// Non richiedono chiave e restituiscono orari programmati/reali/stimati,
// aeroporti con coordinate e, per i voli in corso, la traccia GPS.

const LIST_URL = 'https://api.flightradar24.com/common/v1/flight/list.json';
const DETAIL_URL = 'https://data-live.flightradar24.com/clickhandler/';
const DETAIL_URL_CLOUD = 'https://data-cloud.flightradar24.com/clickhandler/';
const FEED_URL = 'https://data-cloud.flightradar24.com/zones/fcgi/feed.js';

const HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  Referer: 'https://www.flightradar24.com/',
  Origin: 'https://www.flightradar24.com',
};

function airportFrom(a) {
  if (!a || !a.code) return null;
  const pos = a.position || {};
  return {
    name: a.name || '',
    city: (pos.region && pos.region.city) || '',
    country: (pos.country && pos.country.name) || '',
    iata: a.code.iata || '',
    icao: a.code.icao || '',
    lat: typeof pos.latitude === 'number' ? pos.latitude : null,
    lon: typeof pos.longitude === 'number' ? pos.longitude : null,
    timezone: (a.timezone && a.timezone.name) || null,
    terminal: (a.info && a.info.terminal) || null,
    gate: (a.info && a.info.gate) || null,
  };
}

const sec = (v) => (typeof v === 'number' && v > 0 ? v * 1000 : null);

function flightFrom(row) {
  const t = row.time || {};
  const sched = t.scheduled || {};
  const real = t.real || {};
  const est = t.estimated || {};
  const status = row.status || {};
  const generic = (status.generic && status.generic.status) || {};
  const ident = row.identification || {};
  const airline = row.airline || {};
  const aircraft = row.aircraft || {};
  return {
    source: 'Flightradar24',
    id: ident.id || null,
    number: (ident.number && ident.number.default) || null,
    callsign: ident.callsign || null,
    airline: airline.name || null,
    aircraft: (aircraft.model && aircraft.model.text) || null,
    registration: aircraft.registration || null,
    hex: aircraft.hex || null,
    origin: airportFrom(row.airport && row.airport.origin),
    destination: airportFrom(row.airport && row.airport.destination),
    times: {
      scheduledDeparture: sec(sched.departure),
      scheduledArrival: sec(sched.arrival),
      realDeparture: sec(real.departure),
      realArrival: sec(real.arrival),
      estimatedDeparture: sec(est.departure),
      estimatedArrival: sec(est.arrival) || sec(t.other && t.other.eta),
    },
    live: Boolean(status.live),
    statusText: status.text || null,
    statusType: generic.text || null, // scheduled, estimated, departed, landed, canceled...
  };
}

// Sceglie il volo più rilevante tra quelli restituiti (passati e futuri):
// quello in volo adesso, altrimenti il prossimo in partenza, altrimenti l'ultimo.
function pickFlight(rows, now = Date.now()) {
  const flights = rows.map(flightFrom).filter((f) => f.origin && f.destination);
  if (!flights.length) return null;
  const live = flights.find((f) => f.live);
  if (live) return live;
  const dep = (f) => f.times.realDeparture || f.times.estimatedDeparture || f.times.scheduledDeparture || 0;
  const arr = (f) => f.times.realArrival || f.times.estimatedArrival || f.times.scheduledArrival || 0;
  // Volo partito ma non ancora atterrato (es. stato non ancora aggiornato).
  const airborne = flights.find((f) => f.times.realDeparture && !f.times.realArrival && arr(f) > now - 3600e3);
  if (airborne) return airborne;
  // Prossimo volo: non ancora atterrato e con l'arrivo non già passato da più
  // di un'ora (così un volo in ritardo senza nuova stima di partenza non viene
  // scavalcato da quello del giorno dopo).
  const upcoming = flights
    .filter((f) => (arr(f) || dep(f)) >= now - 3600e3 && !f.times.realArrival)
    .sort((a, b) => dep(a) - dep(b));
  if (upcoming.length) return upcoming[0];
  return flights.sort((a, b) => dep(b) - dep(a))[0];
}

async function lookup(fetchJson, code) {
  const url = `${LIST_URL}?query=${encodeURIComponent(code)}&fetchBy=flight&page=1&limit=25`;
  const json = await fetchJson(url, HEADERS);
  const rows = json && json.result && json.result.response && json.result.response.data;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return pickFlight(rows);
}

// Traccia completa dal dettaglio del volo.
async function positionFromDetail(fetchJson, flight) {
  if (!flight || !flight.id) return null;
  const q = `?version=1.5&flight=${encodeURIComponent(flight.id)}`;
  let json;
  try {
    json = await fetchJson(DETAIL_URL + q, HEADERS);
  } catch {
    json = await fetchJson(DETAIL_URL_CLOUD + q, HEADERS);
  }
  const trail = (json && json.trail) || [];
  if (!trail.length) return null;
  const last = trail[0];
  return {
    lat: last.lat,
    lon: last.lng,
    altitudeFt: last.alt,
    speedKts: last.spd,
    heading: last.hd,
    timestamp: last.ts ? last.ts * 1000 : Date.now(),
    trail: trail
      .slice()
      .reverse()
      .map((p) => [p.lat, p.lng]),
  };
}

// Posizione dal feed della mappa live, filtrato per numero di volo e nominativo.
// Ogni aereo è un array: [hex, lat, lon, rotta, quota, velocità, ..., numero volo (13), ..., nominativo (16)].
async function positionFromFeed(fetchJson, flight) {
  const filters = [];
  if (flight.number) filters.push(`flight=${encodeURIComponent(flight.number)}`);
  if (flight.callsign) filters.push(`callsign=${encodeURIComponent(flight.callsign)}`);
  if (!filters.length) return null;
  const json = await fetchJson(
    `${FEED_URL}?${filters.join('&')}&faa=1&satellite=1&mlat=1&flarm=1&adsb=1&gnd=1&air=1&vehicles=0&estimated=1&maxage=14400&gliders=0&stats=0`,
    HEADERS,
  );
  if (!json || typeof json !== 'object') return null;
  const rows = Object.entries(json).filter(([, v]) => Array.isArray(v) && typeof v[1] === 'number');
  if (!rows.length) return null;
  const pick = rows.find(([id]) => id === flight.id) || rows[0];
  const v = pick[1];
  return {
    lat: v[1],
    lon: v[2],
    altitudeFt: typeof v[4] === 'number' ? v[4] : null,
    speedKts: typeof v[5] === 'number' ? v[5] : null,
    heading: typeof v[3] === 'number' ? v[3] : null,
    timestamp: typeof v[10] === 'number' ? v[10] * 1000 : Date.now(),
    trail: null,
  };
}

async function position(fetchJson, flight, log = () => {}) {
  if (!flight) return null;
  try {
    const pos = await positionFromDetail(fetchJson, flight);
    if (pos) return pos;
    log('fr24 detail: nessuna traccia');
  } catch (err) {
    log(`fr24 detail: ${err.message}`);
  }
  try {
    const pos = await positionFromFeed(fetchJson, flight);
    if (pos) return pos;
    log('fr24 feed: nessun aereo');
  } catch (err) {
    log(`fr24 feed: ${err.message}`);
  }
  return null;
}

module.exports = { lookup, position, pickFlight, flightFrom, positionFromFeed };
