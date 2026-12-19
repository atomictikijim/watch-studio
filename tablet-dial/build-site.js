'use strict';

/* Builds the deployable copy of the tablet dial page into tablet-dial/site/.
 *
 *   node tablet-dial/build-site.js
 *
 * The local page loads the shared catalogue, engine and dial code from
 * watch-studio-win/src/renderer. A hosted copy cannot reach outside its own folder, so this
 * copies those three files beside the page and rewrites the script paths. The output is a
 * static site with one tiny worker that serves the assets — no build tools, no network.
 */

const fs = require('node:fs');
const path = require('node:path');

const HERE = __dirname;
const REPO = path.resolve(HERE, '..');
const RENDERER = path.join(REPO, 'watch-studio-win', 'src', 'renderer');
const OUT = path.join(HERE, 'site');
const PUB = path.join(OUT, 'public');
const SHARED = ['catalog.js', 'engine.js', 'dial.js', 'library-file.js'];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(PUB, 'renderer'), { recursive: true });

const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8')
  .replace(/\.\.\/watch-studio-win\/src\/renderer\//g, 'renderer/');
fs.writeFileSync(path.join(PUB, 'index.html'), html);
fs.copyFileSync(path.join(HERE, 'tablet.css'), path.join(PUB, 'tablet.css'));
fs.copyFileSync(path.join(HERE, 'tablet.js'), path.join(PUB, 'tablet.js'));
for (const file of SHARED) {
  fs.copyFileSync(path.join(RENDERER, file), path.join(PUB, 'renderer', file));
}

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

console.log('Built tablet-dial/site/ (' + (html.length + SHARED.length) + ' files in public/ + worker.js + manifest.json)');
