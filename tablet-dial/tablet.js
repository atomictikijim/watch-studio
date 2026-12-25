/* Watch Studio — tablet dial designer.
 *
 * A standalone page for a tablet browser. It loads the same catalogue, engine and dial code
 * the desktop app uses (watch-studio-win/src/renderer), and gives the dial designer the whole
 * screen with touch-sized controls. A shelf of saved designs lives in localStorage on this
 * device: each design keeps its movement, opening, seed and draft, with a small preview, and
 * can be switched, created, removed or added from a `.watchlib` saved on the PC or tablet.
 * The whole shelf can be backed up to and restored from one `.watchshelf` file, keeping each
 * design's movement, case opening and starting dial.
 * A movement change re-cuts the active design for that movement through dialDesignForMovement:
 * colours, finish, markers, text, logo and image stay, while the cut, date window, registers
 * and GMT track follow the movement (day-date window for NH36, GMT track for NH34, registers
 * for a chronograph, no window for a no-date movement). **New dial** starts a fresh blank
 * starter. The draft survives a refresh or a closed tab. Exports are plain browser downloads: a `.watchlib`
 * the desktop app imports as a saved dial, the true-scale SVG artwork and the maker's spec text.
 * The page makes no network calls.
 *
 * Left out on purpose: the build bench, the dial library, the watch preview, system fonts
 * (only the two built-in stacks) and the desktop app's saved data — none of those exist off
 * the PC.
 */
(function () {
  'use strict';

  var STORE_KEY = 'watch-studio-tablet-dial-v2';
  var LEGACY_KEY = 'watch-studio-tablet-dial-v1';
  var SHELF_MAX = 12;
  var SWATCHES = ['#132a45', '#10141a', '#efe7d8', '#c88f74', '#16342a', '#3a2418', '#9dc3d4', '#7a1f1c'];

  var el = {
    preview: document.getElementById('tpreview'),
    meta: document.getElementById('tmeta'),
    context: document.getElementById('tcontext'),
    controls: document.getElementById('tcontrols'),
    shelf: document.getElementById('tshelf'),
    offline: document.getElementById('toffline'),
    toast: document.getElementById('ttoast')
  };

  var t = {
    movementId: 'nh35',
    opening: 30,        // case opening in mm: sizes a square dial and checks a round one
    seedId: '',         // the catalogue dial the design was started from, or ''
    draft: null,
    activeId: '',       // the shelf entry being edited
    shelf: [],          // saved designs on this device
    presets: []         // saved full-look presets on this device
  };
  var toastTimer = null;
  var saveTimer = null;
  var shelfCardTimer = null;
  var armedShelfDelete = null;
  var pendingShelfRestore = null;
  var storageWarned = false;
  var onWatchView = false;
  var lumeView = false;
  var draftHistory = dialHistory(30, 800);

  /* ---------------- small helpers ---------------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;';
    });
  }

  function optionList(list, value) {
    return list.map(function (o) {
      return '<option value="' + o.v + '"' + (o.v === value ? ' selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }

  function toast(msg) {
    if (!msg) return;
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2600);
  }

  function refocus(selector) {
    var node = document.querySelector(selector);
    if (node && typeof node.focus === 'function') node.focus();
  }

  function isHex(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')); }

  function movementById(id) {
    for (var i = 0; i < CATALOG.movements.length; i++) {
      if (CATALOG.movements[i].id === id) return CATALOG.movements[i];
    }
    return CATALOG.movements[0];
  }

  function movement() { return movementById(t.movementId); }

  function openingFor(v) {
    var n = Number(v);
    return isFinite(n) && n >= 10 && n <= 60 ? n : 30;
  }

  function openingValue() { return openingFor(t.opening); }

  /* A design started from a catalogue dial, or blank, cut to the chosen movement. */
  function seedDesign(dl) {
    return dialDesignFromCatalogue(dl, null);
  }

  /* The movement's complications, in words, so the maker can see what the cut must clear. */
  function movementFeatures(mv) {
    var out = [];
    if (mv.date === 'daydate3') out.push('Day-date window at 3');
    else if (mv.date === 'date3') out.push('Date window at 3');
    else if (mv.date === 'date430') out.push('Date window at 4:30');
    else if (mv.date === 'date6') out.push('Date window at 6');
    else out.push('No date window');
    if (mv.gmt) { out.push('GMT hand'); out.push('24-hour track'); }
    if (mv.chrono) out.push('Chronograph');
    if (mv.subdials) out.push(dialLayoutLabel(mv.subdials) + ' registers');
    if (!mv.gmt && !mv.chrono) out.push('Three hands');
    return out;
  }

  /* The blank starter dial a movement gets: a day-date blank for NH36, a 24-hour blank for GMT,
   * a register blank for a chronograph, a no-date blank when the movement has no date. */
  function starterDialLabel(mv) {
    if (mv.date === 'daydate3') return 'day-date dial';
    if (mv.chrono) return dialLayoutLabel(mv.subdials) + ' chronograph dial';
    if (mv.gmt) return 'GMT dial with 24-hour track and date';
    if (mv.date === 'date430') return 'date dial with the window at 4:30';
    if (mv.date === 'date6') return 'date dial with the window at 6';
    if (mv.date === 'none') return 'no-date dial';
    return 'date dial with the window at 3';
  }

  /* ---------------- keeping the draft on this device ---------------- */

  function cleanDraft(src) {
    var d = Object.assign(defaultDialDesign(), src && typeof src === 'object' ? src : {});
    if (!isHex(d.color)) d.color = '#132a45';
    if (!isHex(d.colorRef)) d.colorRef = null;
    if (d.subColor && !isHex(d.subColor)) d.subColor = null;
    d.ink = dialInkHex(d.ink);
    d.indexFinish = dialIndexFinish(d);
    d.artFinish = dialArtFinish(d);
    d.artMetal = dialInkHex(d.artMetal);
    if (!isHex(d.metal)) d.metal = '#dfe6ee';
    if (d.font !== 'sans' && d.font !== 'serif') d.font = 'sans';
    d.numberSize = dialSizeValue(d.numberSize);
    d.textSize = dialSizeValue(d.textSize);
    if (!(d.logo && typeof d.logo === 'object' && typeof d.logo.data === 'string' && /^data:image\//.test(d.logo.data))) d.logo = null;
    if (!(d.logo2 && typeof d.logo2 === 'object' && typeof d.logo2.data === 'string' && /^data:image\//.test(d.logo2.data))) d.logo2 = null;
    if (!(d.markerArt && typeof d.markerArt === 'object' && typeof d.markerArt.data === 'string' && /^data:image\//.test(d.markerArt.data))) d.markerArt = null;
    d.markerArtTurn = d.markerArtTurn !== false;
    if (!(d.face && typeof d.face === 'object' && typeof d.face.data === 'string' && /^data:image\//.test(d.face.data))) d.face = null;
    d.name = String(d.name || 'Custom dial').slice(0, 40);
    if (Array.isArray(d.textLines)) {
      d.textLines = dialTextLines({ textLines: d.textLines, font: d.font, textSize: d.textSize });
      dialTextSyncLegacy(d);
    }
    d.brand = String(d.brand || '').slice(0, 30);
    d.sub = String(d.sub || '').slice(0, 30);
    d.curvedText = d.curvedText === true;
    d.extraWindow = dialExtraWindow(d);
    d.sector = dialSector(d);
    d.sectorNumerals = dialSectorNumerals(d);
    d.printLayers = dialPrintLayers(d);
    d.elementMethods = dialSavedElementMethods(d.elementMethods);
    d.shape = dialShapeOf(d);
    d.customDia = dialCustomDia(d.customDia);
    d.customShape = dialCustomShape(d.customShape);
    return d;
  }

  /* ---------------- the shelf of saved designs ---------------- */

  function shelfEntry(id) {
    for (var i = 0; i < t.shelf.length; i++) {
      if (t.shelf[i].id === id) return t.shelf[i];
    }
    return null;
  }

  function newShelfId() {
    var id = 'td_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e9).toString(36);
    while (shelfEntry(id)) id += 'x';
    return id;
  }

  function makeShelfEntry(src) {
    var s = src || {};
    var mv = movementById(s.movementId);
    return {
      id: typeof s.id === 'string' && s.id ? s.id : newShelfId(),
      movementId: mv.id,
      opening: openingFor(s.opening),
      seedId: typeof s.seedId === 'string' ? s.seedId : '',
      draft: cleanDraft(s.draft)
    };
  }

  function activateEntry(entry) {
    if (!entry) return;
    t.activeId = entry.id;
    t.movementId = entry.movementId;
    t.opening = openingFor(entry.opening);
    t.seedId = entry.seedId || '';
    t.draft = entry.draft;
  }

  /* The active draft and its shelf record are one design: keep the record in step before
   * drawing the shelf or writing the tablet storage. */
  function syncActiveEntry() {
    var entry = shelfEntry(t.activeId);
    if (!entry || !t.draft) return;
    entry.movementId = movement().id;
    entry.opening = openingValue();
    entry.seedId = t.seedId || '';
    entry.draft = t.draft;
  }

  function uniqueShelfName(base) {
    var name = String(base || 'Custom dial').slice(0, 24);
    var taken = {};
    t.shelf.forEach(function (e) { taken[String(e.draft.name || '').toLowerCase()] = true; });
    if (!taken[name.toLowerCase()]) return name;
    for (var n = 2; n < 1000; n += 1) {
      var suffix = ' ' + n;
      var next = name.slice(0, 24 - suffix.length) + suffix;
      if (!taken[next.toLowerCase()]) return next;
    }
    return name;
  }

  /* Small true-to-design thumbnails for the shelf. Each inline SVG gets its own clip and
   * sheen ids so several dials can share the page without one clip cutting another. */
  function shelfPart(entry) {
    return customDialPart(entry.draft, movementById(entry.movementId), null, openingFor(entry.opening));
  }

  function shelfThumbSvg(entry, index) {
    var part = shelfPart(entry);
    var span = part.dia + 5;
    var uid = String(entry.id || 'dial').replace(/[^a-z0-9]/gi, '') + (index == null ? '' : '-' + index);
    var art = dialDefsSvg() +
      dialOutlineSvg({ dia: part.dia + 4.2, shape: part.shape },
        'fill="#0d1115" stroke="#242b33" stroke-width="0.25"') +
      dialFaceSvg(part);
    ['dialSheen', 'dialPatternClip', 'dialFaceClip'].forEach(function (id) {
      var next = id + '-' + uid;
      art = art.split('id="' + id + '"').join('id="' + next + '"')
        .split('url(#' + id + ')').join('url(#' + next + ')');
    });
    return '<svg viewBox="' + (-span / 2) + ' ' + (-span / 2) + ' ' + span + ' ' + span +
      '" aria-hidden="true" focusable="false">' + art + '</svg>';
  }

  /* A whole-shelf backup keeps every design with its movement, opening and starting dial, so a
   * cleared browser store or another tablet can bring the shelf back. Restoring replaces the
   * shelf only after the confirm bar under the shelf is answered. */
  function shelfBackupNow() {
    syncActiveEntry();
    return shelfBackupText(t.shelf, t.activeId);
  }

  function shelfBackupName() {
    var d = new Date();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return 'dial-shelf-' + d.getFullYear() + '-' + mm + '-' + dd + '.watchshelf';
  }

  function saveShelfBackup() {
    var name = shelfBackupName();
    if (!downloadText(name, shelfBackupNow(), 'application/json;charset=utf-8')) {
      toast('Could not save ' + name + '.');
      return;
    }
    var count = t.shelf.length;
    toast('Saved ' + count + (count === 1 ? ' design' : ' designs') + ' to ' + name + '.');
  }

  function cancelShelfRestore() {
    if (!pendingShelfRestore) return;
    pendingShelfRestore = null;
    renderShelf();
    refocus('#tshelfrestore');
  }

  function stageShelfBackup(text) {
    var read = readShelfBackup(text);
    if (!read.ok) { toast(read.error); return false; }
    syncActiveEntry();
    var seen = {};
    var entries = read.designs.map(function (src) {
      var entry = makeShelfEntry(src);
      var id = entry.id;
      for (var n = 2; seen[id]; n += 1) id = entry.id + '-' + n;
      entry.id = id;
      seen[id] = true;
      return entry;
    });
    pendingShelfRestore = { entries: entries, activeId: read.activeId, dropped: read.dropped };
    armedShelfDelete = null;
    renderShelf();
    refocus('#tshelfrestoreyes');
    return true;
  }

  function openShelfBackupFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { toast('That backup file could not be read.'); };
    reader.onload = function () { stageShelfBackup(String(reader.result || '')); };
    reader.readAsText(file);
  }

  function applyShelfRestore() {
    if (!pendingShelfRestore) return false;
    var backup = pendingShelfRestore;
    pendingShelfRestore = null;
    var entries = backup.entries.slice(0, SHELF_MAX);
    var dropped = (backup.dropped || 0) + (backup.entries.length - entries.length);
    var active = null;
    for (var i = 0; i < entries.length; i += 1) {
      if (entries[i].id === backup.activeId) { active = entries[i]; break; }
    }
    if (!active) active = entries[0];
    t.shelf = entries;
    activateEntry(active);
    armedShelfDelete = null;
    draftHistory.clear();
    renderShelf();
    renderControls();
    updatePreview();
    syncHistoryButtons();
    var stored = saveNow();
    var count = entries.length;
    var msg = 'Restored ' + count + (count === 1 ? ' design' : ' designs') + ' to the shelf';
    if (dropped) msg += '; ' + dropped + ' could not be restored';
    msg += '.';
    if (!stored) {
      msg = 'Restored ' + count + (count === 1 ? ' design' : ' designs') +
        ' in this tab, but the tablet is out of storage — save a backup before you close.';
    }
    toast(msg);
    refocus('.tshelfitem.on');
    return true;
  }

  function syncShelfRemoveButton() {
    var btn = document.getElementById('tshelfremove');
    if (!btn) return;
    var armed = armedShelfDelete === t.activeId;
    btn.textContent = armed ? 'Sure?' : 'Remove';
    btn.classList.toggle('armed', armed);
  }

  function renderShelf() {
    if (!el.shelf) return;
    syncActiveEntry();
    var count = t.shelf.length;
    var armed = armedShelfDelete === t.activeId;
    var restoreBar = '';
    if (pendingShelfRestore) {
      var n = Math.min(pendingShelfRestore.entries.length, SHELF_MAX);
      var what = n === pendingShelfRestore.entries.length
        ? n + (n === 1 ? ' design' : ' designs')
        : n + ' of ' + pendingShelfRestore.entries.length + ' designs';
      restoreBar = '<div class="tshelfconfirm" role="alert"><span>Restore ' + what +
        ' and replace the ' + count + (count === 1 ? ' design' : ' designs') + ' on this shelf?</span>' +
        '<span class="tshelfconfirma">' +
        '<button class="ghost tiny armed" id="tshelfrestoreyes" type="button">Replace shelf</button>' +
        '<button class="ghost tiny" id="tshelfrestoreno" type="button">Cancel</button></span></div>';
    }
    var html = '<div class="tshelfhead"><span class="tshelftitle">Saved designs · ' + count + '</span>' +
      '<div class="tshelfacts">' +
      '<button class="ghost tiny" id="tnew" type="button">New dial</button>' +
      '<label class="dfile tiny" title="Open a .watchlib saved on the PC or this tablet">Open .watchlib' +
      '<input type="file" id="topenlib" accept=".watchlib,.json,application/json"></label>' +
      '<button class="ghost tiny" id="tshelfbackup" type="button" title="Save every design on this shelf in one backup file">Back up shelf</button>' +
      '<label class="dfile tiny" title="Restore a shelf backup with its movements, case openings and starting dials">Restore shelf' +
      '<input type="file" id="tshelfrestore" accept=".watchshelf,.json,application/json"></label>' +
      '<button class="ghost tiny' + (armed ? ' armed' : '') + '" id="tshelfremove" type="button"' +
      (count <= 1 ? ' disabled title="Keep at least one design on the shelf"' : '') + '>' +
      (armed ? 'Sure?' : 'Remove') + '</button></div></div>' +
      restoreBar +
      '<div class="tshelflist">' +
      t.shelf.map(function (e, i) {
        var mv = movementById(e.movementId);
        var on = e.id === t.activeId;
        return '<button type="button" class="tshelfitem' + (on ? ' on' : '') +
          '" data-shelf-id="' + esc(e.id) + '" aria-pressed="' + (on ? 'true' : 'false') +
          '" title="' + esc(e.draft.name) + ' · ' + esc(mv.name) + '">' +
          '<span class="tshelfthumb">' + shelfThumbSvg(e, i) + '</span>' +
          '<span class="tshelfname">' + esc(e.draft.name || 'Custom dial') + '</span></button>';
      }).join('') + '</div>';
    el.shelf.innerHTML = html;
  }

  function updateActiveShelfName() {
    if (!el.shelf) return;
    var item = el.shelf.querySelector('.tshelfitem.on');
    var entry = shelfEntry(t.activeId);
    if (!item || !entry) return;
    var nameNode = item.querySelector('.tshelfname');
    if (nameNode) nameNode.textContent = entry.draft.name || 'Custom dial';
    item.setAttribute('title', entry.draft.name + ' · ' + movementById(entry.movementId).name);
  }

  function scheduleShelfCard() {
    clearTimeout(shelfCardTimer);
    shelfCardTimer = setTimeout(function () {
      var item = el.shelf && el.shelf.querySelector('.tshelfitem.on');
      var entry = shelfEntry(t.activeId);
      if (!item || !entry) return;
      var thumb = item.querySelector('.tshelfthumb');
      if (thumb) {
        var index = 0;
        for (var i = 0; i < t.shelf.length; i += 1) {
          if (t.shelf[i].id === t.activeId) { index = i; break; }
        }
        thumb.innerHTML = shelfThumbSvg(entry, index);
      }
      updateActiveShelfName();
    }, 140);
  }

  function openShelf(id) {
    if (!id || id === t.activeId) return;
    var entry = shelfEntry(id);
    if (!entry) return;
    saveNow();
    armedShelfDelete = null;
    pendingShelfRestore = null;
    activateEntry(entry);
    draftHistory.clear();
    renderShelf();
    renderControls();
    updatePreview();
    syncHistoryButtons();
    saveNow();
    toast('Opened "' + entry.draft.name + '".');
    refocus('.tshelfitem.on');
  }

  function newShelfDesign() {
    if (t.shelf.length >= SHELF_MAX) {
      toast('The shelf holds ' + SHELF_MAX + ' designs — remove one before adding another.');
      return;
    }
    saveNow();
    pendingShelfRestore = null;
    var mv = movement();
    var blank = seedDesign(null);
    blank.name = uniqueShelfName(blank.name);
    var entry = makeShelfEntry({ movementId: mv.id, opening: openingValue(), seedId: '', draft: blank });
    t.shelf.push(entry);
    armedShelfDelete = null;
    activateEntry(entry);
    draftHistory.clear();
    renderShelf();
    renderControls();
    updatePreview();
    syncHistoryButtons();
    saveNow();
    toast('New ' + starterDialLabel(mv) + ' saved on the shelf.');
    refocus('.tshelfitem.on');
  }

  function removeShelfDesign() {
    if (!t.activeId) return;
    if (pendingShelfRestore) { pendingShelfRestore = null; renderShelf(); }
    if (t.shelf.length <= 1) {
      toast('Keep at least one design on the shelf.');
      return;
    }
    if (armedShelfDelete !== t.activeId) {
      armedShelfDelete = t.activeId;
      syncShelfRemoveButton();
      refocus('#tshelfremove');
      return;
    }
    saveNow();
    var idx = 0;
    for (var i = 0; i < t.shelf.length; i += 1) {
      if (t.shelf[i].id === t.activeId) { idx = i; break; }
    }
    var removed = t.shelf.splice(idx, 1)[0];
    armedShelfDelete = null;
    activateEntry(t.shelf[Math.min(idx, t.shelf.length - 1)]);
    draftHistory.clear();
    renderShelf();
    renderControls();
    updatePreview();
    syncHistoryButtons();
    saveNow();
    toast('Removed "' + removed.draft.name + '" from the shelf.');
    refocus('.tshelfitem.on');
  }

  /* Open a .watchlib saved on the PC or this tablet. Every saved dial in the file joins the
   * shelf through the desktop's own readLibraryFile / mergeLibrary rules: a dial already here
   * is reused, a taken id gets a suffix, and a full shelf says what did not fit. Builds and
   * parts stay on the PC. */
  function importShelfText(text) {
    var read = readLibraryFile(text);
    if (!read.ok) { toast(read.error); return false; }
    syncActiveEntry();
    var incoming = (Array.isArray(read.data.library) ? read.data.library : []).map(function (e) {
      if (e && typeof e.id === 'string' && e.design && typeof e.design === 'object') {
        return { id: e.id, design: cleanDraft(e.design) };
      }
      return e;
    });
    if (!incoming.length) {
      toast('That library file has no saved dials.');
      return false;
    }
    var current = { designs: [], library: t.shelf.map(function (e) {
      return { id: e.id, design: e.draft };
    }), customParts: [], priceChecks: {} };
    var merged = mergeLibrary(current, { designs: [], library: incoming,
      customParts: [], priceChecks: {} }, SHELF_MAX);
    var added = merged.library.slice(t.shelf.length).map(function (e) {
      return makeShelfEntry({ movementId: t.movementId, opening: openingValue(), seedId: '',
        draft: e.design });
    });
    var reused = merged.counts.dialsReused || 0;
    var dropped = merged.counts.dialsDropped || 0;
    var shelfFull = merged.library.length >= SHELF_MAX;
    if (!added.length) {
      if (reused && dropped) {
        toast(shelfFull
          ? 'The shelf holds ' + SHELF_MAX + ' designs — ' + reused + ' already here and ' + dropped + ' did not fit.'
          : reused + ' already on the shelf, and ' + dropped + ' could not be read.');
      } else if (reused) {
        toast(reused === 1 ? 'That dial is already on the shelf.' : reused + ' dials are already on the shelf.');
      } else if (dropped && shelfFull) {
        toast('The shelf holds ' + SHELF_MAX + ' designs — remove one before opening another.');
      } else if (dropped) {
        toast('No dials could be read from that library file.');
      } else {
        toast('That library file has no saved dials.');
      }
      return false;
    }
    added.forEach(function (entry) { t.shelf.push(entry); });
    armedShelfDelete = null;
    pendingShelfRestore = null;
    activateEntry(added[0]);
    draftHistory.clear();
    renderShelf();
    renderControls();
    updatePreview();
    syncHistoryButtons();
    saveNow();
    var bits = ['Added ' + added.length + (added.length === 1 ? ' dial' : ' dials') + ' to the shelf'];
    if (reused) bits.push(reused + ' already on the shelf');
    if (dropped) bits.push(shelfFull
      ? dropped + ' did not fit because the shelf holds ' + SHELF_MAX
      : dropped + ' could not be read');
    toast(bits.join('; ') + '.');
    refocus('.tshelfitem.on');
    return true;
  }

  function openLibraryFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.onload = function () { importShelfText(String(reader.result || '')); };
    reader.readAsText(file);
  }

  /* ---------------- keeping the shelf on this device ---------------- */

  function newPresetId() {
    var id = 'tp_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e9).toString(36);
    while (t.presets.some(function (p) { return p.id === id; })) id += 'x';
    return id;
  }

  function readPresets(saved) {
    t.presets = [];
    var arr = saved && Array.isArray(saved.presets) ? saved.presets : [];
    arr.forEach(function (p) {
      if (t.presets.length >= DIAL_PRESETS_MAX) return;
      var clean = dialPresetClean(p);
      if (!clean) return;
      if (!clean.id || t.presets.some(function (x) { return x.id === clean.id; })) clean.id = newPresetId();
      t.presets.push(clean);
    });
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (err) { raw = null; }
    var saved = null;
    if (raw) { try { saved = JSON.parse(raw); } catch (err) { saved = null; } }
    readPresets(saved);
    if (saved && Array.isArray(saved.designs) && saved.designs.length) {
      var entries = [];
      var seen = {};
      saved.designs.forEach(function (e) {
        if (!e || !e.draft || typeof e.draft !== 'object') return;
        var entry = makeShelfEntry(e);
        while (seen[entry.id]) entry.id = newShelfId();
        seen[entry.id] = true;
        entries.push(entry);
      });
      if (entries.length) {
        t.shelf = entries.slice(0, SHELF_MAX);
        activateEntry(shelfEntry(saved.activeId) ? shelfEntry(saved.activeId) : t.shelf[0]);
        return true;
      }
    }
    /* The page kept one draft under the v1 key before the shelf: carry it onto the shelf as
     * the first saved design rather than losing it. */
    raw = null;
    try { raw = localStorage.getItem(LEGACY_KEY); } catch (err) { raw = null; }
    saved = null;
    if (raw) { try { saved = JSON.parse(raw); } catch (err) { saved = null; } }
    readPresets(saved);
    if (!saved || typeof saved !== 'object' || !saved.draft || typeof saved.draft !== 'object') return false;
    t.shelf = [makeShelfEntry({ movementId: saved.movementId, opening: saved.opening,
      seedId: saved.seedId, draft: saved.draft })];
    activateEntry(t.shelf[0]);
    return true;
  }

  function saveNow() {
    syncActiveEntry();
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        v: 2,
        activeId: t.activeId,
        designs: t.shelf,
        presets: t.presets
      }));
      storageWarned = false;
      return true;
    } catch (err) {
      /* Storage full or blocked (for example several large face images on a private tab):
       * the designs still live on screen, and a shelf backup can be saved before leaving.
       * Say so once instead of leaving them unsaved without a word. */
      if (!storageWarned) {
        storageWarned = true;
        toast('This tablet is out of storage — save a shelf backup before closing.');
      }
      return false;
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 250);
  }

  /* ---------------- undo and redo ---------------- */

  function historySnapshot() {
    return {
      movementId: t.movementId,
      opening: openingValue(),
      seedId: t.seedId,
      draft: JSON.parse(JSON.stringify(t.draft))
    };
  }

  function syncHistoryButtons() {
    var undo = document.getElementById('tundo');
    var redo = document.getElementById('tredo');
    if (undo) undo.disabled = !draftHistory.canUndo();
    if (redo) redo.disabled = !draftHistory.canRedo();
  }

  function remember(key) {
    if (!t.draft) return;
    draftHistory.before(historySnapshot(), key);
    syncHistoryButtons();
  }

  function restoreHistory(snap) {
    var active = document.activeElement;
    var inside = !!(active && el.controls && el.controls.contains(active));
    var aid = inside ? active.id : '';
    var afield = inside && active.getAttribute ? active.getAttribute('data-field') : '';
    t.movementId = snap.movementId;
    t.opening = snap.opening;
    t.seedId = snap.seedId;
    t.draft = snap.draft;
    renderControls();
    updatePreview();
    syncHistoryButtons();
    if (inside) {
      var next = aid ? document.getElementById(aid) : null;
      if (!next && afield) next = el.controls.querySelector('[data-field="' + afield + '"]');
      if (next && typeof next.focus === 'function') next.focus();
    }
  }

  function undoDesigner() {
    if (!t.draft) return false;
    var snap = draftHistory.undo(historySnapshot());
    if (!snap) { syncHistoryButtons(); return false; }
    restoreHistory(snap);
    toast('Undone.');
    return true;
  }

  function redoDesigner() {
    if (!t.draft) return false;
    var snap = draftHistory.redo(historySnapshot());
    if (!snap) { syncHistoryButtons(); return false; }
    restoreHistory(snap);
    toast('Redone.');
    return true;
  }

  /* ---------------- preview and export ---------------- */

  function currentPart() {
    return customDialPart(t.draft, movement(), null, openingValue());
  }

  function currentSpec() {
    return dialSpecText(currentPart(), movement(), {});
  }

  function syncWatchToggle() {
    var btn = document.getElementById('twatchview');
    if (!btn) return;
    btn.setAttribute('aria-pressed', onWatchView ? 'true' : 'false');
    btn.title = onWatchView ? 'Show the flat dial alone' : 'Show sample hands and a case ring over the dial';
  }

  function syncLumeToggle() {
    var btn = document.getElementById('tlumeview');
    if (!btn) return;
    btn.setAttribute('aria-pressed', lumeView ? 'true' : 'false');
    btn.title = lumeView ? 'Show the daylight preview' : 'Show the dial in a dark room with the lume glowing';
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

  function updateReadability(part) {
    var box = document.getElementById('treadability');
    if (!box) return;
    var notes = dialReadabilityNotes(part);
    var key = notes.join('\n');
    if (box.getAttribute('data-notes') === key) return;
    box.setAttribute('data-notes', key);
    box.innerHTML = dialReadabilityHtml(notes);
    box.hidden = !notes.length;
  }

  function updateLayout(part) {
    var box = document.getElementById('tlayoutcheck');
    if (!box) return;
    var notes = dialLayoutNotes(part);
    var key = notes.join('\n');
    if (box.getAttribute('data-notes') === key) return;
    box.setAttribute('data-notes', key);
    box.innerHTML = dialLayoutHtml(notes);
    box.hidden = !notes.length;
  }

  function updatePreview() {
    var mv = movement();
    var opening = openingValue();
    var part = currentPart();
    updateReadability(part);
    updateLayout(part);
    var span = part.dia + 12;
    var viewBox = (-span / 2) + ' ' + (-span / 2) + ' ' + span + ' ' + span;
    el.preview.innerHTML = lumeView
      ? '<svg class="designsvg" viewBox="' + viewBox + '" role="img" aria-label="Dial preview in a dark room with glowing lume">' +
        dialLumeSvg(part, mv) + '</svg>'
      : onWatchView
      ? '<svg class="designsvg" viewBox="' + viewBox + '" role="img" aria-label="Dial preview on a watch with sample hands">' +
        dialOnWatchSvg(part, mv) + '</svg>'
      : '<svg class="designsvg" viewBox="' + viewBox + '" role="img" aria-label="Dial preview">' +
        dialDefsSvg() +
        dialOutlineSvg({ dia: part.dia + 6.4, shape: part.shape },
          'fill="#0d1115" stroke="#242b33" stroke-width="0.2"') +
        dialFaceSvg(part) +
        dialOutlineSvg(part,
          'fill="none" stroke="#8c97a2" stroke-width="0.09" stroke-dasharray="0.6 0.5" stroke-opacity=".8"') +
        '</svg>';
    el.meta.textContent = dialFitNote(mv, t.draft, opening) +
      (part.subdials ? ' · ' + dialLayoutLabel(part.subdials) + ' registers' : ' · no registers') +
      (onWatchView ? ' · sample hands at 10:10:30' : '') +
      (lumeView ? ' · lume preview: ' + dialLumeViewLabel(part) : '');
    var fitLine;
    if (part.dia > opening + 0.3) {
      fitLine = (part.shape === 'square' ? 'Square dial ' : 'Dial Ø') + part.dia.toFixed(1) +
        ' mm will not pass the ' + opening.toFixed(1) + ' mm case opening';
    } else if (part.shape === 'square') {
      fitLine = 'Square dial ' + part.dia.toFixed(1) + ' mm for a ' + opening.toFixed(1) + ' mm case opening';
    } else {
      fitLine = 'Dial Ø' + part.dia.toFixed(1) + ' mm passes the ' + opening.toFixed(1) + ' mm case opening';
    }
    el.context.textContent = mv.name + ' · ' + fitLine;
    var cutNoteEl = document.getElementById('tcutnote');
    if (cutNoteEl) cutNoteEl.textContent = dialCutNote(t.draft, mv, opening);
    var cutAutoBtn = document.getElementById('tcutauto');
    if (cutAutoBtn) cutAutoBtn.disabled = !t.draft || (t.draft.customDia == null && t.draft.customShape == null);
    if (armedShelfDelete) { armedShelfDelete = null; syncShelfRemoveButton(); }
    syncActiveEntry();
    updateActiveShelfName();
    scheduleShelfCard();
    scheduleSave();
  }

  function downloadText(filename, text, mime) {
    if (window.WatchStudioApp && typeof window.WatchStudioApp.saveFile === 'function') {
      return window.WatchStudioApp.saveFile(filename, mime || 'text/plain;charset=utf-8', text) !== false;
    }
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1200);
    return true;
  }

  function saveSvg() {
    var name = 'dial-' + dialSlug(t.draft.name) + '.svg';
    if (!downloadText(name, dialExportSvg(currentPart(), movement()), 'image/svg+xml;charset=utf-8')) {
      toast('Could not save ' + name + '.');
      return;
    }
    toast('Saved ' + name + ' to Downloads/Watch Studio.');
  }

  function saveSpec() {
    var name = 'dial-spec-' + dialSlug(t.draft.name) + '.txt';
    if (!downloadText(name, currentSpec(), 'text/plain;charset=utf-8')) {
      toast('Could not save ' + name + '.');
      return;
    }
    toast('Saved ' + name + ' to Downloads/Watch Studio.');
  }

  /* A saved dial the desktop app can import: the same `.watchlib` every desktop library export
   * writes, with one entry in its dial library. Import library… or opening the file merges it,
   * and the dial then sits in the desktop app's Dial tab, cut for the movement on the bench. */
  function watchlibText() {
    return dialLibraryFileText(JSON.parse(JSON.stringify(t.draft)), 'cd_tablet_' + dialSlug(t.draft.name));
  }

  function saveDialFile() {
    var name = 'dial-' + dialSlug(t.draft.name) + '.watchlib';
    if (!downloadText(name, watchlibText(), 'application/json;charset=utf-8')) {
      toast('Could not save ' + name + '.');
      return;
    }
    toast('Saved ' + name + ' — import it into Watch Studio on the PC to use the dial in a build.');
  }

  function copySpec() {
    var text = currentSpec();
    function fallback() {
      var name = 'dial-spec-' + dialSlug(t.draft.name) + '.txt';
      if (downloadText(name, text, 'text/plain;charset=utf-8')) {
        toast('Copy is not available on this page — saved ' + name + ' instead.');
      } else {
        toast('Could not copy or save the spec.');
      }
    }
    if (window.WatchStudioApp && typeof window.WatchStudioApp.copyText === 'function') {
      if (window.WatchStudioApp.copyText(text)) { toast('Dial spec copied.'); return; }
      fallback();
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Dial spec copied.'); }, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------- picking a listing or a colour ---------------- */

  function subColorOf(d) {
    if (!d) return '#132a45';
    return d.subColor ? String(d.subColor) : dialShade(d.color, -0.07);
  }

  /* The print ink: null follows the index colour (accent); a chosen hex prints text, numerals,
   * tracks, printed markers and register scales. */
  function syncInkUI() {
    if (!el.controls || !t.draft) return;
    var ink = dialInkHex(t.draft.ink);
    var val = document.getElementById('dinkval');
    if (val) val.textContent = ink ? ink.toUpperCase() : 'Match the index colour';
    var inp = document.getElementById('dinkcolor');
    if (inp) { inp.value = ink || t.draft.metal || '#dfe6ee'; inp.disabled = !ink; }
    var match = document.getElementById('dinkmatch');
    if (match) match.checked = !ink;
    Array.prototype.forEach.call(el.controls.querySelectorAll('.dinkswatch'), function (b) {
      b.classList.toggle('on', ink === b.getAttribute('data-ink'));
    });
  }

  function syncSubColorUI() {
    if (!el.controls || !t.draft) return;
    var on = !t.draft.subColor;
    var val = document.getElementById('dsubval');
    if (val) val.textContent = on ? 'Match base' : String(t.draft.subColor).toUpperCase();
    var inp = document.getElementById('dsubcolor');
    if (inp) { inp.value = subColorOf(t.draft); inp.disabled = on; }
    var match = document.getElementById('dsubmatch');
    if (match) match.checked = on;
    Array.prototype.forEach.call(el.controls.querySelectorAll('.dsubswatch'), function (b) {
      b.classList.toggle('on', !on &&
        b.getAttribute('data-subcolor').toLowerCase() === String(t.draft.subColor).toLowerCase());
    });
  }

  function syncColorUI() {
    if (!el.controls || !t.draft) return;
    var val = document.getElementById('dcolval');
    if (val) val.textContent = String(t.draft.color).toUpperCase();
    var inp = document.getElementById('dcolinput');
    if (inp) inp.value = t.draft.color;
    Array.prototype.forEach.call(el.controls.querySelectorAll('.dswatch'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-color').toLowerCase() === String(t.draft.color).toLowerCase());
    });
    var refVal = document.getElementById('drefval');
    if (refVal) {
      refVal.textContent = isChosenSwatch(t.draft.color, t.draft.colorRef)
        ? swatchLabel(colourRefFor(t.draft.color, t.draft.colorRef)) : 'nearest match';
    }
    var chosen = isChosenSwatch(t.draft.color, t.draft.colorRef);
    Array.prototype.forEach.call(el.controls.querySelectorAll('.dswatchref'), function (b) {
      var on = chosen && b.getAttribute('data-ref').toLowerCase() === String(t.draft.color).toLowerCase();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* ---------------- logo and dial-face images ---------------- */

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

  /* The print's framing: zoom 25–300%, shift a percentage of the dial's radius. Above 100% the
   * shift has the room the zoom gives it; below 100% the print shrinks inside the dial and stays
   * centred, so the shift has no room. */
  function faceZoom(v) { return Math.max(0.25, Math.min(Number(v) || 1, 3)); }
  function faceSlack(v) { return Math.max(0, Math.round((faceZoom(v) - 1) * 100)); }
  function faceClamp(v, slack) { return Math.max(-slack, Math.min(Math.round(Number(v) || 0), slack)); }
  function facePct(v) {
    var n = Math.round(Number(v) || 0);
    return (n > 0 ? '+' : '') + n + '%';
  }

  function syncFaceFrame() {
    if (!t.draft || !t.draft.face) return;
    var sl = t.draft.face;
    var zoom = faceZoom(sl.zoom);
    var slack = faceSlack(zoom);
    sl.zoom = zoom;
    sl.x = faceClamp(sl.x, slack);
    sl.y = faceClamp(sl.y, slack);
    var zv = document.getElementById('dfacezoomval');
    if (zv) zv.textContent = Math.round(zoom * 100) + '%';
    var xv = document.getElementById('dfacexval');
    if (xv) xv.textContent = facePct(sl.x);
    var yv = document.getElementById('dfaceyval');
    if (yv) yv.textContent = facePct(sl.y);
    [['dfacex', sl.x], ['dfacey', sl.y]].forEach(function (pair) {
      var s = document.getElementById(pair[0]);
      if (!s) return;
      s.min = String(-slack);
      s.max = String(slack);
      s.disabled = slack === 0;
      s.value = String(pair[1]);
    });
  }

  function finishFace() {
    if (!t.draft || !t.draft.face) return;
    renderControls();
    updatePreview();
    toast('Dial image added — ' + t.draft.face.name + '.');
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

  function handleFaceFile(file) {
    if (!file || !t.draft) return;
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
        remember();
        t.draft.face = { data: data, name: file.name, w: dims.w, h: dims.h, zoom: 1, x: 0, y: 0 };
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
        remember();
        t.draft.face = { data: faceImageUrl(canvas), name: file.name, w: w, h: h, zoom: 1, x: 0, y: 0 };
        finishFace();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishLogo() {
    if (!t.draft || !t.draft.logo) return;
    t.draft.logo.size = t.draft.logo.size || 6;
    renderControls();
    updatePreview();
    toast('Logo added — ' + t.draft.logo.name + '.');
  }

  function handleLogoFile(file) {
    if (!file || !t.draft) return;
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
        remember();
        t.draft.logo = { data: data, name: file.name, w: dims.w, h: dims.h, size: 6, pos: 'top', x: 0, y: 0 };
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
        remember();
        t.draft.logo = { data: canvas.toDataURL('image/png'), name: file.name, w: w, h: h, size: 6, pos: 'top', x: 0, y: 0 };
        finishLogo();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishLogo2() {
    if (!t.draft || !t.draft.logo2) return;
    t.draft.logo2.size = t.draft.logo2.size || 4;
    renderControls();
    updatePreview();
    toast('Lower logo added — ' + t.draft.logo2.name + '.');
  }

  function handleLogo2File(file) {
    if (!file || !t.draft) return;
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
        remember();
        t.draft.logo2 = { data: data, name: file.name, w: dims.w, h: dims.h, size: 4 };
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
        remember();
        t.draft.logo2 = { data: canvas.toDataURL('image/png'), name: file.name, w: w, h: h, size: 4 };
        finishLogo2();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  function finishMarkerArt() {
    if (!t.draft || !t.draft.markerArt) return;
    renderControls();
    updatePreview();
    toast('Marker artwork added — ' + t.draft.markerArt.name + '.');
  }

  function handleMarkerArtFile(file) {
    if (!file || !t.draft) return;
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
        remember();
        t.draft.markerArt = { data: data, name: file.name, w: dims.w, h: dims.h };
        t.draft.markerArtTurn = true;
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
        remember();
        t.draft.markerArt = { data: faceImageUrl(canvas), name: file.name, w: w, h: h };
        t.draft.markerArtTurn = true;
        finishMarkerArt();
      };
      img.src = data;
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- the controls ---------------- */

  function renderControls() {
    var mv = movement();
    var d = t.draft;
    var swatches = SWATCHES;
    var html = '';

    /* What the dial is cut to: the movement and the case opening it must sit in. The chips
     * under the movement list show which complications the dial has to clear. */
    html += '<div class="dgroup full"><label class="dlabel" for="tmovement">Movement</label>' +
      '<select class="dinput" id="tmovement">' +
      optionList(dialMovements().map(function (m) { return { v: m.id, label: m.name }; }), mv.id) +
      '</select>' +
      '<div class="tfeatures" id="tfeatures" aria-label="Movement features">' +
      movementFeatures(mv).map(function (f) { return '<span class="tchip">' + esc(f) + '</span>'; }).join('') +
      '</div>' +
      '<p class="dnote">Blank starter: ' + esc(starterDialLabel(mv)) +
      '. A movement change re-cuts this design for that movement and keeps your colours, finish, text and markers.</p></div>';
    html += '<div class="dgroup"><label class="dlabel" for="topening">Case opening (mm)</label>' +
      '<input class="dinput" id="topening" type="number" inputmode="decimal" min="20" max="45" step="0.1" value="' +
      openingValue().toFixed(1) + '">' +
      '<p class="dnote">Sizes a square dial and checks a round one against the case.</p></div>';

    /* Every catalogue dial the movement takes is a starting look. */
    var seeds = dialStartChoices(mv);
    if (t.seedId && !seeds.some(function (s) { return s.id === t.seedId; })) t.seedId = '';
    var seedOpts = [{ v: '', label: 'Blank starter — ' + starterDialLabel(mv) }];
    seeds.forEach(function (s) { seedOpts.push({ v: s.id, label: s.name }); });
    html += '<div class="dgroup full"><label class="dlabel" for="dseed">Start from</label>' +
      '<select class="dinput" id="dseed">' + optionList(seedOpts, t.seedId || '') + '</select>' +
      '<p class="dnote">The blank starter is a ' + esc(starterDialLabel(mv)) + ' cut for the ' + esc(mv.name) +
      '. A catalogue dial brings its colour, finish, markers, print ink and lume ' +
      'across. The cut, date window, feet and registers come from the movement.</p></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tname">Design name</label>' +
      '<input class="dinput" id="tname" data-field="name" maxlength="24" value="' + esc(d.name) + '"></div>';

    var cutOpening = openingValue();
    var cut = dialCutFor(d, mv, cutOpening);
    html += '<div class="dgroup"><label class="dlabel" for="tcutdia">Dial size (mm)</label>' +
      '<input class="dinput" id="tcutdia" type="number" inputmode="decimal" min="' + DIAL_CUSTOM_DIA_MIN +
      '" max="' + DIAL_CUSTOM_DIA_MAX + '" step="0.1" value="' +
      (cut.customDia == null ? '' : cut.customDia.toFixed(1)) + '" placeholder="automatic"></div>' +
      '<div class="dgroup"><label class="dlabel" for="tcutshape">Dial shape</label>' +
      '<select class="dinput" id="tcutshape">' + optionList([
        { v: 'auto', label: 'Automatic' }, { v: 'round', label: 'Round' }, { v: 'square', label: 'Square' }
      ], cut.customShape || 'auto') + '</select></div>' +
      '<div class="dgroup full"><div class="dbtnrow"><button class="ghost tiny" id="tcutauto" type="button"' +
      (!cut.isCustom ? ' disabled' : '') + '>Use automatic cut</button></div>' +
      '<p class="dnote" id="tcutnote">' + esc(dialCutNote(d, mv, cutOpening)) + '</p></div>';

    var lookPresets = t.presets || [];
    html += '<div class="dgroup full"><label class="dlabel">Full-look presets ' +
      '<span class="dval">' + lookPresets.length + ' of ' + DIAL_PRESETS_MAX + '</span></label>' +
      '<div class="dpair"><select class="dinput" id="tpresetpick" aria-label="Saved full-look preset"' +
        (lookPresets.length ? '' : ' disabled') + '>' +
        (lookPresets.length
          ? lookPresets.map(function (p) {
            return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
          }).join('')
          : '<option value="">No saved presets</option>') + '</select>' +
      '<input class="dinput" id="tpresetname" maxlength="24" placeholder="Preset name"></div>' +
      '<div class="dbtnrow"><button class="ghost tiny" id="tpresetsave" type="button">Save current look</button>' +
      '<button class="ghost tiny" id="tpresetapply" type="button"' + (lookPresets.length ? '' : ' disabled') + '>Apply preset</button>' +
      '<button class="ghost tiny" id="tpresetremove" type="button"' + (lookPresets.length ? '' : ' disabled') + '>Remove preset</button></div>' +
      '<p class="dnote">A preset keeps colour, finish, pattern, markers, tracks, text, sizes, decorations, ' +
      'curved text, extra window and the print-layer order. Logo, face image, name and ' +
      'dial cut stay as they are.</p></div>';

    var pLayers = dialPrintLayers(d);
    html += '<div class="dgroup full"><label class="dlabel">Print layers ' +
      '<span class="dval">' + pLayers.length + ' · top row prints in front</span></label>';
    pLayers.forEach(function (pl, pi) {
      var plDisplay = dialPrintLayerDisplay(pl);
      html += '<div class="dlayer" data-layer-row="' + esc(pl) + '">' +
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
    html += '<p class="dnote">Top rows print over the rows below. Up and Down change the ' +
      'order on the dial, in the spec and in the exported SVG.</p></div>';

    var preset = makerPreset(d.maker);
    html += '<div class="dgroup full"><label class="dlabel" for="tmaker">Maker preset</label>' +
      '<select class="dinput" id="tmaker" data-field="maker">' +
      optionList(DIAL_MAKER_PRESETS.map(function (p) { return { v: p.id, label: p.label }; }), preset.id) +
      '</select><p class="dnote">' + esc(preset.brief) + '</p></div>';
    var presetNotes = makerPresetNotes({ maker: preset.id, indices: d.indices });
    if (presetNotes.length) {
      html += '<p class="dnote full presetwarn">' + esc(presetNotes.join(' ')) + '</p>';
    }
    var methods = dialElementMethods(d);
    html += '<div class="dgroup full"><label class="dlabel">Production methods</label><div class="dmethods">' +
      DIAL_PRODUCTION_ELEMENTS.map(function (el) {
        return '<label class="dmethod"><span>' + esc(el.label) + '</span>' +
          '<select class="dinput" data-element-method="' + esc(el.key) + '" aria-label="' + esc(el.label) +
          ' production method">' + optionList(DIAL_PRODUCTION_METHODS, methods[el.key]) + '</select></label>';
      }).join('') +
      '</div><p class="dnote">Choose how the maker produces each element: pad-print, engraving, ' +
      'decal or applied work. The spec and build sheet record each choice.</p></div>';
    var raisedArtOptions = [{ v: '', label: 'Follow index colour' }].concat(DIAL_METALS);
    html += '<div class="dgroup full"><label class="dlabel">Raised indices and artwork</label><div class="dmethods">' +
      '<label class="dmethod"><span>Index finish</span><select class="dinput" id="tindexfinish" data-field="indexFinish" aria-label="Raised index finish">' +
        optionList(DIAL_RAISED_FINISHES, dialIndexFinish(d)) + '</select></label>' +
      '<label class="dmethod"><span>Artwork colour</span><select class="dinput" id="tartmetal" data-field="artMetal" aria-label="Raised artwork colour">' +
        optionList(raisedArtOptions, dialInkHex(d.artMetal) || '') + '</select></label>' +
      '<label class="dmethod"><span>Artwork finish</span><select class="dinput" id="tartfinish" data-field="artFinish" aria-label="Raised artwork finish">' +
        optionList(DIAL_RAISED_FINISHES, dialArtFinish(d)) + '</select></label>' +
      '</div><p class="dnote">Applied markers take the Index colour and this finish. Raised artwork takes its own colour and finish ' +
      'when an element in Production methods is set to Applied: numerals, logo, text, minute track or decorations. ' +
      'An applied logo takes one colour.</p></div>';
    html += '<div id="treadability" class="dnote dgroup full readabilitywarn" role="status" aria-live="polite" hidden></div>';
    html += '<div id="tlayoutcheck" class="dnote dgroup full layoutwarn" role="status" aria-live="polite" hidden></div>';

    var fit = DIAL_FIT[mv.family] || {};
    var holeDefault = fit.hole == null ? null : Number(fit.hole);
    var holeValue = d.centreHole == null ? holeDefault : d.centreHole;
    html += '<div class="dgroup"><label class="dlabel" for="thole">Centre hole (mm)</label>' +
      '<input class="dinput" id="thole" type="number" inputmode="decimal" min="0" max="5" step="0.01" value="' +
        (holeValue == null ? '' : Number(holeValue).toFixed(2)) + '" placeholder="per maker">' +
      '<button class="ghost tiny" id="tholeuse" type="button"' + (d.centreHole == null ? ' disabled' : '') +
        '>Use movement value</button></div>';
    html += '<div class="dgroup full"><p class="dnote" id="tholenote">' + esc(dialHoleNote(mv, d)) + '</p></div>';

    html += '<div class="dgroup full"><label class="dlabel">Quick markers</label><div class="dbtnrow">' +
      '<button class="ghost tiny" type="button" data-dial-preset="minutes">Hour and minute marks</button>' +
      '<button class="ghost tiny" type="button" data-dial-preset="hours">Hour marks only</button>' +
      '<button class="ghost tiny" type="button" data-dial-preset="blank">Blank dial</button>' +
      '</div><p class="dnote">Changes markers, numerals and tracks only; colour and finish stay.</p></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tfont">Font</label>' +
      '<select class="dinput" id="tfont" data-field="font">' + optionList(DIAL_FONTS, d.font) + '</select>' +
      '<p class="dnote">Two built-in faces. Installed PC fonts live in the desktop app only.</p></div>';

    var numSizePct = dialSizePct(d, 'numberSize');
    var textSizePct = dialSizePct(d, 'textSize');
    html += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="dnumsize">Number size <span class="dval" id="dnumsizeval">' + numSizePct + '%</span></label>' +
      '<input class="dinput" id="dnumsize" type="range" min="' + DIAL_SIZE_MIN + '" max="' + DIAL_SIZE_MAX +
      '" step="5" value="' + numSizePct + '">' +
      '<label class="dlabel" for="dtextsize">Text size <span class="dval" id="dtextsizeval">' + textSizePct + '%</span></label>' +
      '<input class="dinput" id="dtextsize" type="range" min="' + DIAL_SIZE_MIN + '" max="' + DIAL_SIZE_MAX +
      '" step="5" value="' + textSizePct + '">' +
      '<p class="dnote">Scales the hour numerals, sector numerals and the text at 12 and 6. 100% is the standard size; ' +
      'markers, date window and tracks stay the same.</p></div>';

    html += '<div class="dgroup"><label class="dlabel">Base colour <span class="dval" id="dcolval">' +
      String(d.color).toUpperCase() + '</span></label><div class="dcolors">' +
      swatches.map(function (c) {
        return '<button type="button" class="dswatch' + (c.toLowerCase() === String(d.color).toLowerCase() ? ' on' : '') +
          '" data-color="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="Base colour ' + c + '"></button>';
      }).join('') +
      '<input type="color" class="dcolor" id="dcolinput" data-field="color" value="' + d.color + '" aria-label="Custom base colour"></div></div>';

    html += '<div class="dgroup full"><label class="dlabel">Pantone / RAL swatch <span class="dval" id="drefval">' +
      (isChosenSwatch(d.color, d.colorRef) ? esc(swatchLabel(colourRefFor(d.color, d.colorRef))) : 'nearest match') +
      '</span></label><div class="drefs">' +
      DIAL_COLOUR_REFS.map(function (r) {
        var on = isChosenSwatch(d.color, d.colorRef) && String(r.hex).toLowerCase() === String(d.color).toLowerCase();
        return '<button type="button" class="dswatchref' + (on ? ' on' : '') + '" data-ref="' + r.hex + '" style="background:' + r.hex +
          '" title="' + esc(swatchLabel(r)) + '" aria-label="' + esc(swatchLabel(r)) + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"></button>';
      }).join('') + '</div>' +
      '<p class="dnote">Pick the standard the maker works to, and the spec prints that reference ' +
      'instead of the nearest match. Changing the colour with a plain swatch or the picker drops it again.</p></div>';

    /* Print ink: text, numerals, tracks, printed markers and register scales. It follows the
     * index colour until a swatch is picked. */
    var inkVal = dialInkHex(d.ink);
    html += '<div class="dgroup full"><label class="dlabel">Print ink <span class="dval" id="dinkval">' +
      (inkVal ? inkVal.toUpperCase() : 'Match the index colour') + '</span></label>' +
      '<div class="dcolors">' +
      DIAL_PRINT_INKS.map(function (c) {
        return '<button type="button" class="dinkswatch' + (inkVal === c.v ? ' on' : '') +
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

    if (mv.subdials) {
      html += '<div class="dgroup full"><label class="dlabel">Register colour ' +
        '<span class="dval" id="dsubval">' +
        (d.subColor ? String(d.subColor).toUpperCase() : 'Match base') + '</span></label>' +
        '<div class="dcolors">' + swatches.map(function (c) {
          return '<button type="button" class="dsubswatch' + (d.subColor && c.toLowerCase() === String(d.subColor).toLowerCase() ? ' on' : '') +
            '" data-subcolor="' + c + '" style="background:' + c + '" title="' + c + '" aria-label="Register colour ' + c + '"></button>';
        }).join('') +
        '<input type="color" class="dcolor" id="dsubcolor" value="' + subColorOf(d) + '"' +
          (d.subColor ? '' : ' disabled') + ' aria-label="Custom register colour"></div>' +
        '<label class="dcheck"><input type="checkbox" id="dsubmatch"' +
          (d.subColor ? '' : ' checked') + '> Match the base colour</label>' +
        '<p class="dnote">Registers sit on their own plate, under their own hands: a contrasting one is ' +
        'what makes a panda or two-tone chrono. Ticked, they follow the base colour.</p></div>';
    }

    html += '<div class="dgroup"><label class="dlabel" for="tfinish">Finish</label>' +
      '<select class="dinput" id="tfinish" data-field="finish">' + optionList(DIAL_FINISHES, d.finish) + '</select></div>';

    var matNotes = dialMaterialNotes(d);
    html += '<div class="dgroup full"><label class="dlabel">Dial material and colour finish</label><div class="dmethods">' +
      '<label class="dmethod"><span>Material</span><select class="dinput" id="tmaterial" data-field="material" aria-label="Dial material">' +
        optionList(DIAL_MATERIALS, dialMaterialId(d)) + '</select></label>' +
      '<label class="dmethod"><span>Colour finish</span><select class="dinput" id="tcolourfinish" data-field="colourFinish" aria-label="Colour finish">' +
        optionList(DIAL_COLOUR_FINISHES, dialColourFinishId(d)) + '</select></label>' +
      '</div><p class="dnote">' + esc(dialMaterialLabel(d)) + ' · ' + esc(dialMaterialPriceLine(d)) + '</p>' +
      (matNotes.length ? '<p class="dnote presetwarn">' + esc(matNotes.join(' ')) + '</p>' : '') + '</div>';

    html += '<div class="dgroup"><label class="dlabel" for="tpattern">Pattern</label>' +
      '<select class="dinput" id="tpattern" data-field="pattern">' + optionList(DIAL_PATTERNS, d.pattern || 'none') + '</select></div>';

    if ((d.pattern || 'none') !== 'none') {
      var spacing = Number(d.patternSpacing) || 4;
      var contrast = Math.round((Number(d.patternDepth) || 0.5) * 100);
      html += '<div class="dgroup full">' +
        '<label class="dlabel" for="dpatspace">Pattern spacing <span class="dval" id="dpatspaceval">' + spacing.toFixed(1) + ' mm</span></label>' +
        '<input class="dinput" id="dpatspace" type="range" min="2" max="9" step="0.5" value="' + spacing + '">' +
        '<label class="dlabel" for="dpatdepth">Engraving contrast <span class="dval" id="dpatdepthval">' + contrast + '%</span></label>' +
        '<input class="dinput" id="dpatdepth" type="range" min="20" max="90" step="5" value="' + contrast + '">' +
        '<p class="dnote">The field is cut to the dial circle and sits under the track, markers and text.</p>' +
        '</div>';
    }

    html += '<div class="dgroup"><label class="dlabel" for="tsector">Sector dial</label>' +
      '<select class="dinput" id="tsector" data-field="sector">' + optionList(DIAL_SECTORS, dialSector(d)) + '</select></div>';
    if (dialSector(d) !== 'none') {
      html += '<div class="dgroup full dchecks"><label class="dcheck">' +
        '<input type="checkbox" id="tsectornumerals" data-field="sectorNumerals"' +
        (dialSectorNumerals(d) ? ' checked' : '') + '> Sector numerals</label>' +
        '<p class="dnote">Two printed circles divide the dial. The crosshair adds a cross in the ' +
        'inner circle. Sector numerals print 12, 3, 6 and 9 in the band between the circles.</p></div>';
    }

    html += '<div class="dgroup"><label class="dlabel" for="tshape">Dial shape</label>' +
      '<select class="dinput" id="tshape" data-field="shape">' +
      optionList([{ v: 'round', label: 'Round' }, { v: 'square', label: 'Square (square cases)' }],
        d.shape || 'round') + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tindices">Indices</label>' +
      '<select class="dinput" id="tindices" data-field="indices">' + optionList(DIAL_INDICES, d.indices) + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tnumerals">Numerals</label>' +
      '<select class="dinput" id="tnumerals" data-field="numerals">' + optionList(DIAL_NUMERALS, d.numerals || 'none') + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tlayout">Number layout</label>' +
      '<select class="dinput" id="tlayout" data-field="layout">' + optionList(DIAL_LAYOUTS, d.layout || 'full') + '</select></div>';

    var visHours = dialVisibleHours(d);
    var visCount = visHours.filter(function (on) { return on; }).length;
    html += '<div class="dgroup full"><label class="dlabel">Hours with a marker ' +
      '<span class="dval" id="thoursval">' + (visCount === 12 ? 'All 12' : visCount + ' of 12') + '</span></label>' +
      '<div class="dhours">' + visHours.map(function (on, i) {
        return '<label class="dhour"><input type="checkbox" data-hour="' + i + '"' +
          (on ? ' checked' : '') + ' aria-label="Hour ' + dialHourLabel(i) + '"><span>' +
          dialHourLabel(i) + '</span></label>';
      }).join('') + '</div>' +
      '<p class="dnote">Unchecked hours keep the minute track but get no marker or numeral.</p></div>';

    var markerSize = dialMarkerSizePct(d);
    var markerSpread = dialMarkerSpread(d);
    html += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="tmarkersize">Marker size <span class="dval" id="tmarkersizeval">' +
      markerSize + '%</span></label>' +
      '<input class="dinput drange" id="tmarkersize" type="range" min="' + DIAL_MARKER_SIZE_MIN +
      '" max="' + DIAL_MARKER_SIZE_MAX + '" step="5" value="' + markerSize + '">' +
      '<label class="dlabel" for="tmarkerspread">Marker spread <span class="dval" id="tmarkerspreadval">' +
      markerSpread.toFixed(1) + ' mm</span></label>' +
      '<input class="dinput drange" id="tmarkerspread" type="range" min="0" max="4" step="0.1" value="' +
      markerSpread + '">' +
      '<p class="dnote">Size scales the batons, dots and triangle. Spread moves the markers and ' +
      'numerals in from the dial edge, in millimetres.</p></div>';

    var idxHeight = dialIndexHeight(d);
    html += '<div class="dgroup"><label class="dlabel" for="tindexheight">Applied index height (mm)</label>' +
      '<input class="dinput" id="tindexheight" type="number" inputmode="decimal" min="' + DIAL_INDEX_HEIGHT_MIN +
      '" max="' + DIAL_INDEX_HEIGHT_MAX + '" step="0.05" value="' + idxHeight.toFixed(2) + '"></div>';
    html += '<p class="dnote full">Used only when the face draws applied markers. It is subtracted ' +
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
    html += '<div class="dgroup full"><label class="dlabel">Extra marker groups ' +
      '<span class="dval">' + groups.length + ' of ' + DIAL_MAX_GROUPS + '</span></label>';
    if (!groups.length) {
      html += '<p class="dnote">None. Add a group to put a triangle, baton or dot at chosen hours ' +
        'over the base markers.</p>';
    }
    groups.forEach(function (g, gi) {
      html += '<div class="dmg">' +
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
    html += '<button class="ghost tiny" id="tmgadd" type="button"' +
      (groups.length >= DIAL_MAX_GROUPS ? ' disabled' : '') + '>Add marker group</button>' +
      '<p class="dnote">Extra groups draw over the base markers and follow the marker size and ' +
      'spread sliders. Uncheck an hour above to remove the base marker there.</p></div>';

    var decos = dialDecorations(d);
    function decoRange(di, prop, label, min, max, step, value, text) {
      var id = 'tdeco' + di + prop;
      return '<label class="dlabel" for="' + id + '">' + label +
        ' <span class="dval" id="' + id + 'val">' + text + '</span></label>' +
        '<input class="dinput drange" id="' + id + '" type="range" min="' + min + '" max="' + max +
        '" step="' + step + '" value="' + value + '" data-deco-num="' + prop + '" data-deco="' + di + '">';
    }
    html += '<div class="dgroup full"><label class="dlabel">Decoration rings, lines and scales ' +
      '<span class="dval">' + decos.length + ' of ' + DIAL_MAX_DECORATIONS + '</span></label>';
    if (!decos.length) {
      html += '<p class="dnote">None. A ring, straight line or radial scale prints in the print ink ' +
        'unless a colour is picked.</p>';
    }
    decos.forEach(function (dc, di) {
      html += '<div class="dmg"><div class="dmghead">' +
        '<select class="dinput" data-deco-field="kind" data-deco="' + di + '" aria-label="Decoration ' + (di + 1) + ' type">' +
        optionList(DIAL_DECORATION_TYPES, dc.kind) + '</select>' +
        '<select class="dinput" data-deco-field="metal" data-deco="' + di + '" aria-label="Decoration ' + (di + 1) + ' colour">' +
        metalOptions(dc.metal, 'Match print ink') + '</select>' +
        '<button class="ghost tiny" type="button" data-deco-remove="' + di + '" title="Remove this decoration">Remove</button>' +
        '</div>';
      if (dc.kind === 'ring') {
        html += decoRange(di, 'dia', 'Diameter', 4, 26, 0.5, dc.dia, dc.dia.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm');
      } else if (dc.kind === 'line') {
        html += decoRange(di, 'len', 'Length', 1, 16, 0.5, dc.len, dc.len.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm') +
          decoRange(di, 'dist', 'Distance from centre', 1, 12, 0.5, dc.dist, dc.dist.toFixed(1) + ' mm') +
          decoRange(di, 'angle', 'Angle', 0, 355, 5, dc.angle, Math.round(dc.angle) + '°');
      } else {
        html += decoRange(di, 'dia', 'Scale diameter', 8, 26, 0.5, dc.dia, dc.dia.toFixed(1) + ' mm') +
          decoRange(di, 'thickness', 'Thickness', 0.1, 1.5, 0.05, dc.thickness, dc.thickness.toFixed(2) + ' mm');
      }
      html += '</div>';
    });
    html += '<button class="ghost tiny" id="tdecadd" type="button"' +
      (decos.length >= DIAL_MAX_DECORATIONS ? ' disabled' : '') + '>Add decoration</button>' +
      '<p class="dnote">Rings sit at the dial centre. Lines sit at a distance from the centre ' +
      'and turn from 12 o\'clock: 0° is 12, 90° is 3, 180° is 6 and 270° is 9. Scales print a ' +
      'tick circle with numbers inside it; the telemeter scale uses kilometres.</p></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tmetal">Index colour</label>' +
      '<select class="dinput" id="tmetal" data-field="metal">' + optionList(DIAL_METALS, d.metal) + '</select></div>';

    html += '<div class="dgroup"><label class="dlabel" for="tlume">Lume</label>' +
      '<select class="dinput" id="tlume" data-field="lume">' + optionList(DIAL_LUME, d.lume) + '</select></div>';

    var textRows = dialTextLines(d);
    var textAliases = { '12': false, '6': false };
    var lineInkOptions = [{ v: '', label: 'Follow print ink' }].concat(DIAL_PRINT_INKS);
    var lineFontOptions = function (current) {
      var list = optionList(DIAL_FONTS, current);
      if (current !== 'sans' && current !== 'serif') {
        list = '<option value="' + esc(current) + '" selected>' + esc(current) + '</option>' + list;
      }
      return list;
    };
    html += '<div class="dgroup full"><label class="dlabel">Text lines</label>' +
      '<div class="dtextlines">' + textRows.map(function (line, li) {
        var alias = '';
        var aliasId = '';
        if (!textAliases[line.pos]) {
          aliasId = line.pos === '12' ? ' id="tbrand"' : ' id="tsub"';
          alias = line.pos === '12' ? ' data-field="brand"' : ' data-field="sub"';
          textAliases[line.pos] = true;
        }
        return '<div class="dtextline" data-line-row="' + li + '">' +
          '<label class="dmethod"><span>Position</span><select class="dinput" data-line="' + li +
            '" data-line-field="pos" aria-label="Text line ' + (li + 1) + ' position">' +
            optionList(DIAL_TEXT_POSITIONS, line.pos) + '</select></label>' +
          '<label class="dmethod"><span>Text</span><input class="dinput" data-line="' + li +
            '" data-line-field="text"' + alias + aliasId + ' maxlength="30" value="' + esc(line.text) + '"></label>' +
          '<label class="dmethod"><span>Font</span><select class="dinput" data-line="' + li +
            '" data-line-field="font" aria-label="Text line ' + (li + 1) + ' font">' +
            lineFontOptions(line.font) + '</select></label>' +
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
      '<button class="ghost tiny" id="tlineadd12" type="button"' +
        (textRows.length >= DIAL_TEXT_LINES_MAX ? ' disabled' : '') + '>Add line at 12</button>' +
      '<button class="ghost tiny" id="tlineadd6" type="button"' +
        (textRows.length >= DIAL_TEXT_LINES_MAX ? ' disabled' : '') + '>Add line at 6</button></div>' +
      '<p class="dnote">Each line has its own font, size, colour, gap below and bold or italic. ' +
      'Lines stack down from the 12 and 6 anchors. Empty lines are not printed.</p></div>';

    html += '<div class="dgroup full dchecks"><label class="dcheck">' +
      '<input type="checkbox" data-field="curvedText"' + (d.curvedText ? ' checked' : '') + '> ' +
      'Curve text along the dial</label>' +
      '<p class="dnote">Letters follow the top and bottom arcs instead of straight lines at 12 and 6.</p></div>';

    html += '<div class="dgroup full"><label class="dlabel" for="textrawindow">Extra complication window</label>' +
      '<select class="dinput" id="textrawindow" data-field="extraWindow">' +
      optionList(DIAL_EXTRA_WINDOWS, dialExtraWindow(d)) + '</select>' +
      '<p class="dnote">Sits at 6 o\'clock and takes the hour marker there. The layout check warns ' +
      'when the date window or a register also sits at 6.</p></div>';

    if (mv.date === 'date3' && d.dateHidden !== true) {
      var windowAt6 = !dialHasRegisterAt(mv.subdials, 180);
      var dateChoices = [{ v: '3', label: "3 o'clock" }];
      if (windowAt6) dateChoices.push({ v: '6', label: "6 o'clock · overlay" });
      html += '<div class="dgroup"><label class="dlabel" for="tdatepos">Date window at</label>' +
        '<select class="dinput" id="tdatepos" data-field="datePos">' +
        optionList(dateChoices, windowAt6 ? (d.datePos || '3') : '3') +
        '</select>' +
        (windowAt6 ? '' : '<p class="dnote">A register sits at 6, so the window stays at 3.</p>') +
        '</div>';
    }

    var ma = dialImageValid(d.markerArt) ? d.markerArt : null;
    html += '<div class="dgroup full dlogo dmarkerart"><label class="dlabel">Marker artwork (hour indices)</label>' +
      '<div class="dlogorow"><label class="dfile">' + (ma ? 'Replace marker artwork' : 'Upload marker artwork') +
      '<input type="file" id="dmarkerartinput" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (ma ? '<span class="dlogoname" title="' + esc(ma.name) + '">' + esc(ma.name) + '</span>' +
        '<button class="ghost tiny" id="dmarkerartremove" type="button">Remove</button>'
        : '<span class="dlogohint">SVG, PNG or JPG · max 800 KB</span>') +
      '</div>';
    if (ma) {
      html += '<div class="dlogoedit"><div class="dlogopreview"><img src="' + esc(ma.data) + '" alt="Marker artwork"></div>' +
        '<div class="dlogofields">' +
        '<label class="dcheck"><input type="checkbox" id="dmarkerartturn"' +
        (dialMarkerArtTurn(d) ? ' checked' : '') + '> Turn with the hour</label>' +
        '<p class="dnote">Drawn at every visible hour marker in place of the baton or dot. ' +
        'Marker size and spread set its size and position. Uncheck to keep it upright.</p></div></div>';
    }
    html += '</div>';

    var lg = d.logo;
    html += '<div class="dgroup full dlogo"><label class="dlabel">Logo</label>' +
      '<div class="dlogorow"><label class="dfile">' + (lg ? 'Replace logo' : 'Upload logo') +
      '<input type="file" id="dlogoinput" accept="image/svg+xml,image/png,image/jpeg,image/webp"></label>' +
      (lg ? '<span class="dlogoname" title="' + esc(lg.name) + '">' + esc(lg.name) + '</span>' +
        '<button class="ghost tiny" id="dlogoremove" type="button">Remove</button>'
        : '<span class="dlogohint">SVG, PNG or JPG · max 800 KB</span>') +
      '</div>';
    if (lg) {
      var logoTight = mv.subdials === '6912';
      var capPart = customDialPart(d, mv, null, openingValue());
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
        '<label class="dlabel" for="dlgopos">Placement</label><select class="dinput" id="dlgopos">' +
        optionList(posOptions, dialLogoPlacement(lg.pos, mv.subdials)) + '</select>' +
        (logoTight ? '<p class="dnote">A 6-9-12 face keeps its top and bottom for the printed text, ' +
          'so the logo sits at the centre, held to ' + logoCap.toFixed(1) + ' mm so it stays clear of ' +
          'the registers.</p>'
          : logoAtCentre && logoCap < 14 ? '<p class="dnote">At the centre the registers leave ' +
            logoCap.toFixed(1) + ' mm, so the width stops there.</p>' : '') +
        '<label class="dlabel" for="dlgosize">Width <span class="dval" id="dlgosizeval">' + logoW.toFixed(1) + ' mm</span></label>' +
        '<input class="dinput" id="dlgosize" type="range" min="3" max="' + logoCap.toFixed(1) +
        '" step="0.5" value="' + logoW.toFixed(1) + '">' +
        (lg.pos === 'custom' ?
          '<label class="dlabel">Offset X / Y (mm)</label><div class="dpair">' +
          '<input class="dinput" id="dlgox" type="range" min="-13" max="13" step="0.5" value="' + Number(lg.x || 0) + '">' +
          '<input class="dinput" id="dlgoy" type="range" min="-13" max="13" step="0.5" value="' + Number(lg.y || 0) + '"></div>'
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
      var l2part = customDialPart(d, mv, null, openingValue());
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

    var fc = d.face;
    html += '<div class="dgroup full dlogo"><label class="dlabel">Dial face image ' +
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
      html += '<div class="dlogoedit"><div class="dlogopreview"><img src="' + esc(fc.data) + '" alt="Dial face"></div>' +
        '<div class="dlogofields">' +
        '<label class="dlabel" for="dfacezoom">Zoom <span class="dval" id="dfacezoomval">' + Math.round(faceZoom(fc.zoom) * 100) + '%</span></label>' +
        '<input class="dinput" id="dfacezoom" type="range" min="25" max="300" step="5" value="' +
          Math.round(faceZoom(fc.zoom) * 100) + '">' +
        '<label class="dlabel" for="dfacex">Shift X <span class="dval" id="dfacexval">' + facePct(fx) + '</span></label>' +
        '<input class="dinput" id="dfacex" type="range" min="' + (-fslack) + '" max="' + fslack +
          '" step="1" value="' + fx + '"' + (fslack ? '' : ' disabled') + '>' +
        '<label class="dlabel" for="dfacey">Shift Y <span class="dval" id="dfaceyval">' + facePct(fy) + '</span></label>' +
        '<input class="dinput" id="dfacey" type="range" min="' + (-fslack) + '" max="' + fslack +
          '" step="1" value="' + fy + '"' + (fslack ? '' : ' disabled') + '>' +
        '<button class="ghost tiny" id="dfacereset" type="button">Reset framing</button>' +
        '<p class="dnote">Scaled to the dial and cropped to the circle, then printed under the ' +
        'indices, track and text. Zoom above 100% for headroom, then shift to choose the crop: the ' +
        'print always covers the circle. Zoom below 100% to print it smaller, centred, with the base ' +
        'colour around it; the pattern is switched off while an image is set.</p></div></div>';
    }
    html += '</div>';

    html += '<div class="dgroup full dchecks">' +
      '<label class="dcheck"><input type="checkbox" data-field="track"' + (d.track ? ' checked' : '') + '> Minute track</label>';
    if (mv.gmt) {
      html += '<label class="dcheck"><input type="checkbox" data-field="gmtTrack"' + (d.gmtTrack ? ' checked' : '') + '> 24-hour track</label>';
    }
    if (mv.date !== 'none') {
      html += '<label class="dcheck"><input type="checkbox" data-field="dateHidden"' +
        (d.dateHidden ? ' checked' : '') + '> Hide date window</label>';
    }
    html += '</div>';

    var tStyle = dialTrackStyle(d);
    var tTicks = dialTrackTicks(d);
    var tSize = dialTrackSizePct(d);
    html += '<div class="dgroup full"><label class="dlabel" for="ttrackstyle">Minute track style</label>' +
      '<select class="dinput" id="ttrackstyle" data-field="trackStyle">' + optionList(DIAL_TRACK_STYLES, tStyle) + '</select></div>';
    var trackInset = dialTrackInset(d);
    html += '<div class="dgroup full dfonttune">' +
      '<label class="dlabel" for="ttracksize">Track size <span class="dval" id="ttracksizeval">' +
      tSize + '%</span></label>' +
      '<input class="dinput drange" id="ttracksize" type="range" min="50" max="200" step="5" value="' + tSize + '">' +
      (tStyle === 'subminute' ? '<label class="dlabel" for="ttrackticks">Ticks per minute ' +
        '<span class="dval" id="ttrackticksval">' + tTicks + '</span></label>' +
        '<input class="dinput drange" id="ttrackticks" type="range" min="1" max="4" step="1" value="' +
        tTicks + '">' : '') +
      '<label class="dlabel" for="ttrackinset">Track inset ' +
      '<span class="dval" id="ttrackinsetval">' + trackInset.toFixed(2) + ' mm</span></label>' +
      '<input class="dinput drange" id="ttrackinset" type="range" min="0.5" max="5" step="0.05" value="' +
      trackInset + '"><p class="dnote">Line ticks, dots or sub-minute ticks all sit at the rim. ' +
      'Track inset moves them in from the dial edge, and a square wave rail keeps its own place.</p></div>';

    var skipHours = dialSkipTickHours(d);
    var skipCount = skipHours.length;
    html += '<div class="dgroup full"><label class="dlabel">Hours with no minute-track tick ' +
      '<span class="dval" id="ttickhoursval">' +
      (skipCount === 0 ? 'None' : skipCount === 12 ? 'All 12' : skipCount + ' of 12') + '</span></label>' +
      '<div class="dhours">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) {
        var off = skipHours.indexOf(i) !== -1;
        return '<label class="dhour"><input type="checkbox" data-tick-hour="' + i + '"' +
          (off ? ' checked' : '') + ' aria-label="No minute-track tick at hour ' + dialHourLabel(i) +
          '"><span>' + dialHourLabel(i) + '</span></label>';
      }).join('') + '</div>' +
      '<p class="dnote">A tick is left off only at checked hours. Markers and numerals stay.</p></div>';

    el.controls.innerHTML = html;
  }

  /* ---------------- events ---------------- */

  el.controls.addEventListener('change', function (e) {
    if (e.target.id === 'dlogoinput') handleLogoFile(e.target.files && e.target.files[0]);
    if (e.target.id === 'dlogo2input') handleLogo2File(e.target.files && e.target.files[0]);
    if (e.target.id === 'dmarkerartinput') handleMarkerArtFile(e.target.files && e.target.files[0]);
    if (e.target.id === 'dmarkerartturn' && t.draft) {
      remember();
      t.draft.markerArtTurn = !!e.target.checked;
      updatePreview();
      return;
    }
    if (e.target.id === 'dfaceinput') handleFaceFile(e.target.files && e.target.files[0]);
    if (e.target.getAttribute && e.target.getAttribute('data-tick-hour') != null && t.draft) {
      var tickHour = Number(e.target.getAttribute('data-tick-hour'));
      var skipList = dialSkipTickHours(t.draft);
      var skipAt = skipList.indexOf(tickHour);
      if (e.target.checked && skipAt < 0) skipList.push(tickHour);
      if (!e.target.checked && skipAt >= 0) skipList.splice(skipAt, 1);
      skipList.sort(function (a, b) { return a - b; });
      remember();
      t.draft.skipTickHours = skipList.length ? skipList : null;
      var tval = document.getElementById('ttickhoursval');
      if (tval) tval.textContent = skipList.length === 0 ? 'None' :
        skipList.length === 12 ? 'All 12' : skipList.length + ' of 12';
      updatePreview();
      return;
    }
    if (e.target.getAttribute && e.target.getAttribute('data-hour') != null && t.draft) {
      var hourIndex = Number(e.target.getAttribute('data-hour'));
      var shownHours = dialVisibleHours(t.draft);
      shownHours[hourIndex] = e.target.checked;
      var hourList = [];
      for (var hi = 0; hi < 12; hi++) if (shownHours[hi]) hourList.push(hi);
      remember();
      t.draft.visibleHours = hourList.length === 12 ? null : hourList;
      var hval = document.getElementById('thoursval');
      if (hval) hval.textContent = hourList.length === 12 ? 'All 12' : hourList.length + ' of 12';
      updatePreview();
      return;
    }
    var mgHour = e.target.getAttribute && e.target.getAttribute('data-mg-hour');
    if (mgHour != null && t.draft) {
      var mgParts = String(mgHour).split(':');
      var mgIndex = Number(mgParts[0]), mgH = Number(mgParts[1]);
      var mgList = JSON.parse(JSON.stringify(dialMarkerGroups(t.draft)));
      if (!mgList[mgIndex]) return;
      var mgPos = mgList[mgIndex].hours.indexOf(mgH);
      if (e.target.checked && mgPos < 0) mgList[mgIndex].hours.push(mgH);
      if (!e.target.checked && mgPos >= 0) mgList[mgIndex].hours.splice(mgPos, 1);
      mgList[mgIndex].hours.sort(function (a, b) { return a - b; });
      remember();
      t.draft.markerGroups = mgList;
      updatePreview();
      return;
    }
    var mgField = e.target.getAttribute && e.target.getAttribute('data-mg-field');
    if (mgField && t.draft) {
      var mgI = Number(e.target.getAttribute('data-mg'));
      var mgs = JSON.parse(JSON.stringify(dialMarkerGroups(t.draft)));
      if (!mgs[mgI]) return;
      remember();
      if (mgField === 'type') mgs[mgI].type = e.target.value;
      else mgs[mgI].metal = dialInkHex(e.target.value);
      t.draft.markerGroups = mgs;
      updatePreview();
      return;
    }
    var decoField = e.target.getAttribute && e.target.getAttribute('data-deco-field');
    if (decoField && t.draft) {
      var decoI = Number(e.target.getAttribute('data-deco'));
      var decosDraft = JSON.parse(JSON.stringify(dialDecorations(t.draft)));
      if (!decosDraft[decoI]) return;
      remember();
      if (decoField === 'kind') {
        decosDraft[decoI].kind = e.target.value;
        t.draft.decorations = decosDraft;
        renderControls();
        updatePreview();
        refocus('[data-deco-field="kind"][data-deco="' + decoI + '"]');
        return;
      }
      decosDraft[decoI].metal = dialInkHex(e.target.value);
      t.draft.decorations = decosDraft;
      updatePreview();
      return;
    }
    if (e.target.id === 'tindexheight' && t.draft) {
      t.draft.indexHeight = dialIndexHeight(t.draft);
      e.target.value = t.draft.indexHeight.toFixed(2);
      return;
    }
    if (e.target.id === 'thole' && t.draft) {
      var hfit = DIAL_FIT[movement().family] || {};
      var shownHole = t.draft.centreHole == null ? hfit.hole : t.draft.centreHole;
      e.target.value = shownHole == null ? '' : Number(shownHole).toFixed(2);
      return;
    }
    if (e.target.id === 'tmovement') {
      remember();
      t.movementId = e.target.value;
      var mv = movement();
      /* The new movement re-cuts the same design: colours, finish, markers, text, logo and
       * image stay, while the date window, registers and GMT track follow the movement. */
      t.draft = dialDesignForMovement(t.draft);
      renderControls();
      updatePreview();
      toast('Re-cut for ' + mv.name + ' — your colours and layout stay.');
      return;
    }
    if (e.target.id === 'topening') {
      var n = parseFloat(e.target.value);
      if (isFinite(n) && n >= 10 && n <= 60) {
        if (n !== openingValue()) { remember(); t.opening = n; }
      } else e.target.value = openingValue().toFixed(1);
      updatePreview();
      return;
    }
    if (e.target.id === 'tcutdia' && t.draft) {
      remember('cut:dia');
      t.draft.customDia = dialCustomDia(e.target.value);
      e.target.value = t.draft.customDia == null ? '' : t.draft.customDia.toFixed(1);
      updatePreview();
      return;
    }
    if (e.target.id === 'tcutshape' && t.draft) {
      remember('cut:shape');
      t.draft.customShape = dialCustomShape(e.target.value);
      updatePreview();
      return;
    }
    if (e.target.id === 'dsubmatch') {
      if (!t.draft) return;
      remember();
      t.draft.subColor = e.target.checked ? null : dialShade(t.draft.color, -0.07);
      syncSubColorUI();
      updatePreview();
      return;
    }
    if (e.target.id === 'dinkmatch') {
      if (!t.draft) return;
      remember();
      t.draft.ink = e.target.checked ? null : (t.draft.metal || '#dfe6ee');
      syncInkUI();
      updatePreview();
      return;
    }
    if (e.target.id === 'dseed') {
      remember();
      var pick = CATALOG.dials.filter(function (p) { return p.id === e.target.value; })[0] || null;
      t.seedId = pick ? pick.id : '';
      t.draft = seedDesign(pick);
      renderControls();
      updatePreview();
      return;
    }
  });

  el.controls.addEventListener('input', function (e) {
    if (!t.draft) return;
    var lineField = e.target.getAttribute && e.target.getAttribute('data-line-field');
    if (lineField && t.draft) {
      var lineIndex = Number(e.target.getAttribute('data-line'));
      var lineList = JSON.parse(JSON.stringify(dialTextLines(t.draft)));
      if (!lineList[lineIndex]) return;
      remember('textline:' + lineIndex + ':' + lineField);
      var lineVal = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (lineField === 'text') lineList[lineIndex].text = String(lineVal || '').replace(/\s+/g, ' ').slice(0, 30);
      else if (lineField === 'pos') lineList[lineIndex].pos = lineVal === '6' ? '6' : '12';
      else if (lineField === 'font') lineList[lineIndex].font = String(lineVal || 'sans');
      else if (lineField === 'size') lineList[lineIndex].size = dialSizeValue(lineVal);
      else if (lineField === 'ink') lineList[lineIndex].ink = dialInkHex(lineVal);
      else if (lineField === 'spacing') lineList[lineIndex].spacing = dialTextSpacing(lineVal);
      else if (lineField === 'bold' || lineField === 'italic') lineList[lineIndex][lineField] = !!lineVal;
      t.draft.textLines = lineList;
      dialTextSyncLegacy(t.draft);
      updatePreview();
      return;
    }
    var elMethod = e.target.getAttribute && e.target.getAttribute('data-element-method');
    if (elMethod && t.draft) {
      remember();
      var savedMethods = dialSavedElementMethods(t.draft.elementMethods);
      savedMethods[elMethod] = e.target.value;
      t.draft.elementMethods = dialSavedElementMethods(savedMethods);
      updatePreview();
      return;
    }
    if (e.target.id === 'thole') {
      remember('hole');
      t.draft.centreHole = dialHoleValue(e.target.value);
      var thn = document.getElementById('tholenote');
      if (thn) thn.textContent = dialHoleNote(movement(), t.draft);
      var thb = document.getElementById('tholeuse');
      if (thb) thb.disabled = t.draft.centreHole == null;
      updatePreview();
      return;
    }
    if (e.target.id === 'tcutdia') {
      remember('cut:dia');
      t.draft.customDia = dialCustomDia(e.target.value);
      updatePreview();
      return;
    }
    var decoNum = e.target.getAttribute && e.target.getAttribute('data-deco-num');
    if (decoNum && t.draft) {
      var tdI = Number(e.target.getAttribute('data-deco'));
      var tdList = JSON.parse(JSON.stringify(dialDecorations(t.draft)));
      if (!tdList[tdI]) return;
      remember('deco:' + tdI + ':' + decoNum);
      tdList[tdI][decoNum] = parseFloat(e.target.value) || 0;
      t.draft.decorations = tdList;
      var tdVal = dialDecorations({ decorations: [tdList[tdI]] })[0];
      var tdSpan = document.getElementById('tdeco' + tdI + decoNum + 'val');
      if (tdSpan && tdVal) {
        tdSpan.textContent = decoNum === 'thickness' ? tdVal.thickness.toFixed(2) + ' mm'
          : decoNum === 'angle' ? Math.round(tdVal.angle) + '°' : tdVal[decoNum].toFixed(1) + ' mm';
      }
      updatePreview();
      return;
    }
    if (e.target.id === 'tindexheight') {
      remember('index:height');
      t.draft.indexHeight = dialIndexHeight({ indexHeight: parseFloat(e.target.value) });
      updatePreview();
      return;
    }
    if (e.target.id === 'tmarkersize') {
      remember('marker:size');
      t.draft.markerSize = dialMarkerSizePct({ markerSize: parseFloat(e.target.value) });
      var tmsv = document.getElementById('tmarkersizeval');
      if (tmsv) tmsv.textContent = t.draft.markerSize + '%';
      updatePreview();
      return;
    }
    if (e.target.id === 'tmarkerspread') {
      remember('marker:spread');
      t.draft.markerSpread = dialMarkerSpread({ markerSpread: parseFloat(e.target.value) });
      var tmpv = document.getElementById('tmarkerspreadval');
      if (tmpv) tmpv.textContent = t.draft.markerSpread.toFixed(1) + ' mm';
      updatePreview();
      return;
    }
    if (e.target.id === 'ttracksize') {
      remember('track:size');
      t.draft.trackSize = dialTrackSizePct({ trackSize: parseFloat(e.target.value) });
      var ttsv = document.getElementById('ttracksizeval');
      if (ttsv) ttsv.textContent = t.draft.trackSize + '%';
      updatePreview();
      return;
    }
    if (e.target.id === 'ttrackticks') {
      remember('track:ticks');
      t.draft.trackTicks = dialTrackTicks({ trackTicks: parseFloat(e.target.value) });
      var tttv = document.getElementById('ttrackticksval');
      if (tttv) tttv.textContent = String(t.draft.trackTicks);
      updatePreview();
      return;
    }
    if (e.target.id === 'ttrackinset') {
      remember('track:inset');
      t.draft.trackInset = dialTrackInset({ trackInset: parseFloat(e.target.value) });
      var ttiv = document.getElementById('ttrackinsetval');
      if (ttiv) ttiv.textContent = t.draft.trackInset.toFixed(2) + ' mm';
      updatePreview();
      return;
    }
    if (e.target.id === 'dlgosize' && t.draft.logo) {
      remember('logo:size');
      t.draft.logo.size = parseFloat(e.target.value) || 6;
      var lv = document.getElementById('dlgosizeval');
      if (lv) lv.textContent = t.draft.logo.size.toFixed(1) + ' mm';
      updatePreview();
      return;
    }
    if (e.target.id === 'dlogo2size' && t.draft.logo2) {
      remember('logo2:size');
      t.draft.logo2.size = parseFloat(e.target.value) || 4;
      var l2v = document.getElementById('dlogo2sizeval');
      if (l2v) l2v.textContent = t.draft.logo2.size.toFixed(1) + ' mm';
      updatePreview();
      return;
    }
    if (e.target.id === 'dlgox' && t.draft.logo) {
      remember('logo:x');
      t.draft.logo.x = parseFloat(e.target.value) || 0;
      updatePreview();
      return;
    }
    if (e.target.id === 'dlgoy' && t.draft.logo) {
      remember('logo:y');
      t.draft.logo.y = parseFloat(e.target.value) || 0;
      updatePreview();
      return;
    }
    if (e.target.id === 'dlgopos' && t.draft.logo) {
      remember();
      t.draft.logo.pos = e.target.value;
      renderControls();
      updatePreview();
      return;
    }
    if (e.target.id === 'dfacezoom' && t.draft.face) {
      remember('face:zoom');
      t.draft.face.zoom = (parseFloat(e.target.value) || 100) / 100;
      syncFaceFrame();
      updatePreview();
      return;
    }
    if (e.target.id === 'dfacex' && t.draft.face) {
      remember('face:x');
      t.draft.face.x = faceClamp(e.target.value, faceSlack(t.draft.face.zoom));
      var fxv = document.getElementById('dfacexval');
      if (fxv) fxv.textContent = facePct(t.draft.face.x);
      updatePreview();
      return;
    }
    if (e.target.id === 'dfacey' && t.draft.face) {
      remember('face:y');
      t.draft.face.y = faceClamp(e.target.value, faceSlack(t.draft.face.zoom));
      var fyv = document.getElementById('dfaceyval');
      if (fyv) fyv.textContent = facePct(t.draft.face.y);
      updatePreview();
      return;
    }
    if (e.target.id === 'dsubcolor') {
      remember('sub:color');
      t.draft.subColor = e.target.value;
      syncSubColorUI();
      updatePreview();
      return;
    }
    if (e.target.id === 'dinkcolor') {
      remember('ink:color');
      t.draft.ink = e.target.value;
      syncInkUI();
      updatePreview();
      return;
    }
    if (e.target.id === 'dpatspace') {
      remember('pattern:space');
      t.draft.patternSpacing = parseFloat(e.target.value) || 4;
      var sv = document.getElementById('dpatspaceval');
      if (sv) sv.textContent = t.draft.patternSpacing.toFixed(1) + ' mm';
      updatePreview();
      return;
    }
    if (e.target.id === 'dpatdepth') {
      remember('pattern:depth');
      t.draft.patternDepth = (parseFloat(e.target.value) || 50) / 100;
      var dv = document.getElementById('dpatdepthval');
      if (dv) dv.textContent = Math.round(t.draft.patternDepth * 100) + '%';
      updatePreview();
      return;
    }
    if (e.target.id === 'dnumsize') {
      remember('number:size');
      t.draft.numberSize = dialSizeValue(e.target.value);
      var nsv = document.getElementById('dnumsizeval');
      if (nsv) nsv.textContent = t.draft.numberSize + '%';
      updatePreview();
      return;
    }
    if (e.target.id === 'dtextsize') {
      remember('text:size');
      t.draft.textSize = dialSizeValue(e.target.value);
      if (Array.isArray(t.draft.textLines)) {
        var sizedLines = JSON.parse(JSON.stringify(dialTextLines(t.draft)));
        sizedLines.forEach(function (ln) { ln.size = t.draft.textSize; });
        t.draft.textLines = sizedLines;
      }
      var tsv = document.getElementById('dtextsizeval');
      if (tsv) tsv.textContent = t.draft.textSize + '%';
      updatePreview();
      return;
    }
    var f = e.target.getAttribute && e.target.getAttribute('data-field');
    if (!f) return;
    var fieldKey = e.target.tagName === 'SELECT' || e.target.type === 'checkbox' ? null : 'field:' + f;
    remember(fieldKey);
    if (f === 'artMetal') t.draft.artMetal = e.target.value || null;
    else t.draft[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (f === 'font' && Array.isArray(t.draft.textLines)) {
      var fontLines = JSON.parse(JSON.stringify(dialTextLines(t.draft)));
      fontLines.forEach(function (ln) { ln.font = t.draft.font; });
      t.draft.textLines = fontLines;
    }
    if (f === 'pattern') {
      renderControls();
      updatePreview();
      refocus('#tpattern');
      return;
    }
    if (f === 'maker' || f === 'indices' || f === 'trackStyle' || f === 'material' || f === 'colourFinish' || f === 'sector') {
      renderControls();
      updatePreview();
      refocus(f === 'trackStyle' ? '#ttrackstyle' : f === 'material' ? '#tmaterial' :
        f === 'colourFinish' ? '#tcolourfinish' : '#t' + f);
      return;
    }
    if (f === 'color') {
      t.draft.colorRef = null;
      syncColorUI();
    }
    if (f === 'metal') syncInkUI();
    updatePreview();
  });

  el.controls.addEventListener('click', function (e) {
    if (e.target.closest('#dfacereset')) {
      if (t.draft && t.draft.face) {
        var wasFramed = faceZoom(t.draft.face.zoom) !== 1 || Number(t.draft.face.x) !== 0 || Number(t.draft.face.y) !== 0;
        if (wasFramed) remember();
        t.draft.face.zoom = 1;
        t.draft.face.x = 0;
        t.draft.face.y = 0;
      }
      renderControls();
      updatePreview();
      return;
    }
    if (e.target.closest('#dfaceremove')) {
      if (t.draft && t.draft.face) { remember(); t.draft.face = null; }
      renderControls();
      updatePreview();
      toast('Dial image removed.');
      return;
    }
    if (e.target.closest('#dlogoremove')) {
      if (t.draft && t.draft.logo) { remember(); t.draft.logo = null; }
      renderControls();
      updatePreview();
      toast('Logo removed.');
      return;
    }
    if (e.target.closest('#dlogo2remove')) {
      if (t.draft && t.draft.logo2) { remember(); t.draft.logo2 = null; }
      renderControls();
      updatePreview();
      toast('Lower logo removed.');
      return;
    }
    if (e.target.closest('#dmarkerartremove')) {
      if (t.draft && t.draft.markerArt) { remember(); t.draft.markerArt = null; }
      renderControls();
      updatePreview();
      toast('Marker artwork removed.');
      return;
    }
    var layerUp = e.target.closest('[data-layer-up]');
    if (layerUp && t.draft) {
      var upId = layerUp.getAttribute('data-layer-up');
      var beforeUp = JSON.stringify(dialPrintLayers(t.draft));
      var movedUp = dialLayerMoved(t.draft, upId, -1);
      if (JSON.stringify(movedUp) === beforeUp) return;
      remember();
      t.draft.printLayers = movedUp;
      renderControls();
      updatePreview();
      refocus('[data-layer-row="' + upId + '"] button:not([disabled])');
      return;
    }
    var layerDown = e.target.closest('[data-layer-down]');
    if (layerDown && t.draft) {
      var downId = layerDown.getAttribute('data-layer-down');
      var beforeDown = JSON.stringify(dialPrintLayers(t.draft));
      var movedDown = dialLayerMoved(t.draft, downId, 1);
      if (JSON.stringify(movedDown) === beforeDown) return;
      remember();
      t.draft.printLayers = movedDown;
      renderControls();
      updatePreview();
      refocus('[data-layer-row="' + downId + '"] button:not([disabled])');
      return;
    }
    if (e.target.closest('#tpresetsave') && t.draft) {
      var nameBox = document.getElementById('tpresetname');
      var result = dialSavePreset(t.presets, t.draft, nameBox && nameBox.value, newPresetId());
      if (!result.saved) {
        toast('The preset list holds ' + DIAL_PRESETS_MAX + ' — remove one first.');
        return;
      }
      t.presets = result.presets;
      saveNow();
      renderControls();
      toast('Look saved as ' + result.name + '.');
      return;
    }
    if (e.target.closest('#tpresetapply') && t.draft) {
      var pickBox = document.getElementById('tpresetpick');
      var pickId = pickBox ? pickBox.value : '';
      var chosen = (t.presets || []).filter(function (p) { return p.id === pickId; })[0];
      if (!chosen) return;
      remember('look preset');
      dialApplyLook(t.draft, chosen.look);
      renderControls();
      updatePreview();
      toast('Applied ' + chosen.name + '.');
      return;
    }
    if (e.target.closest('#tpresetremove')) {
      var rmBox = document.getElementById('tpresetpick');
      var rmId = rmBox ? rmBox.value : '';
      var before = (t.presets || []).filter(function (p) { return p.id !== rmId; });
      if (before.length === (t.presets || []).length) return;
      t.presets = before;
      saveNow();
      renderControls();
      toast('Preset removed.');
      return;
    }
    if (e.target.closest('#tholeuse') && t.draft) {
      if (t.draft.centreHole == null) return;
      remember('hole');
      t.draft.centreHole = null;
      renderControls();
      updatePreview();
      refocus('#thole');
      return;
    }
    if (e.target.closest('#tcutauto') && t.draft) {
      if (t.draft.customDia == null && t.draft.customShape == null) return;
      remember('cut:auto');
      t.draft.customDia = null;
      t.draft.customShape = null;
      renderControls();
      updatePreview();
      refocus('#tcutdia');
      return;
    }
    var quickBtn = e.target.closest('[data-dial-preset]');
    if (quickBtn && t.draft) {
      var pk = quickBtn.getAttribute('data-dial-preset');
      remember('preset');
      if (pk === 'blank') {
        t.draft.indices = 'none';
        t.draft.numerals = 'none';
        t.draft.track = false;
      } else {
        t.draft.indices = 'printed';
        t.draft.numerals = 'none';
        t.draft.layout = 'full';
        t.draft.track = pk === 'minutes';
      }
      renderControls();
      updatePreview();
      return;
    }
    var lineAdd = e.target.closest('#tlineadd12') || e.target.closest('#tlineadd6');
    if (lineAdd && t.draft) {
      var lineAddPos = lineAdd.id === 'tlineadd6' ? '6' : '12';
      var addLines = JSON.parse(JSON.stringify(dialTextLines(t.draft)));
      if (addLines.length >= DIAL_TEXT_LINES_MAX) return;
      remember();
      addLines.push(dialTextLine({ pos: lineAddPos, text: 'NEW TEXT', font: t.draft.font || 'sans',
        size: dialSizeValue(t.draft.textSize), spacing: DIAL_TEXT_SPACING }));
      t.draft.textLines = addLines;
      dialTextSyncLegacy(t.draft);
      renderControls();
      updatePreview();
      refocus('#' + lineAdd.id);
      return;
    }
    var lineRemove = e.target.closest('[data-line-remove]');
    if (lineRemove && t.draft) {
      var removeLineI = Number(lineRemove.getAttribute('data-line-remove'));
      var keepLines = JSON.parse(JSON.stringify(dialTextLines(t.draft)));
      if (!keepLines[removeLineI]) return;
      remember();
      keepLines.splice(removeLineI, 1);
      t.draft.textLines = keepLines;
      dialTextSyncLegacy(t.draft);
      renderControls();
      updatePreview();
      refocus('#tlineadd12');
      return;
    }
    if (e.target.closest('#tmgadd') && t.draft) {
      var addGroups = JSON.parse(JSON.stringify(dialMarkerGroups(t.draft)));
      if (addGroups.length >= DIAL_MAX_GROUPS) return;
      remember();
      addGroups.push({ type: 'triangle', metal: null, hours: [0] });
      t.draft.markerGroups = addGroups;
      renderControls();
      updatePreview();
      refocus('#tmgadd');
      return;
    }
    var mgRemove = e.target.closest('[data-mg-remove]');
    if (mgRemove && t.draft) {
      var rmI = Number(mgRemove.getAttribute('data-mg-remove'));
      var keepGroups = JSON.parse(JSON.stringify(dialMarkerGroups(t.draft)));
      if (!keepGroups[rmI]) return;
      remember();
      keepGroups.splice(rmI, 1);
      t.draft.markerGroups = keepGroups;
      renderControls();
      updatePreview();
      refocus('#tmgadd');
      return;
    }
    if (e.target.closest('#tdecadd') && t.draft) {
      var addDecos = JSON.parse(JSON.stringify(dialDecorations(t.draft)));
      if (addDecos.length >= DIAL_MAX_DECORATIONS) return;
      remember();
      addDecos.push({ kind: 'ring', metal: null, dia: 24, thickness: 0.3, len: 6, dist: 6, angle: 180 });
      t.draft.decorations = addDecos;
      renderControls();
      updatePreview();
      refocus('#tdecadd');
      return;
    }
    var decoRemove = e.target.closest('[data-deco-remove]');
    if (decoRemove && t.draft) {
      var drI = Number(decoRemove.getAttribute('data-deco-remove'));
      var keepDecos = JSON.parse(JSON.stringify(dialDecorations(t.draft)));
      if (!keepDecos[drI]) return;
      remember();
      keepDecos.splice(drI, 1);
      t.draft.decorations = keepDecos;
      renderControls();
      updatePreview();
      refocus('#tdecadd');
      return;
    }
    var inkSw = e.target.closest('.dinkswatch');
    if (inkSw && t.draft) {
      var nextInk = inkSw.getAttribute('data-ink');
      if (dialInkHex(t.draft.ink) !== dialInkHex(nextInk)) {
        remember();
        t.draft.ink = nextInk;
        syncInkUI();
        updatePreview();
      }
      return;
    }
    var subSw = e.target.closest('.dsubswatch');
    if (subSw && t.draft) {
      var nextSub = subSw.getAttribute('data-subcolor');
      if (String(t.draft.subColor || '').toLowerCase() !== nextSub.toLowerCase()) {
        remember();
        t.draft.subColor = nextSub;
        syncSubColorUI();
        updatePreview();
      }
      return;
    }
    var refSw = e.target.closest('.dswatchref');
    if (refSw && t.draft) {
      var refColor = refSw.getAttribute('data-ref');
      var refChosen = isChosenSwatch(t.draft.color, t.draft.colorRef) &&
        String(t.draft.color).toLowerCase() === refColor.toLowerCase();
      if (!refChosen) {
        remember();
        t.draft.color = refColor;
        t.draft.colorRef = refColor;
        syncColorUI();
        updatePreview();
      }
      return;
    }
    var sw = e.target.closest('.dswatch');
    if (!sw || !t.draft) return;
    var nextColor = sw.getAttribute('data-color');
    if (String(t.draft.color).toLowerCase() !== nextColor.toLowerCase() || t.draft.colorRef) {
      remember();
      t.draft.color = nextColor;
      t.draft.colorRef = null;
      syncColorUI();
      updatePreview();
    }
  });

  if (el.shelf) {
    el.shelf.addEventListener('click', function (e) {
      if (e.target.closest('#tshelfbackup')) { saveShelfBackup(); return; }
      if (e.target.closest('#tshelfrestoreyes')) { applyShelfRestore(); return; }
      if (e.target.closest('#tshelfrestoreno')) { cancelShelfRestore(); return; }
      if (e.target.closest('#tshelfremove')) { removeShelfDesign(); return; }
      if (e.target.closest('#tnew')) { newShelfDesign(); return; }
      var item = e.target.closest('.tshelfitem');
      if (item) openShelf(item.getAttribute('data-shelf-id'));
    });
    el.shelf.addEventListener('change', function (e) {
      if (e.target.id === 'topenlib') {
        var file = e.target.files && e.target.files[0];
        e.target.value = '';
        openLibraryFile(file);
      } else if (e.target.id === 'tshelfrestore') {
        var backupFile = e.target.files && e.target.files[0];
        e.target.value = '';
        openShelfBackupFile(backupFile);
      }
    });
    document.addEventListener('click', function (e) {
      if (armedShelfDelete && !e.target.closest('#tshelfremove')) {
        armedShelfDelete = null;
        syncShelfRemoveButton();
      }
    });
  }

  document.getElementById('twatchlib').addEventListener('click', saveDialFile);
  document.getElementById('tsvg').addEventListener('click', saveSvg);
  document.getElementById('tspec').addEventListener('click', saveSpec);
  document.getElementById('tcopy').addEventListener('click', copySpec);
  document.getElementById('tundo').addEventListener('click', function () { undoDesigner(); });
  document.getElementById('tredo').addEventListener('click', function () { redoDesigner(); });
  document.getElementById('twatchview').addEventListener('click', toggleWatchView);
  document.getElementById('tlumeview').addEventListener('click', toggleLumeView);
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    var key = String(e.key || '').toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); undoDesigner(); }
    else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redoDesigner(); }
  });

  /* Small handles for checking the page from the browser console. */
  window.__tablet = {
    draft: function () { return t.draft; },
    part: currentPart,
    svg: function () { return dialExportSvg(currentPart(), movement()); },
    spec: currentSpec,
    watchlib: watchlibText,
    shelfBackup: shelfBackupNow,
    restoreText: stageShelfBackup,
    features: function () { return movementFeatures(movement()); },
    starter: function () { return starterDialLabel(movement()); },
    undo: undoDesigner,
    redo: redoDesigner,
    canUndo: function () { return draftHistory.canUndo(); },
    canRedo: function () { return draftHistory.canRedo(); },
    shelf: function () { return t.shelf; },
    presets: function () { return t.presets; },
    activeId: function () { return t.activeId; },
    openShelf: openShelf,
    newShelf: newShelfDesign,
    removeShelf: removeShelfDesign,
    importText: importShelfText
  };

  /* ---------------- start ---------------- */

  var mv0 = movement();
  if (!load()) {
    t.draft = seedDesign(null);
    t.seedId = '';
    t.movementId = mv0.id;
    t.opening = 30;
    var firstEntry = makeShelfEntry({ movementId: t.movementId, opening: t.opening,
      seedId: '', draft: t.draft });
    t.shelf = [firstEntry];
    activateEntry(firstEntry);
  }
  draftHistory.clear();
  renderShelf();
  renderControls();
  updatePreview();
  syncHistoryButtons();
  saveNow();

  /* The page works online without this; when the browser allows it (HTTPS or localhost), the
   * service worker caches the page shell so the installed page opens without internet. On an
   * iPad or iPhone the home-screen app keeps its own cache separate from Safari, so open the
   * new icon once while online and wait for "Offline copy ready" before you go offline.
   * The first worker to take control does not reload the page; when a later deploy's worker
   * takes over, reload once so the page shows the new build. The shelf is already saved in
   * localStorage. */
  function setOffline(state, text) {
    if (!el.offline) return;
    el.offline.dataset.state = state;
    el.offline.textContent = text;
  }
  if (window.WatchStudioApp && typeof window.WatchStudioApp.saveFile === 'function') {
    setOffline('ready', 'Works offline — no internet needed');
  } else if ('serviceWorker' in navigator && window.isSecureContext !== false) {
    var controlled = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (controlled) window.location.reload();
      controlled = true;
    });
    setOffline('wait', 'Preparing offline copy — stay online');
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(function (reg) {
      var worker = reg.installing || reg.waiting;
      if (worker) {
        worker.addEventListener('statechange', function () {
          if (worker.state === 'redundant') setOffline('bad', 'Offline copy not saved — open online once');
        });
      }
      return navigator.serviceWorker.ready;
    }).then(function () {
      setOffline('ready', 'Offline copy ready — works without internet');
    }).catch(function () {
      setOffline('bad', 'Offline copy not saved — open online once');
    });
  } else {
    setOffline('bad', window.isSecureContext === false ? 'Offline copy needs HTTPS — use the hosted link' : 'Offline copy unavailable — update the tablet browser');
  }
})();
