'use strict';

const fr24 = require('./fr24');
const adsb = require('./adsb');
const mock = require('./mock');
const { normalizeCode, fixTimezones } = require('./util');

const PROVIDERS = { fr24, adsb, mock };

// Errore con un codice, così l'interfaccia lo mostra nella lingua giusta.
function coded(code, message, vars) {
  const err = new Error(message);
  err.code = code;
  err.vars = vars || null;
  return err;
}

// Cerca il volo: prima Flightradar24, poi la fonte aperta di riserva.
async function lookupFlight(fetchJson, rawCode, { useMock = false } = {}) {
  const code = normalizeCode(rawCode);
  if (!code) throw coded('eEmpty', 'Inserisci un codice volo, ad esempio AZ610.');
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
    throw coded('eUnreachable', 'Nessuna fonte dati raggiungibile. Controlla la connessione.');
  }
  throw coded('eNotFound', `Volo ${code} non trovato.`, { code });
}

async function flightPosition(fetchJson, provider, flight, log = () => {}) {
  const p = PROVIDERS[provider];
  if (!p) return null;
  if (provider === 'mock') return p.position(fetchJson, flight);
  const pos = await p.position(fetchJson, flight, log).catch((err) => {
    log(`${provider}: ${err.message}`);
    return null;
  });
  if (pos || provider === 'adsb') return pos;
  // Se Flightradar24 non dà la posizione, prova con i dati ADS-B aperti.
  return adsb.position(fetchJson, flight, log).catch(() => null);
}

module.exports = { lookupFlight, flightPosition };
