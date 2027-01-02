/* Watch Studio — UI + true-scale SVG rendering.
 * The SVG viewBox is in millimetres (56 x 74), so every part is drawn at its
 * real size: proportions come out right by construction, not by eye.
 */
(function () {
  'use strict';

  var CX = 28, CY = 37;
  var GMT_OFFSET = 2; // the preview GMT hand reads local time + 2 h

  var state = {
    style: 'diver',
    movement: 'nh35',
    adapter: null,
    case: 'c40diver',
    dial: 'd_black_sun',
    chapter: null,
    hands: 'h_baton',
    bezel: 'b_dive_black',
    crystal: 'x_sapph_dome',
    crown: 'w_sii_dt',
    strap: 's_bracelet',
    time: { h: 10, m: 10, s: 38 },
    tools: false,
    library: [],         // saved dial designs: [{ id, design }] — the only place one lives
    dialPresets: [],     // saved full-look presets: [{ id, name, look }], max 8
    designs: [],         // the build library: [{ id, name, savedAt, build }] — parts, never artwork
    project: null,       // the library build the bench is: { id, name }, or null when unnamed
    customParts: [],     // parts the user added from a supplier link, one object per part
    priceChecks: {},     // prices rechecked against the supplier, by part id: { price, supplier, checked }
    proof: {}            // the proof checklist ticks, by item id: { swatch: 'YYYY-MM-DD' }
  };

  var activeTab = 'movement';
  var LIB_MAX = 8;       // every design can carry an uploaded logo, so the file stays small
  var toastTimer = null;

  var el = {
    builds: document.getElementById('builds'),
    buildblurb: document.getElementById('buildblurb'),
    tabs: document.getElementById('tabs'),
    trayhint: document.getElementById('trayhint'),
    cards: document.getElementById('cards'),
    canvas: document.getElementById('canvas'),
    dimline: document.getElementById('dimline'),
    layers: document.getElementById('layers'),
    fitnotes: document.getElementById('fitnotes'),
    fitsay: document.getElementById('fitsay'),
    proof: document.getElementById('proof'),
    proofcount: document.getElementById('proofcount'),
    bombody: document.getElementById('bombody'),
    bomcount: document.getElementById('bomcount'),
    suppliers: document.getElementById('suppliers'),
    total: document.getElementById('total'),
    clock: document.getElementById('clock'),
    tools: document.getElementById('tools'),
    pricedate: document.getElementById('pricedate'),
    toast: document.getElementById('toast'),
    designer: document.getElementById('designer'),
    dcard: document.getElementById('dcard'),
    dpreview: document.getElementById('dpreview'),
    dcontrols: document.getElementById('dcontrols'),
    dmeta: document.getElementById('dmeta'),
    dcontext: document.getElementById('dcontext'),
    projectline: document.getElementById('projectline'),
    designname: document.getElementById('designname'),
    designsavebtn: document.getElementById('designsavebtn'),
    designcopybtn: document.getElementById('designcopybtn'),
    designrenamebtn: document.getElementById('designrenamebtn'),
    newwatchbtn: document.getElementById('newwatchbtn'),
    newwatch: document.getElementById('newwatch'),
    nwcard: document.getElementById('nwcard'),
    nwtemplatelist: document.getElementById('nwtemplatelist'),
    nwsavedlist: document.getElementById('nwsavedlist'),
    designopenbtn: document.getElementById('designopenbtn'),
    designsavefilebtn: document.getElementById('designsavefilebtn'),
    designmakerbtn: document.getElementById('designmakerbtn'),
    libraryexportbtn: document.getElementById('libraryexportbtn'),
    picturebtn: document.getElementById('picturebtn'),
    libraryimportbtn: document.getElementById('libraryimportbtn'),
    designlist: document.getElementById('designlist'),
    designcomparebtn: document.getElementById('designcomparebtn'),
    compare: document.getElementById('compare'),
    cmcard: document.getElementById('cmcard'),
    cmbody: document.getElementById('cmbody'),
    cmpa: document.getElementById('cmpa'),
    cmpb: document.getElementById('cmpb'),
    partadd: document.getElementById('partadd'),
    pcard: document.getElementById('pcard'),
    pcontrols: document.getElementById('pcontrols'),
    pnote: document.getElementById('pnote'),
    pricecheck: document.getElementById('pricecheck'),
    xcard: document.getElementById('xcard'),
    xcontrols: document.getElementById('xcontrols'),
    xnote: document.getElementById('xnote'),
    dialreplace: document.getElementById('dialreplace'),
    rccard: document.getElementById('rccard'),
    rccontrols: document.getElementById('rccontrols'),
    rcnote: document.getElementById('rcnote'),
    saverecover: document.getElementById('saverecover'),
    saverecovernote: document.getElementById('saverecovernote'),
    saverecoverrestore: document.getElementById('saverecoverrestore'),
    saverecoverclose: document.getElementById('saverecoverclose')
  };

  /* ---------------- errors in the page ---------------- */

  /* An error the page survives goes into `crash.log` beside the saved build, so a tester who
   * says "it broke" can be looked at instead of guessed at. Nothing is shown from here: a page
   * that has just thrown must not raise a second dialog, and Help → Copy a report is where the
   * log gets read. The stack is kept because the line it came from is the point. */
  function logPageError(message, stack) {
    if (!window.desktop || typeof window.desktop.logError !== 'function') return;
    try {
      window.desktop.logError({
        message: String(message == null ? '' : message).slice(0, 500),
        stack: String(stack == null ? '' : stack).slice(0, 4000)
      });
    } catch (e) { /* a log is never worth a second failure */ }
  }

  window.onerror = function (message, source, line, column, error) {
    logPageError(message,
      (error && error.stack) || (source ? source + ':' + line + ':' + column : ''));
    return false;
  };
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    logPageError(reason && reason.message ? reason.message : String(reason),
      reason && reason.stack ? reason.stack : '');
  });

  /* ---------------- state ---------------- */

  /* build-state.json in the app's user data folder is the only place the build is
   * saved. The main process writes it on every change, so a hard kill cannot lose
   * the last one, and there is no second copy to fall out of step. */
  function load() {
    var saved = null;
    if (window.desktop && typeof window.desktop.loadState === 'function') {
      try { saved = window.desktop.loadState(); } catch (e) { saved = null; }
    }
    adoptState(saved);
  }

  var dialPresetSeq = 0;
  function newDialPresetId() {
    dialPresetSeq += 1;
    return 'dp-' + Date.now().toString(36) + '-' + dialPresetSeq;
  }

  /* A saved state takes the bench the same way whether it was read at startup or restored
   * from a backup, so the validation lives here and nowhere else. Anything that cannot be
   * used is dropped rather than left pointing at a part that is not there. */
  function adoptState(saved) {
    if (!saved || typeof saved !== 'object') return false;
    try {
      Object.keys(state).forEach(function (k) {
        if (saved[k] !== undefined) state[k] = saved[k];
      });
      if (saved.adapter === undefined) state.adapter = null;
      if (!state.time || typeof state.time.h !== 'number') state.time = { h: 10, m: 10, s: 38 };

      /* A save from before styles existed has no style of its own: work it out from the
       * parts rather than leaving the movement list unfiltered. */
      var knownStyle = false;
      if (state.style && typeof BUILDS !== 'undefined') {
        for (var i = 0; i < BUILDS.length; i++) if (BUILDS[i].id === state.style) knownStyle = true;
      }
      if (!knownStyle) state.style = inferStyle(state);
      /* Saved designs. Only the design is stored: the part is cut for the movement in
       * the build at registration, so opening an old save cannot leave a stale one. */
      var lib = Array.isArray(state.library) ? state.library : [];
      state.library = [];
      lib.forEach(function (e) {
        if (!e || typeof e !== 'object' || typeof e.id !== 'string') return;
        if (!e.design || typeof e.design !== 'object') return;
        if (libraryEntry(e.id)) return;
        state.library.push({ id: e.id, design: Object.assign(defaultDialDesign(), e.design) });
      });

      /* Saved full-look presets. Each keeps only clean look fields; a preset with no name or
       * no usable fields is dropped, and the list is held to DIAL_PRESETS_MAX. */
      var savedPresets = Array.isArray(saved.dialPresets) ? saved.dialPresets : [];
      state.dialPresets = [];
      savedPresets.forEach(function (p) {
        if (state.dialPresets.length >= DIAL_PRESETS_MAX) return;
        var clean = dialPresetClean(p);
        if (!clean) return;
        var duplicate = state.dialPresets.some(function (x) { return x.id && x.id === clean.id; });
        if (!clean.id || duplicate) clean.id = newDialPresetId();
        state.dialPresets.push(clean);
      });

      /* Older saves kept one design in `custom` (and its part id in `customId`): fold it in
       * so the library is the only place a design lives. The part id has to survive — a bench
       * saved pointing at it would otherwise lose a dial that is still here. */
      if (saved.custom && typeof saved.custom === 'object') {
        var legacyId = typeof saved.customId === 'string' ? saved.customId : null;
        if (!legacyId || !libraryEntry(legacyId)) {
          legacyId = legacyId || newLibraryId();
          state.library.push({ id: legacyId, design: Object.assign(defaultDialDesign(), saved.custom) });
        }
        if (state.dial === 'custom') state.dial = legacyId;
      }
      /* Saved watches. A design is the bench — style, parts, time, tools — and points at a
       * library dial rather than copying its artwork, so the library stays the one place a
       * dial design lives and a deleted dial simply leaves its designs without one. */
      var savedDesigns = Array.isArray(saved.designs) ? saved.designs : [];
      state.designs = [];
      savedDesigns.forEach(function (d) {
        if (!d || typeof d !== 'object' || typeof d.id !== 'string') return;
        if (!d.build || typeof d.build !== 'object') return;
        state.designs.push({
          id: d.id,
          name: String(d.name || 'Watch design').slice(0, 30),
          savedAt: typeof d.savedAt === 'string' ? d.savedAt : '',
          build: d.build
        });
      });

      /* Which library build the bench is. A save whose build has gone — deleted, or edited
       * by hand — opens unnamed rather than pointing at something that is not there. */
      state.project = null;
      if (saved.project && typeof saved.project === 'object' && typeof saved.project.id === 'string') {
        state.designs.forEach(function (d) {
          if (d.id === saved.project.id) state.project = { id: d.id, name: d.name };
        });
      }

      /* Parts added from a supplier link. A part that lost its link or its kind is dropped:
       * it could never be ordered from the sheet, which is the point of keeping it. */
      state.customParts = [];
      adoptCustomParts(saved.customParts);

      /* Prices rechecked against the supplier: a price above zero, a supplier and a day, keyed
       * by part id and merged over the catalogue by `priceCheckedPart`. A note that is not all
       * three is dropped, so a hand-edited save cannot make the total lie. */
      var checks = saved.priceChecks && typeof saved.priceChecks === 'object' ? saved.priceChecks : {};
      state.priceChecks = {};
      Object.keys(checks).forEach(function (id) {
        var c = checks[id];
        if (!usableLibraryPrice(c)) return;
        state.priceChecks[id] = {
          price: Number(c.price), supplier: c.supplier.trim().slice(0, 40), checked: c.checked
        };
      });

      /* The proof ticks are normalised like the price notes: only a known item with a real
       * day survives, so a hand-edited save cannot invent a confirmation. */
      state.proof = proofState(saved.proof);

      if (state.dial === 'custom') state.dial = null;
      if (isLibraryDial(state.dial) && !libraryEntry(state.dial)) state.dial = null;
      return true;
    } catch (e) { return false; } /* a corrupt save just means defaults */
  }

  function canWrite() {
    return !!(window.desktop && typeof window.desktop.saveState === 'function');
  }

  /* Hand the current state to the main process, which owns the file: it keeps the
   * newest text and writes it at most every 150 ms, and once more when the window
   * closes. Nothing is buffered here, so closing mid-drag cannot drop the last
   * nudge, and a hard kill loses at most the write in flight. */
  function save() {
    /* The library line is a readout of the bench, so it is refreshed wherever the bench is
     * written — including a drag on the hands, which changes the time in the build. */
    renderProjectLine();
    if (!canWrite()) return;
    try {
      window.desktop.saveState(state).then(null, function () {
        /* the previous copy of the file is still good; the next change retries */
      });
    } catch (e) { /* bridge gone */ }
  }

  /* For the one place that reports whether the build was kept: send now, then have
   * the main process write it out before answering. */
  function saveNow() {
    if (!canWrite()) return Promise.resolve(false);
    return window.desktop.saveState(state)
      .then(function () { return window.desktop.flushState(); })
      .then(function (ok) { return ok === true; }, function () { return false; });
  }

  /* Undo and redo for the whole bench: every part change, whole-bench replacement, dial fit,
   * proof tick or toolkit toggle takes a snapshot of the saved state first. The snapshot is
   * restored through adoptState — the same validation a save read at startup gets — so the
   * parts list, preview, fit check, total, library line and saved file all follow one step. */
  var benchHistory = createBenchHistory({ limit: 30, mergeMs: 800 });
  var toastHide = null;   // what leaving the toast on screen ends

  function benchSnapshot() {
    /* The file goes with the snapshot: a step back from an open must not leave Ctrl+S pointed
     * at the file that open brought in. */
    return { state: JSON.parse(JSON.stringify(state)), file: benchFileName };
  }

  function syncBenchHistoryButtons() {
    var u = document.getElementById('benchundo');
    var r = document.getElementById('benchredo');
    if (u) {
      u.disabled = !benchHistory.canUndo();
      u.title = benchHistory.canUndo() ? 'Undo: ' + benchHistory.undoLabel() + ' (Ctrl+Z)' : 'Nothing to undo';
    }
    if (r) {
      r.disabled = !benchHistory.canRedo();
      r.title = benchHistory.canRedo() ? 'Redo: ' + benchHistory.redoLabel() + ' (Ctrl+Y)' : 'Nothing to redo';
    }
  }

  function rememberBench(label, group) {
    var pushed = benchHistory.record(benchSnapshot(), label, group);
    syncBenchHistoryButtons();
    return pushed;
  }

  function adoptBenchHistory(snap) {
    if (!snap || !snap.state) return false;
    if (!adoptState(snap.state)) return false;
    syncCustomParts();
    syncLibraryDials();
    el.tools.checked = !!state.tools;
    autoPrune(state, null);
    renderAll();
    /* The bench comes back, not the file: an action that changed which file the bench came from
     * — an opened build — leaves that file where it is, so the next save asks instead of writing
     * the older bench over the newer file. */
    if ((snap.file || '') !== benchFileName) rememberFile('');
    save();
    syncBenchHistoryButtons();
    return true;
  }

  function undoBenchChange() {
    var step = benchHistory.undo(benchSnapshot());
    if (!step) { syncBenchHistoryButtons(); toast('Nothing to undo on the bench.'); return false; }
    if (!adoptBenchHistory(step.state)) { syncBenchHistoryButtons(); return false; }
    toast('Back to the bench from before ' + step.label + '.');
    return true;
  }

  function redoBenchChange() {
    var step = benchHistory.redo(benchSnapshot());
    if (!step) { syncBenchHistoryButtons(); toast('Nothing to redo on the bench.'); return false; }
    if (!adoptBenchHistory(step.state)) { syncBenchHistoryButtons(); return false; }
    toast('Reapplied ' + step.label + '.');
    return true;
  }

  function anyDialogOpen() {
    var ids = ['designer', 'partadd', 'pricecheck', 'dialreplace', 'compare', 'newwatch'];
    for (var i = 0; i < ids.length; i++) {
      var d = document.getElementById(ids[i]);
      if (d && !d.hidden) return true;
    }
    return false;
  }

  function hideToast() {
    var after = toastHide;
    toastHide = null;
    el.toast.classList.remove('show');
    el.toast.classList.remove('hasaction');
    if (after) after();
  }

  /* An `action` puts its button on the toast and keeps it there longer, because an offer a user
   * misses did not happen. A toast may carry more than one — Undo beside a way to keep what the
   * action could not — and a later toast ends them all with it. */
  function toast(msg, action, onHide) {
    var actions = action
      ? (Array.isArray(action) ? action : [action]).filter(function (a) {
        return a && a.label && typeof a.run === 'function';
      })
      : [];
    if (toastHide) hideToast();
    el.toast.innerHTML = '';
    el.toast.appendChild(document.createTextNode(msg));
    el.toast.classList.toggle('hasaction', actions.length > 0);
    actions.forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toastbtn';
      btn.textContent = a.label;
      btn.addEventListener('click', function () {
        clearTimeout(toastTimer);
        /* The step is being taken, so hiding the toast must not cancel it first. */
        toastHide = null;
        hideToast();
        a.run();
      });
      el.toast.appendChild(document.createTextNode(' '));
      el.toast.appendChild(btn);
    });
    toastHide = typeof onHide === 'function' ? onHide : null;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      hideToast();
    }, actions.length ? 10000 : 4200);
  }

  /* The toast for an action that replaced the bench: it says what happened and offers the way
   * back. The step also stays on the bench Undo stack after the toast goes. */
  function undoable(msg, extra) {
    var actions = [{ label: 'Undo', run: undoBenchChange }];
    if (extra && extra.label) actions.push(extra);
    toast(msg, actions);
  }

  function esc(s) {
    return String(s).replace(/[&<>\"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function f(v) { v = Math.round(v + 255 * amt); return Math.max(0, Math.min(255, v)); }
    return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
  }

  function fmtTime() {
    var h = state.time.h % 12;
    if (h === 0) h = 12;
    return h + ':' + String(state.time.m).padStart(2, '0');
  }

  /* ---------------- SVG helpers ---------------- */

  function ring(rOut, rIn, fill) {
    return '<path fill-rule="evenodd" fill="' + fill + '" d="' +
      'M0,' + (-rOut) + ' A' + rOut + ',' + rOut + ' 0 1,0 0,' + rOut +
      ' A' + rOut + ',' + rOut + ' 0 1,0 0,' + (-rOut) + ' Z ' +
      'M0,' + (-rIn) + ' A' + rIn + ',' + rIn + ' 0 1,0 0,' + rIn +
      ' A' + rIn + ',' + rIn + ' 0 1,0 0,' + (-rIn) + ' Z"/>';
  }

  function halfRing(rOut, rIn, fill, side) {
    var sweepOut = side === 'top' ? 1 : 0;
    var sweepIn = side === 'top' ? 0 : 1;
    return '<path fill-rule="evenodd" fill="' + fill + '" d="' +
      'M' + (-rOut) + ',0 A' + rOut + ',' + rOut + ' 0 0 ' + sweepOut + ' ' + rOut + ',0 ' +
      'L' + rIn + ',0 A' + rIn + ',' + rIn + ' 0 0 ' + sweepIn + ' ' + (-rIn) + ',0 Z"/>';
  }

  /* A rounded rectangle as path data. A square case is not a round one with the corners
   * cut: its bezel, rehaut and crystal are frames and plates of the same rounded square,
   * so they are drawn as two of these paths with fill-rule evenodd. */
  function roundRectD(half, rad) {
    var h = half, k = Math.max(0.1, Math.min(rad, h - 0.1));
    return 'M' + (-h + k) + ' ' + (-h) +
      ' L' + (h - k) + ' ' + (-h) + ' A' + k + ' ' + k + ' 0 0 1 ' + h + ' ' + (-h + k) +
      ' L' + h + ' ' + (h - k) + ' A' + k + ' ' + k + ' 0 0 1 ' + (h - k) + ' ' + h +
      ' L' + (-h + k) + ' ' + h + ' A' + k + ' ' + k + ' 0 0 1 ' + (-h) + ' ' + (h - k) +
      ' L' + (-h) + ' ' + (-h + k) + ' A' + k + ' ' + k + ' 0 0 1 ' + (-h + k) + ' ' + (-h) + ' Z';
  }

  /* One gradient per case finish, built from the list in `catalog.js`: the colours live beside
   * the finish they name, so a finish cannot be sold with no paint and a tone is changed in one
   * place. The crown, pushers and case draw with the case finish; steel is the plain
   * gradient the buckle and bracelet fall back to. */
  function finishGradients() {
    var out = '';
    for (var i = 0; i < CASE_FINISHES.length; i++) {
      var row = CASE_FINISHES[i];
      out += '<linearGradient id="' + row.tone + '" x1="0" y1="0" x2="' +
        (row.x2 === undefined ? 0.3 : row.x2) + '" y2="1">';
      for (var s = 0; s < row.stops.length; s++) {
        out += '<stop offset="' + row.stops[s][0] + '" stop-color="' + row.stops[s][1] + '"/>';
      }
      out += '</linearGradient>';
    }
    return out;
  }

  /* The finish a case row names is the finish it is drawn in. A save that names a finish the
   * catalogue no longer has falls back to steel; `catalogue:check` keeps that from shipping. */
  function casePaint(cs) {
    var finish = cs && cs.finish;
    for (var i = 0; i < CASE_FINISHES.length; i++) {
      if (CASE_FINISHES[i].id === finish) return 'url(#' + CASE_FINISHES[i].tone + ')';
    }
    return 'url(#steel)';
  }

  function defs() {
    return '<defs>' +
      finishGradients() +
      '<linearGradient id="steelRing" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#f4f7fa"/><stop offset=".45" stop-color="#98a1ab"/>' +
        '<stop offset="1" stop-color="#e4e9ee"/></linearGradient>' +
      '<linearGradient id="gold" x1="0" y1="0" x2="0.3" y2="1">' +
        '<stop offset="0" stop-color="#f0dba8"/><stop offset=".5" stop-color="#c9a45c"/>' +
        '<stop offset="1" stop-color="#8d6f39"/></linearGradient>' +
      '<linearGradient id="bezelCeramicGloss" x1="0" y1="0" x2="0.55" y2="1">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity=".13"/>' +
        '<stop offset=".42" stop-color="#ffffff" stop-opacity=".03"/>' +
        '<stop offset=".7" stop-color="#ffffff" stop-opacity="0"/></linearGradient>' +

      '<linearGradient id="rehaut" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#2e353d"/><stop offset=".5" stop-color="#0d1115"/>' +
        '<stop offset="1" stop-color="#272e35"/></linearGradient>' +
      '<radialGradient id="glass" cx=".38" cy=".3" r=".8">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity=".06"/>' +
        '<stop offset=".7" stop-color="#ffffff" stop-opacity=".012"/>' +
        '<stop offset="1" stop-color="#ffffff" stop-opacity=".17"/></radialGradient>' +
      '<radialGradient id="sheen" cx=".5" cy=".5" r=".5">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity=".6"/>' +
        '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="dialSheen" cx=".5" cy=".34" r=".62">' +
        '<stop offset="0" stop-color="#ffffff" stop-opacity=".15"/>' +
        '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      /* the stage's own backdrop, copied into the picture so a shared file looks like the window */
      '<radialGradient id="sharebg" cx=".5" cy=".4" r=".8">' +
        '<stop offset="0" stop-color="#1a2128"/><stop offset=".72" stop-color="#0c0f12"/>' +
        '<stop offset="1" stop-color="#0a0d10"/></radialGradient>' +
      /* the strap is drawn longer than any frame, so its ends fade into the backdrop */
      '<linearGradient id="sharefade" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#0b0e11"/><stop offset="1" stop-color="#0b0e11" stop-opacity="0"/>' +
        '</linearGradient>' +
      '<filter id="softBlur" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feGaussianBlur stdDeviation="2.4"/></filter>' +
      '<filter id="handShadow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feDropShadow dx="0.22" dy="0.5" stdDeviation="0.4" flood-color="#000" flood-opacity=".55"/></filter>' +
      '<filter id="caseShadow" x="-25%" y="-25%" width="150%" height="150%">' +
        '<feDropShadow dx="0" dy="0.8" stdDeviation="0.9" flood-color="#000" flood-opacity=".45"/></filter>' +
      '</defs>';
  }

  /* A strap narrows from the lugs to its own buckle width, so the path takes both: the half
   * width at the case (y2) and the half width at the buckle end (y1). */
  function strapPath(half, bhalf, y1, y2) {
    return 'M' + (-bhalf) + ',' + y1 +
      ' L' + bhalf + ',' + y1 +
      ' L' + half + ',' + y2 +
      ' L' + (-half) + ',' + y2 + ' Z';
  }

  /* One row of a linked bracelet. An Oyster row is three broad links — a wide brushed
   * centre between two narrower ones — and a Jubilee row is five narrow links with the
   * middle three polished, so the two read as the products they are even at tray size. */
  function braceletRow(kind, w, y, h, paintBase, paintCentre, baseHex, accentHex) {
    var jubilee = kind === 'jubilee';
    var fracs = jubilee ? [0.14, 0.185, 0.24, 0.185, 0.14] : [0.265, 0.47, 0.265];
    var gap = jubilee ? 0.22 : 0.3;
    var usable = 2 * w - (fracs.length - 1) * gap;
    var sum = 0, i;
    for (i = 0; i < fracs.length; i++) sum += fracs[i];
    var mid = Math.floor(fracs.length / 2);
    var s = '', x = -w;
    for (i = 0; i < fracs.length; i++) {
      var lw = usable * fracs[i] / sum;
      var centre = jubilee ? Math.abs(i - mid) <= 1 : i === mid;
      /* The link takes the part's own metal: a two-tone bracelet names its centre links in
       * `accent`, so the outer links stay steel and the centre reads as gold or rose gold. */
      var hex = centre ? (accentHex || baseHex) : baseHex;
      s += '<rect x="' + (x + 0.01) + '" y="' + (y + 0.01) + '" width="' + (lw - 0.02) +
        '" height="' + (h - 0.02) + '" rx="' + (jubilee ? 0.42 : 0.5) +
        '" fill="' + (centre ? paintCentre : paintBase) +
        '" stroke="' + shade(hex, -0.4) + '" stroke-width="0.08" stroke-opacity=".78"/>';
      /* a bright bevel along the top of each link, and a shadow under it */
      s += '<rect x="' + (x + 0.1) + '" y="' + (y + 0.12) + '" width="' + (lw - 0.2) +
        '" height="0.34" rx="0.17" fill="' + shade(hex, 0.36) + '" fill-opacity="' + (centre ? '.62' : '.34') + '"/>';
      s += '<rect x="' + (x + 0.1) + '" y="' + (y + h - 0.62) + '" width="' + (lw - 0.2) +
        '" height="0.42" rx="0.18" fill="' + shade(hex, -0.45) + '" fill-opacity=".22"/>';
      /* the outer links of a Jubilee are brushed, so they sit back from the polished centre */
      if (jubilee && !centre) {
        s += '<rect x="' + (x + 0.01) + '" y="' + (y + 0.01) + '" width="' + (lw - 0.02) +
          '" height="' + (h - 0.02) + '" rx="0.42" fill="' + shade(hex, -0.32) + '" fill-opacity=".16"/>';
      }
      x += lw + gap;
    }
    return s;
  }

  /* A Milanese mesh is a woven band, not a row of links: fine bright and dark lines stacked
   * the whole length, with a polished edge either side. */
  function meshSvg(half, bhalf, gTop, gBot, metalPaint, baseHex) {
    var s = '<path d="' + strapPath(half, bhalf, -42, gTop) + '" fill="' + metalPaint + '"/>' +
      '<path d="' + strapPath(half, bhalf, gBot, 42) + '" fill="' + metalPaint + '"/>';
    /* the band narrows with the taper, so each woven line is as wide as the band is there */
    function widthAt(y, near, far) {
      var t = Math.max(0, Math.min(1, (y - near) / (far - near)));
      return half + (bhalf - half) * t;
    }
    for (var i = 0; i < 40; i++) {
      var bright = i % 3 === 0;
      var stroke = bright ? shade(baseHex, 0.3) : shade(baseHex, -0.28);
      var sw = bright ? 0.22 : 0.32;
      var op = bright ? 0.7 : 0.45;
      var my = gTop - 1.1 - i * 1.15;
      var my2 = gBot + 1.1 + i * 1.15;
      if (my < -42.5 && my2 > 42.5) break;
      if (my > -42.5) {
        var wTop = widthAt(my, gTop, -42) - 0.6;
        s += '<line x1="' + (-wTop) + '" y1="' + my + '" x2="' + wTop + '" y2="' + my +
          '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-opacity="' + op + '"/>';
      }
      if (my2 < 42.5) {
        var wBot = widthAt(my2, gBot, 42) - 0.6;
        s += '<line x1="' + (-wBot) + '" y1="' + my2 + '" x2="' + wBot + '" y2="' + my2 +
          '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-opacity="' + op + '"/>';
      }
    }
    [-1, 1].forEach(function (side) {
      s += '<line x1="' + (side * (bhalf - 0.38)) + '" y1="-42" x2="' + (side * (half - 0.38)) + '" y2="' + gTop +
        '" stroke="' + shade(baseHex, 0.34) + '" stroke-opacity=".6" stroke-width="0.5"/>';
      s += '<line x1="' + (side * (half - 0.38)) + '" y1="' + gBot + '" x2="' + (side * (bhalf - 0.38)) + '" y2="42"' +
        ' stroke="' + shade(baseHex, 0.34) + '" stroke-opacity=".6" stroke-width="0.5"/>';
    });
    return s;
  }

  /* The drawing a strap gets: `look` names the product (leather, rally, suede, canvas,
   * nato, stripe, perlon, rubber, tropic, pilot), and a save from before it existed falls
   * back to the four types the catalogue used to have. */
  function strapLook(st) {
    var look = st.look || st.type;
    if (look === 'bracelet') return st.weave || 'oyster';
    return look;
  }

  /* A spring bar is metal between the lugs, so it is only on show when nothing covers it. A
   * bracelet's solid end link clips over both bars, and a fabric band threads between the
   * bars and the case, so on those the bar is behind the strap and the case draws no line
   * for it. A two-piece strap — leather, canvas, rubber, suede, rally — is pinned by the bar
   * and leaves the bar's ends in view, so there it stays. */
  function springBarsShown(st) {
    if (!st) return true;
    if (st.type === 'bracelet') return false;
    var look = strapLook(st);
    return !(st.type === 'nato' || look === 'nato' || look === 'stripe' || look === 'perlon');
  }

  function strapSvg(st, r, lugW) {
    if (!st) return '';
    var half = lugW / 2;
    var top = -42, bot = 42;
    var gTop = -r + 1.6, gBot = r - 1.6;
    var c = st.color;
    var dark = shade(c, -0.16);
    var light = shade(c, 0.22);
    var look = strapLook(st);
    var s = '', i, y;
    /* The part's own taper, thickness and fitting travel with the drawing so the sheet and
     * the window suite read the same numbers the canvas was drawn from. */
    var buckleW = Math.min(lugW, st.buckleWidth || lugW);
    var bhalf = buckleW / 2;
    var facts = ' data-taper="' + buckleW + '" data-thick="' + Number(st.thickness || 0).toFixed(1) +
      '" data-quick="' + (st.quickRelease ? '1' : '0') + '"';

    if (st.type === 'bracelet') {
      var i, w, y1, y2;
      var weave = st.weave === 'mesh' ? 'mesh' : (st.weave === 'jubilee' ? 'jubilee' : 'oyster');
      var h = weave === 'jubilee' ? 4.7 : 6.1;
      /* The links are painted in the part's own colour, not a fixed steel gradient: a bronze,
       * black, gold or rose gold bracelet must read as that metal on the watch. A two-tone
       * bracelet names the centre-link metal in `accent`; `color` is the outer-link metal. */
      var baseHex = c || '#c3cad2';
      var accentHex = st.accent || baseHex;
      function linkMetal(id, hex) {
        return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="' + shade(hex, 0.34) + '"/>' +
          '<stop offset=".46" stop-color="' + hex + '"/>' +
          '<stop offset="1" stop-color="' + shade(hex, -0.26) + '"/></linearGradient>';
      }
      s += '<defs>' + linkMetal('strapMetal', baseHex) +
        (accentHex !== baseHex ? linkMetal('strapAccent', accentHex) : '') + '</defs>';
      var paintBase = 'url(#strapMetal)', paintCentre = accentHex !== baseHex ? 'url(#strapAccent)' : paintBase;
      s += '<g data-weave="' + weave + '" data-color="' + esc(baseHex) + '"' +
        (st.accent ? ' data-accent="' + esc(accentHex) + '"' : '') + facts + '>';
      s += '<rect x="' + (-half) + '" y="' + (-42) + '" width="' + (lugW) + '" height="' + (42 - r + 2) + '" fill="' + paintBase + '"/>';
      s += '<rect x="' + (-half) + '" y="' + (r - 2) + '" width="' + (lugW) + '" height="' + (42 - r + 2) + '" fill="' + paintBase + '"/>';
      if (weave === 'mesh') {
        s += meshSvg(half, bhalf, gTop, gBot, paintBase, baseHex);
      } else {
        var kind = weave === 'jubilee' ? 'jubilee' : 'oyster';
        var rows = Math.ceil(44 / h);
        var run = Math.abs(gTop - top);
        for (i = 0; i < rows; i++) {
          /* the links narrow towards the clasp, at the part's own taper */
          w = half + (bhalf - half) * Math.min(1, ((i + 1) * h) / run);
          if (w < bhalf * 0.95) break;
          y1 = gTop - (i + 1) * h;
          y2 = gBot + i * h;
          s += braceletRow(kind, w, y1, h - 0.7, paintBase, paintCentre, baseHex, accentHex);
          s += braceletRow(kind, w, y2, h - 0.7, paintBase, paintCentre, baseHex, accentHex);
        }
      }
      return s + '</g>';
    }

    /* A fabric strap: the NATO family. The band runs the whole way and the keeper is what
     * holds the tail, so it is drawn at the buckle end; the Bond carries its grey stripes
     * and perlon is a diagonal weave with no keeper at all. */
    if (st.type === 'nato' || look === 'stripe' || look === 'perlon') {
      s += '<g data-strap="' + look + '"' + facts + '>';
      s += '<rect x="' + (-half) + '" y="' + top + '" width="' + (2 * half) + '" height="' + (bot - top) + '" fill="' + c + '"/>';
      if (look === 'stripe') {
        [-0.52, 0.52].forEach(function (f) {
          s += '<rect x="' + (f * half - 1.2) + '" y="' + top + '" width="2.4" height="' + (bot - top) +
            '" fill="' + shade(c, 0.32) + '"/>';
        });
      }
      if (look === 'perlon') {
        for (i = -24; i < 26; i++) {
          y = top + i * 3.2;
          s += '<line x1="' + (-half) + '" y1="' + y + '" x2="' + half + '" y2="' + (y + 10) +
            '" stroke="#000" stroke-opacity=".18" stroke-width=".26"/>';
          s += '<line x1="' + (-half) + '" y1="' + (y + 5) + '" x2="' + half + '" y2="' + (y - 5) +
            '" stroke="' + light + '" stroke-opacity=".2" stroke-width=".22"/>';
        }
        s += '<rect x="' + (-half - 1) + '" y="' + (bot - 4) + '" width="' + (2 * half + 2) +
          '" height="3.4" rx="0.8" fill="url(#steelRing)"/>';
        s += '<rect x="' + (-half - 0.9) + '" y="' + (top + 3) + '" width="' + (2 * half + 1.8) +
          '" height="1.2" rx="0.5" fill="url(#steel)"/>';
      } else {
        for (i = 0; i < 40; i++) {
          y = top + 3 + i * 2.2;
          s += '<line x1="' + (-half + 0.4) + '" y1="' + y + '" x2="' + (half - 0.4) + '" y2="' + y +
            '" stroke="#000" stroke-opacity=".16" stroke-width=".28"/>';
        }
        /* the keeper, and the polished bar that sits at the case end */
        s += '<rect x="' + (-half - 0.6) + '" y="' + (top + 10) + '" width="' + (2 * half + 1.2) +
          '" height="2.6" rx="0.7" fill="' + shade(c, -0.28) + '" stroke="#000" stroke-opacity=".25" stroke-width=".2"/>';
        s += '<rect x="' + (-half - 0.9) + '" y="' + (top + 3) + '" width="' + (2 * half + 1.8) +
          '" height="1.2" rx="0.5" fill="url(#steel)"/>';
      }
      return s + '</g>';
    }

    /* Everything below is a two-piece strap whose shape tapers to the buckle, so the
     * surface work is clipped to the leather itself rather than to the lug width. */
    s += '<defs><clipPath id="strapClip"><path d="' + strapPath(half, bhalf, top, gTop) + '"/>' +
      '<path d="' + strapPath(half, bhalf, gBot, bot) + '"/></clipPath></defs>';
    s += '<g data-strap="' + look + '"' + facts + '>';
    s += '<path d="' + strapPath(half, bhalf, top, gTop) + '" fill="' + c + '" stroke="' + light + '" stroke-opacity=".32" stroke-width=".22"/>';
    s += '<path d="' + strapPath(half, bhalf, gBot, bot) + '" fill="' + c + '" stroke="' + light + '" stroke-opacity=".32" stroke-width=".22"/>';
    s += '<g clip-path="url(#strapClip)">';

    if (look === 'canvas') {
      for (i = 0; i < 48; i++) {
        y = top + i * 1.9;
        s += '<line x1="' + (-half) + '" y1="' + y + '" x2="' + half + '" y2="' + y +
          '" stroke="#000" stroke-opacity=".13" stroke-width=".3"/>';
        s += '<line x1="' + (-half) + '" y1="' + (y + 0.9) + '" x2="' + half + '" y2="' + (y + 0.9) +
          '" stroke="' + light + '" stroke-opacity=".14" stroke-width=".24"/>';
      }
      for (i = 0; i < 16; i++) {
        var vx = -half + i * (lugW / 16);
        s += '<line x1="' + vx + '" y1="' + top + '" x2="' + vx + '" y2="' + bot +
          '" stroke="#000" stroke-opacity=".07" stroke-width=".34"/>';
      }
    } else if (look === 'suede') {
      /* suede has no stitch line on the outside; the nap is what you see */
      for (i = 0; i < 90; i++) {
        var sx = -half + ((i * 37) % 100) / 100 * lugW;
        var sy = top + ((i * 61) % 100) / 100 * (bot - top);
        s += '<line x1="' + sx + '" y1="' + sy + '" x2="' + (sx + 1.1) + '" y2="' + (sy + 0.7) +
          '" stroke="' + (i % 2 ? light : '#000') + '" stroke-opacity=".13" stroke-width=".3"/>';
      }
      s += '<rect x="' + (-half) + '" y="' + top + '" width="' + (2 * half) + '" height="' + (bot - top) +
        '" fill="#000" fill-opacity=".08"/>';
    } else if (look === 'rally') {
      /* a rally strap is perforated: two columns of punched holes down its length */
      for (i = 0; i < 8; i++) {
        [-1.7, 1.7].forEach(function (cx) {
          [gTop - 4 - i * 2.6, gBot + 4 + i * 2.6].forEach(function (cy) {
            if (cy < top + 2 || cy > bot - 2) return;
            s += '<circle cx="' + cx + '" cy="' + cy + '" r="0.92" fill="#12161a" fill-opacity=".7"/>';
            s += '<circle cx="' + cx + '" cy="' + (cy - 0.3) + '" r="0.9" fill="none" stroke="' + light +
              '" stroke-opacity=".32" stroke-width=".18"/>';
          });
        });
      }
    }

    if (look === 'leather' || look === 'rally' || look === 'canvas') {
      /* saddle stitching, inset from each edge, running the length of both pieces */
      [-1, 1].forEach(function (side) {
        var x = side * (half - 0.85);
        s += '<line x1="' + x + '" y1="' + (top + 2) + '" x2="' + x + '" y2="' + (gTop - 1.5) +
          '" stroke="#e6d7b6" stroke-opacity="' + (look === 'canvas' ? '.32' : '.45') +
          '" stroke-width=".22" stroke-dasharray="0.8 1.1"/>';
        s += '<line x1="' + x + '" y1="' + (gBot + 1.5) + '" x2="' + x + '" y2="' + (bot - 2) +
          '" stroke="#e6d7b6" stroke-opacity="' + (look === 'canvas' ? '.32' : '.45') +
          '" stroke-width=".22" stroke-dasharray="0.8 1.1"/>';
      });
    }

    if (look === 'leather') {
      /* a crease down the centre, then the grain of the hide */
      s += '<line x1="0" y1="' + (top + 4) + '" x2="0" y2="' + (gTop - 1) + '" stroke="' + dark +
        '" stroke-opacity=".4" stroke-width=".3"/>';
      for (i = 0; i < 60; i++) {
        var gx = -half + ((i * 41) % 100) / 100 * lugW;
        var gy = top + ((i * 67) % 100) / 100 * (bot - top);
        s += '<line x1="' + gx + '" y1="' + gy + '" x2="' + (gx + 0.9) + '" y2="' + (gy + 0.25) +
          '" stroke="' + (i % 3 ? '#000' : light) + '" stroke-opacity=".09" stroke-width=".22"/>';
      }
      if (st.emboss === 'croc') {
        for (i = 0; i < 26; i++) {
          y = top + 2 + i * 3.05;
          var coff = (i % 2) * 1.45;
          for (var cx = -half + 0.4 + coff; cx < half - 0.6; cx += 2.9) {
            s += '<rect x="' + cx.toFixed(2) + '" y="' + y.toFixed(2) + '" width="2.55" height="2.65" rx="1.05" fill="none" stroke="' + dark +
              '" stroke-opacity=".38" stroke-width=".26"/>';
            s += '<path d="M' + (cx + 0.4).toFixed(2) + ' ' + (y + 0.55).toFixed(2) + ' Q' + (cx + 1.2).toFixed(2) + ' ' + (y + 0.1).toFixed(2) + ' ' +
              (cx + 2.0).toFixed(2) + ' ' + (y + 0.55).toFixed(2) + '" fill="none" stroke="' + light + '" stroke-opacity=".26" stroke-width=".2"/>';
          }
        }
      }
    }
    s += '</g>';

    /* Rubber is moulded, not stitched: the profile is the picture. */
    if (look === 'rubber' || look === 'tropic' || look === 'pilot') {
      var band = '<g clip-path="url(#strapClip)">';
      if (look === 'tropic') {
        for (i = 0; i < 8; i++) {
          [gTop - 2.6 - i * 3.0, gBot + 2.6 + i * 3.0].forEach(function (row) {
            if (row < top + 1 || row > bot - 1) return;
            band += '<path d="M' + (-half + 0.8) + ',' + row + ' L0,' + (row - 1.9) + ' L' +
              (half - 0.8) + ',' + row + '" fill="none" stroke="' + light +
              '" stroke-opacity=".38" stroke-width=".6"/>';
            band += '<path d="M' + (-half + 0.8) + ',' + (row + 0.7) + ' L0,' + (row - 1.2) + ' L' +
              (half - 0.8) + ',' + (row + 0.7) + '" fill="none" stroke="#000" stroke-opacity=".45"' +
              ' stroke-width=".45"/>';
            for (var tx = -half + 2.1; tx < half - 1.6; tx += 2.4) {
              band += '<circle cx="' + tx.toFixed(2) + '" cy="' + (row - 0.25).toFixed(2) + '" r=".42" fill="#000" fill-opacity=".42"/>';
            }
          });
        }
      } else if (look === 'pilot') {
        for (i = 0; i < 7; i++) {
          [gTop - 2.8 - i * 3.6, gBot + 2.8 + i * 3.6].forEach(function (row) {
            if (row < top + 1 || row > bot - 1) return;
            band += '<rect x="' + (-half + 1) + '" y="' + row + '" width="' + (2 * half - 2) +
              '" height="1.7" fill="#000" fill-opacity=".42"/>';
            band += '<rect x="' + (-half + 1) + '" y="' + (row - 0.45) + '" width="' + (2 * half - 2) +
              '" height=".45" fill="' + light + '" fill-opacity=".34"/>';
          });
        }
      } else {
        band += '<rect x="-1.2" y="' + top + '" width="2.4" height="' + (bot - top) +
          '" fill="' + light + '" fill-opacity=".12"/>';
        [-1, 1].forEach(function (side) {
          var x = side * (half - 0.55);
          band += '<line x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + bot +
            '" stroke="#000" stroke-opacity=".35" stroke-width=".42"/>';
        });
      }
      band += '</g>';
      s += band;
    }

    return s + '</g>';
  }

  /* Crown profiles. The crown is a cylinder seen edge-on, so its declared diameter is what
   * shows across the case: the drawing is that many millimetres tall, and as deep as two
   * fifths of it. The profile inside changes with the shape — a coin edge has a few broad
   * grooves, a knurled one many fine ridges, an onion swells at its middle and a diamond is
   * faceted to a ridge — and the figures that are not proportions of the size are scaled by
   * k against the 6 mm the profiles were drawn for, so all four work at 5 mm and at 8 mm. */
  function crownProfile(shape, x, w, h, paint) {
    var k = h / 6;
    var d = '';
    if (shape === 'onion') {
      d = '<path d="M ' + x + ' ' + (-h / 2) + ' C ' + (x + w * 0.95) + ' ' + (-h * 0.42) + ' ' +
        (x + w * 1.08) + ' ' + (-h * 0.16) + ' ' + (x + w * 1.08) + ' 0 C ' + (x + w * 1.08) + ' ' + (h * 0.16) + ' ' +
        (x + w * 0.95) + ' ' + (h * 0.42) + ' ' + x + ' ' + (h / 2) + ' Z" fill="' + paint + '"/>';
      /* Radial fluting wraps over the swollen middle of the dome. */
      for (var o = 0; o <= 8; o++) {
        var oy = -h / 2 + 0.35 * k + o * (h - 0.7 * k) / 8;
        var bulge = Math.sqrt(Math.max(0, 1 - Math.pow(oy / (h / 2), 2)));
        var out = w * (0.78 + 0.29 * bulge);
        d += '<line x1="' + (x + 0.25 * k).toFixed(2) + '" y1="' + oy.toFixed(2) + '" x2="' + (x + out).toFixed(2) + '" y2="' +
          oy.toFixed(2) + '" stroke="#000" stroke-opacity=".26" stroke-width="' + (0.11 * k).toFixed(3) + '"/>';
        d += '<line x1="' + (x + 0.3 * k).toFixed(2) + '" y1="' + (oy - 0.07 * k).toFixed(2) + '" x2="' + (x + out * 0.96).toFixed(2) + '" y2="' +
          (oy - 0.07 * k).toFixed(2) + '" stroke="#fff" stroke-opacity=".22" stroke-width="' + (0.07 * k).toFixed(3) + '"/>';
      }
      d += '<path d="M ' + (x + w * 0.98).toFixed(2) + ' ' + (-h * 0.34).toFixed(2) + ' Q ' +
        (x + w * 1.16).toFixed(2) + ' 0 ' + (x + w * 0.98).toFixed(2) + ' ' + (h * 0.34).toFixed(2) +
        '" fill="none" stroke="#000" stroke-opacity=".26" stroke-width="' + (0.18 * k).toFixed(3) + '"/>';
      d += '<line x1="' + (x + w * 1.08) + '" y1="' + (-h * 0.16) + '" x2="' + (x + w * 1.08) + '" y2="' +
        (h * 0.16) + '" stroke="#fff" stroke-opacity=".55" stroke-width="' + (0.3 * k).toFixed(3) + '"/>';
      return d;
    }
    if (shape === 'diamond') {
      d = '<path d="M ' + x + ' ' + (-h / 2) + ' L ' + (x + w * 0.72) + ' ' + (-h * 0.3) + ' L ' +
        (x + w) + ' 0 L ' + (x + w * 0.72) + ' ' + (h * 0.3) + ' L ' + x + ' ' + (h / 2) + ' Z" fill="' + paint + '"/>';
      d += '<line x1="' + x + '" y1="0" x2="' + (x + w) + '" y2="0" stroke="#fff" stroke-opacity=".55" stroke-width="' +
        (0.24 * k).toFixed(3) + '"/>';
      d += '<line x1="' + (x + w * 0.72) + '" y1="' + (-h * 0.3) + '" x2="' + (x + w * 0.72) + '" y2="' +
        (h * 0.3) + '" stroke="#000" stroke-opacity=".3" stroke-width="' + (0.16 * k).toFixed(3) + '"/>';
      return d;
    }
    /* Coin edge and knurled are the same rounded body; the fluting is what differs. */
    d = '<rect x="' + x + '" y="' + (-h / 2) + '" width="' + w + '" height="' + h + '" rx="' +
      (0.7 * k).toFixed(3) + '" fill="' + paint + '"/>';
    var grooves = shape === 'coin' ? 5 : 12;
    for (var g = 1; g < grooves; g++) {
      var gx = (x + g * w / grooves).toFixed(2);
      d += '<line x1="' + gx + '" y1="' + (-h / 2 + 0.4 * k).toFixed(2) + '" x2="' + gx + '" y2="' +
        (h / 2 - 0.4 * k).toFixed(2) + '" stroke="#000" stroke-opacity="' + (shape === 'coin' ? '.42' : '.3') +
        '" stroke-width="' + ((shape === 'coin' ? 0.34 : 0.12) * k).toFixed(3) + '"/>';
      if (shape === 'knurled') {
        var ghx = (x + g * w / grooves + 0.22 * k).toFixed(2);
        d += '<line x1="' + ghx + '" y1="' + (-h / 2 + 0.55 * k).toFixed(2) + '" x2="' + ghx + '" y2="' +
          (h / 2 - 0.55 * k).toFixed(2) + '" stroke="#fff" stroke-opacity=".25" stroke-width="' + (0.08 * k).toFixed(3) + '"/>';
      }
    }
    if (shape === 'knurled') {
      /* A softly domed cap closes the knurled cylinder. */
      d += '<path d="M ' + (x + w + 0.55 * k).toFixed(2) + ' ' + (-h / 2 + 0.85 * k).toFixed(2) + ' Q ' +
        (x + w + 1.25 * k).toFixed(2) + ' 0 ' + (x + w + 0.55 * k).toFixed(2) + ' ' + (h / 2 - 0.85 * k).toFixed(2) +
        '" fill="' + paint + '" stroke="#000" stroke-opacity=".22" stroke-width="' + (0.14 * k).toFixed(3) + '"/>';
    }
    d += '<rect x="' + (x + w) + '" y="' + (-h / 2 + 0.5 * k).toFixed(2) + '" width="' + (0.9 * k).toFixed(2) +
      '" height="' + (h - k).toFixed(2) + '" rx="' + (0.4 * k).toFixed(2) + '" fill="' + paint + '"/>';
    return d;
  }

  /* Every catalog case puts the crown at 3 o'clock. Its
   * size is its own: the drawing is as tall as the crown's declared diameter, which is what
   * the parts list quotes, so a 5 mm crown reads smaller than an 8 mm one on the canvas. */
  function crownSvg(cw, cs, r) {
    if (!cw || !cs) return '';
    var shape = typeof crownShapeKey === 'function' ? crownShapeKey(cw) : 'knurled';
    var dia = Number(cw.dia) > 0 ? Number(cw.dia) : 6;
    var h = dia, w = dia * 0.42, x = r - dia * 0.1;
    return '<g data-crown="90" data-crown-shape="' + shape + '" data-crown-dia="' + dia +
      '" data-crown-finish="' + ((cs && cs.finish) || 'steel') + '">' +
      crownProfile(shape, x, w, h, casePaint(cs)) + '</g>';
  }

  function pusherSvg(cs, r) {
    if (!cs || !cs.pushers) return '';
    var s = '';
    [-32, 32].forEach(function (deg) {
      s += '<g transform="rotate(' + deg + ')">' +
        '<rect x="' + (r - 0.8) + '" y="-1.15" width="2.4" height="2.3" rx="0.55" fill="' +
          casePaint(cs) + '"/>' +
        '<circle cx="' + (r + 1.5) + '" cy="0" r="1.0" fill="url(#steelRing)" stroke="#6d757e" stroke-width="0.12"/>' +
        '</g>';
    });
    return s;
  }

  function caseSvg(cs, r, lugW, showBars) {
    if (!cs) {
      return '<circle r="' + r + '" fill="#0f1317" stroke="#2a323a" stroke-width="0.4"/>';
    }
    var w = 3.4, lugOut = r + 6.2, lugX = lugW / 2;
    var lh = lugOut - r + 6;
    var shape = cs.shape || 'round';
    var paint = casePaint(cs);
    var bars = showBars === undefined ? true : Boolean(showBars);
    var s = '<g filter="url(#caseShadow)" data-case="' + shape + '" data-finish="' +
      (cs.finish || 'steel') + '" data-bars="' + (bars ? '1' : '0') + '">';
    /* A cushion is one machined silhouette. Each lug grows out of the body contour at its
     * own root points: the inner side meets the flat top or bottom, and the outer side
     * meets the rounded corner it sits on. A 2.8 mm concave fillet joins both sides, so
     * the lug and the curved case never part. */
    var FL = 2.8, KW = 0.5523, wb = w / 2 + 0.3, wt = w / 2;
    function n3c(v) { return Math.round(v * 1000) / 1000; }
    function ptc(x, y) { return n3c(x) + ',' + n3c(y); }
    var rc = r * 0.55, ca = r - rc;
    function contourY(x, dir) {
      var dx = Math.abs(x) - ca;
      if (dx <= 0) return dir * r;
      return dir * (ca + Math.sqrt(Math.max(0, rc * rc - dx * dx)));
    }
    function contourT(x, dir) {
      var dx = Math.abs(x) - ca, ty = 0;
      if (dx > 0) ty = dx * (x < 0 ? -1 : 1) / Math.sqrt(Math.max(1e-6, rc * rc - dx * dx));
      var tx = dir === -1 ? 1 : -1, len = Math.sqrt(1 + ty * ty);
      return { x: tx / len, y: ty / len };
    }
    function cushLug(cx, dir) {
      var trav = dir === -1 ? 1 : -1;
      var tipY = dir * lugOut, sh = tipY - dir * 1.1, k = FL * KW;
      var fsx = cx - trav * wb, ssx = cx + trav * wb;
      var bx1 = cx - trav * (wb + FL), by1 = contourY(bx1, dir), ry1 = by1 + dir * FL;
      var bx2 = cx + trav * (wb + FL), by2 = contourY(bx2, dir), ry2 = by2 + dir * FL;
      var t1 = contourT(bx1, dir), t2 = contourT(bx2, dir);
      var x1 = cx - trav * wt, x2 = cx + trav * wt;
      var o = '';
      o += ' C' + ptc(bx1 + t1.x * k, by1 + t1.y * k) + ' ' + ptc(fsx, ry1 - dir * k) + ' ' + ptc(fsx, ry1);
      o += ' C' + ptc(fsx + trav * 0.22, ry1 + dir * 1.9) + ' ' + ptc(x1 + trav * 0.12, tipY - dir * 2.2) + ' ' + ptc(x1, sh);
      o += ' C' + ptc(x1, tipY - dir * 0.25) + ' ' + ptc(x1 + trav * 0.45, tipY) + ' ' + ptc(x1 + trav * 1.05, tipY);
      o += ' L' + ptc(x2 - trav * 1.05, tipY);
      o += ' C' + ptc(x2 - trav * 0.45, tipY) + ' ' + ptc(x2, tipY - dir * 0.25) + ' ' + ptc(x2, sh);
      o += ' C' + ptc(x2 - trav * 0.12, tipY - dir * 2.2) + ' ' + ptc(ssx - trav * 0.22, ry2 + dir * 1.9) + ' ' + ptc(ssx, ry2);
      o += ' C' + ptc(ssx, ry2 - dir * k) + ' ' + ptc(bx2 - t2.x * k, by2 - t2.y * k) + ' ' + ptc(bx2, by2);
      return o;
    }
    function cushionPath() {
      var a = r, bx = lugX + wb + FL;
      var d = 'M' + ptc(-bx, contourY(-bx, -1));
      d += cushLug(-lugX, -1);
      d += ' L' + ptc(lugX - wb - FL, contourY(lugX - wb - FL, -1));
      d += cushLug(lugX, -1);
      d += ' A' + n3c(rc) + ',' + n3c(rc) + ' 0 0 1 ' + ptc(a, -(a - rc));
      d += ' L' + ptc(a, a - rc);
      d += ' A' + n3c(rc) + ',' + n3c(rc) + ' 0 0 1 ' + ptc(bx, contourY(bx, 1));
      d += cushLug(lugX, 1);
      d += ' L' + ptc(-lugX + wb + FL, contourY(-lugX + wb + FL, 1));
      d += cushLug(-lugX, 1);
      d += ' A' + n3c(rc) + ',' + n3c(rc) + ' 0 0 1 ' + ptc(-a, a - rc);
      d += ' L' + ptc(-a, -(a - rc));
      d += ' A' + n3c(rc) + ',' + n3c(rc) + ' 0 0 1 ' + ptc(-bx, contourY(-bx, -1));
      d += ' Z';
      return d;
    }
    /* A tonneau is a barrel: full width across the middle, drawing in towards 12 and 6,
     * with the ends and the top bowed rather than flat. That is one path, so the case is
     * a single turned silhouette and the lugs sit inside it. */
    function tonneauPath(half) {
      var a = half, b = half * 1.05, c = a * 0.64, sh = b * 0.60;
      var d = 'M' + (-c) + ',' + (-b);
      d += ' C' + (-c * 0.45) + ',' + (-b - 1.1) + ' ' + (c * 0.45) + ',' + (-b - 1.1) + ' ' + c + ',' + (-b);
      d += ' C' + (a * 0.99) + ',' + (-b * 0.96) + ' ' + a + ',' + (-b * 0.86) + ' ' + a + ',' + (-sh);
      d += ' L' + a + ',' + sh;
      d += ' C' + a + ',' + (b * 0.86) + ' ' + (a * 0.99) + ',' + (b * 0.96) + ' ' + c + ',' + b;
      d += ' C' + (c * 0.45) + ',' + (b + 1.1) + ' ' + (-c * 0.45) + ',' + (b + 1.1) + ' ' + (-c) + ',' + b;
      d += ' C' + (-a * 0.99) + ',' + (b * 0.96) + ' ' + (-a) + ',' + (b * 0.86) + ' ' + (-a) + ',' + sh;
      d += ' L' + (-a) + ',' + (-sh);
      d += ' C' + (-a) + ',' + (-b * 0.86) + ' ' + (-a * 0.99) + ',' + (-b * 0.96) + ' ' + (-c) + ',' + (-b) + ' Z';
      return d;
    }
    if (shape === 'cushion') {
      var cd = cushionPath();
      s += '<path d="' + cd + '" fill="' + paint + '"/>';
      s += '<path d="' + cd + '" fill="none" stroke="#f6f9fb" stroke-opacity=".5" stroke-width="0.3"/>';
    } else {
      s += '<rect x="' + (-lugX - w / 2) + '" y="' + (-lugOut) + '" width="' + w + '" height="' + lh + '" rx="1.4" fill="' + paint + '"/>';
      s += '<rect x="' + (lugX - w / 2) + '" y="' + (-lugOut) + '" width="' + w + '" height="' + lh + '" rx="1.4" fill="' + paint + '"/>';
      s += '<rect x="' + (-lugX - w / 2) + '" y="' + (r - 6) + '" width="' + w + '" height="' + lh + '" rx="1.4" fill="' + paint + '"/>';
      s += '<rect x="' + (lugX - w / 2) + '" y="' + (r - 6) + '" width="' + w + '" height="' + lh + '" rx="1.4" fill="' + paint + '"/>';
    }
    if (bars) {
      s += '<line x1="' + (-lugX) + '" y1="' + (-lugOut + 2.6) + '" x2="' + lugX + '" y2="' + (-lugOut + 2.6) + '" stroke="#6c757f" stroke-width="0.55"/>';
      s += '<line x1="' + (-lugX) + '" y1="' + (lugOut - 2.6) + '" x2="' + lugX + '" y2="' + (lugOut - 2.6) + '" stroke="#6c757f" stroke-width="0.55"/>';
    }
    /* A cushion case is a rounded square, so the body, its bright edge and its inner line
     * all follow a rounded rect and the round bezel and dial sit inside the corners. */
    function body(inset, attrs) {
      if (shape === 'cushion') {
        var a = r - inset;
        return '<rect x="' + (-a) + '" y="' + (-a) + '" width="' + (2 * a) + '" height="' + (2 * a) +
          '" rx="' + (a * 0.55) + '" ry="' + (a * 0.55) + '" ' + attrs + '/>';
      }
      /* A square case has tight corners — a quarter of the half width, not half of it. */
      if (shape === 'square') {
        var q = r - inset, rad = q * 0.26;
        return '<rect x="' + (-q) + '" y="' + (-q) + '" width="' + (2 * q) + '" height="' + (2 * q) +
          '" rx="' + rad + '" ry="' + rad + '" ' + attrs + '/>';
      }
      return '<circle r="' + (r - inset) + '" ' + attrs + '/>';
    }
    if (shape === 'tonneau') {
      s += '<path d="' + tonneauPath(r) + '" fill="' + paint + '"/>';
      s += '<path d="' + tonneauPath(r) + '" fill="none" stroke="#f6f9fb" stroke-opacity=".5" stroke-width="0.3"/>';
      s += '<path d="' + tonneauPath(r - 3.2) + '" fill="none" stroke="#59626c" stroke-opacity=".45" stroke-width="0.22"/>';
    } else {
      if (shape !== 'cushion') {
        s += body(0, 'fill="' + paint + '"');
        s += body(0.16, 'fill="none" stroke="#f6f9fb" stroke-opacity=".5" stroke-width="0.3"');
      }
      s += body(3.2, 'fill="none" stroke="#59626c" stroke-opacity=".45" stroke-width="0.22"');
    }
    /* Crown guards: two sculpted shoulders either side of the crown at 3 o'clock. */
    if (cs.guards && shape === 'round') {
      var gx = r - 1.9, gw = 2.5, gap = 1.85, gH = 2.15;
      [-1, 1].forEach(function (sd) {
        var gy = sd < 0 ? -(gap + gH) : gap;
        s += '<path d="M' + gx.toFixed(2) + ' ' + (gy + (sd < 0 ? gH : 0)).toFixed(2) +
          ' Q' + (gx + gw + 0.55).toFixed(2) + ' ' + (gy + (sd < 0 ? gH : 0)).toFixed(2) + ' ' +
          (gx + gw).toFixed(2) + ' ' + (gy + (sd < 0 ? gH - 0.35 : 0.35)).toFixed(2) +
          ' L' + (gx + gw).toFixed(2) + ' ' + (gy + (sd < 0 ? 0 : gH)).toFixed(2) +
          ' Q' + (gx + gw * 0.55).toFixed(2) + ' ' + (gy + (sd < 0 ? 0 : gH)).toFixed(2) + ' ' + gx.toFixed(2) + ' ' + gy.toFixed(2) + ' Z" fill="' + paint + '"/>';
        s += '<path d="M' + (gx + 0.3).toFixed(2) + ' ' + (gy + (sd < 0 ? gH - 0.35 : 0.35)).toFixed(2) +
          ' L' + (gx + gw - 0.15).toFixed(2) + ' ' + (gy + (sd < 0 ? gH - 0.35 : 0.35)).toFixed(2) +
          '" stroke="#f6f9fb" stroke-opacity=".4" stroke-width=".24"/>';
      });
    }
    s += '</g>';
    return s;
  }

  function rehautSvg(dl, crR, cs) {
    if (!dl) return '';
    var inner = dl.dia / 2 + 0.15;
    var outer = crR + 0.45;
    if (outer <= inner) return '';
    if (cs && cs.shape === 'square') {
      var o = roundRectD(outer, outer * 0.24), i = roundRectD(inner, inner * 0.18);
      return '<path fill-rule="evenodd" fill="url(#rehaut)" d="' + o + i + '"/>' +
        '<path fill="none" stroke="#000" stroke-opacity=".5" stroke-width="0.3" d="' + o + '"/>';
    }
    return ring(outer, inner, 'url(#rehaut)') +
      '<circle r="' + outer + '" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="0.3"/>';
  }

  /* A chapter ring is a part, not a gap: its outside presses into the crystal seat and its
   * inside sets how much dial shows. What is printed on it follows the ring bought — a
   * minute track, a 05–60 scale, 24 hours, or plain steel. */
  function chapterSvg(ch, crR) {
    if (!ch) return '';
    var outer = Math.min(ch.od / 2, crR + 0.06);
    var inner = ch.inner / 2;
    if (outer <= inner) return '';
    var width = outer - inner;
    var rTxt = inner + width * 0.52;
    var ink = ch.ink || '#dfe4e8';
    var i, major;
    var s = '<g data-chapter="' + ch.scale + '">';
    s += ring(outer, inner, ch.face || 'url(#rehaut)');

    if (ch.scale === 'minutes' || ch.scale === '0560') {
      for (i = 0; i < 60; i++) {
        major = i % 5 === 0;
        s += '<line x1="0" y1="' + (-(outer - 0.1)) + '" x2="0" y2="' +
          (-(outer - 0.1 - (major ? Math.min(1.4, width * 0.5) : Math.min(0.72, width * 0.26)))) +
          '" transform="rotate(' + (i * 6) + ')" stroke="' + ink + '" stroke-opacity="' +
          (major ? '.95' : '.62') + '" stroke-width="' + (major ? '.22' : '.14') + '"/>';
      }
      if (ch.lumed) {
        if (ch.lumeStyle === 'circle') {
          /* A circle-style ring: 12 large circular pips with four small round dots between. */
          for (i = 0; i < 60; i++) {
            if (i % 5 === 0) {
              s += '<circle cx="0" cy="' + (-rTxt).toFixed(2) + '" r="' + Math.min(0.52, width * 0.3).toFixed(2) +
                '" fill="#cddcae" stroke="' + ink + '" stroke-opacity=".55" stroke-width=".12" transform="rotate(' + (i * 6) + ')"/>';
            } else {
              s += '<circle cx="0" cy="' + (-rTxt).toFixed(2) + '" r="' + Math.min(0.16, width * 0.085).toFixed(2) +
                '" fill="' + ink + '" opacity=".85" transform="rotate(' + (i * 6) + ')"/>';
            }
          }
        } else {
          for (i = 0; i < 12; i++) {
            s += '<circle cx="0" cy="' + (-(rTxt + width * 0.04)) + '" r="' + Math.min(0.42, width * 0.2) +
              '" fill="#cddcae" opacity=".9" transform="rotate(' + (i * 30) + ')"/>';
          }
        }
      }
    }

    if (ch.scale === '0560') {
      for (i = 1; i <= 12; i++) {
        s += '<g transform="rotate(' + (i * 30) + ')"><text y="' + (-rTxt) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + Math.min(2.05, width * 0.92).toFixed(2) +
          '" font-family="Arial Narrow, Liberation Sans Narrow, ui-sans-serif, system-ui" font-weight="700" fill="' + ink + '">' +
          (i === 12 ? '60' : (i * 5 < 10 ? '0' : '') + (i * 5)) + '</text></g>';
      }
    }

    if (ch.scale === '24h') {
      /* Three tall bars between each pair of even-hour numerals, with none under the numerals.
       * The middle bar is a little heavier. */
      var barOuter = outer - 0.10;
      for (i = 0; i < 48; i++) {
        if (i % 4 === 0) continue;
        major = i % 4 === 2;
        var barLen = Math.min(major ? 0.8 : 0.64, width * (major ? 0.82 : 0.68));
        s += '<line x1="0" y1="' + (-barOuter) + '" x2="0" y2="' +
          (-(barOuter - barLen)).toFixed(2) +
          '" transform="rotate(' + (i * 7.5) + ')" stroke="' + ink + '" stroke-opacity="' +
          (major ? '.95' : '.86') + '" stroke-width="' + (major ? '.2' : '.13') + '"/>';
      }
      for (i = 2; i <= 24; i += 2) {
        s += '<g transform="rotate(' + ((i % 24) * 15) + ')"><text y="' + (-rTxt) +
          '" transform="scale(.82 1)" text-anchor="middle" dominant-baseline="middle" font-size="' +
          Math.min(2.4, width * 1.12).toFixed(2) +
          '" font-family="Arial Narrow, Liberation Sans Narrow, ui-sans-serif, system-ui" font-weight="700" fill="' + ink + '">' + i + '</text></g>';
      }
    }

    /* Plain polished steel rings show a bright bevel on the outer edge and a dark seat inside. */
    if (ch.scale === 'plain') {
      s += '<circle r="' + (outer - 0.25).toFixed(2) + '" fill="none" stroke="#fff" stroke-opacity=".34" stroke-width=".2"/>';
      s += '<circle r="' + (inner + 0.22).toFixed(2) + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width=".16"/>';
    }

    s += '<circle r="' + outer + '" fill="none" stroke="#f4f7fa" stroke-opacity=".3" stroke-width="0.24"/>';
    s += '<circle r="' + inner + '" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="0.3"/>';
    return s + '</g>';
  }

  function dialSvg(dl) {
    if (!dl) return '<circle r="14" fill="#0b0e10"/>';
    return '<g data-dial="' + (dl.shape === 'square' ? 'square' : 'round') + '">' + dialFaceSvg(dl) + '</g>';
  }

  function bezelSvg(bz, cs, r, crR) {
    if (!cs) return '';
    var rIn = crR + 0.55;
    /* A fixed bezel is part of the case and stays when no insert is fitted. */
    if (!bz && cs.fixedBezel) bz = cs.fixedBezel;

    if (!bz) {
      var rIn2 = Math.max(rIn, r - 3.4);
      /* A bare case still shows a front ring, and that ring is cut from the case's own metal: a
       * plain frame left in steel put a bright silver band on a black PVD, titanium or rose gold
       * watch. It is painted like the body and the lugs so the whole case reads as one finish. */
      var frame = '<g data-frame="case" data-finish="' + (cs.finish || 'steel') + '">';
      if (cs.shape === 'square') {
        return frame + '<path fill-rule="evenodd" fill="' + casePaint(cs) + '" d="' +
          roundRectD(r - 0.45, (r - 0.45) * 0.26) + roundRectD(rIn2, rIn2 * 0.26) + '"/>' +
          '<path fill="none" stroke="#6b747d" stroke-opacity=".55" stroke-width="0.18" d="' +
          roundRectD(rIn2, rIn2 * 0.26) + '"/></g>';
      }
      return frame + ring(r - 0.45, rIn2, casePaint(cs)) +
        '<circle r="' + rIn2 + '" fill="none" stroke="#6b747d" stroke-opacity=".55" stroke-width="0.18"/></g>';
    }

    var rOut = bz.outer ? Math.min(bz.outer / 2, r - 0.4) : (r - 0.45);
    var rTxt = rOut - (rOut - rIn) * 0.52;
    var s = '';
    var i;

    /* a sloped insert rises towards the glass, so its outer edge gets a bevel highlight */
    if (bz.profile === 'slope' && bz.scale !== 'none') {
      s += ring(rOut, rOut - 0.95, 'url(#steelRing)');
      s += '<circle r="' + (rOut - 0.95) + '" fill="none" stroke="#0a0c0f" stroke-opacity=".4" stroke-width="0.16"/>';
    }

    if (bz.coin) {
      s += ring(rOut, rIn, 'url(#steel)');
      for (var c = 0; c < 60; c++) {
        s += '<line x1="0" y1="' + (-(rOut - 0.1)) + '" x2="0" y2="' + (-(rOut - 1.1)) + '" transform="rotate(' + (c * 6) + ')" stroke="#5f6872" stroke-opacity=".5" stroke-width="0.28"/>';
      }
    } else if (bz.scale === 'gmtcity') {
      var cities = ['LON', 'PAR', 'CAI', 'MOW', 'DXB', 'KHI', 'DAC', 'BKK', 'PEK', 'TYO',
        'SYD', 'NOU', 'WLG', 'PPG', 'HNL', 'ANC', 'LAX', 'DEN', 'MEX', 'NYC', 'YHZ', 'RIO', 'FEN', 'RAI'];
      var bandW = rOut - rIn;
      var cityR = rOut - bandW * 0.30;
      var numR = rIn + bandW * 0.29;
      var cityFs = Math.min(1.18, bandW * 0.40);
      var numFs = Math.min(0.92, bandW * 0.31);
      var cityInk = bz.accent || '#eef2f6';
      var numInk = bz.numInk || '#d9c690';
      s += ring(rOut, rIn, bz.face || '#0b0e12');
      cities.forEach(function (name, ci) {
        s += '<g transform="rotate(' + (ci * 15) + ')"><text y="' + (-cityR).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + cityFs.toFixed(2) +
          '" font-family="ui-sans-serif,system-ui" font-weight="600" fill="' + cityInk + '">' + name + '</text></g>';
        if (ci === 0) {
          var tBase = rIn + bandW * 0.56;
          var tApex = rIn + bandW * 0.20;
          var tHalf = bandW * 0.27;
          s += '<polygon points="' + (-tHalf).toFixed(2) + ',' + (-tBase).toFixed(2) + ' ' +
            tHalf.toFixed(2) + ',' + (-tBase).toFixed(2) + ' 0,' + (-tApex).toFixed(2) +
            '" fill="' + cityInk + '"/>';
        } else {
          s += '<g transform="rotate(' + (ci * 15) + ')"><text y="' + (-numR).toFixed(2) +
            '" text-anchor="middle" dominant-baseline="middle" font-size="' + numFs.toFixed(2) +
            '" font-family="ui-sans-serif,system-ui" font-weight="600" fill="' + numInk + '">' + ci + '</text></g>';
        }
      });
    } else if (bz.scale === 'gmt24') {
      var g24Band = rOut - rIn;
      var g24Ink = bz.ink || '#261c10';
      s += ring(rOut, rIn, bz.face || casePaint(cs));
      s += '<circle r="' + (rOut - 0.5).toFixed(2) + '" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".3"/>';
      for (i = 2; i <= 24; i += 2) {
        s += '<g transform="rotate(' + ((i % 24) * 15) + ')"><text y="' + (-(rIn + g24Band * 0.5)).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + Math.min(2.15, g24Band * 0.62).toFixed(2) +
          '" font-family="ui-sans-serif,system-ui" font-weight="600" fill="' + g24Ink + '">' + i + '</text></g>';
      }
      for (i = 1; i < 24; i += 2) {
        var g24Base = rOut - g24Band * 0.16;
        var g24Apex = rOut - g24Band * 0.52;
        var g24Half = g24Band * 0.13;
        s += '<g transform="rotate(' + (i * 15) + ')"><polygon points="' + (-g24Half).toFixed(2) + ',' + (-g24Base).toFixed(2) + ' ' +
          g24Half.toFixed(2) + ',' + (-g24Base).toFixed(2) + ' 0,' + (-g24Apex).toFixed(2) +
          '" fill="' + g24Ink + '"/></g>';
      }
    } else if (bz.scale === 'tachymetre') {
      var tBand = rOut - rIn;
      var tInk = bz.ink || '#1c2024';
      var tNumR = rIn + tBand * 0.64;
      var tTickOut = rIn + tBand * 0.40;
      var tTickIn = rIn + tBand * 0.15;
      var tDotR = rIn + tBand * 0.23;
      s += ring(rOut, rIn, bz.face || casePaint(cs));
      s += '<circle r="' + rIn.toFixed(2) + '" fill="none" stroke="#000" stroke-opacity=".28" stroke-width=".28"/>';
      var tachTick = function (n, long) {
        var deg = 21600 / n;
        return '<line x1="0" y1="' + (-tTickIn).toFixed(2) + '" x2="0" y2="' + (-(long ? tTickOut : tTickOut - 0.15)).toFixed(2) +
          '" transform="rotate(' + deg.toFixed(2) + ')" stroke="' + tInk + '" stroke-width=".12" stroke-linecap="round"/>';
      };
      for (i = 61; i < 100; i++) {
        if (i % 5 !== 0) s += tachTick(i, true);
      }
      for (i = 105; i <= 135; i += 10) s += tachTick(i, true);
      var tNums = [60, 65, 70, 75, 80, 85, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200,
        220, 240, 260, 300, 350, 400, 500];
      var tNumFs = Math.min(1.35, tBand * 0.34);
      tNums.forEach(function (n) {
        var deg = 21600 / n;
        s += '<g transform="rotate(' + deg.toFixed(2) + ')">' +
          '<circle cy="' + (-tDotR).toFixed(2) + '" r=".16" fill="' + tInk + '"/>' +
          '<text y="' + (-tNumR).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' + tNumFs.toFixed(2) +
          '" font-family="Arial Narrow, Liberation Sans Narrow, ui-sans-serif, system-ui" font-weight="600" fill="' + tInk + '">' + n + '</text></g>';
      });
      var tLabel = bz.label || 'TACHYMÈTRE';
      var tLabelR = rIn + tBand * 0.74;
      var tLabelFs = Math.min(0.95, tBand * 0.29);
      var tL0 = 8, tL1 = 35;
      for (i = 0; i < tLabel.length; i++) {
        var tAng = tLabel.length > 1 ? tL0 + (tL1 - tL0) * i / (tLabel.length - 1) : (tL0 + tL1) / 2;
        s += '<g transform="rotate(' + tAng.toFixed(2) + ')"><text y="' + (-tLabelR).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + tLabelFs.toFixed(2) +
          '" font-family="ui-sans-serif,system-ui" font-weight="700" fill="' + tInk + '">' + tLabel[i] + '</text></g>';
      }
    } else if (bz.scale === 'hydro') {
      var hyBand = rOut - rIn;
      var hyInk = bz.accent || '#f2f4f6';
      var hyLume = bz.lume || '#d8e6b8';
      s += ring(rOut, rIn, bz.face || '#0b0e12');
      s += '<circle r="' + rIn.toFixed(2) + '" fill="none" stroke="#000" stroke-opacity=".3" stroke-width=".24"/>';
      var hyDotR = rOut - hyBand * 0.19;
      for (i = 0; i < 60; i++) {
        if (i % 5 === 0) {
          s += '<line x1="0" y1="' + (-(rOut - 0.3)).toFixed(2) + '" x2="0" y2="' + (-(rOut - 0.3 - Math.min(0.85, hyBand * 0.26))).toFixed(2) +
            '" transform="rotate(' + (i * 6) + ')" stroke="' + hyInk + '" stroke-width=".16"/>';
        } else {
          s += '<circle cx="0" cy="' + (-hyDotR).toFixed(2) + '" r="' + Math.min(0.23, hyBand * 0.075).toFixed(2) +
            '" transform="rotate(' + (i * 6) + ')" fill="' + hyInk + '"/>';
        }
      }
      [15, 30, 45].forEach(function (n) {
        s += '<g transform="rotate(' + (n * 6) + ')"><text y="' + (-(rIn + hyBand * 0.46)).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + Math.min(3.05, hyBand * 1.02).toFixed(2) +
          '" font-family="Arial Narrow, Liberation Sans Narrow, ui-sans-serif, system-ui" font-weight="700" fill="' + hyInk + '">' + n + '</text></g>';
      });
      var hyTriH = Math.min(2.1, hyBand * 0.70), hyTriW = Math.min(1.75, hyBand * 0.58);
      var hyTriBase = rOut - Math.min(0.3, hyBand * 0.10);
      s += '<polygon points="' + (-hyTriW).toFixed(2) + ',' + (-hyTriBase).toFixed(2) + ' ' +
        hyTriW.toFixed(2) + ',' + (-hyTriBase).toFixed(2) + ' 0,' + (-(hyTriBase - hyTriH)).toFixed(2) +
        '" fill="' + hyInk + '" stroke="#151a20" stroke-opacity=".35" stroke-width=".1"/>';
      s += '<circle cy="' + (-(hyTriBase - hyTriH * 0.42)).toFixed(2) + '" r="' +
        Math.min(0.55, hyTriH * 0.29).toFixed(2) + '" fill="' + hyLume + '" stroke="#151a20" stroke-opacity=".5" stroke-width=".12"/>';
    } else if (bz.scale === 'gmt') {
      var gmtBand = rOut - rIn;
      var gmtInk = bz.accent || '#f0f2f4';
      var gmtLume = bz.lume || '#d8e6b8';
      s += halfRing(rOut, rIn, bz.face2 || '#7a1f1c', 'top');
      s += halfRing(rOut, rIn, bz.face || '#0b0e12', 'bottom');
      if (bz.gmtSheen) s += ring(rOut, rIn, 'url(#bezelCeramicGloss)');
      if (bz.gmtDots) {
        /* Odd hours are round dots set toward the inner edge, with no radial ticks. */
        for (i = 1; i < 24; i += 2) {
          s += '<circle cx="0" cy="' + (-(rIn + gmtBand * 0.30)).toFixed(2) + '" r="' +
            Math.min(0.38, gmtBand * 0.125).toFixed(2) + '" transform="rotate(' + (i * 15) + ')" fill="' + gmtInk + '"/>';
        }
      } else {
        for (i = 1; i < 24; i++) {
          var gm = i % 2 === 0;
          s += '<line x1="0" y1="' + (-(rOut - 0.45)) + '" x2="0" y2="' + (-(rOut - 0.45 - (gm ? 1.9 : 1.05))) + '" transform="rotate(' + (i * 15) + ')" stroke="' + gmtInk + '" stroke-opacity="' + (gm ? '.95' : '.5') + '" stroke-width="' + (gm ? '.26' : '.14') + '"/>';
        }
      }
      for (i = 2; i <= 22; i += 2) {
        var gmtFs = bz.gmtBold ? Math.min(2.85, gmtBand * 0.96) : Math.min(1.98, gmtBand * 0.66);
        var gmtFw = bz.gmtBold ? '700' : '600';
        var gmtFam = bz.gmtBold ? 'Arial, Liberation Sans, ui-sans-serif, system-ui' : 'ui-sans-serif,system-ui';
        s += '<g transform="rotate(' + (((i % 24) * 15)) + ')"><text y="' + (-rTxt) + '" text-anchor="middle" dominant-baseline="middle" font-size="' + gmtFs.toFixed(2) + '" font-family="' + gmtFam + '" font-weight="' + gmtFw + '" fill="' + gmtInk + '">' + i + '</text></g>';
      }
      var gmTriH = bz.gmtBold ? Math.min(2.2, gmtBand * 0.74) : Math.min(2.0, gmtBand * 0.68);
      var gmTriW = bz.gmtBold ? Math.min(1.78, gmtBand * 0.60) : Math.min(1.65, gmtBand * 0.56);
      var gmTriBase = rOut - Math.min(0.32, gmtBand * 0.11);
      var gmTriApex = gmTriBase - gmTriH;
      s += '<polygon points="' + (-gmTriW).toFixed(2) + ',' + (-gmTriBase).toFixed(2) + ' ' +
        gmTriW.toFixed(2) + ',' + (-gmTriBase).toFixed(2) + ' 0,' + (-gmTriApex).toFixed(2) +
        '" fill="' + gmtInk + '" stroke="#151a20" stroke-opacity=".35" stroke-width=".1"/>';
      if (bz.gmtTriLume) {
        /* Lume-filled triangle: a pale inset triangle inside a solid white border. */
        var gmCy = -(2 * gmTriBase + gmTriApex) / 3;
        var gmS = 0.58;
        var gmPts = [[-gmTriW, -gmTriBase], [gmTriW, -gmTriBase], [0, -gmTriApex]].map(function (pt) {
          return [(pt[0] * gmS).toFixed(2), (gmCy + (pt[1] - gmCy) * gmS).toFixed(2)].join(',');
        }).join(' ');
        s += '<polygon points="' + gmPts + '" fill="' + gmtLume + '"/>';
      }
      if (bz.pip !== false) {
        s += '<circle cy="' + (-(gmTriBase - gmTriH * 0.42)).toFixed(2) + '" r="' +
          Math.min(0.54, gmTriH * 0.29).toFixed(2) + '" fill="' + gmtLume + '" stroke="#151a20" stroke-opacity=".5" stroke-width=".12"/>';
      }
    } else if (bz.scale === 'tach' || bz.scale === 'tachymetre') {
      s += ring(rOut, rIn, bz.face || '#c7ced6');
      for (i = 0; i < 60; i++) {
        var tm = i % 5 === 0;
        s += '<line x1="0" y1="' + (-(rOut - 0.4)) + '" x2="0" y2="' + (-(rOut - 0.4 - (tm ? 1.4 : 0.7))) + '" transform="rotate(' + (i * 6) + ')" stroke="' + (bz.accent || '#22262b') + '" stroke-opacity="' + (tm ? '.7' : '.35') + '" stroke-width="' + (tm ? '.2' : '.1') + '"/>';
      }
      // a real tachymeter is laid out by time, not by even angles: 3600/n seconds
      [400, 300, 240, 200, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80, 75, 70, 65, 60].forEach(function (n) {
        var deg = 21600 / n;
        s += '<g transform="rotate(' + deg + ')"><text y="' + (-(rOut - (rOut - rIn) * 0.42)) + '" text-anchor="middle" dominant-baseline="middle" font-size="1.42" font-family="ui-sans-serif,system-ui" fill="' + (bz.accent || '#22262b') + '">' + n + '</text></g>';
      });
    } else {
      s += ring(rOut, rIn, bz.face || '#0b0e12');
      var dvInk = bz.accent || '#e8ebe6';
      var dvLume = bz.lume || '#d8e6b8';
      var dvBand = rOut - rIn;
      var tickTop = rOut - Math.min(1.15, dvBand * 0.40);
      var tickLen = Math.min(0.78, dvBand * 0.27);
      for (i = 1; i < 15; i++) {
        if (i % 5 === 0) continue;
        s += '<line x1="0" y1="' + (-tickTop).toFixed(2) + '" x2="0" y2="' + (-(tickTop - tickLen)).toFixed(2) +
          '" transform="rotate(' + (i * 6) + ')" stroke="' + dvInk + '" stroke-opacity=".92" stroke-width=".16"/>';
      }
      [5, 15, 25, 35, 45, 55].forEach(function (min) {
        var bw = Math.min(1.0, dvBand * 0.34);
        var bh = Math.min(1.85, dvBand * 0.66);
        var by = -(rOut - Math.min(0.64, dvBand * 0.22));
        s += '<g transform="rotate(' + (min * 6) + ')">' +
          '<rect x="' + (-bw / 2).toFixed(2) + '" y="' + by.toFixed(2) + '" width="' + bw.toFixed(2) +
          '" height="' + bh.toFixed(2) + '" rx=".16" fill="' + dvInk + '" stroke="#151a20" stroke-opacity=".4" stroke-width=".1"/>' +
          (bz.pip === false ? '' : '<rect x="' + (-bw / 2 + 0.22).toFixed(2) + '" y="' + (by + 0.28).toFixed(2) +
            '" width="' + (bw - 0.44).toFixed(2) + '" height="' + (bh - 0.56).toFixed(2) + '" rx=".11" fill="' + dvLume + '"/>') +
          '</g>';
      });
      [10, 20, 30, 40, 50].forEach(function (n) {
        s += '<g transform="rotate(' + (n * 6) + ')"><text y="' + (-rTxt).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + Math.min(2.25, dvBand * 0.78).toFixed(2) +
          '" font-family="ui-sans-serif,system-ui" font-weight="600" fill="' + dvInk + '">' + n + '</text></g>';
      });
      var triH = Math.min(2.0, dvBand * 0.68);
      var triW = Math.min(1.65, dvBand * 0.56);
      var triBase = rOut - Math.min(0.32, dvBand * 0.11);
      s += '<polygon points="' + (-triW).toFixed(2) + ',' + (-triBase).toFixed(2) + ' ' +
        triW.toFixed(2) + ',' + (-triBase).toFixed(2) + ' 0,' + (-(triBase - triH)).toFixed(2) +
        '" fill="' + dvInk + '" stroke="#151a20" stroke-opacity=".35" stroke-width=".1"/>';
      if (bz.pip !== false) {
        s += '<circle cy="' + (-(triBase - triH * 0.42)).toFixed(2) + '" r="' +
          Math.min(0.54, triH * 0.29).toFixed(2) + '" fill="' + dvLume +
          '" stroke="#151a20" stroke-opacity=".5" stroke-width=".12"/>';
      }
    }
    s += '<circle r="' + rOut + '" fill="none" stroke="#f4f7fa" stroke-opacity=".3" stroke-width="0.26"/>';
    if (bz.scale === 'gmt') {
      s += '<line x1="' + (-rOut) + '" y1="0" x2="' + (-rIn) + '" y2="0" stroke="#000" stroke-opacity=".55" stroke-width=".5"/>';
      s += '<line x1="' + rIn + '" y1="0" x2="' + rOut + '" y2="0" stroke="#000" stroke-opacity=".55" stroke-width=".5"/>';
    }
    return s;
  }

  function glassSvg(cr, crR, cs) {
    var style = cr ? cr.style : 'flat';
    var square = !!cs && cs.shape === 'square';
    var s = square
      ? '<path d="' + roundRectD(crR, crR * 0.24) + '" fill="url(#glass)" stroke="rgba(255,255,255,.3)" stroke-width="' + (style === 'domed' ? '.45' : '.18') + '"/>'
      : '<circle r="' + crR + '" fill="url(#glass)" stroke="rgba(255,255,255,.3)" stroke-width="' + (style === 'domed' ? '.45' : '.18') + '"/>';
    var sxp = -crR * 0.3, syp = -crR * 0.42;
    s += '<ellipse cx="' + sxp + '" cy="' + syp + '" rx="' + (crR * 0.6) + '" ry="' + (crR * 0.3) + '" fill="url(#sheen)" opacity=".3" transform="rotate(-28 ' + sxp + ' ' + syp + ')"/>';
    if (style === 'domed' || style === 'box') {
      var inner = crR - 0.6;
      s += square
        ? '<path d="' + roundRectD(inner, inner * 0.24) + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="0.3"/>'
        : '<circle r="' + inner + '" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="0.3"/>';
    }
    return s;
  }

  /* Bliger hand sets draw their own shapes: the product photos show lancet, snowflake,
   * spade, wheel and skeleton hands, not one generic blade per style. `role` is 'h' or 'm'
   * because a set's hour and minute hands are different shapes. */
  function handShape(len, style, color, k, role, lumeHex, part) {
    var w = 1.9 * k, lume = lumeHex || '#cfd6b2', glow = lumeHex || '';
    var s = '<g stroke="#1b2229" stroke-opacity=".55" stroke-width=".18" stroke-linejoin="round">';
    function poly(pts) {
      return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ');
    }
    if (style === 'blg-8215') {
      /* Bliger 8215 set on the sheet photo (bliger-review/11-hands-8215.jpg): each hand has
       * an open ring base at the pivot; the hour hand has a neck with a lume bar and a faceted
       * gem head with a pointed tip, the minute hand is a straight spear with a wide lume slot,
       * and the seconds hand has a lume disc and a ball tail. Sizes in mm from the photo, on
       * the 12.2 mm minute hand (96.5 px, 7.91 px/mm). */
      var si = role === 'h' ? len / 7.8 : len / 12.2;
      var side = function (pts) {
        return pts.concat(pts.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
      };
      var mm = function (pts) { return pts.map(function (p) { return [p[0], p[1] * si]; }); };
      if (role === 'h') {
        /* Neck with a lume bar, a round gem head (cube-corner lume faces: top face and two
         * sides, split by three ribs) and a triangle tip over the head's top. Photo: head
         * circle 3.28 mm across, centre 5.05 mm from the pivot, outline 0.32 mm thick. */
        s += '<polygon points="' + poly(mm([[-0.77, 0], [-0.77, -3.70], [0.77, -3.70], [0.77, 0]])) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<rect x="-0.38" y="' + (-3.50 * si).toFixed(2) + '" width="0.76" height="' + (1.90 * si).toFixed(2) + '" fill="' + glow + '"/>';
        }
        s += '<circle cy="' + (-5.05 * si).toFixed(2) + '" r="' + (1.64 * si).toFixed(2) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<circle cy="' + (-5.05 * si).toFixed(2) + '" r="' + (1.32 * si).toFixed(2) + '" fill="' + glow + '"/>';
        }
        [[-1.25, -5.60], [1.25, -5.60], [0, -3.68]].forEach(function (e) {
          s += '<line x1="0" y1="' + (-5.12 * si).toFixed(2) + '" x2="' + (e[0] * si).toFixed(2) + '" y2="' + (e[1] * si).toFixed(2) +
            '" stroke="' + color + '" stroke-width="0.26" stroke-linecap="round"/>';
        });
        s += '<polygon points="' + poly(mm([[0, -7.80], [-0.80, -6.42], [0.80, -6.42]])) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<polygon points="' + poly(mm([[0, -7.15], [-0.32, -6.55], [0.32, -6.55]])) + '" fill="' + glow + '"/>';
        }
        s += '<circle r="1.10" fill="none" stroke="' + color + '" stroke-width="0.68"/>';
      } else {
        s += '<polygon points="' + poly(mm(side([[0.62, 0], [0.78, -2.10], [0.78, -9.95], [0, -12.20]]))) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<rect x="-0.44" y="' + (-9.70 * si).toFixed(2) + '" width="0.88" height="' + (7.40 * si).toFixed(2) +
            '" rx="0.05" fill="' + glow + '"/>';
        }
        s += '<circle r="0.68" fill="none" stroke="' + color + '" stroke-width="0.36"/>';
      }
    } else if (style === 'blg-snow') {
      /* Bliger NH35 snowflake set on the sheet photo (bliger-review/12-hands-nh35.jpg): each hand
       * has an open ring base at the pivot; the hour hand is an angular spade with a flat top tab
       * and a lume bar down the stem, the minute hand is a straight blade with a pointed tip and a
       * long lume slot. Sizes in mm from the photo: hour 8.05 px/mm, minute 8.13 px/mm. */
      /* The NH34 GMT sets paint the hour and minute ring bases in the accent colour
       * (photos/h_bliger_nh34_snow_orange.jpg); the NH35 sets keep the hand colour.
       * ringColor overrides the accent for the ring bases (h_bliger_nh34_snow_green:
       * black rings, dark green GMT hand). */
      var snowRing = (part && part.bores && part.bores.gmt) ? (part.ringColor || part.gmtColor || color) : color;
      var snc = role === 'h' ? len / 8.2 : len / 12.0;
      var snmm = function (pts) { return pts.map(function (p) { return [p[0], p[1] * snc]; }); };
      var snSide = function (pts) {
        return pts.concat(pts.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
      };
      if (role === 'h') {
        /* Spade: top tab half 0.77 mm, diamond widest 2.11 mm at 5.90 mm from the pivot, stem half
         * 0.75 mm, lume 0.43 mm wide at the tab and down the stem and 1.65 mm wide in the diamond;
         * ring base 1.10 mm across the outside with a 0.40 mm wall. */
        s += '<polygon points="' + poly(snmm(snSide([[-0.75, -0.70], [-0.75, -4.66], [-2.11, -5.90],
          [-0.77, -7.45], [-0.77, -8.20]]))) + '" fill="' + color + '"/>';
        s += '<polygon points="' + poly(snmm([[-0.43, -7.83], [0.43, -7.83], [1.65, -5.90], [0.43, -4.66],
          [0.43, -1.74], [-0.43, -1.74], [-0.43, -4.66], [-1.65, -5.90]])) + '" fill="' + lume + '"/>';
        s += '<circle r="' + (0.90 * snc).toFixed(2) + '" fill="none" stroke="' + snowRing +
          '" stroke-width="' + (0.40 * snc).toFixed(2) + '"/>';
      } else {
        /* Straight blade: tip at the full length, bevel 0.62 mm deep to the 0.62 mm half width, lume
         * slot 0.31 mm half wide from 1.66 mm above the pivot to the bevel; ring base 0.90 mm
         * across the outside with a 0.48 mm wall. */
        s += '<polygon points="' + poly(snmm(snSide([[-0.62, -0.50], [-0.62, -11.38], [0, -12.0]]))) +
          '" fill="' + color + '"/>';
        s += '<rect x="' + (-0.31 * snc).toFixed(2) + '" y="' + (-11.38 * snc).toFixed(2) + '" width="' +
          (0.62 * snc).toFixed(2) + '" height="' + (9.72 * snc).toFixed(2) + '" fill="' + lume + '"/>';
        s += '<circle r="' + (0.66 * snc).toFixed(2) + '" fill="none" stroke="' + snowRing +
          '" stroke-width="' + (0.48 * snc).toFixed(2) + '"/>';
      }
    } else if (style === 'blg-lancet') {
      /* Bliger NH35 baton (lancet) set on the sheet photo (bliger-review/12-hands-nh35.jpg):
       * a leaf blade widest at the pivot with a round bore hole at the pivot and a short point
       * behind it; no lume. Sizes in mm from the photo on the 12.5 mm minute hand (123 px,
       * 9.87 px/mm): hour widest 2.30 mm at the pivot with a 1.16 mm hole and a 2.50 mm tail
       * point; minute widest 1.94 mm with a 0.62 mm hole and a 2.45 mm tail point. */
      var lc = role === 'h' ? len / 8.0 : len / 12.5;
      var lgSide = role === 'h' ? [
        [0.00, 2.50], [0.40, 2.20], [0.47, 2.00], [0.63, 1.60], [0.81, 1.20], [0.97, 0.80],
        [1.10, 0.40], [1.15, 0.00], [1.08, -0.50], [1.03, -1.00], [0.98, -1.50], [0.92, -2.00],
        [0.85, -2.50], [0.75, -3.00], [0.70, -3.50], [0.64, -4.00], [0.57, -4.50], [0.51, -5.00],
        [0.45, -5.50], [0.39, -6.00], [0.35, -6.50], [0.30, -7.00], [0.24, -7.50], [0.15, -7.85]
      ] : [
        [0.00, 2.45], [0.31, 2.20], [0.42, 1.80], [0.49, 1.40], [0.58, 1.10], [0.67, 0.80],
        [0.80, 0.45], [0.90, 0.20], [0.97, 0.00], [0.94, -0.50], [0.90, -1.00], [0.85, -1.50],
        [0.80, -2.00], [0.77, -2.50], [0.73, -3.00], [0.69, -3.50], [0.65, -4.00], [0.62, -4.50],
        [0.58, -5.00], [0.53, -5.50], [0.48, -6.00], [0.45, -6.50], [0.42, -7.00], [0.39, -7.50],
        [0.36, -8.00], [0.34, -8.50], [0.31, -9.00], [0.29, -9.50], [0.27, -10.00], [0.24, -10.50],
        [0.21, -11.00], [0.17, -11.50], [0.11, -12.00], [0.06, -12.30]
      ];
      var lgHalf = lgSide.map(function (p) { return [p[0] * lc, p[1] * lc]; });
      var lgOut = lgHalf.concat([[0, -len]].concat(lgHalf.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; })));
      s += '<polygon points="' + poly(lgOut) + '" fill="' + color + '"/>';
      s += '<polygon points="' + poly(lgHalf.concat([[0, -len]])) + '" fill="#000" opacity=".14"/>';
      s += '<circle r="' + ((role === 'h' ? 0.58 : 0.31) * lc).toFixed(2) + '" fill="#15191e" stroke="#000" stroke-opacity=".35" stroke-width=".1"/>';
    } else if (style === 'blg-ronda') {
      /* Bliger Ronda 515.24H GMT set on the product photo (photos/h_bliger_ronda_gmt.jpg,
       * 9.38 px/mm from the 3.20 mm GMT ring, 30 px):
       *   hour (8.30 mm): open hub ring 2.65 mm across with a 1.67 mm bore, a neck window
       *     1.36 mm across with a 0.82 mm opening, a Mercedes wheel 3.29 mm across with a
       *     2.71 mm hole at 5.20 mm and three spokes (one back toward the pivot, two at
       *     56 degrees toward the tip), and a triangle tip frame 1.50 mm across at
       *     6.86..8.30 mm;
       *   minute (12.80 mm): open hub ring 2.13 mm across with a 1.07 mm bore, a shoulder,
       *     a straight blade 1.44 mm across with a 0.86 mm slot up to 9.90 mm, then a
       *     pointed tip. The photo shows every opening as a hole (the grey sheet shows
       *     through), so the openings stay open. Sizes scale with the hand length. */
      if (role === 'h') {
        var hs = len / 8.30;
        var hp = function (pts) {
          return pts.map(function (p) { return [(p[0] * hs).toFixed(2), (p[1] * hs).toFixed(2)]; }).join(' ');
        };
        /* The skeleton hand is all strokes, so each bar carries its own dark outline; the
         * group stroke only paints filled shapes, which is how the minute blade gets one. */
        var hBar = function (tag, attrs, w) {
          return '<' + tag + ' ' + attrs + ' fill="none" stroke="#1b2229" stroke-opacity=".55" stroke-width="' +
            (w + 0.18).toFixed(2) + '"/>' +
            '<' + tag + ' ' + attrs + ' fill="none" stroke="' + color + '" stroke-width="' + w.toFixed(2) + '"/>';
        };
        s += hBar('path', 'd="M' + (-0.545 * hs).toFixed(2) + ' ' + (-1.15 * hs).toFixed(2) +
          ' L' + (-0.545 * hs).toFixed(2) + ' ' + (-3.80 * hs).toFixed(2) +
          ' L' + (0.545 * hs).toFixed(2) + ' ' + (-3.80 * hs).toFixed(2) +
          ' L' + (0.545 * hs).toFixed(2) + ' ' + (-1.15 * hs).toFixed(2) + '"', 0.27 * hs);
        s += hBar('circle', 'r="' + (1.08 * hs).toFixed(2) + '"', 0.49 * hs);
        var hwCy = -5.20 * hs;
        s += hBar('circle', 'cy="' + hwCy.toFixed(2) + '" r="' + (1.50 * hs).toFixed(2) + '"', 0.29 * hs);
        [[0, 1], [0.83, -0.56], [-0.83, -0.56]].forEach(function (d) {
          s += hBar('line', 'x1="0" y1="' + hwCy.toFixed(2) + '" x2="' + (d[0] * 1.50 * hs).toFixed(2) + '" y2="' +
            (hwCy + d[1] * 1.50 * hs).toFixed(2) + '"', 0.30 * hs);
        });
        s += hBar('polygon', 'points="' + hp([[0, -len + 0.14 * hs], [0.75, -6.86], [-0.75, -6.86]]) +
          '" stroke-linejoin="round"', 0.27 * hs);
      } else {
        var ms = len / 12.80;
        var mp = function (pts) {
          return pts.map(function (p) { return [(p[0] * ms).toFixed(2), (p[1] * ms).toFixed(2)]; }).join(' ');
        };
        s += '<circle r="' + (0.80 * ms).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (0.53 * ms).toFixed(2) + '"/>';
        s += '<polygon points="' + mp([[-0.24, 0.95], [-0.24, 0.30], [0.24, 0.30], [0.24, 0.95]]) + '" fill="' + color + '"/>';
        s += '<polygon points="' + mp([[-0.42, -0.95], [-0.55, -1.45], [-0.72, -2.20], [0.72, -2.20],
          [0.55, -1.45], [0.42, -0.95]]) + '" fill="' + color + '"/>';
        s += '<rect x="' + (-0.72 * ms).toFixed(2) + '" y="' + (-9.90 * ms).toFixed(2) + '" width="' + (0.29 * ms).toFixed(2) +
          '" height="' + (7.70 * ms).toFixed(2) + '" fill="' + color + '"/>';
        s += '<rect x="' + (0.43 * ms).toFixed(2) + '" y="' + (-9.90 * ms).toFixed(2) + '" width="' + (0.29 * ms).toFixed(2) +
          '" height="' + (7.70 * ms).toFixed(2) + '" fill="' + color + '"/>';
        s += '<polygon points="' + mp([[-0.72, -9.90], [0, -12.80], [0.72, -9.90]]) + '" fill="' + color + '"/>';
      }
    } else if (style === 'blg-chrono') {
      var cb = part && part.chronoBaton && part.chronoBaton[role] ? part.chronoBaton[role] : null;
      if (cb && cb.slots) {
        /* Photo slot baton for the Bliger VK63 silver lollipop set: a gently tapering straight
         * blade with a bevel point, a flat tail behind the pivot and two dark slots on the
         * centreline (one long inner slot and a short tip slot). `baseW` and `tipW` are blade
         * widths at the hub and at the bevel start; `slots` lists distance ranges in mm. */
        var csbHalf = Number(cb.baseW) / 2, csbTip = Number(cb.tipW) / 2;
        var csbBevel = Number(cb.bevel), csbTail = Number(cb.tail || 0);
        var csbTailHalf = Number(cb.tailW || cb.baseW) / 2;
        s += '<polygon points="' + poly([
          [-csbTailHalf, csbTail], [csbTailHalf, csbTail], [csbTailHalf, 0], [csbHalf, 0],
          [csbTip, -(len - csbBevel)], [0, -len], [-csbTip, -(len - csbBevel)], [-csbHalf, 0], [-csbTailHalf, 0]
        ]) + '" fill="' + color + '"/>';
        (cb.slots || []).forEach(function (sl) {
          var slHalf = Number(sl.w) / 2;
          s += '<polygon points="' + poly([[-slHalf, -Number(sl.from)], [slHalf, -Number(sl.from)],
            [slHalf, -Number(sl.to)], [-slHalf, -Number(sl.to)]]) + '" fill="' + (cb.slotFill || '#423a30') +
            '" stroke="none"/>';
        });
      } else if (cb && cb.plain) {
        /* Straight photo baton with a square tip and a flat tail behind the pivot
         * (h_chrono_baton_black): the blade runs from the tail end to the tip, and the ring
         * hub sits at the pivot. `tail` is the length behind the pivot in mm, so the tip is
         * at -(len - tail). */
        var cpHalf = Number(cb.bladeW) / 2, cpHole = Number(cb.holeR);
        var cpTail = Number(cb.tail || 0), cpTip = -len + cpTail;
        s += '<polygon points="' + poly([[-cpHalf, cpTail], [cpHalf, cpTail], [cpHalf, cpTip], [-cpHalf, cpTip]]) +
          '" fill="' + color + '"/>';
        if (cb.lume && glow) {
          var cpl = cb.lume, cplHalf = Number(cpl.w) / 2;
          s += '<polygon points="' + poly([[-cplHalf, -Number(cpl.from)], [cplHalf, -Number(cpl.from)],
            [cplHalf, -Number(cpl.to)], [-cplHalf, -Number(cpl.to)]]) + '" fill="' + glow + '" stroke="none"/>';
        }
        s += '<circle r="' + ((Number(cb.ringR) + cpHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (Number(cb.ringR) - cpHole).toFixed(2) + '" stroke-opacity="1"/>';
      } else if (cb) {
        /* Photo baton for the VK63 chrono set: an open ring hub, a short neck, a flat blade
         * ending in a bevel tip, and a flat lume inlay on the blade (h_chrono_baton_white). */
        var cbRing = Number(cb.ringR), cbHole = Number(cb.holeR);
        var cbNeck = Number(cb.neckW) / 2, cbBlade = Number(cb.bladeW) / 2;
        var cbNeckTo = Number(cb.neckTo), cbBevel = -len + Number(cb.bevel);
        s += '<polygon points="' + poly([
          [-cbNeck, -(cbRing - 0.2)], [-cbNeck, -cbNeckTo], [-cbBlade, -cbNeckTo - 0.12], [-cbBlade, cbBevel],
          [0, -len], [cbBlade, cbBevel], [cbBlade, -cbNeckTo - 0.12], [cbNeck, -cbNeckTo], [cbNeck, -(cbRing - 0.2)]
        ]) + '" fill="' + color + '"/>';
        if (cb.lume && glow) {
          var cl = cb.lume, clHalf = Number(cl.w) / 2;
          var clFrom = -Number(cl.from), clTo = -Number(cl.to);
          s += '<polygon points="' + poly([[-clHalf, clFrom], [-clHalf, clTo + 0.5], [0, clTo], [clHalf, clTo + 0.5], [clHalf, clFrom]]) +
            '" fill="' + glow + '" stroke="none"/>';
        }
        s += '<circle r="' + ((cbRing + cbHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (cbRing - cbHole).toFixed(2) + '" stroke-opacity="1"/>';
      } else {
      var hwC = 0.95 * k, bC = role === 'h' ? 0.34 * k : 0.3 * k;
      var outerC = 'M' + (-bC).toFixed(2) + ' 1.2 L' + (-bC).toFixed(2) + ' ' + (-len * 0.09).toFixed(2) +
        ' L' + (-hwC).toFixed(2) + ' ' + (-len * 0.22).toFixed(2) + ' L' + (-hwC).toFixed(2) + ' ' + (-len * 0.82).toFixed(2) +
        ' L0 ' + (-len).toFixed(2) + ' L' + hwC.toFixed(2) + ' ' + (-len * 0.82).toFixed(2) +
        ' L' + hwC.toFixed(2) + ' ' + (-len * 0.22).toFixed(2) + ' L' + bC.toFixed(2) + ' ' + (-len * 0.09).toFixed(2) +
        ' L' + bC.toFixed(2) + ' 1.2 Z';
      var slotC = 'M' + (-0.48 * k).toFixed(2) + ' ' + (-len * 0.20).toFixed(2) + ' L0 ' + (-len * 0.87).toFixed(2) +
        ' L' + (0.48 * k).toFixed(2) + ' ' + (-len * 0.20).toFixed(2) + ' Z';
      s += '<path fill-rule="evenodd" d="' + outerC + ' ' + slotC + '" fill="' + color + '"/>';
      }
    } else if (style === 'blg-vk64') {
      if (role === 'h') {
        var yS2 = -len * 0.42, bHw = 0.46 * k;
        var outerS = [[-bHw, 1.2], [-bHw, yS2], [-1.6 * k, yS2 - 0.10 * len], [-1.6 * k, yS2 - 0.34 * len],
          [-0.72 * k, yS2 - 0.50 * len], [-0.4 * k, -len], [0.4 * k, -len], [0.72 * k, yS2 - 0.50 * len],
          [1.6 * k, yS2 - 0.34 * len], [1.6 * k, yS2 - 0.10 * len], [bHw, yS2], [bHw, 1.2]];
        var holeS = [[-1.42 * k, yS2 + 0.02 * len], [-1.42 * k, yS2 - 0.30 * len], [-0.62 * k, yS2 - 0.44 * len],
          [-0.3 * k, -len + 0.76 * k], [0.3 * k, -len + 0.76 * k], [0.62 * k, yS2 - 0.44 * len],
          [1.42 * k, yS2 - 0.30 * len], [1.42 * k, yS2 + 0.02 * len], [0.36 * k, yS2 + 0.25 * k], [0.36 * k, 0.6 * k],
          [-0.36 * k, 0.6 * k], [-0.36 * k, yS2 + 0.25 * k]];
        s += '<path fill-rule="evenodd" d="M' + poly(outerS) + ' Z M' + poly(holeS) + ' Z" fill="' + color + '"/>';
      } else {
        var hwV = 1.05 * k, bV = 0.36 * k;
        var outerV = 'M' + (-bV).toFixed(2) + ' 1.2 L' + (-bV).toFixed(2) + ' ' + (-len * 0.08).toFixed(2) +
          ' L' + (-hwV).toFixed(2) + ' ' + (-len * 0.20).toFixed(2) + ' L' + (-hwV).toFixed(2) + ' ' + (-len * 0.86).toFixed(2) +
          ' L0 ' + (-len).toFixed(2) + ' L' + hwV.toFixed(2) + ' ' + (-len * 0.86).toFixed(2) +
          ' L' + hwV.toFixed(2) + ' ' + (-len * 0.20).toFixed(2) + ' L' + bV.toFixed(2) + ' ' + (-len * 0.08).toFixed(2) +
          ' L' + bV.toFixed(2) + ' 1.2 Z';
        var slotV = 'M' + (-0.64 * k).toFixed(2) + ' ' + (-len * 0.19).toFixed(2) + ' L' + (-0.64 * k).toFixed(2) + ' ' + (-len * 0.80).toFixed(2) +
          ' L0 ' + (-len * 0.93).toFixed(2) + ' L' + (0.64 * k).toFixed(2) + ' ' + (-len * 0.80).toFixed(2) +
          ' L' + (0.64 * k).toFixed(2) + ' ' + (-len * 0.19).toFixed(2) + ' Z';
        s += '<path fill-rule="evenodd" d="' + outerV + ' ' + slotV + '" fill="' + color + '"/>';
      }
    } else if (style === 'mercedes') {
      /* Mercedes sets draw different shapes for the two hands: the hour hand has a pointed
       * spear tip over a large lume-filled ring with a three-spoke star (one spoke runs to
       * the shaft), while the minute hand is a slim sword blade with a long lume window and
       * no ring. The seconds hand is handled in handsSvg. `mercedesGeo` can override the
       * shared shape for a set whose photo differs (h_mercedes_white). */
      var mg = part && part.mercedesGeo ? part.mercedesGeo : null;
      if (role === 'h') {
        var mgh = mg && mg.h ? mg.h : null;
        var hmR = len * (mgh && mgh.ringR !== undefined ? mgh.ringR : 0.19);
        var hmY = -len * (mgh && mgh.ringY !== undefined ? mgh.ringY : 0.585);
        var hmRim = hmR * (mgh && mgh.rim !== undefined ? mgh.rim : 0.25);
        var hmShaft = mgh && mgh.shaft !== undefined ? mgh.shaft * len : 0.76 * k;
        var hmShaftLume = mgh && mgh.shaftLume !== undefined ? mgh.shaftLume * len : 0.38 * k;
        var hmTip = mgh && mgh.tip !== undefined ? mgh.tip * len : 0.86 * k;
        var hmTipY = hmY - hmR + hmR * 0.05;
        var hmShaftTop = -(mgh && mgh.shaftTop !== undefined ? mgh.shaftTop : 0.40) * len;
        var hmLumeTop = -(mgh && mgh.lumeTop !== undefined ? mgh.lumeTop : 0.38) * len;
        var hmLumeEnd = mgh && mgh.lumeBottom !== undefined ? -mgh.lumeBottom * len : -1.05;
        var hmSpoke = mgh && mgh.spoke !== undefined ? mgh.spoke * len : 0.38 * k;
        s += '<rect x="' + (-hmShaft).toFixed(2) + '" y="' + hmShaftTop.toFixed(2) +
          '" width="' + (hmShaft * 2).toFixed(2) + '" height="' + (1.5 - hmShaftTop).toFixed(2) +
          '" rx="' + (0.22 * k).toFixed(2) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<rect x="' + (-hmShaftLume).toFixed(2) + '" y="' + hmLumeTop.toFixed(2) +
            '" width="' + (hmShaftLume * 2).toFixed(2) + '" height="' + (hmLumeEnd - hmLumeTop).toFixed(2) +
            '" rx="' + (0.16 * k).toFixed(2) + '" fill="' + glow + '"/>';
        }
        s += '<polygon points="' + poly([[0, -len], [hmTip, hmTipY], [-hmTip, hmTipY]]) + '" fill="' + color + '"/>';
        var hmTLA = mgh && mgh.tipLumeApex !== undefined ? mgh.tipLumeApex * len : 0.68 * k;
        var hmTLB = mgh && mgh.tipLumeBase !== undefined ? mgh.tipLumeBase * len : 0.04 * len;
        var hmTLH = mgh && mgh.tipLumeHalf !== undefined ? mgh.tipLumeHalf : 0.56;
        if (glow) {
          s += '<polygon points="' + poly([[0, -len + hmTLA], [hmTip * hmTLH, hmTipY - hmTLB],
            [-hmTip * hmTLH, hmTipY - hmTLB]]) + '" fill="' + glow + '"/>';
        }
        s += '<circle cy="' + hmY.toFixed(2) + '" r="' + (hmR - hmRim / 2).toFixed(2) + '" fill="' + (glow || color) +
          '" stroke="' + color + '" stroke-width="' + hmRim.toFixed(2) + '"/>';
        if (glow) {
          [[0, 1], [-0.866, -0.5], [0.866, -0.5]].forEach(function (d) {
            var sr = hmR - hmRim * 0.6;
            var sx = (d[0] * sr).toFixed(2), sy = (hmY + d[1] * sr).toFixed(2);
            s += '<line x1="0" y1="' + hmY.toFixed(2) + '" x2="' + sx + '" y2="' + sy +
              '" stroke="#1b2229" stroke-opacity=".42" stroke-width="' + (hmSpoke * 1.35).toFixed(2) + '" stroke-linecap="round"/>';
            s += '<line x1="0" y1="' + hmY.toFixed(2) + '" x2="' + sx + '" y2="' + sy +
              '" stroke="' + color + '" stroke-width="' + hmSpoke.toFixed(2) + '" stroke-linecap="round"/>';
          });
        }
      } else {
        var mgm = mg && mg.m ? mg.m : null;
        var mmHW = len * (mgm && mgm.blade !== undefined ? mgm.blade : 0.064);
        var mmSW = len * (mgm && mgm.neck !== undefined ? mgm.neck : 0.035);
        var mmLume = len * (mgm && mgm.lume !== undefined ? mgm.lume : 0.027);
        var mmTop = -len * (mgm && mgm.top !== undefined ? mgm.top : 0.83);
        var mmTaper = -len * (mgm && mgm.taper !== undefined ? mgm.taper : 0.232);
        var mmNeck = -len * (mgm && mgm.neckAt !== undefined ? mgm.neckAt : 0.06);
        var mmLumeTo = mgm && mgm.lumeTo !== undefined ? mgm.lumeTo : 0.81;
        var mmLumeFrom = mgm && mgm.lumeFrom !== undefined ? mgm.lumeFrom : 0.224;
        s += '<polygon points="' + poly([[0, -len], [mmHW, mmTop], [mmHW, mmTaper], [mmSW, mmNeck], [mmSW, 1.2],
          [-mmSW, 1.2], [-mmSW, mmNeck], [-mmHW, mmTaper], [-mmHW, mmTop]]) + '" fill="' + color + '"/>';
        if (glow) {
          s += '<rect x="' + (-mmLume).toFixed(2) + '" y="' + (-len * mmLumeTo).toFixed(2) + '" width="' + (mmLume * 2).toFixed(2) +
            '" height="' + (len * (mmLumeTo - mmLumeFrom)).toFixed(2) + '" rx="' + (len * 0.016).toFixed(2) + '" fill="' + glow + '"/>';
        }
      }
    } else if (style === 'snowflake') {
      /* NH34 snowflake product photo (photos/h_gmt_snow.jpg, 300 px, 11.36 px/mm from the
       * 0.88 mm minute bore and the 2.20 mm GMT ring bore). Each hand has its own hub:
       * hour spade: open ring 3.00 mm across with a 1.50 mm bore, 1.82 mm stem, diamond 4.14 mm
       *   wide at 6.05 mm, flat top tab 1.76 mm wide at 8.2 mm, lume 0.88 mm down the stem and
       *   2.84 mm in the diamond;
       * minute sword: hub 2.50 mm across with a 0.88 mm bore, straight blade 1.93 mm wide up to
       *   10.35 mm, pointed tip at 12.0 mm, lume slot 0.96 mm wide from 1.54 to 10.86 mm. */
      var sfScale = role === 'h' ? len / 8.2 : len / 12.0;
      var sfPoly = function (pts) {
        return pts.map(function (p) { return [(p[0] * sfScale).toFixed(2), (p[1] * sfScale).toFixed(2)]; }).join(' ');
      };
      if (role === 'h') {
        s += '<polygon points="' + sfPoly([[-0.91, 0], [-0.91, -4.55], [-2.07, -6.05], [-0.88, -7.42],
          [-0.88, -8.20], [0.88, -8.20], [0.88, -7.42], [2.07, -6.05], [0.91, -4.55], [0.91, 0]]) +
          '" fill="' + color + '"/>';
        if (glow) {
          s += '<polygon points="' + sfPoly([[-0.44, -1.88], [-0.44, -4.50], [-1.42, -6.05], [-0.44, -7.42],
            [-0.44, -8.02], [0.44, -8.02], [0.44, -7.42], [1.42, -6.05], [0.44, -4.50], [0.44, -1.88]]) +
            '" fill="' + glow + '"/>';
        }
        /* Open ring hub: color ring on a dark copy, so the hole shows the dial. */
        s += '<circle r="' + (1.125 * sfScale).toFixed(2) + '" fill="none" stroke="#1b2229" stroke-opacity=".55" stroke-width="' +
          (0.93 * sfScale).toFixed(2) + '"/>';
        s += '<circle r="' + (1.125 * sfScale).toFixed(2) + '" fill="none" stroke="' + color + '" stroke-width="' +
          (0.75 * sfScale).toFixed(2) + '"/>';
      } else {
        s += '<polygon points="' + sfPoly([[-0.965, 0], [-0.965, -10.35], [0, -12.0], [0.965, -10.35], [0.965, 0]]) +
          '" fill="' + color + '"/>';
        if (glow) {
          s += '<rect x="' + (-0.48 * sfScale).toFixed(2) + '" y="' + (-10.86 * sfScale).toFixed(2) + '" width="' +
            (0.96 * sfScale).toFixed(2) + '" height="' + (9.32 * sfScale).toFixed(2) + '" rx="' +
            (0.08 * sfScale).toFixed(2) + '" fill="' + glow + '"/>';
        }
        /* Round hub boss with the 0.88 mm pinion bore. */
        s += '<circle r="' + (1.25 * sfScale).toFixed(2) + '" fill="' + color + '"/>';
        s += '<circle r="' + (0.44 * sfScale).toFixed(2) + '" fill="#20252b"/>';
      }
    } else if (style === 'baton') {
      var br = part && part.batonRing && part.batonRing[role] ? part.batonRing[role] : null;
      if (br) {
        /* Photo ring-hub baton (h_7750_gilt, h_7750): an open ring hub at the pivot, a narrow
         * neck, a flat blade that widens from the neck to the shoulder and tapers to a tip,
         * and a lume slot. `blade` lists [distance from pivot, half width] in mm; `tip` is
         * the distance from the pivot to the tip and `tipR` the tip corner radius. Optional
         * `tail` draws the flat stem behind the pivot; optional `slot` cuts a rounded slot out
         * of the blade with fill-rule evenodd (h_7750); optional `lume.rx` sets the lume
         * window corner radius and `ringOutline` adds the dark copy under the ring
         * (h_2035_baton). */
        var brRing = Number(br.ringR), brHole = Number(br.holeR);
        var brTip = Number(br.tip), brTR = Number(br.tipR);
        if (br.tail) {
          var brTW = Number(br.tail.w), brTL = Number(br.tail.len);
          s += '<rect x="' + (-brTW / 2).toFixed(2) + '" y="' + brHole.toFixed(2) + '" width="' +
            brTW.toFixed(2) + '" height="' + (brTL - brHole).toFixed(2) + '" rx="0.12" fill="' + color + '"/>';
        }
        var brSide = br.blade.map(function (p) { return [Number(p[1]), -Number(p[0])]; });
        [0, 30, 60, 90].forEach(function (deg) {
          var a = deg * Math.PI / 180;
          brSide.push([Number((brTR * Math.cos(a)).toFixed(3)), Number((-(brTip - brTR + brTR * Math.sin(a))).toFixed(3))]);
        });
        var brOutline = brSide.concat(brSide.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
        if (br.slot) {
          var bsW = Number(br.slot.w) / 2, bsTop = -Number(br.slot.to), bsBot = -Number(br.slot.from);
          var brOuterD = 'M' + brOutline.map(function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join(' L') + ' Z';
          var brSlotD = 'M' + (-bsW).toFixed(2) + ' ' + (bsTop + bsW).toFixed(2) +
            ' A' + bsW.toFixed(2) + ' ' + bsW.toFixed(2) + ' 0 0 1 ' + bsW.toFixed(2) + ' ' + (bsTop + bsW).toFixed(2) +
            ' L' + bsW.toFixed(2) + ' ' + (bsBot - bsW).toFixed(2) +
            ' A' + bsW.toFixed(2) + ' ' + bsW.toFixed(2) + ' 0 0 1 ' + (-bsW).toFixed(2) + ' ' + (bsBot - bsW).toFixed(2) + ' Z';
          s += '<path fill-rule="evenodd" d="' + brOuterD + ' ' + brSlotD + '" fill="' + color + '"/>';
        } else {
          s += '<polygon points="' + poly(brOutline) + '" fill="' + color + '"/>';
        }
        if (br.lume && glow) {
          var bl = br.lume, blHalf = Number(bl.w) / 2;
          var blRx = bl.rx !== undefined ? Number(bl.rx) : blHalf;
          s += '<rect x="' + (-blHalf).toFixed(2) + '" y="' + (-Number(bl.to)).toFixed(2) + '" width="' + (blHalf * 2).toFixed(2) +
            '" height="' + (Number(bl.to) - Number(bl.from)).toFixed(2) + '" rx="' + blRx.toFixed(2) + '" fill="' + glow + '"/>';
        }
        if (br.ringOutline) {
          s += '<circle r="' + ((brRing + brHole) / 2).toFixed(2) + '" fill="none" stroke="#1b2229" stroke-opacity=".55" stroke-width="' +
            (brRing - brHole + 0.18).toFixed(2) + '"/>';
        }
        s += '<circle r="' + ((brRing + brHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (brRing - brHole).toFixed(2) + '"/>';
        return s + '</g>';
      }
      /* Lumed baton hands: a straight flat bar with slightly eased corners, a long rounded
       * lume window and a short tail past the pivot. The photo reads H/M/S 7.5/12.5/12.75 mm;
       * the hour window is short and wide, the minute window long and narrow. A `batonGeo`
       * entry can set its own width, tail, lume window and a narrow beak tip (ronda_baton). */
      var btGeo = part && part.batonGeo && part.batonGeo[role] ? part.batonGeo[role] : null;
      var btHalf = btGeo && btGeo.w ? btGeo.w / 2 : (role === 'h' ? 0.66 : 0.58) * k;
      var btTipHalf = btGeo && btGeo.wTip !== undefined ? btGeo.wTip / 2 : null;
      var btTail = btGeo && btGeo.tail !== undefined ? btGeo.tail : 2.8;
      var btTailHalf = btGeo && btGeo.tailW !== undefined ? btGeo.tailW / 2 : btHalf;
      var btTop = btGeo ? btGeo.top : (role === 'h' ? 0.110 : 0.202);
      var btBot = btGeo ? btGeo.bottom : (role === 'h' ? 0.488 : 0.680);
      var btLumeRatio = btGeo ? btGeo.lume : (role === 'h' ? 0.62 : 0.78);
      var btLumeHalf = btHalf * btLumeRatio;
      if (btGeo && btGeo.tip) {
        /* A bar that steps down to a short narrow beak at the tip, like the Ronda set. */
        var btStep = -len + len * btGeo.tip;
        var btBeak = btGeo.beak || 0.3;
        var btShoulder = btStep - 0.4;
        s += '<polygon points="' + poly([
          [-btHalf, btTail], [-btHalf, btStep], [-btBeak, btShoulder], [-0.05, -len],
          [0.05, -len], [btBeak, btShoulder], [btHalf, btStep], [btHalf, btTail]
        ]) + '" fill="' + color + '"/>';
      } else if (btTipHalf !== null) {
        /* A blade that tapers from the tip to a ring hub, with its own tail stub width and
         * a lume slot sized to the blade at the slot centre (h_baton_gilt photo). */
        var btMid = (btTop + btBot) / 2;
        btLumeHalf = (btTipHalf + (btHalf - btTipHalf) * btMid) * btLumeRatio;
        s += '<polygon points="' + poly([[-btTipHalf, -len], [btTipHalf, -len], [btHalf, 0], [-btHalf, 0]]) +
          '" fill="' + color + '"/>';
        s += '<rect x="' + (-btTailHalf).toFixed(2) + '" y="0" width="' + (btTailHalf * 2).toFixed(2) +
          '" height="' + btTail.toFixed(2) + '" rx="' + (0.12 * k).toFixed(2) + '" fill="' + color + '"/>';
        if (btGeo.hubR) s += '<circle r="' + Number(btGeo.hubR).toFixed(2) + '" fill="' + color + '"/>';
      } else {
        s += '<rect x="' + (-btHalf).toFixed(2) + '" y="' + (-len).toFixed(2) +
          '" width="' + (btHalf * 2).toFixed(2) + '" height="' + (len + btTail).toFixed(2) +
          '" rx="' + (0.12 * k).toFixed(2) + '" fill="' + color + '"/>';
      }
      if (glow) {
        s += '<rect x="' + (-btLumeHalf).toFixed(2) + '" y="' + (-len + len * btTop).toFixed(2) +
          '" width="' + (btLumeHalf * 2).toFixed(2) + '" height="' + (len * (btBot - btTop)).toFixed(2) +
          '" rx="' + (0.14 * k).toFixed(2) + '" fill="' + glow + '"/>';
      }
    } else if (style === 'pencil') {
      /* Pencil hands: a straight tapered bar with a rounded tip and a short tail. A
       * `pencilGeo` entry draws the photo's ring hub and tapered blade instead, from a
       * table of [distance from pivot, half width] pairs (h_gmt_pencil). */
      var pg = part && part.pencilGeo && part.pencilGeo[role] ? part.pencilGeo[role] : null;
      if (pg) {
        var pgRing = Number(pg.ringR), pgHole = Number(pg.holeR);
        var pgSide = pg.blade.map(function (p) { return [Number(p[1]), -Number(p[0])]; });
        pgSide.push([0, -len]);
        var pgOutline = pgSide.concat(pgSide.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
        s += '<polygon points="' + poly(pgOutline) + '" fill="' + color + '"/>';
        s += '<circle r="' + ((pgRing + pgHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (pgRing - pgHole).toFixed(2) + '"/>';
      } else {
        s += '<rect x="' + (-w * 0.22) + '" y="' + (-len) + '" width="' + (w * 0.44) + '" height="' + (len + 1.4) + '" rx="' + (w * 0.22) + '" fill="' + color + '"/>';
      }
    } else if (style === 'dauphine') {
      /* Pitched dauphine: a pointed blade that is widest at the hub hole, with a short
       * pointed tail past the pivot. A `dauphineGeo` entry gives the blade width at the
       * hub and the tail length (h_dauphine_gilt photo). */
      var dg = part && part.dauphineGeo && part.dauphineGeo[role] ? part.dauphineGeo[role] : null;
      if (dg) {
        var dgHalf = Number(dg.w) / 2;
        var dgTail = Number(dg.tail);
        var dgY = -(dg.at !== undefined ? Number(dg.at) : 0);
        s += '<polygon points="' + poly([[0, -len], [dgHalf, dgY], [0, dgTail], [-dgHalf, dgY]]) + '" fill="' + color + '"/>';
        s += '<polygon points="' + poly([[0, -len], [dgHalf, dgY], [0, dgTail]]) + '" fill="#000" opacity=".16"/>';
      } else {
        s += '<polygon points="0,' + (-len) + ' ' + (w * 0.5) + ',1.4 ' + (w * 0.14) + ',2.0 ' + (-w * 0.14) + ',2.0 ' + (-w * 0.5) + ',1.4" fill="' + color + '"/>';
        s += '<polygon points="0,' + (-len) + ' ' + (w * 0.5) + ',1.4 ' + (w * 0.1) + ',1.8 0,1.2" fill="#000" opacity=".16"/>';
      }
    } else if (style === 'leaf') {
      /* Leaf hands: a pointed blade that swells to its widest point and narrows into a hub,
       * with a small tail past the pivot. A `leafGeo` entry draws the photo's open ring hub
       * instead of the tail and sets the blade width, swell point and neck (h_leaf_rose). */
      var lg = part && part.leafGeo && part.leafGeo[role] ? part.leafGeo[role] : null;
      if (lg) {
        var lgHw = Number(lg.hw), lgAt = Number(lg.at), lgNeck = Number(lg.neck);
        var lgR = Number(lg.ringR), lgHole = Number(lg.holeR);
        var lgWY = -len + len * lgAt;
        var lgC1x = lgHw * 0.55, lgC1y = -len + len * lgAt * 0.45;
        var lgC2y = lgWY + 0.55 * (-lgR - lgWY);
        var lgC2x = lgHw + (lgHw - lgC1x) * ((lgC2y - lgWY) / (lgWY - lgC1y));
        var lgF = function (v) { return v.toFixed(2); };
        s += '<path d="M0,' + lgF(-len) +
          ' Q' + lgF(lgC1x) + ',' + lgF(lgC1y) + ' ' + lgF(lgHw) + ',' + lgF(lgWY) +
          ' Q' + lgF(lgC2x) + ',' + lgF(lgC2y) + ' ' + lgF(lgNeck) + ',' + lgF(-lgR) +
          ' L' + lgF(-lgNeck) + ',' + lgF(-lgR) +
          ' Q' + lgF(-lgC2x) + ',' + lgF(lgC2y) + ' ' + lgF(-lgHw) + ',' + lgF(lgWY) +
          ' Q' + lgF(-lgC1x) + ',' + lgF(lgC1y) + ' 0,' + lgF(-len) + ' Z" fill="' + color + '"/>';
        if (!glow) {
          s += '<path d="M0,' + lgF(-len) +
            ' Q' + lgF(lgC1x) + ',' + lgF(lgC1y) + ' ' + lgF(lgHw) + ',' + lgF(lgWY) +
            ' Q' + lgF(lgC2x) + ',' + lgF(lgC2y) + ' ' + lgF(lgNeck) + ',' + lgF(-lgR) +
            ' L0,' + lgF(-lgR) + ' Z" fill="#000" opacity=".14"/>';
        }
        s += '<circle r="' + lgF((lgR + lgHole) / 2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + lgF(lgR - lgHole) + '"/>';
      } else {
        s += '<path d="M0,' + (-len) + ' C' + (w * 0.66) + ',' + (-len * 0.56) + ' ' + (w * 0.54) + ',1.2 0,2.2 C' +
          (-w * 0.54) + ',1.2 ' + (-w * 0.66) + ',' + (-len * 0.56) + ' 0,' + (-len) + ' Z" fill="' + color + '"/>';
        if (glow) {
          s += '<path d="M0,' + (-len + 0.9) + ' C' + (w * 0.42) + ',' + (-len * 0.54) + ' ' + (w * 0.34) + ',0.4 0,1.2 C' +
            (-w * 0.34) + ',0.4 ' + (-w * 0.42) + ',' + (-len * 0.54) + ' 0,' + (-len + 0.9) + ' Z" fill="' + glow + '"/>';
        } else {
          s += '<path d="M0,' + (-len + 0.9) + ' C' + (w * 0.3) + ',' + (-len * 0.5) + ' ' + (w * 0.22) + ',0.6 0,1.2 Z" fill="#000" opacity=".14"/>';
        }
      }
    } else {
      s += '<rect x="' + (-w * 0.3) + '" y="' + (-len) + '" width="' + (w * 0.6) + '" height="' + (len + 1.6) + '" rx="0.12" fill="' + color + '"/>';
      if (glow) {
        s += '<rect x="' + (-w * 0.15) + '" y="' + (-len + 1.1) + '" width="' + (w * 0.3) + '" height="' + (len - 3.2) + '" fill="' + glow + '" opacity=".95"/>';
      }
    }
    return s + '</g>';
  }

  function gmtHandSvg(len, color, baseColor, style, part) {
    var outline = '#1b2229';
    if (style === 'pencil' && part && part.gmtPencil) {
      /* Photo GMT pencil hand: a steel shaft and open ring with a solid blue arrowhead and
       * no lume dot (h_gmt_pencil). `color` is the shaft and ring, `baseColor` the arrow. */
      var gp = part.gmtPencil;
      var gpRing = Number(gp.ringR), gpHole = Number(gp.holeR), gpShaft = Number(gp.shaft);
      var gpBarb = Number(gp.barbW) / 2;
      var gpBase = -len + Number(gp.baseFromTip);
      var gpBarbY = -len + Number(gp.barbFromTip);
      var gpFoot = -(gpRing - 0.25);
      return '<rect x="' + (-gpShaft / 2).toFixed(2) + '" y="' + gpBase.toFixed(2) + '" width="' + gpShaft.toFixed(2) +
        '" height="' + (gpFoot - gpBase).toFixed(2) + '" fill="' + color + '"/>' +
        '<polygon points="' + [[0, -len], [gpBarb, gpBarbY], [gpShaft / 2, gpBase], [-gpShaft / 2, gpBase], [-gpBarb, gpBarbY]]
          .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') + '" fill="' + baseColor + '"/>' +
        '<circle r="' + ((gpRing + gpHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
        '" stroke-width="' + (gpRing - gpHole).toFixed(2) + '"/>';
    }
    if (style === 'snowflake') {
      /* NH34 snowflake GMT hand photo (photos/h_gmt_snow.jpg, 11.36 px/mm): a steel open ring
       * hub 3.08 mm across with a 2.20 mm bore, a 0.70 mm blue shaft, and a blue diamond head
       * 3.00 mm wide with a flat top tab: the diamond centre sits 10.63 mm from the pivot, the
       * tab is 1.04 mm wide and reaches the 12.50 mm tip, and the lume diamond is 1.70 mm wide. */
      var gs = len / 12.5;
      var gPoly = function (pts) {
        return pts.map(function (p) { return [(p[0] * gs).toFixed(2), (p[1] * gs).toFixed(2)]; }).join(' ');
      };
      var gLume = (part && part.lume) || '#d8e5d4';
      var gBase = baseColor || '#dfe4e9';
      return '<g stroke="' + outline + '" stroke-opacity=".55" stroke-width=".18" stroke-linejoin="round">' +
          '<rect x="' + (-0.35 * gs).toFixed(2) + '" y="' + (-9.30 * gs).toFixed(2) + '" width="' +
            (0.70 * gs).toFixed(2) + '" height="' + (7.80 * gs).toFixed(2) + '" fill="' + color + '"/>' +
          '<polygon points="' + gPoly([[0, -9.22], [1.50, -10.63], [0.52, -12.04], [0.52, -12.50],
            [-0.52, -12.50], [-0.52, -12.04], [-1.50, -10.63]]) + '" fill="' + color + '"/>' +
        '</g>' +
        '<polygon points="' + gPoly([[0, -11.77], [0.85, -10.63], [0, -9.49], [-0.85, -10.63]]) +
          '" fill="' + gLume + '"/>' +
        '<circle r="' + (1.32 * gs).toFixed(2) + '" fill="none" stroke="' + outline + '" stroke-opacity=".55" stroke-width="' +
          (0.62 * gs).toFixed(2) + '"/>' +
        '<circle r="' + (1.32 * gs).toFixed(2) + '" fill="none" stroke="' + gBase + '" stroke-width="' +
          (0.44 * gs).toFixed(2) + '"/>';
    }
    if (style === 'blg-snow') {
      /* Bliger NH34 snowflake GMT hand (photos/h_bliger_nh34_snow_orange.jpg and the all-silver
       * option photo; 9.0 px/mm on the 12.0 mm minute hand): an open ring hub 3.20 mm across
       * the outside with a 2.00 mm bore, a 0.76 mm shaft that tapers to the tip, and a square
       * lume block set on its corner at 0.545 of the length: 3.30 mm across the corners with a
       * 1.34 mm lume square. Length 13.3 mm (120 px). The ring hub can take its own colour
       * (`gmtRing`): the blue option photo shows a black ring on the blue GMT hand. */
      var gCy = -len * 0.545, gHalf = 1.65, gLume = 0.67;
      var gLumeFill = (part && part.lume) || '#cfd6b2';
      var gShaftPts = [[-0.38, -1.30], [-0.38, -(len - 0.9)], [0, -len], [0.38, -(len - 0.9)], [0.38, -1.30]];
      var gPoly = function (pts) { return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' '); };
      return '<polygon points="' + gPoly(gShaftPts) + '" fill="' + color + '"/>' +
        '<polygon points="' + gPoly([[0, gCy - gHalf], [gHalf, gCy], [0, gCy + gHalf], [-gHalf, gCy]]) +
          '" fill="' + color + '" stroke="' + outline + '" stroke-opacity=".5" stroke-width=".12" stroke-linejoin="round"/>' +
        '<polygon points="' + gPoly([[0, gCy - gLume], [gLume, gCy], [0, gCy + gLume], [-gLume, gCy]]) +
          '" fill="' + gLumeFill + '"/>' +
        '<circle r="1.35" fill="none" stroke="' + ((part && part.gmtRing) || color) +
          '" stroke-width="0.50"/>';
    }
    if (style === 'blg-ronda') {
      /* Bliger Ronda GMT hand (photos/h_bliger_ronda_gmt.jpg, 9.38 px/mm): an open silver
       * hub ring 3.20 mm across with a 2.35 mm bore, a shaft 0.64 mm across in the GMT
       * colour, and an open triangle arrow: base 3.00 mm across at 10.70 mm, tip at
       * 14.00 mm, bars 0.27 mm thick. */
      var base = baseColor || '#dfe4e9';
      var gr = len / 14.00;
      var gA = function (pts) {
        return pts.map(function (p) { return [(p[0] * gr).toFixed(2), (p[1] * gr).toFixed(2)]; }).join(' ');
      };
      var gBase = -(len - 3.30 * gr);
      var gTri = gA([[0, -(len - 0.135 * gr)], [1.365, gBase + 0.135 * gr], [-1.365, gBase + 0.135 * gr]]);
      return '<line x1="0" y1="' + (1.38 * gr).toFixed(2) + '" x2="0" y2="' + (gBase + 0.2 * gr).toFixed(2) + '" stroke="' + outline +
          '" stroke-opacity=".55" stroke-width="' + (0.72 * gr).toFixed(2) + '" stroke-linecap="round"/>' +
        '<line x1="0" y1="' + (1.38 * gr).toFixed(2) + '" x2="0" y2="' + (gBase + 0.2 * gr).toFixed(2) + '" stroke="' + color +
          '" stroke-width="' + (0.60 * gr).toFixed(2) + '" stroke-linecap="round"/>' +
        '<polygon points="' + gTri + '" fill="none" stroke="' + outline + '" stroke-opacity=".55" stroke-width="' + (0.50 * gr).toFixed(2) +
          '" stroke-linejoin="round"/>' +
        '<polygon points="' + gTri + '" fill="none" stroke="' + base + '" stroke-width="' + (0.27 * gr).toFixed(2) + '" stroke-linejoin="round"/>' +
        '<circle r="' + (1.39 * gr).toFixed(2) + '" fill="none" stroke="' + outline + '" stroke-opacity=".55" stroke-width="' + (0.425 * gr + 0.18).toFixed(2) + '"/>' +
        '<circle r="' + (1.39 * gr).toFixed(2) + '" fill="none" stroke="' + base + '" stroke-width="' + (0.425 * gr).toFixed(2) + '"/>';
    }
    if (style === 'mercedes' && part && part.gmtMercedes) {
      /* Photo NH34 GMT Mercedes hand (h_gmt_mercedes): a red shaft and red hub ring, and a
       * hollow steel triangle arrow with a lume triangle inside. Sizes are mm on the row's
       * GMT length and scale with `len`. */
      var gm = part.gmtMercedes;
      var gmBase = baseColor || '#d6d1c9';
      var gmLume = (part && part.lume) || '#e2e1dc';
      var gmS = len / Number(gm.arrowTip);
      var gmPoly = function (pts) {
        return pts.map(function (p) { return [(p[0] * gmS).toFixed(2), (-p[1] * gmS).toFixed(2)]; }).join(' ');
      };
      var gmSW = Number(gm.shaftW) * gmS, gmSF = Number(gm.shaftFrom) * gmS;
      var gmAB = Number(gm.arrowBase) * gmS, gmAH = Number(gm.arrowHalf) * gmS;
      var gmRingR = (Number(gm.hubR) - Number(gm.hubTube) / 2) * gmS, gmTube = Number(gm.hubTube) * gmS;
      return '<g stroke="' + outline + '" stroke-opacity=".55" stroke-width=".1" stroke-linejoin="round">' +
          '<circle r="' + gmRingR.toFixed(2) + '" fill="none" stroke="' + outline + '" stroke-opacity=".55" stroke-width="' + (gmTube + 0.18).toFixed(2) + '"/>' +
          '<circle r="' + gmRingR.toFixed(2) + '" fill="none" stroke="' + color + '" stroke-width="' + gmTube.toFixed(2) + '"/>' +
          '<rect x="' + (-gmSW / 2).toFixed(2) + '" y="' + (-gmAB).toFixed(2) + '" width="' + gmSW.toFixed(2) +
            '" height="' + (gmAB - gmSF).toFixed(2) + '" rx="' + (gmSW * 0.15).toFixed(2) + '" fill="' + color + '"/>' +
          '<polygon points="' + gmPoly([[0, Number(gm.arrowTip)], [Number(gm.arrowHalf), Number(gm.arrowBase)],
            [-Number(gm.arrowHalf), Number(gm.arrowBase)]]) + '" fill="' + gmBase + '"/>' +
        '</g>' +
        '<polygon points="' + gmPoly([[0, Number(gm.lumeTip)], [Number(gm.lumeHalf), Number(gm.lumeBase)],
          [-Number(gm.lumeHalf), Number(gm.lumeBase)]]) + '" fill="' + gmLume +
          '" stroke="' + outline + '" stroke-opacity=".35" stroke-width=".07" stroke-linejoin="round"/>';
    }
    return '<rect x="-0.34" y="-1.2" width="0.68" height="' + (len + 1.2) + '" rx="0.16" fill="' + color + '"/>' +
      '<polygon points="0,' + (-len) + ' -1.75,' + (-len + 3) + ' 0,' + (-len + 2) + ' 1.75,' + (-len + 3) + '" fill="' + color + '"/>' +
      '<circle cy="' + (-len + 3.2) + '" r="0.5" fill="#cddcae" opacity=".85"/>';
  }

  /* The register hands are drawn in dial.js, where the fit suite can read them back: which
   * disc each needle reads is the movement's, not the window's. */
  function subHandsSvg(h, dl, time) {
    return dialSubHandsSvg(h, dl, time, GMT_OFFSET);
  }

  function handLumeOf(h) {
    if (!h) return '';
    if (/^#[0-9a-fA-F]{3,8}$/.test(String(h.lume || ''))) return h.lume;
    if (/no lume/i.test(h.spec || '')) return '';
    if (/lume/i.test(h.spec || '')) return '#d7dfbd';
    return '';
  }

  function handsSvg(h, dl, mv, time) {
    if (!h) return '';
    var ha = (time.h % 12) * 30 + time.m * 0.5;
    var ma = time.m * 6;
    var sa = (time.s || 0) * 6;
    var isChrono = !!(mv && mv.chrono);
    var hl = handLumeOf(h);
    var s = '<g filter="url(#handShadow)">';
    var minutePaint = h.minuteColor || h.color;
    s += '<g transform="rotate(' + ha + ')">' + handShape(h.len.h, h.style, h.color, 1.05, 'h', hl, h) + '</g>';
    s += '<g transform="rotate(' + ma + ')">' + handShape(h.len.m, h.style, minutePaint, 0.8, 'm', hl, h) + '</g>';
    var dark = '#1b2229';

    if (isChrono) {
      // a chronograph rests at 12; the running seconds live on a subdial
      var cc = h.chronoColor || '#c0392b';
      if (h.style === 'blg-chrono') {
        if (h.chronoTip) {
          /* Photo chronograph centre hand: a flat rectangular tail, a small ring boss at the
           * pivot, a needle that tapers along its length and a lume kite near the tip
           * (h_chrono_baton_white). `blade` lists [distance from pivot, half width] in mm, and
           * an optional `tip` sets the distance from the pivot to the tip (default h.len.s). */
          var ct = h.chronoTip;
          var ctTW = Number(ct.tail.w), ctTL = Number(ct.tail.len);
          var ctBR = Number(ct.boss.ringR), ctBH = Number(ct.boss.holeR);
          var ctSide = ct.blade.map(function (p) { return [Number(p[1]), -Number(p[0])]; });
          ctSide.push([0, -(ct.tip !== undefined ? Number(ct.tip) : h.len.s)]);
          var ctOutline = ctSide.concat(ctSide.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
          var ctPoly = function (pts) {
            return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ');
          };
          s += '<g transform="rotate(0)">' +
            '<rect x="' + (-ctTW / 2).toFixed(2) + '" y="0" width="' + ctTW.toFixed(2) + '" height="' + ctTL.toFixed(2) +
            '" rx="0.12" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
            '<polygon points="' + ctPoly(ctOutline) + '" fill="' + cc + '" stroke="' + dark +
            '" stroke-opacity=".5" stroke-width=".12" stroke-linejoin="round"/>';
          if (ct.kite && h.lume) {
            var ck = ct.kite, ckMidY = -(Number(ck.from) + Number(ck.to)) / 2;
            var ckOuter = [[0, -Number(ck.from)], [Number(ck.w) / 2, -Number(ck.mid)],
              [0, -Number(ck.to)], [-Number(ck.w) / 2, -Number(ck.mid)]];
            var ckInner = ckOuter.map(function (p) { return [p[0] * 0.62, ckMidY + (p[1] - ckMidY) * 0.62]; });
            s += '<polygon points="' + ctPoly(ckInner) + '" fill="' + h.lume + '"/>';
          }
          s += '<circle r="' + ((ctBR + ctBH) / 2).toFixed(2) + '" fill="none" stroke="' + cc +
            '" stroke-width="' + (ctBR - ctBH).toFixed(2) + '"/>' +
            '<circle r="' + ctBH.toFixed(2) + '" fill="' + dark + '"/></g>';
        } else if (h.chronoLollipop) {
          /* Photo centre chrono hand for the Bliger VK63 silver lollipop set: a red tip above a
           * pale lollipop disc, a thin silver shaft through the hub and a flat silver tail.
           * The red hub collar sits on the hub cap (see the cap at the end of handsSvg). */
          var cl = h.chronoLollipop;
          var clR = Number(cl.r), clCy = Number(cl.cy), clTip = Number(cl.tipW) / 2;
          var clShaft = Number(cl.shaftW) / 2, clTail = Number(cl.tailW) / 2;
          s += '<g transform="rotate(0)">' +
            '<rect x="' + (-clTip).toFixed(2) + '" y="' + (-h.len.s).toFixed(2) + '" width="' + (clTip * 2).toFixed(2) +
              '" height="' + (h.len.s - clCy).toFixed(2) + '" rx="' + (clTip * 0.7).toFixed(2) + '" fill="' + cc +
              '" stroke="' + dark + '" stroke-opacity=".45" stroke-width=".08"/>' +
            '<rect x="' + (-clShaft).toFixed(2) + '" y="' + (-clCy).toFixed(2) + '" width="' + (clShaft * 2).toFixed(2) +
              '" height="' + (clCy + 0.5).toFixed(2) + '" fill="' + h.color + '" stroke="' + dark +
              '" stroke-opacity=".45" stroke-width=".08"/>' +
            '<rect x="' + (-clTail).toFixed(2) + '" y="0" width="' + (clTail * 2).toFixed(2) + '" height="' +
              Number(cl.tailLen).toFixed(2) + '" rx="0.06" fill="' + h.color + '" stroke="' + dark +
              '" stroke-opacity=".45" stroke-width=".08"/>' +
            '<circle cy="' + (-clCy).toFixed(2) + '" r="' + clR.toFixed(2) + '" fill="' + (cl.disc || '#e9e7dc') +
              '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/></g>';
        } else {
        s += '<g transform="rotate(0)">' +
          '<rect x="-0.42" y="0.9" width="0.84" height="2.1" rx="0.3" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
          '<line x1="0" y1="0.8" x2="0" y2="' + (-h.len.s) + '" stroke="' + dark + '" stroke-opacity=".55" stroke-width="0.56" stroke-linecap="round"/>' +
          '<line x1="0" y1="0.8" x2="0" y2="' + (-h.len.s) + '" stroke="' + cc + '" stroke-width="0.3" stroke-linecap="round"/>' +
          '<circle cy="' + (-h.len.s * 0.80) + '" r="0.72" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
          '<circle cy="0" r="0.72" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/></g>';
        }
      } else if (h.style === 'blg-vk64') {
        s += '<g transform="rotate(0)">' +
          '<line x1="0" y1="2.3" x2="0" y2="' + (-h.len.s + 2.3) + '" stroke="' + dark + '" stroke-opacity=".55" stroke-width="0.44" stroke-linecap="round"/>' +
          '<line x1="0" y1="2.3" x2="0" y2="' + (-h.len.s + 2.3) + '" stroke="' + h.color + '" stroke-width="0.26" stroke-linecap="round"/>' +
          '<polygon points="0,' + (-h.len.s) + ' -1.0,' + (-h.len.s + 2.5) + ' 1.0,' + (-h.len.s + 2.5) + '" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".45" stroke-width=".12"/>' +
          '<circle cy="2.3" r="0.72" fill="' + h.color + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
          '<circle r="0.75" fill="' + h.color + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/></g>';
      } else if (h.chronoArrow) {
        /* Breitling-style 7750 centre hand (h_7750_gilt): a flat-tipped tapering pointer on
         * one side of the pivot and, on the other, a shaft ending in a winged fleur-de-lis
         * counterweight; an oval hub with its bore and a small reset tab on one side.
         * `arrow` lists [half width, distance from pivot] pairs along one side, from the
         * shaft past the rounded wing lobe and its concave notch, then up the thin centre
         * spike to the sharp tip; the other side is the mirror image. */
        var ca = h.chronoArrow;
        var caPtr = Number(ca.pointer), caPW = Number(ca.ptrW) / 2, caTW = Number(ca.ptrTipW) / 2;
        var caShaft = Number(ca.shaftW) / 2;
        var caSide = ca.arrow.map(function (p) { return [Number(p[0]), Number(p[1])]; });
        var caOutline = caSide.concat(caSide.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
        var caPoly = function (pts) {
          return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ');
        };
        s += '<g transform="rotate(0)">' +
          '<rect x="' + (-caShaft).toFixed(2) + '" y="0" width="' + (caShaft * 2).toFixed(2) +
          '" height="' + Number(ca.arrow[0][1]).toFixed(2) + '" fill="' + cc +
          '" stroke="' + dark + '" stroke-opacity=".45" stroke-width=".08"/>' +
          '<polygon points="' + caPoly(caOutline) + '" fill="' + cc + '" stroke="' + dark +
          '" stroke-opacity=".45" stroke-width=".08" stroke-linejoin="round"/>' +
          '<polygon points="' + caPoly([[-caPW, 0.2], [caPW, 0.2], [caTW, -caPtr], [-caTW, -caPtr]]) +
          '" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".45" stroke-width=".08" stroke-linejoin="round"/>' +
          '<polygon points="' + caPoly(ca.tab) + '" fill="' + cc + '" stroke="' + dark +
          '" stroke-opacity=".45" stroke-width=".08" stroke-linejoin="round"/>' +
          '<ellipse rx="' + Number(ca.hub.rx).toFixed(2) + '" ry="' + Number(ca.hub.ry).toFixed(2) +
          '" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".45" stroke-width=".08"/>' +
          '<ellipse rx="' + Number(ca.hub.holeRx).toFixed(2) + '" ry="' + Number(ca.hub.holeRy).toFixed(2) +
          '" fill="' + dark + '"/></g>';
      } else if (h.chronoHand === 'needle') {
        /* Plain tapered chronograph needle with a flat tail, no lollipop. `chronoNeedle` sets
         * photo widths, the tail and a raised pivot boss (h_7750). */
        var cnLen = h.len.s, cnCfg = h.chronoNeedle || {};
        var cnTail = cnCfg.tail !== undefined ? Number(cnCfg.tail) : 3.1;
        var cnTip = (cnCfg.tipW !== undefined ? Number(cnCfg.tipW) : 0.26) / 2;
        var cnBase = (cnCfg.baseW !== undefined ? Number(cnCfg.baseW) : 0.60) / 2;
        var cnTailW = cnCfg.tailW !== undefined ? Number(cnCfg.tailW) : 0.66;
        s += '<g transform="rotate(0)">' +
          '<polygon points="' + [[-cnTip, -cnLen], [cnTip, -cnLen], [cnBase, 0], [-cnBase, 0]]
            .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
            '" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>' +
          '<rect x="' + (-cnTailW / 2).toFixed(2) + '" y="0" width="' + cnTailW.toFixed(2) + '" height="' + cnTail.toFixed(2) +
            '" rx="0.08" fill="' + cc + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        if (cnCfg.hubR) {
          s += '<circle r="' + Number(cnCfg.hubR).toFixed(2) + '" fill="' + cc +
            '" stroke="' + dark + '" stroke-opacity=".4" stroke-width=".1"/>';
        }
        s += '</g>';
      } else {
        s += '<g transform="rotate(0)">' +
          '<line x1="0" y1="2.6" x2="0" y2="' + (-h.len.s) + '" stroke="' + cc + '" stroke-width="0.3" stroke-linecap="round"/>' +
          '<circle cy="' + (-h.len.s * 0.78) + '" r="0.55" fill="' + cc + '"/>' +
          '<circle cy="1.9" r="0.8" fill="' + cc + '"/></g>';
      }
      s += subHandsSvg(h, dl, time);
    } else {
      /* Some hand sets sell a silver pair with a coloured seconds hand; `secondColor` paints
       * that hand on its own, and a set without it keeps one colour across all three. */
      var secPaint = h.secondColor || h.color;
      var secStyle = h.style;
      var mgs = h.mercedesGeo && h.mercedesGeo.s ? h.mercedesGeo.s : null;
      var merCustomSec = secStyle === 'mercedes' && mgs && mgs.window ? mgs : null;
      var secTail = secStyle === 'mercedes' ? h.len.s * (mgs && mgs.tail !== undefined ? mgs.tail : 0.24) :
        (secStyle === 'blg-8215' ? 4.4 : (secStyle === 'blg-snow' ? 0.55 : (secStyle === 'blg-ronda' ? 4.75 :
          (secStyle === 'snowflake' ? 3.5 : 2.8))));
      s += '<g transform="rotate(' + sa + ')">';
      if (secStyle !== 'baton' && secStyle !== 'blg-lancet' && !(secStyle === 'dauphine' && h.dauphineSec) &&
          !(secStyle === 'leaf' && h.leafSec) && !(secStyle === 'pencil' && h.pencilSec) && !merCustomSec) {
        s += '<line x1="0" y1="' + secTail.toFixed(2) + '" x2="0" y2="' + (-h.len.s) + '" stroke="' + dark + '" stroke-opacity=".55" stroke-width="0.56" stroke-linecap="round"/>' +
          '<line x1="0" y1="' + secTail.toFixed(2) + '" x2="0" y2="' + (-h.len.s) + '" stroke="' + secPaint + '" stroke-width="0.3" stroke-linecap="round"/>';
      }
      if (secStyle === 'baton') {
        if (h.secRing) {
          /* A fine needle with an open ring counterweight on its tail and no lume dot
           * (ronda_baton photo): the tail centre sits `tail` mm behind the pivot. */
          var sr = h.secRing, srTail = Number(sr.tail), srDia = Number(sr.dia), srTube = Number(sr.tube);
          s += '<polygon points="' + [[-0.075, -h.len.s], [0.075, -h.len.s], [0.19, 0], [-0.19, 0]]
            .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
            '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".08" stroke-linejoin="round"/>';
          s += '<rect x="-0.085" y="0" width="0.17" height="' + srTail.toFixed(2) +
            '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".06"/>';
          s += '<circle cy="' + srTail.toFixed(2) + '" r="' + ((srDia - srTube) / 2).toFixed(2) +
            '" fill="none" stroke="' + dark + '" stroke-opacity=".45" stroke-width="' + (srTube + 0.12).toFixed(2) + '"/>';
          s += '<circle cy="' + srTail.toFixed(2) + '" r="' + ((srDia - srTube) / 2).toFixed(2) +
            '" fill="none" stroke="' + secPaint + '" stroke-width="' + srTube.toFixed(2) + '"/>';
        } else {
          /* Tapered flat needle, wider at the hub, with a flat paddle tail and no lume dot.
           * A `batonSec` entry can set the needle half-widths, a hub boss and the tail size
           * (h_baton_gilt photo), or an open ring hub with `ringR` and `holeR` instead of a
           * solid boss (h_2035_baton photo). */
          var bs = h.batonSec || null;
          var bsHub = bs && bs.hubW !== undefined ? Number(bs.hubW) : 0.30;
          var bsTip = bs && bs.tipW !== undefined ? Number(bs.tipW) : 0.13;
          var bsTail = bs && bs.tail !== undefined ? Number(bs.tail) : secTail;
          var bsTailW = bs && bs.tailW !== undefined ? Number(bs.tailW) : 0.78;
          s += '<polygon points="' + [[-bsTip, -h.len.s], [bsTip, -h.len.s], [bsHub, 0], [-bsHub, 0]]
            .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
            '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
          s += '<rect x="' + (-bsTailW / 2).toFixed(2) + '" y="0" width="' + bsTailW.toFixed(2) + '" height="' + bsTail.toFixed(2) +
            '" rx="0.1" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
          if (bs && bs.ringR && bs.holeR) {
            var bsRing = (Number(bs.ringR) + Number(bs.holeR)) / 2;
            var bsTube = Number(bs.ringR) - Number(bs.holeR);
            s += '<circle r="' + bsRing.toFixed(2) + '" fill="none" stroke="' + dark +
              '" stroke-opacity=".55" stroke-width="' + (bsTube + 0.18).toFixed(2) + '"/>';
            s += '<circle r="' + bsRing.toFixed(2) + '" fill="none" stroke="' + secPaint +
              '" stroke-width="' + bsTube.toFixed(2) + '"/>';
          } else if (bs && bs.hubR) {
            s += '<circle r="' + Number(bs.hubR).toFixed(2) + '" fill="' + secPaint +
              '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
          }
        }
      } else if (secStyle === 'blg-snow') {
        /* Diamond lume 0.693 of the way to the tip, an open hub ring with the pinion hole, and a
         * paddle tail 2.95 mm behind the pivot (bliger-review/12-hands-nh35.jpg, 8.47 px/mm).
         * On the NH34 GMT sets the tail and the hub ring take the accent colour (gmtColor);
         * the needle and the lume holder stay in the hand colour (h_bliger_nh34_snow_orange). */
        var dCy = -h.len.s * 0.693;
        var snowAcc = (h.bores && h.bores.gmt) ? (h.ringColor || h.gmtColor || secPaint) : secPaint;
        s += '<rect x="-0.27" y="0.40" width="0.53" height="2.55" rx="0.05" fill="' + snowAcc +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        s += '<polygon points="0,' + (dCy - 1.24).toFixed(2) + ' 1.10,' + dCy.toFixed(2) + ' 0,' +
          (dCy + 1.24).toFixed(2) + ' -1.10,' + dCy.toFixed(2) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        if (hl) {
          s += '<polygon points="0,' + (dCy - 0.65).toFixed(2) + ' 0.59,' + dCy.toFixed(2) + ' 0,' +
            (dCy + 0.65).toFixed(2) + ' -0.59,' + dCy.toFixed(2) + '" fill="' + hl + '"/>';
        }
        s += '<circle r="0.43" fill="none" stroke="' + snowAcc + '" stroke-width="0.44"/>' +
          '<circle r="0.21" fill="#20252b"/>';
      } else if (secStyle === 'blg-8215') {
        /* Lume disc in a white rim at 0.617 of the hand, a ball tail 4.5 mm behind the pivot and
         * an open hub ring with the pinion hole (bliger-review/11-hands-8215.jpg). */
        var bdCy = -h.len.s * 0.617;
        s += '<circle cy="' + bdCy.toFixed(2) + '" r="0.83" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        if (hl) {
          s += '<circle cy="' + bdCy.toFixed(2) + '" r="0.60" fill="' + hl + '"/>';
        }
        s += '<circle cy="4.53" r="0.61" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
          /* The hub ring is the hand metal on every set, also when the seconds hand is coloured
           * (blue/red/green sheet photos); only needle, lume disc and ball take the second colour. */
          '<circle r="0.475" fill="none" stroke="' + h.color + '" stroke-width="0.61"/>' +
          '<circle r="0.17" fill="#20252b"/>';
      } else if (secStyle === 'blg-lancet') {
        /* Photo seconds (bliger-review/12-hands-nh35.jpg): a 0.40 mm needle with a short point,
         * a round hub boss 1.50 mm across with the pinion hole, and a kite counterweight that
         * runs from the boss back 4.4 mm to its point and is 1.36 mm wide at 3.4 mm. */
        var sPts = function (pts) { return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' '); };
        s += '<polygon points="' + sPts([[-0.20, 0.2], [0.20, 0.2], [0.17, -(h.len.s - 0.9)], [0, -h.len.s],
          [-0.17, -(h.len.s - 0.9)]]) + '" fill="' + secPaint + '" stroke="' + dark +
          '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
        s += '<polygon points="' + sPts([[-0.42, 0.8], [-0.42, 1.6], [-0.49, 2.0], [-0.55, 2.6], [-0.68, 3.4],
          [0, 4.4], [0.68, 3.4], [0.55, 2.6], [0.49, 2.0], [0.42, 1.6], [0.42, 0.8]]) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
        s += '<circle r="0.75" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>' +
          '<circle r="0.20" fill="#20252b"/>';
      } else if (secStyle === 'blg-ronda') {
        /* Photo seconds (photos/h_bliger_ronda_gmt.jpg, 9.38 px/mm): a ball tail 1.07 mm
         * across 4.75 mm behind the pivot, a hub washer 1.39 mm across with a 0.53 mm
         * bore, an open ring 1.60 mm across at 8.05 mm, and a needle to 13.60 mm. The
         * washer and the open ring carry the same dark outline as the needle. */
        var rss = h.len.s / 13.60;
        var rOut = 0.18;
        s += '<circle cy="' + (4.75 * rss).toFixed(2) + '" r="' + (0.53 * rss).toFixed(2) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        s += '<circle r="' + (0.48 * rss).toFixed(2) + '" fill="none" stroke="' + dark +
          '" stroke-opacity=".55" stroke-width="' + (0.43 * rss + rOut).toFixed(2) + '"/>';
        s += '<circle r="' + (0.48 * rss).toFixed(2) + '" fill="none" stroke="' + secPaint +
          '" stroke-width="' + (0.43 * rss).toFixed(2) + '"/>';
        s += '<circle cy="' + (-8.05 * rss).toFixed(2) + '" r="' + (0.67 * rss).toFixed(2) + '" fill="none" stroke="' + dark +
          '" stroke-opacity=".55" stroke-width="' + (0.27 * rss + rOut).toFixed(2) + '"/>';
        s += '<circle cy="' + (-8.05 * rss).toFixed(2) + '" r="' + (0.67 * rss).toFixed(2) + '" fill="none" stroke="' + secPaint +
          '" stroke-width="' + (0.27 * rss).toFixed(2) + '"/>';
      } else if (secStyle === 'mercedes') {
        if (merCustomSec) {
          /* Photo GMT Mercedes seconds (h_gmt_mercedes): a black needle with a capsule lume
           * window in a wider paddle, and an open ring counterweight on a thin tail. */
          var mcr = merCustomSec.tailRing, mcw = merCustomSec.window;
          var mcCy = Number(mcr.at), mcR = Number(mcr.outerR) - Number(mcr.tube) / 2;
          var mcTailEnd = mcCy - Number(mcr.outerR);
          s += '<line x1="0" y1="0" x2="0" y2="' + mcTailEnd.toFixed(2) + '" stroke="' + dark +
            '" stroke-opacity=".55" stroke-width=".30" stroke-linecap="round"/>' +
            '<line x1="0" y1="0" x2="0" y2="' + mcTailEnd.toFixed(2) + '" stroke="' + secPaint +
            '" stroke-width=".12" stroke-linecap="round"/>' +
            '<circle cy="' + mcCy.toFixed(2) + '" r="' + mcR.toFixed(2) + '" fill="none" stroke="' + dark +
            '" stroke-opacity=".55" stroke-width="' + (Number(mcr.tube) + 0.18).toFixed(2) + '"/>' +
            '<circle cy="' + mcCy.toFixed(2) + '" r="' + mcR.toFixed(2) + '" fill="none" stroke="' + secPaint +
            '" stroke-width="' + Number(mcr.tube).toFixed(2) + '"/>';
          var mcSide = merCustomSec.blade.map(function (p) { return [Number(p[0]), -Number(p[1])]; });
          var mcOutline = mcSide.concat(mcSide.slice(1).reverse().map(function (p) { return [-p[0], p[1]]; }));
          s += '<polygon points="' + mcOutline.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
            '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".08" stroke-linejoin="round"/>';
          if (hl) {
            s += '<rect x="' + (-Number(mcw.w) / 2).toFixed(2) + '" y="' + (-Number(mcw.to)).toFixed(2) +
              '" width="' + Number(mcw.w).toFixed(2) + '" height="' + (Number(mcw.to) - Number(mcw.from)).toFixed(2) +
              '" rx="' + (Number(mcw.w) / 2).toFixed(2) + '" fill="' + hl + '"/>';
          }
        } else {
        /* Lume dot in a metal ring, a little below mid-hand, and a small round counterweight.
         * mercedesGeo.s sets the ring size, lume share, position and ball tail of a set. */
        var merCy = -h.len.s * (mgs && mgs.dot !== undefined ? mgs.dot : 0.555);
        var merR = h.len.s * (mgs && mgs.ring !== undefined ? mgs.ring : 0.062);
        var merLume = mgs && mgs.lume !== undefined ? mgs.lume : 0.55;
        var merBall = h.len.s * (mgs && mgs.ball !== undefined ? mgs.ball : 0.048);
        s += '<circle cy="' + merCy.toFixed(2) + '" r="' + merR.toFixed(2) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        if (hl) {
          s += '<circle cy="' + merCy.toFixed(2) + '" r="' + (merR * merLume).toFixed(2) + '" fill="' + hl + '"/>';
        }
        s += '<circle cy="' + secTail.toFixed(2) + '" r="' + merBall.toFixed(2) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        }
      } else if (secStyle === 'pencil' && h.pencilSec) {
        /* Photo pencil seconds: a thin needle, a round hub dot, a long stem and a crescent
         * counterweight that opens away from the pivot, with no lume (h_gmt_pencil). */
        var ps = h.pencilSec;
        var psBoss = Number(ps.bossR), psMoon = Number(ps.moonR);
        var psOut = Number(ps.moonOut), psIn = Number(ps.moonIn), psGap = Number(ps.moonGap);
        var psMid = (psOut + psIn) / 2;
        var psAng = psGap * Math.PI / 180;
        var psA1 = Math.PI / 2 + psAng, psA2 = Math.PI / 2 - psAng;
        var psX1 = (psMid * Math.cos(psA1)).toFixed(2), psY1 = (psMoon + psMid * Math.sin(psA1)).toFixed(2);
        var psX2 = (psMid * Math.cos(psA2)).toFixed(2), psY2 = (psMoon + psMid * Math.sin(psA2)).toFixed(2);
        s += '<line x1="0" y1="' + psMoon.toFixed(2) + '" x2="0" y2="' + (-h.len.s).toFixed(2) + '" stroke="' + dark +
          '" stroke-opacity=".5" stroke-width="' + (Number(ps.needle) + 0.16).toFixed(2) + '" stroke-linecap="round"/>' +
          '<line x1="0" y1="' + psMoon.toFixed(2) + '" x2="0" y2="' + (-h.len.s).toFixed(2) + '" stroke="' + secPaint +
          '" stroke-width="' + Number(ps.needle).toFixed(2) + '" stroke-linecap="round"/>' +
          '<circle cy="0" r="' + psBoss.toFixed(2) + '" fill="' + secPaint + '" stroke="' + dark +
          '" stroke-opacity=".5" stroke-width=".1"/>' +
          '<path d="M' + psX1 + ',' + psY1 + ' A' + psMid.toFixed(2) + ',' + psMid.toFixed(2) + ' 0 1 1 ' + psX2 + ',' + psY2 +
          '" fill="none" stroke="' + secPaint + '" stroke-width="' + (psOut - psIn).toFixed(2) + '" stroke-linecap="round"/>';
      } else if (secStyle === 'leaf' && h.leafSec) {
        /* Rose-gold leaf seconds: a thin needle that widens toward the pivot, a round hub
         * boss with a pin hole and a paddle tail with a bevelled end (h_leaf_rose photo). */
        var ls = h.leafSec;
        var lsTip = Number(ls.needleTip), lsHub = Number(ls.needleHub);
        s += '<polygon points="' + [[-lsTip, -h.len.s], [lsTip, -h.len.s], [lsHub, 0], [-lsHub, 0]]
          .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
          '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
        s += '<polygon points="' + [[-Number(ls.tailW0), 0], [Number(ls.tailW0), 0],
          [Number(ls.tailW1), Number(ls.wideAt)], [0, Number(ls.tail)],
          [-Number(ls.tailW1), Number(ls.wideAt)]]
          .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
          '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
        s += '<circle r="' + Number(ls.bossR).toFixed(2) + '" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        s += '<circle r="' + Number(ls.holeR).toFixed(2) + '" fill="#6b5a2c" stroke="#000" stroke-opacity=".35" stroke-width=".08"/>';
      } else if (secStyle === 'dauphine' && h.dauphineSec) {
        /* Pitched dauphine seconds: a flat needle that narrows to the tip, a round hub boss
         * and a short paddle tail, with no lume dot (h_dauphine_gilt photo). */
        var ds = h.dauphineSec;
        var dsHub = Number(ds.needleHub), dsTip = Number(ds.needleTip);
        /* A `blade` table of [distance from pivot, half width] pairs draws a needle whose
         * taper changes along its length; without it the needle tapers in one straight line. */
        var dsPts;
        if (ds.blade) {
          dsPts = ds.blade.map(function (p) { return [Number(p[1]), -Number(p[0])]; });
          dsPts.push([0, -h.len.s]);
          dsPts = dsPts.concat(dsPts.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
        } else {
          dsPts = [[-dsTip, -h.len.s], [dsTip, -h.len.s], [dsHub, 0], [-dsHub, 0]];
        }
        s += '<polygon points="' + dsPts
          .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
          '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1" stroke-linejoin="round"/>';
        s += '<rect x="' + (-Number(ds.tailW) / 2).toFixed(2) + '" y="0" width="' + Number(ds.tailW).toFixed(2) +
          '" height="' + Number(ds.tail).toFixed(2) + '" rx="0.24" fill="' + secPaint +
          '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        if (ds.bossR) {
          s += '<circle r="' + Number(ds.bossR).toFixed(2) + '" fill="' + secPaint +
            '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        }
      } else if (secStyle === 'snowflake') {
        /* Photo seconds (photos/h_gmt_snow.jpg, 11.36 px/mm): a 0.30 mm needle with an open
         * diamond lume frame 2.20 mm wide at 8.45 mm from the pivot (lume diamond 1.32 x 1.40 mm),
         * a 1.88 mm round hub with a small pin hole, and a 0.62 mm grey tail to 3.50 mm behind
         * the pivot. */
        var sfS = h.len.s / 11.8;
        var sfCy = -8.45 * sfS;
        s += '<rect x="' + (-0.31 * sfS).toFixed(2) + '" y="' + (0.85 * sfS).toFixed(2) + '" width="' +
          (0.62 * sfS).toFixed(2) + '" height="' + (2.65 * sfS).toFixed(2) + '" rx="' + (0.05 * sfS).toFixed(2) +
          '" fill="' + shade(secPaint, -0.34) + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".1"/>';
        s += '<polygon points="0,' + (sfCy - 1.15 * sfS).toFixed(2) + ' ' + (1.10 * sfS).toFixed(2) + ',' + sfCy.toFixed(2) +
          ' 0,' + (sfCy + 1.15 * sfS).toFixed(2) + ' ' + (-1.10 * sfS).toFixed(2) + ',' + sfCy.toFixed(2) +
          '" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".5" stroke-width=".12"/>';
        if (hl) {
          s += '<polygon points="0,' + (sfCy - 0.70 * sfS).toFixed(2) + ' ' + (0.66 * sfS).toFixed(2) + ',' + sfCy.toFixed(2) +
            ' 0,' + (sfCy + 0.70 * sfS).toFixed(2) + ' ' + (-0.66 * sfS).toFixed(2) + ',' + sfCy.toFixed(2) +
            '" fill="' + hl + '"/>';
        }
        s += '<circle r="' + (0.94 * sfS).toFixed(2) + '" fill="' + secPaint + '" stroke="' + dark +
          '" stroke-opacity=".5" stroke-width=".1"/>';
        s += '<circle r="' + (0.12 * sfS).toFixed(2) + '" fill="#20252b"/>';
      } else {
        s += '<circle cy="' + (-h.len.s * 0.74) + '" r="0.6" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".55" stroke-width=".12"/>' +
          '<circle cy="2.1" r="0.85" fill="' + secPaint + '" stroke="' + dark + '" stroke-opacity=".55" stroke-width=".12"/>';
      }
      s += '</g>';
    }

    if (mv && mv.gmt && h.bores && h.bores.gmt) {
      var gmtAng = (((time.h + GMT_OFFSET) % 24) + time.m / 60) * 15;
      s += '<g transform="rotate(' + gmtAng + ')">' + gmtHandSvg(h.len.gmt, h.gmtColor || h.color, h.color, h.style, h) + '</g>';
    }

    if (h.style === 'blg-8215' || h.style === 'blg-snow' || h.style === 'blg-lancet' || h.style === 'snowflake' || h.ownHub) {
      /* The 8215, snowflake and lancet sets draw their own hub on each hand (open ring bases, or
       * the lancet round bore hole and the seconds boss); a ring-hub set with `ownHub` draws its
       * open ring hubs itself (h_7750), so the stack is the hub. */
    } else {
      s += '<circle r="1.15" fill="' + h.color + '" stroke="#000" stroke-opacity=".28" stroke-width="0.12"/>';
      if (h.chronoLollipop && h.chronoLollipop.hubR) {
        var clh = h.chronoLollipop;
        s += '<circle r="' + Number(clh.hubR).toFixed(2) + '" fill="none" stroke="' + (h.chronoColor || '#c0392b') +
          '" stroke-width="' + Number(clh.hubW || 0.26).toFixed(2) +
          (clh.hubOpacity !== undefined ? '" stroke-opacity="' + Number(clh.hubOpacity).toFixed(2) : '') + '"/>';
      }
      s += '<circle r="0.42" fill="#20252b"/>';
    }
    s += '</g>';
    return s;
  }

  /* ---------------- canvas ---------------- */

  /* The watch itself, layer over layer, drawn around the centre: one drawing for the window and
   * for the picture saved from it, so the two cannot come apart. */
  function watchPartsSvg() {
    var cs = partOf(state, 'case');
    var dl = partOf(state, 'dial');
    var hd = partOf(state, 'hands');
    var bz = partOf(state, 'bezel');
    var cr = partOf(state, 'crystal');
    var cw = partOf(state, 'crown');
    var st = partOf(state, 'strap');
    var mv = partOf(state, 'movement');

    var r = cs ? cs.dia / 2 : 20;
    var lugW = cs ? cs.lugWidth : 20;
    var crR = cr ? cr.dia / 2 : (cs ? cs.crystalDia / 2 : 15.75);

    var out = [];
    out.push('<ellipse cx="0" cy="' + (r * 0.6) + '" rx="' + (r * 1.3) + '" ry="3.4" fill="#000" opacity=".55" filter="url(#softBlur)"/>');
    out.push(strapSvg(st, r, lugW));
    out.push(crownSvg(cw, cs, r));
    out.push(pusherSvg(cs, r));
    out.push(caseSvg(cs, r, lugW, springBarsShown(st)));
    if (!partOf(state, 'chapter')) out.push(rehautSvg(dl, crR, cs));
    out.push(dialSvg(dl));
    /* the ring laps over the dial edge, so it is drawn after the dial */
    out.push(chapterSvg(partOf(state, 'chapter'), crR));
    out.push(bz
      ? '<g data-bezel="' + (bz.scale || 'none') + '" data-profile="' + (bz.profile || 'flat') +
        '" data-material="' + (bz.material || 'steel') + '">' + bezelSvg(bz, cs, r, crR) + '</g>'
      : (cs && cs.fixedBezel
        ? '<g data-bezel="fixed" data-scale="' + cs.fixedBezel.scale + '">' + bezelSvg(bz, cs, r, crR) + '</g>'
        : bezelSvg(bz, cs, r, crR)));
    if (cr) out.push(glassSvg(cr, crR, cs));
    out.push('<g id="hands">' + handsSvg(hd, dl, mv, state.time) + '</g>');
    return out.join('');
  }

  function renderCanvas() {
    el.canvas.innerHTML = '<svg class="watchsvg" viewBox="0 0 56 74" preserveAspectRatio="xMidYMid meet">' +
      defs() + '<g transform="translate(' + CX + ',' + CY + ')">' + watchPartsSvg() + '</g></svg>';
    bindCanvas();
  }

  /* ---------------- a picture to share ---------------- */

  /* Hobbyists post renders, and the window was the only place the assembled watch was drawn: a
   * PDF needs a sheet around it, and the dial SVG is the dial alone. This saves the watch itself
   * as one PNG on the stage's dark backdrop. The drawing is in millimetres, so 1 mm of it is
   * 1 mm of the picture and the dpi is written into the file: a print at 100% comes out at the
   * real size. The frame is 56 x 92 mm, which holds the strap ends the window crops. */
  var PICTURE_W = 56, PICTURE_H = 92, PICTURE_DPI = 600;

  function pictureText(text) {
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function watchPictureSvg(name) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + PICTURE_W + 'mm" height="' + PICTURE_H +
      'mm" viewBox="0 0 ' + PICTURE_W + ' ' + PICTURE_H + '">' +
      '<title>' + pictureText(name || 'Watch design') + ' · Watch Studio</title>' +
      defs() +
      '<rect x="0" y="0" width="' + PICTURE_W + '" height="' + PICTURE_H + '" fill="url(#sharebg)"/>' +
      '<g transform="translate(' + (PICTURE_W / 2) + ',' + (PICTURE_H / 2) + ')">' +
      watchPartsSvg() + '</g>' +
      '<rect x="0" y="0" width="' + PICTURE_W + '" height="16" fill="url(#sharefade)"/>' +
      '<rect x="0" y="' + (PICTURE_H - 16) + '" width="' + PICTURE_W + '" height="16" fill="url(#sharefade)"' +
      ' transform="rotate(180 ' + (PICTURE_W / 2) + ' ' + (PICTURE_H - 8) + ')"/>' +
      '</svg>';
  }

  /* The drawing as pixels: the browser rasterises the same SVG, so the picture is the preview at
   * any size rather than a second drawing. 600 dpi keeps a 40 mm case at 945 px. */
  function picturePng(svg) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var width = Math.round(PICTURE_W * PICTURE_DPI / 25.4);
        var height = Math.round(PICTURE_H * PICTURE_DPI / 25.4);
        var canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve({ data: canvas.toDataURL('image/png'), width: width, height: height });
      };
      img.onerror = function () { reject(new Error('no picture')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  /* `answer` is a check run's stand-in for the save dialog, as with the other files. */
  function saveWatchPicture(answer) {
    if (!window.desktop || typeof window.desktop.savePicture !== 'function') {
      toast('Saving a picture needs the desktop app.');
      return Promise.resolve(false);
    }
    var name = 'watch-' + dialSlug(designName()) + '.png';
    return picturePng(watchPictureSvg(designName())).then(function (png) {
      return window.desktop.savePicture({
        name: name, data: png.data, dpi: PICTURE_DPI, answer: answer
      });
    }).then(function (res) {
      if (res && res.saved) {
        toast('Saved ' + res.name + ' — ' + res.width + ' × ' + res.height + ' px at ' + res.dpi +
          ' dpi, so it prints at ' + PICTURE_W + ' × ' + PICTURE_H + ' mm.');
        return true;
      }
      if (res && res.error) toast('The picture could not be saved.');
      return false;
    }, function () {
      toast('The picture could not be drawn.');
      return false;
    });
  }

  /* Dragging changes nothing but the time, so only the hands are redrawn. Rebuilding
   * the whole dial on each pointer move re-parses the case, strap and dial — and an
   * uploaded logo with it, which is megabytes — and that is what makes a drag fall
   * behind the pointer on a custom dial. */
  function renderHands() {
    var g = el.canvas.querySelector('#hands');
    if (!g) return false;
    g.innerHTML = handsSvg(partOf(state, 'hands'), partOf(state, 'dial'),
      partOf(state, 'movement'), state.time);
    return true;
  }

  function bindCanvas() {
    var svg = el.canvas.querySelector('svg');
    if (!svg) return;
    var dragging = false;

    function setTime(e) {
      var ctm = svg.getScreenCTM();
      if (!ctm) return;
      var p = svg.createSVGPoint();
      p.x = e.clientX;
      p.y = e.clientY;
      var q = p.matrixTransform(ctm.inverse());
      var dx = q.x - CX, dy = q.y - CY;
      if (Math.abs(dx) < 0.4 && Math.abs(dy) < 0.4) return;
      var ang = Math.atan2(dx, -dy) * 180 / Math.PI;
      if (ang < 0) ang += 360;
      var mins = Math.round(ang / 360 * 720);
      if (mins >= 720) mins = 0;
      var nextH = Math.floor(mins / 60) % 12;
      var nextM = mins % 60;
      if (nextH === state.time.h && nextM === state.time.m) return;
      /* One drag is one undo step: moves within 800 ms share the `bench-time` group. */
      rememberBench('moving the hands', 'bench-time');
      state.time.h = nextH;
      state.time.m = nextM;
      if (!renderHands()) renderCanvas();
      renderClock();
      save();
    }

    svg.addEventListener('pointerdown', function (e) {
      dragging = true;
      try { svg.setPointerCapture(e.pointerId); } catch (err) {}
      setTime(e);
    });
    svg.addEventListener('pointermove', function (e) { if (dragging) setTime(e); });
    svg.addEventListener('pointerup', function () { dragging = false; });
    svg.addEventListener('pointercancel', function () { dragging = false; });
  }

  function renderClock() {
    el.clock.textContent = fmtTime();
  }

  /* ---------------- build presets ---------------- */

  /* The template is a lookup, not a row of buttons: six equal cards in the tray cut the longer
   * names off — "Daytona" was reading as "Dayto…" — and the name is the one thing the
   * control has to show in full. The blurbs stay, as the line under the picker. */
  function renderBuilds() {
    if (!el.builds || typeof BUILDS === 'undefined') return;
    var current = null;
    el.builds.innerHTML = BUILDS.map(function (b) {
      if (b.id === state.style) current = b;
      return '<option value="' + b.id + '"' + (b.id === state.style ? ' selected' : '') + '>' +
        esc(b.name) + '</option>';
    }).join('');
    if (el.buildblurb) el.buildblurb.textContent = current ? current.blurb : '';
  }

  /* A template is a whole starting watch, so choosing one starts a new design: the parts are
   * replaced, the saved design on the bench is left in the library, and the bench is unnamed
   * until Save is pressed. `opts.toMovement` opens the Movement tab, and `opts.startedOver`
   * words the toast for the Start over button. */
  function startFromTemplate(id, opts) {
    var b = null;
    for (var i = 0; i < BUILDS.length; i++) if (BUILDS[i].id === id) b = BUILDS[i];
    if (!b) return false;
    opts = opts || {};
    var prior = projectEntry();
    rememberBench('the ' + b.name + ' template');
    rememberFile('');
    state.style = b.id;
    CATEGORIES.forEach(function (c) { state[c.key] = b.parts[c.key] || null; });
    state.project = null;
    state.tools = false;
    el.tools.checked = false;
    state.proof = {};
    el.designname.value = '';
    /* keep the saved dials selectable on the new template's movement */
    syncLibraryDials();
    state.time = { h: 10, m: 10, s: 38 };
    if (opts.toMovement) activeTab = 'movement';
    moreTabsOpen = false;
    /* The tray stays on the tab that was open for the lookup: a template change already
     * replaces every part, so moving the reader off the dial tray as well makes their saved
     * dials look lost. */
    save();
    renderAll();
    undoable((opts.startedOver
      ? 'Started over from the ' + b.name + ' template — ' + b.blurb + '.'
      : 'Started a new watch from the ' + b.name + ' template — ' + b.blurb + '.') +
      (prior ? ' “' + prior.name + '” stays in the library.' : '') +
      (state.library.length && activeTab !== 'dial'
        ? ' Your ' + state.library.length + ' saved dial' + (state.library.length === 1 ? ' is' : 's are') + ' on the Dial tab.'
        : ''));
    return true;
  }

  /* ---------------- tray ---------------- */

  function cardHtml(o) {
    var cls = 'card' + (o.sel ? ' sel' : '') + (o.res.level === 'block' ? ' blocked' : '');
    var fit = o.res.level === 'block'
      ? '<span class="fit block">won\'t fit</span>'
      : o.res.level === 'warn'
        ? '<span class="fit warn">check fit</span>'
        : '<span class="fit ok">fits</span>';
    var reason = '';
    if (o.res.level === 'block') reason = '<div class="preason">' + esc(o.res.msg) + '</div>';
    else if (o.res.level === 'warn') reason = '<div class="preason warn">' + esc(o.res.msg) + '</div>';

    return '<button class="' + cls + '" data-cat="' + o.cat + '" data-id="' + o.id + '"' +
      (o.res.level === 'block' ? ' aria-disabled="true"' : '') + '>' +
      '<div class="ptop"><span class="pname">' + esc(o.name) + '</span>' +
      '<span class="pprice">' + (o.price ? money(o.price) : (o.quote ? 'quote' : '—')) + '</span></div>' +
      '<div class="pspec">' + esc(o.spec) + '</div>' +
      '<div class="pfoot"><span class="chip">' + esc(o.supplier) + '</span>' + fit + '</div>' +
      reason + '</button>';
  }

  /* Two technician tabs stay out of the first row until they are asked for: the adapter is
   * only for a quartz movement in an NH case, and the chapter ring only where the seat takes
   * one. The More button shows them beside the other tabs; Less hides them again. */
  var EXTRA_TABS = { adapter: true, chapter: true };
  var moreTabsOpen = false;

  function tabButton(c) {
    var chosen = partOf(state, c.key);
    return '<button class="tab' + (c.key === activeTab ? ' on' : '') + '" data-tab="' + c.key + '">' +
      c.label + (chosen ? '' : '<span class="dot"></span>') + '</button>';
  }

  function renderTabs() {
    var extraActive = !!EXTRA_TABS[activeTab];
    var showExtras = moreTabsOpen || extraActive;
    var main = CATEGORIES.filter(function (c) { return !EXTRA_TABS[c.key]; });
    var extra = CATEGORIES.filter(function (c) { return EXTRA_TABS[c.key]; });
    var html = main.map(tabButton).join('');
    if (showExtras) html += extra.map(tabButton).join('');
    html += '<button class="tab moretab" id="tabmore" type="button" aria-expanded="' +
      (showExtras ? 'true' : 'false') + '" title="' +
      (showExtras ? 'Hide the spacer adapter and chapter ring tabs' : 'Show the spacer adapter and chapter ring tabs') +
      '">' + (showExtras ? 'Less' : 'More') + '</button>';
    el.tabs.innerHTML = html;
  }

  function renderCards() {
    var cat = activeTab;
    var catDef = null;
    CATEGORIES.forEach(function (c) { if (c.key === cat) catDef = c; });
    var hint = catDef ? catDef.hint : '';
    if (cat === 'movement') {
      var sb = styleBuild(state);
      if (sb && sb.needs) {
        hint += ' ' + sb.name + ' template — only ' + FUNC_LABEL[sb.needs] + ' movements are listed.';
      }
    }
    el.trayhint.textContent = hint;

    var html = '';

    /* Parts the user added from a supplier link sit above the catalogue, each with its
     * listing a click away and a two-step Delete, the same way a saved dial does. */
    var customs = state.customParts.filter(function (p) { return p.cat === cat; });
    if (customs.length) {
      html += '<div class="libstrip libcustom"><div class="libhead">' +
        '<span>Your parts from supplier links</span><span>' + customs.length + '</span></div>' +
        customs.map(function (p) {
          var armed = armedCustom === p.id;
          return '<div class="librow"><span class="libname" title="' + esc(p.name) + '">' + esc(p.name) + '</span>' +
            '<button class="ghost tiny" data-cp-open="' + esc(p.id) + '">Open</button>' +
            '<button class="ghost tiny' + (armed ? ' arming' : '') + '" data-cp-del="' + esc(p.id) + '">' +
            (armed ? 'Sure?' : 'Delete') + '</button></div>';
        }).join('') + '</div>';
    }

    if (cat === 'dial') {
      /* The count is on show at every size, including none: the cap is the reason the panel is
       * worth a look, and an empty strip is where a new design will appear. */
      var full = state.library.length >= LIB_MAX;
      html += '<div class="libstrip"><div class="libhead">' +
        '<span>Your saved dials</span><span class="libcap">' + state.library.length + ' of ' + LIB_MAX +
        (full ? ' — full' : '') + '</span></div>' +
        (state.library.length
          ? state.library.map(function (e) {
            var nm = esc(e.design.name || 'Custom dial');
            var armed = armedDelete === e.id;
            return '<div class="librow"><span class="libname" title="' + nm + '">' + nm + '</span>' +
              '<button class="ghost tiny' + (armed ? ' arming' : '') + '" data-lib-del="' + esc(e.id) + '">' +
              (armed ? 'Sure?' : 'Delete') + '</button></div>';
          }).join('')
          : '<p class="hint libempty">None saved yet — a design you use from the designer is kept here.</p>') +
        '</div>';
      var fittedDial = libraryEntry(state.dial);
      var gate = designGate();
      html += '<button class="card designcard' + (gate.ok ? '' : ' blocked') + '" data-action="design"' +
        (gate.ok ? '' : ' aria-disabled="true"') + '>' +
        '<div class="ptop"><span class="pname">' + (fittedDial ? 'Edit your custom dial' : 'Design your own dial') +
        '</span><span class="pprice">spec + SVG</span></div>' +
        '<div class="pspec">' + (fittedDial
          ? esc(fittedDial.design.name || 'Custom dial') + ' — open to tweak it, save a variant or export the maker sheet'
          : state.library.length
            ? state.library.length + ' saved — the designer starts from the dial you have fitted'
            : 'Colour, finish, indices and text — export a maker-ready sheet') +
        '</div>' +
        '<div class="pfoot"><span class="chip">Custom maker</span><span class="fit ok">design</span></div>' +
        (gate.ok ? '' : '<div class="preason">' + (gate.reason || 'Choose ' + gate.missing.join(' and ') +
          ' first — the dial is cut to fit them.') + '</div>') + '</button>';
    }

    if (cat === 'bezel' || cat === 'crown' || cat === 'chapter' || cat === 'adapter') {
      var res = { level: 'ok', msg: '' };
      if (cat === 'bezel') {
        var cs = partOf(state, 'case');
        if (cs && cs.bezelRecess) {
          res = { level: 'warn', msg: 'This case has a ' + cs.bezelRecess + ' mm bezel recess — leaving it bare shows a ring in the case\'s own finish.' };
        }
      }
      html += cardHtml({
        cat: cat, id: '', price: 0, supplier: '—', sel: !state[cat], res: res,
        name: cat === 'chapter' ? 'No chapter ring' : cat === 'adapter' ? 'No spacer adapter' : 'No ' + cat,
        spec: cat === 'bezel'
          ? ((partOf(state, 'case') && partOf(state, 'case').fixedBezel)
            ? 'Use the bezel that came with the case' : 'Leave the case ring bare')
          : cat === 'chapter' ? 'Leave the crystal seat bare'
            : cat === 'adapter' ? 'Mount the movement directly in a case cut for its own footprint'
              : 'Use the crown that came with the case'
      });
    }

    var list = (cat === 'movement' ? movementsForStyle(state) : listFor(cat)).slice();
    if (cat === 'movement') {
      /* never hide the movement that is already fitted, even if the style changed */
      var cur = partOf(state, 'movement');
      if (cur && !list.some(function (m) { return m.id === cur.id; })) list.unshift(cur);
    }
    var scored = list.map(function (p) {
      return { p: p, res: compat(cat, p, state) };
    });
    scored.sort(function (a, b) {
      var rank = { ok: 0, warn: 1, block: 2 };
      return rank[a.res.level] - rank[b.res.level];
    });

    scored.forEach(function (x) {
      html += cardHtml({
        cat: cat, id: x.p.id, name: x.p.name, price: x.p.price, supplier: x.p.supplier,
        spec: x.p.spec, quote: x.p.quote, sel: state[cat] === x.p.id, res: x.res
      });
    });

    if (CUSTOM_CATS[cat]) {
      html += '<button class="card addcard" data-action="add-part">' +
        '<div class="ptop"><span class="pname">Add a ' + cat + ' from a supplier link</span>' +
        '<span class="pprice">paste a URL</span></div>' +
        '<div class="pspec">Paste a product page, then give it a name, price and size. ' +
        'It joins this tray and the build sheet links straight to it.</div>' +
        '<div class="pfoot"><span class="chip">your supplier</span><span class="fit ok">add</span></div></button>';
    }

    el.cards.innerHTML = html;
  }

  /* ---------------- layers + fit notes ---------------- */

  function renderLayers() {
    var html = CATEGORIES.map(function (c) {
      var p = partOf(state, c.key);
      var res = p ? compat(c.key, p, state) : { level: 'none', msg: '' };
      var label = !p ? (c.required ? 'not chosen' : 'none') : p.name;
      var badge = !p
        ? '<span class="badge none">' + (c.required ? 'missing' : 'optional') + '</span>'
        : '<span class="badge ' + res.level + '">' +
          (res.level === 'ok' ? 'fits' : res.level === 'warn' ? 'check' : 'no fit') + '</span>';
      return '<button class="layer' + (c.key === activeTab ? ' active' : '') + '" data-goto="' + c.key + '">' +
        '<span><span class="lname">' + c.label + '</span>' +
        '<span class="lpart' + (p ? '' : ' empty') + '">' + esc(label) + '</span></span>' +
        badge + '</button>';
    }).join('');
    el.layers.innerHTML = html;
  }

  /* The fit check, on the bench or on a build held in the library: `from` is any object shaped
   * like the bench (a library build's parts, style and tools), so a comparison can ask the same
   * questions without adopting anything. */
  function fitNotes(from) {
    var s = from || state;
    var notes = [];
    CATEGORIES.forEach(function (c) {
      var p = partOf(s, c.key);
      if (!p) {
        if (c.required) notes.push({ level: 'block', text: c.label + ' not chosen yet.' });
        return;
      }
      var res = compat(c.key, p, s);
      if (res.level === 'warn') notes.push({ level: 'warn', text: c.label + ': ' + res.msg });
    });

    /* The hand stack is measured across four parts, so it is its own note rather than a
     * compat result on any one of them. */
    var clearance = handClearance(s);
    if (clearance && clearance.warn) {
      notes.push({ level: 'warn', kind: 'stack', text: 'Hand clearance: ' + clearance.msg });
    }

    if (!notes.length) {
      var h = buildHeight(s);
      notes.push({ level: 'ok', text: 'Everything on the bench fits' + (h ? ' — about ' + h + ' mm thick on the wrist.' : '.') });
    }
    return notes;
  }

  function renderFitNotes() {
    var notes = fitNotes();
    el.fitnotes.innerHTML = notes.map(function (n) {
      return '<div class="note ' + n.level + '">' + esc(n.text) + '</div>';
    }).join('');
    /* The visible notes are redrawn whole on every change, so they are not a live region: a
     * reader would hear the list again and again. One hidden sentence says what changed, and
     * only when it changes — the same words twice are not an announcement. */
    if (el.fitsay) {
      var say = fitSay(notes);
      if (el.fitsay.textContent !== say) el.fitsay.textContent = say;
    }
    var fitstate = document.getElementById('fitstate');
    if (fitstate) {
      var issues = notes.filter(function (n) { return n.level !== 'ok'; }).length;
      fitstate.textContent = issues ? '· ' + issues + ' to check' : '· fits';
    }
  }

  /* ---------------- the proof checklist ---------------- */

  /* Every item is shown, ticked or not: the one a maker needs to see is the one nobody has
   * answered yet. A tick carries its day, which is what the sheet and the maker's file print,
   * so "confirmed" is never a claim without a date. */
  function renderProof() {
    if (!el.proof) return;
    var lines = proofLines(state.proof);
    var done = proofTicked(state.proof);
    if (el.proofcount) {
      el.proofcount.textContent = done + ' of ' + lines.length;
      el.proofcount.className = done === lines.length ? 'chip ok' : 'muted';
    }
    el.proof.innerHTML = lines.map(function (l) {
      return '<label class="proofrow' + (l.ticked ? ' done' : '') + '" title="' + esc(l.note) + '">' +
        '<input type="checkbox" data-proof="' + esc(l.id) + '"' + (l.ticked ? ' checked' : '') + '> ' +
        '<span class="prooflabel">' + esc(l.label) +
        (l.ticked && l.atWords ? ' <span class="proofday">' + esc(l.atWords) + '</span>' : '') +
        '</span></label>';
    }).join('');
  }

  function toggleProof(id, on) {
    var known = proofItems().some(function (i) { return i.id === id; });
    if (!id || !known) return;
    var p = proofState(state.proof);
    if (on) {
      if (!p[id]) {
        var today = new Date();
        p[id] = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') +
          '-' + String(today.getDate()).padStart(2, '0');
      }
    } else {
      delete p[id];
    }
    rememberBench(on ? 'ticking the proof checklist' : 'unticking the proof checklist');
    state.proof = p;
    renderProof();
    save();
    syncBenchHistoryButtons();
  }

  /* ---------------- watch designs ---------------- */

  function buildSnapshot() {
    var parts = {};
    CATEGORIES.forEach(function (c) { parts[c.key] = state[c.key] || null; });
    return {
      style: state.style,
      parts: parts,
      time: { h: state.time.h, m: state.time.m, s: state.time.s || 0 },
      tools: !!state.tools,
      /* The proof ticks belong to the build, not to the app: they travel in the library, in a
       * `.watchbuild` file and into the maker folder with the parts they describe. */
      proof: proofState(state.proof)
    };
  }

  function designName() {
    /* The library name wins: a saved design is a project, and its sheet should carry the name
     * its owner gave it rather than the name of the dial that happens to be on the bench. */
    if (state.project && state.project.name) return state.project.name;
    var e = libraryEntry(state.dial);
    if (e && e.design.name) return e.design.name;
    var b = styleBuild(state);
    return (b ? b.name : 'Watch') + ' design';
  }

  /* One line under the name: which style it was, its first two parts, when it was kept.
   * `partOf` already answers "what part is this id" against a parts object. */
  function designSubline(d) {
    var b = d.build || {};
    var style = styleBuild({ style: b.style });
    var names = CATEGORIES.map(function (c) { return partOf(b.parts || {}, c.key); })
      .filter(Boolean).map(function (p) { return p.name; });
    var when = d.savedAt ? new Date(d.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    return [style ? style.name : '', names.slice(0, 2).join(' · '), when].filter(Boolean).join(' · ');
  }

  /* ---------------- the build library ---------------- */

  /* A library entry is one saved build: its parts, time and toolkit, and the name it was
   * given. The bench is one entry at a time — `state.project` says which — so Save updates
   * that entry instead of piling up copies, Rename changes its name only when pressed, and
   * Duplicate starts a variant from it. Artwork is not copied: a build points at a saved
   * dial, the way it always has. */

  function projectEntry() {
    if (!state.project || !state.project.id) return null;
    for (var i = 0; i < state.designs.length; i++) {
      if (state.designs[i].id === state.project.id) return state.designs[i];
    }
    return null;
  }

  /* Everything in a build snapshot is set in one order, and the stored build was made the
   * same way, so a plain comparison says whether the bench still matches the library. */
  function projectDirty() {
    var e = projectEntry();
    if (!e) return false;
    return JSON.stringify(e.build) !== JSON.stringify(buildSnapshot());
  }

  function renderProjectLine() {
    if (!el.projectline) return;
    var e = projectEntry();
    var name = state.project && state.project.name;
    var cls = 'projectline';
    var text;
    if (!name) {
      text = 'Not in the library yet — name it and press Save.';
    } else if (!e) {
      text = '“' + name + '” is not in the library yet.';
    } else if (projectDirty()) {
      text = '“' + name + '” · unsaved changes';
      cls += ' dirty';
    } else {
      text = '“' + name + '” · saved';
    }
    el.projectline.textContent = text;
    /* The name is part of a report, and it changes here. */
    pushReportSnapshot();
    el.projectline.className = cls;
    el.designname.placeholder = name ? 'Rename this design' : 'Name this design';
    if (el.designrenamebtn) el.designrenamebtn.hidden = !e;
    if (el.designcomparebtn) el.designcomparebtn.hidden = state.designs.length < 2;
  }

  function createWatchDesign(name) {
    var clean = String(name || '').trim().slice(0, 30) || 'Watch design';
    var entry = {
      id: 'wd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: clean,
      savedAt: new Date().toISOString(),
      build: buildSnapshot()
    };
    state.designs.push(entry);
    state.project = { id: entry.id, name: entry.name };
    el.designname.value = '';
    renderDesigns();
    save();
    refocus('[data-design="' + entry.id + '"]');
    toast('Saved “' + entry.name + '” to the library.');
  }

  /* Which of a build's parts this copy of the app no longer knows. `applyBuildSnapshot` drops
   * them so an old build never opens with a broken part fitted, but a part that was in the file
   * and is gone from the catalogue is the one way a build quietly becomes a different watch — so
   * it is named, on the toast that opens it and on the row in the library. */
  function missingParts(build) {
    var parts = (build && build.parts) || {};
    var gone = [];
    CATEGORIES.forEach(function (c) {
      if (typeof parts[c.key] === 'string' && parts[c.key] && !partOf(parts, c.key)) gone.push(c.key);
    });
    return gone;
  }

  function missingNote(gone) {
    if (!gone.length) return '';
    return ' ' + gone.length + ' part' + (gone.length === 1 ? '' : 's') + ' in this design ' +
      (gone.length === 1 ? 'is' : 'are') + ' no longer in the catalogue: ' + gone.join(', ') + '.';
  }

  function missingTitle(gone) {
    return gone.length + ' part' + (gone.length === 1 ? ' is' : 's are') +
      ' no longer in the catalogue: ' + gone.join(', ');
  }

  function renderDesigns() {
    renderProjectLine();
    if (!state.designs.length) {
      el.designlist.innerHTML = '';
      return;
    }
    el.designlist.innerHTML = state.designs.map(function (d) {
      var armed = armedDesign === d.id;
      var current = !!(state.project && state.project.id === d.id);
      return '<div class="designitem' + (current ? ' current' : '') + '">' +
        '<button class="designload" data-design="' + esc(d.id) + '"' +
        (current ? ' aria-current="true"' : '') + ' title="Load ' + esc(d.name) + '">' +
        '<span class="dname">' + esc(d.name) + '</span>' +
        '<span class="dsub">' + esc(designSubline(d)) + '</span>' +
        (missingParts(d.build).length
          ? '<span class="dgone" title="' + esc(missingTitle(missingParts(d.build))) + '">' +
            missingParts(d.build).length + ' gone</span>'
          : '') +
        '</button>' +
        '<button class="ghost tiny' + (armed ? ' arming' : '') + '" data-design-del="' + esc(d.id) + '">' +
        (armed ? 'Sure?' : 'Delete') + '</button></div>';
    }).join('');
  }

  /* Same two-step as a saved dial: the first click only names the button "Sure?", so a
   * design cannot be lost to one stray click. */
  function markArmedDesign(id) {
    armedDesign = id;
    var btns = el.designlist.querySelectorAll('[data-design-del]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-design-del') === id;
      btns[i].textContent = on ? 'Sure?' : 'Delete';
      btns[i].classList.toggle('arming', on);
    }
  }

  function deleteWatchDesign(id) {
    var name = '';
    state.designs = state.designs.filter(function (d) {
      if (d.id !== id) return true;
      name = d.name;
      return false;
    });
    if (state.project && state.project.id === id) state.project = null;
    armedDesign = null;
    renderDesigns();
    refocus(state.designs.length ? '.designload' : '#designname');
    save();
    toast('Deleted “' + name + '” from the library.');
  }

  /* ---------------- compare two builds ---------------- */

  /* A read-only look at two builds from the library: what each costs and what the fit check
   * says about it. Choosing between two specs is the decision a build actually asks for, so it
   * gets its own view — and nothing here is adopted or saved, so looking cannot cost the work
   * on the bench. */

  /* A library build as something the engine can price and the fit check can read: its parts,
   * the style it was saved under, its toolkit. Nothing on the bench moves. */
  function buildStateOf(b) {
    var s = { style: b.style, time: b.time, tools: !!b.tools, proof: b.proof };
    CATEGORIES.forEach(function (c) {
      s[c.key] = partOf(b.parts || {}, c.key) ? b.parts[c.key] : null;
    });
    return s;
  }

  function compareSide(id) {
    var d = null;
    state.designs.forEach(function (x) { if (x.id === id) d = x; });
    var b = (d && d.build) || {};
    var s = buildStateOf(b);
    var priced = pricedList(s, b.tools);
    var notes = fitNotes(s).filter(function (n) { return n.level !== 'ok'; });
    return {
      name: d ? d.name : 'Not chosen',
      total: money(priced.total) + (priced.lines.some(function (l) { return l.quote; }) ? ' + dial quote' : ''),
      checked: priced.checked,
      requiredChosen: CATEGORIES.filter(function (c) { return c.required && !!partOf(s, c.key); }).length,
      requiredTotal: CATEGORIES.filter(function (c) { return c.required; }).length,
      clauses: fitClauses(notes),
      notes: notes
    };
  }

  function fillComparePickers() {
    var list = state.designs;
    var saved = state.project && list.some(function (d) { return d.id === state.project.id; })
      ? state.project.id : (list[0] ? list[0].id : '');
    var other = (list.filter(function (d) { return d.id !== saved; })[0] || list[0] || {}).id || '';
    function options(chosen) {
      return list.map(function (d) {
        return '<option value="' + esc(d.id) + '"' + (d.id === chosen ? ' selected' : '') + '>' +
          esc(d.name) + '</option>';
      }).join('');
    }
    el.cmpa.innerHTML = options(saved);
    el.cmpb.innerHTML = options(other);
  }

  function renderCompare() {
    var a = compareSide(el.cmpa.value);
    var b = compareSide(el.cmpb.value);
    function row(label, one, two) {
      return '<tr><th>' + esc(label) + '</th><td>' + one + '</td><td>' + two + '</td></tr>';
    }
    function fitCell(side) {
      return side.clauses.length
        ? esc(side.clauses.join(' and ')) + '.'
        : 'Nothing to fix — everything fits.';
    }
    function notesCell(side) {
      if (!side.notes.length) return '—';
      return '<ul class="cmnotes">' + side.notes.map(function (n) {
        return '<li class="' + n.level + '">' + esc(n.text) + '</li>';
      }).join('') + '</ul>';
    }
    function moneyCell(side) { return esc(side.total); }
    function dateCell(side) {
      return esc(side.checked ? 'Checked ' + isoDateWords(side.checked) : 'Not dated');
    }
    el.cmbody.innerHTML = '<table class="cmtable">' +
      '<thead><tr><th></th><th>' + esc(a.name) + '</th><th>' + esc(b.name) + '</th></tr></thead><tbody>' +
      row('Total', moneyCell(a), moneyCell(b)) +
      row('Prices', dateCell(a), dateCell(b)) +
      row('Required parts', a.requiredChosen + ' of ' + a.requiredTotal, b.requiredChosen + ' of ' + b.requiredTotal) +
      row('Fit', fitCell(a), fitCell(b)) +
      row('What needs attention', notesCell(a), notesCell(b)) +
      '</tbody></table>';
  }

  function openCompare() {
    if (state.designs.length < 2) {
      toast(state.designs.length ?
        'Two saved designs are needed to compare — the library has one.' :
        'Two saved designs are needed to compare — the library is empty.');
      return;
    }
    fillComparePickers();
    renderCompare();
    el.compare.hidden = false;
    refocus('#cmpa');
  }

  function closeCompare() {
    el.compare.hidden = true;
    refocus('#designcomparebtn');
  }

  /* Save updates the build the bench is, or adds one when the bench has never been named.
   * A name typed into the field never renames the current entry: Rename is its own control. */
  function saveWatchDesign() {
    var typed = el.designname.value.trim();
    var e = projectEntry();
    if (!e) { createWatchDesign(typed || designName()); return; }
    e.savedAt = new Date().toISOString();
    e.build = buildSnapshot();
    state.project = { id: e.id, name: e.name };
    renderDesigns();
    save();
    refocus('[data-design="' + e.id + '"]');
    toast(typed && typed !== e.name
      ? 'Saved “' + e.name + '”. Use Rename to change the name.'
      : 'Saved “' + e.name + '”.');
  }

  /* Renaming is explicit: only this button, or Enter in the name field, changes the name of
   * the design on the bench. */
  function renameWatchDesign() {
    var e = projectEntry();
    if (!e) { toast('Save the design first, then rename it.'); return; }
    var typed = el.designname.value.trim().slice(0, 30);
    if (!typed) { toast('Type a new name first.'); el.designname.focus(); return; }
    if (typed === e.name) {
      el.designname.value = '';
      toast('The design is already called “' + e.name + '”.');
      return;
    }
    e.name = typed;
    state.project = { id: e.id, name: typed };
    el.designname.value = '';
    renderDesigns();
    save();
    refocus('[data-design="' + e.id + '"]');
    toast('Renamed to “' + typed + '”.');
  }

  /* Duplicate is the whole build under another name; the artwork stays where it was, and the
   * copy becomes the one being worked on, so tweaking it cannot change the original. */
  function duplicateWatchDesign() {
    var typed = el.designname.value.trim();
    if (typed) { createWatchDesign(typed); return; }
    createWatchDesign((projectEntry() ? state.project.name : designName()) + ' copy');
  }

  /* ---------------- new watch ---------------- */

  /* One dialog for the three ways to begin: a template, a saved design or a `.watchbuild`
   * file. Choosing a template or a saved design closes it before the bench changes, so the
   * Undo offer from that change is the one left on screen. */

  var newWatchFocus = null;

  function renderNewWatch() {
    if (!el.newwatch) return;
    el.nwtemplatelist.innerHTML = BUILDS.map(function (b) {
      return '<button class="nwtpl" type="button" data-nwtpl="' + esc(b.id) + '" title="Start a new watch from the ' +
        esc(b.name) + ' template"><span class="nwtplname">' + esc(b.name) + '</span>' +
        '<span class="nwtplsub">' + esc(b.blurb) + '</span></button>';
    }).join('');
    if (!state.designs.length) {
      el.nwsavedlist.innerHTML = '<p class="hint">No saved designs yet — a design you save appears here.</p>';
    } else {
      el.nwsavedlist.innerHTML = state.designs.map(function (d) {
        return '<button class="nwsavedbtn" type="button" data-nwsaved="' + esc(d.id) + '" title="Open ' +
          esc(d.name) + '"><span class="nwsavedname">' + esc(d.name) + '</span>' +
          '<span class="nwsavedline">' + esc(designSubline(d)) + '</span></button>';
      }).join('');
    }
  }

  function openNewWatch() {
    if (!el.newwatch) return;
    renderNewWatch();
    newWatchFocus = document.activeElement && document.activeElement !== document.body
      ? document.activeElement : el.newwatchbtn;
    el.newwatch.hidden = false;
    document.body.classList.add('designing');
    setPageInert(true);
    el.nwcard.focus();
    var first = el.nwtemplatelist.querySelector('button');
    if (first) first.focus();
  }

  function closeNewWatch(refocusTrigger) {
    if (!el.newwatch || el.newwatch.hidden) return;
    el.newwatch.hidden = true;
    document.body.classList.remove('designing');
    setPageInert(false);
    if (refocusTrigger !== false) {
      if (newWatchFocus && document.contains(newWatchFocus)) newWatchFocus.focus();
      else refocus('#newwatchbtn');
    }
    newWatchFocus = null;
  }

  function openNewWatchFile() {
    closeNewWatch();
    openBuildFile();
  }

  /* Loading puts the saved parts back on the bench. Anything whose part has left the
   * catalogue is dropped rather than left pointing at nothing, and the fit rules run
   * again so a design saved before a change cannot bring back a broken build. */
  /* A build snapshot goes on the bench the same way whether it came from the library or from
   * a file: style, parts, time and toolkit, with anything the catalogue no longer has dropped
   * and the fit rules run again. The dial is the caller's, because a file may bring its own. */
  function applyBuildSnapshot(b) {
    if (styleBuild({ style: b.style })) state.style = b.style;
    CATEGORIES.forEach(function (c) {
      state[c.key] = partOf(b.parts || {}, c.key) ? b.parts[c.key] : null;
    });
    if (b.time && typeof b.time.h === 'number') {
      state.time = { h: b.time.h, m: b.time.m, s: b.time.s || 0 };
    }
    state.tools = !!b.tools;
    el.tools.checked = state.tools;
    state.proof = proofState(b.proof);
    if (isLibraryDial(state.dial) && !libraryEntry(state.dial)) state.dial = null;
    syncLibraryDials();
    autoPrune(state, null);
    renderAll();
  }

  function loadWatchDesign(id) {
    var d = null;
    state.designs.forEach(function (x) { if (x.id === id) d = x; });
    if (!d) return;
    rememberBench('loading “' + d.name + '”');
    /* The bench is that build now, so Save updates it rather than saving a second copy. */
    state.project = { id: d.id, name: d.name };
    applyBuildSnapshot(d.build || {});
    save();
    refocus('[data-design="' + id + '"]');
    undoable('Loaded “' + d.name + '”.' + missingNote(missingParts(d.build)));
  }

  /* ---------------- the build as a file ---------------- */

  /* A `.watchbuild` is one JSON document: the bench's parts, time and toolkit, the dial design
   * it points at with its artwork and logo embedded, and any parts added from a supplier link.
   * A build stores ids in the library, but a file has to stand alone — opened on another PC,
   * or sent to a maker — so the design travels inside it and the ids are rebuilt on opening. */

  var BUILD_FORMAT = 'watch-studio-build';
  var BUILD_VERSION = 1;

  function sameBuild(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function buildFileText() {
    var snapshot = buildSnapshot();
    var entry = libraryEntry(snapshot.parts.dial);
    var used = [];
    CATEGORIES.forEach(function (c) {
      var id = snapshot.parts[c.key];
      var cp = id && customPart(id);
      if (cp && used.indexOf(cp) === -1) used.push(cp);
    });
    return JSON.stringify({
      format: BUILD_FORMAT,
      version: BUILD_VERSION,
      app: 'Watch Studio',
      savedAt: new Date().toISOString(),
      name: designName(),
      build: snapshot,
      dial: entry ? JSON.parse(JSON.stringify(entry.design)) : null,
      customParts: used
    }, null, 2) + '\n';
  }

  /* Anything that is not one of these files, or was written by a newer version, is refused
   * before a single part on the bench moves. */
  function readBuildFile(text) {
    var data = null;
    try { data = JSON.parse(String(text || '')); } catch (e) { data = null; }
    if (!data || typeof data !== 'object' || data.format !== BUILD_FORMAT) {
      return { ok: false, error: 'That file is not a Watch Studio design file.' };
    }
    if (Number(data.version) > BUILD_VERSION) {
      return { ok: false, error: 'That watch design was saved by a newer Watch Studio — update this copy first.' };
    }
    var b = data.build;
    if (!b || typeof b !== 'object' || !b.parts || typeof b.parts !== 'object') {
      return { ok: false, error: 'That design file has no parts in it.' };
    }
    return { ok: true, data: data };
  }

  /* The dial artwork in the file is put into the dial library under an id of its own — the id
   * in the file means nothing here — with an identical design reused rather than duplicated.
   * A full library is not a reason to refuse the build: it opens without the artwork and says
   * so. */
  function adoptBuildDial(dial) {
    if (!dial || typeof dial !== 'object') return null;
    var design = Object.assign(defaultDialDesign(), dial);
    for (var i = 0; i < state.library.length; i++) {
      if (sameBuild(state.library[i].design, design)) return state.library[i].id;
    }
    if (state.library.length >= LIB_MAX) return null;
    var entry = { id: newLibraryId(), design: design };
    state.library.push(entry);
    return entry.id;
  }

  /* The name of the file the bench came from, once one has been opened or saved: Ctrl+S writes
   * back to it. A dropped file has no path, so it clears this name and the next Ctrl+S asks
   * where to put the build. The path itself is the main process's business, not the page's. */
  var benchFileName = '';

  function rememberFile(name) {
    benchFileName = typeof name === 'string' ? name : '';
  }

  /* Opening a file puts it on the bench; it joins the library when Save is pressed, unless
   * that exact build is already there, in which case it becomes the one being worked on. */
  function openBuildText(text, fileName) {
    var read = readBuildFile(text);
    if (!read.ok) { toast(read.error); return false; }
    var data = read.data;
    var b = data.build;
    var name = String(data.name || '').trim().slice(0, 30) || 'Watch design';
    /* The snapshot comes first, so it still knows which file the bench came from before this
     * open replaces it; only then is the new file the bench's own. */
    rememberBench('opening “' + name + '”');
    rememberFile(fileName);
    adoptCustomParts(data.customParts);
    var dialId = adoptBuildDial(data.dial);
    applyBuildSnapshot(b);
    state.dial = dialId || (data.dial ? null : ((b.parts && b.parts.dial) || null));
    if (isLibraryDial(state.dial) && !libraryEntry(state.dial)) state.dial = null;
    syncLibraryDials();
    renderAll();

    var match = null;
    var snapshot = buildSnapshot();
    state.designs.forEach(function (d) { if (!match && sameBuild(d.build, snapshot)) match = d; });
    state.project = match ? { id: match.id, name: match.name } : null;
    el.designname.value = match ? '' : name;
    renderDesigns();
    save();
    refocus('#designname');
    /* A build whose artwork does not fit keeps the offer to make room for it: the toast carries
     * the way to the one dialog that can, beside the step back. */
    undoable((match
      ? 'Opened “' + match.name + '” from the library.'
      : 'Opened “' + name + '” — press Save to keep it in the library.') +
      (data.dial && !dialId ? ' The dial library is full, so its artwork was left out.' : '') +
      missingNote(missingParts(b)),
    data.dial && !dialId
      ? { label: 'Replace a dial…', run: function () { offerDialReplace(data.dial); } }
      : null);
    return true;
  }

  /* ---------------- a design that did not fit ---------------- */

  /* The dial library holds eight, because every design can carry a logo and the saved state is
   * sent whole on each change. A build opened with artwork that does not fit used to leave that
   * artwork out with only a line to say so; the line now offers the one way to keep it, and the
   * count in the Dial tab says where the library stands. */

  var pendingLibraryDial = null;   // a design that did not fit, waiting for a dial to replace

  function offerDialReplace(design) {
    pendingLibraryDial = design ? JSON.parse(JSON.stringify(design)) : null;
    if (!pendingLibraryDial) return false;
    openDialReplace();
    return true;
  }

  function openDialReplace() {
    if (!pendingLibraryDial) { toast('There is no new dial waiting to be kept.'); return; }
    if (!state.library.length) { toast('The dial library is empty, so there is nothing to replace.'); return; }
    el.rccontrols.innerHTML = state.library.map(function (e) {
      var nm = esc(e.design.name || 'Custom dial');
      return '<button type="button" class="ghost rcrow" data-rc="' + esc(e.id) + '">' +
        '<span class="rcname">' + nm + '</span><span class="rcmeta">' +
        (e.id === state.dial ? 'fitted now' : 'replace this') + '</span></button>';
    }).join('');
    el.rcnote.textContent = 'The new artwork is “' + (pendingLibraryDial.name || 'Custom dial') +
      '”. The dial you choose keeps its place in the library and takes this design.';
    el.dialreplace.hidden = false;
    document.body.classList.add('designing');
    setPageInert(true);
    el.rccard.focus();
    var first = el.rccontrols.querySelector('[data-rc]');
    if (first) first.focus();
  }

  function closeDialReplace() {
    if (!el.dialreplace || el.dialreplace.hidden) return;
    el.dialreplace.hidden = true;
    document.body.classList.remove('designing');
    setPageInert(false);
    refocus('#cards .card[data-action="design"]');
  }

  function replaceLibraryDial(id) {
    var entry = libraryEntry(id);
    if (!entry || !pendingLibraryDial) { pendingLibraryDial = null; closeDialReplace(); return; }
    var was = entry.design && entry.design.name ? entry.design.name : 'Custom dial';
    var design = Object.assign(defaultDialDesign(), pendingLibraryDial);
    entry.design = design;
    state.dial = entry.id;
    pendingLibraryDial = null;
    closeDialReplace();
    syncLibraryDials();
    renderAll();
    save();
    toast('Replaced “' + was + '” with “' + (design.name || 'the new dial') + '” and fitted it.');
  }

  /* Save as…: always asks, and the file it writes becomes the one Ctrl+S uses. */
  function saveBuildFile() {
    if (!window.desktop || typeof window.desktop.saveBuild !== 'function') {
      toast('Saving a design file needs the desktop app.');
      return;
    }
    window.desktop.saveBuild({ name: designName(), content: buildFileText() }).then(function (res) {
      if (res && res.saved) {
        rememberFile(res.name);
        toast('Saved as ' + res.name + ' — Ctrl+S saves to it from now on.');
      } else if (res && res.error) toast('The design file could not be saved.');
    }, function () { toast('The design file could not be saved.'); });
  }

  /* Ctrl+S: no dialog, straight over the file the bench came from. A bench that came from
   * nowhere — a saved state, or a dropped file with no path — asks once instead, the way Save
   * as does, and that file is the one Ctrl+S uses from then on. */
  function saveBuildInPlace() {
    if (!window.desktop || typeof window.desktop.saveBuild !== 'function') {
      toast('Saving a design file needs the desktop app.');
      return;
    }
    window.desktop.saveBuild({
      name: designName(), content: buildFileText(), inPlace: !!benchFileName
    }).then(function (res) {
      if (res && res.saved) {
        rememberFile(res.name);
        toast(res.inPlace
          ? 'Saved ' + res.name + '.'
          : 'Saved as ' + res.name + ' — Ctrl+S saves to it from now on.');
      } else if (res && res.error) {
        toast('The design file could not be saved.');
      }
    }, function () { toast('The design file could not be saved.'); });
  }

  function openBuildFile() {
    if (!window.desktop || typeof window.desktop.openBuild !== 'function') {
      toast('Opening a design file needs the desktop app.');
      return;
    }
    window.desktop.openBuild().then(function (res) {
      if (!res || !res.opened) {
        if (res && res.error) toast(res.error);
        return;
      }
      openBuildText(res.content, res.name);
    }, function () { toast('That file could not be opened.'); });
  }

  /* ---------------- the whole library as one file ---------------- */

  /* A `.watchlib` is every build, every saved dial, the parts added from links and the price
   * rechecks in one document: the answer to "get my work out" when the PC changes or a season's
   * builds go to someone else. The rules — what counts as a build or a dial, which ids move,
   * what a full dial library does — live in `library-file.js`, where the headless suite checks
   * them; this side moves the merged fields back into the app. */

  function libraryText() {
    return libraryFileText(state, new Date());
  }

  function importLibraryText(text) {
    var read = readLibraryFile(text);
    if (!read.ok) { toast(read.error); return false; }
    var merged = mergeLibrary(state, read.data, LIB_MAX);
    state.designs = merged.designs;
    state.library = merged.library;
    state.customParts = merged.customParts;
    state.priceChecks = merged.priceChecks;
    /* The bench is not in the file, so it is only tidied: a dial id that moved is dropped
     * rather than left pointing at a design that is no longer there. */
    if (isLibraryDial(state.dial) && !libraryEntry(state.dial)) state.dial = null;
    syncCustomParts();
    syncLibraryDials();
    renderAll();
    save();
    refocus('.designload');
    toast(libraryImportNote(merged.counts));
    return true;
  }

  /* An empty library makes no file: an import would refuse it as "nothing in it", so the save
   * dialog never opens and one line says why. */
  function exportLibraryFile() {
    if (!window.desktop || typeof window.desktop.saveLibrary !== 'function') {
      toast('Exporting the library needs the desktop app.');
      return;
    }
    if (!libraryHasSomething(state)) {
      toast('Nothing to export yet: the library is empty.');
      return;
    }
    window.desktop.saveLibrary({ content: libraryText() }).then(function (res) {
      if (res && res.saved) {
        toast('Saved ' + res.name + ' — ' + state.designs.length + ' design' +
          (state.designs.length === 1 ? '' : 's') + ' and ' + state.library.length + ' dial' +
          (state.library.length === 1 ? '' : 's') + '.');
      } else if (res && res.error) toast('The library file could not be saved.');
    }, function () { toast('The library file could not be saved.'); });
  }

  function importLibraryFile() {
    if (!window.desktop || typeof window.desktop.openLibrary !== 'function') {
      toast('Importing a library needs the desktop app.');
      return;
    }
    window.desktop.openLibrary().then(function (res) {
      if (!res || !res.opened) {
        if (res && res.error) toast(res.error);
        return;
      }
      importLibraryText(res.content);
    }, function () { toast('That library could not be read.'); });
  }

  /* Everything a maker needs, in one folder: the build file, the dial artwork, the spec and
   * the logo on its own. Only the dial being made has artwork — a catalogue dial does not. */
  function makerFiles() {
    var name = designName();
    var slug = dialSlug(name);
    var files = [{ name: slug + '.watchbuild', text: buildFileText() },
      { name: 'proof-' + slug + '.txt', text: proofText(name, state.proof, new Date()) }];
    var entry = libraryEntry(state.dial);
    var mv = benchDialMovement();
    var cs = partOf(state, 'case');
    var svg = entry && mv ? dialSvgText(entry.design) : Promise.resolve(null);
    return svg.then(function (out) {
      if (out && out.text) files.push({ name: 'dial-' + slug + '.svg', text: out.text });
      if (entry && mv) {
        files.push({
          name: 'dial-spec-' + slug + '.txt',
          text: dialSpecText(customDialPart(entry.design, mv, null, cs && cs.dialOpening), mv, state)
        });
      }
      function pushImage(image, stem) {
        if (!image || typeof image.data !== 'string' || image.data.indexOf(',') <= 0) return;
        var meta = image.data.slice(0, image.data.indexOf(','));
        var ext = /svg/i.test(meta) ? 'svg' : /png/i.test(meta) ? 'png' : 'jpg';
        files.push({ name: stem + '-' + slug + '.' + ext, base64: image.data.slice(image.data.indexOf(',') + 1) });
      }
      if (entry && entry.design) {
        pushImage(entry.design.logo, 'logo');
        pushImage(entry.design.logo2, 'logo-lower');
        pushImage(entry.design.markerArt, 'marker');
      }
      return files;
    });
  }

  function sendToMaker() {
    if (!window.desktop || typeof window.desktop.sendToMaker !== 'function') {
      toast('A maker bundle needs the desktop app.');
      return;
    }
    makerFiles().then(function (files) {
      /* The build sheet goes as HTML and the main process prints it into the folder: the one page
       * a maker reads, and the only file in the bundle that this side cannot write itself. */
      return window.desktop.sendToMaker({
        name: designName(), files: files, sheet: buildSheetHtml()
      }).then(function (res) {
        if (res && res.saved) {
          toast('Sent ' + res.files.length + ' files to ' + res.folder +
            (res.zip ? ', with a zip beside the folder to email.' : '.'));
        } else if (res && res.error) toast('The maker bundle could not be written.');
      });
    }).then(null, function () { toast('The maker bundle could not be written.'); });
  }

  /* A backup is the whole saved state, so it goes through the same validation as a save read
   * at startup before anything on screen changes. A file that will not parse changes nothing. */
  function adoptBackupText(text) {
    var parsed = null;
    try { parsed = JSON.parse(String(text || '')); } catch (e) { parsed = null; }
    if (!adoptState(parsed)) return false;
    syncCustomParts();
    syncLibraryDials();
    el.tools.checked = !!state.tools;
    autoPrune(state, null);
    renderAll();
    save();
    return true;
  }

  function restoreFromBackup() {
    if (!window.desktop || typeof window.desktop.chooseBackup !== 'function') {
      toast('Restoring a backup needs the desktop app.');
      return;
    }
    window.desktop.chooseBackup().then(function (pick) {
      /* The main process copies the save it is about to replace before answering; if that copy
       * could not be made it refuses, so a restore can never be one that cannot be undone. */
      if (pick && pick.refusal === 'unbacked') {
        toast('The save as it is now could not be copied aside, so nothing was replaced.');
        return null;
      }
      if (!pick || !pick.chosen) return null;
      return window.desktop.readBackup(pick.name).then(function (res) {
        if (!res || !res.ok) { toast('That backup could not be read — nothing was changed.'); return; }
        if (!adoptBackupText(res.text)) { toast('That backup is not readable — nothing was changed.'); return; }
        var when = pick.at
          ? new Date(pick.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : pick.name;
        /* Said only when a copy really was made, so the undo the dialog promised is the undo
         * the toast reports. */
        toast('Restored the backup from ' + when + '.' +
          (pick.kept ? ' The save as it was is backed up, so restoring again undoes this.' : ''));
        hideSaveRecover();
      });
    }, function () { toast('The backup was not restored.'); });
  }

  /* A save that would not parse at startup is copied aside by the main process, but a fresh
   * bench that looks like the last one is a build gone without a trace. This line says what
   * happened, where the unreadable file was kept, and where to go; it stays until dismissed. */
  function showSaveRecover(info) {
    if (!el.saverecover) return;
    var kept = info && info.kept;
    el.saverecovernote.textContent = 'Watch Studio opened a fresh bench. ' +
      (kept ? 'The unreadable file is kept as ' + kept + '. ' : 'A copy of the file could not be kept. ') +
      (info && info.restorable
        ? 'Restoring a backup may bring your designs back.'
        : 'There are no earlier copies to restore yet.');
    el.saverecover.hidden = false;
  }

  function hideSaveRecover() {
    if (el.saverecover) el.saverecover.hidden = true;
  }

  function checkUnreadableSave() {
    if (!window.desktop || typeof window.desktop.saveNotice !== 'function') return;
    window.desktop.saveNotice().then(function (info) {
      if (info && info.unreadable) showSaveRecover(info);
    }, function () { /* a browser, or an older bridge: nothing to report */ });
  }

  /* ---------------- a report to attach ---------------- */

  /* The fitted parts as the report lists them: what each layer holds and what it costs. No link
   * and no artwork — the report is pasted into a message, so it carries what is needed to see
   * what was on the bench and nothing that only makes sense on this PC. */
  function reportParts() {
    var res = pricedList(state, !!state.tools);
    return res.lines.filter(function (l) { return l.name; }).map(function (l) {
      return { label: l.label, text: l.name + (l.quote ? ' — a quote, no price' : ' — ' + money(l.price)) };
    });
  }

  /* The report is made by the main process, which holds the bench and the parts itself so the
   * menu can answer when this page is gone. All this side does is hand over what only it knows —
   * the name of the build and the fitted parts — whenever either changes, and say when a copy
   * has happened while the page is still up to say it. One snapshot is sent per change: the
   * text is compared first, so dragging the hands sends nothing. */
  var reportSent = '';

  function reportSnapshotNow() {
    return { bench: designName(), parts: reportParts() };
  }

  function pushReportSnapshot() {
    if (!window.desktop || typeof window.desktop.saveReportSnapshot !== 'function') return;
    var snap = reportSnapshotNow();
    var text = JSON.stringify(snap);
    if (text === reportSent) return;
    reportSent = text;
    try {
      window.desktop.saveReportSnapshot(snap);
    } catch (e) { /* the report is a convenience, never the build */ }
  }

  /* ---------------- rechecking a price ---------------- */

  /* The catalogue is shipped data; a recheck is the user's own note over it, kept in the saved
   * state and merged by `priceCheckedPart` wherever a price is read. The dialog edits that note
   * — the price, the supplier and the day it was read — and "Use the catalogue" drops it. */

  var priceCheckId = null;
  var restorePriceFocus = null;
  var lookupSeq = 0;       // bumps on each dialog open, so a slow answer lands only in the dialog that asked
  var lookupBusy = false;
  var lookupResults = [];  // the AliExpress listings the last search returned

  function pricedTarget(id) {
    if (!id) return null;
    for (var i = 0; i < CATEGORIES.length; i++) {
      var list = listFor(CATEGORIES[i].key);
      for (var j = 0; j < list.length; j++) if (list[j].id === id) return list[j];
    }
    for (var t = 0; t < CATALOG.tools.length; t++) if (CATALOG.tools[t].id === id) return CATALOG.tools[t];
    return null;
  }

  function openPriceCheck(id) {
    var p = pricedTarget(id);
    if (!p) { toast('That part is no longer in the parts list.'); return; }
    priceCheckId = id;
    lookupSeq += 1;
    lookupBusy = false;
    lookupResults = [];
    restorePriceFocus = document.activeElement;
    var mine = state.priceChecks[id] || null;
    var checked = mine ? mine.checked : priceCheckedOf(p);
    el.xcontrols.innerHTML =
      '<div class="dgroup"><label class="dlabel">Price the supplier asks ($)</label>' +
        '<input class="dinput" type="number" min="0" step="0.01" data-field="xprice" value="' +
        esc(mine ? String(mine.price) : (p.quote ? '' : String(p.price))) + '"></div>' +
      '<div class="dgroup"><label class="dlabel">Supplier</label>' +
        '<input class="dinput" maxlength="40" data-field="xsupplier" value="' +
        esc(mine ? mine.supplier : (p.supplier || '')) + '"></div>' +
      '<div class="dgroup"><label class="dlabel">Checked on (YYYY-MM-DD)</label>' +
        '<input class="dinput" data-field="xchecked" value="' + esc(checked) + '"></div>' +
      '<div class="dgroup full xlookup">' +
        '<label class="dlabel" for="xquery">Look up on AliExpress</label>' +
        '<div class="xlookuprow">' +
          '<input class="dinput" id="xquery" data-field="xquery" maxlength="120" value="' + esc(p.name) + '">' +
          '<button class="ghost" type="button" data-field="xlookup">Search AliExpress</button>' +
        '</div>' +
        '<p class="dnote" data-field="xlookupnote">Edit the words if you like, search AliExpress, then pick a listing to fill the price and today\'s date.</p>' +
        '<div class="xresults" id="xresults"></div>' +
      '</div>';
    el.xnote.textContent = 'Catalogue: ' + (p.quote ? 'a quote, no price' : money(p.price)) +
      ' · ' + (p.supplier || 'no supplier') + ' · checked ' + isoDateWords(priceCheckedOf(p)) +
      (p.custom ? ' · this part is yours, from a link' : '') +
      '. A recheck is kept in this app\'s own data and travels with the save, not with the catalogue.';
    el.pricecheck.hidden = false;
    document.body.classList.add('designing');
    setPageInert(true);
    el.xcard.focus();
    var first = el.xcontrols.querySelector('[data-field="xprice"]');
    if (first) first.focus();
  }

  function closePriceCheck() {
    if (!el.pricecheck || el.pricecheck.hidden) return;
    el.pricecheck.hidden = true;
    document.body.classList.remove('designing');
    setPageInert(false);
    if (restorePriceFocus && document.contains(restorePriceFocus)) restorePriceFocus.focus();
    restorePriceFocus = null;
    priceCheckId = null;
  }

  function priceFieldValue(name) {
    var node = el.xcontrols.querySelector('[data-field="' + name + '"]');
    return node ? String(node.value || '').trim() : '';
  }

  /* ---------------- looking a price up on AliExpress ---------------- */

  /* The search runs in the main process (the page may not reach another origin), and it finds
   * listings for the words in the query — the part's name to start with. A listing picked from
   * the list fills the price, the supplier and today's date; Save still decides, so the note
   * only changes when the user presses it. */

  function setLookupNote(text) {
    var node = el.xcontrols.querySelector('[data-field="xlookupnote"]');
    if (node) node.textContent = text || '';
  }

  function renderLookupResults() {
    var box = el.xcontrols.querySelector('#xresults');
    if (!box) return;
    if (!lookupResults.length) { box.innerHTML = ''; return; }
    box.innerHTML = lookupResults.map(function (l, i) {
      var low = Number(l.price).toFixed(2);
      var high = Number(l.max) > Number(l.price) ? ' – $' + Number(l.max).toFixed(2) : '';
      return '<div class="xresultrow">' +
        '<button class="xresult" type="button" data-pick="' + i + '" title="Use this listing\'s price">' +
          '<span class="xrtitle">' + esc(l.title) + '</span>' +
          '<span class="xrprice">$' + esc(low + high) + '</span></button>' +
        '<button class="ghost tiny" type="button" data-open="' + i + '" title="Open this listing in your browser">Open</button>' +
      '</div>';
    }).join('');
  }

  function useLookupResult(index) {
    var l = lookupResults[index];
    if (!l) return;
    var priceField = el.xcontrols.querySelector('[data-field="xprice"]');
    var supField = el.xcontrols.querySelector('[data-field="xsupplier"]');
    var dayField = el.xcontrols.querySelector('[data-field="xchecked"]');
    if (priceField) priceField.value = Number(l.price).toFixed(2);
    if (supField) supField.value = 'AliExpress';
    if (dayField) dayField.value = todayIso();
    var box = el.xcontrols.querySelector('#xresults');
    if (box) {
      var btns = box.querySelectorAll('[data-pick]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('on', btns[i].getAttribute('data-pick') === String(index));
      }
    }
    setLookupNote('Picked: ' + l.title + ' — $' + Number(l.price).toFixed(2) + '. Press Save to keep it.');
  }

  function lookUpOnAliExpress() {
    if (lookupBusy) return;
    if (!window.desktop || typeof window.desktop.lookupPrice !== 'function') {
      setLookupNote('Looking up prices needs the desktop app.');
      return;
    }
    var qField = el.xcontrols.querySelector('[data-field="xquery"]');
    var query = qField ? String(qField.value || '').trim() : '';
    if (!query) {
      setLookupNote('Type what to search AliExpress for.');
      if (qField) qField.focus();
      return;
    }
    var seq = ++lookupSeq;
    lookupBusy = true;
    lookupResults = [];
    renderLookupResults();
    var btn = el.xcontrols.querySelector('[data-field="xlookup"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Searching…'; }
    setLookupNote('Asking AliExpress for “' + query + '”…');
    window.desktop.lookupPrice({ query: query }).then(function (res) {
      if (seq !== lookupSeq || !el.pricecheck || el.pricecheck.hidden) return;
      lookupBusy = false;
      var button = el.xcontrols.querySelector('[data-field="xlookup"]');
      if (button) { button.disabled = false; button.textContent = 'Search AliExpress'; }
      if (!res || !res.ok) {
        lookupResults = [];
        renderLookupResults();
        setLookupNote((res && res.error) || 'AliExpress did not answer — open the search in a browser and type the price.');
        return;
      }
      lookupResults = Array.isArray(res.listings) ? res.listings : [];
      renderLookupResults();
      setLookupNote(lookupResults.length
        ? lookupResults.length + ' listing' + (lookupResults.length === 1 ? '' : 's') +
          ' from AliExpress — click one to use its price and the day it was read.'
        : 'No priced listings came back — try other words, or type the price from your browser.');
    }, function () {
      if (seq !== lookupSeq || !el.pricecheck || el.pricecheck.hidden) return;
      lookupBusy = false;
      var button = el.xcontrols.querySelector('[data-field="xlookup"]');
      if (button) { button.disabled = false; button.textContent = 'Search AliExpress'; }
      setLookupNote('AliExpress could not be reached — open the search in a browser and type the price.');
    });
  }

  function savePriceCheck() {
    var p = pricedTarget(priceCheckId);
    if (!p) { closePriceCheck(); return; }
    var price = parseFloat(priceFieldValue('xprice').replace(/[^0-9.]/g, ''));
    if (!isFinite(price) || price <= 0) {
      toast('Give the price the supplier asks — a number above zero.');
      var f = el.xcontrols.querySelector('[data-field="xprice"]');
      if (f) f.focus();
      return;
    }
    var supplier = priceFieldValue('xsupplier').slice(0, 40) || p.supplier || '';
    var when = priceFieldValue('xchecked');
    if (!isoDateWords(when)) {
      toast('Give the day you checked it, as YYYY-MM-DD.');
      var d = el.xcontrols.querySelector('[data-field="xchecked"]');
      if (d) d.focus();
      return;
    }
    if (isoDateAge(when) < 0) {
      toast('That day is in the future — a price cannot be checked ahead of time.');
      return;
    }
    state.priceChecks[p.id] = { price: price, supplier: supplier, checked: when };
    closePriceCheck();
    renderAll();
    save();
    refocus('#bombody [data-recheck="' + p.id + '"]');
    toast('“' + p.name + '” rechecked at ' + money(price) + ' on ' + isoDateWords(when) + '.');
  }

  /* Back to the shipped number: the note is dropped, not set to the catalogue's value, so a
   * later refresh of the catalogue reaches this part again. */
  function resetPriceCheck() {
    var p = pricedTarget(priceCheckId);
    if (!p) { closePriceCheck(); return; }
    var had = !!state.priceChecks[p.id];
    delete state.priceChecks[p.id];
    closePriceCheck();
    renderAll();
    save();
    toast(had ? '“' + p.name + '” is priced from the catalogue again.'
      : 'Nothing had been rechecked for “' + p.name + '”.');
  }

  if (el.pricecheck) {
    document.getElementById('xclose').addEventListener('click', closePriceCheck);
    document.getElementById('xcancel').addEventListener('click', closePriceCheck);
    document.getElementById('xsave').addEventListener('click', savePriceCheck);
    document.getElementById('xreset').addEventListener('click', resetPriceCheck);
    el.xcontrols.addEventListener('click', function (e) {
      var search = e.target.closest('[data-field="xlookup"]');
      if (search) { lookUpOnAliExpress(); return; }
      var pick = e.target.closest('[data-pick]');
      if (pick) { useLookupResult(Number(pick.getAttribute('data-pick'))); return; }
      var open = e.target.closest('[data-open]');
      if (open) {
        var l = lookupResults[Number(open.getAttribute('data-open'))];
        if (l && l.url) openSupplierLink(l.url);
      }
    });
    el.xcontrols.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.getAttribute &&
          e.target.getAttribute('data-field') === 'xquery') {
        e.preventDefault();
        lookUpOnAliExpress();
      }
    });
    /* Same rule as the other dialogs: Escape closes, a click beside it does not. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.pricecheck.hidden) closePriceCheck();
    });
  }
  if (el.dialreplace) {
    var dropPending = function () { pendingLibraryDial = null; closeDialReplace(); };
    document.getElementById('rcclose').addEventListener('click', dropPending);
    document.getElementById('rccancel').addEventListener('click', dropPending);
    el.rccontrols.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-rc]');
      if (btn) replaceLibraryDial(btn.getAttribute('data-rc'));
    });
    /* Same rule as the other dialogs: Escape closes, a click beside it does not. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.dialreplace.hidden) dropPending();
    });
  }

  if (el.bombody) {
    el.bombody.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-recheck]');
      if (btn) openPriceCheck(btn.getAttribute('data-recheck'));
    });
  }

  /* ---------------- parts list ---------------- */

  function renderBOM() {
    var res = pricedList(state, state.tools);
    var required = CATEGORIES.filter(function (c) { return c.required; });
    var chosenRequired = required.filter(function (c) { return !!partOf(state, c.key); }).length;
    var optionalLeft = CATEGORIES.filter(function (c) { return !c.required && !partOf(state, c.key); }).length;
    var countText = chosenRequired === required.length
      ? '· all required parts chosen'
      : '· ' + chosenRequired + ' of ' + required.length + ' required parts chosen';
    if (optionalLeft) countText += ' · ' + optionalLeft + ' optional left out';
    el.bomcount.textContent = countText;

    var html = '<div class="bomrow head"><span>Layer</span><span>Part</span><span>Supplier</span>' +
      '<span class="r">Price</span><span class="r">Price checked</span></div>';
    res.lines.forEach(function (l) {
      html += '<div class="bomrow' + (l.name ? '' : ' miss') + '">' +
        '<span class="cl">' + l.label + '</span>' +
        '<span>' + (l.name ? esc(l.name) : (l.missing ? 'not chosen' : '—')) +
          (l.detail ? '<span class="muted"> · ' + esc(l.detail) + '</span>' : '') + '</span>' +
        '<span class="sup">' + (l.name ? esc(l.supplier) : '') + '</span>' +
        '<span class="r"' + (!l.name || l.quote || !l.checked ? '' :
          ' title="price ' + (l.rechecked ? 'rechecked by you' : 'checked') + ' ' +
            esc(isoDateWords(l.checked)) + '"') + '>' +
          (l.name ? (l.quote ? 'quote' : money(l.price)) : '—') + '</span>' +
        '<span class="r">' + (l.name && l.id
          ? '<button class="ghost tiny recheckbtn" data-recheck="' + esc(l.id) + '" title="' +
            (l.rechecked ? 'You rechecked this on ' + esc(isoDateWords(l.checked)) + ' — change it or go back to the catalogue'
              : 'Recheck this price against the supplier') + '">Recheck</button>'
          : '') + '</span></div>';
    });
    el.bombody.innerHTML = html;
    /* The parts are part of a report, and this is where they are read. */
    pushReportSnapshot();
    var hasQuote = res.lines.some(function (l) { return l.quote; });
    el.total.textContent = money(res.total) + (hasQuote ? ' + dial quote' : '');

    /* The date is part of the number: a price with no age on it cannot be judged. One line
     * for the whole list, carrying its oldest check, plus what the total leaves out. */
    if (el.pricedate) {
      var oldest = res.checked ? isoDateWords(res.checked) : '';
      var stale = priceStale(res.checked);
      /* How many of these numbers are the user's own recheck: without it, "nobody rechecked
       * this" reads the same as "the developer has not shipped a refresh". */
      var mine = res.lines.filter(function (l) { return l.name && l.rechecked; }).length;
      el.pricedate.className = 'pricedate' + (stale ? ' stale' : '');
      el.pricedate.textContent = (oldest
        ? 'Prices are rough estimates, checked ' + oldest + '.'
        : 'Prices are rough estimates.') +
        (mine ? ' ' + mine + ' of these you checked yourself.' : '') +
        ' Shipping, duties and a maker\'s labour are not included.' +
        (stale ? ' Some are over six months old — worth rechecking.' : '');
    }

    var by = {};
    res.lines.forEach(function (l) {
      if (l.name && l.price && !l.quote) by[l.supplier] = (by[l.supplier] || 0) + l.price;
    });
    el.suppliers.innerHTML = Object.keys(by).map(function (k) {
      return '<span class="chip">' + esc(k) + ' ' + money(by[k]) + '</span>';
    }).join('');
  }

  /* ---------------- render all ---------------- */

  function renderAll() {
    renderBuilds();
    renderTabs();
    renderCards();
    renderLayers();
    renderFitNotes();
    renderProof();
    renderDesigns();
    renderCanvas();
    renderBOM();
    renderClock();
    syncBenchHistoryButtons();
  }

  function applyChange(skipCat) {
    var removed = autoPrune(state, skipCat);
    if (removed.length) {
      var names = removed.map(function (r) { return r.label.toLowerCase(); });
      toast('Cleared ' + names.join(', ') + ' — ' + removed[0].msg);
    }
    save();
    renderAll();
  }

  /* ---------------- events ---------------- */

  function selectPart(cat, id) {
    var p = null;
    if (id) {
      var list = listFor(cat);
      for (var i = 0; i < list.length; i++) if (list[i].id === id) p = list[i];
      if (!p) return;
      if (compat(cat, p, state).level === 'block') return;
    }
    if (cat === 'movement' && p) {
      var need = styleNeed(state);
      if (need && movementFunc(p) !== need) {
        toast('The ' + styleBuild(state).name + ' template needs a ' + FUNC_LABEL[need] + ' movement.');
        return;
      }
    }
    var nextId = id || null;
    if (state[cat] === nextId) return;
    rememberBench('changing the ' + cat);
    state[cat] = nextId;
    if (cat === 'movement' || cat === 'adapter') syncLibraryDials();
    applyChange(cat);
  }

  if (el.builds) {
    el.builds.addEventListener('change', function () {
      startFromTemplate(el.builds.value);
    });
  }

  el.cards.addEventListener('click', function (e) {
    var cpDel = e.target.closest('[data-cp-del]');
    if (cpDel) {
      var cpId = cpDel.getAttribute('data-cp-del');
      if (armedCustom === cpId) { armedCustom = null; deleteCustomPart(cpId); }
      else markCustomArmed(cpId);
      return;
    }
    var cpOpen = e.target.closest('[data-cp-open]');
    if (cpOpen) {
      var cp = customPart(cpOpen.getAttribute('data-cp-open'));
      if (cp) openSupplierLink(cp.url);
      return;
    }
    var del = e.target.closest('[data-lib-del]');
    if (del) {
      var delId = del.getAttribute('data-lib-del');
      if (armedDelete === delId) { markArmed(null); deleteLibraryDial(delId); }
      else { markArmed(delId); }
      return;
    }
    markArmed(null);
    var card = e.target.closest('.card');
    if (!card) return;
    if (card.getAttribute('aria-disabled') === 'true') {
      var why = card.querySelector('.preason');
      if (why) toast(why.textContent);
      return;
    }
    if (card.getAttribute('data-action') === 'design') {
      openDesigner();
      return;
    }
    if (card.getAttribute('data-action') === 'add-part') {
      openPartDialog(activeTab);
      return;
    }
    selectPart(card.getAttribute('data-cat'), card.getAttribute('data-id'));
  });

  el.tabs.addEventListener('click', function (e) {
    var more = e.target.closest('#tabmore');
    if (more) {
      if (EXTRA_TABS[activeTab]) {
        moreTabsOpen = false;
        activeTab = 'movement';
      } else {
        moreTabsOpen = !moreTabsOpen;
      }
      renderTabs();
      renderCards();
      renderLayers();
      refocus('#tabmore');
      return;
    }
    var tab = e.target.closest('.tab[data-tab]');
    if (!tab) return;
    activeTab = tab.getAttribute('data-tab');
    if (EXTRA_TABS[activeTab]) moreTabsOpen = true;
    renderTabs();
    renderCards();
    renderLayers();
  });

  el.layers.addEventListener('click', function (e) {
    var row = e.target.closest('.layer');
    if (!row) return;
    activeTab = row.getAttribute('data-goto');
    renderTabs();
    renderCards();
    renderLayers();
  });

  el.tools.addEventListener('change', function () {
    rememberBench(el.tools.checked ? 'adding the starter toolkit' : 'removing the starter toolkit');
    state.tools = el.tools.checked;
    save();
    renderBOM();
    syncBenchHistoryButtons();
    if (state.tools) toast('Starter toolkit added — ' + money(CATALOG.tools.reduce(function (a, t) { return a + t.price; }, 0)) + ' of bench tools.');
  });

  document.getElementById('preset').addEventListener('click', function () {
    if (state.time.h === 10 && state.time.m === 10) return;
    rememberBench('setting the hands to 10:10');
    state.time.h = 10;
    state.time.m = 10;
    renderCanvas();
    renderClock();
    save();
    syncBenchHistoryButtons();
  });

  document.getElementById('reset').addEventListener('click', function () {
    startFromTemplate('diver', { toMovement: true, startedOver: true });
  });

  function buildText() {
    var res = pricedList(state, state.tools);
    var lines = ['WATCH DESIGN — ' + fmtTime(), ''];
    res.lines.forEach(function (l) {
      if (!l.name) return;
      lines.push(l.label.padEnd(10, ' ') + '  ' + l.name + '  ·  ' + l.supplier +
        (l.detail ? '  ·  ' + l.detail : '') + '  ·  ' + (l.quote ? 'quote' : money(l.price)));
    });
    lines.push('');
    lines.push('TOTAL  ' + money(res.total) + (res.lines.some(function (l) { return l.quote; }) ? ' + custom dial quote' : ''));
    lines.push('Prices checked ' + (res.checked ? isoDateWords(res.checked) : '—') +
      ' — rough estimates, before shipping, duties and a maker\'s labour.');
    lines.push('');
    lines.push('Dimensions from supplier data — verify bores, diameters and threads before ordering.');
    return lines.join('\n');
  }

  document.getElementById('copy').addEventListener('click', function () {
    var text = buildText();
    function done() { toast('Parts list copied to the clipboard.'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy — select the list and copy it manually.'); }
      document.body.removeChild(ta);
    }
  });

  /* ---------------- build sheet (PDF) ---------------- */

  /* A4, portrait, light. The sheet is printed by the main process in a window that
   * never shows; links in it become real PDF link annotations, which is how a part
   * reaches its supplier from the sheet. */
  var SHEET_CSS = [
    '@page { size: A4; margin: 14mm 13mm; }',
    '* { box-sizing: border-box; }',
    'body { margin: 0; color: #1c2228; font: 10.5pt/1.5 "Segoe UI", system-ui, sans-serif; }',
    'header { border-bottom: 2px solid #1c2228; padding-bottom: 6px; margin-bottom: 12px; }',
    'h1 { margin: 0; font-size: 20pt; letter-spacing: .01em; }',
    '.sub { margin: 2px 0 0; color: #5b6670; font-size: 9.5pt; }',
    'h2 { font-size: 10.5pt; letter-spacing: .08em; text-transform: uppercase; margin: 15px 0 5px; color: #3c454e; break-after: avoid; }',
    '.hero { display: flex; gap: 14px; align-items: flex-start; }',
    '.dialdesign { display: flex; gap: 12px; align-items: flex-start; }',
    /* The figure is as wide as the bar, so the dial sits centred over it and the note wraps
     * inside the same 50 mm instead of stretching the spec table beside it. */
    '.dialart { margin: 0; flex: 0 0 auto; width: 50mm; text-align: center; }',
    '.dialart svg { display: block; margin: 0 auto; }',
    '.dialart figcaption { margin-top: 2mm; font-size: 8.5pt; color: #5b6670; }',
    /* The bar is 50 mm of paper, borders included, so a maker can measure it with a rule. */
    '.scalebar { margin: 4mm auto 0; width: 50mm; }',
    '.scalebar .bar { display: block; width: 50mm; height: 2.4mm; border: 0.3mm solid #1c2228; border-top: 0; }',
    '.scalebar .cap { display: block; margin-top: 1mm; font-size: 8.5pt; color: #5b6670; }',
    '.dialart .note { margin: 1mm 0 0; text-align: left; }',
    '.dialdesign .spec { flex: 1; min-width: 0; }',
    '.shot { width: 62mm; flex: 0 0 62mm; border: 1px solid #d6dbe0; border-radius: 6px; padding: 4mm; background: #f4f6f8; }',
    '.shot svg { width: 100%; height: auto; display: block; }',
    'table { width: 100%; border-collapse: collapse; }',
    'th, td { text-align: left; padding: 3px 6px; vertical-align: top; }',
    '.facts th { width: 24mm; color: #5b6670; font-weight: 400; }',
    '.facts td { font-weight: 600; }',
    '.spec th { width: 34mm; color: #5b6670; font-weight: 400; border-bottom: 1px solid #e5e9ec; }',
    '.spec td { border-bottom: 1px solid #e5e9ec; }',
    '.partsblock { break-inside: avoid; }',
    '.parts { font-size: 9.5pt; }',
    '.parts thead { display: table-header-group; }',
    '.parts thead th { font-size: 8pt; letter-spacing: .08em; text-transform: uppercase; color: #5b6670; border-bottom: 1.5px solid #1c2228; }',
    '.parts td { border-bottom: 1px solid #e5e9ec; }',
    '.parts tbody tr:last-child td { border-bottom: 0; }',
    'tr { break-inside: avoid; }',
    '.grandtotal { display: flex; justify-content: space-between; gap: 12px; border-top: 1.5px solid #1c2228; padding: 4px 6px 0; font-weight: 600; }',
    '.r { text-align: right; font-variant-numeric: tabular-nums; }',
    '.miss { color: #8b949e; font-style: italic; }',
    '.partsub { font-size: 8pt; color: #5b6670; }',
    'a { color: #1d5f9c; text-decoration: none; }',
    '.note { font-size: 8.5pt; color: #5b6670; margin: 6px 0 0; }',
    'ul.fit { margin: 0; padding-left: 16px; }',
    'ul.fit li { margin: 2px 0; }',
    'ul.fit li.warn { color: #8a5a00; }',
    'ul.fit li.block { color: #a02c22; }',
    'table.proof { width: 100%; border-collapse: collapse; font-size: 9pt; }',
    'table.proof td { border-bottom: 1px solid #e5e9ec; padding: 1.4mm 2mm; vertical-align: top; }',
    'table.proof td.box { width: 6mm; font-size: 12pt; }',
    'table.proof tr.done td.box { color: #2f6b4f; }',
    'footer { margin-top: 18px; border-top: 1px solid #d6dbe0; padding-top: 6px; font-size: 8.5pt; color: #5b6670; }'
  ].join('\n');

  /* The sheet is the whole watch: the picture, what the dial is cut to, every part with
   * a link to its supplier's search for it, and the notes that would stop a build. */
  function buildSheetHtml() {
    var mv = partOf(state, 'movement');
    var adapter = partOf(state, 'adapter');
    var dmv = benchDialMovement();
    var cs = partOf(state, 'case');
    var hd = partOf(state, 'hands');
    var chapter = partOf(state, 'chapter');
    var style = styleBuild(state);
    var entry = libraryEntry(state.dial);
    var part = entry && dmv ? customDialPart(entry.design, dmv, null, cs && cs.dialOpening) : null;
    var res = pricedList(state, state.tools);
    var svg = el.canvas.querySelector('svg');
    var title = designName();
    var today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    var total = money(res.total) + (res.lines.some(function (l) { return l.quote; }) ? ' + dial quote' : '');

    function row(k, v) {
      return '<tr><th>' + esc(k) + '</th><td>' + esc(v) + '</td></tr>';
    }

    var facts = row('Template', style ? style.name + ' — ' + style.blurb : 'not chosen') +
      row('Movement', mv ? mv.name : 'not chosen') +
      row('Spacer adapter', adapter ? adapter.name : 'None') +
      row('Case', cs ? cs.name : 'not chosen') +
      row('Dial', part ? part.name : 'catalogue dial') +
      row('Hands', hd ? hd.name : 'not chosen') +
      row('Chapter ring', chapter ? chapter.name : 'none') +
      row('Total', total) +
      row('Prices', res.checked ? 'Checked ' + isoDateWords(res.checked) + ' — estimates, before shipping' : 'Estimates, before shipping');

    var dialRows = '';
    var artwork = '';
    if (part) {
      var dateText = part.date === 'none' ? 'None'
        : part.date === 'date430' ? 'At 4:30'
          : part.date === 'daydate3' ? 'Day-date at 3'
            : part.date === 'date6' ? (dmv.date === 'date6' ? "At 6 o'clock" : "At 6 o'clock · date-wheel overlay")
              : "At 3 o'clock";
      var fit = DIAL_FIT[dmv.family] || {};
      var feet = (fit.feetSet && fit.feetSet.positions) || [];
      var hole = dialHoleFor(part, dmv);
      dialRows = row('Name', part.name) +
        row('Base colour', colourRefLine(part.color, part.colorRef)) +
        row('Finish', labelOf(DIAL_FINISHES, part.texture)) +
        (part.material ? row('Dial material', dialMaterialLabel(part)) : '') +
        (part.material ? row('Material price', dialMaterialPriceLine(part)) : '') +
        (part.material && dialMaterialNotes(part).length ? row('Material notes', dialMaterialNotes(part).join(' ')) : '') +
        row('Surface', part.face && part.face.data
          ? dialFaceSurfaceText(part)
          : part.pattern && part.pattern !== 'none'
            ? labelOf(DIAL_PATTERNS, part.pattern) + ' · ' + Number(part.patternSpacing || 4).toFixed(1) + ' mm spacing'
            : 'Plain colour') +
        (part.face && part.face.data ? row('Print crop', dialFaceCropText(part)) : '') +
        (part.sector ? row('Sector', dialSectorSpec(part)) : '') +
        row('Indices', labelOf(DIAL_INDICES, part.indices)) +
        row('Maker preset', makerPreset(part.maker).label) +
        row('Markers', dialMarkersLabel(part)) +
        (Array.isArray(part.markerGroups) ? row('Extra markers', dialMarkerGroupsLabel(part) || 'None') : '') +
        row('Marker size', dialMarkerSizeSpec(part)) +
        (part.indexHeight != null ? row('Applied index height', dialIndexHeightSpec(part)) : '') +
        (part.indexFinish != null ? row('Raised index finish', dialRaisedIndexSpec(part)) : '') +
        (Array.isArray(part.decorations) ? row('Decorations', dialDecorationsLabel(part) || 'None') : '') +
        (dialPrintLayersCustom(part) ? row('Print layers', dialPrintLayersLabel(part)) : '') +
        (part.elementMethods ? row('Production methods', dialElementMethodsLabel(part)) : '') +
        (part.artFinish != null ? row('Raised artwork', dialRaisedArtSpec(part)) : '') +
        row('Index colour', (labelOf(DIAL_METALS, part.accent) === part.accent ? 'Match to swatch' : labelOf(DIAL_METALS, part.accent)) +
          ' (' + String(part.accent).toUpperCase() + ')') +
        (part.ink ? row('Print ink', dialInkRefLine(part.ink)) : '') +
        row('Lume', labelOf(DIAL_LUME, part.lume || 'none')) +
        row('Minute track', dialTrackDescription(part)) +
        row('Date window', dateText) +
        (part.extraWindow ? row('Extra window', dialExtraWindowSpec(part)) : '') +
        row('Chapter ring', chapter ? chapter.name + ' · Ø' + chapter.od + ' / ' + chapter.inner + ' mm' : 'None') +
        row('Registers', part.subdials ? dialLayoutLabel(part.subdials) + ' (per movement)' +
          (part.subdials === '6912' ? ' · 30-minute at 12, small seconds at 9, 12-hour at 6' :
            part.subdials === '39vk' ? ' · 24-hour at 3, 60-minute at 9' :
            part.subdials === '39c' ? ' · small seconds at 3, 60-minute at 9' :
            part.subdials === '6s10' ? ' · 1/20-second at 12, small seconds at 6, 60-minute at 9' :
            part.subdials === '6' ? ' · 24-hour at 6' :
            part.subdials === '12-6' ? ' · date at 12, 24-hour at 6' :
            part.subdials === '3-6-9' ? ' · date at 3, day at 9, 24-hour at 6' :
            part.subdials === '3-9' ? ' · date at 3, day at 9' :
            part.subdials === '2-6-10' ? ' · date at 2, 24-hour at 6, day at 10' :
            part.subdials === '3' ? ' · date at 3' : '') : 'None') +
        (part.subdials ? row('Register colour', part.subColor
          ? String(part.subColor).toUpperCase() + ' — separate from the field'
          : 'Same as the base colour') : '') +
        row('Text at 12', dialTextAt(part, '12', true)) +
        row('Text at 6', dialTextAt(part, '6', false)) +
        (part.curvedText != null ? row('Text layout', part.curvedText ? 'Curved along the dial' : 'Straight') : '') +
        (dialTextStylesLine(part) ? row('Text styles', dialTextStylesLine(part)) : '') +
        (dialHasNumerals(part) ? row('Number size', dialSizePct(part, 'numberSize') + '%') : '') +
        (dialTextSizeLine(part) ? row('Text size', dialTextSizeLine(part)) : '') +
        (part.markerArt && part.markerArt.data
          ? row('Marker artwork', part.markerArt.name + ' · ' +
            (part.markerArtTurn === false ? 'kept upright' : 'turns with each hour')) : '') +
        row('Logo', part.logo ? part.logo.name + ' · ' + Number(part.logo.size || 6).toFixed(1) + ' mm wide' : 'None') +
        (part.logo && part.logo.data && dialProductionMethod(part, 'logo') === 'applied'
          ? row('Logo colour', dialLogoColourSpec(part)) : '') +
        (part.logo2 && part.logo2.data
          ? row('Lower logo', part.logo2.name + ' · ' + Number(part.logo2.size || 4).toFixed(1) + ' mm wide') : '') +
        row('Dial size', 'Ø' + part.dia.toFixed(2) + ' mm · 0.40 mm thick · ' +
          (hole == null ? 'centre hole per maker cutout'
            : hole === 0 ? 'no centre hole'
              : 'centre hole Ø' + hole.toFixed(2) + ' mm' +
                (part.centreHole != null && (fit.hole == null || Math.abs(fit.hole - hole) > 1e-9)
                  ? ' (custom — confirm)' : ''))) +
        row('Dial feet', feet.length
          ? feet.map(function (p) { return p.clock + ' (' + p.pair.toLowerCase() + ')'; }).join(', ') +
            ' — keep the Crown at 3 pair'
          : (fit.feetSet && !fit.feetSet.count ? 'None — the dial seats on the spacer' : 'Confirm with the maker')) +
        row('Case opening', cs
          ? (cs.shape === 'square' ? cs.dialOpening + ' mm square' : 'Ø' + cs.dialOpening + ' mm') + ' — ' +
            (part.dia <= cs.dialOpening + 0.3 ? 'the dial passes' : 'the dial will not pass')
          : 'No case chosen');

      /* The face at 1:1: the viewBox spans the dial plus a millimetre of margin, and the
       * element is that many millimetres wide, so the print measures true. */
      var wide = part.dia + 2;
      artwork = '<figure class="dialart">' +
        '<svg viewBox="' + (-wide / 2).toFixed(2) + ' ' + (-wide / 2).toFixed(2) + ' ' +
        wide.toFixed(2) + ' ' + wide.toFixed(2) + '" width="' + wide.toFixed(2) + 'mm" height="' +
        wide.toFixed(2) + 'mm">' + dialDefsSvg() + dialFaceSvg(part) +
        '<g fill="none" stroke="#c0392b" stroke-width="0.12" stroke-dasharray="0.8 0.6">' +
        '<circle r="' + (part.dia / 2).toFixed(2) + '"/>' +
        (hole ? '<circle r="' + (hole / 2).toFixed(3) + '"/>' : '') +
        '</g></svg>' +
        '<figcaption>True scale · Ø' + part.dia.toFixed(2) + ' mm</figcaption>' +
        /* "Fit to page" breaks true scale and says nothing about it, so the sheet carries a bar
         * of known length: measured at 50 mm, the dial above it is true size; measured short or
         * long, the page was scaled and the maker knows before cutting anything. */
        '<div class="scalebar"><span class="bar"></span><span class="cap">50 mm</span></div>' +
        '<p class="note">Measure the bar: 50 mm at 100%. If it is not 50 mm, the page was scaled ' +
        'and the dial is not true size.</p></figure>';
    }

    var parts = res.lines.map(function (l) {
      if (!l.name) {
        return '<tr><td>' + esc(l.label) + '</td><td colspan="3" class="miss">not chosen</td></tr>';
      }
      var url = l.url || supplierUrl(l.supplier, l.name);
      var name = url ? '<a href="' + esc(url) + '">' + esc(l.name) + '</a>' : esc(l.name);
      if (l.detail) name += '<div class="partsub">' + esc(l.detail) + '</div>';
      var shop = url ? '<a href="' + esc(url) + '">' + esc(l.supplier) + '</a>' : esc(l.supplier);
      return '<tr><td>' + esc(l.label) + '</td><td>' + name + '</td><td>' + shop + '</td><td class="r">' +
        (l.quote ? 'dial quote' : money(l.price)) + '</td></tr>';
    }).join('');

    /* What the strap is cut to, which the parts list cannot say in one cell. */
    var strap = partOf(state, 'strap');
    var strapRows = strap ? row('Part', strap.name) +
      row('Width at the lugs', strap.lugWidth + ' mm') +
      row(strap.type === 'bracelet' ? 'Clasp width' : 'Buckle width', (strap.buckleWidth || strap.lugWidth) + ' mm' +
        (strap.buckleWidth && strap.buckleWidth !== strap.lugWidth
          ? ' · ' + (strap.lugWidth - strap.buckleWidth) + ' mm taper'
          : ' · straight')) +
      row('Thickness', Number(strap.thickness || 0).toFixed(1) + ' mm') +
      row('Fitting', strap.quickRelease ? 'Quick release spring bars' : 'Standard spring bars') : '';
    var strapBlock = strap
      ? '<section><h2>Strap</h2><table class="spec">' + strapRows + '</table></section>' : '';

    /* The insert's own pair: what it is made of and how it meets the glass. */
    var bez = partOf(state, 'bezel');
    var bezRows = bez ? row('Part', bez.name) +
      row('Insert', bez.scale === 'none' ? 'Bezel ring only' : 'Ø' + bez.outer + ' mm') +
      row('Material', (bez.material || 'steel') +
        (bez.scale === 'none' ? '' : ', ' + (bez.profile === 'slope' ? 'sloped' : 'flat'))) +
      row('Against the glass', bez.scale === 'none'
        ? 'No insert'
        : (bez.profile === 'slope' ? 'Rises to a domed or box crystal' : 'Sits flat under any crystal'))
      : '';
    var bezBlock = bez
      ? '<section><h2>Bezel</h2><table class="spec">' + bezRows + '</table></section>' : '';

    /* The crown's own pair: its diameter and fitting decide whether it goes on, and its
     * shape is what the hand turns and the eye sees. */
    var crownPart = partOf(state, 'crown');
    var crownRows = crownPart ? row('Part', crownPart.name) +
      row('Diameter', Number(crownPart.dia).toFixed(1) + ' mm' +
        (crownPart.dia > 6.5 ? ' — needs a case without guards' : ' · sits between the guards')) +
      row('Fitting', crownPart.fitting === 'screw' ? 'Screw-down on a threaded tube' : 'Push-pull on the tube') +
      row('Shape', crownShapeLabel(crownPart) +
        (crownShapeKey(crownPart) === 'coin' ? ' — broad grooves for grip' :
          crownShapeKey(crownPart) === 'knurled' ? ' — fine ridges for grip' :
            crownShapeKey(crownPart) === 'onion' ? ' — swells at the middle, for a large hand hold' :
              ' — faceted to a ridge, dress style')) : '';
    var crownBlock = crownPart
      ? '<section><h2>Crown</h2><table class="spec">' + crownRows + '</table></section>' : '';

    var notes = fitNotes().map(function (n) {
      return '<li class="' + n.level + '">' + esc(n.text) + '</li>';
    }).join('');

    /* What has been confirmed and what has not. The sheet is the page a maker works from, so
     * an unticked box has to be as plain on it as a ticked one. */
    var proofRows = proofLines(state.proof).map(function (l) {
      return '<tr' + (l.ticked ? ' class="done"' : '') + '><td class="box">' + (l.ticked ? '\u2611' : '\u2610') +
        '</td><td>' + esc(l.label) + '</td><td>' + (l.ticked ? esc(l.atWords) : 'not confirmed') + '</td></tr>';
    }).join('');
    var proofBlock = '<section><h2>Proof checklist</h2><p class="note">' +
      esc(proofSummary(state.proof)) + ' confirmed. A box that is not ticked is not confirmed.</p>' +
      '<table class="proof">' + proofRows + '</table></section>';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
      '<title>' + esc(title) + ' — build sheet</title><style>' + SHEET_CSS + '</style></head><body>' +
      '<header><h1>Watch build sheet</h1><p class="sub">' + esc(title) + ' · ' + esc(today) + '</p></header>' +
      '<div class="hero"><div class="shot">' + svg.outerHTML + '</div>' +
      '<table class="facts">' + facts + '</table></div>' +
      '<h2>Dial design</h2>' +
      (part ? '<div class="dialdesign">' + artwork + '<table class="spec">' + dialRows + '</table></div>'
        : '<p class="note">No custom dial is fitted — the catalogue dial in the parts list is on the bench.</p>') +
      bezBlock +
      crownBlock +
      strapBlock +
      proofBlock +
      '<section class="partsblock"><h2>Parts list</h2><table class="parts"><thead><tr><th>Layer</th>' +
      '<th>Part</th><th>Supplier</th><th class="r">Price</th></tr></thead><tbody>' + parts + '</tbody></table>' +
      '<div class="grandtotal"><span>Total</span><span>' + esc(total) + '</span></div></section>' +
      '<p class="note">Each part links to its supplier\'s search for that part. Prices are rough estimates' +
      (res.checked ? ' checked ' + isoDateWords(res.checked) : '') +
      ', and leave out shipping, duties and a maker\'s labour. Listings move, so check the exact bore, ' +
      'diameter and thread on the listing before ordering.</p>' +
      '<h2>Fit check</h2><ul class="fit">' + notes + '</ul>' +
      '<footer>Watch Studio · dimensions from supplier data — verify bores, diameters and threads before ordering.</footer>' +
      '</body></html>';
  }

  function exportBuildSheet() {
    toast('Laying out the build sheet…');
    window.desktop.exportPdf({ design: designName(), content: buildSheetHtml() })
      .then(function (res) {
        if (res && res.saved) toast('Build sheet saved.');
        else if (res && res.error) toast('The build sheet could not be saved.');
      }, function () { toast('The build sheet could not be saved.'); });
  }

  /* One click: straight into the remembered folder, then the folder opens with the file
   * selected. No dialog, and nothing leaves this computer. */
  function copyBuildSheet() {
    toast('Laying out the build sheet…');
    window.desktop.copyPdf({ design: designName(), content: buildSheetHtml() })
      .then(function (res) {
        if (res && res.saved) toast('Build sheet copied to ' + res.folder);
        else if (res && res.error) toast('The build sheet could not be copied.');
      }, function () { toast('The build sheet could not be copied.'); });
  }

  /* Native printing: the main process shows the 100% scale warning, then opens the Windows
   * print dialog with the same A4 sheet and its 50 mm calibration bar. */
  function printSheetAtTrueSize(payload, what) {
    if (!(window.desktop && typeof window.desktop.printSheet === 'function')) {
      toast('Printing needs the desktop app.');
      return Promise.resolve(null);
    }
    toast('Opening the print dialog…');
    return window.desktop.printSheet(payload).then(function (res) {
      if (res && res.printed) toast(what + ' sent to the printer. Check that the 50 mm bar measures 50 mm.');
      else if (res && res.canceled) toast('Printing cancelled.');
      else toast(what + ' could not be printed.');
      return res || null;
    }, function () {
      toast(what + ' could not be printed.');
      return null;
    });
  }

  function printBuildSheet() {
    return printSheetAtTrueSize({ design: designName(), title: 'Build sheet', content: buildSheetHtml() }, 'Build sheet');
  }

  function chooseExportFolder() {
    window.desktop.chooseExportFolder().then(function (res) {
      if (res && res.chosen) toast('Build sheets now copy to ' + res.folder);
    }, function () { /* a cancelled dialog needs no message */ });
  }

  /* A check run (WS_USER_DATA) reads the sheet a PDF would carry straight from the page,
   * so it can assert what goes into the file without a native save dialog. */
  if (window.desktop.testMode) {
    window.__buildSheet = buildSheetHtml;
    window.__dialTemplateHtml = dialTemplateHtml;
    window.__printBuildSheet = printBuildSheet;
    window.__printDialTemplate = printDialTemplateNative;
    window.__proof = function () { return proofText(designName(), state.proof, new Date()); };
    window.__spec = function () { return currentSpec(); };
    window.__proofState = function () { return JSON.parse(JSON.stringify(state.proof)); };
    window.__dialSvgText = function () {
      return dialSvgText().then(function (out) { return out.text; });
    };
  }

  el.designsavebtn.addEventListener('click', saveWatchDesign);
  if (el.designrenamebtn) el.designrenamebtn.addEventListener('click', renameWatchDesign);
  if (el.newwatchbtn) el.newwatchbtn.addEventListener('click', openNewWatch);
  if (el.newwatch) {
    ['nwclose', 'nwcancel'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', function () { closeNewWatch(); });
    });
    var nwOpenFile = document.getElementById('nwopenfile');
    if (nwOpenFile) nwOpenFile.addEventListener('click', openNewWatchFile);
    el.nwtemplatelist.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-nwtpl]');
      if (!btn) return;
      var id = btn.getAttribute('data-nwtpl');
      closeNewWatch(false);
      if (startFromTemplate(id, { toMovement: true })) refocus('#builds');
    });
    el.nwsavedlist.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-nwsaved]');
      if (!btn) return;
      var id = btn.getAttribute('data-nwsaved');
      closeNewWatch(false);
      loadWatchDesign(id);
    });
    /* Same rule as the other dialogs: Escape closes, a click beside it does not. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.newwatch.hidden) closeNewWatch();
    });
  }

  if (el.designcomparebtn) el.designcomparebtn.addEventListener('click', openCompare);
  if (el.cmpa) el.cmpa.addEventListener('change', renderCompare);
  if (el.cmpb) el.cmpb.addEventListener('change', renderCompare);
  if (el.compare) {
    /* Same rule as the other dialogs: the buttons or Escape close it, a click beside it does
     * not — and nothing in it changes a build. */
    ['cmclose', 'cmdone'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', closeCompare);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.compare.hidden) closeCompare();
    });
  }
  if (el.designcopybtn) el.designcopybtn.addEventListener('click', duplicateWatchDesign);
  if (el.designopenbtn) el.designopenbtn.addEventListener('click', openBuildFile);
  if (el.designsavefilebtn) el.designsavefilebtn.addEventListener('click', saveBuildFile);
  if (el.designmakerbtn) el.designmakerbtn.addEventListener('click', sendToMaker);
  if (el.libraryexportbtn) el.libraryexportbtn.addEventListener('click', exportLibraryFile);
  if (el.picturebtn) el.picturebtn.addEventListener('click', function () { saveWatchPicture(); });
  if (el.libraryimportbtn) el.libraryimportbtn.addEventListener('click', importLibraryFile);
  if (el.saverecoverrestore) el.saverecoverrestore.addEventListener('click', restoreFromBackup);
  if (el.saverecoverclose) el.saverecoverclose.addEventListener('click', hideSaveRecover);

  /* A `.watchbuild` dropped on the window opens, so handing one to a maker is a drag. The
   * page reads the dropped File itself — a File needs no path and no Node. */
  document.addEventListener('dragover', function (e) {
    if (!e.dataTransfer) return;
    var types = e.dataTransfer.types || [];
    if (Array.prototype.indexOf.call(types, 'Files') === -1) return;
    e.preventDefault();
    document.body.classList.add('dropping');
  });
  document.addEventListener('dragleave', function (e) {
    if (!e.relatedTarget) document.body.classList.remove('dropping');
  });
  document.addEventListener('drop', function (e) {
    document.body.classList.remove('dropping');
    if (!e.dataTransfer) return;
    e.preventDefault();
    var file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (!/\.(watchbuild|json)$/i.test(file.name || '')) {
      toast('Drop a .watchbuild file to open it.');
      return;
    }
    file.text().then(function (text) { openBuildText(text); },
      function () { toast('That file could not be read.'); });
  });
  el.designname.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (projectEntry()) renameWatchDesign(); else saveWatchDesign();
    }
  });
  el.designlist.addEventListener('click', function (e) {
    var del = e.target.closest('[data-design-del]');
    if (del) {
      var delId = del.getAttribute('data-design-del');
      if (armedDesign === delId) deleteWatchDesign(delId);
      else markArmedDesign(delId);
      return;
    }
    var item = e.target.closest('[data-design]');
    if (item) loadWatchDesign(item.getAttribute('data-design'));
  });

  /* Ctrl+Z / Cmd+Z undoes the last bench step and Ctrl+Y / Ctrl+Shift+Z redoes it. A field
   * being typed in keeps its own keys, and a dialog owns them while it is open (the dial
   * designer has its own history). */
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    var key = String(e.key || '').toLowerCase();
    var isUndo = key === 'z' && !e.shiftKey;
    var isRedo = key === 'y' || (key === 'z' && e.shiftKey);
    if (!isUndo && !isRedo) return;
    var target = e.target || {};
    var tag = target.tagName || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
    if (anyDialogOpen()) return;
    if (isUndo) {
      if (!benchHistory.canUndo()) return;
      e.preventDefault();
      undoBenchChange();
    } else {
      if (!benchHistory.canRedo()) return;
      e.preventDefault();
      redoBenchChange();
    }
  });

  var benchUndoBtn = document.getElementById('benchundo');
  if (benchUndoBtn) benchUndoBtn.addEventListener('click', undoBenchChange);
  var benchRedoBtn = document.getElementById('benchredo');
  if (benchRedoBtn) benchRedoBtn.addEventListener('click', redoBenchChange);

  /* Ctrl+S (Cmd+S) writes the build back to the file it came from; the menu keeps Save build
   * as… for a new file. A text field being typed in keeps its own keys, as with the undo step. */
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (String(e.key || '').toLowerCase() !== 's') return;
    var target = e.target || {};
    if (target.tagName === 'TEXTAREA' || target.isContentEditable) return;
    e.preventDefault();
    saveBuildInPlace();
  });

  /* An armed Delete goes back to "Delete" as soon as the click lands anywhere else, the
   * way a dial row disarms: the button cannot sit there a click away from deleting while
   * the attention has moved on. The click that lands on the button itself is not that. */
  document.addEventListener('click', function (e) {
    if (armedDesign && !e.target.closest('[data-design-del]')) markArmedDesign(null);
  });
  document.getElementById('pdfcopy').addEventListener('click', copyBuildSheet);
  document.getElementById('pdf').addEventListener('click', exportBuildSheet);
  document.getElementById('printsheet').addEventListener('click', printBuildSheet);

  /* Export / share holds every sheet, picture and file action in one menu. The menu is fixed
   * to the window so the parts list cannot clip it on a short screen, opens above the button
   * when there is room, and closes after one choice, on Escape, or on any click outside it. */
  var shareBtn = document.getElementById('sharebtn');
  var shareMenu = document.getElementById('sharemenu');

  function placeShareMenu() {
    if (!shareBtn || !shareMenu) return;
    var r = shareBtn.getBoundingClientRect();
    var w = shareMenu.offsetWidth;
    var h = shareMenu.offsetHeight;
    var left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w));
    var top = r.top - h - 6;
    if (top < 8) top = Math.min(window.innerHeight - h - 8, r.bottom + 6);
    if (top < 8) top = 8;
    shareMenu.style.left = Math.round(left) + 'px';
    shareMenu.style.top = Math.round(top) + 'px';
  }

  function closeShareMenu(giveFocus) {
    if (!shareBtn || !shareMenu || shareMenu.hidden) return;
    shareMenu.hidden = true;
    shareBtn.setAttribute('aria-expanded', 'false');
    if (giveFocus) shareBtn.focus();
  }

  function openShareMenu() {
    if (!shareBtn || !shareMenu) return;
    shareMenu.hidden = false;
    shareBtn.setAttribute('aria-expanded', 'true');
    placeShareMenu();
    var first = shareMenu.querySelector('button');
    if (first) first.focus();
  }

  if (shareBtn && shareMenu) {
    function shareHasFocus(target) {
      return !!(target && (target.closest('#sharemenu') || target.closest('#sharebtn')));
    }
    shareBtn.addEventListener('focusout', function (e) {
      if (!shareMenu.hidden && !shareHasFocus(e.relatedTarget)) closeShareMenu(false);
    });
    shareMenu.addEventListener('focusout', function (e) {
      if (!shareMenu.hidden && !shareHasFocus(e.relatedTarget)) closeShareMenu(false);
    });
    shareBtn.addEventListener('click', function () {
      if (shareMenu.hidden) openShareMenu(); else closeShareMenu(false);
    });
    shareMenu.addEventListener('click', function (e) {
      if (e.target.closest('button')) closeShareMenu(true);
    });
    document.addEventListener('click', function (e) {
      if (shareMenu.hidden) return;
      if (e.target.closest('#sharemenu') || e.target.closest('#sharebtn')) return;
      closeShareMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || shareMenu.hidden) return;
      e.preventDefault();
      closeShareMenu(true);
    });
    window.addEventListener('resize', function () { closeShareMenu(false); });
  }
  if (el.proof) {
    el.proof.addEventListener('change', function (e) {
      var box = e.target.closest('[data-proof]');
      if (box) toggleProof(box.getAttribute('data-proof'), box.checked);
    });
  }

  /* ---------------- dial designer ---------------- */

  var draft = null;
  /* Which catalogue dial the open draft was started from, so the picker can show it. */
  var draftSeed = null;
  var onWatchView = false;
  var lumeView = false;
  var showGuides = false;
  var draftStart = null;
  var draftSeedStart = null;
  var draftHistory = dialHistory(30, 800);
  var SAVED_SEED = '__saved';
  var restoreFocus = null; // what had focus before the designer opened
  var armedDelete = null;  // dial awaiting a second click on Delete
  var armedDesign = null;  // saved watch awaiting a second click on Delete
  var armedCustom = null;  // part added from a link, awaiting a second click on Delete

  /* ---------------- parts added from a supplier link ---------------- */

  /* Only the three layers a supplier page describes in enough detail to add by hand. A
   * movement, bezel, crystal or crown is measured against the rest of the build in ways a
   * listing rarely states, so those stay catalogue-only. */
  var CUSTOM_CATS = { case: true, dial: true, strap: true };

  var MOUNTS = [
    { v: 'nh35', label: 'NH35 / NH36 / NH38 / NH34 footprint' },
    { v: 'miyota9015', label: 'Miyota 9015 footprint' },
    { v: 'miyota8215', label: 'Miyota 8215 footprint' },
    { v: 'miyota9075', label: 'Miyota 9075 footprint' },
    { v: 'miyota2115', label: 'Miyota 2115 footprint' },
    { v: 'miyota2035', label: 'Miyota 2035 footprint' },
    { v: 'vk63', label: 'VK63 / VK64 footprint' },
    { v: 'st1901', label: 'ST1901 footprint' },
    { v: 'qt25', label: 'VH / SP28 / Ronda quartz footprint' }
  ];

  var STRAP_TYPES = [
    { v: 'leather', label: 'Leather' },
    { v: 'bracelet', label: 'Metal bracelet' },
    { v: 'nato', label: 'NATO / perlon' },
    { v: 'rubber', label: 'Rubber' },
    { v: 'canvas', label: 'Canvas' }
  ];

  var DIAL_INDEX_STYLES = [
    { v: 'printed', label: 'Printed' },
    { v: 'applied', label: 'Applied' },
    { v: 'arabic', label: 'Arabic numerals' }
  ];

  var partCat = null;          // which layer the open dialog is adding
  var restorePartFocus = null; // what had focus before that dialog opened

  function customPart(id) {
    if (!id) return null;
    for (var i = 0; i < state.customParts.length; i++) {
      if (state.customParts[i].id === id) return state.customParts[i];
    }
    return null;
  }

  /* A part from a link arrives either from the saved build or inside a `.watchbuild` sent
   * from another PC, so the rules that decide whether it can be used are one function.
   * A part that lost its link or its layer could never be ordered from the sheet, which is
   * the point of keeping it, so it is dropped. An id already in the tray is kept as it is. */
  function adoptCustomParts(list) {
    var added = 0;
    (Array.isArray(list) ? list : []).forEach(function (p) {
      /* The same rule the library import uses: a part with no link or no kind could never be
       * ordered from the sheet, which is the only reason to keep it. */
      if (!usableLibraryPart(p)) return;
      if (customPart(p.id)) return;
      var copy = JSON.parse(JSON.stringify(p));
      copy.price = Number(copy.price) || 0;
      copy.quote = !copy.price;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(copy.checked || ''))) copy.checked = todayIso();
      state.customParts.push(copy);
      added += 1;
    });
    if (added) syncCustomParts();
    return added;
  }

  /* The catalogue is where every part lives, so a part from a link is put back into it on
   * load: the tray, the fit rules and the build sheet then treat it like any other part,
   * and it is priced and cleared by the same code. */
  function syncCustomParts() {
    ['case', 'dial', 'strap'].forEach(function (cat) {
      CATALOG[KEY[cat]] = CATALOG[KEY[cat]].filter(function (p) { return !p.custom; });
    });
    state.customParts.forEach(function (e) {
      var p = JSON.parse(JSON.stringify(e));
      p.custom = true;
      if (p.cat === 'dial') {
        p.texture = p.texture || 'matte';
        p.indices = p.indices || 'printed';
        p.accent = p.accent || '#d7dce2';
      }
      if (p.cat === 'strap') p.type = p.type || 'leather';
      CATALOG[KEY[p.cat]].push(p);
    });
  }

  /* "Sure?" in place, exactly as the saved-dial rows do it. */
  function markCustomArmed(id) {
    armedCustom = id;
    var btns = el.cards.querySelectorAll('[data-cp-del]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-cp-del') === id;
      btns[i].textContent = on ? 'Sure?' : 'Delete';
      btns[i].classList.toggle('arming', on);
    }
  }

  /* Removing the part takes it out of every tab's tray. If it was on the bench the build is
   * left without that layer rather than pointing at a part that no longer exists. */
  function deleteCustomPart(id) {
    var entry = customPart(id);
    if (!entry) return;
    rememberBench('removing “' + entry.name + '” from the tray');
    state.customParts = state.customParts.filter(function (p) { return p.id !== id; });
    CATEGORIES.forEach(function (c) { if (state[c.key] === id) state[c.key] = null; });
    armedCustom = null;
    syncCustomParts();
    syncLibraryDials();
    renderAll();
    save();
    toast('Removed “' + entry.name + '” from the tray.');
  }

  /* The page cannot navigate — the app is a local file — so a supplier link is handed to
   * the main process, which opens the default browser. */
  function openSupplierLink(url) {
    if (!url) return;
    if (window.desktop && typeof window.desktop.openLink === 'function') {
      window.desktop.openLink(url).then(function (res) {
        if (!res || !res.opened) toast('The listing did not open here — the link is on the part in the build sheet.');
      }, function () { toast('The listing did not open here.'); });
      return;
    }
    toast('The listing link is on the part in the build sheet.');
  }

  function hostSupplier(url) {
    var m = String(url || '').match(/^https?:\/\/([^/?#]+)/i);
    if (!m) return '';
    var host = m[1].toLowerCase().replace(/^www\./, '');
    if (/aliexpress\./.test(host)) return 'AliExpress';
    if (/cousinsuk\./.test(host)) return 'Cousins UK';
    if (/esslinger\./.test(host)) return 'Esslinger';
    if (/namokimods\./.test(host)) return 'Namoki Mods';
    return host;
  }

  /* An ISO date the way the parts list and the sheet read it, parsed as written rather than
   * through Date: `new Date('2026-12-08')` is UTC midnight, which is the day before in the
   * Americas, and a price date must not drift by a day with the reader's timezone. */
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  function isoDateWords(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    var month = MONTH_NAMES[Number(m[2]) - 1];
    return month ? Number(m[3]) + ' ' + month + ' ' + m[1] : '';
  }

  /* Today, for a price entered by hand on a part added from a supplier link. */
  function todayIso() {
    var d = new Date();
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function dateWords(d) {
    return d === 'none' ? 'no window'
      : d === 'date430' ? 'date at 4:30'
        : d === 'daydate3' ? 'day-date at 3'
          : d === 'date6' ? 'date at 6'
            : 'date at 3';
  }

  /* Defaults come off the bench, so a part is added to what is already fitted: the case
   * takes the movement's footprint, the dial is cut for the movement, the strap takes the
   * lug width. All of them stay editable. */
  function partDefaults(cat) {
    var mv = partOf(state, 'movement');
    var dmv = benchDialMovement();
    var ad = partOf(state, 'adapter');
    var caseAd = adapterFor(mv, ad);
    var cs = partOf(state, 'case');
    var d = {};
    if (cat === 'case') {
      d.family = mv ? (caseAd ? caseAd.to : (mv.mount || mv.family)) : 'nh35';
      d.dia = 39;
      d.lug = cs ? cs.lugWidth : 20;
      d.crystal = 31.5;
      d.opening = 30;
      d.bezel = d.family === 'nh35' ? 38 : '';
      d.height = 12;
      d.pushers = !!(mv && mv.pushers);
      d.gmtClear = !!(mv && mv.family === 'nh34');
    } else if (cat === 'dial') {
      d.dia = (typeof DIAL_FIT !== 'undefined' && DIAL_FIT[dmv.family] && DIAL_FIT[dmv.family].dia) || 28.5;
      d.indices = 'printed';
      d.color = '#132a45';
      d.accent = '#d7dce2';
    } else {
      d.lug = cs ? cs.lugWidth : 20;
      d.type = 'leather';
      d.color = '#1c1e21';
    }
    return d;
  }

  function partFormFields(d) {
    var html = '';
    html += '<div class="dgroup full"><label class="dlabel">Product link</label>' +
      '<input class="dinput" type="url" data-field="url" spellcheck="false" ' +
      'placeholder="https://www.aliexpress.com/item/…"></div>';

    html += '<div class="dgroup"><label class="dlabel">Name</label>' +
      '<input class="dinput" data-field="name" maxlength="60" placeholder="What the sheet should call it"></div>';

    html += '<div class="dgroup"><label class="dlabel">Price <span class="dval">blank = quote</span></label>' +
      '<input class="dinput" type="number" min="0" step="0.01" data-field="price" placeholder="0.00"></div>';

    html += '<div class="dgroup"><label class="dlabel">Supplier</label>' +
      '<input class="dinput" data-field="supplier" maxlength="40" placeholder="read from the link"></div>';

    if (partCat === 'case') {
      html += '<div class="dgroup full"><label class="dlabel">Movement footprint</label>' +
        '<select class="dinput" data-field="family">' + optionList(MOUNTS, d.family) + '</select></div>';
      html += '<div class="dgroup"><label class="dlabel">Case Ø (mm)</label>' +
        '<input class="dinput" type="number" min="20" max="50" step="0.5" data-field="dia" value="' + d.dia + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Lug width (mm)</label>' +
        '<input class="dinput" type="number" min="10" max="26" step="1" data-field="lug" value="' + d.lug + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Crystal seat (mm)</label>' +
        '<input class="dinput" type="number" min="15" max="40" step="0.1" data-field="crystal" value="' + d.crystal + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Dial opening (mm)</label>' +
        '<input class="dinput" type="number" min="15" max="40" step="0.1" data-field="opening" value="' + d.opening + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Bezel recess <span class="dval">blank = none</span></label>' +
        '<input class="dinput" type="number" min="20" max="45" step="0.1" data-field="bezel" value="' + (d.bezel === '' ? '' : d.bezel) + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Height (mm)</label>' +
        '<input class="dinput" type="number" min="5" max="20" step="0.1" data-field="height" value="' + d.height + '"></div>';
      html += '<div class="dgroup full dchecks">' +
        '<label class="dcheck"><input type="checkbox" data-field="pushers"' + (d.pushers ? ' checked' : '') + '> Chronograph pushers</label>' +
        '<label class="dcheck"><input type="checkbox" data-field="gmtclear"' + (d.gmtClear ? ' checked' : '') + '> GMT pinion clearance</label></div>';
    } else if (partCat === 'dial') {
      var mv = benchDialMovement();
      html += '<div class="dgroup full"><p class="dnote">Cut for the ' + esc(mv ? mv.name : 'movement') + ': ' +
        dateWords(mv ? mv.date : 'none') + (mv && mv.subdials ? ', registers at ' + layoutLabel(mv.subdials) : '') +
        (mv && mv.gmt ? ', 24 h track' : '') + '.</p></div>';
      html += '<div class="dgroup"><label class="dlabel">Dial Ø (mm)</label>' +
        '<input class="dinput" type="number" min="20" max="36" step="0.1" data-field="dia" value="' + d.dia + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Indices</label>' +
        '<select class="dinput" data-field="indices">' + optionList(DIAL_INDEX_STYLES, d.indices) + '</select></div>';
      html += '<div class="dgroup"><label class="dlabel">Base colour</label>' +
        '<input class="dinput dcolor" type="color" data-field="color" value="' + d.color + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Index colour</label>' +
        '<input class="dinput dcolor" type="color" data-field="accent" value="' + d.accent + '"></div>';
    } else {
      html += '<div class="dgroup"><label class="dlabel">Lug width (mm)</label>' +
        '<input class="dinput" type="number" min="10" max="26" step="1" data-field="lug" value="' + d.lug + '"></div>';
      html += '<div class="dgroup"><label class="dlabel">Type</label>' +
        '<select class="dinput" data-field="type">' + optionList(STRAP_TYPES, d.type) + '</select></div>';
      html += '<div class="dgroup full"><label class="dlabel">Colour</label>' +
        '<input class="dinput dcolor" type="color" data-field="color" value="' + d.color + '"></div>';
    }
    return html;
  }

  function openPartDialog(cat) {
    if (!CUSTOM_CATS[cat]) return;
    if (cat === 'dial' && !partOf(state, 'movement')) {
      toast('Choose a movement first — a dial is cut to its feet, windows and registers.');
      return;
    }
    partCat = cat;
    restorePartFocus = document.activeElement;
    var mv = partOf(state, 'movement');
    el.pcontrols.innerHTML = partFormFields(partDefaults(cat));
    el.pnote.textContent = cat === 'case'
      ? 'The fit check reads these sizes. A listing that does not state one: leave the default and confirm it with the seller.'
      : cat === 'dial'
        ? 'The tray checks the diameter against the case opening; feet, windows and registers come from the movement.'
        : 'The straps list matches the case lugs, so the width is what the fit check reads.';
    el.partadd.hidden = false;
    document.body.classList.add('designing');
    setPageInert(true);
    el.pcard.focus();
    var first = el.pcontrols.querySelector('[data-field="url"]');
    if (first) first.focus();
  }

  function closePartDialog() {
    if (!el.partadd || el.partadd.hidden) return;
    el.partadd.hidden = true;
    document.body.classList.remove('designing');
    setPageInert(false);
    if (restorePartFocus && document.contains(restorePartFocus)) restorePartFocus.focus();
    restorePartFocus = null;
    partCat = null;
  }

  function formValue(field) {
    var node = el.pcontrols.querySelector('[data-field="' + field + '"]');
    if (!node) return '';
    return node.type === 'checkbox' ? node.checked : String(node.value || '').trim();
  }

  function formNumber(field, dflt, min, max) {
    var v = parseFloat(String(formValue(field)).replace(/[^0-9.]/g, ''));
    if (!isFinite(v) || v <= 0) return dflt;
    if (min != null && v < min) return min;
    if (max != null && v > max) return max;
    return v;
  }

  function addPartFromForm() {
    var cat = partCat;
    if (!CUSTOM_CATS[cat]) return;
    var url = String(formValue('url'));
    var link = el.pcontrols.querySelector('[data-field="url"]');
    if (!/^https?:\/\/[^\s]+$/i.test(url)) {
      toast('Paste the whole product link — it has to start with http:// or https://.');
      if (link) link.focus();
      return;
    }
    var name = String(formValue('name')).slice(0, 60);
    if (!name) {
      toast('Give the part a name — it is what the build sheet lists.');
      var nm = el.pcontrols.querySelector('[data-field="name"]');
      if (nm) nm.focus();
      return;
    }
    var supplier = String(formValue('supplier')).slice(0, 40) || hostSupplier(url);
    var price = parseFloat(String(formValue('price')).replace(/[^0-9.]/g, ''));
    if (!isFinite(price) || price < 0) price = 0;

    var part = {
      id: 'cp_' + cat + '_' + Date.now().toString(36),
      cat: cat, custom: true, url: url, name: name, supplier: supplier,
      price: price, quote: price === 0, checked: todayIso()
    };

    if (cat === 'case') {
      part.family = String(formValue('family')) || 'nh35';
      part.dia = formNumber('dia', 39, 20, 50);
      part.lugWidth = formNumber('lug', 20, 10, 26);
      part.crystalDia = formNumber('crystal', 31.5, 15, 40);
      part.dialOpening = formNumber('opening', 30, 15, 40);
      part.bezelRecess = formNumber('bezel', 0, 5, 45) || null;
      part.height = formNumber('height', 12, 5, 20);
      part.gmtClear = formValue('gmtclear') === true;
      if (formValue('pushers') === true) part.pushers = 2;
      part.crownThread = part.family === 'miyota9015' || part.family === 'miyota8215' ||
        part.family === 'miyota9075' ? 'miyota-std' : 'sii-dt';
      part.spec = 'Ø' + part.dia + ' · lug ' + part.lugWidth + ' · ' + part.crystalDia + ' mm crystal' +
        (part.bezelRecess ? ' · ' + part.bezelRecess + ' bezel' : ' · plain bezel') + ' · your link';
    } else if (cat === 'dial') {
      var mv = benchDialMovement();
      if (!mv) { toast('Choose a movement first — a dial is cut to its feet and windows.'); return; }
      part.family = mv.family;
      part.dia = formNumber('dia', 28.5, 20, 36);
      part.date = mv.date;
      part.subdials = mv.subdials || null;
      part.gmtTrack = !!mv.gmt;
      part.color = String(formValue('color')) || '#132a45';
      part.accent = String(formValue('accent')) || '#d7dce2';
      part.texture = 'matte';
      part.indices = String(formValue('indices')) || 'printed';
      part.spec = 'Ø' + part.dia + ' · ' + dateWords(mv.date) + ' · your link';
    } else {
      part.lugWidth = formNumber('lug', 20, 10, 26);
      part.type = String(formValue('type')) || 'leather';
      part.color = String(formValue('color')) || '#1c1e21';
      part.spec = part.lugWidth + ' mm · ' + part.type + ' · your link';
    }

    rememberBench('adding “' + part.name + '” from ' + part.supplier);
    state.customParts.push(part);
    syncCustomParts();
    if (cat === 'dial') syncLibraryDials();
    closePartDialog();
    renderAll();
    save();
    refocus('#cards .card[data-id="' + part.id + '"]');
    toast('Added “' + part.name + '” from ' + part.supplier + ' — the build sheet links straight to it.');
  }

  if (el.partadd) {
    document.getElementById('pclose').addEventListener('click', closePartDialog);
    document.getElementById('pcancel').addEventListener('click', closePartDialog);
    document.getElementById('padd').addEventListener('click', addPartFromForm);
    /* Same rule as the designer: a stray click beside the dialog must not throw away the
     * part half typed into it. */
    el.pcontrols.addEventListener('input', function (e) {
      var field = e.target.getAttribute('data-field');
      if (field === 'url') {
        var s = el.pcontrols.querySelector('[data-field="supplier"]');
        if (s && s.getAttribute('data-touched') !== '1') s.value = hostSupplier(e.target.value);
      }
      if (field === 'supplier') e.target.setAttribute('data-touched', '1');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el.partadd.hidden) closePartDialog();
    });
  }

  /* Repainting the tray throws away the control that had focus and a closed dialog has
   * nothing to hand it back to, so each caller names the control that takes it next. */
  function refocus(selector) {
    var next = document.querySelector(selector);
    if (next) next.focus();
  }

  function libraryEntry(id) {
    if (!id) return null;
    for (var i = 0; i < state.library.length; i++) if (state.library[i].id === id) return state.library[i];
    return null;
  }

  function newLibraryId() {
    var n = 1;
    while (libraryEntry('cd_' + n)) n++;
    return 'cd_' + n;
  }

  function isLibraryDial(id) {
    return String(id || '').indexOf('cd_') === 0;
  }

  /* The movement a dial is cut to on this bench: the movement itself, or the family the
   * spacer adapter gives it — a VH31 on the NH35 spacer cuts an NH35-feet dial. */
  function benchDialMovement() {
    return dialMovementFor(partOf(state, 'movement'), partOf(state, 'adapter'));
  }

  /* Every saved design is cut for the movement in the build and put in the dial tray
   * under its own id, so it can be picked like any catalogue dial on any style. The
   * dial is cut for one calibre — opening, date window, registers, GMT track — so a
   * part registered for the old movement would read "won't fit" forever. */
  function syncLibraryDials() {
    CATALOG.dials = CATALOG.dials.filter(function (d) { return !isLibraryDial(d.id); });
    var mv = benchDialMovement();
    if (!mv) return;
    var cs = partOf(state, 'case');
    state.library.forEach(function (e) {
      CATALOG.dials.push(customDialPart(e.design, mv, e.id, cs && cs.dialOpening));
    });
  }

  /* "Sure?" is the button's own label, so the one row that is armed is relabelled in place
   * instead of repainting the tray — the click keeps its focus, and this is the only place
   * that writes `armedDelete`, so the label and the arming always change together. */
  function markArmed(id) {
    armedDelete = id;
    var btns = el.cards.querySelectorAll('[data-lib-del]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-lib-del') === id;
      btns[i].textContent = on ? 'Sure?' : 'Delete';
      btns[i].classList.toggle('arming', on);
    }
  }

  /* Removing a design takes its card out of every style's tray; if it was the dial on
   * the bench the build is left without one rather than pointing at a missing part. */
  function deleteLibraryDial(id) {
    if (!libraryEntry(id)) return;
    rememberBench('deleting a saved dial');
    var wasFitted = state.dial === id;
    state.library = state.library.filter(function (e) { return e.id !== id; });
    if (wasFitted) state.dial = null;
    syncLibraryDials();
    renderAll();
    refocus('#cards .card[data-action="design"]');
    save();
    toast(wasFitted
      ? 'Saved dial deleted — it was on the bench, so the design has no dial now.'
      : 'Saved dial deleted — it is gone from every template\'s tray.');
  }

  function seedDesign(dl) {
    var d = dialDesignFromCatalogue(dl, null);
    var seedCase = partOf(state, 'case');
    /* A square case opens the designer in square, so the cut matches the bench it is for. */
    if (!dl && seedCase && seedCase.shape === 'square') d.shape = 'square';
    return d;
  }

  function optionList(list, value) {
    return list.map(function (o) {
      return '<option value="' + o.v + '"' + (o.v === value ? ' selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }

  /* ---------------- fonts installed on this PC ---------------- */

  var fontList = null; // [{ family, style, file }] from the main process, read once

  function ensureFonts() {
    if (fontList) return Promise.resolve(fontList);
    if (!window.desktop || typeof window.desktop.listFonts !== 'function') {
      fontList = [];
      return Promise.resolve(fontList);
    }
    return window.desktop.listFonts().then(function (list) {
      fontList = Array.isArray(list) ? list : [];
      return fontList;
    }, function () {
      fontList = [];
      return fontList;
    });
  }

  function fontEntry(family) {
    if (!fontList || !family) return null;
    for (var i = 0; i < fontList.length; i++) if (fontList[i].family === family) return fontList[i];
    return null;
  }

  /* The two built-in stacks stay at the top — they always render — and every family the
   * machine has follows. A design saved on another PC keeps its family as an option even
   * when this machine does not have it, so opening it does not silently change the font. */
  function fontOptions(current) {
    var html = DIAL_FONTS.map(function (o) {
      return '<option value="' + esc(o.v) + '"' + (o.v === current ? ' selected' : '') + '>' +
        esc(o.label) + '</option>';
    }).join('');
    if (fontList && fontList.length) {
      html += '<optgroup label="Installed on this PC">' + fontList.map(function (f) {
        return '<option value="' + esc(f.family) + '"' + (f.family === current ? ' selected' : '') + '>' +
          esc(f.family) + '</option>';
      }).join('') + '</optgroup>';
    }
    if (isSystemFont(current) && !fontEntry(current)) {
      html += '<option value="' + esc(current) + '" selected>' + esc(current) + '</option>';
    }
    return html;
  }

  /* The dial's SVG for a custom dial. With a font from this PC and embedding on, the
   * file carries the face itself, so the maker sees the design as it was drawn even
   * without that font installed; without it the SVG still names the family. Only the
   * characters this artwork sets travel with it, which is what keeps the file small. */
  function dialSvgText(design) {
    var d = design || draft;
    if (!d) return Promise.resolve({ text: '', embedded: false });
    var mv = benchDialMovement();
    var part = customDialPart(d, mv, null, (partOf(state, 'case') || {}).dialOpening);
    var entry = fontEntry(part.font);
    var plain = { text: dialExportSvg(part, mv), embedded: false };
    if (!part.fontEmbed || !entry) return Promise.resolve(plain);
    if (!window.desktop || typeof window.desktop.readFont !== 'function') return Promise.resolve(plain);
    return window.desktop.readFont(entry.file, dialSvgChars(plain.text)).then(function (res) {
      if (!res || !res.ok || !res.data) return plain;
      return {
        text: dialExportSvg(part, mv, { family: part.font, data: res.data, format: res.format }),
        embedded: true
      };
    }, function () { return plain; });
  }

  function saveDialSvg() {
    if (!draft) return;
    var filename = 'dial-' + dialSlug(draft.name) + '.svg';
    dialSvgText().then(function (out) {
      downloadText(filename, out.text, 'image/svg+xml;charset=utf-8');
      if (draft.fontEmbed && isSystemFont(draft.font) && !out.embedded) {
        toast('The font could not be embedded — send the font file with the SVG.');
      }
    });
  }

  /* One page at true size: the dial alone, with guides and a 50 mm scale bar so the maker
   * can check the printer did not scale it. */
  function dialTemplateHtml() {
    var mv = benchDialMovement();
    var cs = partOf(state, 'case');
    if (!draft || !mv) return '';
    var part = customDialPart(draft, mv, null, cs && cs.dialOpening);
    var wide = part.dia + 6;
    var half = wide / 2;
    var hole = dialHoleFor(part, mv);
    var feet = ((DIAL_FIT[mv.family] || {}).feetSet || {}).positions || [];
    var sizeText = dialCutSizeText(part.shape, part.dia) + (part.cutCustom ? ' (custom cut)' : '');
    var css = [
      '@page { size: A4; margin: 14mm; }',
      '* { box-sizing: border-box; }',
      'body { margin: 0; color: #1c2228; font: 10.5pt/1.5 "Segoe UI", system-ui, sans-serif; text-align: center; }',
      'header { border-bottom: 2px solid #1c2228; padding-bottom: 6px; margin-bottom: 10mm; text-align: left; }',
      'h1 { margin: 0; font-size: 20pt; }',
      '.sub { margin: 2px 0 0; color: #5b6670; font-size: 9.5pt; }',
      '.dialart { margin: 0; }',
      '.dialart svg { display: block; margin: 0 auto; }',
      '.dialart figcaption { margin-top: 3mm; font-size: 9pt; color: #5b6670; }',
      '.scalebar { margin: 10mm auto 0; width: 50mm; }',
      '.scalebar .bar { display: block; width: 50mm; height: 2.4mm; border: 0.3mm solid #1c2228; border-top: 0; }',
      '.scalebar .cap { display: block; margin-top: 1mm; font-size: 8.5pt; color: #5b6670; }',
      '.note { max-width: 110mm; margin: 4mm auto 0; font-size: 8.5pt; color: #5b6670; text-align: left; }',
      '.info { max-width: 110mm; margin: 8mm auto 0; padding-top: 4mm; border-top: 1px solid #d6dbe0; font-size: 9pt; color: #3c454e; text-align: left; }'
    ].join('\n');
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
      '<title>' + esc(part.name) + ' — dial template</title><style>' + css + '</style></head><body>' +
      '<header><h1>Dial template</h1><p class="sub">' + esc(part.name) + ' · ' + esc(mv.name) +
      ' · ' + esc(sizeText) + '</p></header>' +
      '<figure class="dialart"><svg viewBox="' + (-half).toFixed(2) + ' ' + (-half).toFixed(2) + ' ' +
      wide.toFixed(2) + ' ' + wide.toFixed(2) + '" width="' + wide.toFixed(2) + 'mm" height="' +
      wide.toFixed(2) + 'mm">' + dialDefsSvg() + dialFaceSvg(part) + dialGuideSvg(part, mv) + '</svg>' +
      '<figcaption>True scale · ' + esc(sizeText) + '</figcaption></figure>' +
      '<div class="scalebar"><span class="bar"></span><span class="cap">50 mm</span></div>' +
      '<p class="note">Print at 100% / actual size. Turn off “fit to page” and headers and footers. ' +
      'Measure the bar: 50 mm at 100%. If it is not 50 mm, the dial is not true size.</p>' +
      '<p class="info">Centre hole: ' + (hole == null ? 'per maker cutout — confirm' :
        hole === 0 ? 'none' : 'Ø' + hole.toFixed(2) + ' mm') + ' · Thickness: 0.40 mm' +
      (feet.length ? ' · Dial feet and date guides are drawn on the template.' : ' · Date guide is drawn if the dial has a window.') +
      '</p></body></html>';
  }

  function printDialTemplate() {
    if (!draft) return;
    if (!(window.desktop && typeof window.desktop.exportPdf === 'function')) {
      toast('Saving a PDF needs the desktop app.');
      return;
    }
    var html = dialTemplateHtml();
    if (!html) return;
    toast('Laying out the dial template…');
    window.desktop.exportPdf({
      design: draft.name, content: html, title: 'Save dial template',
      prefix: 'Dial template', error: 'The dial template was not written.'
    }).then(function (res) {
      if (res && res.saved) toast('Dial template saved.');
      else if (res && res.error) toast('The dial template could not be saved.');
    }, function () { toast('The dial template could not be saved.'); });
  }

  /* Same template, straight to the native print dialog rather than saved as a PDF. */
  function printDialTemplateNative() {
    if (!draft) return Promise.resolve(null);
    var html = dialTemplateHtml();
    if (!html) return Promise.resolve(null);
    return printSheetAtTrueSize({
      design: draft.name, title: 'Dial template', content: html
    }, 'Dial template');
  }

  function renderDesignerControls() {
    var mv = benchDialMovement();
    var d = draft;
    var swatches = ['#132a45', '#10141a', '#efe7d8', '#c88f74', '#16342a', '#3a2418', '#9dc3d4', '#7a1f1c'];
    var html = '';
    /* Technical and maker-only groups go into one folded Advanced options section, so the
     * designer opens on the look choices: name, colour, finish, markers and text. */
    var advHtml = '';
    var controls = el.dcontrols;
    var keep = { advOpen: false, scroll: 0, selector: '' };
    if (controls) {
      var oldAdv = document.getElementById('dadv');
      keep.advOpen = !!(oldAdv && oldAdv.open);
      keep.scroll = controls.scrollTop;
      var active = document.activeElement;
      if (active && controls.contains(active) && active !== controls) {
        if (active.id) {
          keep.selector = '#' + active.id;
        } else {
          var attrKeys = ['data-field', 'data-element-method', 'data-mg-field', 'data-mg', 'data-deco-field',
            'data-deco-num', 'data-deco', 'data-line-field', 'data-line', 'data-color', 'data-ref', 'data-ink',
            'data-subcolor', 'data-dial-preset', 'data-hour', 'data-tick-hour', 'data-layer-up', 'data-layer-down'];
          var selector = active.tagName.toLowerCase();
          attrKeys.forEach(function (key) {
            if (!active.hasAttribute(key)) return;
            selector += '[' + key + '="' + String(active.getAttribute(key)).replace(/"/g, '\\"') + '"]';
          });
          if (selector.indexOf('[') !== -1) keep.selector = selector;
        }
      }
    }

    /* Every dial the movement takes is a potential design: the picker copies its look, so a
     * one-off can start from the 7750's black dial or any other catalogue style. */
    var seeds = dialStartChoices(mv);
    if (seeds.length || draftSeed === SAVED_SEED) {
      var seedOpts = [];
      if (draftSeed === SAVED_SEED) seedOpts.push({ v: SAVED_SEED, label: 'The saved design on the bench' });
      seedOpts.push({ v: '', label: 'Blank design' });
      seeds.forEach(function (s) { seedOpts.push({ v: s.id, label: s.name }); });
      html += '<div class="dgroup full"><label class="dlabel">Start from</label>' +
        '<select class="dinput" id="dseed">' + optionList(seedOpts, draftSeed || '') + '</select>' +
        '<p class="dnote">A catalogue dial brings its colour, finish, markers, print ink and lume ' +
        'across. The cut, date window, feet and registers still come from the movement.</p></div>';
    }

    html += '<div class="dgroup"><label class="dlabel">Design name</label>' +
      '<input class="dinput" data-field="name" maxlength="24" value="' + esc(d.name) + '"></div>';

    html += '<div class="dgroup full"><label class="dlabel">Base colour <span class="dval" id="dcolorval">' +
      String(d.color).toUpperCase() + '</span></label><div class="dcolors">' +
      swatches.map(function (c) {
        return '<button class="dswatch' + (c.toLowerCase() === String(d.color).toLowerCase() ? ' on' : '') +
          '" data-color="' + c + '" style="background:' + c + '" title="' + c + '"></button>';
      }).join('') +
      '<input type="color" class="dcolor" id="dcolorinput" data-field="color" value="' + d.color + '"></div></div>';

    html += '<div class="dgroup"><label class="dlabel">Finish</label>' +
      '<select class="dinput" data-field="finish">' + optionList(DIAL_FINISHES, d.finish) + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel">Pattern</label>' +
      '<select class="dinput" data-field="pattern">' + optionList(DIAL_PATTERNS, d.pattern || 'none') + '</select></div>';

    if ((d.pattern || 'none') !== 'none') {
      var spacing = Number(d.patternSpacing) || 4;
      var contrast = Math.round((Number(d.patternDepth) || 0.5) * 100);
      html += '<div class="dgroup full dpatterntune">' +
        '<label class="dlabel">Pattern spacing <span class="dval" id="dpatspaceval">' + spacing.toFixed(1) + ' mm</span></label>' +
        '<input class="dinput drange" id="dpatspace" type="range" min="2" max="9" step="0.5" value="' + spacing + '">' +
        '<label class="dlabel">Engraving contrast <span class="dval" id="dpatdepthval">' + contrast + '%</span></label>' +
        '<input class="dinput drange" id="dpatdepth" type="range" min="20" max="90" step="5" value="' + contrast + '">' +
        '<p class="dnote">The field is cut to the dial circle and sits under the track, markers and text.</p>' +
        '</div>';
    }

    html += '<div class="dgroup"><label class="dlabel">Indices</label>' +
      '<select class="dinput" data-field="indices">' + optionList(DIAL_INDICES, d.indices) + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel">Numerals</label>' +
      '<select class="dinput" data-field="numerals">' + optionList(DIAL_NUMERALS, d.numerals || 'none') + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel">Number layout</label>' +
      '<select class="dinput" data-field="layout">' + optionList(DIAL_LAYOUTS, d.layout || 'full') + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel">Index colour</label>' +
      '<select class="dinput" data-field="metal">' + optionList(DIAL_METALS, d.metal) + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel">Lume</label>' +
      '<select class="dinput" data-field="lume">' + optionList(DIAL_LUME, d.lume) + '</select></div>';

    /* The dial cut: automatic from the movement and case, or a custom diameter and shape
     * for a non-standard case. The automatic cut stays the default. */
    var cutCase = partOf(state, 'case');
    var cutOpening = cutCase && cutCase.dialOpening;
    var cut = dialCutFor(d, mv, cutOpening);
    advHtml += '<div class="dgroup"><label class="dlabel" for="dcutdia">Dial size (mm)</label>' +
      '<input class="dinput" id="dcutdia" type="number" inputmode="decimal" min="' + DIAL_CUSTOM_DIA_MIN +
      '" max="' + DIAL_CUSTOM_DIA_MAX + '" step="0.1" value="' +
      (cut.customDia == null ? '' : cut.customDia.toFixed(1)) + '" placeholder="automatic"></div>' +
      '<div class="dgroup"><label class="dlabel" for="dcutshape">Dial shape</label>' +
      '<select class="dinput" id="dcutshape">' + optionList([
        { v: 'auto', label: 'Automatic' }, { v: 'round', label: 'Round' }, { v: 'square', label: 'Square' }
      ], cut.customShape || 'auto') + '</select></div>' +
      '<div class="dgroup full"><div class="dbtnrow"><button class="ghost tiny" id="dcutauto" type="button"' +
      (!cut.isCustom ? ' disabled' : '') + '>Use automatic cut</button></div>' +
      '<p class="dnote" id="dcutnote">' + esc(dialCutNote(d, mv, cutOpening, cutCase)) + '</p></div>';

    var lookPresets = state.dialPresets || [];
    advHtml += '<div class="dgroup full"><label class="dlabel">Full-look presets ' +
      '<span class="dval">' + lookPresets.length + ' of ' + DIAL_PRESETS_MAX + '</span></label>' +
      '<div class="dpair"><select class="dinput" id="dpresetpick" aria-label="Saved full-look preset"' +
        (lookPresets.length ? '' : ' disabled') + '>' +
        (lookPresets.length
          ? lookPresets.map(function (p) {
            return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
          }).join('')
          : '<option value="">No saved presets</option>') + '</select>' +
      '<input class="dinput" id="dpresetname" maxlength="24" placeholder="Preset name"></div>' +
      '<div class="dbtnrow"><button class="ghost tiny" id="dpresetsave" type="button">Save current look</button>' +
      '<button class="ghost tiny" id="dpresetapply" type="button"' + (lookPresets.length ? '' : ' disabled') + '>Apply preset</button>' +
      '<button class="ghost tiny" id="dpresetremove" type="button"' + (lookPresets.length ? '' : ' disabled') + '>Remove preset</button></div>' +
      '<p class="dnote">A preset keeps colour, finish, pattern, markers, tracks, text, sizes, decorations, ' +
      'curved text, extra window and the print-layer order. Logo, face image, name and ' +
      'dial cut stay as they are.</p></div>';

    var pLayers = dialPrintLayers(d);
    advHtml += '<div class="dgroup full"><label class="dlabel">Print layers ' +
      '<span class="dval">' + pLayers.length + ' · top row prints in front</span></label>';
    pLayers.forEach(function (pl, pi) {
      var plDisplay = dialPrintLayerDisplay(pl);
      advHtml += '<div class="dlayer" data-layer-row="' + esc(pl) + '">' +
        '<div class="dlayername">' + esc(plDisplay) + '</div>' +
        '<div class="dlayerbtns">' +
        '<button class="ghost tiny" type="button" data-layer-up="' + esc(pl) + '"' +
          (pi === 0 ? ' disabled' : '') + ' aria-label="Move ' + esc(plDisplay) + ' up"' +
          ' title="Move up, toward the front">Up</button>' +
        '<button class="ghost tiny" type="button" data-layer-down="' + esc(pl) + '"' +
          (pi === pLayers.length - 1 ? ' disabled' : '') + ' aria-label="Move ' + esc(plDisplay) + ' down"' +
          ' title="Move down, toward the back">Down</button>' +
        '</div></div>';
    });
    advHtml += '<p class="dnote">Top rows print over the rows below. Up and Down change the ' +
      'order on the dial, in the spec and in the exported SVG.</p></div>';

    /* How the dial gets made changes the spec more than any other choice, so it sits by the
     * name rather than among the drawing controls. What the preset cannot do for this design
     * is said here, before the spec is written. */
    var preset = makerPreset(d.maker);
    advHtml += '<div class="dgroup full"><label class="dlabel">Maker preset</label>' +
      '<select class="dinput" data-field="maker">' +
      optionList(DIAL_MAKER_PRESETS.map(function (p) { return { v: p.id, label: p.label }; }), preset.id) +
      '</select><p class="dnote">' + esc(preset.brief) + '</p></div>';
    var presetNotes = makerPresetNotes({ maker: preset.id, indices: d.indices });
    if (presetNotes.length) {
      advHtml += '<p class="dnote full presetwarn">' + esc(presetNotes.join(' ')) + '</p>';
    }
    var methods = dialElementMethods(d);
    advHtml += '<div class="dgroup full"><label class="dlabel">Production methods</label><div class="dmethods">' +
      DIAL_PRODUCTION_ELEMENTS.map(function (el) {
        return '<label class="dmethod"><span>' + esc(el.label) + '</span>' +
          '<select class="dinput" data-element-method="' + esc(el.key) + '" aria-label="' + esc(el.label) +
          ' production method">' + optionList(DIAL_PRODUCTION_METHODS, methods[el.key]) + '</select></label>';
      }).join('') +
      '</div><p class="dnote">Choose how the maker produces each element: pad-print, engraving, ' +
      'decal or applied work. The spec and build sheet record each choice.</p></div>';
    var raisedArtOptions = [{ v: '', label: 'Follow index colour' }].concat(DIAL_METALS);
    advHtml += '<div class="dgroup full"><label class="dlabel">Raised indices and artwork</label><div class="dmethods">' +
      '<label class="dmethod"><span>Index finish</span><select class="dinput" data-field="indexFinish" aria-label="Raised index finish">' +
        optionList(DIAL_RAISED_FINISHES, dialIndexFinish(d)) + '</select></label>' +
      '<label class="dmethod"><span>Artwork colour</span><select class="dinput" data-field="artMetal" aria-label="Raised artwork colour">' +
        optionList(raisedArtOptions, dialInkHex(d.artMetal) || '') + '</select></label>' +
      '<label class="dmethod"><span>Artwork finish</span><select class="dinput" data-field="artFinish" aria-label="Raised artwork finish">' +
        optionList(DIAL_RAISED_FINISHES, dialArtFinish(d)) + '</select></label>' +
      '</div><p class="dnote">Applied markers take the Index colour and this finish. Raised artwork takes its own colour and finish ' +
      'when an element in Production methods is set to Applied: numerals, logo, text, minute track or decorations. ' +
      'An applied logo takes one colour.</p></div>';
    html += '<div id="dreadability" class="dnote dgroup full readabilitywarn" role="status" aria-live="polite" hidden></div>';
    html += '<div id="dlayout" class="dnote dgroup full layoutwarn" role="status" aria-live="polite" hidden></div>';

    var fit = DIAL_FIT[mv.family] || {};
    var holeDefault = fit.hole == null ? null : Number(fit.hole);
    var holeValue = d.centreHole == null ? holeDefault : d.centreHole;
    advHtml += '<div class="dgroup"><label class="dlabel" for="dhole">Centre hole (mm)</label>' +
      '<input class="dinput" id="dhole" type="number" min="0" max="5" step="0.01" value="' +
        (holeValue == null ? '' : Number(holeValue).toFixed(2)) + '" placeholder="per maker">' +
      '<button class="ghost tiny" id="dholeuse" type="button"' + (d.centreHole == null ? ' disabled' : '') +
        '>Use movement value</button></div>';
    advHtml += '<div class="dgroup full"><p class="dnote" id="dholenote">' + esc(dialHoleNote(mv, d)) + '</p>' +
      (mv.drawing ? '<a class="dlink" id="ddrawing" href="' + esc(mv.drawing) +
        '" target="_blank" rel="noopener">' + esc(mv.name) + ' movement drawing (PDF)</a>' : '') + '</div>';

    html += '<div class="dgroup full"><label class="dlabel">Quick markers</label><div class="dbtnrow">' +
      '<button class="ghost tiny" type="button" data-dial-preset="minutes">Hour and minute marks</button>' +
      '<button class="ghost tiny" type="button" data-dial-preset="hours">Hour marks only</button>' +
      '<button class="ghost tiny" type="button" data-dial-preset="blank">Blank dial</button>' +
      '</div><p class="dnote">Changes markers, numerals and tracks only; colour and finish stay.</p></div>';

    html += '<div class="dgroup"><label class="dlabel">Font</label>' +
      '<select class="dinput" data-field="font">' + fontOptions(d.font) + '</select></div>';

    if (isSystemFont(d.font)) {
      html += '<div class="dgroup full dchecks"><label class="dcheck">' +
        '<input type="checkbox" data-field="fontEmbed"' + (d.fontEmbed !== false ? ' checked' : '') + '> ' +
        'Embed ' + esc(d.font) + ' in the exported SVG</label>' +
        '<p class="dnote">The face travels inside the file, so the maker sees the dial as you drew it ' +
        'without installing the font. The build sheet needs no such help: it is printed on this PC, ' +
        'so the PDF carries the lettering in the same face.</p></div>';
    }

    var numSizePct = dialSizePct(d, 'numberSize');
    var textSizePct = dialSizePct(d, 'textSize');
    html += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="dnumsize">Number size <span class="dval" id="dnumsizeval">' + numSizePct + '%</span></label>' +
      '<input class="dinput drange" id="dnumsize" type="range" min="' + DIAL_SIZE_MIN + '" max="' + DIAL_SIZE_MAX +
      '" step="5" value="' + numSizePct + '">' +
      '<label class="dlabel" for="dtextsize">Text size <span class="dval" id="dtextsizeval">' + textSizePct + '%</span></label>' +
      '<input class="dinput drange" id="dtextsize" type="range" min="' + DIAL_SIZE_MIN + '" max="' + DIAL_SIZE_MAX +
      '" step="5" value="' + textSizePct + '">' +
      '<p class="dnote">Scales the hour numerals, sector numerals and the text at 12 and 6. 100% is the standard size; ' +
      'markers, date window and tracks stay the same.</p></div>';

    /* The maker's own standard, picked instead of guessed. The nearest-match line in the spec
     * is a reading of the screen colour; a swatch chosen here is the reference the spec, the
     * sheet and the designer print, because a maker matches ink or paint to a physical book. */
    advHtml += '<div class="dgroup full"><label class="dlabel">Pantone / RAL swatch <span class="dval" id="drefval">' +
      (isChosenSwatch(d.color, d.colorRef) ? esc(swatchLabel(colourRefFor(d.color, d.colorRef))) : 'nearest match') +
      '</span></label><div class="drefs">' +
      DIAL_COLOUR_REFS.map(function (r) {
        var on = isChosenSwatch(d.color, d.colorRef) && String(r.hex).toLowerCase() === String(d.color).toLowerCase();
        return '<button class="dswatchref' + (on ? ' on' : '') + '" data-ref="' + r.hex + '" style="background:' + r.hex +
          '" title="' + esc(swatchLabel(r)) + '" aria-label="' + esc(swatchLabel(r)) + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"></button>';
      }).join('') + '</div>' +
      '<p class="dnote">Pick the standard the maker works to, and the spec prints that reference ' +
      'instead of the nearest match. Changing the colour with a plain swatch or the picker drops it again.</p></div>';

    /* The print ink: text, numerals, tracks, printed markers and register scales. It follows
     * the index colour until a swatch is picked, so a dark base can take a light print without
     * changing the metal markers. */
    var inkVal = dialInkHex(d.ink);
    advHtml += '<div class="dgroup full"><label class="dlabel">Print ink <span class="dval" id="dinkval">' +
      (inkVal ? inkVal.toUpperCase() : 'Match the index colour') + '</span></label>' +
      '<div class="dcolors">' +
      DIAL_PRINT_INKS.map(function (c) {
        return '<button class="dinkswatch' + (inkVal === c.v ? ' on' : '') +
          '" data-ink="' + c.v + '" style="background:' + c.v + '" title="' + esc(c.label) +
          '" aria-label="Print ink ' + esc(c.label) + '"></button>';
      }).join('') +
      '<input type="color" class="dcolor" id="dinkcolor" value="' +
        (inkVal || d.metal || '#dfe6ee') + '"' + (inkVal ? '' : ' disabled') +
        ' aria-label="Custom print ink"></div>' +
      '<label class="dcheck"><input type="checkbox" id="dinkmatch"' + (inkVal ? '' : ' checked') +
      '> Match the index colour</label>' +
      '<p class="dnote">Sets the brand and sub text, numerals, minute and 24-hour tracks, printed markers ' +
      'and register scales. Applied markers keep the index colour. Text still drops to a readable light ' +
      'or dark ink when the print ink is too close to the base.</p></div>';

    /* A second colour for the registers, offered only where the face has subdials: they are
     * cut, printed and finished apart from the field, which is how a panda chrono reads. */
    if (mv.subdials) {
      advHtml += '<div class="dgroup full"><label class="dlabel">Register colour ' +
        '<span class="dval" id="dsubval">' +
        (d.subColor ? String(d.subColor).toUpperCase() : 'Match base') + '</span></label>' +
        '<div class="dcolors">' + swatches.map(function (c) {
          return '<button class="dsubswatch' + (d.subColor && c.toLowerCase() === String(d.subColor).toLowerCase() ? ' on' : '') +
            '" data-subcolor="' + c + '" style="background:' + c + '" title="' + c + '"></button>';
        }).join('') +
        '<input type="color" class="dcolor" id="dsubcolor" value="' + subColorOf(d) + '"' +
          (d.subColor ? '' : ' disabled') + '></div>' +
        '<label class="dcheck"><input type="checkbox" id="dsubmatch"' +
          (d.subColor ? '' : ' checked') + '> Match the base colour</label>' +
        '<p class="dnote">Registers sit on their own plate, under their own hands: a contrasting one is ' +
        'what makes a panda or two-tone chrono. Ticked, they follow the base colour.</p></div>';
    }

    var matNotes = dialMaterialNotes(d);
    advHtml += '<div class="dgroup full"><label class="dlabel">Dial material and colour finish</label><div class="dmethods">' +
      '<label class="dmethod"><span>Material</span><select class="dinput" data-field="material" aria-label="Dial material">' +
        optionList(DIAL_MATERIALS, dialMaterialId(d)) + '</select></label>' +
      '<label class="dmethod"><span>Colour finish</span><select class="dinput" data-field="colourFinish" aria-label="Colour finish">' +
        optionList(DIAL_COLOUR_FINISHES, dialColourFinishId(d)) + '</select></label>' +
      '</div><p class="dnote">' + esc(dialMaterialLabel(d)) + ' · ' + esc(dialMaterialPriceLine(d)) + '</p>' +
      (matNotes.length ? '<p class="dnote presetwarn">' + esc(matNotes.join(' ')) + '</p>' : '') + '</div>';

    advHtml += '<div class="dgroup"><label class="dlabel">Sector dial</label>' +
      '<select class="dinput" data-field="sector">' + optionList(DIAL_SECTORS, dialSector(d)) + '</select></div>';
    if (dialSector(d) !== 'none') {
      advHtml += '<div class="dgroup full dchecks"><label class="dcheck">' +
        '<input type="checkbox" data-field="sectorNumerals"' + (dialSectorNumerals(d) ? ' checked' : '') +
        '> Sector numerals</label>' +
        '<p class="dnote">Two printed circles divide the dial. The crosshair adds a cross in the ' +
        'inner circle. Sector numerals print 12, 3, 6 and 9 in the band between the circles.</p></div>';
    }

    /* A square case takes a square dial. The shape is part of the design, like the markers:
     * a round design in a round case is the default, so a save from before this keeps its face. */
    advHtml += '<div class="dgroup"><label class="dlabel">Dial shape</label>' +
      '<select class="dinput" data-field="shape">' +
      optionList([{ v: 'round', label: 'Round' }, { v: 'square', label: 'Square (square cases)' }],
        d.shape || 'round') + '</select></div>';

    var visHours = dialVisibleHours(d);
    var visCount = visHours.filter(function (on) { return on; }).length;
    advHtml += '<div class="dgroup full"><label class="dlabel">Hours with a marker ' +
      '<span class="dval" id="dhoursval">' + (visCount === 12 ? 'All 12' : visCount + ' of 12') + '</span></label>' +
      '<div class="dhours">' + visHours.map(function (on, i) {
        return '<label class="dhour"><input type="checkbox" data-hour="' + i + '"' +
          (on ? ' checked' : '') + ' aria-label="Hour ' + dialHourLabel(i) + '"><span>' +
          dialHourLabel(i) + '</span></label>';
      }).join('') + '</div>' +
      '<p class="dnote">Unchecked hours keep the minute track but get no marker or numeral.</p></div>';

    var markerSize = dialMarkerSizePct(d);
    var markerSpread = dialMarkerSpread(d);
    html += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="dmarkersize">Marker size <span class="dval" id="dmarkersizeval">' +
      markerSize + '%</span></label>' +
      '<input class="dinput drange" id="dmarkersize" type="range" min="' + DIAL_MARKER_SIZE_MIN +
      '" max="' + DIAL_MARKER_SIZE_MAX + '" step="5" value="' + markerSize + '">' +
      '<label class="dlabel" for="dmarkerspread">Marker spread <span class="dval" id="dmarkerspreadval">' +
      markerSpread.toFixed(1) + ' mm</span></label>' +
      '<input class="dinput drange" id="dmarkerspread" type="range" min="0" max="4" step="0.1" value="' +
      markerSpread + '">' +
      '<p class="dnote">Size scales the batons, dots and triangle. Spread moves the markers and ' +
      'numerals in from the dial edge, in millimetres.</p></div>';

    var idxHeight = dialIndexHeight(d);
    advHtml += '<div class="dgroup"><label class="dlabel" for="dindexheight">Applied index height (mm)</label>' +
      '<input class="dinput" id="dindexheight" type="number" min="' + DIAL_INDEX_HEIGHT_MIN +
      '" max="' + DIAL_INDEX_HEIGHT_MAX + '" step="0.05" value="' + idxHeight.toFixed(2) + '"></div>';
    advHtml += '<p class="dnote full">Used only when the face draws applied markers. It is subtracted ' +
      'from the hand clearance check and written into the spec.</p>';

    var groups = dialMarkerGroups(d);
    var groupHours = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    function metalOptions(current, matchLabel) {
      return '<option value=""' + (!current ? ' selected' : '') + '>' + matchLabel + '</option>' +
        DIAL_METALS.map(function (m) {
          return '<option value="' + m.v + '"' +
            (current && current === String(m.v).toLowerCase() ? ' selected' : '') + '>' + esc(m.label) + '</option>';
        }).join('');
    }
    advHtml += '<div class="dgroup full"><label class="dlabel">Extra marker groups ' +
      '<span class="dval">' + groups.length + ' of ' + DIAL_MAX_GROUPS + '</span></label>';
    if (!groups.length) {
      advHtml += '<p class="dnote">None. Add a group to put a triangle, baton or dot at chosen hours ' +
        'over the base markers.</p>';
    }
    groups.forEach(function (g, gi) {
      advHtml += '<div class="dmg">' +
        '<div class="dmghead">' +
        '<select class="dinput" data-mg-field="type" data-mg="' + gi + '" aria-label="Marker group ' + (gi + 1) + ' type">' +
        optionList(DIAL_MARKER_GROUP_TYPES, g.type) + '</select>' +
        '<select class="dinput" data-mg-field="metal" data-mg="' + gi + '" aria-label="Marker group ' + (gi + 1) + ' colour">' +
        metalOptions(g.metal, 'Match index colour') + '</select>' +
        '<button class="ghost tiny" type="button" data-mg-remove="' + gi + '" title="Remove this marker group">Remove</button>' +
        '</div><div class="dhours">' + groupHours.map(function (i) {
          var on = g.hours.indexOf(i) !== -1;
          return '<label class="dhour"><input type="checkbox" data-mg-hour="' + gi + ':' + i + '"' +
            (on ? ' checked' : '') + ' aria-label="Group ' + (gi + 1) + ' hour ' + dialHourLabel(i) +
            '"><span>' + dialHourLabel(i) + '</span></label>';
        }).join('') + '</div></div>';
    });
    advHtml += '<button class="ghost tiny" id="dmgadd" type="button"' +
      (groups.length >= DIAL_MAX_GROUPS ? ' disabled' : '') + '>Add marker group</button>' +
      '<p class="dnote">Extra groups draw over the base markers and follow the marker size and ' +
      'spread sliders. Uncheck an hour above to remove the base marker there.</p></div>';

    var decos = dialDecorations(d);
    function decoRange(di, prop, label, min, max, step, value, text) {
      var id = 'ddeco' + di + prop;
      return '<label class="dlabel" for="' + id + '">' + label +
        ' <span class="dval" id="' + id + 'val">' + text + '</span></label>' +
        '<input class="dinput drange" id="' + id + '" type="range" min="' + min + '" max="' + max +
        '" step="' + step + '" value="' + value + '" data-deco-num="' + prop + '" data-deco="' + di + '">';
    }
    advHtml += '<div class="dgroup full"><label class="dlabel">Decoration rings, lines and scales ' +
      '<span class="dval">' + decos.length + ' of ' + DIAL_MAX_DECORATIONS + '</span></label>';
    if (!decos.length) {
      advHtml += '<p class="dnote">None. A ring, straight line or radial scale prints in the print ink ' +
        'unless a colour is picked.</p>';
    }
    decos.forEach(function (dc, di) {
      advHtml += '<div class="dmg"><div class="dmghead">' +
        '<select class="dinput" data-deco-field="kind" data-deco="' + di + '" aria-label="Decoration ' + (di + 1) + ' type">' +
        optionList(DIAL_DECORATION_TYPES, dc.kind) + '</select>' +
        '<select class="dinput" data-deco-field="metal" data-deco="' + di + '" aria-label="Decoration ' + (di + 1) + ' colour">' +
        metalOptions(dc.metal, 'Match print ink') + '</select>' +
        '<button class="ghost tiny" type="button" data-deco-remove="' + di + '" title="Remove this decoration">Remove</button>' +
        '</div>';
      if (dc.kind === 'ring') {
        advHtml += decoRange(di, 'dia', 'Diameter', 4, 26, 0.5, dc.dia, dc.dia.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm');
      } else if (dc.kind === 'line') {
        advHtml += decoRange(di, 'len', 'Length', 1, 16, 0.5, dc.len, dc.len.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm') +
          decoRange(di, 'dist', 'Distance from centre', 1, 12, 0.5, dc.dist, dc.dist.toFixed(1) + ' mm') +
          decoRange(di, 'angle', 'Angle', 0, 355, 5, dc.angle, Math.round(dc.angle) + '°');
      } else {
        advHtml += decoRange(di, 'dia', 'Scale diameter', 8, 26, 0.5, dc.dia, dc.dia.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm');
      }
      advHtml += '</div>';
    });
    advHtml += '<button class="ghost tiny" id="ddecadd" type="button"' +
      (decos.length >= DIAL_MAX_DECORATIONS ? ' disabled' : '') + '>Add decoration</button>' +
      '<p class="dnote">Rings sit at the dial centre. Lines sit at a distance from the centre ' +
      'and turn from 12 o\'clock: 0° is 12, 90° is 3, 180° is 6 and 270° is 9. Scales print a ' +
      'tick circle with numbers inside it; the telemeter scale uses kilometres.</p></div>';

    var textRows = dialTextLines(d);
    var textAliases = { '12': false, '6': false };
    var lineInkOptions = [{ v: '', label: 'Follow print ink' }].concat(DIAL_PRINT_INKS);
    html += '<div class="dgroup full"><label class="dlabel">Text lines</label>' +
      '<div class="dtextlines">' + textRows.map(function (line, li) {
        var alias = '';
        if (!textAliases[line.pos]) {
          alias = line.pos === '12' ? ' data-field="brand"' : ' data-field="sub"';
          textAliases[line.pos] = true;
        }
        return '<div class="dtextline" data-line-row="' + li + '">' +
          '<label class="dmethod"><span>Position</span><select class="dinput" data-line="' + li +
            '" data-line-field="pos" aria-label="Text line ' + (li + 1) + ' position">' +
            optionList(DIAL_TEXT_POSITIONS, line.pos) + '</select></label>' +
          '<label class="dmethod"><span>Text</span><input class="dinput" data-line="' + li +
            '" data-line-field="text"' + alias + ' maxlength="30" value="' + esc(line.text) + '"></label>' +
          '<label class="dmethod"><span>Font</span><select class="dinput" data-line="' + li +
            '" data-line-field="font" aria-label="Text line ' + (li + 1) + ' font">' +
            fontOptions(line.font) + '</select></label>' +
          '<label class="dmethod"><span>Size</span><input class="dinput" type="number" data-line="' + li +
            '" data-line-field="size" min="' + DIAL_SIZE_MIN + '" max="' + DIAL_SIZE_MAX +
            '" step="5" value="' + line.size + '" aria-label="Text line ' + (li + 1) + ' size percent"></label>' +
          '<label class="dmethod"><span>Colour</span><select class="dinput" data-line="' + li +
            '" data-line-field="ink" aria-label="Text line ' + (li + 1) + ' colour">' +
            optionList(lineInkOptions, line.ink || '') + '</select></label>' +
          '<label class="dmethod"><span>Gap below</span><input class="dinput" type="number" data-line="' + li +
            '" data-line-field="spacing" min="0" max="4" step="0.1" value="' + line.spacing.toFixed(1) +
            '" aria-label="Text line ' + (li + 1) + ' spacing mm"></label>' +
          '<div class="dlinefoot"><label class="dcheck"><input type="checkbox" data-line="' + li +
            '" data-line-field="bold"' + (line.bold ? ' checked' : '') + '> Bold</label>' +
          '<label class="dcheck"><input type="checkbox" data-line="' + li +
            '" data-line-field="italic"' + (line.italic ? ' checked' : '') + '> Italic</label>' +
          '<button class="ghost tiny" type="button" data-line-remove="' + li + '">Remove</button></div></div>';
      }).join('') + '</div>' +
      '<div class="dtextlineadd">' +
      '<button class="ghost tiny" id="dlineadd12" type="button"' +
        (textRows.length >= DIAL_TEXT_LINES_MAX ? ' disabled' : '') + '>Add line at 12</button>' +
      '<button class="ghost tiny" id="dlineadd6" type="button"' +
        (textRows.length >= DIAL_TEXT_LINES_MAX ? ' disabled' : '') + '>Add line at 6</button></div>' +
      '<p class="dnote">Each line has its own font, size, colour, gap below and bold or italic. ' +
      'Lines stack down from the 12 and 6 anchors. Empty lines are not printed.</p></div>';

    html += '<div class="dgroup full dchecks"><label class="dcheck">' +
      '<input type="checkbox" data-field="curvedText"' + (d.curvedText ? ' checked' : '') + '> ' +
      'Curve text along the dial</label>' +
      '<p class="dnote">Letters follow the top and bottom arcs instead of straight lines at 12 and 6.</p></div>';

    advHtml += '<div class="dgroup full"><label class="dlabel">Extra complication window</label>' +
      '<select class="dinput" data-field="extraWindow">' +
      optionList(DIAL_EXTRA_WINDOWS, dialExtraWindow(d)) + '</select>' +
      '<p class="dnote">Sits at 6 o\'clock and takes the hour marker there. The layout check warns ' +
      'when the date window or a register also sits at 6.</p></div>';

    /* The movement's date disc sits at 3; a window at 6 is a dial cut that way with a date-wheel
     * overlay, which is a part the maker supplies. Offered only for the plain date movements,
     * and never where a register sits at 6: the aperture would be printed on the subdial. */
    if (mv.date === 'date3' && d.dateHidden !== true) {
      var windowAt6 = !dialHasRegisterAt(mv.subdials, 180);
      var dateChoices = [{ v: '3', label: "3 o'clock" }];
      if (windowAt6) dateChoices.push({ v: '6', label: "6 o'clock · overlay" });
      html += '<div class="dgroup"><label class="dlabel">Date window at</label>' +
        '<select class="dinput" data-field="datePos">' +
        optionList(dateChoices, windowAt6 ? (d.datePos || '3') : '3') +
        '</select>' +
        (windowAt6 ? '' : '<p class="dnote">A register sits at 6, so the window stays at 3.</p>') +
        '</div>';
    }

    var ma = dialImageValid(d.markerArt) ? d.markerArt : null;
    advHtml += '<div class="dgroup full dmarkerart"><label class="dlabel">Marker artwork (hour indices)</label>' +
      '<div class="dlogorow"><label class="dfile">' + (ma ? 'Replace marker artwork' : 'Upload marker artwork') +
      '<input type="file" id="dmarkerartinput" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (ma ? '<span class="dlogoname" title="' + esc(ma.name) + '">' + esc(ma.name) + '</span>' +
        '<button class="ghost tiny" id="dmarkerartremove" type="button">Remove</button>'
        : '<span class="dlogohint">SVG, PNG or JPG · max 800 KB</span>') +
      '</div>';
    if (ma) {
      advHtml += '<div class="dlogoedit"><div class="dlogopreview"><img src="' + esc(ma.data) + '" alt="Marker artwork"></div>' +
        '<div class="dlogofields">' +
        '<label class="dcheck"><input type="checkbox" id="dmarkerartturn"' +
        (dialMarkerArtTurn(d) ? ' checked' : '') + '> Turn with the hour</label>' +
        '<p class="dnote">Drawn at every visible hour marker in place of the baton or dot. ' +
        'Marker size and spread set its size and position. Uncheck to keep it upright.</p></div></div>';
    }
    advHtml += '</div>';

    var lg = d.logo;
    html += '<div class="dgroup full dlogo"><label class="dlabel">Logo</label>' +
      '<div class="dlogorow"><label class="dfile">' + (lg ? 'Replace logo' : 'Upload logo') +
      '<input type="file" id="dlogoinput" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (lg ? '<span class="dlogoname" title="' + esc(lg.name) + '">' + esc(lg.name) + '</span>' +
        '<button class="ghost tiny" id="dlogoremove" type="button">Remove</button>'
        : '<span class="dlogohint">SVG, PNG or JPG · max 800 KB</span>') +
      '</div>';
    if (lg) {
      /* The 6-9-12 face has no room above or below its registers once the printed text is set
       * there, so its logo is only offered the centre and a custom position. */
      var logoTight = mv.subdials === '6912';
      /* A centred logo is held to the clear disc its layout's registers leave, so the width
       * control stops where the drawing does. */
      var capPart = customDialPart(d, mv, null, (partOf(state, 'case') || {}).dialOpening);
      var logoAtCentre = dialLogoPlacement(lg.pos, mv.subdials) === 'center';
      var logoCap = Math.min(14, Math.round(dialLogoWidth(
        { size: 99, pos: lg.pos, w: lg.w, h: lg.h }, capPart) * 10) / 10);
      var logoW = Math.min(Number(lg.size || 6), logoCap);
      var posOptions = logoTight
        ? [{ v: 'center', label: 'Dial centre' }, { v: 'custom', label: 'Custom position' }]
        : [{ v: 'top', label: 'Above the 12 text' }, { v: 'bottom', label: 'Below the 6 text' },
          { v: 'center', label: 'Dial centre' }, { v: 'custom', label: 'Custom position' }];
      html += '<div class="dlogoedit">' +
        '<div class="dlogopreview"><img src="' + esc(lg.data) + '" alt="Logo"></div>' +
        '<div class="dlogofields">' +
        '<label class="dlabel">Placement</label><select class="dinput" id="dlgopos">' +
        optionList(posOptions, dialLogoPlacement(lg.pos, mv.subdials)) + '</select>' +
        (logoTight ? '<p class="dnote">A 6-9-12 face keeps its top and bottom for the printed text, ' +
          'so the logo sits at the centre, held to ' + logoCap.toFixed(1) + ' mm so it stays clear of ' +
          'the registers.</p>'
          : logoAtCentre && logoCap < 14 ? '<p class="dnote">At the centre the registers leave ' +
            logoCap.toFixed(1) + ' mm, so the width stops there.</p>' : '') +
        '<label class="dlabel">Width <span class="dval" id="dlgosizeval">' + logoW.toFixed(1) + ' mm</span></label>' +
        '<input class="dinput drange" id="dlgosize" type="range" min="3" max="' + logoCap.toFixed(1) +
        '" step="0.5" value="' + logoW.toFixed(1) + '">' +
        (lg.pos === 'custom' ?
          '<label class="dlabel">Offset X / Y (mm)</label><div class="dpair">' +
          '<input class="dinput drange" id="dlgox" type="range" min="-13" max="13" step="0.5" value="' + Number(lg.x || 0) + '">' +
          '<input class="dinput drange" id="dlgoy" type="range" min="-13" max="13" step="0.5" value="' + Number(lg.y || 0) + '"></div>'
          : '') +
        '</div></div>';
    }
    html += '</div>';

    var lg2 = dialImageValid(d.logo2) ? d.logo2 : null;
    html += '<div class="dgroup full dlogo dlogo2"><label class="dlabel">Lower logo (6 o\'clock)</label>' +
      '<div class="dlogorow"><label class="dfile">' + (lg2 ? 'Replace lower logo' : 'Upload lower logo') +
      '<input type="file" id="dlogo2input" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (lg2 ? '<span class="dlogoname" title="' + esc(lg2.name) + '">' + esc(lg2.name) + '</span>' +
        '<button class="ghost tiny" id="dlogo2remove" type="button">Remove</button>'
        : '<span class="dlogohint">SVG, PNG or JPG · max 800 KB</span>') +
      '</div>';
    if (lg2) {
      var l2part = customDialPart(d, mv, null, (partOf(state, 'case') || {}).dialOpening);
      var l2cap = Math.min(14, Math.round((l2part.dia || 28.5) * 0.35 * 10) / 10);
      var l2w = Math.max(2, Math.min(Number(lg2.size || 4), l2cap));
      html += '<div class="dlogoedit"><div class="dlogopreview"><img src="' + esc(lg2.data) + '" alt="Lower logo"></div>' +
        '<div class="dlogofields">' +
        '<label class="dlabel" for="dlogo2size">Width <span class="dval" id="dlogo2sizeval">' +
        l2w.toFixed(1) + ' mm</span></label>' +
        '<input class="dinput" id="dlogo2size" type="range" min="2" max="' + l2cap.toFixed(1) +
        '" step="0.5" value="' + l2w.toFixed(1) + '">' +
        '<p class="dnote">Sits at 6 o\'clock, below the sub text. It uses the same colour ' +
        'rule as the upper logo.</p></div></div>';
    }
    html += '</div>';

    /* A photograph or artwork printed over the whole dial. It goes under the track and
     * markers, so the dial still reads as a watch, and it replaces the colour field. */
    var fc = d.face;
    advHtml += '<div class="dgroup full dlogo dface"><label class="dlabel">Dial face image ' +
      '<span class="dval">UV printed on the dial</span></label>' +
      '<div class="dlogorow"><label class="dfile">' + (fc ? 'Replace image' : 'Upload image') +
      '<input type="file" id="dfaceinput" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (fc ? '<span class="dlogoname" title="' + esc(fc.name) + '">' + esc(fc.name) + '</span>' +
        '<button class="ghost tiny" id="dfaceremove" type="button">Remove</button>'
        : '<span class="dlogohint">PNG, JPG or SVG · max 1.2 MB</span>') +
      '</div>';
    if (fc) {
      var fslack = faceSlack(fc.zoom);
      var fx = faceClamp(fc.x, fslack);
      var fy = faceClamp(fc.y, fslack);
      advHtml += '<div class="dlogoedit"><div class="dlogopreview"><img src="' + esc(fc.data) + '" alt="Dial face"></div>' +
        '<div class="dlogofields">' +
        '<label class="dlabel">Zoom <span class="dval" id="dfacezoomval">' + Math.round(faceZoom(fc.zoom) * 100) + '%</span></label>' +
        '<input class="dinput drange" id="dfacezoom" type="range" min="25" max="300" step="5" value="' +
          Math.round(faceZoom(fc.zoom) * 100) + '">' +
        '<label class="dlabel">Shift X <span class="dval" id="dfacexval">' + facePct(fx) + '</span></label>' +
        '<input class="dinput drange" id="dfacex" type="range" min="' + (-fslack) + '" max="' + fslack +
          '" step="1" value="' + fx + '"' + (fslack ? '' : ' disabled') + '>' +
        '<label class="dlabel">Shift Y <span class="dval" id="dfaceyval">' + facePct(fy) + '</span></label>' +
        '<input class="dinput drange" id="dfacey" type="range" min="' + (-fslack) + '" max="' + fslack +
          '" step="1" value="' + fy + '"' + (fslack ? '' : ' disabled') + '>' +
        '<button class="ghost tiny" id="dfacereset" type="button">Reset framing</button>' +
        '<p class="dnote">Scaled to the dial and cropped to the circle, then printed under the ' +
        'indices, track and text. Zoom above 100% for headroom, then shift to choose the crop: the ' +
        'print always covers the circle. Zoom below 100% to print it smaller, centred, with the base ' +
        'colour around it; the pattern is switched off while an image is set.</p></div></div>';
    }
    advHtml += '</div>';

    advHtml += '<div class="dgroup full dchecks">' +
      '<label class="dcheck"><input type="checkbox" data-field="track"' + (d.track ? ' checked' : '') + '> Minute track</label>';
    if (mv.gmt) {
      advHtml += '<label class="dcheck"><input type="checkbox" data-field="gmtTrack"' + (d.gmtTrack ? ' checked' : '') + '> 24-hour track</label>';
    }
    if (mv.date !== 'none') {
      advHtml += '<label class="dcheck"><input type="checkbox" data-field="dateHidden"' +
        (d.dateHidden ? ' checked' : '') + '> Hide date window</label>';
    }
    advHtml += '</div>';

    var tStyle = dialTrackStyle(d);
    var tTicks = dialTrackTicks(d);
    var tSize = dialTrackSizePct(d);
    advHtml += '<div class="dgroup full"><label class="dlabel">Minute track style</label>' +
      '<select class="dinput" data-field="trackStyle">' + optionList(DIAL_TRACK_STYLES, tStyle) + '</select></div>';
    var trackInset = dialTrackInset(d);
    advHtml += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="dtracksize">Track size <span class="dval" id="dtracksizeval">' +
      tSize + '%</span></label>' +
      '<input class="dinput drange" id="dtracksize" type="range" min="50" max="200" step="5" value="' + tSize + '">' +
      (tStyle === 'subminute' ? '<label class="dlabel" for="dtrackticks">Ticks per minute ' +
        '<span class="dval" id="dtrackticksval">' + tTicks + '</span></label>' +
        '<input class="dinput drange" id="dtrackticks" type="range" min="1" max="4" step="1" value="' +
        tTicks + '">' : '') +
      '<label class="dlabel" for="dtrackinset">Track inset ' +
      '<span class="dval" id="dtrackinsetval">' + trackInset.toFixed(2) + ' mm</span></label>' +
      '<input class="dinput drange" id="dtrackinset" type="range" min="0.5" max="5" step="0.05" value="' +
      trackInset + '"><p class="dnote">Line ticks, dots or sub-minute ticks all sit at the rim. ' +
      'Track inset moves them in from the dial edge, and a square wave rail keeps its own place.</p></div>';

    var skipHours = dialSkipTickHours(d);
    var skipCount = skipHours.length;
    advHtml += '<div class="dgroup full"><label class="dlabel">Hours with no minute-track tick ' +
      '<span class="dval" id="dtickhoursval">' +
      (skipCount === 0 ? 'None' : skipCount === 12 ? 'All 12' : skipCount + ' of 12') + '</span></label>' +
      '<div class="dhours">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) {
        var off = skipHours.indexOf(i) !== -1;
        return '<label class="dhour"><input type="checkbox" data-tick-hour="' + i + '"' +
          (off ? ' checked' : '') + ' aria-label="No minute-track tick at hour ' + dialHourLabel(i) +
          '"><span>' + dialHourLabel(i) + '</span></label>';
      }).join('') + '</div>' +
      '<p class="dnote">A tick is left off only at checked hours. Markers and numerals stay.</p></div>';

    html += '<details class="dadv" id="dadv"><summary id="dadvsum">Advanced options</summary>' +
      '<div class="dadvbody">' + advHtml + '</div></details>';

    controls.innerHTML = html;
    if (keep.advOpen) {
      var nextAdv = document.getElementById('dadv');
      if (nextAdv) nextAdv.open = true;
    }
    controls.scrollTop = keep.scroll;
    if (keep.selector) {
      var nextFocus = null;
      try { nextFocus = controls.querySelector(keep.selector); } catch (e) { nextFocus = null; }
      if (nextFocus) nextFocus.focus({ preventScroll: true });
    }
  }

  /* The registers' colour: their own when the design names one, else the field's own shade. */
  function subColorOf(d) {
    if (!d) return '#132a45';
    return d.subColor ? String(d.subColor) : dialShade(d.color, -0.07);
  }

  /* The print ink: null follows the index colour (accent); a chosen hex prints text, numerals,
   * tracks, printed markers and register scales. */
  function syncInkUI() {
    if (!el.dcontrols || !draft) return;
    var ink = dialInkHex(draft.ink);
    var val = document.getElementById('dinkval');
    if (val) val.textContent = ink ? ink.toUpperCase() : 'Match the index colour';
    var inp = document.getElementById('dinkcolor');
    if (inp) { inp.value = ink || draft.metal || '#dfe6ee'; inp.disabled = !ink; }
    var match = document.getElementById('dinkmatch');
    if (match) match.checked = !ink;
    Array.prototype.forEach.call(el.dcontrols.querySelectorAll('.dinkswatch'), function (b) {
      b.classList.toggle('on', ink === b.getAttribute('data-ink'));
    });
  }

  function syncSubColorUI() {
    if (!el.dcontrols || !draft) return;
    var on = !draft.subColor;
    var val = document.getElementById('dsubval');
    if (val) val.textContent = on ? 'Match base' : String(draft.subColor).toUpperCase();
    var inp = document.getElementById('dsubcolor');
    if (inp) { inp.value = subColorOf(draft); inp.disabled = on; }
    var match = document.getElementById('dsubmatch');
    if (match) match.checked = on;
    Array.prototype.forEach.call(el.dcontrols.querySelectorAll('.dsubswatch'), function (b) {
      b.classList.toggle('on', !on &&
        b.getAttribute('data-subcolor').toLowerCase() === String(draft.subColor).toLowerCase());
    });
  }

  function syncColorUI() {
    if (!el.dcontrols || !draft) return;
    var val = document.getElementById('dcolorval');
    if (val) val.textContent = String(draft.color).toUpperCase();
    var inp = document.getElementById('dcolorinput');
    if (inp) inp.value = draft.color;
    Array.prototype.forEach.call(el.dcontrols.querySelectorAll('.dswatch'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-color').toLowerCase() === String(draft.color).toLowerCase());
    });
    var refVal = document.getElementById('drefval');
    if (refVal) {
      refVal.textContent = isChosenSwatch(draft.color, draft.colorRef)
        ? swatchLabel(colourRefFor(draft.color, draft.colorRef)) : 'nearest match';
    }
    var chosen = isChosenSwatch(draft.color, draft.colorRef);
    Array.prototype.forEach.call(el.dcontrols.querySelectorAll('.dswatchref'), function (b) {
      var on = chosen && b.getAttribute('data-ref').toLowerCase() === String(draft.color).toLowerCase();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function syncWatchToggle() {
    var btn = document.getElementById('dwatchview');
    if (!btn) return;
    btn.setAttribute('aria-pressed', onWatchView ? 'true' : 'false');
    btn.title = onWatchView ? 'Show the flat dial alone' : 'Show sample hands and a case ring over the dial';
    var gb = document.getElementById('dguides');
    if (gb) gb.disabled = onWatchView || lumeView;
  }

  function syncLumeToggle() {
    var btn = document.getElementById('dlumeview');
    if (!btn) return;
    btn.setAttribute('aria-pressed', lumeView ? 'true' : 'false');
    btn.title = lumeView ? 'Show the daylight preview' : 'Show the dial in a dark room with the lume glowing';
  }

  function syncGuidesToggle() {
    var btn = document.getElementById('dguides');
    if (!btn) return;
    btn.setAttribute('aria-pressed', showGuides ? 'true' : 'false');
    btn.textContent = showGuides ? 'Hide guides' : 'Show guides';
  }

  function toggleGuides() {
    showGuides = !showGuides;
    syncGuidesToggle();
    updatePreview();
  }

  function toggleWatchView() {
    onWatchView = !onWatchView;
    if (onWatchView) lumeView = false;
    syncWatchToggle();
    syncLumeToggle();
    updatePreview();
  }

  function toggleLumeView() {
    lumeView = !lumeView;
    if (lumeView) onWatchView = false;
    syncWatchToggle();
    syncLumeToggle();
    updatePreview();
  }

  function renderReadability(part) {
    var box = document.getElementById('dreadability');
    if (!box) return;
    var notes = dialReadabilityNotes(part);
    var key = notes.join('\n');
    if (box.getAttribute('data-notes') === key) return;
    box.setAttribute('data-notes', key);
    box.innerHTML = dialReadabilityHtml(notes);
    box.hidden = !notes.length;
  }

  function renderLayout(part) {
    var box = document.getElementById('dlayout');
    if (!box) return;
    var notes = dialLayoutNotes(part);
    var key = notes.join('\n');
    if (box.getAttribute('data-notes') === key) return;
    box.setAttribute('data-notes', key);
    box.innerHTML = dialLayoutHtml(notes);
    box.hidden = !notes.length;
  }

  function updatePreview() {
    var mv = benchDialMovement();
    var cs = partOf(state, 'case');
    var cw = partOf(state, 'crown');
    var style = styleBuild(state);
    var part = customDialPart(draft, mv, null, cs && cs.dialOpening);
    renderReadability(part);
    renderLayout(part);
    var span = (onWatchView || lumeView) ? dialWatchSpan(part, cs) : part.dia + 12;
    var viewBox = (-span / 2) + ' ' + (-span / 2) + ' ' + span + ' ' + span;
    el.dpreview.innerHTML = lumeView
      ? '<svg class="designsvg" viewBox="' + viewBox + '" role="img" aria-label="Dial preview in a dark room with glowing lume">' +
        dialLumeSvg(part, mv, { case: cs, crown: cw }) + '</svg>'
      : onWatchView
      ? '<svg class="designsvg" viewBox="' + viewBox + '" role="img" aria-label="Dial preview on a watch with sample hands">' +
        dialOnWatchSvg(part, mv, { case: cs, crown: cw }) + '</svg>'
      : '<svg class="designsvg" viewBox="' + viewBox + '">' +
        dialDefsSvg() +
        dialOutlineSvg({ dia: part.dia + 6.4, shape: part.shape },
          'fill="#0d1115" stroke="#242b33" stroke-width="0.2"') +
        dialFaceSvg(part) +
        dialOutlineSvg(part,
          'fill="none" stroke="#8c97a2" stroke-width="0.09" stroke-dasharray="0.6 0.5" stroke-opacity=".8"') +
        (showGuides ? dialGuideSvg(part, mv) : '') + '</svg>';
    var passes = !cs || (part.dia <= cs.dialOpening + 0.3 &&
      ((cs.shape === 'square') === (part.shape === 'square')));
    el.dcontext.textContent = (style ? style.name + ' template' : 'No template chosen') + ' · ' + mv.name +
      (cs ? ' · ' + cs.name + ', Ø' + cs.dialOpening + ' mm opening' : '') +
      (cs ? (passes ? ' — the dial passes' : ' — this dial will not pass') : '');
    el.dmeta.textContent = dialFitNote(mv, draft, cs && cs.dialOpening) +
      (part.subdials ? ' · ' + dialLayoutLabel(part.subdials) + ' registers' : ' · no registers') +
      (onWatchView ? ' · sample hands at 10:10:30' : '') +
      (lumeView ? ' · lume preview: ' + dialLumeViewLabel(part) : '');
    var cutNoteEl = document.getElementById('dcutnote');
    if (cutNoteEl) cutNoteEl.textContent = dialCutNote(draft, mv, cs && cs.dialOpening, cs);
    var cutAutoBtn = document.getElementById('dcutauto');
    if (cutAutoBtn) cutAutoBtn.disabled = !draft || (draft.customDia == null && draft.customShape == null);
  }

  /* The dial is cut to the movement, sized to the case opening and seeded from the style
   * build, so all three have to be on the bench before the designer opens. */
  function designGate() {
    var missing = [];
    var mv = partOf(state, 'movement');
    if (!styleBuild(state)) missing.push('a template');
    if (!mv) missing.push('a movement');
    if (!partOf(state, 'case')) missing.push('a case');
    if (mv && (typeof DIAL_FIT === 'undefined' || !DIAL_FIT[mv.family])) {
      return { ok: false, missing: missing, reason: 'No dial cut is listed for the ' + mv.name +
        ' yet — the designer cuts to a movement it knows.' };
    }
    return { ok: missing.length === 0, missing: missing };
  }

  function designerSnapshot() {
    return { draft: draft ? JSON.parse(JSON.stringify(draft)) : null, seed: draftSeed };
  }

  function syncDesignerHistory() {
    var undo = document.getElementById('dundo');
    var redo = document.getElementById('dredo');
    if (undo) undo.disabled = !draftHistory.canUndo();
    if (redo) redo.disabled = !draftHistory.canRedo();
  }

  function rememberDraft(key) {
    if (!draft) return;
    draftHistory.before(designerSnapshot(), key);
    syncDesignerHistory();
  }

  function restoreDraft(snap) {
    var active = document.activeElement;
    var inside = !!(active && el.dcontrols && el.dcontrols.contains(active));
    var aid = inside ? active.id : '';
    var afield = inside && active.getAttribute ? active.getAttribute('data-field') : '';
    draft = snap.draft;
    draftSeed = snap.seed;
    renderDesignerControls();
    updatePreview();
    syncDesignerHistory();
    if (inside) {
      var next = aid ? document.getElementById(aid) : null;
      if (!next && afield) next = el.dcontrols.querySelector('[data-field="' + afield + '"]');
      if (next && typeof next.focus === 'function') next.focus();
    }
  }

  function undoDesigner() {
    if (!draft) return false;
    var snap = draftHistory.undo(designerSnapshot());
    if (!snap) { syncDesignerHistory(); return false; }
    restoreDraft(snap);
    toast('Undone.');
    return true;
  }

  function redoDesigner() {
    if (!draft) return false;
    var snap = draftHistory.redo(designerSnapshot());
    if (!snap) { syncDesignerHistory(); return false; }
    restoreDraft(snap);
    toast('Redone.');
    return true;
  }

  function resetDesigner() {
    if (!draft || !draftStart) return;
    if (JSON.stringify(draft) === JSON.stringify(draftStart) && draftSeed === draftSeedStart) {
      toast('Already at the starting design.');
      return;
    }
    draftHistory.before(designerSnapshot(), 'reset');
    draft = JSON.parse(JSON.stringify(draftStart));
    draftSeed = draftSeedStart;
    renderDesignerControls();
    updatePreview();
    syncDesignerHistory();
    toast('Reset to the starting design.');
  }

  function openDesigner() {
    var gate = designGate();
    if (!gate.ok) {
      toast(gate.reason || 'Choose ' + gate.missing.join(' and ') + ' before designing a dial — the dial is cut to fit them.');
      return;
    }
    var mv = benchDialMovement();
    /* edit the saved design that is fitted, else start from the fitted catalogue dial */
    var fitted = libraryEntry(state.dial);
    var seedDial = fitted ? null : partOf(state, 'dial');
    draftSeed = fitted ? SAVED_SEED : seedDial ? seedDial.id : null;
    draft = fitted ? JSON.parse(JSON.stringify(fitted.design)) : seedDesign(seedDial);
    draftStart = JSON.parse(JSON.stringify(draft));
    draftSeedStart = draftSeed;
    draftHistory.clear();
    syncDesignerHistory();
    onWatchView = false;
    lumeView = false;
    syncWatchToggle();
    syncLumeToggle();
    syncGuidesToggle();
    restoreFocus = document.activeElement;
    el.designer.hidden = false;
    document.body.classList.add('designing');
    setPageInert(true);
    renderDesignerControls();
    updatePreview();
    el.dcard.focus();

    /* The font list comes from the main process; the dialog opens at once and the
     * picker fills in when it arrives. */
    ensureFonts().then(function () {
      if (draft && el.designer && !el.designer.hidden) {
        renderDesignerControls();
        updatePreview();
      }
    });
  }

  function closeDesigner() {
    draftHistory.clear();
    syncDesignerHistory();
    el.designer.hidden = true;
    document.body.classList.remove('designing');
    setPageInert(false);
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  }

  /* The dialog is modal: everything behind it is inert, so no tray card can be clicked
   * or tabbed to while a draft is open, and only the dialog's own controls are in the
   * tab order. `restoreFocus` hands the keyboard back to the card that opened it. */
  function setPageInert(on) {
    var page = document.querySelectorAll('.topbar, .layout, .bom');
    for (var i = 0; i < page.length; i++) page[i].inert = on;
  }

  /* Applying saves the design into the library and fits it. `fork` always adds a new
   * entry, so a variant can be kept beside the dial it was started from. */
  function applyDesign(fork) {
    var mv = benchDialMovement();
    var cs = partOf(state, 'case');
    if (!draft || !mv || !cs) return;
    /* The diameter is cut to the movement, so the case opening is what can still refuse the
     * design — and a square case only takes a square cut. */
    var part = customDialPart(draft, mv, null, cs.dialOpening);
    if ((cs.shape === 'square') !== (part.shape === 'square')) {
      toast(cs.shape === 'square'
        ? 'This case is square — set Dial shape to Square before fitting this design.'
        : 'This case has a round opening — a square dial will not drop into it.');
      return;
    }
    if (part.dia > cs.dialOpening + 0.3) {
      toast('This dial Ø' + part.dia + ' mm will not pass the ' + cs.dialOpening + ' mm case opening.');
      return;
    }
    /* The dialog is modal, so the dial on the bench cannot change while a draft is open:
     * the entry the draft came from is still whatever is fitted. */
    var entry = fork ? null : libraryEntry(state.dial);
    if (!entry && state.library.length >= LIB_MAX) {
      toast('The dial library holds ' + LIB_MAX + ' designs — delete one before saving another.');
      return;
    }
    rememberBench(fork ? 'saving the dial as a new design' : 'saving and fitting the dial');
    if (!entry) {
      entry = { id: newLibraryId(), design: null };
      state.library.push(entry);
    }
    entry.design = JSON.parse(JSON.stringify(draft));
    state.dial = entry.id;
    syncLibraryDials();
    renderAll();
    closeDesigner();
    refocus('#cards .card[data-id="' + entry.id + '"]');
    saveNow().then(function (saved) {
      toast(saved
        ? (fork ? 'Saved as a new dial and fitted — ' : 'Dial saved and fitted — ') + 'spec and SVG are ready to send.'
        : 'Dial applied, but the design could not be saved — download the files before closing.');
    });
  }

  function downloadText(filename, text, mime) {
    var isSvg = /svg/i.test(mime || '') || /\.svg$/i.test(filename || '');

    // Desktop build: the main process owns the save dialog and the write.
    if (window.desktop && typeof window.desktop.saveFile === 'function') {
      window.desktop.saveFile({ name: filename, kind: isSvg ? 'svg' : 'txt', content: String(text) })
        .then(function (res) {
          if (res && res.saved) toast('Saved ' + filename + '.');
          else if (res && res.error) toast('Could not save ' + filename + ' — try again.');
        })
        .catch(function () { toast('Could not save ' + filename + ' — try again.'); });
      return;
    }

    // Browser fallback, so the same files still run as a plain web page.
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 600);
  }

  function currentSpec() {
    var mv = benchDialMovement();
    return dialSpecText(customDialPart(draft, mv, null, (partOf(state, 'case') || {}).dialOpening), mv, state);
  }

  function dataUrlText(url) {
    var i = url.indexOf(',');
    if (i < 0) return '';
    var meta = url.slice(0, i), body = url.slice(i + 1);
    try {
      if (/;base64/i.test(meta)) {
        var bin = atob(body);
        var bytes = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        return new TextDecoder('utf-8').decode(bytes);
      }
      return decodeURIComponent(body);
    } catch (e) { return ''; }
  }

  function svgRatio(url) {
    var w = 1, h = 1;
    try {
      var doc = new DOMParser().parseFromString(dataUrlText(url), 'image/svg+xml');
      var root = doc.documentElement;
      if (root && root.nodeName.toLowerCase() === 'svg') {
        var wa = parseFloat(String(root.getAttribute('width') || '').replace(/[^0-9.]/g, ''));
        var ha = parseFloat(String(root.getAttribute('height') || '').replace(/[^0-9.]/g, ''));
        if (wa > 0 && ha > 0) { w = wa; h = ha; }
        else {
          var vb = String(root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
          if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3]; }
        }
      }
    } catch (e) {}
    return { w: w, h: h };
  }

  /* The print's framing: zoom 25–300%, shift a percentage of the dial's radius. Above 100%
   * the shift has the room the zoom gives it, which keeps the image over the whole dial;
   * below 100% the print shrinks inside the dial and stays centred, so the shift has no room. */
  function faceZoom(v) {
    return Math.max(0.25, Math.min(Number(v) || 1, 3));
  }
  function faceSlack(v) {
    return Math.max(0, Math.round((faceZoom(v) - 1) * 100));
  }
  function faceClamp(v, slack) {
    return Math.max(-slack, Math.min(Math.round(Number(v) || 0), slack));
  }
  function facePct(v) {
    var n = Math.round(Number(v) || 0);
    return (n > 0 ? '+' : '') + n + '%';
  }

  /* Zoom and shift read back together: a bigger zoom widens the shift sliders' ends, a
   * smaller one pulls the stored shift back inside them. */
  function syncFaceFrame() {
    if (!draft || !draft.face) return;
    var zoom = faceZoom(draft.face.zoom);
    var slack = faceSlack(zoom);
    draft.face.zoom = zoom;
    draft.face.x = faceClamp(draft.face.x, slack);
    draft.face.y = faceClamp(draft.face.y, slack);
    var zv = document.getElementById('dfacezoomval');
    if (zv) zv.textContent = Math.round(zoom * 100) + '%';
    var xv = document.getElementById('dfacexval');
    if (xv) xv.textContent = facePct(draft.face.x);
    var yv = document.getElementById('dfaceyval');
    if (yv) yv.textContent = facePct(draft.face.y);
    [['dfacex', draft.face.x], ['dfacey', draft.face.y]].forEach(function (pair) {
      var s = document.getElementById(pair[0]);
      if (!s) return;
      s.min = String(-slack);
      s.max = String(slack);
      s.disabled = slack === 0;
      s.value = String(pair[1]);
    });
  }

  function finishFace() {
    if (!draft || !draft.face) return;
    renderDesignerControls();
    updatePreview();
    toast('Dial image added — ' + draft.face.name + '.');
  }

  /* A transparent PNG stays a PNG so the dial colour shows through it; an opaque
   * image becomes a smaller JPEG. */
  function faceImageUrl(canvas) {
    var px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (var i = 3; i < px.length; i += 4) {
      if (px[i] < 255) return canvas.toDataURL('image/png');
    }
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  /* A full-dial print: kept large enough to print (1200 px across the dial), shrunk to a
   * JPEG for photographs so a saved build stays small, left as a PNG when it has
   * transparency, and left as vector for an SVG. */
  function handleFaceFile(file) {
    if (!file || !draft) return;
    var isSvg = /svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '');
    var limit = isSvg ? 800 * 1024 : 1200 * 1024;
    if (file.size > limit) {
      toast('That file is too big — keep it under ' + (isSvg ? '800 KB' : '1.2 MB') + '.');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.onload = function () {
      var data = String(reader.result || '');
      if (isSvg) {
        var dims = svgRatio(data);
        rememberDraft();
        draft.face = { data: data, name: file.name, w: dims.w, h: dims.h, zoom: 1, x: 0, y: 0 };
        finishFace();
        return;
      }
      var img = new Image();
      img.onerror = function () { toast('That image could not be read.'); };
      img.onload = function () {
        var max = 1200;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        rememberDraft();
        draft.face = { data: faceImageUrl(canvas), name: file.name, w: w, h: h, zoom: 1, x: 0, y: 0 };
        finishFace();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishLogo() {
    if (!draft || !draft.logo) return;
    draft.logo.size = draft.logo.size || 6;
    renderDesignerControls();
    updatePreview();
    toast('Logo added — ' + draft.logo.name + '.');
  }

  function handleLogoFile(file) {
    if (!file || !draft) return;
    var isSvg = /svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '');
    var limit = isSvg ? 800 * 1024 : 1200 * 1024;
    if (file.size > limit) {
      toast('That file is too big — keep it under ' + (isSvg ? '800 KB' : '1.2 MB') + '.');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.onload = function () {
      var data = String(reader.result || '');
      if (isSvg) {
        var dims = svgRatio(data);
        rememberDraft();
        draft.logo = { data: data, name: file.name, w: dims.w, h: dims.h, size: 6, pos: 'top', x: 0, y: 0 };
        finishLogo();
        return;
      }
      var img = new Image();
      img.onerror = function () { toast('That image could not be read.'); };
      img.onload = function () {
        var max = 720;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        rememberDraft();
        draft.logo = { data: canvas.toDataURL('image/png'), name: file.name, w: w, h: h, size: 6, pos: 'top', x: 0, y: 0 };
        finishLogo();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishLogo2() {
    if (!draft || !draft.logo2) return;
    draft.logo2.size = draft.logo2.size || 4;
    renderDesignerControls();
    updatePreview();
    toast('Lower logo added — ' + draft.logo2.name + '.');
  }

  function handleLogo2File(file) {
    if (!file || !draft) return;
    var isSvg = /svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '');
    var limit = isSvg ? 800 * 1024 : 1200 * 1024;
    if (file.size > limit) {
      toast('That file is too big — keep it under ' + (isSvg ? '800 KB' : '1.2 MB') + '.');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.onload = function () {
      var data = String(reader.result || '');
      if (isSvg) {
        var dims = svgRatio(data);
        rememberDraft();
        draft.logo2 = { data: data, name: file.name, w: dims.w, h: dims.h, size: 4 };
        finishLogo2();
        return;
      }
      var img = new Image();
      img.onerror = function () { toast('That image could not be read.'); };
      img.onload = function () {
        var max = 720;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        rememberDraft();
        draft.logo2 = { data: canvas.toDataURL('image/png'), name: file.name, w: w, h: h, size: 4 };
        finishLogo2();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishMarkerArt() {
    if (!draft || !draft.markerArt) return;
    renderDesignerControls();
    updatePreview();
    toast('Marker artwork added — ' + draft.markerArt.name + '.');
  }

  function handleMarkerArtFile(file) {
    if (!file || !draft) return;
    var isSvg = /svg/i.test(file.type || '') || /\.svg$/i.test(file.name || '');
    var limit = isSvg ? 800 * 1024 : 1200 * 1024;
    if (file.size > limit) {
      toast('That file is too big — keep it under ' + (isSvg ? '800 KB' : '1.2 MB') + '.');
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.onload = function () {
      var data = String(reader.result || '');
      if (isSvg) {
        var dims = svgRatio(data);
        rememberDraft();
        draft.markerArt = { data: data, name: file.name, w: dims.w, h: dims.h };
        draft.markerArtTurn = true;
        finishMarkerArt();
        return;
      }
      var img = new Image();
      img.onerror = function () { toast('That image could not be read.'); };
      img.onload = function () {
        var max = 360;
        var scale = Math.min(1, max / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        rememberDraft();
        draft.markerArt = { data: faceImageUrl(canvas), name: file.name, w: w, h: h };
        draft.markerArtTurn = true;
        finishMarkerArt();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  if (el.designer) {
    el.dcontrols.addEventListener('change', function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-tick-hour') != null && draft) {
        var tickHour = Number(e.target.getAttribute('data-tick-hour'));
        var skipList = dialSkipTickHours(draft);
        var skipAt = skipList.indexOf(tickHour);
        if (e.target.checked && skipAt < 0) skipList.push(tickHour);
        if (!e.target.checked && skipAt >= 0) skipList.splice(skipAt, 1);
        skipList.sort(function (a, b) { return a - b; });
        rememberDraft();
        draft.skipTickHours = skipList.length ? skipList : null;
        var tval = document.getElementById('dtickhoursval');
        if (tval) tval.textContent = skipList.length === 0 ? 'None' :
          skipList.length === 12 ? 'All 12' : skipList.length + ' of 12';
        updatePreview();
        return;
      }
      if (e.target.getAttribute && e.target.getAttribute('data-hour') != null && draft) {
        var hourIndex = Number(e.target.getAttribute('data-hour'));
        var shownHours = dialVisibleHours(draft);
        shownHours[hourIndex] = e.target.checked;
        var hourList = [];
        for (var hi = 0; hi < 12; hi++) if (shownHours[hi]) hourList.push(hi);
        rememberDraft();
        draft.visibleHours = hourList.length === 12 ? null : hourList;
        var hval = document.getElementById('dhoursval');
        if (hval) hval.textContent = hourList.length === 12 ? 'All 12' : hourList.length + ' of 12';
        updatePreview();
        return;
      }
      var mgHour = e.target.getAttribute && e.target.getAttribute('data-mg-hour');
      if (mgHour != null && draft) {
        var mgParts = String(mgHour).split(':');
        var mgIndex = Number(mgParts[0]), mgH = Number(mgParts[1]);
        var mgList = JSON.parse(JSON.stringify(dialMarkerGroups(draft)));
        if (!mgList[mgIndex]) return;
        var mgPos = mgList[mgIndex].hours.indexOf(mgH);
        if (e.target.checked && mgPos < 0) mgList[mgIndex].hours.push(mgH);
        if (!e.target.checked && mgPos >= 0) mgList[mgIndex].hours.splice(mgPos, 1);
        mgList[mgIndex].hours.sort(function (a, b) { return a - b; });
        rememberDraft();
        draft.markerGroups = mgList;
        updatePreview();
        return;
      }
      var mgField = e.target.getAttribute && e.target.getAttribute('data-mg-field');
      if (mgField && draft) {
        var mgI = Number(e.target.getAttribute('data-mg'));
        var mgs = JSON.parse(JSON.stringify(dialMarkerGroups(draft)));
        if (!mgs[mgI]) return;
        rememberDraft();
        if (mgField === 'type') mgs[mgI].type = e.target.value;
        else mgs[mgI].metal = dialInkHex(e.target.value);
        draft.markerGroups = mgs;
        updatePreview();
        return;
      }
      var decoField = e.target.getAttribute && e.target.getAttribute('data-deco-field');
      if (decoField && draft) {
        var decoI = Number(e.target.getAttribute('data-deco'));
        var decosDraft = JSON.parse(JSON.stringify(dialDecorations(draft)));
        if (!decosDraft[decoI]) return;
        rememberDraft();
        if (decoField === 'kind') {
          decosDraft[decoI].kind = e.target.value;
          draft.decorations = decosDraft;
          renderDesignerControls();
          updatePreview();
          refocus('#dcontrols [data-deco-field="kind"][data-deco="' + decoI + '"]');
          return;
        }
        decosDraft[decoI].metal = dialInkHex(e.target.value);
        draft.decorations = decosDraft;
        updatePreview();
        return;
      }
      if (e.target.id === 'dindexheight' && draft) {
        draft.indexHeight = dialIndexHeight(draft);
        e.target.value = draft.indexHeight.toFixed(2);
        return;
      }
      if (e.target.id === 'dhole' && draft) {
        var hfit = DIAL_FIT[benchDialMovement().family] || {};
        var shownHole = draft.centreHole == null ? hfit.hole : draft.centreHole;
        e.target.value = shownHole == null ? '' : Number(shownHole).toFixed(2);
        return;
      }
      if (e.target.id === 'dcutdia' && draft) {
        rememberDraft('cut:dia');
        draft.customDia = dialCustomDia(e.target.value);
        e.target.value = draft.customDia == null ? '' : draft.customDia.toFixed(1);
        updatePreview();
        return;
      }
      if (e.target.id === 'dcutshape' && draft) {
        rememberDraft('cut:shape');
        draft.customShape = dialCustomShape(e.target.value);
        updatePreview();
        return;
      }
      if (e.target.id === 'dlogoinput') handleLogoFile(e.target.files && e.target.files[0]);
      if (e.target.id === 'dlogo2input') handleLogo2File(e.target.files && e.target.files[0]);
      if (e.target.id === 'dmarkerartinput') handleMarkerArtFile(e.target.files && e.target.files[0]);
      if (e.target.id === 'dmarkerartturn' && draft) {
        rememberDraft();
        draft.markerArtTurn = !!e.target.checked;
        updatePreview();
        return;
      }
      if (e.target.id === 'dfaceinput') handleFaceFile(e.target.files && e.target.files[0]);
      if (e.target.id === 'dsubmatch') {
        if (!draft) return;
        rememberDraft();
        draft.subColor = e.target.checked ? null : dialShade(draft.color, -0.07);
        syncSubColorUI();
        updatePreview();
        return;
      }
      if (e.target.id === 'dinkmatch') {
        if (!draft) return;
        rememberDraft();
        draft.ink = e.target.checked ? null : (draft.metal || '#dfe6ee');
        syncInkUI();
        updatePreview();
        return;
      }
      if (e.target.id === 'dseed') {
        rememberDraft();
        var mv = benchDialMovement();
        var saved = e.target.value === SAVED_SEED && libraryEntry(state.dial);
        if (saved) {
          draftSeed = SAVED_SEED;
          draft = JSON.parse(JSON.stringify(saved.design));
          renderDesignerControls();
          updatePreview();
          refocus('#dseed');
          return;
        }
        var pick = CATALOG.dials.filter(function (p) { return p.id === e.target.value; })[0] || null;
        draftSeed = pick ? pick.id : null;
        draft = seedDesign(pick);
        renderDesignerControls();
        updatePreview();
        refocus('#dseed');
        return;
      }
    });

    el.dcontrols.addEventListener('input', function (e) {
      if (!draft) return;
      var lineField = e.target.getAttribute && e.target.getAttribute('data-line-field');
      if (lineField && draft) {
        var lineIndex = Number(e.target.getAttribute('data-line'));
        var lineList = JSON.parse(JSON.stringify(dialTextLines(draft)));
        if (!lineList[lineIndex]) return;
        rememberDraft('textline:' + lineIndex + ':' + lineField);
        var lineVal = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (lineField === 'text') lineList[lineIndex].text = String(lineVal || '').replace(/\s+/g, ' ').slice(0, 30);
        else if (lineField === 'pos') lineList[lineIndex].pos = lineVal === '6' ? '6' : '12';
        else if (lineField === 'font') lineList[lineIndex].font = String(lineVal || 'sans');
        else if (lineField === 'size') lineList[lineIndex].size = dialSizeValue(lineVal);
        else if (lineField === 'ink') lineList[lineIndex].ink = dialInkHex(lineVal);
        else if (lineField === 'spacing') lineList[lineIndex].spacing = dialTextSpacing(lineVal);
        else if (lineField === 'bold' || lineField === 'italic') lineList[lineIndex][lineField] = !!lineVal;
        draft.textLines = lineList;
        dialTextSyncLegacy(draft);
        updatePreview();
        return;
      }
      var elMethod = e.target.getAttribute && e.target.getAttribute('data-element-method');
      if (elMethod && draft) {
        rememberDraft();
        var savedMethods = dialSavedElementMethods(draft.elementMethods);
        savedMethods[elMethod] = e.target.value;
        draft.elementMethods = dialSavedElementMethods(savedMethods);
        updatePreview();
        return;
      }
      if (e.target.id === 'dhole') {
        rememberDraft('hole');
        draft.centreHole = dialHoleValue(e.target.value);
        var hn = document.getElementById('dholenote');
        if (hn) hn.textContent = dialHoleNote(benchDialMovement(), draft);
        var hb = document.getElementById('dholeuse');
        if (hb) hb.disabled = draft.centreHole == null;
        updatePreview();
        return;
      }
      if (e.target.id === 'dcutdia') {
        rememberDraft('cut:dia');
        draft.customDia = dialCustomDia(e.target.value);
        updatePreview();
        return;
      }
      var decoNum = e.target.getAttribute && e.target.getAttribute('data-deco-num');
      if (decoNum && draft) {
        var dI = Number(e.target.getAttribute('data-deco'));
        var dList = JSON.parse(JSON.stringify(dialDecorations(draft)));
        if (!dList[dI]) return;
        rememberDraft('deco:' + dI + ':' + decoNum);
        dList[dI][decoNum] = parseFloat(e.target.value) || 0;
        draft.decorations = dList;
        var dVal = dialDecorations({ decorations: [dList[dI]] })[0];
        var dSpan = document.getElementById('ddeco' + dI + decoNum + 'val');
        if (dSpan && dVal) {
          dSpan.textContent = decoNum === 'thickness' ? dVal.thickness.toFixed(2) + ' mm'
            : decoNum === 'angle' ? Math.round(dVal.angle) + '°' : dVal[decoNum].toFixed(1) + ' mm';
        }
        updatePreview();
        return;
      }
      if (e.target.id === 'dindexheight') {
        rememberDraft('index:height');
        draft.indexHeight = dialIndexHeight({ indexHeight: parseFloat(e.target.value) });
        updatePreview();
        return;
      }
      if (e.target.id === 'dtrackinset') {
        rememberDraft('track:inset');
        draft.trackInset = dialTrackInset({ trackInset: parseFloat(e.target.value) });
        var tiv = document.getElementById('dtrackinsetval');
        if (tiv) tiv.textContent = draft.trackInset.toFixed(2) + ' mm';
        updatePreview();
        return;
      }
      if (e.target.id === 'dmarkersize') {
        rememberDraft('marker:size');
        draft.markerSize = dialMarkerSizePct({ markerSize: parseFloat(e.target.value) });
        var msv = document.getElementById('dmarkersizeval');
        if (msv) msv.textContent = draft.markerSize + '%';
        updatePreview();
        return;
      }
      if (e.target.id === 'dmarkerspread') {
        rememberDraft('marker:spread');
        draft.markerSpread = dialMarkerSpread({ markerSpread: parseFloat(e.target.value) });
        var mpv = document.getElementById('dmarkerspreadval');
        if (mpv) mpv.textContent = draft.markerSpread.toFixed(1) + ' mm';
        updatePreview();
        return;
      }
      if (e.target.id === 'dtracksize') {
        rememberDraft('track:size');
        draft.trackSize = dialTrackSizePct({ trackSize: parseFloat(e.target.value) });
        var tsv = document.getElementById('dtracksizeval');
        if (tsv) tsv.textContent = draft.trackSize + '%';
        updatePreview();
        return;
      }
      if (e.target.id === 'dtrackticks') {
        rememberDraft('track:ticks');
        draft.trackTicks = dialTrackTicks({ trackTicks: parseFloat(e.target.value) });
        var ttv = document.getElementById('dtrackticksval');
        if (ttv) ttv.textContent = String(draft.trackTicks);
        updatePreview();
        return;
      }
      if (e.target.id === 'dlgosize' && draft.logo) {
        rememberDraft('logo:size');
        draft.logo.size = parseFloat(e.target.value) || 6;
        var lv = document.getElementById('dlgosizeval');
        if (lv) lv.textContent = draft.logo.size.toFixed(1) + ' mm';
        updatePreview();
        return;
      }
      if (e.target.id === 'dlogo2size' && draft.logo2) {
        rememberDraft('logo2:size');
        draft.logo2.size = parseFloat(e.target.value) || 4;
        var l2v = document.getElementById('dlogo2sizeval');
        if (l2v) l2v.textContent = draft.logo2.size.toFixed(1) + ' mm';
        updatePreview();
        return;
      }
      if (e.target.id === 'dlgox' && draft.logo) {
        rememberDraft('logo:x');
        draft.logo.x = parseFloat(e.target.value) || 0;
        updatePreview();
        return;
      }
      if (e.target.id === 'dlgoy' && draft.logo) {
        rememberDraft('logo:y');
        draft.logo.y = parseFloat(e.target.value) || 0;
        updatePreview();
        return;
      }
      if (e.target.id === 'dlgopos' && draft.logo) {
        rememberDraft();
        draft.logo.pos = e.target.value;
        renderDesignerControls();
        updatePreview();
        return;
      }
      if (e.target.id === 'dfacezoom' && draft.face) {
        rememberDraft('face:zoom');
        draft.face.zoom = (parseFloat(e.target.value) || 100) / 100;
        syncFaceFrame();
        updatePreview();
        return;
      }
      if (e.target.id === 'dfacex' && draft.face) {
        rememberDraft('face:x');
        draft.face.x = faceClamp(e.target.value, faceSlack(draft.face.zoom));
        var fxv = document.getElementById('dfacexval');
        if (fxv) fxv.textContent = facePct(draft.face.x);
        updatePreview();
        return;
      }
      if (e.target.id === 'dfacey' && draft.face) {
        rememberDraft('face:y');
        draft.face.y = faceClamp(e.target.value, faceSlack(draft.face.zoom));
        var fyv = document.getElementById('dfaceyval');
        if (fyv) fyv.textContent = facePct(draft.face.y);
        updatePreview();
        return;
      }
      if (e.target.id === 'dsubcolor') {
        rememberDraft('sub:color');
        draft.subColor = e.target.value;
        syncSubColorUI();
        updatePreview();
        return;
      }
      if (e.target.id === 'dinkcolor') {
        rememberDraft('ink:color');
        draft.ink = e.target.value;
        syncInkUI();
        updatePreview();
        return;
      }
      if (e.target.id === 'dpatspace') {
        rememberDraft('pattern:space');
        draft.patternSpacing = parseFloat(e.target.value) || 4;
        var sv = document.getElementById('dpatspaceval');
        if (sv) sv.textContent = draft.patternSpacing.toFixed(1) + ' mm';
        updatePreview();
        return;
      }
      if (e.target.id === 'dpatdepth') {
        rememberDraft('pattern:depth');
        draft.patternDepth = (parseFloat(e.target.value) || 50) / 100;
        var dv = document.getElementById('dpatdepthval');
        if (dv) dv.textContent = Math.round(draft.patternDepth * 100) + '%';
        updatePreview();
        return;
      }
      if (e.target.id === 'dnumsize') {
        rememberDraft('number:size');
        draft.numberSize = dialSizeValue(e.target.value);
        var nsv = document.getElementById('dnumsizeval');
        if (nsv) nsv.textContent = draft.numberSize + '%';
        updatePreview();
        return;
      }
      if (e.target.id === 'dtextsize') {
        rememberDraft('text:size');
        draft.textSize = dialSizeValue(e.target.value);
        if (Array.isArray(draft.textLines)) {
          var sizedLines = JSON.parse(JSON.stringify(dialTextLines(draft)));
          sizedLines.forEach(function (ln) { ln.size = draft.textSize; });
          draft.textLines = sizedLines;
        }
        var tsv = document.getElementById('dtextsizeval');
        if (tsv) tsv.textContent = draft.textSize + '%';
        updatePreview();
        return;
      }
      var f = e.target.getAttribute('data-field');
      if (!f) return;
      var fieldKey = e.target.tagName === 'SELECT' || e.target.type === 'checkbox' ? null : 'field:' + f;
      rememberDraft(fieldKey);
      if (f === 'artMetal') draft.artMetal = e.target.value || null;
      else draft[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (f === 'pattern') {
        renderDesignerControls();
        updatePreview();
        refocus('#dcontrols [data-field="pattern"]');
        return;
      }
      if (f === 'font') {
        /* A font from this PC is embedded by default: the SVG has to look right on a
         * machine that does not have it. The checkbox turns that off. */
        draft.fontEmbed = isSystemFont(draft.font);
        if (Array.isArray(draft.textLines)) {
          var fontLines = JSON.parse(JSON.stringify(dialTextLines(draft)));
          fontLines.forEach(function (ln) { ln.font = draft.font; });
          draft.textLines = fontLines;
        }
        renderDesignerControls();
        updatePreview();
        refocus('#dcontrols [data-field="font"]');
        return;
      }
      if (f === 'maker' || f === 'indices' || f === 'trackStyle' || f === 'material' || f === 'colourFinish' || f === 'sector') {
        /* These change the controls around them: the preset or material notes, the lume note,
         * or the sub-minute tick slider. */
        renderDesignerControls();
        updatePreview();
        refocus('#dcontrols [data-field="' + f + '"]');
        return;
      }
      if (f === 'color') {
        /* A colour set by hand is not one of the standard references, so the nearest match
         * speaks for it again. */
        draft.colorRef = null;
        syncColorUI();
      }
      if (f === 'metal') syncInkUI();
      updatePreview();
    });

    el.dcontrols.addEventListener('click', function (e) {
      if (e.target.closest('#dfacereset')) {
        if (draft && draft.face) {
          var wasFramed = faceZoom(draft.face.zoom) !== 1 || Number(draft.face.x) !== 0 || Number(draft.face.y) !== 0;
          if (wasFramed) rememberDraft();
          draft.face.zoom = 1;
          draft.face.x = 0;
          draft.face.y = 0;
        }
        renderDesignerControls();
        updatePreview();
        return;
      }
      if (e.target.closest('#dfaceremove')) {
        if (draft && draft.face) { rememberDraft(); draft.face = null; }
        renderDesignerControls();
        updatePreview();
        toast('Dial image removed.');
        return;
      }
      if (e.target.closest('#dlogoremove')) {
        if (draft && draft.logo) { rememberDraft(); draft.logo = null; }
        renderDesignerControls();
        updatePreview();
        toast('Logo removed.');
        return;
      }
      if (e.target.closest('#dlogo2remove')) {
        if (draft && draft.logo2) { rememberDraft(); draft.logo2 = null; }
        renderDesignerControls();
        updatePreview();
        toast('Lower logo removed.');
        return;
      }
      if (e.target.closest('#dmarkerartremove')) {
        if (draft && draft.markerArt) { rememberDraft(); draft.markerArt = null; }
        renderDesignerControls();
        updatePreview();
        toast('Marker artwork removed.');
        return;
      }
      var layerUp = e.target.closest('[data-layer-up]');
      if (layerUp && draft) {
        var upId = layerUp.getAttribute('data-layer-up');
        var beforeUp = JSON.stringify(dialPrintLayers(draft));
        var movedUp = dialLayerMoved(draft, upId, -1);
        if (JSON.stringify(movedUp) === beforeUp) return;
        rememberDraft();
        draft.printLayers = movedUp;
        renderDesignerControls();
        updatePreview();
        refocus('[data-layer-row="' + upId + '"] button:not([disabled])');
        return;
      }
      var layerDown = e.target.closest('[data-layer-down]');
      if (layerDown && draft) {
        var downId = layerDown.getAttribute('data-layer-down');
        var beforeDown = JSON.stringify(dialPrintLayers(draft));
        var movedDown = dialLayerMoved(draft, downId, 1);
        if (JSON.stringify(movedDown) === beforeDown) return;
        rememberDraft();
        draft.printLayers = movedDown;
        renderDesignerControls();
        updatePreview();
        refocus('[data-layer-row="' + downId + '"] button:not([disabled])');
        return;
      }
      var lineAdd = e.target.closest('#dlineadd12') || e.target.closest('#dlineadd6');
      if (lineAdd && draft) {
        var lineAddPos = lineAdd.id === 'dlineadd6' ? '6' : '12';
        var addLines = JSON.parse(JSON.stringify(dialTextLines(draft)));
        if (addLines.length >= DIAL_TEXT_LINES_MAX) return;
        rememberDraft();
        addLines.push(dialTextLine({ pos: lineAddPos, text: 'NEW TEXT', font: draft.font || 'sans',
          size: dialSizeValue(draft.textSize), spacing: DIAL_TEXT_SPACING }));
        draft.textLines = addLines;
        dialTextSyncLegacy(draft);
        renderDesignerControls();
        updatePreview();
        refocus('#' + lineAdd.id);
        return;
      }
      var lineRemove = e.target.closest('[data-line-remove]');
      if (lineRemove && draft) {
        var removeLineI = Number(lineRemove.getAttribute('data-line-remove'));
        var keepLines = JSON.parse(JSON.stringify(dialTextLines(draft)));
        if (!keepLines[removeLineI]) return;
        rememberDraft();
        keepLines.splice(removeLineI, 1);
        draft.textLines = keepLines;
        dialTextSyncLegacy(draft);
        renderDesignerControls();
        updatePreview();
        refocus('#dlineadd12');
        return;
      }
      if (e.target.closest('#dmgadd') && draft) {
        var addGroups = JSON.parse(JSON.stringify(dialMarkerGroups(draft)));
        if (addGroups.length >= DIAL_MAX_GROUPS) return;
        rememberDraft();
        addGroups.push({ type: 'triangle', metal: null, hours: [0] });
        draft.markerGroups = addGroups;
        renderDesignerControls();
        updatePreview();
        refocus('#dmgadd');
        return;
      }
      var mgRemove = e.target.closest('[data-mg-remove]');
      if (mgRemove && draft) {
        var rmI = Number(mgRemove.getAttribute('data-mg-remove'));
        var keepGroups = JSON.parse(JSON.stringify(dialMarkerGroups(draft)));
        if (!keepGroups[rmI]) return;
        rememberDraft();
        keepGroups.splice(rmI, 1);
        draft.markerGroups = keepGroups;
        renderDesignerControls();
        updatePreview();
        refocus('#dmgadd');
        return;
      }
      if (e.target.closest('#ddecadd') && draft) {
        var addDecos = JSON.parse(JSON.stringify(dialDecorations(draft)));
        if (addDecos.length >= DIAL_MAX_DECORATIONS) return;
        rememberDraft();
        addDecos.push({ kind: 'ring', metal: null, dia: 24, thickness: 0.3, len: 6, dist: 6, angle: 180 });
        draft.decorations = addDecos;
        renderDesignerControls();
        updatePreview();
        refocus('#ddecadd');
        return;
      }
      var decoRemove = e.target.closest('[data-deco-remove]');
      if (decoRemove && draft) {
        var drI = Number(decoRemove.getAttribute('data-deco-remove'));
        var keepDecos = JSON.parse(JSON.stringify(dialDecorations(draft)));
        if (!keepDecos[drI]) return;
        rememberDraft();
        keepDecos.splice(drI, 1);
        draft.decorations = keepDecos;
        renderDesignerControls();
        updatePreview();
        refocus('#ddecadd');
        return;
      }
      var presetBtn = e.target.closest('[data-dial-preset]');
      if (presetBtn && draft) {
        var pk = presetBtn.getAttribute('data-dial-preset');
        rememberDraft('preset');
        if (pk === 'blank') {
          draft.indices = 'none';
          draft.numerals = 'none';
          draft.track = false;
        } else {
          draft.indices = 'printed';
          draft.numerals = 'none';
          draft.layout = 'full';
          draft.track = pk === 'minutes';
        }
        renderDesignerControls();
        updatePreview();
        return;
      }
      if (e.target.closest('#dholeuse') && draft) {
        if (draft.centreHole == null) return;
        rememberDraft('hole');
        draft.centreHole = null;
        renderDesignerControls();
        updatePreview();
        refocus('#dhole');
        return;
      }
      if (e.target.closest('#dcutauto') && draft) {
        if (draft.customDia == null && draft.customShape == null) return;
        rememberDraft('cut:auto');
        draft.customDia = null;
        draft.customShape = null;
        renderDesignerControls();
        updatePreview();
        refocus('#dcutdia');
        return;
      }
      if (e.target.closest('#dpresetsave') && draft) {
        var nameBox = document.getElementById('dpresetname');
        var result = dialSavePreset(state.dialPresets, draft, nameBox && nameBox.value, newDialPresetId());
        if (!result.saved) {
          toast('The preset list holds ' + DIAL_PRESETS_MAX + ' — remove one first.');
          return;
        }
        state.dialPresets = result.presets;
        save();
        renderDesignerControls();
        toast('Look saved as ' + result.name + '.');
        return;
      }
      if (e.target.closest('#dpresetapply') && draft) {
        var pickBox = document.getElementById('dpresetpick');
        var pickId = pickBox ? pickBox.value : '';
        var chosen = (state.dialPresets || []).filter(function (p) { return p.id === pickId; })[0];
        if (!chosen) return;
        rememberDraft('look preset');
        dialApplyLook(draft, chosen.look);
        renderDesignerControls();
        updatePreview();
        toast('Applied ' + chosen.name + '.');
        return;
      }
      if (e.target.closest('#dpresetremove')) {
        var rmBox = document.getElementById('dpresetpick');
        var rmId = rmBox ? rmBox.value : '';
        var before = (state.dialPresets || []).filter(function (p) { return p.id !== rmId; });
        if (before.length === (state.dialPresets || []).length) return;
        state.dialPresets = before;
        save();
        renderDesignerControls();
        toast('Preset removed.');
        return;
      }
      var inkSw = e.target.closest('.dinkswatch');
      if (inkSw && draft) {
        var nextInk = inkSw.getAttribute('data-ink');
        if (dialInkHex(draft.ink) !== dialInkHex(nextInk)) {
          rememberDraft();
          draft.ink = nextInk;
          syncInkUI();
          updatePreview();
        }
        return;
      }
      var subSw = e.target.closest('.dsubswatch');
      if (subSw && draft) {
        var nextSub = subSw.getAttribute('data-subcolor');
        if (String(draft.subColor || '').toLowerCase() !== nextSub.toLowerCase()) {
          rememberDraft();
          draft.subColor = nextSub;
          syncSubColorUI();
          updatePreview();
        }
        return;
      }
      var refSw = e.target.closest('.dswatchref');
      if (refSw && draft) {
        var refColor = refSw.getAttribute('data-ref');
        var refChosen = isChosenSwatch(draft.color, draft.colorRef) &&
          String(draft.color).toLowerCase() === refColor.toLowerCase();
        if (!refChosen) {
          rememberDraft();
          draft.color = refColor;
          draft.colorRef = refColor;
          syncColorUI();
          updatePreview();
        }
        return;
      }
      var sw = e.target.closest('.dswatch');
      if (!sw || !draft) return;
      var nextColor = sw.getAttribute('data-color');
      if (String(draft.color).toLowerCase() !== nextColor.toLowerCase() || draft.colorRef) {
        rememberDraft();
        draft.color = nextColor;
        draft.colorRef = null;
        syncColorUI();
        updatePreview();
      }
    });

    document.getElementById('dclose').addEventListener('click', closeDesigner);
    document.getElementById('dreset').addEventListener('click', resetDesigner);
    document.getElementById('dundo').addEventListener('click', undoDesigner);
    document.getElementById('dredo').addEventListener('click', redoDesigner);
    document.getElementById('dwatchview').addEventListener('click', toggleWatchView);
    document.getElementById('dlumeview').addEventListener('click', toggleLumeView);
    document.getElementById('dguides').addEventListener('click', toggleGuides);
    document.getElementById('dprint').addEventListener('click', printDialTemplate);
    document.getElementById('dprintlive').addEventListener('click', printDialTemplateNative);
    document.getElementById('dapply').addEventListener('click', function () { applyDesign(false); });
    document.getElementById('dsaveas').addEventListener('click', function () { applyDesign(true); });

    document.getElementById('dcopy').addEventListener('click', function () {
      if (!draft) return;
      var text = currentSpec();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('Dial spec copied.'); },
          function () { downloadText('dial-spec-' + dialSlug(draft.name) + '.txt', text); });
      } else {
        downloadText('dial-spec-' + dialSlug(draft.name) + '.txt', text);
      }
    });

    document.getElementById('dspec').addEventListener('click', function () {
      if (!draft) return;
      downloadText('dial-spec-' + dialSlug(draft.name) + '.txt', currentSpec());
    });

    document.getElementById('dsvg').addEventListener('click', saveDialSvg);

    /* A click on the backdrop used to close the designer and throw the draft away, which
     * turned a stray click beside the dialog into a lost design. The dialog closes from
     * its own Close button, Escape or Use this dial now; the backdrop does nothing. */
    document.addEventListener('keydown', function (e) {
      if (el.designer.hidden) return;
      if (e.key === 'Escape') { closeDesigner(); return; }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var key = String(e.key || '').toLowerCase();
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); undoDesigner(); }
      else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redoDesigner(); }
    });
  }

  /* ---------------- desktop menu ---------------- */

  // File → Export in the Windows menu reaches the same buttons the designer uses,
  // opening the designer first if it is closed.
  function exportFromMenu(id) {
    var btn = document.getElementById(id);
    if (!btn) return;
    if (!el.designer.hidden) { btn.click(); return; }
    openDesigner();
    if (draft) btn.click();
  }

  if (window.desktop && typeof window.desktop.onMenu === 'function') {
    window.desktop.onMenu(function (action) {
      if (action === 'open-build') openBuildFile();
      else if (action === 'save-build') saveBuildInPlace();
      else if (action === 'save-build-as') saveBuildFile();
      else if (action === 'maker-bundle') sendToMaker();
      else if (action === 'export-library') exportLibraryFile();
      else if (action === 'save-picture') saveWatchPicture();
      else if (action === 'import-library') importLibraryFile();
      else if (action === 'restore-backup') restoreFromBackup();
      else if (action === 'export-pdf') exportBuildSheet();
      else if (action === 'copy-pdf') copyBuildSheet();
      else if (action === 'print-build-sheet') printBuildSheet();
      else if (action === 'print-template') {
        if (!el.designer.hidden) printDialTemplateNative();
        else { openDesigner(); if (draft) printDialTemplateNative(); }
      }
      else if (action === 'choose-folder') chooseExportFolder();
      else if (action === 'export-spec') exportFromMenu('dspec');
      else if (action === 'export-svg') exportFromMenu('dsvg');
    });
  }

  /* Help → Copy a report is handled in the main process, which keeps the bench and the parts, so
   * it works with the window blank. While this page is up it is told, and says so here. */
  if (window.desktop && typeof window.desktop.onReportCopied === 'function') {
    window.desktop.onReportCopied(function (res) {
      if (res && res.copied) toast('Report copied. Paste it into a message to whoever sent you this build.');
      else toast('The report could not be copied. The log is in the app\'s own data folder.');
    });
  }

  /* A check run (WS_USER_DATA) starts the page on a save it has written into that throwaway
   * profile, and reads back what the page made of it, so an upgrade from an older save is
   * tested through the same `load()` a returning user goes through. Nothing else sees this. */
  if (window.desktop && window.desktop.testMode) {
    window.__wsState = state;
    /* The file dialogs are native, so a check run reaches the same functions the dialogs
     * call rather than clicking through a save box. */
    window.__buildFileText = buildFileText;
    window.__openBuildText = openBuildText;
    window.__benchFile = function () { return benchFileName; };
    window.__renderDesigns = renderDesigns;
    window.__makerFiles = function () { return makerFiles(); };
    window.__libraryText = libraryText;
    window.__watchPictureSvg = function () { return watchPictureSvg(designName()); };
    window.__watchPicturePng = function () { return picturePng(watchPictureSvg(designName())); };
    window.__saveWatchPicture = saveWatchPicture;
    window.__libraryHasSomething = function () { return libraryHasSomething(state); };
    window.__syncLibraryDials = syncLibraryDials;
    window.__importLibraryText = importLibraryText;
    /* No parts in the request: the main process answers from the snapshot it was sent, which is
     * the path a report takes when the page cannot answer at all. */
    window.__report = function () { return window.desktop.copyReport({}); };
    window.__backups = function () { return window.desktop.listBackups(); };
    window.__restoreBackupText = adoptBackupText;
  }

  /* ---------------- start ---------------- */

  load();
  syncCustomParts();
  syncLibraryDials();
  el.tools.checked = !!state.tools;
  autoPrune(state, null);
  renderAll();
  checkUnreadableSave();

  /* A file that was double-clicked before the app was up is waiting in the main process, or
   * one is opened from Explorer while it runs: either way it arrives after the saved state it
   * replaces has loaded, so it is the bench and the undo offer is the usual one. */
  if (window.desktop && typeof window.desktop.onOpenBuild === 'function') {
    window.desktop.onOpenBuild(function (read) {
      if (read && read.opened) openBuildText(read.content, read.name);
    });
  }
  if (window.desktop && typeof window.desktop.incomingBuild === 'function') {
    window.desktop.incomingBuild().then(function (read) {
      if (read && read.opened) openBuildText(read.content, read.name);
    }, function () { /* nothing was waiting */ });
  }

  /* A `.watchlib` double-clicked in Explorer is a merge, not a replacement, so it goes through
   * the same `importLibraryText` the Import button does — toast and all. */
  function takeIncomingLibrary(read) {
    if (read && read.opened) importLibraryText(read.content);
  }
  if (window.desktop && typeof window.desktop.onOpenLibrary === 'function') {
    window.desktop.onOpenLibrary(takeIncomingLibrary);
  }
  if (window.desktop && typeof window.desktop.incomingLibrary === 'function') {
    window.desktop.incomingLibrary().then(takeIncomingLibrary,
      function () { /* nothing was waiting */ });
  }
})();
