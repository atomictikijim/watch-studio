/* Watch Studio — compatibility engine.
 * Pure logic, no DOM: every rule below is a real constraint in watch assembly.
 */

var KEY = {
  movement: 'movements',
  adapter: 'adapters',
  case: 'cases',
  dial: 'dials',
  chapter: 'chapters',
  hands: 'hands',
  bezel: 'bezels',
  crystal: 'crystals',
  crown: 'crowns',
  strap: 'straps'
};

var CATEGORIES = [
  { key: 'movement', label: 'Movement', required: true,  hint: 'Choose the movement — it sets which cases, dials and hands fit.' },
  { key: 'adapter',  label: 'Spacer adapter', required: false, hint: 'Optional — seats a VH31, Ronda 515, Miyota 2115 or Miyota 2035 in another case mount; most keep the movement\'s own dial feet.' },
  { key: 'case',     label: 'Case',     required: true,  hint: 'Must take this movement footprint (and its pushers).' },
  { key: 'dial',     label: 'Dial',     required: true,  hint: 'Feet, centre hole, date window and subdial openings must match.' },
  { key: 'chapter',  label: 'Chapter ring', required: false, hint: 'Sits in the crystal seat between dial and glass — outside must meet the seat, inside must leave the dial readable.' },
  { key: 'hands',    label: 'Hands',    required: true,  hint: 'Every pinion needs a hand: hours, minutes, seconds, GMT or chrono.' },
  { key: 'bezel',    label: 'Bezel',    required: false, hint: 'Only cases with a rotating bezel take an insert.' },
  { key: 'crystal',  label: 'Crystal',  required: true,  hint: 'Diameter must match the case seat.' },
  { key: 'crown',    label: 'Crown',    required: false, hint: 'Thread must match the case tube.' },
  { key: 'strap',    label: 'Strap',    required: true,  hint: 'Width must match the lug width.' }
];

var TOL = { bore: 0.01, boreLoose: 0.03, crystal: 0.05, crystalMax: 0.2, bezel: 0.2, bezelMax: 0.5, lug: 1,
  ring: 0.4, ringLoose: 0.1, ringCover: 1.0, ringGap: 0.8, ringShow: 1.0, handClear: 0.4, crownGuard: 6.5,
  crownShare: 0.20 };

var BORE_NAME = {
  h: 'hour', m: 'minute', s: 'seconds', gmt: 'GMT / 24-hour', chrono: 'chronograph seconds', sub: 'subdial'
};

function familyLabel(f) {
  if (f === 'nh35') return 'NH35 / 36 / 38';
  if (f === 'nh34') return 'NH34 GMT';
  if (f === 'miyota9015') return 'Miyota 9015';
  if (f === 'miyota8215') return 'Miyota 8215';
  if (f === 'miyota9075') return 'Miyota 9075 GMT';
  if (f === 'miyota2115') return 'Miyota 2115 quartz';
  if (f === 'miyota2035') return 'Miyota 2035 quartz';
  if (f === 'vk63') return 'VK63';
  if (f === 'vk64') return 'VK64';
  if (f === 'st1901') return 'ST1901';
  if (f === 'vh31') return 'VH31 quartz';
  if (f === 'vh60') return 'VH60 quartz';
  if (f === 'vh61') return 'VH61 quartz';
  if (f === 'vh63') return 'VH63 quartz';
  if (f === 'vh64') return 'VH64 quartz';
  if (f === 'vh65') return 'VH65 quartz';
  if (f === 'vh68') return 'VH68 quartz';
  if (f === 'sp28') return 'SP28 quartz';
  if (f === '1f21') return '1F21 quartz';
  if (f === 'miyota6s21') return 'Miyota 6S21';
  if (f === 'miyota6s10') return 'Miyota 6S10';
  if (f === 'ronda515') return 'Ronda 515 quartz';
  return f;
}

function mountLabel(m) {
  if (m === 'nh35') return 'NH35 / 36 / 38 / 34 footprint';
  if (m === 'miyota9015') return 'Miyota 9015 footprint';
  if (m === 'miyota8215') return 'Miyota 8215 footprint';
  if (m === 'miyota9075') return 'Miyota 9075 footprint';
  if (m === 'miyota2115') return 'Miyota 2115 footprint';
  if (m === 'miyota2035') return 'Miyota 2035 footprint';
  if (m === 'vk63') return 'VK63 / VK64 footprint';
  if (m === 'st1901') return 'ST1901 footprint';
  if (m === 'v7750') return '7750 footprint';
  if (m === 'qt25') return 'VH / SP28 / Ronda quartz footprint';
  if (m === '1f21') return '1F21 footprint';
  if (m === 'miyota6s21') return 'Miyota 6S10 / 6S21 footprint';
  return m;
}

function layoutLabel(s) {
  return s === '369' || s === '3-6-9' ? '3-6-9'
    : (s === '39' || s === '39vk' || s === '39c' || s === '3-9') ? '3 and 9'
      : s === '6912' || s === '6s10' ? '6, 9 and 12'
        : s === '12-6' ? '12 and 6' : s === '2-6-10' ? '2, 6 and 10' : s;
}

function dateLabel(d) {
  if (d === 'date3') return 'a date window at 3';
  if (d === 'daydate3') return 'a day-date window at 3';
  if (d === 'date430') return 'a date window at 4:30';
  if (d === 'date6') return 'a date window at 6';
  return 'no window';
}

function threadLabel(t) {
  return t === 'sii-dt' ? 'Seiko tap-10' : t === 'miyota-std' ? 'Miyota' : t;
}

function money(n) {
  return '$' + Number(n).toFixed(2);
}

/* The supplier's own search for this part, or its shop front when there is no search
 * route for that supplier. Empty when the supplier is not one the catalogue knows. */
function supplierUrl(supplier, name) {
  var s = typeof SUPPLIER_SITES === 'undefined' ? null : SUPPLIER_SITES[supplier];
  if (!s) return '';
  var q = String(name == null ? '' : name).trim();
  return s.search && q ? s.search + encodeURIComponent(q) : s.site;
}

function listFor(cat) {
  return CATALOG[KEY[cat]] || [];
}

function partOf(state, cat) {
  var id = state[cat];
  if (!id) return null;
  var list = listFor(cat);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

/* A spacer adapter seats one movement family in another's case mount, and may give it the
 * mount's dial feet (`to`) or name the dial feet family it keeps (`dial`). It only applies
 * while that movement is on the bench. */
function adapterFor(mv, ad) {
  return mv && ad && ad.from === mv.family && ad.to ? ad : null;
}

function adapterDialFamily(ad) {
  return ad ? (ad.dial || ad.to) : null;
}

/* The movement a dial is cut to. With an adapter it keeps its date window, registers and
 * GMT hand; its family becomes the dial feet the spacer gives it, and its mount becomes the
 * case footprint the spacer seats it in. */
function dialMovementFor(mv, ad) {
  if (!mv) return null;
  var a = adapterFor(mv, ad);
  if (!a) return mv;
  return Object.assign({}, mv, { family: adapterDialFamily(a), mount: a.to, name: mv.name + ' on ' + a.name });
}

/* What a movement can do is already in its catalogue entry: a fourth GMT pinion, or a
 * chronograph. Everything else is a plain three-hand calibre. */
var FUNC_LABEL = { three: 'three-hand', gmt: 'GMT', chrono: 'chronograph' };

function movementFunc(mv) {
  if (!mv) return null;
  if (mv.gmt) return 'gmt';
  if (mv.chrono) return 'chrono';
  return 'three';
}

/* The chosen style is one of the starting builds; it says which functions the watch
 * needs, and therefore which movements can be offered. */
function styleBuild(state) {
  if (!state || !state.style || typeof BUILDS === 'undefined') return null;
  for (var i = 0; i < BUILDS.length; i++) if (BUILDS[i].id === state.style) return BUILDS[i];
  return null;
}

function styleNeed(state) {
  var b = styleBuild(state);
  return b && b.needs ? b.needs : null;
}

/* Only the movements with the functions this style needs. */
function movementsForStyle(state) {
  var need = styleNeed(state);
  if (!need) return CATALOG.movements.slice();
  return CATALOG.movements.filter(function (mv) { return movementFunc(mv) === need; });
}

/* Older saves have no style: match the parts against a starting build, or read the
 * movement's function. Returns null when a three-hand build cannot be pinned down. */
function inferStyle(state) {
  var i, j, b, same;
  if (typeof BUILDS === 'undefined') return null;
  for (i = 0; i < BUILDS.length; i++) {
    b = BUILDS[i];
    same = true;
    for (j = 0; j < CATEGORIES.length; j++) {
      var k = CATEGORIES[j].key;
      if ((state[k] || null) !== (b.parts[k] || null)) { same = false; break; }
    }
    if (same) return b.id;
  }
  var mv = partOf(state, 'movement');
  if (mv && mv.gmt) return 'gmt';
  if (mv && mv.chrono) return state.case === 'c39daytona' ? 'daytona' : 'chrono';
  return null;
}

function ok() { return { level: 'ok', msg: '' }; }
function block(msg) { return { level: 'block', msg: msg }; }
function warn(msg) { return { level: 'warn', msg: msg }; }

/* Does this part fit the build so far? */
function compat(cat, p, state) {
  if (!p) return ok();
  var mv = partOf(state, 'movement');
  var ad = partOf(state, 'adapter');
  var cs = partOf(state, 'case');
  var dl = partOf(state, 'dial');
  var i, d, worst, which, keys, k;

  if (cat === 'movement') {
    if (p.reference) return warn(p.note || 'Listed for reference only — no case, dial or hands are listed for it.');
    if (p.note) return warn(p.note);
    return ok();
  }

  if (cat === 'adapter') {
    if (!mv) {
      return block('Choose the movement first — this spacer only fits the ' + familyLabel(p.from) + '.');
    }
    if (mv.reference) {
      return block('The ' + mv.name + ' is reference only — no spacer adapter is listed for it.');
    }
    if (mv.family !== p.from) {
      return block('This spacer clips onto the ' + familyLabel(p.from) + '; the ' + mv.name +
        ' mounts without it.');
    }
    return ok();
  }

  if (cat === 'case') {
    if (mv && mv.reference) {
      return block('The ' + mv.name + ' is reference only — no case is listed for it.');
    }
    var adCase = adapterFor(mv, ad);
    var mount = mv ? (adCase ? adCase.to : (mv.mount || mv.family)) : null;
    if (mv && p.family !== mount) {
      if (adCase) {
        return block('With the ' + adCase.name + ' the ' + mv.name + ' mounts as ' +
          mountLabel(mount) + '; this case is cut for the ' + mountLabel(p.family) + '.');
      }
      var adapterList = CATALOG.adapters || [];
      var needed = null;
      for (i = 0; i < adapterList.length; i++) {
        if (adapterList[i].from === mv.family && adapterList[i].to === p.family) { needed = adapterList[i]; break; }
      }
      if (needed) {
        return block('The ' + mv.name + ' does not mount in this case directly. Fit the ' +
          needed.name + ' to seat it, or pick a case cut for the ' + mountLabel(mount) + '.');
      }
      return block('Case is cut for the ' + mountLabel(p.family) + '; the ' + mv.name + ' mounts as ' +
        mountLabel(mount) + '.');
    }
    if (mv && mv.pushers && !p.pushers) {
      return block('Chronograph movement needs a case with two pushers — this one has none.');
    }
    if (p.pushers && mv && !mv.pushers) {
      return warn('This case has chronograph pushers that a three-hand movement will never use.');
    }
    /* Only the NH34 carries a taller fourth-pinion stack; a quartz GMT sits in the
     * three-hand height, so the clearance note must not fire for it. */
    if (mv && mv.family === 'nh34' && !p.gmtClear) {
      return warn('The NH34 stack stands 0.4 mm taller — this case needs domed-crystal clearance. ' +
        'Check before ordering.');
    }
    return ok();
  }

  if (cat === 'dial') {
    if (mv && mv.reference) {
      return block('The ' + mv.name + ' is reference only — no dial is listed for it.');
    }
    /* A square dial is cut to a square opening; the two shapes do not interchange. */
    if (cs && (cs.shape === 'square') !== (p.shape === 'square')) {
      return block(p.shape === 'square'
        ? 'A square dial will not drop into a round opening — its corners have nowhere to go.'
        : 'This case is square: a round dial leaves its corners open, so it takes a square one.');
    }
    var adDial = adapterFor(mv, ad);
    var dialFam = mv ? (adDial ? adapterDialFamily(adDial) : mv.family) : null;
    if (mv && p.family !== dialFam) {
      if (adDial) {
        return block('Dial feet are cut for ' + familyLabel(p.family) + '; with the ' + adDial.name +
          (dialFam === mv.family ? ' the dial stays on ' + familyLabel(dialFam) + ' feet.'
            : ' the dial sits on ' + familyLabel(dialFam) + ' feet.'));
      }
      if (mv.family) {
        var dialAdapters = CATALOG.adapters || [];
        var neededDial = null;
        for (i = 0; i < dialAdapters.length; i++) {
          if (dialAdapters[i].from === mv.family && dialAdapters[i].to === p.family) { neededDial = dialAdapters[i]; break; }
        }
        if (neededDial) {
          return block('Dial feet are cut for ' + familyLabel(p.family) + '; the ' + mv.name +
            ' sits on its own feet. Fit the ' + neededDial.name + ' to mount this dial.');
        }
      }
      if (mv.gmt) {
        return block('Dial is cut for ' + familyLabel(p.family) + '; the NH34 pinion stack needs a 2.7–2.88 mm centre hole.');
      }
      if (mv.chrono) {
        return block('Dial is cut for ' + familyLabel(p.family) + '; this chronograph needs its own register spacing.');
      }
      return block('Dial feet are cut for ' + familyLabel(p.family) + '; ' + familyLabel(mv.family) + ' feet sit elsewhere.');
    }
    if (mv && mv.subdials && p.subdials !== mv.subdials) {
      if (!p.subdials) {
        return block(mv.chrono
          ? 'No subdial openings — this chronograph needs registers cut at ' + layoutLabel(mv.subdials) + '.'
          : 'No subdial openings — this movement drives subdials cut at ' + layoutLabel(mv.subdials) + '.');
      }
      return block('Registers are cut at ' + layoutLabel(p.subdials) + '; this movement drives ' +
        layoutLabel(mv.subdials) + '.');
    }
    if (mv && !mv.subdials && p.subdials) {
      return block('Dial has subdial openings, but this movement has no subdials.');
    }
    /* A dial cut at 6 needs a date-wheel overlay: the movement's own disc sits at 3. That is a
     * real part a dial maker supplies, so it warns rather than blocks. */
    if (mv && p.date === 'date6' && mv.date === 'date3') {
      return warn("A 6 o'clock window needs a date-wheel overlay — the movement's date disc sits at 3.");
    }
    if (mv && p.date !== mv.date) {
      if (mv.date === 'none') return block('Movement has no date, but this dial has a window.');
      if (p.date === 'none') {
        if (!p.hideDate) return block('Movement has a date wheel with nowhere to show it.');
      } else {
        return block('Dial has ' + dateLabel(p.date) + ', movement has ' + dateLabel(mv.date) + '.');
      }
    }
    if (mv && mv.gmt && !p.gmtTrack) {
      return warn('Dial has no 24-hour track — the GMT hand will have nothing to read against.');
    }
    if (cs && p.dia > cs.dialOpening + 0.3) {
      return block('Dial Ø' + p.dia + ' mm will not pass a ' + cs.dialOpening + ' mm case opening.');
    }
    return ok();
  }

  if (cat === 'chapter') {
    if (!cs) return ok();
    /* A square case's rehaut is cut square with its crystal; a round ring cannot press into it. */
    if (cs.shape === 'square') {
      return block('A square case has no circular chapter ring — its rehaut is cut square with the crystal.');
    }
    d = Math.abs(p.od - cs.crystalDia);
    if (d > TOL.ring) return block('Ring Ø' + p.od + ' mm against a Ø' + cs.crystalDia + ' mm crystal seat.');
    if (d > TOL.ringLoose) return warn('Sits ' + d.toFixed(2) + ' mm off the seat — it may not press in.');
    /* The insert clips into the bezel above the glass and the ring sits under it, so the two
     * have to agree on one number: the insert's opening. A ring whose scale starts inside that
     * opening is covered by the insert's lip, and the ring the maker ordered does nothing. */
    var ins = partOf(state, 'bezel');
    if (ins && ins.opening) {
      var show = ins.opening - p.inner;
      if (show <= 0) {
        return block('The insert opening is Ø' + ins.opening + ' mm, inside the ring scale at Ø' +
          p.inner + ' mm — the whole chapter ring would be hidden under the bezel.');
      }
      if (show < TOL.ringShow) {
        return warn('Only ' + show.toFixed(1) + ' mm of the chapter ring shows through the insert — its opening is Ø' +
          ins.opening + ' mm.');
      }
    }
    if (dl) {
      /* A ring normally overlaps the dial edge by a few tenths, so only a ring that eats
       * into the print is a stop; one that leaves daylight shows the case through. */
      if (p.inner < dl.dia - TOL.ringCover) {
        return block('A Ø' + p.inner + ' mm opening covers the ' + dl.dia + ' mm dial past its edge.');
      }
      if (p.inner > dl.dia + TOL.ringGap) {
        return warn('A ' + (p.inner - dl.dia).toFixed(1) + ' mm gap between ring and dial shows the case.');
      }
    }
    if (p.scale === '24h' && mv && !mv.gmt) {
      return warn('A 24-hour ring has nothing to read against without a GMT hand.');
    }
    return ok();
  }

  if (cat === 'hands') {
    if (mv) {
      if (mv.reference) {
        return block('The ' + mv.name + ' is reference only — no hands are listed for it.');
      }
      if (p.family && p.family !== mv.family) {
        return block('Hands are bored for the ' + familyLabel(p.family) + ' pinions — the ' +
          mv.name + ' needs its own set.');
      }
      if (!mv.handBores) {
        return block('No pinion sizes are listed for the ' + mv.name + ' — no hands are listed for it.');
      }
      /* One pass: a pinion with no hand blocks, and the worst bore is kept for the
       * checks below so the same keys are not walked twice. */
      keys = Object.keys(mv.handBores);
      worst = 0;
      which = null;
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (p.bores[k] == null) {
          return block('No ' + BORE_NAME[k] + ' hand in this set — the ' + mv.name + ' has a pinion for it.');
        }
        d = Math.abs(p.bores[k] - mv.handBores[k]);
        if (d > worst) { worst = d; which = k; }
      }
      /* A bore that is too far off is a hard stop and must be reported before any note
       * about an extra hand, or a set 0.3 mm out reads as a mere "check fit". */
      if (worst > TOL.boreLoose) {
        return block(BORE_NAME[which] + ' bore ' + p.bores[which] + ' mm will not sit on the ' +
          mv.name + ' pinion (' + mv.handBores[which] + ' mm).');
      }
      if (p.bores.gmt != null && mv.handBores.gmt == null) {
        return warn('This set includes a GMT hand, but the ' + mv.name + ' has no fourth pinion — one hand stays in the box.');
      }
      if (p.bores.chrono != null && mv.handBores.chrono == null) {
        return warn('This set includes chronograph subdial hands with no chronograph pinion to sit on.');
      }
      if (worst > TOL.bore) {
        return warn('Loose ' + BORE_NAME[which] + ' bore: ' + p.bores[which] + ' mm on a ' +
          mv.handBores[which] + ' mm pinion. Check with the supplier.');
      }
    }
    if (dl) {
      var radius = dl.dia / 2;
      if (p.len.m > radius + 0.4) {
        return warn('Minute hand (' + p.len.m + ' mm) overhangs the ' + dl.dia + ' mm dial.');
      }
      if (p.len.m < radius - 3) {
        return warn('Hands look short for this dial — the tip will stop well inside the indices.');
      }
    }
    return ok();
  }

  if (cat === 'bezel') {
    if (!cs) return ok();
    if (!cs.bezelRecess) {
      return block('This case has no rotating bezel — the insert has nothing to clip into.');
    }
    d = Math.abs(p.outer - cs.bezelRecess);
    if (d > TOL.bezelMax) return block('Insert Ø' + p.outer + ' mm against a ' + cs.bezelRecess + ' mm recess.');
    if (d > TOL.bezel) return warn('Close fit (' + d.toFixed(2) + ' mm off) — may need a different gasket.');
    /* A sloped insert rises towards the glass; under a flat crystal its inner edge ends in a
     * step. A flat insert under a domed crystal is the common build and needs no note. */
    var ccr = partOf(state, 'crystal');
    if (ccr && p.profile === 'slope' && p.scale !== 'none' && ccr.style === 'flat') {
      return warn('A sloped insert steps down to a flat crystal — it is cut to follow a domed or box one.');
    }
    return ok();
  }

  if (cat === 'crystal') {
    if (!cs) return ok();
    if ((p.shape === 'square') !== (cs.shape === 'square')) {
      return block(p.shape === 'square'
        ? 'A square crystal will not press into a round seat.'
        : 'This case is cut for a square crystal — a round one leaves the corners open.');
    }
    d = Math.abs(p.dia - cs.crystalDia);
    if (d > TOL.crystalMax) return block('Crystal Ø' + p.dia + ' mm against a Ø' + cs.crystalDia + ' mm case seat.');
    if (d > TOL.crystal) return warn('Sits ' + d.toFixed(2) + ' mm off the seat — check the gasket.');
    if (p.style === 'domed' && cs.height < 11) return warn('Domed crystal adds height to a slim case.');
    return ok();
  }

  if (cat === 'crown') {
    if (!cs) return ok();
    if (p.thread !== cs.crownThread) {
      return block('Wrong thread — this case takes a ' + threadLabel(cs.crownThread) + ' tube.');
    }
    /* Guards leave room for a normal crown and no more: the trade sells the big ones for
     * cases without them. */
    if (cs.guards && p.dia > TOL.crownGuard) {
      return warn('An ' + Number(p.dia).toFixed(1) + ' mm crown is wider than the guards on this case — it will not sit between them.');
    }
    /* The tube decides how a crown seals: a screw-down crown on a push-pull tube just pushes
     * in, and a push-pull crown on a screw tube loses the diver's seal. Both fit, so warn. */
    if (p.fitting && cs.crownTube && p.fitting !== cs.crownTube) {
      return warn(p.fitting === 'screw'
        ? 'A screw-down crown on this push-pull case — the tube is not threaded, so it will only push in.'
        : 'This case is cut for a screw-down crown; a push-pull one fits but loses that seal.');
    }
    /* A crown is a knob on the side of the case, and past a fifth of the case's own width it
     * starts to read as the point of the watch rather than a part of it. It still fits, and it
     * is a look some builds want, so this only ever warns — an 8 mm crown on a 34 mm case is
     * 24% of it, which was going unmentioned. */
    if (p.dia && cs.dia && p.dia / cs.dia > TOL.crownShare) {
      return warn('An ' + Number(p.dia).toFixed(1) + ' mm crown on a Ø' + cs.dia + ' mm case is ' +
        Math.round(p.dia / cs.dia * 100) + '% of its width — large for the case, fine if that is the look.');
    }
    return ok();
  }

  if (cat === 'strap') {
    if (!cs) return ok();
    d = Math.abs(p.lugWidth - cs.lugWidth);
    if (d > TOL.lug) return block('Strap is ' + p.lugWidth + ' mm; the lugs are ' + cs.lugWidth + ' mm.');
    if (d > 0) return warn('Squeezed into ' + cs.lugWidth + ' mm lugs — a ' + cs.lugWidth + ' mm strap sits better.');
    return ok();
  }

  return ok();
}

/* After a change, unset anything that can no longer fit. Returns what was removed. */
function autoPrune(state, skipCat) {
  var removed = [];
  var passes = 0;

  while (passes < 3) {
    var changed = false;
    for (var i = 0; i < CATEGORIES.length; i++) {
      var c = CATEGORIES[i];
      if (c.key === skipCat && passes === 0) continue;
      var p = partOf(state, c.key);
      if (!p) continue;
      var r = compat(c.key, p, state);
      if (r.level === 'block') {
        removed.push({ cat: c.key, label: c.label, name: p.name, msg: r.msg });
        state[c.key] = null;
        changed = true;
      }
    }
    passes++;
    if (!changed) break;
  }
  return removed;
}

/* What a strap is cut to, in the words the parts list and the sheet use: the width at the
 * lugs, the width it narrows to at the buckle, how thick it is and how it fixes. */
function strapDetail(p) {
  if (!p) return '';
  var bits = [];
  if (p.lugWidth) {
    bits.push(p.buckleWidth && p.buckleWidth !== p.lugWidth
      ? p.lugWidth + ' → ' + p.buckleWidth + ' mm'
      : p.lugWidth + ' mm');
  }
  if (p.thickness) bits.push(Number(p.thickness).toFixed(1) + ' mm thick');
  if (p.quickRelease) bits.push('quick release');
  return bits.join(' · ');
}

/* The case's own headline figures for the parts list. A shape only shows when it is not the
 * round default, so the sheet does not repeat "round" on thirty cases. */
function caseDetail(p) {
  if (!p) return '';
  var bits = [];
  if (p.dia) bits.push('Ø' + p.dia + ' mm');
  if (p.height) bits.push(Number(p.height).toFixed(1) + ' mm thick');
  if (p.shape && p.shape !== 'round') bits.push(p.shape);
  return bits.join(' · ');
}

/* How wide a crown is and how it seals, in the words the parts list uses. */
/* The four crown profiles the research sells. A crown's shape is drawn on the canvas and
 * said in the parts list and the sheet, the same way its diameter and fitting are; unlike
 * those two it never decides whether the crown fits. */
var CROWN_SHAPES = [
  { key: 'coin', label: 'coin edge' },
  { key: 'knurled', label: 'knurled' },
  { key: 'onion', label: 'onion' },
  { key: 'diamond', label: 'diamond' }
];

function crownShapeKey(p) {
  var k = p && p.shape;
  return CROWN_SHAPES.some(function (s) { return s.key === k; }) ? k : 'knurled';
}

function crownShapeLabel(p) {
  var k = crownShapeKey(p);
  var hit = CROWN_SHAPES.filter(function (s) { return s.key === k; })[0];
  return hit ? hit.label : k;
}

function crownDetail(p) {
  if (!p) return '';
  var bits = [];
  if (p.dia) bits.push(Number(p.dia).toFixed(1) + ' mm');
  if (p.fitting) bits.push(p.fitting === 'screw' ? 'screw-down' : 'push-pull');
  if (p.shape) bits.push(crownShapeLabel(p));
  return bits.join(' · ');
}

/* What an insert is made of and how it meets the glass, in the words the parts list and
 * the sheet use. */
function bezelDetail(p) {
  if (!p) return '';
  var bits = [];
  if (p.material) bits.push(p.material);
  if (p.scale !== 'none') bits.push(p.profile === 'slope' ? 'sloped insert' : 'flat insert');
  /* The opening is the number the chapter-ring check reads, so it travels with the part. */
  if (p.opening) bits.push('Ø' + p.opening + ' opening');
  return bits.join(' · ');
}

/* A dial carries the maker's own spec line, and where the movement drives registers that
 * line names what each one does — the sheet and the card read the same words. */
function dialDetail(p) {
  return p && p.spec ? p.spec : '';
}

/* What a spacer adapter bridges, in the words the parts list uses. */
function adapterDetail(p) {
  if (!p) return '';
  return (p.from && p.to) ? familyLabel(p.from) + ' to ' + familyLabel(p.to) : '';
}

/* The fit check as one sentence, for a screen reader. The panel's notes are redrawn on every
 * change, so the note list is not a live region and a blocked or warned build would pass in
 * silence for anyone not looking at it. This is the one line that is announced: how many parts
 * are at the worst level, and the first reason. A clean bench says so in as few words. */
/* The clauses a fit result reads as: one per thing to fix, in the order the eye meets them.
 * Empty on a clean bench, so the caller says that in its own words. A warning can be about one
 * part or about the stack of hands across several, and calling the stack "1 part" would name
 * the wrong thing: it is the height of four parts together. Each clause is a subject and its
 * verb, so the sentence stays true whatever is on the bench. */
function fitClauses(notes) {
  var list = Array.isArray(notes) ? notes : [];
  var blocks = list.filter(function (n) { return n && n.level === 'block'; });
  var warns = list.filter(function (n) { return n && n.level === 'warn'; });
  var partWarns = warns.filter(function (n) { return n && n.kind !== 'stack'; }).length;
  var stackWarns = warns.length - partWarns;
  var clauses = [];
  if (blocks.length) {
    clauses.push(blocks.length === 1 ? '1 part blocks the design' : blocks.length + ' parts block the design');
  }
  if (partWarns) clauses.push(partWarns === 1 ? '1 part needs a check' : partWarns + ' parts need a check');
  if (stackWarns) clauses.push('the hand stack needs a check');
  return clauses;
}

function fitSay(notes) {
  var list = Array.isArray(notes) ? notes : [];
  var blocks = list.filter(function (n) { return n && n.level === 'block'; });
  var warns = list.filter(function (n) { return n && n.level === 'warn'; });
  var clauses = fitClauses(list);
  if (!clauses.length) return 'Fit check: everything on the bench fits.';
  return 'Fit check: ' + clauses.join(' and ') + '. ' + String((blocks[0] || warns[0]).text || '');
}

/* ---------------- prices ---------------- */

/* Every price is an estimate with a date on it. A part says when its own price was checked;
 * with no date of its own it is as fresh as the catalogue's PRICES_CHECKED, which is when the
 * bulk of them were read. The parts list, the copy-out and the build sheet all name the
 * oldest date on the bench, because that is the one the total is only as good as. */
var PRICE_FRESH_DAYS = 183;   // about six months

function priceCheckedOf(p) {
  var own = p && typeof p.checked === 'string' ? p.checked : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(own)) return own;
  var fallback = typeof PRICES_CHECKED === 'string' ? PRICES_CHECKED : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(fallback) ? fallback : '';
}

/* How many days ago an ISO date was, or null when it is not one. Read as UTC midnight on
 * purpose: `new Date('2026-12-08')` is also UTC, so a machine west of Greenwich would call
 * it the day before. `now` is passed in where a checks needs a fixed answer. */
function isoDateAge(iso, now) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  var then = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor(((now == null ? Date.now() : now) - then) / 86400000);
}

/* Past about six months a price is worth re-reading before a build is budgeted on it. */
function priceStale(iso, now) {
  var days = isoDateAge(iso, now);
  return days != null && days > PRICE_FRESH_DAYS;
}

/* A part's price, supplier and date as the user last checked them against the supplier. The
 * notes live in the saved state, keyed by part id, so the catalogue stays shipped data and a
 * recheck is the user's own layer on top of it — the total, the suppliers row and the build
 * sheet all read the same answer. Only a complete note counts: a price above zero, a supplier
 * and a real date. */
function priceCheckedPart(state, p) {
  if (!p || !state || !state.priceChecks || typeof state.priceChecks !== 'object') return p;
  var mine = state.priceChecks[p.id];
  if (!mine || typeof mine !== 'object') return p;
  var out = Object.assign({}, p);
  var price = Number(mine.price);
  if (isFinite(price) && price > 0) { out.price = price; out.quote = false; }
  if (typeof mine.supplier === 'string' && mine.supplier.trim()) out.supplier = mine.supplier.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(mine.checked || ''))) out.checked = mine.checked;
  out.rechecked = true;
  return out;
}

/* Priced bill of materials. */
function pricedList(state, includeTools) {
  var lines = [];
  var total = 0;
  var oldest = '';

  for (var i = 0; i < CATEGORIES.length; i++) {
    var c = CATEGORIES[i];
    var p = priceCheckedPart(state, partOf(state, c.key));
    if (p) {
      var checked = priceCheckedOf(p);
      if (!p.quote && checked && (!oldest || checked < oldest)) oldest = checked;
      lines.push({ cat: c.key, label: c.label, name: p.name, id: p.id, supplier: p.supplier, price: p.price,
        quote: !!p.quote, url: p.url || '', checked: checked, rechecked: !!p.rechecked,
        detail: c.key === 'strap' ? strapDetail(p) : c.key === 'bezel' ? bezelDetail(p) :
          c.key === 'crown' ? crownDetail(p) : c.key === 'case' ? caseDetail(p) :
            c.key === 'dial' ? dialDetail(p) : c.key === 'adapter' ? adapterDetail(p) : '' });
      total += p.price;
    } else {
      lines.push({ cat: c.key, label: c.label, name: null, missing: c.required });
    }
  }

  if (includeTools) {
    for (var t = 0; t < CATALOG.tools.length; t++) {
      var tool = priceCheckedPart(state, CATALOG.tools[t]);
      var toolChecked = priceCheckedOf(tool);
      if (toolChecked && (!oldest || toolChecked < oldest)) oldest = toolChecked;
      lines.push({ cat: 'tool', label: 'Tool', name: tool.name, id: tool.id, supplier: tool.supplier,
        price: tool.price, tool: true, checked: toolChecked, rechecked: !!tool.rechecked });
      total += tool.price;
    }
  }

  return { lines: lines, total: total, checked: oldest };
}

/* What a case spends below the dial on a thin build: caseback floor and gasket. Derived
 * from the published figures for the slimmest real NH case — 10.0 mm overall less 7.59 mm
 * of movement and hand stack, a 1.2 mm crystal and the usual 0.4 mm dial leaves about
 * 0.2 mm of hand clearance, which is exactly where the makers say it gets tight. */
var CASEBACK_FLOOR = 0.8;
var DIAL_THICKNESS = 0.4;

/* The part of a crystal that sits down inside the seat. A dome or a box adds its height
 * above the case rim (buildHeight) rather than into the well over the hands. */
function crystalSeat(cr) {
  if (!cr) return 0;
  var t = cr.t || 1.2;
  if (cr.style === 'domed') return t - 0.8;
  if (cr.style === 'box') return t - 1.1;
  return t;
}

/* How much room the tallest hand leaves under the crystal, or null until the bench has a
 * case, a movement, a hand set and a crystal to measure. This is a warning and never a
 * block: the maker's figures are nominal, and a domed crystal buys a little room.
 *
 *   clearance = case height − caseback floor − movement height − dial − applied index height
 *               − published hand stack − crystal seat
 *
 * The dial carries `indexHeight` only when it draws applied markers (customDialPart sets it
 * to 0 otherwise), so printed dials and catalogue dials keep their old clearance.
 *
 * The hand stack is the movement's own, from the maker drawings (2.267 mm for the NH35 / 36
 * / 38, 2.667 mm for the NH34's fourth pinion, 2.10 for the Miyota 9015, 1.73 for the Miyota
 * 8215 from its 7.40 mm overall height), not a figure per
 * hand set: a set sits on those pinions, so its lume and shape add nothing the drawings
 * do not already have. */
function handClearance(state) {
  var cs = partOf(state, 'case');
  var mv = partOf(state, 'movement');
  var hd = partOf(state, 'hands');
  var cr = partOf(state, 'crystal');
  if (!cs || !mv || !hd || !cr) return null;
  var stack = (mv.stack == null ? (mv.gmt ? 2.67 : 2.27) : mv.stack);
  var dp = partOf(state, 'dial');
  var appliedHeight = dp && isFinite(Number(dp.indexHeight)) ? Math.max(0, Number(dp.indexHeight)) : 0;
  var room = cs.height - CASEBACK_FLOOR - mv.height - DIAL_THICKNESS - appliedHeight - stack - crystalSeat(cr);
  room = Math.round(room * 100) / 100;
  return {
    mm: room,
    warn: room < TOL.handClear,
    msg: room < 0
      ? 'The tallest hand has ' + Math.abs(room).toFixed(1) + ' mm more stack than the case has room for, so it would sit in the crystal. A taller case or a lower hand set is the way out.'
      : 'Only ' + (room < 0.1 ? room.toFixed(2) : room.toFixed(1)) + ' mm left over the tallest hand, and 0.4 mm is the safe minimum. A domed crystal or a lower hand set buys room.'
  };
}

/* Rough overall thickness, for the readout. */
function buildHeight(state) {
  var cs = partOf(state, 'case');
  var cr = partOf(state, 'crystal');
  if (!cs) return null;
  var h = cs.height;
  if (cr && cr.style === 'domed') h += 0.8;
  if (cr && cr.style === 'box') h += 1.1;
  return Math.round(h * 10) / 10;
}

/* Undo and redo history for the build bench. Snapshots are opaque to this module: the app
 * passes a copy of the saved state before a change, and `undo(current)` returns the snapshot
 * to restore while putting `current` on the redo stack (and the other way round for `redo`).
 * The past is capped at `limit` entries (30 by default). A change carrying the same `group`
 * key within `mergeMs` joins the step before it, so a drag or a run of typing is one undo. */
function createBenchHistory(options) {
  var opt = options || {};
  var limit = Math.max(1, Math.floor(Number(opt.limit) || 30));
  var mergeMs = Math.max(0, Number(opt.mergeMs == null ? 800 : opt.mergeMs));
  var clock = typeof opt.now === 'function' ? opt.now : function () { return Date.now(); };
  var past = [];
  var future = [];
  var lastGroup = null;
  var lastAt = -Infinity;

  function copy(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function same(a, b) {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }
  function clear() {
    past = [];
    future = [];
    lastGroup = null;
    lastAt = -Infinity;
  }
  function record(snapshot, label, group) {
    var now = clock();
    var key = group == null ? null : String(group);
    if (key !== null && lastGroup === key && lastAt !== -Infinity && now - lastAt <= mergeMs) {
      lastAt = now;
      return false;
    }
    if (past.length && same(past[past.length - 1].snapshot, snapshot)) {
      lastGroup = key;
      lastAt = now;
      return false;
    }
    past.push({ snapshot: copy(snapshot), label: String(label || 'the last change') });
    if (past.length > limit) past.shift();
    future = [];
    lastGroup = key;
    lastAt = now;
    return true;
  }
  function undo(current) {
    if (!past.length) return null;
    var entry = past.pop();
    future.push({ snapshot: copy(current), label: entry.label });
    lastGroup = null;
    lastAt = -Infinity;
    return { state: copy(entry.snapshot), label: entry.label };
  }
  function redo(current) {
    if (!future.length) return null;
    var entry = future.pop();
    past.push({ snapshot: copy(current), label: entry.label });
    if (past.length > limit) past.shift();
    lastGroup = null;
    lastAt = -Infinity;
    return { state: copy(entry.snapshot), label: entry.label };
  }
  return {
    record: record,
    undo: undo,
    redo: redo,
    clear: clear,
    canUndo: function () { return past.length > 0; },
    canRedo: function () { return future.length > 0; },
    undoLabel: function () { return past.length ? past[past.length - 1].label : ''; },
    redoLabel: function () { return future.length ? future[future.length - 1].label : ''; },
    size: function () { return past.length; }
  };
}
