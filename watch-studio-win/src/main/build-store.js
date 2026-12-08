'use strict';

/* Watch Studio — the saved build, the rotating backups, the `.watchbuild` file and the maker
 * folder, with no Electron in the file.
 *
 * main.js keeps the window, the dialogs and the 150 ms write queue; every function here takes
 * a path and returns a plain answer, so `test/main-check.js` can run the whole of it against a
 * temp folder with no window and no profile. The rules that decide whether weeks of work
 * survive being written — the size limits, the twelve copies, the `-broken` rescue, the name
 * guards — are stated once, in a file that can be checked.
 */

const fs = require('node:fs');
const path = require('node:path');

const fsp = fs.promises;

const MAX_BUILD_BYTES = 16 * 1024 * 1024;   // one saved state, as written
const BUILD_MAX_BYTES = 24 * 1024 * 1024;   // one `.watchbuild` document
const BUILD_EXT = 'watchbuild';
const BACKUP_KEEP = 12;
const BACKUP_NAME = /^watch-build-\d{8}-\d{6}(?:-\d+)?(?:-broken)?\.json$/;
const BROKEN_NAME = /-broken\.json$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/* Local time, so a copy taken in the evening is not stamped with tomorrow's date. */
function backupStamp(at) {
  const d = at instanceof Date ? at : new Date();
  return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' +
    pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
}

/* Two writes inside one second would land on one name, so a free one is found instead of the
 * earlier copy being replaced by a later one. */
function freePath(dir, stem, suffix, ext) {
  let file = path.join(dir, stem + suffix + ext);
  for (let n = 2; fs.existsSync(file); n += 1) {
    file = path.join(dir, stem + '-' + n + suffix + ext);
  }
  return file;
}

/* Newest first. Copies taken inside one second share an mtime, so the name breaks the tie —
 * `watch-build-20261208-101500-2.json` sorts after the one it was numbered from. */
function newestFirst(a, b) {
  return (b.at - a.at) || String(b.name).localeCompare(String(a.name));
}

/* ---------------- the saved build ---------------- */

function readBuildState(file, maxBytes) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    if (!raw || raw.length > (maxBytes || MAX_BUILD_BYTES)) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

/* Written to a temp file of this process's own and renamed into place. A stale file, a
 * directory, or a file another program holds open at some fixed temp name is then something
 * the writer never touches, so it cannot block a save. */
function writeSave(file, text, pid) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + '.' + (pid || process.pid) + '.tmp';
  fs.writeFileSync(temp, text, 'utf8');
  fs.renameSync(temp, file);
}

/* Anything beside the save named like a temp file is left over from a write that never
 * finished: only this process writes, and its own temp is not created yet. */
function sweepTempFiles(dir) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch (err) { return; }
  for (const name of names) {
    if (!/^build-state\.json(\.\d+)?\.tmp$/.test(name)) continue;
    const file = path.join(dir, name);
    try { fs.chmodSync(file, 0o666); } catch (err) { /* a directory, or already gone */ }
    try { fs.rmSync(file, { recursive: true, force: true }); } catch (err) { /* in use elsewhere */ }
  }
}

function savedBytes(file) {
  try { return fs.statSync(file).size; } catch (err) { return 0; }
}

/* ---------------- the backups ---------------- */

/* Oldest go first once there are more than `keep`, so the folder is bounded and the newest
 * twelve are the ones a restore offers. */
function pruneBackups(backupsDir, keep) {
  let names = [];
  try { names = fs.readdirSync(backupsDir); } catch (err) { return; }
  const files = [];
  for (const name of names) {
    if (!BACKUP_NAME.test(name)) continue;
    try { files.push({ name, at: fs.statSync(path.join(backupsDir, name)).mtimeMs }); } catch (err) { /* gone */ }
  }
  files.sort(newestFirst);
  for (const old of files.slice(keep || BACKUP_KEEP)) {
    try { fs.rmSync(path.join(backupsDir, old.name), { force: true }); } catch (err) { /* in use elsewhere */ }
  }
}

/* The copies on offer. A `-broken` copy is a file that would not parse, kept so it can still be
 * looked at; restoring one cannot work, so it is not offered as a choice. */
function listBackups(backupsDir, keep) {
  let names = [];
  try { names = fs.readdirSync(backupsDir); } catch (err) { return []; }
  const out = [];
  for (const name of names) {
    if (!BACKUP_NAME.test(name) || BROKEN_NAME.test(name)) continue;
    try {
      const stat = fs.statSync(path.join(backupsDir, name));
      if (stat.isFile()) out.push({ name, at: stat.mtimeMs, bytes: stat.size });
    } catch (err) { /* gone */ }
  }
  return out.sort(newestFirst).slice(0, keep || BACKUP_KEEP);
}

/* `broken` names a copy of a file that would not parse: it is kept so the weeks of work in it
 * can still be looked at, rather than being replaced by the defaults that follow. Null when
 * there is nothing to copy or the copy cannot be written — a backup never stops a save. */
function takeBackup(options) {
  const src = options.buildPath;
  const dir = options.backupsDir;
  let stat = null;
  try { stat = fs.statSync(src); } catch (err) { return null; }
  if (!stat.isFile() || !stat.size) return null;
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = freePath(dir, 'watch-build-' + backupStamp(options.at),
      options.broken ? '-broken' : '', '.json');
    fs.copyFileSync(src, file);
    pruneBackups(dir, options.keep);
    return file;
  } catch (err) {
    return null;
  }
}

/* ---------------- what is inside a copy ---------------- */

const LABEL_NAMES = 3;   // how many build names a button names before it counts the rest

/* The builds inside one saved state: the names in its library, and the style of the bench for a
 * copy that was taken before anything was saved. Null when the text is not a saved state at
 * all — a `-broken` copy that was kept, or a file something else wrote. */
function backupContents(text) {
  let state = null;
  try {
    state = JSON.parse(String(text == null ? '' : text));
  } catch (err) {
    return null;
  }
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const names = [];
  for (const design of Array.isArray(state.designs) ? state.designs : []) {
    const name = design && typeof design.name === 'string' ? design.name.trim() : '';
    if (name && names.indexOf(name) === -1) names.push(name);
  }
  const style = typeof state.style === 'string' ? state.style.trim() : '';
  return {
    names,
    bench: style ? style.charAt(0).toUpperCase() + style.slice(1) : ''
  };
}

/* One dialog button's text: when the copy was taken, how big it is, then what is inside it. The
 * contents are the point — a date and a size alone make a restore a guess between copies of
 * work the user cannot see. */
function backupLabel(entry, when) {
  const parts = [String(when || ''), Math.max(1, Math.round((entry && entry.bytes) / 1024)) + ' KB'];
  const inside = (entry && entry.contents) || null;
  if (!inside) {
    parts.push('contents unreadable');
  } else if (inside.names.length > LABEL_NAMES) {
    parts.push(inside.names.length + ' builds: ' + inside.names.slice(0, LABEL_NAMES).join(', ') +
      ' +' + (inside.names.length - LABEL_NAMES) + ' more');
  } else if (inside.names.length) {
    parts.push(inside.names.join(', '));
  } else if (inside.bench) {
    parts.push('bench: ' + inside.bench);
  } else {
    parts.push('no saved builds');
  }
  return parts.join(' · ');
}

/* ---------------- the build as a file ---------------- */

function safeStem(name, fallback) {
  const stem = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return stem || fallback || 'Watch build';
}

/* A save dialog's answer as a `.watchbuild`: typing a name without the extension is the normal
 * case, so the file is still one and still opens by double-click once it is associated. */
function buildFileName(filePath) {
  const file = String(filePath || '');
  return new RegExp('\\.' + BUILD_EXT + '$', 'i').test(file) ? file : file + '.' + BUILD_EXT;
}

/* The build file Windows hands the app when a `.watchbuild` is double-clicked. The path arrives
 * as an argument, beside switches and (in a dev run) the app folder, so only an argument that
 * ends in `.watchbuild` and is really a file counts: a stray argument can never send the app
 * looking for something that is not there. */
function buildPathFromArgs(argv) {
  for (const arg of Array.isArray(argv) ? argv : []) {
    if (typeof arg !== 'string' || !arg || arg.charAt(0) === '-') continue;
    if (arg.toLowerCase().slice(-(BUILD_EXT.length + 1)) !== '.' + BUILD_EXT) continue;
    try {
      if (!fs.statSync(arg).isFile()) continue;
    } catch (err) {
      continue;
    }
    return path.resolve(arg);
  }
  return null;
}

/* A `.watchbuild` file's text, or why it cannot be one. */
function readBuildFile(file, maxBytes) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > (maxBytes || BUILD_MAX_BYTES)) {
      return { opened: false, error: 'That file is too big to be a build.' };
    }
    return { opened: true, path: file, name: path.basename(file), content: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    return { opened: false, error: 'That file could not be read.' };
  }
}

/* ---------------- the maker folder ---------------- */

/* One folder named after the build, holding only plain names: a name with a separator or a
 * leading dot is not something the page has any business writing. */
async function writeMakerBundle(root, name, files) {
  const list = Array.isArray(files) ? files.slice(0, 8) : [];
  if (!list.length) return { saved: false, error: 'empty bundle' };
  const folder = path.join(String(root || ''), safeStem(name));
  const written = [];
  fs.mkdirSync(folder, { recursive: true });
  for (const f of list) {
    const leaf = path.basename(String((f && f.name) || ''));
    if (!leaf || leaf.charAt(0) === '.') continue;
    const target = path.join(folder, leaf);
    if (f && typeof f.base64 === 'string' && f.base64) {
      await fsp.writeFile(target, Buffer.from(f.base64, 'base64'));
    } else {
      await fsp.writeFile(target, String((f && f.text) == null ? '' : f.text), 'utf8');
    }
    written.push(leaf);
  }
  return { saved: true, folder, files: written };
}

/* ---------------- one profile's store ---------------- */

/* Everything above, bound to one folder: the app's userData in main.js, a temp folder in a
 * check. The gap between ordinary copies is kept here because it is a fact about the copies,
 * not about the window. */
function createBuildStore(options) {
  const settings = options || {};
  const userData = path.resolve(String(settings.userData || '.'));
  const keep = settings.keep || BACKUP_KEEP;
  const maxBytes = settings.maxBytes || MAX_BUILD_BYTES;
  const buildPath = path.join(userData, 'build-state.json');
  const backupsDir = path.join(userData, 'backups');
  let lastBackupAt = 0;

  function copy(broken, at) {
    const file = takeBackup({ buildPath, backupsDir, keep, broken, at });
    if (file) lastBackupAt = Date.now();
    return file;
  }

  return {
    userData,
    buildPath,
    backupsDir,

    /** The save as it will be read back, or null. */
    read() {
      return readBuildState(buildPath, maxBytes);
    },

    /** The save on disk, byte for byte — what a dialog may call "what is saved". */
    bytes() {
      return savedBytes(buildPath);
    },

    /** Replace the save with this text, whole. */
    write(text) {
      writeSave(buildPath, text);
    },

    /** Temp files a killed write left beside the save. */
    sweepTemps() {
      return sweepTempFiles(userData);
    },

    /** The copies a restore may offer, newest first, `-broken` excluded. */
    backups() {
      return listBackups(backupsDir, keep);
    },

    /** The builds inside one copy, or null when it cannot be read. Six copies are read when
     *  the restore chooser opens, which is a few megabytes at most and happens once a click. */
    contentsOf(name) {
      const wanted = String(name || '');
      if (!BACKUP_NAME.test(wanted)) return null;
      try {
        return backupContents(fs.readFileSync(path.join(backupsDir, wanted), 'utf8'));
      } catch (err) {
        return null;
      }
    },

    /** One copy's text, by the name the list gave. */
    readBackup(name) {
      const wanted = String(name || '');
      if (!BACKUP_NAME.test(wanted)) return { ok: false };
      try {
        return { ok: true, text: fs.readFileSync(path.join(backupsDir, wanted), 'utf8') };
      } catch (err) {
        return { ok: false };
      }
    },

    /** An unconditional copy, for a caller that knows the moment matters. */
    copy(broken, at) {
      return copy(broken, at);
    },

    /** The ordinary rotation: a copy at most once every `gapMs`. */
    copyIfDue(gapMs, at) {
      if (Date.now() - lastBackupAt < gapMs) return null;
      return copy(false, at);
    },

    /** A restore replaces the whole save, so the copy it replaces is taken at the pick
     *  whatever the gap says. `ok` is false only when there is a save and it could not be
     *  copied — a restore that could not be undone. */
    copyBeforeRestore() {
      let stat = null;
      try { stat = fs.statSync(buildPath); } catch (err) { return { ok: true, name: null }; }
      if (!stat.isFile() || !stat.size) return { ok: true, name: null };   // nothing saved yet
      const file = copy(false);
      return { ok: Boolean(file), name: file ? path.basename(file) : null };
    },

    /** A copy made at startup of a file that will not parse — before the first write replaces
     *  it with defaults. Null when there is nothing wrong, so a readable save is never copied
     *  twice. */
    preserveUnreadable() {
      let text = '';
      try { text = fs.readFileSync(buildPath, 'utf8'); } catch (err) { return null; }
      if (!text) return null;
      try { JSON.parse(text); return null; } catch (err) { /* there, and it will not parse */ }
      const file = copy(true);
      return { kept: file ? path.basename(file) : null };
    },

    /** When the last copy of any kind was taken, so a caller can say whether one is due. */
    lastBackupAt() {
      return lastBackupAt;
    }
  };
}

module.exports = {
  MAX_BUILD_BYTES,
  BUILD_MAX_BYTES,
  BUILD_EXT,
  BACKUP_KEEP,
  BACKUP_NAME,
  BROKEN_NAME,
  backupStamp,
  readBuildState,
  writeSave,
  sweepTempFiles,
  savedBytes,
  pruneBackups,
  listBackups,
  takeBackup,
  backupContents,
  backupLabel,
  safeStem,
  buildFileName,
  buildPathFromArgs,
  readBuildFile,
  writeMakerBundle,
  createBuildStore
};
