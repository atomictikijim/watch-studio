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
 *   VK63    Ø30.80 × 5.10 · 13.5 ligne · 3-6-9 registers · date at 4:30 · 2 pushers
 *   ST1901  Ø31.30 × 5.85 · hands 1.40 / 0.95 / 0.28 / 0.29 / 0.25 · registers at 3 and 9
 *   VH31    Ø25.60 × 3.45 · quartz, sweeping seconds, no date · hands 1.20 / 0.70 / 0.17
 *   Ronda   Ø25.60 × 3.00 · quartz, date at 3 · hands 1.20 / 0.70 / 0.20; the 515.24H adds a 0.20 GMT
 * The two quartz calibres share only the 25.6 mm case mount: dial feet and hands differ.
 *
 * AliExpress listings are cheap but dimensions vary between sellers: verify bores,
 * diameters and threads on the exact listing before ordering.
 */

/* Where each supplier's own search lives. The catalogue deliberately carries no product
 * URLs — a listing moves or sells out, and a dead link in a build sheet is worse than
 * none — so a part links to the supplier's search for that part, which still lands on
 * the right shop for the exact thing being ordered. */
var SUPPLIER_SITES = {
  'AliExpress':  { site: 'https://www.aliexpress.com/',  search: 'https://www.aliexpress.com/wholesale?SearchText=' },
  'Cousins UK':  { site: 'https://www.cousinsuk.com/',   search: 'https://www.cousinsuk.com/search?searchTerm=' },
  'Esslinger':   { site: 'https://www.esslinger.com/',   search: 'https://www.esslinger.com/search.php?search_query=' },
  'Namoki Mods': { site: 'https://www.namokimods.com/',  search: 'https://www.namokimods.com/search?q=' }
};

/* The day the prices below were read off the suppliers. The parts list, the copy-out and the
 * build sheet all say this date, and `npm run catalogue:check` prints the parts oldest first
 * so a refresher pass is a task list rather than a guess. */
var PRICES_CHECKED = '2026-12-08';

var CATALOG = {

  movements: [
    {
      id: 'nh35', name: 'Seiko NH35A', family: 'nh35', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.27,
      handBores: { h: 1.50, m: 0.90, s: 0.20 }, date: 'date3',
      price: 34.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 21,600 vph · date at 3'
    },
    {
      id: 'nh36', name: 'Seiko NH36A', family: 'nh35', mount: 'nh35', dia: 27.4, height: 5.32, stack: 2.27,
      handBores: { h: 1.50, m: 0.90, s: 0.20 }, date: 'daydate3',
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
      price: 59.00, supplier: 'AliExpress',
      spec: 'Ø27.40 · 5.32 mm · 4 hands · GMT 2.20 bore · 2.7–2.88 mm dial hole'
    },
    {
      id: 'm9015', name: 'Miyota 9015', family: 'miyota9015', mount: 'miyota9015', dia: 26.0, height: 3.90, stack: 2.10,
      handBores: { h: 1.52, m: 1.00, s: 0.17 }, date: 'date3',
      price: 52.00, supplier: 'AliExpress',
      spec: 'Ø26.00 · 3.90 mm · 28,800 vph · date at 3'
    },
    {
      id: 'vk63', name: 'TMI VK63 meca-quartz', family: 'vk63', mount: 'vk63', dia: 30.8, height: 5.10, stack: 1.50,
      chrono: true, subdials: '369', pushers: 2, date: 'date430',
      handBores: { h: 1.50, m: 0.90, s: 0.32, chrono: 0.20, sub: 0.32 },
      price: 27.00, supplier: 'AliExpress',
      spec: 'Ø30.80 × 5.10 mm · 3-6-9 registers · date at 4:30'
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
    }
  ],

  cases: [
    {
      id: 'c40diver', name: '40 mm diver case, 316L', family: 'nh35',
      dia: 40, height: 12.4, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 68.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · 31.5 mm crystal · 38.0 bezel'
    },
    {
      id: 'c36explorer', name: '36 mm explorer case', family: 'nh35',
      dia: 36, height: 11.2, lugWidth: 20, crystalDia: 30.0, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 62.00, supplier: 'Namoki Mods',
      spec: 'Ø36 · lug 20 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c38field', name: '38 mm field case, brushed', family: 'nh35',
      dia: 38, height: 11.6, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 55.00, supplier: 'Cousins UK',
      spec: 'Ø38 · lug 20 · 30.5 mm crystal · plain bezel'
    },
    {
      id: 'c42pilot', name: '42 mm pilot case, PVD', family: 'nh35',
      dia: 42, height: 12.8, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 74.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 33.0 mm crystal · plain bezel'
    },
    {
      id: 'c39dress', name: '39 mm dress case, polished', family: 'nh35',
      dia: 39, height: 10.8, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 88.00, supplier: 'Esslinger',
      spec: 'Ø39 · lug 20 · 30.6 mm crystal · plain bezel'
    },
    {
      id: 'c36dress', name: '36 mm slim dress case', family: 'nh35',
      dia: 36, height: 10.4, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 79.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 crystal · 10.4 mm slim'
    },
    {
      id: 'c36slim', name: '36 mm slim case, Miyota', family: 'miyota9015',
      dia: 36, height: 9.2, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.8,
      bezelRecess: null, crownThread: 'miyota-std', crownTube: 'push',
      price: 71.00, supplier: 'AliExpress',
      spec: 'Ø36 · lug 18 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c40gmt', name: '40 mm GMT case, 24 h bezel', family: 'nh35', gmtClear: true,
      dia: 40, height: 12.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', crownTube: 'screw',
      price: 78.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · 38.0 bezel · GMT pinion clearance'
    },
    {
      id: 'c39gmt', name: '39 mm traveller case', family: 'nh35', gmtClear: true,
      dia: 39, height: 11.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 84.00, supplier: 'Cousins UK',
      spec: 'Ø39 · lug 20 · 30.6 crystal · no bezel · GMT clearance'
    },
    {
      id: 'c39daytona', name: '39 mm racing chrono case', family: 'vk63', pushers: 2,
      dia: 39, height: 12.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 29.6,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 72.00, supplier: 'AliExpress',
      spec: 'Ø39 · lug 20 · 38.0 tachy bezel · 2 pushers'
    },
    {
      id: 'c40chrono', name: '40 mm steel chrono case', family: 'vk63', pushers: 2,
      dia: 40, height: 12.6, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 58.00, supplier: 'AliExpress',
      spec: 'Ø40 · lug 20 · plain bezel · 2 pushers'
    },
    {
      id: 'c40seagull', name: '40 mm ST19 chrono case', family: 'st1901', pushers: 2,
      dia: 40, height: 13.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 66.00, supplier: 'Esslinger',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 2 pushers'
    },
    {
      id: 'c36quartz', name: '36 mm slim quartz case', family: 'qt25',
      dia: 36, height: 8.6, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 46.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 mm crystal · plain bezel'
    },
    {
      id: 'c38diver', name: '38 mm diver case, slim', family: 'nh35',
      dia: 38, height: 11.4, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt', guards: true, crownTube: 'screw',
      price: 64.00, supplier: 'AliExpress',
      spec: 'Ø38 · lug 20 · 31.5 crystal · 38.0 bezel · 11.4 mm thin'
    },
    {
      id: 'c42cushion', name: '42 mm cushion diver case', family: 'nh35',
      dia: 42, height: 13.2, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt', shape: 'cushion', guards: true, crownTube: 'screw',
      price: 82.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 33.0 crystal · cushion'
    },
    {
      id: 'c36tonneau', name: '36 mm tonneau pilot case', family: 'nh35',
      dia: 36, height: 11.2, lugWidth: 18, crystalDia: 30.5, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push', shape: 'tonneau',
      price: 104.00, supplier: 'Namoki Mods',
      spec: '36 mm tonneau · lug 18 · 41.3 mm lug-to-lug · 30.5 crystal'
    },
    {
      id: 'c38square', name: '38 mm square case', family: 'nh35',
      dia: 38, height: 13.0, lugWidth: 21, crystalDia: 31.0, dialOpening: 27.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw', shape: 'square',
      price: 86.00, supplier: 'AliExpress',
      spec: '38 mm square · lug 21 · 27.0 mm square dial · 31.0 square crystal'
    },
    {
      id: 'c40asym', name: '40 mm asymmetric case, crown at 4', family: 'nh35',
      dia: 40, height: 11.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw', crownAngle: 120,
      price: 128.00, supplier: 'Namoki Mods',
      spec: 'Ø40 · lug 20 · 31.5 crystal · crown at 4 · screwed exhibition back'
    },
    {
      id: 'c40titanium', name: '40 mm titanium diver case', family: 'nh35',
      dia: 40, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 149.00, supplier: 'Esslinger',
      spec: 'Ø40 · lug 20 · 31.5 crystal · 38.0 bezel · titanium'
    },
    {
      id: 'c38dress_slim', name: '38 mm dress case, rose', family: 'nh35',
      dia: 38, height: 10.8, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 92.00, supplier: 'Namoki Mods',
      spec: 'Ø38 · lug 20 · 30.6 crystal · 10.8 mm slim · rose finish'
    },
    {
      id: 'c34vintage', name: '34 mm vintage dress case', family: 'nh35',
      dia: 34, height: 10.4, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.4,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 76.00, supplier: 'Cousins UK',
      spec: 'Ø34 · lug 18 · 30.0 crystal · 10.4 mm'
    },
    {
      id: 'c39miyota', name: '39 mm ultra-slim case, Miyota', family: 'miyota9015',
      dia: 39, height: 8.4, lugWidth: 20, crystalDia: 30.6, dialOpening: 29.4,
      bezelRecess: null, crownThread: 'miyota-std',
      price: 84.00, supplier: 'Esslinger',
      spec: 'Ø39 · lug 20 · 30.6 crystal · 8.4 mm ultra-slim'
    },
    {
      id: 'c39field_pvd', name: '39 mm field case, black PVD', family: 'nh35',
      dia: 39, height: 11.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 58.00, supplier: 'AliExpress',
      spec: 'Ø39 · lug 20 · 30.5 crystal · black PVD'
    },
    {
      id: 'c36field', name: '36 mm field case, bead-blasted', family: 'nh35',
      dia: 36, height: 11.0, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.6,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 51.00, supplier: 'Cousins UK',
      spec: 'Ø36 · lug 18 · 30.0 crystal · bead-blasted'
    },
    {
      id: 'c42field_ti', name: '42 mm field case, titanium', family: 'nh35',
      dia: 42, height: 12.2, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.0,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 118.00, supplier: 'Namoki Mods',
      spec: 'Ø42 · lug 22 · 33.0 crystal · titanium'
    },
    {
      id: 'c42gmt', name: '42 mm GMT case, ceramic bezel', family: 'nh35', gmtClear: true,
      dia: 42, height: 13.0, lugWidth: 22, crystalDia: 31.5, dialOpening: 31.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 96.00, supplier: 'AliExpress',
      spec: 'Ø42 · lug 22 · 38.0 bezel · GMT pinion clearance'
    },
    {
      id: 'c38gmt', name: '38 mm vintage GMT case', family: 'nh35', gmtClear: true,
      dia: 38, height: 12.0, lugWidth: 20, crystalDia: 31.5, dialOpening: 29.8,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 71.00, supplier: 'Esslinger',
      spec: 'Ø38 · lug 20 · 31.5 crystal · 38.0 bezel · GMT clearance'
    },
    {
      id: 'c38chrono', name: '38 mm slim chrono case', family: 'vk63', pushers: 2,
      dia: 38, height: 11.8, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.2,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 64.00, supplier: 'AliExpress',
      spec: 'Ø38 · lug 20 · plain bezel · 2 pushers'
    },
    {
      id: 'c41chrono_ceramic', name: '41 mm ceramic chrono case', family: 'vk63', pushers: 2,
      dia: 41, height: 12.8, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: 38.0, crownThread: 'sii-dt',
      price: 78.00, supplier: 'Namoki Mods',
      spec: 'Ø41 · lug 20 · 38.0 bezel · 2 pushers'
    },
    {
      id: 'c42st19', name: '42 mm ST19 case, exhibition back', family: 'st1901', pushers: 2,
      dia: 42, height: 13.6, lugWidth: 22, crystalDia: 33.0, dialOpening: 31.5,
      bezelRecess: null, crownThread: 'sii-dt',
      price: 89.00, supplier: 'Esslinger',
      spec: 'Ø42 · lug 22 · 33.0 crystal · 2 pushers'
    },
    {
      id: 'c42champ', name: '42 mm 7750 chrono case', family: 'v7750', pushers: 2,
      dia: 42, height: 14.2, lugWidth: 20, crystalDia: 31.5, dialOpening: 30.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'screw',
      price: 96.00, supplier: 'Namoki Mods',
      spec: 'Ø42 · lug 20 · 31.5 crystal · 2 pushers · 14.2 mm for the 7750 stack'
    },
    {
      id: 'c38quartz', name: '38 mm quartz case, steel', family: 'qt25',
      dia: 38, height: 9.0, lugWidth: 20, crystalDia: 30.5, dialOpening: 29.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 49.00, supplier: 'Cousins UK',
      spec: 'Ø38 · lug 20 · 30.5 crystal · plain bezel'
    },
    {
      id: 'c33quartz', name: '33 mm quartz dress case', family: 'qt25',
      dia: 33, height: 8.2, lugWidth: 18, crystalDia: 30.0, dialOpening: 28.0,
      bezelRecess: null, crownThread: 'sii-dt', crownTube: 'push',
      price: 43.00, supplier: 'AliExpress',
      spec: 'Ø33 · lug 18 · 30.0 crystal · 8.2 mm'
    }
  ],

  dials: [
    {
      id: 'd_black_sun', name: 'Sunray black dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#10141a', accent: '#cfd6dd', texture: 'sunray', indices: 'applied',
      price: 32.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_blue_sun', name: 'Sunray midnight blue', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#132a45', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 29.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · date at 3 · applied batons'
    },
    {
      id: 'd_green_fume', name: 'Fumé forest green', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#16342a', accent: '#c9a45c', texture: 'fume', indices: 'applied',
      price: 39.00, supplier: 'Esslinger',
      spec: 'Ø28.5 · date at 3 · gilt indices'
    },
    {
      id: 'd_white_mat', name: 'Matte white dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#e9e6de', accent: '#2a2f36', texture: 'matte', indices: 'baton',
      price: 24.00, supplier: 'Cousins UK',
      spec: 'Ø28.5 · date at 3 · printed track'
    },
    {
      id: 'd_gilt', name: 'Gilt brown dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#3a2418', accent: '#c9a45c', texture: 'sunray', indices: 'applied',
      price: 46.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · date at 3 · gilt indices'
    },
    {
      id: 'd_node', name: 'No-date black dial', family: 'nh35', dia: 28.5,
      date: 'none', color: '#0f1216', accent: '#e6e9ec', texture: 'matte', indices: 'baton',
      price: 27.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · no window · printed track'
    },
    {
      id: 'd_field_khaki', name: 'Khaki field dial', family: 'nh35', dia: 28.5,
      date: 'date3', color: '#5b6146', accent: '#eae4d2', texture: 'matte', indices: 'arabic',
      price: 34.00, supplier: 'Cousins UK',
      spec: 'Ø28.5 · date at 3 · khaki matte, Arabic numerals'
    },
    {
      id: 'd_field_green', name: 'Olive field dial, no date', family: 'nh35', dia: 28.5,
      date: 'none', color: '#2f4034', accent: '#e3e0cf', texture: 'matte', indices: 'arabic',
      price: 36.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · no window · olive matte, Arabic numerals'
    },
    {
      id: 'd_daydate', name: 'Day-date charcoal dial', family: 'nh35', dia: 28.5,
      date: 'daydate3', color: '#1b1f25', accent: '#d5dbe1', texture: 'sunray', indices: 'applied',
      price: 36.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · day-date at 3 · applied batons'
    },
    {
      id: 'd_ivory', name: 'Ivory dress dial', family: 'miyota9015', dia: 28.0,
      date: 'date3', color: '#efe7d8', accent: '#b08d4f', texture: 'matte', indices: 'applied',
      price: 34.00, supplier: 'Namoki Mods',
      spec: 'Ø28.0 · date at 3 · gilt indices'
    },
    {
      id: 'd_salmon', name: 'Salmon dress dial', family: 'nh35', dia: 28.5,
      date: 'none', color: '#c88f74', accent: '#4a332a', texture: 'sunray', indices: 'applied',
      price: 48.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · no window · applied batons'
    },
    {
      id: 'd_gmt_black', name: 'GMT black dial, 24 h track', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#0d1116', accent: '#dfe6ee', texture: 'sunray', indices: 'applied',
      price: 42.00, supplier: 'AliExpress',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · 24 h track'
    },
    {
      id: 'd_gmt_blue', name: 'GMT sunburst blue', family: 'nh34', dia: 28.5,
      date: 'date3', gmtTrack: true, color: '#123252', accent: '#e6c27a', texture: 'sunray', indices: 'applied',
      price: 46.00, supplier: 'Namoki Mods',
      spec: 'Ø28.5 · 2.7–2.88 mm centre hole · date at 3 · gilt 24 h track'
    },
    {
      id: 'd_panda', name: 'Panda chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#ece9e1', accent: '#22262b', texture: 'matte', indices: 'baton',
      price: 38.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'd_revpanda', name: 'Reverse-panda chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#14181d', accent: '#e9e6de', texture: 'matte', indices: 'baton',
      price: 38.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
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
      date: 'none', hideDate: true, color: '#14171b', accent: '#e6e9ec', texture: 'sunray', indices: 'baton',
      price: 32.00, supplier: 'AliExpress',
      spec: '27.0 mm square · no window · printed track'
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
      date: 'date430', subdials: '369', color: '#16324f', accent: '#e6e9ec', texture: 'sunray', indices: 'baton',
      price: 39.00, supplier: 'AliExpress',
      spec: 'Ø29.0 · 3-6-9 registers · date at 4:30'
    },
    {
      id: 'd_panda_gilt', name: 'Panda gilt chrono dial', family: 'vk63', dia: 29.0,
      date: 'date430', subdials: '369', color: '#ece9e1', accent: '#b08d4f', texture: 'matte', indices: 'applied',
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
      date: 'date3', subdials: '6912', color: '#e9e6de', accent: '#22262b', texture: 'sunray', indices: 'applied',
      price: 46.00, supplier: 'Esslinger',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
    },
    {
      id: 'd_7750_black', name: '7750 twelve-register dial, black', family: 'v7750', dia: 30.0,
      date: 'date3', subdials: '6912', color: '#171b20', accent: '#e6e9ec', texture: 'matte', indices: 'baton',
      price: 44.00, supplier: 'AliExpress',
      spec: 'Ø30.0 · 30-min at 12 · small sec at 9 · 12-hr at 6 · date at 3'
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
    }
  ],

  hands: [
    {
      id: 'h_mercedes', name: 'Mercedes hands, steel', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'mercedes', color: '#d7dce2', len: { h: 8.6, m: 12.4, s: 12.2 },
      price: 26.00, supplier: 'AliExpress',
      spec: 'Bores 1.50/0.90/0.20 · lume'
    },
    {
      id: 'h_baton', name: 'Lumed baton hands', family: 'nh35', bores: { h: 1.50, m: 0.90, s: 0.20 },
      style: 'baton', color: '#d7dce2', len: { h: 8.8, m: 12.6, s: 12.4 },
      price: 22.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.50/0.90/0.20 · lume'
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
      style: 'snowflake', color: '#dfe4e9', gmtColor: '#dfe4e9',
      len: { h: 8.2, m: 12.0, s: 11.8, gmt: 11.0 },
      price: 41.00, supplier: 'Esslinger',
      spec: 'Bores 1.50/0.88/0.20 + 2.20 GMT · lume'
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
      style: 'baton', color: '#d8b46a', chronoColor: '#c0392b',
      len: { h: 9.0, m: 12.8, s: 12.6 },
      price: 42.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.50/0.90 · subdial 0.32 · gilt finish'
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
      style: 'baton', color: '#e4e8ec', chronoColor: '#c0392b',
      len: { h: 9.6, m: 13.4, s: 13.2 },
      price: 46.00, supplier: 'Esslinger',
      spec: 'Bores 2.00/1.20/0.25 · chrono 0.25/0.20'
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
      style: 'baton', color: '#d7dce2', len: { h: 8.0, m: 11.2, s: 11.0 },
      price: 16.00, supplier: 'Cousins UK',
      spec: 'Bores 1.20/0.70/0.20 · Ronda seconds pinion · lume'
    },
    {
      id: 'h_ronda_gmt', name: 'Ronda GMT hand set', family: 'ronda515',
      bores: { h: 1.20, m: 0.70, s: 0.20, gmt: 0.20 },
      style: 'baton', color: '#dfe4e9', gmtColor: '#c0392b',
      len: { h: 8.0, m: 11.2, s: 11.0, gmt: 10.2 },
      price: 24.00, supplier: 'Namoki Mods',
      spec: 'Bores 1.20/0.70/0.20 + 0.20 GMT · Ronda 515.24H · lume'
    }
  ],

  bezels: [
    {
      id: 'b_dive_black', name: 'Dive insert, black', outer: 38.0, opening: 30.6, profile: 'slope', material: 'ceramic', scale: 'dive',
      face: '#0b0e12', accent: '#e8ebe6',
      price: 19.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · 60-minute dive scale'
    },
    {
      id: 'b_dive_navy', name: 'Dive insert, navy', outer: 38.0, opening: 31.5, profile: 'flat', material: 'aluminium', scale: 'dive',
      face: '#173052', accent: '#e8ebe6',
      price: 21.00, supplier: 'AliExpress',
      spec: 'Ø38.0 · 60-minute dive scale'
    },
    {
      id: 'b_bronze', name: 'Bronze-tone dive insert', outer: 38.0, opening: 31.5, profile: 'flat', material: 'aluminium', scale: 'dive',
      face: '#4a3524', accent: '#e2c89a',
      price: 27.00, supplier: 'Namoki Mods',
      spec: 'Ø38.0 · gilt print'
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
      face: '#0b1220', face2: '#1c3f6e', accent: '#eef2f6',
      price: 34.00, supplier: 'Namoki Mods',
      spec: 'Ø38.0 · 24 h · blue / black halves'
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
      id: 'ch_31_lume', name: 'Lumed minute ring, 31.5', od: 31.5, inner: 28.2, scale: 'minutes', face: '#20262c', lumed: true,
      ink: '#e8ebe6', price: 24.00, supplier: 'Namoki Mods',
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
      id: 'ch_33_24h', name: '24-hour chapter ring, 33.0', od: 33.0, inner: 30.6, scale: '24h', face: '#11151a',
      ink: '#f0f2f4', price: 26.00, supplier: 'Namoki Mods',
      spec: 'Ø33.0 / 31.2 · 24 h numerals, two-tone'
    },
    {
      id: 'ch_284_slim', name: 'Slim chapter ring, 28.4 (SKX013)', od: 28.4, inner: 24.4, scale: 'minutes', face: '#20262c',
      ink: '#dfe4e8', price: 22.00, supplier: 'Cousins UK',
      spec: 'Ø28.4 / 25.6 · slim ring, more dial shows'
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
      color: '#8a7a55',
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
      color: '#6d7378',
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
      color: '#2b3036',
      price: 18.00, supplier: 'Esslinger',
      spec: '20 mm · woven perlon · polished hardware'
    },
    {
      id: 's_leather_tan', name: 'Tan rally leather, 20', lugWidth: 20, buckleWidth: 18, thickness: 3.0, quickRelease: false, type: 'leather', look: 'rally',
      color: '#8a6a45',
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
      color: '#2c3136',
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
      color: '#5c6247',
      price: 17.00, supplier: 'AliExpress',
      spec: '22 mm · nylon · brushed hardware'
    }
  ],

  tools: [
    { id: 't_handsetter', name: 'Hand-setting tool set', price: 12.00, supplier: 'AliExpress' },
    { id: 't_caseback', name: 'Adjustable caseback wrench', price: 14.00, supplier: 'AliExpress' },
    { id: 't_tweezers', name: 'Fine tweezers (Dumont style)', price: 9.00, supplier: 'AliExpress' },
    { id: 't_holder', name: 'Movement holder', price: 11.00, supplier: 'Cousins UK' },
    { id: 't_rodico', name: 'Rodico cleaning putty', price: 6.00, supplier: 'Cousins UK' },
    { id: 't_blower', name: 'Air blower + loupe', price: 8.00, supplier: 'AliExpress' }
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
    blurb: '38 mm brushed field case, khaki dial with date, canvas strap',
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
