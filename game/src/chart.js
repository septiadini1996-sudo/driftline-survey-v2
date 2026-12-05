// DRIFTLINE — chart.js
// Builds the survey sector from a seed: 12 painted sites on a loose grid across the
// chart, THE CRADLE always at the far edge, plus the solar wind for the day.
import { CHART, SITE_TYPES } from './config.js';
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

// Loose grid slots (fractions of the chart), jittered by the seed.
const SLOTS = [
  [0.10, 0.22], [0.24, 0.12], [0.38, 0.26], [0.52, 0.12], [0.66, 0.24], [0.80, 0.12],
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
      x: CHART.x + (slot[0] + jx) * CHART.w,
      y: CHART.y + (slot[1] + jy) * CHART.h,
      radius: SITE_TYPES[type].radius,
      scanned: false,
      landed: false,
      swallowed: false,
      value: type === 'cache' ? rng.int(25, 40) : rng.int(20, 120),
      hazard: type === 'ember' || type === 'wreck' ? rng.int(1, 3) : 0,
    };
  });
  // The Cradle is always the farthest site, at the chart's far edge.
  const cradle = sites.find((s) => s.type === 'cradle');
  cradle.x = CHART.x + CHART.w - 58;
  cradle.y = CHART.y + CHART.h * 0.52;
  return {
    seed,
    sites,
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
