'use strict';

/* Fit and quartz-build checks in the real window.
 *
 *   npm run test:ui               (node test/ui-check.js)
 *   WS_PORT=9400 npm run test:ui   a different DevTools port
 *
 * Starts this folder's app on a throwaway profile, drives it with real mouse and key
 * events over the DevTools protocol, checks the style -> movement -> quartz-build flow,
 * the dial library (Save as new, Use this dial, the two-step Delete by mouse and by
 * Enter, Escape handing focus back, Tab staying inside the designer), that the designer
 * waits for a style, movement and case, that a watch design saves to disk and loads
 * back, that Ctrl+S writes over the file the build was opened from, what the build-sheet PDF
 * carries, and that a `.watchbuild` opened from Explorer — at startup, and while the app is
 * running — lands on the bench, that a `.watchlib` opened the same way is merged into the
 * library, and that the tablet page's movement selector keeps the look while the date window,
 * registers and 24-hour track follow the movement, then closes it and deletes the profile.
 * WS_USER_DATA is what keeps it away
 * from the build saved in your own profile: that file is never read or written.
 *
 * Needs Node 22 or newer for the built-in fetch and WebSocket.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/* The DevTools client, the launch and the wait for the first page are shared with the fit
 * suite's upgrade check, so there is one place to change when either suite's view of the app
 * changes. */
const { PORT, launch, attach, stop } = require('./cdp');
const { buildState, BUDGET: SAVE_BUDGET } = require('../scripts/save-measure');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (typeof fetch !== 'function' || typeof WebSocket !== 'function') {
  console.error('These checks need Node 22 or newer (built-in fetch and WebSocket).');
  process.exit(1);
}

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  -> ' + detail));
}

async function run(cdp, profile) {
  const evaluate = (expression) => cdp.evaluate(expression);

  const rect = (selector) => evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
    if (!node) return null; const box = node.getBoundingClientRect();
    return { x: box.x, y: box.y, w: box.width, h: box.height }; })()`);

  const click = async (selector) => {
    await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return false; node.scrollIntoView({ block: 'center', inline: 'center' }); return true; })()`);
    await sleep(90);
    const box = await rect(selector);
    if (!box) throw new Error('no element: ' + selector);
    const x = box.x + box.w / 2;
    const y = box.y + box.h / 2;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(180);
  };

  /* The style is a lookup now: set the select and let its change event do what a choice does. */
  const pickStyle = async (id) => {
    await evaluate(`(() => { const select = document.querySelector('#builds');
      select.value = ${JSON.stringify(id)};
      select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(320);
  };

  const cardState = (id) => evaluate(`(() => { const card = document.querySelector('#cards .card[data-id="${id}"]');
    if (!card) return 'absent';
    return card.getAttribute('aria-disabled') === 'true' ? 'blocked' : 'selectable'; })()`);

  const layers = () => evaluate(`[...document.querySelectorAll('.layer')].map((row) => ({
    name: row.querySelector('.lname').textContent.trim(),
    badge: row.querySelector('.badge').textContent.trim() }))`);

  const badgeOf = (list, name) => (list.find((row) => row.name === name) || {}).badge;
  const total = () => evaluate(`document.querySelector('#total').textContent.trim()`);
  const movementNames = () => evaluate(`[...document.querySelectorAll('#cards .card[data-cat="movement"]')]
    .map((card) => card.querySelector('.pname').textContent.trim())`);

  /* Where focus sits, by region, so a Tab that leaves the dialog is visible at a glance. */
  const focusWhere = `(() => { const active = document.activeElement; if (!active) return 'none';
    const zone = active.closest('#designer') ? 'dialog' : active.closest('.layout') ? 'tray' : 'page';
    return zone + ':' + active.tagName.toLowerCase() + (active.id ? '#' + active.id : ''); })()`;

  const library = () => evaluate(`(() => { const strip = document.querySelector('.libstrip');
    if (!strip) return null;
    return [...strip.querySelectorAll('.librow')].map((row) => ({
      name: row.querySelector('.libname').textContent.trim(),
      btn: row.querySelector('button').textContent.trim() })); })()`);

  /* The dial library's count sits in its strip at every size, including none. */
  const dialCap = () => evaluate(`(() => { const n = document.querySelector('.libstrip .libcap');
    return n ? n.textContent.trim() : 'none'; })()`);

  const dialLayer = () => evaluate(`(() => { const row = document.querySelector('.layer[data-goto="dial"]');
    return row.querySelector('.lpart').textContent.trim() + ' / ' + row.querySelector('.badge').textContent.trim(); })()`);

  const typeName = async (text) => {
    await click('#dcontrols [data-field="name"]');
    await evaluate(`document.querySelector('#dcontrols [data-field="name"]').select()`);
    await cdp.send('Input.insertText', { text });
  };

  /* One key as the window sees it. A button only activates on Enter when the event
   * carries the carriage-return text, so that arrives as a keydown. */
  const press = async (key, code, vk, extra) => {
    const base = Object.assign({ key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }, extra);
    await cdp.send('Input.dispatchKeyEvent', Object.assign({}, base, { type: base.text ? 'keyDown' : 'rawKeyDown' }));
    await cdp.send('Input.dispatchKeyEvent', Object.assign({}, base,
      { type: 'keyUp', text: undefined, unmodifiedText: undefined }));
    await sleep(100);
  };

  const tab = (shift) => press('Tab', 'Tab', 9, { modifiers: shift ? 8 : 0 });
  const enter = () => press('Enter', 'Enter', 13, { text: '\r', unmodifiedText: '\r' });

  const ready = async () => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const up = await evaluate(`document.readyState === 'complete' && !!document.querySelector('#canvas svg')`).catch(() => false);
      if (up) return;
      await sleep(200);
    }
    throw new Error('the page never finished loading');
  };

  await ready();

  /* ---------------- the proof checklist ---------------- */

  /* A fresh profile: nothing confirmed yet, and every item on screen. */
  const proofRows = await evaluate(`[...document.querySelectorAll('#proof .proofrow')].map((row) => row.textContent.trim())`);
  check('the side panel lists every proof item',
    proofRows.length === 8 && /Base colour matched/.test(proofRows[0]), proofRows.length + ' rows');
  check('a new build reads 0 of 8',
    (await evaluate(`document.getElementById('proofcount').textContent`)) === '0 of 8',
    await evaluate(`document.getElementById('proofcount').textContent`));

  await click('#proof .proofrow [data-proof="swatch"]');
  const tickedCount = await evaluate(`document.getElementById('proofcount').textContent`);
  const tickedDay = await evaluate(`(() => { const d = document.querySelector('#proof .proofrow.done .proofday');
    return d ? d.textContent : ''; })()`);
  check('ticking an item counts it and stamps the day',
    tickedCount === '1 of 8' && /2026/.test(tickedDay), tickedCount + ' · ' + tickedDay);

  await sleep(500);
  const proofSaved = await evaluate(`(() => { const s = window.desktop.loadState(); return s && s.proof; })()`);
  check('the tick is written to build-state.json',
    !!proofSaved && String(proofSaved.swatch).length === 10 &&
      proofSaved.swatch.charAt(4) === '-' && proofSaved.swatch.charAt(7) === '-',
    JSON.stringify(proofSaved));

  const proofSheet = await evaluate(`window.__buildSheet()`);
  check('the build sheet carries the checklist, ticked and unticked',
    /<h2>Proof checklist<\/h2>/.test(proofSheet) && /1 of 8 confirmed/.test(proofSheet) &&
      /☑/.test(proofSheet) && /☐/.test(proofSheet),
    (proofSheet.match(/1 of 8 confirmed/) || ['no count'])[0]);

  const proofFile = await evaluate(`window.__makerFiles().then((files) => {
    const f = files.filter((x) => /^proof-.*\\.txt$/.test(x.name))[0];
    return f ? { name: f.name, text: f.text } : null; })`);
  check('the maker bundle carries the checklist as a text file',
    !!proofFile && /\[x\] Base colour/.test(proofFile.text) && /\[ \] Lume type/.test(proofFile.text),
    proofFile && proofFile.name);

  await click('#proof .proofrow [data-proof="swatch"]');
  check('unticking drops it again',
    (await evaluate(`document.getElementById('proofcount').textContent`)) === '0 of 8' &&
      (await evaluate(`window.__proofState().swatch`)) === undefined);

  /* ---------------- step one is the style ---------------- */

  check('the tray starts with the style step',
    (await evaluate(`document.querySelector('.trayhead').textContent.trim()`)) === 'Start with a style');
  check('the style buttons sit above the part tabs',
    await evaluate(`(() => { const head = document.querySelector('.trayhead'), builds = document.querySelector('#builds'),
      tabs = document.querySelector('.tabs');
      if (!head || !builds || !tabs) return false;
      return !!(head.compareDocumentPosition(builds) & Node.DOCUMENT_POSITION_FOLLOWING) &&
             !!(builds.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING); })()`));

  await pickStyle('diver');
  check('choosing a style opens its movement list',
    await evaluate(`!!document.querySelector('.tab[data-tab="movement"].on')`));
  check('the movement hint names the style',
    /Diver style/.test(await evaluate(`document.querySelector('#trayhint').textContent`)));

  /* The style control is a lookup: every name shows in full, which a row of six equal
   * cards could not do — "Daytona" was being cut to "Dayto…" in the tray. */
  const stylePicker = await evaluate(`(() => { const s = document.querySelector('#builds');
    return { options: Array.from(s.options).map((o) => o.textContent),
      chosen: s.selectedOptions.length ? s.selectedOptions[0].textContent : '',
      blurb: document.querySelector('#buildblurb').textContent,
      clipped: s.scrollWidth > s.clientWidth + 1 }; })()`);
  check('the style picker lists every style in full',
    stylePicker.options.join(',') === 'Diver,Dress,Field,GMT,Chrono,Daytona' &&
      stylePicker.chosen === 'Diver' && !stylePicker.clipped,
    stylePicker.options.join(',') + ' · chosen ' + stylePicker.chosen +
      (stylePicker.clipped ? ' · clipped' : ' · not clipped'));
  await pickStyle('daytona');
  const daytonaPick = await evaluate(`(() => ({ chosen: document.querySelector('#builds').selectedOptions[0].textContent,
    blurb: document.querySelector('#buildblurb').textContent }))()`);
  check('choosing a style sets it and says what it is',
    daytonaPick.chosen === 'Daytona' && /ice-blue/.test(daytonaPick.blurb), daytonaPick.blurb);
  await pickStyle('diver');

  let names = await movementNames();
  check('Diver lists mechanical three-hand movements',
    ['Seiko NH35A', 'Seiko NH36A', 'Seiko NH38', 'Miyota 9015'].every((name) => names.includes(name)), names);
  check('Diver lists quartz movements too',
    ['Seiko VH31 quartz', 'Ronda 515 quartz'].every((name) => names.includes(name)), names);
  check('Diver hides calibres its style cannot use',
    !names.includes('TMI VK63 meca-quartz') && !names.includes('Ronda 515.24H GMT quartz'));

  /* ---------------- mechanical hands are family-tagged too ---------------- */

  await click('.tab[data-tab="hands"]');
  check('the NH35 hand set is offered', (await cardState('h_baton')) === 'selectable');
  check('a GMT hand set is blocked, not merely "check fit"',
    (await cardState('h_gmt_arrow')) === 'blocked', await cardState('h_gmt_arrow'));
  check('the block names the hand family',
    /bored for/.test(await evaluate(`document.querySelector('#cards .card[data-id="h_gmt_arrow"] .preason').textContent`)));
  check('an ST19 hand set is blocked', (await cardState('h_st19')) === 'blocked');
  check('the Miyota hand set is blocked', (await cardState('h_miyota')) === 'blocked');

  /* ---------------- the VH31 build ---------------- */

  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="vh31"]');
  check('the VH31 can be fitted to the style',
    await evaluate(`!!document.querySelector('#cards .card[data-id="vh31"].sel')`));

  let rows = await layers();
  check('moving to quartz clears the mechanical case, dial and hands',
    ['Case', 'Dial', 'Hands'].every((name) => badgeOf(rows, name) === 'missing'),
    rows.map((row) => row.name + '=' + row.badge).join(' '));

  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36quartz"]');
  rows = await layers();
  check('the shared case mount takes the VH31', badgeOf(rows, 'Case') === 'fits');

  await click('.tab[data-tab="dial"]');
  check('the VH31 no-date dial is offered', (await cardState('d_qt_black')) === 'selectable');
  check('the Ronda dial is not offered to the VH31', (await cardState('d_qt_ivory')) === 'blocked');
  check('the Ronda GMT dial is not offered to the VH31', (await cardState('d_qt_gmt')) === 'blocked');
  await click('#cards .card[data-id="d_qt_black"]');

  await click('.tab[data-tab="hands"]');
  check('the VH31 hand set is offered', (await cardState('h_vh31_baton')) === 'selectable');
  check('Ronda hands are not offered to the VH31', (await cardState('h_ronda_baton')) === 'blocked');
  check('mechanical GMT hands are blocked for the VH31', (await cardState('h_gmt_arrow')) === 'blocked');
  check('mechanical chrono hands are blocked for the VH31', (await cardState('h_chrono_panda')) === 'blocked');
  await click('#cards .card[data-id="h_vh31_baton"]');

  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_flat30"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_18"]');

  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_plain"]');
  rows = await layers();
  check('every layer fits on the VH31 build',
    rows.every((row) => !/no fit|missing/.test(row.badge)), rows.map((row) => row.name + '=' + row.badge).join(' '));
  check('the fit check reports a clean bench',
    /Everything on the bench fits/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)));
  check('the VH31 build prices at $152.00', (await total()) === '$152.00', await total());
  check('the watch still renders', await evaluate(`!!document.querySelector('#canvas svg')`));

  /* ---------------- switching calibre shares only the mount ---------------- */

  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="r515"]');
  rows = await layers();
  check('the shared case mount survives a calibre change', badgeOf(rows, 'Case') === 'fits');
  check('the Ronda clears the VH31 dial and hands',
    badgeOf(rows, 'Dial') === 'missing' && badgeOf(rows, 'Hands') === 'missing');

  await click('.tab[data-tab="dial"]');
  check('the VH31 dial now reads won\'t fit for the Ronda', (await cardState('d_qt_black')) === 'blocked');
  check('the Ronda dial is offered', (await cardState('d_qt_ivory')) === 'selectable');
  await click('#cards .card[data-id="d_qt_ivory"]');

  await click('.tab[data-tab="hands"]');
  check('the VH31 hand set now reads won\'t fit for the Ronda', (await cardState('h_vh31_baton')) === 'blocked');
  await click('#cards .card[data-id="h_ronda_baton"]');

  rows = await layers();
  check('every layer fits on the Ronda build',
    rows.every((row) => !/no fit|missing/.test(row.badge)), rows.map((row) => row.name + '=' + row.badge).join(' '));
  check('the Ronda build prices at $162.00', (await total()) === '$162.00', await total());

  /* ---------------- the quartz GMT ---------------- */

  await pickStyle('gmt');
  await click('.tab[data-tab="movement"]');
  names = await movementNames();
  check('GMT offers the mechanical and quartz GMTs',
    names.includes('Seiko NH34A GMT') && names.includes('Ronda 515.24H GMT quartz'), names);

  await click('#cards .card[data-id="r515_24h"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36quartz"]');
  rows = await layers();
  check('the quartz GMT does not get the NH34 height note', badgeOf(rows, 'Case') === 'fits');

  await click('.tab[data-tab="dial"]');
  check('the Ronda GMT dial is offered', (await cardState('d_qt_gmt')) === 'selectable');
  await click('#cards .card[data-id="d_qt_gmt"]');

  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_ronda_gmt"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_flat30"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_18"]');

  rows = await layers();
  check('every layer fits on the quartz GMT build',
    rows.every((row) => !/no fit|missing/.test(row.badge)), rows.map((row) => row.name + '=' + row.badge).join(' '));
  check('the quartz GMT build prices at $188.00', (await total()) === '$188.00', await total());

  /* ---------------- the remaining style ---------------- */

  await pickStyle('chrono');
  await click('.tab[data-tab="movement"]');
  names = await movementNames();
  check('Chrono offers meca-quartz and mechanical',
    names.includes('TMI VK63 meca-quartz') && names.includes('Seagull ST1901'), names);

  /* ---------------- the designer is a modal ---------------- */

  await click('.tab[data-tab="dial"]');
  check('a fresh profile starts with no saved dials, and the Dial tab says 0 of 8',
    ((await library()) || []).length === 0 && (await dialCap()) === '0 of 8', await dialCap());

  await click('#cards .card[data-action="design"]');
  check('the designer opens as a dialog',
    (await evaluate(`document.querySelector('#designer').hidden`)) === false);
  check('the dialog takes focus itself', (await evaluate(focusWhere)) === 'dialog:div#dcard',
    await evaluate(focusWhere));
  check('the page behind the dialog is inert',
    await evaluate(`[...document.querySelectorAll('.topbar, .layout, .bom')].every((node) => node.inert)`));

  const forward = [];
  for (let step = 0; step < 30; step++) { await tab(false); forward.push(await evaluate(focusWhere)); }
  check('30 Tabs stay inside the designer', forward.every((at) => at.indexOf('dialog:') === 0),
    [...new Set(forward)].join(' '));
  check('Tab moves between the designer controls', new Set(forward).size >= 4, new Set(forward).size + ' controls');

  const backward = [];
  for (let step = 0; step < 12; step++) { await tab(true); backward.push(await evaluate(focusWhere)); }
  check('12 Shift+Tabs stay inside the designer', backward.every((at) => at.indexOf('dialog:') === 0),
    [...new Set(backward)].join(' '));

  /* ---------------- fonts installed on this PC ---------------- */

  const fontChoices = await evaluate(`window.desktop.listFonts()`);
  check('the app lists the fonts installed on this PC',
    Array.isArray(fontChoices) && fontChoices.length > 5, fontChoices && fontChoices.length);

  const pick = (fontChoices || []).find((f) => /^arial$/i.test(f.family)) || (fontChoices || [])[0] || { family: 'Arial' };
  /* The picker fills in when the main process answers, so wait for the option itself. */
  for (let attempt = 0; attempt < 60; attempt++) {
    const listed = await evaluate(`[...document.querySelectorAll('#dcontrols [data-field="font"] option')]
      .some((o) => o.value === ${JSON.stringify(pick.family)})`);
    if (listed) break;
    await sleep(250);
  }
  await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="font"]');
    sel.value = ${JSON.stringify(pick.family)};
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value; })()`);
  await sleep(150);
  check('an installed family can be chosen for the dial lettering',
    (await evaluate(`document.querySelector('#dcontrols [data-field="font"]').value`)) === pick.family, pick.family);
  check('choosing an installed font offers to embed it, and starts checked',
    await evaluate(`(() => { const box = document.querySelector('#dcontrols [data-field="fontEmbed"]');
      return !!box && box.checked; })()`));

  /* ---------------- number and text sizes ---------------- */

  const sizeFields = await evaluate(`(() => ({
    numerals: document.querySelector('#dcontrols [data-field="numerals"]').value,
    layout: document.querySelector('#dcontrols [data-field="layout"]').value,
    brand: document.querySelector('#dcontrols [data-field="brand"]').value,
    sub: document.querySelector('#dcontrols [data-field="sub"]').value
  }))()`);
  const sizeSliders = await evaluate(`(() => {
    const n = document.getElementById('dnumsize'), t = document.getElementById('dtextsize');
    return { both: !!n && !!t, min: n && n.min, max: n && n.max, step: n && n.step,
      n: n && n.value, t: t && t.value,
      nl: (document.getElementById('dnumsizeval') || {}).textContent,
      tl: (document.getElementById('dtextsizeval') || {}).textContent };
  })()`);
  check('the designer offers number size and text size sliders at 100%',
    sizeSliders.both && sizeSliders.min === '50' && sizeSliders.max === '200' &&
      sizeSliders.step === '5' && sizeSliders.n === '100' && sizeSliders.t === '100' &&
      sizeSliders.nl === '100%' && sizeSliders.tl === '100%',
    JSON.stringify(sizeSliders));
  await evaluate(`(() => {
    const set = (field, value) => { const s = document.querySelector('#dcontrols [data-field="' + field + '"]');
      s.value = value; s.dispatchEvent(new Event('input', { bubbles: true })); };
    set('numerals', 'arabic'); set('layout', 'full'); set('brand', 'AURORA'); set('sub', 'AUTOMATIC');
    return true;
  })()`);
  await sleep(220);
  const dialSizes = () => evaluate(`(() => {
    const svg = document.querySelector('#dpreview svg');
    const sizeOf = (text) => { const n = [...svg.querySelectorAll('text')].find((t) => t.textContent.trim() === text);
      return n ? Number(n.getAttribute('font-size')) : NaN; };
    return { twelve: sizeOf('12'), one: sizeOf('1'), brand: sizeOf('AURORA'), sub: sizeOf('AUTOMATIC'),
      nval: document.getElementById('dnumsizeval').textContent,
      tval: document.getElementById('dtextsizeval').textContent };
  })()`);
  const sizeBefore = await dialSizes();
  await evaluate(`(() => {
    const n = document.getElementById('dnumsize'), t = document.getElementById('dtextsize');
    n.value = '150'; n.dispatchEvent(new Event('input', { bubbles: true }));
    t.value = '125'; t.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const sizeAfter = await dialSizes();
  check('the number size slider resizes the hour numerals in the window',
    sizeBefore.twelve > 0 && Math.abs(sizeAfter.twelve - sizeBefore.twelve * 1.5) < 0.02 &&
      Math.abs(sizeAfter.one - sizeBefore.one * 1.5) < 0.02 && sizeAfter.nval === '150%',
    sizeBefore.twelve + ' -> ' + sizeAfter.twelve + ' / ' + sizeBefore.one + ' -> ' + sizeAfter.one);
  check('the text size slider resizes the text at 12 and 6 in the window',
    sizeBefore.brand > 0 && Math.abs(sizeAfter.brand - sizeBefore.brand * 1.25) < 0.02 &&
      Math.abs(sizeAfter.sub - sizeBefore.sub * 1.25) < 0.02 && sizeAfter.tval === '125%',
    sizeBefore.brand + ' -> ' + sizeAfter.brand + ' / ' + sizeBefore.sub + ' -> ' + sizeAfter.sub);
  const sizedSpec = await evaluate(`window.__spec()`);
  const numSizeLine = sizedSpec.split('\n').find((line) => line.indexOf('Number size') === 0) || '';
  const textSizeLine = sizedSpec.split('\n').find((line) => line.indexOf('Text size') === 0) || '';
  check('the designer spec states the chosen number and text sizes',
    numSizeLine.indexOf('150% ·') !== -1 && textSizeLine.indexOf('125% ·') !== -1,
    numSizeLine + ' | ' + textSizeLine);
  await evaluate(`(() => {
    const n = document.getElementById('dnumsize'), t = document.getElementById('dtextsize');
    n.value = '100'; n.dispatchEvent(new Event('input', { bubbles: true }));
    t.value = '100'; t.dispatchEvent(new Event('input', { bubbles: true }));
    const set = (field, value) => { const s = document.querySelector('#dcontrols [data-field="' + field + '"]');
      s.value = value; s.dispatchEvent(new Event('input', { bubbles: true })); };
    set('numerals', ${JSON.stringify(sizeFields.numerals)});
    set('layout', ${JSON.stringify(sizeFields.layout)});
    set('brand', ${JSON.stringify(sizeFields.brand)});
    set('sub', ${JSON.stringify(sizeFields.sub)});
    return true;
  })()`);
  await sleep(220);

  const fontSvg = await evaluate(`window.__dialSvgText()`);
  const wonky = pick.family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  check('the exported artwork carries the chosen face itself',
    /@font-face/.test(fontSvg) && new RegExp('font-family:"' + wonky + '"').test(fontSvg),
    (fontSvg.match(/@font-face[^}]*}/) || [''])[0].slice(0, 90));

  /* What travels inside the file is only the glyphs this dial sets, so the maker gets
   * the same lettering in a fraction of the size. */
  const shippedFace = await evaluate(`(async () => {
    const file = ${JSON.stringify(pick.file || '')};
    const svg = await window.__dialSvgText();
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const art = doc.getElementById('artwork');
    const chars = [...new Set([...art.querySelectorAll('text')].map((n) => n.textContent).join(''))].join('');
    const small = await window.desktop.readFont(file, chars);
    const whole = await window.desktop.readFont(file, '');
    return { chars, small: small.data.length, whole: whole.data.length, subset: small.subset === true };
  })()`);
  check('only the glyphs the dial uses are carried',
    shippedFace.subset === true && shippedFace.small * 4 < shippedFace.whole,
    shippedFace.chars.length + ' characters, ' + shippedFace.small + ' of ' + shippedFace.whole + ' base64 bytes');
  check('the exported artwork is a fraction of the whole-font size',
    fontSvg.length < 200000, fontSvg.length + ' bytes');

  const lettering = await evaluate(`(async () => {
    const file = ${JSON.stringify(pick.file || '')};
    const svg = await window.__dialSvgText();
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const art = doc.getElementById('artwork');
    const chars = [...new Set([...art.querySelectorAll('text')].map((n) => n.textContent).join(''))].join('');
    /* The page's CSP keeps a data: URL out of font-src, so the face is built from the
     * bytes themselves — the same glyphs the maker's browser will read out of the SVG. */
    const load = async (name, b64) => {
      const raw = atob(b64);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      const face = new FontFace(name, bytes.buffer);
      await face.load();
      document.fonts.add(face);
    };
    const small = await window.desktop.readFont(file, chars);
    const whole = await window.desktop.readFont(file, '');
    await load('ws-whole', whole.data);
    await load('ws-subset', small.data);
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 160;
    const ctx = canvas.getContext('2d');
    const draw = (family, ch) => {
      ctx.clearRect(0, 0, 160, 160);
      ctx.font = '110px "' + family + '"';
      ctx.fillStyle = '#000';
      ctx.textBaseline = 'middle';
      ctx.fillText(ch, 12, 84);
      return canvas.toDataURL();
    };
    const differ = [...chars].filter((ch) => draw('ws-whole', ch) !== draw('ws-subset', ch));
    return { count: [...chars].length, differ };
  })()`);
  check('every letter on the dial draws as it did in the whole font',
    lettering.count > 4 && lettering.differ.length === 0,
    lettering.count + ' characters, differing: ' + (lettering.differ.join('') || 'none'));

  /* ---------------- marker layouts ---------------- */

  const layoutOptions = await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="layout"]');
    return sel ? [...sel.options].map((o) => o.value).join(',') : 'no picker'; })()`);
  check('the designer lists the marker layouts',
    layoutOptions === 'full,quarter,explorer,even,six12,twelve,california,none', layoutOptions);
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="numerals"]');
    s.value = 'arabic';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    const l = document.querySelector('#dcontrols [data-field="layout"]');
    l.value = 'explorer';
    l.dispatchEvent(new Event('input', { bubbles: true }));
    return s.value + '/' + l.value; })()`);
  await sleep(250);
  const dialWords = () => evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
    return [...svg.querySelectorAll('text')].map((t) => t.textContent.trim()).join(' '); })()`);
  const explorerWords = await dialWords();
  check('the 3-6-9 positions sit under the registers, so no number is drawn there',
    !/(^| )3( |$)/.test(explorerWords) && !/(^| )6( |$)/.test(explorerWords) &&
      !/(^| )9( |$)/.test(explorerWords) && !/(^| )12( |$)/.test(explorerWords), explorerWords);
  await evaluate(`(() => { const l = document.querySelector('#dcontrols [data-field="layout"]');
    l.value = 'quarter';
    l.dispatchEvent(new Event('input', { bubbles: true }));
    return l.value; })()`);
  await sleep(220);
  check('the quarters layout brings the 12 back', /(^| )12( |$)/.test(await dialWords()), await dialWords());

  await evaluate(`(() => { const l = document.querySelector('#dcontrols [data-field="layout"]');
    l.value = 'none';
    l.dispatchEvent(new Event('input', { bubbles: true }));
    return l.value; })()`);
  await sleep(220);
  const noneWords = await dialWords();
  const noneLines = await evaluate(`document.querySelectorAll('#dpreview svg line').length`);
  check('Number layout None clears all hour numerals and keeps the minute track',
    !/(^| )(12|11|10|[1-46-9])( |$)/.test(noneWords) && noneLines >= 60,
    noneWords + ' · ' + noneLines + ' lines');
  await evaluate(`(() => { const l = document.querySelector('#dcontrols [data-field="layout"]');
    l.value = 'quarter';
    l.dispatchEvent(new Event('input', { bubbles: true }));
    return l.value; })()`);
  await sleep(180);

  /* ---------------- engraved fields and a full-dial print ---------------- */

  const fieldOptions = await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="pattern"]');
    return sel ? [...sel.options].map((o) => o.value).join(',') : 'no picker'; })()`);
  check('the designer lists the engine-turned fields',
    fieldOptions === 'none,soleil,vagues,clous,barleycorn,panier', fieldOptions);

  await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="pattern"]');
    sel.value = 'clous';
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value; })()`);
  await sleep(220);
  const fieldPreview = () => evaluate(`document.querySelector('#dpreview svg').outerHTML`);
  check('choosing a field cuts it into the dial preview',
    /dialPatternClip/.test(await fieldPreview()) && /<path d="/.test(await fieldPreview()));
  check('a field offers its spacing and how deep it is cut',
    await evaluate(`!!document.querySelector('#dpatspace') && !!document.querySelector('#dpatdepth')`));

  const cutDepth = () => evaluate(`(document.querySelector('#dpreview svg').outerHTML
    .match(/stroke-opacity="[0-9.]+"/g) || []).join(' ')`);
  const shallow = await cutDepth();
  await evaluate(`(() => { const r = document.querySelector('#dpatdepth');
    r.value = '80';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    return r.value; })()`);
  await sleep(200);
  check('the contrast slider changes how deep the field reads', (await cutDepth()) !== shallow,
    shallow.slice(0, 40) + ' -> ' + (await cutDepth()).slice(0, 40));

  /* A full-dial print: the file input is filled the way the picker would fill it. */
  const faceArt = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#c94"/></svg>';
  await evaluate(`(() => { const input = document.getElementById('dfaceinput');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(faceArt)}], 'face.svg', { type: 'image/svg+xml' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true; })()`);
  for (let attempt = 0; attempt < 40; attempt++) {
    if (/<image [^>]*xMidYMid slice/.test(await fieldPreview())) break;
    await sleep(150);
  }
  const printedPreview = await fieldPreview();
  check('an uploaded image is printed across the whole dial',
    /<image [^>]*xMidYMid slice/.test(printedPreview) && /dialFaceClip/.test(printedPreview));
  check('the printed image takes over from the field', !/dialPatternClip/.test(printedPreview));
  check('the image is named beside the upload control',
    (await evaluate(`(document.querySelector('#dcontrols .dface .dlogoname') || {}).textContent || ''`)) === 'face.svg');

  /* A transparent PNG must stay a PNG: a JPEG would turn its clear pixels black. */
  const alphaPng = await evaluate(`(() => { const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(201, 68, 68, 0.5)'; g.fillRect(0, 0, 16, 16);
    return c.toDataURL('image/png'); })()`);
  await evaluate(`(() => { const bin = atob(${JSON.stringify(alphaPng)}.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const input = document.getElementById('dfaceinput');
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'clear.png', { type: 'image/png' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true; })()`);
  let clearHref = '';
  for (let attempt = 0; attempt < 40; attempt++) {
    clearHref = await evaluate(`(() => { const im = document.querySelector('#dpreview svg image');
      return im ? (im.getAttribute('href') || '') : ''; })()`);
    if (/^data:image\/png/.test(clearHref)) break;
    await sleep(120);
  }
  check('a transparent PNG stays a PNG so the dial colour shows through it',
    /^data:image\/png/.test(clearHref), clearHref.slice(0, 30));

  /* Framing: zoom first, which is what gives the shift its room. */
  const printFrame = () => evaluate(`(() => { const im = document.querySelector('#dpreview svg image');
    return im ? im.getAttribute('x') + ' ' + im.getAttribute('y') + ' ' + im.getAttribute('width') : ''; })()`);
  const restFrame = await printFrame();
  check('the shift sliders wait until the zoom gives them room',
    await evaluate(`document.getElementById('dfacex').disabled &&
      document.getElementById('dfacey').disabled &&
      document.getElementById('dfacezoomval').textContent === '100%'`));

  /* Zooming out below 100% shrinks the print inside the dial. */
  const sides = (s) => s.split(' ').map(Number);
  await evaluate(`(() => { const r = document.getElementById('dfacezoom');
    r.value = '50';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    return r.value; })()`);
  await sleep(250);
  const shrunkFrame = await printFrame();
  check('the zoom slider can shrink the printed image below full size',
    sides(shrunkFrame)[2] > 0 && Math.abs(sides(shrunkFrame)[2] * 2 - sides(restFrame)[2]) < 0.01 &&
      (await evaluate(`document.getElementById('dfacezoomval').textContent`)) === '50%',
    restFrame + ' -> ' + shrunkFrame);
  check('a shrunk print sits centred with the shift sliders locked',
    await evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
      const im = svg.querySelector('image');
      const rr = parseFloat(svg.querySelector('clipPath circle').getAttribute('r'));
      const x = parseFloat(im.getAttribute('x')), y = parseFloat(im.getAttribute('y'));
      const w = parseFloat(im.getAttribute('width'));
      return Math.abs(x + w / 2) < 0.01 && Math.abs(y + w / 2) < 0.01 && w < rr * 2 - 0.01 &&
        document.getElementById('dfacex').disabled && document.getElementById('dfacey').disabled; })()`));

  await evaluate(`(() => { const r = document.getElementById('dfacezoom');
    r.value = '180';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    return r.value; })()`);
  await sleep(250);
  const zoomedFrame = await printFrame();
  check('the zoom slider scales the printed image up', zoomedFrame !== restFrame,
    restFrame + ' -> ' + zoomedFrame);
  check('the zoom reads back and opens the shift sliders',
    (await evaluate(`document.getElementById('dfacezoomval').textContent`)) === '180%' &&
      !(await evaluate(`document.getElementById('dfacex').disabled`)));
  await evaluate(`(() => { const r = document.getElementById('dfacex');
    r.value = r.max;
    r.dispatchEvent(new Event('input', { bubbles: true }));
    return r.value; })()`);
  await sleep(250);
  check('the shift slider moves the printed image across the dial',
    (await printFrame()) !== zoomedFrame &&
      (await evaluate(`document.getElementById('dfacexval').textContent`)) === '+80%');
  check('the print still covers the whole dial at the end of the shift',
    await evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
      const im = svg.querySelector('image');
      const rr = parseFloat(svg.querySelector('clipPath circle').getAttribute('r'));
      const x = parseFloat(im.getAttribute('x')), y = parseFloat(im.getAttribute('y'));
      const w = parseFloat(im.getAttribute('width')), h = parseFloat(im.getAttribute('height'));
      return x <= -rr + 0.01 && y <= -rr + 0.01 && x + w >= rr - 0.01 && y + h >= rr - 0.01; })()`));
  await click('#dfacereset');
  await sleep(200);
  check('reset returns the print to the centre at full size', (await printFrame()) === restFrame,
    restFrame + ' -> ' + (await printFrame()));
  check('the shift sliders close again at full size',
    await evaluate(`document.getElementById('dfacex').disabled`));
  await click('#dfaceremove');
  check('removing the image leaves the dial on its field again',
    /dialPatternClip/.test(await fieldPreview()) &&
      !(await evaluate(`!!document.querySelector('#dcontrols .dface .dlogoname')`)));

  /* ---------------- save as new ---------------- */

  await click('#dcontrols [data-field="name"]');
  await evaluate(`document.querySelector('#dcontrols [data-field="name"]').select()`);
  await cdp.send('Input.insertText', { text: 'Bench Dial' });
  check('the name field takes the typed name',
    (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === 'Bench Dial');

  /* A click beside the dialog must not end the design: the backdrop used to close it and
   * throw the typed draft away. */
  const cardBox = await evaluate(`(() => { const box = document.getElementById('dcard').getBoundingClientRect();
    return { x: box.x, y: box.y }; })()`);
  const awayX = Math.max(3, cardBox.x / 2);
  const awayY = Math.max(3, cardBox.y / 2);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: awayX, y: awayY, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: awayX, y: awayY, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(160);
  check('a click beside the dialog keeps it open with the draft',
    await evaluate(`!document.getElementById('designer').hidden &&
      document.querySelector('#dcontrols [data-field="name"]').value === 'Bench Dial'`));

  await click('#dsaveas');
  check('Save as new closes the dialog', (await evaluate(`document.querySelector('#designer').hidden`)) === true);

  let shelf = await library();
  check('the library gains the saved dial', !!shelf && shelf.length === 1, shelf && shelf.length);
  check('the library row carries the design name', !!shelf && shelf[0].name === 'Bench Dial', shelf && shelf[0].name);
  check('the saved dial is fitted on the bench', (await dialLayer()).indexOf('Bench Dial') === 0, await dialLayer());
  check('focus lands on the fitted dial card',
    await evaluate(`(() => { const active = document.activeElement;
      return !!active && active.classList.contains('card') && active.classList.contains('sel'); })()`));

  let said = '';
  for (let attempt = 0; attempt < 20 && !/Saved as a new dial/.test(said); attempt++) {
    await sleep(100);
    said = await evaluate(`document.querySelector('#toast').textContent`);
  }
  check('the toast says it was saved as a new dial', /Saved as a new dial/.test(said), said);

  /* ---------------- delete takes two clicks ---------------- */

  await click('.librow button');
  shelf = await library();
  check('the first Delete click only arms the button',
    !!shelf && shelf.length === 1 && shelf[0].btn === 'Sure?', shelf && shelf[0].btn);
  check('arming keeps focus on the armed button',
    await evaluate(`document.activeElement === document.querySelector('.librow button')`));

  await click('.librow .libname');
  shelf = await library();
  check('clicking elsewhere disarms without deleting',
    !!shelf && shelf.length === 1 && shelf[0].btn === 'Delete', shelf && shelf[0].btn);

  await click('.librow button');
  await click('.librow button');
  shelf = await library();
  check('the second Delete click removes the design',
    (shelf || []).length === 0 && (await dialCap()) === '0 of 8',
    (shelf || []).length + ' rows · ' + (await dialCap()));
  check('the deleted dial leaves the dial tray',
    !(await evaluate(`[...document.querySelectorAll('#cards .card')]
      .some((card) => card.querySelector('.pname').textContent.trim() === 'Bench Dial')`)));
  check('the bench is left without a dial', (await dialLayer()).indexOf('not chosen') === 0, await dialLayer());

  said = '';
  for (let attempt = 0; attempt < 20 && !/has no dial now/.test(said); attempt++) {
    await sleep(100);
    said = await evaluate(`document.querySelector('#toast').textContent`);
  }
  check('the toast says the bench lost its dial', /has no dial now/.test(said), said);
  check('focus returns to the dial card after the delete',
    await evaluate(`document.activeElement === document.querySelector('#cards .card[data-action="design"]')`));

  /* ---------------- the swatch picker ---------------- */

  await click('#cards .card[data-action="design"]');
  const refCount = await evaluate(`document.querySelectorAll('.dswatchref').length`);
  check('the designer offers the standard swatch list', refCount === 30, refCount + ' swatches');
  check('the picker starts on the nearest match',
    /nearest match/.test(await evaluate(`document.getElementById('drefval').textContent`)),
    await evaluate(`document.getElementById('drefval').textContent`));

  await click('.dswatchref[data-ref="#d8b46a"]');
  check('picking a swatch sets the base colour to it',
    (await evaluate(`document.querySelector('#dcontrols .dcolor').value`)) === '#d8b46a',
    await evaluate(`document.querySelector('#dcontrols .dcolor').value`));
  check('the label names the chosen reference',
    /Pantone 465 C/.test(await evaluate(`document.getElementById('drefval').textContent`)),
    await evaluate(`document.getElementById('drefval').textContent`));
  const chosenSpec = await evaluate(`window.__spec()`);
  check('the spec prints the chosen swatch instead of a nearest guess',
    /Base colour.*#D8B46A · Pantone 465 C · RAL 1002 Sand yellow · chosen swatch/.test(chosenSpec) &&
      /Chosen swatch: the maker matches this standard reference/.test(chosenSpec),
    (chosenSpec.match(/COLOUR REFERENCES[\s\S]{0,220}/) || [''])[0].replace(/\s+/g, ' '));

  await click('.dswatch[data-color="#132a45"]');
  const plainSpec = await evaluate(`window.__spec()`);
  check('a plain swatch drops the choice and the nearest match answers',
    !/chosen swatch/.test(plainSpec) && /Nearest match from the screen colour/.test(plainSpec));

  /* ---------------- print ink swatches ---------------- */

  const inkStart = await evaluate(`(() => {
    const sw = document.querySelectorAll('.dinkswatch');
    const match = document.getElementById('dinkmatch');
    const picker = document.getElementById('dinkcolor');
    return { count: sw.length, label: document.getElementById('dinkval').textContent,
      checked: match ? match.checked : false, disabled: picker ? picker.disabled : null,
      metal: document.querySelector('#dcontrols [data-field="metal"]').value,
      indices: document.querySelector('#dcontrols [data-field="indices"]').value };
  })()`);
  check('the designer offers print ink swatches that start matched to the index colour',
    inkStart.count >= 8 && inkStart.label === 'Match the index colour' &&
      inkStart.checked === true && inkStart.disabled === true && inkStart.indices === 'applied',
    JSON.stringify(inkStart));
  await click('.dinkswatch[data-ink="#d97b29"]');
  const inkSvg = await evaluate(`document.querySelector('.designsvg').innerHTML`);
  const inkState = await evaluate(`({ label: document.getElementById('dinkval').textContent,
    match: document.getElementById('dinkmatch').checked, picker: document.getElementById('dinkcolor').disabled,
    on: document.querySelectorAll('.dinkswatch.on').length })`);
  check('picking a print ink swatch colours the text and track, not the applied markers',
    inkState.label === '#D97B29' && inkState.match === false && inkState.picker === false && inkState.on === 1 &&
      inkSvg.indexOf('fill="#d97b29"') >= 0 && inkSvg.indexOf('stroke="#d97b29"') >= 0 &&
      inkSvg.indexOf('fill="' + inkStart.metal.toLowerCase() + '"') >= 0,
    JSON.stringify(inkState));
  const inkSpecUi = await evaluate(`window.__spec()`);
  check('the spec names the chosen print ink',
    /Print ink \.+ #D97B29 — text, numerals, tracks, printed markers and register scales/.test(inkSpecUi),
    (inkSpecUi.match(/Print ink .*/) || [''])[0]);
  await evaluate(`(() => { const i = document.getElementById('dinkcolor');
    i.value = '#4f8a5b'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(150);
  check('the print ink can also be a custom colour',
    (await evaluate(`document.getElementById('dinkval').textContent`)) === '#4F8A5B',
    await evaluate(`document.getElementById('dinkval').textContent`));
  await click('#dinkmatch');
  await sleep(150);
  const inkBack = await evaluate(`({ label: document.getElementById('dinkval').textContent,
    match: document.getElementById('dinkmatch').checked, disabled: document.getElementById('dinkcolor').disabled,
    on: document.querySelectorAll('.dinkswatch.on').length,
    custom: document.querySelector('.designsvg').innerHTML.indexOf('#4f8a5b') >= 0 })`);
  check('matching the index colour again drops the print ink swatch',
    inkBack.label === 'Match the index colour' && inkBack.match === true && inkBack.disabled === true &&
      inkBack.on === 0 && inkBack.custom === false, JSON.stringify(inkBack));
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="metal"]');
    s.value = '#d8b46a'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(120);
  check('the matched print ink picker follows a change of index colour',
    (await evaluate(`document.getElementById('dinkcolor').value`)) === '#d8b46a',
    await evaluate(`document.getElementById('dinkcolor').value`));
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="metal"]');
    s.value = ${JSON.stringify(inkStart.metal)}; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(120);

  /* Readability warnings sit beside the controls and follow every colour change. */
  const readBox = () => evaluate(`(() => { const b = document.getElementById('dreadability');
    return { hidden: b.hidden, text: b.textContent, items: b.querySelectorAll('li').length,
      live: b.getAttribute('aria-live') }; })()`);
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="metal"]');
    s.value = '#dfe6ee'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(140);
  const readClean = await readBox();
  check('a readable design keeps the readability warning box hidden',
    readClean.hidden && readClean.text === '' && readClean.live === 'polite', JSON.stringify(readClean));
  await click('.dswatch[data-color="#efe7d8"]');
  await sleep(160);
  const readLow = await readBox();
  check('a light base flags low print ink, the minute track, applied markers and register scales',
    !readLow.hidden && readLow.items === 3 &&
      readLow.text.indexOf('Print ink (matched to the index colour) #DFE6EE is only') >= 0 &&
      readLow.text.indexOf('against the base #EFE7D8 (below 3:1).') >= 0 &&
      readLow.text.indexOf('It will look faint on the minute track.') >= 0 &&
      readLow.text.indexOf('Text switches to #20242A so it stays readable.') >= 0 &&
      readLow.text.indexOf('Applied markers #DFE6EE are only') >= 0 &&
      readLow.text.indexOf('Register scales #DFE6EE are only') >= 0 &&
      readLow.text.indexOf('against the register colour #DDD5C6 (below 3:1).') >= 0,
    JSON.stringify(readLow));
  await click('.dinkswatch[data-ink="#1d2126"]');
  await sleep(160);
  const readMarker = await readBox();
  check('a readable print ink drops the ink warning but keeps the applied marker warning',
    !readMarker.hidden && readMarker.items === 1 &&
      readMarker.text.indexOf('Applied markers #DFE6EE are only') >= 0 &&
      readMarker.text.indexOf('Print ink') < 0 && readMarker.text.indexOf('minute track') < 0,
    JSON.stringify(readMarker));
  await click('.dswatch[data-color="#132a45"]');
  await click('#dinkmatch');
  await sleep(180);
  const readBack = await readBox();
  check('restoring readable colours hides the readability warnings again',
    readBack.hidden && readBack.text === '', JSON.stringify(readBack));
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="metal"]');
    s.value = ${JSON.stringify(inkStart.metal)}; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(120);

  /* Layout warnings sit beside the readability box and follow the draft's lettering. */
  const layoutBox = () => evaluate(`(() => { const b = document.getElementById('dlayout');
    return { hidden: b.hidden, text: b.textContent, items: b.querySelectorAll('li').length,
      live: b.getAttribute('aria-live') }; })()`);
  const brandBefore = await evaluate(`document.querySelector('#dcontrols [data-field="brand"]').value`);
  const subBefore = await evaluate(`document.querySelector('#dcontrols [data-field="sub"]').value`);
  const setLetters = async (brand, sub) => {
    await evaluate(`(() => { const b = document.querySelector('#dcontrols [data-field="brand"]');
      const s = document.querySelector('#dcontrols [data-field="sub"]');
      b.value = ${JSON.stringify(brand)}; b.dispatchEvent(new Event('input', { bubbles: true }));
      s.value = ${JSON.stringify(sub)}; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(140);
  };
  await setLetters('', '');
  const layoutClean = await layoutBox();
  check('a clean layout keeps the layout warning box hidden',
    layoutClean.hidden && layoutClean.text === '' && layoutClean.live === 'polite', JSON.stringify(layoutClean));
  await setLetters('MWMWMWMWMWMWMW', '');
  const layoutLong = await layoutBox();
  check('long brand text shows the layout warning box and names the marker it runs into',
    !layoutLong.hidden && layoutLong.items === 1 &&
      layoutLong.text.indexOf('Brand text "MWMWMWMWMWMWMW" is about') >= 0 &&
      layoutLong.text.indexOf("runs into the 2 o'clock marker and the 10 o'clock marker.") >= 0,
    JSON.stringify(layoutLong));
  await setLetters('', '');
  const layoutBack = await layoutBox();
  check('clearing the lettering hides the layout warning again',
    layoutBack.hidden && layoutBack.text === '', JSON.stringify(layoutBack));
  await setLetters(brandBefore, subBefore);

  /* The on-the-watch preview swaps the flat dial for a case ring and sample hands. */
  const watchView = () => evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
    return { pressed: document.getElementById('dwatchview').getAttribute('aria-pressed'),
      caseRing: svg.querySelectorAll('[data-watch="case"]').length,
      dial: svg.querySelectorAll('[data-watch="dial"]').length,
      hour: svg.querySelectorAll('[data-watch-hand="hour"]').length,
      minute: svg.querySelectorAll('[data-watch-hand="minute"]').length,
      running: svg.querySelectorAll('[data-watch-hand="second"], [data-watch-hand="chrono"]').length,
      guide: svg.innerHTML.indexOf('stroke-dasharray="0.6 0.5"') >= 0,
      meta: document.getElementById('dmeta').textContent }; })()`);
  const watchOff = await watchView();
  check('the flat preview starts with the watch toggle off',
    watchOff.pressed === 'false' && watchOff.caseRing === 0 && watchOff.hour === 0 && watchOff.guide,
    JSON.stringify(watchOff));
  await click('#dwatchview');
  await sleep(160);
  const watchOn = await watchView();
  check('the watch toggle shows a case ring, the true dial and sample hands',
    watchOn.pressed === 'true' && watchOn.caseRing === 1 && watchOn.dial === 1 &&
      watchOn.hour === 1 && watchOn.minute === 1 && watchOn.running === 1 && !watchOn.guide &&
      /sample hands at 10:10:30/.test(watchOn.meta),
    JSON.stringify(watchOn));
  await click('#dwatchview');
  await sleep(160);
  const watchBack = await watchView();
  check('toggling the watch view off brings the flat dial back',
    watchBack.pressed === 'false' && watchBack.caseRing === 0 && watchBack.hour === 0 &&
      watchBack.guide && !/sample hands/.test(watchBack.meta),
    JSON.stringify(watchBack));

  /* The maker preset is a choice of job, and it changes the spec the designer writes. */
  const presetBefore = await evaluate(`document.querySelector('[data-field="maker"]').value`);
  await evaluate(`(() => { const s = document.querySelector('[data-field="maker"]');
    s.value = 'print'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(250);
  const printSpec = await evaluate(`window.__spec()`);
  check('the maker preset changes the spec it writes',
    presetBefore === 'made' && /MAKER PRESET/.test(printSpec) &&
      /Print on a supplied blank/.test(printSpec) &&
      /applied indices need the made-to-order preset/.test(printSpec),
    presetBefore);
  check('the designer says it too, beside the picker',
    /applied indices need the made-to-order preset/.test(
      await evaluate(`document.getElementById('dcontrols').textContent`)));
  await evaluate(`(() => { const s = document.querySelector('[data-field="maker"]');
    s.value = 'made'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(250);
  check('going back to made to order drops the warning',
    !/applied indices need the made-to-order preset/.test(await evaluate(`window.__spec()`)));
  await click('#dclose');

  /* ---------------- undo and redo ---------------- */

  await click('#cards .card[data-action="design"]');
  const histButtons = () => evaluate(`({ undo: document.getElementById('dundo').disabled,
    redo: document.getElementById('dredo').disabled })`);
  const freshHist = await histButtons();
  check('the designer opens with Undo and Redo disabled',
    freshHist.undo === true && freshHist.redo === true, JSON.stringify(freshHist));

  const colorBeforeUndo = await evaluate(`document.querySelector('#dcontrols .dcolor').value`);
  await click('.dswatch[data-color="#c88f74"]');
  check('a change enables Undo', (await evaluate(`document.getElementById('dundo').disabled`)) === false);
  await click('#dundo');
  check('Undo returns the base colour that was there before',
    (await evaluate(`document.querySelector('#dcontrols .dcolor').value`)) === colorBeforeUndo &&
      (await evaluate(`document.getElementById('dundo').disabled`)) === true,
    colorBeforeUndo + ' -> ' + await evaluate(`document.querySelector('#dcontrols .dcolor').value`));
  check('Undo leaves Redo ready', (await evaluate(`document.getElementById('dredo').disabled`)) === false);
  await click('#dredo');
  check('Redo puts the swatch back',
    (await evaluate(`document.querySelector('#dcontrols .dcolor').value`)) === '#c88f74',
    await evaluate(`document.querySelector('#dcontrols .dcolor').value`));

  const nameBeforeType = await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`);
  await typeName('Undo Test');
  check('the typed name lands before Undo',
    (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === 'Undo Test');
  await press('z', 'KeyZ', 90, { modifiers: 2, text: 'z' });
  check('Ctrl+Z undoes the typed name and says so',
    (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === nameBeforeType &&
      (await evaluate(`document.getElementById('toast').textContent`)) === 'Undone.',
    await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`));
  await press('y', 'KeyY', 89, { modifiers: 2, text: 'y' });
  check('Ctrl+Y redoes the typed name',
    (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === 'Undo Test',
    await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`));

  const seedChoices = await evaluate(`(() => { const s = document.getElementById('dseed');
    return s ? [...s.options].map((o) => o.value) : []; })()`);
  const seedPick = seedChoices.find((v) => v && v !== '__saved') || null;
  check('a starting dial is offered for the Undo check', !!seedPick, seedChoices.join(','));
  const nameBeforeSeed = await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`);
  await evaluate(`(() => { const s = document.getElementById('dseed');
    s.value = ${JSON.stringify(seedPick)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(220);
  const seededName = await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`);
  check('picking a starting dial changes the draft', seededName !== nameBeforeSeed, seededName);
  await click('#dundo');
  check('Undo reverses a Start from pick',
    (await evaluate(`document.getElementById('dseed').value`)) === '' &&
      (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === nameBeforeSeed,
    await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`));
  await click('#dredo');
  check('Redo restores the picked starting dial',
    (await evaluate(`document.getElementById('dseed').value`)) === seedPick &&
      (await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`)) === seededName,
    await evaluate(`document.querySelector('#dcontrols [data-field="name"]').value`));

  const undoLogoArt = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9" fill="#c94"/></svg>';
  await evaluate(`(() => { const input = document.getElementById('dlogoinput');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(undoLogoArt)}], 'undo-mark.svg', { type: 'image/svg+xml' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true; })()`);
  let undoLogoName = '';
  for (let attempt = 0; attempt < 40; attempt++) {
    undoLogoName = await evaluate(`(() => { const n = document.querySelector('#dcontrols .dlogo .dlogoname');
      return n ? n.textContent : ''; })()`);
    if (undoLogoName === 'undo-mark.svg') break;
    await sleep(120);
  }
  check('the logo upload lands on the dial', undoLogoName === 'undo-mark.svg', undoLogoName);
  await click('#dlogoremove');
  check('the Remove button clears the logo',
    await evaluate(`!document.querySelector('#dcontrols .dlogo .dlogoname')`));
  await click('#dundo');
  check('Undo brings a removed logo back',
    (await evaluate(`(() => { const n = document.querySelector('#dcontrols .dlogo .dlogoname');
      return n ? n.textContent : ''; })()`)) === 'undo-mark.svg');

  const colorNowUndo = await evaluate(`document.querySelector('#dcontrols .dcolor').value`);
  const differentColor = ['#132a45', '#16342a', '#7a1f1c', '#c88f74']
    .find((c) => c.toLowerCase() !== colorNowUndo.toLowerCase());
  await click(`.dswatch[data-color="${differentColor}"]`);
  check('a new change after Undo clears Redo',
    (await evaluate(`document.getElementById('dredo').disabled`)) === true);

  await click('#dclose');
  await click('#cards .card[data-action="design"]');
  const reopenedHist = await histButtons();
  check('reopening the designer starts a fresh history',
    reopenedHist.undo === true && reopenedHist.redo === true, JSON.stringify(reopenedHist));
  await click('#dclose');

  /* ---------------- use this dial ---------------- */

  await click('#cards .card[data-action="design"]');
  await typeName('Refit Dial');

  await click('#dapply');
  shelf = await library();
  check('Use this dial saves and fits the design',
    !!shelf && shelf.length === 1 && (await dialLayer()).indexOf('Refit Dial') === 0, await dialLayer());
  check('the sheet names the maker preset',
    /<th>Maker preset<\/th><td>Made to order/.test(await evaluate(`window.__buildSheet()`)),
    (await evaluate(`window.__buildSheet()`)).match(/<th>Maker preset<\/th><td>[^<]*/) || 'no row');

  /* With a design already fitted the same button edits that entry, so a tweak does not
   * pile up a row per save. */
  await click('#cards .card[data-action="design"]');
  await typeName('Refit Dial II');
  await click('#dapply');
  shelf = await library();
  check('Use this dial edits the fitted design in place, not a second row',
    !!shelf && shelf.length === 1 && shelf[0].name === 'Refit Dial II',
    shelf && shelf.map((row) => row.name).join(', '));

  /* ---------------- the library works from the keyboard ---------------- */

  await evaluate(`document.querySelector('.librow button').focus()`);
  await enter();
  shelf = await library();
  check('Enter on the Delete button arms it', !!shelf && shelf[0].btn === 'Sure?', shelf && shelf[0].btn);

  await enter();
  check('Enter on the armed button deletes the dial',
    ((await library()) || []).length === 0 && (await dialCap()) === '0 of 8', await dialCap());

  /* ---------------- Escape puts the keyboard back ---------------- */

  await click('#cards .card[data-action="design"]');
  await press('Escape', 'Escape', 27);
  check('Escape closes the designer', (await evaluate(`document.querySelector('#designer').hidden`)) === true);
  check('Escape hands focus back to the design card',
    await evaluate(`document.activeElement === document.querySelector('#cards .card[data-action="design"]')`),
    await evaluate(focusWhere));
  check('the page works again after Escape',
    await evaluate(`[...document.querySelectorAll('.topbar, .layout, .bom')].every((node) => !node.inert)`));

  /* ---------------- save as new keeps the dial it was forked from ---------------- */

  await click('#cards .card[data-action="design"]');
  await typeName('Keep Dial');
  await click('#dapply');

  await click('#cards .card[data-action="design"]');
  await typeName('Copy Dial');
  await click('#dsaveas');
  shelf = await library();
  check('Save as new on a fitted design adds a second row and keeps the first',
    !!shelf && shelf.length === 2 && shelf[0].name === 'Keep Dial' && shelf[1].name === 'Copy Dial',
    shelf && shelf.map((row) => row.name).join(', '));

  /* A style change replaces the parts, but it must not throw the reader off the dial tray:
   * the saved dials would look lost even though they are still there. */
  await pickStyle('diver');
  check('a style change keeps the dial tray open with the saved dials in it',
    (await evaluate(`!!document.querySelector('.tab[data-tab="dial"].on')`)) &&
      ((await library()) || []).length === 2,
    await evaluate(`(document.querySelector('.tab.on') || {}).textContent`) + ' · ' +
      JSON.stringify((await library()) || []));

  /* ---------------- the designer waits for a watch design ---------------- */

  const layered = (key) => evaluate(`document.querySelector('.layer[data-goto="${key}"] .lpart').textContent.trim()`);

  /* A case the new movement cannot mount is cleared, which is how a build loses a part
   * the designer is supposed to wait for. */
  await pickStyle('chrono');
  await click('.layer[data-goto="movement"]');
  await click('#cards .card[data-cat="movement"][data-id="st1901"]');
  check('a movement the case cannot mount leaves the case off the bench',
    (await layered('case')).indexOf('not chosen') === 0, await layered('case'));

  /* Two registers (the ST1901) and three at 6-9-12 (the 7750) are both on the chronograph
   * bench: a movement with its 30-minute at 12 needs a dial cut the same way. */
  await pickStyle('chrono');
  await click('.tab[data-tab="movement"]');
  const chronoMoves = await evaluate(`Array.from(document.querySelectorAll('#cards .card[data-cat="movement"]')).map((n) => n.textContent.trim())`);
  check('the chronograph styles offer the two-register and 6-9-12 movements',
    chronoMoves.some((t) => /ST1901/.test(t)) && chronoMoves.some((t) => /7750/.test(t)),
    chronoMoves.join(' | '));
  await click('#cards .card[data-cat="movement"][data-id="m7750"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c42champ"]');
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_7750_silver"]');
  const registers = await evaluate(`(() => { const d = document.querySelector('.watchsvg [data-dial]');
    if (!d) return [];
    return Array.from(d.querySelectorAll('circle'))
      .map((n) => ({ x: Number(n.getAttribute('cx')), y: Number(n.getAttribute('cy')), r: Number(n.getAttribute('r')) }))
      .filter((o) => o.r > 2 && o.r < 5)
      .map((o) => [Math.round(o.x), Math.round(o.y)]); })()`);
  check('the 7750 dial draws its registers at 12, 6 and 9',
    registers.length === 3 && registers.some(([x, y]) => y < -3 && Math.abs(x) < 1) &&
      !registers.some(([x]) => x > 1),
    JSON.stringify(registers));

  /* The sub hands read those same registers: 30-min at 12, small seconds at 9, 12-hour at 6. */
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_7750"]');
  const subProbe = await evaluate(`(() => {
    const strokes = Array.from(document.querySelectorAll('#canvas svg [stroke-width="0.24"]'));
    const hands = Array.from(document.querySelectorAll('#canvas svg g'))
      .filter((g) => /stroke-width="0\\.24"/.test(g.innerHTML)).length;
    return { strokes: strokes.length, hands: hands,
      needles: strokes.map((n) => /translate\\((-?[\\d.e+-]+),(-?[\\d.e+-]+)\\)/.exec((n.parentNode.getAttribute('transform')) || ''))
        .filter(Boolean).map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))]),
      dial: document.querySelector('.layer[data-goto="dial"] .lpart').textContent };
  })()`);
  const subHands = subProbe.needles;
  check('the 7750 sub hands sit on all three registers',
    subHands.length === 3 && subHands.some(([x, y]) => y < -3 && Math.abs(x) < 1) &&
      subHands.some(([x, y]) => y > 3 && Math.abs(x) < 1) &&
      subHands.some(([x]) => x < -3) && !subHands.some(([x]) => x > 1),
    JSON.stringify(subProbe));
  await click('.tab[data-tab="dial"]');
  const sheet7750 = await evaluate(`window.__buildSheet()`);
  check('the sheet carries the 6-9-12 dial, its movement and what each register does',
    /7750 twelve-register dial, silver/.test(sheet7750) && /ETA 7750/.test(sheet7750) &&
      /30-min at 12 · small sec at 9 · 12-hr at 6/.test(sheet7750),
    (sheet7750.match(/Ø30\.0 · 30-min[^<]*/) || [''])[0]);
  /* The designer starts from any of those dial styles, not only the fitted one. */
  await click('#cards .card[data-action="design"]');
  /* Read against the catalogue's own list rather than a number: every 7750 dial the catalogue
   * holds has to be offered, and adding one to the catalogue must not break this check. Saved
   * designs live in the same array at runtime (their ids start `cd_`), and the picker leaves
   * them out, so they are left out here too. */
  const seeds = await evaluate(`(() => {
    const names = CATALOG.dials
      .filter((d) => d.family === 'v7750' && String(d.id).indexOf('cd_') !== 0)
      .map((d) => d.name);
    const labels = Array.from(document.querySelectorAll('#dseed option')).map((o) => o.textContent);
    return { names, labels, missing: names.filter((n) => !labels.some((l) => l.indexOf(n) !== -1)) };
  })()`);
  check('the designer lists every dial the movement takes as a starting design',
    seeds.names.length > 0 && seeds.missing.length === 0 &&
      seeds.labels.some((s) => /7750 twelve-register dial, silver/.test(s)) &&
      seeds.labels.some((s) => /7750 twelve-register dial, black/.test(s)),
    seeds.missing.join(' | ') || seeds.labels.join(' | '));
  await evaluate(`(() => { const s = document.querySelector('#dseed'); s.value = 'd_7750_black';
    s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const seeded = await evaluate(`({ color: document.querySelector('#dcontrols .dcolor').value,
    finish: document.querySelector('#dcontrols [data-field="finish"]').value,
    indices: document.querySelector('#dcontrols [data-field="indices"]').value,
    name: document.querySelector('#dcontrols [data-field="name"]').value })`);
  check('starting from the black dial brings its look across',
    seeded.color.toLowerCase() === '#171b20' && seeded.finish === 'matte' &&
      seeded.indices === 'printed' && seeded.name === '7750 twelve-register dial, black',
    JSON.stringify(seeded));
  /* A second colour for the registers, offered because this face has subdials. */
  const subControl = await evaluate(`(() => { const i = document.getElementById('dsubcolor');
    return i ? { on: !i.disabled, match: document.getElementById('dsubmatch').checked } : null; })()`);
  check('the designer offers a register colour on a face with subdials',
    !!subControl && subControl.on === false && subControl.match === true, JSON.stringify(subControl));
  await evaluate(`(() => { const i = document.getElementById('dsubcolor'); i.disabled = false;
    i.value = '#f2f4f6'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const subFills = await evaluate(`(() => { const html = document.querySelector('.designsvg').innerHTML;
    return { white: html.split('fill="#f2f4f6"').length - 1,
      base: html.indexOf('fill="' + document.querySelector('#dcontrols .dcolor').value + '"') >= 0 }; })()`);
  check('the register colour paints the three subdials and not the field',
    subFills.white === 3 && subFills.base === true, JSON.stringify(subFills));
  /* A register sits at 6 on this face, so the window there is not on offer. */
  const datePos7750 = await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="datePos"]');
    return s ? Array.from(s.options).map((o) => o.value).join(',') + '|' + s.value : 'none'; })()`);
  check('a 6-9-12 designer offers no date window at 6', datePos7750 === '3|3', datePos7750);
  /* And no logo band above or below the text: the centre or a custom position only. */
  const markArt = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9" fill="#c94"/></svg>';
  await evaluate(`(() => { const input = document.getElementById('dlogoinput');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(markArt)}], 'mark.svg', { type: 'image/svg+xml' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true; })()`);
  let logoPlacement = 'none';
  for (let attempt = 0; attempt < 40; attempt++) {
    logoPlacement = await evaluate(`(() => { const s = document.getElementById('dlgopos');
      return s ? Array.from(s.options).map((o) => o.value).join(',') + '|' + s.value : 'none'; })()`);
    if (logoPlacement !== 'none') break;
    await sleep(150);
  }
  check('a 6-9-12 designer places a logo at the centre, not over the text',
    logoPlacement === 'center,custom|center', logoPlacement);
  /* And holds it to the clear disc between the registers, so the width control cannot ask for more. */
  const logoWidth = await evaluate(`(() => { const s = document.getElementById('dlgosize');
    return s ? s.max + '|' + s.value : 'none'; })()`);
  check('a 6-9-12 designer caps the logo width at the centre',
    logoWidth === '4.5|4.5', logoWidth);
  await click('#dclose');

  /* Back to the bench the next checks expect: a chronograph movement with no case it fits. */
  await click('.layer[data-goto="movement"]');
  await click('#cards .card[data-cat="movement"][data-id="st1901"]');

  await click('.tab[data-tab="dial"]');
  check('without a case the designer is not available',
    await evaluate(`document.querySelector('#cards .card[data-action="design"]').getAttribute('aria-disabled') === 'true'`));
  await click('#cards .card[data-action="design"]');
  check('asking anyway says what is missing',
    /a case/.test(await evaluate(`document.querySelector('#toast').textContent`)));

  await pickStyle('diver');
  await click('.tab[data-tab="dial"]');
  check('with a style, movement and case the designer is available again',
    await evaluate(`document.querySelector('#cards .card[data-action="design"]').getAttribute('aria-disabled') !== 'true'`));

  /* Three bracelets the catalogue sells are built three different ways, so each is drawn its
   * own way rather than as the same row of links with a different name. */
  await click('.tab[data-tab="strap"]');
  const braceletDraw = async (id) => {
    await click(`#cards .card[data-id="${id}"]`);
    await sleep(180);
    return evaluate(`(() => { const g = document.querySelector('.watchsvg [data-weave]');
      return g ? g.getAttribute('data-weave') + ':' + g.innerHTML.length : 'none'; })()`);
  };
  const meshDraw = await braceletDraw('s_mesh20');
  const oysterDraw = await braceletDraw('s_bracelet');
  const jubileeDraw = await braceletDraw('s_jubilee');
  check('the Milanese mesh is drawn as a woven band', meshDraw.indexOf('mesh:') === 0, meshDraw);
  check('the Oyster-style bracelet is drawn as three broad links a row',
    oysterDraw.indexOf('oyster:') === 0, oysterDraw);
  check('the Jubilee bracelet is drawn as five narrow links a row',
    jubileeDraw.indexOf('jubilee:') === 0, jubileeDraw);
  check('no two of the three bracelets share a drawing',
    meshDraw !== oysterDraw && oysterDraw !== jubileeDraw && meshDraw !== jubileeDraw,
    meshDraw + ' · ' + oysterDraw + ' · ' + jubileeDraw);
  /* The spring bar is a line between the lugs, drawn with the case after the strap. A
   * bracelet's end link clips over it and a fabric band threads behind it, so on those the
   * case must draw no bar at all; a strap pinned by the bars keeps them in view. */
  const barsOn = () => evaluate(`document.querySelector('.watchsvg [data-case]').getAttribute('data-bars')`);
  check('a bracelet covers the spring bars, so none are drawn', (await barsOn()) === '0', 'bars=' + (await barsOn()));
  await click('#cards .card[data-id="s_nato"]');
  check('a NATO band runs over the spring bars, so none are drawn', (await barsOn()) === '0', 'bars=' + (await barsOn()));
  await click('#cards .card[data-id="s_leather_black"]');
  check('a two-piece strap leaves its spring bars on show', (await barsOn()) === '1', 'bars=' + (await barsOn()));
  /* A chapter ring is a part of its own, between the dial and the glass, and it is drawn
   * with the scale it was bought with rather than as a bare gap. */
  await click('#cards .card[data-id="s_bracelet"]');
  await click('.tab[data-tab="chapter"]');
  check('the tray has a chapter-ring layer',
    /Chapter ring/.test(await evaluate(`document.querySelector('.tab[data-tab="chapter"]').textContent`)));
  check('a bare crystal seat is what the bench starts with',
    (await evaluate(`document.querySelector('.layer[data-goto="chapter"] .lpart').textContent.trim()`)) === 'none');
  check('the chapter-ring catalogue is listed',
    (await evaluate(`document.querySelectorAll('#cards .card[data-cat="chapter"]').length`)) >= 5,
    await evaluate(`document.querySelectorAll('#cards .card[data-cat="chapter"]').length`));

  await click('#cards .card[data-id="ch_31_min"]');
  check('a 31.5 mm ring seats on the 40 mm diver case',
    (await evaluate(`document.querySelector('.layer[data-goto="chapter"] .badge').textContent.trim()`)) === 'fits',
    await evaluate(`document.querySelector('.layer[data-goto="chapter"] .badge').textContent.trim()`));

  const ringDraw = () => evaluate(`(() => { const g = document.querySelector('.watchsvg [data-chapter]');
    return g ? g.getAttribute('data-chapter') + ':' + g.querySelectorAll('line,text').length : 'none'; })()`);
  const minuteRing = await ringDraw();
  check('the minute ring is drawn with a 60-tick track',
    minuteRing.indexOf('minutes:') === 0 && Number(minuteRing.split(':')[1]) >= 60, minuteRing);

  await click('#cards .card[data-id="ch_31_0560"]');
  const numeralRing = await ringDraw();
  check('the 05–60 ring is drawn with its twelve numbers',
    numeralRing.indexOf('0560:') === 0 && Number(numeralRing.split(':')[1]) >= 72, numeralRing);
  check('choosing a different ring redraws the watch', numeralRing !== minuteRing,
    minuteRing + ' -> ' + numeralRing);

  check('a 33 mm ring will not go on a 31.5 mm seat',
    (await evaluate(`document.querySelector('#cards .card[data-id="ch_33_24h"]').getAttribute('aria-disabled')`)) === 'true');
  await click('#cards .card[data-id="ch_33_24h"]');
  check('clicking the blocked ring leaves the fitted one',
    (await evaluate(`document.querySelector('.layer[data-goto="chapter"] .lpart').textContent.trim()`)) === '05–60 chapter ring, 31.5',
    await evaluate(`document.querySelector('.layer[data-goto="chapter"] .lpart').textContent.trim()`));

  await click('#cards .card[data-id="ch_31_min"]');
  await click('.tab[data-tab="dial"]');

  /* ---------------- a watch design saves and loads ---------------- */

  const savedMovement = await layered('movement');
  await click('#designname');
  await cdp.send('Input.insertText', { text: 'Bench Save' });
  await click('#designsavebtn');
  check('the bench saves under its own name',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) === 'Bench Save');

  /* The design has to survive the app closing, so it is checked where it was written. */
  let onDisk = null;
  for (let attempt = 0; attempt < 30 && !onDisk; attempt++) {
    await sleep(150);
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(profile, 'build-state.json'), 'utf8'));
      if (Array.isArray(parsed.designs) && parsed.designs.length) onDisk = parsed.designs;
    } catch (error) { /* not written yet */ }
  }
  check('the saved design is written to the build file',
    !!onDisk && onDisk.some((d) => d.name === 'Bench Save' && d.build && d.build.parts),
    onDisk && onDisk.length);

  await click('.designitem [data-design-del]');
  check('arming a design delete renames that button',
    (await evaluate(`document.querySelector('.designitem [data-design-del]').textContent.trim()`)) === 'Sure?');
  await click('.tab[data-tab="hands"]');
  check('clicking elsewhere disarms the design delete',
    (await evaluate(`document.querySelector('.designitem [data-design-del]').textContent.trim()`)) === 'Delete' &&
      (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1);

  await pickStyle('dress');
  check('a style change moves the movement off the saved one', (await layered('movement')) !== savedMovement);

  await click('.designload[data-design]');
  check('loading the saved design puts its movement back', (await layered('movement')) === savedMovement,
    await layered('movement'));
  check('loading it also puts its style back',
    (await evaluate(`(() => { const s = document.querySelector('#builds');
      return s && s.selectedOptions.length ? s.selectedOptions[0].textContent : ''; })()`)).indexOf('Diver') === 0);

  /* ---------------- the build library ---------------- */

  check('the loaded build is marked as the one on the bench',
    (await evaluate(`document.querySelectorAll('.designitem.current').length`)) === 1 &&
      (await evaluate(`document.querySelector('.designitem.current .dname').textContent.trim()`)) === 'Bench Save',
    await evaluate(`document.querySelectorAll('.designitem.current').length`));
  check('the library line names the build it is',
    /“Bench Save”/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.getElementById('projectline').textContent`));

  /* A chapter ring is a part like any other: change it and the bench no longer matches the
   * saved build, which is what the library line has to say before Save is pressed. */
  await click('.tab[data-tab="chapter"]');
  await click('#cards .card[data-id="ch_31_0560"]');
  check('changing a part marks the library build as unsaved',
    /unsaved changes/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.getElementById('projectline').textContent`));

  await click('#designsavebtn');
  check('Save updates the build on the bench instead of adding a second copy',
    (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1 &&
      !/unsaved/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.querySelectorAll('.designitem').length`) + ' · ' +
      (await evaluate(`document.getElementById('projectline').textContent`)));

  /* The field is the rename control: typing a name while a build is loaded renames it. */
  await click('#designname');
  await cdp.send('Input.insertText', { text: 'Bench Save II' });
  await click('#designsavebtn');
  check('a typed name renames the build being worked on',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) === 'Bench Save II' &&
      (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1,
    await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`));
  check('the build sheet carries the library name',
    /Bench Save II/.test(await evaluate(`window.__buildSheet()`)),
    (await evaluate(`window.__buildSheet()`)).match(/<p class="sub">[^<]*/));

  /* A copy is how a variant starts: the original stays as it was and the copy becomes the
   * bench, so tweaking it cannot quietly change the build it came from. */
  await click('#designcopybtn');
  check('Save a copy adds a second build to the library',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) ===
      'Bench Save II,Bench Save II copy',
    await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`));
  check('the copy is the one on the bench',
    (await evaluate(`document.querySelector('.designitem.current .dname').textContent.trim()`)) === 'Bench Save II copy');

  await click('.designitem.current [data-design-del]');
  await click('.designitem.current [data-design-del]');
  check('deleting the copy leaves the original in the library',
    (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1 &&
      (await evaluate(`document.querySelector('.designitem .dname').textContent.trim()`)) === 'Bench Save II');
  check('deleting the build on the bench leaves the next build unnamed',
    /Not in the library yet/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.getElementById('projectline').textContent`));

  /* Put the chapter ring back the way the sheet checks below expect it: the ring was only
   * changed to give the bench something the saved build did not have. */
  await click('.tab[data-tab="chapter"]');
  await click('#cards .card[data-id="ch_31_min"]');

  /* ---------------- prices carry their date ---------------- */

  const priceNote = await evaluate(`document.getElementById('pricedate').textContent`);
  check('the parts list says when its prices were checked, and what they leave out',
    /checked 8 December 2026/.test(priceNote) && /not included/.test(priceNote), priceNote);
  check('the build sheet carries the same date beside the total',
    /<th>Prices<\/th><td>Checked 8 December 2026/.test(await evaluate(`window.__buildSheet()`)),
    (await evaluate(`window.__buildSheet()`)).match(/<th>Prices<\/th><td>[^<]*/));

  /* ---------------- the build sheet PDF ---------------- */

  /* a custom dial on the bench, so the sheet has dial specs to carry. It is set in an
   * installed family, so the sheet has a real face to name and not just a category. */
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-action="design"]');
  for (let attempt = 0; attempt < 40; attempt++) {
    const listed = await evaluate(`[...document.querySelectorAll('#dcontrols [data-field="font"] option')]
      .some((o) => o.value === ${JSON.stringify(pick.family)})`);
    if (listed) break;
    await sleep(150);
  }
  await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="font"]');
    sel.value = ${JSON.stringify(pick.family)};
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value; })()`);
  await sleep(150);

  /* A layout the sheet has to name: numerals at 3, 6 and 9. */
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="numerals"]');
    s.value = 'arabic';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    const l = document.querySelector('#dcontrols [data-field="layout"]');
    l.value = 'explorer';
    l.dispatchEvent(new Event('input', { bubbles: true }));
    return true; })()`);
  await sleep(200);

  /* The NH35's date disc sits at 3; the designer offers a window at 6 as the overlay build. */
  const datePosOptions = await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="datePos"]');
    return s ? [...s.options].map((o) => o.value).join(',') : 'none'; })()`);
  check('the designer offers a window at 3 or at 6 on a plain date movement',
    datePosOptions === '3,6', datePosOptions);
  await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="datePos"]');
    s.value = '6';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    return s.value; })()`);
  await sleep(250);
  const windowY = await evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
    const box = [...svg.querySelectorAll('rect')].find((r) => r.getAttribute('fill') === '#f1efe8');
    return box ? parseFloat(box.getAttribute('y')) : NaN; })()`);
  check('choosing 6 moves the window below the centre', windowY > 0, windowY);
  await click('#dapply');

  check('the parts list offers the PDF', await evaluate(`!!document.getElementById('pdf')`));

  /* One click writes the sheet into the remembered folder. A check run's folder is the
   * throwaway profile's own exports directory, so nothing reaches the real OneDrive. */
  const exportDir = path.join(profile, 'exports');
  await click('#pdfcopy');
  let copied = [];
  for (let attempt = 0; attempt < 60 && !copied.length; attempt++) {
    await sleep(250);
    try { copied = fs.readdirSync(exportDir).filter((n) => /\.pdf$/.test(n)); } catch (error) { /* not written yet */ }
  }
  const copiedFile = copied[0] || '';
  check('the copy command writes a dated and timed sheet into the export folder',
    /^Watch build sheet( - .+)? - \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}(?: \(\d+\))?\.pdf$/.test(copiedFile),
    copiedFile || '(nothing written)');
  check('the copied file is a PDF',
    copied.length === 1 &&
      fs.readFileSync(path.join(exportDir, copiedFile)).slice(0, 5).toString() === '%PDF-');

  /* Two clicks straight after each other: both prints are in flight at once, and the
   * same design must still end up as three sheets rather than one. */
  await click('#pdfcopy');
  await click('#pdfcopy');
  for (let attempt = 0; attempt < 80; attempt++) {
    await sleep(250);
    try { copied = fs.readdirSync(exportDir).filter((n) => /\.pdf$/.test(n)); } catch (error) { /* not written yet */ }
    if (copied.length > 2) break;
  }
  check('rapid copies of one design all keep a sheet of their own',
    copied.length === 3 &&
      copied.every((n) => /^Watch build sheet( - .+)? - \d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}(?: \(\d+\))?\.pdf$/.test(n)),
    copied.join(' | '));
  const sheet = await evaluate(`typeof window.__buildSheet === 'function' ? window.__buildSheet() : ''`);
  check('the sheet names the design and the parts list',
    /Watch build sheet/.test(sheet) && /Dial design/.test(sheet) && /Parts list/.test(sheet));
  check('the sheet draws the watch', /<svg/.test(sheet));
  check('the sheet draws the dial artwork at true scale',
    /class="dialart"/.test(sheet) && /<svg[^>]*width="30\.50mm"[^>]*height="30\.50mm"/.test(sheet));

  /* "Fit to page" breaks true scale and says nothing about it, so the sheet carries a bar of
   * known length. It is measured in a frame: a width in the markup is not a width on paper. */
  const bar = await evaluate(`new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:210mm;height:297mm;border:0';
    frame.onload = () => {
      const doc = frame.contentDocument;
      const el = doc.querySelector('.scalebar .bar');
      const cap = doc.querySelector('.scalebar .cap');
      const note = doc.querySelector('.dialart .note');
      const out = { width: el ? el.getBoundingClientRect().width : 0,
        cap: cap ? cap.textContent.trim() : '', note: note ? note.textContent.trim() : '',
        inFigure: !!(el && el.closest('.dialart')) };
      frame.remove();
      resolve(out);
    };
    frame.srcdoc = ${JSON.stringify(sheet)};
    document.body.appendChild(frame);
  })`);
  const barMm = bar.width / (96 / 25.4);
  check('the sheet carries a 50 mm bar beside the dial, in the dial figure',
    bar.inFigure && bar.cap === '50 mm', bar.cap + (bar.inFigure ? ' · in the figure' : ' · outside the figure'));
  check('the bar measures 50 mm when the sheet is laid out',
    Math.abs(barMm - 50) < 0.5, barMm.toFixed(2) + ' mm');
  check('the bar says what a wrong measurement means',
    /^Measure the bar: 50 mm at 100%\. If it is not 50 mm, the page was scaled and the dial is not true size\.$/
      .test(bar.note), bar.note);
  check('every part links to its supplier',
    /href="https:\/\/www\.aliexpress\.com\/wholesale\?SearchText=/.test(sheet) &&
    /href="https:\/\/www\.namokimods\.com\/search\?q=/.test(sheet));
  check('the sheet carries the dial specs and the case opening',
    /Dial size/.test(sheet) && /Case opening/.test(sheet));
  check('the sheet names the marker layout',
    /<tr><th>Markers<\/th><td>Arabic numerals at 3, 6 and 9 · applied batons between<\/td><\/tr>/.test(sheet),
    (sheet.match(/Markers<\/th><td>([^<]*)</) || [])[1]);
  check("the sheet carries the 6 o'clock window and the overlay it needs",
    /<tr><th>Date window<\/th><td>At 6 o'clock · date-wheel overlay<\/td><\/tr>/.test(sheet),
    (sheet.match(/Date window<\/th><td>([^<]*)</) || [])[1]);
  check('the sheet carries the chapter ring and the sizes it presses into',
    /Chapter ring<\/th><td>[^<]*Ø31\.5 \/ 28\.2 mm/.test(sheet),
    (sheet.match(/Chapter ring<\/th><td>([^<]*)</) || [])[1]);
  check('the parts list has a chapter-ring row with its price',
    /<td>Chapter ring<\/td><td><a [^>]*>Minute-track chapter ring, 31\.5<\/a><\/td>/.test(sheet));
  check('the sheet names the face the lettering is set in',
    new RegExp('Text at 12</th><td>[^<]*\\(' + wonky + '\\)</td>').test(sheet),
    (sheet.match(/Text at 12<\/th><td>([^<]*)</) || [])[1]);

  /* ---------------- the build as a file ---------------- */

  /* The file dialogs are native, so a check run calls the same functions the buttons and
   * File → Save/Open call; what is asserted is the document and what opening it does. */
  const buildFileText = await evaluate(`window.__buildFileText()`);
  const buildFileJson = JSON.parse(buildFileText);
  check('a build file names its format and version',
    buildFileJson.format === 'watch-studio-build' && buildFileJson.version === 1,
    buildFileJson.format + ' v' + buildFileJson.version);
  check('the build file carries the bench and the name it has',
    !!buildFileJson.build && !!buildFileJson.build.parts &&
      buildFileJson.build.parts.chapter === 'ch_31_min' && !!buildFileJson.name,
    buildFileJson.name);
  check('the build file carries the dial artwork, so it stands alone on another PC',
    !!buildFileJson.dial && typeof buildFileJson.dial.color === 'string' && !!buildFileJson.dial.name,
    buildFileJson.dial && buildFileJson.dial.name);

  const beforeOpen = await evaluate(`(() => { const s = window.__wsState;
    return { chapter: s.chapter, dial: s.dial, time: s.time.h + ':' + s.time.m }; })()`);
  await click('.tab[data-tab="chapter"]');
  await click('#cards .card[data-id="ch_31_0560"]');
  check('the bench moves off the file before it is opened',
    (await evaluate(`window.__wsState.chapter`)) === 'ch_31_0560');

  check('opening a build file puts its parts back on the bench',
    (await evaluate(`window.__openBuildText(${JSON.stringify(buildFileText)})`)) === true &&
      (await evaluate(`window.__wsState.chapter`)) === beforeOpen.chapter,
    await evaluate(`window.__wsState.chapter`));
  check('the file brings its dial artwork back into the dial library',
    (await evaluate(`window.__wsState.library.length`)) >= 1 &&
      /^cd_/.test(await evaluate(`window.__wsState.dial`)) &&
      (await evaluate(`window.__wsState.dial`)) === beforeOpen.dial,
    await evaluate(`window.__wsState.dial`));
  check('an opened build joins the build library only when Save is pressed',
    (await evaluate(`window.__wsState.project`)) === null &&
      /Not in the library yet/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.getElementById('projectline').textContent`));

  check('a file that is not a build is refused',
    (await evaluate(`window.__openBuildText('{"format":"something-else"}')`)) === false &&
      (await evaluate(`window.__wsState.chapter`)) === beforeOpen.chapter &&
      /not a Watch Studio build/.test(await evaluate(`document.getElementById('toast').textContent`)),
    await evaluate(`document.getElementById('toast').textContent`));
  check('a file from a newer Watch Studio is refused by version',
    (await evaluate(`window.__openBuildText('{"format":"watch-studio-build","version":99,"build":{"parts":{}}}')`)) === false &&
      /newer Watch Studio/.test(await evaluate(`document.getElementById('toast').textContent`)),
    await evaluate(`document.getElementById('toast').textContent`));

  /* A dropped file reaches the page as a File — no path, no dialog. */
  await click('#cards .card[data-id="ch_31_0560"]');
  await evaluate(`(() => {
    const file = new File([${JSON.stringify(buildFileText)}], 'dropped.watchbuild', { type: 'application/json' });
    const dt = new DataTransfer();
    dt.items.add(file);
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return true; })()`);
  let dropped = false;
  for (let attempt = 0; attempt < 40 && !dropped; attempt++) {
    await sleep(100);
    dropped = (await evaluate(`window.__wsState.chapter`)) === beforeOpen.chapter;
  }
  check('a .watchbuild dropped on the window opens it', dropped, await evaluate(`window.__wsState.chapter`));

  /* The maker bundle is assembled in the page, so its contents can be read without a
   * folder dialog; the main process only writes the files it is handed. */
  const makerNames = await evaluate(`window.__makerFiles().then((files) => files.map((f) => f.name).join(','))`);
  check('the maker bundle holds the build file, the dial artwork and the spec',
    /\.watchbuild,/.test(makerNames) && /dial-[^,]*\.svg/.test(makerNames) && /dial-spec-[^,]*\.txt/.test(makerNames),
    makerNames);
  const makerSvg = await evaluate(`window.__makerFiles().then((files) => ((files.find((f) => /\.svg$/.test(f.name)) || {}).text || ''))`);
  check('the maker bundle carries real dial artwork',
    /<svg/.test(makerSvg) && /viewBox/.test(makerSvg), makerSvg.slice(0, 48));

  /* The three file handlers themselves. Nothing can click a native dialog in a check run, so
   * the payload carries the answer the dialog would have returned; everything after it — the
   * name guard, the write, the read back — runs as it does for a tester. Paths go in with
   * forward slashes: a backslash inside a template literal is an escape, not a separator. */
  const seamDir = path.join(profile, 'seam').split(path.sep).join('/');
  const seamName = 'Seam build';
  fs.mkdirSync(seamDir, { recursive: true });

  const seamSave = await evaluate(`window.desktop.saveBuild({
    name: ${JSON.stringify(seamName)},
    content: ${JSON.stringify(buildFileText)},
    answer: ${JSON.stringify(seamDir + '/' + seamName)}
  })`);
  check('a build saved through the file handler lands on disk as a .watchbuild',
    !!seamSave && seamSave.saved === true &&
      seamSave.path === path.join(seamDir, seamName + '.watchbuild') &&
      fs.readFileSync(seamSave.path, 'utf8') === buildFileText,
    seamSave && seamSave.path ? path.basename(seamSave.path) : 'not saved');

  const seamOpen = await evaluate(`window.desktop.openBuild({
    answer: ${JSON.stringify(seamDir + '/' + seamName + '.watchbuild')}
  })`);
  check('a build opened through the file handler comes back byte for byte',
    !!seamOpen && seamOpen.opened === true && seamOpen.content === buildFileText,
    seamOpen ? seamOpen.name : 'not opened');

  /* The handler above read the file; the page opens it the way File → Open build does, so it
   * knows the file it came from. Ctrl+S then writes back to that file with no dialog. The save
   * is compared by the build inside it: every write stamps its own time. */
  check('a file opened from the page is the one a save writes back to',
    (await evaluate(`window.__openBuildText(${JSON.stringify(buildFileText)}, ${JSON.stringify(seamName + '.watchbuild')})`)) === true &&
      (await evaluate(`window.__benchFile()`)) === seamName + '.watchbuild',
    await evaluate(`window.__benchFile()`));
  const inPlaceFile = path.join(seamDir, seamName + '.watchbuild');
  const beforeCtrlS = fs.readFileSync(inPlaceFile, 'utf8');
  await evaluate(`(() => { if (document.activeElement) document.activeElement.blur(); return true; })()`);
  await press('s', 'KeyS', 83, { modifiers: 2, text: 's' });
  let afterCtrlS = beforeCtrlS;
  for (let attempt = 0; attempt < 40 && afterCtrlS === beforeCtrlS; attempt++) {
    await sleep(100);
    afterCtrlS = fs.readFileSync(inPlaceFile, 'utf8');
  }
  const pageText = await evaluate(`window.__buildFileText()`);
  const savedToast = await evaluate(`document.querySelector('#toast').textContent.trim()`);
  let savedDoc = null;
  let pageDoc = null;
  try { savedDoc = JSON.parse(afterCtrlS); pageDoc = JSON.parse(pageText); } catch (error) { /* reported below */ }
  check('Ctrl+S writes the build back to the file it was opened from, with no dialog',
    afterCtrlS !== beforeCtrlS && !!savedDoc && !!pageDoc &&
      savedDoc.name === pageDoc.name &&
      JSON.stringify(savedDoc.build) === JSON.stringify(pageDoc.build) &&
      new RegExp('^Saved ' + seamName + '\\.watchbuild\\.').test(savedToast),
    savedToast.slice(0, 70));
  check('a build with no path of its own is not saved over the last file',
    (await evaluate(`window.__openBuildText(${JSON.stringify(buildFileText)})`)) === true &&
      (await evaluate(`window.__benchFile()`)) === '',
    'bench file: ' + (await evaluate(`window.__benchFile()`) || 'none'));

  /* ---------------- the whole library as one file ---------------- */

  /* Every build and every saved dial go out as one document, and one comes back in through the
   * same validation an import uses: what leaves can return, and a second copy adds nothing. */
  const libButtons = await evaluate(`[
    (document.getElementById('libraryexportbtn') || {}).textContent,
    (document.getElementById('libraryimportbtn') || {}).textContent
  ].join('|')`);
  check('the library panel offers an export and an import',
    libButtons === 'Export library…|Import library…', libButtons);

  const libText = await evaluate(`window.__libraryText()`);
  const libDoc = JSON.parse(libText);
  check('the library file holds every build and every saved dial',
    libDoc.format === 'watch-studio-library' && libDoc.version === 1 &&
      libDoc.designs.length >= 1 && libDoc.library.length >= 1 &&
      Array.isArray(libDoc.customParts) && !!libDoc.priceChecks,
    libDoc.designs.length + ' builds, ' + libDoc.library.length + ' dials');

  const libSave = await evaluate(`window.desktop.saveLibrary({
    content: ${JSON.stringify(libText)},
    answer: ${JSON.stringify(seamDir + '/Seam library')}
  })`);
  check('the library is written through the file handler as one .watchlib',
    !!libSave && libSave.saved === true &&
      libSave.path === path.join(seamDir, 'Seam library.watchlib') &&
      fs.readFileSync(libSave.path, 'utf8') === libText,
    libSave && libSave.path ? path.basename(libSave.path) : 'not saved');
  const libOpen = await evaluate(`window.desktop.openLibrary({
    answer: ${JSON.stringify(seamDir + '/Seam library.watchlib')}
  })`);
  check('the library opened through the file handler comes back byte for byte',
    !!libOpen && libOpen.opened === true && libOpen.content === libText,
    libOpen ? libOpen.name : 'not opened');

  /* An empty library must not write a file: an import would refuse it as "nothing in it". The
   * export stops with one line, and no save dialog opens. */
  const filled = await evaluate(`JSON.stringify({
    designs: window.__wsState.designs,
    library: window.__wsState.library,
    customParts: window.__wsState.customParts,
    priceChecks: window.__wsState.priceChecks
  })`);
  await evaluate(`(() => {
    window.__wsState.designs = [];
    window.__wsState.library = [];
    window.__wsState.customParts = [];
    window.__wsState.priceChecks = {};
    return true;
  })()`);
  check('an empty library has nothing to send',
    (await evaluate(`window.__libraryHasSomething()`)) === false);
  await evaluate(`document.getElementById('libraryexportbtn').click()`);
  const emptyToast = await evaluate(`document.getElementById('toast').textContent.trim()`);
  check('exporting an empty library says so in one line and opens no save dialog',
    emptyToast === 'Nothing to export yet: the library is empty.', emptyToast);
  await evaluate(`(() => {
    const filled = ${filled};
    window.__wsState.designs = filled.designs;
    window.__wsState.library = filled.library;
    window.__wsState.customParts = filled.customParts;
    window.__wsState.priceChecks = filled.priceChecks;
    window.__renderDesigns();
    return true;
  })()`);
  check('a library with a build has something to send',
    (await evaluate(`window.__libraryHasSomething()`)) === true);

  const libBefore = await evaluate(`({
    designs: window.__wsState.designs.length,
    library: window.__wsState.library.length,
    dial: window.__wsState.dial
  })`);
  check('importing the file it just exported adds nothing and leaves the bench alone',
    (await evaluate(`window.__importLibraryText(${JSON.stringify(libText)})`)) === true &&
      (await evaluate(`window.__wsState.designs.length`)) === libBefore.designs &&
      (await evaluate(`window.__wsState.library.length`)) === libBefore.library &&
      (await evaluate(`window.__wsState.dial`)) === libBefore.dial &&
      /^Imported nothing new — .+ (was|were) already here\.$/.test(
        await evaluate(`document.getElementById('toast').textContent.trim()`)),
    await evaluate(`document.getElementById('toast').textContent`));

  /* One build the file has and this copy does not: a name of its own and another second, so it
   * has to arrive rather than be skipped as one already here. */
  const extraDoc = JSON.parse(libText);
  const extraTime = Object.assign({}, extraDoc.designs[0].build.time || {});
  extraTime.s = ((Number(extraTime.s) || 0) + 1) % 60;
  extraDoc.designs[0] = Object.assign({}, extraDoc.designs[0], {
    id: 'wd_imported_1',
    name: 'Imported build',
    build: Object.assign({}, extraDoc.designs[0].build, { time: extraTime })
  });
  const extraText = JSON.stringify(extraDoc);
  const imported = await evaluate(`window.__importLibraryText(${JSON.stringify(extraText)})`);
  check('a build the file has and this copy does not is added by name',
    imported === true &&
      (await evaluate(`window.__wsState.designs.length`)) === libBefore.designs + 1 &&
      (await evaluate(`window.__wsState.designs.some((d) => d.name === 'Imported build')`)) === true,
    await evaluate(`window.__wsState.designs.map((d) => d.name).join(', ')`));

  let libSaved = null;
  for (let attempt = 0; attempt < 40 && !(libSaved && libSaved.designs.some((d) => d.name === 'Imported build')); attempt++) {
    await sleep(100);
    try { libSaved = JSON.parse(fs.readFileSync(path.join(profile, 'build-state.json'), 'utf8')); }
    catch (error) { libSaved = null; }
  }
  check('an imported build reaches the saved library on disk',
    !!libSaved && Array.isArray(libSaved.designs) &&
      libSaved.designs.some((d) => d.name === 'Imported build'),
    libSaved && Array.isArray(libSaved.designs) ? libSaved.designs.length + ' builds' : 'no save');

  check('a file that is not a library is refused and leaves the library as it was',
    (await evaluate(`window.__importLibraryText('{"format":"watch-studio-build"}')`)) === false &&
      /not a Watch Studio library/.test(await evaluate(`document.getElementById('toast').textContent`)) &&
      (await evaluate(`window.__wsState.designs.length`)) === libBefore.designs + 1,
    await evaluate(`document.getElementById('toast').textContent`));

  /* The build arrived to be checked, not to stay: the checks after this one count the library. */
  await evaluate(`(() => {
    window.__wsState.designs = window.__wsState.designs.filter((d) => d.name !== 'Imported build');
    window.__renderDesigns();
    return true;
  })()`);

  /* ---------------- a picture to share ---------------- */

  /* The stage saves the assembled watch as one PNG. Nothing can click a native dialog in a check
   * run, so the save is given the answer the dialog would have returned; the drawing, the
   * raster, the dpi and the write all run as they do for a tester. */
  const pictureButton = await evaluate(`(document.getElementById('picturebtn') || {}).textContent`);
  check('the stage offers a picture to share', pictureButton === 'Save a picture…', pictureButton);
  const pictureSvg = await evaluate('window.__watchPictureSvg()');
  check('the picture is a standalone SVG, in millimetres, with the watch in it',
    pictureSvg.indexOf('<svg xmlns="http://www.w3.org/2000/svg" width="56mm" height="92mm" viewBox="0 0 56 92">') === 0 &&
      pictureSvg.indexOf('fill="url(#sharebg)"') !== -1 &&
      pictureSvg.indexOf('data-case=') !== -1 &&
      pictureSvg.indexOf('<g id="hands">') !== -1 &&
      /<title>[^<]* · Watch Studio<\/title>/.test(pictureSvg),
    pictureSvg.slice(0, 60));

  const picturePath = path.join(seamDir, 'Watch picture').split(path.sep).join('/');
  const pictureSaved = await evaluate(`window.__saveWatchPicture(${JSON.stringify(picturePath)})
    .then((ok) => ({ ok: ok, toast: document.getElementById('toast').textContent.trim() }))`);
  const pictureFile = path.join(seamDir, 'Watch picture.png');
  const pngBytes = fs.existsSync(pictureFile) ? fs.readFileSync(pictureFile) : Buffer.alloc(0);
  check('a picture saved from the stage is one PNG at 600 dpi and its real size',
    !!pictureSaved && pictureSaved.ok === true &&
      pngBytes.slice(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      pngBytes.readUInt32BE(16) === Math.round(56 * 600 / 25.4) &&
      pngBytes.readUInt32BE(20) === Math.round(92 * 600 / 25.4) &&
      pngBytes.slice(37, 41).toString('ascii') === 'pHYs' && pngBytes.readUInt32BE(41) === 23622,
    pngBytes.length
      ? pngBytes.readUInt32BE(16) + ' × ' + pngBytes.readUInt32BE(20) + ' px, ' + pngBytes.length + ' bytes'
      : 'no file');
  check('the toast names the picture, its pixels and the size it prints at',
    !!pictureSaved &&
      pictureSaved.toast === 'Saved Watch picture.png — 1323 × 2173 px at 600 dpi, so it prints at 56 × 92 mm.',
    pictureSaved && pictureSaved.toast);

  /* The folder a build file is written to or read from is remembered in settings.json, so the
   * next dialog opens where the last one ended. A copy opened from another folder moves it. */
  const settingsFile = path.join(profile, 'settings.json');
  const sameFolder = (a, b) => String(a).replace(/[\\/]+/g, '/').toLowerCase() ===
    String(b).replace(/[\\/]+/g, '/').toLowerCase();
  const rememberedFolder = () => {
    try { return String(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).buildFolder || ''); }
    catch (error) { return ''; }
  };
  const otherDir = path.join(profile, 'seam2');
  fs.mkdirSync(otherDir, { recursive: true });
  const movedFile = path.join(otherDir, 'Moved build.watchbuild');
  fs.copyFileSync(path.join(seamDir, seamName + '.watchbuild'), movedFile);
  const savedFolder = rememberedFolder();
  const movedOpen = await evaluate(`window.desktop.openBuild({
    answer: ${JSON.stringify(movedFile.split(path.sep).join('/'))}
  })`);
  const openedFolder = rememberedFolder();
  check('a build save, then an open in another folder, is the folder the dialogs open at',
    sameFolder(savedFolder, seamDir) && !!movedOpen && movedOpen.opened === true &&
      sameFolder(openedFolder, otherDir),
    path.basename(savedFolder) + ' → ' + path.basename(openedFolder));

  const seamBundle = await evaluate(`window.desktop.sendToMaker({
    name: ${JSON.stringify(seamName)},
    files: [{ name: '.hidden', text: 'never' }, { name: 'notes.txt', text: 'what each file is' }],
    answer: ${JSON.stringify(seamDir)}
  })`);
  check('the maker folder is written through the file handler, dot names refused',
    !!seamBundle && seamBundle.saved === true &&
      seamBundle.files.join(',') === 'notes.txt,readme.txt' &&
      /^notes\.txt — From the build folder\.$/m.test(
        fs.readFileSync(path.join(seamBundle.folder, 'readme.txt'), 'utf8')) &&
      !fs.existsSync(path.join(seamBundle.folder, '.hidden')),
    seamBundle && seamBundle.folder ? path.basename(seamBundle.folder) + ': ' + seamBundle.files.join(',') : 'not sent');

  /* A real send: what the page assembles, the sheet printed here, the readme and the zip. */
  const fullBundle = await evaluate(`window.__makerFiles().then((files) => window.desktop.sendToMaker({
    name: ${JSON.stringify(seamName)},
    files: files,
    sheet: window.__buildSheet(),
    answer: ${JSON.stringify(seamDir)}
  }))`);
  const fullNames = (fullBundle && fullBundle.files) || [];
  const fullReadme = fullBundle && fullBundle.folder
    ? fs.readFileSync(path.join(fullBundle.folder, 'readme.txt'), 'utf8') : '';
  const fullZip = fullBundle && fullBundle.zip ? fs.readFileSync(fullBundle.zip) : Buffer.alloc(0);
  check('the maker folder carries the build sheet, a readme naming every file, and a zip',
    !!fullBundle && fullBundle.saved === true &&
      fullNames.indexOf('build-sheet.pdf') !== -1 && fullNames.indexOf('readme.txt') !== -1 &&
      fullNames.some((n) => /\.watchbuild$/.test(n)) &&
      /^build-sheet\.pdf — The build sheet/m.test(fullReadme) &&
      fullZip.slice(0, 2).toString('latin1') === 'PK' &&
      fullZip.toString('latin1').indexOf('build-sheet.pdf') !== -1,
    fullNames.join(',') || 'not sent');
  check('the sheet in the maker folder is a PDF, not the page it was made from',
    !!fullBundle && fullBundle.saved === true &&
      fs.readFileSync(path.join(fullBundle.folder, 'build-sheet.pdf')).slice(0, 5).toString('latin1') === '%PDF-',
    fullBundle && fullBundle.zip ? path.basename(fullBundle.zip) : 'no zip');

  /* ---------------- rotating backups ---------------- */

  /* The main process copies the saved file before a write replaces it, at most once every
   * 1.5 s in a check run (ten minutes in the real app), so the suite sees them quickly. */
  let backups = [];
  for (let attempt = 0; attempt < 60 && !backups.length; attempt++) {
    await sleep(250);
    backups = await evaluate(`window.__backups()`);
  }
  check('backups of the saved build are kept beside it',
    backups.length >= 1 && fs.existsSync(path.join(profile, 'backups', backups[0].name)),
    backups.length + ' backup(s)');

  const backupText = backups.length
    ? fs.readFileSync(path.join(profile, 'backups', backups[0].name), 'utf8')
    : '';
  let backupJson = null;
  try { backupJson = JSON.parse(backupText); } catch (error) { /* reported below */ }
  check('a backup is a whole saved state, not a fragment',
    !!backupJson && Array.isArray(backupJson.designs) && !!backupJson.style,
    backupJson ? Object.keys(backupJson).length + ' keys' : 'unreadable');

  /* Two writes a second and a half apart: the older copy is still there afterwards. */
  await sleep(1800);
  await click('#cards .card[data-id="ch_31_min"]');
  for (let attempt = 0; attempt < 40 && backups.length < 2; attempt++) {
    await sleep(250);
    backups = await evaluate(`window.__backups()`);
  }
  check('the backups rotate, so an older copy survives a newer write',
    backups.length >= 2, backups.length + ' backup(s)');

  const libraryBefore = await evaluate(`window.__wsState.library.length`);
  check('restoring a backup puts the saved state back on the bench',
    (await evaluate(`window.__restoreBackupText(${JSON.stringify(backupText)})`)) === true &&
      Array.isArray(await evaluate(`window.__wsState.designs`)) &&
      (await evaluate(`window.__wsState.library.length`)) >= 1,
    'dial library ' + libraryBefore + ' → ' + (await evaluate(`window.__wsState.library.length`)));
  check('a backup that will not parse changes nothing',
    (await evaluate(`window.__restoreBackupText('not a build at all')`)) === false &&
      (await evaluate(`window.__wsState.library.length`)) >= 1);

  /* A restore replaces the whole save, so the copy of what it replaces is taken at the pick —
   * the ten-minute gap between ordinary backups does not apply, and the copy is the state as
   * it stands rather than whatever was last rotated. A check run picks the newest copy
   * instead of showing the native dialog, and the rest of the handler runs unchanged. */
  await evaluate(`window.desktop.flushState()`);
  await sleep(120);
  const restoreNames = (await evaluate(`window.__backups()`)).map((b) => b.name);
  const restoreSave = fs.readFileSync(path.join(profile, 'build-state.json'), 'utf8');
  const restorePick = await evaluate(`window.desktop.chooseBackup()`);
  check('a restore copies the save it replaces, even inside the backup gap',
    !!restorePick && restorePick.chosen === true && !!restorePick.kept &&
      restoreNames.indexOf(restorePick.kept) === -1,
    restorePick && restorePick.chosen ? String(restorePick.kept) : 'no pick');
  check('that copy is the save as it stood, so the restore can be undone',
    !!restorePick && !!restorePick.kept &&
      fs.existsSync(path.join(profile, 'backups', restorePick.kept)) &&
      fs.readFileSync(path.join(profile, 'backups', restorePick.kept), 'utf8') === restoreSave,
    restorePick && restorePick.kept ? 'byte-equal to build-state.json' : 'no copy');

  /* Each button in the chooser carries the builds that copy holds, read out of the copy itself —
   * the label the dialog draws is the one the pick answers with. */
  const shelfNames = (await evaluate(`window.__wsState.designs.map((d) => d.name)`)).filter(Boolean);
  const pickLabel = restorePick && restorePick.label ? String(restorePick.label) : '';
  check('a restore button names the builds inside the copy it offers',
    /^[^·]+· \d+ KB · /.test(pickLabel) &&
      (shelfNames.length
        ? shelfNames.some((name) => pickLabel.indexOf(name) !== -1)
        : /no saved builds|bench: /.test(pickLabel)),
    pickLabel || 'no label');

  /* Put the chapter ring back the way the checks below expect it. */
  await click('.tab[data-tab="chapter"]');
  await click('#cards .card[data-id="ch_31_min"]');

  /* ---------------- a part added from a supplier link ---------------- */

  const typeInto = async (selector, text) => {
    await click(selector);
    await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
      node.focus(); if (node.select) node.select(); return true; })()`);
    await cdp.send('Input.insertText', { text });
    await sleep(80);
  };

  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-action="add-part"]');
  check('the add-a-part card opens the link dialog',
    await evaluate(`!document.getElementById('partadd').hidden`));

  await typeInto('#pcontrols [data-field="url"]', 'https://www.fiftyfathoms-shop.com/straps/nato-20');
  await typeInto('#pcontrols [data-field="name"]', 'Link Strap');
  await typeInto('#pcontrols [data-field="price"]', '21.5');
  check('the supplier is read out of the link',
    (await evaluate(`document.querySelector('#pcontrols [data-field="supplier"]').value`)) === 'fiftyfathoms-shop.com');

  await click('#padd');
  check('adding the part closes the dialog',
    await evaluate(`document.getElementById('partadd').hidden`));

  const addedCard = await evaluate(`(() => { const card = document.querySelector('#cards .card[data-id^="cp_strap"]');
    if (!card) return null;
    return { name: card.querySelector('.pname').textContent.trim(), fit: card.querySelector('.fit').textContent.trim() }; })()`);
  check('the added strap is a card in the strap tray',
    !!addedCard && addedCard.name === 'Link Strap', JSON.stringify(addedCard));
  check('the added strap fits the lugs on the bench',
    !!addedCard && addedCard.fit === 'fits', addedCard && addedCard.fit);
  check('the link strip lists the added part',
    (await evaluate(`[...document.querySelectorAll('.libcustom .librow .libname')].map((n) => n.textContent.trim())`))
      .includes('Link Strap'));

  await click('#cards .card[data-id^="cp_strap"]');
  check('the added strap can be fitted',
    (await evaluate(`document.querySelector('.layer[data-goto="strap"] .lpart').textContent.trim()`)) === 'Link Strap');

  const linkedSheet = await evaluate(`typeof window.__buildSheet === 'function' ? window.__buildSheet() : ''`);
  check('the build sheet links straight to the added listing',
    /href="https:\/\/www\.fiftyfathoms-shop\.com\/straps\/nato-20"/.test(linkedSheet));

  let savedParts = null;
  for (let attempt = 0; attempt < 30 && !savedParts; attempt++) {
    await sleep(150);
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(profile, 'build-state.json'), 'utf8'));
      if (Array.isArray(parsed.customParts) && parsed.customParts.length) savedParts = parsed.customParts;
    } catch (error) { /* not written yet */ }
  }
  check('the added part is written to the build file',
    !!savedParts && savedParts.some((p) => p.name === 'Link Strap' && /^https:\/\//.test(p.url)),
    savedParts && savedParts.length);

  await click('.libcustom [data-cp-del]');
  check('the first click arms the added-part delete',
    (await evaluate(`document.querySelector('.libcustom [data-cp-del]').textContent.trim()`)) === 'Sure?');
  await click('.libcustom [data-cp-del]');
  check('the second click removes the added part',
    (await evaluate(`document.querySelectorAll('.libcustom .librow').length`)) === 0);
  check('removing the fitted part leaves the strap layer empty',
    /missing/.test(await evaluate(`document.querySelector('.layer[data-goto="strap"] .badge').textContent.trim()`)));

  await click('.designitem [data-design-del]');
  check('the first click arms the design delete',
    (await evaluate(`document.querySelector('.designitem [data-design-del]').textContent.trim()`)) === 'Sure?');
  await click('.designitem [data-design-del]');
  const designNames = await evaluate(`[...document.querySelectorAll('.designitem .dname')]
    .map((n) => n.textContent.trim()).join(', ')`);
  check('the second click removes the saved design',
    (await evaluate(`document.querySelectorAll('.designitem').length`)) === 0, designNames || 'none left');
  check('focus moves to the name field once the list is empty',
    await evaluate(`document.activeElement === document.getElementById('designname')`), designNames || 'none left');

  /* ---------------- every strap is drawn as the strap it is ---------------- */

  /* The tray used to draw one generic band for leather, suede, canvas, rally and the
   * NATO family alike. Each part now names the drawing it gets and the canvas follows it. */
  const strapRows = await evaluate(`CATALOG.straps.map((s) => ({ id: s.id, lug: s.lugWidth,
    buckle: s.buckleWidth, thick: s.thickness, quick: !!s.quickRelease,
    look: s.look || s.weave || s.type }))`);
  const CASE_FOR_LUG = { 18: 'c36dress', 20: 'c40diver', 22: 'c42pilot' };
  const strapTags = {};
  const strapDrawn = {};
  for (const strap of strapRows) {
    await click('.tab[data-tab="case"]');
    await click(`#cards .card[data-id="${CASE_FOR_LUG[strap.lug]}"]`);
    await click('.tab[data-tab="strap"]');
    await click(`#cards .card[data-id="${strap.id}"]`);
    strapDrawn[strap.id] = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-weave], .watchsvg [data-strap]');
      if (!g) return null;
      const path = g.querySelector('path[d]');
      const nums = path ? (path.getAttribute('d').match(/-?[0-9.]+/g) || []) : [];
      return {
        tag: g.getAttribute('data-weave') || g.getAttribute('data-strap'),
        taper: Number(g.getAttribute('data-taper')), thick: g.getAttribute('data-thick'),
        quick: g.getAttribute('data-quick'),
        endWidth: nums.length ? Math.abs(Number(nums[0])) * 2 : null
      }; })()`);
    strapTags[strap.id] = strapDrawn[strap.id] && strapDrawn[strap.id].tag;
  }
  check('every strap in the catalogue is drawn as the product it is',
    strapRows.every((s) => strapTags[s.id] === s.look),
    strapRows.filter((s) => strapTags[s.id] !== s.look).map((s) => s.id + '=' + strapTags[s.id]).join(' ') ||
      strapRows.length + ' straps');
  const onePerLook = {};
  strapRows.forEach((s) => { if (!onePerLook[s.look]) onePerLook[s.look] = strapTags[s.id]; });
  check('the thirteen kinds of strap all draw differently',
    new Set(Object.values(onePerLook)).size === Object.keys(onePerLook).length,
    Object.keys(onePerLook).join(','));
  check('every strap carries its own taper, thickness and fitting into the drawing',
    strapRows.every((s) => {
      const d = strapDrawn[s.id];
      return !!d && Math.abs(d.taper - Math.min(s.lug, s.buckle)) < 0.001 &&
        Math.abs(Number(d.thick) - s.thick) < 0.001 && d.quick === (s.quick ? '1' : '0');
    }),
    strapRows.filter((s) => !strapDrawn[s.id] ||
      Math.abs(strapDrawn[s.id].taper - Math.min(s.lug, s.buckle)) >= 0.001).map((s) => s.id).join(' '));

  const leatherBand = strapDrawn.s_leather_black;
  const slimBand = strapDrawn.s_leather_18;
  check('a strap is drawn tapering to its own buckle width',
    !!leatherBand && Math.abs(leatherBand.endWidth - 18) < 0.01 &&
      !!slimBand && Math.abs(slimBand.endWidth - 16) < 0.01,
    '20 mm leather ends at ' + (leatherBand && leatherBand.endWidth) +
      ' mm, 18 mm leather at ' + (slimBand && slimBand.endWidth) + ' mm');

  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c40diver"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_black"]');
  const strapSheet = await evaluate(`window.__buildSheet()`);
  check('the build sheet carries the strap taper, thickness and fitting',
    /<h2>Strap<\/h2>/.test(strapSheet) &&
      /Buckle width<\/th><td>18 mm · 2 mm taper<\/td>/.test(strapSheet) &&
      /Thickness<\/th><td>2\.4 mm<\/td>/.test(strapSheet) &&
      /Fitting<\/th><td>Standard spring bars<\/td>/.test(strapSheet),
    (strapSheet.match(/Buckle width<\/th><td>[^<]*/) || [''])[0]);
  check('the parts list row carries the same numbers',
    /<div class="partsub">20 → 18 mm · 2\.4 mm thick<\/div>/.test(strapSheet));

  await click('#cards .card[data-id="s_rubber"]');
  const rubberSheet = await evaluate(`window.__buildSheet()`);
  check('a quick-release strap is named as one in the sheet',
    /Fitting<\/th><td>Quick release spring bars<\/td>/.test(rubberSheet));

  await click('#cards .card[data-id="s_bracelet"]');
  const braceletSheet = await evaluate(`window.__buildSheet()`);
  check('a bracelet is sized to a clasp, not a buckle',
    /Clasp width<\/th><td>18 mm · 2 mm taper<\/td>/.test(braceletSheet) &&
      !/Buckle width/.test(braceletSheet),
    (braceletSheet.match(/(Clasp|Buckle) width<\/th><td>[^<]*/) || [''])[0]);

  /* ---------------- insert profile and material ---------------- */

  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c40diver"]');
  await click('.tab[data-tab="bezel"]');
  await click('#cards .card[data-id="b_dive_black"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_flat"]');
  check('a sloped insert warns against a flat crystal',
    /Bezel: A sloped insert steps down to a flat crystal/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)));
  const bezSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet gives the insert its material and profile',
    /<h2>Bezel<\/h2>/.test(bezSheet) && /Material<\/th><td>ceramic, sloped<\/td>/.test(bezSheet),
    (bezSheet.match(/Material<\/th><td>[^<]*/) || [''])[0]);
  check('the parts row carries the insert detail',
    /<div class="partsub">ceramic · sloped insert · Ø30.6 opening<\/div>/.test(bezSheet));
  await click('#cards .card[data-id="x_sapph_dome"]');
  check('a domed crystal clears the slope warning',
    !/Bezel: A sloped insert/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)));

  /* ---------------- hand stack clearance ---------------- */

  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="m9015"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c39miyota"]');
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_miyota_blue"]');
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_miyota"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_306"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_black"]');
  const slimNotes = await evaluate(`document.querySelector('#fitnotes').textContent`);
  check('a genuinely impossible case warns that the stack does not clear',
    /Hand clearance: The tallest hand has 0\.3 mm more stack/.test(slimNotes), slimNotes);
  const slimSheet = await evaluate(`window.__buildSheet()`);
  check('the clearance warning reaches the build sheet',
    /Hand clearance: The tallest hand has 0\.3 mm more stack/.test(slimSheet));

  /* back to an NH movement so the round explorer case and the cushion are offered again */
  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="nh35"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36explorer"]');
  check('a roomier case drops the clearance warning',
    !/Hand clearance/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)));

  /* ---------------- case shapes ---------------- */

  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c42cushion"]');
  const cushionPath = await evaluate(`(() => { const p = document.querySelector('.watchsvg [data-case] path');
    return p ? p.getAttribute('d') : ''; })()`);
  const cushion = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-case]');
    if (!g) return 'none';
    return g.getAttribute('data-case') + ':' + g.querySelectorAll('circle').length + ':' +
      g.querySelectorAll('path').length; })()`);
  check('a cushion case is drawn as one filleted silhouette, not circles and bars',
    cushion === 'cushion:0:2', cushion);
  const cushionC = cushionPath.split('C').length - 1;
  check('the cushion outline runs into its lugs through a real fillet',
    cushionC >= 24 && cushionPath.indexOf('-27.2') > 0, cushionC + ' cubics');
  const cushionSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet tells the case shape',
    /<div class="partsub">Ø42 mm · 13\.2 mm thick · cushion<\/div>/.test(cushionSheet),
    (cushionSheet.match(/Ø42 mm[^<]*/) || [''])[0]);
  /* ---------------- a tonneau is a barrel ---------------- */

  await click('#cards .card[data-id="c36tonneau"]');
  const tonneau = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-case]');
    if (!g) return 'none';
    const p = g.querySelector('path');
    return g.getAttribute('data-case') + ':' + g.querySelectorAll('path').length + ':' +
      g.querySelectorAll('circle').length + ':' +
      (p ? p.getAttribute('d').split('C').length - 1 : 0); })()`);
  check('a tonneau case is drawn as a barrel, not a circle with bars on it',
    tonneau === 'tonneau:3:0:6', tonneau);
  const tonneauSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet tells the tonneau shape',
    /<div class="partsub">Ø36 mm · 11\.2 mm thick · tonneau<\/div>/.test(tonneauSheet),
    (tonneauSheet.match(/Ø36 mm[^<]*/) || [''])[0]);

  /* ---------------- a square case takes a square dial ---------------- */

  await click('#cards .card[data-id="c38square"]');
  const squareCase = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-case]');
    return g ? g.getAttribute('data-case') + ':' + g.querySelectorAll('circle').length + ':' +
      g.querySelectorAll('rect').length : 'none'; })()`);
  check('a square case is drawn as a rounded square with its lugs',
    squareCase === 'square:0:7', squareCase);
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_square_cream"]');
  const squareDial = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-dial]');
    if (!g) return 'none';
    const first = g.firstElementChild;
    return g.getAttribute('data-dial') + ':' + (first ? first.tagName.toLowerCase() : 'none') +
      ':' + (first ? first.getAttribute('rx') : ''); })()`);
  check('a square dial is drawn as a rounded square in the case',
    squareDial === 'square:rect:2.43', squareDial);
  const squareSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet tells the square case shape',
    /<div class="partsub">Ø38 mm · 13\.0 mm thick · square<\/div>/.test(squareSheet),
    (squareSheet.match(/Ø38 mm[^<]*/) || [''])[0]);
  /* The designer is cut for the bench: a square case opens it in square, with a square
   * backing and trim guide rather than the circle it used to draw. */
  await click('#cards .card[data-action="design"]');
  const squareDesigner = await evaluate(`(() => { const s = document.querySelector('#dcontrols [data-field="shape"]');
    const bg = document.querySelector('#dpreview svg rect');
    return (s ? s.value : 'none') + ':' + (bg ? bg.getAttribute('rx') : 'none'); })()`);
  check('the designer opens a square case as a square dial', squareDesigner === 'square:3.01', squareDesigner);
  await click('#dclose');
  await click('.tab[data-tab="case"]');

  /* ---------------- an asymmetric case turns the crown ---------------- */

  /* The Miyota build earlier took its crown off the bench by the wrong thread, so fit
   * one the case takes before looking at where it is drawn. */
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_dt"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c40asym"]');
  const asymCrown = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown]');
    return g ? g.getAttribute('data-crown') + ':' + (g.getAttribute('transform') || 'none') : 'none'; })()`);
  check("an asymmetric case turns its crown to 4 o'clock", asymCrown === '120:rotate(30)', asymCrown);
  const asymSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet words the crown position',
    /Ø40 mm · 11\.2 mm thick · crown at 4/.test(asymSheet),
    (asymSheet.match(/Ø40 mm[^<]*/) || [''])[0]);
  await click('#cards .card[data-id="c40diver"]');
  const roundCrown = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown]');
    return g ? g.getAttribute('data-crown') + ':' + (g.getAttribute('transform') || 'none') : 'none'; })()`);
  check('a round case keeps its crown at 3', roundCrown === '90:none', roundCrown);
  await click('#cards .card[data-id="c40diver"]');
  const roundCase = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-case]');
    return g.getAttribute('data-case') + ':' + g.querySelectorAll('circle').length; })()`);
  check('a round case is still round', roundCase === 'round:3', roundCase);

  /* ---------------- a crown is drawn to its shape ---------------- */

  await click('.tab[data-tab="crown"]');
  const crownDrawn = [];
  for (const id of ['w_sii_dt', 'w_sii_plain', 'w_big_8mm', 'w_diamond_6']) {
    await click('#cards .card[data-id="' + id + '"]');
    crownDrawn.push(await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown-shape]');
      return g ? g.getAttribute('data-crown-shape') + ':' + g.querySelectorAll('line').length +
        ':' + (g.querySelector('path') ? 'path' : 'rect') : 'none'; })()`));
  }
  check('each crown is drawn to its own shape',
    crownDrawn.join(' ') === 'coin:4:rect knurled:11:rect onion:6:path diamond:2:path',
    crownDrawn.join(' '));
  /* The drawing is the crown's own size: it is as tall as the declared diameter, so a 5.5 mm
   * crown draws smaller than a 6 mm one and an 8 mm one bigger, in millimetres of the canvas. */
  const crownMm = async (id) => {
    await click('#cards .card[data-id="' + id + '"]');
    return await evaluate(`(() => { const s = document.querySelector('.watchsvg');
      const g = s.querySelector('[data-crown]');
      const vb = s.viewBox.baseVal, sr = s.getBoundingClientRect(), gr = g.getBoundingClientRect();
      return { dia: Number(g.getAttribute('data-crown-dia')),
        mm: +(gr.height * (vb.height / sr.height)).toFixed(2) }; })()`);
  };
  const crownSizes = [];
  for (const id of ['w_sii_plain', 'w_sii_dt', 'w_big_8mm']) crownSizes.push(await crownMm(id));
  check('the drawn crown follows its declared diameter',
    crownSizes.every((c) => Math.abs(c.mm - c.dia) < 0.3) &&
      crownSizes[0].mm < crownSizes[1].mm && crownSizes[1].mm < crownSizes[2].mm,
    crownSizes.map((c) => c.dia + '→' + c.mm).join(' '));
  /* The profile scales with the size rather than keeping 6 mm strokes on a 5 mm crown. */
  const bigOnion = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown]');
    return g.querySelector('line') ? Number(g.querySelector('line').getAttribute('stroke-width')) : 0; })()`);
  await click('#cards .card[data-id="w_onion_65"]');
  const midOnion = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown]');
    return g.querySelector('line') ? Number(g.querySelector('line').getAttribute('stroke-width')) : 0; })()`);
  check('the profile scales with the crown', bigOnion > midOnion && midOnion > 0,
    '8 mm ' + bigOnion + ' vs 6.5 mm ' + midOnion);
  await click('#cards .card[data-id="w_diamond_6"]');
  const crownSheet = await evaluate(`window.__buildSheet()`);
  check('the sheet has a crown section that names the shape',
    /<h2>Crown<\/h2>/.test(crownSheet) && /diamond — faceted to a ridge, dress style/.test(crownSheet),
    (crownSheet.match(/<h2>Crown<\/h2>.{0,0}/) ? 'section present' : 'missing'));

  /* An 8 mm crown on the 34 mm vintage case is a quarter of its width; the panel says so. */
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c34vintage"]');
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_big_8mm"]');
  const bigOnSmall = await evaluate(`(() => ({
    notes: document.querySelector('#fitnotes').textContent,
    drawn: (document.querySelector('.watchsvg [data-crown]') || { getAttribute: () => '' }).getAttribute('data-crown-dia')
  }))()`);
  check('an oversized crown is flagged in the fit panel, not blocked',
    /8\.0 mm crown on a Ø34 mm case is 24% of its width/.test(bigOnSmall.notes) && bigOnSmall.drawn === '8',
    (bigOnSmall.drawn === '8' ? 'crown still fitted · ' : 'crown dropped · ') + bigOnSmall.notes);
  const sizeSheet = await evaluate(`window.__buildSheet()`);
  check('the size note reaches the build sheet',
    /24% of its width/.test(sizeSheet), (sizeSheet.match(/An 8\.0 mm crown[^<]*/) || [''])[0]);
  await click('#cards .card[data-id="w_sii_dt"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c40diver"]');

  /* ---------------- one step back from a bench that was replaced ---------------- */

  /* A style, a library build and an opened file each take every part at once, and until now
   * the bench they took was kept nowhere. The toast offers the step back, and Ctrl+Z takes it. */
  const undoButton = `(() => { const btn = document.querySelector('#toast .toastbtn');
    return btn ? btn.textContent.trim() : ''; })()`;
  /* The toast fades in, and a fixed element still moving would take a mouse click a few pixels
   * off its button, so the click waits for it to settle. */
  const clickUndo = async () => {
    await sleep(320);
    await click('#toast .toastbtn');
  };

  await pickStyle('diver');
  await pickStyle('field');
  check('choosing a style offers one step back in the toast',
    (await evaluate(undoButton)) === 'Undo' &&
      (await evaluate(`window.__wsState.style`)) === 'field',
    (await evaluate(`document.querySelector('#toast').textContent`)).slice(-60));

  await clickUndo();
  const afterUndo = await evaluate(`(() => ({ style: window.__wsState.style,
    said: document.querySelector('#toast').textContent.trim(),
    btn: !!document.querySelector('#toast .toastbtn') }))()`);
  check('the step back puts the bench it replaced back',
    afterUndo.style === 'diver' && /before the Field style/.test(afterUndo.said) && !afterUndo.btn,
    afterUndo.style + ' · ' + afterUndo.said);

  await pickStyle('gmt');
  await evaluate(`(() => { if (document.activeElement) document.activeElement.blur(); return true; })()`);
  await press('z', 'KeyZ', 90, { modifiers: 2, text: 'z' });
  check('Ctrl+Z takes the same step back',
    (await evaluate(`window.__wsState.style`)) === 'diver',
    await evaluate(`window.__wsState.style`));

  /* The library and the file are the other two ways the bench moves without a prompt. */
  await pickStyle('diver');
  await typeInto('#designname', 'Undo A');
  await click('#designsavebtn');
  await click('#designcopybtn');
  const beforeLoad = await evaluate(`window.__wsState.project && window.__wsState.project.name`);
  await evaluate(`(() => { const rows = [...document.querySelectorAll('#designlist .designload')];
    const row = rows.find((b) => b.querySelector('.dname').textContent.trim() === 'Undo A');
    if (!row) return false; row.click(); return true; })()`);
  const loaded = await evaluate(`window.__wsState.project && window.__wsState.project.name`);
  const loadOffer = await evaluate(undoButton);
  await clickUndo();
  check('loading a library build can be stepped back, and the build on the bench goes back',
    loaded === 'Undo A' && loadOffer === 'Undo' &&
      (await evaluate(`window.__wsState.project && window.__wsState.project.name`)) === beforeLoad,
    beforeLoad + ' → ' + loaded + ' → ' +
      (await evaluate(`window.__wsState.project && window.__wsState.project.name`)));

  await pickStyle('daytona');
  await evaluate(`window.__undoTestFile = window.__buildFileText()`);
  await pickStyle('dress');
  await evaluate(`window.__openBuildText(window.__undoTestFile, 'Undo test.watchbuild')`);
  const openedStyle = await evaluate(`window.__wsState.style`);
  const fileOffer = await evaluate(undoButton);
  await clickUndo();
  check('opening a build file can be stepped back',
    openedStyle === 'daytona' && fileOffer === 'Undo' &&
      (await evaluate(`window.__wsState.style`)) === 'dress',
    'opened ' + openedStyle + ', back to ' + (await evaluate(`window.__wsState.style`)));
  check('the file goes with the open it came from, so the next save asks',
    (await evaluate(`window.__benchFile()`)) === '',
    'bench file: ' + (await evaluate(`window.__benchFile()`) || 'none'));

  /* ---------------- a build whose parts have left the catalogue ---------------- */

  /* A part this copy of the app no longer knows is dropped when a build opens, so the bench never
   * shows a broken layer — but a build that has drifted must not look like a different watch
   * without a word. The toast names the parts, and the library row says so before it is opened. */
  const drifted = JSON.stringify({
    format: 'watch-studio-build', version: 1, app: 'Watch Studio',
    savedAt: new Date().toISOString(), name: 'Drifted build',
    build: { style: 'diver', parts: { case: 'cs_gone', hands: 'h_gone' }, time: { h: 10, m: 10, s: 38 }, tools: false },
    dial: null, customParts: []
  });
  await evaluate(`window.__openBuildText(${JSON.stringify(drifted)})`);
  const driftSaid = await evaluate(`document.querySelector('#toast').textContent.trim()`);
  check('a build whose parts have left the catalogue names them when it opens',
    /2 parts in this build are no longer in the catalogue: case, hands\./.test(driftSaid),
    driftSaid.slice(-90));

  await evaluate(`(() => { window.__wsState.designs.push({ id: 'dg_drift', name: 'Drifted library build',
    savedAt: '', build: { style: 'diver', parts: { case: 'cs_gone' } } });
    window.__renderDesigns(); return true; })()`);
  const driftRow = await evaluate(`(() => { const rows = [...document.querySelectorAll('#designlist .designitem')];
    const row = rows.find((n) => (n.querySelector('.dname') || { textContent: '' }).textContent.trim() === 'Drifted library build');
    if (!row) return 'no row';
    const tag = row.querySelector('.dgone');
    return tag ? tag.textContent.trim() + ' | ' + tag.title : 'no marker'; })()`);
  check('a library build with a part the catalogue has lost is marked in the list',
    driftRow === '1 gone | 1 part is no longer in the catalogue: case', driftRow);

  await evaluate(`(() => { const rows = [...document.querySelectorAll('#designlist .designload')];
    const row = rows.find((n) => n.querySelector('.dname').textContent.trim() === 'Drifted library build');
    if (row) row.click(); return !!row; })()`);
  await sleep(400);
  const loadDriftSaid = await evaluate(`document.querySelector('#toast').textContent.trim()`);
  check('loading that build from the library says the part is gone too',
    /1 part in this build is no longer in the catalogue: case\./.test(loadDriftSaid),
    loadDriftSaid.slice(-90));

  /* ---------------- a price rechecked against the supplier ---------------- */

  /* The catalogue is shipped data; a recheck is the user's own note over it, and every price
   * the app reads must follow it: the row, the total and the date line under the list. */
  await pickStyle('diver');
  const numberIn = (text) => parseFloat(String(text).replace(/[^0-9.]/g, ''));
  const totalBefore = await evaluate(`document.getElementById('total').textContent.trim()`);
  const checkId = await evaluate(`(() => { const btn = document.querySelector('#bombody [data-recheck]');
    return btn ? btn.getAttribute('data-recheck') : ''; })()`);
  const priceBefore = await evaluate(`(() => { const row = [...document.querySelectorAll('#bombody .bomrow')]
    .find((r) => r.querySelector('[data-recheck]'));
    return row ? row.querySelectorAll('.r')[0].textContent.trim() : ''; })()`);

  await click(`#bombody [data-recheck="${checkId}"]`);
  const dialogUp = await evaluate(`!document.getElementById('pricecheck').hidden`);
  await evaluate(`(() => {
    const set = (field, value) => {
      const node = document.querySelector('#pricecheck [data-field="' + field + '"]');
      if (node) node.value = value;
    };
    set('xprice', '99.50'); set('xsupplier', 'Esslinger'); set('xchecked', '2026-01-05');
    return true; })()`);
  await click('#xsave');
  const rechecked = await evaluate(`(() => { const id = ${JSON.stringify(checkId)};
    const rows = [...document.querySelectorAll('#bombody .bomrow')];
    const row = rows.find((r) => r.querySelector('[data-recheck]') &&
      r.querySelector('[data-recheck]').getAttribute('data-recheck') === id);
    return { stored: window.__wsState.priceChecks[id] || null,
      price: row ? row.querySelectorAll('.r')[0].textContent.trim() : '',
      title: row ? row.querySelectorAll('.r')[0].title : '',
      note: document.getElementById('pricedate').textContent,
      total: document.getElementById('total').textContent.trim(),
      open: !document.getElementById('pricecheck').hidden }; })()`);
  check('a price rechecked in the app is saved on the part and shown in its row',
    dialogUp && !rechecked.open && !!rechecked.stored &&
      rechecked.stored.price === 99.5 && rechecked.stored.supplier === 'Esslinger' &&
      rechecked.stored.checked === '2026-01-05' && rechecked.price === '$99.50' &&
      /rechecked by you 5 January 2026/.test(rechecked.title),
    rechecked.price + ' · ' + (rechecked.title || 'no title'));
  check('the total moves by the difference, and the date line counts your own check',
    Math.abs(numberIn(rechecked.total) - (numberIn(totalBefore) + 99.5 - numberIn(priceBefore))) < 0.005 &&
      /1 of these you checked yourself\./.test(rechecked.note) &&
      /checked 5 January 2026/.test(rechecked.note),
    totalBefore + ' → ' + rechecked.total + ' · ' + rechecked.note.slice(0, 80));

  /* The sheet is where the number is spent, so it reads the same note. */
  const sheetAfterRecheck = await evaluate(`window.__buildSheet()`);
  check('the rechecked price reaches the build sheet',
    sheetAfterRecheck.indexOf('99.50') !== -1 && /5 January 2026/.test(sheetAfterRecheck),
    (sheetAfterRecheck.match(/\$99\.50/g) || []).length + ' line(s) at $99.50');

  await click(`#bombody [data-recheck="${checkId}"]`);
  await evaluate(`document.querySelector('#pricecheck [data-field="xprice"]').value = '0'`);
  await click('#xsave');
  const refused = await evaluate(`(() => ({ open: !document.getElementById('pricecheck').hidden,
    said: document.querySelector('#toast').textContent.trim(),
    price: (window.__wsState.priceChecks[${JSON.stringify(checkId)}] || {}).price }))()`);
  check('a price of zero is refused and the note is left as it stood',
    refused.open && /above zero/.test(refused.said) && refused.price === 99.5, refused.said);
  await click('#xcancel');

  await click(`#bombody [data-recheck="${checkId}"]`);
  await click('#xreset');
  const catalogueAgain = await evaluate(`(() => ({ stored: window.__wsState.priceChecks[${JSON.stringify(checkId)}] || null,
    note: document.getElementById('pricedate').textContent,
    total: document.getElementById('total').textContent.trim() }))()`);
  check('going back to the catalogue drops the note and the price it made',
    catalogueAgain.stored === null && !/you checked yourself/.test(catalogueAgain.note) &&
      catalogueAgain.total === totalBefore,
    catalogueAgain.total + ' · ' + catalogueAgain.note.slice(0, 60));

  /* Look up a price on AliExpress: the dialog searches for the part by name (the main process
   * answers a fixture list in a check run), shows the prices it found, and a click fills the
   * price, the supplier and today's date ready for Save. */
  const todayIso = (() => { const d = new Date(); const two = (n) => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); })();
  await click(`#bombody [data-recheck="${checkId}"]`);
  const lookupStart = await evaluate(`(() => {
    const q = document.querySelector('#pricecheck [data-field="xquery"]');
    const btn = document.querySelector('#pricecheck [data-field="xlookup"]');
    const row = [...document.querySelectorAll('#bombody .bomrow')]
      .find((r) => r.querySelector('[data-recheck]') && r.querySelector('[data-recheck]').getAttribute('data-recheck') === ${JSON.stringify(checkId)});
    const part = row ? row.querySelectorAll('span')[1].firstChild.textContent.trim() : '';
    return { open: !document.getElementById('pricecheck').hidden, query: q ? q.value : '',
      part: part, button: btn ? btn.textContent.trim() : '' }; })()`);
  await click('#pricecheck [data-field="xlookup"]');
  let lookupListed = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    lookupListed = await evaluate(`(() => { const rows = [...document.querySelectorAll('#xresults [data-pick]')];
      if (!rows.length) return null;
      return { count: rows.length,
        prices: rows.map((r) => r.querySelector('.xrprice').textContent.trim()),
        titles: rows.map((r) => r.querySelector('.xrtitle').textContent.trim()),
        note: document.querySelector('#pricecheck [data-field="xlookupnote"]').textContent.trim() }; })()`);
    if (lookupListed) break;
    await sleep(150);
  }
  check('Look up on AliExpress searches for the part and lists the prices it found',
    lookupStart.open && lookupStart.query === lookupStart.part && /AliExpress/.test(lookupStart.button) &&
      !!lookupListed && lookupListed.count === 2 && lookupListed.prices.join(' ') === '$42.50 $39.00' &&
      /2 listings from AliExpress/.test(lookupListed.note),
    lookupStart.query + ' → ' + (lookupListed ? lookupListed.prices.join(' ') : 'no results'));

  await click('#xresults [data-pick="1"]');
  const lookupPicked = await evaluate(`(() => ({ price: document.querySelector('#pricecheck [data-field="xprice"]').value,
    supplier: document.querySelector('#pricecheck [data-field="xsupplier"]').value,
    checked: document.querySelector('#pricecheck [data-field="xchecked"]').value,
    on: [...document.querySelectorAll('#xresults [data-pick]')].filter((b) => b.classList.contains('on')).map((b) => b.getAttribute('data-pick')).join(','),
    note: document.querySelector('#pricecheck [data-field="xlookupnote"]').textContent.trim() }))()`);
  check('a picked listing fills the price, the supplier and today\'s date',
    lookupPicked.price === '39.00' && lookupPicked.supplier === 'AliExpress' &&
      lookupPicked.checked === todayIso && lookupPicked.on === '1' && /39\.00/.test(lookupPicked.note),
    lookupPicked.price + ' · ' + lookupPicked.supplier + ' · ' + lookupPicked.checked + ' · on ' + lookupPicked.on);

  await click('#xsave');
  const lookupSaved = await evaluate(`(() => { const saved = window.__wsState.priceChecks[${JSON.stringify(checkId)}] || null;
    const row = [...document.querySelectorAll('#bombody .bomrow')]
      .find((r) => r.querySelector('[data-recheck]') && r.querySelector('[data-recheck]').getAttribute('data-recheck') === ${JSON.stringify(checkId)});
    return { saved: saved, price: row ? row.querySelectorAll('.r')[0].textContent.trim() : '',
      open: !document.getElementById('pricecheck').hidden }; })()`);
  check('saving a picked price updates the recheck and the parts list row',
    !lookupSaved.open && !!lookupSaved.saved && lookupSaved.saved.price === 39 &&
      lookupSaved.saved.supplier === 'AliExpress' && lookupSaved.saved.checked === todayIso &&
      lookupSaved.price === '$39.00',
    lookupSaved.price + ' · ' + JSON.stringify(lookupSaved.saved));
  await click(`#bombody [data-recheck="${checkId}"]`);
  await click('#xreset');

  /* A note that is not a price, a supplier and a day cannot make the total lie: the validation
   * a save read at startup goes through drops it. */
  await evaluate(`(() => { window.__badSave = JSON.parse(JSON.stringify(window.__wsState));
    window.__badSave.priceChecks = { d_black_sun: { price: 0, supplier: '', checked: 'soon' } }; })()`);
  const badAdopted = await evaluate(`window.__restoreBackupText(JSON.stringify(window.__badSave))`);
  const afterBad = await evaluate(`Object.keys(window.__wsState.priceChecks).length`);
  check('a price note missing its price, supplier or day is dropped, not used',
    badAdopted === true && afterBad === 0, afterBad + ' note(s) kept');

  /* ---------------- an error in the page, and the report ---------------- */

  /* An error nothing caught: a timer that throws reaches window.onerror exactly as a broken
   * click handler does, and the log beside this profile's build is where it has to land. */
  await evaluate(`setTimeout(function () { throw new Error('ws-check-page-error'); }, 0)`);
  let logged = '';
  for (let attempt = 0; attempt < 40 && logged.indexOf('ws-check-page-error') === -1; attempt++) {
    await sleep(150);
    try { logged = fs.readFileSync(path.join(profile, 'crash.log'), 'utf8'); } catch (error) { logged = ''; }
  }
  check('an error in the page is written to the log beside the build',
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} {2}renderer {2}Error: ws-check-page-error/m.test(logged),
    logged.split('\n')[0] || 'no log');

  /* Help → Copy a report, through the same call the menu makes. A check run gets the text back
   * instead of the clipboard, so the user's clipboard is never replaced by a test. */
  const report = (await evaluate(`window.__report()`)) || {};
  const text = report.text || '';
  check('Help → Copy a report carries the version, the PC and the runtime',
    /^Watch Studio report$/m.test(text) && /^Version: \d+\.\d+\.\d+-beta\.\d+$/m.test(text) &&
      /^Windows: /m.test(text) && /^Runtime: Electron 45\./m.test(text),
    text.split('\n').slice(0, 3).join(' | ') || 'no report');
  check('the report names the parts on the bench and the error just logged',
    /^Parts:$/m.test(text) && /^ {2}Movement: /m.test(text) && /^ {2}Case: /m.test(text) &&
      /^Last error: .*ws-check-page-error$/m.test(text),
    (text.match(/^ {2}Case: .*$/m) || [])[0] || 'no case line');
  check('the report carries no link from a supplier listing, and says where the log is',
    !/https?:\/\//.test(text) && /^Log: .*crash\.log$/m.test(text),
    (text.match(/^Log: .*$/m) || [])[0] || 'no log line');

  /* The main process keeps the bench and the parts, so a report is answered with nothing sent
   * from the page — which is the only thing that can happen with a blank window. */
  const keptReport = (await evaluate(`window.desktop.copyReport({})`)) || {};
  check('a report is made from what the main process kept, with nothing sent from the page',
    /^Bench: /m.test(keptReport.text || '') && /^Parts:$/m.test(keptReport.text || '') &&
      /^ {2}Case: .*\$/m.test(keptReport.text || ''),
    (keptReport.text || '').match(/^ {2}Case: .*$/m) ? (keptReport.text || '').match(/^ {2}Case: .*$/m)[0]
      : 'no case line');

  /* An uncaught exception in the main process: it must be written as the main process's own,
   * and the app must still answer afterwards instead of quietly carrying on. A check run has
   * nobody to answer the error box, so only the log can be read here. */
  await evaluate(`window.desktop.testThrow()`);
  let mainLog = '';
  for (let attempt = 0; attempt < 40 && mainLog.indexOf('main process check error') === -1; attempt++) {
    await sleep(150);
    try { mainLog = fs.readFileSync(path.join(profile, 'crash.log'), 'utf8'); } catch (error) { mainLog = ''; }
  }
  const stillUp = await evaluate(`1 + 1`);
  check('an error in the main process is written as its own, and the app goes on answering',
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} {2}main {2}Error: main process check error/m.test(mainLog) &&
      stillUp === 2,
    (mainLog.match(/main {2}Error: .*/) || ['no main log line'])[0]);
  const afterCrash = (await evaluate(`window.__report()`)) || {};
  check('the report made after that error names it as the last one',
    /^Last error: Error: main process check error$/m.test(afterCrash.text || ''),
    (afterCrash.text || '').match(/^Last error: .*$/m) ? (afterCrash.text || '').match(/^Last error: .*$/m)[0]
      : 'no error line');
  /* ---------------- the fit check says what changed, for a screen reader ---------------- */

  /* The notes are redrawn whole on every change, so the panel is not a live region and a blocked
   * build passed in silence for anyone not looking at it. A hidden sentence beside the notes is
   * the announcement; the words it may use are the fit suite's, so this holds the wiring. */
  const fitsay = () => evaluate(`document.getElementById('fitsay').textContent`);
  const live = await evaluate(`(() => {
    const n = document.getElementById('fitsay');
    const s = getComputedStyle(n);
    return { role: n.getAttribute('role'), live: n.getAttribute('aria-live'),
      atomic: n.getAttribute('aria-atomic'), width: s.width, height: s.height,
      clip: s.clipPath || s.clip || '', notes: document.getElementById('fitnotes').getAttribute('aria-live') };
  })()`);
  check('the fit panel carries a polite live region that is not drawn on screen',
    live.role === 'status' && live.live === 'polite' && live.atomic === 'true' &&
      live.width === '1px' && live.height === '1px' && /inset\(50%\)/.test(live.clip),
    JSON.stringify(live));
  check('the notes are not themselves a live region, so the list is not read out on every change',
    live.notes === null, live.notes);

  /* The VH31 build, which this suite already knows opens with nothing to report. */
  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="vh31"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36quartz"]');
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_qt_black"]');
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_vh31_baton"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_flat30"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_18"]');
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_plain"]');
  check('a clean bench is announced in one sentence',
    (await fitsay()) === 'Fit check: everything on the bench fits.', await fitsay());

  /* A calibre change drops the dial and the hands: two blocks, and the sentence says which. */
  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="r515"]');
  check('a change that leaves parts out is announced with how many and why',
    /^Fit check: 2 parts block the build\. Dial not chosen yet\.$/.test(await fitsay()), await fitsay());

  /* And a warning is a check, not a block: the clearance warning the suite already knows. */
  await click('#cards .card[data-id="m9015"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c39miyota"]');
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_miyota_blue"]');
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_miyota"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_306"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_black"]');
  const panelReason = await evaluate(`(document.querySelector('#fitnotes .note.block, #fitnotes .note.warn')
    || {}).textContent || ''`);
  check('the hand stack is announced as the stack, naming the panel\'s own first reason',
    /^Fit check: the hand stack needs a check\. /.test(await fitsay()) &&
      !!panelReason && (await fitsay()).slice(-panelReason.length) === panelReason,
    await fitsay() + ' | panel: ' + panelReason);

  /* ---------------- two builds, side by side ---------------- */

  /* Choosing between two specs is the decision a build asks for, so the library shows them side
   * by side. The view is read-only: the bench, the library and the total must be exactly as they
   * were after it opens, changes and closes. */
  const designsBefore = await evaluate(`JSON.stringify({ designs: window.__wsState.designs,
    project: window.__wsState.project })`);

  /* Two builds with known prices: the VH31 build the suite already knows ($152.00), and the same
   * bench after a calibre change, which leaves the dial and the hands out. */
  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="vh31"]');
  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36quartz"]');
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-id="d_qt_black"]');
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_vh31_baton"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_flat30"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_18"]');
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_plain"]');
  await typeInto('#designname', 'Cmp clean');
  await click('#designsavebtn');
  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="r515"]');
  await click('#designcopybtn');
  await typeInto('#designname', 'Cmp blocked');
  await click('#designsavebtn');
  const libraryNow = await evaluate(`JSON.stringify({ count: window.__wsState.designs.length,
    total: document.getElementById('total').textContent.trim() })`);

  await click('#designcomparebtn');
  const pickers = await evaluate(`(() => {
    const names = (sel) => [...document.querySelectorAll(sel + ' option')].map((o) => o.textContent.trim());
    return { open: !document.getElementById('compare').hidden, a: names('#cmpa'), b: names('#cmpb'),
      primary: document.querySelectorAll('#compare .primary').length };
  })()`);
  check('the comparison opens with both pickers listing the library',
    pickers.open && pickers.a.length === JSON.parse(libraryNow).count &&
      pickers.a.includes('Cmp clean') && pickers.b.includes('Cmp blocked'),
    pickers.a.join(', '));
  check('the comparison has nothing that changes a build', pickers.primary === 0);

  await evaluate(`(() => {
    const pick = (sel, name) => {
      const s = document.querySelector(sel);
      const opt = [...s.options].find((o) => o.textContent.trim() === name);
      s.value = opt.value;
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return opt.value;
    };
    window.__cmpIds = { a: pick('#cmpa', 'Cmp clean'), b: pick('#cmpb', 'Cmp blocked') };
    return true;
  })()`);
  await sleep(200);

  const side = await evaluate(`(() => {
    const ids = window.__cmpIds;
    const total = (id) => {
      const d = window.__wsState.designs.find((x) => x.id === id);
      const s = { style: d.build.style, tools: !!d.build.tools };
      CATEGORIES.forEach((c) => { s[c.key] = partOf(d.build.parts || {}, c.key) ? d.build.parts[c.key] : null; });
      return money(pricedList(s, d.build.tools).total);
    };
    const rows = [...document.querySelectorAll('#cmbody tbody tr')];
    const cells = (n) => (rows[n] ? [...rows[n].querySelectorAll('td')].map((td) => td.textContent.trim()) : []);
    return {
      heads: [...document.querySelectorAll('#cmbody thead th')].map((th) => th.textContent.trim()),
      labels: [...document.querySelectorAll('#cmbody tbody th')].map((th) => th.textContent.trim()),
      total: cells(0), parts: cells(2), fit: cells(3), notes: cells(4), cats: CATEGORIES.length,
      expected: { a: total(ids.a), b: total(ids.b) }
    };
  })()`);
  check('the two builds are named over their own columns',
    side.heads[1] === 'Cmp clean' && side.heads[2] === 'Cmp blocked', side.heads.join(' | '));
  check('each column carries that build\'s own total',
    side.total[0] === side.expected.a && side.total[1] === side.expected.b,
    side.total.join(' | ') + ' (engine: ' + side.expected.a + ' | ' + side.expected.b + ')');
  check('the fit of each build is compared in words',
    side.fit[0] === 'Nothing to fix — everything fits.' &&
      side.fit[1] === '2 parts block the build.',
    side.fit.join(' | '));
  check('the parts that block a build are named beside it',
    /Dial not chosen yet\./.test(side.notes[1]) && side.notes[0] === '—',
    side.notes.join(' | '));
  check('the comparison counts the parts each build has chosen',
    side.parts[0] === '7 of ' + side.cats && side.parts[1] === '5 of ' + side.cats,
    side.parts.join(' | ') + ' of ' + side.cats);

  await press('Escape', 'Escape', 27);
  const afterCompare = await evaluate(`JSON.stringify({ open: !document.getElementById('compare').hidden,
    count: window.__wsState.designs.length, total: document.getElementById('total').textContent.trim() })`);
  check('Escape closes the comparison, and neither the bench nor the library moved',
    JSON.parse(afterCompare).open === false &&
      JSON.parse(afterCompare).count === JSON.parse(libraryNow).count &&
      JSON.parse(afterCompare).total === JSON.parse(libraryNow).total,
    afterCompare);

  /* The library and the bench's own entry go back the way the checks after this one expect. */
  await evaluate(`(() => {
    const back = ${designsBefore};
    window.__wsState.designs = back.designs;
    window.__wsState.project = back.project;
    window.__renderDesigns();
    return true;
  })()`);

  /* ---------------- the dial cap ---------------- */

  /* The dial library holds eight. The Dial tab says where it stands at every size, and a build
   * whose artwork does not fit offers the one way to keep it: replace a saved dial with it. */
  const dialsBefore = await evaluate(`JSON.stringify({
    library: window.__wsState.library, dial: window.__wsState.dial })`);
  /* The tray is left on the tab it was on: the checks after this one go straight to their cards. */
  const tabBefore = await evaluate(`(() => { const t = document.querySelector('.tab.on');
    return t ? t.getAttribute('data-tab') : 'dial'; })()`);
  await evaluate(`(() => {
    window.__wsState.library = [];
    window.__wsState.dial = null;
    window.__renderDesigns();
    return true;
  })()`);
  await click('.tab[data-tab="dial"]');
  const emptyCap = await dialCap();
  const emptyLine = await evaluate(`(() => { const n = document.querySelector('.libstrip .libempty');
    return n ? n.textContent.trim() : 'none'; })()`);
  check('the Dial tab counts the saved dials even when there are none',
    emptyCap === '0 of 8' && /None saved yet/.test(emptyLine), emptyCap + ' · ' + emptyLine);

  const eight = [];
  for (let n = 1; n <= 8; n += 1) eight.push({ id: 'cd_cap' + n, design: { name: 'Cap dial ' + n } });
  await evaluate(`(() => {
    window.__wsState.library = ${JSON.stringify(eight)};
    window.__syncLibraryDials();
    window.__renderDesigns();
    return true;
  })()`);
  await click('.tab[data-tab="dial"]');
  const fullCap = await dialCap();
  check('a full dial library says so beside the count', fullCap === '8 of 8 — full', fullCap);

  const ninth = JSON.parse(buildFileText);
  ninth.dial = Object.assign({}, ninth.dial, { name: 'Ninth dial', color: '#123456' });
  const offered = await evaluate(`window.__openBuildText(
    ${JSON.stringify(JSON.stringify(ninth))}, 'Ninth.watchbuild')`);
  const offeredToast = await evaluate(`document.getElementById('toast').textContent.trim()`);
  const offeredLabels = await evaluate(`[...document.querySelectorAll('#toast .toastbtn')]
    .map((b) => b.textContent.trim())`);
  check('a build whose artwork does not fit offers to replace a dial',
    offered === true && /dial library is full/.test(offeredToast) &&
      offeredLabels.indexOf('Undo') !== -1 && offeredLabels.indexOf('Replace a dial…') !== -1,
    offeredLabels.join(' / ') || 'no buttons');

  await evaluate(`(() => { const btn = [...document.querySelectorAll('#toast .toastbtn')]
    .find((b) => b.textContent.trim() === 'Replace a dial…');
    if (btn) btn.click();
    return !!btn; })()`);
  await sleep(250);
  check('the offer opens one chooser, with every saved dial in it',
    (await evaluate(`document.getElementById('dialreplace').hidden`)) === false &&
      (await evaluate(`document.querySelectorAll('#rccontrols [data-rc]').length`)) === 8,
    await evaluate(`document.querySelectorAll('#rccontrols [data-rc]').length`));

  await evaluate(`document.querySelector('#rccontrols [data-rc="cd_cap3"]').click()`);
  await sleep(300);
  const replaced = await evaluate(`({
    hidden: document.getElementById('dialreplace').hidden,
    dial: window.__wsState.dial,
    count: window.__wsState.library.length,
    name: window.__wsState.library[2].design.name,
    color: window.__wsState.library[2].design.color,
    toast: document.getElementById('toast').textContent.trim()
  })`);
  check('replacing a dial keeps eight and puts the new design there',
    replaced.hidden === true && replaced.count === 8 && replaced.dial === 'cd_cap3' &&
      replaced.name === 'Ninth dial' && replaced.color === '#123456',
    replaced.name + ' · ' + replaced.count + ' dials');
  check('the toast names the dial it replaced',
    replaced.toast === 'Replaced “Cap dial 3” with “Ninth dial” and fitted it.', replaced.toast);

  /* The bench and the library go back the way the checks after this one expect them. */
  await evaluate(`(() => {
    const back = ${dialsBefore};
    window.__wsState.library = back.library;
    window.__wsState.dial = back.dial;
    window.__syncLibraryDials();
    window.__renderDesigns();
    return true;
  })()`);
  await click(`.tab[data-tab="${tabBefore}"]`);
  await sleep(200);

  /* ---------------- the hop the save takes ---------------- */

  /* Every change crosses from the page to the main process before anything is written, and at
   * the caps the state travels whole: eight dials with artwork, forty builds. The main suite
   * times the stringify and the write of that state; the send is the part only a real window
   * has, so it is timed here, through the real bridge, against the same `buildState()` and the
   * `hopMs` budget. The state goes to a handler that counts it and drops it, so what is timed
   * is the hop itself and not the write behind it. */
  const heavy = buildState({});
  const heavyText = JSON.stringify(heavy);
  const heavyBytes = Buffer.byteLength(heavyText, 'utf8');
  const heavyDials = heavy.library.length;
  const pageBytes = await evaluate(`(() => {
    window.__heavyState = JSON.parse(${JSON.stringify(heavyText)});
    return JSON.stringify(window.__heavyState).length;
  })()`);
  check('the state a hop is timed with is the one the save measurement builds',
    pageBytes === heavyBytes, pageBytes + ' of ' + heavyBytes + ' bytes');

  const HOP_RUNS = 5;
  const hops = [];
  let arrived = null;
  for (let attempt = 0; attempt < HOP_RUNS; attempt++) {
    const run = await evaluate(`(() => { const t0 = performance.now();
      return window.desktop.probeState(window.__heavyState)
        .then((got) => ({ ms: performance.now() - t0, got: got })); })()`);
    hops.push(run.ms);
    arrived = run.got;
  }
  hops.sort((a, b) => a - b);
  const hopMs = hops[Math.floor(hops.length / 2)];
  check('the whole state arrives on the main side of the hop, artwork included',
    !!arrived && arrived.ok === true && arrived.dials === heavyDials && arrived.artwork > 0,
    arrived && arrived.ok ? arrived.dials + ' dials, ' + arrived.artwork + ' bytes of artwork' : 'nothing arrived');
  check('a save at the caps crosses to the main process within budget',
    hopMs <= SAVE_BUDGET.hopMs,
    hopMs.toFixed(0) + ' ms to cross, budget ' + SAVE_BUDGET.hopMs + ' ms · ' +
      hops.map((ms) => ms.toFixed(0)).join(', ') + ' ms');

  /* The hop is not the save: the state the page sends is then written whole, and the file on
   * disk holds every byte of it. */
  await evaluate(`window.desktop.saveState(window.__heavyState)`);
  const flushed = await evaluate(`window.desktop.flushState()`);
  let heavyOnDisk = 0;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { heavyOnDisk = fs.statSync(path.join(profile, 'build-state.json')).size; }
    catch (error) { heavyOnDisk = 0; }
    if (heavyOnDisk === heavyBytes) break;
    await sleep(100);
  }
  check('a state that big is written whole once it has crossed',
    flushed === true && heavyOnDisk === heavyBytes,
    heavyOnDisk + ' of ' + heavyBytes + ' bytes on disk');

  /* The checks after this one start from a small save, not a 7 MB one. */
  await evaluate(`(() => { delete window.__heavyState;
    return window.desktop.saveState(window.__wsState); })()`);
  await evaluate(`window.desktop.flushState()`);

  /* ---------------- a case is drawn in the finish it names ---------------- */

  /* The finished cases exist so a maker can tell them apart at a glance; if the drawing painted
   * every case with the steel gradient, the name would be the only difference. One card each for
   * the tones an NH35 build can take, then the paints themselves, which are in the drawing for
   * every finish the catalogue lists whatever case is on the bench. The name of each tone is
   * read from `CASE_FINISHES` in the page, not written here, so this check compares the two
   * lists instead of a third copy of the gradient ids. */
  const finishTones = new Map((await evaluate(`(() => CASE_FINISHES.map((f) => f.id + '=' + f.tone))()`))
    .map((pair) => pair.split('=')));
  await click('.tab[data-tab="case"]');
  const casePaint = async (id) => {
    await click('#cards .card[data-id="' + id + '"]');
    return evaluate(`(() => { const g = document.querySelector('.watchsvg [data-case]');
      if (!g) return 'none';
      const shapes = [...g.querySelectorAll('path,rect,circle')];
      return g.getAttribute('data-finish') + ':' +
        (shapes.length ? shapes[0].getAttribute('fill') : 'none'); })()`);
  };
  const inTone = (finish) => finish + ':url(#' + finishTones.get(finish) + ')';
  const pvdCase = await casePaint('c42pilot');
  check('a black PVD case is drawn in its own tone', pvdCase === inTone('black-pvd'), pvdCase);
  const brushedCase = await casePaint('c34field');
  check('a brushed case is drawn in its own tone', brushedCase === inTone('brushed'), brushedCase);
  const roseCase = await casePaint('c38dress_slim');
  check('a rose gold case is drawn in its own tone', roseCase === inTone('rose-gold'), roseCase);
  const steelCase = await casePaint('c40field_steel');
  check('a plain steel case keeps the steel tone', steelCase === inTone('steel'), steelCase);
  const unpainted = await evaluate(`(() => { const svg = document.querySelector('.watchsvg');
    return CASE_FINISHES.map((f) => f.tone)
      .filter((tone) => !svg.querySelector('linearGradient[id="' + tone + '"]')); })()`);
  const tonesUsed = [...finishTones.values()];
  check('the drawing carries a paint for every finish the catalogue lists, and one each',
    unpainted.length === 0 && tonesUsed.length > 0 && new Set(tonesUsed).size === tonesUsed.length,
    unpainted.length ? unpainted.join(',') : tonesUsed.length + ' tones');

  /* A bare case shows a front frame, and that frame is the case's own metal, not steel: a plain
   * frame painted in steel put a bright silver band on a black PVD, titanium or rose gold watch.
   * Each case is fitted with no insert and the frame's paint read back three ways: it is the
   * case's own finish, it is the paint the body is drawn with, and it is the tone that finish's
   * row names, so a frame painted in the finish's place and a case painted in another tone both
   * fail. Two square cases are in the list — a steel one and a black PVD one: their bare frame is
   * a rounded-square path, so the outline read back must be a square and not the ring a round case
   * draws, and the PVD one is what holds the square frame's colour, since a square case painted
   * by habit in steel reads exactly like the steel one. */
  const bareFrame = async (id) => {
    await click('.tab[data-tab="case"]');
    await click('#cards .card[data-id="' + id + '"]');
    await click('.tab[data-tab="bezel"]');
    await click('#cards .card[data-id=""]');
    return evaluate(`(() => { const shape = (g) => { const s = g.querySelector('path,rect,circle');
      if (!s) return 'none';
      /* the ring is drawn with arcs only; a rounded square has straight edges */
      const d = s.tagName.toLowerCase() === 'path' ? (s.getAttribute('d') || '') : '';
      return d.indexOf('L') >= 0 ? 'square' : 'round'; };
      const paint = (g) => { const s = g.querySelector('path,rect,circle');
      return s ? s.getAttribute('fill') : 'none'; };
      const cs = document.querySelector('.watchsvg [data-case]');
      const fr = document.querySelector('.watchsvg [data-frame="case"]');
      if (!cs || !fr) return 'no frame';
      const finish = cs.getAttribute('data-finish');
      const row = CASE_FINISHES.find((f) => f.id === finish);
      const tone = row ? 'url(#' + row.tone + ')' : 'no tone';
      return finish + ':' + paint(cs) + ':' + paint(fr) + ':' + shape(fr) + ':' + tone; })()`);
  };
  for (const [id, outline] of [['c42pilot', 'round'], ['c40titanium', 'round'],
    ['c38dress_slim', 'round'], ['c40diver', 'round'], ['c38square', 'square'],
    ['c38square_pvd', 'square']]) {
    const bare = await bareFrame(id);
    const bits = bare.split(':');
    const same = bits.length === 5 && bits[1] === bits[2] && bits[2] === bits[4] &&
      bits[1].indexOf('url(#') === 0 && bits[3] === outline;
    check('a bare case draws its front frame in the finish of the case (' + id + ')', same, bare);
  }

}

/* A `.watchbuild` opened from Explorer. When the app is not running the path arrives as an
 * argument; when it is running, the second copy quits and the running window takes the file.
 * Both are the path a tester's double-click takes. */
async function openByArgument(profile) {
  const dir = fs.mkdtempSync(path.join(profile, 'arg-'));
  const write = (name) => {
    const file = path.join(dir, name.replace(/\s+/g, '-') + '.watchbuild');
    fs.writeFileSync(file, JSON.stringify({
      format: 'watch-studio-build', version: 1, app: 'Watch Studio',
      savedAt: new Date().toISOString(), name,
      build: {
        style: 'daytona',
        parts: { movement: 'vk63', case: 'c39daytona', hands: 'h_chrono_gold' },
        time: { h: 3, m: 7, s: 12 }, tools: false
      },
      dial: null, customParts: []
    }, null, 2), 'utf8');
    return file;
  };

  const child = launch(profile, undefined, [write('Arg Build')]);
  let cdp = null;
  let second = null;
  try {
    cdp = await attach(PORT);
    let named = '';
    for (let attempt = 0; attempt < 80 && named !== 'Arg Build'; attempt++) {
      await sleep(250);
      named = await cdp.evaluate(`document.getElementById('designname').value`);
    }
    check('a .watchbuild double-clicked in Explorer opens on the bench at startup',
      named === 'Arg Build' && (await cdp.evaluate(`window.__wsState.project`)) === null,
      named || 'none');
    check('the file it was opened from is the file Ctrl+S saves to',
      (await cdp.evaluate(`window.__benchFile()`)) === 'Arg-Build.watchbuild',
      await cdp.evaluate(`window.__benchFile()`));

    /* A second double-click while the app runs: the new copy quits and this window takes the
     * file, so a double-click never leaves two windows on one build. */
    second = launch(profile, PORT + 1, [write('Second Build')]);
    let secondNamed = '';
    for (let attempt = 0; attempt < 80 && secondNamed !== 'Second Build'; attempt++) {
      await sleep(250);
      secondNamed = await cdp.evaluate(`document.getElementById('designname').value`);
    }
    check('a build opened while the app is running replaces the bench in the same window',
      secondNamed === 'Second Build', secondNamed || 'none');
  } finally {
    if (cdp) cdp.close();
    stop(second);
    stop(child);
    await sleep(500);
  }
}

/* A `.watchlib` opened from Explorer. A double-click is an argument when the app is not running
 * and a second launch when it is; both merge into the library, which is what the Import button
 * does, so the toast is the one an import gives and the bench does not move. */
async function openLibraryByArgument(profile) {
  const dir = fs.mkdtempSync(path.join(profile, 'libarg-'));
  const write = (name, second) => {
    const file = path.join(dir, name.replace(/\s+/g, '-') + '.watchlib');
    fs.writeFileSync(file, JSON.stringify({
      format: 'watch-studio-library', version: 1, app: 'Watch Studio',
      savedAt: new Date().toISOString(),
      designs: [{
        id: 'wd_' + name.replace(/\W+/g, '_').toLowerCase(),
        name: name,
        savedAt: new Date().toISOString(),
        build: {
          style: 'daytona',
          parts: { movement: 'vk63', case: 'c39daytona', hands: 'h_chrono_gold' },
          time: { h: 3, m: 7, s: second ? 13 : 12 }, tools: false
        }
      }],
      library: [], customParts: [], priceChecks: {}
    }, null, 2), 'utf8');
    return file;
  };
  const junk = path.join(dir, 'Not-a-library.watchlib');
  fs.writeFileSync(junk, '{"format":"watch-studio-build"}', 'utf8');

  const child = launch(profile, undefined, [write('Arg Library')]);
  let cdp = null;
  let second = null;
  let third = null;
  try {
    cdp = await attach(PORT);
    const names = () => cdp.evaluate(`window.__wsState.designs.map((d) => d.name).join(', ')`);
    let listed = '';
    for (let attempt = 0; attempt < 80 && listed.indexOf('Arg Library') === -1; attempt++) {
      await sleep(250);
      listed = await names();
    }
    const startToast = await cdp.evaluate(`document.getElementById('toast').textContent.trim()`);
    check('a .watchlib double-clicked in Explorer is merged when the app starts',
      listed.indexOf('Arg Library') !== -1 && startToast === 'Imported 1 build.',
      (listed || 'none') + ' — ' + startToast);

    /* A second double-click while the app runs: the new copy quits and this window merges it,
     * so the first library is still there. */
    second = launch(profile, PORT + 1, [write('Second Library', true)]);
    let both = '';
    for (let attempt = 0; attempt < 80 && both.indexOf('Second Library') === -1; attempt++) {
      await sleep(250);
      both = await names();
    }
    check('a library opened while the app is running is merged into the same window',
      both.indexOf('Arg Library') !== -1 && both.indexOf('Second Library') !== -1, both || 'none');

    /* A file that is not a library says so, and the library does not change. */
    third = launch(profile, PORT + 2, [junk]);
    let refused = '';
    for (let attempt = 0; attempt < 60 && !/not a Watch Studio library/.test(refused); attempt++) {
      await sleep(250);
      refused = await cdp.evaluate(`document.getElementById('toast').textContent.trim()`);
    }
    check('a .watchlib that is not a library is refused and adds nothing',
      /not a Watch Studio library/.test(refused) && (await names()) === both,
      refused || 'no toast');
  } finally {
    if (cdp) cdp.close();
    stop(third);
    stop(second);
    stop(child);
    await sleep(500);
  }
}

/* A save written before the dial library: the design in `custom`, the bench pointing at it
 * with the `custom` sentinel, or at the part id the older save kept in `customId`. */
const LEGACY = {
  movement: 'vk63', case: 'c39daytona', hands: 'h_chrono_gold',
  bezel: 'b_tach_steel', crystal: 'x_sapph_dome', crown: 'w_sii_dt', strap: 's_bracelet',
  time: { h: 10, m: 10, s: 38 }, tools: false,
  custom: {
    name: 'Legacy Dial', color: '#ece9e1', finish: 'matte', indices: 'printed',
    metal: '#22262b', lume: 'C3', track: true, showDate: true, gmtTrack: false,
    brand: 'AURORA', sub: 'AUTOMATIC', font: 'sans', logo: null
  }
};

async function legacySave(profile, seed, label) {
  fs.writeFileSync(path.join(profile, 'build-state.json'), JSON.stringify(seed));
  const child = launch(profile);
  let cdp = null;
  try {
    cdp = await attach(PORT);
    await sleep(1200);
    const result = await cdp.send('Runtime.evaluate', {
      expression: `window.__buildSheet ? window.__buildSheet() : ''`,
      returnByValue: true, awaitPromise: true, userGesture: true
    });
    const sheet = (result.result && result.result.value) || '';
    /* The subtitle carries the design name only when its part is on the bench. */
    check(label, /class="sub"[^>]*>Legacy Dial/.test(sheet),
      (sheet.match(/class="sub"[^>]*>([^<]*)</) || [])[1]);
  } finally {
    if (cdp) cdp.close();
    stop(child);
    await sleep(500);
  }
}

/* A save that will not parse used to be replaced by defaults without a word. The app is
 * started on one here: the unreadable file is kept as a copy, and the page says so and points
 * at restoring a backup instead of letting a fresh bench look like the old one. */
async function unreadableSave(profile) {
  fs.writeFileSync(path.join(profile, 'build-state.json'), '{"style":"diver","designs":[{"id":"b1",');
  const child = launch(profile);
  let cdp = null;
  try {
    cdp = await attach(PORT);
    let notice = null;
    for (let attempt = 0; attempt < 80 && !notice; attempt++) {
      await sleep(250);
      notice = await cdp.evaluate(`(() => { const box = document.querySelector('#saverecover');
        if (!box || box.hidden) return null;
        return { text: box.textContent.replace(/\\s+/g, ' ').trim(),
          restore: !!box.querySelector('#saverecoverrestore') }; })()`);
    }
    check('a save that will not read is reported at startup, not replaced in silence',
      !!notice && /could not be read/.test(notice.text) &&
        /Restoring a backup may bring your builds back/.test(notice.text) && notice.restore,
      notice ? notice.text.slice(0, 110) : 'no notice');
    /* The copy is made before the first write replaces it with defaults. */
    const kept = fs.existsSync(path.join(profile, 'backups'))
      ? fs.readdirSync(path.join(profile, 'backups')).filter((name) => /-broken\.json$/.test(name))
      : [];
    check('the unreadable save is kept, and the notice names the file it was kept as',
      kept.length === 1 && !!notice && notice.text.indexOf(kept[0]) !== -1,
      kept.join(', ') || 'none kept');
    await cdp.evaluate(`document.querySelector('#saverecoverclose').click()`);
    await sleep(120);
    check('the notice can be dismissed',
      (await cdp.evaluate(`document.querySelector('#saverecover').hidden`)) === true);
  } finally {
    if (cdp) cdp.close();
    stop(child);
    await sleep(500);
  }
}

/* The tablet dial page in a real window: pick a look, then drive the movement selector and
 * read the draft and part back. Fresh profile, so the shelf and its localStorage start empty. */
async function tabletMovementSwitch() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-studio-tablet-check-'));
  let child = null;
  let cdp = null;
  try {
    child = launch(profile);
    cdp = await attach(PORT);
    const evaluate = (expression) => cdp.evaluate(expression);
    const url = 'file:///' + path.resolve(__dirname, '..', '..', 'tablet-dial', 'index.html').replace(/\\/g, '/');
    await cdp.send('Page.navigate', { url });
    let ready = false;
    for (let attempt = 0; attempt < 80; attempt++) {
      await sleep(250);
      try {
        ready = await evaluate(`!!(window.__tablet && document.getElementById('tmovement') &&
          document.querySelector('[data-field="color"]'))`);
      } catch (error) {
        ready = false;
      }
      if (ready) break;
    }
    check('the tablet dial page opens in the window with its movement select', ready);
    if (!ready) return;

    const setField = async (selector, value) => {
      const ok = await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
        if (!node) return false; node.value = ${JSON.stringify(value)};
        node.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      await sleep(60);
      return ok;
    };
    const switchMovement = async (id) => {
      await evaluate(`(() => { const select = document.getElementById('tmovement');
        select.value = ${JSON.stringify(id)};
        select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await sleep(180);
    };
    const upload = async (selector, name, svg, has) => {
      const started = await evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)});
        if (!input) return false;
        const file = new File([${JSON.stringify(svg)}], ${JSON.stringify(name)}, { type: 'image/svg+xml' });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true; })()`);
      if (!started) return false;
      for (let attempt = 0; attempt < 40; attempt++) {
        await sleep(100);
        if (await evaluate(`!!(window.__tablet.draft() && window.__tablet.draft().${has})`)) return true;
      }
      return false;
    };
    const tabletState = () => evaluate(`(() => { const T = window.__tablet;
      const d = T.draft(), p = T.part();
      return { movement: document.getElementById('tmovement').value,
        color: d.color, brand: d.brand, sub: d.sub, name: d.name, finish: d.finish,
        numerals: d.numerals, layout: d.layout, pattern: d.pattern, lume: d.lume,
        ink: d.ink, maker: d.maker, shape: d.shape, gmtChoice: d.gmtTrack,
        logoName: d.logo ? d.logo.name : null, logoData: d.logo ? d.logo.data : null,
        faceName: d.face ? d.face.name : null, faceData: d.face ? d.face.data : null,
        partLogo: p.logo ? p.logo.name : null, partFace: p.face ? p.face.name : null,
        date: p.date, subdials: p.subdials, gmtTrack: p.gmtTrack,
        partColor: p.color, partTexture: p.texture, partNumerals: p.numerals, partBrand: p.brand };
    })()`);

    await switchMovement('nh35');
    const logoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16" viewBox="0 0 32 16">' +
      '<rect width="32" height="16" fill="#d8b46a"/></svg>';
    const faceSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">' +
      '<circle cx="50" cy="50" r="45" fill="#222222"/></svg>';
    const look = {
      color: '#7a1f1c', brand: 'MY BRAND', sub: 'CUSTOM', name: 'Persist', finish: 'matte',
      numerals: 'roman', layout: 'quarter', pattern: 'soleil', lume: 'BGW9', ink: '#1d2126',
      maker: 'print', shape: 'square'
    };
    const set = {
      logo: await upload('#dlogoinput', 'brand.svg', logoSvg, 'logo'),
      face: await upload('#dfaceinput', 'art.svg', faceSvg, 'face'),
      color: await setField('[data-field="color"]', look.color),
      brand: await setField('[data-field="brand"]', look.brand),
      sub: await setField('[data-field="sub"]', look.sub),
      name: await setField('#tname', look.name),
      finish: await setField('#tfinish', look.finish),
      numerals: await setField('#tnumerals', look.numerals),
      layout: await setField('#tlayout', look.layout),
      pattern: await setField('#tpattern', look.pattern),
      lume: await setField('#tlume', look.lume),
      ink: await setField('#dinkcolor', look.ink),
      maker: await setField('#tmaker', look.maker),
      shape: await setField('#tshape', look.shape)
    };
    const lookDiff = (state) => Object.keys(look).filter((key) => state[key] !== look[key]).join(' ');
    const lookKept = (state) => lookDiff(state) === '';
    const initial = await tabletState();
    const mediaKept = (state) => state.logoName === 'brand.svg' && state.faceName === 'art.svg' &&
      !!state.logoData && state.logoData === initial.logoData &&
      !!state.faceData && state.faceData === initial.faceData &&
      state.partLogo === 'brand.svg' && state.partFace === 'art.svg';
    check('the look choices and the logo and image are set on the NH35 before the movement changes',
      Object.keys(set).every((key) => set[key] === true) && lookKept(initial) && mediaKept(initial) &&
        initial.movement === 'nh35' && initial.partColor === look.color && initial.partTexture === 'matte' &&
        initial.partNumerals === 'roman' && initial.partBrand === 'MY BRAND',
      Object.keys(set).filter((key) => set[key] !== true).join(' ') || lookDiff(initial) ||
        JSON.stringify({ movement: initial.movement, color: initial.color, finish: initial.finish,
          logo: initial.logoName, face: initial.faceName }));

    await switchMovement('nh36');
    let state = await tabletState();
    check('switching to the NH36 shows the day-date window and keeps the look',
      state.movement === 'nh36' && lookKept(state) && mediaKept(state) && state.date === 'daydate3' &&
        state.subdials === null && state.gmtTrack === false && state.partColor === look.color,
      lookDiff(state) || JSON.stringify({ date: state.date, subdials: state.subdials, gmtTrack: state.gmtTrack,
        logo: state.partLogo, face: state.partFace }));

    await switchMovement('vk63');
    state = await tabletState();
    check('switching to the VK63 shows its 3-6-9 registers and 4:30 window and keeps the look',
      state.movement === 'vk63' && lookKept(state) && mediaKept(state) && state.date === 'date430' &&
        state.subdials === '369' && state.gmtTrack === false && state.partColor === look.color,
      lookDiff(state) || JSON.stringify({ date: state.date, subdials: state.subdials, gmtTrack: state.gmtTrack,
        logo: state.partLogo, face: state.partFace }));

    await switchMovement('st1901');
    state = await tabletState();
    check('switching to the ST1901 shows its 3-9 registers and no date window and keeps the look',
      state.movement === 'st1901' && lookKept(state) && mediaKept(state) && state.date === 'none' &&
        state.subdials === '39' && state.gmtTrack === false && state.partColor === look.color,
      lookDiff(state) || JSON.stringify({ date: state.date, subdials: state.subdials, gmtTrack: state.gmtTrack,
        logo: state.partLogo, face: state.partFace }));

    await switchMovement('nh34');
    state = await tabletState();
    check('switching to the NH34 shows its date window and 24-hour track and keeps the look',
      state.movement === 'nh34' && lookKept(state) && mediaKept(state) && state.date === 'date3' &&
        state.subdials === null && state.gmtTrack === true && state.gmtChoice === true &&
        state.partColor === look.color,
      lookDiff(state) || JSON.stringify({ date: state.date, subdials: state.subdials, gmtTrack: state.gmtTrack,
        logo: state.partLogo, face: state.partFace }));

    const turnedOff = await evaluate(`(() => { const box = document.querySelector('[data-field="gmtTrack"]');
      if (!box) return false; box.checked = false;
      box.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(120);
    const offState = await tabletState();
    check('unchecking the 24-hour track turns it off on the NH34',
      turnedOff === true && offState.gmtTrack === false && offState.gmtChoice === false &&
        lookKept(offState) && mediaKept(offState),
      turnedOff + ' ' + (lookDiff(offState) || JSON.stringify({ gmtTrack: offState.gmtTrack,
        logo: offState.partLogo, face: offState.partFace })));

    await switchMovement('nh35');
    const plainState = await tabletState();
    check('switching back to the NH35 drops the GMT cut and keeps the look and the unchecked track choice',
      plainState.movement === 'nh35' && lookKept(plainState) && mediaKept(plainState) && plainState.date === 'date3' &&
        plainState.subdials === null && plainState.gmtTrack === false && plainState.gmtChoice === false &&
        plainState.partColor === look.color,
      lookDiff(plainState) || JSON.stringify({ date: plainState.date, gmtTrack: plainState.gmtTrack, gmtChoice: plainState.gmtChoice,
        logo: plainState.partLogo, face: plainState.partFace }));

    await switchMovement('nh34');
    const backState = await tabletState();
    check('returning to the NH34 keeps the 24-hour track off and the look choices intact',
      backState.movement === 'nh34' && lookKept(backState) && mediaKept(backState) && backState.date === 'date3' &&
        backState.gmtTrack === false && backState.gmtChoice === false && backState.partColor === look.color,
      lookDiff(backState) || JSON.stringify({ date: backState.date, gmtTrack: backState.gmtTrack, gmtChoice: backState.gmtChoice,
        logo: backState.partLogo, face: backState.partFace }));
  } finally {
    if (cdp) cdp.close();
    stop(child);
    await sleep(400);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* Windows may still hold a file */ }
  }
}

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-studio-check-'));
  let child = null;
  let cdp = null;
  try {
    child = launch(profile);
    cdp = await attach(PORT);
    await run(cdp, profile);

    cdp.close();
    cdp = null;
    stop(child);
    child = null;
    await sleep(500);

    await openByArgument(profile);
    await openLibraryByArgument(profile);
    await unreadableSave(profile);
    await legacySave(profile, Object.assign({}, LEGACY, { dial: 'custom' }),
      'an old save with the custom sentinel keeps its dial');
    await legacySave(profile, Object.assign({}, LEGACY, { dial: 'cd_legacy', customId: 'cd_legacy' }),
      'an old save pointing at its custom part id keeps its dial');
    await tabletMovementSwitch();
  } finally {
    if (cdp) cdp.close();
    stop(child);
    await sleep(400);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* Windows may still hold a file */ }
  }
  console.log('\n' + (failed ? failed + ' window check(s) failed' : 'all window checks passed'));
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error('check run failed: ' + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
