'use strict';

/* Which channel a version is on.
 *
 *   channelOf('0.25.0-beta.19') -> 'beta'
 *   channelOf('0.25.0')         -> 'stable'
 *
 * A version with a prerelease part — `-beta.19`, `-rc.1` — is a beta: it is published as a
 * GitHub prerelease, which never becomes the Releases page's Latest, so a tester who wants the
 * build that holds still knows which one that is. A version with no suffix is stable and is
 * published as the Latest. The rule lives here so that the About box, a report and release.yml
 * all read the same one: the workflow asks `scripts/channel.js`, which is this function over
 * `package.json`.
 */

function channelOf(version) {
  const text = String(version == null ? '' : version).trim();
  return /-[0-9A-Za-z]/.test(text) ? 'beta' : 'stable';
}

/* The line Help → About puts above its detail: what channel this build is, and what that means
 * for the Releases page. A tester reading it knows whether the build they run is one that holds
 * still, without opening GitHub. */
function channelNote(version) {
  return channelOf(version) === 'beta'
    ? 'Beta build: a prerelease. The Releases page marks the newest stable build as Latest.'
    : 'Stable build: the Releases page marks it as Latest.';
}

module.exports = { channelOf, channelNote };
