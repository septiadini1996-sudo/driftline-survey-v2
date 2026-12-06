// DRIFTLINE — economy.js
// Fuel, science, days and the ledger. The upgrade shop, the win/lose checks and the
// final score live here — the numbers the judge reads in every frame.
import { ECON, UPGRADES, SURFACE } from './config.js';
import { discoveryCount } from './discoveries.js';

/** Buy an upgrade with science. Returns {ok, reason}. */
export function buyUpgrade(state, id) {
  const up = UPGRADES.find((u) => u.id === id);
  if (!up) return { ok: false, reason: 'NO SUCH UPGRADE' };
  if (state.upgrades[id]) return { ok: false, reason: 'ALREADY OWNED' };
  if (id !== 'tank' && !state.shopUnlocked) return { ok: false, reason: 'FIND A RELIC FIRST — THE SHOP IS LOCKED' };
  if (state.science < up.cost) return { ok: false, reason: `NEED ${up.cost} SCIENCE` };
  state.science -= up.cost;
  state.upgrades[id] = true;
  up.apply(state);
  state.message = `UPGRADE — ${up.name} INSTALLED. ${up.desc}.`;
  return { ok: true };
}

// ---- WORKED SITES & THE LADE (v-next+) ---------------------------------------
// A site whose survey is TUNTAS — scanned from orbit and stripped of every
// surface find — becomes WORKED: it seeps science into the hold each day,
// scaled by its ring, until its lade runs dry at the cap. The storm stops
// the seep when it takes the site. (After the CINDER ATLAS frame's lades,
// in our own numbers.)
export const LADE_RATE = [0, 2, 4, 7, 12]; // science per day, by ring 1..4
export const LADE_CAP = 60; // total science one worked site will ever seep

/** Is this site's survey complete — scanned, and every find taken? */
export function siteWorked(state, site) {
  if (!site || !site.scanned) return false;
  return ((state.surfTaken || {})[site.id] || []).length >= SURFACE.findsPerSite;
}

/** What a site seeps per day right now (0 when unworked, capped or taken). */
export function ladeRateFor(state, site) {
  if (!siteWorked(state, site) || site.swallowed) return 0;
  if (((state.ladePaid || {})[site.id] || 0) >= LADE_CAP) return 0;
  return LADE_RATE[site.ring || 1];
}

/** The whole sector's seep, per day — the number the frame carries. */
export function ladePerDay(state) {
  return state.sector.sites.reduce((sum, s) => sum + ladeRateFor(state, s), 0);
}

/** Credit one day of seep. Called on every day advance; returns what landed. */
export function ladeTick(state) {
  let gained = 0;
  state.ladePaid = state.ladePaid || {};
  for (const site of state.sector.sites) {
    const rate = ladeRateFor(state, site);
    if (!rate) continue;
    const pay = Math.min(rate, LADE_CAP - (state.ladePaid[site.id] || 0));
    if (pay > 0) {
      state.ladePaid[site.id] = (state.ladePaid[site.id] || 0) + pay;
      gained += pay;
    }
  }
  if (gained > 0) {
    state.science += gained;
    state.log.push(`DAY ${state.day} — Worked sites seep +${gained} SCIENCE into the hold`);
  }
  state.ladePerDay = ladePerDay(state);
  return gained;
}

/** Final score: science + leftover fuel x2 + discoveries x50. */
export function finalScore(state) {
  return state.science + Math.floor(state.fuel) * 2 + discoveryCount(state) * 50;
}

export function ledgerLines(state) {
  return [
    `FUEL ${Math.floor(state.fuel)} / ${state.fuelCap}`,
    `SCIENCE ${state.science}`,
    `DAY ${state.day} / ${ECON.dayLimit}`,
    `DISCOVERIES ${discoveryCount(state)} / ${ECON.targetDiscoveries}`,
  ];
}

/** Check the end conditions. Returns 'win' | 'adrift' | 'time' | null. */
export function checkEnd(state) {
  if (state.over) return state.over.kind;
  if (state.atCradle && discoveryCount(state) >= ECON.targetDiscoveries) return 'win';
  if (state.fuel <= 0) return 'adrift';
  if (state.day >= ECON.dayLimit) return 'time';
  return null;
}

/** The survey grade (v-next end screen): a letter the ledger earns. The
 *  bands were re-based when the sector doubled (the R3 scale package) and
 *  again when it tripled (the R3 sprint): a lean winning route home —
 *  docks only, no surfaces driven — scores ~3280, so A asks for a survey
 *  that also worked the ground, and S for a rich one on top of that. */
export function gradeFor(state) {
  const score = finalScore(state);
  const found = discoveryCount(state);
  if (state.over && state.over.kind === 'win') {
    if (score >= 5000) return 'S';
    if (score >= 3450) return 'A';
    if (score >= 2500) return 'B';
    return 'C';
  }
  if (found >= 15) return 'B';
  if (found >= 9) return 'C';
  if (found >= 3) return 'D';
  return 'F';
}

/** The ship's condition, in one line of numbers, for the end screen. */
export function shipCondition(state) {
  const tankPct = Math.round((state.fuel / state.fuelCap) * 100);
  const ups = Object.keys(state.upgrades || {}).length;
  if (state.over && state.over.kind === 'adrift') return `ADRIFT — TANKS DRY · ${ups} UPGRADES FITTED`;
  if (state.over && state.over.kind === 'stranded') return `STRANDED — ROVER OUT OF REACH · ${ups} UPGRADES FITTED`;
  return `HULL SOUND · TANKS ${tankPct}% · ${ups} UPGRADES FITTED`;
}

export function endTitle(kind) {
  if (kind === 'win') return 'SURVEY COMPLETE';
  if (kind === 'adrift') return 'ADRIFT';
  if (kind === 'stranded') return 'STRANDED';
  return 'THE SURVEY ENDS';
}

export function endText(kind, state) {
  if (kind === 'win') return `The Kestrel reached THE CRADLE with ${discoveryCount(state)} discoveries logged. The sector is charted. The map is yours.`;
  if (kind === 'adrift') return 'The tank ran dry in the dark between stars. The survey is frozen where the Kestrel stopped.';
  if (kind === 'stranded') return 'The rover’s tank ran dry too far from the lander. The Kestrel waits in orbit for a crew that walks home in its log, not in person.';
  return `Day ${ECON.dayLimit} came and the survey window closed. The Kestrel turns home with what it found.`;
}
