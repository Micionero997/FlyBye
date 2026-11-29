'use strict';

const tzlookup = require('@photostructure/tz-lookup');

// Distanza ortodromica in km tra due coordinate.
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Normalizza il codice volo inserito dall'utente: "az 610" -> "AZ610".
function normalizeCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

// Separa prefisso compagnia e numero: "AZ610" -> { prefix: "AZ", number: "610" }.
function splitCode(code) {
  const m = /^([A-Z0-9]{2,3}?)(\d{1,4}[A-Z]?)$/.exec(code);
  if (!m) return null;
  return { prefix: m[1], number: m[2] };
}

function validZone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Ogni aeroporto deve avere il suo fuso orario (es. Europe/Dublin): se la fonte
// non lo fornisce, o ne fornisce uno non valido, lo ricaviamo dalle coordinate.
// Senza fuso gli orari verrebbero mostrati nell'ora del PC.
function fixTimezones(flight) {
  for (const ap of [flight && flight.origin, flight && flight.destination]) {
    if (!ap || validZone(ap.timezone)) continue;
    ap.timezone = null;
    if (typeof ap.lat === 'number' && typeof ap.lon === 'number') {
      try {
        ap.timezone = tzlookup(ap.lat, ap.lon);
      } catch {
        /* resta null */
      }
    }
  }
  return flight;
}

module.exports = { haversineKm, normalizeCode, splitCode, fixTimezones, validZone };
