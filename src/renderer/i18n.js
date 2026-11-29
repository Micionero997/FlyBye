'use strict';

// Testi dell'interfaccia in italiano e inglese. La lingua segue quella del
// sistema: italiano se il PC è in italiano, altrimenti inglese.
(function (root) {
  const STRINGS = {
    it: {
      placeholder: 'Codice volo, es. AZ610',
      search: 'Cerca',
      close: 'Chiudi',
      minimize: 'Riduci a icona',
      pinOn: 'Sempre in primo piano: attivo',
      pinOff: 'Sempre in primo piano: disattivato',
      departure: 'Partenza',
      arrival: 'Arrivo',
      duration: 'Durata',
      searching: 'Cerco il volo…',
      mapSoon: "L'aereo comparirà sulla mappa appena decolla.",
      noAdsb: 'Nessun segnale ADS-B: il volo non è ancora partito o è fuori copertura.',
      noPosition: "Posizione dell'aereo non disponibile al momento: riprovo ogni 15 secondi.",
      remaining: 'mancano {d}',
      estimated: 'stimata',
      scheduled: 'prev. {t}',
      localTime: 'ora di {city}',
      footer: 'Dati: {src} · aggiornato alle {t}',
      sCanceled: 'Cancellato',
      sLanded: 'Atterrato',
      sInFlight: 'In volo',
      sOnGround: 'In partenza',
      onGround: 'A terra',
      sDiverted: 'Dirottato',
      sDelayed: 'In ritardo',
      sScheduled: 'Programmato',
      sRoute: 'Rotta trovata',
      nCanceledTitle: '{code} cancellato',
      nCanceledBody: 'Il volo {route} risulta cancellato.',
      nDivertedTitle: '{code} dirottato',
      nDivertedBody: 'Il volo {route} è stato dirottato.',
      nDelayTitle: '{code} in ritardo di {d}',
      nDep: 'partenza {a} invece di {b}',
      nArr: 'arrivo {a} invece di {b}',
      nUpdated: 'orari aggiornati',
      eEmpty: 'Inserisci un codice volo, ad esempio AZ610.',
      eUnreachable: 'Nessuna fonte dati raggiungibile. Controlla la connessione.',
      eNotFound: 'Volo {code} non trovato.',
    },
    en: {
      placeholder: 'Flight number, e.g. AZ610',
      search: 'Search',
      close: 'Close',
      minimize: 'Minimize',
      pinOn: 'Always on top: on',
      pinOff: 'Always on top: off',
      departure: 'Departure',
      arrival: 'Arrival',
      duration: 'Duration',
      searching: 'Looking up the flight…',
      mapSoon: 'The plane will appear on the map as soon as it takes off.',
      noAdsb: 'No ADS-B signal: the flight has not departed yet or is out of coverage.',
      noPosition: 'Aircraft position not available right now: retrying every 15 seconds.',
      remaining: '{d} left',
      estimated: 'estimated',
      scheduled: 'sched. {t}',
      localTime: '{city} time',
      footer: 'Data: {src} · updated at {t}',
      sCanceled: 'Canceled',
      sLanded: 'Landed',
      sInFlight: 'In flight',
      sOnGround: 'Departing',
      onGround: 'On ground',
      sDiverted: 'Diverted',
      sDelayed: 'Delayed',
      sScheduled: 'Scheduled',
      sRoute: 'Route found',
      nCanceledTitle: '{code} canceled',
      nCanceledBody: 'Flight {route} has been canceled.',
      nDivertedTitle: '{code} diverted',
      nDivertedBody: 'Flight {route} has been diverted.',
      nDelayTitle: '{code} delayed by {d}',
      nDep: 'departs {a} instead of {b}',
      nArr: 'arrives {a} instead of {b}',
      nUpdated: 'times updated',
      eEmpty: 'Enter a flight number, for example AZ610.',
      eUnreachable: 'No data source reachable. Check your connection.',
      eNotFound: 'Flight {code} not found.',
    },
  };

  let lang = 'it';
  let locale = 'it-IT';

  function setLanguage(tag) {
    const t = String(tag || '').toLowerCase();
    lang = t.startsWith('it') ? 'it' : 'en';
    locale = lang === 'it' ? 'it-IT' : tag || 'en-GB';
  }

  function t(key, vars) {
    const s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.it[key] || key;
    return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : '')) : s;
  }

  const api = { t, setLanguage, getLang: () => lang, getLocale: () => locale, STRINGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlyI18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
