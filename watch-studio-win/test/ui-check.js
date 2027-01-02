'use strict';

/* Fit and quartz-build checks in the real window.
 *
 *   npm run test:ui               (node test/ui-check.js)
 *   WS_PORT=9400 npm run test:ui   a different DevTools port
 *
 * Starts this folder's app on a throwaway profile, drives it with real mouse and key
 * events over the DevTools protocol, checks the template -> movement -> quartz-build flow,
 * the dial library (Save as new, Use this dial, the two-step Delete by mouse and by
 * Enter, Escape handing focus back, Tab staying inside the designer), that the designer
 * waits for a template, movement and case, that a watch design saves to disk and loads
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

  /* Spacer adapter and Chapter ring sit behind More; their tabs exist only while it is open. */
  const clickTab = async (key) => {
    if (key === 'adapter' || key === 'chapter') {
      const shown = await evaluate(`!!document.querySelector('.tab[data-tab="${key}"]')`);
      if (!shown) await click('#tabmore');
    }
    await click(`.tab[data-tab="${key}"]`);
  };

  const openShare = async () => {
    if (await evaluate(`document.getElementById('sharemenu').hidden`)) await click('#sharebtn');
  };

  const openAdvanced = async () => {
    const closed = await evaluate(`(() => { const d = document.getElementById('dadv'); return !!d && !d.open; })()`);
    if (closed) {
      await click('#dadvsum');
      await sleep(120);
    }
  };

  /* The template is a lookup now: set the select and let its change event do what a choice does. */
  const pickTemplate = async (id) => {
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

  /* The right panel puts saved designs first and folds the proof checklist shut. */
  const sideFolds = await evaluate(`(() => {
    const aside = document.querySelector('.layers');
    const secs = [...aside.querySelectorAll(':scope > details.sidefold')];
    return {
      ids: secs.map((d) => d.id),
      open: secs.map((d) => d.open),
      heads: secs.map((d) => d.querySelector('summary').textContent.split(' ').filter(Boolean).join(' ')),
      sideFiles: aside.querySelectorAll('#designopenbtn, #designsavefilebtn, #designmakerbtn, #libraryexportbtn, #libraryimportbtn').length,
      compareHidden: document.getElementById('designcomparebtn').hidden,
      listEmpty: document.getElementById('designlist').children.length === 0
    };
  })()`);
  check('the side panel puts saved designs first and folds Proof checklist shut',
    sideFolds.ids.join(',') === 'librarysec,buildsec,fitsection,proofsec' &&
      sideFolds.open.join(',') === 'true,true,true,false' &&
      sideFolds.heads[0] === 'Saved designs' && sideFolds.heads[1] === 'Watch design' &&
      /^Fit check/.test(sideFolds.heads[2]) && sideFolds.heads[3] === 'Proof checklist 0 of 8' &&
      sideFolds.sideFiles === 0 && sideFolds.compareHidden && sideFolds.listEmpty,
    JSON.stringify(sideFolds));
  check('the parts count speaks of required parts and leaves optional parts out of the tally',
    (await evaluate(`document.getElementById('bomcount').textContent`)) ===
      '· all required parts chosen · 2 optional left out',
    await evaluate(`document.getElementById('bomcount').textContent`));

  const shareDefault = await evaluate(`(() => ({
    hidden: document.getElementById('sharemenu').hidden,
    expanded: document.getElementById('sharebtn').getAttribute('aria-expanded'),
    label: document.getElementById('sharebtn').textContent.trim(),
    ids: [...document.querySelectorAll('#sharemenu button')].map((b) => b.id),
    heads: [...document.querySelectorAll('#sharemenu .sharehead')].map((n) => n.textContent.trim()),
    stagePicture: document.querySelectorAll('.stage #picturebtn').length
  }))()`);
  check('Export / share gathers the sheet, picture, file and library actions in one closed menu',
    shareDefault.hidden && shareDefault.expanded === 'false' && /^Export \/ share/.test(shareDefault.label) &&
      shareDefault.ids.join(',') === 'pdfcopy,pdf,printsheet,copy,picturebtn,designopenbtn,designsavefilebtn,designmakerbtn,libraryexportbtn,libraryimportbtn' &&
      shareDefault.heads.join(',') === 'Build sheet,Watch picture,Files,Library' && shareDefault.stagePicture === 0,
    JSON.stringify(shareDefault));
  await click('#sharebtn');
  const shareOpen = await evaluate(`(() => { const m = document.getElementById('sharemenu');
    const r = m.getBoundingClientRect();
    return { hidden: m.hidden, expanded: document.getElementById('sharebtn').getAttribute('aria-expanded'),
      onScreen: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      focusedInside: !!(document.activeElement && document.activeElement.closest('#sharemenu')) }; })()`);
  check('Export / share opens on screen and takes focus',
    !shareOpen.hidden && shareOpen.expanded === 'true' && shareOpen.onScreen && shareOpen.focusedInside,
    JSON.stringify(shareOpen));
  await press('Escape', 'Escape', 27);
  check('Escape closes Export / share and hands focus back',
    await evaluate(`document.getElementById('sharemenu').hidden &&
      document.getElementById('sharebtn').getAttribute('aria-expanded') === 'false' &&
      document.activeElement === document.getElementById('sharebtn')`));
  await click('#sharebtn');
  await evaluate(`document.querySelector('.tab[data-tab="case"]').focus()`);
  await sleep(120);
  check('Export / share closes when keyboard focus leaves it',
    await evaluate(`document.getElementById('sharemenu').hidden &&
      document.getElementById('sharebtn').getAttribute('aria-expanded') === 'false' &&
      document.activeElement === document.querySelector('.tab[data-tab="case"]')`));

  /* A fresh profile: nothing confirmed yet, and every item on screen. */
  const proofRows = await evaluate(`[...document.querySelectorAll('#proof .proofrow')].map((row) => row.textContent.trim())`);
  check('the side panel lists every proof item',
    proofRows.length === 8 && /Base colour matched/.test(proofRows[0]), proofRows.length + ' rows');
  check('a new build reads 0 of 8',
    (await evaluate(`document.getElementById('proofcount').textContent`)) === '0 of 8',
    await evaluate(`document.getElementById('proofcount').textContent`));

  await click('#proofsum');
  check('Proof checklist opens from its summary', await evaluate(`document.getElementById('proofsec').open`));
  await click('#proof .proofrow [data-proof="swatch"]');
  const tickedCount = await evaluate(`document.getElementById('proofcount').textContent`);
  const tickedDay = await evaluate(`(() => { const d = document.querySelector('#proof .proofrow.done .proofday');
    return d ? d.textContent : ''; })()`);
  const todayStamp = await evaluate(`new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })`);
  check('ticking an item counts it and stamps the day',
    tickedCount === '1 of 8' && tickedDay === todayStamp, tickedCount + ' · ' + tickedDay + ' (today ' + todayStamp + ')');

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

  /* ---------------- the top bar carries the watch actions ---------------- */

  const topActions = await evaluate(`(() => {
    const bar = document.querySelector('.topbar');
    const acts = bar && bar.querySelector('.watchactions');
    const timebox = bar && bar.querySelector('.timebox');
    const btns = acts ? [...acts.querySelectorAll('button')] : [];
    const rect = (n) => { const b = n.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const rows = btns.map((b) => Math.round(rect(b).y));
    return {
      ids: btns.map((b) => b.id),
      labels: btns.map((b) => b.textContent.trim()),
      inBar: btns.every((b) => b.closest('.topbar') === bar),
      sameRow: rows.length === 4 && rows.every((y) => Math.abs(y - rows[0]) < 2),
      resetInTime: !!(timebox && timebox.querySelector('#reset')),
      resetInActions: !!(acts && acts.querySelector('#reset')),
      timeChips: timebox ? [...timebox.querySelectorAll('button, #clock')].map((n) => n.id || n.tagName.toLowerCase()) : [],
      actionsBeforeTime: !!(acts && timebox &&
        (acts.compareDocumentPosition(timebox) & Node.DOCUMENT_POSITION_FOLLOWING))
    };
  })()`);
  check('the top bar carries New watch, Save, Duplicate and Start over in order',
    topActions.ids.join(',') === 'newwatchbtn,designsavebtn,designcopybtn,reset' &&
      topActions.labels.join('|') === 'New watch|Save|Duplicate|Start over' &&
      topActions.inBar && topActions.sameRow && topActions.actionsBeforeTime,
    JSON.stringify(topActions));
  check('Start over is out of the time controls and the time controls keep the clock and Set 10:10',
    topActions.resetInTime === false && topActions.resetInActions === true &&
      topActions.timeChips.join(',') === 'clock,preset',
    JSON.stringify({ timeChips: topActions.timeChips, resetInTime: topActions.resetInTime }));

  /* ---------------- step one is the template ---------------- */

  check('the tray starts with the template step',
    (await evaluate(`document.querySelector('.trayhead').textContent.trim()`)) === 'Start with a template' &&
      (await evaluate(`document.querySelector('.stylepick').textContent.trim()`)) === 'Template' &&
      (await evaluate(`document.querySelector('#builds').getAttribute('aria-label')`)) === 'Starting template');
  check('the template buttons sit above the part tabs',
    await evaluate(`(() => { const head = document.querySelector('.trayhead'), builds = document.querySelector('#builds'),
      tabs = document.querySelector('.tabs');
      if (!head || !builds || !tabs) return false;
      return !!(head.compareDocumentPosition(builds) & Node.DOCUMENT_POSITION_FOLLOWING) &&
             !!(builds.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING); })()`));

  const tabsDefault = await evaluate(`(() => ({
    tabs: [...document.querySelectorAll('.tab[data-tab]')].map((b) => b.getAttribute('data-tab')),
    more: (document.getElementById('tabmore') || {}).textContent,
    expanded: document.getElementById('tabmore') ? document.getElementById('tabmore').getAttribute('aria-expanded') : null
  }))()`);
  check('the tray hides Spacer adapter and Chapter ring behind More',
    tabsDefault.tabs.join(',') === 'movement,case,dial,hands,bezel,crystal,crown,strap' &&
      tabsDefault.more === 'More' && tabsDefault.expanded === 'false',
    JSON.stringify(tabsDefault));
  await click('#tabmore');
  const tabsMore = await evaluate(`(() => ({
    tabs: [...document.querySelectorAll('.tab[data-tab]')].map((b) => b.getAttribute('data-tab')),
    more: document.getElementById('tabmore').textContent,
    expanded: document.getElementById('tabmore').getAttribute('aria-expanded')
  }))()`);
  check('More shows the two advanced tabs and turns into Less',
    tabsMore.tabs.length === 10 && tabsMore.tabs.slice(-2).join(',') === 'adapter,chapter' &&
      tabsMore.more === 'Less' && tabsMore.expanded === 'true',
    JSON.stringify(tabsMore));
  await click('#tabmore');
  check('Less hides the two advanced tabs again',
    await evaluate(`!document.querySelector('.tab[data-tab="adapter"]') &&
      !document.querySelector('.tab[data-tab="chapter"]') &&
      document.getElementById('tabmore').textContent === 'More'`));

  await pickTemplate('diver');
  check('choosing a template opens its movement list',
    await evaluate(`!!document.querySelector('.tab[data-tab="movement"].on')`));
  check('the movement hint says what the movement decides and names the template',
    /Choose the movement/.test(await evaluate(`document.querySelector('#trayhint').textContent`)) &&
      /Diver template/.test(await evaluate(`document.querySelector('#trayhint').textContent`)),
    await evaluate(`document.querySelector('#trayhint').textContent`));

  /* The template control is a lookup: every name shows in full, which a row of six equal
   * cards could not do — "Daytona" was being cut to "Dayto…" in the tray. */
  const templatePicker = await evaluate(`(() => { const s = document.querySelector('#builds');
    return { options: Array.from(s.options).map((o) => o.textContent),
      chosen: s.selectedOptions.length ? s.selectedOptions[0].textContent : '',
      blurb: document.querySelector('#buildblurb').textContent,
      clipped: s.scrollWidth > s.clientWidth + 1 }; })()`);
  check('the template picker lists every template in full',
    templatePicker.options.join(',') === 'Diver,Dress,Field,GMT,Chrono,Daytona' &&
      templatePicker.chosen === 'Diver' && !templatePicker.clipped,
    templatePicker.options.join(',') + ' · chosen ' + templatePicker.chosen +
      (templatePicker.clipped ? ' · clipped' : ' · not clipped'));
  await pickTemplate('daytona');
  const daytonaPick = await evaluate(`(() => ({ chosen: document.querySelector('#builds').selectedOptions[0].textContent,
    blurb: document.querySelector('#buildblurb').textContent }))()`);
  check('choosing a template sets it and says what it is',
    daytonaPick.chosen === 'Daytona' && /ice-blue/.test(daytonaPick.blurb), daytonaPick.blurb);
  await pickTemplate('diver');

  let names = await movementNames();
  check('Diver lists mechanical three-hand movements',
    ['Seiko NH35A', 'Seiko NH36A', 'Seiko NH38', 'Miyota 9015'].every((name) => names.includes(name)), names);
  check('Diver lists quartz movements too',
    ['Seiko VH31 quartz', 'Ronda 515 quartz'].every((name) => names.includes(name)), names);
  check('Diver hides calibres its template cannot use',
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
  check('the VH31 can be fitted to the template',
    await evaluate(`!!document.querySelector('#cards .card[data-id="vh31"].sel')`));

  let rows = await layers();
  check('moving to quartz clears the mechanical case, dial and hands',
    ['Case', 'Dial', 'Hands'].every((name) => badgeOf(rows, name) === 'missing'),
    rows.map((row) => row.name + '=' + row.badge).join(' '));

  await click('.tab[data-tab="case"]');
  await click('#cards .card[data-id="c36quartz"]');
  rows = await layers();
  check('the shared case mount takes the VH31', badgeOf(rows, 'Case') === 'fits');
  check('an NH35 case is blocked for the VH31 and names the spacer adapter',
    (await cardState('c38square')) === 'blocked' &&
      /spacer adapter/.test(await evaluate(`document.querySelector('#cards .card[data-id="c38square"] .preason').textContent`)),
    await evaluate(`document.querySelector('#cards .card[data-id="c38square"] .preason').textContent`));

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

  /* ---------------- the VH31 spacer adapter reaches the square case and dial ---------------- */

  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="vh31"]');
  await clickTab('adapter');
  check('the VH31 adapter is listed in its own layer',
    /Spacer adapter/.test(await evaluate(`document.querySelector('.tab[data-tab="adapter"]').textContent`)) &&
      (await cardState('a_vh31_nh35')) === 'selectable');
  await click('#cards .card[data-id="a_vh31_nh35"]');
  rows = await layers();
  check('the adapter fits the VH31', badgeOf(rows, 'Spacer adapter') === 'fits',
    rows.map((row) => row.name + '=' + row.badge).join(' '));
  await click('.tab[data-tab="dial"]');
  check('a VH31-feet dial is blocked with the adapter',
    (await cardState('d_qt_black')) === 'blocked' &&
      /NH35 \/ 36 \/ 38 feet/.test(await evaluate(`document.querySelector('#cards .card[data-id="d_qt_black"] .preason').textContent`)),
    await evaluate(`document.querySelector('#cards .card[data-id="d_qt_black"] .preason').textContent`));
  await click('.tab[data-tab="case"]');
  check('with the adapter the quartz case is blocked and says why',
    (await cardState('c36quartz')) === 'blocked' &&
      /NH35 \/ 36 \/ 38 \/ 34 footprint/.test(await evaluate(`document.querySelector('#cards .card[data-id="c36quartz"] .preason').textContent`)),
    await evaluate(`document.querySelector('#cards .card[data-id="c36quartz"] .preason').textContent`));
  await click('#cards .card[data-id="c38square"]');
  await click('.tab[data-tab="dial"]');
  check('the square no-date NH35 dial is offered to the VH31 with the adapter',
    (await cardState('d_square_black')) === 'selectable');
  await click('#cards .card[data-id="d_square_black"]');
  await click('.tab[data-tab="hands"]');
  await click('#cards .card[data-id="h_vh31_baton"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_sq31"]');
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_dt"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_leather_black"]');
  rows = await layers();
  check('the VH31 square build with the adapter has no blocked layer',
    rows.every((row) => !/no fit|missing/.test(row.badge)), rows.map((row) => row.name + '=' + row.badge).join(' '));
  check('the fit check only notes the 21 mm strap',
    /Squeezed into 21 mm lugs/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)) &&
      !/not chosen yet|does not mount|feet are cut/.test(await evaluate(`document.querySelector('#fitnotes').textContent`)),
    await evaluate(`document.querySelector('#fitnotes').textContent`));
  check('the parts list carries the adapter and its price',
    /Spacer adapter/.test(await evaluate(`document.querySelector('#bombody').textContent`)) &&
      /\$3\.00/.test(await evaluate(`document.querySelector('#bombody').textContent`)));
  await click('.tab[data-tab="dial"]');
  await click('#cards .card[data-action="design"]');
  const adapterDesigner = await evaluate(`(() => ({ hidden: document.querySelector('#designer').hidden,
    context: document.querySelector('#dcontext').textContent, meta: document.querySelector('#dmeta').textContent }))()`);
  check('the designer cuts the dial for NH35 feet when the adapter is on the bench',
    !adapterDesigner.hidden && /spacer adapter/.test(adapterDesigner.context) &&
      /centre hole Ø2\.05 mm/.test(adapterDesigner.meta),
    adapterDesigner.context + ' · ' + adapterDesigner.meta);
  await click('#dclose');

  /* ---------------- the quartz GMT ---------------- */

  await pickTemplate('gmt');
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

  /* The Ronda movement spacer seats the quartz GMT in NH35 / NH34 cases, so the GMT case
   * with its 24-hour bezel insert becomes available. */
  await clickTab('adapter');
  check('the Ronda movement spacer is listed and fits the quartz GMT',
    (await cardState('a_r515_nh35')) === 'selectable' &&
      /Ronda 515-to-NH35 movement spacer/.test(await evaluate(`document.querySelector('#cards .card[data-id="a_r515_nh35"]').textContent`)));
  await click('#cards .card[data-id="a_r515_nh35"]');
  await click('.tab[data-tab="case"]');
  check('with the Ronda spacer the 40 mm GMT case is offered',
    (await cardState('c40gmt')) === 'selectable', await cardState('c40gmt'));
  await click('#cards .card[data-id="c40gmt"]');
  await click('.tab[data-tab="bezel"]');
  check('the GMT insert is offered on the Ronda spacer build',
    (await cardState('b_gmt_coke')) === 'selectable', await cardState('b_gmt_coke'));
  await click('#cards .card[data-id="b_gmt_coke"]');
  await click('.tab[data-tab="crystal"]');
  await click('#cards .card[data-id="x_sapph_dome"]');
  await click('.tab[data-tab="strap"]');
  await click('#cards .card[data-id="s_bracelet"]');
  rows = await layers();
  check('the quartz GMT on the Ronda spacer has no blocked layer',
    rows.every((row) => !/no fit|missing/.test(row.badge)), rows.map((row) => row.name + '=' + row.badge).join(' '));
  check('the parts list carries the Ronda spacer and its price',
    /Ronda 515-to-NH35 movement spacer/.test(await evaluate(`document.querySelector('#bombody').textContent`)) &&
      /\$1\.09/.test(await evaluate(`document.querySelector('#bombody').textContent`)));

  /* ---------------- the remaining template ---------------- */

  await pickTemplate('chrono');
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

  const designerFold = await evaluate(`(() => {
    const adv = document.getElementById('dadv');
    const shown = (sel) => { const n = document.querySelector(sel); return !!(n && typeof n.checkVisibility === 'function' && n.checkVisibility()); };
    const before = (a, b) => { const x = document.querySelector(a), y = document.querySelector(b);
      return !!(x && y && (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING)); };
    return { has: !!adv, open: adv ? adv.open : null, label: adv ? adv.querySelector('summary').textContent.trim() : '',
      basicVisible: shown('#dcontrols [data-field="name"]') && shown('#dcontrols [data-field="color"]') &&
        shown('#dcontrols [data-field="finish"]') && shown('#dcontrols [data-field="pattern"]') &&
        shown('#dcontrols [data-field="indices"]') && shown('#dcontrols [data-field="numerals"]') &&
        shown('#dcontrols [data-field="layout"]'),
      advancedVisible: shown('#dpresetpick') || shown('#dcontrols [data-field="maker"]') ||
        shown('#dtrackinset') || shown('#dinkmatch') || shown('#dcontrols [data-ref]'),
      basicFirst: before('#dcontrols [data-field="color"]', '#dadv') &&
        before('#dcontrols [data-field="indices"]', '#dadv'),
      lookFirst: before('#dcontrols [data-field="name"]', '#dcontrols [data-field="color"]') &&
        before('#dcontrols [data-field="finish"]', '#dcontrols [data-field="pattern"]') &&
        before('#dcontrols [data-field="layout"]', '#dcontrols [data-dial-preset="minutes"]') };
  })()`);
  check('the dial designer opens on the basic look and folds the advanced choices',
    designerFold.has && designerFold.open === false && designerFold.label === 'Advanced options' &&
      designerFold.basicVisible && !designerFold.advancedVisible && designerFold.basicFirst &&
      designerFold.lookFirst,
    JSON.stringify(designerFold));
  await click('#dadvsum');
  check('Advanced options opens the presets, print layers and maker controls',
    await evaluate(`(() => { const d = document.getElementById('dadv');
      const shown = (sel) => { const n = document.querySelector(sel); return !!(n && typeof n.checkVisibility === 'function' && n.checkVisibility()); };
      return !!d && d.open && shown('#dpresetpick') && shown('#dcontrols [data-field="maker"]') &&
        shown('#dtrackinset'); })()`));

  await evaluate(`document.getElementById('dmgadd').scrollIntoView({ block: 'center' })`);
  await sleep(150);
  const beforeAdvEdit = await evaluate(`({ scroll: document.getElementById('dcontrols').scrollTop,
    groups: document.querySelectorAll('#dcontrols [data-mg-field]').length })`);
  await click('#dmgadd');
  await sleep(200);
  const afterAdvEdit = await evaluate(`(() => ({ open: document.getElementById('dadv').open,
    focused: document.activeElement && document.activeElement.id === 'dmgadd',
    groups: document.querySelectorAll('#dcontrols [data-mg-field]').length,
    scroll: document.getElementById('dcontrols').scrollTop }))()`);
  check('an advanced edit keeps Advanced options open, focused and in place',
    afterAdvEdit.open && afterAdvEdit.focused && afterAdvEdit.groups > beforeAdvEdit.groups &&
      afterAdvEdit.scroll > 100 && Math.abs(afterAdvEdit.scroll - beforeAdvEdit.scroll) < 150,
    JSON.stringify({ before: beforeAdvEdit, after: afterAdvEdit }));
  await click('#dreset');
  await sleep(250);

  /* ---------------- dial designer: hole, track inset, guides, template, presets, reset ---------------- */

  const dialFields = await evaluate(`(() => {
    const val = (sel) => { const n = document.querySelector(sel); return n ? n.value : null; };
    const track = document.querySelector('#dcontrols [data-field="track"]');
    const hole = document.getElementById('dhole');
    const inset = document.getElementById('dtrackinset');
    const link = document.getElementById('ddrawing');
    return {
      hole: hole && { min: hole.min, max: hole.max, step: hole.step, value: hole.value },
      holeUse: !!document.getElementById('dholeuse'),
      holeNote: (document.getElementById('dholenote') || {}).textContent || '',
      link: link && { href: link.getAttribute('href'), target: link.target, text: link.textContent },
      inset: inset && { min: inset.min, max: inset.max, step: inset.step, value: inset.value },
      insetLabel: (document.getElementById('dtrackinsetval') || {}).textContent || '',
      indices: val('#dcontrols [data-field="indices"]'),
      numerals: val('#dcontrols [data-field="numerals"]'),
      pattern: val('#dcontrols [data-field="pattern"]'),
      track: track ? track.checked : null,
      color: val('#dcontrols [data-field="color"]'),
      finish: val('#dcontrols [data-field="finish"]'),
      print: (document.getElementById('dprint') || {}).textContent || '',
      reset: !!document.getElementById('dreset'),
      guides: !!document.getElementById('dguides')
    };
  })()`);
  check('the designer has a centre hole field, movement drawing link and track inset control',
    !!dialFields.hole && dialFields.hole.min === '0' && dialFields.hole.max === '5' &&
      dialFields.hole.step === '0.01' && dialFields.holeUse &&
      !!dialFields.link && /^https:\/\//.test(dialFields.link.href) && /\.pdf$/.test(dialFields.link.href) &&
      dialFields.link.target === '_blank' && /drawing/i.test(dialFields.link.text) &&
      !!dialFields.inset && dialFields.inset.min === '0.5' && dialFields.inset.max === '5' &&
      dialFields.inset.step === '0.05' && dialFields.inset.value === '0.55' &&
      dialFields.insetLabel === '0.55 mm',
    JSON.stringify({ hole: dialFields.hole, inset: dialFields.inset, link: dialFields.link && dialFields.link.href }));

  const trackSet = (pattern, checked, inset) => `(() => {
    const set = (field, value) => { const n = document.querySelector('#dcontrols [data-field="' + field + '"]');
      if (!n) return; if (n.type === 'checkbox') { n.checked = value; } else { n.value = value; }
      n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('pattern', ${JSON.stringify(pattern)});
    set('track', ${checked ? 'true' : 'false'});
    const s = document.getElementById('dtrackinset');
    s.value = ${JSON.stringify(inset)}; s.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`;
  await evaluate(trackSet('none', true, '0.55'));
  await sleep(200);
  const trackPreviewBefore = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  await evaluate(`(() => { const s = document.getElementById('dtrackinset');
    s.value = '2.5'; s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(220);
  const trackPreviewAfter = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  const insetSpecNow = await evaluate(`window.__spec()`);
  const insetLabelNow = await evaluate(`document.getElementById('dtrackinsetval').textContent`);
  check('the track inset slider moves the minute track in the preview and spec',
    insetLabelNow === '2.50 mm' && trackPreviewBefore !== trackPreviewAfter &&
      insetSpecNow.indexOf('Yes · 2.50 mm inset') !== -1 &&
      insetSpecNow.indexOf('Minute track') !== -1,
    insetLabelNow + ' · inset in spec: ' + (insetSpecNow.indexOf('Yes · 2.50 mm inset') !== -1));
  await evaluate(trackSet(dialFields.pattern, dialFields.track, '0.55'));
  await sleep(200);

  await evaluate(`(() => { const h = document.getElementById('dhole');
    h.value = '2.46'; h.dispatchEvent(new Event('input', { bubbles: true }));
    h.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(220);
  const holeSet = await evaluate(`(() => ({
    note: document.getElementById('dholenote').textContent,
    useDisabled: document.getElementById('dholeuse').disabled,
    template: window.__dialTemplateHtml(),
    spec: window.__spec()
  }))()`);
  check('a custom centre hole overrides the movement and reaches the spec and template',
    holeSet.note.indexOf('Custom centre hole Ø2.46 mm') !== -1 && !holeSet.useDisabled &&
      holeSet.template.indexOf('<circle r="1.230"') !== -1 &&
      holeSet.template.indexOf('Centre hole: Ø2.46 mm') !== -1 &&
      holeSet.spec.indexOf('Ø2.46 mm — custom override') !== -1 &&
      holeSet.spec.indexOf('Centre hole') !== -1,
    holeSet.note);
  await openAdvanced();
  await click('#dholeuse');
  await sleep(220);
  const holeReset = await evaluate(`(() => ({
    note: document.getElementById('dholenote').textContent,
    value: document.getElementById('dhole').value,
    useDisabled: document.getElementById('dholeuse').disabled,
    spec: window.__spec()
  }))()`);
  check('Use movement value returns the centre hole to the movement default',
    /Movement default:/.test(holeReset.note) && holeReset.useDisabled &&
      !/custom override/.test(holeReset.spec),
    holeReset.note + ' · value "' + holeReset.value + '"');

  /* ---------------- dial designer: custom dial size and shape ---------------- */

  const cutFields = await evaluate(`(() => {
    const dia = document.getElementById('dcutdia');
    const shape = document.getElementById('dcutshape');
    return {
      dia: dia && { min: dia.min, max: dia.max, step: dia.step, value: dia.value, placeholder: dia.placeholder },
      shape: shape && { value: shape.value, options: [...shape.options].map((o) => o.value) },
      autoDisabled: document.getElementById('dcutauto').disabled,
      note: document.getElementById('dcutnote').textContent,
      context: document.getElementById('dcontext').textContent
    };
  })()`);
  check('the designer has custom dial size and shape controls with automatic defaults',
    !!cutFields.dia && cutFields.dia.min === '18' && cutFields.dia.max === '45' &&
      cutFields.dia.step === '0.1' && cutFields.dia.value === '' && cutFields.dia.placeholder === 'automatic' &&
      cutFields.shape && cutFields.shape.value === 'auto' &&
      cutFields.shape.options.join(',') === 'auto,round,square' && cutFields.autoDisabled === true &&
      /^Automatic cut:/.test(cutFields.note),
    JSON.stringify({ dia: cutFields.dia, shape: cutFields.shape, note: cutFields.note }));
  const openingNow = Number((cutFields.context.match(/Ø([0-9.]+) mm opening/) || [])[1] || 30);
  const autoNote = cutFields.note.match(/^Automatic cut: Ø([0-9.]+) mm from the (.+)\.$/);
  const autoDia = Number(autoNote && autoNote[1]);
  const autoName = autoNote && autoNote[2];
  const bigDia = Math.min(45, openingNow + 4);
  await evaluate(`(() => { const d = document.getElementById('dcutdia');
    d.value = '${bigDia.toFixed(1)}'; d.dispatchEvent(new Event('input', { bubbles: true }));
    d.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(220);
  const biggerCut = await evaluate(`(() => ({
    dia: document.getElementById('dcutdia').value,
    autoDisabled: document.getElementById('dcutauto').disabled,
    note: document.getElementById('dcutnote').textContent,
    meta: document.getElementById('dmeta').textContent,
    context: document.getElementById('dcontext').textContent,
    spec: window.__spec(),
    template: window.__dialTemplateHtml(),
    preview: document.querySelector('#dpreview svg').innerHTML
  }))()`);
  check('a custom dial diameter resizes the cut, warns against a smaller case and reaches spec and template',
    biggerCut.dia === bigDia.toFixed(1) && biggerCut.autoDisabled === false &&
      biggerCut.note.indexOf('Custom cut: Ø' + bigDia.toFixed(2) + ' mm — automatic is Ø' + autoDia.toFixed(2) +
        ' mm from the ' + autoName) !== -1 &&
      biggerCut.note.indexOf('Larger than the ' + openingNow.toFixed(2) + ' mm case opening — it will not fit.') !== -1 &&
      biggerCut.note.indexOf('Feet stay at the movement positions') !== -1 &&
      biggerCut.meta.indexOf('Dial Ø' + bigDia.toFixed(2) + ' mm (custom cut)') !== -1 &&
      /will not pass/.test(biggerCut.context) &&
      new RegExp('^Dial size \\..+ Ø' + bigDia.toFixed(2) + ' mm$', 'm').test(biggerCut.spec) &&
      new RegExp('^Dial cut \\..+ Custom — automatic cut is Ø' + autoDia.toFixed(2) + ' mm$', 'm').test(biggerCut.spec) &&
      biggerCut.template.indexOf('(custom cut)') !== -1 &&
      biggerCut.preview.indexOf('r="' + (bigDia / 2) + '"') !== -1,
    JSON.stringify({ dia: biggerCut.dia, note: biggerCut.note.slice(0, 90), auto: autoDia,
      context: biggerCut.context.slice(-40) }));
  const shapeCut = await evaluate(`(() => { const s = document.getElementById('dcutshape');
    s.value = 'square'; s.dispatchEvent(new Event('change', { bubbles: true }));
    const svg = document.querySelector('#dpreview svg');
    return { shape: document.getElementById('dcutshape').value,
      autoDisabled: document.getElementById('dcutauto').disabled,
      note: document.getElementById('dcutnote').textContent,
      meta: document.getElementById('dmeta').textContent,
      context: document.getElementById('dcontext').textContent,
      spec: window.__spec(), rects: svg.querySelectorAll('rect').length }; })()`);
  check('a custom dial shape resizes the cut to a square and names a shape mismatch with the case',
    shapeCut.shape === 'square' && shapeCut.autoDisabled === false &&
      shapeCut.note.indexOf('Custom cut: ' + bigDia.toFixed(2) + ' mm square — automatic is Ø' +
        autoDia.toFixed(2) + ' mm') !== -1 &&
      /This case is round and takes a round dial\./.test(shapeCut.note) &&
      shapeCut.meta.indexOf(bigDia.toFixed(2) + ' mm square (custom cut)') !== -1 &&
      /will not pass/.test(shapeCut.context) && /^Dial size \.+ .+ mm square$/m.test(shapeCut.spec) &&
      new RegExp('^Dial cut \\..+ Custom — automatic cut is Ø' + autoDia.toFixed(2) + ' mm$', 'm').test(shapeCut.spec) &&
      shapeCut.rects >= 1,
    JSON.stringify({ shape: shapeCut.shape, note: shapeCut.note.slice(0, 100), rects: shapeCut.rects }));
  await evaluate(`(() => { const d = document.getElementById('dcutdia');
    d.value = '99'; d.dispatchEvent(new Event('input', { bubbles: true }));
    d.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(200);
  const clampedCut = await evaluate(`(() => ({ dia: document.getElementById('dcutdia').value,
    meta: document.getElementById('dmeta').textContent }))()`);
  await openAdvanced();
  await click('#dcutauto');
  await sleep(220);
  const autoCut = await evaluate(`(() => ({
    dia: document.getElementById('dcutdia').value,
    shape: document.getElementById('dcutshape').value,
    autoDisabled: document.getElementById('dcutauto').disabled,
    note: document.getElementById('dcutnote').textContent,
    meta: document.getElementById('dmeta').textContent,
    context: document.getElementById('dcontext').textContent,
    spec: window.__spec()
  }))()`);
  check('custom dial size clamps to 45 mm and Use automatic cut restores the movement cut',
    clampedCut.dia === '45.0' && /mm square \(custom cut\)/.test(clampedCut.meta) &&
      autoCut.dia === '' && autoCut.shape === 'auto' && autoCut.autoDisabled === true &&
      /^Automatic cut:/.test(autoCut.note) && !/\(custom cut\)/.test(autoCut.meta) &&
      !/will not pass/.test(autoCut.context) &&
      !/^Dial cut /m.test(autoCut.spec) &&
      new RegExp('^Dial size \\..+ Ø' + autoDia.toFixed(2) + ' mm$', 'm').test(autoCut.spec),
    JSON.stringify({ clamped: clampedCut, auto: { dia: autoCut.dia, shape: autoCut.shape, note: autoCut.note } }));

  check('the designer footer has Print template and the header has Reset',
    /Print template/.test(dialFields.print) && dialFields.reset && dialFields.guides,
    dialFields.print.trim());
  const livePrintBtn = await evaluate(`(() => ({ button: (document.getElementById('dprintlive') || {}).textContent || '',
    note: (document.querySelector('#designer .dfoot .dnote') || {}).textContent || '' }))()`);
  await click('#dprintlive');
  await sleep(250);
  const printedDial = await evaluate(`window.desktop.lastPrint()`);
  const dialPrintToast = await evaluate(`document.getElementById('toast').textContent`);
  check('the designer prints the dial template at 100% with the scale warning',
    /Print at 100%/.test(livePrintBtn.button) && /100%/.test(livePrintBtn.note) &&
      /Fit to page/.test(livePrintBtn.note) && /50 mm/.test(livePrintBtn.note) &&
      printedDial && printedDial.title === 'Dial template' && /<title>[^<]*dial template<\/title>/.test(printedDial.html) &&
      /@page/.test(printedDial.html) && /width: 50mm/.test(printedDial.html) &&
      /Dial template sent to the printer/.test(dialPrintToast),
    JSON.stringify({ title: printedDial && printedDial.title, toast: dialPrintToast }));
  const templateHtml = await evaluate(`window.__dialTemplateHtml()`);
  const tplMatch = templateHtml.match(/viewBox="(-?[0-9.]+) (-?[0-9.]+) ([0-9.]+) ([0-9.]+)" width="([0-9.]+)mm" height="([0-9.]+)mm"/);
  const tplTrue = !!tplMatch && Number(tplMatch[3]) === Number(tplMatch[5]) &&
    Number(tplMatch[4]) === Number(tplMatch[6]) && Number(tplMatch[3]) > 20 &&
    Math.abs(Number(tplMatch[1]) + Number(tplMatch[3]) / 2) < 0.02 &&
    Math.abs(Number(tplMatch[2]) + Number(tplMatch[4]) / 2) < 0.02;
  check('the dial template is one true-size page with guides and a 50 mm scale bar',
    tplTrue && /<title>[^<]*dial template<\/title>/.test(templateHtml) &&
      templateHtml.indexOf('id="alignguides"') !== -1 &&
      templateHtml.indexOf('width: 50mm') !== -1 && templateHtml.indexOf('50 mm') !== -1 &&
      /Print at 100%/.test(templateHtml) && /@page/.test(templateHtml),
    tplMatch ? 'SVG ' + tplMatch[3] + ' mm · ' + templateHtml.length + ' bytes' : 'no true-size match');

  await click('#dguides');
  await sleep(200);
  const guidesOn = await evaluate(`(() => { const g = document.getElementById('alignguides');
    return { on: !!g, pressed: document.getElementById('dguides').getAttribute('aria-pressed'),
      lines: g ? g.querySelectorAll('line').length : 0,
      circles: g ? g.querySelectorAll('circle').length : 0,
      rects: g ? g.querySelectorAll('rect').length : 0,
      text: document.getElementById('dguides').textContent }; })()`);
  await click('#dguides');
  await sleep(200);
  const guidesOff = await evaluate(`(() => ({ on: !!document.getElementById('alignguides'),
    pressed: document.getElementById('dguides').getAttribute('aria-pressed'),
    text: document.getElementById('dguides').textContent }))()`);
  check('Show guides overlays the alignment guides in the preview and hides them again',
    guidesOn.on && guidesOn.pressed === 'true' && guidesOn.lines >= 2 && guidesOn.circles >= 1 &&
      guidesOn.rects >= 1 && guidesOn.text === 'Hide guides' && !guidesOff.on &&
      guidesOff.pressed === 'false' && guidesOff.text === 'Show guides',
    JSON.stringify({ on: guidesOn, off: guidesOff }));

  const startSpec = await evaluate(`window.__spec()`);
  await click('[data-dial-preset="blank"]');
  await sleep(220);
  const blankNow = await evaluate(`(() => { const val = (f) => { const n = document.querySelector('#dcontrols [data-field="' + f + '"]');
    return n ? n.value : null; };
    const t = document.querySelector('#dcontrols [data-field="track"]');
    return { indices: val('indices'), numerals: val('numerals'), track: t ? t.checked : null,
      color: val('color'), finish: val('finish') }; })()`);
  await click('[data-dial-preset="minutes"]');
  await sleep(220);
  const minutesNow = await evaluate(`(() => { const val = (f) => { const n = document.querySelector('#dcontrols [data-field="' + f + '"]');
    return n ? n.value : null; };
    const t = document.querySelector('#dcontrols [data-field="track"]');
    return { indices: val('indices'), numerals: val('numerals'), track: t ? t.checked : null }; })()`);
  await click('[data-dial-preset="hours"]');
  await sleep(220);
  const hoursNow = await evaluate(`(() => { const val = (f) => { const n = document.querySelector('#dcontrols [data-field="' + f + '"]');
    return n ? n.value : null; };
    const t = document.querySelector('#dcontrols [data-field="track"]');
    return { indices: val('indices'), numerals: val('numerals'), track: t ? t.checked : null }; })()`);
  check('quick marker presets set printed markers, tracks and numerals and keep colour and finish',
    blankNow.indices === 'none' && blankNow.numerals === 'none' && blankNow.track === false &&
      blankNow.color === dialFields.color && blankNow.finish === dialFields.finish &&
      minutesNow.indices === 'printed' && minutesNow.numerals === 'none' && minutesNow.track === true &&
      hoursNow.indices === 'printed' && hoursNow.numerals === 'none' && hoursNow.track === false,
    JSON.stringify({ blank: blankNow, minutes: minutesNow, hours: hoursNow }));
  await click('#dreset');
  await sleep(250);
  const resetSpec = await evaluate(`window.__spec()`);
  const resetFields = await evaluate(`(() => { const val = (f) => { const n = document.querySelector('#dcontrols [data-field="' + f + '"]');
    return n ? n.value : null; };
    const t = document.querySelector('#dcontrols [data-field="track"]');
    return { indices: val('indices'), numerals: val('numerals'), track: t ? t.checked : null }; })()`);
  check('Reset returns the design to what the dialog opened with',
    resetSpec === startSpec && resetFields.indices === dialFields.indices &&
      resetFields.numerals === dialFields.numerals && resetFields.track === dialFields.track,
    'spec ' + (resetSpec === startSpec ? 'matches' : 'differs') +
      ' · ' + JSON.stringify(resetFields));

  /* ---------------- dial designer: visible hours, marker size and spread, track styles ---------------- */

  const moveControls = await evaluate(`(() => {
    const val = (id) => { const n = document.getElementById(id); return n ? n.value : null; };
    const trackSel = document.querySelector('#dcontrols [data-field="trackStyle"]');
    const hours = [...document.querySelectorAll('#dcontrols [data-hour]')];
    return {
      size: val('dmarkersize'), spread: val('dmarkerspread'), trackSize: val('dtracksize'),
      sizeLabel: (document.getElementById('dmarkersizeval') || {}).textContent || '',
      spreadLabel: (document.getElementById('dmarkerspreadval') || {}).textContent || '',
      trackStyle: trackSel && trackSel.value,
      trackOptions: trackSel ? [...trackSel.options].map((o) => o.value) : [],
      hours: hours.map((h) => ({ h: h.getAttribute('data-hour'), checked: h.checked })),
      hval: (document.getElementById('dhoursval') || {}).textContent || ''
    };
  })()`);
  check('the designer has hour checkboxes, marker size and spread sliders, and track style choices',
    moveControls.size === '100' && moveControls.spread === '0' && moveControls.trackSize === '100' &&
      moveControls.sizeLabel === '100%' && moveControls.spreadLabel === '0.0 mm' &&
      moveControls.trackStyle === 'line' &&
      moveControls.trackOptions.join(',') === 'line,dot,subminute' &&
      moveControls.hours.length === 12 &&
      moveControls.hours.every((h, i) => h.h === String(i) && h.checked) &&
      moveControls.hval === 'All 12',
    JSON.stringify(moveControls));

  const previewAtStart = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  await evaluate(`(() => {
    [1, 2, 4, 5, 7, 8, 10, 11].forEach((i) => {
      const box = document.querySelector('#dcontrols [data-hour="' + i + '"]');
      if (!box) return;
      box.checked = false;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return true;
  })()`);
  await sleep(220);
  const markerBefore = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  await evaluate(`(() => {
    const s = document.getElementById('dmarkersize');
    const p = document.getElementById('dmarkerspread');
    s.value = '150'; s.dispatchEvent(new Event('input', { bubbles: true }));
    p.value = '1.5'; p.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const markerMoved = await evaluate(`(() => ({
    sizeLabel: document.getElementById('dmarkersizeval').textContent,
    spreadLabel: document.getElementById('dmarkerspreadval').textContent,
    hval: document.getElementById('dhoursval').textContent,
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec()
  }))()`);
  check('hour checkboxes, marker size and marker spread change the dial preview and spec',
    markerMoved.hval === '4 of 12' && markerMoved.sizeLabel === '150%' &&
      markerMoved.spreadLabel === '1.5 mm' && markerBefore !== previewAtStart &&
      markerMoved.svg !== markerBefore &&
      markerMoved.spec.indexOf('marks only at 12, 3, 6 and 9') !== -1 &&
      markerMoved.spec.indexOf('Marker size') !== -1 &&
      markerMoved.spec.indexOf('150%') !== -1 &&
      markerMoved.spec.indexOf('spread 1.50 mm in from the edge') !== -1,
    JSON.stringify({ hval: markerMoved.hval, size: markerMoved.sizeLabel,
      spread: markerMoved.spreadLabel,
      label: (markerMoved.spec.match(/^Markers.*$/m) || [''])[0] }));

  await evaluate(`(() => {
    const set = (field, value) => { const n = document.querySelector('#dcontrols [data-field="' + field + '"]');
      if (!n) return;
      if (n.type === 'checkbox') { n.checked = value; } else { n.value = value; }
      n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('pattern', 'none'); set('track', true);
    const sel = document.querySelector('#dcontrols [data-field="trackStyle"]');
    sel.value = 'dot'; sel.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(240);
  const dotNow = await evaluate(`(() => ({
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec(),
    style: document.querySelector('#dcontrols [data-field="trackStyle"]').value
  }))()`);
  await evaluate(`(() => {
    const sel = document.querySelector('#dcontrols [data-field="trackStyle"]');
    sel.value = 'subminute'; sel.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(240);
  const ticksHave = await evaluate(`(() => { const t = document.getElementById('dtrackticks');
    return !!t && { min: t.min, max: t.max, step: t.step, value: t.value }; })()`);
  await evaluate(`(() => {
    const t = document.getElementById('dtrackticks');
    const s = document.getElementById('dtracksize');
    t.value = '3'; t.dispatchEvent(new Event('input', { bubbles: true }));
    s.value = '150'; s.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const subNow = await evaluate(`(() => ({
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec(),
    ticks: document.getElementById('dtrackticks').value,
    ticksLabel: document.getElementById('dtrackticksval').textContent,
    sizeLabel: document.getElementById('dtracksizeval').textContent
  }))()`);
  check('the minute track switches between dots and sub-minute ticks in the preview and spec',
    dotNow.style === 'dot' && dotNow.svg.indexOf('<circle cx="0" cy="') !== -1 &&
      /· dots/.test(dotNow.spec) &&
      !!ticksHave && ticksHave.min === '1' && ticksHave.max === '4' &&
      ticksHave.step === '1' && ticksHave.value === '4' &&
      subNow.ticks === '3' && subNow.ticksLabel === '3' && subNow.sizeLabel === '150%' &&
      subNow.svg !== dotNow.svg &&
      /Yes · [0-9.]+ mm inset · sub-minute ticks \(3 per minute\) · tracks at 150%/.test(subNow.spec),
    (subNow.spec.match(/^Minute track.*$/m) || [''])[0]);

  await evaluate(`(() => {
    ['0', '3'].forEach((h) => {
      const b = document.querySelector('#dcontrols [data-tick-hour="' + h + '"]');
      b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return true;
  })()`);
  await sleep(220);
  const ticksSkipped = await evaluate(`(() => ({
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec(),
    val: (document.getElementById('dtickhoursval') || {}).textContent || '',
    markerVal: (document.getElementById('dhoursval') || {}).textContent || '',
    trackLines: document.querySelectorAll('#dpreview svg [data-layer="track"] line').length,
    boxes: [...document.querySelectorAll('#dcontrols [data-tick-hour]')].map((b) => ({ h: b.getAttribute('data-tick-hour'), on: b.checked }))
  }))()`);
  check('skipping an hour tick removes only the minute-track tick and keeps marker hours',
    ticksSkipped.boxes.length === 12 &&
      ticksSkipped.boxes.filter((b) => b.on).map((b) => b.h).join(',') === '0,3' &&
      ticksSkipped.val === '2 of 12' && ticksSkipped.markerVal === '4 of 12' &&
      ticksSkipped.svg !== subNow.svg && ticksSkipped.trackLines === 238 &&
      /^Minute track.*sub-minute ticks \(3 per minute\) · tracks at 150% · hour ticks skipped at 12 and 3/m.test(ticksSkipped.spec) &&
      ticksSkipped.spec.indexOf('marks only at 12, 3, 6 and 9') !== -1,
    (ticksSkipped.spec.match(/^Minute track.*$/m) || [''])[0] + ' · ' + ticksSkipped.val);

  /* ---------------- dial designer: marker groups, decorations, applied index height ---------------- */

  await click('#dreset');
  await sleep(250);
  const extraControls = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const h = document.getElementById('dindexheight');
    return {
      addGroup: !!document.getElementById('dmgadd'),
      addDeco: !!document.getElementById('ddecadd'),
      groups: c.querySelectorAll('[data-mg-field]').length,
      decos: c.querySelectorAll('[data-deco-field]').length,
      height: h ? { min: h.min, max: h.max, step: h.step, value: h.value } : null,
      text: c.textContent || ''
    };
  })()`);
  check('the designer has marker group, decoration and applied index height controls',
    extraControls.addGroup && extraControls.addDeco &&
      extraControls.groups === 0 && extraControls.decos === 0 &&
      !!extraControls.height && extraControls.height.min === '0' &&
      extraControls.height.max === '1.5' && extraControls.height.step === '0.05' &&
      extraControls.height.value === '0.40' &&
      extraControls.text.indexOf('Extra marker groups') !== -1 &&
      extraControls.text.indexOf('Decoration rings, lines and scales') !== -1 &&
      extraControls.text.indexOf('Applied index height (mm)') !== -1,
    JSON.stringify(extraControls.height));

  const beforeGroups = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  await evaluate(`(() => { document.getElementById('dmgadd').click(); return true; })()`);
  await sleep(220);
  const groupAdded = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const boxes = [...c.querySelectorAll('[data-mg-hour]')];
    return {
      types: [...c.querySelectorAll('[data-mg-field="type"]')].map((s) => s.value),
      metals: [...c.querySelectorAll('[data-mg-field="metal"]')].map((s) => s.value),
      boxes: boxes.map((b) => ({ k: b.getAttribute('data-mg-hour'), on: b.checked })),
      svg: document.querySelector('#dpreview svg').innerHTML,
      spec: window.__spec()
    };
  })()`);
  check('an extra marker group adds type, colour and hour choices and changes the dial',
    groupAdded.types.join(',') === 'triangle' && groupAdded.metals.join(',') === '' &&
      groupAdded.boxes.length === 12 &&
      groupAdded.boxes.filter((b) => b.on).map((b) => b.k).join(',') === '0:0' &&
      groupAdded.svg !== beforeGroups &&
      groupAdded.spec.indexOf('Triangle at 12') !== -1,
    JSON.stringify({ types: groupAdded.types, on: groupAdded.boxes.filter((b) => b.on).map((b) => b.k) }));
  await evaluate(`(() => {
    const setChange = (el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); };
    const boxes = [...document.querySelectorAll('#dcontrols [data-mg-hour]')];
    const b0 = boxes.find((b) => b.getAttribute('data-mg-hour') === '0:0');
    b0.checked = false; b0.dispatchEvent(new Event('change', { bubbles: true }));
    const b3 = [...document.querySelectorAll('#dcontrols [data-mg-hour]')]
      .find((b) => b.getAttribute('data-mg-hour') === '0:3');
    b3.checked = true; b3.dispatchEvent(new Event('change', { bubbles: true }));
    setChange(document.querySelector('#dcontrols [data-mg-field="type"]'), 'applied');
    setChange(document.querySelector('#dcontrols [data-mg-field="metal"]'), '#d8b46a');
    const h = document.getElementById('dindexheight');
    h.value = '1.00'; h.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(240);
  const groupEdited = await evaluate(`(() => ({
    spec: window.__spec(),
    height: document.getElementById('dindexheight').value
  }))()`);
  check('marker group type, colour, hours and applied index height reach the spec',
    groupEdited.spec.indexOf('Applied baton (Gold) at 3') !== -1 &&
      groupEdited.spec.indexOf('1.00 mm above the dial — subtracted from hand clearance') !== -1 &&
      groupEdited.height === '1.00' &&
      groupEdited.spec.indexOf('Extra markers') !== -1,
    (groupEdited.spec.match(/^(Extra markers|Applied index height).*$/gm) || []).join(' || '));

  const beforeDeco = await evaluate(`document.querySelector('#dpreview svg').innerHTML`);
  await evaluate(`(() => { document.getElementById('ddecadd').click(); return true; })()`);
  await sleep(240);
  const decoAdded = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    return {
      kinds: [...c.querySelectorAll('[data-deco-field="kind"]')].map((s) => s.value),
      metals: [...c.querySelectorAll('[data-deco-field="metal"]')].map((s) => s.value),
      dia: document.getElementById('ddeco0dia') && document.getElementById('ddeco0dia').value,
      thick: document.getElementById('ddeco0thickness') && document.getElementById('ddeco0thickness').value,
      diaLabel: (document.getElementById('ddeco0diaval') || {}).textContent || '',
      svg: document.querySelector('#dpreview svg').innerHTML,
      spec: window.__spec()
    };
  })()`);
  check('a decoration adds a ring with diameter and thickness controls',
    decoAdded.kinds.join(',') === 'ring' && decoAdded.metals.join(',') === '' &&
      decoAdded.dia === '24' && decoAdded.thick === '0.3' &&
      decoAdded.diaLabel === '24.0 mm' &&
      decoAdded.svg !== beforeDeco &&
      decoAdded.spec.indexOf('Ring Ø24.0 mm · 0.30 mm thick · print ink') !== -1,
    JSON.stringify({ dia: decoAdded.dia, thick: decoAdded.thick }));
  await evaluate(`(() => {
    const kind = document.querySelector('#dcontrols [data-deco-field="kind"]');
    kind.value = 'line'; kind.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const lineIds = await evaluate(`['ddeco0len','ddeco0thickness','ddeco0dist','ddeco0angle']
    .map((id) => id + ':' + (document.getElementById(id) ? 'yes' : 'missing')).join('|')`);
  check('a decoration can switch to a line with its own four sliders',
    lineIds === 'ddeco0len:yes|ddeco0thickness:yes|ddeco0dist:yes|ddeco0angle:yes', lineIds);
  await evaluate(`(() => {
    const set = (id, v) => { const n = document.getElementById(id); n.value = v;
      n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('ddeco0len', '8'); set('ddeco0thickness', '0.5');
    set('ddeco0dist', '8'); set('ddeco0angle', '180');
    return true;
  })()`);
  await sleep(240);
  const lineNow = await evaluate(`(() => ({
    spec: window.__spec(),
    len: (document.getElementById('ddeco0lenval') || {}).textContent || '',
    thick: (document.getElementById('ddeco0thicknessval') || {}).textContent || '',
    dist: (document.getElementById('ddeco0distval') || {}).textContent || '',
    angle: (document.getElementById('ddeco0angleval') || {}).textContent || '',
    svg: document.querySelector('#dpreview svg').innerHTML
  }))()`);
  check('decoration line sliders update their labels, the preview and the spec',
    lineNow.len === '8.0 mm' && lineNow.thick === '0.50 mm' &&
      lineNow.dist === '8.0 mm' && lineNow.angle === '180°' &&
      lineNow.spec.indexOf('Line 8.0 mm · 0.50 mm thick · 8.0 mm from centre, 6 o\'clock · print ink') !== -1 &&
      lineNow.svg.indexOf('rotate(180)') !== -1,
    JSON.stringify({ len: lineNow.len, angle: lineNow.angle }));
  await evaluate(`(() => {
    const kind = document.querySelector('#dcontrols [data-deco-field="kind"]');
    kind.value = 'tachymeter'; kind.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const scaleIds = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    return {
      options: [...c.querySelectorAll('[data-deco-field="kind"] option')].map((o) => o.value).join(','),
      sliders: ['ddeco0dia','ddeco0thickness','ddeco0len','ddeco0dist','ddeco0angle']
        .map((id) => id + ':' + (document.getElementById(id) ? 'yes' : 'missing')).join('|')
    };
  })()`);
  await evaluate(`(() => {
    const set = (id, v) => { const n = document.getElementById(id); n.value = v;
      n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('ddeco0dia', '26'); set('ddeco0thickness', '0.25');
    return true;
  })()`);
  await sleep(240);
  const scaleNow = await evaluate(`(() => ({
    dia: (document.getElementById('ddeco0diaval') || {}).textContent || '',
    thick: (document.getElementById('ddeco0thicknessval') || {}).textContent || '',
    spec: window.__spec(),
    svg: document.querySelector('#dpreview svg').innerHTML
  }))()`);
  check('a decoration can switch to a radial scale with size sliders and a printed scale',
    scaleIds.options === 'ring,line,tachymeter,pulsometer,telemeter' &&
      scaleIds.sliders === 'ddeco0dia:yes|ddeco0thickness:yes|ddeco0len:missing|ddeco0dist:missing|ddeco0angle:missing' &&
      scaleNow.dia === '26.0 mm' && scaleNow.thick === '0.25 mm' &&
      scaleNow.spec.indexOf('Tachymeter scale · Ø26.0 mm · 0.25 mm thick · print ink') !== -1 &&
      scaleNow.svg.indexOf('>500</text>') !== -1 && scaleNow.svg.indexOf('rotate(43.2)') !== -1,
    JSON.stringify({ dia: scaleNow.dia, options: scaleIds.options }));
  await evaluate(`(() => {
    document.querySelector('#dcontrols [data-mg-remove="0"]').click();
    document.querySelector('#dcontrols [data-deco-remove="0"]').click();
    return true;
  })()`);
  await sleep(240);
  const removed = await evaluate(`(() => ({
    groups: document.querySelectorAll('#dcontrols [data-mg-field]').length,
    decos: document.querySelectorAll('#dcontrols [data-deco-field]').length,
    spec: window.__spec()
  }))()`);
  check('extra markers and decorations can be removed again',
    removed.groups === 0 && removed.decos === 0 &&
      /^Extra markers.*None/m.test(removed.spec) &&
      /^Decorations.*None/m.test(removed.spec),
    (removed.spec.match(/^(Extra markers|Decorations).*$/gm) || []).join(' || '));

  /* ---------------- sector dial structure and numerals ---------------- */
  const sectorStart = await evaluate(`(() => ({
    options: [...document.querySelectorAll('#dcontrols [data-field="sector"] option')].map((o) => o.value).join(','),
    hasNums: !!document.querySelector('#dcontrols [data-field="sectorNumerals"]'),
    value: (document.querySelector('#dcontrols [data-field="sector"]') || {}).value
  }))()`);
  await evaluate(`(() => {
    const sel = document.querySelector('#dcontrols [data-field="sector"]');
    sel.value = 'cross'; sel.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const sectorShown = await evaluate(`(() => ({
    hasNums: !!document.querySelector('#dcontrols [data-field="sectorNumerals"]'),
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec()
  }))()`);
  await evaluate(`(() => {
    const box = document.querySelector('#dcontrols [data-field="sectorNumerals"]');
    box.checked = true; box.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(240);
  const sectorNow = await evaluate(`(() => ({
    checked: document.querySelector('#dcontrols [data-field="sectorNumerals"]').checked,
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec()
  }))()`);
  check('a sector dial draws its structure and quarter numerals in the preview and spec',
    sectorStart.options === 'none,circles,cross' && sectorStart.value === 'none' && !sectorStart.hasNums &&
      sectorShown.hasNums && sectorShown.svg.indexOf('data-sector="cross"') !== -1 &&
      sectorShown.svg.indexOf('data-sector-numeral=') === -1 &&
      sectorNow.checked === true && sectorNow.svg.indexOf('data-sector-numerals="1"') !== -1 &&
      sectorNow.svg.indexOf('data-sector-numeral="12"') !== -1 &&
      /^Sector \.+ Two circles and crosshair · sector numerals [0-9]+\.[0-9]{2} mm at (?:12|3|6|9)(?:, (?:12|3|6|9))*(?: and (?:12|3|6|9))?$/m.test(sectorNow.spec),
    JSON.stringify({ start: sectorStart, shown: sectorShown.hasNums }));
  await evaluate(`(() => {
    const box = document.querySelector('#dcontrols [data-field="sectorNumerals"]');
    box.checked = false; box.dispatchEvent(new Event('input', { bubbles: true }));
    const sel = document.querySelector('#dcontrols [data-field="sector"]');
    sel.value = 'none'; sel.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);

  /* ---------------- curved text, extra window, full-look presets ---------------- */
  await evaluate(`(() => {
    const set = (sel, value) => { const n = document.querySelector(sel); if (!n) throw new Error(sel);
      n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('#dcontrols [data-field="brand"]', 'AURORA');
    set('#dcontrols [data-field="sub"]', 'AUTOMATIC');
    const curve = document.querySelector('#dcontrols [data-field="curvedText"]');
    curve.checked = true; curve.dispatchEvent(new Event('input', { bubbles: true }));
    set('#dcontrols [data-field="extraWindow"]', 'moonphase');
    return true;
  })()`);
  await sleep(250);
  const curvedNow = await evaluate(`(() => ({
    svg: document.querySelector('#dpreview svg').innerHTML,
    spec: window.__spec(),
    curved: document.querySelector('#dcontrols [data-field="curvedText"]').checked,
    extra: document.querySelector('#dcontrols [data-field="extraWindow"]').value
  }))()`);
  check('curved text and an extra complication window show on the dial and in the spec',
    curvedNow.curved === true && curvedNow.extra === 'moonphase' &&
      curvedNow.svg.indexOf('data-curved="1"') !== -1 &&
      curvedNow.svg.indexOf('data-extra-window="moonphase"') !== -1 &&
      /^Extra window.*Moon phase at 6 o'clock/m.test(curvedNow.spec) &&
      /^Text layout.*Curved along the dial/m.test(curvedNow.spec),
    JSON.stringify({ curved: curvedNow.curved, extra: curvedNow.extra }));

  await evaluate(`(() => {
    const name = document.getElementById('dpresetname'); name.value = 'Night moon';
    document.getElementById('dpresetsave').click(); return true;
  })()`);
  await sleep(250);
  const presetSaved = await evaluate(`(() => ({
    count: window.__wsState.dialPresets.length,
    name: window.__wsState.dialPresets[0] && window.__wsState.dialPresets[0].name,
    pick: document.getElementById('dpresetpick').value,
    look: window.__wsState.dialPresets[0] && window.__wsState.dialPresets[0].look
  }))()`);
  await evaluate(`(() => {
    const set = (sel, value) => { const n = document.querySelector(sel); n.value = value;
      n.dispatchEvent(new Event('input', { bubbles: true })); };
    const orig = window.__wsState.dialPresets[0].look.color;
    set('#dcontrols [data-field="color"]', String(orig).toLowerCase() === '#c88f74' ? '#132a45' : '#c88f74');
    const curve = document.querySelector('#dcontrols [data-field="curvedText"]');
    curve.checked = false; curve.dispatchEvent(new Event('input', { bubbles: true }));
    set('#dcontrols [data-field="extraWindow"]', 'none');
    return true;
  })()`);
  await sleep(220);
  await evaluate(`(() => {
    const pick = document.getElementById('dpresetpick');
    pick.value = window.__wsState.dialPresets[0].id;
    document.getElementById('dpresetapply').click(); return true;
  })()`);
  await sleep(250);
  const presetApplied = await evaluate(`(() => ({
    color: document.querySelector('#dcontrols [data-field="color"]').value,
    curved: document.querySelector('#dcontrols [data-field="curvedText"]').checked,
    extra: document.querySelector('#dcontrols [data-field="extraWindow"]').value,
    spec: window.__spec()
  }))()`);
  await evaluate(`(() => { document.getElementById('dpresetremove').click(); return true; })()`);
  await sleep(250);
  const presetRemoved = await evaluate(`(() => ({
    count: window.__wsState.dialPresets.length,
    pickDisabled: document.getElementById('dpresetpick').disabled
  }))()`);
  check('full-look presets save, apply and remove the whole look',
    presetSaved.count === 1 && presetSaved.name === 'Night moon' && !!presetSaved.pick &&
      presetSaved.look && presetSaved.look.name === undefined && presetSaved.look.logo === undefined &&
      presetSaved.look.curvedText === true && presetSaved.look.extraWindow === 'moonphase' &&
      presetApplied.color.toLowerCase() === String(presetSaved.look.color).toLowerCase() &&
      presetApplied.curved === true && presetApplied.extra === 'moonphase' &&
      /^Text layout.*Curved along the dial/m.test(presetApplied.spec) &&
      /^Extra window.*Moon phase/m.test(presetApplied.spec) &&
      presetRemoved.count === 0 && presetRemoved.pickDisabled === true,
    JSON.stringify({ saved: presetSaved.count, applied: presetApplied, removed: presetRemoved.count }));

  const layerControls = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const rows = [...c.querySelectorAll('[data-layer-row]')];
    return {
      count: rows.length,
      ids: rows.map((r) => r.getAttribute('data-layer-row')),
      text: c.textContent || '',
      upDisabled: rows[0] ? rows[0].querySelector('[data-layer-up]').disabled : null,
      lastDownDisabled: rows.length ? rows[rows.length - 1].querySelector('[data-layer-down]').disabled : null
    };
  })()`);
  check('the designer lists the print layers with move and copy controls',
    layerControls.count === 10 &&
      layerControls.ids.join(',') === 'logo,text,date,windows,subdials,gmt,markers,decorations,track,surface' &&
      layerControls.text.indexOf('Print layers') !== -1 &&
      layerControls.upDisabled === true && layerControls.lastDownDisabled === true,
    JSON.stringify({ count: layerControls.count, ids: layerControls.ids.join(',') }));

  await evaluate(`(() => { document.querySelector('#dcontrols [data-layer-up="text"]').click(); return true; })()`);
  await sleep(220);
  const layerMoved = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const rows = [...c.querySelectorAll('[data-layer-row]')];
    const svg = document.querySelector('#dpreview svg').innerHTML;
    return { ids: rows.map((r) => r.getAttribute('data-layer-row')), svg: svg,
      spec: window.__spec() };
  })()`);
  check('moving a print layer up changes the preview order and the spec',
    layerMoved.ids.slice(0, 2).join(',') === 'text,logo' &&
      layerMoved.svg.indexOf('data-layer="text"') !== -1 &&
      layerMoved.svg.indexOf('data-layer="logo"') < layerMoved.svg.indexOf('data-layer="text"') &&
      /^Print layers.*Text · Logo.*— front to back/m.test(layerMoved.spec),
    layerMoved.ids.slice(0, 3).join(','));

  await evaluate(`(() => { document.querySelector('#dcontrols [data-layer-down="text"]').click(); return true; })()`);
  await sleep(220);
  const layerMovedBack = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const rows = [...c.querySelectorAll('[data-layer-row]')];
    return {
      ids: rows.map((r) => r.getAttribute('data-layer-row')),
      buttons: rows[0] ? rows[0].querySelectorAll('button').length : 0,
      inputs: c.querySelectorAll('[data-layer-row] input').length,
      spec: window.__spec()
    };
  })()`);
  check('print layers move back down and offer only Up and Down',
    layerMovedBack.ids.join(',') === 'logo,text,date,windows,subdials,gmt,markers,decorations,track,surface' &&
      layerMovedBack.buttons === 2 && layerMovedBack.inputs === 0 &&
      /^Print layers.*Logo · Text.*— front to back/m.test(layerMovedBack.spec),
    JSON.stringify({ order: layerMovedBack.ids.slice(0, 3), buttons: layerMovedBack.buttons }));

  await evaluate(`(() => {
    const set = (key, value) => { const n = document.querySelector('#dcontrols [data-element-method="' + key + '"]');
      if (!n) throw new Error(key); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('markers', 'pad-print'); set('numerals', 'engraving'); set('logo', 'decal');
    set('text', 'engraving'); set('track', 'decal'); set('decorations', 'applied');
    return true;
  })()`);
  await sleep(250);
  const methodsNow = await evaluate(`(() => ({
    selects: document.querySelectorAll('#dcontrols [data-element-method]').length,
    values: [...document.querySelectorAll('#dcontrols [data-element-method]')].map((n) => n.value).join(','),
    spec: window.__spec()
  }))()`);
  check('each dial element can take its own production method in the spec',
    methodsNow.selects === 6 &&
      methodsNow.values === 'pad-print,engraving,decal,engraving,decal,applied' &&
      /^Production methods.*Markers: Pad-print · Numerals: Engraving · Logo: Decal · Text: Engraving · Minute track: Decal · Decorations: Applied/m.test(methodsNow.spec),
    JSON.stringify({ selects: methodsNow.selects, values: methodsNow.values }));
  await evaluate(`(() => {
    const sel = document.querySelector('#dcontrols [data-field="indices"]');
    sel.value = 'applied'; sel.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  await evaluate(`(() => {
    const set = (field, value) => { const n = document.querySelector('#dcontrols [data-field="' + field + '"]');
      if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('indexFinish', 'brushed'); set('artMetal', '#d8b46a'); set('artFinish', 'satin');
    const t = document.querySelector('#dcontrols [data-element-method="text"]');
    if (t) { t.value = 'applied'; t.dispatchEvent(new Event('input', { bubbles: true })); }
    return true;
  })()`);
  await sleep(240);
  const raisedNow = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    return {
      values: ['indexFinish', 'artMetal', 'artFinish'].map((f) => c.querySelector('[data-field="' + f + '"]').value).join(','),
      options: [...c.querySelectorAll('[data-field="indexFinish"] option')].map((o) => o.value).join(','),
      artOptions: [...c.querySelectorAll('[data-field="artMetal"] option')].map((o) => o.value).join(','),
      svg: document.querySelector('#dpreview svg').innerHTML,
      spec: window.__spec()
    };
  })()`);
  check('raised indices and raised artwork take their own finish and colour in the preview and spec',
    raisedNow.options === 'polished,brushed,satin' &&
      raisedNow.artOptions === ',#dfe6ee,#d8b46a,#1d2126,#f2f4f6' &&
      raisedNow.values === 'brushed,#d8b46a,satin' &&
      raisedNow.svg.indexOf('data-raised-index="1"') !== -1 &&
      raisedNow.svg.indexOf('data-raised-finish="brushed"') !== -1 &&
      raisedNow.svg.indexOf('data-raised-art="1"') !== -1 &&
      raisedNow.svg.indexOf('data-raised-finish="satin"') !== -1 &&
      /^Raised index finish.*Brushed finish · #23282B/m.test(raisedNow.spec) &&
      /^Raised artwork.*Satin finish · Gold \(#D8B46A\) · applied to text and decorations/m.test(raisedNow.spec),
    JSON.stringify({ values: raisedNow.values, options: raisedNow.options, artOptions: raisedNow.artOptions,
      idx: raisedNow.svg.indexOf('data-raised-index="1"') !== -1,
      idxFin: raisedNow.svg.indexOf('data-raised-finish="brushed"') !== -1,
      art: raisedNow.svg.indexOf('data-raised-art="1"') !== -1,
      artFin: raisedNow.svg.indexOf('data-raised-finish="satin"') !== -1,
      rows: raisedNow.spec.match(/^Raised .*$/gm) }));
  await click('#dreset');
  await sleep(250);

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
    shape: document.querySelector('#dcontrols [data-field="shape"]').value,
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
    const set = (field, value) => { const s = document.querySelector('#dcontrols [data-field="' + field + '"]');
      s.value = value; s.dispatchEvent(new Event('input', { bubbles: true })); };
    const n = document.getElementById('dnumsize');
    set('shape', 'square'); set('numerals', 'roman'); set('layout', 'full');
    set('brand', ''); set('sub', '');
    n.value = '100'; n.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const squareRomanRects = () => evaluate(`(() => {
    const svg = document.querySelector('#dpreview svg');
    if (!svg) return [];
    return [...svg.querySelectorAll('g')].map((g) => {
      const tf = g.getAttribute('transform') || '';
      const path = g.querySelector(':scope > path[fill-rule="evenodd"]');
      const match = tf.match(/^(?:translate\\([^)]+\\) )?scale\\(([0-9.]+)\\)$/);
      if (!path || !match) return null;
      const b = path.getBoundingClientRect();
      return { key: path.getAttribute('d').slice(0, 24), tf: tf, k: Number(match[1]),
        x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
    }).filter(Boolean);
  })()`);
  const squareBefore = await squareRomanRects();
  await evaluate(`(() => { const n = document.getElementById('dnumsize');
    n.value = '120'; n.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(220);
  const squareAfter = await squareRomanRects();
  const squareAfterByKey = {};
  squareAfter.forEach((r) => { squareAfterByKey[r.key] = r; });
  const squareVisible = squareBefore.filter((a) => squareAfterByKey[a.key]);
  const squareMoves = squareVisible.map((a) => {
    const b = squareAfterByKey[a.key];
    return { dx: Math.abs(b.x - a.x), dy: Math.abs(b.y - a.y),
      sw: b.w / a.w, sh: b.h / a.h, sk: b.k / a.k };
  });
  const squareMoveMax = squareMoves.reduce((m, r) => Math.max(m, r.dx, r.dy), 0);
  const squareScaleWorst = squareMoves.reduce((m, r) => Math.max(m, Math.abs(r.sw - 1.2),
    Math.abs(r.sh - 1.2), Math.abs(r.sk - 1.2)), 0);
  const squareTraced = squareBefore.length >= 7 && squareAfter.length >= 7 &&
    squareVisible.length >= 7 &&
    squareBefore.every((a) => /^translate\([^)]+\) scale\([0-9.]+\)$/.test(a.tf)) &&
    squareAfter.every((a) => /^(?:translate\([^)]+\) )?scale\([0-9.]+\)$/.test(a.tf));
  check('the number size slider scales square Roman artwork about each numeral centre',
    squareTraced && squareScaleWorst < 0.02 && squareMoveMax < 0.5,
    squareVisible.length + ' of ' + squareBefore.length + '/' + squareAfter.length +
      ' visible numerals · centre move ' + squareMoveMax.toFixed(2) +
      ' px · scale error ' + squareScaleWorst.toFixed(3));
  await evaluate(`(() => {
    const n = document.getElementById('dnumsize'), t = document.getElementById('dtextsize');
    n.value = '100'; n.dispatchEvent(new Event('input', { bubbles: true }));
    t.value = '100'; t.dispatchEvent(new Event('input', { bubbles: true }));
    const set = (field, value) => { const s = document.querySelector('#dcontrols [data-field="' + field + '"]');
      s.value = value; s.dispatchEvent(new Event('input', { bubbles: true })); };
    set('shape', ${JSON.stringify(sizeFields.shape)});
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
    fieldOptions === 'none,soleil,squarewave,vagues,clous,barleycorn,panier', fieldOptions);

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

  await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="pattern"]');
    sel.value = 'squarewave';
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value; })()`);
  await sleep(220);
  check('choosing the square wave field draws its inner square and rail track',
    /dialSquareWaveClip/.test(await fieldPreview()));
  await evaluate(`(() => { const sel = document.querySelector('#dcontrols [data-field="pattern"]');
    sel.value = 'clous';
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    return sel.value; })()`);
  await sleep(220);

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
  await openAdvanced();
  await click('#dfacereset');
  await sleep(200);
  check('reset returns the print to the centre at full size', (await printFrame()) === restFrame,
    restFrame + ' -> ' + (await printFrame()));
  check('the shift sliders close again at full size',
    await evaluate(`document.getElementById('dfacex').disabled`));
  await openAdvanced();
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

  /* The lume preview dims the watch scene and glows the lume-filled parts. */
  const lumePreview = () => evaluate(`(() => { const svg = document.querySelector('#dpreview svg');
    const night = svg ? svg.querySelector('[data-lume="night"]') : null;
    const room = svg ? svg.querySelector('[data-lume="room"]') : null;
    const markerGlow = svg ? svg.querySelector('[data-lume="marker-glow"]') : null;
    const handGlow = svg ? svg.querySelector('[data-lume="hand-glow"]') : null;
    const handshade = svg ? svg.querySelector('[data-lume="handshade"]') : null;
    const markers = markerGlow ? markerGlow.querySelector('[data-lume="markers"]') : null;
    const hands = handGlow ? handGlow.querySelector('[data-lume="hands"]') : null;
    return { pressed: document.getElementById('dlumeview').getAttribute('aria-pressed'),
      watchPressed: document.getElementById('dwatchview').getAttribute('aria-pressed'),
      guidesDisabled: document.getElementById('dguides').disabled,
      night: !!night, roomDial: room ? !!room.querySelector('[data-watch="dial"]') : false,
      roomHands: room ? !!room.querySelector('[data-watch="hands"]') : false,
      shadeHands: handshade ? !!handshade.querySelector('[data-watch="hands"]') : false,
      markerShapes: markers ? markers.children.length : 0,
      hands: hands ? hands.children.length : 0,
      lumeFill: markers && markers.children.length ? markers.children[0].getAttribute('fill') : null,
      meta: document.getElementById('dmeta').textContent }; })()`);
  await click('#dlumeview');
  await sleep(160);
  const lumeOn = await lumePreview();
  check('the lume glow view darkens the watch scene and glows the lume parts',
    lumeOn.pressed === 'true' && lumeOn.watchPressed === 'false' && lumeOn.guidesDisabled &&
      lumeOn.night && lumeOn.roomDial && !lumeOn.roomHands && lumeOn.shadeHands &&
      lumeOn.markerShapes >= 8 && lumeOn.hands >= 2 &&
      lumeOn.lumeFill === '#d3e2b4' && /lume preview: C3 \(green\)/.test(lumeOn.meta) &&
      lumeOn.meta.indexOf('sample hands') < 0,
    JSON.stringify(lumeOn));
  await click('#dlumeview');
  await sleep(160);
  const lumeOff = await lumePreview();
  check('turning the lume glow view off brings the flat dial back',
    lumeOff.pressed === 'false' && !lumeOff.night && lumeOff.markerShapes === 0 &&
      !lumeOff.guidesDisabled && lumeOff.meta.indexOf('lume preview') < 0,
    JSON.stringify(lumeOff));
  await click('#dlumeview');
  await sleep(120);
  await click('#dwatchview');
  await sleep(160);
  const lumeToWatch = await lumePreview();
  check('turning on the watch view leaves the lume preview',
    lumeToWatch.pressed === 'false' && lumeToWatch.watchPressed === 'true' && !lumeToWatch.night &&
      /sample hands at 10:10:30/.test(lumeToWatch.meta) && lumeToWatch.meta.indexOf('lume preview') < 0,
    JSON.stringify(lumeToWatch));
  await click('#dwatchview');
  await sleep(160);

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

  /* Dial material and colour finish: base metal, paint and heat colour. */
  const materialStart = await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const m = c.querySelector('[data-field="material"]'), f = c.querySelector('[data-field="colourFinish"]');
    return { material: m ? m.value : null, finish: f ? f.value : null,
      materialOptions: m ? [...m.options].map((o) => o.value).join(',') : '',
      finishOptions: f ? [...f.options].map((o) => o.value).join(',') : '',
      note: c.textContent.indexOf('Brass · Paint · Included in the dial quote') >= 0 };
  })()`);
  check('the designer starts every dial on painted brass with a price line',
    materialStart.material === 'brass' && materialStart.finish === 'paint' &&
      materialStart.materialOptions === 'brass,copper,steel,silver' &&
      materialStart.finishOptions === 'paint,base-metal,heat-colour' && materialStart.note,
    JSON.stringify(materialStart));
  await evaluate(`(() => { const m = document.querySelector('#dcontrols [data-field="material"]');
    m.value = 'brass'; m.dispatchEvent(new Event('input', { bubbles: true }));
    const f = document.querySelector('#dcontrols [data-field="colourFinish"]');
    f.value = 'heat-colour'; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(220);
  const materialBad = await evaluate(`(() => ({ text: document.getElementById('dcontrols').textContent,
    spec: window.__spec() }))()`);
  await evaluate(`(() => { const m = document.querySelector('#dcontrols [data-field="material"]');
    m.value = 'steel'; m.dispatchEvent(new Event('input', { bubbles: true }));
    const f = document.querySelector('#dcontrols [data-field="colourFinish"]');
    f.value = 'heat-colour'; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(220);
  const materialGood = await evaluate(`(() => ({ text: document.getElementById('dcontrols').textContent,
    spec: window.__spec() }))()`);
  check('heat colour warns on brass and works on steel with its own price line',
    materialBad.text.indexOf('Brass · Heat colour · Not available on brass') >= 0 &&
      materialBad.text.indexOf('Heat colour is not available on brass: choose steel or copper') >= 0 &&
      /^Material price \.+ Not available on brass$/m.test(materialBad.spec) &&
      /^Material notes \.+ Heat colour is not available on brass: choose steel or copper/m.test(materialBad.spec) &&
      materialGood.text.indexOf('Steel · Heat colour · Guide +$34 over the dial quote') >= 0 &&
      materialGood.text.indexOf('Heat colour is not available') < 0 &&
      /^Dial material \.+ Steel · Heat colour$/m.test(materialGood.spec) &&
      /^Material price \.+ Guide \+\$34 over the dial quote$/m.test(materialGood.spec) &&
      !/^Material notes/m.test(materialGood.spec),
    JSON.stringify({ bad: materialBad.text.match(/Not available[^.]*/), good: materialGood.text.match(/Steel · Heat colour[^.]*/) }));

  /* Multi-line text blocks: several lines at 12 and 6, each with its own style. */
  const textLineStart = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('#dcontrols [data-line-row]')];
    return { rows: rows.length,
      first: rows[0] ? rows[0].querySelector('[data-line-field="text"]').value : null,
      second: rows[1] ? rows[1].querySelector('[data-line-field="text"]').value : null,
      brandField: !!document.querySelector('#dcontrols [data-field="brand"]'),
      subField: !!document.querySelector('#dcontrols [data-field="sub"]') };
  })()`);
  check('the designer starts with lines at 12 and 6 and keeps the brand and sub inputs',
    textLineStart.rows === 2 && textLineStart.first === 'AURORA' && textLineStart.second === 'AUTOMATIC' &&
      textLineStart.brandField && textLineStart.subField, JSON.stringify(textLineStart));
  await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const setLine = (i, field, value) => { const n = c.querySelector('[data-line="' + i + '"][data-line-field="' + field + '"]');
      if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    setLine(0, 'font', 'serif'); setLine(0, 'size', '120'); setLine(0, 'ink', '#c0392b'); setLine(0, 'spacing', '1.3');
    const bold = c.querySelector('[data-line="0"][data-line-field="bold"]'); bold.checked = true;
    bold.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('dlineadd12').click();
    return true;
  })()`);
  await sleep(220);
  await evaluate(`(() => {
    const c = document.getElementById('dcontrols');
    const setLine = (i, field, value) => { const n = c.querySelector('[data-line="' + i + '"][data-line-field="' + field + '"]');
      if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    setLine(2, 'text', '1765'); setLine(2, 'size', '80');
    const italic = c.querySelector('[data-line="2"][data-line-field="italic"]'); italic.checked = true;
    italic.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(220);
  const textBlock = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('#dcontrols [data-line-row]')];
    const val = (i, f) => { const n = rows[i] && rows[i].querySelector('[data-line-field="' + f + '"]');
      return n ? (n.type === 'checkbox' ? n.checked : n.value) : null; };
    const svg = document.querySelector('#dpreview svg');
    return { rows: rows.length, font: val(0, 'font'), size: val(0, 'size'), ink: val(0, 'ink'),
      spacing: val(0, 'spacing'), bold: val(0, 'bold'), third: val(2, 'text'),
      italic: val(2, 'italic'), brand: document.querySelector('#dcontrols [data-field="brand"]').value,
      sub: document.querySelector('#dcontrols [data-field="sub"]').value,
      art: svg.innerHTML, spec: window.__spec() };
  })()`);
  check('the designer adds a styled line at 12 and shows its style in the preview and spec',
    textBlock.rows === 3 && textBlock.font === 'serif' && textBlock.size === '120' &&
      textBlock.ink === '#c0392b' && textBlock.spacing === '1.3' && textBlock.bold === true &&
      textBlock.third === '1765' && textBlock.italic === true &&
      textBlock.brand === 'AURORA' && textBlock.sub === 'AUTOMATIC' &&
      /font-weight="700"[^>]*>AURORA<\/text>/.test(textBlock.art) &&
      /font-style="italic"[^>]*>1765<\/text>/.test(textBlock.art) &&
      /fill="#c0392b"/.test(textBlock.art) &&
      /^Text at 12 \.+ AURORA \(Serif\) · 1765 \(Sans-serif\)$/m.test(textBlock.spec) &&
      /^Text styles \.+ AURORA at 12 \(Serif · 120% · #C0392B · 1\.3 mm gap · bold\)/m.test(textBlock.spec) &&
      /^Text size \.+ Per line · AURORA /m.test(textBlock.spec),
    JSON.stringify({ rows: textBlock.rows, brand: textBlock.brand, style: textBlock.spec.match(/^Text styles.*$/m) }));
  await evaluate(`(() => { document.querySelector('#dcontrols [data-line-remove="2"]').click(); return true; })()`);
  await sleep(220);
  const textBlockBack = await evaluate(`(() => ({ rows: document.querySelectorAll('#dcontrols [data-line-row]').length,
    spec: window.__spec(), brand: document.querySelector('#dcontrols [data-field="brand"]').value }))()`);
  check('removing a text line takes it off the dial and out of the spec',
    textBlockBack.rows === 2 && textBlockBack.brand === 'AURORA' &&
      textBlockBack.spec.indexOf('1765') < 0 && /^Text styles/m.test(textBlockBack.spec),
    JSON.stringify({ rows: textBlockBack.rows, brand: textBlockBack.brand }));
  await click('#dreset');
  await sleep(220);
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

  /* ---------------- custom marker artwork and a lower logo ---------------- */

  const extraUpload = async (selector, field, name, svg) => {
    await evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)});
      if (!input) return false;
      const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(svg)}], ${JSON.stringify(name)}, { type: 'image/svg+xml' }));
      input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    for (let attempt = 0; attempt < 40; attempt++) {
      await sleep(100);
      const ok = await evaluate(`(() => { const n = document.querySelector('#dcontrols .${field} .dlogoname');
        return !!(n && n.textContent === ${JSON.stringify(name)}); })()`);
      if (ok) return true;
    }
    return false;
  };
  const markerSvgArt = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"><rect width="10" height="20" fill="#c33"/></svg>';
  const lowerSvgArt = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="10"><rect width="30" height="10" fill="#36c"/></svg>';
  const markerUploaded = await extraUpload('#dmarkerartinput', 'dmarkerart', 'marker-test.svg', markerSvgArt);
  const markerPreview = await evaluate(`document.querySelectorAll('#dpreview [data-marker-art]').length`);
  const markerSpec = await evaluate(`window.__spec()`);
  check('custom marker artwork uploads into the designer, preview and spec',
    markerUploaded && markerPreview > 0 && /^Marker artwork \.+ marker-test\.svg$/m.test(markerSpec) &&
      /^Marker art layout \.+ Replaces hour markers · turns with each hour/m.test(markerSpec),
    markerPreview + ' images');
  await evaluate(`(() => { const box = document.getElementById('dmarkerartturn');
    box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await sleep(180);
  const markerUprightSpec = await evaluate(`window.__spec()`);
  const markerUprightHelper = await evaluate(`(() => { const imgs = [...document.querySelectorAll('#dpreview [data-marker-art]')];
    return imgs.length > 0 && imgs.every((img) => { const p = img.parentNode;
      const t = p && p.getAttribute ? (p.getAttribute('transform') || '') : '';
      return !t.startsWith('rotate('); }); })()`);
  check('the marker artwork turn checkbox keeps the artwork upright',
    markerUprightHelper && /kept upright/.test(markerUprightSpec));
  const lowerUploaded = await extraUpload('#dlogo2input', 'dlogo2', 'lower-test.svg', lowerSvgArt);
  const lowerPreview = await evaluate(`document.querySelectorAll('#dpreview [data-logo="lower"]').length`);
  const lowerSpec = await evaluate(`window.__spec()`);
  check('the lower logo uploads and draws at 6 o\'clock beside the upper logo',
    lowerUploaded && lowerPreview === 1 && /^Lower logo \.+ lower-test\.svg$/m.test(lowerSpec) &&
      /^Lower width \.+ 4\.0 mm \(proportional\)$/m.test(lowerSpec), lowerPreview + ' lower logo');
  await evaluate(`(() => { const s = document.getElementById('dlogo2size');
    s.value = '5'; s.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(180);
  const lowerWideSpec = await evaluate(`window.__spec()`);
  check('the lower logo width slider reaches the spec',
    /^Lower width \.+ 5\.0 mm \(proportional\)$/m.test(lowerWideSpec));
  await click('#dlogo2remove');
  await openAdvanced();
  await click('#dmarkerartremove');
  check('the remove buttons clear the lower logo and marker artwork',
    (await evaluate(`!document.querySelector('#dcontrols .dlogo2 .dlogoname') &&
      !document.querySelector('#dcontrols .dmarkerart .dlogoname')`)) === true);

  const colorNowUndo = await evaluate(`document.querySelector('#dcontrols .dcolor').value`);
  const differentColor = ['#132a45', '#16342a', '#7a1f1c', '#c88f74']
    .find((c) => c.toLowerCase() !== colorNowUndo.toLowerCase());
  await click(`.dswatch[data-color="${differentColor}"]`);
  check('a new change after Undo clears Redo',
    (await evaluate(`document.getElementById('dredo').disabled`)) === true);

  /* The maker bundle copies the artwork of the dial saved to the bench: a draft still in
   * the designer has no dial artwork to send. Save a fresh design with both images, read
   * the bundle, then delete the saved row so the rest of the flow starts with an empty tray. */
  await click('#dreset');
  await sleep(220);
  const upperLogoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#3a6"/></svg>';
  await evaluate(`(() => { const input = document.getElementById('dlogoinput');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(upperLogoSvg)}], 'upper-test.svg', { type: 'image/svg+xml' }));
    input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  for (let attempt = 0; attempt < 40; attempt++) {
    await sleep(100);
    const ok = await evaluate(`(() => { const n = document.querySelector('#dcontrols .dlogo .dlogoname');
      return !!(n && n.textContent === 'upper-test.svg'); })()`);
    if (ok) break;
  }
  await extraUpload('#dmarkerartinput', 'dmarkerart', 'marker-test.svg', markerSvgArt);
  await extraUpload('#dlogo2input', 'dlogo2', 'lower-test.svg', lowerSvgArt);
  await click('#dapply');
  const extraNames = await evaluate(`window.__makerFiles().then((files) => files.map((f) => f.name))`);
  check('the maker bundle carries the marker artwork and the lower logo beside the upper logo',
    extraNames.some((n) => n.indexOf('marker-') === 0) &&
      extraNames.some((n) => n.indexOf('logo-lower-') === 0) &&
      extraNames.some((n) => n.indexOf('logo-') === 0 && n.indexOf('logo-lower-') !== 0),
    extraNames.join(','));
  await click('.tab[data-tab="dial"]');
  await click('.libstrip .librow button');
  await click('.libstrip .librow button');
  check('deleting the saved artwork dial empties the dial tray',
    ((await library()) || []).length === 0, dialCap());

  await click('#cards .card[data-action="design"]');
  const reopenedHist = await histButtons();
  check('reopening the designer starts a fresh history',
    reopenedHist.undo === true && reopenedHist.redo === true, JSON.stringify(reopenedHist));
  await click('#dclose');

  /* ---------------- use this dial ---------------- */

  await click('#cards .card[data-action="design"]');
  await typeName('Refit Dial');
  await evaluate(`(() => {
    const set = (key, value) => { const n = document.querySelector('#dcontrols [data-element-method="' + key + '"]');
      if (!n) throw new Error(key); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('markers', 'pad-print'); set('numerals', 'engraving'); set('logo', 'decal');
    set('text', 'engraving'); set('track', 'decal'); set('decorations', 'applied');
    const mat = document.querySelector('#dcontrols [data-field="material"]');
    mat.value = 'steel'; mat.dispatchEvent(new Event('input', { bubbles: true }));
    const route = document.querySelector('#dcontrols [data-field="colourFinish"]');
    route.value = 'heat-colour'; route.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(200);

  await click('#dapply');
  shelf = await library();
  check('Use this dial saves and fits the design',
    !!shelf && shelf.length === 1 && (await dialLayer()).indexOf('Refit Dial') === 0, await dialLayer());
  check('the sheet names the maker preset',
    /<th>Maker preset<\/th><td>Made to order/.test(await evaluate(`window.__buildSheet()`)),
    (await evaluate(`window.__buildSheet()`)).match(/<th>Maker preset<\/th><td>[^<]*/) || 'no row');
  const methodSheet = await evaluate(`window.__buildSheet()`);
  check('the build sheet records the chosen production methods',
    /<th>Production methods<\/th><td>Markers: Pad-print · Numerals: Engraving · Logo: Decal · Text: Engraving · Minute track: Decal · Decorations: Applied<\/td>/.test(methodSheet),
    (methodSheet.match(/<th>Production methods<\/th><td>[^<]*/) || ['no row'])[0]);
  check('the build sheet records the dial material and its price line',
    /<th>Dial material<\/th><td>Steel · Heat colour<\/td>/.test(methodSheet) &&
      /<th>Material price<\/th><td>Guide \+\$34 over the dial quote<\/td>/.test(methodSheet),
    (methodSheet.match(/<th>Dial material<\/th><td>[^<]*/) || ['no row'])[0]);

  await click('#cards .card[data-action="design"]');
  await sleep(220);
  const raisedLogoArt = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9"/></svg>';
  await evaluate(`(() => { const input = document.getElementById('dlogoinput');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(raisedLogoArt)}], 'raised-mark.svg', { type: 'image/svg+xml' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true; })()`);
  let raisedLogoName = '';
  for (let attempt = 0; attempt < 40; attempt++) {
    raisedLogoName = await evaluate(`(() => { const n = document.querySelector('#dcontrols .dlogo .dlogoname');
      return n ? n.textContent : ''; })()`);
    if (raisedLogoName === 'raised-mark.svg') break;
    await sleep(120);
  }
  const printedLogoSpec = await evaluate(`window.__spec()`);
  await evaluate(`(() => {
    const set = (field, value) => { const n = document.querySelector('#dcontrols [data-field="' + field + '"]');
      if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('artMetal', '#d8b46a'); set('artFinish', 'brushed');
    const logoMethod = document.querySelector('#dcontrols [data-element-method="logo"]');
    if (!logoMethod) throw new Error('logo method');
    logoMethod.value = 'applied'; logoMethod.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(240);
  const appliedLogoSpec = await evaluate(`window.__spec()`);
  await click('#dapply');
  shelf = await library();
  const appliedLogoSheet = await evaluate(`window.__buildSheet()`);
  check('an applied logo names its raised tint in the spec and the build sheet',
    raisedLogoName === 'raised-mark.svg' &&
      /^Colour.*As supplied — confirm single-colour print or full colour$/m.test(printedLogoSpec) &&
      /^Colour.*Applied — tinted Gold \(#D8B46A\), brushed finish · one colour only$/m.test(appliedLogoSpec) &&
      /<th>Logo colour<\/th><td>Applied — tinted Gold \(#D8B46A\), brushed finish · one colour only<\/td>/.test(appliedLogoSheet) &&
      !/<th>Logo colour<\/th>/.test(methodSheet),
    JSON.stringify({ logo: raisedLogoName,
      spec: (appliedLogoSpec.match(/^Colour .*$/m) || [''])[0],
      sheet: (appliedLogoSheet.match(/<th>Logo colour<\/th><td>[^<]*/) || ['no row'])[0],
      printedSpec: (printedLogoSpec.match(/^Colour .*$/m) || [''])[0] }));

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

  /* A template change replaces the parts, but it must not throw the reader off the dial tray:
   * the saved dials would look lost even though they are still there. */
  await pickTemplate('diver');
  check('a template change keeps the dial tray open with the saved dials in it',
    (await evaluate(`!!document.querySelector('.tab[data-tab="dial"].on')`)) &&
      ((await library()) || []).length === 2,
    await evaluate(`(document.querySelector('.tab.on') || {}).textContent`) + ' · ' +
      JSON.stringify((await library()) || []));

  /* ---------------- the designer waits for a watch design ---------------- */

  const layered = (key) => evaluate(`document.querySelector('.layer[data-goto="${key}"] .lpart').textContent.trim()`);

  /* A case the new movement cannot mount is cleared, which is how a build loses a part
   * the designer is supposed to wait for. */
  await pickTemplate('chrono');
  await click('.layer[data-goto="movement"]');
  await click('#cards .card[data-cat="movement"][data-id="st1901"]');
  check('a movement the case cannot mount leaves the case off the bench',
    (await layered('case')).indexOf('not chosen') === 0, await layered('case'));

  /* Two registers (the ST1901) and three at 6-9-12 (the 7750) are both on the chronograph
   * bench: a movement with its 30-minute at 12 needs a dial cut the same way. */
  await pickTemplate('chrono');
  await click('.tab[data-tab="movement"]');
  const chronoMoves = await evaluate(`Array.from(document.querySelectorAll('#cards .card[data-cat="movement"]')).map((n) => n.textContent.trim())`);
  check('the chronograph templates offer the two-register and 6-9-12 movements',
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
    const root = document.querySelector('#hands > g');
    const subs = root ? [...root.children].filter((g) => g.tagName === 'g' &&
      /^translate\\(/.test(g.getAttribute('transform') || '')) : [];
    const needles = subs.map((g) => /^translate\\((-?[\\d.e+-]+),(-?[\\d.e+-]+)\\)/.exec(g.getAttribute('transform') || ''))
      .filter(Boolean).map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))]);
    return { hands: subs.length,
      needles: needles,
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
    seeded.color.toLowerCase() === '#050607' && seeded.finish === 'matte' &&
      seeded.indices === 'applied' && seeded.name === '7750 twelve-register dial, black',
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

  await pickTemplate('diver');
  await click('.tab[data-tab="dial"]');
  check('with a template, movement and case the designer is available again',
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
  await clickTab('chapter');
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
  check('the saved design is written to the .watchbuild file',
    !!onDisk && onDisk.some((d) => d.name === 'Bench Save' && d.build && d.build.parts),
    onDisk && onDisk.length);

  await click('.designitem [data-design-del]');
  check('arming a design delete renames that button',
    (await evaluate(`document.querySelector('.designitem [data-design-del]').textContent.trim()`)) === 'Sure?');
  await click('.tab[data-tab="hands"]');
  check('clicking elsewhere disarms the design delete',
    (await evaluate(`document.querySelector('.designitem [data-design-del]').textContent.trim()`)) === 'Delete' &&
      (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1);

  await pickTemplate('dress');
  check('a template change moves the movement off the saved one', (await layered('movement')) !== savedMovement);

  await click('.designload[data-design]');
  check('loading the saved design puts its movement back', (await layered('movement')) === savedMovement,
    await layered('movement'));
  check('loading it also puts its template back',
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
  await clickTab('chapter');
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

  /* Save never renames: a typed name waits in the field until Rename is pressed. */
  await click('#designname');
  await cdp.send('Input.insertText', { text: 'Bench Save II' });
  await click('#designsavebtn');
  const afterTypedSave = await evaluate(`(() => ({
    names: [...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(','),
    count: document.querySelectorAll('.designitem').length,
    field: document.getElementById('designname').value,
    toast: document.getElementById('toast').textContent.trim(),
    rename: !document.getElementById('designrenamebtn').hidden
  }))()`);
  check('Save with a typed name leaves the design name alone',
    afterTypedSave.names === 'Bench Save' && afterTypedSave.count === 1 &&
      afterTypedSave.field === 'Bench Save II' && /Use Rename/.test(afterTypedSave.toast),
    JSON.stringify(afterTypedSave));
  check('Rename is on show for the saved design', afterTypedSave.rename);
  await click('#designrenamebtn');
  check('Rename changes the name of the design being worked on',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) === 'Bench Save II' &&
      (await evaluate(`document.querySelectorAll('.designitem').length`)) === 1 &&
      /“Bench Save II”/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`));
  check('the build sheet carries the library name',
    /Bench Save II/.test(await evaluate(`window.__buildSheet()`)),
    (await evaluate(`window.__buildSheet()`)).match(/<p class="sub">[^<]*/));

  /* Duplicate is how a variant starts: the original stays as it was and the copy becomes the
   * bench, so tweaking it cannot quietly change the build it came from. */
  await click('#designcopybtn');
  check('Duplicate adds a second build to the library',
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

  /* ---------------- New watch: template, saved design, or file ---------------- */

  /* Load the saved design first, so leaving it for a template proves the saved copy survives. */
  await click('.designload[data-design]');
  await click('#newwatchbtn');
  await sleep(200);
  const nwOpen = await evaluate(`(() => {
    const dlg = document.getElementById('newwatch');
    return {
      open: !dlg.hidden,
      templates: [...document.querySelectorAll('#nwtemplatelist .nwtplname')].map((n) => n.textContent.trim()),
      saved: [...document.querySelectorAll('#nwsavedlist .nwsavedname')].map((n) => n.textContent.trim()),
      file: (document.getElementById('nwopenfile') || {}).textContent || '',
      inert: [...document.querySelectorAll('.topbar, .layout, .bom')].every((n) => n.inert),
      focused: document.activeElement && document.activeElement.getAttribute('data-nwtpl')
    };
  })()`);
  check('New watch opens a dialog with every template, the saved designs and a file choice',
    nwOpen.open && nwOpen.templates.join(',') === 'Diver,Dress,Field,GMT,Chrono,Daytona' &&
      nwOpen.saved.join(',') === 'Bench Save II' && nwOpen.file === 'Open file…' &&
      nwOpen.inert && nwOpen.focused === 'diver',
    JSON.stringify(nwOpen));
  await click('#nwcancel');
  check('Cancel closes New watch and hands focus back to its button',
    await evaluate(`document.getElementById('newwatch').hidden &&
      document.activeElement === document.getElementById('newwatchbtn') &&
      ![...document.querySelectorAll('.topbar, .layout, .bom')].some((n) => n.inert)`));

  await click('#newwatchbtn');
  await click('.nwtpl[data-nwtpl="field"]');
  const nwTemplate = await evaluate(`(() => ({
    open: !document.getElementById('newwatch').hidden,
    style: window.__wsState.style,
    project: window.__wsState.project,
    names: [...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(','),
    line: document.getElementById('projectline').textContent,
    tab: (document.querySelector('.tab.on') || { getAttribute: () => '' }).getAttribute('data-tab'),
    toast: document.getElementById('toast').textContent,
    undo: !!document.querySelector('#toast .toastbtn')
  }))()`);
  check('choosing a template from New watch starts a new design and leaves the saved one alone',
    !nwTemplate.open && nwTemplate.style === 'field' && nwTemplate.project === null &&
      nwTemplate.names === 'Bench Save II' && /Not in the library yet/.test(nwTemplate.line) &&
      nwTemplate.tab === 'movement' && /Started a new watch from the Field template/.test(nwTemplate.toast) &&
      nwTemplate.undo,
    JSON.stringify(nwTemplate));

  /* The new template design can be saved under a name without touching the old one. */
  await click('#designname');
  await cdp.send('Input.insertText', { text: 'Field New' });
  await click('#designsavebtn');
  check('Save puts the new template design in the library beside the old one',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) === 'Bench Save II,Field New' &&
      /“Field New”/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`));
  await click('.designitem.current [data-design-del]');
  await click('.designitem.current [data-design-del]');
  check('deleting the new template design leaves the first saved design',
    (await evaluate(`[...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(',')`)) === 'Bench Save II');

  /* New watch also opens a saved design straight from the dialog. */
  await click('#newwatchbtn');
  await click('.nwsavedbtn[data-nwsaved]');
  const nwSaved = await evaluate(`(() => ({ open: !document.getElementById('newwatch').hidden,
    project: window.__wsState.project && window.__wsState.project.name, style: window.__wsState.style }))()`);
  check('New watch opens a saved design from the library',
    !nwSaved.open && nwSaved.project === 'Bench Save II' && nwSaved.style === 'diver',
    JSON.stringify(nwSaved));

  /* Start over is a fresh Diver design; the saved design in the library is not touched. */
  await click('#reset');
  const startedOver = await evaluate(`(() => ({ style: window.__wsState.style,
    project: window.__wsState.project,
    names: [...document.querySelectorAll('.designitem .dname')].map((n) => n.textContent.trim()).join(','),
    line: document.getElementById('projectline').textContent,
    toast: document.getElementById('toast').textContent,
    tab: (document.querySelector('.tab.on') || { getAttribute: () => '' }).getAttribute('data-tab') }))()`);
  check('Start over starts a new Diver design and keeps the saved design in the library',
    startedOver.style === 'diver' && startedOver.project === null && startedOver.names === 'Bench Save II' &&
      /Not in the library yet/.test(startedOver.line) && /Started over from the Diver template/.test(startedOver.toast) &&
      startedOver.tab === 'movement',
    JSON.stringify(startedOver));

  /* Put the chapter ring back the way the sheet checks below expect it: the ring was only
   * changed to give the bench something the saved build did not have. */
  await clickTab('chapter');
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
  await openShare();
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
  /* A directory listing can show the file before the writer has put bytes in it, so wait for
   * the PDF header before the check reads it. */
  let copiedHead = '';
  for (let attempt = 0; attempt < 40 && copiedFile && copiedHead !== '%PDF-'; attempt++) {
    try {
      copiedHead = fs.readFileSync(path.join(exportDir, copiedFile)).slice(0, 5).toString();
    } catch (error) { /* not readable yet */ }
    if (copiedHead !== '%PDF-') await sleep(100);
  }
  check('the copied file is a PDF', copied.length === 1 && copiedHead === '%PDF-',
    copiedHead || '(no bytes read)');

  /* Two clicks straight after each other: both prints are in flight at once, and the
   * same design must still end up as three sheets rather than one. */
  await openShare();
  await click('#pdfcopy');
  await openShare();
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

  /* Native true-size printing: the page warns beside the button, then sends the same A4 sheet
   * with its 50 mm bar through the print bridge. The check run records the job instead of
   * opening a dialog or reaching a printer. */
  const printUi = await evaluate(`(() => ({ note: (document.getElementById('printnote') || {}).textContent || '',
    button: (document.getElementById('printsheet') || {}).textContent || '' }))()`);
  await openShare();
  await click('#printsheet');
  await sleep(250);
  const printedSheet = await evaluate(`window.desktop.lastPrint()`);
  const printToast = await evaluate(`document.getElementById('toast').textContent`);
  check('Print at 100% warns about the scale and sends the build sheet with its 50 mm bar',
    /Print at 100%/.test(printUi.button) && /100%/.test(printUi.note) &&
      /Fit to page/.test(printUi.note) && /50 mm/.test(printUi.note) &&
      printedSheet && printedSheet.title === 'Build sheet' && /Watch build sheet/.test(printedSheet.html) &&
      /@page/.test(printedSheet.html) && /width: 50mm/.test(printedSheet.html) &&
      /sent to the printer/.test(printToast) && /50 mm bar/.test(printToast),
    JSON.stringify({ title: printedSheet && printedSheet.title, toast: printToast }));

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
    /<tr><th>Markers<\/th><td>Arabic numerals at 3, 6 and 9 · nothing between<\/td><\/tr>/.test(sheet),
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
  check('a design file names its format and version',
    buildFileJson.format === 'watch-studio-build' && buildFileJson.version === 1,
    buildFileJson.format + ' v' + buildFileJson.version);
  check('the design file carries the bench and the name it has',
    !!buildFileJson.build && !!buildFileJson.build.parts &&
      buildFileJson.build.parts.chapter === 'ch_31_min' && !!buildFileJson.name,
    buildFileJson.name);
  check('the design file carries the dial artwork, so it stands alone on another PC',
    !!buildFileJson.dial && typeof buildFileJson.dial.color === 'string' && !!buildFileJson.dial.name,
    buildFileJson.dial && buildFileJson.dial.name);

  const beforeOpen = await evaluate(`(() => { const s = window.__wsState;
    return { chapter: s.chapter, dial: s.dial, time: s.time.h + ':' + s.time.m }; })()`);
  await clickTab('chapter');
  await click('#cards .card[data-id="ch_31_0560"]');
  check('the bench moves off the file before it is opened',
    (await evaluate(`window.__wsState.chapter`)) === 'ch_31_0560');

  check('opening a design file puts its parts back on the bench',
    (await evaluate(`window.__openBuildText(${JSON.stringify(buildFileText)})`)) === true &&
      (await evaluate(`window.__wsState.chapter`)) === beforeOpen.chapter,
    await evaluate(`window.__wsState.chapter`));
  check('the file brings its dial artwork back into the dial library',
    (await evaluate(`window.__wsState.library.length`)) >= 1 &&
      /^cd_/.test(await evaluate(`window.__wsState.dial`)) &&
      (await evaluate(`window.__wsState.dial`)) === beforeOpen.dial,
    await evaluate(`window.__wsState.dial`));
  check('an opened design file joins the saved designs only when Save is pressed',
    (await evaluate(`window.__wsState.project`)) === null &&
      /Not in the library yet/.test(await evaluate(`document.getElementById('projectline').textContent`)),
    await evaluate(`document.getElementById('projectline').textContent`));

  check('a file that is not a design file is refused',
    (await evaluate(`window.__openBuildText('{"format":"something-else"}')`)) === false &&
      (await evaluate(`window.__wsState.chapter`)) === beforeOpen.chapter &&
      /not a Watch Studio design file/.test(await evaluate(`document.getElementById('toast').textContent`)),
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
  check('the maker bundle holds the design file, the dial artwork and the spec',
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

  /* The handler above read the file; the page opens it the way File → Open design file does, so it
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
      /^notes\.txt — From the maker folder\.$/m.test(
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
        : /no saved designs|bench: /.test(pickLabel)),
    pickLabel || 'no label');

  /* Put the chapter ring back the way the checks below expect it. */
  await clickTab('chapter');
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
  const CASE_FOR_LUG = { 12: 'c26ladies', 18: 'c36dress', 20: 'c40diver', 22: 'c42pilot' };
  const strapTags = {};
  const strapDrawn = {};
  let strapMovement = null;
  for (const strap of strapRows) {
    const needMovement = strap.lug === 12 ? '1f21' : 'nh35';
    if (strapMovement !== needMovement) {
      await click('.tab[data-tab="movement"]');
      await click(`#cards .card[data-id="${needMovement}"]`);
      strapMovement = needMovement;
    }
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

  await click('.tab[data-tab="movement"]');
  await click('#cards .card[data-id="nh35"]');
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

  /* ---------------- the catalog carries no asymmetric case ---------------- */

  /* The Miyota build earlier took its crown off the bench by the wrong thread, so fit
   * one the case takes before looking at where it is drawn. */
  await click('.tab[data-tab="crown"]');
  await click('#cards .card[data-id="w_sii_dt"]');
  await click('.tab[data-tab="case"]');
  check('the asymmetric case is not in the catalog',
    await evaluate(`!document.querySelector('#cards .card[data-id="c40asym"]')`));
  await click('#cards .card[data-id="c40diver"]');
  const roundCrown = await evaluate(`(() => { const g = document.querySelector('.watchsvg [data-crown]');
    return g ? g.getAttribute('data-crown') + ':' + (g.getAttribute('transform') || 'none') : 'none'; })()`);
  check('a round case keeps its crown at 3', roundCrown === '90:none', roundCrown);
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
    crownDrawn.join(' ') === 'coin:4:rect knurled:22:path onion:19:path diamond:2:path',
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

  /* A template, a library build and an opened file each take every part at once, and until now
   * the bench they took was kept nowhere. The toast offers the step back, and Ctrl+Z takes it. */
  const undoButton = `(() => { const btn = document.querySelector('#toast .toastbtn');
    return btn ? btn.textContent.trim() : ''; })()`;
  /* The toast fades in, and a fixed element still moving would take a mouse click a few pixels
   * off its button, so the click waits for it to settle. */
  const clickUndo = async () => {
    await sleep(320);
    await click('#toast .toastbtn');
  };

  await pickTemplate('diver');
  await pickTemplate('field');
  check('choosing a template offers one step back in the toast',
    (await evaluate(undoButton)) === 'Undo' &&
      (await evaluate(`window.__wsState.style`)) === 'field',
    (await evaluate(`document.querySelector('#toast').textContent`)).slice(-60));

  await clickUndo();
  const afterUndo = await evaluate(`(() => ({ style: window.__wsState.style,
    said: document.querySelector('#toast').textContent.trim(),
    btn: !!document.querySelector('#toast .toastbtn') }))()`);
  check('the step back puts the bench it replaced back',
    afterUndo.style === 'diver' && /before the Field template/.test(afterUndo.said) && !afterUndo.btn,
    afterUndo.style + ' · ' + afterUndo.said);

  await pickTemplate('gmt');
  await evaluate(`(() => { if (document.activeElement) document.activeElement.blur(); return true; })()`);
  await press('z', 'KeyZ', 90, { modifiers: 2, text: 'z' });
  check('Ctrl+Z takes the same step back',
    (await evaluate(`window.__wsState.style`)) === 'diver',
    await evaluate(`window.__wsState.style`));

  /* The library and the file are the other two ways the bench moves without a prompt. */
  await pickTemplate('diver');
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

  await pickTemplate('daytona');
  await evaluate(`window.__undoTestFile = window.__buildFileText()`);
  await pickTemplate('dress');
  await evaluate(`window.__openBuildText(window.__undoTestFile, 'Undo test.watchbuild')`);
  const openedStyle = await evaluate(`window.__wsState.style`);
  const fileOffer = await evaluate(undoButton);
  await clickUndo();
  check('opening a design file can be stepped back',
    openedStyle === 'daytona' && fileOffer === 'Undo' &&
      (await evaluate(`window.__wsState.style`)) === 'dress',
    'opened ' + openedStyle + ', back to ' + (await evaluate(`window.__wsState.style`)));
  check('the file goes with the open it came from, so the next save asks',
    (await evaluate(`window.__benchFile()`)) === '',
    'bench file: ' + (await evaluate(`window.__benchFile()`) || 'none'));

  /* ---------------- bench undo and redo for part changes ---------------- */

  const benchBtns = () => evaluate(`({ undo: document.getElementById('benchundo').disabled,
    redo: document.getElementById('benchredo').disabled, ut: document.getElementById('benchundo').title,
    rt: document.getElementById('benchredo').title })`);
  await pickTemplate('diver');
  await click('.tab[data-tab="hands"]');
  const handsStart = await evaluate(`window.__wsState.hands`);
  await click('#cards .card[data-id="h_dauphine"]');
  const handsNew = await evaluate(`window.__wsState.hands`);
  const partBtns = await benchBtns();
  check('changing a part enables bench Undo and keeps Redo off',
    handsNew === 'h_dauphine' && partBtns.undo === false && partBtns.redo === true &&
      /Undo: changing the hands/.test(partBtns.ut),
    handsStart + ' -> ' + handsNew + ' · ' + JSON.stringify(partBtns));
  await click('#benchundo');
  const undoneHands = await evaluate(`window.__wsState.hands`);
  const undoBtns = await benchBtns();
  check('bench Undo puts the old hand set back, enables Redo and keeps older steps undoable',
    undoneHands === handsStart && undoBtns.redo === false && undoBtns.undo === false &&
      /Redo: changing the hands/.test(undoBtns.rt),
    undoneHands + ' · ' + JSON.stringify(undoBtns));
  await click('#benchredo');
  check('bench Redo puts the new hand set back',
    (await evaluate(`window.__wsState.hands`)) === 'h_dauphine' &&
      (await benchBtns()).redo === true,
    await evaluate(`window.__wsState.hands`));

  await click('#cards .card[data-id="h_pencil"]');
  await evaluate(`(() => { if (document.activeElement) document.activeElement.blur(); return true; })()`);
  await press('z', 'KeyZ', 90, { modifiers: 2, text: 'z' });
  check('Ctrl+Z undoes a part change on the bench',
    (await evaluate(`window.__wsState.hands`)) === 'h_dauphine',
    await evaluate(`window.__wsState.hands`));
  await press('y', 'KeyY', 89, { modifiers: 2, text: 'y' });
  check('Ctrl+Y redoes a part change on the bench',
    (await evaluate(`window.__wsState.hands`)) === 'h_pencil',
    await evaluate(`window.__wsState.hands`));
  await typeInto('#designname', 'Bench undo guard');
  await press('z', 'KeyZ', 90, { modifiers: 2, text: 'z' });
  check('Ctrl+Z in a text field leaves the bench alone',
    (await evaluate(`window.__wsState.hands`)) === 'h_pencil',
    await evaluate(`window.__wsState.hands`));
  await evaluate(`(() => { const i = document.getElementById('designname');
    i.value = ''; i.blur(); return true; })()`);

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
    /2 parts in this design are no longer in the catalogue: case, hands\./.test(driftSaid),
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
    /1 part in this design is no longer in the catalogue: case\./.test(loadDriftSaid),
    loadDriftSaid.slice(-90));

  /* ---------------- a price rechecked against the supplier ---------------- */

  /* The catalogue is shipped data; a recheck is the user's own note over it, and every price
   * the app reads must follow it: the row, the total and the date line under the list. */
  await pickTemplate('diver');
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
    /^Watch Studio report$/m.test(text) && /^Version: \d+\.\d+\.\d+(?:-beta\.\d+)?$/m.test(text) &&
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
    /^Fit check: 2 parts block the design\. Dial not chosen yet\.$/.test(await fitsay()), await fitsay());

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
  await click('#designrenamebtn');
  const libraryNow = await evaluate(`JSON.stringify({ count: window.__wsState.designs.length,
    total: document.getElementById('total').textContent.trim() })`);

  await click('#designcomparebtn');
  const pickers = await evaluate(`(() => {
    const names = (sel) => [...document.querySelectorAll(sel + ' option')].map((o) => o.textContent.trim());
    return { open: !document.getElementById('compare').hidden, a: names('#cmpa'), b: names('#cmpb'),
      title: document.getElementById('cmtitle').textContent.trim(),
      labels: [...document.querySelectorAll('#compare .cmfield')].map((n) => n.childNodes[0].textContent.trim()),
      primary: document.querySelectorAll('#compare .primary').length,
      compareShown: !document.getElementById('designcomparebtn').hidden };
  })()`);
  check('the comparison opens with both pickers listing the library',
    pickers.open && pickers.compareShown && pickers.a.length === JSON.parse(libraryNow).count &&
      pickers.a.includes('Cmp clean') && pickers.b.includes('Cmp blocked'),
    pickers.a.join(', '));
  check('the comparison calls the whole watch designs, not builds',
    pickers.title === 'Compare two designs' && pickers.labels.join('|') === 'Design A|Design B',
    JSON.stringify({ title: pickers.title, labels: pickers.labels }));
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
      total: cells(0), parts: cells(2), fit: cells(3), notes: cells(4),
      required: CATEGORIES.filter((c) => c.required).length,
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
      side.fit[1] === '2 parts block the design.',
    side.fit.join(' | '));
  check('the parts that block a build are named beside it',
    /Dial not chosen yet\./.test(side.notes[1]) && side.notes[0] === '—',
    side.notes.join(' | '));
  check('the comparison counts the required parts each design has chosen',
    side.labels[2] === 'Required parts' && side.parts[0] === side.required + ' of ' + side.required &&
      side.parts[1] === (side.required - 2) + ' of ' + side.required,
    side.labels[2] + ' · ' + side.parts.join(' | ') + ' of ' + side.required);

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

  /* ---------------- Mercedes hands match the Namoki Mods photo ---------------- */

  /* The photo shows a ringed, lume-filled hour hand with a pointed spear tip and three-spoke
   * star, a plain sword minute hand with a long lume window and no ring, and a thin seconds
   * hand with a lume dot in a metal ring. Read the three rotating hand groups back. */
  const mercedesBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_mercedes review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_mercedes', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(mercedesBuild))})`);
  const mercedesHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1 });
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]) };
  })()`);
  check('Mercedes hands draw a ringed spear hour hand, a plain sword minute hand and a lume-dot seconds hand',
    !!mercedesHands && mercedesHands.count === 3 &&
      mercedesHands.hour.polygons === 2 && mercedesHands.hour.circles === 1 &&
      mercedesHands.hour.lines === 6 && mercedesHands.hour.rects === 2 &&
      mercedesHands.minute.polygons === 1 && mercedesHands.minute.circles === 0 && mercedesHands.minute.rects === 1 &&
      mercedesHands.second.circles === 3 && mercedesHands.second.lines === 2 && mercedesHands.second.polygons === 0,
    JSON.stringify(mercedesHands));

  /* ---------------- Baton hands match the Namoki Mods photo ---------------- */

  /* The photo shows straight flat baton hour and minute hands with lume windows, and a
   * plain tapered needle seconds hand with a flat tail and no lume dot or lollipop. */
  const batonBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_baton review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_baton', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(batonBuild))})`);
  const batonHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#d9dbd5"]').length : -1 });
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]) };
  })()`);
  check('Baton hands draw flat baton hour and minute hands with lume windows and a plain tapered needle seconds hand',
    !!batonHands && batonHands.count === 3 &&
      batonHands.hour.rects === 2 && batonHands.hour.lumeRects === 1 &&
      batonHands.hour.circles === 0 && batonHands.hour.polygons === 0 &&
      batonHands.minute.rects === 2 && batonHands.minute.lumeRects === 1 &&
      batonHands.minute.circles === 0 && batonHands.minute.polygons === 0 &&
      batonHands.second.polygons === 1 && batonHands.second.rects === 1 &&
      batonHands.second.circles === 0 && batonHands.second.lines === 0,
    JSON.stringify(batonHands));

  /* ---------------- VK gold baton chrono hands match the Namoki Mods photo ---------------- */

  /* The photo shows equal-width gold baton hour and minute hands with grey lume windows, a
   * tapered gold chronograph needle with a flat tail (no lollipop), and three small gold
   * sub-dial needles with round hubs. */
  const chronoGoldBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_chrono_gold review',
    build: { style: 'daytona', parts: { movement: 'vk63', case: 'c39daytona', dial: 'd_panda',
      hands: 'h_chrono_gold', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(chronoGoldBuild))})`);
  const chronoGoldHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#b0a793"]').length : -1 });
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), centre: shape(groups[2]),
      subCount: subs.length, sub: shape(subs[0]) };
  })()`);
  check('VK gold baton chrono hands draw equal-width lume batons, a plain tapered centre needle and three hub sub-dial needles',
    !!chronoGoldHands && chronoGoldHands.count === 3 &&
      chronoGoldHands.hour.rects === 2 && chronoGoldHands.hour.lumeRects === 1 &&
      chronoGoldHands.minute.rects === 2 && chronoGoldHands.minute.lumeRects === 1 &&
      chronoGoldHands.centre.polygons === 1 && chronoGoldHands.centre.rects === 1 &&
      chronoGoldHands.centre.circles === 0 && chronoGoldHands.centre.lines === 0 &&
      chronoGoldHands.subCount === 3 && chronoGoldHands.sub.polygons === 1 &&
      chronoGoldHands.sub.rects === 1 && chronoGoldHands.sub.circles === 2 && chronoGoldHands.sub.lines === 0,
    JSON.stringify(chronoGoldHands));

  /* ---------------- Ronda baton hands match the eBay photo ---------------- */

  /* The photo shows straight baton hour and minute hands with a ring hub, a long lume
   * window toward the tip, a short narrow beak tip and no tail past the pivot, plus a thin
   * seconds needle with an open ring counterweight on its tail. */
  const rondaBatonBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_ronda_baton review',
    build: { style: 'diver', parts: { movement: 'r515', case: 'c36quartz', dial: 'd_qt_ivory',
      hands: 'h_ronda_baton', crystal: 'x_sapph_30', crown: 'w_sii_dt', strap: 's_leather_18' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(rondaBatonBuild))})`);
  const rondaBatonHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#becedd"]').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1 });
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]) };
  })()`);
  check('Ronda baton hands draw beak-tipped lume batons with no tail and a ring-counterweight seconds needle',
    !!rondaBatonHands && rondaBatonHands.count === 3 &&
      rondaBatonHands.hour.polygons === 1 && rondaBatonHands.hour.rects === 1 &&
      rondaBatonHands.hour.lumeRects === 1 && rondaBatonHands.hour.circles === 0 &&
      rondaBatonHands.minute.polygons === 1 && rondaBatonHands.minute.rects === 1 &&
      rondaBatonHands.minute.lumeRects === 1 && rondaBatonHands.minute.circles === 0 &&
      rondaBatonHands.second.polygons === 1 && rondaBatonHands.second.rects === 1 &&
      rondaBatonHands.second.circles === 2 && rondaBatonHands.second.ringCircles === 2 &&
      rondaBatonHands.second.lumeRects === 0,
    JSON.stringify(rondaBatonHands));

  /* ---------------- Gilt Mercedes hands match the Namoki Mods photo ---------------- */

  /* The photo shows the same Mercedes family in a pale gilt finish: a lume-filled ring hour
   * hand with a thicker rim, a slim sword minute hand with a narrow lume window, and a fine
   * seconds needle with a lume-dot ring and a round tail weight. Lengths follow the photo:
   * short hour, long minute, slightly longer seconds. */
  const mercedesGiltBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_mercedes_gilt review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_mercedes_gilt', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(mercedesGiltBuild))})`);
  const mercedesGiltHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#e6e7d4"]').length : -1,
      lumeCircles: g ? g.querySelectorAll('circle[fill="#e6e7d4"]').length : -1,
      lumePolygons: g ? g.querySelectorAll('polygon[fill="#e6e7d4"]').length : -1 });
    let blade = 0;
    const mp = groups[1] && groups[1].querySelector('polygon');
    if (mp) {
      const xs = (mp.getAttribute('points') || '').trim().split(' ')
        .map((p) => Math.abs(Number(p.split(',')[0])));
      blade = Math.max(...xs);
    }
    const row = CATALOG.hands.find((h) => h.id === 'h_mercedes_gilt');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      blade, len: row && row.len, lume: row && row.lume };
  })()`);
  check('Gilt Mercedes hands draw a lume-filled ring hour hand, a slim lume-window minute hand and photo lengths',
    !!mercedesGiltHands && mercedesGiltHands.count === 3 &&
      mercedesGiltHands.hour.polygons === 2 && mercedesGiltHands.hour.circles === 1 &&
      mercedesGiltHands.hour.lines === 6 && mercedesGiltHands.hour.rects === 2 &&
      mercedesGiltHands.hour.lumeRects === 1 && mercedesGiltHands.hour.lumeCircles === 1 &&
      mercedesGiltHands.hour.lumePolygons === 1 &&
      mercedesGiltHands.minute.polygons === 1 && mercedesGiltHands.minute.circles === 0 &&
      mercedesGiltHands.minute.rects === 1 && mercedesGiltHands.minute.lumeRects === 1 &&
      mercedesGiltHands.second.circles === 3 && mercedesGiltHands.second.lumeCircles === 1 &&
      mercedesGiltHands.blade < mercedesGiltHands.len.m * 0.07 &&
      mercedesGiltHands.len.h === 8.2 && mercedesGiltHands.len.m === 12.5 &&
      mercedesGiltHands.len.s === 13.2 && mercedesGiltHands.lume === '#e6e7d4',
    JSON.stringify(mercedesGiltHands));

  /* ---------------- White Mercedes hands match the AliExpress photo ---------------- */

  /* The photo shows a white Mercedes set with green C3 lume for NH35/34/36: a lume-filled
   * ring hour hand with the ring near the tip and a slim shaft, a sword minute hand with a
   * wide lume window, and a fine seconds needle with a bigger lollipop ring and a long ball
   * tail. Lengths follow the photo: 8.8/12.5/12.7 mm. */
  const mercedesWhiteBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_mercedes_white review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_mercedes_white', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(mercedesWhiteBuild))})`);
  const mercedesWhiteHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#e3e6d1"]').length : -1,
      lumeCircles: g ? g.querySelectorAll('circle[fill="#e3e6d1"]').length : -1,
      lumePolygons: g ? g.querySelectorAll('polygon[fill="#e3e6d1"]').length : -1 });
    const num = (el, a) => Number(el && el.getAttribute(a));
    const mp = groups[1] && groups[1].querySelector('polygon');
    let blade = 0;
    if (mp) blade = Math.max(...(mp.getAttribute('points') || '').trim().split(' ')
      .map((p) => Math.abs(Number(p.split(',')[0]))));
    const hr = groups[0] && groups[0].querySelector('circle');
    const hrRect = groups[0] && groups[0].querySelector('rect');
    const mr = groups[1] && groups[1].querySelector('rect[fill="#e3e6d1"]');
    const secCircles = groups[2] ? [...groups[2].querySelectorAll('circle')] : [];
    const ball = secCircles.length ? secCircles[secCircles.length - 1] : null;
    const row = CATALOG.hands.find((h) => h.id === 'h_mercedes_white');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      blade, lumeHalf: num(mr, 'width') / 2, ringR: num(hr, 'r') + num(hr, 'stroke-width') / 2,
      ringCy: Math.abs(num(hr, 'cy')), shaftHalf: Math.abs(num(hrRect, 'x')),
      ballR: num(ball, 'r'), ballCy: num(ball, 'cy'),
      len: row && row.len, lume: row && row.lume, color: row && row.color };
  })()`);
  check('White Mercedes hands draw the photo ring, wide lume blade and long-tail seconds at photo lengths',
    !!mercedesWhiteHands && mercedesWhiteHands.count === 3 &&
      mercedesWhiteHands.hour.polygons === 2 && mercedesWhiteHands.hour.circles === 1 &&
      mercedesWhiteHands.hour.lines === 6 && mercedesWhiteHands.hour.rects === 2 &&
      mercedesWhiteHands.hour.lumeRects === 1 && mercedesWhiteHands.hour.lumeCircles === 1 &&
      mercedesWhiteHands.hour.lumePolygons === 1 &&
      mercedesWhiteHands.minute.polygons === 1 && mercedesWhiteHands.minute.circles === 0 &&
      mercedesWhiteHands.minute.rects === 1 && mercedesWhiteHands.minute.lumeRects === 1 &&
      mercedesWhiteHands.second.circles === 3 && mercedesWhiteHands.second.lumeCircles === 1 &&
      mercedesWhiteHands.ringCy > mercedesWhiteHands.len.h * 0.62 &&
      mercedesWhiteHands.ringCy < mercedesWhiteHands.len.h * 0.68 &&
      mercedesWhiteHands.ringR > mercedesWhiteHands.len.h * 0.14 &&
      mercedesWhiteHands.ringR < mercedesWhiteHands.len.h * 0.17 &&
      mercedesWhiteHands.shaftHalf < mercedesWhiteHands.len.h * 0.07 &&
      mercedesWhiteHands.lumeHalf > mercedesWhiteHands.blade * 0.5 &&
      mercedesWhiteHands.lumeHalf < mercedesWhiteHands.blade * 0.8 &&
      mercedesWhiteHands.ballCy > mercedesWhiteHands.len.s * 0.3 &&
      mercedesWhiteHands.ballR < mercedesWhiteHands.len.s * 0.04 &&
      mercedesWhiteHands.len.h === 8.8 && mercedesWhiteHands.len.m === 12.5 &&
      mercedesWhiteHands.len.s === 12.7 && mercedesWhiteHands.lume === '#e3e6d1' &&
      mercedesWhiteHands.color === '#f2f4f6',
    JSON.stringify(mercedesWhiteHands));

  /* ---------------- Gilt baton hands match the Watch-Modz photo ---------------- */

  /* The photo shows polished gold baton hands for NH35 with BGW9 lume: blades that taper
   * from the tip to a ring hub, long lume slots that start near the tip, and long tail
   * stubs wider than the blade; the seconds needle tapers to a point and has no lume.
   * Lengths follow the photo: 7.8/12.0/12.6 mm. */
  const batonGiltBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_baton_gilt review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_baton_gilt', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(batonGiltBuild))})`);
  const batonGiltHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#ecead8"]').length : -1 });
    const halves = (el) => [...new Set((el.getAttribute('points') || '').trim().split(' ')
      .map((p) => Math.abs(Number(p.split(',')[0]))))].sort((a, b) => a - b);
    const hp = groups[0] && groups[0].querySelector('polygon');
    const hx = hp ? halves(hp) : [0, 0];
    const hr = groups[0] ? [...groups[0].querySelectorAll('rect')] : [];
    const htail = hr.find((r) => Number(r.getAttribute('y')) === 0);
    const hlume = hr.find((r) => r.getAttribute('fill') === '#ecead8');
    const sp = groups[2] && groups[2].querySelector('polygon');
    const sx = sp ? halves(sp) : [0, 0];
    const srect = groups[2] && groups[2].querySelector('rect');
    const row = CATALOG.hands.find((h) => h.id === 'h_baton_gilt');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      hTipHalf: hx[0], hBaseHalf: hx[hx.length - 1],
      hTailW: Number(htail && htail.getAttribute('width')), hTailH: Number(htail && htail.getAttribute('height')),
      hLumeY: hlume ? Number(hlume.getAttribute('y')) : 0,
      sTipHalf: sx[0], sHubHalf: sx[sx.length - 1],
      sTailW: Number(srect && srect.getAttribute('width')), sTailH: Number(srect && srect.getAttribute('height')),
      len: row && row.len, lume: row && row.lume, color: row && row.color };
  })()`);
  check('Gilt baton hands draw tapered gold blades with tip-side lume slots, long tail stubs and a pointed seconds needle',
    !!batonGiltHands && batonGiltHands.count === 3 &&
      batonGiltHands.hour.polygons === 1 && batonGiltHands.hour.rects === 2 && batonGiltHands.hour.circles === 1 &&
      batonGiltHands.hour.lumeRects === 1 &&
      batonGiltHands.minute.polygons === 1 && batonGiltHands.minute.rects === 2 && batonGiltHands.minute.circles === 1 &&
      batonGiltHands.minute.lumeRects === 1 &&
      batonGiltHands.second.polygons === 1 && batonGiltHands.second.rects === 1 && batonGiltHands.second.circles === 1 &&
      batonGiltHands.second.lumeRects === 0 &&
      batonGiltHands.hTipHalf < batonGiltHands.hBaseHalf &&
      batonGiltHands.hTailW > batonGiltHands.hBaseHalf * 2 &&
      batonGiltHands.hTailH > 2.5 &&
      batonGiltHands.hLumeY < -batonGiltHands.len.h * 0.9 &&
      batonGiltHands.sTipHalf < batonGiltHands.sHubHalf * 0.5 &&
      batonGiltHands.sTailH > 3.5 && batonGiltHands.sTailW < 0.6 &&
      batonGiltHands.len.h === 7.8 && batonGiltHands.len.m === 12.0 &&
      batonGiltHands.len.s === 12.6 && batonGiltHands.lume === '#ecead8' &&
      batonGiltHands.color === '#e3c63d',
    JSON.stringify(batonGiltHands));

  /* ---------------- Gilt dauphine hands match the Namoki Mods photo ---------------- */

  /* The photo shows polished gilt pitched dauphine hands with no lume: hour and minute
   * blades that widen from the tip to a broad hub hole and end in a short pointed tail,
   * and a flat seconds needle that narrows to the tip, over a round hub boss, with a
   * paddle tail and no lume dot. Lengths follow the listing and the photo: 8.5/12.5/12.5 mm. */
  const dauphineGiltBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_dauphine_gilt review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_dauphine_gilt', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(dauphineGiltBuild))})`);
  const dauphineGiltHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1 });
    const ptsOf = (g) => { const p = g ? g.querySelector('polygon') : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const blade = (g) => { const pts = ptsOf(g);
      if (!pts.length) return { w: 0, tail: 0, tip: 0 };
      return { half: Math.max(...pts.map((p) => Math.abs(p[0]))),
        tail: Math.max(...pts.map((p) => p[1])), tip: Math.min(...pts.map((p) => p[1])) }; };
    const spare = (g) => { const pts = ptsOf(g);
      if (!pts.length) return { tipHalf: 0, hubHalf: 0 };
      const tipY = Math.min(...pts.map((p) => p[1]));
      const row = (y) => Math.abs(pts.find((p) => p[1] === y)[0]);
      return { tipHalf: row(tipY), hubHalf: row(0) }; };
    const hb = blade(groups[0]), mb = blade(groups[1]), sb = spare(groups[2]);
    const srect = groups[2] ? groups[2].querySelector('rect') : null;
    const boss = groups[2] ? groups[2].querySelector('circle') : null;
    const row = CATALOG.hands.find((h) => h.id === 'h_dauphine_gilt');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      hHalf: hb.half, hTail: hb.tail, hTip: hb.tip, mHalf: mb.half, mTail: mb.tail, mTip: mb.tip,
      sTipHalf: sb.tipHalf, sHubHalf: sb.hubHalf,
      sTailW: Number(srect && srect.getAttribute('width')), sTailH: Number(srect && srect.getAttribute('height')),
      bossR: Number(boss && boss.getAttribute('r')),
      len: row && row.len, color: row && row.color, price: row && row.price, lume: row && row.lume };
  })()`);
  check('Gilt dauphine hands draw pitched blades widest at the hub hole, short pointed tails and a paddle-tail seconds needle',
    !!dauphineGiltHands && dauphineGiltHands.count === 3 &&
      dauphineGiltHands.hour.polygons === 2 && dauphineGiltHands.hour.rects === 0 &&
      dauphineGiltHands.minute.polygons === 2 && dauphineGiltHands.minute.rects === 0 &&
      dauphineGiltHands.second.polygons === 1 && dauphineGiltHands.second.rects === 1 &&
      dauphineGiltHands.second.circles === 1 && dauphineGiltHands.second.lines === 0 &&
      dauphineGiltHands.hHalf > 1.1 && dauphineGiltHands.hHalf < 1.2 &&
      dauphineGiltHands.hHalf > dauphineGiltHands.mHalf &&
      dauphineGiltHands.mHalf > 0.85 && dauphineGiltHands.mHalf < 0.93 &&
      dauphineGiltHands.hTail > 2.5 && dauphineGiltHands.hTail < 2.7 &&
      dauphineGiltHands.mTail > 2.5 && dauphineGiltHands.mTail < 2.7 &&
      Math.abs(dauphineGiltHands.hTip) === 8.5 && Math.abs(dauphineGiltHands.mTip) === 12.5 &&
      dauphineGiltHands.sHubHalf > dauphineGiltHands.sTipHalf * 2 &&
      dauphineGiltHands.sTailH > 3.0 && dauphineGiltHands.sTailW < 0.8 &&
      dauphineGiltHands.bossR > 0.5 && dauphineGiltHands.bossR < 0.65 &&
      dauphineGiltHands.len.h === 8.5 && dauphineGiltHands.len.m === 12.5 &&
      dauphineGiltHands.len.s === 12.5 && dauphineGiltHands.color === '#e3d2af' &&
      dauphineGiltHands.price === 27 && dauphineGiltHands.lume === undefined,
    JSON.stringify(dauphineGiltHands));

  /* ---------------- Rose-gold leaf hands match the Namoki Mods photo ---------------- */

  /* The photo shows polished rose-gold leaf hands with no lume: hour and minute blades that
   * swell to their widest point and narrow into an open ring hub (no tail), and a seconds
   * hand with a thin tapering needle, a round hub boss with a pin hole, and a paddle tail
   * with a bevelled end. Lengths follow the listing and the photo: 9/13/13 mm. */
  const leafRoseBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_leaf_rose review',
    build: { style: 'diver', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_leaf_rose', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(leafRoseBuild))})`);
  const leafRoseHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ paths: g ? g.querySelectorAll('path').length : -1,
      polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1 });
    const blade = (g) => { const p = g ? g.querySelector('path') : null;
      const d = p ? (p.getAttribute('d') || '') : '';
      const n = d.match(/-?\\d+(?:\\.\\d+)?/g) || [];
      const ring = g ? g.querySelector('circle') : null;
      return { tip: Number(n[1]), half: Number(n[4]), wy: Number(n[5]), neck: Number(n[8]), ringR: Number(n[9]),
        ring: Number(ring && ring.getAttribute('r')), ringW: Number(ring && ring.getAttribute('stroke-width')) }; };
    const hb = blade(groups[0]), mb = blade(groups[1]);
    const polys = groups[2] ? [...groups[2].querySelectorAll('polygon')].map((p) => (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))) : [];
    const needles = polys[0] || [], paddle = polys[1] || [];
    const circles = groups[2] ? [...groups[2].querySelectorAll('circle')].map((c) => Number(c.getAttribute('r'))) : [];
    const needleHalf = (row) => [...new Set(needles.map((p) => p[1] === row ? Math.abs(p[0]) : null).filter((v) => v !== null))];
    const row = CATALOG.hands.find((h) => h.id === 'h_leaf_rose');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      hTip: hb.tip, hHalf: hb.half, hWy: hb.wy, hNeck: hb.neck, hRingR: hb.ringR, hRing: hb.ring, hRingW: hb.ringW,
      mTip: mb.tip, mHalf: mb.half, mWy: mb.wy, mNeck: mb.neck, mRingR: mb.ringR, mRing: mb.ring, mRingW: mb.ringW,
      sTipHalf: Math.min(...needles.map((p) => Math.abs(p[0]))),
      sHubHalf: Math.max(...needles.map((p) => Math.abs(p[0]))),
      sTail: Math.max(...paddle.map((p) => p[1])), sTailW: Math.max(...paddle.map((p) => Math.abs(p[0]))),
      sCircles: circles.sort((a, b) => a - b),
      len: row && row.len, color: row && row.color, price: row && row.price, lume: row && row.lume };
  })()`);
  check('Rose-gold leaf hands draw swelled blades into open ring hubs and a bossed seconds hand with a paddle tail',
    !!leafRoseHands && leafRoseHands.count === 3 &&
      leafRoseHands.hour.paths === 2 && leafRoseHands.hour.circles === 1 &&
      leafRoseHands.hour.polygons === 0 && leafRoseHands.hour.rects === 0 &&
      leafRoseHands.minute.paths === 2 && leafRoseHands.minute.circles === 1 &&
      leafRoseHands.minute.polygons === 0 && leafRoseHands.minute.rects === 0 &&
      leafRoseHands.second.polygons === 2 && leafRoseHands.second.circles === 2 &&
      leafRoseHands.second.rects === 0 && leafRoseHands.second.lines === 0 &&
      leafRoseHands.hTip === -9 && leafRoseHands.mTip === -13 &&
      leafRoseHands.hHalf > 0.42 && leafRoseHands.hHalf < 0.44 &&
      leafRoseHands.mHalf > 0.40 && leafRoseHands.mHalf < 0.42 &&
      leafRoseHands.hWy > -3.75 && leafRoseHands.hWy < -3.64 &&
      leafRoseHands.hNeck > 0.28 && leafRoseHands.hNeck < 0.3 &&
      leafRoseHands.mNeck > 0.24 && leafRoseHands.mNeck < 0.26 &&
      leafRoseHands.hRingR === -1.11 && leafRoseHands.hRing >= 0.95 && leafRoseHands.hRing <= 0.96 &&
      leafRoseHands.hRingW > 0.3 && leafRoseHands.hRingW < 0.32 &&
      leafRoseHands.mRingR === -0.86 && leafRoseHands.mRing >= 0.65 && leafRoseHands.mRing <= 0.66 &&
      leafRoseHands.mRingW > 0.4 && leafRoseHands.mRingW < 0.42 &&
      leafRoseHands.sTipHalf > 0.1 && leafRoseHands.sTipHalf < 0.12 &&
      leafRoseHands.sHubHalf > 0.19 && leafRoseHands.sHubHalf < 0.21 &&
      leafRoseHands.sTail > 4.6 && leafRoseHands.sTail < 4.65 &&
      leafRoseHands.sTailW > 0.3 && leafRoseHands.sTailW < 0.32 &&
      leafRoseHands.sCircles.length === 2 && leafRoseHands.sCircles[0] > 0.17 &&
      leafRoseHands.sCircles[0] < 0.19 && leafRoseHands.sCircles[1] > 0.68 && leafRoseHands.sCircles[1] < 0.7 &&
      leafRoseHands.len.h === 9 && leafRoseHands.len.m === 13 &&
      leafRoseHands.len.s === 13 && leafRoseHands.color === '#e1c5aa' &&
      leafRoseHands.price === 22 && leafRoseHands.lume === undefined,
    JSON.stringify(leafRoseHands));

  /* ---------------- GMT pencil hands match the Etsy photo ---------------- */

  /* The photo shows heat-blued pencil hands with ring hubs and a steel GMT hand: the hour blade
   * is 1.32 mm wide at 5.5 mm from the pivot into a 2.60 mm ring; the minute blade is 1.14 mm
   * wide at 7.4 mm into a 2.16 mm ring; the seconds hand is a thin needle with a 1.36 mm hub
   * dot and an 8.0 mm tail ending in a 1.58 mm crescent that opens away from the pivot; the GMT
   * hand is steel with a wire ring 3.00 mm across and a solid blue arrowhead, with no lume.
   * Lengths follow the photo with the minute anchored at 12.7 mm: 8.6/12.7/13.4 + 12.3 mm GMT. */
  const gmtPencilBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_gmt_pencil review',
    build: { style: 'diver', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_gmt_pencil', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(gmtPencilBuild))})`);
  const gmtPencilHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      paths: g ? g.querySelectorAll('path').length : -1 });
    const blade = (g) => { const p = g ? g.querySelector('polygon') : null;
      const pts = p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
      const ring = g ? g.querySelector('circle') : null;
      return { tip: pts.length ? Math.min(...pts.map((s) => s[1])) : 0,
        half: pts.length ? Math.max(...pts.map((s) => Math.abs(s[0]))) : 0, pts: pts.length,
        ring: Number(ring && ring.getAttribute('r')), ringW: Number(ring && ring.getAttribute('stroke-width')) }; };
    const hb = blade(groups[0]), mb = blade(groups[1]);
    const sLines = groups[2] ? [...groups[2].querySelectorAll('line')].map((l) => ({ y1: Number(l.getAttribute('y1')), y2: Number(l.getAttribute('y2')), w: Number(l.getAttribute('stroke-width')) })) : [];
    const sDot = groups[2] ? groups[2].querySelector('circle') : null;
    const sArc = groups[2] ? groups[2].querySelector('path') : null;
    const gRect = groups[3] ? groups[3].querySelector('rect') : null;
    const gArrow = groups[3] ? groups[3].querySelector('polygon') : null;
    const gRing = groups[3] ? groups[3].querySelector('circle') : null;
    const arrow = gArrow ? (gArrow.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const row = CATALOG.hands.find((h) => h.id === 'h_gmt_pencil');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]), gmt: shape(groups[3]),
      hTip: hb.tip, hHalf: hb.half, hPts: hb.pts, hRing: hb.ring, hRingW: hb.ringW,
      mTip: mb.tip, mHalf: mb.half, mRing: mb.ring, mRingW: mb.ringW,
      sLineY1: Math.max(...sLines.map((l) => l.y1)), sLineY2: Math.min(...sLines.map((l) => l.y2)),
      sNeedle: Math.min(...sLines.map((l) => l.w)),
      sDot: Number(sDot && sDot.getAttribute('r')),
      sArc: sArc ? String(sArc.getAttribute('d')) : '', sArcW: Number(sArc && sArc.getAttribute('stroke-width')),
      gRect: gRect ? Number(gRect.getAttribute('width')) : 0,
      gArrowTip: arrow.length ? Math.min(...arrow.map((s) => s[1])) : 0,
      gArrowHalf: arrow.length ? Math.max(...arrow.map((s) => Math.abs(s[0]))) : 0, gArrowPts: arrow.length,
      gRing: Number(gRing && gRing.getAttribute('r')), gRingW: Number(gRing && gRing.getAttribute('stroke-width')),
      len: row && row.len, color: row && row.color, gmtColor: row && row.gmtColor, price: row && row.price };
  })()`);
  check('GMT pencil hands draw ring-hub blued blades, a crescent-tail seconds needle and a steel GMT hand with a blue arrowhead',
    !!gmtPencilHands && gmtPencilHands.count === 4 &&
      gmtPencilHands.hour.polygons === 1 && gmtPencilHands.hour.circles === 1 &&
      gmtPencilHands.hour.rects === 0 && gmtPencilHands.hour.lines === 0 &&
      gmtPencilHands.minute.polygons === 1 && gmtPencilHands.minute.circles === 1 &&
      gmtPencilHands.minute.rects === 0 &&
      gmtPencilHands.second.lines === 2 && gmtPencilHands.second.circles === 1 &&
      gmtPencilHands.second.paths === 1 && gmtPencilHands.second.polygons === 0 &&
      gmtPencilHands.gmt.rects === 1 && gmtPencilHands.gmt.polygons === 1 &&
      gmtPencilHands.gmt.circles === 1 && gmtPencilHands.gmt.lines === 0 &&
      gmtPencilHands.hTip === -8.6 && gmtPencilHands.mTip === -12.7 &&
      gmtPencilHands.hHalf === 0.66 && gmtPencilHands.hPts === 23 &&
      gmtPencilHands.mHalf === 0.54 &&
      gmtPencilHands.hRing > 0.95 && gmtPencilHands.hRing < 0.97 &&
      gmtPencilHands.hRingW > 0.67 && gmtPencilHands.hRingW < 0.69 &&
      gmtPencilHands.mRing > 0.74 && gmtPencilHands.mRing < 0.76 &&
      gmtPencilHands.mRingW > 0.65 && gmtPencilHands.mRingW < 0.67 &&
      gmtPencilHands.sLineY1 === 7.22 && gmtPencilHands.sLineY2 === -13.4 &&
      gmtPencilHands.sNeedle === 0.36 && gmtPencilHands.sDot === 0.68 &&
      gmtPencilHands.sArc.indexOf('A') > 0 && gmtPencilHands.sArc.indexOf(' 0 1 1 ') > 0 &&
      gmtPencilHands.sArcW > 0.38 && gmtPencilHands.sArcW < 0.4 &&
      gmtPencilHands.gRect === 0.61 && gmtPencilHands.gArrowPts === 5 &&
      gmtPencilHands.gArrowTip === -12.3 && gmtPencilHands.gArrowHalf === 0.69 &&
      gmtPencilHands.gRing > 1.26 && gmtPencilHands.gRing < 1.29 &&
      gmtPencilHands.gRingW > 0.44 && gmtPencilHands.gRingW < 0.46 &&
      gmtPencilHands.len.h === 8.6 && gmtPencilHands.len.m === 12.7 &&
      gmtPencilHands.len.s === 13.4 && gmtPencilHands.len.gmt === 12.3 &&
      gmtPencilHands.color === '#12327f' && gmtPencilHands.gmtColor === '#858776' &&
      gmtPencilHands.price === 36,
    JSON.stringify(gmtPencilHands));

  /* ---------------- GMT snowflake hands match the AliExpress photo ---------------- */

  /* The photo shows four loose NH34 hands (photos/h_gmt_snow.jpg, 11.36 px/mm from the 0.88 mm
   * minute bore and 2.20 mm GMT ring bore): a silver spade hour hand on a 3.00 mm open ring with
   * a 1.50 mm bore, diamond 4.14 mm wide at 6.05 mm and flat top tab to 8.2 mm; a silver sword
   * minute hand on a 2.50 mm hub with a 0.88 mm bore, 1.93 mm blade and pointed 12.0 mm tip; a
   * silver seconds needle with an open diamond lume frame at 8.45 mm, a 1.88 mm round hub and a
   * grey tail to 3.5 mm; and a blue diamond GMT hand with a flat top tab and a lume diamond on a
   * 3.08 mm steel ring with a 2.20 mm bore, 12.5 mm long. */
  const gmtSnowBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_gmt_snow review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_gmt_snow', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(gmtSnowBuild))})`);
  const gmtSnowHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    if (groups.length < 4) return { count: groups.length };
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    const pts = (p) => p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const r2 = (v) => Math.round(v * 100) / 100;
    const hPoly = pts(hour.querySelector('polygon'));
    const mPoly = pts(minute.querySelector('polygon'));
    const sPolys = [...sec.querySelectorAll('polygon')].map(pts);
    const sTail = sec.querySelector('rect');
    const sCircles = [...sec.querySelectorAll('circle')].map((c) => ({ r: r2(Number(c.getAttribute('r'))), fill: c.getAttribute('fill') }));
    const mCircles = [...minute.querySelectorAll('circle')].map((c) => ({ r: r2(Number(c.getAttribute('r'))), fill: c.getAttribute('fill') }));
    const hRing = [...hour.querySelectorAll('circle')].find((c) => c.getAttribute('stroke') === '#dfe4e9');
    const hDark = [...hour.querySelectorAll('circle')].find((c) => c.getAttribute('stroke') === '#1b2229');
    const gPolyEls = [...gmt.querySelectorAll('polygon')];
    const gOuterEl = gPolyEls.find((el) => pts(el).some((q) => q[1] === -12.5));
    const gLumeEl = gPolyEls.find((el) => el !== gOuterEl);
    const gOuter = gOuterEl ? pts(gOuterEl) : [];
    const gLume = gLumeEl ? pts(gLumeEl) : [];
    const gRings = [...gmt.querySelectorAll('circle')].map((c) => ({ r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))), stroke: c.getAttribute('stroke') }));
    const gRect = gmt.querySelector('rect');
    const row = CATALOG.hands.find((h) => h.id === 'h_gmt_snow');
    return { count: groups.length,
      hour: { polygons: hour.querySelectorAll('polygon').length, circles: hour.querySelectorAll('circle').length,
        rects: hour.querySelectorAll('rect').length, lines: hour.querySelectorAll('line').length,
        tip: hPoly.length ? Math.min(...hPoly.map((p) => p[1])) : 0,
        half: hPoly.length ? Math.max(...hPoly.map((p) => Math.abs(p[0]))) : 0,
        lume: hour.querySelectorAll('polygon[fill="#d8e5d4"]').length },
      minute: { polygons: minute.querySelectorAll('polygon').length, circles: minute.querySelectorAll('circle').length,
        rects: minute.querySelectorAll('rect').length,
        tip: mPoly.length ? Math.min(...mPoly.map((p) => p[1])) : 0,
        half: mPoly.length ? Math.max(...mPoly.map((p) => Math.abs(p[0]))) : 0,
        lume: minute.querySelectorAll('rect[fill="#d8e5d4"]').length, circlesList: mCircles },
      second: { lines: sec.querySelectorAll('line').length, rects: sec.querySelectorAll('rect').length,
        polygons: sec.querySelectorAll('polygon').length, circles: sec.querySelectorAll('circle').length,
        lume: sec.querySelectorAll('polygon[fill="#d8e5d4"]').length,
        needle: Math.min(...[...sec.querySelectorAll('line')].map((l) => Number(l.getAttribute('stroke-width')))),
        tailFill: sTail ? sTail.getAttribute('fill') : '',
        tailH: sTail ? r2(Number(sTail.getAttribute('height'))) : 0,
        diamondTip: sPolys[0] && sPolys[0].length ? Math.min(...sPolys[0].map((p) => p[1])) : 0,
        diamondHalf: sPolys[0] && sPolys[0].length ? Math.max(...sPolys[0].map((p) => Math.abs(p[0]))) : 0,
        circlesList: sCircles },
      gmt: { rects: gmt.querySelectorAll('rect').length, polygons: gmt.querySelectorAll('polygon').length,
        circles: gmt.querySelectorAll('circle').length, lines: gmt.querySelectorAll('line').length,
        rectW: gRect ? r2(Number(gRect.getAttribute('width'))) : 0,
        tip: gOuter && gOuter.length ? Math.min(...gOuter.map((p) => p[1])) : 0,
        half: gOuter && gOuter.length ? Math.max(...gOuter.map((p) => Math.abs(p[0]))) : 0,
        lume: gLume ? gLume.length : 0, lumeFill: gLumeEl ? gLumeEl.getAttribute('fill') : '', rings: gRings },
      fillBlue: root.querySelectorAll('polygon[fill="#465d93"], rect[fill="#465d93"]').length,
      caps: root.querySelectorAll('circle[r="1.15"]').length,
      len: row && row.len, color: row && row.color, gmtColor: row && row.gmtColor, lume: row && row.lume };
  })()`);
  check('GMT snowflake set draws ring-hub spade and sword hands, a diamond-frame seconds hand and a blue tabbed diamond GMT hand with a steel ring hub',
    !!gmtSnowHands && gmtSnowHands.count === 4 &&
      gmtSnowHands.hour.polygons === 2 && gmtSnowHands.hour.circles === 2 &&
      gmtSnowHands.hour.rects === 0 && gmtSnowHands.hour.lines === 0 &&
      gmtSnowHands.hour.tip === -8.2 && gmtSnowHands.hour.half === 2.07 && gmtSnowHands.hour.lume === 1 &&
      gmtSnowHands.minute.polygons === 1 && gmtSnowHands.minute.circles === 2 &&
      gmtSnowHands.minute.rects === 1 && gmtSnowHands.minute.lume === 1 &&
      gmtSnowHands.minute.tip === -12 && gmtSnowHands.minute.half > 0.95 && gmtSnowHands.minute.half < 0.98 &&
      gmtSnowHands.second.lines === 2 && gmtSnowHands.second.rects === 1 &&
      gmtSnowHands.second.polygons === 2 && gmtSnowHands.second.circles === 2 &&
      gmtSnowHands.second.lume === 1 && gmtSnowHands.second.needle === 0.3 &&
      gmtSnowHands.second.tailFill === '#888d92' && gmtSnowHands.second.tailH === 2.65 &&
      gmtSnowHands.second.diamondTip === -9.6 && gmtSnowHands.second.diamondHalf === 1.1 &&
      gmtSnowHands.gmt.rects === 1 && gmtSnowHands.gmt.polygons === 2 &&
      gmtSnowHands.gmt.circles === 2 && gmtSnowHands.gmt.lines === 0 &&
      gmtSnowHands.gmt.rectW === 0.7 && gmtSnowHands.gmt.tip === -12.5 &&
      gmtSnowHands.gmt.half === 1.5 && gmtSnowHands.gmt.lume === 4 &&
      gmtSnowHands.gmt.lumeFill === '#d8e5d4' &&
      gmtSnowHands.gmt.rings.length === 2 &&
      gmtSnowHands.gmt.rings[0].r === 1.32 && gmtSnowHands.gmt.rings[0].w === 0.62 &&
      gmtSnowHands.gmt.rings[0].stroke === '#1b2229' &&
      gmtSnowHands.gmt.rings[1].r === 1.32 && gmtSnowHands.gmt.rings[1].w === 0.44 &&
      gmtSnowHands.gmt.rings[1].stroke === '#dfe4e9' &&
      gmtSnowHands.fillBlue === 2 && gmtSnowHands.caps === 0 &&
      gmtSnowHands.len.h === 8.2 && gmtSnowHands.len.m === 12 &&
      gmtSnowHands.len.s === 11.8 && gmtSnowHands.len.gmt === 12.5 &&
      gmtSnowHands.color === '#dfe4e9' && gmtSnowHands.gmtColor === '#465d93' &&
      gmtSnowHands.lume === '#d8e5d4',
    JSON.stringify(gmtSnowHands));

  /* ---------------- GMT Mercedes hands match the AliExpress photo ---------------- */

  /* The photo shows four loose NH34 hands (photos/h_gmt_mercedes.jpg, 12.15 px/mm on the
   * 12.5 mm minute hand): a warm silver sword minute with a 1.16 mm blade and lume window;
   * a Mercedes hour with a 2.56 mm open lume ring on a 1.28 mm shaft and a faceted spear
   * tip; black seconds with a capsule lume window in a wider paddle and an open ring tail;
   * and a red-shafted GMT hand with a red hub ring and a hollow steel triangle arrow
   * around a lume triangle. */
  const gmtMercedesBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_gmt_mercedes review',
    build: { style: 'gmt', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_gmt_mercedes', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(gmtMercedesBuild))})`);
  const gmtMercedesHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    if (groups.length < 4) return { count: groups.length };
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    const pts = (p) => p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const r2 = (v) => Math.round(v * 100) / 100;
    const hTipEl = [...hour.querySelectorAll('polygon')].find((el) => el.getAttribute('fill') === '#cec7bd');
    const hLumeEl = [...hour.querySelectorAll('polygon')].find((el) => el.getAttribute('fill') === '#e2e1dc');
    const hTip = pts(hTipEl), hLume = pts(hLumeEl);
    const hRing = hour.querySelector('circle');
    const mPoly = pts(minute.querySelector('polygon'));
    const mLume = minute.querySelector('rect');
    const sPolys = [...sec.querySelectorAll('polygon')].map(pts);
    const sLume = sec.querySelector('rect');
    const sLines = [...sec.querySelectorAll('line')].map((l) => ({ stroke: l.getAttribute('stroke'), w: r2(Number(l.getAttribute('stroke-width'))), y2: Number(l.getAttribute('y2')) }));
    const sCircles = [...sec.querySelectorAll('circle')].map((c) => ({ r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))), stroke: c.getAttribute('stroke'), fill: c.getAttribute('fill') }));
    const gPolys = [...gmt.querySelectorAll('polygon')];
    const gOuterEl = gPolys.find((el) => pts(el).some((q) => q[1] === -13.6));
    const gLumeEl = gPolys.find((el) => el !== gOuterEl);
    const gOuter = pts(gOuterEl), gLume = pts(gLumeEl);
    const gRect = gmt.querySelector('rect');
    const gCircles = [...gmt.querySelectorAll('circle')].map((c) => ({ r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))), stroke: c.getAttribute('stroke') }));
    const row = CATALOG.hands.find((h) => h.id === 'h_gmt_mercedes');
    return { count: groups.length,
      hour: { polygons: hour.querySelectorAll('polygon').length, circles: hour.querySelectorAll('circle').length,
        lines: hour.querySelectorAll('line').length, rects: hour.querySelectorAll('rect').length,
        tip: hTip.length ? Math.min(...hTip.map((p) => p[1])) : 0,
        half: hTip.length ? Math.max(...hTip.map((p) => Math.abs(p[0]))) : 0,
        lume: hLume.length ? 1 : 0,
        lumeTip: hLume.length ? Math.min(...hLume.map((p) => p[1])) : 0,
        lumeHalf: hLume.length ? Math.max(...hLume.map((p) => Math.abs(p[0]))) : 0,
        ringR: hRing ? r2(Number(hRing.getAttribute('r'))) : 0,
        ringFill: hRing ? hRing.getAttribute('fill') : '' },
      minute: { polygons: minute.querySelectorAll('polygon').length, circles: minute.querySelectorAll('circle').length,
        rects: minute.querySelectorAll('rect').length,
        tip: mPoly.length ? Math.min(...mPoly.map((p) => p[1])) : 0,
        half: mPoly.length ? Math.max(...mPoly.map((p) => Math.abs(p[0]))) : 0,
        lumeFill: mLume ? mLume.getAttribute('fill') : '',
        lumeW: mLume ? r2(Number(mLume.getAttribute('width'))) : 0,
        lumeY: mLume ? r2(Number(mLume.getAttribute('y'))) : 0,
        lumeH: mLume ? r2(Number(mLume.getAttribute('height'))) : 0 },
      second: { lines: sec.querySelectorAll('line').length, rects: sec.querySelectorAll('rect').length,
        polygons: sec.querySelectorAll('polygon').length, circles: sec.querySelectorAll('circle').length,
        tip: sPolys[0] && sPolys[0].length ? Math.min(...sPolys[0].map((p) => p[1])) : 0,
        half: sPolys[0] && sPolys[0].length ? Math.max(...sPolys[0].map((p) => Math.abs(p[0]))) : 0,
        bodyFill: sec.querySelector('polygon') ? sec.querySelector('polygon').getAttribute('fill') : '',
        lumeFill: sLume ? sLume.getAttribute('fill') : '',
        lumeW: sLume ? r2(Number(sLume.getAttribute('width'))) : 0,
        lumeY: sLume ? r2(Number(sLume.getAttribute('y'))) : 0,
        lumeH: sLume ? r2(Number(sLume.getAttribute('height'))) : 0,
        tailEnd: sLines[0] ? r2(Number(sLines[0].y2)) : 0,
        linesList: sLines, circlesList: sCircles },
      gmt: { rects: gmt.querySelectorAll('rect').length, polygons: gmt.querySelectorAll('polygon').length,
        circles: gmt.querySelectorAll('circle').length, lines: gmt.querySelectorAll('line').length,
        rectFill: gRect ? gRect.getAttribute('fill') : '',
        rectW: gRect ? r2(Number(gRect.getAttribute('width'))) : 0,
        rectY: gRect ? r2(Number(gRect.getAttribute('y'))) : 0,
        rectH: gRect ? r2(Number(gRect.getAttribute('height'))) : 0,
        tip: gOuter.length ? Math.min(...gOuter.map((p) => p[1])) : 0,
        half: gOuter.length ? Math.max(...gOuter.map((p) => Math.abs(p[0]))) : 0,
        base: gOuter.length ? Math.max(...gOuter.map((p) => p[1])) : 0,
        outerFill: gOuterEl ? gOuterEl.getAttribute('fill') : '',
        lumeFill: gLumeEl ? gLumeEl.getAttribute('fill') : '',
        lumeTip: gLume.length ? Math.min(...gLume.map((p) => p[1])) : 0,
        lumeHalf: gLume.length ? Math.max(...gLume.map((p) => Math.abs(p[0]))) : 0,
        lumeBase: gLume.length ? Math.max(...gLume.map((p) => p[1])) : 0,
        circlesList: gCircles },
      len: row && row.len, color: row && row.color, gmtColor: row && row.gmtColor,
      lume: row && row.lume, secondColor: row && row.secondColor };
  })()`);
  check('GMT Mercedes set draws a faceted ring-hour and sword minute, a black lume-window seconds with open ring tail, and a red-shafted GMT hand with a hollow triangle arrow',
    !!gmtMercedesHands && gmtMercedesHands.count === 4 &&
      gmtMercedesHands.hour.polygons === 2 && gmtMercedesHands.hour.circles === 1 &&
      gmtMercedesHands.hour.lines === 6 && gmtMercedesHands.hour.rects === 2 &&
      gmtMercedesHands.hour.tip === -8 && gmtMercedesHands.hour.half === 0.62 &&
      gmtMercedesHands.hour.lume === 1 && gmtMercedesHands.hour.lumeTip === -7.68 &&
      gmtMercedesHands.hour.lumeHalf === 0.37 &&
      gmtMercedesHands.hour.ringR === 1.15 && gmtMercedesHands.hour.ringFill === '#e2e1dc' &&
      gmtMercedesHands.minute.polygons === 1 && gmtMercedesHands.minute.circles === 0 &&
      gmtMercedesHands.minute.rects === 1 && gmtMercedesHands.minute.tip === -12.5 &&
      gmtMercedesHands.minute.half === 0.58 && gmtMercedesHands.minute.lumeFill === '#e2e1dc' &&
      gmtMercedesHands.minute.lumeW === 0.72 && gmtMercedesHands.minute.lumeY === -9.75 &&
      gmtMercedesHands.minute.lumeH === 7.4 &&
      gmtMercedesHands.second.lines === 2 && gmtMercedesHands.second.rects === 1 &&
      gmtMercedesHands.second.polygons === 1 && gmtMercedesHands.second.circles === 2 &&
      gmtMercedesHands.second.tip === -13.7 && gmtMercedesHands.second.half === 0.33 &&
      gmtMercedesHands.second.bodyFill === '#0e0f11' &&
      gmtMercedesHands.second.lumeFill === '#e2e1dc' && gmtMercedesHands.second.lumeW === 0.46 &&
      gmtMercedesHands.second.lumeY === -9.55 && gmtMercedesHands.second.lumeH === 2 &&
      gmtMercedesHands.second.tailEnd === 4.29 &&
      gmtMercedesHands.second.linesList.length === 2 &&
      gmtMercedesHands.second.linesList[0].stroke === '#1b2229' && gmtMercedesHands.second.linesList[0].w === 0.3 &&
      gmtMercedesHands.second.linesList[1].stroke === '#0e0f11' && gmtMercedesHands.second.linesList[1].w === 0.12 &&
      gmtMercedesHands.second.circlesList.length === 2 &&
      gmtMercedesHands.second.circlesList[0].r === 0.33 && gmtMercedesHands.second.circlesList[0].w === 0.33 &&
      gmtMercedesHands.second.circlesList[0].stroke === '#1b2229' && gmtMercedesHands.second.circlesList[0].fill === 'none' &&
      gmtMercedesHands.second.circlesList[1].r === 0.33 && gmtMercedesHands.second.circlesList[1].w === 0.15 &&
      gmtMercedesHands.second.circlesList[1].stroke === '#0e0f11' && gmtMercedesHands.second.circlesList[1].fill === 'none' &&
      gmtMercedesHands.gmt.rects === 1 && gmtMercedesHands.gmt.polygons === 2 &&
      gmtMercedesHands.gmt.circles === 2 && gmtMercedesHands.gmt.lines === 0 &&
      gmtMercedesHands.gmt.rectFill === '#d9344d' && gmtMercedesHands.gmt.rectW === 0.44 &&
      gmtMercedesHands.gmt.rectY === -10.55 && gmtMercedesHands.gmt.rectH === 9.05 &&
      gmtMercedesHands.gmt.tip === -13.6 && gmtMercedesHands.gmt.half === 1.45 &&
      gmtMercedesHands.gmt.base === -10.55 && gmtMercedesHands.gmt.outerFill === '#cec7bd' &&
      gmtMercedesHands.gmt.lumeFill === '#e2e1dc' && gmtMercedesHands.gmt.lumeTip === -13.15 &&
      gmtMercedesHands.gmt.lumeHalf === 1.1 && gmtMercedesHands.gmt.lumeBase === -10.82 &&
      gmtMercedesHands.gmt.circlesList.length === 2 &&
      gmtMercedesHands.gmt.circlesList[0].r === 1.52 && gmtMercedesHands.gmt.circlesList[0].w === 0.46 &&
      gmtMercedesHands.gmt.circlesList[0].stroke === '#1b2229' &&
      gmtMercedesHands.gmt.circlesList[1].r === 1.52 && gmtMercedesHands.gmt.circlesList[1].w === 0.28 &&
      gmtMercedesHands.gmt.circlesList[1].stroke === '#d9344d' &&
      gmtMercedesHands.len.h === 8 && gmtMercedesHands.len.m === 12.5 &&
      gmtMercedesHands.len.s === 13.7 && gmtMercedesHands.len.gmt === 13.6 &&
      gmtMercedesHands.color === '#cec7bd' && gmtMercedesHands.gmtColor === '#d9344d' &&
      gmtMercedesHands.lume === '#e2e1dc' && gmtMercedesHands.secondColor === '#0e0f11',
    JSON.stringify(gmtMercedesHands));

  /* ---------------- Miyota 2035 baton hands match the GESMART photo ---------------- */

  /* The photo shows a two-tone Miyota 2035 set (gewatchparts.com, P1-H3-C36): a steel hour
   * hand and a black minute hand, each a straight 1.3 mm baton with a wide white lume
   * window near the tip and an open ring base (hour ring 2.34 mm across with a 1.46 mm
   * bore, minute ring 1.90 mm across with a 0.80 mm bore), and a steel seconds needle
   * with an open ring hub 1.34 mm across, a 0.44 mm bore and a flat 3.3 mm tail. The
   * listing gives the lengths: 10/13/13 mm. */
  const baton2035Build = {
    format: 'watch-studio-build', version: 1, name: 'h_2035_baton review',
    build: { style: 'dress', parts: { movement: 'm2035', case: 'c34quartz_2035', dial: 'd_2035_white',
      hands: 'h_2035_baton', crystal: 'x_sapph_30', crown: 'w_sii_dt', strap: 's_leather_18' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(baton2035Build))})`);
  const baton2035Hands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' &&
      (n.getAttribute('transform') || '').indexOf('rotate(') === 0);
    const r2 = (v) => Math.round(v * 100) / 100;
    const rings = (g) => g ? [...g.querySelectorAll('circle[fill="none"]')].map((c) => ({
      r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
      stroke: c.getAttribute('stroke') })) : [];
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#e8edf0"]').length : -1,
      fills: g ? [...g.querySelectorAll('circle[fill="none"]')].map((c) => c.getAttribute('stroke')) : [],
      rings: rings(g) });
    const poly = (g) => { const p = g ? g.querySelector('polygon') : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const geo = (g, fill) => { const r = g && fill ? [...g.querySelectorAll('rect')].find((el) => el.getAttribute('fill') === fill) : null;
      return r ? { w: r2(Number(r.getAttribute('width'))), y: r2(Number(r.getAttribute('y'))),
        h: r2(Number(r.getAttribute('height'))), rx: r2(Number(r.getAttribute('rx'))) } : null; };
    const tail = (g) => { const r = g ? [...g.querySelectorAll('rect')].find((el) => Number(el.getAttribute('y')) >= 0) : null;
      return r ? { w: r2(Number(r.getAttribute('width'))), h: r2(Number(r.getAttribute('height'))) } : null; };
    const hp = poly(groups[0]), mp = poly(groups[1]), sp = poly(groups[2]);
    const row = CATALOG.hands.find((h) => h.id === 'h_2035_baton');
    return { count: groups.length,
      hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      hTip: hp.length ? r2(Math.min(...hp.map((p) => p[1]))) : 0,
      hHalf: hp.length ? r2(Math.max(...hp.map((p) => Math.abs(p[0])))) : 0,
      mTip: mp.length ? r2(Math.min(...mp.map((p) => p[1]))) : 0,
      mHalf: mp.length ? r2(Math.max(...mp.map((p) => Math.abs(p[0])))) : 0,
      sTip: sp.length ? r2(Math.min(...sp.map((p) => p[1]))) : 0,
      sHalf: sp.length ? r2(Math.max(...sp.map((p) => Math.abs(p[0])))) : 0,
      hLume: geo(groups[0], '#e8edf0'), mLume: geo(groups[1], '#e8edf0'),
      hTail: tail(groups[0]), mTail: tail(groups[1]), sTail: tail(groups[2]),
      hFill: groups[0] && groups[0].querySelector('polygon') ? groups[0].querySelector('polygon').getAttribute('fill') : '',
      mFill: groups[1] && groups[1].querySelector('polygon') ? groups[1].querySelector('polygon').getAttribute('fill') : '',
      sFill: groups[2] && groups[2].querySelector('polygon') ? groups[2].querySelector('polygon').getAttribute('fill') : '',
      row: row && { len: row.len, color: row.color, minuteColor: row.minuteColor, lume: row.lume,
        price: row.price, hR: row.batonRing && row.batonRing.h.ringR,
        hH: row.batonRing && row.batonRing.h.holeR, mR: row.batonRing && row.batonRing.m.ringR,
        mH: row.batonRing && row.batonRing.m.holeR, sR: row.batonSec && row.batonSec.ringR,
        sH: row.batonSec && row.batonSec.holeR } };
  })()`);
  check('Miyota 2035 baton hands draw a steel hour hand and black minute hand with wide lume windows and open ring bases, and a steel seconds needle with an open ring hub',
    !!baton2035Hands && baton2035Hands.count === 3 &&
      baton2035Hands.hour.polygons === 1 && baton2035Hands.hour.rects === 2 &&
      baton2035Hands.hour.circles === 2 && baton2035Hands.hour.lines === 0 &&
      baton2035Hands.hour.lumeRects === 1 &&
      baton2035Hands.minute.polygons === 1 && baton2035Hands.minute.rects === 2 &&
      baton2035Hands.minute.circles === 2 && baton2035Hands.minute.lines === 0 &&
      baton2035Hands.minute.lumeRects === 1 &&
      baton2035Hands.second.polygons === 1 && baton2035Hands.second.rects === 1 &&
      baton2035Hands.second.circles === 2 && baton2035Hands.second.lines === 0 &&
      baton2035Hands.second.lumeRects === 0 &&
      baton2035Hands.hTip === -10 && baton2035Hands.hHalf === 0.68 &&
      baton2035Hands.mTip === -13 && baton2035Hands.mHalf === 0.66 &&
      baton2035Hands.sTip === -13 && baton2035Hands.sHalf === 0.18 &&
      baton2035Hands.hLume && baton2035Hands.hLume.w === 0.74 &&
      baton2035Hands.hLume.y === -8.88 && baton2035Hands.hLume.h === 4.19 &&
      baton2035Hands.hLume.rx === 0.18 &&
      baton2035Hands.mLume && baton2035Hands.mLume.w === 0.74 &&
      baton2035Hands.mLume.y === -12.55 && baton2035Hands.mLume.h === 5.85 &&
      baton2035Hands.mLume.rx === 0.18 &&
      baton2035Hands.hTail && baton2035Hands.hTail.w === 1.36 && baton2035Hands.hTail.h === 2.23 &&
      baton2035Hands.mTail && baton2035Hands.mTail.w === 1.32 && baton2035Hands.mTail.h === 3.21 &&
      baton2035Hands.sTail && baton2035Hands.sTail.w === 0.52 && baton2035Hands.sTail.h === 3.3 &&
      baton2035Hands.hFill === '#d2d3cb' && baton2035Hands.mFill === '#1d2126' &&
      baton2035Hands.sFill === '#d2d3cb' &&
      baton2035Hands.hour.rings.length === 2 &&
      baton2035Hands.hour.rings[0].r === 0.95 && baton2035Hands.hour.rings[0].w === 0.62 &&
      baton2035Hands.hour.rings[0].stroke === '#1b2229' &&
      baton2035Hands.hour.rings[1].r === 0.95 && baton2035Hands.hour.rings[1].w === 0.44 &&
      baton2035Hands.hour.rings[1].stroke === '#d2d3cb' &&
      baton2035Hands.minute.rings.length === 2 &&
      baton2035Hands.minute.rings[0].r > 0.67 && baton2035Hands.minute.rings[0].r < 0.69 &&
      baton2035Hands.minute.rings[0].w === 0.73 && baton2035Hands.minute.rings[0].stroke === '#1b2229' &&
      baton2035Hands.minute.rings[1].w === 0.55 && baton2035Hands.minute.rings[1].stroke === '#1d2126' &&
      baton2035Hands.second.rings.length === 2 &&
      baton2035Hands.second.rings[0].r > 0.44 && baton2035Hands.second.rings[0].r < 0.46 &&
      baton2035Hands.second.rings[0].w === 0.63 && baton2035Hands.second.rings[0].stroke === '#1b2229' &&
      baton2035Hands.second.rings[1].w === 0.45 && baton2035Hands.second.rings[1].stroke === '#d2d3cb' &&
      baton2035Hands.row && baton2035Hands.row.len.h === 10 && baton2035Hands.row.len.m === 13 &&
      baton2035Hands.row.len.s === 13 && baton2035Hands.row.color === '#d2d3cb' &&
      baton2035Hands.row.minuteColor === '#1d2126' && baton2035Hands.row.lume === '#e8edf0' &&
      baton2035Hands.row.price === 11.5 && baton2035Hands.row.hR === 1.17 &&
      baton2035Hands.row.hH === 0.73 && baton2035Hands.row.mR === 0.95 &&
      baton2035Hands.row.mH === 0.4 && baton2035Hands.row.sR === 0.67 &&
      baton2035Hands.row.sH === 0.22,
    JSON.stringify(baton2035Hands));

  /* ---------------- Miyota dauphine hands match the Namoki Mods photo ---------------- */

  /* The photo shows polished steel pitched dauphine hands with no lume: hour and minute blades
   * shaped as a kite, widest at the open hub hole and ending in a short pointed tail; the
   * seconds hand is a flat needle that tapers from 0.69 to 0.33 mm, through a round hub boss
   * with a hole, into a flat paddle tail 3.17 mm long. Lengths follow the photo with the
   * minute anchored at the listing's 12.5 mm: 8.4/12.5/12.2 mm. */
  const miyotaDauphineBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_miyota_dauphine review',
    build: { style: 'dress', parts: { movement: 'm9015', case: 'c36slim', dial: 'd_ivory',
      hands: 'h_miyota_dauphine', crystal: 'x_sapph_30', crown: 'w_miyota', strap: 's_leather_18' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(miyotaDauphineBuild))})`);
  const miyotaDauphineHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1 });
    const kite = (g) => { const p = g ? g.querySelector('polygon') : null;
      const pts = p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
      if (!pts.length) return { tip: 0, half: 0, at: 0, tail: 0 };
      const wide = pts.reduce((a, b) => Math.abs(b[0]) > Math.abs(a[0]) ? b : a);
      return { tip: Math.min(...pts.map((s) => s[1])), half: Math.abs(wide[0]),
        at: wide[1], tail: Math.max(...pts.map((s) => s[1])) }; };
    const hb = kite(groups[0]), mb = kite(groups[1]);
    const sPts = groups[2] && groups[2].querySelector('polygon') ? (groups[2].querySelector('polygon').getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const sRect = groups[2] ? groups[2].querySelector('rect') : null;
    const sDot = groups[2] ? groups[2].querySelector('circle') : null;
    const row = CATALOG.hands.find((h) => h.id === 'h_miyota_dauphine');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), second: shape(groups[2]),
      hTip: hb.tip, hHalf: hb.half, hAt: hb.at, hTail: hb.tail,
      mTip: mb.tip, mHalf: mb.half, mAt: mb.at, mTail: mb.tail,
      sPts: sPts.length, sTip: sPts.length ? Math.min(...sPts.map((s) => s[1])) : 0,
      sHubHalf: sPts.length ? Math.max(...sPts.map((s) => Math.abs(s[0]))) : 0,
      sTailW: Number(sRect && sRect.getAttribute('width')), sTailH: Number(sRect && sRect.getAttribute('height')),
      sBoss: Number(sDot && sDot.getAttribute('r')),
      len: row && row.len, color: row && row.color, price: row && row.price, lume: row && row.lume };
  })()`);
  check('Miyota dauphine hands draw kite blades with short tails and a tapered seconds needle over a bossed paddle tail',
    !!miyotaDauphineHands && miyotaDauphineHands.count === 3 &&
      miyotaDauphineHands.hour.polygons === 2 && miyotaDauphineHands.hour.circles === 0 &&
      miyotaDauphineHands.minute.polygons === 2 && miyotaDauphineHands.minute.circles === 0 &&
      miyotaDauphineHands.second.polygons === 1 && miyotaDauphineHands.second.rects === 1 &&
      miyotaDauphineHands.second.circles === 1 && miyotaDauphineHands.second.lines === 0 &&
      miyotaDauphineHands.hTip === -8.4 && miyotaDauphineHands.hHalf === 1.18 &&
      miyotaDauphineHands.hAt === -0.25 && miyotaDauphineHands.hTail === 2.34 &&
      miyotaDauphineHands.mTip === -12.5 && miyotaDauphineHands.mHalf === 0.89 &&
      miyotaDauphineHands.mAt === -0.07 && miyotaDauphineHands.mTail === 2.48 &&
      miyotaDauphineHands.sPts === 27 && miyotaDauphineHands.sTip === -12.2 &&
      miyotaDauphineHands.sHubHalf === 0.34 &&
      miyotaDauphineHands.sTailW === 0.76 && miyotaDauphineHands.sTailH === 3.17 &&
      miyotaDauphineHands.sBoss === 0.62 &&
      miyotaDauphineHands.len.h === 8.4 && miyotaDauphineHands.len.m === 12.5 &&
      miyotaDauphineHands.len.s === 12.2 && miyotaDauphineHands.color === '#d2d3d4' &&
      miyotaDauphineHands.price === 22 && miyotaDauphineHands.lume === undefined,
    JSON.stringify(miyotaDauphineHands));

  /* ---------------- White VK63 chrono baton set matches the AliExpress photo ---------------- */

  /* The photo shows an all-white VK63 chrono set with lume: hour and minute batons with an
   * open ring hub, a short neck, a flat blade, a bevel tip and a flat lume inlay; a white
   * chrono centre hand with a flat tail, a small ring boss, a tapering needle and a lume
   * kite near the tip; and three white subdial hands with open ring hubs. The photo lengths
   * read H/M/S 8.7/12.8/13.3 mm with the minute anchored at 12.8 mm, subdial hands 3.6 mm. */
  const chronoBatonWhiteBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_chrono_baton_white review',
    build: { style: 'daytona', parts: { movement: 'vk63', case: 'c39daytona', dial: 'd_panda',
      hands: 'h_chrono_baton_white', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(chronoBatonWhiteBuild))})`);
  const chronoBatonWhiteHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1,
      lumePolys: g ? g.querySelectorAll('polygon[fill="#d5d3cf"]').length : -1 });
    const pts = (g, sel) => { const p = g ? g.querySelector(sel) : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const hb = pts(groups[0], 'polygon'), mb = pts(groups[1], 'polygon'), cp = pts(groups[2], 'polygon');
    const tail = groups[2] ? groups[2].querySelector('rect') : null;
    const subPoly = subs[0] ? pts(subs[0], 'polygon') : [];
    const subDot = subs[0] ? subs[0].querySelector('circle') : null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const row = CATALOG.hands.find((h) => h.id === 'h_chrono_baton_white');
    return { count: groups.length, subCount: subs.length, hour: shape(groups[0]), minute: shape(groups[1]),
      centre: shape(groups[2]), sub: shape(subs[0]),
      hTip: hb.length ? r2(Math.min(...hb.map((s) => s[1]))) : 0,
      hHalf: hb.length ? r2(Math.max(...hb.map((s) => Math.abs(s[0])))) : 0,
      mTip: mb.length ? r2(Math.min(...mb.map((s) => s[1]))) : 0,
      mHalf: mb.length ? r2(Math.max(...mb.map((s) => Math.abs(s[0])))) : 0,
      cTip: cp.length ? r2(Math.min(...cp.map((s) => s[1]))) : 0,
      cHalf: cp.length ? r2(Math.max(...cp.map((s) => Math.abs(s[0])))) : 0,
      tailW: tail ? r2(Number(tail.getAttribute('width'))) : 0,
      tailH: tail ? r2(Number(tail.getAttribute('height'))) : 0,
      subTip: subPoly.length ? r2(Math.min(...subPoly.map((s) => s[1]))) : 0,
      subHalf: subPoly.length ? r2(Math.max(...subPoly.map((s) => Math.abs(s[0])))) : 0,
      subHub: subDot ? r2(Number(subDot.getAttribute('r'))) : 0,
      len: row && row.len, color: row && row.color, lume: row && row.lume,
      subLen: row && row.subGeo && row.subGeo.len, price: row && row.price };
  })()`);
  check('White VK63 chrono hands draw ring-hub lume batons, a tailed needle with a lume kite and ring-hub subdial hands',
    !!chronoBatonWhiteHands && chronoBatonWhiteHands.count === 3 && chronoBatonWhiteHands.subCount === 3 &&
      chronoBatonWhiteHands.hour.polygons === 2 && chronoBatonWhiteHands.hour.circles === 1 &&
      chronoBatonWhiteHands.hour.ringCircles === 1 && chronoBatonWhiteHands.hour.lumePolys === 1 &&
      chronoBatonWhiteHands.minute.polygons === 2 && chronoBatonWhiteHands.minute.circles === 1 &&
      chronoBatonWhiteHands.minute.ringCircles === 1 && chronoBatonWhiteHands.minute.lumePolys === 1 &&
      chronoBatonWhiteHands.centre.polygons === 2 && chronoBatonWhiteHands.centre.rects === 1 &&
      chronoBatonWhiteHands.centre.circles === 2 && chronoBatonWhiteHands.centre.lines === 0 &&
      chronoBatonWhiteHands.centre.lumePolys === 1 &&
      chronoBatonWhiteHands.sub.polygons === 1 && chronoBatonWhiteHands.sub.circles === 2 &&
      chronoBatonWhiteHands.sub.rects === 0 && chronoBatonWhiteHands.sub.lines === 0 &&
      chronoBatonWhiteHands.hTip === -8.7 && chronoBatonWhiteHands.hHalf === 0.53 &&
      chronoBatonWhiteHands.mTip === -12.8 && chronoBatonWhiteHands.mHalf === 0.47 &&
      chronoBatonWhiteHands.cTip === -13.3 && chronoBatonWhiteHands.cHalf === 0.58 &&
      chronoBatonWhiteHands.tailW === 0.87 && chronoBatonWhiteHands.tailH === 3 &&
      chronoBatonWhiteHands.subTip === -3.58 && chronoBatonWhiteHands.subHalf === 0.24 &&
      chronoBatonWhiteHands.subHub === 0.5 &&
      chronoBatonWhiteHands.len.h === 8.7 && chronoBatonWhiteHands.len.m === 12.8 &&
      chronoBatonWhiteHands.len.s === 13.3 && chronoBatonWhiteHands.subLen === 3.58 &&
      chronoBatonWhiteHands.color === '#e9e8ea' && chronoBatonWhiteHands.lume === '#d5d3cf' &&
      chronoBatonWhiteHands.price === 30,
    JSON.stringify(chronoBatonWhiteHands));

  /* ---------------- Black VK63 chrono baton set matches the Namoki photo ---------------- */

  /* The 1200 px Namoki photo (Watch Hands Bundle: VK Baton Black) shows all-black hands with
   * C3 lume: straight-sided H and M batons with a squared tip, a lume slot near the tip, an
   * open ring hub at the pivot and a flat tail behind it; a black chrono centre hand with no
   * lume, a flat tail, a ring boss and a straight tapering needle; and three black subdial
   * hands with a straight slim blade, a round hub and a short stub tail. Photo lengths with
   * the minute anchored at 12.8 mm: H/M/chrono 9.4/12.8/12.5 mm (chrono 10.0 mm to the tip
   * plus a 2.5 mm tail), subdial 3.5 mm. */
  const chronoBatonBlackBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_chrono_baton_black review',
    build: { style: 'daytona', parts: { movement: 'vk63', case: 'c39daytona', dial: 'd_panda',
      hands: 'h_chrono_baton_black', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(chronoBatonBlackBuild))})`);
  const chronoBatonBlackHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1,
      lumePolys: g ? g.querySelectorAll('polygon[fill="#d9dad4"]').length : -1 });
    const pts = (g, sel) => { const p = g ? g.querySelector(sel) : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const hb = pts(groups[0], 'polygon'), mb = pts(groups[1], 'polygon'), cp = pts(groups[2], 'polygon');
    const tail = groups[2] ? groups[2].querySelector('rect') : null;
    const subPoly = subs[0] ? pts(subs[0], 'polygon') : [];
    const subDot = subs[0] ? subs[0].querySelector('circle') : null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const row = CATALOG.hands.find((h) => h.id === 'h_chrono_baton_black');
    return { count: groups.length, subCount: subs.length, hour: shape(groups[0]), minute: shape(groups[1]),
      centre: shape(groups[2]), sub: shape(subs[0]),
      hTip: hb.length ? r2(Math.min(...hb.map((s) => s[1]))) : 0,
      hHalf: hb.length ? r2(Math.max(...hb.map((s) => Math.abs(s[0])))) : 0,
      hTail: hb.length ? r2(Math.max(...hb.map((s) => s[1]))) : 0,
      mTip: mb.length ? r2(Math.min(...mb.map((s) => s[1]))) : 0,
      mHalf: mb.length ? r2(Math.max(...mb.map((s) => Math.abs(s[0])))) : 0,
      mTail: mb.length ? r2(Math.max(...mb.map((s) => s[1]))) : 0,
      cTip: cp.length ? r2(Math.min(...cp.map((s) => s[1]))) : 0,
      cHalf: cp.length ? r2(Math.max(...cp.map((s) => Math.abs(s[0])))) : 0,
      tailW: tail ? r2(Number(tail.getAttribute('width'))) : 0,
      tailH: tail ? r2(Number(tail.getAttribute('height'))) : 0,
      subTip: subPoly.length ? r2(Math.min(...subPoly.map((s) => s[1]))) : 0,
      subHalf: subPoly.length ? r2(Math.max(...subPoly.map((s) => Math.abs(s[0])))) : 0,
      subHub: subDot ? r2(Number(subDot.getAttribute('r'))) : 0,
      len: row && row.len, color: row && row.color, lume: row && row.lume,
      subLen: row && row.subGeo && row.subGeo.len, price: row && row.price };
  })()`);
  check('Black VK63 chrono hands draw tailed ring-hub lume batons, a tailed needle with no lume and slim hub subdial hands',
    !!chronoBatonBlackHands && chronoBatonBlackHands.count === 3 && chronoBatonBlackHands.subCount === 3 &&
      chronoBatonBlackHands.hour.polygons === 2 && chronoBatonBlackHands.hour.circles === 1 &&
      chronoBatonBlackHands.hour.ringCircles === 1 && chronoBatonBlackHands.hour.lumePolys === 1 &&
      chronoBatonBlackHands.hour.rects === 0 && chronoBatonBlackHands.hour.lines === 0 &&
      chronoBatonBlackHands.minute.polygons === 2 && chronoBatonBlackHands.minute.circles === 1 &&
      chronoBatonBlackHands.minute.ringCircles === 1 && chronoBatonBlackHands.minute.lumePolys === 1 &&
      chronoBatonBlackHands.minute.rects === 0 && chronoBatonBlackHands.minute.lines === 0 &&
      chronoBatonBlackHands.centre.polygons === 1 && chronoBatonBlackHands.centre.rects === 1 &&
      chronoBatonBlackHands.centre.circles === 2 && chronoBatonBlackHands.centre.lines === 0 &&
      chronoBatonBlackHands.centre.lumePolys === 0 &&
      chronoBatonBlackHands.sub.polygons === 1 && chronoBatonBlackHands.sub.circles === 2 &&
      chronoBatonBlackHands.sub.rects === 1 && chronoBatonBlackHands.sub.lines === 0 &&
      chronoBatonBlackHands.hTip === -6.99 && chronoBatonBlackHands.hHalf === 0.52 &&
      chronoBatonBlackHands.hTail === 2.41 &&
      chronoBatonBlackHands.mTip === -10.49 && chronoBatonBlackHands.mHalf === 0.45 &&
      chronoBatonBlackHands.mTail === 2.31 &&
      chronoBatonBlackHands.cTip === -9.97 && chronoBatonBlackHands.cHalf === 0.2 &&
      chronoBatonBlackHands.tailW === 0.47 && chronoBatonBlackHands.tailH === 2.54 &&
      chronoBatonBlackHands.subTip === -2.99 && chronoBatonBlackHands.subHalf === 0.15 &&
      chronoBatonBlackHands.subHub === 0.48 &&
      chronoBatonBlackHands.len.h === 9.4 && chronoBatonBlackHands.len.m === 12.8 &&
      chronoBatonBlackHands.len.s === 12.5 && chronoBatonBlackHands.subLen === 2.99 &&
      chronoBatonBlackHands.color === '#1d2126' && chronoBatonBlackHands.lume === '#d9dad4' &&
      chronoBatonBlackHands.price === 32,
    JSON.stringify(chronoBatonBlackHands));

  /* ---------------- Bliger VK63 silver lollipop set matches the Bliger sheet photo ---------------- */

  /* The Bliger sheet photo (bliger-review/15-hands-vk63.jpg, bottom-right option, 300 px:
   * 7.45 px/mm on the 12.8 mm minute hand) shows: slim silver hour and minute batons with a
   * gently tapering blade, a bevel point, a flat tail and two dark centreline slots (one long
   * inner slot and a short tip slot); a centre chrono hand with a red tip, pale lollipop disc,
   * thin silver shaft, flat silver tail and a small red hub collar; and three silver subdial
   * hands with a cream-lumed capsule blade on a short neck and an open ring hub. Photo lengths
   * H/M/chrono 8.3/12.8/12.1 mm, subdial 3.69 mm. */
  const bligerLollipopBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_vk63_chrono_silver review',
    build: { style: 'daytona', parts: { movement: 'vk63', case: 'c39daytona', dial: 'd_panda',
      hands: 'h_bliger_vk63_chrono_silver', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerLollipopBuild))})`);
  const bligerLollipopHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      slotPolys: g ? g.querySelectorAll('polygon[fill="#423a30"]').length : -1,
      paleCircles: g ? g.querySelectorAll('circle[fill="#e9e7dc"]').length : -1,
      redRects: g ? g.querySelectorAll('rect[fill="#c0392b"]').length : -1,
      silverRects: g ? g.querySelectorAll('rect[fill="#dfe4e9"]').length : -1 });
    const pts = (g, sel) => { const p = g ? g.querySelector(sel) : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const slotSpans = (g) => [...g.querySelectorAll('polygon[fill="#423a30"]')].map((p) => {
      const q = (p.getAttribute('points') || '').trim().split(' ').map((s) => s.split(',').map(Number));
      return [Math.min(...q.map((s) => s[1])), Math.max(...q.map((s) => s[1]))];
    });
    const hb = pts(groups[0], 'polygon'), mb = pts(groups[1], 'polygon');
    const cRect = [...groups[2].querySelectorAll('rect')];
    const cRed = cRect.find((n) => n.getAttribute('fill') === '#c0392b');
    const cSilver = cRect.filter((n) => n.getAttribute('fill') === '#dfe4e9');
    const cTail = cSilver.find((n) => Number(n.getAttribute('y')) === 0);
    const cDisc = groups[2].querySelector('circle');
    const hubRing = [...root.children].find((n) => n.tagName === 'circle' && n.getAttribute('fill') === 'none' && n.getAttribute('stroke') === '#c0392b');
    const subBlade = subs[0] ? subs[0].querySelector('rect[fill="#dfe4e9"]') : null;
    const subLume = subs[0] ? subs[0].querySelector('rect[fill="#e9e4d0"]') : null;
    const subRing = subs[0] ? subs[0].querySelector('circle[fill="none"]') : null;
    const subHole = subs[0] ? subs[0].querySelector('circle[fill="#3a2c14"]') : null;
    const subSame = subs.every((g) => g.querySelectorAll('rect').length === 3 &&
      g.querySelectorAll('circle').length === 2 && g.querySelectorAll('line').length === 0 &&
      g.querySelectorAll('polygon').length === 0);
    const r2 = (v) => Math.round(v * 100) / 100;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_vk63_chrono_silver');
    return { count: groups.length, subCount: subs.length, subSame,
      hour: shape(groups[0]), minute: shape(groups[1]), centre: shape(groups[2]), sub: shape(subs[0]),
      hTip: hb.length ? r2(Math.min(...hb.map((s) => s[1]))) : 0,
      hHalf: hb.length ? r2(Math.max(...hb.map((s) => Math.abs(s[0])))) : 0,
      hTail: hb.length ? r2(Math.max(...hb.map((s) => s[1]))) : 0,
      mTip: mb.length ? r2(Math.min(...mb.map((s) => s[1]))) : 0,
      mHalf: mb.length ? r2(Math.max(...mb.map((s) => Math.abs(s[0])))) : 0,
      mTail: mb.length ? r2(Math.max(...mb.map((s) => s[1]))) : 0,
      hSlots: groups[0] ? slotSpans(groups[0]).map((s) => s.map(r2)) : [],
      mSlots: groups[1] ? slotSpans(groups[1]).map((s) => s.map(r2)) : [],
      redTop: cRed ? r2(Number(cRed.getAttribute('y'))) : 0,
      redW: cRed ? r2(Number(cRed.getAttribute('width'))) : 0,
      tailW: cTail ? r2(Number(cTail.getAttribute('width'))) : 0,
      tailH: cTail ? r2(Number(cTail.getAttribute('height'))) : 0,
      discR: cDisc ? r2(Number(cDisc.getAttribute('r'))) : 0,
      discCy: cDisc ? r2(Number(cDisc.getAttribute('cy'))) : 0,
      hubR: hubRing ? r2(Number(hubRing.getAttribute('r'))) : 0,
      hubW: hubRing ? r2(Number(hubRing.getAttribute('stroke-width'))) : 0,
      hubOp: hubRing ? Number(hubRing.getAttribute('stroke-opacity')) : 0,
      subBladeW: subBlade ? r2(Number(subBlade.getAttribute('width'))) : 0,
      subBladeH: subBlade ? r2(Number(subBlade.getAttribute('height'))) : 0,
      subBladeY: subBlade ? r2(Number(subBlade.getAttribute('y'))) : 0,
      subLumeW: subLume ? r2(Number(subLume.getAttribute('width'))) : 0,
      subLumeH: subLume ? r2(Number(subLume.getAttribute('height'))) : 0,
      subRingR: subRing ? r2(Number(subRing.getAttribute('r'))) : 0,
      subRingW: subRing ? r2(Number(subRing.getAttribute('stroke-width'))) : 0,
      subRingStroke: subRing ? subRing.getAttribute('stroke') : '',
      subHoleR: subHole ? r2(Number(subHole.getAttribute('r'))) : 0,
      len: row && row.len, color: row && row.color, chronoColor: row && row.chronoColor,
      lollipopCy: row && row.chronoLollipop ? row.chronoLollipop.cy : 0,
      hBaseW: row && row.chronoBaton && row.chronoBaton.h ? row.chronoBaton.h.baseW : 0,
      mBaseW: row && row.chronoBaton && row.chronoBaton.m ? row.chronoBaton.m.baseW : 0,
      subLen: row && row.subGeo && row.subGeo.len, price: row && row.price };
  })()`);
  check('Bliger VK63 silver lollipop hands draw slotted silver batons, a silver-shaft centre hand with pale lollipop, red tip and hub, and ring-hub subdial hands',
    !!bligerLollipopHands && bligerLollipopHands.count === 3 && bligerLollipopHands.subCount === 3 &&
      bligerLollipopHands.subSame &&
      bligerLollipopHands.hour.polygons === 3 && bligerLollipopHands.hour.slotPolys === 2 &&
      bligerLollipopHands.hour.circles === 0 && bligerLollipopHands.hour.rects === 0 &&
      bligerLollipopHands.minute.polygons === 3 && bligerLollipopHands.minute.slotPolys === 2 &&
      bligerLollipopHands.minute.circles === 0 && bligerLollipopHands.minute.rects === 0 &&
      bligerLollipopHands.centre.polygons === 0 && bligerLollipopHands.centre.rects === 3 &&
      bligerLollipopHands.centre.circles === 1 && bligerLollipopHands.centre.lines === 0 &&
      bligerLollipopHands.centre.paleCircles === 1 && bligerLollipopHands.centre.redRects === 1 &&
      bligerLollipopHands.centre.silverRects === 2 &&
      bligerLollipopHands.sub.polygons === 0 && bligerLollipopHands.sub.rects === 3 &&
      bligerLollipopHands.sub.circles === 2 && bligerLollipopHands.sub.lines === 0 &&
      bligerLollipopHands.hTip === -8.3 && bligerLollipopHands.hHalf === 0.59 &&
      bligerLollipopHands.hTail === 2.8 &&
      bligerLollipopHands.mTip === -12.8 && bligerLollipopHands.mHalf === 0.63 &&
      bligerLollipopHands.mTail === 2.8 &&
      JSON.stringify(bligerLollipopHands.hSlots) === JSON.stringify([[-4.55, -0.95], [-8.02, -7.2]]) &&
      JSON.stringify(bligerLollipopHands.mSlots) === JSON.stringify([[-4.35, -0.7], [-12.05, -10.75]]) &&
      bligerLollipopHands.redTop === -12.1 && bligerLollipopHands.redW === 0.42 &&
      bligerLollipopHands.tailW === 0.72 && bligerLollipopHands.tailH === 5.25 &&
      bligerLollipopHands.discR === 0.88 && bligerLollipopHands.discCy === -8.4 &&
      bligerLollipopHands.hubR === 0.58 && bligerLollipopHands.hubW === 0.18 &&
      bligerLollipopHands.hubOp === 0.6 &&
      bligerLollipopHands.subBladeW === 0.7 && bligerLollipopHands.subBladeH === 2.55 &&
      bligerLollipopHands.subBladeY === -3.69 && bligerLollipopHands.subLumeW === 0.3 &&
      bligerLollipopHands.subLumeH === 2.02 && bligerLollipopHands.subRingR === 0.34 &&
      bligerLollipopHands.subRingW === 0.33 && bligerLollipopHands.subRingStroke === '#dfe4e9' &&
      bligerLollipopHands.subHoleR === 0.17 &&
      bligerLollipopHands.len.h === 8.3 && bligerLollipopHands.len.m === 12.8 &&
      bligerLollipopHands.len.s === 12.1 && bligerLollipopHands.subLen === 3.69 &&
      bligerLollipopHands.color === '#dfe4e9' && bligerLollipopHands.chronoColor === '#c0392b' &&
      bligerLollipopHands.lollipopCy === 8.4 && bligerLollipopHands.hBaseW === 1.18 &&
      bligerLollipopHands.mBaseW === 1.26 && bligerLollipopHands.price === 12,
    JSON.stringify(bligerLollipopHands));

  /* ---------------- Gold 7750 hands match the Watch Material photo ---------------- */

  /* The 1500 px Watch Material photo (Valjoux 7750 set of hands, gold) shows: hour and minute
   * hands with an open ring hub, a narrow neck and a blade that widens to the shoulder and
   * tapers to a rounded tip, each with a rounded lume slot; a centre chrono hand that is a
   * flat-tipped tapering needle with a winged fleur-de-lis counterweight (two rounded wing
   * lobes swept back to the pivot, a concave notch under each, a long thin centre spike)
   * and a small reset tab at the hub; and three leaf-blade subdial hands with a round hub
   * and a short stem tail. Photo lengths from the pivot, scaled on the listing's 11 mm
   * minute hand: H/M/chrono 7.1/10.0/10.5 mm (chrono 10.5 mm pointer plus a 4.0 mm arrow
   * tail), subdial 3.0 mm plus a 1.5 mm tail. */
  const gold7750Build = {
    format: 'watch-studio-build', version: 1, name: 'h_7750_gilt review',
    build: { style: 'daytona', parts: { movement: 'm7750', case: 'c42champ', dial: 'd_7750_silver',
      hands: 'h_7750_gilt', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(gold7750Build))})`);
  const gold7750Hands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      ellipses: g ? g.querySelectorAll('ellipse').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1,
      lumeRects: g ? g.querySelectorAll('rect[fill="#c6cbb8"]').length : -1 });
    const pts = (g, sel) => { const p = g ? g.querySelector(sel) : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const hb = pts(groups[0], 'polygon'), mb = pts(groups[1], 'polygon');
    const cp = groups[2] ? [].concat(...[...groups[2].querySelectorAll('polygon')].map((p) =>
      (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)))) : [];
    const caPoly = groups[2] ? groups[2].querySelectorAll('polygon')[0] : null;
    const caPts = caPoly ? (caPoly.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const caRect = groups[2] ? groups[2].querySelector('rect') : null;
    const subPoly = subs[0] ? pts(subs[0], 'polygon') : [];
    const subHub = subs[0] ? subs[0].querySelector('circle') : null;
    const subTail = subs[0] ? subs[0].querySelector('rect') : null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const row = CATALOG.hands.find((h) => h.id === 'h_7750_gilt');
    return { count: groups.length, subCount: subs.length, hour: shape(groups[0]), minute: shape(groups[1]),
      centre: shape(groups[2]), sub: shape(subs[0]),
      hTip: hb.length ? r2(Math.min(...hb.map((s) => s[1]))) : 0,
      hHalf: hb.length ? r2(Math.max(...hb.map((s) => Math.abs(s[0])))) : 0,
      mTip: mb.length ? r2(Math.min(...mb.map((s) => s[1]))) : 0,
      mHalf: mb.length ? r2(Math.max(...mb.map((s) => Math.abs(s[0])))) : 0,
      cTip: cp.length ? r2(Math.min(...cp.map((s) => s[1]))) : 0,
      cTail: cp.length ? r2(Math.max(...cp.map((s) => s[1]))) : 0,
      cHalf: cp.length ? r2(Math.max(...cp.map((s) => Math.abs(s[0])))) : 0,
      cArrowPts: caPts.length,
      cArrowTip: caPts.length ? r2(Math.max(...caPts.map((s) => s[1]))) : 0,
      cArrowHalf: caPts.length ? r2(Math.max(...caPts.map((s) => Math.abs(s[0])))) : 0,
      cShaftW: caRect ? r2(Number(caRect.getAttribute('width'))) : 0,
      cArrowBaseW: caPts.length ? r2(2 * Math.abs(caPts[0][0])) : 0,
      subTip: subPoly.length ? r2(Math.min(...subPoly.map((s) => s[1]))) : 0,
      subHalf: subPoly.length ? r2(Math.max(...subPoly.map((s) => Math.abs(s[0])))) : 0,
      subHub: subHub ? r2(Number(subHub.getAttribute('r'))) : 0,
      subTail: subTail ? r2(Number(subTail.getAttribute('height'))) : 0,
      len: row && row.len, color: row && row.color, chronoColor: row && row.chronoColor,
      lume: row && row.lume, price: row && row.price };
  })()`);
  check('Gold 7750 hands draw ring-hub lume batons, a winged-arrow chrono needle and leaf subdial hands',
    !!gold7750Hands && gold7750Hands.count === 3 && gold7750Hands.subCount === 3 &&
      gold7750Hands.hour.polygons === 1 && gold7750Hands.hour.circles === 1 &&
      gold7750Hands.hour.ringCircles === 1 && gold7750Hands.hour.lumeRects === 1 &&
      gold7750Hands.hour.rects === 1 && gold7750Hands.hour.lines === 0 &&
      gold7750Hands.minute.polygons === 1 && gold7750Hands.minute.circles === 1 &&
      gold7750Hands.minute.ringCircles === 1 && gold7750Hands.minute.lumeRects === 1 &&
      gold7750Hands.minute.rects === 1 && gold7750Hands.minute.lines === 0 &&
      gold7750Hands.centre.polygons === 3 && gold7750Hands.centre.rects === 1 &&
      gold7750Hands.centre.ellipses === 2 && gold7750Hands.centre.circles === 0 &&
      gold7750Hands.centre.lines === 0 &&
      gold7750Hands.sub.polygons === 1 && gold7750Hands.sub.circles === 2 &&
      gold7750Hands.sub.rects === 1 && gold7750Hands.sub.lines === 0 &&
      gold7750Hands.hTip === -7.05 && gold7750Hands.hHalf === 0.45 &&
      gold7750Hands.mTip === -9.98 && gold7750Hands.mHalf === 0.4 &&
      gold7750Hands.cTip === -10.48 && gold7750Hands.cTail === 3.98 && gold7750Hands.cHalf === 0.71 &&
      gold7750Hands.cArrowPts === 43 && gold7750Hands.cArrowTip === 3.98 &&
      gold7750Hands.cArrowHalf === 0.71 && gold7750Hands.cShaftW === 0.28 &&
      gold7750Hands.cArrowBaseW === 0.28 &&
      gold7750Hands.subTip === -2.95 && gold7750Hands.subHalf === 0.21 &&
      gold7750Hands.subHub === 0.51 && gold7750Hands.subTail === 1.47 &&
      gold7750Hands.len.h === 7.05 && gold7750Hands.len.m === 9.98 && gold7750Hands.len.s === 10.48 &&
      gold7750Hands.color === '#d8b46a' && gold7750Hands.chronoColor === '#d8b46a' &&
      gold7750Hands.lume === '#c6cbb8' && gold7750Hands.price === 52,
    JSON.stringify(gold7750Hands));

  /* ---------------- Steel/red 7750 hands match the eBay 7750 set photo ---------------- */

  /* The 300 px eBay photo (item 168246612687, set of hands silver/red, 8.4 px/mm on the
   * 13.4 mm minute hand) shows: open ring hubs Ø2.50 mm (minute) and Ø3.10 mm (hour) with
   * 1.20 mm and 2.00 mm bores; leaf blades 1.86 mm and 1.92 mm wide with rounded tips at
   * 13.4 mm and 9.6 mm; a rounded cut-out slot down each blade; flat tails 3.2 mm and 3.4 mm
   * behind the pivot, 1.72 mm and 1.86 mm wide; a red tapered centre chrono needle 15.6 mm
   * long with a 3.5 mm flat tail, a 0.92 mm base, a 0.26 mm tip and a 0.36 mm pivot boss;
   * and three identical red subdial hands, each 4.2 mm long with a 0.40 mm base, 0.36 mm
   * rounded beak and a 0.86 mm hub with a 0.16 mm pin hole. Photo red median #b40c28. */
  const steel7750Build = {
    format: 'watch-studio-build', version: 1, name: 'h_7750 review',
    build: { style: 'daytona', parts: { movement: 'm7750', case: 'c42champ', dial: 'd_7750_silver',
      hands: 'h_7750', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(steel7750Build))})`);
  const steel7750Hands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const subs = kids.filter((n) => n.tagName === 'g' && /^translate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      paths: g ? g.querySelectorAll('path').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1 });
    const r2 = (v) => Math.round(v * 100) / 100;
    const pts = (p) => p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
    const pathInfo = (g) => { const p = g ? g.querySelector('path') : null;
      const d = p ? p.getAttribute('d') || '' : '';
      return p ? { rule: p.getAttribute('fill-rule'), fill: p.getAttribute('fill'),
        subpaths: d.split('M').length - 1, arcs: d.split('A').length - 1 } : null; };
    const tail = (g) => { const r = g ? g.querySelector('rect') : null;
      return r ? { x: r2(Number(r.getAttribute('x'))), y: r2(Number(r.getAttribute('y'))),
        w: r2(Number(r.getAttribute('width'))), h: r2(Number(r.getAttribute('height'))),
        fill: r.getAttribute('fill') } : null; };
    const ring = (g) => { const c = g ? g.querySelector('circle[fill="none"]') : null;
      return c ? { r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
        stroke: c.getAttribute('stroke') } : null; };
    const cPoly = groups[2] ? groups[2].querySelector('polygon') : null;
    const cpts = pts(cPoly);
    const cRect = groups[2] ? groups[2].querySelector('rect') : null;
    const cHub = groups[2] ? groups[2].querySelector('circle') : null;
    const sub0 = subs[0] || null;
    const subPoly = sub0 ? sub0.querySelector('polygon') : null;
    const spts = pts(subPoly);
    const subCircles = sub0 ? [...sub0.querySelectorAll('circle')] : [];
    const subHub = subCircles.find((c) => Math.abs(Number(c.getAttribute('r')) - 0.86) < 0.01) || null;
    const subHole = subCircles.find((c) => Math.abs(Number(c.getAttribute('r')) - 0.16) < 0.01) || null;
    const subFills = subs.map((g) => { const p = g.querySelector('polygon'); return p ? p.getAttribute('fill') : ''; });
    const subHubFills = subs.map((g) => { const c = [...g.querySelectorAll('circle')].find((n) => Math.abs(Number(n.getAttribute('r')) - 0.86) < 0.01);
      return c ? c.getAttribute('fill') : ''; });
    const subTails = subs.map((g) => g.querySelectorAll('rect').length);
    const row = CATALOG.hands.find((h) => h.id === 'h_7750');
    return { count: groups.length, subCount: subs.length,
      hubCaps: kids.filter((n) => n.tagName === 'circle').length,
      hour: shape(groups[0]), minute: shape(groups[1]), centre: shape(groups[2]), sub: shape(sub0),
      hPath: pathInfo(groups[0]), mPath: pathInfo(groups[1]),
      hTail: tail(groups[0]), mTail: tail(groups[1]),
      hRing: ring(groups[0]), mRing: ring(groups[1]),
      cTip: cpts.length ? r2(Math.min(...cpts.map((p) => p[1]))) : 0,
      cBaseHalf: cpts.length ? r2(Math.max(...cpts.map((p) => Math.abs(p[0])))) : 0,
      cTail: cRect ? { x: r2(Number(cRect.getAttribute('x'))), y: r2(Number(cRect.getAttribute('y'))),
        w: r2(Number(cRect.getAttribute('width'))), h: r2(Number(cRect.getAttribute('height'))),
        fill: cRect.getAttribute('fill') } : null,
      cHub: cHub ? { r: r2(Number(cHub.getAttribute('r'))), fill: cHub.getAttribute('fill') } : null,
      subTip: spts.length ? r2(-Math.min(...spts.map((p) => p[1]))) : 0,
      subShoulder: spts.length ? r2(-Math.max(...spts.filter((p) => p[1] < 0).map((p) => p[1]))) : 0,
      subBaseHalf: spts.length ? r2(Math.max(...spts.map((p) => Math.abs(p[0])))) : 0,
      subHub: subHub ? r2(Number(subHub.getAttribute('r'))) : 0,
      subHole: subHole ? r2(Number(subHole.getAttribute('r'))) : 0,
      subFills, subHubFills, subTails,
      row: row && { len: row.len, color: row.color, chronoColor: row.chronoColor, price: row.price,
        subHandColor: row.subHandColor, subStyle: row.subStyle, ownHub: row.ownHub,
        hRingR: row.batonRing && row.batonRing.h.ringR, hHoleR: row.batonRing && row.batonRing.h.holeR,
        hTip: row.batonRing && row.batonRing.h.tip, hTail: row.batonRing && row.batonRing.h.tail,
        hSlot: row.batonRing && row.batonRing.h.slot,
        mRingR: row.batonRing && row.batonRing.m.ringR, mHoleR: row.batonRing && row.batonRing.m.holeR,
        mTip: row.batonRing && row.batonRing.m.tip, mTail: row.batonRing && row.batonRing.m.tail,
        mSlot: row.batonRing && row.batonRing.m.slot,
        chronoHand: row.chronoHand, cn: row.chronoNeedle, subGeo: row.subGeo } };
  })()`);
  check('Steel/red 7750 hands draw open ring hubs, cut-out slots and tails, a bossed red chrono needle and red hub subdial hands',
    !!steel7750Hands && steel7750Hands.count === 3 && steel7750Hands.subCount === 3 &&
      steel7750Hands.hubCaps === 0 &&
      steel7750Hands.hour.paths === 1 && steel7750Hands.hour.polygons === 0 &&
      steel7750Hands.hour.rects === 1 && steel7750Hands.hour.circles === 1 &&
      steel7750Hands.hour.ringCircles === 1 && steel7750Hands.hour.lines === 0 &&
      steel7750Hands.minute.paths === 1 && steel7750Hands.minute.polygons === 0 &&
      steel7750Hands.minute.rects === 1 && steel7750Hands.minute.circles === 1 &&
      steel7750Hands.minute.ringCircles === 1 && steel7750Hands.minute.lines === 0 &&
      steel7750Hands.hPath && steel7750Hands.hPath.rule === 'evenodd' &&
      steel7750Hands.hPath.fill === '#e4e8ec' && steel7750Hands.hPath.subpaths === 2 &&
      steel7750Hands.hPath.arcs === 2 &&
      steel7750Hands.mPath && steel7750Hands.mPath.rule === 'evenodd' &&
      steel7750Hands.mPath.fill === '#e4e8ec' && steel7750Hands.mPath.subpaths === 2 &&
      steel7750Hands.mPath.arcs === 2 &&
      steel7750Hands.hTail && steel7750Hands.hTail.x === -0.93 && steel7750Hands.hTail.y === 1 &&
      steel7750Hands.hTail.w === 1.86 && steel7750Hands.hTail.h === 2.4 &&
      steel7750Hands.hTail.fill === '#e4e8ec' &&
      steel7750Hands.mTail && steel7750Hands.mTail.x === -0.86 && steel7750Hands.mTail.y === 0.6 &&
      steel7750Hands.mTail.w === 1.72 && steel7750Hands.mTail.h === 2.6 &&
      steel7750Hands.mTail.fill === '#e4e8ec' &&
      steel7750Hands.hRing && Math.abs(steel7750Hands.hRing.r - 1.275) < 0.02 &&
      steel7750Hands.hRing.w === 0.55 && steel7750Hands.hRing.stroke === '#e4e8ec' &&
      steel7750Hands.mRing && Math.abs(steel7750Hands.mRing.r - 0.925) < 0.02 &&
      steel7750Hands.mRing.w === 0.65 && steel7750Hands.mRing.stroke === '#e4e8ec' &&
      steel7750Hands.centre.polygons === 1 && steel7750Hands.centre.rects === 1 &&
      steel7750Hands.centre.circles === 1 && steel7750Hands.centre.lines === 0 &&
      steel7750Hands.cTip === -15.6 && steel7750Hands.cBaseHalf === 0.46 &&
      steel7750Hands.cTail && steel7750Hands.cTail.x === -0.41 && steel7750Hands.cTail.y === 0 &&
      steel7750Hands.cTail.w === 0.82 && steel7750Hands.cTail.h === 3.5 &&
      steel7750Hands.cTail.fill === '#b40c28' &&
      steel7750Hands.cHub && steel7750Hands.cHub.r === 0.36 && steel7750Hands.cHub.fill === '#b40c28' &&
      steel7750Hands.sub.polygons === 1 && steel7750Hands.sub.circles === 2 &&
      steel7750Hands.sub.rects === 0 && steel7750Hands.sub.lines === 0 &&
      steel7750Hands.subTip === 4.2 && steel7750Hands.subShoulder === 3.84 &&
      steel7750Hands.subBaseHalf === 0.4 && steel7750Hands.subHub === 0.86 &&
      steel7750Hands.subHole === 0.16 &&
      steel7750Hands.subFills.join(',') === '#b40c28,#b40c28,#b40c28' &&
      steel7750Hands.subHubFills.join(',') === '#b40c28,#b40c28,#b40c28' &&
      steel7750Hands.subTails.join(',') === '0,0,0' &&
      steel7750Hands.row && steel7750Hands.row.len.h === 9.6 &&
      steel7750Hands.row.len.m === 13.4 && steel7750Hands.row.len.s === 15.6 &&
      steel7750Hands.row.color === '#e4e8ec' && steel7750Hands.row.chronoColor === '#b40c28' &&
      steel7750Hands.row.price === 46 && steel7750Hands.row.subHandColor === 'chrono' &&
      steel7750Hands.row.subStyle === 'baton' && steel7750Hands.row.ownHub === true &&
      steel7750Hands.row.hRingR === 1.55 && steel7750Hands.row.hHoleR === 1 &&
      steel7750Hands.row.hTip === 9.6 && steel7750Hands.row.hTail.len === 3.4 &&
      steel7750Hands.row.hTail.w === 1.86 && steel7750Hands.row.hSlot.w === 0.52 &&
      steel7750Hands.row.hSlot.from === 2.8 && steel7750Hands.row.hSlot.to === 7.5 &&
      steel7750Hands.row.mRingR === 1.25 && steel7750Hands.row.mHoleR === 0.6 &&
      steel7750Hands.row.mTip === 13.4 && steel7750Hands.row.mTail.len === 3.2 &&
      steel7750Hands.row.mTail.w === 1.72 && steel7750Hands.row.mSlot.w === 0.56 &&
      steel7750Hands.row.mSlot.from === 2.35 && steel7750Hands.row.mSlot.to === 11.05 &&
      steel7750Hands.row.chronoHand === 'needle' &&
      steel7750Hands.row.cn.tipW === 0.26 && steel7750Hands.row.cn.baseW === 0.92 &&
      steel7750Hands.row.cn.tail === 3.5 && steel7750Hands.row.cn.tailW === 0.82 &&
      steel7750Hands.row.cn.hubR === 0.36 &&
      steel7750Hands.row.subGeo.len === 4.2 && steel7750Hands.row.subGeo.base === 0.4 &&
      steel7750Hands.row.subGeo.beak === 0.36 && steel7750Hands.row.subGeo.hubR === 0.86 &&
      steel7750Hands.row.subGeo.holeR === 0.16 && steel7750Hands.row.subGeo.tail === 0,
    JSON.stringify(steel7750Hands));

  /* ---------------- Bliger 8215 hands match the Bliger sheet photo ---------------- */

  /* The Bliger sheet photo (bliger-review/11-hands-8215.jpg, 300 px crop, 7.91 px/mm on the
   * 12.2 mm minute hand) shows: hour and minute hands with an open ring base at the pivot; the
   * hour hand has a ring 2.88 mm across, a 1.54 mm neck with a lume bar, a round gem head
   * (circle 3.28 mm across, centre 5.05 mm from the pivot, outline 0.32 mm thick; cube-corner
   * lume faces split by three ribs that meet 5.12 mm from the pivot) and a triangle tip
   * 1.38 mm tall over the head top with a slim lume triangle; the lume is the photo's neutral
   * grey (#b9bdb9 on the silver sets, #bfbca6 on the gold set, #b6bcc4 on the black set);
   * the minute hand has a 1.72 mm ring and a straight 1.56 mm
   * spear with a 0.88 mm wide lume slot and a pointed tip; the seconds needle has a 1.66 mm
   * lume disc in a white rim at 0.617 of the hand, a 1.22 mm ball tail 4.53 mm behind the
   * pivot and a 1.56 mm open hub ring. Lengths from the photo: H/M/S 7.8/12.2/12.1 mm. */
  const bliger8215Build = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215Build))})`);
  const bliger8215Hands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const kids = [...root.children];
    const groups = kids.filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const shape = (g) => ({ polygons: g ? g.querySelectorAll('polygon').length : -1,
      circles: g ? g.querySelectorAll('circle').length : -1,
      lines: g ? g.querySelectorAll('line').length : -1,
      rects: g ? g.querySelectorAll('rect').length : -1,
      ringCircles: g ? g.querySelectorAll('circle[fill="none"]').length : -1,
      lume: g ? g.querySelectorAll('[fill="#b9bdb9"]').length : -1 });
    const pts = (g, sel) => { const p = g ? g.querySelector(sel) : null;
      return p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : []; };
    const hb = pts(groups[0], 'polygon'), mb = pts(groups[1], 'polygon');
    const ring = (g) => g ? [...g.querySelectorAll('circle[fill="none"]')].map((c) =>
      [Number(c.getAttribute('r')), Number(c.getAttribute('stroke-width'))]) : [];
    const polys = (g) => g ? [...g.querySelectorAll('polygon')].map((p) =>
      (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))) : [];
    const hpolys = polys(groups[0]);
    const hc = groups[0] ? [...groups[0].querySelectorAll('circle')] : [];
    const head = hc.find((c) => Math.abs(Number(c.getAttribute('r')) - 1.64) < 0.005) || null;
    const headLume = hc.find((c) => c.getAttribute('fill') === '#b9bdb9') || null;
    const tip = hpolys.find((a) => a.length === 3) || [];
    const hlines = groups[0] ? [...groups[0].querySelectorAll('line')].map((l) =>
      [Number(l.getAttribute('x2')), Number(l.getAttribute('y2'))]) : [];
    const secR = groups[2] ? [...groups[2].querySelectorAll('circle')] : [];
    const secDisc = secR[0];
    const secLume = groups[2] ? groups[2].querySelector('circle[fill="#b9bdb9"]') : null;
    const secBall = secR.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const secHole = secR.find((c) => c.getAttribute('fill') === '#20252b') || null;
    const secLine = groups[2] ? groups[2].querySelector('line') : null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const rows = CATALOG.hands.filter((h) => h.style === 'blg-8215');
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton');
    return { count: groups.length, hour: shape(groups[0]), minute: shape(groups[1]), seconds: shape(groups[2]),
      hubCaps: kids.filter((n) => n.tagName === 'circle').length,
      headCy: head ? r2(Number(head.getAttribute('cy'))) : 0,
      headR: head ? r2(Number(head.getAttribute('r'))) : 0,
      headLumeR: headLume ? r2(Number(headLume.getAttribute('r'))) : 0,
      hApex: tip.length ? r2(Math.min(...tip.map((p) => p[1]))) : 0,
      tipHalf: tip.length ? r2(Math.max(...tip.map((p) => Math.abs(p[0])))) : 0,
      hArm: hlines.length ? r2(Math.max(...hlines.map((l) => Math.abs(l[0])))) : 0,
      mTip: mb.length ? r2(Math.min(...mb.map((p) => p[1]))) : 0,
      mHalf: mb.length ? r2(Math.max(...mb.map((p) => Math.abs(p[0])))) : 0,
      hRing: ring(groups[0])[0] || [], mRing: ring(groups[1])[0] || [],
      secRing: ring(groups[2])[0] || [],
      secDiscCy: secDisc ? r2(Number(secDisc.getAttribute('cy'))) : 0,
      secDiscR: secDisc ? r2(Number(secDisc.getAttribute('r'))) : 0,
      secLumeR: secLume ? r2(Number(secLume.getAttribute('r'))) : 0,
      secBallCy: secBall ? r2(Number(secBall.getAttribute('cy'))) : 0,
      secBallR: secBall ? r2(Number(secBall.getAttribute('r'))) : 0,
      secHoleR: secHole ? r2(Number(secHole.getAttribute('r'))) : 0,
      secTail: secLine ? r2(Number(secLine.getAttribute('y1'))) : 0,
      rows: rows.length, allLen: rows.every((h) => h.len.h === 7.8 && h.len.m === 12.2 && h.len.s === 12.1),
      allLume: rows.every((h) => /^#[0-9a-f]{6}$/.test(String(h.lume || ''))),
      lumes: rows.map((h) => h.id + ':' + h.lume).join(' '),
      len: row && row.len, color: row && row.color, lume: row && row.lume, bores: row && row.bores };
  })()`);
  check('Bliger 8215 hands draw a ring-base round-gem hour hand, a ring-base lumed spear minute hand and a ring-hub lume-disc seconds hand',
    !!bliger8215Hands && bliger8215Hands.count === 3 && bliger8215Hands.hubCaps === 0 &&
      bliger8215Hands.hour.polygons === 3 && bliger8215Hands.hour.rects === 1 &&
      bliger8215Hands.hour.lines === 3 && bliger8215Hands.hour.circles === 3 &&
      bliger8215Hands.hour.ringCircles === 1 && bliger8215Hands.hour.lume === 3 &&
      bliger8215Hands.minute.polygons === 1 && bliger8215Hands.minute.rects === 1 &&
      bliger8215Hands.minute.lines === 0 && bliger8215Hands.minute.circles === 1 &&
      bliger8215Hands.minute.ringCircles === 1 && bliger8215Hands.minute.lume === 1 &&
      bliger8215Hands.seconds.polygons === 0 && bliger8215Hands.seconds.lines === 2 &&
      bliger8215Hands.seconds.circles === 5 && bliger8215Hands.seconds.lume === 1 &&
      bliger8215Hands.headCy === -5.05 && bliger8215Hands.headR === 1.64 &&
      bliger8215Hands.headLumeR === 1.32 &&
      bliger8215Hands.hApex === -7.8 && bliger8215Hands.tipHalf === 0.8 &&
      bliger8215Hands.hArm === 1.25 &&
      bliger8215Hands.mTip === -12.2 && bliger8215Hands.mHalf === 0.78 &&
      bliger8215Hands.hRing[0] === 1.1 && bliger8215Hands.hRing[1] === 0.68 &&
      bliger8215Hands.mRing[0] === 0.68 && bliger8215Hands.mRing[1] === 0.36 &&
      bliger8215Hands.secRing[0] === 0.475 && bliger8215Hands.secRing[1] === 0.61 &&
      bliger8215Hands.secDiscCy === -7.47 && bliger8215Hands.secDiscR === 0.83 &&
      bliger8215Hands.secLumeR === 0.6 && bliger8215Hands.secBallCy === 4.53 &&
      bliger8215Hands.secBallR === 0.61 && bliger8215Hands.secHoleR === 0.17 &&
      bliger8215Hands.secTail === 4.4 && bliger8215Hands.rows === 8 && bliger8215Hands.allLen &&
      bliger8215Hands.len.h === 7.8 && bliger8215Hands.len.m === 12.2 && bliger8215Hands.len.s === 12.1 &&
      bliger8215Hands.color === '#d7dce2' && bliger8215Hands.lume === '#b9bdb9' &&
      bliger8215Hands.allLume && /h_bliger_8215_baton_gold:#bfbca6/.test(bliger8215Hands.lumes) &&
      /h_bliger_8215_baton_black:#b6bcc4/.test(bliger8215Hands.lumes) &&
      bliger8215Hands.bores.h === 1.52,
    JSON.stringify(bliger8215Hands));

  /* The blue-seconds variant photo shows a cyan-blue seconds hand (needle, lume disc rim and
   * ball tail; photo median RGB 63,163,186) and a silver hub ring. */
  const bliger8215BlueBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_blue review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_blue', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215BlueBuild))})`);
  const bliger8215Blue = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('fill') === '#41a8c0') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b9bdb9"]');
    const paint = sec.querySelectorAll('[fill="#41a8c0"], [stroke="#41a8c0"]').length;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_blue');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      paint: paint, lume: !!lume,
      second: row && row.secondColor, color: row && row.color };
  })()`);
  check('Bliger 8215 blue-seconds set paints only the seconds hand cyan-blue and keeps the hub ring silver',
    !!bliger8215Blue && bliger8215Blue.ringStroke === '#dfe4e9' && bliger8215Blue.ringW === 0.61 &&
      bliger8215Blue.discFill === '#41a8c0' && bliger8215Blue.ballFill === '#41a8c0' &&
      bliger8215Blue.paint === 3 && bliger8215Blue.lume &&
      bliger8215Blue.second === '#41a8c0' && bliger8215Blue.color === '#dfe4e9',
    JSON.stringify(bliger8215Blue));

  /* The red-seconds variant photo shows a coral-red seconds hand (needle, lume disc rim and
   * ball tail; photo median RGB 200,106,105) with a pale lume disc centre and a silver hub ring. */
  const bliger8215RedBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_red review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_red', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215RedBuild))})`);
  const bliger8215Red = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('fill') === '#c86a69') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b9bdb9"]');
    const paint = sec.querySelectorAll('[fill="#c86a69"], [stroke="#c86a69"]').length;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_red');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      paint: paint, lume: !!lume,
      second: row && row.secondColor, color: row && row.color };
  })()`);
  check('Bliger 8215 red-seconds set paints only the seconds hand coral-red and keeps the hub ring silver',
    !!bliger8215Red && bliger8215Red.ringStroke === '#dfe4e9' && bliger8215Red.ringW === 0.61 &&
      bliger8215Red.discFill === '#c86a69' && bliger8215Red.ballFill === '#c86a69' &&
      bliger8215Red.paint === 3 && bliger8215Red.lume &&
      bliger8215Red.second === '#c86a69' && bliger8215Red.color === '#dfe4e9',
    JSON.stringify(bliger8215Red));

  /* The green-seconds variant photo shows a mint-green seconds hand (needle, lume disc rim and
   * ball tail; photo ball core RGB 67,172,142) with a pale lume disc centre and a silver hub ring. */
  const bliger8215GreenBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_green review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_green', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215GreenBuild))})`);
  const bliger8215Green = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('fill') === '#43ac8e') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b9bdb9"]');
    const paint = sec.querySelectorAll('[fill="#43ac8e"], [stroke="#43ac8e"]').length;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_green');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      paint: paint, lume: !!lume,
      second: row && row.secondColor, color: row && row.color };
  })()`);
  check('Bliger 8215 green-seconds set paints only the seconds hand mint green and keeps the hub ring silver',
    !!bliger8215Green && bliger8215Green.ringStroke === '#dfe4e9' && bliger8215Green.ringW === 0.61 &&
      bliger8215Green.discFill === '#43ac8e' && bliger8215Green.ballFill === '#43ac8e' &&
      bliger8215Green.paint === 3 && bliger8215Green.lume &&
      bliger8215Green.second === '#43ac8e' && bliger8215Green.color === '#dfe4e9',
    JSON.stringify(bliger8215Green));

  /* The lime variant photo shows silver hour, minute and seconds hands, with lime lume on the
   * hour and minute hands (photo minute lume RGB 170,171,92) and in the seconds lume disc
   * (photo disc RGB 176,180,88). The seconds disc rim, hub ring, needle and ball stay silver. */
  const bliger8215LimeBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_lime review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_lime', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215LimeBuild))})`);
  const bliger8215Lime = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('r') === '0.83') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b0b458"]');
    const secLines = [...sec.querySelectorAll('line')].map((l) => l.getAttribute('stroke'));
    const secPaint = sec.querySelectorAll('[fill="#b5c23a"], [stroke="#b5c23a"]').length;
    const hourLume = hour ? hour.querySelectorAll('[fill="#b0b458"]').length : -1;
    const minLume = minute ? minute.querySelectorAll('[fill="#b0b458"]').length : -1;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_lime');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      discR: disc ? r2(Number(disc.getAttribute('r'))) : 0,
      ballFill: ball ? ball.getAttribute('fill') : '',
      stroke: secLines.length ? secLines[secLines.length - 1] : '',
      secLume: !!lume, hourLume: hourLume, minLume: minLume,
      secPaint: secPaint, second: row && row.secondColor, lume: row && row.lume, color: row && row.color };
  })()`);
  check('Bliger 8215 lime set keeps the seconds hand silver with a lime lume disc and lime lume on the hour and minute hands',
    !!bliger8215Lime && bliger8215Lime.ringStroke === '#dfe4e9' && bliger8215Lime.ringW === 0.61 &&
      bliger8215Lime.discFill === '#dfe4e9' && bliger8215Lime.discR === 0.83 &&
      bliger8215Lime.ballFill === '#dfe4e9' && bliger8215Lime.stroke === '#dfe4e9' &&
      bliger8215Lime.secLume && bliger8215Lime.hourLume === 3 && bliger8215Lime.minLume === 1 &&
      bliger8215Lime.secPaint === 0 && !bliger8215Lime.second &&
      bliger8215Lime.lume === '#b0b458' && bliger8215Lime.color === '#dfe4e9',
    JSON.stringify(bliger8215Lime));

  /* The rose variant photo shows all three hands in pale rose metal (photo metal median
   * RGB 232,215,201) with grey lume; the seconds hand has no separate colour. */
  const bliger8215RoseBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_rose review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_rose', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215RoseBuild))})`);
  const bliger8215Rose = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('r') === '0.83') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b9bdb9"]');
    const secLines = [...sec.querySelectorAll('line')].map((l) => l.getAttribute('stroke'));
    const secPaint = sec.querySelectorAll('[fill="#d8a089"], [stroke="#d8a089"]').length;
    const silver = root.querySelectorAll('[fill="#dfe4e9"], [stroke="#dfe4e9"]').length;
    const hourLume = hour ? hour.querySelectorAll('[fill="#b9bdb9"]').length : -1;
    const minLume = minute ? minute.querySelectorAll('[fill="#b9bdb9"]').length : -1;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_rose');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      stroke: secLines.length ? secLines[secLines.length - 1] : '',
      secLume: !!lume, hourLume: hourLume, minLume: minLume,
      secPaint: secPaint, silver: silver, second: row && row.secondColor,
      lume: row && row.lume, color: row && row.color };
  })()`);
  check('Bliger 8215 rose set paints all three hands in pale rose metal with grey lume and no separate seconds colour',
    !!bliger8215Rose && bliger8215Rose.ringStroke === '#e8d7c9' && bliger8215Rose.ringW === 0.61 &&
      bliger8215Rose.discFill === '#e8d7c9' && bliger8215Rose.ballFill === '#e8d7c9' &&
      bliger8215Rose.stroke === '#e8d7c9' && bliger8215Rose.secLume &&
      bliger8215Rose.hourLume === 3 && bliger8215Rose.minLume === 1 &&
      bliger8215Rose.secPaint === 0 && bliger8215Rose.silver === 0 && !bliger8215Rose.second &&
      bliger8215Rose.lume === '#b9bdb9' && bliger8215Rose.color === '#e8d7c9',
    JSON.stringify(bliger8215Rose));

  /* The gold variant photo shows all three hands in pale gold metal (photo metal median
   * RGB 227,225,170) with grey lume; the seconds hand has no separate colour. */
  const bliger8215GoldBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_gold review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_gold', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215GoldBuild))})`);
  const bliger8215Gold = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('r') === '0.83') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#bfbca6"]');
    const secLines = [...sec.querySelectorAll('line')].map((l) => l.getAttribute('stroke'));
    const oldGold = root.querySelectorAll('[fill="#d8b46a"], [stroke="#d8b46a"]').length;
    const hourLume = hour ? hour.querySelectorAll('[fill="#bfbca6"]').length : -1;
    const minLume = minute ? minute.querySelectorAll('[fill="#bfbca6"]').length : -1;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_gold');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      stroke: secLines.length ? secLines[secLines.length - 1] : '',
      secLume: !!lume, hourLume: hourLume, minLume: minLume,
      oldGold: oldGold, second: row && row.secondColor,
      lume: row && row.lume, color: row && row.color };
  })()`);
  check('Bliger 8215 gold set paints all three hands in pale gold metal with grey lume and no separate seconds colour',
    !!bliger8215Gold && bliger8215Gold.ringStroke === '#e3e1aa' && bliger8215Gold.ringW === 0.61 &&
      bliger8215Gold.discFill === '#e3e1aa' && bliger8215Gold.ballFill === '#e3e1aa' &&
      bliger8215Gold.stroke === '#e3e1aa' && bliger8215Gold.secLume &&
      bliger8215Gold.hourLume === 3 && bliger8215Gold.minLume === 1 &&
      bliger8215Gold.oldGold === 0 && !bliger8215Gold.second &&
      bliger8215Gold.lume === '#bfbca6' && bliger8215Gold.color === '#e3e1aa',
    JSON.stringify(bliger8215Gold));

  /* The black variant photo shows all three hands in dark slate black metal (photo
   * minute-hand metal median RGB 54,59,66) with pale blue-grey lume; no separate seconds colour. */
  const bliger8215BlackBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_8215_baton_black review',
    build: { style: 'daytona', parts: { movement: 'm8215', case: 'c40sport_8215', dial: 'd_8215_blue_sun',
      hands: 'h_bliger_8215_baton_black', crystal: 'x_sapph_flat', crown: 'w_miyota', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bliger8215BlackBuild))})`);
  const bliger8215Black = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!sec) return null;
    const circles = [...sec.querySelectorAll('circle')];
    const ring = circles.find((c) => c.getAttribute('fill') === 'none') || null;
    const disc = circles.find((c) => c.getAttribute('r') === '0.83') || null;
    const ball = circles.find((c) => Math.abs(Number(c.getAttribute('cy')) - 4.53) < 0.01) || null;
    const lume = sec.querySelector('circle[fill="#b6bcc4"]');
    const secLines = [...sec.querySelectorAll('line')].map((l) => l.getAttribute('stroke'));
    const oldBlack = root.querySelectorAll('[fill="#2a2c30"], [stroke="#2a2c30"]').length;
    const hourLume = hour ? hour.querySelectorAll('[fill="#b6bcc4"]').length : -1;
    const minLume = minute ? minute.querySelectorAll('[fill="#b6bcc4"]').length : -1;
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_8215_baton_black');
    const r2 = (v) => Math.round(v * 100) / 100;
    return { ringStroke: ring ? ring.getAttribute('stroke') : '',
      ringW: ring ? r2(Number(ring.getAttribute('stroke-width'))) : 0,
      discFill: disc ? disc.getAttribute('fill') : '',
      ballFill: ball ? ball.getAttribute('fill') : '',
      stroke: secLines.length ? secLines[secLines.length - 1] : '',
      secLume: !!lume, hourLume: hourLume, minLume: minLume,
      oldBlack: oldBlack, second: row && row.secondColor,
      lume: row && row.lume, color: row && row.color };
  })()`);
  check('Bliger 8215 black set paints all three hands in dark slate black metal with pale blue-grey lume and no separate seconds colour',
    !!bliger8215Black && bliger8215Black.ringStroke === '#363b42' && bliger8215Black.ringW === 0.61 &&
      bliger8215Black.discFill === '#363b42' && bliger8215Black.ballFill === '#363b42' &&
      bliger8215Black.stroke === '#363b42' && bliger8215Black.secLume &&
      bliger8215Black.hourLume === 3 && bliger8215Black.minLume === 1 &&
      bliger8215Black.oldBlack === 0 && !bliger8215Black.second &&
      bliger8215Black.lume === '#b6bcc4' && bliger8215Black.color === '#363b42',
    JSON.stringify(bliger8215Black));

  /* The Bliger NH35 snowflake photo (bliger-review/12-hands-nh35.jpg) shows an open ring base on
   * each hand, a spade hour head with a flat top tab, a straight minute blade with a lume slot,
   * and a seconds hand with a diamond lume, an open hub ring and a paddle tail. The lume is cream
   * (#c6b88f on h_bliger_nh35_snow). */
  const bligerSnowBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh35_snow review',
    build: { style: 'daytona', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_bliger_nh35_snow', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowBuild))})`);
  const bligerSnow = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!minute || !sec) return null;
    const ringOf = (g) => [...g.querySelectorAll('circle')].find((c) => c.getAttribute('fill') === 'none') || null;
    const hRing = ringOf(hour), mRing = ringOf(minute), sRing = ringOf(sec);
    const sHole = [...sec.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '0.21') || null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const ring = (c) => c ? { r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
      stroke: c.getAttribute('stroke') } : { r: 0, w: 0, stroke: '' };
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_snow');
    return { hRing: ring(hRing), mRing: ring(mRing), sRing: ring(sRing),
      hLume: hour.querySelectorAll('polygon[fill="#c6b88f"]').length,
      mLume: minute.querySelectorAll('rect[fill="#c6b88f"]').length,
      sLume: sec.querySelectorAll('polygon[fill="#c6b88f"]').length,
      sTail: sec.querySelectorAll('rect[fill="#dfe4e9"]').length,
      sHole: sHole ? sHole.getAttribute('fill') : '',
      cap: root.querySelectorAll('circle[r="1.15"]').length,
      color: row && row.color, lume: row && row.lume, second: row && row.secondColor };
  })()`);
  check('Bliger NH35 snowflake set draws ring bases, a spade hour, a straight minute, a diamond seconds lume and a hub ring with paddle tail',
    !!bligerSnow &&
      bligerSnow.hRing.r === 0.9 && bligerSnow.hRing.w === 0.4 && bligerSnow.hRing.stroke === '#dfe4e9' &&
      bligerSnow.mRing.r === 0.66 && bligerSnow.mRing.w === 0.48 && bligerSnow.mRing.stroke === '#dfe4e9' &&
      bligerSnow.sRing.r === 0.43 && bligerSnow.sRing.w === 0.44 && bligerSnow.sRing.stroke === '#dfe4e9' &&
      bligerSnow.hLume === 1 && bligerSnow.mLume === 1 && bligerSnow.sLume === 1 && bligerSnow.sTail === 1 &&
      bligerSnow.sHole === '#20252b' && bligerSnow.cap === 0 &&
      bligerSnow.color === '#dfe4e9' && bligerSnow.lume === '#c6b88f' && !bligerSnow.second,
    JSON.stringify(bligerSnow));

  /* The gold snowflake photo (photos/h_bliger_nh35_snow_gold.jpg) shows the same snowflake
   * shape in pale champagne gold metal (photo metal median RGB 233,231,199) with cool grey
   * lume (photo lume RGB 159,164,162 minute slot, 163,169,170 hour diamond, 170,175,164
   * seconds diamond); the row uses color #e9e7c7 and lume #b5bab6. */
  const bligerSnowGoldBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh35_snow_gold review',
    build: { style: 'daytona', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_bliger_nh35_snow_gold', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowGoldBuild))})`);
  const bligerSnowGold = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!hour || !minute || !sec) return null;
    const ringOf = (g) => [...g.querySelectorAll('circle')].find((c) => c.getAttribute('fill') === 'none') || null;
    const hRing = ringOf(hour), mRing = ringOf(minute), sRing = ringOf(sec);
    const sHole = [...sec.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '0.21') || null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const ring = (c) => c ? { r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
      stroke: c.getAttribute('stroke') } : { r: 0, w: 0, stroke: '' };
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_snow_gold');
    return { hRing: ring(hRing), mRing: ring(mRing), sRing: ring(sRing),
      hLume: hour.querySelectorAll('polygon[fill=\"#b5bab6\"]').length,
      mLume: minute.querySelectorAll('rect[fill=\"#b5bab6\"]').length,
      sLume: sec.querySelectorAll('polygon[fill=\"#b5bab6\"]').length,
      sTail: sec.querySelectorAll('rect[fill=\"#e9e7c7\"]').length,
      sHole: sHole ? sHole.getAttribute('fill') : '',
      cap: root.querySelectorAll('circle[r=\"1.15\"]').length,
      color: row && row.color, lume: row && row.lume, second: row && row.secondColor };
  })()`);
  check('Bliger NH35 snowflake gold set paints all three hands in pale gold metal with cool grey lume',
    !!bligerSnowGold &&
      bligerSnowGold.hRing.r === 0.9 && bligerSnowGold.hRing.stroke === '#e9e7c7' &&
      bligerSnowGold.mRing.r === 0.66 && bligerSnowGold.mRing.stroke === '#e9e7c7' &&
      bligerSnowGold.sRing.r === 0.43 && bligerSnowGold.sRing.stroke === '#e9e7c7' &&
      bligerSnowGold.hLume === 1 && bligerSnowGold.mLume === 1 && bligerSnowGold.sLume === 1 &&
      bligerSnowGold.sTail === 1 && bligerSnowGold.sHole === '#20252b' && bligerSnowGold.cap === 0 &&
      bligerSnowGold.color === '#e9e7c7' && bligerSnowGold.lume === '#b5bab6' && !bligerSnowGold.second,
    JSON.stringify(bligerSnowGold));

  /* The rose gold snowflake photo (photos/h_bliger_nh35_snow_rose.jpg) shows the same
   * snowflake shape in pale rose gold metal (photo metal median RGB 237,228,219) with cool
   * grey lume (photo lume RGB 170,170,167 seconds diamond, 159,162,161 minute slot,
   * 160,168,169 hour diamond); the row uses color #ede4db and lume #b4b8b7. */
  const bligerSnowRoseBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh35_snow_rose review',
    build: { style: 'daytona', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_bliger_nh35_snow_rose', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowRoseBuild))})`);
  const bligerSnowRose = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!hour || !minute || !sec) return null;
    const ringOf = (g) => [...g.querySelectorAll('circle')].find((c) => c.getAttribute('fill') === 'none') || null;
    const hRing = ringOf(hour), mRing = ringOf(minute), sRing = ringOf(sec);
    const sHole = [...sec.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '0.21') || null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const ring = (c) => c ? { r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
      stroke: c.getAttribute('stroke') } : { r: 0, w: 0, stroke: '' };
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_snow_rose');
    return { hRing: ring(hRing), mRing: ring(mRing), sRing: ring(sRing),
      hLume: hour.querySelectorAll("polygon[fill='#b4b8b7']").length,
      mLume: minute.querySelectorAll("rect[fill='#b4b8b7']").length,
      sLume: sec.querySelectorAll("polygon[fill='#b4b8b7']").length,
      sTail: sec.querySelectorAll("rect[fill='#ede4db']").length,
      sHole: sHole ? sHole.getAttribute('fill') : '',
      cap: root.querySelectorAll("circle[r='1.15']").length,
      color: row && row.color, lume: row && row.lume, second: row && row.secondColor };
  })()`);
  check('Bliger NH35 snowflake rose-gold set paints all three hands in pale rose gold metal with cool grey lume',
    !!bligerSnowRose &&
      bligerSnowRose.hRing.r === 0.9 && bligerSnowRose.hRing.stroke === '#ede4db' &&
      bligerSnowRose.mRing.r === 0.66 && bligerSnowRose.mRing.stroke === '#ede4db' &&
      bligerSnowRose.sRing.r === 0.43 && bligerSnowRose.sRing.stroke === '#ede4db' &&
      bligerSnowRose.hLume === 1 && bligerSnowRose.mLume === 1 && bligerSnowRose.sLume === 1 &&
      bligerSnowRose.sTail === 1 && bligerSnowRose.sHole === '#20252b' && bligerSnowRose.cap === 0 &&
      bligerSnowRose.color === '#ede4db' && bligerSnowRose.lume === '#b4b8b7' && !bligerSnowRose.second,
    JSON.stringify(bligerSnowRose));

  /* The black snowflake photo (photos/h_bliger_nh35_snow_black.jpg) shows the same
   * snowflake shape in dark blue-grey metal (photo dark-metal median RGB 47,52,60) with pale
   * blue-grey lume (photo lume RGB 201,205,214 seconds diamond, 194,200,209 minute slot,
   * 195,200,208 hour diamond); the row uses color #2f343c and lume #d6dbe3. */
  const bligerSnowBlackBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh35_snow_black review',
    build: { style: 'daytona', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_bliger_nh35_snow_black', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowBlackBuild))})`);
  const bligerSnowBlack = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!hour || !minute || !sec) return null;
    const ringOf = (g) => [...g.querySelectorAll('circle')].find((c) => c.getAttribute('fill') === 'none') || null;
    const hRing = ringOf(hour), mRing = ringOf(minute), sRing = ringOf(sec);
    const sHole = [...sec.querySelectorAll('circle')].find((c) => c.getAttribute('r') === '0.21') || null;
    const r2 = (v) => Math.round(v * 100) / 100;
    const ring = (c) => c ? { r: r2(Number(c.getAttribute('r'))), w: r2(Number(c.getAttribute('stroke-width'))),
      stroke: c.getAttribute('stroke') } : { r: 0, w: 0, stroke: '' };
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_snow_black');
    const oldBlack = root.querySelectorAll('[fill="#2a2c30"], [stroke="#2a2c30"]').length;
    return { hRing: ring(hRing), mRing: ring(mRing), sRing: ring(sRing), oldBlack: oldBlack,
      hLume: hour.querySelectorAll("polygon[fill='#d6dbe3']").length,
      mLume: minute.querySelectorAll("rect[fill='#d6dbe3']").length,
      sLume: sec.querySelectorAll("polygon[fill='#d6dbe3']").length,
      sTail: sec.querySelectorAll("rect[fill='#2f343c']").length,
      sHole: sHole ? sHole.getAttribute('fill') : '',
      cap: root.querySelectorAll("circle[r='1.15']").length,
      color: row && row.color, lume: row && row.lume, second: row && row.secondColor };
  })()`);
  check('Bliger NH35 snowflake black set paints all three hands in dark blue-grey metal with pale blue-grey lume',
    !!bligerSnowBlack &&
      bligerSnowBlack.hRing.r === 0.9 && bligerSnowBlack.hRing.stroke === '#2f343c' &&
      bligerSnowBlack.mRing.r === 0.66 && bligerSnowBlack.mRing.stroke === '#2f343c' &&
      bligerSnowBlack.sRing.r === 0.43 && bligerSnowBlack.sRing.stroke === '#2f343c' &&
      bligerSnowBlack.hLume === 1 && bligerSnowBlack.mLume === 1 && bligerSnowBlack.sLume === 1 &&
      bligerSnowBlack.sTail === 1 && bligerSnowBlack.sHole === '#20252b' && bligerSnowBlack.cap === 0 &&
      bligerSnowBlack.oldBlack === 0 &&
      bligerSnowBlack.color === '#2f343c' && bligerSnowBlack.lume === '#d6dbe3' && !bligerSnowBlack.second,
    JSON.stringify(bligerSnowBlack));

  /* The Bliger NH35 baton (lancet) photo (photos/h_bliger_nh35_baton.jpg) shows plain gold
   * hands with no lume: leaf hour and minute blades widest at a round bore hole at the pivot
   * with a short point behind, and a seconds needle with a round hub boss, a pinion hole and
   * a kite tail. Sizes from the photo on the 12.5 mm minute hand (123 px, 9.87 px/mm). */
  const bligerLancetBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh35_baton review',
    build: { style: 'daytona', parts: { movement: 'nh35', case: 'c40diver', dial: 'd_black_sun',
      hands: 'h_bliger_nh35_baton', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerLancetBuild))})`);
  const bligerLancetHands = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2];
    if (!hour || !minute || !sec) return null;
    const blade = (g) => {
      const p = g.querySelector('polygon');
      const pts = p ? (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)) : [];
      const wide = pts.reduce((a, b) => Math.abs(b[0]) > Math.abs(a[0]) ? b : a, [0, 0]);
      const hole = g.querySelector('circle');
      return { polys: g.querySelectorAll('polygon').length, circles: g.querySelectorAll('circle').length,
        tip: pts.length ? Math.min(...pts.map((s) => s[1])) : 0,
        tail: pts.length ? Math.max(...pts.map((s) => s[1])) : 0,
        half: Math.abs(wide[0]), at: wide[1], holeR: Number(hole && hole.getAttribute('r')),
        holeCy: Number(hole && hole.getAttribute('cy')) };
    };
    const hb = blade(hour), mb = blade(minute);
    const sPolys = [...sec.querySelectorAll('polygon')].map((p) => (p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number)));
    const needle = sPolys[0] || [], paddle = sPolys[1] || [];
    const sCircles = [...sec.querySelectorAll('circle')].map((c) => Number(c.getAttribute('r'))).sort((a, b) => a - b);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_baton');
    return { count: groups.length,
      hPolys: hb.polys, hCircles: hb.circles, hTip: hb.tip, hTail: hb.tail, hHalf: hb.half, hAt: hb.at,
      hHoleR: hb.holeR, hHoleCy: hb.holeCy,
      mPolys: mb.polys, mCircles: mb.circles, mTip: mb.tip, mTail: mb.tail, mHalf: mb.half, mAt: mb.at,
      mHoleR: mb.holeR, mHoleCy: mb.holeCy,
      sPolys: sPolys.length, sCircles: sCircles, sLines: sec.querySelectorAll('line').length,
      sTip: needle.length ? Math.min(...needle.map((s) => s[1])) : 0,
      sNeedleHalf: needle.length ? Math.max(...needle.map((s) => Math.abs(s[0]))) : 0,
      sTail: paddle.length ? Math.max(...paddle.map((s) => s[1])) : 0,
      sTailHalf: paddle.length ? Math.max(...paddle.map((s) => Math.abs(s[0]))) : 0,
      cap: root.querySelectorAll("circle[r='1.15']").length,
      len: row && row.len, color: row && row.color, spec: row && row.spec, lume: row && row.lume };
  })()`);
  check('Bliger NH35 lancet baton set draws leaf blades with the bore hole at the pivot and a bossed seconds hand with a kite tail',
    !!bligerLancetHands && bligerLancetHands.count === 3 &&
      bligerLancetHands.hPolys === 2 && bligerLancetHands.hCircles === 1 &&
      bligerLancetHands.mPolys === 2 && bligerLancetHands.mCircles === 1 &&
      bligerLancetHands.hTip === -8 && bligerLancetHands.hTail === 2.5 &&
      bligerLancetHands.hHalf === 1.15 && bligerLancetHands.hAt === 0 &&
      bligerLancetHands.hHoleR === 0.58 && bligerLancetHands.hHoleCy === 0 &&
      bligerLancetHands.mTip === -12.5 && bligerLancetHands.mTail === 2.45 &&
      bligerLancetHands.mHalf === 0.97 && bligerLancetHands.mAt === 0 &&
      bligerLancetHands.mHoleR === 0.31 && bligerLancetHands.mHoleCy === 0 &&
      bligerLancetHands.sPolys === 2 && bligerLancetHands.sLines === 0 &&
      bligerLancetHands.sCircles.length === 2 && bligerLancetHands.sCircles[0] === 0.2 &&
      bligerLancetHands.sCircles[1] === 0.75 &&
      bligerLancetHands.sTip === -13.2 && bligerLancetHands.sNeedleHalf === 0.2 &&
      bligerLancetHands.sTail === 4.4 && bligerLancetHands.sTailHalf === 0.68 &&
      bligerLancetHands.cap === 0 &&
      bligerLancetHands.len.h === 8 && bligerLancetHands.len.m === 12.5 &&
      bligerLancetHands.len.s === 13.2 && bligerLancetHands.color === '#e1c8aa' &&
      /no lume/.test(String(bligerLancetHands.spec)) && bligerLancetHands.lume === undefined,
    JSON.stringify(bligerLancetHands));

  /* The Bliger NH35 baton silver photo (photos/h_bliger_nh35_baton_silver.jpg) shows the
   * same listing 212 set in bright silver with no lume; the photo scale is 11.0 px/mm. */
  const bligerLancetSilver = await evaluate(`(() => {
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh35_baton_silver');
    return row ? { color: row.color, len: row.len, spec: row.spec, style: row.style, lume: row.lume } : null;
  })()`);
  check('Bliger NH35 baton silver row carries the photo metal colour, the 13.2 mm needle and no lume',
    !!bligerLancetSilver && bligerLancetSilver.style === 'blg-lancet' &&
      bligerLancetSilver.color === '#dde0de' &&
      bligerLancetSilver.len.h === 8 && bligerLancetSilver.len.m === 12.5 && bligerLancetSilver.len.s === 13.2 &&
      /no lume/.test(String(bligerLancetSilver.spec)) && bligerLancetSilver.lume === undefined,
    JSON.stringify(bligerLancetSilver));

  /* The Bliger NH34 snowflake orange photo (photos/h_bliger_nh34_snow_orange.jpg) shows the
   * four-hand NH34 GMT set: silver hour and minute blades with open orange ring bases, a
   * silver seconds needle with an orange hub ring and tail, and an orange GMT hand with an
   * open ring hub and a square lume block at 0.545 of its 13.3 mm length (9.0 px/mm). */
  const bligerSnowOrangeBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_orange review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_orange', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowOrangeBuild))})`);
  const bligerSnowOrange = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_orange');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, color: row && row.color, gmtColor: row && row.gmtColor,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  check('Bliger NH34 snowflake orange set paints orange ring bases, an orange seconds hub and a long orange GMT hand with a square lume block',
    !!bligerSnowOrange &&
      bligerSnowOrange.count === 4 &&
      bligerSnowOrange.hRing.length === 1 && bligerSnowOrange.hRing[0] === '#b26c40' &&
      bligerSnowOrange.mRing.length === 1 && bligerSnowOrange.mRing[0] === '#b26c40' &&
      bligerSnowOrange.sRing.length === 1 && bligerSnowOrange.sRing[0] === '#b26c40' &&
      bligerSnowOrange.sTail.length === 1 && bligerSnowOrange.sTail[0] === '#b26c40' &&
      bligerSnowOrange.gRing.length === 1 && bligerSnowOrange.gRing[0] === '#b26c40' &&
      bligerSnowOrange.gFills.filter((f) => f === '#b26c40').length === 2 &&
      bligerSnowOrange.gFills.includes('#dbd7c4') &&
      bligerSnowOrange.gTip === -13.3 &&
      bligerSnowOrange.len.h === 8.2 && bligerSnowOrange.len.m === 12 &&
      bligerSnowOrange.len.s === 12.3 && bligerSnowOrange.len.gmt === 13.3 &&
      bligerSnowOrange.color === '#dfe4e9' && bligerSnowOrange.gmtColor === '#b26c40' &&
      bligerSnowOrange.lume === '#dbd7c4' &&
      /orange base rings/.test(String(bligerSnowOrange.spec)),
    JSON.stringify(bligerSnowOrange));

  /* The Bliger NH34 snowflake blue photo (photos/h_bliger_nh34_snow_blue.jpg, listing 215
   * option 5) shows the same GMT set with dark blue accents and a black ring on the blue
   * GMT hand; photo scale 7.9 px/mm on the 12.0 mm minute hand. */
  const bligerSnowBlueBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_blue review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_blue', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowBlueBuild))})`);
  const bligerSnowBlue = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_blue');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake green photo (photos/h_bliger_nh34_snow_green.jpg, listing 215
   * option 15) shows the same GMT set with black ring bases, a black seconds hub ring and tail,
   * and a dark green GMT hand with a black ring hub; photo scale 7.9 px/mm on the minute hand. */
  const bligerSnowGreenBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_green review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_green', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowGreenBuild))})`);
  const bligerSnowGreen = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_green');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, ringColor: row && row.ringColor,
      gmtRing: row && row.gmtRing, lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake red photo (photos/h_bliger_nh34_snow_red.jpg, listing 215
   * option 16) shows the same GMT set with black ring bases, a black seconds hub ring and tail,
   * and a dark red GMT hand with a black ring hub; photo scale 8.75 px/mm from the 3.2 mm GMT
   * ring hub and the 12.0 mm minute hand. */
  const bligerSnowRedBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_red review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_red', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowRedBuild))})`);
  const bligerSnowRed = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_red');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, ringColor: row && row.ringColor,
      gmtRing: row && row.gmtRing, lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake all-silver photo (photos/h_bliger_nh34_snow_silver.jpg,
   * listing 215 option 17) shows the same GMT set in silver throughout: ring bases, seconds
   * hub ring and tail, and the GMT ring hub all silver; photo scale about 8.0 px/mm on the
   * 12.0 mm minute hand. */
  const bligerSnowSilverBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_silver review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_silver', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowSilverBuild))})`);
  const bligerSnowSilver = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_silver');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, color: row && row.color,
      ringColor: row && row.ringColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake gold photo (photos/h_bliger_nh34_snow_gold.jpg, listing 215
   * option 18) shows the same GMT set in yellow gold throughout: ring bases, seconds hub ring
   * and tail, and the GMT ring hub all gold; photo scale about 8.1 px/mm on the minute hand. */
  const bligerSnowGoldNh34Build = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_gold review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_gold', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowGoldNh34Build))})`);
  const bligerSnowGoldNh34 = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_gold');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, color: row && row.color,
      ringColor: row && row.ringColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake rose-gold photo (photos/h_bliger_nh34_snow_rose.jpg, listing
   * 215 option 19) shows the same GMT set in rose gold throughout: ring bases, seconds hub
   * ring and tail, and the GMT ring hub all rose gold; scale about 8.1 px/mm on the minute hand. */
  const bligerSnowRoseNh34Build = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_rose review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_rose', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowRoseNh34Build))})`);
  const bligerSnowRoseNh34 = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_rose');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, color: row && row.color,
      ringColor: row && row.ringColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake bronze photo (photos/h_bliger_nh34_snow_bronze.jpg, listing
   * 215 option 18) shows the same GMT set in a dark bronze (olive-brown) finish throughout:
   * ring bases, seconds hub ring and tail, and the GMT ring hub are bronze; the lume is warm
   * off-white. Scale about 8.3 px/mm on the 13.3 mm GMT hand. */
  const bligerSnowBronzeNh34Build = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_bronze review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_bronze', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowBronzeNh34Build))})`);
  const bligerSnowBronzeNh34 = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_bronze');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, color: row && row.color,
      ringColor: row && row.ringColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger NH34 snowflake black photo (photos/h_bliger_nh34_snow_black.jpg, listing
   * 215 option 20) shows the same GMT set in a black finish throughout: ring bases,
   * seconds hub ring and tail, and the GMT ring hub are black; the lume is a neutral
   * near-white. Scale about 8.1 px/mm from the 3.2 mm GMT ring (26 px) and minute ring (15 px). */
  const bligerSnowBlackNh34Build = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_nh34_snow_black review',
    build: { style: 'daytona', parts: { movement: 'nh34', case: 'c40diver', dial: 'd_gmt_black',
      hands: 'h_bliger_nh34_snow_black', crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_bracelet' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerSnowBlackNh34Build))})`);
  const bligerSnowBlackNh34 = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const ringStrokes = (g) => [...g.querySelectorAll("circle[fill='none']")].map((c) => c.getAttribute('stroke'));
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_nh34_snow_black');
    return { count: groups.length,
      hRing: ringStrokes(hour), mRing: ringStrokes(minute),
      sRing: ringStrokes(sec), sTail: [...sec.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
      gRing: ringStrokes(gmt), gFills: gmtPolys.map((p) => p.getAttribute('fill')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      len: row && row.len, gmtColor: row && row.gmtColor, color: row && row.color,
      ringColor: row && row.ringColor, gmtRing: row && row.gmtRing,
      lume: row && row.lume, spec: row && row.spec };
  })()`);
  /* The Bliger Ronda 515.24H GMT set (photos/h_bliger_ronda_gmt.jpg, 9.38 px/mm from the
   * 3.20 mm GMT ring, 30 px): silver hands with a dark red GMT hand; ring hubs, the
   * Mercedes wheel, the blade slot and the open triangle arrow match the photo. */
  const bligerRondaGmtBuild = {
    format: 'watch-studio-build', version: 1, name: 'h_bliger_ronda_gmt review',
    build: { style: 'daytona', parts: { movement: 'r515_24h', case: 'c36quartz', dial: 'd_qt_gmt',
      hands: 'h_bliger_ronda_gmt', crystal: 'x_sapph_30', crown: 'w_sii_dt', strap: 's_leather_18' },
    time: { h: 10, m: 10, s: 38 }, tools: false }, dial: null, customParts: []
  };
  await evaluate(`window.__openBuildText(${JSON.stringify(JSON.stringify(bligerRondaGmtBuild))})`);
  const bligerRondaGmt = await evaluate(`(() => {
    const root = document.querySelector('#hands > g');
    if (!root) return null;
    const groups = [...root.children].filter((n) => n.tagName === 'g' && /^rotate\\(/.test(n.getAttribute('transform') || ''));
    const hour = groups[0], minute = groups[1], sec = groups[2], gmt = groups[3];
    if (!hour || !minute || !sec || !gmt) return null;
    const rings = (g) => [...g.querySelectorAll("circle[fill='none']")].filter((c) => c.getAttribute('stroke') !== '#1b2229').map((c) => [c.getAttribute('stroke'), Number(c.getAttribute('r')), Number(c.getAttribute('cy') || 0)]);
    const gmtPolys = [...gmt.querySelectorAll('polygon')];
    const gmtPts = gmtPolys.reduce((a, p) => a.concat((p.getAttribute('points') || '').trim().split(' ').map((q) => q.split(',').map(Number))), []);
    const row = CATALOG.hands.find((h) => h.id === 'h_bliger_ronda_gmt');
    return { count: groups.length, hRings: rings(hour), mRings: rings(minute), sRings: rings(sec),
      gRings: rings(gmt), gLines: [...gmt.querySelectorAll('line')].map((l) => l.getAttribute('stroke')),
      gStrokes: gmtPolys.map((p) => p.getAttribute('stroke')),
      gTip: gmtPts.length ? Math.min(...gmtPts.map((p) => p[1])) : 0,
      spades: [...hour.querySelectorAll('line')].filter((l) => l.getAttribute('stroke') === '#f0f3f5').length,
      hOutline: hour.querySelectorAll('[stroke="#1b2229"]').length, mRects: minute.querySelectorAll('rect').length,
      len: row && row.len, color: row && row.color, gmtColor: row && row.gmtColor, lume: row && row.lume,
      spec: row && row.spec };
  })()`);
  check('Bliger Ronda GMT set paints silver hands and a dark red GMT hand with photo sizes',
    !!bligerRondaGmt &&
      bligerRondaGmt.count === 4 &&
      bligerRondaGmt.hRings.length === 2 && bligerRondaGmt.hRings[0][0] === '#f0f3f5' && bligerRondaGmt.hRings[0][1] === 1.08 &&
      bligerRondaGmt.hRings[1][0] === '#f0f3f5' && bligerRondaGmt.hRings[1][1] === 1.5 && bligerRondaGmt.hRings[1][2] === -5.2 &&
      bligerRondaGmt.spades === 3 && bligerRondaGmt.hOutline === 8 &&
      bligerRondaGmt.mRings.length === 1 && bligerRondaGmt.mRings[0][0] === '#f0f3f5' && bligerRondaGmt.mRings[0][1] === 0.8 &&
      bligerRondaGmt.mRects === 2 &&
      bligerRondaGmt.sRings.length === 2 && bligerRondaGmt.sRings[0][0] === '#f0f3f5' && bligerRondaGmt.sRings[0][1] === 0.48 &&
      bligerRondaGmt.sRings[1][0] === '#f0f3f5' && bligerRondaGmt.sRings[1][1] === 0.67 && bligerRondaGmt.sRings[1][2] === -8.05 &&
      bligerRondaGmt.gRings.length === 1 && bligerRondaGmt.gRings[0][0] === '#f0f3f5' && bligerRondaGmt.gRings[0][1] === 1.39 &&
      bligerRondaGmt.gLines.includes('#401822') &&
      bligerRondaGmt.gStrokes.includes('#f0f3f5') &&
      Math.abs(bligerRondaGmt.gTip + 13.865) < 0.01 &&
      bligerRondaGmt.len.h === 8.3 && bligerRondaGmt.len.m === 12.8 && bligerRondaGmt.len.s === 13.6 && bligerRondaGmt.len.gmt === 14 &&
      bligerRondaGmt.color === '#f0f3f5' && bligerRondaGmt.gmtColor === '#401822' && bligerRondaGmt.lume === undefined &&
      /silver hands, red GMT hand/.test(String(bligerRondaGmt.spec)),
    JSON.stringify(bligerRondaGmt));

  check('Bliger NH34 snowflake black set paints every ring, hub and the GMT hand in black',
    !!bligerSnowBlackNh34 &&
      bligerSnowBlackNh34.count === 4 &&
      bligerSnowBlackNh34.hRing.length === 1 && bligerSnowBlackNh34.hRing[0] === '#3f3d38' &&
      bligerSnowBlackNh34.mRing.length === 1 && bligerSnowBlackNh34.mRing[0] === '#3f3d38' &&
      bligerSnowBlackNh34.sRing.length === 1 && bligerSnowBlackNh34.sRing[0] === '#3f3d38' &&
      bligerSnowBlackNh34.sTail.length === 1 && bligerSnowBlackNh34.sTail[0] === '#3f3d38' &&
      bligerSnowBlackNh34.gRing.length === 1 && bligerSnowBlackNh34.gRing[0] === '#3f3d38' &&
      bligerSnowBlackNh34.gFills.filter((f) => f === '#3f3d38').length === 2 &&
      bligerSnowBlackNh34.gFills.includes('#d6d4cf') &&
      bligerSnowBlackNh34.gTip === -13.3 &&
      bligerSnowBlackNh34.len.h === 8.2 && bligerSnowBlackNh34.len.m === 12 &&
      bligerSnowBlackNh34.len.s === 12.3 && bligerSnowBlackNh34.len.gmt === 13.3 &&
      bligerSnowBlackNh34.color === '#3f3d38' && bligerSnowBlackNh34.gmtColor === '#3f3d38' &&
      bligerSnowBlackNh34.ringColor === undefined && bligerSnowBlackNh34.gmtRing === undefined &&
      bligerSnowBlackNh34.lume === '#d6d4cf' &&
      /black finish/.test(String(bligerSnowBlackNh34.spec)),
    JSON.stringify(bligerSnowBlackNh34));

  check('Bliger NH34 snowflake bronze set paints every ring, hub and the GMT hand in bronze',
    !!bligerSnowBronzeNh34 &&
      bligerSnowBronzeNh34.count === 4 &&
      bligerSnowBronzeNh34.hRing.length === 1 && bligerSnowBronzeNh34.hRing[0] === '#9a8f78' &&
      bligerSnowBronzeNh34.mRing.length === 1 && bligerSnowBronzeNh34.mRing[0] === '#9a8f78' &&
      bligerSnowBronzeNh34.sRing.length === 1 && bligerSnowBronzeNh34.sRing[0] === '#9a8f78' &&
      bligerSnowBronzeNh34.sTail.length === 1 && bligerSnowBronzeNh34.sTail[0] === '#9a8f78' &&
      bligerSnowBronzeNh34.gRing.length === 1 && bligerSnowBronzeNh34.gRing[0] === '#9a8f78' &&
      bligerSnowBronzeNh34.gFills.filter((f) => f === '#9a8f78').length === 2 &&
      bligerSnowBronzeNh34.gFills.includes('#ddd6cd') &&
      bligerSnowBronzeNh34.gTip === -13.3 &&
      bligerSnowBronzeNh34.len.h === 8.2 && bligerSnowBronzeNh34.len.m === 12 &&
      bligerSnowBronzeNh34.len.s === 12.3 && bligerSnowBronzeNh34.len.gmt === 13.3 &&
      bligerSnowBronzeNh34.color === '#9a8f78' && bligerSnowBronzeNh34.gmtColor === '#9a8f78' &&
      bligerSnowBronzeNh34.ringColor === undefined && bligerSnowBronzeNh34.gmtRing === undefined &&
      bligerSnowBronzeNh34.lume === '#ddd6cd' &&
      /bronze finish/.test(String(bligerSnowBronzeNh34.spec)),
    JSON.stringify(bligerSnowBronzeNh34));

  check('Bliger NH34 snowflake rose-gold set paints every ring, hub and the GMT hand in rose gold',
    !!bligerSnowRoseNh34 &&
      bligerSnowRoseNh34.count === 4 &&
      bligerSnowRoseNh34.hRing.length === 1 && bligerSnowRoseNh34.hRing[0] === '#ecc9a8' &&
      bligerSnowRoseNh34.mRing.length === 1 && bligerSnowRoseNh34.mRing[0] === '#ecc9a8' &&
      bligerSnowRoseNh34.sRing.length === 1 && bligerSnowRoseNh34.sRing[0] === '#ecc9a8' &&
      bligerSnowRoseNh34.sTail.length === 1 && bligerSnowRoseNh34.sTail[0] === '#ecc9a8' &&
      bligerSnowRoseNh34.gRing.length === 1 && bligerSnowRoseNh34.gRing[0] === '#ecc9a8' &&
      bligerSnowRoseNh34.gFills.filter((f) => f === '#ecc9a8').length === 2 &&
      bligerSnowRoseNh34.gFills.includes('#dad1c0') &&
      bligerSnowRoseNh34.gTip === -13.3 &&
      bligerSnowRoseNh34.len.h === 8.2 && bligerSnowRoseNh34.len.m === 12 &&
      bligerSnowRoseNh34.len.s === 12.3 && bligerSnowRoseNh34.len.gmt === 13.3 &&
      bligerSnowRoseNh34.color === '#ecc9a8' && bligerSnowRoseNh34.gmtColor === '#ecc9a8' &&
      bligerSnowRoseNh34.ringColor === undefined && bligerSnowRoseNh34.gmtRing === undefined &&
      bligerSnowRoseNh34.lume === '#dad1c0' &&
      /rose-gold finish/.test(String(bligerSnowRoseNh34.spec)),
    JSON.stringify(bligerSnowRoseNh34));

  check('Bliger NH34 snowflake gold set paints every ring, hub and the GMT hand in yellow gold',
    !!bligerSnowGoldNh34 &&
      bligerSnowGoldNh34.count === 4 &&
      bligerSnowGoldNh34.hRing.length === 1 && bligerSnowGoldNh34.hRing[0] === '#f0e1b2' &&
      bligerSnowGoldNh34.mRing.length === 1 && bligerSnowGoldNh34.mRing[0] === '#f0e1b2' &&
      bligerSnowGoldNh34.sRing.length === 1 && bligerSnowGoldNh34.sRing[0] === '#f0e1b2' &&
      bligerSnowGoldNh34.sTail.length === 1 && bligerSnowGoldNh34.sTail[0] === '#f0e1b2' &&
      bligerSnowGoldNh34.gRing.length === 1 && bligerSnowGoldNh34.gRing[0] === '#f0e1b2' &&
      bligerSnowGoldNh34.gFills.filter((f) => f === '#f0e1b2').length === 2 &&
      bligerSnowGoldNh34.gFills.includes('#dfd4c1') &&
      bligerSnowGoldNh34.gTip === -13.3 &&
      bligerSnowGoldNh34.len.h === 8.2 && bligerSnowGoldNh34.len.m === 12 &&
      bligerSnowGoldNh34.len.s === 12.3 && bligerSnowGoldNh34.len.gmt === 13.3 &&
      bligerSnowGoldNh34.color === '#f0e1b2' && bligerSnowGoldNh34.gmtColor === '#f0e1b2' &&
      bligerSnowGoldNh34.ringColor === undefined && bligerSnowGoldNh34.gmtRing === undefined &&
      bligerSnowGoldNh34.lume === '#dfd4c1' &&
      /gold finish/.test(String(bligerSnowGoldNh34.spec)),
    JSON.stringify(bligerSnowGoldNh34));

  check('Bliger NH34 snowflake all-silver set paints every ring, hub and the GMT hand in silver',
    !!bligerSnowSilver &&
      bligerSnowSilver.count === 4 &&
      bligerSnowSilver.hRing.length === 1 && bligerSnowSilver.hRing[0] === '#dfe4e9' &&
      bligerSnowSilver.mRing.length === 1 && bligerSnowSilver.mRing[0] === '#dfe4e9' &&
      bligerSnowSilver.sRing.length === 1 && bligerSnowSilver.sRing[0] === '#dfe4e9' &&
      bligerSnowSilver.sTail.length === 1 && bligerSnowSilver.sTail[0] === '#dfe4e9' &&
      bligerSnowSilver.gRing.length === 1 && bligerSnowSilver.gRing[0] === '#dfe4e9' &&
      bligerSnowSilver.gFills.filter((f) => f === '#dfe4e9').length === 2 &&
      bligerSnowSilver.gFills.includes('#dfd6cb') &&
      bligerSnowSilver.gTip === -13.3 &&
      bligerSnowSilver.len.h === 8.2 && bligerSnowSilver.len.m === 12 &&
      bligerSnowSilver.len.s === 12.3 && bligerSnowSilver.len.gmt === 13.3 &&
      bligerSnowSilver.color === '#dfe4e9' && bligerSnowSilver.gmtColor === '#dfe4e9' &&
      bligerSnowSilver.ringColor === undefined && bligerSnowSilver.gmtRing === undefined &&
      bligerSnowSilver.lume === '#dfd6cb' &&
      /all-silver/.test(String(bligerSnowSilver.spec)),
    JSON.stringify(bligerSnowSilver));

  check('Bliger NH34 snowflake red set paints black rings and seconds hub, a dark red GMT hand with a black ring',
    !!bligerSnowRed &&
      bligerSnowRed.count === 4 &&
      bligerSnowRed.hRing.length === 1 && bligerSnowRed.hRing[0] === '#2e2a27' &&
      bligerSnowRed.mRing.length === 1 && bligerSnowRed.mRing[0] === '#2e2a27' &&
      bligerSnowRed.sRing.length === 1 && bligerSnowRed.sRing[0] === '#2e2a27' &&
      bligerSnowRed.sTail.length === 1 && bligerSnowRed.sTail[0] === '#2e2a27' &&
      bligerSnowRed.gRing.length === 1 && bligerSnowRed.gRing[0] === '#221d18' &&
      bligerSnowRed.gFills.filter((f) => f === '#5e3330').length === 2 &&
      bligerSnowRed.gFills.includes('#e5ded5') &&
      bligerSnowRed.gTip === -13.3 &&
      bligerSnowRed.len.h === 8.2 && bligerSnowRed.len.m === 12 &&
      bligerSnowRed.len.s === 12.3 && bligerSnowRed.len.gmt === 13.3 &&
      bligerSnowRed.gmtColor === '#5e3330' && bligerSnowRed.ringColor === '#2e2a27' &&
      bligerSnowRed.gmtRing === '#221d18' && bligerSnowRed.lume === '#e5ded5' &&
      /black base rings/.test(String(bligerSnowRed.spec)) && /dark red GMT hand/.test(String(bligerSnowRed.spec)),
    JSON.stringify(bligerSnowRed));

  check('Bliger NH34 snowflake green set paints black rings and seconds hub, a dark green GMT hand with a black ring',
    !!bligerSnowGreen &&
      bligerSnowGreen.count === 4 &&
      bligerSnowGreen.hRing.length === 1 && bligerSnowGreen.hRing[0] === '#2c2822' &&
      bligerSnowGreen.mRing.length === 1 && bligerSnowGreen.mRing[0] === '#2c2822' &&
      bligerSnowGreen.sRing.length === 1 && bligerSnowGreen.sRing[0] === '#2c2822' &&
      bligerSnowGreen.sTail.length === 1 && bligerSnowGreen.sTail[0] === '#2c2822' &&
      bligerSnowGreen.gRing.length === 1 && bligerSnowGreen.gRing[0] === '#24221a' &&
      bligerSnowGreen.gFills.filter((f) => f === '#2b3c28').length === 2 &&
      bligerSnowGreen.gFills.includes('#e1d8cc') &&
      bligerSnowGreen.gTip === -13.3 &&
      bligerSnowGreen.len.h === 8.2 && bligerSnowGreen.len.m === 12 &&
      bligerSnowGreen.len.s === 12.3 && bligerSnowGreen.len.gmt === 13.3 &&
      bligerSnowGreen.gmtColor === '#2b3c28' && bligerSnowGreen.ringColor === '#2c2822' &&
      bligerSnowGreen.gmtRing === '#24221a' && bligerSnowGreen.lume === '#e1d8cc' &&
      /black base rings/.test(String(bligerSnowGreen.spec)),
    JSON.stringify(bligerSnowGreen));

  check('Bliger NH34 snowflake blue set paints dark blue rings, a blue seconds hub and a blue GMT hand with a black ring',
    !!bligerSnowBlue &&
      bligerSnowBlue.count === 4 &&
      bligerSnowBlue.hRing.length === 1 && bligerSnowBlue.hRing[0] === '#243651' &&
      bligerSnowBlue.mRing.length === 1 && bligerSnowBlue.mRing[0] === '#243651' &&
      bligerSnowBlue.sRing.length === 1 && bligerSnowBlue.sRing[0] === '#243651' &&
      bligerSnowBlue.sTail.length === 1 && bligerSnowBlue.sTail[0] === '#243651' &&
      bligerSnowBlue.gRing.length === 1 && bligerSnowBlue.gRing[0] === '#0e0d08' &&
      bligerSnowBlue.gFills.filter((f) => f === '#243651').length === 2 &&
      bligerSnowBlue.gFills.includes('#d3d3ca') &&
      bligerSnowBlue.gTip === -13.3 &&
      bligerSnowBlue.len.h === 8.2 && bligerSnowBlue.len.m === 12 &&
      bligerSnowBlue.len.s === 12.3 && bligerSnowBlue.len.gmt === 13.3 &&
      bligerSnowBlue.gmtColor === '#243651' && bligerSnowBlue.gmtRing === '#0e0d08' &&
      bligerSnowBlue.lume === '#d3d3ca' &&
      /blue base rings/.test(String(bligerSnowBlue.spec)),
    JSON.stringify(bligerSnowBlue));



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
    check('a design file opened while the app is running replaces the bench in the same window',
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
      listed.indexOf('Arg Library') !== -1 && startToast === 'Imported 1 design.',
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
        /Restoring a backup may bring your designs back/.test(notice.text) && notice.restore,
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

    /* ---------------- newer desktop controls on the tablet ---------------- */
    await evaluate(`(() => {
      const input = (id, value) => { const n = document.getElementById(id); if (!n) throw new Error(id);
        n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      input('thole', '1.25');
      const style = document.getElementById('ttrackstyle');
      style.value = 'subminute'; style.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    await evaluate(`(() => {
      const input = (id, value) => { const n = document.getElementById(id); if (!n) throw new Error(id);
        n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      input('ttracksize', '150'); input('ttrackticks', '3'); input('ttrackinset', '1.2');
      input('tmarkersize', '125'); input('tmarkerspread', '1.5'); input('tindexheight', '0.75');
      const hour = document.querySelector('[data-hour="6"]');
      hour.checked = false; hour.dispatchEvent(new Event('change', { bubbles: true }));
      ['0', '6'].forEach((h) => {
        const tick = document.querySelector('#tcontrols [data-tick-hour="' + h + '"]');
        tick.checked = true; tick.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const curve = document.querySelector('[data-field="curvedText"]');
      curve.checked = true; curve.dispatchEvent(new Event('input', { bubbles: true }));
      const extra = document.getElementById('textrawindow');
      extra.value = 'moonphase'; extra.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    await evaluate(`(() => { document.getElementById('tmgadd').click(); return true; })()`);
    await sleep(180);
    await evaluate(`(() => { document.getElementById('tdecadd').click(); return true; })()`);
    await sleep(200);
    await evaluate(`(() => {
      const kind = document.querySelector('#tcontrols [data-deco-field="kind"]');
      kind.value = 'tachymeter'; kind.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    await evaluate(`(() => {
      const sec = document.getElementById('tsector');
      sec.value = 'cross'; sec.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(180);
    await evaluate(`(() => {
      const box = document.getElementById('tsectornumerals');
      box.checked = true; box.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    const tabletControls = await evaluate(`(() => {
      const T = window.__tablet, d = T.draft();
      return { hole: d.centreHole, trackStyle: d.trackStyle, trackSize: d.trackSize, trackTicks: d.trackTicks,
        trackInset: d.trackInset, markerSize: d.markerSize, markerSpread: d.markerSpread, indexHeight: d.indexHeight,
        visible: d.visibleHours, skip: d.skipTickHours,
        tickVal: (document.getElementById('ttickhoursval') || {}).textContent || '',
        groups: d.markerGroups.length, decos: d.decorations.length,
        sector: d.sector, sectorNumerals: d.sectorNumerals,
        sectorNums: !!document.getElementById('tsectornumerals'),
        decoKinds: [...document.querySelectorAll('#tcontrols [data-deco-field="kind"] option')].map((o) => o.value).join(','),
        curved: d.curvedText, extra: d.extraWindow, svg: T.svg(), spec: T.spec(),
        refs: { ticks: !!document.getElementById('ttrackticks'), size: !!document.getElementById('tmarkersize'),
          tickBoxes: document.querySelectorAll('#tcontrols [data-tick-hour]').length,
          ranges: document.querySelectorAll('[data-deco-num]').length, mgs: document.querySelectorAll('[data-mg-field]').length } };
    })()`);
    check('the tablet offers the newer desktop controls and they change the design',
      tabletControls.hole === 1.25 && tabletControls.trackStyle === 'subminute' &&
        tabletControls.trackSize === 150 && tabletControls.trackTicks === 3 &&
        tabletControls.trackInset === 1.2 && tabletControls.markerSize === 125 &&
        tabletControls.markerSpread === 1.5 && tabletControls.indexHeight === 0.75 &&
        Array.isArray(tabletControls.visible) && tabletControls.visible.join(',') === '0,1,2,3,4,5,7,8,9,10,11' &&
        Array.isArray(tabletControls.skip) && tabletControls.skip.join(',') === '0,6' &&
        tabletControls.tickVal === '2 of 12' &&
        tabletControls.groups === 1 && tabletControls.decos === 1 &&
        tabletControls.curved === true && tabletControls.extra === 'moonphase' &&
        tabletControls.svg.indexOf('data-curved="1"') !== -1 &&
        tabletControls.svg.indexOf('data-extra-window="moonphase"') !== -1 &&
        /^Minute track.*1\.20 mm inset · sub-minute ticks \(3 per minute\) · tracks at 150%/m.test(tabletControls.spec) &&
        tabletControls.spec.indexOf('hour ticks skipped at 12 and 6') !== -1 &&
        /^Text layout.*Curved along the dial/m.test(tabletControls.spec) &&
        /^Extra window.*Moon phase at 6 o'clock/m.test(tabletControls.spec) &&
        /^Extra markers.*Triangle at 12/m.test(tabletControls.spec) &&
        /^Decorations.*Tachymeter scale · Ø24\.0 mm/m.test(tabletControls.spec) &&
        tabletControls.sector === 'cross' && tabletControls.sectorNumerals === true &&
        tabletControls.sectorNums &&
        tabletControls.svg.indexOf('data-sector="cross"') !== -1 &&
        tabletControls.svg.indexOf('data-sector-numeral="12"') !== -1 &&
        /^Sector \.+ Two circles and crosshair · sector numerals [0-9]+\.[0-9]{2} mm at (?:12|3|6|9)(?:, (?:12|3|6|9))*(?: and (?:12|3|6|9))?$/m.test(tabletControls.spec) &&
        tabletControls.decoKinds === 'ring,line,tachymeter,pulsometer,telemeter' &&
        tabletControls.svg.indexOf('>500</text>') !== -1 &&
        tabletControls.refs.ticks && tabletControls.refs.size && tabletControls.refs.tickBoxes === 12 &&
        tabletControls.refs.ranges === 2 && tabletControls.refs.mgs === 2,
      JSON.stringify({ hole: tabletControls.hole, trackStyle: tabletControls.trackStyle,
        trackSize: tabletControls.trackSize, visible: tabletControls.visible, refs: tabletControls.refs }));
    await evaluate(`(() => {
      const box = document.getElementById('tsectornumerals');
      if (box) { box.checked = false; box.dispatchEvent(new Event('input', { bubbles: true })); }
      const sec = document.getElementById('tsector');
      sec.value = 'none'; sec.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(160);

    const tabletMaterialStart = await evaluate(`(() => {
      const m = document.querySelector('#tcontrols [data-field="material"]');
      const f = document.querySelector('#tcontrols [data-field="colourFinish"]');
      return { material: m ? m.value : null, finish: f ? f.value : null };
    })()`);
    await evaluate(`(() => { const m = document.querySelector('#tcontrols [data-field="material"]');
      m.value = 'copper'; m.dispatchEvent(new Event('input', { bubbles: true }));
      const f = document.querySelector('#tcontrols [data-field="colourFinish"]');
      f.value = 'base-metal'; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(220);
    const tabletMaterial = await evaluate(`(() => { const T = window.__tablet, d = T.draft();
      const c = document.getElementById('tcontrols');
      return { material: d.material, finish: d.colourFinish, text: c.textContent, spec: T.spec() }; })()`);
    check('the tablet sets the dial metal and colour finish with its price and notes',
      tabletMaterialStart.material === 'brass' && tabletMaterialStart.finish === 'paint' &&
        tabletMaterial.material === 'copper' && tabletMaterial.finish === 'base-metal' &&
        tabletMaterial.text.indexOf('Copper · Base metal (bare) · Guide +$18 over the dial quote') >= 0 &&
        tabletMaterial.text.indexOf("Print on a supplied blank uses the maker's own blank") >= 0 &&
        tabletMaterial.text.indexOf('A dial face image covers the blank: the base metal will not show.') >= 0 &&
        /^Dial material \.+ Copper · Base metal \(bare\)$/m.test(tabletMaterial.spec) &&
        /^Material price \.+ Guide \+\$18 over the dial quote$/m.test(tabletMaterial.spec) &&
        /^Material notes \.+ Print on a supplied blank uses the maker's own blank.*A dial face image covers the blank: the base metal will not show\.$/m.test(tabletMaterial.spec),
      JSON.stringify({ start: tabletMaterialStart, now: [tabletMaterial.material, tabletMaterial.finish] }));
    await evaluate(`(() => { const m = document.querySelector('#tcontrols [data-field="material"]');
      m.value = 'brass'; m.dispatchEvent(new Event('input', { bubbles: true }));
      const f = document.querySelector('#tcontrols [data-field="colourFinish"]');
      f.value = 'paint'; f.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(160);

    const tabletTextStart = await evaluate(`(() => {
      const rows = [...document.querySelectorAll('#tcontrols [data-line-row]')];
      const b = document.getElementById('tbrand'), s = document.getElementById('tsub');
      return { rows: rows.length, brand: b ? b.value : null, sub: s ? s.value : null };
    })()`);
    const tabletStartBrand = tabletTextStart.brand;
    const tabletStartSub = tabletTextStart.sub;
    check('the tablet starts with lines at 12 and 6 and the same text inputs',
      tabletTextStart.rows === 2 && !!tabletStartBrand && !!tabletStartSub, JSON.stringify(tabletTextStart));
    await evaluate(`(() => {
      const c = document.getElementById('tcontrols');
      const setLine = (i, field, value) => { const n = c.querySelector('[data-line="' + i + '"][data-line-field="' + field + '"]');
        if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      setLine(0, 'font', 'serif'); setLine(0, 'size', '120'); setLine(0, 'ink', '#c0392b'); setLine(0, 'spacing', '1.3');
      const bold = c.querySelector('[data-line="0"][data-line-field="bold"]'); bold.checked = true;
      bold.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('tlineadd12').click();
      return true;
    })()`);
    await sleep(220);
    await evaluate(`(() => {
      const c = document.getElementById('tcontrols');
      const setLine = (i, field, value) => { const n = c.querySelector('[data-line="' + i + '"][data-line-field="' + field + '"]');
        if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      setLine(2, 'text', '1765'); setLine(2, 'size', '80');
      const italic = c.querySelector('[data-line="2"][data-line-field="italic"]'); italic.checked = true;
      italic.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(220);
    const tabletTextBlock = await evaluate(`(() => {
      const T = window.__tablet, d = T.draft();
      return { lines: d.textLines, brand: d.brand, sub: d.sub, rows: document.querySelectorAll('#tcontrols [data-line-row]').length,
        svg: T.svg(), spec: T.spec() };
    })()`);
    check('the tablet adds styled text lines at 12 and 6 and keeps the aliases in step',
      tabletTextBlock.rows === 3 && tabletTextBlock.lines.length === 3 &&
        tabletTextBlock.lines[0].text === tabletStartBrand && tabletTextBlock.lines[1].text === tabletStartSub &&
        tabletTextBlock.lines[0].font === 'serif' && tabletTextBlock.lines[0].size === 120 &&
        tabletTextBlock.lines[0].ink === '#c0392b' && tabletTextBlock.lines[0].spacing === 1.3 &&
        tabletTextBlock.lines[0].bold === true && tabletTextBlock.lines[2].text === '1765' &&
        tabletTextBlock.lines[2].size === 80 && tabletTextBlock.lines[2].italic === true &&
        tabletTextBlock.brand === tabletStartBrand && tabletTextBlock.sub === tabletStartSub &&
        tabletTextBlock.svg.indexOf('font-weight="700"') >= 0 &&
        tabletTextBlock.svg.indexOf('font-style="italic"') >= 0 &&
        tabletTextBlock.svg.indexOf('fill="#c0392b"') >= 0 &&
        (tabletTextBlock.spec.split('\n').find((l) => l.indexOf('Text at 12') === 0) || '')
          .indexOf(tabletStartBrand + ' (Serif) · 1765 (Sans-serif)') >= 0 &&
        (tabletTextBlock.spec.split('\n').find((l) => l.indexOf('Text styles') === 0) || '')
          .indexOf(tabletStartBrand + ' at 12 (Serif · 120% · #C0392B · 1.3 mm gap · bold)') >= 0,
      JSON.stringify({ rows: tabletTextBlock.rows, brand: tabletTextBlock.brand,
        style: tabletTextBlock.spec.match(/^Text styles.*$/m) }));
    await evaluate(`(() => {
      document.querySelector('#tcontrols [data-line-remove="2"]').click();
      return true;
    })()`);
    await sleep(220);
    await evaluate(`(() => {
      const c = document.getElementById('tcontrols');
      const setLine = (i, field, value) => { const n = c.querySelector('[data-line="' + i + '"][data-line-field="' + field + '"]');
        if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      setLine(0, 'font', 'sans'); setLine(0, 'size', '100'); setLine(0, 'ink', ''); setLine(0, 'spacing', '0.6');
      const bold = c.querySelector('[data-line="0"][data-line-field="bold"]'); bold.checked = false;
      bold.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(180);
    const tabletTextBack = await evaluate(`(() => ({ rows: document.querySelectorAll('#tcontrols [data-line-row]').length,
      lines: window.__tablet.draft().textLines }))()`);
    check('removing the tablet text line leaves the two classic lines in place',
      tabletTextBack.rows === 2 && tabletTextBack.lines.length === 2 &&
        tabletTextBack.lines[0].text === tabletStartBrand && tabletTextBack.lines[1].text === tabletStartSub,
      JSON.stringify({ rows: tabletTextBack.rows }));

    const tabletLayers0 = await evaluate(`(() => {
      const rows = [...document.querySelectorAll('#tcontrols [data-layer-row]')];
      return { count: rows.length, ids: rows.map((r) => r.getAttribute('data-layer-row')) };
    })()`);
    await evaluate(`(() => { document.querySelector('[data-layer-up="text"]').click(); return true; })()`);
    await sleep(220);
    const tabletLayers = await evaluate(`(() => {
      const T = window.__tablet, d = T.draft();
      const rows = [...document.querySelectorAll('#tcontrols [data-layer-row]')];
      return { count: rows.length, ids: rows.map((r) => r.getAttribute('data-layer-row')),
        layers: d.printLayers.slice(0, 2).join(','),
        firstLabel: rows[0] ? rows[0].querySelector('.dlayername').textContent.trim() : '',
        buttons: rows[0] ? rows[0].querySelectorAll('button').length : 0,
        inputs: document.querySelectorAll('#tcontrols [data-layer-row] input').length,
        svg: T.svg(), spec: T.spec(),
        preview: document.getElementById('tpreview').innerHTML };
    })()`);
    check('the tablet moves print layers up and down with Up and Down controls',
      tabletLayers0.count === 10 &&
        tabletLayers0.ids.join(',') === 'logo,text,date,windows,subdials,gmt,markers,decorations,track,surface' &&
        tabletLayers.count === 10 && tabletLayers.ids.slice(0, 3).join(',') === 'text,logo,date' &&
        tabletLayers.layers === 'text,logo' && tabletLayers.firstLabel === 'Text' &&
        tabletLayers.buttons === 2 && tabletLayers.inputs === 0 &&
        tabletLayers.svg.indexOf('<g id="layer-logo"') < tabletLayers.svg.indexOf('<g id="layer-text"') &&
        /^Print layers.*Text · Logo.*— front to back/m.test(tabletLayers.spec) &&
        tabletLayers.preview.indexOf('data-layer="text"') !== -1,
      JSON.stringify({ count: tabletLayers.count, order: tabletLayers.ids.slice(0, 3),
        layers: tabletLayers.layers }));
    await evaluate(`(() => {
      const set = (key, value) => { const n = document.querySelector('#tcontrols [data-element-method="' + key + '"]');
        if (!n) throw new Error(key); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      set('markers', 'pad-print'); set('numerals', 'engraving'); set('logo', 'decal');
      set('text', 'engraving'); set('track', 'decal'); set('decorations', 'applied');
      return true;
    })()`);
    await sleep(220);
    const tabletMethods = await evaluate(`(() => {
      const T = window.__tablet, d = T.draft();
      const selects = [...document.querySelectorAll('#tcontrols [data-element-method]')];
      return { count: selects.length, values: selects.map((n) => n.value).join(','),
        numerals: d.elementMethods.numerals, decorations: d.elementMethods.decorations,
        spec: T.spec() };
    })()`);
    check('the tablet sets a production method for each dial element',
      tabletMethods.count === 6 &&
        tabletMethods.values === 'pad-print,engraving,decal,engraving,decal,applied' &&
        tabletMethods.numerals === 'engraving' && tabletMethods.decorations === 'applied' &&
        /^Production methods.*Markers: Pad-print · Numerals: Engraving · Logo: Decal · Text: Engraving · Minute track: Decal · Decorations: Applied/m.test(tabletMethods.spec),
      JSON.stringify({ count: tabletMethods.count, values: tabletMethods.values }));
    await evaluate(`(() => {
      const sel = document.querySelector('#tcontrols [data-field="indices"]');
      if (sel) { sel.value = 'applied'; sel.dispatchEvent(new Event('input', { bubbles: true })); }
      return true;
    })()`);
    await sleep(180);
    await evaluate(`(() => {
      const set = (field, value) => { const n = document.querySelector('#tcontrols [data-field="' + field + '"]');
        if (!n) throw new Error(field); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
      set('indexFinish', 'brushed'); set('artMetal', '#d8b46a'); set('artFinish', 'satin');
      const t = document.querySelector('#tcontrols [data-element-method="text"]');
      if (t) { t.value = 'applied'; t.dispatchEvent(new Event('input', { bubbles: true })); }
      return true;
    })()`);
    await sleep(220);
    const tabletRaised = await evaluate(`(() => {
      const T = window.__tablet, d = T.draft();
      return { indexFinish: d.indexFinish, artMetal: d.artMetal, artFinish: d.artFinish,
        svg: T.svg(), spec: T.spec(),
        refs: { idx: !!document.getElementById('tindexfinish'), art: !!document.getElementById('tartmetal'),
          fin: !!document.getElementById('tartfinish') } };
    })()`);
    check('the tablet sets raised index and artwork finish and colour',
      tabletRaised.indexFinish === 'brushed' && tabletRaised.artMetal === '#d8b46a' &&
        tabletRaised.artFinish === 'satin' &&
        tabletRaised.refs.idx && tabletRaised.refs.art && tabletRaised.refs.fin &&
        tabletRaised.svg.indexOf('data-raised-index="1"') !== -1 &&
        tabletRaised.svg.indexOf('data-raised-art="1"') !== -1 &&
        tabletRaised.svg.indexOf('data-raised-finish="brushed"') !== -1 &&
        tabletRaised.svg.indexOf('data-raised-finish="satin"') !== -1 &&
        /^Raised index finish.*Brushed finish · Steel \(#DFE6EE\)/m.test(tabletRaised.spec) &&
        /^Raised artwork.*Satin finish · Gold \(#D8B46A\) · applied to text and decorations/m.test(tabletRaised.spec),
      JSON.stringify({ values: [tabletRaised.indexFinish, tabletRaised.artMetal, tabletRaised.artFinish],
        refs: tabletRaised.refs }));
    const tabletLume = await evaluate(`(() => { const btn = document.getElementById('tlumeview');
      if (!btn) return { missing: true };
      btn.click(); const svg = document.querySelector('#tpreview svg');
      const markerGlow = svg.querySelector('[data-lume="marker-glow"]');
      const handGlow = svg.querySelector('[data-lume="hand-glow"]');
      const handshade = svg.querySelector('[data-lume="handshade"]');
      const room = svg.querySelector('[data-lume="room"]');
      const hands = handGlow ? handGlow.querySelector('[data-lume="hands"]') : null;
      return { pressed: btn.getAttribute('aria-pressed'), night: !!svg.querySelector('[data-lume="night"]'),
        roomDial: room ? !!room.querySelector('[data-watch="dial"]') : false,
        shadeHands: handshade ? !!handshade.querySelector('[data-watch="hands"]') : false,
        markerGlow: !!markerGlow,
        watchPressed: document.getElementById('twatchview').getAttribute('aria-pressed'),
        hands: hands ? hands.children.length : 0,
        meta: document.getElementById('tmeta').textContent }; })()`);
    check('the tablet shows a dark-room lume glow view beside the watch preview',
      !tabletLume.missing && tabletLume.pressed === 'true' && tabletLume.night &&
        tabletLume.roomDial && tabletLume.shadeHands && tabletLume.markerGlow &&
        tabletLume.watchPressed === 'false' && tabletLume.hands >= 2 &&
        /lume preview: BGW9 \(blue-white\)/.test(tabletLume.meta) &&
        tabletLume.meta.indexOf('sample hands') < 0,
      JSON.stringify(tabletLume));
    const tabletWatchSwitch = await evaluate(`(() => { document.getElementById('twatchview').click();
      const svg = document.querySelector('#tpreview svg');
      const out = { lumePressed: document.getElementById('tlumeview').getAttribute('aria-pressed'),
        watchPressed: document.getElementById('twatchview').getAttribute('aria-pressed'),
        night: !!svg.querySelector('[data-lume="night"]'), meta: document.getElementById('tmeta').textContent };
      document.getElementById('twatchview').click(); return out; })()`);
    check('turning on the tablet watch view leaves the lume preview',
      tabletWatchSwitch.lumePressed === 'false' && tabletWatchSwitch.watchPressed === 'true' &&
        !tabletWatchSwitch.night && /sample hands at 10:10:30/.test(tabletWatchSwitch.meta) &&
        tabletWatchSwitch.meta.indexOf('lume preview') < 0,
      JSON.stringify(tabletWatchSwitch));
    await evaluate(`(() => { document.getElementById('tholeuse').click(); return true; })()`);
    await sleep(180);
    await evaluate(`(() => { document.querySelector('[data-dial-preset="blank"]').click(); return true; })()`);
    await sleep(200);
    const tabletQuick = await evaluate(`(() => { const d = window.__tablet.draft();
      return { hole: d.centreHole, indices: d.indices, numerals: d.numerals, track: d.track }; })()`);
    check('the tablet centre hole and quick marker buttons work',
      tabletQuick.hole === null && tabletQuick.indices === 'none' &&
        tabletQuick.numerals === 'none' && tabletQuick.track === false,
      JSON.stringify(tabletQuick));
    await evaluate(`(() => { document.querySelector('[data-dial-preset="minutes"]').click(); return true; })()`);
    await sleep(200);
    await evaluate(`(() => {
      document.getElementById('tpresetname').value = 'Tablet night';
      document.getElementById('tpresetsave').click(); return true;
    })()`);
    await sleep(220);
    const tabletPresetSaved = await evaluate(`(() => {
      const raw = JSON.parse(localStorage.getItem('watch-studio-tablet-dial-v2') || '{}');
      const list = window.__tablet.presets();
      return { presets: list.length, saved: Array.isArray(raw.presets) ? raw.presets.length : -1,
        name: list[0] && list[0].name, pick: document.getElementById('tpresetpick').value,
        look: list[0] && list[0].look,
        storedLayers: raw.designs && raw.designs[0] && raw.designs[0].draft
          ? raw.designs[0].draft.printLayers.length : -1,
        storedMethods: raw.designs && raw.designs[0] && raw.designs[0].draft
          ? raw.designs[0].draft.elementMethods : null };
    })()`);
    await evaluate(`(() => {
      const set = (sel, value) => { const n = document.querySelector(sel); n.value = value;
        n.dispatchEvent(new Event('input', { bubbles: true })); };
      set('#dcolinput', '#efe7d8');
      const curve = document.querySelector('[data-field="curvedText"]');
      curve.checked = false; curve.dispatchEvent(new Event('input', { bubbles: true }));
      const extra = document.getElementById('textrawindow');
      extra.value = 'none'; extra.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(200);
    await evaluate(`(() => {
      const pick = document.getElementById('tpresetpick');
      pick.value = window.__tablet.presets()[0].id;
      document.getElementById('tpresetapply').click(); return true;
    })()`);
    await sleep(220);
    const tabletPresetApplied = await evaluate(`(() => {
      const d = window.__tablet.draft();
      return { color: d.color, curved: d.curvedText, extra: d.extraWindow,
        trackStyle: d.trackStyle, trackSize: d.trackSize, markerSize: d.markerSize,
        indexHeight: d.indexHeight, layers: d.printLayers.length,
        firstLayer: d.printLayers[0], methods: d.elementMethods, spec: window.__tablet.spec() };
    })()`);
    await evaluate(`(() => { document.getElementById('tpresetremove').click(); return true; })()`);
    await sleep(200);
    const tabletPresetRemoved = await evaluate(`(() => {
      const raw = JSON.parse(localStorage.getItem('watch-studio-tablet-dial-v2') || '{}');
      return { presets: window.__tablet.presets().length,
        saved: Array.isArray(raw.presets) ? raw.presets.length : -1 };
    })()`);
    check('the tablet saves, applies and removes full-look presets on this device',
      tabletPresetSaved.presets === 1 && tabletPresetSaved.saved === 1 &&
        tabletPresetSaved.name === 'Tablet night' && !!tabletPresetSaved.pick &&
        tabletPresetSaved.look && tabletPresetSaved.look.name === undefined &&
        tabletPresetSaved.look.logo === undefined &&         tabletPresetSaved.look.curvedText === true &&
        tabletPresetSaved.look.extraWindow === 'moonphase' &&
        tabletPresetSaved.look.printLayers && tabletPresetSaved.look.printLayers.length === 10 &&
        tabletPresetSaved.look.printLayers[0] === 'text' &&
        tabletPresetSaved.storedLayers === 10 &&
        tabletPresetSaved.storedMethods && tabletPresetSaved.storedMethods.numerals === 'engraving' &&
        tabletPresetSaved.storedMethods.decorations === 'applied' &&
        tabletPresetApplied.color === '#7a1f1c' && tabletPresetApplied.curved === true &&
        tabletPresetApplied.layers === 10 && tabletPresetApplied.firstLayer === 'text' &&
        tabletPresetApplied.methods && tabletPresetApplied.methods.numerals === 'engraving' &&
        tabletPresetApplied.methods.logo === 'decal' &&
        tabletPresetApplied.extra === 'moonphase' && tabletPresetApplied.trackStyle === 'subminute' &&
        tabletPresetApplied.trackSize === 150 && tabletPresetApplied.markerSize === 125 &&
        tabletPresetApplied.indexHeight === 0.75 &&
        /^Text layout.*Curved along the dial/m.test(tabletPresetApplied.spec) &&
        /^Extra window.*Moon phase at 6 o'clock/m.test(tabletPresetApplied.spec) &&
        tabletPresetRemoved.presets === 0 && tabletPresetRemoved.saved === 0,
      JSON.stringify({ saved: tabletPresetSaved, applied: tabletPresetApplied, removed: tabletPresetRemoved }));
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
