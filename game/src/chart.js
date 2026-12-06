// DRIFTLINE — chart.js
// Builds the survey sector from a seed: 144 painted sites on a loose grid
// across the WORLD (bigger than the chart viewport — the camera pans), THE
// CRADLE always at the far edge, plus the solar wind for the day.
import { WORLD, SITE_TYPES, RING_MULT } from './config.js';
import { makeRng } from './random.js';
import { zoneFor } from './zones.js';

// Every site's name, by family. The first 47 names are the worlds the game
// has always had (in their original order — a family's roll is read in
// TYPE_ORDER sequence, so an old world's name, type and painted face never
// move); the R3 sprint extended each family's roll to twenty or twenty-one
// so the sector could triple without a single name repeating.
const SITE_NAMES = {
  terran: ['VEY', 'TALOS', 'MERIDIAN', 'AURELIA', 'SOLACE', 'ORISON', 'TESSERA', 'HALDEN', 'PORT SABLE', 'THE SHOAL', 'CORMORANT', 'LOW HARBOUR', 'TIDEMARK', 'THE ESTUARY', 'BRACKEN', 'OSPREY', 'THE LANDING', 'MEREWETHER', 'SALTFEN', 'THE COVE', 'HARROW'],
  ember: ['CINDRA', 'PYRE', 'BRIMSTONE', 'ASHFALL', 'THE FORGE', 'SCORIA', 'KINDLEDEEP', 'CINDERFALL', 'THE CRUCIBLE', 'MAGMA REACH', 'EMBERDEEP', 'THE ANVIL', 'SLAGHEAP', 'FURNACE ROW', 'THE CALDERA', 'ASHEN GATE', 'COALSMOKE', 'THE KILN', 'PYREDEEP', 'BRIMDEEP', 'LAST EMBER'],
  ice: ['HALCYON', 'FROSTBITE', 'WINTERDEEP', 'SLEET', 'RIMEHEART', 'COLDSLEEP', 'AURORAFALL', 'THE RIMEFIELD', 'GLACIER END', 'FROSTLINE', 'THE ICE CHOIR', 'DEEPWINTER', 'SLEETDEEP', 'THE FROZEN BELL', 'AURORA END', 'COLDREACH', 'THE WHITE DEEP', 'RIMEFALL', 'FROSTHOLLOW', 'THE LONG ICE', 'WINTERGATE'],
  garden: ['EDENFALL', 'VERDANT', 'LOOMFIELD', 'FERNHOLLOW', 'POLLENSEA', 'THE ORCHARD', 'THE FERNERY', 'SUNMEADOW', 'THE APIARY', 'ROOTDEEP', 'THE VINERY', 'POLLENDEEP', 'THE GROVE', 'FERNDEEP', 'THE HOTHOUSE', 'MEADOW END', 'THE PERGOLA', 'LEAFHOLLOW', 'THE SOD FIELDS', 'BLOOMREACH'],
  relic: ['THE RELIC', 'OLD LIGHT', 'FIRST SPIRE', 'THE ARCHIVE', 'PILGRIM POST', 'ECHO TOWER', 'THE VAULT', 'SECOND SPIRE', 'THE RELIQUARY', 'OLD HARBOUR LIGHT', 'THE CARTOGRAPHER', 'PILGRIM END', 'THE ECHO DEEP', 'FIRST LIGHT POST', 'THE SEALED WING', 'ARCHIVE DEEP', 'THE SPIRE FIELD', 'OLD SIGNAL', 'THE QUIET STACK', 'RELIC DEEP'],
  wreck: ['HOLLOW KESTREL', 'SILENT ARGENT', 'PALE CINDER', 'DROWNED COMET', 'THE WIDOW', 'RUST PSALM', 'GRAVE ORBIT', 'THE ARGENT DEEP', 'CINDER WRECK', 'THE DROWNED BELL', 'WIDOW DEEP', 'THE RUST FIELD', 'GRAVE REACH', 'THE PALE DEEP', 'COMET REST', 'THE HOLLOW DEEP', 'SILENT DEEP', 'THE LAST MANIFEST', 'ASHEN HULL', 'THE BROKEN ARGENT'],
  cache: ['DEPOT NINE', 'THE PANTRY', 'RESERVE ONE', 'COLD VAULT', 'DEPOT TWELVE', 'LAST RESERVE', 'THE LARDER', 'DEPOT THREE', 'THE COLD STORE', 'RESERVE NINE', 'THE FUEL VAULT', 'PANTRY DEEP', 'DEPOT SIX', 'THE LAST CELLAR', 'COLD DEEP', 'RESERVE TWELVE', 'THE STRONGROOM', 'DEPOT ONE', 'THE WINTER STORE', 'LARDER DEEP'],
  cradle: ['THE CRADLE'],
};

// Loose grid slots (fractions of the site corridor), jittered by the seed.
// The corridor spans the WORLD with a margin on every side: the worlds stand
// spread wide across the whole sector, so the run between planets is a real
// voyage and the camera travels with the ship.
// 144 worlds (the R3 sprint): a 12 x 12 grid, alternate rows offset, the
// eight types interleaved through it so every distance band — every ring —
// holds a mix of worlds, with a cache and a relic in the home band.
const CORRIDOR = { x: WORLD.x + 150, w: WORLD.w - 300 };
const SLOTS = [];
for (let row = 0; row < 12; row += 1) {
  for (let col = 0; col < 12; col += 1) {
    SLOTS.push([0.045 + col * (0.905 / 11) + (row % 2 ? 0.016 : 0), 0.055 + row * (0.885 / 11)]);
  }
}

// The first 48 entries are the sector as it has always been laid out — same
// types in the same order, so the same names and faces. The sprint's 96 new
// worlds follow in a seven-family cycle (phase-shifted each pass so no row
// reads as a stripe): terran, ember, ice and garden gain fourteen worlds
// each, relic fourteen, wreck and cache thirteen — 144 sites in all.
const TYPE_ORDER = [
  'terran', 'cache', 'ice', 'ember', 'garden', 'relic', 'wreck', 'terran',
  'garden', 'terran', 'wreck', 'cache', 'ice', 'ember', 'relic', 'cache',
  'ember', 'relic', 'terran', 'ice', 'wreck', 'cache', 'garden', 'ember',
  'ice', 'garden', 'cache', 'terran', 'ember', 'wreck', 'relic', 'ice',
  'wreck', 'ice', 'relic', 'garden', 'cache', 'terran', 'ember', 'wreck',
  'cache', 'ember', 'garden', 'wreck', 'terran', 'relic', 'ice', 'cradle',
];
{
  const cycle = ['terran', 'ember', 'ice', 'garden', 'relic', 'wreck', 'cache'];
  const gains = { terran: 14, ember: 14, ice: 14, garden: 14, relic: 14, wreck: 13, cache: 13 };
  const placed = { terran: 0, ember: 0, ice: 0, garden: 0, relic: 0, wreck: 0, cache: 0 };
  let step = 0;
  while (TYPE_ORDER.length < 144) {
    const t = cycle[(step + Math.floor(step / 7) * 3) % 7];
    step += 1;
    if (placed[t] >= gains[t]) continue;
    placed[t] += 1;
    TYPE_ORDER.push(t);
  }
}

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
  // parks it at). Sites are banded by true distance from that origin: the 36
  // nearest are Ring 1, the next 36 Ring 2, the next 36 Ring 3, and the far
  // 35 share Ring 4 with the Cradle. Deterministic from the seed, like
  // everything else here.
  const origin = { x: sites[0].x - 70, y: sites[0].y + 40 };
  const byDistance = sites
    .filter((s) => s.type !== 'cradle')
    .map((s) => ({ s, d: Math.hypot(s.x - origin.x, s.y - origin.y) }))
    .sort((a, b) => a.d - b.d);
  byDistance.forEach((e, idx) => { e.s.ring = idx < 36 ? 1 : idx < 72 ? 2 : idx < 108 ? 3 : 4; });
  cradle.ring = 4;
  // THE ZONES: every site stands in one of the sector's ten named countries
  // (zones.js) — read off its final position, the Cradle's included.
  for (const s of sites) s.zone = zoneFor(s.x, s.y);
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
