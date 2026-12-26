'use strict';

/* The tablet dial designer in a real Chromium renderer.
 *
 *   node test/tablet-ui-check.js
 *   TABLET_WS_PORT=9401 node test/tablet-ui-check.js   a different DevTools port
 *
 * The desktop window suite already drives the tablet page's movement switch through the
 * shared scripts. This suite owns the tablet screen itself: it opens tablet-dial/index.html
 * in the Electron window on a throwaway profile and uses real mouse clicks and key events
 * over the DevTools protocol for the movement select, colour swatches, finish and indices
 * selects, name typing, undo and redo, the watch and lume toggles, full-look presets, the
 * shelf across a reload and the three export buttons (with the browser download stubbed so
 * no file is written). Every check prints a PASS or FAIL line, and a failure exits nonzero.
 *
 * Needs Node 22 or newer for the built-in WebSocket.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { launch, attach, stop, sleep } = require('./cdp');

const PORT = Number(process.env.TABLET_WS_PORT || 9341);

let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed += 1;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : '  -> ' + detail));
}

async function openTablet(cdp) {
  const url = 'file:///' + path.resolve(__dirname, '..', '..', 'tablet-dial', 'index.html').replace(/\\/g, '/');
  await cdp.send('Page.navigate', { url });
  const ready = `!!(window.__tablet && document.getElementById('tmovement') &&
    document.querySelector('[data-field="color"]') && document.querySelector('#tpreview svg'))`;
  for (let attempt = 0; attempt < 100; attempt++) {
    await sleep(200);
    try {
      if (await cdp.evaluate(ready)) return true;
    } catch (error) { /* the page is still loading */ }
  }
  return false;
}

async function main() {
  if (typeof WebSocket !== 'function') {
    console.error('These checks need Node 22 or newer (built-in WebSocket).');
    process.exit(1);
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-studio-tablet-ui-'));
  let child = null;
  let cdp = null;
  try {
    child = launch(profile, PORT);
    cdp = await attach(PORT);
    const evaluate = (expression) => cdp.evaluate(expression);

    const ready = await openTablet(cdp);
    check('the tablet page opens in the window with its preview and movement list', ready);
    if (!ready) return;

    const rect = (selector) => evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return null; const box = node.getBoundingClientRect();
      return { x: box.x, y: box.y, w: box.width, h: box.height }; })()`);

    const click = async (selector) => {
      await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
        if (!node) return false; node.scrollIntoView({ block: 'center', inline: 'center' }); return true; })()`);
      await sleep(70);
      const box = await rect(selector);
      if (!box) throw new Error('no element: ' + selector);
      const x = box.x + box.w / 2;
      const y = box.y + box.h / 2;
      await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
      await sleep(160);
    };

    const press = async (key, code, vk, extra) => {
      const base = Object.assign({ key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }, extra || {});
      await cdp.send('Input.dispatchKeyEvent', Object.assign({}, base, { type: base.text ? 'keyDown' : 'rawKeyDown' }));
      await cdp.send('Input.dispatchKeyEvent', Object.assign({}, base, { type: 'keyUp', text: undefined, unmodifiedText: undefined }));
      await sleep(70);
    };

    const typeInto = async (selector, text) => {
      await click(selector);
      await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)});
        if (node && node.select) node.select(); else if (node) { node.focus(); } return true; })()`);
      await press('a', 'KeyA', 65, { modifiers: 2 });
      await cdp.send('Input.insertText', { text });
      await sleep(120);
    };

    /* Pick a select option with keyboard events on the focused select: the page hears its
     * own change event (or input for range controls) exactly as a tablet does. */
    const choose = async (selector, value) => {
      const from = await evaluate(`(() => { const s = document.querySelector(${JSON.stringify(selector)});
        if (!s) return null; const want = [...s.options].findIndex((o) => o.value === ${JSON.stringify(value)});
        if (want < 0) return null; s.focus(); return { want, cur: s.selectedIndex }; })()`);
      if (!from) throw new Error('no option ' + value + ' in ' + selector);
      let diff = from.want - from.cur;
      const key = diff > 0 ? 'ArrowDown' : 'ArrowUp';
      const vk = diff > 0 ? 40 : 38;
      while (diff !== 0) {
        await press(key, key, vk);
        diff = diff > 0 ? diff - 1 : diff + 1;
      }
      await sleep(180);
      return evaluate(`(() => { const s = document.querySelector(${JSON.stringify(selector)});
        return s ? s.value : null; })()`);
    };

    const draft = () => evaluate(`(() => { const d = window.__tablet.draft();
      return { movement: d ? window.__tablet.part().family : null, color: d.color, finish: d.finish,
        indices: d.indices, name: d.name, date: d.date, subdials: d.subdials || null }; })()`);
    const state = () => evaluate(`(() => { const T = window.__tablet; const d = T.draft(); const p = T.part();
      return { movementId: (document.getElementById('tmovement') || {}).value || null,
        family: p.family, color: d ? d.color : null, finish: d ? d.finish : null,
        indices: d ? d.indices : null, name: d ? d.name : null, date: p.date, subdials: p.subdials || null,
        activeId: T.activeId(), shelf: T.shelf().map((e) => ({ id: e.id, name: e.draft.name })),
        presets: T.presets().map((p) => p.name), undo: document.getElementById('tundo').disabled,
        redo: document.getElementById('tredo').disabled,
        colorText: (document.getElementById('dcolval') || {}).textContent || '',
        meta: document.getElementById('tmeta').textContent,
        context: document.getElementById('tcontext').textContent,
        toast: document.getElementById('ttoast').textContent,
        watched: document.getElementById('twatchview').getAttribute('aria-pressed'),
        lume: document.getElementById('tlumeview').getAttribute('aria-pressed'),
        preview: document.getElementById('tpreview').innerHTML }; })()`);

    /* ---------------- initial state ---------------- */

    const initial = await state();
    const movementList = await evaluate(`(() => ({
      options: [...document.querySelectorAll('#tmovement option')].map((o) => o.value),
      expected: dialMovements().map((m) => m.id),
      svg: !!document.querySelector('#tpreview svg.designsvg'),
      shelf: document.querySelectorAll('#tshelf .tshelfitem').length,
      chips: document.querySelectorAll('#tfeatures .tchip').length }))()`);
    check('the tablet page opens with its movement list and a live preview',
      movementList.svg && movementList.shelf === 1 && movementList.chips >= 2 &&
        JSON.stringify(movementList.options) === JSON.stringify(movementList.expected) &&
        movementList.options.includes('nh35') && movementList.options.includes('m6s10') &&
        !movementList.options.includes('5s21'),
      movementList.options.length + ' movements: ' + movementList.options.slice(0, 6).join(','));
    check('the tablet starts with no history and the NH35 cut',
      initial.undo === true && initial.redo === true && initial.movementId === 'nh35' &&
        initial.date === 'date3' && initial.indices === 'applied',
      JSON.stringify({ movement: initial.movementId, date: initial.date, undo: initial.undo }));

    /* ---------------- colour, finish and indices through real clicks and keys ---------------- */

    const start = await state();
    await click('.dswatch[data-color="#7a1f1c"]');
    const afterColor = await state();
    const finishPicked = await choose('#tfinish', 'fume');
    const indicesPicked = await choose('#tindices', 'roman');
    const styled = await state();
    const styledSpec = await evaluate(`window.__tablet.spec()`);
    check('a colour swatch click repaints the dial and updates the colour readout',
      afterColor.color === '#7a1f1c' && afterColor.colorText === '#7A1F1C' &&
        afterColor.preview.indexOf('#7a1f1c') !== -1 && afterColor.preview !== start.preview,
      afterColor.color + ' ' + afterColor.colorText);
    check('the finish and indices selects change the draft, the preview and the spec',
      finishPicked === 'fume' && indicesPicked === 'roman' &&
        styled.finish === 'fume' && styled.indices === 'roman' &&
        styled.preview !== afterColor.preview &&
        /^Finish \.+ Fumé$/m.test(styledSpec) && /^Indices \.+ Roman numerals$/m.test(styledSpec) &&
        styled.color === '#7a1f1c',
      finishPicked + ' / ' + indicesPicked + ' / ' + styled.color);

    /* ---------------- undo and redo by mouse ---------------- */

    await click('.dswatch[data-color="#efe7d8"]');
    const secondColor = await state();
    await click('#tundo');
    const undone = await state();
    await click('#tredo');
    const redone = await state();
    await click('#tundo');
    const backAgain = await state();
    check('Undo steps the last change back and Redo brings it forward again',
      secondColor.color === '#efe7d8' &&
        undone.color === '#7a1f1c' && undone.finish === 'fume' && undone.indices === 'roman' &&
        undone.undo === false && undone.redo === false &&
        redone.color === '#efe7d8' && redone.undo === false && redone.redo === true &&
        backAgain.color === '#7a1f1c' && backAgain.finish === 'fume' && backAgain.indices === 'roman',
      JSON.stringify({ second: secondColor.color, undone: undone.color, redone: redone.color,
        back: backAgain.color }));

    /* ---------------- movement select with keyboard ---------------- */

    const picked = await choose('#tmovement', 'nh36');
    await sleep(160);
    const moved = await state();
    const movedSpec = await evaluate(`window.__tablet.spec()`);
    check('changing the movement with the select re-cuts the date window and keeps the look',
      picked === 'nh36' && moved.movementId === 'nh36' && moved.family === 'nh35' &&
        moved.date === 'daydate3' &&
        moved.color === '#7a1f1c' && moved.finish === 'fume' && moved.indices === 'roman' &&
        /Seiko NH36A/.test(moved.context) && /^FIT — Seiko NH36A$/m.test(movedSpec) &&
        /^Date aperture \.+ 3 o'clock — NH36 day-date cutout$/m.test(movedSpec) &&
        /Re-cut for Seiko NH36A/.test(moved.toast),
      picked + ' / ' + moved.date + ' / ' + moved.context);

    /* ---------------- custom dial size and shape ---------------- */

    const cutControls = await evaluate(`(() => {
      const dia = document.getElementById('tcutdia');
      const shape = document.getElementById('tcutshape');
      return {
        dia: dia && { min: dia.min, max: dia.max, step: dia.step, value: dia.value, placeholder: dia.placeholder },
        shape: shape && { value: shape.value, options: [...shape.options].map((o) => o.value) },
        autoDisabled: document.getElementById('tcutauto').disabled,
        note: document.getElementById('tcutnote').textContent,
        meta: document.getElementById('tmeta').textContent
      };
    })()`);
    check('the tablet has custom dial size and shape controls with automatic defaults',
      !!cutControls.dia && cutControls.dia.min === '18' && cutControls.dia.max === '45' &&
        cutControls.dia.step === '0.1' && cutControls.dia.value === '' &&
        cutControls.dia.placeholder === 'automatic' && cutControls.shape &&
        cutControls.shape.value === 'auto' && cutControls.shape.options.join(',') === 'auto,round,square' &&
        cutControls.autoDisabled === true && /^Automatic cut:/.test(cutControls.note) &&
        /Dial Ø28\.50 mm/.test(cutControls.meta),
      JSON.stringify(cutControls));
    await evaluate(`(() => { const d = document.getElementById('tcutdia');
      d.value = '33'; d.dispatchEvent(new Event('input', { bubbles: true }));
      d.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(220);
    const tabletBigger = await evaluate(`(() => ({
      draftDia: window.__tablet.draft().customDia,
      part: { dia: window.__tablet.part().dia, shape: window.__tablet.part().shape,
        cutCustom: window.__tablet.part().cutCustom },
      value: document.getElementById('tcutdia').value,
      autoDisabled: document.getElementById('tcutauto').disabled,
      note: document.getElementById('tcutnote').textContent,
      meta: document.getElementById('tmeta').textContent,
      context: document.getElementById('tcontext').textContent,
      spec: window.__tablet.spec(),
      svg: window.__tablet.svg(),
      preview: document.getElementById('tpreview').innerHTML
    }))()`);
    check('a custom tablet dial diameter resizes the cut and warns against the case opening',
      tabletBigger.draftDia === 33 && tabletBigger.part.dia === 33 && tabletBigger.part.shape === 'round' &&
        tabletBigger.part.cutCustom === true && tabletBigger.value === '33.0' &&
        tabletBigger.autoDisabled === false &&
        /Custom cut: Ø33\.00 mm — automatic is Ø28\.50 mm .*Seiko NH36A/.test(tabletBigger.note) &&
        /Larger than the 30\.00 mm case opening — it will not fit\./.test(tabletBigger.note) &&
        /Dial Ø33\.00 mm \(custom cut\)/.test(tabletBigger.meta) &&
        /will not pass the 30\.0 mm case opening/.test(tabletBigger.context) &&
        /^Dial size \.+ Ø33\.00 mm$/m.test(tabletBigger.spec) &&
        /^Dial cut \.+ Custom — automatic cut is Ø28\.50 mm$/m.test(tabletBigger.spec) &&
        /Ø33\.00 mm \(custom cut\)/.test(tabletBigger.svg) &&
        tabletBigger.preview.indexOf('r="16.5"') !== -1,
      JSON.stringify({ part: tabletBigger.part, value: tabletBigger.value, context: tabletBigger.context }));
    await choose('#tcutshape', 'square');
    await sleep(220);
    const tabletSquare = await evaluate(`(() => ({
      part: { dia: window.__tablet.part().dia, shape: window.__tablet.part().shape,
        cutCustom: window.__tablet.part().cutCustom },
      shape: document.getElementById('tcutshape').value,
      note: document.getElementById('tcutnote').textContent,
      meta: document.getElementById('tmeta').textContent,
      context: document.getElementById('tcontext').textContent,
      spec: window.__tablet.spec(),
      svg: window.__tablet.svg(),
      rects: document.querySelector('#tpreview svg').querySelectorAll('rect').length
    }))()`);
    check('a custom tablet dial shape cuts a square and reaches the spec and SVG',
      tabletSquare.part.dia === 33 && tabletSquare.part.shape === 'square' &&
        tabletSquare.part.cutCustom === true && tabletSquare.shape === 'square' &&
        /Custom cut: 33\.00 mm square — automatic is Ø28\.50 mm/.test(tabletSquare.note) &&
        /Dial 33\.00 mm square \(custom cut\)/.test(tabletSquare.meta) &&
        /Square dial 33\.0 mm will not pass the 30\.0 mm case opening/.test(tabletSquare.context) &&
        /^Dial size \.+ 33\.00 mm square$/m.test(tabletSquare.spec) &&
        /^Dial cut \.+ Custom — automatic cut is Ø28\.50 mm$/m.test(tabletSquare.spec) &&
        /33\.00 mm square \(custom cut\)/.test(tabletSquare.svg) && tabletSquare.rects >= 1,
      JSON.stringify({ part: tabletSquare.part, context: tabletSquare.context, rects: tabletSquare.rects }));
    await evaluate(`(() => { const d = document.getElementById('tcutdia');
      d.value = '99'; d.dispatchEvent(new Event('input', { bubbles: true }));
      d.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(200);
    const tabletClamped = await evaluate(`(() => ({ value: document.getElementById('tcutdia').value,
      want: window.__tablet.draft().customDia }))()`);
    await click('#tcutauto');
    await sleep(220);
    const tabletAuto = await evaluate(`(() => ({
      diaValue: document.getElementById('tcutdia').value,
      shape: document.getElementById('tcutshape').value,
      autoDisabled: document.getElementById('tcutauto').disabled,
      part: { dia: window.__tablet.part().dia, shape: window.__tablet.part().shape,
        cutCustom: window.__tablet.part().cutCustom || false },
      note: document.getElementById('tcutnote').textContent,
      meta: document.getElementById('tmeta').textContent,
      context: document.getElementById('tcontext').textContent,
      spec: window.__tablet.spec()
    }))()`);
    check('tablet custom dial size clamps at 45 mm and Use automatic cut restores the cut',
      tabletClamped.value === '45.0' && tabletClamped.want === 45 &&
        tabletAuto.diaValue === '' && tabletAuto.shape === 'auto' && tabletAuto.autoDisabled === true &&
        tabletAuto.part.dia === 28.5 && tabletAuto.part.shape === 'round' &&
        tabletAuto.part.cutCustom === false && /^Automatic cut:/.test(tabletAuto.note) &&
        !/\(custom cut\)/.test(tabletAuto.meta) &&
        !/will not pass/.test(tabletAuto.context) &&
        !/^Dial cut /m.test(tabletAuto.spec) && /^Dial size \.+ Ø28\.50 mm$/m.test(tabletAuto.spec),
      JSON.stringify({ clamped: tabletClamped, auto: { shape: tabletAuto.shape, part: tabletAuto.part,
        note: tabletAuto.note.slice(0, 80) } }));

    /* ---------------- on-watch and lume toggles by mouse ---------------- */

    await click('#twatchview');
    const watched = await state();
    const watchLabel = await evaluate(`document.querySelector('#tpreview svg').getAttribute('aria-label')`);
    await click('#tlumeview');
    const lume = await state();
    const lumeLabel = await evaluate(`document.querySelector('#tpreview svg').getAttribute('aria-label')`);
    await click('#tlumeview');
    const flat = await state();
    check('On the watch shows sample hands and Lume glow shows the dark-room preview',
      watched.watched === 'true' && watched.lume === 'false' &&
        /on a watch with sample hands/.test(watchLabel) && /sample hands at 10:10:30/.test(watched.meta) &&
        lume.lume === 'true' && lume.watched === 'false' &&
        /dark room with glowing lume/.test(lumeLabel) && /lume preview/.test(lume.meta) &&
        flat.lume === 'false' && flat.watched === 'false' &&
        !/aria-label="Dial preview on a watch/.test(flat.preview) &&
        !/dark room with glowing lume/.test(flat.preview),
      watchLabel + ' / ' + lumeLabel);

    /* ---------------- design name typed into the field ---------------- */

    await typeInto('#tname', 'Tablet UI Check');
    await sleep(320);
    const named = await state();
    const namedSpec = await evaluate(`window.__tablet.spec()`);
    const activeShelfName = await evaluate(`(() => { const n = document.querySelector('#tshelf .tshelfitem.on .tshelfname');
      return n ? n.textContent : ''; })()`);
    check('typing a design name updates the draft, the shelf card and the spec',
      named.name === 'Tablet UI Check' && activeShelfName === 'Tablet UI Check' &&
        /^Name \.+ Tablet UI Check$/m.test(namedSpec),
      named.name + ' / ' + activeShelfName);

    /* ---------------- full-look presets by mouse and typing ---------------- */

    await typeInto('#tpresetname', 'Red Roman');
    await click('#tpresetsave');
    const savedPreset = await state();
    const presetOptions = await evaluate(`[...document.querySelectorAll('#tpresetpick option')].map((o) => o.textContent)`);
    await click('.dswatch[data-color="#efe7d8"]');
    const recoloured = await state();
    await click('#tpresetapply');
    const applied = await state();
    const appliedSpec = await evaluate(`window.__tablet.spec()`);
    await click('#tpresetremove');
    const removedPreset = await state();
    check('a full-look preset saves the look, applies it back and removes it',
      savedPreset.presets.includes('Red Roman') && presetOptions.includes('Red Roman') &&
        /Look saved as Red Roman/.test(savedPreset.toast) &&
        recoloured.color === '#efe7d8' && applied.color === '#7a1f1c' &&
        applied.finish === 'fume' && applied.indices === 'roman' &&
        /^Base colour \.+ #7A1F1C$/m.test(appliedSpec) &&
        removedPreset.presets.length === 0 && /Preset removed/.test(removedPreset.toast),
      JSON.stringify({ presets: savedPreset.presets, recoloured: recoloured.color, applied: applied.color }));

    /* ---------------- shelf: new design, reload, remove ---------------- */

    await click('#tnew');
    const added = await state();
    await typeInto('#tname', 'Second Dial');
    await sleep(350);
    await cdp.send('Page.reload');
    let reloaded = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      await sleep(200);
      try {
        reloaded = await evaluate(`!!(window.__tablet && document.getElementById('tmovement') &&
          document.querySelector('#tpreview svg'))`);
      } catch (error) { reloaded = false; }
      if (reloaded) break;
    }
    const afterReload = await state();
    const stored = await evaluate(`(() => { try { return localStorage.getItem('watch-studio-tablet-dial-v2'); }
      catch (err) { return null; } })()`);
    check('New dial adds a shelf entry and the shelf survives a reload from localStorage',
      reloaded && added.shelf.length === 2 && afterReload.shelf.length === 2 &&
        afterReload.shelf.some((e) => e.name === 'Second Dial') &&
        afterReload.shelf.some((e) => e.name === 'Tablet UI Check') &&
        !!stored && JSON.parse(stored).v === 2 && JSON.parse(stored).designs.length === 2,
      afterReload.shelf.map((e) => e.name).join(' / '));

    const beforeRemoveCount = await evaluate(`document.querySelectorAll('#tshelf .tshelfitem').length`);
    await click('#tshelfremove');
    const armed = await evaluate(`(() => ({ text: document.getElementById('tshelfremove').textContent,
      count: document.querySelectorAll('#tshelf .tshelfitem').length }))()`);
    await click('#tshelfremove');
    const removedShelf = await state();
    check('Remove arms on the first click and removes the active design on the second',
      beforeRemoveCount === 2 && armed.text === 'Sure?' && armed.count === 2 &&
        removedShelf.shelf.length === 1 && removedShelf.shelf[0].name === 'Tablet UI Check',
      JSON.stringify(armed) + ' / left: ' + removedShelf.shelf.map((e) => e.name).join(','));

    /* ---------------- exports: stub the browser download and read what it was handed ---------------- */

    await evaluate(`(() => {
      window.__downloads = [];
      if (!window.__realCreateUrl) {
        window.__realCreateUrl = URL.createObjectURL.bind(URL);
        URL.createObjectURL = function (blob) { window.__lastBlob = blob; return window.__realCreateUrl(blob); };
      }
      if (!window.__stubClick) {
        window.__stubClick = true;
        HTMLAnchorElement.prototype.click = function () {
          window.__downloads.push({ name: this.download, type: window.__lastBlob ? window.__lastBlob.type : '' });
        };
      }
      return true;
    })()`);
    const readDownload = async (selector) => {
      await click(selector);
      await sleep(180);
      return evaluate(`(async () => {
        const d = (window.__downloads || [])[window.__downloads.length - 1] || null;
        const text = window.__lastBlob && window.__lastBlob.text ? await window.__lastBlob.text() : '';
        return { name: d ? d.name : '', type: d ? d.type : '', text,
          toast: document.getElementById('ttoast').textContent };
      })()`);
    };

    /* ---------------- custom marker artwork and a lower logo ---------------- */

    const uploadExtra = async (selector, field, name, svg) => {
      await evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)});
        if (!input) return false;
        const dt = new DataTransfer();
        dt.items.add(new File([${JSON.stringify(svg)}], ${JSON.stringify(name)}, { type: 'image/svg+xml' }));
        input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      for (let attempt = 0; attempt < 40; attempt++) {
        await sleep(100);
        if (await evaluate(`!!(window.__tablet.draft().${field} && window.__tablet.draft().${field}.name === ${JSON.stringify(name)})`)) return true;
      }
      return false;
    };
    const tabMarkerSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="20"><rect width="10" height="20" fill="#c33"/></svg>';
    const tabLowerSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="10"><rect width="30" height="10" fill="#36c"/></svg>';
    const tabMarkerUp = await uploadExtra('#dmarkerartinput', 'markerArt', 't-marker.svg', tabMarkerSvg);
    const tabMarkerSvgNow = await evaluate(`window.__tablet.svg()`);
    const tabMarkerSpec = await evaluate(`window.__tablet.spec()`);
    check('the tablet uploads marker artwork and draws it in the preview, SVG and spec',
      tabMarkerUp && /data-marker-art="1"/.test(tabMarkerSvgNow) &&
        /^Marker artwork \.+ t-marker\.svg$/m.test(tabMarkerSpec) &&
        /^Marker art layout \.+ Replaces hour markers · turns with each hour/m.test(tabMarkerSpec),
      (tabMarkerSvgNow.match(/data-marker-art="1"/g) || []).length + ' images');
    await evaluate(`(() => { const box = document.getElementById('dmarkerartturn');
      box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(160);
    const tabMarkerUprightSpec = await evaluate(`window.__tablet.spec()`);
    check('the tablet marker artwork toggle keeps it upright', /kept upright/.test(tabMarkerUprightSpec));
    const tabLowerUp = await uploadExtra('#dlogo2input', 'logo2', 't-lower.svg', tabLowerSvg);
    const tabBothSvg = await evaluate(`window.__tablet.svg()`);
    const tabBothSpec = await evaluate(`window.__tablet.spec()`);
    check('the tablet uploads a lower logo and embeds both logos in SVG and spec',
      tabLowerUp && (tabBothSvg.match(/data-logo="lower"/g) || []).length === 1 &&
        /^Lower logo \.+ t-lower\.svg$/m.test(tabBothSpec) &&
        /lower logo is embedded as an image/.test(tabBothSpec),
      (tabBothSvg.match(/data-logo="lower"/g) || []).length + ' lower logo');
    const tabWideLower = await evaluate(`(() => { const s = document.getElementById('dlogo2size');
      s.value = '5'; s.dispatchEvent(new Event('input', { bubbles: true })); return window.__tablet.spec(); })()`);
    check('the tablet lower logo width slider reaches the spec',
      /^Lower width \.+ 5\.0 mm \(proportional\)$/m.test(tabWideLower));
    await click('#dlogo2remove');
    await click('#dmarkerartremove');
    check('the tablet remove buttons clear the lower logo and marker artwork',
      (await evaluate(`!window.__tablet.draft().logo2 && !window.__tablet.draft().markerArt`)) === true);

    const svgFile = await readDownload('#tsvg');
    const specFile = await readDownload('#tspec');
    const libFile = await readDownload('#twatchlib');
    const libDoc = (() => { try { return JSON.parse(libFile.text); } catch (error) { return {}; } })();
    check('Save SVG hands the browser a non-empty true-scale SVG named after the design',
      /^dial-tablet-ui-check\.svg$/.test(svgFile.name) && /svg/.test(svgFile.type) &&
        svgFile.text.length > 1000 && /<svg[\s>]/.test(svgFile.text) &&
        /1 unit = 1 mm|viewBox=/.test(svgFile.text) &&
        /Saved dial-tablet-ui-check\.svg/.test(svgFile.toast),
      JSON.stringify({ name: svgFile.name, type: svgFile.type, chars: svgFile.text.length,
        toast: svgFile.toast }));
    check('Save spec hands the browser a manufacturing spec for the design',
      /^dial-spec-tablet-ui-check\.txt$/.test(specFile.name) && /text\/plain/.test(specFile.type) &&
        /MANUFACTURING SPEC/.test(specFile.text) && /Tablet UI Check/.test(specFile.text) &&
        /^FIT — Seiko NH36A$/m.test(specFile.text) &&
        /^Date aperture \.+ 3 o'clock — NH36 day-date cutout$/m.test(specFile.text) &&
        /CONFIRM BEFORE PRODUCTION/.test(specFile.text),
      JSON.stringify({ name: specFile.name, type: specFile.type, chars: specFile.text.length,
        fit: (specFile.text.match(/^FIT .*$/m) || [''])[0],
        date: (specFile.text.match(/^Date aperture .*$/m) || [''])[0] }));
    check('Save dial hands the browser a one-dial library document the desktop reads',
      /^dial-tablet-ui-check\.watchlib$/.test(libFile.name) &&
        libDoc.format === 'watch-studio-library' && libDoc.version === 1 &&
        Array.isArray(libDoc.library) && libDoc.library.length === 1 &&
        libDoc.library[0].design && libDoc.library[0].design.name === 'Tablet UI Check',
      libFile.name + ' · ' + JSON.stringify({ format: libDoc.format, version: libDoc.version,
        dials: libDoc.library ? libDoc.library.length : 0 }));
  } finally {
    if (cdp) cdp.close();
    stop(child);
    await sleep(400);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* Windows may hold a file */ }
  }
}

main().then(() => {
  console.log('\n' + (failed ? failed + ' tablet UI check(s) failed' : 'all tablet UI checks passed'));
  process.exitCode = failed ? 1 : 0;
}).catch((error) => {
  console.error('tablet UI check run failed: ' + (error && error.message ? error.message : error));
  process.exitCode = 1;
});
