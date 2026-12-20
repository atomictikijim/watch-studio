'use strict';

/* Small read-only static server for the tablet dial page.
 *
 *   node tablet-dial/serve.js
 *       -> http://127.0.0.1:8080/tablet-dial/   (this PC only)
 *
 *   node tablet-dial/serve.js --host 192.168.4.96 --port 8080
 *       -> http://192.168.4.96:8080/tablet-dial/   (a tablet on the same network)
 *
 * The page loads the shared catalogue, engine and dial code straight out of
 * watch-studio-win/src/renderer, so only those three files and the tablet-dial folder are
 * served: nothing else in the repo is reachable, and nothing can be written.
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const HOST = arg('host', '127.0.0.1');
const PORT = Number(arg('port', '8080')) || 8080;
const SHARED = [
  '/watch-studio-win/src/renderer/catalog.js',
  '/watch-studio-win/src/renderer/engine.js',
  '/watch-studio-win/src/renderer/dial.js',
  '/watch-studio-win/src/renderer/library-file.js'
];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Only GET is served.');
    return;
  }
  let pathname = '/';
  try { pathname = decodeURIComponent(new URL(req.url, 'http://tablet').pathname); } catch (err) { pathname = '/'; }
  if (pathname === '/' || pathname === '/tablet-dial') {
    res.writeHead(302, { location: '/tablet-dial/' });
    res.end();
    return;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  if (pathname.indexOf('\0') !== -1 ||
      (!pathname.startsWith('/tablet-dial/') && SHARED.indexOf(pathname) === -1)) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found.');
    return;
  }
  const file = path.resolve(ROOT, '.' + pathname);
  const rel = path.relative(ROOT, file);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not served.');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found.');
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});

server.listen(PORT, HOST, () => {
  console.log('Tablet dial page: http://' + HOST + ':' + PORT + '/tablet-dial/');
  console.log('Serving the tablet-dial folder and the three shared renderer scripts, read-only.');
  console.log('Press Ctrl+C to stop.');
});
