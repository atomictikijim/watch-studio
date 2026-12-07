'use strict';

/* The face that travels inside an exported dial SVG.
 *
 * A whole Windows face is 0.2–1.5 MB as base64 — a megabyte of the maker's inbox for a
 * dial that might set forty glyphs. The page names the characters its artwork actually
 * uses, and only those glyphs are kept, so what is carried is about 30 KB for Arial and
 * the same shapes as before. HarfBuzz does the cutting (the subset-font package), which
 * handles both TrueType and CFF faces and keeps composite and accented glyphs complete.
 */

const subsetFont = require('subset-font');

/* A dial's lettering, with room to spare; a longer string is not lettering any more. */
const MAX_CHARS = 4000;

/* The face cut down to `chars`, or null when nothing should be cut: no characters named,
 * a face that will not subset, or one that does not get any smaller. A null answer means
 * the caller carries the whole file, because lettering that comes out right matters more
 * than the size of the download. */
async function subsetFace(buffer, chars) {
  const text = String(chars == null ? '' : chars).slice(0, MAX_CHARS);
  if (!buffer || !buffer.length || !text) return null;
  try {
    const small = await subsetFont(buffer, text, { targetFormat: 'sfnt' });
    if (!small || !small.length || small.length >= buffer.length) return null;
    return small;
  } catch (err) {
    return null;
  }
}

module.exports = { subsetFace };
