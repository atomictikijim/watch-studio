'use strict';

/* This version's changelog entry, read out of RELEASING.md.
 *
 *   node scripts/changelog-entry.js --check                  the entry exists and is not empty
 *   node scripts/changelog-entry.js --out release-notes.md   write it out, for the release notes
 *   node scripts/changelog-entry.js                          print it
 *
 * ci.yml runs the check on every push, so a version bump with no entry fails there rather than
 * at tag time; release.yml writes the same text out and uses it as the release notes for a new
 * release. A release that already has notes keeps them on a re-run. Exits 1, with the reason on
 * stderr, when the entry is missing or has nothing under it.
 */

const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..');
const ROOT = path.join(APP, '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const outFile = outAt >= 0 ? args[outAt + 1] : null;
const checkOnly = args.indexOf('--check') >= 0;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!VERSION) fail('package.json has no version to look up');

const changelog = path.join(ROOT, 'RELEASING.md');
if (!fs.existsSync(changelog)) fail('RELEASING.md is not beside the app folder');

const lines = fs.readFileSync(changelog, 'utf8').split(/\r?\n/);
const head = '### ' + VERSION + ' ';
const start = lines.findIndex((line) => line.startsWith(head));
if (start < 0) {
  fail("RELEASING.md has no '### " + VERSION + " ...' entry, so this version has no release notes. Write the changelog entry first.");
}

/* An entry runs to the next heading of its own level or higher: the changelog holds one entry
 * per release, and an entry never swallows the next one. */
let end = lines.length;
for (let i = start + 1; i < lines.length; i++) {
  if (lines[i].startsWith('##')) { end = i; break; }
}

const body = lines.slice(start + 1, end).join('\n').trim();
if (!body) fail("the '### " + VERSION + "' entry in RELEASING.md is empty");

const count = body.split('\n').length;

if (outFile) {
  fs.writeFileSync(outFile, body + '\n', 'utf8');
  console.log('release notes for ' + VERSION + ': ' + count + ' lines from RELEASING.md -> ' + outFile);
} else if (checkOnly) {
  console.log('the changelog entry for ' + VERSION + ' is present: ' + count + ' lines, ' + lines[start]);
} else {
  process.stdout.write(body + '\n');
}
