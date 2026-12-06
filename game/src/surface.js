// DRIFTLINE — surface.js
// SURFACE MODE: at a landed site the Kestrel puts its rover down and drives.
// The painted surface pays better than any orbit scan — but every metre out
// is a metre owed back, and the RETURN COST is always on screen, in numbers.
// A site landed on unscanned is VEILED: its surface starts under fog and its
// finds pay double — the veil only ever lifts for a crew that lands.
import { SURFACE } from './config.js';
import { makeRng } from './random.js';
import { hazardActive } from './hazards.js';
import { bankMaterial } from './materials.js';

// What the ground holds, per world type: names and science for the rover's finds.
// Twelve forms per family (the R3 scale package — the Atlas grew to 96
// kinds); a landing uncovers four of the twelve, drawn by the seed, so two
// surveys of the same world do not walk the same ground.
export const SURFACE_FINDS = {
  terran: ['Glass Coral Shard', 'Tide-Pool Lens', 'Reef Song Conch', 'Sunken Survey Bell', 'Harbour Anchor', 'Stormglass Orb', 'Chart in a Bottle', 'Breakwater Lantern', 'Salt Psalm Stone', 'Drowned Sextant', 'Kelp Mantle', 'Estuary Pearl'],
  ember: ['Obsidian Psalm', 'Cooling Vent Pearl', 'Basalt Choir Stone', 'Emberglass Flower', 'Magma Heartstone', 'Ashen Lyre', 'Slag Choir Bell', 'Vent Song Flute', 'Pyre Seal', 'Furnace Heart', 'Ashen Diadem', 'Coal Psalm'],
  ice: ['Choir Ice Core', 'Frozen Bell', 'Singer’s Breath Crystal', 'Deep Note Shard', 'Aurora Prism', 'Frost Antler', 'Sleet Psalm', 'Under-Ice Lantern', 'Glacier Heart', 'Rime Flute', 'Frost Diadem', 'Deep Choir Stone'],
  garden: ['Sail-Leaf Cutting', 'Birdsong Seed Vault', 'Root Chart Fragment', 'Pollen Lantern', 'Amber Dewdrop', 'Sunpetal Crown', 'Fern Psalm', 'Orchard Keeper’s Key', 'Vine Chart', 'Dew Orb', 'Thorn Diadem', 'Pollen Psalm'],
  relic: ['Cartographer’s Compass', 'Sealed Star Atlas', 'Ghost Transponder', 'First Chart Plate', 'Brass Astrolabe', 'Sealed Orders', 'Archive Psalm', 'Echo Stone', 'Second Chart Plate', 'Pilgrim’s Seal', 'Ghost Lantern', 'Star Tablet'],
  wreck: ['Black Box Petal', 'Crew Relic Casket', 'Manifest Key', 'Signal Mirror', 'Officer’s Sabre', 'Drowned Ring', 'Comet Psalm Shard', 'Widow’s Lantern', 'Rust Psalm', 'Grave Orbit Stone', 'Ashen Manifest', 'Pale Psalm Bell'],
  cache: ['Reserve Cell', 'Sealed Fuel Heart', 'Cold-Store Ampoule', 'Pantry Reserve Drum', 'Emergency Beacon', 'Ignition Coil', 'Depot Seal', 'Cold Psalm Vial', 'Reserve Lantern', 'Last Cell', 'Pantry Psalm', 'Vault Coil'],
  cradle: ['Cradle Seed', 'First Light Shard', 'Hearth Compass', 'Answering Stone', 'Pilgrim’s Staff', 'Dawn Herald', 'Gate Psalm', 'First Light Bell', 'Hearth Stone', 'Dawn Diadem', 'Pilgrim’s Psalm', 'Answering Bell'],
};

export const FIND_RARITY = ['COMMON', 'RARE', 'RARE', 'EPIC', 'EPIC', 'LEGENDARY', 'COMMON', 'RARE', 'EPIC', 'RARE', 'EPIC', 'LEGENDARY'];

// Every find has its OWN icon — a silhouette you can tell apart in a still
// frame (Cio, 5 Dec): a conch is not a re-tinted crystal. The kind is fixed
// per find name, and its colours come from the world's theme below.
export const FIND_ICONS = {
  'Glass Coral Shard': 'coral',
  'Tide-Pool Lens': 'lens',
  'Reef Song Conch': 'conch',
  'Sunken Survey Bell': 'divingbell',
  'Obsidian Psalm': 'tablet',
  'Cooling Vent Pearl': 'pearl',
  'Basalt Choir Stone': 'monolith',
  'Emberglass Flower': 'emberflower',
  'Choir Ice Core': 'core',
  'Frozen Bell': 'icebell',
  'Singer’s Breath Crystal': 'breathcrystal',
  'Deep Note Shard': 'noteshard',
  'Sail-Leaf Cutting': 'leaf',
  'Birdsong Seed Vault': 'seedvault',
  'Root Chart Fragment': 'rootmap',
  'Pollen Lantern': 'lantern',
  'Cartographer’s Compass': 'compass',
  'Sealed Star Atlas': 'atlas',
  'Ghost Transponder': 'transponder',
  'First Chart Plate': 'plate',
  'Black Box Petal': 'blackbox',
  'Crew Relic Casket': 'casket',
  'Manifest Key': 'key',
  'Signal Mirror': 'mirror',
  'Reserve Cell': 'cell',
  'Sealed Fuel Heart': 'fuelheart',
  'Cold-Store Ampoule': 'ampoule',
  'Pantry Reserve Drum': 'drum',
  'Cradle Seed': 'cradleseed',
  'First Light Shard': 'lightshard',
  'Hearth Compass': 'hearth',
  'Answering Stone': 'answeringstone',
  'Harbour Anchor': 'anchor',
  'Stormglass Orb': 'orb',
  'Magma Heartstone': 'heartstone',
  'Ashen Lyre': 'lyre',
  'Aurora Prism': 'prism',
  'Frost Antler': 'antler',
  'Amber Dewdrop': 'dewdrop',
  'Sunpetal Crown': 'crown',
  'Brass Astrolabe': 'astrolabe',
  'Sealed Orders': 'scroll',
  'Officer’s Sabre': 'sabre',
  'Drowned Ring': 'ring',
  'Emergency Beacon': 'beacon',
  'Ignition Coil': 'coil',
  'Pilgrim’s Staff': 'staff',
  'Dawn Herald': 'dawnbell',
  // Forms VII–XII (the R3 scale package): the second six of every family,
  // each with its own silhouette in the same hand as the first six.
  'Chart in a Bottle': 'bottle',
  'Breakwater Lantern': 'harbourlantern',
  'Salt Psalm Stone': 'saltstone',
  'Drowned Sextant': 'sextant',
  'Kelp Mantle': 'kelp',
  'Estuary Pearl': 'estuarypearl',
  'Slag Choir Bell': 'slagbell',
  'Vent Song Flute': 'flute',
  'Pyre Seal': 'pyreseal',
  'Furnace Heart': 'furnaceheart',
  'Ashen Diadem': 'diadem',
  'Coal Psalm': 'coalpsalm',
  'Sleet Psalm': 'sleetpsalm',
  'Under-Ice Lantern': 'undericelantern',
  'Glacier Heart': 'glacierheart',
  'Rime Flute': 'rimeflute',
  'Frost Diadem': 'frostdiadem',
  'Deep Choir Stone': 'deepstone',
  'Fern Psalm': 'fern',
  'Orchard Keeper’s Key': 'orchardkey',
  'Vine Chart': 'vinechart',
  'Dew Orb': 'deworb',
  'Thorn Diadem': 'thorndiadem',
  'Pollen Psalm': 'pollenpsalm',
  'Archive Psalm': 'archivepsalm',
  'Echo Stone': 'echostone',
  'Second Chart Plate': 'secondplate',
  'Pilgrim’s Seal': 'pilgrimseal',
  'Ghost Lantern': 'ghostlantern',
  'Star Tablet': 'startablet',
  'Comet Psalm Shard': 'cometshard',
  'Widow’s Lantern': 'widowlantern',
  'Rust Psalm': 'rustpsalm',
  'Grave Orbit Stone': 'gravestone',
  'Ashen Manifest': 'manifest',
  'Pale Psalm Bell': 'palebell',
  'Depot Seal': 'depotseal',
  'Cold Psalm Vial': 'vial',
  'Reserve Lantern': 'reservelantern',
  'Last Cell': 'lastcell',
  'Pantry Psalm': 'pantrypsalm',
  'Vault Coil': 'vaultcoil',
  'Gate Psalm': 'gatepsalm',
  'First Light Bell': 'firstbell',
  'Hearth Stone': 'hearthstone',
  'Dawn Diadem': 'dawndiadem',
  'Pilgrim’s Psalm': 'pilgrimspsalm',
  'Answering Bell': 'answeringbell',
};

// The surface's own colours per world type: the terrain band the rover
// drives on, its lit rim, and the two tones its find icons are drawn in.
// One light, eight grounds — a landing reads as its planet at a glance.
export const SURFACE_THEMES = {
  terran: { top: 'rgba(24, 110, 128, 0.88)', mid: '#0C4A5E', bottom: '#062A3E', rim: 'rgba(168, 240, 235, 0.8)', icon: '#5FE8DC', accent: '#FFD98A' },
  ember: { top: 'rgba(96, 34, 14, 0.9)', mid: '#38120A', bottom: '#180604', rim: 'rgba(255, 138, 42, 0.85)', icon: '#FF8A2A', accent: '#FFE9A8' },
  ice: { top: 'rgba(64, 120, 170, 0.88)', mid: '#1D4468', bottom: '#0A2038', rim: 'rgba(214, 246, 255, 0.9)', icon: '#AEEBFF', accent: '#FFFFFF' },
  garden: { top: 'rgba(26, 96, 52, 0.88)', mid: '#0E4026', bottom: '#062315', rim: 'rgba(168, 255, 196, 0.8)', icon: '#7DEFA8', accent: '#FFE066' },
  relic: { top: 'rgba(140, 96, 40, 0.88)', mid: '#6B421C', bottom: '#2E1C0A', rim: 'rgba(255, 220, 150, 0.85)', icon: '#FFCE7A', accent: '#FFF3D6' },
  wreck: { top: 'rgba(110, 52, 36, 0.9)', mid: '#4E2418', bottom: '#22100A', rim: 'rgba(255, 170, 130, 0.8)', icon: '#FF9A6A', accent: '#D8DEE6' },
  cache: { top: 'rgba(52, 74, 102, 0.9)', mid: '#24344A', bottom: '#0D1622', rim: 'rgba(170, 205, 240, 0.8)', icon: '#9CC4F0', accent: '#FFB84D' },
  cradle: { top: 'rgba(150, 110, 70, 0.88)', mid: '#7A5A30', bottom: '#33240F', rim: 'rgba(255, 240, 200, 0.9)', icon: '#FFE9A8', accent: '#FFFFFF' },
};

// GROUND HAZARDS (the R3 sprint): every drive crosses seeded fields of
// spires, shards or vents — named per world family below. In a field the
// rover burns SURFACE.hazardBurn times the drive rate and the ground drags
// at its wheels; the field is drawn on the ground and named on the strip,
// so the price is always visible before it is paid. Not to be confused
// with the orbit hazards of hazards.js: those bill the flight, these bill
// the drive.
export const GROUND_HAZARDS = {
  terran: 'GLASS REEF SPIKES',
  ember: 'VENT SPIRES',
  ice: 'RIME SPIKES',
  garden: 'THORN BEDS',
  relic: 'ARC SPIRES',
  wreck: 'HULL SHARDS',
  cache: 'CELL VENTS',
  cradle: 'GATE SPIRES',
};

// The four lightings of a surface (SURFACE.variants): hue turns of the
// world's own theme, so a site's ground and sky read as the same planet
// under a different sun-side — variant 0 is the theme exactly as painted.
// The turns stay inside the family's colour range (see BACKDROP_TURNS in
// sprites.js): an ember ground stays ember under all four lightings.
const VARIANT_TURNS = [0, -12, 14, 26];

function shiftColor(color, deg) {
  if (!deg) return color;
  let r; let g; let b; let a = null;
  if (color.startsWith('#')) {
    r = parseInt(color.slice(1, 3), 16); g = parseInt(color.slice(3, 5), 16); b = parseInt(color.slice(5, 7), 16);
  } else {
    const m = color.match(/[\d.]+/g).map(Number);
    [r, g, b] = m; a = m.length > 3 ? m[3] : null;
  }
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2 / 255;
  let h = 0; const d = mx - mn;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  const s = d ? (l > 0.5 ? d / (510 - mx - mn) : d / (mx + mn)) : 0;
  h = (h + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const mm = l - c / 2;
  let rr = 0; let gg = 0; let bb = 0;
  if (h < 60) { rr = c; gg = x; } else if (h < 120) { rr = x; gg = c; }
  else if (h < 180) { gg = c; bb = x; } else if (h < 240) { gg = x; bb = c; }
  else if (h < 300) { rr = x; bb = c; } else { rr = c; bb = x; }
  const R = Math.round((rr + mm) * 255); const G = Math.round((gg + mm) * 255); const B = Math.round((bb + mm) * 255);
  return a === null ? `rgb(${R}, ${G}, ${B})` : `rgba(${R}, ${G}, ${B}, ${a})`;
}

/** A world family's surface theme under one of its four lightings. */
export function surfaceThemeFor(type, variant) {
  const base = SURFACE_THEMES[type] || SURFACE_THEMES.terran;
  const deg = VARIANT_TURNS[((variant % SURFACE.variants) + SURFACE.variants) % SURFACE.variants] || 0;
  if (!deg) return base;
  return {
    top: shiftColor(base.top, deg), mid: shiftColor(base.mid, deg), bottom: shiftColor(base.bottom, deg),
    rim: shiftColor(base.rim, deg), icon: shiftColor(base.icon, deg), accent: shiftColor(base.accent, deg),
  };
}

/** Ground height (px above the surface floor) at world x — seeded, smooth. */
export function groundH(surf, x) {
  return 26 + Math.sin(x * 0.004 + surf.seedPhase) * 16 + Math.sin(x * 0.013 + surf.seedPhase * 2) * 7;
}

/** Build the surface scene for a site. Deterministic from seed + site id. */
export function makeSurface(state, site) {
  const rng = makeRng(state.seed * 131 + site.id * 977 + 7);
  const veiled = !site.scanned;
  const names = SURFACE_FINDS[site.type] || SURFACE_FINDS.terran;
  // Four of the family's twelve forms lie on this ground, drawn by the seed;
  // a find's form index is its Atlas cell, whichever four the draw picked.
  const forms = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).slice(0, SURFACE.findsPerSite);
  const finds = forms.map((fi, k) => ({
    i: fi,
    name: names[fi],
    x: 480 + k * 430 + rng.range(-70, 70),
    // The price of a find stacks, in the open: base 15-45, x2 on a VEILED
    // world, x the site's ring multiplier (Ring 4 ground pays x8).
    science: rng.int(15, 45) * (veiled ? SURFACE.veiledBonus : 1) * (site.mult || 1),
    rarity: FIND_RARITY[fi],
    taken: !!((state.surfTaken || {})[site.id] || []).includes(fi),
  }));
  // A HUSK FIELD over this world (hazards.js) halves what the ground pays
  // until the crew owns the HOLD. Read here, once, at the drop.
  const hz = hazardActive(state, site);
  // GROUND HAZARDS: two seeded fields on the drive, clear of the lander —
  // the same fields on every visit to this world (the seed is the site's).
  const hazardName = GROUND_HAZARDS[site.type] || GROUND_HAZARDS.terran;
  const hazards = [];
  for (let k = 0; k < 2; k += 1) {
    const hx = 560 + k * 620 + rng.range(-90, 90);
    const hw = rng.range(90, 150);
    hazards.push({ x0: hx, x1: hx + hw, name: hazardName });
  }
  return {
    siteId: site.id,
    siteName: site.name,
    siteType: site.type,
    spriteKey: site.spriteKey || site.type,
    veiled,
    husked: !!(hz && hz.id === 'husk'),
    // This world's own lighting of its family's surface (SURFACE.variants):
    // fixed per site, so the ground the title counts is the ground flown.
    variant: ((site.id % SURFACE.variants) + SURFACE.variants) % SURFACE.variants,
    hazards,
    inHazard: null,
    seedPhase: rng.range(0, Math.PI * 2),
    rover: { x: 130, vx: 0, dir: 1 },
    landerX: 130,
    finds,
    driven: 0, // metres out, for the fog on a veiled surface
    time: 0,
  };
}

/** Fuel the drive back to the lander costs, right now. Always computable. */
export function returnCost(surf) {
  return Math.max(0, Math.ceil((surf.rover.x - surf.landerX) / SURFACE.returnDiv));
}

/** Can the rover still afford to come home? */
export function canReturn(state, surf) {
  return returnCost(surf) < state.fuel;
}

/** Advance the rover one step. input: {left, right}. Burns drive fuel. */
export function stepSurface(state, surf, input, dt) {
  const r = surf.rover;
  const ACCEL = 620;
  const MAXV = 235;
  if (input.left) { r.vx -= ACCEL * dt; r.dir = -1; }
  if (input.right) { r.vx += ACCEL * dt; r.dir = 1; }
  if (!input.left && !input.right) r.vx *= Math.max(0, 1 - 6 * dt);
  r.vx = Math.max(-MAXV, Math.min(MAXV, r.vx));
  // In a ground-hazard field the wheels drag: speed bleeds off every step.
  const field = (surf.hazards || []).find((h) => r.x >= h.x0 && r.x <= h.x1) || null;
  surf.inHazard = field ? field.name : null;
  if (field) r.vx *= Math.max(0, 1 - 2.2 * dt);
  // The point of no return is a wall, not a surprise: the rover will not drive
  // past the last metre it can afford to come back from.
  const nextX = r.x + r.vx * dt;
  const probe = { ...surf, rover: { ...r, x: nextX } };
  if (r.vx > 0 && returnCost(probe) >= state.fuel && state.fuel > 0) {
    r.vx = 0;
    surf.blocked = true;
  } else {
    surf.blocked = false;
    if (Math.abs(r.vx) > 4) {
      // The drive's burn — tripled inside a ground-hazard field.
      state.fuel = Math.max(0, state.fuel - SURFACE.burnPerSec * (field ? SURFACE.hazardBurn : 1) * dt);
      surf.driven = Math.max(surf.driven, r.x - surf.landerX);
    }
    r.x = Math.max(70, Math.min(SURFACE.worldW - 60, nextX));
  }
  surf.time += dt;
  return surf;
}

/** Collect any find the rover is touching. Returns the find or null. */
export function collectAt(state, surf) {
  for (const f of surf.finds) {
    if (!f.taken && Math.abs(surf.rover.x - f.x) < 34) {
      f.taken = true;
      // The paid price, modifiers in the open: a HUSK FIELD halves the
      // ground's price; Captain Tomas Rey prices every find a quarter higher.
      let pay = f.science;
      if (surf.husked) pay = Math.floor(pay / 2);
      if (state.captain === 'tomas') pay += Math.round(f.science * 0.25);
      f.paid = pay;
      state.science += pay;
      state.artifacts = (state.artifacts || 0) + 1;
      // The find is also salvage: one unit of its family's MATERIAL banks
      // in the hold (materials.js — 64 kinds across the eight families).
      const mat = bankMaterial(state, surf.siteType, f.i);
      f.material = mat.name;
      // The Atlas takes note: this kind (family x form) has been MET.
      state.kindsMet = state.kindsMet || {};
      state.kindsMet[`${surf.siteType}:${f.i}`] = true;
      state.surfTaken = state.surfTaken || {};
      state.surfTaken[surf.siteId] = state.surfTaken[surf.siteId] || [];
      state.surfTaken[surf.siteId].push(f.i);
      state.log.push(`DAY ${state.day} — Surface of ${surf.siteName}: ${f.name} (+${pay} SCIENCE, +1 ${mat.name.toUpperCase()})`);
      return f;
    }
  }
  return null;
}

/** Is the rover home, at the lander? */
export function atLander(surf) {
  return surf.rover.x <= surf.landerX + 34;
}
