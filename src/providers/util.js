'use strict';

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

module.exports = { haversineKm, normalizeCode, splitCode };
