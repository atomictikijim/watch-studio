/* Watch Studio — starter catalogue
 * All dimensions are millimetres. Prices are rough estimates, not quotes: they are checked
 * on the date in PRICES_CHECKED below and leave out shipping, duties and a maker's labour.
 * A part may carry its own `checked` (YYYY-MM-DD) when its price is refreshed on its own;
 * anything without one is as fresh as PRICES_CHECKED.
 * "handBores" are the nominal hand-hole sizes: h / m / s (seconds), plus
 * gmt, chrono (centre stopwatch) and sub (subdial hand) where the calibre has them.
 * "mount" is the case footprint; "family" decides dial feet, dial openings and hands.
 *
 * Movement figures come from maker drawings and supplier sheets:
 *   NH34A   Ø27.40 × 5.32 · hands 1.50 / 0.88 / 0.20 + 2.20 GMT · 28.5 dial, 2.7 centre hole
 *   NH35A   Ø27.40 × 5.32 · hands 1.50 / 0.90 / 0.20
 *   Miyota 8215  Ø26.00 × 5.67 (7.40 overall) · hands 1.52 / 1.00 / 0.17 · date at 3 · 28.5 dial
 *   Miyota 9039  Ø26.00 × 3.90 · hands 1.52 / 1.00 / 0.17 · no date · 28.0 dial, 2.00 centre hole
 *   Miyota 9075  Ø26.00 × 4.92 · hands 1.52 / 1.00 / 0.17 + 2.00 GMT · date at 3 · 28.0 dial, 2.50 hole
 *   Miyota 8205  Ø26.00 × 5.67 · hands 1.52 / 1.00 / 0.17 · day-date at 3 · 28.5 dial
 *   Miyota 2115  Ø23.70 × 4.15 · quartz, date at 3 · hands 1.20 / 0.70 / 0.17 · 27.5 dial, 1.70 hole
 *   Miyota 2035  15.30 × 18.50 × 3.15 · quartz, no date · hands 1.20 / 0.70 / 0.17 · 27.5 dial, 1.70 hole
 *   VK63    Ø30.80 × 5.10 · 13.5 ligne · 3-6-9 registers · date at 4:30 · 2 pushers
 *   VK64    Ø30.80 × 5.10 · 13.5 ligne · 24-hour at 3, 60-minute at 9 · date at 6 · 2 pushers
 *   ST1901  Ø31.30 × 5.85 · hands 1.40 / 0.95 / 0.28 / 0.29 / 0.25 · registers at 3 and 9
 *   VH31    Ø25.60 × 3.45 · quartz, sweeping seconds, no date · hands 1.20 / 0.70 / 0.17
 *   Ronda   Ø25.60 × 3.00 · quartz, date at 3 · hands 1.20 / 0.70 / 0.20; the 515.24H adds a 0.20 GMT
 * The two quartz calibres share only the 25.6 mm case mount: dial feet and hands differ.
 *
 * AliExpress listings are cheap but dimensions vary between sellers: verify bores,
 * diameters and threads on the exact listing before ordering.
 * Bliger listings (bliger.com) name one case for several calibres and one dial for several
 * feet sets; each row here carries the single family the app can offer it as. The Bliger
 * rows with a colour or finish suffix are the colourways the listing sells (checked
 * 2026-12-29): a dial, hand set, insert or bracelet is one row per colour the shop shows.
 */

/* Where each supplier's own search lives. The catalogue deliberately carries no product
 * URLs — a listing moves or sells out, and a dead link in a build sheet is worse than
 * none — so a part links to the supplier's search for that part, which still lands on
 * the right shop for the exact thing being ordered. */
var SUPPLIER_SITES = {
  'AliExpress':  { site: 'https://www.aliexpress.com/',  search: 'https://www.aliexpress.com/wholesale?SearchText=' },
  'Cousins UK':  { site: 'https://www.cousinsuk.com/',   search: 'https://www.cousinsuk.com/search?searchTerm=' },
  'Esslinger':   { site: 'https://www.esslinger.com/',   search: 'https://www.esslinger.com/search.php?search_query=' },
  'Namoki Mods': { site: 'https://www.namokimods.com/',  search: 'https://www.namokimods.com/search?q=' },
  'eBay':         { site: 'https://www.ebay.com/',         search: 'https://www.ebay.com/sch/i.html?_nkw=' },
  'Allwatchparts': { site: 'https://allwatchparts.com/',   search: 'https://allwatchparts.com/search.asp?keyword=' },
  'Hps1source':  { site: 'https://www.hps1source.com/',   search: 'https://www.hps1source.com/search?q=' },
  'GESMART':     { site: 'https://gewatchparts.com/',     search: 'https://gewatchparts.com/search?q=' },
  'ST Supply':   { site: 'https://stsupply.com/',         search: 'https://stsupply.com/catalogsearch/result/?q=' },
  'Sofly':       { site: 'https://www.soflypart.com/',    search: 'https://www.soflypart.com/?s=' },
  'Watch-Modz':  { site: 'https://watch-modz.com/',        search: 'https://watch-modz.com/search?q=' },
  'Weezmods':    { site: 'https://weezmods.com/',          search: 'https://weezmods.com/en-us/search?q=' },
  'Tandorio':    { site: 'https://tandoriowatch.com/',    search: 'https://tandoriowatch.com/search?q=' },
  'Watchband-Shop': { site: 'https://www.watchband-shop.com/', search: 'https://www.watchband-shop.com/search?search=' },
  'SecTime':     { site: 'https://www.sectime.co.uk/',     search: 'https://www.sectime.co.uk/index.php?main_page=advanced_search_result&keyword=' },
  'Meridiano':   { site: 'https://www.meridiano.fr/',      search: 'https://www.meridiano.fr/search?q=' },
  'WR Accessories': { site: 'https://wraccessories.com/',   search: 'https://wraccessories.com/search?q=' },
  'Bliger':      { site: 'https://www.bliger.com/',        search: 'https://www.bliger.com/products/search?keyword=' },
  'AJuiceT':     { site: 'https://ajuicet.com/',          search: 'https://ajuicet.com/search?q=' },
  'Nomods':      { site: 'https://nomods.co/',            search: 'https://nomods.co/search?q=' },
  'Watch-Supply': { site: 'https://www.watch-supply.co.uk/', search: 'https://www.watch-supply.co.uk/search?q=' }
};

/* The day the prices below were read off the suppliers. The parts list, the copy-out and the
 * build sheet all say this date, and `npm run catalogue:check` prints the parts oldest first
 * so a refresher pass is a task list rather than a guess. */
var PRICES_CHECKED = '2026-12-08';

/* A brushed case is banded, not bright: fine alternating light and dark lines across the case,
 * which is what a lathe and a hand pad leave. At tray size the bands read as a texture the
 * polished case does not have. */
var CASE_BRUSH_STOPS = (function () {
  var out = [];
  for (var i = 0; i < 9; i++) {
    out.push([i / 9, '#d7dee5']);
    out.push([i / 9 + 0.055, '#aeb7c0']);
  }
  out.push([1, '#d3dae1']);
  return out;
})();

/* The finishes a case can declare, each one with the tone the drawing paints it in. A case
 * carries one `finish` from this list, and `defs()` in `app.js` builds one gradient per entry
 * here, so a finish cannot be sold with no paint: the drawing reads its colours from this list
 * and has none of its own. `tone` is the gradient's id — steel keeps the plain `steel` gradient
 * the crown, buckle and bracelet also draw with — `stops` are that gradient's colour stops, and
 * `x2` is the diagonal, 0.3 unless the finish wants a different fall of light. A new finish is
 * one row here and then the case rows; a value outside this list is refused by
 * `npm run catalogue:check`, and so is a row with no tone or no stops. */
var CASE_FINISHES = [
  { id: 'steel', tone: 'steel', x2: 0.25, stops: [[0, '#e3e8ed'], [0.26, '#a9b2bc'], [0.5, '#828b95'],
    [0.74, '#adb6c0'], [1, '#dde3e9']] },
  { id: 'polished', tone: 'finishPolished', stops: [[0, '#ffffff'], [0.18, '#e4eaef'], [0.42, '#9fa8b2'],
    [0.62, '#f5f9fc'], [0.82, '#aab3bd'], [1, '#eef3f8']] },
  { id: 'brushed', tone: 'finishBrushed', x2: 0, stops: CASE_BRUSH_STOPS },
  { id: 'bead-blasted', tone: 'finishBead', x2: 0.25, stops: [[0, '#bcc3ca'], [0.34, '#9aa2aa'],
    [0.62, '#8d959d'], [1, '#aeb5bd']] },
  { id: 'black-pvd', tone: 'finishBlackPvd', stops: [[0, '#6f767e'], [0.22, '#3a4046'], [0.5, '#191d21'],
    [0.78, '#2b3137'], [1, '#4d545b']] },
  { id: 'titanium', tone: 'finishTitanium', stops: [[0, '#d1d7dd'], [0.3, '#9aa2ab'], [0.56, '#79808a'],
    [0.8, '#a5adb6'], [1, '#c2cad1']] },
  { id: 'bronze', tone: 'finishBronze', stops: [[0, '#e4bb90'], [0.3, '#bb8352'], [0.56, '#7d5230'],
    [0.8, '#aa7742'], [1, '#d2a576']] },
  { id: 'gold-plate', tone: 'finishGold', stops: [[0, '#fcf4c8'], [0.3, '#e0c067'], [0.56, '#a5822e'],
    [0.8, '#d3b356'], [1, '#f2e2aa']] },
  { id: 'rose-gold', tone: 'finishRose', stops: [[0, '#f8dbce'], [0.3, '#ddaa97'], [0.56, '#a86e5c'],
    [0.8, '#d19c88'], [1, '#eec8b9']] }
];

var CATALOG = {

  movements: [
    {
      id: 'nh35', name: 'Seiko NH35A', family: 'nh35', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.27,
      handBores: { h: 1.50, m: 0.90, s: 0.20 }, date: 'date3',
      drawing: 'https://timemodule.com/upload/category/24/spec_sheet/NH35_SS.pdf',
      price: 34.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 21,600 vph · date at 3'
    },
    {
      id: 'nh36', name: 'Seiko NH36A', family: 'nh35', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.27,
      handBores: { h: 1.50, m: 0.90, s: 0.20 }, date: 'daydate3',
      drawing: 'https://timemodule.com/upload/category/25/spec_sheet/NH36_SS.pdf',
      price: 41.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 21,600 vph · day-date at 3'
    },
    {
      id: 'nh38', name: 'Seiko NH38', family: 'nh35', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.27,
      handBores: { h: 1.50, m: 0.90, s: 0.20 }, date: 'none',
      price: 38.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 21,600 vph · no date'
    },
    {
      id: 'nh34', name: 'Seiko NH34A GMT', family: 'nh34', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.67,
      gmt: true, handBores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 }, date: 'date3',
      drawing: 'https://timemodule.com/upload/category/23/spec_sheet/NH34_SS.pdf',
      price: 59.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 4 hands · GMT 2.20 bore · 2.7–2.88 mm dial hole'
    },
    {
      id: 'm9015', name: 'Miyota 9015', family: 'miyota9015', mount: 'miyota9015', dia: 26.0, height: 3.90, stack: 2.10,
      handBores: { h: 1.52, m: 1.00, s: 0.17 }, date: 'date3',
      drawing: 'https://miyotamovement.com/uploads/product/product_GRZasplzcESHFnDKI0.pdf',
      price: 52.00, supplier: 'AliExpress',
      spec: 'Ø26.00 · 3.90 mm · 28,800 vph · date at 3'
    },
    {
      /* Miyota 8215: the 11 1/2 ligne standard automatic. Miyota's drawing gives Ø26.00 ×
       * 5.67 mm, 7.40 mm overall (hand stack 1.73), posts 1.52 / 1.00 / 0.17, a 2.00 mm centre
       * hole, stem 065-212 and a 2.35 × 1.90 mm date window at 3 on the 33E (the 36E puts the
       * window at 6). Price from Allwatchparts, checked 2026-12-28. */
      id: 'm8215', name: 'Miyota 8215', family: 'miyota8215', mount: 'miyota8215', dia: 26.0, height: 5.67, stack: 1.73,
      handBores: { h: 1.52, m: 1.00, s: 0.17 }, date: 'date3',
      drawing: 'https://miyotamovement.com/uploads/product/product_LGuS8EY5DX03RiBaJH.pdf',
      price: 48.95, supplier: 'Allwatchparts', checked: '2026-12-28',
      spec: 'Ø26.00 · 5.67 mm · 21,600 vph · date at 3'
    },
    {
      /* Miyota 9039: the no-date 9015. Same 26 mm frame, 3.90 mm thick, same foot and hand
       * positions; Miyota's drawing gives a 2.00 mm dial hole and no date wheel. Price from
       * WR Accessories, checked 2026-12-29. */
      id: 'm9039', name: 'Miyota 9039', family: 'miyota9015', mount: 'miyota9015', dia: 26.0, height: 3.90, stack: 2.10,
      handBores: { h: 1.52, m: 1.00, s: 0.17 }, date: 'none',
      drawing: 'https://miyotamovement.com/uploads/product/product_2H8AEsfxUtpdGwhk9Y.pdf',
      price: 129.90, supplier: 'WR Accessories', checked: '2026-12-29',
      spec: 'Ø26.00 · 3.90 mm · 28,800 vph · no date'
    },
    {
      /* Miyota 9075: the 90-series true GMT. Ø26.00 × 4.92 mm, hand bores 1.52 / 1.00 / 0.17
       * plus a 2.00 mm GMT post, date at 3. The dial drawing gives a 2.50 mm centre hole and
       * the DH11 / DH12 feet (2:33 and 8:24) shared with the 9015. The pinion stack is 2.70 mm
       * from the drawing's hand-post heights (1.20 + 0.60 + 0.45 + 0.45), so it gets its own
       * mount and taller cases. Price from WR Accessories, checked 2026-12-29. */
      id: 'm9075', name: 'Miyota 9075 GMT', family: 'miyota9075', mount: 'miyota9075', dia: 26.0, height: 4.92, stack: 2.70,
      gmt: true, handBores: { h: 1.52, m: 1.00, s: 0.17, gmt: 2.00 }, date: 'date3',
      drawing: 'https://miyotamovement.com/uploads/product/product_q7oxcb0QX4ifOT9vmZ.pdf',
      price: 239.00, supplier: 'WR Accessories', checked: '2026-12-29',
      spec: 'Ø26.00 · 4.92 mm · 28,800 vph · true GMT · date at 3'
    },
    {
      /* Miyota 8205: the day-date 8215. Same 26 mm frame, 5.67 mm thick, same hands and dial
       * feet; the day and date show at 3. Price from Allwatchparts, checked 2026-12-29. */
      id: 'm8205', name: 'Miyota 8205', family: 'miyota8215', mount: 'miyota8215', dia: 26.0, height: 5.67, stack: 1.73,
      handBores: { h: 1.52, m: 1.00, s: 0.17 }, date: 'daydate3',
      drawing: 'https://miyotamovement.com/uploads/product/product_8jT5DEdzRXAsaSN2Bu.pdf',
      price: 47.95, supplier: 'Allwatchparts', checked: '2026-12-29',
      spec: 'Ø26.00 · 5.67 mm · 21,600 vph · day-date at 3'
    },
    {
      /* Miyota 2115: the 10 1/2 ligne quartz with date at 3. Ø23.70 × 4.15 mm, hands
       * 1.20 / 0.70 / 0.17, a 1.70 mm dial hole and the DH3 / DH4 feet (4:44 and 10:36).
       * GESMART case spacer rings seat it in existing quartz and NH35 cases. Price from
       * Hps1source, checked 2026-12-29. */
      id: 'm2115', name: 'Miyota 2115 quartz', family: 'miyota2115', mount: 'miyota2115', dia: 23.7, height: 4.15, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17 }, date: 'date3',
      drawing: 'https://miyotamovement.com/uploads/product/product_FREtlepYo6sNq5XQZD.pdf',
      price: 6.95, supplier: 'Hps1source', checked: '2026-12-29',
      spec: 'Ø23.70 · 4.15 mm · quartz · date at 3'
    },
    {
      /* Miyota 2035: the 6 3/4 × 8 ligne quartz, 15.30 × 18.50 × 3.15 mm. Hands
       * 1.20 / 0.70 / 0.17, a 1.70 mm dial hole and the DH1 / DH2 feet (5:18 and 11:34); no
       * date. Price from Allwatchparts, checked 2026-12-29. */
      id: 'm2035', name: 'Miyota 2035 quartz', family: 'miyota2035', mount: 'miyota2035', dia: 18.5, height: 3.15, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17 }, date: 'none',
      drawing: 'https://miyotamovement.com/uploads/product/product_pgSIG6yWb0akqcUhDf.pdf',
      price: 4.50, supplier: 'Allwatchparts', checked: '2026-12-29',
      spec: '15.30 × 18.50 mm · 3.15 mm · quartz · no date'
    },
    {
      id: 'vk63', name: 'TMI VK63 meca-quartz', family: 'vk63', mount: 'vk63', dia: 30.8, height: 5.10, stack: 1.50,
      chrono: true, subdials: '369', pushers: 2, date: 'date430',
      handBores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      drawing: 'https://timemodule.com/upload/category/33/spec_sheet/VK63_SS.pdf',
      price: 27.00, supplier: 'AliExpress',
      spec: 'Ø30.80 × 5.10 mm · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'vk64', name: 'TMI VK64 meca-quartz', family: 'vk64', mount: 'vk63', dia: 30.8, height: 5.10, stack: 1.50,
      chrono: true, subdials: '39vk', pushers: 2, date: 'date6',
      handBores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      drawing: 'https://timemodule.com/upload/category/34/spec_sheet/VK64_SS.pdf',
      price: 32.00, supplier: 'AliExpress',
      spec: 'Ø30.80 × 5.10 mm · 24-hour at 3 · 60-minute at 9 · date at 6'
    },
    {
      id: 'st1901', name: 'Seagull ST1901', family: 'st1901', mount: 'st1901', dia: 31.3, height: 5.85, stack: 2.05,
      chrono: true, subdials: '39', pushers: 2, date: 'none',
      handBores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      price: 115.00, supplier: 'AliExpress',
      spec: 'Ø31.30 × 5.85 mm · manual · small sec at 9, 30-min at 3'
    },
    {
      id: 'm7750', name: 'ETA 7750 chronograph (clone)', family: 'v7750', mount: 'v7750', dia: 30.0, height: 7.9, stack: 2.6,
      chrono: true, subdials: '6912', pushers: 2, date: 'date3',
      handBores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      drawing: 'https://www.cousinsuk.com/pdf/products/9910_eta%207750%202006%20version.pdf',
      price: 128.00, supplier: 'Esslinger',
      spec: 'Ø30.0 × 7.9 mm · automatic · 30-min at 12, small sec at 9, 12-hour at 6'
    },
    {
      id: 'vh31', name: 'Seiko VH31 quartz', family: 'vh31', mount: 'qt25', dia: 25.6, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17 }, date: 'none',
      price: 12.00, supplier: 'AliExpress',
      spec: 'Ø25.60 · 3.45 mm · sweeping seconds · no date'
    },
    {
      id: 'r515', name: 'Ronda 515 quartz', family: 'ronda515', mount: 'qt25', dia: 25.6, height: 3.00, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.20 }, date: 'date3',
      price: 18.00, supplier: 'Cousins UK',
      spec: 'Ø25.60 · 3.00 mm · date at 3 · Swiss quartz'
    },
    {
      id: 'r515_24h', name: 'Ronda 515.24H GMT quartz', family: 'ronda515', mount: 'qt25', dia: 25.6, height: 3.10, stack: 1.50,
      gmt: true, handBores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 }, date: 'date3',
      price: 26.00, supplier: 'Cousins UK',
      spec: 'Ø25.60 · 3.10 mm · 4 hands · GMT 0.20 bore · quartz'
    },
    /* The VH60–VH65 share the VH31 casing and hand sizes, so the qt25 cases take them.
     * SP28 is Sunon's 23.7 mm quartz with the same 1.20 / 0.70 / 0.17 hands. Prices and
     * suppliers are from the movement list checked 2026-12-24. */
    {
      id: 'vh60', name: 'Seiko VH60 quartz', family: 'vh60', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '6',
      drawing: 'https://timemodule.com/upload/category/57/spec_sheet/VH60_SS.pdf',
      price: 15.00, supplier: 'Allwatchparts', checked: '2026-12-24',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · 24-hour at 6 · no date'
    },
    {
      id: 'vh61', name: 'Seiko VH61 quartz', family: 'vh61', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '12-6',
      drawing: 'https://timemodule.com/upload/category/59/spec_sheet/VH61_SS.pdf',
      price: 12.95, supplier: 'Allwatchparts', checked: '2026-12-24',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · date at 12 · 24-hour at 6'
    },
    {
      id: 'vh63', name: 'Seiko VH63 quartz', family: 'vh63', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '3-6-9',
      drawing: 'https://timemodule.com/upload/category/61/spec_sheet/VH63_SS.pdf',
      price: 15.50, supplier: 'Hps1source', checked: '2026-12-24',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · date at 3 · 24-hour at 6 · day at 9'
    },
    {
      id: 'vh64', name: 'Seiko VH64 quartz', family: 'vh64', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '3-9',
      drawing: 'https://timemodule.com/upload/category/60/spec_sheet/VH64_SS.pdf',
      price: 17.50, supplier: 'Hps1source', checked: '2026-12-24',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · date at 3 · day at 9'
    },
    {
      id: 'vh65', name: 'Seiko VH65 quartz', family: 'vh65', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '3',
      drawing: 'https://timemodule.com/upload/category/58/spec_sheet/VH65_SS.pdf',
      price: 11.95, supplier: 'Allwatchparts', checked: '2026-12-24',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · date at 3'
    },
    {
      id: 'sp28', name: 'Sunon SP28 quartz', family: 'sp28', mount: 'qt25', dia: 23.7, height: 4.15, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17 }, date: 'date3',
      price: 16.00, supplier: 'GESMART', checked: '2026-12-24',
      spec: 'Ø23.70 · 4.15 mm · sweep seconds · date at 3, 6 or 7 by version'
    },
    {
      id: 'm6s21', name: 'Miyota 6S21 quartz chrono', family: 'miyota6s21', mount: 'miyota6s21', dia: 34.6, height: 4.90, stack: 2.50,
      chrono: true, subdials: '39c', pushers: 2, date: 'date430',
      handBores: { h: 1.20, m: 0.70, s: 0.26, chrono: 0.17, sub: 0.26 },
      drawing: 'https://miyotamovement.com/uploads/product/product_KonyZRhTlt08gUE75f.pdf',
      price: 28.50, supplier: 'Hps1source', checked: '2026-12-24',
      spec: 'Ø34.60 · 4.90 mm · chrono · small sec at 3 · 60-min at 9 · date at 4:30'
    },
    {
      id: 'vh68', name: 'Seiko VH68 quartz', family: 'vh68', mount: 'qt25', dia: 23.7, height: 3.45, stack: 1.50,
      handBores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 }, date: 'none', subdials: '2-6-10',
      price: 8.00, supplier: 'Sofly', checked: '2026-12-25',
      spec: 'Ø23.70 · 3.45 mm · sweep seconds · date at 2 · 24-hour at 6 · day at 10'
    },
    {
      id: 'm6s10', name: 'Miyota 6S10 quartz chrono', family: 'miyota6s10', mount: 'miyota6s21', dia: 34.6, height: 4.90, stack: 2.50,
      chrono: true, subdials: '6s10', pushers: 2, date: 'date3',
      handBores: { h: 1.20, m: 0.70, s: 0.26, chrono: 0.17, sub: 0.26 },
      price: 21.00, supplier: 'Hps1source', checked: '2026-12-25',
      spec: 'Ø34.60 · 4.90 mm · chrono · 1/20 sec at 12 · small sec at 6 · 60-min at 9 · date at 3'
    },
    {
      id: '1f21', name: 'Seiko 1F21 quartz', family: '1f21', mount: '1f21', dia: 12.5, height: 2.40, stack: 1.07,
      handBores: { h: 0.90, m: 0.45, s: 0.20 }, date: 'none',
      price: 94.80, supplier: 'ST Supply', checked: '2026-12-24',
      spec: '10.0 × 12.5 mm · 2.4 mm thick · sweep seconds · no date · ladies'
    },
    /* Listed for reference only: the movement list has no build with these fitted, or they
     * are sold only inside watches. They stay in the tray so the list is complete, and every
     * case, dial and hand set is blocked for them with a note that says why. */
    {
      id: '5s21', name: 'Seiko 5S21 quartz (vintage)', reference: true,
      price: 120.00, supplier: 'eBay', checked: '2026-12-24',
      spec: 'Ø24.0 mm · 2.3 mm · true smooth sweep · no date · used watches only',
      note: 'Reference only: vintage rebuild, out of production and sold in used watches. No case, dial or hands are listed for it.'
    },
    {
      id: '5s42', name: 'Seiko 5S42 quartz (vintage)', reference: true,
      price: 120.00, supplier: 'eBay', checked: '2026-12-24',
      spec: 'Ø24.0 mm · true smooth sweep · date at 3 · used watches only',
      note: 'Reference only: vintage rebuild, out of production and sold in used watches. No case, dial or hands are listed for it.'
    },
    {
      id: 'beta21', name: 'Swiss Beta 21 (vintage)', reference: true,
      price: 500.00, supplier: 'eBay', checked: '2026-12-24',
      spec: '30.9 × 26.5 mm · true smooth sweep · used watches only',
      note: 'Reference only: rare 1970s rebuild, sold inside complete vintage watches. No case, dial or hands are listed for it.'
    },
    {
      id: 'nm10', name: 'Bulova Precisionist NM10 (262 kHz)', reference: true,
      price: 500.00, supplier: 'eBay', checked: '2026-12-24',
      spec: '262 kHz · 16 ticks a second · date · in watches only',
      note: 'Reference only: not sold loose; it comes in Bulova Precisionist watches. No case, dial or hands are listed for it.'
    },
    {
      id: 'accutron2', name: 'Bulova Accutron II (262 kHz)', reference: true,
      price: 150.00, supplier: 'eBay', checked: '2026-12-24',
      spec: '262 kHz · 16 ticks a second · used watches only',
      note: 'Reference only: out of production and sold in used watches. No case, dial or hands are listed for it.'
    },
    {
      id: 'accutron_es', name: 'Accutron electrostatic (current)', reference: true,
      price: 3000.00, supplier: 'eBay', checked: '2026-12-24',
      spec: 'sweeps smoothly · current model · not a build option',
      note: 'Reference only: a current Accutron watch, not a build option. No case, dial or hands are listed for it.'
    }
  ],

  /* Spacer adapters bridge a movement to a case and dial it was not cut for. `to` is the case
   * mount; `dial` names the dial feet family when the spacer only seats the movement and keeps
   * its own dial feet, and defaults to `to`. The VH31 clip gives NH35 case mount and dial feet
   * holes, as used in the VH31 Santos-style build. The Ronda 515 ring seats the 515 / 515.24H
   * in an NH35 / NH34 case and leaves the Ronda dial on its own feet. The Meridiano quartz
   * spacer seats the VH60–VH68 in NH35 cases with NH35 dial feet holes; the AliExpress
   * 29.5 mm ring does the same for the SP28. */
  adapters: [
    {
      id: 'a_vh31_nh35', name: 'VH31-to-NH35 spacer adapter',
      from: 'vh31', to: 'nh35',
      price: 3.00, supplier: 'AliExpress', checked: '2026-12-23',
      spec: 'Clips onto the VH31 · NH35 case mount · NH35 dial feet holes'
    },
    {
      id: 'a_r515_nh35', name: 'Ronda 515-to-NH35 movement spacer',
      from: 'ronda515', to: 'nh35', dial: 'ronda515',
      price: 1.09, supplier: 'AliExpress', checked: '2026-12-24',
      spec: 'Seats Ronda 515 / 515.24H in an NH35 / NH34 case · Ø28.7 outside · Ø25.6 inside · 5 mm deep · Ronda dial feet · check dial height'
    },
    {
      id: 'a_vh60_nh35', name: 'VH60-to-NH35 movement spacer',
      from: 'vh60', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH60 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdial at 6'
    },
    {
      id: 'a_vh61_nh35', name: 'VH61-to-NH35 movement spacer',
      from: 'vh61', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH61 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdials at 12 and 6'
    },
    {
      id: 'a_vh63_nh35', name: 'VH63-to-NH35 movement spacer',
      from: 'vh63', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH63 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdials at 3, 6 and 9'
    },
    {
      id: 'a_vh64_nh35', name: 'VH64-to-NH35 movement spacer',
      from: 'vh64', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH64 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdials at 3 and 9'
    },
    {
      id: 'a_vh65_nh35', name: 'VH65-to-NH35 movement spacer',
      from: 'vh65', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH65 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdial at 3'
    },
    {
      id: 'a_vh68_nh35', name: 'VH68-to-NH35 movement spacer',
      from: 'vh68', to: 'nh35',
      price: 3.00, supplier: 'Meridiano', checked: '2026-12-27',
      spec: 'Seats VH68 in an NH35 / NH36 / NH38 / NH70 / NH72 case · NH35 dial feet holes · moulded plastic · custom dial needs the subdials at 2, 6 and 10'
    },
    {
      id: 'a_2115_qt25', name: 'Miyota 2105/2115-to-quartz spacer ring',
      from: 'miyota2115', to: 'qt25', dial: 'miyota2115',
      price: 13.00, supplier: 'GESMART', checked: '2026-12-29',
      spec: 'Ø25.5 × 5.0 mm plastic case ring · seats Miyota 2105 / 2115 in a 25.6 mm quartz case · 2115 dial feet kept'
    },
    {
      id: 'a_2115_nh35', name: 'Miyota 2105/2115-to-NH35 spacer ring',
      from: 'miyota2115', to: 'nh35', dial: 'miyota2115',
      price: 12.00, supplier: 'GESMART', checked: '2026-12-29',
      spec: 'Ø28 × 4.8 mm plastic case ring · seats Miyota 2105 / 2115 in an NH35 / NH36 / NH38 / NH34 case · 2115 dial feet kept'
    },
    {
      id: 'a_2035_nh35', name: 'Miyota 2035-to-NH35 spacer ring',
      from: 'miyota2035', to: 'nh35', dial: 'miyota2035',
      price: 15.00, supplier: 'GESMART', checked: '2026-12-29',
      spec: 'Ø28 × 3.7 mm plastic case ring (3 per pack) · seats a Miyota 2035 in an NH35 / NH36 / NH38 / NH34 case · 2035 dial feet kept'
    }
  ],

  cases: [
    {
      id: 'c40diver', name: '40 mm diver case, 316L', family: 'nh35', finish: 'steel',
      dia: 40, height: 12.4, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 68.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · 31.5 mm crystal · 38.0 bezel'
    },
    {
      id: 'c36explorer', name: '36 mm explorer case', family: 'nh35', finish: 'steel',
      dia: 36, height: 11.2, lugWidth: 20, crystalDia: 30.0, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 62.00, supplier: 'Namoki Mods',
      spec: 'Ø36 · lug 20 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c38field', name: '38 mm field case, brushed', family: 'nh35', finish: 'brushed',
      dia: 38, height: 11.6, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 55.00, supplier: 'Cousins UK',
      spec: 'Ø38 · lug 20 · 30.5 mm crystal · plain bezel'
    },
    {
      id: 'c42pilot', name: '42 mm pilot case, PVD', family: 'nh35', finish: 'black-pvd',
      dia: 42, height: 12.8, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 74.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 33.0 mm crystal · plain bezel'
    },
    {
      id: 'c39dress', name: '39 mm dress case, polished', family: 'nh35', finish: 'polished',
      dia: 39, height: 10.8, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 88.00, supplier: 'Esslinger',
      spec: 'Ø39 · lug 20 · 30.6 mm crystal · plain bezel'
    },
    {
      id: 'c36dress', name: '36 mm slim dress case', family: 'nh35', finish: 'steel',
      dia: 36, height: 10.4, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 79.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 crystal · 10.4 mm slim'
    },
    {
      id: 'c36slim', name: '36 mm slim case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 36, height: 9.2, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 71.00, supplier: 'AliExpress',
      spec: 'Ø36 · lug 18 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c40gmt', name: '40 mm GMT case, 24 h bezel', family: 'nh35', finish: 'steel', gmtClear: true,
      dia: 40, height: 12.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', crownTube: 'screw',
      price: 78.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · 38.0 bezel · GMT pinion clearance'
    },
    {
      id: 'c39gmt', name: '39 mm traveller case', family: 'nh35', finish: 'steel', gmtClear: true,
      dia: 39, height: 11.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      fixedBezel: { scale: 'gmt24', ink: '#1b2026' },
      price: 84.00, supplier: 'Cousins UK',
      spec: 'Ø39 · lug 20 · 30.6 crystal · no bezel · GMT clearance'
    },
    {
      id: 'c39daytona', name: '39 mm racing chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 39, height: 12.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 29.6,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 72.00, supplier: 'AliExpress',
      spec: 'Ø39 · lug 20 · 38.0 tachy bezel · 2 pushers'
    },
    {
      id: 'c40chrono', name: '40 mm steel chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 40, height: 12.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 58.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · plain bezel · 2 pushers'
    },
    {
      id: 'c40seagull', name: '40 mm ST19 chrono case', family: 'st1901', finish: 'steel', pushers: 2,
      dia: 40, height: 13.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 66.00, supplier: 'Esslinger',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 2 pushers'
    },
    {
      id: 'c36quartz', name: '36 mm slim quartz case', family: 'qt25', finish: 'steel',
      dia: 36, height: 8.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 46.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c38diver', name: '38 mm diver case, slim', family: 'nh35', finish: 'steel',
      dia: 38, height: 11.4, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 64.00, supplier: 'AliExpress',
      spec: 'Ø38 · lug 20 · 31.5 crystal · 38.0 bezel · 11.4 mm thin'
    },
    {
      id: 'c42cushion', name: '42 mm cushion diver case', family: 'nh35', finish: 'steel',
      dia: 42, height: 13.2, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt', shape: 'cushion', guards: true, crownTube: 'screw',
      fixedBezel: { scale: 'dive', face: '#0c1014', accent: '#f2f4f6' },
      price: 82.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 33.0 crystal · cushion'
    },
    {
      id: 'c36tonneau', name: '36 mm tonneau pilot case', family: 'nh35', finish: 'black-pvd',
      dia: 36, height: 11.2, lugWidth: 18, crystalDia: 30.5, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push', shape: 'tonneau',
      price: 104.00, supplier: 'Namoki Mods',
      spec: '36 mm tonneau · lug 18 · 41.3 mm lug-to-lug · 30.5 crystal'
    },
    {
      id: 'c38square', name: '38 mm square case', family: 'nh35', finish: 'steel',
      dia: 38, height: 13.0, lugWidth: 21, crystalDia: 31.0, dialOpening: 27.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw', shape: 'square',
      price: 86.00, supplier: 'AliExpress',
      spec: '38 mm square · lug 21 · 27.0 mm square dial · 31.0 square crystal'
    },
    {
      id: 'c38square_pvd', name: '38 mm square case, black PVD', family: 'nh35', finish: 'black-pvd',
      dia: 38, height: 13.0, lugWidth: 21, crystalDia: 31.0, dialOpening: 27.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw', shape: 'square',
      price: 58.10, supplier: 'AliExpress', checked: '2026-12-17',
      spec: '38 mm square · lug 21 · 27.0 mm square dial · 31.0 square crystal'
    },
    {
      id: 'c40titanium', name: '40 mm titanium diver case', family: 'nh35', finish: 'titanium',
      dia: 40, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', crownTube: 'screw',
      guards: true,
      price: 149.00, supplier: 'Esslinger',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 38.0 bezel · titanium'
    },
    {
      id: 'c38dress_slim', name: '38 mm dress case, rose', family: 'nh35', finish: 'rose-gold',
      dia: 38, height: 10.8, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 92.00, supplier: 'Namoki Mods',
      spec: 'Ø38 · lug 20 · 30.6 crystal · 10.8 mm slim · rose finish'
    },
    {
      id: 'c34vintage', name: '34 mm vintage dress case', family: 'nh35', finish: 'steel',
      dia: 34, height: 10.4, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 76.00, supplier: 'Cousins UK',
      spec: 'Ø34 · lug 18 · 30.0 crystal · 10.4 mm'
    },
    {
      id: 'c39miyota', name: '39 mm ultra-slim case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 39, height: 8.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'miyota-std',
      price: 84.00, supplier: 'Esslinger',
      spec: 'Ø39 · lug 20 · 30.6 crystal · 8.4 mm ultra-slim'
    },
    {
      id: 'c39field_pvd', name: '39 mm field case, black PVD', family: 'nh35', finish: 'black-pvd',
      dia: 39, height: 11.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 58.00, supplier: 'AliExpress',
      spec: 'Ø39 · lug 20 · 30.5 crystal · black PVD'
    },
    {
      id: 'c36field', name: '36 mm field case, bead-blasted', family: 'nh35', finish: 'bead-blasted',
      dia: 36, height: 11.0, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 51.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 crystal · bead-blasted'
    },
    {
      id: 'c42field_ti', name: '42 mm field case, titanium', family: 'nh35', finish: 'titanium',
      dia: 42, height: 12.2, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 118.00, supplier: 'Namoki Mods',
      spec: 'Ø42 · lug 22 · 33.0 crystal · titanium'
    },
    {
      id: 'c42gmt', name: '42 mm GMT case, ceramic bezel', family: 'nh35', finish: 'steel', gmtClear: true,
      dia: 42, height: 13.0, lugWidth: 22, crystalDia: 31.5, dialOpening: 31.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 96.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 38.0 bezel · GMT pinion clearance'
    },
    {
      id: 'c38gmt', name: '38 mm vintage GMT case', family: 'nh35', finish: 'steel', gmtClear: true,
      dia: 38, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 29.8,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 71.00, supplier: 'Esslinger',
      spec: 'Ø38 · lug 20 · 31.5 crystal · 38.0 bezel · GMT clearance'
    },
    {
      id: 'c38chrono', name: '38 mm slim chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 38, height: 11.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 64.00, supplier: 'AliExpress',
      spec: 'Ø38 · lug 20 · plain bezel · 2 pushers'
    },
    {
      id: 'c41chrono_ceramic', name: '41 mm ceramic chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 41, height: 12.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 78.00, supplier: 'Namoki Mods',
      spec: 'Ø41 · lug 20 · 38.0 bezel · 2 pushers'
    },
    {
      id: 'c42st19', name: '42 mm ST19 case, exhibition back', family: 'st1901', finish: 'steel', pushers: 2,
      dia: 42, height: 13.6, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 89.00, supplier: 'Esslinger',
      spec: 'Ø42 · lug 22 · 33.0 crystal · 2 pushers'
    },
    {
      id: 'c42champ', name: '42 mm 7750 chrono case', family: 'v7750', finish: 'steel', pushers: 2,
      dia: 42, height: 14.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 96.00, supplier: 'Namoki Mods',
      spec: 'Ø42 · lug 20 · 31.5 crystal · 2 pushers · 14.2 mm for the 7750 stack'
    },
    {
      id: 'c38quartz', name: '38 mm quartz case, steel', family: 'qt25', finish: 'steel',
      dia: 38, height: 9.0, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 49.00, supplier: 'Cousins UK',
      spec: 'Ø38 · lug 20 · 30.5 crystal · plain bezel'
    },
    {
      id: 'c33quartz', name: '33 mm quartz dress case', family: 'qt25', finish: 'steel',
      dia: 33, height: 8.2, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 43.00, supplier: 'AliExpress',
      spec: 'Ø33 · lug 18 · 30.0 crystal · 8.2 mm'
    },

    /* ---- NH35 / NH36 / NH38 (and the NH34, which mounts in the same footprint) ----
     * A case is only listed if the catalogue already sells every part it needs: a crystal and a
     * chapter ring that meet its seat, an insert where it has a bezel recess, a dial of the
     * family's size through its opening, a strap for its lugs and a crown for its tube. */
    {
      id: 'c40field_steel', name: '40 mm field case, steel', family: 'nh35', finish: 'steel',
      dia: 40, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 62.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 31.5 crystal · plain bezel'
    },
    {
      id: 'c38diver_pvd', name: '38 mm diver case, black PVD', family: 'nh35', finish: 'black-pvd',
      dia: 38, height: 11.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 72.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø38 · lug 20 · 31.5 crystal · 38.0 bezel · black PVD'
    },
    {
      id: 'c41pilot_bb', name: '41 mm pilot case, bead-blasted', family: 'nh35', finish: 'bead-blasted',
      dia: 41, height: 12.6, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 86.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø41 · lug 22 · 33.0 crystal · bead-blasted'
    },
    {
      id: 'c37dress', name: '37 mm dress case, slim', family: 'nh35', finish: 'steel',
      dia: 37, height: 10.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 83.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø37 · lug 18 · 30.0 crystal · 10.6 mm slim'
    },
    {
      id: 'c40gmt_ti', name: '40 mm GMT case, titanium', family: 'nh35', finish: 'titanium', gmtClear: true,
      dia: 40, height: 12.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', crownTube: 'screw',
      price: 132.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 38.0 bezel · titanium · GMT clearance'
    },
    {
      id: 'c36exp_polished', name: '36 mm explorer case, polished', family: 'nh35', finish: 'polished',
      dia: 36, height: 11.0, lugWidth: 20, crystalDia: 30.0, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 66.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø36 · lug 20 · 30.0 crystal · polished bezel'
    },
    {
      id: 'c42diver_steel', name: '42 mm diver case, steel', family: 'nh35', finish: 'steel',
      dia: 42, height: 13.2, lugWidth: 22, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 92.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø42 · lug 22 · 31.5 crystal · 38.0 bezel'
    },
    {
      id: 'c39tonneau_steel', name: '39 mm tonneau case, steel', family: 'nh35', finish: 'steel',
      dia: 39, height: 11.4, lugWidth: 20, crystalDia: 30.5, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push', shape: 'tonneau',
      price: 112.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: '39 mm tonneau · lug 20 · 30.5 crystal'
    },
    {
      id: 'c36square_steel', name: '36 mm square case, steel', family: 'nh35', finish: 'steel',
      dia: 36, height: 12.4, lugWidth: 20, crystalDia: 31.0, dialOpening: 27.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw', shape: 'square',
      price: 82.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: '36 mm square · lug 20 · 27.0 mm square dial · 31.0 square crystal'
    },
    {
      id: 'c34field', name: '34 mm field case, brushed', family: 'nh35', finish: 'brushed',
      dia: 34, height: 10.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 47.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø34 · lug 18 · 30.0 crystal · brushed finish'
    },

    /* ---- Miyota 9015: its own footprint and its own crown thread, 26 mm across ---- */
    {
      id: 'c38miyota_dress', name: '38 mm dress case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 38, height: 9.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 96.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø38 · lug 20 · 30.6 crystal · 9.4 mm slim'
    },
    {
      id: 'c40miyota_field', name: '40 mm field case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 40, height: 10.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'screw',
      price: 78.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 31.5 crystal · plain bezel'
    },
    {
      id: 'c36miyota_dress', name: '36 mm slim dress case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 36, height: 9.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 74.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø36 · lug 18 · 30.0 crystal · 9.6 mm slim'
    },
    {
      id: 'c39miyota_sport', name: '39 mm sport case, Miyota', family: 'miyota9015', finish: 'steel',
      dia: 39, height: 10.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'screw',
      price: 88.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø39 · lug 20 · 31.5 crystal · plain bezel'
    },

    /* ---- Miyota 8215: its own 26 mm mount because it stands 5.67 mm tall, so no slim case
     * takes it; the same Miyota crown thread, and every case here clears the 1.73 mm hand
     * stack by 0.4 mm or more. ---- */
    {
      id: 'c40sport_8215', name: '40 mm sport diver case, Miyota 8215', family: 'miyota8215', finish: 'steel',
      dia: 40, height: 13.4, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'miyota-std', crownTube: 'push',
      price: 72.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Ø40 · lug 20 · 31.5 mm crystal · 38.0 bezel · push crown'
    },
    {
      id: 'c38dress_8215', name: '38 mm dress case, Miyota 8215', family: 'miyota8215', finish: 'steel',
      dia: 38, height: 11.0, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 88.00, supplier: 'Esslinger', checked: '2026-12-28',
      spec: 'Ø38 · lug 20 · 30.6 crystal · 11.0 mm'
    },
    {
      id: 'c40field_8215', name: '40 mm field case, Miyota 8215, brushed', family: 'miyota8215', finish: 'brushed',
      dia: 40, height: 11.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 70.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Ø40 · lug 20 · 31.5 crystal · brushed finish'
    },

    /* ---- VK63: every one takes the two pushers the calibre is built with ---- */
    {
      id: 'c40chrono_pvd', name: '40 mm chrono case, black PVD', family: 'vk63', finish: 'black-pvd', pushers: 2,
      dia: 40, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 69.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · plain bezel · 2 pushers · black PVD'
    },
    {
      id: 'c42chrono_racing', name: '42 mm racing chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 42, height: 13.0, lugWidth: 22, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 94.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø42 · lug 22 · 38.0 bezel · 2 pushers'
    },
    {
      id: 'c39chrono_bronze', name: '39 mm bronze chrono case', family: 'vk63', finish: 'bronze', pushers: 2,
      dia: 39, height: 12.2, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 108.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø39 · lug 20 · plain bezel · 2 pushers · bronze'
    },
    {
      id: 'c41chrono_slim', name: '41 mm slim chrono case', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 41, height: 11.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 72.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø41 · lug 20 · plain bezel · 2 pushers · 11.6 mm slim'
    },

    /* ---- ST1901: 30 mm across, so the opening has to clear a 30 mm dial ---- */
    {
      id: 'c38st19', name: '38 mm ST19 chrono case', family: 'st1901', finish: 'steel', pushers: 2,
      dia: 38, height: 12.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.8,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 78.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø38 · lug 20 · 30.5 crystal · 2 pushers'
    },
    {
      id: 'c41st19', name: '41 mm ST19 chrono case', family: 'st1901', finish: 'steel', pushers: 2,
      dia: 41, height: 13.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 84.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø41 · lug 20 · 31.5 crystal · 2 pushers'
    },
    {
      id: 'c44st19', name: '44 mm ST19 chrono case', family: 'st1901', finish: 'steel', pushers: 2,
      dia: 44, height: 13.8, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 96.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø44 · lug 22 · 33.0 crystal · 2 pushers'
    },
    {
      id: 'c40st19_pvd', name: '40 mm ST19 case, black PVD', family: 'st1901', finish: 'black-pvd', pushers: 2,
      dia: 40, height: 13.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 78.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 2 pushers · black PVD'
    },

    /* ---- 7750: 7.9 mm of movement and a 2.6 mm hand stack, so nothing here is thin ---- */
    {
      id: 'c40v7750', name: '40 mm 7750 chrono case', family: 'v7750', finish: 'steel', pushers: 2,
      dia: 40, height: 13.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 112.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 2 pushers · 13.8 mm for the 7750 stack'
    },
    {
      id: 'c44v7750', name: '44 mm 7750 chrono case', family: 'v7750', finish: 'steel', pushers: 2,
      dia: 44, height: 14.6, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 128.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø44 · lug 22 · 33.0 crystal · 2 pushers'
    },
    {
      id: 'c42v7750_pvd', name: '42 mm 7750 case, black PVD', family: 'v7750', finish: 'black-pvd', pushers: 2,
      dia: 42, height: 14.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 118.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø42 · lug 20 · 38.0 bezel · 2 pushers · black PVD'
    },
    {
      id: 'c43v7750', name: '43 mm 7750 chrono case', family: 'v7750', finish: 'steel', pushers: 2,
      dia: 43, height: 14.0, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 104.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø43 · lug 22 · 33.0 crystal · 2 pushers'
    },

    /* ---- Quartz (VH31 and Ronda 515): 3 mm of movement, so the cases are 8–10 mm ---- */
    {
      id: 'c34quartz_dress', name: '34 mm quartz dress case', family: 'qt25', finish: 'steel',
      dia: 34, height: 8.0, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 41.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø34 · lug 18 · 30.0 crystal · 8.0 mm'
    },
    {
      id: 'c40quartz_sport', name: '40 mm quartz sport case', family: 'qt25', finish: 'steel',
      dia: 40, height: 9.2, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 54.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø40 · lug 20 · 30.5 crystal · plain bezel'
    },
    {
      id: 'c38quartz_gold', name: '38 mm quartz case, gold plate', family: 'qt25', finish: 'gold-plate',
      dia: 38, height: 8.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 62.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø38 · lug 20 · 30.5 crystal · gold plate'
    },
    {
      id: 'c42quartz', name: '42 mm quartz case', family: 'qt25', finish: 'steel',
      dia: 42, height: 9.6, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 58.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø42 · lug 22 · 33.0 crystal · plain bezel'
    },

    /* ---- Miyota 6S21 / 6S10 quartz chrono: 34.6 mm movement, 32.5 mm dial ---- */
    {
      id: 'c42miyota', name: '42 mm Miyota chrono case', family: 'miyota6s21', finish: 'steel', pushers: 2,
      dia: 42, height: 12.4, lugWidth: 22, crystalDia: 33.0, dialOpening: 32.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 68.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 33.0 crystal · 32.5 opening · 2 pushers · 6S21 / 6S10'
    },
    {
      id: 'c44miyota', name: '44 mm Miyota chrono case', family: 'miyota6s21', finish: 'steel', pushers: 2,
      dia: 44, height: 12.8, lugWidth: 22, crystalDia: 33.0, dialOpening: 32.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 72.00, supplier: 'AliExpress',
      spec: 'Ø44 · lug 22 · 33.0 crystal · 32.5 opening · 2 pushers · 6S21 / 6S10'
    },

    /* ---- Seiko 1F21: 10.0 × 12.5 mm movement, sized to the round Seiko
     * 1F21-0050: 26 mm case, 7.0 mm thick, 12 mm lugs, 20.0 mm crystal and Ø17.0 mm dial. ---- */
    {
      id: 'c26ladies', name: '26 mm ladies dress case', family: '1f21', finish: 'steel',
      dia: 26, height: 7.0, lugWidth: 12, crystalDia: 20.0, dialOpening: 17.3,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 38.00, supplier: 'Cousins UK',
      spec: 'Ø26 · lug 12 · 20.0 crystal · 17.3 opening · 7.0 thick'
    },
    {
      id: 'c26ladies_gold', name: '26 mm ladies dress case, gold plate', family: '1f21', finish: 'gold-plate',
      dia: 26, height: 7.0, lugWidth: 12, crystalDia: 20.0, dialOpening: 17.3,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 42.00, supplier: 'Cousins UK',
      spec: 'Ø26 · lug 12 · 20.0 crystal · 17.3 opening · 7.0 thick · gold plate'
    },

    /* ---- Miyota 9075: true GMT on the 26 mm Miyota footprint, 4.92 mm tall with a 2.70 mm
     * pinion stack. Its own mount, so no slim 9015 case is offered; every case here clears
     * the stack by 1.0 mm or more. ---- */
    {
      id: 'c40gmt_9075', name: '40 mm GMT diver case, Miyota 9075', family: 'miyota9075', finish: 'steel',
      dia: 40, height: 12.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'miyota-std', crownTube: 'push',
      price: 86.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 38.0 bezel · GMT hand clearance'
    },
    {
      id: 'c39gmt_9075', name: '39 mm traveller case, Miyota 9075', family: 'miyota9075', finish: 'steel',
      dia: 39, height: 11.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      fixedBezel: { scale: 'gmt24', ink: '#1b2026' },
      price: 92.00, supplier: 'Esslinger', checked: '2026-12-29',
      spec: 'Ø39 · lug 20 · 30.6 crystal · no bezel · GMT hand clearance'
    },

    /* ---- Miyota 2115 quartz: 23.7 mm across, so its own cases take the movement directly
     * and the GESMART spacer rings seat it in existing quartz and NH35 cases. ---- */
    {
      id: 'c36dress_2115', name: '36 mm dress case, Miyota 2115', family: 'miyota2115', finish: 'steel',
      dia: 36, height: 9.4, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 58.00, supplier: 'Cousins UK', checked: '2026-12-29',
      spec: 'Ø36 · lug 18 · 30.0 crystal · quartz slim dress'
    },
    {
      id: 'c38sport_2115', name: '38 mm quartz sport case, Miyota 2115', family: 'miyota2115', finish: 'steel',
      dia: 38, height: 9.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 52.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø38 · lug 20 · 30.5 crystal · plain bezel'
    },

    /* ---- Miyota 2035 quartz: 15.3 × 18.5 mm, so its cases carry a movement holder and take
     * the standard Ø27.5 quartz dial; a GESMART ring seats it in NH35 cases. ---- */
    {
      id: 'c34quartz_2035', name: '34 mm slim quartz case, Miyota 2035', family: 'miyota2035', finish: 'steel',
      dia: 34, height: 8.0, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 44.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø34 · lug 18 · 30.0 crystal · slim quartz'
    },
    {
      id: 'c36gold_2035', name: '36 mm quartz case, gold plate, Miyota 2035', family: 'miyota2035', finish: 'gold-plate',
      dia: 36, height: 8.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 49.00, supplier: 'Esslinger', checked: '2026-12-29',
      spec: 'Ø36 · lug 18 · 30.0 crystal · gold plate'
    },

    /* ---- Bliger (bliger.com), checked 2026-12-29. Their cases take several calibres; each
     * row here names the one family it is offered as. Crystal seats follow the listing's
     * bezel and dial range and the standard crystals the catalogue already carries. ---- */
    {
      id: 'c40diver_bliger', name: 'Bliger 40 mm dive case, 316L', family: 'nh35', finish: 'steel', gmtClear: true,
      dia: 40, height: 13.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 29.6,
      bezelRecess: 38.0, crownThread: 'sii-dt', crownTube: 'screw',
      guards: true,
      price: 27.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø40 · 13 mm · lug 20 · 38.0 bezel · 28.5–29.3 dial · screw-down crown'
    },
    {
      id: 'c40bronze_bliger', name: 'Bliger 40 mm Explorer-style case, bronze', family: 'nh35', finish: 'bronze', gmtClear: true,
      dia: 40, height: 11.8, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.2,
      bezelRecess: null, fixedBezel: { scale: 'gmt24', ink: '#261c10' }, crownThread: 'sii-dt', crownTube: 'screw',
      price: 35.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø40 · 11.8 mm · lug 20 · 28.6–29.0 dial · 24 h engraved bezel · screw-down crown'
    },
    {
      id: 'c40chrono_bliger', name: 'Bliger 40 mm tachymeter chrono case, 316L', family: 'vk63', finish: 'steel', pushers: 2,
      dia: 40, height: 15.5, lugWidth: 20, crystalDia: 31.5, dialOpening: 31.7,
      bezelRecess: null, fixedBezel: { scale: 'tachymetre', ink: '#1c2024', label: 'TACHYMÈTRE' }, crownThread: 'sii-dt', crownTube: 'screw',
      price: 28.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø40 · 15.5 mm · lug 20 · 31.5 dial · fixed tachymeter bezel · 2 pushers · screw crown'
    }
  ],

  dials: [
    {
      id: 'd_black_sun', name: 'Sunray black riveted S dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 3.0, h: 2.3, fw: 0.36, frame: '#dfe3e6', fill: '#c8b59b' },
      color: '#171a1e', accent: '#eef0ee', ink: '#f1f2ee', texture: 'sunray', sunrayOpacity: 0.035, sheenOpacity: 0.26,
      sunDiveKit: 'black', indices: 'none', track: false, lume: 'none',
      price: 32.00, supplier: 'AliExpress', checked: '2026-12-30',
      spec: 'Ø28.5 · date at 3 · black sunray · paired silver batons · white track · AUTOMATIC'
    },
    {
      id: 'd_blue_sun', name: 'Blue fumé sunray dive dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.78, w: 3.7, h: 2.5, fw: 0.36, frame: '#dfe3e2', fill: '#f4f4ef' },
      color: '#0806c8', accent: '#eef2ef', ink: '#f4f5f1', texture: 'fume',
      fumeCore: '#0a04ea', fumeMid: '#09099c', fumeEdge: '#02030b', fumeStops: { core: 0.37, mid: 0.56, edge: 0.75 },
      sunrayOpacity: 0.012, sheenOpacity: 0.1, sunDiveKit: 'blue', indices: 'none', track: false, lume: 'none',
      price: 29.00, supplier: 'AliExpress', checked: '2026-12-30',
      spec: 'Ø28.5 · date at 3 · blue fumé sunray · luminous capsules · white track · 660ft = 200m PROFESSIONAL'
    },
    {
      id: 'd_green_fume', name: 'Fumé green dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.755, w: 2.85, h: 1.8, fw: 0.34, frame: '#dfe3e4', fill: '#ffffff' },
      color: '#16211e', accent: '#e8ebea', ink: '#f3f5f2', texture: 'matte', indices: 'applied', lume: 'C3',
      greenFumeKit: 'namoki', track: false,
      price: 42.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Ø28.5 · date at 3 · emerald fumé fan · silver lume batons · white minute track · AUTOMATIC'
    },
    {
      id: 'd_white_mat', name: 'Seiko 7N42 white dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.82, w: 3.2, h: 2.5, fw: 0.24, frame: '#24272a', fill: '#fcfbf8' },
      color: '#f6f6f7', accent: '#1f2225', ink: '#1f2225', texture: 'matte', indices: 'applied', lume: 'none',
      guilloche: 'concentric', whiteMatKit: true,
      batonWidth: 0.95, batonLength: 3.3, batonInset: 1.55, batonOutline: true, batonRound: true,
      track: false, trackStyle: 'dot', trackInset: 1.85, trackSize: 135, trackDotUniform: true, checked: '2026-12-31',
      textLines: [
        { pos: '12', text: 'SEIKO', size: 76, ink: '#1f2225', bold: true, spacing: 0.16 },
        { pos: '12', text: 'QUARTZ', size: 50, ink: '#1f2225', bold: true, spacing: 0.16 },
        { pos: '6', text: "MOV'T JAPAN 7N42-7261 R 2", size: 34, ink: '#26292c', spacing: 0.1 }
      ], subTextY: 13.2,
      price: 24.00, supplier: 'Cousins UK',
      spec: 'Ø28.5 · date at 3 · white guilloché · black capsule markers · Seiko 7N42 quartz'
    },
    {
      id: 'd_gilt', name: 'Brown Yacht-Master dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open',
      dateWindow: { r: 0.75, w: 2.9, h: 2.3, fw: 0.24, frame: '#c9a45c', fill: '#605d57' },
      color: '#683622', accent: '#c9a45c', ink: '#ecd9b8', texture: 'sunray', indices: 'none',
      track: false, lume: 'C3', giltKit: 'brown', giltLume: '#f3ecda',
      textLines: [
        { pos: '6', text: 'Yacht-Master', font: 'Brush Script MT', size: 160, ink: '#b2352c', bold: true, italic: true },
        { pos: '6', text: 'SUPERLATIVE CHRONOMETER', size: 55, ink: '#f1e7d3', bold: true },
        { pos: '6', text: 'OFFICIALLY CERTIFIED', size: 55, ink: '#f1e7d3', bold: true }
      ], subTextY: 3.35,
      price: 1.09, supplier: 'AliExpress', checked: '2026-12-30',
      spec: 'Ø28.5 · date at 3 · brown sunray · cream lume triangle, batons and dots · red Yacht-Master print'
    },
    {
      id: 'd_node', name: 'No-date black dial', family: 'nh35', dia: 28.5,
      date: 'none', color: '#181817', accent: '#e6e9ec', texture: 'matte', indices: 'applied',
      lume: 'none', batonWidth: 0.55, batonLength: 3.0, batonInset: 0.86, batonGap: 0.14,
      batonOutline: true, batonPolished: true, doubleBaton12: true,
      trackStyle: 'dot', trackInset: 0.98, trackDotUniform: true, trackSize: 112, matteGrain: true,
      price: 27.00, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Ø28.5 · no window · polished silver batons at every hour, double at 12 · 60 white minute dots'
    },
    {
      id: 'd_field_khaki', name: 'Khaki Field white dial', family: 'nh35', dia: 28.5,
      date: 'none', hideDate: true, color: '#e4e6ea', accent: '#1c1f21', ink: '#1c1f21', texture: 'matte',
      indices: 'none', track: false, lume: 'C3', khakiKit: 'white',
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-30',
      spec: 'Ø28.5 · no date · white matte · black Arabic numerals, 24-hour inner ring, patina lume triangles'
    },
    {
      id: 'd_field_green', name: 'Olive field dial, no date', family: 'nh35', dia: 28.5,
      date: 'none', hideDate: true, color: '#5c5014', accent: '#eef0ec', ink: '#eef0ec', texture: 'matte',
      indices: 'none', track: false, lume: 'none', fieldKit: 'olive',
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Ø28.5 · no window · olive matte · white Arabic 1–12 and inner 13–24 · pink-champagne hour triangles · long cream minute ticks'
    },
    {
      id: 'd_daydate', name: 'Day-date black sterile dial', family: 'nh35', dia: 28.5,
      date: 'daydate3', dateLook: 'open',
      dateWindow: { r: 0.59, w: 7.4, h: 3.05, fw: 0.4, frame: '#4b565b', fill: '#161a1c' },
      color: '#434c51', accent: '#7a868c', texture: 'matte', indices: 'none', track: false,
      lume: 'C3', sterileKit: 'daydate', sterileLume: '#737e84',
      price: 2.49, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Ø28.5 · day-date at 3 · sterile matte black · lume triangle, batons and dots'
    },
    {
      id: 'd_ivory', name: 'GS Dress cream enamel dial', family: 'nh35', dia: 28.5,
      date: 'none', hideDate: true, color: '#ede8d8', accent: '#d5dadd', ink: '#1d1a15', texture: 'matte',
      indices: 'none', track: false, lume: 'none', gsDressKit: 'silver',
      price: 42.00, supplier: 'Namoki Mods', checked: '2026-12-30',
      spec: 'Ø28.5 · no date · cream enamel · silver faceted batons, double at 12/3/6/9 · Namoki logo'
    },
    {
      id: 'd_salmon', name: 'Salmon sunburst dial, no date', family: 'nh35', dia: 28.5,
      date: 'none', color: '#b07e76', accent: '#dfe4e2', ink: '#142450', texture: 'sunray',
      sunrayOpacity: 0.035, sheenOpacity: 0.22, ajuiceSalmonKit: true,
      indices: 'none', track: false, lume: 'none',
      price: 34.99, supplier: 'AJuiceT', checked: '2027-01-01',
      spec: 'Ø28.5 · no date · salmon sunburst · polished applied tapered batons at 1/2/4/5/7/8/10/11 · applied numerals 12/3/6/9 · blue diamonds at 12/2/4/6/8/10 · black minute ticks · AUTOMATIC'
    },
    {
      id: 'd_waffle_salmon', name: 'Waffle salmon dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open',
      dateWindow: { r: 0.76, w: 2.9, h: 1.97, fw: 0.28, frame: '#dba28c', fill: '#b6b2b4' },
      color: '#cf907f', accent: '#e8ebec', ink: '#1a1e24', texture: 'matte',
      sheenOpacity: 0.3, waffleKit: 'salmon', indices: 'none', track: false, lume: 'none',
      price: 29.00, supplier: 'Nomods', checked: '2027-01-01',
      spec: 'Ø28.5 · date at 3 · salmon waffle guilloché · polished silver batons, double at 12 · black minute ticks · Nomods logo'
    },
    {
      id: 'd_gmt_black', name: 'Voyager GMT black embossed dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#232427', accent: '#dfe3e8', ink: '#e8ebef', texture: 'matte',
      sheenOpacity: 0.1, voyagerKit: true, indices: 'none', track: false, lume: 'C1',
      price: 44.00, supplier: 'Watch-Supply', checked: '2027-01-01',
      spec: 'Ø28.5 · NH-34 2.7 mm centre hole · date at 3 · black embossed field · applied silver markers, C1 lume · black 24 h outer band · Watch-Supply Φ logo · AUTOMATIC / MOVEMENT / GMT'
    },
    {
      id: 'd_gmt_blue', name: 'Voyager GMT blueberry embossed dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#7a9ac0', accent: '#dfe3e8', ink: '#0e1b2c', texture: 'matte',
      sheenOpacity: 0.1, voyagerKit: true, voyagerBlue: true, voyagerDate: '22', indices: 'none', track: false, lume: 'C1',
      price: 44.00, supplier: 'Watch-Supply', checked: '2027-01-01',
      spec: 'Ø28.5 · NH-34 2.7 mm centre hole · date at 3 · blueberry embossed field · applied silver markers, C1 lume · black 24 h outer band · Watch-Supply Φ logo · AUTOMATIC / MOVEMENT / GMT'
    },
    {
      id: 'd_panda', name: 'Namoki Panda chronograph dial, date', family: 'vk63', dia: 29.5,
      date: 'date430', dateLook: 'open',
      date430: { r: 0.565, w: 2.75, h: 1.95, fw: 0.28, frame: '#c9cdd0', fill: '#fafbfa' },
      subdials: '369', color: '#d4d6d8', subColor: '#15171a', accent: '#23282b', ink: '#24282c', texture: 'sunray',
      sunrayOpacity: 0, sheenOpacity: 0, indices: 'applied', lume: 'C1', track: false,
      namokiPandaKit: 'date',
      price: 45.00, supplier: 'Namoki Mods', checked: '2027-01-01',
      spec: 'Ø29.5 · 3-6-9 black recessed registers · date at 4:30 · applied polished batons, C1 lume · silver sunburst · Namoki slash mark'
    },
    {
      id: 'd_revpanda', name: 'Reverse-panda chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', dateLook: 'open', date430: { r: 0.53, w: 2.95, h: 1.85, fw: 0.2, frame: '#b9c0c2', fill: '#434749' },
      subdials: 'none', color: '#07090b', accent: '#e6eaec', ink: '#eef1f2', texture: 'matte', indices: 'applied', lume: 'C3',
      revPandaKit: 'vk63', track: false,
      price: 38.00, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Ø29.0 · 3-6-9 white-ring registers · date at 4:30 · lume batons · 1/5-second track'
    },
    {
      id: 'd_iceblue', name: 'Ice-blue Daytona dial', family: 'vk63', dia: 29.0,
      date: 'none', hideDate: true, subdials: '369', color: '#9dc3d4', accent: '#1d2b33',
      texture: 'sunray', indices: 'baton',
      price: 40.00, supplier: 'Namoki Mods',
      spec: 'Ø29.0 · 3-6-9 registers · date hidden'
    },
    {
      id: 'd_st19_black', name: 'Two-register ST19 dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#171b20', accent: '#e2e7ec', texture: 'matte', indices: 'baton',
      price: 44.00, supplier: 'Esslinger',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_qt_black', name: 'Quartz black dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#14171b', accent: '#e6e9ec', texture: 'matte', indices: 'baton',
      price: 22.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · no window · printed track'
    },
    {
      id: 'd_qt_ivory', name: 'Quartz ivory dial, date', family: 'ronda515', dia: 27.5,
      date: 'date3', color: '#efe9dc', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 26.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 3 · gilt indices'
    },
    {
      id: 'd_qt_gmt', name: 'Quartz GMT dial, 24 h track', family: 'ronda515', dia: 27.5,
      date: 'date3', gmtTrack: true, color: '#123252', accent: '#e6c27a', texture: 'sunray', indices: 'applied',
      price: 34.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · 24 h track · date at 3'
    },
    {
      id: 'd_square_cream', name: 'Square cream dial', family: 'nh35', dia: 27.0, shape: 'square',
      date: 'date3', color: '#efe7d8', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 38.00, supplier: 'Namoki Mods',
      spec: '27.0 mm square · date at 3 · gilt applied batons'
    },
    {
      id: 'd_square_black', name: 'Square black dial, no date', family: 'nh35', dia: 27.0, shape: 'square',
      date: 'none', hideDate: true, color: '#0e121a', accent: '#f2f4f6', texture: 'matte', indices: 'none',
      pattern: 'squarewave',
      squareWaveStyle: 'rings',
      patternSpacing: 2,
      ink: '#f2f4f6',
      numerals: 'roman',
      layout: 'full',
      sub: 'AUTOMATIC', font: 'serif', textSize: 70, subTextY: 5.2,
      price: 32.00, supplier: 'AliExpress',
      spec: '27.0 mm square · no window · wavy ring field · AUTOMATIC · printed track'
    },
    {
      id: 'd_petrol', name: 'Petrol blue sunray dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#0f3b46', accent: '#d9e2e6', texture: 'sunray', indices: 'applied',
      price: 34.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_lacquer_white', name: 'Lacquer white dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#f2f0ea', accent: '#2a2f36', texture: 'matte', indices: 'applied',
      price: 31.00, supplier: 'Esslinger',
      spec: 'Ø28.5 · date at 3 · lacquer white, applied batons'
    },
    {
      id: 'd_forest_nodate', name: 'Forest fumé dial, no date', family: 'nh35', dia: 28.5,
      date: 'none', color: '#1d3a2c', accent: '#c9a45c', texture: 'fume', indices: 'applied',
      price: 44.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · no window · gilt indices'
    },
    {
      id: 'd_charcoal_arabic', name: 'Charcoal Arabic dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#2b2f33', accent: '#e6e0cd', texture: 'matte', indices: 'arabic',
      price: 33.00, supplier: 'Cousins UK',
      spec: 'Ø28.5 · date at 3 · Arabic numerals'
    },
    {
      id: 'd_daydate_blue', name: 'Blue-grey day-date dial', family: 'nh35', dia: 28.5,
      date: 'daydate3', color: '#24303d', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 38.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · day-date at 3 · applied batons'
    },
    {
      id: 'd_miyota_blue', name: 'Miyota sunray blue dress dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#132a45', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 31.00, supplier: 'Namoki Mods',
      spec: 'Ø28.0 · date at 3 · applied batons'
    },
    {
      id: 'd_miyota_black', name: 'Miyota black lacquer dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#0e1116', accent: '#e6e9ec', texture: 'matte', indices: 'applied',
      price: 29.00, supplier: 'Esslinger',
      spec: 'Ø28.0 · date at 3 · applied batons'
    },
    {
      id: 'd_gmt_green', name: 'GMT forest dial, 24 h track', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#14392c', accent: '#c9a45c', texture: 'sunray', indices: 'applied',
      price: 44.00, supplier: 'Esslinger',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · gilt 24 h track'
    },
    {
      id: 'd_gmt_white', name: 'GMT white dial, 24 h track', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#ece9e1', accent: '#1d2b33', texture: 'matte', indices: 'baton',
      price: 41.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · printed 24 h track'
    },
    {
      id: 'd_chrono_blue', name: 'Chrono sunray blue dial', family: 'vk63', dia: 29.0,
      date: 'none', hideDate: true, subdials: 'none', color: '#0f47b5', accent: '#f1f2ec', ink: '#eef1f4',
      texture: 'sunray', indices: 'applied', lume: 'C3', chronoBlueKit: true, track: false,
      price: 39.00, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Ø29.0 · 3-6-9 blue registers · no date window · cream lume leaf batons, squares at 3/6/9 · 60 white rim ticks'
    },
    {
      id: 'd_panda_gilt', name: 'Panda gilt chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#ece9e1', subColor: '#1b1e22', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 46.00, supplier: 'Esslinger',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30 · gilt indices'
    },
    {
      id: 'd_slate_nodate', name: 'Slate chrono dial, no date', family: 'vk63', dia: 29.0,
      date: 'none', hideDate: true, subdials: '369', color: '#2b3036', accent: '#e9e6de',
      texture: 'matte', indices: 'baton',
      price: 37.00, supplier: 'Namoki Mods',
      spec: 'Ø29.0 · 3-6-9 registers · date hidden'
    },
    {
      id: 'd_st19_white', name: 'Two-register white dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#efece4', accent: '#22262b', texture: 'matte', indices: 'baton',
      price: 41.00, supplier: 'Cousins UK',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_st19_salmon', name: 'Two-register salmon dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#c88f74', accent: '#4a332a', texture: 'sunray', indices: 'applied',
      price: 52.00, supplier: 'Esslinger',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_7750_silver', name: '7750 twelve-register dial, silver', family: 'v7750', dia: 30.0,
      date: 'date3', hideDate: true, subdials: '6912', color: '#cfd8e3', accent: '#1f3f78', texture: 'sunray', indices: 'applied',
      ink: '#15171a', subColor: '#e4e6e8', chrono7750Kit: true, track: false, lume: 'none',
      price: 46.00, supplier: 'Esslinger', checked: '2026-12-31',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
    },
    {
      id: 'd_7750_black', name: '7750 twelve-register dial, black', family: 'v7750', dia: 30.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.713, w: 2.90, h: 2.20, fw: 0, fill: '#8199a8' },
      subdials: '6912', color: '#050607', accent: '#e6e7e2', ink: '#c8d6df', texture: 'matte',
      sheenOpacity: 0, indices: 'applied', indexFinish: 'polished', lume: 'none', track: false,
      centreHole: 3.20, swiss7750Kit: true,
      price: 39.00, supplier: 'eBay', checked: '2027-01-01',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3 · applied silver batons · white 24 h track · centre opening Ø3.20 mm'
    },
    {
      id: 'd_qt_blue', name: 'Quartz sunburst blue, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#132a45', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 24.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · no window · applied batons'
    },
    {
      id: 'd_qt_olive', name: 'Quartz olive dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#2f4034', accent: '#e3e0cf', texture: 'matte', indices: 'arabic',
      price: 23.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · no window · Arabic numerals'
    },
    {
      id: 'd_qt_white', name: 'Quartz white dial, date', family: 'ronda515', dia: 27.5,
      date: 'date3', color: '#f0eee8', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 21.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 3 · printed track'
    },
    {
      id: 'd_qt_gmt_black', name: 'Quartz GMT black dial, 24 h', family: 'ronda515', dia: 27.5,
      date: 'date3', gmtTrack: true, color: '#10141a', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 36.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · 24 h track · date at 3'
    },

    /* ---- NH35 / 36 / 38, 28.5 mm: the depth Namoki and AliExpress keep in stock ----
     * Every one is cut for the Seiko feet and a 3 o'clock crown. The Namoki range is the
     * S$45–65 band (about $33–48); the AliExpress prints are the cheaper end. */
    {
      id: 'd_env_tiffany', name: 'Enamel Tiffany blue dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#7fd2c8', accent: '#1d2b33', texture: 'matte', indices: 'applied',
      lume: 'BGW9', price: 44.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · enamel, applied batons'
    },
    {
      id: 'd_env_rose', name: 'Enamel rose dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#e7b6b8', accent: '#3a2a2c', texture: 'matte', indices: 'applied',
      price: 44.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · enamel, applied batons'
    },
    {
      id: 'd_env_forest', name: 'Enamel forest green dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#1f4636', accent: '#c9a45c', texture: 'matte', indices: 'applied',
      price: 46.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · enamel, gilt indices'
    },
    {
      id: 'd_58_black', name: 'Fifty-eight black and gold dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#101317', accent: '#c8a45c', texture: 'sunray', indices: 'applied',
      price: 38.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · gilt indices'
    },
    {
      id: 'd_58_navy', name: 'Fifty-eight navy dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#14243a', accent: '#cfd6dd', texture: 'sunray', indices: 'applied',
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_ice_red', name: 'Shattered-ice red dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#8a1f2b', accent: '#e7dfd3', texture: 'sunray', indices: 'applied',
      price: 41.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · textured sunray, applied batons'
    },
    {
      id: 'd_ice_purple', name: 'Shattered-ice purple dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#4a2a63', accent: '#e7dfd3', texture: 'sunray', indices: 'applied',
      price: 41.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · textured sunray, applied batons'
    },
    {
      id: 'd_ice_teal', name: 'Shattered-ice teal dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#14605e', accent: '#e7dfd3', texture: 'sunray', indices: 'applied',
      price: 41.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · textured sunray, applied batons'
    },
    {
      id: 'd_golf_white', name: 'Golf-ball texture dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#f1efe9', accent: '#2a2f36', texture: 'matte', indices: 'dots',
      price: 39.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · dimpled finish, printed dots'
    },
    {
      id: 'd_wave_blue', name: 'Great-wave blue dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#123c5a', accent: '#e8eef2', texture: 'matte', indices: 'none',
      price: 47.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · printed scene, no markers'
    },
    {
      id: 'd_sakura', name: 'Sakura pink sunray dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#d8a4ab', accent: '#4a2f33', texture: 'sunray', indices: 'applied',
      price: 46.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · fan pattern, applied batons'
    },
    {
      id: 'd_exp_369', name: 'Explorer 3-6-9 dial', family: 'nh35', dia: 28.5,
      date: 'none', hideDate: true, color: '#17181a', accent: '#f2f3f0', texture: 'matte',
      indices: 'printed', numerals: 'arabic', layout: 'explorer', lume: 'none',
      expKit: true, track: false, price: 38.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      ink: '#f2f3f0',
      spec: 'Ø28.5 · no window · white 3-6-9 numerals, batons between, triangle at 12 · 60 line ticks · Namoki mark · AUTOMATIC 660ft = 200m'
    },
    {
      id: 'd_fume_red', name: 'Fumé red dial', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.755, w: 2.85, h: 1.8, fw: 0.34, frame: '#dfe3e4', fill: '#ffffff' },
      color: '#1a1416', accent: '#e8ebea', ink: '#f3f5f2', texture: 'matte', indices: 'applied', lume: 'C3',
      greenFumeKit: 'red', track: false,
      price: 42.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Ø28.5 · date at 3 · red fumé fan · silver lume batons · white minute track · AUTOMATIC'
    },
    {
      id: 'd_pr_black', name: 'Black sunray dial, silver print', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#0d0f12', accent: '#cfd6dd', texture: 'sunray', indices: 'applied',
      price: 33.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_dot_black', name: 'Black dial, printed dots', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#0c0e11', accent: '#e6e9ec', texture: 'matte', indices: 'dots',
      price: 26.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · printed dots and track'
    },
    {
      id: 'd_roman_cream', name: 'Cream Roman numeral dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#efe9dc', accent: '#2a2f36', texture: 'matte', indices: 'roman',
      price: 28.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · Roman numerals'
    },
    {
      id: 'd_dot_olive', name: 'Olive printed-dot dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#46503a', accent: '#e3e0cf', texture: 'matte', indices: 'dots',
      price: 23.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · printed dots and track'
    },
    {
      id: 'd_tuxedo_white', name: 'Tuxedo white dial, black print', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#f0eee8', accent: '#1d2126', texture: 'matte', indices: 'applied',
      price: 30.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø28.5 · date at 3 · applied batons, black print'
    },

    /* ---- NH34 GMT, 28.5 mm: the 11 the vendor keeps, in the brands' own styles ---- */
    {
      id: 'd_gmt_alpine', name: 'Alpine GMT dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#101317', accent: '#e6e9ec', texture: 'matte', indices: 'arabic',
      lume: 'C3', price: 46.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · 24 h track'
    },
    {
      id: 'd_gmt_dive', name: 'Divemaster GMT dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#0d1116', accent: '#cfd6dd', texture: 'sunray', indices: 'applied',
      lume: 'BGW9', price: 44.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · 24 h track'
    },
    {
      id: 'd_gmt_bb', name: 'Fifty-eight GMT dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#101418', accent: '#c8a45c', texture: 'sunray', indices: 'applied',
      price: 48.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · gilt 24 h track'
    },
    {
      id: 'd_gmt_decomp', name: 'Decompression GMT dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#1b2f45', accent: '#e3b04b', texture: 'matte', indices: 'none',
      price: 47.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · printed decompression table'
    },
    {
      id: 'd_gmt_slate', name: 'Slate GMT dial, no date', family: 'nh34', dia: 28.5,
      date: 'none', hideDate: true, gmtTrack: true, color: '#2b3036', accent: '#e2e7ec',
      texture: 'matte', indices: 'printed', price: 40.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · no window · printed 24 h track'
    },
    {
      id: 'd_gmt_silver', name: 'Silver GMT dial', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#d9d6cd', accent: '#1d2b33', texture: 'sunray', indices: 'applied',
      price: 43.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · printed 24 h track'
    },

    /* ---- Miyota 9015, 28.0 mm: dress dials, which is what that calibre goes into ---- */
    {
      id: 'd_miyota_white_roman', name: 'White Roman dress dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#f1eee6', accent: '#1d2126', texture: 'matte', indices: 'roman',
      price: 33.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · Roman numerals'
    },
    {
      id: 'd_miyota_salmon', name: 'Salmon dress dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#c88f74', accent: '#4a332a', texture: 'sunray', indices: 'applied',
      price: 38.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · applied batons'
    },
    {
      id: 'd_miyota_gilt', name: 'Gilt brown dress dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#3a2418', accent: '#c9a45c', texture: 'sunray', indices: 'applied',
      price: 39.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · gilt indices'
    },
    {
      id: 'd_miyota_guilloche', name: 'Silver guilloché dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#dcd9d1', accent: '#22262b', texture: 'sunray', indices: 'printed',
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · engine-turned field, printed track'
    },
    {
      id: 'd_miyota_black_gold', name: 'Black dress dial, gilt batons', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#0e1116', accent: '#c9a45c', texture: 'matte', indices: 'applied',
      price: 34.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · gilt applied batons'
    },
    {
      id: 'd_miyota_blue_print', name: 'Sunray blue printed dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#1b3a5c', accent: '#e6e9ec', texture: 'sunray', indices: 'printed',
      price: 25.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø28.0 · date at 3 · printed batons and track'
    },

    /* ---- Miyota 8215, 28.5 mm: date at 3 for the 33E, feet as on the 33E drawing ---- */
    {
      id: 'd_8215_blue_sun', name: 'Miyota 8215 sunray blue dial', family: 'miyota8215', dia: 28.5,
      date: 'date3', color: '#16365c', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 30.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_8215_black_sun', name: 'Miyota 8215 sunray black dial', family: 'miyota8215', dia: 28.5,
      date: 'date3', color: '#0e1116', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 29.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_8215_white_mat', name: 'Miyota 8215 matte white dial', family: 'miyota8215', dia: 28.5,
      date: 'date3', color: '#e9e6de', accent: '#2a2f36', texture: 'matte', indices: 'printed',
      price: 24.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Ø28.5 · date at 3 · printed track'
    },

    /* ---- VK63, 29.0 mm: 3-6-9 registers and a date at 4:30, which the calibre needs ---- */
    {
      id: 'd_chrono_yellow', name: 'Yellow panda chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#e8c34a', subColor: '#1b1e22', accent: '#22262b', texture: 'matte', indices: 'applied',
      price: 37.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'd_chrono_blue_panda', name: 'Blue panda chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#1c3f6e', subColor: '#ece9e1', accent: '#ece9e1', texture: 'sunray', indices: 'applied',
      price: 39.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'd_chrono_white_gilt', name: 'White gilt chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#efece4', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 44.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30 · gilt indices'
    },
    {
      id: 'd_chrono_black_nd', name: 'Black chrono dial, no date', family: 'vk63', dia: 29.0,
      date: 'none', hideDate: true, subdials: 'none', color: '#0a0c0d', accent: '#eef1f2', ink: '#f4f5f3',
      texture: 'matte', indices: 'applied', lume: 'C3', chronoOnyxKit: true, track: false,
      price: 38.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Ø29.0 · 3-6-9 grey sunray registers · tachy ring · silver lume batons, wide at 12 · no date'
    },
    {
      id: 'd_chrono_silver', name: 'Silver chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#dcd9d1', accent: '#22262b', texture: 'sunray', indices: 'printed',
      price: 31.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30 · printed track'
    },
    {
      id: 'd_chrono_green', name: 'Racing green chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#173a2a', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 40.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'd_chrono_cream', name: 'Cream chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#efe7d8', accent: '#4a332a', texture: 'matte', indices: 'dots',
      price: 33.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30 · printed dots'
    },

    /* ---- VK64, 29.0 mm: 24-hour at 3 and 60-minute at 9, date at 6 ---- */
    {
      id: 'd_vk64_panda', name: 'VK64 bicompax panda dial', family: 'vk64', dia: 29.0,
      date: 'date6', subdials: '39vk', color: '#ece9e1', subColor: '#1b1e22', accent: '#22262b', texture: 'matte', indices: 'baton',
      price: 39.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 24-h at 3 · 60-min at 9 · date at 6'
    },
    {
      id: 'd_vk64_revpanda', name: 'VK64 bicompax reverse-panda dial', family: 'vk64', dia: 29.0,
      date: 'date6', subdials: '39vk', color: '#14181d', subColor: '#ece9e1', accent: '#e9e6de', texture: 'matte', indices: 'baton',
      price: 39.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 24-h at 3 · 60-min at 9 · date at 6'
    },
    {
      id: 'd_vk64_blue', name: 'VK64 bicompax sunray blue dial', family: 'vk64', dia: 29.0,
      date: 'date6', subdials: '39vk', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 40.00, supplier: 'Namoki Mods',
      spec: 'Ø29.0 · 24-h at 3 · 60-min at 9 · date at 6'
    },
    {
      id: 'd_vk64_black_nd', name: 'VK64 bicompax black dial, no date', family: 'vk64', dia: 29.0,
      date: 'none', hideDate: true, subdials: '39vk', color: '#12151a', accent: '#e6e9ec', texture: 'matte', indices: 'printed',
      price: 36.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 24-h at 3 · 60-min at 9 · date hidden'
    },

    /* ---- ST1901, 30.0 mm: two registers, small seconds at 9 and 30 minutes at 3 ---- */
    {
      id: 'd_st19_blue', name: 'Two-register blue dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 47.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_st19_cream', name: 'Two-register cream dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#efe7d8', accent: '#4a332a', texture: 'matte', indices: 'applied',
      price: 42.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_st19_panda', name: 'Two-register panda dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#ece9e1', subColor: '#1b1e22', accent: '#22262b', texture: 'matte', indices: 'printed',
      price: 44.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_st19_grey', name: 'Two-register grey dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#545b62', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 45.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3'
    },
    {
      id: 'd_st19_black_gilt', name: 'Two-register black gilt dial', family: 'st1901', dia: 30.0,
      date: 'none', subdials: '39', color: '#14171b', accent: '#c9a45c', texture: 'matte', indices: 'applied',
      price: 51.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · small sec at 9 · 30-min at 3 · gilt indices'
    },

    /* ---- 7750, 30.0 mm: three registers at 12, 9 and 6, date at 3 ---- */
    {
      id: 'd_7750_anthracite', name: '7750 twelve-register dial, anthracite', family: 'v7750', dia: 30.0,
      date: 'date3', subdials: '6912', color: '#3a3f45', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 42.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
    },
    {
      id: 'd_7750_blue', name: '7750 twelve-register dial, blue', family: 'v7750', dia: 30.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.713, w: 2.90, h: 2.20, fw: 0, fill: '#8199a8' },
      subdials: '6912', color: '#021b2c', accent: '#e6e7e2', ink: '#c8d6df', texture: 'sunray',
      sunrayOpacity: 0.012, sheenOpacity: 0, indices: 'applied', indexFinish: 'polished', lume: 'none', track: false,
      centreHole: 3.20, swiss7750Kit: true,
      price: 39.00, supplier: 'eBay', checked: '2027-01-01',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3 · applied silver batons · white 24 h track · centre opening Ø3.20 mm'
    },
    {
      id: 'd_7750_green', name: '7750 twelve-register dial, green', family: 'v7750', dia: 30.0,
      date: 'date3', subdials: '6912', color: '#17402f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 45.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
    },
    {
      id: 'd_7750_white', name: '7750 twelve-register dial, white', family: 'v7750', dia: 30.0,
      date: 'date3', subdials: '6912', color: '#f1efe9', accent: '#22262b', texture: 'matte', indices: 'printed',
      price: 39.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
    },
    {
      id: 'd_7750_panda', name: '7750 twelve-register panda, gilt', family: 'v7750', dia: 30.0,
      date: 'date3', subdials: '6912', color: '#ece9e1', subColor: '#1b1e22', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 52.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3 · gilt indices'
    },
    {
      id: 'd_7750_black_nd', name: '7750 twelve-register dial, no date', family: 'v7750', dia: 30.0,
      date: 'none', hideDate: true, subdials: '6912', color: '#12151a', accent: '#e6e9ec',
      texture: 'matte', indices: 'printed', price: 43.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date hidden'
    },

    /* ---- VH31, 27.5 mm: no date wheel at all, so every one here is undated ---- */
    {
      id: 'd_qt_cream', name: 'Quartz cream dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#efe7d8', accent: '#4a332a', texture: 'matte', indices: 'applied',
      price: 25.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø27.5 · no window · applied batons'
    },
    {
      id: 'd_qt_silver', name: 'Quartz silver dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#d9d6cd', accent: '#22262b', texture: 'matte', indices: 'printed',
      price: 19.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø27.5 · no window · printed track'
    },
    {
      id: 'd_qt_black_gilt', name: 'Quartz black gilt dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#101317', accent: '#c9a45c', texture: 'matte', indices: 'applied',
      price: 27.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø27.5 · no window · gilt applied batons'
    },
    {
      id: 'd_qt_sand', name: 'Quartz sand dial, no date', family: 'vh31', dia: 27.5,
      date: 'none', color: '#b9a382', accent: '#2a2118', texture: 'matte', indices: 'arabic',
      price: 22.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø27.5 · no window · Arabic numerals'
    },

    /* ---- Ronda 515, 27.5 mm: a date at 3, and the 24 h track for the 515.24H ---- */
    {
      id: 'd_qt_blue_date', name: 'Quartz blue dial, date', family: 'ronda515', dia: 27.5,
      date: 'date3', color: '#1b3a5c', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 24.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Ø27.5 · date at 3 · applied batons'
    },
    {
      id: 'd_qt_green_date', name: 'Quartz green fumé dial, date', family: 'ronda515', dia: 27.5,
      date: 'date3', color: '#1f4636', accent: '#c9a45c', texture: 'fume', indices: 'applied',
      price: 28.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Ø27.5 · date at 3 · green fumé, gilt indices'
    },
    {
      id: 'd_qt_champagne', name: 'Quartz champagne dial, date', family: 'ronda515', dia: 27.5,
      date: 'date3', color: '#d8c9a8', accent: '#2a2118', texture: 'matte', indices: 'roman',
      price: 30.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Ø27.5 · date at 3 · Roman numerals'
    },
    {
      id: 'd_qt_grey_nd', name: 'Quartz grey dial, no date', family: 'ronda515', dia: 27.5,
      date: 'none', hideDate: true, color: '#545b62', accent: '#e6e9ec', texture: 'sunray', indices: 'printed',
      price: 21.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Ø27.5 · date hidden · printed track'
    },
    {
      id: 'd_weez_gold_radial', name: 'Brushed gold radial date dial', family: 'nh35', dia: 28.5,
      date: 'date3', hideDate: true, color: '#b1965f', accent: '#f1e8cf', texture: 'radial', indices: 'none', track: false,
      weezRadialKit: true, lume: 'none',
      price: 25.00, supplier: 'Weezmods', checked: '2026-12-31',
      spec: 'Ø28.5 · date at 3 · radial brushed gold · no lume'
    },
    {
      id: 'd_weez_silver_daydate', name: 'Brushed silver radial day-date dial', family: 'nh35', dia: 28.5,
      date: 'daydate3', hideDate: true, color: '#adaab0', accent: '#2a2e33', texture: 'radial', indices: 'none', track: false,
      weezRadialKit: true, lume: 'none',
      price: 25.00, supplier: 'Weezmods', checked: '2026-12-31',
      spec: 'Ø28.5 · day-date at 3 · radial brushed silver · no lume · NH36 / 4R36 only'
    },

    /* ---- Dials cut for the quartz calibres: VH60–VH65, VH68 and SP28 at Ø27.5,
     * Miyota 6S21 / 6S10 at Ø32.5 and the 1F21 ladies dial at Ø20.0 ---- */
    {
      id: 'd_vh60_white', name: 'VH60 white dial', family: 'vh60', dia: 27.5,
      date: 'none', subdials: '6', color: '#ece9e1', accent: '#22262b', texture: 'matte', indices: 'baton',
      price: 19.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · 24-hour at 6 · no window'
    },
    {
      id: 'd_vh60_blue', name: 'VH60 sunray blue dial', family: 'vh60', dia: 27.5,
      date: 'none', subdials: '6', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 24.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · 24-hour at 6 · no window'
    },
    {
      id: 'd_vh61_white', name: 'VH61 white dial, date and 24-hour', family: 'vh61', dia: 27.5,
      date: 'none', subdials: '12-6', color: '#f0eee8', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 21.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 12, 24-hour at 6'
    },
    {
      id: 'd_vh61_black', name: 'VH61 black dial, date and 24-hour', family: 'vh61', dia: 27.5,
      date: 'none', subdials: '12-6', color: '#14171b', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 22.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · date at 12, 24-hour at 6'
    },
    {
      id: 'd_vh63_white', name: 'VH63 day-date dial, white', family: 'vh63', dia: 27.5,
      date: 'none', subdials: '3-6-9', color: '#f1efe9', accent: '#2a2f36', texture: 'matte', indices: 'applied',
      price: 26.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · date at 3, day at 9, 24-hour at 6'
    },
    {
      id: 'd_vh63_black', name: 'VH63 day-date dial, black', family: 'vh63', dia: 27.5,
      date: 'none', subdials: '3-6-9', color: '#14171b', accent: '#dfe6ee', texture: 'sunray', indices: 'baton',
      price: 24.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · date at 3, day at 9, 24-hour at 6'
    },
    {
      id: 'd_vh64_white', name: 'VH64 day-date dial, white', family: 'vh64', dia: 27.5,
      date: 'none', subdials: '3-9', color: '#f0eee8', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 22.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 3, day at 9'
    },
    {
      id: 'd_vh64_blue', name: 'VH64 day-date dial, blue', family: 'vh64', dia: 27.5,
      date: 'none', subdials: '3-9', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 23.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · date at 3, day at 9'
    },
    {
      id: 'd_vh65_white', name: 'VH65 date dial, white', family: 'vh65', dia: 27.5,
      date: 'none', subdials: '3', color: '#f2f0ea', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 20.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 3'
    },
    {
      id: 'd_vh65_silver', name: 'VH65 date dial, silver', family: 'vh65', dia: 27.5,
      date: 'none', subdials: '3', color: '#dcd9d1', accent: '#22262b', texture: 'sunray', indices: 'applied',
      price: 22.00, supplier: 'Namoki Mods',
      spec: 'Ø27.5 · date at 3'
    },
    {
      id: 'd_vh68_white', name: 'VH68 day-date dial, white', family: 'vh68', dia: 27.5,
      date: 'none', subdials: '2-6-10', color: '#f1efe9', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 23.00, supplier: 'Sofly',
      spec: 'Ø27.5 · date at 2, 24-hour at 6, day at 10'
    },
    {
      id: 'd_vh68_black', name: 'VH68 day-date dial, black', family: 'vh68', dia: 27.5,
      date: 'none', subdials: '2-6-10', color: '#14171b', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 24.00, supplier: 'Sofly',
      spec: 'Ø27.5 · date at 2, 24-hour at 6, day at 10'
    },
    {
      id: 'd_sp28_white', name: 'SP28 white dial, date', family: 'sp28', dia: 27.5,
      date: 'date3', color: '#f0eee8', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 21.00, supplier: 'Cousins UK',
      spec: 'Ø27.5 · date at 3 · no registers'
    },
    {
      id: 'd_sp28_blue', name: 'SP28 sunray blue dial, date', family: 'sp28', dia: 27.5,
      date: 'date3', color: '#132a45', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 24.00, supplier: 'AliExpress',
      spec: 'Ø27.5 · date at 3 · no registers'
    },
    {
      id: 'd_m6s21_panda', name: 'Miyota 6S21 panda chrono dial', family: 'miyota6s21', dia: 32.5,
      date: 'date430', subdials: '39c', color: '#ece9e1', subColor: '#1b1e22', accent: '#22262b', texture: 'matte', indices: 'baton',
      price: 34.00, supplier: 'AliExpress',
      spec: 'Ø32.5 · small sec at 3 · 60-min at 9 · date at 4:30'
    },
    {
      id: 'd_m6s21_black', name: 'Miyota 6S21 black chrono dial', family: 'miyota6s21', dia: 32.5,
      date: 'date430', subdials: '39c', color: '#14181d', accent: '#e9e6de', texture: 'sunray', indices: 'applied',
      price: 36.00, supplier: 'Namoki Mods',
      spec: 'Ø32.5 · small sec at 3 · 60-min at 9 · date at 4:30'
    },
    {
      id: 'd_m6s10_silver', name: 'Miyota 6S10 silver chrono dial', family: 'miyota6s10', dia: 32.5,
      date: 'date3', subdials: '6s10', color: '#dcd9d1', accent: '#22262b', texture: 'sunray', indices: 'applied',
      price: 32.00, supplier: 'Esslinger',
      spec: 'Ø32.5 · 1/20 sec at 12 · small sec at 6 · 60-min at 9 · date at 3'
    },
    {
      id: 'd_m6s10_black', name: 'Miyota 6S10 black chrono dial', family: 'miyota6s10', dia: 32.5,
      date: 'date3', subdials: '6s10', color: '#171b20', accent: '#e6e9ec', texture: 'matte', indices: 'baton',
      price: 30.00, supplier: 'AliExpress',
      spec: 'Ø32.5 · 1/20 sec at 12 · small sec at 6 · 60-min at 9 · date at 3'
    },
    {
      id: 'd_1f21_white', name: '1F21 ladies white dial', family: '1f21', dia: 17.0,
      date: 'none', color: '#f2f0ea', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 16.00, supplier: 'AliExpress',
      spec: 'Ø17.0 · no window · printed track'
    },
    /* ---- Miyota 9039: no-date dials on the 9015 feet (also fit the 9015) ---- */
    {
      id: 'd_miyota_blue_nd', name: 'Miyota sunray blue dial, no date', family: 'miyota9015', dia: 28.0,
      date: 'none', hideDate: true, color: '#16365c', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 30.00, supplier: 'WR Accessories', checked: '2026-12-29',
      spec: 'Ø28.0 · no date · applied batons'
    },
    {
      id: 'd_miyota_white_nd', name: 'Miyota silver white dial, no date', family: 'miyota9015', dia: 28.0,
      date: 'none', hideDate: true, color: '#e9e7e1', accent: '#22262b', texture: 'sunray', indices: 'applied',
      price: 32.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Ø28.0 · no date · applied batons'
    },

    /* ---- Miyota 9075 GMT: Ø28.0, date at 3 and a 24-hour track, 2.50 mm centre hole ---- */
    {
      id: 'd_9075_blue_gmt', name: 'Miyota 9075 blue GMT dial', family: 'miyota9075', dia: 28.0,
      date: 'date3', gmtTrack: true, color: '#123252', accent: '#e6c27a', texture: 'sunray', indices: 'applied',
      price: 38.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Ø28.0 · 24 h track · date at 3'
    },
    {
      id: 'd_9075_black_gmt', name: 'Miyota 9075 black GMT dial', family: 'miyota9075', dia: 28.0,
      date: 'date3', gmtTrack: true, color: '#10141a', accent: '#dfe6ee', texture: 'matte', indices: 'baton',
      price: 34.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø28.0 · 24 h track · date at 3'
    },

    /* ---- Miyota 8205: day-date dials on the 8215 feet ---- */
    {
      id: 'd_8205_black_daydate', name: 'Miyota 8205 black day-date dial', family: 'miyota8215', dia: 28.5,
      date: 'daydate3', color: '#10141a', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 31.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø28.5 · day-date at 3 · applied batons'
    },
    {
      id: 'd_8205_silver_daydate', name: 'Miyota 8205 silver day-date dial', family: 'miyota8215', dia: 28.5,
      date: 'daydate3', color: '#dcd9d1', accent: '#22262b', texture: 'sunray', indices: 'applied',
      price: 33.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Ø28.5 · day-date at 3 · applied batons'
    },

    /* ---- Miyota 2115 quartz: Ø27.5 dials, date at 3 ---- */
    {
      id: 'd_2115_white', name: 'Miyota 2115 white dial, date', family: 'miyota2115', dia: 27.5,
      date: 'date3', color: '#f0eee8', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 18.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø27.5 · date at 3 · printed track'
    },
    {
      id: 'd_2115_blue', name: 'Miyota 2115 sunray blue dial, date', family: 'miyota2115', dia: 27.5,
      date: 'date3', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      price: 22.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Ø27.5 · date at 3 · applied batons'
    },

    /* ---- Miyota 2035 quartz: Ø27.5 no-date dials ---- */
    {
      id: 'd_2035_white', name: 'Miyota 2035 white dial', family: 'miyota2035', dia: 27.5,
      date: 'none', hideDate: true, color: '#f1efe9', accent: '#22262b', texture: 'matte', indices: 'printed',
      price: 15.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Ø27.5 · no date · printed batons'
    },
    {
      id: 'd_2035_blue', name: 'Miyota 2035 sunray blue dial', family: 'miyota2035', dia: 27.5,
      date: 'none', hideDate: true, color: '#16324f', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 18.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Ø27.5 · no date · applied batons'
    },

    /* ---- Bliger dials, checked 2026-12-29. Sizes and date windows come from the listing,
     * its colour selector and the variant photos; each dial is filed under the calibre its
     * feet are cut for. Where the shop sells one colour with and without its logo, the row
     * here is the unprinted face; where it sells separate colours, each has its own row. ---- */
    {
      id: 'd_bliger_nh35_swirl', name: 'Bliger swirl dial, blue', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 1.7, fw: 0.22, frame: '#d6dade', fill: '#b4b7b9' }, color: '#1f3f75', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      blgKit: 'swirl', track: false,
      price: 10.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø28.5 · date at 3 · swirl field · framed markers: V at 12, wedges at 6 and 9, round batons · no minute track'
    },
    {
      id: 'd_bliger_nh35_swirl_white', name: 'Bliger swirl dial, white', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 1.7, fw: 0.22, frame: '#d6dade', fill: '#b4b7b9' }, color: '#e0e3ea', accent: '#b8bfc7', texture: 'sunray', indices: 'applied',
      blgKit: 'swirl', track: false,
      price: 10.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø28.5 · date at 3 · swirl field · framed markers: V at 12, wedges at 6 and 9, round batons · no minute track'
    },
    {
      id: 'd_bliger_nh35_swirl_green', name: 'Bliger swirl dial, green', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 1.7, fw: 0.22, frame: '#d6dade', fill: '#b4b7b9' }, color: '#1f8a5c', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      blgKit: 'swirl', track: false,
      price: 10.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø28.5 · date at 3 · swirl field · framed markers: V at 12, wedges at 6 and 9, round batons · no minute track'
    },
    {
      id: 'd_bliger_nh35_swirl_black', name: 'Bliger swirl dial, black', family: 'nh35', dia: 28.5,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 1.7, fw: 0.22, frame: '#d6dade', fill: '#b4b7b9' }, color: '#17191d', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      blgKit: 'swirl', track: false,
      price: 10.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø28.5 · date at 3 · swirl field · framed markers: V at 12, wedges at 6 and 9, round batons · no minute track'
    },
    {
      id: 'd_bliger_nh35_roman', name: 'Bliger Roman sunburst dial, black/gold', family: 'nh35', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.77, w: 3.1, h: 2.0, fw: 0.45, frame: '#d8b46a', fill: '#c4c5c2' }, color: '#0f1216', accent: '#d8b46a', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'roman', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.0 · date at 3 · sunburst · gold Roman numerals at even hours · plain batons at odd hours · railroad minute track · no lume'
    },
    {
      id: 'd_bliger_nh35_roman_white_gold', name: 'Bliger Roman sunburst dial, white/gold', family: 'nh35', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.77, w: 3.1, h: 2.0, fw: 0.45, frame: '#c9a45c', fill: '#c4c5c2' }, color: '#e9ecef', accent: '#c9a45c', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'roman', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.0 · date at 3 · sunburst · gold Roman numerals at even hours · plain batons at odd hours · railroad minute track · no lume'
    },
    {
      id: 'd_bliger_nh35_roman_gold', name: 'Bliger Roman sunburst dial, gold', family: 'nh35', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.77, w: 3.1, h: 2.0, fw: 0.45, frame: '#e6c67a', fill: '#c4c5c2' }, color: '#d2be84', accent: '#e6c67a', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'roman', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.0 · date at 3 · sunburst · gold Roman numerals at even hours · plain batons at odd hours · railroad minute track · no lume'
    },
    {
      id: 'd_bliger_nh35_roman_red', name: 'Bliger Roman sunburst dial, red/silver', family: 'nh35', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.77, w: 3.1, h: 2.0, fw: 0.45, frame: '#e4e7ea', fill: '#c4c5c2' }, color: '#761811', accent: '#e4e7ea', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'roman', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.0 · date at 3 · sunburst · silver Roman numerals at even hours · plain batons at odd hours · railroad minute track · no lume'
    },
    {
      id: 'd_bliger_nh35_roman_rose', name: 'Bliger Roman sunburst dial, white/rose', family: 'nh35', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.77, w: 3.1, h: 2.0, fw: 0.45, frame: '#cf947f', fill: '#c4c5c2' }, color: '#e9ecef', accent: '#cf947f', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'roman', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.0 · date at 3 · sunburst · rose-gold Roman numerals at even hours · plain batons at odd hours · railroad minute track · no lume'
    },
    {
      id: 'd_bliger_nh34_wave', name: 'Bliger GMT wave dial, blue', family: 'nh34', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.76, w: 3.3, h: 2.2, fw: 0.45, frame: '#e6e9ec', fill: '#33373b' }, gmtTrack: true, color: '#28527f', accent: '#e6e9ec', texture: 'matte', indices: 'applied',
      blgKit: 'wave', blgGmt: true, blgTrack: 'ticks', track: true,
      price: 15.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · 24 h numerals 2–22 · wave grain · BLIGER emblem and wordmark · GMT/AUTOMATIC/WATER RESISTANT/100m/330ft print · double baton at 12, batons at 6 and 9, lume dots · minute ticks · green lume · listing also sells 31 mm fit for 3804 GMT cases'
    },
    {
      id: 'd_bliger_nh34_wave_white', name: 'Bliger GMT wave dial, white', family: 'nh34', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.76, w: 3.3, h: 2.2, fw: 0.45, frame: '#e6e9ec', fill: '#33373b' }, gmtTrack: true, color: '#e8e4d9', accent: '#8c939b', texture: 'matte', indices: 'applied',
      blgKit: 'wave', blgGmt: true, blgTrack: 'ticks', track: true, ink: '#30363c',
      price: 15.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · 24 h numerals 2–22 · wave grain · BLIGER emblem and wordmark · GMT/AUTOMATIC/WATER RESISTANT/100m/330ft print · double baton at 12, batons at 6 and 9, lume dots · minute ticks · green lume'
    },
    {
      id: 'd_bliger_nh34_wave_black', name: 'Bliger GMT wave dial, black', family: 'nh34', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.76, w: 3.3, h: 2.2, fw: 0.45, frame: '#e6e9ec', fill: '#33373b' }, gmtTrack: true, color: '#272625', accent: '#e2e7ec', texture: 'matte', indices: 'applied',
      blgKit: 'wave', blgGmt: true, blgTrack: 'ticks', track: true,
      price: 15.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · 24 h numerals 2–22 · wave grain · BLIGER emblem and wordmark · GMT/AUTOMATIC/WATER RESISTANT/100m/330ft print · double baton at 12, batons at 6 and 9, lume dots · minute ticks · green lume'
    },
    {
      id: 'd_bliger_8215_blue', name: 'Bliger 29.2 mm blue dial, date', family: 'miyota8215', dia: 29.2,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.72, w: 2.1, h: 2.0, fw: 0.38, frame: '#1b2a6b', fill: '#7c817f' }, color: '#33428a', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      blgKit: 'batons', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.2 · date at 3 · sunray · lume batons · railroad minute track · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_8215_black', name: 'Bliger 29.2 mm black dial, date', family: 'miyota8215', dia: 29.2,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.72, w: 2.1, h: 2.0, fw: 0.38, frame: '#0c0e11', fill: '#7c817f' }, color: '#1e2126', accent: '#e0e5ea', texture: 'sunray', indices: 'applied',
      blgKit: 'batons', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.2 · date at 3 · sunray · lume batons · railroad minute track · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_8215_white', name: 'Bliger 29.2 mm white dial, date', family: 'miyota8215', dia: 29.2,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.72, w: 2.1, h: 2.0, fw: 0.38, frame: '#3a3f44', fill: '#7c817f' }, color: '#d6d9dd', accent: '#b9bfc5', texture: 'sunray', indices: 'applied',
      blgKit: 'batons', blgTrack: 'railroad', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.2 · date at 3 · sunray · lume batons · railroad minute track · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_ronda_roman', name: 'Bliger Ronda Roman dial, blue', family: 'ronda515', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 2.4, fw: 0.35, frame: '#1a2f92', fill: '#bfc2c1' }, color: '#4057b5', accent: '#e6e9ec', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'ronda', blgTrack: 'ronda', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · bold slab-serif Roman numerals · 5–60 minute numerals and ticks · triangle at 12, batons at 6 and 9 · printed or clean lower half'
    },
    {
      id: 'd_bliger_ronda_roman_black', name: 'Bliger Ronda Roman dial, black', family: 'ronda515', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 2.4, fw: 0.35, frame: '#0d0f12', fill: '#bfc2c1' }, color: '#15171b', accent: '#e2e7ec', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'ronda', blgTrack: 'ronda', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · bold slab-serif Roman numerals · 5–60 minute numerals and ticks · triangle at 12, batons at 6 and 9'
    },
    {
      id: 'd_bliger_ronda_roman_white', name: 'Bliger Ronda Roman dial, white', family: 'ronda515', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 2.4, fw: 0.35, frame: '#3b3f43', fill: '#bfc2c1' }, color: '#e9e8e2', accent: '#bfc4c8', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'ronda', blgTrack: 'ronda', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · bold slab-serif Roman numerals · 5–60 minute numerals and ticks · triangle at 12, batons at 6 and 9'
    },
    {
      id: 'd_bliger_ronda_roman_white_blue', name: 'Bliger Ronda Roman dial, white/blue', family: 'ronda515', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 2.4, fw: 0.35, frame: '#232a3f', fill: '#bfc2c1' }, color: '#ebeae4', accent: '#263f9e', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'ronda', blgTrack: 'ronda', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · blue slab-serif Roman numerals · 5–60 minute numerals and ticks · triangle at 12, batons at 6 and 9'
    },
    {
      id: 'd_bliger_ronda_roman_grey', name: 'Bliger Ronda Roman dial, grey', family: 'ronda515', dia: 29.0,
      date: 'date3', dateLook: 'open', dateWindow: { r: 0.75, w: 2.6, h: 2.4, fw: 0.35, frame: '#2f3338', fill: '#bfc2c1' }, color: '#686d70', accent: '#e2e7ec', texture: 'sunray', indices: 'roman', romanFour: 'IIII',
      blgKit: 'ronda', blgTrack: 'ronda', track: true,
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø29.0 · date at 3 · bold slab-serif Roman numerals · 5–60 minute numerals and ticks · triangle at 12, batons at 6 and 9'
    },
    {
      id: 'd_bliger_vk63_black', name: 'Bliger VK63 black chrono dial, 31.5', family: 'vk63', dia: 31.5,
      date: 'date430', dateLook: 'open', subdials: '369', color: '#24272c', subColor: '#1f2329', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      blgKit: 'vk63dots', blgTrack: 'ticks', track: true, subScale: { style: 'disc', ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'16']] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] }, '9': { labels: [[0,'60'],[120,'20'],[240,'40']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø31.5 · 3-6-9 registers · date at 4:30 · minute ticks · lume batons · printed register scales · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_vk63_white', name: 'Bliger VK63 white chrono dial, 31.5', family: 'vk63', dia: 31.5,
      date: 'date430', dateLook: 'open', subdials: '369', color: '#e4e3df', subColor: '#e4e3dd', accent: '#23272d', texture: 'matte', indices: 'applied',
      blgKit: 'vk63dots', blgTrack: 'ticks', track: true, trackInk: '#23272d', markMetal: '#d5dae0', subScale: { style: 'disc', ink: '#22262b', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'16']] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] }, '9': { labels: [[0,'60'],[120,'20'],[240,'40']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø31.5 · 3-6-9 registers · date at 4:30 · minute ticks · lume batons · white registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk63_champagne', name: 'Bliger VK63 champagne chrono dial, 31.5', family: 'vk63', dia: 31.5,
      date: 'date430', dateLook: 'open', subdials: '369', color: '#a8a692', subColor: '#17191d', accent: '#e9e4d2', texture: 'sunray', indices: 'applied',
      blgKit: 'vk63dots', blgTrack: 'ticks', track: true, subScale: { style: 'disc', ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'16']] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] }, '9': { labels: [[0,'60'],[120,'20'],[240,'40']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø31.5 · 3-6-9 registers · date at 4:30 · minute ticks · lume batons · black registers with printed scales · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_vk63_green', name: 'Bliger VK63 green chrono dial, 31.5', family: 'vk63', dia: 31.5,
      date: 'date430', dateLook: 'open', subdials: '369', color: '#294f43', subColor: '#12261d', accent: '#e6e9ec', texture: 'sunray', indices: 'applied',
      blgKit: 'vk63dots', blgTrack: 'ticks', track: true, subScale: { style: 'disc', ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'16']] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] }, '9': { labels: [[0,'60'],[120,'20'],[240,'40']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø31.5 · 3-6-9 registers · date at 4:30 · minute ticks · lume batons · dark registers with printed scales · green lume · logo or no-logo print'
    },
    {
      id: 'd_bliger_vk63_white_red', name: 'Bliger VK63 white/red chrono dial, 31.5', family: 'vk63', dia: 31.5,
      date: 'none', hideDate: true, subdials: '369', color: '#17191c', subColor: '#23272a', accent: '#e6e9e8', lume: 'C3', lumeColor: '#efeee2', texture: 'matte', indices: 'applied',
      blgKit: 'vk63', track: false, markMetal: '#d9dee4', blgBatonW: 1.05, blg12Dots: true, blgChronoPrint: true,
      band: { pattern: 'weave', inner: 12.72, mid: 14.07, outer: 15.28, red: '#c2413e', white: '#eae8e2', base: '#0f1012' },
      subScale: { style: 'vk63nd', upright: true, labelAt: 0.64, labelSize: 1.15, ink: '#dde1e1', spots: { '3': { labels: [[0,'24'],[90,'06'],[180,'12'],[270,'18']], ticks: 12, tickLabels: true, longTicks: true, softRim: true, rings: true }, '6': { labels: [[0,'60'],[120,'20'],[240,'40']], ticks: 60, tickLabels: true, longTicks: true, softRim: true, rings: true }, '9': { labels: [[0,'60'],[120,'20'],[240,'40']], ticks: 60, tickLabels: true, longTicks: true, softRim: true, rings: true } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø31.5 · 3-6-9 registers · no date window · black dial · red/white woven outer ring · CHRONOGRAPH print · silver lume batons, twin lume dots at 12 · dark registers: 24/06/12/18 at 3, 60/40/20 at 6 and 9 · green lume'
    },
    {
      id: 'd_bliger_vk63_nodate', name: 'Bliger VK63 white dial, no date', family: 'vk63', dia: 30.0,
      date: 'none', hideDate: true, subdials: '369', color: '#ece9e1', subColor: '#3b3f43', accent: '#22262b', texture: 'matte', indices: 'applied',
      blgKit: 'vk63', track: true, markMetal: '#d5dae0', band: { color: '#111317', inner: 12.1, track: '#b5342d', double: false }, subScale: { style: 'vk63nd', upright: true, labelAt: 0.76, labelSize: 1.02, ink: '#e9eef2', spots: { '3': { labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']], markers: [30,60,120,150,210,240,300,330] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']], markers: [30,60,120,150,210,240,300,330] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']], markers: [30,60,120,150,210,240,300,330] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 3-6-9 registers · date hidden · black outer chapter ring with red minute ticks · lume batons · grey registers: 24/6/12/18 at 3, 60/15/30/45 at 6 and 9, square-and-stem markers, centre spokes · logo or no-logo print'
    },
    {
      id: 'd_bliger_vk63_nodate_black', name: 'Bliger VK63 black dial, no date', family: 'vk63', dia: 30.0,
      date: 'none', hideDate: true, subdials: '369', color: '#121418', subColor: '#d8ceb4', accent: '#dfe4e9', texture: 'matte', indices: 'applied',
      blgKit: 'vk63', track: true, markMetal: '#d5dae0', band: { color: '#d8cdb2', inner: 12.1, track: '#b5342d', double: false }, subScale: { style: 'vk63nd', upright: true, labelAt: 0.76, labelSize: 1.02, ink: '#242320', spots: { '3': { labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']], markers: [30,60,120,150,210,240,300,330] }, '6': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']], markers: [30,60,120,150,210,240,300,330] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']], markers: [30,60,120,150,210,240,300,330] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 3-6-9 registers · date hidden · cream outer chapter ring with red minute ticks · lume batons · cream registers: 24/6/12/18 at 3, 60/15/30/45 at 6 and 9, square-and-stem markers, centre spokes · logo or no-logo print'
    },
    {
      id: 'd_bliger_vk63_nodate_31_champagne', name: 'Bliger VK63 champagne dial, no date, 31.5', family: 'vk63', dia: 31.5,
      date: 'none', hideDate: true, subdials: '369', color: '#dfe0c3', subColor: '#33373a', accent: '#3b4040', ink: '#3b4040', texture: 'matte', indices: 'applied',
      blgKit: 'vk63', blgHourBlocks: true, blgPrint: 'bliger', blgRegGrad: true, blgCentreHole: true, track: true, markMetal: '#d5dae0',
      band: { color: '#231e23', inner: 13.22, track: '#8a4f5a', dense: true, circle: 13.52 },
      subScale: { style: 'vk63nd', upright: true, labelAt: 0.76, labelSize: 1.5, r: 4.8, ink: '#e6e9ea', spots: { '3': { labels: [[0,'30'],[120,'10'],[240,'20']], markers: [60,180,300], ticks: 30 }, '6': { labels: [[0,'12'],[90,'3'],[180,'6'],[270,'9']], markers: [30,60,120,150,210,240,300,330] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']], markers: [30,60,120,150,210,240,300,330] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-31',
      spec: 'Ø31.5 · 3-6-9 registers · date hidden · black outer chapter ring · 300 red ticks · 12 silver hour blocks · silver/grey registers · BLIGER emblem and print · centre hole'
    },
    {
      id: 'd_bliger_vk64_white', name: 'Bliger VK64 white dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#cfcdc6', fill: '#77797a' }, subdials: '39vk', color: '#e9e8e4', subColor: '#1b1e22', accent: '#c9c6be', texture: 'matte', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, markMetal: '#cfd4d8', trackInk: '#2e3338', subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, silver lume dot markers · minute ticks · dark registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk64_gold', name: 'Bliger VK64 gold dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#c9a84a', fill: '#a8a8a5' }, subdials: '39vk', color: '#e4cb74', subColor: '#17191d', accent: '#17191d', texture: 'sunray', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, markMetal: '#d8b46a', trackInk: '#17191d', subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, gold lume dot markers · minute ticks · black registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk64_black', name: 'Bliger VK64 black dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#35383b', fill: '#979896' }, subdials: '39vk', color: '#121417', subColor: '#d9d2bd', accent: '#d9c9a5', texture: 'matte', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, trackInk: '#d9c9a5', subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#20242a', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, black lume dot markers · minute ticks · cream registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk64_pink', name: 'Bliger VK64 pink dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#c47c89', fill: '#6e7375' }, subdials: '39vk', color: '#d3a0b8', subColor: '#22201f', accent: '#efe6d6', texture: 'matte', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, pink lume dot markers · minute ticks · black registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk64_blue', name: 'Bliger VK64 blue dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#2a3566', fill: '#d0cec4' }, subdials: '39vk', color: '#17203f', subColor: '#d9dcde', accent: '#e6e2d2', texture: 'matte', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#20242a', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, blue lume dot markers · minute ticks · cream registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk64_teal', name: 'Bliger VK64 blue-green dial, 30', family: 'vk64', dia: 30.0,
      date: 'date6', dateLook: 'open', dateWindow: { r: 0.80, w: 2.7, h: 3.6, fw: 0.30, frame: '#17908a', fill: '#7f8585' }, subdials: '39vk', color: '#0faab2', subColor: '#222b2a', accent: '#e6e2c8', texture: 'matte', indices: 'baton',
      blgKit: 'vk64', blgTrack: 'ticks', track: true, subScale: { style: 'disc', upright: true, labelAt: 0.59, labelSize: 1.05, ink: '#e8ecef', spots: { '3': { labels: [[0,'24'],[120,'8'],[240,'18']] }, '9': { labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø30.0 · 24-h at 3 · 60-min at 9 · date at 6 · triangle at 12, blue-green lume dot markers · minute ticks · dark registers with printed scales · green lume'
    },
    {
      id: 'd_bliger_vk63_carbon', name: 'Bliger carbon fibre chrono dial, gold accents', family: 'vk63', dia: 29.5,
      date: 'none', hideDate: true, subdials: '369', color: '#4d5254', accent: '#e0b23c', texture: 'matte', indices: 'applied',
      blgKit: 'carbon', blgTrack: 'ticks', track: true, trackInk: '#cdd4dc', markMetal: '#e2e6ea', subScale: { style: 'ring', r: 3.8, ink: '#eef0ee', spots: { '3': { ring: '#e0b23c', inner: '#e0b23c', ink: '#eef0ee', labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']] }, '6': { ring: '#e0b23c', inner: '#141619', ink: '#1e2126', labels: [[0,'60'],[120,'20'],[240,'40']] }, '9': { ring: '#e0b23c', inner: '#e0b23c', ink: '#eef0ee', labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.5 · 0.4 mm thick · 3-6-9 registers · date hidden · carbon fibre · triangle at 12, lume batons, square frames at 3, 6 and 9 · minute ticks · gold registers: gold eyes with white 30° scales at 3 and 9, gold ring with dark 30° scale at 6'
    },
    {
      id: 'd_bliger_vk63_carbon_red', name: 'Bliger carbon fibre chrono dial, red accents', family: 'vk63', dia: 29.5,
      date: 'none', hideDate: true, subdials: '369', color: '#54585a', accent: '#d2332e', texture: 'matte', indices: 'applied',
      blgKit: 'carbon', blgTrack: 'ticks', track: true, trackInk: '#cdd4dc', markMetal: '#e2e6ea', subScale: { style: 'ring', r: 3.8, ink: '#f2f3f0', spots: { '3': { ring: '#d2352e', inner: '#d2352e', ink: '#f2f3f0', labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']] }, '6': { ring: '#d2352e', inner: '#141619', ink: '#f2f3f0', labels: [[0,'60'],[120,'20'],[240,'40']] }, '9': { ring: '#d2352e', inner: '#d2352e', ink: '#f2f3f0', labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.5 · 0.4 mm thick · 3-6-9 registers · date hidden · carbon fibre · triangle at 12, lume batons, square frames at 3, 6 and 9 · minute ticks · red registers: red eyes with white 30° scales at 3 and 9, red ring with white 30° scale at 6'
    },
    {
      id: 'd_bliger_vk63_carbon_multi', name: 'Bliger carbon fibre chrono dial, multi-colour accents', family: 'vk63', dia: 29.5,
      date: 'none', hideDate: true, subdials: '369', color: '#45484b', accent: '#4aa3d8', texture: 'matte', indices: 'applied',
      blgKit: 'carbon', blgTrack: 'ticks', track: true, trackInk: '#cdd4dc', markMetal: '#e2e6ea', subScale: { style: 'ring', r: 3.8, ink: '#f5f1e6', spots: { '3': { ring: '#d9a23c', inner: '#b3448f', ink: '#f5f1e6', labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']] }, '6': { ring: '#d9a23c', inner: '#16181b', ink: '#1e2126', labels: [[0,'60'],[120,'20'],[240,'40']] }, '9': { ring: '#d9a23c', inner: '#3f8fc6', ink: '#f5f1e6', labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.5 · 0.4 mm thick · 3-6-9 registers · date hidden · carbon fibre · triangle at 12, lume batons, square frames at 3, 6 and 9 · minute ticks · mixed gold, blue and pink registers: blue and pink eyes with white 30° scales at 9 and 3, gold ring with dark 30° scale at 6'
    },
    {
      id: 'd_bliger_vk63_carbon_blue', name: 'Bliger carbon fibre chrono dial, blue accents', family: 'vk63', dia: 29.5,
      date: 'none', hideDate: true, subdials: '369', color: '#45484b', accent: '#4a9fc7', texture: 'matte', indices: 'applied',
      blgKit: 'carbon', blgTrack: 'ticks', track: true, trackInk: '#cdd4dc', markMetal: '#e2e6ea', subScale: { style: 'ring', r: 3.8, ink: '#eef0ee', spots: { '3': { ring: '#3f98c6', inner: '#3f98c6', ink: '#eef0ee', labels: [[0,'24'],[90,'6'],[180,'12'],[270,'18']] }, '6': { ring: '#3f98c6', inner: '#141619', ink: '#eef0ee', labels: [[0,'60'],[120,'20'],[240,'40']] }, '9': { ring: '#3f98c6', inner: '#3f98c6', ink: '#eef0ee', labels: [[0,'60'],[90,'15'],[180,'30'],[270,'45']] } } },
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø29.5 · 0.4 mm thick · 3-6-9 registers · date hidden · carbon fibre · triangle at 12, lume batons, square frames at 3, 6 and 9 · minute ticks · blue registers: blue eyes with white 30° scales at 3 and 9, blue ring with white 30° scale at 6'
    }
  ],

  hands: [
    {
      id: 'h_mercedes', name: 'Mercedes hands, steel', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'mercedes', color: '#d7dce2', lume: '#efeee8', len: { h: 9.0, m: 12.5, s: 13.0 },
      price: 25.00, supplier: 'Namoki Mods', checked: '2026-12-30',
      spec: 'Bores 1.50/0.90/0.20 · lume · 9/12.5/13 mm'
    },
    {
      id: 'h_baton', name: 'Lumed baton hands', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'baton', color: '#d7dce2', lume: '#d9dbd5', len: { h: 7.5, m: 12.5, s: 12.75 },
      price: 22.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · lume · 7.5/12.5/12.75 mm'
    },
    {
      id: 'h_dauphine', name: 'Polished dauphine', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'dauphine', color: '#e2e7ec', len: { h: 8.4, m: 12.2, s: 12.0 },
      price: 18.00, supplier: 'AliExpress',
      spec: 'Bores 1.50/0.90/0.20 · no lume'
    },
    {
      id: 'h_snow', name: 'Snowflake hands, lume', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'snowflake', color: '#dfe4e9', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 31.00, supplier: 'Esslinger',
      spec: 'Bores 1.50/0.90/0.20 · lume'
    },
    {
      id: 'h_pencil', name: 'Blued pencil hands', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'pencil', color: '#3b5b8c', len: { h: 8.9, m: 12.7, s: 12.5 },
      price: 28.00, supplier: 'Cousins UK',
      spec: 'Bores 1.50/0.90/0.20 · heat-blued'
    },
    {
      id: 'h_miyota', name: 'Slim dress hands (Miyota)', family: 'miyota9015', bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'baton', color: '#cfd5db', len: { h: 8.0, m: 11.6, s: 11.4 },
      price: 24.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.52/1.00/0.17 · no lume'
    },
    {
      id: 'h_leaf', name: 'Blued leaf hands', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'leaf', color: '#3b5b8c', len: { h: 8.2, m: 11.8, s: 11.6 },
      price: 32.00, supplier: 'Cousins UK',
      spec: 'Bores 1.50/0.90/0.20 · heat-blued leaf'
    },
    {
      id: 'h_gmt_arrow', name: 'GMT arrow set, red/steel', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'baton', color: '#d9dee4', gmtColor: '#c0392b',
      len: { h: 8.8, m: 12.6, s: 12.4, gmt: 11.4 },
      price: 34.00, supplier: 'AliExpress',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · lume'
    },
    {
      id: 'h_gmt_snow', name: 'GMT snowflake set', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'snowflake', color: '#dfe4e9', gmtColor: '#465d93', lume: '#d8e5d4',
      len: { h: 8.2, m: 12.0, s: 11.8, gmt: 12.5 },
      price: 41.00, supplier: 'Esslinger',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · lume · 8.2/12.0/11.8 + 12.5 mm GMT'
    },
    {
      id: 'h_chrono_panda', name: 'Chrono baton set, steel/red', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'baton', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 36.00, supplier: 'AliExpress',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · red centre hand'
    },
    {
      id: 'h_chrono_gold', name: 'Chrono baton set, gilt', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'baton', color: '#d8b46a', chronoColor: '#d8b46a', lume: '#b0a793',
      len: { h: 9.0, m: 13.0, s: 13.5 },
      subHandColor: 'base', subStyle: 'baton', chronoHand: 'needle',
      batonGeo: {
        h: { w: 1.1, top: 0.060, bottom: 0.427, lume: 0.45 },
        m: { w: 1.1, top: 0.069, bottom: 0.443, lume: 0.55 }
      },
      price: 42.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · gilt finish · lume C3 · H/M 9/13 · chrono 13.5 · sub 4 mm'
    },
    {
      id: 'h_st19', name: 'ST19 hands, steel/red', family: 'st1901',
      bores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      style: 'baton', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 9.4, m: 13.2, s: 13.0 },
      price: 38.00, supplier: 'Esslinger',
      spec: 'Bores 1.40/0.95/0.28 · chrono 0.29/0.25'
    },
    {
      id: 'h_7750', name: '7750 hands, steel/red chrono', family: 'v7750',
      bores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      style: 'baton', color: '#e4e8ec', chronoColor: '#b40c28',
      len: { h: 9.6, m: 13.4, s: 15.6 },
      subHandColor: 'chrono', subStyle: 'baton',
      subGeo: { len: 4.2, base: 0.40, tip: 0, beak: 0.36, hubR: 0.86, holeR: 0.16, tail: 0 },
      batonRing: {
        h: { ringR: 1.55, holeR: 1.00, tip: 9.6, tipR: 0.14, tail: { len: 3.4, w: 1.86 },
          blade: [[1.15, 0.70], [1.55, 0.86], [2.10, 0.96], [3.00, 0.96], [5.50, 0.95], [7.50, 0.94], [8.30, 0.94]],
          slot: { w: 0.52, from: 2.80, to: 7.50 } },
        m: { ringR: 1.25, holeR: 0.60, tip: 13.4, tipR: 0.14, tail: { len: 3.2, w: 1.72 },
          blade: [[0.95, 0.68], [1.35, 0.83], [1.90, 0.93], [3.00, 0.94], [6.00, 0.93], [9.50, 0.93], [11.30, 0.93]],
          slot: { w: 0.56, from: 2.35, to: 11.05 } }
      },
      chronoHand: 'needle', chronoNeedle: { tipW: 0.26, baseW: 0.92, tail: 3.5, tailW: 0.82, hubR: 0.36 },
      ownHub: true,
      price: 46.00, supplier: 'Esslinger',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20 · cut-out slots · 9.6/13.4/15.6 mm'
    },
    {
      id: 'h_vh31_baton', name: 'VH31 baton hands', family: 'vh31',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 16.00, supplier: 'AliExpress',
      spec: 'Bores 1.20/0.70/0.17 · VH31 seconds pinion · lume'
    },
    {
      id: 'h_ronda_baton', name: 'Ronda baton hands', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20 },
      style: 'baton', color: '#d7dce2', lume: '#becedd', len: { h: 8.6, m: 11.2, s: 11.2 },
      secRing: { tail: 3.6, dia: 1.5, tube: 0.3 },
      batonGeo: {
        h: { w: 1.30, tail: 0, top: 0.27, bottom: 0.715, lume: 0.62, tip: 0.235, beak: 0.19 },
        m: { w: 1.15, tail: 0, top: 0.25, bottom: 0.78, lume: 0.65, tip: 0.23, beak: 0.18 }
      },
      price: 16.00, supplier: 'Cousins UK', checked: '2026-12-31',
      spec: 'Bores 1.20/0.70/0.20 · Ronda seconds pinion · lume · 8.6/11.2/11.2 mm'
    },
    {
      id: 'h_ronda_gmt', name: 'Ronda GMT hand set', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'baton', color: '#dfe4e9', gmtColor: '#c0392b',
      len: { h: 8.0, m: 11.2, s: 11.0, gmt: 10.2 },
      price: 24.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · lume'
    },

    /* ---- NH35 / 36 / 38, the 1.50/0.90/0.20 pinions every Seiko-set hand comes with ----
     * The same four drawings in the finishes the shops stock: steel, gilt, blued, black, white
     * and rose. Lengths stay inside the 28.5 mm dial, so a set never runs over the track. */
    {
      id: 'h_mercedes_gilt', name: 'Mercedes hands, gilt', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'mercedes', color: '#dfc28a', lume: '#e6e7d4', len: { h: 8.2, m: 12.5, s: 13.2 },
      price: 31.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · gilt finish · lume · 8.2/12.5/13.2 mm'
    },
    {
      id: 'h_mercedes_white', name: 'Mercedes hands, white', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'mercedes', color: '#f2f4f6', lume: '#e3e6d1', len: { h: 8.8, m: 12.5, s: 12.7 },
      /* AliExpress 1005008883208069 photo: ring nearer the tip, slim hour shaft and wide
       * minute lume; seconds ring a touch bigger with a long ball tail. */
      mercedesGeo: {
        h: { ringR: 0.155, ringY: 0.65, rim: 0.17, shaft: 0.060, shaftLume: 0.047, shaftTop: 0.50,
          tip: 0.085, lumeTop: 0.17, lumeBottom: 0.47, spoke: 0.027 },
        m: { blade: 0.070, neck: 0.035, lume: 0.048, top: 0.81, taper: 0.175, lumeFrom: 0.165, lumeTo: 0.815 },
        s: { tail: 0.337, ball: 0.032, dot: 0.56, ring: 0.062, lume: 0.60 }
      },
      price: 3.39, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · white finish · C3 green lume · 8.8/12.5/12.7 mm'
    },
    {
      id: 'h_baton_gilt', name: 'Lumed baton hands, gilt', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'baton', color: '#e3c63d', lume: '#ecead8', len: { h: 7.8, m: 12.0, s: 12.6 },
      /* Watch-Modz photo: tapered gold batons over ring hubs, long lume slots that start
       * near the tip, and long tail stubs. The listing reads H/M/S 9/12/13 mm; the photo
       * proportions give 7.8/12.0/12.6 mm with the minute anchored at the listed 12 mm. */
      batonGeo: {
        h: { w: 1.22, wTip: 0.95, tail: 2.64, tailW: 1.33, hubR: 1.20, top: 0.072, bottom: 0.557, lume: 0.42 },
        m: { w: 1.21, wTip: 0.94, tail: 2.71, tailW: 1.27, hubR: 0.94, top: 0.060, bottom: 0.597, lume: 0.42 }
      },
      batonSec: { hubW: 0.25, tipW: 0.05, tail: 3.76, tailW: 0.55, hubR: 0.71 },
      price: 28.00, supplier: 'Esslinger', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · polished gilt finish · BGW9 lume · 7.8/12.0/12.6 mm'
    },
    {
      id: 'h_baton_black', name: 'Baton hands, black', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'baton', color: '#1d2126', len: { h: 8.8, m: 12.6, s: 12.4 },
      price: 23.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90/0.20 · black finish · lume'
    },
    {
      id: 'h_snow_blue', name: 'Snowflake hands, blued', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'snowflake', color: '#3b5b8c', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 34.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90/0.20 · heat-blued · lume'
    },
    {
      id: 'h_dauphine_gilt', name: 'Dauphine hands, gilt', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'dauphine', color: '#e3d2af', len: { h: 8.5, m: 12.5, s: 12.5 },
      dauphineGeo: { h: { w: 2.32, tail: 2.60 }, m: { w: 1.78, tail: 2.57 } },
      dauphineSec: { needleHub: 0.29, needleTip: 0.12, tail: 3.08, tailW: 0.73, bossR: 0.57 },
      price: 27.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · polished gilt finish · no lume · 8.5/12.5/12.5 mm'
    },
    {
      id: 'h_dauphine_black', name: 'Dauphine hands, black', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'dauphine', color: '#1d2126', len: { h: 8.4, m: 12.2, s: 12.0 },
      price: 19.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90/0.20 · black finish · no lume'
    },
    {
      id: 'h_leaf_steel', name: 'Leaf hands, steel', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'leaf', color: '#d7dce2', len: { h: 8.2, m: 11.8, s: 11.6 },
      price: 27.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90/0.20 · polished leaf · no lume'
    },
    {
      id: 'h_leaf_rose', name: 'Leaf hands, rose gold', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'leaf', color: '#e1c5aa', len: { h: 9.0, m: 13.0, s: 13.0 },
      leafGeo: { h: { hw: 0.43, at: 0.59, neck: 0.29, ringR: 1.11, holeR: 0.80 },
        m: { hw: 0.41, at: 0.62, neck: 0.25, ringR: 0.86, holeR: 0.45 } },
      leafSec: { needleTip: 0.11, needleHub: 0.20, bossR: 0.69, holeR: 0.18,
        tail: 4.62, tailW0: 0.19, tailW1: 0.31, wideAt: 4.15 },
      price: 22.00, supplier: 'Namoki Mods', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90/0.20 · polished rose-gold plate · no lume · 9/13/13 mm'
    },
    {
      id: 'h_pencil_white', name: 'Pencil hands, white', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'pencil', color: '#f2f4f6', len: { h: 8.9, m: 12.7, s: 12.5 },
      price: 22.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90/0.20 · white paint · no lume'
    },

    /* ---- NH34 GMT: the same three hands plus the 2.20 bore 24-hour hand ---- */
    {
      id: 'h_gmt_mercedes', name: 'GMT Mercedes set, steel/red', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'mercedes', color: '#cec7bd', gmtColor: '#d9344d', lume: '#e2e1dc', secondColor: '#0e0f11',
      len: { h: 8.0, m: 12.5, s: 13.7, gmt: 13.6 },
      /* AliExpress 1005008805473600 photo (300 px, 12.15 px/mm on the 12.5 mm minute hand):
       * sword minute with a 1.16 mm blade and lume window; Mercedes hour with a 2.56 mm open
       * lume ring on a 1.28 mm shaft and a faceted spear tip; black seconds with a capsule lume
       * window and an open ring tail; red-shafted GMT with a hollow steel triangle arrow. */
      mercedesGeo: {
        h: { ringR: 0.160, ringY: 0.6375, rim: 0.20, shaft: 0.080, shaftLume: 0.045, shaftTop: 0.569,
          tip: 0.078, lumeTop: 0.494, lumeBottom: 0.119, spoke: 0.0325,
          tipLumeApex: 0.040, tipLumeBase: 0.037, tipLumeHalf: 0.60 },
        m: { blade: 0.0464, neck: 0.024, lume: 0.0288, top: 0.764, taper: 0.172, neckAt: 0.088,
          lumeFrom: 0.188, lumeTo: 0.780 },
        s: { tail: 0.3431, tailRing: { at: 4.70, outerR: 0.41, tube: 0.15 },
          window: { from: 7.55, to: 9.55, w: 0.46 },
          blade: [[0, 13.70], [0.045, 12.60], [0.065, 10.80], [0.090, 9.95], [0.33, 9.60],
            [0.33, 7.55], [0.20, 6.90], [0.16, 5.90], [0.16, 0.40]] }
      },
      gmtMercedes: {
        arrowTip: 13.60, arrowBase: 10.55, arrowHalf: 1.45,
        lumeBase: 10.82, lumeHalf: 1.10, lumeTip: 13.15,
        shaftW: 0.44, shaftFrom: 1.50, hubR: 1.66, hubTube: 0.28
      },
      price: 39.00, supplier: 'AliExpress', checked: '2027-01-02',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · sword minute · faceted Mercedes hour · black seconds · red-shaft GMT · lume · 8/12.5/13.7 + 13.6 mm GMT'
    },
    {
      id: 'h_gmt_baton_gilt', name: 'GMT baton set, gilt', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'baton', color: '#d8b46a', gmtColor: '#d8b46a',
      len: { h: 8.8, m: 12.6, s: 12.4, gmt: 11.6 },
      price: 44.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · gilt finish · lume'
    },
    {
      id: 'h_gmt_pencil', name: 'GMT pencil set, blued', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'pencil', color: '#12327f', gmtColor: '#858776',
      len: { h: 8.6, m: 12.7, s: 13.4, gmt: 12.3 },
      pencilGeo: {
        h: { ringR: 1.30, holeR: 0.62, blade: [[1.30, 0.39], [2.45, 0.48], [3.47, 0.54], [4.30, 0.61],
          [5.20, 0.66], [5.80, 0.66], [6.30, 0.56], [6.95, 0.46], [7.40, 0.36], [7.95, 0.26], [8.35, 0.18]] },
        m: { ringR: 1.08, holeR: 0.42, blade: [[1.50, 0.29], [2.52, 0.34], [3.10, 0.39], [4.10, 0.43],
          [5.00, 0.47], [6.10, 0.50], [7.10, 0.52], [7.60, 0.52], [8.15, 0.54], [8.90, 0.50], [9.60, 0.43],
          [10.20, 0.37], [10.70, 0.29], [11.70, 0.21], [12.30, 0.16]] }
      },
      pencilSec: { needle: 0.36, bossR: 0.68, tail: 8.01, moonR: 7.22, moonOut: 0.79, moonIn: 0.40, moonGap: 40 },
      gmtPencil: { ringR: 1.50, holeR: 1.05, shaft: 0.61, barbW: 1.38, barbFromTip: 2.50, baseFromTip: 3.05 },
      price: 36.00, supplier: 'Cousins UK', checked: '2026-12-31',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · heat-blued · no lume · 8.6/12.7/13.4 + 12.3 mm'
    },
    {
      id: 'h_gmt_dauphine', name: 'GMT dauphine set, steel', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'dauphine', color: '#dfe4e9', gmtColor: '#c0392b',
      len: { h: 8.4, m: 12.2, s: 12.0, gmt: 11.2 },
      price: 38.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · polished · no lume'
    },

    /* ---- Miyota 9015: 1.52/1.00/0.17, a taller hour and minute pinion than Seiko's ---- */
    {
      id: 'h_miyota_dauphine', name: 'Miyota dauphine hands', family: 'miyota9015',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'dauphine', color: '#d2d3d4', len: { h: 8.4, m: 12.5, s: 12.2 },
      dauphineGeo: { h: { w: 2.36, tail: 2.34, at: 0.25 }, m: { w: 1.78, tail: 2.48, at: 0.07 } },
      dauphineSec: { needleHub: 0.34, needleTip: 0.05, tail: 3.17, tailW: 0.76, bossR: 0.62,
        blade: [[0.62, 0.34], [0.92, 0.326], [1.95, 0.305], [2.97, 0.289], [3.99, 0.272], [5.02, 0.256],
          [6.04, 0.248], [7.06, 0.231], [8.09, 0.215], [9.11, 0.198], [10.13, 0.182], [11.16, 0.165],
          [11.67, 0.165]] },
      price: 22.00, supplier: 'Esslinger', checked: '2026-12-31',
      spec: 'Bores 1.52/1.00/0.17 · polished steel · no lume · 8.4/12.5/12.2 mm'
    },
    {
      id: 'h_miyota_leaf', name: 'Miyota leaf hands, blued', family: 'miyota9015',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'leaf', color: '#3b5b8c', len: { h: 8.0, m: 11.6, s: 11.4 },
      price: 29.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.52/1.00/0.17 · heat-blued leaf · no lume'
    },
    {
      id: 'h_miyota_gilt', name: 'Miyota baton hands, gilt', family: 'miyota9015',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'baton', color: '#d8b46a', len: { h: 8.0, m: 11.6, s: 11.4 },
      price: 26.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.52/1.00/0.17 · gilt finish · no lume'
    },
    {
      id: 'h_miyota_pencil', name: 'Miyota pencil hands, white', family: 'miyota9015',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'pencil', color: '#f2f4f6', len: { h: 8.2, m: 11.8, s: 11.6 },
      price: 23.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.52/1.00/0.17 · white paint · no lume'
    },
    {
      id: 'h_miyota_black', name: 'Miyota baton hands, black', family: 'miyota9015',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'baton', color: '#1d2126', len: { h: 8.0, m: 11.6, s: 11.4 },
      price: 21.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.52/1.00/0.17 · black finish · no lume'
    },

    /* ---- Miyota 8215: the same 1.52/1.00/0.17 posts as the 9015, on the 8215 family ---- */
    {
      id: 'h_8215_baton', name: 'Miyota 8215 baton hands, lume', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'baton', color: '#d7dce2', len: { h: 8.6, m: 12.4, s: 12.2 },
      price: 26.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Bores 1.52/1.00/0.17 · lume'
    },
    {
      id: 'h_8215_mercedes', name: 'Miyota 8215 Mercedes hands, lume', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'mercedes', color: '#d7dce2', len: { h: 8.6, m: 12.4, s: 12.2 },
      price: 28.00, supplier: 'AliExpress', checked: '2026-12-28',
      spec: 'Bores 1.52/1.00/0.17 · lume'
    },
    {
      id: 'h_8215_leaf', name: 'Miyota 8215 leaf hands, blued', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'leaf', color: '#3b5b8c', len: { h: 8.0, m: 11.6, s: 11.4 },
      price: 29.00, supplier: 'Namoki Mods', checked: '2026-12-28',
      spec: 'Bores 1.52/1.00/0.17 · heat-blued leaf · no lume'
    },

    /* ---- VK63: 0.32 subdial pinion, 0.20 centre seconds, so a set is five hands ---- */
    {
      id: 'h_chrono_dauphine', name: 'Chrono dauphine set, steel', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'dauphine', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 34.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · polished · red centre hand'
    },
    {
      id: 'h_chrono_baton_white', name: 'Chrono baton set, white', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', color: '#e9e8ea', chronoColor: '#e9e8ea', lume: '#d5d3cf',
      len: { h: 8.7, m: 12.8, s: 13.3 },
      subHandColor: 'base', subStyle: 'baton',
      subGeo: { len: 3.58, base: 0.245, tip: 0.10, beak: 0.45, hubR: 0.50, holeR: 0.16, tail: 0 },
      chronoBaton: {
        h: { ringR: 1.16, holeR: 0.63, neckW: 0.98, neckTo: 2.15, bladeW: 1.06, bevel: 0.95,
          lume: { w: 0.52, from: 2.75, to: 7.65 } },
        m: { ringR: 0.92, holeR: 0.36, neckW: 0.88, neckTo: 1.60, bladeW: 0.94, bevel: 0.70,
          lume: { w: 0.50, from: 3.60, to: 12.10 } }
      },
      chronoTip: {
        tail: { len: 3.00, w: 0.87 }, boss: { ringR: 0.63, holeR: 0.15 },
        blade: [[0.63, 0.29], [2.40, 0.29], [2.60, 0.24], [5.30, 0.24], [5.60, 0.19], [6.90, 0.19],
          [7.10, 0.15], [7.90, 0.15], [8.45, 0.585], [8.90, 0.50], [9.50, 0.33], [10.10, 0.155],
          [11.20, 0.15], [12.30, 0.12]],
        kite: { from: 7.90, mid: 8.45, to: 10.10, w: 1.17 }
      },
      price: 30.00, supplier: 'AliExpress', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · white paint · lume · 8.7/12.8/13.3 mm'
    },
    {
      id: 'h_chrono_baton_black', name: 'Chrono baton set, black', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', color: '#1d2126', chronoColor: '#1d2126', lume: '#d9dad4',
      len: { h: 9.4, m: 12.8, s: 12.5 },
      subHandColor: 'base', subStyle: 'baton',
      subGeo: { len: 2.99, base: 0.15, tip: 0.14, beak: 0, hubR: 0.48, holeR: 0.14, tail: 0.51 },
      chronoBaton: {
        h: { plain: true, ringR: 0.96, holeR: 0.545, bladeW: 1.03, tail: 2.41,
          lume: { w: 0.46, from: 3.94, to: 6.62 } },
        m: { plain: true, ringR: 0.655, holeR: 0.335, bladeW: 0.89, tail: 2.31,
          lume: { w: 0.39, from: 5.74, to: 9.83 } }
      },
      chronoTip: {
        tail: { len: 2.54, w: 0.47 }, boss: { ringR: 0.585, holeR: 0.18 }, tip: 9.97,
        blade: [[0.58, 0.20], [2.38, 0.172], [4.91, 0.137], [7.44, 0.101], [9.97, 0.063]]
      },
      price: 32.00, supplier: 'Esslinger', checked: '2026-12-31',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · black paint · lume · 9.4/12.8/12.5 mm'
    },
    {
      id: 'h_chrono_leaf', name: 'Chrono leaf set, blued', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'leaf', color: '#3b5b8c', chronoColor: '#c0392b',
      len: { h: 8.6, m: 12.4, s: 12.2 },
      price: 38.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · heat-blued leaf · red centre hand'
    },
    {
      id: 'h_chrono_pencil', name: 'Chrono pencil set, gilt', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'pencil', color: '#d8b46a', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · gilt finish · red centre hand'
    },

    /* ---- VK64: the VK63 pinions without small seconds, so a set is five hands ---- */
    {
      id: 'h_vk64_dauphine', name: 'VK64 dauphine set, steel', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'dauphine', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 34.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · red centre hand'
    },
    {
      id: 'h_vk64_baton_white', name: 'VK64 baton set, white', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'baton', color: '#f2f4f6', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 30.00, supplier: 'AliExpress',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · white paint'
    },
    {
      id: 'h_vk64_baton_black', name: 'VK64 baton set, black', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'baton', color: '#1d2126', chronoColor: '#e6e9ec',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 32.00, supplier: 'Esslinger',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · black finish'
    },

    /* ---- ST1901: 1.40/0.95/0.28, chrono 0.29 and subdial 0.25 ---- */
    {
      id: 'h_st19_gilt', name: 'ST19 hands, gilt', family: 'st1901',
      bores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      style: 'baton', color: '#d8b46a', chronoColor: '#c0392b',
      len: { h: 9.4, m: 13.2, s: 13.0 },
      price: 44.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 1.40/0.95/0.28 · chrono 0.29/0.25 · gilt finish'
    },
    {
      id: 'h_st19_dauphine', name: 'ST19 hands, dauphine', family: 'st1901',
      bores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      style: 'dauphine', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 9.2, m: 13.0, s: 12.8 },
      price: 40.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.40/0.95/0.28 · chrono 0.29/0.25 · polished'
    },
    {
      id: 'h_st19_leaf', name: 'ST19 hands, blued leaf', family: 'st1901',
      bores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      style: 'leaf', color: '#3b5b8c', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 42.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.40/0.95/0.28 · chrono 0.29/0.25 · heat-blued leaf'
    },
    {
      id: 'h_st19_pencil', name: 'ST19 hands, pencil', family: 'st1901',
      bores: { h: 1.40, m: 0.95, s: 0.28, chrono: 0.29, sub: 0.25 },
      style: 'pencil', color: '#f2f4f6', chronoColor: '#c0392b',
      len: { h: 9.4, m: 13.2, s: 13.0 },
      price: 37.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.40/0.95/0.28 · chrono 0.29/0.25 · white paint'
    },

    /* ---- 7750: the widest pinions of the lot, 2.00/1.20/0.25 ---- */
    {
      id: 'h_7750_gilt', name: '7750 hands, gilt', family: 'v7750',
      bores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      style: 'baton', color: '#d8b46a', chronoColor: '#d8b46a', lume: '#c6cbb8',
      len: { h: 7.05, m: 9.98, s: 10.48 },
      subHandColor: 'base', subStyle: 'baton',
      batonRing: {
        h: { ringR: 1.25, holeR: 0.94, tip: 7.05, tipR: 0.28,
          blade: [[1.15, 0.14], [1.88, 0.14], [2.05, 0.30], [2.20, 0.43], [2.45, 0.45], [3.20, 0.45],
            [4.00, 0.43], [5.00, 0.42], [6.00, 0.41], [6.50, 0.40]],
          lume: { w: 0.43, from: 3.30, to: 6.35 } },
        m: { ringR: 1.02, holeR: 0.54, tip: 9.98, tipR: 0.26,
          blade: [[0.90, 0.115], [1.92, 0.115], [2.10, 0.32], [2.30, 0.38], [3.00, 0.40], [4.00, 0.39],
            [5.00, 0.39], [6.00, 0.36], [7.00, 0.35], [8.00, 0.34], [9.40, 0.34]],
          lume: { w: 0.42, from: 3.33, to: 9.26 } }
      },
      subGeo: { len: 2.95, base: 0.21, hubW: 0.115, hubAt: 0.50, beak: 0.30, tip: 0.21, hubR: 0.51, holeR: 0.14,
        tail: 1.47, tailW: 0.17 },
      chronoArrow: {
        pointer: 10.48, ptrW: 0.34, ptrTipW: 0.26, shaftW: 0.28,
        hub: { rx: 0.30, ry: 0.30, holeRx: 0.10, holeRy: 0.12 },
        tab: [[0.24, -0.18], [0.66, 0.06], [0.66, 0.24], [0.24, 0.22]],
        arrow: [[0.14, 2.44], [0.27, 2.50], [0.42, 2.56], [0.54, 2.57], [0.63, 2.53], [0.70, 2.56],
          [0.71, 2.64], [0.70, 2.74], [0.66, 2.84], [0.59, 2.90], [0.50, 2.96], [0.40, 3.01],
          [0.30, 3.08], [0.22, 3.16], [0.20, 3.30], [0.18, 3.45], [0.16, 3.60], [0.14, 3.72],
          [0.11, 3.82], [0.07, 3.90], [0.04, 3.95], [0, 3.98]]
      },
      price: 52.00, supplier: 'Esslinger', checked: '2026-12-31',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20 · gilt finish · lume · 7.1/10.0/10.5 mm'
    },
    {
      id: 'h_7750_black', name: '7750 hands, black', family: 'v7750',
      bores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      style: 'baton', color: '#1d2126', chronoColor: '#e6e9ec',
      len: { h: 9.6, m: 13.4, s: 13.2 },
      price: 44.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20 · black finish'
    },
    {
      id: 'h_7750_leaf', name: '7750 hands, blued leaf', family: 'v7750',
      bores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      style: 'leaf', color: '#3b5b8c', chronoColor: '#c0392b',
      len: { h: 9.2, m: 13.0, s: 12.8 },
      price: 48.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20 · heat-blued leaf'
    },
    {
      id: 'h_7750_dauphine', name: '7750 hands, dauphine', family: 'v7750',
      bores: { h: 2.00, m: 1.20, s: 0.25, chrono: 0.25, sub: 0.20 },
      style: 'dauphine', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 9.4, m: 13.2, s: 13.0 },
      price: 46.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20 · polished'
    },

    /* ---- VH31: 1.20/0.70/0.17, three hands, no date and no subdial ---- */
    {
      id: 'h_vh31_dauphine', name: 'VH31 dauphine hands', family: 'vh31',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'dauphine', color: '#e2e7ec', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 18.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.17 · VH31 seconds pinion · polished'
    },
    {
      id: 'h_vh31_leaf', name: 'VH31 leaf hands, blued', family: 'vh31',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'leaf', color: '#3b5b8c', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 24.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.17 · VH31 seconds pinion · heat-blued leaf'
    },
    {
      id: 'h_vh31_pencil', name: 'VH31 pencil hands, white', family: 'vh31',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'pencil', color: '#f2f4f6', len: { h: 8.2, m: 11.4, s: 11.2 },
      price: 16.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.17 · VH31 seconds pinion · white paint'
    },
    {
      id: 'h_vh31_black', name: 'VH31 baton hands, black', family: 'vh31',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'baton', color: '#1d2126', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 15.00, supplier: 'AliExpress', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.17 · VH31 seconds pinion · black finish'
    },

    /* ---- Ronda 515: 1.20/0.70/0.20, and the 0.20 GMT pinion on the 515.24H ---- */
    {
      id: 'h_ronda_dauphine', name: 'Ronda dauphine hands', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20 },
      style: 'dauphine', color: '#e2e7ec', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 21.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.20 · Ronda seconds pinion · polished'
    },
    {
      id: 'h_ronda_gilt', name: 'Ronda baton hands, gilt', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20 },
      style: 'baton', color: '#d8b46a', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 23.00, supplier: 'Namoki Mods', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.20 · Ronda seconds pinion · gilt finish'
    },
    {
      id: 'h_ronda_leaf', name: 'Ronda leaf hands, blued', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20 },
      style: 'leaf', color: '#3b5b8c', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 27.00, supplier: 'Cousins UK', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.20 · Ronda seconds pinion · heat-blued leaf'
    },
    {
      id: 'h_ronda_gmt_dauphine', name: 'Ronda GMT dauphine set', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'dauphine', color: '#dfe4e9', gmtColor: '#c0392b',
      len: { h: 8.0, m: 11.2, s: 11.0, gmt: 10.2 },
      price: 28.00, supplier: 'Esslinger', checked: '2026-12-10',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · red centre hand'
    },
    {
      id: 'h_tandorio_cocktail', name: 'Cocktail hands, blue', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'baton', color: '#30508a', len: { h: 8.5, m: 12.5, s: 12.5 },
      price: 6.09, supplier: 'Tandorio', checked: '2026-12-25',
      spec: 'Bores 1.50/0.90/0.20 · cocktail, blue · no lume · fits NH35 / 36 / 38'
    },

    /* ---- Hand sets for the quartz calibres that now have cases and dials ---- */
    {
      id: 'h_vh60', name: 'VH60 baton hands', family: 'vh60',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 14.85, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 1 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 86.252.20S'
    },
    {
      id: 'h_vh61', name: 'VH61 baton hands', family: 'vh61',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 19.30, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 2 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 2 × 86.252.20S'
    },
    {
      id: 'h_vh63', name: 'VH63 baton hands', family: 'vh63',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 23.75, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 3 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 3 × 86.252.20S'
    },
    {
      id: 'h_vh64', name: 'VH64 baton hands', family: 'vh64',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 19.30, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 2 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 2 × 86.252.20S'
    },
    {
      id: 'h_vh65', name: 'VH65 baton hands', family: 'vh65',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 14.85, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 1 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 86.252.20S'
    },
    {
      id: 'h_vh68', name: 'VH68 baton hands', family: 'vh68',
      bores: { h: 1.20, m: 0.70, s: 0.17, sub: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 23.75, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · 3 × 0.20 subdial 3 mm · Esslinger 86.322.25 + 86.671.9A.9 + 3 × 86.252.20S'
    },
    {
      id: 'h_sp28', name: 'SP28 baton hands', family: 'sp28',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 12.0, s: 12.0 },
      price: 2.90, supplier: 'Cousins UK', checked: '2026-12-26',
      spec: '12/8 mm pair · 12 mm seconds · bores 1.20/0.70/0.17 · Cousins H62211 pair + H20788 pack of 3'
    },
    {
      id: 'h_m6s21', name: 'Miyota 6S21 chrono hands', family: 'miyota6s21',
      bores: { h: 1.20, m: 0.70, s: 0.26, chrono: 0.17, sub: 0.26 },
      style: 'baton', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 10.5, m: 15.5, s: 14.0 },
      price: 19.30, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '15.5/10.5 mm pair · red 14 mm chrono · 2 × 0.26 subdial 4 mm · Esslinger 86.585.9 + 86.6020.1.5 + 2 × 86.6015.5S'
    },
    {
      id: 'h_m6s10', name: 'Miyota 6S10 chrono hands', family: 'miyota6s10',
      bores: { h: 1.20, m: 0.70, s: 0.26, chrono: 0.17, sub: 0.26 },
      style: 'baton', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 10.5, m: 15.5, s: 14.0 },
      price: 23.75, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '15.5/10.5 mm pair · red 14 mm chrono · 3 × 0.26 subdial 4 mm · Esslinger 86.585.9 + 86.6020.1.5 + 3 × 86.6015.5S'
    },
    {
      id: 'h_1f21', name: '1F21 slim baton hands', family: '1f21',
      bores: { h: 0.90, m: 0.45, s: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 5.0, m: 8.0, s: 9.0 },
      price: 10.40, supplier: 'Esslinger', checked: '2026-12-26',
      spec: '8/5 mm pair · 9 mm seconds · bores 0.90/0.45/0.20 · Esslinger 86.322.10 + 86.730.9'
    },

    /* ---- Hand sets for the Miyota 9075 GMT, 2115 and 2035 ---- */
    {
      id: 'h_9075_gmt_baton', name: 'Miyota 9075 GMT baton hands', family: 'miyota9075',
      bores: { h: 1.52, m: 1.00, s: 0.17, gmt: 2.00 },
      style: 'baton', color: '#dfe4e9', gmtColor: '#c0392b',
      len: { h: 8.0, m: 11.6, s: 11.4, gmt: 10.6 },
      price: 36.00, supplier: 'Namoki Mods', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 + 2.00 GMT · lume'
    },
    {
      id: 'h_9075_gmt_dauphine', name: 'Miyota 9075 GMT dauphine hands', family: 'miyota9075',
      bores: { h: 1.52, m: 1.00, s: 0.17, gmt: 2.00 },
      style: 'dauphine', color: '#e2e7ec', gmtColor: '#c0392b',
      len: { h: 8.0, m: 11.6, s: 11.4, gmt: 10.6 },
      price: 39.00, supplier: 'Esslinger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 + 2.00 GMT · polished · red GMT hand'
    },
    {
      id: 'h_2115_baton', name: 'Miyota 2115 baton hands', family: 'miyota2115',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 14.50, supplier: 'Esslinger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.17 · lume'
    },
    {
      id: 'h_2115_dauphine', name: 'Miyota 2115 dauphine hands', family: 'miyota2115',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'dauphine', color: '#e2e7ec', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 16.00, supplier: 'Cousins UK', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.17 · polished'
    },
    {
      id: 'h_2035_baton', name: 'Miyota 2035 baton hands', family: 'miyota2035',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      /* GESMART P1-H3-C36 photo (gewatchparts.com): a two-tone set with a steel hour hand,
       * black minute hand and steel seconds hand; listing lengths H/M/S 10/13/13 mm. Each
       * open ring base shows the dial through the bore: hour ring 2.34 mm with a 1.46 mm
       * bore, minute ring 1.90 mm with a 0.80 mm bore; the wide white lume windows have
       * eased corners; the seconds needle has an open ring hub 1.34 mm across with a
       * 0.44 mm bore and a flat 3.3 mm tail. */
      style: 'baton', color: '#d2d3cb', minuteColor: '#1d2126', lume: '#e8edf0',
      len: { h: 10.0, m: 13.0, s: 13.0 },
      batonRing: {
        h: { ringR: 1.17, holeR: 0.73, ringOutline: true, tip: 10.0, tipR: 0.10,
          tail: { len: 2.96, w: 1.36 },
          blade: [[0.75, 0.68], [9.80, 0.68]],
          lume: { w: 0.74, from: 4.69, to: 8.88, rx: 0.18 } },
        m: { ringR: 0.95, holeR: 0.40, ringOutline: true, tip: 13.0, tipR: 0.10,
          tail: { len: 3.61, w: 1.32 },
          blade: [[0.45, 0.66], [12.80, 0.66]],
          lume: { w: 0.74, from: 6.70, to: 12.55, rx: 0.18 } }
      },
      batonSec: { hubW: 0.18, tipW: 0.09, tail: 3.30, tailW: 0.52, ringR: 0.67, holeR: 0.22 },
      price: 11.50, supplier: 'GESMART', checked: '2027-01-02',
      spec: 'Bores 1.20/0.70/0.17 · steel hour/seconds, black minute · lume · 10/13/13 mm'
    },
    {
      id: 'h_2035_pencil', name: 'Miyota 2035 pencil hands', family: 'miyota2035',
      bores: { h: 1.20, m: 0.70, s: 0.17 },
      style: 'pencil', color: '#f2f4f6', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 10.00, supplier: 'AliExpress', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.17 · white paint'
    },

    /* ---- Bliger hands, checked 2026-12-29. Bores come from the calibre the listing names;
     * lengths follow the listing's figures, hour then minute then seconds. One row per
     * colourway the shop shows; a set with a coloured seconds hand names it in `secondColor`
     * and a GMT or chrono hand names its accent in `gmtColor` / `chronoColor`. ---- */
    {
      id: 'h_bliger_8215_baton', name: 'Bliger 8215 baton hands, lume', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#d7dce2', lume: '#b9bdb9', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_blue', name: 'Bliger 8215 baton hands, blue seconds', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#dfe4e9', secondColor: '#41a8c0', lume: '#b9bdb9', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · silver hands, blue seconds · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_red', name: 'Bliger 8215 baton hands, red seconds', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#dfe4e9', secondColor: '#c86a69', lume: '#b9bdb9', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · silver hands, red seconds · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_green', name: 'Bliger 8215 baton hands, green seconds', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#dfe4e9', secondColor: '#43ac8e', lume: '#b9bdb9', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · silver hands, green seconds · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_lime', name: 'Bliger 8215 baton hands, lime seconds', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#dfe4e9', lume: '#b0b458', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · silver hands, lime seconds · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_rose', name: 'Bliger 8215 baton hands, rose seconds', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#e8d7c9', lume: '#b9bdb9', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · silver hands, rose seconds · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_gold', name: 'Bliger 8215 baton hands, gold', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#e3e1aa', lume: '#bfbca6', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · gold finish · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_8215_baton_black', name: 'Bliger 8215 baton hands, black', family: 'miyota8215',
      bores: { h: 1.52, m: 1.00, s: 0.17 },
      style: 'blg-8215', color: '#363b42', lume: '#b6bcc4', len: { h: 7.8, m: 12.2, s: 12.1 },
      price: 5.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.52/1.00/0.17 · black finish · lume · listing also names NH35/NH36 — confirm bore'
    },
    {
      id: 'h_bliger_nh35_snow', name: 'Bliger NH35 snowflake hands, lume', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-snow', color: '#dfe4e9', lume: '#c6b88f', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · silver finish · lume · for 28.5–29 mm dials'
    },
    {
      id: 'h_bliger_nh35_snow_gold', name: 'Bliger NH35 snowflake hands, gold', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-snow', color: '#e9e7c7', lume: '#b5bab6', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · gold finish · lume · for 28.5–29 mm dials'
    },
    {
      id: 'h_bliger_nh35_snow_rose', name: 'Bliger NH35 snowflake hands, rose gold', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-snow', color: '#ede4db', lume: '#b4b8b7', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · rose-gold finish · lume · for 28.5–29 mm dials'
    },
    {
      id: 'h_bliger_nh35_snow_black', name: 'Bliger NH35 snowflake hands, black', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-snow', color: '#2f343c', lume: '#d6dbe3', len: { h: 8.2, m: 12.0, s: 11.8 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · black finish · lume · for 28.5–29 mm dials'
    },
    {
      id: 'h_bliger_nh35_baton', name: 'Bliger NH35 baton hands, gilt', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-lancet', color: '#e1c8aa', len: { h: 8.0, m: 12.5, s: 13.2 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · gilt finish · no lume'
    },
    {
      id: 'h_bliger_nh35_baton_rose', name: 'Bliger NH35 baton hands, rose gold', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-lancet', color: '#d8a089', len: { h: 8.0, m: 12.5, s: 12.0 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · rose-gold finish · lume'
    },
    {
      id: 'h_bliger_nh35_baton_silver', name: 'Bliger NH35 baton hands, silver', family: 'nh35',
      bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'blg-lancet', color: '#dde0de', len: { h: 8.0, m: 12.5, s: 13.2 },
      price: 7.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90/0.20 · silver finish · no lume'
    },
    {
      id: 'h_bliger_nh34_snow', name: 'Bliger NH34 snowflake GMT hands', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#d8b46a',
      len: { h: 8.2, m: 12.0, s: 11.8, gmt: 11.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · silver hands, gold GMT hand · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_orange', name: 'Bliger NH34 snowflake GMT hands, orange GMT', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#b26c40', lume: '#dbd7c4',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · silver hands with orange base rings, orange GMT hand · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_blue', name: 'Bliger NH34 snowflake GMT hands, blue GMT', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#243651', gmtRing: '#0e0d08', lume: '#d3d3ca',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · silver hands with blue base rings, blue GMT hand with black ring · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_green', name: 'Bliger NH34 snowflake GMT hands, green GMT', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#2b3c28', ringColor: '#2c2822', gmtRing: '#24221a', lume: '#e1d8cc',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · silver hands with black base rings, dark green GMT hand with black ring · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_red', name: 'Bliger NH34 snowflake GMT hands, red GMT', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#5e3330', ringColor: '#2e2a27', gmtRing: '#221d18', lume: '#e5ded5',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · silver hands with black base rings, dark red GMT hand with black ring · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_silver', name: 'Bliger NH34 snowflake GMT hands, all silver', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#dfe4e9', gmtColor: '#dfe4e9', lume: '#dfd6cb',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · all-silver finish · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_gold', name: 'Bliger NH34 snowflake GMT hands, gold', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#f0e1b2', gmtColor: '#f0e1b2', lume: '#dfd4c1',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · gold finish · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_rose', name: 'Bliger NH34 snowflake GMT hands, rose gold', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#ecc9a8', gmtColor: '#ecc9a8', lume: '#dad1c0',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · rose-gold finish · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_bronze', name: 'Bliger NH34 snowflake GMT hands, bronze', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#9a8f78', gmtColor: '#9a8f78', lume: '#ddd6cd',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · bronze finish · lume · four hands'
    },
    {
      id: 'h_bliger_nh34_snow_black', name: 'Bliger NH34 snowflake GMT hands, black', family: 'nh34',
      bores: { h: 1.50, m: 0.88, s: 0.20, gmt: 2.20 },
      style: 'blg-snow', color: '#3f3d38', gmtColor: '#3f3d38', lume: '#d6d4cf',
      len: { h: 8.2, m: 12.0, s: 12.3, gmt: 13.3 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · black finish · lume · four hands'
    },
    {
      id: 'h_bliger_ronda_gmt', name: 'Bliger Ronda GMT hands, four hands', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#f0f3f5', gmtColor: '#401822',
      len: { h: 8.3, m: 12.8, s: 13.6, gmt: 14.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · silver hands, red GMT hand · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_blue', name: 'Bliger Ronda GMT hands, blue GMT', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d7dce2', gmtColor: '#2f6fb0',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · silver hands, blue GMT hand · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_green', name: 'Bliger Ronda GMT hands, green GMT', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d7dce2', gmtColor: '#2d7a4f',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · silver hands, green GMT hand · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_purple', name: 'Bliger Ronda GMT hands, purple GMT', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d7dce2', gmtColor: '#6b3fa0',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · silver hands, purple GMT hand · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_orange', name: 'Bliger Ronda GMT hands, orange GMT', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d7dce2', gmtColor: '#e2731f',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · silver hands, orange GMT hand · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_gold', name: 'Bliger Ronda GMT hands, gold', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d8b46a', gmtColor: '#d8b46a',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · gold finish · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_rose', name: 'Bliger Ronda GMT hands, rose gold', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#d8a089', gmtColor: '#d8a089',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · rose-gold finish · green lume'
    },
    {
      id: 'h_bliger_ronda_gmt_black', name: 'Bliger Ronda GMT hands, black/orange', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'blg-ronda', color: '#2a2c30', gmtColor: '#e2731f',
      len: { h: 8.0, m: 12.5, s: 12.0, gmt: 13.0 },
      price: 15.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · black hands, orange GMT hand · green lume'
    },
    {
      id: 'h_bliger_vk63_chrono', name: 'Bliger VK63 chrono hands, silver/orange', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', subHandColor: 'chrono', subStyle: 'paddle', color: '#dfe4e9', chronoColor: '#e2731f',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · six hands · silver hands, orange centre · green lume'
    },
    {
      id: 'h_bliger_vk63_chrono_red', name: 'Bliger VK63 chrono hands, silver/red', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', subHandColor: 'chrono', subStyle: 'paddle', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · six hands · silver hands, red centre · green lume'
    },
    {
      id: 'h_bliger_vk63_chrono_gold', name: 'Bliger VK63 chrono hands, silver/gold', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', subHandColor: 'chrono', subStyle: 'paddle', color: '#dfe4e9', chronoColor: '#d8b46a',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · six hands · silver hands, gold centre · green lume'
    },
    {
      id: 'h_bliger_vk63_chrono_silver', name: 'Bliger VK63 chrono hands, silver, red lollipop', family: 'vk63',
      bores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      style: 'blg-chrono', subHandColor: 'base', subStyle: 'paddle', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 8.3, m: 12.8, s: 12.1 },
      chronoBaton: {
        h: { slots: true, baseW: 1.18, tipW: 0.88, bevel: 0.75, tail: 2.80, tailW: 1.00, slotFill: '#423a30',
          slots: [{ from: 0.95, to: 4.55, w: 0.28 }, { from: 7.20, to: 8.02, w: 0.26 }] },
        m: { slots: true, baseW: 1.26, tipW: 0.88, bevel: 0.95, tail: 2.80, tailW: 1.04, slotFill: '#423a30',
          slots: [{ from: 0.70, to: 4.35, w: 0.28 }, { from: 10.75, to: 12.05, w: 0.26 }] }
      },
      chronoLollipop: {
        disc: '#e9e7dc', r: 0.88, cy: 8.40, shaftW: 0.34, tipW: 0.42, tailW: 0.72, tailLen: 5.25,
        hubR: 0.58, hubW: 0.18, hubOpacity: 0.6
      },
      subGeo: {
        len: 3.69, bladeW: 0.70, bladeTo: 1.14, neckW: 0.28, hubR: 0.50, holeR: 0.17,
        lume: { w: 0.30, from: 1.34, to: 3.36 }
      },
      price: 12.00, supplier: 'Bliger', checked: '2027-01-02',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · six hands · silver hands, pale lollipop, red tip and hub · green lume · 8.3/12.8/12.1 mm'
    },
    {
      id: 'h_bliger_vk64_snow', name: 'Bliger VK64 snowflake hands, red centre', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'blg-vk64', subHandColor: 'base', subStyle: 'pin', color: '#dfe4e9', chronoColor: '#c0392b',
      len: { h: 8.0, m: 12.2, s: 12.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · silver hands, red centre · green lume'
    },
    {
      id: 'h_bliger_vk64_snow_green', name: 'Bliger VK64 snowflake hands, green centre', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'blg-vk64', subHandColor: 'base', subStyle: 'pin', color: '#dfe4e9', chronoColor: '#2d7a4f',
      len: { h: 8.0, m: 12.2, s: 12.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · silver hands, green centre · green lume'
    },
    {
      id: 'h_bliger_vk64_snow_gold', name: 'Bliger VK64 snowflake hands, gold', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'blg-vk64', subHandColor: 'base', subStyle: 'pin', color: '#d8b46a', chronoColor: '#c0392b',
      len: { h: 8.0, m: 12.2, s: 12.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · gold hands, red centre · green lume'
    },
    {
      id: 'h_bliger_vk64_snow_black', name: 'Bliger VK64 snowflake hands, black', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'blg-vk64', subHandColor: 'base', subStyle: 'pin', color: '#2a2c30', chronoColor: '#dfe4e9',
      len: { h: 8.0, m: 12.2, s: 12.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · black hands, silver centre · green lume'
    },
    {
      id: 'h_bliger_vk64_snow_silver', name: 'Bliger VK64 snowflake hands, all silver', family: 'vk64',
      bores: { h: 1.50, m: 0.90, chrono: 0.20, sub: 0.32 },
      style: 'blg-vk64', subHandColor: 'base', subStyle: 'pin', color: '#dfe4e9', chronoColor: '#dfe4e9',
      len: { h: 8.0, m: 12.2, s: 12.0 },
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Bores 1.50/0.90 · chrono 0.20 · subdial 0.32 · five hands · all-silver finish · green lume'
    }
  ],

  bezels: [
    {
      id: 'b_dive_black', name: 'Dive insert, black', outer: 38.0, opening: 30.6, profile: 'slope', material: 'ceramic', scale: 'dive',
      face: '#0b0e12', accent: '#aeb3b7',
      price: 19.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · 60-minute dive scale'
    },
    {
      id: 'b_dive_navy', name: 'Dive insert, navy', outer: 38.0, opening: 31.5, profile: 'flat', material: 'aluminium', scale: 'dive',
      face: '#26558f', accent: '#e8ebe6',
      price: 21.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · 60-minute dive scale'
    },
    {
      id: 'b_bronze', name: 'Bronze-tone dive insert', outer: 38.0, opening: 31.5, profile: 'flat', material: 'aluminium', scale: 'dive',
      face: '#4a3d3c', accent: '#d2c0b8', lume: '#dde0de',
      price: 27.00, supplier: 'Namoki Mods',
      spec: 'Ø38.0 · cream print'
    },
    {
      id: 'b_coin', name: 'Coin-edge steel bezel', outer: 38.0, profile: 'flat', material: 'steel', scale: 'none',
      face: '#aeb6bf', accent: '#2b323a', coin: true,
      price: 34.00, supplier: 'Esslinger',
      spec: 'Ø38.0 · plain steel, no insert'
    },
    {
      id: 'b_gmt_coke', name: 'GMT insert, Coke', outer: 38.0, opening: 31.5, profile: 'flat', material: 'ceramic', scale: 'gmt',
      face: '#0b0e12', face2: '#7a1f1c', accent: '#f0f2f4',
      price: 32.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · 24 h · black / red halves'
    },
    {
      id: 'b_gmt_batman', name: 'GMT insert, Batman', outer: 38.0, opening: 31.5, profile: 'flat', material: 'ceramic', scale: 'gmt',
      face: '#1854b0', face2: '#17191c', accent: '#f0f2f5', lume: '#dfe4e8',
      gmtDots: true, gmtBold: true, gmtTriLume: true, pip: false, gmtSheen: true,
      price: 34.00, supplier: 'Namoki Mods',
      spec: 'Ø38.0 · 24 h · black top / blue bottom halves · dot markers · lume triangle'
    },
    {
      id: 'b_tach_steel', name: 'Tachymeter bezel, steel', outer: 38.0, opening: 31.5, profile: 'flat', material: 'steel', scale: 'tach',
      face: '#c7ced6', accent: '#22262b',
      price: 29.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · tachymeter · stainless'
    },
    {
      id: 'b_tach_black', name: 'Tachymeter bezel, ceramic', outer: 38.0, opening: 31.5, profile: 'flat', material: 'ceramic', scale: 'tach',
      face: '#11151a', accent: '#e8ebe6',
      price: 26.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · tachymeter · ceramic'
    },
    {
      id: 'b_wm_skx_flat_black', name: 'SKX007 insert, flat black ceramic', outer: 38.0, opening: 31.5, profile: 'flat', material: 'ceramic', scale: 'dive',
      face: '#0b0e12', accent: '#f0f2f4', pip: true,
      price: 29.99, supplier: 'Watch-Modz', checked: '2026-12-25',
      spec: 'Ø38.0 · opening 31.5 · flat · 60-minute dive scale · lume pip'
    },
    {
      id: 'b_wm_hydro_slope_black', name: 'HydroConquest insert, sloped black ceramic', outer: 38.0, opening: 30.6, profile: 'slope', material: 'ceramic', scale: 'hydro',
      face: '#0b0e12', accent: '#f0f2f4',
      price: 29.99, supplier: 'Watch-Modz', checked: '2026-12-25',
      spec: 'Ø38.0 · opening 30.6 · sloped · 60-minute dive scale'
    },
    {
      id: 'b_bliger_dive_blue', name: 'Bliger dive insert, blue ceramic', outer: 38.0, opening: 30.5, profile: 'slope', material: 'ceramic', scale: 'dive',
      face: '#17325e', accent: '#e8f0e6',
      price: 20.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø38.0 · opening 30.5 · sloped ceramic · 60-minute dive scale · lume pip'
    },
    {
      id: 'b_bliger_dive_black', name: 'Bliger dive insert, black ceramic', outer: 38.0, opening: 30.5, profile: 'slope', material: 'ceramic', scale: 'dive',
      face: '#0b0d10', accent: '#e8f0e6',
      price: 20.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø38.0 · opening 30.5 · sloped ceramic · 60-minute dive scale · lume pip'
    },
    {
      id: 'b_bliger_gmt_black', name: 'Bliger GMT insert, black ceramic', outer: 38.0, opening: 30.5, profile: 'flat', material: 'ceramic', scale: 'gmtcity',
      face: '#0b0e12', face2: '#0b0e12', accent: '#eef2f6',
      numInk: '#eef2f6',
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø38.0 · opening 30.5 · flat ceramic · 24 h world-time city scale · black'
    },
    {
      id: 'b_bliger_gmt_red', name: 'Bliger GMT insert, red ceramic', outer: 38.0, opening: 30.5, profile: 'flat', material: 'ceramic', scale: 'gmtcity',
      face: '#8e2328', face2: '#8e2328', accent: '#f0f2f4',
      numInk: '#f0f2f4',
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø38.0 · opening 30.5 · flat ceramic · 24 h world-time city scale · red'
    },
    {
      id: 'b_bliger_gmt_blue', name: 'Bliger GMT insert, blue ceramic', outer: 38.0, opening: 30.5, profile: 'flat', material: 'ceramic', scale: 'gmtcity',
      face: '#1d2f7a', face2: '#1d2f7a', accent: '#f0f2f4',
      numInk: '#f0f2f4',
      price: 12.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: 'Ø38.0 · opening 30.5 · flat ceramic · 24 h world-time city scale · blue'
    }
  ],

  /* Chapter rings, sold by the case family they press into: the outside meets the crystal
   * seat and the inside sets how much dial shows. Sizes from the SKX/SRP/SRPE families. */
  chapters: [
    {
      id: 'ch_31_min', name: 'Minute-track chapter ring, 31.5', od: 31.5, inner: 28.2, scale: 'minutes', face: '#20262c',
      ink: '#dfe4e8', price: 18.00, supplier: 'AliExpress',
      spec: 'Ø31.5 / 29.7 · printed minute track'
    },
    {
      id: 'ch_31_lume', name: 'Lumed minute ring, 31.5', od: 31.5, inner: 29.7, scale: 'minutes', face: 'url(#finishBrushed)', lumed: true,
      ink: '#e8ebe6', price: 24.00, supplier: 'Namoki Mods',
      lumeStyle: 'circle',
      spec: 'Ø31.5 / 29.7 · C3 pips at every five minutes'
    },
    {
      id: 'ch_31_0560', name: '05–60 chapter ring, 31.5', od: 31.5, inner: 28.2, scale: '0560', face: '#20262c',
      ink: '#e8ebe6', price: 21.00, supplier: 'AliExpress',
      spec: 'Ø31.5 / 29.6 · 05–60 numerals'
    },
    {
      id: 'ch_30_min', name: 'Minute-track chapter ring, 30.0', od: 30.0, inner: 27.9, scale: 'minutes', face: '#20262c',
      ink: '#dfe4e8', price: 16.00, supplier: 'Cousins UK',
      spec: 'Ø30.0 / 28.3 · printed minute track'
    },
    {
      id: 'ch_30_plain', name: 'Plain steel chapter ring, 30.0', od: 30.0, inner: 27.8, scale: 'plain',
      price: 14.00, supplier: 'Esslinger',
      spec: 'Ø30.0 / 28.2 · polished, no print'
    },
    {
      id: 'ch_305_min', name: 'Minute-track chapter ring, 30.5', od: 30.5, inner: 28.2, scale: 'minutes', face: '#242a30',
      ink: '#e2e7ea', price: 18.00, supplier: 'Namoki Mods',
      spec: 'Ø30.5 / 28.8 · angled, printed track'
    },
    {
      id: 'ch_306_min', name: 'Minute-track chapter ring, 30.6', od: 30.6, inner: 28.3, scale: 'minutes', face: '#242a30',
      ink: '#e2e7ea', price: 19.00, supplier: 'AliExpress',
      spec: 'Ø30.6 / 29.0 · printed track'
    },
    {
      id: 'ch_33_24h', name: '24-hour chapter ring, 33.0', od: 33.0, inner: 31.2, scale: '24h', face: '#07090c',
      ink: '#f5f7fa', price: 26.00, supplier: 'Namoki Mods',
      spec: 'Ø33.0 / 31.2 · 24 h numerals, two-tone'
    },
    {
      id: 'ch_284_slim', name: 'Slim chapter ring, 28.4 (SKX013)', od: 28.4, inner: 25.6, scale: 'minutes', face: '#20262c',
      ink: '#dfe4e8', price: 22.00, supplier: 'Cousins UK',
      spec: 'Ø28.4 / 25.6 · slim ring, more dial shows'
    },
    {
      id: 'ch_20_min', name: 'Minute-track chapter ring, 20.0', od: 20.0, inner: 17.3, scale: 'minutes', face: '#20262c',
      ink: '#dfe4e8', price: 12.00, supplier: 'AliExpress',
      spec: 'Ø20.0 / 17.3 · printed minute track'
    },
    {
      id: 'ch_33_plain', name: 'Plain chapter ring, 33.0', od: 33.0, inner: 32.0, scale: 'plain',
      price: 15.00, supplier: 'AliExpress',
      spec: 'Ø33.0 / 32.0 · open ring for the Miyota chrono dial'
    }
  ],

  crystals: [
    {
      id: 'x_sapph_flat', name: 'Flat sapphire, Ø31.5', dia: 31.5, style: 'flat', t: 1.2,
      price: 29.00, supplier: 'AliExpress',
      spec: 'Ø31.5 × 1.2 mm · flat'
    },
    {
      id: 'x_sapph_dome', name: 'Domed sapphire, Ø31.5', dia: 31.5, style: 'domed', t: 2.0,
      price: 42.00, supplier: 'Namoki Mods',
      spec: 'Ø31.5 × 2.0 mm · domed'
    },
    {
      id: 'x_sapph_30', name: 'Domed sapphire, Ø30.0', dia: 30.0, style: 'domed', t: 1.8,
      price: 38.00, supplier: 'Namoki Mods',
      spec: 'Ø30.0 × 1.8 mm · domed'
    },
    {
      id: 'x_sapph_flat30', name: 'Flat sapphire, Ø30.0', dia: 30.0, style: 'flat', t: 1.2,
      price: 24.00, supplier: 'Cousins UK',
      spec: 'Ø30.0 × 1.2 mm · flat'
    },
    {
      id: 'x_sapph_305', name: 'Flat sapphire, Ø30.5', dia: 30.5, style: 'flat', t: 1.2,
      price: 26.00, supplier: 'AliExpress',
      spec: 'Ø30.5 × 1.2 mm · flat'
    },
    {
      id: 'x_sapph_306', name: 'Flat sapphire, Ø30.6', dia: 30.6, style: 'flat', t: 1.5,
      price: 27.00, supplier: 'Cousins UK',
      spec: 'Ø30.6 × 1.5 mm · flat'
    },
    {
      id: 'x_sapph_sq31', name: 'Square sapphire, 31.0', dia: 31.0, style: 'flat', t: 1.4, shape: 'square',
      price: 44.00, supplier: 'Namoki Mods',
      spec: '31.0 mm square × 1.4 mm · flat'
    },
    {
      id: 'x_sapph_box33', name: 'Box sapphire, Ø33.0', dia: 33.0, style: 'box', t: 2.4,
      price: 48.00, supplier: 'Esslinger',
      spec: 'Ø33.0 × 2.4 mm · box'
    },
    {
      id: 'x_mineral30', name: 'Mineral glass, Ø30.0', dia: 30.0, style: 'mineral', t: 1.0,
      price: 11.00, supplier: 'AliExpress',
      spec: 'Ø30.0 × 1.0 mm · mineral'
    },
    {
      id: 'x_mineral20', name: 'Mineral glass, Ø20.0', dia: 20.0, style: 'mineral', t: 1.0,
      price: 1.65, supplier: 'Esslinger', checked: '2026-12-26',
      spec: 'Ø20.0 × 1.0 mm · flat round mineral'
    }
  ],

  crowns: [
    {
      id: 'w_sii_dt', name: 'Signed crown, tap 10', thread: 'sii-dt', dia: 6.0, fitting: 'screw', shape: 'coin',
      price: 9.00, supplier: 'AliExpress',
      spec: 'Seiko tap-10 tube · 6.0 mm · coin edge'
    },
    {
      id: 'w_sii_plain', name: 'Plain crown, tap 10', thread: 'sii-dt', dia: 5.5, fitting: 'push', shape: 'knurled',
      price: 7.00, supplier: 'Cousins UK',
      spec: 'Seiko tap-10 tube · 5.5 mm · knurled'
    },
    {
      id: 'w_sii_4mm', name: 'Seiko 40M0 crown, 4 mm', thread: 'sii-dt', dia: 4.0, fitting: 'push', shape: 'knurled',
      price: 5.95, supplier: 'Cousins UK',
      spec: 'Seiko 40M0CNA6 / 40M0CNK1 · 4.0 mm · 1F21-0050 crown'
    },
    {
      id: 'w_big_8mm', name: 'Oversize crown, 8 mm', thread: 'sii-dt', dia: 8.0, fitting: 'push', shape: 'onion',
      price: 26.00, supplier: 'Namoki Mods',
      spec: 'Seiko tap-10 tube · 8.0 mm · onion · for cases without guards'
    },
    {
      id: 'w_miyota', name: 'Slim crown, Miyota thread', thread: 'miyota-std', dia: 5.0, fitting: 'push', shape: 'diamond',
      price: 12.00, supplier: 'Namoki Mods',
      spec: 'Miyota tube · 5.0 mm · diamond'
    },
    {
      id: 'w_coin_65', name: 'Coin-edge crown, tap 10', thread: 'sii-dt', dia: 6.5, fitting: 'screw', shape: 'coin',
      price: 18.00, supplier: 'Namoki Mods',
      spec: 'Seiko tap-10 tube · 6.5 mm · coin edge'
    },
    {
      id: 'w_onion_65', name: 'Onion crown, tap 10', thread: 'sii-dt', dia: 6.5, fitting: 'screw', shape: 'onion',
      price: 22.00, supplier: 'Namoki Mods',
      spec: 'Seiko tap-10 tube · 6.5 mm · onion'
    },
    {
      id: 'w_diamond_6', name: 'Diamond crown, tap 10', thread: 'sii-dt', dia: 6.0, fitting: 'screw', shape: 'diamond',
      price: 20.00, supplier: 'Cousins UK',
      spec: 'Seiko tap-10 tube · 6.0 mm · diamond'
    }
  ],

  straps: [
    {
      id: 's_bracelet', name: 'Oyster-style bracelet, 20', lugWidth: 20, buckleWidth: 18, thickness: 3.2, quickRelease: false, type: 'bracelet',
      weave: 'oyster',
      color: '#c3cad2',
      price: 39.00, supplier: 'AliExpress',
      spec: '20 mm · solid links · brushed'
    },
    {
      id: 's_leather_black', name: 'Black calf leather, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.4, quickRelease: false, type: 'leather', look: 'leather',
      color: '#1c1e21',
      price: 28.00, supplier: 'Cousins UK',
      spec: '20 mm · 18 mm buckle · stitched'
    },
    {
      id: 's_leather_brown', name: 'Vintage brown leather, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.6, quickRelease: false, type: 'leather', look: 'leather',
      color: '#5b3a25',
      price: 26.00, supplier: 'AliExpress',
      spec: '20 mm · 18 mm buckle · stitched'
    },
    {
      id: 's_nato', name: 'Olive NATO, 20', lugWidth: 20, buckleWidth: 20, thickness: 1.4, quickRelease: false, type: 'nato', look: 'nato',
      color: '#5c6247',
      price: 14.00, supplier: 'AliExpress',
      spec: '20 mm · nylon · brushed hardware'
    },
    {
      id: 's_canvas_khaki', name: 'Khaki canvas strap, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.0, quickRelease: false, type: 'canvas', look: 'canvas',
      color: '#635a44',
      price: 24.00, supplier: 'Cousins UK',
      spec: '20 mm · two-piece canvas · stitched'
    },
    {
      id: 's_nato_grey', name: 'Grey NATO, 20', lugWidth: 20, buckleWidth: 20, thickness: 1.2, quickRelease: false, type: 'nato', look: 'nato',
      color: '#6d7378',
      price: 15.00, supplier: 'AliExpress',
      spec: '20 mm · nylon · brushed hardware'
    },
    {
      id: 's_rubber', name: 'Black FKM rubber, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.8, quickRelease: true, type: 'rubber', look: 'rubber',
      color: '#232629',
      price: 22.00, supplier: 'Namoki Mods',
      spec: '20 mm · FKM · quick release'
    },
    {
      id: 's_leather_22', name: 'Brown pilot leather, 22', lugWidth: 22, buckleWidth: 20, thickness: 2.8, quickRelease: false, type: 'leather', look: 'leather',
      color: '#4a2f1d',
      price: 31.00, supplier: 'Esslinger',
      spec: '22 mm · 20 mm buckle · stitched'
    },
    {
      id: 's_leather_18', name: 'Black slim leather, 18', lugWidth: 18, buckleWidth: 16, thickness: 2.2, quickRelease: false, type: 'leather', look: 'leather',
      color: '#191b1e',
      price: 25.00, supplier: 'Cousins UK',
      spec: '18 mm · 16 mm buckle · stitched'
    },
    {
      id: 's_mesh18', name: 'Milanese mesh, 18', lugWidth: 18, buckleWidth: 18, thickness: 2.6, quickRelease: false, type: 'bracelet',
      weave: 'mesh',
      color: '#c3cad2',
      price: 34.00, supplier: 'Esslinger',
      spec: '18 mm · milanese · adjustable clasp'
    },
    {
      id: 's_nato18_black', name: 'Black NATO, 18', lugWidth: 18, buckleWidth: 18, thickness: 1.2, quickRelease: false, type: 'nato', look: 'nato',
      color: '#22262b',
      price: 13.00, supplier: 'AliExpress',
      spec: '18 mm · nylon · brushed hardware'
    },
    {
      id: 's_suede18', name: 'Grey suede strap, 18', lugWidth: 18, buckleWidth: 16, thickness: 2.0, quickRelease: false, type: 'leather', look: 'suede',
      color: '#908f87',
      price: 36.00, supplier: 'Cousins UK',
      spec: '18 mm · 16 mm buckle · suede lined'
    },
    {
      id: 's_jubilee', name: 'Jubilee bracelet, 20', lugWidth: 20, buckleWidth: 18, thickness: 3.4, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#c3cad2',
      price: 44.00, supplier: 'AliExpress',
      spec: '20 mm · five-link · brushed'
    },
    {
      id: 's_tropic', name: 'Tropic rubber, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.6, quickRelease: true, type: 'rubber', look: 'tropic',
      color: '#1a1d20',
      price: 24.00, supplier: 'Namoki Mods',
      spec: '20 mm · tropic profile · quick release'
    },
    {
      id: 's_perlon', name: 'Perlon weave, 20', lugWidth: 20, buckleWidth: 20, thickness: 1.2, quickRelease: false, type: 'nato', look: 'perlon',
      color: '#626168',
      price: 18.00, supplier: 'Esslinger',
      spec: '20 mm · woven perlon · polished hardware'
    },
    {
      id: 's_leather_tan', name: 'Tan rally leather, 20', lugWidth: 20, buckleWidth: 18, thickness: 3.0, quickRelease: false, type: 'leather', look: 'rally',
      color: '#98724b',
      price: 33.00, supplier: 'Cousins UK',
      spec: '20 mm · 18 mm buckle · perforated'
    },
    {
      id: 's_canvas_grey', name: 'Grey canvas strap, 20', lugWidth: 20, buckleWidth: 18, thickness: 2.0, quickRelease: false, type: 'canvas', look: 'canvas',
      color: '#7b8085',
      price: 26.00, supplier: 'AliExpress',
      spec: '20 mm · two-piece canvas · stitched'
    },
    {
      id: 's_nato_bond', name: 'Bond NATO, 20', lugWidth: 20, buckleWidth: 20, thickness: 1.2, quickRelease: false, type: 'nato', look: 'stripe',
      color: '#1e2125',
      price: 16.00, supplier: 'AliExpress',
      spec: '20 mm · nylon, grey stripe · brushed hardware'
    },
    {
      id: 's_mesh20', name: 'Milanese mesh, 20', lugWidth: 20, buckleWidth: 20, thickness: 2.6, quickRelease: false, type: 'bracelet',
      weave: 'mesh',
      color: '#c3cad2',
      price: 38.00, supplier: 'Esslinger',
      spec: '20 mm · milanese · adjustable clasp'
    },
    {
      id: 's_bracelet22', name: 'Oyster-style bracelet, 22', lugWidth: 22, buckleWidth: 20, thickness: 3.2, quickRelease: false, type: 'bracelet',
      weave: 'oyster',
      color: '#c3cad2',
      price: 42.00, supplier: 'AliExpress',
      spec: '22 mm · solid links · brushed'
    },
    {
      id: 's_rubber22', name: 'Pilot rubber, 22', lugWidth: 22, buckleWidth: 20, thickness: 3.0, quickRelease: true, type: 'rubber', look: 'pilot',
      color: '#232629',
      price: 27.00, supplier: 'Namoki Mods',
      spec: '22 mm · FKM · quick release'
    },
    {
      id: 's_nato22', name: 'Olive NATO, 22', lugWidth: 22, buckleWidth: 22, thickness: 1.4, quickRelease: false, type: 'nato', look: 'nato',
      color: '#636d45',
      price: 17.00, supplier: 'AliExpress',
      spec: '22 mm · nylon · brushed hardware'
    },
    {
      id: 's_leather12', name: 'Black slim leather, 12', lugWidth: 12, buckleWidth: 12, thickness: 2.0, quickRelease: false, type: 'leather', look: 'leather',
      color: '#1c1e21',
      price: 19.95, supplier: 'Watchband-Shop', checked: '2026-12-26',
      spec: '12 mm · 12 mm buckle · 2.0 mm · grained calf'
    },
    {
      id: 's_suede12', name: 'Grey suede strap, 12', lugWidth: 12, buckleWidth: 12, thickness: 2.0, quickRelease: false, type: 'leather', look: 'suede',
      color: '#c7c8a8',
      price: 13.95, supplier: 'SecTime', checked: '2026-12-26',
      spec: '12 mm · 12 mm buckle · 2.0 mm · suede'
    },
    {
      id: 's_bliger_oyster', name: 'Bliger 904L oyster bracelet, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.5, quickRelease: false, type: 'bracelet',
      weave: 'oyster',
      color: '#c3cad2',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.5 mm thick · 904L solid links · 20 cm'
    },
    {
      id: 's_bliger_jubilee', name: 'Bliger two-tone jubilee bracelet, gold centre, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#c3cad2', accent: '#c9a45c',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · silver outer links, gold-tone centre links · screw links'
    },
    {
      id: 's_bliger_jubilee_silver', name: 'Bliger jubilee bracelet, silver, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#c3cad2',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · silver finish · screw links'
    },
    {
      id: 's_bliger_jubilee_gold', name: 'Bliger jubilee bracelet, gold, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#c9a45c',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · gold finish · screw links'
    },
    {
      id: 's_bliger_jubilee_rose', name: 'Bliger jubilee bracelet, rose gold, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#d9a089',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · rose-gold finish · screw links'
    },
    {
      id: 's_bliger_jubilee_black', name: 'Bliger jubilee bracelet, black, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#1b1e22',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · black finish · screw links'
    },
    {
      id: 's_bliger_jubilee_silver_rose', name: 'Bliger two-tone jubilee bracelet, rose centre, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#c3cad2', accent: '#d9a089',
      price: 25.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · silver outer links, rose-gold centre links · screw links'
    },
    {
      id: 's_bliger_bronze', name: 'Bliger bronze-tone bracelet, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'oyster',
      color: '#8f7350',
      price: 35.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · bronze finish · solid oyster links'
    },
    {
      id: 's_bliger_bronze_jubilee', name: 'Bliger bronze-tone jubilee bracelet, 20', lugWidth: 20, buckleWidth: 20, thickness: 3.0, quickRelease: false, type: 'bracelet',
      weave: 'jubilee',
      color: '#8f7350',
      price: 35.00, supplier: 'Bliger', checked: '2026-12-29',
      spec: '20 mm · 20 mm buckle · 3.0 mm thick · 904L · bronze finish · solid jubilee links'
    }
  ],

  tools: [
    { id: 't_handsetter', name: 'Hand-setting tool set', price: 12.00, supplier: 'AliExpress' },
    { id: 't_caseback', name: 'Adjustable caseback wrench', price: 14.00, supplier: 'AliExpress' },
    { id: 't_tweezers', name: 'Fine tweezers (Dumont style)', price: 9.00, supplier: 'AliExpress' },
    { id: 't_holder', name: 'Movement holder', price: 11.00, supplier: 'Cousins UK' },
    { id: 't_rodico', name: 'Rodico cleaning putty', price: 6.00, supplier: 'Cousins UK' },
    { id: 't_blower', name: 'Air blower + loupe', price: 8.00, supplier: 'AliExpress' },
    { id: 't_caspress', name: 'Case press with 12 circular plastic dies', price: 35.00, supplier: 'Allwatchparts' },
    { id: 't_glasspress', name: 'Glass and case-back fitting press, 28 sizes', price: 49.95, supplier: 'Hps1source' },
    { id: 't_presto', name: 'Bergeon Presto #2 hand and cannon pinion puller', price: 122.40, supplier: 'ST Supply' }
  ]
};

/* Ready-made starting points. Each one is a complete, internally consistent build. */
var BUILDS = [
  {
    id: 'diver', name: 'Diver',
    blurb: '40 mm steel, black sunray, dive bezel',
    needs: 'three',
    parts: {
      movement: 'nh35', case: 'c40diver', dial: 'd_black_sun', hands: 'h_baton',
      bezel: 'b_dive_black', crystal: 'x_sapph_dome', crown: 'w_sii_dt', strap: 's_bracelet'
    }
  },
  {
    id: 'dress', name: 'Dress',
    blurb: '36 mm slim, salmon dial, blued leaf hands',
    needs: 'three',
    parts: {
      movement: 'nh38', case: 'c36dress', dial: 'd_salmon', hands: 'h_leaf',
      bezel: null, crystal: 'x_sapph_flat30', crown: 'w_sii_plain', strap: 's_leather_18'
    }
  },
  {
    id: 'field', name: 'Field',
    blurb: '38 mm brushed field case, white khaki field dial, canvas strap',
    needs: 'three',
    parts: {
      movement: 'nh35', case: 'c38field', dial: 'd_field_khaki', hands: 'h_pencil',
      bezel: null, crystal: 'x_sapph_305', crown: 'w_sii_plain', strap: 's_canvas_khaki'
    }
  },
  {
    id: 'gmt', name: 'GMT',
    blurb: '40 mm traveller, 24 h bezel, Coke insert',
    needs: 'gmt',
    parts: {
      movement: 'nh34', case: 'c40gmt', dial: 'd_gmt_black', hands: 'h_gmt_arrow',
      bezel: 'b_gmt_coke', crystal: 'x_sapph_dome', crown: 'w_sii_dt', strap: 's_bracelet'
    }
  },
  {
    id: 'chrono', name: 'Chrono',
    blurb: '40 mm panda chronograph, meca-quartz, plain bezel',
    needs: 'chrono',
    parts: {
      movement: 'vk63', case: 'c40chrono', dial: 'd_panda', hands: 'h_chrono_panda',
      bezel: null, crystal: 'x_sapph_flat', crown: 'w_sii_dt', strap: 's_leather_black'
    }
  },
  {
    id: 'daytona', name: 'Daytona',
    blurb: '39 mm racing case, ice-blue dial, steel tachymeter',
    needs: 'chrono',
    parts: {
      movement: 'vk63', case: 'c39daytona', dial: 'd_iceblue', hands: 'h_chrono_gold',
      bezel: 'b_tach_steel', crystal: 'x_sapph_dome', crown: 'w_sii_dt', strap: 's_bracelet'
    }
  }
];
