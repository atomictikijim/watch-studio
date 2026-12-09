'use strict';

/* The channel of the version in `package.json`, for release.yml.
 *
 *   node scripts/channel.js                     print `beta` or `stable`
 *   node scripts/channel.js --github-output     also append `channel=<name>` to $GITHUB_OUTPUT
 *
 * The workflow uses it to decide how a tag is published: a stable version is created as the
 * Latest release, a beta as a prerelease that is never Latest. The rule itself is
 * `src/main/channel.js`, which the app's About box and report read, so the page, the About box
 * and the report cannot disagree about what a version is.
 */

const fs = require('node:fs');
const path = require('node:path');
const { channelOf } = require('../src/main/channel');

const APP = path.join(__dirname, '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;

if (!VERSION) {
  console.error('package.json has no version to read');
  process.exit(1);
}

const channel = channelOf(VERSION);

if (process.argv.includes('--github-output')) {
  const out = process.env.GITHUB_OUTPUT;
  if (!out) {
    console.error('no GITHUB_OUTPUT to write to');
    process.exit(1);
  }
  fs.appendFileSync(out, 'channel=' + channel + '\n');
}

console.log(VERSION + ' is a ' + channel + ' build');
