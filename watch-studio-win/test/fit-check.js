'use strict';

/* Fit checks — the rules behind the tray, with no window involved.
 *
 *   npm test        (node test/fit-check.js)
 *
 * Loads the same catalog.js and engine.js the window loads and asks the engine the
 * questions the tray asks: do the starting styles fit, do the quartz calibres close,
 * does a movement only take its own family of dials and hands, and does a wrong bore
 * block while an extra hand only warns.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const RENDERER = path.join(__dirname, '..', 'src', 'renderer');

const context = vm.createContext({ console });
for (const file of ['catalog.js', 'engine.js', 'dial.js', 'library-file.js']) {
  vm.runInContext(fs.readFileSync(path.join(RENDERER, file), 'utf8'), context, { filename: file });
}

const CATALOG = context.CATALOG;
const BUILDS = context.BUILDS;
const CATEGORIES = context.CATEGORIES;
const compat = context.compat;
const partOf = context.partOf;
const pricedList = context.pricedList;
const movementsForStyle = context.movementsForStyle;
const fitSay = context.fitSay;

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  -> ' + detail));
}

function stateFor(parts) {
  const state = {};
  for (const category of CATEGORIES) state[category.key] = parts[category.key] || null;
  return state;
}

function totalFor(parts) {
  return pricedList(stateFor(parts), false).total;
}

function blocking(parts) {
  const state = stateFor(parts);
  const out = [];
  for (const category of CATEGORIES) {
    const part = partOf(state, category.key);
    if (!part) continue;
    const result = compat(category.key, part, state);
    if (result.level === 'block') out.push(category.key + ': ' + result.msg);
  }
  return out;
}

/* Every note the fit panel would show — warnings included, not just blocks. */
function fitNotes(parts) {
  const state = stateFor(parts);
  const out = [];
  for (const category of CATEGORIES) {
    const part = partOf(state, category.key);
    if (!part) continue;
    const result = compat(category.key, part, state);
    if (result.level !== 'ok') out.push(category.key + ' [' + result.level + '] ' + result.msg);
  }
  return out;
}

/* ---------------- what the fit check says out loud ---------------- */

/* The panel's notes are redrawn on every change, so they are not a live region; one hidden
 * sentence is, and a blocked or warned build is the thing it exists for. The words are checked
 * here because they are a rule, and a reader hears whatever this returns. */
check('a clean bench is announced in one sentence',
  fitSay([{ level: 'ok', text: 'Everything on the bench fits.' }]) ===
    'Fit check: everything on the bench fits.');
check('one blocked part is announced with its reason',
  fitSay([{ level: 'block', text: 'Case not chosen yet.' }]) ===
    'Fit check: 1 part blocks the design. Case not chosen yet.');
check('two blocked parts are counted and the first reason is named',
  fitSay([{ level: 'block', text: 'Case not chosen yet.' },
    { level: 'block', text: 'Dial not chosen yet.' }]) ===
    'Fit check: 2 parts block the design. Case not chosen yet.');
check('a warning is announced as a check, not as a block',
  fitSay([{ level: 'warn', text: 'Bezel: A sloped insert steps down to a flat crystal.' }]) ===
    'Fit check: 1 part needs a check. Bezel: A sloped insert steps down to a flat crystal.');
/* The clearance warning is about the height of four parts together, not about one of them, so
 * it is not counted as a part: calling the stack "1 part" would name the wrong thing. */
check('the hand stack is named as the stack, not as a part',
  fitSay([{ level: 'warn', kind: 'stack', text: 'Hand clearance: The tallest hand has 0.3 mm more stack.' }]) ===
    'Fit check: the hand stack needs a check. Hand clearance: The tallest hand has 0.3 mm more stack.');
/* Both at once, and still one reason: the list is what the eye reads, not the ear. */
const bothNotes = fitSay([{ level: 'block', text: 'Case not chosen yet.' },
  { level: 'warn', text: 'Bezel: A sloped insert steps down to a flat crystal.' },
  { level: 'warn', kind: 'stack', text: 'Hand clearance: The tallest hand has 0.3 mm more stack.' }]);
check('a block, a part warning and the stack are announced together, with only the first reason',
  bothNotes === 'Fit check: 1 part blocks the design and 1 part needs a check and the hand stack ' +
    'needs a check. Case not chosen yet.' && bothNotes.indexOf('Hand clearance') === -1, bothNotes);

function movementIds(style) {
  return movementsForStyle({ style }).map((movement) => movement.id);
}

/* ---------------- the six starting styles still fit ---------------- */

for (const build of BUILDS) {
  const blocked = blocking(build.parts);
  check('preset "' + build.name + '" has no blocked part', blocked.length === 0, blocked.join(' | '));
}

/* ---------------- the quartz calibres close and price ---------------- */

const QUARTZ_BUILDS = [
  {
    name: 'VH31',
    total: 152,
    parts: {
      movement: 'vh31', case: 'c36quartz', dial: 'd_qt_black', hands: 'h_vh31_baton',
      bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18'
    }
  },
  {
    name: 'Ronda 515',
    total: 162,
    parts: {
      movement: 'r515', case: 'c36quartz', dial: 'd_qt_ivory', hands: 'h_ronda_baton',
      bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18'
    }
  },
  {
    name: 'Ronda 515.24H',
    total: 186,
    parts: {
      movement: 'r515_24h', case: 'c36quartz', dial: 'd_qt_gmt', hands: 'h_ronda_gmt',
      bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18'
    }
  }
];

/* A starting point has to be clean, not merely unblocked: a warning on load would be the
 * first thing a new build says. This holds every preset to no notes at all, so a catalogue
 * change — a new crown rule, a smaller case, a slimmer case for the hand stack — cannot
 * quietly ship a starting build that opens with something to fix. */
for (const build of BUILDS) {
  const notes = fitNotes(build.parts);
  check('preset "' + build.name + '" opens with no fit notes', notes.length === 0, notes.join(' | '));
}
for (const build of QUARTZ_BUILDS) {
  const notes = fitNotes(build.parts);
  check('quartz build "' + build.name + '" opens with no fit notes', notes.length === 0, notes.join(' | '));
}

for (const build of QUARTZ_BUILDS) {
  const blocked = blocking(build.parts);
  check('quartz build "' + build.name + '" fits end to end', blocked.length === 0, blocked.join(' | '));
  check('quartz build "' + build.name + '" priced at $' + build.total,
    totalFor(build.parts) === build.total, '$' + totalFor(build.parts).toFixed(2));
}

/* ---------------- a style offers quartz and mechanical ---------------- */

for (const style of ['diver', 'dress', 'field']) {
  const ids = movementIds(style);
  check('style "' + style + '" offers quartz and mechanical',
    ids.includes('vh31') && ids.includes('r515') && ids.includes('nh35'), ids.join(','));
}
check('style "gmt" offers the quartz GMT with the NH34',
  movementIds('gmt').includes('r515_24h') && movementIds('gmt').includes('nh34'), movementIds('gmt').join(','));
check('style "chrono" offers meca-quartz and mechanical',
  movementIds('chrono').includes('vk63') && movementIds('chrono').includes('st1901'), movementIds('chrono').join(','));
check('style "chrono" offers the VK64 bicompax',
  movementIds('chrono').includes('vk64'), movementIds('chrono').join(','));

/* ---------------- the movement list: VH60–VH65, SP28, 6S21, 1F21 and reference-only rows ---------------- */

const DOC_MOVEMENT_IDS = ['vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'sp28', 'm6s21', '1f21',
  '5s21', '5s42', 'beta21', 'nm10', 'accutron2', 'accutron_es'];
const mvOf = (id) => CATALOG.movements.find((m) => m.id === id);
check('every movement from the movement list is in the catalogue',
  DOC_MOVEMENT_IDS.every((id) => !!mvOf(id)),
  DOC_MOVEMENT_IDS.filter((id) => !mvOf(id)).join(',') || DOC_MOVEMENT_IDS.length + ' movements');
check('every buildable movement declares a family, mount, date and hand bores',
  CATALOG.movements.every((m) => m.reference || (m.family && m.mount && m.date && m.handBores)),
  CATALOG.movements.filter((m) => !m.reference && !(m.family && m.mount && m.date && m.handBores))
    .map((m) => m.id).join(','));
const Q36 = CATALOG.cases.find((c) => c.id === 'c36quartz');
check('the VH60–65 and SP28 use the quartz case mount and are offered on the three-hand styles',
  ['vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'sp28'].every((id) =>
    mvOf(id).mount === 'qt25' && movementIds('diver').includes(id) && movementIds('dress').includes(id) &&
    compat('case', Q36, { movement: id }).level === 'ok'),
  ['vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'sp28'].map((id) =>
    id + ':' + compat('case', Q36, { movement: id }).level).join(' '));
check('the 6S21 is listed under the chronograph style and the 1F21 under the three-hand styles',
  movementIds('chrono').includes('m6s21') && !movementIds('chrono').includes('1f21') &&
    movementIds('dress').includes('1f21') && !movementIds('dress').includes('m6s21'));
const DOC_REFERENCE = ['5s21', '5s42', 'beta21', 'nm10', 'accutron2', 'accutron_es'];
check('the reference-only movements are in the tray with a note, and block every case, dial and hand set',
  DOC_REFERENCE.every((id) => {
    const mv = mvOf(id);
    const st = { movement: id };
    const pick = { movement: mv, case: CATALOG.cases[0], dial: CATALOG.dials[0], hands: CATALOG.hands[0] };
    return mv.reference === true && /^Reference only/.test(mv.note || '') &&
      movementIds('dress').includes(id) &&
      compat('movement', pick.movement, st).level === 'warn' &&
      ['case', 'dial', 'hands'].every((cat) =>
        compat(cat, pick[cat], st).level === 'block' && /reference only/.test(compat(cat, pick[cat], st).msg));
  }));
const missingForMovement = (m) => {
  const st = { movement: m.id };
  const out = [];
  if (!CATALOG.cases.some((c) => compat('case', c, st).level !== 'block')) out.push('case');
  if (!CATALOG.dials.some((d) => compat('dial', d, st).level !== 'block')) out.push('dial');
  if (!CATALOG.hands.some((h) => compat('hands', h, st).level !== 'block')) out.push('hands');
  return out;
};
const bareMovements = CATALOG.movements.filter((m) => !m.reference && missingForMovement(m).length);
check('every buildable movement has a case, a dial and a hand set',
  bareMovements.length === 0,
  bareMovements.map((m) => m.id + ' [' + missingForMovement(m).join(' ') + ']').join(', ') ||
    CATALOG.movements.filter((m) => !m.reference).length + ' movements');
const FORMERLY_BARE = ['vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'vh68', 'sp28', 'm6s21', 'm6s10', '1f21'];
const stillBare = FORMERLY_BARE.filter((id) => {
  const st = stateFor({ movement: id });
  const cs = CATALOG.cases.find((c) => compat('case', c, st).level === 'ok');
  const dl = CATALOG.dials.find((d) => compat('dial', d, st).level === 'ok');
  const hd = CATALOG.hands.find((h) => compat('hands', h, st).level === 'ok');
  if (!cs || !dl || !hd) return true;
  const caseState = stateFor({ movement: id, case: cs.id });
  const cr = CATALOG.crystals.find((c) => compat('crystal', c, caseState).level === 'ok');
  const cw = CATALOG.crowns.find((c) => compat('crown', c, caseState).level === 'ok');
  const sp = CATALOG.straps.find((s) => compat('strap', s, caseState).level === 'ok');
  if (!cr || !cw || !sp) return true;
  return blocking({ movement: id, case: cs.id, dial: dl.id, hands: hd.id,
    crystal: cr.id, crown: cw.id, strap: sp.id }).length > 0;
});
check('the movements that had no case or dial build into a whole watch with no blocked part',
  stillBare.length === 0, stillBare.join(', ') || FORMERLY_BARE.length + ' movements');
check('the movements that had no parts listed carry no warning on their card',
  FORMERLY_BARE.every((id) => compat('movement', mvOf(id), { movement: id }).level === 'ok' &&
    !mvOf(id).note));
const VH60 = mvOf('vh60');
const VH60_HAND = Object.assign({}, CATALOG.hands.find((h) => h.family === 'vh31'),
  { family: 'vh60', bores: { h: 1.20, m: 0.70, s: 0.17 } });
const vh60HandFit = compat('hands', VH60_HAND, { movement: 'vh60' });
check('a VH60 hand set needs its 0.20 mm subdial hand',
  VH60.handBores.sub === 0.20 && vh60HandFit.level === 'block' && /No subdial hand/.test(vh60HandFit.msg),
  vh60HandFit.msg);
const VH31_DIAL_ROW = CATALOG.dials.find((d) => d.id === 'd_qt_black');
const vh60PlanDial = Object.assign({}, VH31_DIAL_ROW, { family: 'vh60', date: 'none', subdials: null });
const vh60WrongDial = Object.assign({}, vh60PlanDial, { subdials: '3-6-9' });
const vh60NoEye = compat('dial', vh60PlanDial, { movement: 'vh60' });
const vh60WrongEye = compat('dial', vh60WrongDial, { movement: 'vh60' });
check('a dial cut for the VH60 needs its 6 o\'clock subdial and never says "chronograph"',
  vh60NoEye.level === 'block' && /subdials cut at 6/.test(vh60NoEye.msg) && !/chronograph/.test(vh60NoEye.msg) &&
    vh60WrongEye.level === 'block' && /Registers are cut at 3-6-9; this movement drives 6\./.test(vh60WrongEye.msg),
  vh60NoEye.msg + ' / ' + vh60WrongEye.msg);
check('a VH60 dial with its 6 o\'clock subdial fits the movement',
  compat('dial', Object.assign({}, vh60PlanDial, { subdials: '6' }), { movement: 'vh60' }).level === 'ok' &&
    compat('case', Q36, { movement: 'vh60' }).level === 'ok');
const VH_REGISTER_LAYOUTS = {
  '6': [180], '12-6': [0, 180], '3-6-9': [90, 180, 270], '3-9': [90, 270], '3': [90], '2-6-10': [60, 180, 300]
};
check('the VH60–VH68 subdial layouts put their posts 6.90 mm out at the right angles',
  Object.keys(VH_REGISTER_LAYOUTS).every((layout) => {
    const regs = context.dialRegisters({ dia: 27.5, subdials: layout });
    return regs.dist === 6.90 && JSON.stringify(regs.spots.map((s) => s.deg)) ===
      JSON.stringify(VH_REGISTER_LAYOUTS[layout]);
  }) && context.dialHasRegisterAt('6', 180) && !context.dialHasRegisterAt('6', 90) &&
    context.dialHasRegisterAt('12-6', 0) && context.dialHasRegisterAt('3-9', 90) &&
    context.dialHasRegisterAt('2-6-10', 60) && !context.dialHasRegisterAt('2-6-10', 90));
check('the VH layouts have their own labels in the engine and the dial designer',
  Object.keys(VH_REGISTER_LAYOUTS).concat(['39c', '6s10']).every((layout) =>
    context.layoutLabel(layout) === context.dialLayoutLabel(layout)) &&
    context.dialLayoutLabel('12-6') === '12 and 6' && context.dialLayoutLabel('3-9') === '3 and 9' &&
    context.dialLayoutLabel('39c') === '3 and 9' && context.dialLayoutLabel('3-6-9') === '3-6-9' &&
    context.dialLayoutLabel('2-6-10') === '2, 6 and 10' && context.dialLayoutLabel('6s10') === '6, 9 and 12',
  Object.keys(VH_REGISTER_LAYOUTS).map((l) => l + '=' + context.dialLayoutLabel(l)).join(' '));
check('the VH and SP28 movements have dial cuts for the designer, with SP28\'s 1.70 mm hole',
  ['vh31', 'vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'sp28'].every((f) =>
    context.DIAL_FIT[f] && context.DIAL_FIT[f].dia === 27.5) &&
    context.DIAL_FIT.sp28.hole === 1.70 && context.DIAL_FIT.vh60.feetSet.count === 2,
  ['vh31', 'vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'sp28'].map((f) =>
    f + '=' + (context.DIAL_FIT[f] ? context.DIAL_FIT[f].dia : 'missing')).join(' '));
check('the VH68, Miyota chrono and 1F21 movements have dial cuts for the designer',
  ['vh68', 'miyota6s21', 'miyota6s10', '1f21'].every((f) => !!context.DIAL_FIT[f]) &&
    context.DIAL_FIT.vh68.dia === 27.5 && context.DIAL_FIT.miyota6s21.dia === 32.5 &&
    context.DIAL_FIT.miyota6s10.dia === 32.5 && context.DIAL_FIT['1f21'].dia === 17.0 &&
    context.DIAL_FIT.miyota6s21.feetSet.count === 2 && context.DIAL_FIT['1f21'].feetSet.count === 2);
const VH63 = mvOf('vh63');
const vh63Design = context.customDialPart(context.defaultDialDesign(), VH63, null);
const vh63Spec = context.dialSpecText(vh63Design, VH63, null);
check('a one-off VH63 dial is cut Ø27.5 with the 3-6-9 subdials and their roles',
  vh63Design.family === 'vh63' && vh63Design.dia === 27.5 && vh63Design.subdials === '3-6-9' &&
    vh63Design.date === 'none' &&
    /Registers \..+ 3-6-9 \(per movement\) · date at 3, day at 9, 24-hour at 6 · centres 6\.90 mm out/.test(vh63Spec) &&
    /Dial Ø27\.50 mm/.test(context.dialFitNote(VH63)),
  (vh63Spec.match(/Registers .*/) || [''])[0]);
const DIAL_DESIGNER_IDS = context.dialMovements().map((m) => m.id);
check('the dial designer lists the VH, SP28, Miyota chrono and 1F21 movements and leaves out the reference ones',
  ['vh31', 'vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'vh68', 'sp28', 'm6s21', 'm6s10', '1f21']
    .every((id) => DIAL_DESIGNER_IDS.includes(id)) &&
    ['5s21', '5s42', 'beta21', 'nm10', 'accutron2', 'accutron_es']
      .every((id) => !DIAL_DESIGNER_IDS.includes(id)),
  DIAL_DESIGNER_IDS.join(','));

/* ---------------- vendor pass: VH68, 6S10, inserts, dials, hands, tools ---------------- */

const VH68 = mvOf('vh68');
const M6S10 = mvOf('m6s10');
check('the VH68 and 6S10 share existing mounts, have their own dials and cases, and list in the dial designer',
  VH68 && M6S10 && VH68.mount === 'qt25' && VH68.subdials === '2-6-10' && VH68.handBores.sub === 0.20 &&
    compat('case', Q36, { movement: 'vh68' }).level === 'ok' &&
    M6S10.mount === 'miyota6s21' && M6S10.chrono === true && M6S10.subdials === '6s10' &&
    M6S10.handBores.chrono === 0.17 && M6S10.handBores.sub === 0.26 &&
    movementIds('chrono').includes('m6s10') && movementIds('dress').includes('vh68') &&
    compat('movement', VH68, { movement: 'vh68' }).level === 'ok' &&
    compat('movement', M6S10, { movement: 'm6s10' }).level === 'ok' &&
    DIAL_DESIGNER_IDS.includes('vh68') && DIAL_DESIGNER_IDS.includes('m6s10') &&
    CATALOG.dials.some((d) => d.family === 'vh68' && compat('dial', d, { movement: 'vh68' }).level === 'ok') &&
    CATALOG.dials.some((d) => d.family === 'miyota6s10' && compat('dial', d, { movement: 'm6s10' }).level === 'ok') &&
    CATALOG.cases.some((c) => c.family === 'miyota6s21' && compat('case', c, { movement: 'm6s10' }).level === 'ok') &&
    context.layoutLabel('2-6-10') === context.dialLayoutLabel('2-6-10'),
  VH68 && M6S10 ? VH68.mount + ' / ' + M6S10.mount : 'missing');
/* ---------------- Miyota 8215: added 28 December 2026 ---------------- */

const M8215 = mvOf('m8215');
check('the Miyota 8215 is in the tray with its maker figures',
  M8215 && M8215.family === 'miyota8215' && M8215.mount === 'miyota8215' &&
    M8215.dia === 26.0 && M8215.height === 5.67 && M8215.stack === 1.73 &&
    M8215.date === 'date3' &&
    M8215.handBores.h === 1.52 && M8215.handBores.m === 1.00 && M8215.handBores.s === 0.17 &&
    compat('movement', M8215, { movement: 'm8215' }).level === 'ok' &&
    movementIds('diver').includes('m8215') && movementIds('dress').includes('m8215'),
  M8215 ? M8215.spec : 'missing');
check('the Miyota 8215 dial cut is Ø28.5 on a 2.00 mm hole with the 33E feet',
  context.DIAL_FIT.miyota8215 && context.DIAL_FIT.miyota8215.dia === 28.5 &&
    context.DIAL_FIT.miyota8215.hole === 2.00 &&
    context.DIAL_FIT.miyota8215.feetSet.count === 2 &&
    context.DIAL_FIT.miyota8215.feetSet.positions.length === 2 &&
    Math.abs(context.DIAL_FIT.miyota8215.feetSet.positions[0].deg - 169.7) < 0.05 &&
    Math.abs(context.DIAL_FIT.miyota8215.feetSet.positions[1].deg - 324.2) < 0.05 &&
    DIAL_DESIGNER_IDS.includes('m8215'),
  context.DIAL_FIT.miyota8215 ? context.DIAL_FIT.miyota8215.holeNote : 'missing');
check('the Miyota 8215 cases, dials and hands fit only the 8215 family',
  ['c40sport_8215', 'c38dress_8215', 'c40field_8215'].every((id) => {
    const cs = CATALOG.cases.find((c) => c.id === id);
    return cs && cs.family === 'miyota8215' && compat('case', cs, { movement: 'm8215' }).level === 'ok' &&
      compat('case', cs, { movement: 'm9015' }).level === 'block';
  }) &&
    ['d_8215_blue_sun', 'd_8215_black_sun', 'd_8215_white_mat'].every((id) => {
      const dl = CATALOG.dials.find((d) => d.id === id);
      return dl && dl.family === 'miyota8215' && dl.dia === 28.5 &&
        compat('dial', dl, { movement: 'm8215' }).level === 'ok' &&
        compat('dial', dl, { movement: 'm9015' }).level === 'block';
    }) &&
    ['h_8215_baton', 'h_8215_mercedes', 'h_8215_leaf'].every((id) => {
      const hd = CATALOG.hands.find((h) => h.id === id);
      return hd && hd.family === 'miyota8215' &&
        hd.bores.h === 1.52 && hd.bores.m === 1.00 && hd.bores.s === 0.17 &&
        compat('hands', hd, { movement: 'm8215' }).level === 'ok' &&
        compat('hands', hd, { movement: 'm9015' }).level === 'block';
    }));
const M8215_DIVER = { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
  hands: 'h_8215_baton', bezel: 'b_dive_navy', crystal: 'x_sapph_dome',
  crown: 'w_miyota', strap: 's_bracelet' };
check('the Miyota 8215 diver build fits end to end with no note to fix',
  blocking(M8215_DIVER).length === 0 && fitNotes(M8215_DIVER).length === 0,
  fitNotes(M8215_DIVER).join(' | ') || 'clean');
check('the Miyota 8215 dial spec names its two feet and the Miyota hole',
  /Miyota 8215-33E drawing/.test(context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M8215, null), M8215, null)) &&
    /Dial feet[^\n]*5:39 and 10:48/.test(context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M8215, null), M8215, null)),
  (context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M8215, null), M8215, null)
    .match(/Dial feet[^\n]*/) || [''])[0]);

/* ---------------- Miyota 9039, 9075, 8205, 2115 and 2035: added 29 December 2026 ---------------- */

const M9039 = mvOf('m9039');
const M9075 = mvOf('m9075');
const M8205 = mvOf('m8205');
const M2115 = mvOf('m2115');
const M2035 = mvOf('m2035');

check('the Miyota 9039 is listed as the no-date 9015 on the same mount',
  M9039 && M9039.family === 'miyota9015' && M9039.mount === 'miyota9015' &&
    M9039.dia === 26.0 && M9039.height === 3.90 && M9039.stack === 2.10 &&
    M9039.date === 'none' &&
    M9039.handBores.h === 1.52 && M9039.handBores.m === 1.00 && M9039.handBores.s === 0.17 &&
    compat('movement', M9039, { movement: 'm9039' }).level === 'ok' &&
    movementIds('dress').includes('m9039') && movementIds('diver').includes('m9039') &&
    compat('case', CATALOG.cases.find((c) => c.id === 'c38miyota_dress'), { movement: 'm9039' }).level === 'ok',
  M9039 ? M9039.spec : 'missing');
check('the Miyota 9039 takes the no-date 9015 dials and blocks a date window',
  ['d_miyota_blue_nd', 'd_miyota_white_nd'].every((id) => {
    const dl = CATALOG.dials.find((d) => d.id === id);
    return dl && dl.family === 'miyota9015' && dl.dia === 28.0 && dl.date === 'none' &&
      compat('dial', dl, { movement: 'm9039' }).level === 'ok' &&
      compat('dial', dl, { movement: 'm9015' }).level === 'ok';
  }) &&
    compat('dial', CATALOG.dials.find((d) => d.id === 'd_miyota_blue'), { movement: 'm9039' }).level === 'block',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_miyota_blue'), { movement: 'm9039' }).msg);
const M9039_DRESS = { movement: 'm9039', case: 'c38miyota_dress', dial: 'd_miyota_blue_nd',
  hands: 'h_miyota', bezel: null, crystal: 'x_sapph_306', crown: 'w_miyota', strap: 's_leather_20' };
check('the Miyota 9039 dress build fits end to end with no note to fix',
  blocking(M9039_DRESS).length === 0 && fitNotes(M9039_DRESS).length === 0,
  fitNotes(M9039_DRESS).join(' | ') || 'clean');

check('the Miyota 9075 GMT is in the tray with its maker figures',
  M9075 && M9075.family === 'miyota9075' && M9075.mount === 'miyota9075' &&
    M9075.dia === 26.0 && M9075.height === 4.92 && M9075.stack === 2.70 &&
    M9075.gmt === true && M9075.date === 'date3' &&
    M9075.handBores.h === 1.52 && M9075.handBores.m === 1.00 && M9075.handBores.s === 0.17 &&
    M9075.handBores.gmt === 2.00 &&
    compat('movement', M9075, { movement: 'm9075' }).level === 'ok' &&
    movementIds('gmt').includes('m9075') && !movementIds('dress').includes('m9075'),
  M9075 ? M9075.spec : 'missing');
check('the Miyota 9075 dial cut is Ø28.0 on a 2.50 mm hole with the 9015 feet',
  context.DIAL_FIT.miyota9075 && context.DIAL_FIT.miyota9075.dia === 28.0 &&
    context.DIAL_FIT.miyota9075.hole === 2.50 &&
    context.DIAL_FIT.miyota9075.feetSet.count === 2 &&
    context.DIAL_FIT.miyota9075.feetSet.positions.length === 2 &&
    Math.abs(context.DIAL_FIT.miyota9075.feetSet.positions[0].deg - 76.6) < 0.05 &&
    Math.abs(context.DIAL_FIT.miyota9075.feetSet.positions[1].deg - 252.0) < 0.05 &&
    DIAL_DESIGNER_IDS.includes('m9075'),
  context.DIAL_FIT.miyota9075 ? context.DIAL_FIT.miyota9075.holeNote : 'missing');
check('the Miyota 9075 cases, GMT dials and GMT hands fit only its family',
  ['c40gmt_9075', 'c39gmt_9075'].every((id) => {
    const cs = CATALOG.cases.find((c) => c.id === id);
    return cs && cs.family === 'miyota9075' && compat('case', cs, { movement: 'm9075' }).level === 'ok' &&
      compat('case', cs, { movement: 'm9015' }).level === 'block';
  }) &&
    ['d_9075_blue_gmt', 'd_9075_black_gmt'].every((id) => {
      const dl = CATALOG.dials.find((d) => d.id === id);
      return dl && dl.family === 'miyota9075' && dl.dia === 28.0 && dl.date === 'date3' &&
        dl.gmtTrack === true && compat('dial', dl, { movement: 'm9075' }).level === 'ok' &&
        compat('dial', dl, { movement: 'm9015' }).level === 'block';
    }) &&
    ['h_9075_gmt_baton', 'h_9075_gmt_dauphine'].every((id) => {
      const hd = CATALOG.hands.find((h) => h.id === id);
      return hd && hd.family === 'miyota9075' &&
        hd.bores.h === 1.52 && hd.bores.m === 1.00 && hd.bores.s === 0.17 && hd.bores.gmt === 2.00 &&
        compat('hands', hd, { movement: 'm9075' }).level === 'ok' &&
        compat('hands', hd, { movement: 'm9015' }).level === 'block';
    }));
const M9075_GMT = { movement: 'm9075', case: 'c40gmt_9075', dial: 'd_9075_blue_gmt',
  hands: 'h_9075_gmt_baton', bezel: 'b_gmt_batman', crystal: 'x_sapph_flat',
  crown: 'w_miyota', strap: 's_bracelet' };
check('the Miyota 9075 GMT build fits end to end with no note to fix',
  blocking(M9075_GMT).length === 0 && fitNotes(M9075_GMT).length === 0,
  fitNotes(M9075_GMT).join(' | ') || 'clean');
check('the Miyota 9075 dial spec names its two feet, the 2.50 hole and the date',
  (() => {
    const spec = context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M9075, null), M9075, null);
    return /Miyota 9075 drawing \(2\.50/.test(spec) && /Dial feet[^\n]*2:33 and 8:24/.test(spec) &&
      /Feet to keep[^\n]*2:33 \/ 8:24/.test(spec);
  })(),
  (context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M9075, null), M9075, null)
    .match(/Centre hole[^\n]*/) || [''])[0]);

check('the Miyota 8205 is the day-date 8215 on the same mount and hands',
  M8205 && M8205.family === 'miyota8215' && M8205.mount === 'miyota8215' &&
    M8205.dia === 26.0 && M8205.height === 5.67 && M8205.stack === 1.73 &&
    M8205.date === 'daydate3' &&
    M8205.handBores.h === 1.52 && M8205.handBores.m === 1.00 && M8205.handBores.s === 0.17 &&
    compat('movement', M8205, { movement: 'm8205' }).level === 'ok' &&
    movementIds('dress').includes('m8205') &&
    compat('case', CATALOG.cases.find((c) => c.id === 'c40field_8215'), { movement: 'm8205' }).level === 'ok' &&
    compat('hands', CATALOG.hands.find((h) => h.id === 'h_8215_baton'), { movement: 'm8205' }).level === 'ok',
  M8205 ? M8205.spec : 'missing');
check('the Miyota 8205 takes its day-date dials and blocks a date-only dial',
  ['d_8205_black_daydate', 'd_8205_silver_daydate'].every((id) => {
    const dl = CATALOG.dials.find((d) => d.id === id);
    return dl && dl.family === 'miyota8215' && dl.dia === 28.5 && dl.date === 'daydate3' &&
      compat('dial', dl, { movement: 'm8205' }).level === 'ok' &&
      compat('dial', dl, { movement: 'm8215' }).level === 'block';
  }) &&
    compat('dial', CATALOG.dials.find((d) => d.id === 'd_8215_blue_sun'), { movement: 'm8205' }).level === 'block',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_8215_blue_sun'), { movement: 'm8205' }).msg);
const M8205_DAYDATE = { movement: 'm8205', case: 'c40field_8215', dial: 'd_8205_black_daydate',
  hands: 'h_8215_baton', bezel: null, crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' };
check('the Miyota 8205 field build fits end to end with no note to fix',
  blocking(M8205_DAYDATE).length === 0 && fitNotes(M8205_DAYDATE).length === 0,
  fitNotes(M8205_DAYDATE).join(' | ') || 'clean');
check('the Miyota 8205 dial spec names the Miyota day-date cutout',
  /Date aperture \.+ 3 o'clock — Miyota 8205 day-date cutout/.test(
    context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M8205, null), M8205, null)),
  (context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M8205, null), M8205, null)
    .match(/Date aperture[^\n]*/) || [''])[0]);

check('the Miyota 2115 quartz is in the tray with its maker figures',
  M2115 && M2115.family === 'miyota2115' && M2115.mount === 'miyota2115' &&
    M2115.dia === 23.7 && M2115.height === 4.15 && M2115.stack === 1.50 &&
    M2115.date === 'date3' &&
    M2115.handBores.h === 1.20 && M2115.handBores.m === 0.70 && M2115.handBores.s === 0.17 &&
    compat('movement', M2115, { movement: 'm2115' }).level === 'ok' &&
    movementIds('dress').includes('m2115') && movementIds('diver').includes('m2115'),
  M2115 ? M2115.spec : 'missing');
check('the Miyota 2115 dial cut is Ø27.5 on a 1.70 mm hole with the DH3 / DH4 feet',
  context.DIAL_FIT.miyota2115 && context.DIAL_FIT.miyota2115.dia === 27.5 &&
    context.DIAL_FIT.miyota2115.hole === 1.70 &&
    context.DIAL_FIT.miyota2115.feetSet.count === 2 &&
    context.DIAL_FIT.miyota2115.feetSet.positions.length === 2 &&
    Math.abs(context.DIAL_FIT.miyota2115.feetSet.positions[0].deg - 141.8) < 0.05 &&
    Math.abs(context.DIAL_FIT.miyota2115.feetSet.positions[1].deg - 317.7) < 0.05 &&
    DIAL_DESIGNER_IDS.includes('m2115'),
  context.DIAL_FIT.miyota2115 ? context.DIAL_FIT.miyota2115.holeNote : 'missing');
check('the Miyota 2115 cases, dials and hands fit only its family',
  ['c36dress_2115', 'c38sport_2115'].every((id) => {
    const cs = CATALOG.cases.find((c) => c.id === id);
    return cs && cs.family === 'miyota2115' && compat('case', cs, { movement: 'm2115' }).level === 'ok' &&
      compat('case', cs, { movement: 'm2035' }).level === 'block';
  }) &&
    ['d_2115_white', 'd_2115_blue'].every((id) => {
      const dl = CATALOG.dials.find((d) => d.id === id);
      return dl && dl.family === 'miyota2115' && dl.dia === 27.5 && dl.date === 'date3' &&
        compat('dial', dl, { movement: 'm2115' }).level === 'ok' &&
        compat('dial', dl, { movement: 'm2035' }).level === 'block';
    }) &&
    ['h_2115_baton', 'h_2115_dauphine'].every((id) => {
      const hd = CATALOG.hands.find((h) => h.id === id);
      return hd && hd.family === 'miyota2115' &&
        hd.bores.h === 1.20 && hd.bores.m === 0.70 && hd.bores.s === 0.17 &&
        compat('hands', hd, { movement: 'm2115' }).level === 'ok' &&
        compat('hands', hd, { movement: 'm2035' }).level === 'block';
    }));
const M2115_OWN = { movement: 'm2115', case: 'c36dress_2115', dial: 'd_2115_blue',
  hands: 'h_2115_baton', bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18' };
const M2115_QTZ = { movement: 'm2115', adapter: 'a_2115_qt25', case: 'c36quartz', dial: 'd_2115_white',
  hands: 'h_2115_baton', bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18' };
const M2115_NH = { movement: 'm2115', adapter: 'a_2115_nh35', case: 'c38field', dial: 'd_2115_white',
  hands: 'h_2115_dauphine', bezel: null, crystal: 'x_sapph_305', crown: 'w_sii_plain', strap: 's_canvas_khaki' };
check('the Miyota 2115 builds on its own cases with no note to fix',
  blocking(M2115_OWN).length === 0 && fitNotes(M2115_OWN).length === 0,
  fitNotes(M2115_OWN).join(' | ') || 'clean');
check('the Miyota 2115 spacer rings seat it in the quartz and NH35 cases',
  ['a_2115_qt25', 'a_2115_nh35'].every((id) => {
    const ad = CATALOG.adapters.find((a) => a.id === id);
    return ad && ad.from === 'miyota2115' && ad.dial === 'miyota2115' && ad.price > 0 && ad.checked === '2026-12-29';
  }) &&
    compat('adapter', CATALOG.adapters.find((a) => a.id === 'a_2115_qt25'), { movement: 'm2115' }).level === 'ok' &&
    compat('adapter', CATALOG.adapters.find((a) => a.id === 'a_2115_qt25'), { movement: 'm2035' }).level === 'block' &&
    blocking(M2115_QTZ).length === 0 && fitNotes(M2115_QTZ).length === 0 &&
    blocking(M2115_NH).length === 0 && fitNotes(M2115_NH).length === 0 &&
    compat('case', CATALOG.cases.find((c) => c.id === 'c36quartz'), { movement: 'm2115' }).level === 'block' &&
    /2105\/2115-to-quartz spacer ring/.test(compat('case', CATALOG.cases.find((c) => c.id === 'c36quartz'),
      { movement: 'm2115' }).msg),
  [blocking(M2115_QTZ).join(' | '), fitNotes(M2115_QTZ).join(' | '),
    blocking(M2115_NH).join(' | '), fitNotes(M2115_NH).join(' | ')].filter(Boolean).join(' / ') || 'clean');
check('the Miyota 2115 dial spec names its two feet and the 1.70 hole',
  (() => {
    const spec = context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M2115, null), M2115, null);
    return /Miyota 2115 drawing \(1\.70/.test(spec) && /Dial feet[^\n]*4:44 and 10:36/.test(spec);
  })(),
  (context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M2115, null), M2115, null)
    .match(/Dial feet[^\n]*/) || [''])[0]);

check('the Miyota 2035 quartz is in the tray with its maker figures',
  M2035 && M2035.family === 'miyota2035' && M2035.mount === 'miyota2035' &&
    M2035.dia === 18.5 && M2035.height === 3.15 && M2035.stack === 1.50 &&
    M2035.date === 'none' &&
    M2035.handBores.h === 1.20 && M2035.handBores.m === 0.70 && M2035.handBores.s === 0.17 &&
    compat('movement', M2035, { movement: 'm2035' }).level === 'ok' &&
    movementIds('dress').includes('m2035') && movementIds('diver').includes('m2035'),
  M2035 ? M2035.spec : 'missing');
check('the Miyota 2035 dial cut is Ø27.5 on a 1.70 mm hole with the DH1 / DH2 feet',
  context.DIAL_FIT.miyota2035 && context.DIAL_FIT.miyota2035.dia === 27.5 &&
    context.DIAL_FIT.miyota2035.hole === 1.70 &&
    context.DIAL_FIT.miyota2035.feetSet.count === 2 &&
    context.DIAL_FIT.miyota2035.feetSet.positions.length === 2 &&
    Math.abs(context.DIAL_FIT.miyota2035.feetSet.positions[0].deg - 159.2) < 0.05 &&
    Math.abs(context.DIAL_FIT.miyota2035.feetSet.positions[1].deg - 347.0) < 0.05 &&
    DIAL_DESIGNER_IDS.includes('m2035'),
  context.DIAL_FIT.miyota2035 ? context.DIAL_FIT.miyota2035.holeNote : 'missing');
check('the Miyota 2035 cases, dials and hands fit only its family',
  ['c34quartz_2035', 'c36gold_2035'].every((id) => {
    const cs = CATALOG.cases.find((c) => c.id === id);
    return cs && cs.family === 'miyota2035' && compat('case', cs, { movement: 'm2035' }).level === 'ok' &&
      compat('case', cs, { movement: 'm2115' }).level === 'block';
  }) &&
    ['d_2035_white', 'd_2035_blue'].every((id) => {
      const dl = CATALOG.dials.find((d) => d.id === id);
      return dl && dl.family === 'miyota2035' && dl.dia === 27.5 && dl.date === 'none' &&
        compat('dial', dl, { movement: 'm2035' }).level === 'ok' &&
        compat('dial', dl, { movement: 'm2115' }).level === 'block';
    }) &&
    ['h_2035_baton', 'h_2035_pencil'].every((id) => {
      const hd = CATALOG.hands.find((h) => h.id === id);
      return hd && hd.family === 'miyota2035' &&
        hd.bores.h === 1.20 && hd.bores.m === 0.70 && hd.bores.s === 0.17 &&
        compat('hands', hd, { movement: 'm2035' }).level === 'ok' &&
        compat('hands', hd, { movement: 'm2115' }).level === 'block';
    }));
const M2035_OWN = { movement: 'm2035', case: 'c34quartz_2035', dial: 'd_2035_blue',
  hands: 'h_2035_baton', bezel: null, crystal: 'x_mineral30', crown: 'w_sii_plain', strap: 's_leather_18' };
const M2035_NH = { movement: 'm2035', adapter: 'a_2035_nh35', case: 'c38field', dial: 'd_2035_white',
  hands: 'h_2035_pencil', bezel: null, crystal: 'x_sapph_305', crown: 'w_sii_plain', strap: 's_canvas_khaki' };
check('the Miyota 2035 builds on its own cases with no note to fix',
  blocking(M2035_OWN).length === 0 && fitNotes(M2035_OWN).length === 0,
  fitNotes(M2035_OWN).join(' | ') || 'clean');
check('the Miyota 2035 spacer ring seats it in the NH35 cases',
  (() => {
    const ad = CATALOG.adapters.find((a) => a.id === 'a_2035_nh35');
    return ad && ad.from === 'miyota2035' && ad.to === 'nh35' && ad.dial === 'miyota2035' &&
      ad.price > 0 && ad.checked === '2026-12-29' &&
      compat('adapter', ad, { movement: 'm2035' }).level === 'ok' &&
      compat('adapter', ad, { movement: 'm2115' }).level === 'block' &&
      blocking(M2035_NH).length === 0 && fitNotes(M2035_NH).length === 0 &&
      compat('case', CATALOG.cases.find((c) => c.id === 'c38field'), { movement: 'm2035' }).level === 'block' &&
      /2035-to-NH35 spacer ring/.test(compat('case', CATALOG.cases.find((c) => c.id === 'c38field'),
        { movement: 'm2035' }).msg);
  })(),
  [blocking(M2035_NH).join(' | '), fitNotes(M2035_NH).join(' | ')].filter(Boolean).join(' / ') || 'clean');
check('the Miyota 2035 dial spec names its two feet and the 1.70 hole',
  (() => {
    const spec = context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M2035, null), M2035, null);
    return /Miyota 2035 drawing \(1\.70/.test(spec) && /Dial feet[^\n]*5:18 and 11:34/.test(spec) &&
      /Date aperture \.+ None/.test(spec);
  })(),
  (context.dialSpecText(context.customDialPart(context.defaultDialDesign(), M2035, null), M2035, null)
    .match(/Dial feet[^\n]*/) || [''])[0]);


/* ---------------- Bliger (bliger.com): added 29 December 2026 ---------------- */

const bligerParts = (key) => CATALOG[key].filter((p) => p.supplier === 'Bliger');
const BLIGER_C32 = CATALOG.cases.find((c) => c.id === 'c40chrono_bliger');
check('Bliger joins the suppliers with a shop link and a search link, and its parts carry prices and dates',
  context.SUPPLIER_SITES.Bliger && context.SUPPLIER_SITES.Bliger.site === 'https://www.bliger.com/' &&
    /^https:\/\//.test(context.SUPPLIER_SITES.Bliger.search) &&
    CATALOG.cases.filter((p) => p.supplier === 'Bliger').length === 3 &&
    CATALOG.dials.filter((p) => p.supplier === 'Bliger').length === 38 &&
    CATALOG.hands.filter((p) => p.supplier === 'Bliger').length === 42 &&
    CATALOG.bezels.filter((p) => p.supplier === 'Bliger').length === 5 &&
    CATALOG.straps.filter((p) => p.supplier === 'Bliger').length === 9 &&
    ['cases', 'dials', 'hands', 'bezels', 'straps'].every((key) =>
      bligerParts(key).every((p) => Number(p.price) > 0 && (p.checked === '2026-12-29' || p.checked === '2026-12-31' || p.checked === '2027-01-02'))),
  ['cases', 'dials', 'hands', 'bezels', 'straps'].map((key) => key + '=' + bligerParts(key).length).join(' '));
check('the Bliger cases carry their listing sizes, finish and movement family',
  (() => {
    const dv = CATALOG.cases.find((c) => c.id === 'c40diver_bliger');
    const bz = CATALOG.cases.find((c) => c.id === 'c40bronze_bliger');
    return dv && dv.family === 'nh35' && dv.finish === 'steel' && dv.dia === 40 && dv.height === 13.0 &&
      dv.lugWidth === 20 && dv.crystalDia === 31.5 && dv.bezelRecess === 38.0 &&
      dv.crownThread === 'sii-dt' && dv.crownTube === 'screw' && dv.gmtClear === true &&
      bz && bz.family === 'nh35' && bz.finish === 'bronze' && bz.dia === 40 && bz.height === 11.8 &&
      bz.bezelRecess === null && bz.crownTube === 'screw' && bz.gmtClear === true &&
      BLIGER_C32 && BLIGER_C32.family === 'vk63' && BLIGER_C32.pushers === 2 &&
      BLIGER_C32.dia === 40 && BLIGER_C32.height === 15.5 && BLIGER_C32.dialOpening === 31.7 &&
      compat('case', dv, { movement: 'nh34' }).level === 'ok' &&
      compat('case', bz, { movement: 'nh34' }).level === 'ok' &&
      compat('case', BLIGER_C32, { movement: 'vk63' }).level === 'ok' &&
      compat('case', BLIGER_C32, { movement: 'nh35' }).level === 'block';
  })(),
  BLIGER_C32 ? BLIGER_C32.spec : 'missing');
/* A dated Bliger dial is photographed as a bare dial, so its window is an open aperture
 * with a frame and no date numeral. Check the catalogue fields, the drawn aperture and
 * the layout box against the geometry the row names. */
const blgDateOpen = (id, pos, r, w, h, fw) => {
  const d = CATALOG.dials.find((p) => p.id === id);
  if (!d) return false;
  const rr = d.dia / 2;
  const dw = d.dateWindow;
  const art = context.dialFaceSvg(d);
  const g = (art.match(new RegExp('<g data-date="' + pos + '" data-date-look="open"[^]*?</g>')) || [''])[0];
  const ap = (g.match(/<rect data-blg-date="aperture"[^>]*>/) || [''])[0];
  const num = (s, k) => parseFloat((s.match(new RegExp(' ' + k + '="([-0-9.]+)"')) || [])[1]);
  const box = context.dialLayoutDateBox(d);
  const cx = pos === '6' ? 0 : rr * r, cy = pos === '6' ? rr * r : 0;
  const mv = { family: d.family, name: 'check', date: d.date };
  const exp = context.dialExportSvg(d, mv);
  const guideAt = exp.indexOf('<g id="guides"');
  const cutRect = '<rect x="' + (cx - w / 2).toFixed(2) + '" y="' + (cy - h / 2).toFixed(2) +
    '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) + '"';
  const lay = context.dialGuideSvg(d, mv);
  return d.dateLook === 'open' && dw && dw.r === r && dw.w === w && dw.h === h && dw.fw === fw &&
    /data-blg-date="frame"/.test(g) && !/<text/.test(g) &&
    guideAt !== -1 && exp.indexOf(cutRect, guideAt) !== -1 && lay.indexOf(cutRect) !== -1 &&
    Math.abs(num(ap, 'x') - (cx - w / 2)) < 0.02 && Math.abs(num(ap, 'y') - (cy - h / 2)) < 0.02 &&
    Math.abs(num(ap, 'width') - w) < 0.01 && Math.abs(num(ap, 'height') - h) < 0.01 &&
    box && Math.abs(box.left - (cx - w / 2 - fw)) < 0.02 &&
    Math.abs(box.right - (cx + w / 2 + fw)) < 0.02 &&
    Math.abs(box.top - (cy - h / 2 - fw)) < 0.02 &&
    Math.abs(box.bottom - (cy + h / 2 + fw)) < 0.02;
};
const BLIGER_DIVE = { movement: 'nh35', case: 'c40diver_bliger', dial: 'd_bliger_nh35_swirl',
  hands: 'h_bliger_nh35_snow', bezel: 'b_bliger_dive_blue', crystal: 'x_sapph_dome',
  crown: 'w_sii_dt', strap: 's_bliger_oyster' };
const BLIGER_BRONZE = { movement: 'nh34', case: 'c40bronze_bliger', dial: 'd_bliger_nh34_wave',
  hands: 'h_bliger_nh34_snow', bezel: null, crystal: 'x_sapph_306', crown: 'w_sii_dt', strap: 's_bliger_bronze' };
const BLIGER_GMT = { movement: 'nh34', case: 'c40gmt', dial: 'd_bliger_nh34_wave',
  hands: 'h_bliger_nh34_snow', bezel: 'b_bliger_gmt_black', crystal: 'x_sapph_flat',
  crown: 'w_sii_dt', strap: 's_bliger_oyster' };
check('the Bliger dive case builds a clean NH35 dive watch with its blue insert',
  blocking(BLIGER_DIVE).length === 0 && fitNotes(BLIGER_DIVE).length === 0,
  fitNotes(BLIGER_DIVE).join(' | ') || 'clean');
check('the Bliger bronze case builds a clean NH34 GMT watch with the Bliger wave dial and snowflake hands',
  blocking(BLIGER_BRONZE).length === 0 && fitNotes(BLIGER_BRONZE).length === 0 &&
    blocking(BLIGER_GMT).length === 0 && fitNotes(BLIGER_GMT).length === 0 &&
    ['d_bliger_nh34_wave', 'd_bliger_nh34_wave_white', 'd_bliger_nh34_wave_black']
      .every((id) => blgDateOpen(id, '3', 0.76, 3.3, 2.2, 0.45)),
  (fitNotes(BLIGER_BRONZE).concat(fitNotes(BLIGER_GMT)).join(' | ')) || 'clean');
check('the Bliger bezel inserts are 38.0 outer and seat in a 38.0 recess, blue dive sloped and black GMT flat',
  (() => {
    const dive = CATALOG.bezels.find((b) => b.id === 'b_bliger_dive_blue');
    const gmt = CATALOG.bezels.find((b) => b.id === 'b_bliger_gmt_black');
    const recess = CATALOG.cases.find((c) => c.id === 'c40gmt');
    const bare = CATALOG.cases.find((c) => c.id === 'c40field');
    return dive && dive.outer === 38.0 && dive.opening === 30.5 && dive.profile === 'slope' &&
      dive.material === 'ceramic' && dive.scale === 'dive' &&
      gmt && gmt.outer === 38.0 && gmt.opening === 30.5 && gmt.profile === 'flat' &&
      gmt.material === 'ceramic' && gmt.scale === 'gmtcity' &&
      compat('bezel', dive, stateFor({ case: 'c40diver_bliger' })).level === 'ok' &&
      compat('bezel', gmt, stateFor({ case: 'c40gmt' })).level === 'ok' &&
      compat('bezel', gmt, stateFor({ case: 'c38field' })).level === 'block';
  })());
check('the Bliger VK63 dials carry their registers and hidden date, and the 31.5 dial only fits the Bliger chrono case',
  (() => {
    const bl = CATALOG.dials.find((d) => d.id === 'd_bliger_vk63_black');
    const nd = CATALOG.dials.find((d) => d.id === 'd_bliger_vk63_nodate');
    const cf = CATALOG.dials.find((d) => d.id === 'd_bliger_vk63_carbon');
    const cfArt = cf ? context.dialFaceSvg(cf) : '';
    const ndArt = nd ? context.dialFaceSvg(nd) : '';
    const ch = CATALOG.dials.find((d) => d.id === 'd_bliger_vk63_nodate_31_champagne');
    const chArt = ch ? context.dialFaceSvg(ch) : '';
    const wr = CATALOG.dials.find((d) => d.id === 'd_bliger_vk63_white_red');
    const wrArt = wr ? context.dialFaceSvg(wr) : '';
    const old = CATALOG.cases.find((c) => c.id === 'c40chrono');
    const dated = CATALOG.dials.filter((d) => d.id.indexOf('d_bliger_vk63_') === 0 && d.date === 'date430');
    const datedArt = dated.map((d) => context.dialFaceSvg(d));
    const blArt = bl ? context.dialFaceSvg(bl) : '';
    const dateGroup = (blArt.match(/<g data-date="430"[^]*?<\/g>/) || [''])[0];
    const openRect = dateGroup.match(/<rect data-blg-date="aperture"[^>]*>/);
    const apertureW = openRect ? Number((openRect[0].match(/width="([0-9.]+)"/) || [])[1]) : NaN;
    const apertureH = openRect ? Number((openRect[0].match(/height="([0-9.]+)"/) || [])[1]) : NaN;
    const rrb = bl ? bl.dia / 2 : 0;
    const d430 = rrb * 0.515;
    const dateBox = bl ? context.dialLayoutDateBox(bl) : null;
    const halfBox = (3.3 + 2.1) / (2 * Math.SQRT2);
    const dateOk = openRect && Math.abs(apertureW - 3.3) < 0.005 && Math.abs(apertureH - 2.1) < 0.005 &&
      dateGroup.indexOf('data-date-look="open"') !== -1 &&
      dateGroup.indexOf('rotate(45 ' + d430.toFixed(2) + ' ' + d430.toFixed(2) + ')') !== -1 &&
      Math.abs(Math.hypot(d430, d430) - rrb * 0.73) < 0.05 && !/<text/.test(dateGroup) &&
      dateBox && Math.abs(dateBox.left - (d430 - halfBox)) < 0.01 &&
      Math.abs(dateBox.right - (d430 + halfBox)) < 0.01 &&
      compat('dial', bl, stateFor({ movement: 'vk63', case: 'c40chrono_bliger' })).level === 'ok' &&
      dated.length === 4 && dated.every((d) => d.dateLook === 'open') &&
      datedArt.every((art) => /data-date-look="open"/.test(art) && /data-blg-date="aperture"/.test(art) &&
        /data-date="430"[^>]*transform="rotate\(45 /.test(art));
    return bl && bl.family === 'vk63' && bl.dia === 31.5 && bl.date === 'date430' && bl.dateLook === 'open' && bl.subdials === '369' && dateOk &&
      compat('dial', bl, stateFor({ movement: 'vk63', case: 'c40chrono' })).level === 'block' &&
      nd && nd.family === 'vk63' && nd.dia === 30.0 && nd.date === 'none' && nd.hideDate === true && nd.subdials === '369' &&
      compat('dial', nd, stateFor({ movement: 'vk63', case: 'c40chrono' })).level === 'ok' &&
      wr && wr.family === 'vk63' && wr.dia === 31.5 && wr.date === 'none' && wr.hideDate === true && wr.subdials === '369' &&
      wr.band && wr.band.pattern === 'weave' &&
      compat('dial', wr, stateFor({ movement: 'vk63', case: 'c40chrono_bliger' })).level === 'ok' &&
      wr.subScale && wr.subScale.style === 'vk63nd' &&
      (wrArt.match(/data-blg-sub-label=/g) || []).length === 10 &&
      (wrArt.match(/data-blg-sub-tick=/g) || []).length === 132 &&
      /data-blg-print="chronograph"/.test(wrArt) &&
      nd.subScale && nd.subScale.style === 'vk63nd' && nd.subScale.upright === true &&
      (ndArt.match(/data-blg-sub-marker=/g) || []).length === 24 &&
      (ndArt.match(/data-blg-sub-label=/g) || []).length === 12 &&
      (ndArt.match(/data-blg-sub-spoke=/g) || []).length === 12 &&
      (ndArt.match(/data-blg-sub-tick=/g) || []).length === 0 && />18<\/text>/.test(ndArt) &&
      ch && ch.dia === 31.5 && ch.subScale && ch.subScale.style === 'vk63nd' &&
      (chArt.match(/data-blg-sub-marker=/g) || []).length === 19 &&
      (chArt.match(/data-blg-sub-label=/g) || []).length === 11 &&
      (chArt.match(/data-blg-sub-tick=/g) || []).length === 24 &&
      />30<\/text>/.test(chArt) && />20<\/text>/.test(chArt) &&
      cf && cf.family === 'vk63' && cf.dia === 29.5 && cf.date === 'none' && cf.hideDate === true && cf.subdials === '369' &&
      compat('dial', cf, stateFor({ movement: 'vk63', case: 'c40chrono' })).level === 'ok' &&
      cf.subScale.style === 'ring' && cf.subScale.r === 3.8 &&
      (cfArt.match(/data-blg-sub-tick=/g) || []).length === 25 &&
      (cfArt.match(/data-blg-sub-label=/g) || []).length === 11 &&
      (cfArt.match(/data-blg-square=/g) || []).length === 3;
  })());
const BLIGER_VK63 = { movement: 'vk63', case: 'c40chrono_bliger', dial: 'd_bliger_vk63_black',
  hands: 'h_bliger_vk63_chrono', bezel: null, crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bliger_jubilee' };
const BLIGER_VK63_ND = { movement: 'vk63', case: 'c40chrono', dial: 'd_bliger_vk63_nodate',
  hands: 'h_bliger_vk63_chrono', bezel: null, crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bliger_oyster' };
const BLIGER_VK64 = { movement: 'vk64', case: 'c40chrono', dial: 'd_bliger_vk64_white',
  hands: 'h_bliger_vk64_snow', bezel: null, crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bliger_oyster' };
check('the Bliger VK63 chrono case builds a clean watch with its 31.5 dial and chrono hands',
  blocking(BLIGER_VK63).length === 0 && fitNotes(BLIGER_VK63).length === 0 &&
    blocking(BLIGER_VK63_ND).length === 0 && fitNotes(BLIGER_VK63_ND).length === 0,
  (fitNotes(BLIGER_VK63).concat(fitNotes(BLIGER_VK63_ND)).join(' | ')) || 'clean');
check('the Bliger VK64 dial and snowflake hands build a clean bicompax watch on an existing case',
  blocking(BLIGER_VK64).length === 0 && fitNotes(BLIGER_VK64).length === 0 &&
    (() => {
      const dl = CATALOG.dials.find((d) => d.id === 'd_bliger_vk64_white');
      const art = dl ? context.dialFaceSvg(dl) : '';
      const hd = CATALOG.hands.find((h) => h.id === 'h_bliger_vk64_snow');
      const vk63Hands = CATALOG.hands.find((h) => h.id === 'h_bliger_vk63_chrono');
      return dl && dl.family === 'vk64' && dl.dia === 30.0 && dl.date === 'date6' && dl.subdials === '39vk' &&
        ['d_bliger_vk64_white', 'd_bliger_vk64_gold', 'd_bliger_vk64_black', 'd_bliger_vk64_pink',
          'd_bliger_vk64_blue', 'd_bliger_vk64_teal'].every((id) => blgDateOpen(id, '6', 0.80, 2.7, 3.6, 0.30)) &&
        dl.subScale && dl.subScale.upright === true && dl.subScale.labelAt === 0.59 &&
        (art.match(/data-blg-sub-tick=/g) || []).length === 120 &&
        (art.match(/data-blg-sub-label=/g) || []).length === 7 &&
        />18<\/text>/.test(art) && />8<\/text>/.test(art) && !/bars/.test(JSON.stringify(dl.subScale)) &&
        hd && hd.family === 'vk64' && hd.bores.h === 1.50 && hd.bores.m === 0.90 &&
        hd.bores.chrono === 0.20 && hd.bores.sub === 0.32 &&
        compat('hands', hd, { movement: 'vk64' }).level === 'ok' &&
        compat('hands', hd, { movement: 'vk63' }).level === 'block' &&
        vk63Hands && vk63Hands.bores.s === 0.32 && vk63Hands.bores.chrono === 0.20 &&
        compat('hands', vk63Hands, { movement: 'vk63' }).level === 'ok';
    })(),
  (fitNotes(BLIGER_VK64).join(' | ')) || 'clean');
const BLIGER_8215 = { movement: 'm8215', case: 'c40sport_8215', dial: 'd_bliger_8215_blue',
  hands: 'h_bliger_8215_baton', bezel: 'b_dive_navy', crystal: 'x_sapph_dome',
  crown: 'w_miyota', strap: 's_bliger_oyster' };
check('the Bliger 29.2 mm Miyota 8215 dial and 8215 hands build a clean watch and stay off the 9015',
  blocking(BLIGER_8215).length === 0 && fitNotes(BLIGER_8215).length === 0 &&
    (() => {
      const dl = CATALOG.dials.find((d) => d.id === 'd_bliger_8215_blue');
      const hd = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton');
      return dl && dl.family === 'miyota8215' && dl.dia === 29.2 && dl.date === 'date3' &&
        ['d_bliger_8215_blue', 'd_bliger_8215_black', 'd_bliger_8215_white']
          .every((id) => blgDateOpen(id, '3', 0.72, 2.1, 2.0, 0.38)) &&
        compat('dial', dl, { movement: 'm8215' }).level === 'ok' &&
        compat('dial', dl, { movement: 'm9015' }).level === 'block' &&
        hd && hd.family === 'miyota8215' &&
        hd.bores.h === 1.52 && hd.bores.m === 1.00 && hd.bores.s === 0.17 &&
        compat('hands', hd, { movement: 'm8215' }).level === 'ok' &&
        compat('hands', hd, { movement: 'm9015' }).level === 'block';
    })(),
  (fitNotes(BLIGER_8215).join(' | ')) || 'clean');
check('the Bliger Ronda Roman dial fits a 29 mm quartz opening, and its GMT hand set matches the Ronda 515.24H',
  (() => {
    const dl = CATALOG.dials.find((d) => d.id === 'd_bliger_ronda_roman');
    const hd = CATALOG.hands.find((h) => h.id === 'h_bliger_ronda_gmt');
    return dl && dl.family === 'ronda515' && dl.dia === 29.0 && dl.date === 'date3' && dl.indices === 'roman' &&
      ['d_bliger_ronda_roman', 'd_bliger_ronda_roman_black', 'd_bliger_ronda_roman_white',
        'd_bliger_ronda_roman_white_blue', 'd_bliger_ronda_roman_grey']
        .every((id) => blgDateOpen(id, '3', 0.75, 2.6, 2.4, 0.35)) &&
      compat('dial', dl, stateFor({ movement: 'r515', case: 'c38quartz' })).level === 'ok' &&
      compat('dial', dl, stateFor({ movement: 'r515', case: 'c36quartz' })).level === 'block' &&
      hd && hd.family === 'ronda515' && hd.bores.h === 1.20 && hd.bores.m === 0.70 &&
      hd.bores.s === 0.20 && hd.bores.gmt === 0.20 &&
      compat('hands', hd, { movement: 'r515_24h' }).level === 'ok' &&
      compat('hands', hd, { movement: 'r515' }).level === 'warn';
  })());
check('the Bliger NH35 dials and hand sets fit their own family, with the Roman dial at 29 mm',
  (() => {
    const sw = CATALOG.dials.find((d) => d.id === 'd_bliger_nh35_swirl');
    const rm = CATALOG.dials.find((d) => d.id === 'd_bliger_nh35_roman');
    const sn = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_snow');
    const bt = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_baton');
    const dress = CATALOG.cases.find((c) => c.id === 'c39dress');
    return sw && sw.family === 'nh35' && sw.dia === 28.5 && sw.date === 'date3' &&
      rm && rm.family === 'nh35' && rm.dia === 29.0 && rm.date === 'date3' && rm.indices === 'roman' &&
      ['d_bliger_nh35_swirl', 'd_bliger_nh35_swirl_white', 'd_bliger_nh35_swirl_green', 'd_bliger_nh35_swirl_black']
        .every((id) => blgDateOpen(id, '3', 0.75, 2.6, 1.7, 0.22)) &&
      ['d_bliger_nh35_roman', 'd_bliger_nh35_roman_white_gold', 'd_bliger_nh35_roman_gold',
        'd_bliger_nh35_roman_red', 'd_bliger_nh35_roman_rose']
        .every((id) => blgDateOpen(id, '3', 0.77, 3.1, 2.0, 0.45)) &&
      compat('dial', rm, stateFor({ movement: 'nh35', case: 'c39dress' })).level === 'ok' &&
      compat('dial', sw, stateFor({ movement: 'nh35', case: dress.id })).level === 'ok' &&
      sn && sn.bores.h === 1.50 && sn.bores.m === 0.90 && sn.bores.s === 0.20 &&
      compat('hands', sn, { movement: 'nh35' }).level === 'ok' &&
      compat('hands', sn, { movement: 'm8215' }).level === 'block' &&
      bt && bt.bores.h === 1.50 && bt.bores.m === 0.90 && bt.bores.s === 0.20 &&
      compat('hands', bt, { movement: 'nh36' }).level === 'ok';
  })());
check('the Bliger bracelets are 20 mm with 20 mm buckles and fit a 20 mm case, not a 22 mm one',
  ['s_bliger_oyster', 's_bliger_jubilee', 's_bliger_bronze'].every((id) => {
    const sp = CATALOG.straps.find((s) => s.id === id);
    return sp && sp.lugWidth === 20 && sp.buckleWidth === 20 && sp.type === 'bracelet' &&
      ['oyster', 'jubilee'].includes(sp.weave) && sp.price > 0 &&
      compat('strap', sp, stateFor({ case: 'c40diver_bliger' })).level === 'ok' &&
      compat('strap', sp, stateFor({ case: 'c42pilot' })).level === 'block';
  }));


/* ---------------- Bliger colourways, bracelets and inserts ---------------- */

check('the Bliger colourways are in the catalogue, and two-tone bracelets name both metals', (() => {
  const dials = CATALOG.dials.filter((p) => p.supplier === 'Bliger');
  const hands = CATALOG.hands.filter((p) => p.supplier === 'Bliger');
  const straps = CATALOG.straps.filter((p) => p.supplier === 'Bliger');
  const inserts = CATALOG.bezels.filter((p) => p.supplier === 'Bliger');
  const has = (list, id) => !!list.find((p) => p.id === id);
  const unique = (list) => new Set(list.map((p) => p.id)).size === list.length;
  return dials.length === 38 && hands.length === 42 && straps.length === 9 && inserts.length === 5 &&
    ['d_bliger_nh35_swirl_white', 'd_bliger_nh35_swirl_green', 'd_bliger_nh35_swirl_black',
      'd_bliger_nh35_roman_white_gold', 'd_bliger_nh35_roman_gold', 'd_bliger_nh35_roman_red', 'd_bliger_nh35_roman_rose',
      'd_bliger_nh34_wave_white', 'd_bliger_nh34_wave_black',
      'd_bliger_8215_black', 'd_bliger_8215_white',
      'd_bliger_ronda_roman_black', 'd_bliger_ronda_roman_white', 'd_bliger_ronda_roman_white_blue', 'd_bliger_ronda_roman_grey',
      'd_bliger_vk63_white', 'd_bliger_vk63_champagne', 'd_bliger_vk63_green', 'd_bliger_vk63_white_red',
      'd_bliger_vk63_nodate_black', 'd_bliger_vk63_nodate_31_champagne',
      'd_bliger_vk64_gold', 'd_bliger_vk64_black', 'd_bliger_vk64_pink', 'd_bliger_vk64_blue', 'd_bliger_vk64_teal',
      'd_bliger_vk63_carbon_red', 'd_bliger_vk63_carbon_multi', 'd_bliger_vk63_carbon_blue'
    ].every((id) => has(dials, id)) &&
    ['h_bliger_nh35_snow_gold', 'h_bliger_nh35_baton_silver', 'h_bliger_nh34_snow_blue', 'h_bliger_ronda_gmt_gold',
      'h_bliger_vk63_chrono_red', 'h_bliger_vk64_snow_green', 'h_bliger_8215_baton_blue'
    ].every((id) => has(hands, id)) &&
    hands.filter((p) => p.supplier === 'Bliger' && p.secondColor).length === 3 &&
    unique(dials) && unique(hands) && unique(straps) && unique(inserts) &&
    straps.every((p) => /^#[0-9a-f]{6}$/i.test(p.color || '')) &&
    straps.find((p) => p.id === 's_bliger_jubilee').accent === '#c9a45c' &&
    straps.find((p) => p.id === 's_bliger_jubilee_silver_rose').accent === '#d9a089' &&
    straps.filter((p) => p.accent).length === 2 &&
    has(straps, 's_bliger_bronze_jubilee') &&
    inserts.every((p) => p.scale !== 'gmt' || p.face2 === p.face) &&
    has(inserts, 'b_bliger_dive_black') && has(inserts, 'b_bliger_gmt_red') && has(inserts, 'b_bliger_gmt_blue') &&
    dials.filter((p) => p.supplier === 'Bliger' && p.subColor).length === 14 &&
    dials.find((p) => p.id === 'd_bliger_vk63_white_red').accent === '#e6e9e8' &&
    dials.find((p) => p.id === 'd_bliger_vk63_white_red').band.pattern === 'weave' &&
    /* Only the Bliger photos and the verified Namoki Fumé green, Seiko 7N42 white, AliExpress brown Yacht-Master, AliExpress sterile day-date, AliExpress blue sunray, AliExpress black sunray, Nomods waffle salmon and eBay SWISS-MADE-TIME 7750 black and blue dials show a bare open aperture. */
    CATALOG.dials.filter((p) => p.supplier !== 'Bliger' && p.id !== 'd_green_fume' && p.id !== 'd_fume_red' && p.id !== 'd_white_mat' && p.id !== 'd_gilt' && p.id !== 'd_daydate' && p.id !== 'd_blue_sun' && p.id !== 'd_black_sun' && p.id !== 'd_waffle_salmon' && p.id !== 'd_7750_black' && p.id !== 'd_7750_blue').every((p) => !p.dateWindow);
})(), 'Bliger colourway rows');

const gateSrc = (fs.readFileSync(path.join(RENDERER, 'app.js'), 'utf8')
  .match(/function designGate\(\) \{[\s\S]*?\n  \}/) || [''])[0];
check('the desktop designer gate refuses a movement with no dial cut',
  /!DIAL_FIT\[mv\.family\]/.test(gateSrc), gateSrc ? 'gate found' : 'gate not found');
const RECESS38 = CATALOG.cases.find((c) => c.bezelRecess === 38);
const bWmFlat = CATALOG.bezels.find((b) => b.id === 'b_wm_skx_flat_black');
const bWmHydro = CATALOG.bezels.find((b) => b.id === 'b_wm_hydro_slope_black');
check('the Watch-Modz ceramic inserts clip into a 38 mm recess and block a case with no bezel',
  bWmFlat && bWmHydro && RECESS38 && bWmFlat.outer === 38 && bWmFlat.opening === 31.5 &&
    bWmFlat.profile === 'flat' && bWmHydro.outer === 38 && bWmHydro.opening === 30.6 &&
    bWmHydro.profile === 'slope' &&
    compat('bezel', bWmFlat, stateFor({ case: RECESS38.id })).level === 'ok' &&
    compat('bezel', bWmHydro, stateFor({ case: RECESS38.id })).level === 'ok' &&
    compat('bezel', bWmFlat, stateFor({ case: 'c36dress' })).level === 'block');
const dWeezGold = CATALOG.dials.find((d) => d.id === 'd_weez_gold_radial');
const dWeezSilver = CATALOG.dials.find((d) => d.id === 'd_weez_silver_daydate');
check('the Weezmods radial dials fit NH35 feet and the day-date asks for the NH36',
  dWeezGold && dWeezSilver && dWeezGold.family === 'nh35' && dWeezGold.dia === 28.5 &&
    dWeezGold.date === 'date3' && dWeezSilver.date === 'daydate3' &&
    compat('dial', dWeezGold, { movement: 'nh35' }).level === 'ok' &&
    compat('dial', dWeezSilver, { movement: 'nh36' }).level === 'ok' &&
    compat('dial', dWeezSilver, { movement: 'nh35' }).level === 'block');
const hTandorio = CATALOG.hands.find((h) => h.id === 'h_tandorio_cocktail');
check('the Tandorio cocktail hands fit the NH35 pinions',
  hTandorio && hTandorio.family === 'nh35' && hTandorio.len.h === 8.5 &&
    compat('hands', hTandorio, { movement: 'nh35' }).level === 'ok' &&
    compat('hands', hTandorio, { movement: 'nh34' }).level === 'block');
check('the vendor pass tools and shops are in the catalogue with links',
  ['t_caspress', 't_glasspress', 't_presto'].every((id) => CATALOG.tools.some((t) => t.id === id && t.price > 0 && t.supplier)) &&
    ['Sofly', 'Watch-Modz', 'Weezmods', 'Tandorio'].every((s) =>
      context.SUPPLIER_SITES[s] && /^https:\/\//.test(context.SUPPLIER_SITES[s].site) &&
      context.SUPPLIER_SITES[s].search));

/* ---------------- a movement only takes its own family ---------------- */

for (const movement of CATALOG.movements) {
  const state = { movement: movement.id };
  const looseHands = CATALOG.hands.filter((hand) =>
    compat('hands', hand, state).level !== 'block' && hand.family !== movement.family);
  const looseDials = CATALOG.dials.filter((dial) =>
    dial.family && compat('dial', dial, state).level !== 'block' && dial.family !== movement.family);
  check('hands offered to ' + movement.name + ' belong to ' + movement.family,
    looseHands.length === 0, looseHands.map((hand) => hand.id).join(','));
  check('dials offered to ' + movement.name + ' belong to ' + movement.family,
    looseDials.length === 0, looseDials.map((dial) => dial.id).join(','));
}

check('every hand set declares a family', CATALOG.hands.every((hand) => !!hand.family),
  CATALOG.hands.filter((hand) => !hand.family).map((hand) => hand.id).join(','));

/* ---------------- a wrong bore blocks, an extra hand warns ---------------- */

const rondaState = { movement: 'r515' };
const rondaGmtSet = CATALOG.hands.find((hand) => hand.id === 'h_ronda_gmt');
const wideBore = Object.assign({}, rondaGmtSet, { bores: { h: 1.20, m: 0.70, s: 0.50, gmt: 0.20 } });
/* No GMT hand here, so the extra-hand note cannot answer for the loose bore. */
const looseBore = Object.assign({}, rondaGmtSet, { bores: { h: 1.20, m: 0.70, s: 0.22 } });

const wide = compat('hands', wideBore, rondaState);
const loose = compat('hands', looseBore, rondaState);
const extra = compat('hands', rondaGmtSet, rondaState);

check('a bore 0.30 mm off is blocked', wide.level === 'block', wide.msg);
check('a bore 0.02 mm off only warns', loose.level === 'warn' && /^Loose/.test(loose.msg), loose.msg);
check('an extra hand on matching bores only warns', extra.level === 'warn', extra.msg);

/* ---------------- the GMT height note is NH34-only ---------------- */

const diverCase = CATALOG.cases.find((item) => item.id === 'c40diver');
const quartzCase = CATALOG.cases.find((item) => item.id === 'c36quartz');

check('the NH34 on a plain case warns about height',
  compat('case', diverCase, { movement: 'nh34' }).level === 'warn');
check('the quartz GMT does not get the NH34 height note',
  compat('case', quartzCase, { movement: 'r515_24h' }).level === 'ok',
  compat('case', quartzCase, { movement: 'r515_24h' }).msg);

/* ---------------- every style still offers a choice ---------------- */

const mountOf = {};
for (const movement of CATALOG.movements) mountOf[movement.family] = movement.mount;

const LIST_KEY = { case: 'cases', dial: 'dials', strap: 'straps' };

function offered(style, cat) {
  const state = stateFor(BUILDS.find((b) => b.id === style).parts);
  return CATALOG[LIST_KEY[cat]].filter((part) => compat(cat, part, state).level !== 'block');
}

for (const build of BUILDS) {
  const cases = offered(build.id, 'case');
  const dials = offered(build.id, 'dial');
  const straps = offered(build.id, 'strap');
  check('style "' + build.name + '" offers at least 3 cases', cases.length >= 3, cases.length);
  check('style "' + build.name + '" offers at least 3 dials', dials.length >= 3, dials.map((d) => d.id).join(','));
  check('style "' + build.name + '" offers at least 4 straps', straps.length >= 4, straps.length);
}

/* ---------------- no case, dial or strap is an orphan ---------------- */

const noCrystal = CATALOG.cases.filter((item) =>
  !CATALOG.crystals.some((c) => compat('crystal', c, stateFor({ case: item.id })).level !== 'block'));
check('every case has a crystal that seats in it', noCrystal.length === 0, noCrystal.map((c) => c.id).join(','));

const noBezel = CATALOG.cases.filter((item) => item.bezelRecess &&
  !CATALOG.bezels.some((b) => compat('bezel', b, stateFor({ case: item.id })).level !== 'block'));
check('every case with a bezel recess has an insert that fits', noBezel.length === 0,
  noBezel.map((c) => c.id).join(','));

const noDial = CATALOG.cases.filter((item) =>
  !CATALOG.dials.some((d) => mountOf[d.family] === item.family && d.dia <= item.dialOpening + 0.3));
check('every case opening admits a dial of its footprint', noDial.length === 0, noDial.map((c) => c.id).join(','));

const noStrap = CATALOG.cases.filter((item) =>
  !CATALOG.straps.some((s) => Math.abs(s.lugWidth - item.lugWidth) <= 1));
check('every case has a strap for its lugs', noStrap.length === 0, noStrap.map((c) => c.id).join(','));

/* The per-part checks above hold each layer; this holds a case as a whole, which is what a new
 * case has to be on the day it is added: a movement of its footprint, a dial through its
 * opening, the crystal it seats, a hand set for that movement, a strap for its lugs and a crown
 * for its tube — and nothing in that set blocks. A case that only nearly works fails here. */
const caseBuild = (cs) => {
  const movement = CATALOG.movements.find((m) => (m.mount || m.family) === cs.family);
  const square = cs.shape === 'square';
  const dial = CATALOG.dials.find((d) => movement && d.family === movement.family &&
    !!d.shape === square && d.dia <= cs.dialOpening + 0.3);
  const crystal = CATALOG.crystals.find((c) => c.dia === cs.crystalDia && !!c.shape === square);
  const hands = CATALOG.hands.find((h) => movement && h.family === movement.family);
  const strap = CATALOG.straps.find((s) => Math.abs(s.lugWidth - cs.lugWidth) <= 1);
  const crown = CATALOG.crowns.find((c) => c.thread === cs.crownThread);
  return {
    movement: movement && movement.id,
    case: cs.id,
    dial: dial && dial.id,
    hands: hands && hands.id,
    crystal: crystal && crystal.id,
    crown: crown && crown.id,
    strap: strap && strap.id
  };
};
const unbuildable = CATALOG.cases
  .map((cs) => ({ cs, parts: caseBuild(cs) }))
  .map(({ cs, parts }) => ({ id: cs.id, blocked: blocking(parts), parts }))
  .filter((row) => row.blocked.length);
check('every case builds into a whole watch of its own family', unbuildable.length === 0,
  unbuildable.map((row) => row.id + ' [' + row.blocked.join(' / ') + ']').join(' | ') ||
    CATALOG.cases.length + ' cases');

/* ---------------- a part from a link keeps its own URL ---------------- */

const linkProbe = {
  id: 'cp_strap_probe', custom: true, name: 'Probe strap from a link', supplier: 'example-shop.com',
  price: 0, quote: true, lugWidth: 20, type: 'nato', color: '#5c6247',
  url: 'https://www.example-shop.com/straps/nato-20'
};
CATALOG.straps.push(linkProbe);
const probeLine = pricedList(stateFor({ strap: linkProbe.id }), false).lines
  .find((line) => line.cat === 'strap');
check('a part added from a link carries its listing into the parts list',
  !!probeLine && probeLine.url === linkProbe.url && probeLine.quote === true,
  probeLine && (probeLine.url + ' / quote=' + probeLine.quote));
CATALOG.straps = CATALOG.straps.filter((part) => part.id !== linkProbe.id);

/* ---------------- an installed font travels with the artwork ---------------- */

const FONT_DIAL = {
  name: 'Font Dial', family: 'nh35', dia: 28.5, date: 'date3', hideDate: false,
  subdials: null, gmtTrack: false, color: '#10141a', accent: '#dfe6ee', texture: 'matte',
  indices: 'applied', lume: 'C3', track: true, brand: 'AURORA', sub: 'AUTOMATIC',
  font: 'Georgia', fontEmbed: true, logo: null
};
const NH35 = CATALOG.movements.find((m) => m.id === 'nh35');

check('the two built-in font stacks stay generic',
  context.dialFontFamily('sans') === 'ui-sans-serif, system-ui' &&
  context.dialFontFamily('serif') === 'Georgia, Times, serif');
check('an installed family is quoted as one CSS family',
  context.dialFontFamily('Palatino Linotype') === "'Palatino Linotype', ui-sans-serif, system-ui",
  context.dialFontFamily('Palatino Linotype'));

const plainArtwork = context.dialExportSvg(FONT_DIAL, NH35);
check('the artwork names the installed font', /font-family="'Georgia'/.test(plainArtwork));
check('without embedding no face is carried', !/@font-face/.test(plainArtwork));

const dialChars = context.dialSvgChars(plainArtwork);
check('the lettering the dial sets is read out of the artwork',
  /[A-Z]/.test(dialChars) && dialChars.indexOf('1') !== -1 && dialChars.indexOf('<') === -1,
  dialChars.slice(0, 48));
check('an entity counts as the one character it draws',
  (() => {
    const chars = context.dialSvgChars('<svg><text>A &amp; B</text></svg>');
    return chars.indexOf('&') !== -1 && chars.indexOf('a') === -1 && chars.indexOf(';') === -1;
  })(), context.dialSvgChars('<svg><text>A &amp; B</text></svg>'));
check('markup inside a text element is not lettering',
  context.dialSvgChars('<svg><text><tspan font-size="2">12</tspan></text></svg>') === '12',
  context.dialSvgChars('<svg><text><tspan font-size="2">12</tspan></text></svg>'));

const embeddedArtwork = context.dialExportSvg(FONT_DIAL, NH35,
  { family: 'Georgia', data: 'AAABAAEA', format: 'truetype' });
check('the embedded face is carried in the SVG',
  /@font-face\{font-family:"Georgia";src:url\(data:font\/truetype;base64,AAABAAEA\) format\("truetype"\);\}/.test(embeddedArtwork),
  (embeddedArtwork.match(/@font-face[^}]*}/) || [''])[0].slice(0, 90));
check('the artwork says the font travels with it',
  /embedded in this file/.test(embeddedArtwork));

const fontSpec = context.dialSpecText(FONT_DIAL, NH35, null);
check('the maker spec names the font and that it is embedded',
  /Georgia/.test(fontSpec) && /installed font, embedded in the SVG/.test(fontSpec));

/* ---------------- number and text sizes ---------------- */

const sizeDesign = Object.assign({}, context.defaultDialDesign(), { numerals: 'arabic', layout: 'full' });
const sizePart = context.customDialPart(sizeDesign, NH35, null);
const sizeArt = context.dialFaceSvg(sizePart);
function fontSizeOf(svg, label) {
  const m = svg.match(new RegExp('<text[^>]*font-size="([0-9.]+)"[^>]*>' + label + '</text>'));
  return m ? Number(m[1]) : NaN;
}
check('number and text sizes start at 100% and keep the standard lettering',
  sizePart.numberSize === 100 && sizePart.textSize === 100 &&
    Math.abs(fontSizeOf(sizeArt, '12') - 3.3) < 0.001 &&
    Math.abs(fontSizeOf(sizeArt, 'AURORA') - 1.92) < 0.001,
  fontSizeOf(sizeArt, '12') + ' / ' + fontSizeOf(sizeArt, 'AURORA'));
const sizedPart = context.customDialPart(
  Object.assign({}, sizeDesign, { numberSize: 150, textSize: 125 }), NH35, null);
const sizedArt = context.dialFaceSvg(sizedPart);
check('number size and text size each resize their own lettering',
  Math.abs(fontSizeOf(sizedArt, '12') - 4.95) < 0.001 &&
    Math.abs(fontSizeOf(sizedArt, '1') - 4.35) < 0.01 &&
    Math.abs(fontSizeOf(sizedArt, 'AURORA') - 2.4) < 0.01 &&
    Math.abs(fontSizeOf(sizedArt, 'AUTOMATIC') - 1.51) < 0.01,
  [fontSizeOf(sizedArt, '12'), fontSizeOf(sizedArt, '1'), fontSizeOf(sizedArt, 'AURORA'), fontSizeOf(sizedArt, 'AUTOMATIC')].join(' / '));
check('sizes are held between 50% and 200%, and old designs read as 100%',
  context.dialSizeValue(10) === 50 && context.dialSizeValue(400) === 200 &&
    context.dialSizeValue(undefined) === 100 && context.dialSizeValue('bad') === 100);
const sizedSpec = context.dialSpecText(Object.assign({}, sizePart, { numberSize: 150, textSize: 125 }), NH35, null);
const sizedLines = sizedSpec.split('\n');
const numSizeLine = sizedLines.find((l) => l.indexOf('Number size') === 0) || '';
const textSizeLine = sizedLines.find((l) => l.indexOf('Text size') === 0) || '';
check('the maker spec states the number and text sizes',
  numSizeLine.indexOf('150% · 4.95 mm on 12, 3, 6 and 9 · 4.35 mm on other hours') !== -1 &&
    textSizeLine.indexOf('125% · 2.40 mm at 12 · 1.51 mm at 6') !== -1,
  numSizeLine + ' | ' + textSizeLine);
const standardLayoutNotes = context.dialLayoutNotes(sizePart).join('\n');
check('standard-size numerals add no overlap warning',
  !/Hour numerals at/.test(standardLayoutNotes), standardLayoutNotes);
const bigNumPart = context.customDialPart(
  Object.assign({}, sizeDesign, { numberSize: 150 }), NH35, null);
const bigNumNotes = context.dialLayoutNotes(bigNumPart).join('\n');
check('enlarged numerals warn when they overlap the kept batons',
  /Hour numerals at 150% overlap the applied batons at 12, 1, 2/.test(bigNumNotes), bigNumNotes);
const hugeNumPart = context.customDialPart(
  Object.assign({}, sizeDesign, { numberSize: 200 }), NH35, null);
const hugeNumNotes = context.dialLayoutNotes(hugeNumPart).join('\n');
check('enlarged numerals warn when they run into each other',
  /Hour numerals at 200% overlap each other/.test(hugeNumNotes), hugeNumNotes);
const noNumSpec = context.dialSpecText(Object.assign({}, sizePart, { numerals: 'none' }), NH35, null);
check('the spec leaves the number size off when no numerals are printed',
  !/Number size/.test(noNumSpec));
const noTextSpec = context.dialSpecText(Object.assign({}, sizePart, { brand: '', sub: '' }), NH35, null);
check('the spec leaves the text size off when both text lines are empty',
  !/Text size/.test(noTextSpec));

/* ---------------- engraved fields and a full-dial print ---------------- */

const PATTERN_DIAL = Object.assign({}, FONT_DIAL, { pattern: 'clous', patternSpacing: 4, patternDepth: 0.5, face: null });
const IMAGE_FACE = {
  data: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PHJlY3Qgd2lkdGg9IjEwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjYzM5Ii8+PC9zdmc+',
  name: 'face.svg', w: 10, h: 10
};

check('the designer offers the engine-turned fields',
  context.DIAL_PATTERNS.map((p) => p.v).join(',') === 'none,soleil,squarewave,vagues,clous,barleycorn,panier',
  context.DIAL_PATTERNS.map((p) => p.v).join(','));

['soleil', 'squarewave', 'vagues', 'clous', 'barleycorn', 'panier'].forEach((field) => {
  const art = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { pattern: field, patternSpacing: 2 }));
  check('the ' + field + ' field is cut to the dial and drawn twice, dark then lit',
    /clip-path="url\(#dialPatternClip\)"/.test(art) && (art.match(/<path d="/g) || []).length === 2 &&
      !/NaN|undefined/.test(art), art.length + ' bytes at 2 mm');
});

const wideField = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { patternSpacing: 2 }));
const tightField = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { patternSpacing: 6 }));
check('the spacing changes the field', wideField !== tightField);
check('the field stays a small part of the file', wideField.length < 120000, wideField.length + ' bytes');
check('the field sits under the markers and the lettering',
  wideField.indexOf('dialPatternClip') < wideField.lastIndexOf('AURORA'));
check('a plain dial carries no field',
  !/dialPatternClip/.test(context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { pattern: 'none' }))));
const squareWaveField = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL,
  { pattern: 'squarewave', shape: 'square', track: true }));
check('the square wave sunburst frames its inner square in a 60-minute rail track',
  /dialSquareWaveClip/.test(squareWaveField) &&
    (squareWaveField.match(/<line /g) || []).length === 60 &&
    !/<line x1="0" y1="-/.test(squareWaveField),
  (squareWaveField.match(/<line /g) || []).length + ' rail ticks');

const printedDial = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL,
  { texture: 'sunray', pattern: 'clous', face: IMAGE_FACE }));
check('a full-dial print covers the circle, cropped rather than letterboxed',
  /clip-path="url\(#dialFaceClip\)"/.test(printedDial) &&
    /<image [^>]*preserveAspectRatio="xMidYMid slice"/.test(printedDial) &&
    printedDial.indexOf(IMAGE_FACE.data) !== -1);
check('the print is drawn under the markers and the lettering',
  printedDial.indexOf('<image') < printedDial.lastIndexOf('AURORA'));
check('an image switches the field and the brushed grain off',
  !/dialPatternClip/.test(printedDial) && !/stroke-opacity=".035"/.test(printedDial));

/* Framing the print: zoom about the centre, then shift, never far enough to uncover
 * the dial. The image square grows with the zoom, so its size is the dial's diameter
 * times the zoom and its corner sits half a square back from the shifted centre. */
const printTag = (svg) => (svg.match(/<image [^>]*>/) || [''])[0];
const printAttr = (svg, name) => {
  const m = printTag(svg).match(new RegExp(name + '="(-?[0-9.]+)"'));
  return m ? Number(m[1]) : NaN;
};
const DIAL_RADIUS = Number((printedDial.match(/dialFaceClip"><circle r="([0-9.]+)"/) || [0, 0])[1]);
const near = (a, b) => Math.abs(a - b) < 0.01;

check('a print at rest covers the dial square exactly',
  near(printAttr(printedDial, 'width'), DIAL_RADIUS * 2) &&
    near(printAttr(printedDial, 'x'), -DIAL_RADIUS) && near(printAttr(printedDial, 'y'), -DIAL_RADIUS),
  printTag(printedDial));

const ZOOMED_FACE = Object.assign({}, IMAGE_FACE, { zoom: 1.6, x: 20, y: -10 });
const zoomedPrint = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { face: ZOOMED_FACE }));
check('zooming scales the print up about the dial centre',
  near(printAttr(zoomedPrint, 'width'), DIAL_RADIUS * 3.2) &&
    near(printAttr(zoomedPrint, 'x'), DIAL_RADIUS * 0.2 - DIAL_RADIUS * 1.6),
  printTag(zoomedPrint));
check('the shift moves the print over the dial',
  near(printAttr(zoomedPrint, 'y'), -DIAL_RADIUS * 0.1 - DIAL_RADIUS * 1.6));

const shovedPrint = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL,
  { face: Object.assign({}, IMAGE_FACE, { zoom: 1.4, x: 400, y: -400 }) }));
check('the shift stops where the print would uncover the dial',
  near(printAttr(shovedPrint, 'x'), -DIAL_RADIUS) &&
    printAttr(shovedPrint, 'x') + printAttr(shovedPrint, 'width') > DIAL_RADIUS &&
    printAttr(shovedPrint, 'y') < -DIAL_RADIUS &&
    near(printAttr(shovedPrint, 'y') + printAttr(shovedPrint, 'height'), DIAL_RADIUS),
  printTag(shovedPrint));
check('a zoom past 300% is held to it',
  near(printAttr(context.dialFaceSvg(Object.assign({}, PATTERN_DIAL,
    { face: Object.assign({}, IMAGE_FACE, { zoom: 9 }) })), 'width'), DIAL_RADIUS * 6));

/* Zooming out below 100% insets the print at the dial centre, with the base colour around it.
 * Shift has no room there, so a stored shift is pulled back to the centre. */
const SHRUNK_FACE = Object.assign({}, IMAGE_FACE, { zoom: 0.5, x: 40, y: -40 });
const shrunkPrint = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { face: SHRUNK_FACE }));
check('zooming out below 100% shrinks the print to an inset square about the centre',
  near(printAttr(shrunkPrint, 'width'), DIAL_RADIUS) &&
    near(printAttr(shrunkPrint, 'height'), DIAL_RADIUS) &&
    near(printAttr(shrunkPrint, 'x'), -DIAL_RADIUS * 0.5) &&
    near(printAttr(shrunkPrint, 'y'), -DIAL_RADIUS * 0.5),
  printTag(shrunkPrint));
check('a shrunk print has no shift room and is pulled back to the centre',
  context.dialFaceCropText({ dia: DIAL_RADIUS * 2, face: SHRUNK_FACE }) === 'Zoom 50% · centred');
check('a zoom below 25% is held to 25%',
  near(printAttr(context.dialFaceSvg(Object.assign({}, PATTERN_DIAL,
    { face: Object.assign({}, IMAGE_FACE, { zoom: 0.05 }) })), 'width'), DIAL_RADIUS * 0.5));
const shrunkSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '', face: SHRUNK_FACE }), NH35, null);
check('the maker spec says the print is inset, not full-dial, when zoomed out',
  /Surface \.+ Inset UV print at 50% · face\.svg \(embedded\)/.test(shrunkSpec) &&
    /Print crop \.+ Zoom 50% · centred/.test(shrunkSpec),
  (shrunkSpec.match(/Surface .*/) || [''])[0]);
const shrunkPart = context.customDialPart(Object.assign({}, PATTERN_DIAL, { face: SHRUNK_FACE }), NH35);
check('the part carries a shrunk zoom into the sheet and the save',
  !!shrunkPart.face && shrunkPart.face.zoom === 0.5);

const patternSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '' }), NH35, null);
check('the maker spec names the field and its spacing',
  /Surface \.+ Clous de Paris \(hobnail\) · 4\.0 mm spacing/.test(patternSpec),
  (patternSpec.match(/Surface .*/) || [''])[0]);
const printSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '', face: IMAGE_FACE }), NH35, null);
check('the maker spec says the face is an embedded UV print',
  /Surface \.+ Full-dial UV print · face\.svg \(embedded\)/.test(printSpec) && /UV-printed image/.test(printSpec));
const cropSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '', face: ZOOMED_FACE }), NH35, null);
check('the maker spec says how the print is cropped',
  /Print crop \.+ Zoom 160% · shifted \+20% \/ -10% of the radius/.test(cropSpec),
  (cropSpec.match(/Print crop .*/) || [''])[0]);
const centredSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '', face: IMAGE_FACE }), NH35, null);
check('a print at rest is reported as centred', /Print crop \.+ Zoom 100% · centred/.test(centredSpec));
const framedPart = context.customDialPart(Object.assign({}, PATTERN_DIAL, { face: ZOOMED_FACE }), NH35);
check('the part carries the framing into the sheet and the save',
  !!framedPart.face && framedPart.face.zoom === 1.6 && framedPart.face.x === 20 && framedPart.face.y === -10);

const plainSpec = context.dialSpecText(Object.assign({}, PATTERN_DIAL, { id: '', pattern: 'none' }), NH35, null);
check('a plain dial says so', /Surface \.+ Plain colour/.test(plainSpec), (plainSpec.match(/Surface .*/) || [''])[0]);

const carried = context.customDialPart(Object.assign({}, PATTERN_DIAL, { face: IMAGE_FACE }), NH35);
check('the part carries the field and the image into the sheet and the save',
  carried.pattern === 'clous' && !!carried.face && carried.face.name === 'face.svg');

/* ---------------- marker layouts: numerals on some positions only ---------------- */

const layoutSlots = (layout, numerals) =>
  context.dialMarkerSlots(layout, numerals).map((s) => s || '-').join(',');

check('the 3-6-9-12 preset puts numerals on the quarters',
  layoutSlots('quarter', 'arabic') === 'arabic,-,-,arabic,-,-,arabic,-,-,arabic,-,-',
  layoutSlots('quarter', 'arabic'));
check('the 3-6-9 preset leaves the 12 to the lettering',
  layoutSlots('explorer', 'arabic') === '-,-,-,arabic,-,-,arabic,-,-,arabic,-,-',
  layoutSlots('explorer', 'arabic'));
check('the even preset numbers six positions',
  layoutSlots('even', 'arabic').split(',').filter((s) => s !== '-').length === 6,
  layoutSlots('even', 'arabic'));
check('12-and-6 and 12-only pick their positions',
  layoutSlots('six12', 'roman') === 'roman,-,-,-,-,-,roman,-,-,-,-,-' &&
    layoutSlots('twelve', 'roman') === 'roman,-,-,-,-,-,-,-,-,-,-,-',
  layoutSlots('six12', 'roman') + ' / ' + layoutSlots('twelve', 'roman'));
check('the California preset mixes Roman, Arabic, batons and a triangle',
  layoutSlots('california', 'arabic') ===
    'triangle,roman,roman,baton,arabic,arabic,baton,arabic,arabic,baton,roman,roman',
  layoutSlots('california', 'arabic'));
check('numerals off leaves every position to the marker style',
  context.dialMarkerSlots('explorer', 'none').every((s) => s === null));
check('the Number layout offers None last',
  context.DIAL_LAYOUTS.map((row) => row.v).join(',') ===
    'full,quarter,explorer,even,six12,twelve,california,none' &&
    context.DIAL_LAYOUTS[7].label === 'None',
  context.DIAL_LAYOUTS.map((row) => row.v).join(','));
check('layout None clears every numeral even when Arabic or Roman is chosen',
  context.dialMarkerSlots('none', 'arabic').every((s) => s === null) &&
    context.dialMarkerSlots('none', 'roman').every((s) => s === null) &&
    context.dialMarkerSlots('none', 'none').every((s) => s === null));

const markerDial = (over) => context.dialFaceSvg(Object.assign({}, FONT_DIAL,
  { date: 'none', indices: 'applied', numerals: 'arabic', layout: 'explorer', pattern: 'none', face: null }, over));
const explorerArt = markerDial({});
check('3-6-9 reaches the artwork, and the 12 is not numbered',
  />3<\/text>/.test(explorerArt) && />6<\/text>/.test(explorerArt) &&
    />9<\/text>/.test(explorerArt) && !/>12<\/text>/.test(explorerArt));
check('the quarters layout adds the 12 to the numerals',
  />12<\/text>/.test(markerDial({ layout: 'quarter' })) &&
    !/>3<\/text>/.test(context.dialFaceSvg(Object.assign({}, FONT_DIAL,
      { date: 'none', indices: 'applied', numerals: 'none', layout: 'quarter' }))));
const batonRects = (svg) => (svg.match(/<rect [^>]*rx="0.14" fill="#dfe6ee"/g) || []).length;
const noneLayoutArt = markerDial({ layout: 'none' });
const noneLayoutPart = context.customDialPart(Object.assign({}, FONT_DIAL,
  { date: 'none', indices: 'applied', numerals: 'arabic', layout: 'none' }), NH35);
check('layout None clears the hour numerals but keeps the batons and the minute track',
  !/>12<\/text>/.test(noneLayoutArt) && !/>3<\/text>/.test(noneLayoutArt) &&
    !/>11<\/text>/.test(noneLayoutArt) && batonRects(noneLayoutArt) === 12 &&
    (noneLayoutArt.match(/<line /g) || []).length === 60,
  batonRects(noneLayoutArt) + ' batons, ' +
    (noneLayoutArt.match(/<line /g) || []).length + ' track lines');
check('layout None keeps the 24-hour track numbers when the track is on', (() => {
  const gmt = markerDial({ layout: 'none', gmtTrack: true });
  return />24<\/text>/.test(gmt) && />18<\/text>/.test(gmt) &&
    />12<\/text>/.test(gmt) && />6<\/text>/.test(gmt) &&
    !/>11<\/text>/.test(gmt) && !/>5<\/text>/.test(gmt);
})(), '24-hour track numbers');
const noneLayoutSpec = context.dialSpecText(noneLayoutPart, NH35, null);
check('layout None is written into the save and the maker spec',
  noneLayoutPart.layout === 'none' &&
    /Markers \.+ Applied batons · no numerals/.test(noneLayoutSpec),
  (noneLayoutSpec.match(/Markers .*/) || [''])[0]);
check('a dial saved in the old format still numbers every position',
  />12<\/text>/.test(context.dialFaceSvg(Object.assign({}, FONT_DIAL,
    { date: 'none', indices: 'arabic', numerals: undefined, layout: undefined }))));
/* Catalogue dials come with their numerals already printed on them, so the artwork carries
 * the hour numerals as outline paths. Custom dials keep their chosen font as live text. */
const printedDials = CATALOG.dials.filter((d) => d.indices === 'roman' || d.indices === 'arabic');
const printedRomanArt = context.dialFaceSvg(CATALOG.dials.find((d) => d.id === 'd_roman_cream'));
const printedArabicArt = context.dialFaceSvg(CATALOG.dials.find((d) => d.id === 'd_charcoal_arabic'));
check('catalogue dials with printed numerals draw them as artwork, not as font text',
  printedDials.length >= 9 && printedDials.every((d) => {
    const art = context.dialFaceSvg(d);
    if (d.blgKit === 'roman') {
      return (art.match(/data-blg-roman=/g) || []).length === 6 &&
        (art.match(/data-blg-baton=/g) || []).length === 5 &&
        !/>XII<\/text>/.test(art) && !/>IX<\/text>/.test(art);
    }
    if (d.blgKit === 'ronda') {
      return (art.match(/data-blg-ronda-numeral=/g) || []).length === 8 &&
        !/>XII<\/text>/.test(art) && !/>IX<\/text>/.test(art);
    }
    const baked = (art.match(/<g transform="translate\([^)]*\) scale\([0-9.]+\) translate\(0 (350|355\.5)\)" fill="[^"]+"><path /g) || []).length;
    return baked >= 10 && !/>XII<\/text>/.test(art) && !/>11<\/text>/.test(art) && !/>III<\/text>/.test(art);
  }),
  printedDials.map((d) => d.id + ':' + ((context.dialFaceSvg(d).match(/translate\(0 (?:350|355\.5)\)/g) || []).length)).join(' '));
const explorerDial = CATALOG.dials.find((d) => d.id === 'd_exp_369');
const explorerDialArt = context.dialFaceSvg(explorerDial);
const explorerDialBaked = (explorerDialArt.match(/<g transform="translate\([^)]*\) scale\([0-9.]+\) translate\(0 355\.5\)" fill="[^"]+"><path /g) || []).length;
check('the Explorer 3-6-9 catalogue dial prints only 3, 6 and 9 as artwork with batons between',
  explorerDial.layout === 'explorer' && explorerDial.numerals === 'arabic' &&
    explorerDial.indices === 'printed' && explorerDialBaked === 3 &&
    explorerDialArt.indexOf('>12</text>') === -1,
  explorerDial.indices + ' / ' + explorerDial.layout + ' / ' + explorerDialBaked + ' baked numerals');
check('catalogue Roman and Arabic numerals carry their outline glyphs',
  /translate\(0 350\)" fill="#2a2f36"><path /.test(printedRomanArt) &&
    /translate\(0 355\.5\)" fill="#e6e0cd"><path /.test(printedArabicArt));
check('custom dials still set their numerals as live font text',
  />12<\/text>/.test(sizeArt) && !/translate\(0 355\.5\)/.test(sizeArt));
const fullAppliedArt = markerDial({ layout: 'full' });
check('numerals at every position keep the applied batons on the outer ring',
  batonRects(fullAppliedArt) === 12 &&
    />12<\/text>/.test(fullAppliedArt) && />3<\/text>/.test(fullAppliedArt) &&
    />11<\/text>/.test(fullAppliedArt),
  batonRects(fullAppliedArt) + ' batons');
check('the every-position label says the applied batons are kept',
  /Markers \.+ Arabic numerals at every position · applied batons kept/.test(
    context.dialSpecText(context.customDialPart(Object.assign({}, FONT_DIAL,
      { numerals: 'arabic', layout: 'full' }), NH35), NH35, null)),
  (context.dialSpecText(context.customDialPart(Object.assign({}, FONT_DIAL,
    { numerals: 'arabic', layout: 'full' }), NH35), NH35, null).match(/Markers .*/) || [''])[0]);
const quarterAppliedArt = markerDial({ layout: 'quarter' });
check('other number layouts keep applied batons only between the numerals',
  batonRects(quarterAppliedArt) === 8 &&
    />12<\/text>/.test(quarterAppliedArt), batonRects(quarterAppliedArt) + ' batons');
check('California prints Roman across the top and Arabic across the bottom',
  />XI<\/text>/.test(markerDial({ layout: 'california' })) &&
    />4<\/text>/.test(markerDial({ layout: 'california' })) &&
    !/>III<\/text>/.test(markerDial({ layout: 'california' })) &&
    /<polygon points="0,-/.test(markerDial({ layout: 'california' })));

const markerPart = context.customDialPart(Object.assign({}, FONT_DIAL,
  { numerals: 'roman', layout: 'quarter' }), NH35);
check('the part carries the numerals and the layout into the save',
  markerPart.numerals === 'roman' && markerPart.layout === 'quarter');
const markerSpec = context.dialSpecText(markerPart, NH35, null);
check("the maker spec spells out the marker layout",
  /Markers \.+ Roman numerals at 3, 6, 9 and 12 · applied batons between/.test(markerSpec),
  (markerSpec.match(/Markers .*/) || [''])[0]);
const californiaSpec = context.dialSpecText(context.customDialPart(Object.assign({}, FONT_DIAL,
  { layout: 'california' }), NH35), NH35, null);
check('the spec describes a California dial in full',
  /Markers \.+ California · Roman 10–2, Arabic 4–8, batons at 3, 6, 9, triangle at 12/.test(californiaSpec));

/* ---------------- a date window at 6 ---------------- */

const sixPart = context.customDialPart(Object.assign({}, FONT_DIAL,
  { datePos: '6', showDate: true }), NH35);
check("a dial asked for a 6 o'clock window is cut for one", sixPart.date === 'date6', sixPart.date);
const sixArt = context.dialFaceSvg(sixPart);
check('the window is drawn below the centre', /<rect x="-1.7" y="[0-9]/.test(sixArt),
  (sixArt.match(/<rect x="-1.7[^>]*>/) || [''])[0].slice(0, 60));
const sixMarked = context.dialFaceSvg(Object.assign({}, sixPart,
  { numerals: 'arabic', layout: 'explorer' }));
check('the 6 marker steps aside for the window, the 3 and 9 stay',
  !/>6<\/text>/.test(sixMarked) && />3<\/text>/.test(sixMarked) && />9<\/text>/.test(sixMarked));
const sixSpec = context.dialSpecText(sixPart, NH35, null);
check('the maker spec says the window needs a date-wheel overlay',
  /Date window \.+ At 6 o'clock \(date-wheel overlay\)/.test(sixSpec),
  (sixSpec.match(/Date window .*/) || [''])[0]);
check('the spec lists the 6 aperture and the overlay it needs',
  /Date aperture \.+ 6 o'clock — date-wheel overlay/.test(sixSpec),
  (sixSpec.match(/Date aperture .*/) || [''])[0]);
const sixFit = compat('dial', sixPart, stateFor({ movement: 'nh35' }));
check("a 6 o'clock dial warns about the date-wheel overlay rather than blocking",
  sixFit.level === 'warn' && /overlay/.test(sixFit.msg || ''), sixFit.msg);

/* A window takes its hour position away from the markers, whatever the number layout: the
 * NH36 day-date window is at 3 like a date window, and the 4:30 window sits between 4 and 5. */
check('a date window clears its own hour position for markers',
  context.dialDateSlot({ date: 'date3' }) === 3 && context.dialDateSlot({ date: 'daydate3' }) === 3 &&
    context.dialDateSlot({ date: 'date6' }) === 6 && context.dialDateSlot({ date: 'date430' }) === -1 &&
    context.dialDateSlot({ date: 'none' }) === -1);
const dayDateArt = context.dialFaceSvg(context.customDialPart(
  Object.assign({}, context.defaultDialDesign(), { numerals: 'arabic', layout: 'full' }),
  CATALOG.movements.find((m) => m.id === 'nh36'), null));
check('the 3 steps aside for the NH36 day-date window even when every position is numbered',
  />12<\/text>/.test(dayDateArt) && />2<\/text>/.test(dayDateArt) && />4<\/text>/.test(dayDateArt) &&
    !/>3<\/text>/.test(dayDateArt) && />TUE<\/text>/.test(dayDateArt),
  [...dayDateArt.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]).join(' '));
const fourThirtyArt = context.dialFaceSvg(context.customDialPart(
  Object.assign({}, context.defaultDialDesign(), { numerals: 'arabic', layout: 'full' }),
  CATALOG.movements.find((m) => m.id === 'vk63'), null));
check('the 4:30 window takes no hour position, so 4 and 5 stay on an every-position VK63 dial',
  />4<\/text>/.test(fourThirtyArt) && />5<\/text>/.test(fourThirtyArt) && !/>3<\/text>/.test(fourThirtyArt),
  '4 and 5 stay; 3 sits under its register');

/* A register disc sits on top of the field, so a numeral or marker under it would be half
 * hidden. The designer leaves those hour positions off: 3, 6 and 9 on the VK63's 3-6-9 face,
 * 3 and 9 on the ST1901's two registers, and nothing on the 7750's smaller 6-9-12 discs. */
const numberedFor = (mvId, changes) => context.customDialPart(
  Object.assign({}, context.defaultDialDesign(), { numerals: 'arabic', layout: 'full' }, changes || {}),
  CATALOG.movements.find((m) => m.id === mvId), null);
const vkNumberPart = numberedFor('vk63');
const vkNumberArt = context.dialFaceSvg(vkNumberPart);
check('a 3-6-9 register takes off the hour numbers it covers',
  !/>3<\/text>/.test(vkNumberArt) && !/>6<\/text>/.test(vkNumberArt) && !/>9<\/text>/.test(vkNumberArt) &&
    />12<\/text>/.test(vkNumberArt) && />4<\/text>/.test(vkNumberArt),
  [...vkNumberArt.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]).join(' '));
const stNumberArt = context.dialFaceSvg(numberedFor('st1901'));
check('the ST1901 two-register face drops only its 3 and 9 numerals',
  !/>3<\/text>/.test(stNumberArt) && !/>9<\/text>/.test(stNumberArt) &&
    />12<\/text>/.test(stNumberArt) && />6<\/text>/.test(stNumberArt),
  [...stNumberArt.matchAll(/<text[^>]*>([^<]+)<\/text>/g)].map((m) => m[1]).join(' '));
const w7750NumberArt = context.dialFaceSvg(numberedFor('m7750'));
check('the smaller 6-9-12 registers leave every hour number alone',
  />12<\/text>/.test(w7750NumberArt) && />6<\/text>/.test(w7750NumberArt) && />9<\/text>/.test(w7750NumberArt));
check('only the positions a register covers are marked hidden',
  context.dialIndexHidden(vkNumberPart)[3] && context.dialIndexHidden(vkNumberPart)[6] &&
    context.dialIndexHidden(vkNumberPart)[9] && !context.dialIndexHidden(vkNumberPart)[0] &&
    !context.dialIndexHidden(vkNumberPart)[4] && context.dialIndexHidden(numberedFor('st1901'))[3] &&
    context.dialIndexHidden(numberedFor('st1901'))[9] && !context.dialIndexHidden(numberedFor('st1901'))[6] &&
    context.dialIndexHidden(numberedFor('m7750')).every((v) => !v));
/* dialIndexShape is the one diagram of each hour marker: the drawing, the layout markers and
 * the register coverage check must all read it, so a shape cannot drift between them. */
const realIndexShape = context.dialIndexShape;
let shapeSeen = [];
context.dialIndexShape = function (dl, i, rim, st) {
  shapeSeen.push(i);
  return realIndexShape(dl, i, rim, st);
};
let shapeUse;
try {
  const shapeCalls = (fn) => {
    shapeSeen = [];
    fn();
    const seen = shapeSeen.slice();
    return { count: seen.length,
      hours: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((h) => seen.indexOf(h) !== -1) };
  };
  shapeUse = {
    hidden: shapeCalls(() => context.dialIndexHidden(vkNumberPart)),
    svg: shapeCalls(() => context.dialIndexSvg(vkNumberPart, vkNumberPart.dia / 2)),
    layout: shapeCalls(() => context.dialLayoutMarkers(vkNumberPart))
  };
} finally {
  context.dialIndexShape = realIndexShape;
}
check('the marker drawing, layout and register check read one shared shape',
  shapeUse.hidden.hours && shapeUse.svg.hours && shapeUse.layout.hours &&
    shapeUse.hidden.count >= 12 && shapeUse.svg.count >= 12 && shapeUse.layout.count >= 12,
  'hidden ' + shapeUse.hidden.count + ', svg ' + shapeUse.svg.count + ', layout ' + shapeUse.layout.count);
check('the maker spec says where the registers leave markers off',
  /Markers \.+ Arabic numerals at every position · applied batons kept · left off where the registers cover 3, 6 and 9/.test(
    context.dialSpecText(vkNumberPart, CATALOG.movements.find((m) => m.id === 'vk63'), null)),
  (context.dialSpecText(vkNumberPart, CATALOG.movements.find((m) => m.id === 'vk63'), null)
    .match(/Markers .*/) || [''])[0]);

/* The date window belongs to the movement: a design cut for one movement shows the window the
 * next movement has, and only the Hide date window box turns it off. */
const movedDayDate = context.customDialPart({ showDate: false }, CATALOG.movements.find((m) => m.id === 'nh36'), null);
check('a design cut for another movement shows the window the new movement has',
  movedDayDate.date === 'daydate3' && /TUE/.test(context.dialFaceSvg(movedDayDate)), movedDayDate.date);
const hiddenDate = context.customDialPart({ dateHidden: true }, NH35, null);
check('the Hide date window box cuts the window and hides the wheel',
  hiddenDate.date === 'none' && hiddenDate.hideDate === true &&
    /None \(date wheel hidden\)/.test(context.dialSpecText(hiddenDate, NH35, null)), hiddenDate.date);
const noDateSeed = context.dialDesignFromCatalogue(CATALOG.dials.find((d) => d.id === 'd_node'), null);
check('a design started from a no-date catalogue dial keeps the movement date window',
  noDateSeed.dateHidden === false &&
    context.customDialPart(noDateSeed, NH35, null).date === 'date3' &&
    context.customDialPart(noDateSeed, CATALOG.movements.find((m) => m.id === 'nh36'), null).date === 'daydate3');

/* ---------------- undo and redo for the dial designers ---------------- */

/* `dialHistory` keeps the snapshots the desktop and tablet designers hand it before a change.
 * A keyed run inside the coalesce window is one step, so typing or dragging a slider does not
 * leave a step per key, and any new change drops the redo path. */
const history = context.dialHistory(3, 800);
history.before({ v: 1 }, null, 1000);
history.before({ v: 2 }, null, 2000);
check('the designer history walks back and forward through changes',
  history.canUndo() && !history.canRedo() &&
    history.undo({ v: 3 }).v === 2 && history.canRedo() &&
    history.redo({ v: 2 }).v === 3 && !history.canRedo(),
  JSON.stringify({ undo: history.canUndo(), redo: history.canRedo() }));

const typedHistory = context.dialHistory(10, 800);
typedHistory.before({ name: '' }, 'field:name', 1000);
typedHistory.before({ name: 'A' }, 'field:name', 1300);
typedHistory.before({ name: 'Au' }, 'field:name', 2200);
const typedBack = typedHistory.undo({ name: 'Aur' });
const typedFurther = typedHistory.undo(typedBack);
check('a run of typing with one key is one undo step',
  typedBack.name === 'Au' && typedFurther.name === '' && !typedHistory.canUndo(),
  JSON.stringify([typedBack, typedFurther]));

const branchHistory = context.dialHistory(5, 0);
branchHistory.before({ v: 1 }, null, 1000);
branchHistory.before({ v: 2 }, null, 2000);
const branchBack = branchHistory.undo({ v: 3 });
branchHistory.before({ v: 9 }, null, 3000);
check('a new change after Undo clears the redo path',
  branchBack.v === 2 && !branchHistory.canRedo() && branchHistory.redo({ v: 9 }) === null);

const smallHistory = context.dialHistory(2, 0);
smallHistory.before({ v: 1 }, null, 1000);
smallHistory.before({ v: 2 }, null, 2000);
smallHistory.before({ v: 3 }, null, 3000);
const keptBack = smallHistory.undo({ v: 4 });
const keptOlder = smallHistory.undo(keptBack);
smallHistory.clear();
check('the history keeps only the newest steps, and clear resets it',
  keptBack.v === 3 && keptOlder.v === 2 && !smallHistory.canUndo() && !smallHistory.canRedo(),
  JSON.stringify([keptBack, keptOlder]));
const threeFit = compat('dial', context.customDialPart(Object.assign({}, FONT_DIAL,
  { datePos: '3' }), NH35), stateFor({ movement: 'nh35' }));
check('a 3 o\'clock dial is not burdened with the same warning',
  threeFit.level !== 'warn' || !/overlay/.test(threeFit.msg || ''), threeFit.msg);

/* ---------------- the chapter ring presses into the crystal seat ---------------- */

const ringOf = (id) => CATALOG.chapters.find((ring) => ring.id === id);
const ringFits = (id, parts) => compat('chapter', ringOf(id),
  stateFor(Object.assign({ case: 'c40diver', dial: 'd_black_sun' }, parts)));

check('a ring that matches the crystal seat fits on the diver case',
  ringFits('ch_31_min').level === 'ok', ringFits('ch_31_min').msg);
check('a 30 mm ring is blocked by a 31.5 mm seat',
  ringFits('ch_30_min').level === 'block', ringFits('ch_30_min').msg);
check('a ring 0.2 mm off the seat only warns',
  compat('chapter', Object.assign({}, ringOf('ch_31_min'), { od: 31.3 }),
    stateFor({ case: 'c40diver', dial: 'd_black_sun' })).level === 'warn');
check('a ring that would eat into the dial print is blocked',
  compat('chapter', Object.assign({}, ringOf('ch_31_min'), { inner: 26.0 }),
    stateFor({ case: 'c40diver', dial: 'd_black_sun' })).level === 'block',
  compat('chapter', Object.assign({}, ringOf('ch_31_min'), { inner: 26.0 }),
    stateFor({ case: 'c40diver', dial: 'd_black_sun' })).msg);
check('a ring that leaves daylight round the dial warns',
  compat('chapter', Object.assign({}, ringOf('ch_31_min'), { inner: 30.0 }),
    stateFor({ case: 'c40diver', dial: 'd_black_sun' })).level === 'warn');
check('a 24-hour ring wants a GMT hand',
  compat('chapter', ringOf('ch_33_24h'), stateFor({ case: 'c42pilot', movement: 'nh35' })).level === 'warn' &&
    compat('chapter', ringOf('ch_33_24h'), stateFor({ case: 'c42pilot', movement: 'nh34' })).level === 'ok');
check('the ring is priced into the parts list',
  pricedList(stateFor({ chapter: 'ch_31_min' }), false).lines
    .find((line) => line.cat === 'chapter').price === 18);
/* The insert clips into the bezel above the glass and the ring sits under it, so the two meet at
 * one number: the insert's opening. A ring whose scale starts inside that opening is covered by
 * the insert's lip — the ring is bought and never seen. */
const ringWithInsert = (ring, bezel) => compat('chapter', ring,
  stateFor({ case: 'c40diver', dial: 'd_black_sun', chapter: 'ch_31_min', bezel }));
check('an insert whose opening sits inside the ring scale is a stop',
  ringWithInsert(Object.assign({}, ringOf('ch_31_min'), { inner: 31.0 }), 'b_dive_black').level === 'block',
  ringWithInsert(Object.assign({}, ringOf('ch_31_min'), { inner: 31.0 }), 'b_dive_black').msg);
check('an insert that leaves a sliver of the ring warns',
  ringWithInsert(Object.assign({}, ringOf('ch_31_min'), { inner: 30.0 }), 'b_dive_black').level === 'warn',
  ringWithInsert(Object.assign({}, ringOf('ch_31_min'), { inner: 30.0 }), 'b_dive_black').msg);
check('a dive insert leaves the ring scale on show',
  ringFits('ch_31_min', { bezel: 'b_dive_black' }).level === 'ok',
  ringFits('ch_31_min', { bezel: 'b_dive_black' }).msg);
/* Every insert the catalogue sells has to live with the rings its own case can take: no pairing
 * the tray can build may be a stop. */
const ringPairs = [];
for (const cs of CATALOG.cases.filter((c) => c.bezelRecess)) {
  for (const ins of CATALOG.bezels.filter((b) => b.opening && Math.abs(b.outer - cs.bezelRecess) < 0.01)) {
    for (const ring of CATALOG.chapters.filter((r) => Math.abs(r.od - cs.crystalDia) <= 0.4)) {
      ringPairs.push({ cs, ins, ring });
    }
  }
}
const ringBlocked = ringPairs.filter(({ cs, ins, ring }) =>
  compat('chapter', ring, stateFor({ case: cs.id, chapter: ring.id, bezel: ins.id })).level === 'block');
check('no catalogue insert hides the ring its case can take',
  ringBlocked.length === 0,
  ringBlocked.map(({ cs, ins, ring }) => cs.id + ' + ' + ins.id + ' + ' + ring.id).join(', ') ||
    ringPairs.length + ' pairings');
/* A square case's rehaut is cut square with its crystal, so it is the round cases that
 * carry a circular chapter ring. */
const ringCases = CATALOG.cases.filter((item) => (item.shape || 'round') !== 'square');
check('every round case has a chapter ring that seats in it',
  ringCases.every((item) => CATALOG.chapters.some((ring) =>
    compat('chapter', ring, stateFor({ case: item.id })).level !== 'block')),
  ringCases.filter((item) => !CATALOG.chapters.some((ring) =>
    compat('chapter', ring, stateFor({ case: item.id })).level !== 'block')).map((c) => c.id).join(','));

/* ---------------- every strap names the drawing it gets ---------------- */

check('every strap declares the drawing it gets',
  CATALOG.straps.every((strap) => !!(strap.look || strap.weave)),
  CATALOG.straps.filter((strap) => !strap.look && !strap.weave).map((strap) => strap.id).join(','));
check('the catalogue sells thirteen different strap drawings',
  new Set(CATALOG.straps.map((strap) => strap.weave || strap.look)).size === 13,
  [...new Set(CATALOG.straps.map((strap) => strap.weave || strap.look))].join(','));
check('every strap declares a taper no wider than its lugs, a thickness and how it fixes',
  CATALOG.straps.every((strap) => strap.buckleWidth > 0 && strap.buckleWidth <= strap.lugWidth &&
    strap.thickness > 0 && typeof strap.quickRelease === 'boolean'),
  CATALOG.straps.filter((strap) => !(strap.buckleWidth > 0 && strap.buckleWidth <= strap.lugWidth &&
    strap.thickness > 0 && typeof strap.quickRelease === 'boolean')).map((strap) => strap.id).join(','));

const strapLine = (id) => pricedList(stateFor({ strap: id }), false).lines
  .find((line) => line.cat === 'strap');
check('the parts list carries the taper and thickness in words',
  strapLine('s_leather_black').detail === '20 → 18 mm · 2.4 mm thick',
  strapLine('s_leather_black').detail);
check('a straight strap is not described as tapering',
  strapLine('s_nato').detail === '20 mm · 1.4 mm thick', strapLine('s_nato').detail);
check('a quick-release strap says so in the parts list',
  strapLine('s_rubber').detail.indexOf('quick release') !== -1, strapLine('s_rubber').detail);

/* ---------------- hand stack clearance ---------------- */

const handClearance = context.handClearance;
const roomy = stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_flat' });
const slim = stateFor({ movement: 'm9015', case: 'c39miyota', dial: 'd_miyota_blue', hands: 'h_miyota', crystal: 'x_sapph_306' });
check('a roomy case is not warned about its hand stack',
  handClearance(roomy).warn === false, handClearance(roomy).mm + ' mm free');
check('a slim case warns that the published stack does not clear',
  handClearance(slim).warn === true && handClearance(slim).mm < 0, handClearance(slim).mm + ' mm free');
check('the warning says the hand would sit in the crystal',
  /sit in the crystal/.test(handClearance(slim).msg), handClearance(slim).msg.slice(0, 40));
check('nothing is measured until the bench has a crystal',
  handClearance(stateFor({ movement: 'nh35', case: 'c40diver', hands: 'h_baton' })) === null);
check('the stacks are the maker figures, and the hand sets claim none of their own',
  CATALOG.movements.every((m) => m.reference || (m.stack > 0 && m.stack < 3)) &&
    CATALOG.hands.every((h) => h.stack === undefined),
  CATALOG.movements.filter((m) => !m.reference).map((m) => m.id + '=' + m.stack).join(' '));
const gmtTerm = Math.abs(
  handClearance(stateFor({ movement: 'nh35', case: 'c39dress', hands: 'h_gmt_arrow', crystal: 'x_sapph_flat' })).mm -
  handClearance(stateFor({ movement: 'nh34', case: 'c39dress', hands: 'h_gmt_arrow', crystal: 'x_sapph_flat' })).mm - 0.4) < 0.005;
check('the NH34 fourth pinion costs the same 0.4 mm of clearance', gmtTerm);
check('a domed crystal does not add its dome to the seat depth',
  handClearance(stateFor({ movement: 'nh35', case: 'c40diver', hands: 'h_baton', crystal: 'x_sapph_dome' })).mm ===
  handClearance(stateFor({ movement: 'nh35', case: 'c40diver', hands: 'h_baton', crystal: 'x_sapph_flat' })).mm);

/* ---------------- insert profile and material ---------------- */

const bezelOf = (id) => CATALOG.bezels.find((b) => b.id === id);
const slopedUnderFlat = stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', bezel: 'b_dive_black', crystal: 'x_sapph_flat' });
const slopedUnderDome = stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', bezel: 'b_dive_black', crystal: 'x_sapph_dome' });
const flatUnderDome = stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', bezel: 'b_gmt_coke', crystal: 'x_sapph_dome' });
check('every insert declares a profile and a material',
  CATALOG.bezels.every((b) => ['flat', 'slope'].includes(b.profile) &&
    ['ceramic', 'aluminium', 'steel', 'glass'].includes(b.material)),
  CATALOG.bezels.map((b) => b.id + '=' + b.material + '/' + b.profile).join(' '));
check('a sloped insert warns under a flat crystal',
  compat('bezel', bezelOf('b_dive_black'), slopedUnderFlat).level === 'warn',
  compat('bezel', bezelOf('b_dive_black'), slopedUnderFlat).msg);
check('a sloped insert is happy under a domed crystal',
  compat('bezel', bezelOf('b_dive_black'), slopedUnderDome).level === 'ok');
check('a flat insert under a domed crystal needs no note',
  compat('bezel', bezelOf('b_gmt_coke'), flatUnderDome).level === 'ok');
check('every starting style clears its own hand stack',
  BUILDS.every((b) => {
    const c = handClearance(stateFor(b.parts));
    return !c || !c.warn;
  }),
  BUILDS.map((b) => b.id + '=' + (handClearance(stateFor(b.parts)) || { mm: 'n/a' }).mm).join(' '));
check('the Dress style\'s own case clears the NH38 by the 0.4 mm line',
  handClearance(stateFor(BUILDS.find((b) => b.id === 'dress').parts)).mm >= 0.4,
  handClearance(stateFor(BUILDS.find((b) => b.id === 'dress').parts)).mm + ' mm free');
const bezelLine = (id) => pricedList(stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', bezel: id, crystal: 'x_sapph_dome' }), false)
  .lines.find((line) => line.cat === 'bezel').detail;
check('the parts list carries the insert material, profile and opening',
  bezelLine('b_dive_black') === 'ceramic · sloped insert · Ø30.6 opening',
  bezelLine('b_dive_black'));
/* The opening is the number the chapter-ring check reads, and it is the part's own: a flat
 * insert opens wider than the sloped one, so the list cannot print a fixed figure. */
check('each insert prints its own opening, not a shared one',
  bezelLine('b_dive_navy') === 'aluminium · flat insert · Ø31.5 opening',
  bezelLine('b_dive_navy'));

/* ---------------- crown diameter and guards ---------------- */

const crownOf = (id) => CATALOG.crowns.find((c) => c.id === id);
const caseOf = (id) => CATALOG.cases.find((c) => c.id === id);
const diverCrown = stateFor({ movement: 'nh35', case: 'c40diver', crown: 'w_sii_dt' });
const bigOnDiver = stateFor({ movement: 'nh35', case: 'c40diver', crown: 'w_big_8mm' });
/* A case big enough that the crown is under a fifth of its width, so this is about guards
 * and nothing else. */
const bigOnDress = stateFor({ movement: 'nh35', case: 'c42pilot', crown: 'w_big_8mm' });
const pushOnDiver = stateFor({ movement: 'nh35', case: 'c40diver', crown: 'w_sii_plain' });
const screwOnDress = stateFor({ movement: 'nh38', case: 'c36dress', crown: 'w_sii_dt' });
check('every crown declares a diameter and a fitting',
  CATALOG.crowns.every((c) => c.dia >= 4 && c.dia <= 9 && ['screw', 'push'].includes(c.fitting)),
  CATALOG.crowns.map((c) => c.id + '=' + c.dia + '/' + c.fitting).join(' '));
check('a normal crown sits between guards',
  compat('crown', crownOf('w_sii_dt'), diverCrown).level === 'ok');
check('an 8 mm crown warns against a guarded case',
  compat('crown', crownOf('w_big_8mm'), bigOnDiver).level === 'warn',
  compat('crown', crownOf('w_big_8mm'), bigOnDiver).msg);
check('the same big crown is fine on an unguarded case',
  compat('crown', crownOf('w_big_8mm'), bigOnDress).level === 'ok');
check('a push-pull crown on a screw tube warns',
  compat('crown', crownOf('w_sii_plain'), pushOnDiver).level === 'warn',
  compat('crown', crownOf('w_sii_plain'), pushOnDiver).msg);
check('a screw-down crown on a push-pull case warns',
  compat('crown', crownOf('w_sii_dt'), screwOnDress).level === 'warn',
  compat('crown', crownOf('w_sii_dt'), screwOnDress).msg);
check('guarded cases declare both guards and their tube',
  CATALOG.cases.filter((c) => c.guards).every((c) => c.crownTube === 'screw'),
  CATALOG.cases.filter((c) => c.guards).map((c) => c.id).join(' '));
/* ---------------- case shapes ---------------- */

const caseDetail = context.caseDetail;
check('every case declares a shape from the modelled set',
  CATALOG.cases.every((c) => ['round', 'cushion', 'tonneau', 'square'].includes(c.shape || 'round')),
  [...new Set(CATALOG.cases.map((c) => c.shape || 'round'))].join(','));
check('the cushion case is the one that says so',
  CATALOG.cases.filter((c) => c.shape === 'cushion').map((c) => c.id).join(',') === 'c42cushion');
check('the cushion case still takes a round dial and crystal',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_petrol'),
    stateFor({ movement: 'nh35', case: 'c42cushion', dial: 'd_petrol' })).level === 'ok' &&
  compat('crystal', CATALOG.crystals.find((x) => x.id === 'x_sapph_box33'),
    stateFor({ movement: 'nh35', case: 'c42cushion', crystal: 'x_sapph_box33' })).level === 'ok');
check('the parts list words the case shape',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c42cushion')) === 'Ø42 mm · 13.2 mm thick · cushion' &&
    caseDetail(CATALOG.cases.find((c) => c.id === 'c40diver')) === 'Ø40 mm · 12.4 mm thick',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c42cushion')));
check('the tonneau case is a barrel, and the sheet says so',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c36tonneau')) === 'Ø36 mm · 11.2 mm thick · tonneau',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c36tonneau')));
/* A tonneau is narrow at 12 and 6 and round in its middle, so unlike a square it takes the
 * catalogue's round dials, rings and crystals — the shape is a drawing, not a new part. */
check('the tonneau takes the round dial, ring and crystal it was researched with',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_petrol'),
    stateFor({ movement: 'nh35', case: 'c36tonneau', dial: 'd_petrol' })).level === 'ok' &&
  compat('chapter', CATALOG.chapters.find((r) => r.id === 'ch_305_min'),
    stateFor({ movement: 'nh35', case: 'c36tonneau', chapter: 'ch_305_min' })).level === 'ok' &&
  compat('crystal', CATALOG.crystals.find((x) => x.id === 'x_sapph_305'),
    stateFor({ movement: 'nh35', case: 'c36tonneau', crystal: 'x_sapph_305' })).level === 'ok');
check('the tonneau case clears an NH35 hand stack honestly',
  handClearance(stateFor({ movement: 'nh35', case: 'c36tonneau', dial: 'd_petrol',
    hands: 'h_baton', crystal: 'x_sapph_305' })).mm >= 0.4,
  handClearance(stateFor({ movement: 'nh35', case: 'c36tonneau', dial: 'd_petrol',
    hands: 'h_baton', crystal: 'x_sapph_305' })).mm + ' mm free');

/* ---------------- a square case takes a square dial and crystal ---------------- */

const squareCase = CATALOG.cases.find((c) => c.id === 'c38square');
const squareDial = CATALOG.dials.find((d) => d.id === 'd_square_cream');
const squareCrystal = CATALOG.crystals.find((x) => x.id === 'x_sapph_sq31');
const squareBuild = (over) => stateFor(Object.assign({
  movement: 'nh35', case: 'c38square', dial: 'd_square_cream', hands: 'h_baton', crystal: 'x_sapph_sq31'
}, over || {}));

check('a square case is worded as a square',
  caseDetail(squareCase) === 'Ø38 mm · 13.0 mm thick · square', caseDetail(squareCase));
check('the square dial and the square crystal fit the square case',
  compat('dial', squareDial, squareBuild()).level === 'ok' &&
  compat('crystal', squareCrystal, squareBuild()).level === 'ok',
  compat('dial', squareDial, squareBuild()).msg + ' / ' + compat('crystal', squareCrystal, squareBuild()).msg);
check('a round dial leaves the corners of a square case open',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_petrol'), squareBuild()).level === 'block',
  compat('dial', CATALOG.dials.find((d) => d.id === 'd_petrol'), squareBuild()).msg);
check('a square dial will not drop into a round case',
  compat('dial', squareDial, stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_square_cream' })).level === 'block',
  compat('dial', squareDial, stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_square_cream' })).msg);
check('a round crystal will not press into a square seat',
  compat('crystal', CATALOG.crystals.find((x) => x.id === 'x_sapph_flat'),
    stateFor({ movement: 'nh35', case: 'c38square', crystal: 'x_sapph_flat' })).level === 'block',
  compat('crystal', CATALOG.crystals.find((x) => x.id === 'x_sapph_flat'),
    stateFor({ movement: 'nh35', case: 'c38square', crystal: 'x_sapph_flat' })).msg);
check('a square case refuses a circular chapter ring',
  compat('chapter', CATALOG.chapters.find((r) => r.id === 'ch_306_min'),
    stateFor({ movement: 'nh35', case: 'c38square', chapter: 'ch_306_min' })).level === 'block',
  compat('chapter', CATALOG.chapters.find((r) => r.id === 'ch_306_min'),
    stateFor({ movement: 'nh35', case: 'c38square', chapter: 'ch_306_min' })).msg);
check('the square case clears an NH35 hand stack honestly',
  handClearance(squareBuild()).mm >= 0.4, handClearance(squareBuild()).mm + ' mm free');

/* A square dial is cut to the opening it has to sit in, not to the movement's round blank. */
const squarePart = context.customDialPart(Object.assign({}, FONT_DIAL, { shape: 'square' }), NH35, null, 27.4);
check('a square custom dial is cut 0.4 mm under the case opening',
  squarePart.dia === 27 && squarePart.shape === 'square',
  squarePart.dia + ' mm ' + squarePart.shape);
const squareArt = context.dialFaceSvg(squarePart);
check('a square dial is drawn as a rounded square, not a circle',
  /^<rect x="-13.5" y="-13.5" width="27" height="27" rx="2.43" ry="2.43"/.test(squareArt),
  squareArt.slice(0, 76));
const squareField = context.dialFaceSvg(Object.assign({}, PATTERN_DIAL, { shape: 'square' }));
check('the engraved field on a square dial is clipped to the square',
  /dialPatternClip"><rect x="-14.25"/.test(squareField),
  (squareField.match(/dialPatternClip"><[a-z]+[^>]*/) || [''])[0].slice(0, 70));
const squareExport = context.dialExportSvg(squarePart, NH35);
check('the artwork and the spec call a square dial square',
  /Complete square/.test(squareExport) && /27\.00 mm square — trim line/.test(squareExport) &&
  /27\.00 mm square/.test(context.dialSpecText(squarePart, NH35, null)),
  (squareExport.match(/[^>]*trim line/) || [''])[0]);
check('a square dial keeps its markers on a ring inside its flats',
  squareArt.indexOf('y="-13.25"') > 0 &&
    context.dialFaceSvg(Object.assign({}, FONT_DIAL)).indexOf('y="-15.35"') > 0,
  (squareArt.match(/<rect[^>]*y="-[0-9.]+/) || [''])[0]);

/* ---------------- custom dial cut: size and shape entry ---------------- */

check('a custom dial diameter takes 18–45 mm in 0.1 mm steps and clamps bad values',
  context.dialCustomDia('') === null && context.dialCustomDia('abc') === null &&
    context.dialCustomDia(10) === 18 && context.dialCustomDia(90) === 45 &&
    context.dialCustomDia(31.14) === 31.1 && context.dialCustomDia('29.0') === 29,
  [10, 90, 31.14, '29.0'].map((v) => v + '=' + context.dialCustomDia(v)).join(' '));
check('a custom dial shape takes round, square or automatic only',
  context.dialCustomShape('round') === 'round' && context.dialCustomShape('square') === 'square' &&
    context.dialCustomShape('auto') === null && context.dialCustomShape('cushion') === null);
const CUT_ROUND = Object.assign({}, context.defaultDialDesign(), { customDia: 31.5 });
const cutRoundPart = context.customDialPart(CUT_ROUND, NH35, null, 30);
check('a custom round dial takes its own diameter and keeps the automatic cut as reference',
  cutRoundPart.dia === 31.5 && cutRoundPart.shape === 'round' && cutRoundPart.cutCustom === true &&
    cutRoundPart.customDia === 31.5 && cutRoundPart.autoDia === 28.5 && cutRoundPart.autoShape === 'round',
  cutRoundPart.dia + ' / auto ' + cutRoundPart.autoDia);
const cutRoundSpec = context.dialSpecText(cutRoundPart, NH35, null);
const cutRoundArt = context.dialExportSvg(cutRoundPart, NH35);
check('the custom round cut reaches the spec, the fit note and the SVG',
  /^Dial size \.+ Ø31\.50 mm$/m.test(cutRoundSpec) &&
    /^Dial cut \.+ Custom — automatic cut is Ø28\.50 mm$/m.test(cutRoundSpec) &&
    /^  Custom cut: Ø31\.50 mm — confirm the feet sit inside the dial and clear the case\.$/m.test(cutRoundSpec) &&
    /Dial Ø31\.50 mm \(custom cut\)/.test(context.dialFitNote(NH35, CUT_ROUND, 30)) &&
    /^Dial Ø28\.50 mm · 0\.40 mm thick/.test(context.dialFitNote(NH35)) &&
    /Ø31\.50 mm \(custom cut\)/.test(cutRoundArt) && /r="15\.75"/.test(cutRoundArt) &&
    !/Dial cut \.+ Custom/.test(context.dialSpecText(squarePart, NH35, null)),
  (cutRoundSpec.match(/^Dial cut .*$/m) || [''])[0]);
const CUT_SQ = Object.assign({}, context.defaultDialDesign(), { customDia: 31.2, customShape: 'square' });
const cutSqPart = context.customDialPart(CUT_SQ, NH35, null, 32);
const cutSqSpec = context.dialSpecText(cutSqPart, NH35, null);
const cutSqArt = context.dialExportSvg(cutSqPart, NH35);
check('a custom square dial can take its own size and shape',
  cutSqPart.shape === 'square' && cutSqPart.dia === 31.2 && cutSqPart.cutCustom === true &&
    cutSqPart.customShape === 'square' && cutSqPart.autoShape === 'round' &&
    /^Dial size \.+ 31\.20 mm square$/m.test(cutSqSpec) &&
    /^Dial cut \.+ Custom — automatic cut is Ø28\.50 mm$/m.test(cutSqSpec) &&
    /31\.20 mm square \(custom cut\)/.test(cutSqArt) &&
    /<rect x="-15\.6" y="-15\.6" width="31\.2" height="31\.2"/.test(cutSqArt),
  cutSqPart.dia + ' mm ' + cutSqPart.shape);
const CUT_SQ_AUTO = Object.assign({}, context.defaultDialDesign(), { customShape: 'square' });
const cutSqAuto = context.customDialPart(CUT_SQ_AUTO, NH35, null, 27.4);
check('choosing square with no diameter follows the square opening rule',
  cutSqAuto.shape === 'square' && cutSqAuto.dia === 27 && cutSqAuto.cutCustom === true &&
    cutSqAuto.customDia === null && cutSqAuto.autoDia === 28.5 &&
    /Custom cut: 27\.00 mm square — automatic is Ø28\.50 mm/.test(context.dialCutNote(CUT_SQ_AUTO, NH35, 27.4)),
  cutSqAuto.dia + ' mm square / auto ' + cutSqAuto.autoDia);
const CUT_BIG = Object.assign({}, context.defaultDialDesign(), { customDia: 34 });
const cutBigCase = CATALOG.cases.find((c) => c.id === 'c40diver');
const cutBigCompat = compat('dial', cutRoundPart, stateFor({ movement: 'nh35', case: 'c40diver' }));
const cutBigNote = context.dialCutNote(CUT_BIG, NH35, cutBigCase.dialOpening, cutBigCase);
check('a custom dial larger than the chosen case opening blocks and explains why',
  cutBigCompat.level === 'block' && /will not pass a 30 mm case opening/.test(cutBigCompat.msg) &&
    /Larger than the 30\.00 mm case opening — it will not fit/.test(cutBigNote) &&
    /Feet stay at the movement positions/.test(cutBigNote) &&
    /Automatic cut: Ø28\.50 mm from the Seiko NH35A\./.test(context.dialCutNote(context.defaultDialDesign(), NH35, 30, cutBigCase)),
  cutBigCompat.msg);
const cutSqOnRound = compat('dial', cutSqPart, stateFor({ movement: 'nh35', case: 'c40diver' }));
const cutRoundOnSquare = compat('dial', cutRoundPart, stateFor({ movement: 'nh35', case: 'c38square' }));
check('a custom shape that does not match the case blocks and is named in the cut note',
  cutSqOnRound.level === 'block' && /square dial/.test(cutSqOnRound.msg) &&
    cutRoundOnSquare.level === 'block' && /square/.test(cutRoundOnSquare.msg) &&
    /This case is round and takes a round dial\./.test(context.dialCutNote(CUT_SQ, NH35, 32, cutBigCase)) &&
    /This case is square and takes a square dial\./.test(context.dialCutNote(CUT_ROUND, NH35, 30, squareCase)),
  cutSqOnRound.msg + ' / ' + cutRoundOnSquare.msg);
const savedCutText = JSON.stringify(CUT_SQ);
const savedCutPart = context.customDialPart(Object.assign(context.defaultDialDesign(), JSON.parse(savedCutText)), NH35, null, 32);
const movedCutPart = context.customDialPart(context.dialDesignForMovement(JSON.parse(savedCutText)),
  CATALOG.movements.find((m) => m.id === 'nh36'), null, 32);
const cutLibDoc = context.readLibraryFile(context.dialLibraryFileText(CUT_SQ, 'cd_cut_test',
  new Date(Date.UTC(2026, 11, 25, 12, 0, 0))));
const cutMerged = context.mergeLibrary({ designs: [], library: [], customParts: [], priceChecks: {} },
  cutLibDoc.data, 8);
const cutLibPart = context.customDialPart(Object.assign(context.defaultDialDesign(),
  cutMerged.library[0].design), NH35, null, 32);
check('a custom cut survives saving, loading, a movement change and a .watchlib trip',
  savedCutPart.dia === 31.2 && savedCutPart.shape === 'square' && savedCutPart.cutCustom === true &&
    movedCutPart.dia === 31.2 && movedCutPart.shape === 'square' && movedCutPart.cutCustom === true &&
    cutLibDoc.ok && cutMerged.library.length === 1 && cutLibPart.dia === 31.2 &&
    cutLibPart.shape === 'square' && cutLibPart.cutCustom === true &&
    context.defaultDialDesign().customDia === null && context.defaultDialDesign().customShape === null,
  cutLibPart.dia + ' mm ' + cutLibPart.shape + ' custom=' + cutLibPart.cutCustom);
function squareRomanPartFor(over) {
  return context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
    shape: 'square', indices: 'none', numerals: 'roman', layout: 'full', numberSize: 120, dateHidden: true
  }, over || {}), NH35, null, 27.4);
}
function squareRomanGroupsFor(art) {
  return art.match(/<g transform="(?:translate\([^)]+\) )?scale\([0-9.]+\)" fill="[^"]+"><path fill-rule="evenodd" d="[^"]+"\/><\/g>/g) || [];
}
const squareRomanPart = squareRomanPartFor();
const squareRomanArt = context.dialFaceSvg(squareRomanPart);
const squareRomanGroups = squareRomanGroupsFor(squareRomanArt);
const squareRomanAt = (hour) => squareRomanGroups[hour] || '';
const squareRomanHours = context.DIAL_BAKED_ART.romanSquare.hours;
const squareRomanUpPart = squareRomanPartFor({ numberSize: 150 });
const squareRomanDownPart = squareRomanPartFor({ numberSize: 100 });
const squareRomanUpGroups = squareRomanGroupsFor(context.dialFaceSvg(squareRomanUpPart));
const squareRomanDownGroups = squareRomanGroupsFor(context.dialFaceSvg(squareRomanDownPart));
const sqRefBox = context.dialLayoutMarkers(squareRomanPart)[0].box;
const sqUpBox = context.dialLayoutMarkers(squareRomanUpPart)[0].box;
const sqDownBox = context.dialLayoutMarkers(squareRomanDownPart)[0].box;
const sqCentre = (b) => (b.left + b.right) / 2;
const sqMid = (b) => (b.top + b.bottom) / 2;
const sqWidth = (b) => b.right - b.left;
const sqSliderOk =
  squareRomanUpGroups.length === 12 &&
    squareRomanUpGroups.every((g) => /^<g transform="translate\([^)]+\) scale\(0\.0304\)"/.test(g)) &&
    Math.abs(sqWidth(sqUpBox) / sqWidth(sqRefBox) - 1.25) < 0.001 &&
    Math.abs(sqCentre(sqUpBox) - sqCentre(sqRefBox)) < 0.001 &&
    Math.abs(sqMid(sqUpBox) - sqMid(sqRefBox)) < 0.001 &&
    squareRomanDownGroups.length === 12 &&
    squareRomanDownGroups.every((g) => /^<g transform="translate\([^)]+\) scale\(0\.0203\)"/.test(g)) &&
    Math.abs(sqWidth(sqDownBox) / sqWidth(sqRefBox) - 100 / 120) < 0.001 &&
    Math.abs(sqCentre(sqDownBox) - sqCentre(sqRefBox)) < 0.001 &&
    Math.abs(sqMid(sqDownBox) - sqMid(sqRefBox)) < 0.001;
const sqCatalogueDials = CATALOG.dials.filter((d) => d.shape === 'square');
const sqCatalogueParts = sqCatalogueDials.map((d) =>
  context.customDialPart(Object.assign({}, context.dialDesignFromCatalogue(d), {
    indices: 'none', numerals: 'roman', layout: 'full', numberSize: 120, dateHidden: true
  }), NH35, null, 27.4));
const sqCatalogueOk = sqCatalogueDials.length >= 2 && sqCatalogueParts.every((p) => {
  const groups = squareRomanGroupsFor(context.dialFaceSvg(p));
  return p.shape === 'square' && p.dia === 27 && groups.length === 12 &&
    groups.every((g) => /transform="scale\(0\.0243\)"/.test(g));
});
const sqSpecLine = context.dialSpecText(squareRomanPart, NH35, null).split('\n')
  .find((line) => line.indexOf('Number size') === 0) || '';
check('square Roman numerals are fixed artwork traced from the reference dial',
  squareRomanGroups.length === 12 &&
    squareRomanGroups.every((g) => /^<g transform="scale\(0\.0243\)" fill="#[0-9a-f]+">/.test(g)) &&
    squareRomanAt(0).indexOf('d="M-99 -359') !== -1 &&
    squareRomanAt(5).indexOf('d="M226 483') !== -1 &&
    squareRomanAt(11).indexOf('d="M-318 -357') !== -1 &&
    sqSliderOk && sqCatalogueOk,
  squareRomanGroups.length + ' traced numeral groups · slider ' + (sqSliderOk ? 'ok' : 'bad') +
    ' · catalogue ' + (sqCatalogueOk ? 'ok' : 'bad'));
check('square Roman artwork keeps the photo placement and watchmaker\'s four',
  squareRomanAt(4).indexOf('d="M492 365') !== -1 &&
    !!squareRomanHours.IIII && !squareRomanHours.IV &&
    squareRomanHours.XII.box[1] < -300 && squareRomanHours.VI.box[3] > 300 &&
    squareRomanHours.IX.box[0] < -300 && squareRomanHours.III.box[2] > 300 &&
    !/rotate\(|scale\(0?\.7 1\)|font-size=/.test(squareRomanGroups.join('')) &&
    !/>IIII<\/text>/.test(squareRomanArt) && !/>IV<\/text>/.test(squareRomanArt) &&
    sqSpecLine.indexOf('120% · 2.97 mm at every hour') !== -1,
  squareRomanHours.IIII ? 'IIII outline, no IV' : 'missing IIII outline');
const squareBlackDial = CATALOG.dials.find((d) => d.id === 'd_square_black');
const squareBlackArt = squareBlackDial ? context.dialFaceSvg(squareBlackDial) : '';
check('the square black dial draws its wavy ring field, thick rail ticks and AUTOMATIC print',
  !!squareBlackDial && squareBlackDial.pattern === 'squarewave' &&
    squareBlackDial.squareWaveStyle === 'rings' &&
    squareBlackDial.sub === 'AUTOMATIC' && squareBlackDial.font === 'serif' &&
    /data-square-wave-rings="field"><path d="M/.test(squareBlackArt) &&
    (squareBlackArt.match(/<line /g) || []).length === 60 &&
    /stroke-width="0.34"/.test(squareBlackArt) &&
    /font-family="Georgia, Times, serif"/.test(squareBlackArt) &&
    /y="5.20"/.test(squareBlackArt) &&
    />AUTOMATIC<\/text>/.test(squareBlackArt),
  squareBlackDial ? ((squareBlackArt.match(/<line /g) || []).length + ' rail ticks · ring field · AUTOMATIC') : 'missing');

/* ---------------- a VH31 on the NH35 spacer adapter reaches NH35 cases and dials ---------------- */

const vh31Mv = CATALOG.movements.find((m) => m.id === 'vh31');
const vh31Adapter = CATALOG.adapters.find((a) => a.id === 'a_vh31_nh35');
check('the catalogue carries the VH31-to-NH35 spacer adapter',
  !!vh31Adapter && vh31Adapter.from === 'vh31' && vh31Adapter.to === 'nh35' &&
    Number(vh31Adapter.price) > 0 && !!vh31Adapter.supplier &&
    /^\d{4}-\d{2}-\d{2}$/.test(vh31Adapter.checked || ''),
  vh31Adapter ? vh31Adapter.name + ' $' + vh31Adapter.price : 'missing');

const QUARTZ_CASE = CATALOG.cases.find((c) => c.id === 'c36quartz');
const VH31_HANDS = CATALOG.hands.find((h) => h.id === 'h_vh31_baton');
const NH35_HANDS = CATALOG.hands.find((h) => h.id === 'h_baton');
const VH31_DIAL = CATALOG.dials.find((d) => d.id === 'd_qt_black');
const adapterBuild = (over) => stateFor(Object.assign({
  movement: 'vh31', adapter: 'a_vh31_nh35', case: 'c38square', dial: 'd_square_black',
  hands: 'h_vh31_baton', crystal: 'x_sapph_sq31', crown: 'w_sii_dt', strap: 's_leather_black'
}, over || {}));

check('the spacer adapter fits the VH31 and nothing else',
  compat('adapter', vh31Adapter, adapterBuild()).level === 'ok' &&
    compat('adapter', vh31Adapter, stateFor({ movement: 'nh35' })).level === 'block' &&
    compat('adapter', vh31Adapter, stateFor({})).level === 'block',
  [compat('adapter', vh31Adapter, adapterBuild()).msg,
    compat('adapter', vh31Adapter, stateFor({ movement: 'nh35' })).msg].join(' / '));

check('the VH31 on an NH35 case asks for the spacer adapter',
  (() => {
    const r = compat('case', squareCase, stateFor({ movement: 'vh31', case: 'c38square' }));
    return r.level === 'block' && /spacer adapter/.test(r.msg);
  })(),
  compat('case', squareCase, stateFor({ movement: 'vh31', case: 'c38square' })).msg);

check('with the adapter the square NH35 case and square no-date NH35 dial fit the VH31',
  compat('case', squareCase, adapterBuild()).level === 'ok' &&
    compat('dial', CATALOG.dials.find((d) => d.id === 'd_square_black'), adapterBuild()).level === 'ok',
  compat('case', squareCase, adapterBuild()).msg + ' / ' +
    compat('dial', CATALOG.dials.find((d) => d.id === 'd_square_black'), adapterBuild()).msg);

check('with the adapter a quartz-footprint case no longer fits',
  compat('case', QUARTZ_CASE, adapterBuild({ case: 'c36quartz' })).level === 'block' &&
    /NH35 \/ 36 \/ 38 \/ 34 footprint/.test(compat('case', QUARTZ_CASE, adapterBuild({ case: 'c36quartz' })).msg),
  compat('case', QUARTZ_CASE, adapterBuild({ case: 'c36quartz' })).msg);

const vh31DialOnRound = adapterBuild({ case: 'c40diver', dial: 'd_petrol' });
check('with the adapter a VH31-feet dial no longer fits',
  compat('dial', VH31_DIAL, vh31DialOnRound).level === 'block' &&
    /NH35 \/ 36 \/ 38 feet/.test(compat('dial', VH31_DIAL, vh31DialOnRound).msg),
  compat('dial', VH31_DIAL, vh31DialOnRound).msg);

check('the adapter leaves the VH31 hand pinions alone',
  compat('hands', VH31_HANDS, adapterBuild()).level === 'ok' &&
    compat('hands', NH35_HANDS, adapterBuild()).level === 'block',
  compat('hands', NH35_HANDS, adapterBuild()).msg);

const vh31SquareBuild = {
  movement: 'vh31', adapter: 'a_vh31_nh35', case: 'c38square', dial: 'd_square_black',
  hands: 'h_vh31_baton', crystal: 'x_sapph_sq31', crown: 'w_sii_dt', strap: 's_leather_black'
};
const vh31SquareNotes = fitNotes(vh31SquareBuild);
check('the VH31 square build with the adapter has no blocked part',
  blocking(vh31SquareBuild).length === 0, blocking(vh31SquareBuild).join(' | '));
check('the VH31 square build with the adapter only notes the 21 mm strap',
  vh31SquareNotes.length === 1 && /^strap \[warn\] Squeezed into 21 mm lugs/.test(vh31SquareNotes[0]),
  vh31SquareNotes.join(' | '));

const adapterPruneState = stateFor({ movement: 'nh35', adapter: 'a_vh31_nh35' });
const adapterPruned = context.autoPrune(adapterPruneState, null);
check('the adapter clears itself when the movement changes',
  adapterPruneState.adapter === null && adapterPruned.some((r) => r.cat === 'adapter'),
  adapterPruned.map((r) => r.cat).join(','));

const vh31DialMv = context.dialMovementFor(vh31Mv, vh31Adapter);
const vh31SquarePart = context.customDialPart(Object.assign({}, FONT_DIAL, {
  shape: 'square', indices: 'none', numerals: 'roman'
}), vh31DialMv, null, 27.4);
check('the adapter cuts a custom dial for NH35 feet and keeps the VH31 date-less',
  context.dialMovementFor(vh31Mv, null).family === 'vh31' &&
    vh31DialMv.family === 'nh35' && /spacer adapter/.test(vh31DialMv.name) &&
    vh31SquarePart.family === 'nh35' && vh31SquarePart.date === 'none' &&
    vh31SquarePart.dia === 27 && vh31SquarePart.shape === 'square',
  vh31DialMv.name + ' · ' + vh31SquarePart.family + ' · ' + vh31SquarePart.dia + ' ' + vh31SquarePart.shape);
const vh31SquareSpec = context.dialSpecText(vh31SquarePart, vh31DialMv, null);
check('the dial spec names the adapter and the NH35 centre hole and feet',
  /FIT — Seiko VH31 quartz on VH31-to-NH35 spacer adapter/.test(vh31SquareSpec) &&
    /NH35 standard/.test(vh31SquareSpec) && /Feet to keep/.test(vh31SquareSpec),
  (vh31SquareSpec.match(/FIT[^\n]*/) || [''])[0]);
check('the designer offers NH35 dials as starting looks on the VH31 with the adapter',
  context.dialStartChoices(vh31DialMv).some((d) => d.id === 'd_square_cream') &&
    !context.dialStartChoices(vh31Mv).some((d) => d.id === 'd_square_cream'),
  context.dialStartChoices(vh31DialMv).map((d) => d.id).slice(0, 5).join(','));

/* ---------------- a Ronda 515 / 515.24H on the NH35 movement spacer reaches NH35 / NH34 cases ---------------- */

const rondaMv = CATALOG.movements.find((m) => m.id === 'r515_24h');
const rondaAdapter = CATALOG.adapters.find((a) => a.id === 'a_r515_nh35');
check('the catalogue carries the Ronda 515-to-NH35 movement spacer',
  !!rondaAdapter && rondaAdapter.from === 'ronda515' && rondaAdapter.to === 'nh35' &&
    rondaAdapter.dial === 'ronda515' && Number(rondaAdapter.price) > 0 && !!rondaAdapter.supplier &&
    /^\d{4}-\d{2}-\d{2}$/.test(rondaAdapter.checked || ''),
  rondaAdapter ? rondaAdapter.name + ' $' + rondaAdapter.price : 'missing');
const RONDA_DIAL = CATALOG.dials.find((d) => d.id === 'd_qt_gmt');
const RONDA_GMT_HANDS = CATALOG.hands.find((h) => h.id === 'h_ronda_gmt_dauphine');
const RONDA_CASE = CATALOG.cases.find((c) => c.id === 'c40gmt');
const RONDA_INSERT = CATALOG.bezels.find((b) => b.id === 'b_gmt_coke');
const RONDA_NH_DIAL = CATALOG.dials.find((d) => d.id === 'd_gmt_black');
const rondaBuild = (over) => stateFor(Object.assign({
  movement: 'r515_24h', adapter: 'a_r515_nh35', case: 'c40gmt', dial: 'd_qt_gmt',
  hands: 'h_ronda_gmt_dauphine', bezel: 'b_gmt_coke', crystal: 'x_sapph_dome',
  crown: 'w_sii_dt', strap: 's_bracelet'
}, over || {}));
const rondaNoAdapter = rondaBuild({ adapter: null });
const rondaNoAdapterCase = compat('case', RONDA_CASE, rondaNoAdapter);
check('the Ronda GMT on an NH35 case asks for the movement spacer',
  rondaNoAdapterCase.level === 'block' && /Ronda 515-to-NH35 movement spacer/.test(rondaNoAdapterCase.msg),
  rondaNoAdapterCase.msg);
const rondaFits = rondaBuild();
check('with the Ronda spacer the GMT case, GMT insert and Ronda dial and hands fit',
  [compat('case', RONDA_CASE, rondaFits), compat('bezel', RONDA_INSERT, rondaFits),
    compat('dial', RONDA_DIAL, rondaFits), compat('hands', RONDA_GMT_HANDS, rondaFits)]
    .every((r) => r.level === 'ok'),
  [compat('case', RONDA_CASE, rondaFits).msg, compat('dial', RONDA_DIAL, rondaFits).msg,
    compat('hands', RONDA_GMT_HANDS, rondaFits).msg].join(' / ') || 'all fit');
const rondaNhDial = compat('dial', RONDA_NH_DIAL, rondaFits);
const rondaDialMv = context.dialMovementFor(rondaMv, rondaAdapter);
check('the Ronda spacer keeps the Ronda dial feet and rejects an NH35 dial',
  rondaNhDial.level === 'block' && /stays on Ronda 515 quartz feet/.test(rondaNhDial.msg) &&
    rondaDialMv.family === 'ronda515' && rondaDialMv.mount === 'nh35' &&
    /movement spacer/.test(rondaDialMv.name),
  rondaDialMv.name + ' · ' + rondaNhDial.msg);
const rondaPart = context.customDialPart(Object.assign({}, FONT_DIAL, {
  indices: 'none', numerals: 'roman'
}), rondaDialMv, null, 30);
check('the Ronda adapter cuts a custom dial at the Ronda 27.5 mm diameter',
  rondaPart.dia === 27.5 && rondaPart.family === 'ronda515' &&
    /FIT — Ronda 515\.24H GMT quartz on Ronda 515-to-NH35 movement spacer/.test(
      context.dialSpecText(rondaPart, rondaDialMv, null)),
  rondaDialMv.name + ' · Ø' + rondaPart.dia + ' ' + rondaPart.family);
check('the Ronda spacer opens every NH35 / NH34 case; square cases take a square dial', (() => {
  const nhCases = CATALOG.cases.filter((c) => c.family === 'nh35');
  const bezelCases = nhCases.filter((c) => c.bezelRecess);
  const squareCases = nhCases.filter((c) => c.shape === 'square');
  return nhCases.length > 0 && bezelCases.length > 0 &&
    nhCases.every((c) => compat('case', c, rondaBuild({ case: c.id })).level === 'ok') &&
    bezelCases.every((c) => compat('dial', RONDA_DIAL, rondaBuild({ case: c.id })).level === 'ok' &&
      compat('bezel', RONDA_INSERT, rondaBuild({ case: c.id })).level === 'ok') &&
    squareCases.every((c) => /square one/.test(compat('dial', RONDA_DIAL, rondaBuild({ case: c.id })).msg));
})(), CATALOG.cases.filter((c) => c.family === 'nh35').length + ' NH35 / NH34 cases, ' +
  CATALOG.cases.filter((c) => c.family === 'nh35' && c.bezelRecess).length + ' bezel cases');
check('the Ronda GMT on the spacer builds with no blocked part or note',
  blocking(rondaFits).length === 0 && fitNotes(rondaFits).length === 0,
  fitNotes(rondaFits).join(' | ') || 'clean build');
const ronda515State = stateFor({
  movement: 'r515', adapter: 'a_r515_nh35', case: 'c40diver', dial: 'd_qt_ivory', hands: 'h_ronda_baton'
});
check('the Ronda 515 non-GMT also reaches NH35 cases through the spacer',
  compat('adapter', rondaAdapter, ronda515State).level === 'ok' &&
    compat('case', CATALOG.cases.find((c) => c.id === 'c40diver'), ronda515State).level === 'ok' &&
    compat('dial', CATALOG.dials.find((d) => d.id === 'd_qt_ivory'), ronda515State).level === 'ok' &&
    compat('hands', CATALOG.hands.find((h) => h.id === 'h_ronda_baton'), ronda515State).level === 'ok',
  'Ronda 515 on 40 mm NH35 diver case');

/* ---------------- VH60–VH68 reach NH35 cases through quartz spacers ---------------- */

const VH_NH_SPACERS = ['vh60', 'vh61', 'vh63', 'vh64', 'vh65', 'vh68'];
const quartzNhSpacer = (fam) => CATALOG.adapters.find((a) => a.id === 'a_' + fam + '_nh35');
check('the catalogue carries NH35 spacers for VH60–VH68',
  VH_NH_SPACERS.every((fam) => {
    const a = quartzNhSpacer(fam);
    const mv = CATALOG.movements.find((m) => m.id === fam);
    return !!(mv && a && a.from === fam && a.to === 'nh35' && !a.dial &&
      Number(a.price) > 0 && !!a.supplier && /^\d{4}-\d{2}-\d{2}$/.test(a.checked || ''));
  }),
  VH_NH_SPACERS.map((fam) => { const a = quartzNhSpacer(fam);
    return a ? fam + ' $' + a.price + ' ' + a.supplier : fam + ' missing'; }).join(' · '));

const quartzNhBuild = (fam, over) => stateFor(Object.assign({
  movement: fam, adapter: 'a_' + fam + '_nh35', case: 'c40diver',
  hands: CATALOG.hands.find((h) => h.family === fam).id,
  crystal: 'x_sapph_dome', crown: 'w_sii_dt', strap: 's_bracelet'
}, over || {}));
check('each VH spacer seats its movement in every NH35 / NH34 case',
  VH_NH_SPACERS.every((fam) => {
    const ad = quartzNhSpacer(fam);
    return !!ad && compat('adapter', ad, quartzNhBuild(fam)).level === 'ok' &&
      CATALOG.cases.filter((c) => c.family === 'nh35')
        .every((c) => compat('case', c, quartzNhBuild(fam, { case: c.id })).level === 'ok');
  }),
  VH_NH_SPACERS.map((fam) => fam + ':' + (quartzNhSpacer(fam) || {}).supplier).join(' '));

const vh60NhBuild = quartzNhBuild('vh60');
check('the VH spacers keep the VH registers on a custom NH35-feet dial',
  VH_NH_SPACERS.every((fam) => {
    const mv = CATALOG.movements.find((m) => m.id === fam);
    const dm = context.dialMovementFor(mv, quartzNhSpacer(fam));
    const part = context.customDialPart(FONT_DIAL, dm, null, 30);
    return dm.family === 'nh35' && part.family === 'nh35' &&
      part.subdials === mv.subdials && compat('dial', part, quartzNhBuild(fam)).level === 'ok';
  }) && compat('dial', CATALOG.dials.find((d) => d.id === 'd_node'), vh60NhBuild).level === 'block',
  VH_NH_SPACERS.map((fam) => fam + ':' + CATALOG.movements.find((m) => m.id === fam).subdials).join(' ') +
    ' · ' + compat('dial', CATALOG.dials.find((d) => d.id === 'd_node'), vh60NhBuild).msg);

/* ---------------- a case has a shape and puts its crown at 3 ---------------- */

const roundSpec = context.dialSpecText(FONT_DIAL, NH35,
  stateFor({ movement: 'nh35', case: 'c40diver', dial: 'd_black_sun' }));
check('no catalog case carries a crown-angle override',
  CATALOG.cases.every((c) => c.crownAngle === undefined),
  CATALOG.cases.filter((c) => c.crownAngle !== undefined).map((c) => c.id).join(',') || 'none');
check('the parts list words the case size and shape',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c40diver')) === 'Ø40 mm · 12.4 mm thick' &&
    caseDetail(CATALOG.cases.find((c) => c.id === 'c38square')) === 'Ø38 mm · 13.0 mm thick · square',
  caseDetail(CATALOG.cases.find((c) => c.id === 'c40diver')));
check('the dial spec keeps the Crown at 3 foot pair',
  /Feet to keep[^\n]*Crown at 3/.test(roundSpec),
  (roundSpec.match(/Feet to keep[^\n]*/) || [''])[0]);
check('with no case the spec asks which crown position it is',
  /Feet to keep[^\n]*confirm the case/.test(context.dialSpecText(FONT_DIAL, NH35, null)));
/* ---------------- chronograph registers: two, or three at 6-9-12 ---------------- */

const layoutLabel = context.layoutLabel;
const subCentres = (layout) => {
  const svg = context.dialSubdialsSvg({ dia: 30, color: '#ffffff', accent: '#000000', subdials: layout });
  return [...svg.matchAll(/<circle cx="(-?[\d.e+-]+)" cy="(-?[\d.e+-]+)" r="([\d.]+)"/g)]
    .filter((m) => Number(m[3]) > 2 && Number(m[3]) < 5)
    .map((m) => [Number(Number(m[1]).toFixed(2)), Number(Number(m[2]).toFixed(2))]);
};
check('a three-register dial still draws 3, 6 and 9',
  JSON.stringify(subCentres('369')) === '[[7.5,0],[0,7.5],[-7.5,0]]', JSON.stringify(subCentres('369')));
check('a two-register dial draws 3 and 9',
  JSON.stringify(subCentres('39')) === '[[7.81,0],[-7.81,0]]', JSON.stringify(subCentres('39')));
check('the VK64 bicompax dial draws 3 and 9 at the VK63 hand spacing',
  JSON.stringify(subCentres('39vk')) === '[[7.5,0],[-7.5,0]]', JSON.stringify(subCentres('39vk')));
check('a twelve-register dial draws 12, 6 and 9',
  JSON.stringify(subCentres('6912')) === '[[0,-5.85],[0,5.85],[-5.85,0]]', JSON.stringify(subCentres('6912')));
/* The posts belong to the movement: a VK63 puts its small hands 7.50 mm out (SII's own figure)
 * and an ST1901 7.81 mm (measured on a dial), and neither moves when the blank is cut wider. */
const REGISTER_DIST = { '369': 7.50, '39': 7.81, '39vk': 7.50, '6912': 5.85,
  '6': 6.90, '12-6': 6.90, '3-6-9': 6.90, '3-9': 6.90, '3': 6.90,
  '2-6-10': 6.90, '39c': 8.50, '6s10': 8.50 };
const distanceAt = (layout, dia) => context.dialRegisters({ dia, subdials: layout }).dist;
check('each layout puts its registers at the movement\'s own distance',
  Object.keys(REGISTER_DIST).every((layout) => [28.5, 30, 30.5].every((dia) =>
    Math.abs(distanceAt(layout, dia) - REGISTER_DIST[layout]) < 1e-9)),
  Object.keys(REGISTER_DIST).map((layout) => layout + ' ' +
    [28.5, 30, 30.5].map((dia) => distanceAt(layout, dia).toFixed(2)).join('/')).join(' · '));
/* Which register reads what belongs to the movement, not to the drawer — the 7750's 6 and 9
 * were once drawn the other way round. Read the needles back off two fixed times rather than
 * the labels: every pinion has to turn with the quantity its role names, and the times are
 * picked so a swap puts a visibly different angle on that register. The 2 h GMT offset is the
 * window's. */
const INK = '#dfe6ee';
const CHRONO = '#c0392b';
const GMT_OFFSET = 2;
const needlesOf = (subdials, time) => [...context.dialSubHandsSvg(
  { color: INK, chronoColor: CHRONO }, { dia: 30, subdials }, time, GMT_OFFSET)
  .matchAll(/translate\((-?[\d.e+-]+),(-?[\d.e+-]+)\) rotate\((-?[\d.e+-]+)\)"><line[^>]*stroke="([^"]+)"/g)]
  .map((m) => ({ x: Number(m[1]), y: Number(m[2]), ang: Number(m[3]), color: m[4] }));
const needleNear = (needles, x, y) => needles.find((n) =>
  Math.abs(n.x - x) < 0.01 && Math.abs(n.y - y) < 0.01) || {};
const needleAt = (needles, layout, deg) => {
  const a = deg * Math.PI / 180;
  return needleNear(needles, Math.sin(a) * REGISTER_DIST[layout],
    -Math.cos(a) * REGISTER_DIST[layout]);
};
const secondsAng = (time) => (time.s || 0) * 6;
const hourAng = (time) => ((time.h % 12) + time.m / 60) * 30;
const dayAng = (time) => (((time.h + GMT_OFFSET) % 24) + time.m / 60) * 15;
const chronoAtRest = () => 0;
const ROLE_TIMES = [{ h: 3, m: 0, s: 10 }, { h: 9, m: 30, s: 45 }];
/* [register, angle it has to carry, ink it has to draw in] */
const readsRoles = (layout, roles) => (time) => {
  const needles = needlesOf(layout, time);
  return needles.length === roles.length && roles.every(([deg, ang, color]) => {
    const needle = needleAt(needles, layout, deg);
    return Math.abs(needle.ang - ang(time)) < 1e-9 && needle.color === color;
  });
};
const drawnNeedles = (layout) => ROLE_TIMES.map((t) => needlesOf(layout, t).map((n) =>
  [n.x.toFixed(2), n.y.toFixed(2), n.ang].join(' ')).join(' ')).join(' | ');
check('the 7750 pinion at 9 drives small seconds and the one at 6 the 12-hour register',
  ROLE_TIMES.every(readsRoles('6912',
    [[270, secondsAng, INK], [180, hourAng, INK], [0, chronoAtRest, CHRONO]])),
  drawnNeedles('6912'));
check('the VK63 pinion at 6 drives small seconds, at 3 the 24-hour hand, at 9 its 60-minute counter',
  ROLE_TIMES.every(readsRoles('369',
    [[180, secondsAng, INK], [90, dayAng, INK], [270, chronoAtRest, CHRONO]])),
  drawnNeedles('369'));
check('the ST1901 pinion at 9 drives small seconds and the one at 3 its 30-minute counter',
  ROLE_TIMES.every(readsRoles('39',
    [[270, secondsAng, INK], [90, chronoAtRest, CHRONO]])),
  drawnNeedles('39'));
check('the VK64 pinion at 3 drives the 24-hour hand and the one at 9 its 60-minute counter',
  ROLE_TIMES.every(readsRoles('39vk',
    [[90, dayAng, INK], [270, chronoAtRest, CHRONO]])),
  drawnNeedles('39vk'));
const DATE_SAMPLE = (10 / 31) * 360;
const DAY_SAMPLE = (3 / 7) * 360;
check('the VH63 subdial needles read date at 3, the 24-hour hand at 6 and the day at 9',
  ROLE_TIMES.every(readsRoles('3-6-9',
    [[90, () => DATE_SAMPLE, INK], [180, dayAng, INK], [270, () => DAY_SAMPLE, INK]])),
  drawnNeedles('3-6-9'));
check('the VH68 subdial needles read date at 2, the 24-hour hand at 6 and the day at 10',
  ROLE_TIMES.every(readsRoles('2-6-10',
    [[60, () => DATE_SAMPLE, INK], [180, dayAng, INK], [300, () => DAY_SAMPLE, INK]])),
  drawnNeedles('2-6-10'));
check('the Miyota 6S21 registers read small seconds at 3 and the 60-minute counter at 9',
  ROLE_TIMES.every(readsRoles('39c',
    [[90, secondsAng, INK], [270, chronoAtRest, CHRONO]])),
  drawnNeedles('39c'));
check('the Miyota 6S10 registers read 1/20 second at 12, small seconds at 6 and the 60-minute counter at 9',
  ROLE_TIMES.every(readsRoles('6s10',
    [[0, chronoAtRest, CHRONO], [180, secondsAng, INK], [270, chronoAtRest, CHRONO]])),
  drawnNeedles('6s10'));
check('the VH60–VH68 subdial layouts draw one needle per subdial',
  Object.keys(VH_REGISTER_LAYOUTS).every((layout) =>
    needlesOf(layout, ROLE_TIMES[0]).length === VH_REGISTER_LAYOUTS[layout].length),
  Object.keys(VH_REGISTER_LAYOUTS).map((layout) =>
    layout + '=' + needlesOf(layout, ROLE_TIMES[0]).length).join(' '));
check('the VK64 registers sit at 3 and 9',
  JSON.stringify(context.dialRegisters({ dia: 30, subdials: '39vk' }).spots.map((s) => s.deg)) ===
    '[90,270]' && !context.dialHasRegisterAt('39vk', 180),
  JSON.stringify(context.dialRegisters({ dia: 30, subdials: '39vk' }).spots.map((s) => s.deg)));
check('the register angles are the movement\'s: 3-6-9, 3 and 9, and 12-6-9',
  JSON.stringify(['369', '39', '6912'].map((layout) =>
    context.dialRegisters({ dia: 30, subdials: layout }).spots.map((s) => s.deg))) ===
    '[[90,180,270],[90,270],[0,180,270]]',
  JSON.stringify(['369', '39', '6912'].map((layout) =>
    context.dialRegisters({ dia: 30, subdials: layout }).spots.map((s) => s.deg))));
check('the Miyota chrono registers draw on their own layouts at their own spacing',
  JSON.stringify(context.dialRegisters({ dia: 32.5, subdials: '39c' }).spots.map((s) => s.deg)) === '[90,270]' &&
    JSON.stringify(context.dialRegisters({ dia: 32.5, subdials: '6s10' }).spots.map((s) => s.deg)) === '[0,180,270]' &&
    context.dialRegisters({ dia: 32.5, subdials: '39c' }).dist === 8.50 &&
    context.dialRegisters({ dia: 32.5, subdials: '6s10' }).dist === 8.50 &&
    context.layoutLabel('6s10') === '6, 9 and 12');
/* The 6-9-12 cluster sits in the middle of the dial and the lettering goes above and below
 * it: on a two-tone face, text printed across a register is unreadable. */
const textPlacements = (part) => {
  const rr = part.dia / 2;
  const svg = context.dialTextSvg(part, rr);
  return [...svg.matchAll(/<text y="(-?[\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]*)</g)]
    .map((m) => ({ y: Number(m[1]), size: Number(m[2]), text: m[3], rr }));
};
const mv7750 = CATALOG.movements.find((m) => m.id === 'm7750');
/* Every diameter a 6-9-12 face is cut at: the movement's blank is Ø30 and 7750 dials are sold
 * at Ø30.5, so the drawing has to hold at either — and at neither may the checks pass on an
 * empty match. (The registers themselves no longer move with the diameter, so the text keeps
 * its gap from them at any cut; a 28.5 mm blank just leaves less room inside the marker ring.) */
const SIX_NINE_TWELVE_DIAS = [30, 30.5];
const voice6912 = (dia) => textPlacements(Object.assign({}, CATALOG.dials.find((d) => d.id === 'd_7750_black'),
  { dia, brand: 'AURORA', sub: 'AUTOMATIC' }));
const registerCircles = (dia, layout) => [...context.dialSubdialsSvg(
  { dia, color: '#ffffff', accent: '#000000', subdials: layout })
  .matchAll(/<circle cx="(-?[\d.e+-]+)" cy="(-?[\d.e+-]+)" r="([\d.]+)"/g)]
  .filter((m) => Number(m[3]) > 2 && Number(m[3]) < 5)
  .map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
/* One line of lettering is one line of ink, so its half-height is what has to clear the
 * register: 0.1 mm of real gap is the least this is allowed to fall to. */
const INK_GAP = 0.1;
const clearances6912 = (dia) => {
  const regs = context.dialRegisters({ dia, subdials: '6912' });
  const voice = voice6912(dia);
  const brand = voice.find((t) => t.text === 'AURORA');
  const sub = voice.find((t) => t.text === 'AUTOMATIC');
  const registerEdge = regs.dist + regs.r;
  return {
    brand: brand, sub: sub,
    brandGap: brand ? -brand.y - brand.size / 2 - registerEdge : NaN,
    subGap: sub ? sub.y - sub.size / 2 - registerEdge : NaN,
    ringGap: brand ? dia / 2 - 4.1 - (-brand.y + brand.size / 2) : NaN
  };
};
check('a 6-9-12 dial puts its text clear of the registers at either diameter',
  SIX_NINE_TWELVE_DIAS.every((dia) => {
    const c = clearances6912(dia);
    return !!c.brand && !!c.sub && c.brandGap >= INK_GAP && c.subGap >= INK_GAP && c.ringGap >= 0.3;
  }),
  SIX_NINE_TWELVE_DIAS.map((dia) => {
    const c = clearances6912(dia);
    return dia + ': brand ' + c.brandGap.toFixed(2) + ' · sub ' + c.subGap.toFixed(2) +
      ' · ring ' + c.ringGap.toFixed(2);
  }).join(' | '));
check('the 6-9-12 registers stay inside the marker ring at either diameter',
  SIX_NINE_TWELVE_DIAS.every((dia) => {
    const regs = context.dialRegisters({ dia, subdials: '6912' });
    return regs.dist + regs.r < dia / 2 - 4.1;
  }),
  SIX_NINE_TWELVE_DIAS.map((dia) => {
    const regs = context.dialRegisters({ dia, subdials: '6912' });
    return dia + ': ' + (regs.dist + regs.r).toFixed(2);
  }).join(' | '));
const designer7750 = context.customDialPart({ brand: 'AURORA', sub: 'AUTOMATIC' }, mv7750, null);
const designer7750Spec = context.dialSpecText(designer7750, mv7750, null);
check('a 7750 one-off is cut at Ø30.0 and its spec says so',
  designer7750.dia === 30 && /Ø30\.00 mm/.test(designer7750Spec),
  'dia ' + designer7750.dia + ' · ' + (designer7750Spec.match(/Ø30\.00 mm[^\n]*/) || [''])[0]);
/* A date window at 6 is a hole through whatever sits on that axis, and the 6-9-12 face has a
 * register there. The designer must not offer it and the part must not take it. */
check('a register on the 6 o\'clock axis is what takes the window away',
  context.dialHasRegisterAt('6912', 180) && context.dialHasRegisterAt('369', 180) &&
    !context.dialHasRegisterAt('39', 180) && !context.dialHasRegisterAt(null, 180),
  ['6912', '369', '39'].map((l) => l + '=' + context.dialHasRegisterAt(l, 180)).join(' '));
const window7750 = context.customDialPart({ datePos: '6' }, mv7750, null);
check('a 6-9-12 face keeps its window at 3 even when asked for 6',
  window7750.date === 'date3' && !/<rect x="-1\.7"/.test(context.dialFaceSvg(window7750)),
  window7750.date);
const windowNH35 = context.customDialPart({ datePos: '6' }, NH35, null);
check('a plain date movement still takes a window at 6',
  windowNH35.date === 'date6' && /<rect x="-1\.7"/.test(context.dialFaceSvg(windowNH35)),
  windowNH35.date);
const voice369 = textPlacements(Object.assign({}, CATALOG.dials.find((d) => d.id === 'd_panda'),
  { brand: 'AURORA', sub: 'AUTOMATIC' }));
check('the 3-6-9 and 3-and-9 text stays where it was',
  Math.abs(voice369[0].y + voice369[0].rr * 0.5) < 0.01 &&
    Math.abs(voice369[0].size - voice369[0].rr * 0.135) < 0.01 &&
    Math.abs(voice369[1].y - voice369[0].rr * 0.52) < 0.01,
  JSON.stringify(voice369.map((t) => [t.text, t.y, t.size])));
/* The two-register layout is the other one that was never measured: its text sits at 12 and 6,
 * and its registers at 3 and 9, so the lettering has to clear both discs. */
const voice39 = textPlacements(Object.assign({}, CATALOG.dials.find((d) => d.id === 'd_st19_black'),
  { brand: 'AURORA', sub: 'AUTOMATIC' }));
check('a 3-and-9 dial keeps its text at 12 and 6, clear of both registers', (() => {
  const rr = voice39[0].rr;
  const regs = context.dialRegisters({ dia: 30, subdials: '39' });
  const discTop = regs.dist - regs.r;
  const brand = voice39.find((t) => t.text === 'AURORA');
  const sub = voice39.find((t) => t.text === 'AUTOMATIC');
  return !!brand && !!sub && voice39.length === 2 &&
    Math.abs(brand.y + rr * 0.5) < 0.01 && Math.abs(brand.size - rr * 0.135) < 0.01 &&
    Math.abs(sub.y - rr * 0.52) < 0.01 && Math.abs(sub.size - rr * 0.085) < 0.01 &&
    -brand.y - brand.size / 2 >= discTop + INK_GAP && sub.y - sub.size / 2 >= discTop + INK_GAP;
})(), JSON.stringify(voice39.map((t) => [t.text, t.y, t.size])));
/* A 6-9-12 face has no clear band above or below its registers once the text is set there, so
 * a logo put at the top or bottom is drawn at the dial centre, clear of the printed brand. */
const logoPart = (pos, mv) => context.customDialPart({
  logo: { data: 'data:image/png;base64,AA', name: 'mark.png', w: 1, h: 1, size: 6, pos }
}, mv, null);
const logoBox = (part) => {
  const m = context.dialFaceSvg(part).match(/<image x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
  return m ? { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) } : null;
};
check('a 6-9-12 face puts a top or bottom logo at the centre, not over the text', (() => {
  const top = logoPart('top', mv7750);
  const bottom = logoPart('bottom', mv7750);
  const custom = logoPart('custom', mv7750);
  const box = logoBox(top);
  return top.logo.pos === 'center' && bottom.logo.pos === 'center' && custom.logo.pos === 'custom' &&
    !!box && Math.abs(box.y + box.h / 2) < 0.01 && Math.abs(box.x + box.w / 2) < 0.01;
})(), JSON.stringify([logoPart('top', mv7750).logo.pos, logoBox(logoPart('top', mv7750))]));
check('a plain or 3-6-9 face keeps a logo where it was put', (() => {
  const top = logoPart('top', NH35);
  const bottom = logoPart('bottom', NH35);
  const box = logoBox(top);
  const rr = top.dia / 2;
  return top.logo.pos === 'top' && bottom.logo.pos === 'bottom' &&
    !!box && Math.abs(box.y + box.h / 2 + rr * 0.72) < 0.01;
})(), JSON.stringify([logoPart('top', NH35).logo.pos, logoBox(logoPart('top', NH35))]));
/* A centred emblem is held to the clear disc the 6-9-12 registers leave, so a wide one cannot
 * print over them — while a plain face, or a custom position on that face, keeps what it asked for. */
const wideMark = (mv, w, h, pos) => context.customDialPart({
  logo: { data: 'data:image/png;base64,AA', name: 'mark.png', w, h, size: 14, pos: pos || 'top' }
}, mv, null);
const cornerGap = (part) => {
  const box = logoBox(part);
  const regs = context.dialRegisters(part);
  return box ? regs.dist - regs.r - Math.hypot(box.w / 2, box.h / 2) : NaN;
};
check('a centred logo on a 6-9-12 face is cut back to the clear disc', (() => {
  const wide = wideMark(mv7750, 4, 1);
  const square = wideMark(mv7750, 1, 1);
  const plain = wideMark(NH35, 4, 1);
  const custom = wideMark(mv7750, 4, 1, 'custom');
  return wide.logo.size < 14 && square.logo.size < 14 && square.logo.size < wide.logo.size &&
    plain.logo.size === 14 && custom.logo.size === 14 &&
    cornerGap(wide) >= INK_GAP && cornerGap(square) >= INK_GAP;
})(), JSON.stringify([
  ['wide', wideMark(mv7750, 4, 1).logo.size.toFixed(2), cornerGap(wideMark(mv7750, 4, 1)).toFixed(2)],
  ['square', wideMark(mv7750, 1, 1).logo.size.toFixed(2), cornerGap(wideMark(mv7750, 1, 1)).toFixed(2)],
  ['plain', wideMark(NH35, 4, 1).logo.size, 'custom', wideMark(mv7750, 4, 1, 'custom').logo.size]]));
/* The cap is per layout, because each layout's registers sit at their own distance: a centred
 * emblem has to clear the nearest of them whatever the face is. */
const vk63 = CATALOG.movements.find((m) => m.id === 'vk63');
const st1901 = CATALOG.movements.find((m) => m.id === 'st1901');
const capOf = (mv, pos) => {
  const part = wideMark(mv, 1, 1, pos);
  return { size: part.logo.size, gap: cornerGap(part), layout: part.subdials };
};
check('a centred logo on a 3-6-9 face is cut back to its clear disc', (() => {
  const c = capOf(vk63, 'center');
  return c.layout === '369' && c.size < 14 && c.gap >= INK_GAP;
})(), JSON.stringify(capOf(vk63, 'center')));
check('a centred logo on a 3-and-9 face is cut back to its clear disc', (() => {
  const c = capOf(st1901, 'center');
  return c.layout === '39' && c.size < 14 && c.gap >= INK_GAP;
})(), JSON.stringify(capOf(st1901, 'center')));
check('the centre cap leaves a top or bottom logo alone', (() => {
  return [vk63, st1901, NH35].every((mv) => wideMark(mv, 1, 1, 'top').logo.size === 14);
})(), JSON.stringify([vk63, st1901, NH35].map((mv) => wideMark(mv, 1, 1, 'top').logo.size)));
/* ---------------- custom marker artwork and a second logo ---------------- */

const MARKER_ART = { data: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIyMCI+PHJlY3Qgd2lkdGg9IjEwIiBoZWlnaHQ9IjIwIiBmaWxsPSIjYzM5Ii8+PC9zdmc+', name: 'marker.svg', w: 10, h: 20 };
const SECOND_LOGO = { data: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIxMCI+PHJlY3Qgd2lkdGg9IjIwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjMzY5Ii8+PC9zdmc+', name: 'lower.svg', w: 20, h: 10 };
const markerArtPart = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  markerArt: MARKER_ART, markerArtTurn: true, indices: 'applied'
}), NH35, null);
const markerArtSvg = context.dialFaceSvg(markerArtPart);
const markerArtCount = (markerArtSvg.match(/data-marker-art="1"/g) || []).length;
check('custom marker artwork replaces the drawn markers at every visible hour',
  markerArtPart.markerArt && markerArtPart.markerArt.data === MARKER_ART.data &&
    markerArtPart.markerArtTurn === true && markerArtCount === 11 &&
    /<g transform="rotate\([0-9]+\)"><image [^>]*data-marker-art="1"\/>/.test(markerArtSvg) &&
    !/data-raised-index/.test(markerArtSvg) && !/NaN|undefined/.test(markerArtSvg),
  markerArtCount + ' images');
const markerArtUpright = context.dialFaceSvg(context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  markerArt: MARKER_ART, markerArtTurn: false, indices: 'applied'
}), NH35, null));
check('marker artwork can stay upright instead of turning with the hour',
  /<image [^>]*data-marker-art="1"\/>/.test(markerArtUpright) &&
    !/<g transform="rotate\([0-9]+\)"><image [^>]*data-marker-art/.test(markerArtUpright));
const markerArtFew = context.dialFaceSvg(context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  markerArt: MARKER_ART, visibleHours: [0, 1, 2], indices: 'applied'
}), NH35, null));
const markerArtChrono = context.dialFaceSvg(context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  markerArt: MARKER_ART, indices: 'applied', markerSpread: 4
}), vk63, null));
const markerArtChronoCount = (markerArtChrono.match(/data-marker-art="1"/g) || []).length;
const markerArtHidden = context.dialIndexHidden({ dia: 28.5, subdials: '369', markerArt: MARKER_ART, markerSpread: 4, indices: 'applied' });
check('marker artwork follows the visible-hours checkboxes and leaves register hours clear',
  (markerArtFew.match(/data-marker-art="1"/g) || []).length === 3 &&
    markerArtChronoCount < markerArtCount && markerArtHidden[3] && markerArtHidden[6] && markerArtHidden[9],
  [(markerArtFew.match(/data-marker-art="1"/g) || []).length, markerArtChronoCount,
    markerArtHidden.map((h) => h ? 1 : 0).join('')].join(' / '));
const markerArtSpec = context.dialSpecText(markerArtPart, NH35, null);
check('the maker spec records the marker artwork, format and orientation',
  /^Marker artwork \.+ marker\.svg$/m.test(markerArtSpec) &&
    /^Marker art format \.+ vector \(SVG\), embedded$/m.test(markerArtSpec) &&
    /^Marker art layout \.+ Replaces hour markers · turns with each hour · marker size and spread apply$/m.test(markerArtSpec) &&
    /marker artwork is embedded as an image/.test(markerArtSpec) &&
    /Markers \.+ Custom marker artwork|Markers \.+ custom marker artwork/.test(markerArtSpec), (markerArtSpec.match(/^Marker art.*$/gm) || []).join(' | '));
check('custom marker artwork survives a movement re-cut and a library round trip',
  context.dialDesignForMovement({ markerArt: MARKER_ART, markerArtTurn: false }).markerArt.data === MARKER_ART.data &&
    context.dialDesignForMovement({ markerArt: MARKER_ART, markerArtTurn: false }).markerArtTurn === false &&
    JSON.parse(context.dialLibraryFileText({ markerArt: MARKER_ART, markerArtTurn: true }, 'cd_m')).library[0].design.markerArt.data === MARKER_ART.data);
const bothLogosPart = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  logo: { data: IMAGE_FACE.data, name: 'upper.svg', w: 10, h: 5, size: 6, pos: 'top' },
  logo2: SECOND_LOGO
}), NH35, null);
const bothLogosSvg = context.dialFaceSvg(bothLogosPart);
const bothLogoBoxes = [...bothLogosSvg.matchAll(/<image x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*?(data-logo="lower")?\/>/g)]
  .map((m) => ({ x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]), lower: !!m[5] }));
const lowerBox = bothLogoBoxes.find((b) => b.lower);
check('a second logo draws at 6 o\'clock beside the upper logo',
  bothLogosPart.logo2 && bothLogosPart.logo2.name === 'lower.svg' && bothLogosPart.logo2.size === 4 &&
    bothLogoBoxes.length === 2 && !!lowerBox &&
    Math.abs(lowerBox.y + lowerBox.h / 2 - (bothLogosPart.dia / 2) * 0.72) < 0.01 &&
    Math.abs(lowerBox.w - 4) < 0.01,
  JSON.stringify(bothLogoBoxes));
const bothLogosSpec = context.dialSpecText(bothLogosPart, NH35, null);
const singleLogoSpec = context.dialSpecText(logoPart('top', NH35), NH35, null);
check('the spec names both logos and leaves a single-logo spec unchanged',
  /^Lower logo \.+ lower\.svg$/m.test(bothLogosSpec) && /^Lower format \.+ vector \(SVG\), embedded$/m.test(bothLogosSpec) &&
    /^Lower placement \.+ Below the text at 6$/m.test(bothLogosSpec) &&
    /^Lower width \.+ 4\.0 mm \(proportional\)$/m.test(bothLogosSpec) &&
    /lower logo is embedded as an image/.test(bothLogosSpec) &&
    !/Lower logo/.test(singleLogoSpec) && /^File \.+ mark\.png$/m.test(singleLogoSpec),
  (bothLogosSpec.match(/^Lower.*$/gm) || []).join(' | '));
const lowerFull = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  logo: null, logo2: SECOND_LOGO
}), NH35, null);
check('a lower logo alone draws and clears the 6-9-12 registers',
  /data-logo="lower"/.test(context.dialFaceSvg(lowerFull)) &&
    context.dialSpecText(lowerFull, NH35, null).indexOf('Lower logo') !== -1 &&
    context.dialLayoutLogoBox(context.customDialPart({ logo2: SECOND_LOGO }, mv7750, null), true).top > 0 &&
    context.dialImageValid(SECOND_LOGO) && !context.dialImageValid({ data: 'not-an-image' }) &&
    !context.customDialPart({ logo2: { data: 'nope', name: 'bad' }, markerArt: { data: 'nope' } }, NH35, null).logo2 &&
    !context.customDialPart({ markerArt: { data: 'nope' } }, NH35, null).markerArt);
const maExport = context.dialExportSvg(markerArtPart, NH35);
const bothExport = context.dialExportSvg(bothLogosPart, NH35);
check('the exported SVG embeds the marker artwork and both logos',
  /data-marker-art="1"/.test(maExport) && /marker\.svg|PHN2Zy/.test(maExport) &&
    (bothExport.match(/data-logo="lower"/g) || []).length === 1 &&
    bothExport.indexOf('data-logo="lower"') > bothExport.indexOf('<image '));

/* Printed ink follows the base: an ivory field with the light accent that suits its markers used
 * to leave the brand and sub lines all but invisible. */
const inkOf = (part) => {
  const svg = context.dialTextSvg(part, part.dia / 2);
  return [...svg.matchAll(/fill="([^"]+)"/g)].map((m) => m[1]);
};
const ivoryFace = context.customDialPart(
  { color: '#efe7d8', accent: '#e6e9ec', brand: 'AURORA', sub: 'AUTOMATIC' }, mv7750, null);
const blackFace = context.customDialPart(
  { color: '#171b20', accent: '#e2e7ec', brand: 'AURORA', sub: 'AUTOMATIC' }, mv7750, null);
check('a light dial prints its text in a dark ink', (() => {
  const inks = inkOf(ivoryFace);
  return inks.length === 2 && inks.every((c) => c === '#20242a') &&
    context.dialContrast('#20242a', ivoryFace.color) >= 3 &&
    context.dialContrast(ivoryFace.accent, ivoryFace.color) < 3;
})(), JSON.stringify([inkOf(ivoryFace), ivoryFace.color]));
check('a dark dial keeps the accent its text was set in', (() => {
  const inks = inkOf(blackFace);
  return inks.length === 2 && inks.every((c) => c === blackFace.accent) &&
    context.dialContrast(blackFace.accent, blackFace.color) >= 3;
})(), JSON.stringify([inkOf(blackFace), blackFace.color]));
check('the maker spec names a text ink that is not the index ink', (() => {
  const spec = context.dialSpecText(ivoryFace, mv7750, null);
  const plain = context.dialSpecText(blackFace, mv7750, null);
  return /Text ink[^\n]*#20242A/.test(spec) && /not the index ink/.test(spec) && !/Text ink/.test(plain);
})(), (context.dialSpecText(ivoryFace, mv7750, null).match(/Text ink[^\n]*/) || [''])[0]);

/* Print ink is its own swatch choice: text, numerals, tracks, printed markers and register
 * scales. With no ink the design follows the accent as before; a chosen ink leaves applied
 * metal markers on the accent and prints everything else in the chosen ink. */
const countInk = (str, re) => (str.match(re) || []).length;
const inkNh35 = CATALOG.movements.find((m) => m.id === 'nh35');
const inkNh34 = CATALOG.movements.find((m) => m.id === 'nh34');
const inkVk63 = CATALOG.movements.find((m) => m.id === 'vk63');
const inkDefault = context.defaultDialDesign();
check('the default design has no print ink and follows the index colour',
  inkDefault.ink === null &&
    context.dialPrintInk(context.customDialPart(Object.assign({}, inkDefault, { metal: '#d8b46a' }), inkNh35, null)) === '#d8b46a');
check('the swatch list covers metal and print inks',
  Array.isArray(context.DIAL_PRINT_INKS) && context.DIAL_PRINT_INKS.length >= 8 &&
    context.DIAL_PRINT_INKS.every((c) => /^#[0-9a-f]{6}$/i.test(c.v) && c.label),
  (context.DIAL_PRINT_INKS || []).map((c) => c.label).join(', '));
const inkDesign = Object.assign({}, inkDefault, {
  color: '#132a45', metal: '#dfe6ee', ink: '#d97b29', indices: 'printed',
  numerals: 'roman', layout: 'quarter', brand: 'AURORA', sub: 'AUTOMATIC'
});
const inkPart = context.customDialPart(inkDesign, inkNh35, null);
check('the part carries the chosen print ink into drawing, spec and save',
  inkPart.ink === '#d97b29' && inkPart.accent === '#dfe6ee');
const inkSvg = context.dialFaceSvg(inkPart);
check('a print ink swatch colours the text, numerals, track and printed markers',
  countInk(inkSvg, /fill="#d97b29"/g) >= 10 && countInk(inkSvg, /stroke="#d97b29"/g) >= 60,
  countInk(inkSvg, /fill="#d97b29"/g) + ' fills, ' + countInk(inkSvg, /stroke="#d97b29"/g) + ' strokes');
check('applied markers keep the index colour while the print takes the ink', (() => {
  const p = context.customDialPart(Object.assign({}, inkDesign, { indices: 'applied', numerals: 'none', layout: 'full' }), inkNh35, null);
  const svg = context.dialFaceSvg(p);
  return countInk(svg, /fill="#dfe6ee"/g) >= 10 && countInk(svg, /fill="#d97b29"/g) === 2 &&
    countInk(svg, /stroke="#d97b29"/g) >= 60;
})(), 'applied markers, printed text and minute track');
check('chronograph register scales print in the chosen ink', (() => {
  const p = context.customDialPart(Object.assign({}, inkDesign, { indices: 'applied', numerals: 'none', layout: 'full', brand: '', sub: '' }), inkVk63, null);
  const svg = context.dialFaceSvg(p);
  return countInk(svg, /stroke="#d97b29"/g) >= 60 + 3 * 12 && countInk(svg, /fill="#d97b29"/g) >= 3;
})(), 'minute track and three register scales');
check('the 24-hour track prints in the chosen ink', (() => {
  const p = context.customDialPart(Object.assign({}, inkDesign, { indices: 'applied', numerals: 'none', layout: 'full', brand: '', sub: '' }), inkNh34, null);
  return countInk(context.dialFaceSvg(p), /stroke="#d97b29"/g) >= 60 + 24;
})());
const lowInkPart = context.customDialPart(Object.assign({}, inkDesign, { ink: '#132a45' }), inkNh35, null);
check('text drops to a readable ink when the chosen print ink is too close to the base', (() => {
  const inks = [...context.dialTextSvg(lowInkPart, lowInkPart.dia / 2).matchAll(/fill="([^"]+)"/g)].map((m) => m[1]);
  return inks.length === 2 && inks.every((c) => c === '#eef1f4') &&
    countInk(context.dialFaceSvg(lowInkPart), /stroke="#132a45"/g) >= 60;
})(), JSON.stringify([...context.dialTextSvg(lowInkPart, lowInkPart.dia / 2).matchAll(/fill="([^"]+)"/g)].map((m) => m[1])));
const inkSpec = context.dialSpecText(inkPart, inkNh35, null);
const lowInkSpec = context.dialSpecText(lowInkPart, inkNh35, null);
check('the maker spec names the print ink and any text ink that had to change',
  /Print ink \.+ #D97B29 — text, numerals, tracks, printed markers and register scales/.test(inkSpec) &&
    /COLOUR REFERENCES[\s\S]*Print ink \.+ #D97B29 · Pantone/.test(inkSpec) &&
    /Print ink reference is the nearest match from the screen colour — not a picked swatch\./.test(inkSpec) &&
    /Text ink[^\n]*#EEF1F4[^\n]*not the print ink/.test(lowInkSpec) &&
    /Index colour \.+ Steel \(#DFE6EE\)/.test(inkSpec) &&
    /COLOUR REFERENCES[\s\S]*Index colour \.+ Steel · Pantone 877 C/.test(inkSpec),
  (inkSpec.match(/Print ink .*/) || [''])[0]);
/* Readability warnings share one rule set: print ink on the base, applied markers on the base,
 * and register scales on their own plate, all against the same 3:1 floor as the text fallback. */
const readabilityPart = (changes, mv) => context.customDialPart(Object.assign({}, inkDefault, {
  color: '#132a45', metal: '#dfe6ee', ink: '#d97b29', indices: 'applied', numerals: 'none',
  layout: 'full', brand: 'AURORA', sub: 'AUTOMATIC', track: true
}, changes), mv || inkNh35, null);
const notesOf = (part) => context.dialReadabilityNotes(part);
check('a dial with readable print ink, markers and track has no readability warnings', (() => {
  const clean = readabilityPart({ ink: '#d97b29', color: '#132a45', metal: '#dfe6ee' });
  const light = readabilityPart({ ink: '#1d2126', color: '#efe7d8', metal: '#1d2126' });
  return notesOf(clean).length === 0 && notesOf(light).length === 0 &&
    notesOf(readabilityPart({ ink: '#f2f4f6', subColor: '#132a45' }, inkVk63)).length === 0;
})(), JSON.stringify([
  notesOf(readabilityPart({ ink: '#d97b29' })),
  notesOf(readabilityPart({ ink: '#1d2126', color: '#efe7d8', metal: '#1d2126' }))]));
check('low print ink warns about the base, the print work and the text switch', (() => {
  const low = readabilityPart({ ink: '#1d2126', color: '#132a45', indices: 'printed', numerals: 'roman', layout: 'quarter' });
  const notes = notesOf(low);
  return notes.length === 1 &&
    /^Print ink #1D2126 is only 1\.1:1 against the base #132A45 \(below 3:1\)\./.test(notes[0]) &&
    /It will look faint on printed markers, printed numerals and the minute track\./.test(notes[0]) &&
    /Text switches to #EEF1F4 so it stays readable\./.test(notes[0]);
})(), JSON.stringify(notesOf(readabilityPart({ ink: '#1d2126', indices: 'printed', numerals: 'roman', layout: 'quarter' }))));
check('print ink matched to the index colour says so when it is too close to a light base', (() => {
  const low = readabilityPart({ color: '#efe7d8', metal: '#dfe6ee', ink: null, track: true });
  const notes = notesOf(low);
  return notes.length === 2 &&
    /^Print ink \(matched to the index colour\) #DFE6EE is only 1\.0:1 against the base #EFE7D8 \(below 3:1\)\./.test(notes[0]) &&
    /It will look faint on the minute track\./.test(notes[0]) &&
    /Text switches to #20242A so it stays readable\./.test(notes[0]) &&
    /^Applied markers #DFE6EE are only 1\.0:1 against the base #EFE7D8 \(below 3:1\)\.$/.test(notes[1]);
})(), JSON.stringify(notesOf(readabilityPart({ color: '#efe7d8', metal: '#dfe6ee', ink: null }))));
check('a low print ink names only the tracks and numerals the face actually draws', (() => {
  const tracksOff = readabilityPart({ ink: '#1d2126', color: '#132a45', indices: 'printed', numerals: 'roman', layout: 'full', track: false, brand: '', sub: '' });
  const gmtOnly = readabilityPart({ ink: '#1d2126', color: '#132a45', track: false, brand: '', sub: '' }, inkNh34);
  const minuteOnly = readabilityPart({ ink: '#1d2126', color: '#132a45', indices: 'applied', numerals: 'none', brand: '', sub: '' });
  return /It will look faint on printed markers and printed numerals\./.test(notesOf(tracksOff)[0]) &&
    notesOf(tracksOff)[0].indexOf('minute track') < 0 &&
    /It will look faint on the 24-hour track\./.test(notesOf(gmtOnly)[0]) &&
    notesOf(gmtOnly)[0].indexOf('minute track') < 0 &&
    /It will look faint on the minute track\./.test(notesOf(minuteOnly)[0]);
})(), JSON.stringify([
  notesOf(readabilityPart({ ink: '#1d2126', indices: 'printed', numerals: 'roman', layout: 'full', track: false, brand: '', sub: '' })),
  notesOf(readabilityPart({ ink: '#1d2126', track: false, brand: '', sub: '' }, inkNh34))]));
check('register scales warn when the print ink is close to their own plate', (() => {
  const panda = readabilityPart({ color: '#132a45', metal: '#dfe6ee', ink: '#f2f4f6', subColor: '#f2f4f6' }, inkVk63);
  const fallback = readabilityPart({ color: '#132a45', ink: '#1d2126', subColor: null, brand: '', sub: '' }, inkVk63);
  const pandaNotes = notesOf(panda);
  const fallbackNotes = notesOf(fallback);
  return pandaNotes.length === 1 &&
    pandaNotes[0] === 'Register scales #F2F4F6 are only 1.0:1 against the register colour #F2F4F6 (below 3:1).' &&
    fallbackNotes.length === 2 &&
    /^Print ink #1D2126 is only 1\.1:1 against the base #132A45/.test(fallbackNotes[0]) &&
    /^Register scales #1D2126 are only 1\.1:1 against the register colour #011833 \(below 3:1\)\.$/.test(fallbackNotes[1]);
})(), JSON.stringify([
  notesOf(readabilityPart({ color: '#132a45', ink: '#f2f4f6', subColor: '#f2f4f6' }, inkVk63)),
  notesOf(readabilityPart({ color: '#132a45', ink: '#1d2126', subColor: null, brand: '', sub: '' }, inkVk63))]));
/* Layout and surface warnings: lettering against markers, registers, date window and logo, lume
 * against the base, and print over a dial face image. */
const layoutPart = (changes, mv) => context.customDialPart(Object.assign({}, inkDefault, {
  color: '#132a45', metal: '#dfe6ee', ink: null, indices: 'applied', numerals: 'none',
  layout: 'full', brand: 'AURORA', sub: 'AUTOMATIC', lume: 'C3', track: true, datePos: '3'
}, changes), mv || inkNh35, null);
const layoutNotes = (part) => context.dialLayoutNotes(part);
check('a clean dial with clear lettering, lume and no face image has no layout warnings', (() => {
  const clean = layoutPart({});
  const noSub = layoutPart({ sub: '' }, inkVk63);
  return layoutNotes(clean).length === 0 && layoutNotes(noSub).length === 0;
})(), JSON.stringify([layoutNotes(layoutPart({})), layoutNotes(layoutPart({ sub: '' }, inkVk63))]));
check('long brand lettering warns with its estimated width and the markers it runs into', (() => {
  const notes = layoutNotes(layoutPart({ brand: 'MWMWMWMWMWMWMW' }));
  return notes.length === 1 &&
    notes[0] === 'Brand text "MWMWMWMWMWMWMW" is about 26.9 mm wide and runs into the 2 o\'clock marker and the 10 o\'clock marker.';
})(), JSON.stringify(layoutNotes(layoutPart({ brand: 'MWMWMWMWMWMWMW' }))));
check('sub text on a 3-6-9 chronograph warns when it runs into the 6 o\'clock register', (() => {
  const notes = layoutNotes(layoutPart({}, inkVk63));
  return notes.length === 1 &&
    notes[0] === 'Sub text "AUTOMATIC" is about 8.4 mm wide and runs into the 6 o\'clock register.';
})(), JSON.stringify(layoutNotes(layoutPart({}, inkVk63))));
check('long sub text also warns when it reaches a 4:30 date window', (() => {
  const notes = layoutNotes(layoutPart({ sub: 'WWWWWWWWWW' }, inkVk63));
  return notes.length === 1 &&
    notes[0] === 'Sub text "WWWWWWWWWW" is about 12.4 mm wide and runs into the 6 o\'clock register and the date window.';
})(), JSON.stringify(layoutNotes(layoutPart({ sub: 'WWWWWWWWWW' }, inkVk63))));
check('lettering warns when it runs into the logo', (() => {
  const logo = { data: 'data:image/svg+xml,%3Csvg/%3E', name: 'logo.svg', w: 1, h: 1, size: 6, pos: 'top', x: 0, y: 0 };
  const notes = layoutNotes(layoutPart({ logo: logo }));
  return notes.length === 1 &&
    notes[0] === 'Brand text "AURORA" is about 8.6 mm wide and runs into the logo.';
})(), JSON.stringify(layoutNotes(layoutPart({ logo: { data: 'data:image/svg+xml,%3Csvg/%3E', name: 'logo.svg', w: 1, h: 1, size: 6, pos: 'top', x: 0, y: 0 } }))));
check('lume warns when it is too close to a light base, but not when no lume is drawn', (() => {
  const low = layoutNotes(layoutPart({ color: '#efe7d8' }));
  const none = layoutNotes(layoutPart({ color: '#efe7d8', lume: 'none' }));
  const printed = layoutNotes(layoutPart({ color: '#efe7d8', indices: 'printed', lume: 'C3' }));
  return low.length === 1 &&
    /^C3 \(green\) lume #D3E2B4 is only 1\.\d:1 against the base #EFE7D8 \(below 3:1\); it will be faint in daylight\.$/.test(low[0]) &&
    none.length === 0 && printed.length === 0;
})(), JSON.stringify([layoutNotes(layoutPart({ color: '#efe7d8' })), layoutNotes(layoutPart({ color: '#efe7d8', lume: 'none' })), layoutNotes(layoutPart({ color: '#efe7d8', indices: 'printed' }))]));
check('print over a dial face image warns, and an empty face image does not', (() => {
  const face = { data: 'data:image/svg+xml,%3Csvg/%3E', name: 'face.svg', w: 1, h: 1, zoom: 1, x: 0, y: 0 };
  const notes = layoutNotes(layoutPart({ face: face }));
  const bare = layoutNotes(layoutPart({ face: face, brand: '', sub: '', indices: 'none', numerals: 'none', track: false }));
  return notes.length === 1 &&
    /^A dial face image sits under the print, so the base colour #132A45 does not show its contrast/.test(notes[0]) &&
    /check the lettering, markers, tracks and lume against the image itself\.$/.test(notes[0]) && bare.length === 0;
})(), JSON.stringify([layoutNotes(layoutPart({ face: { data: 'data:image/svg+xml,%3Csvg/%3E', name: 'face.svg', w: 1, h: 1, zoom: 1, x: 0, y: 0 } }))]));
/* The on-the-watch preview puts sample hands and a case ring over the true-scale dial so hand
 * overlap and weak markers show before a quote. */
const onWatchOf = (design, mv) => context.dialOnWatchSvg(context.customDialPart(design || {}, mv, null), mv);
const watchNh35 = onWatchOf({}, inkNh35);
check('the on-watch preview frames the dial with a case ring, date window and sample hands', (() => {
  return /data-watch="case"/.test(watchNh35) &&     /data-watch="dial"/.test(watchNh35) &&
    /data-watch="hands"/.test(watchNh35) &&
    /transform="rotate\(305\.00\)" data-watch-hand="hour"/.test(watchNh35) &&
    /transform="rotate\(60\.00\)" data-watch-hand="minute"/.test(watchNh35) &&
    /transform="rotate\(180\.00\)" data-watch-hand="second"/.test(watchNh35) &&
    watchNh35.indexOf('data-watch="dial"') < watchNh35.indexOf('data-watch="hands"') &&
    watchNh35.indexOf('data-watch="hands"') < watchNh35.lastIndexOf('fill="url(#dialWatchGlass)"') &&
    /fill="#f1efe8"/.test(watchNh35) && />5<\/text>/.test(watchNh35) &&
    /data-watch-hand="gmt"/.test(watchNh35) === false;
})(), watchNh35.slice(watchNh35.indexOf('data-watch="hands"'), watchNh35.indexOf('data-watch="hands"') + 190));
check('the on-watch date window follows the movement', (() => {
  const dayDate = onWatchOf({}, CATALOG.movements.find((m) => m.id === 'nh36'));
  const noDate = onWatchOf({}, CATALOG.movements.find((m) => m.id === 'nh38'));
  return /TUE/.test(dayDate) && />5<\/text>/.test(dayDate) &&
    !/fill="#f1efe8"/.test(noDate) && !/>5<\/text>/.test(noDate);
})(), 'NH36 day-date window; NH38 has none');
check('a chronograph preview rests its centre hand at 12 and adds register hands', (() => {
  const chrono = onWatchOf({}, inkVk63);
  const regs = chrono.slice(chrono.indexOf('data-watch-registers="1">'));
  return /data-watch-hand="chrono"/.test(chrono) && !/data-watch-hand="second"/.test(chrono) &&
    /transform="rotate\(305\.00\)" data-watch-hand="hour"/.test(chrono) &&
    /transform="rotate\(60\.00\)" data-watch-hand="minute"/.test(chrono) &&
    (regs.match(/<line/g) || []).length === 3;
})(), (onWatchOf({}, inkVk63).split('data-watch-registers="1">')[1].match(/<line/g) || []).length + ' register needles');
check('a GMT preview adds the GMT arrow and a square dial gets a square case ring', (() => {
  const gmt = onWatchOf({}, inkNh34);
  const square = onWatchOf({ shape: 'square' }, inkNh35);
  const roundCase = watchNh35.split('data-watch="dial"')[0];
  const squareCase = square.split('data-watch="dial"')[0];
  return /transform="rotate\(182\.50\)" data-watch-hand="gmt"/.test(gmt) &&
    /data-watch="case"><g filter="url\(#dialWatchCaseShadow\)"><circle /.test(roundCase) &&
    /data-watch="case"><g filter="url\(#dialWatchCaseShadow\)"><rect /.test(squareCase);
})(), 'GMT arrow and square case ring');
/* The on-watch preview takes the case and crown on the bench, so a turned crown stays turned
 * and a shaped or finished case is not drawn as a plain steel circle. */
const onWatchWith = (design, caseId, crownId) => {
  const cs = CATALOG.cases.find((c) => c.id === caseId);
  const cw = CATALOG.crowns.find((c) => c.id === crownId);
  return context.dialOnWatchSvg(
    context.customDialPart(design || {}, inkNh35, null, cs && cs.dialOpening), inkNh35,
    { case: cs, crown: cw });
};
check('the on-watch preview draws the selected case shape, finish and crown', (() => {
  const diver = onWatchWith({}, 'c40diver', 'w_sii_dt');
  const cushion = onWatchWith({}, 'c42cushion', 'w_sii_dt');
  const tonneau = onWatchWith({}, 'c36tonneau', 'w_sii_dt');
  const pvd = onWatchWith({}, 'c42pilot', 'w_sii_dt');
  const square = onWatchWith({ shape: 'square' }, 'c38square', 'w_sii_dt');
  const body = (svg) => svg.slice(svg.indexOf('<g data-watch="case">'), svg.indexOf('<g data-watch="dial">'));
  return /<circle r="20" data-watch-case="round" data-watch-finish="steel" fill="url\(#dialWatchTone_steel\)"/.test(body(diver)) &&
    /data-watch-crown="90" data-watch-crown-shape="coin" data-watch-crown-dia="6"/.test(body(diver)) &&
    /<rect [^>]*data-watch-case="cushion"/.test(body(cushion)) &&
    /<path d="M[^"]*C[^"]*" data-watch-case="tonneau"/.test(body(tonneau)) &&
    /data-watch-finish="black-pvd" fill="url\(#dialWatchTone_finishBlackPvd\)"/.test(body(pvd)) &&
    /<rect [^>]*data-watch-case="square"/.test(body(square)) &&
    context.dialWatchSpan(context.customDialPart({}, inkNh35, null), CATALOG.cases.find((c) => c.id === 'c40diver')) === 50;
})(), 'case shape, finish, crown and span');
check('the lume preview keeps the selected case and crown', (() => {
  const cs = CATALOG.cases.find((c) => c.id === 'c40diver');
  const cw = CATALOG.crowns.find((c) => c.id === 'w_sii_dt');
  const lume = context.dialLumeSvg(context.customDialPart({}, inkNh35, null, cs.dialOpening), inkNh35,
    { case: cs, crown: cw });
  return /data-watch-case="round" data-watch-finish="steel"/.test(lume) &&
    /data-watch-crown="90"[^>]*data-watch-crown-shape="coin"/.test(lume) &&
    /x="-25" y="-25" width="50" height="50" fill="#05070a"/.test(lume);
})(), 'case and crown in lume room');
/* The lume preview dims the watch scene and glows only the lume-filled parts. */
const lumeOf = (design, mv) => context.dialLumeSvg(context.customDialPart(design || {}, mv, null), mv);
const lumePart = (svg, name) => {
  const m = svg.match(new RegExp('<g data-lume="' + name + '">([\\s\\S]*?)<\\/g>'));
  return m ? m[1] : '';
};
const lumeApplied = lumeOf({ indices: 'applied', numerals: 'none', lume: 'C3' }, inkNh35);
const lumeBlue = lumeOf({ indices: 'applied', numerals: 'none', lume: 'BGW9' }, inkNh35);
const lumeDots = lumeOf({ indices: 'dots', numerals: 'none', lume: 'C3' }, inkNh35);
const lumePrinted = lumeOf({ indices: 'printed', numerals: 'none', lume: 'C3' }, inkNh35);
const lumeNone = lumeOf({ indices: 'applied', numerals: 'none', lume: 'none' }, inkNh35);
const lumeHands = lumePart(lumeApplied, 'hands');
check('the lume preview dims the watch scene and glows the lume-filled markers and hands', (() => {
  const markersM = lumePart(lumeApplied, 'markers');
  const dotsM = lumePart(lumeDots, 'markers');
  const rects = (markersM.match(/<rect /g) || []).length;
  const roomAt = lumeApplied.indexOf('data-lume="room"');
  const markerGlowAt = lumeApplied.indexOf('data-lume="marker-glow"');
  const shadeAt = lumeApplied.indexOf('data-lume="handshade"');
  const handGlowAt = lumeApplied.indexOf('data-lume="hand-glow"');
  const roomChunk = lumeApplied.slice(roomAt, markerGlowAt);
  const shadeChunk = lumeApplied.slice(shadeAt, handGlowAt);
  return lumeApplied.indexOf('data-lume="night"') >= 0 &&
    lumeApplied.indexOf('fill="#05070a"') >= 0 &&
    roomAt >= 0 && roomAt < markerGlowAt && markerGlowAt < shadeAt && shadeAt < handGlowAt &&
    roomChunk.indexOf('data-watch="dial"') >= 0 && roomChunk.indexOf('data-watch="hands"') < 0 &&
    shadeChunk.indexOf('data-watch="hands"') >= 0 &&
    (lumeApplied.match(/filter="url\(#dialLumeGlow\)"/g) || []).length === 2 &&
    rects >= 8 && markersM.indexOf('fill="#d3e2b4"') >= 0 &&
    lumePart(lumeBlue, 'markers').indexOf('fill="#cfe4ea"') >= 0 &&
    lumePart(lumeBlue, 'markers').indexOf('#d3e2b4') < 0 &&
    dotsM.indexOf('<circle') >= 0 && lumePart(lumePrinted, 'markers') === '' &&
    (lumeHands.match(/<rect /g) || []).length >= 2 && lumeHands.indexOf('fill="#d3e2b4"') >= 0;
})(), JSON.stringify({ markers: lumePart(lumeApplied, 'markers').length,
  dots: lumePart(lumeDots, 'markers').length, hands: lumeHands.length }));
check('a design with no lume shows the dark dial without a glow', (() => {
  return lumeNone.indexOf('data-lume="night"') >= 0 &&
    lumeNone.indexOf('data-lume="room"') >= 0 &&
    lumeNone.indexOf('data-lume="handshade"') >= 0 &&
    lumeNone.indexOf('data-lume="marker-glow"') < 0 &&
    lumeNone.indexOf('data-lume="hand-glow"') < 0 &&
    lumeNone.indexOf('#d3e2b4') < 0 && lumeNone.indexOf('#cfe4ea') < 0 &&
    context.dialLumeViewLabel({ lume: 'C3' }) === 'C3 (green)' &&
    context.dialLumeViewLabel({ lume: 'BGW9' }) === 'BGW9 (blue-white)' &&
    context.dialLumeViewLabel({ lume: 'none' }) === 'no lume' &&
    context.dialLumeViewLabel({}) === 'no lume';
})(), lumeNone.indexOf('marker-glow') + ' glow marker');
check('a print ink is stored as a lower-case hex, and a non-hex value is ignored',
  context.dialInkHex('#D97B29') === '#d97b29' && context.dialInkHex('orange') === null &&
    context.customDialPart(Object.assign({}, inkDesign, { ink: 'orange' }), inkNh35, null).ink === null &&
    context.dialPrintInk({ accent: '#d8b46a', ink: 'orange' }) === '#d8b46a');
check('a print ink reference names a metallic family or the nearest swatch, never a chosen swatch', (() => {
  const gold = context.dialInkRefLine('#d8b46a');
  const orange = context.dialInkRefLine('#d97b29');
  return gold === '#D8B46A · Pantone 871 C (metallic gold)' &&
    /^#D97B29 · Pantone .+ · RAL .+$/.test(orange) && !/chosen swatch/.test(orange) &&
    context.dialInkRefLine('orange') === '';
})());
check('a metallic print ink names its own ink family instead of the coated swatch', (() => {
  const p = context.customDialPart(Object.assign({}, inkDesign, { ink: '#d8b46a', metal: '#dfe6ee' }), inkNh35, null);
  const refs = context.dialSpecText(p, inkNh35, null).split('COLOUR REFERENCES')[1] || '';
  const inkLine = (refs.match(/Print ink .*/) || [''])[0];
  const indexLine = (refs.match(/Index colour .*/) || [''])[0];
  return /#D8B46A · Pantone 871 C \(metallic gold\)/.test(inkLine) &&
    !/Pantone 465 C/.test(inkLine) && /Pantone 877 C \(metallic silver\)/.test(indexLine);
})(), 'gold print ink and steel index');
const chosenInkSpec = context.dialSpecText(context.customDialPart(
  Object.assign({}, inkDesign, { color: '#d8b46a', colorRef: '#d8b46a', ink: '#d97b29' }), inkNh35, null), inkNh35, null);
check('the colour references keep the chosen base swatch apart from the print ink nearest match',
  /Chosen swatch: the maker matches this standard reference for the base colour\./.test(chosenInkSpec) &&
    /Print ink reference is the nearest match from the screen colour — not a picked swatch\./.test(chosenInkSpec) &&
    /Metallic inks are a separate family\./.test(chosenInkSpec) && !/\(see Print\)/.test(chosenInkSpec));
check('the registers are drawn where dialRegisters puts them',
  SIX_NINE_TWELVE_DIAS.every((dia) => {
    const regs = context.dialRegisters({ dia, subdials: '6912' });
    const drawn = registerCircles(dia, '6912');
    return drawn.length === 3 && drawn.every(([x, y, r]) =>
      Math.abs(r - regs.r) < 1e-9 &&
      regs.spots.some((s) => Math.abs(s.x - x) < 1e-9 && Math.abs(s.y - y) < 1e-9));
  }),
  SIX_NINE_TWELVE_DIAS.map((dia) => {
    return dia + ': ' + JSON.stringify(registerCircles(dia, '6912'));
  }).join(' | '));

check('the register layouts are named in words',
  layoutLabel('369') === '3-6-9' && layoutLabel('39') === '3 and 9' && layoutLabel('6912') === '6, 9 and 12' &&
    context.dialLayoutLabel('6912') === '6, 9 and 12');
check('the chronograph styles offer both a two-register and a 6-9-12 movement',
  movementsForStyle('chrono').some((m) => m.subdials === '39') &&
    movementsForStyle('chrono').some((m) => m.subdials === '6912'),
  movementsForStyle('chrono').map((m) => m.id + '=' + m.subdials).join(' '));
const st19Build = {
  movement: 'st1901', case: 'c40seagull', dial: 'd_st19_black', hands: 'h_st19',
  crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_leather_black'
};
const v7750Build = {
  movement: 'm7750', case: 'c42champ', dial: 'd_7750_silver', hands: 'h_7750',
  crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_leather_black'
};
check('the two-register ST1901 builds end to end',
  blocking(st19Build).length === 0 && partOf(stateFor(st19Build), 'dial').subdials === '39',
  blocking(st19Build).join(' | '));
const vk64Mv = CATALOG.movements.find((m) => m.id === 'vk64');
const vk64Build = {
  movement: 'vk64', case: 'c40chrono', dial: 'd_vk64_panda', hands: 'h_vk64_dauphine',
  crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_leather_black'
};
check('the VK64 bicompax builds end to end',
  blocking(vk64Build).length === 0 && partOf(stateFor(vk64Build), 'dial').date === 'date6' &&
    partOf(stateFor(vk64Build), 'dial').subdials === '39vk',
  blocking(vk64Build).join(' | '));
const vk64OneOff = context.customDialPart(
  { brand: 'AURORA', sub: 'AUTOMATIC', numerals: 'arabic', layout: 'full' }, vk64Mv, null);
const vk64OneOffSpec = context.dialSpecText(vk64OneOff, vk64Mv, null);
const vk64OneOffArt = context.dialFaceSvg(vk64OneOff);
check('the VK64 one-off is cut for 24-hour at 3, 60-minute at 9 and the native 6 o\'clock window',
  vk64OneOff.date === 'date6' && vk64OneOff.subdials === '39vk' &&
    /Date window .*At 6 o'clock/.test(vk64OneOffSpec) &&
    /Registers .*3 and 9 \(per movement\) · 24-hour at 3, 60-minute at 9 · centres 7\.50 mm out/.test(vk64OneOffSpec) &&
    /Date aperture .*6 o'clock — VK64 standard cutout/.test(vk64OneOffSpec),
  (vk64OneOffSpec.match(/Registers .*/) || [''])[0]);
check('the VK64 one-off keeps its 6 o\'clock window clear of the marker, the sub text and the guide', (() => {
  const artwork = context.dialExportSvg(vk64OneOff, vk64Mv);
  return context.dialLayoutNotes(vk64OneOff).length === 0 &&
    />12<\/text>/.test(vk64OneOffArt) && !/>6<\/text>/.test(vk64OneOffArt) &&
    /<rect x="-1\.7" y="[0-9]/.test(vk64OneOffArt) &&
    /date aperture at 6</.test(artwork) && !/needs a date-wheel overlay/.test(artwork);
})(), JSON.stringify(context.dialLayoutNotes(vk64OneOff)));
const vk64WrongDate = Object.assign({}, CATALOG.dials.find((d) => d.id === 'd_vk64_panda'),
  { date: 'date3' });
const vk64DialBlock = compat('dial', CATALOG.dials.find((d) => d.id === 'd_panda'),
  stateFor({ movement: 'vk64', case: 'c40chrono' }));
const vk64DateBlock = compat('dial', vk64WrongDate,
  stateFor({ movement: 'vk64', case: 'c40chrono' }));
check('a VK64 refuses a VK63 dial and names the date window it needs',
  vk64DialBlock.level === 'block' && /Dial is cut for VK63/.test(vk64DialBlock.msg) &&
    /date window at 3, movement has a date window at 6/.test(vk64DateBlock.msg),
  vk64DialBlock.msg + ' / ' + vk64DateBlock.msg);
const vk64Seeds = context.dialStartChoices(vk64Mv);
const everyVk64 = CATALOG.dials.filter((d) => d.family === 'vk64');
check('the VK64 offers every one of its bicompax dials as a starting design',
  vk64Seeds.length === everyVk64.length && everyVk64.length >= 3 &&
    everyVk64.every((d) => d.subdials === '39vk' && vk64Seeds.some((s) => s.id === d.id)),
  vk64Seeds.map((d) => d.id).join(' '));
check('the 6-9-12 7750 builds end to end',
  blocking(v7750Build).length === 0 && partOf(stateFor(v7750Build), 'dial').subdials === '6912',
  blocking(v7750Build).join(' | '));
/* The spec is what the maker reads, so it names the registers as the ST1901's does. */
const dial7750 = CATALOG.dials.find((d) => d.id === 'd_7750_silver');
/* The 7750 runs its small seconds at 9 and its 12-hour counter at 6 — ETA's own function list,
 * and every reference for the calibre — so the maker must not be told the two are the other
 * way round. */
check('the 6-9-12 dial names each register the way the movement reads',
  /30-min at 12 · small sec at 9 · 12-hr at 6/.test(dial7750.spec) &&
    !/small sec at 6|12-hr at 9/.test(dial7750.spec) &&
    /small sec at 9 · 30-min at 3/.test(CATALOG.dials.find((d) => d.id === 'd_st19_black').spec),
  dial7750.spec);
const sheetDial = pricedList(stateFor(v7750Build)).lines.filter((l) => l.cat === 'dial')[0];
check('the sheet carries the dial spec, registers and all',
  /30-min at 12 · small sec at 9 · 12-hr at 6/.test(sheetDial.detail), sheetDial.detail);
const oneOff7750 = Object.assign({}, dial7750, { id: '', name: 'One-off 7750 dial' });
check('a one-off 6-9-12 dial names them in its manufacturing spec',
  /Registers .*6, 9 and 12 \(per movement\) · 30-minute at 12, small seconds at 9, 12-hour at 6 · centres 5\.85 mm out/
    .test(context.dialSpecText(oneOff7750, CATALOG.movements.find((m) => m.id === 'm7750'), null)),
  (context.dialSpecText(oneOff7750, CATALOG.movements.find((m) => m.id === 'm7750'), null)
    .match(/Registers[^\n]*/) || [''])[0]);

/* A chronograph's registers can be a second colour, printed on their own plate. */
const regMv = CATALOG.movements.find((m) => m.id === 'm7750');
const twoTone = context.customDialPart({ subColor: '#f2f4f6' }, regMv, null);
const plainRegisters = context.customDialPart({}, regMv, null);
check('an unset register colour follows the field',
  plainRegisters.subColor === null &&
    context.dialSubdialsSvg(plainRegisters).indexOf('fill="' + context.dialShade(plainRegisters.color, -0.07) + '"') >= 0,
  String(plainRegisters.subColor));
check('a second colour paints all three registers and leaves the field alone',
  twoTone.subColor === '#f2f4f6' &&
    (context.dialSubdialsSvg(twoTone).match(/fill="#f2f4f6"/g) || []).length === 3 &&
    twoTone.color === plainRegisters.color, twoTone.subColor);
check('the manufacturing spec names the register colour apart from the field',
  /Register colour .*#F2F4F6 — separate from the field/.test(context.dialSpecText(twoTone, regMv, null)) &&
    /Same as the base colour/.test(context.dialSpecText(plainRegisters, regMv, null)) &&
    /Register \.+ #F2F4F6 · Pantone/.test(context.dialSpecText(twoTone, regMv, null)),
  (context.dialSpecText(twoTone, regMv, null).match(/Register colour[^\n]*/) || [''])[0]);
const noRegisterDial = context.customDialPart({ subColor: '#f2f4f6' }, NH35, null);
check('a face with no subdials has no register colour at all',
  context.dialSubdialsSvg(noRegisterDial) === '' &&
    !/Register colour/.test(context.dialSpecText(noRegisterDial, NH35, null)),
  context.dialSubdialsSvg(noRegisterDial));

/* Every dial a movement takes is a potential design: the designer starts from it. */
const v7750Mv = CATALOG.movements.find((m) => m.id === 'm7750');
const seedIds = context.dialStartChoices(v7750Mv).map((d) => d.id);
/* Every catalogue dial is a starting design, so the list is read against the catalogue rather
 * than a fixed count: a dial added there has to appear here, and neither check can pass by
 * holding a number that happens to match the data it is meant to watch. */
const every7750 = CATALOG.dials.filter((d) => d.family === 'v7750').map((d) => d.id);
check('the 7750 offers every one of its dial styles as a starting design',
  seedIds.length === every7750.length && every7750.every((id) => seedIds.indexOf(id) !== -1) &&
    seedIds.indexOf('d_7750_silver') !== -1 && seedIds.indexOf('d_7750_black') !== -1,
  JSON.stringify(seedIds));
const st19Seeds = context.dialStartChoices(CATALOG.movements.find((m) => m.id === 'st1901'));
const everySt19 = CATALOG.dials.filter((d) => d.family === 'st1901');
check('the ST1901 offers every one of its two-register dials as a starting design',
  st19Seeds.length === everySt19.length && st19Seeds.every((d) => d.subdials === '39') &&
    everySt19.every((d) => st19Seeds.some((s) => s.id === d.id)),
  st19Seeds.map((d) => d.id).join(' '));
const blackSeed = context.dialDesignFromCatalogue(CATALOG.dials.find((d) => d.id === 'd_7750_black'), null);
check('a design started from a catalogue dial copies its look, not its cut',
  blackSeed.color === '#050607' && blackSeed.metal === '#e6e7e2' && blackSeed.finish === 'matte' &&
    blackSeed.indices === 'applied' && blackSeed.dateHidden === false && blackSeed.gmtTrack === true &&
    blackSeed.name === '7750 twelve-register dial, black' &&
    context.customDialPart(blackSeed, v7750Mv, null).subdials === '6912' &&
    context.customDialPart(blackSeed, v7750Mv, null).gmtTrack === false,
  JSON.stringify(blackSeed));
const blueDial = CATALOG.dials.find((d) => d.id === 'd_7750_blue');
const blueArt = blueDial ? context.dialFaceSvg(blueDial) : '';
check('the eBay blue 7750 dial uses the Swiss kit and blue sunray field',
  blueDial.supplier === 'eBay' && blueDial.price === 39 && blueDial.swiss7750Kit === true &&
    blueDial.texture === 'sunray' && blueDial.color === '#021b2c' && blueDial.ink === '#c8d6df' &&
    blueDial.indices === 'applied' && blueDial.centreHole === 3.20 &&
    /data-sw7750="track"/.test(blueArt) && /data-sw7750-reg="min"/.test(blueArt) &&
    /data-sw7750-reg="sec"/.test(blueArt) && /data-sw7750-reg="hour"/.test(blueArt) &&
    /data-sw7750="date"/.test(blueArt) && /data-sw7750="hole"/.test(blueArt) &&
    /data-sw7750-marker="1"/.test(blueArt),
  JSON.stringify(blueDial));

/* A movement change keeps the design's look and only re-cuts it for the new movement. */
const recutFrom = CATALOG.movements.find((m) => m.id === 'nh35');
const recutToDate = CATALOG.movements.find((m) => m.id === 'nh36');
const recutToGmt = CATALOG.movements.find((m) => m.id === 'nh34');
const recutToChrono = CATALOG.movements.find((m) => m.id === 'vk63');
const lookDesign = Object.assign({}, context.defaultDialDesign(), {
  name: 'Persist', color: '#7a1f1c', colorRef: '#7a1f1c', subColor: '#f2f4f6', finish: 'matte',
  indices: 'printed', metal: '#d8b46a', ink: '#1d2126', lume: 'BGW9',   brand: 'MY BRAND',
  sub: 'CUSTOM', font: 'serif', numberSize: 125, textSize: 80, numerals: 'roman', layout: 'quarter', datePos: '6',
  pattern: 'soleil', patternSpacing: 5, patternDepth: 0.7, shape: 'round', track: false,
  maker: 'print', dateHidden: false, gmtTrack: false,
  logo: { data: 'data:image/png;base64,AAAA', name: 'logo.png', w: 10, h: 10, size: 6, pos: '12', x: 0, y: 0 },
  face: { data: 'data:image/png;base64,BBBB', name: 'print.png', w: 100, h: 100, zoom: 1.5, x: 4, y: -3 }
});
const recutDate = context.dialDesignForMovement(lookDesign);
const recutKeys = ['name', 'color', 'colorRef', 'subColor', 'finish', 'indices', 'metal', 'ink', 'lume',
  'brand', 'sub', 'font', 'numberSize', 'textSize', 'numerals', 'layout', 'datePos', 'pattern',
  'patternSpacing', 'patternDepth', 'shape', 'track', 'maker', 'dateHidden', 'logo', 'face'];
check('a movement change keeps every look choice on the design',
  recutKeys.every((k) => JSON.stringify(recutDate[k]) === JSON.stringify(lookDesign[k])),
  recutKeys.filter((k) => JSON.stringify(recutDate[k]) !== JSON.stringify(lookDesign[k])).join(' '));
const recutPart = context.customDialPart(recutDate, recutToDate, null);
check('the re-cut design takes the new movement cut and keeps its look on the part',
  recutPart.date === 'daydate3' && recutPart.color === '#7a1f1c' && recutPart.colorRef === '#7a1f1c' &&
    recutPart.subColor === '#f2f4f6' && recutPart.texture === 'matte' && recutPart.numerals === 'roman' &&
    recutPart.layout === 'quarter' && recutPart.brand === 'MY BRAND' && recutPart.sub === 'CUSTOM' &&
    recutPart.numberSize === 125 && recutPart.textSize === 80 &&
    recutPart.pattern === 'soleil' && recutPart.logo && recutPart.logo.data === lookDesign.logo.data &&
    recutPart.face && recutPart.face.data === lookDesign.face.data && recutPart.face.zoom === 1.5 &&
    recutPart.track === false,
  JSON.stringify({ date: recutPart.date, color: recutPart.color, logo: !!recutPart.logo, face: !!recutPart.face }));
const recutChrono = context.dialDesignForMovement(recutDate);
const recutChronoPart = context.customDialPart(recutChrono, recutToChrono, null);
check('a chronograph movement adds its registers and keeps the same look',
  recutChronoPart.subdials === '369' && recutChronoPart.date === 'date430' &&
    recutChronoPart.color === '#7a1f1c' && recutChronoPart.subColor === '#f2f4f6' &&
    recutChrono.numerals === 'roman',
  JSON.stringify({ subdials: recutChronoPart.subdials, date: recutChronoPart.date }));
const recutGmtOn = context.dialDesignForMovement(Object.assign({}, lookDesign, { gmtTrack: true }));
const recutGmtOff = context.dialDesignForMovement(Object.assign({}, lookDesign, { gmtTrack: false }));
const recutGmtBack = context.dialDesignForMovement(context.dialDesignForMovement(recutGmtOff));
const blankSeed = context.dialDesignFromCatalogue(null, null);
check('the 24-hour track shows on a GMT movement by default and a chosen off survives a round trip',
  blankSeed.gmtTrack === true && context.customDialPart(blankSeed, recutToGmt, null).gmtTrack === true &&
    recutGmtOn.gmtTrack === true && context.customDialPart(recutGmtOn, recutToGmt, null).gmtTrack === true &&
    context.customDialPart(recutGmtOn, recutFrom, null).gmtTrack === false &&
    recutGmtOff.gmtTrack === false && context.customDialPart(recutGmtOff, recutToGmt, null).gmtTrack === false &&
    context.customDialPart(recutGmtOff, recutFrom, null).gmtTrack === false &&
    recutGmtBack.gmtTrack === false && context.customDialPart(recutGmtBack, recutToGmt, null).gmtTrack === false,
  JSON.stringify({ blank: blankSeed.gmtTrack, on: recutGmtOn.gmtTrack, off: recutGmtOff.gmtTrack, back: recutGmtBack.gmtTrack }));
const recutHidden = context.dialDesignForMovement({ dateHidden: true, color: '#7a1f1c' });
check('a hidden date window stays hidden across a movement change',
  recutHidden.dateHidden === true && context.customDialPart(recutHidden, recutToChrono, null).date === 'none' &&
    context.customDialPart(recutHidden, recutToChrono, null).hideDate === true);

/* A dial cut for the wrong registers is refused by name, whichever way round. */
const wrongRegisters = Object.assign({}, CATALOG.dials.find((d) => d.id === 'd_7750_silver'), { subdials: '369' });
check('a 3-6-9 dial is refused by a 6-9-12 movement',
  /Registers are cut at 3-6-9; this movement drives 6, 9 and 12/.test(
    compat('dial', wrongRegisters, stateFor({ movement: 'm7750', case: 'c42champ' })).msg),
  compat('dial', wrongRegisters, stateFor({ movement: 'm7750', case: 'c42champ' })).msg);

/* ---------------- a crown has a shape: coin, knurled, onion, diamond ---------------- */

const crownDetail = context.crownDetail;
const crownShapeKey = context.crownShapeKey;
const CROWN_SHAPES = context.CROWN_SHAPES;
check('every crown declares a modelled shape',
  CATALOG.crowns.every((c) => CROWN_SHAPES.some((s) => s.key === c.shape)),
  CATALOG.crowns.filter((c) => !CROWN_SHAPES.some((s) => s.key === c.shape)).map((c) => c.id).join(','));
check('all four crown shapes are on sale',
  [...new Set(CATALOG.crowns.map((c) => c.shape))].sort().join(',') === 'coin,diamond,knurled,onion',
  [...new Set(CATALOG.crowns.map((c) => c.shape))].sort().join(','));
check('the parts list words the crown shape',
  crownDetail(CATALOG.crowns.find((c) => c.id === 'w_sii_dt')) === '6.0 mm · screw-down · coin edge' &&
    crownDetail(CATALOG.crowns.find((c) => c.id === 'w_big_8mm')) === '8.0 mm · push-pull · onion',
  crownDetail(CATALOG.crowns.find((c) => c.id === 'w_big_8mm')));
/* The shape is a look, not a fit: two crowns of the same diameter and fitting get the same
 * verdict on the same case whatever their profile. */
const coin65 = CATALOG.crowns.find((c) => c.id === 'w_coin_65');
const onion65 = CATALOG.crowns.find((c) => c.id === 'w_onion_65');
const verdictOf = (crown) => blocking({ movement: 'nh35', case: 'c40diver', crown }).join(' | ');
check('a crown\'s shape does not change whether it fits',
  coin65.dia === onion65.dia && coin65.fitting === onion65.fitting && coin65.thread === onion65.thread &&
    crownShapeKey(coin65) !== crownShapeKey(onion65) && verdictOf('w_coin_65') === verdictOf('w_onion_65'),
  verdictOf('w_onion_65') || 'both fit');
const diverGuardCrown = stateFor({ movement: 'nh35', case: 'c40diver', crown: 'w_big_8mm' });
const smallCase = stateFor({ movement: 'nh35', case: 'c34vintage', crown: 'w_big_8mm' });
check('a crown past a fifth of the case width warns for its size',
  compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), smallCase).level === 'warn' &&
    /8\.0 mm crown on a Ø34 mm case is 24% of its width/.test(compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), smallCase).msg),
  compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), smallCase).msg);
check('the size note stays quiet at or under a fifth of the case',
  !/of its width/.test(compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'),
    stateFor({ movement: 'nh35', case: 'c40diver', crown: 'w_big_8mm' })).msg) &&
    !/of its width/.test(compat('crown', CATALOG.crowns.find((c) => c.id === 'w_coin_65'),
      stateFor({ movement: 'nh35', case: 'c34vintage', crown: 'w_coin_65' })).msg),
  '8.0 on 40 mm and 6.5 on 34 mm: neither called out for size');
check('the size note never blocks an oversize crown',
  ['c34vintage', 'c36dress', 'c33quartz'].every((id) =>
    compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'),
      stateFor({ movement: 'nh35', case: id, crown: 'w_big_8mm' })).level === 'warn'),
  ['c34vintage', 'c36dress', 'c33quartz'].map((id) => id + ':' +
    compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'),
      stateFor({ movement: 'nh35', case: id, crown: 'w_big_8mm' })).level).join(' '));

check('an oversize onion turns the way its diameter says it does',
  compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), diverGuardCrown).level === 'warn' &&
    /wider than the guards/.test(compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), diverGuardCrown).msg) &&
    verdictOf('w_onion_65') === '',
  compat('crown', CATALOG.crowns.find((c) => c.id === 'w_big_8mm'), diverGuardCrown).msg);

check('the raised rose dress case now clears an NH35',
  handClearance(stateFor({ movement: 'nh35', case: 'c38dress_slim', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_306' })).mm >= 0.4,
  handClearance(stateFor({ movement: 'nh35', case: 'c38dress_slim', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_306' })).mm + ' mm free');
check('the raised vintage case now clears an NH35',
  handClearance(stateFor({ movement: 'nh35', case: 'c34vintage', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_flat30' })).mm >= 0.4,
  handClearance(stateFor({ movement: 'nh35', case: 'c34vintage', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_flat30' })).mm + ' mm free');

check('the parts list words the crown',
  pricedList(diverCrown, false).lines.find((line) => line.cat === 'crown').detail === '6.0 mm · screw-down · coin edge',
  pricedList(diverCrown, false).lines.find((line) => line.cat === 'crown').detail);

/* ---------------- a save from an older version still loads ---------------- */

/* ---------------- prices carry a date ---------------- */

/* The app shows a total, and beside it the day the oldest price on the bench was read. These
 * hold the data to that claim: a part with no date, no price or no supplier makes the line a
 * lie, and a part re-read on its own date has to win over the catalogue's. */

const pricedParts = [];
for (const category of CATEGORIES) for (const part of context.listFor(category.key)) pricedParts.push({ category, part });

check('every catalogue part has a price and a supplier',
  pricedParts.every(({ part }) => Number(part.price) > 0 && !!part.supplier),
  pricedParts.filter(({ part }) => !(Number(part.price) > 0) || !part.supplier)
    .map(({ category, part }) => category + ':' + part.name).join(', '));

check('every catalogue price resolves to a date it was checked',
  pricedParts.every(({ part }) => /^\d{4}-\d{2}-\d{2}$/.test(context.priceCheckedOf(part))),
  context.PRICES_CHECKED);

check('a part can carry its own check date, and one without it takes the catalogue date',
  context.priceCheckedOf({ checked: '2026-01-04' }) === '2026-01-04' &&
    context.priceCheckedOf({}) === context.PRICES_CHECKED &&
    context.priceCheckedOf({ checked: 'last tuesday' }) === context.PRICES_CHECKED,
  [context.priceCheckedOf({ checked: '2026-01-04' }), context.priceCheckedOf({})].join(' · '));

check('a price is stale after about six months and fresh before it',
  context.priceStale('2026-01-01', Date.UTC(2026, 7, 1)) === true &&
    context.priceStale('2026-07-01', Date.UTC(2026, 7, 1)) === false &&
    context.isoDateAge('2026-12-08', Date.UTC(2026, 11, 8)) === 0,
  'Jan ' + context.isoDateAge('2026-01-01', Date.UTC(2026, 7, 1)) + ' days, Jul ' +
    context.isoDateAge('2026-07-01', Date.UTC(2026, 7, 1)) + ' days');

/* A part re-read on its own is what the per-part date is for: the bench reports the oldest
 * date on it, because that is the one the total is only as good as. */
const datedBench = stateFor(BUILDS[0].parts);
const datedPart = context.partOf(datedBench, 'strap');
const datedBefore = datedPart.checked;
datedPart.checked = '2026-01-05';
const datedList = pricedList(datedBench, true);
check('the parts list reports the oldest price date on the bench', datedList.checked === '2026-01-05',
  datedList.checked);
check('every priced line carries the date its own price was checked',
  datedList.lines.filter((l) => l.name && !l.quote).every((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.checked)),
  datedList.lines.filter((l) => l.name && !l.quote && !l.checked).map((l) => l.label).join(', '));
if (datedBefore === undefined) delete datedPart.checked; else datedPart.checked = datedBefore;

check('every starting style prices with a date on the total',
  BUILDS.every((b) => /^\d{4}-\d{2}-\d{2}$/.test(pricedList(stateFor(b.parts), true).checked)),
  BUILDS.map((b) => b.id + '=' + pricedList(stateFor(b.parts), true).checked).join(' '));

/* ---------------- the catalogue is tidy ---------------- */

/* Two slips in shipped data are silent in the app, so they are held here and by
 * `npm run catalogue:check`, which CI runs: an id used twice makes one of the two parts
 * unreachable by name, and a reference to something that is not there reads as a blank cell —
 * a supplier with no shop to link to, a starting build naming a part that has gone, a family
 * no movement declares. The rules live in `scripts/catalogue-hygiene.js`, once. */

const { hygiene } = require('../scripts/catalogue-hygiene');

const CATALOGUE = { CATALOG, BUILDS, CATEGORIES, KEY: context.KEY, SUPPLIER_SITES: context.SUPPLIER_SITES,
  CASE_FINISHES: context.CASE_FINISHES };
const tidy = hygiene(CATALOGUE);
const tidyOf = (kind, problems) => (problems || tidy.problems).filter((problem) => problem.kind === kind);
const tidyText = (list) => list.map((problem) => problem.text).join(' | ');

check('no id in the catalogue is used twice', tidyOf('id').length === 0, tidyText(tidyOf('id')));
check('every supplier a part names is a shop with a link', tidyOf('supplier').length === 0, tidyText(tidyOf('supplier')));
check('every family or mount a part names is one a movement declares',
  tidyOf('family').length === 0, tidyText(tidyOf('family')));
check('every starting build names parts that exist', tidyOf('build').length === 0, tidyText(tidyOf('build')));

/* A walk that misses a layer or a build would pass every rule above without looking at it. */
check('the tidy walk covers every part, tool and starting build',
  tidy.parts === pricedParts.length + CATALOG.tools.length && tidy.ids === tidy.parts &&
    tidy.builds === BUILDS.length,
  tidy.parts + ' parts and tools, ' + tidy.ids + ' ids, ' + tidy.builds + ' builds');

/* And the rules are shown failing, because a check that cannot fail vouches for nothing. */
function tidyProblemsAfter(mutate) {
  const copy = {
    CATALOG: JSON.parse(JSON.stringify(CATALOG)),
    BUILDS: JSON.parse(JSON.stringify(BUILDS)),
    CATEGORIES,
    KEY: context.KEY,
    SUPPLIER_SITES: context.SUPPLIER_SITES,
    CASE_FINISHES: JSON.parse(JSON.stringify(context.CASE_FINISHES))
  };
  mutate(copy);
  return hygiene(copy).problems;
}

const twinIds = tidyOf('id', tidyProblemsAfter((copy) => { copy.CATALOG.dials[1].id = copy.CATALOG.dials[0].id; }));
check('the tidy check finds an id used twice and names both parts',
  twinIds.length === 1 && twinIds[0].text.indexOf(CATALOG.dials[0].name) !== -1 &&
    twinIds[0].text.indexOf(CATALOG.dials[1].name) !== -1,
  tidyText(twinIds));

const noShop = tidyOf('supplier', tidyProblemsAfter((copy) => { copy.CATALOG.cases[0].supplier = 'Nobody Tools'; }));
check('the tidy check finds a supplier with no shop to link to',
  noShop.length === 1 && noShop[0].text.indexOf('Nobody Tools') !== -1, tidyText(noShop));

const gonePart = tidyOf('build', tidyProblemsAfter((copy) => { copy.BUILDS[0].parts.case = 'c_gone'; }));
check('the tidy check finds a starting build naming a part that is gone',
  gonePart.length === 1 && gonePart[0].text.indexOf('c_gone') !== -1, tidyText(gonePart));

const oddFamily = tidyOf('family', tidyProblemsAfter((copy) => { copy.CATALOG.hands[0].family = 'nh99'; }));
check('the tidy check finds a family no movement declares',
  oddFamily.length === 1 && oddFamily[0].text.indexOf('nh99') !== -1, tidyText(oddFamily));

/* A case names a footprint, not a family — the quartz cases are cut for `qt25`, which no
 * movement has as a family — so the rule has to read the two lists apart. */
const oddMount = tidyOf('family', tidyProblemsAfter((copy) => { copy.CATALOG.cases[0].family = 'qt99'; }));
check('the tidy check finds a case cut for a mount no movement has',
  oddMount.length === 1 && oddMount[0].text.indexOf('mount') !== -1 && oddMount[0].text.indexOf('qt99') !== -1,
  tidyText(oddMount));

check('every spacer adapter bridges families and mounts a movement declares',
  tidyOf('adapter').length === 0, tidyText(tidyOf('adapter')));
const oddAdapterFrom = tidyOf('adapter', tidyProblemsAfter((copy) => { copy.CATALOG.adapters[0].from = 'vh99'; }));
check('the tidy check finds an adapter for a family no movement declares',
  oddAdapterFrom.length === 1 && oddAdapterFrom[0].text.indexOf('vh99') !== -1, tidyText(oddAdapterFrom));
const oddAdapterTo = tidyOf('adapter', tidyProblemsAfter((copy) => { copy.CATALOG.adapters[0].to = 'nh99'; }));
check('the tidy check finds an adapter mounting as a footprint no movement has',
  oddAdapterTo.length === 1 && oddAdapterTo[0].text.indexOf('nh99') !== -1, tidyText(oddAdapterTo));
const oddAdapterDial = tidyOf('adapter', tidyProblemsAfter((copy) => { copy.CATALOG.adapters[1].dial = 'vh99'; }));
check('the tidy check finds an adapter dial family no movement declares',
  oddAdapterDial.length === 1 && oddAdapterDial[0].text.indexOf('vh99') !== -1, tidyText(oddAdapterDial));

/* ---------------- every case names a finish the drawing paints ---------------- */

/* The list carries the tone too, so the checks here compare the lists instead of naming a
 * gradient: a finish is the row in `CASE_FINISHES`, and the drawing builds its paint from that
 * row. Nothing below knows or cares what the gradient is called. */
const FINISH_IDS = context.CASE_FINISHES.map((row) => row.id);
const FINISH_TONES = new Map(context.CASE_FINISHES.map((row) => [row.id, row.tone]));

check('every case names a finish, and only a finish the drawing has',
  tidyOf('finish').length === 0, tidyText(tidyOf('finish')));

const finishOf = (cs) => cs.finish || 'steel';
const finishCount = new Map();
for (const cs of CATALOG.cases) finishCount.set(finishOf(cs), (finishCount.get(finishOf(cs)) || 0) + 1);
check('every finish the catalogue lists is on at least one case',
  FINISH_IDS.every((finish) => finishCount.get(finish) > 0) &&
    [...finishCount.keys()].every((finish) => FINISH_IDS.indexOf(finish) !== -1),
  [...finishCount.entries()].map(([finish, count]) => finish + ' ' + count).join(', '));

/* A finish's paint is its own row, so a row with no tone or no stops would paint nothing, and a
 * tone two finishes share would draw one of them as the other. */
check('every finish carries the tone the drawing paints it in',
  context.CASE_FINISHES.every((row) => typeof row.tone === 'string' && row.tone.length > 0 &&
    Array.isArray(row.stops) && row.stops.length >= 2 &&
    row.stops.every((stop) => Array.isArray(stop) && Number.isFinite(stop[0]) &&
      /^#[0-9a-f]{6}$/i.test(stop[1] || ''))),
  [...FINISH_TONES.entries()].map(([finish, tone]) => finish + '=' + tone).join(', '));
const toneCount = new Map();
for (const tone of FINISH_TONES.values()) toneCount.set(tone, (toneCount.get(tone) || 0) + 1);
check('no two finishes are painted with the same tone',
  [...toneCount.values()].every((count) => count === 1),
  [...toneCount.entries()].filter(([, count]) => count > 1).map(([tone]) => tone).join(', '));
/* The finishes exist to tell cases apart, so a finish that lands on one row of 63 is a name, not
 * a range; steel is the plain one and is allowed to be the common case. */
check('a finished case is not plain steel with a different name',
  CATALOG.cases.filter((cs) => finishOf(cs) !== 'steel').length >= 15,
  CATALOG.cases.filter((cs) => finishOf(cs) !== 'steel').length + ' finished cases');

const noFinish = tidyOf('finish', tidyProblemsAfter((copy) => { delete copy.CATALOG.cases[0].finish; }));
check('the tidy check finds a case with no finish',
  noFinish.length === 1 && noFinish[0].text.indexOf('names no finish') !== -1, tidyText(noFinish));

const wrongFinish = tidyOf('finish', tidyProblemsAfter((copy) => {
  copy.CATALOG.cases.find((cs) => cs.id === 'c40chrono_pvd').finish = 'steel';
}));
check('the tidy check finds a case whose name claims a finish it does not carry',
  wrongFinish.length === 1 && wrongFinish[0].text.indexOf('black-pvd') !== -1, tidyText(wrongFinish));

const madeUpFinish = tidyOf('finish', tidyProblemsAfter((copy) => { copy.CATALOG.cases[1].finish = 'gunmetal'; }));
check('the tidy check finds a finish the drawing has no paint for',
  madeUpFinish.length === 1 && madeUpFinish[0].text.indexOf('gunmetal') !== -1, tidyText(madeUpFinish));

const bareTone = tidyOf('finish', tidyProblemsAfter((copy) => { delete copy.CASE_FINISHES[1].tone; }));
check('the tidy check finds a finish with no tone to paint',
  bareTone.length === 1 && bareTone[0].text.indexOf('no tone') !== -1, tidyText(bareTone));

const sharedTone = tidyOf('finish', tidyProblemsAfter((copy) => { copy.CASE_FINISHES[2].tone = copy.CASE_FINISHES[1].tone; }));
check('the tidy check finds two finishes painted with one tone',
  sharedTone.length === 1 && sharedTone[0].text.indexOf('already uses') !== -1, tidyText(sharedTone));

/* Every field added after a part was first sold is missing from a save made before it: the
 * bracelets had no `weave`, no strap had `quickRelease`, no insert carried an `opening`, and
 * a case had no `shape`. This is the bench such a save held — the Milanese mesh bracelet, as
 * it was saved once the bracelets were drawn and before any strap carried its own taper. It
 * is written out by hand rather than read from the catalogue, so it keeps the older shape as
 * the catalogue moves on, and it goes through the page's own `load()` so the upgrade path
 * being tested is the one a returning user takes. */

const OLD_SAVE = {
  style: 'diver',
  movement: 'nh35',
  case: 'c40diver',
  dial: 'd_petrol',
  chapter: null,
  hands: 'h_baton',
  bezel: 'b_dive_black',
  crystal: 'x_sapph_dome',
  crown: 'w_sii_dt',
  strap: 's_mesh20',
  time: { h: 3, m: 25, s: 10 },
  tools: true,
  library: [],
  designs: [
    { id: 'wd_old_1', name: 'Old diver', savedAt: '2026-12-07T20:41:00.000Z', build: { style: 'diver', movement: 'nh35', case: 'c40diver', strap: 's_bracelet' } }
  ]
};

/* The launch, the DevTools socket and the wait for the first page are the window suite's own
 * client, shared so both suites see the app the same way. The port is offset because the two
 * suites are separate processes even though they run one after the other. */
const sharedCdp = require('./cdp');
const UPGRADE_PORT = sharedCdp.PORT + 20;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadOldSave() {
  const profile = path.join(os.tmpdir(), 'ws-upgrade-' + process.pid);
  /* The save goes where the app reads it: build-state.json in that profile, which is what
   * the main process hands the page. No part of the loading path is stubbed. */
  fs.rmSync(profile, { recursive: true, force: true });
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'build-state.json'), JSON.stringify(OLD_SAVE, null, 2), 'utf8');
  const child = sharedCdp.launch(profile, UPGRADE_PORT);
  let page = null;
  try {
    page = await sharedCdp.attach(UPGRADE_PORT);
    /* The page target is there before app.js has run, so the state is waited for rather than
     * assumed: reading a page mid-start would test the defaults, not the save. */
    for (let ready = 0; ready < 60; ready++) {
      const seen = await page.evaluate(`(() => {
        const state = window.__wsState;
        if (!state) return { missing: true };
        const part = (key) => (state[key] ? partOf(state, key) : null);
        return {
          state: state,
          strap: part('strap'), bezel: part('bezel'), dial: part('dial'),
          bracelets: CATALOG.straps.filter((s) => s.type === 'bracelet').map((s) => s.id + '=' + (s.weave || 'none'))
        };
      })()`);
      if (seen && !seen.missing) return seen;
      await pause(250);
    }
    throw new Error('the page never exposed the state it loaded');
  } finally {
    if (page) page.close();
    sharedCdp.stop(child);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* the OS sweeps its own temp */ }
  }
}

/* The window suite drives the page for everything else; this is the one page the fit suite
 * opens, because an upgrade only happens on the way in. With no electron installed the check
 * is skipped rather than passed. */
const upgradeDone = loadOldSave().then((loaded) => {
  if (!loaded || loaded.missing) {
    check('a save from an older version loads through the page', false, 'the page exposed no state');
    return;
  }
  const state = loaded.state;
  check('a save from an older version keeps every part it named',
    state.strap === 's_mesh20' && state.bezel === 'b_dive_black' && state.dial === 'd_petrol' &&
      state.case === 'c40diver' && state.movement === 'nh35',
    [state.strap, state.bezel, state.dial].join(' · '));
  check('it keeps the time and the toolkit it was saved with',
    state.time.h === 3 && state.time.m === 25 && state.time.s === 10 && state.tools === true,
    state.time.h + ':' + state.time.m + ':' + state.time.s + ' tools=' + state.tools);
  check('it brings back the watch designs saved with it',
    state.designs.length === 1 && state.designs[0].id === 'wd_old_1' &&
      state.designs[0].build.strap === 's_bracelet',
    JSON.stringify(state.designs.map((d) => d.id + '/' + (d.build && d.build.strap))));
  /* The fixture is only an older save if this catalogue has moved past it: if every strap
   * gained its weave in the same commit, this check would otherwise pass on a stale shape. */
  check('the catalogue still gives every bracelet a weave',
    loaded.bracelets.length > 0 && loaded.bracelets.every((b) => b.split('=')[1] !== 'none'),
    loaded.bracelets.join(' '));
  /* The mesh is width for width at the clasp, so this is the thickness half of the wording:
   * a field the part had before the taper existed, read back out of an old save. */
  check('a bracelet saved before weaves existed still words its own figures',
    pricedList(state, false).lines.find((l) => l.cat === 'strap').detail === '20 mm · 2.6 mm thick',
    pricedList(state, false).lines.find((l) => l.cat === 'strap').detail);
  check('an insert saved before openings existed still carries one',
    loaded.bezel.opening === 30.6 && loaded.bezel.profile === 'slope' && loaded.bezel.material === 'ceramic',
    loaded.bezel.opening + ' mm ' + loaded.bezel.profile + ' ' + loaded.bezel.material);
  const paired = Object.assign({}, state, { chapter: 'ch_31_min' });
  const ring = partOf(paired, 'chapter');
  check('the chapter-ring rule reads a pairing out of the older save',
    Boolean(ring) && compat('chapter', ring, paired).level === 'ok',
    ring ? compat('chapter', ring, paired).level + ': ' + (compat('chapter', ring, paired).msg || 'no note') : 'no ring');
  /* `load()` copies only the fields the save has, so anything added since is whatever the
   * page starts with — here the supplier parts list, which an old save never carried. */
  check('a field added after the save was written keeps the page default',
    Array.isArray(state.customParts) && state.customParts.length === 0,
    typeof state.customParts);
}).catch((err) => {
  if (/electron is not installed|no WebSocket/.test(String(err && err.message))) {
    console.log('SKIP the upgrade from an older save (' + err.message + ')');
    return;
  }
  check('a save from an older version loads through the page', false, err && err.message);
});

/* ---------------- the swatch list and the proof checklist ---------------- */

const refs = context.DIAL_COLOUR_REFS;
const colourRefFor = context.colourRefFor;
const colourRefLine = context.colourRefLine;
const swatchLabel = context.swatchLabel;
const proofState = context.proofState;
const proofLines = context.proofLines;
const proofSummary = context.proofSummary;
const proofText = context.proofText;
const PROOF_ITEMS = context.DIAL_PROOF_ITEMS;

check('every swatch names a Pantone and a RAL reference',
  refs.length >= 25 && refs.every((r) => /^#[0-9a-f]{6}$/i.test(r.hex) &&
    /C$|^Black$|^White$/.test(r.pantone) && /^RAL \d{4} /.test(r.ral)), refs.length + ' swatches');
check('no swatch is listed twice', new Set(refs.map((r) => r.hex.toLowerCase())).size === refs.length);

const gold = refs.find((r) => r.hex === '#d8b46a');
check('a swatch hex is its own reference, not a guess', colourRefFor('#d8b46a') === gold);
check('a colour off the list still gets the nearest match',
  colourRefFor('#d9b56b').pantone === gold.pantone, colourRefFor('#d9b56b').pantone);
check('a chosen swatch is printed as chosen',
  /· chosen swatch$/.test(colourRefLine('#d8b46a', '#d8b46a')) &&
    !/chosen swatch/.test(colourRefLine('#d8b46a')));
check('a choice that no longer matches the colour is dropped',
  !/chosen swatch/.test(colourRefLine('#132a45', '#d8b46a')),
  colourRefLine('#132a45', '#d8b46a'));
check('the swatch label names both reference systems',
  /Pantone 465 C/.test(swatchLabel(gold)) && /RAL 1002/.test(swatchLabel(gold)), swatchLabel(gold));

check('the checklist is eight items with unique ids, a label and a note',
  PROOF_ITEMS.length === 8 && new Set(PROOF_ITEMS.map((i) => i.id)).size === 8 &&
    PROOF_ITEMS.every((i) => i.label.length > 15 && i.note.length > 15));
check('a build with nothing ticked reads 0 of 8 and is not confirmed',
  proofSummary({}) === '0 of 8' &&
    /not confirmed\. Do not order until every box is ticked/.test(
      proofText('Diver v1', {}, new Date('2026-12-09T10:00:00'))));
check('a tick keeps its day and the count follows',
  proofSummary({ swatch: '2026-12-09' }) === '1 of 8' &&
    /\[x\] Base colour matched to a physical swatch  \(9 December 2026\)/.test(
      proofText('Diver v1', { swatch: '2026-12-09' }, new Date('2026-12-09T10:00:00'))));
check('an unknown item, a bad day and a non-object are dropped',
  Object.keys(proofState({ swatch: '2026-12-09', nope: '2026-12-09', feet: 'yesterday' })).join() === 'swatch' &&
    Object.keys(proofState(null)).length === 0 && Object.keys(proofState([])).length === 0 &&
    Object.keys(proofState({ hole: '2026-02-31' })).length === 0);

const everyItem = {};
PROOF_ITEMS.forEach((i) => { everyItem[i.id] = '2026-12-09'; });
const fullText = proofText('Diver v1', everyItem, new Date('2026-12-09T10:00:00'));
check('the file writes every item, ticked or not',
  proofLines({ swatch: '2026-12-09' }).length === 8 &&
    (fullText.match(/\[x\] /g) || []).length === 8 &&
    (proofText('Diver v1', { swatch: '2026-12-09' }).match(/\[ \] /g) || []).length === 7);
check('a full checklist says every item is confirmed',
  proofSummary(everyItem) === '8 of 8' && /Every item is confirmed/.test(fullText) &&
    !/Do not order/.test(fullText));
check('the file names the build and the day it was written',
  /^PROOF CHECKLIST — Diver v1$/m.test(fullText) && /Generated 9 December 2026/.test(fullText) &&
    /8 of 8 confirmed/.test(fullText));

/* ---------------- the whole library as one file ---------------- */

const libraryFileText = context.libraryFileText;
const readLibrary = context.readLibraryFile;
const mergeLibrary = context.mergeLibrary;
const libraryImportNote = context.libraryImportNote;
const libraryHasSomething = context.libraryHasSomething;

const libBuild = {
  style: 'diver',
  parts: { case: 'c40diver', dial: 'cd_1' },
  time: { h: 10, m: 10, s: 0 },
  tools: false,
  proof: { swatch: '2026-12-09' }
};
const libSource = {
  designs: [{ id: 'wd_a', name: 'Aurora', savedAt: '2026-12-01T00:00:00.000Z', build: libBuild }],
  library: [{ id: 'cd_1', design: { name: 'Lib dial', colour: '#123456', maker: 'print' } }],
  customParts: [{
    id: 'cp_1', cat: 'strap', name: 'Canvas strap', url: 'https://example.com/p',
    price: 12, checked: '2026-12-01'
  }],
  priceChecks: { c40diver: { price: 99, supplier: 'Example', checked: '2026-12-01' } }
};
const libText = libraryFileText(libSource, new Date(Date.UTC(2026, 11, 9, 12, 0, 0)));
const libDoc = JSON.parse(libText);

check('the library file names its format, its version and what it holds',
  libDoc.format === 'watch-studio-library' && libDoc.version === 1 &&
    libDoc.app === 'Watch Studio' && libDoc.savedAt === '2026-12-09T12:00:00.000Z' &&
    libDoc.designs.length === 1 && libDoc.library.length === 1 &&
    libDoc.customParts.length === 1 && libDoc.priceChecks.c40diver.price === 99);
check('a file that is not a library is refused by name',
  readLibrary('{"format":"watch-studio-build","version":1}').ok === false &&
    /not a Watch Studio library/.test(readLibrary('{"format":"watch-studio-build"}').error) &&
    readLibrary('not json at all').ok === false);
check('a library from a newer Watch Studio is refused by version',
  /newer Watch Studio/.test(readLibrary(
    '{"format":"watch-studio-library","version":99,"designs":[],"library":[]}').error));
check('a library file with nothing in it says so',
  /nothing in it/.test(readLibrary(
    '{"format":"watch-studio-library","version":1,"designs":[],"library":[]}').error));
check('an empty library has nothing to send',
  libraryHasSomething({}) === false &&
    libraryHasSomething({ designs: [], library: [], customParts: [], priceChecks: {} }) === false,
  'empty');
check('one build, one dial, one linked part or one recheck is enough to send',
  libraryHasSomething({ designs: [{ id: 'wd_a', build: libBuild }] }) === true &&
    libraryHasSomething({ library: [{ id: 'cd_1', design: { name: 'Lib dial' } }] }) === true &&
    libraryHasSomething({ customParts: [libSource.customParts[0]] }) === true &&
    libraryHasSomething({ priceChecks: { c40diver: { price: 99 } } }) === true);

const firstImport = mergeLibrary({}, readLibrary(libText).data);
check('an import into an empty library brings every build, dial and part',
  firstImport.designs.length === 1 && firstImport.library.length === 1 &&
    firstImport.customParts.length === 1 && firstImport.priceChecks.c40diver.price === 99 &&
    firstImport.counts.builds === 1 && firstImport.counts.dials === 1 &&
    firstImport.counts.parts === 1 && firstImport.counts.prices === 1);
check('the build it brings still points at the dial it was saved with',
  firstImport.designs[0].build.parts.dial === 'cd_1' &&
    firstImport.designs[0].build.proof.swatch === '2026-12-09');

const secondImport = mergeLibrary(firstImport, readLibrary(libText).data);
check('a second import of the same file adds nothing and leaves the rest alone',
  secondImport.designs.length === 1 && secondImport.library.length === 1 &&
    secondImport.counts.builds === 0 && secondImport.counts.dials === 0 &&
    secondImport.counts.buildsSkipped === 1 && secondImport.counts.dialsReused === 1 &&
    libraryImportNote(secondImport.counts) ===
      'Imported nothing new — 1 design and 1 dial were already here.',
  libraryImportNote(secondImport.counts));
check('an import that brings something names only what came in, in one sentence',
  libraryImportNote(firstImport.counts) ===
    'Imported 1 design, 1 dial, 1 linked part and 1 price recheck.',
  libraryImportNote(firstImport.counts));

const taken = { designs: [], library: [{ id: 'cd_1', design: { name: 'Another dial' } }] };
const moved = mergeLibrary(taken, readLibrary(libText).data);
check('a dial whose id is taken gets one of its own, and its build follows it',
  moved.library.length === 2 && moved.library[1].id === 'cd_1-2' &&
    moved.designs[0].build.parts.dial === 'cd_1-2');

const full = { designs: [], library: [] };
for (let n = 1; n <= 8; n += 1) full.library.push({ id: 'cd_' + n, design: { name: 'Local ' + n } });
const capped = mergeLibrary(full, readLibrary(libText).data, 8);
check('a full dial library leaves the extra dial out but still brings its build',
  capped.library.length === 8 && capped.counts.dialsDropped === 1 &&
    capped.designs.length === 1 && capped.designs[0].build.parts.dial === null &&
    /did not fit/.test(libraryImportNote(capped.counts)));
check('a part from a link without a link is not imported',
  mergeLibrary({}, {
    designs: [], library: [], customParts: [{ id: 'cp_9', cat: 'strap', name: 'No link' }]
  }).counts.parts === 0);
check('a price rechecked here is not overwritten by the file',
  mergeLibrary({
    priceChecks: { c40diver: { price: 50, supplier: 'Mine', checked: '2026-12-08' } }
  }, readLibrary(libText).data).priceChecks.c40diver.price === 50);

/* ---------------- a dial saved on the tablet, imported on the PC ---------------- */

/* The tablet dial page saves one saved dial through `dialLibraryFileText`: the same document
 * every library export writes, with one dial in `library`. What matters here is that the
 * desktop importer, with no special case, reads it and puts the dial in the dial library. */
const dialLibraryFileText = context.dialLibraryFileText;
const tabletDesign = Object.assign({}, context.defaultDialDesign(), {
  name: 'Tablet Aurora', color: '#16342a', finish: 'matte', indices: 'printed',
  brand: 'AURORA', sub: 'TABLET', numerals: 'arabic', layout: 'quarter', maker: 'print'
});
const tabletLibText = dialLibraryFileText(tabletDesign, 'cd_tablet_tablet-aurora',
  new Date(Date.UTC(2026, 11, 19, 12, 0, 0)));
const tabletLibDoc = JSON.parse(tabletLibText);
check('a dial saved on the tablet is a one-dial library document the desktop reads',
  tabletLibDoc.format === 'watch-studio-library' && tabletLibDoc.version === 1 &&
    tabletLibDoc.library.length === 1 && tabletLibDoc.library[0].id === 'cd_tablet_tablet-aurora' &&
    tabletLibDoc.library[0].design.name === 'Tablet Aurora' &&
    tabletLibDoc.designs.length === 0 && tabletLibDoc.customParts.length === 0 &&
    readLibrary(tabletLibText).ok === true,
  tabletLibDoc.library[0] ? tabletLibDoc.library[0].id : 'no dial');

const tabletImport = mergeLibrary({ designs: [], library: [], customParts: [], priceChecks: {} },
  readLibrary(tabletLibText).data, 8);
check('importing that file puts the dial in the library with its design intact',
  tabletImport.counts.dials === 1 && tabletImport.library.length === 1 &&
    tabletImport.library[0].id === 'cd_tablet_tablet-aurora' &&
    tabletImport.library[0].design.color === '#16342a' &&
    tabletImport.library[0].design.layout === 'quarter' &&
    tabletImport.library[0].design.maker === 'print' &&
    libraryImportNote(tabletImport.counts) === 'Imported 1 dial.',
  libraryImportNote(tabletImport.counts));

const tabletAgain = mergeLibrary(tabletImport, readLibrary(tabletLibText).data, 8);
check('importing the same tablet file twice does not double the dial',
  tabletAgain.library.length === 1 && tabletAgain.counts.dials === 0 &&
    tabletAgain.counts.dialsReused === 1,
  libraryImportNote(tabletAgain.counts));

const tabletRenamedDoc = Object.assign({}, tabletLibDoc, {
  library: [{ id: 'cd_tablet_tablet-aurora',
    design: Object.assign({}, tabletDesign, { name: 'Tablet Aurora 2' }) }]
});
const tabletTaken = mergeLibrary(tabletImport, tabletRenamedDoc, 8);
check('a second tablet dial with the same id gets its own id on import',
  tabletTaken.library.length === 2 && tabletTaken.library[1].id === 'cd_tablet_tablet-aurora-2' &&
    tabletTaken.library[1].design.name === 'Tablet Aurora 2',
  tabletTaken.library.map((e) => e.id).join(', '));

const tabletFull = { designs: [], library: [] };
for (let n = 1; n <= 8; n += 1) tabletFull.library.push({ id: 'cd_' + n, design: { name: 'Local ' + n } });
const tabletCapped = mergeLibrary(tabletFull, readLibrary(tabletLibText).data, 8);
check('a full dial library says the tablet dial did not fit instead of dropping it silently',
  tabletCapped.library.length === 8 && tabletCapped.counts.dialsDropped === 1 &&
    /did not fit, because the dial library is full/.test(libraryImportNote(tabletCapped.counts)),
  libraryImportNote(tabletCapped.counts));

/* ---------------- a whole-tablet-shelf backup and restore ---------------- */

/* The tablet shelf keeps each design with its movement, case opening and starting dial. The
 * backup file keeps all three, unlike a `.watchlib`, so clearing browser storage does not lose
 * the cut context. */
const shelfBackupText = context.shelfBackupText;
const readShelfBackup = context.readShelfBackup;
const shelfA = { id: 'td_a', movementId: 'nh35', opening: 30, seedId: 'd_black_sun',
  draft: Object.assign({}, context.defaultDialDesign(), { name: 'Black Sun Copy', color: '#10141a' }) };
const shelfB = { id: 'td_b', movementId: 'nh34', opening: 30.5, seedId: 'd_gmt_blue',
  draft: Object.assign({}, context.defaultDialDesign(), { name: 'GMT Blue Copy', color: '#16324f', gmtTrack: true }) };
const shelfText = shelfBackupText([shelfA, shelfB], 'td_b', new Date(Date.UTC(2026, 11, 19, 12, 0, 0)));
const shelfDoc = JSON.parse(shelfText);
check('a shelf backup is its own file and keeps every design with its movement, opening and seed',
  shelfDoc.format === 'watch-studio-tablet-shelf' && shelfDoc.version === 1 &&
    shelfDoc.app === 'Watch Studio' && shelfDoc.savedAt === '2026-12-19T12:00:00.000Z' &&
    shelfDoc.activeId === 'td_b' && shelfDoc.designs.length === 2 &&
    shelfDoc.designs[0].id === 'td_a' && shelfDoc.designs[0].movementId === 'nh35' &&
    shelfDoc.designs[0].opening === 30 && shelfDoc.designs[0].seedId === 'd_black_sun' &&
    shelfDoc.designs[0].draft.name === 'Black Sun Copy' &&
    shelfDoc.designs[1].id === 'td_b' && shelfDoc.designs[1].movementId === 'nh34' &&
    shelfDoc.designs[1].opening === 30.5 && shelfDoc.designs[1].seedId === 'd_gmt_blue' &&
    shelfDoc.designs[1].draft.gmtTrack === true,
  JSON.stringify([shelfDoc.designs[1].movementId, shelfDoc.designs[1].opening, shelfDoc.designs[1].seedId]));
check('a shelf backup reads back and refuses another file, a newer one or an empty one',
  readShelfBackup(shelfText).ok === true && readShelfBackup(shelfText).designs.length === 2 &&
    readShelfBackup(shelfText).activeId === 'td_b' &&
    readShelfBackup(shelfText).designs[1].opening === 30.5 &&
    readShelfBackup(JSON.stringify({ format: 'watch-studio-library', version: 1, designs: [], library: [] })).ok === false &&
    /not a tablet shelf backup/.test(readShelfBackup('{"format":"nope"}').error) &&
    /newer Watch Studio/.test(readShelfBackup(JSON.stringify({ format: 'watch-studio-tablet-shelf', version: 2, designs: [shelfA] })).error) &&
    /no saved designs/.test(readShelfBackup(JSON.stringify({ format: 'watch-studio-tablet-shelf', version: 1, designs: [] })).error) &&
    /no saved designs/.test(readShelfBackup(JSON.stringify({ format: 'watch-studio-tablet-shelf', version: 1, designs: [{ id: 'td_bad', draft: null }] })).error));
check('a shelf backup with a row that has no design skips it and counts it as dropped', (() => {
  const doc = JSON.parse(shelfText);
  doc.designs.push({ id: 'td_bad', movementId: 'nh35', opening: 30, seedId: '', draft: null });
  const read = readShelfBackup(JSON.stringify(doc));
  return read.ok === true && read.designs.length === 2 && read.dropped === 1;
})(), 'one row without a draft');

/* ---------------- the maker presets ---------------- */

const PRESETS = context.DIAL_MAKER_PRESETS;
const makerPreset = context.makerPreset;
const makerPresetNotes = context.makerPresetNotes;
const customDialPart = context.customDialPart;
const dialSpecText = context.dialSpecText;
const MOVEMENTS = CATALOG.movements || [];
const nh35 = MOVEMENTS.filter((m) => m.family === 'nh35' && m.date === 'date3')[0] || MOVEMENTS[0];

check('there are two maker presets, each with its own wording',
  PRESETS.length === 2 && PRESETS.map((p) => p.id).join() === 'made,print' &&
    PRESETS.every((p) => p.label && p.brief && p.supplies && p.you && p.markers && p.tooling &&
      p.sample && p.confirm.length >= 2));
check('an unknown preset falls back to made to order',
  makerPreset('nope').id === 'made' && makerPreset().id === 'made');
check('a design names its preset and the part carries it',
  customDialPart({ maker: 'print' }, nh35).maker === 'print' &&
    customDialPart({}, nh35).maker === 'made');
check('a printed blank says why applied indices are not part of it',
  /applied indices need the made-to-order preset/.test(
    makerPresetNotes({ maker: 'print', indices: 'applied' }).join(' ')) &&
    makerPresetNotes({ maker: 'made', indices: 'applied' }).length === 0 &&
    makerPresetNotes({ maker: 'print', indices: 'printed' }).length === 0);

/* Dial material and colour finish: base metal, paint and heat colour, with notes and a price line. */
const materialId = context.dialMaterialId;
const colourFinishId = context.dialColourFinishId;
const materialLabel = context.dialMaterialLabel;
const materialPriceLine = context.dialMaterialPriceLine;
const materialNotes = context.dialMaterialNotes;
check('a dial records its blank metal and colour finish, and old designs keep paint on brass', (() => {
  const base = context.defaultDialDesign();
  return base.material === 'brass' && base.colourFinish === 'paint' &&
    materialId({}) === 'brass' && colourFinishId({}) === 'paint' &&
    materialId({ material: 'plastic' }) === 'brass' && colourFinishId({ colourFinish: 'chrome' }) === 'paint' &&
    materialLabel({}) === 'Brass · Paint' &&
    materialPriceLine({}) === 'Included in the dial quote' &&
    materialLabel({ material: 'copper', colourFinish: 'base-metal' }) === 'Copper · Base metal (bare)' &&
    materialPriceLine({ material: 'copper', colourFinish: 'base-metal' }) === 'Guide +$18 over the dial quote' &&
    materialLabel({ material: 'steel', colourFinish: 'heat-colour' }) === 'Steel · Heat colour' &&
    materialPriceLine({ material: 'steel', colourFinish: 'heat-colour' }) === 'Guide +$34 over the dial quote' &&
    materialNotes({ material: 'steel', colourFinish: 'heat-colour' }).length === 0;
})());
check('heat colour needs steel or copper, and supplied blanks and face images give their own notes', (() => {
  const brassHeat = { material: 'brass', colourFinish: 'heat-colour' };
  const silverHeat = { material: 'silver', colourFinish: 'heat-colour' };
  const printSteel = { maker: 'print', material: 'steel', colourFinish: 'base-metal' };
  const faceBare = { face: { data: 'data:image/png;base64,AAAA' }, material: 'copper', colourFinish: 'base-metal' };
  const faceHeat = { face: { data: 'data:image/png;base64,AAAA' }, material: 'steel', colourFinish: 'heat-colour' };
  const wrong = materialNotes(brassHeat);
  return wrong.length === 1 &&
    wrong[0] === 'Heat colour is not available on brass: choose steel or copper, or change the colour finish to Paint or Base metal.' &&
    materialPriceLine(silverHeat) === 'Not available on sterling silver' &&
    materialNotes(silverHeat).length === 1 &&
    /not available on sterling silver/.test(materialNotes(silverHeat)[0]) &&
    materialNotes(printSteel).length === 1 &&
    /blank/.test(materialNotes(printSteel)[0]) && /not ordered with that preset/.test(materialNotes(printSteel)[0]) &&
    materialNotes(faceBare).length === 1 && /base metal will not show/.test(materialNotes(faceBare)[0]) &&
    materialNotes(faceHeat).length === 1 && /heat colour will not show/.test(materialNotes(faceHeat)[0]) &&
    materialNotes({ maker: 'made', material: 'copper', colourFinish: 'base-metal' }).length === 0;
})());
const materialPart = customDialPart({ name: 'Heat dial', material: 'steel', colourFinish: 'heat-colour' }, nh35, null, 31);
const materialSpec = dialSpecText(materialPart, nh35, stateFor({ movement: nh35.id }));
const materialBadPart = customDialPart({ name: 'Bad heat', material: 'brass', colourFinish: 'heat-colour' }, nh35, null, 31);
const materialBadSpec = dialSpecText(materialBadPart, nh35, stateFor({ movement: nh35.id }));
check('the dial part, spec and presets carry the material, price line and compatibility note', (() => {
  const look = context.dialCleanLook({ material: 'steel', colourFinish: 'heat-colour', color: '#132a45' });
  const recut = context.dialDesignForMovement({ material: 'steel', colourFinish: 'heat-colour' });
  return materialPart.material === 'steel' && materialPart.colourFinish === 'heat-colour' &&
    /^Dial material \.+ Steel · Heat colour$/m.test(materialSpec) &&
    /^Material price \.+ Guide \+\$34 over the dial quote$/m.test(materialSpec) &&
    !/^Material notes/m.test(materialSpec) &&
    /^Material price \.+ Not available on brass$/m.test(materialBadSpec) &&
    /^Material notes \.+ Heat colour is not available on brass: choose steel or copper/m.test(materialBadSpec) &&
    look.material === undefined && look.colourFinish === undefined && look.color === '#132a45' &&
    recut.material === 'steel' && recut.colourFinish === 'heat-colour';
})());

/* Dial text blocks: several lines at 12 and 6, each with its own font, size, colour, gap,
 * bold and italic; old designs keep the brand and sub lines through the same helpers. */
check('text lines clean up and old designs keep their brand and sub lines', (() => {
  const legacy = context.dialTextLines({ brand: ' Aurora ', sub: ' automatic ', font: 'serif', textSize: 120 });
  const cleaned = context.dialTextLines({ textLines: [
    { pos: '6', text: '  Two   lines ', font: 'serif', size: 999, ink: '#C0392B', spacing: 99, bold: true, italic: 1 },
    { pos: 'wrong', text: 'Second', size: 10, spacing: -3, bold: 'yes' },
    { pos: '12', text: 'Third', spacing: 1.26 }
  ] });
  return legacy.length === 2 && legacy[0].pos === '12' && legacy[0].text === 'Aurora' &&
      legacy[0].font === 'serif' && legacy[0].size === 120 && legacy[1].pos === '6' &&
      legacy[1].text === 'automatic' && legacy[1].size === 120 &&
      cleaned.length === 3 && cleaned[0].pos === '6' && cleaned[0].text === 'Two lines' &&
      cleaned[0].size === 200 && cleaned[0].ink === '#c0392b' && cleaned[0].spacing === 4 &&
      cleaned[0].bold === true && cleaned[0].italic === false &&
      cleaned[1].pos === '12' && cleaned[1].size === 50 && cleaned[1].spacing === 0 &&
      cleaned[1].bold === false && cleaned[2].spacing === 1.3;
})(), JSON.stringify(context.dialTextLines({ brand: 'Aurora', sub: 'automatic' })));

const blockDesign = Object.assign({}, context.defaultDialDesign(), {
  brand: 'AURORA', sub: 'AUTOMATIC',
  textLines: [
    { pos: '12', text: 'AURORA', font: 'serif', size: 120, ink: '#c0392b', spacing: 1.2, bold: true, italic: false },
    { pos: '12', text: '1765', font: 'sans', size: 80, ink: null, spacing: 0.6, bold: false, italic: true },
    { pos: '6', text: 'AUTOMATIC', font: 'sans', size: 100, ink: '#f2f4f6', spacing: 0.6, bold: false, italic: false }
  ]
});
const blockPart = context.customDialPart(blockDesign, nh35, null);
const blockRr = blockPart.dia / 2;
const blockTextSvg = context.dialTextSvg(blockPart, blockRr);
const blockPlacements = context.dialTextPlacements(blockPart, blockRr);
const blockSpec = dialSpecText(blockPart, nh35, stateFor({ movement: nh35.id }));
check('multi-line text blocks draw each line with its own font, colour, size and style', (() => {
  const curvedSvg = context.dialTextSvg(Object.assign({}, blockPart, { curvedText: true }), blockRr);
  const size1 = blockRr * 0.135 * 1.20;
  const size2 = blockRr * 0.135 * 0.80;
  const y2 = -(blockRr * 0.5) + size1 * 0.78 / 2 + 1.2 + size2 * 0.78 / 2;
  return blockPart.textLines.length === 3 && blockPart.brand === 'AURORA' && blockPart.sub === 'AUTOMATIC' &&
    blockPlacements.length === 3 &&
    Math.abs(blockPlacements[0].y + blockRr * 0.5) < 0.01 &&
    Math.abs(blockPlacements[1].y - y2) < 0.01 &&
    Math.abs(blockPlacements[2].y - blockRr * 0.52) < 0.01 &&
    (blockTextSvg.match(/<text /g) || []).length === 3 &&
    /font-weight="700"[^>]*>AURORA<\/text>/.test(blockTextSvg) &&
    /font-style="italic"[^>]*>1765<\/text>/.test(blockTextSvg) &&
    /fill="#c0392b"/.test(blockTextSvg) && /Georgia, Times, serif/.test(blockTextSvg) &&
    /fill="#f2f4f6"[^>]*>AUTOMATIC<\/text>/.test(blockTextSvg) &&
    curvedSvg.indexOf('data-curved="1"') >= 0 &&
    /font-weight="700"/.test(curvedSvg) && /font-style="italic"/.test(curvedSvg);
})(), blockTextSvg);
check('the spec and sheet rows name every line, its style and its size',
  /^Text at 12 \.+ AURORA \(Serif\) · 1765 \(Sans-serif\)$/m.test(blockSpec) &&
    /^Text at 6 \.+ AUTOMATIC$/m.test(blockSpec) &&
    /^Text styles \.+ AURORA at 12 \(Serif · 120% · #C0392B · 1\.2 mm gap · bold\) · 1765 at 12 \(Sans-serif · 80% · follow print ink · 0\.6 mm gap · italic\) · AUTOMATIC at 6 \(Sans-serif · 100% · #F2F4F6 · 0\.6 mm gap\)$/m.test(blockSpec) &&
    /^Text size \.+ Per line · AURORA 2\.31 mm at 12 · 1765 1\.54 mm at 12 · AUTOMATIC 1\.21 mm at 6$/m.test(blockSpec),
  blockSpec.split('\n').filter((l) => /^(Text at|Text styles|Text size)/.test(l)).join(' | '));
check('presets and a movement change carry the text blocks and keep old single lines clean', (() => {
  const look = context.dialPresetFromDesign(blockDesign, 'Blocks', 'blk');
  const applied = context.dialApplyLook(context.defaultDialDesign(), look.look);
  const recut = context.dialDesignForMovement(blockDesign);
  const legacySpec = dialSpecText(context.customDialPart({ brand: 'AURORA', sub: 'AUTOMATIC' }, nh35, null),
    nh35, stateFor({ movement: nh35.id }));
  return look.look.textLines.length === 3 && look.look.textLines[0].size === 120 &&
    applied.textLines.length === 3 && applied.textLines[1].text === '1765' &&
    recut.textLines.length === 3 && recut.textLines[0].bold === true &&
    !/^Text styles/m.test(legacySpec);
})(), JSON.stringify({ preset: context.dialPresetFromDesign(blockDesign, 'Blocks', 'blk').look.textLines.length }));
check('the layout check warns for every text line in a block', (() => {
  const warnPart = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
    brand: '', sub: '', track: false, decorations: [{ kind: 'ring', dia: 14, thickness: 0.4 }],
    textLines: [
      { pos: '12', text: 'MWMWMWMWMWMW', font: 'sans', size: 100, spacing: 0.6 },
      { pos: '12', text: 'WWWWWWWWWWWW', font: 'sans', size: 100, spacing: 0.6 },
      { pos: '6', text: 'AUTOMATIC', font: 'sans', size: 100, spacing: 0.6 }
    ]
  }), nh35, null);
  const notes = context.dialLayoutNotes(warnPart);
  return notes.length === 3 && notes[0].indexOf('Brand text "MWMWMWMWMWMW"') === 0 &&
    notes[1].indexOf('Brand text "WWWWWWWWWWWW"') === 0 &&
    notes[2].indexOf('Sub text "AUTOMATIC"') === 0;
})(), JSON.stringify(context.dialLayoutNotes(context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  brand: '', sub: '', track: false, decorations: [{ kind: 'ring', dia: 14, thickness: 0.4 }],
  textLines: [
    { pos: '12', text: 'MWMWMWMWMWMW', font: 'sans', size: 100, spacing: 0.6 },
    { pos: '12', text: 'WWWWWWWWWWWW', font: 'sans', size: 100, spacing: 0.6 },
    { pos: '6', text: 'AUTOMATIC', font: 'sans', size: 100, spacing: 0.6 }
  ]
}), nh35, null))));

const printSpecText = dialSpecText(customDialPart({ name: 'Print dial', maker: 'print' }, nh35, null, 31),
  nh35, stateFor({ movement: nh35.id }));
const madeSpecText = dialSpecText(customDialPart({ name: 'Made dial' }, nh35, null, 31),
  nh35, stateFor({ movement: nh35.id }));
check('the spec has a preset section naming the job',
  /MAKER PRESET/.test(printSpecText) && /Preset \.+ Print on a supplied blank/.test(printSpecText) &&
    /Preset \.+ Made to order/.test(madeSpecText));
check('the print preset says what the blank decides',
  /A plain blank dial at the diameter below/.test(printSpecText) &&
    /None: the blank already has its feet and aperture/.test(printSpecText) &&
    /A print proof on paper/.test(printSpecText));
check('the made preset asks for a physical sample and names the tooling',
  /A physical sample before the run/.test(madeSpecText) && /quoted with the dial/.test(madeSpecText));
check('each preset adds its own confirm lines',
  /Ask for a print proof with the right ink/.test(printSpecText) &&
    !/Ask for a print proof/.test(madeSpecText) &&
    /Agree who pays for the tooling/.test(madeSpecText) && !/Agree who pays/.test(printSpecText));

/* The tablet page can be installed to a tablet's home screen and opened offline: a manifest
 * names its icons and standalone display, and a service worker caches the page shell and the
 * four shared renderer scripts on install. The hosted copy gets the same files with the
 * renderer paths rewritten. */
const TABLET = path.join(__dirname, '..', '..', 'tablet-dial');
let tabletManifest = null;
try {
  tabletManifest = JSON.parse(fs.readFileSync(path.join(TABLET, 'manifest.webmanifest'), 'utf8'));
} catch (err) {
  tabletManifest = null;
}
function pngSize(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.length < 24 || bytes.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
check('the tablet manifest makes an installable standalone page',
  !!tabletManifest && tabletManifest.name === 'Watch Studio — Dial designer' &&
    tabletManifest.short_name === 'Watch Studio' && tabletManifest.start_url === './' &&
    tabletManifest.scope === './' && tabletManifest.display === 'standalone' &&
    tabletManifest.theme_color === '#0b0d10' && tabletManifest.background_color === '#0b0d10' &&
    Array.isArray(tabletManifest.icons) && tabletManifest.icons.length === 2 &&
    tabletManifest.icons.every((icon) => icon.type === 'image/png'));
const manifestIconsOk = !!tabletManifest && Array.isArray(tabletManifest.icons) &&
  tabletManifest.icons.every((icon) => {
    const file = path.join(TABLET, icon.src);
    const size = fs.existsSync(file) ? pngSize(file) : null;
    const want = String(icon.sizes || '').split('x').map(Number);
    return size && size.width === want[0] && size.height === want[1];
  });
const appleTouch = path.join(TABLET, 'icons', 'apple-touch-icon.png');
const appleTouchSize = fs.existsSync(appleTouch) ? pngSize(appleTouch) : null;
check('the tablet manifest icons and touch icon exist at their named sizes',
  manifestIconsOk && !!appleTouchSize && appleTouchSize.width === 180 && appleTouchSize.height === 180);
const tabletHtml = fs.readFileSync(path.join(TABLET, 'index.html'), 'utf8');
const tabletJs = fs.readFileSync(path.join(TABLET, 'tablet.js'), 'utf8');
const serveJs = fs.readFileSync(path.join(TABLET, 'serve.js'), 'utf8');
check('the tablet page links its manifest, icon and touch icon',
  /<link rel="manifest" href="manifest\.webmanifest">/.test(tabletHtml) &&
    /<link rel="icon" type="image\/png" sizes="192x192" href="icons\/icon-192\.png">/.test(tabletHtml) &&
    /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/.test(tabletHtml) &&
    /<meta name="apple-mobile-web-app-capable" content="yes">/.test(tabletHtml) &&
    /<meta name="theme-color" content="#0b0d10">/.test(tabletHtml));
const swSource = fs.readFileSync(path.join(TABLET, 'sw.js'), 'utf8');
const shellMatch = swSource.match(/var APP_SHELL = \[([\s\S]*?)\];/);
const shellPaths = shellMatch ? Array.from(shellMatch[1].matchAll(/'([^']+)'/g), (match) => match[1]) : [];
const shellFilesOk = shellPaths.length === 11 &&
  shellPaths.every((entry) => fs.existsSync(path.resolve(TABLET, entry)));
check('the tablet service worker caches the page shell and shared renderer',
  shellFilesOk && ['./index.html', './tablet.css', './tablet.js', './manifest.webmanifest',
    './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
    '../watch-studio-win/src/renderer/catalog.js', '../watch-studio-win/src/renderer/engine.js',
    '../watch-studio-win/src/renderer/dial.js', '../watch-studio-win/src/renderer/library-file.js'
  ].every((entry) => shellPaths.indexOf(entry) !== -1) &&
    /var CACHE_NAME = 'watch-studio-tablet-dial-local';/.test(swSource) &&
    /cache: 'reload'/.test(swSource) && /skipWaiting/.test(swSource) && /clients\.claim/.test(swSource));
const androidManifestPath = path.join(TABLET, 'android', 'AndroidManifest.xml');
const androidManifest = fs.existsSync(androidManifestPath) ? fs.readFileSync(androidManifestPath, 'utf8') : '';
const androidBuildScript = fs.readFileSync(path.join(TABLET, 'build-android.js'), 'utf8');
const releaseWorkflow = fs.readFileSync(path.join(TABLET, '..', '.github', 'workflows', 'release.yml'), 'utf8');
const androidAppOk = androidManifest.length > 0 &&
  !/uses-permission[^>]*android\.permission\.INTERNET/.test(androidManifest) &&
  fs.existsSync(path.join(TABLET, 'android', 'src', 'studio', 'watch', 'tablet', 'MainActivity.java')) &&
  fs.existsSync(path.join(TABLET, 'android', 'src', 'studio', 'watch', 'tablet', 'LocalAssetClient.java')) &&
  fs.existsSync(path.join(TABLET, 'android', 'src', 'studio', 'watch', 'tablet', 'WatchStudioBridge.java')) &&
  fs.existsSync(path.join(TABLET, 'android', 'watch-studio-test.keystore')) &&
  /appassets\.androidplatform\.net/.test(fs.readFileSync(path.join(TABLET, 'android', 'src', 'studio', 'watch', 'tablet', 'LocalAssetClient.java'), 'utf8')) &&
  /'watch-studio-win', 'package\.json'/.test(androidBuildScript) &&
  /'Watch-Studio-Tablet-Dial-' \+ VERSION \+ '\.apk'/.test(androidBuildScript) &&
  /'--version-name'/.test(androidBuildScript) && /'--version-code'/.test(androidBuildScript) &&
      /build-android\.js/.test(releaseWorkflow) && /Watch-Studio-Tablet-Dial-\*\.apk/.test(releaseWorkflow);
check('the release workflow keeps the published notes on a re-run and only fills an empty body',
  /gh release view "\$env:TAG" --json body \| ConvertFrom-Json\)\.body/.test(releaseWorkflow) &&
    releaseWorkflow.indexOf('keeping the published release notes') !== -1 &&
    /gh release edit "\$env:TAG" --latest --prerelease=false\r?\n/.test(releaseWorkflow) &&
    /gh release edit "\$env:TAG" --latest=false\r?\n/.test(releaseWorkflow) &&
    /gh release edit "\$env:TAG" --notes-file "\$env:NOTES" --latest=false\r?\n/.test(releaseWorkflow));
const { tagMatches } = require('../scripts/tag-check');
check('the release tag is exactly v plus the version, so an extra leading v fails',
  /node scripts\/tag-check\.js "\$env:TAG"/.test(releaseWorkflow) &&
    !/TrimStart\(/i.test(releaseWorkflow) &&
    tagMatches('v0.36.0-beta.1', '0.36.0-beta.1') &&
    !tagMatches('vv0.36.0-beta.1', '0.36.0-beta.1') &&
    !tagMatches('0.36.0-beta.1', '0.36.0-beta.1') &&
    !tagMatches('V0.36.0-beta.1', '0.36.0-beta.1') &&
    !tagMatches('v0.36.0-beta.10', '0.36.0-beta.1') &&
    !tagMatches('v0.36.0-beta.1', '0.36.0-beta.10') &&
    !tagMatches('', '0.36.0-beta.1'));
const versionCodeMatch = /function versionCodeFor\(version\) \{[\s\S]*?\r?\n\}/.exec(androidBuildScript);
const versionCodeFor = versionCodeMatch ? vm.runInNewContext('(' + versionCodeMatch[0] + ')') : null;
const versionCodeRejects = (version) => {
  try { versionCodeFor(version); return false; } catch (error) { return true; }
};
check('the Android version code keeps every beta below its stable version and refuses too-large ones',
  versionCodeFor !== null &&
    versionCodeFor('0.29.0-beta.1') === 2900001 &&
    versionCodeFor('0.29.0') === 2900999 &&
    versionCodeFor('0.30.0') === 3000999 &&
    versionCodeFor('0.36.0-beta.1') === 3600001 &&
    versionCodeFor('0.99.99') > versionCodeFor('0.99.99-beta.998') &&
    versionCodeFor('0.99.99-beta.998') > versionCodeFor('0.99.99-beta.1') &&
    versionCodeFor('99.99.99') === 999999999 &&
    versionCodeRejects('0.99.99-beta.999') &&
    versionCodeRejects('0.100.0') &&
    versionCodeRejects('0.30'));
const buildScript = fs.readFileSync(path.join(TABLET, 'build-site.js'), 'utf8');
check('the hosted build stamps a new offline cache from its version and files',
  /require\('node:crypto'\)/.test(buildScript) && /createHash\('sha256'\)/.test(buildScript) &&
    buildScript.indexOf("'watch-studio-win', 'package.json'") !== -1 &&
    buildScript.indexOf("'watch-studio-tablet-dial-' + pkg.version") !== -1 &&
    buildScript.indexOf("var CACHE_NAME = '[^']+';" ) !== -1 &&
    buildScript.indexOf('.replace(CACHE_LINE,') !== -1);
check('the hosted build and page wire up the manifest and offline worker',
  /serviceWorker\.register\('\.\/sw\.js', \{ scope: '\.\/', updateViaCache: 'none' \}\)/.test(tabletJs) &&
    /controllerchange/.test(tabletJs) && /controlled/.test(tabletJs) && /location\.reload\(\)/.test(tabletJs) &&
    /id="toffline"/.test(tabletHtml) && /Preparing offline copy/.test(tabletJs) &&
    /Offline copy ready/.test(tabletJs) && /Offline copy not saved/.test(tabletJs) &&
    /navigator\.serviceWorker\.ready/.test(tabletJs) && /isSecureContext/.test(tabletJs) &&
    /WatchStudioApp/.test(tabletJs) && /saveFile/.test(tabletJs) && /copyText/.test(tabletJs) &&
    /Works offline — no internet needed/.test(tabletJs) &&
    androidAppOk &&
    buildScript.indexOf("path.join(HERE, 'manifest.webmanifest')") !== -1 &&
    buildScript.indexOf("path.join(HERE, 'sw.js')") !== -1 &&
    buildScript.indexOf("'renderer/'") !== -1 &&
    serveJs.indexOf("'.webmanifest': 'application/manifest+json; charset=utf-8'") !== -1);

/* ---------------- dial designer: track inset, centre hole, guides ---------------- */

const insetPart = squareRomanPartFor({ track: true, trackInset: 2.5, pattern: 'none' });
const insetArt = context.dialFaceSvg(insetPart);
const insetSpec = context.dialSpecText(insetPart, NH35, null);
const holePart = squareRomanPartFor({ centreHole: 2.35 });
const holeSvg = context.dialExportSvg(holePart, NH35);
const holeSpec = context.dialSpecText(holePart, NH35, null);
const defaultHoleSpec = context.dialSpecText(squareRomanPart, NH35, null);
const guidePart = squareRomanPartFor({ dateHidden: false, trackInset: 1.5 });
const guideSvg = context.dialGuideSvg(guidePart, NH35);
const miyota = CATALOG.movements.find((m) => m.id === 'm9015');
check('the track inset moves the rim minute track and stays in its range',
  context.dialTrackInset({}) === 0.55 &&
    context.dialTrackInset({ trackInset: 0.1 }) === 0.5 &&
    context.dialTrackInset({ trackInset: 9 }) === 5 &&
    context.dialTrackInset({ trackInset: '3.25' }) === 3.25 &&
    insetPart.trackInset === 2.5 &&
    insetArt.indexOf('<line x1="0" y1="-11" x2="0" y2="-10.2" stroke="') !== -1 &&
    insetArt.indexOf('<line x1="6.351" y1="-11" x2="6.351" y2="-10.2" stroke="') !== -1 &&
    insetArt.indexOf('x2="0" y2="-10.2" transform="rotate(30)"') === -1 &&
    insetSpec.indexOf('Yes · 2.50 mm inset') !== -1,
  insetPart.trackInset + ' mm · line ' + (insetArt.indexOf('y1="-11"') !== -1));
check('the centre hole follows the movement and a custom override reaches the SVG and spec',
  context.dialHoleFor(squareRomanPart, NH35) === 2.05 &&
    context.dialHoleFor(holePart, NH35) === 2.35 &&
    context.dialHoleFor(squareRomanPart, { family: 'miyota9015' }) === 2 &&
    context.dialHoleValue(9) === 5 && context.dialHoleValue(-1) === 0 &&
    context.dialHoleValue(0) === 0 && context.dialHoleValue(null) === null &&
    context.DIAL_FIT.miyota9015.hole === 2 &&
    /Miyota 9015 drawing/.test(context.DIAL_FIT.miyota9015.holeNote) &&
    !!miyota && /miyotamovement\.com/.test(miyota.drawing || '') &&
    CATALOG.movements.filter((m) => /^https:\/\//.test(m.drawing || '')).length >= 6 &&
    holeSvg.indexOf('<circle r="1.175"') !== -1 &&
    holeSvg.indexOf('cut Ø 2.35 mm centre hole') !== -1 &&
    holeSpec.indexOf('Ø2.35 mm — custom override') !== -1 &&
    defaultHoleSpec.indexOf('Ø2.05 mm (NH35 standard)') !== -1,
  'default 2.05 -> override 2.35 · Miyota ' + context.dialHoleFor(squareRomanPart, { family: 'miyota9015' }));
check('the alignment guides draw the trim, hole, centre lines, track inset, feet and date aperture',
  guideSvg.indexOf('id="alignguides"') !== -1 &&
    guideSvg.indexOf('<rect ') !== -1 &&
    guideSvg.indexOf('<circle r="1.025"') !== -1 &&
    guideSvg.indexOf('<rect x="-12.00" y="-12.00" width="24.00" height="24.00" rx="0.93" ry="0.93" stroke-opacity=".55" stroke-dasharray="0.3 0.4"/>') !== -1 &&
    guideSvg.indexOf('transform="rotate(') !== -1 &&
    guideSvg.indexOf('<rect x="6.21" y="-1.45" width="3.40" height="2.70"') !== -1 &&
    (guideSvg.match(/<line /g) || []).length >= 3,
  'guides bytes ' + guideSvg.length);

/* ---------------- dial designer: visible hours, marker size and spread, track styles ---------------- */

function markerPartFor(over) {
  return context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
    indices: 'applied', numerals: 'none', layout: 'full', lume: 'none', finish: 'matte',
    brand: '', sub: '', dateHidden: true
  }, over || {}), NH35, null);
}
const defaultMarkerPart = markerPartFor();
const visiblePart = markerPartFor({ visibleHours: [0, 3, 6, 9], track: false });
const visibleArt = context.dialFaceSvg(visiblePart);
const visibleLabel = context.dialMarkersLabel(visiblePart);
const visibleSpec = context.dialSpecText(visiblePart, NH35, null);
const noNumPart = markerPartFor({ numerals: 'arabic', layout: 'quarter', visibleHours: [1] });
const oneNumPart = markerPartFor({ numerals: 'arabic', layout: 'quarter', visibleHours: [0] });
const plainHiddenPart = markerPartFor({ indices: 'none', numerals: 'none', layout: 'full', visibleHours: [0, 3] });
const allHiddenPart = markerPartFor({ visibleHours: [], track: false });
check('the designer can choose which hours carry a marker or numeral',
  context.dialHoursValue([0, 3, 6, 9, 99, 3]).join(',') === '0,3,6,9' &&
    context.dialHoursValue([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) === null &&
    context.dialVisibleHours({}).every(Boolean) &&
    defaultMarkerPart.visibleHours === null &&
    visiblePart.visibleHours.join(',') === '0,3,6,9' &&
    (visibleArt.match(/<rect /g) || []).length === 4 &&
    visibleArt.indexOf('rotate(0)') !== -1 && visibleArt.indexOf('rotate(90)') !== -1 &&
    visibleArt.indexOf('rotate(180)') !== -1 && visibleArt.indexOf('rotate(270)') !== -1 &&
    visibleArt.indexOf('rotate(30)') === -1 &&
    visibleLabel.indexOf('marks only at 12, 3, 6 and 9') !== -1 &&
    visibleSpec.indexOf('marks only at 12, 3, 6 and 9') !== -1 &&
    context.dialMarkersLabel(plainHiddenPart) === 'None' &&
    context.dialMarkersLabel(allHiddenPart).indexOf('no hour markers') !== -1 &&
    (context.dialFaceSvg(allHiddenPart).match(/<rect /g) || []).length === 0 &&
    context.dialHasNumerals(noNumPart) === false && context.dialHasNumerals(oneNumPart) === true,
  (visibleArt.match(/<rect /g) || []).length + ' batons · ' + visibleLabel);
const bigPart = markerPartFor({ markerSize: 150, markerSpread: 1.5, track: false });
const bigArt = context.dialFaceSvg(bigPart);
const bigSpec = context.dialSpecText(bigPart, NH35, null);
const dotSizePart = markerPartFor({ indices: 'dots', markerSize: 200, track: false });
check('the marker size and spread sliders reach the markers and the spec',
  context.dialMarkerSizePct({}) === 100 &&
    context.dialMarkerSizePct({ markerSize: 10 }) === 50 &&
    context.dialMarkerSizePct({ markerSize: 999 }) === 200 &&
    context.dialMarkerSpread({}) === 0 &&
    context.dialMarkerSpread({ markerSpread: -1 }) === 0 &&
    context.dialMarkerSpread({ markerSpread: 9 }) === 4 &&
    defaultMarkerPart.markerSize === 100 && defaultMarkerPart.markerSpread === 0 &&
    bigPart.markerSize === 150 && bigPart.markerSpread === 1.5 &&
    bigArt.indexOf('x="-0.7875" y="-15.15" width="1.575" height="3.9"') !== -1 &&
    context.dialFaceSvg(dotSizePart).indexOf('r="1.24"') !== -1 &&
    bigSpec.split('\n').some((line) => line.indexOf('Marker size') === 0 &&
      line.indexOf('150%') !== -1 && line.indexOf('spread 1.50 mm in from the edge') !== -1),
  (bigArt.match(/<rect[^>]*>/) || [''])[0]);
const dotTrackPart = markerPartFor({ track: true, trackStyle: 'dot', trackInset: 1 });
const dotTrackArt = context.dialFaceSvg(dotTrackPart);
const subTrackPart = markerPartFor({ track: true, trackStyle: 'subminute', trackTicks: 3, trackSize: 150 });
const subTrackArt = context.dialFaceSvg(subTrackPart);
const subTrackSpec = context.dialSpecText(subTrackPart, NH35, null);
check('the minute track can be line ticks, dots or sub-minute ticks',
  context.dialTrackStyle({}) === 'line' && context.dialTrackStyle({ trackStyle: 'nope' }) === 'line' &&
    context.dialTrackTicks({ trackTicks: 0 }) === 1 && context.dialTrackTicks({ trackTicks: 9 }) === 4 &&
    context.dialTrackSizePct({ trackSize: 10 }) === 50 && context.dialTrackSizePct({ trackSize: 999 }) === 200 &&
    defaultMarkerPart.trackStyle === 'line' && defaultMarkerPart.trackSize === 100 &&
    dotTrackPart.trackStyle === 'dot' &&
    (dotTrackArt.match(/<circle cx="0" cy="/g) || []).length === 60 &&
    context.dialTrackDescription(dotTrackPart) === 'Yes · 1.00 mm inset · dots' &&
    subTrackPart.trackTicks === 3 && subTrackPart.trackSize === 150 &&
    (subTrackArt.match(/<line /g) || []).length === 240 &&
    context.dialTrackDescription(subTrackPart) === 'Yes · 0.55 mm inset · sub-minute ticks (3 per minute) · tracks at 150%' &&
    subTrackSpec.indexOf('Yes · 0.55 mm inset · sub-minute ticks (3 per minute) · tracks at 150%') !== -1 &&
    context.dialTrackDescription({ track: true, pattern: 'squarewave' }) === 'Yes · square wave rail',
  (subTrackArt.match(/<line /g) || []).length + ' sub-minute lines');
const skipLinePart = markerPartFor({ track: true, trackStyle: 'line', skipTickHours: [0, 3, 6] });
const skipLineSvg = context.dialMinuteTrackSvg(skipLinePart, 15);
const skipDotPart = markerPartFor({ track: true, trackStyle: 'dot', skipTickHours: [0, 3] });
const skipDotSvg = context.dialMinuteTrackSvg(skipDotPart, 15);
const skipSubPart = markerPartFor({ track: true, trackStyle: 'subminute', trackTicks: 3, skipTickHours: [0, 3] });
const skipSubSvg = context.dialMinuteTrackSvg(skipSubPart, 15);
const skipMarkPart = markerPartFor({ track: true, skipTickHours: [0, 3, 6], numerals: 'roman', layout: 'full' });
const skipMarkArt = context.dialFaceSvg(skipMarkPart);
const skipLineSpec = context.dialSpecText(skipLinePart, NH35, null);
const ALL_HOURS = Array.from({ length: 12 }, (_, i) => i);
const allSkipPart = markerPartFor({ track: true, skipTickHours: ALL_HOURS });
check('the skip-tick helper cleans hours and leaves markers and numerals alone',
  context.dialSkipTickHours({}).length === 0 &&
    context.dialSkipTickHours({ skipTickHours: [12, 3, 3, 99] }).join(',') === '3' &&
    context.dialSkipTickHours({ skipTickHours: ALL_HOURS }).length === 12 &&
    context.dialHoursValue(ALL_HOURS) === null &&
    defaultMarkerPart.skipTickHours === null &&
    skipMarkPart.skipTickHours.join(',') === '0,3,6' &&
    context.dialVisibleHours(skipMarkPart).every(Boolean) &&
    /Roman numerals at every position/.test(context.dialMarkersLabel(skipMarkPart)) &&
    (skipMarkArt.match(/<text /g) || []).length >= 12,
  skipMarkPart.skipTickHours.join(',') + ' · ' + context.dialMarkersLabel(skipMarkPart));
check('skipping hour ticks removes only those ticks in line, dot and sub-minute styles',
  skipLinePart.skipTickHours.join(',') === '0,3,6' &&
    (skipLineSvg.match(/<line /g) || []).length === 57 &&
    skipLineSvg.indexOf('rotate(0)') === -1 && skipLineSvg.indexOf('rotate(90)') === -1 &&
    skipLineSvg.indexOf('rotate(180)') === -1 && skipLineSvg.indexOf('rotate(6)') !== -1 &&
    (skipDotSvg.match(/<circle /g) || []).length === 58 &&
    (skipSubSvg.match(/<line /g) || []).length === 238 &&
    skipSubSvg.indexOf('rotate(0)') === -1 && skipSubSvg.indexOf('rotate(1.5)') !== -1 &&
    context.dialTrackDescription(skipLinePart) === 'Yes · 0.55 mm inset · hour ticks skipped at 12, 3 and 6' &&
    skipLineSpec.indexOf('hour ticks skipped at 12, 3 and 6') !== -1 &&
    context.dialTrackDescription(skipDotPart) === 'Yes · 0.55 mm inset · dots · hour ticks skipped at 12 and 3' &&
    context.dialTrackDescription(allSkipPart) === 'Yes · 0.55 mm inset · all hour ticks skipped',
  (skipLineSvg.match(/<line /g) || []).length + ' line, ' + (skipDotSvg.match(/<circle /g) || []).length +
    ' dot, ' + (skipSubSvg.match(/<line /g) || []).length + ' sub-minute lines');

/* ---------------- dial designer: marker groups, decorations, applied index height, layers ---------------- */

const groupPart = markerPartFor({ track: false, markerGroups: [
  { type: 'triangle', metal: null, hours: [0] },
  { type: 'dots', metal: '#d8b46a', hours: [3, 9] }
] });
const groupArt = context.dialFaceSvg(groupPart);
const groupSpec = context.dialSpecText(groupPart, NH35, null);
const groupNorm = context.dialMarkerGroups({ markerGroups: [
  { type: 'nope', hours: 'x' }, { type: 'applied', metal: 'bad', hours: [3, 0, 3] },
  { type: 'printed', hours: [6] }, { type: 'dots', hours: [9] }, { type: 'triangle', hours: [1] }
] });
check('extra marker groups draw over the base markers at chosen hours',
  defaultMarkerPart.markerGroups.length === 0 &&
    groupPart.markerGroups.length === 2 && groupNorm.length === 4 &&
    groupNorm[0].type === 'triangle' && groupNorm[0].hours.join(',') === '0' &&
    groupNorm[1].type === 'applied' && groupNorm[1].metal === null && groupNorm[1].hours.join(',') === '0,3' &&
    groupArt.indexOf('fill="#d8b46a"') !== -1 &&
    (groupArt.match(/<polygon /g) || []).length === 1 &&
    (groupArt.match(/<circle /g) || []).length === 3 &&
    context.dialMarkerGroupsLabel(groupPart) === 'Triangle at 12; Printed dot (Gold) at 3 and 9' &&
    context.dialLayoutMarkers(groupPart).some((m) => m.label === "the 12 o'clock triangle" && m.hour === 0) &&
    context.dialLayoutMarkers(groupPart).some((m) => m.label === "the 3 o'clock extra dot" && m.hour === 3) &&
    groupSpec.indexOf('Extra markers') !== -1 &&
    groupSpec.indexOf('Triangle at 12; Printed dot (Gold) at 3 and 9') !== -1,
  context.dialMarkerGroupsLabel(groupPart) + ' · ' + groupNorm.map((g) => g.type + '/' + g.metal + '/' + g.hours.join('+')).join(' | '));

const decoPart = markerPartFor({ track: false, decorations: [
  { kind: 'ring', dia: 22, thickness: 0.4 },
  { kind: 'line', len: 8, thickness: 0.5, dist: 8, angle: 180, metal: '#d8b46a' }
] });
const decoArt = context.dialFaceSvg(decoPart);
const decoSpec = context.dialSpecText(decoPart, NH35, null);
const decoNorm = context.dialDecorations({ decorations: [
  { kind: 'ring', dia: 99, thickness: 9 }, { kind: 'line', len: 99, thickness: 0.01, dist: 99, angle: 999 },
  {}, {}, { kind: 'line' }
] });
check('decoration rings and lines print in the print ink or a chosen metal',
  context.dialDecorations({}).length === 0 && decoPart.decorations.length === 2 &&
    decoNorm.length === 4 && decoNorm[0].dia === 26 && decoNorm[0].thickness === 1.5 &&
    decoNorm[1].len === 16 && decoNorm[1].thickness === 0.1 &&
    decoNorm[1].dist === 12 && decoNorm[1].angle === 360 &&
    decoNorm[2].kind === 'ring' && decoNorm[2].dia === 24 &&
    decoArt.indexOf('<circle r="11" fill="none" stroke="') !== -1 &&
    decoArt.indexOf('<line x1="-4" y1="-8" x2="4" y2="-8" transform="rotate(180)" stroke="#d8b46a" stroke-width="0.5"') !== -1 &&
    context.dialDecorationsLabel(decoPart) ===
      'Ring Ø22.0 mm · 0.40 mm thick · print ink; Line 8.0 mm · 0.50 mm thick · 8.0 mm from centre, 6 o\'clock · Gold (#D8B46A)' &&
    decoSpec.indexOf('Decorations') !== -1 && decoSpec.indexOf('Ring Ø22.0 mm') !== -1,
  context.dialDecorationsLabel(decoPart));

const scaleNorm = context.dialDecorations({ decorations: [
  { kind: 'tachymeter' },
  { kind: 'pulsometer', dia: 99, thickness: 0, metal: '#d8b46a' },
  { kind: 'telemeter', dia: 4, thickness: 9 },
  { kind: 'bogus' }
] });
const tachMarks = context.dialRadialScaleMarks('tachymeter');
const pulseMarks = context.dialRadialScaleMarks('pulsometer');
const teleMarks = context.dialRadialScaleMarks('telemeter');
const markAt = (list, value) => list.find((m) => m.value === value);
const scaleGeo = context.dialScaleGeometry(scaleNorm[2]);
const scaleGeo24 = context.dialScaleGeometry(scaleNorm[0]);
check('decoration radial scales clean their sizes and compute their marks',
  scaleNorm.length === 4 &&
    scaleNorm[0].kind === 'tachymeter' && scaleNorm[0].dia === 24 && scaleNorm[0].thickness === 0.25 &&
    scaleNorm[1].kind === 'pulsometer' && scaleNorm[1].dia === 26 && scaleNorm[1].thickness === 0.1 &&
    scaleNorm[1].metal === '#d8b46a' &&
    scaleNorm[2].kind === 'telemeter' && scaleNorm[2].dia === 8 && scaleNorm[2].thickness === 1.5 &&
    scaleNorm[3].kind === 'ring' && scaleNorm[3].dia === 24 && scaleNorm[3].thickness === 0.3 &&
    tachMarks.length === 26 && pulseMarks.length === 17 && teleMarks.length === 20 &&
    tachMarks.filter((m) => m.label).length === 10 &&
    markAt(tachMarks, 60).angle === 0 && markAt(tachMarks, 60).label &&
    markAt(tachMarks, 120).angle === 180 && markAt(tachMarks, 120).label &&
    markAt(tachMarks, 500).angle === 43.2 && markAt(tachMarks, 500).label &&
    markAt(pulseMarks, 40).angle === 270 && markAt(pulseMarks, 60).angle === 180 &&
    markAt(pulseMarks, 200).angle === 54 &&
    markAt(teleMarks, 1).angle === 17.49 && markAt(teleMarks, 20).angle === 349.8 &&
    scaleGeo.r === 4 && scaleGeo.outerR === 4.75 && scaleGeo.innerR > 0 &&
    scaleGeo.labelR + scaleGeo.font / 2 < scaleGeo.r - scaleGeo.tick &&
    scaleGeo24.r === 12 && scaleGeo24.outerR === 12.125 &&
    scaleGeo24.labelR + scaleGeo24.font / 2 < scaleGeo24.r - scaleGeo24.tick &&
    context.dialRadialScaleMarks('bogus').length === 0,
  tachMarks.length + '/' + pulseMarks.length + '/' + teleMarks.length + ' marks');

const scalePart = markerPartFor({ track: false, brand: 'AUTOMATIC', sub: '', decorations: [
  { kind: 'tachymeter', dia: 24, thickness: 0.25 },
  { kind: 'pulsometer', metal: '#d8b46a', dia: 20, thickness: 0.3 },
  { kind: 'telemeter', dia: 26, thickness: 0.2 }
] });
const scaleLayer = context.dialDecorationsSvg(scalePart);
const scaleArt = context.dialFaceSvg(scalePart);
const scaleSpec = context.dialSpecText(scalePart, NH35, null);
const scaleNotes = context.dialLayoutNotes(scalePart);
const smallScalePart = markerPartFor({ track: false, decorations: [{ kind: 'tachymeter', dia: 26, thickness: 0.25 }] });
smallScalePart.dia = 20;
const scaleEdge = context.dialLayoutNotes(smallScalePart).some((n) => /decoration tachymeter scale reaches .* mm past the dial edge/.test(n));
const scalePreset = context.dialPresetFromDesign(Object.assign(context.defaultDialDesign(), {
  decorations: [{ kind: 'pulsometer', dia: 22, thickness: 0.35, metal: '#d8b46a' }]
}), 'Pulse', 'sp');
const scaleApplied = context.dialApplyLook(context.defaultDialDesign(), scalePreset.look);
check('radial decoration scales draw their ticks, numbers, spec row and layout notes',
  (scaleLayer.match(/<circle /g) || []).length === 3 &&
    (scaleLayer.match(/<line /g) || []).length === 63 &&
    (scaleLayer.match(/<text /g) || []).length === 40 &&
    scaleLayer.indexOf('>500</text>') !== -1 && scaleLayer.indexOf('>120</text>') !== -1 &&
    scaleLayer.indexOf('>200</text>') !== -1 && scaleLayer.indexOf('>20</text>') !== -1 &&
    scaleLayer.indexOf('stroke="#d8b46a"') !== -1 &&
    scaleArt.indexOf('data-layer="decorations"') !== -1 &&
    scaleSpec.indexOf('Tachymeter scale · Ø24.0 mm · 0.25 mm thick · print ink') !== -1 &&
    scaleSpec.indexOf('Pulsometer scale · Ø20.0 mm · 0.30 mm thick · Gold (#D8B46A)') !== -1 &&
    scaleSpec.indexOf('Telemeter scale (km) · Ø26.0 mm · 0.20 mm thick · print ink') !== -1 &&
    scaleNotes.some((n) => /^Brand text "AUTOMATIC".*runs into the decoration scale\./.test(n)) &&
    scaleEdge &&
    scalePreset.look.decorations[0].kind === 'pulsometer' &&
    scalePreset.look.decorations[0].dia === 22 && scalePreset.look.decorations[0].thickness === 0.35 &&
    scalePreset.look.decorations[0].metal === '#d8b46a' &&
    scaleApplied.decorations[0].kind === 'pulsometer' && scaleApplied.decorations[0].dia === 22 &&
    scaleApplied.decorations[0].thickness === 0.35 && scaleApplied.decorations[0].metal === '#d8b46a',
  (scaleLayer.match(/<text /g) || []).length + ' labels · ' + JSON.stringify(scaleNotes));

const sectorBase = markerPartFor({ brand: 'AURORA', sub: 'AUTOMATIC', sector: 'cross', sectorNumerals: true });
const sectorRr = sectorBase.dia / 2;
const sectorGeo = context.dialSectorGeometry(sectorBase, sectorRr);
const sectorArt = context.dialSectorSvg(sectorBase, sectorRr);
const sectorFace = context.dialFaceSvg(sectorBase);
const sectorExport = context.dialExportSvg(sectorBase, NH35);
const sectorSpec = context.dialSpecText(sectorBase, NH35, null);
const sectorScaled = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  brand: 'AURORA', sub: 'AUTOMATIC', dateHidden: true,
  sector: 'circles', sectorNumerals: true, numberSize: 150
}), NH35, null);
const sectorScaledSpec = context.dialSpecText(sectorScaled, NH35, null);
const sectorNotes = context.dialLayoutNotes(sectorBase);
const sectorOnly = markerPartFor({ sector: 'circles' });
const sectorCirclesArt = context.dialSectorSvg(sectorOnly, sectorOnly.dia / 2);
const sectorPreset = context.dialPresetFromDesign(Object.assign(context.defaultDialDesign(), {
  sector: 'cross', sectorNumerals: true
}), 'Sector', 'se');
const sectorApplied = context.dialApplyLook(context.defaultDialDesign(), sectorPreset.look);
const sectorLowInk = markerPartFor({ color: '#111111', ink: '#1d2126', sector: 'circles', sectorNumerals: true });
check('sector dial structure cleans its fields and draws its circles, crosshair and spec row',
  context.dialSector({}) === 'none' && context.dialSector({ sector: 'bogus' }) === 'none' &&
    context.dialSector({ sector: 'circles' }) === 'circles' &&
    context.dialSectorNumerals({ sector: 'none', sectorNumerals: true }) === false &&
    context.dialSectorNumerals({ sector: 'circles', sectorNumerals: true }) === true &&
    Math.abs(sectorGeo.inner - sectorRr * 0.34) < 1e-9 &&
    Math.abs(sectorGeo.outer - sectorRr * 0.72) < 1e-9 &&
    Math.abs(sectorGeo.numeralR - sectorRr * 0.64) < 1e-9 &&
    (sectorArt.match(/<circle /g) || []).length === 2 &&
    (sectorArt.match(/<line /g) || []).length === 2 &&
    (sectorArt.match(/data-sector-numeral=/g) || []).length === 4 &&
    sectorArt.indexOf('data-sector="cross"') !== -1 &&
    sectorArt.indexOf('data-sector-numeral="12"') !== -1 && sectorArt.indexOf('>12</text>') !== -1 &&
    sectorCirclesArt.indexOf('<line ') === -1 && sectorCirclesArt.indexOf('data-sector-numeral=') === -1 &&
    context.dialSectorSvg(markerPartFor({ sector: 'none' }), sectorRr) === '' &&
    sectorBase.sector === 'cross' && sectorBase.sectorNumerals === true &&
    sectorFace.indexOf('data-layer="decorations"') !== -1 && sectorFace.indexOf('data-sector="cross"') !== -1 &&
    sectorExport.indexOf('<g id="layer-decorations">') !== -1 &&
    sectorExport.indexOf('data-sector="cross"') !== -1 &&
    /^Sector \.+ Two circles and crosshair · sector numerals 2\.40 mm at 12, 3, 6 and 9$/m.test(sectorSpec) &&
    sectorScaledSpec.indexOf('sector numerals 3.60 mm at 12, 3, 6 and 9') !== -1 &&
    context.dialSpecText(sectorOnly, NH35, null).indexOf('Two circles') !== -1 &&
    context.dialSectorSpec({ sector: 'none' }) === 'None' &&
    sectorPreset.look.sector === 'cross' && sectorPreset.look.sectorNumerals === true &&
    sectorApplied.sector === 'cross' && sectorApplied.sectorNumerals === true &&
    sectorNotes.length === 0 &&
    context.dialReadabilityNotes(sectorLowInk).some((n) => /It will look faint on .*the sector dial/.test(n)),
  JSON.stringify({ geo: sectorGeo, spec: (sectorSpec.match(/^Sector.*$/m) || [''])[0] }));
const sectorDate = markerPartFor({ sector: 'circles', sectorNumerals: true, dateHidden: false });
const sectorExtra = markerPartFor({ sector: 'circles', sectorNumerals: true, extraWindow: 'moonphase' });
const sectorHiddenHours = markerPartFor({ sector: 'circles', sectorNumerals: true, visibleHours: [0, 3, 9] });
const sectorNoNums = markerPartFor({ sector: 'circles', sectorNumerals: true, visibleHours: [1] });
const sectorReg = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  sector: 'circles', sectorNumerals: true, dateHidden: true, subdials: '369'
}), CATALOG.movements.find((m) => m.id === 'vk63'), null);
const sectorBigText = markerPartFor({ brand: 'AURORA', sub: 'AUTOMATIC', sector: 'circles',
  sectorNumerals: true, textSize: 200 });
const sectorBigNotes = context.dialLayoutNotes(sectorBigText);
check('sector numerals clear the date, extra and hidden hours, registers and lettering checks',
  context.dialSectorNumeralsList(sectorDate, sectorDate.dia / 2).map((n) => n.value).join(',') === '12,6,9' &&
    context.dialSectorNumeralsList(sectorHiddenHours, sectorHiddenHours.dia / 2)
      .map((n) => n.value).join(',') === '12,3,9' &&
    context.dialSectorNumeralsList(sectorReg, sectorReg.dia / 2).map((n) => n.value).join(',') === '12' &&
    /^Two circles · sector numerals 2\.40 mm at 12, 6 and 9$/.test(context.dialSectorSpec(sectorDate)) &&
    /^Two circles · sector numerals 2\.40 mm at 12, 3 and 9$/.test(context.dialSectorSpec(sectorExtra)) &&
    /^Two circles · sector numerals 2\.40 mm at 12, 3 and 9$/.test(context.dialSectorSpec(sectorHiddenHours)) &&
    /^Two circles · sector numerals 2\.40 mm at 12$/.test(context.dialSectorSpec(sectorReg)) &&
    /^Sector \.+ Two circles · no sector numerals drawn$/m.test(
      context.dialSpecText(sectorNoNums, NH35, null)) &&
    context.dialLayoutMarkers(sectorBase).filter((m) => /sector numeral/.test(m.label)).length === 4 &&
    sectorBigNotes.some((n) => /runs into the 12 o'clock sector numeral and the sector lines/.test(n)) &&
    sectorBigNotes.some((n) => /runs into the 6 o'clock sector numeral and the sector lines/.test(n)),
  sectorBigNotes.join(' | '));

const ringHit = markerPartFor({ track: false, brand: 'AUTOMATIC', sub: 'DIVER 200M',
  decorations: [{ kind: 'ring', dia: 14, thickness: 0.4 }] });
const lineHit = markerPartFor({ track: false, sub: 'DIVER 200M',
  decorations: [{ kind: 'line', len: 10, thickness: 0.5, dist: 7.4, angle: 180 }] });
const edgeLine = markerPartFor({ track: false,
  decorations: [{ kind: 'line', len: 16, thickness: 0.5, dist: 12, angle: 0 }] });
const lowDeco = markerPartFor({ track: false, color: '#111111',
  decorations: [{ kind: 'ring', dia: 20, thickness: 0.4, metal: '#1d2126' }] });
check('the layout and readability checks see decoration rings and lines',
  context.dialLayoutNotes(ringHit).some((n) => /runs into the decoration ring/.test(n)) &&
    context.dialLayoutNotes(lineHit).some((n) => /runs into the decoration line/.test(n)) &&
    context.dialLayoutNotes(edgeLine).some((n) => /decoration line reaches 0\.4 mm past the dial edge/.test(n)) &&
    context.dialReadabilityNotes(lowDeco).some((n) => /Extra marker or decoration colour #1D2126/.test(n)),
  JSON.stringify(context.dialLayoutNotes(ringHit)));
const plainPart = markerPartFor({ indices: 'none', numerals: 'none', track: false });
const appliedGroupPart = markerPartFor({ indices: 'none', numerals: 'none', track: false,
  markerGroups: [{ type: 'applied', hours: [0] }] });
const printedGroupPart = markerPartFor({ indices: 'none', numerals: 'none', track: false,
  markerGroups: [{ type: 'printed', hours: [0] }] });
const heightPlainSpec = context.dialSpecText(plainPart, NH35, null);
const heightAppliedSpec = context.dialSpecText(defaultMarkerPart, NH35, null);
check('applied index height is recorded only for faces with applied markers',
  context.dialIndexHeight({}) === 0.4 && context.dialIndexHeight({ indexHeight: 9 }) === 1.5 &&
    context.dialIndexHeight({ indexHeight: -1 }) === 0 &&
    defaultMarkerPart.indexHeight === 0.4 && plainPart.indexHeight === 0 &&
    printedGroupPart.indexHeight === 0 && appliedGroupPart.indexHeight === 0.4 &&
    heightPlainSpec.indexOf('Not applicable — no applied markers drawn') !== -1 &&
    heightAppliedSpec.indexOf('0.40 mm above the dial — subtracted from hand clearance') !== -1 &&
    context.dialIndexHeightSpec(CATALOG.dials.find((d) => d.id === 'd_black_sun')) === 'Not recorded',
  context.dialIndexHeightSpec(plainPart) + ' / ' + context.dialIndexHeightSpec(defaultMarkerPart));
const petrolDial = CATALOG.dials.find((d) => d.id === 'd_petrol');
const roomState = { movement: 'nh35', case: 'c40diver', dial: 'd_petrol', hands: 'h_baton', crystal: 'x_sapph_flat' };
const roomBase = context.handClearance(stateFor(roomState));
CATALOG.dials.push(Object.assign({}, petrolDial, { id: 'd_height_test', indexHeight: 1.5 }));
const roomTall = context.handClearance(stateFor(Object.assign({}, roomState, { dial: 'd_height_test' })));
CATALOG.dials.pop();
check('applied index height is subtracted from the hand clearance',
  Math.abs((roomBase.mm - roomTall.mm) - 1.5) < 0.005,
  roomBase.mm.toFixed(2) + ' -> ' + roomTall.mm.toFixed(2) + ' mm free');
const clearTrackPart = markerPartFor({ track: true, trackStyle: 'line', trackSize: 100 });
const clashTrackPart = markerPartFor({ track: true, trackStyle: 'line', trackSize: 200 });
const clashNote = 'The minute track runs into markers at 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 11.';
check('the layout check warns when a grown track runs into markers',
  !context.dialLayoutNotes(clearTrackPart).some((n) => /runs into markers/.test(n)) &&
    context.dialLayoutNotes(clashTrackPart).some((n) => n.indexOf(clashNote) === 0),
  JSON.stringify(context.dialLayoutNotes(clashTrackPart)));
const skipClashPart = markerPartFor({ track: true, trackStyle: 'line', trackSize: 200, skipTickHours: ALL_HOURS });
const skipPreset = context.dialPresetFromDesign(Object.assign(context.defaultDialDesign(), { skipTickHours: [0, 3] }), 'Skip', 'sk');
const skipAppliedPreset = context.dialApplyLook(context.defaultDialDesign(), skipPreset.look);
check('tick skips stay in look presets and clear the track clash at skipped hours',
  skipPreset.look.skipTickHours.join(',') === '0,3' &&
    skipAppliedPreset.skipTickHours.join(',') === '0,3' &&
    context.dialCleanLook({ skipTickHours: [] }).skipTickHours === null &&
    context.dialPresetLook(null).skipTickHours === null &&
    !context.dialLayoutNotes(skipClashPart).some((n) => /runs into markers/.test(n)),
  JSON.stringify(context.dialLayoutNotes(skipClashPart)) + ' · preset ' + JSON.stringify(skipPreset.look.skipTickHours));
/* ---------------- dial designer: curved text, extra window, full-look presets ---------------- */

const curvedPart = markerPartFor({ brand: 'AUTOMATIC', sub: 'DIVER 200M', curvedText: true });
const straightPart = markerPartFor({ brand: 'AUTOMATIC', sub: 'DIVER 200M', curvedText: false });
const curvedArt = context.dialFaceSvg(curvedPart);
const curvedSpec = context.dialSpecText(curvedPart, NH35, null);
const curvedRing = markerPartFor({ track: false, brand: 'AUTOMATIC', sub: 'DIVER 200M',
  curvedText: true, decorations: [{ kind: 'ring', dia: 14, thickness: 0.4 }] });
const curvedClear = markerPartFor({ track: false, brand: 'AUTOMATIC', sub: 'DIVER 200M',
  curvedText: true, decorations: [{ kind: 'ring', dia: 10, thickness: 0.4 }] });
check('curved text follows the dial arcs and is recorded in the spec',
  curvedPart.curvedText === true && straightPart.curvedText === false &&
    curvedArt.indexOf('data-curved="1"') !== -1 &&
    (curvedArt.match(/<text /g) || []).length >= 19 &&
    context.dialFaceSvg(straightPart).indexOf('data-curved') === -1 &&
    curvedSpec.indexOf('Text layout') !== -1 && curvedSpec.indexOf('Curved along the dial') !== -1 &&
    context.dialSpecText(straightPart, NH35, null).indexOf('Straight') !== -1 &&
    context.dialLayoutNotes(curvedRing).some((n) => /^Brand text "AUTOMATIC".*runs into the decoration ring\./.test(n)) &&
    !context.dialLayoutNotes(curvedClear).some((n) => /runs into/.test(n)),
  (curvedArt.match(/<text /g) || []).length + ' curved glyphs; ' +
    JSON.stringify(context.dialLayoutNotes(curvedRing)));

const moonPart = markerPartFor({ extraWindow: 'moonphase' });
const powerPart = markerPartFor({ extraWindow: 'power' });
const dayNightPart = markerPartFor({ extraWindow: 'daynight' });
const moonArt = context.dialFaceSvg(moonPart);
const powerArt = context.dialFaceSvg(powerPart);
const dayNightArt = context.dialFaceSvg(dayNightPart);
const moonSpec = context.dialSpecText(moonPart, NH35, null);
const moonWinSvg = context.dialExportSvg(moonPart, NH35);
const date6Extra = markerPartFor({ extraWindow: 'moonphase', datePos: '6', dateHidden: false });
const extraVk63 = CATALOG.movements.find((m) => m.id === 'vk63');
const registerExtra = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  extraWindow: 'daynight'
}), extraVk63, null);
const badWindow = markerPartFor({ extraWindow: 'nope' });
check('an extra complication window draws at 6, takes the marker there and is recorded in the spec',
  badWindow.extraWindow === 'none' &&
    context.dialLayoutExtraBox(badWindow) === null && context.dialLayoutExtraBox(moonPart) !== null &&
    context.dialLayoutExtraBox(moonPart).left === -3.1 && context.dialLayoutExtraBox(moonPart).right === 3.1 &&
    Math.abs(context.dialLayoutExtraBox(moonPart).top - (moonPart.dia / 2 * 0.46 - 1.6)) < 1e-9 &&
    Math.abs(context.dialLayoutExtraBox(moonPart).bottom - (moonPart.dia / 2 * 0.46 + 1.6)) < 1e-9 &&
    moonArt.indexOf('data-extra-window="moonphase"') !== -1 &&
    powerArt.indexOf('data-extra-window="power"') !== -1 &&
    dayNightArt.indexOf('data-extra-window="daynight"') !== -1 &&
    !context.dialLayoutMarkers(moonPart).some((m) => m.hour === 6) &&
    context.dialLayoutMarkers(defaultMarkerPart).some((m) => m.hour === 6) &&
    moonSpec.indexOf('Extra window') !== -1 && moonSpec.indexOf("Moon phase at 6 o'clock") !== -1 &&
    context.dialSpecText(powerPart, NH35, null).indexOf("Power reserve at 6 o'clock") !== -1 &&
    context.dialSpecText(dayNightPart, NH35, null).indexOf("Day-night at 6 o'clock") !== -1 &&
    moonWinSvg.indexOf('<g id="layer-windows">') !== -1 &&
    context.dialLayoutExtraBox(moonPart).left === -3.1 && context.dialLayoutExtraBox(moonPart).right === 3.1 &&
    context.dialLayoutNotes(date6Extra).some((n) => /date window both sit at 6/.test(n)) &&
    context.dialLayoutNotes(registerExtra).some((n) => /register sits at 6.*under the day-night window/.test(n)),
  moonSpec.match(/^Extra window.*$/m) + ' / ' + JSON.stringify(context.dialLayoutNotes(date6Extra)));

const presetLayers = context.dialLayerMoved(context.defaultDialDesign(), 'text', -1);
const presetDesign = Object.assign(context.defaultDialDesign(), {
  name: 'Original', color: '#7a1f1c', finish: 'fume', pattern: 'soleil',
  markerSize: 125, markerSpread: 1.5, track: true, gmtTrack: false, trackStyle: 'dot', trackInset: 1.2,
  curvedText: true, extraWindow: 'moonphase', brand: 'AURORA', textSize: 115,
  printLayers: presetLayers,
  logo: { data: 'data:image/svg+xml;base64,AA==', name: 'mark.svg', w: 1, h: 1, size: 6 }
});
const presetPick = context.dialPresetFromDesign(presetDesign, ' Night ', 'p1');
const presetApplied = context.dialApplyLook(context.defaultDialDesign(), presetPick.look);
const presetNorm = context.dialPresetClean({ id: 'p2', name: 'Warm', look: {
  color: '#7a1f1c', track: true, gmtTrack: false, curvedText: true, extraWindow: 'moonphase',
  markerGroups: [{ type: 'dots', hours: [3, 0, 3] }], indexHeight: 0.8,
  colorRef: 'nope', bogus: 'x'
} });
const presetClean = context.dialCleanLook({ color: 'red', finish: 'matte', bogus: 1, markerGroups: 'x' });
const saveNew = context.dialSavePreset([], presetDesign, 'Night', 'p1');
const saveSame = context.dialSavePreset(saveNew.presets, presetDesign, 'night', 'p2');
let saveFull = saveNew.presets;
for (let si = 0; si < 7; si++) saveFull = context.dialSavePreset(saveFull, presetDesign, 'P' + si, 'x' + si).presets;
const saveOver = context.dialSavePreset(saveFull, presetDesign, 'Over', 'z');
const saveFallback = context.dialSavePreset([], context.defaultDialDesign(), '');
check('full-look presets keep the complete look and leave name, logo and dial cut alone',
  context.DIAL_PRESETS_MAX === 8 &&
    presetPick.id === 'p1' && presetPick.name === 'Night' &&
    presetPick.look.name === undefined && presetPick.look.logo === undefined &&
    Object.keys(presetPick.look).length === context.DIAL_LOOK_FIELDS.length &&
    presetPick.look.color === '#7a1f1c' && presetPick.look.finish === 'fume' &&
    presetPick.look.markerSize === 125 && presetPick.look.trackStyle === 'dot' &&
    presetPick.look.gmtTrack === false && presetPick.look.visibleHours === null &&
    presetPick.look.markerGroups.length === 0 && presetPick.look.colorRef === null &&
    presetPick.look.curvedText === true && presetPick.look.extraWindow === 'moonphase' &&
    presetPick.look.printLayers.length === 10 && presetPick.look.printLayers[0] === 'text' &&
    presetPick.look.printLayers[1] === 'logo' &&
    presetApplied.printLayers.length === 10 && presetApplied.printLayers[0] === 'text' &&
    presetNorm.look.printLayers.length === 10 && presetNorm.look.printLayers[0] === 'logo' &&
    presetApplied.name === context.defaultDialDesign().name && presetApplied.logo === null &&
    presetApplied.color === '#7a1f1c' && presetApplied.finish === 'fume' &&
    presetApplied.track === true && presetApplied.trackStyle === 'dot' &&
    presetApplied.markerSize === 125 && presetApplied.textSize === 115 &&
    presetApplied.gmtTrack === false && presetApplied.curvedText === true &&
    presetApplied.extraWindow === 'moonphase' &&
    presetNorm && presetNorm.look.colorRef === null && presetNorm.look.bogus === undefined &&
    presetNorm.look.finish === 'sunray' && presetNorm.look.gmtTrack === false &&
    presetNorm.look.markerGroups[0].hours.join(',') === '0,3' && presetNorm.look.indexHeight === 0.8 &&
    presetClean.finish === 'matte' && presetClean.color === undefined && presetClean.markerGroups === undefined &&
    context.dialPresetClean({ name: '', look: { color: '#000000' } }) === null &&
    context.dialPresetFromDesign(context.defaultDialDesign(), '', '').name === 'Preset' &&
    saveNew.saved === true && saveNew.updated === false && saveNew.presets.length === 1 &&
    saveSame.saved === true && saveSame.updated === true && saveSame.presets.length === 1 &&
    saveSame.presets[0].id === 'p1' && saveSame.name === 'night' &&
    saveFull.length === 8 && saveOver.saved === false && saveOver.full === true &&
    saveOver.presets.length === 8 && saveFallback.name === 'Custom dial',
  JSON.stringify(presetPick.look).slice(0, 180));

const layerPart = markerPartFor({ track: true, brand: 'AUTO', extraWindow: 'moonphase',
  decorations: [{ kind: 'ring', dia: 22, thickness: 0.4 }] });
const layerSvg = context.dialExportSvg(layerPart, NH35);
const layerPos = ['surface', 'track', 'decorations', 'markers', 'windows', 'text'].map((l) => layerSvg.indexOf('<g id="layer-' + l + '">'));
check('the exported SVG groups artwork by print layer',
  context.DIAL_SVG_LAYERS.join(',') === 'surface,track,decorations,markers,gmt,subdials,windows,date,text,logo' &&
    layerPos.every((pos, i) => pos !== -1 && (i === 0 || pos > layerPos[i - 1])) &&
    layerSvg.indexOf('id="layer-gmt"') === -1 && layerSvg.indexOf('id="layer-date"') === -1 &&
    layerSvg.indexOf('id="artwork"') !== -1 &&
    context.dialFaceSvg(layerPart).indexOf('id="layer-') === -1 &&
    context.dialSpecText(layerPart, NH35, null).indexOf('back to front; the Print layers row above reads front to back') !== -1,
  layerPos.join(','));

const defaultLayerIds = context.dialPrintLayers(layerPart).join(',');
const movedLayers = context.dialLayerMoved(layerPart, 'text', -1);
const movedPart = Object.assign({}, layerPart, { printLayers: movedLayers });
const movedSvg = context.dialExportSvg(movedPart, NH35);
const movedSpec = context.dialSpecText(movedPart, NH35, null);
const movedBack = context.dialLayerMoved(movedPart, 'text', 1).join(',');
const previewOrderPart = Object.assign({}, layerPart, {
  printLayers: context.dialLayerMoved(layerPart, 'decorations', -1)
});
const movedPreview = context.dialFaceSvg(previewOrderPart);
check('print layers move up and down in the preview, export and spec',
  defaultLayerIds === 'logo,text,date,windows,subdials,gmt,markers,decorations,track,surface' &&
    movedLayers.slice(0, 2).join(',') === 'text,logo' &&
    movedSvg.indexOf('<g id="layer-logo"') < movedSvg.indexOf('<g id="layer-text"') &&
    movedPreview.indexOf('data-layer="markers"') !== -1 &&
    movedPreview.indexOf('data-layer="markers"') < movedPreview.indexOf('data-layer="decorations"') &&
    movedSpec.indexOf('Print layers') !== -1 &&
    /^Print layers.*Text · Logo.*— front to back/m.test(movedSpec) &&
    context.dialPrintLayersCustom(layerPart) === false &&
    context.dialPrintLayersCustom(movedPart) === true &&
    movedBack === defaultLayerIds &&
    context.dialLayerMoved(layerPart, 'logo', -1).join(',') === defaultLayerIds &&
    context.dialLayerMoved(layerPart, 'surface', 1).join(',') === defaultLayerIds,
  defaultLayerIds + ' / ' + movedLayers.slice(0, 2).join(','));

const cleanedLayers = context.dialPrintLayers({ printLayers: [
  'text', 'bogus', 'text', { id: 'markers-copy-1', type: 'markers', x: 3 }, 7, null
] });
const cleanedReversed = context.dialPrintLayers({ printLayers:
  context.dialLayerDefaultList().slice().reverse() });
const cleanedOld = context.dialPrintLayers({ printLayers:
  context.dialLayerDefaultList().map((t) => ({ id: t, type: t, x: 2, y: 3 })) });
check('a saved print-layer list keeps one row per layer type and restores missing ones',
  cleanedLayers.length === 10 && cleanedLayers.every((t) => typeof t === 'string') &&
    cleanedLayers.join(',') === 'logo,text,date,windows,subdials,gmt,markers,decorations,track,surface' &&
    cleanedReversed[0] === 'surface' && cleanedReversed[9] === 'logo' &&
    cleanedOld.join(',') === context.dialLayerDefaultList().join(',') &&
    context.dialPrintLayers({ printLayers: [] }).join(',') === context.dialLayerDefaultList().join(','),
  JSON.stringify({ cleaned: cleanedLayers, reversed: cleanedReversed }));

const methodPart = markerPartFor({ brand: 'AURORA' });
const methodDefaults = context.dialElementMethods(methodPart);
const methodPrinted = context.dialElementMethods(Object.assign({}, context.defaultDialDesign(), { indices: 'printed' }));
const methodDesign = Object.assign({}, context.defaultDialDesign(), {
  elementMethods: { markers: 'pad-print', numerals: 'engraving', logo: 'decal', text: 'engraving',
    track: 'decal', decorations: 'applied', bogus: 'laser', audio: 'decal' }
});
const methodPartOut = context.customDialPart(methodDesign, NH35, null);
const methodLabel = context.dialElementMethodsLabel(methodPartOut);
const methodSpec = context.dialSpecText(methodPartOut, NH35, null);
const savedMethods = context.dialSavedElementMethods({ markers: 'decal', bogus: 'applied', text: 'laser' });
const methodBad = context.dialElementMethods(Object.assign({}, context.defaultDialDesign(), {
  indices: 'printed', elementMethods: { markers: 'laser', numerals: 7 }
}));
check('each dial element records its production method in the design and spec', (() => {
  const keys = 'markers,numerals,logo,text,track,decorations';
  return Object.keys(methodDefaults).join(',') === keys &&
    methodDefaults.markers === 'applied' && methodDefaults.numerals === 'pad-print' &&
    methodDefaults.logo === 'pad-print' && methodDefaults.text === 'pad-print' &&
    methodDefaults.track === 'pad-print' && methodDefaults.decorations === 'pad-print' &&
    methodPrinted.markers === 'pad-print' &&
    methodPartOut.elementMethods.numerals === 'engraving' &&
    methodPartOut.elementMethods.bogus === undefined &&
    methodLabel === 'Markers: Pad-print · Numerals: Engraving · Logo: Decal · Text: Engraving · Minute track: Decal · Decorations: Applied' &&
    /^Production methods.*Markers: Pad-print · Numerals: Engraving · Logo: Decal · Text: Engraving · Minute track: Decal · Decorations: Applied/m.test(methodSpec) &&
    Object.keys(savedMethods).join(',') === 'markers' && savedMethods.markers === 'decal' &&
    methodBad.markers === 'pad-print' && methodBad.numerals === 'pad-print' &&
    methodBad.bogus === undefined;
})(),
  'default markers ' + methodDefaults.markers + ' / printed markers ' + methodPrinted.markers + ' / ' + methodLabel);

const raisedBase = Object.assign({}, context.defaultDialDesign(), {
  brand: 'AURORA', sub: 'AUTOMATIC', dateHidden: true,
  indices: 'applied', numerals: 'roman', layout: 'quarter',
  indexFinish: 'brushed', artMetal: '#d8b46a', artFinish: 'satin',
  elementMethods: { markers: 'applied', numerals: 'applied', text: 'applied', track: 'applied',
    decorations: 'applied' },
  decorations: [{ kind: 'ring', dia: 20, thickness: 0.3 }]
});
const raisedPart = context.customDialPart(raisedBase, NH35, null);
const raisedIndexPaint = context.dialIndexPaint(raisedPart, raisedPart.accent);
const raisedIndexSvg = context.dialIndexSvg(raisedPart, raisedPart.dia / 2);
const raisedFace = context.dialFaceSvg(raisedPart);
const raisedExport = context.dialExportSvg(raisedPart, NH35);
const raisedSpec = context.dialSpecText(raisedPart, NH35, null);
const raisedPreset = context.dialPresetFromDesign(raisedBase, 'Raised', 'ra');
const raisedApplied = context.dialApplyLook(context.defaultDialDesign(), raisedPreset.look);
const raisedClean = context.dialPresetLook({ indexFinish: 'laser', artFinish: 'laser', artMetal: 'nope' });
const raisedPlain = context.customDialPart(Object.assign({}, raisedBase, {
  indexFinish: 'polished', artMetal: null, artFinish: 'polished', elementMethods: {}
}), NH35, null);
const raisedPlainSpec = context.dialSpecText(raisedPlain, NH35, null);
check('raised index and artwork finishes and colours clean, save in presets and reach the spec and artwork',
  context.dialIndexFinish({}) === 'polished' &&
    context.dialIndexFinish({ indexFinish: 'brushed' }) === 'brushed' &&
    context.dialIndexFinish({ indexFinish: 'laser' }) === 'polished' &&
    context.dialArtFinish({}) === 'polished' &&
    context.dialArtFinish({ artFinish: 'satin' }) === 'satin' &&
    context.dialArtFinish({ artFinish: 'laser' }) === 'polished' &&
    context.dialRaisedTone('#dfe6ee', 'polished') === '#dfe6ee' &&
    context.dialRaisedTone('#dfe6ee', 'brushed') !== '#dfe6ee' &&
    context.dialRaisedTone('#dfe6ee', 'satin') !== '#dfe6ee' &&
    raisedPart.indexFinish === 'brushed' && raisedPart.artMetal === '#d8b46a' &&
    raisedPart.artFinish === 'satin' &&
    raisedIndexSvg.indexOf('data-raised-index="1"') !== -1 &&
    raisedIndexSvg.indexOf('data-raised-finish="brushed"') !== -1 &&
    raisedIndexSvg.indexOf('fill="' + raisedIndexPaint + '"') !== -1 &&
    raisedIndexSvg.indexOf('data-raised-art="1"') !== -1 &&
    raisedFace.indexOf('data-raised-art="1"') !== -1 &&
    raisedFace.indexOf('data-raised-finish="satin"') !== -1 &&
    raisedExport.indexOf('data-raised-index="1"') !== -1 &&
    raisedExport.indexOf('data-raised-art="1"') !== -1 &&
    /^Raised index finish +Brushed finish · Steel \(#DFE6EE\)$/m.test(raisedSpec) &&
    /^Raised artwork.*Satin finish · Gold \(#D8B46A\) · applied to numerals, text, minute track and decorations$/m.test(raisedSpec) &&
    /COLOUR REFERENCES[\s\S]*Raised artwork.*Gold \(#D8B46A\) · Pantone 871 C \(metallic gold\)/.test(raisedSpec) &&
    raisedPlain.artMetal === null && raisedPlain.artFinish === 'polished' &&
    /^Raised index finish +Polished finish · Steel \(#DFE6EE\)$/m.test(raisedPlainSpec) &&
    /^Raised artwork.*Not used — no element set to Applied in Production methods$/m.test(raisedPlainSpec) &&
    raisedPreset.look.indexFinish === 'brushed' && raisedPreset.look.artMetal === '#d8b46a' &&
    raisedPreset.look.artFinish === 'satin' && raisedApplied.indexFinish === 'brushed' &&
    raisedApplied.artMetal === '#d8b46a' && raisedApplied.artFinish === 'satin' &&
    raisedClean.indexFinish === 'polished' && raisedClean.artFinish === 'polished' &&
    raisedClean.artMetal === null,
  JSON.stringify({ indexPaint: raisedIndexPaint, artPaint: context.dialArtPaint(raisedPart),
    spec: (raisedSpec.match(/^Raised .*$/gm) || []).join(' || ') }));

const raisedArtBase = Object.assign({}, context.defaultDialDesign(), {
  brand: 'AURORA', sub: 'AUTOMATIC', dateHidden: true,
  indices: 'none', numerals: 'roman', layout: 'quarter',
  artMetal: '#d8b46a', artFinish: 'brushed',
  logo: { data: 'data:image/svg+xml;base64,PHN2Zy8+', name: 'mark.svg', w: 10, h: 10, size: 6, pos: 'top' },
  decorations: [{ kind: 'ring', dia: 20, thickness: 0.3 }]
});
function raisedArtWith(methods, extra) {
  return context.customDialPart(Object.assign({}, raisedArtBase, { elementMethods: methods }, extra || {}), NH35, null);
}
const raisedLogo = raisedArtWith({ logo: 'applied' });
const raisedLogoArt = context.dialLogoSvg(raisedLogo);
const raisedLogoPaint = context.dialArtPaint(raisedLogo);
const raisedLogoPlain = context.dialLogoSvg(raisedArtWith({ logo: 'pad-print' }));
const raisedText = raisedArtWith({ text: 'applied' });
const raisedTextArt = context.dialTextSvg(raisedText, raisedText.dia / 2);
const raisedTrack = raisedArtWith({ track: 'applied' });
const raisedTrackArt = context.dialMinuteTrackSvg(raisedTrack, raisedTrack.dia / 2);
const raisedDeco = raisedArtWith({ decorations: 'applied' });
const raisedDecoArt = context.dialDecorationsSvg(raisedDeco);
const raisedDecoFollow = raisedArtWith({ decorations: 'applied' },
  { artMetal: null, metal: '#1d2126', artFinish: 'polished' });
const raisedLowArt = raisedArtWith({ decorations: 'applied' },
  { color: '#132a45', artMetal: '#1d2126', artFinish: 'polished' });
const raisedLowNotes = context.dialReadabilityNotes(raisedLowArt);
const raisedLowIndex = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  color: '#efe7d8', metal: '#dfe6ee', indexFinish: 'brushed', dateHidden: true,
  brand: '', sub: '', track: true, indices: 'applied', numerals: 'none'
}), NH35, null);
const raisedTonePaint = context.dialIndexPaint(raisedLowIndex, raisedLowIndex.accent).toUpperCase();
const raisedIndexNotes = context.dialReadabilityNotes(raisedLowIndex);
const raisedOwnDeco = raisedArtWith({ decorations: 'applied' }, {
  color: '#132a45', artMetal: '#1d2126', artFinish: 'polished',
  decorations: [{ kind: 'ring', dia: 20, thickness: 0.3, metal: '#dfe6ee' }]
});
const raisedOwnDecoNotes = context.dialReadabilityNotes(raisedOwnDeco);
const raisedLowTrack = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  color: '#efe7d8', metal: '#dfe6ee', dateHidden: true, brand: '', sub: '',
  track: true, numerals: 'none', layout: 'none', indices: 'none',
  artMetal: '#1d2126', artFinish: 'polished', elementMethods: { track: 'applied' }
}), NH35, null);
const raisedTrackNotes = context.dialReadabilityNotes(raisedLowTrack);
const raisedDupArt = context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
  color: '#efe7d8', metal: '#dfe6ee', indexFinish: 'brushed', artFinish: 'brushed',
  artMetal: null, dateHidden: true, brand: '', sub: '', track: true,
  indices: 'applied', numerals: 'none',
  decorations: [{ kind: 'ring', dia: 20, thickness: 0.3 }],
  elementMethods: { decorations: 'applied' }
}), NH35, null);
const raisedDupNotes = context.dialReadabilityNotes(raisedDupArt);
check('raised artwork elements draw in their colour and finish, and readability reads the painted colours',
  raisedLogoArt.indexOf('data-raised-art="1"') !== -1 &&
    raisedLogoArt.indexOf('data-raised-finish="brushed"') !== -1 &&
    raisedLogoArt.indexOf('feFlood flood-color="' + raisedLogoPaint + '"') !== -1 &&
    raisedLogoPlain.indexOf('data-raised-art') === -1 && raisedLogoPlain.indexOf('<image') !== -1 &&
    raisedTextArt.indexOf('data-raised-art="1"') !== -1 &&
    raisedTextArt.indexOf('fill="' + context.dialArtPaint(raisedText) + '"') !== -1 &&
    raisedTrackArt.indexOf('data-raised-art="1"') !== -1 &&
    raisedTrackArt.indexOf('stroke="' + context.dialArtPaint(raisedTrack) + '"') !== -1 &&
    raisedDecoArt.indexOf('data-raised-art="1"') !== -1 &&
    raisedDecoArt.indexOf('stroke="' + context.dialArtPaint(raisedDeco) + '"') !== -1 &&
    context.dialArtMetal(raisedDecoFollow) === '#1d2126' &&
    context.dialDecorationsSvg(raisedDecoFollow).indexOf('stroke="#1d2126"') !== -1 &&
    raisedLowNotes.some((n) => /^Raised artwork #1D2126 is only .* against the base #132A45/.test(n)) &&
    raisedIndexNotes.some((n) => n.indexOf('Applied markers ' + raisedTonePaint + ' are only ') === 0) &&
    context.dialRaisedArtPaintUsed(raisedDeco) &&
    !context.dialRaisedArtPaintUsed(raisedOwnDeco) &&
    raisedOwnDecoNotes.every((n) => n.indexOf('Raised artwork') !== 0) &&
    raisedTrackNotes.some((n) => n.indexOf('Print ink') === 0) &&
    raisedTrackNotes.every((n) => n.indexOf('minute track') === -1) &&
    raisedDupNotes.filter((n) => /#C0C7CF/.test(n) && /(is|are) only/.test(n)).length === 1 &&
    context.dialRaisedIndexSpec(markerPartFor({ indices: 'none', numerals: 'none' }))
      .indexOf('Not applicable — no applied markers drawn') !== -1,
      raisedLowNotes.join(' | ') + ' / ' + raisedIndexNotes.join(' | ') + ' / ' +
        raisedOwnDecoNotes.join(' | ') + ' / ' + raisedTrackNotes.join(' | ') + ' / ' + raisedDupNotes.join(' | '));

const raisedLogoSpec = context.dialSpecText(raisedLogo, NH35, null);
const raisedLogoPlainSpec = context.dialSpecText(raisedArtWith({ logo: 'pad-print' }), NH35, null);
const raisedLogoFollow = raisedArtWith({ logo: 'applied' },
  { artMetal: null, artFinish: 'polished', metal: '#1d2126' });
const raisedLogoFollowSpec = context.dialSpecText(raisedLogoFollow, NH35, null);
const raisedTextLogoSpec = context.dialSpecText(raisedText, NH35, null);
check('an applied logo words its raised tint in the spec and a printed logo stays as supplied',
  context.dialLogoColourSpec(raisedLogo) ===
    'Applied — tinted Gold (#D8B46A), brushed finish · one colour only' &&
    /^Colour.*Applied — tinted Gold \(#D8B46A\), brushed finish · one colour only$/m.test(raisedLogoSpec) &&
    context.dialLogoColourSpec(raisedLogoFollow) ===
      'Applied — tinted Black (#1D2126), polished finish (follows index colour) · one colour only' &&
    /^Colour.*Applied — tinted Black \(#1D2126\), polished finish \(follows index colour\) · one colour only$/m.test(raisedLogoFollowSpec) &&
    context.dialLogoColourSpec(raisedArtWith({ logo: 'pad-print' })) ===
      'As supplied — confirm single-colour print or full colour' &&
    /^Colour.*As supplied — confirm single-colour print or full colour$/m.test(raisedLogoPlainSpec) &&
    /^Colour.*As supplied — confirm single-colour print or full colour$/m.test(raisedTextLogoSpec),
  [raisedLogoSpec, raisedLogoPlainSpec].map((s) => (s.match(/^Colour .*$/m) || [''])[0]).join(' || '));

/* ---------------- bench undo and redo history ---------------- */

let benchHistNow = 1000;
const benchHist = context.createBenchHistory({ limit: 3, mergeMs: 800, now: () => benchHistNow });
const histA = { parts: { hands: 'h_dauphine' } };
const histB = { parts: { hands: 'h_pencil' } };
check('a fresh bench history can neither undo nor redo',
  benchHist.canUndo() === false && benchHist.canRedo() === false &&
    benchHist.undo(histA) === null && benchHist.redo(histA) === null);
const histC = { parts: { hands: 'h_snow' } };
benchHist.record(histA, 'first change');
benchHist.record(histB, 'changing the hands');
const histUndone = benchHist.undo(histC);
const redoReady = benchHist.canRedo();
const histRedone = benchHist.redo(histB);
check('bench history undoes and redoes in order and keeps the step label',
  histUndone && histUndone.state.parts.hands === 'h_pencil' &&
    histUndone.label === 'changing the hands' && redoReady === true &&
    histRedone && histRedone.state.parts.hands === 'h_snow' && benchHist.canUndo(),
  JSON.stringify([histUndone, histRedone]));
benchHist.clear();
benchHistNow = 2000;
for (let i = 1; i <= 5; i++) { benchHistNow += 1000; benchHist.record({ n: i }, 'step ' + i); }
const histSizeBefore = benchHist.size();
const stepBack = [benchHist.undo({ n: 6 }), benchHist.undo({ n: 5 }), benchHist.undo({ n: 4 })];
check('bench history keeps the newest three steps and drops older ones',
  histSizeBefore === 3 && stepBack.every(Boolean) &&
    stepBack.map((s) => s.state.n).join(',') === '5,4,3' && benchHist.undo({ n: 3 }) === null,
  histSizeBefore + ' kept · ' + stepBack.map((s) => s && s.state.n).join(','));
benchHist.clear();
benchHistNow = 10000;
benchHist.record({ n: 1 }, 'one');
benchHist.record({ n: 2 }, 'two');
benchHist.undo({ n: 3 });
benchHist.record({ n: 4 }, 'four');
check('a new bench step clears Redo', benchHist.canRedo() === false && benchHist.canUndo() === true);
benchHist.clear();
benchHistNow = 20000;
const groupedFirst = benchHist.record({ n: 1 }, 'moving the hands', 'bench-time');
benchHistNow = 20500;
const groupedMerge = benchHist.record({ n: 2 }, 'moving the hands', 'bench-time');
benchHistNow = 21000;
const groupedNext = benchHist.record({ n: 3 }, 'moving the hands', 'bench-time');
check('a grouped drag stays one bench step and starts a new step after the merge window',
  groupedFirst === true && groupedMerge === false && benchHist.size() === 1 && groupedNext === false,
  benchHist.size() + ' steps');
benchHistNow = 30000;
benchHist.clear();
const dedupeFirst = benchHist.record({ n: 7 }, 'seven');
const dedupeSame = benchHist.record({ n: 7 }, 'seven');
check('bench history drops a step identical to the one before it',
  dedupeFirst === true && dedupeSame === false && benchHist.size() === 1, benchHist.size() + ' steps');
const originalSnap = { parts: { hands: 'h_baton' } };
benchHist.record(originalSnap, 'copy');
originalSnap.parts.hands = 'mutated';
const copiedBack = benchHist.undo({ parts: { hands: 'h_pencil' } });
check('bench history keeps its own copy of every snapshot',
  copiedBack && copiedBack.state.parts.hands === 'h_baton', JSON.stringify(copiedBack));

/* ---------------- square dials: rim tracks, GMT track, numerals and decorations ---------------- */

function squareDialPart(over) {
  return context.customDialPart(Object.assign({}, context.defaultDialDesign(), {
    shape: 'square', dateHidden: true, brand: '', sub: '', track: true, pattern: 'none',
    indices: 'none', numerals: 'none', layout: 'full'
  }, over || {}), NH35, null, 27.4);
}
function minEdgeClear(part) {
  let min = Infinity;
  context.dialLayoutMarkers(part).forEach((m) => {
    if (!m.box) return;
    [[m.box.left, m.box.top], [m.box.right, m.box.top],
      [m.box.right, m.box.bottom], [m.box.left, m.box.bottom]].forEach(([x, y]) => {
      min = Math.min(min, context.dialEdgeClearance(part, part.dia / 2, x, y));
    });
  });
  return min;
}
const sqLineSvg = context.dialMinuteTrackSvg(squareDialPart({ trackStyle: 'line' }), 13.5);
const sqDotSvg = context.dialMinuteTrackSvg(squareDialPart({ trackStyle: 'dot' }), 13.5);
const sqSubSvg = context.dialMinuteTrackSvg(squareDialPart({ trackStyle: 'subminute', trackTicks: 3 }), 13.5);
const sqRoundPart = squareDialPart({ shape: 'round' });
const sqRoundTrack = context.dialMinuteTrackSvg(sqRoundPart, sqRoundPart.dia / 2);
check('a square dial draws its minute track along the square edge',
  (sqLineSvg.match(/<line /g) || []).length === 60 &&
    sqLineSvg.indexOf('transform="rotate(') === -1 &&
    sqLineSvg.indexOf('<line x1="0" y1="-12.95" x2="0" y2="-12.15"') !== -1 &&
    sqLineSvg.indexOf('<line x1="7.477" y1="-12.95" x2="7.477" y2="-12.15"') !== -1 &&
    sqLineSvg.indexOf('<line x1="12.95" y1="0" x2="12.15" y2="0"') !== -1 &&
    context.dialMinuteTrackSvg(squareDialPart({ trackStyle: 'line', trackInset: 1.5 }), 13.5)
      .indexOf('<line x1="12" y1="0" x2="11.2" y2="0"') !== -1 &&
    (sqRoundTrack.match(/<line /g) || []).length === 60 &&
    sqRoundTrack.indexOf('transform="rotate(30)"') !== -1,
  '60 corner and flat ticks on the square · ' + (sqLineSvg.match(/<line /g) || []).length + ' round ticks');
check('square dot and sub-minute tracks follow the square edge too',
  (sqDotSvg.match(/<circle /g) || []).length === 60 &&
    sqDotSvg.indexOf('transform="rotate(') === -1 &&
    sqDotSvg.indexOf('<circle cx="12.65" cy="0" r="0.3"') !== -1 &&
    (sqSubSvg.match(/<line /g) || []).length === 240 &&
    sqSubSvg.indexOf('rotate') === -1 &&
    sqSubSvg.indexOf('<line x1="12.95" y1="0" x2="12.15" y2="0"') !== -1,
  (sqDotSvg.match(/<circle /g) || []).length + ' dots · ' + (sqSubSvg.match(/<line /g) || []).length + ' sub-minute lines');
const sqGmtPart = squareDialPart({});
sqGmtPart.gmtTrack = true;
const sqGmtSvg = context.dialGmtTrackSvg(sqGmtPart, 13.5);
const sqGmtHalf = context.dialGmtSquareHalf(13.5);
const sqGmtRound = squareDialPart({ shape: 'round' });
sqGmtRound.gmtTrack = true;
const sqGmtRoundSvg = context.dialGmtTrackSvg(sqGmtRound, sqGmtRound.dia / 2);
const sqGmtStartAt30 = sqGmtHalf / Math.cos(Math.PI / 6);
check('a square dial draws its GMT 24-hour track along a square that clears the hour markers',
  sqGmtStartAt30 <= 0.9 * 13.5 - 3.2 - 0.3 + 1e-9 &&
    (sqGmtSvg.match(/<line /g) || []).length === 24 &&
    (sqGmtSvg.match(/<line [^>]*rotate/g) || []).length === 0 &&
    sqGmtSvg.indexOf('<line x1="0" y1="-7.491" x2="0" y2="-6.491"') !== -1 &&
    sqGmtSvg.indexOf('<line x1="7.491" y1="0" x2="6.491" y2="0"') !== -1 &&
    sqGmtSvg.indexOf('<text y="-5.791"') !== -1 &&
    sqGmtRoundSvg.indexOf('transform="rotate(15)"') !== -1 &&
    sqGmtRoundSvg.indexOf('<line x1="0" y1="-9.75" x2="0" y2="-8.75" transform="rotate(0)"') !== -1,
  'square half ' + sqGmtHalf.toFixed(3) + ' mm · ' + sqGmtStartAt30.toFixed(2) + ' mm on the 30° ray');
const sqArabic100 = squareDialPart({ numerals: 'arabic', layout: 'full', numberSize: 100 });
const sqArabic120 = squareDialPart({ numerals: 'arabic', layout: 'full', numberSize: 120 });
const sqArabicClear100 = minEdgeClear(sqArabic100);
const sqArabicClear120 = minEdgeClear(sqArabic120);
check('square printed numerals sit inside the track at 100% and warn when enlarged into it',
  sqArabicClear100 >= 1.5 &&
    context.dialLayoutNotes(sqArabic100).every((n) => !/runs into markers/.test(n)) &&
    sqArabicClear120 < 1.35 &&
    context.dialLayoutNotes(sqArabic120).some((n) => /The minute track runs into markers at 10\./.test(n)),
  'clearance ' + sqArabicClear100.toFixed(2) + ' mm at 100%, ' + sqArabicClear120.toFixed(2) + ' mm at 120%');
const sqRoman100 = squareDialPart({ numerals: 'roman', layout: 'full', numberSize: 100 });
const sqRoman120 = squareDialPart({ numerals: 'roman', layout: 'full', numberSize: 120 });
const sqRomanClear100 = minEdgeClear(sqRoman100);
const sqRomanClear120 = minEdgeClear(sqRoman120);
check('square Roman artwork is scaled to fit inside the square and clear the track',
  sqRomanClear100 >= 1.5 &&
    sqRomanClear120 >= 1.35 &&
    context.dialLayoutNotes(sqRoman100).every((n) => !/runs into markers/.test(n)) &&
    context.dialLayoutNotes(sqRoman120).every((n) => !/runs into markers/.test(n)),
  'clearance ' + sqRomanClear100.toFixed(2) + ' mm at 100%, ' + sqRomanClear120.toFixed(2) + ' mm at 120%');
const sqRingDeco = squareDialPart({ decorations: [{ kind: 'ring', dia: 26, thickness: 0.3 }, { kind: 'tachymeter', dia: 26, thickness: 0.25 }] });
const sqLineInside = squareDialPart({ decorations: [{ kind: 'line', len: 16, dist: 12, angle: 0, thickness: 0.3 }] });
const sqLineOutside = squareDialPart({ decorations: [{ kind: 'line', len: 16, dist: 12, angle: 45, thickness: 0.3 }] });
check('square decorations stay circular inside the square, and a decoration line is measured against its edge',
  context.dialLayoutNotes(sqRingDeco).every((n) => !/past the dial edge/.test(n)) &&
    context.dialLayoutNotes(sqLineInside).every((n) => !/past the dial edge/.test(n)) &&
    context.dialLayoutNotes(sqLineOutside).some((n) => /The decoration line reaches 0\.7 mm past the dial edge\.$/.test(n)) &&
    context.dialLayoutNotes(squareDialPart({ sector: 'cross' })).every((n) => !/past the dial edge/.test(n)),
  JSON.stringify(context.dialLayoutNotes(sqLineOutside)));

/* The main process cuts the face down to those characters; a face that will not cut
 * down (or no characters named) comes back whole so the lettering never breaks. */
const { subsetFace } = require('../src/main/font-subset');
const georgiaFile = 'C:/Windows/Fonts/georgia.ttf';
const georgia = fs.existsSync(georgiaFile) ? fs.readFileSync(georgiaFile) : null;
/* The upgrade check above opens a page, which takes longer than everything after it, so the
 * total and the exit code wait for it: a failure found after the summary printed would
 * otherwise leave the suite green. */
function finish() {
  return Promise.resolve(upgradeDone).then(() => {
    console.log('\n' + (failed ? failed + ' fit check(s) failed' : 'all fit checks passed'));
    process.exitCode = failed ? 1 : 0;
  });
}

if (!georgia) {
  console.log('SKIP the font subsetter (no Georgia face on this machine)');
  finish();
} else {
  subsetFace(georgia, dialChars).then((small) => {
    const whole = georgia.length;
    console.log((small && small.length * 4 < whole && small.toString('latin1', 0, 4) === '\u0000\u0001\u0000\u0000'
      ? 'PASS ' : 'FAIL ') + 'the face carried is cut down to the dial\'s own glyphs' +
      (small ? '  -> ' + small.length + ' of ' + whole + ' bytes' : ''));
    if (!small || small.length * 4 >= whole || small.toString('latin1', 0, 4) !== '\u0000\u0001\u0000\u0000') failed += 1;
    return subsetFace(georgia, '');
  }).then((none) => {
    check('with no characters named the whole face comes back', none === null);
    return finish();
  }).catch((err) => {
    check('the font subsetter runs', false, err && err.message);
    return finish();
  });
}


