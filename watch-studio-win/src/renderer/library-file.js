/* The whole library as one file — every saved build, every saved dial, the parts added from a
 * supplier link and the price rechecks.
 *
 * A `.watchbuild` is one build. This is all of them, for moving to another PC or handing a
 * season's work to someone else, and it is plain JSON with its own format name and version so
 * a library written by a newer app is refused by name instead of being half-read here.
 *
 * An import merges: it adds what is missing and leaves what is already here alone. The rules
 * live in this file, with no window and no filesystem, so `test/fit-check.js` can check them —
 * what counts as a build, a dial or a part from a link, which ids move, and what a full dial
 * library does to the builds that point into it.
 */

var LIBRARY_FORMAT = 'watch-studio-library';
var LIBRARY_VERSION = 1;
var LIBRARY_DIALS_MAX = 8;   // app.js's LIB_MAX: every design can carry a logo

/* A part added from a supplier link is only worth keeping if it can be ordered from the sheet:
 * a kind the tray uses, a name and a link. One rule, used on load and on import alike. */
function usableLibraryPart(p) {
  if (!p || typeof p !== 'object') return false;
  if (typeof p.id !== 'string' || p.id.indexOf('cp_') !== 0) return false;
  if (p.cat !== 'case' && p.cat !== 'dial' && p.cat !== 'strap') return false;
  if (typeof p.name !== 'string' || !p.name.trim()) return false;
  return /^https?:\/\/[^\s]+$/i.test(String(p.url || ''));
}

/* The same for a rechecked price: a number, a supplier and a real-looking day, all three. */
function usableLibraryPrice(c) {
  if (!c || typeof c !== 'object') return false;
  var price = Number(c.price);
  if (!isFinite(price) || price <= 0) return false;
  if (typeof c.supplier !== 'string' || !c.supplier.trim()) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(c.checked || ''));
}

/* Is there anything to send? A build, a saved dial, a part from a link or a price recheck. An
 * empty library writes no file, because an import would refuse one. */
function libraryHasSomething(source) {
  var src = source || {};
  if (Array.isArray(src.designs) && src.designs.length) return true;
  if (Array.isArray(src.library) && src.library.length) return true;
  if (Array.isArray(src.customParts) && src.customParts.length) return true;
  var prices = src.priceChecks && typeof src.priceChecks === 'object' ? src.priceChecks : {};
  return Object.keys(prices).length > 0;
}

/* The document itself. `source` is the app's state: only the four library fields travel, never
 * the bench, so an import cannot move the watch being built. */
function libraryFileText(source, at) {
  var src = source || {};
  var when = at && typeof at.getTime === 'function' ? at : new Date();
  return JSON.stringify({
    format: LIBRARY_FORMAT,
    version: LIBRARY_VERSION,
    app: 'Watch Studio',
    savedAt: when.toISOString(),
    designs: Array.isArray(src.designs) ? src.designs : [],
    library: Array.isArray(src.library) ? src.library : [],
    customParts: Array.isArray(src.customParts) ? src.customParts : [],
    priceChecks: src.priceChecks && typeof src.priceChecks === 'object' ? src.priceChecks : {}
  }, null, 2) + '\n';
}

/* One saved dial on its own, as a `.watchlib` the desktop app can import. The tablet dial page
 * saves this: the same document every library export writes, with one entry in `library` and
 * nothing else. `id` should start with `cd_` so the desktop treats it as a saved dial; an
 * import that finds the id taken gives it a suffix, and an identical design is reused rather
 * than doubled. */
function dialLibraryFileText(design, id, at) {
  var entry = { id: String(id || 'cd_tablet_dial'),
    design: design && typeof design === 'object' ? design : null };
  return libraryFileText({
    designs: [],
    library: entry.design ? [entry] : [],
    customParts: [],
    priceChecks: {}
  }, at);
}

/* The tablet shelf's own backup. A `.watchlib` holds dials only and forgets which movement or
 * case opening each one was cut for, so the tablet writes this separate file to keep every
 * shelf design with its movement, opening and starting dial. It is for the tablet page only
 * and never for the desktop library. */
var SHELF_BACKUP_FORMAT = 'watch-studio-tablet-shelf';
var SHELF_BACKUP_VERSION = 1;

function shelfBackupText(entries, activeId, at) {
  var when = at && typeof at.getTime === 'function' ? at : new Date();
  var list = Array.isArray(entries) ? entries : [];
  return JSON.stringify({
    format: SHELF_BACKUP_FORMAT,
    version: SHELF_BACKUP_VERSION,
    app: 'Watch Studio',
    savedAt: when.toISOString(),
    activeId: typeof activeId === 'string' ? activeId : '',
    designs: list.map(function (e) {
      var src = e && typeof e === 'object' ? e : {};
      return {
        id: typeof src.id === 'string' ? src.id : '',
        movementId: typeof src.movementId === 'string' ? src.movementId : '',
        opening: typeof src.opening === 'number' && isFinite(src.opening) ? src.opening : 30,
        seedId: typeof src.seedId === 'string' ? src.seedId : '',
        draft: src.draft && typeof src.draft === 'object' ? src.draft : null
      };
    })
  }, null, 2) + '\n';
}

/* A shelf backup from a newer page, a different kind of file, or a file with no usable design
 * is refused with words the tablet can show. A row with no draft object is counted as dropped
 * so the restore can say so instead of failing the whole file. */
function readShelfBackup(text) {
  var data = null;
  try { data = JSON.parse(String(text || '')); } catch (e) { data = null; }
  if (!data || typeof data !== 'object' || data.format !== SHELF_BACKUP_FORMAT) {
    return { ok: false, error: 'That file is not a tablet shelf backup.' };
  }
  if (Number(data.version) > SHELF_BACKUP_VERSION) {
    return { ok: false, error: 'That shelf backup was saved by a newer Watch Studio — update this page first.' };
  }
  var rows = Array.isArray(data.designs) ? data.designs.filter(function (e) {
    return !!e && typeof e === 'object' && !!e.draft && typeof e.draft === 'object';
  }) : [];
  if (!rows.length) {
    return { ok: false, error: 'That shelf backup has no saved designs.' };
  }
  return {
    ok: true,
    designs: rows,
    activeId: typeof data.activeId === 'string' ? data.activeId : '',
    dropped: data.designs.length - rows.length
  };
}

/* Anything that is not one of these files, was written by a newer version, or has nothing in
 * it, is refused before a single row of the library changes. */
function readLibraryFile(text) {
  var data = null;
  try { data = JSON.parse(String(text || '')); } catch (e) { data = null; }
  if (!data || typeof data !== 'object' || data.format !== LIBRARY_FORMAT) {
    return { ok: false, error: 'That file is not a Watch Studio library.' };
  }
  if (Number(data.version) > LIBRARY_VERSION) {
    return { ok: false, error: 'That library was saved by a newer Watch Studio — update this copy first.' };
  }
  if (!Array.isArray(data.designs) && !Array.isArray(data.library)) {
    return { ok: false, error: 'That library file has nothing in it.' };
  }
  if (!(data.designs || []).length && !(data.library || []).length) {
    return { ok: false, error: 'That library file has nothing in it.' };
  }
  return { ok: true, data: data };
}

function librarySignature(value) {
  return JSON.stringify(value === undefined ? null : value);
}

/* Merge one file into the library that is open. Returns the four fields to put back and a
 * count of what happened, so the page can say it in one line.
 *
 * Dials go first: a build points at one by id, and that id may have to change here — a dial
 * already in the library is reused rather than duplicated, a taken id gets `-2`, and a dial
 * that cannot come in at all (the library is full, or the row is not a dial) leaves its build
 * without artwork rather than pointing at a different design that happens to hold that id.
 */
function mergeLibrary(current, incoming, maxDials) {
  var cur = current || {};
  var inc = incoming || {};
  var limit = Number(maxDials) > 0 ? Number(maxDials) : LIBRARY_DIALS_MAX;
  var designs = (Array.isArray(cur.designs) ? cur.designs : []).slice();
  var library = (Array.isArray(cur.library) ? cur.library : []).slice();
  var customParts = (Array.isArray(cur.customParts) ? cur.customParts : []).slice();
  var priceChecks = {};
  var seed = cur.priceChecks && typeof cur.priceChecks === 'object' ? cur.priceChecks : {};
  Object.keys(seed).forEach(function (id) { priceChecks[id] = seed[id]; });

  var counts = {
    builds: 0, buildsSkipped: 0, buildsDropped: 0,
    dials: 0, dialsReused: 0, dialsDropped: 0,
    parts: 0, prices: 0
  };

  var buildIds = {};
  designs.forEach(function (d) { if (d && typeof d.id === 'string') buildIds[d.id] = true; });
  var dialIds = {};
  library.forEach(function (e) { if (e && typeof e.id === 'string') dialIds[e.id] = true; });

  /* Every id the file names gets an answer here: the id it now has, or null for "not here". */
  var remap = {};
  (Array.isArray(inc.library) ? inc.library : []).forEach(function (e) {
    if (!e || typeof e.id !== 'string' || !e.design || typeof e.design !== 'object') {
      counts.dialsDropped += 1;
      return;
    }
    var sig = librarySignature(e.design);
    for (var i = 0; i < library.length; i += 1) {
      if (librarySignature(library[i].design) === sig) {
        remap[e.id] = library[i].id;
        counts.dialsReused += 1;
        return;
      }
    }
    if (library.length >= limit) {
      remap[e.id] = null;
      counts.dialsDropped += 1;
      return;
    }
    var id = e.id;
    for (var n = 2; dialIds[id]; n += 1) id = e.id + '-' + n;
    dialIds[id] = true;
    remap[e.id] = id;
    library.push({ id: id, design: e.design });
    counts.dials += 1;
  });

  var seen = designs.map(function (d) { return librarySignature(d && d.build); });
  (Array.isArray(inc.designs) ? inc.designs : []).forEach(function (d) {
    if (!d || typeof d.id !== 'string' || !d.build || typeof d.build !== 'object' ||
        !d.build.parts || typeof d.build.parts !== 'object') {
      counts.buildsDropped += 1;
      return;
    }
    var parts = {};
    Object.keys(d.build.parts).forEach(function (k) { parts[k] = d.build.parts[k]; });
    var dial = parts.dial;
    if (typeof dial === 'string' && dial.indexOf('cd_') === 0) {
      if (Object.prototype.hasOwnProperty.call(remap, dial)) parts.dial = remap[dial] || null;
      else if (!dialIds[dial]) parts.dial = null;
    }
    var build = {};
    Object.keys(d.build).forEach(function (k) { build[k] = d.build[k]; });
    build.parts = parts;

    var sig = librarySignature(build);
    if (seen.indexOf(sig) !== -1) {
      counts.buildsSkipped += 1;
      return;
    }
    var id = d.id;
    for (var n = 2; buildIds[id]; n += 1) id = d.id + '-' + n;
    buildIds[id] = true;
    designs.push({
      id: id,
      name: String(d.name || 'Watch design').slice(0, 30),
      savedAt: typeof d.savedAt === 'string' ? d.savedAt : '',
      build: build
    });
    seen.push(sig);
    counts.builds += 1;
  });

  (Array.isArray(inc.customParts) ? inc.customParts : []).forEach(function (p) {
    if (!usableLibraryPart(p)) return;
    for (var i = 0; i < customParts.length; i += 1) {
      if (customParts[i] && customParts[i].id === p.id) return;
    }
    customParts.push(JSON.parse(JSON.stringify(p)));
    counts.parts += 1;
  });

  var checks = inc.priceChecks && typeof inc.priceChecks === 'object' ? inc.priceChecks : {};
  Object.keys(checks).forEach(function (id) {
    if (priceChecks[id] || !usableLibraryPrice(checks[id])) return;
    var c = checks[id];
    priceChecks[id] = {
      price: Number(c.price),
      supplier: String(c.supplier).trim().slice(0, 40),
      checked: c.checked
    };
    counts.prices += 1;
  });

  return {
    designs: designs,
    library: library,
    customParts: customParts,
    priceChecks: priceChecks,
    counts: counts
  };
}

/* "a", "a and b", "a, b and c": the same list in any length, with nothing left over for none. */
function noteList(items) {
  if (items.length < 2) return items.join('');
  return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
}

function noteCount(count, one, many) {
  return count + ' ' + (count === 1 ? one : many);
}

/* One sentence for the toast, in the order a reader cares about: what came in, then what was left
 * alone, then what could not come in at all. An import that adds nothing says that once, rather
 * than counting zeroes and then repeating what is here. */
function libraryImportNote(counts) {
  var c = counts || {};
  var builds = c.builds || 0;
  var dials = c.dials || 0;
  var parts = c.parts || 0;
  var prices = c.prices || 0;
  var skipped = c.buildsSkipped || 0;
  var reused = c.dialsReused || 0;
  var dialsDropped = c.dialsDropped || 0;
  var buildsDropped = c.buildsDropped || 0;
  var came = builds + dials + parts + prices;
  var here = skipped + reused;

  var head = came ? 'Imported ' + noteList([
    builds ? noteCount(builds, 'design', 'designs') : '',
    dials ? noteCount(dials, 'dial', 'dials') : '',
    parts ? noteCount(parts, 'linked part', 'linked parts') : '',
    prices ? noteCount(prices, 'price recheck', 'price rechecks') : ''
  ].filter(Boolean)) : 'Imported nothing new';

  var tail = [];
  if (here) {
    tail.push(noteList([
      skipped ? noteCount(skipped, 'design', 'designs') : '',
      reused ? noteCount(reused, 'dial', 'dials') : ''
    ].filter(Boolean)) + (here === 1 ? ' was' : ' were') + ' already here');
  }
  if (dialsDropped) {
    tail.push(noteCount(dialsDropped, 'dial', 'dials') +
      ' did not fit, because the dial library is full');
  }
  if (buildsDropped) {
    tail.push(noteCount(buildsDropped, 'row', 'rows') + ' in the file ' +
      (buildsDropped === 1 ? 'was' : 'were') + ' not a watch design');
  }
  return tail.length ? head + ' — ' + noteList(tail) + '.' : head + '.';
}
