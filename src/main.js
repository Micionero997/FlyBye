'use strict';

const { app, BrowserWindow, ipcMain, net, screen, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const { lookupFlight, flightPosition } = require('./providers');

const USE_MOCK = process.env.FLYBYE_MOCK === '1';
const OPAQUE = process.env.FLYBYE_OPAQUE === '1' || process.argv.includes('--opaque');
const WIDTH = 380;

// Su Linux le finestre trasparenti richiedono questi flag (servono un compositor,
// presente di default su GNOME/KDE).
if (process.platform === 'linux' && !OPAQUE) {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

const stateFile = () => path.join(app.getPath('userData'), 'window-state.json');

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return {};
  }
}

function saveState(patch) {
  try {
    const next = { ...loadState(), ...patch };
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(next));
  } catch {
    /* non critico */
  }
}

// Riporta la finestra dentro uno schermo visibile se il monitor è cambiato.
function visiblePosition(x, y) {
  if (typeof x !== 'number' || typeof y !== 'number') return {};
  const ok = screen.getAllDisplays().some(({ workArea: a }) =>
    x >= a.x - 50 && y >= a.y - 20 && x < a.x + a.width - 50 && y < a.y + a.height - 50);
  return ok ? { x, y } : {};
}

let win;

function createWindow() {
  const state = loadState();
  win = new BrowserWindow({
    width: WIDTH,
    height: 250,
    ...visiblePosition(state.x, state.y),
    frame: false,
    transparent: !OPAQUE,
    backgroundColor: OPAQUE ? '#1c1f26' : '#00000000',
    resizable: true,
    minWidth: WIDTH,
    maxWidth: WIDTH,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: false, // il primo piano si attiva dal pallino verde
    skipTaskbar: false,
    hasShadow: false, // l'ombra del sistema su Linux crea un alone rettangolare
    title: 'FlyBye',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    // Su macOS usa il vero effetto vetro del sistema.
    ...(process.platform === 'darwin' ? { vibrancy: 'hud', visualEffectState: 'active' } : {}),
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), {
    query: { opaque: OPAQUE ? '1' : '0', platform: process.platform },
  });

  win.on('moved', () => {
    const [x, y] = win.getPosition();
    saveState({ x, y });
  });
}

async function fetchJson(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await net.fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

ipcMain.handle('flight:lookup', async (_e, code) => {
  try {
    const res = await lookupFlight(fetchJson, code, { useMock: USE_MOCK });
    const f = res.flight;
    debugLog(`ricerca ${code}: ${res.provider} id=${f.id} nominativo=${f.callsign} reg=${f.registration} hex=${f.hex} live=${f.live} stato=${f.statusType}`);
    const iso = (v) => (v ? new Date(v).toISOString().slice(11, 16) + 'Z' : '-');
    const tt = f.times || {};
    debugLog(`orari ${code}: prev ${iso(tt.scheduledDeparture)}→${iso(tt.scheduledArrival)} reali ${iso(tt.realDeparture)}→${iso(tt.realArrival)} stimati ${iso(tt.estimatedDeparture)}→${iso(tt.estimatedArrival)}`);
    return { ok: true, ...res };
  } catch (err) {
    return { ok: false, error: err.message, code: err.code || null, vars: err.vars || null };
  }
});

// Registro diagnostico in ~/.config/flybye/flybye.log (ultime ~300 righe).
function debugLog(line) {
  try {
    const file = path.join(app.getPath('userData'), 'flybye.log');
    const stamp = new Date().toISOString();
    let lines = [];
    try {
      lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    } catch {
      /* file nuovo */
    }
    lines.push(`${stamp} ${line}`);
    fs.writeFileSync(file, lines.slice(-300).join('\n') + '\n');
  } catch {
    /* non critico */
  }
}

ipcMain.handle('flight:position', async (_e, provider, flight) => {
  try {
    const position = await flightPosition(fetchJson, provider, flight, debugLog);
    debugLog(`posizione ${flight && flight.number} (${provider}, id ${flight && flight.id}, nominativo ${flight && flight.callsign}): ${position ? `${position.lat},${position.lon}` : 'nessuna'}`);
    return { ok: true, position };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('state:get', () => loadState());
ipcMain.on('state:set', (_e, patch) => saveState(patch));

ipcMain.on('window:resize', (_e, height) => {
  if (!win) return;
  const h = Math.max(120, Math.min(900, Math.round(height)));
  const { x, y, height: current } = win.getBounds();
  if (Math.abs(current - h) < 2) return;
  // Larghezza e altezza bloccate con min = max: niente ridimensionamento a mano,
  // e niente cambio di "resizable" (che su Linux fa riposizionare la finestra).
  win.setMinimumSize(WIDTH, h);
  win.setMaximumSize(WIDTH, h);
  win.setBounds({ x, y, width: WIDTH, height: h }, false);
});

// Primo piano a richiesta. Livello "screen-saver" = sopra anche alle finestre
// a schermo intero; da attivo il widget resta visibile su tutte le aree di lavoro.
ipcMain.on('window:pin', (_e, pinned) => {
  if (!win) return;
  const on = Boolean(pinned);
  if (on) win.setAlwaysOnTop(true, 'screen-saver');
  else win.setAlwaysOnTop(false);
  win.setVisibleOnAllWorkspaces(on, on ? { visibleOnFullScreen: true } : undefined);
});
ipcMain.on('window:minimize', () => win && win.minimize());
ipcMain.on('window:close', () => app.quit());

ipcMain.on('notify', (_e, title, body) => {
  if (!Notification.isSupported()) return;
  const n = new Notification({
    title: String(title),
    body: String(body),
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    urgency: 'critical',
  });
  n.on('click', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  n.show();
});

// Una sola copia del widget: se lo si riapre dal menu, torna in vista quello già aperto.
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
}

app.whenReady().then(() => {
  if (!primaryInstance) return;
  // Su Linux la trasparenza funziona solo se la finestra viene creata
  // dopo che il compositor è pronto: un piccolo ritardo evita lo sfondo nero.
  const delay = process.platform === 'linux' && !OPAQUE ? 300 : 0;
  setTimeout(createWindow, delay);
});

app.on('window-all-closed', () => app.quit());
