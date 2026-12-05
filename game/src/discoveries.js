// DRIFTLINE — discoveries.js
// The eight discoveries. Each one lands in the DISCOVERY LOG, pays its bonus in
// numbers, and rewrites the route: relics open upgrades, gardens shield the wind,
// the ice choir pays for scans.
// Rarity tiers for the discovery card (v-next): every discovery carries a
// rarity, a short description and the effect it has on ship or route.
export const RARITY = {
  COMMON: { label: 'COMMON', color: '#D9F2FB' },
  RARE: { label: 'RARE', color: '#12B5E5' },
  EPIC: { label: 'EPIC', color: '#F97A1E' },
  LEGENDARY: { label: 'LEGENDARY', color: '#F5C61D' },
  MYTHIC: { label: 'MYTHIC', color: '#FF5A4E' },
};

export const DISCOVERIES = {
  terran: { name: 'The Glass Reef', text: 'A reef of glass coral, singing in the tide. +80 SCIENCE.', science: 80, fuel: 0, rarity: 'RARE', effect: '+80 SCIENCE' },
  ember: { name: 'The Ember Litany', text: 'The lava speaks in numbers. The route listens. +60 SCIENCE.', science: 60, fuel: 0, rarity: 'EPIC', effect: '+60 SCIENCE' },
  ice: { name: 'A Choir of Ice', text: 'Voices under the ice, harmonising. The crew hums along. 3 FREE SCANS.', science: 40, fuel: 0, freeScans: 3, rarity: 'RARE', effect: '3 FREE SCANS' },
  garden: { name: "The Garden's Answer", text: 'The garden grows a sail of leaves. SOLAR WIND -50%.', science: 60, fuel: 0, windShield: true, rarity: 'EPIC', effect: 'SOLAR WIND -50%' },
  relic: { name: "The Cartographer's Ghost", text: 'An old chart, still true. UPGRADES UNLOCKED at the shop.', science: 100, fuel: 0, unlockShop: true, rarity: 'LEGENDARY', effect: 'UPGRADES UNLOCKED' },
  wreck: { name: 'The Last Manifest', text: 'Names of the dead, logged with honour. +120 SCIENCE.', science: 120, fuel: 0, rarity: 'EPIC', effect: '+120 SCIENCE' },
  cache: { name: 'The Cold Pantry', text: 'Fuel, sealed against the dark. +30 FUEL.', science: 0, fuel: 30, rarity: 'COMMON', effect: '+30 FUEL' },
  cradle: { name: "The Cradle's Heart", text: 'The far edge answers back. +150 SCIENCE.', science: 150, fuel: 0, rarity: 'MYTHIC', effect: '+150 SCIENCE' },
};

/** Log a discovery for a landed site. Returns the discovery or null if already logged. */
export function logDiscovery(state, site) {
  if (site.discovered) return null;
  site.discovered = true;
  const d = DISCOVERIES[site.type];
  const entry = { name: d.name, text: d.text, site: site.name, day: state.day, rarity: d.rarity, effect: d.effect, science: d.science, sprite: site.spriteKey || site.type };
  state.discoveries.push(entry);
  state.log.push(`DAY ${state.day} — ${d.name} at ${site.name}`);
  state.science += d.science;
  if (d.fuel) state.fuel = Math.min(state.fuelCap, state.fuel + d.fuel);
  if (d.freeScans) state.freeScans += d.freeScans;
  if (d.windShield) state.windFactor *= 0.5;
  if (d.unlockShop) state.shopUnlocked = true;
  state.particles.push({ x: site.x, y: site.y, n: 26, t: 0, kind: 'discovery' });
  state.message = `DISCOVERY — ${d.name}. ${d.text}`;
  return entry;
}

/** Discoveries counted toward the Cradle's demand (HOLD doubles the count). */
export function discoveryCount(state) {
  return state.holdDouble ? state.discoveries.length * 2 : state.discoveries.length;
}
