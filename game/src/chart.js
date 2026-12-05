// DRIFTLINE — chart.js
// Builds the survey sector from a seed: 12 painted sites on a loose grid across the
// chart, THE CRADLE always at the far edge, plus the solar wind for the day.
import { CHART, SITE_TYPES, RING_MULT } from './config.js';
import { makeRng } from './random.js';

const SITE_NAMES = {
  terran: ['VEY', 'TALOS', 'MERIDIAN'],
  ember: ['CINDRA', 'PYRE'],
  ice: ['HALCYON', 'FROSTBITE'],
  garden: ['EDENFALL', 'VERDANT'],
  relic: ['THE RELIC', 'OLD LIGHT'],
  wreck: ['HOLLOW KESTREL', 'SILENT ARGENT'],
  cache: ['DEPOT NINE', 'THE PANTRY'],
  cradle: ['THE CRADLE'],
};

// Loose grid slots (fractions of the site corridor), jittered by the seed.
// The corridor is the chart minus the two floating rails: the painted vista
// spans the full chart width behind the glass, but the worlds themselves
// stand in the open between the rails, spread wide with room to breathe.
const CORRIDOR = { x: CHART.x + 190, w: CHART.w - 380 };
const SLOTS = [
  [0.16, 0.22], [0.24, 0.12], [0.38, 0.26], [0.52, 0.12], [0.66, 0.24], [0.80, 0.12],
  [0.10, 0.62], [0.26, 0.78], [0.42, 0.62], [0.58, 0.80], [0.74, 0.62], [0.90, 0.52],
];

const TYPE_ORDER = ['terran', 'ember', 'cache', 'ice', 'wreck', 'garden', 'terran', 'cache', 'relic', 'wreck', 'ice', 'cradle'];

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
      label: SITE_TYPES[type].label,
      x: CORRIDOR.x + (slot[0] + jx) * CORRIDOR.w,
      y: CHART.y + (slot[1] + jy) * CHART.h,
      radius: SITE_TYPES[type].radius,
      scanned: false,
      landed: false,
      swallowed: false,
      value: type === 'cache' ? rng.int(25, 40) : rng.int(20, 120),
      hazard: type === 'ember' || type === 'wreck' ? rng.int(1, 3) : 0,
    };
  });
  // The Cradle — THE GATE — is always the farthest site, at the corridor's
  // far edge: the burning sun sits at the frame's west edge, the Gate at the
  // east, and the whole width of the universe lies between them.
  const cradle = sites.find((s) => s.type === 'cradle');
  cradle.x = CORRIDOR.x + CORRIDOR.w - 88;
  cradle.y = CHART.y + CHART.h * 0.52;
  // THE RINGS: concentric pay bands around the Kestrel's starting point (the
  // ship launches from just west of the home site — the same offset newState
  // parks it at). Sites are banded by true distance from that origin: the 4
  // nearest are Ring 1, the next 4 Ring 2, the next 3 Ring 3, the Cradle
  // alone is Ring 4. Deterministic from the seed, like everything else here.
  const origin = { x: sites[0].x - 70, y: sites[0].y + 40 };
  const byDistance = sites
    .filter((s) => s.type !== 'cradle')
    .map((s) => ({ s, d: Math.hypot(s.x - origin.x, s.y - origin.y) }))
    .sort((a, b) => a.d - b.d);
  byDistance.forEach((e, idx) => { e.s.ring = idx < 4 ? 1 : idx < 8 ? 2 : 3; });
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
