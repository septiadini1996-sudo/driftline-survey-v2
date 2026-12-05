// DRIFTLINE — hazards.js
// LOCAL HAZARDS (v-next+, after the CINDER ATLAS frame's countered hazards):
// every world can carry a hazard of the day — SOLAR GLARE, ASH DRIFT, RIME
// MASS, HUSK FIELD — at grade I, II or III, and each is ANSWERED by one
// upgrade: LENS, SAIL, TANK, HOLD. Own the counter and the hazard is
// neutralised; fly without it and its price is charged in the open. The
// hazard at a site is a pure function of the sector seed, the site and the
// day (it rotates as the days turn), so the chart badge, the site card, the
// scan bill and the jump bill all read the same weather.
import { SURFACE } from './config.js';
import { makeRng } from './random.js';
import { jumpCost } from './physics.js';

export const LOCAL_HAZARDS = {
  glare: { id: 'glare', name: 'SOLAR GLARE', short: 'GLARE', counter: 'lens', counterName: 'LENS', blurb: 'SCANS COST MORE HERE' },
  ash: { id: 'ash', name: 'ASH DRIFT', short: 'ASH', counter: 'sail', counterName: 'SAIL', blurb: 'JUMPS COST MORE HERE' },
  rime: { id: 'rime', name: 'RIME MASS', short: 'RIME', counter: 'tank', counterName: 'TANK', blurb: 'LANDING COSTS MORE HERE' },
  husk: { id: 'husk', name: 'HUSK FIELD', short: 'HUSK', counter: 'hold', counterName: 'HOLD', blurb: 'FINDS PAY HALF HERE' },
};

const ORDER = ['glare', 'ash', 'rime', 'husk'];
export const GRADE_ROMAN = ['I', 'II', 'III'];

/** The hazard hanging over a site on a day, or null. Pure in (seed, site, day). */
export function hazardFor(sector, site, day) {
  if (!site || site.type === 'cradle') return null;
  const rng = makeRng(sector.seed * 1013 + site.id * 131 + day * 17 + 5);
  if (rng.range(0, 1) < 0.52) return null;
  const type = ORDER[Math.min(3, Math.floor(rng.range(0, 4)))];
  const grade = 1 + Math.min(2, Math.floor(rng.range(0, 3)));
  return { ...LOCAL_HAZARDS[type], grade };
}

/** The hazard that actually bites: present today, and its counter not owned. */
export function hazardActive(state, site) {
  const hz = hazardFor(state.sector, site, state.day);
  if (!hz) return null;
  if (state.upgrades && state.upgrades[hz.counter]) return null;
  return hz;
}

/** A hazard present today but already answered by its counter upgrade. */
export function hazardNeutralized(state, site) {
  const hz = hazardFor(state.sector, site, state.day);
  if (!hz) return null;
  return state.upgrades && state.upgrades[hz.counter] ? hz : null;
}

/**
 * The jump bill, all modifiers in the open: the base distance price, the
 * captain's discount (Ilya Ren plots the thrifty route), and the ASH DRIFT
 * surcharge where that hazard bites (+10% per grade).
 */
export function jumpCostFor(state, from, site) {
  let cost = jumpCost(from, site);
  if (state.captain === 'ilya') cost = Math.max(4, Math.ceil(cost * 0.8));
  const hz = hazardActive(state, site);
  if (hz && hz.id === 'ash') cost = Math.ceil(cost * (1 + 0.1 * hz.grade));
  return cost;
}

/** The landing bill: the base drop, plus RIME MASS where it bites (+2 per grade). */
export function landCostFor(state, site) {
  let cost = SURFACE.landCost;
  const hz = hazardActive(state, site);
  if (hz && hz.id === 'rime') cost += 2 * hz.grade;
  return cost;
}
