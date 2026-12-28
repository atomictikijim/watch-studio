'use strict';

/* Watch Studio — Electron main process.
 *
 * Owns the window, the menu and every filesystem write. The renderer is the
 * existing browser app untouched apart from calling desktop.saveFile(), so it
 * never needs Node access. Keep contextIsolation on, sandbox on, nodeIntegration off.
 */

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, screen, clipboard, nativeTheme } = require('electron');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { subsetFace } = require('./font-subset');
const { channelOf, channelNote } = require('./channel');
const { showBox } = require('./box');
const { lookupPrices, searchUrl, itemUrl } = require('./aliexpress');
const { checkPrintSheet, printWarningBox, printDocument } = require('./print');
const {
  fetchLatestRelease, runAutoCheck, downloadInstaller, createUpdateSettings
} = require('./update-check');
const {
  BUILD_EXT, BUILD_MAX_BYTES, MAX_BUILD_BYTES, LIBRARY_EXT, LIBRARY_MAX_BYTES,
  backupLabel, buildFileName, buildPathFromArgs, crashBox, createBuildStore, createCrashLog,
  libraryFileName, libraryPathFromArgs, pictureBytes, pictureFileName, pictureSize,
  PICTURE_EXT, readBuildFile, readLibraryFile, reportCopiedBox, reportSnapshot, reportText,
  safeStem, withDpi, writeMakerBundle
} = require('./build-store');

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

/* Watch Studio is dark on every PC, so its native chrome follows: the title bar, the menu bar
 * and the dropdown menus are dark even when Windows is set to light mode. The app's own message
 * boxes are dark windows of their own (box.js); menus can only be dark, with the app's gold
 * highlight set in buildMenu. */
nativeTheme.themeSource = 'dark';

/* A test run points this at a throwaway folder so it can drive the app without reading
 * or writing the build saved in the real profile. Nothing else sets it. */
if (process.env.WS_USER_DATA) app.setPath('userData', path.resolve(process.env.WS_USER_DATA));

/* The saved build, its backups and the files it travels in. The store takes the profile path
 * once; this file keeps the window, the dialogs and the write queue. */
const store = createBuildStore({ userData: app.getPath('userData') });

/* ---------------- the crash log ---------------- */

/* A tester reports "it broke" and there is nothing to look at: the window was blank, or a click
 * did nothing twice and then worked. Every error the app survives — a throw in the main process,
 * a promise nothing handled, a throw in the page — is written to `crash.log` beside the saved
 * build, and Help → Copy a report carries the newest one with the versions and the parts, so a
 * report can be pasted into a message instead of a DevTools console nobody opens. */
const crashLog = createCrashLog({ userData: app.getPath('userData') });

/* The opt-in update preference lives beside the saved build as update-state.json and is off
 * until the user ticks Help → Check for updates automatically. */
const updateSettings = createUpdateSettings({ userData: app.getPath('userData') });

/* One box at a time: a failure inside an error box would otherwise stack boxes. */
let crashBoxOpen = false;

/* An Error, a rejected string or a thrown object, as the one text block the log wants: the stack
 * when there is one, because the line it came from is the whole point. */
function crashText(err) {
  if (err == null) return 'something failed, with nothing attached';
  if (typeof err === 'string') return err;
  const stack = err && typeof err.stack === 'string' ? err.stack : '';
  if (stack) return stack;
  const name = (err && err.name) || 'Error';
  const message = err && err.message != null ? String(err.message) : String(err);
  return name + ': ' + message;
}

function logCrash(source, err) {
  try {
    crashLog.append({ source: source, text: crashText(err) });
  } catch (error) {
    /* a log is never worth a second failure */
  }
}

/* The app keeps running after an error it did not expect: a failed dialog or a broken menu click
 * should not take the build on the bench with it. What it does not do any more is keep that to
 * itself — an uncaught exception says so on screen and offers the report (below). The close still
 * flushes the saved build, so the work survives whatever went wrong. A rejection nothing handled
 * is logged only: it is usually a dialog that was cancelled, and a box for each would be noise. */
process.on('uncaughtException', (err) => {
  logCrash('main', err);
  reportCrashToUser(err);
});
process.on('unhandledRejection', (reason) => logCrash('main', reason));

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

function writeSettings(patch) {
  const settings = Object.assign(readSettings(), patch || {});
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings), 'utf8');
  } catch (err) {
    /* remembering a folder is a convenience, not a promise */
  }
}

function saveExportFolder(dir) {
  writeSettings({ exportFolder: dir });
}

/* The folder the build-file dialogs open at: the one last written to or read from, so a save
 * after a save starts where the last one ended. A remembered folder that has gone — deleted,
 * unplugged — is a hint that is no longer true, so Documents answers instead. */
function lastBuildFolder() {
  const chosen = readSettings().buildFolder;
  return typeof chosen === 'string' && isFolder(chosen) ? chosen : app.getPath('documents');
}

function isFile(file) {
  try { return fs.statSync(file).isFile(); } catch (err) { return false; }
}

/* The build file the bench came from, so Ctrl+S can write back to it. Kept for the run and no
 * longer: a path remembered across restarts could point at a file that has since moved, and a
 * Ctrl+S that writes somewhere nobody named is worse than one that asks. */
let benchFile = null;

function takeBenchFile(file) {
  benchFile = path.resolve(file);
  writeSettings({ buildFolder: path.dirname(benchFile) });
}

/* ---------------- menu ---------------- */

function sendMenu(action) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu', action);
}

function showAbout() {
  showBox(mainWindow, {
    type: 'info',
    title: 'About ' + APP_NAME,
    message: APP_NAME + ' ' + app.getVersion(),
    /* The channel first: a tester who opens this box wants to know whether the build they run is
     * the one that holds still, and the Releases page says the same thing in its Latest badge. */
    detail: channelNote(app.getVersion()) + '\n\n' +
      'Plan and price watch designs, and design a custom dial for a dial maker.\n\n' +
      'Electron ' + process.versions.electron + ' · Chromium ' + process.versions.chrome + '\n' +
      'Artwork and specs are saved wherever you choose. Nothing leaves this computer.',
    buttons: ['OK']
  });
}

/* ---------------- updates ---------------- */

/* Nothing here runs at startup unless the opt-in checkbox is ticked. A check that fails in
 * the background is silent (the app works offline); a manual check always says what happened.
 * The installer is downloaded only after the user agrees, checked against the release's
 * SHA-256, and run only with consent: now, or when the app quits. */
let pendingInstaller = null;
let updateCheckRunning = false;
let updateInstallerStarted = false;

function updateBox(options) {
  const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
  return showBox(owner, options);
}

async function checkForUpdates(options) {
  const userInitiated = !!(options && options.userInitiated);
  if (updateCheckRunning) return;
  updateCheckRunning = true;
  try {
    const version = app.getVersion();
    const channel = channelOf(version);
    const result = userInitiated
      ? await fetchLatestRelease({ currentVersion: version, channel: channel })
      : await runAutoCheck({ enabled: updateSettings.autoCheck(), currentVersion: version, channel: channel });
    if (!result || result.skipped) return;
    if (!result.ok) {
      if (userInitiated) {
        await updateBox({
          type: 'warning', title: 'Update check', message: 'Could not check for updates',
          detail: result.error, buttons: ['OK']
        });
      }
      return;
    }
    const update = result.update;
    if (!update) {
      if (userInitiated) {
        await updateBox({
          type: 'info', title: 'Update check', message: 'Watch Studio ' + version + ' is up to date',
          detail: 'You have the newest version for this channel.', buttons: ['OK']
        });
      }
      return;
    }
    if (!update.installer) {
      const answer = await updateBox({
        type: 'info', title: 'Update available', message: 'Watch Studio ' + update.version + ' is available',
        detail: 'You have ' + version + '.\n\nThis release has no Windows installer attached. Open the release page to get it.',
        buttons: ['Open release page', 'Not now'], defaultId: 1, cancelId: 1
      });
      if (answer && answer.response === 0 && update.url) {
        try { await shell.openExternal(update.url); } catch (err) { /* ignore */ }
      }
      return;
    }
    const ask = await updateBox({
      type: 'info', title: 'Update available', message: 'Watch Studio ' + update.version + ' is available',
      detail: 'You have ' + version + '.\n\nDownload the Windows installer and check it against the release checksum?',
      buttons: ['Download and install', 'Not now'], defaultId: 0, cancelId: 1
    });
    if (!ask || ask.response !== 0) return;
    const dir = path.join(app.getPath('temp'), 'watch-studio-update');
    const got = await downloadInstaller(update, { dir: dir });
    if (!got.ok) {
      await updateBox({
        type: 'error', title: 'Update download', message: 'The update was not installed',
        detail: got.error, buttons: ['OK']
      });
      return;
    }
    pendingInstaller = got.file;
    const install = await updateBox({
      type: 'info', title: 'Update ready', message: 'Watch Studio ' + update.version + ' is ready to install',
      detail: 'The installer was downloaded and its SHA-256 checksum matched.\n\n' +
        'Install it now, or it will run when you quit Watch Studio.',
      buttons: ['Install now', 'Install when I quit'], defaultId: 0, cancelId: 1
    });
    if (install && install.response === 0) app.quit();
  } catch (err) {
    logCrash('update', err);
    if (userInitiated) {
      await updateBox({
        type: 'warning', title: 'Update check', message: 'Could not check for updates',
        detail: 'Something went wrong while checking. Try again later.', buttons: ['OK']
      });
    }
  } finally {
    updateCheckRunning = false;
  }
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Open design file…', accelerator: 'CmdOrCtrl+O', click: () => sendMenu('open-build') },
        /* Ctrl+S itself is taken by the page, so the item needs no accelerator of its own. */
        { label: 'Save design file', click: () => sendMenu('save-build') },
        { label: 'Save design file as…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendMenu('save-build-as') },
        { label: 'Send to maker…', click: () => sendMenu('maker-bundle') },
        { type: 'separator' },
        { label: 'Export the whole library…', click: () => sendMenu('export-library') },
        { label: 'Import a library…', click: () => sendMenu('import-library') },
        { type: 'separator' },
        { label: 'Restore a backup…', click: () => sendMenu('restore-backup') },
        { type: 'separator' },
        { label: 'Export build sheet (PDF)…', accelerator: 'CmdOrCtrl+P', click: () => sendMenu('export-pdf') },
        { label: 'Copy build sheet to export folder', accelerator: 'CmdOrCtrl+Shift+P', click: () => sendMenu('copy-pdf') },
        { label: 'Print build sheet at 100%…', click: () => sendMenu('print-build-sheet') },
        { label: 'Print dial template at 100%…', click: () => sendMenu('print-template') },
        { label: 'Choose export folder…', click: () => sendMenu('choose-folder') },
        { type: 'separator' },
        { label: 'Save a picture of the watch…', click: () => sendMenu('save-picture') },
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
      submenu: [
        /* Answered here rather than by the page: the report is wanted most when the window is
         * blank, and a page that has stopped cannot answer anything. */
        { label: 'Copy a report', click: () => copyReportFromMenu() },
        { type: 'separator' },
        { label: 'Check for updates automatically', type: 'checkbox', checked: updateSettings.autoCheck(),
          click: (item) => { updateSettings.setAutoCheck(!!(item && item.checked)); } },
        { label: 'Check for updates now…', click: () => { checkForUpdates({ userInitiated: true }); } },
        { type: 'separator' },
        { label: 'About ' + APP_NAME, click: showAbout }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  /* The hovered or keyboard-focused item takes the app's gold, the same accent as its primary
   * buttons. Electron 45.2 added this for Windows menus; an older runtime keeps its default. */
  if (typeof Menu.setHighlightColors === 'function') {
    Menu.setHighlightColors({ dark: { background: '#c9a45c', foreground: '#0b0d10' } });
  }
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

  /* The page stopped — killed by the graphics driver, or too deep in a redraw. The window shows
   * the grey of a page that is not there any more, and this is the only trace of why. Help →
   * Copy a report stops asking this page for anything from here on, and reports from what this
   * side kept. */
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    pageStopped = true;
    const why = details && details.reason ? details.reason : 'unknown';
    const code = details && details.exitCode != null ? details.exitCode : '?';
    logCrash('main', 'the window stopped (' + why + ', exit ' + code + ')');
  });
  /* A reload brings the page back, so the toast is the right answer again. */
  mainWindow.webContents.on('did-finish-load', () => { pageStopped = false; });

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
 * the previous copy intact rather than a truncated one; the file work itself — the save, the
 * backups, the name guards — is in build-store.js beside this file. */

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
  try {
    /* The copy as it stands, before this write replaces it. Never on the 150 ms cadence:
     * the gap keeps a backup every ten minutes or so rather than one per keystroke. */
    store.copyIfDue(BACKUP_GAP_MS);
    store.write(text);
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

ipcMain.on('state:read', (event) => { event.returnValue = store.read(); });
ipcMain.handle('state:send', (_event, state) => queueBuildState(state));
ipcMain.handle('state:flush', () => flushBuildState(true));

/* The page-to-main hop, timed by a check run: the state is taken, counted and dropped, so the
 * number is the send itself rather than the write that follows it. Only a check run can ask
 * (the bridge offers it under WS_USER_DATA), and nothing here is stored. */
ipcMain.handle('state:probe', (_event, state) => {
  if (!TEST_MODE || !state || typeof state !== 'object') return { ok: false };
  const library = Array.isArray(state.library) ? state.library : [];
  const face = library.length && library[0] && library[0].design && library[0].design.face;
  return {
    ok: true,
    dials: library.length,
    artwork: face && typeof face.data === 'string' ? face.data.length : 0
  };
});

/* ---------------- rotating backups of the saved build ---------------- */

/* A write-through temp file already protects against a half-written save, but not against a
 * whole save that is wrong — a library that comes back mangled, a bench that overwrites the
 * one build worth keeping. Before a write replaces the file, the copy as it stood is kept:
 * at most once every ten minutes (a day of dragging the hands otherwise leaves thousands),
 * and the newest dozen in all. A backup is a plain copy of build-state.json, so restoring one
 * goes through the same validation a returning user's save does. */

/* A check run points WS_USER_DATA at a throwaway profile: it has seconds rather than weeks, so
 * it backs up on its second write, and there is no one there to click a native dialog. */
const TEST_MODE = Boolean(process.env.WS_USER_DATA);
const BACKUP_GAP_MS = TEST_MODE ? 1500 : 10 * 60 * 1000;

/* The copies themselves — the twelve, the `-broken` rescue, the pruning — are in
 * build-store.js, where a check runs them against a temp folder. What stays here is when a
 * copy is taken, and what says so. */

/* A check run has no one to answer a native dialog, so a payload may carry the answer the
 * dialog would have returned — a file, or a folder. Only WS_USER_DATA, which only a check run
 * sets, makes that answer count. */
function chosenPath(data) {
  const answer = data && data.answer;
  if (!TEST_MODE || typeof answer !== 'string' || !answer) return null;
  return path.resolve(answer);
}

/* What startup found of a save that will not parse, remembered so the page can say so: a fresh
 * bench that looks like the old one, with no word said, is a build gone without a trace. */
let unreadableSave = null;   // { kept: 'watch-build-…-broken.json' | null }

function preserveUnreadableBuild() {
  unreadableSave = store.preserveUnreadable();
}

function whenWords(ms) {
  return new Date(ms).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

ipcMain.handle('backups:list', () => store.backups().map((b) => ({
  name: b.name,
  at: new Date(b.at).toISOString(),
  bytes: b.bytes
})));

ipcMain.handle('backups:read', (_event, payload) => store.readBackup(payload && payload.name));

/* Read once by the page at startup: whether the save it is about to replace was readable, and
 * whether there is an earlier copy worth pointing at. */
ipcMain.handle('backups:notice', () => ({
  unreadable: Boolean(unreadableSave),
  kept: unreadableSave ? unreadableSave.kept : null,
  restorable: unreadableSave ? store.backups().length : 0
}));

/* The list is the dialog: the newest six backups are its buttons, each labelled with when it
 * was taken, how big it is and which builds are inside it — so a restore is a choice of work
 * rather than a guess between six dates. Each button's contents are read once, from the copy
 * itself, and a copy that will not parse says so instead of pretending to be empty. */
ipcMain.handle('backups:choose', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const list = store.backups();
  if (!list.length) {
    if (!TEST_MODE) {
      showBox(owner, {
        type: 'info',
        title: 'No backups yet',
        message: 'There is no earlier copy of the saved designs to restore.',
        detail: 'Watch Studio keeps a copy of the save before it replaces it — at most ' +
          'one every ten minutes, twelve in all — so a backup appears once the app has been ' +
          'used for a while.',
        buttons: ['OK']
      });
    }
    return { chosen: false };
  }
  const shown = list.slice(0, 6).map((b) => Object.assign({}, b, { contents: store.contentsOf(b.name) }));
  const label = (b) => backupLabel(b, whenWords(b.at));
  let picked = null;
  if (TEST_MODE) {
    /* Nothing can click a native box in a check run, so the newest copy is the pick and the
     * rest of the handler — the copy taken first of all — runs as it does for a tester. */
    picked = shown[0];
  } else {
    const buttons = shown.map(label);
    const result = await showBox(owner, {
      type: 'warning',
      title: 'Restore a backup',
      message: 'Replace the bench and the saved designs with an earlier copy?',
      detail: 'The backup replaces everything saved: the bench, the saved designs, the dials and ' +
        'any parts added from links. ' + (store.bytes()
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
  flushBuildState(true);
  const keep = store.copyBeforeRestore();
  if (!keep.ok) return { chosen: false, refusal: 'unbacked' };
  return {
    chosen: true,
    name: picked.name,
    at: new Date(picked.at).toISOString(),
    kept: keep.name,
    label: label(picked)
  };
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
    showBox(owner, {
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

ipcMain.handle('build:save', async (event, payload) => {
  const data = payload || {};
  const text = String(data.content == null ? '' : data.content);
  if (!text || text.length > BUILD_MAX_BYTES) return { saved: false, error: 'unsupported build' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  /* Two ways to know the file without asking: a check run's answer, and the file this build was
   * opened from or last saved to. Save as sends neither, which is what makes it ask. */
  const answer = chosenPath(data);
  const known = answer || (data.inPlace === true ? benchFile : null);
  let file = known ? buildFileName(known) : '';

  if (!file) {
    const result = await dialog.showSaveDialog(owner, {
      title: 'Save design file',
      defaultPath: path.join(lastBuildFolder(), safeStem(data.name) + '.' + BUILD_EXT),
      filters: [{ name: 'Watch design file', extensions: [BUILD_EXT] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    });
    if (result.canceled || !result.filePath) return { saved: false };
    /* Typing a name without the extension is the normal case in a save dialog, so the file is
     * still a .watchbuild and still opens by double-click. */
    file = buildFileName(result.filePath);
  }

  try {
    await fsp.writeFile(file, text, 'utf8');
  } catch (err) {
    showBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The design file was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
  /* From here on Ctrl+S writes here, so the page has one place to save to. */
  takeBenchFile(file);
  return { saved: true, path: file, name: path.basename(file), inPlace: !!known };
});

ipcMain.handle('build:open', async (event, payload) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const answer = chosenPath(payload || {});
  const result = answer ? { canceled: false, filePaths: [answer] } : await dialog.showOpenDialog(owner, {
    title: 'Open a design file',
    defaultPath: lastBuildFolder(),
    filters: [
      { name: 'Watch design file', extensions: [BUILD_EXT] },
      { name: 'All files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) return { opened: false };
  const read = readBuildFile(result.filePaths[0]);
  if (read.opened) takeBenchFile(result.filePaths[0]);
  return read;
});

/* ---------------- the whole library as one file ---------------- */

/* Every build, every saved dial, the parts from links and the price rechecks in one JSON
 * document, for moving to another PC or handing a season's work on. The dialog is here with
 * every other file; what is inside is the page's business, and an import merges rather than
 * replaces. */

/* ---------------- a picture to share ---------------- */

/* One PNG of the assembled watch, drawn on a canvas by the page and written here. The dialog is
 * here with every other file; the dpi the page asked for is written into the picture, so a print
 * at 100% comes out at the watch's real size. */

ipcMain.handle('picture:save', async (event, payload) => {
  const data = payload || {};
  const bytes = pictureBytes(data.data);
  if (!bytes) return { saved: false, error: 'unsupported picture' };
  const dpi = Math.max(72, Math.min(1200, Math.round(Number(data.dpi) || 300)));

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const answer = chosenPath(data);
  let file = answer ? pictureFileName(answer) : '';

  if (!file) {
    const result = await dialog.showSaveDialog(owner, {
      title: 'Save a picture of the watch',
      defaultPath: path.join(lastBuildFolder(), safeStem(data.name) + '.' + PICTURE_EXT),
      filters: [{ name: 'PNG picture', extensions: [PICTURE_EXT] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    });
    if (result.canceled || !result.filePath) return { saved: false };
    file = pictureFileName(result.filePath);
  }

  try {
    await fsp.writeFile(file, withDpi(bytes, dpi));
  } catch (err) {
    showBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The picture was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
  const size = pictureSize(bytes);
  return { saved: true, path: file, name: path.basename(file), width: size.width, height: size.height, dpi: dpi };
});

ipcMain.handle('library:save', async (event, payload) => {
  const data = payload || {};
  const text = String(data.content == null ? '' : data.content);
  if (!text || text.length > LIBRARY_MAX_BYTES) return { saved: false, error: 'unsupported library' };

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const answer = chosenPath(data);
  let file = answer ? libraryFileName(answer) : '';

  if (!file) {
    const result = await dialog.showSaveDialog(owner, {
      title: 'Save the whole library',
      defaultPath: path.join(lastBuildFolder(), 'Watch Studio library.' + LIBRARY_EXT),
      filters: [{ name: 'Watch Studio library', extensions: [LIBRARY_EXT] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    });
    if (result.canceled || !result.filePath) return { saved: false };
    file = libraryFileName(result.filePath);
  }

  try {
    await fsp.writeFile(file, text, 'utf8');
  } catch (err) {
    showBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: 'The library file was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
  return { saved: true, path: file, name: path.basename(file) };
});

ipcMain.handle('library:open', async (event, payload) => {
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const answer = chosenPath(payload || {});
  const result = answer ? { canceled: false, filePaths: [answer] } : await dialog.showOpenDialog(owner, {
    title: 'Open a library',
    defaultPath: lastBuildFolder(),
    filters: [
      { name: 'Watch Studio library', extensions: [LIBRARY_EXT] },
      { name: 'All files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) return { opened: false };
  return readLibraryFile(result.filePaths[0]);
});

/* ---------------- a build or a library opened from Explorer ---------------- */

/* A file double-clicked in Explorer reaches the app two ways: as an argument when it is not
 * running yet, and through `second-instance` when it is. Both end here, and both end in the
 * same message the page uses for a button — so a build arrives with its undo offer, a library
 * is merged, and neither is ever a second window. A file that is not what its name says says so
 * instead of doing nothing. */

let pendingBuild = null;   // read, waiting for a page that is not up yet

function openIncomingBuild(file) {
  if (!file) return;
  const read = readBuildFile(path.resolve(String(file)));
  if (!read.opened) {
    if (!TEST_MODE) {
      const options = {
        type: 'error',
        title: 'Could not open',
        message: 'That file is not a Watch Studio design file.',
        detail: read.error || '',
        buttons: ['OK']
      };
      showBox(mainWindow, options);
    }
    return;
  }
  takeBenchFile(file);
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('build:open', read);
  } else {
    pendingBuild = read;
  }
}

/* Read once by the page as it starts: a file that was double-clicked before it was up. */
ipcMain.handle('build:incoming', () => {
  const read = pendingBuild;
  pendingBuild = null;
  return read || { opened: false };
});

/* A `.watchlib` is the whole library, so a double-click merges it: the page reads what is
 * inside, and a file written by a newer app is refused by the page rather than here. */
let pendingLibrary = null;

function openIncomingLibrary(file) {
  if (!file) return;
  const read = readLibraryFile(path.resolve(String(file)));
  if (!read.opened) {
    if (!TEST_MODE) {
      const options = {
        type: 'error',
        title: 'Could not open',
        message: 'That file is not a Watch Studio library.',
        detail: read.error || '',
        buttons: ['OK']
      };
      showBox(mainWindow, options);
    }
    return;
  }
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('library:open', read);
  } else {
    pendingLibrary = read;
  }
}

ipcMain.handle('library:incoming', () => {
  const read = pendingLibrary;
  pendingLibrary = null;
  return read || { opened: false };
});

/* One path from Explorer, whichever file it is: a build goes on the bench, a library is merged
 * into the library. The extension is the only thing that decides, because that is the only
 * thing Windows knows. */
function openIncomingFile(file) {
  if (!file) return;
  if (/\.watchlib$/i.test(String(file))) openIncomingLibrary(file);
  else openIncomingBuild(file);
}

function incomingFromArgs(argv) {
  return buildPathFromArgs(argv) || libraryPathFromArgs(argv);
}

/* ---------------- the maker bundle ---------------- */

/* One folder to send: the build file it can open, the dial artwork, the maker's spec, the logo on
 * its own (a logo is also a file a dial printer wants) and the build sheet as a PDF — the one
 * page a maker reads, which used to be missing from the folder. This side prints the sheet, adds
 * it to what the page assembled, and writes the folder with its readme and a zip beside it. */

ipcMain.handle('maker:bundle', async (event, payload) => {
  const data = payload || {};
  const files = Array.isArray(data.files) ? data.files.slice(0, 10) : [];
  if (!files.length) return { saved: false, error: 'empty bundle' };

  /* A sheet that will not print is worth less than a folder without one, so it is added only
   * when it comes out. */
  const sheet = typeof data.sheet === 'string' ? data.sheet : '';
  if (sheet && sheet.length <= PDF_MAX_HTML) {
    try {
      const pdf = await printSheet(sheet);
      files.push({ name: 'build-sheet.pdf', base64: pdf.toString('base64') });
    } catch (err) {
      logCrash('main', err);
    }
  }

  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const answer = chosenPath(data);
  const result = answer ? { canceled: false, filePaths: [answer] } : await dialog.showOpenDialog(owner, {
    title: 'Choose a folder for the maker bundle',
    buttonLabel: 'Send here',
    defaultPath: exportFolder(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || !result.filePaths.length) return { saved: false };

  let bundle = null;
  try {
    bundle = await writeMakerBundle(result.filePaths[0], data.name, files);
  } catch (err) {
    showBox(owner, {
      type: 'error',
      title: 'Could not send',
      message: 'The maker bundle was not written.',
      detail: String((err && err.message) || err)
    });
    return { saved: false, error: 'write failed' };
  }
  if (!bundle.saved) return bundle;
  if (!process.env.WS_USER_DATA && bundle.files.length) {
    shell.showItemInFolder(path.join(bundle.folder, bundle.files[0]));
  }
  return bundle;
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

/* ---------------- true-size printing ---------------- */

/* Unlike the PDF path, this opens the native print dialog from a hidden window. The user
 * confirms the 100% scale warning first; the sheet is the same A4 HTML with its 50 mm bar.
 * A check run records the last job instead of opening a dialog or reaching a printer. */
let lastPrint = null;

async function printHiddenSheet(html) {
  const temp = path.join(app.getPath('temp'), `ws-print-${process.pid}-${Date.now()}.html`);
  return printDocument(html, {
    tempPath: temp,
    writeFile: (file, data) => fsp.writeFile(file, data, 'utf8'),
    removeFile: (file) => fsp.rm(file, { force: true }),
    makeWindow: () => new BrowserWindow({
      show: false,
      webPreferences: { javascript: false, contextIsolation: true, nodeIntegration: false, sandbox: true }
    })
  });
}

ipcMain.handle('print:sheet', async (event, payload) => {
  const sheet = checkPrintSheet(payload);
  if (!sheet.ok) return { printed: false, canceled: false, error: sheet.error };
  const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  if (TEST_MODE) {
    lastPrint = { title: sheet.title, design: sheet.design, html: sheet.html };
    return { printed: true, canceled: false, test: true };
  }
  const ask = await showBox(owner, printWarningBox(sheet.title));
  if (!ask || ask.response !== 0) return { printed: false, canceled: true };
  const result = await printHiddenSheet(sheet.html);
  if (!result.printed && !result.canceled) {
    const options = {
      type: 'error', title: 'Could not print', message: sheet.title + ' was not printed.',
      detail: result.detail || result.error || 'The printer did not accept the job.', buttons: ['OK']
    };
    await showBox(owner, options);
  } else if (result.printed) {
    lastPrint = { title: sheet.title, design: sheet.design, html: sheet.html };
  }
  return result;
});

/* A check run only: what the last print button sent, so the window suite can read the sheet. */
ipcMain.handle('print:last', () => (TEST_MODE ? lastPrint : null));

/* Date and time of the copy, in local time (UTC would stamp an evening copy with
 * tomorrow), so two copies of one design on one day are two sheets and a folder of
 * sheets still sorts itself. */
function datedSheetName(design, prefix) {
  const lead = String(prefix || 'Watch build sheet');
  const stem = String(design || '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
    ' ' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
  return lead + (stem ? ' - ' + stem : '') + ' - ' + stamp + '.pdf';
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
    title: String(data.title || 'Save build sheet'),
    defaultPath: path.join(exportFolder(), datedSheetName(data.design, data.prefix)),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation']
  });

  if (result.canceled || !result.filePath) return { saved: false };

  try {
    const pdf = await printSheet(html);
    await fsp.writeFile(result.filePath, pdf);
    return { saved: true, path: result.filePath };
  } catch (err) {
    showBox(owner, {
      type: 'error',
      title: 'Could not save',
      message: String(data.error || 'The build sheet was not written.'),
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
    showBox(owner, {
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

/* A price looked up on AliExpress. The search page is fetched here, not in the page: the
 * renderer's CSP forbids its own network calls, and AliExpress is another origin. A check run
 * answers a fixture listing so the window suite drives the dialog with no network. */
ipcMain.handle('price:lookup', async (_event, payload) => {
  const query = String((payload && payload.query) || '').trim().slice(0, 200);
  if (!query) return { ok: false, error: 'Name the part to look up.' };
  if (TEST_MODE) {
    return {
      ok: true, query: query, url: searchUrl(query),
      listings: [
        { id: '3256800000000001', title: 'Fixture listing — ' + query, price: 42.5, max: 42.5,
          currency: 'USD', url: itemUrl('3256800000000001') },
        { id: '3256800000000002', title: 'Fixture listing, second — ' + query, price: 39, max: 39,
          currency: 'USD', url: itemUrl('3256800000000002') }
      ]
    };
  }
  return lookupPrices(query);
});

/* ---------------- the crash log and the report ---------------- */

/* An error in the page, sent the moment it happens. `send`, not `invoke`: nothing waits for a
 * log line, and a page that has just thrown must not need a promise to settle. */
ipcMain.on('log:error', (_event, payload) => {
  const data = payload || {};
  const stack = String(data.stack || '').slice(0, 4000);
  const message = String(data.message || '').slice(0, 500);
  if (!stack && !message) return;
  crashLog.append({ source: 'renderer', text: stack || message });
});

/* What Windows calls itself, without a library: `getSystemVersion` is the NT version the app is
 * running on, which is the one a report needs (`10.0.26100`). */
function windowsVersion() {
  let version = '';
  try {
    version = process.getSystemVersion ? process.getSystemVersion() : os.release();
  } catch (err) {
    version = os.release();
  }
  return String(version || 'unknown') + ' · ' + (process.arch === 'arm64' ? 'ARM64' : 'x64') +
    ' · ' + (os.totalmem ? Math.round(os.totalmem() / (1024 * 1024 * 1024)) + ' GB memory' : 'memory unknown');
}

/* The bench and its parts, kept here so a report never needs the page. The page sends this on
 * every change that alters either (a part, the build's name); the main process holds the newest
 * one for the life of the run, which is exactly as long as a report can be asked for. */
let benchReport = { bench: '', parts: [] };

/* False until the page says it is up. A window that stopped — or never started — is the case
 * this report exists for, so it is a state this side tracks rather than asks about. */
let pageStopped = false;

ipcMain.on('report:snapshot', (_event, payload) => {
  benchReport = reportSnapshot(payload);
});

/* One text, from what this side knows plus the newest snapshot. A page that is still there may
 * send the parts with the request; with none, the kept copy answers — which is the only answer
 * there is when the window is blank. */
function makeReport(payload) {
  const data = payload || {};
  const fresh = Array.isArray(data.parts) && data.parts.length
    ? reportSnapshot({ bench: data.bench, parts: data.parts })
    : benchReport;
  const saved = store.bytes();
  return reportText({
    version: app.getVersion(),
    windows: windowsVersion(),
    runtime: 'Electron ' + process.versions.electron + ' · Chromium ' + process.versions.chrome +
      ' · Node ' + process.versions.node,
    saved: saved
      ? Math.max(1, Math.round(saved / 1024)) + ' KB in ' + store.buildPath
      : 'nothing saved yet',
    bench: fresh.bench,
    parts: fresh.parts,
    lastError: crashLog.lastError(),
    rescued: unreadableSave && unreadableSave.kept ? unreadableSave.kept : '',
    logPath: crashLog.path
  });
}

/* A check run makes the text and does not touch the clipboard, so a test never replaces what the
 * user copied. */
function copyReportText(text) {
  if (TEST_MODE || !text) return false;
  try {
    clipboard.writeText(text);
    return true;
  } catch (err) {
    return false;
  }
}

/* Help → Copy a report. The page is told when it is there (the toast names it); a window that has
 * stopped gets a box window of its own, because a toast would be drawn into a page that is not
 * running. */
function copyReportFromMenu() {
  const copied = copyReportText(makeReport(null));
  if (mainWindow && !mainWindow.isDestroyed() && !pageStopped) {
    mainWindow.webContents.send('report:copied', { copied: copied });
    return;
  }
  if (TEST_MODE) return;
  showBox(reportCopiedBox(copied, crashLog.path));
}

/* The same report, asked for over the bridge (a check run reads it here). */
ipcMain.handle('report:copy', (_event, payload) => {
  const text = makeReport(payload);
  return { copied: copyReportText(text), text: text, log: crashLog.path };
});

/* ---------------- an error in the main process, said out loud ---------------- */


/* Keeping the window open after an uncaught exception is only right if the app says what
 * happened: a run that quietly carries on looks like it is working while every menu click behind
 * the failure does nothing. The box names the error, points at the log, and offers the report a
 * tester would otherwise not know how to make. A check run has nobody to answer a box, so it
 * only logs. */
async function reportCrashToUser(err) {
  if (TEST_MODE || crashBoxOpen || !app.isReady()) return;
  crashBoxOpen = true;
  const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
  try {
    /* The wording is in build-store.js, so a check reads the box rather than describing it. */
    const options = crashBox(crashText(err), crashLog.path);
    const answer = await showBox(owner, options);
    if (!answer || answer.response !== 0) return;
    await showBox(owner, reportCopiedBox(copyReportText(makeReport(null)), crashLog.path));
  } catch (error) {
    /* a box that cannot open must not take the app with it */
  } finally {
    crashBoxOpen = false;
  }
}

/* A check run can ask the main process to fail, because the one path a tester cannot click is
 * the one that matters most here. Nothing but a check run sets WS_USER_DATA, so this is not
 * reachable from a shipped window. */
if (TEST_MODE) {
  ipcMain.handle('test:throw', () => {
    setImmediate(() => { throw new Error('main process check error'); });
    return true;
  });
}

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
  app.on('second-instance', (_event, argv) => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    /* A second launch carrying a file is a double-click, not a request for a second window:
     * the running app opens it. */
    openIncomingFile(incomingFromArgs(argv));
  });

  /* macOS hands an opened file over as an event rather than an argument. */
  app.on('open-file', (event, file) => {
    event.preventDefault();
    openIncomingFile(file);
  });

  app.whenReady().then(() => {
    store.sweepTemps();
    preserveUnreadableBuild();
    buildMenu();
    /* The file in the argument is read before the window exists, so the page takes it as it
     * starts — after the saved state it replaces has loaded. */
    openIncomingFile(incomingFromArgs(process.argv));
    createWindow();

    /* Offline by default: the only startup check is the one the user opted into. */
    if (updateSettings.autoCheck()) {
      const timer = setTimeout(() => { checkForUpdates({ userInitiated: false }); }, 4000);
      if (timer && typeof timer.unref === 'function') timer.unref();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  /* A downloaded installer that the user agreed to install on quit runs here. The check
   * run never launches it, so a test profile cannot start an installer by accident. */
  app.on('will-quit', () => {
    if (!pendingInstaller || updateInstallerStarted || TEST_MODE) return;
    updateInstallerStarted = true;
    try {
      const child = spawn(pendingInstaller, ['/S'], { detached: true, stdio: 'ignore' });
      if (child && typeof child.unref === 'function') child.unref();
    } catch (err) {
      logCrash('update', err);
    }
  });
}
