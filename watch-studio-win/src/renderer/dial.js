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
 * The NH family dial carries four feet in two pairs. Every catalog case puts
 * the crown at 3, so the pair to keep is 12:08 / 12:38; 12:12 / 12:42 are the
 * other cast pair (Lucius Atelier's NH dial guide; the spacer takes two feet).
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
  /* Miyota 9015 and 9039 share one dial drawing: Ø28.0, 2.00 ± 0.04 mm centre hole, and two
   * Ø0.70 mm feet at DH11 / DH12 (2:33 and 8:24 on the dial, 11.85 / 2.83 and 11.60 / 3.76 mm
   * from the centre). Confirm the feet clear the case before cutting; dial dots are the fallback. */
  miyota9015: {
    dia: 28.0, hole: 2.00, holeNote: 'Miyota 9015 drawing (2.00 ± 0.04 mm; the 9039 uses the same cut)',
    feetSet: {
      count: 2, size: 'Ø0.70 mm (Miyota 9015 / 9039 dial drawing)',
      note: 'Two feet at the 9015 / 9039 drawing positions (DH11 / DH12); dial dots are the fallback.',
      positions: [
        { clock: '2:33', deg: 76.6, pair: 'Dial feet' },
        { clock: '8:24', deg: 252.0, pair: 'Dial feet' }
      ]
    }
  },
  /* Miyota 8215: Ø28.5 dial, 2.00 ± 0.04 mm centre hole, Ø0.725 mm feet at the 8215-33E dial
   * drawing positions DH1 / DH2 (about 5:39 and 10:48, 12.0 mm from the centre). The 36E
   * variant puts the date window at 6. */
  miyota8215: {
    dia: 28.5, hole: 2.00, holeNote: 'Miyota 8215-33E drawing (2.00 ± 0.04 mm)',
    feetSet: {
      count: 2, size: 'Ø0.725 mm (Miyota 8215-33E drawing)',
      note: 'Two feet at the 33E drawing positions; dial dots or the 929-610 dial screw are the fallback. The 36E variant puts the date at 6.',
      positions: [
        { clock: '5:39', deg: 169.7, pair: 'Dial feet' },
        { clock: '10:48', deg: 324.2, pair: 'Dial feet' }
      ]
    }
  },
  /* Miyota 9075 GMT: same two foot positions as the 9015 (DH11 / DH12), but the 24-hour wheel
   * wants a 2.50 ± 0.04 mm centre hole. Date window at 3. */
  miyota9075: {
    dia: 28.0, hole: 2.50, holeNote: 'Miyota 9075 drawing (2.50 ± 0.04 mm)',
    feetSet: {
      count: 2, size: 'Ø0.70 mm (Miyota 9075 dial drawing)',
      note: 'Two feet at the 9075 drawing positions (DH11 / DH12); dial dots are the fallback.',
      positions: [
        { clock: '2:33', deg: 76.6, pair: 'Dial feet' },
        { clock: '8:24', deg: 252.0, pair: 'Dial feet' }
      ]
    }
  },
  /* Miyota 2115: 10 1/2 ligne quartz with date at 3. Ø27.5 dial blank, 1.70 ± 0.04 mm centre
   * hole, Ø0.70 mm feet at DH3 / DH4 (4:44 and 10:36). */
  miyota2115: {
    dia: 27.5, hole: 1.70, holeNote: 'Miyota 2115 drawing (1.70 ± 0.04 mm)',
    feetSet: {
      count: 2, size: 'Ø0.70 mm (Miyota 2115 dial drawing)',
      note: 'Two feet at the 2115 drawing positions (DH3 / DH4); dial dots are the fallback.',
      positions: [
        { clock: '4:44', deg: 141.8, pair: 'Dial feet' },
        { clock: '10:36', deg: 317.7, pair: 'Dial feet' }
      ]
    }
  },
  /* Miyota 2035: 6 3/4 × 8 ligne quartz, no date. Ø27.5 dial blank, 1.70 ± 0.04 mm centre hole,
   * Ø0.70 mm feet at DH1 / DH2 (5:18 and 11:34). */
  miyota2035: {
    dia: 27.5, hole: 1.70, holeNote: 'Miyota 2035 drawing (1.70 ± 0.04 mm)',
    feetSet: {
      count: 2, size: 'Ø0.70 mm (Miyota 2035 dial drawing)',
      note: 'Two feet at the 2035 drawing positions (DH1 / DH2); dial dots are the fallback.',
      positions: [
        { clock: '5:18', deg: 159.2, pair: 'Dial feet' },
        { clock: '11:34', deg: 347.0, pair: 'Dial feet' }
      ]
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
  },
  ronda515: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the Ronda 515 drawing',
      note: 'Two feet; positions come from the Ronda 515 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  /* The VH31 and the VH60–VH65 share one 23.7 mm platform: the catalogued quartz dials are
   * Ø27.5, which is the blank the quartz cases take. The dials carry legs that drop into
   * holes in the main plate, so the positions come from the SII drawing. */
  vh31: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH31 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH31 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vh60: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH60 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH60 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vh61: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH61 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH61 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vh63: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH63 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH63 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vh64: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH64 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH64 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  vh65: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH65 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH65 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  /* Sunon SP28D: Ø23.70 mm, Ø1.70 mm centre hole and Ø0.70 mm holes for the dial legs. */
  sp28: {
    dia: 27.5, hole: 1.70, holeNote: 'Sunon SP28D drawing',
    feetSet: {
      count: 2, size: 'dial legs into Ø0.70 mm holes (Sunon SP28D drawing)',
      note: 'Two dial legs seat in Ø0.70 mm holes on the movement; positions come from the Sunon SP28D dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  /* Seiko VH68 is the same 23.7 mm platform as the VH60–VH65, with date at 2, 24-hour at 6
   * and day at 10; the blank is Ø27.5 and the legs follow the SII VH68 drawing. */
  vh68: {
    dia: 27.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the SII VH68 dial drawing',
      note: 'Two dial legs into holes on the movement; positions come from the SII VH68 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  /* Miyota 6S21 / 6S10: 34.6 mm movement (32.8 mm casing) and a Ø32.5 dial, feet per the
   * Miyota drawing — confirm before cutting. */
  miyota6s21: {
    dia: 32.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the Miyota 6S21 dial drawing',
      note: 'Two feet; positions come from the Miyota 6S21 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  miyota6s10: {
    dia: 32.5, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the Miyota 6S10 dial drawing',
      note: 'Two feet; positions come from the Miyota 6S10 dial drawing — confirm before cutting. Dial dots are the fallback.',
      positions: []
    }
  },
  /* Seiko 1F21: 10.0 × 12.5 mm ladies movement, sized to the round
   * Seiko 1F21-0050 case and its Ø20.0 mm crystal. */
  '1f21': {
    dia: 17.0, hole: null, holeNote: 'per maker cutout — confirm',
    feetSet: {
      count: 2, size: 'per the Seiko 1F21 dial drawing',
      note: 'Two dial legs; positions come from the Seiko 1F21 dial drawing — confirm before cutting. Dial dots are the fallback.',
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
  { v: 'radial', label: 'Radial brushed' },
  { v: 'matte', label: 'Matte' },
  { v: 'fume', label: 'Fumé' }
];

/* The dial blank and how its colour goes on. The base metal sets the blank and its guide
 * price; the colour finish picks paint, bare base metal or heat colour. Heat colour only
 * works on steel or copper, so the helpers clean old or unknown values, word the spec rows
 * and list what does not fit the chosen blank, maker preset or face image. */
var DIAL_MATERIALS = [
  { v: 'brass', label: 'Brass', price: 0 },
  { v: 'copper', label: 'Copper', price: 18 },
  { v: 'steel', label: 'Steel', price: 12 },
  { v: 'silver', label: 'Sterling silver', price: 48 }
];
var DIAL_COLOUR_FINISHES = [
  { v: 'paint', label: 'Paint', price: 0, metals: null },
  { v: 'base-metal', label: 'Base metal (bare)', price: 0, metals: null },
  { v: 'heat-colour', label: 'Heat colour', price: 22, metals: ['copper', 'steel'] }
];
function dialMaterialRow(dl) {
  var v = dl && dl.material;
  for (var i = 0; i < DIAL_MATERIALS.length; i++) if (DIAL_MATERIALS[i].v === v) return DIAL_MATERIALS[i];
  return DIAL_MATERIALS[0];
}
function dialColourFinishRow(dl) {
  var v = dl && dl.colourFinish;
  for (var i = 0; i < DIAL_COLOUR_FINISHES.length; i++) {
    if (DIAL_COLOUR_FINISHES[i].v === v) return DIAL_COLOUR_FINISHES[i];
  }
  return DIAL_COLOUR_FINISHES[0];
}
function dialMaterialId(dl) { return dialMaterialRow(dl).v; }
function dialColourFinishId(dl) { return dialColourFinishRow(dl).v; }
function dialMaterialCompatible(dl) {
  var route = dialColourFinishRow(dl);
  return !route.metals || route.metals.indexOf(dialMaterialId(dl)) >= 0;
}
function dialMaterialLabel(dl) {
  return dialMaterialRow(dl).label + ' · ' + dialColourFinishRow(dl).label;
}
function dialMaterialPriceLine(dl) {
  if (!dialMaterialCompatible(dl)) return 'Not available on ' + dialMaterialRow(dl).label.toLowerCase();
  var p = dialMaterialRow(dl).price + dialColourFinishRow(dl).price;
  return p > 0 ? 'Guide +$' + p + ' over the dial quote' : 'Included in the dial quote';
}
function dialMaterialNotes(dl) {
  var material = dialMaterialRow(dl), route = dialColourFinishRow(dl);
  var out = [];
  if (route.metals && route.metals.indexOf(material.v) < 0) {
    out.push('Heat colour is not available on ' + material.label.toLowerCase() +
      ': choose steel or copper, or change the colour finish to Paint or Base metal.');
  }
  if (dl && dl.maker === 'print' && (material.v !== 'brass' || route.v !== 'paint')) {
    out.push("Print on a supplied blank uses the maker's own blank: the dial material and colour finish are not ordered with that preset.");
  }
  if (dl && dl.face && dl.face.data && route.v !== 'paint') {
    out.push('A dial face image covers the blank: the ' +
      (route.v === 'heat-colour' ? 'heat colour' : 'base metal') + ' will not show.');
  }
  return out;
}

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

/* Finish of raised parts: polished keeps the chosen metal, brushed and satin shade it in
 * the preview so the maker and the designer see the same choice. */
var DIAL_RAISED_FINISHES = [
  { v: 'polished', label: 'Polished' },
  { v: 'brushed', label: 'Brushed' },
  { v: 'satin', label: 'Satin' }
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

/* Text blocks at 12 and 6: each line has its own font, size, ink, gap to the next line in
 * its block, bold and italic. A design saved before these fields, or a part built without
 * `textLines`, derives the classic brand and sub lines from brand/sub, font and textSize. */
var DIAL_TEXT_LINES_MAX = 8;
var DIAL_TEXT_SPACING = 0.6;
var DIAL_TEXT_POSITIONS = [
  { v: '12', label: 'At 12' },
  { v: '6', label: 'At 6' }
];
function dialTextSpacing(v) {
  var n = Number(v);
  if (!isFinite(n)) return DIAL_TEXT_SPACING;
  return Math.max(0, Math.min(4, Math.round(n * 10) / 10));
}
function dialTextLine(raw, fallback) {
  var src = raw && typeof raw === 'object' ? raw : {};
  var fb = fallback && typeof fallback === 'object' ? fallback : {};
  var text = String(src.text == null ? '' : src.text).replace(/\s+/g, ' ').trim().slice(0, 30);
  return {
    pos: src.pos === '6' ? '6' : '12',
    text: text,
    font: String(src.font == null ? (fb.font || 'sans') : src.font).trim().slice(0, 80) || 'sans',
    size: dialSizeValue(src.size == null ? (fb.size == null ? 100 : fb.size) : src.size),
    ink: dialInkHex(src.ink),
    spacing: dialTextSpacing(src.spacing == null ? (fb.spacing == null ? DIAL_TEXT_SPACING : fb.spacing) : src.spacing),
    bold: src.bold === true,
    italic: src.italic === true
  };
}
function dialTextLines(dl) {
  if (!dl) return [];
  var font = dl.font || 'sans';
  var size = dialSizeValue(dl.textSize);
  var fallback = { font: font, size: size, spacing: DIAL_TEXT_SPACING };
  if (Array.isArray(dl.textLines)) {
    return dl.textLines.slice(0, DIAL_TEXT_LINES_MAX).map(function (line) {
      return dialTextLine(line, fallback);
    });
  }
  var out = [];
  var brand = String(dl.brand == null ? '' : dl.brand).trim();
  var sub = String(dl.sub == null ? '' : dl.sub).trim();
  if (brand) out.push(dialTextLine({ pos: '12', text: brand }, fallback));
  if (sub) out.push(dialTextLine({ pos: '6', text: sub }, fallback));
  return out;
}
/* Keep the legacy brand/sub aliases in step with the first line of each block. */
function dialTextSyncLegacy(dl) {
  if (!dl || !Array.isArray(dl.textLines)) return;
  var first = { '12': '', '6': '' };
  dl.textLines.forEach(function (line) {
    var pos = line && line.pos === '6' ? '6' : '12';
    var text = String(line && line.text != null ? line.text : '').trim();
    if (!first[pos] && text) first[pos] = text;
  });
  dl.brand = first['12'];
  dl.sub = first['6'];
}
function dialTextLineSize(dl, line, rr) {
  var regs = dl && dl.subdials === '6912' ? dialRegisters(dl) : null;
  var base = rr * (line.pos === '6' ? (regs ? 0.07 : 0.085) : (regs ? 0.10 : 0.135));
  return base * (line.size / 100);
}
function dialTextTracking(rr, line) {
  return rr * (line.pos === '6' ? 0.014 : 0.02) * (line.size / 100);
}
/* Where every printed line sits, in drawing units. Lines in a block stack downward from
 * the classic anchor (the brand anchor at 12, the sub anchor at 6), with each line's gap
 * below adding space to the next. */
function dialTextPlacements(dl, rr) {
  var lines = dialTextLines(dl);
  var regs = dl && dl.subdials === '6912' ? dialRegisters(dl) : null;
  var subY = dialSubTextY(dl, rr);
  var anchor = { '12': regs ? -subY : -(rr * 0.5), '6': subY };
  var prev = {};
  var out = [];
  lines.forEach(function (line) {
    if (!line.text) return;
    var size = dialTextLineSize(dl, line, rr);
    var h = size * 0.78;
    var y = anchor[line.pos];
    if (prev[line.pos] != null) y = prev[line.pos].y + prev[line.pos].h / 2 + prev[line.pos].spacing + h / 2;
    prev[line.pos] = { y: y, h: h, spacing: line.spacing };
    var tracking = dialTextTracking(rr, line);
    out.push({
      pos: line.pos, text: line.text, font: line.font, fontFamily: dialFontFamily(line.font),
      size: size, ink: line.ink || dialTextInk(dl), bold: line.bold, italic: line.italic,
      spacing: line.spacing, tracking: tracking, y: y, top: line.pos === '12',
      opacity: line.pos === '12' ? '.92' : '.75'
    });
  });
  return out;
}

/* Spec and sheet wording for the text blocks, shared so both read the same. */
function dialTextAt(dl, pos, withFont) {
  var out = [];
  dialTextLines(dl).forEach(function (line) {
    if (!line.text || line.pos !== pos) return;
    out.push(withFont ? line.text + ' (' + dialFontLabel(line.font) + ')' : line.text);
  });
  return out.length ? out.join(' · ') : '—';
}
function dialTextSizeLine(dl) {
  var lines = dialTextLines(dl).filter(function (line) { return !!line.text; });
  if (!lines.length) return '';
  var rr = (Number(dl && dl.dia) || 28.5) / 2;
  var sizes = lines.map(function (line) {
    return { pos: line.pos, size: line.size, text: line.text, mm: dialTextLineSize(dl, line, rr) };
  });
  var same = sizes.every(function (s) { return s.size === sizes[0].size; });
  if (!same) {
    return 'Per line · ' + sizes.map(function (s) {
      return s.text + ' ' + s.mm.toFixed(2) + ' mm at ' + s.pos;
    }).join(' · ');
  }
  var parts = [];
  ['12', '6'].forEach(function (pos) {
    var first = sizes.filter(function (s) { return s.pos === pos; })[0];
    if (first) parts.push(first.mm.toFixed(2) + ' mm at ' + pos);
  });
  return sizes[0].size + '% · ' + parts.join(' · ');
}
function dialTextStylesLine(dl) {
  var lines = dialTextLines(dl).filter(function (line) { return !!line.text; });
  var legacySize = dialSizeValue(dl && dl.textSize);
  var legacyFont = (dl && dl.font) || 'sans';
  var seen = { '12': 0, '6': 0 };
  var custom = lines.length > 2;
  lines.forEach(function (line) {
    seen[line.pos]++;
    if (seen[line.pos] > 1 || line.font !== legacyFont || line.size !== legacySize ||
        line.ink || line.bold || line.italic || Math.abs(line.spacing - DIAL_TEXT_SPACING) > 1e-9) custom = true;
  });
  if (!custom) return '';
  return lines.map(function (line) {
    var bits = [dialFontLabel(line.font), line.size + '%',
      line.ink ? line.ink.toUpperCase() : 'follow print ink',
      line.spacing.toFixed(1) + ' mm gap'];
    if (line.bold) bits.push('bold');
    if (line.italic) bits.push('italic');
    return line.text + ' at ' + line.pos + ' (' + bits.join(' · ') + ')';
  }).join(' · ');
}

/* Engine-turned fields, the patterns a rose engine or a straight-line engine cuts into the
 * metal. Anything but `none` is drawn over the base colour in `dialPatternSvg`. */
var DIAL_PATTERNS = [
  { v: 'none', label: 'None (plain)' },
  { v: 'soleil', label: 'Soleil (sunburst)' },
  { v: 'squarewave', label: 'Square wave sunburst' },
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
    /* Blank metal and how the colour goes on: paint, base metal or heat colour. */
    material: 'brass',
    colourFinish: 'paint',
    indices: 'applied',
    metal: '#dfe6ee',
    /* Finish of raised indices and of raised artwork, plus the raised artwork colour when it
     * is independent of the index colour. Polished and a null colour keep the old look. */
    indexFinish: 'polished',
    artFinish: 'polished',
    artMetal: null,
    /* The ink for printed work — text, numerals, tracks, printed markers and register scales.
     * null follows the index / print accent, so an older design draws as it always did. */
    ink: null,
    lume: 'C3',
    track: true,
    /* How far the rim minute track sits in from the dial edge, in millimetres. */
    trackInset: 0.55,
    /* Rim minute track look: line ticks, dots or sub-minute ticks, with their size and count. */
    trackStyle: 'line',
    trackTicks: 4,
    trackSize: 100,
    /* Which hours carry a marker or numeral. null means every hour; otherwise a list of hour
     * indices (0 is 12 o'clock, 1 is 1 o'clock, ... 11 is 11 o'clock). */
    visibleHours: null,
    /* Hours whose minute-track tick is left out, kept separate from visibleHours. null means
     * every hour keeps its tick; otherwise a list of hour indices. */
    skipTickHours: null,
    /* Marker size as a percentage of the standard baton, dot or triangle, and how far every
     * marker and numeral sits in from the dial edge, in millimetres. */
    markerSize: 100,
    markerSpread: 0,
    /* Extra marker groups drawn over the base markers: [{ type, metal, hours }]. */
    markerGroups: [],
    /* Printed decoration rings and lines: [{ kind, metal, ... }]. */
    decorations: [],
    /* Height of applied markers above the dial face, in mm. Printed markers have no height. */
    indexHeight: 0.4,
    /* Centre hole in millimetres; null follows the movement's standard hole. */
    centreHole: null,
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
    /* Text runs straight across at 12 and 6, or curved along the dial. */
    curvedText: false,
    /* Extra complication window at 6: none, moonphase, power or daynight. */
    extraWindow: 'none',
    /* Print layers top to bottom (front to back). */
    printLayers: dialLayerDefaultList(),
    /* Explicit making method per element; missing keys follow the drawing. */
    elementMethods: {},
    logo: null,
    /* Lower logo at 6 o'clock, and custom marker artwork that replaces the drawn hour markers. */
    logo2: null,
    markerArt: null,
    markerArtTurn: true,
    numerals: 'none',
    layout: 'full',
    datePos: '3',
    pattern: 'none',
    patternSpacing: 4,
    patternDepth: 0.5,
    /* Sector dial structure: none, two circles, or two circles with a crosshair in the
     * inner circle. Sector numerals print 12, 3, 6 and 9 between the circles. */
    sector: 'none',
    sectorNumerals: false,
    shape: 'round',
    /* Optional custom dial cut for a non-standard case: a diameter in millimetres
     * (null follows the movement or square case opening) and a shape override
     * (null/'' follows the design's shape, 'round' or 'square'). */
    customDia: null,
    customShape: null,
    face: null,
    /* How the dial gets made: an id from DIAL_MAKER_PRESETS. */
    maker: 'made'
  };
}

/* The rim minute track sits this far in from the dial edge. Older designs and catalogue
 * dials have no field and keep the original 0.55 mm. */
function dialTrackInset(dl) {
  var v = dl && dl.trackInset != null ? Number(dl.trackInset) : 0.55;
  if (!isFinite(v)) v = 0.55;
  return Math.min(5, Math.max(0.5, Math.round(v * 100) / 100));
}

/* Marker size is 50–200%; spread is 0–4 mm in from the trim edge. */
var DIAL_MARKER_SIZE_MIN = 50;
var DIAL_MARKER_SIZE_MAX = 200;
function dialMarkerSizePct(dl) {
  var v = dl && dl.markerSize != null ? Number(dl.markerSize) : 100;
  if (!isFinite(v) || v <= 0) return 100;
  return Math.max(DIAL_MARKER_SIZE_MIN, Math.min(DIAL_MARKER_SIZE_MAX, Math.round(v)));
}
function dialMarkerScale(dl) {
  return dialMarkerSizePct(dl) / 100;
}
function dialMarkerSpread(dl) {
  var v = dl && dl.markerSpread != null ? Number(dl.markerSpread) : 0;
  if (!isFinite(v)) v = 0;
  return Math.round(Math.min(4, Math.max(0, v)) * 10) / 10;
}
function dialRound3(v) {
  return Math.round(Number(v) * 1000) / 1000;
}

/* Uploaded images travel as data URLs. Marker artwork and the lower logo use the same
 * checks as the logo and dial-face image, so a hand-edited save cannot point them at a
 * non-image string. */
function dialImageValid(v) {
  return !!(v && typeof v === 'object' && typeof v.data === 'string' && /^data:image\//.test(v.data));
}
function dialMarkerArt(dl) {
  return dl && dialImageValid(dl.markerArt) ? dl.markerArt : null;
}
function dialMarkerArtTurn(dl) {
  return !(dl && dl.markerArtTurn === false);
}

/* Applied index height is 0–1.5 mm above the dial face. */
var DIAL_INDEX_HEIGHT_MIN = 0;
var DIAL_INDEX_HEIGHT_MAX = 1.5;
function dialIndexHeight(dl) {
  var v = dl && dl.indexHeight != null ? Number(dl.indexHeight) : 0.4;
  if (!isFinite(v)) return 0.4;
  return Math.round(Math.min(DIAL_INDEX_HEIGHT_MAX, Math.max(DIAL_INDEX_HEIGHT_MIN, v)) * 100) / 100;
}

/* Extra marker groups: one type at chosen hours, drawn over the base markers. */
var DIAL_MARKER_GROUP_TYPES = [
  { v: 'triangle', label: 'Triangle' },
  { v: 'applied', label: 'Applied baton' },
  { v: 'printed', label: 'Printed baton' },
  { v: 'dots', label: 'Dot' }
];
var DIAL_MAX_GROUPS = 4;
function dialMarkerGroups(dl) {
  var arr = dl && Array.isArray(dl.markerGroups) ? dl.markerGroups : [];
  var all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  var out = [];
  for (var i = 0; i < arr.length && out.length < DIAL_MAX_GROUPS; i++) {
    var raw = arr[i] || {};
    var type = '';
    DIAL_MARKER_GROUP_TYPES.forEach(function (t) { if (t.v === raw.type) type = t.v; });
    if (!type) type = 'triangle';
    var hours = Array.isArray(raw.hours) ? dialHoursValue(raw.hours) : [0];
    if (hours === null) hours = all;
    out.push({ type: type, metal: dialInkHex(raw.metal), hours: hours });
  }
  return out;
}

/* Decoration rings, lines and radial scales. Rings sit at the dial centre; lines sit at a
 * distance from the centre and turn from 12 o’clock; scales print ticks and numbers inside
 * their circle. Each is printed in the print ink unless given a metal. */
var DIAL_DECORATION_TYPES = [
  { v: 'ring', label: 'Ring' },
  { v: 'line', label: 'Line' },
  { v: 'tachymeter', label: 'Tachymeter' },
  { v: 'pulsometer', label: 'Pulsometer' },
  { v: 'telemeter', label: 'Telemeter (km)' }
];
/* Radial scales use the chronograph seconds hand. Angles run clockwise from 12 o'clock:
 * tachymeter = 3600 / seconds over one minute (60 at 12, 500 at 43.2°); pulsometer = 30
 * beats at 1800 / seconds; telemeter = sound at 343 m/s, 2.915 s per km. */
var DIAL_RADIAL_SCALES = {
  tachymeter: {
    values: [60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190,
      200, 210, 220, 230, 240, 250, 275, 300, 400, 500],
    labels: [60, 80, 100, 120, 150, 180, 200, 250, 300, 500],
    angle: function (v) { return 21600 / v; }
  },
  pulsometer: {
    values: [40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200],
    labels: [40, 50, 60, 70, 80, 90, 100, 120, 150, 200],
    angle: function (v) { return 10800 / v; }
  },
  telemeter: {
    values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    labels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    angle: function (v) { return v * 2.915 / 60 * 360; }
  }
};
var DIAL_MAX_DECORATIONS = 4;
function dialDecorationNum(v, min, max, fallback) {
  var n = Number(v);
  if (!isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}
function dialDecorationIsScale(kind) {
  return Object.prototype.hasOwnProperty.call(DIAL_RADIAL_SCALES, kind);
}
function dialRadialScaleMarks(kind) {
  var def = DIAL_RADIAL_SCALES[kind];
  if (!def) return [];
  return def.values.map(function (v) {
    var angle = def.angle(v);
    angle = Math.round((((angle % 360) + 360) % 360) * 100) / 100;
    return { value: v, angle: angle, label: def.labels.indexOf(v) !== -1 };
  });
}
/* Ticks and numbers print inside the scale circle. Numbers sit inside the tick ends and
 * scale with the circle so close marks such as 400 and 500 stay apart. The same geometry
 * feeds the drawing, the layout checks and the scale edge test. */
function dialScaleGeometry(dc) {
  var r = dc.dia / 2;
  var font = Math.min(1.05, Math.max(0.55, dc.dia * 0.045));
  var tick = Math.min(1, Math.max(0.35, dc.dia * 0.04));
  var labelR = Math.max(0.8, r - tick - font * 0.8);
  return { r: r, font: font, tick: tick, minor: tick * 0.55, labelR: labelR,
    innerR: Math.max(0, labelR - font * 0.6), outerR: r + dc.thickness / 2 };
}
function dialDecorations(dl) {
  var arr = dl && Array.isArray(dl.decorations) ? dl.decorations : [];
  var out = [];
  for (var i = 0; i < arr.length && out.length < DIAL_MAX_DECORATIONS; i++) {
    var raw = arr[i] || {};
    if (raw.kind === 'line') {
      out.push({ kind: 'line', metal: dialInkHex(raw.metal),
        len: dialDecorationNum(raw.len, 1, 16, 6),
        thickness: dialDecorationNum(raw.thickness, 0.1, 1.5, 0.4),
        dist: dialDecorationNum(raw.dist, 1, 12, 6),
        angle: dialDecorationNum(raw.angle, 0, 360, 180) });
    } else if (dialDecorationIsScale(raw.kind)) {
      out.push({ kind: raw.kind, metal: dialInkHex(raw.metal),
        dia: dialDecorationNum(raw.dia, 8, 26, 24),
        thickness: dialDecorationNum(raw.thickness, 0.1, 1.5, 0.25) });
    } else {
      out.push({ kind: 'ring', metal: dialInkHex(raw.metal),
        dia: dialDecorationNum(raw.dia, 4, 26, 24),
        thickness: dialDecorationNum(raw.thickness, 0.1, 1.5, 0.3) });
    }
  }
  return out;
}

/* Extra complication window at 6 o'clock. It takes the 6 hour marker like a date window. */
var DIAL_EXTRA_WINDOWS = [
  { v: 'none', label: 'None' },
  { v: 'moonphase', label: 'Moon phase' },
  { v: 'power', label: 'Power reserve' },
  { v: 'daynight', label: 'Day-night' }
];
function dialExtraWindow(dl) {
  var v = dl && dl.extraWindow;
  return v === 'moonphase' || v === 'power' || v === 'daynight' ? v : 'none';
}
function dialExtraWindowSlot(dl) {
  return dialExtraWindow(dl) !== 'none' ? 6 : -1;
}
function dialExtraWindowSpec(dl) {
  var id = dialExtraWindow(dl);
  return id === 'none' ? 'None' : labelOf(DIAL_EXTRA_WINDOWS, id) + " at 6 o'clock";
}

/* Print layers, top to bottom (front to back). The exported SVG draws them in reverse, so the
 * rows read the way a layers panel does: the top row prints over the rows below. */
var DIAL_SVG_LAYERS = ['surface', 'track', 'decorations', 'markers', 'gmt', 'subdials', 'windows', 'date', 'text', 'logo'];
var DIAL_PRINT_LAYER_LABELS = {
  surface: 'Surface', track: 'Minute track', decorations: 'Decorations', markers: 'Markers and numerals',
  gmt: '24-hour track', subdials: 'Registers', windows: 'Extra window', date: 'Date window',
  text: 'Text', logo: 'Logo'
};
function dialLayerDefaultList() {
  return DIAL_SVG_LAYERS.slice().reverse();
}
/* Each row is a layer type. Old object rows keep their type, invalid and repeated rows are
 * dropped, and missing layers are put back in their standard places. */
function dialPrintLayers(dl) {
  var raw = dl && Array.isArray(dl.printLayers) ? dl.printLayers : null;
  if (!raw) return dialLayerDefaultList();
  var out = [];
  raw.forEach(function (row) {
    var type = typeof row === 'string' ? row : row && typeof row === 'object' ? String(row.type || '') : '';
    if (DIAL_SVG_LAYERS.indexOf(type) === -1 || out.indexOf(type) !== -1) return;
    out.push(type);
  });
  var defaults = dialLayerDefaultList();
  defaults.forEach(function (type) {
    if (out.indexOf(type) !== -1) return;
    var at = out.length;
    for (var i = 0; i < out.length; i++) {
      if (defaults.indexOf(out[i]) > defaults.indexOf(type)) { at = i; break; }
    }
    out.splice(at, 0, type);
  });
  return out;
}
function dialPrintLayerDisplay(type) {
  return DIAL_PRINT_LAYER_LABELS[type] || type;
}
function dialPrintLayersLabel(dl) {
  return dialPrintLayers(dl).map(dialPrintLayerDisplay).join(' · ') + ' — front to back';
}
function dialPrintLayersCustom(dl) {
  return JSON.stringify(dialPrintLayers(dl)) !== JSON.stringify(dialLayerDefaultList());
}
function dialLayerMoved(dl, type, delta) {
  var list = dialPrintLayers(dl);
  var from = list.indexOf(type);
  var to = from + (Number(delta) < 0 ? -1 : 1);
  if (from < 0 || delta === 0 || to < 0 || to >= list.length) return list;
  var moved = list.splice(from, 1)[0];
  list.splice(to, 0, moved);
  return list;
}

/* Production methods: how the maker makes each printed element. A design keeps only the
 * explicit picks; an element without one follows the drawing, so applied markers stay applied
 * and the rest print. Old designs keep their old words. */
var DIAL_PRODUCTION_ELEMENTS = [
  { key: 'markers', label: 'Markers' },
  { key: 'numerals', label: 'Numerals' },
  { key: 'logo', label: 'Logo' },
  { key: 'text', label: 'Text' },
  { key: 'track', label: 'Minute track' },
  { key: 'decorations', label: 'Decorations' }
];
var DIAL_PRODUCTION_METHODS = [
  { v: 'pad-print', label: 'Pad-print' },
  { v: 'engraving', label: 'Engraving' },
  { v: 'decal', label: 'Decal' },
  { v: 'applied', label: 'Applied' }
];
function dialMethodValid(v) {
  return DIAL_PRODUCTION_METHODS.some(function (m) { return m.v === v; });
}
function dialSavedElementMethods(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  DIAL_PRODUCTION_ELEMENTS.forEach(function (el) {
    if (dialMethodValid(raw[el.key])) out[el.key] = raw[el.key];
  });
  return out;
}
function dialProductionMethod(dl, key) {
  var saved = dialSavedElementMethods(dl && dl.elementMethods);
  if (saved[key]) return saved[key];
  if (key === 'markers') return dialHasAppliedMarkers(dl) ? 'applied' : 'pad-print';
  return 'pad-print';
}
function dialElementMethods(dl) {
  var out = {};
  DIAL_PRODUCTION_ELEMENTS.forEach(function (el) {
    out[el.key] = dialProductionMethod(dl, el.key);
  });
  return out;
}
function dialElementMethodsLabel(dl) {
  var methods = dialElementMethods(dl);
  return DIAL_PRODUCTION_ELEMENTS.map(function (el) {
    return el.label + ': ' + labelOf(DIAL_PRODUCTION_METHODS, methods[el.key]);
  }).join(' · ');
}

/* Raised parts can have their own finish and colour. Raised indices use the index colour and
 * indexFinish; raised artwork is any non-marker element set to Applied in Production methods
 * and uses artMetal (null follows the index colour) and artFinish. Polished returns the
 * chosen colour unchanged; brushed and satin shade it for the preview and export. */
function dialRaisedFinishId(v) {
  for (var i = 0; i < DIAL_RAISED_FINISHES.length; i++) {
    if (DIAL_RAISED_FINISHES[i].v === v) return v;
  }
  return 'polished';
}
function dialIndexFinish(dl) { return dialRaisedFinishId(dl && dl.indexFinish); }
function dialArtFinish(dl) { return dialRaisedFinishId(dl && dl.artFinish); }
function dialRaisedTone(hex, finish) {
  var c = dialInkHex(hex) || '#dfe6ee';
  if (finish === 'brushed') return dialShade(c, -0.12);
  if (finish === 'satin') return dialShade(c, 0.12);
  return c;
}
function dialIndexPaint(dl, colour) {
  return dialRaisedTone(dialInkHex(colour) || dialInkHex(dl && (dl.accent || dl.metal)) || '#dfe6ee',
    dialIndexFinish(dl));
}
function dialArtMetal(dl) {
  return dialInkHex(dl && dl.artMetal) || dialInkHex(dl && (dl.accent || dl.metal)) || '#dfe6ee';
}
function dialArtPaint(dl) {
  return dialRaisedTone(dialArtMetal(dl), dialArtFinish(dl));
}
function dialRaisedArtKeys(dl) {
  return DIAL_PRODUCTION_ELEMENTS.filter(function (el) {
    return el.key !== 'markers' && dialProductionMethod(dl, el.key) === 'applied';
  }).map(function (el) { return el.key; });
}
function dialRaisedArtActive(dl) { return dialRaisedArtKeys(dl).length > 0; }
/* True when raised artwork actually draws with the shared artwork colour. Decorations with
 * their own metal keep that metal, so they do not count here. */
function dialRaisedArtPaintUsed(dl) {
  var applied = function (key) { return dialProductionMethod(dl, key) === 'applied'; };
  if (applied('numerals') && dialHasNumerals(dl)) return true;
  if (applied('logo') && dl && dl.logo && dl.logo.data) return true;
  if (applied('text') && dialTextLines(dl).some(function (l) { return !!l.text; })) return true;
  if (applied('track') && dl.track !== false &&
      !((dl.pattern || 'none') === 'squarewave' && !(dl.face && dl.face.data))) return true;
  if (applied('decorations') && dialDecorations(dl).some(function (dc) { return !dc.metal; })) return true;
  return false;
}
function dialRaisedColourText(hex) {
  var h = dialInkHex(hex) || '#dfe6ee';
  for (var i = 0; i < DIAL_METALS.length; i++) {
    if (DIAL_METALS[i].v === h) return DIAL_METALS[i].label + ' (' + h.toUpperCase() + ')';
  }
  return h.toUpperCase();
}
function dialRaisedIndexSpec(dl) {
  if (!dialHasAppliedMarkers(dl)) return 'Not applicable — no applied markers drawn';
  var colour = dialInkHex(dl && (dl.accent || dl.metal)) || '#dfe6ee';
  return labelOf(DIAL_RAISED_FINISHES, dialIndexFinish(dl)) + ' finish · ' +
    dialRaisedColourText(colour);
}
function dialRaisedArtSpec(dl) {
  var keys = dialRaisedArtKeys(dl);
  if (!keys.length) return 'Not used — no element set to Applied in Production methods';
  var labels = DIAL_PRODUCTION_ELEMENTS.filter(function (el) {
    return keys.indexOf(el.key) >= 0;
  }).map(function (el) { return el.label.toLowerCase(); });
  var where = labels.length === 1 ? labels[0]
    : labels.length === 2 ? labels[0] + ' and ' + labels[1]
      : labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1];
  var colour = dialRaisedColourText(dialArtMetal(dl));
  if (!dialInkHex(dl && dl.artMetal)) colour += ' · follows index colour';
  return labelOf(DIAL_RAISED_FINISHES, dialArtFinish(dl)) + ' finish · ' + colour +
    ' · applied to ' + where;
}

/* Full-look presets: a named set of look choices that can be put onto any design. The
 * artwork, dial cut, name and maker preset are not part of a look. */
var DIAL_PRESETS_MAX = 8;
var DIAL_LOOK_FIELDS = [
  'color', 'colorRef', 'subColor', 'finish', 'pattern', 'patternSpacing', 'patternDepth',
    'indices', 'metal', 'indexFinish', 'artMetal', 'artFinish', 'ink', 'lume', 'numerals', 'layout', 'track', 'gmtTrack', 'trackInset',
  'trackStyle', 'trackTicks', 'trackSize', 'visibleHours', 'skipTickHours', 'markerSize', 'markerSpread',
  'markerGroups', 'decorations', 'sector', 'sectorNumerals', 'indexHeight', 'brand', 'sub', 'font', 'fontEmbed',
  'numberSize', 'textSize', 'textLines', 'curvedText', 'extraWindow', 'printLayers'
];
function dialCleanLook(raw) {
  var out = {};
  if (!raw || typeof raw !== 'object') return out;
  DIAL_LOOK_FIELDS.forEach(function (k) {
    if (raw[k] === undefined) return;
    var v = raw[k];
    if (k === 'visibleHours') {
      if (v === null || Array.isArray(v)) out[k] = dialHoursValue(v);
      return;
    }
    if (k === 'skipTickHours') {
      if (v === null || Array.isArray(v)) out[k] = dialSkipTickHoursValue(v);
      return;
    }
    if (k === 'markerGroups') {
      if (Array.isArray(v)) out[k] = dialMarkerGroups({ markerGroups: v });
      return;
    }
    if (k === 'decorations') {
      if (Array.isArray(v)) out[k] = dialDecorations({ decorations: v });
      return;
    }
    if (k === 'sector') {
      out[k] = dialSector({ sector: v });
      return;
    }
    if (k === 'indexFinish' || k === 'artFinish') {
      out[k] = dialRaisedFinishId(v);
      return;
    }
    if (k === 'artMetal') {
      if (v === null || dialInkHex(v)) out[k] = dialInkHex(v);
      return;
    }
    if (k === 'printLayers') {
      if (Array.isArray(v)) out[k] = dialPrintLayers({ printLayers: v });
      return;
    }
    if (k === 'textLines') {
      if (Array.isArray(v)) out[k] = dialTextLines({ textLines: v, font: raw.font, textSize: raw.textSize });
      return;
    }
    if (k === 'indexHeight') {
      if (typeof v === 'number' && isFinite(v)) out[k] = dialIndexHeight({ indexHeight: v });
      return;
    }
    if (k === 'color' || k === 'colorRef' || k === 'subColor') {
      if (v === null || (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v))) out[k] = v;
      return;
    }
    if (k === 'metal') {
      if (dialInkHex(v)) out[k] = dialInkHex(v);
      return;
    }
    if (k === 'ink') {
      if (v === null || dialInkHex(v)) out[k] = dialInkHex(v);
      return;
    }
    if (k === 'track' || k === 'gmtTrack' || k === 'sectorNumerals' || k === 'fontEmbed' || k === 'curvedText') {
      if (typeof v === 'boolean') out[k] = v;
      return;
    }
    if (typeof v === 'string') out[k] = v.slice(0, 80);
    else if (typeof v === 'number' && isFinite(v)) out[k] = v;
  });
  return out;
}
function dialApplyLook(design, look) {
  var clean = dialCleanLook(look);
  Object.keys(clean).forEach(function (k) { design[k] = clean[k]; });
  return design;
}
function dialPresetLook(raw) {
  var src = raw && typeof raw === 'object' ? raw : {};
  var clean = dialCleanLook(src);
  if (!Object.prototype.hasOwnProperty.call(clean, 'textLines')) {
    clean.textLines = dialTextLines(Object.assign({}, defaultDialDesign(), src));
  }
  return Object.assign(dialCleanLook(defaultDialDesign()), clean);
}
function dialPresetClean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  var name = String(raw.name || '').trim().slice(0, 24);
  if (!name) return null;
  var clean = dialCleanLook(raw.look);
  if (!Object.keys(clean).length) return null;
  return { id: String(raw.id || '').slice(0, 40), name: name,
    look: Object.assign(dialPresetLook(null), clean) };
}
function dialPresetFromDesign(design, name, id) {
  var label = String(name || '').trim().slice(0, 24) || 'Preset';
  return { id: String(id || ''), name: label, look: dialPresetLook(design) };
}
function dialSavePreset(list, design, name, id) {
  var arr = Array.isArray(list) ? list.slice() : [];
  var label = String(name || '').trim().slice(0, 24) ||
    (design && design.name ? String(design.name).trim().slice(0, 24) : '') || 'Preset';
  var idx = -1;
  for (var i = 0; i < arr.length; i++) {
    if (arr[i] && String(arr[i].name || '').toLowerCase() === label.toLowerCase()) idx = i;
  }
  if (idx >= 0) {
    arr[idx] = dialPresetFromDesign(design, label, arr[idx].id);
    return { presets: arr, name: label, saved: true, updated: true };
  }
  if (arr.length >= DIAL_PRESETS_MAX) {
    return { presets: arr, name: label, saved: false, updated: false, full: true };
  }
  arr.push(dialPresetFromDesign(design, label, id));
  return { presets: arr, name: label, saved: true, updated: false };
}

/* Sorted unique hour indices 0–11 from any array; repeats and out-of-range values drop out. */
function dialHourList(v) {
  if (!Array.isArray(v)) return [];
  var seen = [];
  v.forEach(function (x) {
    var n = Number(x);
    if (n === Math.floor(n) && n >= 0 && n <= 11 && seen.indexOf(n) < 0) seen.push(n);
  });
  return seen.sort(function (a, b) { return a - b; });
}
/* The hours that show a marker or numeral. A design saved before this field keeps all twelve.
 * Values outside 0–11 and repeats are ignored; all twelve returns null. */
function dialHoursValue(v) {
  if (!Array.isArray(v)) return null;
  var seen = dialHourList(v);
  if (seen.length === 12) return null;
  return seen;
}
function dialVisibleHours(dl) {
  var list = dialHoursValue(dl && dl.visibleHours);
  var out = [];
  for (var i = 0; i < 12; i++) out.push(!list || list.indexOf(i) !== -1);
  return out;
}
/* Hours whose minute-track tick is skipped. All twelve is valid; an empty list means none. */
function dialSkipTickHours(dl) {
  return dialHourList(dl && dl.skipTickHours);
}
function dialSkipTickHoursValue(v) {
  var list = dialSkipTickHours({ skipTickHours: v });
  return list.length ? list : null;
}

/* Rim minute track look, kept in one place for the drawing, the spec and the sheet. */
var DIAL_TRACK_STYLES = [
  { v: 'line', label: 'Line ticks' },
  { v: 'dot', label: 'Dots' },
  { v: 'subminute', label: 'Sub-minute ticks' }
];
function dialTrackStyle(dl) {
  var v = dl && dl.trackStyle;
  return v === 'dot' || v === 'subminute' ? v : 'line';
}
function dialTrackTicks(dl) {
  var v = dl && dl.trackTicks != null ? Number(dl.trackTicks) : 4;
  if (!isFinite(v)) return 4;
  return Math.max(1, Math.min(4, Math.round(v)));
}
function dialTrackSizePct(dl) {
  var v = dl && dl.trackSize != null ? Number(dl.trackSize) : 100;
  if (!isFinite(v) || v <= 0) return 100;
  return Math.max(50, Math.min(200, Math.round(v)));
}

/* A custom centre hole is 0–5 mm; 0 means no hole and null follows the movement. */
function dialHoleValue(v) {
  if (v == null || v === '') return null;
  var n = Number(v);
  if (!isFinite(n)) return null;
  return Math.round(Math.min(5, Math.max(0, n)) * 100) / 100;
}

function dialHoleFor(part, mv) {
  if (part && part.centreHole != null) return Number(part.centreHole);
  var fit = DIAL_FIT[mv && mv.family] || {};
  return fit.hole == null ? null : Number(fit.hole);
}

function dialHoleSpec(part, mv) {
  var fit = DIAL_FIT[mv.family] || {};
  var def = fit.hole == null ? null : Number(fit.hole);
  var hole = dialHoleFor(part, mv);
  if (hole == null) return fit.holeNote || 'per maker cutout — confirm';
  if (hole === 0) return 'None — no centre hole';
  var custom = part && part.centreHole != null && (def == null || Math.abs(def - hole) > 1e-9);
  if (custom) {
    return 'Ø' + hole.toFixed(2) + ' mm — custom override' +
      (def == null ? '; movement default is per maker cutout' : '; movement default is Ø' + def.toFixed(2) + ' mm') +
      ' — confirm with the maker';
  }
  return 'Ø' + hole.toFixed(2) + ' mm' + (fit.holeNote ? ' (' + fit.holeNote + ')' : '');
}

/* The short note under the centre-hole control, shared with the tablet page. */
function dialHoleNote(mv, d) {
  var fit = DIAL_FIT[mv.family] || {};
  var def = fit.hole == null ? null : Number(fit.hole);
  if (d.centreHole == null) {
    return def == null
      ? 'Movement default: per maker cutout — enter the hole from the movement drawing if you know it.'
      : 'Movement default: Ø' + def.toFixed(2) + ' mm' + (fit.holeNote ? ' (' + fit.holeNote + ')' : '') + '.';
  }
  var h = Number(d.centreHole);
  if (h === 0) return 'No centre hole — confirm this with the maker.';
  return 'Custom centre hole Ø' + h.toFixed(2) + ' mm' +
    (def == null ? ' — confirm against the movement drawing.' :
      Math.abs(def - h) < 1e-9 ? ' — same as the movement default.' :
        ' — movement default is Ø' + def.toFixed(2) + ' mm. Confirm with the maker.');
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
  d.finish = dl.texture === 'fume' ? 'fume' : dl.texture === 'matte' ? 'matte' : dl.texture === 'radial' ? 'radial' : 'sunray';
  d.indices = dl.indices === 'applied' ? 'applied' : dl.indices === 'none' ? 'none' : 'printed';
  if (dl.lume) d.lume = dl.lume;
  if (dl.track === false) d.track = false;
  if (dl.trackStyle) d.trackStyle = dl.trackStyle;
  if (dl.trackInset != null) d.trackInset = dl.trackInset;
  if (dl.trackSize != null) d.trackSize = dl.trackSize;
  if (dl.trackDotUniform) d.trackDotUniform = true;
  if (dl.batonWidth != null) d.batonWidth = dl.batonWidth;
  if (dl.batonLength != null) d.batonLength = dl.batonLength;
  if (dl.batonInset != null) d.batonInset = dl.batonInset;
  if (dl.batonGap != null) d.batonGap = dl.batonGap;
  if (dl.doubleBaton12) d.doubleBaton12 = true;
  if (dl.batonOutline) d.batonOutline = true;
  if (dl.batonPolished) d.batonPolished = true;
  if (dl.matteGrain) d.matteGrain = true;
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
  return layout === '369' || layout === '3-6-9' ? '3-6-9'
    : (layout === '39' || layout === '39vk' || layout === '39c' || layout === '3-9') ? '3 and 9'
      : layout === '6912' || layout === '6s10' ? '6, 9 and 12'
        : layout === '12-6' ? '12 and 6'
          : layout === '2-6-10' ? '2, 6 and 10' : layout;
}

/* The movements the dial designer can cut for: the ones with a DIAL_FIT entry (a blank
 * diameter and feet). Reference-only movements, and movements with no dial cut listed,
 * stay in the bench tray only. */
function dialMovements() {
  return CATALOG.movements.filter(function (m) { return !!DIAL_FIT[m.family]; });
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

/* A point on the dial's rim, `inset` mm in from the edge, on the ray at `deg` degrees
 * clockwise from 12, with the unit normal that points inward from the edge there. A round
 * dial gives a circle; a square dial uses the same rounded square as its outline, inset from
 * the edge, so a rim track keeps the shape of the dial. A corner tighter than the inset turns
 * sharp, as an offset of a rounded square does. */
function dialRimPoint(dl, rr, inset, deg) {
  var a = deg * Math.PI / 180;
  var ux = Math.sin(a), uy = -Math.cos(a);
  if (dialShapeOf(dl) !== 'square') {
    var rad = rr - inset;
    return { x: ux * rad, y: uy * rad, nx: -ux, ny: -uy };
  }
  var ax = Math.abs(ux), ay = Math.abs(uy);
  var sx = ux < 0 ? -1 : 1, sy = uy < 0 ? -1 : 1;
  var h = rr - inset;
  var c = Math.max(0, dialCorner(rr) - inset);
  var px, py, nx, ny;
  if (ax >= ay && ay / ax <= (h - c) / h) {
    px = h; py = h * ay / ax; nx = -1; ny = 0;
  } else if (ay > ax && ax / ay <= (h - c) / h) {
    px = h * ax / ay; py = h; nx = 0; ny = -1;
  } else {
    var q = h - c;
    var disc = q * q * (ax + ay) * (ax + ay) - 2 * q * q + c * c;
    var t = q * (ax + ay) - Math.sqrt(Math.max(0, disc));
    px = ax * t; py = ay * t;
    nx = -(px - q) / c; ny = -(py - q) / c;
  }
  return { x: sx * px, y: sy * py, nx: sx * nx, ny: sy * ny };
}

/* How far a point lies inside the dial edge, in millimetres; negative when it is past the
 * edge. A round dial measures the radius; a square dial measures the rounded square. */
function dialEdgeClearance(dl, rr, x, y) {
  var ax = Math.abs(x), ay = Math.abs(y);
  if (dialShapeOf(dl) !== 'square') return rr - Math.sqrt(x * x + y * y);
  var c = dialCorner(rr), q = rr - c;
  if (ax <= q || ay <= q) return rr - Math.max(ax, ay);
  return c - Math.sqrt((ax - q) * (ax - q) + (ay - q) * (ay - q));
}

/* The square half-width of a GMT 24-hour track on a square dial. The track sits inside the
 * hour markers as it does on a round dial, and its corners must clear the nearest marker on
 * the 30° and 60° rays: the inside base of a triangle marker, with 0.3 mm to spare. */
function dialGmtSquareHalf(rr) {
  return (0.9 * rr - 3.5) * Math.cos(Math.PI / 6);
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

/* Custom dial cut for non-standard cases. The renderer draws two outlines: round and square
 * (if cushion or tonneau outlines are added to dialOutlineSvg later, add them here too).
 * The diameter runs 18–45 mm and is kept to 0.1 mm; null follows the movement cut. */
var DIAL_CUSTOM_DIA_MIN = 18;
var DIAL_CUSTOM_DIA_MAX = 45;

function dialCustomDia(v) {
  if (v == null || v === '') return null;
  var n = Number(v);
  if (!isFinite(n)) return null;
  return Math.round(Math.min(DIAL_CUSTOM_DIA_MAX, Math.max(DIAL_CUSTOM_DIA_MIN, n)) * 10) / 10;
}

function dialCustomShape(v) {
  if (v === 'round') return 'round';
  if (v === 'square') return 'square';
  return null;
}

/* What the design cuts the dial to: shape and diameter, plus the automatic cut it would
 * have had without the override. A square automatic cut is 0.4 mm under the case opening. */
function dialCutFor(design, mv, opening) {
  var d = design || {};
  var fit = DIAL_FIT[mv && mv.family] || { dia: 28.5, hole: null };
  var open = Number(opening) > 0 ? Number(opening) : 0;
  function autoSquareDia() {
    return open > 0 ? Math.round((open - 0.4) * 10) / 10 : fit.dia;
  }
  var autoShape = dialShapeOf(d);
  var autoDia = autoShape === 'square' ? autoSquareDia() : fit.dia;
  var customShape = dialCustomShape(d.customShape);
  var customDia = dialCustomDia(d.customDia);
  var shape = customShape != null ? customShape : autoShape;
  var dia = customDia != null ? customDia
    : (shape === 'square' ? autoSquareDia() : fit.dia);
  return { shape: shape === 'square' ? 'square' : 'round', dia: dia,
    customShape: customShape, customDia: customDia,
    autoShape: autoShape, autoDia: autoDia,
    isCustom: customDia != null || (customShape != null && customShape !== autoShape) };
}

function dialCutSizeText(shape, dia) {
  return shape === 'square' ? Number(dia).toFixed(2) + ' mm square' : 'Ø' + Number(dia).toFixed(2) + ' mm';
}

/* The short note under the dial-cut controls, shared with the tablet page. `casePart` is
 * optional: when it is passed, a size or shape that cannot sit in it is named. */
function dialCutNote(design, mv, opening, casePart) {
  var cut = dialCutFor(design, mv, opening);
  var open = Number(opening) > 0 ? Number(opening)
    : (casePart && Number(casePart.dialOpening) > 0 ? Number(casePart.dialOpening) : 0);
  var autoText = cut.autoShape === 'square'
    ? cut.autoDia.toFixed(2) + ' mm square'
    : 'Ø' + cut.autoDia.toFixed(2) + ' mm';
  if (cut.autoShape === 'square' && open > 0) autoText += ' from the ' + open.toFixed(2) + ' mm opening';
  else if (cut.autoShape !== 'square') autoText += ' from the ' + mv.name;
  var s = !cut.isCustom
    ? 'Automatic cut: ' + autoText + '.'
    : 'Custom cut: ' + dialCutSizeText(cut.shape, cut.dia) + ' — automatic is ' + autoText + '.';
  if (open > 0 && cut.dia > open + 0.3) {
    s += ' Larger than the ' + open.toFixed(2) + ' mm case opening — it will not fit.';
  }
  if (casePart && (casePart.shape === 'square') !== (cut.shape === 'square')) {
    s += casePart.shape === 'square'
      ? ' This case is square and takes a square dial.'
      : ' This case is round and takes a round dial.';
  }
  if (cut.isCustom) s += ' Feet stay at the movement positions — confirm they clear the case.';
  return s;
}

function dialFitNote(mv, design, opening) {
  var fit = DIAL_FIT[mv.family] || { dia: 28.5, hole: null };
  var cut = design ? dialCutFor(design, mv, opening) : null;
  var dia = cut ? cut.dia : fit.dia;
  var square = cut && cut.shape === 'square';
  return (square ? 'Dial ' + dia.toFixed(2) + ' mm square' : 'Dial Ø' + dia.toFixed(2) + ' mm') +
    (cut && cut.isCustom ? ' (custom cut)' : '') + ' · 0.40 mm thick · centre hole ' +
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
   * square cut; without a case opening the blank diameter is the best figure there is. A
   * custom diameter or shape overrides that automatic cut. */
  var cut = dialCutFor(d, mv, opening);
  var shape = cut.shape;
  var dia = cut.dia;
  var spec = 'One-off custom · ' + dialCutSizeText(shape, dia) +
    (cut.isCustom ? ' · custom cut' : '') + ' · ' + labelOf(DIAL_FINISHES, d.finish).toLowerCase() + ' · ' +
    labelOf(DIAL_INDICES, d.indices).toLowerCase();
  var hasTextLines = Array.isArray(d.textLines);
  var textLines = dialTextLines(d);
  var brandLine = '', subLine = '';
  textLines.forEach(function (line) {
    if (!line.text) return;
    if (line.pos === '12' && !brandLine) brandLine = line.text;
    if (line.pos === '6' && !subLine) subLine = line.text;
  });

  var out = {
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
    indexFinish: dialIndexFinish(d),
    artMetal: dialInkHex(d.artMetal),
    artFinish: dialArtFinish(d),
    ink: dialInkHex(d.ink),
    texture: d.finish,
    material: dialMaterialId(d),
    colourFinish: dialColourFinishId(d),
    indices: d.indices,
    lume: d.lume,
    track: d.track,
    trackInset: dialTrackInset(d),
    trackStyle: dialTrackStyle(d),
    trackTicks: dialTrackTicks(d),
    trackSize: dialTrackSizePct(d),
    visibleHours: dialHoursValue(d.visibleHours),
    skipTickHours: dialSkipTickHoursValue(d.skipTickHours),
    markerSize: dialMarkerSizePct(d),
    markerSpread: dialMarkerSpread(d),
    markerGroups: dialMarkerGroups(d),
    decorations: dialDecorations(d),
    indexHeight: dialIndexHeight(d),
    centreHole: dialHoleValue(d.centreHole),
    curvedText: d.curvedText === true,
    extraWindow: dialExtraWindow(d),
    sector: dialSector(d),
    sectorNumerals: dialSectorNumerals(d),
    printLayers: dialPrintLayers(d),
    elementMethods: dialElementMethods(d),
    brand: brandLine,
    sub: subLine,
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
    logo2: dialImageValid(d.logo2) ? {
      data: d.logo2.data,
      name: d.logo2.name || 'lower logo',
      w: d.logo2.w || 1,
      h: d.logo2.h || 1,
      size: Math.max(2, Math.min(Number(d.logo2.size) || 4, dia * 0.35))
    } : null,
    markerArt: dialMarkerArt(d) ? {
      data: d.markerArt.data,
      name: d.markerArt.name || 'marker art',
      w: d.markerArt.w || 1,
      h: d.markerArt.h || 1
    } : null,
    markerArtTurn: dialMarkerArtTurn(d),
    price: 0,
    quote: true,
    supplier: 'Custom maker',
    spec: spec
  };
  if (cut.isCustom) {
    out.cutCustom = true;
    out.customDia = cut.customDia;
    out.customShape = cut.customShape;
    out.autoDia = cut.autoDia;
    out.autoShape = cut.autoShape;
  }
  if (hasTextLines) out.textLines = textLines;
  out.indexHeight = dialHasAppliedMarkers(out) ? out.indexHeight : 0;
  return out;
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
  if (subdials === '369' || subdials === '3-6-9') return [90, 180, 270];
  if (subdials === '6912') return [0, 180, 270];
  if (subdials === '12-6') return [0, 180];
  if (subdials === '6') return [180];
  if (subdials === '3-9' || subdials === '39c') return [90, 270];
  if (subdials === '2-6-10') return [60, 180, 300];
  if (subdials === '6s10') return [0, 180, 270];
  if (subdials === '3') return [90];
  return [90, 270];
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
  '6912': { dist: 5.85, r: 2.55, note: 'drawing figure' },
  /* Seiko VH60–VH65: SII puts the small hands 6.90 mm from the centre. The 5.2 mm disc
   * is a drawing choice, like the 8.1 mm eye the chronographs draw at 4.06 mm. */
  '6': { dist: 6.90, r: 2.60, note: 'SII VH60 specification' },
  '12-6': { dist: 6.90, r: 2.60, note: 'SII VH61 specification' },
  '3-6-9': { dist: 6.90, r: 2.60, note: 'SII VH63 specification' },
  '3-9': { dist: 6.90, r: 2.60, note: 'SII VH64 specification' },
  '3': { dist: 6.90, r: 2.60, note: 'SII VH65 specification' },
  '2-6-10': { dist: 6.90, r: 2.60, note: 'SII VH68 specification' },
  /* Miyota 6S21 / 6S10 put their small hands at 3 and 9, or 12, 6 and 9. Both Miyota
   * dial drawings put every small-hand post 8.50 mm from the centre. */
  '39c': { dist: 8.50, r: 2.80, note: 'Miyota 6S21 dial drawing' },
  '6s10': { dist: 8.50, r: 2.80, note: 'Miyota 6S10 dial drawing' }
};

/* True when a register sits on that angle — 180 is 6 o'clock, where a date window would have
 * to be cut through the disc. */
function dialHasRegisterAt(subdials, deg) {
  return !!subdials && dialRegisterAngles(subdials).indexOf(deg) !== -1;
}

function dialRegisters(dl) {
  var fit = DIAL_REGISTERS[dl.subdials];
  var subR = dl && dl.subScale && Number(dl.subScale.r);
  var r = subR > 0 ? subR : (fit ? fit.r : 0);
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
  if (dl.namokiPandaKit) {
    regs = { r: 4.55, dist: 7.50, spots: [
      { deg: 90, x: 7.50, y: 0 }, { deg: 180, x: 0, y: 7.50 }, { deg: 270, x: -7.50, y: 0 }] };
  }
  if (dl.chrono7750Kit || dl.swiss7750Kit) {
    regs = { r: 4.45, dist: 8, spots: [
      { deg: 0, x: 0, y: -8 }, { deg: 270, x: -8, y: 0 }, { deg: 180, x: 0, y: 8 }] };
  }
  var rSub = regs.r;
  var dist = regs.dist;
  function at(deg) {
    var a = deg * Math.PI / 180;
    return { x: Math.sin(a) * dist, y: -Math.cos(a) * dist };
  }
  /* Bliger chrono sets colour their register hands by set: `subHandColor: 'chrono'` makes
   * every register hand the centre colour, `'base'` keeps the counters in the hand metal.
   * `subStyle: 'paddle'` draws the lollipop-frame sub-hands; `'pin'` draws a ring-and-needle. */
  function chronoInk() {
    return h.subHandColor === 'base' ? h.color : (h.chronoColor || '#c0392b');
  }
  function mainInk() {
    return h.subHandColor === 'chrono' ? (h.chronoColor || h.color) : h.color;
  }
  function needle(p, ang, color) {
    var L = rSub * 0.80;
    var g = '<g transform="translate(' + p.x + ',' + p.y + ') rotate(' + ang + ')">';
    if (h.subStyle === 'paddle') {
      var pg = h.subGeo || {};
      if (pg.bladeW !== undefined) {
        /* Photo paddle hand (Bliger VK63 silver lollipop set): a rounded cream-lumed capsule
         * blade on a short neck with an open ring hub; `subGeo` gives the tip distance (`len`),
         * blade width, blade base distance (`bladeTo`), hub and hole radii and the lume strip. */
        var pLen = Number(pg.len), pTo = Number(pg.bladeTo), pW = Number(pg.bladeW);
        var pNeckW = Number(pg.neckW || 0.28), pHub = Number(pg.hubR), pHole = Number(pg.holeR);
        g += '<rect x="' + (-pW / 2).toFixed(2) + '" y="' + (-pLen).toFixed(2) + '" width="' + pW.toFixed(2) +
          '" height="' + (pLen - pTo).toFixed(2) + '" rx="' + (pW * 0.45).toFixed(2) + '" fill="' + color +
          '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".1"/>';
        if (pg.lume && pg.lume.w !== undefined) {
          var plw = Number(pg.lume.w), plFrom = Number(pg.lume.from), plTo = Number(pg.lume.to);
          g += '<rect x="' + (-plw / 2).toFixed(2) + '" y="' + (-plTo).toFixed(2) + '" width="' + plw.toFixed(2) +
            '" height="' + (plTo - plFrom).toFixed(2) + '" rx="' + (plw * 0.45).toFixed(2) + '" fill="#e9e4d0" opacity=".95"/>';
        }
        g += '<rect x="' + (-pNeckW / 2).toFixed(2) + '" y="' + (-pTo).toFixed(2) + '" width="' + pNeckW.toFixed(2) +
          '" height="' + Math.max(0.1, pTo - pHub).toFixed(2) + '" fill="' + color +
          '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".08"/>' +
          '<circle r="' + ((pHub + pHole) / 2).toFixed(2) + '" fill="none" stroke="' + color +
          '" stroke-width="' + (pHub - pHole).toFixed(2) + '"/>' +
          '<circle r="' + pHole.toFixed(2) + '" fill="#3a2c14" opacity=".75"/>';
      } else {
      g += '<rect x="-0.30" y="' + (-L) + '" width="0.60" height="' + (L + 0.12) + '" rx="0.28" fill="' + color +
        '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".1"/>' +
        '<rect x="-0.14" y="' + (-L + 0.16) + '" width="0.28" height="' + Math.max(0.1, L * 0.55) + '" rx="0.12" fill="#e9e4d0" opacity=".92"/>' +
        '<circle cy="0.34" r="0.44" fill="' + color + '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".1"/>';
      }
    } else if (h.subStyle === 'pin') {
      g += '<circle cy="0.32" r="0.34" fill="none" stroke="' + color + '" stroke-width="0.2"/>' +
        '<line x1="0" y1="0.12" x2="0" y2="' + (-L) + '" stroke="' + color + '" stroke-width="0.28" stroke-linecap="round"/>';
    } else if (h.subStyle === 'baton') {
      /* Small flat tapered needle with a round hub and short flat tail, as on the VK gold baton set.
       * A `subGeo` entry sets photo measurements: blade length, half widths, a beak tip with no
       * taper, a hub and hole radius, and a tail length of 0 for a hub with no tail (white VK63 set). */
      var sg = h.subGeo || {};
      var Lb = sg.len !== undefined ? Number(sg.len) : rSub * 0.96;
      var sbBase = sg.base !== undefined ? Number(sg.base) : 0.22;
      var sbTip = sg.tip !== undefined ? Number(sg.tip) : 0.11;
      var sbBeak = sg.beak !== undefined ? Number(sg.beak) : 0;
      var sbHub = sg.hubR !== undefined ? Number(sg.hubR) : 0.58;
      var sbHole = sg.holeR !== undefined ? Number(sg.holeR) : 0.22;
      var sbTail = sg.tail !== undefined ? Number(sg.tail) : 0.55;
      var sbHubW = sg.hubW !== undefined ? Number(sg.hubW) : null;
      var sbTailW = sg.tailW !== undefined ? Number(sg.tailW) : 0.32;
      /* A `hubW` blade starts narrow at the hub edge (`hubAt`) and widens to `base` near
       * the tip, like a leaf paddle (h_7750_gilt). */
      var sbPts = sbHubW !== null
        ? [[0, -Lb], [sbBase, -Lb + sbBeak], [sbHubW, -(sg.hubAt !== undefined ? Number(sg.hubAt) : sbHub)],
          [sbHubW, 0], [-sbHubW, 0], [-sbHubW, -(sg.hubAt !== undefined ? Number(sg.hubAt) : sbHub)],
          [-sbBase, -Lb + sbBeak]]
        : (sbBeak > 0
          ? [[0, -Lb], [sbBase, -Lb + sbBeak], [sbBase, 0], [-sbBase, 0], [-sbBase, -Lb + sbBeak]]
          : [[-sbTip, -Lb], [sbTip, -Lb], [sbBase, 0], [-sbBase, 0]]);
      g += '<polygon points="' + sbPts
        .map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ') +
        '" fill="' + color + '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".06" stroke-linejoin="round"/>';
      if (sbTail > 0) {
        g += '<rect x="' + (-sbTailW / 2).toFixed(2) + '" y="0" width="' + sbTailW.toFixed(2) + '" height="' + sbTail.toFixed(2) +
          '" rx="0.08" fill="' + color + '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".06"/>';
      }
      g += '<circle cy="0" r="' + sbHub.toFixed(2) + '" fill="' + color + '" stroke="#1b2229" stroke-opacity=".45" stroke-width=".08"/>' +
        '<circle cy="0" r="' + sbHole.toFixed(2) + '" fill="#3a2c14" opacity=".75"/>';
    } else {
      g += '<line x1="0" y1="0.6" x2="0" y2="' + (-(rSub * 0.78)) + '" stroke="' + color +
        '" stroke-width="0.24" stroke-linecap="round"/>';
    }
    return g + '</g>';
  }
  var s = '';
  var secs = (time.s || 0) * 6;

  if (dl.subdials === '369') {
    s += needle(at(180), secs, mainInk());                                  // small seconds at 6
    s += needle(at(270), 0, chronoInk());                                   // 60-min counter at 9
    s += needle(at(90), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 3
  } else if (dl.subdials === '39vk') {
    s += needle(at(270), 0, chronoInk());                                   // 60-min counter at 9
    s += needle(at(90), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 3
  } else if (dl.subdials === '6912') {
    s += needle(at(0), 0, chronoInk());                                     // 30-min counter at 12
    s += needle(at(270), secs, mainInk());                                  // small seconds at 9
    s += needle(at(180), ((time.h % 12) + time.m / 60) * 30, mainInk());    // 12-hour register at 6
  } else if (dl.subdials === '6') {
    s += needle(at(180), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 6
  } else if (dl.subdials === '12-6') {
    s += needle(at(0), (10 / 31) * 360, mainInk());                         // date at 12 (sample day 10)
    s += needle(at(180), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 6
  } else if (dl.subdials === '3-6-9') {
    s += needle(at(90), (10 / 31) * 360, mainInk());                        // date at 3 (sample day 10)
    s += needle(at(180), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 6
    s += needle(at(270), (3 / 7) * 360, mainInk());                         // day at 9 (sample Wed)
  } else if (dl.subdials === '3-9') {
    s += needle(at(90), (10 / 31) * 360, mainInk());                        // date at 3
    s += needle(at(270), (3 / 7) * 360, mainInk());                         // day at 9
  } else if (dl.subdials === '3') {
    s += needle(at(90), (10 / 31) * 360, mainInk());                        // date at 3
  } else if (dl.subdials === '2-6-10') {
    s += needle(at(60), (10 / 31) * 360, mainInk());                        // date at 2 (sample day 10)
    s += needle(at(180), (((time.h + gmt) % 24) + time.m / 60) * 15, mainInk()); // 24 h at 6
    s += needle(at(300), (3 / 7) * 360, mainInk());                         // day at 10 (sample Wed)
  } else if (dl.subdials === '39c') {
    s += needle(at(90), secs, mainInk());                                   // small seconds at 3
    s += needle(at(270), 0, chronoInk());                                   // 60-min counter at 9
  } else if (dl.subdials === '6s10') {
    s += needle(at(0), 0, chronoInk());                                     // 1/20-second counter at 12 (at rest)
    s += needle(at(180), secs, mainInk());                                  // small seconds at 6
    s += needle(at(270), 0, chronoInk());                                   // 60-min counter at 9 (at rest)
  } else {
    s += needle(at(270), secs, mainInk());                                  // small seconds at 9
    s += needle(at(90), 0, chronoInk());                                    // 30-min counter at 3
  }
  return s;
}

function dialSubdialsSvg(dl) {
  if (!dl || !dl.subdials) return '';
  if (dl.namokiPandaKit) return '';
  if (dl.chrono7750Kit || dl.swiss7750Kit) return '';
  if (dl.subScale) return dialBlgSubdialsSvg(dl);
  var regs = dialRegisters(dl);
  var rSub = regs.r;
  var spots = regs.spots;
  /* The registers are cut and finished apart from the field, so they may carry a colour of
   * their own — that is how a panda or two-tone chrono reads. Unset follows the field. */
  var discFill = dl.subColor || dialShade(dl.color, -0.07);
  var ink = dialPrintInk(dl);
  var tickInk = ink;
  if (dl.subColor) {
    var subC = dialContrast(ink, discFill);
    if (subC === null || subC < DIAL_INK_CONTRAST) {
      var subLum = dialLuminance(discFill);
      tickInk = subLum !== null && subLum > 0.45 ? DIAL_INK_ON_LIGHT : DIAL_INK_ON_DARK;
    }
  }
  var s = '';
  spots.forEach(function (spot) {
    var cx = spot.x, cy = spot.y;
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rSub + '" fill="' + discFill +
      '" stroke="' + tickInk + '" stroke-opacity=".38" stroke-width="0.16"/>';
    for (var i = 0; i < 12; i++) {
      var long = i % 3 === 0;
      s += '<line x1="' + cx + '" y1="' + (cy - rSub + 0.22) + '" x2="' + cx + '" y2="' +
        (cy - rSub + (long ? 1.0 : 0.6)) + '" transform="rotate(' + (i * 30) + ' ' + cx + ' ' + cy +
        ')" stroke="' + tickInk + '" stroke-opacity="' + (long ? '.7' : '.4') + '" stroke-width="' +
        (long ? '.13' : '.08') + '"/>';
    }
    s += '<circle cx="' + cx + '" cy="' + cy + '" r=".22" fill="' + tickInk + '" fill-opacity=".55"/>';
  });
  return s;
}

function dialExtraWindowSvg(dl, rr) {
  var id = dialExtraWindow(dl);
  if (id === 'none') return '';
  var cy = rr * 0.46;
  var top = cy - 1.6;
  function windowRect(fill) {
    return '<rect x="-3.1" y="' + top.toFixed(2) + '" width="6.2" height="3.2" rx="0.45" fill="' +
      fill + '" stroke="#000" stroke-opacity=".45" stroke-width="0.16"/>';
  }
  var s = '<g data-extra-window="' + id + '">';
  if (id === 'moonphase') {
    s += windowRect('#16233d');
    s += '<circle cx="0" cy="' + cy.toFixed(2) + '" r="1.12" fill="#e9e4d2"/>';
    s += '<circle cx="0.46" cy="' + (cy - 0.32).toFixed(2) + '" r="1.02" fill="#16233d"/>';
    s += '<circle cx="-2.1" cy="' + (cy - 0.65).toFixed(2) + '" r=".16" fill="#d8d2b8"/>';
    s += '<circle cx="2.15" cy="' + (cy + 0.45).toFixed(2) + '" r=".14" fill="#d8d2b8"/>';
    s += '<circle cx="1.7" cy="' + (cy - 0.8).toFixed(2) + '" r=".12" fill="#d8d2b8"/>';
  } else if (id === 'power') {
    s += windowRect('#f1efe8');
    s += '<path d="M -1.9 ' + (cy + 0.75).toFixed(2) + ' A 2.0 2.0 0 0 1 1.9 ' + (cy + 0.75).toFixed(2) + '" fill="none" stroke="#2b3036" stroke-width=".16"/>';
    s += '<line x1="0" y1="' + (cy + 0.75).toFixed(2) + '" x2="0.8" y2="' + (cy - 0.85).toFixed(2) + '" stroke="#b03a2e" stroke-width=".16" stroke-linecap="round"/>';
    s += '<circle cx="0" cy="' + (cy + 0.75).toFixed(2) + '" r=".24" fill="#2b3036"/>';
  } else {
    s += windowRect('#1c2a44');
    s += '<circle cx="-1.65" cy="' + cy.toFixed(2) + '" r=".72" fill="#e8c25a"/>';
    s += '<circle cx="1.45" cy="' + (cy - 0.15).toFixed(2) + '" r=".68" fill="#e7e3d4"/>';
    s += '<circle cx="1.68" cy="' + (cy - 0.32).toFixed(2) + '" r=".58" fill="#1c2a44"/>';
    s += '<line x1="0" y1="' + (cy - 1.1).toFixed(2) + '" x2="0" y2="' + (cy + 1.1).toFixed(2) + '" stroke="#8ea0b8" stroke-opacity=".5" stroke-width=".1"/>';
  }
  s += '<rect x="-3.1" y="' + (cy - 1.9).toFixed(2) + '" width="6.2" height=".45" fill="#000" opacity=".22"/>';
  s += '</g>';
  return s;
}

/* Some catalogue dials carry their own date-window geometry because the supplier photo
 * shows a size or position that differs from the standard cut. `dateWindow` holds the
 * aperture width and height in mm, the frame thickness `fw`, the frame and fill colours,
 * and `r` — how far the window centre sits from the dial centre as a fraction of the dial
 * radius. It applies only to dials with dateLook 'open' and a date3 or date6 cut, and
 * draws the bare open aperture the Bliger photos show, with no date numeral. */
function dialDateWindow(dl, rr) {
  var dw = dl && dl.dateWindow;
  if (!dw || !dl || dl.dateLook !== 'open' || (dl.date !== 'date3' && dl.date !== 'date6' && dl.date !== 'daydate3')) return null;
  var r = Number(dw.r), w = Number(dw.w), h = Number(dw.h);
  if (!isFinite(r) || !isFinite(w) || !isFinite(h) || r <= 0 || r >= 0.98 || w <= 0 || h <= 0) return null;
  var fw = dw.fw == null ? 0 : Math.max(0, Number(dw.fw) || 0);
  return {
    cx: dl.date === 'date6' ? 0 : rr * r,
    cy: dl.date === 'date6' ? rr * r : 0,
    w: w, h: h, fw: fw,
    frame: dialInkHex(dw.frame) || '#3a3e42',
    fill: dialInkHex(dw.fill) || '#8f9396'
  };
}

/* An open date aperture with its frame, as the bare Bliger dial photos show: no date-wheel
 * numeral. Used by date3 and date6 dials that name a dateWindow. */
function dialDateWindowSvg(dl, dw) {
  var fw = dw.fw;
  var rx = Math.min(0.35, Math.min(dw.w, dw.h) * 0.18);
  var x = dw.cx - dw.w / 2, y = dw.cy - dw.h / 2;
  var s = '<g data-date="' + (dl.date === 'date6' ? '6' : '3') + '" data-date-look="open">';
  if (fw > 0) {
    s += '<rect data-blg-date="frame" x="' + (x - fw).toFixed(2) + '" y="' + (y - fw).toFixed(2) +
      '" width="' + (dw.w + 2 * fw).toFixed(2) + '" height="' + (dw.h + 2 * fw).toFixed(2) +
      '" rx="' + (rx + fw * 0.5).toFixed(2) + '" fill="' + dw.frame + '"/>';
  }
  s += '<rect data-blg-date="aperture" x="' + x.toFixed(2) + '" y="' + y.toFixed(2) +
    '" width="' + dw.w.toFixed(2) + '" height="' + dw.h.toFixed(2) +
    '" rx="' + rx.toFixed(2) + '" fill="' + dw.fill + '" stroke="#0c0e10" stroke-opacity=".45" stroke-width="0.14"/>';
  var inset = Math.min(0.18, dw.w * 0.08, dw.h * 0.08);
  s += '<rect x="' + (x + inset).toFixed(2) + '" y="' + (y + inset).toFixed(2) +
    '" width="' + (dw.w - 2 * inset).toFixed(2) + '" height="' + (dw.h - 2 * inset).toFixed(2) +
    '" rx="' + Math.max(0.05, rx - 0.1).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="0.1"/>';
  s += '</g>';
  return s;
}

function dialDateSvg(dl, rr) {
  if (dl && dl.namokiPandaKit) return dialPandaNamokiDateSvg(dl, rr);
  if (dl && (dl.chrono7750Kit || dl.swiss7750Kit || dl.whiteMatKit || dl.weezRadialKit || dl.voyagerKit)) return '';
  var s = '';
  var dw = dialDateWindow(dl, rr);
  if (dw) return dialDateWindowSvg(dl, dw);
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
    /* The VK63 date seat is at 4:30: the 3.3 x 2.1 mm window sits 0.73 of the radius
     * out and turns 45 degrees so its long side follows the 4:30 radial line. Bliger
     * dials are photographed as a bare dial with an open grey aperture, so dateLook
     * 'open' draws that aperture with no date-wheel numeral. */
    var d4 = dl.date430 && typeof dl.date430 === 'object' ? dl.date430 : null;
    var d4r = d4 && isFinite(Number(d4.r)) && Number(d4.r) > 0 ? Number(d4.r) : 0.515;
    var wx = rr * d4r, wy = rr * d4r;
    var dateOpen = dl.dateLook === 'open';
    s += '<g data-date="430" data-date-look="' + (dateOpen ? 'open' : 'disc') +
      '" transform="rotate(45 ' + wx.toFixed(2) + ' ' + wy.toFixed(2) + ')">';
    if (dateOpen) {
      var d4w = d4 && isFinite(Number(d4.w)) && Number(d4.w) > 0 ? Number(d4.w) : 3.3;
      var d4h = d4 && isFinite(Number(d4.h)) && Number(d4.h) > 0 ? Number(d4.h) : 2.1;
      var d4fw = d4 && isFinite(Number(d4.fw)) && Number(d4.fw) > 0 ? Number(d4.fw) : 0;
      var d4fill = d4 && dialInkHex(d4.fill) || '#6b6f72';
      var d4frame = d4 && dialInkHex(d4.frame) || '#d9dddf';
      if (d4fw > 0) {
        s += '<rect x="' + (wx - d4w / 2 - d4fw).toFixed(2) + '" y="' + (wy - d4h / 2 - d4fw).toFixed(2) +
          '" width="' + (d4w + 2 * d4fw).toFixed(2) + '" height="' + (d4h + 2 * d4fw).toFixed(2) +
          '" rx="0.2" fill="' + d4frame + '" stroke="#111517" stroke-opacity=".8" stroke-width=".12"/>';
      }
      s += '<rect data-blg-date="aperture" x="' + (wx - d4w / 2).toFixed(2) + '" y="' + (wy - d4h / 2).toFixed(2) +
        '" width="' + d4w.toFixed(2) + '" height="' + d4h.toFixed(2) + '" rx="0.14" fill="' + d4fill +
        '" stroke="#0c0e10" stroke-opacity=".75" stroke-width=".18"/>';
      s += '<rect x="' + (wx - d4w / 2 + 0.16).toFixed(2) + '" y="' + (wy - d4h / 2 + 0.16).toFixed(2) +
        '" width="' + (d4w - 0.32).toFixed(2) + '" height="' + (d4h - 0.32).toFixed(2) +
        '" rx="0.08" fill="none" stroke="#cfd5d6" stroke-opacity=".32" stroke-width=".12"/>';
    } else {
      s += '<rect x="' + (wx - 1.65).toFixed(2) + '" y="' + (wy - 1.05).toFixed(2) +
        '" width="3.3" height="2.1" rx="0.25" fill="#f1efe8" stroke="#000" stroke-opacity=".4" stroke-width="0.16"/>';
      s += '<text x="' + wx.toFixed(2) + '" y="' + (wy + 0.42).toFixed(2) +
        '" text-anchor="middle" font-size="1.7" font-family="ui-sans-serif,system-ui" fill="#22262b">5</text>';
    }
    s += '</g>';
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
    slots: dialMarkerSlots(dl.layout || 'full', numerals),
    hours: dialVisibleHours(dl)
  };
}

/* With numerals at every position, the plain-position batons stay on the outer ring and the
 * numerals sit just inside them. Other layouts keep batons only between the numerals. */
/* True when the design draws at least one hour numeral. A number layout of None, or numerals
 * of None, leaves no numeral slot, so the number size has nothing to print. */
function dialHasNumerals(dl) {
  var st = dialMarkerStyle(dl);
  return st.slots.some(function (k, i) {
    return st.hours[i] && (k === 'arabic' || k === 'roman');
  });
}

function dialBaseKeptUnderNumerals(dl, st) {
  if ((dl.layout || 'full') !== 'full') return false;
  return st.base === 'applied' || st.base === 'printed' || st.base === 'baton';
}

function dialIndexKeepsBase(dl, st, i) {
  var slot = st && st.slots && st.slots[i];
  return (slot === 'arabic' || slot === 'roman') && dialBaseKeptUnderNumerals(dl, st);
}

/* The layout in words, for the maker's spec and the build sheet. Where a register covers a
 * position, the label says the marker is left off so the artwork and the spec agree. */
function dialMarkersLabel(dl) {
  var st = dialMarkerStyle(dl);
  var layout = dl.layout || 'full';
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var baseName = dialMarkerArt(dl) ? 'custom marker artwork'
    : st.base === 'dots' ? 'printed dots'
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
  for (var i = 0; i < 12; i++) if (hidden[i]) covered.push(dialHourLabel(i));
  if (covered.length) {
    var list = covered.length === 1 ? covered[0]
      : covered.length === 2 ? covered[0] + ' and ' + covered[1]
        : covered.slice(0, -1).join(', ') + ' and ' + covered[covered.length - 1];
    label += ' · left off where the registers cover ' + list;
  }
  var hasMarks = (st.base && st.base !== 'none') ||
    st.slots.some(function (k) { return k && k !== 'none'; });
  var vis = dialVisibleHours(dl);
  var offHours = [], onHours = [];
  for (var h = 0; h < 12; h++) (vis[h] ? onHours : offHours).push(h);
  if (hasMarks && offHours.length) {
    if (!onHours.length) label += ' · no hour markers';
    else if (offHours.length <= 6) label += ' · no marker at ' + dialHoursText(offHours);
    else label += ' · marks only at ' + dialHoursText(onHours);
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

/* Printed numeral artwork. Catalogue dials come with their numerals already printed, and a
 * square Roman dial uses artwork traced from the reference square Roman dial photo, so both
 * are drawn as outline paths in the artwork instead of as a font text element placed over
 * it. Other custom dials keep their chosen font as live text. The square Roman hours are
 * whole numeral outlines in a dial-centred frame (dial half-width = 500 units, y down), so
 * they keep the photo's own shapes, spacing and placement with no stretch or skew transform.
 * The layout is scaled to 90% about the dial centre so it sits inside the rounded square and
 * clear of the rim minute track. The photo matches the 120% number size (`refScale`); the
 * slider scales each numeral around its own box centre, so its photo placement stays put.
 * Glyph outlines: Roman from PT Serif (SIL Open Font License 1.1), Arabic digits from Roboto
 * (Apache License 2.0). Other coordinates are 1000 units per em, y down, baseline 0. */
var DIAL_SQUARE_ROMAN_SCALE = 0.9;
var DIAL_BAKED_ART = {
  romanSquare: { refScale: 1.2, hours: {
      'XII': { box: [-102, -481, 89, -358],
        d: 'M-99 -359C-100 -360 -99 -363 -97 -364C-95 -365 -92 -367 -92 -368C-92 -369 -86 -377 -85 -377C-85 -377 -84 -377 -84 -378C-84 -379 -83 -381 -80 -384C-80 -384 -79 -386 -79 -387C-78 -388 -77 -390 -76 -391C-75 -392 -74 -393 -74 -394C-73 -395 -72 -397 -71 -398C-70 -399 -69 -400 -69 -401C-69 -401 -64 -408 -63 -409C-62 -410 -62 -410 -62 -410C-63 -411 -63 -411 -63 -412C-63 -414 -64 -418 -65 -418C-65 -418 -66 -418 -66 -419C-66 -420 -72 -433 -73 -434C-73 -434 -74 -435 -74 -435C-74 -436 -82 -453 -83 -454C-83 -454 -84 -455 -84 -456C-84 -457 -85 -458 -85 -459C-86 -459 -86 -460 -87 -461C-87 -462 -87 -463 -88 -464C-88 -464 -89 -465 -89 -466C-89 -467 -90 -468 -90 -469C-91 -469 -91 -470 -92 -471C-92 -473 -92 -473 -96 -474C-98 -474 -99 -475 -99 -475C-99 -475 -100 -476 -101 -476C-102 -476 -102 -479 -100 -479C-100 -479 -90 -479 -78 -479C-57 -479 -56 -479 -57 -477C-57 -476 -61 -473 -62 -473C-63 -473 -63 -473 -63 -471C-63 -470 -63 -469 -63 -469C-62 -469 -62 -469 -62 -468C-61 -466 -53 -450 -52 -449C-52 -448 -51 -447 -51 -446C-50 -445 -50 -444 -47 -441C-46 -440 -45 -439 -44 -439C-42 -439 -37 -444 -36 -447C-36 -448 -35 -450 -34 -451C-33 -452 -32 -453 -32 -453C-32 -454 -29 -458 -26 -461C-25 -462 -24 -463 -24 -463C-24 -464 -20 -469 -20 -469C-20 -469 -19 -471 -19 -472C-19 -475 -20 -476 -21 -476C-22 -476 -22 -477 -22 -478C-22 -479 -21 -479 -15 -479C-12 -479 -9 -480 -9 -480C-9 -480 -9 -481 -8 -481C-6 -481 -6 -480 -6 -480C-6 -480 1 -479 14 -479C26 -479 33 -480 33 -480C33 -481 38 -481 39 -480C40 -479 40 -479 41 -480C42 -481 84 -481 84 -480C84 -480 85 -479 86 -479C88 -478 86 -477 82 -476C78 -475 78 -474 79 -451C79 -440 79 -418 79 -401C79 -382 80 -372 80 -372C80 -372 81 -371 81 -370C81 -368 83 -366 85 -366C86 -366 87 -365 87 -365C87 -365 87 -364 88 -364C89 -364 89 -363 89 -362L89 -361L74 -361C65 -361 60 -360 59 -360C59 -359 49 -359 27 -359C10 -359 -13 -359 -23 -359C-34 -359 -43 -359 -43 -359C-45 -360 -45 -363 -42 -365C-39 -367 -38 -370 -41 -371C-41 -372 -42 -373 -42 -374C-42 -375 -42 -376 -43 -376C-44 -377 -44 -378 -44 -378C-44 -379 -45 -381 -46 -381C-46 -382 -47 -383 -47 -384C-47 -385 -47 -386 -48 -386C-48 -387 -49 -388 -49 -389C-49 -389 -50 -391 -51 -391C-51 -392 -52 -393 -52 -394C-52 -395 -57 -401 -59 -401C-62 -401 -63 -400 -64 -398C-65 -397 -66 -394 -68 -393C-69 -391 -71 -390 -71 -389C-71 -389 -72 -386 -75 -384C-75 -383 -76 -382 -76 -382C-76 -381 -81 -374 -83 -372C-86 -370 -87 -365 -84 -364C-83 -362 -83 -361 -84 -360C-85 -359 -97 -358 -99 -359ZM7 -366L8 -368L8 -414C8 -441 8 -460 7 -461C7 -461 7 -463 7 -465C7 -470 6 -472 4 -474C2 -476 -3 -476 -7 -474C-11 -473 -18 -465 -18 -464C-18 -463 -19 -462 -21 -460C-22 -459 -23 -457 -23 -456C-24 -455 -25 -454 -26 -452C-27 -451 -28 -450 -28 -449C-28 -448 -32 -443 -32 -443C-33 -443 -33 -442 -33 -441C-34 -440 -35 -439 -36 -437C-37 -436 -38 -434 -39 -433C-39 -432 -40 -431 -40 -430C-41 -430 -41 -430 -40 -430C-40 -429 -39 -428 -39 -427C-39 -425 -38 -423 -37 -421C-37 -420 -36 -418 -36 -417C-36 -416 -35 -414 -34 -413C-33 -413 -32 -410 -31 -408C-31 -406 -30 -404 -29 -403C-28 -402 -27 -400 -26 -399C-26 -398 -25 -397 -25 -397C-25 -397 -24 -396 -24 -395C-23 -393 -23 -392 -22 -391C-22 -391 -21 -390 -21 -389C-21 -388 -20 -387 -19 -386C-19 -385 -18 -384 -18 -383C-18 -383 -18 -382 -17 -381C-17 -381 -16 -380 -16 -379C-16 -378 -15 -377 -14 -376C-14 -376 -13 -374 -13 -374C-13 -373 -13 -372 -12 -371C-11 -371 -11 -369 -11 -369C-11 -366 -6 -365 0 -364C5 -364 5 -364 7 -366ZM43 -365C43 -365 45 -366 47 -366C53 -366 56 -367 56 -369C56 -370 55 -371 55 -371C54 -371 53 -407 53 -447L53 -472L52 -474C50 -476 50 -476 44 -476C37 -476 37 -476 34 -473C33 -472 33 -471 33 -465C34 -462 34 -439 34 -415C34 -391 35 -372 35 -372C35 -372 36 -371 36 -370C36 -368 37 -366 38 -366C39 -366 39 -365 39 -365C39 -365 40 -364 41 -364C42 -364 43 -365 43 -365Z' },
      'I': { box: [178, -483, 294, -361],
        d: 'M182 -361C179 -362 178 -362 178 -363C178 -365 179 -366 184 -367C187 -367 188 -367 190 -370C192 -371 193 -373 193 -373C193 -374 197 -379 198 -379C198 -379 198 -380 198 -381C198 -381 199 -382 199 -383C200 -384 201 -387 203 -390C204 -392 206 -395 207 -396C207 -397 208 -398 208 -399C208 -399 209 -401 209 -401C210 -402 211 -403 212 -405C212 -406 213 -408 214 -409C215 -409 216 -411 216 -412C216 -412 216 -413 217 -414C217 -414 218 -415 218 -416C219 -417 219 -418 220 -419C220 -419 221 -420 221 -421C221 -422 222 -424 223 -425C225 -427 226 -428 226 -429C226 -429 226 -431 227 -431C227 -432 228 -433 228 -434C229 -435 229 -436 230 -436C230 -437 231 -438 231 -439C231 -440 232 -441 232 -441C232 -442 233 -443 234 -445C235 -446 236 -448 237 -449C237 -449 238 -451 238 -451C238 -452 239 -453 239 -453C240 -454 241 -456 242 -458C244 -460 245 -462 245 -462C245 -462 246 -463 246 -463C246 -464 246 -466 247 -466C248 -467 248 -468 248 -468C248 -469 252 -474 253 -475C255 -475 250 -478 247 -478C243 -478 242 -480 244 -481C244 -482 253 -482 263 -482C274 -482 281 -482 281 -482C281 -483 282 -483 285 -483C287 -483 289 -483 289 -483C289 -482 290 -482 292 -482C294 -482 294 -481 294 -480C294 -478 294 -478 290 -478C285 -478 285 -478 282 -475C281 -474 279 -472 279 -471C279 -471 279 -469 278 -469C278 -468 277 -467 277 -466C276 -465 276 -464 275 -464C275 -463 274 -462 273 -460C273 -459 272 -457 271 -457C270 -456 269 -455 269 -454C269 -454 269 -453 268 -452C268 -451 266 -448 265 -445C263 -442 261 -439 261 -439C260 -438 259 -437 259 -437C259 -436 259 -435 258 -434C258 -433 257 -432 256 -431C256 -430 255 -428 254 -427C253 -426 252 -424 252 -424C252 -422 250 -418 249 -417C248 -416 247 -414 247 -414C246 -413 246 -412 245 -411C245 -411 244 -410 244 -409C244 -409 244 -408 243 -407C243 -406 241 -403 239 -400C238 -397 236 -394 236 -394C235 -393 234 -392 234 -391C234 -390 233 -388 232 -387C230 -386 229 -384 229 -384C229 -383 229 -382 228 -381C228 -381 227 -379 227 -379C226 -378 226 -377 225 -376C225 -376 224 -374 224 -373C223 -372 223 -371 222 -370C222 -370 222 -370 223 -369C224 -367 225 -367 228 -367C231 -367 232 -366 232 -365C232 -364 231 -363 228 -363C226 -363 225 -363 224 -362C224 -362 216 -362 206 -362C196 -361 188 -361 187 -361C186 -361 183 -361 182 -361Z' },
      'II': { box: [359, -327, 481, -166],
        d: 'M361 -167C361 -168 361 -178 361 -191C361 -206 360 -213 360 -213C360 -213 359 -221 359 -236L359 -259L361 -259C363 -259 363 -259 364 -257C364 -256 365 -254 365 -254C365 -254 371 -257 372 -258C372 -259 373 -259 374 -259C375 -259 376 -260 376 -260C376 -261 379 -263 382 -264C385 -266 388 -268 389 -268C389 -268 390 -269 391 -269C392 -269 393 -270 394 -271C394 -271 395 -272 396 -272C397 -272 398 -273 400 -274C401 -275 403 -276 404 -277C405 -277 406 -278 406 -278C407 -279 408 -279 409 -279C410 -279 411 -280 411 -280C411 -281 416 -284 417 -284C417 -284 418 -285 419 -286C419 -286 420 -287 421 -287C422 -287 423 -287 424 -288C424 -289 426 -290 428 -291C430 -292 431 -293 432 -293C432 -294 433 -294 434 -294C434 -294 436 -295 436 -296C437 -297 439 -298 440 -298C442 -299 444 -300 444 -301C445 -301 446 -302 447 -302C447 -302 448 -302 449 -303C449 -304 451 -304 451 -304C452 -304 453 -305 454 -305C454 -306 456 -307 457 -308C459 -309 461 -310 461 -310C462 -311 463 -311 464 -312C465 -312 466 -312 466 -312C466 -313 472 -317 472 -317C473 -317 475 -322 476 -324C476 -326 476 -327 477 -327C479 -327 479 -324 479 -292C479 -279 480 -270 480 -269C481 -269 481 -263 480 -263C479 -263 479 -262 480 -262C481 -262 481 -258 481 -247L481 -233L479 -233C477 -233 477 -233 477 -235C476 -239 473 -240 469 -237C467 -236 466 -236 466 -236C465 -236 464 -235 463 -234C462 -233 460 -232 459 -231C458 -231 457 -230 456 -230C456 -229 455 -229 454 -228C453 -228 452 -228 452 -227C452 -227 450 -226 448 -225C446 -224 444 -222 443 -222C442 -221 441 -221 441 -221C440 -221 439 -220 439 -219C438 -219 437 -218 436 -218C435 -218 434 -218 434 -218C434 -217 429 -213 428 -213C428 -213 427 -213 426 -212C426 -212 425 -211 424 -211C423 -211 422 -210 422 -210C422 -209 417 -206 416 -206C415 -206 414 -205 414 -205C413 -204 412 -204 411 -203C410 -203 409 -203 409 -202C408 -202 407 -201 407 -201C406 -201 404 -200 403 -198C401 -197 400 -196 399 -196C398 -196 397 -195 397 -195C396 -194 393 -192 390 -191C387 -189 385 -188 383 -187C382 -186 381 -186 381 -186C380 -186 379 -185 378 -184C377 -183 375 -182 374 -181C373 -181 372 -180 371 -180C371 -179 370 -179 369 -178C367 -178 367 -178 367 -176C366 -175 366 -174 365 -173C365 -173 364 -171 364 -169C364 -166 364 -166 363 -166C362 -166 361 -166 361 -167ZM375 -209C376 -210 378 -211 378 -212C379 -212 381 -213 382 -213C382 -214 385 -216 388 -217C391 -219 393 -220 394 -221C394 -221 396 -222 396 -222C397 -222 398 -222 399 -223C399 -224 401 -225 402 -226C404 -226 406 -228 406 -228C407 -228 408 -229 409 -229C409 -229 411 -230 412 -231C412 -232 414 -233 415 -233C417 -234 418 -235 419 -235C419 -236 420 -236 421 -237C422 -237 423 -237 423 -237C424 -238 429 -242 432 -243C434 -244 436 -245 436 -245C437 -246 438 -246 438 -247C439 -247 441 -248 442 -249C443 -250 445 -251 446 -251C447 -252 448 -252 449 -253C449 -253 450 -254 451 -254C452 -254 453 -255 454 -256C454 -256 456 -257 457 -257C457 -257 458 -257 458 -257C458 -258 463 -262 464 -262C465 -262 466 -262 466 -263C467 -264 468 -264 469 -264C469 -264 471 -266 473 -267L476 -270L476 -279C476 -289 476 -289 472 -288C470 -288 465 -285 464 -284C463 -284 462 -283 461 -283C461 -283 459 -283 459 -282C458 -281 457 -280 455 -279C453 -278 452 -277 451 -277C450 -276 449 -276 448 -276C448 -276 447 -275 446 -274C446 -274 444 -273 443 -272C441 -271 439 -270 438 -269C437 -269 436 -268 436 -268C435 -268 434 -267 434 -267C433 -266 430 -264 427 -263C424 -261 422 -260 422 -260C421 -259 416 -256 412 -254C411 -253 409 -252 408 -252C407 -251 406 -251 406 -251C405 -251 404 -250 404 -249C403 -248 401 -247 400 -247C398 -246 397 -245 396 -244C395 -244 394 -243 394 -243C393 -243 392 -243 391 -242C391 -241 389 -241 389 -241C388 -241 387 -240 386 -239C385 -238 383 -237 382 -237C381 -236 380 -235 379 -235C379 -234 376 -233 376 -233C375 -233 374 -232 373 -231C372 -230 370 -229 369 -228C368 -228 366 -227 366 -226C364 -225 364 -225 364 -216C364 -206 364 -206 369 -207C372 -207 373 -207 375 -209Z' },
      'III': { box: [363, -70, 489, 65],
        d: 'M366 64C366 64 366 51 366 37C366 20 365 9 365 9C365 9 364 1 364 -9C364 -19 364 -35 363 -46C363 -68 363 -70 365 -69C366 -69 367 -69 367 -67C367 -66 367 -65 367 -64C368 -64 368 -64 368 -63C369 -62 370 -61 372 -61C373 -61 374 -60 374 -60C374 -60 376 -59 378 -59C379 -59 381 -60 381 -60C381 -60 394 -61 410 -61C426 -61 448 -61 459 -62L478 -62L480 -64C481 -65 481 -67 481 -68C481 -69 482 -69 482 -69C483 -69 484 -69 484 -69C484 -68 484 -68 485 -67C486 -66 487 -41 487 -8C487 6 487 16 487 16C488 16 489 63 488 64C488 64 487 64 486 64C484 64 484 64 483 57C483 55 483 54 482 54C481 54 456 54 427 54L374 55L373 56C372 57 371 58 371 59C371 60 371 61 370 62C369 63 369 64 369 64C369 64 367 65 366 64ZM451 30C451 30 457 29 465 29C484 29 483 29 483 19C483 12 483 12 481 10C479 8 485 8 425 9C401 9 379 9 377 9L372 9L371 12C371 13 370 14 370 14C370 14 369 17 369 20L369 26L372 28L374 31L412 31C435 31 451 30 451 30ZM433 -15C433 -15 443 -16 456 -16C481 -16 481 -16 482 -20C482 -21 482 -22 483 -22C483 -22 483 -32 482 -34C481 -35 480 -36 479 -37C477 -38 452 -38 452 -38C452 -37 444 -37 443 -38C443 -38 442 -38 442 -37C441 -37 434 -37 406 -36L373 -36L371 -34C369 -33 369 -32 369 -25C369 -18 369 -18 371 -16L372 -15L403 -14C420 -14 433 -15 433 -15Z' },
      'IIII': { box: [368, 108, 497, 369],
        d: 'M492 365C490 362 488 359 487 359C486 358 486 358 486 357C486 357 485 357 485 357C484 357 473 351 473 350C473 350 472 349 472 349C471 349 469 349 469 348C468 347 467 347 466 347C466 347 464 346 464 346C463 345 460 343 457 342C454 340 451 339 451 338C451 337 450 337 449 337C448 337 447 336 446 336C446 335 444 334 444 334C443 334 442 334 441 333C441 332 440 332 439 332C439 332 438 331 437 331C436 330 433 329 430 327C427 326 424 324 424 323C423 322 422 322 421 322C420 322 419 321 419 321C418 320 417 319 416 319C416 319 414 319 414 318C413 318 412 317 410 316C409 316 408 315 408 315C408 315 407 314 406 314C404 313 403 313 403 313C403 312 400 311 398 309C395 308 392 306 391 306C391 305 390 304 389 304C388 304 387 304 386 303C384 301 380 301 378 303C377 304 377 305 377 306C377 307 376 308 376 308C374 309 373 308 373 305C373 303 373 302 373 302C372 301 371 266 371 241C371 229 370 219 370 219C369 219 368 155 368 127C368 111 368 109 369 109C371 108 372 110 372 114C372 118 372 118 376 122C378 124 381 126 381 126C382 126 383 126 384 127C384 128 386 128 386 128C387 128 388 129 389 129C389 130 391 131 392 131C393 132 394 132 394 132C395 133 396 134 398 134C403 137 407 139 407 140C407 140 408 141 409 141C410 141 411 142 411 142C412 143 420 147 421 147C421 147 422 147 422 147C422 148 424 149 427 150C430 152 433 153 433 154C434 155 435 156 436 156C437 156 438 157 439 157C439 158 440 158 441 158C442 159 443 159 444 160C444 160 445 161 446 161C447 161 449 162 450 163C452 165 453 166 454 166C454 166 456 166 456 167C457 167 458 168 459 168C460 169 461 169 462 170C462 170 463 171 464 171C465 171 466 172 466 172C467 173 468 173 469 173C470 174 471 174 471 175C473 176 482 181 484 181C486 181 488 178 488 176C488 174 490 173 491 175C492 176 492 181 492 199C492 216 492 223 493 223C493 224 494 226 494 269C494 289 495 306 495 306C495 306 497 345 497 361C497 369 496 369 495 369C494 369 494 369 492 365ZM491 327C491 326 491 321 491 318L491 312L488 310C486 308 484 307 484 307C483 307 482 306 481 306C481 305 479 304 479 304C478 304 477 303 476 303C476 302 474 302 473 301C472 301 471 300 471 300C470 300 468 298 465 297C462 295 459 294 459 293C458 292 457 292 456 292C456 292 454 291 454 291C453 290 452 289 452 289C451 289 451 289 450 289C450 288 446 286 441 284C436 281 432 279 431 278C431 277 430 277 429 277C428 277 427 276 426 276C426 275 425 274 424 274C424 274 423 274 423 274C422 273 418 271 412 268C403 263 399 261 398 260C398 260 397 259 396 259C395 259 394 258 393 258C393 257 393 257 392 257C391 257 390 256 389 256C386 254 382 252 380 252C376 252 376 252 377 261C377 269 378 271 384 274C386 275 388 276 389 277C389 277 390 278 391 278C392 279 393 279 394 280C394 280 395 281 396 281C396 281 397 281 397 281C397 281 399 283 402 284C409 287 417 292 417 293C417 293 417 293 418 293C419 293 420 294 421 294C421 295 426 297 430 299C434 301 438 304 439 304C439 305 440 306 441 306C442 306 443 306 443 307C444 307 445 308 446 308C447 309 448 309 449 310C449 310 452 312 455 313C460 316 466 319 467 320C467 320 468 321 469 321C470 321 471 322 471 322C472 323 473 323 474 323C475 324 476 324 476 325C477 325 479 326 480 327C482 328 484 329 484 330C484 330 485 331 488 331L491 331L491 327ZM489 280C489 279 490 278 490 278C490 278 491 275 491 271C491 267 490 264 490 264C490 264 489 263 489 262C488 260 488 259 486 259C485 259 484 258 483 258C483 257 482 257 481 257C480 256 479 256 479 255C478 255 477 254 475 253C464 247 461 246 461 245C460 245 460 244 459 244C458 244 457 244 456 243C456 242 454 242 454 242C453 242 452 241 451 241C451 240 448 238 445 237C442 235 439 234 439 233C438 232 437 232 436 232C436 232 434 231 434 231C433 230 432 229 431 229C431 229 429 229 429 228C428 227 427 227 427 227C426 227 425 226 424 226C424 225 423 224 422 224C421 224 411 218 411 217C411 217 410 217 409 217C407 217 402 214 401 213C400 212 378 201 378 201C377 201 376 203 376 205C376 206 375 207 375 207C375 207 374 209 374 212L374 217L377 220C379 222 381 223 382 224C383 224 384 225 384 225C384 225 385 226 386 226C387 226 389 227 390 228C392 230 393 231 394 231C394 231 396 231 396 232C397 233 398 233 399 233C399 233 401 234 401 234C402 235 403 236 404 236C405 236 406 237 407 237C407 238 408 238 409 238C410 239 411 239 411 240C412 240 413 241 413 241C414 241 415 241 416 242C416 242 419 244 420 245C422 246 424 247 424 247C424 248 425 248 426 248C427 248 428 249 429 249C429 250 431 251 432 251C432 251 433 251 434 252C434 253 435 253 436 253C436 253 437 254 438 254C440 255 442 257 448 259C450 260 451 262 452 262C452 263 453 263 454 263C454 263 456 264 456 264C457 265 458 266 459 266C460 266 461 267 461 267C462 267 465 269 468 271C470 272 473 274 474 274C474 275 475 276 476 276C477 276 478 276 479 277C479 277 481 278 481 278C482 279 483 279 484 280C486 282 488 282 489 280ZM488 222C488 211 488 211 480 207C478 206 475 204 474 203C473 203 472 202 471 202C470 201 469 201 469 200C468 200 467 199 467 199C466 199 465 199 464 198C463 198 461 196 458 195C455 194 452 192 452 191C451 190 449 189 449 189C448 189 447 188 446 188C446 187 445 187 444 187C443 186 442 186 441 185C441 185 439 184 438 184C437 183 436 183 436 183C435 182 433 181 430 179C427 178 424 176 424 176C423 175 422 174 421 174C421 174 419 174 419 173C418 172 417 172 416 172C416 172 414 171 414 171C413 170 412 169 411 169C410 169 409 168 409 168C408 167 407 167 406 166C405 166 403 165 402 164C401 163 399 162 399 162C398 162 397 161 396 161C396 160 394 159 394 159C392 159 386 156 386 155C386 155 385 154 384 154C383 154 382 153 381 153C379 151 375 151 374 152C373 154 373 171 375 171C376 171 382 174 382 175C382 175 382 176 383 176C384 176 385 176 386 177C387 177 391 180 395 182C399 184 403 186 404 187C404 188 405 188 406 188C407 188 408 189 409 189C409 190 411 191 411 191C412 191 413 192 414 192C414 192 416 193 418 194C423 197 432 202 432 202C432 203 433 203 434 203C435 204 436 204 436 205C437 205 440 207 443 208C446 210 449 211 449 212C449 213 450 213 451 213C452 213 453 214 454 214C454 215 455 216 456 216C457 216 458 216 459 217C459 217 461 218 461 218C462 219 463 219 464 220C464 220 465 221 466 221C467 221 468 222 469 222C469 222 471 223 472 224C474 225 476 226 476 227C477 228 478 228 479 228C479 228 480 229 481 229C482 230 483 231 485 231L488 231L488 222Z' },
      'V': { box: [218, 363, 352, 484],
        d: 'M226 483C222 483 222 478 226 478C229 478 231 476 231 470C231 467 230 464 230 464C229 464 228 453 228 447C228 444 228 442 228 442C227 442 226 428 226 423C226 421 225 419 225 419C224 419 223 405 223 398C223 395 223 392 223 392C222 392 221 380 221 374C221 371 220 369 220 369C218 368 219 363 222 363C222 363 228 369 235 375C242 382 248 388 249 389C250 389 251 390 251 391C252 392 253 393 253 393C254 393 289 427 299 438C300 439 305 443 309 447C313 452 322 460 327 465C336 474 338 476 340 476C341 476 343 477 344 477C345 478 345 478 345 478C346 477 349 477 349 478C349 478 350 478 350 478C352 478 351 480 350 481C349 482 342 482 332 482C321 482 314 482 314 482C314 483 311 483 305 483C300 483 296 483 296 483C296 482 295 482 293 482C291 482 289 479 292 478C292 478 293 478 293 478C293 477 295 477 296 477C301 475 301 476 267 441C235 409 233 407 232 410C231 412 232 430 233 431C233 431 234 444 234 452C234 456 235 458 235 458C235 458 236 462 236 467C237 476 238 477 242 479C244 479 244 479 244 481L244 483L236 484C231 484 227 483 226 483Z' },
      'VI': { box: [-59, 366, 87, 488],
        d: 'M-29 488C-29 487 -34 487 -43 487C-57 487 -58 487 -58 485C-58 484 -57 483 -54 483C-51 483 -49 483 -49 483C-49 482 -49 482 -48 482C-47 481 -47 480 -46 480C-46 479 -46 457 -46 427L-47 375L-49 373C-50 372 -51 371 -53 371C-54 371 -56 371 -56 370C-57 370 -58 369 -58 369C-59 369 -59 369 -59 368C-58 366 -55 366 -32 366C-11 366 -11 366 -11 367C-11 368 -11 369 -15 370C-17 371 -19 373 -19 373C-19 374 -19 387 -19 403C-18 419 -18 442 -18 455L-18 477L-17 479C-15 480 -15 481 -12 481C-10 481 -10 480 -9 479C-9 478 -8 477 -8 476C-7 476 -7 474 -7 473C-7 471 -6 470 -6 469C-5 468 -4 467 -4 465C-4 463 -4 461 -3 460C-3 458 -2 456 -1 454C-1 452 0 451 0 451C0 451 1 450 1 449C1 446 2 441 3 441C3 441 3 439 3 437C4 436 4 434 5 433C5 433 6 431 6 429C6 428 7 425 7 424C8 423 8 421 9 419C9 417 10 416 10 416C10 416 11 415 11 413C11 412 11 409 12 408C12 406 13 404 14 402C14 400 15 398 15 398C15 398 16 398 16 397C16 395 17 391 18 391C18 391 18 389 18 387C18 386 19 384 20 383C20 383 21 381 21 380C21 378 22 375 22 374C23 373 23 371 23 371C24 368 27 366 28 366C28 367 29 368 29 369C29 369 30 371 31 371C31 372 32 373 32 374C32 375 32 376 32 376C33 376 33 376 33 377C34 378 35 381 36 383C38 386 39 389 39 390C39 392 40 394 41 395C41 396 42 398 42 399C42 400 42 401 43 401C43 401 44 402 44 403C44 405 45 406 45 406C46 406 47 409 47 411C47 412 47 413 48 414C49 414 49 416 49 416C49 417 50 418 50 418C51 419 51 420 52 421C52 422 52 423 53 424C53 425 54 427 54 428C54 430 55 431 55 431C56 431 57 434 57 436C57 437 57 438 58 439C59 439 59 440 59 441C59 442 60 443 61 444C61 444 62 446 62 447C62 447 62 448 62 448C63 448 64 452 64 454C64 455 65 456 65 456C66 457 66 458 67 459C67 460 67 461 68 461C68 461 68 462 69 463C69 464 70 466 70 467C71 468 71 469 72 471C72 472 72 473 73 473C73 474 74 475 74 476C75 479 77 481 82 481C86 481 87 481 87 482C87 483 87 484 86 484C85 484 84 485 84 485C84 486 43 487 40 486C37 485 38 481 41 481C44 481 47 476 45 474C44 474 44 471 43 469C43 467 43 464 42 464C42 463 41 462 41 461C41 460 40 459 40 459C39 459 38 456 38 454C38 453 38 452 38 452C37 452 37 451 36 450C36 449 35 447 34 445C34 444 33 442 33 441C33 440 33 439 32 439C32 439 31 438 31 437C31 436 30 434 29 433C29 431 28 430 28 429C28 428 28 427 27 427C27 426 26 424 26 423C26 421 25 419 25 419C24 418 24 417 23 416C23 416 22 414 21 413L20 412L19 413C18 414 17 415 17 418C16 419 16 421 15 421C15 422 14 424 14 427C13 429 13 431 13 432C12 432 12 434 11 435C11 437 10 439 10 439C10 439 9 440 9 441C9 443 8 447 7 447C7 447 7 448 7 449C7 452 6 457 5 457C5 457 4 458 4 460C4 462 3 463 3 464C2 464 2 466 2 467C2 470 1 474 0 474C-1 474 -1 478 1 479C2 481 3 481 4 481C6 482 7 482 7 483C7 487 7 487 -6 487C-14 487 -18 487 -18 488C-18 488 -20 488 -24 488C-27 488 -29 488 -29 488Z' },
      'VII': { box: [-362, 367, -146, 492],
        d: 'M-360 491C-361 490 -362 490 -362 489C-362 486 -361 486 -358 486C-355 486 -355 485 -352 483C-351 481 -349 479 -349 479C-349 478 -348 477 -348 476C-347 476 -347 474 -346 473C-346 472 -345 471 -344 469C-343 468 -342 467 -342 466C-341 465 -341 464 -340 463C-340 463 -339 462 -339 462C-339 461 -339 460 -338 459C-338 458 -337 457 -336 456C-336 455 -335 453 -334 452C-333 451 -332 449 -332 449C-332 448 -331 447 -331 446C-330 446 -329 444 -329 444C-329 443 -328 442 -328 441C-328 441 -326 438 -324 435C-323 432 -321 429 -320 429C-320 428 -319 427 -319 427C-319 426 -319 425 -318 424C-318 423 -316 421 -315 420C-314 418 -313 416 -313 416C-312 416 -312 415 -312 414C-312 413 -311 412 -311 411C-310 411 -309 410 -309 409C-309 408 -308 406 -307 405C-306 404 -304 402 -304 401C-304 401 -304 399 -303 399C-303 398 -302 397 -302 396C-301 395 -301 394 -300 393C-300 393 -299 392 -299 391C-299 391 -299 389 -298 389C-297 388 -297 387 -297 387C-297 386 -293 381 -293 381C-292 381 -291 377 -292 375C-292 375 -293 374 -294 374C-297 374 -300 372 -301 371C-302 368 -302 368 -263 368C-242 368 -227 368 -227 368C-227 367 -221 367 -214 367L-201 367L-201 368C-200 371 -202 372 -204 372C-205 372 -206 372 -206 372C-206 373 -209 374 -210 374C-210 374 -211 375 -211 376C-211 377 -211 378 -212 379C-212 379 -213 381 -213 381C-214 382 -214 383 -215 384C-215 384 -216 386 -216 387C-217 388 -217 389 -217 389C-218 390 -218 391 -219 392C-220 393 -221 395 -222 396C-222 397 -223 398 -223 399C-224 400 -224 401 -225 402C-225 402 -226 403 -226 404C-226 404 -226 406 -227 406C-227 407 -229 409 -230 412C-232 415 -233 418 -234 418C-235 419 -236 421 -236 421C-236 422 -237 423 -237 424C-238 424 -238 425 -238 426C-238 427 -239 428 -239 429C-240 429 -241 431 -241 431C-241 432 -241 433 -242 434C-243 434 -243 435 -243 436C-243 436 -244 437 -244 438C-245 439 -246 441 -246 441C-246 442 -247 443 -247 443C-247 444 -249 446 -250 449C-251 452 -253 455 -254 456C-255 457 -256 458 -256 458C-256 459 -257 462 -258 462C-258 462 -258 462 -258 463C-258 464 -259 465 -259 466C-260 467 -261 469 -263 472C-264 475 -266 478 -267 479C-270 482 -268 485 -261 484C-255 484 -253 483 -250 478C-248 476 -246 474 -244 472C-243 471 -242 470 -242 469C-242 468 -238 463 -237 463C-237 463 -237 463 -237 462C-237 461 -233 456 -230 453C-228 451 -227 449 -227 449C-226 448 -225 446 -224 445C-223 443 -222 442 -222 442C-222 441 -219 437 -217 435C-216 434 -214 431 -213 430C-212 428 -211 426 -209 425C-208 424 -207 422 -207 422C-207 421 -201 414 -200 413C-200 413 -199 413 -199 412C-199 411 -193 404 -192 403C-192 403 -192 403 -192 402C-192 401 -186 393 -185 393C-185 393 -184 392 -184 391C-184 390 -182 388 -180 386C-178 384 -177 382 -177 382C-177 381 -174 377 -171 375C-170 373 -169 372 -169 372C-169 370 -166 368 -165 368C-161 368 -161 370 -161 385C-161 392 -160 398 -160 398C-159 399 -158 423 -158 437C-158 443 -158 448 -158 448C-157 448 -157 456 -156 464C-155 483 -155 483 -150 483C-146 484 -146 484 -146 486C-146 488 -146 488 -149 489C-153 490 -192 490 -193 489C-194 488 -194 486 -193 486C-192 486 -192 485 -192 485C-191 484 -190 484 -188 484C-182 483 -182 482 -182 472C-182 468 -182 464 -182 464C-183 464 -184 436 -184 424C-184 419 -185 414 -185 414C-185 414 -186 414 -186 412C-186 411 -187 411 -188 411C-189 411 -193 415 -193 416C-193 416 -199 423 -201 426C-202 427 -203 428 -203 429C-204 430 -205 432 -207 434C-209 436 -211 438 -211 438C-211 439 -214 443 -216 445C-217 447 -218 448 -218 448C-218 449 -224 456 -226 458C-227 459 -228 460 -228 461C-228 461 -234 469 -235 469C-235 469 -236 470 -236 470C-236 471 -238 474 -240 476C-240 477 -243 482 -243 483C-243 483 -242 483 -241 483C-236 484 -232 487 -234 489C-235 489 -240 489 -245 489C-251 489 -256 490 -256 490C-256 491 -357 492 -360 491ZM-309 485C-308 485 -306 484 -305 484C-303 483 -302 483 -302 482C-302 482 -298 476 -296 474C-295 473 -294 472 -294 471C-294 471 -294 469 -293 469C-293 468 -292 467 -292 466C-291 465 -291 464 -290 464C-290 463 -289 462 -289 461C-289 460 -288 458 -287 457C-285 456 -284 454 -284 454C-284 453 -284 452 -283 452C-283 451 -282 450 -282 449C-281 448 -281 447 -280 446C-280 446 -278 443 -277 440C-275 437 -274 434 -273 434C-272 433 -272 432 -272 431C-272 431 -271 429 -271 429C-270 428 -269 427 -269 426C-268 425 -267 423 -266 422C-265 421 -264 419 -264 419C-264 418 -264 417 -263 416C-263 416 -262 414 -262 413C-261 412 -261 411 -260 411C-260 411 -259 410 -259 409C-259 408 -258 406 -257 405C-255 404 -254 402 -254 401C-254 400 -253 399 -253 399C-252 398 -252 397 -252 396C-251 395 -251 394 -250 394C-250 393 -249 392 -249 390C-248 389 -248 388 -248 388C-247 388 -247 387 -246 385C-245 384 -244 382 -243 381C-242 380 -241 376 -242 374C-243 372 -261 373 -261 375C-261 376 -261 377 -262 379C-263 380 -264 382 -265 384C-266 386 -267 387 -268 387C-268 387 -268 388 -268 388C-268 389 -269 390 -269 391C-270 392 -271 394 -272 395C-273 397 -274 399 -275 399C-275 399 -276 400 -276 401C-276 402 -276 403 -277 404C-277 404 -278 405 -278 406C-279 407 -279 408 -280 409C-280 409 -281 410 -281 411C-281 412 -282 413 -282 414C-283 414 -283 415 -283 415C-283 416 -289 427 -290 427C-290 427 -291 428 -291 429C-291 430 -292 431 -292 431C-293 432 -293 433 -293 434C-294 435 -294 436 -295 436C-295 437 -296 439 -297 441C-299 443 -300 446 -301 447C-302 449 -304 452 -305 454C-306 457 -308 460 -309 461C-310 462 -311 463 -311 464C-311 465 -312 466 -312 466C-313 467 -313 468 -314 469C-314 470 -315 472 -316 473C-317 474 -318 476 -318 476C-318 477 -319 478 -319 479C-323 482 -320 485 -314 486C-312 486 -309 485 -309 485Z' },
      'VIII': { box: [-484, 113, -359, 439],
        d: 'M-478 439C-479 438 -480 383 -479 381C-478 377 -475 379 -474 385C-473 390 -472 390 -462 380C-458 376 -449 368 -443 361C-425 343 -417 335 -417 335C-418 334 -430 334 -431 335C-431 336 -433 336 -435 337C-437 337 -438 337 -438 337C-438 338 -445 339 -448 339C-449 339 -450 340 -451 340C-451 341 -453 341 -456 342C-458 342 -460 342 -461 343C-461 343 -463 343 -465 344C-471 345 -474 346 -475 349C-476 351 -478 353 -479 351C-479 351 -479 350 -480 350C-481 348 -482 320 -482 268C-482 250 -482 237 -482 237C-483 236 -484 180 -483 179C-482 178 -479 181 -478 184C-477 188 -474 189 -471 187C-471 186 -469 186 -469 186C-468 186 -467 185 -465 183C-464 182 -462 181 -461 181C-460 181 -459 180 -459 180C-458 179 -457 179 -457 178C-456 178 -454 177 -453 176C-451 175 -450 174 -449 173C-448 173 -447 172 -446 172C-446 171 -444 171 -444 171C-443 171 -442 170 -440 168C-439 167 -437 166 -437 166C-436 166 -434 165 -433 164C-433 163 -431 162 -430 162C-428 161 -427 160 -426 160C-426 159 -425 159 -424 158C-423 158 -421 157 -420 156C-419 155 -417 154 -416 153C-415 153 -414 152 -414 152C-413 151 -412 151 -411 151C-410 151 -409 150 -409 149C-408 149 -407 148 -407 148C-406 148 -404 147 -403 146C-402 145 -400 144 -399 143C-398 143 -397 142 -396 142C-396 141 -395 141 -394 141C-393 141 -392 140 -390 138C-388 137 -387 136 -386 136C-385 136 -384 135 -384 135C-384 135 -383 134 -381 133C-380 132 -377 130 -376 130C-375 129 -374 128 -373 128C-372 128 -368 123 -368 122C-368 121 -368 121 -368 121C-367 121 -367 119 -367 117C-367 114 -366 113 -365 113C-364 113 -363 114 -363 116C-363 117 -363 118 -362 118C-362 119 -361 166 -361 206C-361 225 -360 236 -360 236C-360 236 -359 238 -359 240C-359 242 -360 244 -360 244C-360 244 -361 245 -361 246C-361 247 -360 248 -360 248C-359 248 -359 268 -359 270C-360 274 -364 272 -364 268C-364 266 -368 266 -373 268C-375 269 -377 271 -378 271C-379 272 -381 273 -382 273C-383 274 -384 274 -384 274C-385 274 -386 275 -386 276C-387 276 -390 278 -393 280C-396 281 -399 283 -400 283C-400 284 -401 284 -402 284C-402 284 -403 285 -404 286C-404 286 -406 287 -406 287C-407 287 -408 288 -409 288C-410 289 -412 290 -413 291C-414 292 -416 293 -416 293C-417 293 -418 294 -419 294C-419 294 -421 295 -421 296C-422 296 -423 297 -424 297C-425 297 -426 297 -426 298C-426 299 -429 300 -431 301C-433 302 -435 304 -435 304C-436 304 -436 304 -437 304C-437 304 -438 305 -439 306C-440 307 -442 308 -444 309C-446 310 -449 311 -452 313C-453 314 -454 314 -454 314C-455 314 -456 315 -456 316C-457 316 -458 317 -459 317C-459 317 -461 318 -462 319C-463 320 -465 321 -466 321C-467 322 -468 323 -469 323C-469 324 -471 324 -471 324C-472 324 -473 325 -474 327C-477 334 -475 338 -470 338C-468 338 -467 338 -467 337C-467 337 -465 337 -462 336C-460 336 -457 335 -457 335C-455 334 -449 333 -447 333C-445 333 -444 333 -444 332C-444 332 -441 332 -438 331C-435 331 -432 330 -432 330C-431 329 -427 328 -423 328C-421 328 -419 328 -419 328C-419 327 -417 327 -414 326C-412 326 -410 325 -409 325C-409 324 -403 323 -400 323C-399 323 -397 323 -397 322C-396 322 -394 321 -391 321C-389 321 -387 320 -387 320C-387 319 -379 318 -375 318C-373 318 -372 318 -372 317C-371 317 -370 316 -368 316C-366 316 -364 315 -364 315C-364 315 -364 314 -362 314C-361 314 -361 315 -361 317C-361 319 -361 320 -363 322C-365 323 -366 324 -367 324C-368 324 -373 330 -373 331C-373 332 -387 346 -389 347C-389 347 -395 352 -401 358C-427 383 -442 398 -444 399C-444 399 -451 406 -459 414L-473 427L-473 432C-474 439 -474 439 -476 439C-477 439 -478 439 -478 439ZM-468 291C-467 290 -465 289 -464 289C-463 288 -462 287 -461 287C-460 285 -455 283 -453 283C-453 283 -452 283 -452 283C-452 282 -447 278 -446 278C-445 278 -444 277 -443 277C-443 276 -441 275 -440 274C-438 273 -437 272 -436 272C-435 271 -434 271 -433 271C-433 271 -432 270 -431 270C-431 269 -430 269 -429 268C-428 268 -427 267 -426 267C-426 266 -424 266 -424 266C-423 266 -422 265 -421 264C-421 264 -420 263 -419 263C-418 263 -417 262 -415 261C-413 259 -412 258 -411 258C-410 258 -409 258 -409 258C-409 257 -404 253 -403 253C-402 253 -401 253 -401 252C-400 251 -399 251 -398 251C-398 251 -397 250 -396 249C-396 249 -395 248 -394 248C-393 248 -392 247 -391 246C-390 245 -388 244 -387 244C-386 243 -384 242 -383 242C-382 241 -381 241 -381 241C-380 241 -379 240 -378 239C-377 238 -375 237 -374 236C-373 236 -372 235 -371 235C-371 234 -370 234 -369 233C-366 233 -365 229 -366 220C-366 215 -367 214 -368 213L-370 212L-372 213C-373 214 -374 214 -374 214C-375 214 -376 215 -376 215C-377 216 -378 216 -378 217C-379 217 -381 218 -382 219C-383 220 -385 221 -386 221C-387 222 -388 223 -389 223C-389 223 -390 224 -391 224C-392 224 -393 225 -393 225C-393 225 -395 226 -397 227C-399 229 -401 230 -402 231C-403 231 -404 232 -404 232C-405 232 -406 232 -406 233C-407 233 -408 234 -409 234C-409 234 -411 235 -412 236C-412 237 -414 238 -415 238C-417 239 -418 240 -419 240C-419 241 -420 241 -421 242C-422 242 -423 243 -424 244C-425 244 -427 246 -428 246C-429 247 -431 248 -432 248C-433 249 -434 249 -434 249C-435 249 -436 250 -436 250C-437 251 -438 251 -439 252C-440 252 -441 253 -441 253C-442 254 -443 254 -444 254C-445 254 -446 255 -446 256C-446 256 -449 258 -451 259C-453 260 -455 261 -455 261C-456 262 -456 262 -457 262C-458 262 -458 262 -458 262C-458 263 -469 269 -469 269C-470 269 -471 271 -473 272L-476 275L-476 283C-476 290 -476 290 -474 292C-472 294 -471 294 -468 291ZM-470 239C-469 238 -468 237 -467 236C-466 236 -464 235 -464 235C-463 234 -462 234 -461 233C-460 233 -459 232 -458 232C-458 231 -457 231 -456 231C-455 231 -454 230 -454 230C-454 229 -449 226 -448 226C-448 226 -447 225 -446 224C-446 224 -444 223 -444 223C-443 223 -442 223 -441 222C-441 221 -439 221 -439 221C-438 221 -437 220 -436 219C-435 218 -433 217 -432 216C-431 216 -429 215 -429 215C-428 214 -427 214 -426 213C-426 213 -424 212 -423 211C-422 210 -420 209 -419 209C-418 208 -417 207 -416 207C-416 206 -414 206 -414 206C-413 206 -412 205 -411 204C-411 204 -409 203 -408 202C-406 201 -404 200 -403 199C-402 199 -401 198 -401 198C-400 198 -399 198 -399 197C-398 196 -397 196 -396 196C-396 196 -394 195 -394 194C-393 194 -392 193 -391 193C-391 193 -389 192 -388 191C-386 190 -385 189 -384 188C-383 188 -382 187 -381 187C-381 186 -379 186 -379 186C-378 186 -377 185 -376 184C-376 184 -375 183 -374 183C-373 183 -372 182 -370 180L-367 177L-367 168L-367 159L-369 159C-372 159 -375 159 -377 161C-378 161 -379 162 -379 162C-380 162 -381 162 -381 163C-382 164 -383 164 -384 164C-384 164 -386 165 -387 167C-388 168 -390 169 -391 169C-392 169 -393 170 -393 170C-393 170 -394 171 -394 171C-395 171 -396 172 -397 173C-398 174 -399 174 -400 174C-400 174 -401 175 -401 175C-402 176 -403 176 -403 177C-404 177 -406 178 -407 179C-408 180 -410 181 -411 181C-412 182 -413 182 -414 183C-414 183 -415 184 -416 184C-417 184 -418 185 -419 185C-420 187 -424 189 -424 189C-425 189 -426 190 -426 191C-427 191 -428 192 -429 192C-430 192 -431 192 -431 193C-432 194 -433 195 -435 196C-437 197 -438 198 -439 198C-440 199 -441 199 -442 199C-442 199 -443 200 -444 201C-444 201 -445 202 -446 202C-447 202 -448 203 -450 204C-452 206 -457 209 -459 209C-459 209 -461 210 -462 212C-463 213 -465 214 -466 214C-467 214 -468 215 -468 215C-468 216 -473 219 -475 219C-476 219 -477 224 -477 230C-477 236 -476 238 -474 239C-472 241 -473 241 -470 239Z' },
      'IX': { box: [-488, -71, -363, 84],
        d: 'M-484 83C-484 83 -484 82 -484 81C-484 80 -485 79 -485 79C-486 79 -486 75 -487 33C-487 -12 -487 -12 -481 -5C-478 -2 -477 -2 -477 -3C-476 -3 -475 -4 -474 -4C-473 -4 -472 -5 -472 -5C-472 -5 -471 -6 -469 -6C-468 -7 -467 -7 -467 -8C-467 -8 -466 -8 -465 -9C-463 -9 -462 -10 -461 -10C-461 -11 -460 -11 -459 -12C-458 -12 -457 -12 -457 -13C-457 -13 -456 -13 -455 -14C-453 -14 -452 -15 -451 -15C-451 -16 -450 -16 -449 -17C-443 -19 -442 -20 -442 -21C-442 -23 -447 -28 -449 -28C-450 -29 -451 -30 -453 -31C-454 -32 -456 -33 -456 -33C-457 -34 -459 -35 -461 -37C-463 -39 -466 -41 -467 -41C-468 -42 -470 -43 -472 -45C-476 -49 -482 -50 -483 -47C-484 -46 -484 -46 -485 -46C-487 -46 -487 -46 -487 -55C-487 -60 -487 -63 -488 -63C-488 -63 -488 -64 -488 -65C-488 -66 -488 -67 -488 -67C-487 -67 -487 -67 -487 -68C-486 -71 -483 -68 -483 -65C-483 -63 -481 -57 -480 -57C-479 -57 -473 -53 -473 -52C-473 -52 -473 -52 -472 -52C-471 -52 -466 -49 -464 -46C-463 -45 -462 -44 -462 -44C-461 -44 -456 -41 -456 -40C-456 -40 -455 -39 -455 -39C-453 -39 -448 -36 -448 -35C-448 -35 -448 -34 -447 -34C-446 -34 -440 -30 -439 -28C-437 -26 -430 -26 -426 -28C-424 -29 -422 -29 -421 -29C-420 -29 -419 -30 -419 -30C-419 -31 -413 -34 -411 -34C-410 -34 -409 -35 -409 -36C-408 -36 -407 -37 -406 -37C-405 -37 -404 -37 -404 -38C-404 -39 -398 -42 -396 -42C-395 -42 -394 -42 -394 -43C-393 -44 -392 -44 -391 -44C-390 -44 -389 -45 -389 -45C-388 -46 -387 -46 -386 -47C-386 -47 -384 -48 -384 -48C-383 -49 -382 -49 -381 -49C-381 -49 -379 -50 -379 -51C-378 -51 -377 -52 -376 -52C-374 -52 -372 -55 -371 -59C-371 -62 -371 -64 -370 -65C-366 -69 -366 -66 -366 -40C-366 -19 -366 -18 -367 -18C-368 -18 -369 -19 -370 -21L-372 -24L-375 -23C-376 -23 -378 -22 -379 -22C-379 -21 -381 -21 -381 -21C-382 -21 -383 -20 -384 -20C-384 -19 -385 -19 -386 -18C-387 -18 -388 -18 -388 -17C-388 -17 -389 -17 -390 -17C-392 -16 -398 -13 -399 -12C-400 -11 -401 -11 -401 -11C-402 -11 -403 -10 -404 -9C-406 -7 -406 -7 -403 -5C-397 2 -395 3 -394 3C-393 3 -388 7 -388 7C-388 8 -387 8 -386 8C-385 9 -383 10 -381 12L-377 16L-371 16C-367 16 -365 16 -364 16C-364 17 -364 27 -364 49L-363 82L-365 82C-366 82 -366 82 -367 81C-367 80 -367 79 -367 79C-368 79 -368 79 -368 77C-369 76 -370 75 -370 74L-372 72L-424 72C-464 72 -475 72 -476 73C-480 76 -481 77 -481 80C-481 81 -481 83 -481 83C-482 84 -482 84 -484 83ZM-427 48C-427 47 -415 47 -399 47C-384 46 -371 46 -370 46C-369 45 -369 31 -370 29C-372 27 -377 22 -378 22C-379 22 -384 18 -386 16C-387 15 -388 14 -389 14C-390 14 -391 13 -393 12C-394 11 -396 9 -397 9C-398 8 -399 7 -400 6C-401 5 -403 4 -404 4C-405 4 -407 3 -408 2C-409 0 -411 -1 -412 -1C-412 -1 -413 -2 -414 -2C-415 -3 -417 -3 -419 -2C-419 -2 -420 -1 -421 -1C-422 -1 -423 0 -424 0C-424 1 -425 1 -426 2C-427 2 -428 2 -429 3C-429 3 -430 4 -431 4C-432 4 -433 5 -434 5C-434 6 -435 6 -436 7C-437 7 -438 7 -438 8C-438 8 -439 8 -440 9C-443 10 -447 12 -449 13C-449 13 -450 14 -451 14C-452 14 -453 15 -454 15C-454 16 -455 16 -456 17C-457 17 -458 17 -459 18C-459 18 -460 19 -461 19C-462 19 -463 20 -463 20C-464 21 -464 21 -465 22C-468 22 -478 27 -479 29C-481 30 -481 31 -481 38C-481 44 -481 45 -479 46L-478 48L-452 48C-437 48 -427 48 -427 48Z' },
      'X': { box: [-493, -342, -368, -150],
        d: 'M-371 -151C-372 -151 -372 -152 -372 -154C-372 -155 -372 -156 -372 -156C-373 -156 -373 -157 -374 -159C-374 -161 -375 -163 -375 -164C-376 -164 -376 -165 -377 -166C-377 -167 -379 -169 -380 -171C-382 -173 -384 -175 -384 -176C-384 -177 -385 -179 -387 -180C-388 -181 -389 -183 -389 -184C-389 -184 -390 -186 -392 -187C-394 -190 -397 -193 -397 -195C-397 -195 -397 -196 -397 -196C-398 -196 -402 -201 -402 -202C-402 -202 -403 -204 -404 -205C-407 -208 -412 -214 -412 -215C-412 -215 -412 -216 -412 -216C-413 -216 -417 -221 -417 -222C-417 -223 -418 -223 -420 -223C-423 -224 -438 -223 -438 -222C-439 -222 -449 -221 -454 -221C-456 -221 -458 -220 -458 -220C-458 -220 -464 -219 -471 -219C-485 -218 -485 -218 -486 -212C-486 -211 -486 -209 -487 -209C-487 -208 -489 -208 -489 -209C-489 -209 -489 -210 -490 -210C-491 -211 -491 -213 -492 -230C-492 -250 -492 -251 -489 -251C-487 -251 -487 -250 -486 -244L-486 -242L-479 -242C-475 -242 -472 -242 -472 -242C-472 -243 -459 -244 -452 -244C-449 -244 -447 -245 -447 -245C-447 -246 -445 -246 -440 -247C-437 -247 -437 -247 -437 -249C-437 -251 -439 -255 -442 -257C-443 -258 -444 -259 -444 -260C-444 -260 -444 -261 -445 -262C-446 -262 -446 -263 -447 -264C-447 -265 -448 -266 -449 -267C-450 -269 -451 -270 -452 -271C-452 -272 -452 -273 -453 -273C-453 -273 -457 -278 -457 -279C-457 -280 -458 -281 -459 -282C-462 -285 -464 -288 -464 -289C-464 -290 -465 -291 -466 -292C-467 -293 -468 -295 -469 -296C-469 -297 -470 -298 -471 -299C-473 -301 -477 -306 -477 -307C-477 -307 -478 -308 -479 -310C-480 -311 -481 -313 -482 -314C-482 -314 -483 -316 -484 -317L-485 -318L-486 -317C-488 -315 -490 -315 -491 -316C-492 -317 -492 -319 -492 -324C-492 -328 -492 -331 -492 -331C-493 -331 -493 -338 -493 -341C-493 -342 -490 -342 -489 -341C-488 -340 -488 -338 -488 -336C-488 -334 -488 -332 -487 -331C-487 -331 -486 -330 -486 -329C-486 -328 -485 -326 -484 -325C-480 -322 -478 -319 -478 -318C-478 -318 -477 -317 -476 -315C-475 -314 -474 -312 -473 -311C-473 -311 -472 -309 -471 -308C-470 -306 -469 -305 -468 -304C-468 -303 -466 -301 -465 -299C-463 -297 -461 -295 -461 -294C-461 -293 -460 -292 -460 -292C-459 -292 -453 -284 -453 -283C-453 -283 -452 -282 -451 -280C-450 -279 -449 -277 -448 -276C-448 -276 -447 -274 -447 -273C-445 -271 -441 -266 -441 -266C-441 -265 -440 -264 -438 -263C-437 -262 -436 -260 -436 -259C-435 -257 -428 -250 -426 -249C-424 -248 -421 -248 -416 -249C-411 -249 -405 -249 -402 -249C-399 -249 -397 -250 -397 -250C-397 -251 -386 -252 -380 -252L-377 -252L-375 -256C-374 -258 -373 -259 -372 -259C-372 -259 -371 -259 -371 -259C-371 -258 -371 -258 -370 -257C-369 -256 -368 -224 -370 -223C-370 -223 -371 -222 -371 -222C-371 -221 -372 -221 -372 -221C-373 -221 -374 -223 -374 -224C-374 -224 -375 -226 -376 -227C-377 -228 -378 -228 -383 -228C-386 -228 -388 -228 -388 -228C-388 -227 -398 -226 -402 -226C-404 -226 -405 -225 -407 -224C-409 -222 -409 -220 -406 -217C-404 -216 -403 -214 -403 -213C-403 -213 -403 -212 -403 -212C-402 -212 -396 -204 -396 -203C-396 -202 -395 -202 -395 -202C-394 -202 -391 -197 -391 -195C-391 -195 -390 -194 -390 -194C-389 -194 -383 -186 -383 -185C-383 -185 -383 -184 -383 -184C-382 -184 -381 -183 -380 -182C-379 -181 -378 -179 -377 -178L-375 -177L-373 -179C-372 -181 -370 -181 -370 -181C-369 -181 -368 -180 -368 -167C-368 -158 -368 -154 -369 -153C-370 -151 -371 -150 -371 -151Z' },
      'XI': { box: [-380, -479, -146, -356],
        d: 'M-318 -357C-320 -357 -319 -361 -317 -362C-313 -363 -310 -367 -309 -371C-309 -373 -308 -375 -308 -376C-307 -377 -307 -378 -306 -380C-306 -381 -305 -382 -305 -382C-305 -382 -304 -383 -304 -384C-304 -386 -303 -389 -302 -389C-302 -389 -302 -390 -302 -391C-302 -393 -301 -396 -300 -397C-299 -398 -298 -405 -299 -408C-300 -410 -304 -416 -306 -416C-307 -416 -313 -421 -321 -429C-323 -431 -326 -433 -326 -434C-328 -435 -335 -440 -343 -448C-347 -452 -350 -456 -351 -456C-352 -456 -361 -464 -366 -470C-367 -470 -369 -471 -371 -471C-373 -472 -374 -472 -374 -473C-374 -473 -375 -473 -377 -473C-379 -473 -380 -475 -378 -476C-377 -477 -372 -477 -350 -477L-323 -477L-323 -475C-323 -474 -323 -474 -324 -473C-326 -473 -328 -470 -328 -469C-328 -469 -325 -466 -321 -462C-318 -459 -313 -455 -311 -453C-309 -451 -307 -449 -307 -449C-306 -449 -300 -444 -294 -438C-289 -433 -287 -433 -286 -438C-286 -439 -286 -441 -285 -442C-285 -442 -284 -443 -284 -444C-284 -444 -284 -446 -283 -446C-282 -447 -282 -448 -282 -450C-282 -452 -281 -453 -281 -454C-280 -454 -279 -456 -279 -456C-279 -458 -278 -462 -278 -462C-277 -462 -276 -468 -277 -471C-277 -473 -277 -473 -279 -473C-281 -473 -282 -473 -283 -474C-285 -474 -285 -476 -283 -477C-282 -477 -282 -477 -282 -478C-282 -478 -280 -478 -279 -478C-277 -478 -276 -478 -276 -478C-276 -477 -270 -477 -269 -478C-269 -479 -239 -479 -238 -478C-238 -477 -234 -477 -234 -477C-234 -478 -218 -479 -217 -478C-215 -477 -215 -476 -217 -476C-217 -476 -218 -475 -219 -474C-219 -474 -221 -473 -222 -473C-223 -473 -223 -473 -223 -471C-223 -470 -223 -469 -223 -469C-222 -469 -222 -468 -221 -467C-221 -466 -220 -464 -219 -463C-218 -462 -217 -461 -216 -459C-216 -458 -215 -457 -214 -456C-214 -455 -213 -454 -213 -453C-213 -453 -213 -452 -212 -451C-211 -451 -211 -450 -211 -449C-211 -448 -210 -446 -208 -445C-206 -443 -205 -441 -204 -440C-203 -438 -202 -437 -202 -436C-201 -435 -199 -432 -198 -430C-196 -427 -195 -424 -194 -424C-194 -423 -193 -422 -193 -421C-193 -421 -192 -419 -191 -418C-190 -416 -189 -415 -188 -414C-188 -413 -187 -412 -186 -411C-185 -410 -184 -408 -184 -407C-183 -406 -182 -404 -181 -403C-180 -402 -179 -400 -179 -399C-178 -398 -177 -397 -177 -396C-176 -395 -176 -394 -176 -393C-176 -393 -175 -392 -175 -392C-174 -392 -171 -387 -171 -385C-171 -385 -170 -384 -170 -384C-170 -384 -169 -384 -169 -383C-169 -383 -168 -381 -167 -380C-166 -379 -166 -378 -166 -378C-166 -377 -165 -377 -165 -377C-165 -377 -163 -375 -162 -372C-159 -367 -156 -365 -153 -364C-152 -363 -151 -363 -151 -362C-151 -362 -150 -362 -149 -362C-147 -362 -146 -361 -147 -360C-147 -359 -149 -358 -179 -358C-199 -358 -211 -358 -211 -357C-211 -357 -216 -357 -225 -357C-234 -357 -239 -357 -239 -358C-239 -358 -245 -358 -246 -357C-246 -357 -251 -357 -252 -358C-252 -358 -253 -358 -255 -358C-258 -358 -258 -358 -258 -360C-258 -361 -257 -362 -254 -362C-252 -362 -251 -364 -252 -366C-252 -368 -255 -371 -256 -371C-256 -371 -266 -380 -274 -387C-276 -389 -278 -391 -278 -391C-278 -391 -281 -393 -284 -395C-290 -401 -290 -401 -292 -401C-293 -401 -293 -400 -293 -400C-293 -399 -294 -396 -295 -396C-295 -395 -296 -394 -296 -393C-296 -392 -297 -391 -297 -391C-298 -391 -298 -389 -298 -387C-298 -385 -299 -384 -300 -383C-300 -383 -301 -382 -301 -380C-301 -378 -301 -377 -302 -376C-304 -374 -304 -363 -302 -362C-300 -360 -300 -359 -302 -358C-302 -358 -303 -358 -303 -357C-304 -356 -315 -356 -318 -357ZM-192 -363C-189 -365 -189 -365 -189 -368C-189 -369 -190 -371 -190 -371C-191 -371 -194 -376 -194 -377C-194 -377 -195 -378 -196 -379C-197 -380 -198 -382 -198 -382C-198 -383 -199 -384 -200 -386C-201 -387 -202 -389 -202 -390C-202 -390 -202 -391 -202 -391C-203 -391 -207 -396 -207 -397C-207 -398 -207 -398 -207 -398C-208 -399 -212 -404 -212 -405C-212 -405 -212 -406 -213 -407C-214 -408 -214 -409 -214 -409C-214 -410 -215 -411 -216 -411C-217 -412 -218 -414 -218 -415C-219 -417 -220 -418 -221 -419C-221 -419 -222 -421 -222 -421C-222 -422 -223 -423 -224 -425C-225 -426 -226 -428 -227 -429C-227 -429 -228 -431 -228 -432C-229 -432 -230 -434 -231 -435C-232 -437 -232 -438 -233 -438C-234 -439 -239 -449 -239 -450C-239 -450 -240 -451 -240 -451C-240 -451 -244 -456 -244 -457C-244 -457 -245 -458 -245 -459C-246 -459 -246 -460 -247 -461C-247 -463 -252 -468 -256 -472C-258 -473 -266 -474 -266 -472C-266 -472 -266 -472 -267 -472C-268 -472 -270 -468 -271 -466C-271 -465 -272 -464 -272 -463C-273 -463 -273 -462 -273 -461C-273 -460 -274 -456 -275 -456C-275 -455 -276 -454 -276 -452C-276 -450 -277 -449 -277 -448C-278 -448 -278 -447 -278 -446C-278 -444 -279 -441 -280 -441C-280 -441 -281 -440 -281 -439C-281 -438 -281 -436 -281 -435C-282 -433 -282 -431 -282 -430C-281 -427 -258 -405 -256 -404C-255 -404 -252 -401 -249 -398C-245 -395 -242 -392 -241 -391C-239 -390 -229 -381 -221 -373C-218 -370 -215 -367 -214 -367C-214 -367 -212 -366 -211 -365C-209 -364 -208 -363 -203 -363C-199 -363 -196 -363 -196 -362C-196 -362 -195 -362 -195 -362C-195 -362 -193 -363 -192 -363Z' }
  } },
  roman: { height: 700, glyphs: {
      'I': [352.0, 'M304 0L304 0L48 0L48 -29Q87 -47 128 -53L128 -646Q108 -650 88 -656.5Q68 -663 48 -671L48 -700L304 -700L304 -671Q286 -663 265 -656.5Q244 -650 224 -646L224 -53Q245 -49 266 -43Q287 -37 304 -29Z'],
      'V': [684.0, 'M545 -646L545 -646Q521 -651 500 -657.5Q479 -664 459 -671L459 -700L684 -700L684 -671Q655 -655 612 -646L386 0L331 12L76 -646Q56 -651 37 -657.5Q18 -664 0 -671L0 -700L265 -700L265 -671Q248 -664 227 -657.5Q206 -651 183 -646L354 -189L375 -109L377 -109L397 -191Z'],
      'X': [670.0, 'M395 -700L395 -700L625 -700L625 -671Q608 -664 589 -657.5Q570 -651 550 -646L374 -375L579 -53Q627 -45 661 -29L661 0L395 0L395 -29Q431 -47 471 -53L313 -304L161 -52Q182 -49 202 -44.5Q222 -40 241 -29L241 0L10 0L10 -29Q29 -39 47.5 -44Q66 -49 84 -53L280 -352L92 -646Q72 -652 52.5 -658Q33 -664 13 -671L13 -700L278 -700L278 -671Q263 -665 244.5 -659Q226 -653 202 -646L342 -420L478 -646Q437 -655 395 -671Z']
  } },
  arabic: { height: 711, glyphs: {
      '0': [561.5, 'M504.9 -303.2L504.9 -303.2Q504.9 -144.5 450.7 -67.4Q396.5 9.8 281.2 9.8Q167.5 9.8 112.8 -65.7Q58.1 -141.1 56.2 -291L56.2 -411.6Q56.2 -568.4 110.4 -644.5Q164.6 -720.7 280.3 -720.7Q395 -720.7 449.2 -647.2Q503.4 -573.7 504.9 -420.4ZM414.6 -426.8L414.6 -426.8Q414.6 -541.5 382.3 -594Q350.1 -646.5 280.3 -646.5Q210.9 -646.5 179.2 -594.2Q147.5 -542 146.5 -433.6L146.5 -289.1Q146.5 -173.8 179.9 -118.9Q213.4 -64 281.2 -64Q348.1 -64 380.6 -115.7Q413.1 -167.5 414.6 -278.8Z'],
      '1': [561.5, 'M356 0L356 0L265.1 0L265.1 -602.1L83 -535.2L83 -617.2L341.8 -714.4L356 -714.4Z'],
      '2': [561.5, 'M524.9 0L524.9 0L59.1 0L59.1 -64.9L305.2 -338.4Q359.9 -400.4 380.6 -439.2Q401.4 -478 401.4 -519.5Q401.4 -575.2 367.7 -610.8Q334 -646.5 277.8 -646.5Q210.4 -646.5 173.1 -608.2Q135.7 -569.8 135.7 -501.5L45.4 -501.5Q45.4 -599.6 108.6 -660.2Q171.9 -720.7 277.8 -720.7Q377 -720.7 434.6 -668.7Q492.2 -616.7 492.2 -530.3Q492.2 -425.3 358.4 -280.3L168 -73.7L524.9 -73.7Z'],
      '3': [561.5, 'M190.4 -399.4L190.4 -399.4L258.3 -399.4Q322.3 -400.4 358.9 -433.1Q395.5 -465.8 395.5 -521.5Q395.5 -646.5 271 -646.5Q212.4 -646.5 177.5 -613Q142.6 -579.6 142.6 -524.4L52.2 -524.4Q52.2 -608.9 114 -664.8Q175.8 -720.7 271 -720.7Q371.6 -720.7 428.7 -667.5Q485.8 -614.3 485.8 -519.5Q485.8 -473.1 455.8 -429.7Q425.8 -386.2 374 -364.7Q432.6 -346.2 464.6 -303.2Q496.6 -260.3 496.6 -198.2Q496.6 -102.5 434.1 -46.4Q371.6 9.8 271.5 9.8Q171.4 9.8 108.6 -44.4Q45.9 -98.6 45.9 -187.5L136.7 -187.5Q136.7 -131.3 173.3 -97.7Q210 -64 271.5 -64Q336.9 -64 371.6 -98.1Q406.2 -132.3 406.2 -196.3Q406.2 -258.3 368.2 -291.5Q330.1 -324.7 258.3 -325.7L190.4 -325.7Z'],
      '4': [561.5, 'M440.4 -238.8L440.4 -238.8L539.1 -238.8L539.1 -165L440.4 -165L440.4 0L349.6 0L349.6 -165L25.9 -165L25.9 -218.3L344.2 -710.9L440.4 -710.9ZM128.4 -238.8L128.4 -238.8L349.6 -238.8L349.6 -587.4L338.9 -567.9Z'],
      '5': [561.5, 'M100.6 -356.4L100.6 -356.4L136.7 -710.9L501 -710.9L501 -627.4L213.4 -627.4L191.9 -433.6Q244.1 -464.4 310.5 -464.4Q407.7 -464.4 464.8 -400.1Q522 -335.9 522 -226.6Q522 -116.7 462.6 -53.5Q403.3 9.8 296.9 9.8Q202.6 9.8 143.1 -42.5Q83.5 -94.7 75.2 -187L160.6 -187Q168.9 -126 204.1 -95Q239.3 -64 296.9 -64Q359.9 -64 395.8 -106.9Q431.6 -149.9 431.6 -225.6Q431.6 -296.9 392.8 -340.1Q354 -383.3 289.6 -383.3Q230.5 -383.3 196.8 -357.4L172.9 -337.9Z'],
      '6': [561.5, 'M413.6 -711.4L413.6 -711.4L413.6 -634.8L397 -634.8Q291.5 -632.8 229 -572.3Q166.5 -511.7 156.7 -401.9Q212.9 -466.3 310.1 -466.3Q402.8 -466.3 458.3 -400.9Q513.7 -335.4 513.7 -231.9Q513.7 -122.1 453.9 -56.2Q394 9.8 293.5 9.8Q191.4 9.8 127.9 -68.6Q64.5 -147 64.5 -270.5L64.5 -305.2Q64.5 -501.5 148.2 -605.2Q231.9 -709 397.5 -711.4ZM294.9 -391.1L294.9 -391.1Q248.5 -391.1 209.5 -363.3Q170.4 -335.4 155.3 -293.5L155.3 -260.3Q155.3 -172.4 194.8 -118.7Q234.4 -64.9 293.5 -64.9Q354.5 -64.9 389.4 -109.9Q424.3 -154.8 424.3 -227.5Q424.3 -300.8 388.9 -345.9Q353.5 -391.1 294.9 -391.1Z'],
      '7': [561.5, 'M518.1 -660.2L518.1 -660.2L223.6 0L128.9 0L422.4 -636.7L37.6 -636.7L37.6 -710.9L518.1 -710.9Z'],
      '8': [561.5, 'M490.2 -525.4L490.2 -525.4Q490.2 -472.2 462.2 -430.7Q434.1 -389.2 386.2 -365.7Q441.9 -341.8 474.4 -295.9Q506.8 -250 506.8 -191.9Q506.8 -99.6 444.6 -44.9Q382.3 9.8 280.8 9.8Q178.2 9.8 116.5 -45.2Q54.7 -100.1 54.7 -191.9Q54.7 -249.5 86.2 -295.9Q117.7 -342.3 173.3 -366.2Q126 -389.6 98.6 -431.2Q71.3 -472.7 71.3 -525.4Q71.3 -615.2 128.9 -668Q186.5 -720.7 280.8 -720.7Q374.5 -720.7 432.4 -668Q490.2 -615.2 490.2 -525.4ZM416.5 -193.8L416.5 -193.8Q416.5 -253.4 378.7 -291Q340.8 -328.6 279.8 -328.6Q218.8 -328.6 181.9 -291.5Q145 -254.4 145 -193.8Q145 -133.3 180.9 -98.6Q216.8 -64 280.8 -64Q344.2 -64 380.4 -98.9Q416.5 -133.8 416.5 -193.8ZM280.8 -646.5L280.8 -646.5Q227.5 -646.5 194.6 -613.5Q161.6 -580.6 161.6 -523.9Q161.6 -469.7 194.1 -436.3Q226.6 -402.8 280.8 -402.8Q335 -402.8 367.4 -436.3Q399.9 -469.7 399.9 -523.9Q399.9 -578.1 366.2 -612.3Q332.5 -646.5 280.8 -646.5Z'],
      '9': [561.5, 'M405.3 -312.5L405.3 -312.5Q377 -278.8 337.6 -258.3Q298.3 -237.8 251.5 -237.8Q189.9 -237.8 144.3 -268.1Q98.6 -298.3 73.7 -353.3Q48.8 -408.2 48.8 -474.6Q48.8 -545.9 75.9 -603Q103 -660.2 152.8 -690.4Q202.6 -720.7 269 -720.7Q374.5 -720.7 435.3 -641.8Q496.1 -563 496.1 -426.8L496.1 -400.4Q496.1 -192.9 414.1 -97.4Q332 -2 166.5 0.5L148.9 0.5L148.9 -75.7L168 -75.7Q279.8 -77.6 339.8 -134Q399.9 -190.4 405.3 -312.5ZM266.1 -312.5L266.1 -312.5Q311.5 -312.5 349.9 -340.3Q388.2 -368.2 405.8 -409.2L405.8 -445.3Q405.8 -534.2 367.2 -589.8Q328.6 -645.5 269.5 -645.5Q210 -645.5 173.8 -599.9Q137.7 -554.2 137.7 -479.5Q137.7 -406.7 172.6 -359.6Q207.5 -312.5 266.1 -312.5Z']
  } }
};

/* True for a catalogue dial part, which carries fixed printed artwork. A custom dial made
 * from a design is a quote part with its own brand, font and maker, so it stays live text. */
function dialUsesBakedNumerals(dl) {
  return !!dl && dl.quote !== true && !dl.maker && dl.font == null && dl.brand == null &&
    dl.id != null && !!dl.supplier;
}

/* One hour numeral as outline paths, centred on (x, y), in millimetres at the dial's print
 * size. `deg` turns it for a square dial; `squeeze` is the square dial's horizontal fit. A
 * square Roman hour is already a whole-dial outline, so it scales to the dial's size and
 * uses (x, y) as the small move that keeps it on its photo centre as the number size changes. */
function dialBakedNumeralSvg(value, kind, size, x, y, ink, deg, squeeze) {
  var art = DIAL_BAKED_ART[kind];
  if (!art) return '';
  if (kind === 'romanSquare') {
    var hourArt = art.hours[String(value == null ? '' : value)];
    var kSq = Number(size) / 1000;
    if (!hourArt || !(kSq > 0)) return '';
    var tfSq = 'scale(' + kSq.toFixed(4) + ')';
    if (Number(x) || Number(y)) {
      tfSq = 'translate(' + Number(x).toFixed(2) + ' ' + Number(y).toFixed(2) + ') ' + tfSq;
    }
    return '<g transform="' + tfSq + '" fill="' + ink + '">' +
      '<path fill-rule="evenodd" d="' + hourArt.d + '"/></g>';
  }
  var str = String(value == null ? '' : value);
  var glyphs = art.glyphs;
  var total = 0, i, g;
  var track = Number(art.tracking) || 0;
  for (i = 0; i < str.length; i++) {
    g = glyphs[str.charAt(i)];
    if (!g) return '';
    total += g[0] + (i ? track : 0);
  }
  var k = Number(size) / 1000;
  if (!(k > 0)) return '';
  var tf = 'translate(' + Number(x).toFixed(2) + ' ' + Number(y).toFixed(2) + ')';
  if (deg != null && deg) tf += ' rotate(' + deg + ')';
  if (squeeze && squeeze !== 1) tf += ' scale(' + squeeze + ' 1)';
  tf += ' scale(' + k.toFixed(4) + ') translate(0 ' + (art.height / 2) + ')';
  var cur = -total / 2, paths = '';
  for (i = 0; i < str.length; i++) {
    g = glyphs[str.charAt(i)];
    paths += '<path transform="translate(' + cur.toFixed(1) + ' 0)" d="' + g[1] + '"/>';
    cur += g[0] + track;
  }
  var weight = art.weight ? ' stroke="' + ink + '" stroke-width="' + art.weight + '" stroke-linejoin="round"' : '';
  return '<g transform="' + tf + '" fill="' + ink + '"' + weight + '>' + paths + '</g>';
}

var DIAL_ROMAN_HOURS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
/* Watch dials often print the four as watchmaker's IIII instead of IV. A dial row that
 * carries `romanFour: 'IIII'` gets it at 4 o'clock; the rest keep the standard IV. */
function dialRomanHour(dl, i) {
  return i === 4 && dl && dl.romanFour ? String(dl.romanFour) : DIAL_ROMAN_HOURS[i];
}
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
  if (st && st.hours && !st.hours[i]) return null;
  var deg = i * 30;
  var mScale = dialMarkerScale(dl);
  var mSpread = dialMarkerSpread(dl);
  var r3 = dialRound3;
  /* Custom marker artwork replaces the marker at every visible marker hour, whatever the
   * index style is set to (None included). Numeral slots and the California triangle keep
   * their drawn shape. */
  var slotKind = st && st.slots ? st.slots[i] : null;
  if (dialMarkerArt(dl) && slotKind !== 'roman' && slotKind !== 'arabic' &&
      kind !== 'roman' && kind !== 'arabic' && kind !== 'triangle') {
    return dialMarkerArtShape(dl, i, rim, kind, deg, mScale, mSpread);
  }
  if (!kind || kind === 'none') return null;
  function rotated(pts) {
    return pts.map(function (pt) { return dialRotatePoint(pt[0], pt[1], deg); });
  }
  if (kind === 'dots') {
    var cy = r3(-(rim - 2.4) + mSpread);
    var p = dialRotatePoint(0, cy, deg);
    var dotR = r3(0.62 * mScale);
    return { kind: 'dots', shape: 'circle', deg: deg,
      circle: { x: p.x, y: p.y, r: dotR },
      dot: { cy: cy, r: dotR, lumeR: r3(0.32 * mScale) } };
  }
  if (kind === 'triangle') {
    var tipY = r3(-(rim - 1.4) + mSpread);
    var baseY = r3(tipY + 1.8 * mScale);
    var triW = r3(1.5 * mScale);
    var tri = [[0, tipY], [-triW, baseY], [triW, baseY]];
    var lumeTip = r3(-(rim - 1.9) + mSpread);
    var lumeBase = r3(lumeTip + 1.0 * mScale);
    var lumeW = r3(0.85 * mScale);
    var triLume = [[0, lumeTip], [-lumeW, lumeBase], [lumeW, lumeBase]];
    return { kind: 'triangle', shape: 'poly', deg: deg,
      points: rotated(tri), triangle: { points: tri, lume: triLume } };
  }
  if (kind === 'roman' || kind === 'arabic') {
    var ang = deg * Math.PI / 180;
    var square = dialShapeOf(dl) === 'square';
    if (square && kind === 'roman') {
      /* A square Roman dial uses the fixed artwork traced from the reference dial photo:
       * one whole-hour outline per position, with watchmaker's four (IIII). The number size
       * scales each numeral around its own photo centre, so its placement does not move. */
      var sqRef = DIAL_BAKED_ART.romanSquare;
      var sqText = i === 4 ? 'IIII' : DIAL_ROMAN_HOURS[i];
      var sqItem = sqRef.hours[sqText];
      if (sqItem) {
        var sqDia = Number(dl && dl.dia) || rim * 2 / 0.9;
        var sqArtDia = sqDia * DIAL_SQUARE_ROMAN_SCALE;
        var sqScale = dialNumScale(dl) / sqRef.refScale;
        var sqSize = sqArtDia * sqScale;
        var sqK = sqSize / 1000;
        var sqDialK = sqArtDia / 1000;
        var sqAx = (sqItem.box[0] + sqItem.box[2]) / 2;
        var sqAy = (sqItem.box[1] + sqItem.box[3]) / 2;
        var sqTx = sqDialK * sqAx * (1 - sqScale) - sqDialK * sqAx * mSpread / (sqDia / 2);
        var sqTy = sqDialK * sqAy * (1 - sqScale) - sqDialK * sqAy * mSpread / (sqDia / 2);
        return { kind: kind, shape: 'box', deg: deg,
          text: { value: sqText, x: sqTx, y: sqTy, size: sqSize,
            baked: true, art: 'romanSquare' },
          box: { left: sqItem.box[0] * sqK + sqTx, right: sqItem.box[2] * sqK + sqTx,
            top: sqItem.box[1] * sqK + sqTy, bottom: sqItem.box[3] * sqK + sqTy } };
      }
    }
    var cx, cyNum, fs;
    if (square) {
      /* A round dial sets its numerals upright. A square dial sets them in the outer band,
       * three to a side, each turned to face out from the centre, inside the rim minute
       * track: the 12 o'clock numbers clear the track ticks at 100% and touch it after an
       * enlargement, where the layout check speaks. */
      var half = (Number(dl && dl.dia) || 0) / 2 || rim / 0.9;
      var edge = half * 0.74;
      var row = half * 0.44;
      var spot = [
        [0, -edge], [row, -edge], [edge, -row], [edge, 0],
        [edge, row], [row, edge], [0, edge], [-row, edge],
        [-edge, row], [-edge, 0], [-edge, -row], [-row, -edge]
      ][i];
      cx = spot[0] * (1 - mSpread / half);
      cyNum = spot[1] * (1 - mSpread / half);
      fs = Math.round(3.3 * dialNumScale(dl) * 100) / 100;
    } else {
      cx = Math.sin(ang) * (rim - 3.1 - mSpread);
      cyNum = -Math.cos(ang) * (rim - 3.1 - mSpread);
      fs = Math.round((i % 3 === 0 ? 3.3 : 2.9) * dialNumScale(dl) * 100) / 100;
    }
    var text = kind === 'roman' ? dialRomanHour(dl, i) : DIAL_ARABIC_HOURS[i];
    var squeeze = 1;
    var w = dialTextWidth(text, fs, 0), h = fs * 0.78;
    var box;
    if (square) {
      var ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
      var hx = (w * ca + h * sa) / 2, hy = (w * sa + h * ca) / 2;
      box = { left: cx - hx, right: cx + hx, top: cyNum - hy, bottom: cyNum + hy };
    } else {
      box = { left: cx - w / 2, right: cx + w / 2, top: cyNum - h / 2, bottom: cyNum + h / 2 };
    }
    return { kind: kind, shape: 'box', deg: square ? deg : null,
      text: { value: text, x: cx, y: cyNum, size: fs,
        face: null,
        weight: null, squeeze: squeeze,
        baked: dialUsesBakedNumerals(dl), art: null }, box: box };
  }
  var applied = kind === 'applied' || (kind === 'baton' && st.base === 'applied');
  var bw = r3((applied && dl && dl.batonWidth != null ? Number(dl.batonWidth) : (applied ? 1.05 : 0.7)) * mScale);
  var len = r3((applied && dl && dl.batonLength != null ? Number(dl.batonLength) : (applied ? 2.6 : 2.0)) * mScale);
  var batonInset = applied && dl && dl.batonInset != null ? Number(dl.batonInset) : 1.5;
  var baseY = r3(-(rim - batonInset) + mSpread);
  var double = applied && i === 0 && dl && dl.doubleBaton12 === true;
  var gap = dl && dl.batonGap != null ? Number(dl.batonGap) : 0.22;
  var rect = [[-bw / 2, baseY - len], [bw / 2, baseY - len], [bw / 2, baseY], [-bw / 2, baseY]];
  return { kind: kind, shape: 'poly', deg: deg,
    points: rotated(rect), baton: { w: bw, len: len, baseY: baseY, applied: applied, double: double, gap: gap } };
}

function dialIndexShape(dl, i, rim, st) {
  if (i === dialDateSlot(dl) || i === dialExtraWindowSlot(dl)) return null;
  st = st || dialMarkerStyle(dl);
  return dialIndexShapeKind(dl, i, rim, st.slots[i] || st.base, st);
}

function dialIndexBaseShape(dl, i, rim, st) {
  if (i === dialDateSlot(dl) || i === dialExtraWindowSlot(dl) || !dialIndexKeepsBase(dl, st, i)) return null;
  return dialIndexShapeKind(dl, i, rim, st.base, st);
}

function dialIndexPointsAttr(pts) {
  return pts.map(function (pt) { return pt[0] + ',' + pt[1]; }).join(' ');
}

function dialHourLabel(i) {
  return i === 0 ? '12' : String(i);
}

function dialHoursText(rows) {
  var names = rows.map(dialHourLabel);
  return names.length === 1 ? names[0]
    : names.length === 2 ? names[0] + ' and ' + names[1]
      : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

function dialMarkerGroupsLabel(dl) {
  return dialMarkerGroups(dl).map(function (g) {
    var kind = g.type === 'triangle' ? 'Triangle' : g.type === 'applied' ? 'Applied baton'
      : g.type === 'printed' ? 'Printed baton' : 'Printed dot';
    var colour = g.metal ? ' (' + labelOf(DIAL_METALS, g.metal) + ')' : '';
    return kind + colour + (g.hours.length ? ' at ' + dialHoursText(g.hours) : ' at no hours');
  }).join('; ');
}

function dialDecorationOneLabel(d) {
  var colour = d.metal ? labelOf(DIAL_METALS, d.metal) + ' (' + d.metal.toUpperCase() + ')' : 'print ink';
  if (d.kind === 'ring') {
    return 'Ring Ø' + d.dia.toFixed(1) + ' mm · ' + d.thickness.toFixed(2) + ' mm thick · ' + colour;
  }
  if (dialDecorationIsScale(d.kind)) {
    var name = labelOf(DIAL_DECORATION_TYPES, d.kind);
    name = d.kind === 'telemeter' ? 'Telemeter scale (km)' : name + ' scale';
    return name + ' · Ø' + d.dia.toFixed(1) + ' mm · ' + d.thickness.toFixed(2) + ' mm thick · ' + colour;
  }
  var a = Math.round(d.angle) % 360;
  var where = a === 0 ? '12 o\'clock' : a === 90 ? '3 o\'clock' : a === 180 ? '6 o\'clock'
    : a === 270 ? '9 o\'clock' : a + '°';
  return 'Line ' + d.len.toFixed(1) + ' mm · ' + d.thickness.toFixed(2) + ' mm thick · ' +
    d.dist.toFixed(1) + ' mm from centre, ' + where + ' · ' + colour;
}

function dialDecorationsLabel(dl) {
  return dialDecorations(dl).map(dialDecorationOneLabel).join('; ');
}

/* A marker box against another box, a circle or a shape, for the markers and their checks. */
function dialMarkerHitsBox(marker, box) {
  if (marker.shape === 'circle') return dialCircleHitsBox(marker.circle.x, marker.circle.y, marker.circle.r, box);
  if (marker.shape === 'box') return dialBoxesOverlap(marker.box, box);
  return dialConvexPolyBox(marker.points, box);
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

/* Custom marker artwork: an uploaded SVG or raster image fitted into the marker's radial
 * box, turned with its hour (default) or kept upright. The box is a polygon so the register
 * and layout checks measure the same shape the artwork draws. */
function dialMarkerArtShape(dl, i, rim, kind, deg, mScale, mSpread) {
  var a = dialMarkerArt(dl);
  if (!a) return null;
  var turn = dialMarkerArtTurn(dl);
  var maxLen = 2.6 * mScale;
  var maxW = 2.2 * mScale;
  var w = Number(a.w) > 0 ? Number(a.w) : 1;
  var h = Number(a.h) > 0 ? Number(a.h) : 1;
  var ratio = h / w;
  var ih = maxLen;
  var iw = ih / ratio;
  if (iw > maxW) { iw = maxW; ih = iw * ratio; }
  var baseY = -(rim - 1.5) + mSpread;
  var localCy = baseY - maxLen / 2;
  var p = dialRotatePoint(0, localCy, deg);
  var local = [[-iw / 2, localCy - ih / 2], [iw / 2, localCy - ih / 2],
    [iw / 2, localCy + ih / 2], [-iw / 2, localCy + ih / 2]];
  var pts = local.map(function (pt) { return dialRotatePoint(pt[0], pt[1], deg); });
  return { kind: 'markerart', shape: 'poly', deg: deg, points: pts,
    art: { data: a.data, w: iw, h: ih, x: turn ? 0 : p.x, y: turn ? localCy : p.y, turn: turn } };
}

function dialIndexMarkerSvg(marker, dl, accent, ink, lume) {
  if (marker.kind === 'markerart' && marker.art) {
    var ma = marker.art;
    var img = '<image x="' + (Number(ma.x) - ma.w / 2).toFixed(2) + '" y="' +
      (Number(ma.y) - ma.h / 2).toFixed(2) + '" width="' + ma.w.toFixed(2) + '" height="' + ma.h.toFixed(2) +
      '" preserveAspectRatio="xMidYMid meet" href="' + dialEsc(ma.data) + '" xlink:href="' +
      dialEsc(ma.data) + '" data-marker-art="1"/>';
    return ma.turn ? '<g transform="rotate(' + marker.deg + ')">' + img + '</g>' : img;
  }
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
    var raised = dialProductionMethod(dl, 'numerals') === 'applied';
    var fill = raised ? dialArtPaint(dl) : ink;
    var out = '';
    if (marker.text.baked) {
      var baked = dialBakedNumeralSvg(marker.text.value, marker.text.art || marker.kind, marker.text.size,
        marker.text.x, marker.text.y, fill, marker.deg, marker.text.squeeze);
      if (baked) out = baked;
    }
    if (!out) {
      var tx = marker.text.x.toFixed(2), ty = marker.text.y.toFixed(2);
      var face = marker.text.face || (marker.kind === 'roman' ? 'Georgia, Times, serif' : dialFontFamily(dl.font));
      if (marker.text.squeeze && marker.text.squeeze !== 1 && marker.deg != null) {
        out = '<text x="0" y="0" transform="translate(' + tx + ' ' + ty + ') rotate(' + marker.deg +
          ') scale(' + marker.text.squeeze + ' 1)" text-anchor="middle" dominant-baseline="middle" font-size="' +
          marker.text.size + '" font-family="' + face + '" font-weight="' + (marker.text.weight || 'normal') +
          '" fill="' + fill + '">' + marker.text.value + '</text>';
      } else {
        var turn = marker.deg != null ? ' transform="rotate(' + marker.deg + ' ' + tx + ' ' + ty + ')"' : '';
        out = '<text x="' + tx + '" y="' + ty + '"' + turn + ' text-anchor="middle" dominant-baseline="middle" font-size="' +
          marker.text.size + '" font-family="' + face + '" fill="' + fill + '">' +
          marker.text.value + '</text>';
      }
    }
    return raised ? '<g data-raised-art="1" data-raised-finish="' + dialArtFinish(dl) + '">' + out + '</g>' : out;
  }
  var b = marker.baton;
  var polish = b.applied && dl && dl.batonPolished;
  var fill = polish ? 'url(#dialBatonSilver)' : (b.applied ? dialIndexPaint(dl, accent) : ink);
  var stroke = b.applied && dl && dl.batonOutline ? ' stroke="#0b0e12" stroke-opacity=".6" stroke-width=".12"' : '';
  function batonBar(bx, ww) {
    var lw = Math.max(0.1, ww - 0.44);
    var lh = Math.max(0.2, b.len - 0.9);
    var out = '<rect x="' + (bx - ww / 2) + '" y="' + (b.baseY - b.len) + '" width="' + ww + '" height="' + b.len + '" rx="' + (b.applied && dl && dl.batonRound ? dialRound3(ww * 0.48) : 0.14) + '" fill="' + fill + '"' +
      (b.applied ? ' data-raised-index="1" data-raised-finish="' + dialIndexFinish(dl) + '"' : '') + stroke + '/>';
    if (b.applied && lume) {
      out += '<rect x="' + dialRound3(bx - lw / 2) + '" y="' + dialRound3(b.baseY - b.len + (b.len - lh) / 2) + '" width="' + lw + '" height="' + lh + '" fill="' + lume + '" opacity=".9"/>';
    }
    return out;
  }
  if (b.double) {
    var off = (b.w + (b.gap != null ? b.gap : 0.22)) / 2;
    return '<g transform="rotate(' + marker.deg + ')">' + batonBar(-off, b.w) + batonBar(off, b.w) + '</g>';
  }
  return '<g transform="rotate(' + marker.deg + ')">' + batonBar(0, b.w) + '</g>';
}

/* One extra marker group at one hour: the same geometry as a base marker, with the group's
 * own type. Registers still hide it, and the date window keeps its hour clear. */
function dialGroupMarker(dl, i, group, rim) {
  if (i === dialDateSlot(dl) || i === dialExtraWindowSlot(dl)) return null;
  var st = { base: group.type === 'applied' ? 'applied' : 'printed', slots: [],
    hours: dialVisibleHours({}) };
  var marker = dialIndexShapeKind(dl, i, rim, group.type, st);
  if (!marker || dialMarkerHitsRegisters(dl, marker, null)) return null;
  return marker;
}

function dialMarkerGroupsSvg(dl, rr, lume) {
  var groups = dialMarkerGroups(dl);
  if (!groups.length) return '';
  var rim = dialIndexRim(dl, rr);
  var accent = dl.accent;
  var ink = dialPrintInk(dl);
  var s = '';
  groups.forEach(function (g) {
    g.hours.forEach(function (i) {
      var marker = dialGroupMarker(dl, i, g, rim);
      if (marker) {
        s += dialIndexMarkerSvg(marker, dl, g.metal || accent, g.metal || ink, lume);
      }
    });
  });
  return s;
}

/* True when the face draws at least one applied marker: an applied baton, a kept base baton
 * under numerals, or an applied baton group. Only these add height above the dial face. */
function dialHasAppliedMarkers(dl) {
  var rim = dialIndexRim(dl);
  var st = dialMarkerStyle(dl);
  var hidden = dialIndexHidden(dl);
  for (var i = 0; i < 12; i++) {
    if (i === dialDateSlot(dl) || i === dialExtraWindowSlot(dl) || hidden[i] || !st.hours[i]) continue;
    var baseShape = dialIndexBaseShape(dl, i, rim, st);
    if (st.base === 'applied' && baseShape && !dialMarkerHitsRegisters(dl, baseShape, null)) return true;
    var kind = st.slots[i] || st.base;
    var marker = dialIndexShape(dl, i, rim, st);
    if (!marker || dialMarkerHitsRegisters(dl, marker, null)) continue;
    if (kind === 'applied' || (kind === 'baton' && st.base === 'applied')) return true;
  }
  var groups = dialMarkerGroups(dl);
  for (var gi = 0; gi < groups.length; gi++) {
    if (groups[gi].type !== 'applied') continue;
    for (var hi = 0; hi < groups[gi].hours.length; hi++) {
      if (dialGroupMarker(dl, groups[gi].hours[hi], groups[gi], rim)) return true;
    }
  }
  return false;
}

function dialIndexHeightSpec(part) {
  if (!part || part.indexHeight == null) return 'Not recorded';
  if (!dialHasAppliedMarkers(part)) return 'Not applicable — no applied markers drawn';
  return dialIndexHeight(part).toFixed(2) + ' mm above the dial — subtracted from hand clearance';
}

/* Namoki Khaki Field White: all dial marks in one kit. Minute ticks and patina triangles sit
 * on the outer track; large black numerals mark 12 and 2 to 10; upright black bars stand at
 * 1 and 11; small upright numerals 13 to 24 form the inner 24-hour ring. */
function dialKhakiMarkersSvg(dl) {
  var ink = dialPrintInk(dl);
  var lume = dl.khakiLume || '#bf9b84';
  var edge = '#5a4636';
  var face = "'Arial Rounded MT Bold', 'Nunito', 'Segoe UI', sans-serif";
  var s = '';
  var i;
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    s += '<g transform="rotate(' + (i * 6) + ')"><line x1="0" y1="-12.35" x2="0" y2="-11.1" stroke="' +
      ink + '" stroke-width=".30" stroke-linecap="round"/></g>';
  }
  for (i = 0; i < 12; i++) {
    s += '<g transform="rotate(' + (i * 30) + ')" data-khaki-triangle="' + i + '">' +
      '<polygon points="-0.82,-13.25 0.82,-13.25 0,-11.8" fill="' + lume + '" stroke="' + edge +
      '" stroke-width=".10" stroke-linejoin="round"/></g>';
  }
  function bar(x) {
    return '<rect x="' + (x - 0.28).toFixed(2) + '" y="-9.80" width=".56" height="2.65" rx=".28" fill="' +
      ink + '"/>';
  }
  s += bar(5.23) + bar(-5.46) + bar(-4.28);
  var big = { 0: '12', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10' };
  Object.keys(big).forEach(function (h) {
    var a = h * 30 * Math.PI / 180;
    var x = Math.sin(a) * 9.8, y = -Math.cos(a) * 9.8;
    s += '<text x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" text-anchor="middle" dominant-baseline="central" font-family="' +
      face + '" font-weight="700" font-size="3.75" stroke="' + ink + '" stroke-width=".04" fill="' + ink + '">' + big[h] + '</text>';
  });
  for (i = 13; i <= 24; i++) {
    var b = (i - 24) * 30 * Math.PI / 180;
    var x2 = Math.sin(b) * 7.05, y2 = -Math.cos(b) * 7.05;
    s += '<text x="' + x2.toFixed(2) + '" y="' + y2.toFixed(2) + '" text-anchor="middle" dominant-baseline="central" font-family="' +
      face + '" font-weight="700" font-size="1.9" stroke="' + ink + '" stroke-width=".02" fill="' + ink + '">' + i + '</text>';
  }
  /* Namoki mark above the centre hole: a diagonal capsule with a dot each side. */
  s += '<g data-khaki="namoki" fill="' + ink + '">' +
    '<line x1="-0.35" y1="-4.78" x2="0.55" y2="-3.42" stroke="' + ink + '" stroke-width=".42" stroke-linecap="round"/>' +
    '<circle cx="0.72" cy="-4.68" r=".21"/>' +
    '<circle cx="-0.52" cy="-3.52" r=".21"/></g>';
  return s;
}

/* AliExpress brown Yacht-Master dial: 48 cream minute ticks, a cream lume triangle at 12
 * (point inward), batons at 6 and 9, round lume dots at the other hours, each edged in gold. */
function dialGiltMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var lume = dl.giltLume || '#f3ecda';
  var gold = '#c9a45c';
  var ink = dialPrintInk(dl);
  var s = '';
  var i;
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    s += '<g transform="rotate(' + (i * 6) + ')"><line x1="0" y1="' + (-13.55 * k).toFixed(2) + '" x2="0" y2="' +
      (-12.55 * k).toFixed(2) + '" stroke="' + ink + '" stroke-width="' + (0.2 * k).toFixed(2) +
      '" stroke-linecap="round" stroke-opacity=".9"/></g>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
    var a = h * 30 * Math.PI / 180;
    var x = Math.sin(a) * 11.15 * k, y = -Math.cos(a) * 11.15 * k;
    s += '<g data-gilt-dot="' + h + '"><circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' +
      (1.12 * k).toFixed(2) + '" fill="' + lume + '" stroke="' + gold + '" stroke-width="' + (0.18 * k).toFixed(2) + '"/></g>';
  });
  [6, 9].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-gilt-baton="' + h + '"><rect x="' + (-0.95 * k).toFixed(2) +
      '" y="' + (-11.8 * k).toFixed(2) + '" width="' + (1.9 * k).toFixed(2) + '" height="' + (3.65 * k).toFixed(2) +
      '" rx="' + (0.18 * k).toFixed(2) + '" fill="' + lume + '" stroke="' + gold + '" stroke-width="' + (0.18 * k).toFixed(2) + '"/></g>';
  });
  s += '<polygon data-gilt-triangle="12" points="' + (-1.72 * k).toFixed(2) + ',' + (-12.4 * k).toFixed(2) + ' ' +
    (1.72 * k).toFixed(2) + ',' + (-12.4 * k).toFixed(2) + ' 0,' + (-8.85 * k).toFixed(2) + '" fill="' + lume +
    '" stroke="' + gold + '" stroke-width="' + (0.2 * k).toFixed(2) + '" stroke-linejoin="round"/>';
  return s;
}

/* Namoki Panda Chronograph dial, Date (d_panda, SKU 83004): silver sunburst face with a
 * soft two-lobe sheen, three black recessed registers at 3/6/9 with concentric grooves,
 * white outer print, tick rings (60 ticks at 9, 12 at 6, 24 at 3), white numerals (9:
 * 60/20/40, 6: 60/15/30/45, 3: 24/8/16) and open centre holes; applied polished silver
 * batons with a black centre stripe and a pale round lume pip at the outer end, triple
 * baton and two pips at 12; the Namoki slash mark under 12; white centre hole. The date
 * window at 4:30 is drawn in dialPandaNamokiDateSvg. */
function dialPandaNamokiMarkersSvg(dl, rr) {
  var k = rr / 14.75;
  var i;
  var s = '<defs>' +
    '<radialGradient id="npField" cx=".47" cy=".45" r=".62">' +
    '<stop offset="0" stop-color="#d7d9da"/><stop offset=".42" stop-color="#d2d4d6"/>' +
    '<stop offset=".82" stop-color="#ccced1"/><stop offset="1" stop-color="#c4c7c9"/>' +
    '</radialGradient>' +
    '<radialGradient id="npSheen" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#ffffff" stop-opacity=".2"/>' +
    '<stop offset=".6" stop-color="#ffffff" stop-opacity=".06"/>' +
    '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<linearGradient id="npSilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#9ca1a4"/><stop offset=".16" stop-color="#e9ebec"/>' +
    '<stop offset=".32" stop-color="#ffffff"/><stop offset=".48" stop-color="#cfd3d5"/>' +
    '<stop offset=".62" stop-color="#f3f4f5"/><stop offset=".82" stop-color="#bfc4c7"/>' +
    '<stop offset="1" stop-color="#8e9497"/></linearGradient>' +
    '<linearGradient id="npBlack" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#1e2124"/><stop offset=".3" stop-color="#090a0c"/>' +
    '<stop offset=".62" stop-color="#25292d"/><stop offset="1" stop-color="#08090a"/>' +
    '</linearGradient>' +
    '<radialGradient id="npSub" cx=".5" cy=".5" r=".55">' +
    '<stop offset="0" stop-color="#1e2023"/><stop offset=".7" stop-color="#15171a"/>' +
    '<stop offset="1" stop-color="#0c0e10"/></radialGradient>' +
    '<radialGradient id="npSubHole" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".78" stop-color="#f5f5f4"/>' +
    '<stop offset="1" stop-color="#d3d5d6"/></radialGradient>' +
    '<radialGradient id="npLume" cx=".42" cy=".38" r=".65">' +
    '<stop offset="0" stop-color="#f0f0ec"/><stop offset=".62" stop-color="#e0e1dc"/>' +
    '<stop offset="1" stop-color="#c6c8c4"/></radialGradient>' +
    '<radialGradient id="npHole" cx=".5" cy=".45" r=".55">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".72" stop-color="#f4f4f3"/>' +
    '<stop offset="1" stop-color="#d5d7d7"/></radialGradient>' +
    '<clipPath id="npClip"><circle r="' + (rr - 0.01).toFixed(2) + '"/></clipPath>' +
    '</defs>';
  /* Silver sunburst field: a radial gradient, 360 fine brushed rays and a soft sheen. */
  s += '<circle r="' + rr.toFixed(2) + '" fill="url(#npField)"/>';
  s += '<g clip-path="url(#npClip)" data-np="field">';
  for (i = 0; i < 480; i++) {
    s += '<line x1="0" y1="0" x2="0" y2="' + (-(rr * 1.03)).toFixed(2) + '" transform="rotate(' + (i * 0.75) +
      ')" stroke="' + (i % 2 ? '#ffffff' : '#5f666a') + '" stroke-opacity="' + (i % 2 ? '.065' : '.04') +
      '" stroke-width="' + (0.09 * k).toFixed(2) + '"/>';
  }
  s += '<ellipse cx="' + (-4.4 * k).toFixed(2) + '" cy="' + (-1.5 * k).toFixed(2) + '" rx="' +
    (12.6 * k).toFixed(2) + '" ry="' + (11.8 * k).toFixed(2) + '" fill="url(#npSheen)"/>';
  s += '</g>';
  /* Three recessed black registers. */
  function npSub(x, y, kind) {
    var R = 4.55;
    var g = '<g data-np-subdial="' + kind + '" transform="translate(' + (x * k).toFixed(2) + ',' +
      (y * k).toFixed(2) + ')">' +
      '<circle r="' + (R * k).toFixed(2) + '" fill="url(#npSub)" stroke="#0a0c0e" stroke-width="' +
      (0.14 * k).toFixed(2) + '"/>';
    for (var q = 1; q <= 22; q++) {
      var gr = R * (0.2 + q * 0.032);
      g += '<circle r="' + (gr * k).toFixed(2) + '" fill="none" stroke="' +
        (q % 4 === 0 ? '#3a3e42' : '#2a2d31') + '" stroke-opacity="' +
        (q % 4 === 0 ? '.42' : '.3') + '" stroke-width="' + (0.045 * k).toFixed(2) + '"/>';
    }
    g += '<circle r="' + ((R - 0.10) * k).toFixed(2) + '" fill="none" stroke="#e7eaec" stroke-width="' +
      (0.07 * k).toFixed(2) + '" stroke-opacity=".92"/>';
    var count = kind === 'min' ? 60 : kind === '24' ? 24 : 12;
    for (var t = 0; t < count; t++) {
      var deg = t * 360 / count;
      var major = Math.abs(deg % 90) < 0.01;
      var rOut = R - 0.19, rIn = major ? R - 1.10 : R - 0.84;
      g += '<line x1="0" y1="' + (-rOut * k).toFixed(2) + '" x2="0" y2="' + (-rIn * k).toFixed(2) +
        '" transform="rotate(' + deg + ')" stroke="#e6e9eb" stroke-width="' +
        ((major ? 0.16 : 0.115) * k).toFixed(2) + '" stroke-linecap="round" stroke-opacity=".95"/>';
    }
    var labels = kind === 'min' ? [[0, '60'], [120, '20'], [240, '40']]
      : kind === '24' ? [[0, '24'], [120, '8'], [240, '16']]
      : [[0, '60'], [90, '15'], [180, '30'], [270, '45']];
    labels.forEach(function (l) {
      var a = l[0] * Math.PI / 180, rl = 2.60;
      g += '<text x="' + (Math.sin(a) * rl * k).toFixed(2) + '" y="' +
        (-Math.cos(a) * rl * k).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
        (1.03 * k).toFixed(2) + '" fill="#e8eaeb">' + l[1] + '</text>';
    });
    g += '<circle r="' + (0.86 * k).toFixed(2) + '" fill="url(#npSubHole)" stroke="#7f8488" ' +
      'stroke-opacity=".55" stroke-width="' + (0.06 * k).toFixed(2) + '"/></g>';
    return g;
  }
  s += npSub(-7.50, 0, 'min');
  s += npSub(0, 7.50, 'sec');
  s += npSub(7.50, 0, '24');
  /* Applied polished baton with a black centre stripe. */
  function npBaton(cx, rOut, rIn, w, sw) {
    var x = (cx - w / 2) * k, y = -rOut * k, ww = w * k, hh = (rOut - rIn) * k;
    return '<rect x="' + (x + 0.05 * k).toFixed(2) + '" y="' + (y + 0.06 * k).toFixed(2) + '" width="' +
      ww.toFixed(2) + '" height="' + hh.toFixed(2) + '" rx="' + (0.07 * k).toFixed(2) +
      '" fill="#000" opacity=".2"/>' +
      '<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + ww.toFixed(2) + '" height="' +
      hh.toFixed(2) + '" rx="' + (0.07 * k).toFixed(2) + '" fill="url(#npSilver)" stroke="#787e82" stroke-width="' +
      (0.08 * k).toFixed(2) + '"/>' +
      '<rect x="' + (x + 0.09 * k).toFixed(2) + '" y="' + (y + 0.09 * k).toFixed(2) + '" width="' +
      (ww - 0.18 * k).toFixed(2) + '" height="' + (hh - 0.18 * k).toFixed(2) + '" rx="' +
      (0.04 * k).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="' +
      (0.06 * k).toFixed(2) + '"/>' +
      '<rect x="' + ((cx - sw / 2) * k).toFixed(2) + '" y="' + (-(rOut - 0.24) * k).toFixed(2) + '" width="' +
      (sw * k).toFixed(2) + '" height="' + ((rOut - rIn - 0.48) * k).toFixed(2) + '" rx="' +
      (0.03 * k).toFixed(2) + '" fill="url(#npBlack)"/>';
  }
  function npPip(x, y) {
    return '<g transform="translate(' + (x * k).toFixed(2) + ',' + (y * k).toFixed(2) + ')">' +
      '<circle cx="' + (0.05 * k).toFixed(2) + '" cy="' + (0.08 * k).toFixed(2) + '" r="' +
      (0.42 * k).toFixed(2) + '" fill="#000" opacity=".16"/>' +
      '<circle r="' + (0.42 * k).toFixed(2) + '" fill="url(#npLume)" stroke="#b9bbb9" stroke-width="' +
      (0.055 * k).toFixed(2) + '"/></g>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (hr) {
    s += '<g transform="rotate(' + (hr * 30) + ')" data-np-marker="' + hr + '">' +
      npBaton(0, 13.29, 10.39, 0.92, 0.37) + npPip(0, -13.72) + '</g>';
  });
  s += '<g data-np-marker="12">' +
    npBaton(-0.94, 13.29, 10.42, 0.74, 0.34) + npBaton(0, 13.29, 10.42, 0.74, 0.34) +
    npBaton(0.94, 13.29, 10.42, 0.74, 0.34) + npPip(-0.62, -13.68) + npPip(0.62, -13.68) + '</g>';
  /* Namoki slash mark under 12: backslash through two dots. */
  s += '<g data-np="logo" transform="translate(' + (0.12 * k).toFixed(2) + ',' + (-6.67 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.68 * k).toFixed(2) + '" y1="' + (-0.75 * k).toFixed(2) + '" x2="' +
    (0.68 * k).toFixed(2) + '" y2="' + (0.75 * k).toFixed(2) + '" stroke="#1b1e21" stroke-width="' +
    (0.48 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.68 * k).toFixed(2) + '" cy="' + (-0.57 * k).toFixed(2) + '" r="' +
    (0.30 * k).toFixed(2) + '" fill="#1b1e21"/>' +
    '<circle cx="' + (-0.59 * k).toFixed(2) + '" cy="' + (0.55 * k).toFixed(2) + '" r="' +
    (0.30 * k).toFixed(2) + '" fill="#1b1e21"/></g>';
  s += '<circle data-np="hole" r="' + (1.05 * k).toFixed(2) + '" fill="url(#npHole)" stroke="#a9adaf" ' +
    'stroke-width="' + (0.09 * k).toFixed(2) + '"/>';
  return s;
}

/* The Namoki Panda date window sits at 4:30 (0.565 of the radius out, long side on the 4:30
 * radial line): a wide bevelled silver frame around a bright open aperture. */
function dialPandaNamokiDateSvg(dl, rr) {
  var k = rr / 14.75;
  var d4 = dl && dl.date430 && typeof dl.date430 === 'object' ? dl.date430 : {};
  var r = Number(d4.r) > 0 ? Number(d4.r) : 0.565;
  var w = Number(d4.w) > 0 ? Number(d4.w) : 2.75;
  var h = Number(d4.h) > 0 ? Number(d4.h) : 1.95;
  var fw = d4.fw != null && isFinite(Number(d4.fw)) && Number(d4.fw) >= 0 ? Number(d4.fw) : 0.28;
  var fill = dialInkHex(d4.fill) || '#f3f4f4';
  var cx = rr * r, cy = rr * r, W = w * k, H = h * k, FW = fw * k;
  var s = '<defs><linearGradient id="npDateBezel" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#f4f5f6"/><stop offset=".22" stop-color="#e3e6e8"/>' +
    '<stop offset=".5" stop-color="#d3d6d9"/><stop offset=".78" stop-color="#bec3c6"/>' +
    '<stop offset="1" stop-color="#a7adb0"/></linearGradient></defs>' +
    '<g data-date="430" data-date-look="open" transform="rotate(45 ' + cx.toFixed(2) + ' ' +
    cy.toFixed(2) + ')">';
  s += '<rect x="' + (cx - W / 2 - FW + 0.10 * k).toFixed(2) + '" y="' +
    (cy - H / 2 - FW + 0.14 * k).toFixed(2) + '" width="' + (W + 2 * FW).toFixed(2) + '" height="' +
    (H + 2 * FW).toFixed(2) + '" rx="' + (0.24 * k).toFixed(2) + '" fill="#000" opacity=".22"/>';
  if (FW > 0) {
    s += '<rect x="' + (cx - W / 2 - FW).toFixed(2) + '" y="' + (cy - H / 2 - FW).toFixed(2) +
      '" width="' + (W + 2 * FW).toFixed(2) + '" height="' + (H + 2 * FW).toFixed(2) + '" rx="' +
      (0.24 * k).toFixed(2) + '" fill="url(#npDateBezel)" stroke="#73787c" stroke-width="' +
      (0.1 * k).toFixed(2) + '"/>';
    s += '<rect x="' + (cx - W / 2 - FW + 0.10 * k).toFixed(2) + '" y="' +
      (cy - H / 2 - FW + 0.10 * k).toFixed(2) + '" width="' + (W + 2 * FW - 0.20 * k).toFixed(2) +
      '" height="' + (H + 2 * FW - 0.20 * k).toFixed(2) + '" rx="' + (0.16 * k).toFixed(2) +
      '" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width="' + (0.075 * k).toFixed(2) + '"/>';
  }
  s += '<rect x="' + (cx - W / 2).toFixed(2) + '" y="' + (cy - H / 2).toFixed(2) + '" width="' +
    W.toFixed(2) + '" height="' + H.toFixed(2) + '" rx="' + (0.12 * k).toFixed(2) + '" fill="' + fill +
    '" stroke="#262a2d" stroke-width="' + (0.15 * k).toFixed(2) + '"/>';
  s += '<rect x="' + (cx - W / 2 + 0.24 * k).toFixed(2) + '" y="' + (cy - H / 2 + 0.24 * k).toFixed(2) +
    '" width="' + (W - 0.48 * k).toFixed(2) + '" height="' + (H - 0.48 * k).toFixed(2) + '" rx="' +
    (0.05 * k).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="' +
    (0.05 * k).toFixed(2) + '"/>';
  s += '</g>';
  return s;
}

/* Reverse-panda VK63 chrono dial (d_revpanda): black face, 1/5-second white tick track
 * (60 long ticks with four short ticks between), lume-filled silver batons at every hour
 * except 3, 6 and 9 (square lume markers there), three brushed white-ring registers on
 * black centres at 3, 6 and 9 with black numerals and 30-degree ticks, dark centre hole,
 * red SPORTS print below centre and white JAPAN / MOV'T print near 6. */
function dialRevPandaMarkersSvg(dl, rr) {
  var k = rr / 14.5;
  var ink = dl.ink || '#eef1f2';
  var s = '<defs>' +
    '<linearGradient id="rpSilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#62696c"/><stop offset=".18" stop-color="#cfd4d5"/>' +
    '<stop offset=".42" stop-color="#f4f5f4"/><stop offset=".62" stop-color="#8b9295"/>' +
    '<stop offset=".84" stop-color="#c0c6c7"/><stop offset="1" stop-color="#585f63"/></linearGradient>' +
    '<linearGradient id="rpSubRing" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#fafbf9"/><stop offset=".25" stop-color="#c3c9ca"/>' +
    '<stop offset=".5" stop-color="#f2f3f1"/><stop offset=".75" stop-color="#aeb4b6"/>' +
    '<stop offset="1" stop-color="#f6f7f5"/></linearGradient></defs>';
  var n;
  for (n = 0; n < 300; n++) {
    var major = n % 5 === 0;
    s += '<g transform="rotate(' + (n * 1.2).toFixed(1) + ')" data-rp-tick="' + n + '"><line x1="0" y1="' +
      (-13.72 * k).toFixed(2) + '" x2="0" y2="' + ((major ? -12.86 : -13.24) * k).toFixed(2) +
      '" stroke="' + ink + '" stroke-width="' + ((major ? 0.16 : 0.095) * k).toFixed(2) +
      '" stroke-linecap="round"/></g>';
  }
  function rpBaton() {
    return '<polygon points="' + (-0.3 * k).toFixed(2) + ',' + (-12.5 * k).toFixed(2) + ' ' +
      (-0.22 * k).toFixed(2) + ',' + (-12.58 * k).toFixed(2) + ' ' + (0.22 * k).toFixed(2) + ',' +
      (-12.58 * k).toFixed(2) + ' ' + (0.3 * k).toFixed(2) + ',' + (-12.5 * k).toFixed(2) + ' ' +
      (0.44 * k).toFixed(2) + ',' + (-12.3 * k).toFixed(2) + ' ' + (0.44 * k).toFixed(2) + ',' +
      (-9.44 * k).toFixed(2) + ' 0,' + (-8.94 * k).toFixed(2) + ' ' + (-0.44 * k).toFixed(2) + ',' +
      (-9.44 * k).toFixed(2) + ' ' + (-0.44 * k).toFixed(2) + ',' + (-12.3 * k).toFixed(2) +
      '" fill="url(#rpSilver)" stroke="#101517" stroke-width="' + (0.1 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + (-0.18 * k).toFixed(2) + ',' + (-12.26 * k).toFixed(2) + ' ' +
      (-0.12 * k).toFixed(2) + ',' + (-12.35 * k).toFixed(2) + ' ' + (0.12 * k).toFixed(2) + ',' +
      (-12.35 * k).toFixed(2) + ' ' + (0.18 * k).toFixed(2) + ',' + (-12.26 * k).toFixed(2) + ' ' +
      (0.28 * k).toFixed(2) + ',' + (-12.12 * k).toFixed(2) + ' ' + (0.28 * k).toFixed(2) + ',' +
      (-9.6 * k).toFixed(2) + ' 0,' + (-9.28 * k).toFixed(2) + ' ' + (-0.28 * k).toFixed(2) + ',' +
      (-9.6 * k).toFixed(2) + ' ' + (-0.28 * k).toFixed(2) + ',' + (-12.12 * k).toFixed(2) +
      '" fill="#d5e0e3" stroke="#788286" stroke-width="' + (0.05 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
      '<line x1="' + (-0.36 * k).toFixed(2) + '" y1="' + (-12.18 * k).toFixed(2) + '" x2="' +
      (-0.36 * k).toFixed(2) + '" y2="' + (-9.62 * k).toFixed(2) + '" stroke="#ffffff" stroke-opacity=".7" stroke-width="' +
      (0.07 * k).toFixed(2) + '" stroke-linecap="round"/>';
  }
  [0, 30, 60, 120, 150, 210, 240, 300, 330].forEach(function (deg) {
    var hr = deg === 0 ? 12 : deg / 30;
    s += '<g transform="rotate(' + deg + ')" data-rp-baton="' + hr + '">' + rpBaton() + '</g>';
  });
  [90, 180, 270].forEach(function (deg) {
    s += '<g transform="rotate(' + deg + ')" data-rp-square="' + (deg / 30) + '">' +
      '<rect x="' + (-0.49 * k).toFixed(2) + '" y="' + (-12.58 * k).toFixed(2) + '" width="' +
      (0.98 * k).toFixed(2) + '" height="' + (1.1 * k).toFixed(2) + '" rx="' + (0.1 * k).toFixed(2) +
      '" fill="url(#rpSilver)" stroke="#101517" stroke-width="' + (0.1 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.33 * k).toFixed(2) + '" y="' + (-12.42 * k).toFixed(2) + '" width="' +
      (0.66 * k).toFixed(2) + '" height="' + (0.78 * k).toFixed(2) + '" rx="' + (0.06 * k).toFixed(2) +
      '" fill="#d5e0e3" stroke="#788286" stroke-width="' + (0.05 * k).toFixed(2) + '"/></g>';
  });
  function rpSubdial(x, y, labels, ring) {
    var g = '<g data-rp-subdial="' + ring + '" transform="translate(' + (x * k).toFixed(2) + ',' + (y * k).toFixed(2) + ')">' +
      '<circle r="' + (4.24 * k).toFixed(2) + '" fill="url(#rpSubRing)" stroke="#14191b" stroke-width="' + (0.18 * k).toFixed(2) + '"/>' +
      '<circle r="' + (4.06 * k).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width="' + (0.07 * k).toFixed(2) + '"/>' +
      '<circle r="' + (2.82 * k).toFixed(2) + '" fill="#090b0e" stroke="#232829" stroke-width="' + (0.12 * k).toFixed(2) + '"/>';
    for (var q = 0; q < 12; q++) {
      var lab = labels[String(q)];
      if (lab) {
        var lx = 0, ly = -3.66, rot = 0;
        if (ring === '24h') {
          if (q === 3) { lx = 3.66; ly = 0; rot = 90; }
          else if (q === 6) { lx = 0; ly = 3.66; rot = 0; }
          else if (q === 9) { lx = -3.66; ly = 0; rot = -90; }
        } else if (q === 4) { lx = 3.17; ly = 1.83; rot = 120; }
        else if (q === 8) { lx = -3.17; ly = 1.83; rot = 240; }
        g += '<g transform="translate(' + (lx * k).toFixed(2) + ',' + (ly * k).toFixed(2) + ') rotate(' + rot +
          ')" data-rp-subnum="' + lab + '"><text x="0" y="0" text-anchor="middle" dominant-baseline="middle" ' +
          'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + (0.99 * k).toFixed(2) +
          '" letter-spacing="' + (-0.02 * k).toFixed(2) + '" fill="#22282a">' + lab + '</text></g>';
      } else {
        g += '<g transform="rotate(' + (q * 30) + ')"><line x1="0" y1="' + (-3.98 * k).toFixed(2) +
          '" x2="0" y2="' + (-2.94 * k).toFixed(2) + '" stroke="#24282a" stroke-width="' + (0.12 * k).toFixed(2) +
          '" stroke-linecap="round"/></g>';
      }
    }
    g += '<circle r="' + (0.36 * k).toFixed(2) + '" fill="#c8cdce" stroke="#2c3133" stroke-width="' + (0.1 * k).toFixed(2) + '"/>' +
      '<circle r="' + (0.17 * k).toFixed(2) + '" fill="#6c7273"/>' +
      '<circle cx="0" cy="' + (-0.46 * k).toFixed(2) + '" r="' + (0.06 * k).toFixed(2) + '" fill="#8b9192"/></g>';
    return g;
  }
  s += rpSubdial(-7.22, 0, { '0': '60', '4': '20', '8': '40' }, 'min');
  s += rpSubdial(0, 7.22, { '0': '60', '4': '20', '8': '40' }, 'min');
  s += rpSubdial(7.22, 0, { '0': '24', '3': '6', '6': '12', '9': '18' }, '24h');
  s += '<g data-rp-hole="centre"><circle r="' + (1.02 * k).toFixed(2) + '" fill="#4e5352" stroke="#232829" stroke-width="' + (0.08 * k).toFixed(2) + '"/>';
  var speck = [[-0.42, -0.28, 0.16], [0.3, -0.44, 0.12], [0.52, 0.12, 0.15], [-0.16, 0.4, 0.13],
    [-0.56, 0.26, 0.1], [0.18, 0.56, 0.11], [0.46, -0.22, 0.09], [-0.28, -0.56, 0.1]];
  speck.forEach(function (d) {
    s += '<circle cx="' + (d[0] * k).toFixed(2) + '" cy="' + (d[1] * k).toFixed(2) + '" r="' +
      (d[2] * k).toFixed(2) + '" fill="#8a908f" opacity=".55"/>';
  });
  s += '</g>';
  s += '<text data-rp-text="SPORTS" x="0" y="' + (2.6 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
    'font-weight="700" font-style="italic" font-size="' + (0.84 * k).toFixed(2) + '" letter-spacing="' +
    (0.06 * k).toFixed(2) + '" fill="#9a3937">SPORTS</text>';
  s += '<text data-rp-text="JAPAN" x="' + (-3.1 * k).toFixed(2) + '" y="' + (11.72 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
    'font-weight="700" font-size="' + (0.68 * k).toFixed(2) + '" letter-spacing="' + (0.08 * k).toFixed(2) +
    '" fill="' + ink + '">JAPAN</text>';
  s += '<text data-rp-text="MOVT" x="' + (2.85 * k).toFixed(2) + '" y="' + (11.72 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
    'font-weight="700" font-size="' + (0.68 * k).toFixed(2) + '" letter-spacing="' + (0.08 * k).toFixed(2) +
    '" fill="' + ink + '">MOV\'T</text>';
  return s;
}

/* Weezmods radial brushed dials (d_weez_gold_radial, d_weez_silver_daydate): plain
 * concentric-brushed metal face with fine rings, a soft two-lobe sheen, and the open date
 * (or wide day-date) aperture at 3 with no frame and no numeral. */
function dialWeezRadialMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var gold = dl.id === 'd_weez_gold_radial';
  var hi = gold ? '#fff1cc' : '#ffffff';
  var dk = gold ? '#4f3f1c' : '#2a2830';
  var vMax = gold ? '.58' : '.36';
  var vMid = gold ? '.3' : '.18';
  var holeTop = gold ? '#cfc8b3' : '#d4d7dc';
  var holeMid = gold ? '#fbfaf6' : '#ffffff';
  var ringHi = gold ? '.075' : '.062';
  var ringDk = gold ? '.06' : '.05';
  var s = '<defs>' +
    '<linearGradient id="cbWzV" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + dk + '" stop-opacity="' + vMax + '"/>' +
    '<stop offset=".17" stop-color="' + dk + '" stop-opacity="' + vMid + '"/>' +
    '<stop offset=".42" stop-color="' + dk + '" stop-opacity="0"/>' +
    '<stop offset=".58" stop-color="' + dk + '" stop-opacity="0"/>' +
    '<stop offset=".83" stop-color="' + dk + '" stop-opacity="' + vMid + '"/>' +
    '<stop offset="1" stop-color="' + dk + '" stop-opacity="' + vMax + '"/></linearGradient>' +
    '<radialGradient id="cbWzL" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="' + hi + '" stop-opacity=".34"/>' +
    '<stop offset=".55" stop-color="' + hi + '" stop-opacity=".13"/>' +
    '<stop offset="1" stop-color="' + hi + '" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="cbWzR" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="' + hi + '" stop-opacity=".38"/>' +
    '<stop offset=".55" stop-color="' + hi + '" stop-opacity=".14"/>' +
    '<stop offset="1" stop-color="' + hi + '" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="cbWzHole" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="' + holeTop + '"/><stop offset=".3" stop-color="' + holeMid + '"/>' +
    '<stop offset="1" stop-color="' + holeMid + '"/></linearGradient>' +
    '<radialGradient id="cbWzD" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="' + dk + '" stop-opacity=".66"/>' +
    '<stop offset=".45" stop-color="' + dk + '" stop-opacity=".34"/>' +
    '<stop offset="1" stop-color="' + dk + '" stop-opacity="0"/></radialGradient>' +
    '</defs>';
  var i;
  /* Two-lobe sheen and dark top/bottom edges. */
  s += '<ellipse cx="' + (-6.4 * k).toFixed(2) + '" cy="0" rx="' + (11.5 * k).toFixed(2) + '" ry="' +
    (11.2 * k).toFixed(2) + '" fill="url(#cbWzL)"/>';
  s += '<ellipse cx="' + (8.4 * k).toFixed(2) + '" cy="0" rx="' + (9.6 * k).toFixed(2) + '" ry="' +
    (9.4 * k).toFixed(2) + '" fill="url(#cbWzR)"/>';
  /* Fine concentric brushing rings. */
  s += '<g data-cbweez="rings" fill="none">';
  for (i = 0; i < 116; i++) {
    var r = 0.55 + i * 0.119;
    s += '<circle r="' + (r * k).toFixed(2) + '" stroke="' + (i % 2 ? hi : dk) +
      '" stroke-opacity="' + (i % 2 ? ringHi : ringDk) + '" stroke-width="' + (0.065 * k).toFixed(2) + '"/>';
  }
  s += '</g>';
  /* Subtle radial fan streaks around the centre. */
  s += '<g data-cbweez="rays">';
  for (i = 0; i < 48; i++) {
    s += '<line x1="0" y1="' + (-1.1 * k).toFixed(2) + '" x2="0" y2="' + (-14.1 * k).toFixed(2) +
      '" transform="rotate(' + (i * 7.5) + ')" stroke="' + (i % 2 ? hi : dk) + '" stroke-opacity="' +
      (i % 2 ? '.04' : '.035') + '" stroke-width="' + (0.1 * k).toFixed(2) + '"/>';
  }
  s += '</g>';
  s += '<rect x="' + (-rr).toFixed(2) + '" y="' + (-rr).toFixed(2) + '" width="' + (2 * rr).toFixed(2) +
    '" height="' + (2 * rr).toFixed(2) + '" fill="url(#cbWzV)"/>';
  if (!gold) {
    s += '<ellipse cx="0" cy="' + (-12.6 * k).toFixed(2) + '" rx="' + (8.2 * k).toFixed(2) + '" ry="' +
      (5.8 * k).toFixed(2) + '" fill="url(#cbWzD)"/>';
    s += '<ellipse cx="0" cy="' + (12.6 * k).toFixed(2) + '" rx="' + (8.2 * k).toFixed(2) + '" ry="' +
      (5.8 * k).toFixed(2) + '" fill="url(#cbWzD)"/>';
  }
  /* Open aperture at 3. */
  if (dl.date === 'daydate3') {
    var dayW = 6.6, dayH = 2.15, dayCx = 8.2;
    s += '<g data-cbweez="aperture" data-date-look="open">' +
      '<rect x="' + ((dayCx - dayW / 2) * k).toFixed(2) + '" y="' + (-dayH / 2 * k).toFixed(2) + '" width="' +
      (dayW * k).toFixed(2) + '" height="' + (dayH * k).toFixed(2) + '" rx="' + (0.18 * k).toFixed(2) +
      '" fill="url(#cbWzHole)" stroke="' + dk + '" stroke-opacity=".42" stroke-width="' + (0.11 * k).toFixed(2) + '"/>' +
      '<rect x="' + ((dayCx - dayW / 2 + 0.09) * k).toFixed(2) + '" y="' + (-(dayH / 2 - 0.09) * k).toFixed(2) + '" width="' +
      ((dayW - 0.18) * k).toFixed(2) + '" height="' + ((dayH - 0.18) * k).toFixed(2) + '" rx="' + (0.1 * k).toFixed(2) +
      '" fill="none" stroke="' + dk + '" stroke-opacity=".16" stroke-width="' + (0.06 * k).toFixed(2) + '"/></g>';
  } else {
    var aW = 3.15, aH = 2.05, aCx = 10.2;
    s += '<g data-cbweez="aperture" data-date-look="open">' +
      '<rect x="' + ((aCx - aW / 2) * k).toFixed(2) + '" y="' + (-aH / 2 * k).toFixed(2) + '" width="' +
      (aW * k).toFixed(2) + '" height="' + (aH * k).toFixed(2) + '" rx="' + (0.1 * k).toFixed(2) +
      '" fill="url(#cbWzHole)" stroke="' + dk + '" stroke-opacity=".42" stroke-width="' + (0.11 * k).toFixed(2) + '"/>' +
      '<rect x="' + ((aCx - aW / 2 + 0.09) * k).toFixed(2) + '" y="' + (-(aH / 2 - 0.09) * k).toFixed(2) + '" width="' +
      ((aW - 0.18) * k).toFixed(2) + '" height="' + ((aH - 0.18) * k).toFixed(2) + '" rx="' + (0.06 * k).toFixed(2) +
      '" fill="none" stroke="' + dk + '" stroke-opacity=".16" stroke-width="' + (0.06 * k).toFixed(2) + '"/></g>';
  }
  return s;
}

/* Seiko 7N42 white dial (d_white_mat): white matte face with concentric wavy guilloche,
 * 60 black minute dots, 11 glossy black capsule markers in silver frames (all hours but 3),
 * SEIKO / QUARTZ at 12, an open rounded date window at 3, curved MOV'T JAPAN 7N42-7261 R 2
 * along the bottom rim and the tiny T mark at 3. */
function dialWhiteMatMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#1f2225';
  var s = '<defs>' +
    '<linearGradient id="cbWmFrame" x1="0" y1="0" x2="0.4" y2="1">' +
    '<stop offset="0" stop-color="#d6d4cc"/><stop offset=".28" stop-color="#96938a"/>' +
    '<stop offset=".55" stop-color="#706d64"/><stop offset=".8" stop-color="#b5b2a8"/>' +
    '<stop offset="1" stop-color="#5f5d55"/></linearGradient>' +
    '<linearGradient id="cbWmBlack" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#25282b"/><stop offset=".35" stop-color="#101214"/>' +
    '<stop offset=".75" stop-color="#050607"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>' +
    '<linearGradient id="cbWmDate" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#d9d9d5"/><stop offset=".18" stop-color="#f7f6f3"/>' +
    '<stop offset="1" stop-color="#fcfbf8"/></linearGradient>' +
    '</defs>';
  /* Concentric wavy guilloche rings inside the marker ring. */
  var ri, a;
  s += '<g data-cbwhite="guilloche" fill="none" stroke="#c9cbca" stroke-width="' +
    (0.095 * k).toFixed(2) + '" stroke-opacity=".42">';
  for (ri = 0; ri < 32; ri++) {
    var rad = 1.9 + ri * 0.3;
    var dpath = '';
    for (a = 0; a <= 360; a += 5) {
      var wa = a * Math.PI / 180;
      var wr = rad + 0.11 * Math.sin(wa * 24 + rad * 1.7);
      var px = Math.sin(wa) * wr * k, py = -Math.cos(wa) * wr * k;
      dpath += (a === 0 ? 'M' : 'L') + px.toFixed(2) + ',' + py.toFixed(2) + ' ';
    }
    s += '<path d="' + dpath + 'Z"/>';
  }
  s += '</g>';
  /* 60 black minute dots at 13.05 mm. */
  s += '<g data-cbwhite="dots">';
  for (ri = 0; ri < 60; ri++) {
    var da = ri * 6 * Math.PI / 180;
    s += '<circle cx="' + (Math.sin(da) * 13.05 * k).toFixed(2) + '" cy="' +
      (-Math.cos(da) * 13.05 * k).toFixed(2) + '" r="' + (0.15 * k).toFixed(2) + '" fill="#1b1d20"/>';
  }
  s += '</g>';
  /* Glossy black capsule markers with metal frames at every hour except 3. */
  [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (hr) {
    s += '<g transform="rotate(' + (hr * 30) + ')" data-cbwhite-marker="' + (hr === 0 ? 12 : hr) + '">' +
      '<rect x="' + (-0.75 * k).toFixed(2) + '" y="' + (-12.89 * k).toFixed(2) + '" width="' +
      (1.5 * k).toFixed(2) + '" height="' + (3.48 * k).toFixed(2) + '" rx="' + (0.75 * k).toFixed(2) +
      '" fill="url(#cbWmFrame)" stroke="#44443f" stroke-width="' + (0.08 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.63 * k).toFixed(2) + '" y="' + (-12.76 * k).toFixed(2) + '" width="' +
      (1.26 * k).toFixed(2) + '" height="' + (3.22 * k).toFixed(2) + '" rx="' + (0.63 * k).toFixed(2) +
      '" fill="url(#cbWmBlack)" stroke="#050607" stroke-width="' + (0.06 * k).toFixed(2) + '"/>' +
      '<line x1="' + (-0.43 * k).toFixed(2) + '" y1="' + (-12.35 * k).toFixed(2) + '" x2="' +
      (-0.43 * k).toFixed(2) + '" y2="' + (-9.95 * k).toFixed(2) + '" stroke="#ffffff" stroke-opacity=".1" stroke-width="' +
      (0.07 * k).toFixed(2) + '" stroke-linecap="round"/></g>';
  });
  /* Open rounded date window at 3 mm. */
  var dcx = 11.685, dw = 3.2, dh = 2.5;
  s += '<g data-cbwhite="date">' +
    '<rect x="' + ((dcx - dw / 2) * k).toFixed(2) + '" y="' + (-dh / 2 * k).toFixed(2) + '" width="' +
    (dw * k).toFixed(2) + '" height="' + (dh * k).toFixed(2) + '" rx="' + (0.28 * k).toFixed(2) +
    '" fill="url(#cbWmDate)" stroke="#282a2c" stroke-width="' + (0.13 * k).toFixed(2) + '"/>' +
    '<rect x="' + ((dcx - dw / 2 + 0.16) * k).toFixed(2) + '" y="' + (-(dh / 2 - 0.16) * k).toFixed(2) + '" width="' +
    ((dw - 0.32) * k).toFixed(2) + '" height="' + ((dh - 0.32) * k).toFixed(2) + '" rx="' + (0.18 * k).toFixed(2) +
    '" fill="none" stroke="#bcbdb9" stroke-width="' + (0.08 * k).toFixed(2) + '"/></g>';
  /* SEIKO / QUARTZ. */
  s += '<text x="0" y="' + (-6.15 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-weight="700" font-size="' +
    (1.95 * k).toFixed(2) + '" textLength="' + (5.05 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="' +
    ink + '">SEIKO</text>';
  s += '<text x="0" y="' + (-4.78 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
    (1.34 * k).toFixed(2) + '" letter-spacing="' + (0.14 * k).toFixed(2) +
    '" textLength="' + (4.3 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">QUARTZ</text>';
  /* Curved bottom text along the rim, split into two arcs either side of 6. */
  function arcText(str, rMm, aFrom, aTo, size) {
    var out = '';
    for (var c = 0; c < str.length; c++) {
      var ang = aFrom + (aTo - aFrom) * (c / Math.max(1, str.length - 1));
      var th = ang * Math.PI / 180;
      var gx = Math.sin(th) * rMm * k, gy = -Math.cos(th) * rMm * k;
      var rot = ang - 180;
      out += '<text x="' + gx.toFixed(2) + '" y="' + gy.toFixed(2) + '" transform="rotate(' + rot.toFixed(2) +
        ' ' + gx.toFixed(2) + ' ' + gy.toFixed(2) + ')" text-anchor="middle" dominant-baseline="middle" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + (size * k).toFixed(2) +
        '" fill="' + ink + '">' + str.charAt(c) + '</text>';
    }
    return out;
  }
  s += '<g data-cbwhite="text6">' + arcText("MOV'T JAPAN", 13.5, 203.5, 185.5, 0.58) +
    arcText('7N42-7261 R 2', 13.5, 175.5, 154.8, 0.58) + '</g>';
  s += '<text x="' + (13.68 * k).toFixed(2) + '" y="' + (0.28 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Georgia, Times New Roman, serif" font-weight="700" font-size="' +
    (0.82 * k).toFixed(2) + '" fill="' + ink + '">T</text>';
  return s;
}

/* Dolmy 7750 dial (d_7750_silver): silver sunray face, printed tachymeter ring with dense
 * ticks and standard values (60 TACHYMETRE 500 ... 120 ... 80 ... 60), blue applied rectangular
 * markers at 1/2/4/5/7/8/10/11, three silver registers at 12/6/9 with printed scales (30-min
 * at 12, small sec at 9, 12-hr at 6) and blue triangles, Dolmy script logo, CHRONOGRAPHE
 * and the wide double day-date window in its silver frame. */
function dialChrono7750MarkersSvg(dl, rr) {
  var k = rr / 15;
  var ink = dl.ink || '#15171a';
  var s = '<defs>' +
    '<linearGradient id="cb7750Blue" x1="0" y1="0" x2="0.35" y2="1">' +
    '<stop offset="0" stop-color="#2a5897"/><stop offset=".45" stop-color="#1a3f76"/>' +
    '<stop offset="1" stop-color="#0e2850"/></linearGradient>' +
    '<linearGradient id="cb7750Chrome" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".22" stop-color="#e2e5e7"/>' +
    '<stop offset=".5" stop-color="#aab1b6"/><stop offset=".74" stop-color="#f0f2f3"/>' +
    '<stop offset="1" stop-color="#8d959a"/></linearGradient>' +
    '<linearGradient id="cb7750Brass" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#64522f"/><stop offset=".2" stop-color="#b0955a"/>' +
    '<stop offset=".55" stop-color="#9d824f"/><stop offset=".85" stop-color="#bfa366"/>' +
    '<stop offset="1" stop-color="#75603a"/></linearGradient>' +
    '<radialGradient id="cb7750Sub" cx=".5" cy=".5" r=".56">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#e9edf2"/>' +
    '<stop offset="1" stop-color="#c9d0d8"/></radialGradient>' +
    '<radialGradient id="cb7750Plate" cx=".42" cy=".38" r=".68">' +
    '<stop offset="0" stop-color="#f7f8f6"/><stop offset=".55" stop-color="#e8e9e6"/>' +
    '<stop offset="1" stop-color="#d4d7d6"/></radialGradient>' +
    '<clipPath id="cb7750PlateClip"><ellipse cx="' + (8.2 * k).toFixed(2) + '" cy="0" rx="' +
    (4.35 * k).toFixed(2) + '" ry="' + (4.35 * k).toFixed(2) + '"/></clipPath>' +
    '</defs>';
  var i;
  /* Fine radial sunray brushing over the silver face. */
  for (i = 0; i < 180; i++) {
    s += '<line x1="0" y1="0" x2="0" y2="' + (-14.4 * k).toFixed(2) + '" transform="rotate(' +
      (i * 2) + ')" stroke="' + (i % 2 ? '#ffffff' : '#5c6670') + '" stroke-opacity="' +
      (i % 2 ? '.1' : '.05') + '" stroke-width="' + (0.12 * k).toFixed(2) + '"/>';
  }
  /* Tachymeter ring: outer and inner printed circles, dense ticks, standard values. */
  s += '<g data-cb7750="tach">';
  s += '<ellipse rx="' + (14.48 * k).toFixed(2) + '" ry="' + (14.48 * k).toFixed(2) +
    '" fill="none" stroke="' + ink + '" stroke-width="' + (0.075 * k).toFixed(2) + '" stroke-opacity=".88"/>';
  s += '<ellipse rx="' + (12.72 * k).toFixed(2) + '" ry="' + (12.72 * k).toFixed(2) +
    '" fill="none" stroke="' + ink + '" stroke-width="' + (0.075 * k).toFixed(2) + '" stroke-opacity=".88"/>';
  for (i = 0; i < 240; i++) {
    var tkIn = i % 12 === 0 ? 12.72 : (i % 4 === 0 ? 12.95 : 13.12);
    var tkW = i % 12 === 0 ? 0.095 : (i % 4 === 0 ? 0.075 : 0.06);
    s += '<line x1="0" y1="' + (-13.45 * k).toFixed(2) + '" x2="0" y2="' + (-tkIn * k).toFixed(2) +
      '" transform="rotate(' + (i * 1.5).toFixed(2) + ')" stroke="' + ink + '" stroke-width="' +
      (tkW * k).toFixed(2) + '" stroke-opacity=".82"/>';
  }
  var tachVals = [[500, 36], [400, 54], [300, 72], [240, 90], [200, 108], [180, 120],
    [170, 127.1], [160, 135], [150, 144], [140, 154.3], [130, 166.2], [120, 180],
    [110, 196.4], [100, 216], [90, 240], [80, 270], [75, 288], [70, 308.6], [65, 331.8], [60, 351]];
  tachVals.forEach(function (v) {
    s += '<g transform="rotate(' + v[1] + ')"><text y="' + (-13.98 * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="middle" font-family="Arial Narrow, Arial, Helvetica, sans-serif" ' +
      'font-weight="700" font-size="' + (1.0 * k).toFixed(2) + '" fill="' + ink + '">' + v[0] + '</text></g>';
  });
  var tachWord = 'TACHYMETRE';
  for (i = 0; i < tachWord.length; i++) {
    var wa = 4.2 + i * (26.4 / (tachWord.length - 1));
    s += '<g transform="rotate(' + wa.toFixed(2) + ')"><text y="' + (-13.98 * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
      'font-weight="700" font-size="' + (0.95 * k).toFixed(2) + '" fill="' + ink + '">' +
      tachWord.charAt(i) + '</text></g>';
  }
  s += '</g>';
  /* Applied blue rectangular markers at 1, 2, 4, 5, 7, 8, 10 and 11. */
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (hr) {
    s += '<g transform="rotate(' + (hr * 30) + ')" data-cb7750-marker="' + hr + '">' +
      '<rect x="' + (-0.43 * k).toFixed(2) + '" y="' + (-11.68 * k).toFixed(2) + '" width="' +
      (0.86 * k).toFixed(2) + '" height="' + (2.25 * k).toFixed(2) + '" rx="' + (0.25 * k).toFixed(2) +
      '" fill="url(#cb7750Blue)" stroke="#0a1c36" stroke-width="' + (0.08 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.31 * k).toFixed(2) + '" y="' + (-11.49 * k).toFixed(2) + '" width="' +
      (0.62 * k).toFixed(2) + '" height="' + (1.87 * k).toFixed(2) + '" rx="' + (0.18 * k).toFixed(2) +
      '" fill="none" stroke="#8fb3dc" stroke-opacity=".32" stroke-width="' + (0.07 * k).toFixed(2) + '"/></g>';
  });
  /* Raised round date plate with Dolmy, the wide double window and CHRONOGRAPHE. */
  s += '<ellipse cx="' + (8.2 * k).toFixed(2) + '" cy="0" rx="' + (4.35 * k).toFixed(2) + '" ry="' +
    (4.35 * k).toFixed(2) + '" fill="url(#cb7750Plate)" stroke="#a9adae" stroke-width="' +
    (0.07 * k).toFixed(2) + '"/>';
  s += '<g clip-path="url(#cb7750PlateClip)">';
  for (i = 0; i < 48; i++) {
    s += '<line x1="' + (8.2 * k).toFixed(2) + '" y1="0" x2="' + (8.2 * k).toFixed(2) + '" y2="' +
      (-4.4 * k).toFixed(2) + '" transform="rotate(' + (i * 7.5) + ' ' + (8.2 * k).toFixed(2) +
      ' 0)" stroke="#ffffff" stroke-opacity="' + (i % 2 ? '.22' : '.05') + '" stroke-width="' +
      (0.16 * k).toFixed(2) + '"/>';
  }
  s += '</g>';
  s += '<text x="' + (8.25 * k).toFixed(2) + '" y="' + (-1.86 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Brush Script MT, Segoe Script, cursive" font-style="italic" ' +
    'font-size="' + (2.72 * k).toFixed(2) + '" fill="#111316">Dolmy</text>';
  var dx0 = 4.25, dy0 = -1.55, dw0 = 8.0, dh0 = 3.1;
  s += '<rect x="' + (dx0 * k).toFixed(2) + '" y="' + (dy0 * k).toFixed(2) + '" width="' +
    (dw0 * k).toFixed(2) + '" height="' + (dh0 * k).toFixed(2) + '" rx="' + (0.13 * k).toFixed(2) +
    '" fill="url(#cb7750Chrome)" stroke="#202428" stroke-width="' + (0.1 * k).toFixed(2) + '"/>';
  s += '<rect x="' + (4.68 * k).toFixed(2) + '" y="' + (-1.07 * k).toFixed(2) + '" width="' +
    (7.14 * k).toFixed(2) + '" height="' + (2.14 * k).toFixed(2) + '" fill="#1d1914"/>';
  [[4.72, 3.28], [8.5, 3.28]].forEach(function (ap) {
    s += '<rect x="' + (ap[0] * k).toFixed(2) + '" y="' + (-1.03 * k).toFixed(2) + '" width="' +
      (ap[1] * k).toFixed(2) + '" height="' + (2.06 * k).toFixed(2) + '" fill="url(#cb7750Brass)" stroke="#0d0b08" stroke-width="' +
      (0.12 * k).toFixed(2) + '"/>';
    s += '<rect x="' + ((ap[0] + 0.12) * k).toFixed(2) + '" y="' + (-0.91 * k).toFixed(2) + '" width="' +
      ((ap[1] - 0.24) * k).toFixed(2) + '" height="' + (1.82 * k).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="' +
      (0.07 * k).toFixed(2) + '"/>';
  });
  s += '<rect x="' + (8.0 * k).toFixed(2) + '" y="' + (-1.09 * k).toFixed(2) + '" width="' +
    (0.5 * k).toFixed(2) + '" height="' + (2.18 * k).toFixed(2) + '" fill="url(#cb7750Chrome)" stroke="#1d2023" stroke-width="' +
    (0.07 * k).toFixed(2) + '"/>';
  s += '<text x="' + (8.25 * k).toFixed(2) + '" y="' + (2.62 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Arial Narrow, Arial, Helvetica, sans-serif" font-weight="700" ' +
    'font-size="' + (0.84 * k).toFixed(2) + '" letter-spacing="' + (0.15 * k).toFixed(2) +
    '" fill="#15171a">CHRONOGRAPHE</text>';
  /* Registers at 12, 9 and 6. Each main disc is a real circle at its own centre (so the
   * 7750 UI check reads them at 12, 6 and 9); every other round shape is an ellipse. */
  function reg(textR, cx, cy, kind) {
    var R = 4.45, g = '<g transform="translate(' + cx + ',' + cy + ')">';
    for (var q = 0; q < 60; q++) {
      g += '<line x1="0" y1="' + (0.55 * k).toFixed(2) + '" x2="0" y2="' + (4.3 * k).toFixed(2) +
        '" transform="rotate(' + (q * 6) + ')" stroke="#ffffff" stroke-opacity="' +
        (q % 2 ? '.18' : '.04') + '" stroke-width="' + (0.1 * k).toFixed(2) + '"/>';
    }
    g += '<ellipse rx="' + (4.37 * k).toFixed(2) + '" ry="' + (4.37 * k).toFixed(2) +
      '" fill="none" stroke="' + ink + '" stroke-width="' + (0.09 * k).toFixed(2) + '"/>';
    function tick(deg, short) {
      var y1 = -4.31 * k, y2 = -(short ? 3.58 : 3.14) * k;
      return '<line x1="0" y1="' + y1.toFixed(2) + '" x2="0" y2="' + y2.toFixed(2) +
        '" transform="rotate(' + deg + ')" stroke="' + ink + '" stroke-width="' +
        ((short ? 0.07 : 0.1) * k).toFixed(2) + '"/>';
    }
    if (kind === 'sec') {
      for (var q1 = 0; q1 < 60; q1++) g += tick(q1 * 6, q1 % 5 !== 0);
      [['60', 0, 2.75], ['20', 120, 2.75], ['40', 240, 2.75]].forEach(function (L) {
        var a = L[1] * Math.PI / 180;
        g += '<text x="' + (Math.sin(a) * L[2] * k).toFixed(2) + '" y="' + (-Math.cos(a) * L[2] * k).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
          (1.3 * k).toFixed(2) + '" fill="' + ink + '">' + L[0] + '</text>';
      });
    } else if (kind === 'min') {
      for (var q2 = 0; q2 < 30; q2++) g += tick(q2 * 12, q2 % 5 !== 0);
      [['30', 0, 2.98], ['10', 120, 2.72], ['20', 240, 2.72]].forEach(function (L2) {
        var a2 = L2[1] * Math.PI / 180;
        g += '<text x="' + (Math.sin(a2) * L2[2] * k).toFixed(2) + '" y="' + (-Math.cos(a2) * L2[2] * k).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
          (1.3 * k).toFixed(2) + '" fill="' + ink + '">' + L2[0] + '</text>';
      });
      g += '<polygon points="' + (-0.58 * k).toFixed(2) + ',' + (-2.38 * k).toFixed(2) + ' ' +
        (0.58 * k).toFixed(2) + ',' + (-2.38 * k).toFixed(2) + ' 0,' + (-1.16 * k).toFixed(2) +
        '" fill="url(#cb7750Blue)" stroke="#0b1d3a" stroke-width="' + (0.08 * k).toFixed(2) + '"/>';
    } else {
      for (var q3 = 0; q3 < 12; q3++) g += tick(q3 * 30, false);
      [['12', 0, 2.7], ['4', 120, 2.65], ['8', 240, 2.65]].forEach(function (L3) {
        var a3 = L3[1] * Math.PI / 180;
        g += '<text x="' + (Math.sin(a3) * L3[2] * k).toFixed(2) + '" y="' + (-Math.cos(a3) * L3[2] * k).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
          (1.32 * k).toFixed(2) + '" fill="' + ink + '">' + L3[0] + '</text>';
      });
      g += '<polygon points="' + (-0.58 * k).toFixed(2) + ',' + (2.38 * k).toFixed(2) + ' ' +
        (0.58 * k).toFixed(2) + ',' + (2.38 * k).toFixed(2) + ' 0,' + (1.16 * k).toFixed(2) +
        '" fill="url(#cb7750Blue)" stroke="#0b1d3a" stroke-width="' + (0.08 * k).toFixed(2) + '"/>';
    }
    g += '<circle r="' + (0.42 * k).toFixed(2) + '" fill="#3b332a" stroke="#eff1f2" stroke-width="' +
      (0.14 * k).toFixed(2) + '"/></g>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="url(#cb7750Sub)" stroke="#7c8288" stroke-width="' +
      (0.1 * k).toFixed(2) + '" data-cb7750-reg="' + kind + '"/>' + g;
  }
  reg('min', 0, -8, 'min');
  reg('sec', -8, 0, 'sec');
  reg('hr', 0, 8, 'hr');
  s += '<circle r="' + (1.05 * k).toFixed(2) + '" fill="#3d3428" stroke="#cfd3d5" stroke-width="' +
    (0.12 * k).toFixed(2) + '"/>';
  return s;
}

/* Blue sunray VK63 chrono dial (d_chrono_blue): bright blue sunray face, 60 white rim
 * ticks (longer every 5), applied silver-framed cream lume leaf batons at 12/1/2/4/5/7/8/10/11,
 * square lume markers at 3/6/9, and three registers at 3/6/9 with a bright outer ring, navy
 * chapter ring with white ticks and numerals, blue sunray centre disc and dark centre pin. */
function dialChronoBlueMarkersSvg(dl, rr) {
  var k = rr / 14.5;
  var ink = dl.ink || '#eef1f4';
  var i;
  var s = '<defs>' +
    '<linearGradient id="cbSilver" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#ffffff"/><stop offset=".32" stop-color="#eef2f4"/>' +
    '<stop offset=".55" stop-color="#ffffff"/><stop offset=".78" stop-color="#c9d1d7"/>' +
    '<stop offset="1" stop-color="#f8fafb"/></linearGradient>' +
    '<linearGradient id="cbLume" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#f2f3e8"/><stop offset=".55" stop-color="#e6e9d8"/>' +
    '<stop offset="1" stop-color="#d7dcc6"/></linearGradient>' +
    '<radialGradient id="cbChapter" cx=".5" cy=".5" r=".5">' +
    '<stop offset=".72" stop-color="#55649a"/><stop offset=".9" stop-color="#44548a"/>' +
    '<stop offset="1" stop-color="#364675"/></radialGradient>' +
    '<radialGradient id="cbDisc" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#4f9cf0"/><stop offset=".55" stop-color="#3482e4"/>' +
    '<stop offset="1" stop-color="#2868cc"/></radialGradient>' +
    '<clipPath id="cbRegClip"><circle cx="0" cy="0" r="' + (3.0 * k).toFixed(2) + '"/></clipPath>' +
    '</defs>';
  for (i = 0; i < 60; i++) {
    var major = i % 5 === 0;
    s += '<g transform="rotate(' + (i * 6) + ')" data-cb-tick="' + i + '"><line x1="0" y1="' +
      (-(major ? 14.05 : 13.95) * k).toFixed(2) + '" x2="0" y2="' +
      (-(major ? 12.95 : 13.45) * k).toFixed(2) + '" stroke="' + ink + '" stroke-width="' +
      ((major ? 0.14 : 0.1) * k).toFixed(2) + '" stroke-linecap="round" stroke-opacity=".9"/></g>';
  }
  function cbLeaf(yOut, yIn, w) {
    var mid = (yOut + yIn) / 2, h = (yIn - yOut) / 2, cx = w * 0.78;
    return 'M0,' + (-yOut * k).toFixed(2) +
      ' C' + (cx * 0.5 * k).toFixed(2) + ',' + (-(mid - h * 1.12) * k).toFixed(2) + ' ' +
      (cx * k).toFixed(2) + ',' + (-(mid - h * 0.7) * k).toFixed(2) + ' ' +
      (cx * k).toFixed(2) + ',' + (-mid * k).toFixed(2) +
      ' C' + (cx * k).toFixed(2) + ',' + (-(mid + h * 0.7) * k).toFixed(2) + ' ' +
      (cx * 0.5 * k).toFixed(2) + ',' + (-(mid + h * 1.12) * k).toFixed(2) + ' 0,' + (-yIn * k).toFixed(2) +
      ' C' + (-cx * 0.5 * k).toFixed(2) + ',' + (-(mid + h * 1.12) * k).toFixed(2) + ' ' +
      (-cx * k).toFixed(2) + ',' + (-(mid + h * 0.7) * k).toFixed(2) + ' ' +
      (-cx * k).toFixed(2) + ',' + (-mid * k).toFixed(2) +
      ' C' + (-cx * k).toFixed(2) + ',' + (-(mid - h * 0.7) * k).toFixed(2) + ' ' +
      (-cx * 0.5 * k).toFixed(2) + ',' + (-(mid - h * 1.12) * k).toFixed(2) + ' 0,' + (-yOut * k).toFixed(2) + ' Z';
  }
  [0, 30, 60, 120, 150, 210, 240, 300, 330].forEach(function (deg) {
    var hr = deg === 0 ? 12 : deg / 30;
    s += '<g transform="rotate(' + deg + ')" data-cb-baton="' + hr + '">' +
      '<path d="' + cbLeaf(13.62, 10.72, 1.28) + '" fill="url(#cbSilver)" stroke="#121922" stroke-width="' +
      (0.12 * k).toFixed(2) + '"/>' +
      '<path d="' + cbLeaf(13.28, 11.06, 0.84) + '" fill="url(#cbLume)" stroke="#8d9284" stroke-width="' +
      (0.06 * k).toFixed(2) + '"/></g>';
  });
  [90, 180, 270].forEach(function (deg) {
    s += '<g transform="rotate(' + deg + ')" data-cb-square="' + (deg / 30) + '">' +
      '<rect x="' + (-0.8 * k).toFixed(2) + '" y="' + (-14.05 * k).toFixed(2) + '" width="' +
      (1.6 * k).toFixed(2) + '" height="' + (1.6 * k).toFixed(2) + '" rx="' + (0.14 * k).toFixed(2) +
      '" fill="url(#cbSilver)" stroke="#121922" stroke-width="' + (0.12 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.54 * k).toFixed(2) + '" y="' + (-13.79 * k).toFixed(2) + '" width="' +
      (1.08 * k).toFixed(2) + '" height="' + (1.08 * k).toFixed(2) + '" rx="' + (0.07 * k).toFixed(2) +
      '" fill="url(#cbLume)" stroke="#8d9284" stroke-width="' + (0.06 * k).toFixed(2) + '"/></g>';
  });
  function cbReg(x, y, kind) {
    var R = 4.31 * k;
    var g = '<g data-cb-reg="' + kind + '" transform="translate(' + (x * k).toFixed(2) + ',' + (y * k).toFixed(2) + ')">' +
      '<circle r="' + (4.17 * k).toFixed(2) + '" fill="url(#cbChapter)" stroke="#1b2747" stroke-width="' + (0.08 * k).toFixed(2) + '"/>' +
      '<circle r="' + (3.0 * k).toFixed(2) + '" fill="url(#cbDisc)" stroke="#a4b6d6" stroke-width="' + (0.06 * k).toFixed(2) + '"/>';
    var rays = '';
    for (var q = 0; q < 36; q++) {
      rays += '<line x1="0" y1="' + (-0.32 * k).toFixed(2) + '" x2="0" y2="' + (-2.94 * k).toFixed(2) +
        '" transform="rotate(' + (q * 10) + ')" stroke="#8fc0ff" stroke-opacity=".12" stroke-width="' +
        (0.05 * k).toFixed(2) + '"/>';
    }
    g += '<g clip-path="url(#cbRegClip)">' + rays + '</g>';
    g += '<circle r="' + R.toFixed(2) + '" fill="none" stroke="url(#cbSilver)" stroke-width="' + (0.36 * k).toFixed(2) + '"/>';
    g += '<circle r="' + (4.49 * k).toFixed(2) + '" fill="none" stroke="#2a3a63" stroke-opacity=".55" stroke-width="' + (0.05 * k).toFixed(2) + '"/>';
    var q2, ang;
    if (kind === '24') {
      var labels24 = { 0: '24', 4: '8', 8: '16' };
      for (q2 = 0; q2 < 24; q2++) {
        if (q2 % 2 === 0 && labels24[q2 / 2]) continue;
        ang = q2 * 15;
        g += '<line x1="0" y1="' + (-3.12 * k).toFixed(2) + '" x2="0" y2="' + (-4.08 * k).toFixed(2) +
          '" transform="rotate(' + ang + ')" stroke="' + ink + '" stroke-width="' + (0.07 * k).toFixed(2) +
          '" stroke-linecap="round" stroke-opacity=".88"/>';
      }
      [0, 4, 8].forEach(function (idx) {
        var a = idx * 30 * Math.PI / 180, rl = 3.5 * k;
        g += '<text x="' + (Math.sin(a) * rl).toFixed(2) + '" y="' + (-Math.cos(a) * rl).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
          'font-weight="600" font-size="' + (0.9 * k).toFixed(2) + '" fill="' + ink + '" fill-opacity=".88">' + labels24[idx] + '</text>';
      });
    } else {
      var lab = kind === 'min' ? { 0: '60', 4: '20', 8: '40' }
        : { 0: '60', 3: '15', 6: '30', 9: '45' };
      for (q2 = 0; q2 < 12; q2++) {
        if (lab[q2]) continue;
        ang = q2 * 30;
        g += '<line x1="0" y1="' + (-3.12 * k).toFixed(2) + '" x2="0" y2="' + (-4.08 * k).toFixed(2) +
          '" transform="rotate(' + ang + ')" stroke="' + ink + '" stroke-width="' + (0.085 * k).toFixed(2) +
          '" stroke-linecap="round" stroke-opacity=".88"/>';
      }
      Object.keys(lab).forEach(function (key) {
        var a2 = Number(key) * 30 * Math.PI / 180, rl2 = 3.5 * k;
        g += '<text x="' + (Math.sin(a2) * rl2).toFixed(2) + '" y="' + (-Math.cos(a2) * rl2).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
          'font-weight="600" font-size="' + (0.92 * k).toFixed(2) + '" fill="' + ink + '" fill-opacity=".88">' + lab[key] + '</text>';
      });
    }
    g += '<circle r="' + (0.46 * k).toFixed(2) + '" fill="#172238" stroke="#3d4c6b" stroke-width="' + (0.07 * k).toFixed(2) + '"/></g>';
    return g;
  }
  s += cbReg(-8, 0, 'min');
  s += cbReg(8, 0, '24');
  s += cbReg(0, 8, 'sec');
  s += '<circle data-cb-hole="centre" r="' + (1.04 * k).toFixed(2) + '" fill="#6a6e70" stroke="#171c21" stroke-width="' + (0.1 * k).toFixed(2) + '"/>';
  return s;
}

/* SWISS-MADE-TIME 7750 black and blue dials (d_7750_black, d_7750_blue): matte black or
 * blue sunray face, applied faceted silver wedge markers at 1/2/4/5/7/8/10/11, white outer 1/5-second track (300 ticks,
 * longer every fifth) with 24-hour numerals 24/2/4/6/8/10/12/14/16/18/20/22 and a dot
 * at each odd hour; three registers at 12/9/6 with white printed scales (30-min
 * 30/5/10/15/20/25, 30 ticks; small seconds 60/15/30/45, 60 ticks; 12-hour 12/3/6/9,
 * 24 ticks) and grey openings; the wide open date window at 3; SWISS and MADE either
 * side of the 6 register; and the centre opening at the photos' measured Ø3.20 mm. Both rows
 * carry centreHole 3.20 because the eBay photos' openings are about 87 px of 805 px on the
 * black dial and 84 px of 777 px on the blue dial; that overrides the 7750 default cut of 2.00 mm,
 * and the slot is wider than the ETA hour wheel needs. */
function dialSwiss7750MarkersSvg(dl, rr) {
  var k = rr / 15;
  var ink = dialInkHex(dl.ink) || '#c8d6df';
  var i;
  function n(v) { return v.toFixed(2); }
  var s = '<defs>' +
    '<linearGradient id="sw7750BatonL" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#fbf8ec"/><stop offset=".55" stop-color="#f0ecde"/>' +
    '<stop offset="1" stop-color="#ddd7c5"/></linearGradient>' +
    '<linearGradient id="sw7750BatonR" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#cfc8b4"/><stop offset=".5" stop-color="#b3ab96"/>' +
    '<stop offset="1" stop-color="#8e8675"/></linearGradient>' +
    '<radialGradient id="sw7750Hole" cx=".42" cy=".38" r=".68">' +
    '<stop offset="0" stop-color="#8ba3b1"/><stop offset=".7" stop-color="#7a93a1"/>' +
    '<stop offset="1" stop-color="#657d8b"/></radialGradient>' +
    '<linearGradient id="sw7750Date" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#7792a2"/><stop offset="1" stop-color="#8fa9b8"/>' +
    '</linearGradient></defs>';
  function swReg(cx, cy, kind) {
    var conf = kind === 'min'
      ? { n: 30, step: 12, out: 4.57, shortIn: 4.30, longIn: 3.93, every: 5, lr: 3.12,
          labels: [[0, '30'], [60, '5'], [120, '10'], [180, '15'], [240, '20'], [300, '25']] }
      : kind === 'sec'
        ? { n: 60, step: 6, out: 4.27, shortIn: 3.95, longIn: 3.67, every: 5, lr: 2.97,
            labels: [[0, '60'], [90, '15'], [180, '30'], [270, '45']] }
        : { n: 24, step: 15, out: 4.57, shortIn: 4.27, longIn: 3.95, every: 6, lr: 3.17,
            labels: [[0, '12'], [90, '3'], [180, '6'], [270, '9']] };
    var g = '<g data-sw7750-reg="' + kind + '" transform="translate(' + n(cx * k) + ',' + n(cy * k) + ')">';
    for (var q = 1; q <= 13; q++) {
      g += '<circle r="' + n(q * 0.33 * k) + '" fill="none" stroke="#9db0ba" stroke-opacity=".045" stroke-width="' + n(0.06 * k) + '"/>';
    }
    for (var t = 0; t < conf.n; t++) {
      var long = t % conf.every === 0;
      g += '<line x1="0" y1="' + n(-conf.out * k) + '" x2="0" y2="' + n(-(long ? conf.longIn : conf.shortIn) * k) +
        '" transform="rotate(' + n(t * conf.step) + ')" stroke="' + ink + '" stroke-width="' +
        n((long ? 0.17 : 0.12) * k) + '" stroke-opacity=".95"/>';
    }
    conf.labels.forEach(function (l) {
      var a = l[0] * Math.PI / 180;
      g += '<text x="' + n(Math.sin(a) * conf.lr * k) + '" y="' + n(-Math.cos(a) * conf.lr * k) +
        '" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="' +
        n(1.10 * k) + '" fill="' + ink + '">' + l[1] + '</text>';
    });
    g += '<circle r="' + n(0.43 * k) + '" fill="url(#sw7750Hole)" stroke="#22303a" stroke-opacity=".65" stroke-width="' +
      n(0.08 * k) + '"/></g>';
    return g;
  }
  s += swReg(0, -8, 'min') + swReg(-8, 0, 'sec') + swReg(0, 8, 'hour');
  /* Outer 1/5-second track: 300 ticks, every fifth longer. */
  s += '<g data-sw7750="track">';
  for (i = 0; i < 300; i++) {
    var major = i % 5 === 0;
    s += '<line x1="0" y1="' + n(-13.43 * k) + '" x2="0" y2="' + n(-(major ? 12.86 : 12.98) * k) +
      '" transform="rotate(' + n(i * 1.2) + ')" stroke="' + ink + '" stroke-width="' +
      n((major ? 0.17 : 0.12) * k) + '" stroke-opacity=".94"/>';
  }
  s += '</g>';
  /* Odd-hour dots and 24-hour numerals, tops pointing to the rim. */
  for (i = 0; i < 12; i++) {
    var da = (15 + i * 30) * Math.PI / 180;
    s += '<circle cx="' + n(Math.sin(da) * 13.84 * k) + '" cy="' + n(-Math.cos(da) * 13.84 * k) +
      '" r="' + n(0.31 * k) + '" fill="' + ink + '" opacity=".95"/>';
  }
  for (i = 0; i < 12; i++) {
    var val = i === 0 ? '24' : String(i * 2);
    s += '<g transform="rotate(' + (i * 30) + ')" data-sw7750-hour="' + (i === 0 ? '24' : i * 2) + '">' +
      '<text x="0" y="' + n(-13.86 * k) + '" text-anchor="middle" dominant-baseline="central" ' +
      'font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="' + n(1.12 * k) +
      '" fill="' + ink + '">' + val + '</text></g>';
  }
  /* Wide open date window at 3. */
  var dw = dl && dl.dateWindow ? dl.dateWindow : {};
  var dwr = Number(dw.r) > 0 ? Number(dw.r) : 0.713;
  var dww = (Number(dw.w) > 0 ? Number(dw.w) : 2.90) * k;
  var dwh = (Number(dw.h) > 0 ? Number(dw.h) : 2.20) * k;
  var dwx = rr * dwr;
  s += '<g data-date="3" data-date-look="open" data-sw7750="date">' +
    '<rect x="' + n(dwx - dww / 2) + '" y="' + n(-dwh / 2) + '" width="' + n(dww) + '" height="' + n(dwh) +
    '" rx="' + n(0.10 * k) + '" fill="url(#sw7750Date)" stroke="#1a242b" stroke-width="' + n(0.14 * k) + '"/>' +
    '<rect x="' + n(dwx - dww / 2 + 0.10 * k) + '" y="' + n(-dwh / 2 + 0.10 * k) + '" width="' + n(dww - 0.20 * k) +
    '" height="' + n(dwh - 0.20 * k) + '" rx="' + n(0.06 * k) + '" fill="none" stroke="#ffffff" ' +
    'stroke-opacity=".10" stroke-width="' + n(0.06 * k) + '"/></g>';
  /* SWISS and MADE either side of the 6 register, tangent to the bottom arc. */
  function swWord(word, ang, rad, len) {
    var a = ang * Math.PI / 180;
    var x = Math.sin(a) * rad * k, y = -Math.cos(a) * rad * k;
    return '<text transform="rotate(' + n(ang - 180) + ' ' + n(x) + ' ' + n(y) + ')" x="' + n(x) + '" y="' + n(y) +
      '" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" ' +
      'font-weight="600" font-size="' + n(0.64 * k) + '" letter-spacing="' + n(0.035 * k) +
      '" textLength="' + n(len * k) + '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">' + word + '</text>';
  }
  s += '<g data-sw7750="swiss-made">' + swWord('SWISS', 203, 11.90, 2.00) +
    swWord('MADE', 155, 11.90, 1.45) + '</g>';
  /* Applied faceted silver wedge markers. */
  function swPts(arr) {
    return arr.map(function (p) { return n(p[0] * k) + ',' + n(p[1] * k); }).join(' ');
  }
  function swBaton(hr) {
    var g = '<g transform="rotate(' + (hr * 30) + ')" data-sw7750-marker="' + hr + '">';
    g += '<polygon points="' + swPts([[0, -12.55], [-0.42, -12.55], [-0.50, -12.42], [-0.04, -9.95], [0, -9.95]]) +
      '" fill="url(#sw7750BatonL)"/>';
    g += '<polygon points="' + swPts([[0, -12.55], [0.42, -12.55], [0.50, -12.42], [0.04, -9.95], [0, -9.95]]) +
      '" fill="url(#sw7750BatonR)"/>';
    g += '<polygon points="' + swPts([[-0.42, -12.55], [-0.50, -12.42], [-0.04, -9.95], [0.04, -9.95], [0.50, -12.42], [0.42, -12.55]]) +
      '" fill="none" stroke="#6a665a" stroke-opacity=".7" stroke-width="' + n(0.07 * k) + '" stroke-linejoin="round"/>';
    g += '<line x1="0" y1="' + n(-12.50 * k) + '" x2="0" y2="' + n(-10.02 * k) + '" stroke="#ffffff" ' +
      'stroke-opacity=".5" stroke-width="' + n(0.06 * k) + '"/>';
    g += '<line x1="' + n(-0.36 * k) + '" y1="' + n(-12.50 * k) + '" x2="' + n(0.36 * k) + '" y2="' + n(-12.50 * k) +
      '" stroke="#ffffff" stroke-opacity=".55" stroke-width="' + n(0.07 * k) + '"/></g>';
    return g;
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (hr) { s += swBaton(hr); });
  var centreHole = Number(dl && dl.centreHole);
  var holeR = isFinite(centreHole) && centreHole > 0 ? centreHole / 2 : 1.04;
  s += '<circle data-sw7750="hole" r="' + n(holeR * k) + '" fill="url(#sw7750Hole)" stroke="#1b252c" ' +
    'stroke-opacity=".6" stroke-width="' + n(0.09 * k) + '"/>';
  return s;
}

/* Namoki 1016 Explorer dial (d_exp_369): charcoal matte face, 60 white printed line ticks
 * at the rim, printed white batons at every hour except 3, 6, 9 and 12, a white inverted
 * triangle at 12, white printed 3, 6 and 9 numerals, white Namoki mark below the triangle,
 * AUTOMATIC and 660ft = 200m print above 6, and a white centre hole. */
function dialExplorerMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#f2f3f0';
  var i;
  var s = '';
  for (i = 0; i < 60; i++) {
    s += '<g transform="rotate(' + (i * 6) + ')" data-exp-tick="' + i + '"><line x1="0" y1="' +
      (-13.13 * k).toFixed(2) + '" x2="0" y2="' + (-11.92 * k).toFixed(2) + '" stroke="' + ink +
      '" stroke-width="' + (0.21 * k).toFixed(2) + '" stroke-linecap="round"/></g>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-exp-baton="' + h + '"><rect x="' +
      (-0.33 * k).toFixed(2) + '" y="' + (-11.45 * k).toFixed(2) + '" width="' +
      (0.66 * k).toFixed(2) + '" height="' + (2.65 * k).toFixed(2) + '" rx="' +
      (0.05 * k).toFixed(2) + '" fill="' + ink + '"/></g>';
  });
  s += '<polygon data-exp-triangle="12" points="' + (-1.10 * k).toFixed(2) + ',' +
    (-11.40 * k).toFixed(2) + ' ' + (1.10 * k).toFixed(2) + ',' + (-11.40 * k).toFixed(2) +
    ' 0,' + (-8.80 * k).toFixed(2) + '" fill="' + ink + '" stroke="' + ink +
    '" stroke-width="' + (0.06 * k).toFixed(2) + '" stroke-linejoin="round"/>';
  [[3, 10.62, -0.08], [6, 0.07, 10.18], [9, -10.62, -0.08]].forEach(function (n) {
    var num = dialBakedNumeralSvg(String(n[0]), 'arabic', 2.8, n[1], n[2], ink)
      .replace(/<path /g, '<path stroke="' + ink + '" stroke-width="55" stroke-linejoin="round" ');
    s += '<g data-exp-numeral="' + n[0] + '" transform="translate(' + n[1] + ' ' + n[2] + ') ' +
      'scale(1.25 1.08) translate(' + (-n[1]) + ' ' + (-n[2]) + ')">' + num + '</g>';
  });
  s += '<g data-exp-logo="namoki" transform="translate(0,' + (-5.96 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.42 * k).toFixed(2) + '" y1="' + (-0.42 * k).toFixed(2) + '" x2="' +
    (0.42 * k).toFixed(2) + '" y2="' + (0.42 * k).toFixed(2) + '" stroke="' + ink +
    '" stroke-width="' + (0.5 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.53 * k).toFixed(2) + '" cy="' + (-0.53 * k).toFixed(2) + '" r="' +
    (0.34 * k).toFixed(2) + '" fill="' + ink + '"/>' +
    '<circle cx="' + (-0.53 * k).toFixed(2) + '" cy="' + (0.53 * k).toFixed(2) + '" r="' +
    (0.34 * k).toFixed(2) + '" fill="' + ink + '"/></g>';
  s += '<text data-exp-text="automatic" x="0" y="' + (4.80 * k).toFixed(2) + '" text-anchor="middle" ' +
    'dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
    (1.02 * k).toFixed(2) + '" textLength="' + (5.2 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" ' +
    'fill="' + ink + '">AUTOMATIC</text>';
  s += '<text data-exp-text="depth" x="0" y="' + (5.68 * k).toFixed(2) + '" text-anchor="middle" ' +
    'dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="400" font-size="' +
    (0.86 * k).toFixed(2) + '" textLength="' + (5.35 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" ' +
    'fill="' + ink + '">660ft = 200m</text>';
  s += '<circle data-exp-hole="centre" r="' + (1.12 * k).toFixed(2) + '" fill="#f5f5f2" stroke="#55585a" stroke-width="' + (0.06 * k).toFixed(2) + '"/>';
  return s;
}

/* Namoki Vantage Tricompax Onyx chrono dial (d_chrono_black_nd): black face, grey outer
 * tachymeter ring with white ticks and numerals, silver-framed lume batons at every hour
 * except 3, 6 and 9 (double at 12), white Namoki mark at 12, white centre hole, and three
 * grey sunray registers on black centres at 3, 6 and 9 with white edge ticks, white numerals
 * (24h at 3, 60-sec at 6, 60-min at 9) and white centre dots. */
function dialChronoOnyxMarkersSvg(dl, rr) {
  var k = rr / 14.5;
  var ink = dl.ink || '#f4f5f3';
  var rIn = 12.55;
  var s = '<defs>' +
    '<radialGradient id="coRing" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="' + rr.toFixed(2) + '">' +
    '<stop offset=".86" stop-color="#61605d"/><stop offset=".95" stop-color="#7c7b78"/>' +
    '<stop offset="1" stop-color="#61605d"/></radialGradient>' +
    '<linearGradient id="coSilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#6f767a"/><stop offset=".18" stop-color="#d5dadd"/>' +
    '<stop offset=".42" stop-color="#f0f2f2"/><stop offset=".62" stop-color="#9aa1a4"/>' +
    '<stop offset=".84" stop-color="#dfe3e4"/><stop offset="1" stop-color="#6c7377"/></linearGradient>' +
    '<radialGradient id="coDisc" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#8d8f8f"/><stop offset=".55" stop-color="#7c7f80"/>' +
    '<stop offset=".86" stop-color="#56595b"/><stop offset="1" stop-color="#3b3e40"/></radialGradient>' +
    '<radialGradient id="coFanLight" cx=".5" cy=".5" r=".5">' +
    '<stop offset="0" stop-color="#ffffff" stop-opacity=".34"/><stop offset=".55" stop-color="#ffffff" stop-opacity=".12"/>' +
    '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="coDiscShade" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#050607" stop-opacity=".95"/><stop offset=".16" stop-color="#0a0b0c" stop-opacity=".78"/>' +
    '<stop offset=".34" stop-color="#1a1b1c" stop-opacity=".35"/><stop offset=".5" stop-color="#000000" stop-opacity="0"/>' +
    '<stop offset=".66" stop-color="#1a1b1c" stop-opacity=".35"/><stop offset=".84" stop-color="#0a0b0c" stop-opacity=".78"/>' +
    '<stop offset="1" stop-color="#050607" stop-opacity=".95"/></linearGradient>' +
    '<clipPath id="coClip"><circle cx="0" cy="0" r="' + (3.72 * k).toFixed(2) + '"/></clipPath>' +
    '<path id="coTachyArc" d="M' + (Math.sin(8 * Math.PI / 180) * 13.86).toFixed(2) + ' ' +
    (-Math.cos(8 * Math.PI / 180) * 13.86).toFixed(2) + ' A13.86 13.86 0 0 1 ' +
    (Math.sin(50 * Math.PI / 180) * 13.86).toFixed(2) + ' ' +
    (-Math.cos(50 * Math.PI / 180) * 13.86).toFixed(2) + '"/></defs>';
  s += '<path fill-rule="evenodd" fill="url(#coRing)" d="' + dialBlgCirclePath(rr) + dialBlgCirclePath(rIn) + '"/>';
  s += '<circle r="' + (rr - 0.06).toFixed(2) + '" fill="none" stroke="#4d4e4d" stroke-width=".1"/>';
  s += '<circle r="' + rIn.toFixed(2) + '" fill="none" stroke="#121415" stroke-width=".16"/>';
  var i;
  for (i = 0; i < 90; i++) {
    s += '<g transform="rotate(' + (i * 4) + ')"><line x1="0" y1="' + (-12.72 * k).toFixed(2) + '" x2="0" y2="' +
      (-13.0 * k).toFixed(2) + '" stroke="' + ink + '" stroke-width=".06" stroke-linecap="round" stroke-opacity=".7"/></g>';
  }
  var tachy = [[400, 54], [300, 72], [240, 90], [200, 108], [180, 120], [160, 135], [150, 144],
    [140, 154.3], [130, 166.2], [120, 180], [110, 196.4], [100, 216], [90, 240], [80, 270],
    [75, 288], [70, 308.6], [65, 332.3], [60, 0]];
  tachy.forEach(function (t) {
    s += '<g transform="rotate(' + t[1] + ')" data-co-tachy="' + t[0] + '"><line x1="0" y1="' +
      (-12.68 * k).toFixed(2) + '" x2="0" y2="' + (-13.38 * k).toFixed(2) + '" stroke="' + ink +
      '" stroke-width=".1" stroke-linecap="round"/><text x="0" y="' + (-13.76 * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
      'font-weight="700" font-size="' + (0.55 * k).toFixed(2) + '" fill="' + ink + '">' + t[0] + '</text></g>';
  });
  s += '<text font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
    (0.56 * k).toFixed(2) + '" letter-spacing="' + (0.09 * k).toFixed(2) + '" fill="' + ink +
    '"><textPath href="#coTachyArc" startOffset="50%" text-anchor="middle">TACHYMETRE</textPath></text>';
  function coBaton(dx, w, len, outR) {
    var lw = w * 0.55;
    return '<rect x="' + ((dx - w / 2) * k).toFixed(2) + '" y="' + (-outR * k).toFixed(2) + '" width="' +
      (w * k).toFixed(2) + '" height="' + (len * k).toFixed(2) + '" rx="' + (0.07 * k).toFixed(2) +
      '" fill="url(#coSilver)" stroke="#0a0c0d" stroke-width="' + (0.12 * k).toFixed(2) + '"/>' +
      '<rect x="' + ((dx - lw / 2) * k).toFixed(2) + '" y="' + ((-outR + 0.16) * k).toFixed(2) + '" width="' +
      (lw * k).toFixed(2) + '" height="' + ((len - 0.32) * k).toFixed(2) + '" rx="' + (0.04 * k).toFixed(2) +
      '" fill="#e6eaea" stroke="#9aa1a4" stroke-width="' + (0.05 * k).toFixed(2) + '"/>' +
      '<line x1="' + ((dx - w / 2 + 0.08) * k).toFixed(2) + '" y1="' + ((-outR + 0.18) * k).toFixed(2) +
      '" x2="' + ((dx - w / 2 + 0.08) * k).toFixed(2) + '" y2="' + ((-outR + len - 0.18) * k).toFixed(2) +
      '" stroke="#ffffff" stroke-opacity=".7" stroke-width="' + (0.06 * k).toFixed(2) + '" stroke-linecap="round"/>';
  }
  [30, 60, 120, 150, 210, 240, 300, 330].forEach(function (deg) {
    s += '<g transform="rotate(' + deg + ')" data-co-baton="' + (deg / 30) + '">' + coBaton(0, 1.02, 2.22, 11.92) + '</g>';
  });
  s += '<g data-co-double="12">' + coBaton(0, 1.68, 2.24, 11.92) +
    '<line x1="0" y1="' + ((-11.92 + 0.3) * k).toFixed(2) + '" x2="0" y2="' + ((-11.92 + 2.24 - 0.3) * k).toFixed(2) +
    '" stroke="#8f9698" stroke-width="' + (0.07 * k).toFixed(2) + '" stroke-opacity=".75"/></g>';
  s += '<g data-co-logo="namoki" transform="translate(0,' + (-6.88 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.34 * k).toFixed(2) + '" y1="' + (-0.34 * k).toFixed(2) + '" x2="' +
    (0.34 * k).toFixed(2) + '" y2="' + (0.34 * k).toFixed(2) + '" stroke="' + ink + '" stroke-width="' +
    (0.44 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.44 * k).toFixed(2) + '" cy="' + (-0.44 * k).toFixed(2) + '" r="' + (0.27 * k).toFixed(2) +
    '" fill="' + ink + '"/>' +
    '<circle cx="' + (-0.44 * k).toFixed(2) + '" cy="' + (0.44 * k).toFixed(2) + '" r="' + (0.27 * k).toFixed(2) +
    '" fill="' + ink + '"/></g>';
  s += '<circle data-co-hole="centre" r="' + (1.28 * k).toFixed(2) + '" fill="#f1f2ef" stroke="#8b8f90" stroke-width=".09"/>';
  function coReg(x, y, kind) {
    var R = 3.72 * k;
    var g = '<g data-co-reg="' + kind + '" transform="translate(' + (x * k).toFixed(2) + ',' + (y * k).toFixed(2) + ')">' +
      '<circle r="' + R.toFixed(2) + '" fill="url(#coDisc)" stroke="#101213" stroke-width=".12"/>' +
      '<g clip-path="url(#coClip)"><rect x="' + (-R).toFixed(2) + '" y="' + (-R).toFixed(2) + '" width="' +
      (2 * R).toFixed(2) + '" height="' + (2 * R).toFixed(2) + '" fill="url(#coDiscShade)"/>' +
      '<ellipse cx="0" cy="0" rx="' + (R * 0.97).toFixed(2) + '" ry="' + (R * 0.36).toFixed(2) +
      '" fill="url(#coFanLight)"/></g>' +
      '<circle r="' + (R * 0.86).toFixed(2) + '" fill="none" stroke="#d0d2d1" stroke-opacity=".22" stroke-width=".13"/>';
    var q, lab, ang;
    if (kind === '24') {
      var labels24 = { 0: '24', 4: '8', 8: '16' };
      for (q = 0; q < 24; q++) {
        if (q % 2 === 0 && labels24[q / 2]) continue;
        ang = q * 15;
        g += '<line x1="0" y1="' + (-R * 0.78).toFixed(2) + '" x2="0" y2="' + (-R * 1.12).toFixed(2) +
          '" transform="rotate(' + ang + ')" stroke="' + ink + '" stroke-width=".09" stroke-linecap="round"/>';
      }
      [0, 4, 8].forEach(function (idx) {
        var a = idx * 30 * Math.PI / 180, rl = R * 0.66;
        g += '<text x="' + (Math.sin(a) * rl).toFixed(2) + '" y="' + (-Math.cos(a) * rl).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
          'font-weight="700" font-size="' + (1.15 * k).toFixed(2) + '" fill="' + ink + '">' + labels24[idx] + '</text>';
      });
    } else {
      for (q = 0; q < 12; q++) {
        ang = q * 30;
        g += '<line x1="0" y1="' + (-R * 0.78).toFixed(2) + '" x2="0" y2="' + (-R * 1.14).toFixed(2) +
          '" transform="rotate(' + ang + ')" stroke="' + ink + '" stroke-width=".12" stroke-linecap="round"/>';
      }
      lab = kind === 'min' ? { 0: '60', 4: '20', 8: '40' }
        : { 0: '60', 3: '15', 6: '30', 9: '45' };
      Object.keys(lab).forEach(function (key) {
        var a2 = Number(key) * 30 * Math.PI / 180, rl2 = R * 0.68;
        g += '<text x="' + (Math.sin(a2) * rl2).toFixed(2) + '" y="' + (-Math.cos(a2) * rl2).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
          'font-weight="700" font-size="' + (1.2 * k).toFixed(2) + '" fill="' + ink + '">' + lab[key] + '</text>';
      });
    }
    g += '<circle r="' + (0.34 * k).toFixed(2) + '" fill="' + ink + '" stroke="#7c8284" stroke-width="' + (0.04 * k).toFixed(2) + '"/></g>';
    return g;
  }
  s += coReg(-7.08, 0, 'min');
  s += coReg(7.08, 0, '24');
  s += coReg(0, 7.08, 'sec');
  return s;
}

/* Namoki Fumé green dial (d_green_fume): near-black green face with an emerald fan of
 * light along the 12-6 axis, fine sunray lines, polished silver-framed lume batons with a
 * separate lume square at the rim at every hour (double baton at 12), 48 white minute
 * ticks, white centre dot, silver Namoki mark above centre and white AUTOMATIC below. */
function dialGreenFumeMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#f3f5f2';
  var red = dl.greenFumeKit === 'red';
  var baseFill = red ? '#140f11' : '#131a19';
  var side1 = red ? '#171114' : '#192221';
  var side2 = red ? '#181216' : '#1a2221';
  var side3 = red ? '#191316' : '#1b2020';
  var rayLight = red ? '#ffd6d6' : '#b9ffdf';
  var coreStops = red
    ? '<stop offset="0" stop-color="#ec282e"/><stop offset=".18" stop-color="#e6252c"/>' +
      '<stop offset=".36" stop-color="#eb272e"/><stop offset=".5" stop-color="#d82128"/>' +
      '<stop offset=".58" stop-color="#aa1a20"/><stop offset=".68" stop-color="#6e161b"/>' +
      '<stop offset=".82" stop-color="#371317"/><stop offset="1" stop-color="#160f11"/>'
    : '<stop offset="0" stop-color="#0aa564"/><stop offset=".24" stop-color="#08a05f"/>' +
      '<stop offset=".42" stop-color="#077c48"/><stop offset=".58" stop-color="#124536"/>' +
      '<stop offset=".74" stop-color="#1a2a26"/><stop offset="1" stop-color="#1d2020"/>';
  var sideX = red ? 4.5 : 2.5;
  var sideStops = red
    ? '<stop offset="0" stop-color="' + side1 + '" stop-opacity="0"/><stop offset=".35" stop-color="' + side1 + '" stop-opacity=".18"/>' +
      '<stop offset=".72" stop-color="' + side2 + '" stop-opacity=".42"/><stop offset="1" stop-color="' + side3 + '" stop-opacity=".62"/>'
    : '<stop offset="0" stop-color="' + side1 + '" stop-opacity="0"/><stop offset=".35" stop-color="' + side1 + '" stop-opacity=".5"/>' +
      '<stop offset=".72" stop-color="' + side2 + '" stop-opacity=".85"/><stop offset="1" stop-color="' + side3 + '" stop-opacity=".95"/>';
  var i;
  var s = '<defs>' +
    '<radialGradient id="gfCore" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="' + rr.toFixed(2) + '">' +
    coreStops + '</radialGradient>' +
    '<linearGradient id="gfSideL" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + (-sideX * k).toFixed(2) + '" y2="0">' +
    sideStops + '</linearGradient>' +
    '<linearGradient id="gfSideR" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + (sideX * k).toFixed(2) + '" y2="0">' +
    sideStops + '</linearGradient>' +
    '<linearGradient id="gfSilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#5d6468"/><stop offset=".15" stop-color="#e8ebea"/>' +
    '<stop offset=".4" stop-color="#ffffff"/><stop offset=".6" stop-color="#7d8488"/>' +
    '<stop offset=".82" stop-color="#d9dddc"/><stop offset="1" stop-color="#555c60"/></linearGradient>' +
    '<clipPath id="gfClip"><circle r="' + rr.toFixed(2) + '"/></clipPath></defs>';
  s += '<g data-gf-face="fume" clip-path="url(#gfClip)">' +
    '<rect x="' + (-rr).toFixed(2) + '" y="' + (-rr).toFixed(2) + '" width="' + (2 * rr).toFixed(2) +
    '" height="' + (2 * rr).toFixed(2) + '" fill="' + baseFill + '"/>' +
    '<circle r="' + rr.toFixed(2) + '" fill="url(#gfCore)"/>' +
    '<rect x="' + (-rr).toFixed(2) + '" y="' + (-rr).toFixed(2) + '" width="' + rr.toFixed(2) + '" height="' +
    (2 * rr).toFixed(2) + '" fill="url(#gfSideL)"/>' +
    '<rect x="0" y="' + (-rr).toFixed(2) + '" width="' + rr.toFixed(2) + '" height="' +
    (2 * rr).toFixed(2) + '" fill="url(#gfSideR)"/></g>';
  for (i = 0; i < 72; i++) {
    s += '<g clip-path="url(#gfClip)"><line x1="0" y1="0" x2="0" y2="' + (-rr).toFixed(2) +
      '" transform="rotate(' + (i * 5) + ')" stroke="' + rayLight + '" stroke-opacity=".018" stroke-width="' +
      (0.32 * k).toFixed(2) + '"/></g>';
  }
  for (i = 0; i < 72; i++) {
    s += '<g clip-path="url(#gfClip)"><line x1="0" y1="0" x2="0" y2="' + (-rr).toFixed(2) +
      '" transform="rotate(' + (i * 5 + 2.5) + ')" stroke="#000000" stroke-opacity=".055" stroke-width="' +
      (0.42 * k).toFixed(2) + '"/></g>';
  }
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    s += '<g transform="rotate(' + (i * 6) + ')" data-gf-tick="' + i + '"><line x1="0" y1="' +
      (-12.9 * k).toFixed(2) + '" x2="0" y2="' + (-12.15 * k).toFixed(2) + '" stroke="' + ink +
      '" stroke-width="' + (0.2 * k).toFixed(2) + '" stroke-linecap="round"/></g>';
  }
  for (i = 0; i < 12; i++) {
    s += '<g transform="rotate(' + (i * 30) + ')" data-gf-pip="' + i + '">' +
      '<rect x="' + (-0.34 * k).toFixed(2) + '" y="' + (-13.34 * k).toFixed(2) + '" width="' +
      (0.68 * k).toFixed(2) + '" height="' + (0.78 * k).toFixed(2) + '" rx="' + (0.12 * k).toFixed(2) +
      '" fill="#1d2423" stroke="#0b0f0e" stroke-width="' + (0.07 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.27 * k).toFixed(2) + '" y="' + (-13.26 * k).toFixed(2) + '" width="' +
      (0.54 * k).toFixed(2) + '" height="' + (0.62 * k).toFixed(2) + '" rx="' + (0.07 * k).toFixed(2) +
      '" fill="#f0f2ee" stroke="#b3bab7" stroke-width="' + (0.05 * k).toFixed(2) + '"/></g>';
  }
  function gfBaton(dx) {
    return '<g transform="translate(' + (dx * k).toFixed(2) + ',0)">' +
      '<rect x="' + (-0.46 * k).toFixed(2) + '" y="' + (-12.29 * k).toFixed(2) + '" width="' +
      (0.92 * k).toFixed(2) + '" height="' + (3.98 * k).toFixed(2) + '" rx="' + (0.09 * k).toFixed(2) +
      '" fill="url(#gfSilver)" stroke="#111615" stroke-width="' + (0.11 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-0.27 * k).toFixed(2) + '" y="' + (-12.14 * k).toFixed(2) + '" width="' +
      (0.54 * k).toFixed(2) + '" height="' + (3.66 * k).toFixed(2) + '" rx="' + (0.04 * k).toFixed(2) +
      '" fill="#f0f2ef" stroke="#8e9694" stroke-width="' + (0.05 * k).toFixed(2) + '"/></g>';
  }
  [1, 2, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-gf-marker="' + h + '">' + gfBaton(0) + '</g>';
  });
  s += '<g data-gf-double="12">' + gfBaton(-0.56) + gfBaton(0.56) + '</g>';
  s += '<circle data-gf-dot="centre" cx="0" cy="0" r="' + (1.02 * k).toFixed(2) +
    '" fill="#f3f5f2" stroke="#aab2b0" stroke-width="' + (0.08 * k).toFixed(2) + '"/>';
  s += '<g data-gf-logo="namoki" transform="translate(0,' + (-5.95 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.55 * k).toFixed(2) + '" y1="' + (-0.55 * k).toFixed(2) + '" x2="' +
    (0.55 * k).toFixed(2) + '" y2="' + (0.55 * k).toFixed(2) + '" stroke="#3f4648" stroke-width="' +
    (0.62 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.55 * k).toFixed(2) + '" y1="' + (-0.55 * k).toFixed(2) + '" x2="' +
    (0.55 * k).toFixed(2) + '" y2="' + (0.55 * k).toFixed(2) + '" stroke="#c9cfd0" stroke-width="' +
    (0.46 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.5 * k).toFixed(2) + '" y1="' + (-0.57 * k).toFixed(2) + '" x2="' +
    (0.22 * k).toFixed(2) + '" y2="' + (0.15 * k).toFixed(2) + '" stroke="#ffffff" stroke-width="' +
    (0.1 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.64 * k).toFixed(2) + '" cy="' + (-0.52 * k).toFixed(2) + '" r="' +
    (0.36 * k).toFixed(2) + '" fill="#e2e5e4" stroke="#3f4648" stroke-width="' + (0.12 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (-0.64 * k).toFixed(2) + '" cy="' + (0.52 * k).toFixed(2) + '" r="' +
    (0.36 * k).toFixed(2) + '" fill="#e2e5e4" stroke="#3f4648" stroke-width="' + (0.12 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (0.59 * k).toFixed(2) + '" cy="' + (-0.57 * k).toFixed(2) + '" r="' +
    (0.12 * k).toFixed(2) + '" fill="#ffffff"/>' +
    '<circle cx="' + (-0.68 * k).toFixed(2) + '" cy="' + (0.47 * k).toFixed(2) + '" r="' +
    (0.12 * k).toFixed(2) + '" fill="#ffffff"/></g>';
  s += '<text data-gf-text="AUTOMATIC" x="0" y="' + ((red ? 5.24 : 5.18) * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
    'font-weight="700" font-size="' + ((red ? 0.84 : 0.8) * k).toFixed(2) + '" letter-spacing="' +
    ((red ? 0.09 : 0.1) * k).toFixed(2) + '" fill="' + ink + '">AUTOMATIC</text>';
  return s;
}

/* Namoki Khaki Field olive green dial (d_field_green): matte olive face, white minute ticks
 * with champagne inward triangles at every hour, large white Arabic hour numerals 1-12,
 * small white inner 13-24 numerals, white centre dot and the pale printed Namoki mark
 * above the centre. No date, no lume, no automatic print. */
function dialFieldMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#eef0ec';
  var i;
  var s = '';
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    s += '<g transform="rotate(' + (i * 6) + ')" data-field-tick="' + i + '"><line x1="0" y1="' +
      (-13.28 * k).toFixed(2) + '" x2="0" y2="' + (-11.88 * k).toFixed(2) + '" stroke="#f3f2e6" ' +
      'stroke-width="' + (0.2 * k).toFixed(2) + '" stroke-linecap="round"/></g>';
  }
  for (i = 0; i < 12; i++) {
    s += '<g transform="rotate(' + (i * 30) + ')" data-field-triangle="' + i + '">' +
      '<polygon points="' + (-0.7 * k).toFixed(2) + ',' + (-13.34 * k).toFixed(2) + ' ' +
      (0.7 * k).toFixed(2) + ',' + (-13.34 * k).toFixed(2) + ' 0,' + (-11.88 * k).toFixed(2) +
      '" fill="#d4c0b0" stroke="#a08d7b" stroke-width="' + (0.06 * k).toFixed(2) +
      '" stroke-linejoin="round"/></g>';
  }
  var hours = [['12', 0, -9.72], ['1', 5.02, -8.38], ['2', 8.63, -4.9], ['3', 10.06, 0],
    ['4', 8.63, 4.9], ['5', 4.98, 8.58], ['6', 0, 9.86], ['7', -4.9, 8.58],
    ['8', -8.52, 4.9], ['9', -10.04, 0], ['10', -7.96, -4.96], ['11', -5.54, -8.38]];
  var hw = { '1': 1.22, '2': 1.86, '3': 1.86, '4': 1.86, '5': 1.86, '6': 1.86, '7': 1.8,
    '8': 1.86, '9': 1.8, '10': 2.5, '11': 2.0, '12': 2.8 };
  hours.forEach(function (h) {
    s += '<text data-field-hour="' + h[0] + '" x="' + (h[1] * k).toFixed(2) + '" y="' +
      ((h[2] + 0.36) * k).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" ' +
      'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
      (3.6 * k).toFixed(2) + '" textLength="' + ((hw[h[0]] || 1.86) * k).toFixed(2) +
      '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '" stroke="' + ink + '" stroke-width="' +
      (0.08 * k).toFixed(2) + '" stroke-linejoin="round">' + h[0] + '</text>';
  });
  var inner = ['24', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'];
  var iw = { '13': 1.3, '14': 1.35, '15': 1.35, '16': 1.32, '17': 1.32, '18': 1.35, '19': 1.28,
    '20': 1.72, '21': 1.48, '22': 1.68, '23': 1.62, '24': 2.0 };
  inner.forEach(function (label, n) {
    var a = n * 30 * Math.PI / 180;
    var x = Math.sin(a) * 6.98, y = -Math.cos(a) * 6.98;
    s += '<text data-field-inner="' + label + '" x="' + (x * k).toFixed(2) + '" y="' +
      ((y + 0.18) * k).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" ' +
      'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
      (2.0 * k).toFixed(2) + '" textLength="' + ((iw[label] || 1.5) * k).toFixed(2) +
      '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">' + label + '</text>';
  });
  s += '<circle data-field-dot="centre" cx="0" cy="0" r="' + (1.08 * k).toFixed(2) +
    '" fill="#efeee8" stroke="#b9b8ab" stroke-width="' + (0.06 * k).toFixed(2) + '"/>';
  /* Printed Namoki mark: pale diagonal capsule with a dot above right and below left. */
  s += '<g data-field-logo="namoki" transform="translate(0,' + (-4.04 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.55 * k).toFixed(2) + '" y1="' + (-0.53 * k).toFixed(2) + '" x2="' +
    (0.55 * k).toFixed(2) + '" y2="' + (0.53 * k).toFixed(2) + '" stroke="#6e6e62" stroke-width="' +
    (0.46 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.55 * k).toFixed(2) + '" y1="' + (-0.53 * k).toFixed(2) + '" x2="' +
    (0.55 * k).toFixed(2) + '" y2="' + (0.53 * k).toFixed(2) + '" stroke="#f3f3ee" stroke-width="' +
    (0.38 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.46 * k).toFixed(2) + '" y1="' + (-0.55 * k).toFixed(2) + '" x2="' +
    (0.24 * k).toFixed(2) + '" y2="' + (0.22 * k).toFixed(2) + '" stroke="#ffffff" stroke-width="' +
    (0.09 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.6 * k).toFixed(2) + '" cy="' + (-0.55 * k).toFixed(2) + '" r="' +
    (0.31 * k).toFixed(2) + '" fill="#f3f3ee" stroke="#6e6e62" stroke-width="' + (0.06 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (-0.6 * k).toFixed(2) + '" cy="' + (0.55 * k).toFixed(2) + '" r="' +
    (0.31 * k).toFixed(2) + '" fill="#f3f3ee" stroke="#6e6e62" stroke-width="' + (0.06 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (0.57 * k).toFixed(2) + '" cy="' + (-0.58 * k).toFixed(2) + '" r="' +
    (0.12 * k).toFixed(2) + '" fill="#ffffff"/>' +
    '<circle cx="' + (-0.63 * k).toFixed(2) + '" cy="' + (0.52 * k).toFixed(2) + '" r="' +
    (0.12 * k).toFixed(2) + '" fill="#ffffff"/></g>';
  return s;
}

/* Sunray dive dials from AliExpress (d_black_sun and d_blue_sun).
 * Black: charcoal sunray face, 60 white minute ticks, paired polished silver bars at every
 * hour except 12 and 3, twin luminous 12 wings flanking a slim silver bar, silver open
 * date frame and white AUTOMATIC print at 6.
 * Blue: blue-to-black fumé sunray face, 60 white minute ticks, cream luminous capsule
 * markers (double at 12), silver open date frame and white two-line dive print at 6. */
function dialSunDiveMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var blue = dl.sunDiveKit === 'blue';
  var ink = dl.ink || '#f2f3ee';
  var i;
  var s = '<defs><linearGradient id="sunDiveSilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#4a5157"/><stop offset=".16" stop-color="#c9ced0"/>' +
    '<stop offset=".4" stop-color="#ffffff"/><stop offset=".6" stop-color="#7a8187"/>' +
    '<stop offset=".82" stop-color="#c3c8ca"/><stop offset="1" stop-color="#555c62"/>' +
    '</linearGradient></defs>';
  var tickIn = blue ? 12.45 : 13.14;
  var tickOut = blue ? 13.3 : 13.78;
  for (i = 0; i < 60; i++) {
    s += '<g transform="rotate(' + (i * 6) + ')" data-sun-tick="' + i + '"><line x1="0" y1="' +
      (-tickOut * k).toFixed(2) + '" x2="0" y2="' + (-tickIn * k).toFixed(2) + '" stroke="' + ink +
      '" stroke-width="' + ((blue ? 0.23 : 0.2) * k).toFixed(2) + '" stroke-linecap="round"/></g>';
  }
  if (blue) {
    function capsule(dx) {
      var w = 0.98, len = 4.15, y0 = -13.12, r = w / 2;
      return '<g transform="translate(' + (dx * k).toFixed(2) + ',0)">' +
        '<rect x="' + ((-w / 2 + 0.03) * k).toFixed(2) + '" y="' + ((y0 + 0.04) * k).toFixed(2) +
        '" width="' + ((w + 0.1) * k).toFixed(2) + '" height="' + ((len + 0.06) * k).toFixed(2) +
        '" rx="' + ((r + 0.04) * k).toFixed(2) + '" fill="#0a1116" opacity=".85"/>' +
        '<rect x="' + (-w / 2 * k).toFixed(2) + '" y="' + (y0 * k).toFixed(2) + '" width="' +
        (w * k).toFixed(2) + '" height="' + (len * k).toFixed(2) + '" rx="' + (r * k).toFixed(2) +
        '" fill="#eef1ea" stroke="#c5ccc8" stroke-width="' + (0.06 * k).toFixed(2) + '"/>' +
        '<line x1="' + ((-w / 2 + 0.22) * k).toFixed(2) + '" y1="' + ((y0 + 0.55) * k).toFixed(2) +
        '" x2="' + ((-w / 2 + 0.22) * k).toFixed(2) + '" y2="' + ((y0 + len - 0.55) * k).toFixed(2) +
        '" stroke="#ffffff" stroke-opacity=".8" stroke-width="' + (0.15 * k).toFixed(2) +
        '" stroke-linecap="round"/></g>';
    }
    [1, 2, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (h) {
      s += '<g transform="rotate(' + (h * 30) + ')" data-sun-marker="' + h + '">' + capsule(0) + '</g>';
    });
    s += '<g data-sun-double="12">' + capsule(-0.61) + capsule(0.61) + '</g>';
    s += '<text data-sun-text="depth" x="0" y="' + (4.27 * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
      'font-weight="700" font-size="' + (1.02 * k).toFixed(2) + '" letter-spacing="' +
      (0.12 * k).toFixed(2) + '" fill="' + ink + '">660' +
      '<tspan font-family="Georgia, Times New Roman, serif" font-style="italic" font-size="' +
      (1.26 * k).toFixed(2) + '" dy="' + (-0.03 * k).toFixed(2) + '">ft</tspan>' +
      '<tspan font-family="Arial, Helvetica, sans-serif" font-style="normal" font-size="' +
      (1.02 * k).toFixed(2) + '" dy="' + (0.03 * k).toFixed(2) + '"> = 200</tspan>' +
      '<tspan font-size="' + (0.84 * k).toFixed(2) + '">m</tspan></text>';
    s += '<text data-sun-text="professional" x="0" y="' + (5.52 * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
      'font-weight="700" font-size="' + (0.98 * k).toFixed(2) + '" letter-spacing="' +
      (0.13 * k).toFixed(2) + '" fill="' + ink + '">PROFESSIONAL</text>';
    return s;
  }
  /* Black dial: paired polished silver bars at every hour except 12 and 3. */
  function silverBar(dx) {
    var w = 0.5, y0 = -12.44, len = 4.02;
    return '<g transform="translate(' + (dx * k).toFixed(2) + ',0)">' +
      '<polygon points="' + (-w / 2 * k).toFixed(2) + ',' + ((y0 + 0.16) * k).toFixed(2) + ' ' +
      ((-(w / 2 - 0.16)) * k).toFixed(2) + ',' + (y0 * k).toFixed(2) + ' ' +
      (((w / 2 - 0.16)) * k).toFixed(2) + ',' + (y0 * k).toFixed(2) + ' ' +
      (w / 2 * k).toFixed(2) + ',' + ((y0 + 0.16) * k).toFixed(2) + ' ' +
      (w / 2 * k).toFixed(2) + ',' + ((y0 + len - 0.12) * k).toFixed(2) + ' ' +
      ((w / 2 - 0.12) * k).toFixed(2) + ',' + ((y0 + len) * k).toFixed(2) + ' ' +
      ((-(w / 2 - 0.12)) * k).toFixed(2) + ',' + ((y0 + len) * k).toFixed(2) + ' ' +
      (-w / 2 * k).toFixed(2) + ',' + ((y0 + len - 0.12) * k).toFixed(2) +
      '" fill="url(#sunDiveSilver)" stroke="#0a0c0e" stroke-width="' + (0.08 * k).toFixed(2) + '"/>' +
      '<line x1="' + ((-w / 2 + 0.14) * k).toFixed(2) + '" y1="' + ((y0 + 0.36) * k).toFixed(2) +
      '" x2="' + ((-w / 2 + 0.14) * k).toFixed(2) + '" y2="' + ((y0 + len - 0.38) * k).toFixed(2) +
      '" stroke="#ffffff" stroke-opacity=".8" stroke-width="' + (0.09 * k).toFixed(2) + '"/></g>';
  }
  [1, 2, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-sun-marker="' + h + '">' +
      silverBar(-0.315) + silverBar(0.315) + '</g>';
  });
  /* 12: twin luminous wings with a slim polished silver bar between them. */
  s += '<g data-sun-double="12">' +
    '<polygon points="' + (-1.76 * k).toFixed(2) + ',' + (-12.66 * k).toFixed(2) + ' ' +
    (-0.44 * k).toFixed(2) + ',' + (-12.66 * k).toFixed(2) + ' ' + (-0.44 * k).toFixed(2) + ',' +
    (-9.28 * k).toFixed(2) + ' ' + (-1.06 * k).toFixed(2) + ',' + (-9.28 * k).toFixed(2) +
    '" fill="#efeeea" stroke="#0b0d0f" stroke-width="' + (0.09 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
    '<polygon points="' + (1.76 * k).toFixed(2) + ',' + (-12.66 * k).toFixed(2) + ' ' +
    (0.44 * k).toFixed(2) + ',' + (-12.66 * k).toFixed(2) + ' ' + (0.44 * k).toFixed(2) + ',' +
    (-9.28 * k).toFixed(2) + ' ' + (1.06 * k).toFixed(2) + ',' + (-9.28 * k).toFixed(2) +
    '" fill="#efeeea" stroke="#0b0d0f" stroke-width="' + (0.09 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
    '<line x1="' + (-0.84 * k).toFixed(2) + '" y1="' + (-12.22 * k).toFixed(2) + '" x2="' +
    (-0.75 * k).toFixed(2) + '" y2="' + (-9.62 * k).toFixed(2) + '" stroke="#ffffff" stroke-opacity=".65" stroke-width="' +
    (0.16 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (0.84 * k).toFixed(2) + '" y1="' + (-12.22 * k).toFixed(2) + '" x2="' +
    (0.88 * k).toFixed(2) + '" y2="' + (-9.62 * k).toFixed(2) + '" stroke="#ffffff" stroke-opacity=".5" stroke-width="' +
    (0.16 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<rect x="' + (-0.21 * k).toFixed(2) + '" y="' + (-13.82 * k).toFixed(2) + '" width="' +
    (0.42 * k).toFixed(2) + '" height="' + (4.76 * k).toFixed(2) + '" rx="' + (0.21 * k).toFixed(2) +
    '" fill="url(#sunDiveSilver)" stroke="#0a0c0e" stroke-width="' + (0.08 * k).toFixed(2) + '"/>' +
    '<line x1="' + (-0.07 * k).toFixed(2) + '" y1="' + (-13.5 * k).toFixed(2) + '" x2="' +
    (-0.07 * k).toFixed(2) + '" y2="' + (-9.4 * k).toFixed(2) + '" stroke="#ffffff" stroke-opacity=".8" stroke-width="' +
    (0.08 * k).toFixed(2) + '"/></g>';
  s += '<text data-sun-text="automatic" x="0" y="' + (5.48 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" ' +
    'font-weight="700" font-size="' + (0.93 * k).toFixed(2) + '" letter-spacing="' +
    (0.02 * k).toFixed(2) + '" fill="' + ink + '">AUTOMATIC</text>';
  return s;
}

/* AliExpress sterile day-date dial: matte black face, no print and no minute track.
 * Lume-filled triangle at 12 (stem inward), capsule batons at 6 and 9 with short inner
 * stems, and round lume dots at the other hours except 3, each in a dark recessed rim. */
function dialSterileMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var lume = dl.sterileLume || '#9ba6aa';
  var rim = '#333c41';
  var lip = '#5c686e';
  var lumeFill = 'url(#stLume)';
  var s = '<defs><radialGradient id="stLume" cx=".38" cy=".32" r=".82">' +
    '<stop offset="0" stop-color="#8e999f"/><stop offset="1" stop-color="' + lume + '"/></radialGradient></defs>';
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
    var a = h * 30 * Math.PI / 180;
    var x = Math.sin(a) * 10.65 * k, y = -Math.cos(a) * 10.65 * k;
    s += '<g data-sterile-dot="' + h + '"><circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' +
      (1.55 * k).toFixed(2) + '" fill="' + rim + '" stroke="' + lip + '" stroke-width="' + (0.16 * k).toFixed(2) + '"/>' +
      '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (1.2 * k).toFixed(2) + '" fill="' + lumeFill + '"/></g>';
  });
  [6, 9].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-sterile-baton="' + h + '">' +
      '<line x1="0" y1="' + (-7.0 * k).toFixed(2) + '" x2="0" y2="' + (-5.95 * k).toFixed(2) + '" stroke="' + rim +
      '" stroke-width="' + (0.42 * k).toFixed(2) + '" stroke-linecap="round"/>' +
      '<rect x="' + (-1.78 * k).toFixed(2) + '" y="' + (-11.95 * k).toFixed(2) + '" width="' + (3.56 * k).toFixed(2) +
      '" height="' + (5.5 * k).toFixed(2) + '" rx="' + (1.78 * k).toFixed(2) + '" fill="' + rim +
      '" stroke="' + lip + '" stroke-width="' + (0.16 * k).toFixed(2) + '"/>' +
      '<rect x="' + (-1.4 * k).toFixed(2) + '" y="' + (-11.55 * k).toFixed(2) + '" width="' + (2.8 * k).toFixed(2) +
      '" height="' + (4.7 * k).toFixed(2) + '" rx="' + (1.4 * k).toFixed(2) + '" fill="' + lumeFill + '"/></g>';
  });
  s += '<g data-sterile-triangle="12">' +
    '<line x1="0" y1="' + (-8.75 * k).toFixed(2) + '" x2="0" y2="' + (-7.45 * k).toFixed(2) + '" stroke="' + rim +
    '" stroke-width="' + (0.42 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<polygon points="' + (-2.2 * k).toFixed(2) + ',' + (-12.55 * k).toFixed(2) + ' ' + (2.2 * k).toFixed(2) + ',' +
    (-12.55 * k).toFixed(2) + ' 0,' + (-8.45 * k).toFixed(2) + '" fill="' + rim + '" stroke="' + lip +
    '" stroke-width="' + (0.16 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
    '<polygon points="' + (-1.65 * k).toFixed(2) + ',' + (-12.0 * k).toFixed(2) + ' ' + (1.65 * k).toFixed(2) + ',' +
    (-12.0 * k).toFixed(2) + ' 0,' + (-9.05 * k).toFixed(2) + '" fill="' + lumeFill + '"/></g>';
  return s;
}

/* Namoki GS Dress Enamel Cream with silver indices: polished faceted silver batons,
 * double bars at 12, 3, 6 and 9, single bars at the other hours, black minute ticks,
 * the silver Namoki mark below 12 and black AUTOMATIC print at 6. No lume, no date. */
function dialGsDressMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#1d1a15';
  var s = '';
  var i;
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    s += '<g transform="rotate(' + (i * 6) + ')"><line x1="0" y1="' + (-13.23 * k).toFixed(2) + '" x2="0" y2="' +
      (-12.68 * k).toFixed(2) + '" stroke="' + ink + '" stroke-width="' + (0.22 * k).toFixed(2) +
      '" stroke-linecap="round"/></g>';
  }
  function gsBaton(dx) {
    var y0 = -13.18, y1 = -9.38, sh = -12.68, si = -9.9, w = 0.46;
    return '<g transform="translate(' + (dx * k).toFixed(2) + ',0)">' +
      '<polygon points="' + (-w * k).toFixed(2) + ',' + (sh * k).toFixed(2) + ' ' + (-w * k).toFixed(2) + ',' +
      (si * k).toFixed(2) + ' 0,' + (y1 * k).toFixed(2) + ' 0,' + (y0 * k).toFixed(2) +
      '" fill="#f5f5f2" stroke="#666d72" stroke-width="' + (0.07 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + (w * k).toFixed(2) + ',' + (sh * k).toFixed(2) + ' ' + (w * k).toFixed(2) + ',' +
      (si * k).toFixed(2) + ' 0,' + (y1 * k).toFixed(2) + ' 0,' + (y0 * k).toFixed(2) +
      '" fill="#aeb4b8" stroke="#666d72" stroke-width="' + (0.07 * k).toFixed(2) + '" stroke-linejoin="round"/>' +
      '<line x1="' + (-(w - 0.1) * k).toFixed(2) + '" y1="' + (sh * k).toFixed(2) + '" x2="' + (-(w - 0.1) * k).toFixed(2) +
      '" y2="' + (si * k).toFixed(2) + '" stroke="#ffffff" stroke-width="' + (0.09 * k).toFixed(2) +
      '" stroke-linecap="round" stroke-opacity=".85"/></g>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-gs-baton="' + h + '">' + gsBaton(0) + '</g>';
  });
  [12, 3, 6, 9].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-gs-double="' + h + '">' + gsBaton(-0.56) + gsBaton(0.56) + '</g>';
  });
  /* Namoki mark: polished diagonal capsule with a round dot above right and below left. */
  s += '<g data-gs-logo="namoki" transform="translate(0,' + (-6.12 * k).toFixed(2) + ')">' +
    '<line x1="' + (-0.48 * k).toFixed(2) + '" y1="' + (-0.48 * k).toFixed(2) + '" x2="' + (0.48 * k).toFixed(2) +
    '" y2="' + (0.48 * k).toFixed(2) + '" stroke="#6d7479" stroke-width="' + (0.58 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.48 * k).toFixed(2) + '" y1="' + (-0.48 * k).toFixed(2) + '" x2="' + (0.48 * k).toFixed(2) +
    '" y2="' + (0.48 * k).toFixed(2) + '" stroke="#b9c0c4" stroke-width="' + (0.42 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<line x1="' + (-0.44 * k).toFixed(2) + '" y1="' + (-0.5 * k).toFixed(2) + '" x2="' + (0.25 * k).toFixed(2) +
    '" y2="' + (0.19 * k).toFixed(2) + '" stroke="#f7f7f5" stroke-width="' + (0.1 * k).toFixed(2) + '" stroke-linecap="round"/>' +
    '<circle cx="' + (0.6 * k).toFixed(2) + '" cy="' + (-0.56 * k).toFixed(2) + '" r="' + (0.34 * k).toFixed(2) +
    '" fill="#b9c0c4" stroke="#6d7479" stroke-width="' + (0.1 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (-0.6 * k).toFixed(2) + '" cy="' + (0.56 * k).toFixed(2) + '" r="' + (0.34 * k).toFixed(2) +
    '" fill="#b9c0c4" stroke="#6d7479" stroke-width="' + (0.1 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (0.54 * k).toFixed(2) + '" cy="' + (-0.62 * k).toFixed(2) + '" r="' + (0.09 * k).toFixed(2) + '" fill="#ffffff"/>' +
    '<circle cx="' + (-0.66 * k).toFixed(2) + '" cy="' + (0.5 * k).toFixed(2) + '" r="' + (0.09 * k).toFixed(2) + '" fill="#ffffff"/></g>';
  s += '<text data-gs-text="AUTOMATIC" x="0" y="' + (5.74 * k).toFixed(2) +
    '" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + (1.0 * k).toFixed(2) +
    '" letter-spacing="' + (0.11 * k).toFixed(2) + '" fill="' + ink + '">AUTOMATIC</text>';
  return s;
}

/* AJuiceT GDXS01 salmon sunburst dial (d_salmon): a 28.5 mm salmon sunburst face with no
 * date. Polished applied tapered batons at 1, 2, 4, 5, 7, 8, 10 and 11 (0.92 mm wide at the
 * rim, 0.42 mm at the inner tip, r 9.55–12.45 mm), polished applied numerals 12, 3, 6 and 9
 * centred at r 10.95 mm, blue diamonds at 12, 2, 4, 6, 8 and 10 at r 13.45 mm, black minute
 * ticks r 13.08–13.86 mm, the AJuiceT "e" mark at r 3.83 mm and black AUTOMATIC print at
 * r 5.59 mm. */
function dialAjuiceSalmonMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var dark = '#241b18';
  var blue = dl.ink || '#142450';
  var s = '<defs>' +
    '<linearGradient id="ajuBaton" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#f2f4f3"/><stop offset=".3" stop-color="#d5dbda"/>' +
    '<stop offset=".54" stop-color="#9aa1a3"/><stop offset=".66" stop-color="#e6eae9"/>' +
    '<stop offset=".88" stop-color="#b3b9ba"/><stop offset="1" stop-color="#525a5d"/>' +
    '</linearGradient>' +
    '<linearGradient id="ajuNum" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#f2f5f4"/><stop offset=".42" stop-color="#c9d0cf"/>' +
    '<stop offset=".7" stop-color="#868e90"/><stop offset="1" stop-color="#dedfde"/>' +
    '</linearGradient></defs>';
  var i;
  for (i = 0; i < 60; i++) {
    var tLen = i % 5 === 0 ? 0.92 : 0.78;
    s += '<g transform="rotate(' + (i * 6) + ')" data-aju-tick="' + i + '"><line x1="0" y1="' +
      (-13.86 * k).toFixed(2) + '" x2="0" y2="' + (-(13.86 - tLen) * k).toFixed(2) + '" stroke="' + dark +
      '" stroke-width="' + (0.15 * k).toFixed(2) + '"/></g>';
  }
  function ajuBatonPoly(wOut, wIn, rOut, rIn, fill, stroke) {
    var pts = [[-wOut, -(rOut - 0.12)], [wOut, -(rOut - 0.12)], [wIn, -rIn], [-wIn, -rIn]];
    return '<polygon points="' + pts.map(function (p) {
      return (p[0] * k).toFixed(2) + ',' + (p[1] * k).toFixed(2);
    }).join(' ') + '" fill="' + fill + '"' + stroke + '/>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-aju-baton="' + h + '">' +
      '<g transform="translate(' + (0.14 * k).toFixed(2) + ',' + (0.22 * k).toFixed(2) + ')" opacity=".34">' +
      ajuBatonPoly(0.46, 0.21, 12.45, 9.55, '#1c1411', '') + '</g>' +
      ajuBatonPoly(0.46, 0.21, 12.45, 9.55, 'url(#ajuBaton)', ' stroke="#2b3032" stroke-width="' + (0.08 * k).toFixed(2) + '" stroke-linejoin="round"') +
      '<line x1="0" y1="' + (-12.27 * k).toFixed(2) + '" x2="0" y2="' + (-9.65 * k).toFixed(2) +
      '" stroke="#6f7678" stroke-opacity=".7" stroke-width="' + (0.07 * k).toFixed(2) + '"/></g>';
  });
  function ajuNumeral(txt, x, y, tlen) {
    var out = '';
    out += '<text x="' + ((x + 0.09) * k).toFixed(2) + '" y="' + ((y + 0.14) * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
      (3.3 * k).toFixed(2) + '" textLength="' + (tlen * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="#1c1411" opacity=".8">' + txt + '</text>';
    out += '<text x="' + (x * k).toFixed(2) + '" y="' + (y * k).toFixed(2) +
      '" text-anchor="middle" dominant-baseline="central" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' +
      (3.3 * k).toFixed(2) + '" textLength="' + (tlen * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="url(#ajuNum)" stroke="#3a4144" stroke-width="' +
      (0.035 * k).toFixed(2) + '">' + txt + '</text>';
    return '<g data-aju-numeral="' + txt + '">' + out + '</g>';
  }
  s += ajuNumeral('12', 0, -10.95, 2.55);
  s += ajuNumeral('3', 10.95, 0, 1.22);
  s += ajuNumeral('6', 0, 10.95, 1.22);
  s += ajuNumeral('9', -10.95, 0, 1.22);
  [0, 60, 120, 180, 240, 300].forEach(function (deg) {
    s += '<g transform="rotate(' + deg + ')" data-aju-diamond="' + deg + '"><polygon points="0,' +
      ((-13.45 - 0.37) * k).toFixed(2) + ' ' + (0.28 * k).toFixed(2) + ',' + (-13.45 * k).toFixed(2) + ' 0,' +
      ((-13.45 + 0.37) * k).toFixed(2) + ' ' + (-0.28 * k).toFixed(2) + ',' + (-13.45 * k).toFixed(2) +
      '" fill="' + blue + '"/></g>';
  });
  s += '<g data-aju-logo="e" transform="translate(0,' + (3.83 * k).toFixed(2) + ')">' +
    '<circle r="' + (0.58 * k).toFixed(2) + '" fill="none" stroke="' + dark + '" stroke-width="' + (0.28 * k).toFixed(2) + '"/>' +
    '<line x1="' + (-0.64 * k).toFixed(2) + '" y1="0" x2="' + (0.66 * k).toFixed(2) + '" y2="0" stroke="' + dark + '" stroke-width="' + (0.26 * k).toFixed(2) + '"/>' +
    '<circle cx="' + (0.74 * k).toFixed(2) + '" cy="0" r="' + (0.12 * k).toFixed(2) + '" fill="' + dark + '"/></g>';
  s += '<text data-aju-text="automatic" x="0" y="' + (5.59 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="central" font-family="Georgia, \'Times New Roman\', serif" font-weight="700" font-size="' +
    (1.02 * k).toFixed(2) + '" textLength="' + (5.6 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="' + dark + '">AUTOMATIC</text>';
  return s;
}

/* Waffle field: rows of rounded-square guilloche cells in a brick layout, each cell ribbed
 * with four curved lines, alternate cells ribbed across and down, on a darker groove ground,
 * with a light top-left edge and a dark bottom-right shadow so the cells read as raised
 * pillows (Nomods Waffle Dial d_waffle_salmon). */
function dialWaffleFieldSvg(dl, rr) {
  if (!dl.waffleKit) return '';
  var pw = 1.75, ph = 1.56, cw = 1.56, ch = 1.28, rx = 0.34;
  var dark = dialShade(dl.color, -0.24);
  var groove = dialShade(dl.color, -0.14);
  var light = dialShade(dl.color, 0.12);
  var hi = dialShade(dl.color, 0.5);
  var cell = '';
  function wCell(cx, cy, horiz) {
    var x = cx - cw / 2, y = cy - ch / 2;
    var g = '<rect x="' + (x - 0.07).toFixed(2) + '" y="' + (y - 0.07).toFixed(2) + '" width="' +
      (cw + 0.14).toFixed(2) + '" height="' + (ch + 0.14).toFixed(2) + '" rx="' + (rx + 0.04) + '" fill="' + groove + '"/>' +
      '<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + cw + '" height="' + ch +
      '" rx="' + rx + '" fill="' + light + '"/>';
    var n, off;
    for (n = 0; n < 4; n++) {
      off = (n - 1.5) * 0.27;
      if (horiz) {
        g += '<line x1="' + (x + 0.12).toFixed(2) + '" y1="' + (cy + off + 0.05).toFixed(2) +
          '" x2="' + (x + cw - 0.12).toFixed(2) + '" y2="' + (cy + off + 0.05).toFixed(2) + '" stroke="' + dark +
          '" stroke-opacity=".75" stroke-width=".1"/>' +
          '<line x1="' + (x + 0.12).toFixed(2) + '" y1="' + (cy + off - 0.05).toFixed(2) + '" x2="' +
          (x + cw - 0.12).toFixed(2) + '" y2="' + (cy + off - 0.05).toFixed(2) + '" stroke="' + hi +
          '" stroke-opacity=".85" stroke-width=".13"/>';
      } else {
        g += '<line x1="' + (cx + off + 0.05).toFixed(2) + '" y1="' + (y + 0.12).toFixed(2) +
          '" x2="' + (cx + off + 0.05).toFixed(2) + '" y2="' + (y + ch - 0.12).toFixed(2) + '" stroke="' + dark +
          '" stroke-opacity=".75" stroke-width=".1"/>' +
          '<line x1="' + (cx + off - 0.05).toFixed(2) + '" y1="' + (y + 0.12).toFixed(2) + '" x2="' +
          (cx + off - 0.05).toFixed(2) + '" y2="' + (y + ch - 0.12).toFixed(2) + '" stroke="' + hi +
          '" stroke-opacity=".85" stroke-width=".13"/>';
      }
    }
    g += '<rect x="' + (x + 0.06).toFixed(2) + '" y="' + (y + 0.06).toFixed(2) + '" width="' + (cw - 0.12).toFixed(2) +
      '" height="' + (ch - 0.12).toFixed(2) + '" rx="' + (rx - 0.05).toFixed(2) +
      '" fill="none" stroke="#ffffff" stroke-opacity=".2" stroke-width=".07"/>';
    return g;
  }
  var row, col, cyRow, cxCell;
  for (row = 0; row < 2; row++) {
    cyRow = ph * (row + 0.5);
    for (col = -1; col < 3; col++) {
      cxCell = (col + (row % 2 ? 0 : 0.5)) * pw;
      cell += wCell(cxCell, cyRow, (row + col + 4) % 2 === 0);
    }
  }
  cell += wCell(pw * 2.5, ph * 0.5, true).slice(0);
  cell += wCell(pw * 2.5, ph * 1.5, false);
  return '<defs>' +
    '<clipPath id="waffleClip">' + dialOutlineSvg(dl) + '</clipPath>' +
    '<pattern id="wafflePat" width="' + (2 * pw) + '" height="' + (2 * ph) + '" patternUnits="userSpaceOnUse">' +
    '<rect width="' + (2 * pw) + '" height="' + (2 * ph) + '" fill="' + groove + '"/>' + cell + '</pattern></defs>' +
    '<g data-waffle="field" clip-path="url(#waffleClip)">' +
    '<rect x="' + (-rr) + '" y="' + (-rr) + '" width="' + (2 * rr) + '" height="' + (2 * rr) +
    '" fill="url(#wafflePat)"/></g>';
}

/* Nomods Waffle Dial salmon (d_waffle_salmon): 60 dark minute ticks r 12.30–13.44 mm,
 * polished silver batons r 9.52–13.52 mm (0.86 mm wide, chamfered to a point at both ends)
 * at 1, 2, 4, 5, 6, 7, 8, 9, 10 and 11, a double baton at 12, and the white italic serif
 * Nomods logo with a dark edge at r 6.3 mm above the centre. */
function dialWaffleMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var ink = dl.ink || '#1a1e24';
  var s = '<defs>' +
    '<linearGradient id="waffleBaton" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#878f93"/><stop offset=".2" stop-color="#eff2f2"/>' +
    '<stop offset=".46" stop-color="#ffffff"/><stop offset=".62" stop-color="#a9b0b3"/>' +
    '<stop offset=".82" stop-color="#dee2e2"/><stop offset="1" stop-color="#666e72"/>' +
    '</linearGradient></defs>';
  var i;
  for (i = 0; i < 60; i++) {
    s += '<g transform="rotate(' + (i * 6) + ')" data-waffle-tick="' + i + '"><line x1="0" y1="' +
      (-13.44 * k).toFixed(2) + '" x2="0" y2="' + (-12.30 * k).toFixed(2) + '" stroke="' + ink +
      '" stroke-width="' + (0.16 * k).toFixed(2) + '"/></g>';
  }
  function wPoly(dx, fill, stroke, attrs) {
    var rOut = 13.52, rIn = 9.52, w = 0.45, tip = 0.4;
    var pts = [[0, -rOut], [w, -(rOut - tip)], [w, -(rIn + tip)], [0, -rIn], [-w, -(rIn + tip)], [-w, -(rOut - tip)]];
    return '<polygon points="' + pts.map(function (p) {
      return ((p[0] + dx) * k).toFixed(2) + ',' + (p[1] * k).toFixed(2);
    }).join(' ') + '" fill="' + fill + '"' + attrs + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (0.11 * k).toFixed(2) + '" stroke-linejoin="round"' : '') + '/>';
  }
  function wBaton(dx) {
    return '<g transform="translate(' + (0.1 * k).toFixed(2) + ',' + (0.3 * k).toFixed(2) + ')" opacity=".42">' +
      wPoly(dx, '#120c0a', '', '') + '</g>' +
      wPoly(dx, 'url(#waffleBaton)', '#16191b', '') +
      '<line x1="' + (dx * k).toFixed(2) + '" y1="' + (-11.9 * k).toFixed(2) + '" x2="' + (dx * k).toFixed(2) +
      '" y2="' + (-11.1 * k).toFixed(2) + '" stroke="#7d8486" stroke-opacity=".55" stroke-width="' + (0.07 * k).toFixed(2) + '"/>';
  }
  [1, 2, 4, 5, 6, 7, 8, 9, 10, 11].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-waffle-baton="' + h + '">' + wBaton(0) + '</g>';
  });
  s += '<g data-waffle-double="12">' + wBaton(-0.56) + wBaton(0.56) + '</g>';
  s += '<g data-waffle-logo="nomods" transform="translate(0,' + (-6.3 * k).toFixed(2) + ')">' +
    '<text x="' + (0.1 * k).toFixed(2) + '" y="' + (0.14 * k).toFixed(2) +
    '" text-anchor="middle" dominant-baseline="central" font-family="Georgia, \'Times New Roman\', serif" font-style="italic" font-weight="700" font-size="' +
    (1.72 * k).toFixed(2) + '" textLength="' + (5.35 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="#2a1712" opacity=".85">Nomods</text>' +
    '<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="Georgia, \'Times New Roman\', serif" font-style="italic" font-weight="700" font-size="' +
    (1.72 * k).toFixed(2) + '" textLength="' + (5.35 * k).toFixed(2) + '" lengthAdjust="spacingAndGlyphs" fill="#f6efe8" stroke="#241511" stroke-width="' +
    (0.11 * k).toFixed(2) + '" paint-order="stroke">Nomods</text></g>';
  return s;
}

/* Watch-Supply Voyager GMT Dials, black (d_gmt_black) and blueberry (d_gmt_blue) embossed: a
 * 28.5 mm NH-34 dial with a pebbled embossed field inside r 12.22 mm and a smooth black outer
 * band out to the rim. The black photo field reads median RGB 17,17,17 with grey flecks to
 * about #707377, so the grain is a tiled pattern of small flecks on a #141415 ground. The
 * blueberry photo field reads median RGB 121,151,183 with dark blue pebbles to about #406385
 * on a light blue ground, so the flecks are dark blue with a few pale highlights. */
function dialVoyagerFieldSvg(dl, rr) {
  if (!dl.voyagerKit) return '';
  var blue = !!dl.voyagerBlue;
  var k = rr / 14.25;
  var rField = 12.22 * k;
  var tile = 3.8;
  var seed = blue ? 733 : 971;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  var tones = blue
    ? ['#2f5074', '#385b80', '#41658c', '#4b7099', '#567ba6', '#a7c0da', '#bcd0e4']
    : ['#2b2d2f', '#383a3d', '#484b4e', '#5e6165', '#787c81'];
  var flecks = '';
  var i;
  var count = blue ? 230 : 300;
  for (i = 0; i < count; i++) {
    var x = rnd() * tile, y = rnd() * tile;
    var len = blue ? 0.14 + rnd() * 0.34 : 0.08 + rnd() * 0.16;
    var wid = blue ? 0.08 + rnd() * 0.15 : 0.06 + rnd() * 0.08;
    var ang = rnd() * Math.PI;
    var dx = Math.cos(ang) * len / 2, dy = Math.sin(ang) * len / 2;
    var col = tones[Math.floor(rnd() * tones.length)];
    var op = (0.4 + rnd() * 0.5).toFixed(2);
    var xs = [x], ys = [y];
    var m = blue ? 0.46 : 0.35;
    if (x < m) xs.push(x + tile); else if (x > tile - m) xs.push(x - tile);
    if (y < m) ys.push(y + tile); else if (y > tile - m) ys.push(y - tile);
    xs.forEach(function (px) {
      ys.forEach(function (py) {
        flecks += '<line x1="' + (px - dx).toFixed(2) + '" y1="' + (py - dy).toFixed(2) +
          '" x2="' + (px + dx).toFixed(2) + '" y2="' + (py + dy).toFixed(2) + '" stroke="' + col +
          '" stroke-opacity="' + op + '" stroke-width="' + wid.toFixed(2) + '" stroke-linecap="round"/>';
      });
    });
  }
  return '<defs>' +
    '<pattern id="voyPebble" width="' + tile + '" height="' + tile + '" patternUnits="userSpaceOnUse">' +
    '<rect width="' + tile + '" height="' + tile + '" fill="' + (blue ? '#86a4c4' : '#121213') + '"/>' + flecks + '</pattern></defs>' +
    '<g data-voyager="field">' +
    (blue ? '<circle r="' + rr + '" fill="#1a1a1b"/>' : '') +
    '<circle r="' + rField.toFixed(2) + '" fill="url(#voyPebble)"/>' +
    '<circle r="' + (rField - 0.08).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity="' + (blue ? '.14' : '.05') + '" stroke-width=".1"/>' +
    '<circle r="' + rField.toFixed(2) + '" fill="none" stroke="' + (blue ? '#132238' : '#0c0d0e') + '" stroke-width=".14" stroke-opacity=".85"/>' +
    '<circle r="' + (rField + 0.22).toFixed(2) + '" fill="none" stroke="#ffffff" stroke-opacity=".04" stroke-width=".2"/>' +
    '<circle r="' + (rr - 0.1).toFixed(2) + '" fill="none" stroke="' + (blue ? '#2c2e31' : '#15161a') + '" stroke-width=".16" stroke-opacity=".8"/>' +
    '</g>';
}

/* Watch-Supply Voyager GMT Dials, black (d_gmt_black) and blueberry (d_gmt_blue) print, date
 * and applied markers: 60 white minute ticks every 6° r 13.05–13.85 mm (kept at 3, skipped under
 * the 24 h numerals and at 12); white 24 h numerals 2–22 at 30° steps centred at r 13.42 mm,
 * turned with the dial; a silver-framed date window at 3 showing 13 on black and 22 on the
 * blueberry photo sample; inward-pointing silver arrow markers at 1/2/4/5/7/8/10/11
 * r 10.55–12.52 mm; single batons at 6 and 9 r 8.36–12.48 mm; a double baton at 12
 * r 9.50–13.62 mm; the Watch-Supply Φ monogram at r 5.88 mm; and AUTOMATIC / MOVEMENT in
 * white (dark navy on blueberry) with red GMT below the centre. */
function dialVoyagerMarkersSvg(dl, rr) {
  var k = rr / 14.25;
  var blue = !!dl.voyagerBlue;
  var ink = blue ? '#0e1b2c' : '#e8ebef';
  var red = blue ? '#c23b45' : '#d24b52';
  var shadow = blue ? '#d5e2f0' : '#0a0b0d';
  function n(v) { return (v * k).toFixed(2); }
  var s = '<defs>' +
    '<linearGradient id="voySilver" x1="0" y1="0" x2="1" y2="0">' +
    '<stop offset="0" stop-color="#6d7277"/><stop offset=".16" stop-color="#d9dde0"/>' +
    '<stop offset=".34" stop-color="#ffffff"/><stop offset=".54" stop-color="#a8aeb3"/>' +
    '<stop offset=".72" stop-color="#e4e7ea"/><stop offset=".88" stop-color="#8a9095"/>' +
    '<stop offset="1" stop-color="#545a5f"/></linearGradient>' +
    '<linearGradient id="voyLume" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#f2f0e8"/><stop offset=".55" stop-color="#e2e0d5"/>' +
    '<stop offset="1" stop-color="#c6c6b6"/></linearGradient>' +
    '<linearGradient id="voyFrame" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#f3efe6"/><stop offset=".45" stop-color="#cfc8bc"/>' +
    '<stop offset="1" stop-color="#8f897f"/></linearGradient>' +
    '<radialGradient id="voyDateDisc" cx=".42" cy=".38" r=".78">' +
    '<stop offset="0" stop-color="#f3efea"/><stop offset=".62" stop-color="#e6e0da"/>' +
    '<stop offset="1" stop-color="#cec7c0"/></radialGradient>' +
    '<linearGradient id="voyLogo" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#f6f8fb"/><stop offset="1" stop-color="#cfd5de"/>' +
    '</linearGradient>' +
    '<linearGradient id="voyLogoBlue" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#243349"/><stop offset="1" stop-color="#070b12"/>' +
    '</linearGradient></defs>';
  var i;
  for (i = 0; i < 60; i++) {
    if (i % 5 === 0 && i !== 15) continue;
    s += '<g data-voyager-tick="' + i + '" transform="rotate(' + (i * 6) + ')"><line x1="0" y1="' + n(-13.85) +
      '" x2="0" y2="' + n(-13.05) + '" stroke="#e9ebee" stroke-width="' + n(0.15) + '"/></g>';
  }
  [2, 4, 8, 10, 12, 14, 16, 18, 20, 22].forEach(function (v) {
    s += '<g data-voyager-numeral="' + v + '" transform="rotate(' + (v * 15) + ')">' +
      '<text x="0" y="' + n(-13.42) + '" text-anchor="middle" dominant-baseline="central" ' +
      'font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="' + n(1.12) +
      '" textLength="' + n(v >= 10 ? 1.36 : 0.66) + '" lengthAdjust="spacingAndGlyphs" fill="#eceef0">' + v + '</text></g>';
  });
  /* Date window at 3: silver frame 3.96 x 2.72 mm, aperture 2.56 x 1.88 mm, pale disc, 13. */
  var fx0 = 9.0, fx1 = 12.96, fy0 = -1.36, fy1 = 1.36;
  var ax0 = 9.70, ax1 = 12.26, ay0 = -0.94, ay1 = 0.94;
  var bo = 0.16;
  s += '<g data-voyager="date" data-date="3">' +
    '<rect x="' + n(fx0) + '" y="' + n(fy0) + '" width="' + n(fx1 - fx0) + '" height="' + n(fy1 - fy0) +
    '" rx="' + n(0.12) + '" fill="url(#voyFrame)" stroke="#0a0b0d" stroke-width="' + n(0.1) + '"/>' +
    '<rect x="' + n(fx0 + 0.08) + '" y="' + n(fy0 + 0.08) + '" width="' + n(fx1 - fx0 - 0.16) + '" height="' + n(fy1 - fy0 - 0.16) +
    '" rx="' + n(0.06) + '" fill="none" stroke="#ffffff" stroke-opacity=".28" stroke-width="' + n(0.06) + '"/>' +
    '<polygon points="' + n(fx0 + bo) + ',' + n(fy0 + bo) + ' ' + n(fx1 - bo) + ',' + n(fy0 + bo) + ' ' +
      n(ax1) + ',' + n(ay0) + ' ' + n(ax0) + ',' + n(ay0) + '" fill="#6b665f"/>' +
    '<polygon points="' + n(fx0 + bo) + ',' + n(fy0 + bo) + ' ' + n(ax0) + ',' + n(ay0) + ' ' +
      n(ax0) + ',' + n(ay1) + ' ' + n(fx0 + bo) + ',' + n(fy1 - bo) + '" fill="#e9e1d1"/>' +
    '<polygon points="' + n(fx1 - bo) + ',' + n(fy0 + bo) + ' ' + n(fx1 - bo) + ',' + n(fy1 - bo) + ' ' +
      n(ax1) + ',' + n(ay1) + ' ' + n(ax1) + ',' + n(ay0) + '" fill="#b6b0a6"/>' +
    '<polygon points="' + n(ax0) + ',' + n(ay1) + ' ' + n(ax1) + ',' + n(ay1) + ' ' +
      n(fx1 - bo) + ',' + n(fy1 - bo) + ' ' + n(fx0 + bo) + ',' + n(fy1 - bo) + '" fill="#d8d2c8"/>' +
    '<rect x="' + n(ax0) + '" y="' + n(ay0) + '" width="' + n(ax1 - ax0) + '" height="' + n(ay1 - ay0) +
    '" fill="url(#voyDateDisc)"/>' +
    '<rect x="' + n(ax0) + '" y="' + n(ay0) + '" width="' + n(ax1 - ax0) + '" height="' + n(0.16) + '" fill="#141820" opacity=".38"/>' +
    '<rect x="' + n(ax0) + '" y="' + n(ay0) + '" width="' + n(ax1 - ax0) + '" height="' + n(ay1 - ay0) +
    '" fill="none" stroke="#12151b" stroke-width="' + n(0.08) + '"/>' +
    '<text x="' + n(10.98) + '" y="' + n(0.03) + '" text-anchor="middle" dominant-baseline="central" ' +
    'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="' + n(1.95) +
    '" textLength="' + n(1.56) + '" lengthAdjust="spacingAndGlyphs" fill="' + (blue ? '#10151d' : '#1b2034') + '">' +
    (dl.voyagerDate || '13') + '</text>' +
    '</g>';
  function baton(dx, yOut, yTipTop, yTipApex, hw, lw) {
    var yLumeTop = yOut + 0.20, yLumeBot = yTipTop + 0.08;
    var bodyEnd = yTipTop + 0.12;
    var g = '<rect x="' + n(dx - hw) + '" y="' + n(yOut) + '" width="' + n(2 * hw) + '" height="' + n(bodyEnd - yOut) +
      '" rx="' + n(0.26) + '" fill="url(#voySilver)" stroke="' + shadow + '" stroke-width="' + n(0.09) + '"/>' +
      '<rect x="' + n(dx - hw + 0.10) + '" y="' + n(yOut + 0.10) + '" width="' + n(2 * (hw - 0.10)) + '" height="' + n(bodyEnd - yOut - 0.20) +
      '" rx="' + n(0.18) + '" fill="#0c0e10"/>' +
      '<path d="M' + n(dx - lw + 0.22) + ',' + n(yLumeTop) +
      ' Q' + n(dx - lw) + ',' + n(yLumeTop) + ' ' + n(dx - lw) + ',' + n(yLumeTop + 0.22) +
      ' L' + n(dx - lw) + ',' + n(yLumeBot - 0.06) + ' L' + n(dx - lw + 0.06) + ',' + n(yLumeBot) +
      ' L' + n(dx + lw - 0.06) + ',' + n(yLumeBot) + ' L' + n(dx + lw) + ',' + n(yLumeBot - 0.06) +
      ' L' + n(dx + lw) + ',' + n(yLumeTop + 0.22) +
      ' Q' + n(dx + lw) + ',' + n(yLumeTop) + ' ' + n(dx + lw - 0.22) + ',' + n(yLumeTop) + ' Z"' +
      ' fill="url(#voyLume)" stroke="#131518" stroke-width="' + n(0.05) + '"/>' +
      '<line x1="' + n(dx - hw + 0.09) + '" y1="' + n(yOut + 0.35) + '" x2="' + n(dx - hw + 0.09) + '" y2="' + n(bodyEnd - 0.30) +
      '" stroke="#ffffff" stroke-opacity=".5" stroke-width="' + n(0.07) + '"/>' +
      '<polygon points="' + n(dx - hw) + ',' + n(yTipTop) + ' ' + n(dx) + ',' + n(yTipTop) + ' ' + n(dx) + ',' + n(yTipApex) +
      '" fill="#e9ebee"/>' +
      '<polygon points="' + n(dx) + ',' + n(yTipTop) + ' ' + n(dx + hw) + ',' + n(yTipTop) + ' ' + n(dx) + ',' + n(yTipApex) +
      '" fill="#9ba0a5"/>' +
      '<polygon points="' + n(dx - hw) + ',' + n(yTipTop) + ' ' + n(dx + hw) + ',' + n(yTipTop) + ' ' + n(dx) + ',' + n(yTipApex) +
      '" fill="none" stroke="' + shadow + '" stroke-width="' + n(0.09) + '" stroke-linejoin="round"/>' +
      '<line x1="' + n(dx) + '" y1="' + n(yTipTop + 0.08) + '" x2="' + n(dx) + '" y2="' + n(yTipApex + 0.20) +
      '" stroke="#ffffff" stroke-opacity=".7" stroke-width="' + n(0.07) + '"/>';
    return g;
  }
  function arrow(h) {
    var ptsOuter = [[-0.30, -12.54], [0.30, -12.54], [0.50, -12.28], [0.54, -11.62], [0.40, -11.34],
      [0, -10.55], [-0.40, -11.34], [-0.54, -11.62], [-0.50, -12.28]];
    var ptsDark = [[-0.24, -12.42], [0.24, -12.42], [0.40, -12.20], [0.43, -11.62], [0.32, -11.42],
      [0, -10.82], [-0.32, -11.42], [-0.43, -11.62], [-0.40, -12.20]];
    var ptsLume = [[-0.20, -12.34], [0.20, -12.34], [0.32, -12.16], [0.35, -11.66], [0.25, -11.48],
      [0, -11.14], [-0.25, -11.48], [-0.35, -11.66], [-0.32, -12.16]];
    function poly(pts, attrs) {
      return '<polygon points="' + pts.map(function (p) { return n(p[0]) + ',' + n(p[1]); }).join(' ') + '" ' + attrs + '/>';
    }
    return '<g transform="rotate(' + (h * 30) + ')" data-voyager-arrow="' + h + '">' +
      poly(ptsOuter, 'fill="url(#voySilver)" stroke="' + shadow + '" stroke-width="' + n(0.09) + '" stroke-linejoin="round"') +
      poly(ptsDark, 'fill="#0c0e10"') +
      poly(ptsLume, 'fill="url(#voyLume)" stroke="#131518" stroke-width="' + n(0.05) + '" stroke-linejoin="round"') +
      '<polygon points="' + n(-0.38) + ',' + n(-11.38) + ' ' + n(0) + ',' + n(-11.38) + ' ' + n(0) + ',' + n(-10.55) + '" fill="#e9ebee"/>' +
      '<polygon points="' + n(0) + ',' + n(-11.38) + ' ' + n(0.38) + ',' + n(-11.38) + ' ' + n(0) + ',' + n(-10.55) + '" fill="#9ba0a5"/>' +
      '<polygon points="' + n(-0.40) + ',' + n(-11.36) + ' ' + n(0.40) + ',' + n(-11.36) + ' ' + n(0) + ',' + n(-10.55) +
      '" fill="none" stroke="' + shadow + '" stroke-width="' + n(0.08) + '" stroke-linejoin="round"/>' +
      '<line x1="0" y1="' + n(-11.30) + '" x2="0" y2="' + n(-10.66) + '" stroke="#ffffff" stroke-opacity=".65" stroke-width="' + n(0.07) + '"/>' +
      '</g>';
  }
  [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) { s += arrow(h); });
  [6, 9].forEach(function (h) {
    s += '<g transform="rotate(' + (h * 30) + ')" data-voyager-baton="' + h + '">' +
      baton(0, -12.50, -9.56, -8.36, 0.64, 0.42) + '</g>';
  });
  s += '<g data-voyager-double="12">' +
    baton(-0.82, -13.62, -10.78, -9.50, 0.62, 0.40) +
    baton(0.82, -13.62, -10.78, -9.50, 0.62, 0.40) + '</g>';
  /* Watch-Supply monogram: serif I through an ellipse, 2.7 x 3.0 mm, with a dark drop edge. */
  function logoParts(fill, stroke, sw) {
    var edge = stroke ? ' stroke="' + stroke + '" stroke-width="' + n(sw) + '"' : '';
    return '<ellipse cx="0" cy="' + n(-0.04) + '" rx="' + n(1.25) + '" ry="' + n(0.86) +
      '" fill="none" stroke="' + fill + '" stroke-width="' + n(0.20) + '"' + (stroke ? ' data-s="1"' : '') + '/>' +
      '<rect x="' + n(-0.42) + '" y="' + n(-1.45) + '" width="' + n(0.84) + '" height="' + n(0.22) + '" rx="' + n(0.03) + '" fill="' + fill + '"' + edge + '/>' +
      '<rect x="' + n(-0.17) + '" y="' + n(-1.27) + '" width="' + n(0.34) + '" height="' + n(2.54) + '" fill="' + fill + '"' + edge + '/>' +
      '<rect x="' + n(-0.42) + '" y="' + n(1.23) + '" width="' + n(0.84) + '" height="' + n(0.22) + '" rx="' + n(0.03) + '" fill="' + fill + '"' + edge + '/>';
  }
  s += '<g data-voyager="logo" transform="translate(0,' + n(-5.88) + ')">' +
    '<g transform="translate(' + n(0.10) + ',' + n(0.14) + ')" opacity="' + (blue ? '.55' : '.78') + '">' +
    logoParts(blue ? '#d5e2f0' : '#0a0f1e', '', 0) + '</g>' +
    logoParts(blue ? 'url(#voyLogoBlue)' : 'url(#voyLogo)', blue ? '#dce8f4' : '#0d1424', blue ? 0.045 : 0.04) + '</g>';
  /* AUTOMATIC / MOVEMENT in white, GMT in red, centred below the hands. */
  s += '<g data-voyager="text" font-family="Arial, Helvetica, sans-serif" font-weight="600" text-anchor="middle">' +
    '<text x="' + n(0.05) + '" y="' + n(4.66) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(4.15) + '" lengthAdjust="spacingAndGlyphs" fill="' + shadow + '" opacity=".55">AUTOMATIC</text>' +
    '<text x="0" y="' + n(4.60) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(4.15) + '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">AUTOMATIC</text>' +
    '<text x="' + n(0.05) + '" y="' + n(5.73) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(4.22) + '" lengthAdjust="spacingAndGlyphs" fill="' + shadow + '" opacity=".55">MOVEMENT</text>' +
    '<text x="0" y="' + n(5.67) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(4.22) + '" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">MOVEMENT</text>' +
    '<text x="' + n(0.05) + '" y="' + n(6.75) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(1.62) + '" lengthAdjust="spacingAndGlyphs" fill="' + shadow + '" opacity=".55">GMT</text>' +
    '<text x="0" y="' + n(6.69) + '" dominant-baseline="central" font-size="' + n(0.78) + '" textLength="' + n(1.62) + '" lengthAdjust="spacingAndGlyphs" fill="' + red + '">GMT</text>' +
    '</g>';
  return s;
}

function dialIndexSvg(dl, rr) {
  if (dl.namokiPandaKit) return dialPandaNamokiMarkersSvg(dl, rr);
  if (dl.voyagerKit) return dialVoyagerMarkersSvg(dl, rr);
  if (dl.ajuiceSalmonKit) return dialAjuiceSalmonMarkersSvg(dl, rr);
  if (dl.waffleKit) return dialWaffleMarkersSvg(dl, rr);
  if (dl.gsDressKit) return dialGsDressMarkersSvg(dl, rr);
  if (dl.greenFumeKit) return dialGreenFumeMarkersSvg(dl, rr);
  if (dl.revPandaKit) return dialRevPandaMarkersSvg(dl, rr);
  if (dl.chronoOnyxKit) return dialChronoOnyxMarkersSvg(dl, rr);
  if (dl.chronoBlueKit) return dialChronoBlueMarkersSvg(dl, rr);
  if (dl.chrono7750Kit) return dialChrono7750MarkersSvg(dl, rr);
  if (dl.swiss7750Kit) return dialSwiss7750MarkersSvg(dl, rr);
  if (dl.whiteMatKit) return dialWhiteMatMarkersSvg(dl, rr);
  if (dl.weezRadialKit) return dialWeezRadialMarkersSvg(dl, rr);
  if (dl.fieldKit) return dialFieldMarkersSvg(dl, rr);
  if (dl.expKit) return dialExplorerMarkersSvg(dl, rr);
  if (dl.sunDiveKit) return dialSunDiveMarkersSvg(dl, rr);
  if (dl.sterileKit) return dialSterileMarkersSvg(dl, rr);
  if (dl.giltKit) return dialGiltMarkersSvg(dl, rr);
  if (dl.khakiKit) return dialKhakiMarkersSvg(dl);
  if (dl.blgKit) return dialBlgMarkersSvg(dl, rr);
  var st = dialMarkerStyle(dl);
  var accent = dl.accent;
  var ink = dialPrintInk(dl);
  var lume = dialLumeColor(dl.lume);
  var hidden = dialIndexHidden(dl);
  var rim = dialIndexRim(dl, rr);
  var regs = dl.subdials ? dialRegisters(dl) : null;
  var s = (dl && dl.batonPolished)
    ? '<defs><linearGradient id="dialBatonSilver" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#23282c"/><stop offset=".14" stop-color="#6a727a"/>' +
      '<stop offset=".28" stop-color="#d8dde1"/><stop offset=".4" stop-color="#4e565d"/>' +
      '<stop offset=".52" stop-color="#262b30"/><stop offset=".66" stop-color="#767e85"/>' +
      '<stop offset=".8" stop-color="#e4e8eb"/><stop offset=".92" stop-color="#596168"/>' +
      '<stop offset="1" stop-color="#22272b"/>' +
      '</linearGradient></defs>'
    : '';
  for (var i = 0; i < 12; i++) {
    var base = dialIndexBaseShape(dl, i, rim, st);
    if (base && !dialMarkerHitsRegisters(dl, base, regs)) {
      s += dialIndexMarkerSvg(base, dl, accent, ink, lume);
    }
    var marker = dialIndexShape(dl, i, rim, st);
    if (!marker || hidden[i]) continue;
    s += dialIndexMarkerSvg(marker, dl, accent, ink, lume);
  }
  return s + dialMarkerGroupsSvg(dl, rr, lume);
}

function dialGmtTrackSvg(dl, rr) {
  if (!dl.gmtTrack || dl.voyagerKit) return '';
  var ink = dialPrintInk(dl);
  if (dl.blgGmt) {
    var bInk = dl.trackInk || ink;
    var gs = '';
    var gNr = rr - 4.35;
    [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
      gs += '<g transform="rotate(' + (h * 30) + ')"><text y="' + (-gNr).toFixed(2) +
        '" text-anchor="middle" dominant-baseline="middle" font-size="1.32" font-family="ui-sans-serif,system-ui" ' +
        'font-weight="600" fill="' + bInk + '">' + (h * 2) + '</text></g>';
    });
    return gs;
  }
  var square = dialShapeOf(dl) === 'square';
  var gmtHalf = square ? dialGmtSquareHalf(rr) : 0;
  var gmtInset = rr - gmtHalf;
  var s = '';
  for (var i = 0; i < 24; i++) {
    var major = i % 6 === 0;
    if (!square) {
      s += '<line x1="0" y1="' + (-(rr - 4.5)) + '" x2="0" y2="' + (-(rr - 4.5 - (major ? 1.0 : 0.55))) + '" transform="rotate(' + (i * 15) + ')" stroke="' + ink + '" stroke-opacity="' + (major ? '.85' : '.36') + '" stroke-width="' + (major ? '.2' : '.1') + '"/>';
    } else {
      var pt = dialRimPoint(dl, rr, gmtInset, i * 15);
      var tick = major ? 1.0 : 0.55;
      s += '<line x1="' + dialRound3(pt.x) + '" y1="' + dialRound3(pt.y) + '" x2="' +
        dialRound3(pt.x + pt.nx * tick) + '" y2="' + dialRound3(pt.y + pt.ny * tick) +
        '" stroke="' + ink + '" stroke-opacity="' + (major ? '.85' : '.36') +
        '" stroke-width="' + (major ? '.2' : '.1') + '"/>';
    }
  }
  var labelY = square ? dialRound3(-(gmtHalf - 1.7)) : -(rr - 6.2);
  [0, 6, 12, 18].forEach(function (n) {
    s += '<g transform="rotate(' + (n * 15) + ')"><text y="' + labelY + '" text-anchor="middle" dominant-baseline="middle" font-size="1.5" font-family="ui-sans-serif,system-ui" fill="' + ink + '" fill-opacity=".82">' + (n === 0 ? '24' : n) + '</text></g>';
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
  var extraSlot = dialExtraWindowSlot(part);
  var hidden = dialIndexHidden(part);
  var printedMarks = false;
  var numerals = false;
  var applied = false;
  var numeralsRaised = dialProductionMethod(part, 'numerals') === 'applied';
  var rim = dialIndexRim(part);
  for (var i = 0; i < 12; i++) {
    var baseShape = dialIndexBaseShape(part, i, rim, st);
    if (baseShape && !dialMarkerHitsRegisters(part, baseShape, null)) {
      if (st.base === 'applied') applied = true;
      else printedMarks = true;
    }
    if (i === dateSlot || i === extraSlot || hidden[i] || !st.hours[i]) continue;
    var kind = st.slots[i] || st.base;
    if (!kind || kind === 'none') continue;
    if (kind === 'applied' || (kind === 'baton' && st.base === 'applied')) applied = true;
    else if (kind === 'roman' || kind === 'arabic') { if (!numeralsRaised) numerals = true; }
    else printedMarks = true;
  }
  function hex(v) { return String(v || '').toUpperCase(); }
  function ratio(c) { return c.toFixed(1) + ':1'; }
  function joinList(list) {
    if (list.length <= 1) return list[0] || '';
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  var extraColours = [];
  dialMarkerGroups(part).forEach(function (g) {
    var rimG = dialIndexRim(part);
    var drawn = g.hours.some(function (i) { return !!dialGroupMarker(part, i, g, rimG); });
    if (!drawn) return;
    if (g.metal) {
      var gColour = g.type === 'applied' ? dialRaisedTone(g.metal, dialIndexFinish(part)) : g.metal;
      if (extraColours.indexOf(gColour) < 0) extraColours.push(gColour);
    } else if (g.type === 'applied') applied = true;
    else printedMarks = true;
  });
  var decorations = dialDecorations(part);
  var decoRaised = dialProductionMethod(part, 'decorations') === 'applied';
  decorations.forEach(function (dc) {
    if (!dc.metal) return;
    var dcColour = decoRaised ? dialRaisedTone(dc.metal, dialArtFinish(part)) : dc.metal;
    if (extraColours.indexOf(dcColour) < 0) extraColours.push(dcColour);
  });

  var inkC = dialContrast(ink, base);
  if (inkC !== null && inkC < DIAL_INK_CONTRAST) {
    var msg = (part.ink ? 'Print ink ' : 'Print ink (matched to the index colour) ') + hex(ink) +
      ' is only ' + ratio(inkC) + ' against the base ' + hex(base) +
      ' (below ' + DIAL_INK_CONTRAST + ':1).';
    var uses = [];
    if (printedMarks) uses.push('printed markers');
    if (numerals) uses.push('printed numerals');
    if (part.track !== false && dialProductionMethod(part, 'track') !== 'applied') uses.push('the minute track');
    if (part.gmtTrack) uses.push('the 24-hour track');
    if (!decoRaised && decorations.some(function (dc) { return !dc.metal; })) uses.push('the decorations');
    if (dialSector(part) !== 'none') uses.push('the sector dial');
    if (uses.length) msg += ' It will look faint on ' + joinList(uses) + '.';
    var textInk = dialTextInk(part);
    if (dialProductionMethod(part, 'text') !== 'applied' &&
        dialTextLines(part).some(function (l) { return !!l.text; }) && textInk &&
        String(textInk).toLowerCase() !== String(ink || '').toLowerCase()) {
      msg += ' Text switches to ' + hex(textInk) + ' so it stays readable.';
    }
    notes.push(msg);
  }

  var indexPaint = dialIndexPaint(part, part.accent);
  var notedColours = [];
  if (applied) {
    var markerC = dialContrast(indexPaint, base);
    if (markerC !== null && markerC < DIAL_INK_CONTRAST) {
      notes.push('Applied markers ' + hex(indexPaint) + ' are only ' + ratio(markerC) +
        ' against the base ' + hex(base) + ' (below ' + DIAL_INK_CONTRAST + ':1).');
      notedColours.push(String(indexPaint || '').toLowerCase());
    }
  }
  extraColours.forEach(function (colour) {
    if (applied && String(colour || '').toLowerCase() === String(indexPaint || '').toLowerCase()) return;
    var c = dialContrast(colour, base);
    if (c !== null && c < DIAL_INK_CONTRAST) {
      notes.push('Extra marker or decoration colour ' + hex(colour) + ' is only ' + ratio(c) +
        ' against the base ' + hex(base) + ' (below ' + DIAL_INK_CONTRAST + ':1).');
      notedColours.push(String(colour || '').toLowerCase());
    }
  });
  if (dialRaisedArtPaintUsed(part)) {
    var artPaint = dialArtPaint(part);
    var artC = dialContrast(artPaint, base);
    if (artC !== null && artC < DIAL_INK_CONTRAST &&
        notedColours.indexOf(String(artPaint || '').toLowerCase()) < 0) {
      notes.push('Raised artwork ' + hex(artPaint) + ' is only ' + ratio(artC) +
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
  function add(marker, hourIndex, word) {
    if (!marker) return;
    var hour = dialHourLabel(hourIndex);
    if (marker.shape === 'circle') {
      out.push({ type: 'circle', hour: hourIndex, x: marker.circle.x, y: marker.circle.y,
        r: marker.circle.r, label: 'the ' + hour + " o'clock " + word });
    } else if (marker.shape === 'box') {
      out.push({ type: 'box', hour: hourIndex, label: 'the ' + hour + " o'clock " + word,
        box: marker.box });
    } else {
      out.push({ type: 'poly', hour: hourIndex, points: marker.points,
        label: 'the ' + hour + " o'clock " + word });
    }
  }
  for (var i = 0; i < 12; i++) {
    if (hidden[i]) continue;
    var marker = dialIndexShape(part, i, rim, st);
    if (!marker) continue;
    var word = marker.shape === 'box' ? 'numeral'
      : marker.kind === 'triangle' ? 'triangle' : marker.kind === 'dots' ? 'dot' : 'marker';
    add(marker, i, word);
  }
  dialMarkerGroups(part).forEach(function (g) {
    var word = g.type === 'triangle' ? 'triangle' : g.type === 'dots' ? 'extra dot' : 'extra baton';
    g.hours.forEach(function (i) {
      add(dialGroupMarker(part, i, g, rim), i, word);
    });
  });
  dialSectorNumeralsList(part, part.dia / 2).forEach(function (n) {
    out.push({ type: 'box', hour: n.hour, label: 'the ' + n.value + " o'clock sector numeral",
      box: n.box });
  });
  return out;
}

function dialLayoutExtraBox(part) {
  if (dialExtraWindow(part) === 'none') return null;
  var rr = part.dia / 2, cy = rr * 0.46;
  return { left: -3.1, right: 3.1, top: cy - 1.6, bottom: cy + 1.6 };
}

function dialLayoutDateBox(part) {
  var rr = part.dia / 2;
  var d = part.date;
  var dw = dialDateWindow(part, rr);
  if (dw) {
    var hw = dw.w / 2 + dw.fw, hh = dw.h / 2 + dw.fw;
    return { left: dw.cx - hw, right: dw.cx + hw, top: dw.cy - hh, bottom: dw.cy + hh };
  }
  if (d === 'date3') return { left: rr * 0.46, right: rr * 0.46 + 3.4, top: -1.45, bottom: 1.25 };
  if (d === 'daydate3') return { left: rr * 0.3, right: rr * 0.3 + 6.3, top: -1.45, bottom: 1.25 };
  if (d === 'date6') {
    var wy6 = rr * 0.46;
    return { left: -1.7, right: 1.7, top: wy6 - 1.45, bottom: wy6 + 1.25 };
  }
  if (d === 'date430') {
    var wx = rr * 0.515, wy = rr * 0.515;
    var half = (3.3 + 2.1) / (2 * Math.SQRT2);
    return { left: wx - half, right: wx + half, top: wy - half, bottom: wy + half };
  }
  return null;
}

/* The maker cuts the aperture opening; the frame is decoration only. The layout box
 * includes the frame so wording and markers clear it, while the guides and exported
 * artwork cut the opening itself. */
function dialDateCutBox(part) {
  var rr = part.dia / 2;
  var dw = dialDateWindow(part, rr);
  if (dw) {
    return { left: dw.cx - dw.w / 2, right: dw.cx + dw.w / 2,
      top: dw.cy - dw.h / 2, bottom: dw.cy + dw.h / 2 };
  }
  return dialLayoutDateBox(part);
}

/* The lower logo sits at 6 o'clock; on a 6-9-12 face that band belongs to the 6 register,
 * so it moves just below the centre, inside the clear disc. */
function dialLogo2Placement(subdials) {
  return subdials === '6912' ? 'center' : 'bottom';
}
function dialLogo2Y(dl, rr) {
  return dl.subdials === '6912' ? rr * 0.18 : rr * 0.72;
}

function dialLayoutLogoBox(part, lower) {
  var l = lower ? part.logo2 : part.logo;
  if (!l || !l.data) return null;
  var rr = part.dia / 2;
  var pos = lower ? dialLogo2Placement(part.subdials) : dialLogoPlacement(l.pos, part.subdials);
  var w = lower ? dialLogoWidth({ size: l.size || 4, pos: pos, w: l.w, h: l.h }, part) : dialLogoWidth(l, part);
  var ratio = (l.w && l.h) ? l.h / l.w : 1;
  var h = w * ratio;
  var cx = 0, cy = 0;
  if (pos === 'top') cy = -(rr * 0.72);
  else if (pos === 'bottom') cy = lower ? dialLogo2Y(part, rr) : rr * 0.72;
  else if (pos === 'center') cy = lower && part.subdials === '6912' ? rr * 0.18 : 0;
  else if (pos === 'custom') { cx = Number(l.x) || 0; cy = Number(l.y) || 0; }
  return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
}

function dialLayoutNotes(part) {
  if (!part) return [];
  var notes = [];
  var rr = part.dia / 2;
  var squareDial = dialShapeOf(part) === 'square';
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
  var extraBox = dialLayoutExtraBox(part);
  var extraId = dialExtraWindow(part);
  var logoBox = dialLayoutLogoBox(part);
  var logo2Box = dialLayoutLogoBox(part, true);
  var decorations = dialDecorations(part);
  function joinList(list) {
    if (list.length <= 1) return list[0] || '';
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }
  function decorationCorners(dc) {
    var hy = -dc.dist;
    return [[-dc.len / 2, hy - dc.thickness / 2], [dc.len / 2, hy - dc.thickness / 2],
      [dc.len / 2, hy + dc.thickness / 2], [-dc.len / 2, hy + dc.thickness / 2]]
      .map(function (pt) { return dialRotatePoint(pt[0], pt[1], dc.angle); });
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
    decorations.forEach(function (dc) {
      if (dc.kind === 'line') {
        if (dialConvexPolyBox(decorationCorners(dc), box)) add('the decoration line');
        return;
      }
      var inner, outer, name;
      if (dc.kind === 'ring') {
        var halfT = dc.thickness / 2, ringR = dc.dia / 2;
        inner = ringR - halfT;
        outer = ringR + halfT;
        name = 'the decoration ring';
      } else {
        var band = dialScaleGeometry(dc);
        inner = band.innerR;
        outer = band.outerR;
        name = 'the decoration scale';
      }
      var nx = box.left > 0 ? box.left : box.right < 0 ? -box.right : 0;
      var ny = box.top > 0 ? box.top : box.bottom < 0 ? -box.bottom : 0;
      var near = Math.sqrt(nx * nx + ny * ny);
      var fx = Math.max(Math.abs(box.left), Math.abs(box.right));
      var fy = Math.max(Math.abs(box.top), Math.abs(box.bottom));
      var far = Math.sqrt(fx * fx + fy * fy);
      if (near <= outer && inner <= far) add(name);
    });
    if (dialSector(part) !== 'none') {
      var sec = dialSectorGeometry(part, rr);
      var snx = box.left > 0 ? box.left : box.right < 0 ? -box.right : 0;
      var sny = box.top > 0 ? box.top : box.bottom < 0 ? -box.bottom : 0;
      var snear = Math.sqrt(snx * snx + sny * sny);
      var sfx = Math.max(Math.abs(box.left), Math.abs(box.right));
      var sfy = Math.max(Math.abs(box.top), Math.abs(box.bottom));
      var sfar = Math.sqrt(sfx * sfx + sfy * sfy);
      var sh = 0.09;
      var sectorHit = (snear <= sec.inner + sh && sfar >= sec.inner - sh) ||
        (snear <= sec.outer + sh && sfar >= sec.outer - sh);
      if (!sectorHit && dialSector(part) === 'cross') {
        sectorHit = (box.top <= sh && box.bottom >= -sh &&
            box.right >= -sec.inner && box.left <= sec.inner) ||
          (box.left <= sh && box.right >= -sh &&
            box.top <= sec.inner && box.bottom >= -sec.inner);
      }
      if (sectorHit) add('the sector lines');
    }
    if (dateBox && dialBoxesOverlap(box, dateBox)) add('the date window');
    if (extraBox && dialBoxesOverlap(box, extraBox)) {
      add('the ' + labelOf(DIAL_EXTRA_WINDOWS, extraId).toLowerCase() + ' window');
    }
    if (logoBox && dialBoxesOverlap(box, logoBox)) add('the logo');
    if (logo2Box && dialBoxesOverlap(box, logo2Box)) add('the lower logo');
    return hits;
  }

  if (extraId !== 'none') {
    var extraName = labelOf(DIAL_EXTRA_WINDOWS, extraId).toLowerCase();
    if (part.date === 'date6') {
      notes.push('The ' + extraName + " window and the date window both sit at 6 o'clock.");
    }
    if (part.subdials && dialHasRegisterAt(part.subdials, 180)) {
      notes.push('A register sits at 6 o\'clock under the ' + extraName + ' window.');
    }
  }

  var textPlacements = dialTextPlacements(part, rr);
  var lines = [];
  textPlacements.forEach(function (p) {
    var role = p.pos === '12' ? 'Brand text' : 'Sub text';
    if (part.curvedText) {
      var curved = dialCurvedTextBoxes(p.text, Math.abs(p.y), p.size, p.tracking, p.top);
      if (!curved.boxes.length) return;
      lines.push({ role: role, text: p.text.toUpperCase(), width: curved.width, boxes: curved.boxes });
      return;
    }
    var box = dialTextBox(p.text, p.size, p.tracking, 0, p.y);
    lines.push({ role: role, text: p.text.toUpperCase(), width: box.width, boxes: [box] });
  });
  lines.forEach(function (line) {
    var hits = [];
    line.boxes.forEach(function (box) {
      hitsFor(box).forEach(function (hit) { if (hits.indexOf(hit) < 0) hits.push(hit); });
    });
    if (!hits.length) return;
    notes.push(line.role + ' "' + line.text + '" is about ' + line.width.toFixed(1) +
      ' mm wide and runs into ' + joinList(hits) + '.');
  });
  decorations.forEach(function (dc) {
    if (dc.kind === 'line' && squareDial) {
      var lineClear = Math.min.apply(null, decorationCorners(dc).map(function (pt) {
        return dialEdgeClearance(part, rr, pt.x, pt.y);
      }));
      if (lineClear < -1e-6) {
        notes.push('The decoration line reaches ' +
          (lineClear > -0.05 ? 'less than 0.1' : (-lineClear).toFixed(1)) + ' mm past the dial edge.');
      }
      return;
    }
    var reach, what;
    if (dc.kind === 'ring') {
      reach = dc.dia / 2 + dc.thickness / 2;
      what = 'ring';
    } else if (dc.kind === 'line') {
      reach = Math.max.apply(null, decorationCorners(dc).map(function (pt) {
        return Math.sqrt(pt.x * pt.x + pt.y * pt.y);
      }));
      what = 'line';
    } else {
      reach = dialScaleGeometry(dc).outerR;
      what = labelOf(DIAL_DECORATION_TYPES, dc.kind).toLowerCase() + ' scale';
    }
    if (reach > rr + 1e-6) {
      var over = reach - rr;
      notes.push('The decoration ' + what + ' reaches ' +
        (over < 0.05 ? 'less than 0.1' : over.toFixed(1)) + ' mm past the dial edge (' +
        reach.toFixed(1) + ' mm from centre, ' + rr.toFixed(1) + ' mm radius).');
    }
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
      if (baseShape && !dialMarkerHitsRegisters(part, baseShape, null) && dialMarkerHitsBox(baseShape, numShape.box)) {
        batonHits.push(ni);
      }
    }
    var sizeWord = dialSizePct(part, 'numberSize') + '%';
    if (batonHits.length && baseLabel) {
      notes.push('Hour numerals at ' + sizeWord + ' overlap the ' + baseLabel + ' at ' +
        (batonHits.length === numBoxes.length ? 'every numbered position' : joinList(batonHits.map(dialHourLabel))) + '.');
    }
    var selfHits = [];
    for (var na = 0; na < numBoxes.length; na++) {
      for (var nb = na + 1; nb < numBoxes.length; nb++) {
        if (!dialBoxesOverlap(numBoxes[na].box, numBoxes[nb].box)) continue;
        [numBoxes[na].i, numBoxes[nb].i].forEach(function (idx) {
          if (selfHits.indexOf(idx) < 0) selfHits.push(idx);
        });
      }
    }
    if (selfHits.length) {
      selfHits.sort(function (a, b) { return a - b; });
      notes.push('Hour numerals at ' + sizeWord + ' overlap each other at ' +
        (selfHits.length === numBoxes.length ? 'every numbered position' : joinList(selfHits.map(dialHourLabel))) + '.');
    }
  }

  /* The minute track reaches inward by the longest tick it draws. A marker edge that lands
   * inside that tick band is drawn across the track. A marker that spans the whole band from
   * the rim (the standard baton) is left alone: it is under the printed track by design. The
   * band is measured as clearance from the dial edge, so a square dial follows its rounded
   * square and a round dial its circle. */
  if (part.track !== false && (part.pattern || 'none') !== 'squarewave') {
    var trackInset = dialTrackInset(part);
    var trackK = dialTrackSizePct(part) / 100;
    var trackDeep = trackInset + 0.8 * trackK;
    var skipClash = dialSkipTickHours(part);
    var clash = [];
    markers.forEach(function (m) {
      var minC = Infinity, maxC = -Infinity;
      if (m.type === 'circle') {
        if (squareDial) {
          for (var ci = 0; ci < 32; ci++) {
            var ca = ci * Math.PI / 16;
            var cc = dialEdgeClearance(part, rr, m.x + Math.cos(ca) * m.r, m.y + Math.sin(ca) * m.r);
            if (cc < minC) minC = cc;
            if (cc > maxC) maxC = cc;
          }
        } else {
          var cd = Math.sqrt(m.x * m.x + m.y * m.y);
          minC = rr - (cd + m.r); maxC = rr - (cd - m.r);
        }
      } else {
        var pts = m.type === 'box'
          ? [[m.box.left, m.box.top], [m.box.right, m.box.top],
            [m.box.right, m.box.bottom], [m.box.left, m.box.bottom]]
          : m.points;
        pts.forEach(function (pt) {
          var px = pt.x != null ? pt.x : pt[0];
          var py = pt.y != null ? pt.y : pt[1];
          var cl = dialEdgeClearance(part, rr, px, py);
          if (cl < minC) minC = cl;
          if (cl > maxC) maxC = cl;
        });
      }
      var inBand = (minC >= trackInset && minC <= trackDeep) ||
        (maxC >= trackInset && maxC <= trackDeep);
      if (inBand && skipClash.indexOf(m.hour) < 0 && clash.indexOf(m.hour) < 0) clash.push(m.hour);
    });
    if (clash.length) {
      clash.sort(function (a, b) { return a - b; });
      notes.push('The minute track runs into markers at ' + dialHoursText(clash) +
        '. Make the track smaller, move it in with Track inset, or move the markers with Marker spread.');
    }
  }

  var lumeUsed = false;
  var hiddenMarkers = dialIndexHidden(part);
  var lumeRim = dialIndexRim(part);
  var lumeExtraSlot = dialExtraWindowSlot(part);
  for (var i = 0; i < 12; i++) {
    var lumeBase = dialIndexBaseShape(part, i, lumeRim, st);
    if (st.base === 'applied' && lumeBase && !dialMarkerHitsRegisters(part, lumeBase, null)) lumeUsed = true;
    if (i === dateSlot || i === lumeExtraSlot || hiddenMarkers[i] || !st.hours[i]) continue;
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
    var hasPrint = textPlacements.length > 0 || part.track !== false || !!part.gmtTrack || !!part.subdials || markers.length > 0;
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
  if (dl && dl.subTextY != null && isFinite(Number(dl.subTextY))) return Number(dl.subTextY);
  var regs = dl && dl.subdials === '6912' ? dialRegisters(dl) : null;
  if (regs) return regs.dist + regs.r + rr * 0.06;
  if (dl && dl.date === 'date6') return rr * 0.28;
  return rr * 0.52;
}

function dialCurvedGlyphs(text, radius, size, spacing, top) {
  var str = String(text || '').toUpperCase();
  var out = { glyphs: [], total: 0 };
  if (!str || !(radius > 0)) return out;
  var widths = [];
  for (var i = 0; i < str.length; i++) {
    var w = dialTextWidth(str.charAt(i), size, 0);
    widths.push(w);
    out.total += w + (i < str.length - 1 ? spacing : 0);
  }
  var mid = top ? 0 : Math.PI;
  var dir = top ? 1 : -1;
  var pos = -out.total / 2;
  for (var j = 0; j < str.length; j++) {
    var theta = mid + dir * ((pos + widths[j] / 2) / radius);
    var deg = theta * 180 / Math.PI;
    out.glyphs.push({ ch: str.charAt(j), x: Math.sin(theta) * radius, y: -Math.cos(theta) * radius,
      rot: top ? deg : deg - 180, w: widths[j] });
    pos += widths[j] + spacing;
  }
  return out;
}

function dialCurvedTextSvg(text, radius, size, spacing, top, family, ink, opacity, bold, italic) {
  var layout = dialCurvedGlyphs(text, radius, size, spacing, top);
  return layout.glyphs.map(function (g) {
    return '<text x="' + g.x.toFixed(2) + '" y="' + g.y.toFixed(2) + '" transform="rotate(' +
      g.rot.toFixed(2) + ' ' + g.x.toFixed(2) + ' ' + g.y.toFixed(2) + ')" text-anchor="middle" ' +
      'dominant-baseline="middle" font-size="' + size.toFixed(2) + '" font-family="' + family +
      '" fill="' + ink + '" fill-opacity="' + opacity + '"' +
      (bold ? ' font-weight="700"' : '') + (italic ? ' font-style="italic"' : '') +
      '>' + dialEsc(g.ch) + '</text>';
  }).join('');
}

function dialCurvedTextBoxes(text, radius, size, spacing, top) {
  var layout = dialCurvedGlyphs(text, radius, size, spacing, top);
  var halfH = size * 0.55;
  var boxes = layout.glyphs.map(function (g) {
    var rad = g.rot * Math.PI / 180;
    var c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
    var hx = (g.w / 2) * c + halfH * s;
    var hy = (g.w / 2) * s + halfH * c;
    return { left: g.x - hx, right: g.x + hx, top: g.y - hy, bottom: g.y + hy };
  });
  return { width: layout.total, boxes: boxes };
}

function dialTextSvg(dl, rr) {
  if (dl && dl.whiteMatKit) return '';
  var lines = dialTextPlacements(dl, rr);
  var raised = dialProductionMethod(dl, 'text') === 'applied';
  var paint = raised ? dialArtPaint(dl) : null;
  var s = '';
  if (dl.curvedText === true) {
    lines.forEach(function (p) {
      s += dialCurvedTextSvg(p.text, Math.abs(p.y), p.size, p.tracking, p.top,
        p.fontFamily, raised ? paint : p.ink, p.opacity, p.bold, p.italic);
    });
    s = s ? '<g data-curved="1">' + s + '</g>' : '';
  } else {
    lines.forEach(function (p) {
      s += '<text y="' + p.y.toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
        p.size.toFixed(2) + '" letter-spacing="' + p.tracking.toFixed(2) + '" font-family="' + p.fontFamily +
        '" fill="' + (raised ? paint : p.ink) + '" fill-opacity="' + p.opacity + '"' +
        (p.bold ? ' font-weight="700"' : '') + (p.italic ? ' font-style="italic"' : '') +
        '>' + dialEsc(p.text.toUpperCase()) + '</text>';
    });
  }
      return raised && s ? '<g data-raised-art="1" data-raised-finish="' + dialArtFinish(dl) + '">' + s + '</g>' : s;
}

function dialLogoAppliedColour(dl) {
  var colour = dialRaisedColourText(dialArtMetal(dl));
  var finish = labelOf(DIAL_RAISED_FINISHES, dialArtFinish(dl)).toLowerCase();
  var follows = !dialInkHex(dl && dl.artMetal);
  return 'Applied — tinted ' + colour + ', ' + finish + ' finish' +
    (follows ? ' (follows index colour)' : '') + ' · one colour only';
}
/* The LOGO colour row words the raised tint for an applied logo and leaves a printed logo
 * as supplied. The build sheet shows the same words for an applied logo only. */
function dialLogoColourSpec(dl) {
  if (dialProductionMethod(dl, 'logo') === 'applied') return dialLogoAppliedColour(dl);
  return 'As supplied — confirm single-colour print or full colour';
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

function dialLogoOneSvg(dl, l, lower) {
  if (!l || !l.data) return '';
  var rr = dl.dia / 2;
  var pos = lower ? dialLogo2Placement(dl.subdials) : dialLogoPlacement(l.pos, dl.subdials);
  var w = lower ? dialLogoWidth({ size: l.size || 4, pos: pos, w: l.w, h: l.h }, dl) : dialLogoWidth(l, dl);
  var ratio = (l.w && l.h) ? l.h / l.w : 1;
  var h = w * ratio;
  var cx = 0, cy = 0;
  if (pos === 'top') cy = -(rr * 0.72);
  else if (pos === 'bottom') cy = lower ? dialLogo2Y(dl, rr) : rr * 0.72;
  else if (pos === 'center') cy = lower && dl.subdials === '6912' ? rr * 0.18 : 0;
  else if (pos === 'custom') { cx = Number(l.x) || 0; cy = Number(l.y) || 0; }
  var attrs = ' x="' + (cx - w / 2).toFixed(2) + '" y="' + (cy - h / 2).toFixed(2) +
    '" width="' + w.toFixed(2) + '" height="' + h.toFixed(2) +
    '" preserveAspectRatio="xMidYMid meet" href="' + dialEsc(l.data) +
    '" xlink:href="' + dialEsc(l.data) + '"' + (lower ? ' data-logo="lower"' : '');
  if (dialProductionMethod(dl, 'logo') !== 'applied') return '<image' + attrs + '/>';
  var finish = dialArtFinish(dl);
  var paint = dialArtPaint(dl);
  var fid = 'dialRaisedTint_' + paint.slice(1) + '_' + finish;
  return '<defs><filter id="' + fid + '" color-interpolation-filters="sRGB">' +
    '<feFlood flood-color="' + paint + '" result="tone"/>' +
    '<feComposite in="tone" in2="SourceAlpha" operator="in"/></filter></defs>' +
    '<g data-raised-art="1" data-raised-finish="' + finish + '"><image' + attrs +
    ' filter="url(#' + fid + ')"/></g>';
}

function dialLogoSvg(dl) {
  return dialLogoOneSvg(dl, dl.logo, false) + dialLogoOneSvg(dl, dl.logo2, true);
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

/* Bliger GMT wave dials: a dense horizontal wavy guilloche over the face. One wave
 * period wide and one row tall repeats across the dial, so the whole field is a tile.
 * A dark line and a light line just above it give the embossed look of the photo. The
 * tile has spare height around the wave so the strokes are not clipped, and the wave
 * path runs past both tile edges so the line joins cleanly. Light faces get a soft
 * shade; dark faces get a bright crest. */
function dialBlgWaveFieldSvg(dl, rr) {
  if (dl.blgKit !== 'wave') return '';
  var wave = 1.29;
  var row = 0.61;
  var amp = 0.16;
  var step = wave / 12;
  var d = '';
  for (var i = -2; i <= 14; i++) {
    var x = i * step;
    d += (i === -2 ? 'M' : 'L') + x.toFixed(2) + ' ' +
      (row / 2 + amp * Math.sin(2 * Math.PI * x / wave)).toFixed(2);
  }
  var lum = dialLuminance(dl.color);
  var lightFace = lum !== null && lum > 0.5;
  var darkFace = lum !== null && lum < 0.035;
  var dark = dialShade(dl.color, lightFace ? -0.36 : (darkFace ? -0.5 : -0.42));
  var hi = dialShade(dl.color, lightFace ? 0.4 : (darkFace ? 0.8 : 0.58));
  var darkOp = lightFace ? '.78' : (darkFace ? '.95' : '.9');
  var hiOp = lightFace ? '.8' : '1';
  return '<defs>' +
    '<clipPath id="blgWaveClip">' + dialOutlineSvg(dl) + '</clipPath>' +
    '<pattern id="blgWavePat" width="' + wave + '" height="' + row + '" patternUnits="userSpaceOnUse">' +
    '<path d="' + d + '" fill="none" stroke="' + hi + '" stroke-opacity="' + hiOp +
    '" stroke-width=".12" transform="translate(0 -.065)"/>' +
    '<path d="' + d + '" fill="none" stroke="' + dark + '" stroke-opacity="' + darkOp +
    '" stroke-width=".17"/></pattern></defs>' +
    '<g data-blg-wave="field" clip-path="url(#blgWaveClip)">' +
    '<rect x="' + (-rr) + '" y="' + (-rr) + '" width="' + (2 * rr) + '" height="' + (2 * rr) +
    '" fill="url(#blgWavePat)"/></g>';
}

/* Concentric wavy rings for the Cartier-style square dial: parallel rings that share one
 * four-lobe wave, r(angle) = r0 + amp * cos(4 * angle). The photo shows dense fine rings at
 * about 0.30 mm spacing; a dark pass and a light pass .09 mm off it give the embossed look. */
function dialSquareWaveRings(rr, step, amp) {
  var samples = 96;
  var d = '';
  for (var r0 = step; r0 <= rr; r0 += step) {
    for (var i = 0; i <= samples; i++) {
      var a = i / samples * Math.PI * 2;
      var r = r0 + amp * Math.cos(4 * a);
      d += (i ? 'L' : 'M') + (Math.sin(a) * r).toFixed(2) + ' ' + (-Math.cos(a) * r).toFixed(2);
    }
    d += 'Z';
  }
  return d;
}

/* A Cartier-style square dial: a wavy-ring inner square bounded by a square 60-minute rail
 * track, with the outer band left for the numerals. The track follows the minute track switch,
 * so turning the track off leaves the panel on its own. `squareWaveStyle: 'rings'` selects the
 * measured concentric wavy field; other designs keep the sunburst rays. */
function dialSquareWaveSvg(dl, rr, step, depth) {
  var wavy = dl.squareWaveStyle === 'rings';
  var panel = Math.round(rr * (wavy ? 0.54 : 0.55) * 100) / 100;
  var outer = Math.round(rr * (wavy ? 0.60 : 0.625) * 100) / 100;
  var corner = Math.round(rr * 0.055 * 100) / 100;
  var ink = dialPrintInk(dl) || '#1d2126';
  var d = wavy ? dialSquareWaveRings(rr * 1.45, 0.3, 0.11) : dialPatternRays(rr * 1.45, step);
  var s = '<defs>' +
    '<clipPath id="dialPatternClip">' + dialOutlineSvg(dl) + '</clipPath>' +
    '<clipPath id="dialSquareWaveClip"><rect x="' + (-panel) + '" y="' + (-panel) + '" width="' +
      (2 * panel) + '" height="' + (2 * panel) + '" rx="' + corner + '" ry="' + corner + '"/></clipPath>' +
    '</defs>' +
    '<g clip-path="url(#dialPatternClip)">';
  if (wavy) {
    s += '<g fill="none" data-square-wave-rings="field">' +
      '<path d="' + d + '" stroke="' + dialShade(dl.color, -0.45) + '" stroke-opacity=".28" stroke-width="0.16"/>' +
      '<path d="' + d + '" stroke="' + dialShade(dl.color, 0.5) + '" stroke-opacity=".22" stroke-width="0.11" transform="translate(0.09 -0.09)"/>' +
      '</g>';
  }
  s += '<rect x="' + (-panel) + '" y="' + (-panel) + '" width="' + (2 * panel) + '" height="' + (2 * panel) +
      '" rx="' + corner + '" ry="' + corner + '" fill="#fff" fill-opacity=".14"/>' +
    '<g clip-path="url(#dialSquareWaveClip)" fill="none" stroke-linecap="round">' +
    '<path d="' + d + '" stroke="' + dialShade(dl.color, -0.45) + '" stroke-opacity="' +
      (wavy ? '0.72' : (0.55 * depth).toFixed(2)) + '" stroke-width="0.16"/>' +
    '<path d="' + d + '" stroke="' + dialShade(dl.color, 0.5) + '" stroke-opacity="' +
      (wavy ? '0.62' : (0.5 * depth).toFixed(2)) + '" stroke-width="0.11" transform="translate(0.09 -0.09)"/>' +
    '</g>';
  if (dl.track !== false) {
    var tickW = wavy ? '0.34' : '0.16';
    s += '<g fill="none" stroke="' + ink + '" stroke-width="' + (wavy ? '0.20' : '0.18') + '" stroke-opacity=".9">' +
      '<rect x="' + (-outer) + '" y="' + (-outer) + '" width="' + (2 * outer) + '" height="' + (2 * outer) +
        '" rx="' + corner + '" ry="' + corner + '"/>' +
      '<rect x="' + (-panel) + '" y="' + (-panel) + '" width="' + (2 * panel) + '" height="' + (2 * panel) +
        '" rx="' + corner + '" ry="' + corner + '"/>' +
      '</g>';
    var straight = panel - corner;
    for (var k = 1; k < 16; k++) {
      var t = (-straight + (k / 16) * 2 * straight).toFixed(2);
      s += '<line x1="' + t + '" y1="' + (-panel) + '" x2="' + t + '" y2="' + (-outer) + '" stroke="' + ink + '" stroke-width="' + tickW + '" stroke-opacity=".85"/>' +
        '<line x1="' + t + '" y1="' + panel + '" x2="' + t + '" y2="' + outer + '" stroke="' + ink + '" stroke-width="' + tickW + '" stroke-opacity=".85"/>' +
        '<line x1="' + (-panel) + '" y1="' + t + '" x2="' + (-outer) + '" y2="' + t + '" stroke="' + ink + '" stroke-width="' + tickW + '" stroke-opacity=".85"/>' +
        '<line x1="' + panel + '" y1="' + t + '" x2="' + outer + '" y2="' + t + '" stroke="' + ink + '" stroke-width="' + tickW + '" stroke-opacity=".85"/>';
    }
  }
  s += '</g>';
  return s;
}

/* The field, cut to the dial: one dark pass and one light pass .09 mm off it, which is what
 * reads as an engraved line rather than a printed one. */
function dialPatternSvg(dl, rr) {
  var pattern = dl.pattern || 'none';
  if (pattern === 'none') return '';
  if (dl.face && dl.face.data) return '';
  var step = Math.max(2, Math.min(Number(dl.patternSpacing) || 4, 9));
  var depth = Math.max(0.2, Math.min(Number(dl.patternDepth) || 0.5, 0.9));
  if (pattern === 'squarewave') return dialSquareWaveSvg(dl, rr, step, depth);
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

/* ---------------- Bliger catalogue dial marks ----------------
 * The Bliger listings use markers and tracks the standard designer does not: framed V and
 * pennant markers, lume batons, wedge and dot sets, railroad minute rails, 05–60 numerals,
 * printed chapter bands and printed register scales. Each catalogue dial names its kit in
 * `blgKit` / `blgTrack` / `subScale`; the drawing reads those fields only, so every other
 * dial keeps the original look. */
function dialBlgLume(dl) {
  return (dl && dl.lumeColor) || dialLumeColor(dl && dl.lume) || '#d3e2b4';
}
function dialBlgMetal(dl) {
  return (dl && dl.markMetal) || (dl && dl.accent) || '#dfe4e9';
}
function dialBlgCirclePath(r) {
  return 'M' + (-r).toFixed(2) + ' 0a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' +
    (2 * r).toFixed(2) + ' 0a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' +
    (-2 * r).toFixed(2) + ' 0Z';
}
function dialBlgBandSvg(dl, rr) {
  var b = dl && dl.band;
  if (!b) return '';
  if (b.pattern === 'weave') {
    /* Weave outer ring: two rows of blocks, 60 blocks around. Outer and inner rows take
     * opposite colours in every block, and each block holds three thin radial bars with
     * dark gaps. The top black rim keeps the dial edge. */
    var wIn = Number(b.inner) || 12.72;
    var wMid = Number(b.mid) || 14.07;
    var wOut = Number(b.outer) || rr - 0.47;
    var wRed = b.red || '#c2413e', wWhite = b.white || '#eae8e2';
    var wGap = b.base || '#0f1012';
    function wPt(r, deg) {
      var a = deg * Math.PI / 180;
      return (Math.sin(a) * r).toFixed(2) + ' ' + (-Math.cos(a) * r).toFixed(2);
    }
    function wSector(r1, r2, a0, a1) {
      return '<path d="M' + wPt(r2, a0) + 'A' + r2.toFixed(2) + ' ' + r2.toFixed(2) + ' 0 0 1 ' + wPt(r2, a1) +
        'L' + wPt(r1, a1) + 'A' + r1.toFixed(2) + ' ' + r1.toFixed(2) + ' 0 0 0 ' + wPt(r1, a0) + 'Z"/>';
    }
    var w = '<path fill-rule="evenodd" fill="' + wGap + '" d="' + dialBlgCirclePath(wOut) +
      dialBlgCirclePath(wIn) + '"/>';
    var wBar = 1.45, wSep = 0.42, wLead = (6 - (3 * wBar + 2 * wSep)) / 2;
    for (var k = 0; k < 60; k++) {
      var oWhite = k % 2 === 0;
      for (var j = 0; j < 3; j++) {
        var a0 = k * 6 + wLead + j * (wBar + wSep);
        w += '<g fill="' + (oWhite ? wWhite : wRed) + '">' + wSector(wMid + 0.05, wOut, a0, a0 + wBar) + '</g>';
        w += '<g fill="' + (oWhite ? wRed : wWhite) + '">' + wSector(wIn, wMid - 0.05, a0, a0 + wBar) + '</g>';
      }
    }
    return w;
  }
  if (!b.color || !(Number(b.inner) > 0)) return '';
  return '<path fill-rule="evenodd" fill="' + b.color + '" d="' +
    dialBlgCirclePath(rr) + dialBlgCirclePath(Number(b.inner)) + '"/>';
}
function dialBlgTrackSvg(dl, rr) {
  var s = '';
  var i;
  if (dl.band && dl.band.track) {
    var b = dl.band;
    var bInk = b.track;
    var rOut = rr - 0.55;
    var rIn = Number(b.inner) + 0.5;
    if (b.dense) {
      for (i = 0; i < 300; i++) {
        var dMajor = i % 5 === 0;
        var dLen = dMajor ? 1.55 : 1.05;
        s += '<line x1="0" y1="' + (-rOut).toFixed(2) + '" x2="0" y2="' + (-(rOut - dLen)).toFixed(2) +
          '" transform="rotate(' + (i * 1.2).toFixed(1) + ')" stroke="' + bInk + '" stroke-width="' +
          (dMajor ? '.12' : '.075') + '" stroke-opacity="' + (dMajor ? '.95' : '.82') + '"/>';
      }
      s += '<circle r="' + (Number(b.circle) || (Number(b.inner) + 0.3)).toFixed(2) + '" fill="none" stroke="' +
        bInk + '" stroke-width=".09" stroke-opacity=".85"/>';
      return s;
    }
    for (i = 0; i < 60; i++) {
      var bMajor = i % 5 === 0;
      var lenO = bMajor ? 1.0 : 0.68;
      s += '<line x1="0" y1="' + (-rOut).toFixed(2) + '" x2="0" y2="' + (-(rOut - lenO)).toFixed(2) +
        '" transform="rotate(' + (i * 6) + ')" stroke="' + bInk + '" stroke-width="' +
        (bMajor ? '.2' : '.12') + '" stroke-opacity=".92"/>';
      if (b.double) {
        var lenI = bMajor ? 0.72 : 0.45;
        s += '<line x1="0" y1="' + (-rIn).toFixed(2) + '" x2="0" y2="' + (-(rIn + lenI)).toFixed(2) +
          '" transform="rotate(' + (i * 6) + ')" stroke="' + bInk + '" stroke-width="' +
          (bMajor ? '.17' : '.1') + '" stroke-opacity=".9"/>';
      }
    }
    if (b.double) {
      s += '<circle r="' + (rIn + 0.82).toFixed(2) + '" fill="none" stroke="' + bInk +
        '" stroke-width=".1" stroke-opacity=".6"/>';
    }
    return s;
  }
  var style = dl.blgTrack;
  if (!style) return '';
  var ink = dl.trackInk || dialPrintInk(dl);
  var edge = rr - dialTrackInset(dl);
  if (style === 'railroad') {
    var depth = Number(dl.trackDepth) || 1.1;
    var inner = edge - depth;
    s += '<circle r="' + edge.toFixed(2) + '" fill="none" stroke="' + ink + '" stroke-width=".22" stroke-opacity=".92"/>';
    s += '<circle r="' + inner.toFixed(2) + '" fill="none" stroke="' + ink + '" stroke-width=".18" stroke-opacity=".8"/>';
    for (i = 0; i < 60; i++) {
      var rMajor = i % 5 === 0;
      s += '<line x1="0" y1="' + (-edge).toFixed(2) + '" x2="0" y2="' + (-inner).toFixed(2) +
        '" transform="rotate(' + (i * 6) + ')" stroke="' + ink + '" stroke-width="' +
        (rMajor ? '.26' : '.14') + '" stroke-opacity="' + (rMajor ? '.95' : '.72') + '"/>';
    }
    return s;
  }
  if (style === 'ronda') {
    /* The Ronda dial carries 48 ticks and 12 minute numerals in the same outer band. Each
     * numeral takes the place of the tick at that minute. */
    var rEdge = rr - 0.76;
    for (i = 0; i < 60; i++) {
      if (i % 5 === 0) continue;
      s += '<line x1="0" y1="' + (-rEdge).toFixed(2) + '" x2="0" y2="' + (-(rEdge - 0.5)).toFixed(2) +
        '" transform="rotate(' + (i * 6) + ')" stroke="' + ink + '" stroke-width=".12" stroke-opacity=".85"/>';
    }
    var nr = rr - 1.34;
    for (i = 1; i <= 12; i++) {
      var val = i === 12 ? '60' : String(i * 5);
      s += '<g transform="rotate(' + ((i % 12) * 30) + ')">' +
        '<text x="0" y="' + (-nr).toFixed(2) + '" text-anchor="middle" dominant-baseline="central" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="1.06" fill="' + ink +
        '">' + val + '</text></g>';
    }
    return s;
  }
  for (i = 0; i < 60; i++) {
    var tMajor = i % 5 === 0;
    var tLen = tMajor ? 0.88 : 0.55;
    s += '<line x1="0" y1="' + (-edge).toFixed(2) + '" x2="0" y2="' + (-(edge - tLen)).toFixed(2) +
      '" transform="rotate(' + (i * 6) + ')" stroke="' + ink + '" stroke-width="' +
      (tMajor ? '.17' : '.1') + '" stroke-opacity="' + (tMajor ? '.9' : '.7') + '"/>';
  }
  return s;
}
function dialBlgLumeBaton(deg, rim, w, len, metal, lume, dx) {
  var off = dx || 0;
  var yTop = -(rim - 1.15);
  var lw = w * 0.66;
  var lh = len - 0.86;
  return '<g transform="rotate(' + deg + ')">' +
    '<rect x="' + (off - w / 2).toFixed(2) + '" y="' + yTop.toFixed(2) + '" width="' + w.toFixed(2) +
    '" height="' + len.toFixed(2) + '" rx="' + (w * 0.34).toFixed(2) + '" fill="' + metal +
    '" stroke="#151a20" stroke-opacity=".55" stroke-width=".16"/>' +
    (lume ? '<rect x="' + (off - lw / 2).toFixed(2) + '" y="' + (yTop + 0.43).toFixed(2) + '" width="' +
      lw.toFixed(2) + '" height="' + lh.toFixed(2) + '" rx="' + (lw * 0.28).toFixed(2) +
      '" fill="' + lume + '"/>' : '') +
    '</g>';
}
function dialBlgDot(deg, rim, r, metal, lume) {
  var cy = -(rim - 1.25 - r);
  return '<g transform="rotate(' + deg + ')">' +
    '<circle cy="' + cy.toFixed(2) + '" r="' + r.toFixed(2) + '" fill="' + metal +
    '" stroke="#151a20" stroke-opacity=".5" stroke-width=".14"/>' +
    (lume ? '<circle cy="' + cy.toFixed(2) + '" r="' + (r * 0.64).toFixed(2) + '" fill="' + lume + '"/>' : '') +
    '</g>';
}
function dialBlgSquareIn(deg, rim, metal, inner) {
  var w = 1.3, b = 0.26, yTop = -(rim - 1.3);
  return '<g transform="rotate(' + deg + ')" data-blg-square="' + (deg / 30) + '">' +
    '<rect x="' + (-w / 2).toFixed(2) + '" y="' + yTop.toFixed(2) + '" width="' + w.toFixed(2) +
    '" height="' + w.toFixed(2) + '" rx=".34" fill="' + metal +
    '" stroke="#151a20" stroke-opacity=".55" stroke-width=".16"/>' +
    '<rect x="' + (-(w / 2 - b)).toFixed(2) + '" y="' + (yTop + b).toFixed(2) + '" width="' +
    (w - 2 * b).toFixed(2) + '" height="' + (w - 2 * b).toFixed(2) + '" rx=".18" fill="' +
    (inner || '#141619') + '"/></g>';
}
function dialBlgTriangleIn(rim, metal, lume, baseIn) {
  var baseY = -(rim - (baseIn || 1.2));
  var apexY = baseY + 2.75;
  var half = 1.55;
  var cy = (baseY * 2 + apexY) / 3;
  function inner(px, py, k) {
    return [px * k, cy + (py - cy) * k];
  }
  function pts(a, b, c) {
    return a[0].toFixed(2) + ',' + a[1].toFixed(2) + ' ' + b[0].toFixed(2) + ',' + b[1].toFixed(2) +
      ' ' + c[0].toFixed(2) + ',' + c[1].toFixed(2);
  }
  var outer = [[-half, baseY], [half, baseY], [0, apexY]];
  var s = '<polygon points="' + pts(outer[0], outer[1], outer[2]) + '" fill="' + metal +
    '" stroke="#151a20" stroke-opacity=".55" stroke-width=".15"/>';
  if (lume) {
    var en = inner(0, apexY, 0.68);
    var a = inner(-half, baseY, 0.68), b = inner(half, baseY, 0.68);
    s += '<polygon points="' + pts(a, b, en) + '" fill="' + lume + '"/>';
  }
  return s;
}
/* Bliger floral emblem, drawn in the print ink. The caller scales and places it. */
function dialBlgEmblemSvg(ink) {
  return '<g data-blg-print="emblem" fill="none" stroke="' + ink +
    '" stroke-width=".15" stroke-linejoin="round">' +
    '<path d="M0,-1.3 L.32,-1.0 L.96,-1.0 L.96,-.32 L1.3,0 L.96,.32 L.96,1.0 L.32,1.0 L0,1.3 ' +
    'L-.32,1.0 L-.96,1.0 L-.96,.32 L-1.3,0 L-.96,-.32 L-.96,-1.0 L-.32,-1.0 Z"/>' +
    '<rect x="-.34" y="-.34" width=".68" height=".68" transform="rotate(45)"/>' +
    '<path d="M0,-.28 C.34,-.42 .34,-.82 0,-1.0 C-.34,-.82 -.34,-.42 0,-.28Z" transform="rotate(45)"/>' +
    '<path d="M0,-.28 C.34,-.42 .34,-.82 0,-1.0 C-.34,-.82 -.34,-.42 0,-.28Z" transform="rotate(135)"/>' +
    '<path d="M0,-.28 C.34,-.42 .34,-.82 0,-1.0 C-.34,-.82 -.34,-.42 0,-.28Z" transform="rotate(225)"/>' +
    '<path d="M0,-.28 C.34,-.42 .34,-.82 0,-1.0 C-.34,-.82 -.34,-.42 0,-.28Z" transform="rotate(315)"/>' +
    '</g>';
}

/* Bliger GMT wave dial print: the floral emblem and BLIGER wordmark at 12, then the
 * four-line GMT / AUTOMATIC / WATER RESISTANT / 100m/330ft block at 6. The GMT line is
 * copper-gold; the other lines use the dial print ink. */
function dialBlgWavePrintSvg(dl, ink) {
  var lightFace = (dialLuminance(dl.color) || 0) > 0.5;
  var gmtInk = lightFace ? '#b47743' : '#d5a66d';
  var lines = [
    ['GMT', 3.65, 1.12, gmtInk, 2.2],
    ['AUTOMATIC', 4.55, 1.12, ink, 6.7],
    ['WATER RESISTANT', 5.45, 1.12, ink, 10.4],
    ['100m/330ft', 6.33, 1.12, ink, 5.9]
  ];
  var s = '<g data-blg-wave-print="logo" transform="translate(0,-7.9)">' +
    '<g transform="scale(.95)">' + dialBlgEmblemSvg(ink) + '</g>' +
    '<text data-blg-print="brand" x="0" y="2.55" text-anchor="middle" dominant-baseline="middle" ' +
    'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="1.7" letter-spacing=".1" ' +
    'textLength="6.2" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">BLIGER</text></g>';
  s += '<g data-blg-wave-print="text6">';
  lines.forEach(function (L) {
    s += '<text data-blg-print="' + L[0] + '" x="0" y="' + L[1] + '" text-anchor="middle" ' +
      'dominant-baseline="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" ' +
      'font-size="' + L[2] + '" textLength="' + L[4] + '" lengthAdjust="spacingAndGlyphs" fill="' +
      L[3] + '">' + L[0] + '</text>';
  });
  return s + '</g>';
}

function dialBlgMarkersSvg(dl, rr) {
  var kit = dl.blgKit;
  if (!kit) return '';
  var rim = dialIndexRim(dl, rr);
  var metal = dialBlgMetal(dl);
  var lume = dialBlgLume(dl);
  var ink = dialPrintInk(dl);
  var dateSlot = dialDateSlot(dl);
  var s = '';
  var i;
  if (kit === 'roman') {
    /* The listing dials carry applied plain metal Roman numerals at the even hours and a
     * slim baton at the odd hours, each starting just inside the railroad track. */
    var rTop = -(rim - 1.95);
    var rH = 3.45;
    var rW = 0.70;
    var rGap = 0.44;
    var rEdge = '#151a20';
    var rHi = dialShade(metal, 0.22);
    function rPts(pts) {
      return pts.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' ');
    }
    function rBar(x1, y1, x2, y2, w) {
      var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len * w / 2, ny = dx / len * w / 2;
      return rPts([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]]);
    }
    function romanShape(ch, cx) {
      var top = rTop, bot = rTop + rH, o = '';
      if (ch === 'I') {
        o += '<polygon points="' + rPts([[cx - rW / 2, top], [cx + rW / 2, top], [cx + rW / 2, bot], [cx - rW / 2, bot]]) +
          '" fill="' + metal + '" stroke="' + rEdge + '" stroke-opacity=".55" stroke-width=".12"/>';
        o += '<line x1="' + (cx - rW * 0.22).toFixed(2) + '" y1="' + (top + 0.18).toFixed(2) + '" x2="' +
          (cx - rW * 0.22).toFixed(2) + '" y2="' + (bot - 0.18).toFixed(2) + '" stroke="' + rHi + '" stroke-width=".11" stroke-opacity=".65"/>';
      } else if (ch === 'V') {
        var vh = 0.82, vt = rW / Math.cos(Math.atan(vh / rH));
        var vp = [[cx - vh, top], [cx - vh + vt, top], [cx, bot - vt], [cx + vh - vt, top], [cx + vh, top], [cx, bot]];
        o += '<polygon points="' + rPts(vp) + '" fill="' + metal + '" stroke="' + rEdge +
          '" stroke-opacity=".55" stroke-width=".12" stroke-linejoin="round"/>';
      } else if (ch === 'X') {
        var xh = 0.84;
        o += '<polygon points="' + rBar(cx - xh + rW * 0.4, top, cx + xh - rW * 0.4, bot, rW) + '" fill="' + metal +
          '" stroke="' + rEdge + '" stroke-opacity=".55" stroke-width=".12"/>';
        o += '<polygon points="' + rBar(cx + xh - rW * 0.4, top, cx - xh + rW * 0.4, bot, rW) + '" fill="' + metal +
          '" stroke="' + rEdge + '" stroke-opacity=".55" stroke-width=".12"/>';
      }
      return o;
    }
    function romanWidth(ch) {
      return ch === 'V' ? 1.64 : ch === 'X' ? 1.68 : rW;
    }
    [0, 2, 4, 6, 8, 10].forEach(function (h) {
      if (h === dateSlot || h === dialExtraWindowSlot(dl)) return;
      var txt = dialRomanHour(dl, h);
      var total = 0, k;
      for (k = 0; k < txt.length; k++) total += romanWidth(txt.charAt(k)) + (k ? rGap : 0);
      var cur = -total / 2;
      var glyphs = '';
      for (k = 0; k < txt.length; k++) {
        var ch = txt.charAt(k);
        glyphs += romanShape(ch, cur + romanWidth(ch) / 2);
        cur += romanWidth(ch) + rGap;
      }
      s += '<g transform="rotate(' + (h * 30) + ')" data-blg-roman="' + txt + '">' + glyphs + '</g>';
    });
    [1, 3, 5, 7, 9, 11].forEach(function (h) {
      if (h === dateSlot || h === dialExtraWindowSlot(dl)) return;
      var top = rTop, len = 3.35, wo = 0.78, wi = 0.64;
      var bp = [[-wo / 2, top], [wo / 2, top], [wi / 2, top + len], [-wi / 2, top + len]];
      s += '<g transform="rotate(' + (h * 30) + ')" data-blg-baton="' + h + '">' +
        '<polygon points="' + rPts(bp) + '" fill="' + metal + '" stroke="' + rEdge +
        '" stroke-opacity=".55" stroke-width=".12" stroke-linejoin="round"/>' +
        '<line x1="-' + (wi * 0.18).toFixed(2) + '" y1="' + (top + 0.2).toFixed(2) + '" x2="-' +
        (wi * 0.18).toFixed(2) + '" y2="' + (top + len - 0.2).toFixed(2) + '" stroke="' + rHi +
        '" stroke-width=".11" stroke-opacity=".65"/></g>';
    });
    return s;
  }
  if (kit === 'swirl') {
    var dark = '#141a22';
    for (i = 0; i < 12; i++) {
      if (i === dateSlot) continue;
      if (i === 0) {
        var top = -(rim - 1.2), apex = top + 2.35;
        s += '<g transform="rotate(0)">' +
          '<path fill-rule="evenodd" fill="' + dark + '" stroke="' + metal + '" stroke-width=".34" stroke-linejoin="round" d="M' +
          (-1.65).toFixed(2) + ' ' + top.toFixed(2) + ' L' + (1.65).toFixed(2) + ' ' + top.toFixed(2) + ' L0 ' + apex.toFixed(2) +
          ' L' + (0.66).toFixed(2) + ' ' + top.toFixed(2) + ' L' + (-0.66).toFixed(2) + ' ' + top.toFixed(2) + ' Z"/>' +
          '<line x1="0" y1="' + apex.toFixed(2) + '" x2="0" y2="' + (apex + 1.3).toFixed(2) + '" stroke="' + metal +
          '" stroke-width=".42" stroke-linecap="round"/></g>';
      } else if (i === 6 || i === 9) {
        var pTop = -(rim - 1.15), pBot = pTop + 3.1;
        s += '<g transform="rotate(' + (i * 30) + ')">' +
          '<path fill="' + dark + '" stroke="' + metal + '" stroke-width=".34" stroke-linejoin="round" d="M' +
          (-0.98).toFixed(2) + ' ' + pTop.toFixed(2) + ' L' + (0.98).toFixed(2) + ' ' + pTop.toFixed(2) + ' L' +
          (0.46).toFixed(2) + ' ' + pBot.toFixed(2) + ' L' + (-0.46).toFixed(2) + ' ' + pBot.toFixed(2) + ' Z"/>' +
          '<line x1="0" y1="' + pBot.toFixed(2) + '" x2="0" y2="' + (pBot + 1.15).toFixed(2) + '" stroke="' + metal +
          '" stroke-width=".4" stroke-linecap="round"/></g>';
      } else {
        var rx = 1.0, ryTop = -(rim - 1.15), ryLen = 2.75;
        s += '<g transform="rotate(' + (i * 30) + ')"><rect x="' + (-rx).toFixed(2) + '" y="' + ryTop.toFixed(2) +
          '" width="' + (rx * 2).toFixed(2) + '" height="' + ryLen.toFixed(2) + '" rx=".78" fill="' + dark +
          '" stroke="' + metal + '" stroke-width=".34"/></g>';
      }
    }
    return s;
  }
  if (kit === 'vk63' && dl.blgHourBlocks) {
    s += '<defs>' +
      '<linearGradient id="blgBlockMetal" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#5d6469"/><stop offset=".22" stop-color="#e3e6e7"/>' +
      '<stop offset=".45" stop-color="#f8f8f7"/><stop offset=".62" stop-color="#8d9498"/>' +
      '<stop offset=".82" stop-color="#eef0f0"/><stop offset="1" stop-color="#666d72"/></linearGradient>' +
      '<radialGradient id="blgRegGrad" cx=".36" cy=".3" r=".85">' +
      '<stop offset="0" stop-color="#6f7374"/><stop offset=".35" stop-color="#4c5052"/>' +
      '<stop offset=".72" stop-color="#323638"/><stop offset="1" stop-color="#1d2124"/></radialGradient>' +
      '<radialGradient id="blgHoleGrad" cx=".4" cy=".35" r=".8">' +
      '<stop offset="0" stop-color="#8e9291"/><stop offset=".6" stop-color="#6a6e6d"/>' +
      '<stop offset="1" stop-color="#484c4c"/></radialGradient></defs>';
    for (i = 0; i < 12; i++) {
      s += '<g transform="rotate(' + (i * 30) + ')" data-blg-block="' + i + '">' +
        '<rect x="-.56" y="-15.32" width="1.12" height="1.45" rx=".08" fill="url(#blgBlockMetal)" ' +
        'stroke="#14181b" stroke-width=".12"/>' +
        '<line x1="-.15" y1="-15.2" x2="-.15" y2="-14" stroke="#4e5459" stroke-opacity=".55" stroke-width=".1"/>' +
        '<line x1=".22" y1="-15.2" x2=".22" y2="-14" stroke="#ffffff" stroke-opacity=".7" stroke-width=".08"/></g>';
    }
    if (dl.blgPrint === 'bliger') {
      s += '<g transform="translate(0,-9.88) scale(1.16)">' + dialBlgEmblemSvg(ink) + '</g>';
      s += '<text data-blg-print="brand" x="0" y="-7.25" text-anchor="middle" dominant-baseline="middle" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="2.0" letter-spacing=".1" ' +
        'textLength="7.3" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">BLIGER</text>';
      s += '<text data-blg-print="chronograph" x="0" y="-5.75" text-anchor="middle" dominant-baseline="middle" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="600" font-size="1.18" letter-spacing=".16" ' +
        'textLength="9.1" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">CHRONOGRAPH</text>';
    }
    if (dl.blgCentreHole) {
      s += '<g data-blg-hole="centre"><circle r="1.02" fill="url(#blgHoleGrad)" stroke="#2b2f30" stroke-width=".1"/>' +
        '<circle cx="-.3" cy="-.24" r=".16" fill="#a3a7a6" opacity=".5"/>' +
        '<circle cx=".28" cy=".22" r=".14" fill="#a3a7a6" opacity=".45"/>' +
        '<circle cx=".34" cy="-.32" r=".1" fill="#3f4343" opacity=".6"/>' +
        '<circle cx="-.22" cy=".36" r=".11" fill="#3f4343" opacity=".55"/></g>';
    }
    return s;
  }
  if (kit === 'batons' || kit === 'vk63' || kit === 'vk63dots') {
    var bw = kit === 'vk63dots' || kit === 'vk63' ? 1.48 : 1.32;
    var bl = kit === 'vk63dots' || kit === 'vk63' ? 3.1 : 2.92;
    for (i = 0; i < 12; i++) {
      if (i === dateSlot) continue;
      s += dialBlgLumeBaton(i * 30, rim, Number(dl.blgBatonW) || bw, bl, metal, lume, 0);
    }
    if (kit === 'vk63dots') {
      [-6.5, 6.5].forEach(function (deg) {
        s += '<g transform="rotate(' + deg + ')"><circle cy="' + (-(rim - 2.55)).toFixed(2) +
          '" r=".3" fill="' + lume + '" stroke="#151a20" stroke-opacity=".45" stroke-width=".1"/></g>';
      });
    }
    if (dl.blg12Dots) {
      [-6.5, 6.5].forEach(function (deg) {
        s += '<g transform="rotate(' + deg + ')"><circle cy="' + (-(rim - 3.65)).toFixed(2) +
          '" r=".41" fill="' + metal + '" stroke="#151a20" stroke-opacity=".45" stroke-width=".1"/>' +
          '<circle cy="' + (-(rim - 3.65)).toFixed(2) + '" r=".30" fill="' + lume + '"/></g>';
      });
    }
    if (dl.blgChronoPrint) {
      s += '<text data-blg-print="chronograph" x="0" y="-6.3" text-anchor="middle" dominant-baseline="middle" ' +
        'font-family="Arial, Helvetica, sans-serif" font-weight="500" font-size="1.08" letter-spacing=".12" ' +
        'textLength="8.8" lengthAdjust="spacingAndGlyphs" fill="' + ink + '">CHRONOGRAPH</text>';
    }
    return s;
  }
  if (kit === 'wave') {
    s += dialBlgLumeBaton(0, rim, 0.92, 3.0, metal, lume, -0.64);
    s += dialBlgLumeBaton(0, rim, 0.92, 3.0, metal, lume, 0.64);
    s += dialBlgLumeBaton(180, rim, 1.45, 3.15, metal, lume, 0);
    s += dialBlgLumeBaton(270, rim, 1.45, 3.15, metal, lume, 0);
    [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
      s += dialBlgDot(h * 30, rim, 1.02, metal, lume);
    });
    s += dialBlgWavePrintSvg(dl, ink);
    return s;
  }
  if (kit === 'ronda') {
    /* Bold slab-serif Roman numerals sit just inside the minute track, with the outer edge of
     * each numeral close to the minute numerals. A thin outline in the date-window frame colour
     * gives the applied look shown in the product photos. */
    var ronTop = -(rim - 2.02);
    var ronH = 2.25;
    var ronEdge = (dl.dateWindow && dl.dateWindow.frame) || '#151a20';
    var ronGap = 0.10;
    function ronRect(x, y, w, h) {
      return '<rect x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + w.toFixed(2) +
        '" height="' + h.toFixed(2) + '"/>';
    }
    function ronBar(x1, y1, x2, y2, w) {
      var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len * w / 2, ny = dx / len * w / 2;
      return '<polygon points="' + [x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny]
        .map(function (v) { return v.toFixed(2); }).join(' ') + '"/>';
    }
    function ronGlyph(ch) {
      var H = ronH, S = 0.18, T = 0.44, g = '';
      if (ch === 'I') {
        g += ronRect(-0.36, 0, 0.72, S) + ronRect(-0.36, H - S, 0.72, S) +
          ronRect(-T / 2, S, T, H - 2 * S);
      } else if (ch === 'V') {
        g += ronRect(-0.90, 0, 0.64, S) + ronRect(0.26, 0, 0.64, S) +
          ronRect(-0.28, H - S, 0.56, S) + ronBar(-0.58, 0.05, 0, H - 0.05, 0.42) +
          ronBar(0.58, 0.05, 0, H - 0.05, 0.42);
      } else if (ch === 'X') {
        g += ronRect(-1.02, 0, 0.64, S) + ronRect(0.38, 0, 0.64, S) +
          ronRect(-1.02, H - S, 0.64, S) + ronRect(0.38, H - S, 0.64, S) +
          ronBar(-0.66, 0.05, 0.66, H - 0.05, 0.42) +
          ronBar(0.66, 0.05, -0.66, H - 0.05, 0.42);
      }
      return '<g transform="translate(0 ' + ronTop.toFixed(2) + ')">' + g + '</g>';
    }
    function ronAdvance(ch) {
      return ch === 'V' ? 1.80 : ch === 'X' ? 2.04 : 0.72;
    }
    [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
      if (h === dateSlot || h === dialExtraWindowSlot(dl)) return;
      var txt = dialRomanHour(dl, h);
      var total = 0, k;
      for (k = 0; k < txt.length; k++) total += ronAdvance(txt.charAt(k)) + (k ? ronGap : 0);
      var cur = -total / 2, parts = '';
      for (k = 0; k < txt.length; k++) {
        var ch = txt.charAt(k), adv = ronAdvance(ch);
        parts += '<g transform="translate(' + (cur + adv / 2).toFixed(2) + ' 0)">' + ronGlyph(ch) + '</g>';
        cur += adv + ronGap;
      }
      s += '<g transform="rotate(' + (h * 30) + ')" data-blg-ronda-numeral="' + txt + '">' +
        '<g fill="' + ronEdge + '" stroke="' + ronEdge + '" stroke-width=".11" stroke-linejoin="round">' + parts + '</g>' +
        '<g fill="' + metal + '">' + parts + '</g></g>';
    });
    s += dialBlgLumeBaton(180, rim, 1.6, 3.15, metal, lume, 0);
    s += dialBlgLumeBaton(270, rim, 1.6, 3.15, metal, lume, 0);
    s += dialBlgTriangleIn(rim, metal, lume, 2.8);
    return s;
  }
  if (kit === 'vk64') {
    s += dialBlgTriangleIn(rim, metal, lume, 1.25);
    [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
      s += dialBlgDot(h * 30, rim, 1.08, metal, lume);
    });
    return s;
  }
  if (kit === 'carbon') {
    s += dialBlgTriangleIn(rim, metal, lume, 1.2);
    [1, 2, 4, 5, 7, 8, 10, 11].forEach(function (h) {
      s += dialBlgLumeBaton(h * 30, rim, 1.52, 3.05, metal, lume, 0);
    });
    [3, 6, 9].forEach(function (h) {
      s += dialBlgSquareIn(h * 30, rim, metal, dl.color);
    });
    return s;
  }
  return '';
}
function dialBlgSubdialsSvg(dl) {
  var sc = dl && dl.subScale;
  if (!sc || !dl.subdials) return '';
  var regs = dialRegisters(dl);
  var s = '';
  var i;
  regs.spots.forEach(function (spot) {
    var key = dialHourLabel(spot.deg / 30);
    var cfg = (sc.spots && sc.spots[key]) || {};
    var style = cfg.style || sc.style || 'disc';
    var ink = cfg.ink || sc.ink || dialPrintInk(dl) || '#e8ecef';
    var labels = cfg.labels || [];
    var upright = !!(cfg.upright || sc.upright);
    var labAt = Number(cfg.labelAt || sc.labelAt) || 0;
    var labSize = Number(cfg.labelSize || sc.labelSize) || 1.12;
    var r = regs.r, cx = spot.x, cy = spot.y;
    if (style === 'ring') {
      /* Carbon fibre registers: the 3 and 9 eyes are a solid colour disc inside a thin ring
       * of the same colour, with 30° tick marks and labels in white on the bare carbon band.
       * The 6 o'clock register is a solid colour annulus with a dark centre and a 30° scale.
       * Labels sit tangent to the rim; the bottom label on the 3 and 9 eyes stays upright. */
      var ring = cfg.ring || '#d2332e';
      var innerFill = cfg.inner || dl.color || '#15181c';
      var isBottom = key === '6';
      var rIn = r * 0.66;
      var labDegs = labels.map(function (l) { return ((Number(l[0]) % 360) + 360) % 360; });
      if (isBottom) {
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + ring + '"/>';
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rIn.toFixed(2) + '" fill="' + innerFill + '"/>';
      } else {
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + rIn.toFixed(2) + '" fill="' + innerFill + '"/>';
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r - 0.13).toFixed(2) + '" fill="none" stroke="' +
          ring + '" stroke-width=".26"/>';
      }
      for (i = 0; i < 12; i++) {
        var ang = i * 30;
        if (labDegs.indexOf(ang) !== -1) continue;
        s += '<line x1="0" y1="' + (-(r * 0.72)).toFixed(2) + '" x2="0" y2="' + (-(r * (isBottom ? 0.93 : 0.90))).toFixed(2) +
          '" transform="translate(' + cx + ',' + cy + ') rotate(' + ang + ')" stroke="' + ink +
          '" stroke-width="' + (isBottom ? '.14' : '.10') + '" stroke-linecap="round" data-blg-sub-tick="' + key + '"/>';
      }
      labels.forEach(function (l) {
        if (!l[1]) return;
        var lr = ((Number(l[0]) % 360) + 360) % 360;
        var upright = lr === 180;
        var labR = r * (isBottom ? 0.82 : 0.81);
        s += '<g transform="translate(' + cx + ',' + cy + ') rotate(' + (upright ? 0 : lr) + ')"><text y="' + (upright ? labR : -labR).toFixed(2) +
          '" text-anchor="middle" dominant-baseline="middle" font-size="' + (isBottom ? '0.95' : '0.92') +
          '" font-family="ui-sans-serif,system-ui" font-weight="500" fill="' + ink +
          '" data-blg-sub-label="' + key + '">' + l[1] + '</text></g>';
      });
      s += '<circle cx="' + cx + '" cy="' + cy + '" r=".34" fill="#111418" fill-opacity=".72"/>';
    } else if (style === 'vk63nd') {
      /* Bliger VK63 no-date registers: square-and-stem markers at the half-hour
       * positions, a spoke from the centre to each upright numeral, and an optional
       * minute-tick ring (the champagne 3 o'clock 30-minute register has 30 ticks).
       * Marker and tick angles come from the config, so each register matches its photo. */
      var regGrad = !!dl.blgRegGrad;
      var fill2 = cfg.fill || (regGrad ? 'url(#blgRegGrad)' : (dl.subColor || dialShade(dl.color, -0.07)));
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill2 +
        '" stroke="' + (regGrad ? '#111416' : (cfg.softRim ? '#0b0d0f' : ink)) + '" stroke-opacity="' +
        (regGrad ? '.9' : (cfg.softRim ? '.6' : '.38')) + '" stroke-width=".15"/>';
      if (cfg.rings) {
        for (var rc = 1; rc <= 6; rc++) {
          s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * (0.26 + rc * 0.105)).toFixed(2) +
            '" fill="none" stroke="' + ink + '" stroke-opacity=".05" stroke-width=".08"/>';
        }
      }
      var labDegs2 = labels.map(function (l) { return ((Number(l[0]) % 360) + 360) % 360; });
      var markDegs = (cfg.markers || []).map(function (a) { return ((Number(a) % 360) + 360) % 360; });
      var nTicks = Number(cfg.ticks || sc.ticks) || 0;
      var t2;
      var tickLo = cfg.longTicks ? 0.82 : 0.855, tickHi = cfg.longTicks ? 0.94 : 0.945;
      if (nTicks > 0) {
        for (t2 = 0; t2 < nTicks; t2++) {
          var ta = t2 * 360 / nTicks;
          var taR = Math.round(ta * 1000) / 1000;
          if ((!cfg.tickLabels && labDegs2.indexOf(taR) !== -1) || markDegs.indexOf(taR) !== -1) continue;
          s += '<line x1="0" y1="' + (-(r * tickLo)).toFixed(2) + '" x2="0" y2="' + (-(r * tickHi)).toFixed(2) +
            '" transform="translate(' + cx + ',' + cy + ') rotate(' + taR + ')" stroke="' + ink +
            '" stroke-width=".11" stroke-linecap="round" data-blg-sub-tick="' + key + '"/>';
        }
      }
      var mSq = regGrad ? .58 : .44;
      var mSh = regGrad ? .53 : .40;
      markDegs.forEach(function (ma) {
        s += '<g transform="translate(' + cx + ',' + cy + ') rotate(' + ma + ')" data-blg-sub-marker="' + key + '">' +
          '<line x1="0" y1="' + (-(r * 0.72 + (regGrad ? 0.23 : 0.18))).toFixed(2) + '" x2="0" y2="' + (-(r * 0.94)).toFixed(2) +
          '" stroke="' + ink + '" stroke-width="' + (regGrad ? '.12' : '.11') + '" stroke-linecap="round"/>' +
          '<rect x="' + (-mSq / 2).toFixed(2) + '" y="' + (-(r * 0.72) - mSh / 2).toFixed(2) + '" width="' + mSq +
          '" height="' + mSh + '" rx=".06" fill="' + ink + '"/></g>';
      });
      labels.forEach(function (l) {
        if (!l[1]) return;
        var sa = (Number(l[0]) || 0) * Math.PI / 180;
        s += '<line x1="' + (cx + Math.sin(sa) * r * (regGrad ? 0.12 : 0.09)).toFixed(2) + '" y1="' +
          (cy - Math.cos(sa) * r * (regGrad ? 0.12 : 0.09)).toFixed(2) +
          '" x2="' + (cx + Math.sin(sa) * r * (regGrad ? 0.6 : 0.54)).toFixed(2) + '" y2="' +
          (cy - Math.cos(sa) * r * (regGrad ? 0.6 : 0.54)).toFixed(2) +
          '" stroke="' + ink + '" stroke-width="' + (regGrad ? '.14' : '.12') + '" stroke-linecap="round" data-blg-sub-spoke="' + key + '"/>';
      });
      labels.forEach(function (l) {
        if (!l[1]) return;
        var la2 = (Number(l[0]) || 0) * Math.PI / 180;
        var lR2 = labAt > 0 ? r * labAt : (r - 1.05);
        s += '<g data-blg-sub-label="' + key + '"><text x="' + (cx + Math.sin(la2) * lR2).toFixed(2) + '" y="' +
          (cy - Math.cos(la2) * lR2).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
          labSize.toFixed(2) + '" font-family="' + (regGrad ? 'Arial, Helvetica, sans-serif' : 'ui-sans-serif,system-ui') +
          '" font-weight="' + (regGrad ? '400' : '500') + '" fill="' + ink + '">' + l[1] + '</text></g>';
      });
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (regGrad ? '.44' : '.40') + '" fill="#111418" fill-opacity=".78"/>';
    } else {
      var fill = cfg.fill || dl.subColor || dialShade(dl.color, -0.07);
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill +
        '" stroke="' + ink + '" stroke-opacity=".38" stroke-width=".14"/>';
      if (sc.cross) {
        s += '<line x1="' + (cx - r).toFixed(2) + '" y1="' + cy + '" x2="' + (cx + r).toFixed(2) + '" y2="' + cy +
          '" stroke="' + ink + '" stroke-width=".09" stroke-opacity=".6"/>';
        s += '<line x1="' + cx + '" y1="' + (cy - r).toFixed(2) + '" x2="' + cx + '" y2="' + (cy + r).toFixed(2) +
          '" stroke="' + ink + '" stroke-width=".09" stroke-opacity=".6"/>';
      }
      var tickMajor = upright ? 0.58 : 0.55;
      var tickMinor = upright ? 0.28 : 0.34;
      for (i = 0; i < 60; i++) {
        var dM = i % 5 === 0;
        s += '<line x1="0" y1="' + (-r + 0.18).toFixed(2) + '" x2="0" y2="' + (-r + 0.18 + (dM ? tickMajor : tickMinor)).toFixed(2) +
          '" transform="translate(' + cx + ',' + cy + ') rotate(' + (i * 6) + ')" stroke="' + ink +
          '" stroke-width="' + (dM ? (upright ? '.15' : '.13') : (upright ? '.09' : '.08')) + '" stroke-opacity="' + (dM ? '.98' : (upright ? '.88' : '.72')) +
          '" data-blg-sub-tick="' + key + '"/>';
      }
      if (sc.bars) {
        [30, 60, 120, 150, 210, 240, 300, 330].forEach(function (a) {
          s += '<rect x="-.25" y="' + (-r * 0.74).toFixed(2) + '" width=".5" height="' + (r * 0.24).toFixed(2) +
            '" rx=".16" transform="translate(' + cx + ',' + cy + ') rotate(' + a + ')" fill="' + ink +
            '" fill-opacity=".95"/>';
        });
      }
      labels.forEach(function (l) {
        if (!l[1]) return;
        if (upright) {
          var la = (Number(l[0]) || 0) * Math.PI / 180;
          var lR = labAt > 0 ? r * labAt : (r - 1.05);
          s += '<g data-blg-sub-label="' + key + '"><text x="' + (cx + Math.sin(la) * lR).toFixed(2) + '" y="' +
            (cy - Math.cos(la) * lR).toFixed(2) + '" text-anchor="middle" dominant-baseline="middle" font-size="' +
            labSize.toFixed(2) + '" font-family="ui-sans-serif,system-ui" font-weight="500" fill="' + ink +
            '">' + l[1] + '</text></g>';
        } else {
          s += '<g transform="translate(' + cx + ',' + cy + ') rotate(' + l[0] + ')"><text y="' + (-(r - 1.05)).toFixed(2) +
            '" text-anchor="middle" dominant-baseline="middle" font-size="1.12" font-family="ui-sans-serif,system-ui" ' +
            'font-weight="600" fill="' + ink + '">' + l[1] + '</text></g>';
        }
      });
      s += '<circle cx="' + cx + '" cy="' + cy + '" r=".36" fill="#111418" fill-opacity=".68"/>';
    }
  });
  return s;
}

/* The rim minute track: line ticks, dots or sub-minute ticks, all at the same inset and print
 * ink. A square wave field keeps its own rail, so this draws nothing for it. */
function dialMinuteTrackSvg(dl, rr) {
  if (dl.blgTrack || (dl.band && dl.band.track)) return dialBlgTrackSvg(dl, rr);
  if (dl.track === false) return '';
  if ((dl.pattern || 'none') === 'squarewave' && !(dl.face && dl.face.data)) return '';
  var inset = dialTrackInset(dl);
  var edge = dialRound3(rr - inset);
  var square = dialShapeOf(dl) === 'square';
  var raised = dialProductionMethod(dl, 'track') === 'applied';
  var ink = raised ? dialArtPaint(dl) : dialPrintInk(dl);
  var style = dialTrackStyle(dl);
  function done(out) {
    return raised && out ? '<g data-raised-art="1" data-raised-finish="' + dialArtFinish(dl) + '">' + out + '</g>' : out;
  }
  var k = dialTrackSizePct(dl) / 100;
  var skip = dialSkipTickHours(dl);
  var s = '';
  var i;
  /* A tick starts at the rim and runs inward. A round dial keeps the rotated geometry; a
   * square dial places each tick on its edge, on the ray from the centre, and runs it along
   * the inward normal of the side or corner it sits on, so the track keeps the dial's shape. */
  function tickLine(deg, len, attrs) {
    if (!square) {
      return '<line x1="0" y1="' + (-edge) + '" x2="0" y2="' + dialRound3(-(edge - len)) +
        '" transform="rotate(' + deg + ')" ' + attrs + '/>';
    }
    var pt = dialRimPoint(dl, rr, inset, deg);
    return '<line x1="' + dialRound3(pt.x) + '" y1="' + dialRound3(pt.y) + '" x2="' +
      dialRound3(pt.x + pt.nx * len) + '" y2="' + dialRound3(pt.y + pt.ny * len) + '" ' + attrs + '/>';
  }
  function tickDot(deg, r, attrs) {
    if (!square) {
      return '<circle cx="0" cy="' + dialRound3(-(edge - r)) + '" r="' + r +
        '" transform="rotate(' + deg + ')" ' + attrs + '/>';
    }
    var pt = dialRimPoint(dl, rr, inset, deg);
    return '<circle cx="' + dialRound3(pt.x + pt.nx * r) + '" cy="' + dialRound3(pt.y + pt.ny * r) +
      '" r="' + r + '" ' + attrs + '/>';
  }
  if (dl && dl.trackBars === true) {
    for (i = 0; i < 60; i++) {
      var barHour = i % 5 === 0;
      if (barHour && skip.indexOf(i / 5) !== -1) continue;
      if (barHour) {
        s += '<rect x="-0.29" y="' + dialRound3(-edge) + '" width="0.58" height="0.72" rx="0.08" fill="' +
          ink + '" fill-opacity=".95" transform="rotate(' + (i * 6) + ')"/>';
      } else {
        s += '<rect x="-0.09" y="' + dialRound3(-edge) + '" width="0.18" height="0.46" rx="0.03" fill="' +
          ink + '" fill-opacity=".9" transform="rotate(' + (i * 6) + ')"/>';
      }
    }
    return done(s);
  }
  if (style === 'dot') {
    for (i = 0; i < 60; i++) {
      var major = i % 5 === 0;
      if (major && skip.indexOf(i / 5) !== -1) continue;
      var uniform = dl && dl.trackDotUniform === true;
      var r = dialRound3((uniform ? 0.11 : (major ? 0.3 : 0.16)) * k);
      s += tickDot(i * 6, r, 'fill="' + ink + '" fill-opacity="' + (uniform ? '.9' : (major ? '.85' : '.5')) + '"');
    }
    return done(s);
  }
  if (style === 'subminute') {
    var extra = dialTrackTicks(dl);
    for (i = 0; i < 60; i++) {
      var hourTick = i % 5 === 0;
      var hourSkipped = hourTick && skip.indexOf(i / 5) !== -1;
      if (!hourSkipped) {
        var lenM = dialRound3((hourTick ? 0.8 : 0.45) * k);
        s += tickLine(i * 6, lenM, 'stroke="' + ink + '" stroke-opacity="' + (hourTick ? '.7' : '.5') +
          '" stroke-width="' + dialRound3((hourTick ? 0.18 : 0.12) * k) + '"');
      }
      for (var t = 1; t <= extra; t++) {
        var lenS = dialRound3(0.22 * k);
        var ang = Number((i * 6 + t * 6 / (extra + 1)).toFixed(3));
        s += tickLine(ang, lenS, 'stroke="' + ink + '" stroke-opacity=".36" stroke-width="' + dialRound3(0.07 * k) + '"');
      }
    }
    return done(s);
  }
  for (i = 0; i < 60; i++) {
    var major = i % 5 === 0;
    if (major && skip.indexOf(i / 5) !== -1) continue;
    var lenL = dialRound3((major ? 0.8 : 0.4) * k);
    s += tickLine(i * 6, lenL, 'stroke="' + ink + '" stroke-opacity="' + (major ? '.7' : '.42') +
      '" stroke-width="' + dialRound3((major ? 0.18 : 0.1) * k) + '"');
  }
  return done(s);
}

/* Decoration rings, lines and radial scales, printed over the field and under the markers. */
function dialDecorationsSvg(dl) {
  var list = dialDecorations(dl);
  if (!list.length) return '';
  var raised = dialProductionMethod(dl, 'decorations') === 'applied';
  var ink = dialPrintInk(dl);
  var s = '';
  list.forEach(function (d) {
    var colour = raised
      ? (d.metal ? dialRaisedTone(d.metal, dialArtFinish(dl)) : dialArtPaint(dl))
      : (d.metal || ink);
    if (d.kind === 'ring') {
      s += '<circle r="' + dialRound3(d.dia / 2) + '" fill="none" stroke="' + colour +
        '" stroke-width="' + d.thickness + '"/>';
    } else if (d.kind === 'line') {
      var y = dialRound3(-d.dist);
      s += '<line x1="' + dialRound3(-d.len / 2) + '" y1="' + y + '" x2="' +
        dialRound3(d.len / 2) + '" y2="' + y + '" transform="rotate(' + d.angle +
        ')" stroke="' + colour + '" stroke-width="' + d.thickness + '"/>';
    } else {
      var g = dialScaleGeometry(d);
      s += '<circle r="' + dialRound3(g.r) + '" fill="none" stroke="' + colour +
        '" stroke-width="' + d.thickness + '"/>';
      dialRadialScaleMarks(d.kind).forEach(function (m) {
        var len = m.label ? g.tick : g.minor;
        s += '<line x1="0" y1="' + (-dialRound3(g.r)) + '" x2="0" y2="' +
          dialRound3(-(g.r - len)) + '" transform="rotate(' + m.angle + ')" stroke="' + colour +
          '" stroke-width="' + dialRound3(d.thickness * 0.75) + '" stroke-opacity=".9"/>';
        if (m.label) {
          s += '<g transform="rotate(' + m.angle + ')"><text y="' + (-dialRound3(g.labelR)) +
            '" text-anchor="middle" dominant-baseline="middle" font-size="' + dialRound3(g.font) +
            '" font-family="ui-sans-serif,system-ui" fill="' + colour + '">' + m.value + '</text></g>';
        }
      });
    }
  });
  return raised && s ? '<g data-raised-art="1" data-raised-finish="' + dialArtFinish(dl) + '">' + s + '</g>' : s;
}

/* Sector dial structure: printed circles divide the dial into zones, with an optional
 * crosshair in the inner circle and quarter numerals between the circles. The same geometry
 * feeds the artwork, the spec and the layout check. */
var DIAL_SECTORS = [
  { v: 'none', label: 'None' },
  { v: 'circles', label: 'Two circles' },
  { v: 'cross', label: 'Two circles and crosshair' }
];
function dialSector(dl) {
  var v = dl && dl.sector;
  return v === 'circles' || v === 'cross' ? v : 'none';
}
function dialSectorNumerals(dl) {
  return dialSector(dl) !== 'none' && dl.sectorNumerals === true;
}
function dialSectorGeometry(dl, rr) {
  var r = typeof rr === 'number' && isFinite(rr) && rr > 0 ? rr : (Number(dl && dl.dia) || 0) / 2;
  return { inner: r * 0.34, outer: r * 0.72, numeralR: r * 0.64 };
}
/* Quarter numerals 12, 3, 6 and 9 in the band between the circles. An hour keeps clear of
 * the date and extra windows, an unchecked hour, and any register disc over it. */
function dialSectorNumeralsList(dl, rr) {
  if (!dialSectorNumerals(dl)) return [];
  var geo = dialSectorGeometry(dl, rr);
  var vis = dialVisibleHours(dl);
  var dateSlot = dialDateSlot(dl);
  var extraSlot = dialExtraWindowSlot(dl);
  var regs = dl && dl.subdials ? dialRegisters(dl) : null;
  var out = [];
  [0, 3, 6, 9].forEach(function (i) {
    if (i === dateSlot || i === extraSlot || !vis[i]) return;
    var ang = i * 30 * Math.PI / 180;
    var x = Math.sin(ang) * geo.numeralR;
    var y = -Math.cos(ang) * geo.numeralR;
    var size = Math.round(2.4 * dialNumScale(dl) * 100) / 100;
    var value = dialHourLabel(i);
    var box = dialTextBox(value, size, 0, x, y);
    if (regs && regs.spots.some(function (spot) {
      return dialCircleHitsBox(spot.x, spot.y, regs.r, box);
    })) return;
    out.push({ hour: i, value: value, x: dialRound3(x), y: dialRound3(y), size: size, box: box });
  });
  return out;
}
function dialSectorSvg(dl, rr) {
  var kind = dialSector(dl);
  if (kind === 'none') return '';
  var geo = dialSectorGeometry(dl, rr);
  var ink = dialPrintInk(dl);
  var s = '<g data-sector="' + kind + '" fill="none" stroke="' + ink + '" stroke-width="0.18">' +
    '<circle r="' + dialRound3(geo.inner) + '"/>' +
    '<circle r="' + dialRound3(geo.outer) + '"/>';
  if (kind === 'cross') {
    var inner = dialRound3(geo.inner);
    s += '<line x1="' + (-inner) + '" y1="0" x2="' + inner + '" y2="0"/>' +
      '<line x1="0" y1="' + (-inner) + '" x2="0" y2="' + inner + '"/>';
  }
  s += '</g>';
  var nums = dialSectorNumeralsList(dl, rr);
  if (nums.length) {
    s += '<g data-sector-numerals="1" fill="' + ink + '">';
    nums.forEach(function (n) {
      s += '<text x="' + n.x + '" y="' + n.y + '" data-sector-numeral="' + n.value +
        '" text-anchor="middle" dominant-baseline="middle" font-size="' + n.size +
        '" font-family="' + dialFontFamily(dl.font) + '">' + n.value + '</text>';
    });
    s += '</g>';
  }
  return s;
}
function dialSectorSpec(dl) {
  var kind = dialSector(dl);
  if (kind === 'none') return 'None';
  var base = labelOf(DIAL_SECTORS, kind);
  if (!dialSectorNumerals(dl)) return base;
  var nums = dialSectorNumeralsList(dl, (Number(dl && dl.dia) || 0) / 2);
  if (!nums.length) return base + ' · no sector numerals drawn';
  var hours = nums.map(function (n) { return n.hour; });
  return base + ' · sector numerals ' + (2.4 * dialNumScale(dl)).toFixed(2) +
    ' mm at ' + dialHoursText(hours);
}

/* The dial face alone, at true scale, centred on 0,0. Each print layer is drawn once here,
 * so the preview, the export and the layer-grouped SVG cannot disagree. */
function dialFaceLayerSvg(dl, layer, rr) {
  if (layer === 'surface') {
    var s = dialOutlineSvg(dl, 'fill="' + dl.color + '"');
    var printed = !!(dl.face && dl.face.data);
    if (!printed && dl.texture === 'fume' && (dl.fumeCore || dl.fumeMid || dl.fumeEdge)) {
  var fc = dialInkHex(dl.fumeCore) || dl.color;
      var fm = dialInkHex(dl.fumeMid) || dl.color;
      var fe = dialInkHex(dl.fumeEdge) || '#151719';
      var fst = dl.fumeStops && typeof dl.fumeStops === 'object' ? dl.fumeStops : null;
      var fOff = function (v, fb) {
        var n = fst ? Number(v) : NaN;
        return (isFinite(n) && n > 0 && n < 1 ? n : fb).toFixed(2).replace(/^0/, '');
      };
      var fCore = fOff(fst && fst.core, 0.24);
      var fMid = fOff(fst && fst.mid, 0.55);
      var fEdge = fOff(fst && fst.edge, 0.78);
      s += '<defs><radialGradient id="dialFumeRow" cx=".5" cy=".5" r=".5">' +
        '<stop offset="0" stop-color="' + fc + '"/>' +
        '<stop offset="' + fCore + '" stop-color="' + fc + '"/>' +
        '<stop offset="' + fMid + '" stop-color="' + fm + '"/>' +
        '<stop offset="' + fEdge + '" stop-color="' + fe + '"/>' +
        '<stop offset="1" stop-color="' + fe + '"/></radialGradient>' +
        '<clipPath id="dialFumeClip">' + dialOutlineSvg(dl) + '</clipPath></defs>' +
        '<g clip-path="url(#dialFumeClip)"><rect x="' + (-rr) + '" y="' + (-rr) +
        '" width="' + (2 * rr) + '" height="' + (2 * rr) + '" fill="url(#dialFumeRow)"/></g>';
    }
    if (!printed && (dl.texture === 'sunray' || dl.texture === 'fume')) {
      var rayOp = dl.sunrayOpacity != null && isFinite(Number(dl.sunrayOpacity))
        ? Math.max(0, Math.min(0.4, Number(dl.sunrayOpacity))) : 0.035;
      for (var i = 0; i < 72; i++) {
        s += '<line x1="0" y1="0" x2="0" y2="' + (-rr) + '" transform="rotate(' + (i * 5) + ')" stroke="#fff" stroke-opacity="' + rayOp + '" stroke-width="0.34"/>';
      }
    }
    if (!printed && dl.guilloche === 'concentric') {
      /* Embossed wavy rings about the centre, as on the Seiko 7N42 white dial. */
      var grOuter = rr * 0.62;
      var grInner = rr * 0.10;
      var grCount = 24;
      var grInk = dialShade(dl.color, -0.28);
      s += '<g data-guilloche="concentric" fill="none" stroke="' + grInk +
        '" stroke-opacity=".26" stroke-width=".07">';
      for (var gk = 0; gk < grCount; gk++) {
        var gR = grInner + (grOuter - grInner) * gk / (grCount - 1);
        var gAmp = 0.08 + gR * 0.018;
        var gWaves = Math.max(18, Math.round(gR * 6));
        var gd = '';
        for (var gt = 0; gt <= 120; gt++) {
          var ga = gt / 120 * Math.PI * 2;
          var grr = gR + gAmp * Math.sin(gWaves * ga);
          gd += (gt === 0 ? 'M' : 'L') + (Math.sin(ga) * grr).toFixed(2) + ' ' +
            (-Math.cos(ga) * grr).toFixed(2);
        }
        s += '<path d="' + gd + 'Z"/>';
      }
      s += '</g>';
    }
    if (!printed && dl.texture === 'radial') {
      /* Concentric circular brushing: fine rings about the centre, not rays from it. */
      var radialStep = Math.max(0.42, rr / 58);
      s += '<defs><clipPath id="dialRadialClip">' + dialOutlineSvg(dl) + '</clipPath></defs>' +
        '<g clip-path="url(#dialRadialClip)" fill="none">';
      for (var rj = 0.8; rj < rr; rj += radialStep) {
        s += '<circle r="' + rj.toFixed(2) + '" stroke="#fff" stroke-opacity=".06" stroke-width=".16"/>';
        if (rj + radialStep * 0.5 < rr) {
          s += '<circle r="' + (rj + radialStep * 0.5).toFixed(2) + '" stroke="#000" stroke-opacity=".045" stroke-width=".12"/>';
        }
      }
      s += '</g>';
    }
    s += dialPatternSvg(dl, rr);
    s += dialWaffleFieldSvg(dl, rr);
    s += dialVoyagerFieldSvg(dl, rr);
    s += dialBlgWaveFieldSvg(dl, rr);
    s += dialFaceImageSvg(dl, rr);
    var sheenOp = dl.sheenOpacity != null && isFinite(Number(dl.sheenOpacity))
      ? Math.max(0, Math.min(1, Number(dl.sheenOpacity))) : null;
    if (dl.texture === 'fume') {
      s += '<circle r="' + rr + '" fill="url(#dialSheen)" opacity="' + (sheenOp == null ? '.9' : sheenOp) + '"/>';
    } else if (sheenOp == null) {
      s += '<ellipse cy="' + (-rr * 0.32) + '" rx="' + rr + '" ry="' + (rr * 0.66) + '" fill="url(#dialSheen)"/>';
    } else {
      s += '<ellipse cy="' + (-rr * 0.32) + '" rx="' + rr + '" ry="' + (rr * 0.66) + '" fill="url(#dialSheen)" opacity="' + sheenOp + '"/>';
    }
    if (dl.matteGrain && !printed) {
      s += '<defs><filter id="dialMatteGrain" x="-2%" y="-2%" width="104%" height="104%">' +
        '<feTurbulence type="fractalNoise" baseFrequency="1.35" numOctaves="2" seed="7" result="n"/>' +
        '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.62  0 0 0 0 0.62  0 0 0 .55 0" result="g"/>' +
        '<feComposite in="g" in2="SourceGraphic" operator="in"/></filter></defs>' +
        '<g filter="url(#dialMatteGrain)" opacity=".13">' + dialOutlineSvg(dl, 'fill="#ffffff"') + '</g>';
    }
    s += dialBlgBandSvg(dl, rr);
    return s;
  }
  if (layer === 'track') return dialMinuteTrackSvg(dl, rr);
  if (layer === 'decorations') return dialSectorSvg(dl, rr) + dialDecorationsSvg(dl);
  if (layer === 'markers') return dialIndexSvg(dl, rr);
  if (layer === 'gmt') return dialGmtTrackSvg(dl, rr);
  if (layer === 'subdials') return dialSubdialsSvg(dl);
  if (layer === 'windows') return dialExtraWindowSvg(dl, rr);
  if (layer === 'date') return dialDateSvg(dl, rr);
  if (layer === 'text') return dialTextSvg(dl, rr);
  if (layer === 'logo') return dialLogoSvg(dl);
  return '';
}
function dialFaceSvg(dl) {
  var rr = dl.dia / 2;
  var s = '';
  dialPrintLayers(dl).slice().reverse().forEach(function (type) {
    var inner = dialFaceLayerSvg(dl, type, rr);
    if (!inner) return;
    /* The surface stays bare so the square-dial check still starts on its outline; every
     * other layer is tagged so the preview order can be read back. */
    if (type === 'surface') s += inner;
    else s += '<g data-layer="' + dialEsc(type) + '" data-layer-type="' + dialEsc(type) + '">' + inner + '</g>';
  });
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

/* The on-watch preview frames the dial with the case on the bench when one is passed in:
 * its diameter, opening, shape, finish, crown position and crown size. Without a case it keeps
 * the generic steel ring whose outline follows the dial shape. */
function dialWatchCaseShape(cs, part) {
  var shape = cs && cs.shape ? cs.shape : dialShapeOf(part);
  return shape === 'cushion' || shape === 'tonneau' || shape === 'square' ? shape : 'round';
}

function dialWatchSpan(part, cs) {
  var span = part.dia + 12;
  if (cs && Number(cs.dia) > 0) span = Math.max(span, Number(cs.dia) + 10);
  return span;
}

function dialWatchFinishDefs() {
  if (typeof CASE_FINISHES === 'undefined') return '';
  var out = '';
  for (var i = 0; i < CASE_FINISHES.length; i++) {
    var row = CASE_FINISHES[i];
    out += '<linearGradient id="dialWatchTone_' + row.tone + '" x1="0" y1="0" x2="' +
      (row.x2 === undefined ? 0.3 : row.x2) + '" y2="1">';
    for (var s = 0; s < row.stops.length; s++) {
      out += '<stop offset="' + row.stops[s][0] + '" stop-color="' + row.stops[s][1] + '"/>';
    }
    out += '</linearGradient>';
  }
  return out;
}

function dialWatchPaint(cs) {
  if (cs && typeof CASE_FINISHES !== 'undefined') {
    for (var i = 0; i < CASE_FINISHES.length; i++) {
      if (CASE_FINISHES[i].id === cs.finish) return 'url(#dialWatchTone_' + CASE_FINISHES[i].tone + ')';
    }
  }
  return 'url(#dialWatchMetal)';
}

function dialWatchTonneauPath(half) {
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

function dialWatchCaseBody(shape, half, attrs) {
  if (shape === 'cushion') {
    var rc = half * 0.55;
    return '<rect x="' + (-half) + '" y="' + (-half) + '" width="' + (2 * half) + '" height="' + (2 * half) +
      '" rx="' + rc + '" ry="' + rc + '" ' + attrs + '/>';
  }
  if (shape === 'square') {
    var sq = half * 0.26;
    return '<rect x="' + (-half) + '" y="' + (-half) + '" width="' + (2 * half) + '" height="' + (2 * half) +
      '" rx="' + sq + '" ry="' + sq + '" ' + attrs + '/>';
  }
  if (shape === 'tonneau') return '<path d="' + dialWatchTonneauPath(half) + '" ' + attrs + '/>';
  return '<circle r="' + half + '" ' + attrs + '/>';
}

function dialWatchCrownSvg(cs, cw, caseHalf, paint) {
  var shape = cw && typeof crownShapeKey === 'function' ? crownShapeKey(cw) : 'knurled';
  var dia = cw && Number(cw.dia) > 0 ? Number(cw.dia) : 6;
  var h = dia, w = dia * 0.42, x = caseHalf - dia * 0.1, k = dia / 6;
  var s = '<g data-watch-crown="90" data-watch-crown-shape="' + shape +
    '" data-watch-crown-dia="' + dia + '">';
  if (shape === 'onion') {
    s += '<path d="M ' + x + ' ' + (-h / 2) + ' C ' + (x + w * 0.95) + ' ' + (-h * 0.42) + ' ' +
      (x + w * 1.08) + ' ' + (-h * 0.16) + ' ' + (x + w * 1.08) + ' 0 C ' + (x + w * 1.08) + ' ' + (h * 0.16) + ' ' +
      (x + w * 0.95) + ' ' + (h * 0.42) + ' ' + x + ' ' + (h / 2) + ' Z" fill="' + paint +
      '" stroke="#0b0e12" stroke-width="0.12"/>';
    for (var o = 1; o < 6; o++) {
      var oy = -h / 2 + o * h / 6;
      var out = w * (1.08 - 0.16 * Math.abs(oy) / (h / 2));
      s += '<line x1="' + x + '" y1="' + oy.toFixed(2) + '" x2="' + (x + out).toFixed(2) + '" y2="' +
        oy.toFixed(2) + '" stroke="#6d757e" stroke-width="' + (0.12 * k).toFixed(3) + '"/>';
    }
  } else if (shape === 'diamond') {
    s += '<path d="M ' + x + ' ' + (-h / 2) + ' L ' + (x + w * 0.72) + ' ' + (-h * 0.3) + ' L ' +
      (x + w) + ' 0 L ' + (x + w * 0.72) + ' ' + (h * 0.3) + ' L ' + x + ' ' + (h / 2) + ' Z" fill="' + paint +
      '" stroke="#0b0e12" stroke-width="0.12"/>';
    s += '<line x1="' + x + '" y1="0" x2="' + (x + w) + '" y2="0" stroke="#eef2f5" stroke-width="' +
      (0.24 * k).toFixed(3) + '"/>';
    s += '<line x1="' + (x + w * 0.72) + '" y1="' + (-h * 0.3) + '" x2="' + (x + w * 0.72) + '" y2="' +
      (h * 0.3) + '" stroke="#8f989f" stroke-width="' + (0.16 * k).toFixed(3) + '"/>';
  } else {
    s += '<rect x="' + x + '" y="' + (-h / 2) + '" width="' + w + '" height="' + h + '" rx="' +
      (0.7 * k).toFixed(3) + '" fill="' + paint + '" stroke="#0b0e12" stroke-width="0.12"/>';
    var grooves = shape === 'coin' ? 5 : 12;
    for (var g = 1; g < grooves; g++) {
      var gy = -h / 2 + g * h / grooves;
      s += '<line x1="' + x + '" y1="' + gy.toFixed(2) + '" x2="' + (x + w) + '" y2="' +
        gy.toFixed(2) + '" stroke="#6d757e" stroke-opacity=".7" stroke-width="' + (0.12 * k).toFixed(3) + '"/>';
    }
  }
  s += '</g>';
  return s;
}

function dialOnWatchSvg(part, mv, opts) {
  var rr = part.dia / 2;
  var cs = opts && opts.case ? opts.case : null;
  var cw = opts && opts.crown ? opts.crown : null;
  var shape = dialWatchCaseShape(cs, part);
  var caseHalf = cs && Number(cs.dia) > 0 ? Number(cs.dia) / 2 : rr + 3.2;
  var openHalf = cs && Number(cs.dialOpening) > 0 ? Number(cs.dialOpening) / 2 : rr + 0.55;
  if (openHalf < rr) openHalf = rr;
  var openShape = shape === 'square' ? 'square' : 'round';
  var open = { dia: openHalf * 2, shape: openShape };
  var paint = dialWatchPaint(cs);
  var finish = cs && cs.finish ? cs.finish : 'steel';
  var s = dialDefsSvg() +
    '<defs>' +
      '<linearGradient id="dialWatchMetal" x1="0" y1="0" x2="0.25" y2="1">' +
        '<stop offset="0" stop-color="#f4f7fa"/><stop offset=".28" stop-color="#a8b2bc"/>' +
        '<stop offset=".58" stop-color="#dfe5eb"/><stop offset="1" stop-color="#7b8791"/>' +
      '</linearGradient>' +
      dialWatchFinishDefs() +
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
      dialWatchCaseBody(shape, caseHalf, 'data-watch-case="' + shape + '" data-watch-finish="' + finish +
        '" fill="' + paint + '" stroke="#0b0e12" stroke-width="0.22"') +
    '</g>' +
    dialWatchCrownSvg(cs, cw, caseHalf, paint) +
    dialOutlineSvg(open, 'fill="url(#dialWatchRehaut)" stroke="#11161b" stroke-width="0.18"') +
    '</g>';
  s += '<g data-watch="dial">' + dialFaceSvg(part) + '</g>';
  if (!(opts && opts.noHands)) s += '<g data-watch="hands">' + dialWatchHandsSvg(part, mv) + '</g>';
  s += dialOutlineSvg(open, 'fill="url(#dialWatchGlass)" stroke="#6b747d" stroke-opacity=".65" stroke-width="0.16"');
  return s;
}

/* ---------------- dark-room lume preview ---------------- */

/* The lume preview dims the on-the-watch scene to a dark-room silhouette and lays the
 * lume-filled parts over it with a soft glow. Only parts that carry lume glow: applied
 * batons, lume dots and triangles, and the sample hand strips. A design with no lume shows
 * the dark dial alone. Both designers draw this one function. */
function dialLumeMarkerSvg(marker, lume) {
  if (marker.kind === 'dots') {
    return '<circle cy="' + marker.dot.cy + '" r="' + marker.dot.lumeR + '" transform="rotate(' + marker.deg + ')" fill="' + lume + '"/>';
  }
  if (marker.kind === 'triangle') {
    return '<polygon points="' + dialIndexPointsAttr(marker.triangle.lume) + '" transform="rotate(' + marker.deg + ')" fill="' + lume + '"/>';
  }
  var b = marker.baton;
  if (b && b.applied) {
    var lw = Math.max(0.1, b.w - 0.44);
    var lh = Math.max(0.2, b.len - 0.9);
    return '<rect x="' + (-lw / 2) + '" y="' + (b.baseY - b.len + (b.len - lh) / 2) + '" width="' + lw +
      '" height="' + lh + '" transform="rotate(' + marker.deg + ')" fill="' + lume + '"/>';
  }
  return '';
}

function dialLumeMarkersSvg(dl, rr, lume) {
  var st = dialMarkerStyle(dl);
  var hidden = dialIndexHidden(dl);
  var rim = dialIndexRim(dl, rr);
  var regs = dl.subdials ? dialRegisters(dl) : null;
  var s = '';
  for (var i = 0; i < 12; i++) {
    var base = dialIndexBaseShape(dl, i, rim, st);
    if (base && !dialMarkerHitsRegisters(dl, base, regs)) s += dialLumeMarkerSvg(base, lume);
    var marker = dialIndexShape(dl, i, rim, st);
    if (!marker || hidden[i]) continue;
    s += dialLumeMarkerSvg(marker, lume);
  }
  dialMarkerGroups(dl).forEach(function (g) {
    g.hours.forEach(function (i) {
      var marker = dialGroupMarker(dl, i, g, rim);
      if (marker) s += dialLumeMarkerSvg(marker, lume);
    });
  });
  return s;
}

function dialLumeHandsSvg(part, mv, lume) {
  var rr = part.dia / 2;
  var t = DIAL_WATCH_TIME;
  var ha = ((t.h % 12) * 30 + t.m * 0.5).toFixed(2);
  var ma = (t.m * 6).toFixed(2);
  function strip(len, k, angle) {
    var w = 1.9 * k;
    return '<rect x="' + (-w * 0.15).toFixed(2) + '" y="' + (-len + 1.1).toFixed(2) + '" width="' + (w * 0.3).toFixed(2) +
      '" height="' + (len - 3.2).toFixed(2) + '" transform="rotate(' + angle + ')" fill="' + lume + '"/>';
  }
  var s = strip(rr * 0.62, 1.05, ha) + strip(rr * 0.88, 0.8, ma);
  if ((mv && mv.gmt) || part.gmtTrack) {
    var gmtAng = ((((t.h + 2) % 24) + t.m / 60) * 15).toFixed(2);
    s += '<circle cy="' + (-(rr * 0.80) + 3.2).toFixed(2) + '" r="0.5" transform="rotate(' + gmtAng + ')" fill="' + lume + '"/>';
  }
  return s;
}

function dialLumeViewLabel(dl) {
  return dialLumeColor(dl && dl.lume || 'none') ? labelOf(DIAL_LUME, dl.lume) : 'no lume';
}

function dialLumeSvg(part, mv, opts) {
  var rr = part.dia / 2;
  var cs = opts && opts.case ? opts.case : null;
  var span = dialWatchSpan(part, cs);
  var lume = dialLumeColor(part.lume || 'none');
  var s = '<defs>' +
      '<filter id="dialRoomDim" x="-10%" y="-10%" width="120%" height="120%">' +
        '<feColorMatrix type="matrix" values="0.13 0 0 0 0.01  0 0.14 0 0 0.01  0 0 0.18 0 0.02  0 0 0 1 0"/>' +
      '</filter>' +
      '<filter id="dialLumeGlow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feGaussianBlur in="SourceGraphic" stdDeviation="1.9" result="wide"/>' +
        '<feGaussianBlur in="SourceGraphic" stdDeviation="0.65" result="tight"/>' +
        '<feMerge><feMergeNode in="wide"/><feMergeNode in="wide"/>' +
          '<feMergeNode in="tight"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
    '</defs>';
  s += '<rect data-lume="night" x="' + (-span / 2) + '" y="' + (-span / 2) + '" width="' + span +
    '" height="' + span + '" fill="#05070a"/>';
  s += '<g data-lume="room" filter="url(#dialRoomDim)">' + dialOnWatchSvg(part, mv, {
    noHands: true, case: cs, crown: opts && opts.crown
  }) + '</g>';
  if (lume) {
    s += '<g data-lume="marker-glow" filter="url(#dialLumeGlow)">' +
      '<g data-lume="markers">' + dialLumeMarkersSvg(part, rr, lume) + '</g>' +
      '</g>';
  }
  /* The dimmed hands sit over the marker glow, so a hand still covers a marker. */
  s += '<g data-lume="handshade" filter="url(#dialRoomDim)"><g data-watch="hands">' +
    dialWatchHandsSvg(part, mv) + '</g></g>';
  if (lume) {
    s += '<g data-lume="hand-glow" filter="url(#dialLumeGlow)">' +
      '<g data-lume="hands">' + dialLumeHandsSvg(part, mv, lume) + '</g>' +
      '</g>';
  }
  return s;
}

/* Written specification a dial maker can work from. */
/* One wording for the minute track row in the spec and the sheet. */
function dialTrackDescription(dl) {
  if (dl.track === false) return 'No';
  if ((dl.pattern || 'none') === 'squarewave') return 'Yes · square wave rail';
  var s = 'Yes · ' + dialTrackInset(dl).toFixed(2) + ' mm inset';
  var style = dialTrackStyle(dl);
  if (style === 'dot') s += ' · dots';
  else if (style === 'subminute') s += ' · sub-minute ticks (' + dialTrackTicks(dl) + ' per minute)';
  if (dl.trackBars === true) s += ' · bars with hour blocks';
  if (dialTrackSizePct(dl) !== 100) s += ' · tracks at ' + dialTrackSizePct(dl) + '%';
  var skipped = dialSkipTickHours(dl);
  if (skipped.length === 12) s += ' · all hour ticks skipped';
  else if (skipped.length) s += ' · hour ticks skipped at ' + dialHoursText(skipped);
  return s;
}

/* One wording for the marker size and spread row in the spec and the sheet. */
function dialMarkerSizeSpec(dl) {
  var pct = dialMarkerSizePct(dl);
  var scale = dialMarkerScale(dl);
  var base = dl.indices;
  var kind = base === 'applied' ? 'applied batons'
    : (base === 'printed' || base === 'baton') ? 'printed batons' : '';
  var s = pct + '%';
  if (kind) {
    var w = (base === 'applied' ? 1.05 : 0.7) * scale;
    var l = (base === 'applied' ? 2.6 : 2.0) * scale;
    s += ' · ' + kind + ' ' + l.toFixed(2) + ' × ' + w.toFixed(2) + ' mm';
  }
  s += ' · spread ' + dialMarkerSpread(dl).toFixed(2) + ' mm in from the edge';
  return s;
}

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
  row('Dial material', dialMaterialLabel(part));
  row('Material price', dialMaterialPriceLine(part));
  if (dialMaterialNotes(part).length) row('Material notes', dialMaterialNotes(part).join(' '));
  row('Surface', part.face && part.face.data
    ? dialFaceSurfaceText(part)
    : part.pattern && part.pattern !== 'none'
      ? labelOf(DIAL_PATTERNS, part.pattern) + ' · ' + Number(part.patternSpacing || 4).toFixed(1) + ' mm spacing'
      : 'Plain colour');
  if (part.face && part.face.data) row('Print crop', dialFaceCropText(part));
  if (part.sector) row('Sector', dialSectorSpec(part));
  row('Indices', labelOf(DIAL_INDICES, part.indices));
  row('Markers', dialMarkersLabel(part));
  row('Extra markers', dialMarkerGroupsLabel(part) || 'None');
  row('Marker size', dialMarkerSizeSpec(part));
  if (part.markerArt && part.markerArt.data) {
    row('Marker artwork', part.markerArt.name || 'marker art');
    row('Marker art format', /^data:image\/svg/i.test(part.markerArt.data)
      ? 'vector (SVG), embedded' : 'raster (PNG), embedded');
    row('Marker art layout', 'Replaces hour markers · ' +
      (part.markerArtTurn === false ? 'kept upright' : 'turns with each hour') +
      ' · marker size and spread apply');
  }
  row('Applied index height', dialIndexHeightSpec(part));
  row('Raised index finish', dialRaisedIndexSpec(part));
  row('Decorations', dialDecorationsLabel(part) || 'None');
  row('Print layers', dialPrintLayersLabel(part));
  row('Production methods', dialElementMethodsLabel(part));
  row('Raised artwork', dialRaisedArtSpec(part));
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
  row('Minute track', dialTrackDescription(part));
  var textLinesSpec = dialTextLines(part).filter(function (line) { return !!line.text; });
  var lineFontsSpec = [];
  textLinesSpec.forEach(function (line) { if (lineFontsSpec.indexOf(line.font) < 0) lineFontsSpec.push(line.font); });
  var fontNamesSpec = (lineFontsSpec.length ? lineFontsSpec : [part.font]).map(dialFontLabel).join(' · ');
  var fontTailSpec = lineFontsSpec.length > 1 ? ' · per line'
    : isSystemFont((lineFontsSpec[0] || part.font))
      ? (part.fontEmbed ? ' · installed font, embedded in the SVG' : ' · installed font, not embedded')
      : ' · built-in stack';
  row('Text at 12', dialTextAt(part, '12', true));
  row('Text at 6', dialTextAt(part, '6', false));
  row('Text layout', part.curvedText ? 'Curved along the dial' : 'Straight');
  row('Font', fontNamesSpec + fontTailSpec);
  var numScale = dialNumScale(part);
  var textStylesSpec = dialTextStylesLine(part);
  if (textStylesSpec) row('Text styles', textStylesSpec);
  if (dialHasNumerals(part)) {
    if (part.shape === 'square') {
      var sqNominal = part.numerals === 'roman'
        ? 3.3 * numScale / DIAL_BAKED_ART.romanSquare.refScale * DIAL_SQUARE_ROMAN_SCALE : 3.3 * numScale;
      row('Number size', dialSizePct(part, 'numberSize') + '% · ' +
        sqNominal.toFixed(2) + ' mm at every hour');
    } else {
      row('Number size', dialSizePct(part, 'numberSize') + '% · ' +
        (3.3 * numScale).toFixed(2) + ' mm on 12, 3, 6 and 9 · ' +
        (2.9 * numScale).toFixed(2) + ' mm on other hours');
    }
  }
  if (textLinesSpec.length) row('Text size', dialTextSizeLine(part));
  row('Date window', dateLine);
  row('Extra window', dialExtraWindowSpec(part));
      row('Registers', part.subdials ? dialLayoutLabel(part.subdials) + ' (per movement)' +
      (part.subdials === '6912' ? ' · 30-minute at 12, small seconds at 9, 12-hour at 6' :
        part.subdials === '39vk' ? ' · 24-hour at 3, 60-minute at 9' :
        part.subdials === '6' ? ' · 24-hour at 6' :
        part.subdials === '12-6' ? ' · date at 12, 24-hour at 6' :
        part.subdials === '3-6-9' ? ' · date at 3, day at 9, 24-hour at 6' :
        part.subdials === '3-9' ? ' · date at 3, day at 9' :
        part.subdials === '2-6-10' ? ' · date at 2, 24-hour at 6, day at 10' :
        part.subdials === '3' ? ' · date at 3' :
        part.subdials === '39c' ? ' · small seconds at 3, 60-minute at 9' :
        part.subdials === '6s10' ? ' · 1/20-second at 12, small seconds at 6, 60-minute at 9' : '') +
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
  var artHex = dialInkHex(part.artMetal);
  if (artHex && dialRaisedArtActive(part)) {
    var artRef = nearestColourRef(artHex);
    row('Raised artwork', dialRaisedColourText(artHex) + ' · ' +
      (DIAL_PRINT_METALS[artHex] || 'match to the swatch') + (artRef ? ' · ' + artRef.ral : ''));
  }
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
    row('Colour', dialLogoColourSpec(part));
  } else {
    row('Logo', 'None');
  }
  if (part.logo2 && part.logo2.data) {
    var lg2 = part.logo2;
    row('Lower logo', lg2.name || 'lower logo');
    row('Lower format', /^data:image\/svg/i.test(lg2.data) ? 'vector (SVG), embedded' : 'raster (PNG), embedded');
    row('Lower placement', 'Below the text at 6');
    row('Lower width', Number(lg2.size || 4).toFixed(1) + ' mm (proportional)');
    row('Lower colour', dialLogoColourSpec(part));
  }
  lines.push('');
  lines.push('FIT — ' + mv.name);
  row('Dial size', part.shape === 'square'
    ? Number(part.dia).toFixed(2) + ' mm square'
    : 'Ø' + Number(part.dia || fit.dia).toFixed(2) + ' mm');
  if (part.cutCustom) {
    row('Dial cut', 'Custom — automatic cut is ' +
      (part.autoShape === 'square'
        ? Number(part.autoDia || 0).toFixed(2) + ' mm square'
        : 'Ø' + Number(part.autoDia || 0).toFixed(2) + ' mm'));
  }
  row('Thickness', '0.40 mm');
  row('Centre hole', dialHoleSpec(part, mv));
  row('Date aperture', part.date === 'none' ? 'None' :
    part.date === 'date430' ? '4:30 — VK63 standard cutout' :
      part.date === 'daydate3' ? (mv.family === 'miyota8215' ? "3 o'clock — Miyota 8205 day-date cutout" : "3 o'clock — NH36 day-date cutout") :
        part.date === 'date6' ? (mv.date === 'date6' ? "6 o'clock — VK64 standard cutout" : "6 o'clock — date-wheel overlay") :
          '3 o\'clock' + (mv.family === 'nh35' || mv.family === 'nh34' ? ' — NH35 standard cutout' : ''));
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
    /* Every catalog case puts the crown at 3, so the Crown at 3 pair is kept; a family with
     * one pair of feet of its own names that pair and its clock positions instead. */
    var buildCase = state && typeof partOf === 'function' ? partOf(state, 'case') : null;
    var keep = null;
    pairs.forEach(function (g) { if (!keep && /crown at 3/i.test(g.pair)) keep = g; });
    if (!keep && pairs.length) keep = pairs[0];
    row('Feet to keep', (keep
      ? keep.pair + ' (' + keep.items.map(function (p) { return p.clock; }).join(' / ') + ')'
      : 'confirm with the maker') +
      (buildCase ? '' : " — confirm the case's crown position"));
    lines.push('  ' + fs.note);
  } else {
    row('Feet', 'confirm with the maker');
  }
  if (part.cutCustom) {
    lines.push('  Custom cut: ' + dialCutSizeText(part.shape, part.dia) +
      ' — confirm the feet sit inside the dial and clear the case.');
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
  lines.push('Artwork is grouped by print layer, back to front; the Print layers row above reads front to back.');
  lines.push('Empty layers are left out.');
  lines.push('Dashed guides mark the trim line, centre hole, date aperture and dial feet');
  lines.push('(feet numbered 1-4 on the guide).');
  lines.push('No holes are cut in the artwork: the maker cuts them.');
  if (part.logo && part.logo.data) {
    lines.push('The logo is embedded as an image; send the original logo file too.');
  }
  if (part.logo2 && part.logo2.data) {
    lines.push('The lower logo is embedded as an image; send the original lower logo file too.');
  }
  if (part.markerArt && part.markerArt.data) {
    lines.push('The marker artwork is embedded as an image; send the original marker artwork file too.');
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
  if (part.cutCustom) {
    lines.push('- Custom cut: confirm the ' + (part.shape === 'square' ? 'square ' : '') +
      'diameter, shape and feet position against the case.');
  }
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

/* Alignment guides drawn over the preview and the printed template: trim line, centre
 * hole, centre cross, track inset, dial feet and date aperture. */
function dialGuideSvg(part, mv) {
  if (!part) return '';
  var rr = part.dia / 2;
  var fit = DIAL_FIT[mv.family] || {};
  var feet = (fit.feetSet && fit.feetSet.positions) || [];
  var hole = dialHoleFor(part, mv);
  var s = '<g id="alignguides" data-guides="1" fill="none" stroke="#c0392b" stroke-width="0.12" stroke-dasharray="0.8 0.6">';
  s += dialOutlineSvg(part);
  if (hole) s += '<circle r="' + (hole / 2).toFixed(3) + '"/>';
  s += '<line x1="' + (-rr - 2).toFixed(2) + '" y1="0" x2="' + (rr + 2).toFixed(2) + '" y2="0"/>';
  s += '<line x1="0" y1="' + (-rr - 2).toFixed(2) + '" x2="0" y2="' + (rr + 2).toFixed(2) + '"/>';
  if (part.track !== false && (part.pattern || 'none') !== 'squarewave') {
    var gi = dialTrackInset(part);
    if (dialShapeOf(part) === 'square') {
      var gh = rr - gi, gc = Math.max(0, dialCorner(rr) - gi);
      s += '<rect x="' + (-gh).toFixed(2) + '" y="' + (-gh).toFixed(2) + '" width="' + (2 * gh).toFixed(2) +
        '" height="' + (2 * gh).toFixed(2) + '" rx="' + gc.toFixed(2) + '" ry="' + gc.toFixed(2) +
        '" stroke-opacity=".55" stroke-dasharray="0.3 0.4"/>';
    } else {
      s += '<circle r="' + (rr - gi).toFixed(2) + '" stroke-opacity=".55" stroke-dasharray="0.3 0.4"/>';
    }
  }
  feet.forEach(function (p) {
    s += '<g transform="rotate(' + p.deg + ')">' +
      '<line x1="0" y1="' + (-(rr - 0.5)).toFixed(2) + '" x2="0" y2="' + (-(rr - 3.6)).toFixed(2) + '"/>' +
      '<circle cy="' + (-(rr - 3.6)).toFixed(2) + '" r="0.34" fill="#c0392b" stroke="none"/></g>';
  });
  var dateBox = dialDateCutBox(part);
  if (dateBox) s += '<rect x="' + dateBox.left.toFixed(2) + '" y="' + dateBox.top.toFixed(2) +
    '" width="' + (dateBox.right - dateBox.left).toFixed(2) + '" height="' + (dateBox.bottom - dateBox.top).toFixed(2) + '"/>';
  return s + '</g>';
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
  var hole = dialHoleFor(part, mv);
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
    (part.cutCustom ? ' (custom cut)' : '') +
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
  s += '<g id="artwork">';
  dialPrintLayers(part).slice().reverse().forEach(function (type) {
    var inner = dialFaceLayerSvg(part, type, rr);
    if (!inner) return;
    s += '<g id="layer-' + dialEsc(type) + '">' + inner + '</g>';
  });
  s += '</g>';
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
  var dww = dialDateWindow(part, rr);
  if (dww) {
    dr = { x: dww.cx - dww.w / 2, y: dww.cy - dww.h / 2, w: dww.w, h: dww.h };
  } else {
    if (part.date === 'date3') dr = { x: rr * 0.46, y: -1.45, w: 3.4, h: 2.7 };
    if (part.date === 'date430') dr = { x: rr * 0.515 - 1.65, y: rr * 0.515 - 1.05, w: 3.3, h: 2.1 };
    if (part.date === 'date6') dr = { x: -1.7, y: rr * 0.46 - 1.45, w: 3.4, h: 2.7 };
  }
  if (dr) s += '<rect x="' + dr.x.toFixed(2) + '" y="' + dr.y.toFixed(2) + '" width="' + dr.w.toFixed(2) + '" height="' + dr.h.toFixed(2) + '"' +
    (part.date === 'date430'
      ? ' transform="rotate(45 ' + (dr.x + dr.w / 2).toFixed(2) + ' ' + (dr.y + dr.h / 2).toFixed(2) + ')"'
      : '') + '/>';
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
  out.push('PROOF CHECKLIST — ' + (name || 'Watch design'));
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
