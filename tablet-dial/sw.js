'use strict';

/* Offline cache for the tablet dial page. The page shell, the shared renderer code and the
 * icons are cached on install, so the page opens without a server or internet once the
 * installed app has been opened once online over HTTPS (or localhost). On iOS and iPadOS a
 * home-screen app keeps its own cache separate from Safari, so open the new icon online once.
 * build-site.js stamps CACHE_NAME with the package version and a hash of the built files, so
 * each changed deploy gets a fresh cache; the local server keeps the 'local' cache name. */

var CACHE_NAME = 'watch-studio-tablet-dial-local';
var CACHE_PREFIX = 'watch-studio-tablet-dial-';
var APP_SHELL = [
  './index.html',
  './tablet.css',
  './tablet.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  '../watch-studio-win/src/renderer/catalog.js',
  '../watch-studio-win/src/renderer/engine.js',
  '../watch-studio-win/src/renderer/dial.js',
  '../watch-studio-win/src/renderer/library-file.js'
];

function shellUrl(path) {
  return new URL(path, self.location.href).href;
}

var INDEX_URL = shellUrl('./index.html');

function cacheShell(cache, urls) {
  return Promise.all(urls.map(function (url) {
    return fetch(url, { cache: 'reload' }).then(function (res) {
      if (!res.ok) throw new Error('Cannot cache ' + url + ' (' + res.status + ')');
      return cache.put(url, res);
    });
  }));
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cacheShell(cache, APP_SHELL.map(shellUrl));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async function () {
    var cache = await caches.open(CACHE_NAME);
    if (req.mode === 'navigate') {
      var page = await cache.match(INDEX_URL);
      if (page) return page;
    }
    var hit = await cache.match(req, { ignoreSearch: true });
    return hit || fetch(req);
  })());
});
