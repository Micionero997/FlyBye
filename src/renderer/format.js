'use strict';

// Funzioni di formattazione, condivise tra interfaccia e test.
(function (root) {
  function fmtTime(ms, timeZone) {
    if (!ms) return '—';
    const opts = { hour: '2-digit', minute: '2-digit' };
    try {
      return new Intl.DateTimeFormat('it-IT', { ...opts, timeZone: timeZone || undefined }).format(ms);
    } catch {
      return new Intl.DateTimeFormat('it-IT', opts).format(ms);
    }
  }

  function fmtDay(ms, timeZone) {
    if (!ms) return '';
    const opts = { day: 'numeric', month: 'short' };
    try {
      return new Intl.DateTimeFormat('it-IT', { ...opts, timeZone: timeZone || undefined }).format(ms);
    } catch {
      return new Intl.DateTimeFormat('it-IT', opts).format(ms);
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
    const arr = t.realArrival || t.estimatedArrival || t.scheduledArrival || null;
    let duration = null;
    let durationEstimated = false;
    if (dep && arr) duration = arr - dep;
    else if (t.scheduledDeparture && t.scheduledArrival) duration = t.scheduledArrival - t.scheduledDeparture;
    else if (flight.estimatedDurationMs) {
      duration = flight.estimatedDurationMs;
      durationEstimated = true;
    }

    const landed = Boolean(t.realArrival) || flight.statusType === 'landed';
    const canceled = flight.statusType === 'canceled';
    const departed = !landed && !canceled && (Boolean(flight.live) || Boolean(t.realDeparture) || flight.statusType === 'departed');

    let progress = 0;
    if (landed) progress = 1;
    else if (departed && dep && arr && arr > dep) progress = Math.max(0, Math.min(1, (now - dep) / (arr - dep)));

    const remaining = departed && arr ? Math.max(0, arr - now) : null;
    const depDelay = t.scheduledDeparture && dep ? dep - t.scheduledDeparture : 0;
    const arrDelay = t.scheduledArrival && arr ? arr - t.scheduledArrival : 0;

    return { dep, arr, duration, durationEstimated, departed, landed, canceled, progress, remaining, depDelay, arrDelay };
  }

  function statusLabel(flight, s) {
    if (s.canceled) return { text: 'Cancellato', tone: 'red' };
    if (s.landed) return { text: 'Atterrato', tone: 'blue' };
    if (s.departed) return { text: 'In volo', tone: 'green' };
    if (flight.statusType === 'diverted') return { text: 'Dirottato', tone: 'red' };
    if (s.depDelay > 15 * 60e3) return { text: 'In ritardo', tone: 'orange' };
    if (s.dep) return { text: 'Programmato', tone: 'gray' };
    return { text: 'Rotta trovata', tone: 'gray' };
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
      return { key, level: 'canceled', title: `${code} cancellato`, body: `Il volo ${route} risulta cancellato.` };
    }
    if (flight.statusType === 'diverted') {
      if (last === 'diverted') return null;
      return { key, level: 'diverted', title: `${code} dirottato`, body: `Il volo ${route} è stato dirottato.` };
    }
    if (s.landed) return null;
    const delay = Math.max(s.depDelay || 0, s.arrDelay || 0);
    const minutes = Math.round(delay / 60000);
    if (minutes < 15) return null;
    const level = Math.floor(minutes / 15);
    if (typeof last === 'number' && level <= last) return null;
    const parts = [];
    if (s.depDelay >= 5 * 60e3 && s.dep) parts.push(`partenza ${fmtTime(s.dep, flight.origin && flight.origin.timezone)} invece di ${fmtTime(t.scheduledDeparture, flight.origin && flight.origin.timezone)}`);
    if (s.arrDelay >= 5 * 60e3 && s.arr) parts.push(`arrivo ${fmtTime(s.arr, flight.destination && flight.destination.timezone)} invece di ${fmtTime(t.scheduledArrival, flight.destination && flight.destination.timezone)}`);
    return {
      key,
      level,
      title: `${code} in ritardo di ${fmtDuration(delay)}`,
      body: `${route}: ${parts.join(', ') || 'orari aggiornati'}.`,
    };
  }

  const api = { fmtTime, fmtDay, fmtDuration, summarize, statusLabel, delayAlert };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlyFormat = api;
})(typeof window !== 'undefined' ? window : globalThis);
