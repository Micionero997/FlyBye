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

  const api = { fmtTime, fmtDay, fmtDuration, summarize, statusLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FlyFormat = api;
})(typeof window !== 'undefined' ? window : globalThis);
