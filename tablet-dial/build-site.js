'use strict';

/* Builds the deployable copy of the tablet dial page into tablet-dial/site/.
 *
 *   node tablet-dial/build-site.js
 *
 * The local page loads the shared catalogue, engine and dial code from
 * watch-studio-win/src/renderer. A hosted copy cannot reach outside its own folder, so this
 * copies those files beside the page and rewrites the script paths. The output is a
 * static site with one tiny worker that serves the assets — no build tools, no network.
 * The service worker's cache name is stamped from the package version and a hash of the
 * built files, so each changed deploy gets a fresh offline cache automatically.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const HERE = __dirname;
const REPO = path.resolve(HERE, '..');
const RENDERER = path.join(REPO, 'watch-studio-win', 'src', 'renderer');
const OUT = path.join(HERE, 'site');
const PUB = path.join(OUT, 'public');
const SHARED = ['catalog.js', 'engine.js', 'dial.js', 'library-file.js'];
const ICONS = ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(PUB, 'renderer'), { recursive: true });

const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8')
  .replace(/\.\.\/watch-studio-win\/src\/renderer\//g, 'renderer/');
fs.writeFileSync(path.join(PUB, 'index.html'), html);
fs.copyFileSync(path.join(HERE, 'tablet.css'), path.join(PUB, 'tablet.css'));
fs.copyFileSync(path.join(HERE, 'tablet.js'), path.join(PUB, 'tablet.js'));
fs.copyFileSync(path.join(HERE, 'manifest.webmanifest'), path.join(PUB, 'manifest.webmanifest'));
fs.mkdirSync(path.join(PUB, 'icons'), { recursive: true });
for (const icon of ICONS) {
  fs.copyFileSync(path.join(HERE, 'icons', icon), path.join(PUB, 'icons', icon));
}
for (const file of SHARED) {
  fs.copyFileSync(path.join(RENDERER, file), path.join(PUB, 'renderer', file));
}

function publicFiles(dir, base, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) publicFiles(full, base, out);
    else out.push({ name: path.relative(base, full).split(path.sep).join('/'), file: full });
  }
  return out;
}

/* The cache name changes whenever any built file, the worker template or the package version
 * changes. That changes sw.js itself, so the browser installs the new worker, fills the new
 * cache, and deletes the old one on activate. */
const swTemplate = fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8');
const CACHE_LINE = /var CACHE_NAME = '[^']+';/;
if (!CACHE_LINE.test(swTemplate)) {
  throw new Error('tablet-dial/sw.js has no CACHE_NAME line to stamp');
}
const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'watch-studio-win', 'package.json'), 'utf8'));
const hash = crypto.createHash('sha256');
const files = publicFiles(PUB, PUB, []).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
for (const entry of files) {
  hash.update(entry.name);
  hash.update('\0');
  hash.update(fs.readFileSync(entry.file));
  hash.update('\0');
}
hash.update(swTemplate);
const cacheName = 'watch-studio-tablet-dial-' + pkg.version + '-' + hash.digest('hex').slice(0, 12);
/* The local page caches the shared renderer files at their repo paths; the hosted copy has
 * them under renderer/, so the service worker's shell list is rewritten the same way. */
const sw = swTemplate
  .replace(/\.\.\/watch-studio-win\/src\/renderer\//g, 'renderer/')
  .replace(CACHE_LINE, "var CACHE_NAME = '" + cacheName + "';");
fs.writeFileSync(path.join(PUB, 'sw.js'), sw);

fs.writeFileSync(path.join(OUT, 'worker.js'),
  "'use strict';\n\n" +
  "/* Serves the tablet dial page's static files from the site's assets. */\n" +
  'export default {\n' +
  '  async fetch(request, env) {\n' +
  '    return env.ASSETS.fetch(request);\n' +
  '  }\n' +
  '};\n');

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({
  entrypoint: 'worker.js',
  compatibilityDate: '2026-12-01',
  modules: [{ name: 'worker.js', type: 'esm', path: 'worker.js' }],
  assetsDirectory: 'public',
  spa: false
}, null, 2) + '\n');

console.log('Built tablet-dial/site/ (' + (8 + SHARED.length) + ' files in public/ + worker.js + manifest.json; cache ' + cacheName + ')');
