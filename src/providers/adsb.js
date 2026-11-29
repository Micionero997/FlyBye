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

// Cerca l'aereo su adsb.lol: per nominativo, poi per codice del transponder
// e per immatricolazione (le compagnie a volte usano nominativi diversi dal
// numero del volo, es. RYR96CK per FR9611).
async function position(fetchJson, flight, log = () => {}) {
  if (!flight) return null;
  const queries = [];
  if (flight.callsign) queries.push(`callsign/${encodeURIComponent(flight.callsign)}`);
  if (flight.hex) queries.push(`hex/${encodeURIComponent(String(flight.hex).toLowerCase())}`);
  if (flight.registration) queries.push(`reg/${encodeURIComponent(flight.registration)}`);
  for (const q of queries) {
    try {
      const json = await fetchJson(`https://api.adsb.lol/v2/${q}`);
      const ac = json && Array.isArray(json.ac) ? json.ac.find((a) => typeof a.lat === 'number') : null;
      if (ac) {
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
      log(`adsb.lol ${q}: nessun aereo`);
    } catch (err) {
      log(`adsb.lol ${q}: ${err.message}`);
    }
  }
  return null;
}

module.exports = { lookup, position };
