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
const { channelOf } = require('./channel');

const fsp = fs.promises;

const MAX_BUILD_BYTES = 16 * 1024 * 1024;   // one saved state, as written
const BUILD_MAX_BYTES = 24 * 1024 * 1024;   // one `.watchbuild` document
const BUILD_EXT = 'watchbuild';
const LIBRARY_MAX_BYTES = 48 * 1024 * 1024; // one `.watchlib` document: every build and dial
const LIBRARY_EXT = 'watchlib';
const PICTURE_MAX_BYTES = 16 * 1024 * 1024; // one share picture, as written
const PICTURE_EXT = 'png';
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

/* Newest first, and the name is the order: its stamp is the moment the copy was taken, to the
 * second, and the number says which of that second's copies it is. The filesystem's mtime is
 * coarser than that on Windows — fourteen copies written in one tick can share it — and a
 * locale-aware compare is no better, because it reads `-2` as the same word as the plain copy.
 * Either one leaves older copies above newer ones in the restore list, and prunes the wrong end.
 * Fixed-width stamps compare as strings in time order; `-2` is newer than no number, and `-10`
 * newer than `-2`. */
function backupOrder(name) {
  const m = /^watch-build-(\d{8})-(\d{6})(?:-(\d+))?/.exec(String(name));
  return m ? { stamp: m[1] + m[2], n: m[3] ? Number(m[3]) : 1 } : { stamp: '', n: 0 };
}

function newestFirst(a, b) {
  const A = backupOrder(a.name);
  const B = backupOrder(b.name);
  if (A.stamp !== B.stamp) return A.stamp < B.stamp ? 1 : -1;
  return B.n - A.n;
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
    parts.push(inside.names.length + ' designs: ' + inside.names.slice(0, LABEL_NAMES).join(', ') +
      ' +' + (inside.names.length - LABEL_NAMES) + ' more');
  } else if (inside.names.length) {
    parts.push(inside.names.join(', '));
  } else if (inside.bench) {
    parts.push('bench: ' + inside.bench);
  } else {
    parts.push('no saved designs');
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
  return stem || fallback || 'Watch design';
}

/* A save dialog's answer with the extension the file has to carry: typing a name without it is
 * the normal case, so the file is still one and still opens by double-click once it is
 * associated. */
function withExt(filePath, ext) {
  const file = String(filePath || '');
  return new RegExp('\\.' + ext + '$', 'i').test(file) ? file : file + '.' + ext;
}

function buildFileName(filePath) {
  return withExt(filePath, BUILD_EXT);
}

function libraryFileName(filePath) {
  return withExt(filePath, LIBRARY_EXT);
}

function pictureFileName(filePath) {
  return withExt(filePath, PICTURE_EXT);
}

/* A share picture is a PNG the page drew on a canvas and sent as a data URL, and nothing else is
 * written: the bytes are checked by their own signature, so a payload that says PNG and is not
 * one never reaches a disk. */
function pictureBytes(dataUrl, maxBytes) {
  const text = String(dataUrl == null ? '' : dataUrl);
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(text);
  if (!match) return null;
  const buffer = Buffer.from(match[1], 'base64');
  if (!buffer.length || buffer.length > (maxBytes || PICTURE_MAX_BYTES)) return null;
  if (buffer.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  return buffer;
}

/* A canvas PNG carries no pixels-per-metre chunk, so its dpi is a claim nothing can check when
 * it is printed. This writes the claim into the file, right after the header, where Windows,
 * macOS and most image viewers read it — a 40 mm case then prints 40 mm wide at 100%. */
function withDpi(buffer, dpi) {
  const perMetre = Math.round(Math.max(72, Math.min(1200, Number(dpi) || 300)) / 0.0254);
  const chunk = Buffer.alloc(21);
  chunk.writeUInt32BE(9, 0);            // what follows the length: type and 9 bytes
  chunk.write('pHYs', 4, 'ascii');
  chunk.writeUInt32BE(perMetre, 8);     // pixels per unit, across
  chunk.writeUInt32BE(perMetre, 12);    // and down
  chunk.writeUInt8(1, 16);              // the unit is the metre
  chunk.writeUInt32BE(crc32(chunk.slice(4, 17)), 17);
  /* IHDR is always the first chunk and is 25 bytes long with its length and CRC. */
  return Buffer.concat([buffer.slice(0, 33), chunk, buffer.slice(33)]);
}

/* What the picture says it is, read from the header rather than taken from the page. */
function pictureSize(buffer) {
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/* The file Windows hands the app when a `.watchbuild` or a `.watchlib` is double-clicked. The
 * path arrives as an argument, beside switches and (in a dev run) the app folder, so only an
 * argument that ends in that extension and is really a file counts: a stray argument can never
 * send the app looking for something that is not there. */
function pathFromArgs(argv, ext) {
  for (const arg of Array.isArray(argv) ? argv : []) {
    if (typeof arg !== 'string' || !arg || arg.charAt(0) === '-') continue;
    if (arg.toLowerCase().slice(-(ext.length + 1)) !== '.' + ext) continue;
    try {
      if (!fs.statSync(arg).isFile()) continue;
    } catch (err) {
      continue;
    }
    return path.resolve(arg);
  }
  return null;
}

function buildPathFromArgs(argv) {
  return pathFromArgs(argv, BUILD_EXT);
}

function libraryPathFromArgs(argv) {
  return pathFromArgs(argv, LIBRARY_EXT);
}

/* A `.watchbuild` file's text, or why it cannot be one. */
function readBuildFile(file, maxBytes) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > (maxBytes || BUILD_MAX_BYTES)) {
      return { opened: false, error: 'That file is too big to be a design file.' };
    }
    return { opened: true, path: file, name: path.basename(file), content: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    return { opened: false, error: 'That file could not be read.' };
  }
}

/* A `.watchlib` file's text, or why it cannot be one. The page decides what is inside it; this
 * side only says whether the file can be read at all, by the same size rule as a build. */
function readLibraryFile(file, maxBytes) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > (maxBytes || LIBRARY_MAX_BYTES)) {
      return { opened: false, error: 'That file is too big to be a library.' };
    }
    return { opened: true, path: file, name: path.basename(file), content: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    return { opened: false, error: 'That library file could not be read.' };
  }
}

/* ---------------- the maker folder ---------------- */

/* One folder to send, written once: a second send gets `Diver v1 (2)` beside the first, because
 * replacing a folder a maker already has is not a thing a button should do quietly. */
const MAKER_README = 'readme.txt';

function freeBundleFolder(root, stem) {
  const base = path.join(String(root || ''), stem);
  let folder = base;
  for (let n = 2; fs.existsSync(folder); n += 1) folder = base + ' (' + n + ')';
  return folder;
}

/* What one file in the folder is for, in the words the maker gets. A file this list does not
 * know still gets a line, so the readme never silently misses one. */
function makerFileNote(name) {
  const leaf = String(name || '').toLowerCase();
  if (leaf === 'build-sheet.pdf') {
    return 'The build sheet: every part, the dial and the fit check, at true scale.';
  }
  if (/^proof-.*\.txt$/.test(leaf)) {
    return 'The proof checklist: every item confirmed before the order, with the day it was ticked.';
  }
  if (/\.watchbuild$/.test(leaf)) {
    return 'The design file: open it in Watch Studio to see or change the watch design.';
  }
  if (/^dial-.*\.svg$/.test(leaf)) return 'The dial artwork at 1:1, as a vector. One unit is one millimetre.';
  if (/^dial-spec-.*\.txt$/.test(leaf)) return 'The dial maker\'s spec: colours, feet, centre hole, apertures, print.';
  if (/^logo-lower-.*\.(svg|png|jpg|jpeg)$/.test(leaf)) return 'The lower logo on its own, at its own size, for the printer.';
  if (/^logo-.*\.(svg|png|jpg|jpeg)$/.test(leaf)) return 'The logo on its own, at its own size, for the printer.';
  if (/^marker-.*\.(svg|png|jpg|jpeg)$/.test(leaf)) return 'The custom marker artwork on its own, for the printer.';
  return 'From the maker folder.';
}

function makerReadme(files, name) {
  const lines = ['Maker bundle for ' + safeStem(name), ''];
  lines.push('Send the whole folder, or the zip beside it, to the dial maker.');
  lines.push('');
  for (const file of files) lines.push(file + ' — ' + makerFileNote(file));
  lines.push('');
  lines.push('Watch Studio · dimensions from supplier data — verify bores, diameters and threads before ordering.');
  return lines.join('\n') + '\n';
}

/* A stored zip: the files a maker gets are a PDF, a PNG or a JPG that is already compressed and
 * a few small text files, so no compression is the whole of what a zip needs here — and it
 * keeps this app free of a dependency for one button. */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function zipEntries(entries, at) {
  const when = at instanceof Date ? at : new Date();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (Math.floor(when.getSeconds() / 2));
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const local = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(String(entry.name), 'utf8');
    const data = entry.data;
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);          // version needed
    head.writeUInt16LE(0x0800, 6);      // names are UTF-8
    head.writeUInt16LE(0, 8);           // stored, not deflated
    head.writeUInt16LE(time, 10);
    head.writeUInt16LE(date, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    local.push(head, name, data);

    const entryHead = Buffer.alloc(46);
    entryHead.writeUInt32LE(0x02014b50, 0);
    entryHead.writeUInt16LE(20, 4);     // made by
    entryHead.writeUInt16LE(20, 6);     // version needed
    entryHead.writeUInt16LE(0x0800, 8);
    entryHead.writeUInt16LE(0, 10);
    entryHead.writeUInt16LE(time, 12);
    entryHead.writeUInt16LE(date, 14);
    entryHead.writeUInt32LE(crc, 16);
    entryHead.writeUInt32LE(data.length, 20);
    entryHead.writeUInt32LE(data.length, 24);
    entryHead.writeUInt16LE(name.length, 28);
    entryHead.writeUInt16LE(0, 30);     // extra field
    entryHead.writeUInt16LE(0, 32);     // comment
    entryHead.writeUInt16LE(0, 34);     // disk
    entryHead.writeUInt16LE(0, 36);     // internal attributes
    entryHead.writeUInt32LE(0, 38);     // external attributes
    entryHead.writeUInt32LE(offset, 42);
    central.push(entryHead, name);
    offset += head.length + name.length + data.length;
  }
  const centralSize = central.reduce((n, part) => n + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat(local.concat(central, [end]));
}

/* One folder named after the build, holding only plain names: a name with a separator or a
 * leading dot is not something the page has any business writing. The readme is written last so
 * it names every file that is really there, and the zip beside the folder is one attachment a
 * maker can be sent. */
async function writeMakerBundle(root, name, files) {
  const list = Array.isArray(files) ? files.slice(0, 12) : [];
  if (!list.length) return { saved: false, error: 'empty bundle' };
  const folder = freeBundleFolder(root, safeStem(name));
  const written = [];
  const entries = [];
  fs.mkdirSync(folder, { recursive: true });
  for (const f of list) {
    const leaf = path.basename(String((f && f.name) || ''));
    if (!leaf || leaf.charAt(0) === '.' || leaf === MAKER_README) continue;
    const data = f && typeof f.base64 === 'string' && f.base64
      ? Buffer.from(f.base64, 'base64')
      : Buffer.from(String((f && f.text) == null ? '' : f.text), 'utf8');
    await fsp.writeFile(path.join(folder, leaf), data);
    written.push(leaf);
    entries.push({ name: leaf, data });
  }
  const readme = Buffer.from(makerReadme(written, name), 'utf8');
  await fsp.writeFile(path.join(folder, MAKER_README), readme);
  written.push(MAKER_README);
  entries.push({ name: MAKER_README, data: readme });
  const zip = folder + '.zip';
  await fsp.writeFile(zip, zipEntries(entries, new Date()));
  return { saved: true, folder, files: written, zip, readme: readme.toString('utf8') };
}

/* ---------------- the box an uncaught exception puts up ---------------- */

/* The words of the error box, kept here with the rest of the file work so a check reads exactly
 * what the box shows: a box nobody has seen is a box nobody can vouch for. */
function crashBox(err, logPath) {
  const headline = String(err == null ? '' : err).split('\n')[0].trim().slice(0, 300) || 'An unknown error';
  const log = logPath || 'the app\'s own data folder';
  return {
    type: 'error',
    title: 'Watch Studio hit an error',
    message: 'Something in Watch Studio failed. Your watch design is where you left it.',
    detail: headline + '\n\nHelp → Copy a report puts the version, the parts on the bench and the last ' +
      'error on the clipboard, so you can send them on. The log is ' + log + '.',
    buttons: ['Copy a report', 'Keep working'],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  };
}

function reportCopiedBox(copied, logPath) {
  const log = logPath || 'the app\'s own data folder';
  return {
    type: 'info',
    title: copied ? 'Report copied' : 'Report not copied',
    message: copied
      ? 'The report is on the clipboard.'
      : 'The report could not be copied. The log is ' + log + '.',
    detail: copied ? 'Paste it into a message to whoever sent you this build.' : '',
    buttons: ['OK']
  };
}

/* ---------------- the crash log ---------------- */

/* One file beside the saved build, so a tester who says "it broke" has something to send. It is
 * a text log of errors only: the app is used for weeks without one, and a log that also records
 * every part change would be large, personal and unreadable. Rotation is by size — the log rolls
 * to `crash.log.1` rather than growing without limit — and an error that repeats inside a few
 * seconds is written once, because a broken redraw can throw on every frame. */

const LOG_NAME = 'crash.log';
const LOG_MAX_BYTES = 256 * 1024;
const LOG_KEEP = 2;
const LOG_ENTRY_MAX = 8000;
const LOG_REPEAT_MS = 2000;

function logStamp(at) {
  const d = at instanceof Date ? at : new Date(at == null ? Date.now() : at);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
    pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}

/* One block: the stamp, where it came from, the message, then the stack if there is one. The
 * blank line after it is what splits the file back into entries. */
function logBlock(entry, at) {
  const source = String((entry && entry.source) || 'main').replace(/[^a-z]/gi, '').slice(0, 12) || 'main';
  const text = String((entry && entry.text) || '').replace(/\r\n/g, '\n').trim().slice(0, LOG_ENTRY_MAX);
  if (!text) return '';
  return logStamp(at) + '  ' + source + '  ' + text + '\n\n';
}

/* `crash.log` -> `crash.log.1` -> `crash.log.2`, the oldest dropped, so the folder holds at most
 * `keep` old files and the newest error is always in the first. */
function rollLog(file, keep) {
  const olds = Math.max(1, keep || LOG_KEEP);
  try { fs.rmSync(file + '.' + olds, { force: true }); } catch (err) { /* already gone */ }
  for (let n = olds; n > 1; n -= 1) {
    try {
      if (fs.existsSync(file + '.' + (n - 1))) fs.renameSync(file + '.' + (n - 1), file + '.' + n);
    } catch (err) { /* in use elsewhere: the next roll tries again */ }
  }
  try { if (fs.existsSync(file)) fs.renameSync(file, file + '.1'); } catch (err) { /* as above */ }
}

function createCrashLog(options) {
  const settings = options || {};
  const dir = path.resolve(String(settings.userData || '.'));
  const file = path.join(dir, LOG_NAME);
  const maxBytes = settings.maxBytes || LOG_MAX_BYTES;
  const keep = settings.keep == null ? LOG_KEEP : settings.keep;
  let lastText = '';
  let lastAt = 0;

  return {
    path: file,

    /** Write one error. Answers the file it went into, or null when it was not written —
     *  the same error just written, or a log that cannot be written at all. */
    append(entry, at) {
      const when = at == null ? Date.now() : new Date(at).getTime();
      const text = String((entry && entry.text) || '').trim();
      if (!text) return null;
      if (text === lastText && when - lastAt < LOG_REPEAT_MS) return null;
      const block = logBlock(entry, when);
      if (!block) return null;
      try {
        fs.mkdirSync(dir, { recursive: true });
        if (savedBytes(file) + Buffer.byteLength(block, 'utf8') > maxBytes) rollLog(file, keep);
        fs.appendFileSync(file, block, 'utf8');
        lastText = text;
        lastAt = when;
        return file;
      } catch (err) {
        return null;
      }
    },

    /** The message of the newest error in the file, for a report. Empty when there is none. */
    lastError() {
      let text = '';
      try { text = fs.readFileSync(file, 'utf8'); } catch (err) { return ''; }
      const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
      if (!blocks.length) return '';
      const head = blocks[blocks.length - 1].split('\n')[0];
      const message = head.replace(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}  \S+  /, '').trim();
      return message.slice(0, 400);
    },

    /** How big the log is, so a report can say whether there is anything in it. */
    bytes() {
      return savedBytes(file);
    },

    /** The log and its older copies, newest first. */
    files() {
      const out = [];
      for (let n = 0; n <= keep; n += 1) {
        const name = n ? LOG_NAME + '.' + n : LOG_NAME;
        if (savedBytes(path.join(dir, name))) out.push(name);
      }
      return out;
    }
  };
}

/* ---------------- the report ---------------- */

/* One block of text a tester can paste into a message: what the app is, what the PC is, what is
 * on the bench, what went wrong last. Names, prices and counts only — a report travels by email,
 * so it carries no dial artwork and no link from a supplier listing. `parts` and `bench` come
 * from the page; the rest the main process knows. */
function reportText(info) {
  const data = info || {};
  const lines = [];
  const oneLine = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 200);

  lines.push('Watch Studio report');
  lines.push('Version: ' + (oneLine(data.version, 40) || 'unknown'));
  /* A version nobody gave says nothing: a report from a build that cannot name itself should not
   * claim to be stable. */
  if (data.version) lines.push('Channel: ' + channelOf(data.version));
  if (data.windows) lines.push('Windows: ' + oneLine(data.windows, 120));
  if (data.runtime) lines.push('Runtime: ' + oneLine(data.runtime, 160));
  if (data.saved) lines.push('Saved build: ' + oneLine(data.saved, 260));
  if (data.bench) lines.push('Bench: ' + oneLine(data.bench, 60));

  const parts = Array.isArray(data.parts) ? data.parts.slice(0, 12) : [];
  const fitted = parts.map((p) => ({
    label: oneLine(p && p.label, 24),
    text: oneLine(p && p.text, 120)
  })).filter((p) => p.text);
  if (fitted.length) {
    lines.push('');
    lines.push('Parts:');
    for (const part of fitted) lines.push('  ' + (part.label ? part.label + ': ' : '') + part.text);
  }

  lines.push('');
  lines.push('Last error: ' + (oneLine(data.lastError, 400) || 'none logged'));
  if (data.rescued) {
    lines.push('Rescued: the save would not read, and was kept as ' + oneLine(data.rescued, 120));
  }
  if (data.logPath) lines.push('Log: ' + oneLine(data.logPath, 300));
  lines.push('');
  lines.push('Nothing here leaves this computer unless you paste it.');
  return lines.join('\n');
}

/* The bench as the main process keeps it for its own report: the name and the fitted parts as
 * lines of text. It arrives from the page on every change, because a report is wanted most when
 * the window is blank and cannot answer — so nothing in a report may depend on the page being
 * there. Strings only, twelve parts, a length on each: it is a few lines, and it is pasted into
 * a message. */
function reportSnapshot(entry, maxParts) {
  const data = entry || {};
  const limit = maxParts || 12;
  const oneLine = (value, max) => String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
  const parts = [];
  for (const p of Array.isArray(data.parts) ? data.parts.slice(0, limit) : []) {
    const text = oneLine(p && p.text, 120);
    if (!text) continue;
    parts.push({ label: oneLine(p && p.label, 24), text });
  }
  return { bench: oneLine(data.bench, 60), parts };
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
  libraryFileName,
  pictureFileName,
  pictureBytes,
  crc32,
  withDpi,
  pictureSize,
  PICTURE_EXT,
  PICTURE_MAX_BYTES,
  buildPathFromArgs,
  libraryPathFromArgs,
  readBuildFile,
  readLibraryFile,
  LIBRARY_EXT,
  LIBRARY_MAX_BYTES,
  writeMakerBundle,
  freeBundleFolder,
  makerFileNote,
  makerReadme,
  zipEntries,
  MAKER_README,
  crashBox,
  reportCopiedBox,
  createBuildStore,
  LOG_NAME,
  LOG_MAX_BYTES,
  LOG_KEEP,
  createCrashLog,
  reportText,
  reportSnapshot
};
