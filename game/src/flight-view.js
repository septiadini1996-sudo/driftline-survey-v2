// DRIFTLINE — flight-view.js
// THE FLIGHT VIEW: the survey flown as a scene, not a chart. The same world,
// the same Kestrel, the same numbers — drawn as a cinematic camera ride with
// a light HUD: fuel and hull top-left, the gate countdown top-centre, survey
// data and the standing grade top-right, a radar scope bottom-left, one scan
// card bottom-right, the ship's portrait and the four flight keys along the
// bottom. The chart keeps its panels; this view is for flying. A player
// reaches it with V and returns with V. Nothing here invents state: every
// number on the glass is read off the game the chart is playing.
import { VIEW, WORLD, PALETTE, ECON, SHIP_DRAW } from './config.js';
import { drawSprite, sprite, siteSpriteKey } from './sprites.js';
import { discoveryCount } from './discoveries.js';
import { gradeFor } from './economy.js';
import { frontXAt, sitesStanding } from './storm.js';

const Z = 1.7; // the flight camera's closeness: worlds and the ship loom large
const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;
const VEILED_KEYS = ['veiled1', 'veiled2', 'veiled3', 'veiled4'];

function txt(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** An angular glass plate, corners cut the way the reference frames cut them. */
function chip(ctx, x, y, w, h, cut = 12) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, PALETTE.glassHi);
  g.addColorStop(1, PALETTE.glassLo);
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut); ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h); ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut); ctx.lineTo(x + cut, y);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = PALETTE.glassEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // ONE SUN (the v4 grade): the flight glass is lit by the same westering
  // sun as every other surface in the game — the warm pool in the top-left,
  // the nebula's indigo shade along the lower right.
  ctx.save();
  ctx.clip();
  const sunPool = ctx.createRadialGradient(x + w * 0.10, y + h * 0.05, 4, x + w * 0.10, y + h * 0.05, Math.max(w, h) * 0.9);
  sunPool.addColorStop(0, 'rgba(255, 176, 84, 0.13)');
  sunPool.addColorStop(0.55, 'rgba(255, 140, 50, 0.045)');
  sunPool.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = sunPool;
  ctx.fillRect(x, y, w, h);
  const duskShade = ctx.createLinearGradient(x, y, x + w, y + h);
  duskShade.addColorStop(0.55, 'rgba(16, 6, 44, 0)');
  duskShade.addColorStop(1, 'rgba(16, 6, 44, 0.20)');
  ctx.fillStyle = duskShade;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** A soft radial halo, centred, fading to nothing at r. */
function halo(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A deterministic 0..1 hash — the painter's seeded hand (v4.1). */
function hs(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

/** A painted cloud bank (v4.1): a seeded cluster of soft puffs, irregular
 *  at the edges the way paint is — never one smooth radial wash. */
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

/** Seat a painted world in the one sun (v4.1): warm light breathing on the
 *  west limb, the indigo terminator gathering over the east, a lit rim. */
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

// ---- the painted instruments --------------------------------------------------
// The HUD's icons, redrawn as instruments rather than glyphs (owner's
// verdict, 6 Dec): every one keeps the flat drawing's centre and footprint
// — the same chips, the same numbers — but inside its own bounds it now
// carries what the painted world carries: gradient metal, facet planes,
// bevels, ticks and a breath of glow. Code-drawn all through; no assets.

/** The fuel gauge: a grooved track, a gold-to-flame arc with a lit tip,
 *  an inside tick ring, a needle and a jewelled hub — inside r 24. */
function drawFuelGauge(ctx, x, y, pct) {
  const face = ctx.createRadialGradient(x - 5, y - 6, 3, x, y, 23.5);
  face.addColorStop(0, 'rgba(30, 90, 150, 0.50)');
  face.addColorStop(0.75, 'rgba(6, 28, 58, 0.55)');
  face.addColorStop(1, 'rgba(2, 10, 26, 0.65)');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, 23.5, 0, Math.PI * 2); ctx.fill();
  // The groove the arc runs in.
  ctx.strokeStyle = 'rgba(3, 12, 26, 0.9)';
  ctx.lineWidth = 5.5;
  ctx.beginPath(); ctx.arc(x, y, 19, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(140, 200, 245, 0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, 21.6, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
  // The fuel arc itself, gold running to hero orange, its tip lit.
  const a0 = -Math.PI / 2;
  const a1 = a0 + (pct / 100) * Math.PI * 2;
  const arc = ctx.createLinearGradient(x - 19, y - 19, x + 19, y + 19);
  arc.addColorStop(0, '#FFE066');
  arc.addColorStop(0.55, PALETTE.gold);
  arc.addColorStop(1, '#F97A1E');
  ctx.strokeStyle = arc;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, 19, a0, a1); ctx.stroke();
  ctx.lineCap = 'butt';
  const tx = x + Math.cos(a1) * 19;
  const ty = y + Math.sin(a1) * 19;
  halo(ctx, tx, ty, 9, 'rgba(245, 198, 29, 0.45)');
  ctx.fillStyle = '#FFF3D6';
  ctx.beginPath(); ctx.arc(tx, ty, 2.2, 0, Math.PI * 2); ctx.fill();
  // The inside tick ring: twelve ticks, the quarters longer.
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 3 === 0;
    ctx.strokeStyle = long ? 'rgba(245, 198, 29, 0.85)' : 'rgba(217, 242, 251, 0.5)';
    ctx.lineWidth = long ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (long ? 8 : 9.6), y + Math.sin(a) * (long ? 8 : 9.6));
    ctx.lineTo(x + Math.cos(a) * 12.2, y + Math.sin(a) * 12.2);
    ctx.stroke();
  }
  // The needle, pale and slim, and its jewelled hub.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a1);
  ctx.fillStyle = 'rgba(217, 242, 251, 0.92)';
  ctx.beginPath();
  ctx.moveTo(14.5, 0); ctx.lineTo(-3.5, -2); ctx.lineTo(-3.5, 2);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const hub = ctx.createRadialGradient(x - 1.2, y - 1.2, 0.4, x, y, 4);
  hub.addColorStop(0, '#FFF3D6');
  hub.addColorStop(0.6, PALETTE.gold);
  hub.addColorStop(1, '#9A7410');
  ctx.fillStyle = hub;
  ctx.beginPath(); ctx.arc(x, y, 3.8, 0, Math.PI * 2); ctx.fill();
}

/** The gate clock: a minted emblem — gold bezel, rivets, tick ring and
 *  tapered hands telling the same time the flat lines told — inside r 15. */
function drawGateClock(ctx, x, y) {
  halo(ctx, x, y, 25, 'rgba(245, 198, 29, 0.15)');
  const bez = ctx.createLinearGradient(x - 14, y - 14, x + 14, y + 14);
  bez.addColorStop(0, '#FFE066');
  bez.addColorStop(0.5, PALETTE.gold);
  bez.addColorStop(1, '#8A6408');
  ctx.fillStyle = bez;
  ctx.beginPath(); ctx.arc(x, y, 14.5, 0, Math.PI * 2); ctx.fill();
  const face = ctx.createRadialGradient(x - 3.5, y - 4, 1.5, x, y, 12);
  face.addColorStop(0, '#14457E');
  face.addColorStop(0.8, '#081F3E');
  face.addColorStop(1, '#04142C');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, 11.8, 0, Math.PI * 2); ctx.fill();
  // Rivets at the bezel's diagonals.
  ctx.fillStyle = 'rgba(60, 42, 4, 0.85)';
  for (let i = 0; i < 4; i += 1) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 13.1, y + Math.sin(a) * 13.1, 1, 0, Math.PI * 2); ctx.fill();
  }
  // The tick ring: twelve ticks, the quarters gold and long.
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 3 === 0;
    ctx.strokeStyle = long ? PALETTE.gold : 'rgba(217, 242, 251, 0.55)';
    ctx.lineWidth = long ? 1.3 : 0.9;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (long ? 8 : 9.2), y + Math.sin(a) * (long ? 8 : 9.2));
    ctx.lineTo(x + Math.cos(a) * 10.8, y + Math.sin(a) * 10.8);
    ctx.stroke();
  }
  // The hands, tapered and filled: minute up, hour down-right, as before.
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(x, y - 9.2); ctx.lineTo(x - 1.5, y + 1); ctx.lineTo(x + 1.5, y + 1);
  ctx.closePath(); ctx.fill();
  const ha = Math.atan2(4, 7);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(ha) * 6.8, y + Math.sin(ha) * 6.8);
  ctx.lineTo(x + Math.cos(ha + 2.5) * 2.1, y + Math.sin(ha + 2.5) * 2.1);
  ctx.lineTo(x + Math.cos(ha - 2.5) * 2.1, y + Math.sin(ha - 2.5) * 2.1);
  ctx.closePath(); ctx.fill();
  const hub = ctx.createRadialGradient(x - 0.7, y - 0.7, 0.3, x, y, 2.6);
  hub.addColorStop(0, '#FFF3D6');
  hub.addColorStop(1, '#9A7410');
  ctx.fillStyle = hub;
  ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
}

/** The survey gem: a cut stone — table, crown and pavilion facets in
 *  light and shade planes, with one sparkle — in the flat diamond's box. */
function drawSurveyGem(ctx, x, y) {
  halo(ctx, x, y, 20, 'rgba(18, 181, 229, 0.20)');
  const P = {
    tl: [x - 10, y - 8], tr: [x + 10, y - 8], r: [x + 12.5, y - 1],
    b: [x, y + 12.5], l: [x - 12.5, y - 1], itl: [x - 6, y - 2], itr: [x + 6, y - 2],
  };
  const facet = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  };
  facet([P.tl, P.tr, P.r, P.b, P.l], '#0E86C2'); // the stone's body
  facet([P.tl, P.itl, P.l], '#5CC8F2'); // left crown, lit
  facet([P.tr, P.r, P.itr], '#0A5E8C'); // right crown, shaded
  facet([P.l, P.itl, P.b], '#2FA8DE'); // left pavilion
  facet([P.itl, P.itr, P.b], '#1273AC'); // centre pavilion
  facet([P.itr, P.r, P.b], '#083F66'); // right pavilion, deepest
  facet([P.tl, P.tr, P.itr, P.itl], '#DFF8FF'); // the table, catching the light
  ctx.strokeStyle = 'rgba(217, 242, 251, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(...P.tl); ctx.lineTo(...P.tr); ctx.lineTo(...P.r); ctx.lineTo(...P.b); ctx.lineTo(...P.l); ctx.closePath();
  ctx.moveTo(...P.l); ctx.lineTo(...P.itl); ctx.lineTo(...P.itr); ctx.lineTo(...P.r);
  ctx.moveTo(...P.itl); ctx.lineTo(...P.b); ctx.moveTo(...P.itr); ctx.lineTo(...P.b);
  ctx.stroke();
  // The sparkle, at the table's lit corner.
  const sx = x - 6.5; const sy = y - 5.5;
  halo(ctx, sx, sy, 7, 'rgba(255, 255, 255, 0.5)');
  ctx.fillStyle = '#FFFFFF';
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillRect(-0.7, -4.6, 1.4, 9.2);
  ctx.fillRect(-4.6, -0.7, 9.2, 1.4);
  ctx.restore();
}

/** The grade medallion: a bevelled hexagon over a shaded face, an inner
 *  ring, rivets at its vertices and the letter embossed — inside r 22. */
function drawGradeMedallion(ctx, x, y, letter) {
  halo(ctx, x, y, 28, 'rgba(245, 198, 29, 0.14)');
  const hex = (r) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  const bev = ctx.createLinearGradient(x - 21, y - 21, x + 21, y + 21);
  bev.addColorStop(0, '#FFE066');
  bev.addColorStop(0.5, PALETTE.gold);
  bev.addColorStop(1, '#8A6408');
  hex(21);
  ctx.fillStyle = bev;
  ctx.fill();
  const face = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, 17);
  face.addColorStop(0, '#103E6E');
  face.addColorStop(0.85, '#071E3C');
  face.addColorStop(1, '#04142C');
  hex(17.5);
  ctx.fillStyle = face;
  ctx.fill();
  hex(14.8);
  ctx.strokeStyle = 'rgba(255, 227, 130, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(60, 42, 4, 0.8)';
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * 19.2, y + Math.sin(a) * 19.2, 0.95, 0, Math.PI * 2); ctx.fill();
  }
  // The letter, embossed: a dark seat below, the bright face above.
  txt(ctx, letter, x, y + 9.2, SANS(19), 'rgba(40, 28, 2, 0.9)', 'center');
  txt(ctx, letter, x, y + 8, SANS(19), '#FFE98A', 'center');
}

/** A segmented instrument bar: lit segments in a shaded groove, under a
 *  glass shine — the hull bar's new anatomy, in its old rect. */
function drawSegBar(ctx, x, y, w, h, frac) {
  const groove = ctx.createLinearGradient(0, y, 0, y + h);
  groove.addColorStop(0, 'rgba(2, 10, 26, 0.95)');
  groove.addColorStop(0.5, 'rgba(10, 34, 66, 0.9)');
  groove.addColorStop(1, 'rgba(2, 10, 26, 0.95)');
  ctx.fillStyle = groove;
  ctx.fillRect(x, y, w, h);
  const n = 12; const gap = 2;
  const sw = (w - gap * (n - 1)) / n;
  const lit = Math.round(frac * n);
  for (let i = 0; i < lit; i += 1) {
    const seg = ctx.createLinearGradient(0, y, 0, y + h);
    seg.addColorStop(0, '#9BEBFF');
    seg.addColorStop(0.45, PALETTE.cyan);
    seg.addColorStop(1, '#0B6FA8');
    ctx.fillStyle = seg;
    ctx.fillRect(x + i * (sw + gap), y + 0.5, sw, h - 1);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.fillRect(x, y, w, 1.6);
  ctx.strokeStyle = 'rgba(30, 127, 184, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** The flight keys' pictograms, painted: an engine bell with a layered
 *  flame, a radar dish throwing arcs, twin chevrons in a warp ring, and a
 *  plotted star-chart — each inside the flat glyph's own box. */
function drawKeyGlyph(ctx, glyph, cx, by) {
  if (glyph === 'thrust') {
    halo(ctx, cx, by + 32, 20, 'rgba(249, 122, 30, 0.18)');
    const flame = (w, len, stops) => {
      const g = ctx.createLinearGradient(0, by + 24, 0, by + 24 + len);
      for (const [o, c] of stops) g.addColorStop(o, c);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - w, by + 24);
      ctx.quadraticCurveTo(cx - w * 0.7, by + 24 + len * 0.6, cx, by + 24 + len);
      ctx.quadraticCurveTo(cx + w * 0.7, by + 24 + len * 0.6, cx + w, by + 24);
      ctx.closePath(); ctx.fill();
    };
    flame(8.5, 21, [[0, 'rgba(249, 122, 30, 0.95)'], [1, 'rgba(249, 60, 20, 0)']]);
    flame(5.5, 15, [[0, '#F5C61D'], [1, 'rgba(245, 150, 20, 0.05)']]);
    flame(2.8, 9.5, [[0, '#FFF3D6'], [1, 'rgba(255, 220, 150, 0.1)']]);
    const bell = ctx.createLinearGradient(cx - 9, 0, cx + 9, 0);
    bell.addColorStop(0, '#0B3A5E');
    bell.addColorStop(0.35, '#7FE7FF');
    bell.addColorStop(0.62, '#2E8FE8');
    bell.addColorStop(1, '#081F3E');
    ctx.fillStyle = bell;
    ctx.beginPath();
    ctx.moveTo(cx - 4.5, by + 14); ctx.lineTo(cx + 4.5, by + 14);
    ctx.lineTo(cx + 8.5, by + 24); ctx.lineTo(cx - 8.5, by + 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255, 243, 214, 0.9)';
    ctx.fillRect(cx - 8.5, by + 22.8, 17, 1.6);
  } else if (glyph === 'scan') {
    const dx = cx - 7; const dy = by + 33;
    for (const [r, a] of [[10, 0.75], [15.5, 0.5], [21, 0.28]]) {
      ctx.strokeStyle = `rgba(53, 224, 255, ${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(dx, dy, r, -2.35, -0.75); ctx.stroke();
    }
    halo(ctx, dx + 7, dy - 8, 8, 'rgba(53, 224, 255, 0.4)');
    ctx.fillStyle = '#BFF1FF';
    ctx.beginPath(); ctx.arc(dx + 7, dy - 8, 1.9, 0, Math.PI * 2); ctx.fill();
    const bowl = ctx.createLinearGradient(dx - 10, dy - 8, dx + 9, dy + 6);
    bowl.addColorStop(0, '#7FE7FF');
    bowl.addColorStop(0.55, '#2E8FE8');
    bowl.addColorStop(1, '#0B3A5E');
    ctx.fillStyle = bowl;
    ctx.beginPath();
    ctx.moveTo(dx - 10, dy - 6);
    ctx.quadraticCurveTo(dx - 3, dy + 7, dx + 9, dy + 4);
    ctx.quadraticCurveTo(dx, dy - 2, dx - 10, dy - 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(dx - 10, dy - 6); ctx.quadraticCurveTo(dx - 1, dy - 3.4, dx + 9, dy + 4); ctx.stroke();
    ctx.strokeStyle = '#7FE7FF';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(dx - 1, dy); ctx.lineTo(dx + 7, dy - 8); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dx - 2, dy + 4); ctx.lineTo(dx - 2, dy + 10);
    ctx.moveTo(dx - 6, dy + 10); ctx.lineTo(dx + 2, dy + 10);
    ctx.stroke();
  } else if (glyph === 'jump') {
    ctx.lineWidth = 1.6;
    for (const [sy, len, a] of [[by + 21, 9, 0.5], [by + 28, 13, 0.8], [by + 35, 9, 0.5]]) {
      ctx.strokeStyle = `rgba(140, 235, 255, ${a})`;
      ctx.beginPath(); ctx.moveTo(cx - 17, sy); ctx.lineTo(cx - 17 + len, sy); ctx.stroke();
    }
    ctx.save();
    ctx.translate(cx + 2, by + 28);
    ctx.rotate(-0.32);
    const ring = ctx.createLinearGradient(-16, 0, 16, 0);
    ring.addColorStop(0, 'rgba(18, 181, 229, 0.12)');
    ring.addColorStop(0.55, 'rgba(53, 224, 255, 0.9)');
    ring.addColorStop(1, 'rgba(217, 242, 251, 0.95)');
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 15.5, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const chev = (ox) => {
      const g = ctx.createLinearGradient(cx + ox - 5, 0, cx + ox + 5, 0);
      g.addColorStop(0, '#7FE7FF');
      g.addColorStop(1, '#12B5E5');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx + ox - 5, by + 18);
      ctx.lineTo(cx + ox + 5, by + 28);
      ctx.lineTo(cx + ox - 5, by + 38);
      ctx.lineTo(cx + ox - 5, by + 33.6);
      ctx.lineTo(cx + ox + 0.8, by + 28);
      ctx.lineTo(cx + ox - 5, by + 22.4);
      ctx.closePath(); ctx.fill();
    };
    chev(-6.5);
    chev(2.5);
  } else {
    const x0 = cx - 11; const y0 = by + 15; const w = 22; const h = 22;
    const bg = ctx.createLinearGradient(0, y0, 0, y0 + h);
    bg.addColorStop(0, '#103E6E');
    bg.addColorStop(1, '#04142C');
    ctx.fillStyle = bg;
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(100, 134, 172, 0.45)';
    ctx.lineWidth = 0.8;
    for (let i = 1; i < 3; i += 1) {
      ctx.beginPath(); ctx.moveTo(x0 + (w / 3) * i, y0); ctx.lineTo(x0 + (w / 3) * i, y0 + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y0 + (h / 3) * i); ctx.lineTo(x0 + w, y0 + (h / 3) * i); ctx.stroke();
    }
    const pts = [[x0 + 4.5, y0 + 15.5], [x0 + 11, y0 + 8.5], [x0 + 17.5, y0 + 12]];
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([2.5, 2]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.stroke();
    ctx.setLineDash([]);
    pts.forEach(([px, py], i) => {
      if (i === 1) halo(ctx, px, py, 6, 'rgba(245, 198, 29, 0.5)');
      ctx.fillStyle = i === 1 ? PALETTE.gold : '#BFF1FF';
      ctx.beginPath(); ctx.arc(px, py, i === 1 ? 2.1 : 1.5, 0, Math.PI * 2); ctx.fill();
    });
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  }
}

/** World point -> screen point under the flight camera. */
function project(cam, wx, wy) {
  return [VIEW.width / 2 + (wx - cam.x) * Z, VIEW.height / 2 + (wy - cam.y) * Z];
}

/** The flight camera: on the ship, leaning into the flight. */
function flightCamera(state) {
  const ship = state.ship;
  let leadX = ship.vx * 0.45;
  let leadY = ship.vy * 0.45;
  if (state.travel) {
    const dx = state.travel.toX - state.travel.fromX;
    const dy = state.travel.toY - state.travel.fromY;
    const d = Math.hypot(dx, dy) || 1;
    leadX = (dx / d) * 84;
    leadY = (dy / d) * 84;
  }
  return { x: ship.x + leadX, y: ship.y + leadY };
}

// ---- the vista, at flight closeness -----------------------------------------
// The chart's far field flown close: the nebula painting, the two giant
// worlds that hang over the sector, and the burning sun at its corner —
// the same anchors the chart's vista keeps, drawn at the flight camera's
// scale so the giants fill the sky the way a pilot would see them.
function drawFlightVista(ctx, state, cam) {
  const neb = sprite('nebula');
  if (neb) {
    const sc = Math.max(VIEW.width / neb.width, VIEW.height / neb.height) * 1.25;
    const ox = -((cam.x * 0.05) % 160) - 80;
    const oy = -((cam.y * 0.05) % 100) - 50;
    ctx.globalAlpha = 0.8;
    ctx.drawImage(neb, ox, oy, neb.width * sc, neb.height * sc);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(4, 8, 26, 0.22)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // The nebula deepened into a place (v4.1): far indigo haze banks, mid
    // violet banks carrying a breath of the west sun's warmth, and near
    // dark silhouettes at the frame's edges — layered depth in front of
    // the painted backdrop, all seeded puff clusters, no smooth wash.
    const par = -((cam.x * 0.02) % 90);
    puffs(ctx, 250 + par, 110, 310, 11, ['rgba(64, 40, 140, 0.10)', 'rgba(40, 60, 160, 0.08)'], 7);
    puffs(ctx, 1050 + par, 650, 350, 23, ['rgba(52, 30, 120, 0.10)', 'rgba(24, 40, 110, 0.09)'], 7);
    puffs(ctx, 905 + par, 120, 270, 37, ['rgba(150, 60, 170, 0.10)', 'rgba(110, 50, 190, 0.09)', 'rgba(255, 166, 88, 0.05)'], 7);
    puffs(ctx, 320 + par, 665, 290, 41, ['rgba(140, 50, 160, 0.09)', 'rgba(90, 40, 170, 0.10)', 'rgba(255, 166, 88, 0.045)'], 7);
    puffs(ctx, 55, 430, 300, 53, ['rgba(3, 6, 22, 0.16)', 'rgba(6, 8, 30, 0.13)'], 6);
    puffs(ctx, 1245, 320, 330, 67, ['rgba(3, 6, 22, 0.15)', 'rgba(8, 8, 34, 0.12)'], 6);
    puffs(ctx, 640, -40, 350, 71, ['rgba(3, 6, 22, 0.13)'], 5);
  }
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(Z, Z);
  ctx.translate(-cam.x, -cam.y);
  // Nebula clouds, the chart vista's own anchors.
  const clouds = [
    [0.30, 0.30, 340, 'rgba(122, 60, 200, 0.20)'],
    [0.72, 0.62, 390, 'rgba(170, 40, 150, 0.18)'],
    [0.55, 0.16, 260, 'rgba(40, 140, 255, 0.18)'],
    [0.16, 0.78, 300, 'rgba(200, 90, 40, 0.10)'],
    [0.03, 0.48, 300, 'rgba(110, 50, 210, 0.16)'],
    [0.97, 0.38, 310, 'rgba(50, 40, 200, 0.15)'],
  ];
  clouds.forEach(([fx, fy, r, c], ci) => {
    // Each anchor blooms into a seeded puff cluster (v4.1), so the cloud
    // has a painted edge instead of one smooth radial falloff.
    puffs(ctx, WORLD.x + fx * WORLD.w, WORLD.y + fy * WORLD.h, r, 100 + ci * 17, [c, c], 5);
  });
  // A grain of far stars under the bright field (v4.1): density and size
  // fall away so the sky has depth, not a uniform sprinkle.
  for (let i = 0; i < 46; i += 1) {
    const sx = WORLD.x + hs(i * 3.3) * WORLD.w;
    const sy = WORLD.y + hs(i * 7.7) * WORLD.h;
    ctx.globalAlpha = 0.05 + hs(i * 9.4) * 0.15;
    ctx.fillStyle = PALETTE.pale;
    ctx.fillRect(sx, sy, 1, 1);
  }
  ctx.globalAlpha = 1;
  // The deep starfield.
  for (let i = 0; i < 80; i += 1) {
    const sx = WORLD.x + ((i * 211.3) % WORLD.w);
    const sy = WORLD.y + ((i * 97.7) % WORLD.h);
    const tw = 0.3 + 0.35 * Math.sin(state.time * 1.3 + i * 2.3);
    ctx.globalAlpha = Math.max(0.08, tw);
    ctx.fillStyle = i % 9 === 0 ? PALETTE.gold : PALETTE.pale;
    ctx.fillRect(sx, sy, i % 13 === 0 ? 2.2 : 1.3, i % 13 === 0 ? 2.2 : 1.3);
  }
  ctx.globalAlpha = 1;
  // The sun: a burning limb at the sector's south-west corner.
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
  ctx.strokeStyle = 'rgba(255, 220, 130, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const a0 = -2.4 + i * 0.5 + Math.sin(state.time * 0.5 + i) * 0.08;
    ctx.beginPath(); ctx.arc(sunX, sunY, sunR + 6 + i * 7, a0, a0 + 0.55); ctx.stroke();
  }
  // The banded giant, high in the west — seated in the same sun (v4.1).
  seatShadow(ctx, WORLD.x + WORLD.w * 0.30, WORLD.y + 116, 158);
  drawSprite(ctx, 'terran', WORLD.x + WORLD.w * 0.30, WORLD.y + 116, 330, 0);
  seatShade(ctx, WORLD.x + WORLD.w * 0.30, WORLD.y + 116, 158);
  // The ringed giant, high in the east: rings behind, planet, rings in front.
  const rgX = WORLD.x + WORLD.w * 0.72;
  const rgY = WORLD.y + 118;
  const rgS = 235;
  // At flight closeness the chart's wide bands would scribble across the
  // whole frame; the flight camera reads the same rings pulled in tight
  // around their giant, the way a ring system hugs its planet.
  const ringBands = [[0.58, 5, 'rgba(217,242,251,0.34)'], [0.70, 3.2, 'rgba(245,198,29,0.32)'], [0.82, 2, 'rgba(217,242,251,0.24)']];
  ctx.save();
  ctx.translate(rgX, rgY);
  ctx.scale(1, 0.34);
  for (const [r, w, c] of ringBands) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, rgS * r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  // The crystal giant, calmed for the flight camera (Cio, 6 Dec): at this
  // closeness its painted facets glitter into a field of sparkles, so the
  // flight view draws the same portrait softened — a breath of blur, a
  // cooler and dimmer cast — and lays one smooth shade over the sphere, so
  // the facets read as depth under glass. The chart keeps the portrait as
  // painted; only this vista retunes it.
  ctx.save();
  ctx.filter = 'blur(1.5px) brightness(0.94) saturate(0.84)';
  drawSprite(ctx, 'ice', rgX, rgY, rgS, 0);
  ctx.restore();
  const shade = ctx.createRadialGradient(rgX - rgS * 0.16, rgY - rgS * 0.18, rgS * 0.04, rgX, rgY, rgS * 0.5);
  shade.addColorStop(0, 'rgba(190, 230, 255, 0.10)');
  shade.addColorStop(0.55, 'rgba(20, 50, 110, 0.08)');
  shade.addColorStop(0.85, 'rgba(4, 16, 44, 0.22)');
  shade.addColorStop(1, 'rgba(4, 16, 44, 0)');
  ctx.fillStyle = shade;
  ctx.beginPath(); ctx.arc(rgX, rgY, rgS * 0.5, 0, Math.PI * 2); ctx.fill();
  // The same sun catches the crystal giant's west limb (v4.1).
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.26)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(rgX, rgY, rgS * 0.492, Math.PI * 0.98, Math.PI * 1.52); ctx.stroke();
  // Light haze in front of the giant (v4.1, second pass): seeded indigo
  // puffs drift across its lower east, so the bright portrait sits
  // BEHIND weather in the same world instead of glowing on top of it.
  puffs(ctx, rgX + rgS * 0.16, rgY + rgS * 0.14, rgS * 0.62, 211, ['rgba(52, 40, 130, 0.10)', 'rgba(30, 50, 130, 0.09)'], 6);
  puffs(ctx, rgX - rgS * 0.30, rgY + rgS * 0.30, rgS * 0.5, 227, ['rgba(90, 50, 160, 0.08)'], 5);
  ctx.save();
  ctx.translate(rgX, rgY);
  ctx.scale(1, 0.34);
  for (const [r, w, c] of ringBands) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, rgS * r, 0, Math.PI); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// ---- the world at flight closeness ------------------------------------------
function drawFlightWorld(ctx, state, cam) {
  const ship = state.ship;
  ctx.save();
  ctx.translate(VIEW.width / 2, VIEW.height / 2);
  ctx.scale(Z, Z);
  ctx.translate(-cam.x, -cam.y);
  const viewR = 620; // world units past the frame's heart: worth drawing

  // The storm front, when the camera can see it: a drowning red wall.
  const fx = frontXAt(state.sector, state.day, cam.y);
  if (fx > cam.x - viewR - 500 && fx < cam.x + viewR) {
    const fg = ctx.createLinearGradient(fx - 420, 0, fx + 30, 0);
    fg.addColorStop(0, 'rgba(120, 16, 8, 0)');
    fg.addColorStop(1, 'rgba(150, 26, 12, 0.55)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - 420, cam.y - viewR, 450, viewR * 2);
    ctx.strokeStyle = 'rgba(255, 90, 78, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(fx, cam.y - viewR); ctx.lineTo(fx, cam.y + viewR); ctx.stroke();
    // The front as weather (v4.1): seeded ember puffs boiling along the
    // line, so the wall reads as a storm, not a gradient with an edge.
    for (let i = 0; i < 16; i += 1) {
      const py2 = cam.y - viewR + (i / 15) * viewR * 2 + (hs(i * 3.7) - 0.5) * 70;
      const pr = 60 + hs(i * 7.9) * 130;
      const px2 = fx - 26 - hs(i * 5.3) * 200;
      const pg = ctx.createRadialGradient(px2, py2, 4, px2, py2, pr);
      pg.addColorStop(0, `rgba(172, 46, 20, ${0.10 + hs(i * 9.1) * 0.09})`);
      pg.addColorStop(1, 'rgba(120, 16, 8, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px2 - pr, py2 - pr, pr * 2, pr * 2);
    }
  }

  // Asteroids on their slow crossings — the chart's own seeded rocks.
  for (let i = 0; i < 11; i += 1) {
    const sp = 5 + (i % 3) * 2.5;
    const ax = WORLD.x + ((i * 331.7 + state.time * sp) % (WORLD.w + 60)) - 30;
    const ay = WORLD.y + ((i * 173.3) % WORLD.h) + Math.sin(state.time * 0.3 + i * 2.1) * 12;
    if (Math.abs(ax - cam.x) > viewR || Math.abs(ay - cam.y) > viewR) continue;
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
    // Lit stone (v4.1): a west-lit gradient body, one dark facet folded
    // away from the sun on the east, one warm facet catching it — no
    // more flat navy cut-outs drifting through a painted sky.
    const ag = ctx.createLinearGradient(-r, 0, r, 0);
    ag.addColorStop(0, '#4878AC');
    ag.addColorStop(0.45, '#1D4E7E');
    ag.addColorStop(1, '#081F3E');
    ctx.fillStyle = ag;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(3, 10, 26, 0.40)';
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 1.05); ctx.lineTo(r * 1.05, -r * 0.35);
    ctx.lineTo(r * 1.05, r * 0.9); ctx.lineTo(-r * 0.2, r * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255, 205, 140, 0.20)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 0.45); ctx.lineTo(-r * 0.25, -r * 0.8);
    ctx.lineTo(-r * 0.1, -r * 0.05); ctx.lineTo(-r * 0.8, r * 0.25);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(8, 22, 44, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    if (i === 3) {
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
      ctx.restore();
    }
  }

  // The worlds themselves, large: painted faces at the camera's closeness.
  for (const site of state.sector.sites) {
    if (site.swallowed) continue;
    if (Math.abs(site.x - cam.x) > viewR || Math.abs(site.y - cam.y) > viewR) continue;
    if (!site.scanned) {
      seatShadow(ctx, site.x, site.y, site.radius * 1.06);
      drawSprite(ctx, VEILED_KEYS[site.id % VEILED_KEYS.length], site.x, site.y, site.radius * 2.15, 0);
      seatShade(ctx, site.x, site.y, site.radius * 1.04);
      ctx.strokeStyle = 'rgba(217, 242, 251, 0.6)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    seatShadow(ctx, site.x, site.y, site.radius * 1.04);
    drawSprite(ctx, siteSpriteKey(site), site.x, site.y, site.radius * 2.1, 0);
    seatShade(ctx, site.x, site.y, site.radius * 1.02);
    if (site.landed) {
      ctx.fillStyle = PALETTE.green;
      ctx.beginPath(); ctx.arc(site.x + site.radius - 4, site.y - site.radius + 4, 7, 0, Math.PI * 2); ctx.fill();
      txt(ctx, '✓', site.x + site.radius - 4, site.y - site.radius + 8, SANS(10), PALETTE.ink, 'center');
    }
  }

  // The plotted route to the selected site, its light running.
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel && !sel.swallowed) {
    ctx.save();
    ctx.strokeStyle = state.travel ? 'rgba(245, 198, 29, 0.95)' : 'rgba(18, 181, 229, 0.65)';
    ctx.lineWidth = state.travel ? 3 : 2.2;
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -state.time * 60;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(sel.x - sel.radius - 30, sel.y);
    ctx.stroke();
    ctx.restore();
  }
  // The target lock: one ring hugging the selected world, breathing slowly.
  if (sel) {
    const pulse = Math.sin(state.time * 2.5) * 2;
    ctx.strokeStyle = 'rgba(53, 224, 255, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(sel.x, sel.y, sel.radius * 1.08 + 7 + pulse, 0, Math.PI * 2); ctx.stroke();
  }
  // Expanding scan rings and discovery sparks, as the chart flies them.
  for (const ring of state.scanRings) {
    ctx.strokeStyle = `rgba(18, 181, 229, ${ring.a})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); ctx.stroke();
  }

  // The light the Kestrel has flown: its jump path, still warm.
  if (state.travel) {
    const tr = state.travel;
    const grad = ctx.createLinearGradient(tr.fromX, tr.fromY, ship.x, ship.y);
    grad.addColorStop(0, 'rgba(125, 231, 255, 0)');
    grad.addColorStop(1, 'rgba(125, 231, 255, 0.55)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tr.fromX, tr.fromY); ctx.lineTo(ship.x, ship.y); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = 'rgba(255, 243, 214, 0.5)';
    ctx.beginPath(); ctx.moveTo(tr.fromX, tr.fromY - 7); ctx.lineTo(ship.x, ship.y - 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tr.fromX, tr.fromY + 7); ctx.lineTo(ship.x, ship.y + 7); ctx.stroke();
  } else if (state.trail && state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(state.trail[0].x, state.trail[0].y);
    for (const p of state.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  // The Kestrel, hero-large, engines lit whenever the drive burns.
  if (state.plume > 0 || state.travel) {
    const glow = ctx.createRadialGradient(ship.x, ship.y, 4, ship.x, ship.y, 95);
    glow.addColorStop(0, `rgba(249, 122, 30, ${0.34 * (state.travel ? 1 : state.plume)})`);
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
  ctx.restore();

  // Speed streaks while a jump carries the ship.
  if (state.travel) {
    const a = Math.atan2(state.travel.toY - state.travel.fromY, state.travel.toX - state.travel.fromX);
    ctx.save();
    // Streaks as light, not ruling (v4.1): fewer, softer, varied lengths.
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.30)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 20; i += 1) {
      const sx = (i * 173.3 + state.time * 620) % VIEW.width;
      const sy = (i * 97.7) % VIEW.height;
      const len = 38 - (i % 4) * 7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(a) * len, sy - Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---- the light HUD ------------------------------------------------------------
function drawFlightHud(ctx, state, cam) {
  const ship = state.ship;
  const fuelPct = Math.max(0, Math.min(100, Math.round((state.fuel / state.fuelCap) * 100)));
  // FUEL, top-left: a ring gauge and the percentage it guards.
  chip(ctx, 22, 18, 232, 66);
  drawFuelGauge(ctx, 62, 51, fuelPct);
  txt(ctx, 'FUEL', 96, 44, SANS(11), PALETTE.road);
  txt(ctx, `${fuelPct}%`, 96, 74, SANS(27), PALETTE.cream);
  txt(ctx, `${Math.floor(state.fuel)} / ${state.fuelCap}`, 178, 74, SANS(11), PALETTE.road);
  // HULL, under it: the ledger's own verdict on the ship's skin.
  chip(ctx, 22, 92, 232, 34, 9);
  txt(ctx, 'HULL', 38, 114, SANS(11), PALETTE.road);
  drawSegBar(ctx, 92, 103, 104, 7, 1);
  txt(ctx, 'SOUND', 206, 114, SANS(11), PALETTE.green);

  // THE GATE, top-centre: the countdown the whole survey races.
  chip(ctx, 478, 18, 324, 66);
  txt(ctx, '«', 494, 62, SANS(22), PALETTE.gold, 'center');
  txt(ctx, '»', 786, 62, SANS(22), PALETTE.gold, 'center');
  drawGateClock(ctx, 536, 46);
  txt(ctx, 'GATE CLOSES IN', 560, 42, SANS(11), PALETTE.road);
  txt(ctx, `${Math.max(0, ECON.dayLimit - state.day)} DAYS`, 560, 72, SANS(24), PALETTE.gold);
  txt(ctx, `DAY ${state.day} OF ${ECON.dayLimit} · ${sitesStanding(state.sector)} OF ${state.sector.sites.length} SITES STAND`, 640, 102, SANS(10), PALETTE.road, 'center');

  // SURVEY DATA, top-right: the science banked and the grade it is earning.
  chip(ctx, 1026, 18, 232, 66);
  drawSurveyGem(ctx, 1058, 51);
  txt(ctx, 'SURVEY DATA', 1080, 44, SANS(11), PALETTE.road);
  txt(ctx, `${state.science}`, 1080, 74, SANS(27), PALETTE.cream);
  drawGradeMedallion(ctx, 1224, 51, gradeFor(state));

  // The nearest worlds name themselves, small, so the scene stays a scene.
  const near = state.sector.sites
    .filter((s) => s.scanned && !s.swallowed && s.id !== state.selected)
    .map((s) => ({ s, d: Math.hypot(s.x - ship.x, s.y - ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  for (const { s } of near) {
    const [sx, sy] = project(cam, s.x, s.y + s.radius + 16);
    if (sx < 40 || sx > VIEW.width - 40 || sy < 110 || sy > VIEW.height - 130) continue;
    txt(ctx, s.name, sx, sy, SANS(11), 'rgba(217, 242, 251, 0.85)', 'center');
  }

  // The selected site wears the target diamond, and the route its distance.
  const sel = state.sector.sites.find((s) => s.id === state.selected);
  if (sel && !sel.swallowed) {
    const [tx2, ty2] = project(cam, sel.x, sel.y - sel.radius - 17);
    const bob = Math.sin(state.time * 2.4) * 4;
    ctx.save();
    ctx.translate(tx2, ty2 + bob);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.fillStyle = 'rgba(18, 181, 229, 0.35)';
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
    txt(ctx, sel.name, tx2, ty2 - 18 + bob, SANS(13), PALETTE.cyan, 'center');
    const km = Math.round(Math.hypot(sel.x - ship.x, sel.y - ship.y));
    const [mx, my] = project(cam, (ship.x + sel.x) / 2, (ship.y + sel.y) / 2);
    txt(ctx, `${km} KM`, mx, my - 10, SANS(12), PALETTE.cream, 'center');
  }

  // RADAR, bottom-left: the sector in a scope, the ship at its heart.
  const rcx = 122; const rcy = 668; const rr = 94;
  ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(3, 17, 38, 0.86)';
  ctx.fill();
  // The bezel: a metal ring with a lit top-left, then the tick ring inside
  // it — 24 ticks, the cardinals longer, north's in gold.
  const bez = ctx.createLinearGradient(rcx - rr, rcy - rr, rcx + rr, rcy + rr);
  bez.addColorStop(0, '#7FE7FF');
  bez.addColorStop(0.45, PALETTE.glassEdge);
  bez.addColorStop(1, '#0B3A5E');
  ctx.strokeStyle = bez;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(rcx, rcy, rr - 1.5, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    const cardinal = i % 6 === 0;
    ctx.strokeStyle = i === 0 ? PALETTE.gold : cardinal ? 'rgba(217, 242, 251, 0.75)' : 'rgba(140, 200, 245, 0.4)';
    ctx.lineWidth = cardinal ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(rcx + Math.cos(a) * (cardinal ? 81 : 84.5), rcy + Math.sin(a) * (cardinal ? 81 : 84.5));
    ctx.lineTo(rcx + Math.cos(a) * 89, rcy + Math.sin(a) * 89);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(30, 127, 184, 0.4)';
  ctx.lineWidth = 1;
  for (const r2 of [rr * 0.36, rr * 0.68]) { ctx.beginPath(); ctx.arc(rcx, rcy, r2, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath();
  ctx.moveTo(rcx - rr, rcy); ctx.lineTo(rcx + rr, rcy);
  ctx.moveTo(rcx, rcy - rr); ctx.lineTo(rcx, rcy + rr);
  ctx.stroke();
  const sweep = state.time * 0.8;
  ctx.save();
  ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, Math.PI * 2); ctx.clip();
  // The sweep's trail: eight wedges fading back from the leading edge.
  for (let k = 8; k >= 1; k -= 1) {
    ctx.fillStyle = `rgba(18, 181, 229, ${0.028 * (9 - k)})`;
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.arc(rcx, rcy, rr, sweep - 0.09 * k, sweep - 0.09 * (k - 1));
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(140, 235, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(rcx, rcy); ctx.lineTo(rcx + Math.cos(sweep) * rr, rcy + Math.sin(sweep) * rr); ctx.stroke();
  halo(ctx, rcx + Math.cos(sweep) * (rr - 4), rcy + Math.sin(sweep) * (rr - 4), 9, 'rgba(18, 181, 229, 0.5)');
  for (const s of state.sector.sites) {
    const dx = (s.x - ship.x) / 1150;
    const dy = (s.y - ship.y) / 1150;
    const dd = Math.hypot(dx, dy);
    if (dd > 1) {
      if (s.type === 'cradle') {
        const px = rcx + (dx / dd) * (rr - 9);
        const py = rcy + (dy / dd) * (rr - 9);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 8);
        ctx.restore();
      }
      continue;
    }
    const px = rcx + dx * (rr - 8);
    const py = rcy + dy * (rr - 8);
    if (s.id === state.selected) halo(ctx, px, py, 10, 'rgba(245, 198, 29, 0.4)');
    ctx.fillStyle = s.swallowed ? 'rgba(255,90,78,0.5)' : s.landed ? PALETTE.green : s.scanned ? PALETTE.pale : PALETTE.gold;
    ctx.beginPath(); ctx.arc(px, py, s.id === state.selected ? 3.6 : 2.1, 0, Math.PI * 2); ctx.fill();
    if (s.id === state.selected) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
  txt(ctx, 'N', rcx, rcy - rr - 6, SANS(11), PALETTE.road, 'center');
  txt(ctx, 'S', rcx, rcy + rr + 15, SANS(11), PALETTE.road, 'center');
  txt(ctx, 'W', rcx - rr - 8, rcy + 4, SANS(11), PALETTE.road, 'center');
  txt(ctx, 'E', rcx + rr + 8, rcy + 4, SANS(11), PALETTE.road, 'center');
  halo(ctx, rcx, rcy, 11, 'rgba(217, 242, 251, 0.35)');
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.arc(rcx, rcy, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(217, 242, 251, 0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(rcx, rcy, 6.4, 0, Math.PI * 2); ctx.stroke();

  // SCAN RESULT, bottom-right: the one card the flight needs — its target.
  if (sel) {
    chip(ctx, 946, 538, 312, 130);
    txt(ctx, sel.scanned ? 'SCAN RESULT' : 'TARGET — UNSCANNED', 966, 566, SANS(12), PALETTE.gold);
    txt(ctx, sel.name, 966, 598, SANS(23), PALETTE.cream);
    if (sel.scanned) {
      txt(ctx, `${sel.label} · RING ${sel.ring} · PAYS ×${sel.mult || 1}`, 966, 622, SANS(11), PALETTE.road);
      txt(ctx, `ZONE ${sel.zone ? sel.zone.n : '?'} — ${sel.zone ? sel.zone.name : ''}`, 966, 642, SANS(11), PALETTE.cyan);
      txt(ctx, `+${sel.value * (sel.mult || 1)} SCIENCE`, 966, 664, SANS(14), PALETTE.gold);
      txt(ctx, `${discoveryCount(state)} / ${ECON.targetDiscoveries} FOUND`, 1238, 664, SANS(11), PALETTE.road, 'right');
    } else {
      txt(ctx, 'AN UNSCANNED SILHOUETTE — SCAN TO REVEAL IT', 966, 622, SANS(11), PALETTE.road);
    }
  }

  // THE KESTREL, bottom-right corner: the ship, named, as the crew fly her.
  chip(ctx, 996, 684, 262, 94, 10);
  drawSprite(ctx, 'kestrel', 1062, 731, 116, 0);
  txt(ctx, 'THE KESTREL', 1132, 726, SANS(15), PALETTE.cream);
  txt(ctx, 'SURVEY SHIP', 1132, 746, SANS(10), PALETTE.road);
  txt(ctx, `DAY ${state.day} · ${Math.floor(state.fuel)} FUEL`, 1132, 764, SANS(10), PALETTE.road);

  // The flight keys, bottom-centre: the four verbs of the view.
  const keys = [
    ['THRUST', 'W', 'thrust'],
    ['SCAN', 'Q', 'scan'],
    ['JUMP', 'E', 'jump'],
    ['CHART', 'V', 'chart'],
  ];
  keys.forEach(([label, key, glyph], i) => {
    const bx = 392 + i * 128;
    const by = 688;
    chip(ctx, bx, by, 118, 88, 10);
    const cxk = bx + 59;
    drawKeyGlyph(ctx, glyph, cxk, by);
    txt(ctx, label, cxk, by + 62, SANS(12), PALETTE.pale, 'center');
    const cap = ctx.createLinearGradient(0, by + 66, 0, by + 82);
    cap.addColorStop(0, 'rgba(30, 90, 150, 0.85)');
    cap.addColorStop(0.5, 'rgba(8, 32, 64, 0.9)');
    cap.addColorStop(1, 'rgba(3, 14, 32, 0.95)');
    ctx.fillStyle = cap;
    ctx.fillRect(cxk - 9, by + 66, 18, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(cxk - 9, by + 66, 18, 1.4);
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cxk - 9, by + 66, 18, 16);
    txt(ctx, key, cxk, by + 79, SANS(11), PALETTE.cream, 'center');
  });
}

/** The whole flight frame: vista, world, ship, light glass. */
export function drawFlightView(ctx, state) {
  ctx.fillStyle = '#04081A';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cam = flightCamera(state);
  drawFlightVista(ctx, state, cam);
  drawFlightWorld(ctx, state, cam);
  // A vignette to seat the scene in the dark.
  const v = ctx.createRadialGradient(640, 400, 320, 640, 400, 760);
  v.addColorStop(0, 'rgba(2, 6, 18, 0)');
  v.addColorStop(1, 'rgba(2, 6, 18, 0.40)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawFlightHud(ctx, state, cam);
}
