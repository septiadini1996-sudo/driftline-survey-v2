// DRIFTLINE — storm.js
// THE STORM: a wall of weather eating the sector from the west. It is a new
// pressure, not a backdrop — a swallowed site is gone for the rest of the
// survey, the route shrinks, and every jump decision gets faster. The front's
// position is a pure function of the day and the sector seed (a wavy wall,
// precomputed per-site), so the frame, the jump check and the end screen all
// read the same storm.
import { CHART, STORM } from './config.js';

/** The front's x at a given y on a given day (chart coordinates). */
export function frontXAt(sector, day, y) {
  const base = CHART.x + STORM.startOffset + STORM.perDay * (day - 1);
  return base + Math.sin(y * 0.011 + sector.seed * 0.001) * STORM.wobbleAmp;
}

/** Has the front passed this site by the given day? */
export function siteSwallowed(sector, site, day) {
  // A DOOMED site — one whose distress call went unanswered — is read by
  // the storm early: the front effectively stands 90px closer to it.
  const reach = site.doomed ? 90 : 0;
  return site.x < frontXAt(sector, day, site.y) + reach;
}

/**
 * Recompute every site's swallowed flag for the state's current day.
 * Idempotent: the storm never gives a site back. Returns the sites the storm
 * took since the last refresh, so the caller can announce them.
 */
export function stormRefresh(state) {
  const taken = [];
  for (const site of state.sector.sites) {
    const now = siteSwallowed(state.sector, site, state.day);
    if (now && !site.swallowed) taken.push(site);
    site.swallowed = now || site.swallowed;
  }
  return taken;
}

/** Distance in px from the front to the ship (negative = the ship is inside). */
export function frontDistanceToShip(state) {
  return state.ship.x - frontXAt(state.sector, state.day, state.ship.y);
}

/**
 * Warning level: 0 calm (front still off the chart), 1 the storm is in the
 * sector, 2 the storm is at the ship's heels.
 */
export function stormLevel(state) {
  const d = frontDistanceToShip(state);
  if (d < STORM.warnPx) return 2;
  if (frontXAt(state.sector, state.day, state.ship.y) > CHART.x) return 1;
  return 0;
}

/** Sites still standing — the shrinking route, in one number. */
export function sitesStanding(sector) {
  return sector.sites.filter((s) => !s.swallowed).length;
}
