// DRIFTLINE — camera.js
// The chart camera: the sector WORLD is larger than the chart viewport, so
// the camera pans smoothly after the Kestrel with a lookahead toward its
// velocity — and, when it is holding still, a lean toward the selected site.
// All world drawing happens under ctx.translate(CHART - camera); overlays
// convert back with worldToScreen.
import { CHART, WORLD } from './config.js';

export function clampCamera(cam) {
  cam.x = Math.max(WORLD.x, Math.min(WORLD.x + WORLD.w - CHART.w, cam.x));
  cam.y = Math.max(WORLD.y, Math.min(WORLD.y + WORLD.h - CHART.h, cam.y));
  return cam;
}

/** A camera centred on a world point (the new-game / staging snap). */
export function makeCamera(wx, wy) {
  return clampCamera({ x: wx - CHART.w / 2, y: wy - CHART.h / 2 });
}

/** Jump the state's camera straight onto the ship (staging, new games). */
export function snapCamera(state) {
  state.camera = makeCamera(state.ship.x, state.ship.y);
}

/** World -> screen (chart) coordinates under the state's camera. A staged
 * panorama frame (v4.9) carries its own whole-sector mapping instead:
 * the entire WORLD fitted between the chart's rails at one scale. */
export function worldToScreen(state, wx, wy) {
  if (state.panorama) {
    return [state.panorama.ox + (wx - WORLD.x) * state.panorama.s,
      state.panorama.oy + (wy - WORLD.y) * state.panorama.s];
  }
  const cam = state.camera || { x: WORLD.x, y: WORLD.y };
  return [wx - cam.x + CHART.x, wy - cam.y + CHART.y];
}

/**
 * Ease the camera after the ship. While a jump-travel runs, the target leads
 * toward the destination; while drifting, the ship's own velocity leads;
 * while holding, the view leans a little toward the selected site so the
 * objective stays in frame.
 */
export function updateCamera(state, dt) {
  if (!state.camera) state.camera = makeCamera(state.ship.x, state.ship.y);
  const ship = state.ship;
  let tx = ship.x;
  let ty = ship.y;
  if (state.travel) {
    tx += (state.travel.toX - ship.x) * 0.30;
    ty += (state.travel.toY - ship.y) * 0.30;
  } else if (Math.abs(ship.vx) + Math.abs(ship.vy) > 12) {
    tx += ship.vx * 0.55;
    ty += ship.vy * 0.55;
  } else {
    const sel = state.sector.sites.find((s) => s.id === state.selected);
    if (sel) {
      tx += (sel.x - ship.x) * 0.16;
      ty += (sel.y - ship.y) * 0.16;
    }
  }
  const goal = makeCamera(tx, ty);
  const k = Math.min(1, dt * 2.6);
  state.camera.x += (goal.x - state.camera.x) * k;
  state.camera.y += (goal.y - state.camera.y) * k;
  clampCamera(state.camera);
}
