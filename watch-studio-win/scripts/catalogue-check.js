'use strict';

/* The catalogue's own check — every part has a price, a supplier, and a date it was read, every
 * id is its own, and every reference resolves.
 *
 *   npm run catalogue:check             the summary, the ages, anything that needs fixing
 *   npm run catalogue:check -- --list   every part, oldest first, as a refresh task list
 *
 * The app only ever shows a total with "checked <date>" beside it, so a part with no date —
 * or a price that is not a number — would make that line a lie. A data problem exits 1; age
 * alone only warns, because an old price is not a broken build, it is a job for the next
 * refresh pass. The ids and the references are held by `catalogue-hygiene.js`, which the fit
 * suite runs too: a duplicate id or a part naming a shop, a family or a build part that is not
 * there fails this script and `npm test`, not one blank cell in the app.
 */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { hygiene } = require('./catalogue-hygiene');

const RENDERER = path.join(__dirname, '..', 'src', 'renderer');
const context = vm.createContext({ console });
for (const file of ['catalog.js', 'engine.js']) {
  vm.runInContext(fs.readFileSync(path.join(RENDERER, file), 'utf8'), context, { filename: file });
}

const { CATALOG, CATEGORIES, PRICES_CHECKED, PRICE_FRESH_DAYS } = context;
const { priceCheckedOf, isoDateAge, listFor } = context;

const tidy = hygiene({
  CATALOG, CATEGORIES, KEY: context.KEY, BUILDS: context.BUILDS, SUPPLIER_SITES: context.SUPPLIER_SITES,
  CASE_FINISHES: context.CASE_FINISHES
});

const showAll = process.argv.indexOf('--list') !== -1;
const now = Date.now();
const rows = [];

for (const category of CATEGORIES) {
  for (const part of listFor(category.key)) rows.push({ layer: category.label, part });
}
for (const tool of CATALOG.tools) rows.push({ layer: 'Tool', part: tool });

const problems = [];
const prices = rows.map(({ layer, part }) => {
  const checked = priceCheckedOf(part);
  const price = Number(part.price);
  const where = layer + ': ' + (part.name || part.id || '(unnamed)');
  const days = isoDateAge(checked, now);
  if (!part.id) problems.push(where + ' has no id');
  if (!isFinite(price) || price <= 0) problems.push(where + ' has no price (' + part.price + ')');
  if (!part.supplier) problems.push(where + ' has no supplier');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checked)) problems.push(where + ' has no price date');
  else if (days < 0) problems.push(where + ' is dated in the future (' + checked + ')');
  return { layer, name: part.name, supplier: part.supplier, price, checked, days };
});

prices.sort((a, b) => (a.checked === b.checked ? a.name.localeCompare(b.name) : a.checked < b.checked ? -1 : 1));

const suppliers = new Set(prices.map((p) => p.supplier).filter(Boolean));
const stale = prices.filter((p) => p.days != null && p.days > PRICE_FRESH_DAYS);

console.log(prices.length + ' priced parts across ' + CATEGORIES.length + ' layers and ' +
  CATALOG.tools.length + ' tools · ' + suppliers.size + ' suppliers');
console.log('  (this reads the shipped catalogue only: a price rechecked in the app is kept in the ' +
  'app\'s own data, over these numbers, and is not part of this check)');

/* One line per check date, oldest first: that is the refresh pass in order. */
const byDate = new Map();
for (const p of prices) byDate.set(p.checked, (byDate.get(p.checked) || 0) + 1);
for (const [date, count] of byDate) {
  console.log('  ' + (date || '(no date)') + '  ' + String(count).padStart(3, ' ') + ' part' + (count === 1 ? '' : 's') +
    (date === PRICES_CHECKED ? '  · the catalogue date' : ''));
}

if (stale.length) {
  console.log('  ' + stale.length + ' over ' + PRICE_FRESH_DAYS + ' days old — re-read the price and set `checked`');
}

if (showAll) {
  for (const p of prices) {
    console.log('  ' + p.checked + '  ' + p.price.toFixed(2).padStart(8) + '  ' +
      p.layer.padEnd(13, ' ') + p.name + '  ·  ' + p.supplier);
  }
} else {
  for (const p of prices.slice(0, 5)) {
    console.log('  oldest  ' + p.checked + '  ' + p.price.toFixed(2).padStart(8) + '  ' +
      p.layer.padEnd(13, ' ') + p.name + '  ·  ' + p.supplier);
  }
  console.log('  (--list prints every part, oldest first)');
}

/* The ids and the references are the other half of the catalogue's hygiene, and they are
 * reported whether or not anything is wrong: a refresh pass should see the shape of the data,
 * not only its prices. */
console.log('\nids and references');
console.log('  ' + tidy.ids + ' ids across ' + CATEGORIES.length + ' layers, ' + CATALOG.tools.length +
  ' tools and ' + tidy.builds + ' starting builds — every one its own');
console.log('  ' + tidy.supplierRefs + ' suppliers (of the ' + tidy.shops + ' with a shop link), ' +
  tidy.buildParts + ' part ids named by a starting build and ' + tidy.familyRefs +
  ' part families — every one resolves');
console.log('  ' + tidy.finishRefs + ' cases finished in one of the ' + tidy.finishes +
  ' tones the drawing paints — every one a value it has');

const issues = problems.concat(tidy.problems.map((problem) => problem.kind + ': ' + problem.text));

if (issues.length) {
  console.error('\n' + issues.length + ' catalogue problem(s):');
  for (const issue of issues) console.error('  ' + issue);
  process.exitCode = 1;
} else {
  console.log('\nevery part has a price, a supplier and a date it was checked');
  console.log('every id is its own and every reference resolves');
  console.log('every case names a finish the drawing paints, and its name agrees');
}
