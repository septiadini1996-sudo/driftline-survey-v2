// DRIFTLINE — main.js
// The loop and the state machine: title, survey, end. All player actions —
// thrust, scan, jump, dock, upgrade, decide — live here, on top of the modules.
import { VIEW, WORLD, ECON, SURFACE, CREW } from './config.js';
import { makeCamera, snapCamera, updateCamera } from './camera.js';
import { makeRng } from './random.js';
import { generateSector, nextWindDay, siteById } from './chart.js';
import { stepShip, inDockRange } from './physics.js';
import { scanSite, scanCheck } from './scan.js';
import { logDiscovery, discoveryCount } from './discoveries.js';
import { openDecision, chooseDecision, maybeCall } from './events.js';
import { buyUpgrade, finalScore, ladeTick } from './economy.js';
import { jumpCostFor, landCostFor } from './hazards.js';
import { loadSprites } from './sprites.js';
import { drawGame, beginUi } from './render.js';
import { drawTitle, drawEnd, drawCaptain, saveRecord } from './menu.js';
import { stageShot, runSelfTest } from './shots.js';
import { stormRefresh, stormLevel } from './storm.js';
import { makeSurface, stepSurface, collectAt, atLander } from './surface.js';
import { fileKind, FAMILY_LABEL, FORM_SHORT } from './atlas.js';

const DEFAULT_SEED = 20261204;
const SAVE_KEY = 'driftline-save-v2';

export function newState(seed = DEFAULT_SEED) {
  const sector = generateSector(seed);
  const start = sector.sites[0];
  return {
    screen: 'title',
    seed,
    rng: makeRng(seed * 7919 + 13),
    sector,
    chart: WORLD,
    camera: makeCamera(start.x - 70, start.y + 40),
    ship: { x: start.x - 70, y: start.y + 40, vx: 0, vy: 0, angle: 0 },
    fuel: ECON.fuelStart,
    fuelCap: ECON.fuelCap,
    science: 0,
    day: 1,
    scanRange: ECON.scanRange,
    windFactor: 1,
    freeScans: 0,
    shopUnlocked: false,
    holdDouble: false,
    upgrades: {},
    discoveries: [],
    // v-next state: the scan wave in flight, the animated jump in flight, the
    // discovery card on screen, the surface excursion and its bookkeeping.
    scanWave: null,
    travel: null,
    card: null,
    surface: null,
    flightView: false,
    artifacts: 0,
    surfTaken: {},
    // THE ATLAS (collection matrix): kinds met on the ground, kinds filed.
    kindsMet: {},
    kindsFiled: {},
    showAtlas: false,
    // v-next+ systems: the captain (chosen before the survey flies), the
    // lade bookkeeping for worked sites, and the distress-call state.
    captain: null,
    ladePaid: {},
    ladePerDay: 0,
    // MATERIALS banked from surface finds (materials.js) and the surfaces
    // actually driven — both read by the end screen's ledger.
    materials: {},
    surfVisits: {},
    lastCallDay: -99,
    call: null,
    touchDrive: 0,
    stormSoundT: 0,
    log: [`DAY 1 — The Kestrel leaves the gate. The sector is uncharted.`],
    selected: start.id,
    decision: null,
    lastSiteName: '',
    message: 'Welcome, surveyor. Click a site, then SCAN or JUMP.',
    trail: [],
    particles: [],
    scanRings: [],
    plume: 0,
    flash: 0,
    time: 0,
    over: null,
    atCradle: false,
    sound: true,
    howto: false,
    showRecords: false,
    saved: false,
    ui: [],
    hover: null,
    keys: {},
  };
}

// ---- sound: tiny WebAudio blips, created only on a user gesture ------------
let audioCtx = null;
export function beep(state, freq = 660, dur = 0.09, type = 'sine') {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch { /* silence is fine */ }
}

// The storm's voice: a low rumble that grows as the front closes in (v-next).
function rumble(state, level) {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 46 + level * 9;
    g.gain.setValueAtTime(level >= 2 ? 0.13 : 0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.5);
  } catch { /* silence is fine */ }
}

// ---- actions ----------------------------------------------------------------
export function selectSite(state, id) {
  const site = siteById(state.sector, id);
  if (!site) return;
  state.selected = id;
  state.message = site.scanned
    ? `${site.name} — ${site.label}. ${site.value * (site.mult || 1)} SCIENCE on the far side (RING ${site.ring} x${site.mult || 1}).`
    : `${site.name} — an unscanned silhouette. SCAN to reveal it.`;
}

export function jumpTo(state, site) {
  if (!site) return { ok: false, reason: 'NO SITE SELECTED' };
  const cost = jumpCostFor(state, state.ship, site);
  if (state.fuel < cost) return { ok: false, reason: `NEED ${cost} FUEL TO JUMP` };
  state.fuel -= cost;
  state.day += 1;
  nextWindDay(state.sector, state.rng);
  stormRefresh(state);
  const seep = ladeTick(state);
  state.ship.x = site.x - site.radius - 30;
  state.ship.y = site.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = 0;
  state.trail = [];
  state.selected = site.id;
  state.message = `JUMP COMPLETE — ${site.name}. Day ${state.day}. The wind has turned.`
    + (seep > 0 ? ` WORKED SITES SEEP +${seep} SCIENCE.` : '');
  maybeCall(state);
  beep(state, 520, 0.12, 'triangle');
  saveGame(state);
  return { ok: true };
}

export function dockAt(state, site) {
  if (!site) return { ok: false, reason: 'NO SITE SELECTED' };
  if (!inDockRange(state.ship, site)) return { ok: false, reason: 'FLY INTO DOCK RANGE FIRST' };
  if (site.landed && site.type !== 'cradle') return { ok: false, reason: 'ALREADY SURVEYED' };
  site.landed = true;
  state.flash = 1;
  if (site.scanned) {
    // The ring pays: a scanned site's science lands multiplied by its ring.
    const pay = site.value * (site.mult || 1);
    state.science += pay;
    state.log.push(`DAY ${state.day} — Landed at ${site.name}: +${pay} SCIENCE (RING ${site.ring} x${site.mult || 1})`);
  } else {
    state.log.push(`DAY ${state.day} — Landed blind at ${site.name}`);
  }
  const found = logDiscovery(state, site);
  if (found) state.card = { entry: found, t: 0 };
  if (site.type === 'wreck') openDecision(state, site);
  if (site.type === 'cradle') {
    if (discoveryCount(state) >= ECON.targetDiscoveries) {
      state.atCradle = true;
      state.message = 'THE CRADLE. The survey is complete.';
    } else {
      state.message = `THE CRADLE DEMANDS ${ECON.targetDiscoveries} DISCOVERIES — ${discoveryCount(state)} LOGGED. Chart more of the sector first.`;
    }
  } else if (found) {
    state.message = `DISCOVERY — ${found.name}. ${found.text}`;
  }
  beep(state, 880, 0.16);
  setTimeout(() => beep(state, 1174, 0.16), 140);
  saveGame(state);
  return { ok: true };
}

export function saveGame(state) {
  if (state.screen !== 'play' || state.over) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      seed: state.seed, fuel: state.fuel, fuelCap: state.fuelCap, science: state.science,
      day: state.day, scanRange: state.scanRange, windFactor: state.windFactor,
      freeScans: state.freeScans, shopUnlocked: state.shopUnlocked, holdDouble: state.holdDouble,
      upgrades: state.upgrades, discoveries: state.discoveries, log: state.log,
      ship: state.ship, scanned: state.sector.sites.map((s) => s.scanned),
      landed: state.sector.sites.map((s) => s.landed),
      discovered: state.sector.sites.map((s) => !!s.discovered),
      swallowed: state.sector.sites.map((s) => !!s.swallowed),
      doomed: state.sector.sites.map((s) => !!s.doomed),
      captain: state.captain, ladePaid: state.ladePaid, lastCallDay: state.lastCallDay,
      surfTaken: state.surfTaken, artifacts: state.artifacts,
      materials: state.materials, surfVisits: state.surfVisits,
      kindsMet: state.kindsMet, kindsFiled: state.kindsFiled,
      wind: state.sector.wind, windDay: state.sector.windDay,
    }));
    state.saved = true;
  } catch { /* save is a nicety */ }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const state = newState(d.seed);
    Object.assign(state, {
      fuel: d.fuel, fuelCap: d.fuelCap, science: d.science, day: d.day,
      scanRange: d.scanRange, windFactor: d.windFactor, freeScans: d.freeScans,
      shopUnlocked: d.shopUnlocked, holdDouble: d.holdDouble, upgrades: d.upgrades,
      discoveries: d.discoveries, log: d.log, ship: d.ship, saved: true,
    });
    state.sector.sites.forEach((s, i) => {
      s.scanned = d.scanned[i]; s.landed = d.landed[i]; s.discovered = d.discovered[i];
      s.swallowed = !!(d.swallowed || [])[i];
      s.doomed = !!((d.doomed || [])[i]);
    });
    state.captain = d.captain || null;
    state.ladePaid = d.ladePaid || {};
    state.lastCallDay = d.lastCallDay ?? -99;
    state.surfTaken = d.surfTaken || {};
    state.artifacts = d.artifacts || 0;
    state.materials = d.materials || {};
    state.surfVisits = d.surfVisits || {};
    state.kindsMet = d.kindsMet || {};
    state.kindsFiled = d.kindsFiled || {};
    state.sector.wind = d.wind;
    state.sector.windDay = d.windDay;
    snapCamera(state);
    return state;
  } catch { return null; }
}

// ---- end of survey ----------------------------------------------------------
function finish(state, kind) {
  state.over = { kind, score: finalScore(state) };
  state.screen = 'end';
  saveRecord(state);
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
  state.saved = false;
  beep(state, kind === 'win' ? 1046 : 220, 0.4, 'triangle');
}

// ---- boot -------------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = parseInt(params.get('seed') || '', 10);
let state = newState(Number.isFinite(seedParam) ? seedParam : DEFAULT_SEED);
window.__driftline = state;
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error)));

const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (state.decision && (e.key === '1' || e.key === '2')) chooseDecision(state, parseInt(e.key, 10));
  if (e.key.toLowerCase() === 'v' && state.screen === 'play' && !state.surface) state.flightView = !state.flightView;
  if (e.key.toLowerCase() === 'q') tryScan();
  if (e.key.toLowerCase() === 'e') tryJump();
  if (e.key.toLowerCase() === 'f') tryDock();
  if (e.key.toLowerCase() === 'l') { if (state.surface) tryLiftoff(); else tryLand(); }
  if (e.key.toLowerCase() === 'f' && state.surface) tryLiftoff();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

// The scan sequence (v-next): validate, launch the wave from the ship, and
// reveal only when the wave reaches the site. scanSite still pays and reveals.
function tryScan() {
  if (state.screen !== 'play' || state.decision || state.travel || state.surface || state.scanWave) return;
  const site = siteById(state.sector, state.selected);
  const chk = scanCheck(state, site);
  if (!chk.ok) { state.message = chk.reason; return; }
  state.scanWave = { x: state.ship.x, y: state.ship.y, r: 12, siteId: site.id };
  beep(state, 660, 0.08);
}

// The travel sequence (v-next): the jump is flown, not teleported — engines
// lit, stars streaking, the camera riding the ship — then the day turns, the
// wind turns, and the storm takes its bite. jumpTo stays for staging/tests.
function tryJump() {
  if (state.screen !== 'play' || state.decision || state.travel || state.surface) return;
  const site = siteById(state.sector, state.selected);
  if (!site) { state.message = 'NO SITE SELECTED'; return; }
  if (site.swallowed) { state.message = `THE STORM TOOK ${site.name}. THAT ROUTE IS GONE.`; return; }
  const cost = jumpCostFor(state, state.ship, site);
  if (state.fuel < cost) { state.message = `NEED ${cost} FUEL TO JUMP`; return; }
  state.fuel -= cost;
  const toX = site.x - site.radius - 30;
  const toY = site.y;
  const dist = Math.hypot(toX - state.ship.x, toY - state.ship.y);
  state.travel = {
    siteId: site.id, fromX: state.ship.x, fromY: state.ship.y, toX, toY,
    t: 0, dur: Math.min(1.6, Math.max(0.7, dist / 420)),
  };
  state.scanWave = null;
  beep(state, 392, 0.12, 'triangle');
}

function arriveJump(site) {
  if (!site) return;
  state.day += 1;
  nextWindDay(state.sector, state.rng);
  const taken = stormRefresh(state);
  const seep = ladeTick(state);
  state.ship.x = site.x - site.radius - 30;
  state.ship.y = site.y;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = 0;
  state.trail = [];
  state.selected = site.id;
  state.message = `JUMP COMPLETE — ${site.name}. Day ${state.day}. The wind has turned.`
    + (taken.length ? ` THE STORM TOOK ${taken.map((s) => s.name).join(', ')}.` : '')
    + (seep > 0 ? ` WORKED SITES SEEP +${seep} SCIENCE.` : '');
  maybeCall(state);
  beep(state, 520, 0.12, 'triangle');
  saveGame(state);
}

function tryDock() {
  if (state.screen !== 'play' || state.decision || state.travel || state.surface) return;
  const site = siteById(state.sector, state.selected);
  const r = dockAt(state, site);
  if (!r.ok) state.message = r.reason;
}

// Surface mode (v-next): down the gravity well with the rover.
function tryLand() {
  if (state.screen !== 'play' || state.decision || state.travel || state.surface) return;
  const site = siteById(state.sector, state.selected);
  if (!site || !site.landed || site.type === 'cradle' || site.swallowed) {
    state.message = 'DOCK AT A SITE FIRST — THEN LAND.';
    return;
  }
  const cost = landCostFor(state, site);
  if (state.fuel < cost + 4) {
    state.message = `LANDING NEEDS ${cost} FUEL PLUS A MARGIN HOME.`;
    return;
  }
  state.fuel -= cost;
  state.surface = makeSurface(state, site);
  state.surfVisits[site.id] = true;
  state.message = `DOWN AT ${site.name}. THE ROVER IS OUT — DRIVE WITH A / D OR THE PADS.`;
  beep(state, 330, 0.14, 'triangle');
  saveGame(state);
}

function tryLiftoff() {
  if (!state.surface) return;
  if (!atLander(state.surface)) { state.message = 'DRIVE BACK TO THE KESTREL FIRST.'; return; }
  state.surface = null;
  state.message = 'LIFT OFF — BACK IN ORBIT.';
  beep(state, 520, 0.12, 'triangle');
  saveGame(state);
}

// Filing a discovery card away — by click or by the crew when its time runs
// out — files its Atlas kind into the log (surface finds only; orbit
// discoveries carry no kind and simply close).
function closeCard(state) {
  if (state.card && state.card.entry) fileKind(state, state.card.entry.kind);
  state.card = null;
}

function hitAt(x, y) {
  for (let i = state.ui.length - 1; i >= 0; i -= 1) {
    const r = state.ui[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW.height;
  const hit = hitAt(x, y);
  if (!hit) return;
  handleAction(hit);
});

// Touch hold-to-drive on the surface pads (tap still works as a click).
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW.height;
  const hit = hitAt(x, y);
  if (hit && hit.id === 'tleft') state.touchDrive = -1;
  if (hit && hit.id === 'tright') state.touchDrive = 1;
});
window.addEventListener('pointerup', () => { state.touchDrive = 0; });
window.addEventListener('pointercancel', () => { state.touchDrive = 0; });

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state.hover = {
    x: ((e.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((e.clientY - rect.top) / rect.height) * VIEW.height,
  };
});

function handleAction(hit) {
  const id = hit.id;
  const data = hit.data || {};
  if (id === 'site') { if (state.screen === 'play') selectSite(state, data.siteId); return; }
  if (id === 'scan') { tryScan(); return; }
  if (id === 'jump') { tryJump(); return; }
  if (id === 'dock') { tryDock(); return; }
  if (id === 'land') { tryLand(); return; }
  if (id === 'liftoff') { tryLiftoff(); return; }
  if (id === 'card') { closeCard(state); return; }
  if (id === 'atlas') { state.showAtlas = true; return; }
  if (id === 'close-atlas') { state.showAtlas = false; return; }
  if (id === 'tleft' || id === 'tright') return; // hold-to-drive: pointer events own these
  if (id === 'upgrade') {
    const r = buyUpgrade(state, data.upgradeId);
    if (!r.ok) state.message = r.reason;
    else beep(state, 990, 0.12);
    return;
  }
  if (id === 'decision') { chooseDecision(state, data.choice); beep(state, 880, 0.1); return; }
  if (id === 'sound') { state.sound = !state.sound; return; }
  if (id === 'menu') { state.screen = 'title'; return; }
  if (id === 'captain') {
    // The conn changes hands: the chosen captain's bonus rides the run.
    const c = CREW.find((x) => x.id === data.captainId);
    state.captain = data.captainId;
    state.screen = 'play';
    state.log.push(`DAY 1 — Captain ${c ? c.name : data.captainId} takes the conn. ${c ? c.bonus : ''}.`);
    state.message = c ? `CAPTAIN ${c.name} — ${c.bonus}. The sector is uncharted.` : 'The sector is uncharted.';
    beep(state, 740, 0.12, 'triangle');
    saveGame(state);
    return;
  }
  if (id === 'new') { state = newState(state.seed); window.__driftline = state; state.screen = 'captain'; return; }
  if (id === 'continue') {
    const saved = loadGame();
    if (saved) { state = saved; window.__driftline = state; state.screen = 'play'; }
    else state.message = 'No survey in progress yet.';
    return;
  }
  if (id === 'howto') { state.howto = true; return; }
  if (id === 'close-howto') { state.howto = false; return; }
  if (id === 'records') { state.showRecords = true; return; }
  if (id === 'close-records') { state.showRecords = false; return; }
  if (id === 'seed') { state.seed = 100000 + Math.floor(Math.random() * 899999); return; }
  if (id === 'again') { state = newState(state.seed); window.__driftline = state; state.screen = 'captain'; return; }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  state.flash = Math.max(0, state.flash - dt * 1.5);
  if (state.screen === 'play' && !state.over && !state.decision) {
    if (state.surface) {
      // Surface mode: the rover drives, the tank pays, finds bank science.
      const input = {
        left: !!(keys.a || keys.arrowleft) || state.touchDrive < 0,
        right: !!(keys.d || keys.arrowright) || state.touchDrive > 0,
      };
      stepSurface(state, state.surface, input, dt);
      const got = collectAt(state, state.surface);
      if (got) {
        const paid = got.paid ?? got.science;
        state.card = {
          entry: {
            name: got.name,
            text: `Recovered on the surface of ${state.surface.siteName}. No orbit scan ever saw it.`,
            site: state.surface.siteName, day: state.day, rarity: got.rarity,
            effect: got.material ? `+${paid} SCIENCE · +1 ${got.material.toUpperCase()}` : `+${paid} SCIENCE`, science: paid, sprite: state.surface.spriteKey || state.surface.siteType,
            // The card names its Atlas cell: family and form (the matrix).
            kind: `${state.surface.siteType}:${got.i}`,
            kindLabel: `${FAMILY_LABEL[state.surface.siteType] || state.surface.siteType} · FORM ${FORM_SHORT[got.i] || got.i + 1}`,
          },
          t: 0,
        };
        state.flash = 0.7;
        state.message = `FOUND — ${got.name}. +${paid} SCIENCE.`;
        beep(state, 990, 0.12);
        saveGame(state);
      }
      if (state.fuel <= 0 && !atLander(state.surface)) finish(state, 'stranded');
    } else if (state.travel) {
      // The jump, flown: the ship rides the plotted route to the site.
      const tr = state.travel;
      tr.t += dt;
      const k = Math.min(1, tr.t / tr.dur);
      state.ship.x = tr.fromX + (tr.toX - tr.fromX) * k;
      state.ship.y = tr.fromY + (tr.toY - tr.fromY) * k;
      state.ship.angle = Math.atan2(tr.toY - tr.fromY, tr.toX - tr.fromX);
      state.plume = 1;
      if (k >= 1) {
        const site = siteById(state.sector, tr.siteId);
        state.travel = null;
        state.plume = 0;
        arriveJump(site);
      }
    } else {
      const input = {
        up: !!(keys.w || keys.arrowup),
        down: !!(keys.s || keys.arrowdown),
        left: !!(keys.a || keys.arrowleft),
        right: !!(keys.d || keys.arrowright),
      };
      stepShip(state, input, dt);
      // Scan rings expand and fade; particles burst and fade.
      for (const ring of state.scanRings) { ring.r += dt * 260; ring.a = Math.max(0, 1 - ring.r / ring.max); }
      state.scanRings = state.scanRings.filter((r) => r.a > 0);
      for (const p of state.particles) p.t += dt;
      state.particles = state.particles.filter((p) => p.t < 1);
      // Adrift: the tank ran dry between sites.
      const nearSite = state.sector.sites.some((s) => Math.hypot(state.ship.x - s.x, state.ship.y - s.y) < s.radius + ECON.dockRadius);
      if (state.atCradle) finish(state, 'win');
      else if (state.fuel <= 0 && !nearSite) finish(state, 'adrift');
      else if (state.day >= ECON.dayLimit) finish(state, 'time');
    }
    // The scan wave flies in every mode it was launched in (orbit only).
    if (state.scanWave) {
      const w = state.scanWave;
      w.r += 330 * dt;
      const site = siteById(state.sector, w.siteId);
      if (!site || site.swallowed) state.scanWave = null;
      else if (w.r >= Math.hypot(site.x - w.x, site.y - w.y)) {
        state.scanWave = null;
        const r = scanSite(state, site);
        if (r.ok) beep(state, 880, 0.1);
        else state.message = r.reason;
      }
    }
    // The discovery card's clock: when it runs out, the crew files it.
    if (state.card) {
      state.card.t += dt;
      if (state.card.t > 6) closeCard(state);
    }
    // The storm's voice, louder as it closes.
    state.stormSoundT -= dt;
    const lvl = stormLevel(state);
    if (lvl > 0 && state.stormSoundT <= 0) {
      rumble(state, lvl);
      state.stormSoundT = lvl >= 2 ? 1.1 : 2.4;
    }
  }
  beginUi(state);
  // The chart camera rides the ship whenever the survey is on screen.
  if (state.screen === 'play' && !state.surface) updateCamera(state, dt);
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'captain') drawCaptain(ctx, state);
  else if (state.screen === 'end') drawEnd(ctx, state);
  else drawGame(ctx, state);
  requestAnimationFrame(frame);
}

loadSprites().then((info) => {
  window.__sprites = info;
  const shot = params.get('shot');
  const selftest = params.get('selftest');
  if (selftest) {
    const result = runSelfTest(state, selftest);
    document.title = result;
    window.__selftest = result;
  } else if (shot) {
    stageShot(state, shot);
    snapCamera(state); // the dossier frame is composed, not chanced upon
  }
  window.__ready = true;
  requestAnimationFrame(frame);
  // First frame marker for the screenshot harness.
  setTimeout(() => { window.__ready = true; }, 500);
});
