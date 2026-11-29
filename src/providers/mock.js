'use strict';

// Dati finti per provare il widget senza rete: `npm run demo`.
// Il volo è partito da Roma 50 minuti fa e sta andando a Londra.

const FCO = {
  name: 'Roma Fiumicino', city: 'Roma', country: 'Italy', iata: 'FCO', icao: 'LIRF',
  lat: 41.8003, lon: 12.2389, timezone: 'Europe/Rome', terminal: '1', gate: 'B14',
};
const LHR = {
  name: 'London Heathrow', city: 'Londra', country: 'United Kingdom', iata: 'LHR', icao: 'EGLL',
  lat: 51.47, lon: -0.4543, timezone: 'Europe/London', terminal: '2', gate: null,
};

const DURATION = 2.5 * 3600e3;
const start = Date.now() - 50 * 60e3;

async function lookup(code) {
  return {
    source: 'Demo',
    id: 'demo',
    number: code,
    callsign: 'ITY' + code.replace(/^\D+/, ''),
    airline: 'ITA Airways',
    aircraft: 'Airbus A320neo',
    registration: 'EI-DTA',
    origin: FCO,
    destination: LHR,
    times: {
      scheduledDeparture: start - 10 * 60e3,
      scheduledArrival: start - 10 * 60e3 + DURATION,
      realDeparture: start,
      realArrival: null,
      estimatedDeparture: null,
      estimatedArrival: start + DURATION,
    },
    live: true,
    statusText: 'In volo',
    statusType: 'departed',
  };
}

function pointAt(f) {
  return [FCO.lat + (LHR.lat - FCO.lat) * f, FCO.lon + (LHR.lon - FCO.lon) * f];
}

async function position() {
  const f = Math.min(1, (Date.now() - start) / DURATION);
  const [lat, lon] = pointAt(f);
  const trail = [];
  for (let i = 0; i <= 20; i++) trail.push(pointAt((f * i) / 20));
  return { lat, lon, altitudeFt: 36000, speedKts: 452, heading: 315, timestamp: Date.now(), trail };
}

module.exports = { lookup: (_fetch, code) => lookup(code), position };
