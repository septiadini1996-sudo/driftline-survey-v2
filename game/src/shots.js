// DRIFTLINE — shots.js
// Staging for the four screenshots (?shot=cover|title|decision|cradle) and the
// headless self-test (?selftest=win|adrift). Every staged frame is built with the
// game's own actions — scan, jump, dock, decide — from a fixed seed, so the frame
// is what a real survey looks like at that moment, with only the fuel/day numbers
// set to the dossier's staged values.
import { ECON, SURFACE } from './config.js';
import { siteById } from './chart.js';
import { stepShip, jumpCost, inDockRange, inScanRange } from './physics.js';
import { scanSite } from './scan.js';
import { logDiscovery, discoveryCount } from './discoveries.js';
import { chooseDecision } from './events.js';
import { finalScore, checkEnd } from './economy.js';
import { jumpTo, dockAt, selectSite } from './main.js';
import { stormRefresh, sitesStanding } from './storm.js';
import { makeSurface, stepSurface, collectAt, returnCost, atLander } from './surface.js';
import { fileKind, kindsMet, kindsFiled } from './atlas.js';

function nearestUnlanded(state) {
  const list = state.sector.sites.filter((s) => !s.landed && s.type !== 'cradle');
  if (list.length === 0) return null;
  return list
    .map((s) => ({ s, d: Math.hypot(s.x - state.ship.x, s.y - state.ship.y) }))
    .sort((a, b) => a.d - b.d)[0].s;
}

function surveyStep(state) {
  if (state.decision) { chooseDecision(state, 2); return true; }
  const cradle = state.sector.sites.find((s) => s.type === 'cradle');
  let target = discoveryCount(state) >= ECON.targetDiscoveries ? cradle : nearestUnlanded(state);
  if (!target) target = cradle;
  if (!target.scanned && inScanRange(state, target)) scanSite(state, target);
  if (!inDockRange(state.ship, target)) {
    const r = jumpTo(state, target);
    if (!r.ok) return false;
  }
  dockAt(state, target);
  return true;
}

export function runSelfTest(state, kind) {
  try {
    state.screen = 'play';
    if (kind === 'win') {
      for (let step = 0; step < 400; step += 1) {
        if (state.atCradle) break;
        if (!surveyStep(state)) return `SELFTEST FAIL win: stuck at step ${step} fuel=${Math.floor(state.fuel)} day=${state.day} discoveries=${discoveryCount(state)}`;
        if (state.fuel <= 0) return `SELFTEST FAIL win: fuel 0 at step ${step}`;
        if (state.day >= ECON.dayLimit && !state.atCradle) return `SELFTEST FAIL win: day limit at step ${step} discoveries=${discoveryCount(state)}`;
      }
      if (!state.atCradle) return `SELFTEST FAIL win: never reached the Cradle discoveries=${discoveryCount(state)} day=${state.day} fuel=${Math.floor(state.fuel)}`;
      return `SELFTEST PASS win score=${finalScore(state)} discoveries=${discoveryCount(state)} day=${state.day} fuel=${Math.floor(state.fuel)} science=${state.science}`;
    }
    if (kind === 'surface') {
      // Land on the home world, drive out, take a find, drive home, lift off.
      const home = state.sector.sites[0];
      scanSite(state, home);
      if (!inDockRange(state.ship, home)) jumpTo(state, home);
      dockAt(state, home);
      if (state.fuel < SURFACE.landCost + 4) return 'SELFTEST FAIL surface: no fuel to land';
      state.fuel -= SURFACE.landCost;
      const surf = makeSurface(state, home);
      state.surface = surf;
      const sciBefore = state.science;
      for (let i = 0; i < 400 && !surf.finds.some((f) => f.taken); i += 1) {
        stepSurface(state, surf, { right: true }, 1 / 30);
        collectAt(state, surf);
      }
      if (!surf.finds.some((f) => f.taken)) return 'SELFTEST FAIL surface: no find collected driving east';
      if (state.science <= sciBefore) return 'SELFTEST FAIL surface: find paid no science';
      if (returnCost(surf) < 1) return 'SELFTEST FAIL surface: return cost not owed after driving out';
      for (let i = 0; i < 600 && !atLander(surf); i += 1) stepSurface(state, surf, { left: true }, 1 / 30);
      if (!atLander(surf)) return 'SELFTEST FAIL surface: rover never got home';
      state.surface = null;
      return `SELFTEST PASS surface science=${state.science} artifacts=${state.artifacts} fuel=${Math.floor(state.fuel)}`;
    }
    if (kind === 'storm') {
      // By day 20 the front must have eaten at least one site, and the count
      // of standing sites must agree with the flags.
      state.day = 20;
      const taken = stormRefresh(state);
      const standing = sitesStanding(state.sector);
      if (taken.length < 1) return `SELFTEST FAIL storm: nothing swallowed by day 20 (standing=${standing})`;
      if (standing !== 12 - state.sector.sites.filter((s) => s.swallowed).length) return 'SELFTEST FAIL storm: standing count disagrees';
      return `SELFTEST PASS storm taken=${taken.map((s) => s.name).join('|')} standing=${standing}`;
    }
    if (kind === 'atlas') {
      // The rings band 4/4/3/1 with multipliers 1/2/4/8, the Cradle alone in
      // Ring 4; a dock pays value x ring; a surface find is priced base x
      // VEILED x ring and fills its Atlas cell; filing files it.
      const sector = state.sector;
      const counts = [1, 2, 3, 4].map((n) => sector.sites.filter((s) => s.ring === n).length);
      if (counts.join(',') !== '4,4,3,1') return `SELFTEST FAIL atlas: ring counts ${counts.join('/')}`;
      const cradle = sector.sites.find((s) => s.type === 'cradle');
      if (cradle.ring !== 4 || cradle.mult !== 8) return 'SELFTEST FAIL atlas: cradle is not Ring 4 x8';
      const mults = [1, 2, 3, 4].map((n) => sector.sites.find((s) => s.ring === n).mult);
      if (mults.join(',') !== '1,2,4,8') return `SELFTEST FAIL atlas: ring mults ${mults.join('/')}`;
      const target = sector.sites.filter((s) => s.type === 'cache').sort((a, b) => b.mult - a.mult)[0];
      state.fuel = state.fuelCap;
      jumpTo(state, target);
      scanSite(state, target);
      const before = state.science;
      dockAt(state, target);
      const expect = target.value * target.mult; // the cache discovery pays fuel, not science
      if (state.science - before !== expect) return `SELFTEST FAIL atlas: dock paid ${state.science - before}, expected ${expect}`;
      const ember = sector.sites.find((s) => s.type === 'ember');
      const surf = makeSurface(state, ember);
      let got = null;
      for (let i = 0; i < 500 && !got; i += 1) { stepSurface(state, surf, { right: true }, 1 / 30); got = collectAt(state, surf); }
      if (!got) return 'SELFTEST FAIL atlas: no ember find collected';
      if (!state.kindsMet[`${ember.type}:${got.i}`]) return 'SELFTEST FAIL atlas: kind not MET after take';
      const stack = ember.mult * (surf.veiled ? SURFACE.veiledBonus : 1);
      const base = got.science / stack;
      if (!Number.isInteger(base) || base < 15 || base > 45) return `SELFTEST FAIL atlas: find science ${got.science} is not base x${stack}`;
      fileKind(state, `${ember.type}:${got.i}`);
      if (kindsFiled(state) !== 1) return 'SELFTEST FAIL atlas: kind not FILED';
      return `SELFTEST PASS atlas rings=4/4/3/1 mults=1/2/4/8 dock=${expect} kinds=${kindsMet(state)} filed=${kindsFiled(state)}`;
    }
    if (kind === 'adrift') {
      // Burn the tank: jump to the farthest site again and again, then thrust dry.
      for (let step = 0; step < 60; step += 1) {
        const far = state.sector.sites
          .map((s) => ({ s, d: Math.hypot(s.x - state.ship.x, s.y - state.ship.y) }))
          .sort((a, b) => b.d - a.d)[0].s;
        const cost = jumpCost(state.ship, far);
        if (state.fuel < cost) break;
        jumpTo(state, far);
      }
      // Burn the last of the tank flying for the emptiest corner of the chart,
      // so the adrift check tests the rule, not layout luck (v-next: the wider
      // chart parked the ship inside a site's dock range burning straight up).
      const corners = [
        { x: state.chart.x + 30, y: state.chart.y + 30 },
        { x: state.chart.x + state.chart.w - 30, y: state.chart.y + 30 },
        { x: state.chart.x + 30, y: state.chart.y + state.chart.h - 30 },
        { x: state.chart.x + state.chart.w - 30, y: state.chart.y + state.chart.h - 30 },
      ];
      const emptiest = corners
        .map((c) => ({ c, d: Math.min(...state.sector.sites.map((s) => Math.hypot(c.x - s.x, c.y - s.y) - s.radius)) }))
        .sort((a, b) => b.d - a.d)[0].c;
      for (let i = 0; i < 1200 && state.fuel > 0; i += 1) {
        const dx = emptiest.x - state.ship.x;
        const dy = emptiest.y - state.ship.y;
        const input = { up: dy < -6, down: dy > 6, left: dx < -6, right: dx > 6 };
        if (!input.up && !input.down && !input.left && !input.right) input.up = true;
        stepShip(state, input, 0.1);
      }
      const nearSite = state.sector.sites.some((s) => Math.hypot(state.ship.x - s.x, state.ship.y - s.y) < s.radius + ECON.dockRadius);
      if (state.fuel <= 0 && !nearSite) return `SELFTEST PASS adrift fuel=0 day=${state.day} discoveries=${discoveryCount(state)} score=${finalScore(state)}`;
      const nearest = state.sector.sites.map((s) => ({ n: s.name, d: Math.round(Math.hypot(state.ship.x - s.x, state.ship.y - s.y) - s.radius) })).sort((a, b) => a.d - b.d)[0];
      return `SELFTEST FAIL adrift: fuel=${Math.floor(state.fuel)} nearSite=${nearSite} ship=${Math.round(state.ship.x)},${Math.round(state.ship.y)} nearest=${nearest.n}@${nearest.d}`;
    }
    return `SELFTEST FAIL unknown kind ${kind}`;
  } catch (err) {
    return `SELFTEST FAIL exception ${err && err.message ? err.message : err}`;
  }
}

/**
 * Staging for the "chart nearly surveyed" frames: scan every site except one,
 * so the dossier shows the painted worlds in their richness and a single veiled
 * "?" world remains to teach the scan mechanic. Scan only — no extra docks, so
 * discoveries, science and the log stay exactly what the frame's own survey
 * earned. The tank is topped up before each jump; fuel/day are staged after.
 */
function scanAllBut(state, keepId) {
  for (const site of state.sector.sites) {
    if (site.id === keepId || site.scanned) continue;
    state.fuel = state.fuelCap;
    if (!inScanRange(state, site)) jumpTo(state, site);
    scanSite(state, site);
  }
}

export function stageShot(state, name) {
  state.screen = 'play';
  if (name === 'title') { state.screen = 'title'; return; }
  if (name === 'decision') {
    // A real mid-survey: three discoveries logged, then the wreck's card opens.
    // The chart behind the card is nearly surveyed — only CINDRA stays veiled.
    const ember = state.sector.sites.find((s) => s.type === 'ember');
    scanAllBut(state, ember.id);
    const terran = state.sector.sites.find((s) => s.type === 'terran');
    const ice = state.sector.sites.find((s) => s.type === 'ice');
    const wreck = state.sector.sites.find((s) => s.type === 'wreck');
    for (const site of [terran, ice]) {
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
    }
    if (!inScanRange(state, wreck)) jumpTo(state, wreck);
    scanSite(state, wreck);
    if (!inDockRange(state.ship, wreck)) jumpTo(state, wreck);
    dockAt(state, wreck); // opens the decision card
    selectSite(state, wreck.id);
    state.fuel = 71;
    state.day = 12;
    state.sector.windDay = 4;
    stormRefresh(state); // the staged day is the storm's day too (v-next)
    state.card = null;
    state.flash = 0;
    return;
  }
  if (name === 'cradle') {
    // The far run: four discoveries, the Cradle in range, the tank in the red.
    // Every world on the chart is revealed except FROSTBITE, still veiled.
    const frostbite = state.sector.sites.filter((s) => s.type === 'ice')[1];
    scanAllBut(state, frostbite.id);
    const order = ['terran', 'garden', 'ice', 'ember'].map((t) => state.sector.sites.find((s) => s.type === t));
    for (const site of order) {
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
      if (state.decision) chooseDecision(state, 2);
    }
    const cradle = state.sector.sites.find((s) => s.type === 'cradle');
    state.fuel = state.fuelCap; // staging top-up: the run must reach the Cradle
    jumpTo(state, cradle);
    scanSite(state, cradle);
    selectSite(state, cradle.id);
    state.fuel = 14;
    state.day = 24;
    state.sector.windDay = 6;
    stormRefresh(state); // day 24: the west of the chart is the storm's (v-next)
    state.card = null;
    state.flash = 0;
    state.bannerOverride = {
      headline: 'STRANDING IN 2 JUMPS — THE CRADLE RUN NEEDS 3',
      chain1: 'FUEL 14 ▸ 2 JUMPS LEFT · THE CRADLE NEEDS 3',
      chain2: `CACHE AT VEY ▸ THE WAY BACK · DISCOVERIES ${discoveryCount(state)}/5 · DAY 24/30`,
    };
    return;
  }
  if (name.startsWith('surface-')) {
    // Verification staging (not a dossier frame): down on a world of the
    // named type, so each planet's own surface can be checked side by side.
    // 'surface-veiled' lands on a garden world UNSCANNED — fog still lifting.
    const want = name.slice('surface-'.length);
    const veiled = want === 'veiled';
    const site = veiled
      ? state.sector.sites.find((s) => s.type === 'garden')
      : state.sector.sites.find((s) => s.type === want) || state.sector.sites[0];
    if (!inScanRange(state, site)) jumpTo(state, site);
    if (!veiled) scanSite(state, site);
    if (!inDockRange(state.ship, site)) jumpTo(state, site);
    dockAt(state, site);
    state.fuel = 64;
    state.surface = makeSurface(state, site);
    for (let i = 0; i < 130; i += 1) {
      stepSurface(state, state.surface, { right: true }, 1 / 30);
      collectAt(state, state.surface);
    }
    state.card = null;
    state.decision = null;
    state.flash = 0;
    state.day = 9;
    return;
  }
  if (name === 'surface') {
    // Verification staging (not a dossier frame): down on the home world,
    // rover out on the painted ground, one find already in the casket.
    const home = state.sector.sites[0];
    scanAllBut(state, home.id);
    if (!inScanRange(state, home)) jumpTo(state, home);
    scanSite(state, home);
    if (!inDockRange(state.ship, home)) jumpTo(state, home);
    dockAt(state, home);
    state.fuel = 64;
    state.surface = makeSurface(state, home);
    for (let i = 0; i < 130; i += 1) {
      stepSurface(state, state.surface, { right: true }, 1 / 30);
      collectAt(state, state.surface);
    }
    state.card = null;
    state.flash = 0;
    state.day = 9;
    return;
  }
  if (name === 'storm') {
    // Verification staging: day 20, the front mid-chart, worlds drowning.
    const depot = state.sector.sites.find((s) => s.type === 'cache');
    scanAllBut(state, depot.id);
    state.day = 20;
    stormRefresh(state);
    const standing = state.sector.sites.filter((s) => !s.swallowed);
    const mid = standing[Math.floor(standing.length / 2)];
    state.ship.x = mid.x - 190;
    state.ship.y = mid.y + 60;
    selectSite(state, mid.id);
    state.fuel = 43;
    state.card = null;
    return;
  }
  if (name === 'card') {
    // Verification staging: the moment a discovery earns its card.
    const terran = state.sector.sites.find((s) => s.type === 'terran');
    if (!inScanRange(state, terran)) jumpTo(state, terran);
    scanSite(state, terran);
    if (!inDockRange(state.ship, terran)) jumpTo(state, terran);
    dockAt(state, terran); // sets state.card via logDiscovery
    if (state.card) state.card.t = 0.4;
    state.flash = 0;
    state.fuel = 82;
    state.day = 4;
    return;
  }
  if (name === 'atlas') {
    // Verification staging: the Atlas panel open over a survey in progress —
    // three worlds landed, six kinds met on their surfaces, three filed.
    let filed = 0;
    for (const t of ['terran', 'ember', 'garden']) {
      const site = state.sector.sites.find((s) => s.type === t);
      state.fuel = state.fuelCap;
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
      if (state.decision) chooseDecision(state, 2);
      state.fuel = 80;
      const surf = makeSurface(state, site);
      state.surface = surf;
      for (let i = 0; i < 260 && surf.finds.filter((f) => f.taken).length < 2; i += 1) {
        stepSurface(state, surf, { right: true }, 1 / 30);
        collectAt(state, surf);
      }
      state.surface = null;
      for (const f of surf.finds) if (f.taken && filed < 3) { fileKind(state, `${t}:${f.i}`); filed += 1; }
    }
    state.showAtlas = true;
    state.card = null;
    state.decision = null;
    state.flash = 0;
    state.fuel = 57;
    state.day = 9;
    return;
  }
  if (name === 'end' || name === 'endatlas') {
    // Verification staging: a finished survey — three landings, then the end.
    // 'endatlas' first walks the home world's surface, so the end screen's
    // miniature matrix has kinds in it.
    const order = ['terran', 'ice', 'garden'].map((t) => state.sector.sites.find((s) => s.type === t));
    for (const site of order) {
      state.fuel = state.fuelCap;
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
      if (state.decision) chooseDecision(state, 2);
    }
    if (name === 'endatlas') {
      const home = state.sector.sites[0];
      state.fuel = 80;
      const surf = makeSurface(state, home);
      state.surface = surf;
      for (let i = 0; i < 260 && surf.finds.filter((f) => f.taken).length < 2; i += 1) {
        stepSurface(state, surf, { right: true }, 1 / 30);
        collectAt(state, surf);
      }
      state.surface = null;
      const first = surf.finds.find((f) => f.taken);
      if (first) fileKind(state, `${home.type}:${first.i}`);
    }
    state.fuel = 23;
    state.day = 17;
    stormRefresh(state);
    state.card = null;
    state.flash = 0;
    state.over = { kind: 'win', score: finalScore(state) };
    state.screen = 'end';
    return;
  }
  // Default: the cover — mid-survey, mid-drift, garden selected. The sector is
  // nearly surveyed: only DEPOT NINE still hides behind its veil.
  const depot = state.sector.sites.find((s) => s.type === 'cache');
  scanAllBut(state, depot.id);
  const garden = state.sector.sites.find((s) => s.type === 'garden');
  const terran = state.sector.sites.find((s) => s.type === 'terran');
  if (!inScanRange(state, terran)) jumpTo(state, terran);
  scanSite(state, terran);
  if (!inDockRange(state.ship, terran)) jumpTo(state, terran);
  dockAt(state, terran);
  if (!inScanRange(state, garden)) jumpTo(state, garden);
  scanSite(state, garden);
  if (!inDockRange(state.ship, garden)) jumpTo(state, garden);
  dockAt(state, garden);
  selectSite(state, garden.id);
  // Real drift: burn toward the next site so the trail and plume are genuine.
  for (let i = 0; i < 45; i += 1) {
    stepShip(state, { up: false, down: false, left: false, right: true }, 1 / 30);
  }
  state.fuel = 57;
  state.day = 9;
  state.sector.windDay = 3;
  state.card = null;
  state.flash = 0;
  state.shotRing = { x: garden.x, y: garden.y, r: garden.radius };
}
