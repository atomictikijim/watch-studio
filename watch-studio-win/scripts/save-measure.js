'use strict';

/* The save, measured — how big it gets and what writing it costs.
 *
 *   npm run save:measure            the numbers, as a table
 *   npm run save:measure -- --check the same numbers, exit 1 if a budget is broken
 *
 * Every change in Watch Studio sends the whole state — the bench, the build library, every
 * saved dial with its artwork and logo — to the main process, which writes it whole. The
 * throttle (150 ms, or 1 s while a drag continues on a large build) exists because of that.
 * Before designing a split, this measures what the whole save actually costs at the caps the
 * app enforces: eight dials (LIB_MAX), each with a logo at 720 px and a printed face at 1200 px,
 * and a season of builds.
 *
 * The state crosses from the page to the main process before any of this work starts, and at
 * the caps that hop is the biggest part of a change. It needs a real renderer and bridge, so
 * it is timed in the window suite (`npm run test:ui`) against the same `buildState()` and the
 * `hopMs` budget here; this script measures what happens once the state has landed.
 *
 * The artwork here is payload of the size the app's own caps allow, not a picture: what is
 * measured is bytes and time, and a deterministic blob of that size measures both honestly.
 * `test/main-check.js` runs the same measurement against budgets, so a change that makes the
 * save three times heavier fails a check rather than arriving on a tester's disk.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createBuildStore, MAX_BUILD_BYTES } = require('../src/main/build-store');

const DIALS = 8;                 // LIB_MAX in the renderer: one design per slot
const BUILDS = 40;               // a season of saved builds
const LOGO_BYTES = 220 * 1024;   // what a 720 px PNG logo comes to
const FACE_BYTES = 450 * 1024;   // what a 1200 px printed face at 0.92 comes to
const WRITES = 15;

/* A deterministic blob of `n` bytes, base64: incompressible, the way a photograph is. */
function payload(n, seed) {
  const bytes = Buffer.allocUnsafe(n);
  let x = seed || 12345;
  for (let i = 0; i < n; i += 1) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    bytes[i] = (x >>> 16) & 0xff;
  }
  return bytes.toString('base64');
}

/* One saved state as the app writes it: the bench, the library of builds, the dial library with
 * artwork, the parts added from links and the price rechecks. */
function buildState(options) {
  const settings = Object.assign({ dials: DIALS, builds: BUILDS, artwork: true }, options || {});
  const library = [];
  for (let n = 1; n <= settings.dials; n += 1) {
    const design = {
      name: 'Saved dial ' + n,
      dia: 31.5, color: '#10141a', texture: 'sunray', indices: 'baton', date: 'none',
      font: 'sans', brand: 'AURORA', sub: 'AUTOMATIC', logoSide: 'top'
    };
    if (settings.artwork) {
      design.logo = { data: 'data:image/png;base64,' + payload(LOGO_BYTES, n * 7 + 1), name: 'logo-' + n + '.png', w: 720, h: 240, size: 6, pos: 'top' };
      design.face = { data: 'data:image/jpeg;base64,' + payload(FACE_BYTES, n * 13 + 3), name: 'print-' + n + '.jpg', w: 1200, h: 1200, zoom: 1, x: 0, y: 0 };
    }
    library.push({ id: 'cd_' + n, design: design });
  }
  const designs = [];
  for (let n = 1; n <= settings.builds; n += 1) {
    designs.push({
      id: 'wd_' + n, name: 'Build ' + n, savedAt: '2026-12-09T12:00:00.000Z',
      build: {
        style: 'diver',
        parts: {
          movement: 'nh35', case: 'c40diver', dial: 'cd_' + ((n % settings.dials) + 1),
          hands: 'h_baton', bezel: 'b_dive_black', crystal: 'x_sapph_dome', crown: 'w_sii_plain',
          strap: 's_leather_black', chapter: 'ch_31_min'
        },
        time: { h: 10, m: 9, s: 30 }, tools: true, proof: { swatch: '2026-12-08' }
      }
    });
  }
  return {
    style: 'diver',
    parts: designs[0].build.parts,
    time: { h: 10, m: 9, s: 30 },
    tools: true,
    proof: { swatch: '2026-12-08' },
    project: { id: 'wd_1', name: 'Build 1' },
    designs: designs,
    library: library,
    customParts: [{ id: 'cp_1', name: 'Link strap', url: 'https://example.com/strap', added: '2026-12-09' }],
    priceChecks: { c40diver: { price: 41, supplier: 'AliExpress', checked: '2026-12-08' } }
  };
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/* The whole measurement: the text as the page sends it, what stringifying it costs there, what
 * the write costs here, and what the one back-up copy costs. */
function measure(options) {
  const settings = options || {};
  const state = buildState(settings);
  const text = JSON.stringify(state, null, 2);
  const compact = JSON.stringify(state);

  const stringify = [];
  for (let i = 0; i < WRITES; i += 1) {
    const t0 = process.hrtime.bigint();
    JSON.stringify(state);
    stringify.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }

  const dir = settings.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'ws-save-measure-'));
  const own = !settings.dir;
  const store = createBuildStore({ userData: dir, keep: 12 });
  const writes = [];
  for (let i = 0; i < WRITES; i += 1) {
    const t0 = process.hrtime.bigint();
    store.write(text);
    writes.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  const backupStart = process.hrtime.bigint();
  const copy = store.copyIfDue(0);
  const backupMs = Number(process.hrtime.bigint() - backupStart) / 1e6;

  const small = JSON.stringify(buildState({ dials: 1, builds: 1, artwork: false }));
  const out = {
    bytes: Buffer.byteLength(text, 'utf8'),
    compactBytes: Buffer.byteLength(compact, 'utf8'),
    smallBytes: Buffer.byteLength(small, 'utf8'),
    stringifyMs: median(stringify),
    writeMs: median(writes),
    backupMs: backupMs,
    copied: !!copy,
    onDisk: fs.statSync(store.buildPath).size,
    temps: fs.readdirSync(dir).filter((name) => name.endsWith('.tmp')),
    dials: settings.dials || DIALS,
    builds: settings.builds || BUILDS,
    maxBytes: MAX_BUILD_BYTES
  };
  if (own) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* the OS sweeps its own temp */ }
  }
  return out;
}

/* What the measurement is held to. Deliberately generous: these are the bounds at which the
 * whole-save design starts to hurt a tester, not the numbers on one machine. */
const BUDGET = {
  bytes: 12 * 1024 * 1024,   // the caps leave room inside MAX_BUILD_BYTES
  hopMs: 400,                // page to main, timed in the window suite
  writeMs: 400,
  stringifyMs: 400
};

function verdict(result) {
  const over = [];
  if (result.bytes > BUDGET.bytes) over.push('state ' + (result.bytes / 1048576).toFixed(1) + ' MB');
  if (typeof result.hopMs === 'number' && result.hopMs > BUDGET.hopMs) {
    over.push('hop ' + result.hopMs.toFixed(0) + ' ms');
  }
  if (result.writeMs > BUDGET.writeMs) over.push('write ' + result.writeMs.toFixed(0) + ' ms');
  if (result.stringifyMs > BUDGET.stringifyMs) over.push('stringify ' + result.stringifyMs.toFixed(0) + ' ms');
  return over;
}

function report(result) {
  const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
  const kb = (n) => (n / 1024).toFixed(1) + ' KB';
  console.log('Watch Studio — the save, measured');
  console.log('');
  console.log('  dials            ' + result.dials + ' with a logo and a printed face (the cap)');
  console.log('  builds           ' + result.builds);
  console.log('  state, pretty    ' + mb(result.bytes) + '   (the text the page sends)');
  console.log('  state, compact   ' + mb(result.compactBytes));
  console.log('  hop to main      ' + (typeof result.hopMs === 'number'
    ? result.hopMs.toFixed(1) + ' ms   median, in the window suite'
    : 'timed in the window suite (npm run test:ui)'));
  console.log('  JSON.stringify   ' + result.stringifyMs.toFixed(1) + ' ms   median of ' + WRITES);
  console.log('  write            ' + result.writeMs.toFixed(1) + ' ms   median of ' + WRITES + ', whole file');
  console.log('  back-up copy     ' + result.backupMs.toFixed(1) + ' ms   ' + (result.copied ? 'one copy' : 'not due'));
  console.log('  on disk          ' + mb(result.onDisk) + '   temp files left: ' + result.temps.length);
  console.log('  small state      ' + kb(result.smallBytes) + '   one build, no artwork');
  console.log('  the app cap      ' + mb(result.maxBytes));
  console.log('');
  const over = verdict(result);
  console.log(over.length
    ? 'Over budget: ' + over.join(', ')
    : 'Within budget: a whole save at the caps costs ' + result.writeMs.toFixed(0) + ' ms of writing,' +
      ' after the hop the window suite times (budget ' + BUDGET.hopMs + ' ms).');
}

module.exports = { buildState, measure, report, verdict, BUDGET, DIALS, BUILDS, LOGO_BYTES, FACE_BYTES };

if (require.main === module) {
  const result = measure({});
  report(result);
  if (process.argv.includes('--check') && verdict(result).length) process.exitCode = 1;
}
