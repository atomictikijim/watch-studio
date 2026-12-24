'use strict';

/* The catalogue's own backstop — every id is its own, and everything a part names is there.
 *
 *   npm run catalogue:check    prints the counts, exits 1 on a problem
 *   test/fit-check.js          holds the same rules, with the cases that must fail
 *
 * Two slips in shipped data are silent in the app. An id used twice makes one of the two parts
 * unreachable by name: `partOf` finds the first, a build that named the other opens with the
 * wrong part, and nothing says so. A reference to something that is not there reads as a blank
 * cell instead of an error: a supplier with no entry in `SUPPLIER_SITES` gives the part row no
 * link, a starting build naming a missing id opens with an empty layer, and a `family` no
 * movement declares is a part no movement can take.
 *
 * The rules live here, once, so the script, the suite and CI cannot drift apart. `data` is what
 * `catalog.js` and `engine.js` expose: CATALOG, BUILDS, CATEGORIES, KEY and SUPPLIER_SITES.
 */

function hygiene(data) {
  const CATALOG = data.CATALOG || {};
  const BUILDS = data.BUILDS || [];
  const CATEGORIES = data.CATEGORIES || [];
  const KEY = data.KEY || {};
  const SUPPLIER_SITES = data.SUPPLIER_SITES || {};

  const problems = [];
  const layers = [];
  for (const category of CATEGORIES) {
    layers.push({ label: category.label, key: category.key, parts: CATALOG[KEY[category.key]] || [] });
  }
  layers.push({ label: 'Tool', key: 'tools', parts: CATALOG.tools || [] });

  /* One pass over every layer: an id is taken once, here or nowhere. The tools count as a layer
   * for this, so a tool can never take a part's id. A part with no id is the price check's
   * problem, and is counted but not judged here. */
  const taken = new Map();
  let parts = 0;
  for (const layer of layers) {
    for (const part of layer.parts) {
      parts += 1;
      if (!part.id) continue;
      const where = layer.label + ': ' + (part.name || part.id);
      if (taken.has(part.id)) {
        problems.push({ kind: 'id', text: 'the id "' + part.id + '" is used twice — ' + taken.get(part.id) + ' and ' + where });
      } else {
        taken.set(part.id, where);
      }
    }
  }

  /* A starting build is an id the app looks up and a set of part ids it looks up one layer at a
   * time, so a build that names a part which has left the catalogue opens with an empty layer. */
  const byKey = new Map(layers.map((layer) => [layer.key, layer]));
  const buildIds = new Set();
  let buildParts = 0;
  for (const build of BUILDS) {
    const where = 'the starting build ' + (build.name || build.id || '(unnamed)');
    if (buildIds.has(build.id)) {
      problems.push({ kind: 'build', text: 'the starting build id "' + build.id + '" is used twice' });
    } else {
      buildIds.add(build.id);
    }
    const chosen = build.parts || {};
    for (const key of Object.keys(chosen)) {
      const id = chosen[key];
      if (id == null) continue;   // a style with no bezel says so with null
      buildParts += 1;
      const layer = byKey.get(key);
      if (!layer) {
        problems.push({ kind: 'build', text: where + ' names a layer the app has none of: ' + key });
      } else if (!layer.parts.some((part) => part.id === id)) {
        problems.push({ kind: 'build', text: where + ' names ' + key + ' "' + id + '", which is not in the catalogue' });
      }
    }
    if (!build.needs) problems.push({ kind: 'build', text: where + ' names no function its movement must have' });
  }

  /* A supplier has to be a shop the catalogue can link to: `supplierUrl` answers an empty string
   * for one it does not know, so the row is there with nothing to click. */
  const supplierRefs = new Set();
  for (const layer of layers) {
    for (const part of layer.parts) {
      if (!part.supplier) continue;   // no supplier is the price check's problem
      supplierRefs.add(part.supplier);
      if (!SUPPLIER_SITES[part.supplier]) {
        problems.push({
          kind: 'supplier',
          text: layer.label + ': ' + (part.name || part.id) + ' is sold by "' + part.supplier +
            '", which has no entry in SUPPLIER_SITES'
        });
      }
    }
  }

  /* `family` is a reference too, and it points at two different things. A case's `family` is
   * the footprint it is cut for, which the engine compares with the movement's `mount`; a dial
   * or a hand set's `family` is the movement family whose feet or pinions it is made for. A
   * value in neither list is a part no movement can take, whatever it fits on paper. */
  const movements = CATALOG.movements || [];
  const families = new Set(movements.map((movement) => movement.family).filter(Boolean));
  const mounts = new Set(movements.map((movement) => movement.mount || movement.family).filter(Boolean));
  let familyRefs = 0;
  for (const layer of layers) {
    const pool = layer.key === 'case' ? mounts : families;
    const what = layer.key === 'case' ? 'mount' : 'family';
    for (const part of layer.parts) {
      if (!part.family) continue;
      familyRefs += 1;
      if (!pool.has(part.family)) {
        problems.push({
          kind: 'family',
          text: layer.label + ': ' + (part.name || part.id) + ' is cut for the "' + part.family +
            '" ' + what + ', which no movement declares'
        });
      }
    }
  }

  /* A spacer adapter seats one movement family in a case mount and gives dial feet for `to`,
   * or for the `dial` family it names when it keeps the movement's own feet. All ends have to
   * exist, or the rule that offers it can never fire. */
  const adapters = CATALOG.adapters || [];
  for (const part of adapters) {
    const where = 'Spacer adapter: ' + (part.name || part.id);
    const dialFamily = part.dial || part.to;
    if (!families.has(part.from)) {
      problems.push({
        kind: 'adapter',
        text: where + ' fits the "' + part.from + '" family, which no movement declares'
      });
    }
    if (!mounts.has(part.to)) {
      problems.push({
        kind: 'adapter',
        text: where + ' mounts as "' + part.to + '", which no movement mounts as'
      });
    } else if (!families.has(dialFamily)) {
      problems.push({
        kind: 'adapter',
        text: where + ' gives dial feet for "' + dialFamily + '", which no movement declares'
      });
    }
  }

  /* A case's finish is what the drawing paints its body with, so it has to be a value the
   * drawing has a paint for. The name is what a maker reads, so a name that claims a finish and
   * a field that says otherwise is the same silent slip as a duplicate id: the row looks right in
   * the tray and is the wrong colour on the bench. */
  /* The finish's own row carries the tone the drawing paints it in, and `defs()` in `app.js`
   * builds one gradient from each row, so a finish with no tone would be a case drawn with a
   * gradient that is not there. The rows are checked with the case rows: an id, a tone no other
   * finish uses, and colour stops. */
  const finishRows = data.CASE_FINISHES || [];
  const finishes = new Set();
  const tones = new Set();
  for (const row of finishRows) {
    const finish = row && typeof row === 'object' ? row.id : null;
    if (!finish) {
      problems.push({ kind: 'finish', text: 'A case finish has no id' });
      continue;
    }
    finishes.add(finish);
    if (!row.tone) {
      problems.push({ kind: 'finish', text: 'The "' + finish + '" finish has no tone to paint' });
    } else if (tones.has(row.tone)) {
      problems.push({
        kind: 'finish',
        text: 'The "' + finish + '" finish paints with the tone "' + row.tone +
          '", which another finish already uses'
      });
    } else {
      tones.add(row.tone);
    }
    const stops = Array.isArray(row.stops) ? row.stops : [];
    if (stops.length < 2 || !stops.every((stop) => Array.isArray(stop) &&
      Number.isFinite(stop[0]) && /^#[0-9a-f]{6}$/i.test(stop[1] || ''))) {
      problems.push({ kind: 'finish', text: 'The "' + finish + '" finish has no colour stops to paint' });
    }
  }
  const CLAIM = [
    { test: /pvd/i, finish: 'black-pvd' },
    { test: /bead-blasted/i, finish: 'bead-blasted' },
    { test: /gold plate/i, finish: 'gold-plate' },
    { test: /rose/i, finish: 'rose-gold' },
    { test: /bronze/i, finish: 'bronze' },
    { test: /titanium/i, finish: 'titanium' },
    { test: /brushed/i, finish: 'brushed' },
    { test: /polished/i, finish: 'polished' }
  ];
  let finishRefs = 0;
  const caseLayer = layers.find((layer) => layer.key === 'case');
  for (const part of caseLayer ? caseLayer.parts : []) {
    const where = 'Case: ' + (part.name || part.id);
    if (!part.finish) {
      problems.push({ kind: 'finish', text: where + ' names no finish' });
      continue;
    }
    finishRefs += 1;
    if (!finishes.has(part.finish)) {
      problems.push({
        kind: 'finish',
        text: where + ' is finished "' + part.finish + '", which is not one the drawing has'
      });
      continue;
    }
    const claim = CLAIM.find((row) => row.test.test(part.name || ''));
    if (claim && claim.finish !== part.finish) {
      problems.push({
        kind: 'finish',
        text: where + ' claims "' + claim.finish + '" in its name but carries "' + part.finish + '"'
      });
    }
  }

  return {
    parts,
    ids: taken.size,
    finishes: finishes.size,
    finishRefs,
    builds: buildIds.size,
    buildParts,
    supplierRefs: supplierRefs.size,
    shops: Object.keys(SUPPLIER_SITES).length,
    familyRefs,
    problems
  };
}

module.exports = { hygiene };
