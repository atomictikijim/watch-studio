'use strict';

/* Watch Studio — Electron main process.
 *
 * Owns the window, the menu and every filesystem write. The renderer is the
 * existing browser app untouched apart from calling desktop.saveFile(), so it
 * never needs Node access. Keep contextIsolation on, sandbox on, nodeIntegration off.
 */

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, screen } = require('electron');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { subsetFace } = require('./font-subset');

const APP_NAME = 'Watch Studio';
const isDev = process.argv.includes('--dev');

const DEFAULT_WIDTH = 1440;
const DEFAULT_HEIGHT = 900;
const MIN_WIDTH = 1100;
const MIN_HEIGHT = 620;

/** @type {BrowserWindow | null} */
let mainWindow = null;

app.setName(APP_NAME);
app.setAppUserModelId('studio.watch.app');

/* A test run points this at a throwaway folder so it can drive the app without reading
 * or writing the build saved in the real profile. Nothing else sets it. */
if (process.env.WS_USER_DATA) app.setPath('userData', path.resolve(process.env.WS_USER_DATA));

/* ---------------- window state ---------------- */

function statePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

/* A remembered position is only a hint. The display it was saved on may have
 * been unplugged, resized or rescaled since, and a window that opens off-screen
 * cannot be dragged back. Every restore is therefore clamped into the work area
 * of the display it now belongs to (work area = screen minus taskbar). */
function fitToDisplay(bounds) {
  const area = screen.getDisplayMatching(bounds).workArea;
  const width = Math.max(Math.min(bounds.width, area.width), Math.min(MIN_WIDTH, area.width));
  const height = Math.max(Math.min(bounds.height, area.height), Math.min(MIN_HEIGHT, area.height));
  return {
    width,
    height,
    x: Math.min(Math.max(bounds.x, area.x), area.x + area.width - width),
    y: Math.min(Math.max(bounds.y, area.y), area.y + area.height - height)
  };
}

function loadWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    if (!raw || typeof raw.width !== 'number' || typeof raw.height !== 'number') return null;
    return fitToDisplay({
      x: typeof raw.x === 'number' ? raw.x : 0,
      y: typeof raw.y === 'number' ? raw.y : 0,
      width: raw.width,
      height: raw.height
    });
  } catch (err) {
    return null;
  }
}

/* First run: open at the intended size, or the work area if it is smaller, centred. */
function defaultWindowState() {
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.min(DEFAULT_WIDTH, area.width);
  const height = Math.min(DEFAULT_HEIGHT, area.height);
  return fitToDisplay({
    width,
    height,
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2)
  });
}

function storeWindowState() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized()) return;
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(mainWindow.getBounds()), 'utf8');
  } catch (err) {
    /* a missing window state is not worth interrupting anyone over */
  }
}

/* ---------------- export folder ---------------- */

/* Where the one-click copy writes. Remembered in settings.json beside the saved build;
 * first run points at OneDrive when it is there, because that is a folder which reaches
 * another computer with no network code in this app at all. */

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function readSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch (err) {
    return {};
  }
}

function isFolder(dir) {
  try { return fs.statSync(dir).isDirectory(); } catch (err) { return false; }
}

function defaultExportFolder() {
  /* A check run writes into its own profile, never into the real OneDrive. */
  if (process.env.WS_USER_DATA) return path.join(app.getPath('userData'), 'exports');
  const oneDrive = path.join(app.getPath('home'), 'OneDrive');
  return isFolder(oneDrive) ? oneDrive : app.getPath('documents');
}

function exportFolder() {
  const chosen = readSettings().exportFolder;
  return typeof chosen === 'string' && isFolder(chosen) ? chosen : defaultExportFolder();
}

function saveExportFolder(dir) {
  const settings = readSettings();
  settings.exportFolder = dir;
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings), 'utf8');
  } catch (err) {
    /* remembering the folder is a convenience, not a promise */
  }
}

/* ---------------- menu ---------------- */

function sendMenu(action) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu', action);
}

function showAbout() {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: 'About ' + APP_NAME,
    message: APP_NAME + ' ' + app.getVersion(),
    detail: 'Plan and price watch builds, and design a custom dial for a dial maker.\n\n' +
      'Electron ' + process.versions.electron + ' · Chromium ' + process.versions.chrome + '\n' +
      'Artwork and specs are saved wherever you choose. Nothing leaves this computer.',
    buttons: ['OK']
  });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Open build…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open-build') },
        { label: 'Save build…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenu('save-build') },
        { label: 'Send to maker…', click: () => sendMenu('maker-bundle') },
        { type: 'separator' },
        { label: 'Restore a backup…', click: () => sendMenu('restore-backup') },
        { type: 'separator' },
        { label: 'Export build sheet (PDF)…', accelerator: 'CmdOrCtrl+P', click: () => sendMenu('export-pdf') },
        { label: 'Copy build sheet to export folder', accelerator: 'CmdOrCtrl+Shift+P', click: () => sendMenu('copy-pdf') },
        { label: 'Choose export folder…', click: () => sendMenu('choose-folder') },
        { type: 'separator' },
        { label: 'Export dial spec…', accelerator: 'CmdOrCtrl+E', click: () => sendMenu('export-spec') },
        { label: 'Export dial artwork (SVG)…', accelerator: 'CmdOrCtrl+Shift+E', click: () => sendMenu('export-svg') },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Help',
      submenu: [{ label: 'About ' + APP_NAME, click: showAbout }]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ---------------- window ---------------- */

function createWindow() {
  const bounds = loadWindowState() || defaultWindowState();
  const area = screen.getDisplayMatching(bounds).workArea;

  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: Math.min(MIN_WIDTH, area.width),
    minHeight: Math.min(MIN_HEIGHT, area.height),
    show: false,
    backgroundColor: '#0e1216',
    title: APP_NAME,
    icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: true
    }
  });

  // Windows adds a resize frame the requested size does not include, so the real
  // window can be a few pixels larger than the work area. Re-clamp once against
  // the bounds Windows actually gave us.
  const actual = mainWindow.getBounds();
  const fitted = fitToDisplay(actual);
  if (actual.x !== fitted.x || actual.y !== fitted.y ||
      actual.width !== fitted.width || actual.height !== fitted.height) {
    mainWindow.setBounds(fitted);
  }

  mainWindow.once('ready-to-show', () => mainWindow.show());

  /* The newest change is already here, so writing it on the way out is all a close
   * needs; nothing has to be asked of the page that is being torn down. */
  mainWindow.on('close', () => {
    flushBuildState(true);      // a close always tries, whatever the failure backoff
    storeWindowState();
  });
  mainWindow.on('closed', () => { mainWindow = null; });

  // Nothing in this app opens a second window or navigates away.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
}

/* ---------------- saved build ---------------- */

/* The saved build lives here and nowhere else. Every change is written through from
 * the renderer, whole (temp file + rename) so a kill in the middle of a write leaves
 * the previous copy intact rather than a truncated one. */

const MAX_BUILD_BYTES = 16 * 1024 * 1024;

function buildPath() {
  return path.join(app.getPath('userData'), 'build-state.json');
}

function readBuildState() {
  try {
    const raw = fs.readFileSync(buildPath(), 'utf8');
    if (!raw || raw.length > MAX_BUILD_BYTES) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

/* Dragging the hands re-sends the state dozens of times a second, so the newest text
 * is held here and written at most once every 150 ms, plus once when the window
 * closes. Keeping the pending text on this side is what makes the close flush
 * possible: the renderer is already being torn down by then. */

const WRITE_GAP_MS = 150;          // after an isolated change
const BIG_WRITE_GAP_MS = 1000;     // while a drag continues on a large build
const BIG_BUILD_BYTES = 256 * 1024;
const BURST_MS = 250;              // changes closer together than this are a burst
const RETRY_BASE_MS = 500;         // first retry after a failed write
const RETRY_MAX_MS = 8000;         // and never wait longer than this between tries

let currentBuild = null;    // newest state as sent by the page
let buildDirty = false;     // something has changed since the last write
let buildTimer = null;
let lastBuildWrite = 0;
let lastArrival = 0;
let lastBuildBytes = 0;
let buildFailures = 0;      // consecutive failed writes
let buildRetryAt = 0;       // no attempt before this, so failures back off

function queueBuildState(state) {
  if (!state || typeof state !== 'object') return false;
  currentBuild = state;
  return scheduleWrite();
}

/* A drag fires changes many times a second. With a small state that is nothing, but
 * a dial carrying an uploaded logo makes the file megabytes, so a burst is written
 * less often: the gap follows the size of what was last written. */
function writeGap(bursting) {
  if (!bursting) return WRITE_GAP_MS;
  return lastBuildBytes > BIG_BUILD_BYTES ? BIG_WRITE_GAP_MS : WRITE_GAP_MS;
}

/* A failed write keeps the build dirty, so the next change or the close writes it again
 * instead of the change being dropped. Each failure also holds the next attempt back
 * further (0.5 s, 1 s, 2 s ... up to 8 s): a drag keeps sending changes while the file
 * cannot be written, and every attempt re-serialises the whole build. */
function failBuildWrite() {
  buildFailures += 1;
  buildRetryAt = Date.now() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, buildFailures - 1));
  return false;
}

function scheduleWrite() {
  buildDirty = true;
  if (buildTimer) return true;
  const now = Date.now();
  const bursting = now - lastArrival < BURST_MS;
  lastArrival = now;
  let due = lastBuildWrite + writeGap(bursting);
  if (buildRetryAt > due) due = buildRetryAt;   // backing off after a failed write
  const wait = due - now;
  if (wait <= 0) return flushBuildState();
  buildTimer = setTimeout(flushBuildState, wait);
  return true;
}

/* Written to a temp file of this process's own and renamed into place. A stale file, a
 * directory, or a file another program holds open at some fixed temp name is then
 * something the writer never touches, so it cannot block a save. Leftovers from a write
 * that never finished are swept at startup. */
function writeBuildFile(target, text) {
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, text, 'utf8');
  fs.renameSync(temp, target);
}

/* Anything beside the build named like a temp file is left over from a write that never
 * finished: only this process writes, and its own temp is not created yet. */
function sweepTempFiles() {
  const dir = app.getPath('userData');
  let names = [];
  try { names = fs.readdirSync(dir); } catch (err) { return; }
  for (const name of names) {
    if (!/^build-state\.json(\.\d+)?\.tmp$/.test(name)) continue;
    const file = path.join(dir, name);
    try { fs.chmodSync(file, 0o666); } catch (err) { /* a directory, or already gone */ }
    try { fs.rmSync(file, { recursive: true, force: true }); } catch (err) { /* in use elsewhere */ }
  }
}

function flushBuildState(force) {
  if (buildTimer) { clearTimeout(buildTimer); buildTimer = null; }
  if (!currentBuild || !buildDirty) return true;
  if (!force && Date.now() < buildRetryAt) return false;   // the next change tries again
  const state = currentBuild;
  let text;
  try {
    text = JSON.stringify(state);
  } catch (err) {
    return failBuildWrite();
  }
  if (!text || text.length > MAX_BUILD_BYTES) return failBuildWrite();
  const target = buildPath();
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    /* The copy as it stands, before this write replaces it. Never on the 150 ms cadence:
     * the gap keeps a backup every ten minutes or so rather than one per keystroke. */
    if (Date.now() - lastBackupAt >= BACKUP_GAP_MS) takeBackup(false);
    writeBuildFile(target, text);
  } catch (err) {
    /* Still dirty on purpose: a retry (or the close) writes it instead of the change
     * being dropped. The previous copy of the file is still intact. */
    return failBuildWrite();
  }
  buildFailures = 0;
  buildRetryAt = 0;
  lastBuildBytes = text.length;
  lastBuildWrite = Date.now();
  buildDirty = false;      // only now is this change on disk
  return true;
}

ipcMain.on('state:read', (event) => { event.returnValue = readBuildState(); });
ipcMain.handle('state:send', (_event, state) => queueBuildState(state));
ipcMain.handle('state:flush', () => flushBuildState(true));

/* ---------------- rotating backups of the saved build ---------------- */

/* A write-through temp file already protects against a half-written save, but not against a
 * whole save that is wrong — a library that comes back mangled, a bench that overwrites the
 * one build worth keeping. Before a write replaces the file, the copy as it stood is kept:
 * at most once every ten minutes (a day of dragging the hands otherwise leaves thousands),
 * and the newest dozen in all. A backup is a plain copy of build-state.json, so restoring one
 * goes through the same validation a returning user's save does. */

const BACKUP_KEEP = 12;
/* A check run points WS_USER_DATA at a throwaway profile: it has seconds rather than weeks, so
 * it backs up on its second write, and there is no one there to click a native dialog. */
const TEST_MODE = Boolean(process.env.WS_USER_DATA);
const BACKUP_GAP_MS = TEST_MODE ? 1500 : 10 * 60 * 1000;

function backupsDir() {
  return path.join(app.getPath('userData'), 'backups');
}

const BACKUP_NAME = /^watch-build-\d{8}-\d{6}(?:-\d+)?(?:-broken)?\.json$/;
const BROKEN_NAME = /-broken\.json$/;

function backupStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
    pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
}

/* Two writes inside one second would land on one name, so a free one is found instead of
 * the earlier copy being replaced by a later one. */
function freeBackupPath(dir, stem, suffix) {
  let file = path.join(dir, stem + suffix + '.json');
  for (let n = 2; fs.existsSync(file); n += 1) file = path.join(dir, stem + '-' + n + suffix + '.json');
  return file;
}

let lastBackupAt = 0;

/* Oldest go first once there are more than BACKUP_KEEP, so the folder is bounded and the
 * newest twelve are the ones a restore offers. */
function pruneBackups() {
  const dir = backupsDir();
  let names = [];
  try { names = fs.readdirSync(dir); } catch (err) { return; }
  const files = [];
  for (const name of names) {
    if (!BACKUP_NAME.test(name)) continue;
    try { files.push({ name, at: fs.statSync(path.join(dir, name)).mtimeMs }); } catch (err) { /* gone */ }
  }
  files.sort((a, b) => b.at - a.at);
  for (const old of files.slice(BACKUP_KEEP)) {
    try { fs.rmSync(path.join(dir, old.name), { force: true }); } catch (err) { /* in use elsewhere */ }
  }
}

/* `broken` names a copy of a file that would not parse: it is kept so the weeks of work in
 * it can still be looked at, rather than being replaced by the defaults that follow. */
function takeBackup(broken) {
  const src = buildPath();
  let stat = null;
  try { stat = fs.statSync(src); } catch (err) { return null; }
  if (!stat.isFile() || !stat.size) return null;
  try {
    const dir = backupsDir();
    fs.mkdirSync(dir, { recursive: true });
    const file = freeBackupPath(dir, 'watch-build-' + backupStamp(), broken ? '-broken' : '');
    fs.copyFileSync(src, file);
    lastBackupAt = Date.now();
    pruneBackups();
    return file;
  } catch (err) {
    return null;   // a backup that cannot be written must not stop the save itself
  }
}

/* The copies on offer. A `-broken` copy is a file that would not parse, kept so it can still be
 * looked at; restoring one cannot work, so it is not offered as a choice. */
function listBackups() {
  const dir = backupsDir();
  let names = [];
  try { names = fs.readdirSync(dir); } catch (err) { return []; }
  const out = [];
  for (const name of names) {
    if (!BACKUP_NAME.test(name) || BROKEN_NAME.test(name)) continue;
    try {
      const stat = fs.statSync(path.join(dir, name));
      if (stat.isFile()) out.push({ name, at: stat.mtimeMs, bytes: stat.size });
    } catch (err) { /* gone */ }
  }
  return out.sort((a, b) => b.at - a.at).slice(0, BACKUP_KEEP);
}

/* A restore replaces the whole saved state, so the copy it replaces is taken at the pick
 * whatever the ten-minute gap between ordinary backups says: the one moment the old save
 * matters is the moment it is about to go. The newest change is flushed first, so what is
 * copied is the save as it stands rather than what was last written. `ok` is false only when
 * there is a save and it could not be copied — a restore that could not be undone. */
function backupBeforeRestore() {
  flushBuildState(true);
  let stat = null;
  try { stat = fs.statSync(buildPath()); } catch (err) { return { ok: true, name: null }; }
  if (!stat.isFile() || !stat.size) return { ok: true, name: null };   // nothing saved yet
  const file = takeBackup(false);
  return { ok: Boolean(file), name: file ? path.basename(file) : null };
}

/* A copy made at startup of a file that will not parse — before the first write replaces it
 * with defaults. What it did is remembered so the page can say so: a fresh bench that looks
 * like the old one, with no word said, is a build gone without a trace. */
let unreadableSave = null;   // { kept: 'watch-build-…-broken.json' | null }

function preserveUnreadableBuild() {
  unreadableSave = null;
  let text = '';
  try { text = fs.readFileSync(buildPath(), 'utf8'); } catch (err) { return; }
  if (!text) return;
  try { JSON.parse(text); return; } catch (err) { /* it is there and it will not parse */ }
  const file = takeBackup(true);
  unreadableSave = { kept: file ? path.basename(file) : null };
}

/* How much is saved right now, so a dialog never promises to keep something that is not there. */
function savedBytes() {
  try { return fs.statSync(buildPath()).size; } catch (err) { return 0; }
}

function whenWords(ms) {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

ipcMain.handle('backups:list', () => listBackups().map((b) => ({
  name: b.name,
  at: new Date(b.at).toISOString(),
  bytes: b.bytes
})));

ipcMain.handle('backups:read', (_event, payload) => {
  const name = String((payload && payload.name) || '');
  if (!BACKUP_NAME.test(name)) return { ok: false };
  try {
    return { ok: true, text: fs.readFileSync(path.join(backupsDir(), name), 'utf8') };
  } catch (err) {
    return { ok: false };
  }
});

/* Read once by the page at startup: whether the save it is about to replace was readable, and
 * whether there is an earlier copy worth pointing at. */
ipcMain.handle('backups:notice', () => ({
  unreadable: Boolean(unreadableSave),
  kept: unreadableSave ? unreadableSave.kept : null,
  restorable: unreadableSave ? listBackups().length : 0
}));

/* The list is the dialog: the newest six backups are its buttons, each labelled with when it
 * was taken, so restoring is a choice between dates rather than a file path to remember. */
ipcMain.handle('backups:choose', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const list = listBackups();
  if (!list.length) {
    if (!TEST_MODE) {
      dialog.showMessageBox(owner, {
        type: 'info',
        title: 'No backups yet',
        message: 'There is no earlier copy of the saved builds to restore.',
        detail: 'Watch Studio keeps a copy of the saved build before it replaces it — at most ' +
          'one every ten minutes, twelve in all — so a backup appears once the app has been ' +
          'used for a while.',
        buttons: ['OK']
      });
    }
    return { chosen: false };
  }
  let picked = null;
  if (TEST_MODE) {
    /* Nothing can click a native box in a check run, so the newest copy is the pick and the
     * rest of the handler — the copy taken first of all — runs as it does for a tester. */
    picked = list[0];
  } else {
    const shown = list.slice(0, 6);
    const buttons = shown.map((b) => whenWords(b.at) + ' · ' + Math.max(1, Math.round(b.bytes / 1024)) + ' KB');
    const result = await dialog.showMessageBox(owner, {
      type: 'warning',
      title: 'Restore a backup',
      message: 'Replace the bench and the build library with an earlier copy?',
      detail: 'The backup replaces everything saved: the bench, the build library, the dials and ' +
        'any parts added from links. ' + (savedBytes()
          ? 'The save as it is now is copied aside first, so restoring again undoes this.'
          : 'Nothing is saved yet, so there is nothing to keep first.'),
      buttons: buttons.concat('Cancel'),
      cancelId: shown.length,
      defaultId: 0,
      noLink: true
    });
    if (result.response >= shown.length) return { chosen: false };
    picked = shown[result.response];
  }
  /* The copy is taken here, between the pick and the replacement, so no caller can replace the
   * save without the undo copy being made first. A copy that cannot be written stops the
   * restore: better to change nothing than to promise an undo that does not exist. */
  const keep = backupBeforeRestore();
  if (!keep.ok) return { chosen: false, refusal: 'unbacked' };
  return { chosen: true, name: picked.name, at: new Date(picked.at).toISOString(), kept: keep.name };
});

/* ---------------- saving exports ---------------- */

const SVG_KINDS = ['svg'];
const TEXT_KINDS = ['txt', 'text'];

ipcMain.handle('file:save', async (event, payload) => {
  const data = payload || {};
  const kind = String(data.kind || 'txt').toLowerCase();
  const isSvg = SVG_KINDS.indexOf(kind) !== -1;
  const isText = TEXT_KINDS.indexOf(kind) !== -1;
  if (!isSvg && !isText) return { saved: false, error: 'unsupported kind' };

  const safeName = String(data.name || (isSvg ? 'dial.svg' : 'dial-spec.txt'))
    .replace(/[\\/:*?"<>|]+/g, '-')
    .slice(0, 120);

  const filters = isSvg
    ? [{ name: 'SVG artwork', extensions: ['svg'] }]
    : [{ name: 'Text file', extensions: ['txt'] }];

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showSaveDialog(owner, {
    title: isSvg ? 'Save dial artwork' : 'Save dial spec',
    defaultPath: path.join(app.getPath('documents'), safeName),
    filters,
    properties: ['createDirectory', 'showOverwriteConfirmation']
  });

  if (result.canceled || !result.filePath) return { saved: false };

  try {
    await fsp.writeFile(result.filePath, String(data.content == null ? '' : data.content), 'utf8');
    return { saved: true, path: result.filePath };
  } catch (err) {
    dialog.showMessageBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The file was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
});

/* ---------------- the build as a file ---------------- */

/* `.watchbuild` is one JSON document: the bench's parts, time and toolkit, the dial design it
 * points at (artwork and logo embedded), and any parts added from a supplier link, so a file
 * opened on another PC is the build it was. The dialog lives here, as every file does; the
 * page assembles and validates the document itself. */

const BUILD_MAX_BYTES = 24 * 1024 * 1024;
const BUILD_EXT = 'watchbuild';

function safeStem(name) {
  const stem = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return stem || 'Watch build';
}

ipcMain.handle('build:save', async (event, payload) => {
  const data = payload || {};
  const text = String(data.content == null ? '' : data.content);
  if (!text || text.length > BUILD_MAX_BYTES) return { saved: false, error: 'unsupported build' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showSaveDialog(owner, {
    title: 'Save build',
    defaultPath: path.join(app.getPath('documents'), safeStem(data.name) + '.' + BUILD_EXT),
    filters: [{ name: 'Watch build', extensions: [BUILD_EXT] }],
    properties: ['createDirectory', 'showOverwriteConfirmation']
  });

  if (result.canceled || !result.filePath) return { saved: false };
  /* Typing a name without the extension is the normal case in a save dialog, so the file is
   * still a .watchbuild and still opens by double-click once it is associated. */
  const file = new RegExp('\\.' + BUILD_EXT + '$', 'i').test(result.filePath)
    ? result.filePath
    : result.filePath + '.' + BUILD_EXT;

  try {
    await fsp.writeFile(file, text, 'utf8');
    return { saved: true, path: file };
  } catch (err) {
    dialog.showMessageBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The build file was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
});

function readBuildFile(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > BUILD_MAX_BYTES) {
      return { opened: false, error: 'That file is too big to be a build.' };
    }
    return { opened: true, path: file, name: path.basename(file), content: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    return { opened: false, error: 'That file could not be read.' };
  }
}

ipcMain.handle('build:open', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(owner, {
    title: 'Open a build',
    defaultPath: app.getPath('documents'),
    filters: [
      { name: 'Watch build', extensions: [BUILD_EXT] },
      { name: 'All files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) return { opened: false };
  return readBuildFile(result.filePaths[0]);
});

/* ---------------- the maker bundle ---------------- */

/* One folder to send: the build file it can open, the dial artwork, the maker's spec and the
 * logo on its own, because a logo is also a file a dial printer wants. The page assembles
 * every part of it; this writes them into a folder named after the build, under whichever
 * folder was picked. */

ipcMain.handle('maker:bundle', async (event, payload) => {
  const data = payload || {};
  const files = Array.isArray(data.files) ? data.files.slice(0, 8) : [];
  if (!files.length) return { saved: false, error: 'empty bundle' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(owner, {
    title: 'Choose a folder for the maker bundle',
    buttonLabel: 'Send here',
    defaultPath: exportFolder(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) return { saved: false };

  const folder = path.join(result.filePaths[0], safeStem(data.name));
  const written = [];
  try {
    fs.mkdirSync(folder, { recursive: true });
    for (const f of files) {
      /* Only a plain name inside the folder: a name with a separator or a leading dot is not
       * something the page has any business writing. */
      const name = path.basename(String((f && f.name) || ''));
      if (!name || name.charAt(0) === '.') continue;
      const target = path.join(folder, name);
      if (f && typeof f.base64 === 'string' && f.base64) {
        await fsp.writeFile(target, Buffer.from(f.base64, 'base64'));
      } else {
        await fsp.writeFile(target, String((f && f.text) == null ? '' : f.text), 'utf8');
      }
      written.push(name);
    }
  } catch (err) {
    dialog.showMessageBox(owner, {
      type: 'error',
      title: 'Could not send',
      message: 'The maker bundle was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
  if (!process.env.WS_USER_DATA && written.length) shell.showItemInFolder(path.join(folder, written[0]));
  return { saved: true, folder, files: written };
});

/* ---------------- PDF build sheet ---------------- */

const PDF_MAX_HTML = 8 * 1024 * 1024;

/* One print path for both commands: the sheet is laid out by a window of its own that
 * never shows and runs no scripts, so the PDF is exactly what the page drew. */
async function printSheet(html) {
  const temp = path.join(app.getPath('temp'), `ws-sheet-${process.pid}-${Date.now()}.html`);
  const sheet = new BrowserWindow({
    show: false,
    webPreferences: { javascript: false, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });

  try {
    await fsp.writeFile(temp, html, 'utf8');
    await sheet.loadFile(temp);
    return await sheet.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      preferCSSPageSize: true,
      /* A sheet that runs to more than one page says so at the foot of each. */
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;padding:0 13mm;text-align:right;' +
        'font:8px \'Segoe UI\',sans-serif;color:#8b949e;">Page ' +
        '<span class="pageNumber"></span> of <span class="totalPages"></span></div>'
    });
  } finally {
    if (!sheet.isDestroyed()) sheet.destroy();
    try { fs.rmSync(temp, { force: true }); } catch (err) { /* the OS sweeps its own temp */ }
  }
}

/* Date and time of the copy, in local time (UTC would stamp an evening copy with
 * tomorrow), so two copies of one design on one day are two sheets and a folder of
 * sheets still sorts itself. */
function datedSheetName(design) {
  const stem = String(design || '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
    ' ' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
  return 'Watch build sheet' + (stem ? ' - ' + stem : '') + ' - ' + stamp + '.pdf';
}

/* Two copies inside the same second would still land on one name: the copy always gets a
 * name of its own rather than replacing the sheet already in the folder. */
function freeSheetPath(folder, name) {
  const stem = name.replace(/\.pdf$/i, '');
  let file = path.join(folder, name);
  for (let n = 2; fs.existsSync(file); n += 1) file = path.join(folder, stem + ' (' + n + ').pdf');
  return file;
}

/* The sheet arrives as a finished HTML document from the page — inline SVG, inline
 * images, ordinary links, no scripts. It is laid out and printed by a window of its
 * own that never shows, so the PDF is exactly what the page drew and the app window
 * keeps whatever it was showing. An anchor in the sheet prints as a real link in the
 * PDF, which is how a part reaches its supplier. */
ipcMain.handle('file:pdf', async (event, payload) => {
  const data = payload || {};
  const html = String(data.html == null ? '' : data.html);
  if (!html || html.length > PDF_MAX_HTML) return { saved: false, error: 'unsupported sheet' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showSaveDialog(owner, {
    title: 'Save build sheet',
    defaultPath: path.join(exportFolder(), datedSheetName(data.design)),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation']
  });

  if (result.canceled || !result.filePath) return { saved: false };

  try {
    const pdf = await printSheet(html);
    await fsp.writeFile(result.filePath, pdf);
    return { saved: true, path: result.filePath };
  } catch (err) {
    dialog.showMessageBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The build sheet was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
});

/* One click: no dialog, straight into the remembered folder, then the folder opens with
 * the file selected. The folder is the only thing remembered, and it is a local path. */
async function copySheet(event, payload) {
  const data = payload || {};
  const html = String(data.html == null ? '' : data.html);
  if (!html || html.length > PDF_MAX_HTML) return { saved: false, error: 'unsupported sheet' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const folder = exportFolder();

  try {
    fs.mkdirSync(folder, { recursive: true });
    const file = freeSheetPath(folder, datedSheetName(data.design));
    const pdf = await printSheet(html);
    await fsp.writeFile(file, pdf);
    /* A check run keeps the desktop to itself. */
    if (!process.env.WS_USER_DATA) shell.showItemInFolder(file);
    return { saved: true, path: file, folder };
  } catch (err) {
    dialog.showMessageBox(owner, {
      type: 'error',
      title: 'Could not copy',
      message: 'The build sheet was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
}

/* Copies run one at a time: two clicks in quick succession would otherwise both pick the
 * same free name and the second would write over the sheet the first just wrote. */
let copyQueue = Promise.resolve();

ipcMain.handle('pdf:copy', (event, payload) => {
  const run = () => copySheet(event, payload);
  copyQueue = copyQueue.then(run, run);
  return copyQueue;
});

ipcMain.handle('folder:choose', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(owner, {
    title: 'Choose where build sheets are copied',
    defaultPath: exportFolder(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) {
    return { chosen: false, folder: exportFolder() };
  }
  saveExportFolder(result.filePaths[0]);
  return { chosen: true, folder: result.filePaths[0] };
});

/* A supplier listing the user added. Only http(s) reaches the browser, and a check run
 * (WS_USER_DATA) answers without opening one, so a test never leaves the desktop. */
ipcMain.handle('link:open', async (event, payload) => {
  const url = String((payload && payload.url) || '');
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return { opened: false };
  if (process.env.WS_USER_DATA) return { opened: false, suppressed: true };
  try {
    await shell.openExternal(url);
    return { opened: true };
  } catch (err) {
    return { opened: false };
  }
});

/* ---------------- the fonts installed on this PC ---------------- */

/* Windows lists its faces in the registry, one value per file. Reading that here — and
 * the family name out of the file itself — is what lets the designer offer every font
 * on the machine and, when a maker sheet has to stand alone, carry the font inside the
 * SVG. Only .ttf and .otf are used: an .ttc collection cannot be embedded by face.
 */

const FONT_REG_KEYS = [
  'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts',
  'HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'
];

function fontDirs() {
  const dirs = [];
  if (process.env.WINDIR) dirs.push(path.join(process.env.WINDIR, 'Fonts'));
  if (process.env.LOCALAPPDATA) dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'));
  return dirs.filter((dir) => { try { return fs.statSync(dir).isDirectory(); } catch (err) { return false; } });
}

/* The family and style out of the font's own name table: the registry label carries
 * "(TrueType)" and style words that are not family names, and a family name is what CSS
 * matches on. Reads only the table directory and the name table, never the whole file
 * (some Windows faces are 20 MB). */
function readFontNames(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(Math.min(4096, fs.fstatSync(fd).size));
    fs.readSync(fd, head, 0, head.length, 0);
    if (head.length < 12) return null;

    let base = 0;
    if (head.toString('latin1', 0, 4) === 'ttcf') {
      if (head.length < 16) return null;
      base = head.readUInt32BE(12);
    }
    if (base + 12 > head.length) return null;

    const numTables = head.readUInt16BE(base + 4);
    let offset = 0;
    let length = 0;
    for (let i = 0; i < numTables; i++) {
      const rec = base + 12 + i * 16;
      if (rec + 16 > head.length) break;
      if (head.toString('latin1', rec, rec + 4) === 'name') {
        offset = head.readUInt32BE(rec + 8);
        length = head.readUInt32BE(rec + 12);
        break;
      }
    }
    if (!offset || !length || length > 1024 * 1024) return null;

    const table = Buffer.alloc(length);
    fs.readSync(fd, table, 0, length, offset);
    if (table.length < 6) return null;

    const count = table.readUInt16BE(2);
    const strings = table.readUInt16BE(4);
    let family = '';
    let style = '';
    for (let i = 0; i < count; i++) {
      const rec = 6 + i * 12;
      if (rec + 12 > table.length) break;
      const platform = table.readUInt16BE(rec);
      const encoding = table.readUInt16BE(rec + 2);
      const nameId = table.readUInt16BE(rec + 6);
      const len = table.readUInt16BE(rec + 8);
      const at = strings + table.readUInt16BE(rec + 10);
      if (nameId !== 1 && nameId !== 2) continue;
      /* Windows strings here are UTF-16 big-endian; Node decodes little-endian, so the
       * bytes are swapped before decoding — reading them straight turned "Wagara Solid"
       * into CJK glyphs and lost every family name. */
      if (!(platform === 3 && encoding === 1) && platform !== 0) continue;
      if (at + len > table.length || len % 2 !== 0) continue;
      const raw = Buffer.from(table.subarray(at, at + len));
      raw.swap16();
      const text = raw.toString('utf16le').replace(/\u0000/g, '').trim();
      if (nameId === 1 && !family) family = text;
      if (nameId === 2 && !style) style = text;
    }
    return family ? { family, style } : null;
  } catch (err) {
    return null;
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch (err) { /* already closed */ } }
  }
}

let fontCache = null;

/* One entry per family, the regular face where there is a choice, so the picker lists a
 * font once and the file beside it is the one to embed. */
function installedFonts() {
  if (fontCache) return fontCache;
  const dirs = fontDirs();
  const seen = new Map();

  for (const key of FONT_REG_KEYS) {
    let listing = '';
    try {
      listing = execFileSync('reg.exe', ['query', key], { encoding: 'utf8', windowsHide: true });
    } catch (err) {
      continue;
    }
    for (const line of String(listing).split(/\r?\n/)) {
      const match = line.match(/^\s{4}(.+?)\s+REG_SZ\s+(.+?)\s*$/);
      if (!match) continue;
      const label = match[1];
      const name = match[2];
      if (!/\.(ttf|otf)$/i.test(name)) continue;
      const full = path.isAbsolute(name) ? name : (dirs[0] ? path.join(dirs[0], name) : '');
      if (!full) continue;
      try { if (!fs.statSync(full).isFile()) continue; } catch (err) { continue; }

      const names = readFontNames(full);
      const family = names && names.family ? names.family : label.replace(/\s*\(.*\)\s*$/, '').trim();
      const style = names && names.style ? names.style : '';
      if (!family) continue;
      const id = family.toLowerCase();
      if (!seen.has(id) || /^regular$/i.test(style)) seen.set(id, { family, style, file: full });
    }
  }

  fontCache = [...seen.values()].sort((a, b) => a.family.localeCompare(b.family));
  return fontCache;
}

ipcMain.handle('fonts:list', () => installedFonts());

/* The bytes for one face, so the page can carry it inside an exported SVG. Only files
 * inside the system or per-user font folder are read, and only up to a sane size. The
 * page also sends the characters its artwork sets, so what travels is those glyphs and
 * not the whole face; when a face will not cut down, the whole file goes instead. */
ipcMain.handle('fonts:data', async (event, payload) => {
  const wanted = String((payload && payload.file) || '');
  if (!wanted) return { ok: false };
  const chars = String((payload && payload.chars) || '');
  const resolved = path.resolve(wanted);
  const inside = fontDirs().some((dir) => resolved.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep));
  if (!inside) return { ok: false };
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size > 24 * 1024 * 1024) return { ok: false };
    const format = path.extname(resolved).toLowerCase() === '.otf' ? 'opentype' : 'truetype';
    const whole = fs.readFileSync(resolved);
    const small = chars ? await subsetFace(whole, chars) : null;
    const bytes = small || whole;
    return { ok: true, format, data: bytes.toString('base64'), bytes: bytes.length, subset: !!small };
  } catch (err) {
    return { ok: false };
  }
});

/* ---------------- app lifecycle ---------------- */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    sweepTempFiles();
    preserveUnreadableBuild();
    buildMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
