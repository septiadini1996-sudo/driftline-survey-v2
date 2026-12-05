// DRIFTLINE — atlas.js
// THE ATLAS: the collection matrix over every surface find in the sector.
// The 96 surface finds are 8 families (one per world type) x 12 forms — a
// kind is one cell of that grid. A kind is MET when its find is taken off
// the ground; it is FILED when its discovery card is filed into the log
// (clicked away, or filed by the crew when the card's time runs out). The
// matrix lives in the HUD banner, on a panel of its own, and in miniature
// on the end screen — the survey's long memory, readable in every frame.
import { SURFACE_FINDS } from './surface.js';

export const FAMILIES = ['terran', 'ember', 'ice', 'garden', 'relic', 'wreck', 'cache', 'cradle'];

export const FAMILY_LABEL = {
  terran: 'TERRAN', ember: 'EMBER', ice: 'ICE', garden: 'GARDEN',
  relic: 'RELIC', wreck: 'WRECK', cache: 'CACHE', cradle: 'CRADLE',
};

export const FAMILY_CODE = {
  terran: 'TER', ember: 'EMB', ice: 'ICE', garden: 'GAR',
  relic: 'REL', wreck: 'WRE', cache: 'CAC', cradle: 'CRA',
};

export const FORM_LABEL = ['FORM I', 'FORM II', 'FORM III', 'FORM IV', 'FORM V', 'FORM VI', 'FORM VII', 'FORM VIII', 'FORM IX', 'FORM X', 'FORM XI', 'FORM XII'];
export const FORM_SHORT = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export const TOTAL_KINDS = 96;

/** The matrix key for one kind: a family (site type) and a form index 0..11. */
export function kindKey(type, i) { return `${type}:${i}`; }

/** The find name a matrix cell holds. */
export function kindName(type, i) { return (SURFACE_FINDS[type] || [])[i] || ''; }

/** Kinds the crew has taken off the ground. */
export function kindsMet(state) { return Object.keys(state.kindsMet || {}).length; }

/** Kinds whose cards have been filed into the log. */
export function kindsFiled(state) { return Object.keys(state.kindsFiled || {}).length; }

/** File one kind's card into the log (idempotent). */
export function fileKind(state, kind) {
  if (!kind) return;
  state.kindsFiled = state.kindsFiled || {};
  state.kindsFiled[kind] = true;
}
