// DRIFTLINE — materials.js
// MATERIALS: every surface find, besides its science, yields one unit of a
// MATERIAL — the physical salvage the rover hauls back to the Kestrel.
// Eight kinds per world family, 64 kinds in the sector, named in this file
// and nowhere else: a find of form i banks kind (i mod 8) of its family, so
// the count in the title is a count of rows in this table. Units banked and
// kinds met are state, read by the surface strip, the cargo line and the
// end screen's ledger.

export const MATERIALS = {
  terran: ['Tide Glass', 'Reef Copper', 'Kelp Fibre', 'Stormglass Ingot', 'Pearl Dust', 'Driftwood Heart', 'Salt Crystal', 'Coral Bone'],
  ember: ['Obsidian Plate', 'Basalt Wool', 'Magma Ingot', 'Ash Silk', 'Ember Resin', 'Pyre Steel', 'Vent Coral', 'Coal Diamond'],
  ice: ['Choir Ice', 'Rime Silver', 'Aurora Glass', 'Frost Amber', 'Deep Ice Core', 'Sleet Pearl', 'Glacier Salt', 'Winter Oil'],
  garden: ['Sail Leaf', 'Pollen Gold', 'Amber Dew', 'Root Silk', 'Sunpetal Oil', 'Fern Wool', 'Thorn Ivory', 'Dew Crystal'],
  relic: ['Brass Plate', 'Ghost Wire', 'Archive Vellum', 'Star Iron', 'Pilgrim Bronze', 'Echo Crystal', 'Seal Wax', 'Astrolabe Steel'],
  wreck: ['Hull Plate', 'Black Box Core', 'Manifest Steel', 'Widow Silver', 'Rust Velvet', 'Comet Iron', 'Sabre Steel', 'Signal Glass'],
  cache: ['Cell Core', 'Fuel Heart', 'Cold Ampoule', 'Depot Copper', 'Beacon Glass', 'Ignition Wire', 'Vault Steel', 'Reserve Wax'],
  cradle: ['Cradle Seedwood', 'First Light Glass', 'Hearth Stone', 'Dawn Gold', 'Pilgrim Oak', 'Gate Crystal', 'Answering Amber', 'Dawn Steel'],
};

export const KINDS_PER_FAMILY = 8;
export const TOTAL_MATERIALS = Object.values(MATERIALS).reduce((n, list) => n + list.length, 0);

/** The material kind one find banks: family by world type, kind by form. */
export function materialFor(type, formIndex) {
  const list = MATERIALS[type] || MATERIALS.terran;
  const k = ((formIndex % KINDS_PER_FAMILY) + KINDS_PER_FAMILY) % KINDS_PER_FAMILY;
  return { key: `${type}:${k}`, name: list[k] };
}

/** Bank one unit of the find's material. Returns the material banked. */
export function bankMaterial(state, type, formIndex) {
  const m = materialFor(type, formIndex);
  state.materials = state.materials || {};
  state.materials[m.key] = (state.materials[m.key] || 0) + 1;
  return m;
}

/** Total material units in the hold. */
export function materialsBanked(state) {
  return Object.values(state.materials || {}).reduce((n, c) => n + c, 0);
}

/** Distinct material kinds the survey has banked at least once. */
export function materialKinds(state) {
  return Object.keys(state.materials || {}).length;
}
