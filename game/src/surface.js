// DRIFTLINE — surface.js
// SURFACE MODE: at a landed site the Kestrel puts its rover down and drives.
// The painted surface pays better than any orbit scan — but every metre out
// is a metre owed back, and the RETURN COST is always on screen, in numbers.
// A site landed on unscanned is VEILED: its surface starts under fog and its
// finds pay double — the veil only ever lifts for a crew that lands.
import { SURFACE } from './config.js';
import { makeRng } from './random.js';
import { hazardActive } from './hazards.js';

// What the ground holds, per world type: names and science for the rover's finds.
// Six forms per family (v-next+ — the Atlas grew to 48 kinds); a landing
// uncovers four of the six, drawn by the seed, so two surveys of the same
// world do not walk the same ground.
export const SURFACE_FINDS = {
  terran: ['Glass Coral Shard', 'Tide-Pool Lens', 'Reef Song Conch', 'Sunken Survey Bell', 'Harbour Anchor', 'Stormglass Orb'],
  ember: ['Obsidian Psalm', 'Cooling Vent Pearl', 'Basalt Choir Stone', 'Emberglass Flower', 'Magma Heartstone', 'Ashen Lyre'],
  ice: ['Choir Ice Core', 'Frozen Bell', 'Singer’s Breath Crystal', 'Deep Note Shard', 'Aurora Prism', 'Frost Antler'],
  garden: ['Sail-Leaf Cutting', 'Birdsong Seed Vault', 'Root Chart Fragment', 'Pollen Lantern', 'Amber Dewdrop', 'Sunpetal Crown'],
  relic: ['Cartographer’s Compass', 'Sealed Star Atlas', 'Ghost Transponder', 'First Chart Plate', 'Brass Astrolabe', 'Sealed Orders'],
  wreck: ['Black Box Petal', 'Crew Relic Casket', 'Manifest Key', 'Signal Mirror', 'Officer’s Sabre', 'Drowned Ring'],
  cache: ['Reserve Cell', 'Sealed Fuel Heart', 'Cold-Store Ampoule', 'Pantry Reserve Drum', 'Emergency Beacon', 'Ignition Coil'],
  cradle: ['Cradle Seed', 'First Light Shard', 'Hearth Compass', 'Answering Stone', 'Pilgrim’s Staff', 'Dawn Herald'],
};

export const FIND_RARITY = ['COMMON', 'RARE', 'RARE', 'EPIC', 'EPIC', 'LEGENDARY'];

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

/** Ground height (px above the surface floor) at world x — seeded, smooth. */
export function groundH(surf, x) {
  return 26 + Math.sin(x * 0.004 + surf.seedPhase) * 16 + Math.sin(x * 0.013 + surf.seedPhase * 2) * 7;
}

/** Build the surface scene for a site. Deterministic from seed + site id. */
export function makeSurface(state, site) {
  const rng = makeRng(state.seed * 131 + site.id * 977 + 7);
  const veiled = !site.scanned;
  const names = SURFACE_FINDS[site.type] || SURFACE_FINDS.terran;
  // Four of the family's six forms lie on this ground, drawn by the seed;
  // a find's form index is its Atlas cell, whichever four the draw picked.
  const forms = rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, SURFACE.findsPerSite);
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
  return {
    siteId: site.id,
    siteName: site.name,
    siteType: site.type,
    spriteKey: site.spriteKey || site.type,
    veiled,
    husked: !!(hz && hz.id === 'husk'),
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
      state.fuel = Math.max(0, state.fuel - SURFACE.burnPerSec * dt);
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
      // The Atlas takes note: this kind (family x form) has been MET.
      state.kindsMet = state.kindsMet || {};
      state.kindsMet[`${surf.siteType}:${f.i}`] = true;
      state.surfTaken = state.surfTaken || {};
      state.surfTaken[surf.siteId] = state.surfTaken[surf.siteId] || [];
      state.surfTaken[surf.siteId].push(f.i);
      state.log.push(`DAY ${state.day} — Surface of ${surf.siteName}: ${f.name} (+${pay} SCIENCE)`);
      return f;
    }
  }
  return null;
}

/** Is the rover home, at the lander? */
export function atLander(surf) {
  return surf.rover.x <= surf.landerX + 34;
}
