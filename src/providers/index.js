'use strict';

const fr24 = require('./fr24');
const adsb = require('./adsb');
const mock = require('./mock');
const { normalizeCode, fixTimezones } = require('./util');

const PROVIDERS = { fr24, adsb, mock };

// Cerca il volo: prima Flightradar24, poi la fonte aperta di riserva.
async function lookupFlight(fetchJson, rawCode, { useMock = false } = {}) {
  const code = normalizeCode(rawCode);
  if (!code) throw new Error('Inserisci un codice volo, ad esempio AZ610.');
  if (useMock) return { provider: 'mock', flight: fixTimezones(await mock.lookup(null, code)) };

  const errors = [];
  for (const name of ['fr24', 'adsb']) {
    try {
      const flight = await PROVIDERS[name].lookup(fetchJson, code);
      if (flight) return { provider: name, flight: fixTimezones(flight) };
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
    }
  }
  if (errors.length === 2) {
    throw new Error('Nessuna fonte dati raggiungibile. Controlla la connessione.');
  }
  throw new Error(`Volo ${code} non trovato.`);
}

async function flightPosition(fetchJson, provider, flight) {
  const p = PROVIDERS[provider];
  if (!p) return null;
  try {
    const pos = await p.position(fetchJson, flight);
    if (pos || provider !== 'fr24') return pos;
  } catch (err) {
    if (provider !== 'fr24') throw err;
  }
  // Se Flightradar24 non dà la posizione, prova con i dati ADS-B aperti.
  return adsb.position(fetchJson, flight).catch(() => null);
}

module.exports = { lookupFlight, flightPosition };
