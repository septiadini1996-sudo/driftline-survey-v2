// DRIFTLINE — shots.js
// Staging for the four screenshots (?shot=cover|title|decision|cradle) and the
// headless self-test (?selftest=win|adrift). Every staged frame is built with the
// game's own actions — scan, jump, dock, decide — from a fixed seed, so the frame
// is what a real survey looks like at that moment, with only the fuel/day numbers
// set to the dossier's staged values.
import { ECON, SURFACE, CHART, WORLD } from './config.js';
import { siteById } from './chart.js';
import { stepShip, jumpCost, inDockRange, inScanRange } from './physics.js';
import { scanSite, scanCostFor } from './scan.js';
import { logDiscovery, discoveryCount } from './discoveries.js';
import { chooseDecision, maybeCall } from './events.js';
import { finalScore, checkEnd, siteWorked, ladeTick, LADE_RATE } from './economy.js';
import { jumpTo, dockAt, selectSite } from './main.js';
import { stormRefresh, sitesStanding } from './storm.js';
import { makeSurface, stepSurface, collectAt, returnCost, atLander } from './surface.js';
import { fileKind, kindsMet, kindsFiled, TOTAL_KINDS } from './atlas.js';
import { hazardFor, hazardActive } from './hazards.js';
import { TOTAL_ZONES } from './zones.js';
import { materialsBanked, materialKinds, TOTAL_MATERIALS } from './materials.js';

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
    if (kind === 'drive') {
      // The drive, as a second game: down on CINDRA, the rover crosses a
      // ground-hazard field and pays its triple burn, takes a find that
      // banks a MATERIAL, and drives home on what is left.
      const ember = state.sector.sites.find((s) => s.type === 'ember');
      scanSite(state, ember);
      if (!inDockRange(state.ship, ember)) jumpTo(state, ember);
      dockAt(state, ember);
      if (state.fuel < SURFACE.landCost + 4) return 'SELFTEST FAIL drive: no fuel to land';
      state.fuel -= SURFACE.landCost;
      const surf = makeSurface(state, ember);
      state.surface = surf;
      state.surfVisits[ember.id] = true;
      if (!surf.hazards || surf.hazards.length !== 2) return `SELFTEST FAIL drive: ${surf.hazards ? surf.hazards.length : 0} ground-hazard fields, expected 2`;
      if (surf.variant !== ((ember.id % SURFACE.variants) + SURFACE.variants) % SURFACE.variants) return 'SELFTEST FAIL drive: surface variant is not the site\u2019s own';
      // Burn inside a field vs burn on clean ground, same steps from rest.
      const patch = surf.hazards[0];
      surf.rover.x = patch.x0 + 10; surf.rover.vx = 0;
      const f0 = state.fuel;
      for (let i = 0; i < 20; i += 1) stepSurface(state, surf, { right: true }, 1 / 30);
      const burnIn = f0 - state.fuel;
      if (!surf.inHazard && surf.rover.x < patch.x0) return 'SELFTEST FAIL drive: rover never entered the field';
      surf.rover.x = 200; surf.rover.vx = 0;
      const f1 = state.fuel;
      for (let i = 0; i < 20; i += 1) stepSurface(state, surf, { right: true }, 1 / 30);
      const burnOut = f1 - state.fuel;
      if (!(burnIn > burnOut * 1.8)) return `SELFTEST FAIL drive: field burn ${burnIn.toFixed(2)} not > clean burn ${burnOut.toFixed(2)} x1.8`;
      // Out to a find: it banks science AND a material.
      surf.rover.x = surf.landerX; surf.rover.vx = 0;
      let got = null;
      for (let i = 0; i < 900 && !got; i += 1) { stepSurface(state, surf, { right: true }, 1 / 30); got = collectAt(state, surf); }
      if (!got) return 'SELFTEST FAIL drive: no find collected driving east';
      if (!got.material) return 'SELFTEST FAIL drive: find banked no material';
      if (materialsBanked(state) < 1 || materialKinds(state) < 1) return 'SELFTEST FAIL drive: hold holds no material';
      for (let i = 0; i < 900 && !atLander(surf); i += 1) stepSurface(state, surf, { left: true }, 1 / 30);
      if (!atLander(surf)) return 'SELFTEST FAIL drive: rover never got home';
      state.surface = null;
      return `SELFTEST PASS drive hazards=2 variant=${surf.variant} burnIn=${burnIn.toFixed(2)} burnOut=${burnOut.toFixed(2)} material=${got.material} banked=${materialsBanked(state)}`;
    }
    if (kind === 'storm') {
      // By day 20 the front must have eaten at least one site, and the count
      // of standing sites must agree with the flags.
      state.day = 20;
      const taken = stormRefresh(state);
      const standing = sitesStanding(state.sector);
      if (taken.length < 1) return `SELFTEST FAIL storm: nothing swallowed by day 20 (standing=${standing})`;
      if (standing !== state.sector.sites.length - state.sector.sites.filter((s) => s.swallowed).length) return 'SELFTEST FAIL storm: standing count disagrees';
      return `SELFTEST PASS storm taken=${taken.map((s) => s.name).join('|')} standing=${standing}`;
    }
    if (kind === 'atlas') {
      // The rings band 36/36/36/36 (the far 35 share Ring 4 with the
      // Cradle) with multipliers 1/2/4/8; a dock pays value x ring; a
      // surface find is priced base x VEILED x ring and fills its Atlas
      // cell; filing files it.
      const sector = state.sector;
      const counts = [1, 2, 3, 4].map((n) => sector.sites.filter((s) => s.ring === n).length);
      if (counts.join(',') !== '36,36,36,36') return `SELFTEST FAIL atlas: ring counts ${counts.join('/')}`;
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
      return `SELFTEST PASS atlas rings=36/36/36/36 mults=1/2/4/8 dock=${expect} kinds=${kindsMet(state)} filed=${kindsFiled(state)}`;
    }
    if (kind === 'systems') {
      // The full package, end to end: 144 sites in 10 zones, the Atlas at
      // 96 kinds, 64 material kinds, the captain's prices, a hazard and
      // its counter, the worked site's lade, and a distress call answered
      // and declined.
      const sector = state.sector;
      if (sector.sites.length !== 144) return `SELFTEST FAIL systems: ${sector.sites.length} sites, expected 144`;
      if (TOTAL_KINDS !== 96) return `SELFTEST FAIL systems: atlas holds ${TOTAL_KINDS} kinds, expected 96`;
      if (TOTAL_MATERIALS !== 64) return `SELFTEST FAIL systems: materials hold ${TOTAL_MATERIALS} kinds, expected 64`;
      if (TOTAL_ZONES !== 10) return `SELFTEST FAIL systems: ${TOTAL_ZONES} zones, expected 10`;
      const zoneSet = new Set(sector.sites.map((s) => s.zone && s.zone.n));
      if (zoneSet.size !== 10) return `SELFTEST FAIL systems: sites span ${zoneSet.size} zones, expected 10`;
      const home = sector.sites[0];
      // Captain Ada reads the scanner cheap; no captain, full price.
      state.captain = 'ada';
      if (scanCostFor(state, home) !== Math.max(1, ECON.scanCost - 1)) return 'SELFTEST FAIL systems: Ada scan discount missing';
      state.captain = null;
      if (scanCostFor(state, home) !== ECON.scanCost) return 'SELFTEST FAIL systems: base scan price wrong';
      // A hazard exists somewhere in the month, bites, and its counter ends it.
      let hzSite = null; let hzDay = 0; let hz = null;
      for (let d = 1; d <= 30 && !hzSite; d += 1) {
        for (const s of sector.sites) {
          const h = hazardFor(sector, s, d);
          if (h) { hzSite = s; hzDay = d; hz = h; break; }
        }
      }
      if (!hzSite) return 'SELFTEST FAIL systems: no hazard in 30 days';
      state.day = hzDay;
      if (!hazardActive(state, hzSite)) return 'SELFTEST FAIL systems: hazard not active';
      state.upgrades[hz.counter] = true;
      if (hazardActive(state, hzSite)) return 'SELFTEST FAIL systems: counter did not neutralise';
      state.upgrades[hz.counter] = false;
      // The lade: scan the home world, strip its finds, and a day pays out.
      state.day = 1;
      scanSite(state, home);
      state.surfTaken[home.id] = [0, 1, 2, 3];
      if (!siteWorked(state, home)) return 'SELFTEST FAIL systems: home world not WORKED';
      const sci0 = state.science;
      const gained = ladeTick(state);
      if (gained !== LADE_RATE[home.ring]) return `SELFTEST FAIL systems: lade paid ${gained}, expected ${LADE_RATE[home.ring]}`;
      if (state.science !== sci0 + gained) return 'SELFTEST FAIL systems: lade not credited';
      // A call: answering charges the stated fuel and pays the stated reward.
      state.day = 5;
      state.lastCallDay = -99;
      state.decision = null;
      state.call = null;
      const call = maybeCall(state, true);
      if (!call || !state.decision || !state.decision.call) return 'SELFTEST FAIL systems: call did not open';
      const fuelB = state.fuel; const sciB = state.science; const scansB = state.freeScans;
      chooseDecision(state, 1);
      if (state.call) return 'SELFTEST FAIL systems: call not cleared after answering';
      if (call.kind === 'science' && state.science !== sciB + call.reward) return 'SELFTEST FAIL systems: call science reward wrong';
      if (call.kind === 'scans' && state.freeScans !== scansB + call.reward) return 'SELFTEST FAIL systems: call scan reward wrong';
      if (call.kind === 'fuel' && state.fuel !== Math.min(state.fuelCap, fuelB - call.cost + call.reward)) return 'SELFTEST FAIL systems: call fuel reward wrong';
      if (call.kind !== 'fuel' && state.fuel !== Math.max(0, fuelB - call.cost)) return 'SELFTEST FAIL systems: call fuel cost wrong';
      // Declining dooms the caller's site.
      state.day = 9;
      state.lastCallDay = -99;
      const call2 = maybeCall(state, true);
      if (!call2) return 'SELFTEST FAIL systems: second call did not open';
      const caller = sector.sites.find((s) => s.id === call2.siteId);
      chooseDecision(state, 2);
      if (!caller.doomed) return 'SELFTEST FAIL systems: decline did not doom the site';
      return `SELFTEST PASS systems sites=144 kinds=96 materials=64 zones=10 hazard=${hz.id}@${hzSite.name} lade=+${gained} call=${call.kind}/${call.cost} doomed=${caller.name}`;
    }
    if (kind === 'adrift') {
      // Burn the tank on jumps between the western sites, so the ship ends
      // its fuel beside the chart's emptiest water — the west strip the
      // sites leave open (with 48 worlds the corners are all spoken for).
      const west = [...state.sector.sites].sort((a, b) => a.x - b.x).slice(0, 3);
      for (let step = 0; step < 12 && state.fuel > 26; step += 1) {
        const target = west
          .filter((s) => Math.hypot(s.x - state.ship.x, s.y - state.ship.y) > 60)
          .sort((a, b) => jumpCost(state.ship, b) - jumpCost(state.ship, a))[0];
        if (!target) break;
        if (state.fuel - jumpCost(state.ship, target) < 8) break;
        jumpTo(state, target);
      }
      // The emptiest point on a coarse grid: fly there, then hover-burn the
      // last of the tank on alternating thrust, so the adrift check tests
      // the rule, not layout luck.
      let best = null;
      for (let gx = state.chart.x + 30; gx < state.chart.x + state.chart.w - 20; gx += 25) {
        for (let gy = state.chart.y + 30; gy < state.chart.y + state.chart.h - 20; gy += 25) {
          const clearance = Math.min(...state.sector.sites.map((s) => Math.hypot(gx - s.x, gy - s.y) - s.radius));
          if (!best || clearance > best.clearance) best = { x: gx, y: gy, clearance };
        }
      }
      for (let i = 0; i < 1200 && state.fuel > 0; i += 1) {
        const dx = best.x - state.ship.x;
        const dy = best.y - state.ship.y;
        const input = { up: dy < -6, down: dy > 6, left: dx < -6, right: dx > 6 };
        if (!input.up && !input.down && !input.left && !input.right) {
          if (i % 2 === 0) input.up = true; else input.down = true;
        }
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
  // The jumps above were staging travel, not survey days: with 48 worlds
  // the loop crosses the whole sector, and the storm — which reads the day
  // — would have eaten every world before the frame's own day is staged.
  // Rewind the clock and give the storm its worlds back; each frame then
  // sets its own day and refreshes the front itself.
  state.day = 1;
  state.sector.windDay = 1;
  for (const site of state.sector.sites) site.swallowed = false;
}

export function stageShot(state, name) {
  state.screen = 'play';
  if (name === 'title') { state.screen = 'title'; return; }
  if (name === 'decision') {
    // A real mid-survey: three discoveries logged, then the wreck's card opens.
    // The chart behind the card is nearly surveyed — only CINDRA stays veiled.
    const ember = state.sector.sites.find((s) => s.type === 'ember');
    scanAllBut(state, ember.id);
    state.call = null;
    state.decision = null; // a staging jump may have taken a call; the wreck's card is this frame's
    const terran = state.sector.sites.find((s) => s.type === 'terran');
    const ice = state.sector.sites.find((s) => s.type === 'ice');
    const wreck = state.sector.sites.find((s) => s.type === 'wreck');
    for (const site of [terran, ice]) {
      state.fuel = state.fuelCap; // staging top-up, as in the cover's garden leg
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
    }
    state.fuel = state.fuelCap;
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
    state.call = null;
    state.decision = null;
    const order = ['terran', 'garden', 'ice', 'ember'].map((t) => state.sector.sites.find((s) => s.type === t));
    for (const site of order) {
      state.fuel = state.fuelCap; // staging top-up: the legs are sector-wide now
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
    state.decision = null; // the arrival jump may have taken a call; this frame is the gate
    state.call = null;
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
      chain2: `CACHE AT VEY ▸ THE WAY BACK · DISCOVERIES ${discoveryCount(state)}/${ECON.targetDiscoveries} · DAY 24/${ECON.dayLimit}`,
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
  if (name === 'drive') {
    // Dossier frame: the second game, mid-drive — down on CINDRA (the ember
    // world the R2 dossier landed on), the rover far out on the painted
    // ground with finds already in the casket, a spire field behind it and
    // the return cost on the strip. The sector behind the landing is nearly
    // surveyed, as in the surface staging.
    const ember = state.sector.sites.find((s) => s.type === 'ember');
    scanAllBut(state, ember.id);
    state.call = null;
    state.decision = null;
    if (!inScanRange(state, ember)) jumpTo(state, ember);
    scanSite(state, ember);
    if (!inDockRange(state.ship, ember)) jumpTo(state, ember);
    dockAt(state, ember);
    state.fuel = 64;
    state.surface = makeSurface(state, ember);
    state.surfVisits[ember.id] = true;
    for (let i = 0; i < 1200 && state.surface.rover.x < 1620; i += 1) {
      stepSurface(state, state.surface, { right: true }, 1 / 30);
      collectAt(state, state.surface);
    }
    state.card = null;
    state.decision = null;
    state.call = null;
    state.flash = 0;
    state.fuel = 59;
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
    state.decision = null;
    state.call = null;
    state.flash = 0;
    state.day = 9;
    return;
  }
  if (name === 'storm') {
    // Verification staging: day 20, the front mid-chart, worlds drowning.
    const depot = state.sector.sites.find((s) => s.type === 'cache');
    scanAllBut(state, depot.id);
    state.call = null;
    state.decision = null;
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
    state.call = null;
    state.decision = null;
    if (state.card) state.card.t = 0.4;
    state.flash = 0;
    state.fuel = 82;
    state.day = 4;
    return;
  }
  if (name === 'consequence') {
    // Dossier frame (v4): the moment a discovery rewrites the run — the
    // relic docked, its discovery card still up, and the shop it unlocked
    // already priced in the strip below. The sector behind is nearly
    // surveyed, as in the other chart frames; two worlds were docked before
    // the relic and the garden's ground was driven, so the log, the Atlas
    // count and the cargo all carry a survey in progress. Every number in
    // the frame is the game's own — the card's payoff, the science it
    // joined, the prices the shop woke to.
    const relic = state.sector.sites.find((s) => s.type === 'relic');
    scanAllBut(state, relic.id);
    state.call = null;
    state.decision = null;
    const terran = state.sector.sites.find((s) => s.type === 'terran');
    const garden = state.sector.sites.find((s) => s.type === 'garden');
    for (const site of [terran, garden]) {
      state.fuel = state.fuelCap; // staging top-up, as in the other frames
      if (!inScanRange(state, site)) jumpTo(state, site);
      scanSite(state, site);
      if (!inDockRange(state.ship, site)) jumpTo(state, site);
      dockAt(state, site);
      if (state.decision) chooseDecision(state, 2);
      state.card = null; // those discoveries were filed long ago; the relic's card is this frame's
    }
    // The garden's ground, driven: two finds banked, one kind filed — the
    // Atlas count and the cargo line move before the relic is ever reached.
    state.fuel = 80;
    const surf = makeSurface(state, garden);
    state.surface = surf;
    state.surfVisits[garden.id] = true;
    for (let i = 0; i < 260 && surf.finds.filter((f) => f.taken).length < 2; i += 1) {
      stepSurface(state, surf, { right: true }, 1 / 30);
      collectAt(state, surf);
    }
    state.surface = null;
    const firstFind = surf.finds.find((f) => f.taken);
    if (firstFind) fileKind(state, `${garden.type}:${firstFind.i}`);
    state.fuel = state.fuelCap;
    if (!inScanRange(state, relic)) jumpTo(state, relic);
    scanSite(state, relic);
    if (!inDockRange(state.ship, relic)) jumpTo(state, relic);
    dockAt(state, relic); // logs The Cartographer's Ghost: +100 SCIENCE, the shop unlocks, the card rises
    selectSite(state, relic.id);
    if (state.card) state.card.t = 0.4;
    state.call = null; // a call taken on the last jump would cover the card
    state.decision = null;
    state.flash = 0;
    state.fuel = 63;
    state.day = 9;
    state.sector.windDay = 3;
    stormRefresh(state); // the staged day is the storm's day too
    // v4.10 (Cio's word, 7 Dec): this frame is the sector as an orbital
    // chart — the worlds on concentric rings around the home star, in
    // the manner of the reference chart. The survey above is untouched:
    // every number the frame already carried rides over the system
    // unchanged; only the geography's projection changes.
    state.orbital = true;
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
  if (name === 'grade') {
    // Dossier frame: the survey actually flown home — the win route played
    // by the game's own actions (the selftest's autopilot), with two of
    // its landed worlds also driven on the ground, so the grade the frame
    // shows is the grade that play earned: score, kinds and materials all
    // computed by the game, nothing typed in.
    for (let step = 0; step < 400 && !state.atCradle; step += 1) {
      if (!surveyStep(state)) break;
    }
    const driven = state.sector.sites
      .filter((s) => s.landed && s.type !== 'cradle')
      .sort((a, b) => (b.mult || 1) - (a.mult || 1))
      .slice(0, 2);
    for (const site of driven) {
      state.fuel = 80;
      const surf = makeSurface(state, site);
      state.surface = surf;
      state.surfVisits[site.id] = true;
      for (let i = 0; i < 260 && surf.finds.filter((f) => f.taken).length < 2; i += 1) {
        stepSurface(state, surf, { right: true }, 1 / 30);
        collectAt(state, surf);
      }
      state.surface = null;
      const first = surf.finds.find((f) => f.taken);
      if (first) fileKind(state, `${site.type}:${first.i}`);
    }
    state.card = null;
    state.decision = null;
    state.call = null;
    state.flash = 0;
    // v4.16 (Cio's word, 7 Dec): frame 4 leaves the ledger page for a
    // living scene — the survey down on THE RELIC, the game's one
    // LEGENDARY ground, a legendary find lit ahead of the rover and
    // the storm gathering in the west sky — while the grade the play
    // above earned rides as one compact glass panel in the scene's
    // corner (surface-view draws it from this same live state, so
    // every number on it is the grade frame's own). The scene changes
    // no tally: the ship is placed by hand where a jump would have
    // left her (a real jump would turn the day, feed the storm and
    // seep the lades), the relic is scanned on a free scan (the Choir
    // paid for nine), and the drive out collects nothing.
    const relic = state.sector.sites.find((s) => s.type === 'relic');
    state.ship.x = relic.x - relic.radius - 30;
    state.ship.y = relic.y;
    scanSite(state, relic);
    const surf = makeSurface(state, relic);
    state.surface = surf;
    for (let i = 0; i < 400 && surf.rover.x < 1090; i += 1) {
      stepSurface(state, surf, { right: true }, 1 / 30);
    }
    state.card = null;
    state.decision = null;
    state.call = null;
    state.flash = 0;
    state.gradePanel = true;
    state.fuel = 75; // the grade frame's own staged tank — the score reads it
    state.over = { kind: 'win', score: finalScore(state) };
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
      // Two surfaces driven — the home world and the garden — so the grade
      // frame's ledger carries kinds met, materials banked and surfaces
      // driven, not just the dock count.
      const home = state.sector.sites[0];
      const garden = state.sector.sites.find((s) => s.type === 'garden');
      for (const site of [home, garden]) {
        state.fuel = 80;
        const surf = makeSurface(state, site);
        state.surface = surf;
        state.surfVisits[site.id] = true;
        for (let i = 0; i < 260 && surf.finds.filter((f) => f.taken).length < 2; i += 1) {
          stepSurface(state, surf, { right: true }, 1 / 30);
          collectAt(state, surf);
        }
        state.surface = null;
        const first = surf.finds.find((f) => f.taken);
        if (first) fileKind(state, `${site.type}:${first.i}`);
      }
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
  if (name === 'captain') {
    // Verification staging: the conn is unclaimed — the captain choice.
    state.screen = 'captain';
    return;
  }
  if (name === 'call') {
    // Verification staging: a survey under way, and a site calls in the clear.
    const terran = state.sector.sites.find((s) => s.type === 'terran');
    if (!inScanRange(state, terran)) jumpTo(state, terran);
    scanSite(state, terran);
    if (!inDockRange(state.ship, terran)) jumpTo(state, terran);
    dockAt(state, terran);
    state.decision = null;
    state.call = null;
    state.day = 6;
    state.lastCallDay = -99;
    maybeCall(state, true);
    state.fuel = 63;
    state.card = null;
    state.flash = 0;
    return;
  }
  if (name === 'hazard') {
    // Verification staging: the sector revealed, and one world selected
    // under its hazard of the day — ribbon, badge and bill all showing.
    scanAllBut(state, -1);
    state.call = null;
    state.decision = null;
    let pick = null;
    for (let d = 1; d <= 12 && !pick; d += 1) {
      for (const s of state.sector.sites) {
        if (s.type === 'cradle') continue;
        const h = hazardFor(state.sector, s, d);
        if (h) { pick = { s, d }; break; }
      }
    }
    state.day = pick.d;
    stormRefresh(state);
    if (pick.s.swallowed) {
      const alt = state.sector.sites.find((s) => !s.swallowed && s.type !== 'cradle' && hazardFor(state.sector, s, pick.d));
      if (alt) pick = { s: alt, d: pick.d };
    }
    state.ship.x = pick.s.x - pick.s.radius - 170;
    state.ship.y = pick.s.y + 70;
    selectSite(state, pick.s.id);
    state.fuel = 58;
    state.card = null;
    state.flash = 0;
    return;
  }
  // Default: the cover — the FLIGHT VIEW, mid-jump under the ringed giant.
  // The survey behind the flight is real play: the sector nearly scanned
  // (only DEPOT NINE still veiled) and the autopilot's fifteen docks flown,
  // so the science, discoveries and standing grade on the light glass are
  // earned, not typed. The flight itself is the game's own jump sequence —
  // the state tryJump builds — staged part-flown from TALOS toward
  // MERIDIAN, the ringed giant hanging over the route, and frozen a breath
  // short of halfway so the Kestrel's nose keeps clear air ahead of
  // VERDANT's ring. (The TALOS line
  // keeps open sky around the ship; the WINTERDEEP line crossed PALE
  // CINDER's wreck field and buried the hull in debris.)
  const depot = state.sector.sites.find((s) => s.type === 'cache');
  scanAllBut(state, depot.id);
  state.call = null;
  state.decision = null;
  for (let step = 0; step < 90 && discoveryCount(state) < 15; step += 1) {
    state.fuel = state.fuelCap; // staging top-up, as in the other frames
    if (!surveyStep(state)) break;
  }
  state.call = null;
  state.decision = null;
  state.card = null;
  const talos = state.sector.sites.find((s) => s.name === 'TALOS');
  const meridian = state.sector.sites.find((s) => s.name === 'MERIDIAN');
  state.fuel = state.fuelCap;
  jumpTo(state, talos); // staging travel to the launch world, far east
  state.call = null; // a call taken on that jump would cover the flight
  state.decision = null;
  selectSite(state, meridian.id);
  const toX = meridian.x - meridian.radius - 30;
  const toY = meridian.y;
  const dist = Math.hypot(toX - state.ship.x, toY - state.ship.y);
  const dur = Math.min(1.6, Math.max(0.7, dist / 420)); // the jump's own clamp
  const t = dur * 0.44;
  state.travel = { siteId: meridian.id, fromX: state.ship.x, fromY: state.ship.y, toX, toY, t, dur };
  state.ship.x = state.travel.fromX + (toX - state.travel.fromX) * (t / dur);
  state.ship.y = state.travel.fromY + (toY - state.travel.fromY) * (t / dur);
  state.ship.angle = Math.atan2(toY - state.travel.fromY, toX - state.travel.fromX);
  state.plume = 1;
  state.flightView = true;
  state.fuel = 78;
  state.day = 16;
  state.sector.windDay = 5;
  stormRefresh(state); // the staged day is the storm's day too
  state.card = null;
  state.flash = 0;
  state.shotRing = { x: meridian.x, y: meridian.y, r: meridian.radius };
}
