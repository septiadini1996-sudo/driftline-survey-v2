// DRIFTLINE — surface-view.js
// The surface frame: everything the game shows while the rover is down —
// the painted world under its own lighting, the ground and its hazard
// fields, the finds, the lander, and the strip that prices the way home.
// Split out of render.js (the R3 sprint) so the second game's view is a
// file of its own; the shared instruments (text, buttons, HUD, banner,
// find icons) are render.js's and are imported, not copied.
import { VIEW, SURFACE, PALETTE } from './config.js';
import { drawSprite, surfaceBackdrop, groundStrip } from './sprites.js';
import { RARITY } from './discoveries.js';
import { groundH, returnCost, atLander, FIND_ICONS, surfaceThemeFor } from './surface.js';
import { kindsMet, TOTAL_KINDS } from './atlas.js';
import { materialsBanked } from './materials.js';
import { text, button, drawHud, drawDiscoveryCard, drawFindIcon, HAS_TOUCH } from './render.js';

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
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 24, 0.55)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  path();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(17, 60, 114, 0.93)');
  g.addColorStop(0.14, 'rgba(4, 20, 44, 0.95)');
  g.addColorStop(1, 'rgba(4, 20, 44, 0.95)');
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
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1;
  ctx.stroke();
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

  // The scan frontier (v4.5, on Cio's word over his reference frame): east
  // of the rover's reach the ground is country no survey has touched, and
  // the frame says so in a still — the world falls out of the one sun's
  // light into the SPRINGTIDE dark behind a firm lit seam the rover
  // faces, and a glass chip seated in the dark names it, so the black
  // reads as UNEXPLORED, never as a painting that ran out. The finds
  // already pinged stay lit on this side of the seam; nothing beyond it
  // is drawn at all — the veil is laid over whatever the world put there.
  if (!surf.veiled) {
    const fx = rx + 248;
    if (fx < VIEW.width - 170) {
      const vTop = 86;
      const vBot = VIEW.height - 64;
      const vg = ctx.createLinearGradient(fx - 90, 0, fx + 40, 0);
      vg.addColorStop(0, 'rgba(5, 8, 26, 0)');
      vg.addColorStop(0.6, 'rgba(5, 8, 26, 0.52)');
      vg.addColorStop(1, 'rgba(5, 8, 26, 0.93)');
      ctx.fillStyle = vg;
      ctx.fillRect(fx - 90, 0, VIEW.width - fx + 90, vBot);
      ctx.fillStyle = 'rgba(5, 8, 26, 0.93)';
      ctx.fillRect(fx + 40, 0, VIEW.width - fx - 40, vBot);
      // The seam itself: a lit line with seeded ticks pointing east,
      // into the country the rover has not reached.
      ctx.save();
      ctx.strokeStyle = 'rgba(140, 220, 255, 0.16)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(fx + 34, vTop); ctx.lineTo(fx + 34, vBot); ctx.stroke();
      ctx.strokeStyle = 'rgba(196, 236, 255, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(fx + 34, vTop); ctx.lineTo(fx + 34, vBot); ctx.stroke();
      ctx.strokeStyle = 'rgba(196, 236, 255, 0.55)';
      ctx.lineWidth = 1.4;
      for (let ty = vTop + 24; ty < vBot - 12; ty += 44) {
        const tl = 7 + hs(ty * 0.77) * 8;
        ctx.beginPath(); ctx.moveTo(fx + 34, ty); ctx.lineTo(fx + 34 + tl, ty + 5); ctx.stroke();
      }
      ctx.restore();
      // The chip that names the dark, seated in the solid black, clear
      // of the seam, the rails and the strip.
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

  drawHud(ctx, state);
  // Surface strip: the numbers of the dive, on a slim bar whose top edge is
  // cut as a chevron banner line — the banner shape, at the strip's scale.
  const by = VIEW.height - 64;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.94)';
  ctx.fillRect(0, by, VIEW.width, 64);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, by + 7.5);
  ctx.lineTo(548, by + 7.5);
  ctx.lineTo(640, by - 6.5);
  ctx.lineTo(732, by + 7.5);
  ctx.lineTo(VIEW.width, by + 7.5);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, by + 10.5);
  ctx.lineTo(552, by + 10.5);
  ctx.lineTo(640, by - 2.5);
  ctx.lineTo(728, by + 10.5);
  ctx.lineTo(VIEW.width, by + 10.5);
  ctx.stroke();
  const out = Math.max(0, Math.round(surf.rover.x - surf.landerX));
  const rc = returnCost(surf);
  const danger = rc >= state.fuel - 1;
  const warn = !danger && rc >= state.fuel * 0.5;
  text(ctx, `SURFACE — ${surf.siteName}`, 14, by + 24, SANS(13), PALETTE.gold);
  text(ctx, surf.veiled ? 'VEILED WORLD — FINDS PAY x2' : `${surf.siteType.toUpperCase()} WORLD`, 14, by + 44, SANS(10), PALETTE.road);
  text(ctx, `OUT ${out} M`, 330, by + 24, SANS(13), PALETTE.cream);
  text(ctx, `FINDS ${surf.finds.filter((f) => f.taken).length}/${surf.finds.length} · ATLAS ${kindsMet(state)}/${TOTAL_KINDS}`, 330, by + 44, SANS(10), PALETTE.road);
  text(ctx, `RETURN COST ${rc} FUEL`, 520, by + 24, SANS(15), danger ? PALETTE.red : warn ? PALETTE.gold : PALETTE.cyan);
  text(ctx, danger ? 'POINT OF NO RETURN' : warn ? 'THE WAY BACK IS NOT FREE' : 'THE WAY BACK IS PAID FOR', 520, by + 44, SANS(10), danger ? PALETTE.red : PALETTE.road);
  text(ctx, `FUEL ${Math.floor(state.fuel)} · MAT ${materialsBanked(state)}`, 800, by + 24, SANS(13), state.fuel < 15 ? PALETTE.red : PALETTE.cream);
  text(ctx, surf.inHazard ? `⚠ ${surf.inHazard} — BURN x${SURFACE.hazardBurn}` : 'A / D OR ◀ ▶ TO DRIVE', 800, by + 44, SANS(10), surf.inHazard ? PALETTE.red : PALETTE.road);
  button(ctx, state, 'liftoff', 1010, by + 12, 250, 40, atLander(surf) ? 'LIFT OFF — RETURN TO ORBIT' : 'LIFT OFF — DRIVE HOME FIRST', { enabled: atLander(surf) });
  // Touch drive pads — touch devices only (see HAS_TOUCH above).
  if (HAS_TOUCH) {
    button(ctx, state, 'tleft', 14, VIEW.height - 150, 76, 64, '◀', {});
    button(ctx, state, 'tright', VIEW.width - 90, VIEW.height - 150, 76, 64, '▶', {});
  }
  if (state.card) drawDiscoveryCard(ctx, state);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(245, 198, 29, ${state.flash * 0.25})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
