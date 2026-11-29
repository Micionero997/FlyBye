'use strict';

// Funzioni di formattazione, condivise tra interfaccia e test.
(function (root) {
  const I18N = typeof module !== 'undefined' && module.exports ? require('./i18n') : root.FlyI18n;
  const t_ = I18N.t;
  const loc = () => I18N.getLocale();

  function fmtTime(ms, timeZone) {
    if (!ms) return '—';
    const opts = { hour: I18N.getLang() === 'it' ? '2-digit' : 'numeric', minute: '2-digit' };
    try {
      return new Intl.DateTimeFormat(loc(), { ...opts, timeZone: timeZone || undefined }).format(ms);
    } catch {
      return new Intl.DateTimeFormat(loc(), opts).format(ms);
    }
  }

  function fmtDay(ms, timeZone) {
    if (!ms) return '';
    const opts = { day: 'numeric', month: 'short' };
    try {
      return new Intl.DateTimeFormat(loc(), { ...opts, timeZone: timeZone || undefined }).format(ms);
    } catch {
      return new Intl.DateTimeFormat(loc(), opts).format(ms);
    }
  }

  function fmtDuration(ms) {
    if (ms == null || !isFinite(ms) || ms <= 0) return '—';
    const totalMin = Math.round(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }

  // Calcola orari "migliori" disponibili, durata e avanzamento del volo.
  function summarize(flight, now) {
    now = now || Date.now();
    const t = flight.times || {};
    const dep = t.realDeparture || t.estimatedDeparture || t.scheduledDeparture || null;
    const schedDuration =
      t.scheduledDeparture && t.scheduledArrival ? t.scheduledArrival - t.scheduledDeparture : null;

    // Arrivo: quello reale, poi la stima della fonte. Prima del decollo le fonti
    // spesso lasciano l'arrivo previsto anche se la partenza slitta: in quel caso
    // (stima mancante, o più vicina alla partenza della durata prevista) l'arrivo
    // si sposta in avanti dello stesso ritardo della partenza.
    let arr = t.realArrival || null;
    if (!arr) {
      const est = t.estimatedArrival || null;
      const projected = dep && schedDuration ? dep + schedDuration : null;
      // Stima non credibile: prima del decollo se è più vicina alla partenza della
      // durata prevista (meno 10 minuti); dopo il decollo se implica un volo più
      // corto del 75% del previsto (succede appena decollati, quando la stima
      // della fonte non è ancora aggiornata).
      const staleEstimate =
        est && projected && schedDuration &&
        (t.realDeparture
          ? est - dep < schedDuration * 0.75
          : est < projected - 10 * 60e3);
      arr = (staleEstimate ? projected : est) || projected || t.scheduledArrival || null;
    }

    let duration = null;
    let durationEstimated = false;
    // La durata mostrata è quella prevista dalla compagnia (da gate a gate):
    // non cambia con i ritardi. Gli orari reali e stimati spostano solo gli
    // orari di partenza e arrivo e il tempo che manca.
    if (schedDuration) duration = schedDuration;
    else if (dep && arr && arr > dep) duration = arr - dep;
    else if (flight.estimatedDurationMs) {
      duration = flight.estimatedDurationMs;
      durationEstimated = true;
    }

    const landed = Boolean(t.realArrival) || flight.statusType === 'landed';
    const canceled = flight.statusType === 'canceled';
    // "Partito" solo se c'è il decollo reale, o se la posizione dice che vola.
    // Il segnale live da solo non basta: c'è anche mentre l'aereo è al gate o rulla.
    const departed = !landed && !canceled &&
      (Boolean(t.realDeparture) || flight.statusType === 'departed' || Boolean(flight.airborne));
    const onGround = !departed && !landed && !canceled && Boolean(flight.live);

    let progress = 0;
    if (landed) progress = 1;
    else if (departed && dep && arr && arr > dep) progress = Math.max(0, Math.min(1, (now - dep) / (arr - dep)));

    const remaining = departed && arr ? Math.max(0, arr - now) : null;
    const depDelay = t.scheduledDeparture && dep ? dep - t.scheduledDeparture : 0;
    const arrDelay = t.scheduledArrival && arr ? arr - t.scheduledArrival : 0;

    return { dep, arr, duration, durationEstimated, departed, onGround, landed, canceled, progress, remaining, depDelay, arrDelay };
  }

  function statusLabel(flight, s) {
    if (s.canceled) return { text: t_('sCanceled'), tone: 'red' };
    if (s.landed) return { text: t_('sLanded'), tone: 'blue' };
    if (s.departed) return { text: t_('sInFlight'), tone: 'green' };
    if (s.onGround) return { text: t_('sOnGround'), tone: s.depDelay > 15 * 60e3 ? 'orange' : 'blue' };
    if (flight.statusType === 'diverted') return { text: t_('sDiverted'), tone: 'red' };
    if (s.depDelay > 15 * 60e3) return { text: t_('sDelayed'), tone: 'orange' };
    if (s.dep) return { text: t_('sScheduled'), tone: 'gray' };
    return { text: t_('sRoute'), tone: 'gray' };
  }

  // Decide se avvisare per un ritardo. Avvisa la prima volta che il ritardo
  // supera i 15 minuti e poi ogni volta che cresce di altri 15 minuti.
  // `last` è il livello già notificato per questo volo (o undefined).
  function delayAlert(flight, s, last) {
    const t = flight.times || {};
    const key = flight.id || `${flight.number}-${t.scheduledDeparture || ''}`;
    const code = flight.number || flight.callsign || '';
    const route = `${(flight.origin && (flight.origin.iata || flight.origin.icao)) || ''} → ${(flight.destination && (flight.destination.iata || flight.destination.icao)) || ''}`;
    if (s.canceled) {
      if (last === 'canceled') return null;
      return { key, level: 'canceled', title: t_('nCanceledTitle', { code }), body: t_('nCanceledBody', { route }) };
    }
    if (flight.statusType === 'diverted') {
      if (last === 'diverted') return null;
      return { key, level: 'diverted', title: t_('nDivertedTitle', { code }), body: t_('nDivertedBody', { route }) };
    }
    if (s.landed) return null;
    const delay = Math.max(s.depDelay || 0, s.arrDelay || 0);
    const minutes = Math.round(delay / 60000);
    if (minutes < 15) return null;
    const level = Math.floor(minutes / 15);
    if (typeof last === 'number' && level <= last) return null;
    const parts = [];
    if (s.depDelay >= 5 * 60e3 && s.dep) parts.push(t_('nDep', { a: fmtTime(s.dep), b: fmtTime(t.scheduledDeparture) }));
    if (s.arrDelay >= 5 * 60e3 && s.arr) parts.push(t_('nArr', { a: fmtTime(s.arr), b: fmtTime(t.scheduledArrival) }));
    return {
      key,
      level,
      title: t_('nDelayTitle', { code, d: fmtDuration(delay) }),
      body: `${route}: ${parts.join(', ') || t_('nUpdated')}.`,
    };
  }

  const api = { fmtTime, fmtDay, fmtDuration, summarize, statusLabel, delayAlert };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlyFormat = api;
})(typeof window !== 'undefined' ? window : globalThis);
