/* Dial designer — design model, true-scale face renderer and manufacturer export.
 * One SVG user unit = 1 mm, so exported artwork prints at true dial size.
 *
 * Fit figures come from maker drawings and supplier sheets:
 *   NH35 / NH36   28.5 mm dial, 0.4 mm thick, 2.05 mm centre hole, 4 feet
 *   NH34          28.5 mm dial, 2.88 mm centre hole (TMI drawing; some makers cut 2.7)
 *   VK63          29.0 mm dials are common; feet depend on the holder
 *   VK64          29.0 mm dials are common; same spacer as the VK63
 *   ST1901        30.0 mm dial
 * Custom dial makers ask for: dial diameter, thickness, centre hole, feet,
 * date cutout, colour/finish and artwork as a complete circle. Holes are cut
 * by the maker — artwork must not have them knocked out.
 */

/* Dial feet, as clock positions on the dial face (12 o'clock = 0°, clockwise).
 * The NH family dial carries four feet in two pairs: keep the pair under
 * 12:08 / 12:38 for a crown at 3, or 12:12 / 12:42 for a crown at 4
 * (Lucius Atelier's NH dial guide; the spacer itself takes two feet).
 */
/* Undo and redo for the dial designers.
 *
 * `before(snapshot, key)` is called just before a change and keeps the state to come back
 * to. A change with the same `key` inside `coalesceMs` folds into the step before it, so
 * typing a name or dragging a slider is one undo. `undo(current)` and `redo(current)`
 * take a fresh snapshot and return the one to restore, or null at the end of the stack.
 * The caller passes fresh copies and must not change a snapshot after handing it over. */
function dialHistory(limit, coalesceMs) {
  var max = Math.max(1, Number(limit) || 30);
  var span = coalesceMs == null ? 800 : Math.max(0, Number(coalesceMs) || 0);
  var past = [], future = [], lastKey = null, lastAt = 0;
  return {
    before: function (snapshot, key, now) {
      var at = now == null ? Date.now() : now;
      if (key && key === lastKey && at - lastAt <= span) {
        lastAt = at;
        return false;
      }
      past.push(snapshot);
      if (past.length > max) past.shift();
      future.length = 0;
      lastKey = key || null;
      lastAt = at;
      return true;
    },
    undo: function (snapshot) {
      if (!past.length) return null;
      future.push(snapshot);
      lastKey = null;
      lastAt = 0;
      return past.pop();
    },
    redo: function (snapshot) {
      if (!future.length) return null;
      past.push(snapshot);
      lastKey = null;
      lastAt = 0;
      return future.pop();
    },
    canUndo: function () { return past.length > 0; },
    canRedo: function () { return future.length > 0; },
    clear: function () { past = []; future = []; lastKey = null; lastAt = 0; }
  };
}

function nhFeet(extra) {
  return {
    count: 4, used: 2, size: 'about Ø0.6 × 2.4 mm (confirm with the holder)',
    note: 'Four feet cast in two pairs — clip the pair that does not match the case.' +
      (extra ? ' ' + extra : ''),
    positions: [
      { clock: '12:08', deg: 48, pair: 'Crown at 3' },
      { clock: '12:38', deg: 228, pair: 'Crown at 3' },
      { clock: '12:12', deg: 72, pair: 'Crown at 4' },
      { clock: '12:42', deg: 252, pair: 'Crown at 4' }
    ]
  };
}

var DIAL_FIT = {
  nh35: {
    dia: 28.5, hole: 2.05, holeNote: 'NH35 standard',
    feetSet: nhFeet('')
  },
  nh34: {
    dia: 28.5, hole: 2.88, holeNote: 'TMI NH34A drawing (some makers cut 2.7 mm)',
    feetSet: nhFeet('Positions are the same as the NH35; add clearance for the GMT pinion.')
  },
  miyota9015: {
    dia: 28.0, hole: null, holeNote: 'per maker standard cutout — confirm',
    feetSet: {
      count: 2, size: 'per the Miyota drawing',
      note: 'Two feet; positions come from the Miyota 9015 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vk63: {
    dia: 29.0, hole: null, holeNote: 'per maker standard cutout — confirm',
    feetSet: {
      count: 0,
      note: 'No feet — the dial seats on the VK63 spacer; confirm how the case clamps it.',
      positions: []
    }
  },
  vk64: {
    dia: 29.0, hole: null, holeNote: 'per maker standard cutout — confirm',
    feetSet: {
      count: 0,
      note: 'No feet — the dial seats on the VK64 spacer; confirm how the case clamps it.',
      positions: []
    }
  },
  st1901: {
    dia: 30.0, hole: null, holeNote: 'per maker standard cutout — confirm',
    feetSet: {
      count: 2, size: 'per the ST1901 drawing',
      note: 'Two feet; positions come from the ST1901 holder drawing — confirm before cutting.',
      positions: []
    }
  },
  /* The 7750 takes a 30 mm blank like the ST1901, and the hour wheel wants a 2.00 mm centre
   * hole. Without this entry a custom 7750 dial fell back to the 28.5 mm default, so the
   * designer cut it 1.5 mm small and the maker's spec said so. */
  v7750: {
    dia: 30.0, hole: 2.00, holeNote: 'ETA 7750 hour wheel',
    feetSet: {
      count: 2, size: 'per the ETA 7750 drawing',
      note: 'Two feet; positions come from the ETA 7750 dial drawing — confirm before cutting.',
      positions: []
    }
  }
};

/* Nearest Pantone Solid Coated / RAL Classic names for the colours used on a dial.
 * Screen hex is only a starting point: makers match a physical swatch, so these
 * are offered as the closest standard ink/paint reference, never as a promise.
 */
var DIAL_COLOUR_REFS = [
  { hex: '#0f1114', pantone: 'Black C', ral: 'RAL 9005 Jet black' },
  { hex: '#1d2126', pantone: 'Black 6 C', ral: 'RAL 9005 Jet black' },
  { hex: '#2b2f33', pantone: '426 C', ral: 'RAL 7021 Black grey' },
  { hex: '#4a4f55', pantone: '425 C', ral: 'RAL 7024 Graphite grey' },
  { hex: '#7c848c', pantone: '430 C', ral: 'RAL 7040 Window grey' },
  { hex: '#aab2ba', pantone: '429 C', ral: 'RAL 9006 White aluminium' },
  { hex: '#dfe6ee', pantone: '427 C', ral: 'RAL 9006 White aluminium' },
  { hex: '#f2f4f6', pantone: '656 C', ral: 'RAL 9016 Traffic white' },
  { hex: '#f1efe8', pantone: '7527 C', ral: 'RAL 9001 Cream' },
  { hex: '#efe7d8', pantone: '7500 C', ral: 'RAL 1013 Oyster white' },
  { hex: '#ddd0b4', pantone: '7501 C', ral: 'RAL 1014 Ivory' },
  { hex: '#d8b46a', pantone: '465 C', ral: 'RAL 1002 Sand yellow' },
  { hex: '#c9a45c', pantone: '465 C', ral: 'RAL 1024 Ochre yellow' },
  { hex: '#ffffff', pantone: 'White', ral: 'RAL 9010 Pure white' },
  { hex: '#132a45', pantone: '533 C', ral: 'RAL 5011 Steel blue' },
  { hex: '#16324f', pantone: '539 C', ral: 'RAL 5011 Steel blue' },
  { hex: '#1f3a5f', pantone: '534 C', ral: 'RAL 5013 Cobalt blue' },
  { hex: '#2e5d8a', pantone: '7691 C', ral: 'RAL 5012 Light blue' },
  { hex: '#9dc3d4', pantone: '5445 C', ral: 'RAL 5024 Pastel blue' },
  { hex: '#cfe4ea', pantone: '545 C', ral: 'RAL 5024 Pastel blue' },
  { hex: '#16342a', pantone: '5535 C', ral: 'RAL 6009 Fir green' },
  { hex: '#3f6b4f', pantone: '5545 C', ral: 'RAL 6001 Emerald green' },
  { hex: '#4a7a6a', pantone: '555 C', ral: 'RAL 6012 Black green' },
  { hex: '#d3e2b4', pantone: '580 C', ral: 'RAL 6019 Pastel green' },
  { hex: '#cddcae', pantone: '578 C', ral: 'RAL 6019 Pastel green' },
  { hex: '#7a1f1c', pantone: '188 C', ral: 'RAL 3004 Purple red' },
  { hex: '#c0392b', pantone: '1805 C', ral: 'RAL 3020 Traffic red' },
  { hex: '#c88f74', pantone: '7515 C', ral: 'RAL 3012 Beige red' },
  { hex: '#8a5a3b', pantone: '732 C', ral: 'RAL 8003 Clay brown' },
  { hex: '#3a2418', pantone: '4625 C', ral: 'RAL 8017 Chocolate brown' }
];

/* Metallic print is a different ink family, so the accent metals get named directly. */
var DIAL_PRINT_METALS = {
  '#dfe6ee': 'Pantone 877 C (metallic silver)',
  '#d8b46a': 'Pantone 871 C (metallic gold)',
  '#1d2126': 'Pantone Black C',
  '#f2f4f6': 'Pantone White'
};

/* Print inks offered as swatches for the lettering, numerals and printed marks. The first four
 * match the metal list so a printed dial can take the same ink as its markers; the rest are
 * common dial print colours. `ink: null` on a design means the print follows the accent. */
var DIAL_PRINT_INKS = [
  { v: '#f2f4f6', label: 'White' },
  { v: '#1d2126', label: 'Black' },
  { v: '#d8b46a', label: 'Gold' },
  { v: '#dfe6ee', label: 'Silver' },
  { v: '#c0392b', label: 'Red' },
  { v: '#d97b29', label: 'Orange' },
  { v: '#efe7d8', label: 'Ivory' },
  { v: '#9dc3d4', label: 'Ice blue' }
];

function dialRgb(hex) {
  var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  var n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function nearestColourRef(hex) {
  var c = dialRgb(hex);
  if (!c) return null;
  var best = null, bestD = Infinity;
  DIAL_COLOUR_REFS.forEach(function (ref) {
    var q = dialRgb(ref.hex);
    var dr = c.r - q.r, dg = c.g - q.g, db = c.b - q.b;
    var d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (d < bestD) { bestD = d; best = ref; }
  });
  return best;
};

/* A swatch picked from the standard list outranks the nearest match: the maker matches a
 * physical swatch, so a reference the owner chose is the one that gets printed. A choice that
 * no longer matches the colour — the colour was changed after the pick — is dropped rather
 * than printed beside the wrong hex, and the nearest match answers again. */
function colourRefFor(hex, chosen) {
  var c = dialRgb(hex);
  if (!c) return null;
  if (chosen && String(chosen).toLowerCase() === String(hex).toLowerCase()) {
    for (var i = 0; i < DIAL_COLOUR_REFS.length; i += 1) {
      if (DIAL_COLOUR_REFS[i].hex.toLowerCase() === String(hex).toLowerCase()) return DIAL_COLOUR_REFS[i];
    }
  }
  return nearestColourRef(hex);
}

function isChosenSwatch(hex, chosen) {
  return !!chosen && !!dialRgb(hex) && String(chosen).toLowerCase() === String(hex).toLowerCase();
}

function swatchLabel(ref) {
  if (!ref) return '';
  return 'Pantone ' + ref.pantone + ' · ' + ref.ral;
}

function colourRefLine(hex, chosen) {
  var ref = colourRefFor(hex, chosen);
  if (!ref) return '';
  return String(hex).toUpperCase() + ' · Pantone ' + ref.pantone + ' · ' + ref.ral +
    (isChosenSwatch(hex, chosen) ? ' · chosen swatch' : '');
}

function feetPairs(fs) {
  var out = [];
  ((fs && fs.positions) || []).forEach(function (p) {
    var g = null;
    out.forEach(function (x) { if (x.pair === p.pair) g = x; });
    if (!g) { g = { pair: p.pair, items: [] }; out.push(g); }
    g.items.push(p);
  });
  return out;
}

var DIAL_FINISHES = [
  { v: 'sunray', label: 'Sunray brushed' },
  { v: 'matte', label: 'Matte' },
  { v: 'fume', label: 'Fumé' }
];

var DIAL_INDICES = [
  { v: 'applied', label: 'Applied batons' },
  { v: 'printed', label: 'Printed batons' },
  { v: 'dots', label: 'Printed dots' },
  { v: 'roman', label: 'Roman numerals' },
  { v: 'arabic', label: 'Arabic numerals' },
  { v: 'none', label: 'None' }
];

/* Which positions carry a numeral. `full` is every position; `none` clears every hour numeral
 * and leaves the markers and the tracks alone; the presets are layouts a dial maker already
 * knows — the quarters (3-6-9-12), the Explorer three (3-6-9), the even numbers, 12 and 6,
 * 12 alone, and the California dial. Every other position keeps the marker style above it,
 * so numerals at 3, 6 and 9 with applied batons between is one choice away. */
var DIAL_LAYOUTS = [
  { v: 'full', label: 'Every position' },
  { v: 'quarter', label: '3-6-9-12' },
  { v: 'explorer', label: '3-6-9' },
  { v: 'even', label: 'Even numbers (12, 2, 4 …)' },
  { v: 'six12', label: '12 and 6' },
  { v: 'twelve', label: '12 only' },
  { v: 'california', label: 'California (Roman top, Arabic bottom)' },
  { v: 'none', label: 'None' }
];

var DIAL_NUMERALS = [
  { v: 'none', label: 'None' },
  { v: 'arabic', label: 'Arabic' },
  { v: 'roman', label: 'Roman' }
];

var DIAL_METALS = [
  { v: '#dfe6ee', label: 'Steel' },
  { v: '#d8b46a', label: 'Gold' },
  { v: '#1d2126', label: 'Black' },
  { v: '#f2f4f6', label: 'White' }
];

var DIAL_LUME = [
  { v: 'C3', label: 'C3 (green)' },
  { v: 'BGW9', label: 'BGW9 (blue-white)' },
  { v: 'none', label: 'None' }
];

var DIAL_FONTS = [
  { v: 'sans', label: 'Sans-serif' },
  { v: 'serif', label: 'Serif' }
];

/* Print sizes are percentages of the standard drawing, so the hour numerals and the brand and
 * sub text can each be resized without moving the markers, date window or tracks. 100% is
 * the size every dial was drawn at before these controls; the limits keep the print on the
 * dial and readable. */
var DIAL_SIZE_MIN = 50;
var DIAL_SIZE_MAX = 200;
function dialSizeValue(v) {
  var n = Number(v);
  if (!isFinite(n) || n <= 0) return 100;
  return Math.max(DIAL_SIZE_MIN, Math.min(DIAL_SIZE_MAX, Math.round(n)));
}
function dialSizePct(dl, field) {
  return dialSizeValue(dl && dl[field]);
}
function dialNumScale(dl) {
  return dialSizePct(dl, 'numberSize') / 100;
}
function dialTextScale(dl) {
  return dialSizePct(dl, 'textSize') / 100;
}

/* Engine-turned fields, the patterns a rose engine or a straight-line engine cuts into the
 * metal. Anything but `none` is drawn over the base colour in `dialPatternSvg`. */
var DIAL_PATTERNS = [
  { v: 'none', label: 'None (plain)' },
  { v: 'soleil', label: 'Soleil (sunburst)' },
  { v: 'vagues', label: 'Vagues (waves)' },
  { v: 'clous', label: 'Clous de Paris (hobnail)' },
  { v: 'barleycorn', label: "Grain d'orge (barleycorn)" },
  { v: 'panier', label: 'Panier (basketweave)' }
];

/* `font` is either one of the two built-in stacks or the family name of a font
 * installed on this PC, as the designer's picker lists it. A family name is quoted so
 * a name with a space stays one family, and the built-in stack follows it as the
 * fallback for a machine that does not have that font. */
function dialFontFamily(font) {
  var name = String(font == null ? '' : font).trim();
  if (!name || name === 'sans') return 'ui-sans-serif, system-ui';
  if (name === 'serif') return 'Georgia, Times, serif';
  return "'" + name.replace(/'/g, '') + "', ui-sans-serif, system-ui";
}

function dialFontLabel(font) {
  if (!font || font === 'sans') return 'Sans-serif';
  if (font === 'serif') return 'Serif';
  return String(font);
}

function isSystemFont(font) {
  return !!font && font !== 'sans' && font !== 'serif';
}

function defaultDialDesign() {
  return {
    name: 'Custom dial',
    color: '#132a45',
    /* The standard swatch picked for the colour — the hex of an entry in DIAL_COLOUR_REFS — or
     * null to let the nearest match speak for the colour. */
    colorRef: null,
    /* A chronograph's registers can be a second colour: null follows the field. */
    subColor: null,
    finish: 'sunray',
    indices: 'applied',
    metal: '#dfe6ee',
    /* The ink for printed work — text, numerals, tracks, printed markers and register scales.
     * null follows the index / print accent, so an older design draws as it always did. */
    ink: null,
    lume: 'C3',
    track: true,
    /* The user can hide the movement's date window with the designer's checkbox; where the
     * window sits is the movement's own cut. */
    dateHidden: false,
    gmtTrack: true,
    brand: 'AURORA',
    sub: 'AUTOMATIC',
    font: 'sans',
    fontEmbed: false,
    numberSize: 100,
    textSize: 100,
    logo: null,
    numerals: 'none',
    layout: 'full',
    datePos: '3',
    pattern: 'none',
    patternSpacing: 4,
    patternDepth: 0.5,
    shape: 'round',
    face: null,
    /* How the dial gets made: an id from DIAL_MAKER_PRESETS. */
    maker: 'made'
  };
}

/* A one-off can start from a catalogue dial, so each dial style the movement takes is a
 * potential design. What comes across is the look the maker is copying — colour, finish,
 * markers, print ink and lume; the cut, feet, registers, date window and GMT track stay the
 * movement's. The date window is never turned off by a seed, because a design that travels
 * to another movement must show the window that movement has. */
function dialDesignFromCatalogue(dl, base) {
  var d = Object.assign(defaultDialDesign(), base || {});
  if (!dl) return d;
  if (dl.name) d.name = dl.name;
  if (dl.color) d.color = dl.color;
  if (dl.accent) d.metal = dl.accent;
  d.finish = dl.texture === 'fume' ? 'fume' : dl.texture === 'matte' ? 'matte' : 'sunray';
  d.indices = dl.indices === 'applied' ? 'applied' : dl.indices === 'none' ? 'none' : 'printed';
  if (dl.lume) d.lume = dl.lume;
  if (dl.track === false) d.track = false;
  d.dateHidden = false;
  d.datePos = dl.date === 'date6' ? '6' : '3';
  if (dl.shape === 'square') d.shape = 'square';
  return d;
}

/* Cut a design for another movement without losing its look. The colours, finish, ink, lume,
 * markers, layout, text, logo, image, shape and maker stay; the cut, date window, registers
 * and GMT track follow the new movement. The design's `gmtTrack` is the user's choice: it
 * shows on a GMT movement unless unchecked, and the choice survives a movement change. */
function dialDesignForMovement(design) {
  var d = Object.assign(defaultDialDesign(), design || {});
  if (d.dateHidden !== true) d.dateHidden = false;
  return d;
}

/* The catalogue dials a movement takes — the starting designs offered in the designer. A
 * saved one-off is left out: it already has a card of its own, and it opens itself. */
function dialStartChoices(mv) {
  if (!mv || !mv.family) return [];
  return CATALOG.dials.filter(function (d) {
    /* Saved designs carry a `cd_` id (app.js makes them); they are cards of their own. */
    return d.family === mv.family && (!mv.subdials || d.subdials === mv.subdials) &&
      String(d.id || '').indexOf('cd_') !== 0;
  });
}

function labelOf(list, value) {
  for (var i = 0; i < list.length; i++) if (list[i].v === value) return list[i].label;
  return value;
}

function dialLayoutLabel(layout) {
  return layout === '369' ? '3-6-9' : (layout === '39' || layout === '39vk') ? '3 and 9' : layout === '6912' ? '6, 9 and 12' : layout;
}

function dialEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' :
      c === '"' ? '&quot;' : '&#39;';
  });
}

function dialShade(hex, amt) {
  var n = parseInt(String(hex).slice(1), 16);
  var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  function f(v) { v = Math.round(v + 255 * amt); return Math.max(0, Math.min(255, v)); }
  return '#' + ((1 << 24) + (f(r) << 16) + (f(g) << 8) + f(b)).toString(16).slice(1);
}

function dialSlug(s) {
  var out = String(s || 'dial').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return out || 'dial';
}

/* A square case takes a square dial, so the face is no longer always a circle: `shape` is
 * `round` unless the dial is cut for one of the square cases. Everything below that draws
 * the face — the base, the print clip and the trim guide — goes through one silhouette so
 * the three can never disagree. */
function dialShapeOf(dl) {
  return dl && dl.shape === 'square' ? 'square' : 'round';
}

function dialCorner(half) {
  return Math.round(half * 0.18 * 100) / 100;
}

function dialOutlineSvg(dl, attrs) {
  var half = Number(dl && dl.dia) / 2 || 0;
  var tag = attrs ? ' ' + attrs : '';
  if (dialShapeOf(dl) === 'square') {
    var c = dialCorner(half);
    return '<rect x="' + (-half) + '" y="' + (-half) + '" width="' + (2 * half) + '" height="' +
      (2 * half) + '" rx="' + c + '" ry="' + c + '"' + tag + '/>';
  }
  return '<circle r="' + half + '"' + tag + '/>';
}

function dialFitNote(mv) {
  var fit = DIAL_FIT[mv.family] || { dia: 28.5, hole: null };
  return 'Dial Ø' + fit.dia.toFixed(2) + ' mm · 0.40 mm thick · centre hole ' +
    (fit.hole ? 'Ø' + fit.hole.toFixed(2) + ' mm' : 'per maker cutout');
}

/* Turn a design + movement into a catalogue-shaped dial part. */
function customDialPart(design, mv, id, opening) {
  var d = Object.assign(defaultDialDesign(), design || {});
  var fit = DIAL_FIT[mv.family] || { dia: 28.5 };
  var hasDate = !!(mv.date && mv.date !== 'none');
  var showDate = hasDate && d.dateHidden !== true;
  /* A window at 6 is a hole through whatever sits there, so it is only cut when the face has
   * no register on the 6 o'clock axis — the 6-9-12 layout has one. */
  var date = !showDate ? 'none'
    : (mv.date === 'date3' && d.datePos === '6' && !dialHasRegisterAt(mv.subdials, 180)
      ? 'date6' : mv.date);
  /* A round dial is cut to the movement's blank diameter. A square one is cut to the case
   * opening it has to sit in, 0.4 mm under it, because a round blank says nothing about a
   * square cut; without a case opening the blank diameter is the best figure there is. */
  var shape = d.shape === 'square' ? 'square' : 'round';
  var dia = shape === 'square'
    ? (Number(opening) > 0 ? Math.round((Number(opening) - 0.4) * 10) / 10 : fit.dia)
    : fit.dia;
  var spec = 'One-off custom · ' + (shape === 'square' ? dia.toFixed(2) + ' mm square' : 'Ø' + fit.dia.toFixed(2)) + ' · ' +
    labelOf(DIAL_FINISHES, d.finish).toLowerCase() + ' · ' +
    labelOf(DIAL_INDICES, d.indices).toLowerCase();

  return {
    id: id || '',
    name: d.name || 'Custom dial',
    family: mv.family,
    dia: dia,
    shape: shape,
    maker: d.maker || 'made',
    date: date,
    hideDate: !showDate,
    subdials: mv.subdials || null,
    gmtTrack: !!mv.gmt && d.gmtTrack !== false,
    color: d.color,
    colorRef: d.colorRef || null,
    subColor: d.subColor || null,
    accent: d.metal,
    ink: dialInkHex(d.ink),
    texture: d.finish,
    indices: d.indices,
    lume: d.lume,
    track: d.track,
    brand: d.brand,
    sub: d.sub,
    font: d.font,
    fontEmbed: !!d.fontEmbed,
    numberSize: dialSizeValue(d.numberSize),
    textSize: dialSizeValue(d.textSize),
    numerals: d.numerals || 'none',
    layout: d.layout || 'full',
    pattern: d.pattern || 'none',
    patternSpacing: Number(d.patternSpacing) || 4,
    patternDepth: Number(d.patternDepth) || 0.5,
    face: d.face && d.face.data ? {
      data: d.face.data,
      name: d.face.name || 'image',
      w: d.face.w || 1,
      h: d.face.h || 1,
      zoom: Number(d.face.zoom) || 1,
      x: Number(d.face.x) || 0,
      y: Number(d.face.y) || 0
    } : null,
    logo: d.logo && d.logo.data ? {
      data: d.logo.data,
      name: d.logo.name || 'logo',
      w: d.logo.w || 1,
      h: d.logo.h || 1,
      size: dialLogoWidth({ size: d.logo.size || 6, pos: d.logo.pos, w: d.logo.w, h: d.logo.h },
        { dia: dia, subdials: mv.subdials }),
      pos: dialLogoPlacement(d.logo.pos, mv.subdials),
      x: d.logo.x || 0,
      y: d.logo.y || 0
    } : null,
    price: 0,
    quote: true,
    supplier: 'Custom maker',
    spec: spec
  };
}

function dialDefsSvg() {
  return '<defs><radialGradient id="dialSheen" cx=".5" cy=".34" r=".62">' +
    '<stop offset="0" stop-color="#ffffff" stop-opacity=".15"/>' +
    '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>';
}

function dialLumeColor(v) {
  if (v === 'none') return null;
  return v === 'BGW9' ? '#cfe4ea' : '#d3e2b4';
}

/* Where a layout's registers sit. 3-6-9 is the VK63 (small seconds at 6, 60-minute counter
 * at 9, 24-hour indicator at 3), 3-and-9 the ST1901 (small seconds at 9, 30-minute counter at
 * 3), 39vk the VK64 (24-hour indicator at 3, 60-minute counter at 9) and 6-9-12 the 7750's
 * (30-minute counter at 12, small seconds at 9, 12-hour counter at 6, as ETA and every
 * reference for the calibre has it); angles are clockwise from 12. */
function dialRegisterAngles(subdials) {
  return subdials === '369' ? [90, 180, 270]
    : subdials === '6912' ? [0, 180, 270]
      : [90, 270];
}

/* The registers are measured from the movement, not scaled with the blank: the hand posts do
 * not move when the dial's diameter changes, so neither may the drawing.
 *   3-6-9   TMI VK63A — "Dimensions of small hands away from center 7.50 mm" (SII
 *           specification, 13½ ligne quartz chronograph).
 *   3-and-9 Seagull ST1901 (Venus 175) — 7.81 mm to each register, measured on a dial.
 *   39vk    TMI VK64A — the same 7.50 mm small-hand spacing as the VK63, with two eyes.
 *   6-9-12  ETA 7750 — 5.85 mm, the drawing's own figure: the ETA technical communication
 *           carries no dial-side drawing (the positions are in ETA's separate casing
 *           information), so it cannot be checked against one here.
 * The drawn disc is smaller than the movement's own eye: 8.1, 8.4 and 5.1 mm across, the last
 * cut back so the 6-9-12 lettering keeps its bands above and below the cluster. */
var DIAL_REGISTERS = {
  '369': { dist: 7.50, r: 4.06, note: 'SII VK63A specification' },
  '39': { dist: 7.81, r: 4.20, note: 'measured on an ST1901 dial' },
  '39vk': { dist: 7.50, r: 4.06, note: 'SII VK64A specification' },
  '6912': { dist: 5.85, r: 2.55, note: 'drawing figure' }
};

/* True when a register sits on that angle — 180 is 6 o'clock, where a date window would have
 * to be cut through the disc. */
function dialHasRegisterAt(subdials, deg) {
  return !!subdials && dialRegisterAngles(subdials).indexOf(deg) !== -1;
}

function dialRegisters(dl) {
  var fit = DIAL_REGISTERS[dl.subdials];
  var r = fit ? fit.r : 0;
  var dist = fit ? fit.dist : 0;
  var degs = dialRegisterAngles(dl.subdials);
  return {
    r: r,
    dist: dist,
    spots: degs.map(function (deg) {
      var a = deg * Math.PI / 180;
      return { deg: deg, x: Math.sin(a) * dist, y: -Math.cos(a) * dist };
    })
  };
}

/* The registers' own hands. Each needle reads the disc it is drawn on, and which disc that is
 * comes from the movement: a VK63 runs small seconds at 6, a 24-hour indicator at 3 and its
 * 60-minute counter at 9, a VK64 a 24-hour indicator at 3 and its 60-minute counter at 9 with
 * no small seconds, an ST1901 small seconds at 9 and a 30-minute counter at 3, and a 7750
 * small seconds at 9 and its 12-hour counter at 6, with the 30-minute counter at 12. The 7750's
 * two were once drawn the other way round, so the checks read the needles back rather than the
 * labels. `gmtOffset` is the preview's GMT hand offset, 2 h when the caller does not say. */
function dialSubHandsSvg(h, dl, time, gmtOffset) {
  if (!h || !dl || !dl.subdials) return '';
  var gmt = typeof gmtOffset === 'number' ? gmtOffset : 2;
  var regs = dialRegisters(dl);
  var rSub = regs.r;
  var dist = regs.dist;
  function at(deg) {
    var a = deg * Math.PI / 180;
    return { x: Math.sin(a) * dist, y: -Math.cos(a) * dist };
  }
  function needle(p, ang, color) {
    return '<g transform="translate(' + p.x + ',' + p.y + ') rotate(' + ang + ')">' +
      '<line x1="0" y1="0.6" x2="0" y2="' + (-(rSub * 0.78)) + '" stroke="' + color +
      '" stroke-width="0.24" stroke-linecap="round"/></g>';
  }
  var s = '';
  var secs = (time.s || 0) * 6;

  if (dl.subdials === '369') {
    s += needle(at(180), secs, h.color);                                    // small seconds at 6
    s += needle(at(270), 0, h.chronoColor || '#c0392b');                    // 60-min counter at 9
    s += needle(at(90), (((time.h + gmt) % 24) + time.m / 60) * 15, h.color); // 24 h at 3
  } else if (dl.subdials === '39vk') {
    s += needle(at(270), 0, h.chronoColor || '#c0392b');                    // 60-min counter at 9
    s += needle(at(90), (((time.h + gmt) % 24) + time.m / 60) * 15, h.color); // 24 h at 3
  } else if (dl.subdials === '6912') {
    s += needle(at(0), 0, h.chronoColor || '#c0392b');                      // 30-min counter at 12
    s += needle(at(270), secs, h.color);                                    // small seconds at 9
    s += needle(at(180), ((time.h % 12) + time.m / 60) * 30, h.color);      // 12-hour register at 6
  } else {
    s += needle(at(270), secs, h.color);                                    // small seconds at 9
    s += needle(at(90), 0, h.chronoColor || '#c0392b');                     // 30-min counter at 3
  }
  return s;
}

function dialSubdialsSvg(dl) {
  if (!dl || !dl.subdials) return '';
  var regs = dialRegisters(dl);
  var rSub = regs.r;
  var spots = regs.spots;
  /* The registers are cut and finished apart from the field, so they may carry a colour of
   * their own — that is how a panda or two-tone chrono reads. Unset follows the field. */
  var discFill = dl.subColor || dialShade(dl.color, -0.07);
  var ink = dialPrintInk(dl);
  var s = '';
  spots.forEach(function (spot) {
    var cx = spot.x, cy = spot.y;
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rSub + '" fill="' + discFill +
      '" stroke="' + ink + '" stroke-opacity=".38" stroke-width="0.16"/>';
    for (var i = 0; i < 12; i++) {
      var long = i % 3 === 0;
      s += '<line x1="' + cx + '" y1="' + (cy - rSub + 0.22) + '" x2="' + cx + '" y2="' +
        (cy - rSub + (long ? 1.0 : 0.6)) + '" transform="rotate(' + (i * 30) + ' ' + cx + ' ' + cy +
        ')" stroke="' + ink + '" stroke-opacity="' + (long ? '.7' : '.4') + '" stroke-width="' +
        (long ? '.13' : '.08') + '"/>';
    }
    s += '<circle cx="' + cx + '" cy="' + cy + '" r=".22" fill="' + ink + '" fill-opacity=".55"/>';
  });
  return s;
}

function dialDateSvg(dl, rr) {
  var s = '';
  if (dl.date === 'date3') {
    s += '<rect x="' + (rr * 0.46) + '" y="-1.45" width="3.4" height="2.7" rx="0.25" fill="#f1efe8" stroke="#000" stroke-opacity=".4" stroke-width="0.16"/>';
    s += '<text x="' + (rr * 0.46 + 1.7) + '" y="0.42" text-anchor="middle" font-size="1.9" font-family="ui-sans-serif,system-ui" fill="#22262b">5</text>';
    s += '<rect x="' + (rr * 0.46 - 0.1) + '" y="-1.9" width="3.6" height="0.45" fill="#000" opacity=".22"/>';
  } else if (dl.date === 'date6') {
    /* A window at 6 comes from a dial cut for it: the movement's own date disc is at 3, so the
     * maker supplies a date-wheel overlay. The artwork is what says which the dial is cut for. */
    var wy6 = rr * 0.46;
    s += '<rect x="-1.7" y="' + (wy6 - 1.45) + '" width="3.4" height="2.7" rx="0.25" fill="#f1efe8" stroke="#000" stroke-opacity=".4" stroke-width="0.16"/>';
    s += '<text x="0" y="' + (wy6 + 0.42) + '" text-anchor="middle" font-size="1.9" font-family="ui-sans-serif,system-ui" fill="#22262b">5</text>';
    s += '<rect x="-1.8" y="' + (wy6 - 1.9) + '" width="3.6" height="0.45" fill="#000" opacity=".22"/>';
  } else if (dl.date === 'daydate3') {
    s += '<rect x="' + (rr * 0.3) + '" y="-1.45" width="6.3" height="2.7" rx="0.25" fill="#f1efe8" stroke="#000" stroke-opacity=".4" stroke-width="0.16"/>';
    s += '<line x1="' + (rr * 0.3 + 2.6) + '" y1="-1.3" x2="' + (rr * 0.3 + 2.6) + '" y2="1.1" stroke="#000" stroke-opacity=".3" stroke-width="0.14"/>';
    s += '<text x="' + (rr * 0.3 + 1.25) + '" y="0.4" text-anchor="middle" font-size="1.55" font-family="ui-sans-serif,system-ui" fill="#22262b">TUE</text>';
    s += '<text x="' + (rr * 0.3 + 4.45) + '" y="0.42" text-anchor="middle" font-size="1.9" font-family="ui-sans-serif,system-ui" fill="#22262b">5</text>';
  } else if (dl.date === 'date430') {
    var wx = rr * 0.44, wy = rr * 0.44;
    s += '<rect x="' + (wx - 1.7) + '" y="' + (wy - 1.35) + '" width="3.4" height="2.7" rx="0.25" fill="#f1efe8" stroke="#000" stroke-opacity=".4" stroke-width="0.16"/>';
    s += '<text x="' + wx + '" y="' + (wy + 0.45) + '" text-anchor="middle" font-size="1.8" font-family="ui-sans-serif,system-ui" fill="#22262b">5</text>';
  }
  return s;
}

/* Which slot takes a numeral, and which numeral. null means "the marker style chosen for the
 * dial" — an applied baton, a printed one, a dot or nothing at all. */
function dialMarkerSlots(layout, numerals) {
  var out = [];
  var i;
  for (i = 0; i < 12; i++) out.push(null);
  if (layout === 'california') {
    out[0] = 'triangle';
    [1, 2, 10, 11].forEach(function (k) { out[k] = 'roman'; });
    [4, 5, 7, 8].forEach(function (k) { out[k] = 'arabic'; });
    [3, 6, 9].forEach(function (k) { out[k] = 'baton'; });
    return out;
  }
  if (layout === 'none' || numerals === 'none') return out;
  var num = numerals === 'roman' ? 'roman' : 'arabic';
  if (!layout || layout === 'full') {
    for (i = 0; i < 12; i++) out[i] = num;
    return out;
  }
  var at = { quarter: [0, 3, 6, 9], explorer: [3, 6, 9], even: [0, 2, 4, 6, 8, 10],
    six12: [0, 6], twelve: [0] }[layout] || [];
  at.forEach(function (k) { out[k] = num; });
  return out;
}

/* The marker style for a dial: `numerals` says whether numbers appear, `indices` what every
 * other position looks like. A design saved before the layout existed carries only `indices`,
 * so roman or arabic there still means numerals everywhere and nothing between them. */
function dialMarkerStyle(dl) {
  var style = dl.indices || 'applied';
  var legacy = style === 'roman' || style === 'arabic';
  var numerals = dl.numerals || (legacy ? style : 'none');
  return {
    base: legacy ? 'none' : style,
    numerals: numerals,
    slots: dialMarkerSlots(dl.layout || 'full', numerals)
  };
}

/* With numerals at every position, the plain-position batons stay on the outer ring and the
 * numerals sit just inside them. Other layouts keep batons only between the numerals. */
/* True when the design draws at least one hour numeral. A number layout of None, or numerals
 * of None, leaves no numeral slot, so the number size has nothing to print. */
function dialHasNumerals(dl) {
  return dialMarkerStyle(dl).slots.some(function (k) { return k === 'arabic' || k === 'roman'; });
}

function dialBaseKeptUnderNumerals(dl, st) {
  if ((dl.layout || 'full') !== 'full') return false;
  return st.base === 'applied' || st.base === 'printed' || st.base === 'baton';
}

function dialIndexKeepsBase(dl, st, i) {
  var slot = st && st.slots && st.slots[i];
  return (slot === 'arabic' || slot === 'roman') && dialBaseKeptUnderNumerals(dl, st);
}

/* The NH dial carries four feet in two pairs and the maker clips the pair the case does not
 * want, so which pair is kept is a property of the case's crown position: 12:08 / 12:38 for
 * a crown at 3, 12:12 / 12:42 for a crown at 4. */
function dialFeetPairFor(crownAngle) {
  var a = Number(crownAngle);
  var hour = a > 0 ? Math.round(a / 30) : 3;
  return hour === 4 ? 'Crown at 4' : 'Crown at 3';
}

/* The layout in words, for the maker's spec and the build sheet. Where a register covers a
 * position, the label says the marker is left off so the artwork and the spec agree. */
function dialMarkersLabel(dl) {
  var st = dialMarkerStyle(dl);
  var layout = dl.layout || 'full';
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var baseName = st.base === 'dots' ? 'printed dots'
    : st.base === 'applied' ? 'applied batons'
      : st.base === 'printed' ? 'printed batons' : '';
  var label;
  if (layout === 'none') {
    label = baseName ? cap(baseName) + ' · no numerals' : 'None';
  } else if (layout === 'california') {
    label = 'California · Roman ' + '10–2, Arabic 4–8, batons at 3, 6, 9, triangle at 12';
  } else if (st.numerals === 'none') {
    label = baseName ? cap(baseName) + ' · every position' : 'None';
  } else {
    var kind = st.numerals === 'roman' ? 'Roman numerals' : 'Arabic numerals';
    if (layout === 'full') {
      label = kind + ' at every position' +
        (baseName ? (dialBaseKeptUnderNumerals(dl, st) ? ' · ' + baseName + ' kept' : '') : '');
    } else {
      var where = { quarter: '3, 6, 9 and 12', explorer: '3, 6 and 9',
        even: '12, 2, 4, 6, 8 and 10', six12: '12 and 6', twelve: '12' }[layout] || layout;
      label = kind + ' at ' + where + (baseName ? ' · ' + baseName + ' between' : ' · nothing between');
    }
  }
  var hidden = dialIndexHidden(dl);
  var covered = [];
  for (var i = 0; i < 12; i++) if (hidden[i]) covered.push(i === 0 ? '12' : String(i));
  if (covered.length) {
    var list = covered.length === 1 ? covered[0]
      : covered.length === 2 ? covered[0] + ' and ' + covered[1]
        : covered.slice(0, -1).join(', ') + ' and ' + covered[covered.length - 1];
    label += ' · left off where the registers cover ' + list;
  }
  return label;
}

/* The hour position a date window takes, so no marker or numeral is drawn under it. The date
 * and day-date windows sit at 3 and the overlay window at 6; the 4:30 window sits between 4
 * and 5 and takes no hour position. */
function dialDateSlot(dl) {
  var d = dl && dl.date;
  return d === 'date3' || d === 'daydate3' ? 3 : d === 'date6' ? 6 : -1;
}

var DIAL_ROMAN_HOURS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
var DIAL_ARABIC_HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

/* The radius the marker ring sits on: a square dial's markers sit inside its flats, so they
 * clear the corners. */
function dialIndexRim(dl, rr) {
  var r = typeof rr === 'number' && isFinite(rr) ? rr : (Number(dl && dl.dia) || 0) / 2;
  return dialShapeOf(dl) === 'square' ? r * 0.9 : r;
}

/* One hour position's marker, measured once for every reader: dialIndexSvg draws it,
 * dialIndexHidden tests it against the register discs, and dialLayoutMarkers reports where it
 * sits. Returns null when the position carries the date window or no marker. The marker radii,
 * widths and shapes live here and nowhere else, so the three cannot drift apart. */
function dialIndexShapeKind(dl, i, rim, kind, st) {
  if (!kind || kind === 'none') return null;
  var deg = i * 30;
  function rotated(pts) {
    return pts.map(function (pt) { return dialRotatePoint(pt[0], pt[1], deg); });
  }
  if (kind === 'dots') {
    var cy = -(rim - 2.4);
    var p = dialRotatePoint(0, cy, deg);
    return { kind: 'dots', shape: 'circle', deg: deg,
      circle: { x: p.x, y: p.y, r: 0.62 },
      dot: { cy: cy, r: 0.62, lumeR: 0.32 } };
  }
  if (kind === 'triangle') {
    var tri = [[0, -(rim - 1.4)], [-1.5, -(rim - 3.2)], [1.5, -(rim - 3.2)]];
    var triLume = [[0, -(rim - 1.9)], [-0.85, -(rim - 2.9)], [0.85, -(rim - 2.9)]];
    return { kind: 'triangle', shape: 'poly', deg: deg,
      points: rotated(tri), triangle: { points: tri, lume: triLume } };
  }
  if (kind === 'roman' || kind === 'arabic') {
    var ang = deg * Math.PI / 180;
    var cx = Math.sin(ang) * (rim - 3.1);
    var cyNum = -Math.cos(ang) * (rim - 3.1);
    var fs = Math.round((i % 3 === 0 ? 3.3 : 2.9) * dialNumScale(dl) * 100) / 100;
    var text = kind === 'roman' ? DIAL_ROMAN_HOURS[i] : DIAL_ARABIC_HOURS[i];
    var w = dialTextWidth(text, fs, 0);
    var h = fs * 0.78;
    return { kind: kind, shape: 'box',
      text: { value: text, x: cx, y: cyNum, size: fs },
      box: { left: cx - w / 2, right: cx + w / 2, top: cyNum - h / 2, bottom: cyNum + h / 2 } };
  }
  var applied = kind === 'applied' || (kind === 'baton' && st.base === 'applied');
  var bw = applied ? 1.05 : 0.7;
  var len = applied ? 2.6 : 2.0;
  var baseY = -(rim - 1.5);
  var rect = [[-bw / 2, baseY - len], [bw / 2, baseY - len], [bw / 2, baseY], [-bw / 2, baseY]];
  return { kind: kind, shape: 'poly', deg: deg,
    points: rotated(rect), baton: { w: bw, len: len, baseY: baseY, applied: applied } };
}

function dialIndexShape(dl, i, rim, st) {
  if (i === dialDateSlot(dl)) return null;
  st = st || dialMarkerStyle(dl);
  return dialIndexShapeKind(dl, i, rim, st.slots[i] || st.base, st);
}

function dialIndexBaseShape(dl, i, rim, st) {
  if (i === dialDateSlot(dl) || !dialIndexKeepsBase(dl, st, i)) return null;
  return dialIndexShapeKind(dl, i, rim, st.base, st);
}

function dialIndexPointsAttr(pts) {
  return pts.map(function (pt) { return pt[0] + ',' + pt[1]; }).join(' ');
}

/* A marker a register disc covers sits half under the subdial, so the designer leaves it off.
 * Each marker's shape comes from dialIndexShape, the same one dialIndexSvg draws. */
function dialMarkerHitsRegisters(dl, marker, regs) {
  if (!marker) return false;
  if (!regs) {
    if (!dl || !dl.subdials) return false;
    regs = dialRegisters(dl);
  }
  for (var k = 0; k < regs.spots.length; k++) {
    var spot = regs.spots[k];
    if (marker.shape === 'circle') {
      var dx = marker.circle.x - spot.x, dy = marker.circle.y - spot.y;
      var reach = marker.circle.r + regs.r;
      if (dx * dx + dy * dy < reach * reach) return true;
    } else if (marker.shape === 'box') {
      if (dialCircleHitsBox(spot.x, spot.y, regs.r, marker.box)) return true;
    } else if (dialCircleHitsPoly(spot.x, spot.y, regs.r, marker.points)) return true;
  }
  return false;
}

/* The hour positions whose marker a register disc covers. */
function dialIndexHidden(dl) {
  var hidden = [];
  if (!dl || !dl.subdials) return hidden;
  var regs = dialRegisters(dl);
  var rim = dialIndexRim(dl);
  var st = dialMarkerStyle(dl);
  for (var i = 0; i < 12; i++) {
    hidden.push(dialMarkerHitsRegisters(dl, dialIndexShape(dl, i, rim, st), regs));
  }
  return hidden;
}

function dialIndexMarkerSvg(marker, dl, accent, ink, lume) {
  if (marker.kind === 'dots') {
    return '<g transform="rotate(' + marker.deg + ')">' +
      '<circle cy="' + marker.dot.cy + '" r="' + marker.dot.r + '" fill="' + ink + '"/>' +
      (lume ? '<circle cy="' + marker.dot.cy + '" r="' + marker.dot.lumeR + '" fill="' + lume + '"/>' : '') +
      '</g>';
  }
  if (marker.kind === 'triangle') {
    return '<g transform="rotate(' + marker.deg + ')">' +
      '<polygon points="' + dialIndexPointsAttr(marker.triangle.points) + '" fill="' + ink + '"/>' +
      (lume ? '<polygon points="' + dialIndexPointsAttr(marker.triangle.lume) + '" fill="' + lume + '"/>' : '') +
      '</g>';
  }
  if (marker.kind === 'roman' || marker.kind === 'arabic') {
    return '<text x="' + marker.text.x.toFixed(2) + '" y="' + marker.text.y.toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
      marker.text.size + '" font-family="' +
      (marker.kind === 'roman' ? 'Georgia, Times, serif' : dialFontFamily(dl.font)) + '" fill="' + ink + '">' +
      marker.text.value + '</text>';
  }
  var b = marker.baton;
  return '<g transform="rotate(' + marker.deg + ')">' +
    '<rect x="' + (-b.w / 2) + '" y="' + (b.baseY - b.len) + '" width="' + b.w + '" height="' + b.len + '" rx="0.14" fill="' + (b.applied ? accent : ink) + '"/>' +
    (b.applied && lume ? '<rect x="' + (-b.w / 2 + 0.22) + '" y="' + (b.baseY - b.len + 0.45) + '" width="' + (b.w - 0.44) + '" height="' + (b.len - 0.9) + '" fill="' + lume + '" opacity=".9"/>' : '') +
    '</g>';
}

function dialIndexSvg(dl, rr) {
  var st = dialMarkerStyle(dl);
  var accent = dl.accent;
  var ink = dialPrintInk(dl);
  var lume = dialLumeColor(dl.lume);
  var hidden = dialIndexHidden(dl);
  var rim = dialIndexRim(dl, rr);
  var regs = dl.subdials ? dialRegisters(dl) : null;
  var s = '';
  for (var i = 0; i < 12; i++) {
    var base = dialIndexBaseShape(dl, i, rim, st);
    if (base && !dialMarkerHitsRegisters(dl, base, regs)) {
      s += dialIndexMarkerSvg(base, dl, accent, ink, lume);
    }
    var marker = dialIndexShape(dl, i, rim, st);
    if (!marker || hidden[i]) continue;
    s += dialIndexMarkerSvg(marker, dl, accent, ink, lume);
  }
  return s;
}

function dialGmtTrackSvg(dl, rr) {
  if (!dl.gmtTrack) return '';
  var ink = dialPrintInk(dl);
  var s = '';
  for (var i = 0; i < 24; i++) {
    var major = i % 6 === 0;
    s += '<line x1="0" y1="' + (-(rr - 4.5)) + '" x2="0" y2="' + (-(rr - 4.5 - (major ? 1.0 : 0.55))) + '" transform="rotate(' + (i * 15) + ')" stroke="' + ink + '" stroke-opacity="' + (major ? '.85' : '.36') + '" stroke-width="' + (major ? '.2' : '.1') + '"/>';
  }
  [0, 6, 12, 18].forEach(function (n) {
    s += '<g transform="rotate(' + (n * 15) + ')"><text y="' + (-(rr - 6.2)) + '" text-anchor="middle" dominant-baseline="middle" font-size="1.5" font-family="ui-sans-serif,system-ui" fill="' + ink + '" fill-opacity=".82">' + (n === 0 ? '24' : n) + '</text></g>';
  });
  return s;
}

/* The dial's own lettering. A 6-9-12 face has registers on the 12 and 6 axis, so its text
 * goes into the band between the register and the marker ring instead of across the disc —
 * with a register colour of its own, text over a register is unreadable. */
/* Relative luminance (WCAG) of a #rgb or #rrggbb colour, or null when it is not one. */
function dialLuminance(hex) {
  var s = String(hex || '').trim().replace('#', '');
  if (s.length === 3) s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  var ch = [0, 2, 4].map(function (i) {
    var v = parseInt(s.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function dialContrast(a, b) {
  var la = dialLuminance(a), lb = dialLuminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/* Printed ink follows the base when it has to. The print ink (or accent) is picked for the
 * markers and can be as light as an ivory field, which left the brand and sub lines invisible;
 * so a light dial takes a dark line and a dark dial a light one, and the chosen ink is kept
 * whenever it already reads. */
/* A print-ink value from a design: a six-digit hex colour in lower case, or null. */
function dialInkHex(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : null;
}

/* Printed work uses the chosen print ink, or the accent when the design names none. Applied
 * markers stay on the accent metal; text, numerals, tracks, printed markers and register scales
 * take this ink. */
function dialPrintInk(dl) {
  return dialInkHex(dl && dl.ink) || (dl && dl.accent);
}

/* The reference line for a print ink: a metal ink names its own Pantone ink family, any other
 * ink prints the nearest Pantone Solid Coated / RAL match. Print ink has no picked swatch, so
 * this line never says "chosen swatch". */
function dialInkRefLine(ink) {
  var hex = dialInkHex(ink);
  if (!hex) return '';
  var metal = DIAL_PRINT_METALS[hex];
  if (metal) return hex.toUpperCase() + ' · ' + metal;
  var ref = colourRefFor(hex, null);
  if (!ref) return hex.toUpperCase();
  return hex.toUpperCase() + ' · Pantone ' + ref.pantone + ' · ' + ref.ral;
}

var DIAL_INK_ON_LIGHT = '#20242a';
var DIAL_INK_ON_DARK = '#eef1f4';
var DIAL_INK_CONTRAST = 3;
function dialTextInk(dl) {
  var ink = dialPrintInk(dl);
  var c = dialContrast(ink, dl.color);
  if (c !== null && c >= DIAL_INK_CONTRAST) return ink;
  var base = dialLuminance(dl.color);
  return base !== null && base > 0.45 ? DIAL_INK_ON_LIGHT : DIAL_INK_ON_DARK;
}

/* What a maker would print too faint to read, said before a quote is asked for: the print ink
 * on the base, applied markers on the base, and the register scales on their own plate. Text at
 * 12 and 6 already drops to a readable light or dark ink, so a low print ink says which printed
 * parts keep it and what the text switches to. Every check uses the same 3:1 floor as the text
 * fallback and returns plain sentences in a stable order; both designers show the same list. */
function dialReadabilityNotes(part) {
  if (!part) return [];
  var notes = [];
  var base = part.color;
  var ink = dialPrintInk(part);
  var st = dialMarkerStyle(part);
  var dateSlot = dialDateSlot(part);
  var hidden = dialIndexHidden(part);
  var printedMarks = false;
  var numerals = false;
  var applied = false;
  for (var i = 0; i < 12; i++) {
    if (i !== dateSlot && dialIndexKeepsBase(part, st, i) &&
        !dialMarkerHitsRegisters(part, dialIndexBaseShape(part, i, dialIndexRim(part), st), null)) {
      if (st.base === 'applied') applied = true;
      else printedMarks = true;
    }
    if (i === dateSlot || hidden[i]) continue;
    var kind = st.slots[i] || st.base;
    if (!kind || kind === 'none') continue;
    if (kind === 'applied' || (kind === 'baton' && st.base === 'applied')) applied = true;
    else if (kind === 'roman' || kind === 'arabic') numerals = true;
    else printedMarks = true;
  }
  function hex(v) { return String(v || '').toUpperCase(); }
  function ratio(c) { return c.toFixed(1) + ':1'; }
  function joinList(list) {
    if (list.length <= 1) return list[0] || '';
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  var inkC = dialContrast(ink, base);
  if (inkC !== null && inkC < DIAL_INK_CONTRAST) {
    var msg = (part.ink ? 'Print ink ' : 'Print ink (matched to the index colour) ') + hex(ink) +
      ' is only ' + ratio(inkC) + ' against the base ' + hex(base) +
      ' (below ' + DIAL_INK_CONTRAST + ':1).';
    var uses = [];
    if (printedMarks) uses.push('printed markers');
    if (numerals) uses.push('printed numerals');
    if (part.track !== false) uses.push('the minute track');
    if (part.gmtTrack) uses.push('the 24-hour track');
    if (uses.length) msg += ' It will look faint on ' + joinList(uses) + '.';
    var textInk = dialTextInk(part);
    if ((part.brand || part.sub) && textInk && String(textInk).toLowerCase() !== String(ink || '').toLowerCase()) {
      msg += ' Text switches to ' + hex(textInk) + ' so it stays readable.';
    }
    notes.push(msg);
  }

  if (applied) {
    var markerC = dialContrast(part.accent, base);
    if (markerC !== null && markerC < DIAL_INK_CONTRAST) {
      notes.push('Applied markers ' + hex(part.accent) + ' are only ' + ratio(markerC) +
        ' against the base ' + hex(base) + ' (below ' + DIAL_INK_CONTRAST + ':1).');
    }
  }

  if (part.subdials) {
    var plate = part.subColor || (dialLuminance(base) !== null ? dialShade(base, -0.07) : base);
    var regC = dialContrast(ink, plate);
    if (regC !== null && regC < DIAL_INK_CONTRAST) {
      notes.push('Register scales ' + hex(ink) + ' are only ' + ratio(regC) +
        ' against the register colour ' + hex(plate) + ' (below ' + DIAL_INK_CONTRAST + ':1).');
    }
  }
  return notes;
}

/* Layout and surface warnings: long lettering against the parts it can run into, lume against
 * the base, and print over a dial face image. Contrast alone does not catch a name that reaches
 * a marker or register, and a pale lume or a full-face image can hide print that reads well on
 * the base colour. Geometry is measured from the same numbers dialFaceSvg draws with, and the
 * lettering width is an estimate for uppercase sans/serif at the drawn font size. */
function dialGlyphEms(ch) {
  if (ch === ' ') return 0.30;
  if ('I1.,:;|!\'’'.indexOf(ch) !== -1) return 0.32;
  if ('MW@'.indexOf(ch) !== -1) return 0.86;
  if (ch === 'J') return 0.52;
  if (ch === 'L') return 0.50;
  if (/[0-9]/.test(ch)) return 0.58;
  return 0.62;
}

function dialTextWidth(text, size, spacing) {
  var s = String(text || '').toUpperCase();
  var total = 0;
  for (var i = 0; i < s.length; i++) total += dialGlyphEms(s.charAt(i));
  return total * size + Math.max(0, s.length - 1) * Math.max(0, spacing || 0);
}

function dialTextBox(text, size, spacing, cx, cy) {
  var w = dialTextWidth(text, size, spacing);
  var h = size * 0.78;
  return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2, width: w };
}

function dialBoxesOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function dialCircleHitsBox(cx, cy, r, b) {
  var x = Math.max(b.left, Math.min(cx, b.right));
  var y = Math.max(b.top, Math.min(cy, b.bottom));
  var dx = cx - x, dy = cy - y;
  return dx * dx + dy * dy < r * r;
}

function dialRotatePoint(x, y, deg) {
  var a = deg * Math.PI / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

/* True when a circle (a register disc) meets a convex polygon (a rotated baton or the
 * triangle): a vertex inside the disc, the centre inside the polygon, or an edge closer than
 * the radius. */
function dialCircleHitsPoly(cx, cy, r, pts) {
  var i, j;
  for (i = 0; i < pts.length; i++) {
    var dx = pts[i].x - cx, dy = pts[i].y - cy;
    if (dx * dx + dy * dy < r * r) return true;
  }
  var inside = false;
  for (i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if (((pts[i].y > cy) !== (pts[j].y > cy)) &&
        (cx < (pts[j].x - pts[i].x) * (cy - pts[i].y) / (pts[j].y - pts[i].y) + pts[i].x)) {
      inside = !inside;
    }
  }
  if (inside) return true;
  for (i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var ax = pts[j].x, ay = pts[j].y, bx = pts[i].x, by = pts[i].y;
    var ex = bx - ax, ey = by - ay;
    var len2 = ex * ex + ey * ey;
    var t = len2 ? Math.max(0, Math.min(1, ((cx - ax) * ex + (cy - ay) * ey) / len2)) : 0;
    var qx = ax + t * ex - cx, qy = ay + t * ey - cy;
    if (qx * qx + qy * qy < r * r) return true;
  }
  return false;
}

/* True when a convex polygon (a rotated baton or the triangle) meets an axis-aligned text box.
 * Separating axes are the box's own axes and each polygon edge normal. */
function dialConvexPolyBox(poly, box) {
  var boxPts = [
    { x: box.left, y: box.top }, { x: box.right, y: box.top },
    { x: box.right, y: box.bottom }, { x: box.left, y: box.bottom }
  ];
  var axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  for (var i = 0; i < poly.length; i++) {
    var a = poly[i], b = poly[(i + 1) % poly.length];
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len) axes.push({ x: -dy / len, y: dx / len });
  }
  function span(pts, axis) {
    var lo = Infinity, hi = -Infinity;
    for (var j = 0; j < pts.length; j++) {
      var p = pts[j].x * axis.x + pts[j].y * axis.y;
      if (p < lo) lo = p;
      if (p > hi) hi = p;
    }
    return [lo, hi];
  }
  for (var k = 0; k < axes.length; k++) {
    var sa = span(boxPts, axes[k]), sb = span(poly, axes[k]);
    if (sb[1] < sa[0] || sa[1] < sb[0]) return false;
  }
  return true;
}

/* Each marker as dialIndexSvg draws it, named by its hour position. dialIndexShape supplies
 * the box, circle or polygon so the layout warnings measure the same marker the artwork uses. */
function dialLayoutMarkers(part) {
  var rim = dialIndexRim(part);
  var st = dialMarkerStyle(part);
  var hidden = dialIndexHidden(part);
  var out = [];
  for (var i = 0; i < 12; i++) {
    if (hidden[i]) continue;
    var marker = dialIndexShape(part, i, rim, st);
    if (!marker) continue;
    var hour = i === 0 ? '12' : String(i);
    if (marker.shape === 'circle') {
      out.push({ type: 'circle', x: marker.circle.x, y: marker.circle.y, r: marker.circle.r,
        label: 'the ' + hour + " o'clock dot" });
    } else if (marker.shape === 'box') {
      out.push({ type: 'box', label: 'the ' + hour + " o'clock numeral", box: marker.box });
    } else {
      out.push({ type: 'poly', points: marker.points,
        label: 'the ' + hour + " o'clock " + (marker.kind === 'triangle' ? 'triangle' : 'marker') });
    }
  }
  return out;
}

function dialLayoutDateBox(part) {
  var rr = part.dia / 2;
  var d = part.date;
  if (d === 'date3') return { left: rr * 0.46, right: rr * 0.46 + 3.4, top: -1.45, bottom: 1.25 };
  if (d === 'daydate3') return { left: rr * 0.3, right: rr * 0.3 + 6.3, top: -1.45, bottom: 1.25 };
  if (d === 'date6') {
    var wy6 = rr * 0.46;
    return { left: -1.7, right: 1.7, top: wy6 - 1.45, bottom: wy6 + 1.25 };
  }
  if (d === 'date430') {
    var wx = rr * 0.44, wy = rr * 0.44;
    return { left: wx - 1.7, right: wx + 1.7, top: wy - 1.35, bottom: wy + 1.35 };
  }
  return null;
}

function dialLayoutLogoBox(part) {
  var l = part.logo;
  if (!l || !l.data) return null;
  var rr = part.dia / 2;
  var w = dialLogoWidth(l, part);
  var ratio = (l.w && l.h) ? l.h / l.w : 1;
  var h = w * ratio;
  var cx = 0, cy = 0;
  var pos = dialLogoPlacement(l.pos, part.subdials);
  if (pos === 'top') cy = -(rr * 0.72);
  else if (pos === 'bottom') cy = rr * 0.72;
  else if (pos === 'custom') { cx = Number(l.x) || 0; cy = Number(l.y) || 0; }
  return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
}

function dialLayoutNotes(part) {
  if (!part) return [];
  var notes = [];
  var rr = part.dia / 2;
  var st = dialMarkerStyle(part);
  var dateSlot = dialDateSlot(part);
  var markers = dialLayoutMarkers(part);
  var registers = [];
  if (part.subdials) {
    var regs = dialRegisters(part);
    var regHour = { 0: '12', 90: '3', 180: '6', 270: '9' };
    registers = regs.spots.map(function (spot) {
      return { x: spot.x, y: spot.y, r: regs.r, label: 'the ' + (regHour[spot.deg] || spot.deg) + " o'clock register" };
    });
  }
  var dateBox = dialLayoutDateBox(part);
  var logoBox = dialLayoutLogoBox(part);
  function joinList(list) {
    if (list.length <= 1) return list[0] || '';
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function hitsFor(box) {
    var hits = [];
    function add(label) { if (hits.indexOf(label) < 0) hits.push(label); }
    markers.forEach(function (m) {
      var hit = m.type === 'circle' ? dialCircleHitsBox(m.x, m.y, m.r, box)
        : m.type === 'box' ? dialBoxesOverlap(box, m.box) : dialConvexPolyBox(m.points, box);
      if (hit) add(m.label);
    });
    registers.forEach(function (r) {
      if (dialCircleHitsBox(r.x, r.y, r.r, box)) add(r.label);
    });
    if (dateBox && dialBoxesOverlap(box, dateBox)) add('the date window');
    if (logoBox && dialBoxesOverlap(box, logoBox)) add('the logo');
    return hits;
  }

  var regs6912 = part.subdials === '6912' ? dialRegisters(part) : null;
  var textY = regs6912 ? regs6912.dist + regs6912.r + rr * 0.06 : 0;
  var lines = [];
  var brand = String(part.brand || '').trim();
  var sub = String(part.sub || '').trim();
  var textScale = dialTextScale(part);
  if (brand) {
    lines.push({ role: 'Brand text', text: brand.toUpperCase(),
      box: dialTextBox(brand, rr * (regs6912 ? 0.10 : 0.135) * textScale, rr * 0.02 * textScale, 0,
        regs6912 ? -textY : -(rr * 0.5)) });
  }
  if (sub) {
    lines.push({ role: 'Sub text', text: sub.toUpperCase(),
      box: dialTextBox(sub, rr * (regs6912 ? 0.07 : 0.085) * textScale, rr * 0.014 * textScale, 0,
        dialSubTextY(part, rr)) });
  }
  lines.forEach(function (line) {
    var hits = hitsFor(line.box);
    if (!hits.length) return;
    notes.push(line.role + ' "' + line.text + '" is about ' + line.box.width.toFixed(1) +
      ' mm wide and runs into ' + joinList(hits) + '.');
  });

  /* Enlarged numerals are checked against the batons kept under them and against each other.
   * The standard 100% size has its clear gaps by design, so these notes only speak after an
   * enlargement. */
  if (dialNumScale(part) > 1) {
    var sizeRim = dialIndexRim(part);
    var sizeHidden = dialIndexHidden(part);
    var baseLabel = st.base === 'dots' ? 'printed dots'
      : st.base === 'applied' ? 'applied batons'
        : st.base === 'printed' ? 'printed batons' : st.base === 'baton' ? 'batons' : '';
    var numBoxes = [];
    var batonHits = [];
    for (var ni = 0; ni < 12; ni++) {
      if (ni === dateSlot || sizeHidden[ni]) continue;
      var numShape = dialIndexShape(part, ni, sizeRim, st);
      if (!numShape || numShape.shape !== 'box') continue;
      numBoxes.push({ i: ni, box: numShape.box });
      var baseShape = dialIndexBaseShape(part, ni, sizeRim, st);
      if (!baseShape || dialMarkerHitsRegisters(part, baseShape, null)) continue;
      var baseHit = baseShape.shape === 'circle'
        ? dialCircleHitsBox(baseShape.circle.x, baseShape.circle.y, baseShape.circle.r, numShape.box)
        : baseShape.shape === 'box'
          ? dialBoxesOverlap(baseShape.box, numShape.box)
          : dialConvexPolyBox(baseShape.points, numShape.box);
      if (baseHit) batonHits.push(ni === 0 ? '12' : String(ni));
    }
    var sizeWord = dialSizePct(part, 'numberSize') + '%';
    if (batonHits.length && baseLabel) {
      notes.push('Hour numerals at ' + sizeWord + ' overlap the ' + baseLabel + ' at ' +
        (batonHits.length === numBoxes.length ? 'every numbered position' : joinList(batonHits)) + '.');
    }
    var selfHits = [];
    for (var na = 0; na < numBoxes.length; na++) {
      for (var nb = na + 1; nb < numBoxes.length; nb++) {
        if (!dialBoxesOverlap(numBoxes[na].box, numBoxes[nb].box)) continue;
        [numBoxes[na].i, numBoxes[nb].i].forEach(function (idx) {
          var label = idx === 0 ? '12' : String(idx);
          if (selfHits.indexOf(label) < 0) selfHits.push(label);
        });
      }
    }
    if (selfHits.length) {
      selfHits.sort(function (a, b) {
        return (a === '12' ? 0 : Number(a)) - (b === '12' ? 0 : Number(b));
      });
      notes.push('Hour numerals at ' + sizeWord + ' overlap each other at ' +
        (selfHits.length === numBoxes.length ? 'every numbered position' : joinList(selfHits)) + '.');
    }
  }

  var lumeUsed = false;
  var hiddenMarkers = dialIndexHidden(part);
  for (var i = 0; i < 12; i++) {
    if (i !== dateSlot && dialIndexKeepsBase(part, st, i) && st.base === 'applied' &&
        !dialMarkerHitsRegisters(part, dialIndexBaseShape(part, i, dialIndexRim(part), st), null)) {
      lumeUsed = true;
    }
    if (i === dateSlot || hiddenMarkers[i]) continue;
    var kind = st.slots[i] || st.base;
    if (!kind || kind === 'none') continue;
    if (kind === 'dots' || kind === 'triangle' || kind === 'applied' || (kind === 'baton' && st.base === 'applied')) lumeUsed = true;
  }
  var lumeHex = part.lume && part.lume !== 'none' ? dialLumeColor(part.lume) : null;
  if (lumeUsed && lumeHex) {
    var lumeC = dialContrast(lumeHex, part.color);
    if (lumeC !== null && lumeC < DIAL_INK_CONTRAST) {
      notes.push(labelOf(DIAL_LUME, part.lume) + ' lume ' + String(lumeHex).toUpperCase() +
        ' is only ' + lumeC.toFixed(1) + ':1 against the base ' + String(part.color || '').toUpperCase() +
        ' (below ' + DIAL_INK_CONTRAST + ':1); it will be faint in daylight.');
    }
  }

  if (part.face && part.face.data) {
    var hasPrint = !!(brand || sub) || part.track !== false || !!part.gmtTrack || !!part.subdials || markers.length > 0;
    if (hasPrint) {
      notes.push('A dial face image sits under the print, so the base colour ' +
        String(part.color || '').toUpperCase() + ' does not show its contrast; check the lettering, markers, tracks and lume against the image itself.');
    }
  }
  return notes;
}

/* The warning boxes both designers draw, kept here so their wording and escaping stay one copy. */
function dialLayoutHtml(notes) {
  if (!notes.length) return '';
  return '<strong>Layout check</strong><ul>' + notes.map(function (n) {
    return '<li>' + dialEsc(n) + '</li>';
  }).join('') + '</ul>';
}

function dialReadabilityHtml(notes) {
  if (!notes.length) return '';
  return '<strong>Readability check</strong><ul>' + notes.map(function (n) {
    return '<li>' + dialEsc(n) + '</li>';
  }).join('') + '</ul>';
}

/* Text at 6 sits above a 6 o'clock date window: the default sub line would otherwise print
 * straight across the aperture. The 6-9-12 face already moves both lines outside its cluster. */
function dialSubTextY(dl, rr) {
  var regs = dl && dl.subdials === '6912' ? dialRegisters(dl) : null;
  if (regs) return regs.dist + regs.r + rr * 0.06;
  if (dl && dl.date === 'date6') return rr * 0.28;
  return rr * 0.52;
}

function dialTextSvg(dl, rr) {
  var family = dialFontFamily(dl.font);
  var ink = dialTextInk(dl);
  var regs = dl.subdials === '6912' ? dialRegisters(dl) : null;
  var textY = regs ? regs.dist + regs.r + rr * 0.06 : 0;
  var subY = dialSubTextY(dl, rr);
  var textScale = dialTextScale(dl);
  var brandSize = rr * (regs ? 0.10 : 0.135) * textScale;
  var subSize = rr * (regs ? 0.07 : 0.085) * textScale;
  var s = '';
  if (dl.brand) {
    s += '<text y="' + (regs ? -textY : -(rr * 0.5)).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
      brandSize.toFixed(2) + '" letter-spacing="' + (rr * 0.02 * textScale).toFixed(2) + '" font-family="' + family +
      '" fill="' + ink + '" fill-opacity=".92">' + dialEsc(String(dl.brand).toUpperCase()) + '</text>';
  }
  if (dl.sub) {
    s += '<text y="' + subY.toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
      subSize.toFixed(2) + '" letter-spacing="' + (rr * 0.014 * textScale).toFixed(2) + '" font-family="' + family +
      '" fill="' + ink + '" fill-opacity=".75">' + dialEsc(String(dl.sub).toUpperCase()) + '</text>';
  }
  return s;
}

/* Where an emblem can sit. A 6-9-12 face spends the band above its 12 register and below its
 * 6 register on the printed text and the rest on the marker ring, so a top or bottom logo there
 * would print over the brand or the rim: it goes to the dial centre, the one printed-clear spot
 * that layout has. A custom position is the user's own, and the other layouts are unchanged. */
function dialLogoPlacement(pos, subdials) {
  var p = pos || 'top';
  if (p === 'custom') return p;
  return subdials === '6912' ? 'center' : p;
}

/* A centred emblem has to stay inside the clear disc the registers leave at the middle: the
 * nearest of them starts dist - r from the centre on every layout, and 0.1 mm of ink gap is the
 * least this allows. A wider one is cut back so it can never print over a register. */
function dialLogoWidth(l, dl) {
  var w = Math.max(2, Math.min(Number(l.size) || 6, dl.dia * 0.6));
  if (!dl.subdials || dialLogoPlacement(l.pos, dl.subdials) !== 'center') return w;
  var ratio = (l.w && l.h) ? l.h / l.w : 1;
  var regs = dialRegisters(dl);
  var room = regs.dist - regs.r - 0.1;
  var widest = 2 * room / Math.sqrt(1 + ratio * ratio);
  /* The drawing writes two decimals, so the cap is floored to keep that rounding from
   * eating the gap it was just measured to leave. */
  return Math.min(w, Math.max(2, Math.floor(widest * 100) / 100));
}

function dialLogoSvg(dl) {
  var l = dl.logo;
  if (!l || !l.data) return '';
  var rr = dl.dia / 2;
  var w = dialLogoWidth(l, dl);
  var ratio = (l.w && l.h) ? l.h / l.w : 1;
  var h = w * ratio;
  var cx = 0, cy = 0;
  var pos = dialLogoPlacement(l.pos, dl.subdials);
  if (pos === 'top') cy = -(rr * 0.72);
  else if (pos === 'bottom') cy = rr * 0.72;
  else if (pos === 'custom') { cx = Number(l.x) || 0; cy = Number(l.y) || 0; }
  return '<image x="' + (cx - w / 2).toFixed(2) + '" y="' + (cy - h / 2).toFixed(2) +
    '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) +
    '" preserveAspectRatio="xMidYMid meet" href="' + dialEsc(l.data) +
    '" xlink:href="' + dialEsc(l.data) + '"/>';
}

/* ---------------- engraved fields ----------------
 * Each generator returns one path's worth of `d` data, in millimetres, around 0,0. The
 * whole field is clipped to the dial circle by `dialPatternSvg`, so every shape can be
 * drawn past the rim and the trim line stays clean. */

function dialPatternRays(rr, step) {
  var count = Math.max(48, Math.min(360, Math.round(360 / (step * 1.5))));
  var d = '';
  for (var i = 0; i < count; i++) {
    var a = i * 360 / count * Math.PI / 180;
    d += 'M0 0L' + (Math.sin(a) * rr).toFixed(2) + ' ' + (-Math.cos(a) * rr).toFixed(2);
  }
  return d;
}

function dialPatternWaves(rr, step) {
  var amp = step * 0.32;
  var half = step * 1.4;
  var across = Math.max(0.4, step / 8);
  var d = '';
  for (var y = -rr + step / 2; y <= rr; y += step) {
    var first = true;
    for (var x = -rr; x <= rr; x += across) {
      d += (first ? 'M' : 'L') + x.toFixed(2) + ' ' + (y + amp * Math.sin(Math.PI * x / half)).toFixed(2);
      first = false;
    }
  }
  return d;
}

function dialPatternHobnail(rr, step) {
  var span = Math.ceil(rr / step) + 1;
  var d = '';
  for (var k = -span; k <= span; k++) {
    var o = k * step;
    d += 'M' + (-rr).toFixed(2) + ' ' + (o - rr).toFixed(2) + 'L' + rr.toFixed(2) + ' ' + (o + rr).toFixed(2);
    d += 'M' + (-rr).toFixed(2) + ' ' + (o + rr).toFixed(2) + 'L' + rr.toFixed(2) + ' ' + (o - rr).toFixed(2);
  }
  return d;
}

function dialPatternBarleycorn(rr, step) {
  var rx = step * 0.52;
  var ry = step * 0.28;
  var rowH = step * 0.62;
  var d = '';
  var row = 0;
  for (var y = -rr; y <= rr + rowH; y += rowH, row++) {
    var offset = row % 2 ? step / 2 : 0;
    for (var x = -rr - step; x <= rr + step; x += step) {
      var cx = x + offset;
      d += 'M' + (cx - rx).toFixed(2) + ' ' + y.toFixed(2) +
        'a' + rx.toFixed(2) + ' ' + ry.toFixed(2) + ' 0 1 0 ' + (2 * rx).toFixed(2) + ' 0' +
        'a' + rx.toFixed(2) + ' ' + ry.toFixed(2) + ' 0 1 0 ' + (-2 * rx).toFixed(2) + ' 0';
    }
  }
  return d;
}

function dialPatternBasket(rr, step) {
  var cell = step * 3;
  var gap = Math.max(0.45, step / 6);
  var n = Math.ceil(rr / cell) + 1;
  var d = '';
  for (var gy = -n; gy <= n; gy++) {
    for (var gx = -n; gx <= n; gx++) {
      var x0 = gx * cell;
      var y0 = gy * cell;
      var across = ((gx + gy) % 2 + 2) % 2 === 0;
      for (var t = cell * 0.12; t < cell; t += gap + 0.28) {
        d += across
          ? 'M' + (x0 + cell * 0.08).toFixed(2) + ' ' + (y0 + t).toFixed(2) +
            'L' + (x0 + cell * 0.92).toFixed(2) + ' ' + (y0 + t).toFixed(2)
          : 'M' + (x0 + t).toFixed(2) + ' ' + (y0 + cell * 0.08).toFixed(2) +
            'L' + (x0 + t).toFixed(2) + ' ' + (y0 + cell * 0.92).toFixed(2);
      }
    }
  }
  return d;
}

/* The field, cut to the dial: one dark pass and one light pass .09 mm off it, which is what
 * reads as an engraved line rather than a printed one. */
function dialPatternSvg(dl, rr) {
  var pattern = dl.pattern || 'none';
  if (pattern === 'none') return '';
  if (dl.face && dl.face.data) return '';
  var step = Math.max(2, Math.min(Number(dl.patternSpacing) || 4, 9));
  var depth = Math.max(0.2, Math.min(Number(dl.patternDepth) || 0.5, 0.9));
  var d = pattern === 'soleil' ? dialPatternRays(rr, step)
    : pattern === 'vagues' ? dialPatternWaves(rr, step)
      : pattern === 'clous' ? dialPatternHobnail(rr, step)
        : pattern === 'barleycorn' ? dialPatternBarleycorn(rr, step)
          : pattern === 'panier' ? dialPatternBasket(rr, step) : '';
  if (!d) return '';
  return '<defs><clipPath id="dialPatternClip">' + dialOutlineSvg(dl) + '</clipPath></defs>' +
    '<g clip-path="url(#dialPatternClip)" fill="none" stroke-linecap="round">' +
    '<path d="' + d + '" stroke="' + dialShade(dl.color, -0.45) + '" stroke-opacity="' +
    (0.55 * depth).toFixed(2) + '" stroke-width="0.16"/>' +
    '<path d="' + d + '" stroke="' + dialShade(dl.color, 0.5) + '" stroke-opacity="' +
    (0.5 * depth).toFixed(2) + '" stroke-width="0.11" transform="translate(0.09 -0.09)"/>' +
    '</g>';
}

/* How the printed image sits on the dial: zoomed about the centre, then shifted. Zoom runs
 * 25–300%. At 100% the print square is the dial's diameter; above that the shift may slide it
 * inside the headroom the zoom leaves, so it always covers the circle. Below 100% the square
 * shrinks about the centre and sits inset on the base colour; it has no shift room, so any
 * stored shift is pulled back to the centre there. */
function dialFaceFrame(dl) {
  var rr = Number(dl.dia) / 2 || 0;
  var f = dl.face || {};
  var zoom = Math.max(0.25, Math.min(Number(f.zoom) || 1, 3));
  var slack = Math.max(0, rr * (zoom - 1));
  function clamp(v) { return Math.max(-slack, Math.min(Number(v) / 100 * rr || 0, slack)); }
  return {
    rr: rr,
    zoom: zoom,
    half: rr * zoom,
    x: clamp(f.x),
    y: clamp(f.y)
  };
}

/* The frame in words, for the maker's spec and the build sheet. */
function dialFaceCropText(part) {
  var fr = dialFaceFrame(part);
  function pct(v) {
    var n = Math.round(v / (fr.rr || 1) * 100);
    return (n > 0 ? '+' : '') + n + '%';
  }
  return 'Zoom ' + Math.round(fr.zoom * 100) + '% · ' +
    (fr.x || fr.y ? 'shifted ' + pct(fr.x) + ' / ' + pct(fr.y) + ' of the radius' : 'centred');
}

/* What the Surface row says for a printed face: a full-dial print from 100% up, an inset print
 * below 100% where the base colour shows around it. */
function dialFaceSurfaceText(part) {
  var fr = dialFaceFrame(part);
  var name = (part.face && part.face.name) || 'image';
  return (fr.zoom < 1 ? 'Inset UV print at ' + Math.round(fr.zoom * 100) + '%' : 'Full-dial UV print') +
    ' · ' + name + ' (embedded)';
}

/* A UV-printed image at the centre of the dial. "slice" fills the square the way a photograph
 * fills a frame: the shorter side is cropped, never letterboxed. Zooming up grows that square
 * past the dial so more of the image fills the circle and the shift slides it inside the
 * headroom; zooming below 100% shrinks the square, so the base colour shows around the print. */
function dialFaceImageSvg(dl, rr) {
  var f = dl.face;
  if (!f || !f.data) return '';
  var fr = dialFaceFrame({ dia: rr * 2, face: f });
  var size = Number((fr.half * 2).toFixed(3));
  var x = Number((fr.x - fr.half).toFixed(3));
  var y = Number((fr.y - fr.half).toFixed(3));
  return '<defs><clipPath id="dialFaceClip">' + dialOutlineSvg({ dia: rr * 2, shape: dl.shape }) + '</clipPath></defs>' +
    '<g clip-path="url(#dialFaceClip)"><image x="' + x + '" y="' + y + '" width="' + size +
    '" height="' + size + '" preserveAspectRatio="xMidYMid slice" href="' + dialEsc(f.data) +
    '" xlink:href="' + dialEsc(f.data) + '"/></g>';
}

/* The dial face alone, at true scale, centred on 0,0. Safe for both the app and export. */
function dialFaceSvg(dl) {
  var rr = dl.dia / 2;
  var s = dialOutlineSvg(dl, 'fill="' + dl.color + '"');
  var i;
  var printed = !!(dl.face && dl.face.data);
  var ink = dialPrintInk(dl);

  if (!printed && (dl.texture === 'sunray' || dl.texture === 'fume')) {
    for (i = 0; i < 72; i++) {
      s += '<line x1="0" y1="0" x2="0" y2="' + (-rr) + '" transform="rotate(' + (i * 5) + ')" stroke="#fff" stroke-opacity=".035" stroke-width="0.34"/>';
    }
  }
  s += dialPatternSvg(dl, rr);
  s += dialFaceImageSvg(dl, rr);
  if (dl.texture === 'fume') {
    s += '<circle r="' + rr + '" fill="url(#dialSheen)" opacity=".9"/>';
  } else {
    s += '<ellipse cy="' + (-rr * 0.32) + '" rx="' + rr + '" ry="' + (rr * 0.66) + '" fill="url(#dialSheen)"/>';
  }

  if (dl.track !== false) {
    for (i = 0; i < 60; i++) {
      var major = i % 5 === 0;
      s += '<line x1="0" y1="' + (-(rr - 0.55)) + '" x2="0" y2="' + (-(rr - (major ? 1.35 : 0.95))) + '" transform="rotate(' + (i * 6) + ')" stroke="' + ink + '" stroke-opacity="' + (major ? '.7' : '.42') + '" stroke-width="' + (major ? '.18' : '.1') + '"/>';
    }
  }

  s += dialIndexSvg(dl, rr);
  s += dialGmtTrackSvg(dl, rr);
  s += dialSubdialsSvg(dl);
  s += dialDateSvg(dl, rr);
  s += dialTextSvg(dl, rr);
  s += dialLogoSvg(dl);
  return s;
}

/* ---------------- on-the-watch preview ---------------- */

/* The designer's on-the-watch view puts sample hands and a case ring over the true-scale
 * dial. The dial is not scaled: the hand tips, date window, register hands and GMT arrow sit
 * where the watch puts them, so hand overlap and faint markers show before a quote. The sample
 * reads 10:10:30; the chronograph centre hand rests at 12 and the registers follow the
 * movement's own layout. Both designers draw this one function. */
var DIAL_WATCH_TIME = { h: 10, m: 10, s: 30 };

function dialWatchBaton(len, color, lume, k) {
  var w = 1.9 * k;
  var s = '<rect x="' + (-w * 0.3).toFixed(2) + '" y="' + (-len).toFixed(2) + '" width="' + (w * 0.6).toFixed(2) +
    '" height="' + (len + 1.6).toFixed(2) + '" rx="0.12" fill="' + color +
    '" stroke="#161b20" stroke-opacity=".6" stroke-width=".16"/>';
  if (lume) {
    s += '<rect x="' + (-w * 0.15).toFixed(2) + '" y="' + (-len + 1.1).toFixed(2) + '" width="' + (w * 0.3).toFixed(2) +
      '" height="' + (len - 3.2).toFixed(2) + '" fill="' + lume + '" opacity=".92"/>';
  }
  return s;
}

function dialWatchGmtHand(len, color, lume) {
  return '<rect x="-0.34" y="-1.2" width="0.68" height="' + (len + 1.2).toFixed(2) + '" rx="0.16" fill="' + color +
    '" stroke="#161b20" stroke-opacity=".55" stroke-width=".14"/>' +
    '<polygon points="0,' + (-len).toFixed(2) + ' -1.75,' + (-len + 3).toFixed(2) + ' 0,' + (-len + 2).toFixed(2) + ' 1.75,' + (-len + 3).toFixed(2) +
    '" fill="' + color + '" stroke="#161b20" stroke-opacity=".55" stroke-width=".14"/>' +
    '<circle cy="' + (-len + 3.2).toFixed(2) + '" r="0.5" fill="' + (lume || '#cddcae') + '" opacity=".9"/>';
}

function dialWatchHandsSvg(part, mv) {
  var rr = part.dia / 2;
  var t = DIAL_WATCH_TIME;
  var color = '#d7dce2', red = '#c0392b', edge = '#161b20';
  var lume = dialLumeColor(part.lume || 'none');
  var ha = (t.h % 12) * 30 + t.m * 0.5;
  var ma = t.m * 6;
  var sa = (t.s || 0) * 6;
  var chrono = !!part.subdials;
  var hands = { color: color, chronoColor: red,
    len: { h: rr * 0.62, m: rr * 0.88, s: rr * 0.87, gmt: rr * 0.80 } };
  var s = '<g filter="url(#dialWatchHandShadow)">';
  s += '<g transform="rotate(' + ha.toFixed(2) + ')" data-watch-hand="hour">' +
    dialWatchBaton(hands.len.h, color, lume, 1.05) + '</g>';
  s += '<g transform="rotate(' + ma.toFixed(2) + ')" data-watch-hand="minute">' +
    dialWatchBaton(hands.len.m, color, lume, 0.8) + '</g>';
  if (chrono) {
    s += '<g data-watch-hand="chrono">' +
      '<line x1="0" y1="2.6" x2="0" y2="' + (-hands.len.s).toFixed(2) + '" stroke="' + edge + '" stroke-opacity=".55" stroke-width=".5" stroke-linecap="round"/>' +
      '<line x1="0" y1="2.6" x2="0" y2="' + (-hands.len.s).toFixed(2) + '" stroke="' + red + '" stroke-width=".3" stroke-linecap="round"/>' +
      '<circle cy="' + (-hands.len.s * 0.78).toFixed(2) + '" r="0.55" fill="' + red + '"/>' +
      '<circle cy="1.9" r="0.8" fill="' + red + '"/></g>';
    s += '<g data-watch-registers="1">' + dialSubHandsSvg(hands, part, t, 2) + '</g>';
  } else {
    s += '<g transform="rotate(' + sa.toFixed(2) + ')" data-watch-hand="second">' +
      '<line x1="0" y1="2.8" x2="0" y2="' + (-hands.len.s).toFixed(2) + '" stroke="' + edge + '" stroke-opacity=".55" stroke-width=".56" stroke-linecap="round"/>' +
      '<line x1="0" y1="2.8" x2="0" y2="' + (-hands.len.s).toFixed(2) + '" stroke="' + color + '" stroke-width=".34" stroke-linecap="round"/>' +
      '<circle cy="' + (-hands.len.s * 0.74).toFixed(2) + '" r="0.6" fill="' + color + '" stroke="' + edge + '" stroke-opacity=".55" stroke-width=".12"/>' +
      '<circle cy="2.1" r="0.85" fill="' + color + '" stroke="' + edge + '" stroke-opacity=".55" stroke-width=".12"/></g>';
  }
  if ((mv && mv.gmt) || part.gmtTrack) {
    var gmtAng = (((t.h + 2) % 24) + t.m / 60) * 15;
    s += '<g transform="rotate(' + gmtAng.toFixed(2) + ')" data-watch-hand="gmt">' +
      dialWatchGmtHand(hands.len.gmt, red, lume) + '</g>';
  }
  s += '<circle r="1.15" fill="' + color + '" stroke="' + edge + '" stroke-opacity=".6" stroke-width=".14"/>' +
    '<circle r="0.42" fill="#20252b"/>';
  s += '</g>';
  return s;
}

function dialOnWatchSvg(part, mv) {
  var rr = part.dia / 2;
  var shape = dialShapeOf(part);
  var caseHalf = rr + 3.2;
  var openHalf = rr + 0.55;
  var body = { dia: caseHalf * 2, shape: shape };
  var open = { dia: openHalf * 2, shape: shape };
  var s = dialDefsSvg() +
    '<defs>' +
      '<linearGradient id="dialWatchMetal" x1="0" y1="0" x2="0.25" y2="1">' +
        '<stop offset="0" stop-color="#f4f7fa"/><stop offset=".28" stop-color="#a8b2bc"/>' +
        '<stop offset=".58" stop-color="#dfe5eb"/><stop offset="1" stop-color="#7b8791"/>' +
      '</linearGradient>' +
      '<linearGradient id="dialWatchRehaut" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#3a424b"/><stop offset=".5" stop-color="#12171c"/><stop offset="1" stop-color="#2e353d"/>' +
      '</linearGradient>' +
      '<radialGradient id="dialWatchGlass" cx=".38" cy=".3" r=".8">' +
        '<stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".7" stop-color="#fff" stop-opacity=".01"/>' +
        '<stop offset="1" stop-color="#fff" stop-opacity=".12"/>' +
      '</radialGradient>' +
      '<filter id="dialWatchCaseShadow" x="-25%" y="-25%" width="150%" height="150%">' +
        '<feDropShadow dx="0" dy="0.8" stdDeviation="1" flood-color="#000" flood-opacity=".55"/>' +
      '</filter>' +
      '<filter id="dialWatchHandShadow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feDropShadow dx="0.22" dy="0.5" stdDeviation="0.4" flood-color="#000" flood-opacity=".55"/>' +
      '</filter>' +
    '</defs>';
  s += '<g data-watch="case">' +
    '<g filter="url(#dialWatchCaseShadow)">' +
      dialOutlineSvg(body, 'fill="url(#dialWatchMetal)" stroke="#0b0e12" stroke-width="0.22"') +
    '</g>' +
    '<rect x="' + (caseHalf - 0.2).toFixed(2) + '" y="-1.35" width="2.1" height="2.7" rx="0.5" fill="url(#dialWatchMetal)" stroke="#0b0e12" stroke-width="0.18"/>' +
    '<line x1="' + (caseHalf + 0.45).toFixed(2) + '" y1="-1.05" x2="' + (caseHalf + 0.45).toFixed(2) + '" y2="1.05" stroke="#3d4751" stroke-opacity=".55" stroke-width="0.16"/>' +
    '<line x1="' + (caseHalf + 0.95).toFixed(2) + '" y1="-1.05" x2="' + (caseHalf + 0.95).toFixed(2) + '" y2="1.05" stroke="#3d4751" stroke-opacity=".55" stroke-width="0.16"/>' +
    dialOutlineSvg(open, 'fill="url(#dialWatchRehaut)" stroke="#11161b" stroke-width="0.18"') +
    '</g>';
  s += '<g data-watch="dial">' + dialFaceSvg(part) + '</g>';
  s += '<g data-watch="hands">' + dialWatchHandsSvg(part, mv) + '</g>';
  s += dialOutlineSvg(open, 'fill="url(#dialWatchGlass)" stroke="#6b747d" stroke-opacity=".65" stroke-width="0.16"');
  return s;
}

/* Written specification a dial maker can work from. */
function dialSpecText(part, mv, state) {
  var fit = DIAL_FIT[mv.family] || { dia: part.dia, hole: null, feet: 'confirm with maker' };
  var lines = [];
  function row(label, value) {
    lines.push((label + ' ').padEnd(19, '.') + ' ' + value);
  }
  var dateLine;
  if (part.date === 'none') dateLine = part.hideDate ? 'None (date wheel hidden)' : 'None';
  else if (part.date === 'date430') dateLine = 'At 4:30';
  else if (part.date === 'daydate3') dateLine = 'Day-date at 3';
  else if (part.date === 'date6') dateLine = mv.date === 'date6' ? "At 6 o'clock" : "At 6 o'clock (date-wheel overlay)";
  else dateLine = "At 3 o'clock";

  lines.push('CUSTOM DIAL — MANUFACTURING SPEC');
  lines.push('Generated ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  lines.push('');
  lines.push('DESIGN');
  row('Name', part.name);
  row('Base colour', String(part.color).toUpperCase());
  row('Finish', labelOf(DIAL_FINISHES, part.texture));
  row('Surface', part.face && part.face.data
    ? dialFaceSurfaceText(part)
    : part.pattern && part.pattern !== 'none'
      ? labelOf(DIAL_PATTERNS, part.pattern) + ' · ' + Number(part.patternSpacing || 4).toFixed(1) + ' mm spacing'
      : 'Plain colour');
  if (part.face && part.face.data) row('Print crop', dialFaceCropText(part));
  row('Indices', labelOf(DIAL_INDICES, part.indices));
  row('Markers', dialMarkersLabel(part));
  row('Index colour', labelOf(DIAL_METALS, part.accent) + ' (' + String(part.accent).toUpperCase() + ')');
  if (part.ink) {
    row('Print ink', String(part.ink).toUpperCase() + ' — text, numerals, tracks, printed markers and register scales');
  }
  var printInk = dialPrintInk(part);
  var textInk = dialTextInk(part);
  if (String(textInk).toUpperCase() !== String(printInk).toUpperCase()) {
    row('Text ink', String(textInk).toUpperCase() + ' — set against the base, not the ' +
      (part.ink ? 'print ink' : 'index ink'));
  }
  row('Lume', labelOf(DIAL_LUME, part.lume || 'none'));
  row('Minute track', part.track === false ? 'No' : 'Yes');
  row('Text at 12', (part.brand || '—') + ' (' + dialFontLabel(part.font) + ')');
  row('Text at 6', part.sub || '—');
  row('Font', dialFontLabel(part.font) + (isSystemFont(part.font)
    ? (part.fontEmbed ? ' · installed font, embedded in the SVG' : ' · installed font, not embedded')
    : ' · built-in stack'));
  var numScale = dialNumScale(part);
  var textScaleSpec = dialTextScale(part);
  var specRr = part.dia / 2;
  var specRegs6912 = part.subdials === '6912';
  if (dialHasNumerals(part)) {
    row('Number size', dialSizePct(part, 'numberSize') + '% · ' +
      (3.3 * numScale).toFixed(2) + ' mm on 12, 3, 6 and 9 · ' +
      (2.9 * numScale).toFixed(2) + ' mm on other hours');
  }
  var specBrand = !!(String(part.brand || '').trim());
  var specSub = !!(String(part.sub || '').trim());
  if (specBrand || specSub) {
    var textSizes = [];
    if (specBrand) textSizes.push((specRr * (specRegs6912 ? 0.10 : 0.135) * textScaleSpec).toFixed(2) + ' mm at 12');
    if (specSub) textSizes.push((specRr * (specRegs6912 ? 0.07 : 0.085) * textScaleSpec).toFixed(2) + ' mm at 6');
    row('Text size', dialSizePct(part, 'textSize') + '% · ' + textSizes.join(' · '));
  }
  row('Date window', dateLine);
      row('Registers', part.subdials ? dialLayoutLabel(part.subdials) + ' (per movement)' +
      (part.subdials === '6912' ? ' · 30-minute at 12, small seconds at 9, 12-hour at 6' :
        part.subdials === '39vk' ? ' · 24-hour at 3, 60-minute at 9' : '') +
      ' · centres ' + (DIAL_REGISTERS[part.subdials] || { dist: 0 }).dist.toFixed(2) + ' mm out'
      : 'None');
  if (part.subdials) {
    row('Register colour', part.subColor
      ? String(part.subColor).toUpperCase() + ' — separate from the field'
      : 'Same as the base colour');
  }
  lines.push('');
  lines.push('MAKER PRESET');
  var preset = makerPreset(part.maker);
  row('Preset', preset.label);
  row('The maker supplies', preset.supplies);
  row('You supply', preset.you);
  row('Markers', preset.markers);
  row('Tooling', preset.tooling);
  row('Sample', preset.sample);
  lines.push('  ' + preset.brief);
  makerPresetNotes(part).forEach(function (note) { lines.push('  ! ' + note); });
  lines.push('');
  lines.push('COLOUR REFERENCES');
  row('Base colour', colourRefLine(part.color, part.colorRef));
  var printRef = nearestColourRef(part.accent);
  row('Index colour', labelOf(DIAL_METALS, part.accent) + ' · ' +
    (DIAL_PRINT_METALS[String(part.accent).toLowerCase()] || 'match to the swatch') +
    (printRef ? ' · ' + printRef.ral : ''));
  if (part.ink) row('Print ink', dialInkRefLine(part.ink));
  if (part.subdials && part.subColor) row('Register', colourRefLine(part.subColor));
  var lumeHex = dialLumeColor(part.lume || 'none');
  row('Lume', !lumeHex ? 'None' : labelOf(DIAL_LUME, part.lume) + ' · ' +
    colourRefLine(lumeHex).split(' · ').slice(1).join(' · '));
  var discRef = nearestColourRef('#f1efe8');
  row('Date disc', part.date === 'none' ? 'None' : 'Pantone ' + discRef.pantone + ' · ' + discRef.ral);
  lines.push(isChosenSwatch(part.color, part.colorRef)
    ? '  Chosen swatch: the maker matches this standard reference for the base colour.'
    : '  Nearest match from the screen colour — pick a swatch in the designer to fix the base colour.');
  if (part.ink) {
    lines.push(DIAL_PRINT_METALS[String(part.ink).toLowerCase()]
      ? '  Print ink uses the named metallic ink family.'
      : '  Print ink reference is the nearest match from the screen colour — not a picked swatch.');
  }
  lines.push('  Pantone Solid Coated for print, RAL Classic for painted parts: the maker matches');
  lines.push('  the swatch, not the hex value. Metallic inks are a separate family.');
  lines.push('');
  lines.push('LOGO');
  if (part.logo && part.logo.data) {
    var lg = part.logo;
    var where = lg.pos === 'bottom' ? 'Below the text at 6' : lg.pos === 'center' ? 'Dial centre' :
      lg.pos === 'custom' ? 'Custom (' + Number(lg.x || 0).toFixed(1) + ' mm, ' + Number(lg.y || 0).toFixed(1) + ' mm)' :
        'Above the text at 12';
    row('File', lg.name || 'logo');
    row('Format', /^data:image\/svg/i.test(lg.data) ? 'vector (SVG), embedded' : 'raster (PNG), embedded');
    row('Placement', where);
    row('Width', Number(lg.size || 6).toFixed(1) + ' mm (proportional)');
    row('Colour', 'As supplied — confirm single-colour print or full colour');
  } else {
    row('Logo', 'None');
  }
  lines.push('');
  lines.push('FIT — ' + mv.name);
  row('Dial size', part.shape === 'square'
    ? Number(part.dia).toFixed(2) + ' mm square'
    : 'Ø' + Number(part.dia || fit.dia).toFixed(2) + ' mm');
  row('Thickness', '0.40 mm');
  row('Centre hole', fit.hole ? 'Ø' + fit.hole.toFixed(2) + ' mm (' + fit.holeNote + ')' : fit.holeNote);
  row('Date aperture', part.date === 'none' ? 'None' :
    part.date === 'date430' ? '4:30 — VK63 standard cutout' :
      part.date === 'daydate3' ? '3 o\'clock — NH36 day-date cutout' :
        part.date === 'date6' ? (mv.date === 'date6' ? "6 o'clock — VK64 standard cutout" : "6 o'clock — date-wheel overlay") :
          '3 o\'clock — NH35 standard cutout');
  lines.push('');
  lines.push('DIAL FEET');
  var fs = fit.feetSet;
  if (fs) {
    row('Feet', !fs.count ? 'None' : fs.count + (fs.used ? ' cast, ' + fs.used + ' used' : ''));
    var pairs = feetPairs(fs);
    if (pairs.length) {
      pairs.forEach(function (g) {
        row(g.pair, g.items.map(function (p) { return p.clock; }).join(' and ') + ' — ' +
          g.items.map(function (p) { return p.deg + '°'; }).join(' / ') + ' clockwise from 12');
      });
    }
    if (fs.size) row('Foot size', fs.size);
    /* Which of the two cast pairs this build keeps follows the case's crown position. */
    var buildCase = state && typeof partOf === 'function' ? partOf(state, 'case') : null;
    var keepPair = dialFeetPairFor(buildCase && buildCase.crownAngle);
    row('Feet to keep', buildCase
      ? keepPair + " — this case's crown is at " + (keepPair === 'Crown at 4' ? 4 : 3)
      : keepPair + " — confirm the case's crown position");
    lines.push('  ' + fs.note);
  } else {
    row('Feet', 'confirm with the maker');
  }
  lines.push('');
  lines.push('BUILD CONTEXT');
  if (state && typeof partOf === 'function') {
    var cs = partOf(state, 'case');
    var cr = partOf(state, 'crystal');
    var hd = partOf(state, 'hands');
    row('Case', cs ? cs.name : 'not chosen');
    row('Crystal', cr ? cr.name : 'not chosen');
    row('Hands', hd ? hd.name : 'not chosen');
  } else {
    row('Case', '—');
  }
  lines.push('');
  lines.push('ARTWORK');
  lines.push('dial-' + dialSlug(part.name) + '.svg — 1 unit = 1 mm, true scale, complete ' +
    (part.shape === 'square' ? 'square' : 'circle') + '.');
  lines.push('Dashed guides mark the trim line, centre hole, date aperture and dial feet');
  lines.push('(feet numbered 1-4 on the guide).');
  lines.push('No holes are cut in the artwork: the maker cuts them.');
  if (part.logo && part.logo.data) {
    lines.push('The logo is embedded as an image; send the original logo file too.');
  }
  if (part.face && part.face.data) {
    lines.push(dialFaceFrame(part).zoom < 1
      ? 'The dial face is a UV-printed image inset at ' + Math.round(dialFaceFrame(part).zoom * 100) +
        '%, embedded here:'
      : 'The dial face is a UV-printed image, embedded here and under every marker:');
    lines.push('send the original file too, at the size it should print.');
  }
  lines.push('');
  lines.push('BUDGET GUIDE (Dec 2026)');
  lines.push('UV-printed one-off dial ......... from about $40');
  lines.push('Applied indices, hand-finished .. from about $150');
  lines.push('Bespoke hand-made dial .......... $500+');
  lines.push('');
  lines.push('CONFIRM BEFORE PRODUCTION');
  makerPreset(part.maker).confirm.forEach(function (line) { lines.push('- ' + line); });
  lines.push('- Centre hole, feet positions and date aperture against the maker\'s movement holder.');
  lines.push('- Base and print colours by physical Pantone/RAL swatch (hex is a screen reference).');
  lines.push('- Applied index height and hand clearance under the crystal.');
  lines.push('- Artwork proof and a physical sample signed off before the run.');
  return lines.join('\n');
}

/* Entities back to the characters they draw, so "&amp;" counts as one character in the
 * lettering and a name with an accent survives as one code point. */
function decodeDialEntities(text) {
  var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(text == null ? '' : text).replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, function (whole, body) {
    if (body.charAt(0) === '#') {
      var hex = body.charAt(1) === 'x' || body.charAt(1) === 'X';
      var code = parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      return isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    var hit = named[body.toLowerCase()];
    return hit === undefined ? whole : hit;
  });
}

/* The characters the artwork hands to a font: the text inside every <text> element, with
 * markup stripped and entities decoded. The guides and notes around the dial are set in
 * Helvetica, so they add a few glyphs the dial itself may not use — cheaper than having
 * anything on the sheet fall back to another face. This is what the exported face is cut
 * down to, so the file carries the lettering on this dial and nothing else. */
function dialSvgChars(svg) {
  var seen = Object.create(null);
  var out = [];
  var blocks = String(svg == null ? '' : svg).match(/<text\b[^>]*>[\s\S]*?<\/text>/gi) || [];
  blocks.forEach(function (block) {
    var inner = block.replace(/^<text\b[^>]*>/i, '').replace(/<\/text>$/i, '').replace(/<[^>]*>/g, '');
    inner = decodeDialEntities(inner);
    for (var i = 0; i < inner.length; i++) {
      var ch = inner.charAt(i);
      if (ch === '\n' || ch === '\r' || ch === '\t') ch = ' ';
      if (seen[ch]) continue;
      seen[ch] = true;
      out.push(ch);
    }
  });
  return out.join('');
}

/* Standalone true-scale SVG for the maker: white proof sheet, artwork, guides.
 * `embedded` is { family, data (base64), format } when the chosen installed font is
 * carried inside the file, so the artwork still sets in that face on a machine that
 * does not have the font. `data` is the face cut down to dialSvgChars() by the main
 * process, not the whole font file. */
function dialExportSvg(part, mv, embedded) {
  var rr = part.dia / 2;
  var square = part.shape === 'square';
  var size = part.dia + 16;
  var half = size / 2;
  var fit = DIAL_FIT[mv.family] || {};
  var hole = fit.hole;
  var s = '<?xml version="1.0" encoding="UTF-8"?>\n';
  s += '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + size.toFixed(2) + 'mm" height="' + size.toFixed(2) +
    'mm" viewBox="' + (-half).toFixed(2) + ' ' + (-half).toFixed(2) + ' ' + size.toFixed(2) + ' ' + size.toFixed(2) + '">';
  s += '<title>' + dialEsc(part.name) + ' — dial artwork</title>';
  var feetDesc = '';
  var feetPositions = (fit.feetSet && fit.feetSet.positions) || [];
  if (feetPositions.length) {
    feetDesc = ' Dial feet: ' + feetPositions.map(function (p, i) {
      return (i + 1) + ' at ' + p.clock + ' (' + p.pair.toLowerCase() + ') ' + p.deg + '°';
    }).join('; ') + '.';
  } else if (fit.feetSet && !fit.feetSet.count) {
    feetDesc = ' No dial feet: this dial seats on the movement spacer.';
  }
  s += '<desc>' + dialEsc('True-scale dial artwork for ' + mv.name + '. 1 unit = 1 mm. ' +
    (square ? part.dia.toFixed(2) + ' mm square' : 'Dial Ø' + part.dia.toFixed(2) + ' mm') +
    ', 0.40 mm thick. Complete ' + (square ? 'square' : 'circle') + '; dashed guides mark the cuts.' +
    (isSystemFont(part.font)
      ? ' Lettering is set in ' + part.font + (embedded && embedded.data ? ', embedded in this file.' : ', which the maker will need supplied as a font file.')
      : '') +
    feetDesc) + '</desc>';
  s += dialDefsSvg();
  if (embedded && embedded.data && embedded.family) {
    var face = String(embedded.family).replace(/"/g, '');
    var fmt = embedded.format === 'opentype' ? 'opentype' : 'truetype';
    s += '<style type="text/css">@font-face{font-family:"' + face + '";' +
      'src:url(data:font/' + fmt + ';base64,' + String(embedded.data) + ') format("' + fmt + '");}</style>';
  }
  s += '<rect x="' + (-half).toFixed(2) + '" y="' + (-half).toFixed(2) + '" width="' + size.toFixed(2) +
    '" height="' + size.toFixed(2) + '" fill="#ffffff"/>';
  s += '<g id="artwork">' + dialFaceSvg(part) + '</g>';
  s += '<g id="guides" fill="none" stroke="#c0392b" stroke-width="0.12" stroke-dasharray="0.8 0.6">';
  s += dialOutlineSvg(part);
  if (hole) s += '<circle r="' + (hole / 2).toFixed(3) + '"/>';
  s += '<line x1="' + (-rr - 2) + '" y1="0" x2="' + (rr + 2) + '" y2="0"/>';
  s += '<line x1="0" y1="' + (-rr - 2) + '" x2="0" y2="' + (rr + 2) + '"/>';
  feetPositions.forEach(function (p, i) {
    s += '<g transform="rotate(' + p.deg + ')">' +
      '<line x1="0" y1="' + (-(rr - 0.5)) + '" x2="0" y2="' + (-(rr - 3.6)) + '"/>' +
      '<circle cy="' + (-(rr - 3.6)) + '" r="0.34" fill="#c0392b" stroke="none"/>' +
      '</g>';
    s += '<g transform="rotate(' + p.deg + ')"><text y="' + (-(rr - 5.2)) +
      '" text-anchor="middle" font-size="1.15" fill="#c0392b" stroke="none">' + (i + 1) + '</text></g>';
  });
  var dr = null;
  if (part.date === 'date3') dr = { x: rr * 0.46, y: -1.45, w: 3.4, h: 2.7 };
  if (part.date === 'date430') dr = { x: rr * 0.44 - 1.7, y: rr * 0.44 - 1.35, w: 3.4, h: 2.7 };
  if (part.date === 'date6') dr = { x: -1.7, y: rr * 0.46 - 1.45, w: 3.4, h: 2.7 };
  if (dr) s += '<rect x="' + dr.x.toFixed(2) + '" y="' + dr.y.toFixed(2) + '" width="' + dr.w + '" height="' + dr.h + '"/>';
  s += '</g>';
  s += '<g font-family="Helvetica, Arial, sans-serif" font-size="1.7" fill="#c0392b">';
  s += '<text x="0" y="' + (rr + 3.2).toFixed(2) + '" text-anchor="middle">' +
    (square ? part.dia.toFixed(2) + ' mm square' : 'Ø ' + part.dia.toFixed(2) + ' mm') + ' — trim line</text>';
  if (hole) s += '<text x="0" y="' + (rr + 5.4).toFixed(2) + '" text-anchor="middle">cut Ø ' + hole.toFixed(2) + ' mm centre hole</text>';
  if (dr) s += '<text x="0" y="' + (rr + (hole ? 7.6 : 5.4)).toFixed(2) + '" text-anchor="middle">' +
    (part.date === 'date430' ? 'date aperture at 4:30'
      : part.date === 'date6' ? (mv.date === 'date6' ? 'date aperture at 6' : "date aperture at 6 (needs a date-wheel overlay)")
        : 'date aperture at 3') + '</text>';
  s += '</g>';
  s += '<g font-family="Helvetica, Arial, sans-serif" font-size="1.45" fill="#5b6670">';
  s += '<text x="0" y="' + (-rr - 1.2).toFixed(2) + '" text-anchor="middle">' +
    dialEsc(part.name) + ' · 0.40 mm · 1 unit = 1 mm</text>';
  if (feetPositions.length) {
    s += '<text x="0" y="' + (-rr - 3.0).toFixed(2) + '" text-anchor="middle">feet ' +
      feetPositions.map(function (p, i) { return (i + 1) + ' ' + p.clock; }).join(' · ') + '</text>';
  }
  s += '</g>';
  s += '</svg>';
  return s;
}

/* ---------------- the maker preset ---------------- */

/* Two ways a one-off dial gets made, and they are not the same job. "Made to order" is the
 * maker cutting, finishing and printing a dial to this spec; "print on a supplied blank" is a
 * UV print onto a plain dial the maker already stocks. Each preset says what the maker
 * supplies, what the owner supplies, how the markers are made, what tooling is involved and
 * what proof is expected — and the spec prints all of it, because the differences are exactly
 * the questions a maker asks back. */
var DIAL_MAKER_PRESETS = [
  {
    id: 'made',
    label: 'Made to order',
    brief: 'The maker cuts, finishes and prints the dial to this spec.',
    supplies: 'The dial itself: cut, colour, print, lume and any applied indices',
    you: 'This spec, the 1:1 artwork and a physical swatch choice',
    markers: 'Applied or printed, as the design says',
    tooling: 'Feet and aperture cut to the movement holder; quoted with the dial',
    sample: 'A physical sample before the run',
    applied: true,
    confirm: [
      'Ask for a physical sample of the colour and the print before the run.',
      'Agree who pays for the tooling if the feet or the aperture change.'
    ]
  },
  {
    id: 'print',
    label: 'Print on a supplied blank',
    brief: 'A UV print of this artwork onto a plain dial the maker already stocks.',
    supplies: 'A plain blank dial at the diameter below, with its own feet and aperture',
    you: 'This spec and the 1:1 artwork; the logo file if there is one',
    markers: 'Printed only — applied indices are not part of this preset',
    tooling: 'None: the blank already has its feet and aperture',
    sample: 'A print proof on paper before the blank is run',
    applied: false,
    confirm: [
      'Confirm the blank the maker will print on: the diameter, feet and aperture are the blank\'s.',
      'Ask for a print proof with the right ink before the blank is run.'
    ]
  }
];

function makerPreset(id) {
  for (var i = 0; i < DIAL_MAKER_PRESETS.length; i += 1) {
    if (DIAL_MAKER_PRESETS[i].id === id) return DIAL_MAKER_PRESETS[i];
  }
  return DIAL_MAKER_PRESETS[0];
}

/* What the chosen preset cannot do for this design, in the words the designer and the spec use.
 * A printed blank takes no applied indices, and that is the one collision a design can walk
 * into, so it is said rather than discovered in a maker's email. */
function makerPresetNotes(part) {
  var preset = makerPreset(part && part.maker);
  var out = [];
  if (!preset.applied && part && part.indices === 'applied') {
    out.push('This preset prints the markers: applied indices need the made-to-order preset.');
  }
  return out;
}

/* ---------------- the proof checklist ---------------- */

/* What has to be confirmed before a dial is ordered, in the order a maker asks for it. The
 * ticks are the owner's answer kept with the build — "did anyone match the swatch?" is a
 * question about this watch, not about the app — and the export writes every item, ticked or
 * not, so an unchecked box is on the sheet where the maker can see it. */
var DIAL_PROOF_ITEMS = [
  { id: 'swatch', label: 'Base colour matched to a physical swatch',
    note: 'A Pantone or RAL book, not the screen: the maker matches ink or paint.' },
  { id: 'artwork', label: 'Artwork proofed at 1:1 and approved',
    note: 'Check the spelling, the spacing and the cut guides, not just the picture.' },
  { id: 'feet', label: 'Dial feet positions agreed with the maker',
    note: 'The pair the movement needs, in the clock positions the spec names.' },
  { id: 'hole', label: 'Centre hole and date aperture confirmed',
    note: 'The movement sets both, and a maker may cut either differently.' },
  { id: 'lume', label: 'Lume type and application agreed',
    note: 'Grade, colour, and whether the pip is masked.' },
  { id: 'fit', label: 'Case, crystal and ring fit checked',
    note: 'The dial passes the case opening and clears the hands under the crystal.' },
  { id: 'price', label: 'Price and lead time confirmed in writing',
    note: 'Including the print, the lume and any tooling.' },
  { id: 'terms', label: 'Payment, delivery and returns agreed',
    note: 'Deposit, shipping, and what happens to a rejected dial.' }
];

function proofItems() { return DIAL_PROOF_ITEMS.slice(); }

/* A real calendar day, not just a shape: 2026-02-31 parses in JavaScript and rolls over to
 * 3 March, so the day, month and year are read back and compared. */
function proofDay(value) {
  var s = typeof value === 'string' ? value : '';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return '';
  var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(d.getTime())) return '';
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return '';
  return s;
}

/* Only the items this version knows, and only a real day: a hand-edited save cannot invent a
 * tick, and an item added in a later version starts unticked. */
function proofState(saved) {
  var out = {};
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return out;
  DIAL_PROOF_ITEMS.forEach(function (item) {
    var day = proofDay(saved[item.id]);
    if (day) out[item.id] = day;
  });
  return out;
}

function proofTicked(proof) {
  var p = proofState(proof);
  return DIAL_PROOF_ITEMS.filter(function (i) { return !!p[i.id]; }).length;
}

function proofDayWords(day) {
  var d = new Date(String(day) + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/* Every item in order, ticked or not, with the day it was ticked — what the panel draws and
 * what the sheet and the text file are made from, so the three cannot disagree. */
function proofLines(proof) {
  var p = proofState(proof);
  return DIAL_PROOF_ITEMS.map(function (item) {
    return {
      id: item.id,
      label: item.label,
      note: item.note || '',
      ticked: !!p[item.id],
      at: p[item.id] || '',
      atWords: p[item.id] ? proofDayWords(p[item.id]) : ''
    };
  });
}

function proofSummary(proof) {
  var done = proofTicked(proof);
  return done + ' of ' + DIAL_PROOF_ITEMS.length;
}

/* The file the maker gets: the build's name, the day it was written, the count, a line per
 * item with its box, and the plain statement that an unticked box is not confirmed. */
function proofText(name, proof, at) {
  /* A date is taken by its methods, not `instanceof`: the headless suite runs this file in
   * another realm, where a Date from outside is not the realm's own Date. */
  var when = at && typeof at.getTime === 'function' ? at : new Date();
  var lines = proofLines(proof);
  var done = proofTicked(proof);
  var out = [];
  out.push('PROOF CHECKLIST — ' + (name || 'Watch build'));
  out.push('Generated ' + when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }));
  out.push(proofSummary(proof) + ' confirmed');
  out.push('');
  lines.forEach(function (l) {
    out.push((l.ticked ? '[x] ' : '[ ] ') + l.label +
      (l.ticked ? '  (' + l.atWords + ')' : ''));
    if (l.note) out.push('      ' + l.note);
  });
  out.push('');
  out.push(done === lines.length
    ? 'Every item is confirmed. Keep this sheet with the order.'
    : 'A box that is not ticked is not confirmed. Do not order until every box is ticked.');
  out.push('Watch Studio · the ticks are the owner\'s record, not a maker\'s guarantee.');
  return out.join('\n') + '\n';
}
