'use strict';

/* Main-process checks — the saved build and its backups, with no window involved.
 *
 *   npm run test:main    (node test/main-check.js)
 *
 * src/main/build-store.js is every write the app makes to its own data: the save, the twelve
 * backups, the `-broken` rescue, the `.watchbuild` file and the maker folder. Each check runs
 * it against a fresh folder in the temp directory, so what is tested is the file work itself —
 * no dialog, no renderer and no profile. Before this suite none of it had an assertion of its
 * own: the native dialogs never open in a check run, so the paths that write files ran only
 * through the page, and only when the page happened to get there.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const APP_DIR = path.join(__dirname, '..');
const { channelOf, channelNote } = require('../src/main/channel');

const {
  backupContents, backupLabel, createBuildStore, buildFileName, buildPathFromArgs, crashBox,
  createCrashLog, crc32, libraryFileName, libraryPathFromArgs, makerFileNote, makerReadme,
  pictureBytes, pictureFileName, pictureSize, readBuildFile, readLibraryFile, withDpi,
  readBuildState, reportCopiedBox, reportSnapshot, reportText, safeStem, writeMakerBundle,
  MAX_BUILD_BYTES
} = require('../src/main/build-store');

const { measure: measureSave, verdict: saveVerdict, BUDGET: SAVE_BUDGET } = require('../scripts/save-measure');
const { searchUrl, itemUrl, parseListings, lookupPrices } = require('../src/main/aliexpress');
const {
  installerName, parseVersion, compareVersions, pickUpdate, fetchLatestRelease, runAutoCheck,
  parseSha256, downloadInstaller, updateStatePath, createUpdateSettings, releasesUrl
} = require('../src/main/update-check');

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  -> ' + detail));
}

const roots = [];

function folder(tag) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-store-' + (tag || 'check') + '-'));
  roots.push(dir);
  return dir;
}

function namesIn(dir) {
  try { return fs.readdirSync(dir).sort(); } catch (err) { return []; }
}

function backupNames(dir) {
  return namesIn(path.join(dir, 'backups')).filter((name) => /^watch-build-/.test(name));
}

async function main() {
  /* ---------------- the save ---------------- */

  const saveDir = folder('save');
  const save = createBuildStore({ userData: saveDir });

  const before = JSON.stringify({ style: 'diver', designs: [{ id: 'd1' }] });
  save.write(before);
  check('a save written through the store comes back as it went in',
    JSON.stringify(save.read()) === before, JSON.stringify(save.read()));
  check('a save is written whole, with no temp file left beside it',
    namesIn(saveDir).join(',') === 'build-state.json', namesIn(saveDir).join(',') || 'nothing');
  check('the save on disk is measured, so a dialog can say what it holds',
    save.bytes() === Buffer.byteLength(before, 'utf8'), save.bytes() + ' bytes');

  check('a profile with no save reads as nothing',
    createBuildStore({ userData: folder('empty') }).read() === null);
  const garbageDir = folder('garbage');
  const garbage = createBuildStore({ userData: garbageDir });
  garbage.write('{ not json');
  check('a save that will not parse is not a save', garbage.read() === null);

  const limitDir = folder('limit');
  fs.writeFileSync(path.join(limitDir, 'build-state.json'), '{"a":1}', 'utf8');
  check('a save over the size limit is refused, not half-read',
    readBuildState(path.join(limitDir, 'build-state.json'), 4) === null &&
      JSON.stringify(readBuildState(path.join(limitDir, 'build-state.json'), 4096)) === '{"a":1}');

  /* A write that was killed leaves `build-state.json.<pid>.tmp`; only this process writes, so
   * a file of that shape cannot be anything else. */
  save.write('{"style":"dress"}');
  fs.writeFileSync(path.join(saveDir, 'build-state.json.4242.tmp'), 'half a save', 'utf8');
  fs.mkdirSync(path.join(saveDir, 'backups'), { recursive: true });
  fs.writeFileSync(path.join(saveDir, 'backups', 'watch-build-20260101-090000.json'), '{}', 'utf8');
  save.sweepTemps();
  check('the sweep clears a temp file a killed write left behind',
    namesIn(saveDir).indexOf('build-state.json.4242.tmp') === -1, namesIn(saveDir).join(','));
  check('the sweep leaves the save and the backups alone',
    namesIn(saveDir).join(',') === 'backups,build-state.json' &&
      backupNames(saveDir).length === 1, namesIn(saveDir).join(','));

  /* ---------------- the backups ---------------- */

  const copyDir = folder('copy');
  const copied = createBuildStore({ userData: copyDir });
  copied.write('{"style":"field","n":1}');
  const first = copied.copy(false);
  check('a backup is a copy of the save as it stands',
    !!first && fs.readFileSync(first, 'utf8') === '{"style":"field","n":1}',
    first ? path.basename(first) : 'no copy');
  check('a copy is listed as a backup, newest first, once it is taken',
    copied.backups().length === 1 && copied.backups()[0].name === path.basename(first),
    copied.backups().length + ' listed');

  const sameSecond = [copied.copy(false), copied.copy(false)];
  check('two copies inside one second get a name each, so neither replaces the other',
    sameSecond[0] !== sameSecond[1] && sameSecond.every((file) => file && fs.existsSync(file)),
    sameSecond.map((file) => (file ? path.basename(file) : 'none')).join(' '));

  const manyDir = folder('many');
  const many = createBuildStore({ userData: manyDir });
  const base = new Date(2026, 11, 8, 10, 0, 0).getTime();
  const made = [];
  for (let i = 0; i < 14; i++) {
    many.write('{"style":"diver","i":' + i + '}');
    made.push(many.copy(false, new Date(base + i * 1000)));
  }
  check('the twelve newest copies are kept and the rest pruned',
    backupNames(manyDir).length === 12 &&
      many.backups().length === 12 &&
      !fs.existsSync(made[0]) && !fs.existsSync(made[1]) && fs.existsSync(made[13]),
    backupNames(manyDir).length + ' copies, oldest two gone');

  /* A save that will not parse is copied aside once, before the first write replaces it with
   * defaults; the copy is kept for inspection and never offered as a restore. */
  const brokenDir = folder('broken');
  const brokenSave = createBuildStore({ userData: brokenDir });
  brokenSave.write('{"style":"diver", half written');
  const rescue = brokenSave.preserveUnreadable();
  check('a save that will not parse is copied aside at startup',
    !!rescue && !!rescue.kept && fs.existsSync(path.join(brokenDir, 'backups', rescue.kept)),
    rescue && rescue.kept);
  check('the rescued copy is the save byte for byte, and the save is left as it was',
    !!rescue && fs.readFileSync(path.join(brokenDir, 'backups', rescue.kept), 'utf8') ===
      '{"style":"diver", half written' &&
      fs.readFileSync(path.join(brokenDir, 'build-state.json'), 'utf8') === '{"style":"diver", half written');
  check('a rescued copy is kept but never offered as a restore',
    brokenSave.backups().every((b) => !/-broken\.json$/.test(b.name)) && brokenSave.backups().length === 0,
    backupNames(brokenDir).join(','));
  check('a save that reads is not rescued',
    (() => {
      const goodDir = folder('good');
      const good = createBuildStore({ userData: goodDir });
      good.write('{"style":"diver"}');
      return good.preserveUnreadable() === null && backupNames(goodDir).length === 0;
    })());

  /* ---------------- the copy a restore takes ---------------- */

  const restoreDir = folder('restore');
  const restore = createBuildStore({ userData: restoreDir });
  const nothing = restore.copyBeforeRestore();
  check('a restore with nothing saved takes no copy and promises none',
    nothing.ok === true && nothing.name === null, JSON.stringify(nothing));

  restore.write('{"style":"diver","n":1}');
  restore.copyIfDue(10 * 60 * 1000);
  restore.write('{"style":"field","n":2}');
  const pick = restore.copyBeforeRestore();
  check('a restore takes a copy of the save it is about to replace',
    pick.ok === true && !!pick.name &&
      fs.readFileSync(path.join(restoreDir, 'backups', pick.name), 'utf8') === '{"style":"field","n":2}',
    pick.name);
  check('that copy is made even inside the gap between ordinary backups',
    restore.copyIfDue(10 * 60 * 1000) === null && restore.backups().length === 2 &&
      restore.backups()[0].name === pick.name,
    restore.backups().length + ' copies');

  /* Two copies inside one mtime tick are ordinary on Windows, and the numbered one has to read
   * as the newer. A locale-aware compare treats `-2` as the same word as the plain copy and
   * leaves the older file on top, which is what this holds down. */
  check('two copies with the same mtime are ordered by their number',
    (() => {
      const tieDir = folder('tie');
      const tie = createBuildStore({ userData: tieDir });
      const dir = path.join(tieDir, 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const base = path.join(dir, 'watch-build-20261208-101500.json');
      const second = path.join(dir, 'watch-build-20261208-101500-2.json');
      fs.writeFileSync(base, '{"n":1}');
      fs.writeFileSync(second, '{"n":2}');
      const when = new Date(2026, 11, 8, 10, 15, 0);
      fs.utimesSync(base, when, when);
      fs.utimesSync(second, when, when);
      return tie.backups().map((b) => b.name).join(',') ===
        'watch-build-20261208-101500-2.json,watch-build-20261208-101500.json';
    })());

  restore.write('{"style":"gmt","n":3}');
  const secondPick = restore.copyBeforeRestore();
  check('a second restore inside the same gap still copies what it replaces',
    secondPick.ok === true && restore.backups()[0].name === secondPick.name &&
      fs.readFileSync(path.join(restoreDir, 'backups', secondPick.name), 'utf8') === '{"style":"gmt","n":3}',
    secondPick.name);

  /* ---------------- the design file ---------------- */

  check('a name typed without the extension still becomes a design file',
    buildFileName(path.join('C:', 'builds', 'Diver v1')).endsWith('.watchbuild') &&
      buildFileName(path.join('C:', 'builds', 'Diver v1.watchbuild')) ===
        path.join('C:', 'builds', 'Diver v1.watchbuild') &&
      buildFileName(path.join('C:', 'builds', 'Diver.WATCHBUILD')).endsWith('.WATCHBUILD'));

  const buildDir = folder('buildfile');
  const buildFile = path.join(buildDir, 'Diver v1.watchbuild');
  fs.writeFileSync(buildFile, '{"format":"watch-studio-build","version":1}', 'utf8');
  const opened = readBuildFile(buildFile);
  check('a design file is read with its own name',
    opened.opened === true && opened.name === 'Diver v1.watchbuild' &&
      opened.content === '{"format":"watch-studio-build","version":1}',
    opened.name);
  check('a file that is not there cannot be opened',
    readBuildFile(path.join(buildDir, 'missing.watchbuild')).opened === false);
  check('a file over the size limit is refused by size',
    readBuildFile(buildFile, 8).opened === false && /too big to be a design file/.test(readBuildFile(buildFile, 8).error));

  /* Explorer hands a double-clicked file over as an argument, in a list that also holds the
   * program and its switches. Only a `.watchbuild` that is really there is a file to open. */
  check('a .watchbuild in the arguments is the file to open',
    buildPathFromArgs(['C:\\Program Files\\Watch Studio\\Watch Studio.exe', buildFile]) === buildFile &&
      String(buildPathFromArgs([buildFile.toUpperCase()])).toLowerCase() === buildFile.toLowerCase(),
    buildPathFromArgs([buildFile]) || 'none');
  check('the app folder, switches and files that are not builds are not opened',
    buildPathFromArgs(['.', '--dev', path.join(buildDir, 'gone.watchbuild'),
      path.join(buildDir, 'notes.txt')]) === null);
  check('a launch with nothing to open asks for nothing',
    buildPathFromArgs([]) === null && buildPathFromArgs(undefined) === null);

  /* ---------------- the whole library as one file ---------------- */

  check('a name typed without the extension still becomes a library file',
    libraryFileName(path.join('C:', 'builds', 'Everything')).endsWith('.watchlib') &&
      libraryFileName('C:/builds/Everything.watchlib') === 'C:/builds/Everything.watchlib' &&
      libraryFileName('C:/builds/Everything.WATCHLIB').endsWith('.WATCHLIB'));

  const libraryPath = path.join(buildDir, 'Everything.watchlib');
  fs.writeFileSync(libraryPath, '{"format":"watch-studio-library","version":1}', 'utf8');
  const openedLibrary = readLibraryFile(libraryPath);
  check('a library file is read with its own name, and a missing one is not opened',
    openedLibrary.opened === true && openedLibrary.name === 'Everything.watchlib' &&
      /watch-studio-library/.test(openedLibrary.content) &&
      readLibraryFile(path.join(buildDir, 'missing.watchlib')).opened === false);
  check('a library over the size limit is refused by size',
    readLibraryFile(libraryPath, 8).opened === false &&
      /too big/.test(readLibraryFile(libraryPath, 8).error));

  /* A `.watchlib` double-clicked in Explorer arrives the same way a build does — as an
   * argument — and each file is only recognised by its own extension. */
  check('a .watchlib in the arguments is the library to open',
    libraryPathFromArgs(['C:\\Program Files\\Watch Studio\\Watch Studio.exe', libraryPath]) === libraryPath &&
      String(libraryPathFromArgs([libraryPath.toUpperCase()])).toLowerCase() === libraryPath.toLowerCase(),
    libraryPathFromArgs([libraryPath]) || 'none');
  /* ---------------- a picture to share ---------------- */

  /* The page draws the watch on a canvas and sends one PNG as a data URL. This side writes it,
   * and writes the dpi into the file so a print at 100% comes out at the watch's real size. */

  const ONE_PIXEL_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const pngUrl = 'data:image/png;base64,' + ONE_PIXEL_PNG;
  const png = pictureBytes(pngUrl);
  check('a name typed without the extension still becomes a picture file',
    pictureFileName(path.join('C:', 'builds', 'Diver 300')).endsWith('.png') &&
      pictureFileName('C:/builds/Diver 300.png') === 'C:/builds/Diver 300.png' &&
      pictureFileName('C:/builds/Diver 300.PNG').endsWith('.PNG'));
  check('a picture is taken only when its bytes are one',
    !!png && png.length > 0 &&
      pictureBytes('data:image/jpeg;base64,' + ONE_PIXEL_PNG) === null &&
      pictureBytes(Buffer.from('hello').toString('base64')) === null &&
      pictureBytes('data:image/png;base64,' + Buffer.from('not a png').toString('base64')) === null &&
      pictureBytes('') === null && pictureBytes(null) === null &&
      pictureBytes(pngUrl, 8) === null,
    png ? png.length + ' bytes' : 'none');
  check('the picture says how big it is', pictureSize(png).width === 1 && pictureSize(png).height === 1);
  check('the dpi is written where a viewer reads it',
    (() => {
      const withPpi = withDpi(png, 600);
      const chunk = withPpi.slice(33, 54);
      return withPpi.length === png.length + 21 &&
        withPpi.slice(0, 33).equals(png.slice(0, 33)) &&
        withPpi.slice(54).equals(png.slice(33)) &&
        chunk.slice(4, 8).toString('ascii') === 'pHYs' &&
        chunk.readUInt32BE(0) === 9 &&
        chunk.readUInt32BE(8) === 23622 && chunk.readUInt32BE(12) === 23622 &&
        chunk.readUInt8(16) === 1 &&
        chunk.readUInt32BE(17) === crc32(chunk.slice(4, 17));
    })());
  check('a dpi outside what a printer does is clamped, not written as it came',
    withDpi(png, 5000).readUInt32BE(41) === 47244 && withDpi(png, 1).readUInt32BE(41) === 2835);

  check('a design file is not a library and a library is not a design file',
    libraryPathFromArgs([buildFile]) === null && buildPathFromArgs([libraryPath]) === null &&
      libraryPathFromArgs(['.', '--dev', path.join(buildDir, 'gone.watchlib'), buildFile]) === null);

  /* ---------------- the crash log ---------------- */

  const logAt = new Date(2026, 11, 9, 1, 2, 3).getTime();
  const logDir = folder('log');
  const log = createCrashLog({ userData: logDir });
  const boom = 'TypeError: boom\n    at draw (app.js:12:5)';
  log.append({ source: 'renderer', text: boom }, logAt);
  const logText = fs.readFileSync(log.path, 'utf8');
  check('an error is written to the log beside the build, with the time and where it came from',
    /^2026-12-09 01:02:03 {2}renderer {2}TypeError: boom$/m.test(logText) &&
      /^ {4}at draw \(app\.js:12:5\)$/m.test(logText),
    logText.split('\n')[0]);
  check('the newest error is the one a report can name',
    log.lastError() === 'TypeError: boom', log.lastError());
  check('the same error again inside the same moment is written once',
    log.append({ source: 'renderer', text: boom }, logAt + 500) === null &&
      fs.readFileSync(log.path, 'utf8').split('TypeError: boom').length - 1 === 1);
  check('the same error later is written again, because a repeat is a fact too',
    !!log.append({ source: 'renderer', text: boom }, logAt + 5000) &&
      fs.readFileSync(log.path, 'utf8').split('TypeError: boom').length - 1 === 2);
  check('a log with nothing in it names no error',
    createCrashLog({ userData: folder('nolog') }).lastError() === '');
  check('a long stack is cut, so one error cannot fill the log',
    (() => {
      const huge = createCrashLog({ userData: folder('huge') });
      huge.append({ source: 'main', text: 'x'.repeat(50000) });
      return huge.bytes() > 1000 && huge.bytes() < 9000;
    })(), 'bytes');

  /* A broken redraw can throw on every frame, so the log is bounded by size rather than trusted
   * to be quiet: it rolls into `crash.log.1` and `.2`, and no older copy is kept. */
  const rollDir = folder('roll');
  const rolled = createCrashLog({ userData: rollDir, maxBytes: 240, keep: 2 });
  for (let i = 0; i < 12; i++) {
    rolled.append({ source: 'main', text: 'failure ' + i + ' ' + 'x'.repeat(40) }, logAt + i * 10000);
  }
  check('a log that grows rolls into older copies instead of growing without limit',
    rolled.files().join(',') === 'crash.log,crash.log.1,crash.log.2' &&
      fs.statSync(path.join(rollDir, 'crash.log')).size <= 240,
    rolled.files().join(',') + ' · ' + fs.statSync(path.join(rollDir, 'crash.log')).size + ' bytes');
  check('nothing older than the copies kept is left behind',
    !fs.existsSync(path.join(rollDir, 'crash.log.3')) && rolled.lastError().indexOf('failure 11') === 0,
    rolled.lastError().slice(0, 40));

  /* ---------------- the channel a build is on ---------------- */

  /* A tester has to tell the build that holds still from the betas, on the Releases page and in
   * Help → About. One rule answers both: a version with a suffix is a beta. */
  check('a version with a suffix is a beta, and a version without one is stable',
    channelOf('0.25.0-beta.19') === 'beta' && channelOf('1.0.0') === 'stable' &&
      channelOf('0.25.0-rc.1') === 'beta' && channelOf('') === 'stable' && channelOf(null) === 'stable',
    ['0.25.0-beta.19', '1.0.0', '0.25.0-rc.1'].map((v) => v + '=' + channelOf(v)).join(' '));
  check('the About line says what the channel means for the Releases page',
    channelNote('0.25.0-beta.19') ===
      'Beta build: a prerelease. The Releases page marks the newest stable build as Latest.' &&
      channelNote('1.0.0') === 'Stable build: the Releases page marks it as Latest.',
    channelNote('0.25.0-beta.19'));
  /* The workflow cannot import this file, so it asks scripts/channel.js; that script has to give
   * the app's answer for the version being released, or a tag would be published on the wrong
   * channel. */
  const scripted = execFileSync(process.execPath, [path.join(APP_DIR, 'scripts', 'channel.js')],
    { encoding: 'utf8' }).trim();
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8')).version;
  check('the release script prints the channel the app would give this version',
    scripted === pkgVersion + ' is a ' + channelOf(pkgVersion) + ' build', scripted);

  /* ---------------- the report ---------------- */

  const report = reportText({
    version: '0.25.0-beta.9',
    windows: '10.0.26100 · x64',
    runtime: 'Electron 45.6.1 · Chromium 140 · Node 22',
    saved: '12 KB in C:\\Users\\me\\AppData\\Roaming\\Watch Studio\\build-state.json',
    bench: 'Diver v1',
    parts: [
      { label: 'Case', text: '40 mm diver case — $34.00', url: 'https://example.com/part' },
      { label: 'Hands', text: '' }
    ],
    lastError: 'TypeError: boom\n    at draw (app.js:12:5)',
    rescued: 'watch-build-20261209-010203-broken.json',
    logPath: 'C:\\Users\\me\\AppData\\Roaming\\Watch Studio\\crash.log'
  });
  check('a report names the app, the PC, the bench and the parts on it',
    /^Watch Studio report$/m.test(report) && /^Version: 0\.25\.0-beta\.9$/m.test(report) &&
      /^Windows: 10\.0\.26100 · x64$/m.test(report) &&
      /^Runtime: Electron 45\.6\.1/m.test(report) && /^Bench: Diver v1$/m.test(report) &&
      /^ {2}Case: 40 mm diver case — \$34\.00$/m.test(report),
    report.split('\n').slice(0, 4).join(' | '));
  check('a report names the channel under its version, and says nothing when it has no version',
    report.split('\n')[2] === 'Channel: beta' && reportText({}).indexOf('Channel:') === -1,
    report.split('\n')[2]);
  check('a report puts the last error on one line and names the save that was rescued',
    /^Last error: TypeError: boom at draw \(app\.js:12:5\)$/m.test(report) &&
      /^Rescued: the save would not read, and was kept as watch-build-20261209-010203-broken\.json$/m.test(report));
  check('a report carries no link from a listing and no part with nothing in it',
    !/https?:\/\//.test(report) && report.indexOf('Hands') === -1 && report.indexOf('\n\n\n') === -1);
  check('a report with no error says so instead of leaving the line out',
    /^Last error: none logged$/m.test(reportText({ version: '1.0.0' })) &&
      reportText({}).indexOf('Watch Studio report') === 0);

  /* ---------------- the bench the main process keeps ---------------- */

  /* A report has to work with the window blank, so the bench and its parts are held here. What
   * arrives is from the page, so it is read the way a save is: strings only, twelve parts, a
   * length on each. */
  const kept = reportSnapshot({
    bench: '  Diver\nv1  ',
    parts: [
      { label: 'Case', text: '  40 mm diver case — $68.00 ' },
      { label: 'Hands', text: '' },
      { label: 'Dial' },
      'not a part',
      { label: 'S'.repeat(40), text: 'x'.repeat(400) }
    ]
  });
  check('a kept snapshot is one line per part, from strings that have something in them',
    kept.bench === 'Diver v1' && kept.parts.length === 2 &&
      kept.parts[0].label === 'Case' && kept.parts[0].text === '40 mm diver case — $68.00',
    kept.parts.length + ' parts · ' + kept.parts[0].text);
  check('a snapshot cuts a long label and a long line rather than growing the report',
    kept.parts[1].label.length === 24 && kept.parts[1].text.length === 120,
    kept.parts[1].label.length + '/' + kept.parts[1].text.length);
  check('a snapshot keeps twelve parts, because a report is a few lines',
    reportSnapshot({
      parts: Array.from({ length: 15 }, (_, i) => ({ label: 'Part ' + i, text: 'line ' + i }))
    }).parts.length === 12);
  check('a snapshot of nothing is still a snapshot a report can use',
    (() => {
      const empty = reportSnapshot(undefined);
      return empty.bench === '' && empty.parts.length === 0 &&
        /^Last error: none logged$/m.test(reportText({ parts: empty.parts, bench: empty.bench }));
    })());

  /* ---------------- the box an uncaught exception puts up ---------------- */

  /* Nobody sees this box in a check run, because a check run has no one to click it. The words
   * are checked here instead of being described in a comment, so the box cannot drift. */
  const box = crashBox('TypeError: boom\n    at draw (app.js:12:5)', 'C:\\Users\\me\\AppData\\Roaming\\Watch Studio\\crash.log');
  check('the error box says what failed, that the watch design is safe, and where the log is',
    box.type === 'error' && box.title === 'Watch Studio hit an error' &&
      box.message === 'Something in Watch Studio failed. Your watch design is where you left it.' &&
      /^TypeError: boom$/m.test(box.detail) && box.detail.indexOf('at draw') === -1 &&
      box.detail.indexOf('Help → Copy a report puts the version, the parts on the bench and the last error on the clipboard') !== -1 &&
      /The log is C:\\Users\\me\\AppData\\Roaming\\Watch Studio\\crash\.log\.$/.test(box.detail),
    box.detail.split('\n')[0]);
  check('the error box offers the report first and keeping on second',
    box.buttons.join('|') === 'Copy a report|Keep working' && box.defaultId === 0 &&
      box.cancelId === 1 && box.noLink === true);
  check('a box with no error text still says something a tester can read',
    /^An unknown error$/m.test(crashBox('', '').detail) &&
      /^An unknown error$/m.test(crashBox(undefined).detail) &&
      /the app's own data folder\.$/.test(crashBox('x', '').detail));
  check('the box that follows a copied report says where it went, and what to do when it could not',
    reportCopiedBox(true, 'C:\\logs\\crash.log').message === 'The report is on the clipboard.' &&
      /^Paste it into a message to whoever sent you this build\.$/.test(reportCopiedBox(true, 'x').detail) &&
      reportCopiedBox(false, 'C:\\logs\\crash.log').title === 'Report not copied' &&
      /could not be copied\. The log is C:\\logs\\crash\.log\.$/.test(reportCopiedBox(false, 'C:\\logs\\crash.log').message));

  /* ---------------- the maker folder ---------------- */

  const makerDir = folder('maker');
  const bundle = await writeMakerBundle(makerDir, 'Diver v1', [
    { name: '.secret', text: 'never' },
    { name: '..\\escape.txt', text: 'stays inside' },
    { name: 'ok.txt', text: 'fine' },
    { name: 'logo.png', base64: Buffer.from('png bytes').toString('base64') }
  ]);
  check('the maker folder is named after the build, inside the folder picked',
    bundle.saved === true && path.dirname(bundle.folder) === path.resolve(makerDir) &&
      path.basename(bundle.folder) === 'Diver v1',
    bundle.folder);
  check('a dot-prefixed name is not written, a plain one is',
    bundle.files.sort().join(',') === 'escape.txt,logo.png,ok.txt,readme.txt' &&
      !fs.existsSync(path.join(bundle.folder, '.secret')),
    bundle.files.join(','));
  check('a name with a path in it only reaches the folder as its last part',
    fs.existsSync(path.join(bundle.folder, 'escape.txt')) &&
      !fs.existsSync(path.join(makerDir, 'escape.txt')));
  check('a bundle with no files writes nothing',
    (await writeMakerBundle(folder('emptybundle'), 'Diver v1', [])).saved === false);

  /* The folder is something to send, not something to explain: a readme says what each file is,
   * and a zip beside it is one attachment instead of four. */
  const readme = fs.readFileSync(path.join(bundle.folder, 'readme.txt'), 'utf8');
  check('the readme names every file in the folder and says what it is',
    /^Maker bundle for Diver v1$/m.test(readme) &&
      /^escape.txt — From the maker folder\.$/m.test(readme) &&
      /^logo.png — From the maker folder\.$/m.test(readme) &&
      /^ok.txt — From the maker folder\.$/m.test(readme) &&
      /Send the whole folder, or the zip beside it/.test(readme),
    readme.split('\n').slice(0, 4).join(' | '));
  check('the readme words the files a maker knows by name',
    /^build-sheet\.pdf — The build sheet: every part, the dial and the fit check, at true scale\.$/m
      .test(makerReadme(['build-sheet.pdf', 'Diver v1.watchbuild', 'dial-a.svg', 'dial-spec-a.txt', 'logo-a.png'], 'Diver v1')) &&
      /The design file: open it in Watch Studio to see or change the watch design\./.test(makerFileNote('Diver v1.watchbuild')) &&
      /The dial artwork at 1:1/.test(makerFileNote('dial-a.svg')) &&
      /the dial maker's spec/i.test(makerFileNote('dial-spec-a.txt')),
    makerFileNote('build-sheet.pdf'));
  check('the readme names the proof checklist',
    /proof checklist/i.test(makerFileNote('proof-diver-v1.txt')),
    makerFileNote('proof-diver-v1.txt'));
  check('the readme words the lower logo and custom marker artwork files',
    /lower logo on its own/i.test(makerFileNote('logo-lower-diver-v1.svg')) &&
      /custom marker artwork on its own/i.test(makerFileNote('marker-diver-v1.png')),
    makerFileNote('logo-lower-diver-v1.svg') + ' | ' + makerFileNote('marker-diver-v1.png'));

  const zip = fs.readFileSync(bundle.zip);
  check('a zip is written beside the folder, holding the files and the readme',
    zip.slice(0, 2).toString('latin1') === 'PK' &&
      zip.toString('latin1').indexOf('ok.txt') !== -1 &&
      zip.toString('latin1').indexOf('readme.txt') !== -1 &&
      path.basename(bundle.zip) === 'Diver v1.zip',
    path.basename(bundle.zip) + ' · ' + zip.length + ' bytes');
  check('a zip is a real archive: one end record and a central directory entry per file',
    zip.readUInt32LE(zip.length - 22) === 0x06054b50 &&
      zip.readUInt16LE(zip.length - 12) === bundle.files.length &&
      zip.readUInt32LE(0) === 0x04034b50);

  /* A second send must not replace a folder a maker already has. */
  const again = await writeMakerBundle(makerDir, 'Diver v1', [{ name: 'ok.txt', text: 'second' }]);
  check('a second send gets its own folder instead of replacing the first',
    path.basename(again.folder) === 'Diver v1 (2)' && again.folder !== bundle.folder &&
      fs.readFileSync(path.join(bundle.folder, 'ok.txt'), 'utf8') === 'fine' &&
      fs.readFileSync(path.join(again.folder, 'ok.txt'), 'utf8') === 'second',
    path.basename(again.folder));


  /* ---------------- what is inside a copy ---------------- */

  const inside = backupContents(JSON.stringify({
    style: 'diver',
    designs: [{ id: 'd1', name: 'Diver v1' }, { id: 'd2', name: 'GMT traveller' }, { id: 'd3', name: 'Diver v1' }]
  }));
  check('a copy names the builds in its library, without repeating one',
    !!inside && inside.names.join(',') === 'Diver v1,GMT traveller',
    inside ? inside.names.join(',') : 'no contents');

  check('a copy names the bench when nothing in it was saved',
    (() => {
      const benchOnly = backupContents(JSON.stringify({ style: 'gmt', designs: [] }));
      return !!benchOnly && benchOnly.bench === 'Gmt' && !benchOnly.names.length;
    })());

  check('a copy of a bench with no name and no designs says there is nothing saved',
    backupLabel({ bytes: 2048, contents: { names: [], bench: '' } }, '8 Dec, 16:41') ===
      '8 Dec, 16:41 · 2 KB · no saved designs');

  check('a copy that will not parse is labelled unreadable, not empty',
    backupContents('not a saved state') === null && backupContents('[]') === null &&
      backupLabel({ bytes: 300, contents: null }, '8 Dec, 16:41') ===
        '8 Dec, 16:41 · 1 KB · contents unreadable');

  check('a button names three designs and counts the rest',
    (() => {
      const five = {
        bytes: 4096,
        contents: backupContents(JSON.stringify({
          style: 'field', designs: ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({ id: 'd' + i, name }))
        }))
      };
      return backupLabel(five, '8 Dec, 16:41') === '8 Dec, 16:41 · 4 KB · 5 designs: A, B, C +2 more';
    })(), backupLabel({ bytes: 4096, contents: { names: ['A', 'B', 'C', 'D', 'E'] } }, '8 Dec, 16:41'));

  check('one design is named on its own, after the date and the size',
    backupLabel({ bytes: 231 * 1024, contents: { names: ['Diver v1'], bench: 'Diver' } }, '8 Dec, 16:41') ===
      '8 Dec, 16:41 · 231 KB · Diver v1');

  const labelDir = folder('label');
  const labelled = createBuildStore({ userData: labelDir });
  labelled.write(JSON.stringify({ style: 'dress', designs: [{ id: 'd1', name: 'Dress 01' }] }));
  const labelFile = labelled.copy(false);
  check('a copy on disk is read for the names inside it',
    !!labelFile && (labelled.contentsOf(path.basename(labelFile)) || { names: [] }).names[0] === 'Dress 01',
    labelFile ? path.basename(labelFile) : 'no copy');
  check('a name that is not a backup is never read',
    labelled.contentsOf('../../build-state.json') === null && labelled.contentsOf('notes.txt') === null);

  check('a stem keeps a plain name and never a path',
    safeStem('Diver / v1') === 'Diver - v1' && safeStem('') === 'Watch design' &&
      safeStem('..\\..\\Escape') === '..-..-Escape',
    safeStem('..\\..\\Escape'));

  /* ---------------- the save, measured ---------------- */

  /* The whole save is sent on every change, so what a full one costs is the number the split
   * would be weighed against. Eight dials with a logo and a printed face is the cap the app
   * enforces; a season of builds rides along. */
  const measureDir = folder('measure');
  const heavy = measureSave({ dir: measureDir });
  check('a save at the caps fits inside the app\u2019s own limit, written whole',
    heavy.bytes < MAX_BUILD_BYTES && heavy.onDisk === heavy.bytes,
    (heavy.bytes / 1048576).toFixed(2) + ' MB of ' + (MAX_BUILD_BYTES / 1048576) + ' MB, ' +
      heavy.onDisk + ' on disk');
  const heavyBack = createBuildStore({ userData: measureDir }).read();
  check('every dial\u2019s artwork comes back from a save that heavy',
    !!heavyBack && heavyBack.library.length === heavy.dials &&
      heavyBack.library.every((entry) => !!entry.design.logo.data && !!entry.design.face.data),
    heavyBack ? heavyBack.library.length + ' dials' : 'no save');
  check('a save at the caps is written and stringified within budget',
    saveVerdict(heavy).length === 0,
    saveVerdict(heavy).join(', ') || heavy.writeMs.toFixed(0) + ' ms to write, ' +
      heavy.stringifyMs.toFixed(0) + ' ms to stringify, budget ' + SAVE_BUDGET.writeMs + ' ms');
  const heavyCopy = heavy.copied ? fs.statSync(path.join(measureDir, 'backups', backupNames(measureDir)[0])).size : 0;
  check('the copy taken beside a save that heavy is the save, byte for byte',
    !heavy.copied || heavyCopy === heavy.bytes, heavyCopy + ' of ' + heavy.bytes + ' bytes');
  check('a save written that often leaves no temp file and one file',
    heavy.temps.length === 0 && namesIn(measureDir).join(',') === 'backups,build-state.json',
    namesIn(measureDir).join(',') || 'nothing');

  /* ---------------- a price looked up on AliExpress ---------------- */

  /* The search page is another origin and the renderer's CSP forbids its own network calls,
   * so the fetch happens in main. The parser and the lookup run against a fixture page shaped
   * like the real one, with a fake fetch, so no check run touches the network. */
  const ALI_HTML = '<html><script>window.__INIT_DATA_CALLBACK__=function(){};</script>' +
    '<script>var d={"itemList":{"content":[' +
      '{"productId":"3256807670927379","title":{"displayTitle":"38mm Case Sapphire \\"Steel\\" Fit NH35"},' +
        '"prices":{"salePrice":{"discount":66,"currencyCode":"USD","minPrice":18.74,"formattedPrice":"US $18.74"}}},' +
      '{"productId":"3256807670927380","title":{"displayTitle":"No price here"},"prices":{}},' +
      '{"productId":"3256807670927381","title":{"displayTitle":"Euro listing"},' +
        '"prices":{"salePrice":{"currencyCode":"EUR","minPrice":20.00}}},' +
      '{"productId":"3256807670927379","title":{"displayTitle":"Duplicate at another price"},' +
        '"prices":{"salePrice":{"currencyCode":"USD","minPrice":99.00}}},' +
      '{"productId":"3256807670927382","title":{"displayTitle":"Black PVD 38 mm square case"},' +
        '"prices":{"salePrice":{"currencyCode":"USD","minPrice":58.1,"maxPrice":61.2}}}' +
    ']}};</script></html>';

  check('an AliExpress search asks for the part by name and an item link names the listing',
    searchUrl('  nh35 case 38mm  ') === 'https://www.aliexpress.com/wholesale?SearchText=nh35%20case%2038mm' &&
      itemUrl('3256807670927379') === 'https://www.aliexpress.com/item/3256807670927379.html',
    searchUrl('nh35 case 38mm'));

  const aliListed = parseListings(ALI_HTML);
  check('the search page is read into listings with a title and a dollar price',
    aliListed.length === 2 && aliListed[0].id === '3256807670927379' &&
      aliListed[0].price === 18.74 && aliListed[0].currency === 'USD' &&
      aliListed[0].title === '38mm Case Sapphire "Steel" Fit NH35' &&
      aliListed[0].url === 'https://www.aliexpress.com/item/3256807670927379.html' &&
      aliListed[1].price === 58.1 && aliListed[1].max === 61.2,
    aliListed.map((l) => l.id + ' $' + l.price).join(', ') || 'none');
  check('a listing with no price, a non-dollar price or a repeated id is dropped',
    aliListed.every((l) => l.currency === 'USD') &&
      aliListed.filter((l) => l.id === '3256807670927379').length === 1 &&
      parseListings('').length === 0 && parseListings(ALI_HTML, 1).length === 1,
    aliListed.length + ' kept');

  const asked = [];
  const aliOk = await lookupPrices('nh35 case', {
    fetchImpl: async (url) => { asked.push(url); return { ok: true, status: 200, text: async () => ALI_HTML }; }
  });
  check('the lookup fetches the search page and returns the listings it read',
    aliOk.ok === true && asked[0] === searchUrl('nh35 case') && aliOk.listings.length === 2 &&
      aliOk.listings[1].price === 58.1,
    aliOk.ok ? aliOk.listings.length + ' listing(s)' : aliOk.error);

  let aliCalls = 0;
  const aliDown = await lookupPrices('nh35 case', { fetchImpl: async () => { aliCalls++; throw new Error('offline'); } });
  const aliStatus = await lookupPrices('nh35 case', { fetchImpl: async () => ({ ok: false, status: 503, text: async () => '' }) });
  const aliEmpty = await lookupPrices('nh35 case', { fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<html>no listings</html>' }) });
  const aliBlank = await lookupPrices('   ', { fetchImpl: async () => { aliCalls++; return { ok: true, status: 200, text: async () => ALI_HTML }; } });
  check('a lookup that fails says so in words and never throws',
    aliDown.ok === false && /could not be reached/.test(aliDown.error) &&
      aliStatus.ok === false && /503/.test(aliStatus.error) &&
      aliEmpty.ok === false && /No dollar-priced listings/.test(aliEmpty.error) &&
      aliBlank.ok === false && /Name the part/.test(aliBlank.error) && aliCalls === 1,
    [aliDown.error, aliStatus.error, aliEmpty.error].join(' | '));

  /* ---------------- automatic update checks ---------------- */

  const verOrder = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2',
    '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'];
  check('versions compare in semver order, including prereleases',
    verOrder.every((v, i) => i === 0 || compareVersions(verOrder[i - 1], v) < 0) &&
      compareVersions('0.30.0-beta.1', '0.30.0') < 0 && compareVersions('0.30.0-beta.10', '0.30.0-beta.2') > 0 &&
      compareVersions('v0.31.0', '0.30.9') === 1 && compareVersions('1.0.0+a', '1.0.0+b') === 0 &&
      compareVersions('not-a-version', '1.0.0') === null && parseVersion('1.2') === null &&
      parseVersion('v0.30.0-beta.1') && parseVersion('v0.30.0-beta.1').prerelease.join('.') === 'beta.1',
    verOrder.join(' < '));

  function fakeRelease(version, extra) {
    const id = 'v' + version;
    const base = 'https://github.com/atomictikijim/watch-studio/releases/download/' + id + '/';
    const exe = installerName(version);
    return Object.assign({
      tag_name: id, draft: false, prerelease: /-/.test(version), body: 'Changes in ' + version,
      html_url: 'https://github.com/atomictikijim/watch-studio/releases/tag/' + id,
      assets: [
        { name: exe, browser_download_url: base + exe },
        { name: exe + '.sha256', browser_download_url: base + exe + '.sha256' }
      ]
    }, extra || {});
  }

  const stablePick = pickUpdate([fakeRelease('0.31.0-beta.1'), fakeRelease('0.30.1')], '0.30.0', 'stable');
  const betaPick = pickUpdate([fakeRelease('0.30.0-beta.2'), fakeRelease('0.30.0')], '0.30.0-beta.1', 'beta');
  check('the update picker ignores prereleases on stable, takes a newer beta on beta, and returns nothing when current',
    stablePick && stablePick.version === '0.30.1' && betaPick && betaPick.version === '0.30.0' &&
      pickUpdate([fakeRelease('0.30.0')], '0.30.0', 'stable') === null &&
      pickUpdate([fakeRelease('0.31.0-beta.1')], '0.30.0', 'stable') === null &&
      pickUpdate([fakeRelease('0.29.9')], '0.30.0', 'stable') === null &&
      pickUpdate([fakeRelease('0.30.0-beta.1')], '0.30.0-beta.1', 'beta') === null &&
      pickUpdate([fakeRelease('0.31.0', { draft: true })], '0.30.0', 'stable') === null,
    stablePick ? stablePick.version : 'none');

  const forged = fakeRelease('0.31.0');
  forged.assets[0].browser_download_url = 'http://github.com/atomictikijim/watch-studio/releases/download/v0.31.0/' + installerName('0.31.0');
  const otherRepo = fakeRelease('0.31.0');
  otherRepo.assets[0].browser_download_url = 'https://github.com/someone/other/releases/download/v0.31.0/' + installerName('0.31.0');
  const wrongName = fakeRelease('0.31.0');
  wrongName.assets[0].browser_download_url = 'https://github.com/atomictikijim/watch-studio/releases/download/v0.31.0/Evil-Setup-0.31.0.exe';
  const onlyExe = fakeRelease('0.31.0');
  onlyExe.assets = [onlyExe.assets[0]];
  check('an installer is offered only from the Watch Studio repository over https, with its checksum',
    pickUpdate([forged], '0.30.0', 'stable').installer === null &&
      pickUpdate([otherRepo], '0.30.0', 'stable').installer === null &&
      pickUpdate([wrongName], '0.30.0', 'stable').installer === null &&
      pickUpdate([onlyExe], '0.30.0', 'stable').installer === null &&
      pickUpdate([fakeRelease('0.31.0')], '0.30.0', 'stable').installer.name === 'Watch-Studio-Setup-0.31.0.exe' &&
      releasesUrl().startsWith('https://api.github.com/repos/atomictikijim/watch-studio/releases'));

  const prefDir = folder('update-pref');
  const prefs = createUpdateSettings({ userData: prefDir });
  const prefDefault = prefs.autoCheck();
  prefs.setAutoCheck(true);
  const prefOn = createUpdateSettings({ userData: prefDir }).autoCheck();
  prefs.setAutoCheck(false);
  const prefOff = createUpdateSettings({ userData: prefDir }).autoCheck();
  fs.writeFileSync(updateStatePath(prefDir), '{damaged', 'utf8');
  const prefDamaged = createUpdateSettings({ userData: prefDir }).autoCheck();
  check('automatic update checks are off by default, saved in app data, and a damaged file reads as off',
    prefDefault === false && prefOn === true && prefOff === false && prefDamaged === false &&
      prefDir !== prefDir + path.sep && fs.existsSync(path.join(prefDir, 'update-state.json')),
    'default=' + prefDefault + ' on=' + prefOn + ' off=' + prefOff + ' damaged=' + prefDamaged);

  let autoCalls = 0;
  const autoOff = await runAutoCheck({
    enabled: prefs.autoCheck(), currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => { autoCalls++; return { ok: true, status: 200, json: async () => [] }; }
  });
  check('no update request is made when automatic checks are off',
    autoOff.skipped === 'off' && autoOff.update === null && autoCalls === 0,
    autoCalls + ' request(s)');

  const releaseList = [fakeRelease('0.31.0-beta.1'), fakeRelease('0.30.1')];
  const seenApi = [];
  const found = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async (url) => {
      seenApi.push(url);
      return { ok: true, status: 200, json: async () => releaseList };
    }
  });
  check('a manual check fetches the GitHub releases API and returns the newer release',
    found.ok === true && found.update && found.update.version === '0.30.1' &&
      found.update.installer.name === 'Watch-Studio-Setup-0.30.1.exe' &&
      seenApi.length === 1 && /^https:\/\/api\.github\.com\//.test(seenApi[0]),
    seenApi[0] || 'no request');

  const stableNoBeta = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => [fakeRelease('0.31.0-beta.2')] })
  });
  check('a stable build does not take a newer beta from the API',
    stableNoBeta.ok === true && stableNoBeta.update === null,
    stableNoBeta.update ? stableNoBeta.update.version : 'none');

  const netDown = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => { throw new Error('offline'); }
  });
  const httpDown = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) })
  });
  const badJson = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } })
  });
  const notList = await fetchLatestRelease({
    currentVersion: '0.30.0', channel: 'stable',
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ message: 'API rate limit exceeded' }) })
  });
  check('update check failures report a clear reason and never throw',
    netDown.ok === false && /offline/.test(netDown.error) &&
      httpDown.ok === false && /503/.test(httpDown.error) &&
      badJson.ok === false && /could not check/i.test(badJson.error) &&
      notList.ok === false && /could not be read/.test(notList.error),
    [netDown.error, httpDown.error, notList.error].join(' | '));

  /* The SHA-256 file the release workflow writes is "<hash>  <file name>\n". */
  const goodBytes = Buffer.from('MZ fake Watch Studio installer bytes');
  const goodHash = require('node:crypto').createHash('sha256').update(goodBytes).digest('hex');
  check('a sha256 file is read for its hash, and a different file name is refused',
    parseSha256(goodHash + '  Watch-Studio-Setup-0.31.0.exe\n', 'Watch-Studio-Setup-0.31.0.exe') === goodHash &&
      parseSha256(goodHash + '\n', 'Watch-Studio-Setup-0.31.0.exe') === goodHash &&
      parseSha256(goodHash + '  Another-Setup.exe\n', 'Watch-Studio-Setup-0.31.0.exe') === '' &&
      parseSha256('nonsense', 'Watch-Studio-Setup-0.31.0.exe') === '');

  const update = pickUpdate([fakeRelease('0.31.0')], '0.30.0', 'stable');
  const dlDir = folder('update-dl');
  const bytesOf = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const dlFake = async (url) => {
    if (url === update.installer.url) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(goodBytes) };
    if (url === update.installer.sha256Url) {
      return { ok: true, status: 200, text: async () => goodHash + '  ' + update.installer.name + '\n' };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  const goodDl = await downloadInstaller(update, { dir: dlDir, fetchImpl: dlFake });
  check('a matching installer downloads to a file and its SHA-256 is verified',
    goodDl.ok === true && goodDl.verified === true && goodDl.sha256 === goodHash &&
      fs.existsSync(goodDl.file) && fs.readFileSync(goodDl.file).equals(goodBytes) &&
      fs.readdirSync(dlDir).join(',') === update.installer.name,
    goodDl.ok ? path.basename(goodDl.file) + ' ' + goodDl.bytes + ' bytes' : goodDl.error);

  const badDir = folder('update-bad');
  const mismatch = await downloadInstaller(update, {
    dir: badDir,
    fetchImpl: async (url) => {
      if (url === update.installer.url) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(goodBytes) };
      return { ok: true, status: 200, text: async () => '0'.repeat(64) + '  ' + update.installer.name };
    }
  });
  check('a checksum mismatch deletes the download and does not keep it',
    mismatch.ok === false && /SHA-256/.test(mismatch.error) && fs.readdirSync(badDir).length === 0,
    mismatch.error);

  const sumDir = folder('update-sum-down');
  const sumDown = await downloadInstaller(update, {
    dir: sumDir,
    fetchImpl: async (url) => {
      if (url === update.installer.url) return { ok: true, status: 200, arrayBuffer: async () => bytesOf(goodBytes) };
      throw new Error('offline');
    }
  });
  const exeDownDir = folder('update-exe-down');
  const exeDown = await downloadInstaller(update, {
    dir: exeDownDir,
    fetchImpl: async () => ({ ok: false, status: 404, text: async () => '' })
  });
  const noInstaller = await downloadInstaller(pickUpdate([onlyExe], '0.30.0', 'stable'),
    { dir: folder('update-none'), fetchImpl: dlFake });
  check('download failures leave no file behind and say what went wrong',
    sumDown.ok === false && /checksum/.test(sumDown.error) && fs.readdirSync(sumDir).length === 0 &&
      exeDown.ok === false && /404/.test(exeDown.error) && fs.readdirSync(exeDownDir).length === 0 &&
      noInstaller.ok === false && /no Windows installer/.test(noInstaller.error),
    [sumDown.error, exeDown.error, noInstaller.error].join(' | '));

  /* ---------------- true-size printing ---------------- */
  const { checkPrintSheet, printWarningBox, printOptions, printDocument } = require('../src/main/print');
  const sampleSheet = '<!DOCTYPE html><html><head><style>@page { size: A4; margin: 14mm; } ' +
    '.bar { width: 50mm; }</style></head><body><span>50 mm</span></body></html>';
  const checkedPrint = checkPrintSheet({ html: sampleSheet, title: 'Dial template', design: 'Aurora' });
  check('a true-size print sheet needs an @page rule and a 50 mm bar',
    checkedPrint.ok === true && checkedPrint.title === 'Dial template' && checkedPrint.design === 'Aurora' &&
      checkPrintSheet({ html: '<p>hi</p>' }).ok === false &&
      checkPrintSheet({ html: '<style>@page { size: A4; }</style>' }).ok === false &&
      checkPrintSheet({ html: ' ' }).ok === false,
    checkedPrint.ok ? checkedPrint.title : checkedPrint.error);
  const printWarn = printWarningBox('Dial template');
  check('the print warning names 100%, Actual size, Fit to page and the 50 mm bar',
    /100%/.test(printWarn.detail) && /Actual size/.test(printWarn.detail) &&
      /Fit to page/.test(printWarn.detail) && /50 mm/.test(printWarn.detail) &&
      /Dial template/.test(printWarn.detail) && printWarn.type === 'warning' &&
      printWarn.buttons[0] === 'Continue to print' && printWarn.buttons[1] === 'Cancel' && printWarn.cancelId === 1,
    printWarn.message);
  const printOpts = printOptions();
  check('the native print options ask for A4 at 100% with backgrounds',
    printOpts.silent === false && printOpts.printBackground === true && printOpts.scaleFactor === 100 &&
      printOpts.pageSize === 'A4' && printOpts.landscape === false &&
      printOpts.margins && printOpts.margins.marginType === 'default',
    JSON.stringify(printOpts));

  const printDir = folder('print');
  const printTemp = path.join(printDir, 'sheet.html');
  let printSeen = null;
  let printLoaded = '';
  let printDestroyed = false;
  let printWindow = null;
  const printIo = (success, reason) => ({
    tempPath: printTemp,
    writeFile: (file, data) => fs.promises.writeFile(file, data, 'utf8'),
    removeFile: (file) => fs.promises.rm(file, { force: true }),
    makeWindow: () => {
      printDestroyed = false;
      printWindow = {
        loadFile: async (file) => { printLoaded = fs.readFileSync(file, 'utf8'); },
        isDestroyed: () => printDestroyed,
        destroy: () => { printDestroyed = true; },
        webContents: { print: (options, done) => { printSeen = options; done(success, reason); } }
      };
      return printWindow;
    }
  });
  const goodPrint = await printDocument(sampleSheet, printIo(true, ''));
  check('printing loads the hidden sheet and opens the native dialog at 100%',
    goodPrint.printed === true && goodPrint.canceled === false && printLoaded === sampleSheet &&
      printSeen && printSeen.scaleFactor === 100 && printSeen.pageSize === 'A4' &&
      printSeen.printBackground === true && printDestroyed && !fs.existsSync(printTemp),
    JSON.stringify({ printed: goodPrint.printed, loaded: printLoaded.length, destroyed: printDestroyed }));
  const cancelPrint = await printDocument(sampleSheet, printIo(false, 'cancelled'));
  check('a cancelled native print comes back as cancelled, not an error',
    cancelPrint.printed === false && cancelPrint.canceled === true && cancelPrint.error === 'cancelled' &&
      printDestroyed && !fs.existsSync(printTemp), JSON.stringify(cancelPrint));
  const failPrint = await printDocument(sampleSheet, printIo(false, 'printer offline'));
  check('a failed native print reports the printer reason',
    failPrint.printed === false && failPrint.canceled === false && failPrint.error === 'print failed' &&
      failPrint.detail === 'printer offline' && !fs.existsSync(printTemp), JSON.stringify(failPrint));
  let loadDestroyed = false;
  const loadFailPrint = await printDocument(sampleSheet, {
    tempPath: printTemp,
    writeFile: (file, data) => fs.promises.writeFile(file, data, 'utf8'),
    removeFile: (file) => fs.promises.rm(file, { force: true }),
    makeWindow: () => ({
      loadFile: async () => { throw new Error('load failed'); },
      isDestroyed: () => loadDestroyed,
      destroy: () => { loadDestroyed = true; },
      webContents: { print: () => { throw new Error('should not print'); } }
    })
  });
  check('a sheet that will not load is reported and the hidden window is cleaned up',
    loadFailPrint.printed === false && loadFailPrint.canceled === false &&
      /load failed/.test(loadFailPrint.detail) && loadDestroyed && !fs.existsSync(printTemp),
    JSON.stringify(loadFailPrint));

  const mainSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'main', 'main.js'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'main', 'preload.js'), 'utf8');
  check('the File menu and bridge offer true-size printing for the build sheet and dial template',
    /Print build sheet at 100%…/.test(mainSrc) && /Print dial template at 100%…/.test(mainSrc) &&
      /ipcMain\.handle\('print:sheet'/.test(mainSrc) && /printWarningBox\(sheet\.title\)/.test(mainSrc) &&
      /ipcMain\.handle\('print:last'/.test(mainSrc) && /printSheet: \(payload\) => ipcRenderer\.invoke\('print:sheet'/.test(preloadSrc) &&
      /lastPrint: process\.env\.WS_USER_DATA/.test(preloadSrc));
  check('the File menu and dialogs say design file, and the build sheet keeps its name',
    /label: 'Open design file…'/.test(mainSrc) && /label: 'Save design file'/.test(mainSrc) &&
      /label: 'Save design file as…'/.test(mainSrc) &&
      !/label: 'Open build…'|label: 'Save build'|label: 'Save build as…'/.test(mainSrc) &&
      /Export build sheet \(PDF\)…/.test(mainSrc) &&
      /title: 'Save design file'/.test(mainSrc) && /title: 'Open a design file'/.test(mainSrc) &&
      /name: 'Watch design file'/.test(mainSrc) &&
      /'The design file was not written\.'/.test(mainSrc) &&
      /'That file is not a Watch Studio design file\.'/.test(mainSrc));
  check('the Help menu has the opt-in checkbox and the manual check, and startup checks only when opted in',
    /Check for updates automatically/.test(mainSrc) && /Check for updates now…/.test(mainSrc) &&
      /if \(updateSettings\.autoCheck\(\)\)/.test(mainSrc) &&
      /runAutoCheck\(\{ enabled: updateSettings\.autoCheck\(\)/.test(mainSrc));

  /* The app is dark on every PC: the title bar, the menu bar and the controls Chromium draws
   * follow nativeTheme, and the app's own message boxes are dark windows instead of the
   * system's white dialog. The open and save pickers stay the OS file dialog. */
  const boxSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'main', 'box.js'), 'utf8');
  const boxPreloadSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'main', 'box-preload.js'), 'utf8');
  const boxHtml = fs.readFileSync(path.join(APP_DIR, 'src', 'renderer', 'box.html'), 'utf8');
  const boxPageSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'renderer', 'box.js'), 'utf8');
  const stylesSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'renderer', 'styles.css'), 'utf8');
  check('the app chrome and its menus are dark on a light Windows',
    /nativeTheme\.themeSource = 'dark'/.test(mainSrc) &&
      /color-scheme: dark;/.test(stylesSrc) &&
      /Menu\.setHighlightColors\(\{ dark: \{ background: '#c9a45c', foreground: '#0b0d10' \} \}\)/.test(mainSrc) &&
      /require\('\.\/box'\)/.test(mainSrc) && !/dialog\.showMessageBox/.test(mainSrc) &&
      /dialog\.showSaveDialog/.test(mainSrc) && /dialog\.showOpenDialog/.test(mainSrc));
  const { boxModel } = require('../src/main/box');
  const aboutModel = boxModel({
    type: 'info', title: 'About Watch Studio', message: 'Watch Studio 0.36.0',
    detail: 'Beta build: a prerelease.\n\nPlan and price watch designs.', buttons: ['OK']
  });
  const restoreModel = boxModel({
    type: 'warning', title: 'Restore a backup', message: 'Replace the bench?', detail: 'Copied aside first.',
    buttons: ['6:31 PM · 2.4 MB · Simple Chrono', '6:01 PM · 2.2 MB · Simple Chrono', 'Cancel'],
    defaultId: 0, cancelId: 2
  });
  const emptyModel = boxModel({});
  const rangeModel = boxModel({ buttons: ['Yes', 'No'], defaultId: 9, cancelId: 7, type: 'nope' });
  check('the themed message box keeps the words, the buttons and the default choice',
    aboutModel.title === 'About Watch Studio' && aboutModel.message === 'Watch Studio 0.36.0' &&
      /Beta build: a prerelease\.\n\nPlan and price/.test(aboutModel.detail) &&
      aboutModel.buttons.join(',') === 'OK' && aboutModel.defaultId === 0 && aboutModel.cancelId === 0 &&
      aboutModel.stacked === false && aboutModel.type === 'info' &&
      restoreModel.stacked === true && restoreModel.cancelId === 2 && restoreModel.buttons[2] === 'Cancel' &&
      emptyModel.buttons.join(',') === 'OK' && emptyModel.type === 'info' && emptyModel.detail === '' &&
      rangeModel.defaultId === 0 && rangeModel.cancelId === 1 && rangeModel.type === 'info',
    JSON.stringify({ aboutModel, restoreModel }));
  check('the themed message box is a dark modal window matched to the app palette',
    /modal: Boolean\(parent\)/.test(boxSrc) && /backgroundColor: '#0b0d10'/.test(boxSrc) &&
      /preload: path\.join\(__dirname, 'box-preload\.js'\)/.test(boxSrc) &&
      /loadFile\(path\.join\(__dirname, '\.\.', 'renderer', 'box\.html'\)\)/.test(boxSrc) &&
      /process\.env\.WS_USER_DATA/.test(boxSrc) && /dialog\.showMessageBox\(parent, clean\)/.test(boxSrc) &&
      /color-scheme: dark;/.test(boxHtml) && /--bg: #0b0d10;/.test(boxHtml) && /--gold: #c9a45c;/.test(boxHtml) &&
      /script-src 'self'/.test(boxHtml) && /exposeInMainWorld\('boxApi'/.test(boxPreloadSrc) &&
      /window\.boxApi/.test(boxPageSrc) && /document\.title = opts\.title/.test(boxPageSrc) &&
      /api\.answer\(index\)/.test(boxPageSrc) && /opts\.cancelId/.test(boxPageSrc));

  for (const dir of roots) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* Windows may hold a file */ }
  }

  console.log('\n' + (failed ? failed + ' main check(s) failed' : 'all main checks passed'));
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error('check run failed: ' + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
