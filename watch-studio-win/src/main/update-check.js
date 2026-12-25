'use strict';

/* Update checks for Watch Studio.
 *
 * The app is offline-first, so nothing here runs at startup unless the user ticks
 * Help → Check for updates automatically. A manual check always works.
 *
 * The module has no Electron dependency: the GitHub API call, the release picker, the
 * checksum check and the preference file are all plain Node, so the main-process checks
 * drive them against a fake fetch and a temp folder without touching the network.
 *
 * Security: the API and asset URLs are https only, an asset must be a named installer
 * for the configured repository, and the downloaded installer is hashed with SHA-256 and
 * compared with the release's .sha256 before it is kept. A mismatch deletes the file.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REPO = 'atomictikijim/watch-studio';
const STATE_FILE = 'update-state.json';
const MAX_INSTALLER_BYTES = 512 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15000;

function releasesUrl(repo) {
  const slug = String(repo || REPO);
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug)) throw new Error('bad repository name');
  return 'https://api.github.com/repos/' + slug + '/releases?per_page=30';
}

function installerName(version) {
  return 'Watch-Studio-Setup-' + version + '.exe';
}

/* Semantic version with an optional prerelease part. Build metadata is ignored. */
function parseVersion(text) {
  const raw = String(text == null ? '' : text).trim();
  const match = raw.match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  const prerelease = match[4] ? match[4].split('.') : [];
  if (prerelease.some((part) => !part)) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: prerelease
  };
}

function comparePrerelease(a, b) {
  if (!a.length && !b.length) return 0;
  if (!a.length) return 1;       // a release outranks a prerelease
  if (!b.length) return -1;
  const count = Math.max(a.length, b.length);
  for (let i = 0; i < count; i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined) return -1;   // fewer fields ranks lower
    if (right === undefined) return 1;
    const leftNum = /^\d+$/.test(left);
    const rightNum = /^\d+$/.test(right);
    if (leftNum && rightNum) {
      const diff = Number(left) - Number(right);
      if (diff !== 0) return diff < 0 ? -1 : 1;
      continue;
    }
    if (leftNum !== rightNum) return leftNum ? -1 : 1; // numeric < alphanumeric
    if (left !== right) return left < right ? -1 : 1;
  }
  return 0;
}

function compareVersions(a, b) {
  const left = typeof a === 'string' ? parseVersion(a) : a;
  const right = typeof b === 'string' ? parseVersion(b) : b;
  if (!left || !right) return null;
  if (left.major !== right.major) return left.major < right.major ? -1 : 1;
  if (left.minor !== right.minor) return left.minor < right.minor ? -1 : 1;
  if (left.patch !== right.patch) return left.patch < right.patch ? -1 : 1;
  return comparePrerelease(left.prerelease, right.prerelease);
}

function releaseUrl(release) {
  const url = release && typeof release.html_url === 'string' ? release.html_url : '';
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com' &&
      parsed.pathname.startsWith('/' + REPO + '/releases/') ? url : '';
  } catch (err) {
    return '';
  }
}

/* Only a github.com download link for this repository is trusted. The host is fixed
 * here rather than taken from the release, so a forged API answer cannot point the
 * download at another server. */
function assetUrl(url, fileName) {
  if (!fileName || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    const prefix = '/' + REPO + '/releases/download/';
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com' &&
      parsed.pathname.startsWith(prefix) &&
      parsed.pathname.slice(parsed.pathname.lastIndexOf('/') + 1) === fileName ? url : '';
  } catch (err) {
    return '';
  }
}

/* The installer is offered only when both the .exe and its .sha256 are attached. */
function releaseUpdate(release) {
  if (!release || release.draft) return null;
  const version = String(release.tag_name || '').replace(/^v/, '');
  if (!parseVersion(version)) return null;
  const installer = installerName(version);
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const exe = assets.find((asset) => asset && asset.name === installer);
  const sum = assets.find((asset) => asset && asset.name === installer + '.sha256');
  const exeUrl = exe ? assetUrl(exe.browser_download_url, installer) : '';
  const sumUrl = sum ? assetUrl(sum.browser_download_url, installer + '.sha256') : '';
  return {
    version: version,
    prerelease: parseVersion(version).prerelease.length > 0,
    notes: typeof release.body === 'string' ? release.body : '',
    url: releaseUrl(release),
    installer: exeUrl && sumUrl ? {
      name: installer,
      url: exeUrl,
      sha256Name: installer + '.sha256',
      sha256Url: sumUrl
    } : null
  };
}

/* Pick the highest release newer than the running version for this channel. A stable
 * build ignores prereleases; a beta build takes a newer beta or a stable release. */
function pickUpdate(releases, currentVersion, channel) {
  const current = parseVersion(currentVersion);
  if (!current || !Array.isArray(releases)) return null;
  const stableOnly = channel === 'stable';
  let best = null;
  let bestVersion = null;
  for (const release of releases) {
    const update = releaseUpdate(release);
    if (!update) continue;
    if (stableOnly && update.prerelease) continue;
    if (compareVersions(update.version, currentVersion) <= 0) continue;
    if (!best || compareVersions(update.version, bestVersion) > 0) {
      best = update;
      bestVersion = update.version;
    }
  }
  return best;
}

async function readText(response) {
  if (typeof response.text === 'function') return await response.text();
  if (typeof response.json === 'function') return JSON.stringify(await response.json());
  return '';
}

async function fetchJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Watch-Studio' },
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout
      ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined
  });
  if (!response || !response.ok) {
    const status = response && response.status ? ' (HTTP ' + response.status + ')' : '';
    throw new Error('GitHub answered' + status);
  }
  if (typeof response.json === 'function') return await response.json();
  return JSON.parse(await readText(response));
}

/* Ask GitHub for the releases and pick the right one for this build. Never throws. */
async function fetchLatestRelease(options) {
  const opts = options || {};
  const currentVersion = String(opts.currentVersion || '');
  const channel = opts.channel === 'stable' ? 'stable' : 'beta';
  if (!parseVersion(currentVersion)) return { ok: false, error: 'The current version is not valid.' };
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'This build cannot reach the update server.' };
  let url;
  try { url = releasesUrl(opts.repo || REPO); } catch (err) { return { ok: false, error: err.message }; }
  try {
    const released = await fetchJson(url, fetchImpl);
    if (!Array.isArray(released)) return { ok: false, error: 'GitHub sent an update list that could not be read.' };
    return { ok: true, update: pickUpdate(released, currentVersion, channel) };
  } catch (err) {
    const reason = err && err.message ? err.message : 'network error';
    return { ok: false, error: 'Could not check for updates (' + reason + '). Check your internet connection and try again.' };
  }
}

/* Automatic checks are gated here as well as in the menu, so a caller that forgets the
 * opt-in still makes no request. */
async function runAutoCheck(options) {
  const opts = options || {};
  if (!opts.enabled) return { ok: true, skipped: 'off', update: null };
  return await fetchLatestRelease(opts);
}

function parseSha256(text, fileName) {
  const lines = String(text == null ? '' : text).trim().split(/\r?\n/);
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (!parts.length) continue;
    const hash = parts[0].replace(/^\*/, '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(hash)) continue;
    if (parts[1]) {
      const named = parts[1].replace(/^\*/, '');
      if (fileName && named !== fileName) continue;
    }
    return hash;
  }
  return '';
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function removeQuietly(file) {
  try { fs.rmSync(file, { force: true }); } catch (err) { /* nothing to clean */ }
}

async function responseBuffer(response) {
  if (response && typeof response.arrayBuffer === 'function') {
    return Buffer.from(await response.arrayBuffer());
  }
  if (response && typeof response.text === 'function') return Buffer.from(await response.text(), 'utf8');
  throw new Error('empty download');
}

/* Download the installer for a picked update into dir, check it against the release's
 * .sha256, and keep it only when they match. On any failure the partial file is deleted. */
async function downloadInstaller(update, options) {
  const opts = options || {};
  const installer = update && update.installer;
  if (!installer || !installer.url || !installer.sha256Url) {
    return { ok: false, error: 'This release has no Windows installer attached.' };
  }
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'This build cannot download updates.' };
  const dir = opts.dir;
  if (!dir) return { ok: false, error: 'No folder was given for the update.' };
  if (!assetUrl(installer.url, installer.name) || !assetUrl(installer.sha256Url, installer.sha256Name)) {
    return { ok: false, error: 'The update asset link is not from the Watch Studio release.' };
  }

  const finalFile = path.join(dir, installer.name);
  const partFile = finalFile + '.part';
  try {
    const response = await fetchImpl(installer.url, { redirect: 'follow' });
    if (!response || !response.ok) {
      throw new Error('the download failed' + (response && response.status ? ' (HTTP ' + response.status + ')' : ''));
    }
    const bytes = await responseBuffer(response);
    if (!bytes.length) throw new Error('the download was empty');
    if (bytes.length > MAX_INSTALLER_BYTES) throw new Error('the download is too large');

    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(partFile, bytes);

    let sumResponse;
    try {
      sumResponse = await fetchImpl(installer.sha256Url, { redirect: 'follow' });
    } catch (err) {
      throw new Error('the checksum file could not be downloaded');
    }
    if (!sumResponse || !sumResponse.ok) throw new Error('the checksum file could not be downloaded');
    const sumText = await readText(sumResponse);
    const expected = parseSha256(sumText, installer.name);
    if (!expected) throw new Error('the checksum file could not be read');
    const actual = sha256(bytes);
    if (actual !== expected) {
      removeQuietly(partFile);
      return { ok: false, error: 'The downloaded installer did not match its SHA-256 checksum. It was deleted and will not be run.' };
    }
    fs.renameSync(partFile, finalFile);
    return { ok: true, file: finalFile, sha256: actual, verified: true, bytes: bytes.length };
  } catch (err) {
    removeQuietly(partFile);
    const reason = err && err.message ? err.message : 'network error';
    return { ok: false, error: 'The update could not be downloaded (' + reason + '). Check your internet connection and try again.' };
  }
}

/* ---------------- the opt-in preference ---------------- */

/* Stored beside the saved build as update-state.json. Off unless the file says true;
 * an unreadable or damaged file is read as off, never as permission to go online. */
function updateStatePath(userData) {
  return path.join(userData, STATE_FILE);
}

function createUpdateSettings(options) {
  const userData = options && options.userData;
  function read() {
    if (!userData) return { autoCheck: false };
    try {
      const raw = JSON.parse(fs.readFileSync(updateStatePath(userData), 'utf8'));
      return { autoCheck: !!raw && raw.autoCheck === true };
    } catch (err) {
      return { autoCheck: false };
    }
  }
  return {
    path: userData ? updateStatePath(userData) : '',
    autoCheck: function () { return read().autoCheck; },
    setAutoCheck: function (on) {
      const next = { autoCheck: on === true };
      if (userData) {
        try {
          fs.mkdirSync(userData, { recursive: true });
          fs.writeFileSync(updateStatePath(userData), JSON.stringify(next), 'utf8');
        } catch (err) {
          /* failing to remember the choice must not take the app down */
        }
      }
      return next.autoCheck;
    }
  };
}

module.exports = {
  REPO,
  MAX_INSTALLER_BYTES,
  releasesUrl,
  installerName,
  parseVersion,
  compareVersions,
  pickUpdate,
  fetchLatestRelease,
  runAutoCheck,
  parseSha256,
  downloadInstaller,
  updateStatePath,
  createUpdateSettings
};
