// DRIFTLINE — chart.js
// Builds the survey sector from a seed: 24 painted sites on a loose grid across
// the WORLD (bigger than the chart viewport — the camera pans), THE CRADLE
// always at the far edge, plus the solar wind for the day.
import { WORLD, SITE_TYPES, RING_MULT } from './config.js';
import { makeRng } from './random.js';

const SITE_NAMES = {
  terran: ['VEY', 'TALOS', 'MERIDIAN', 'AURELIA'],
  ember: ['CINDRA', 'PYRE', 'BRIMSTONE'],
  ice: ['HALCYON', 'FROSTBITE', 'WINTERDEEP'],
  garden: ['EDENFALL', 'VERDANT', 'LOOMFIELD'],
  relic: ['THE RELIC', 'OLD LIGHT', 'FIRST SPIRE'],
  wreck: ['HOLLOW KESTREL', 'SILENT ARGENT', 'PALE CINDER'],
  cache: ['DEPOT NINE', 'THE PANTRY', 'RESERVE ONE', 'COLD VAULT'],
  cradle: ['THE CRADLE'],
};

// Loose grid slots (fractions of the site corridor), jittered by the seed.
// The corridor spans the WORLD with a margin on every side: the worlds stand
// spread wide across a sector twice the chart's width, so the run between
// planets is a real voyage and the camera travels with the ship.
// 24 worlds now (v-next+ scale, after the CINDER ATLAS frame): the eight
// types are interleaved through the grid so every distance band — every
// ring — holds a mix of worlds, with a cache and a relic in the home band.
const CORRIDOR = { x: WORLD.x + 150, w: WORLD.w - 300 };
const SLOTS = [
  [0.16, 0.14], [0.30, 0.10], [0.44, 0.16], [0.58, 0.10], [0.72, 0.15], [0.86, 0.10],
  [0.20, 0.40], [0.34, 0.36], [0.48, 0.42], [0.62, 0.36], [0.76, 0.41], [0.90, 0.36],
  [0.16, 0.64], [0.30, 0.60], [0.44, 0.66], [0.58, 0.60], [0.72, 0.65], [0.86, 0.58],
  [0.22, 0.86], [0.38, 0.90], [0.54, 0.85], [0.68, 0.90], [0.82, 0.84], [0.93, 0.66],
];

const TYPE_ORDER = [
  'terran', 'cache', 'ice', 'ember', 'garden', 'relic',
  'garden', 'terran', 'wreck', 'cache', 'ice', 'ember',
  'ember', 'relic', 'terran', 'ice', 'wreck', 'cache',
  'cache', 'garden', 'relic', 'terran', 'wreck', 'cradle',
];

export function generateSector(seed) {
  const rng = makeRng(seed);
  const typeNames = {};
  const sites = TYPE_ORDER.map((type, i) => {
    const slot = SLOTS[i];
    const pool = SITE_NAMES[type];
    typeNames[type] = (typeNames[type] || 0) + 1;
    const name = pool[(typeNames[type] - 1) % pool.length];
    const jx = rng.range(-0.03, 0.03);
    const jy = rng.range(-0.05, 0.05);
    return {
      id: i,
      type,
      name,
      // Every named site flies its OWN painted face (assets/<type>-v<n>.png);
      // the cradle keeps the one gate portrait.
      spriteKey: type === 'cradle' ? 'cradle' : `${type}-v${typeNames[type]}`,
      label: SITE_TYPES[type].label,
      x: CORRIDOR.x + (slot[0] + jx) * CORRIDOR.w,
      y: WORLD.y + (slot[1] + jy) * WORLD.h,
      radius: SITE_TYPES[type].radius,
      scanned: false,
      landed: false,
      swallowed: false,
      doomed: false,
      value: type === 'cache' ? rng.int(25, 40) : rng.int(20, 120),
      hazard: type === 'ember' || type === 'wreck' ? rng.int(1, 3) : 0,
    };
  });
  // The Cradle — THE GATE — is always the farthest site, at the corridor's
  // far edge: the burning sun sits at the world's west edge, the Gate at the
  // east, and the whole width of the universe lies between them.
  const cradle = sites.find((s) => s.type === 'cradle');
  cradle.x = CORRIDOR.x + CORRIDOR.w - 88;
  cradle.y = WORLD.y + WORLD.h * 0.52;
  // THE RINGS: concentric pay bands around the Kestrel's starting point (the
  // ship launches from just west of the home site — the same offset newState
  // parks it at). Sites are banded by true distance from that origin: the 6
  // nearest are Ring 1, the next 6 Ring 2, the next 6 Ring 3, and the far 5
  // share Ring 4 with the Cradle. Deterministic from the seed, like
  // everything else here.
  const origin = { x: sites[0].x - 70, y: sites[0].y + 40 };
  const byDistance = sites
    .filter((s) => s.type !== 'cradle')
    .map((s) => ({ s, d: Math.hypot(s.x - origin.x, s.y - origin.y) }))
    .sort((a, b) => a.d - b.d);
  byDistance.forEach((e, idx) => { e.s.ring = idx < 6 ? 1 : idx < 12 ? 2 : idx < 18 ? 3 : 4; });
  cradle.ring = 4;
  for (const s of sites) s.mult = RING_MULT[s.ring - 1];
  const rings = [1, 2, 3, 4].map((n) => {
    const inRing = sites.filter((s) => s.ring === n);
    const r = Math.max(...inRing.map((s) => Math.hypot(s.x - origin.x, s.y - origin.y))) + 58;
    return { n, mult: RING_MULT[n - 1], r };
  });
  return {
    seed,
    sites,
    origin,
    rings,
    wind: { angle: rng.range(0, Math.PI * 2), strength: 1 },
    windDay: 1,
  };
}

/** Rotate the solar wind to a new direction each day. */
export function nextWindDay(sector, rng) {
  sector.wind.angle = rng.range(0, Math.PI * 2);
  sector.windDay += 1;
}

export function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

export function siteById(sector, id) { return sector.sites.find((s) => s.id === id) || null; }
