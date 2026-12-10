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

  return {
    parts,
    ids: taken.size,
    builds: buildIds.size,
    buildParts,
    supplierRefs: supplierRefs.size,
    shops: Object.keys(SUPPLIER_SITES).length,
    familyRefs,
    problems
  };
}

module.exports = { hygiene };
