// DRIFTLINE — surface-view.js
// The surface frame: everything the game shows while the rover is down —
// the painted world under its own lighting, the ground and its hazard
// fields, the finds, the lander, and the strip that prices the way home.
// Split out of render.js (the R3 sprint) so the second game's view is a
// file of its own; the shared instruments (text, buttons, HUD, banner,
// find icons) are render.js's and are imported, not copied.
import { VIEW, SURFACE, PALETTE } from './config.js';
import { drawSprite, surfaceBackdrop } from './sprites.js';
import { RARITY } from './discoveries.js';
import { groundH, returnCost, atLander, FIND_ICONS, surfaceThemeFor } from './surface.js';
import { kindsMet, TOTAL_KINDS } from './atlas.js';
import { materialsBanked } from './materials.js';
import { text, button, drawHud, drawDiscoveryCard, drawFindIcon, HAS_TOUCH } from './render.js';

const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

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
  ctx.strokeStyle = theme.rim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let sx = -4; sx <= VIEW.width + 8; sx += 8) {
    const yy = gy(camX + sx);
    if (sx === -4) ctx.moveTo(sx, yy); else ctx.lineTo(sx, yy);
  }
  ctx.stroke();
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
  const groundLight = ctx.createLinearGradient(0, 0, VIEW.width, 0);
  groundLight.addColorStop(0, 'rgba(255, 150, 50, 0.13)');
  groundLight.addColorStop(0.45, 'rgba(255, 150, 50, 0)');
  groundLight.addColorStop(0.75, 'rgba(16, 6, 44, 0.10)');
  groundLight.addColorStop(1, 'rgba(16, 6, 44, 0.24)');
  ctx.fillStyle = groundLight;
  ctx.fillRect(0, floorY - 110, VIEW.width, VIEW.height - floorY + 110);
  ctx.restore();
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
      const tx = hz.x0 + (t + 0.5) * ((hz.x1 - hz.x0) / teeth) - camX;
      const th = 20 + ((t * 29) % 13);
      ctx.beginPath();
      ctx.moveTo(tx - 8, gy(hz.x0 + (t + 0.5) * ((hz.x1 - hz.x0) / teeth)) + 3);
      ctx.lineTo(tx, gy(hz.x0 + (t + 0.5) * ((hz.x1 - hz.x0) / teeth)) - th);
      ctx.lineTo(tx + 8, gy(hz.x0 + (t + 0.5) * ((hz.x1 - hz.x0) / teeth)) + 3);
      ctx.closePath(); ctx.fill();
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
