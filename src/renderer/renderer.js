'use strict';

const I18N = window.FlyI18n;
I18N.setLanguage(navigator.language);
const tr = I18N.t;
const { localCity } = window.FlyCities;
const { fmtTime, fmtDay, fmtDuration, summarize, statusLabel, delayAlert } = window.FlyFormat;
const $ = (id) => document.getElementById(id);

// Testi fissi della pagina nella lingua del sistema.
document.documentElement.lang = I18N.getLang();
document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = tr(el.dataset.i18nPlaceholder); });
document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', tr(el.dataset.i18nLabel)); el.title = tr(el.dataset.i18nLabel); });
for (const [id, key] of [['btn-close', 'close'], ['btn-min', 'minimize'], ['btn-pin', 'pinOff']]) {
  $(id).title = tr(key);
  $(id).setAttribute('aria-label', tr(key));
}
$('not-departed').textContent = tr('mapSoon');

const params = new URLSearchParams(location.search);
if (params.get('opaque') === '1') document.body.classList.add('opaque');
document.body.classList.add(`platform-${params.get('platform') || 'linux'}`);

const LOOKUP_EVERY = 60e3;
const POSITION_EVERY = 15e3;

let current = null; // { provider, flight }
let lookupTimer = null;
let positionTimer = null;
let map = null;
let layers = null;

// ---------- finestra ----------
// "Sempre in primo piano" è spento di default; la scelta viene ricordata.
let pinned = false;
function setPinned(value, save) {
  pinned = Boolean(value);
  window.flybye.pin(pinned);
  $('btn-pin').classList.toggle('on', pinned);
  $('btn-pin').title = tr(pinned ? 'pinOn' : 'pinOff');
  $('btn-pin').setAttribute('aria-label', $('btn-pin').title);
  if (save) window.flybye.setState({ pinned });
}
$('btn-close').onclick = () => window.flybye.close();
$('btn-min').onclick = () => window.flybye.minimize();
$('btn-pin').onclick = () => setPinned(!pinned, true);

const panel = $('panel');
// Adatta l'altezza della finestra al contenuto, aspettando che il layout si
// stabilizzi per non far saltare la finestra a ogni piccolo cambiamento.
let resizeTimer = null;
let lastHeight = 0;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const h = Math.ceil(panel.getBoundingClientRect().height);
    if (Math.abs(h - lastHeight) < 2) return;
    lastHeight = h;
    window.flybye.resize(h);
  }, 150);
}).observe(panel);

// ---------- ricerca ----------
$('search').addEventListener('submit', (e) => {
  e.preventDefault();
  search($('code').value);
});

function showMessage(text, tone) {
  const el = $('message');
  el.textContent = text || '';
  el.className = `message ${tone || ''}`;
  el.hidden = !text;
}

let searchSeq = 0;

async function search(code) {
  code = String(code || '').trim();
  if (!code) return;
  const seq = ++searchSeq;
  stopTimers();
  fitted = false;
  lastPos = null;
  track = [];
  document.body.classList.add('loading');
  // Se c'è già un volo a schermo lo lasciamo lì finché arriva il nuovo:
  // il caricamento si vede dal pulsante che pulsa.
  if ($('result').hidden) showMessage(tr('searching'));
  const res = await window.flybye.lookup(code);
  // Se nel frattempo è partita un'altra ricerca, questa risposta è vecchia.
  if (seq !== searchSeq) return;
  document.body.classList.remove('loading');
  if (!res.ok) {
    current = null;
    $('result').hidden = true;
    showMessage(res.code ? tr(res.code, res.vars) : res.error, 'error');
    return;
  }
  showMessage('');
  current = { provider: res.provider, flight: res.flight };
  window.flybye.setState({ lastCode: code });
  render();
  lookupTimer = setInterval(refreshLookup, LOOKUP_EVERY);
}

async function refreshLookup() {
  if (!current) return;
  const seq = searchSeq;
  const before = current.flight;
  const res = await window.flybye.lookup(before.number || $('code').value);
  if (!res.ok || seq !== searchSeq || !current) return;
  const same = res.flight.id === before.id && res.flight.number === before.number;
  if (same && before.airborne) res.flight.airborne = true;
  if (!same) {
    // La fonte ora indica un altro volo con lo stesso codice (es. quello del
    // giorno dopo): si riparte con mappa e traccia pulite.
    track = [];
    lastPos = null;
    fitted = false;
  }
  current = { provider: res.provider, flight: res.flight };
  render();
}

function stopTimers() {
  clearInterval(lookupTimer);
  clearInterval(positionTimer);
  lookupTimer = positionTimer = null;
}

// ---------- rendering ----------
function render() {
  const { flight } = current;
  const s = summarize(flight);
  const st = statusLabel(flight, s);
  checkDelay(flight, s);
  const o = flight.origin;
  const d = flight.destination;

  $('result').hidden = false;
  $('f-number').textContent = flight.number || flight.callsign || '';
  $('f-airline').textContent = [flight.airline, flight.aircraft].filter(Boolean).join(' · ');
  $('f-status').textContent = st.text;
  $('f-status').className = `chip tone-${st.tone}`;

  $('o-code').textContent = o.iata || o.icao;
  $('o-city').textContent = cityName(o);
  $('o-city').title = o.name;
  $('d-code').textContent = d.iata || d.icao;
  $('d-city').textContent = cityName(d);
  $('d-city').title = d.name;

  $('progress').style.width = `${Math.round(s.progress * 100)}%`;
  $('track-plane').style.left = `${s.progress * 100}%`;

  const t = flight.times;
  // Orario grande nel fuso del PC, sotto in blu l'ora locale dell'aeroporto.
  $('t-dep').textContent = fmtTime(s.dep);
  setChunks($('t-dep-local'), localLine(s.dep, o));
  setChunks($('t-dep-sub'), subline(s.dep, t.scheduledDeparture, s.depDelay));
  $('t-arr').textContent = fmtTime(s.arr);
  setChunks($('t-arr-local'), localLine(s.arr, d));
  setChunks($('t-arr-sub'), subline(s.arr, t.scheduledArrival, s.arrDelay));
  $('t-dur').textContent = fmtDuration(s.duration);
  setChunks($('t-dur-sub'), s.remaining
    ? aroundValue('remaining', fmtDuration(s.remaining))
    : s.durationEstimated ? [tr('estimated')] : []);
  $('t-dep').classList.toggle('late', s.depDelay > 15 * 60e3);
  $('t-arr').classList.toggle('late', s.arrDelay > 15 * 60e3);

  // La fonte di riserva non sa se il volo è partito: lo deduciamo dalla posizione.
  // La mappa con la rotta c'è sempre; la posizione dell'aereo si cerca quando
  // il volo risulta partito, oppure da 15 minuti prima della partenza in poi
  // (le fonti a volte segnano il decollo in ritardo).
  showRouteMap();
  const nearDeparture = s.dep && Date.now() > s.dep - 15 * 60e3;
  const canPoll = !s.landed && !s.canceled &&
    (s.departed || s.onGround || nearDeparture || current.provider === 'adsb' || current.provider === 'mock');
  $('not-departed').hidden = s.departed || s.landed || s.canceled || current.provider === 'adsb';
  if (canPoll && !positionTimer) {
    updatePosition();
    positionTimer = setInterval(updatePosition, POSITION_EVERY);
  } else if (!canPoll && positionTimer) {
    clearInterval(positionTimer);
    positionTimer = null;
  }

  setFooter();
}

// ---------- notifiche di ritardo ----------
let notified = {};

function checkDelay(flight, s) {
  const alert = delayAlert(flight, s, notified[(flight.id || `${flight.number}-${flight.times.scheduledDeparture || ''}`)]);
  if (!alert) return;
  notified[alert.key] = alert.level;
  // Tiene solo gli ultimi 20 voli per non far crescere il file all'infinito.
  const keys = Object.keys(notified);
  if (keys.length > 20) keys.slice(0, keys.length - 20).forEach((k) => delete notified[k]);
  window.flybye.setState({ notified });
  window.flybye.notify(alert.title, alert.body);
}

// Mette nel riquadro dei pezzi di testo che non vengono mai spezzati a metà:
// se serve andare a capo, si va a capo tra un pezzo e l'altro.
function setChunks(el, chunks) {
  el.textContent = '';
  chunks.filter(Boolean).forEach((c, i) => {
    if (i) el.appendChild(document.createTextNode(' '));
    const span = document.createElement('span');
    span.className = 'nw';
    span.textContent = c;
    el.appendChild(span);
  });
}

// Divide una frase tradotta attorno al valore: "mancano {d}" -> ["mancano", "1 h"].
function aroundValue(key, value) {
  return tr(key).split('{d}').map((x) => x.trim()).reduce((acc, piece, i) => {
    if (i) acc.push(value);
    if (piece) acc.push(piece);
    return acc;
  }, []);
}

const cityName = (ap) => localCity(ap.city) || ap.iata || ap.name;

// Riga blu: l'orario nel fuso locale dell'aeroporto.
function localLine(ms, ap) {
  if (!ms || !ap.timezone) return [];
  return [fmtTime(ms, ap.timezone), tr('localTime', { city: cityName(ap) })];
}

// Riga grigia: giorno e orario previsto se è cambiato, nel fuso del PC.
function subline(best, scheduled, delay) {
  const parts = [];
  if (best) parts.push(fmtDay(best));
  if (scheduled && Math.abs(delay) >= 5 * 60e3) parts.push(tr('scheduled', { t: fmtTime(scheduled) }));
  return parts.map((p, i) => (i < parts.length - 1 ? `${p} ·` : p));
}

function setFooter(extra) {
  const time = new Intl.DateTimeFormat(I18N.getLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(Date.now());
  $('footer').textContent = tr('footer', { src: current.flight.source, t: time }) + (extra ? ` · ${extra}` : '');
}

// ---------- mappa ----------
function ensureMap() {
  if (map) return;
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  map = L.map('map', { zoomControl: false, attributionControl: true, worldCopyJump: true });
  // Mappe Esri, gratuite e senza chiave. Se non rispondono si passa a OpenStreetMap.
  const esri = dark
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
  const base = L.tileLayer(esri, { maxZoom: 16, attribution: 'Tiles © Esri' }).addTo(map);
  let errors = 0;
  base.on('tileerror', () => {
    errors += 1;
    if (errors !== 4) return;
    map.removeLayer(base);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  layers = L.layerGroup().addTo(map);
}

const planeIcon = (heading) =>
  L.divIcon({
    className: 'plane-marker',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="transform: rotate(${heading || 0}deg)"><svg viewBox="0 0 24 24"><path transform="translate(.5 0)" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg></div>`,
  });

const airportIcon = (label) =>
  L.divIcon({ className: 'ap-marker', iconSize: [44, 22], iconAnchor: [22, 11], html: `<span>${label}</span>` });

let fitted = false;

let lastPos = null;
let track = [];

async function updatePosition() {
  if (!current) return;
  const flightAtCall = current.flight;
  const res = await window.flybye.position(current.provider, flightAtCall);
  if (!current || current.flight.number !== flightAtCall.number || current.flight.id !== flightAtCall.id) return;
  const pos = res.ok ? res.position : null;
  if (!pos) {
    const st = summarize(current.flight);
    if (current.provider === 'adsb') {
      $('not-departed').hidden = false;
      $('not-departed').textContent = tr('noAdsb');
    } else if (st.departed) {
      $('not-departed').hidden = false;
      $('not-departed').textContent = tr('noPosition');
    }
    return;
  }
  // Se la posizione dice che l'aereo vola (veloce o in quota), è decollato
  // anche se la fonte non ha ancora segnato il decollo.
  const flying = (pos.speedKts || 0) > 60 || (pos.altitudeFt || 0) > 500;
  if (flying !== Boolean(current.flight.airborne)) {
    current.flight.airborne = flying;
    render();
  }
  $('not-departed').hidden = true;
  $('not-departed').textContent = tr('mapSoon');
  // Se la fonte non dà la traccia, la costruiamo con le posizioni ricevute.
  if (!pos.trail) {
    if (!track.length || track[track.length - 1][0] !== pos.lat || track[track.length - 1][1] !== pos.lon) {
      track.push([pos.lat, pos.lon]);
    }
    if (track.length > 1) pos.trail = track.slice();
  }
  lastPos = pos;
  drawMap(pos);
  setFooter();
}

function showRouteMap() {
  const { origin: o, destination: d } = current.flight;
  if (o.lat == null || d.lat == null) return;
  drawMap(lastPos && lastPos.flight === current.flight.number ? lastPos : null);
}

// Disegna aeroporti e rotta; se c'è la posizione, anche traccia e aereo.
function drawMap(pos) {
  if (pos) pos.flight = current.flight.number;
  const wasHidden = $('map-wrap').hidden;
  $('map-wrap').hidden = false;
  ensureMap();
  if (wasHidden) {
    map.invalidateSize();
    fitted = false;
  }

  const { origin: o, destination: d } = current.flight;
  layers.clearLayers();
  const here = pos ? [pos.lat, pos.lon] : null;
  if (o.lat != null && d.lat != null) {
    const ahead = here ? [here, [d.lat, d.lon]] : [[o.lat, o.lon], [d.lat, d.lon]];
    L.polyline(ahead, { color: '#0a84ff', weight: 2, opacity: 0.6, dashArray: '4 6' }).addTo(layers);
    L.marker([o.lat, o.lon], { icon: airportIcon(o.iata || o.icao), interactive: false }).addTo(layers);
    L.marker([d.lat, d.lon], { icon: airportIcon(d.iata || d.icao), interactive: false }).addTo(layers);
  }

  if (!fitted) {
    const pts = here ? [here] : [];
    if (o.lat != null) pts.push([o.lat, o.lon]);
    if (d.lat != null) pts.push([d.lat, d.lon]);
    if (pts.length) {
      map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [28, 52], paddingBottomRight: [52, 28], maxZoom: 8 });
      fitted = true;
    }
  }

  if (!pos) {
    $('m-alt').hidden = true;
    $('m-spd').hidden = true;
    return;
  }

  const trail = pos.trail && pos.trail.length > 1 ? pos.trail : o.lat != null ? [[o.lat, o.lon], here] : null;
  if (trail) L.polyline(trail, { color: '#0a84ff', weight: 3.5, opacity: 0.95 }).addTo(layers);

  // Orienta l'aereo lungo la linea disegnata: l'ultimo tratto della traccia,
  // oppure la direzione verso l'arrivo. La rotta GPS va bene solo come ripiego.
  let angle = pos.heading || 0;
  const prev = trail ? trail[trail.length - 2] : null;
  const next = d.lat != null ? [d.lat, d.lon] : null;
  const from = prev ? map.latLngToLayerPoint(prev) : map.latLngToLayerPoint(here);
  const to = prev ? map.latLngToLayerPoint(here) : next ? map.latLngToLayerPoint(next) : null;
  if (to && from.distanceTo(to) > 0.5) angle = (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI;
  L.marker(here, { icon: planeIcon(angle), zIndexOffset: 1000 }).addTo(layers);

  const grounded = !((pos.speedKts || 0) > 60 || (pos.altitudeFt || 0) > 500);
  $('m-alt').textContent = grounded
    ? tr('onGround')
    : pos.altitudeFt != null ? `${Math.round(pos.altitudeFt * 0.3048).toLocaleString(I18N.getLocale())} m` : '';
  $('m-spd').textContent = !grounded && pos.speedKts != null ? `${Math.round(pos.speedKts * 1.852)} km/h` : '';
  $('m-alt').hidden = !$('m-alt').textContent;
  $('m-spd').hidden = !$('m-spd').textContent;
}

// ---------- avvio ----------
// Uno stato solo, letto una volta: così le notifiche già inviate sono note
// prima che arrivi il primo volo.
window.flybye.getState().then((state) => {
  state = state || {};
  notified = state.notified || {};
  setPinned(state.pinned === true, false);
  if (state.lastCode) {
    $('code').value = state.lastCode;
    search(state.lastCode);
  } else {
    $('code').focus();
  }
});
