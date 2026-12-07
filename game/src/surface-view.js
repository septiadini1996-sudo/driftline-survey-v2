// DRIFTLINE — surface-view.js
// The surface frame: everything the game shows while the rover is down —
// the painted world under its own lighting, the ground and its hazard
// fields, the finds, the lander, and the strip that prices the way home.
// Split out of render.js (the R3 sprint) so the second game's view is a
// file of its own; the shared instruments (text, buttons, HUD, banner,
// find icons) are render.js's and are imported, not copied.
import { VIEW, SURFACE, PALETTE, ECON } from './config.js';
import { drawSprite, surfaceBackdrop, groundStrip } from './sprites.js';
import { RARITY, discoveryCount } from './discoveries.js';
import { groundH, returnCost, atLander, FIND_ICONS, surfaceThemeFor } from './surface.js';
import { kindsMet, TOTAL_KINDS } from './atlas.js';
import { materialsBanked, materialKinds, TOTAL_MATERIALS, materialFor } from './materials.js';
import { finalScore, gradeFor } from './economy.js';
import { zonesCharted, TOTAL_ZONES } from './zones.js';
import { text, button, reg, drawDiscoveryCard, drawFindIcon, HAS_TOUCH } from './render.js';

const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

/** A deterministic 0..1 hash — the painter's seeded hand (v4.1). */
function hs(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

/** The labelGlass material, mixed locally (v4.5): the frontier chip wears
 * the same glass render.js gives the chart's labels — the deep-blue
 * gradient, the west sun's pool, the indigo shade, the pigment grain and
 * the soft contact shadow — in glassPath's own cut (top-right and
 * bottom-left corners), so the chip sits IN the scene's material family. */
function scanChip(ctx, x, y, w, h) {
  const c = Math.min(6, w / 2 - 1, h / 2 - 1);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y);
    ctx.closePath();
  };
  // The scene's warm air around the chip (v4.6): a soft amber breath
  // behind the glass, so the chip sits IN the dark's light instead of
  // pasted over it — a seated instrument, not a sticker.
  const halo = ctx.createRadialGradient(x + w / 2, y + h / 2, 8, x + w / 2, y + h / 2, w * 0.78);
  halo.addColorStop(0, 'rgba(255, 150, 60, 0.10)');
  halo.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - w * 0.3, y - h * 0.8, w * 1.6, h * 2.6);
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 24, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  path();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(17, 60, 114, 0.90)');
  g.addColorStop(0.14, 'rgba(4, 20, 44, 0.92)');
  g.addColorStop(1, 'rgba(4, 20, 44, 0.92)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  path();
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
  ctx.restore();
  path();
  ctx.save();
  ctx.globalAlpha = 0.55; // the rim melts a little into the dark (v4.6)
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A lighter glass for the surface's own status (v4.6): scanChip's cut
 * and material at a lower fill weight, so the panel rests in the scene's
 * air instead of slabbing over it. */
function slimGlass(ctx, x, y, w, h, edge) {
  const c = Math.min(6, w / 2 - 1, h / 2 - 1);
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y);
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 24, 0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  path();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(17, 60, 114, 0.82)');
  g.addColorStop(0.14, 'rgba(4, 20, 44, 0.86)');
  g.addColorStop(1, 'rgba(4, 20, 44, 0.86)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.08)';
  ctx.fillRect(x, y, w, 2);
  const sp = ctx.createRadialGradient(x + w * 0.1, y + h * 0.05, 3, x + w * 0.1, y + h * 0.05, Math.max(w, h) * 0.9);
  sp.addColorStop(0, 'rgba(255, 176, 84, 0.13)');
  sp.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = sp;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  path();
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** The surface's own status row (v4.6, on Cio's word over Luna's frame —
/** The surface's own status (v4.6, on Cio's word over Luna's frame —
 * "buat seperti luna ini status nya"; grown again in v4.8, on his word
 * over the same frame — "untuk fuel nya buat banner besar seperti luna
 * di sudut kiri, sangat menjual bannernya", and "tambahkan survey log
 * ke frame drive"): the FUEL takes the west corner as one big selling
 * banner — the label, the tank's number huge, its segmented bar, and
 * under it the HULL row in the ledger's own verdict (the flight HUD
 * draws the same full bar and SOUND; the ship carries no hull number
 * to invent). SCIENCE and DAY ride slim beneath it. The survey's east
 * cluster (SCORE · THE ATLAS · MENU) keeps the v4.6 cut, and under it
 * the SURVEY LOG panel: the run's own log lines, last four, wrapped in
 * the same light glass over the unexplored dark, headed by the finds
 * banked. Under the open centre rides the drive's cause-chain banner —
 * enlarged in v4.7 on Cio's word ("perbesar lagi banner nya"), two
 * lines of the same translucent glass: the chain itself, larger, and
 * under it the material status as its own segment, the hold's kinds
 * against the sector's 64, read from the live state. The chart keeps
 * the shared drawHud untouched; only the surface wears this cut. */
function drawSurfaceHud(ctx, state) {
  const surf = state.surface;
  const frac = Math.max(0, state.fuel / state.fuelCap);
  const segBase = frac < 0.2 ? ['#FF9A8A', PALETTE.red, '#A82318'] : frac < 0.45 ? ['#FFE066', PALETTE.gold, '#9A7410'] : ['#B6F29A', PALETTE.green, '#3E7D24'];
  const segBar = (x, y, w, h, n, lit, base) => {
    ctx.fillStyle = '#041A38';
    ctx.fillRect(x, y, w, h);
    const gap = 1.5;
    const sw = (w - gap * (n - 1)) / n;
    for (let i = 0; i < lit; i += 1) {
      const seg = ctx.createLinearGradient(0, y, 0, y + h);
      seg.addColorStop(0, base[0]);
      seg.addColorStop(0.45, base[1]);
      seg.addColorStop(1, base[2]);
      ctx.fillStyle = seg;
      ctx.fillRect(x + i * (sw + gap), y + 0.5, sw, h - 1);
    }
    ctx.strokeStyle = PALETTE.glassSoft;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  };
  // The FUEL banner, top-left (v4.8): the one big number of the frame,
  // in scanChip's gold-rimmed glass so it sits in the scene's light.
  const fx = 12, fy = 10, fw = 276, fh = 118;
  scanChip(ctx, fx, fy, fw, fh);
  text(ctx, 'FUEL', fx + 18, fy + 28, SANS(12), PALETTE.road);
  text(ctx, `${Math.round(frac * 100)}%`, fx + fw - 18, fy + 28, SANS(13), frac < 0.2 ? PALETTE.red : PALETTE.gold, 'right');
  text(ctx, `${Math.floor(state.fuel)}`, fx + 18, fy + 78, SANS(52), PALETTE.cream);
  const numW = ctx.measureText(`${Math.floor(state.fuel)}`).width;
  text(ctx, `/ ${state.fuelCap}`, fx + 28 + numW, fy + 78, SANS(16), PALETTE.road);
  segBar(fx + 18, fy + 88, fw - 36, 6, 9, Math.round(frac * 9), segBase);
  // HULL, under the fuel: the ledger's verdict, as the flight HUD
  // carries it — a full segmented bar in the flight bar's cyan, SOUND.
  text(ctx, 'HULL', fx + 18, fy + 110, SANS(10), PALETTE.road);
  segBar(fx + 64, fy + 102, fw - 142, 7, 12, 12, ['#9BEBFF', PALETTE.cyan, '#0B6FA8']);
  text(ctx, 'SOUND', fx + fw - 18, fy + 110, SANS(10), PALETTE.green, 'right');
  // West slim instruments, beneath the banner: SCIENCE and DAY.
  const py = 136, ph = 32;
  const mid = py + ph / 2 + 4.5;
  let px = 12;
  slimGlass(ctx, px, py, 134, ph, PALETTE.glassSoft);
  text(ctx, 'SCIENCE', px + 12, mid, SANS(9), PALETTE.road);
  text(ctx, `${state.science}`, px + 123, mid, SANS(14), PALETTE.cream, 'right');
  px = 154;
  slimGlass(ctx, px, py, 134, ph, PALETTE.glassSoft);
  text(ctx, 'DAY', px + 12, mid, SANS(9), PALETTE.road);
  text(ctx, `${state.day} / ${ECON.dayLimit}`, px + 123, mid, SANS(14), state.day > ECON.dayLimit - 7 ? PALETTE.red : PALETTE.cream, 'right');
  // East cluster — the survey.
  const ey = 10, emid = ey + ph / 2 + 4.5;
  px = 902;
  slimGlass(ctx, px, ey, 118, ph, PALETTE.glassSoft);
  text(ctx, 'SCORE', px + 12, emid, SANS(9), PALETTE.road);
  text(ctx, `${finalScore(state)}`, px + 107, emid, SANS(14), PALETTE.cream, 'right');
  px = 1028;
  slimGlass(ctx, px, ey, 164, ph, PALETTE.gold);
  text(ctx, 'THE ATLAS', px + 12, emid, SANS(9), PALETTE.road);
  text(ctx, `${kindsMet(state)} / ${TOTAL_KINDS} MET`, px + 153, emid, SANS(12), PALETTE.gold, 'right');
  reg(state, 'atlas', px, ey, 164, ph);
  button(ctx, state, 'menu', 1200, ey, 68, ph, 'MENU', { small: true });
  // The chain banner, enlarged (v4.7): two lines of the v4.6 glass under
  // the open centre — the chain, bigger, and the material status riding
  // as its own segment of the same strip, the live kinds over the 64.
  const bw = 640, bh = 54, bx = VIEW.width / 2 - bw / 2, byy = 50;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx, byy, bw, bh, 14);
  ctx.fillStyle = 'rgba(3, 14, 34, 0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 220, 255, 0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.clip();
  ctx.fillStyle = 'rgba(140, 220, 255, 0.07)';
  ctx.fillRect(bx, byy, bw, 2);
  ctx.restore();
  text(ctx, 'LAND ▸ DRIVE ▸ FINDS ▸ MATERIALS · FUEL ▸ THE WAY HOME', VIEW.width / 2, byy + 23, SANS(13), PALETTE.cream, 'center');
  text(ctx, `MATERIALS ${materialKinds(state)} / ${TOTAL_MATERIALS} BANKED`, VIEW.width / 2, byy + 43, SANS(12), PALETTE.gold, 'center');
  // The SURVEY LOG (v4.8): the run's own log, last four entries, in a
  // slim glass panel on the east edge under the survey cluster, seated
  // over the unexplored dark where a panel stays readable — clear of
  // the frontier chip below it: if the wrapped entries would run long,
  // the oldest shown entry yields until the panel fits its seat.
  const log = state.log || [];
  if (log.length && surf) {
    const pw = 300, lx = VIEW.width - pw - 12, ly0 = 112;
    const inner = pw - 28;
    const wrapEntry = (s) => {
      ctx.font = SANS(9);
      const lines = [];
      let cur = '';
      for (const w of s.split(' ')) {
        const t = cur ? `${cur} ${w}` : w;
        if (cur && ctx.measureText(t).width > inner) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      if (lines.length <= 2) return lines;
      const kept = lines.slice(0, 2);
      let last = kept[1];
      while (last.length > 4 && ctx.measureText(`${last}…`).width > inner) last = last.slice(0, -1);
      kept[1] = `${last}…`;
      return kept;
    };
    let entries = log.slice(-4).map(wrapEntry);
    const panelH = () => 54 + entries.reduce((a, e) => a + e.length, 0) * 12 + (entries.length - 1) * 5;
    while (entries.length > 2 && ly0 + panelH() > 290) entries.shift();
    const lh = panelH();
    slimGlass(ctx, lx, ly0, pw, lh, PALETTE.gold);
    text(ctx, 'SURVEY LOG', lx + 14, ly0 + 24, SANS(12), PALETTE.gold);
    text(ctx, `${log.length} ENTRIES`, lx + pw - 14, ly0 + 24, SANS(9), PALETTE.road, 'right');
    text(ctx, `${state.artifacts || 0} FINDS BANKED · ${surf.finds.filter((f) => f.taken).length}/${surf.finds.length} ON THIS GROUND`, lx + 14, ly0 + 40, SANS(9), PALETTE.road);
    let ty = ly0 + 58;
    for (const lines of entries) {
      for (const ln of lines) { text(ctx, ln, lx + 14, ty, SANS(9), PALETTE.cream); ty += 12; }
      ty += 5;
    }
  }
}

/** The survey's grade, folded into one glass panel (v4.16, on Cio's
 * word: frame 4 becomes a gameplay scene with the grade kept as a
 * compact panel). Every number is read from the live state the win
 * route earned — the same figures the old ledger page carried —
 * seated in the scene's south-east dark, in slimGlass with a gold
 * edge, small enough that the scene stays the frame's subject. */
function drawGradePanel(ctx, state) {
  const w = 312, h = 146, x = VIEW.width - w - 12, y = VIEW.height - 54 - h - 10;
  slimGlass(ctx, x, y, w, h, PALETTE.gold);
  const grade = gradeFor(state);
  text(ctx, 'SURVEY GRADE', x + 16, y + 27, SANS(12), PALETTE.gold);
  text(ctx, grade, x + w - 16, y + 40, SANS(36), grade === 'S' || grade === 'A' ? PALETTE.gold : grade === 'B' || grade === 'C' ? PALETTE.cyan : PALETTE.red, 'right');
  text(ctx, `FINAL SCORE — ${finalScore(state)}`, x + 16, y + 56, SANS(15), PALETTE.cream);
  const landed = state.sector.sites.filter((s) => s.landed).length;
  const taken = state.sector.sites.filter((s) => s.swallowed).length;
  text(ctx, `DISCOVERIES ${discoveryCount(state)} / ${ECON.targetDiscoveries} · SITES LANDED ${landed}`, x + 16, y + 80, SANS(11), PALETTE.cream);
  text(ctx, `FINDS ${state.artifacts || 0} · MATERIALS ${materialsBanked(state)} (${materialKinds(state)}/${TOTAL_MATERIALS} KINDS)`, x + 16, y + 100, SANS(11), PALETTE.cream);
  text(ctx, `SURFACES ${Object.keys(state.surfVisits || {}).length} · DAY ${state.day} / ${ECON.dayLimit} · FUEL ${Math.floor(state.fuel)} / ${state.fuelCap}`, x + 16, y + 120, SANS(11), PALETTE.cream);
  text(ctx, `STORM TOOK ${taken} · ZONES ${zonesCharted(state)} / ${TOTAL_ZONES}`, x + 16, y + 138, SANS(11), PALETTE.road);
}

/** A hex colour taken toward grey and dimmed — the same painting with
 * the light gone out of it, for a material the hold does not carry. */
function desat(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = Math.round(0.35 * r + 0.5 * g + 0.15 * b);
  const mix = (c) => Math.round((c + (lum - c) * 0.88) * 0.8);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** A material kind's finish — body, light and dark of the substance its
 * name names (brass is brass, echo crystal violet, ice its own blue),
 * falling back to the world's own tones for the kinds unnamed here. */
function matFinish(name, theme) {
  const n = name.toUpperCase();
  if (n.includes('OBSIDIAN') || n.includes('COAL')) return ['#241D33', '#7A639E', '#070510'];
  if (n.includes('ECHO')) return ['#8A6FE8', '#DCCBFF', '#3A2470'];
  if (n.includes('ICE') || n.includes('RIME') || n.includes('FROST') || n.includes('SLEET') || n.includes('GLACIER') || n.includes('WINTER')) return ['#AEEBFF', '#FFFFFF', '#3E7CA8'];
  if (n.includes('BRASS')) return ['#C9973F', '#FFE6A8', '#6E4A12'];
  if (n.includes('COPPER') || n.includes('BRONZE')) return ['#B26A34', '#F4BC8A', '#5A3010'];
  if (n.includes('GOLD')) return ['#D9A92C', '#FFEF9E', '#7A5A0C'];
  if (n.includes('SILVER')) return ['#BCC9D8', '#F6FAFF', '#5C7186'];
  if (n.includes('STEEL') || n.includes('IRON')) return ['#93A8BC', '#EAF4FC', '#42566A'];
  if (n.includes('CRYSTAL') || n.includes('GLASS') || n.includes('DIAMOND')) return ['#7FD0E4', '#EAFBFF', '#2C6E88'];
  if (n.includes('AMBER') || n.includes('RESIN')) return ['#D9822B', '#FFD98F', '#7A3E08'];
  if (n.includes('PEARL')) return ['#EFE6DA', '#FFFFFF', '#9A8C7C'];
  if (n.includes('WAX')) return ['#E4C98F', '#FFF3D0', '#96742F'];
  if (n.includes('OIL') || n.includes('DEW')) return ['#D9B23C', '#FFEC9E', '#7A5E0C'];
  if (n.includes('LEAF') || n.includes('SILK') || n.includes('WOOL') || n.includes('FIBRE') || n.includes('KELP') || n.includes('FERN')) return ['#5FA84E', '#C4F2A8', '#26541C'];
  if (n.includes('CORAL')) return ['#E87A5A', '#FFC4A8', '#8E3A22'];
  if (n.includes('BONE') || n.includes('IVORY') || n.includes('VELLUM')) return ['#E2D6BC', '#FFFBEF', '#8A7A58'];
  if (n.includes('WOOD') || n.includes('OAK')) return ['#8A5A30', '#D9A869', '#42260E'];
  return [theme.icon, theme.accent, theme.mid];
}

/** A material kind's silhouette, again from its name: a plate is a slab,
 * an astrolabe a ring, wire a coil — one painted emblem per substance. */
function matShape(name) {
  const n = name.toUpperCase();
  if (n.includes('ASTROLABE')) return 'ring';
  if (n.includes('PLATE')) return 'slab';
  if (n.includes('WIRE') || n.includes('FIBRE') || n.includes('WOOL') || n.includes('SILK')) return 'coil';
  if (n.includes('INGOT')) return 'ingot';
  if (n.includes('SEAL') || n.includes('WAX')) return 'seal';
  if (n.includes('CRYSTAL') || n.includes('GLASS') || n.includes('DIAMOND')) return 'crystal';
  if (n.includes('PEARL') || n.includes('CELL') || n.includes('CORE')) return 'orb';
  if (n.includes('AMBER') || n.includes('RESIN') || n.includes('OIL') || n.includes('DEW') || n.includes('HEART')) return 'drop';
  return 'chunk';
}

/** One material icon, painted — gradient body, facets, rim light and,
 * when the hold carries the kind, the glints of a thing in hand. In
 * grey it is the same painting desaturated: the shape stays readable,
 * the colour is what is missing. */
function drawMaterialIcon(ctx, name, cx, cy, r, theme, got) {
  let [body, light, dark] = matFinish(name, theme);
  if (!got) { body = desat(body); light = desat(light); dark = desat(dark); }
  const shape = matShape(name);
  ctx.save();
  ctx.fillStyle = 'rgba(1, 6, 18, 0.45)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.95, r * 0.8, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  const vgrad = () => {
    const g = ctx.createLinearGradient(cx - r * 0.4, cy - r, cx + r * 0.3, cy + r);
    g.addColorStop(0, light); g.addColorStop(0.45, body); g.addColorStop(1, dark);
    return g;
  };
  const poly = (pts, fill) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  };
  const glint = (gx, gy, gr) => {
    ctx.beginPath();
    ctx.moveTo(gx, gy - gr); ctx.quadraticCurveTo(gx, gy, gx + gr, gy);
    ctx.quadraticCurveTo(gx, gy, gx, gy + gr); ctx.quadraticCurveTo(gx, gy, gx - gr, gy);
    ctx.quadraticCurveTo(gx, gy, gx, gy - gr);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; ctx.fill();
  };
  if (shape === 'slab') {
    poly([[cx - r, cy - r * 0.42], [cx + r * 0.92, cy - r * 0.66], [cx + r, cy + r * 0.5], [cx - r * 0.92, cy + r * 0.72]], vgrad());
    poly([[cx - r * 0.78, cy - r * 0.3], [cx + r * 0.72, cy - r * 0.48], [cx + r * 0.78, cy + r * 0.36], [cx - r * 0.72, cy + r * 0.52]], 'rgba(255, 255, 255, 0.16)');
    ctx.fillStyle = dark;
    for (const [rx, ry] of [[-0.68, -0.28], [0.62, -0.4], [-0.6, 0.42], [0.68, 0.3]]) {
      ctx.beginPath(); ctx.arc(cx + rx * r, cy + ry * r, r * 0.09, 0, Math.PI * 2); ctx.fill();
    }
  } else if (shape === 'coil') {
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r * 1.05);
    g.addColorStop(0, light); g.addColorStop(0.55, body); g.addColorStop(1, dark);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    for (let k = 0; k < 3; k += 1) {
      ctx.beginPath(); ctx.arc(cx, cy, r * (0.78 - k * 0.2), 0, Math.PI * 2);
      ctx.strokeStyle = k % 2 ? 'rgba(255, 255, 255, 0.30)' : 'rgba(0, 0, 0, 0.30)';
      ctx.lineWidth = 1.3; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.17, 0, Math.PI * 2); ctx.fillStyle = light; ctx.fill();
  } else if (shape === 'ingot') {
    poly([[cx - r * 0.52, cy - r * 0.62], [cx + r * 0.52, cy - r * 0.62], [cx + r, cy + r * 0.58], [cx - r, cy + r * 0.58]], vgrad());
    poly([[cx - r * 0.52, cy - r * 0.62], [cx + r * 0.52, cy - r * 0.62], [cx + r * 0.66, cy - r * 0.3], [cx - r * 0.66, cy - r * 0.3]], 'rgba(255, 255, 255, 0.38)');
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.3); ctx.lineTo(cx + r * 0.1, cy + r * 0.55); ctx.stroke();
  } else if (shape === 'crystal') {
    poly([[cx - r * 0.2, cy + r * 0.8], [cx - r * 0.95, cy + r * 0.3], [cx - r * 0.62, cy - r * 0.35], [cx - r * 0.28, cy + r * 0.05]], dark);
    poly([[cx, cy - r * 1.08], [cx + r * 0.62, cy + r * 0.22], [cx + r * 0.34, cy + r * 0.85], [cx - r * 0.36, cy + r * 0.85], [cx - r * 0.64, cy + r * 0.05]], vgrad());
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 1.02); ctx.lineTo(cx - r * 0.02, cy + r * 0.8); ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath(); ctx.moveTo(cx - r * 0.64, cy + r * 0.05); ctx.lineTo(cx + r * 0.62, cy + r * 0.22); ctx.stroke();
  } else if (shape === 'drop') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.02);
    ctx.bezierCurveTo(cx + r * 0.88, cy + r * 0.05, cx + r * 0.66, cy + r * 0.88, cx, cy + r * 0.92);
    ctx.bezierCurveTo(cx - r * 0.66, cy + r * 0.88, cx - r * 0.88, cy + r * 0.05, cx, cy - r * 1.02);
    ctx.fillStyle = vgrad(); ctx.fill();
    const glow = ctx.createRadialGradient(cx, cy + r * 0.34, 1, cx, cy + r * 0.34, r * 0.52);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.5)'); glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.34, r * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - r * 0.3, cy + r * 0.02, r * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'; ctx.fill();
  } else if (shape === 'orb') {
    const g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.08, cx, cy, r * 1.02);
    g.addColorStop(0, light); g.addColorStop(0.5, body); g.addColorStop(1, dark);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2); ctx.fillStyle = light; ctx.fill();
  } else if (shape === 'seal') {
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2); ctx.fillStyle = dark; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.fillStyle = vgrad(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI * 4) / 5;
      const px = cx + Math.cos(a) * r * 0.42;
      const py = cy + Math.sin(a) * r * 0.42;
      if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fillStyle = light; ctx.fill();
  } else if (shape === 'ring') {
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
    ctx.strokeStyle = body; ctx.lineWidth = r * 0.34; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.97, Math.PI * 0.85, Math.PI * 1.55);
    ctx.strokeStyle = light; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)'; ctx.lineWidth = 1.4;
    for (const a of [0.4, Math.PI / 2 + 0.4, Math.PI + 0.4, Math.PI * 1.5 + 0.4]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2);
      ctx.lineTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(cx - r * 0.1, cy - r * 0.12, 0.5, cx, cy, r * 0.3);
    g.addColorStop(0, light); g.addColorStop(1, body);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.27, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  } else { // chunk — a forged, faceted piece of the ground itself
    const jit = [1, 0.82, 0.96, 0.78, 0.93, 0.8];
    const pts = jit.map((j, k) => {
      const a = (k / 6) * Math.PI * 2 - 0.5;
      return [cx + Math.cos(a) * r * j, cy + Math.sin(a) * r * j];
    });
    poly(pts, vgrad());
    for (let k = 0; k < 6; k += 1) {
      const p = pts[k];
      const q = pts[(k + 1) % 6];
      poly([[cx, cy], p, q], k % 2 ? 'rgba(0, 0, 0, 0.20)' : 'rgba(255, 255, 255, 0.15)');
    }
  }
  if (got) {
    glint(cx - r * 0.42, cy - r * 0.5, r * 0.3);
    glint(cx + r * 0.52, cy + r * 0.16, r * 0.17);
  }
  ctx.restore();
}

/** THE MATERIALS BANNER (v4.17, on Cio's word — "tambah banner material
 * yang bisa didapatkan di planet dia landing dengan full icon tingkat 9
 * nya", "dapat icon berwarna kalau belum icon abu abu", and then that
 * it ride BOTH surface frames, the drive's and the grade's): on any
 * ground the rover is down on, the west instruments gain a third panel —
 * the materials THIS planet's ground holds, read from the surface's own
 * finds through materials.js (a find of form i banks kind i mod 8 of
 * the family), each with its own painted icon. A kind the hold already
 * carries stands in full colour with its banked mark; a kind not yet
 * won stands in the same painting gone grey. The seat is the west
 * column under SCIENCE and DAY — clear of the rover, the finds, the
 * frontier and the grade panel in the south-east. */
function drawMaterialBanner(ctx, state) {
  const surf = state.surface;
  if (!surf) return;
  const theme = surfaceThemeFor(surf.siteType, surf.variant || 0);
  const kinds = [];
  for (const f of surf.finds) {
    const m = materialFor(surf.siteType, f.i);
    if (!kinds.find((k) => k.key === m.key)) kinds.push(m);
  }
  if (!kinds.length) return;
  const hold = state.materials || {};
  const rows = kinds.map((m) => ({ name: m.name, count: hold[m.key] || 0 }));
  const got = rows.filter((k) => k.count > 0).length;
  const w = 412, h = 92, x = 12, y = 178;
  slimGlass(ctx, x, y, w, h, PALETTE.gold);
  text(ctx, `${surf.siteName} — MATERIALS`, x + 14, y + 24, SANS(11), PALETTE.gold);
  text(ctx, `${got} / ${rows.length} BANKED`, x + w - 14, y + 24, SANS(9), got ? PALETTE.cream : PALETTE.road, 'right');
  const cw = (w - 20) / rows.length;
  rows.forEach((k, i) => {
    const cx = x + 10 + cw * (i + 0.5);
    const cy = y + 54;
    const has = k.count > 0;
    ctx.save();
    if (has) {
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 31);
      glow.addColorStop(0, 'rgba(245, 198, 29, 0.20)');
      glow.addColorStop(1, 'rgba(245, 198, 29, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 31, cy - 31, 62, 62);
    }
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(3, 14, 34, 0.55)';
    ctx.fill();
    ctx.strokeStyle = has ? 'rgba(245, 198, 29, 0.7)' : 'rgba(100, 134, 172, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    if (!has) { ctx.save(); ctx.globalAlpha = 0.7; }
    drawMaterialIcon(ctx, k.name, cx, cy, 16.5, theme, has);
    if (!has) ctx.restore();
    if (has) {
      ctx.beginPath(); ctx.arc(cx + 16, cy - 16, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(3, 14, 34, 0.88)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1;
      ctx.stroke();
      text(ctx, k.count > 1 ? `${k.count}` : '✓', cx + 16, cy - 12.5, SANS(8.5), PALETTE.gold, 'center');
    }
    text(ctx, k.name.toUpperCase(), cx, y + 86, SANS(8.5), has ? PALETTE.cream : PALETTE.road, 'center');
  });
}

export function drawSurface(ctx, state) {
  const surf = state.surface;
  // This world's own lighting of its family's surface (SURFACE.variants):
  // the backdrop painting and the ground's theme both turn with it.
  const theme = surfaceThemeFor(surf.siteType, surf.variant || 0);
  const land = surfaceBackdrop(surf.siteType, surf.variant || 0);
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
  // The new atmosphere in the surface sky too (Cio's reference colours): an
  // indigo-violet wash deepening the top of the sky and a warm sun glow in
  // the west, laid over the painting without touching the ground's numbers.
  const wash = ctx.createLinearGradient(0, 0, 0, 430);
  wash.addColorStop(0, 'rgba(52, 18, 104, 0.26)');
  wash.addColorStop(0.6, 'rgba(52, 18, 104, 0.07)');
  wash.addColorStop(1, 'rgba(52, 18, 104, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, VIEW.width, 430);
  // ONE SUN (the v4 grade): the surface sky is graded into the sector's one
  // light — the nebula's indigo dusk settles over the eastern sky (the
  // painting's shadow side), so even an ember noon carries the SPRINGTIDE
  // shadow colour the space frames wear.
  const dusk = ctx.createLinearGradient(VIEW.width, 0, VIEW.width * 0.2, 460);
  dusk.addColorStop(0, 'rgba(30, 12, 72, 0.36)');
  dusk.addColorStop(0.55, 'rgba(30, 12, 72, 0.12)');
  dusk.addColorStop(1, 'rgba(30, 12, 72, 0)');
  ctx.fillStyle = dusk;
  ctx.fillRect(0, 0, VIEW.width, 470);
  const sg = ctx.createRadialGradient(70, 30, 10, 70, 30, 320);
  sg.addColorStop(0, 'rgba(255, 120, 40, 0.17)');
  sg.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, 420, 360);
  // The same sun's wide halo, breathing over the whole west of the sky.
  const halo = ctx.createRadialGradient(70, 30, 60, 70, 30, 640);
  halo.addColorStop(0, 'rgba(255, 150, 50, 0.08)');
  halo.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 720, 470);

  // THE STORM, gathering (v4.16, the grade frame's scene): on the run
  // that flew home, the front is in the sector and closing — dark
  // weather banks up in the WEST sky, over the way home, in seeded
  // pigment pools in the backdrop's own hand, with the wind already
  // streaking east off its face. Painted only: no number moves.
  if (state.gradePanel) {
    for (let i = 0; i < 7; i += 1) {
      const cx = 30 + hs(i * 3.7 + 1) * 480;
      const cy = 92 + hs(i * 5.3 + 2) * 190;
      const r = 90 + hs(i * 7.9 + 3) * 110;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(0, 'rgba(22, 10, 52, 0.42)');
      g.addColorStop(0.7, 'rgba(22, 10, 52, 0.20)');
      g.addColorStop(1, 'rgba(22, 10, 52, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(190, 215, 255, 0.18)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 5; i += 1) {
      const y = 150 + i * 34 + hs(i * 4.1) * 12;
      const x = 40 + hs(i * 6.3) * 200;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 130 + hs(i * 2.9) * 90, y - 7); ctx.stroke();
    }
    ctx.restore();
  }

  // The ember light pools low over the ground line (v4.6, on Cio's word —
  // Luna's light, not a ruled grade): the west's warmth gathers along the
  // horizon and dies gradually eastward, so the painting and the ground
  // breathe one warm air and no wash ends on a hard edge.
  const pool = ctx.createRadialGradient(400, 668, 40, 400, 668, 620);
  pool.addColorStop(0, 'rgba(255, 138, 44, 0.13)');
  pool.addColorStop(0.55, 'rgba(255, 110, 36, 0.05)');
  pool.addColorStop(1, 'rgba(255, 110, 36, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, 240, VIEW.width, 460);
  const pool2 = ctx.createRadialGradient(120, 700, 20, 120, 700, 380);
  pool2.addColorStop(0, 'rgba(255, 170, 70, 0.10)');
  pool2.addColorStop(1, 'rgba(255, 170, 70, 0)');
  ctx.fillStyle = pool2;
  ctx.fillRect(0, 330, 520, 370);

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
  // (The rim stroke is laid after the painted ground below, so the
  // painting never covers the crest's lit edge.)
  // ONE SUN on the ground too (the v4 grade): the flat band is broken into
  // painted pools of light and shadow — warm lit pools seeded along the
  // ground, indigo shadow pools between them — and the whole band is graded
  // west to east, warm at the sun's side, indigo where the light gives out,
  // so the ground sits in the same light as the sky above it.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-4, VIEW.height);
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) ctx.lineTo(sx, gy(camX + sx));
  ctx.lineTo(VIEW.width + 4, VIEW.height);
  ctx.closePath();
  ctx.clip();
  // The painted ground (v4.2): the ember cross-section painting, turned to
  // this world's family in sprites.js, mirror-tiled along the drive so the
  // seam never shows, its sunlit crust riding just above the crest line —
  // the ground is a painting now, in the backdrop's own hand, and the
  // theme wash + light pools below seat it in this world's light.
  const strip = groundStrip(surf.siteType, surf.variant || 0);
  if (strip) {
    const tileW = 768;
    const tileH = 176;
    const topY = floorY - 58;
    const k0 = Math.floor(camX / tileW);
    for (let k = k0; k * tileW - camX < VIEW.width; k += 1) {
      const sx = k * tileW - camX;
      if (k % 2 === 0) {
        ctx.drawImage(strip, sx, topY, tileW, tileH);
      } else {
        ctx.save();
        ctx.translate(sx + tileW, topY);
        ctx.scale(-1, 1);
        ctx.drawImage(strip, 0, 0, tileW, tileH);
        ctx.restore();
      }
    }
    // Seat wash: the world's own theme colours laid over the painting —
    // a whisper on ember (its native family), stronger on turned worlds.
    const washG = ctx.createLinearGradient(0, floorY - 56, 0, VIEW.height);
    washG.addColorStop(0, theme.top);
    washG.addColorStop(0.35, theme.mid);
    washG.addColorStop(1, theme.bottom);
    ctx.save();
    ctx.globalAlpha = surf.siteType === 'ember' ? 0.20 : 0.30;
    ctx.fillStyle = washG;
    ctx.fillRect(0, floorY - 56, VIEW.width, VIEW.height - floorY + 56);
    ctx.restore();
  }
  for (let i = 0; i < 26; i += 1) {
    const wx = i * 97 + ((i * 53) % 41);
    const sx = wx - camX;
    if (sx < -190 || sx > VIEW.width + 190) continue;
    const py = gy(wx) + 16 + ((i * 37) % 44);
    const pr = 60 + ((i * 29) % 70);
    const warm = i % 3 !== 2;
    const pg = ctx.createRadialGradient(sx, py, 4, sx, py, pr);
    pg.addColorStop(0, warm ? 'rgba(255, 158, 64, 0.10)' : 'rgba(14, 6, 40, 0.20)');
    pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pg;
    ctx.fillRect(sx - pr, py - pr, pr * 2, pr * 2);
  }
  // (v4.2: the v4.1 in-code mottling — dabs, strata streaks, accent
  // cracks, pebble specks — retired here; the painted strip above now
  // carries the ground's geology in the backdrop's own hand.)
  // The depths settle (v4.2, second pass): the band darkens toward the
  // frame's foot into the SPRINGTIDE indigo, so the painted ground sits
  // in the same fall of light as the old band and the finds' names —
  // lettered on the ground face — stay readable against it.
  if (strip) {
    const depthShade = ctx.createLinearGradient(0, floorY - 58, 0, VIEW.height);
    depthShade.addColorStop(0, 'rgba(12, 5, 26, 0)');
    depthShade.addColorStop(0.55, 'rgba(12, 5, 26, 0.14)');
    depthShade.addColorStop(1, 'rgba(12, 5, 26, 0.36)');
    ctx.fillStyle = depthShade;
    ctx.fillRect(0, floorY - 58, VIEW.width, VIEW.height - floorY + 58);
  }
  const groundLight = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  groundLight.addColorStop(0, 'rgba(255, 150, 50, 0.13)');
  groundLight.addColorStop(0.45, 'rgba(255, 150, 50, 0)');
  groundLight.addColorStop(0.75, 'rgba(16, 6, 44, 0.10)');
  groundLight.addColorStop(1, 'rgba(16, 6, 44, 0.24)');
  ctx.fillStyle = groundLight;
  ctx.fillRect(0, floorY - 110, VIEW.width, VIEW.height - floorY + 110);
  ctx.restore();
  // The crest's light, melted (v4.6): a wide warm breath stroked under
  // the rim first, so the lit edge rests in the scene's air instead of
  // ruled across the painting.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 170, 80, 0.15)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) {
    const yy = gy(camX + sx);
    if (sx === -4) ctx.moveTo(sx, yy); else ctx.lineTo(sx, yy);
  }
  ctx.stroke();
  ctx.restore();
  // The crest's lit edge, laid over the painting (moved here in v4.2).
  ctx.strokeStyle = theme.rim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) {
    const yy = gy(camX + sx);
    if (sx === -4) ctx.moveTo(sx, yy); else ctx.lineTo(sx, yy);
  }
  ctx.stroke();
  // The crest's broken light (v4.1): the sun strikes the ridge in short
  // painted strokes, seeded along the top — not one ruled line.
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.33)';
  ctx.lineWidth = 1.3;
  for (let sx = -4; sx <= VIEW.width + 8; sx += 13) {
    const wx = camX + sx;
    if (hs(wx * 0.61) < 0.38) continue;
    ctx.beginPath();
    ctx.moveTo(sx, gy(wx) - 0.6);
    ctx.lineTo(sx + 8, gy(wx + 8) - 0.6);
    ctx.stroke();
  }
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

  // Ground hazards: the seeded spire fields, drawn on the ground they
  // guard — dark teeth in the world's accent, named in the open, so the
  // burn they charge (x3, surface.js) is read before it is paid.
  for (const hz of surf.hazards || []) {
    const hx0 = hz.x0 - camX;
    const hx1 = hz.x1 - camX;
    if (hx1 < -40 || hx0 > VIEW.width + 40) continue;
    const inField = surf.rover.x >= hz.x0 && surf.rover.x <= hz.x1;
    ctx.fillStyle = inField ? 'rgba(255, 90, 78, 0.85)' : theme.accent;
    ctx.globalAlpha = inField ? 0.95 : 0.75;
    const teeth = Math.max(3, Math.floor((hz.x1 - hz.x0) / 22));
    for (let t = 0; t < teeth; t += 1) {
      const wxt = hz.x0 + (t + 0.5) * ((hz.x1 - hz.x0) / teeth);
      const tx = wxt - camX;
      const th = 20 + ((t * 29) % 13);
      const byy = gy(wxt) + 3;
      // Two-tone teeth (v4.1): the west face catches the sun, the east
      // face falls into the SPRINGTIDE shade — the field sits in the light.
      ctx.beginPath();
      ctx.moveTo(tx - 8, byy); ctx.lineTo(tx, byy - th); ctx.lineTo(tx, byy);
      ctx.closePath(); ctx.fill();
      ctx.save();
      ctx.globalAlpha *= 0.42;
      ctx.fillStyle = '#10082E';
      ctx.beginPath();
      ctx.moveTo(tx, byy - th); ctx.lineTo(tx + 8, byy); ctx.lineTo(tx, byy);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    text(ctx, `⚠ ${hz.name} — BURN x${SURFACE.hazardBurn}`, (hx0 + hx1) / 2, gy((hz.x0 + hz.x1) / 2) - 44, SANS(10), inField ? PALETTE.red : theme.accent, 'center');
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

  // The discovery moment (v4.16, the grade frame's scene): the nearest
  // untaken LEGENDARY find ahead of the rover wears its light openly —
  // widening rings in its own gold around the find's ring, and a glass
  // tag above naming what it is — so the still reads as the second
  // the survey found it. The find is the ground's own (its rarity is
  // the seed's, not the frame's invention).
  if (state.gradePanel) {
    const hero = surf.finds.find((f) => !f.taken && f.rarity === 'LEGENDARY' && f.x >= surf.rover.x)
      || surf.finds.find((f) => !f.taken && f.rarity === 'LEGENDARY');
    if (hero) {
      const hx = hero.x - camX;
      const hy = gy(hero.x) - 26;
      if (hx > -80 && hx < VIEW.width + 80) {
        const glow = ctx.createRadialGradient(hx, hy, 4, hx, hy, 84);
        glow.addColorStop(0, 'rgba(245, 198, 29, 0.20)');
        glow.addColorStop(1, 'rgba(245, 198, 29, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(hx - 84, hy - 84, 168, 168);
        for (let i = 0; i < 3; i += 1) {
          ctx.save();
          ctx.globalAlpha = 0.7 - i * 0.22;
          ctx.strokeStyle = '#F5C61D';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(hx, hy, 36 + i * 15 + Math.sin(state.time * 2.2 + i * 1.3) * 2.5, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
        const tw = 168, th = 32, tx = hx - tw / 2, ty = hy - 108;
        scanChip(ctx, tx, ty, tw, th);
        text(ctx, '★ LEGENDARY', hx, ty + 21, SANS(12), '#F5C61D', 'center');
      }
    }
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

  // The scan frontier (v4.5, on Cio's word over his reference frame; the
  // light re-graded v4.6, again on his word — "jangan terlalu kaku"):
  // east of the rover's reach the ground is country no survey has
  // touched, and the frame says so in a still — but the dark now gathers
  // the way dusk does, in one long gradual fall of the one sun's light,
  // and the frontier itself is a bank of lit mist breathing along a
  // gently wandering line, never a laser seam. Warm sunset air bleeds a
  // little way into the fall before it dies. The glass chip seated in
  // the dark still names it, so the black reads as UNEXPLORED, never as
  // a painting that ran out. The finds already pinged stay lit on this
  // side of the fall; nothing beyond it is drawn at all — the veil is
  // laid over whatever the world put there.
  if (!surf.veiled) {
    const fx = rx + 248;
    if (fx < VIEW.width - 170) {
      const vTop = 86;
      const vBot = VIEW.height - 54;
      // The fall of light: six stops easing into the SPRINGTIDE dark.
      const vg = ctx.createLinearGradient(fx - 150, 0, fx + 170, 0);
      vg.addColorStop(0, 'rgba(6, 7, 22, 0)');
      vg.addColorStop(0.3, 'rgba(6, 7, 22, 0.13)');
      vg.addColorStop(0.52, 'rgba(6, 7, 22, 0.34)');
      vg.addColorStop(0.7, 'rgba(6, 7, 22, 0.59)');
      vg.addColorStop(0.86, 'rgba(6, 7, 22, 0.83)');
      vg.addColorStop(1, 'rgba(6, 7, 22, 0.94)');
      ctx.fillStyle = vg;
      ctx.fillRect(fx - 150, 0, 320, vBot);
      ctx.fillStyle = 'rgba(6, 7, 22, 0.94)';
      ctx.fillRect(fx + 170, 0, VIEW.width - fx - 170, vBot);
      // The warm bleed: the sun's air dying into the fog.
      const bleed = ctx.createLinearGradient(fx - 150, 0, fx + 130, 0);
      bleed.addColorStop(0, 'rgba(255, 140, 50, 0)');
      bleed.addColorStop(0.45, 'rgba(255, 140, 50, 0.07)');
      bleed.addColorStop(1, 'rgba(255, 140, 50, 0)');
      ctx.fillStyle = bleed;
      ctx.fillRect(fx - 150, 0, 280, vBot);
      // The frontier as lit mist: a wide soft glow where the scan's
      // light thins, and seeded puffs drifting along a wandering line.
      const glow = ctx.createLinearGradient(fx - 40, 0, fx + 90, 0);
      glow.addColorStop(0, 'rgba(170, 220, 255, 0)');
      glow.addColorStop(0.5, 'rgba(170, 220, 255, 0.09)');
      glow.addColorStop(1, 'rgba(170, 220, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(fx - 40, vTop - 30, 130, vBot - vTop + 30);
      for (let i = 0; i < 15; i += 1) {
        const my = vTop + 16 + i * ((vBot - vTop - 30) / 14);
        const mx = fx + 22 + Math.sin(my * 0.011 + 1.7) * 9 + (hs(i * 3.31) - 0.5) * 14;
        const mr = 42 + hs(i * 7.13) * 46;
        const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
        mg.addColorStop(0, `rgba(196, 232, 255, ${0.05 + hs(i * 5.77) * 0.045})`);
        mg.addColorStop(1, 'rgba(196, 232, 255, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
      }
      // The chip that names the dark, seated in the solid black, clear
      // of the frontier, the rails and the strip.
      const cw = 252;
      const ch = 52;
      const cxp = Math.min(fx + 92, VIEW.width - cw - 18);
      const cyp = 300;
      scanChip(ctx, cxp, cyp, cw, ch);
      text(ctx, 'UNEXPLORED', cxp + cw / 2, cyp + 21, SANS(14), PALETTE.gold, 'center');
      text(ctx, 'BEYOND SCAN RANGE — NO SURVEY DATA', cxp + cw / 2, cyp + 39, SANS(9), PALETTE.road, 'center');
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

  drawSurfaceHud(ctx, state);
  // The materials banner (v4.17): this ground's kinds, west column.
  drawMaterialBanner(ctx, state);
  // Surface strip: the numbers of the dive, on a slim bar whose top edge is
  // cut as a chevron banner line — the banner shape, at the strip's scale.
  // Slimmed in v4.6 (64 → 54) to the reference's measure: the strip is
  // furniture, not a second sky.
  const by = VIEW.height - 54;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.94)';
  ctx.fillRect(0, by, VIEW.width, 54);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, by + 6);
  ctx.lineTo(548, by + 6);
  ctx.lineTo(640, by - 4.5);
  ctx.lineTo(732, by + 6);
  ctx.lineTo(VIEW.width, by + 6);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, by + 8.5);
  ctx.lineTo(552, by + 8.5);
  ctx.lineTo(640, by - 1.5);
  ctx.lineTo(728, by + 8.5);
  ctx.lineTo(VIEW.width, by + 8.5);
  ctx.stroke();
  const out = Math.max(0, Math.round(surf.rover.x - surf.landerX));
  const rc = returnCost(surf);
  const danger = rc >= state.fuel - 1;
  const warn = !danger && rc >= state.fuel * 0.5;
  text(ctx, `SURFACE — ${surf.siteName}`, 14, by + 20, SANS(12), PALETTE.gold);
  text(ctx, surf.veiled ? 'VEILED WORLD — FINDS PAY x2' : `${surf.siteType.toUpperCase()} WORLD`, 14, by + 39, SANS(9), PALETTE.road);
  text(ctx, `OUT ${out} M`, 330, by + 20, SANS(12), PALETTE.cream);
  text(ctx, `FINDS ${surf.finds.filter((f) => f.taken).length}/${surf.finds.length} · ATLAS ${kindsMet(state)}/${TOTAL_KINDS}`, 330, by + 39, SANS(9), PALETTE.road);
  text(ctx, `RETURN COST ${rc} FUEL`, 520, by + 20, SANS(14), danger ? PALETTE.red : warn ? PALETTE.gold : PALETTE.cyan);
  text(ctx, danger ? 'POINT OF NO RETURN' : warn ? 'THE WAY BACK IS NOT FREE' : 'THE WAY BACK IS PAID FOR', 520, by + 39, SANS(9), danger ? PALETTE.red : PALETTE.road);
  text(ctx, `FUEL ${Math.floor(state.fuel)} · MAT ${materialsBanked(state)}`, 800, by + 20, SANS(12), state.fuel < 15 ? PALETTE.red : PALETTE.cream);
  text(ctx, surf.inHazard ? `⚠ ${surf.inHazard} — BURN x${SURFACE.hazardBurn}` : 'A / D OR ◀ ▶ TO DRIVE', 800, by + 39, SANS(9), surf.inHazard ? PALETTE.red : PALETTE.road);
  button(ctx, state, 'liftoff', 1010, by + 10, 250, 34, atLander(surf) ? 'LIFT OFF — RETURN TO ORBIT' : 'LIFT OFF — DRIVE HOME FIRST', { enabled: atLander(surf) });
  // Touch drive pads — touch devices only (see HAS_TOUCH above).
  if (HAS_TOUCH) {
    button(ctx, state, 'tleft', 14, VIEW.height - 150, 76, 64, '◀', {});
    button(ctx, state, 'tright', VIEW.width - 90, VIEW.height - 150, 76, 64, '▶', {});
  }
  // The grade, folded into the scene's corner (v4.16) — drawn last of
  // the furniture, under only the discovery card and the flash.
  if (state.gradePanel) drawGradePanel(ctx, state);
  if (state.card) drawDiscoveryCard(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
