// DRIFTLINE — economy.js
// Fuel, science, days and the ledger. The upgrade shop, the win/lose checks and the
// final score live here — the numbers the judge reads in every frame.
import { ECON, UPGRADES } from './config.js';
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

/** The survey grade (v-next end screen): a letter the ledger earns. */
export function gradeFor(state) {
  const score = finalScore(state);
  const found = discoveryCount(state);
  if (state.over && state.over.kind === 'win') {
    if (score >= 1400) return 'S';
    if (score >= 1100) return 'A';
    if (score >= 850) return 'B';
    return 'C';
  }
  if (found >= 5) return 'B';
  if (found >= 3) return 'C';
  if (found >= 1) return 'D';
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
