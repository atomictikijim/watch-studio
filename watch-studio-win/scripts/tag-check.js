'use strict';

/* Does a git tag name exactly the version in package.json?
 *
 *   node scripts/tag-check.js v0.36.0-beta.1
 *
 * release.yml runs this before the build. The tag must be `v` plus the version in
 * package.json, character for character: exactly one leading `v`, then the same text. A tag
 * like `vv0.36.0-beta.1` is refused, so a second tag cannot publish a duplicate release for
 * the same version. Exits 1, with the reason on stderr, when the tag does not match.
 */

const fs = require('node:fs');
const path = require('node:path');

const APP = path.join(__dirname, '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8')).version;

function tagMatches(tag, version) {
  return typeof tag === 'string' && typeof version === 'string' &&
    version.length > 0 && tag === 'v' + version;
}

module.exports = { tagMatches };

if (require.main === module) {
  const tag = process.argv[2] || '';
  if (!VERSION) {
    console.error('package.json has no version to read');
    process.exit(1);
  }
  if (!tagMatches(tag, VERSION)) {
    console.error('tag "' + tag + '" does not match package.json ' + VERSION + ': the tag must be v' + VERSION);
    process.exit(1);
  }
  console.log('building ' + VERSION + ' for ' + tag);
}
