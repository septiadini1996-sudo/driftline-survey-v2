// DRIFTLINE — config.js
// Economy numbers, palette and layout constants. One file, one job: the numbers.
export const VIEW = { width: 1280, height: 800 };

// Chart area (the painted sector map) sits between the panels, below the banner.
// v-next layout (Cio, 5 Dec): WORLD FIRST — the chart takes ±70% of the frame
// width and both panels slim down to rails at the edges. Same information,
// thinner containers, the painted sector rules the frame.
export const CHART = { x: 196, y: 94, w: 888, h: 614 };
export const LEFT = { x: 8, y: 94, w: 180, h: 614 };
export const RIGHT = { x: 1092, y: 94, w: 180, h: 614 };
export const HUD = { x: 0, y: 0, w: 1280, h: 52 };
export const SHOP = { x: 0, y: 716, w: 1280, h: 84 };

export const PALETTE = {
  navy: '#0A2E5C',
  deep: '#06254E',
  ink: '#041A38',
  azure: '#2E8FE8',
  pale: '#D9F2FB',
  cyan: '#12B5E5',
  road: '#6486AC',
  gold: '#F5C61D',
  cream: '#FFF3D6',
  card: '#015590',
  hero: '#F97A1E',
  red: '#FF5A4E',
  green: '#7ED957',
  panel: 'rgba(4, 26, 56, 0.92)',
  panelEdge: '#2E8FE8',
};

export const ECON = {
  fuelStart: 100,
  fuelCap: 100,
  thrustBurn: 3, // fuel per second of burn
  thrustAccel: 150, // px/s^2
  drag: 0.55, // velocity damping per second
  maxSpeed: 260,
  scanCost: 2,
  scanRange: 210, // base scanner reach in px
  jumpDiv: 25, // fuel per px of jump distance
  dayLimit: 30,
  targetDiscoveries: 5,
  dockRadius: 46,
  windBase: 26, // px/s^2 push
};

export const UPGRADES = [
  { id: 'tank', name: 'TANK', desc: '+40 FUEL CAP', cost: 60, apply: (s) => { s.fuelCap += 40; s.fuel = Math.min(s.fuel + 40, s.fuelCap); } },
  { id: 'lens', name: 'LENS', desc: 'SCANNER RANGE x2', cost: 50, apply: (s) => { s.scanRange *= 2; } },
  { id: 'sail', name: 'SAIL', desc: 'SOLAR WIND -50%', cost: 45, apply: (s) => { s.windFactor *= 0.5; } },
  { id: 'hold', name: 'HOLD', desc: 'DISCOVERIES COUNT x2', cost: 80, apply: (s) => { s.holdDouble = true; } },
];

export const CREW = [
  { role: 'PILOT', name: 'ADA VOSS', status: 'AT THE HELM' },
  { role: 'SURVEYOR', name: 'ILYA REN', status: 'CHARTING' },
  { role: 'ENGINEER', name: 'TOMAS REY', status: 'TANK NOMINAL' },
];

export const BANNER = {
  headline: 'FUEL DRAWS THE MAP — EVERY JUMP SPENDS A STAR',
  chain1: 'FUEL ▸ THRUST ▸ DISTANCE · SCAN ▸ SITES ▸ ROUTES · LAND ▸ FINDS ▸ SCIENCE',
  chain2: 'STORM ▸ SITES SWALLOWED ▸ ROUTE SHRINKS · EMPTY TANK ▸ ADRIFT ▸ SURVEY LOST',
};

// The Kestrel's drawn width on the chart (v1: 110; v-next: +30% per Cio).
export const SHIP_DRAW = 143;

// THE STORM — a spatial clock that eats the sector from the west, one day at a
// time. The front is a pure function of the day and the sector seed, so every
// check (jump, scan, dock) reads the same front the frame draws.
export const STORM = {
  startOffset: -300, // front x (chart-relative) before day 1
  perDay: 33, // px of chart the front eats per day
  wobbleAmp: 20, // the front is a wavy wall, not a ruler line
  warnPx: 190, // front this close to the ship = the storm is at your heels
};

// SURFACE MODE — the Kestrel lands and the rover drives. Every metre out is a
// metre owed back: the return cost is always on screen, always in numbers.
export const SURFACE = {
  landCost: 6, // fuel to put the rover down
  burnPerSec: 0.9, // fuel per second of driving
  worldW: 2200, // surface world width in px
  returnDiv: 110, // return cost = ceil(distance out / returnDiv) fuel
  veiledBonus: 2, // surface finds pay x2 at a site landed on unscanned (VEILED)
  findsPerSite: 4,
};

export const SITE_TYPES = {
  terran: { label: 'TERRAN WORLD', sprite: 'terran', radius: 34 },
  ember: { label: 'EMBER WORLD', sprite: 'ember', radius: 32 },
  ice: { label: 'ICE WORLD', sprite: 'ice', radius: 32 },
  garden: { label: 'GARDEN WORLD', sprite: 'garden', radius: 36 },
  relic: { label: 'RELIC STATION', sprite: 'relic', radius: 30 },
  wreck: { label: 'WRECK', sprite: 'wreck', radius: 28 },
  cache: { label: 'FUEL CACHE', sprite: 'cache', radius: 28 },
  cradle: { label: 'FINAL DESTINATION', sprite: 'cradle', radius: 52 },
};
