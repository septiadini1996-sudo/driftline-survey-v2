// DRIFTLINE — scan.js
// The scanner: spend 2 fuel to open a site's card — what it holds, what it is worth,
// what it threatens. Unscanned sites stay silhouettes marked "?".
import { ECON } from './config.js';
import { inScanRange } from './physics.js';
import { hazardActive, jumpCostFor } from './hazards.js';

/**
 * The scan bill for one site, modifiers in the open: the base price, the
 * captain's discount (Ada Voss reads the scanner for 1 less), and the SOLAR
 * GLARE surcharge where that hazard bites (+2 per grade, answered by LENS).
 */
export function scanCostFor(state, site) {
  let cost = ECON.scanCost - (state.captain === 'ada' ? 1 : 0);
  const hz = site ? hazardActive(state, site) : null;
  if (hz && hz.id === 'glare') cost += 2 * hz.grade;
  return Math.max(1, cost);
}

export const SCAN_TEXT = {
  terran: 'A blue world with weather. Old oceans, older ruins.',
  ember: 'A cracked world, glowing from inside. Landing is hot work.',
  ice: 'A frozen ocean under a thin sky. Something sings below the ice.',
  garden: 'A green world that answers scans with birdsong static.',
  relic: 'A station older than the sector charts. Its doors still open.',
  wreck: 'A dead ship, still warm in places. Its manifest is intact.',
  cache: 'A fuel depot, sealed and full. Someone left it for you.',
  cradle: 'THE CRADLE. The far edge of the chart. Bring the survey’s discoveries here.',
};

/** Validate a scan without applying it — the scan sequence checks first,
 *  launches its wave from the ship, and reveals only when the wave arrives. */
export function scanCheck(state, site) {
  if (!site) return { ok: false, reason: 'NO SITE SELECTED' };
  if (site.swallowed) return { ok: false, reason: `THE STORM TOOK ${site.name}` };
  if (site.scanned) return { ok: false, reason: 'ALREADY SCANNED' };
  if (!inScanRange(state, site)) return { ok: false, reason: 'OUT OF SCANNER RANGE — JUMP CLOSER' };
  const free = state.freeScans > 0;
  if (!free && state.fuel < scanCostFor(state, site)) return { ok: false, reason: 'NOT ENOUGH FUEL TO SCAN' };
  return { ok: true, free };
}

/** Apply a scan: pay, reveal, ring. The card opens on ok. */
export function scanSite(state, site) {
  const chk = scanCheck(state, site);
  if (!chk.ok) return chk;
  if (chk.free) state.freeScans -= 1;
  else state.fuel -= scanCostFor(state, site);
  site.scanned = true;
  site.litAt = state.time;
  state.scanRings.push({ x: site.x, y: site.y, r: 6, max: site.radius + 90, a: 1 });
  state.message = `SCAN COMPLETE — ${site.name}: ${SCAN_TEXT[site.type]}`;
  return { ok: true, free: chk.free };
}

/** The card data a scanned site shows: contents, value, hazard, dock cost.
 *  `value` is what docking actually pays: the site's base science times its
 *  ring multiplier (the ring is part of the price, never a surprise). */
export function siteCard(state, site) {
  if (!site) return null;
  const dist = Math.hypot(state.ship.x - site.x, state.ship.y - site.y);
  return {
    name: site.name,
    label: site.label,
    scanned: site.scanned,
    value: site.value * (site.mult || 1),
    baseValue: site.value,
    ring: site.ring || 1,
    mult: site.mult || 1,
    hazard: site.hazard,
    distance: Math.round(dist),
    jumpFuel: jumpCostFor(state, state.ship, site),
    scanCost: scanCostFor(state, site),
    inRange: inScanRange(state, site),
    docked: Math.hypot(state.ship.x - site.x, state.ship.y - site.y) < site.radius + ECON.dockRadius,
    text: site.scanned ? SCAN_TEXT[site.type] : 'Unscanned silhouette. Scan to reveal what it holds.',
  };
}
