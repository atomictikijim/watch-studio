'use strict';

/* The app's own message box, drawn in the app's dark theme.
 *
 * Windows draws dialog.showMessageBox with the system theme: on a PC set to light mode every
 * Watch Studio message came out white while the window behind it was dark. These boxes take the
 * same options (type, title, message, detail, buttons, defaultId, cancelId) and show them in a
 * small dark window that matches the app, answering { response: index } like the native dialog.
 * A check run answers at once with the default button so a suite never waits on a window. The
 * open and save pickers stay native: they are the OS file dialog, not an app message. */

const path = require('node:path');

const BOX_WIDTH = 560;
const BOX_MIN_HEIGHT = 140;
const BOX_MAX_HEIGHT = 640;
const BOX_TYPES = ['none', 'info', 'error', 'question', 'warning'];

/* Electron is loaded on first use, so a plain Node check can require this file for boxModel. */
let electron = null;
function host() {
  if (!electron) electron = require('electron');
  return electron;
}

const boxes = new Map();            // webContents id -> open box
let wired = false;

/* The options, cleaned to the shape the page is given and the checks can hold: the same fields
 * dialog.showMessageBox takes, with nothing the box does not use. A label longer than 18
 * characters, or more than two buttons (the restore chooser), stacks the buttons in one
 * column so every label reads in full. */
function boxModel(options) {
  const data = options && typeof options === 'object' ? options : {};
  const rawButtons = Array.isArray(data.buttons) && data.buttons.length ? data.buttons : ['OK'];
  const buttons = rawButtons.map((b) => String(b == null ? '' : b).slice(0, 200));
  const count = buttons.length;
  const type = BOX_TYPES.indexOf(data.type) !== -1 && data.type !== 'none' ? data.type : 'info';
  const asIndex = (n, fallback) => (Number.isInteger(n) && n >= 0 && n < count ? n : fallback);
  return {
    type: type,
    title: String(data.title == null ? 'Watch Studio' : data.title).slice(0, 200),
    message: String(data.message == null ? '' : data.message).slice(0, 2000),
    detail: String(data.detail == null ? '' : data.detail).slice(0, 20000),
    buttons: buttons,
    defaultId: asIndex(data.defaultId, 0),
    cancelId: asIndex(data.cancelId, count - 1),
    stacked: count > 2 || buttons.some((label) => label.length > 18)
  };
}

function ownerWindow(owner) {
  return owner && typeof owner.isDestroyed === 'function' && !owner.isDestroyed() ? owner : null;
}

/* The system dialog, only as a fallback when the themed window cannot be created. */
function nativeBox(owner, options) {
  const { dialog } = host();
  const parent = ownerWindow(owner);
  const clean = options && typeof options === 'object' ? options : {};
  return parent ? dialog.showMessageBox(parent, clean) : dialog.showMessageBox(clean);
}

function place(win, parent) {
  try {
    if (parent && !parent.isDestroyed()) {
      const pb = parent.getBounds();
      const wb = win.getBounds();
      win.setPosition(Math.round(pb.x + (pb.width - wb.width) / 2), Math.round(pb.y + (pb.height - wb.height) / 2));
    } else {
      win.center();
    }
  } catch (err) {
    /* a box placed one pixel off is not worth a second failure */
  }
}

/* One set of IPC channels for every box, keyed by the sender's webContents id. */
function wire() {
  if (wired) return;
  wired = true;
  const { ipcMain } = host();
  ipcMain.on('box:options', (event) => {
    const box = boxes.get(event.sender.id);
    event.returnValue = box ? box.model : null;
  });
  ipcMain.on('box:answer', (event, index) => {
    const box = boxes.get(event.sender.id);
    if (!box) return;
    const n = Number(index);
    const count = box.model.buttons.length;
    const picked = Number.isInteger(n) && n >= 0 && n < count ? n : box.model.cancelId;
    box.settle(picked, true);
  });
  ipcMain.on('box:size', (event, size) => {
    const box = boxes.get(event.sender.id);
    if (!box || !box.win || box.win.isDestroyed()) return;
    const height = Math.max(BOX_MIN_HEIGHT, Math.min(BOX_MAX_HEIGHT, Math.ceil(Number(size && size.height) || BOX_MIN_HEIGHT)));
    box.win.setContentSize(BOX_WIDTH, height);
    place(box.win, box.parent);
    if (!box.win.isVisible()) {
      box.win.show();
      box.win.focus();
    }
  });
}

/* showBox(owner, options) or showBox(options): { response } as a promise, exactly like
 * dialog.showMessageBox. Never rejects: a box that cannot open falls back to the system one. */
function showBox(owner, options) {
  if (options === undefined) {
    options = owner;
    owner = null;
  }
  const model = boxModel(options);
  const parent = ownerWindow(owner);

  /* A check run has nobody to click a box, and the checks read the wording rather than click
   * it; the default button is the answer so the run never waits on a hidden window. */
  if (process.env.WS_USER_DATA) return Promise.resolve({ response: model.defaultId, test: true });

  let win = null;
  try {
    wire();
    const { BrowserWindow } = host();
    win = new BrowserWindow({
      parent: parent || undefined,
      modal: Boolean(parent),
      width: BOX_WIDTH,
      height: BOX_MIN_HEIGHT,
      useContentSize: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      backgroundColor: '#0b0d10',
      title: model.title,
      icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'box-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    });
    win.removeMenu();
  } catch (err) {
    if (win && !win.isDestroyed()) {
      try { win.destroy(); } catch (e) { /* never made it onto the screen */ }
    }
    return nativeBox(parent, options);
  }

  return new Promise((resolve) => {
    const id = win.webContents.id;
    let settled = false;
    const done = (index) => {
      if (settled) return false;
      settled = true;
      boxes.delete(id);
      resolve({ response: index });
      return true;
    };
    const box = {
      win: win,
      parent: parent,
      model: model,
      settle: (index, close) => {
        if (!done(index)) return;
        if (close) {
          try { if (!win.isDestroyed()) win.close(); } catch (err) { /* already gone */ }
        }
      }
    };
    boxes.set(id, box);
    win.on('close', () => { box.settle(model.cancelId, false); });
    win.on('closed', () => { boxes.delete(id); done(model.cancelId); });
    win.webContents.on('did-fail-load', () => {
      if (settled) return;
      settled = true;
      boxes.delete(id);
      try { if (!win.isDestroyed()) win.destroy(); } catch (err) { /* already gone */ }
      nativeBox(parent, options).then(resolve, () => resolve({ response: model.cancelId }));
    });
    win.loadFile(path.join(__dirname, '..', 'renderer', 'box.html')).catch(() => {
      /* did-fail-load answers when a file cannot be read */
    });
  });
}

module.exports = { showBox, boxModel, BOX_WIDTH };
