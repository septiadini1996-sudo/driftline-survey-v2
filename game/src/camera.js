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

// ---- the orbital chart (v4.10) -------------------------------------------------
// A staged chart frame may ask for the sector drawn as an orbital system:
// every world on a concentric ring around the home star — angle and ring
// kept from the true geography, radius re-banded so the whole system fits
// one field. Pure geometry: nothing in the game reads a position back
// from it, so no rule, number or save can move. v4.12 (Cio's word, 7 Dec:
// the panels ate the planets' room) widens the system — slimmer rails
// free the field's flanks, the bands stretch and the squash eases, so
// the worlds stand larger on a broader field. v4.13 (Cio's word, 7 Dec:
// 'hapus aja banner kiri dan kanan, fokus ke cincin dan planetnya') takes
// the rails away altogether — the field is the whole chart, the bands
// stretch to its edges and the squash eases again to hold the height.
export const ORB = {
  cx: 640, cy: 405, squash: 0.68,
  bands: [[112, 196], [196, 282], [282, 366], [366, 448]],
};

/** A world point's orbital seat at an explicit angle (the nudge pass turns it). */
export function orbitalPointAt(state, wx, wy, angle) {
  const o = state.sector.origin;
  const d = Math.hypot(wx - o.x, wy - o.y);
  const edges = state.sector.rings.map((r) => r.r - 58);
  let band = edges.findIndex((e) => d <= e);
  if (band < 0) band = 3;
  const lo = band === 0 ? 0 : edges[band - 1];
  const frac = Math.max(0.05, Math.min(0.95, (d - lo) / Math.max(1, edges[band] - lo)));
  const [b0, b1] = ORB.bands[band];
  const rx = b0 + frac * (b1 - b0);
  return [ORB.cx + Math.cos(angle) * rx, ORB.cy + Math.sin(angle) * rx * ORB.squash];
}

/** A world point's orbital seat, at its true bearing from the origin. */
export function orbitalPoint(state, wx, wy) {
  const o = state.sector.origin;
  return orbitalPointAt(state, wx, wy, Math.atan2(wy - o.y, wx - o.x));
}

/** A site's orbital seat: its own ring is the band, its true distance the
 * place within it. An explicit angle overrides the true bearing. */
export function orbitalSitePoint(state, site, angle) {
  const o = state.sector.origin;
  const a = angle === undefined ? Math.atan2(site.y - o.y, site.x - o.x) : angle;
  const d = Math.hypot(site.x - o.x, site.y - o.y);
  const edges = state.sector.rings.map((r) => r.r - 58);
  const band = Math.max(0, Math.min(3, site.ring - 1));
  const lo = band === 0 ? 0 : edges[band - 1];
  const frac = Math.max(0.05, Math.min(0.95, (d - lo) / Math.max(1, edges[band] - lo)));
  const [b0, b1] = ORB.bands[band];
  const rx = b0 + frac * (b1 - b0);
  return [ORB.cx + Math.cos(a) * rx, ORB.cy + Math.sin(a) * rx * ORB.squash];
}

/** World -> screen (chart) coordinates under the state's camera. A staged
 * panorama frame (v4.9) carries its own whole-sector mapping instead:
 * the entire WORLD fitted between the chart's rails at one scale. */
export function worldToScreen(state, wx, wy) {
  if (state.orbital) {
    // The orbital chart (v4.10): a site's drawn seat — nudged clear of
    // the furniture by the field's own pass — is the seat every overlay
    // reads; any other point takes the raw projection.
    if (state.__orbPos) {
      for (const s of state.sector.sites) {
        if (s.x === wx && s.y === wy && state.__orbPos.has(s.id)) {
          const p = state.__orbPos.get(s.id);
          return [p.x, p.y];
        }
      }
    }
    return orbitalPoint(state, wx, wy);
  }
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
