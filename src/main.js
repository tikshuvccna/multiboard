'use strict';
const { app, BrowserWindow, globalShortcut, ipcMain, screen, desktopCapturer, Tray, Menu, nativeImage, clipboard, ClipboardItem, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const helper = require('./helper');
const livezoom = require('./livezoom');
const I18N = require('./i18n');

const selfTestDir = (process.argv.find((a) => a.startsWith('--selftest=')) || '').split('=')[1] || '';
if (selfTestDir) app.setPath('userData', path.join(selfTestDir, 'userdata'));
else if (process.env.MB_USERDATA) app.setPath('userData', process.env.MB_USERDATA); // a separate copy for testing
for (const sw of String(process.env.MB_SWITCHES || '').split(';').filter(Boolean)) { const i = sw.indexOf('='); if (i < 0) app.commandLine.appendSwitch(sw); else app.commandLine.appendSwitch(sw.slice(0, i), sw.slice(i + 1)); } // testing aid

// startup timing for tuning: MB_PERF=<file> appends seconds since process start
const perf = (m) => { if (process.env.MB_PERF) try { fs.appendFileSync(process.env.MB_PERF, m + ' ' + process.uptime().toFixed(3) + '\n'); } catch {} };

// Every action that can have a global shortcut: [label, command sent to the window, default key]
// Layout: the main modes use Shift+Alt+<letter> (like Ink2Go); screenshots follow PicPick's PrintScreen family;
// F6 / F9 are the toolbar and pause keys (Ink2Go, Camtasia). Everything else is a single key inside a mode.
const COMMANDS = {
  draw: ['Draw on the screen (on / off)', 'draw', 'Shift+Alt+A'],
  zoom: ['Zoom the screen', 'zoom', 'Shift+Alt+M'],
  liveZoom: ['Live zoom (the screen keeps moving)', 'livezoom', 'Shift+Alt+L'],
  fixedZoom: ['Fixed zoom (the picture stays still)', 'fixedzoom', 'Shift+Alt+F'],
  board: ['Whiteboard (on / off)', 'board', 'Shift+Alt+B'],
  search: ['Search for any command', 'search', 'Shift+Alt+Space'],
  toolbar: ['Show / hide the toolbar', 'toolbar', 'F6'],
  whiteboard: ['White board', 'whiteboard', ''],
  blackboard: ['Black board', 'blackboard', ''],
  eye: ['Hide / show all ink', 'eye', ''],
  toggleVisible: ['Hide / show MultiBoard completely', '', 'Shift+Alt+H'],
  snip: ['Capture region (uses the output setting)', 'snip', 'Shift+Alt+S'],
  snipSave: ['Capture region to a file', 'snip-save', ''],
  captureFull: ['Capture full screen', 'capture-full', 'PrintScreen'],
  captureRegion: ['Capture region (second key)', 'snip', 'Shift+PrintScreen'],
  captureWindow: ['Capture a window', 'capture-window', ''],
  captureFixed: ['Capture fixed-size region', 'capture-fixed', 'Shift+Ctrl+PrintScreen'],
  captureFreehand: ['Capture freehand shape', 'capture-free', 'Shift+Ctrl+Alt+PrintScreen'],
  captureRepeat: ['Repeat last capture', 'capture-repeat', ''],
  captureActive: ['Capture the active window', 'capture-active', 'Alt+PrintScreen'],
  captureControl: ['Capture a window control (hover and press Enter)', 'capture-control', 'Ctrl+PrintScreen'],
  captureScroll: ['Scrolling capture (pick the area that scrolls)', 'capture-scroll', 'Ctrl+Alt+PrintScreen'],
  capturePin: ['Capture & pin region on screen', 'capture-pin', ''],
  captureHistory: ['Recent captures history', 'capture-history', ''],
  pinWindow: ['Pin / unpin active window on top', 'pin-window', 'Ctrl+Alt+P'],
  recordRegion: ['Record a region of the screen', 'record-region', ''],
  webcam: ['Webcam bubble (on / off)', 'webcam', ''],
  demoType: ['DemoType: type the next prepared text', 'demotype', 'Ctrl+Alt+D'],
  mirror: ['DemoMirror: show this screen on another monitor', 'mirror', ''],
  colorPicker: ['Colour picker', 'color-pick', ''],
  colorPalette: ['Colour palette', 'palette', ''],
  magnifier: ['Magnifier', 'magnifier', ''],
  ruler: ['Ruler', 'ruler', ''],
  protractor: ['Protractor', 'protractor', ''],
  crosshair: ['Crosshair & measure', 'crosshair', ''],
  spotlight: ['Spotlight', 'spot', ''],
  record: ['Record the screen (start / stop)', 'record', 'Shift+Alt+R'],
  pause: ['Pause / resume recording (active only while recording)', 'pause', 'F9'],
  timer: ['Break timer', 'timer', 'Shift+Alt+T'],
  screens: ['Choose which screen to draw on', 'screens', ''],
  settings: ['Settings', 'settings', ''],
};

// Bump when the default layout changes: shortcuts the user never edited move to the new defaults,
// shortcuts they changed themselves are kept.
const HOTKEY_LAYOUT = 2;
const OLD_DEFAULTS_V1 = {
  draw: 'Ctrl+2', zoom: 'Ctrl+1', liveZoom: 'Ctrl+7', board: 'Ctrl+4', snip: 'Ctrl+6', snipSave: 'Ctrl+Shift+6',
  captureFull: 'PrintScreen', captureRegion: 'Shift+PrintScreen', pinWindow: 'Ctrl+Shift+T', demoType: 'Ctrl+8',
  record: 'Ctrl+5', timer: 'Ctrl+3', toggleVisible: 'Alt+Shift+H',
};

function defaults() {
  const hotkeys = {};
  for (const [k, v] of Object.entries(COMMANDS)) hotkeys[k] = v[2];
  return {
    hotkeyLayout: HOTKEY_LAYOUT,
    hotkeys,
    general: { mode: 'ask', lang: 'auto', sleepWhenIdle: false, sleepAfter: 60, liteToolbar: true, startWithWindows: false, displayId: null, theme: 'dark', toolMark: true, toolbar: { orient: 'v', dock: 'float', mini: false } },
    capture: { output: 'editor', cursor: false, alwaysCopy: true, darken: true, delay: 0, sound: false, loupe: true, loupeZoom: 8, loupeGrid: true, history: true, fullDisplay: false },
    zoom: { level: 2, animate: true, smooth: true, keys: true }, // the same options ZoomIt has
    board: { map: true, wheel: 'zoom', hint: true }, // small map; what the mouse wheel does ('zoom' | 'move'); the first-visit hint is still to come
    file: {
      pattern: '%y-%m-%d %h %n %s', format: 'png', autoSave: false,
      folder: path.join(app.getPath('pictures'), 'MultiBoard'),
      jpegQuality: 92, webpQuality: 90, external: '', externalArgs: '',
    },
  };
}

let win = null;
let tray = null;
let settings = null;
let failedHotkeys = [];
let rec = null;
let mirrorWin = null;
let counter = 1;

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const p2 = (n) => String(n).padStart(2, '0');
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
};
function fileName(ext) {
  const d = new Date();
  const map = {
    y: d.getFullYear(), m: p2(d.getMonth() + 1), d: p2(d.getDate()), h: p2(d.getHours()), n: p2(d.getMinutes()), s: p2(d.getSeconds()),
    c: String(counter++).padStart(3, '0'), u: os.userInfo().username, w: os.hostname(), t: Math.floor(d.getTime() / 1000),
  };
  let name = String(settings.file.pattern || '%y-%m-%d %h %n %s').replace(/%([ymdhnscuwt])/g, (_m, k) => map[k]);
  name = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'capture';
  return name + '.' + ext;
}

// Reserve a free file name atomically ("wx" fails if it exists) and append -2, -3 ... when taken.
async function writeUnique(dir, name, data) {
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  for (let i = 1; i < 10000; i++) {
    const file = path.join(dir, i === 1 ? name : `${base}-${i}${ext}`);
    try { await fs.promises.writeFile(file, data, { flag: 'wx' }); return file; } catch (err) { if (!err || err.code !== 'EEXIST') throw err; }
  }
  throw new Error('Could not find a free file name');
}

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function merge(base, extra) {
  if (!extra || typeof extra !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (extra[k] === undefined) continue;
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], extra[k]);
    else base[k] = extra[k];
  }
  return base;
}
function loadSettings() {
  settings = defaults();
  try {
    const raw = fs.readFileSync(settingsFile(), 'utf8').replace(/^\uFEFF/, '');
    const saved = JSON.parse(raw);
    merge(settings, saved);
    if (saved && saved.hotkeyLayout !== HOTKEY_LAYOUT) {
      const fresh = defaults().hotkeys;
      for (const k of Object.keys(COMMANDS)) {
        const was = saved.hotkeys && typeof saved.hotkeys[k] === 'string' ? saved.hotkeys[k] : undefined;
        // never edited (still the old default, or never saved) -> take the new default
        if (was === undefined || was === (OLD_DEFAULTS_V1[k] || '')) settings.hotkeys[k] = fresh[k];
      }
      settings.hotkeyLayout = HOTKEY_LAYOUT;
    }
  } catch (err) {
    // If settings.json exists but is corrupt, back it up instead of silently wiping it
    if (err && err.code !== 'ENOENT') {
      try { fs.copyFileSync(settingsFile(), settingsFile() + '.bak'); } catch { /* ignore */ }
    }
  }
  saveSettings();
}
function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch { /* keep running with in-memory settings */ }
}

// The drawing window can be closed while nothing is on screen ("free memory when idle") and is
// rebuilt on the next shortcut or tray click; commands wait until the new window is ready.
let windowReady = false;
let sleeping = false;
const pendingCmds = [];
function send(name, arg) {
  if (!win || win.isDestroyed()) { pendingCmds.push([name, arg]); if (!win && !selfTestDir) createWindow(); return; }
  if (!windowReady) { pendingCmds.push([name, arg]); return; }
  if (!win.isVisible()) win.show();
  win.webContents.send('command', name, arg);
}
function toggleVisible() {
  if (!win) { createWindow(); return; }
  if (win.isVisible()) win.hide();
  else win.show();
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  failedHotkeys = [];
  for (const [name, def] of Object.entries(COMMANDS)) {
    const acc = settings.hotkeys[name];
    if (!acc) continue;
    if (name === 'pause' && !rec) continue; // F9 etc. only belongs to us while a recording runs
    const fn = name === 'toggleVisible' ? toggleVisible : () => send(def[1]);
    let ok = false;
    try { ok = globalShortcut.register(acc, fn); } catch { ok = false; }
    if (!ok) failedHotkeys.push(acc);
  }
  lzTaken = [];
  syncLiveZoomKeys();
}
// Ctrl+Up / Ctrl+Down change the level of the live zoom (as in ZoomIt). Other programs use these keys too, so they are
// only taken while the live zoom is on.
const LZ_KEYS = [['Ctrl+Up', 1], ['Ctrl+Down', -1]];
let lzWanted = false, lzTaken = [];
function syncLiveZoomKeys() {
  for (const acc of lzTaken) { try { globalShortcut.unregister(acc); } catch { /* not registered */ } }
  lzTaken = [];
  if (!lzWanted || selfTestDir) return;
  for (const [acc, dir] of LZ_KEYS) {
    try { if (!globalShortcut.isRegistered(acc) && globalShortcut.register(acc, () => send('livezoom-step', dir))) lzTaken.push(acc); } catch { /* in use elsewhere */ }
  }
}
// The pause key (F9 by default) is a plain key, so it is only taken from other programs while a recording runs.
function syncPauseKey() {
  if (selfTestDir) return;
  const acc = settings.hotkeys.pause;
  if (!acc) return;
  try { globalShortcut.unregister(acc); } catch { /* not registered */ }
  if (rec) {
    let ok = false;
    try { ok = globalShortcut.register(acc, () => send('pause')); } catch { ok = false; }
    if (!ok && !failedHotkeys.includes(acc)) failedHotkeys.push(acc);
  }
}
function applyStartup() {
  if (selfTestDir) return;
  try {
    app.setLoginItemSettings({ openAtLogin: !!settings.general.startWithWindows, path: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()] });
  } catch { /* not supported here */ }
}

function makeIcon() {
  const n = 32;
  const b = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5);
      if (d > 15) continue;
      const i = (y * n + x) * 4;
      const pen = Math.abs(x + y - 31) < 2.6 && x > 8 && x < 24;
      b[i] = pen ? 255 : 0xff; // B
      b[i + 1] = pen ? 255 : 0x84; // G
      b[i + 2] = pen ? 255 : 0x0a; // R
      b[i + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(b, { width: n, height: n });
}

// ---- displays ---------------------------------------------------------------
function currentDisplay() {
  return screen.getDisplayMatching(win.getBounds());
}
function moveToDisplay(d) {
  if (!win || !d) return;
  win.setBounds(d.bounds);
  settings.general.displayId = d.id;
  saveSettings();
}
function startDisplay() {
  const all = screen.getAllDisplays();
  return all.find((d) => d.id === settings.general.displayId) || screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

async function grabDisplay(display) {
  const sf = display.scaleFactor || 1;
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: Math.round(display.size.width * sf), height: Math.round(display.size.height * sf) },
  });
  const src = sources.find((s) => s.display_id === String(display.id)) || sources[0];
  return src.thumbnail;
}

// The overlay may not cover the whole display (Windows keeps it off the taskbar),
// so cut the screenshot down to exactly the area the window covers.
async function grabWindowArea() {
  const d = currentDisplay();
  const img = await grabDisplay(d);
  const size = img.getSize();
  const fx = size.width / d.bounds.width, fy = size.height / d.bounds.height;
  const b = win.getBounds();
  const x = Math.max(0, Math.round((b.x - d.bounds.x) * fx)), y = Math.max(0, Math.round((b.y - d.bounds.y) * fy));
  const w = Math.min(size.width - x, Math.round(b.width * fx)), h = Math.min(size.height - y, Math.round(b.height * fy));
  if (x === 0 && y === 0 && w === size.width && h === size.height) return img;
  return img.crop({ x, y, width: w, height: h });
}

function createWindow() {
  const d = startDisplay();
  passMode = true; overUi = pressed = false; uiRects = []; // nothing is known about the new window yet
  lzWanted = false; syncLiveZoomKeys(); livezoom.off(false);
  win = new BrowserWindow({
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'MultiBoard',
    icon: makeIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => {
    if (passMode && !overUi) win.setIgnoreMouseEvents(true, { forward: true }); // a dialog may have asked for the mouse already
    win.showInactive();
    syncPoll();
  });
  win.on('show', syncPoll);
  win.on('hide', syncPoll);
  win.on('closed', () => {
    win = null; windowReady = false;
    syncPoll();
    if (sleeping) { sleeping = false; return; }
    app.quit();
  });

  if (selfTestDir) runSelfTest();
}

function runSelfTest() {
  const log = [];
  win.webContents.on('console-message', (e) => {
    log.push(`[${e.level}] ${e.message} (${path.basename(String(e.sourceId))}:${e.lineNumber})`);
  });
  win.webContents.once('did-finish-load', async () => {
    const results = {};
    try {
      await delay(900);
      const only = ((process.argv.find((a) => a.startsWith('--stages=')) || '').split('=')[1] || '').split(',').filter(Boolean);
      for (const stage of only.length ? only : ['screen', 'flyout', 'board', 'select', 'shapes', 'tools', 'palette', 'settings', 'hbar', 'newtools', 'menus', 'menus2', 'dialogs', 'mirror', 'keys', 'search', 'searchall', 'pointer', 'canvas', 'light']) {
        results[stage] = await win.webContents.executeJavaScript(`MB.selfTest(${JSON.stringify(stage)})`);
        await delay(450);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(selfTestDir, stage + '.png'), img.toPNG());
      }
    } catch (err) {
      results.fatal = String((err && err.stack) || err);
    }
    fs.writeFileSync(path.join(selfTestDir, 'results.json'), JSON.stringify({ results, log }, null, 2));
    app.exit(0);
  });
}

function createTray() {
  if (tray) tray.destroy();
  tray = new Tray(makeIcon());
  tray.setToolTip('MultiBoard');
  const hk = settings.hotkeys;
  const he = settings.general.lang === 'he' || (settings.general.lang !== 'en' && I18N.isHebrewLocale(app.getLocale()));
  const T = (l) => (he ? I18N.translate(l) : l);
  const item = (label, fn, key) => ({ label: key ? `${T(label)}\t${key}` : T(label), click: fn });
  tray.setContextMenu(Menu.buildFromTemplate([
    item('Draw on screen', () => send('draw'), hk.draw),
    item('Zoom', () => send('zoom'), hk.zoom),
    item('Fixed zoom (the picture stays still)', () => send('fixedzoom'), hk.fixedZoom),
    item('Whiteboard', () => send('board'), hk.board),
    item('Search for any command…', () => send('search'), hk.search),
    { type: 'separator' },
    item('Capture region', () => send('snip'), hk.snip),
    item('Capture full screen', () => send('capture-full'), hk.captureFull),
    item('Capture window…', () => send('capture-window'), hk.captureWindow),
    item('Repeat last capture', () => send('capture-repeat'), hk.captureRepeat),
    item('Capture the active window', () => send('capture-active'), hk.captureActive),
    item('Scrolling capture…', () => send('capture-scroll'), hk.captureScroll),
    item('Capture & pin on screen', () => send('capture-pin'), hk.capturePin),
    item('Recent captures…', () => send('capture-history'), hk.captureHistory),
    item('Pin / unpin active window', () => send('pin-window'), hk.pinWindow),
    item('Colour picker', () => send('color-pick'), hk.colorPicker),
    item('Magnifier', () => send('magnifier'), hk.magnifier),
    { type: 'separator' },
    item('Record screen (start / stop)', () => send('record'), hk.record),
    item('Record a region…', () => send('record-region'), hk.recordRegion),
    item('Webcam bubble', () => send('webcam'), hk.webcam),
    item('Break timer', () => send('timer'), hk.timer),
    item('DemoType — type prepared text', () => send('demotype'), hk.demoType),
    item('DemoMirror — show on another screen', () => send('mirror'), hk.mirror),
    { type: 'separator' },
    item('Choose screen…', () => send('screens'), hk.screens),
    item('Settings…', () => send('settings'), hk.settings),
    item('Show / hide', toggleVisible, hk.toggleVisible),
    { type: 'separator' },
    item('Quit', () => app.quit()),
  ]));
  tray.on('click', () => send('draw'));
}

// ---- click-through ---------------------------------------------------------
// While clicks pass through to the desktop, the window gets no reliable mouse
// events of its own, so the main process watches the cursor and switches the
// window back to "catch clicks" whenever it is over the toolbar or a menu.
let passMode = true;
let uiRects = [];
let overUi = false;
// While a button is held on the toolbar or a menu, the window keeps the mouse, however far the pointer goes: otherwise a quick drag
// would outrun the toolbar, the release of the button would go to another program, and the toolbar would stay stuck to the mouse.
let pressed = false, outSince = 0;
function onUiInput(_e, i) {
  if (i.type === 'mouseDown') pressed = true;
  else if (i.type === 'mouseUp') pressed = false;
  else if (i.type === 'mouseMove') pressed = (i.modifiers || []).some((m) => /buttondown$/i.test(m)); // also puts right a release that got lost
}
function setOverUi(on) {
  overUi = on; pressed = false; outSince = 0;
  if (!win || win.isDestroyed()) return;
  win.webContents.off('input-event', onUiInput);
  if (on) win.webContents.on('input-event', onUiInput); // only while it matters: drawing itself is not slowed down
}
let pollTimer = null;
const POLL_FAR = 40, POLL_NEAR = 12, NEAR = 160; // look more often when the pointer is close, so a quick click is not missed
function syncPoll() {
  const need = passMode && uiRects.length > 0 && !!win && !win.isDestroyed() && win.isVisible();
  if (need && !pollTimer) pollTimer = setTimeout(pollCursor, 0);
  else if (!need) {
    clearTimeout(pollTimer); pollTimer = null;
    if (overUi && passMode && win && !win.isDestroyed()) { setOverUi(false); win.setIgnoreMouseEvents(true, { forward: true }); }
  }
}
function pollCursor() {
  pollTimer = null;
  if (!passMode || !win || win.isDestroyed() || !win.isVisible() || !uiRects.length) { syncPoll(); return; }
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const x = p.x - b.x, y = p.y - b.y;
  const within = (m) => uiRects.some((r) => x >= r.x - m && y >= r.y - m && x <= r.x + r.w + m && y <= r.y + r.h + m);
  let over = pressed || within(6);
  // Leaving takes effect after a tenth of a second: a quick drag is outside the toolbar before the news of the press gets here.
  if (over) outSince = 0;
  else if (overUi) { outSince = outSince || Date.now(); over = Date.now() - outSince < 100; }
  pollTimer = setTimeout(pollCursor, over || within(NEAR) ? POLL_NEAR : POLL_FAR);
  if (over !== overUi) {
    setOverUi(over);
    if (over) win.setIgnoreMouseEvents(false);
    else win.setIgnoreMouseEvents(true, { forward: true });
  }
}

// ---- boards on disk ---------------------------------------------------------
const boardsDir = () => path.join(app.getPath('userData'), 'boards');
const assetsDir = () => path.join(boardsDir(), 'assets');
const boardFile = (id) => path.join(boardsDir(), id + '.json');
const indexFile = () => path.join(boardsDir(), 'index.json');
const validId = (id) => typeof id === 'string' && /^[a-z0-9]{1,40}$/.test(id);
const ASSET_NAME_RE = /^[a-f0-9]{16,64}\.(png|jpg|jpeg|webp|gif)$/i;
// Pictures are stored once, as files; the board only keeps their names. Returns the text to write and the name of every
// picture in order, or { missing } when the window names a picture file that is no longer there (full: nothing better can be sent).
async function externalizeBoardJson(json, full) {
  let d;
  try { d = JSON.parse(json); } catch { return { json }; }
  if (!d || !Array.isArray(d.pages)) return { json };
  let dirReady = false, changed = false;
  const pics = [];
  for (const p of d.pages) {
    if (!p || !Array.isArray(p.objects)) continue;
    for (const o of p.objects) {
      if (!o || o.t !== 'image') continue;
      pics.push(String(o.src));
      if (typeof o.src !== 'string') continue;
      if (o.src.startsWith('asset://')) {
        if (!ASSET_NAME_RE.test(o.src.slice(8))) continue;
        try { await fs.promises.access(path.join(assetsDir(), o.src.slice(8))); } catch { if (!full) return { missing: true }; }
        continue;
      }
      if (!o.src.startsWith('data:image/')) continue;
      const m = o.src.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
      if (!m) continue;
      const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
      const buf = Buffer.from(m[2], 'base64');
      const name = `${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 20)}.${ext}`;
      if (!dirReady) { await fs.promises.mkdir(assetsDir(), { recursive: true }); dirReady = true; }
      const file = path.join(assetsDir(), name);
      try { await fs.promises.access(file); } catch { await fs.promises.writeFile(file, buf); }
      o.src = 'asset://' + name;
      pics[pics.length - 1] = o.src;
      changed = true;
    }
  }
  return { json: changed ? JSON.stringify(d) : json, pics };
}
async function hydrateBoardJson(json) {
  let d;
  try { d = JSON.parse(json); } catch { return json; }
  if (!d || !Array.isArray(d.pages)) return json;
  let changed = false;
  for (const p of d.pages) {
    if (!p || !Array.isArray(p.objects)) continue;
    for (const o of p.objects) {
      if (!o || o.t !== 'image' || typeof o.src !== 'string' || !o.src.startsWith('asset://')) continue;
      const name = o.src.slice(8);
      if (!ASSET_NAME_RE.test(name)) continue;
      try {
        const buf = await fs.promises.readFile(path.join(assetsDir(), name));
        const ext = name.split('.').pop().toLowerCase();
        const mime = ext === 'jpg' ? 'jpeg' : ext;
        o.src = `data:image/${mime};base64,${buf.toString('base64')}`;
        changed = true;
      } catch { /* missing asset */ }
    }
  }
  return changed ? JSON.stringify(d) : json;
}

// ---- recent captures history on disk (up to 20) -----------------------------
const histDir = () => path.join(app.getPath('userData'), 'captures');
const histFile = (id) => path.join(histDir(), id + '.png');
const histIndexFile = () => path.join(histDir(), 'index.json');
const HIST_MAX = 20;
let histLock = Promise.resolve();
function withHistLock(fn) {
  const next = histLock.then(fn, fn);
  histLock = next.catch(() => {});
  return next;
}
async function readHistIndex() {
  try { return JSON.parse(await fs.promises.readFile(histIndexFile(), 'utf8')); } catch { return []; }
}
async function writeHistIndex(list) {
  await fs.promises.mkdir(histDir(), { recursive: true });
  await writeAtomic(histIndexFile(), JSON.stringify(list));
}
async function readIndex() {
  let raw = null;
  try { raw = await fs.promises.readFile(indexFile(), 'utf8'); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
  if (raw !== null) {
    try {
      const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
      if (Array.isArray(parsed)) return parsed;
    } catch { /* corrupt: rebuild below */ }
    // Damaged index: keep the original, then rebuild the list from the board files that still exist
    try { await fs.promises.copyFile(indexFile(), path.join(boardsDir(), `index.corrupt-${Date.now()}.json`)); } catch { /* ignore */ }
    const rebuilt = [];
    try {
      for (const f of await fs.promises.readdir(boardsDir())) {
        const m = f.match(/^([a-z0-9]{1,40})\.json$/);
        if (!m || m[1] === 'index') continue;
        const st = await fs.promises.stat(path.join(boardsDir(), f));
        rebuilt.push({ id: m[1], name: 'Recovered board ' + (rebuilt.length + 1), updated: st.mtimeMs, thumb: '' });
      }
    } catch { /* nothing to recover */ }
    await writeIndex(rebuilt);
    return rebuilt;
  }
  await fs.promises.mkdir(boardsDir(), { recursive: true });
  const index = [];
  try {
    // carry over the single board of the first version
    const old = await fs.promises.readFile(path.join(app.getPath('userData'), 'board.json'), 'utf8');
    const id = 'b' + Date.now().toString(36);
    await fs.promises.writeFile(boardFile(id), old, 'utf8');
    index.push({ id, name: 'Board 1', updated: Date.now(), thumb: '' });
  } catch { /* nothing to migrate */ }
  await writeIndex(index);
  return index;
}
let indexLock = Promise.resolve();
function withIndexLock(fn) {
  const next = indexLock.then(fn, fn);
  indexLock = next.catch(() => {});
  return next;
}
async function writeAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await fs.promises.writeFile(tmp, data, 'utf8');
  await fs.promises.rename(tmp, file);
}
async function writeIndex(index) {
  await writeAtomic(indexFile(), JSON.stringify(index));
}

async function imagePage(html, fn) {
  const tmp = path.join(app.getPath('temp'), `multiboard-${Date.now()}.html`);
  await fs.promises.writeFile(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await w.loadFile(tmp);
    return await fn(w);
  } finally {
    w.destroy();
    fs.promises.unlink(tmp).catch(() => {});
  }
}
const pagesHtml = (pages) => {
  const imgs = pages.filter((p) => typeof p === 'string' && p.startsWith('data:image/')).map((p) => `<div class="p"><img src="${p}"></div>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>@page{size:A4 landscape;margin:8mm}html,body{margin:0}.p{height:190mm;display:flex;align-items:center;justify-content:center;page-break-after:always}.p:last-child{page-break-after:auto}img{max-width:100%;max-height:100%}</style>${imgs}`;
};

function registerIpc() {
  ipcMain.handle('ui-rects', (_e, rects) => {
    uiRects = Array.isArray(rects) ? rects : [];
    if (pollTimer) { clearTimeout(pollTimer); pollCursor(); } else syncPoll(); // act on it now: a drag may have begun
  });

  // ---- settings
  ipcMain.handle('settings-get', () => ({
    settings, failed: failedHotkeys, locale: app.getLocale(),
    commands: Object.entries(COMMANDS).map(([id, v]) => ({ id, label: v[0], def: v[2] })),
  }));
  ipcMain.handle('settings-set', (_e, next) => {
    const keysBefore = JSON.stringify([settings.hotkeys, settings.general.lang]), startBefore = settings.general.startWithWindows;
    merge(settings, next);
    if (next && next.hotkeys) for (const k of Object.keys(COMMANDS)) if (typeof next.hotkeys[k] === 'string') settings.hotkeys[k] = next.hotkeys[k];
    saveSettings();
    // moving or shrinking the toolbar saves settings too: leave the shortcuts and the tray icon alone then
    if (!selfTestDir && JSON.stringify([settings.hotkeys, settings.general.lang]) !== keysBefore) { registerHotkeys(); createTray(); }
    if (settings.general.startWithWindows !== startBefore) applyStartup();
    return { settings, failed: failedHotkeys };
  });
  ipcMain.handle('settings-reset', () => {
    const keepDisplay = settings.general.displayId;
    settings = defaults();
    settings.general.displayId = keepDisplay;
    saveSettings();
    if (!selfTestDir) { registerHotkeys(); createTray(); }
    applyStartup();
    return { settings, failed: failedHotkeys };
  });
  ipcMain.handle('pick-folder', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('pick-program', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Programs', extensions: ['exe', 'bat', 'cmd'] }] });
    return r.canceled ? null : r.filePaths[0];
  });

  // ---- displays
  ipcMain.handle('display-count', () => screen.getAllDisplays().length);
  ipcMain.handle('displays', async () => {
    const all = screen.getAllDisplays();
    const cur = currentDisplay();
    let sources = [];
    try { sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 200 } }); } catch { /* no thumbnails */ }
    return all.map((d, i) => {
      const s = sources.find((x) => x.display_id === String(d.id));
      return {
        id: d.id, n: i + 1, w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor),
        primary: d.id === screen.getPrimaryDisplay().id, current: d.id === cur.id, thumb: s ? s.thumbnail.toDataURL() : '',
      };
    });
  });
  ipcMain.handle('set-display', (_e, id) => moveToDisplay(screen.getAllDisplays().find((d) => d.id === id)));

  // ---- boards
  ipcMain.handle('boards-list', () => readIndex());
  ipcMain.handle('board-read', async (_e, id) => {
    if (!validId(id)) return null;
    try { return await hydrateBoardJson(await fs.promises.readFile(boardFile(id), 'utf8')); } catch { return null; }
  });
  ipcMain.handle('board-write', (_e, id, json, meta) => withIndexLock(async () => {
    if (!validId(id)) return;
    await fs.promises.mkdir(boardsDir(), { recursive: true });
    const ext = await externalizeBoardJson(json, !!(meta && meta.full));
    if (ext.missing) return { missing: true }; // nothing written: the window sends the pictures again
    await writeAtomic(boardFile(id), ext.json);
    const index = await readIndex();
    let e = index.find((b) => b.id === id);
    if (!e) { e = { id }; index.push(e); }
    Object.assign(e, { name: String((meta && meta.name) || e.name || 'Board'), thumb: (meta && meta.thumb) || e.thumb || '', updated: Date.now() });
    await writeIndex(index);
    return { pics: ext.pics };
  }));
  ipcMain.handle('board-meta', (_e, id, meta) => withIndexLock(async () => {
    const index = await readIndex();
    const e = index.find((b) => b.id === id);
    if (e && meta && meta.name) { e.name = String(meta.name).slice(0, 80); await writeIndex(index); }
  }));
  ipcMain.handle('board-delete', (_e, id) => withIndexLock(async () => {
    if (!validId(id)) return;
    const refs = (txt) => new Set((String(txt).match(/asset:\/\/[a-f0-9]{16,64}\.(?:png|jpg|jpeg|webp|gif)/gi) || []).map((x) => x.slice(8)));
    let mine = new Set();
    try { mine = refs(await fs.promises.readFile(boardFile(id), 'utf8')); } catch { /* already gone */ }
    await writeIndex((await readIndex()).filter((b) => b.id !== id));
    try { await fs.promises.unlink(boardFile(id)); } catch { /* already gone */ }
    // drop pictures that no remaining board uses (assets are shared between boards)
    if (mine.size) {
      try {
        const used = new Set();
        for (const f of await fs.promises.readdir(boardsDir())) {
          if (/^[a-z0-9]{1,40}\.json$/.test(f) && f !== 'index.json') for (const n of refs(await fs.promises.readFile(path.join(boardsDir(), f), 'utf8'))) used.add(n);
        }
        for (const n of mine) if (!used.has(n) && ASSET_NAME_RE.test(n)) await fs.promises.unlink(path.join(assetsDir(), n)).catch(() => {});
      } catch { /* keep the assets if anything is unclear */ }
    }
  }));

  // ---- recent captures history
  ipcMain.handle('captures-list', () => readHistIndex());
  ipcMain.handle('capture-save-hist', (_e, buf, meta) => withHistLock(async () => {
    await fs.promises.mkdir(histDir(), { recursive: true });
    const id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    await fs.promises.writeFile(histFile(id), Buffer.from(buf));
    const list = await readHistIndex();
    list.unshift({ id, w: (meta && meta.w) | 0, h: (meta && meta.h) | 0, time: Date.now(), thumb: String((meta && meta.thumb) || '') });
    while (list.length > HIST_MAX) {
      const old = list.pop();
      if (old && validId(old.id)) fs.promises.unlink(histFile(old.id)).catch(() => {});
    }
    await writeHistIndex(list);
    return id;
  }));
  ipcMain.handle('capture-read-hist', async (_e, id) => {
    if (!validId(id)) return null;
    try { return await fs.promises.readFile(histFile(id)); } catch { return null; }
  });
  ipcMain.handle('capture-delete-hist', (_e, id) => withHistLock(async () => {
    if (!validId(id)) return;
    await writeHistIndex((await readHistIndex()).filter((x) => x.id !== id));
    fs.promises.unlink(histFile(id)).catch(() => {});
  }));
  ipcMain.handle('captures-clear', () => withHistLock(async () => {
    const list = await readHistIndex();
    await writeHistIndex([]);
    for (const x of list) if (x && validId(x.id)) fs.promises.unlink(histFile(x.id)).catch(() => {});
  }));

  ipcMain.handle('export-pdf', async (_e, pages) => {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), `Board-${stamp()}.pdf`),
      filters: [{ name: 'PDF document', extensions: ['pdf'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await imagePage(pagesHtml(pages), async (w) => {
      const pdf = await w.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
      await fs.promises.writeFile(r.filePath, pdf);
    });
    return r.filePath;
  });
  ipcMain.handle('export-svg', async (_e, svg) => {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), `Board-${stamp()}.svg`),
      filters: [{ name: 'SVG vector image', extensions: ['svg'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await fs.promises.writeFile(r.filePath, String(svg || ''), 'utf8');
    return r.filePath;
  });
  ipcMain.handle('print-images', (_e, pages) => imagePage(pagesHtml(pages), (w) => new Promise((res) => {
    w.webContents.print({ printBackground: true, landscape: true }, (ok) => res(ok));
  })));

  ipcMain.handle('interactive', (_e, on) => {
    if (!win) return;
    passMode = !on;
    setOverUi(false);
    if (on) {
      win.setIgnoreMouseEvents(false);
      win.setFocusable(true);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.focus();
    } else {
      win.setIgnoreMouseEvents(true, { forward: true });
      win.blur();
      win.setFocusable(false);
      win.setAlwaysOnTop(true, 'screen-saver');
    }
    syncPoll();
  });

  // Live zoom. The Windows magnifier always works on all screens together, so with more than one screen (and where Windows refuses)
  // the answer is false, and the window enlarges a live picture of its own screen instead.
  const lzCache = path.join(app.getPath('userData'), 'livezoom');
  livezoom.onEnd(() => send('livezoom-ended'));
  // fixed zoom: which part of the window can be seen
  livezoom.onView((r) => { if (!win || win.isDestroyed()) return; const v = screen.screenToDipRect(null, r), b = win.getBounds(); send('livezoom-view', { x: v.x - b.x, y: v.y - b.y, w: v.width, h: v.height }); });
  ipcMain.handle('lz-start', (_e, o) => (selfTestDir ? !!o.pretend : screen.getAllDisplays().length > 1 ? false : livezoom.on(lzCache, o)));
  ipcMain.handle('lz-set', (_e, n) => livezoom.level(+n || 1));
  ipcMain.handle('lz-fix', (_e, yes) => livezoom.fix(!!yes));
  ipcMain.handle('lz-stop', (_e, animate) => livezoom.off(!!animate));
  if (!selfTestDir) setTimeout(() => livezoom.prepare(lzCache), 30000);

  ipcMain.handle('lz-keys', (_e, on) => { lzWanted = !!on; syncLiveZoomKeys(); });

  // keep the overlay out of screen captures (needed while it shows a live picture of the screen itself)
  ipcMain.handle('protect', (_e, on) => { if (win) win.setContentProtection(!!on); });

  ipcMain.handle('cursor-pos', () => {
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    return { x: p.x - b.x, y: p.y - b.y };
  });

  ipcMain.handle('capture-screen', async (_e, whole) => {
    const img = whole ? await grabDisplay(currentDisplay()) : await grabWindowArea();
    const { width: w, height: h } = img.getSize(), data = img.toBitmap();
    return data.length === w * h * 4 ? { w, h, data } : { png: img.toPNG() };
  });

  ipcMain.handle('list-windows', async () => {
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 320, height: 200 } });
    return sources
      .filter((s) => s.name !== 'MultiBoard' && !s.thumbnail.isEmpty())
      .map((s) => ({ id: s.id, name: s.name, thumb: s.thumbnail.toDataURL() }));
  });

  ipcMain.handle('capture-window', async (_e, id) => {
    const d = currentDisplay();
    const sf = d.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width: Math.round(d.size.width * sf), height: Math.round(d.size.height * sf) },
    });
    const s = sources.find((x) => x.id === id);
    return s && !s.thumbnail.isEmpty() ? s.thumbnail.toPNG() : null;
  });

  // ---- saving pictures. The window encodes (png / jpg / webp); main only writes.
  const FILTERS = { png: { name: 'PNG image', extensions: ['png'] }, jpg: { name: 'JPEG image', extensions: ['jpg'] }, webp: { name: 'WebP image', extensions: ['webp'] } };
  ipcMain.handle('save-image', async (_e, buf, ext) => {
    ext = FILTERS[ext] ? ext : 'png';
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('pictures'), fileName(ext)),
      filters: [FILTERS[ext]],
    });
    if (r.canceled || !r.filePath) return null;
    await fs.promises.writeFile(r.filePath, Buffer.from(buf));
    return r.filePath;
  });
  ipcMain.handle('save-auto', async (_e, buf, ext) => {
    ext = FILTERS[ext] ? ext : 'png';
    await fs.promises.mkdir(settings.file.folder, { recursive: true });
    return writeUnique(settings.file.folder, fileName(ext), Buffer.from(buf));
  });
  ipcMain.handle('save-many', async (_e, bufs, ext) => {
    ext = FILTERS[ext] ? ext : 'png';
    const r = await dialog.showOpenDialog(win, { title: 'Choose a folder for the pictures', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const base = `Pages-${stamp()}`;
    for (let i = 0; i < bufs.length; i++) await writeUnique(r.filePaths[0], `${base}-${p2(i + 1)}.${ext}`, Buffer.from(bufs[i]));
    return r.filePaths[0];
  });
  ipcMain.handle('open-with', async (_e, buf, ext) => {
    const file = await writeUnique(app.getPath('temp'), fileName(FILTERS[ext] ? ext : 'png'), Buffer.from(buf));
    const prog = settings.file.external;
    if (prog) {
      const args = (String(settings.file.externalArgs || '').match(/"([^"]*)"|'([^']*)'|\S+/g) || [])
        .map((s) => ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")) ? s.slice(1, -1) : s));
      await new Promise((res, rej) => {
        const child = spawn(prog, [...args, file], { detached: true, stdio: 'ignore' });
        child.once('error', rej);
        child.once('spawn', () => { child.unref(); res(); });
      });
      return file;
    }
    const err = await shell.openPath(file);
    if (err) throw new Error(err);
    return file;
  });

  // ---- text recognition, using the OCR engine that ships with Windows
  ipcMain.handle('ocr', async (_e, buf) => {
    const img = path.join(app.getPath('temp'), `multiboard-ocr-${Date.now()}.png`);
    await fs.promises.writeFile(img, Buffer.from(buf));
    try {
      const out = await new Promise((res, rej) => {
        const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'ocr.ps1').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), '-Path', img], { windowsHide: true });
        let so = '', se = '';
        ps.stdout.on('data', (d) => { so += d.toString('utf8'); });
        ps.stderr.on('data', (d) => { se += d.toString('utf8'); });
        ps.on('error', rej);
        ps.on('close', (code) => (code === 0 ? res(so) : rej(new Error(se.split('\n')[0] || 'OCR failed'))));
      });
      return JSON.parse(out.trim() || '[]');
    } finally {
      fs.promises.unlink(img).catch(() => {});
    }
  });

  // Electron 45 replaced clipboard.writeImage with the web-style ClipboardItem API
  ipcMain.handle('copy-image', async (_e, buf) => {
    if (selfTestDir) return; // the self-test never touches the user's clipboard
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(buf)], { type: 'image/png' }) })]);
  });
  ipcMain.handle('copy-text', async (_e, text) => { if (!selfTestDir) await clipboard.writeText(String(text)); });

  ipcMain.handle('save-board', async (_e, json) => {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), `Project-${stamp()}.mboard`),
      filters: [{ name: 'MultiBoard project', extensions: ['mboard'] }],
    });
    if (r.canceled || !r.filePath) return null;
    await fs.promises.writeFile(r.filePath, json, 'utf8');
    return r.filePath;
  });

  ipcMain.handle('open-board', async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'MultiBoard project', extensions: ['mboard', 'json'] }],
    });
    if (r.canceled || !r.filePaths[0]) return null;
    return fs.promises.readFile(r.filePaths[0], 'utf8');
  });

  ipcMain.handle('source-id', async () => {
    const d = currentDisplay();
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
    const s = sources.find((x) => x.display_id === String(d.id)) || sources[0];
    const b = win.getBounds();
    return {
      id: s.id, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor),
      // where the overlay sits inside that display, as fractions
      ox: (b.x - d.bounds.x) / d.bounds.width, oy: (b.y - d.bounds.y) / d.bounds.height, fw: b.width / d.bounds.width, fh: b.height / d.bounds.height,
    };
  });

  ipcMain.handle('rec-start', async (_e, ext) => {
    const dir = path.join(app.getPath('videos'), 'MultiBoard');
    await fs.promises.mkdir(dir, { recursive: true });
    const rext = ext === 'mp4' ? 'mp4' : 'webm';
    const file = await writeUnique(dir, `Recording-${stamp()}.${rext}`, Buffer.alloc(0));
    const stream = fs.createWriteStream(file, { flags: 'r+' });
    const state = { file, stream, err: null };
    stream.on('error', (err) => { state.err = err; });
    rec = state;
    syncPauseKey();
    return file;
  });
  ipcMain.handle('rec-chunk', (_e, buf) => {
    if (!rec) return;
    if (rec.err) throw rec.err;
    rec.stream.write(Buffer.from(buf));
  });
  ipcMain.handle('rec-stop', async () => {
    if (!rec) return null;
    const r = rec;
    rec = null;
    syncPauseKey();
    if (r.err) { try { r.stream.destroy(); } catch {} throw r.err; }
    await new Promise((res, rej) => {
      r.stream.once('error', rej);
      r.stream.end(res);
    });
    return r.file;
  });

  // ---- helper-powered features (active window, window controls, scrolling capture, DemoType)
  const toWinRect = (r, name) => {
    const d = screen.screenToDipRect(null, { x: r.l, y: r.t, width: Math.max(1, r.r - r.l), height: Math.max(1, r.b - r.t) });
    const b = win.getBounds();
    return { x: d.x - b.x, y: d.y - b.y, w: d.width, h: d.height, name: name || r.name || '', type: r.type || '' };
  };
  const physPoint = (x, y) => { const b = win.getBounds(); return screen.dipToScreenPoint({ x: Math.round(b.x + x), y: Math.round(b.y + y) }); };
  ipcMain.handle('win-active', async () => {
    const r = await helper.call('fg');
    return r && r.title ? toWinRect(r, r.title) : null;
  });
  ipcMain.handle('pin-window', async () => {
    const r = await helper.call('pin');
    if (r && r.error) throw new Error(r.error);
    return r;
  });
  const WC_KEYS = { Return: 'enter', Space: 'enter', Escape: 'esc', Up: 'up' };
  let wcRegistered = [];
  const wcOff = () => {
    for (const k of wcRegistered.splice(0)) { try { globalShortcut.unregister(k); } catch { /* not registered */ } }
  };
  let scrollEscOn = false;
  const scrollEscOff = () => {
    if (!scrollEscOn) return;
    scrollEscOn = false;
    try { globalShortcut.unregister('Escape'); } catch { /* not registered */ }
  };
  ipcMain.handle('wc-start', async () => {
    await helper.call('ping');
    wcOff();
    for (const [k, v] of Object.entries(WC_KEYS)) {
      try { if (globalShortcut.register(k, () => send('wc-key', v))) wcRegistered.push(k); } catch { /* key in use */ }
    }
  });
  ipcMain.handle('wc-stop', () => { wcOff(); });
  ipcMain.handle('scroll-esc', (_e, on) => {
    if (on) {
      scrollEscOff();
      try { scrollEscOn = globalShortcut.register('Escape', () => send('scroll-cancel')); } catch { scrollEscOn = false; }
    } else scrollEscOff();
  });
  ipcMain.handle('wc-at', async () => {
    const c = screen.getCursorScreenPoint(), p = screen.dipToScreenPoint(c);
    const r = await helper.call('at', p.x + ' ' + p.y, 4000);
    return r && !r.error ? toWinRect(r) : null;
  });
  ipcMain.handle('wc-up', async () => {
    const r = await helper.call('up', '', 4000);
    return r && !r.error ? toWinRect(r) : null;
  });
  ipcMain.handle('scroll-step', async (_e, x, y, notches, dir) => {
    const p = physPoint(x, y);
    await helper.call('wheel', p.x + ' ' + p.y + ' ' + (dir < 0 ? 120 : -120) + ' ' + Math.max(1, notches | 0), 8000);
  });
  ipcMain.handle('type-text', async (_e, text, ms) => {
    const t = String(text || '');
    const m = Math.max(0, Math.min(400, ms | 0));
    await helper.call('type', m + ' ' + Buffer.from(t, 'utf16le').toString('base64'), 20000 + t.length * (m + 12));
  });
  ipcMain.handle('helper-warm', () => helper.warm());

  // ---- DemoMirror: a full-screen copy of one monitor on another
  ipcMain.handle('mirror-start', async (_e, srcId, dstId, fit) => {
    if (mirrorWin) { mirrorWin.destroy(); mirrorWin = null; }
    const all = screen.getAllDisplays();
    const src = all.find((d) => d.id === srcId), dst = all.find((d) => d.id === dstId);
    if (!src || !dst || src.id === dst.id) throw new Error('Choose two different screens');
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
    const s = sources.find((x) => x.display_id === String(src.id));
    if (!s) throw new Error('That screen cannot be captured');
    mirrorWin = new BrowserWindow({
      x: dst.bounds.x, y: dst.bounds.y, width: dst.bounds.width, height: dst.bounds.height,
      frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#000000', show: false,
      webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    mirrorWin.setMenu(null);
    mirrorWin.on('closed', () => { mirrorWin = null; if (win && !win.isDestroyed()) win.webContents.send('command', 'mirror-closed'); });
    await mirrorWin.loadFile(path.join(__dirname, 'mirror.html'), { query: { id: s.id, fit: fit || 'fit' } });
    mirrorWin.show();
    return true;
  });
  ipcMain.handle('mirror-stop', () => { if (mirrorWin) mirrorWin.destroy(); mirrorWin = null; });
  ipcMain.handle('mirror-state', () => !!mirrorWin);

  ipcMain.handle('renderer-ready', () => {
    perf('renderer-ready');
    windowReady = true;
    lzWanted = false; syncLiveZoomKeys(); livezoom.off(false); if (win) win.setContentProtection(false); // the page may have been loaded again while live zoom was on
    for (const [n, a] of pendingCmds.splice(0)) send(n, a);
  });
  ipcMain.handle('sleep-window', () => {
    if (!win || selfTestDir) return;
    wcOff(); scrollEscOff();
    sleeping = true; windowReady = false;
    win.destroy();
  });

  ipcMain.handle('show-item', (_e, file) => shell.showItemInFolder(String(file)));
  ipcMain.handle('hide', () => win && win.hide());
  ipcMain.handle('quit', () => app.quit());
}

if (!selfTestDir && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // "MultiBoard --cmd=snip" drives the copy that is already running
  const cliCommand = (argv) => {
    const a = (argv || []).find((x) => String(x).startsWith('--cmd='));
    if (!a) return false;
    const cmd = a.slice(6);
    if (cmd.startsWith('shot:')) {
      if (win) win.webContents.capturePage().then((img) => fs.promises.writeFile(cmd.slice(5), img.toPNG())).catch(() => {});
    } else if (cmd.startsWith('state:')) {
      // diagnostics: what the window reports about itself
      if (win) win.webContents.executeJavaScript('JSON.stringify({ errors: MB.errors, state: MB.x.state(), busy: MB.f.busy(), mode: MB.S.mode, toasts: [...document.querySelectorAll(".toast")].map((t) => t.textContent) })')
        .then((j) => fs.promises.writeFile(cmd.slice(6), j)).catch((e) => fs.promises.writeFile(cmd.slice(6), String(e)));
    } else if (cmd.startsWith('metrics:')) {
      // how much memory each of the program's processes uses (KB)
      fs.promises.writeFile(cmd.slice(8), JSON.stringify(app.getAppMetrics().map((m) => ({ type: m.type, ws: m.memory.workingSetSize, priv: m.memory.privateBytes || 0 })))).catch(() => {});
    } else if (cmd === 'toggle-visible') toggleVisible();
    else if (cmd.includes('@')) send(cmd.slice(0, cmd.indexOf('@')), cmd.slice(cmd.indexOf('@') + 1)); // e.g. --cmd=wc-key@enter
    else send(cmd);
    return true;
  };
  app.on('window-all-closed', () => { /* the tray keeps running while the window sleeps */ });
  let quitReady = false;
  app.on('before-quit', (e) => {
    if (quitReady || selfTestDir || !win || win.isDestroyed() || !windowReady) return;
    e.preventDefault();
    // ask the window to commit open text and write the latest board before the process exits
    const flush = win.webContents.executeJavaScript('window.MB && MB.flushNow ? MB.flushNow().then(() => true, () => false) : true');
    const timeout = new Promise((r) => setTimeout(() => r('timeout'), 5000));
    Promise.race([flush, timeout]).catch(() => false).then(async (ok) => {
      if (ok === false || ok === 'timeout') {
        const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Quit anyway', 'Cancel'], defaultId: 1, cancelId: 1, message: 'The last changes could not be saved.', detail: 'Quit anyway and lose them, or cancel and try again.' });
        if (r.response === 1) return;
      }
      quitReady = true; app.quit();
    });
  });
  app.on('will-quit', () => { helper.stop(); livezoom.quit(); });
  app.on('second-instance', (_e, argv) => { if (!cliCommand(argv)) send('draw'); });
  app.whenReady().then(() => {
    perf('app-ready');
    loadSettings();
    registerIpc();
    if (!selfTestDir) {
      registerHotkeys();
      createTray();
    }
    createWindow();
    screen.on('display-metrics-changed', () => {
      if (win) win.setBounds(currentDisplay().bounds);
    });
    screen.on('display-added', () => send('screens'));
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
