// DRIFTLINE — render.js
// Draws every frame: the painted nebula chart, the Kestrel, the sites with their
// callouts, the HUD, the category panels, the roster, the shop bar and the decision
// card. Every frame carries the seven mandatory frame elements (§5).
import { VIEW, CHART, WORLD, LEFT, RIGHT, SHOP, PALETTE, ECON, UPGRADES, CREW, SITE_TYPES, SHIP_DRAW, SURFACE } from './config.js';
import { drawSprite, sprite, siteSpriteKey, surfaceBackdrop } from './sprites.js';
import { worldToScreen, ORB, orbitalPoint, orbitalSitePoint } from './camera.js';
import { siteCard, scanCostFor } from './scan.js';
import { discoveryCount, RARITY } from './discoveries.js';
import { finalScore, ladePerDay, ladeRateFor, siteWorked } from './economy.js';
import { hazardFor, hazardActive, hazardNeutralized, jumpCostFor, landCostFor, GRADE_ROMAN } from './hazards.js';
import { frontXAt, stormLevel, sitesStanding } from './storm.js';
import { SURFACE_THEMES, FIND_ICONS, SURFACE_FINDS } from './surface.js';
import { drawSurface } from './surface-view.js';
import { drawFlightView } from './flight-view.js';
import { kindsMet, kindsFiled, FAMILIES, FAMILY_LABEL, FORM_LABEL, kindKey, TOTAL_KINDS } from './atlas.js';
import { materialsBanked, TOTAL_MATERIALS } from './materials.js';
import { ZONES, TOTAL_ZONES } from './zones.js';

const PLANET_TYPES = ['terran', 'ember', 'ice', 'garden'];

// Genuine touch device, probed once at load: a coarse primary pointer,
// a touch event surface, or hardware touch points. The surface drive
// pads are drawn only when this is true, so desktop play and every
// screenshot stay clean while a real tablet keeps its pads.
export const HAS_TOUCH = (typeof window !== 'undefined') && (
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
  || ('ontouchstart' in window)
  || ((typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0) | 0) > 0
);

const FONT = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Georgia, 'Times New Roman', serif`;

// A deterministic 0..1 hash and a seeded puff-cluster painter (v4.1): the
// painted texture shared by the glass, the plates and the nebula banks —
// irregular clusters of soft pigment, never one smooth radial wash.
function hs(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

/** A hex colour at an alpha: '#RRGGBB' + a -> an rgba() string. */
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Seat a painted world in the one sun (v4.1): warm west light, the indigo
 *  terminator over the east, a lit rim — the flight view's own grade. */
function seatShade(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.30, r * 0.08, x, y, r * 1.03);
  g.addColorStop(0, 'rgba(255, 190, 110, 0.10)');
  g.addColorStop(0.48, 'rgba(0, 0, 0, 0)');
  g.addColorStop(0.80, 'rgba(8, 6, 40, 0.15)');
  g.addColorStop(0.92, 'rgba(8, 6, 40, 0.26)');
  g.addColorStop(1, 'rgba(8, 6, 40, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.30)';
  ctx.lineWidth = Math.max(1.2, r * 0.028);
  ctx.beginPath(); ctx.arc(x, y, r * 0.985, Math.PI * 0.95, Math.PI * 1.55); ctx.stroke();
}

/** The soft shadow a world throws east, away from the sun (v4.1). */
function seatShadow(ctx, x, y, r) {
  const sx = x + r * 0.24; const sy = y + r * 0.30;
  const g = ctx.createRadialGradient(sx, sy, r * 0.1, sx, sy, r * 1.3);
  g.addColorStop(0, 'rgba(2, 4, 16, 0.32)');
  g.addColorStop(1, 'rgba(2, 4, 16, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(sx - r * 1.3, sy - r * 1.3, r * 2.6, r * 2.6);
}
function puffs(ctx, cx, cy, r, seed, cols, n = 6) {
  for (let i = 0; i < n; i += 1) {
    const a = hs(seed + i * 3.1) * Math.PI * 2;
    const d = hs(seed + i * 5.7) * 0.48;
    const px = cx + Math.cos(a) * d * r;
    const py = cy + Math.sin(a) * d * r * 0.62;
    const pr = r * (0.40 + hs(seed + i * 7.3) * 0.40);
    const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
    g.addColorStop(0, cols[i % cols.length]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
}
const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

// Clickable regions registered while drawing; main.js dispatches clicks through them.
export function beginUi(state) { state.ui = []; }
export function reg(state, id, x, y, w, h, data = null) {
  state.ui.push({ id, x, y, w, h, data });
}

// The glass of the reference frame: a deep-blue translucent panel with
// chamfered corners, a cyan edge and a lit top rim. Every container in the
// game wears it, so the whole frame reads as one instrument.
function glassPath(ctx, x, y, w, h, cut = 12) {
  const c = Math.min(cut, w / 2 - 1, h / 2 - 1);
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y);
  ctx.closePath();
}

function glass(ctx, x, y, w, h, edge = PALETTE.glassEdge, cut = 12) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, PALETTE.glassHi);
  g.addColorStop(0.12, PALETTE.glassLo);
  g.addColorStop(1, PALETTE.glassLo);
  glassPath(ctx, x, y, w, h, cut);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // The lit top rim.
  ctx.save();
  glassPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(2, cut - 1));
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.10)';
  ctx.fillRect(x, y, w, 3);
  ctx.restore();
  // ONE SUN (the v4 grade): every glass surface in the game is lit by the
  // sector's one westering sun — a warm pool settling in its top-left, the
  // nebula's indigo shade gathering along its lower right — so a panel reads
  // as a lit object inside the painted world, not a flat cut-out laid over
  // it. The same light, the same palette, on every frame.
  ctx.save();
  glassPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(2, cut - 1));
  ctx.clip();
  const sunPool = ctx.createRadialGradient(x + w * 0.10, y + h * 0.05, 4, x + w * 0.10, y + h * 0.05, Math.max(w, h) * 0.9);
  sunPool.addColorStop(0, 'rgba(255, 176, 84, 0.17)');
  sunPool.addColorStop(0.55, 'rgba(255, 140, 50, 0.06)');
  sunPool.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = sunPool;
  ctx.fillRect(x, y, w, h);
  const duskShade = ctx.createLinearGradient(x, y, x + w, y + h);
  duskShade.addColorStop(0.55, 'rgba(16, 6, 44, 0)');
  duskShade.addColorStop(1, 'rgba(16, 6, 44, 0.24)');
  ctx.fillStyle = duskShade;
  ctx.fillRect(x, y, w, h);
  // Painted pigment in the glass (v4.1): seeded soft mottling, placed by
  // the panel's own position so every panel keeps its own stable grain —
  // lit material with a hand in it, not flat translucent navy.
  for (let i = 0; i < 6; i += 1) {
    const mx = x + hs(x * 0.13 + y * 0.29 + i * 7.7) * w;
    const my = y + hs(x * 0.31 + y * 0.11 + i * 5.3) * h;
    const mr = Math.max(w, h) * (0.16 + hs(i * 3.9 + x * 0.7) * 0.22);
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, i % 3 === 2 ? 'rgba(70, 110, 190, 0.07)' : 'rgba(16, 10, 52, 0.08)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, edge = PALETTE.glassEdge) {
  glass(ctx, x, y, w, h, edge, 12);
}

// The rails in the light HUD's own language (Cio, 6 Dec): the chart's two
// side rails and its bottom strip wear the chip row's glass — a thinner,
// more translucent fill, the soft edge, the chips' smaller chamfer, a
// fainter rim — so the painted sector breathes around them instead of
// sitting behind slabs. Same rects, same contents, same click regions;
// only the glass changed.
function railGlass(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(14, 52, 102, 0.52)');
  g.addColorStop(0.12, 'rgba(3, 17, 38, 0.62)');
  g.addColorStop(1, 'rgba(3, 17, 38, 0.62)');
  glassPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = PALETTE.glassSoft;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.save();
  glassPath(ctx, x + 1, y + 1, w - 2, h - 2, 7);
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.05)';
  ctx.fillRect(x, y, w, 3);
  // The rails carry the glass's pigment too (v4.1), fainter, same grain.
  for (let i = 0; i < 5; i += 1) {
    const mx = x + hs(x * 0.17 + i * 9.1) * w;
    const my = y + hs(y * 0.23 + i * 6.7) * h;
    const mr = Math.max(w, h) * (0.14 + hs(i * 4.3 + y) * 0.2);
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, i % 3 === 2 ? 'rgba(70, 110, 190, 0.05)' : 'rgba(16, 10, 52, 0.06)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }
  ctx.restore();
}

// A small glass chip: the top bar's stat pills and tags ride in these.
function chip(ctx, x, y, w, h, edge = PALETTE.glassSoft) {
  glass(ctx, x, y, w, h, edge, 8);
}

// A floating label's glass (v4.2): the chart's callout cards, ring tags
// and edge labels used to be flat navy cut-outs pasted over the painting.
// They wear the glass family's material now — the same deep-blue gradient,
// the west sun's pool, the indigo shade, a whisper of the pigment grain
// where the label is tall enough to carry it — and each sits on a soft
// contact shadow, so it rests IN the scene instead of hovering over it.
function labelGlass(ctx, x, y, w, h, edge) {
  const cut = Math.max(2, Math.min(6, h / 2 - 1));
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 24, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  glassPath(ctx, x, y, w, h, cut);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(17, 60, 114, 0.93)');
  g.addColorStop(0.14, 'rgba(4, 20, 44, 0.95)');
  g.addColorStop(1, 'rgba(4, 20, 44, 0.95)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  glassPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(2, cut - 1));
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.10)';
  ctx.fillRect(x, y, w, 3);
  const sp = ctx.createRadialGradient(x + w * 0.1, y + h * 0.05, 3, x + w * 0.1, y + h * 0.05, Math.max(w, h) * 0.9);
  sp.addColorStop(0, 'rgba(255, 176, 84, 0.16)');
  sp.addColorStop(0.55, 'rgba(255, 140, 50, 0.05)');
  sp.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = sp;
  ctx.fillRect(x, y, w, h);
  const ds = ctx.createLinearGradient(x, y, x + w, y + h);
  ds.addColorStop(0.55, 'rgba(16, 6, 44, 0)');
  ds.addColorStop(1, 'rgba(16, 6, 44, 0.22)');
  ctx.fillStyle = ds;
  ctx.fillRect(x, y, w, h);
  if (h >= 24) {
    for (let i = 0; i < 4; i += 1) {
      const mx = x + hs(x * 0.13 + y * 0.29 + i * 7.7) * w;
      const my = y + hs(x * 0.31 + y * 0.11 + i * 5.3) * h;
      const mr = Math.max(w, h) * (0.16 + hs(i * 3.9 + x * 0.7) * 0.22);
      const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
      mg.addColorStop(0, i % 3 === 2 ? 'rgba(70, 110, 190, 0.07)' : 'rgba(16, 10, 52, 0.08)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    }
  }
  ctx.restore();
  glassPath(ctx, x, y, w, h, cut);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ---- the banner plate ---------------------------------------------------------
// The one banner shape of the reference frame (Cio, 5 Dec): a chevron plate —
// a wide trapezoid whose sides point outward at the middle, dark blue glass,
// a glowing cyan edge and a thin gold line inside it. Every banner in the
// game wears this shape: the mechanic banner, the sector title, card and
// panel headers, the menu headline, the surface strip and the end title.
export function bannerPlatePath(ctx, cx, cy, w, h) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const inset = Math.min(18, h * 0.55);
  ctx.beginPath();
  ctx.moveTo(x0 + inset, y0);
  ctx.lineTo(x1 - inset, y0);
  ctx.lineTo(x1, cy);
  ctx.lineTo(x1 - inset, y1);
  ctx.lineTo(x0 + inset, y1);
  ctx.lineTo(x0, cy);
  ctx.closePath();
}

export function bannerPlate(ctx, cx, cy, w, h, edge = PALETTE.cyan) {
  const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  g.addColorStop(0, 'rgba(18, 64, 122, 0.94)');
  g.addColorStop(0.5, 'rgba(6, 28, 62, 0.96)');
  g.addColorStop(1, 'rgba(3, 15, 36, 0.96)');
  bannerPlatePath(ctx, cx, cy, w, h);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // The thin gold line inside the cyan edge.
  bannerPlatePath(ctx, cx, cy, w - 7, h - 7);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // The lit top rim.
  ctx.save();
  bannerPlatePath(ctx, cx, cy, w - 2, h - 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.12)';
  ctx.fillRect(cx - w / 2, cy - h / 2, w, 3);
  // Pigment in the plate (v4.1): the banner is painted metal-glass, lit
  // warm at its west end, dusking toward the east — the glass's family.
  puffs(ctx, cx - w * 0.30, cy, h * 0.9, cx * 0.07 + cy, ['rgba(255, 166, 88, 0.06)', 'rgba(70, 110, 190, 0.05)'], 3);
  puffs(ctx, cx + w * 0.28, cy, h * 0.9, cx * 0.11 + cy * 0.7, ['rgba(16, 10, 52, 0.09)'], 3);
  ctx.restore();
}

export function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const enabled = opts.enabled !== false;
  const hot = state.hover && state.hover.x >= x && state.hover.x <= x + w && state.hover.y >= y && state.hover.y <= y + h;
  if (opts.gold && enabled) {
    // The action gold of the reference frame: a lit metal button, dark text.
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, hot ? '#FFDD55' : '#F5C61D');
    g.addColorStop(0.5, '#E8A90C');
    g.addColorStop(1, '#B97E06');
    glassPath(ctx, x, y, w, h, 9);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#FFE98A';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 5, SANS(opts.font || (opts.small ? 11 : 13)), '#23130A', 'center');
  } else {
    glassPath(ctx, x, y, w, h, 9);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, enabled ? (hot ? 'rgba(20, 84, 150, 0.95)' : 'rgba(10, 52, 102, 0.92)') : 'rgba(8, 34, 66, 0.6)');
    g.addColorStop(1, enabled ? 'rgba(4, 24, 52, 0.95)' : 'rgba(3, 17, 38, 0.6)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = enabled ? PALETTE.cyan : 'rgba(18, 181, 229, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 5, SANS(opts.font || (opts.small ? 11 : 13)), enabled ? PALETTE.cream : '#5A7A99', 'center');
  }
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

// ---- small glyphs ------------------------------------------------------------
// Tiny instrument icons drawn in line and light, in the reference frame's
// manner: a crystal for science, a canister for fuel, a sun for the day,
// a target for the score, a grid for the Atlas.
function iconCrystal(ctx, x, y, s, color = PALETTE.cyan) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.strokeStyle = 'rgba(4, 26, 56, 0.55)';
  ctx.beginPath(); ctx.moveTo(-s / 2, 0); ctx.lineTo(s / 2, 0); ctx.moveTo(0, -s / 2); ctx.lineTo(0, s / 2); ctx.stroke();
  ctx.restore();
}

function iconCanister(ctx, x, y, s, color = PALETTE.hero) {
  ctx.fillStyle = color;
  ctx.fillRect(x - s * 0.36, y - s * 0.42, s * 0.72, s * 0.9);
  ctx.fillRect(x - s * 0.16, y - s * 0.62, s * 0.32, s * 0.2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(x - s * 0.2, y - s * 0.22, s * 0.4, s * 0.3);
  ctx.fillStyle = '#B33A08';
  ctx.beginPath(); ctx.arc(x, y + s * 0.07, s * 0.11, 0, Math.PI * 2); ctx.fill();
}

function iconSun(ctx, x, y, s, color = PALETTE.gold) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * s * 0.52, y + Math.sin(a) * s * 0.52);
    ctx.lineTo(x + Math.cos(a) * s * 0.78, y + Math.sin(a) * s * 0.78);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, s * 0.36, 0, Math.PI * 2); ctx.fill();
}

function iconTarget(ctx, x, y, s, color = PALETTE.cyan) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, s * 0.34, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, s * 0.13, 0, Math.PI * 2); ctx.fill();
}

function iconGrid(ctx, x, y, s, color = PALETTE.gold) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  const o = s * 0.62;
  ctx.strokeRect(x - o, y - o, o, o);
  ctx.strokeRect(x + 1, y - o, o, o);
  ctx.strokeRect(x - o, y + 1, o, o);
  ctx.strokeRect(x + 1, y + 1, o, o);
}

function iconRadar(ctx, x, y, r, t) {
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 1.6;
  for (const rr of [r, r * 0.62, r * 0.26]) {
    ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
  }
  const a = t * 1.4 % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(127, 231, 255, 0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(x + Math.cos(a + 2.2) * r * 0.62, y + Math.sin(a + 2.2) * r * 0.62, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
}

// The ringed-planet mark of the DRIFTLINE logo.
function iconLogo(ctx, x, y, s) {
  const g = ctx.createRadialGradient(x - s * 0.2, y - s * 0.2, s * 0.1, x, y, s * 0.55);
  g.addColorStop(0, '#FFD98A');
  g.addColorStop(0.6, '#F5A623');
  g.addColorStop(1, '#C46A08');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, s * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.32);
  ctx.scale(1, 0.34);
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

// ---- background ------------------------------------------------------------
function drawNebula(ctx, state) {
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else {
    ctx.fillStyle = PALETTE.deep;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  // Depth over the backdrop (v4.1): the same layered banks the flight
  // view flies through — far haze, violet mid banks, dark near edges —
  // so the chart and the flight read as one painted place.
  puffs(ctx, 250, 110, 310, 11, ['rgba(64, 40, 140, 0.10)', 'rgba(40, 60, 160, 0.08)'], 7);
  puffs(ctx, 1050, 650, 350, 23, ['rgba(52, 30, 120, 0.10)', 'rgba(24, 40, 110, 0.09)'], 7);
  puffs(ctx, 905, 120, 270, 37, ['rgba(150, 60, 170, 0.09)', 'rgba(110, 50, 190, 0.08)', 'rgba(255, 166, 88, 0.045)'], 7);
  puffs(ctx, 55, 430, 300, 53, ['rgba(3, 6, 22, 0.15)', 'rgba(6, 8, 30, 0.12)'], 6);
  puffs(ctx, 1245, 320, 330, 67, ['rgba(3, 6, 22, 0.14)', 'rgba(8, 8, 34, 0.11)'], 6);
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
  // Vignette — indigo now, with the new nebula's atmosphere.
  const vg = ctx.createRadialGradient(640, 400, 320, 640, 400, 760);
  vg.addColorStop(0, 'rgba(13,5,40,0)');
  vg.addColorStop(1, 'rgba(13,5,40,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// ---- HUD: the light chip row ---------------------------------------------------
// Cio, 6 Dec: the banner is not what wins — the scene is. The heavy top bar
// (a full-width slab carrying the logo block) and the gold mechanic banner
// under it are gone from the chart and the surface alike. What remains is
// ONE slim row of translucent glass chips floating over the scene, in the
// flight view's own language: the key numbers only — SCIENCE, FUEL, DAY,
// SCORE, THE ATLAS — and one small MENU key at the right edge. No bar rides
// the top of the frame any more; the painting breathes behind the chips.
export function drawHud(ctx, state) {
  const py = 10, ph = 36;
  const mid = py + ph / 2 + 5; // the one line of text each chip carries
  // SCIENCE — the crystal count.
  let px = 12;
  chip(ctx, px, py, 148, ph);
  text(ctx, 'SCIENCE', px + 14, mid, SANS(10), PALETTE.road);
  text(ctx, `${state.science}`, px + 134, mid, SANS(15), PALETTE.cream, 'right');
  // FUEL — the percentage, and a slim bar that carries it.
  px = 168;
  chip(ctx, px, py, 196, ph);
  const frac = Math.max(0, state.fuel / state.fuelCap);
  text(ctx, 'FUEL', px + 14, mid, SANS(10), PALETTE.road);
  // The bar as an instrument (owner's icon pass, 6 Dec): nine shaded
  // segments in a dark groove, lit by the same fraction the flat bar
  // filled — same rect, same colour verdicts, more craft.
  ctx.fillStyle = '#041A38';
  ctx.fillRect(px + 58, py + 15, 76, 6);
  const segBase = frac < 0.2 ? ['#FF9A8A', PALETTE.red, '#A82318'] : frac < 0.45 ? ['#FFE066', PALETTE.gold, '#9A7410'] : ['#B6F29A', PALETTE.green, '#3E7D24'];
  const segN = 9; const segGap = 1.5;
  const segW = (76 - segGap * (segN - 1)) / segN;
  const segLit = Math.round(frac * segN);
  for (let i = 0; i < segLit; i += 1) {
    const seg = ctx.createLinearGradient(0, py + 15, 0, py + 21);
    seg.addColorStop(0, segBase[0]);
    seg.addColorStop(0.45, segBase[1]);
    seg.addColorStop(1, segBase[2]);
    ctx.fillStyle = seg;
    ctx.fillRect(px + 58 + i * (segW + segGap), py + 15.5, segW, 5);
  }
  ctx.strokeStyle = PALETTE.glassSoft;
  ctx.strokeRect(px + 58.5, py + 15.5, 75, 5);
  text(ctx, `${Math.floor(frac * 100)}%`, px + 182, mid, SANS(15), frac < 0.2 ? PALETTE.red : PALETTE.cream, 'right');
  // DAY — the count against the limit.
  px = 372;
  chip(ctx, px, py, 128, ph);
  text(ctx, 'DAY', px + 14, mid, SANS(10), PALETTE.road);
  text(ctx, `${state.day} / ${ECON.dayLimit}`, px + 114, mid, SANS(15), state.day > ECON.dayLimit - 7 ? PALETTE.red : PALETTE.cream, 'right');
  // SCORE — the survey's running grade, in points.
  px = 508;
  chip(ctx, px, py, 140, ph);
  text(ctx, 'SCORE', px + 14, mid, SANS(10), PALETTE.road);
  text(ctx, `${finalScore(state)}`, px + 126, mid, SANS(15), PALETTE.cream, 'right');
  // ATLAS — the collection, counted; the chip itself opens the matrix.
  px = 656;
  chip(ctx, px, py, 196, ph, PALETTE.gold);
  text(ctx, 'THE ATLAS', px + 14, mid, SANS(10), PALETTE.road);
  text(ctx, `${kindsMet(state)} / ${TOTAL_KINDS} MET`, px + 182, mid, SANS(13), PALETTE.gold, 'right');
  reg(state, 'atlas', px, py, 196, ph);
  // MENU — one small key at the right edge.
  button(ctx, state, 'menu', 1192, py, 76, ph, 'MENU', { small: true });
}

// ---- the storm ---------------------------------------------------------------
// The front drawn as weather, not a line: a drowned dark west, a roiling wall
// of cloud at the front itself, rain streaks inside the taken ground, and the
// whole chart's light shifting as the storm closes in (v-next).
function drawStorm(ctx, state) {
  const fxTop = frontXAt(state.sector, state.day, WORLD.y);
  const fxBot = frontXAt(state.sector, state.day, WORLD.y + WORLD.h);
  const fxMax = Math.max(fxTop, fxBot);
  if (fxMax < WORLD.x - 90) return; // still off the chart: only the HUD knows
  // Drowned ground west of the front.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(WORLD.x, WORLD.y);
  for (let y = WORLD.y; y <= WORLD.y + WORLD.h; y += 24) ctx.lineTo(frontXAt(state.sector, state.day, y), y);
  ctx.lineTo(WORLD.x, WORLD.y + WORLD.h);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(10, 6, 26, 0.52)';
  ctx.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  // Rain streaks in the taken ground.
  ctx.strokeStyle = 'rgba(160, 120, 220, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 30; i += 1) {
    const rx = WORLD.x + ((i * 89.3 + state.time * 130) % Math.max(40, fxMax - WORLD.x));
    const ry = WORLD.y + ((i * 61.7 + state.time * 210) % WORLD.h);
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 18); ctx.stroke();
  }
  ctx.restore();
  // The roiling wall itself: layered storm-cloud arcs riding the front —
  // varied sizes and a lit shoulder on each puff, so it reads as weather,
  // not a slab.
  for (let y = WORLD.y - 10; y < WORLD.y + WORLD.h + 10; y += 30) {
    const fx = frontXAt(state.sector, state.day, y);
    if (fx < WORLD.x - 70) continue;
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
  for (let y = WORLD.y; y <= WORLD.y + WORLD.h; y += 16) {
    const fx = frontXAt(state.sector, state.day, y);
    if (y === WORLD.y) ctx.moveTo(fx, y); else ctx.lineTo(fx, y);
  }
  ctx.stroke();
  ctx.restore();
  // The light changes as it closes: a cold wash over the whole chart.
  const cover = Math.max(0, Math.min(1, (fxMax - WORLD.x) / WORLD.w));
  if (cover > 0) {
    const tint = ctx.createLinearGradient(WORLD.x, 0, WORLD.x + WORLD.w, 0);
    tint.addColorStop(0, `rgba(60, 20, 80, ${0.30 * cover + 0.08})`);
    tint.addColorStop(1, 'rgba(60, 20, 80, 0)');
    ctx.fillStyle = tint;
    ctx.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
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
  // Nebula clouds: soft indigo, violet and magenta depths with electric-blue
  // light, running all the way to the chart's edges — the new nebula's
  // atmosphere (Cio's reference colours), so the panorama never feels boxed.
  const clouds = [
    [0.30, 0.30, 340, 'rgba(122, 60, 200, 0.20)'],
    [0.72, 0.62, 390, 'rgba(170, 40, 150, 0.18)'],
    [0.55, 0.16, 260, 'rgba(40, 140, 255, 0.18)'],
    [0.16, 0.78, 300, 'rgba(200, 90, 40, 0.10)'],
    [0.03, 0.48, 300, 'rgba(110, 50, 210, 0.16)'],
    [0.97, 0.38, 310, 'rgba(50, 40, 200, 0.15)'],
  ];
  clouds.forEach(([fx, fy, r, c], ci) => {
    // Seeded puff clusters (v4.1), as in the flight view: painted edges.
    puffs(ctx, WORLD.x + fx * WORLD.w, WORLD.y + fy * WORLD.h, r, 100 + ci * 17, [c, c], 5);
  });
  // A second, deeper starfield inside the chart, plus a few bright sparkles.
  for (let i = 0; i < 80; i += 1) {
    const sx = WORLD.x + ((i * 211.3) % WORLD.w);
    const sy = WORLD.y + ((i * 97.7) % WORLD.h);
    const tw = 0.3 + 0.35 * Math.sin(state.time * 1.3 + i * 2.3);
    ctx.globalAlpha = Math.max(0.08, tw);
    ctx.fillStyle = i % 9 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, i % 13 === 0 ? 2.2 : 1.3, i % 13 === 0 ? 2.2 : 1.3);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i += 1) {
    const sx = WORLD.x + ((i * 331.7 + 90) % WORLD.w);
    const sy = WORLD.y + ((i * 149.3 + 60) % WORLD.h);
    const s = 5 + 2.5 * Math.sin(state.time * 2 + i * 1.9);
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx - s, sy); ctx.lineTo(sx + s, sy);
    ctx.moveTo(sx, sy - s); ctx.lineTo(sx, sy + s);
    ctx.stroke();
  }
  // Far silhouettes: small distant worlds and moons hanging at the edges of
  // the field — depth the eye reads as distance, so the sector feels wide.
  const farWorlds = [
    [0.055, 0.16, 17, false], [0.44, 0.07, 11, false], [0.85, 0.84, 21, false],
    [0.965, 0.15, 13, true], [0.60, 0.92, 12, false], [0.035, 0.68, 12, false],
  ];
  for (const [fx, fy, r, ringed] of farWorlds) {
    const wx = WORLD.x + fx * WORLD.w;
    const wy = WORLD.y + fy * WORLD.h;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#0A1430';
    ctx.beginPath(); ctx.arc(wx, wy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140, 200, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(wx, wy, r, Math.PI * 1.05, Math.PI * 1.62); ctx.stroke();
    if (ringed) {
      ctx.translate(wx, wy);
      ctx.scale(1, 0.34);
      ctx.strokeStyle = 'rgba(245, 198, 29, 0.4)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  // The sun: a burning limb anchored to the chart's south-west corner, its
  // light breathing slowly. The storm, when it comes, eats this too.
  const sunX = WORLD.x - 36;
  const sunY = WORLD.y + WORLD.h + 52;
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
  // The banded giant, high in the west — clear of the floating rail.
  ctx.save();
  ctx.globalAlpha = 0.5;
  drawSprite(ctx, 'terran', WORLD.x + WORLD.w * 0.30, WORLD.y + 116, 330, 0);
  ctx.restore();
  // The ringed giant, high in the east: rings behind, planet, rings in front.
  const rgX = WORLD.x + WORLD.w * 0.72;
  const rgY = WORLD.y + 118;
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

// ---- the panorama field (v4.9) -------------------------------------------------
// The whole universe as one painting (Cio's word, 7 Dec: "buatkan satu
// screenshot yang menampilkan semua alam semestanya atau chart nya dengan
// tampilan painted technique nya"): when a staged frame asks for the
// panorama, the chart fits the entire sector between the rails, and the
// field itself is finished as a painting — the ten zones laid down as
// tinted countries with their names written on the land, pigment banks
// across the whole sky in the vista's own hand, and the one sun's grade
// over all of it, warm in the west and falling to indigo in the east, the
// same light the surface breathes. Geography and decoration only: no
// mechanic reads from this — the sites, their prices and every chart
// instrument ride on top unchanged.
const ZONE_TINTS = [
  'rgba(255, 176, 84, 0.055)', 'rgba(150, 90, 220, 0.055)', 'rgba(240, 220, 170, 0.050)',
  'rgba(90, 190, 140, 0.050)', 'rgba(245, 198, 29, 0.060)',
  'rgba(70, 130, 200, 0.055)', 'rgba(60, 90, 190, 0.060)', 'rgba(220, 110, 60, 0.055)',
  'rgba(170, 200, 230, 0.050)', 'rgba(255, 140, 90, 0.050)',
];
function drawPanoramaField(ctx, state) {
  const s = state.panorama.s;
  const cw = WORLD.w / 5, ch = WORLD.h / 2;
  // The ten countries, tinted, their names written on the land.
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const zx = WORLD.x + col * cw, zy = WORLD.y + row * ch;
      ctx.fillStyle = ZONE_TINTS[row * 5 + col];
      ctx.fillRect(zx, zy, cw, ch);
      text(ctx, ZONES[row * 5 + col].name, zx + cw / 2, zy + 92, SANS(Math.round(10.5 / s)), 'rgba(217, 242, 251, 0.42)', 'center');
    }
  }
  ctx.strokeStyle = 'rgba(217, 242, 251, 0.07)';
  ctx.lineWidth = 1 / s;
  for (let col = 1; col < 5; col += 1) {
    ctx.beginPath(); ctx.moveTo(WORLD.x + col * cw, WORLD.y); ctx.lineTo(WORLD.x + col * cw, WORLD.y + WORLD.h); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(WORLD.x, WORLD.y + ch); ctx.lineTo(WORLD.x + WORLD.w, WORLD.y + ch); ctx.stroke();
  // Pigment banks across the whole sky — the vista's hand, sector-wide.
  puffs(ctx, WORLD.x + WORLD.w * 0.22, WORLD.y + WORLD.h * 0.30, 620, 311, ['rgba(122, 60, 200, 0.13)', 'rgba(64, 40, 140, 0.11)'], 7);
  puffs(ctx, WORLD.x + WORLD.w * 0.58, WORLD.y + WORLD.h * 0.72, 700, 337, ['rgba(170, 40, 150, 0.11)', 'rgba(52, 30, 120, 0.11)'], 7);
  puffs(ctx, WORLD.x + WORLD.w * 0.84, WORLD.y + WORLD.h * 0.22, 540, 359, ['rgba(40, 140, 255, 0.11)', 'rgba(110, 50, 190, 0.09)'], 6);
  puffs(ctx, WORLD.x + WORLD.w * 0.40, WORLD.y + WORLD.h * 0.88, 560, 383, ['rgba(200, 90, 40, 0.08)', 'rgba(24, 40, 110, 0.10)'], 6);
  // The one sun's grade over the whole sector: warm at the sun's side,
  // indigo where the light gives out — one light for the whole map.
  const grade = ctx.createLinearGradient(WORLD.x, 0, WORLD.x + WORLD.w, 0);
  grade.addColorStop(0, 'rgba(255, 150, 50, 0.10)');
  grade.addColorStop(0.45, 'rgba(255, 150, 50, 0)');
  grade.addColorStop(0.78, 'rgba(16, 6, 44, 0.08)');
  grade.addColorStop(1, 'rgba(16, 6, 44, 0.17)');
  ctx.fillStyle = grade;
  ctx.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h);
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

// ---- furniture occlusion -----------------------------------------------------
// The chart's world layer is drawn first; the furniture — the sector banner,
// the two rails, the wind chip, the discovery card while it is up — is laid
// over it after.
// A site whose disc, rings or labels reach under that furniture used to leak
// out sliced by it: a planet's cap above the banner with its name in the open
// below, a label's tail past a rail (owner, 6 Dec: "masih ada tempelan").
// The rule now: a site the furniture touches is not drawn at all — wholly
// behind the panel, never a sticker sliced by it. The chart's own window
// edge still clips the world, as any map window does; that is the view.
function bannerRect() {
  return { x: CHART.x + CHART.w / 2 - 174, y: CHART.y + 2, w: 348, h: 54 };
}
function cardRect(state) {
  if (state && state.orbital) {
    // v4.13: on the orbital chart the discovery card rides small in the
    // field's south-east corner — the same card on a third of the
    // ground, so the system, not the furniture, holds the frame.
    return { x: VIEW.width - 316, y: CHART.y + CHART.h - 116, w: 308, h: 108 };
  }
  const w = 470, h = 158;
  return { x: (VIEW.width - w) / 2 - 5, y: VIEW.height - SHOP.h - h - 28, w: w + 10, h: h + 20 };
}
// The wind instrument's chip (v4.4): seated in the chart's bottom-left
// corner, clear of the rail — furniture like the banner and the rails,
// so worlds, callouts and price tags keep clear of it too. On the
// orbital chart (v4.12) the slimmer rail lets it ride further west;
// with the rails gone (v4.13) it takes the corner itself.
function windChipRect(state) {
  return { x: CHART.x + (state && state.orbital ? 12 : 204), y: CHART.y + CHART.h - 56, w: 104, h: 46 };
}
// The orbital chart's own furniture: the home star's seat at the field's
// heart — her disc and her name plate kept as two rects, so a world may
// ride the halo between them — and (v4.13) the counts strip under the
// sector banner, one slim line of glass where the SECTOR OVERVIEW panel
// used to stand at the field's edge. Worlds, plates and callouts keep
// clear of them as they do of the banner.
function orbStripRect() { return { x: ORB.cx - 350, y: CHART.y + 58, w: 700, h: 20 }; }
function starRect() { return { x: ORB.cx - 74, y: ORB.cy - 74, w: 148, h: 148 }; }
function corePlateRect() { return { x: ORB.cx - 156, y: ORB.cy + 85, w: 312, h: 54 }; }
function furnitureRects(state) {
  if (state.orbital) {
    // v4.13: no rails, no legend, no overview panel on this frame —
    // what still claims ground is the banner, the counts strip under
    // it, the wind chip, the home star and her plate, the name plates
    // the field itself seated, and the discovery card while it is up.
    const rects = [bannerRect(), orbStripRect(), windChipRect(state), starRect(), corePlateRect()];
    if (state.__orbPlates) rects.push(...state.__orbPlates);
    if (state.card) rects.push(cardRect(state));
    return rects;
  }
  const rects = [
    bannerRect(),
    windChipRect(state),
    { x: LEFT.x, y: LEFT.y, w: LEFT.w, h: LEFT.h },
    { x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: RIGHT.h },
  ];
  if (state.card) rects.push(cardRect());
  return rects;
}
function rectsHit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

/** The screen bounds of everything a site draws: disc, rings, badges, labels. */
function siteScreenBounds(ctx, state, site) {
  const [sx, sy] = worldToScreen(state, site.x, site.y);
  ctx.font = SANS(10);
  let hw = Math.max(site.radius + 14, ctx.measureText(site.name).width / 2 + 5);
  if (site.type === 'cradle') {
    ctx.font = SANS(9);
    hw = Math.max(hw, site.radius + 30, ctx.measureText('— THE GATE —').width / 2 + 5);
  }
  const top = sy - site.radius - 16;
  const bottom = sy + site.radius + 33;
  return { x: sx - hw, y: top, w: hw * 2, h: bottom - top };
}
function siteOccluded(ctx, state, site) {
  const b = siteScreenBounds(ctx, state, site);
  return furnitureRects(state).some((r) => rectsHit(b, r));
}

// The ring labels ride ON TOP of the painted worlds (drawn after the sites):
// a price tag the planets cannot swallow, chipped in dark navy on the arc.
function drawRingLabels(ctx, state) {
  const sector = state.sector;
  if (!sector.origin || !sector.rings) return;
  // The rails' inner margin: on the orbital chart the rails are gone
  // (v4.13), so a ring tag may ride nearly to the chart's own edge.
  const railM = state.orbital ? 24 : 212;
  const o = sector.origin;
  for (const ring of sector.rings) {
    const label = `RING ${ring.n} · PAYS ×${ring.mult}`;
    let placed = false;
    for (const a of [-0.15, -0.3, -0.45, -0.6, -0.8, -1.0, 0.05]) {
      const [lx, ly] = worldToScreen(state, o.x + Math.cos(a) * ring.r, o.y + Math.sin(a) * ring.r);
      if (lx > CHART.x + railM && lx < CHART.x + CHART.w - railM && ly > CHART.y + 16 && ly < CHART.y + CHART.h - 8) {
        ctx.font = SANS(9);
        const twd = ctx.measureText(label).width + 12;
        // The chip must sit clear of the furniture too — a price tag the
        // banner or the card slices is the same sticker defect.
        if (furnitureRects(state).some((r) => rectsHit({ x: lx - twd / 2, y: ly - 9, w: twd, h: 13 }, r))) continue;
        labelGlass(ctx, lx - twd / 2, ly - 9, twd, 13, 'rgba(245, 198, 29, 0.4)');
        text(ctx, label, lx, ly + 1, SANS(9), 'rgba(245, 198, 29, 0.9)', 'center');
        placed = true;
        break;
      }
    }
    if (!placed && state.orbital) {
      // The orbital chart (v4.10): the inner rings' tags find no open
      // arc at the origin's bearings — walk the ring's own ellipse
      // until the chip sits clear of every plate and panel.
      ctx.font = SANS(9);
      const twd = ctx.measureText(label).width + 12;
      const rb = ORB.bands[ring.n - 1][1];
      for (let a = -Math.PI; a < Math.PI && !placed; a += 0.08) {
        const lx = ORB.cx + Math.cos(a) * rb;
        const ly = ORB.cy + Math.sin(a) * rb * ORB.squash;
        if (lx < CHART.x + railM || lx > CHART.x + CHART.w - railM || ly < CHART.y + 16 || ly > CHART.y + CHART.h - 8) continue;
        if (furnitureRects(state).some((r) => rectsHit({ x: lx - twd / 2, y: ly - 9, w: twd, h: 13 }, r))) continue;
        labelGlass(ctx, lx - twd / 2, ly - 9, twd, 13, 'rgba(245, 198, 29, 0.4)');
        text(ctx, label, lx, ly + 1, SANS(9), 'rgba(245, 198, 29, 0.9)', 'center');
        placed = true;
      }
    }
    if (!placed && ring.n === 4) {
      const cradle = sector.sites.find((s) => s.type === 'cradle');
      if (cradle) {
        const [cx2, cy2] = worldToScreen(state, cradle.x, cradle.y - cradle.radius - 16);
        // The fallback wears the same glass as a placed tag (v4.4): a
        // price is never bare text on the nebula.
        ctx.font = SANS(9);
        const twd = ctx.measureText(label).width + 12;
        labelGlass(ctx, cx2 - twd / 2, cy2 - 9, twd, 13, 'rgba(245, 198, 29, 0.4)');
        text(ctx, label, cx2, cy2 + 1, SANS(9), 'rgba(245, 198, 29, 0.9)', 'center');
      }
    }
  }
}

function drawChart(ctx, state) {
  const cam = state.camera || { x: WORLD.x, y: WORLD.y };
  const pano = state.panorama || null;
  const orb = state.orbital || null;
  ctx.save();
  ctx.beginPath();
  ctx.rect(CHART.x, CHART.y, CHART.w, CHART.h);
  // v4.14: the orbital field is NOT clipped to the chart rect — its sky
  // must run to the frame's own edges, or the chart reads as a pasted
  // poster. Everything the orbital branch draws is seated inside the
  // frame by construction; the world-space chart keeps its clip.
  if (!orb) ctx.clip();
  // ---- world space: everything below is drawn in world coordinates under
  // the camera transform, so the sector pans beneath the fixed chart frame.
  // A staged panorama (v4.9) trades the camera for the whole-sector fit:
  // the same world, the same drawing, one scale that holds all of it.
  // A staged orbital chart (v4.10) leaves world space entirely: its field
  // is drawn in screen space by drawOrbitalField, and the screen-space
  // furniture below — wind chip, callouts, ring tags, the banner — is
  // shared, reading positions through worldToScreen's orbital branch.
  if (orb) {
    drawOrbitalField(ctx, state);
  } else {
  ctx.save();
  if (pano) {
    ctx.translate(pano.ox, pano.oy);
    ctx.scale(pano.s, pano.s);
  } else {
    ctx.translate(CHART.x - cam.x, CHART.y - cam.y);
  }
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, WORLD.x, WORLD.y, WORLD.w, WORLD.h);
  else { ctx.fillStyle = PALETTE.deep; ctx.fillRect(WORLD.x, WORLD.y, WORLD.w, WORLD.h); }

  drawVista(ctx, state);
  if (pano) drawPanoramaField(ctx, state);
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
    const mx = WORLD.x + ((i * 197.3 + state.time * (4 + (i % 5))) % WORLD.w);
    const my = WORLD.y + ((i * 131.7 + Math.sin(state.time * 0.4 + i) * 9) % WORLD.h);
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
    const ax = WORLD.x + ((i * 331.7 + state.time * sp) % (WORLD.w + 60)) - 30;
    const ay = WORLD.y + ((i * 173.3) % WORLD.h) + Math.sin(state.time * 0.3 + i * 2.1) * 12;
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
    if (distKm > 130 && !pano) {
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
    // Furniture occlusion (v4.3): a site the banner, a rail or the card
    // touches is not drawn at all — wholly behind the furniture, never
    // sliced by it. Its click target goes with it: no clicking through
    // a panel at a world the panel covers. The panorama (v4.9) is the
    // one exception, by the owner's word: the whole universe in one
    // frame — the world is fitted between the rails, and every site is
    // drawn, the glass furniture riding over the atlas as it does over
    // any chart table.
    if (!pano && siteOccluded(ctx, state, site)) continue;
    if (site.swallowed) {
      // The storm has it: a dark drowned silhouette under the weather.
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawSprite(ctx, siteSpriteKey(site), site.x, site.y, site.radius * 2.1, 0);
      ctx.restore();
      ctx.fillStyle = 'rgba(4, 10, 24, 0.45)';
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius * 1.05, 0, Math.PI * 2); ctx.fill();
      if (!pano) text(ctx, site.name, site.x, site.y + site.radius + 14, SANS(10), 'rgba(100,134,172,0.7)', 'center');
      continue;
    }
    const selected = state.selected === site.id;
    // THE GATE: the Cradle wears its portal — a pulsing blue energy halo and
    // two counter-rotating dashed rings around the painted gate station, so
    // the objective reads as a gate from across the whole sector.
    if (site.type === 'cradle') {
      const pulse = 0.75 + 0.25 * Math.sin(state.time * 2.2);
      const hg = ctx.createRadialGradient(site.x, site.y, site.radius * 0.5, site.x, site.y, site.radius * 2.7);
      hg.addColorStop(0, `rgba(40, 150, 255, ${0.42 * pulse})`);
      hg.addColorStop(0.6, `rgba(30, 110, 255, ${0.16 * pulse})`);
      hg.addColorStop(1, 'rgba(30, 110, 255, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius * 2.7, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.strokeStyle = 'rgba(80, 190, 255, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([16, 11]);
      ctx.lineDashOffset = -state.time * 34;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius + 17, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 198, 29, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 13]);
      ctx.lineDashOffset = state.time * 22;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius + 26, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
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
      seatShadow(ctx, site.x, site.y, site.radius * 1.04);
      drawSprite(ctx, siteSpriteKey(site), site.x, site.y, site.radius * 2.1, rot);
      // The one sun over the chart's worlds too (v4.1): the terminator
      // stays fixed while the world turns beneath it, as light does.
      // At panorama scale (v4.9) the terminator would drown a 25-pixel
      // world in its own night — the little worlds keep their whole
      // painted faces, and the field's one-sun grade does the lighting.
      if (!pano) seatShade(ctx, site.x, site.y, site.radius * 1.02);
    } else {
      // Unscanned: a painted world veiled in shadow and nebula mist.
      drawVeiled(ctx, site, site.x, site.y, site.radius);
    }
    // Name label under every site (the panorama writes its own, below).
    if (!pano) {
      text(ctx, site.name, site.x, site.y + site.radius + 14, SANS(10), site.scanned ? PALETTE.cream : PALETTE.road, 'center');
      if (site.type === 'cradle') {
        // The gate's own tag under its name: the objective, named as a gate.
        text(ctx, '— THE GATE —', site.x, site.y + site.radius + 28, SANS(9), PALETTE.cyan, 'center');
      }
    }
    if (site.landed) {
      ctx.fillStyle = PALETTE.green;
      ctx.beginPath(); ctx.arc(site.x + site.radius - 4, site.y - site.radius + 4, 6, 0, Math.PI * 2); ctx.fill();
      text(ctx, '✓', site.x + site.radius - 4, site.y - site.radius + 8, SANS(9), '#041A38', 'center');
    }
    // The day's local hazard rides the world as a badge: red while it
    // bites, and a worked world carries its seep under its name.
    const hzBadge = hazardActive(state, site);
    if (hzBadge) {
      ctx.fillStyle = '#B03024';
      ctx.beginPath(); ctx.arc(site.x - site.radius + 4, site.y - site.radius + 4, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#FFD9D4';
      ctx.lineWidth = 1;
      ctx.stroke();
      text(ctx, '!', site.x - site.radius + 4, site.y - site.radius + 7.5, SANS(9), '#FFFFFF', 'center');
    }
    if (!pano && site.type !== 'cradle' && siteWorked(state, site)) {
      const rate = ladeRateFor(state, site);
      if (rate > 0) text(ctx, `WORKED +${rate}/DAY`, site.x, site.y + site.radius + 27, SANS(8), PALETTE.green, 'center');
    }
    const [regX, regY] = worldToScreen(state, site.x - site.radius - 8, site.y - site.radius - 8);
    reg(state, 'site', regX, regY, (site.radius + 8) * 2, (site.radius + 8) * 2, { siteId: site.id });
  }

  // Panorama site labels (v4.9): at atlas scale a name under every one
  // of the 144 worlds would be noise — the names that carry the story
  // are written in screen-sized letters over their worlds instead: the
  // selected, the landed (with their ✓), and THE GATE with its tag.
  if (pano) {
    const fs = Math.round(9.5 / pano.s);
    for (const site of state.sector.sites) {
      if (site.swallowed) continue;
      const isSel = state.selected === site.id;
      if (!isSel && !site.landed && site.type !== 'cradle') continue;
      const ly = site.y + site.radius + 13 / pano.s;
      text(ctx, site.landed && site.type !== 'cradle' ? `${site.name} ✓` : site.name, site.x, ly, SANS(fs),
        isSel || site.type === 'cradle' ? PALETTE.gold : PALETTE.cream, 'center');
      if (site.type === 'cradle') {
        text(ctx, '— THE GATE —', site.x, ly + 12 / pano.s, SANS(Math.round(8.5 / pano.s)), PALETTE.cyan, 'center');
      }
    }
  }

  // Scan rings that answer.
  for (const ring of state.scanRings) {
    ctx.strokeStyle = `rgba(18, 181, 229, ${ring.a})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
  }
  // Staged frames keep one answered scan ring glowing on the selected site.
  // The ring obeys the same furniture rule as its site: if the furniture
  // covers where it would ride, it is not drawn.
  if (state.shotRing) {
    const [rgx, rgy] = worldToScreen(state, state.shotRing.x, state.shotRing.y);
    const rr = state.shotRing.r + 42;
    const ringClear = !furnitureRects(state).some((r) => rectsHit({ x: rgx - rr, y: rgy - rr, w: rr * 2, h: rr * 2 }, r));
    if (ringClear) {
      const pulse = 8 + Math.sin(state.time * 2.5) * 4;
      ctx.strokeStyle = 'rgba(18, 181, 229, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(state.shotRing.x, state.shotRing.y, state.shotRing.r + 26 + pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 242, 251, 0.5)';
      ctx.beginPath(); ctx.arc(state.shotRing.x, state.shotRing.y, state.shotRing.r + 14 + pulse, 0, Math.PI * 2); ctx.stroke();
    }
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
      const sx = cam.x + ((i * 173.3 + state.time * 620) % CHART.w);
      const sy = cam.y + ((i * 97.7) % CHART.h);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(a) * 34, sy - Math.sin(a) * 34);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The Kestrel, 30% larger (v-next), with its thrust plume and engine light.
  const ship = state.ship;
  // The ship obeys the furniture rule too: docked at a world the banner
  // covers, she waits behind it whole rather than leaking out sliced.
  const [shipSx, shipSy] = worldToScreen(state, ship.x, ship.y);
  const shipHalf = SHIP_DRAW / 2 + 6;
  const shipOccluded = !pano && furnitureRects(state).some((r) => rectsHit(
    { x: shipSx - shipHalf, y: shipSy - shipHalf, w: shipHalf * 2, h: shipHalf * 2 }, r));
  if (state.plume > 0 && !shipOccluded) {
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
  if (!shipOccluded) drawSprite(ctx, 'kestrel', ship.x, ship.y, SHIP_DRAW, ship.angle);

  drawStorm(ctx, state);

  ctx.restore(); // ---- back to screen space; the clip still holds ----
  }

  // The wind instrument (v4.4): the direction arrow and its name ride
  // inside a glass chip seated in the chart's bottom-left corner — an
  // instrument of the interface, not a bare sticker on the nebula. The
  // arrow keeps the sector wind's own angle, word for word.
  const wc = windChipRect(state);
  labelGlass(ctx, wc.x, wc.y, wc.w, wc.h, PALETTE.gold);
  text(ctx, 'WIND', wc.x + wc.w / 2, wc.y + 15, SANS(8), PALETTE.gold, 'center');
  const wa = state.sector.wind.angle;
  ctx.save();
  ctx.translate(wc.x + wc.w / 2, wc.y + 31);
  ctx.rotate(wa);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(17, 0); ctx.moveTo(9, -8); ctx.lineTo(18, 0); ctx.lineTo(9, 8); ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Callout cards on the 3 nearest sites — staggered so they never overlap.
  const ship = state.ship;
  const near = state.sector.sites
    .filter((s) => s.id !== state.selected && !s.swallowed)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  const placed = [];
  for (const { s } of near) {
    const [sx, sy] = worldToScreen(state, s.x, s.y);
    // A world beyond the current view gets the edge arrow, not a callout.
    if (sx < CHART.x - 30 || sx > CHART.x + CHART.w + 30 || sy < CHART.y - 30 || sy > CHART.y + CHART.h + 30) continue;
    const cw = 168;
    const sr = pano ? s.radius * pano.s : orb ? orbSiteR(state, s) : s.radius; // the disc's screen radius
    // v4.13: on the orbital chart there are no rails to clear — a
    // callout may ride to within a breath of the chart's edge.
    const cm = orb ? 12 : 202;
    let cx = Math.min(Math.max(sx - cw / 2, CHART.x + cm), CHART.x + CHART.w - cw - cm);
    let cy = sy - sr - 58;
    if (cy < CHART.y + 4) cy = sy + sr + 8;
    const overlaps = () => placed.some((r) => cx < r.x + r.w && cx + cw > r.x && cy < r.y + r.h && cy + 50 > r.y);
    // A callout is furniture too, and sits under the banner and the card:
    // a card they slice is the same defect. Try the staggered spots in
    // order; a callout with no clean spot is not drawn.
    // On the orbital chart a world's own name plate does not block its
    // callout (v4.10): the plate takes the world's side, the callout its
    // sky or its ground, and the two ride together as they did on the atlas.
    // v4.11: with ten plates standing, the callout first tries every seat
    // that leaves its own plate clear too, and only falls back to riding
    // over the plate when no other seat is clean.
    const hitsFurniture = (ownExempt) => furnitureRects(state)
      .some((r) => !(ownExempt && orb && r.siteId === s.id) && rectsHit({ x: cx, y: cy, w: cw, h: 50 }, r));
    const trySeats = (ownExempt) => {
      const blocked = () => overlaps() || hitsFurniture(ownExempt);
      cy = sy - sr - 58;
      if (cy < CHART.y + 4) cy = sy + sr + 8;
      if (blocked()) cy = sy + sr + 8;
      if (blocked()) cy = Math.min(sy - sr - 58 + 56, CHART.y + CHART.h - 54);
      if (blocked() && (pano || orb)) cy = sy + sr + 64; // the wide field has room below its worlds
      if (blocked() && (pano || orb)) cy = sy - sr - 114; // or above, clear of the banner
      return !blocked();
    };
    if (!trySeats(false) && !trySeats(true)) continue;
    placed.push({ x: cx, y: cy, w: cw, h: 50 });
    labelGlass(ctx, cx, cy, cw, 50, PALETTE.gold);
    ctx.font = SANS(10);
    let title = `${s.name} — ${s.label}`;
    while (ctx.measureText(title).width > cw - 16 && title.length > 4) title = title.slice(0, -4) + '…';
    text(ctx, title, cx + 8, cy + 15, SANS(10), PALETTE.cream);
    const val = s.scanned ? `VALUE ${s.value * (s.mult || 1)} · RING ${s.ring} ×${s.mult || 1}` : 'UNSCANNED — SCAN TO REVEAL';
    text(ctx, val, cx + 8, cy + 30, SANS(9), s.scanned ? PALETTE.pale : PALETTE.road);
    const hz = hazardActive(state, s);
    text(ctx, `DOCK ${jumpCostFor(state, ship, s)} FUEL${hz ? ` · ⚠ ${hz.short} ${GRADE_ROMAN[hz.grade - 1]}` : ''}`, cx + 8, cy + 44, SANS(9), hz ? PALETTE.red : PALETTE.gold);
  }

  // Ring price labels last of all in the chart: nothing covers the prices.
  drawRingLabels(ctx, state);

  // Edge arrows for the objectives the camera cannot see right now.
  drawEdgeArrows(ctx, state);

  // The sector title rides on top of everything in the chart, on a chevron
  // banner plate (the reference frame's "CELESTIAL REACH" plate, in our own
  // words) — a title card over the scene, never buried under a world.
  const titleCy = CHART.y + 30;
  bannerPlate(ctx, CHART.x + CHART.w / 2, titleCy, 336, 44, PALETTE.cyan);
  text(ctx, 'SECTOR 7G', CHART.x + CHART.w / 2, titleCy + 3, FONT(17), PALETTE.gold, 'center');
  text(ctx, 'THE KESTREL SURVEY', CHART.x + CHART.w / 2, titleCy + 16, SANS(8), PALETTE.road, 'center');
}

// ---- the orbital chart (v4.10) -------------------------------------------------
// The sector as an orbital system (Cio's word, 7 Dec, over the reference
// chart): the worlds ride concentric rings around the home star — THE
// FIRST LIGHT, the Kestrel's anchor — each main world a painted planet
// with a name plate and one line of its own truth, the minor worlds as
// painted discs on their bands, and the Gate standing on the outer ring
// in its portal light. Angle and ring are the true geography's; only the
// radius is re-banded so the whole system fits one field (camera.js).
// Screen space throughout. v4.13 (Cio's word, 7 Dec: 'hapus aja banner
// kiri dan kanan, fokus ke cincin dan planetnya'): the rails are gone
// from this frame — no NAVIGATE list, no SELECTED SITE card, no legend,
// no overview panel. The field is the whole chart; the counts the
// overview carried ride as one slim strip under the sector banner, and
// the selected world's truth rides as one slim chip at its shoulder.
function orbMainSet(state) {
  const ship = state.ship;
  const set = new Set(state.sector.sites
    .filter((s) => !s.swallowed)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4)
    .map((e) => e.s.id));
  const cradle = state.sector.sites.find((s) => s.type === 'cradle');
  if (cradle) set.add(cradle.id);
  if (state.selected != null) set.add(state.selected);
  // v4.11: one named world for every country on the chart — each zone's
  // best, a scanned world before an unseen one, then by what it pays —
  // until ten plates stand. The v4.10 five keep their seats by the rules
  // above; the zone picks only ever add.
  const worth = (s) => s.value * (s.mult || 1);
  for (const z of ZONES) {
    if (set.size >= 10) break;
    const inZone = state.sector.sites
      .filter((s) => !s.swallowed && s.zone && s.zone.n === z.n && !set.has(s.id))
      .sort((a, b) => ((b.scanned ? 1 : 0) - (a.scanned ? 1 : 0)) || (worth(b) - worth(a)));
    if (inZone.length) set.add(inZone[0].id);
  }
  return set;
}

function orbSiteR(state, site) {
  if (state.__orbMain && state.__orbMain.has(site.id)) {
    // v4.13: with the rails gone the mains grow again — the named
    // worlds are the picture now, and they stand dominant on it.
    return site.type === 'cradle' ? 68 : 46 + (site.radius - 48) * 0.55;
  }
  // v4.11: a minor world keeps its own measure — the radius it was born
  // with (48–64 -> 9–12.5px) — and a scanned world stands a third larger
  // than a veiled one, so the small worlds read as planets, not pins.
  // v4.12: the widened field carries every measure up with it (48–64 ->
  // 10.5–14.5px), the scanned third again on top. v4.13: the rail-less
  // field carries them up once more (48–64 -> 12.5–16.9px).
  const r = 9.2 + (site.radius - 48) * 0.21;
  return site.scanned ? r * 1.3 : r;
}

/** The selected world's chip (v4.13): the seat the folded SELECTED SITE
 * card rides in — one slim glass at the chosen world's shoulder, below
 * it where the field allows, above it where it does not. */
function orbChipRect(state, site, p) {
  const R = orbSiteR(state, site);
  const w = 252, h = 40;
  const x = Math.max(CHART.x + 10, Math.min(CHART.x + CHART.w - 10 - w, p.x - w / 2));
  let y = p.y + R + 12;
  if (y + h > CHART.y + CHART.h - 6) y = p.y - R - 12 - h;
  return { x, y, w, h };
}

function drawOrbitalField(ctx, state) {
  // v4.14 (Cio's word, 7 Dec): no pasted poster. drawNebula has already
  // laid the one nebula over the whole frame; the field no longer
  // repaints it squeezed into the chart rect. Its own weather — pigment
  // banks, the sun's grade, stars, the storm's breath — is laid over
  // the FULL frame instead (the orbital field rides unclipped), dimmed
  // softly behind the HUD and the bottom bar so their words stay
  // sharp. One space, edge to edge, no seam anywhere.
  const F = { x: 0, y: 0, w: VIEW.width, h: VIEW.height };
  puffs(ctx, F.x + 150, F.y + 110, 300, 401, ['rgba(122, 60, 200, 0.13)', 'rgba(64, 40, 140, 0.11)'], 7);
  puffs(ctx, F.x + F.w - 140, F.y + F.h - 120, 320, 409, ['rgba(170, 40, 150, 0.11)', 'rgba(52, 30, 120, 0.11)'], 7);
  puffs(ctx, F.x + F.w - 170, F.y + 90, 250, 419, ['rgba(255, 120, 50, 0.10)', 'rgba(40, 140, 255, 0.10)'], 6);
  puffs(ctx, F.x + 190, F.y + F.h - 90, 260, 431, ['rgba(200, 90, 40, 0.08)', 'rgba(24, 40, 110, 0.10)'], 6);
  puffs(ctx, F.x + 26, F.y + 26, 190, 443, ['rgba(3, 6, 22, 0.16)', 'rgba(6, 8, 30, 0.12)'], 5);
  puffs(ctx, F.x + F.w - 26, F.y + F.h - 26, 200, 449, ['rgba(3, 6, 22, 0.15)', 'rgba(8, 8, 34, 0.11)'], 5);
  const grade = ctx.createLinearGradient(F.x, 0, F.x + F.w, 0);
  grade.addColorStop(0, 'rgba(255, 150, 50, 0.10)');
  grade.addColorStop(0.45, 'rgba(255, 150, 50, 0)');
  grade.addColorStop(0.78, 'rgba(16, 6, 44, 0.08)');
  grade.addColorStop(1, 'rgba(16, 6, 44, 0.17)');
  ctx.fillStyle = grade;
  ctx.fillRect(F.x, F.y, F.w, F.h);
  // Stars, seeded so the frame is stable from render to render.
  ctx.save();
  for (let i = 0; i < 80; i += 1) {
    const sx = F.x + hs(i * 1.37) * F.w;
    const sy = F.y + hs(i * 2.91) * F.h;
    ctx.globalAlpha = 0.25 + 0.35 * hs(i * 0.77);
    ctx.fillStyle = i % 7 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, i % 11 === 0 ? 2.4 : 1.4, i % 11 === 0 ? 2.4 : 1.4);
  }
  ctx.restore();
  // A soft dimming behind the HUD pills and the bottom bar — gradients
  // only, melting into the field long before the rings begin.
  const dim = (y, a0, a1) => {
    const g = ctx.createLinearGradient(0, y, 0, y + 132);
    g.addColorStop(0, `rgba(4, 6, 24, ${a0})`);
    g.addColorStop(1, `rgba(4, 6, 24, ${a1})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, y, F.w, 132);
  };
  dim(0, 0.40, 0);
  dim(F.h - 132, 0, 0.44);
  // The storm's mist on the west rim: the front stands at the sector's
  // edge (the bottom bar carries its words) — a violet breath against
  // the frame's left edge, its hard rim line gone with the poster.
  const sm = ctx.createLinearGradient(F.x, 0, F.x + 120, 0);
  sm.addColorStop(0, 'rgba(40, 20, 80, 0.42)');
  sm.addColorStop(1, 'rgba(40, 20, 80, 0)');
  ctx.fillStyle = sm;
  ctx.fillRect(F.x, F.y, 120, F.h);

  // Positions: every site on its ring, nudged along the ring until its
  // disc clears the furniture — wholly in the open, never sliced.
  state.__orbMain = orbMainSet(state);
  state.__orbChip = null;
  // v4.13: the furniture is a handful of pieces now, each with its
  // weight — the star, her plate and the discovery card are the last
  // ground a world may ever cover; the banner, the strip and the wind
  // chip yield a least-bad seat where a ring offers nothing cleaner.
  const keep = [
    [bannerRect(), 1], [orbStripRect(), 1], [windChipRect(state), 1],
    [starRect(), 100], [corePlateRect(), 100],
  ];
  if (state.card) keep.push([cardRect(state), 100]);
  const pos = new Map();
  const origin = state.sector.origin;
  const seat = (site, extra) => {
    let a = Math.atan2(site.y - origin.y, site.x - origin.x);
    const r = orbSiteR(state, site);
    let p = orbitalSitePoint(state, site, a);
    let bestP = p, bestScore = Infinity;
    for (let k = 0; k < 160; k += 1) {
      const box = { x: p[0] - r - 3, y: p[1] - r - 3, w: (r + 3) * 2, h: (r + 3) * 2 };
      // v4.11: with ten mains standing, a crowded ring may offer no
      // wholly clear seat — so the search keeps the least-bad angle,
      // weighted so the star and her plate and the card are the last
      // ground a world may ever cover.
      let score = 0;
      for (const [rc, wt] of keep) if (rectsHit(box, rc)) score += wt;
      for (const rc of extra) if (rectsHit(box, rc)) score += 10;
      if (score === 0) { bestP = p; break; }
      if (score < bestScore) { bestScore = score; bestP = p; }
      a += 0.055;
      p = orbitalSitePoint(state, site, a);
    }
    pos.set(site.id, { x: bestP[0], y: bestP[1] });
  };
  // The mains claim their seats in the run's own order of honour — the
  // selected world first, on its true bearing, then the Gate, then the
  // rest — each keeping clear of the mains already seated; the minor
  // worlds then keep clear of the mains' discs as well as the furniture.
  const mainBoxes = [];
  const seatMain = (site) => {
    seat(site, mainBoxes);
    const p = pos.get(site.id);
    const r = orbSiteR(state, site);
    mainBoxes.push({ x: p.x - r - 4, y: p.y - r - 4, w: (r + 4) * 2, h: (r + 4) * 2 });
  };
  const mainsOrdered = state.sector.sites.filter((s) => state.__orbMain.has(s.id));
  const selSite = mainsOrdered.find((s) => s.id === state.selected);
  const cradleSite = mainsOrdered.find((s) => s.type === 'cradle');
  if (selSite) seatMain(selSite);
  // The selected world's chip claims its ground as soon as its world is
  // seated — every later seat, main and minor alike, keeps clear of it.
  if (selSite) {
    state.__orbChip = orbChipRect(state, selSite, pos.get(selSite.id));
    keep.push([state.__orbChip, 100]);
  }
  if (cradleSite && cradleSite !== selSite) seatMain(cradleSite);
  for (const site of mainsOrdered) {
    if (site === selSite || site === cradleSite) continue;
    seatMain(site);
  }
  for (const site of state.sector.sites) {
    if (state.__orbMain.has(site.id)) continue;
    seat(site, mainBoxes);
  }
  state.__orbPos = pos;
  // v4.15 (Cio's word, 7 Dec): "pisahkan, jangan terlalu padat dan
  // berdempet" — everything on the field is spread until it stands
  // alone: the named worlds turned to a clear berth on their rings,
  // the plates laid with air around them, and every minor world seated
  // again against the plates, the mains and its fellow minors, so no
  // two discs anywhere on the chart touch.
  // The staged frame is a still life — nothing in it moves but the
  // light — so the spread is worked out once and remembered; the
  // frames after the first only draw. (Live play never sets the
  // orbital flag at all.)
  const mKey = [state.day, state.selected, state.card ? 1 : 0, discoveryCount(state)].join('|');
  if (state.__orbMemo && state.__orbMemo.key === mKey) {
    for (const [id, q] of state.__orbMemo.pos) pos.set(id, { ...q });
    state.__orbPlates = state.__orbMemo.plates;
    state.__orbChip = state.__orbMemo.chip;
  } else {
    orbSpread(ctx, state, pos, keep, seat);
    state.__orbMemo = {
      key: mKey,
      pos: new Map([...pos].map(([id, q]) => [id, { ...q }])),
      plates: state.__orbPlates, chip: state.__orbChip,
    };
  }

  // The rings: each band's outer circle lit, its inner edge faint —
  // the Gate's ring carries the gold.
  for (let n = 0; n < 4; n += 1) {
    const [b0, b1] = ORB.bands[n];
    ctx.strokeStyle = 'rgba(140, 210, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(ORB.cx, ORB.cy, b0, b0 * ORB.squash, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = n === 3 ? 'rgba(245, 198, 29, 0.38)' : 'rgba(140, 210, 255, 0.30)';
    ctx.lineWidth = n === 3 ? 1.6 : 1.2;
    ctx.beginPath(); ctx.ellipse(ORB.cx, ORB.cy, b1, b1 * ORB.squash, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // The visited route, running world to world as it was flown.
  const visited = state.sector.sites.filter((s) => s.landed);
  if (visited.length > 1) {
    ctx.strokeStyle = 'rgba(46, 143, 232, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    visited.forEach((s, i) => {
      const p = pos.get(s.id);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The home star: halo, glow and a burning heart, with her name on a
  // banner plate beneath — every ring is measured from her light.
  // v4.13: she grows with the field she now holds alone.
  const pulse = 0.8 + 0.2 * Math.sin(state.time * 1.8);
  let cg = ctx.createRadialGradient(ORB.cx, ORB.cy, 6, ORB.cx, ORB.cy, 185);
  cg.addColorStop(0, `rgba(255, 190, 90, ${0.40 * pulse})`);
  cg.addColorStop(0.5, `rgba(255, 140, 50, ${0.14 * pulse})`);
  cg.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(ORB.cx, ORB.cy, 185, 0, Math.PI * 2); ctx.fill();
  cg = ctx.createRadialGradient(ORB.cx - 10, ORB.cy - 10, 2, ORB.cx, ORB.cy, 50);
  cg.addColorStop(0, '#FFF7E0');
  cg.addColorStop(0.45, '#FFD98A');
  cg.addColorStop(0.8, '#FF9A3C');
  cg.addColorStop(1, 'rgba(255, 122, 30, 0.55)');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(ORB.cx, ORB.cy, 50, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(ORB.cx, ORB.cy, 60 + Math.sin(state.time * 2) * 1.5, 0, Math.PI * 2); ctx.stroke();
  bannerPlate(ctx, ORB.cx, ORB.cy + 112, 300, 50, PALETTE.gold);
  text(ctx, 'THE FIRST LIGHT', ORB.cx, ORB.cy + 115, FONT(16), PALETTE.gold, 'center');
  text(ctx, "THE KESTREL'S HOME STAR", ORB.cx, ORB.cy + 131, SANS(9), PALETTE.road, 'center');

  // Sites: minor worlds first, then the Kestrel at the selected world's
  // shoulder, then the mains with their plates.
  const mains = state.sector.sites.filter((s) => state.__orbMain.has(s.id));
  const minors = state.sector.sites.filter((s) => !state.__orbMain.has(s.id));
  for (const site of minors) drawOrbSite(ctx, state, site, pos.get(site.id), false);
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel && pos.get(sel.id)) {
    const sp = pos.get(sel.id);
    const sr2 = orbSiteR(state, sel);
    drawSprite(ctx, 'kestrel', sp.x - sr2 - 20, sp.y - sr2 - 14, 52, -0.5);
  }
  for (const site of mains) drawOrbSite(ctx, state, site, pos.get(site.id), true);
  drawOrbPlates(ctx, state, mains, pos);

  // An answered scan ring on the staged site, in screen measure.
  if (state.shotRing) {
    const host = state.sector.sites.find((s) => s.x === state.shotRing.x && s.y === state.shotRing.y);
    const hp = host ? pos.get(host.id) : null;
    if (hp) {
      const pulse2 = 6 + Math.sin(state.time * 2.5) * 3;
      const hr = orbSiteR(state, host) + 14 + pulse2;
      ctx.strokeStyle = 'rgba(18, 181, 229, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(hp.x, hp.y, hr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(217, 242, 251, 0.5)';
      ctx.beginPath(); ctx.arc(hp.x, hp.y, hr - 10, 0, Math.PI * 2); ctx.stroke();
    }
  }

  drawOrbStrip(ctx, state);
  drawOrbSelectedChip(ctx, state, sel, pos);
}

function drawOrbSite(ctx, state, site, p, main) {
  const R = orbSiteR(state, site);
  if (site.swallowed) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawSprite(ctx, siteSpriteKey(site), p.x, p.y, R * 2.1, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(4, 10, 24, 0.45)';
    ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.05, 0, Math.PI * 2); ctx.fill();
    reg(state, 'site', p.x - R - 6, p.y - R - 6, (R + 6) * 2, (R + 6) * 2, { siteId: site.id });
    return;
  }
  if (site.type === 'cradle') {
    const pulse = 0.75 + 0.25 * Math.sin(state.time * 2.2);
    const hg = ctx.createRadialGradient(p.x, p.y, R * 0.5, p.x, p.y, R * 2.7);
    hg.addColorStop(0, `rgba(40, 150, 255, ${0.42 * pulse})`);
    hg.addColorStop(0.6, `rgba(30, 110, 255, ${0.16 * pulse})`);
    hg.addColorStop(1, 'rgba(30, 110, 255, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(p.x, p.y, R * 2.7, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.strokeStyle = 'rgba(80, 190, 255, 0.9)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([16, 11]);
    ctx.lineDashOffset = -state.time * 34;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 15, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 198, 29, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 13]);
    ctx.lineDashOffset = state.time * 22;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 23, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  const selected = state.selected === site.id;
  if (selected || site.type === 'cradle') {
    ctx.strokeStyle = site.type === 'cradle' ? PALETTE.gold : PALETTE.cyan;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 8 + Math.sin(state.time * 2) * 1.5, 0, Math.PI * 2); ctx.stroke();
  }
  if (site.scanned) {
    const rot = PLANET_TYPES.includes(site.type) ? state.time * (Math.PI * 2 / 140) * (site.id % 2 ? 1 : -1) : 0;
    if (!main) {
      // v4.11: a minor world wears its family's light — a soft halo in
      // its surface colour behind the painted face, so the small worlds
      // read as living planets, not pins on a board.
      const theme = SURFACE_THEMES[site.type];
      const glow = ctx.createRadialGradient(p.x, p.y, R * 0.4, p.x, p.y, R * 2.2);
      glow.addColorStop(0, hexA(theme ? theme.icon : '#7FD4FF', 0.34));
      glow.addColorStop(1, hexA(theme ? theme.icon : '#7FD4FF', 0));
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, R * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    seatShadow(ctx, p.x, p.y, R * 1.04);
    drawSprite(ctx, siteSpriteKey(site), p.x, p.y, R * 2.1, rot);
    seatShade(ctx, p.x, p.y, R * 1.02);
  } else {
    drawVeiled(ctx, site, p.x, p.y, R);
  }
  if (site.landed) {
    ctx.fillStyle = PALETTE.green;
    ctx.beginPath(); ctx.arc(p.x + R - 3, p.y - R + 3, main ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    text(ctx, '✓', p.x + R - 3, p.y - R + (main ? 6.5 : 5), SANS(main ? 10 : 8), '#041A38', 'center');
  }
  const hz = hazardActive(state, site);
  if (hz) {
    ctx.fillStyle = '#B03024';
    ctx.beginPath(); ctx.arc(p.x - R + 3, p.y - R + 3, main ? 8 : 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#FFD9D4';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, '!', p.x - R + 3, p.y - R + (main ? 6.5 : 5), SANS(main ? 10 : 8), '#FFFFFF', 'center');
  }
  reg(state, 'site', p.x - R - 6, p.y - R - 6, (R + 6) * 2, (R + 6) * 2, { siteId: site.id });
}

// ---- the spread pass (v4.15) ---------------------------------------------------
// Cio's word, 7 Dec: "pisahkan, jangan terlalu padat dan berdempet" —
// and then, sharper: "semuanya, bukan hanya 10 dunia ya." Every element
// on the chart stands alone with empty sky around it: the named worlds
// keep a clear berth and a minimum angular gap on their rings, the
// plates are laid with air on every side, and every minor world is
// seated again against the plates, the mains and its fellow minors, so
// no two discs anywhere on the field touch. Pure layout — the pass only
// turns seats along their rings, so no rule, number or save can move.
// (The minor measure itself eased a breath in orbSiteR: 48–64 now reads
// 11.9–16.2px, the scanned third still on top.)
function orbSpread(ctx, state, pos, keep, seat) {
  const mains = state.sector.sites.filter((s) => state.__orbMain.has(s.id));
  const sel = mains.find((s) => s.id === state.selected);
  const cradle = mains.find((s) => s.type === 'cradle');
  const bandOf = (s) => Math.max(0, Math.min(3, s.ring - 1));
  const angOf = (p) => Math.atan2((p.y - ORB.cy) / ORB.squash, p.x - ORB.cx);
  const selBefore = sel ? { ...pos.get(sel.id) } : null;
  // One search for every world in this pass: walk its ring both ways
  // from a starting bearing, in steps of 0.05 rad, and at each step
  // also try stepping in and out within its band — a world's place in
  // its band is layout, not law, and the inner bands are too crowded
  // for any single ellipse to hold their worlds apart. The first
  // berth with the lowest violation score wins, so a world never
  // wanders further from home than it must, and a crowded ring still
  // yields the least-bad berth instead of a pile-up on one spot.
  const search = (site, scoreAt, a0) => {
    const p0 = pos.get(site.id);
    const startA = a0 === undefined ? angOf(p0) : a0;
    const sp0 = orbitalSitePoint(state, site, startA);
    const rx0 = Math.hypot(sp0[0] - ORB.cx, (sp0[1] - ORB.cy) / ORB.squash);
    const [b0, b1] = ORB.bands[bandOf(site)];
    let best = null, bestScore = Infinity;
    for (let k = 0; k <= 110; k += 1) {
      for (const d of k === 0 ? [0] : [1, -1]) {
        const na = startA + d * k * 0.05;
        for (const rf of k === 0 ? [1] : [1, 0.9, 1.1, 0.8, 1.2]) {
          const rx = Math.max(b0 + 6, Math.min(b1 - 6, rx0 * rf));
          const pt = { x: ORB.cx + Math.cos(na) * rx, y: ORB.cy + Math.sin(na) * rx * ORB.squash };
          if (!Number.isFinite(pt.x + pt.y)) continue;
          const sc = scoreAt(pt, na, bestScore);
          if (sc < bestScore) { bestScore = sc; best = pt; }
          if (sc === 0) return best;
        }
      }
    }
    return best;
  };
  // The named worlds, in the seating order of honour (the selected
  // world, the Gate, the rest): each later world is turned along its
  // ring until it stands clear of the worlds already fixed — a berth
  // of air between the discs, and at least 0.62 rad from any ring-mate,
  // so no two name plates are ever forced into each other's laps.
  const order = mains.slice().sort((a, b) =>
    (a === sel ? 0 : a === cradle ? 1 : 2) - (b === sel ? 0 : b === cradle ? 1 : 2));
  const fixed = [];
  for (const site of order) {
    const r = orbSiteR(state, site);
    const scoreAt = (q, ang, cap) => {
      const box = { x: q.x - r - 3, y: q.y - r - 3, w: (r + 3) * 2, h: (r + 3) * 2 };
      let sc = 0;
      for (const [rc, wt] of keep) { if (rectsHit(box, rc)) sc += wt; if (sc > cap) return sc; }
      for (const f of fixed) {
        const fp = pos.get(f.id);
        const thr = r + orbSiteR(state, f) + 16;
        const dist = Math.hypot(q.x - fp.x, q.y - fp.y);
        if (dist < thr) sc += 40 + (thr - dist);
        if (bandOf(f) === bandOf(site)) {
          let da = Math.abs(ang - angOf(fp)) % (Math.PI * 2);
          if (da > Math.PI) da = Math.PI * 2 - da;
          if (da < 0.62) sc += 25;
        }
        if (sc > cap) return sc;
      }
      return sc;
    };
    const best = search(site, scoreAt);
    if (best) pos.set(site.id, best);
    fixed.push(site);
  }
  // If the spread turned the selected world, its chip follows it — the
  // chip's claimed ground in `keep` is swapped for the new seat's.
  if (sel && selBefore) {
    const sp = pos.get(sel.id);
    if (sp.x !== selBefore.x || sp.y !== selBefore.y) {
      const nc = orbChipRect(state, sel, sp);
      for (const e of keep) if (e[0] === state.__orbChip) e[0] = nc;
      state.__orbChip = nc;
    }
  }
  // The plates are laid now, before the minor worlds are seated again,
  // so the small worlds keep clear of the plates' ground instead of
  // being found underneath it.
  state.__orbPlates = layoutOrbPlates(ctx, state, mains, pos);
  // Every minor world seated again, with a weighted score: the star,
  // her plate, the chip and the card are near-absolute (their keep
  // weights, raised a thousandfold), a main's disc outranks a plate,
  // a plate outranks a fellow minor — and every hit is charged its
  // overlap depth on top, so a graze always beats a burial and no two
  // worlds end up concentric. (The seat() the field used before scored
  // every obstacle alike, one flat fee per hit, and broke its ties by
  // search order — which is how the crowded rings piled their worlds
  // onto a single least-bad spot.) Each world is searched from its TRUE
  // bearing, not from wherever the old seating left it, and the whole
  // pass runs twice: the second round relaxes whatever the first
  // round's crowding forced. The minor measure itself eased a breath
  // in orbSiteR (48–64 now reads 9.2–12.6px, the scanned third still
  // on top) — the inner band's arithmetic leaves no other honest room.
  // The mains as circles, not boxes: a disc's exclusion is round, and
  // the square pads the first version of this pass used walled off
  // half the inner band again — the corners of a square are sky no
  // disc ever touches. The Cradle's berth is wider: her dashed rings
  // ride 23px out, and the selected world's berth covers its ring.
  const mainDiscs = mains.map((s) => {
    const q = pos.get(s.id);
    const pad = s.type === 'cradle' ? 27 : s.id === state.selected ? 10 : 6;
    return { x: q.x, y: q.y, rr: orbSiteR(state, s) + pad };
  });
  const platePads = state.__orbPlates.map((pl) => ({ x: pl.x - 4, y: pl.y - 4, w: pl.w + 8, h: pl.h + 8 }));
  const pen = (box, rc, wgt) => {
    if (!rectsHit(box, rc)) return 0;
    const ox = Math.min(box.x + box.w, rc.x + rc.w) - Math.max(box.x, rc.x);
    const oy = Math.min(box.y + box.h, rc.y + rc.h) - Math.max(box.y, rc.y);
    return wgt + Math.min(ox, oy);
  };
  const minorKeep = keep.map(([rc, wt]) => (wt >= 100 && rc.w === 148 && rc.h === 148)
    ? [{ x: ORB.cx - 63, y: ORB.cy - 63, w: 126, h: 126 }, wt] : [rc, wt]);
  const bandBoxes = [[], [], [], []];
  const minorScoreAt = (site, ownEntry) => {
    const b = bandOf(site);
    const r = orbSiteR(state, site);
    const near = [];
    for (let bb = Math.max(0, b - 1); bb <= Math.min(3, b + 1); bb += 1) {
      for (const e of bandBoxes[bb]) if (e !== ownEntry) near.push(e);
    }
    return (q, _ang, cap) => {
      const box = { x: q.x - r - 3, y: q.y - r - 3, w: (r + 3) * 2, h: (r + 3) * 2 };
      let sc = 0;
      for (const [rc, wt] of minorKeep) { sc += pen(box, rc, wt * 1000); if (sc > cap) return sc; }
      for (const rc of platePads) { sc += pen(box, rc, 20); if (sc > cap) return sc; }
      for (const c of mainDiscs) {
        const dx = q.x - c.x, dy = q.y - c.y, rr = c.rr + r;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr) { sc += 30 + (rr - Math.sqrt(d2)); if (sc > cap) return sc; }
      }
      for (const c of near) {
        const dx = q.x - c.x, dy = q.y - c.y, rr = c.rr + r + 1;
        const d2 = dx * dx + dy * dy;
        if (d2 < rr * rr) { sc += 16 + (rr - Math.sqrt(d2)); if (sc > cap) return sc; }
      }
      return sc;
    };
  };
  const seatMinor = (site, ownEntry) => {
    const r = orbSiteR(state, site);
    const scoreAt = minorScoreAt(site, ownEntry);
    const best = search(site, scoreAt, ownEntry ? undefined
      : Math.atan2(site.y - state.sector.origin.y, site.x - state.sector.origin.x));
    if (best) pos.set(site.id, best);
    const q = pos.get(site.id);
    return { site, x: q.x, y: q.y, rr: r + 5 };
  };
  const minorEntries = new Map();
  for (const round of [1, 2, 3, 4]) {
    for (const site of state.sector.sites) {
      if (state.__orbMain.has(site.id)) continue;
      const own = round === 1 ? null : minorEntries.get(site.id);
      const entry = seatMinor(site, own);
      if (own) {
        const arr = bandBoxes[bandOf(site)];
        arr[arr.indexOf(own)] = entry;
      } else bandBoxes[bandOf(site)].push(entry);
      minorEntries.set(site.id, entry);
    }
  }
  // The repair sweep: any minor still touching a main, a plate or a
  // fellow minor after two rounds is searched over its WHOLE band —
  // angle by ~6px of arc, radius by 6px, a breath past its band's own
  // lines — for the berth that leaves it standing alone, and moved
  // only if that berth scores better than the seat it holds. The
  // sweep runs three times: a world freed late in one pass opens sky
  // the next pass can spend on a world freed by nothing else.
  for (const pass of [1, 2, 3]) {
  for (const site of state.sector.sites) {
    if (state.__orbMain.has(site.id)) continue;
    const entry = minorEntries.get(site.id);
    const scoreAt = minorScoreAt(site, entry);
    const cur = pos.get(site.id);
    const curScore = scoreAt(cur);
    if (curScore === 0) continue;
    const [b0, b1] = ORB.bands[bandOf(site)];
    let best = null, bestScore = curScore;
    for (let rx = b0 - 14; rx <= b1 + 14; rx += 6) {
      const steps = Math.max(24, Math.floor((Math.PI * 2 * rx) / 6));
      for (let si = 0; si < steps; si += 1) {
        const na = (si / steps) * Math.PI * 2;
        const pt = { x: ORB.cx + Math.cos(na) * rx, y: ORB.cy + Math.sin(na) * rx * ORB.squash };
        const sc = scoreAt(pt, na, bestScore);
        if (sc < bestScore) { bestScore = sc; best = pt; }
        if (sc === 0) break;
      }
      if (bestScore === 0) break;
    }
    if (best) {
      pos.set(site.id, best);
      entry.x = best.x;
      entry.y = best.y;
    }
  }
  }
}

/** Where every name plate stands on the orbital chart: its box and its
 * lines, worked out once per frame (by the spread pass, before the
 * minor worlds are seated) and drawn by drawOrbPlates. v4.15: a plate
 * is seated with air on every side — its box is tested grown by 7px
 * against the furniture, the other mains' discs and the plates already
 * laid — and the preferred side alternates plate by plate, above and
 * below the ring in turn, so the plates spread around their worlds
 * instead of queueing on one side of them. */
function layoutOrbPlates(ctx, state, mains, pos) {
  const keep = [bannerRect(), orbStripRect(), windChipRect(state), starRect(), corePlateRect()];
  if (state.card) keep.push(cardRect(state));
  if (state.__orbChip) keep.push(state.__orbChip);
  const placed = [];
  const plates = [];
  // The Gate's plate first — the run's end claims its ground before the rest.
  const order = [...mains].sort((a, b) => (b.type === 'cradle' ? 1 : 0) - (a.type === 'cradle' ? 1 : 0));
  for (const [plateIdx, site] of order.entries()) {
    const p = pos.get(site.id);
    const R = orbSiteR(state, site);
    const hz = hazardActive(state, site);
    let lines;
    if (site.type === 'cradle') {
      lines = [
        { t: 'THE CRADLE', f: SANS(12), c: PALETTE.gold },
        { t: '— THE GATE — THE WAY HOME', f: SANS(9), c: PALETTE.cyan },
        { t: `OPENS AT ${ECON.targetDiscoveries} DISCOVERIES · ${discoveryCount(state)} FILED`, f: SANS(9), c: PALETTE.pale },
      ];
    } else if (!site.scanned) {
      lines = [
        { t: site.name, f: SANS(12), c: state.selected === site.id ? PALETTE.gold : PALETTE.cream },
        { t: 'UNSCANNED — SCAN TO REVEAL', f: SANS(9), c: PALETTE.pale },
      ];
    } else {
      // The plate's truth in two breaths — what the world is and pays,
      // and, when the day's hazard hangs over it, the hazard on its own
      // line, so a crowded plate stays narrow enough to seat.
      lines = [
        { t: site.name, f: SANS(12), c: state.selected === site.id ? PALETTE.gold : PALETTE.cream },
        { t: `${site.label} · +${site.value * (site.mult || 1)} SCIENCE${site.landed ? ' · SURVEYED ✓' : ''}`, f: SANS(9), c: PALETTE.pale },
      ];
      if (hz) lines.push({ t: `⚠ ${hz.short} ${GRADE_ROMAN[hz.grade - 1]} — BITES TODAY`, f: SANS(9), c: PALETTE.red });
    }
    let w = 0;
    for (const ln of lines) { ctx.font = ln.f; w = Math.max(w, ctx.measureText(ln.t).width); }
    w = Math.min(252, Math.ceil(w) + 20);
    const h = lines.length * 15 + 13;
    const dx = p.x - ORB.cx, dy = (p.y - ORB.cy) / ORB.squash;
    const sx = dx >= 0 ? 1 : -1, sy = dy >= 0 ? 1 : -1;
    const cands = [
      { x: sx > 0 ? p.x + R + 12 : p.x - R - 12 - w, y: p.y - h / 2 },
      { x: p.x - w / 2, y: sy > 0 ? p.y + R + 12 : p.y - R - 12 - h },
      { x: sx > 0 ? p.x - R - 12 - w : p.x + R + 12, y: p.y - h / 2 },
      { x: p.x - w / 2, y: sy > 0 ? p.y - R - 12 - h : p.y + R + 12 },
      { x: sx > 0 ? p.x + R + 12 : p.x - R - 12 - w, y: p.y - R - 12 - h },
      { x: sx > 0 ? p.x + R + 12 : p.x - R - 12 - w, y: p.y + R + 12 },
      { x: p.x + R + 12, y: sy > 0 ? p.y + R + 12 : p.y - R - 12 - h },
      { x: p.x - R - 12 - w, y: sy > 0 ? p.y + R + 12 : p.y - R - 12 - h },
    ];
    // v4.15: the preferred side alternates plate by plate — odd plates
    // try the sky and the ground above and below their world before
    // its flanks, even plates the flanks first — so the ten plates
    // spread around their worlds instead of queueing on one side.
    if (plateIdx % 2 === 1) {
      const vert = [cands[1], cands[3], cands[6], cands[7]];
      const side = [cands[0], cands[2], cands[4], cands[5]];
      cands.length = 0;
      cands.push(...vert, ...side);
    }
    const discs = mains.filter((m) => m.id !== site.id)
      .map((m) => { const q = pos.get(m.id); const mr = orbSiteR(state, m); return { x: q.x - mr - 4, y: q.y - mr - 4, w: (mr + 4) * 2, h: (mr + 4) * 2 }; });
    const inField = (b) => b.x >= CHART.x + 10 && b.x + b.w <= CHART.x + CHART.w - 10
      && b.y >= CHART.y + 2 && b.y + b.h <= CHART.y + CHART.h - 2;
    // v4.15: a plate is no longer seated first-fit. Every candidate is
    // scored — the box tested grown by 7px, every hit charged a weight
    // plus its overlap depth (the sacred furniture near-absolute, then
    // the other worlds' discs, then the plates already laid) — and the
    // lowest score wins, so a clean seat (score 0, air on every side)
    // is taken wherever one exists, and a wedged world gets the
    // least-bad seat instead of a plate stamped across its neighbour.
    const sacred = [bannerRect(), orbStripRect(), starRect(), corePlateRect(),
      ...(state.card ? [cardRect(state)] : []), ...(state.__orbChip ? [state.__orbChip] : [])];
    const penB = (b, r, wgt) => {
      const bb = { x: b.x - 7, y: b.y - 7, w: b.w + 14, h: b.h + 14 };
      if (!rectsHit(bb, r)) return 0;
      const ox = Math.min(bb.x + bb.w, r.x + r.w) - Math.max(bb.x, r.x);
      const oy = Math.min(bb.y + bb.h, r.y + r.h) - Math.max(bb.y, r.y);
      return wgt + Math.min(ox, oy);
    };
    const scorePlate = (b) => {
      let sc = 0;
      for (const r of sacred) sc += penB(b, r, 1000);
      sc += penB(b, windChipRect(state), 60);
      for (const r of discs) sc += penB(b, r, 30);
      for (const r of placed) sc += penB(b, r, 30);
      return sc;
    };
    let spot = null, spotScore = Infinity;
    for (const c of cands) {
      const b = { x: c.x, y: c.y, w, h };
      if (!inField(b)) continue;
      const sc = scorePlate(b);
      if (sc < spotScore) { spotScore = sc; spot = b; }
      if (sc === 0) break;
    }
    if (spotScore > 0) {
      // No candidate stands clear: walk a full circle of seats around
      // the world, for the full plate and for the trimmed name-and-
      // truth plate, and keep the least-bad seat of all — the v4.11
      // name-only row above the disc is only the last of these resorts
      // now, not the first.
      const variants = [{ ls: lines, w, h }];
      const kept = lines.slice(0, site.type === 'cradle' ? 1 : 2);
      if (kept.length < lines.length) {
        let nw = 0;
        for (const ln of kept) { ctx.font = ln.f; nw = Math.max(nw, ctx.measureText(ln.t).width); }
        variants.push({ ls: kept, w: Math.min(252, Math.ceil(nw) + 20), h: kept.length * 15 + 13 });
      }
      for (const v of variants) {
        for (let ai = 0; ai < 36; ai += 1) {
          const a = (ai / 36) * Math.PI * 2;
          const b = {
            x: Math.max(CHART.x + 10, Math.min(CHART.x + CHART.w - 10 - v.w, p.x + Math.cos(a) * (R + 16 + v.w / 2) - v.w / 2)),
            y: Math.max(CHART.y + 2, Math.min(CHART.y + CHART.h - 2 - v.h, p.y + Math.sin(a) * (R + 16 + v.h / 2) - v.h / 2)),
            w: v.w, h: v.h,
          };
          const sc = scorePlate(b);
          if (sc < spotScore) { spotScore = sc; spot = b; lines = v.ls; }
          if (sc === 0) break;
        }
        if (spotScore === 0) break;
      }
    }
    const hh = lines.length * 15 + 13;
    spot.h = hh;
    spot.siteId = site.id;
    spot.lines = lines;
    spot.site = site;
    placed.push(spot);
    plates.push(spot);
  }
  // The plates' own repair sweep: a plate the least-bad scan left
  // lying across a sister plate is re-scanned around its world
  // against all the others standing, and moved only to a strictly
  // better seat — two plates never share their glass.
  const penR = (b, r, wgt) => {
    const bb = { x: b.x - 7, y: b.y - 7, w: b.w + 14, h: b.h + 14 };
    if (!rectsHit(bb, r)) return 0;
    const ox = Math.min(bb.x + bb.w, r.x + r.w) - Math.max(bb.x, r.x);
    const oy = Math.min(bb.y + bb.h, r.y + r.h) - Math.max(bb.y, r.y);
    return wgt + Math.min(ox, oy);
  };
  for (const spot of plates) {
    const grown = { x: spot.x - 7, y: spot.y - 7, w: spot.w + 14, h: spot.h + 14 };
    const hitsSister = () => plates.some((q) => q !== spot && rectsHit(grown, q));
    const hitsMain = () => mains.some((m) => {
      if (m.id === spot.siteId) return false;
      const q2 = pos.get(m.id);
      const mr = orbSiteR(state, m);
      return rectsHit(grown, { x: q2.x - mr, y: q2.y - mr, w: mr * 2, h: mr * 2 });
    });
    if (!hitsSister() && !hitsMain()) continue;
    const site = spot.site;
    const p = pos.get(site.id);
    const R = orbSiteR(state, site);
    const others = plates.filter((q) => q !== spot);
    const scoreVs = (b) => {
      let sc = 0;
      for (const r of [bannerRect(), orbStripRect(), starRect(), corePlateRect(),
        ...(state.card ? [cardRect(state)] : []), ...(state.__orbChip ? [state.__orbChip] : [])]) sc += penR(b, r, 1000);
      sc += penR(b, windChipRect(state), 60);
      for (const m of mains) {
        if (m.id === site.id) continue;
        const q2 = pos.get(m.id);
        const mr = orbSiteR(state, m);
        sc += penR(b, { x: q2.x - mr - 4, y: q2.y - mr - 4, w: (mr + 4) * 2, h: (mr + 4) * 2 }, 30);
      }
      for (const r of others) sc += penR(b, r, 30);
      return sc;
    };
    let bestB = null, bestSc = scoreVs(spot), bestLines = null;
    const variants = [{ w: spot.w, h: spot.h, lines: null }];
    if (spot.lines.length > 1) {
      ctx.font = spot.lines[0].f;
      const tw = Math.ceil(ctx.measureText(spot.lines[0].t).width) + 20;
      variants.push({ w: tw, h: 28, lines: [spot.lines[0]] });
    }
    for (const v of variants) {
      for (let ai = 0; ai < 48; ai += 1) {
        const a = (ai / 48) * Math.PI * 2;
        for (const rr of [R + 16 + v.h / 2, R + 36 + v.h / 2]) {
          const b = {
            x: Math.max(CHART.x + 10, Math.min(CHART.x + CHART.w - 10 - v.w, p.x + Math.cos(a) * (R + 16 + v.w / 2) - v.w / 2)),
            y: Math.max(CHART.y + 2, Math.min(CHART.y + CHART.h - 2 - v.h, p.y + Math.sin(a) * rr - v.h / 2)),
            w: v.w, h: v.h,
          };
          const sc = scoreVs(b);
          if (sc < bestSc) { bestSc = sc; bestB = b; bestLines = v.lines; }
        }
      }
    }
    if (bestB) {
      spot.x = bestB.x; spot.y = bestB.y; spot.w = bestB.w; spot.h = bestB.h;
      if (bestLines) spot.lines = bestLines;
    }
  }
  return plates;
}

function drawOrbPlates(ctx, state, mains, pos) {
  // The layout is the spread pass's work (it must exist before the
  // minor worlds are seated); drawing it is all that remains here.
  // Should a frame ever reach this without the pass, lay it out now.
  const plates = state.__orbPlates && state.__orbPlates.length
    ? state.__orbPlates : layoutOrbPlates(ctx, state, mains, pos);
  state.__orbPlates = plates;
  for (const spot of plates) {
    const site = spot.site;
    const p = pos.get(site.id);
    const R = orbSiteR(state, site);
    const hh = spot.h;
    labelGlass(ctx, spot.x, spot.y, spot.w, hh, site.type === 'cradle' || state.selected === site.id ? PALETTE.gold : PALETTE.glassSoft);
    // The leader: a short lit thread from the world's rim to its plate.
    const pcx = spot.x + spot.w / 2, pcy = spot.y + hh / 2;
    const ux = pcx - p.x, uy = pcy - p.y;
    const ul = Math.max(1, Math.hypot(ux, uy));
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.x + (ux / ul) * (R + 2), p.y + (uy / ul) * (R + 2));
    ctx.lineTo(p.x + (ux / ul) * (ul - 2), p.y + (uy / ul) * (ul - 2));
    ctx.stroke();
    spot.lines.forEach((ln, i) => text(ctx, ln.t, spot.x + 10, spot.y + 17 + i * 15, ln.f, ln.c));
  }
}

function drawOrbStrip(ctx, state) {
  // v4.13: the SECTOR OVERVIEW's six rows folded into one line of glass
  // under the sector banner — every count the panel carried, in a
  // single breath, riding the field's own sky instead of its east edge.
  let hz = 0;
  for (const s of state.sector.sites) if (hazardActive(state, s)) hz += 1;
  const t = `${state.sector.sites.length} SITES · ${TOTAL_ZONES} ZONES · ${TOTAL_KINDS} FINDS · ${TOTAL_MATERIALS} MATERIALS · ${FAMILIES.length * SURFACE.variants} SURFACES · DISCOVERIES ${discoveryCount(state)}/${ECON.targetDiscoveries} · HAZARDS TODAY ${hz}`;
  ctx.font = SANS(10.5);
  const w = Math.ceil(ctx.measureText(t).width) + 28;
  const r = orbStripRect();
  labelGlass(ctx, ORB.cx - w / 2, r.y, w, r.h, PALETTE.glassSoft);
  text(ctx, t, ORB.cx, r.y + 14, SANS(10.5), PALETTE.pale, 'center');
}

function drawOrbSelectedChip(ctx, state, sel, pos) {
  // v4.13: the SELECTED SITE card folded into one slim chip at the
  // chosen world's shoulder — its name and standing on one line, its
  // distance and the price of the jump and the landing on the other.
  // The seat was claimed before the other worlds seated (orbChipRect),
  // so the chip never lies across a main world or a plate.
  if (!sel || !state.__orbChip) return;
  const p = pos.get(sel.id);
  if (!p) return;
  const r = state.__orbChip;
  const card = siteCard(state, sel);
  const status = sel.swallowed ? 'TAKEN BY THE STORM'
    : card.docked ? (sel.landed && sel.type !== 'cradle' ? 'DOCKED — SURVEYED ✓' : 'DOCKED')
    : 'SELECTED';
  labelGlass(ctx, r.x, r.y, r.w, r.h, PALETTE.gold);
  ctx.font = SANS(10.5);
  let l1 = `${sel.name} — ${status}`;
  while (ctx.measureText(l1).width > r.w - 20 && l1.length > 4) l1 = l1.slice(0, -4) + '…';
  text(ctx, l1, r.x + 10, r.y + 16, SANS(10.5), PALETTE.cream);
  const land = sel.landed && sel.type !== 'cradle' && !sel.swallowed
    ? `LAND ${landCostFor(state, sel)} FUEL` : 'LAND — DOCK FIRST';
  text(ctx, `DIST ${card.distance} KM · JUMP ${card.jumpFuel} FUEL · ${land}`, r.x + 10, r.y + 31, SANS(9), PALETTE.pale);
}

// ---- HUD: the orbital pills (v4.10) --------------------------------------------
// The chart frame's numbers in the reference chart's dress: rounded pills
// with an icon apiece — the same six instruments, the same numbers, the
// same seats as the chip row they replace on this frame only.
function pill(ctx, x, y, w, h, edge = PALETTE.glassEdge) {
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 24, 0.5)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(17, 60, 114, 0.92)');
  g.addColorStop(1, 'rgba(3, 17, 38, 0.94)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.10)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 2, w - 12, 3, 1.5);
  ctx.fill();
}

function drawHudPills(ctx, state) {
  const py = 10, ph = 36;
  const mid = py + ph / 2 + 5;
  const icy = py + ph / 2;
  // SCIENCE — the crystal count.
  let px = 12;
  pill(ctx, px, py, 148, ph);
  iconCrystal(ctx, px + 17, icy, 12);
  text(ctx, 'SCIENCE', px + 32, mid, SANS(10), PALETTE.road);
  text(ctx, `${state.science}`, px + 134, mid, SANS(15), PALETTE.cream, 'right');
  // FUEL — the percentage, and the segmented bar that carries it.
  px = 168;
  pill(ctx, px, py, 196, ph);
  const frac = Math.max(0, state.fuel / state.fuelCap);
  iconCanister(ctx, px + 17, icy, 15);
  text(ctx, 'FUEL', px + 32, mid, SANS(10), PALETTE.road);
  ctx.fillStyle = '#041A38';
  ctx.fillRect(px + 66, py + 15, 66, 6);
  const segBase = frac < 0.2 ? ['#FF9A8A', PALETTE.red, '#A82318'] : frac < 0.45 ? ['#FFE066', PALETTE.gold, '#9A7410'] : ['#B6F29A', PALETTE.green, '#3E7D24'];
  const segN = 8; const segGap = 1.5;
  const segW = (66 - segGap * (segN - 1)) / segN;
  const segLit = Math.round(frac * segN);
  for (let i = 0; i < segLit; i += 1) {
    const seg = ctx.createLinearGradient(0, py + 15, 0, py + 21);
    seg.addColorStop(0, segBase[0]);
    seg.addColorStop(0.45, segBase[1]);
    seg.addColorStop(1, segBase[2]);
    ctx.fillStyle = seg;
    ctx.fillRect(px + 66 + i * (segW + segGap), py + 15.5, segW, 5);
  }
  ctx.strokeStyle = PALETTE.glassSoft;
  ctx.strokeRect(px + 66.5, py + 15.5, 65, 5);
  text(ctx, `${Math.floor(frac * 100)}%`, px + 182, mid, SANS(15), frac < 0.2 ? PALETTE.red : PALETTE.cream, 'right');
  // DAY — the count against the limit.
  px = 372;
  pill(ctx, px, py, 128, ph);
  iconSun(ctx, px + 17, icy, 13);
  text(ctx, 'DAY', px + 32, mid, SANS(10), PALETTE.road);
  text(ctx, `${state.day} / ${ECON.dayLimit}`, px + 114, mid, SANS(15), state.day > ECON.dayLimit - 7 ? PALETTE.red : PALETTE.cream, 'right');
  // SCORE — the survey's running grade.
  px = 508;
  pill(ctx, px, py, 140, ph);
  iconTarget(ctx, px + 17, icy, 13);
  text(ctx, 'SCORE', px + 32, mid, SANS(10), PALETTE.road);
  text(ctx, `${finalScore(state)}`, px + 126, mid, SANS(15), PALETTE.cream, 'right');
  // ATLAS — the collection, counted; the pill opens the matrix.
  px = 656;
  pill(ctx, px, py, 196, ph, PALETTE.gold);
  iconGrid(ctx, px + 17, icy, 11);
  text(ctx, 'THE ATLAS', px + 32, mid, SANS(10), PALETTE.road);
  text(ctx, `${kindsMet(state)} / ${TOTAL_KINDS} MET`, px + 182, mid, SANS(13), PALETTE.gold, 'right');
  reg(state, 'atlas', px, py, 196, ph);
  // MENU — one small key at the right edge.
  button(ctx, state, 'menu', 1192, py, 76, ph, 'MENU', { small: true });
}

// ---- edge arrows -------------------------------------------------------------
// The world is wider than the view: when the selected site or THE GATE lies
// off-screen, a pulsing chevron rides the chart's rim pointing the way, with
// the name and the true distance — the objective is never lost, only far.
function drawEdgeArrows(ctx, state) {
  const targets = [];
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel && !sel.swallowed) targets.push({ site: sel, color: PALETTE.cyan, label: sel.name });
  const cradle = state.sector.sites.find((s) => s.type === 'cradle');
  if (cradle && !cradle.swallowed && (!sel || sel.id !== cradle.id)) {
    targets.push({ site: cradle, color: PALETTE.gold, label: 'THE GATE' });
  }
  const cxp = CHART.x + CHART.w / 2;
  const cyp = CHART.y + CHART.h / 2;
  for (const t of targets) {
    const [sx, sy] = worldToScreen(state, t.site.x, t.site.y);
    const inView = sx > CHART.x + 8 && sx < CHART.x + CHART.w - 8 && sy > CHART.y + 8 && sy < CHART.y + CHART.h - 8;
    // A target the furniture covers is as lost as one off-screen: the
    // arrow speaks for it (v4.3). In the panorama every target is on the
    // field by construction, so the arrow simply stands down.
    if (inView && (state.panorama || state.orbital || !siteOccluded(ctx, state, t.site))) continue;
    const ang = Math.atan2(sy - cyp, sx - cxp);
    // The rim inside the floating rails: an arrow under the glass is lost.
    // The top clamp clears the sector banner, which rides the chart's top
    // centre — a chevron tucked under its plate would be sliced by it.
    const ex = Math.max(CHART.x + 216, Math.min(CHART.x + CHART.w - 216, sx));
    const ey = Math.max(CHART.y + 64, Math.min(CHART.y + CHART.h - 42, sy));
    const pulse = 0.72 + 0.28 * Math.sin(state.time * 3.2);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(ang);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(-10, -10); ctx.lineTo(-4, 0); ctx.lineTo(-10, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    const km = Math.round(Math.hypot(t.site.x - state.ship.x, t.site.y - state.ship.y));
    const label = `${t.label} · ${km} KM`;
    ctx.font = SANS(9);
    const lw = ctx.measureText(label).width + 12;
    const lx = Math.max(CHART.x + 206, Math.min(CHART.x + CHART.w - lw - 206, ex - lw / 2));
    const ly = ey > cyp ? ey - 34 : ey + 22;
    labelGlass(ctx, lx, ly, lw, 15, t.color);
    text(ctx, label, lx + lw / 2, ly + 11, SANS(9), t.color, 'center');
  }
}

// ---- left rail: NAVIGATE site cards + the SURVEY panel -----------------------
// The reference frame's left rail: the nearest worlds as glass cards — a
// painted thumbnail, the name, what it pays, its ring — the chosen one lit
// gold; beneath them the SURVEY panel with its radar, and the three verbs
// of the survey as buttons.
function drawLeftPanel(ctx, state) {
  // v4.12: on the orbital chart the rail narrows (158 against 190) and
  // its furniture compacts, handing its flank to the field; every other
  // frame keeps the rail it knows, line for line.
  const slim = !!state.orbital;
  const rw = slim ? 158 : LEFT.w;
  railGlass(ctx, LEFT.x, LEFT.y, rw, LEFT.h);
  const px = LEFT.x + 10;
  const pw = rw - 20;
  let y = LEFT.y + 12;
  text(ctx, '✦ NAVIGATE', px + 2, y + 13, SANS(slim ? 12 : 13), PALETTE.gold);
  // THE ATLAS chip: the collection count, always on the rail, opens the matrix.
  const chipX = px + (slim ? 84 : 108);
  const chipW = pw - (slim ? 84 : 108);
  chip(ctx, chipX, y, chipW, 20, PALETTE.gold);
  text(ctx, `ATLAS ${kindsMet(state)}/${TOTAL_KINDS}`, chipX + chipW / 2, y + 14, SANS(slim ? 8 : 9), PALETTE.gold, 'center');
  reg(state, 'atlas', chipX, y, chipW, 20);
  y += 30;
  // Nearest sites as glass cards, painted thumbnail first.
  const ship = state.ship;
  const near = state.sector.sites
    .filter((s) => !s.swallowed)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  for (const { s, d } of near) {
    const h = slim ? 56 : 64;
    const sel = state.selected === s.id;
    glass(ctx, px, y, pw, h, sel ? PALETTE.gold : PALETTE.glassSoft, 9);
    if (sel) {
      ctx.fillStyle = 'rgba(245, 198, 29, 0.13)';
      ctx.fillRect(px + 1, y + 1, pw - 2, h - 2);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(px, y + 8, 3, h - 16);
    }
    // The world's painted face, clipped to a disc.
    const tcx = px + (slim ? 23 : 30), tcy = y + h / 2, tr = slim ? 15 : 21;
    ctx.save();
    ctx.beginPath(); ctx.arc(tcx, tcy, tr, 0, Math.PI * 2); ctx.clip();
    if (s.scanned) drawSprite(ctx, siteSpriteKey(s), tcx, tcy, slim ? 34 : 46, 0);
    else drawSprite(ctx, veiledKey(s), tcx, tcy, slim ? 34 : 46, 0);
    ctx.restore();
    ctx.strokeStyle = sel ? PALETTE.gold : PALETTE.glassSoft;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(tcx, tcy, tr, 0, Math.PI * 2); ctx.stroke();
    ctx.font = SANS(slim ? 10 : 11);
    let nm = s.name;
    while (ctx.measureText(nm).width > pw - (slim ? 74 : 98) && nm.length > 4) nm = nm.slice(0, -4) + '…';
    text(ctx, nm, px + (slim ? 44 : 58), y + 20, SANS(slim ? 10 : 11), PALETTE.cream);
    text(ctx, s.scanned ? `+${s.value * (s.mult || 1)}` : '?', px + pw - (slim ? 6 : 8), y + 20, SANS(slim ? 12 : 13), s.scanned ? PALETTE.gold : PALETTE.road, 'right');
    text(ctx, `${s.label}`, px + (slim ? 44 : 58), y + (slim ? 33 : 36), SANS(8), PALETTE.road);
    text(ctx, `${Math.round(d)} KM · JUMP ${jumpCostFor(state, ship, s)} F`, px + (slim ? 44 : 58), y + (slim ? 47 : 51), SANS(slim ? 8.5 : 9), PALETTE.cyan);
    // The ring tag rides the label row on the slim rail (v4.12): the
    // distance line below has no room to share.
    text(ctx, `R${s.ring} ×${s.mult || 1}`, px + pw - (slim ? 4 : 8), y + (slim ? 33 : 51), SANS(slim ? 8 : 9), PALETTE.gold, 'right');
    reg(state, 'site', px, y, pw, h, { siteId: s.id });
    y += h + (slim ? 5 : 6);
  }
  y += 2;
  // SURVEY: the radar panel — the frame teaches the burn here.
  glass(ctx, px, y, pw, slim ? 84 : 92, PALETTE.glassSoft, 9);
  text(ctx, 'SURVEY', px + 10, y + 18, SANS(11), PALETTE.gold);
  iconRadar(ctx, px + (slim ? 23 : 30), y + (slim ? 50 : 56), slim ? 16 : 22, state.time);
  text(ctx, 'HOLD W TO BURN', px + (slim ? 42 : 62), y + (slim ? 38 : 44), SANS(slim ? 10 : 11), PALETTE.cream);
  text(ctx, slim ? '3 FUEL/SEC · DRIFT FREE' : '3 FUEL / SEC · DRIFT FREE', px + (slim ? 42 : 62), y + (slim ? 53 : 60), SANS(slim ? 7.5 : 8), PALETTE.road);
  text(ctx, 'THE WIND BENDS YOU', px + (slim ? 42 : 62), y + (slim ? 66 : 74), SANS(slim ? 7.5 : 8), PALETTE.road);
  text(ctx, 'CLICK A SITE ▸ SCAN / JUMP', px + 10, y + (slim ? 78 : 86), SANS(8), PALETTE.road);
  y += slim ? 90 : 100;
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  const card = sel ? siteCard(state, sel) : null;
  button(ctx, state, 'scan', px, y, pw, slim ? 27 : 30, state.freeScans ? `SCAN — FREE x${state.freeScans}` : `SCAN — ${sel ? scanCostFor(state, sel) : 2} FUEL`, { enabled: !!card && !card.scanned, small: true });
  y += slim ? 32 : 36;
  button(ctx, state, 'jump', px, y, pw, slim ? 27 : 30, card ? `JUMP — ${card.jumpFuel} FUEL` : 'JUMP', { enabled: !!card, small: true });
  y += slim ? 32 : 36;
  button(ctx, state, 'dock', px, y, pw, slim ? 27 : 30, card && card.docked ? `DOCK AT ${card.name}` : 'DOCK — FLY INTO RANGE', { enabled: !!card && card.docked, small: true });
  y += slim ? 36 : 40;
  text(ctx, 'UPGRADES ▸ IN THE BAR BELOW', px + 2, y + 10, SANS(9), PALETTE.gold);
  y += 22;
  // Message line, wrapped to the rail.
  if (state.message) {
    wrapText(ctx, state.message, px + 2, y + 10, pw - 4, 13, SANS(9, false), PALETTE.cream);
  }
}

// ---- right rail: SELECTED SITE, discovery log, crew ---------------------------
// The reference frame's right rail: the chosen world as a card — its painted
// surface for a portrait, its name and nature, what it PAYS in a REWARDS
// list, and one gold verb to go there — over the log and the crew. (THE
// STORM keeps its numbers in the bottom bar now, beside the sector map.)
function drawRightPanel(ctx, state) {
  // v4.12: on the orbital chart the rail narrows (158 against 190) and
  // its card compacts, handing its flank to the field; every other
  // frame keeps the rail it knows, line for line.
  const slim = !!state.orbital;
  const rw = slim ? 158 : RIGHT.w;
  const rx0 = slim ? VIEW.width - 8 - rw : RIGHT.x;
  railGlass(ctx, rx0, RIGHT.y, rw, RIGHT.h);
  const px = rx0 + 10;
  const pw = rw - 20;
  let y = RIGHT.y + 12;
  text(ctx, '⬢ SELECTED SITE', px + 2, y + 13, SANS(slim ? 12 : 13), PALETTE.gold);
  y += 26;
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel) {
    const card = siteCard(state, sel);
    const cardH = slim ? 326 : 348;
    glass(ctx, px, y, pw, cardH, PALETTE.gold, 10);
    // The portrait: the world's own painted surface, cover-cropped; an
    // unscanned world keeps its veil — the planet in shadow over dark glass.
    const ph = slim ? 76 : 92;
    ctx.save();
    glassPath(ctx, px + 3, y + 3, pw - 6, ph, 8);
    ctx.clip();
    if (sel.scanned) {
      // The portrait flies the site's OWN surface lighting (its variant).
      const land = surfaceBackdrop(sel.type, sel.id % 4) || sprite('land');
      if (land) {
        const sc = Math.max((pw - 6) / land.width, ph / land.height);
        const dw = land.width * sc, dh = land.height * sc;
        ctx.drawImage(land, px + 3 + (pw - 6 - dw) / 2, y + 3 + (ph - dh) / 2, dw, dh);
      }
      // The world's planet icon rides its portrait — one icon set across the
      // chart, the NAVIGATE thumbnails and this card (Cio, 5 Dec).
      const sh = ctx.createRadialGradient(px + pw / 2, y + 3 + ph / 2, 6, px + pw / 2, y + 3 + ph / 2, 52);
      sh.addColorStop(0, 'rgba(3, 10, 26, 0.42)');
      sh.addColorStop(1, 'rgba(3, 10, 26, 0)');
      ctx.fillStyle = sh;
      ctx.fillRect(px + 3, y + 3, pw - 6, ph);
      drawSprite(ctx, siteSpriteKey(sel), px + pw / 2, y + 3 + ph / 2, slim ? 72 : 84, 0);
    } else {
      ctx.fillStyle = 'rgba(2, 10, 24, 0.9)';
      ctx.fillRect(px + 3, y + 3, pw - 6, ph);
      drawVeiled(ctx, sel, px + pw / 2, y + 3 + ph / 2, slim ? 26 : 30);
    }
    ctx.restore();
    // The hazard ribbon: today's local weather over this world, and the
    // upgrade that answers it — red while it bites, green once answered.
    const hzHere = hazardFor(state.sector, sel, state.day);
    if (hzHere && !sel.swallowed) {
      const answered = !!state.upgrades[hzHere.counter];
      ctx.fillStyle = answered ? 'rgba(18, 92, 42, 0.9)' : 'rgba(128, 24, 18, 0.9)';
      ctx.fillRect(px + 3, y + 3 + ph - 17, pw - 6, 17);
      text(ctx, answered
        ? `✓ ${hzHere.name} ${GRADE_ROMAN[hzHere.grade - 1]} — ${hzHere.counterName} OWNED`
        : `⚠ ${hzHere.name} ${GRADE_ROMAN[hzHere.grade - 1]} — ${hzHere.counterName} ANSWERS`,
        px + pw / 2, y + 3 + ph - 5, SANS(8), '#FFFFFF', 'center');
    }
    ctx.font = FONT(slim ? 15 : 17);
    let nm = sel.name;
    while (ctx.measureText(nm).width > pw - 20 && nm.length > 4) nm = nm.slice(0, -4) + '…';
    text(ctx, nm, px + 10, y + ph + (slim ? 24 : 28), FONT(slim ? 15 : 17), PALETTE.gold);
    if (slim) {
      // The slim card gives the label line two breaths (v4.12): at this
      // width the one-line form runs off the glass.
      text(ctx, `${sel.label}`, px + 10, y + ph + 39, SANS(9), PALETTE.road);
      text(ctx, `RING ${sel.ring} · PAYS ×${sel.mult || 1}`, px + 10, y + ph + 50, SANS(9), PALETTE.road);
    } else {
      text(ctx, `${sel.label} · RING ${sel.ring} · PAYS ×${sel.mult || 1}`, px + 10, y + ph + 44, SANS(9), PALETTE.road);
    }
    const textEnd = wrapText(ctx, card.text, px + 10, y + ph + (slim ? 66 : 62), pw - (slim ? 16 : 20), slim ? 11.5 : 12.5, SANS(slim ? 9.5 : 10, false), PALETTE.pale);
    // REWARDS — what the site pays, itemised like the reference frame.
    let ry = Math.max(textEnd + (slim ? 13 : 16), y + ph + (slim ? 92 : 100));
    text(ctx, 'REWARDS', px + 10, ry, SANS(10), PALETTE.gold);
    ry += slim ? 15 : 17;
    iconCrystal(ctx, px + (slim ? 14 : 17), ry - 4, slim ? 10 : 11);
    text(ctx, sel.scanned ? `+${card.value} SCIENCE AT DOCK` : 'UNKNOWN — SCAN TO REVEAL', px + (slim ? 26 : 30), ry, SANS(slim ? 8.5 : 10), sel.scanned ? PALETTE.cream : PALETTE.road);
    ry += slim ? 14.5 : 16;
    const worked = siteWorked(state, sel);
    const status = sel.swallowed ? 'TAKEN BY THE STORM' : worked ? 'WORKED ✓' : sel.landed ? 'SURVEYED ✓' : 'UNSURVEYED';
    // The hazard word on this row is the day's local weather when it hangs
    // over the world (the ribbon above names it too); the world's own
    // temper — ember and wreck sites — speaks when no local hazard does.
    const hzRow = hazardActive(state, sel);
    const hzWord = hzRow ? `⚠ ${hzRow.short} ${GRADE_ROMAN[hzRow.grade - 1]}` : sel.hazard ? `HAZARD LEVEL ${sel.hazard}` : 'NO HAZARD';
    text(ctx, '◈', px + 10, ry, SANS(11), hzRow || sel.hazard ? PALETTE.red : PALETTE.green);
    text(ctx, `${hzWord} · ${status}`, px + (slim ? 22 : 30), ry, SANS(slim ? 8.5 : 10), hzRow || sel.hazard ? PALETTE.red : PALETTE.green);
    ry += slim ? 14.5 : 16;
    text(ctx, '◎', px + 10, ry, SANS(11), PALETTE.cyan);
    text(ctx, `DIST ${card.distance} KM · JUMP ${card.jumpFuel} FUEL`, px + (slim ? 22 : 30), ry, SANS(slim ? 8.5 : 10), PALETTE.pale);
    ry += slim ? 14.5 : 16;
    text(ctx, '⬢', px + 10, ry, SANS(11), PALETTE.gold);
    text(ctx, sel.zone ? `ZONE ${sel.zone.n} — ${sel.zone.name}` : 'ZONE — UNCHARTED', px + (slim ? 22 : 30), ry, SANS(slim ? 8.5 : 10), PALETTE.cream);
    // A fifth rewards row where the day demands it: the worked site's seep,
    // or the local hazard that is actually billing this world right now.
    ry += slim ? 14.5 : 16;
    if (ry + 4 <= y + cardH - 86) {
      const hzAct = hazardActive(state, sel);
      if (worked && ladeRateFor(state, sel) > 0) {
        text(ctx, '◈', px + 10, ry, SANS(11), PALETTE.green);
        text(ctx, `WORKED — SEEPS +${ladeRateFor(state, sel)}/DAY`, px + (slim ? 22 : 30), ry, SANS(slim ? 8.5 : 10), PALETTE.green);
      } else if (hzAct) {
        text(ctx, '⚠', px + 10, ry, SANS(11), PALETTE.red);
        text(ctx, `${hzAct.short} ${GRADE_ROMAN[hzAct.grade - 1]} — ${hzAct.blurb}`, px + (slim ? 22 : 30), ry, SANS(9), PALETTE.red);
      } else if (state.orbital) {
        // The orbital frame's target card carries the run's end on its
        // face too (v4.10): what the Gate asks — the win's own number.
        text(ctx, '◎', px + 10, ry, SANS(11), PALETTE.cyan);
        text(ctx, `GATE OPENS · ${ECON.targetDiscoveries} FINDS`, px + (slim ? 22 : 30), ry, SANS(9), PALETTE.pale);
      }
    }
    // The gold verb: dock when in range, jump when not, nothing when gone.
    const by = y + cardH - 78;
    if (sel.swallowed) {
      button(ctx, state, 'jump', px + 10, by, pw - 20, slim ? 30 : 34, 'TAKEN BY THE STORM', { enabled: false, small: true, gold: true, font: slim ? 8.5 : undefined });
    } else if (card.docked) {
      button(ctx, state, 'dock', px + 10, by, pw - 20, slim ? 30 : 34, sel.landed && sel.type !== 'cradle' ? 'DOCKED — SURVEYED ✓' : `DOCK AT ${sel.name} ▸`, { enabled: !(sel.landed && sel.type !== 'cradle'), small: true, gold: true, font: slim ? 8.5 : undefined });
    } else {
      button(ctx, state, 'jump', px + 10, by, pw - 20, slim ? 30 : 34, `EXPLORE — JUMP ${card.jumpFuel} FUEL ▸`, { small: true, gold: true, font: slim ? 8.5 : undefined });
    }
    // LAND: the way down to the surface (v-next). The Cradle is the finish,
    // not a landing strip; a swallowed site is gone.
    const canLand = sel.landed && sel.type !== 'cradle' && !sel.swallowed;
    button(ctx, state, 'land', px + 10, by + (slim ? 36 : 40), pw - 20, slim ? 27 : 30, canLand ? `LAND — ${landCostFor(state, sel)} FUEL` : 'LAND — DOCK FIRST', { enabled: canLand, small: true });
    y += cardH + 8;
  } else {
    text(ctx, 'No site selected.', px + 6, y + 20, SANS(11, false), PALETTE.road);
    text(ctx, 'Click a site on the chart', px + 6, y + 38, SANS(11, false), PALETTE.road);
    text(ctx, 'or in the NAVIGATE list.', px + 6, y + 54, SANS(11, false), PALETTE.road);
    y += 66;
  }
  text(ctx, 'DISCOVERY LOG', px + 2, y + 12, SANS(12), PALETTE.gold);
  y += 24;
  if (state.discoveries.length === 0) {
    text(ctx, 'Nothing logged yet.', px + 6, y + 14, SANS(10, false), PALETTE.road);
    text(ctx, 'Scan, land, and the', px + 6, y + 28, SANS(10, false), PALETTE.road);
    text(ctx, 'sector will answer.', px + 6, y + 42, SANS(10, false), PALETTE.road);
    y += 50;
  } else {
    for (const d of state.discoveries.slice(-3)) {
      ctx.font = SANS(10);
      let dn = `★ ${d.name}`;
      while (ctx.measureText(dn).width > pw - 10 && dn.length > 4) dn = dn.slice(0, -4) + '…';
      text(ctx, dn, px + 6, y + 12, SANS(10), PALETTE.gold);
      text(ctx, `at ${d.site} · day ${d.day}`, px + 6, y + 24, SANS(9), PALETTE.road);
      y += slim ? 23 : 25;
    }
  }
  y += 2;
  text(ctx, 'CREW & CARGO', px + 2, y + 12, SANS(12), PALETTE.gold);
  y += 20;
  for (const c of CREW) {
    const isCaptain = state.captain === c.id;
    text(ctx, `${c.role} — ${c.name}${isCaptain ? ' ★' : ''}`, px + 6, y + 11, SANS(10), isCaptain ? PALETTE.gold : PALETTE.cream);
    text(ctx, isCaptain ? `CAPTAIN · ${c.bonusShort}` : c.status, px + 6, y + 22, SANS(8), isCaptain ? PALETTE.gold : PALETTE.green);
    y += slim ? 22 : 24;
  }
  text(ctx, `CARGO: ${state.discoveries.length} discoveries`, px + 6, y + 11, SANS(9), PALETTE.road);
  text(ctx, `${state.artifacts || 0} artifacts · ${materialsBanked(state)} materials banked`, px + 6, y + 23, SANS(9), PALETTE.road);
}

// ---- bottom bar: UPGRADES, SECTOR MAP, THE STORM -----------------------------
// The reference frame's bottom strip: the four upgrades as glass cards with
// their prices, the sector map in its own box, and the pressure readout —
// THE STORM where the reference keeps its gate timer: the front, the sites
// standing, and the days left, always in the frame.
function drawUpgradeGlyph(ctx, id, x, y, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  if (id === 'tank') {
    ctx.strokeRect(x - 8, y - 10, 16, 21);
    ctx.beginPath(); ctx.moveTo(x - 4, y - 10); ctx.lineTo(x - 4, y - 14); ctx.lineTo(x + 4, y - 14); ctx.lineTo(x + 4, y - 10); ctx.stroke();
    ctx.fillRect(x - 5, y + 2, 10, 5);
  } else if (id === 'lens') {
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'sail') {
    ctx.beginPath(); ctx.moveTo(x + 2, y - 13); ctx.lineTo(x + 2, y + 11); ctx.lineTo(x - 9, y + 11); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 5, y - 9); ctx.lineTo(x + 11, y + 11); ctx.lineTo(x + 5, y + 11); ctx.closePath(); ctx.stroke();
  } else {
    ctx.strokeRect(x - 10, y - 8, 20, 15);
    ctx.beginPath(); ctx.moveTo(x - 10, y - 1); ctx.lineTo(x + 10, y - 1); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + 3, 2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShop(ctx, state) {
  // The strip in the light HUD's language too (Cio, 6 Dec): the slab is a
  // translucent wash now, not a lid — the painting glows through it and
  // its top edge is the chips' soft line. Same rect, same cards.
  const g = ctx.createLinearGradient(0, SHOP.y, 0, SHOP.y + SHOP.h);
  g.addColorStop(0, 'rgba(10, 44, 88, 0.58)');
  g.addColorStop(1, 'rgba(3, 17, 38, 0.74)');
  ctx.fillStyle = g;
  ctx.fillRect(0, SHOP.y, VIEW.width, SHOP.h);
  ctx.strokeStyle = PALETTE.glassSoft;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, SHOP.y + 0.5); ctx.lineTo(VIEW.width, SHOP.y + 0.5); ctx.stroke();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.05)';
  ctx.fillRect(0, SHOP.y + 1, VIEW.width, 2);

  text(ctx, 'UPGRADES', 14, SHOP.y + 34, SANS(11), PALETTE.gold);
  text(ctx, 'THE SHOP', 14, SHOP.y + 50, SANS(8), PALETTE.road);
  let x = 96;
  UPGRADES.forEach((up, i) => {
    const owned = !!state.upgrades[up.id];
    const locked = up.id !== 'tank' && !state.shopUnlocked;
    const w = 172;
    const edge = owned ? PALETTE.green : locked ? 'rgba(90, 122, 153, 0.6)' : PALETTE.glassSoft;
    glass(ctx, x, SHOP.y + 9, w, 66, edge, 9);
    if (owned) { ctx.fillStyle = 'rgba(126, 217, 87, 0.12)'; ctx.fillRect(x + 1, SHOP.y + 10, w - 2, 64); }
    drawUpgradeGlyph(ctx, up.id, x + 22, SHOP.y + 36, owned ? PALETTE.green : locked ? '#5A7A99' : PALETTE.cyan);
    text(ctx, `${i + 1}. ${up.name}`, x + 42, SHOP.y + 32, SANS(12), owned ? PALETTE.green : locked ? '#5A7A99' : PALETTE.cream);
    text(ctx, up.desc, x + 42, SHOP.y + 48, SANS(8), PALETTE.road);
    if (owned) {
      text(ctx, 'OWNED ✓', x + w - 10, SHOP.y + 66, SANS(10), PALETTE.green, 'right');
    } else if (locked) {
      text(ctx, '🔒 FIND A RELIC', x + w - 10, SHOP.y + 66, SANS(9), '#5A7A99', 'right');
    } else {
      iconCrystal(ctx, x + w - 52, SHOP.y + 60, 9, PALETTE.gold);
      text(ctx, `${up.cost}`, x + w - 10, SHOP.y + 66, SANS(12), PALETTE.gold, 'right');
    }
    if (!owned && !locked) reg(state, 'upgrade', x, SHOP.y + 9, w, 66, { upgradeId: up.id });
    x += w + 7;
  });

  // SECTOR MAP — the whole sector's progress in its own glass box.
  const mm = { x: 820, y: SHOP.y + 9, w: 208, h: 66 };
  glass(ctx, mm.x, mm.y, mm.w, mm.h, PALETTE.glassSoft, 9);
  // The map as a painted instrument (v4.1): a breath of the sector's own
  // nebula under the dots, warm at the west edge where the sun stands.
  ctx.save();
  ctx.beginPath(); ctx.rect(mm.x + 2, mm.y + 2, mm.w - 4, mm.h - 4); ctx.clip();
  puffs(ctx, mm.x + 42, mm.y + 42, 58, 7, ['rgba(150, 60, 170, 0.13)', 'rgba(255, 166, 88, 0.05)'], 4);
  puffs(ctx, mm.x + 165, mm.y + 30, 55, 13, ['rgba(50, 90, 200, 0.12)', 'rgba(110, 50, 190, 0.10)'], 4);
  ctx.restore();
  text(ctx, 'SECTOR MAP', mm.x + 10, mm.y + 15, SANS(9), PALETTE.gold);
  text(ctx, `DISCOVERIES ${discoveryCount(state)} / ${ECON.targetDiscoveries}`, mm.x + mm.w - 10, mm.y + 15, SANS(9), PALETTE.cream, 'right');
  const ship = state.ship;
  for (const site of state.sector.sites) {
    const mx = mm.x + 10 + ((site.x - WORLD.x) / WORLD.w) * (mm.w - 20);
    const my = mm.y + 24 + ((site.y - WORLD.y) / WORLD.h) * (mm.h - 32);
    ctx.fillStyle = site.swallowed ? '#3A2A5C' : site.landed ? PALETTE.green : site.scanned ? PALETTE.cyan : site.type === 'cradle' ? PALETTE.gold : PALETTE.road;
    ctx.beginPath(); ctx.arc(mx, my, site.type === 'cradle' ? 3.6 : 2.3, 0, Math.PI * 2); ctx.fill();
  }
  const mfx = mm.x + 10 + ((frontXAt(state.sector, state.day, ship.y) - WORLD.x) / WORLD.w) * (mm.w - 20);
  if (mfx > mm.x + 4) {
    ctx.strokeStyle = 'rgba(190, 130, 255, 0.9)';
    ctx.lineWidth = 2;
    const fx = Math.min(mfx, mm.x + mm.w - 4);
    ctx.beginPath(); ctx.moveTo(fx, mm.y + 21); ctx.lineTo(fx, mm.y + mm.h - 5); ctx.stroke();
  }
  const sx = mm.x + 10 + ((ship.x - WORLD.x) / WORLD.w) * (mm.w - 20);
  const sy = mm.y + 24 + ((ship.y - WORLD.y) / WORLD.h) * (mm.h - 32);
  ctx.fillStyle = PALETTE.hero;
  ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
  // The camera's viewport rides the map: the whole sector, and the window
  // the chart is looking through right now.
  const cam = state.camera || { x: WORLD.x, y: WORLD.y };
  ctx.strokeStyle = 'rgba(217, 242, 251, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(
    mm.x + 10 + ((cam.x - WORLD.x) / WORLD.w) * (mm.w - 20),
    mm.y + 24 + ((cam.y - WORLD.y) / WORLD.h) * (mm.h - 32),
    (CHART.w / WORLD.w) * (mm.w - 20),
    (CHART.h / WORLD.h) * (mm.h - 32),
  );

  // THE STORM — the pressure box: the front's state, the standing sites,
  // and a bar that fills as the front crosses the sector.
  const sb = { x: 1040, y: SHOP.y + 9, w: 232, h: 66 };
  const lvl = stormLevel(state);
  const standing = sitesStanding(state.sector);
  glass(ctx, sb.x, sb.y, sb.w, sb.h, lvl >= 2 ? PALETTE.red : 'rgba(190,130,255,0.65)', 9);
  if (lvl >= 2) { ctx.fillStyle = 'rgba(255, 90, 78, 0.10)'; ctx.fillRect(sb.x + 1, sb.y + 1, sb.w - 2, sb.h - 2); }
  text(ctx, 'THE STORM', sb.x + 12, sb.y + 20, SANS(12), lvl >= 2 ? PALETTE.red : '#CDA6FF');
  text(ctx, lvl >= 2 ? 'AT YOUR HEELS' : lvl === 1 ? 'IN THE SECTOR' : 'STILL WEST', sb.x + sb.w - 12, sb.y + 20, SANS(10), lvl >= 2 ? PALETTE.red : PALETTE.cream, 'right');
  const lade = ladePerDay(state);
  text(ctx, `${standing}/${state.sector.sites.length} STAND · DAY ${state.day} / ${ECON.dayLimit}${lade > 0 ? ` · LADE +${lade}/DAY` : ''}`, sb.x + 12, sb.y + 38, SANS(9), lade > 0 ? PALETTE.green : PALETTE.road);
  const cover = Math.max(0, Math.min(1, (frontXAt(state.sector, state.day, ship.y) - WORLD.x) / WORLD.w));
  ctx.fillStyle = '#041A38';
  ctx.fillRect(sb.x + 12, sb.y + 47, sb.w - 24, 8);
  ctx.fillStyle = lvl >= 2 ? PALETTE.red : '#A678F0';
  ctx.fillRect(sb.x + 12, sb.y + 47, (sb.w - 24) * cover, 8);
  ctx.strokeStyle = 'rgba(190,130,255,0.5)';
  ctx.strokeRect(sb.x + 12.5, sb.y + 47.5, sb.w - 25, 7);
}

// ---- discovery card (v-next) --------------------------------------------------
// Every discovery earns its card: the find's painted face, its name, its
// rarity, what it says, what it pays, and what it does to the ship or route.
export function drawDiscoveryCard(ctx, state) {
  const card = state.card;
  if (!card) return;
  const d = card.entry;
  const fade = card.t > 5 ? Math.max(0, 1 - (card.t - 5)) : 1;
  if (state.orbital) {
    // v4.13: on the orbital chart the card rides small in the field's
    // south-east corner (cardRect seats it) — the same discovery, the
    // same words, on a third of the ground, so no main world lies
    // under it and the system stays the picture.
    const w = 300, h = 104;
    const x = VIEW.width - 8 - w, y = CHART.y + CHART.h - 8 - h;
    ctx.save();
    ctx.globalAlpha = Math.min(1, fade + 0.15);
    panel(ctx, x, y, w, h, PALETTE.gold);
    bannerPlate(ctx, x + w / 2, y, 150, 20, PALETTE.gold);
    text(ctx, '✦ DISCOVERY ✦', x + w / 2, y + 3, SANS(9), PALETTE.gold, 'center');
    text(ctx, 'CLICK TO FILE IT', x + w - 10, y + 16, SANS(8), PALETTE.road, 'right');
    if (d.kindLabel) text(ctx, `ATLAS — ${d.kindLabel}`, x + w - 10, y + 29, SANS(8), PALETTE.gold, 'right');
    ctx.fillStyle = 'rgba(1, 85, 144, 0.6)';
    ctx.fillRect(x + 10, y + 14, 60, 60);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x + 10.5, y + 14.5, 59, 59);
    if (d.sprite) drawSprite(ctx, d.sprite, x + 40, y + 44, 52, 0);
    ctx.font = FONT(15);
    let nm = d.name;
    while (ctx.measureText(nm).width > w - 92 && nm.length > 4) nm = nm.slice(0, -4) + '…';
    text(ctx, nm, x + 80, y + 36, FONT(15), PALETTE.cream);
    const rar = RARITY[d.rarity] || RARITY.COMMON;
    ctx.fillStyle = 'rgba(4, 26, 56, 0.9)';
    const rw = 12 + rar.label.length * 6.8;
    ctx.fillRect(x + 80, y + 44, rw, 15);
    ctx.strokeStyle = rar.color;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x + 80.5, y + 44.5, rw - 1, 14);
    text(ctx, rar.label, x + 86, y + 55, SANS(9), rar.color);
    text(ctx, `at ${d.site} · DAY ${d.day}`, x + 86 + rw, y + 55, SANS(9), PALETTE.road);
    const textEnd = wrapText(ctx, d.text, x + 80, y + 71, w - 90, 10.5, SANS(8.5, false), PALETTE.pale);
    const payoff = d.science > 0 && d.effect && d.effect !== `+${d.science} SCIENCE`
      ? `SCIENCE +${d.science} · ${d.effect}`
      : (d.effect || `SCIENCE +${d.science || 0}`);
    text(ctx, payoff, x + 80, Math.min(textEnd + 13, y + h - 7), SANS(9), PALETTE.gold);
    ctx.restore();
    reg(state, 'card', x, y, w, h);
    return;
  }
  const w = 470, h = 158;
  const x = (VIEW.width - w) / 2, y = VIEW.height - SHOP.h - h - 14;
  ctx.save();
  ctx.globalAlpha = Math.min(1, fade + 0.15);
  panel(ctx, x, y, w, h, PALETTE.gold);
  // The card's header rides the top edge as a chevron banner tab.
  bannerPlate(ctx, x + w / 2, y, 208, 25, PALETTE.gold);
  text(ctx, '✦ DISCOVERY ✦', x + w / 2, y + 4, SANS(10), PALETTE.gold, 'center');
  // Miniature of the find.
  ctx.fillStyle = 'rgba(1, 85, 144, 0.6)';
  ctx.fillRect(x + 14, y + 14, 108, 108);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(x + 14.5, y + 14.5, 107, 107);
  if (d.sprite) drawSprite(ctx, d.sprite, x + 68, y + 68, 92, 0);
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
// The collection matrix, full-size: 8 families down the side, 12 forms
// across, every cell a find with its own painted icon. A met kind lights
// up; a filed kind earns the gold edge; an unmet kind waits as a ghost of
// its silhouette. The panel widened with the matrix (the R3 scale package)
// — the cells keep the same anatomy: icon, name, state.
export function drawAtlasPanel(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 1120, h = 556;
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h, PALETTE.gold);
  // The panel's header is a chevron banner plate, like every banner now.
  bannerPlate(ctx, x + 176, y + 38, 320, 54, PALETTE.gold);
  text(ctx, 'THE ATLAS', x + 176, y + 47, FONT(26), PALETTE.gold, 'center');
  text(ctx, 'EVERY SURFACE FIND IS A KIND — 8 FAMILIES × 12 FORMS', x + 28, y + 84, SANS(11), PALETTE.road);
  text(ctx, `${kindsMet(state)} OF ${TOTAL_KINDS} KINDS MET · ${kindsFiled(state)} FILED`, x + w - 28, y + 46, SANS(13), PALETTE.gold, 'right');
  const labelW = 104;
  const cx0 = x + 28 + labelW;
  const pitch = 80, cw = 74, chh = 44;
  text(ctx, 'FAMILY', x + 28, y + 98, SANS(9), PALETTE.road);
  FORM_LABEL.forEach((fl, i) => {
    text(ctx, fl, cx0 + i * pitch + cw / 2, y + 98, SANS(8), PALETTE.road, 'center');
  });
  FAMILIES.forEach((type, row) => {
    const ry = y + 106 + row * 50;
    text(ctx, FAMILY_LABEL[type], x + 28, ry + 19, FONT(13), PALETTE.cream);
    text(ctx, SITE_TYPES[type].label, x + 28, ry + 33, SANS(7), PALETTE.road);
    const theme = SURFACE_THEMES[type] || SURFACE_THEMES.terran;
    for (let i = 0; i < 12; i += 1) {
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
      drawFindIcon(ctx, FIND_ICONS[name] || 'lightshard', cx + 15, ry + 22, 12.5, theme, state.time);
      ctx.restore();
      ctx.font = SANS(8);
      let nm = name.toUpperCase();
      while (ctx.measureText(nm).width > cw - 27 && nm.length > 4) nm = nm.slice(0, -4) + '…';
      text(ctx, nm, cx + 25, ry + 18, SANS(8), met ? PALETTE.cream : PALETTE.road);
      text(ctx, filed ? 'FILED' : met ? 'MET' : 'UNMET', cx + 25, ry + 33, SANS(7), filed ? PALETTE.gold : met ? PALETTE.cyan : PALETTE.road);
    }
  });
  text(ctx, 'A KIND IS MET WHEN ITS FIND IS TAKEN · FILED WHEN ITS CARD IS FILED INTO THE LOG', x + 28, y + h - 24, SANS(9), PALETTE.road);
  button(ctx, state, 'close-atlas', x + w - 150, y + h - 48, 122, 34, 'CLOSE', { small: true });
}

// ---- find icons ---------------------------------------------------------------
// Every find is drawn as its OWN object — 96 finds, 96 silhouettes (a conch
// is a conch, a key is a key), painted in the world's two theme tones with a
// dark cut line, so the item reads at a glance in a still frame.
export function drawFindIcon(ctx, kind, x, y, s, theme, t) {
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
    case 'anchor': // harbour anchor
      line(0, -12 * u, 0, 10 * u, A, 2.6);
      ring(0, -13 * u, 3.4 * u, A, 2.2);
      line(-8 * u, -4 * u, 8 * u, -4 * u, A, 2.2);
      ctx.strokeStyle = A; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.arc(0, 2 * u, 11 * u, 0.35, Math.PI - 0.35); ctx.stroke();
      line(-11 * u, 8 * u, -11 * u, 1 * u, A, 2.2); line(11 * u, 8 * u, 11 * u, 1 * u, A, 2.2);
      break;
    case 'orb': // stormglass orb: a sphere with weather inside
      ring(0, 0, 12 * u, A, 2.4);
      dot(-3 * u, -4 * u, 3 * u, '#FFFFFF');
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.moveTo(-8 * u, 3 * u); ctx.lineTo(-2 * u, 3 * u); ctx.lineTo(-4 * u, 8 * u); ctx.lineTo(3 * u, 1 * u); ctx.lineTo(0, 1 * u); ctx.lineTo(5 * u, -4 * u); ctx.stroke();
      line(-6 * u, 15 * u, 6 * u, 15 * u, A, 2.2);
      break;
    case 'heartstone': // magma heartstone: a cracked glowing heart of rock
      ctx.beginPath(); ctx.moveTo(0, 14 * u); ctx.quadraticCurveTo(-14 * u, 2 * u, -11 * u, -6 * u); ctx.quadraticCurveTo(-8 * u, -13 * u, 0, -7 * u); ctx.quadraticCurveTo(8 * u, -13 * u, 11 * u, -6 * u); ctx.quadraticCurveTo(14 * u, 2 * u, 0, 14 * u); fill(D);
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.stroke();
      ctx.strokeStyle = '#FF7A2A'; ctx.lineWidth = 1.7 * u;
      ctx.beginPath(); ctx.moveTo(-5 * u, -8 * u); ctx.lineTo(-1 * u, -2 * u); ctx.lineTo(-4 * u, 3 * u); ctx.lineTo(1 * u, 8 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6 * u, -7 * u); ctx.lineTo(3 * u, -1 * u); ctx.lineTo(6 * u, 4 * u); ctx.stroke();
      dot(0, -3 * u, 1.8 * u, '#FFE9A8');
      break;
    case 'lyre': // ashen lyre
      ctx.strokeStyle = M; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.moveTo(-9 * u, -13 * u); ctx.quadraticCurveTo(-11 * u, 4 * u, -6 * u, 12 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9 * u, -13 * u); ctx.quadraticCurveTo(11 * u, 4 * u, 6 * u, 12 * u); ctx.stroke();
      line(-11 * u, -13 * u, 11 * u, -13 * u, A, 2.6);
      line(-6 * u, 13 * u, 6 * u, 13 * u, A, 2.6);
      ctx.strokeStyle = A; ctx.lineWidth = 1.2 * u;
      for (const dx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(dx * u, -11 * u); ctx.lineTo(dx * u, 11 * u); ctx.stroke(); }
      break;
    case 'prism': // aurora prism
      ctx.beginPath(); ctx.moveTo(0, -15 * u); ctx.lineTo(11 * u, 10 * u); ctx.lineTo(-11 * u, 10 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u; ctx.stroke();
      line(0, -15 * u, 0, 10 * u, '#FFFFFF', 1.2);
      ctx.strokeStyle = A; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(3 * u, -2 * u); ctx.lineTo(14 * u, -8 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3 * u, 2 * u); ctx.lineTo(15 * u, 1 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3 * u, 6 * u); ctx.lineTo(13 * u, 10 * u); ctx.stroke();
      break;
    case 'antler': // frost antler
      ctx.strokeStyle = M; ctx.lineWidth = 2.6 * u;
      ctx.beginPath(); ctx.moveTo(-3 * u, 15 * u); ctx.quadraticCurveTo(-2 * u, 0, -6 * u, -13 * u); ctx.stroke();
      ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(-4 * u, 4 * u); ctx.quadraticCurveTo(-10 * u, 2 * u, -13 * u, -4 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-3 * u, -4 * u); ctx.quadraticCurveTo(-9 * u, -7 * u, -11 * u, -13 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2 * u, 8 * u); ctx.quadraticCurveTo(4 * u, 6 * u, 8 * u, 0); ctx.stroke();
      dot(-13 * u, -5 * u, 2 * u, A); dot(-11 * u, -14 * u, 2 * u, A); dot(8 * u, -1 * u, 2 * u, A);
      line(-8 * u, 16 * u, 4 * u, 16 * u, A, 2.2);
      break;
    case 'dewdrop': // amber dewdrop
      ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.quadraticCurveTo(10 * u, 0, 9 * u, 7 * u); ctx.quadraticCurveTo(7 * u, 14 * u, 0, 14 * u); ctx.quadraticCurveTo(-7 * u, 14 * u, -9 * u, 7 * u); ctx.quadraticCurveTo(-10 * u, 0, 0, -14 * u); fill(A);
      ctx.strokeStyle = M; ctx.lineWidth = 1.6 * u; ctx.stroke();
      dot(-3 * u, 4 * u, 2.6 * u, '#FFFFFF');
      dot(1 * u, 8 * u, 1.6 * u, M);
      break;
    case 'crown': // sunpetal crown
      ctx.beginPath(); ctx.moveTo(-12 * u, 10 * u); ctx.lineTo(-12 * u, -4 * u); ctx.lineTo(-6 * u, 3 * u); ctx.lineTo(0, -10 * u); ctx.lineTo(6 * u, 3 * u); ctx.lineTo(12 * u, -4 * u); ctx.lineTo(12 * u, 10 * u); ctx.closePath(); fill(A);
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u; ctx.stroke();
      line(-12 * u, 13 * u, 12 * u, 13 * u, M, 2.2);
      dot(0, 2 * u, 2.6 * u, M); dot(-8 * u, 6 * u, 1.8 * u, M); dot(8 * u, 6 * u, 1.8 * u, M);
      break;
    case 'astrolabe': // brass astrolabe
      ring(0, 0, 12 * u, A, 2.4);
      ring(0, 0, 7.5 * u, M, 1.6);
      line(0, -12 * u, 0, 12 * u, M, 1.4); line(-12 * u, 0, 12 * u, 0, M, 1.4);
      line(-8 * u, -8 * u, 8 * u, 8 * u, A, 2);
      dot(0, 0, 2.2 * u, A);
      dot(0, -15 * u, 2 * u, A);
      break;
    case 'scroll': // sealed orders: a rolled chart with a wax seal
      ctx.fillStyle = M; ctx.fillRect(-13 * u, -8 * u, 26 * u, 16 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.8 * u; ctx.strokeRect(-13 * u, -8 * u, 26 * u, 16 * u);
      ring(-13 * u, 0, 4 * u, A, 2); ring(13 * u, 0, 4 * u, A, 2);
      line(-8 * u, -3 * u, 6 * u, -3 * u, D, 1.4); line(-8 * u, 2 * u, 2 * u, 2 * u, D, 1.4);
      dot(7 * u, 6 * u, 3.6 * u, '#C33'); dot(7 * u, 6 * u, 1.6 * u, '#FF8A7A');
      break;
    case 'sabre': // officer's sabre
      ctx.strokeStyle = M; ctx.lineWidth = 2.6 * u;
      ctx.beginPath(); ctx.moveTo(-13 * u, 12 * u); ctx.quadraticCurveTo(2 * u, 6 * u, 13 * u, -11 * u); ctx.stroke();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.moveTo(-11 * u, 10 * u); ctx.quadraticCurveTo(2 * u, 5 * u, 11 * u, -8 * u); ctx.stroke();
      line(-15 * u, 8 * u, -8 * u, 15 * u, A, 3);
      ctx.strokeStyle = A; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.arc(-10 * u, 10 * u, 5 * u, -0.6, 2.2); ctx.stroke();
      break;
    case 'ring': // drowned ring
      ring(0, 1 * u, 10 * u, A, 3);
      ring(0, 1 * u, 10 * u, M, 1.2);
      ctx.beginPath(); ctx.moveTo(-4 * u, -8 * u); ctx.lineTo(0, -14 * u); ctx.lineTo(4 * u, -8 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.4 * u; ctx.stroke();
      dot(-3 * u, 12 * u, 1.6 * u, M); dot(4 * u, 13 * u, 1.3 * u, M);
      break;
    case 'beacon': // emergency beacon
      line(0, 14 * u, 0, -4 * u, A, 3);
      line(-8 * u, 14 * u, 8 * u, 14 * u, A, 2.6);
      dot(0, -8 * u, 4.6 * u, '#FF5A4E'); dot(0, -8 * u, 2.2 * u, '#FFD9D4');
      ctx.strokeStyle = '#FF5A4E'; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.arc(0, -8 * u, 9 * u, -0.9, 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -8 * u, 9 * u, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -8 * u, 14 * u, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -8 * u, 14 * u, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke();
      break;
    case 'coil': // ignition coil
      ctx.strokeStyle = M; ctx.lineWidth = 2.6 * u;
      ctx.beginPath();
      for (let k = 0; k <= 4; k += 1) {
        const yy = (10 - k * 5) * u;
        if (k === 0) ctx.moveTo(-9 * u, yy); else ctx.lineTo(-9 * u, yy);
        ctx.lineTo(9 * u, yy - 2.5 * u);
      }
      ctx.stroke();
      line(-11 * u, -13 * u, -11 * u, 13 * u, A, 2.4); line(11 * u, -13 * u, 11 * u, 13 * u, A, 2.4);
      dot(0, -15 * u, 2 * u, A); dot(-5 * u, 0, 1.6 * u, A); dot(5 * u, -5 * u, 1.6 * u, A);
      break;
    case 'staff': // pilgrim's staff
      line(-4 * u, 15 * u, 2 * u, -10 * u, A, 2.8);
      ctx.strokeStyle = A; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.arc(5 * u, -11 * u, 4.6 * u, Math.PI * 0.7, Math.PI * 2.15); ctx.stroke();
      dot(5 * u, -6 * u, 2 * u, M);
      line(-9 * u, 6 * u, 1 * u, 4 * u, M, 1.8);
      dot(-9 * u, 6 * u, 2.2 * u, M);
      break;
    case 'dawnbell': // dawn herald: a bell at first light
      ctx.beginPath(); ctx.moveTo(-9 * u, 8 * u); ctx.quadraticCurveTo(-9 * u, -6 * u, 0, -8 * u); ctx.quadraticCurveTo(9 * u, -6 * u, 9 * u, 8 * u); ctx.closePath(); fill(A);
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u; ctx.stroke();
      line(-11 * u, 10 * u, 11 * u, 10 * u, A, 2.6);
      dot(0, 13 * u, 2.6 * u, A);
      dot(0, -12 * u, 2 * u, M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.7 * u;
      for (const dx of [-13, 13]) { ctx.beginPath(); ctx.moveTo(dx * u, -12 * u); ctx.lineTo(dx * u, -6 * u); ctx.stroke(); }
      break;
    case 'bottle': // chart in a bottle: corked neck, a rolled chart inside
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-3 * u, -14 * u); ctx.lineTo(3 * u, -14 * u); ctx.lineTo(3 * u, -6 * u);
      ctx.quadraticCurveTo(9 * u, -2 * u, 9 * u, 5 * u); ctx.quadraticCurveTo(9 * u, 14 * u, 0, 14 * u);
      ctx.quadraticCurveTo(-9 * u, 14 * u, -9 * u, 5 * u); ctx.quadraticCurveTo(-9 * u, -2 * u, -3 * u, -6 * u); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = A; ctx.fillRect(-3.4 * u, -16.5 * u, 6.8 * u, 3.4 * u);
      ctx.strokeStyle = A; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.moveTo(-5 * u, 8 * u); ctx.quadraticCurveTo(0, 2 * u, 5 * u, 8 * u); ctx.stroke();
      dot(0, 4 * u, 1.8 * u, A);
      break;
    case 'harbourlantern': // breakwater lantern: a lamp on its harbour post
      line(0, 14 * u, 0, 2 * u, D, 3);
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-6.5 * u, -9.5 * u, 13 * u, 13 * u);
      dot(0, -3 * u, 3.4 * u, A);
      line(-8 * u, -11 * u, 8 * u, -11 * u, M, 2.4);
      line(0, -11 * u, 0, -14.5 * u, M, 2);
      line(-7 * u, 14 * u, 7 * u, 14 * u, M, 2.4);
      break;
    case 'saltstone': // salt psalm stone: stacked salt rhombi
      ctx.fillStyle = M;
      for (const [cx, cy, r] of [[0, -9, 5.5], [-5, 1, 6.5], [5.5, 2, 5]]) {
        ctx.beginPath(); ctx.moveTo(cx * u, (cy - r) * u); ctx.lineTo((cx + r * 0.8) * u, cy * u); ctx.lineTo(cx * u, (cy + r) * u); ctx.lineTo((cx - r * 0.8) * u, cy * u); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = A;
      for (const [cx, cy] of [[0, -9], [-5, 1], [5.5, 2]]) { ctx.fillRect((cx - 1) * u, (cy - 1) * u, 2 * u, 2 * u); }
      line(-9 * u, 13 * u, 9 * u, 13 * u, A, 2);
      break;
    case 'sextant': // drowned sextant: arc, two arms and a scope
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.arc(0, -12 * u, 15 * u, Math.PI * 0.25, Math.PI * 0.75); ctx.stroke();
      line(0, -12 * u, -10 * u, 10 * u, M, 2.2);
      line(0, -12 * u, 10 * u, 10 * u, M, 2.2);
      line(-10 * u, 10 * u, 10 * u, 10 * u, A, 1.6);
      line(-2 * u, -12 * u, 8 * u, 2 * u, A, 1.8);
      dot(0, -12 * u, 2.4 * u, A);
      break;
    case 'kelp': // kelp mantle: three waving fronds with holdfast bulbs
      ctx.strokeStyle = M; ctx.lineWidth = 2.6 * u;
      for (const dx of [-8, 0, 8]) {
        ctx.beginPath(); ctx.moveTo(dx * u, 13 * u);
        ctx.quadraticCurveTo((dx - 4) * u, 2 * u, dx * u, -6 * u);
        ctx.quadraticCurveTo((dx + 4) * u, -11 * u, dx * u, -14 * u); ctx.stroke();
      }
      dot(-8 * u, 13 * u, 2.6 * u, A); dot(0, 13 * u, 2.6 * u, A); dot(8 * u, 13 * u, 2.6 * u, A);
      dot(-4 * u, -2 * u, 1.7 * u, A); dot(5 * u, -8 * u, 1.7 * u, A);
      break;
    case 'estuarypearl': // estuary pearl: a pearl in an open shell
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, 8 * u); ctx.quadraticCurveTo(0, -4 * u, 12 * u, 8 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12 * u, 8 * u); ctx.quadraticCurveTo(0, 16 * u, 12 * u, 8 * u); ctx.stroke();
      for (const dx of [-7, 0, 7]) line(dx * u, 6.5 * u, dx * 0.7 * u, 0.5 * u, M, 1.4);
      dot(0, 3 * u, 4.4 * u, A);
      dot(-1.4 * u, 1.4 * u, 1.4 * u, '#FFFFFF');
      break;
    case 'slagbell': // slag choir bell: a heavy bell, slag dripping off its rim
      ctx.beginPath(); ctx.moveTo(-8 * u, 6 * u); ctx.quadraticCurveTo(-8 * u, -8 * u, 0, -9 * u); ctx.quadraticCurveTo(8 * u, -8 * u, 8 * u, 6 * u); ctx.closePath(); fill(M);
      ctx.fillStyle = A; ctx.fillRect(-10 * u, 6 * u, 20 * u, 3 * u);
      ctx.fillStyle = M;
      for (const dx of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo((dx - 1.6) * u, 9 * u); ctx.lineTo((dx + 1.6) * u, 9 * u); ctx.lineTo(dx * u, 13.5 * u); ctx.closePath(); ctx.fill(); }
      dot(0, -12 * u, 2.2 * u, A);
      dot(0, 1 * u, 2.4 * u, D);
      break;
    case 'flute': // vent song flute: a long tube, six stops, a singing end
      ctx.save(); ctx.rotate(-0.5);
      ctx.fillStyle = M; ctx.fillRect(-14 * u, -2.6 * u, 28 * u, 5.2 * u);
      ctx.fillStyle = A; ctx.fillRect(-14 * u, -2.6 * u, 4 * u, 5.2 * u);
      ctx.fillStyle = D;
      for (const dx of [-4, 1, 6, 11]) { ctx.beginPath(); ctx.arc(dx * u, 0, 1.5 * u, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = A; ctx.lineWidth = 1.5 * u;
      for (const [dx, dy] of [[11, -9], [14, -5]]) { ctx.beginPath(); ctx.arc(dx * u, dy * u, 2.6 * u, -0.4, Math.PI * 0.9); ctx.stroke(); }
      break;
    case 'pyreseal': // pyre seal: a stamp whose face is a flame
      line(0, -14 * u, 0, -7 * u, M, 3.4);
      ring(0, 2 * u, 9 * u, M, 2.4);
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(0, -4 * u); ctx.quadraticCurveTo(4.5 * u, 1 * u, 3 * u, 5 * u);
      ctx.quadraticCurveTo(1.6 * u, 8.4 * u, 0, 8.6 * u); ctx.quadraticCurveTo(-1.6 * u, 8.4 * u, -3 * u, 5 * u);
      ctx.quadraticCurveTo(-4.5 * u, 1 * u, 0, -4 * u); ctx.fill();
      line(-11 * u, 14 * u, 11 * u, 14 * u, M, 2);
      break;
    case 'furnaceheart': // furnace heart: a heart behind the grate bars
      ctx.strokeStyle = A; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(0, 11 * u);
      ctx.quadraticCurveTo(-13 * u, 1 * u, -9 * u, -6 * u); ctx.quadraticCurveTo(-5 * u, -11 * u, 0, -5 * u);
      ctx.quadraticCurveTo(5 * u, -11 * u, 9 * u, -6 * u); ctx.quadraticCurveTo(13 * u, 1 * u, 0, 11 * u); ctx.stroke();
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u;
      for (const dx of [-6, 0, 6]) line(dx * u, -9 * u, dx * u, 12 * u, M, 1.8);
      line(-11 * u, -2 * u, 11 * u, -2 * u, M, 1.8);
      break;
    case 'diadem': // ashen diadem: a band with three points and dark gems
      ctx.strokeStyle = M; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, 8 * u); ctx.lineTo(-12 * u, -2 * u); ctx.lineTo(-6 * u, 3 * u); ctx.lineTo(0, -9 * u); ctx.lineTo(6 * u, 3 * u); ctx.lineTo(12 * u, -2 * u); ctx.lineTo(12 * u, 8 * u); ctx.closePath(); ctx.stroke();
      dot(0, -1 * u, 2.2 * u, A); dot(-8 * u, 4 * u, 1.7 * u, A); dot(8 * u, 4 * u, 1.7 * u, A);
      line(-12 * u, 11.5 * u, 12 * u, 11.5 * u, A, 1.8);
      break;
    case 'coalpsalm': // coal psalm: a coal lump, its cracks glowing with script
      ctx.beginPath(); ctx.moveTo(-10 * u, 10 * u); ctx.lineTo(-12 * u, -3 * u); ctx.lineTo(-4 * u, -11 * u); ctx.lineTo(7 * u, -9 * u); ctx.lineTo(12 * u, 2 * u); ctx.lineTo(8 * u, 11 * u); ctx.closePath(); fill(D);
      ctx.strokeStyle = M; ctx.lineWidth = 1.8 * u; ctx.stroke();
      ctx.strokeStyle = A; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.moveTo(-7 * u, -2 * u); ctx.lineTo(-1 * u, 1 * u); ctx.lineTo(-2 * u, 6 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4 * u, -6 * u); ctx.lineTo(3 * u, 0); ctx.lineTo(7 * u, 4 * u); ctx.stroke();
      break;
    case 'sleetpsalm': // sleet psalm: a cloud letting fall its written sleet
      ctx.fillStyle = M;
      ctx.beginPath(); ctx.arc(-5 * u, -7 * u, 5.5 * u, 0, Math.PI * 2); ctx.arc(3 * u, -8 * u, 6.5 * u, 0, Math.PI * 2); ctx.arc(9 * u, -6 * u, 4.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      for (const dx of [-8, -2, 4, 10]) { ctx.beginPath(); ctx.moveTo(dx * u, 1 * u); ctx.lineTo((dx - 3) * u, 9 * u); ctx.stroke(); }
      dot(-6 * u, 12.5 * u, 1.5 * u, A); dot(3 * u, 12.5 * u, 1.5 * u, A);
      break;
    case 'undericelantern': // under-ice lantern: a lamp frozen inside a shard
      ctx.beginPath(); ctx.moveTo(0, -15 * u); ctx.lineTo(9 * u, 2 * u); ctx.lineTo(5 * u, 13 * u); ctx.lineTo(-5 * u, 13 * u); ctx.lineTo(-9 * u, 2 * u); ctx.closePath();
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.stroke();
      dot(0, 3 * u, 3.6 * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.3 * u;
      ctx.beginPath(); ctx.moveTo(0, -15 * u); ctx.lineTo(0, -1 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9 * u, 2 * u); ctx.lineTo(-3 * u, 5 * u); ctx.stroke();
      break;
    case 'glacierheart': // glacier heart: a faceted heart of ice
      ctx.beginPath(); ctx.moveTo(0, 12 * u);
      ctx.quadraticCurveTo(-13 * u, 1 * u, -9 * u, -6 * u); ctx.quadraticCurveTo(-5 * u, -11 * u, 0, -5 * u);
      ctx.quadraticCurveTo(5 * u, -11 * u, 9 * u, -6 * u); ctx.quadraticCurveTo(13 * u, 1 * u, 0, 12 * u);
      fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.3 * u;
      ctx.beginPath(); ctx.moveTo(0, -5 * u); ctx.lineTo(0, 12 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-9 * u, -6 * u); ctx.lineTo(0, -1 * u); ctx.lineTo(9 * u, -6 * u); ctx.stroke();
      dot(-4 * u, -7.5 * u, 1.5 * u, '#FFFFFF');
      break;
    case 'rimeflute': // rime flute: a frost-tipped flute lying in the cold
      ctx.save(); ctx.rotate(0.28);
      ctx.fillStyle = M; ctx.fillRect(-14 * u, -2.4 * u, 28 * u, 4.8 * u);
      ctx.fillStyle = D;
      for (const dx of [-5, 0, 5, 10]) { ctx.beginPath(); ctx.arc(dx * u, 0, 1.4 * u, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = A;
      for (const [dx, dy] of [[-11, -8], [12, 7], [6, -11]]) {
        ctx.beginPath(); ctx.moveTo(dx * u, (dy - 3) * u); ctx.lineTo((dx + 1.8) * u, dy * u); ctx.lineTo(dx * u, (dy + 3) * u); ctx.lineTo((dx - 1.8) * u, dy * u); ctx.closePath(); ctx.fill();
      }
      break;
    case 'frostdiadem': // frost diadem: a band with icicles for points
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, -4 * u); ctx.lineTo(12 * u, -4 * u); ctx.lineTo(12 * u, 2 * u); ctx.lineTo(-12 * u, 2 * u); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = M;
      for (const dx of [-9, -3, 3, 9]) { ctx.beginPath(); ctx.moveTo((dx - 2) * u, 2 * u); ctx.lineTo((dx + 2) * u, 2 * u); ctx.lineTo(dx * u, (dx % 2 === 0 ? 13 : 10) * u); ctx.closePath(); ctx.fill(); }
      dot(0, -8 * u, 2.4 * u, A); dot(-8 * u, -1 * u, 1.5 * u, A); dot(8 * u, -1 * u, 1.5 * u, A);
      break;
    case 'deepstone': // deep choir stone: strata of the deep, band on band
      ctx.fillStyle = M; ctx.fillRect(-8 * u, -13 * u, 16 * u, 26 * u);
      ctx.fillStyle = D;
      for (const dy of [-6, 1, 8]) ctx.fillRect(-8 * u, dy * u, 16 * u, 2.2 * u);
      ctx.fillStyle = A;
      for (const dy of [-9.5, -2.5, 4.5]) ctx.fillRect(-5 * u, dy * u, 10 * u, 1.6 * u);
      ctx.strokeStyle = A; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.arc(0, 0, 15.5 * u, -0.7, 0.7); ctx.stroke();
      break;
    case 'fern': // fern psalm: one frond, leaflets paired down the stem
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(0, 14 * u); ctx.quadraticCurveTo(1 * u, 0, 0, -14 * u); ctx.stroke();
      ctx.lineWidth = 1.6 * u;
      for (let i = 0; i < 6; i += 1) {
        const yy = (9 - i * 3.6) * u; const len = (11 - i * 1.5) * u;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.quadraticCurveTo(-len * 0.6, yy - 2 * u, -len, yy - 4.5 * u); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.quadraticCurveTo(len * 0.6, yy - 2 * u, len, yy - 4.5 * u); ctx.stroke();
      }
      dot(0, -14 * u, 1.8 * u, A);
      break;
    case 'orchardkey': // orchard keeper's key: a leaf for a bow
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-8 * u, -8 * u); ctx.quadraticCurveTo(-14 * u, -14 * u, -6 * u, -13 * u); ctx.quadraticCurveTo(1 * u, -12 * u, -2 * u, -5 * u); ctx.closePath(); ctx.stroke();
      line(-3 * u, -6 * u, 8 * u, 6 * u, M, 2.6);
      line(8 * u, 6 * u, 12 * u, 3 * u, M, 2.2);
      line(5.5 * u, 3.5 * u, 9 * u, 8 * u, M, 2.2);
      dot(-7 * u, -9 * u, 1.6 * u, A);
      break;
    case 'vinechart': // vine chart: a chart the vine has overgrown
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-11 * u, -9 * u, 22 * u, 18 * u);
      ctx.strokeStyle = A; ctx.lineWidth = 1.2 * u;
      ctx.beginPath(); ctx.moveTo(-7 * u, 3 * u); ctx.lineTo(-2 * u, -3 * u); ctx.lineTo(3 * u, 1 * u); ctx.lineTo(7 * u, -5 * u); ctx.stroke();
      ctx.strokeStyle = M; ctx.lineWidth = 1.7 * u;
      ctx.beginPath(); ctx.moveTo(-11 * u, 9 * u); ctx.quadraticCurveTo(-4 * u, 15 * u, 3 * u, 10 * u); ctx.quadraticCurveTo(8 * u, 7 * u, 11 * u, 11 * u); ctx.stroke();
      dot(3 * u, 10 * u, 1.8 * u, A); dot(-5 * u, 12 * u, 1.5 * u, A);
      break;
    case 'deworb': // dew orb: a sphere beaded with morning dew
      ring(0, 0, 9.5 * u, M, 2.2);
      dot(-3 * u, -3 * u, 2 * u, '#FFFFFF');
      for (const [dx, dy, r] of [[-11, 6, 2.2], [11, 5, 2.6], [8, -10, 1.9], [-9, -9, 1.6], [0, 12.5, 2.2]]) dot(dx * u, dy * u, r * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.3 * u;
      ctx.beginPath(); ctx.arc(0, 0, 6 * u, Math.PI * 0.9, Math.PI * 1.5); ctx.stroke();
      break;
    case 'thorndiadem': // thorn diadem: a band grown over with thorns
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, 9 * u); ctx.quadraticCurveTo(0, 3 * u, 12 * u, 9 * u); ctx.lineTo(12 * u, 13 * u); ctx.lineTo(-12 * u, 13 * u); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = A;
      for (const dx of [-9, -4.5, 0, 4.5, 9]) { ctx.beginPath(); ctx.moveTo((dx - 1.8) * u, 5 * u); ctx.lineTo((dx + 1.8) * u, 5 * u); ctx.lineTo(dx * u, -6 * u); ctx.closePath(); ctx.fill(); }
      dot(0, 9.5 * u, 1.8 * u, D);
      break;
    case 'pollenpsalm': // pollen psalm: a flower head shaking out its gold
      dot(0, 0, 3.4 * u, A);
      ctx.fillStyle = M;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 6.4 * u, Math.sin(a) * 6.4 * u, 2.9 * u, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = A;
      for (const [dx, dy] of [[-12, -9], [12, -7], [-13, 6], [13, 9], [4, -13]]) dot(dx * u, dy * u, 1.4 * u, A);
      break;
    case 'archivepsalm': // archive psalm: a drawer of the great archive
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u; ctx.strokeRect(-12 * u, -10 * u, 24 * u, 20 * u);
      line(-12 * u, -3 * u, 12 * u, -3 * u, M, 1.6);
      line(-12 * u, 4 * u, 12 * u, 4 * u, M, 1.6);
      ctx.fillStyle = A; ctx.fillRect(-4 * u, -8 * u, 8 * u, 3 * u);
      dot(0, 0.5 * u, 1.7 * u, A); dot(0, 7.5 * u, 1.7 * u, A);
      break;
    case 'echostone': // echo stone: a small stone, a large answer
      ctx.beginPath(); ctx.moveTo(-4 * u, 12 * u); ctx.lineTo(-4 * u, -6 * u); ctx.quadraticCurveTo(0, -10 * u, 4 * u, -6 * u); ctx.lineTo(4 * u, 12 * u); ctx.closePath(); fill(M);
      dot(0, -1 * u, 1.8 * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.6 * u;
      for (const r of [8.5, 12.5]) { ctx.beginPath(); ctx.arc(0, 1 * u, r * u, -0.9, 0.9); ctx.stroke(); }
      break;
    case 'secondplate': // second chart plate: a disc within a disc, one star
      ring(0, 0, 12.5 * u, M, 2.2);
      ring(0, 0, 7.5 * u, M, 1.6);
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(0, -4.6 * u); ctx.lineTo(1.4 * u, -1.4 * u); ctx.lineTo(4.6 * u, -1.2 * u); ctx.lineTo(2.2 * u, 0.9 * u); ctx.lineTo(2.9 * u, 4.2 * u); ctx.lineTo(0, 2.4 * u); ctx.lineTo(-2.9 * u, 4.2 * u); ctx.lineTo(-2.2 * u, 0.9 * u); ctx.lineTo(-4.6 * u, -1.2 * u); ctx.lineTo(-1.4 * u, -1.4 * u); ctx.closePath(); ctx.fill();
      dot(9 * u, -9 * u, 1.5 * u, A);
      break;
    case 'pilgrimseal': // pilgrim's seal: a staff pressed into wax
      ring(0, 0, 11 * u, M, 2.4);
      line(0, -7 * u, 0, 7 * u, A, 2.2);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      ctx.beginPath(); ctx.arc(0, -7 * u, 3 * u, Math.PI, Math.PI * 2); ctx.stroke();
      dot(-4.5 * u, 5 * u, 1.5 * u, A); dot(4.5 * u, 5 * u, 1.5 * u, A);
      break;
    case 'ghostlantern': // ghost lantern: a lamp with something pale inside
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-6 * u, -6 * u, 12 * u, 15 * u);
      line(-8 * u, -8 * u, 8 * u, -8 * u, M, 2.2);
      line(0, -8 * u, 0, -12 * u, M, 1.8);
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(-3.4 * u, 5 * u); ctx.lineTo(-3.4 * u, -2 * u); ctx.quadraticCurveTo(0, -5.4 * u, 3.4 * u, -2 * u); ctx.lineTo(3.4 * u, 5 * u);
      ctx.lineTo(1.2 * u, 2.8 * u); ctx.lineTo(0, 5 * u); ctx.lineTo(-1.2 * u, 2.8 * u); ctx.closePath(); ctx.fill();
      line(-8 * u, 12 * u, 8 * u, 12 * u, M, 2.2);
      break;
    case 'startablet': // star tablet: a tablet engraved with one star
      ctx.fillStyle = M; ctx.fillRect(-9 * u, -12 * u, 18 * u, 24 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.4 * u; ctx.strokeRect(-6 * u, -9 * u, 12 * u, 18 * u);
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(0, -6 * u); ctx.lineTo(1.8 * u, -1.8 * u); ctx.lineTo(6 * u, -1.6 * u); ctx.lineTo(2.8 * u, 1.2 * u); ctx.lineTo(3.8 * u, 5.6 * u); ctx.lineTo(0, 3.2 * u); ctx.lineTo(-3.8 * u, 5.6 * u); ctx.lineTo(-2.8 * u, 1.2 * u); ctx.lineTo(-6 * u, -1.6 * u); ctx.lineTo(-1.8 * u, -1.8 * u); ctx.closePath(); ctx.fill();
      break;
    case 'cometshard': // comet psalm shard: a shard with a comet's tail
      ctx.beginPath(); ctx.moveTo(6 * u, -6 * u); ctx.lineTo(11 * u, 2 * u); ctx.lineTo(4 * u, 8 * u); ctx.lineTo(-1 * u, 0); ctx.closePath(); fill(M);
      dot(5.5 * u, 0.5 * u, 1.8 * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      for (const dy of [-6, -1.5, 3]) { ctx.beginPath(); ctx.moveTo(0, dy * u); ctx.lineTo(-11 * u, (dy - 4) * u); ctx.stroke(); }
      break;
    case 'widowlantern': // widow's lantern: a lamp under a mourning drape
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-5.5 * u, -3 * u, 11 * u, 13 * u);
      dot(0, 3.5 * u, 3 * u, A);
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-10 * u, -12 * u); ctx.quadraticCurveTo(0, -6 * u, 10 * u, -12 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10 * u, -12 * u); ctx.quadraticCurveTo(-8 * u, -2 * u, -9 * u, 6 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10 * u, -12 * u); ctx.quadraticCurveTo(8 * u, -2 * u, 9 * u, 6 * u); ctx.stroke();
      line(-7 * u, 13 * u, 7 * u, 13 * u, M, 2);
      break;
    case 'rustpsalm': // rust psalm: a corroded plate, the words still on it
      ctx.fillStyle = M; ctx.fillRect(-11 * u, -8 * u, 22 * u, 16 * u);
      ctx.fillStyle = D;
      for (const [dx, dy, r] of [[-8, -5, 2], [7, -6, 1.6], [9, 5, 2.2], [-6, 6, 1.5]]) { ctx.beginPath(); ctx.arc(dx * u, dy * u, r * u, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = A;
      for (const dy of [-2.5, 1.5]) ctx.fillRect(-6 * u, dy * u, 12 * u, 1.6 * u);
      break;
    case 'gravestone': // grave orbit stone: a slab that never came down
      ctx.beginPath(); ctx.moveTo(-8 * u, 12 * u); ctx.lineTo(-8 * u, -4 * u); ctx.quadraticCurveTo(0, -13 * u, 8 * u, -4 * u); ctx.lineTo(8 * u, 12 * u); ctx.closePath(); fill(M);
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      line(0, -6 * u, 0, 2 * u, A, 1.8);
      line(-3.4 * u, -2.6 * u, 3.4 * u, -2.6 * u, A, 1.8);
      line(-5 * u, 8 * u, 5 * u, 8 * u, D, 1.6);
      break;
    case 'manifest': // ashen manifest: the list itself, sealed in ash
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-8 * u, -12 * u, 16 * u, 24 * u);
      ctx.strokeStyle = A; ctx.lineWidth = 1.3 * u;
      for (const dy of [-7, -3, 1]) { ctx.beginPath(); ctx.moveTo(-5 * u, dy * u); ctx.lineTo(5 * u, dy * u); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-5 * u, 5 * u); ctx.lineTo(1 * u, 5 * u); ctx.stroke();
      dot(4.5 * u, 8 * u, 2.6 * u, A);
      ring(4.5 * u, 8 * u, 3.8 * u, M, 1.2);
      break;
    case 'palebell': // pale psalm bell: a bell with the crack it died of
      ctx.beginPath(); ctx.moveTo(-8.5 * u, 7 * u); ctx.quadraticCurveTo(-8.5 * u, -7 * u, 0, -8.5 * u); ctx.quadraticCurveTo(8.5 * u, -7 * u, 8.5 * u, 7 * u); ctx.closePath(); fill(M);
      ctx.fillStyle = A; ctx.fillRect(-10.5 * u, 7 * u, 21 * u, 3 * u);
      dot(0, 12.5 * u, 2.4 * u, A);
      ctx.strokeStyle = D; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(2 * u, -8 * u); ctx.lineTo(0.5 * u, -3 * u); ctx.lineTo(3 * u, 1 * u); ctx.lineTo(1.5 * u, 6 * u); ctx.stroke();
      break;
    case 'depotseal': // depot seal: a hex seal over the depot door
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; const px2 = Math.cos(a) * 11 * u, py2 = Math.sin(a) * 11 * u; if (i === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2); }
      ctx.closePath(); ctx.stroke();
      ring(0, 0, 5.5 * u, A, 1.8);
      dot(0, 0, 1.8 * u, A);
      break;
    case 'vial': // cold psalm vial: a narrow vial, the cold still in it
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(-2.6 * u, -12 * u); ctx.lineTo(2.6 * u, -12 * u); ctx.lineTo(2.6 * u, -5 * u);
      ctx.quadraticCurveTo(6.5 * u, 0, 6.5 * u, 6 * u); ctx.quadraticCurveTo(6.5 * u, 12.5 * u, 0, 12.5 * u);
      ctx.quadraticCurveTo(-6.5 * u, 12.5 * u, -6.5 * u, 6 * u); ctx.quadraticCurveTo(-6.5 * u, 0, -2.6 * u, -5 * u); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = A; ctx.globalAlpha = 0.75; ctx.fillRect(-5 * u, 3 * u, 10 * u, 8 * u); ctx.globalAlpha = 1;
      ctx.fillStyle = M; ctx.fillRect(-3.6 * u, -14.5 * u, 7.2 * u, 2.8 * u);
      break;
    case 'reservelantern': // reserve lantern: a lamp with the reserve cross
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u; ctx.strokeRect(-6.5 * u, -8 * u, 13 * u, 16 * u);
      line(-8.5 * u, -10.5 * u, 8.5 * u, -10.5 * u, M, 2.2);
      line(-8.5 * u, 10.5 * u, 8.5 * u, 10.5 * u, M, 2.2);
      ctx.strokeStyle = A; ctx.lineWidth = 2 * u;
      line(0, -4.5 * u, 0, 4.5 * u, A, 2);
      line(-3.4 * u, -1 * u, 3.4 * u, -1 * u, A, 2);
      break;
    case 'lastcell': // last cell: one canister, one bar of charge left
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u; ctx.strokeRect(-6 * u, -11 * u, 12 * u, 22 * u);
      line(-3 * u, -13.5 * u, 3 * u, -13.5 * u, M, 2.4);
      ctx.fillStyle = A; ctx.fillRect(-3.6 * u, 4.5 * u, 7.2 * u, 4.4 * u);
      ctx.strokeStyle = D; ctx.lineWidth = 1.2 * u;
      for (const dy of [-6, -1]) { ctx.beginPath(); ctx.moveTo(-3.6 * u, dy * u); ctx.lineTo(3.6 * u, dy * u); ctx.stroke(); }
      break;
    case 'pantrypsalm': // pantry psalm: a sealed jar with the psalm band
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(-4 * u, -11 * u); ctx.lineTo(4 * u, -11 * u); ctx.lineTo(4 * u, -7 * u);
      ctx.quadraticCurveTo(9 * u, -3 * u, 9 * u, 3 * u); ctx.quadraticCurveTo(9 * u, 12 * u, 0, 12 * u);
      ctx.quadraticCurveTo(-9 * u, 12 * u, -9 * u, 3 * u); ctx.quadraticCurveTo(-9 * u, -3 * u, -4 * u, -7 * u); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = A; ctx.fillRect(-9 * u, -1 * u, 18 * u, 3.4 * u);
      ctx.fillStyle = M; ctx.fillRect(-5 * u, -13.5 * u, 10 * u, 2.8 * u);
      dot(0, 6.5 * u, 1.7 * u, A);
      break;
    case 'vaultcoil': // vault coil: a coil wound inside the vault ring
      ring(0, 0, 13 * u, M, 2);
      ctx.strokeStyle = A; ctx.lineWidth = 1.9 * u;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 5.2; a += 0.25) { const r = (1.6 + a * 0.62) * u; const px2 = Math.cos(a) * r, py2 = Math.sin(a) * r; if (a === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2); }
      ctx.stroke();
      dot(0, 0, 1.6 * u, A);
      break;
    case 'gatepsalm': // gate psalm: two posts and the arch between them
      ctx.fillStyle = M;
      ctx.fillRect(-11 * u, -8 * u, 4.5 * u, 20 * u);
      ctx.fillRect(6.5 * u, -8 * u, 4.5 * u, 20 * u);
      ctx.strokeStyle = M; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.arc(0, -8 * u, 8.7 * u, Math.PI, Math.PI * 2); ctx.stroke();
      dot(0, -8 * u, 2.6 * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.arc(0, -8 * u, 4.6 * u, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      line(-13 * u, 13.5 * u, 13 * u, 13.5 * u, M, 2);
      break;
    case 'firstbell': // first light bell: a bell under the first rays
      ctx.strokeStyle = A; ctx.lineWidth = 1.7 * u;
      for (const dx of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(dx * u, -14 * u); ctx.lineTo(dx * u, -10.5 * u); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-8 * u, 5 * u); ctx.quadraticCurveTo(-8 * u, -6 * u, 0, -7 * u); ctx.quadraticCurveTo(8 * u, -6 * u, 8 * u, 5 * u); ctx.closePath(); fill(M);
      ctx.fillStyle = A; ctx.fillRect(-10 * u, 5 * u, 20 * u, 3 * u);
      dot(0, 11.5 * u, 2.4 * u, A);
      break;
    case 'hearthstone': // hearth stone: a stone arch with the fire kept in it
      ctx.strokeStyle = M; ctx.lineWidth = 2.6 * u;
      ctx.beginPath(); ctx.moveTo(-11 * u, 12 * u); ctx.lineTo(-11 * u, -2 * u); ctx.quadraticCurveTo(0, -13 * u, 11 * u, -2 * u); ctx.lineTo(11 * u, 12 * u); ctx.stroke();
      ctx.fillStyle = A;
      ctx.beginPath(); ctx.moveTo(0, -3 * u); ctx.quadraticCurveTo(4.6 * u, 3 * u, 3 * u, 7.6 * u);
      ctx.quadraticCurveTo(1.5 * u, 10.6 * u, 0, 10.8 * u); ctx.quadraticCurveTo(-1.5 * u, 10.6 * u, -3 * u, 7.6 * u);
      ctx.quadraticCurveTo(-4.6 * u, 3 * u, 0, -3 * u); ctx.fill();
      line(-13 * u, 13.5 * u, 13 * u, 13.5 * u, M, 2);
      break;
    case 'dawndiadem': // dawn diadem: a band the sun rises out of
      ctx.strokeStyle = M; ctx.lineWidth = 2.2 * u;
      ctx.beginPath(); ctx.moveTo(-12 * u, 10 * u); ctx.lineTo(-12 * u, 2 * u); ctx.quadraticCurveTo(0, 7 * u, 12 * u, 2 * u); ctx.lineTo(12 * u, 10 * u); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = A; ctx.lineWidth = 1.8 * u;
      for (const dx of [-8, -4, 0, 4, 8]) { ctx.beginPath(); ctx.moveTo(dx * u, -2 * u); ctx.lineTo(dx * u, -7 * u); ctx.stroke(); }
      dot(0, 0.5 * u, 2.6 * u, A);
      break;
    case 'pilgrimspsalm': // pilgrim's psalm: an open book, a staff for a bookmark
      ctx.strokeStyle = M; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(0, -6 * u); ctx.quadraticCurveTo(-7 * u, -9 * u, -12 * u, -7 * u); ctx.lineTo(-12 * u, 8 * u); ctx.quadraticCurveTo(-6 * u, 6 * u, 0, 9 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -6 * u); ctx.quadraticCurveTo(7 * u, -9 * u, 12 * u, -7 * u); ctx.lineTo(12 * u, 8 * u); ctx.quadraticCurveTo(6 * u, 6 * u, 0, 9 * u); ctx.stroke();
      line(0, -6 * u, 0, 9 * u, M, 1.6);
      ctx.strokeStyle = A; ctx.lineWidth = 1.2 * u;
      for (const dy of [-3, 1]) { ctx.beginPath(); ctx.moveTo(-9 * u, dy * u); ctx.lineTo(-2.5 * u, (dy - 1) * u); ctx.stroke(); ctx.beginPath(); ctx.moveTo(2.5 * u, (dy - 1) * u); ctx.lineTo(9 * u, dy * u); ctx.stroke(); }
      line(0, -12 * u, 0, -6 * u, A, 2);
      break;
    case 'answeringbell': // answering bell: a bell that rings back
      ctx.beginPath(); ctx.moveTo(-7.5 * u, 6 * u); ctx.quadraticCurveTo(-7.5 * u, -6 * u, 0, -7.5 * u); ctx.quadraticCurveTo(7.5 * u, -6 * u, 7.5 * u, 6 * u); ctx.closePath(); fill(M);
      ctx.fillStyle = A; ctx.fillRect(-9.5 * u, 6 * u, 19 * u, 2.8 * u);
      dot(0, 11.5 * u, 2.2 * u, A);
      ctx.strokeStyle = A; ctx.lineWidth = 1.6 * u;
      for (const r of [11.5, 15]) {
        ctx.beginPath(); ctx.arc(0, 0, r * u, -2.5, -0.65); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, r * u, Math.PI + 0.65, Math.PI + 2.5); ctx.stroke();
      }
      break;
    default: // fallback: a plain shard
      ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.lineTo(6 * u, 6 * u); ctx.lineTo(0, 14 * u); ctx.lineTo(-6 * u, 6 * u); ctx.closePath(); fill(M);
  }
  ctx.restore();
}


// ---- decision card ----------------------------------------------------------
function drawDecision(ctx, state) {
  if (!state.decision) return;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620, h = 330;
  const x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2 - 20;
  panel(ctx, x, y, w, h, PALETTE.gold);
  // The decision's title rides the top edge as a chevron banner tab, sized
  // to the title itself.
  ctx.font = FONT(16);
  const tabW = Math.min(w - 60, ctx.measureText(state.decision.title).width + 72);
  bannerPlate(ctx, x + w / 2, y, tabW, 30, PALETTE.gold);
  text(ctx, state.decision.title, x + w / 2, y + 6, FONT(16), PALETTE.gold, 'center');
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
  if (state.flightView && !state.decision && !state.card && !state.showAtlas) {
    drawFlightView(ctx, state);
    if (state.flash > 0) {
      ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    return;
  }
  drawNebula(ctx, state);
  drawChart(ctx, state);
  // v4.13: the orbital chart carries no rails — the NAVIGATE list and
  // the SELECTED SITE card are gone from this frame, their truth folded
  // into the field itself (the plates carry the prices, the strip the
  // counts, the chip the chosen world). Every other frame keeps its
  // rails, line for line.
  if (!state.orbital) {
    drawLeftPanel(ctx, state);
    drawRightPanel(ctx, state);
  }
  if (state.orbital) drawHudPills(ctx, state); else drawHud(ctx, state);
  drawShop(ctx, state);
  drawDiscoveryCard(ctx, state);
  if (state.showAtlas) drawAtlasPanel(ctx, state);
  drawDecision(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
