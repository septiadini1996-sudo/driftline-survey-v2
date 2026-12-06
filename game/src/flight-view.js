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
  for (const [fx, fy, r, c] of clouds) {
    const gx = WORLD.x + fx * WORLD.w;
    const gy = WORLD.y + fy * WORLD.h;
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, r);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  }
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
  // The banded giant, high in the west.
  drawSprite(ctx, 'terran', WORLD.x + WORLD.w * 0.30, WORLD.y + 116, 330, 0);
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
    ctx.fillStyle = '#123E6E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.55)';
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
      drawSprite(ctx, VEILED_KEYS[site.id % VEILED_KEYS.length], site.x, site.y, site.radius * 2.15, 0);
      ctx.strokeStyle = 'rgba(217, 242, 251, 0.6)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(site.x, site.y, site.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      continue;
    }
    drawSprite(ctx, siteSpriteKey(site), site.x, site.y, site.radius * 2.1, 0);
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
    ctx.strokeStyle = 'rgba(217, 242, 251, 0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i += 1) {
      const sx = (i * 173.3 + state.time * 620) % VIEW.width;
      const sy = (i * 97.7) % VIEW.height;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - Math.cos(a) * 34, sy - Math.sin(a) * 34);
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
  const gx = 62; const gy = 51;
  ctx.strokeStyle = 'rgba(100, 134, 172, 0.6)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(gx, gy, 21, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(gx, gy, 21, -Math.PI / 2, -Math.PI / 2 + (fuelPct / 100) * Math.PI * 2); ctx.stroke();
  txt(ctx, 'FUEL', 96, 44, SANS(11), PALETTE.road);
  txt(ctx, `${fuelPct}%`, 96, 74, SANS(27), PALETTE.cream);
  txt(ctx, `${Math.floor(state.fuel)} / ${state.fuelCap}`, 178, 74, SANS(11), PALETTE.road);
  // HULL, under it: the ledger's own verdict on the ship's skin.
  chip(ctx, 22, 92, 232, 34, 9);
  txt(ctx, 'HULL', 38, 114, SANS(11), PALETTE.road);
  ctx.fillStyle = 'rgba(100, 134, 172, 0.35)';
  ctx.fillRect(92, 103, 104, 7);
  ctx.fillStyle = PALETTE.cyan;
  ctx.fillRect(92, 103, 104, 7);
  txt(ctx, 'SOUND', 206, 114, SANS(11), PALETTE.green);

  // THE GATE, top-centre: the countdown the whole survey races.
  chip(ctx, 478, 18, 324, 66);
  txt(ctx, '«', 494, 62, SANS(22), PALETTE.gold, 'center');
  txt(ctx, '»', 786, 62, SANS(22), PALETTE.gold, 'center');
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(536, 46, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(536, 46); ctx.lineTo(536, 37); ctx.moveTo(536, 46); ctx.lineTo(543, 50); ctx.stroke();
  txt(ctx, 'GATE CLOSES IN', 560, 42, SANS(11), PALETTE.road);
  txt(ctx, `${Math.max(0, ECON.dayLimit - state.day)} DAYS`, 560, 72, SANS(24), PALETTE.gold);
  txt(ctx, `DAY ${state.day} OF ${ECON.dayLimit} · ${sitesStanding(state.sector)} OF ${state.sector.sites.length} SITES STAND`, 640, 102, SANS(10), PALETTE.road, 'center');

  // SURVEY DATA, top-right: the science banked and the grade it is earning.
  chip(ctx, 1026, 18, 232, 66);
  ctx.save();
  ctx.translate(1058, 51);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(18, 181, 229, 0.85)';
  ctx.fillRect(-9, -9, 18, 18);
  ctx.fillStyle = PALETTE.pale;
  ctx.fillRect(-4.5, -4.5, 9, 9);
  ctx.restore();
  txt(ctx, 'SURVEY DATA', 1080, 44, SANS(11), PALETTE.road);
  txt(ctx, `${state.science}`, 1080, 74, SANS(27), PALETTE.cream);
  const hx = 1224; const hy = 51;
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
    const px = hx + Math.cos(a) * 21;
    const py = hy + Math.sin(a) * 21;
    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  txt(ctx, gradeFor(state), hx, hy + 8, SANS(19), PALETTE.gold, 'center');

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
  ctx.strokeStyle = PALETTE.glassEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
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
  ctx.fillStyle = 'rgba(18, 181, 229, 0.10)';
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.arc(rcx, rcy, rr, sweep - 0.5, sweep);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(18, 181, 229, 0.65)';
  ctx.beginPath(); ctx.moveTo(rcx, rcy); ctx.lineTo(rcx + Math.cos(sweep) * rr, rcy + Math.sin(sweep) * rr); ctx.stroke();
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
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.arc(rcx, rcy, 3.4, 0, Math.PI * 2); ctx.fill();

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
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 2;
    const cxk = bx + 59;
    if (glyph === 'thrust') {
      ctx.beginPath();
      ctx.moveTo(cxk, by + 14); ctx.lineTo(cxk - 9, by + 30); ctx.lineTo(cxk + 9, by + 30);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cxk - 5, by + 36); ctx.lineTo(cxk, by + 44); ctx.lineTo(cxk + 5, by + 36); ctx.stroke();
    } else if (glyph === 'scan') {
      for (const r3 of [5, 11, 17]) { ctx.beginPath(); ctx.arc(cxk, by + 30, r3, -2.2, -0.9); ctx.stroke(); }
      ctx.fillStyle = PALETTE.cyan;
      ctx.beginPath(); ctx.arc(cxk, by + 30, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (glyph === 'jump') {
      ctx.beginPath();
      ctx.moveTo(cxk - 12, by + 16); ctx.lineTo(cxk - 2, by + 26); ctx.lineTo(cxk - 12, by + 36);
      ctx.moveTo(cxk + 2, by + 16); ctx.lineTo(cxk + 12, by + 26); ctx.lineTo(cxk + 2, by + 36);
      ctx.stroke();
    } else {
      ctx.strokeRect(cxk - 11, by + 15, 22, 22);
      ctx.beginPath();
      ctx.moveTo(cxk, by + 15); ctx.lineTo(cxk, by + 37);
      ctx.moveTo(cxk - 11, by + 26); ctx.lineTo(cxk + 11, by + 26);
      ctx.stroke();
    }
    txt(ctx, label, cxk, by + 62, SANS(12), PALETTE.pale, 'center');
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
