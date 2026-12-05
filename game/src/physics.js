// DRIFTLINE — physics.js
// Thrust, drift and the solar wind. The Kestrel has momentum: thrust adds speed and
// burns fuel, drift is free but the wind bends it. Docking is a soft touch.
import { ECON } from './config.js';

/** Advance the ship one step. input: {up,down,left,right} thrust keys held. */
export function stepShip(state, input, dt) {
  const ship = state.ship;
  let burning = false;
  let ax = 0;
  let ay = 0;
  if (input.up) { ay -= ECON.thrustAccel; burning = true; }
  if (input.down) { ay += ECON.thrustAccel; burning = true; }
  if (input.left) { ax -= ECON.thrustAccel; burning = true; }
  if (input.right) { ax += ECON.thrustAccel; burning = true; }
  if (burning) {
    ship.angle = Math.atan2(ay, ax);
    state.fuel = Math.max(0, state.fuel - ECON.thrustBurn * dt);
    state.plume = 1;
  } else {
    state.plume = Math.max(0, (state.plume || 0) - dt * 3);
  }
  // Solar wind pushes every drifting ship.
  const wind = state.sector.wind.angle;
  const windPower = ECON.windBase * state.sector.wind.strength * state.windFactor;
  ax += Math.cos(wind) * windPower;
  ay += Math.sin(wind) * windPower;
  ship.vx += ax * dt;
  ship.vy += ay * dt;
  const damp = Math.max(0, 1 - ECON.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > ECON.maxSpeed) {
    ship.vx = (ship.vx / speed) * ECON.maxSpeed;
    ship.vy = (ship.vy / speed) * ECON.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft walls: the chart edge nudges the ship back, it never leaves the map.
  const m = 14;
  if (ship.x < state.chart.x + m) { ship.x = state.chart.x + m; ship.vx = Math.abs(ship.vx) * 0.4; }
  if (ship.x > state.chart.x + state.chart.w - m) { ship.x = state.chart.x + state.chart.w - m; ship.vx = -Math.abs(ship.vx) * 0.4; }
  if (ship.y < state.chart.y + m) { ship.y = state.chart.y + m; ship.vy = Math.abs(ship.vy) * 0.4; }
  if (ship.y > state.chart.y + state.chart.h - m) { ship.y = state.chart.y + state.chart.h - m; ship.vy = -Math.abs(ship.vy) * 0.4; }
  // Drift trail, curved by the wind.
  state.trail.push({ x: ship.x, y: ship.y, t: 0 });
  if (state.trail.length > 90) state.trail.shift();
  for (const p of state.trail) p.t += dt;
  return burning;
}

/** Fuel a jump to a site costs, in whole fuel, by distance. */
export function jumpCost(from, to) {
  return Math.max(4, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / ECON.jumpDiv));
}

/** Is the ship close enough to dock at this site? */
export function inDockRange(ship, site) {
  return Math.hypot(ship.x - site.x, ship.y - site.y) < site.radius + ECON.dockRadius;
}

/** Is the site inside scanner range? */
export function inScanRange(state, site) {
  return Math.hypot(state.ship.x - site.x, state.ship.y - site.y) <= state.scanRange;
}
