'use strict';

/* One DevTools client for both suites.
 *
 *   const { PORT, launch, attach, stop } = require('./cdp');
 *
 * The window suite drives the app through it for its whole run. The fit suite uses it for the
 * one check that has to start the app on an old save. Both start this app folder, so a check
 * run and a release build are the same code path apart from the profile.
 *
 * Needs Node 22 or newer: the client rides the built-in WebSocket.
 */

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');

/* The app folder, one level up from this file. */
const ROOT = path.join(__dirname, '..');

/* WS_PORT picks another port when one is already in use on this machine. */
const PORT = Number(process.env.WS_PORT || 9339);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CDP {
  constructor(url) {
    this.url = url;
    this.id = 0;
    this.pending = new Map();
  }
  async connect() {
    if (typeof WebSocket !== 'function') {
      throw new Error('no WebSocket in this node (needs 22 or newer)');
    }
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error('could not open the DevTools socket'));
    });
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      const waiting = message.id && this.pending.get(message.id);
      if (!waiting) return;
      this.pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message || 'DevTools error'));
      else waiting.resolve(message.result);
    };
    return this;
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }
  /* The page's answer as a plain value. Anything the page throws is an error here, so a
   * broken page fails a check instead of looking like a passing empty answer. */
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true, userGesture: true
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error('page threw: ' +
        ((details.exception && details.exception.description) || details.text));
    }
    return result.result.value;
  }
  close() {
    try { this.ws.close(); } catch (error) { /* already gone */ }
  }
}

/* The electron this app installs, not one from PATH: the suite tests the app folder. */
function electronBinary() {
  let binary = '';
  try { binary = require('electron'); } catch (error) { binary = ''; }
  return typeof binary === 'string' && fs.existsSync(binary) ? binary : '';
}

/* Starts the app on the profile folder given. WS_USER_DATA is what keeps a suite away from
 * the build saved in the user's own profile: that file is never read or written. */
function launch(profile, port, extra) {
  const binary = electronBinary();
  if (!binary) throw new Error('electron is not installed here — run "npm install" first');
  /* `extra` is how a check hands the app a `.watchbuild` the way Explorer does: as an argument. */
  const args = [ROOT, '--remote-debugging-port=' + (port || PORT)].concat(extra || []);
  return spawn(binary, args, {
    env: Object.assign({}, process.env, { WS_USER_DATA: profile }),
    stdio: 'ignore'
  });
}

/* DevTools' own list of pages, read over plain http: no dependency on fetch, and no socket
 * left open while the app is still starting. */
function pageList(port) {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: '127.0.0.1', port, path: '/json/list' }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => {
        try { resolve(JSON.parse(text)); } catch (error) { reject(new Error('DevTools did not answer with JSON')); }
      });
    });
    request.on('error', reject);
    request.setTimeout(4000, () => request.destroy(new Error('DevTools did not answer')));
  });
}

/* The page target is there before app.js has run, so this waits for the page itself, not for
 * the app's state: a caller that reads state waits for the value it wants through evaluate().
 * Attempts are a quarter second apart, 160 of them by default — forty seconds. */
async function attach(port, attempts) {
  const target = port || PORT;
  const tries = attempts || 160;
  for (let attempt = 0; attempt < tries; attempt++) {
    let list = null;
    try { list = await pageList(target); } catch (error) { /* the app is still starting */ }
    const page = list && list.find((entry) =>
      entry.type === 'page' && String(entry.url).indexOf('index.html') !== -1);
    if (page && page.webSocketDebuggerUrl) {
      const cdp = await new CDP(page.webSocketDebuggerUrl).connect();
      await cdp.send('Runtime.enable');
      return cdp;
    }
    await sleep(250);
  }
  throw new Error('the app never opened a page on port ' + target);
}

/* The whole tree: electron leaves renderer and GPU children behind if only it is killed. */
function stop(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch (error) {
    try { child.kill(); } catch (ignored) { /* already gone */ }
  }
}

module.exports = { ROOT, PORT, CDP, launch, attach, stop, sleep };
