// DRIFTLINE — menu.js
// The main menu (never skipped) and the end-of-survey screen: the commercial shell
// around the game — title, records, how to fly, and the full survey ledger.
import { VIEW, WORLD, PALETTE, ECON, BANNER, CREW } from './config.js';
import { drawSprite, sprite } from './sprites.js';
import { discoveryCount } from './discoveries.js';
import { finalScore, endTitle, endText, ledgerLines, gradeFor, shipCondition } from './economy.js';
import { frontXAt } from './storm.js';
import { reg, drawAtlasPanel, bannerPlate, bannerPlatePath } from './render.js';
import { kindsMet, kindsFiled, FAMILIES, FAMILY_CODE, kindKey, TOTAL_KINDS } from './atlas.js';
import { SURFACE_THEMES } from './surface.js';
import { zonesCharted, TOTAL_ZONES } from './zones.js';
import { materialsBanked, materialKinds, TOTAL_MATERIALS } from './materials.js';

const RECORDS_KEY = 'driftline-records-v2';

const FONT = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Georgia, 'Times New Roman', serif`;
const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

/** A deterministic 0..1 hash — the painter's seeded hand (v4.1). */
function hs(n) { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }

export function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem(RECORDS_KEY) || '[]');
  } catch { return []; }
}

export function saveRecord(state) {
  try {
    const recs = loadRecords();
    recs.push({
      score: finalScore(state),
      discoveries: discoveryCount(state),
      science: state.science,
      day: state.day,
      kind: state.over.kind,
      seed: state.seed,
      when: new Date().toISOString().slice(0, 10),
    });
    recs.sort((a, b) => b.score - a.score);
    localStorage.setItem(RECORDS_KEY, JSON.stringify(recs.slice(0, 5)));
  } catch { /* records are a nicety, never a crash */ }
}

function menuButton(ctx, state, id, x, y, w, h, label, sub = '') {
  const hot = state.hover && state.hover.x >= x && state.hover.x <= x + w && state.hover.y >= y && state.hover.y <= y + h;
  // A chevron banner plate (the game's one banner shape): a darkened cut of
  // the nebula backdrop inside the plate, so the painting shows through,
  // trimmed with a cyan edge and the thin gold line inside it.
  ctx.save();
  bannerPlatePath(ctx, x + w / 2, y + h / 2, w, h);
  ctx.clip();
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, x, y, w, h, x, y, w, h);
  else { ctx.fillStyle = PALETTE.ink; ctx.fillRect(x, y, w, h); }
  ctx.fillStyle = hot ? 'rgba(6, 37, 78, 0.40)' : 'rgba(4, 26, 56, 0.62)';
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  bannerPlatePath(ctx, x + w / 2, y + h / 2, w, h);
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  bannerPlatePath(ctx, x + w / 2, y + h / 2, w - 7, h - 7);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.font = SANS(15);
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + (sub ? 26 : h / 2 + 5));
  if (sub) {
    ctx.font = SANS(10, false);
    ctx.fillStyle = 'rgba(217, 242, 251, 0.88)';
    ctx.fillText(sub, x + w / 2, y + 44);
  }
  ctx.restore();
  reg(state, id, x, y, w, h);
}

export function drawTitle(ctx, state) {
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else { ctx.fillStyle = PALETTE.deep; ctx.fillRect(0, 0, VIEW.width, VIEW.height); }
  const vg = ctx.createRadialGradient(640, 400, 200, 640, 400, 760);
  vg.addColorStop(0, 'rgba(13,5,40,0)');
  vg.addColorStop(1, 'rgba(13,5,40,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // The Kestrel, large, above the title.
  drawSprite(ctx, 'kestrel', 640, 150, 420, -0.06);
  ctx.textAlign = 'center';
  ctx.font = FONT(84);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('DRIFTLINE', 640, 320);
  // The menu's headline rides a wide chevron banner plate.
  bannerPlate(ctx, 640, 372, 820, 74, PALETTE.gold);
  ctx.font = SANS(16, false);
  ctx.fillStyle = PALETTE.pale;
  ctx.fillText('A PAINTED STAR-CHART SURVEY  ·  SURVEY SHIP KESTREL  ·  SECTOR 7G', 640, 358);
  ctx.font = FONT(18);
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText(BANNER.headline, 640, 392);

  const bx = 440, bw = 400;
  let by = 424;
  menuButton(ctx, state, 'new', bx, by, bw, 52, 'NEW SURVEY', 'Chart a fresh sector — seed ' + state.seed);
  by += 62;
  menuButton(ctx, state, 'continue', bx, by, bw, 52, 'CONTINUE', state.saved ? 'Resume the survey in progress' : 'No survey in progress yet');
  by += 62;
  menuButton(ctx, state, 'howto', bx, by, bw, 52, 'HOW TO FLY', 'Thrust, drift, scan, dock — the whole survey in one page');
  by += 62;
  menuButton(ctx, state, 'records', bx, by, bw, 52, 'SECTOR RECORDS', 'Best survey ledgers');
  by += 62;
  menuButton(ctx, state, 'seed', bx, by, bw, 52, 'NEW SECTOR SEED', 'Current seed ' + state.seed);
  menuButton(ctx, state, 'sound', 1180, 16, 48, 32, state.sound ? 'SND' : 'MUTE');
  // THE ATLAS, from the menu too: the matrix and its count, one tap away.
  menuButton(ctx, state, 'atlas', 880, 678, 340, 52, 'THE ATLAS', `${kindsMet(state)} OF ${TOTAL_KINDS} KINDS MET · ${kindsFiled(state)} FILED`);

  // Best ledger on the title screen.
  const recs = loadRecords();
  if (recs.length > 0) {
    ctx.textAlign = 'left';
    ctx.font = SANS(12);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('BEST SURVEY', 60, 700);
    recs.slice(0, 3).forEach((r, i) => {
      ctx.font = SANS(12, false);
      ctx.fillStyle = PALETTE.pale;
      ctx.fillText(`${i + 1}. ${r.score} PTS — ${r.discoveries} discoveries · day ${r.day} · ${r.kind.toUpperCase()}`, 60, 722 + i * 20);
    });
  }
  ctx.textAlign = 'left';
  ctx.font = SANS(11, false);
  ctx.fillStyle = PALETTE.road;
  ctx.fillText('WASD / ARROWS thrust · CLICK a site to select · SCAN reveals · JUMP spends fuel · DOCK to land', 60, 772);
  if (state.howto) drawHowTo(ctx, state);
  if (state.showRecords) drawRecords(ctx, state);
  if (state.showAtlas) drawAtlasPanel(ctx, state);
}

// ---- the captain choice (v-next+) ---------------------------------------------
// A new survey does not fly until the conn has a name: three of the crew can
// captain the Kestrel, and each one's bonus rides the whole run. The cards
// print the bonus in numbers — the choice is a route decision, not a skin.
export function drawCaptain(ctx, state) {
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else { ctx.fillStyle = PALETTE.deep; ctx.fillRect(0, 0, VIEW.width, VIEW.height); }
  const vg = ctx.createRadialGradient(640, 400, 200, 640, 400, 760);
  vg.addColorStop(0, 'rgba(13,5,40,0)');
  vg.addColorStop(1, 'rgba(13,5,40,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawSprite(ctx, 'kestrel', 640, 128, 300, -0.06);
  bannerPlate(ctx, 640, 268, 720, 68, PALETTE.gold);
  ctx.textAlign = 'center';
  ctx.font = FONT(30);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('CHOOSE YOUR CAPTAIN', 640, 264);
  ctx.font = SANS(12, false);
  ctx.fillStyle = PALETTE.pale;
  ctx.fillText('The conn has a name before the sector has a chart — the bonus rides the whole survey', 640, 288);
  const cw = 372, ch = 240, gap = 24;
  const x0 = (VIEW.width - (cw * 3 + gap * 2)) / 2;
  const y0 = 356;
  CREW.forEach((c, i) => {
    const x = x0 + i * (cw + gap);
    const hot = state.hover && state.hover.x >= x && state.hover.x <= x + cw && state.hover.y >= y0 && state.hover.y <= y0 + ch;
    ctx.fillStyle = hot ? 'rgba(10, 52, 102, 0.94)' : PALETTE.panel;
    ctx.fillRect(x, y0, cw, ch);
    ctx.strokeStyle = hot ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = hot ? 2.5 : 1.5;
    ctx.strokeRect(x + 1, y0 + 1, cw - 2, ch - 2);
    ctx.textAlign = 'center';
    ctx.font = SANS(12);
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillText(c.role, x + cw / 2, y0 + 42);
    ctx.font = FONT(30);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(c.name, x + cw / 2, y0 + 84);
    ctx.font = SANS(12, false);
    ctx.fillStyle = PALETTE.road;
    ctx.fillText(c.status, x + cw / 2, y0 + 110);
    ctx.font = SANS(15);
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(c.bonus, x + cw / 2, y0 + 152);
    ctx.font = SANS(11, false);
    ctx.fillStyle = PALETTE.pale;
    const flavor = c.id === 'ada'
      ? 'Reads a world for a whisper of fuel.'
      : c.id === 'ilya'
        ? 'Never pays full price for distance.'
        : 'Every find is priced like a relic.';
    ctx.fillText(flavor, x + cw / 2, y0 + 176);
    ctx.font = SANS(13);
    ctx.fillStyle = hot ? PALETTE.gold : PALETTE.cyan;
    ctx.fillText(`FLY WITH ${c.name.split(' ')[0]} ▸`, x + cw / 2, y0 + 216);
    reg(state, 'captain', x, y0, cw, ch, { captainId: c.id });
  });
  ctx.textAlign = 'left';
  ctx.font = SANS(11, false);
  ctx.fillStyle = PALETTE.road;
  ctx.fillText('The other two fly as crew — PILOT, SURVEYOR and ENGINEER are all aboard either way.', 60, 772);
}

function drawHowTo(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 680, h = 680, x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  bannerPlate(ctx, x + 138, y + 36, 248, 46, PALETTE.gold);
  ctx.textAlign = 'left';
  ctx.font = FONT(26);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('HOW TO FLY', x + 28, y + 48);
  const lines = [
    ['THRUST', 'WASD or arrow keys. Burning costs 3 FUEL per second.'],
    ['DRIFT', 'Release the keys and drift free — but the SOLAR WIND bends you.'],
    ['SCAN', 'Click a site in scanner range, then SCAN (2 FUEL) to reveal it.'],
    ['JUMP', 'Jump to a selected site. Fuel cost grows with distance. Each jump is 1 DAY.'],
    ['DOCK', 'Fly close, then DOCK to land and take what the site holds.'],
    ['DISCOVER', 'Log 19 discoveries, then reach THE CRADLE at the far edge before DAY 40.'],
    ['CAPTAIN', 'Ada: scans −1 fuel. Ilya: jumps −20%. Tomas: finds pay +25%.'],
    ['UPGRADES', 'Spend SCIENCE in the shop. Find a RELIC STATION to unlock it.'],
    ['LAND', 'Dock, then LAND (6 FUEL) to drive the rover. Surface finds pay more —'],
    ['', 'but every metre out is owed back. The RETURN COST is always on screen.'],
    ['RINGS', 'The 144 sites sit in 4 rings around your start. A site pays its'],
    ['', 'science times its ring — x1, x2, x4, x8 — at dock and on finds.'],
    ['ZONES', 'The sector is 10 named zones. A zone is charted when one of'],
    ['', 'its sites is landed — the end screen counts the ten.'],
    ['ATLAS', 'Every surface find is a KIND: 8 families x 12 forms = 96 kinds.'],
    ['', 'Take a find to meet its kind; file its card to file the kind.'],
    ['MATERIALS', 'Every find also banks a MATERIAL: 64 kinds in the sector.'],
    ['', 'The hold counts units banked and kinds met, on the end screen.'],
    ['HAZARDS', 'Worlds carry a hazard of the day — GLARE, ASH, RIME, HUSK, grade I–III,'],
    ['', 'each answered by LENS, SAIL, TANK or HOLD. Unanswered, it bills you.'],
    ['WORKED', 'A site scanned and stripped of finds is WORKED: it seeps science'],
    ['', 'into the hold every day, by ring, until its lade runs dry.'],
    ['CALLS', 'A site may CALL. Answering burns the fuel home and pays a cache.'],
    ['', 'Let it ring, and the storm takes that site sooner.'],
    ['STORM', 'A storm eats the sector from the west, one site at a time, every day.'],
    ['', 'A swallowed site is gone. Cross early, or not at all.'],
    ['LOSE', 'Fuel 0 between sites and the Kestrel is ADRIFT. The survey freezes.'],
  ];
  let cy = y + 88;
  for (const [head, body] of lines) {
    ctx.font = SANS(13);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(head, x + 28, cy);
    ctx.font = SANS(13, false);
    ctx.fillStyle = PALETTE.pale;
    ctx.fillText(body, x + 150, cy);
    cy += 20;
  }
  ctx.font = SANS(12, false);
  ctx.fillStyle = PALETTE.road;
  ctx.fillText('Score = SCIENCE + leftover FUEL × 2 + discoveries × 50.', x + 28, y + h - 70);
  menuButton(ctx, state, 'close-howto', x + w - 140, y + h - 56, 112, 36, 'CLOSE');
}

function drawRecords(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 620, h = 380, x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  bannerPlate(ctx, x + 176, y + 36, 324, 46, PALETTE.gold);
  ctx.textAlign = 'left';
  ctx.font = FONT(26);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SECTOR RECORDS', x + 28, y + 48);
  const recs = loadRecords();
  if (recs.length === 0) {
    ctx.font = SANS(14, false);
    ctx.fillStyle = PALETTE.road;
    ctx.fillText('No surveys flown yet. The chart is waiting.', x + 28, y + 100);
  } else {
    let cy = y + 96;
    recs.forEach((r, i) => {
      ctx.font = SANS(14);
      ctx.fillStyle = PALETTE.cream;
      ctx.fillText(`${i + 1}. ${r.score} PTS`, x + 28, cy);
      ctx.font = SANS(12, false);
      ctx.fillStyle = PALETTE.road;
      ctx.fillText(`${r.discoveries} discoveries · ${r.science} science · day ${r.day} · ${r.kind.toUpperCase()} · ${r.when}`, x + 180, cy);
      cy += 30;
    });
  }
  menuButton(ctx, state, 'close-records', x + w - 140, y + h - 56, 112, 36, 'CLOSE');
}

export function drawEnd(ctx, state) {
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, 0, 0, VIEW.width, VIEW.height);
  else { ctx.fillStyle = PALETTE.deep; ctx.fillRect(0, 0, VIEW.width, VIEW.height); }
  ctx.fillStyle = 'rgba(10, 8, 44, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 780, h = 584, x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  // ONE SUN (the v4 grade): the ledger panel is lit like every other surface
  // in the game — the westering sun's warm pool in its top-left, the
  // nebula's indigo shade along its lower right.
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const endSun = ctx.createRadialGradient(x + w * 0.10, y + h * 0.05, 4, x + w * 0.10, y + h * 0.05, Math.max(w, h) * 0.9);
  endSun.addColorStop(0, 'rgba(255, 176, 84, 0.13)');
  endSun.addColorStop(0.55, 'rgba(255, 140, 50, 0.045)');
  endSun.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = endSun;
  ctx.fillRect(x, y, w, h);
  const endShade = ctx.createLinearGradient(x, y, x + w, y + h);
  endShade.addColorStop(0.55, 'rgba(16, 6, 44, 0)');
  endShade.addColorStop(1, 'rgba(16, 6, 44, 0.20)');
  ctx.fillStyle = endShade;
  ctx.fillRect(x, y, w, h);
  // Painted material (v4.1): the ledger panel is pigment, not flat navy —
  // seeded mottling through its body, warm flecks near the sun's corner,
  // so the panel belongs to the same painted family as the glass.
  for (let i = 0; i < 24; i += 1) {
    const mx = x + hs(i * 7.13) * w;
    const my = y + hs(i * 3.71) * h;
    const mr = 40 + hs(i * 5.37) * 120;
    const mg = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
    mg.addColorStop(0, i % 5 === 0 ? 'rgba(255, 166, 88, 0.05)' : i % 2 ? 'rgba(70, 110, 190, 0.06)' : 'rgba(14, 8, 44, 0.07)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }
  ctx.restore();
  ctx.strokeStyle = state.over.kind === 'win' ? PALETTE.gold : PALETTE.red;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  // The inner hairline and corner ticks of a framed plate (v4.1).
  ctx.strokeStyle = 'rgba(140, 220, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 7.5, y + 7.5, w - 15, h - 15);
  ctx.strokeStyle = state.over.kind === 'win' ? 'rgba(245, 198, 29, 0.65)' : 'rgba(255, 90, 78, 0.65)';
  ctx.lineWidth = 2;
  for (const [cxp, cyp, dx, dy] of [[x + 4, y + 4, 1, 1], [x + w - 4, y + 4, -1, 1], [x + 4, y + h - 4, 1, -1], [x + w - 4, y + h - 4, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cxp + dx * 16, cyp);
    ctx.lineTo(cxp, cyp);
    ctx.lineTo(cxp, cyp + dy * 16);
    ctx.stroke();
  }
  // The end title rides a chevron banner plate, edged by the outcome.
  bannerPlate(ctx, 640, y + 54, 620, 70, state.over.kind === 'win' ? PALETTE.gold : PALETTE.red);
  ctx.textAlign = 'center';
  ctx.font = FONT(44);
  ctx.fillStyle = state.over.kind === 'win' ? PALETTE.gold : PALETTE.red;
  ctx.fillText(endTitle(state.over.kind), 640, y + 72);
  ctx.font = SANS(14, false);
  ctx.fillStyle = PALETTE.pale;
  const words = endText(state.over.kind, state).split(' ');
  let line = '';
  let cy = y + 110;
  ctx.textAlign = 'left';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 80 && line) { ctx.fillText(line, x + 40, cy); line = word; cy += 22; } else line = test;
  }
  if (line) ctx.fillText(line, x + 40, cy);
  cy += 40;
  // Left column: the ledger, the totals, the grade.
  const lx = x + 40;
  ctx.font = FONT(18);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SURVEY LEDGER', lx, cy);
  cy += 28;
  for (const l of ledgerLines(state)) {
    ctx.font = SANS(14);
    ctx.fillStyle = PALETTE.cream;
    ctx.fillText(l, lx, cy);
    cy += 23;
  }
  const landedCount = state.sector.sites.filter((s) => s.landed).length;
  const takenCount = state.sector.sites.filter((s) => s.swallowed).length;
  ctx.font = SANS(14);
  ctx.fillStyle = PALETTE.cream;
  ctx.fillText(`SITES LANDED ${landedCount} · STORM TOOK ${takenCount} · ZONES ${zonesCharted(state)}/${TOTAL_ZONES}`, lx, cy);
  cy += 23;
  ctx.fillText(`ARTIFACTS ${state.artifacts || 0} · MATERIALS ${materialsBanked(state)} (${materialKinds(state)}/${TOTAL_MATERIALS} KINDS) · SURFACES ${Object.keys(state.surfVisits || {}).length}`, lx, cy);
  cy += 23;
  ctx.fillText(shipCondition(state), lx, cy);
  cy += 40;
  ctx.font = FONT(24);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`FINAL SCORE — ${finalScore(state)}`, lx, cy);
  // The grade, big, beside the score.
  const grade = gradeFor(state);
  ctx.font = FONT(64);
  ctx.fillStyle = grade === 'S' || grade === 'A' ? PALETTE.gold : grade === 'B' || grade === 'C' ? PALETTE.cyan : PALETTE.red;
  ctx.fillText(grade, lx + 376, cy + 4);
  ctx.font = SANS(11);
  ctx.fillStyle = PALETTE.road;
  ctx.fillText('GRADE', lx + 376, cy + 22);
  // THE ATLAS in miniature (v-next+): the same 8x12 matrix under the score —
  // families across the top, forms down the side, met kinds lit in their
  // world's own colour, filed kinds framed in gold. The rows tightened
  // when the matrix doubled (the R3 scale package); the anatomy is the same.
  ctx.font = SANS(11);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`THE ATLAS — ${kindsMet(state)} OF ${TOTAL_KINDS} KINDS MET · ${kindsFiled(state)} FILED`, lx, cy + 26);
  FAMILIES.forEach((type, i) => {
    ctx.font = SANS(8);
    ctx.fillStyle = PALETTE.road;
    ctx.fillText(FAMILY_CODE[type], lx + 30 + i * 24, cy + 40);
    const theme = SURFACE_THEMES[type] || SURFACE_THEMES.terran;
    for (let f = 0; f < 12; f += 1) {
      const key = kindKey(type, f);
      const met = !!(state.kindsMet || {})[key];
      const filed = !!(state.kindsFiled || {})[key];
      const cxp = lx + 30 + i * 24;
      const cyp = cy + 44 + f * 9;
      if (met) {
        ctx.fillStyle = theme.icon;
        ctx.fillRect(cxp, cyp, 18, 6);
      } else {
        ctx.strokeStyle = 'rgba(100, 134, 172, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cxp + 0.5, cyp + 0.5, 17, 5);
      }
      if (filed) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(cxp - 0.5, cyp - 0.5, 19, 7);
      }
    }
  });
  for (let f = 0; f < 12; f += 1) {
    ctx.font = SANS(7);
    ctx.fillStyle = PALETTE.road;
    ctx.fillText(`F${f + 1}`, lx, cy + 44 + f * 9 + 6);
  }
  ctx.font = SANS(13, false);
  ctx.fillStyle = PALETTE.pale;
  // Right column: the route map — the sector as it was flown (v-next).
  const mx = x + w - 296, my = y + 150, mw = 256, mh = 196;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.9)';
  ctx.fillRect(mx, my, mw, mh);
  // The route map as a painted instrument (v4.1): the sector's nebula
  // breathes inside its box — violet banks under the dots, warm west.
  ctx.save();
  ctx.beginPath(); ctx.rect(mx + 1, my + 1, mw - 2, mh - 2); ctx.clip();
  for (let i = 0; i < 7; i += 1) {
    const bx = mx + hs(i * 6.3 + 2) * mw;
    const by = my + hs(i * 4.1 + 5) * mh;
    const br = 26 + hs(i * 8.9) * 52;
    const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
    bg.addColorStop(0, i % 3 === 0 ? 'rgba(255, 166, 88, 0.06)' : i % 2 ? 'rgba(120, 60, 200, 0.13)' : 'rgba(40, 90, 200, 0.11)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
  ctx.font = SANS(11);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('THE ROUTE FLOWN', mx + 10, my + 18);
  const px = (sx) => mx + 10 + ((sx - WORLD.x) / WORLD.w) * (mw - 20);
  const py = (sy) => my + 28 + ((sy - WORLD.y) / WORLD.h) * (mh - 40);
  // The storm front as it stood on the last day.
  const fx = px(frontXAt(state.sector, state.day, state.ship.y));
  if (fx > mx + 4) {
    ctx.strokeStyle = 'rgba(190, 130, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(Math.min(fx, mx + mw - 4), my + 26); ctx.lineTo(Math.min(fx, mx + mw - 4), my + mh - 8); ctx.stroke();
  }
  // The route itself, in the order it was landed.
  const visited = state.sector.sites.filter((s) => s.landed);
  if (visited.length > 1) {
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(px(visited[0].x), py(visited[0].y));
    for (const s of visited.slice(1)) ctx.lineTo(px(s.x), py(s.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const s of state.sector.sites) {
    ctx.fillStyle = s.swallowed ? '#3A2A5C' : s.landed ? PALETTE.green : s.type === 'cradle' ? PALETTE.gold : PALETTE.road;
    ctx.beginPath(); ctx.arc(px(s.x), py(s.y), s.type === 'cradle' ? 4.5 : 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = PALETTE.hero;
  ctx.beginPath(); ctx.arc(px(state.ship.x), py(state.ship.y), 4, 0, Math.PI * 2); ctx.fill();
  // Discoveries logged, under the route map.
  ctx.font = SANS(12, false);
  ctx.fillStyle = PALETTE.pale;
  let dy = my + mh + 24;
  if (state.discoveries.length > 0) {
    ctx.fillText('DISCOVERIES LOGGED:', mx + 2, dy);
    dy += 20;
    state.discoveries.slice(0, 6).forEach((d, i) => {
      const label = `★ ${d.name} — ${d.site}`;
      ctx.fillText(label.length > 38 ? `${label.slice(0, 37)}…` : label, mx + 2, dy + i * 18);
    });
    if (state.discoveries.length > 6) ctx.fillText(`+${state.discoveries.length - 6} MORE IN THE LOG`, mx + 2, dy + 6 * 18);
  } else {
    ctx.fillText('No discoveries logged.', mx + 2, dy);
    ctx.fillText('The sector keeps its secrets.', mx + 2, dy + 18);
  }
  menuButton(ctx, state, 'again', x + 40, y + h - 62, 200, 42, 'FLY AGAIN');
  menuButton(ctx, state, 'menu', x + w - 240, y + h - 62, 200, 42, 'MAIN MENU');
}
