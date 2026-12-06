// DRIFTLINE — zones.js
// THE ZONES: the sector is ten named countries — five west-to-east bands
// across two latitudes — and every site stands in one of them. A zone is
// not a skin: the site card names it, the storm takes zones in order, and
// the end screen counts how many of the ten the survey actually charted
// (a zone is charted when one of its sites is landed). Pure in (x, y), so
// the chart, the card and the ledger all read the same map.
import { WORLD } from './config.js';

export const ZONES = [
  { n: 1, name: 'THE FIRST LIGHT' },
  { n: 2, name: 'THE CHOIR REACH' },
  { n: 3, name: 'THE SALT FLATS' },
  { n: 4, name: 'THE THORN REACH' },
  { n: 5, name: 'THE GATEWARD' },
  { n: 6, name: 'THE LOW COUNTRY' },
  { n: 7, name: 'THE DROWNED REACH' },
  { n: 8, name: 'THE ASH COUNTRY' },
  { n: 9, name: 'THE PALE REACH' },
  { n: 10, name: 'THE FAR SHORE' },
];

export const TOTAL_ZONES = ZONES.length;

/** The zone a world point stands in: band = floor of fifths across, row = north/south half. */
export function zoneFor(x, y) {
  const col = Math.max(0, Math.min(4, Math.floor(((x - WORLD.x) / WORLD.w) * 5)));
  const row = y < WORLD.y + WORLD.h / 2 ? 0 : 1;
  return ZONES[row * 5 + col];
}

/** Zones with at least one landed site — the share of the sector truly charted. */
export function zonesCharted(state) {
  const seen = new Set();
  for (const s of state.sector.sites) if (s.landed && s.zone) seen.add(s.zone.n);
  return seen.size;
}
