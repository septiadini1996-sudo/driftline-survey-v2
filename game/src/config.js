// DRIFTLINE — config.js
// Economy numbers, palette and layout constants. One file, one job: the numbers.
export const VIEW = { width: 1280, height: 800 };

// Layout (Cio's reference frame, 5 Dec; widened the same day — "biar terlihat
// lebih luas"): a glass top bar carries the ship's numbers, the mechanic
// banner rides beneath it, and the painted sector now spans nearly the whole
// frame, edge to edge. The two glass rails — NAVIGATE/SURVEY on the left,
// SELECTED SITE on the right — are slimmer and float semi-transparent over
// the universe, so the world reads as one wide panorama behind the glass.
// Sites are placed in the corridor between the rails (chart.js); the vista,
// the sun and the storm use the full chart width. A bottom strip of
// UPGRADES, the SECTOR MAP and THE STORM closes the frame.
export const HUD = { x: 0, y: 0, w: 1280, h: 62 };
export const BANNER_BAR = { x: 0, y: 62, w: 1280, h: 34 };
export const CHART = { x: 8, y: 96, w: 1264, h: 620 };
/* The sector WORLD is bigger than the chart viewport: sites, ship, rings
   and the storm live in world coordinates and the chart camera pans across
   it (see camera.js). CHART stays the on-screen rect. The R3 scale package
   grew the world to 3024 x 1328 to hold 48 worlds at the same painted
   size; the R3 sprint grew it again, to 4400 x 2600, to hold 144 — the
   frame stays as dense as it ever was; there is simply more sector
   beyond the rim. */
export const WORLD = { x: 0, y: 0, w: 4400, h: 2600 };
export const LEFT = { x: 8, y: 96, w: 190, h: 620 };
export const RIGHT = { x: 1082, y: 96, w: 190, h: 620 };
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
  // The glass of the reference frame: deep blue, translucent, cyan-edged,
  // with gold reserved for selection and action.
  glassHi: 'rgba(14, 52, 102, 0.80)',
  glassLo: 'rgba(3, 17, 38, 0.90)',
  glassEdge: '#1E7FB8',
  glassSoft: 'rgba(30, 127, 184, 0.45)',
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
  jumpDiv: 72, // fuel per px of jump distance (crossing prices scale with the world — the R3 sprint's world is 1.45x wider, so the divisor grew with it)
  dayLimit: 40,
  targetDiscoveries: 19,
  dockRadius: 46,
  windBase: 26, // px/s^2 push
};

export const UPGRADES = [
  { id: 'tank', name: 'TANK', desc: '+40 FUEL CAP', cost: 60, apply: (s) => { s.fuelCap += 40; s.fuel = Math.min(s.fuel + 40, s.fuelCap); } },
  { id: 'lens', name: 'LENS', desc: 'SCANNER RANGE x2', cost: 50, apply: (s) => { s.scanRange *= 2; } },
  { id: 'sail', name: 'SAIL', desc: 'SOLAR WIND -50%', cost: 45, apply: (s) => { s.windFactor *= 0.5; } },
  { id: 'hold', name: 'HOLD', desc: 'DISCOVERIES COUNT x2', cost: 80, apply: (s) => { s.holdDouble = true; } },
];

// THE CREW — and the CAPTAIN choice (v-next+, from the CINDER ATLAS frame's
// captains): a new survey flies under one of the three, and the captain's
// bonus rides the whole run — Ada reads the scanner cheap, Ilya plots the
// thrifty jump, Tomas prices every find higher. The names never change.
export const CREW = [
  { id: 'ada', role: 'PILOT', name: 'ADA VOSS', status: 'AT THE HELM', bonus: 'SCANS COST 1 FUEL LESS', bonusShort: 'SCANS −1 FUEL' },
  { id: 'ilya', role: 'SURVEYOR', name: 'ILYA REN', status: 'CHARTING', bonus: 'JUMPS COST 20% LESS FUEL', bonusShort: 'JUMPS −20% FUEL' },
  { id: 'tomas', role: 'ENGINEER', name: 'TOMAS REY', status: 'TANK NOMINAL', bonus: 'SURFACE FINDS PAY +25%', bonusShort: 'FINDS +25%' },
];

export const BANNER = {
  headline: 'FUEL DRAWS THE MAP — EVERY JUMP SPENDS A STAR',
  chain1: 'FUEL ▸ THRUST ▸ DISTANCE · SCAN ▸ SITES ▸ ROUTES · LAND ▸ FINDS ▸ SCIENCE',
  chain2: 'STORM ▸ SITES SWALLOWED · HAZARDS ▸ LENS·SAIL·TANK·HOLD · WORKED PAYS DAILY · A CALL IGNORED HURRIES THE STORM',
};

// The Kestrel's drawn width on the chart (v1: 110; v-next: +30% per Cio).
export const SHIP_DRAW = 143;

// THE STORM — a spatial clock that eats the sector from the west, one day at a
// time. The front is a pure function of the day and the sector seed, so every
// check (jump, scan, dock) reads the same front the frame draws.
export const STORM = {
  startOffset: -1050, // front x (world-relative) before day 1 — scaled with the grown world
  perDay: 115, // px of world the front eats per day (the same share of the sector per day as before)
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
  // Every world type flies FOUR painted lightings of its surface (the R3
  // sprint): 8 paintings x 4 lightings = 32 distinct surfaces, and a site
  // always lands under its own — variant = site id mod 4, in sprites.js
  // and surface.js alike, so a world looks the same on every visit.
  variants: 4,
  // GROUND HAZARDS (the R3 sprint): seeded spire fields on the drive. In a
  // field the rover burns hazardBurn x the drive rate and the ground drags
  // — the field is marked on the ground and named on the strip, never a
  // surprise bill.
  hazardBurn: 3,
};

// HERO SCALE (Cio, 5 Dec): the painted worlds are the frame — big bodies that
// dominate the chart like the winning frames do, not small markers. Radii are
// collision/label radii; sprites draw at radius x 2.1, so a garden world is a
// ~134px painted planet. Slots sit >= ~138px apart centre-to-centre, so the
// giants crowd each other like a real system without swallowing the labels.
export const SITE_TYPES = {
  terran: { label: 'TERRAN WORLD', sprite: 'terran', radius: 62 },
  ember: { label: 'EMBER WORLD', sprite: 'ember', radius: 58 },
  ice: { label: 'ICE WORLD', sprite: 'ice', radius: 58 },
  garden: { label: 'GARDEN WORLD', sprite: 'garden', radius: 64 },
  relic: { label: 'RELIC STATION', sprite: 'relic', radius: 50 },
  wreck: { label: 'WRECK', sprite: 'wreck', radius: 48 },
  cache: { label: 'FUEL CACHE', sprite: 'cache', radius: 48 },
  cradle: { label: 'FINAL DESTINATION', sprite: 'cradle', radius: 78 },
};

// THE RINGS (Cio, 5 Dec, from the CINDER ATLAS frame): the sector is four
// concentric pay bands around the Kestrel's starting point. Ring 1: the 36
// nearest sites pay x1; Ring 2: the next 36 pay x2; Ring 3: the next 36
// pay x4; Ring 4: the far 35 and THE CRADLE pay x8. The multiplier rides on the
// science a scanned site pays at dock AND on every surface find (stacking
// with the VEILED x2) AND on what a worked site seeps each day.
export const RING_MULT = [1, 2, 4, 8];
