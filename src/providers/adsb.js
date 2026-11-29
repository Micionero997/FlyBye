'use strict';

// Fonte di riserva, completamente aperta e senza chiave:
//  - adsbdb.com  -> rotta del volo (aeroporto di partenza e arrivo) dal nominativo
//  - adsb.lol    -> posizione ADS-B in tempo reale dal nominativo ICAO
// Non fornisce orari: la durata viene stimata dalla distanza.

const { haversineKm } = require('./util');

function airportFrom(a) {
  if (!a) return null;
  return {
    name: a.name || '',
    city: a.municipality || '',
    country: a.country_name || '',
    iata: a.iata_code || '',
    icao: a.icao_code || '',
    lat: typeof a.latitude === 'number' ? a.latitude : null,
    lon: typeof a.longitude === 'number' ? a.longitude : null,
    timezone: null,
    terminal: null,
    gate: null,
  };
}

async function lookup(fetchJson, code) {
  const json = await fetchJson(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(code)}`);
  const route = json && json.response && json.response.flightroute;
  if (!route || !route.origin || !route.destination) return null;
  const origin = airportFrom(route.origin);
  const destination = airportFrom(route.destination);
  let estimatedDurationMs = null;
  if (origin.lat != null && destination.lat != null) {
    const km = haversineKm(origin.lat, origin.lon, destination.lat, destination.lon);
    // Velocità di crociera media ~800 km/h + 30 minuti tra rullaggio, salita e discesa.
    estimatedDurationMs = Math.round((km / 800 + 0.5) * 3600e3);
  }
  return {
    source: 'adsbdb + adsb.lol',
    id: null,
    number: route.callsign_iata || code,
    callsign: route.callsign_icao || route.callsign || code,
    airline: (route.airline && route.airline.name) || null,
    aircraft: null,
    registration: null,
    origin,
    destination,
    times: {
      scheduledDeparture: null,
      scheduledArrival: null,
      realDeparture: null,
      realArrival: null,
      estimatedDeparture: null,
      estimatedArrival: null,
    },
    estimatedDurationMs,
    live: false,
    statusText: null,
    statusType: null,
  };
}

async function position(fetchJson, flight) {
  const callsign = flight && flight.callsign;
  if (!callsign) return null;
  const json = await fetchJson(`https://api.adsb.lol/v2/callsign/${encodeURIComponent(callsign)}`);
  const ac = json && Array.isArray(json.ac) ? json.ac.find((a) => typeof a.lat === 'number') : null;
  if (!ac) return null;
  return {
    lat: ac.lat,
    lon: ac.lon,
    altitudeFt: typeof ac.alt_baro === 'number' ? ac.alt_baro : null,
    speedKts: typeof ac.gs === 'number' ? Math.round(ac.gs) : null,
    heading: typeof ac.track === 'number' ? ac.track : null,
    timestamp: Date.now(),
    trail: null,
  };
}

module.exports = { lookup, position };
