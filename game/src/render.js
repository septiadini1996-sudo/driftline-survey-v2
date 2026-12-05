// DRIFTLINE — render.js
// Draws every frame: the painted nebula chart, the Kestrel, the sites with their
// callouts, the HUD, the category panels, the roster, the shop bar and the decision
// card. Every frame carries the seven mandatory frame elements (§5).
import { VIEW, CHART, LEFT, RIGHT, HUD, SHOP, PALETTE, ECON, BANNER, UPGRADES, CREW, SITE_TYPES, SHIP_DRAW, SURFACE } from './config.js';
import { drawSprite, sprite } from './sprites.js';
import { siteCard } from './scan.js';
import { discoveryCount, RARITY } from './discoveries.js';
import { ledgerLines } from './economy.js';
import { jumpCost } from './physics.js';
import { frontXAt, stormLevel, sitesStanding } from './storm.js';
import { groundH, returnCost, atLander, SURFACE_THEMES, FIND_ICONS, SURFACE_FINDS } from './surface.js';
import { kindsMet, kindsFiled, FAMILIES, FAMILY_LABEL, FORM_LABEL, kindKey } from './atlas.js';

const PLANET_TYPES = ['terran', 'ember', 'ice', 'garden'];

const FONT = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Georgia, 'Times New Roman', serif`;
const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

// Clickable regions registered while drawing; main.js dispatches clicks through them.
export function beginUi(state) { state.ui = []; }
export function reg(state, id, x, y, w, h, data = null) {
  state.ui.push({ id, x, y, w, h, data });
}

function panel(ctx, x, y, w, h, edge = PALETTE.panelEdge) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.35)';
  ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  const hot = state.hover && state.hover.x >= x && state.hover.x <= x + w && state.hover.y >= y && state.hover.y <= y + h;
  ctx.fillStyle = enabled ? (hot ? '#0A4A8A' : PALETTE.card) : 'rgba(1, 85, 144, 0.35)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = enabled ? PALETTE.gold : 'rgba(245,198,29,0.3)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  text(ctx, label, x + w / 2, y + h / 2 + 5, SANS(opts.small ? 11 : 13), enabled ? PALETTE.cream : '#8AA8C4', 'center');
  if (enabled) reg(state, id, x, y, w, h, opts.data || null);
  return { x, y, w, h };
}

function wrapText(ctx, str, x, y, maxW, lineH, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  const words = str.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

// ---- background ------------------------------------------------------------
function drawNebula(ctx, state) {
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else {
    ctx.fillStyle = PALETTE.deep;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Twinkling stars, seeded so the frame is stable.
  ctx.save();
  for (let i = 0; i < 90; i += 1) {
    const sx = ((i * 137.5) % VIEW.width);
    const sy = ((i * 89.3) % VIEW.height);
    const tw = 0.35 + 0.3 * Math.sin(state.time * 1.7 + i);
    ctx.globalAlpha = Math.max(0.1, tw);
    ctx.fillStyle = i % 7 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, i % 11 === 0 ? 2.5 : 1.5, i % 11 === 0 ? 2.5 : 1.5);
  }
  ctx.restore();
  // Vignette.
  const vg = ctx.createRadialGradient(640, 400, 320, 640, 400, 760);
  vg.addColorStop(0, 'rgba(4,26,56,0)');
  vg.addColorStop(1, 'rgba(4,26,56,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// ---- HUD -------------------------------------------------------------------
function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.95)';
  ctx.fillRect(0, 0, VIEW.width, HUD.h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath(); ctx.moveTo(0, HUD.h + 0.5); ctx.lineTo(VIEW.width, HUD.h + 0.5); ctx.stroke();
  text(ctx, 'DRIFTLINE', 14, 35, FONT(26), PALETTE.gold);
  text(ctx, 'SURVEY SHIP KESTREL', 168, 35, SANS(11), PALETTE.road);

  // Fuel bar with a red zone.
  const fx = 340, fw = 260;
  text(ctx, 'FUEL', fx, 22, SANS(11), PALETTE.pale);
  ctx.fillStyle = '#041A38';
  ctx.fillRect(fx, 28, fw, 14);
  const frac = Math.max(0, state.fuel / state.fuelCap);
  ctx.fillStyle = frac < 0.2 ? PALETTE.red : frac < 0.45 ? PALETTE.gold : PALETTE.cyan;
  ctx.fillRect(fx, 28, fw * frac, 14);
  ctx.strokeStyle = PALETTE.red;
  ctx.strokeRect(fx + fw * 0.2, 27.5, 1, 15);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(fx + 0.5, 28.5, fw - 1, 13);
  text(ctx, `${Math.floor(state.fuel)} / ${state.fuelCap}`, fx + fw + 10, 41, SANS(13), frac < 0.2 ? PALETTE.red : PALETTE.cream);

  text(ctx, `SCIENCE ${state.science}`, 700, 35, SANS(13), PALETTE.pale);
  text(ctx, `DAY ${state.day} / ${ECON.dayLimit}`, 850, 35, SANS(13), state.day >= 26 ? PALETTE.red : PALETTE.pale);
  // Solar wind arrow.
  const wx = 1010;
  text(ctx, 'SOLAR WIND', wx, 22, SANS(10), PALETTE.road);
  const wa = state.sector.wind.angle;
  ctx.save();
  ctx.translate(wx + 66, 36);
  ctx.rotate(wa);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(12, 0); ctx.moveTo(5, -6); ctx.lineTo(13, 0); ctx.lineTo(5, 6); ctx.stroke();
  ctx.restore();
  text(ctx, `DAY ${state.sector.windDay}`, wx + 92, 41, SANS(11), PALETTE.road);
  button(ctx, state, 'sound', 1180, 12, 40, 28, state.sound ? 'SND' : 'MUTE', { small: true });
  button(ctx, state, 'menu', 1224, 12, 44, 28, 'MENU', { small: true });
}

function drawBanner(ctx, state) {
  // The mechanic banner: a gold-framed bar on solid navy — the loudest element
  // on the frame after the game title. Headline big and bold; the cause chains
  // beneath it in cream at a size the jury's contact sheet can still read.
  const y = 53;
  const b = state.bannerOverride || BANNER;
  ctx.fillStyle = PALETTE.ink;
  ctx.fillRect(0, y, VIEW.width, 40);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.5, y + 0.5, VIEW.width - 1, 39);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.35)';
  ctx.strokeRect(3.5, y + 3.5, VIEW.width - 7, 33);
  text(ctx, b.headline, 640, y + 19, FONT(19), PALETTE.gold, 'center');
  // The Atlas counter rides the banner: the collection, counted, in every frame.
  text(ctx, `${b.chain1}   ·   ${b.chain2}   ·   ATLAS ${kindsMet(state)}/32 MET · ${kindsFiled(state)} FILED`, 640, y + 34, SANS(11), PALETTE.cream, 'center');
}

// ---- the storm ---------------------------------------------------------------
// The front drawn as weather, not a line: a drowned dark west, a roiling wall
// of cloud at the front itself, rain streaks inside the taken ground, and the
// whole chart's light shifting as the storm closes in (v-next).
function drawStorm(ctx, state) {
  const fxTop = frontXAt(state.sector, state.day, CHART.y);
  const fxBot = frontXAt(state.sector, state.day, CHART.y + CHART.h);
  const fxMax = Math.max(fxTop, fxBot);
  if (fxMax < CHART.x - 90) return; // still off the chart: only the HUD knows
  // Drowned ground west of the front.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(CHART.x, CHART.y);
  for (let y = CHART.y; y <= CHART.y + CHART.h; y += 24) ctx.lineTo(frontXAt(state.sector, state.day, y), y);
  ctx.lineTo(CHART.x, CHART.y + CHART.h);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(10, 6, 26, 0.52)';
  ctx.fillRect(CHART.x, CHART.y, CHART.w, CHART.h);
  // Rain streaks in the taken ground.
  ctx.strokeStyle = 'rgba(160, 120, 220, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 30; i += 1) {
    const rx = CHART.x + ((i * 89.3 + state.time * 130) % Math.max(40, fxMax - CHART.x));
    const ry = CHART.y + ((i * 61.7 + state.time * 210) % CHART.h);
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 18); ctx.stroke();
  }
  ctx.restore();
  // The roiling wall itself: layered storm-cloud arcs riding the front —
  // varied sizes and a lit shoulder on each puff, so it reads as weather,
  // not a slab.
  for (let y = CHART.y - 10; y < CHART.y + CHART.h + 10; y += 30) {
    const fx = frontXAt(state.sector, state.day, y);
    if (fx < CHART.x - 70) continue;
    const bob = Math.sin(state.time * 1.3 + y * 0.07) * 5;
    const r = 21 + ((y * 7) % 13);
    const g = ctx.createRadialGradient(fx + bob - 6, y - 6, 4, fx + bob, y, r);
    g.addColorStop(0, 'rgba(88, 60, 140, 0.8)');
    g.addColorStop(0.7, 'rgba(38, 22, 74, 0.65)');
    g.addColorStop(1, 'rgba(38, 22, 74, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fx + bob, y, r, 0, Math.PI * 2); ctx.fill();
    const hg = ctx.createRadialGradient(fx + bob - 12, y - 10, 2, fx + bob - 12, y - 10, r * 0.55);
    hg.addColorStop(0, 'rgba(168, 128, 235, 0.4)');
    hg.addColorStop(1, 'rgba(168, 128, 235, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(fx + bob - 12, y - 10, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  // The warning rim where the wall bites.
  ctx.save();
  ctx.strokeStyle = stormLevel(state) >= 2 ? 'rgba(255, 90, 78, 0.9)' : 'rgba(245, 198, 29, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let y = CHART.y; y <= CHART.y + CHART.h; y += 16) {
    const fx = frontXAt(state.sector, state.day, y);
    if (y === CHART.y) ctx.moveTo(fx, y); else ctx.lineTo(fx, y);
  }
  ctx.stroke();
  ctx.restore();
  // The light changes as it closes: a cold wash over the whole chart.
  const cover = Math.max(0, Math.min(1, (fxMax - CHART.x) / CHART.w));
  if (cover > 0) {
    const tint = ctx.createLinearGradient(CHART.x, 0, CHART.x + CHART.w, 0);
    tint.addColorStop(0, `rgba(60, 20, 80, ${0.30 * cover + 0.08})`);
    tint.addColorStop(1, 'rgba(60, 20, 80, 0)');
    ctx.fillStyle = tint;
    ctx.fillRect(CHART.x, CHART.y, CHART.w, CHART.h);
  }
}

// ---- chart -----------------------------------------------------------------
// ---- veiled (unscanned) sites ------------------------------------------------
// An unscanned site is a painted world lost in shadow and nebula mist — one of
// four veiled variants, chosen by site id so neighbours never look cloned. The
// dashed ring, the name label and a small gold "?" badge on the planet's lower
// edge keep "unscanned — scan to reveal" readable at a glance.
const VEILED_KEYS = ['veiled1', 'veiled2', 'veiled3', 'veiled4'];
export function veiledKey(site) { return VEILED_KEYS[site.id % VEILED_KEYS.length]; }

export function drawVeiled(ctx, site, x, y, r) {
  drawSprite(ctx, veiledKey(site), x, y, r * 2.15, 0);
  ctx.strokeStyle = 'rgba(217, 242, 251, 0.6)';
  ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Gold "?" badge straddling the planet's lower edge.
  const br = Math.max(7, Math.min(11, r * 0.26));
  const by = y + r - br * 0.35;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.92)';
  ctx.beginPath(); ctx.arc(x, by, br, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, by, br, 0, Math.PI * 2); ctx.stroke();
  text(ctx, '?', x, by + br * 0.38, SANS(Math.round(br * 1.15)), PALETTE.gold, 'center');
}

// ---- the vista ---------------------------------------------------------------
// The whole universe, painted deep (Cio's reference frame, 5 Dec): violet
// nebula clouds, a second starfield for depth, a burning sun limb anchored
// to the chart's corner, and two giant painted worlds hanging in the far
// field — a banded giant and a ringed giant — behind everything the Kestrel
// flies through. Decoration only: no site, no mechanic reads from this.
function drawVista(ctx, state) {
  // Nebula clouds: soft violet, magenta and teal depths over the painting.
  const clouds = [
    [0.30, 0.30, 340, 'rgba(122, 60, 200, 0.20)'],
    [0.72, 0.62, 390, 'rgba(150, 40, 140, 0.13)'],
    [0.55, 0.16, 260, 'rgba(18, 120, 200, 0.16)'],
    [0.16, 0.78, 300, 'rgba(200, 90, 40, 0.10)'],
  ];
  for (const [fx, fy, r, c] of clouds) {
    const gx = CHART.x + fx * CHART.w;
    const gy = CHART.y + fy * CHART.h;
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, r);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
  // A second, deeper starfield inside the chart, plus a few bright sparkles.
  for (let i = 0; i < 80; i += 1) {
    const sx = CHART.x + ((i * 211.3) % CHART.w);
    const sy = CHART.y + ((i * 97.7) % CHART.h);
    const tw = 0.3 + 0.35 * Math.sin(state.time * 1.3 + i * 2.3);
    ctx.globalAlpha = Math.max(0.08, tw);
    ctx.fillStyle = i % 9 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, i % 13 === 0 ? 2.2 : 1.3, i % 13 === 0 ? 2.2 : 1.3);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i += 1) {
    const sx = CHART.x + ((i * 331.7 + 90) % CHART.w);
    const sy = CHART.y + ((i * 149.3 + 60) % CHART.h);
    const s = 5 + 2.5 * Math.sin(state.time * 2 + i * 1.9);
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx - s, sy); ctx.lineTo(sx + s, sy);
    ctx.moveTo(sx, sy - s); ctx.lineTo(sx, sy + s);
    ctx.stroke();
  }
  // The sun: a burning limb anchored to the chart's south-west corner, its
  // light breathing slowly. The storm, when it comes, eats this too.
  const sunX = CHART.x - 36;
  const sunY = CHART.y + CHART.h + 52;
  const sunR = 205 + Math.sin(state.time * 0.7) * 5;
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 1.9);
  glow.addColorStop(0, 'rgba(255, 140, 30, 0.42)');
  glow.addColorStop(0.55, 'rgba(255, 90, 20, 0.16)');
  glow.addColorStop(1, 'rgba(255, 90, 20, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - sunR * 1.9, sunY - sunR * 1.9, sunR * 3.8, sunR * 3.8);
  const body = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.3, sunR * 0.1, sunX, sunY, sunR);
  body.addColorStop(0, '#FFF3C4');
  body.addColorStop(0.45, '#FFC63D');
  body.addColorStop(0.78, '#FF7A1E');
  body.addColorStop(1, '#E83E0C');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
  // Flare arcs crawling on the limb.
  ctx.strokeStyle = 'rgba(255, 220, 130, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const a0 = -2.4 + i * 0.5 + Math.sin(state.time * 0.5 + i) * 0.08;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR + 6 + i * 7, a0, a0 + 0.55); ctx.stroke();
  }
  // The banded giant, high in the west.
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawSprite(ctx, 'terran', CHART.x + 208, CHART.y + 116, 330, 0);
  ctx.restore();
  // The ringed giant, high in the east: rings behind, planet, rings in front.
  const rgX = CHART.x + CHART.w - 208;
  const rgY = CHART.y + 118;
  const rgS = 235;
  const ringBands = [[0.84, 9, 'rgba(217,242,251,0.40)'], [1.02, 5, 'rgba(245,198,29,0.38)'], [1.18, 3, 'rgba(217,242,251,0.28)']];
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(rgX, rgY);
  ctx.scale(1, 0.34);
  for (const [r, w, c] of ringBands) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, rgS * r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.55;
  drawSprite(ctx, 'ice', rgX, rgY, rgS, 0);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.translate(rgX, rgY);
  ctx.scale(1, 0.34);
  for (const [r, w, c] of ringBands) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, rgS * r, 0, Math.PI); ctx.stroke();
  }
  ctx.restore();
}

// ---- the rings ---------------------------------------------------------------
// Concentric pay bands around the Kestrel's starting point, drawn faint so
// the painted worlds stay the heroes — but the bands and their prices are
// always readable: RING n · PAYS xM, riding each circle's up-right arc.
function drawRings(ctx, state) {
  const sector = state.sector;
  if (!sector.origin || !sector.rings) return;
  const o = sector.origin;
  for (const ring of sector.rings) {
    ctx.strokeStyle = 'rgba(245, 198, 29, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.arc(o.x, o.y, ring.r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// The ring labels ride ON TOP of the painted worlds (drawn after the sites):
// a price tag the planets cannot swallow, chipped in dark navy on the arc.
function drawRingLabels(ctx, state) {
  const sector = state.sector;
  if (!sector.origin || !sector.rings) return;
  const o = sector.origin;
  for (const ring of sector.rings) {
    const label = `RING ${ring.n} · PAYS ×${ring.mult}`;
    let placed = false;
    for (const a of [-0.15, -0.3, -0.45, -0.6, -0.8, -1.0, 0.05]) {
      const lx = o.x + Math.cos(a) * ring.r;
      const ly = o.y + Math.sin(a) * ring.r;
      if (lx > CHART.x + 56 && lx < CHART.x + CHART.w - 56 && ly > CHART.y + 16 && ly < CHART.y + CHART.h - 8) {
        ctx.font = SANS(9);
        const twd = ctx.measureText(label).width + 12;
        ctx.fillStyle = 'rgba(4, 26, 56, 0.78)';
        ctx.fillRect(lx - twd / 2, ly - 9, twd, 13);
        ctx.strokeStyle = 'rgba(245, 198, 29, 0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - twd / 2 + 0.5, ly - 8.5, twd - 1, 12);
        text(ctx, label, lx, ly + 1, SANS(9), 'rgba(245, 198, 29, 0.9)', 'center');
        placed = true;
        break;
      }
    }
    if (!placed && ring.n === 4) {
      const cradle = sector.sites.find((s) => s.type === 'cradle');
      if (cradle) text(ctx, label, cradle.x, cradle.y - cradle.radius - 16, SANS(9), 'rgba(245, 198, 29, 0.9)', 'center');
    }
  }
}

function drawChart(ctx, state) {
  const neb = sprite('nebula');
  ctx.save();
  ctx.beginPath();
  ctx.rect(CHART.x, CHART.y, CHART.w, CHART.h);
  ctx.clip();
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else { ctx.fillStyle = PALETTE.deep; ctx.fillRect(CHART.x, CHART.y, CHART.w, CHART.h); }

  drawVista(ctx, state);
  drawRings(ctx, state);

  // Visited route line.
  ctx.strokeStyle = 'rgba(46, 143, 232, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  const visited = state.sector.sites.filter((s) => s.landed);
  if (visited.length > 1) {
    ctx.moveTo(visited[0].x, visited[0].y);
    for (const s of visited.slice(1)) ctx.lineTo(s.x, s.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Drift trail, curved by the wind.
  if (state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.trail[0].x, state.trail[0].y);
    for (const p of state.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  // Nebula motes: painted dust drifting slowly through the sector (v-next).
  ctx.save();
  for (let i = 0; i < 42; i += 1) {
    const mx = CHART.x + ((i * 197.3 + state.time * (4 + (i % 5))) % CHART.w);
    const my = CHART.y + ((i * 131.7 + Math.sin(state.time * 0.4 + i) * 9) % CHART.h);
    ctx.globalAlpha = 0.10 + 0.10 * Math.sin(state.time * 0.9 + i * 1.7);
    ctx.fillStyle = i % 6 === 0 ? PALETTE.gold : i % 3 === 0 ? PALETTE.cyan : PALETTE.pale;
    ctx.beginPath(); ctx.arc(mx, my, i % 8 === 0 ? 2.6 : 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Asteroids on slow crossings (v-next): seeded rocks, painted-look polygons.
  // A denser field (Cio's reference frame): eleven rocks, and one of them
  // carries a glowing crystal — the kind of thing a surveyor's eye catches.
  for (let i = 0; i < 11; i += 1) {
    const sp = 5 + (i % 3) * 2.5;
    const ax = CHART.x + ((i * 331.7 + state.time * sp) % (CHART.w + 60)) - 30;
    const ay = CHART.y + ((i * 173.3) % CHART.h) + Math.sin(state.time * 0.3 + i * 2.1) * 12;
    const r = 7 + (i % 4) * 3.5;
    const rot = state.time * 0.05 * (i % 2 ? 1 : -1) + i;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 2;
      const rr = r * (0.75 + ((i * 7 + k * 13) % 10) / 28);
      if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#123E6E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    if (i === 3) {
      // The crystal asteroid: a lit diamond riding its rock, halo and all.
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 3);
      const cg = ctx.createRadialGradient(ax, ay - r - 6, 2, ax, ay - r - 6, 26);
      cg.addColorStop(0, `rgba(18, 181, 229, ${0.5 * pulse})`);
      cg.addColorStop(1, 'rgba(18, 181, 229, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(ax, ay - r - 6, 26, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(ax, ay - r - 6);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7FE7FF';
      const cs = 6.5 * pulse + 2;
      ctx.fillRect(-cs / 2, -cs / 2, cs, cs);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-cs / 2, -cs / 2, cs, cs);
      ctx.restore();
    }
  }

  // The plotted route to the selected site, its light running (v-next).
  const selSite = state.sector.sites.find((s) => s.id === state.selected);
  if (selSite && !selSite.swallowed && state.screen === 'play') {
    ctx.save();
    ctx.strokeStyle = state.travel ? 'rgba(245, 198, 29, 0.95)' : 'rgba(18, 181, 229, 0.6)';
    ctx.lineWidth = state.travel ? 3 : 2;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -state.time * 60;
    ctx.beginPath();
    ctx.moveTo(state.ship.x, state.ship.y);
    ctx.lineTo(selSite.x, selSite.y);
    ctx.stroke();
    ctx.restore();
    // The route's price tag, riding its midpoint (the reference frame's
    // labelled objective line): distance in the open, in a dark chip.
    const distKm = Math.round(Math.hypot(selSite.x - state.ship.x, selSite.y - state.ship.y));
    if (distKm > 130) {
      const mx = (state.ship.x + selSite.x) / 2;
      const my = (state.ship.y + selSite.y) / 2 - 12;
      const label = `${distKm} KM`;
      ctx.font = SANS(10);
      const lw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(4, 26, 56, 0.8)';
      ctx.fillRect(mx - lw / 2, my - 10, lw, 16);
      ctx.strokeStyle = 'rgba(18, 181, 229, 0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - lw / 2 + 0.5, my - 9.5, lw - 1, 15);
      text(ctx, label, mx, my + 2, SANS(10), PALETTE.cyan, 'center');
    }
  }

  // Sites.
  for (const site of state.sector.sites) {
    if (site.swallowed) {
      // The storm has it: a dark drowned silhouette under the weather.
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawSprite(ctx, SITE_TYPES[site.type].sprite, site.x, site.y, site.radius * 2.1, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(4, 10, 24, 0.45)';
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius * 1.05, 0, Math.PI * 2); ctx.fill();
      text(ctx, site.name, site.x, site.y + site.radius + 14, SANS(10), 'rgba(100,134,172,0.7)', 'center');
      continue;
    }
    const selected = state.selected === site.id;
    // Glow ring for the selected site and the Cradle.
    if (selected || site.type === 'cradle') {
      ctx.strokeStyle = site.type === 'cradle' ? PALETTE.gold : PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius + 10 + Math.sin(state.time * 2) * 2, 0, Math.PI * 2); ctx.stroke();
    }
    // A site the scanner just lit stays lit a moment (v-next scan sequence).
    if (site.litAt !== undefined && state.time - site.litAt < 1.4) {
      const la = 1 - (state.time - site.litAt) / 1.4;
      const lg = ctx.createRadialGradient(site.x, site.y, site.radius * 0.4, site.x, site.y, site.radius * 2.4);
      lg.addColorStop(0, `rgba(245, 198, 29, ${0.5 * la})`);
      lg.addColorStop(1, 'rgba(245, 198, 29, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius * 2.4, 0, Math.PI * 2); ctx.fill();
    }
    if (site.scanned) {
      // Painted worlds turn slowly on their axes (v-next); stations and
      // wrecks hold their trim, only the four world types rotate.
      const rot = PLANET_TYPES.includes(site.type) ? state.time * (Math.PI * 2 / 140) * (site.id % 2 ? 1 : -1) : 0;
      drawSprite(ctx, SITE_TYPES[site.type].sprite, site.x, site.y, site.radius * 2.1, rot);
    } else {
      // Unscanned: a painted world veiled in shadow and nebula mist.
      drawVeiled(ctx, site, site.x, site.y, site.radius);
    }
    // Name label under every site.
    text(ctx, site.name, site.x, site.y + site.radius + 14, SANS(10), site.scanned ? PALETTE.cream : PALETTE.road, 'center');
    if (site.landed) {
      ctx.fillStyle = PALETTE.green;
      ctx.beginPath(); ctx.arc(site.x + site.radius - 4, site.y - site.radius + 4, 6, 0, Math.PI * 2); ctx.fill();
      text(ctx, '✓', site.x + site.radius - 4, site.y - site.radius + 8, SANS(9), '#041A38', 'center');
    }
    reg(state, 'site', site.x - site.radius - 8, site.y - site.radius - 8, (site.radius + 8) * 2, (site.radius + 8) * 2, { siteId: site.id });
  }

  // Scan rings that answer.
  for (const ring of state.scanRings) {
    ctx.strokeStyle = `rgba(18, 181, 229, ${ring.a})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
  }
  // Staged frames keep one answered scan ring glowing on the selected site.
  if (state.shotRing) {
    const pulse = 8 + Math.sin(state.time * 2.5) * 4;
    ctx.strokeStyle = 'rgba(18, 181, 229, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(state.shotRing.x, state.shotRing.y, state.shotRing.r + 26 + pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.5)';
    ctx.beginPath(); ctx.arc(state.shotRing.x, state.shotRing.y, state.shotRing.r + 14 + pulse, 0, Math.PI * 2); ctx.stroke();
  }
  // Discovery particles.
  for (const p of state.particles) {
    for (let i = 0; i < p.n; i += 1) {
      const a = (i / p.n) * Math.PI * 2;
      const d = 14 + p.t * 46;
      ctx.globalAlpha = Math.max(0, 1 - p.t);
      ctx.fillStyle = i % 3 === 0 ? PALETTE.gold : PALETTE.pale;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The scan wave still travelling out from the ship (v-next scan sequence).
  if (state.scanWave) {
    const w = state.scanWave;
    ctx.strokeStyle = 'rgba(18, 181, 229, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, Math.max(1, w.r - 16), 0, Math.PI * 2); ctx.stroke();
  }

  // Speed streaks while a jump carries the ship (v-next travel sequence).
  if (state.travel) {
    const a = Math.atan2(state.travel.toY - state.travel.fromY, state.travel.toX - state.travel.fromX);
    ctx.save();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i += 1) {
      const sx = CHART.x + ((i * 173.3 + state.time * 620) % CHART.w);
      const sy = CHART.y + ((i * 97.7) % CHART.h);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(a) * 34, sy - Math.sin(a) * 34);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The Kestrel, 30% larger (v-next), with its thrust plume and engine light.
  const ship = state.ship;
  if (state.plume > 0) {
    // Engine light: a warm halo at the stern whenever the drive burns.
    const glow = ctx.createRadialGradient(ship.x, ship.y, 4, ship.x, ship.y, 95);
    glow.addColorStop(0, `rgba(249, 122, 30, ${0.34 * state.plume})`);
    glow.addColorStop(1, 'rgba(249, 122, 30, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ship.x, ship.y, 95, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    const fl = (48 + Math.sin(state.time * 31) * 10) * (state.travel ? 2.2 : 1);
    const grad = ctx.createLinearGradient(-40, 0, -40 - fl, 0);
    grad.addColorStop(0, 'rgba(255, 243, 214, 0.95)');
    grad.addColorStop(0.4, 'rgba(249, 122, 30, 0.85)');
    grad.addColorStop(1, 'rgba(249, 122, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-36, -11); ctx.lineTo(-40 - fl, 0); ctx.lineTo(-36, 11);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  drawSprite(ctx, 'kestrel', ship.x, ship.y, SHIP_DRAW, ship.angle);

  drawStorm(ctx, state);

  // Wind direction arrow inside the chart.
  const wa = state.sector.wind.angle;
  ctx.save();
  ctx.translate(CHART.x + 34, CHART.y + CHART.h - 30);
  ctx.rotate(wa);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(16, 0); ctx.moveTo(8, -8); ctx.lineTo(17, 0); ctx.lineTo(8, 8); ctx.stroke();
  ctx.restore();
  text(ctx, 'WIND', CHART.x + 34, CHART.y + CHART.h - 44, SANS(9), PALETTE.gold, 'center');

  // Minimap: the whole sector's progress, bottom-right of the chart.
  const mm = { x: CHART.x + CHART.w - 132, y: CHART.y + CHART.h - 96, w: 124, h: 88 };
  ctx.fillStyle = 'rgba(4, 26, 56, 0.85)';
  ctx.fillRect(mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(mm.x + 0.5, mm.y + 0.5, mm.w - 1, mm.h - 1);
  text(ctx, 'SECTOR', mm.x + 6, mm.y + 13, SANS(9), PALETTE.road);
  for (const site of state.sector.sites) {
    const mx = mm.x + 8 + ((site.x - CHART.x) / CHART.w) * (mm.w - 16);
    const my = mm.y + 18 + ((site.y - CHART.y) / CHART.h) * (mm.h - 26);
    ctx.fillStyle = site.swallowed ? '#3A2A5C' : site.landed ? PALETTE.green : site.scanned ? PALETTE.cyan : site.type === 'cradle' ? PALETTE.gold : PALETTE.road;
    ctx.beginPath(); ctx.arc(mx, my, site.type === 'cradle' ? 4 : 2.5, 0, Math.PI * 2); ctx.fill();
  }
  // The storm front on the minimap: a violet line eating from the west.
  const mfx = mm.x + 8 + ((frontXAt(state.sector, state.day, ship.y) - CHART.x) / CHART.w) * (mm.w - 16);
  if (mfx > mm.x + 2) {
    ctx.strokeStyle = 'rgba(190, 130, 255, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(Math.min(mfx, mm.x + mm.w - 2), mm.y + 16); ctx.lineTo(Math.min(mfx, mm.x + mm.w - 2), mm.y + mm.h - 4); ctx.stroke();
  }
  const sx = mm.x + 8 + ((ship.x - CHART.x) / CHART.w) * (mm.w - 16);
  const sy = mm.y + 18 + ((ship.y - CHART.y) / CHART.h) * (mm.h - 26);
  ctx.fillStyle = PALETTE.hero;
  ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Callout cards on the 3 nearest sites — staggered so they never overlap.
  const near = state.sector.sites
    .filter((s) => s.id !== state.selected && !s.swallowed)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  const placed = [];
  for (const { s } of near) {
    const cw = 168;
    let cx = Math.min(Math.max(s.x - cw / 2, CHART.x + 4), CHART.x + CHART.w - cw - 4);
    let cy = s.y - s.radius - 58;
    if (cy < CHART.y + 4) cy = s.y + s.radius + 8;
    const overlaps = () => placed.some((r) => cx < r.x + r.w && cx + cw > r.x && cy < r.y + r.h && cy + 50 > r.y);
    if (overlaps()) cy = s.y + s.radius + 8;
    if (overlaps()) cy = Math.min(s.y - s.radius - 58 + 56, CHART.y + CHART.h - 54);
    placed.push({ x: cx, y: cy, w: cw, h: 50 });
    ctx.fillStyle = 'rgba(1, 85, 144, 0.92)';
    ctx.fillRect(cx, cy, cw, 50);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, 49);
    ctx.font = SANS(10);
    let title = `${s.name} — ${s.label}`;
    while (ctx.measureText(title).width > cw - 16 && title.length > 4) title = title.slice(0, -4) + '…';
    text(ctx, title, cx + 8, cy + 15, SANS(10), PALETTE.cream);
    const val = s.scanned ? `VALUE ${s.value * (s.mult || 1)} · RING ${s.ring} ×${s.mult || 1}` : 'UNSCANNED — SCAN TO REVEAL';
    text(ctx, val, cx + 8, cy + 30, SANS(9), s.scanned ? PALETTE.pale : PALETTE.road);
    text(ctx, `DOCK ${jumpCost(ship, s)} FUEL`, cx + 8, cy + 44, SANS(9), PALETTE.gold);
  }

  // Ring price labels last of all in the chart: nothing covers the prices.
  drawRingLabels(ctx, state);
}

// ---- left panel: category action cards (slim rail, v-next layout) -----------
function drawLeftPanel(ctx, state) {
  panel(ctx, LEFT.x, LEFT.y, LEFT.w, LEFT.h);
  const px = LEFT.x + 8;
  const pw = LEFT.w - 16;
  let y = LEFT.y + 10;
  text(ctx, 'NAVIGATE', px + 4, y + 12, SANS(12), PALETTE.gold);
  // THE ATLAS chip: the collection count, always on the rail, opens the matrix.
  const chipX = px + 92;
  const chipW = pw - 92;
  ctx.fillStyle = 'rgba(1, 85, 144, 0.7)';
  ctx.fillRect(chipX, y + 1, chipW, 18);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1;
  ctx.strokeRect(chipX + 0.5, y + 1.5, chipW - 1, 17);
  text(ctx, `ATLAS ${kindsMet(state)}/32`, chipX + chipW / 2, y + 14, SANS(9), PALETTE.gold, 'center');
  reg(state, 'atlas', chipX, y + 1, chipW, 18);
  y += 28;
  // Nearest sites as action cards.
  const ship = state.ship;
  const near = state.sector.sites
    .filter((s) => !s.swallowed)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  for (const { s, d } of near) {
    const h = 48;
    const sel = state.selected === s.id;
    ctx.fillStyle = sel ? 'rgba(46, 143, 232, 0.4)' : 'rgba(1, 85, 144, 0.55)';
    ctx.fillRect(px, y, pw, h);
    ctx.strokeStyle = sel ? PALETTE.gold : 'rgba(46,143,232,0.6)';
    ctx.strokeRect(px + 0.5, y + 0.5, pw - 1, h - 1);
    ctx.font = SANS(11);
    let nm = `${s.scanned ? '●' : '?'} ${s.name}`;
    while (ctx.measureText(nm).width > pw - 56 && nm.length > 4) nm = nm.slice(0, -4) + '…';
    text(ctx, nm, px + 8, y + 17, SANS(11), PALETTE.cream);
    text(ctx, `R${s.ring} ×${s.mult || 1}`, px + pw - 8, y + 17, SANS(9), PALETTE.gold, 'right');
    text(ctx, `${s.label}`, px + 8, y + 31, SANS(9), PALETTE.road);
    text(ctx, `${Math.round(d)} KM · JUMP ${jumpCost(ship, s)} F`, px + 8, y + 43, SANS(9), PALETTE.gold);
    reg(state, 'site', px, y, pw, h, { siteId: s.id });
    y += h + 5;
  }
  y += 4;
  text(ctx, 'SURVEY', px + 4, y + 12, SANS(12), PALETTE.gold);
  y += 28;
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  const card = sel ? siteCard(state, sel) : null;
  // Big action card: HOLD W TO BURN — the instruction the frame teaches.
  ctx.fillStyle = 'rgba(1, 85, 144, 0.55)';
  ctx.fillRect(px, y, pw, 66);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(px + 0.5, y + 0.5, pw - 1, 65);
  text(ctx, 'HOLD W TO BURN', px + 8, y + 18, SANS(11), PALETTE.cream);
  text(ctx, '3 FUEL / SEC · DRIFT FREE', px + 8, y + 33, SANS(9), PALETTE.road);
  text(ctx, 'WIND BENDS YOU', px + 8, y + 46, SANS(9), PALETTE.road);
  text(ctx, 'CLICK SITE ▸ SCAN / JUMP', px + 8, y + 59, SANS(9), PALETTE.road);
  y += 74;
  button(ctx, state, 'scan', px, y, pw, 30, state.freeScans ? `SCAN — FREE x${state.freeScans}` : 'SCAN — 2 FUEL', { enabled: !!card && !card.scanned, small: true });
  y += 36;
  button(ctx, state, 'jump', px, y, pw, 30, card ? `JUMP — ${card.jumpFuel} FUEL` : 'JUMP', { enabled: !!card, small: true });
  y += 36;
  button(ctx, state, 'dock', px, y, pw, 30, card && card.docked ? `DOCK AT ${card.name}` : 'DOCK — FLY INTO RANGE', { enabled: !!card && card.docked, small: true });
  y += 44;
  text(ctx, 'UPGRADES — SHOP BELOW', px + 4, y + 4, SANS(10), PALETTE.gold);
  y += 20;
  for (const up of UPGRADES) {
    const owned = !!state.upgrades[up.id];
    const locked = up.id !== 'tank' && !state.shopUnlocked;
    text(ctx, `${owned ? '✓' : locked ? '🔒' : '○'} ${up.name} ${up.cost}`, px + 6, y, SANS(9), owned ? PALETTE.green : locked ? '#5A7A99' : PALETTE.pale);
    y += 15;
  }
  // Message line, wrapped to the rail — the panel has room for three lines.
  if (state.message) {
    y += 6;
    wrapText(ctx, state.message, px + 4, y + 10, pw - 6, 13, SANS(9, false), PALETTE.cream);
  }
}

// ---- right panel: selected site, storm, discovery log, crew (slim rail) -----
function drawRightPanel(ctx, state) {
  panel(ctx, RIGHT.x, RIGHT.y, RIGHT.w, RIGHT.h);
  const px = RIGHT.x + 8;
  const pw = RIGHT.w - 16;
  let y = RIGHT.y + 10;
  text(ctx, 'SELECTED SITE', px + 4, y + 12, SANS(12), PALETTE.gold);
  y += 28;
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel) {
    const card = siteCard(state, sel);
    ctx.fillStyle = 'rgba(1, 85, 144, 0.55)';
    ctx.fillRect(px, y, pw, 232);
    ctx.strokeStyle = PALETTE.gold;
    ctx.strokeRect(px + 0.5, y + 0.5, pw - 1, 231);
    if (sel.scanned) drawSprite(ctx, SITE_TYPES[sel.type].sprite, px + pw / 2, y + 38, 76, 0);
    else drawVeiled(ctx, sel, px + pw / 2, y + 38, 30);
    ctx.font = FONT(16);
    let nm = sel.name;
    while (ctx.measureText(nm).width > pw - 12 && nm.length > 4) nm = nm.slice(0, -4) + '…';
    text(ctx, nm, px + pw / 2, y + 92, FONT(16), PALETTE.cream, 'center');
    text(ctx, `${sel.label} · RING ${sel.ring} ×${sel.mult || 1}`, px + pw / 2, y + 107, SANS(9), PALETTE.road, 'center');
    text(ctx, sel.scanned ? `VALUE ${card.value} SCIENCE` : 'VALUE UNKNOWN', px + 10, y + 127, SANS(10), PALETTE.gold);
    const status = sel.landed ? 'SURVEYED ✓' : sel.swallowed ? 'STORM-TAKEN' : 'UNSURVEYED';
    text(ctx, `${sel.hazard ? `HAZARD LEVEL ${sel.hazard}` : 'NO HAZARD'} · ${status}`, px + 10, y + 142, SANS(10), sel.hazard ? PALETTE.red : PALETTE.green);
    const textEnd = wrapText(ctx, card.text, px + 10, y + 159, pw - 20, 12.5, SANS(10, false), PALETTE.pale);
    text(ctx, `DIST ${card.distance} KM · DRIFT ${Math.round(ECON.windBase * state.windFactor)}`, px + 10, Math.max(textEnd + 15, y + 188), SANS(9), PALETTE.road);
    text(ctx, `SCAN ${ECON.scanCost} FUEL · JUMP ${card.jumpFuel} FUEL`, px + 10, Math.max(textEnd + 29, y + 202), SANS(9), PALETTE.gold);
    y += 240;
    // LAND: the way down to the surface (v-next). The Cradle is the finish,
    // not a landing strip; a swallowed site is gone.
    const canLand = sel.landed && sel.type !== 'cradle' && !sel.swallowed;
    button(ctx, state, 'land', px, y, pw, 32, canLand ? `LAND — ${SURFACE.landCost} FUEL` : 'LAND — DOCK FIRST', { enabled: canLand, small: true });
    y += 42;
  } else {
    text(ctx, 'No site selected.', px + 6, y + 20, SANS(11, false), PALETTE.road);
    text(ctx, 'Click a site on the chart', px + 6, y + 38, SANS(11, false), PALETTE.road);
    text(ctx, 'or in the NAVIGATE list.', px + 6, y + 54, SANS(11, false), PALETTE.road);
    y += 66;
  }
  // THE STORM block: the front, in numbers, always readable (v-next).
  const lvl = stormLevel(state);
  const standing = sitesStanding(state.sector);
  ctx.fillStyle = lvl >= 2 ? 'rgba(120, 26, 40, 0.5)' : 'rgba(38, 22, 74, 0.55)';
  ctx.fillRect(px, y, pw, 58);
  ctx.strokeStyle = lvl >= 2 ? PALETTE.red : 'rgba(190,130,255,0.7)';
  ctx.strokeRect(px + 0.5, y + 0.5, pw - 1, 57);
  text(ctx, 'THE STORM', px + 8, y + 17, SANS(11), lvl >= 2 ? PALETTE.red : '#CDA6FF');
  text(ctx, lvl >= 2 ? 'AT YOUR HEELS' : lvl === 1 ? 'IN THE SECTOR' : 'STILL WEST', px + 8, y + 33, SANS(10), PALETTE.cream);
  text(ctx, `${standing}/12 SITES STAND · DAY ${state.day}`, px + 8, y + 49, SANS(9), PALETTE.road);
  y += 64;
  text(ctx, 'DISCOVERY LOG', px + 4, y + 12, SANS(12), PALETTE.gold);
  y += 28;
  if (state.discoveries.length === 0) {
    text(ctx, 'Nothing logged yet.', px + 6, y + 16, SANS(10, false), PALETTE.road);
    text(ctx, 'Scan, land, and the', px + 6, y + 30, SANS(10, false), PALETTE.road);
    text(ctx, 'sector will answer.', px + 6, y + 44, SANS(10, false), PALETTE.road);
    y += 52;
  } else {
    for (const d of state.discoveries.slice(-3)) {
      ctx.font = SANS(10);
      let dn = `★ ${d.name}`;
      while (ctx.measureText(dn).width > pw - 10 && dn.length > 4) dn = dn.slice(0, -4) + '…';
      text(ctx, dn, px + 6, y + 12, SANS(10), PALETTE.gold);
      text(ctx, `at ${d.site} · day ${d.day}`, px + 6, y + 24, SANS(9), PALETTE.road);
      y += 27;
    }
  }
  y += 2;
  text(ctx, 'CREW & CARGO', px + 4, y + 12, SANS(12), PALETTE.gold);
  y += 24;
  for (const c of CREW) {
    text(ctx, `${c.role} — ${c.name}`, px + 6, y + 11, SANS(10), PALETTE.cream);
    text(ctx, c.status, px + 6, y + 22, SANS(8), PALETTE.green);
    y += 25;
  }
  text(ctx, `CARGO: ${state.discoveries.length} discoveries`, px + 6, y + 11, SANS(9), PALETTE.road);
  text(ctx, `${state.artifacts || 0} artifacts · ${state.log.length} log entries`, px + 6, y + 23, SANS(9), PALETTE.road);
}

// ---- bottom shop bar --------------------------------------------------------
function drawShop(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.95)';
  ctx.fillRect(0, SHOP.y, VIEW.width, SHOP.h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath(); ctx.moveTo(0, SHOP.y + 0.5); ctx.lineTo(VIEW.width, SHOP.y + 0.5); ctx.stroke();
  text(ctx, 'UPGRADES', 14, SHOP.y + 22, SANS(12), PALETTE.gold);
  let x = 110;
  UPGRADES.forEach((up, i) => {
    const owned = !!state.upgrades[up.id];
    const locked = up.id !== 'tank' && !state.shopUnlocked;
    const w = 200;
    ctx.fillStyle = owned ? 'rgba(126, 217, 87, 0.18)' : 'rgba(1, 85, 144, 0.55)';
    ctx.fillRect(x, SHOP.y + 10, w, 64);
    ctx.strokeStyle = owned ? PALETTE.green : locked ? '#5A7A99' : PALETTE.panelEdge;
    ctx.strokeRect(x + 0.5, SHOP.y + 10.5, w - 1, 63);
    text(ctx, `${i + 1} · ${up.name}`, x + 10, SHOP.y + 30, SANS(12), owned ? PALETTE.green : locked ? '#5A7A99' : PALETTE.cream);
    text(ctx, up.desc, x + 10, SHOP.y + 48, SANS(10), PALETTE.road);
    text(ctx, owned ? 'OWNED' : locked ? 'FIND A RELIC' : `${up.cost} SCIENCE`, x + w - 10, SHOP.y + 66, SANS(11), owned ? PALETTE.green : PALETTE.gold, 'right');
    if (!owned && !locked) reg(state, 'upgrade', x, SHOP.y + 10, w, 64, { upgradeId: up.id });
    x += w + 8;
  });
  // Ledger, readable at a glance.
  const lx = 968;
  const lines = ledgerLines(state);
  lines.forEach((line, i) => {
    text(ctx, line, lx, SHOP.y + 24 + i * 15, SANS(11), i === 0 && state.fuel < 20 ? PALETTE.red : PALETTE.cream);
  });
}

// ---- discovery card (v-next) --------------------------------------------------
// Every discovery earns its card: the find's painted face, its name, its
// rarity, what it says, what it pays, and what it does to the ship or route.
export function drawDiscoveryCard(ctx, state) {
  const card = state.card;
  if (!card) return;
  const d = card.entry;
  const w = 470, h = 158;
  const x = (VIEW.width - w) / 2, y = VIEW.height - SHOP.h - h - 14;
  const fade = card.t > 5 ? Math.max(0, 1 - (card.t - 5)) : 1;
  ctx.save();
  ctx.globalAlpha = Math.min(1, fade + 0.15);
  panel(ctx, x, y, w, h, PALETTE.gold);
  // Miniature of the find.
  ctx.fillStyle = 'rgba(1, 85, 144, 0.6)';
  ctx.fillRect(x + 14, y + 14, 108, 108);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(x + 14.5, y + 14.5, 107, 107);
  if (d.sprite) drawSprite(ctx, d.sprite, x + 68, y + 68, 92, 0);
  text(ctx, 'DISCOVERY', x + 136, y + 30, SANS(10), PALETTE.road);
  ctx.font = FONT(21);
  let nm = d.name;
  while (ctx.measureText(nm).width > w - 156 && nm.length > 4) nm = nm.slice(0, -4) + '…';
  text(ctx, nm, x + 136, y + 56, FONT(21), PALETTE.cream);
  // Rarity chip.
  const rar = RARITY[d.rarity] || RARITY.COMMON;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.9)';
  const rw = 14 + rar.label.length * 7.5;
  ctx.fillRect(x + 136, y + 66, rw, 18);
  ctx.strokeStyle = rar.color;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 136.5, y + 66.5, rw - 1, 17);
  text(ctx, rar.label, x + 143, y + 79, SANS(10), rar.color);
  text(ctx, `at ${d.site} · DAY ${d.day}`, x + 146 + rw, y + 79, SANS(10), PALETTE.road);
  const textEnd = wrapText(ctx, d.text, x + 136, y + 104, w - 154, 14, SANS(11, false), PALETTE.pale);
  const payoff = d.science > 0 && d.effect && d.effect !== `+${d.science} SCIENCE`
    ? `SCIENCE +${d.science} · ${d.effect}`
    : (d.effect || `SCIENCE +${d.science || 0}`);
  text(ctx, payoff, x + 136, Math.min(textEnd + 20, y + h - 12), SANS(11), PALETTE.gold);
  text(ctx, 'CLICK TO FILE IT', x + w - 14, y + 20, SANS(9), PALETTE.road, 'right');
  // A surface find's card names its Atlas cell — family and form.
  if (d.kindLabel) text(ctx, `ATLAS — ${d.kindLabel}`, x + w - 14, y + 36, SANS(9), PALETTE.gold, 'right');
  ctx.restore();
  reg(state, 'card', x, y, w, h);
}

// ---- THE ATLAS panel ---------------------------------------------------------
// The collection matrix, full-size: 8 families down the side, 4 forms across,
// every cell a find with its own painted icon. A met kind lights up; a filed
// kind earns the gold edge; an unmet kind waits as a ghost of its silhouette.
export function drawAtlasPanel(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 820, h = 592;
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, PALETTE.gold);
  text(ctx, 'THE ATLAS', x + 28, y + 46, FONT(26), PALETTE.gold);
  text(ctx, 'EVERY SURFACE FIND IS A KIND — 8 FAMILIES × 4 FORMS', x + 28, y + 68, SANS(11), PALETTE.road);
  text(ctx, `${kindsMet(state)} OF 32 KINDS MET · ${kindsFiled(state)} FILED`, x + w - 28, y + 46, SANS(13), PALETTE.gold, 'right');
  const labelW = 158;
  const cx0 = x + 28 + labelW;
  const pitch = 148, cw = 140, chh = 44;
  text(ctx, 'FAMILY', x + 28, y + 96, SANS(10), PALETTE.road);
  FORM_LABEL.forEach((fl, i) => {
    text(ctx, fl, cx0 + i * pitch + cw / 2, y + 96, SANS(10), PALETTE.road, 'center');
  });
  FAMILIES.forEach((type, row) => {
    const ry = y + 108 + row * 52;
    text(ctx, FAMILY_LABEL[type], x + 28, ry + 20, FONT(15), PALETTE.cream);
    text(ctx, SITE_TYPES[type].label, x + 28, ry + 35, SANS(8), PALETTE.road);
    const theme = SURFACE_THEMES[type] || SURFACE_THEMES.terran;
    for (let i = 0; i < 4; i += 1) {
      const key = kindKey(type, i);
      const name = (SURFACE_FINDS[type] || [])[i] || '';
      const met = !!(state.kindsMet || {})[key];
      const filed = !!(state.kindsFiled || {})[key];
      const cx = cx0 + i * pitch;
      ctx.fillStyle = met ? 'rgba(1, 85, 144, 0.6)' : 'rgba(1, 85, 144, 0.22)';
      ctx.fillRect(cx, ry, cw, chh);
      ctx.strokeStyle = filed ? PALETTE.gold : met ? PALETTE.cyan : 'rgba(46, 143, 232, 0.4)';
      ctx.lineWidth = filed ? 1.8 : 1.2;
      ctx.strokeRect(cx + 0.5, ry + 0.5, cw - 1, chh - 1);
      ctx.save();
      ctx.globalAlpha = met ? 1 : 0.22;
      drawFindIcon(ctx, FIND_ICONS[name] || 'lightshard', cx + 30, ry + 22, 18, theme, state.time);
      ctx.restore();
      ctx.font = SANS(9);
      let nm = name.toUpperCase();
      while (ctx.measureText(nm).width > cw - 66 && nm.length > 4) nm = nm.slice(0, -4) + '…';
      text(ctx, nm, cx + 56, ry + 19, SANS(9), met ? PALETTE.cream : PALETTE.road);
      text(ctx, filed ? 'FILED' : met ? 'MET' : 'UNMET', cx + 56, ry + 34, SANS(8), filed ? PALETTE.gold : met ? PALETTE.cyan : PALETTE.road);
    }
  });
  text(ctx, 'A KIND IS MET WHEN ITS FIND IS TAKEN · FILED WHEN ITS CARD IS FILED INTO THE LOG', x + 28, y + h - 24, SANS(9), PALETTE.road);
  button(ctx, state, 'close-atlas', x + w - 150, y + h - 48, 122, 34, 'CLOSE', { small: true });
}

// ---- surface mode (v-next) ----------------------------------------------------
// The painted surface fills the frame; the orbit furniture steps back to a
// slim top strip. The numbers that matter never leave: fuel, distance out,
// and the RETURN COST — the price of home, always on screen.

// Every find is drawn as its OWN object — 32 finds, 32 silhouettes (a conch
// is a conch, a key is a key), painted in the world's two theme tones with a
// dark cut line, so the item reads at a glance in a still frame.
function drawFindIcon(ctx, kind, x, y, s, theme, t) {
  const M = theme.icon;
  const A = theme.accent;
  const D = 'rgba(3, 14, 28, 0.9)';
  const u = s / 21;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.2 + x * 0.05) * 1.5);
  ctx.lineWidth = 1.6 * u;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fill = (c) => { ctx.fillStyle = c; ctx.fill(); };
  const ring = (cx, cy, r, c, w = 1.6) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); };
  const dot = (cx, cy, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); };
  const line = (x1, y1, x2, y2, c, w = 1.6) => { ctx.strokeStyle = c; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  switch (kind) {
    case 'coral': // branching glass coral
      ctx.strokeStyle = M; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.moveTo(0, 16 * u); ctx.quadraticCurveTo(1 * u, 4 * u, 0, -4 * u); ctx.stroke();
      ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(0, 4 * u); ctx.quadraticCurveTo(-7 * u, 0, -10 * u, -8 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(7 * u, -4 * u, 10 * u, -12 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-1 * u, -4 * u); ctx.quadraticCurveTo(-3 * u, -10 * u, -2 * u, -15 * u); ctx.stroke();
      dot(-10 * u, -9 * u, 2.4 * u, A); dot(10 * u, -13 * u, 2.4 * u, A); dot(-2 * u, -16 * u, 2.2 * u, A); dot(0, -5 * u, 2 * u, A);
      line(-7 * u, 17 * u, 7 * u, 17 * u, A, 2.4);
      break;
    case 'lens': // tide-pool lens: glass disc in a brass ring on legs
      ring(0, -2 * u, 12 * u, A, 2.6);
      dot(0, -2 * u, 8.5 * u, M);
      dot(-3 * u, -5 * u, 2.6 * u, '#FFFFFF');
      line(-7 * u, 8 * u, -10 * u, 16 * u, A, 2.2); line(7 * u, 8 * u, 10 * u, 16 * u, A, 2.2);
      break;
    case 'conch': // spiral shell
      ctx.strokeStyle = M; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.arc(0, 0, 13 * u, 0.6, Math.PI * 1.95); ctx.stroke();
      ctx.beginPath(); ctx.arc(1 * u, -1 * u, 8.5 * u, 0.9, Math.PI * 2.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(2 * u, -1 * u, 4 * u, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10 * u, 6 * u); ctx.lineTo(17 * u, 13 * u); ctx.lineTo(6 * u, 12 * u); ctx.closePath(); fill(A);
      break;
    case 'divingbell': // sunken survey bell: dome + porthole
      ctx.beginPath(); ctx.arc(0, 4 * u, 13 * u, Math.PI, 0); ctx.lineTo(13 * u, 12 * u); ctx.lineTo(-13 * u, 12 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.stroke();
      dot(0, 2 * u, 5 * u, D); dot(0, 2 * u, 3.2 * u, A);
      line(-15 * u, 15 * u, 15 * u, 15 * u, A, 2.6);
      dot(0, -13 * u, 2.4 * u, A);
      break;
    case 'tablet': // obsidian psalm tablet with glyphs
      ctx.fillStyle = D; ctx.fillRect(-10 * u, -15 * u, 20 * u, 30 * u);
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-10 * u, -15 * u, 20 * u, 30 * u);
      line(-5 * u, -8 * u, 5 * u, -8 * u, A, 1.8); line(-5 * u, -2 * u, 3 * u, -2 * u, A, 1.8); line(-5 * u, 4 * u, 5 * u, 4 * u, A, 1.8);
      dot(0, 10 * u, 2 * u, M);
      break;
    case 'pearl': // vent pearl: glowing orb in a basalt cup
      ctx.beginPath(); ctx.moveTo(-12 * u, 6 * u); ctx.lineTo(12 * u, 6 * u); ctx.lineTo(7 * u, 15 * u); ctx.lineTo(-7 * u, 15 * u); ctx.closePath(); fill(D);
      ctx.strokeStyle = M; ctx.stroke();
      dot(0, -3 * u, 9 * u, A); dot(-3 * u, -6 * u, 3 * u, '#FFFFFF');
      line(-6 * u, -14 * u, -4 * u, -18 * u, M, 1.6); line(5 * u, -13 * u, 7 * u, -17 * u, M, 1.6);
      break;
    case 'monolith': // basalt choir stone with sound arcs
      ctx.beginPath(); ctx.moveTo(-7 * u, 16 * u); ctx.lineTo(-7 * u, -8 * u); ctx.quadraticCurveTo(0, -17 * u, 7 * u, -8 * u); ctx.lineTo(7 * u, 16 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.stroke();
      line(0, -10 * u, 0, 10 * u, D, 1.6);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.arc(0, -2 * u, 13 * u, -0.7, 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -2 * u, 18 * u, -0.6, 0.6); ctx.stroke();
      break;
    case 'emberflower': // emberglass flower: flame petals
      line(0, 16 * u, 0, 4 * u, M, 2.4);
      for (let i = -1; i <= 1; i += 1) {
        ctx.save(); ctx.translate(i * 6 * u, -2 * u); ctx.rotate(i * 0.5);
        ctx.beginPath(); ctx.moveTo(0, 4 * u); ctx.quadraticCurveTo(5 * u, -4 * u, 0, -13 * u); ctx.quadraticCurveTo(-5 * u, -4 * u, 0, 4 * u); fill(i === 0 ? A : M);
        ctx.restore();
      }
      dot(0, 0, 3 * u, D);
      line(-8 * u, 12 * u, 0, 8 * u, M, 2);
      break;
    case 'core': // ice core sample cylinder
      ctx.fillStyle = M; ctx.fillRect(-6 * u, -14 * u, 12 * u, 28 * u);
      ctx.beginPath(); ctx.ellipse(0, -14 * u, 6 * u, 2.6 * u, 0, 0, Math.PI * 2); fill(A);
      ctx.strokeStyle = D; ctx.lineWidth = 1.4 * u; ctx.strokeRect(-6 * u, -14 * u, 12 * u, 28 * u);
      line(-6 * u, -5 * u, 6 * u, -5 * u, D, 1.4); line(-6 * u, 4 * u, 6 * u, 4 * u, D, 1.4);
      dot(0, 9 * u, 2 * u, A);
      break;
    case 'icebell': // frozen bell, faceted
      ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.lineTo(6 * u, -6 * u); ctx.lineTo(9 * u, 8 * u); ctx.lineTo(12 * u, 12 * u); ctx.lineTo(-12 * u, 12 * u); ctx.lineTo(-9 * u, 8 * u); ctx.lineTo(-6 * u, -6 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.4 * u; ctx.stroke();
      line(0, -14 * u, 0, 12 * u, A, 1.2); line(-6 * u, -6 * u, 6 * u, -6 * u, A, 1.2);
      dot(0, 16 * u, 2.6 * u, A);
      break;
    case 'breathcrystal': // cluster of thin breath crystals
      for (const [dx, h, lean] of [[-8, 18, -0.16], [0, 26, 0], [8, 15, 0.2]]) {
        ctx.save(); ctx.translate(dx * u, 15 * u); ctx.rotate(lean);
        ctx.beginPath(); ctx.moveTo(-3.4 * u, 0); ctx.lineTo(0, -h * u); ctx.lineTo(3.4 * u, 0); ctx.closePath(); fill(M);
        ctx.restore();
      }
      line(-11 * u, 16 * u, 11 * u, 16 * u, A, 2.2);
      dot(0, -12 * u, 1.8 * u, '#FFFFFF');
      break;
    case 'noteshard': // deep note shard with sounding bands
      ctx.save(); ctx.rotate(0.5);
      ctx.beginPath(); ctx.moveTo(-4 * u, 14 * u); ctx.lineTo(0, -16 * u); ctx.lineTo(5 * u, 10 * u); ctx.lineTo(2 * u, 15 * u); ctx.closePath(); fill(M);
      ctx.restore();
      ring(-4 * u, 2 * u, 3.4 * u, A, 1.8); ring(3 * u, -6 * u, 3 * u, A, 1.6);
      dot(8 * u, 8 * u, 2 * u, A);
      break;
    case 'leaf': // sail-leaf cutting
      ctx.beginPath(); ctx.moveTo(0, 16 * u); ctx.quadraticCurveTo(16 * u, 2 * u, 4 * u, -16 * u); ctx.quadraticCurveTo(-12 * u, -6 * u, 0, 16 * u); fill(M);
      ctx.strokeStyle = D; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.moveTo(0, 16 * u); ctx.quadraticCurveTo(2 * u, 0, 4 * u, -16 * u); ctx.stroke();
      line(0, 16 * u, -2 * u, 20 * u, A, 2.2);
      break;
    case 'seedvault': // birdsong seed vault: ribbed pod
      ctx.beginPath(); ctx.ellipse(0, 2 * u, 10 * u, 14 * u, 0, 0, Math.PI * 2); fill(M);
      ctx.strokeStyle = D; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.ellipse(0, 2 * u, 5 * u, 13 * u, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -12 * u); ctx.quadraticCurveTo(4 * u, -18 * u, 9 * u, -17 * u); ctx.strokeStyle = A; ctx.lineWidth = 2 * u; ctx.stroke();
      dot(9 * u, -17 * u, 2.4 * u, A);
      dot(-4 * u, 4 * u, 1.6 * u, D); dot(4 * u, 8 * u, 1.6 * u, D);
      break;
    case 'rootmap': // root chart fragment: torn plate, root lines
      ctx.save(); ctx.rotate(-0.14);
      ctx.fillStyle = A; ctx.fillRect(-12 * u, -11 * u, 24 * u, 22 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u; ctx.strokeRect(-12 * u, -11 * u, 24 * u, 22 * u);
      ctx.strokeStyle = M; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(-8 * u, -6 * u); ctx.lineTo(0, 0); ctx.lineTo(7 * u, -5 * u); ctx.moveTo(0, 0); ctx.lineTo(-2 * u, 7 * u); ctx.moveTo(0, 0); ctx.lineTo(8 * u, 5 * u); ctx.stroke();
      ctx.restore();
      dot(0, 0, 2 * u, D);
      break;
    case 'lantern': // pollen lantern
      line(0, -18 * u, 0, -12 * u, A, 2);
      ctx.beginPath(); ctx.moveTo(-8 * u, -12 * u); ctx.lineTo(8 * u, -12 * u); ctx.lineTo(10 * u, 8 * u); ctx.lineTo(-10 * u, 8 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.stroke();
      dot(0, -2 * u, 4.6 * u, A); dot(0, -2 * u, 8 * u, 'rgba(255,255,255,0.18)');
      line(-6 * u, 12 * u, -6 * u, 16 * u, A, 1.8); line(0, 12 * u, 0, 17 * u, A, 1.8); line(6 * u, 12 * u, 6 * u, 16 * u, A, 1.8);
      line(-10 * u, 8 * u, 10 * u, 8 * u, D, 2);
      break;
    case 'compass': // cartographer's compass
      ring(0, 0, 14 * u, A, 2.4);
      ring(0, 0, 10.5 * u, M, 1.2);
      ctx.beginPath(); ctx.moveTo(0, -9 * u); ctx.lineTo(3.4 * u, 0); ctx.lineTo(0, 9 * u); ctx.lineTo(-3.4 * u, 0); ctx.closePath(); fill(M);
      ctx.beginPath(); ctx.moveTo(0, -9 * u); ctx.lineTo(3.4 * u, 0); ctx.lineTo(0, 0); ctx.closePath(); fill(A);
      dot(0, 0, 2 * u, D);
      break;
    case 'atlas': // sealed star atlas: a book with a star seal
      ctx.fillStyle = M; ctx.fillRect(-13 * u, -11 * u, 26 * u, 22 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u; ctx.strokeRect(-13 * u, -11 * u, 26 * u, 22 * u);
      line(0, -11 * u, 0, 11 * u, D, 1.6);
      dot(-6 * u, -4 * u, 1.6 * u, A); dot(6 * u, 3 * u, 1.6 * u, A); dot(-5 * u, 5 * u, 1.3 * u, A);
      ctx.save(); ctx.translate(6 * u, -5 * u); ctx.fillStyle = A;
      ctx.beginPath(); for (let i = 0; i < 5; i += 1) { const a = -Math.PI / 2 + i * (Math.PI * 4 / 5); ctx.lineTo(Math.cos(a) * 4 * u, Math.sin(a) * 4 * u); } ctx.closePath(); ctx.fill(); ctx.restore();
      break;
    case 'transponder': // ghost transponder: mast and dish
      line(0, 16 * u, 0, -6 * u, M, 2.6);
      line(-7 * u, 16 * u, 7 * u, 16 * u, M, 2.4);
      ctx.beginPath(); ctx.arc(0, -8 * u, 7 * u, Math.PI * 0.75, Math.PI * 1.9); ctx.strokeStyle = A; ctx.lineWidth = 2.2 * u; ctx.stroke();
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.arc(0, -4 * u, 12 * u, -1.2, -0.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -4 * u, 17 * u, -1.15, -0.4); ctx.stroke();
      dot(0, -6 * u, 2.4 * u, A);
      break;
    case 'plate': // first chart plate: engraved disc
      ring(0, 0, 14 * u, M, 3);
      ring(0, 0, 8 * u, A, 1.4);
      dot(0, 0, 2.4 * u, A);
      for (let i = 0; i < 6; i += 1) { const a = i * Math.PI / 3; dot(Math.cos(a) * 11 * u, Math.sin(a) * 11 * u, 1.4 * u, A); }
      line(-8 * u, 0, -4 * u, 0, A, 1.2); line(4 * u, 0, 8 * u, 0, A, 1.2);
      break;
    case 'blackbox': // black box petal: flight recorder
      ctx.fillStyle = '#E8641E'; ctx.fillRect(-12 * u, -9 * u, 24 * u, 18 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 2 * u; ctx.strokeRect(-12 * u, -9 * u, 24 * u, 18 * u);
      ctx.fillStyle = D; ctx.fillRect(-7 * u, -5 * u, 14 * u, 10 * u);
      dot(0, 0, 2.6 * u, '#FF3B30');
      line(-12 * u, -13 * u, 12 * u, -13 * u, M, 2);
      break;
    case 'casket': // crew relic casket
      ctx.fillStyle = M; ctx.fillRect(-13 * u, -2 * u, 26 * u, 13 * u);
      ctx.beginPath(); ctx.arc(0, -2 * u, 13 * u, Math.PI, 0); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u; ctx.strokeRect(-13 * u, -2 * u, 26 * u, 13 * u);
      line(-13 * u, -2 * u, 13 * u, -2 * u, A, 2.2);
      ctx.save(); ctx.translate(0, 4 * u); ctx.rotate(Math.PI / 4); ctx.fillStyle = A; ctx.fillRect(-3 * u, -3 * u, 6 * u, 6 * u); ctx.restore();
      break;
    case 'key': // manifest key
      ring(-7 * u, -7 * u, 6.5 * u, A, 2.6);
      line(-3 * u, -3 * u, 11 * u, 11 * u, A, 3);
      line(7 * u, 7 * u, 12 * u, 3 * u, A, 2.6); line(11 * u, 11 * u, 15 * u, 7 * u, A, 2.6);
      dot(-7 * u, -7 * u, 2 * u, M);
      break;
    case 'mirror': // signal mirror: oval on a handle
      ctx.beginPath(); ctx.ellipse(0, -5 * u, 9 * u, 12 * u, 0, 0, Math.PI * 2); fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 2.2 * u; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(-4 * u, -11 * u); ctx.lineTo(2 * u, 1 * u); ctx.stroke();
      line(0, 7 * u, 0, 16 * u, A, 3);
      break;
    case 'cell': // reserve cell: charge canister
      ctx.fillStyle = M; ctx.fillRect(-8 * u, -10 * u, 16 * u, 24 * u);
      ctx.fillStyle = A; ctx.fillRect(-4 * u, -15 * u, 8 * u, 5 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u; ctx.strokeRect(-8 * u, -10 * u, 16 * u, 24 * u);
      ctx.beginPath(); ctx.moveTo(2 * u, -6 * u); ctx.lineTo(-3 * u, 2 * u); ctx.lineTo(1 * u, 2 * u); ctx.lineTo(-2 * u, 10 * u); ctx.lineTo(4 * u, 0); ctx.lineTo(0, 0); ctx.closePath(); fill(A);
      break;
    case 'fuelheart': // sealed fuel heart: canister with a heart
      ctx.beginPath(); ctx.moveTo(-9 * u, -12 * u); ctx.lineTo(9 * u, -12 * u); ctx.lineTo(11 * u, 12 * u); ctx.lineTo(-11 * u, 12 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u; ctx.stroke();
      line(-5 * u, -16 * u, 5 * u, -16 * u, A, 3);
      ctx.fillStyle = '#FF5A4D';
      ctx.beginPath(); ctx.moveTo(0, 8 * u); ctx.bezierCurveTo(-9 * u, 0, -6 * u, -8 * u, 0, -4 * u); ctx.bezierCurveTo(6 * u, -8 * u, 9 * u, 0, 0, 8 * u); ctx.fill();
      break;
    case 'ampoule': // cold-store ampoule: glass vial
      ctx.fillStyle = 'rgba(220,245,255,0.35)'; ctx.fillRect(-3.4 * u, -15 * u, 6.8 * u, 8 * u);
      ctx.beginPath(); ctx.ellipse(0, 5 * u, 8 * u, 10 * u, 0, 0, Math.PI * 2); fill('rgba(220,245,255,0.35)');
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.ellipse(0, 5 * u, 8 * u, 10 * u, 0, 0, Math.PI * 2); ctx.stroke();
      line(-3.4 * u, -15 * u, 3.4 * u, -15 * u, A, 2.4);
      ctx.beginPath(); ctx.ellipse(0, 8 * u, 6 * u, 6.4 * u, 0, 0, Math.PI); fill(M);
      dot(-2 * u, 2 * u, 1.6 * u, '#FFFFFF');
      break;
    case 'drum': // pantry reserve drum
      ctx.beginPath(); ctx.ellipse(0, -12 * u, 10 * u, 3.4 * u, 0, 0, Math.PI * 2); fill(A);
      ctx.fillStyle = M; ctx.fillRect(-10 * u, -12 * u, 20 * u, 24 * u);
      ctx.beginPath(); ctx.ellipse(0, 12 * u, 10 * u, 3.4 * u, 0, 0, Math.PI); fill(M);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u;
      line(-10 * u, -4 * u, 10 * u, -4 * u, D, 2); line(-10 * u, 5 * u, 10 * u, 5 * u, D, 2);
      dot(0, -12 * u, 1.8 * u, D);
      break;
    case 'cradleseed': // cradle seed: glowing egg in a nest
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.arc(0, 8 * u, 12 * u, 0.25, Math.PI - 0.25); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 10 * u, 8 * u, 0.4, Math.PI - 0.4); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -2 * u, 7 * u, 9.5 * u, 0, 0, Math.PI * 2); fill(A);
      dot(-2 * u, -5 * u, 2.2 * u, '#FFFFFF');
      dot(-13 * u, -8 * u, 1.6 * u, A); dot(13 * u, -11 * u, 1.6 * u, A); dot(9 * u, -16 * u, 1.3 * u, A);
      break;
    case 'lightshard': // first light shard: radiant crystal
      ctx.beginPath(); ctx.moveTo(0, -17 * u); ctx.lineTo(6 * u, -2 * u); ctx.lineTo(3 * u, 14 * u); ctx.lineTo(-3 * u, 14 * u); ctx.lineTo(-6 * u, -2 * u); ctx.closePath(); fill(A);
      ctx.strokeStyle = M; ctx.lineWidth = 1.4 * u; ctx.stroke();
      line(0, -17 * u, 0, 14 * u, M, 1.2);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      for (const [dx, dy] of [[-13, -10], [13, -10], [-15, 2], [15, 2]]) { ctx.beginPath(); ctx.moveTo(dx * u * 0.7, dy * u * 0.7); ctx.lineTo(dx * u, dy * u); ctx.stroke(); }
      break;
    case 'hearth': // hearth compass: flame in a ring stand
      ring(0, 1 * u, 12 * u, A, 2.2);
      line(-8 * u, 16 * u, 8 * u, 16 * u, A, 2.4);
      ctx.beginPath(); ctx.moveTo(0, 9 * u); ctx.quadraticCurveTo(6 * u, 2 * u, 3 * u, -6 * u); ctx.quadraticCurveTo(1 * u, -3 * u, 0, -9 * u); ctx.quadraticCurveTo(-5 * u, -2 * u, -3 * u, 4 * u); ctx.quadraticCurveTo(-2 * u, 8 * u, 0, 9 * u); fill('#FF7A2A');
      dot(0, 5 * u, 2.2 * u, '#FFE9A8');
      break;
    case 'answeringstone': // answering stone: monolith that rings back
      ctx.beginPath(); ctx.moveTo(-6 * u, 15 * u); ctx.lineTo(-6 * u, -9 * u); ctx.quadraticCurveTo(0, -15 * u, 6 * u, -9 * u); ctx.lineTo(6 * u, 15 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = D; ctx.stroke();
      ring(0, -3 * u, 3 * u, A, 1.6);
      ctx.strokeStyle = A; ctx.lineWidth = 1.7 * u;
      ctx.beginPath(); ctx.arc(0, -3 * u, 12 * u, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -3 * u, 17 * u, -0.7, 0.7); ctx.stroke();
      break;
    default: // fallback: a plain shard
      ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.lineTo(6 * u, 6 * u); ctx.lineTo(0, 14 * u); ctx.lineTo(-6 * u, 6 * u); ctx.closePath(); fill(M);
  }
  ctx.restore();
}

export function drawSurface(ctx, state) {
  const surf = state.surface;
  const theme = SURFACE_THEMES[surf.siteType] || SURFACE_THEMES.terran;
  const land = sprite(`land-${surf.siteType}`) || sprite('land');
  const camX = Math.max(0, Math.min(SURFACE.worldW - VIEW.width, surf.rover.x - VIEW.width * 0.38));
  // Painted backdrop, full-bleed behind the HUD too, parallax on the drive.
  if (land) {
    const pw = 1750;
    const off = -((camX * 0.25) % 220);
    for (let x = off - 220; x < VIEW.width; x += pw) ctx.drawImage(land, x, 0, pw, 745);
  } else {
    ctx.fillStyle = PALETTE.deep;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Stars over the surface sky.
  ctx.save();
  for (let i = 0; i < 50; i += 1) {
    const sx = ((i * 149.3 - camX * 0.1) % VIEW.width + VIEW.width) % VIEW.width;
    const sy = (i * 67.9) % 300;
    ctx.globalAlpha = 0.25 + 0.3 * Math.sin(state.time * 1.6 + i);
    ctx.fillStyle = i % 7 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.restore();

  const floorY = 690;
  const gy = (wx) => floorY - groundH(surf, wx);
  // Terrain: a painted-look band following the heightfield.
  ctx.beginPath();
  ctx.moveTo(-4, VIEW.height);
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) ctx.lineTo(sx, gy(camX + sx));
  ctx.lineTo(VIEW.width + 4, VIEW.height);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, floorY - 90, 0, VIEW.height);
  tg.addColorStop(0, theme.top);
  tg.addColorStop(0.25, theme.mid);
  tg.addColorStop(1, theme.bottom);
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = theme.rim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) {
    const yy = gy(camX + sx);
    if (sx === -4) ctx.moveTo(sx, yy); else ctx.lineTo(sx, yy);
  }
  ctx.stroke();
  // Ground glints in the world's own tone, seeded along the ground.
  for (let i = 0; i < 16; i += 1) {
    const wx = i * 143 + 60;
    const sx = wx - camX;
    if (sx < -30 || sx > VIEW.width + 30) continue;
    const gs = 5 + (i % 3) * 2;
    const tw = 0.55 + 0.45 * Math.sin(state.time * 2.4 + i * 1.7);
    ctx.save();
    ctx.globalAlpha = tw;
    ctx.translate(sx, gy(wx) - 8);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = theme.icon;
    ctx.fillRect(-gs / 2, -gs / 2, gs, gs);
    ctx.rotate(-Math.PI / 4);
    ctx.fillRect(-0.8, -gs * 1.1, 1.6, gs * 2.2);
    ctx.fillRect(-gs * 1.1, -0.8, gs * 2.2, 1.6);
    ctx.restore();
  }

  // The lander, parked where the rover came down.
  const lx = surf.landerX - camX;
  if (lx > -160 && lx < VIEW.width + 160) {
    drawSprite(ctx, 'kestrel', lx, gy(surf.landerX) - 26, 120, 0);
    text(ctx, 'KESTREL — LIFTOFF', lx, gy(surf.landerX) + 18, SANS(10), PALETTE.gold, 'center');
  }

  // Finds: the site's own painted face, ringed, waiting in the ground.
  for (const f of surf.finds) {
    const sx = f.x - camX;
    if (sx < -60 || sx > VIEW.width + 60) continue;
    const fy = gy(f.x);
    if (f.taken) continue;
    const pulse = 3 + Math.sin(state.time * 3 + f.i) * 1.6;
    ctx.strokeStyle = (RARITY[f.rarity] || RARITY.COMMON).color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, fy - 26, 24 + pulse, 0, Math.PI * 2); ctx.stroke();
    // Each find is its own object (FIND_ICONS), drawn in the world's tones.
    drawFindIcon(ctx, FIND_ICONS[f.name] || 'lightshard', sx, fy - 26, 21, theme, state.time);
    text(ctx, f.name.toUpperCase(), sx, fy + 16, SANS(9), PALETTE.cream, 'center');
    text(ctx, `${f.science} SCI`, sx, fy + 29, SANS(9), PALETTE.gold, 'center');
  }

  // The rover.
  const rx = surf.rover.x - camX;
  const ry = gy(surf.rover.x);
  ctx.save();
  if (surf.rover.dir < 0) {
    ctx.translate(rx, ry - 30);
    ctx.scale(-1, 1);
    drawSprite(ctx, 'rover', 0, 0, 118, 0);
  } else {
    drawSprite(ctx, 'rover', rx, ry - 30, 118, 0);
  }
  ctx.restore();
  if (Math.abs(surf.rover.vx) > 20) {
    ctx.fillStyle = 'rgba(217, 242, 251, 0.5)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(rx - surf.rover.dir * (44 + i * 9), ry - 4 - (i % 2) * 5, 3.4 - i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Veiled fog: on an unscanned world the surface starts blind and lifts
  // metre by metre as the rover drives it (v-next — the veil opens on foot).
  if (surf.veiled) {
    const lift = Math.max(0, 0.82 - surf.driven / 1500);
    if (lift > 0.02) {
      const fg = ctx.createLinearGradient(0, 0, VIEW.width, 0);
      fg.addColorStop(0, `rgba(6, 10, 30, ${lift * 0.25})`);
      fg.addColorStop(0.45, `rgba(6, 10, 30, ${lift})`);
      fg.addColorStop(1, `rgba(6, 10, 30, ${lift})`);
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      text(ctx, 'VEILED — THE SURFACE OPENS AS YOU DRIVE', VIEW.width / 2, 130, SANS(13), PALETTE.gold, 'center');
    }
  }

  drawHud(ctx, state);
  drawBanner(ctx, state);
  // Surface strip: the numbers of the dive, on a slim bar.
  const by = VIEW.height - 64;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.94)';
  ctx.fillRect(0, by, VIEW.width, 64);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath(); ctx.moveTo(0, by + 0.5); ctx.lineTo(VIEW.width, by + 0.5); ctx.stroke();
  const out = Math.max(0, Math.round(surf.rover.x - surf.landerX));
  const rc = returnCost(surf);
  const danger = rc >= state.fuel - 1;
  const warn = !danger && rc >= state.fuel * 0.5;
  text(ctx, `SURFACE — ${surf.siteName}`, 14, by + 24, SANS(13), PALETTE.gold);
  text(ctx, surf.veiled ? 'VEILED WORLD — FINDS PAY x2' : `${surf.siteType.toUpperCase()} WORLD`, 14, by + 44, SANS(10), PALETTE.road);
  text(ctx, `OUT ${out} M`, 330, by + 24, SANS(13), PALETTE.cream);
  text(ctx, `FINDS ${surf.finds.filter((f) => f.taken).length}/${surf.finds.length} · ATLAS ${kindsMet(state)}/32`, 330, by + 44, SANS(10), PALETTE.road);
  text(ctx, `RETURN COST ${rc} FUEL`, 520, by + 24, SANS(15), danger ? PALETTE.red : warn ? PALETTE.gold : PALETTE.cyan);
  text(ctx, danger ? 'POINT OF NO RETURN' : warn ? 'THE WAY BACK IS NOT FREE' : 'THE WAY BACK IS PAID FOR', 520, by + 44, SANS(10), danger ? PALETTE.red : PALETTE.road);
  text(ctx, `FUEL ${Math.floor(state.fuel)}`, 800, by + 24, SANS(13), state.fuel < 15 ? PALETTE.red : PALETTE.cream);
  text(ctx, 'A / D OR ◀ ▶ TO DRIVE', 800, by + 44, SANS(10), PALETTE.road);
  button(ctx, state, 'liftoff', 1010, by + 12, 250, 40, atLander(surf) ? 'LIFT OFF — RETURN TO ORBIT' : 'LIFT OFF — DRIVE HOME FIRST', { enabled: atLander(surf) });
  // Touch drive pads.
  button(ctx, state, 'tleft', 14, VIEW.height - 150, 76, 64, '◀', {});
  button(ctx, state, 'tright', VIEW.width - 90, VIEW.height - 150, 76, 64, '▶', {});
  if (state.card) drawDiscoveryCard(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

// ---- decision card ----------------------------------------------------------
function drawDecision(ctx, state) {
  if (!state.decision) return;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620, h = 330;
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2 - 20;
  panel(ctx, x, y, w, h, PALETTE.gold);
  text(ctx, state.decision.title, x + 24, y + 40, FONT(22), PALETTE.gold);
  wrapText(ctx, state.decision.text, x + 24, y + 72, w - 48, 20, SANS(13, false), PALETTE.pale);
  state.decision.options.forEach((opt, i) => {
    const oy = y + 168 + i * 68;
    ctx.fillStyle = 'rgba(1, 85, 144, 0.7)';
    ctx.fillRect(x + 24, oy, w - 48, 56);
    ctx.strokeStyle = PALETTE.gold;
    ctx.strokeRect(x + 24.5, oy + 0.5, w - 49, 55);
    text(ctx, `${opt.n}`, x + 44, oy + 36, FONT(22), PALETTE.gold);
    text(ctx, opt.label, x + 76, oy + 26, SANS(14), PALETTE.cream);
    text(ctx, opt.detail, x + 76, oy + 46, SANS(12), PALETTE.gold);
    reg(state, 'decision', x + 24, oy, w - 48, 56, { choice: opt.n });
  });
}

// ---- full game frame --------------------------------------------------------
export function drawGame(ctx, state) {
  if (state.surface) { drawSurface(ctx, state); return; }
  drawNebula(ctx, state);
  drawChart(ctx, state);
  drawLeftPanel(ctx, state);
  drawRightPanel(ctx, state);
  drawHud(ctx, state);
  drawBanner(ctx, state);
  drawShop(ctx, state);
  drawDiscoveryCard(ctx, state);
  if (state.showAtlas) drawAtlasPanel(ctx, state);
  drawDecision(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
