// DRIFTLINE — chart.js
// Builds the survey sector from a seed: 48 painted sites on a loose grid across
// the WORLD (bigger than the chart viewport — the camera pans), THE CRADLE
// always at the far edge, plus the solar wind for the day.
import { WORLD, SITE_TYPES, RING_MULT } from './config.js';
import { makeRng } from './random.js';

const SITE_NAMES = {
  terran: ['VEY', 'TALOS', 'MERIDIAN', 'AURELIA', 'SOLACE', 'ORISON', 'TESSERA'],
  ember: ['CINDRA', 'PYRE', 'BRIMSTONE', 'ASHFALL', 'THE FORGE', 'SCORIA', 'KINDLEDEEP'],
  ice: ['HALCYON', 'FROSTBITE', 'WINTERDEEP', 'SLEET', 'RIMEHEART', 'COLDSLEEP', 'AURORAFALL'],
  garden: ['EDENFALL', 'VERDANT', 'LOOMFIELD', 'FERNHOLLOW', 'POLLENSEA', 'THE ORCHARD'],
  relic: ['THE RELIC', 'OLD LIGHT', 'FIRST SPIRE', 'THE ARCHIVE', 'PILGRIM POST', 'ECHO TOWER'],
  wreck: ['HOLLOW KESTREL', 'SILENT ARGENT', 'PALE CINDER', 'DROWNED COMET', 'THE WIDOW', 'RUST PSALM', 'GRAVE ORBIT'],
  cache: ['DEPOT NINE', 'THE PANTRY', 'RESERVE ONE', 'COLD VAULT', 'DEPOT TWELVE', 'LAST RESERVE', 'THE LARDER'],
  cradle: ['THE CRADLE'],
};

// Loose grid slots (fractions of the site corridor), jittered by the seed.
// The corridor spans the WORLD with a margin on every side: the worlds stand
// spread wide across the whole sector, so the run between planets is a real
// voyage and the camera travels with the ship.
// 48 worlds now (the R3 scale package): an 8 x 6 grid, the eight types
// interleaved through it so every distance band — every ring — holds a mix
// of worlds, with a cache and a relic in the home band. The first 24 sites
// keep the names they always had; the new worlds extend each family's roll.
const CORRIDOR = { x: WORLD.x + 150, w: WORLD.w - 300 };
const SLOTS = [
  [0.07, 0.10], [0.19, 0.07], [0.31, 0.11], [0.43, 0.07], [0.55, 0.11], [0.67, 0.07], [0.79, 0.11], [0.91, 0.08],
  [0.10, 0.27], [0.22, 0.24], [0.34, 0.28], [0.46, 0.24], [0.58, 0.28], [0.70, 0.24], [0.82, 0.28], [0.94, 0.25],
  [0.07, 0.44], [0.19, 0.41], [0.31, 0.45], [0.43, 0.41], [0.55, 0.45], [0.67, 0.41], [0.79, 0.45], [0.91, 0.42],
  [0.10, 0.61], [0.22, 0.58], [0.34, 0.62], [0.46, 0.58], [0.58, 0.62], [0.70, 0.58], [0.82, 0.62], [0.94, 0.59],
  [0.07, 0.78], [0.19, 0.75], [0.31, 0.79], [0.43, 0.75], [0.55, 0.79], [0.67, 0.75], [0.79, 0.79], [0.91, 0.76],
  [0.10, 0.93], [0.22, 0.90], [0.34, 0.94], [0.46, 0.90], [0.58, 0.94], [0.70, 0.90], [0.82, 0.93], [0.95, 0.68],
];

const TYPE_ORDER = [
  'terran', 'cache', 'ice', 'ember', 'garden', 'relic', 'wreck', 'terran',
  'garden', 'terran', 'wreck', 'cache', 'ice', 'ember', 'relic', 'cache',
  'ember', 'relic', 'terran', 'ice', 'wreck', 'cache', 'garden', 'ember',
  'ice', 'garden', 'cache', 'terran', 'ember', 'wreck', 'relic', 'ice',
  'wreck', 'ice', 'relic', 'garden', 'cache', 'terran', 'ember', 'wreck',
  'cache', 'ember', 'garden', 'wreck', 'terran', 'relic', 'ice', 'cradle',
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
  // parks it at). Sites are banded by true distance from that origin: the 12
  // nearest are Ring 1, the next 12 Ring 2, the next 12 Ring 3, and the far
  // 11 share Ring 4 with the Cradle. Deterministic from the seed, like
  // everything else here.
  const origin = { x: sites[0].x - 70, y: sites[0].y + 40 };
  const byDistance = sites
    .filter((s) => s.type !== 'cradle')
    .map((s) => ({ s, d: Math.hypot(s.x - origin.x, s.y - origin.y) }))
    .sort((a, b) => a.d - b.d);
  byDistance.forEach((e, idx) => { e.s.ring = idx < 12 ? 1 : idx < 24 ? 2 : idx < 36 ? 3 : 4; });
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
