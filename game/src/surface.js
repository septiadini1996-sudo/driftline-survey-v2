// DRIFTLINE — surface.js
// SURFACE MODE: at a landed site the Kestrel puts its rover down and drives.
// The painted surface pays better than any orbit scan — but every metre out
// is a metre owed back, and the RETURN COST is always on screen, in numbers.
// A site landed on unscanned is VEILED: its surface starts under fog and its
// finds pay double — the veil only ever lifts for a crew that lands.
import { SURFACE } from './config.js';
import { makeRng } from './random.js';

// What the ground holds, per world type: names and science for the rover's finds.
export const SURFACE_FINDS = {
  terran: ['Glass Coral Shard', 'Tide-Pool Lens', 'Reef Song Conch', 'Sunken Survey Bell'],
  ember: ['Obsidian Psalm', 'Cooling Vent Pearl', 'Basalt Choir Stone', 'Emberglass Flower'],
  ice: ['Choir Ice Core', 'Frozen Bell', 'Singer’s Breath Crystal', 'Deep Note Shard'],
  garden: ['Sail-Leaf Cutting', 'Birdsong Seed Vault', 'Root Chart Fragment', 'Pollen Lantern'],
  relic: ['Cartographer’s Compass', 'Sealed Star Atlas', 'Ghost Transponder', 'First Chart Plate'],
  wreck: ['Black Box Petal', 'Crew Relic Casket', 'Manifest Key', 'Signal Mirror'],
  cache: ['Reserve Cell', 'Sealed Fuel Heart', 'Cold-Store Ampoule', 'Pantry Reserve Drum'],
  cradle: ['Cradle Seed', 'First Light Shard', 'Hearth Compass', 'Answering Stone'],
};

export const FIND_RARITY = ['COMMON', 'RARE', 'RARE', 'EPIC'];

/** Ground height (px above the surface floor) at world x — seeded, smooth. */
export function groundH(surf, x) {
  return 26 + Math.sin(x * 0.004 + surf.seedPhase) * 16 + Math.sin(x * 0.013 + surf.seedPhase * 2) * 7;
}

/** Build the surface scene for a site. Deterministic from seed + site id. */
export function makeSurface(state, site) {
  const rng = makeRng(state.seed * 131 + site.id * 977 + 7);
  const veiled = !site.scanned;
  const names = SURFACE_FINDS[site.type] || SURFACE_FINDS.terran;
  const finds = names.map((name, i) => ({
    i,
    name,
    x: 480 + i * 430 + rng.range(-70, 70),
    science: rng.int(15, 45) * (veiled ? SURFACE.veiledBonus : 1),
    rarity: FIND_RARITY[i],
    taken: !!((state.surfTaken || {})[site.id] || []).includes(i),
  }));
  return {
    siteId: site.id,
    siteName: site.name,
    siteType: site.type,
    veiled,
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
      state.science += f.science;
      state.artifacts = (state.artifacts || 0) + 1;
      state.surfTaken = state.surfTaken || {};
      state.surfTaken[surf.siteId] = state.surfTaken[surf.siteId] || [];
      state.surfTaken[surf.siteId].push(f.i);
      state.log.push(`DAY ${state.day} — Surface of ${surf.siteName}: ${f.name} (+${f.science} SCIENCE)`);
      return f;
    }
  }
  return null;
}

/** Is the rover home, at the lander? */
export function atLander(surf) {
  return surf.rover.x <= surf.landerX + 34;
}
