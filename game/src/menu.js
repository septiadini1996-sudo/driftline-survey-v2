// DRIFTLINE — menu.js
// The main menu (never skipped) and the end-of-survey screen: the commercial shell
// around the game — title, records, how to fly, and the full survey ledger.
import { VIEW, CHART, PALETTE, ECON, BANNER } from './config.js';
import { drawSprite, sprite } from './sprites.js';
import { discoveryCount } from './discoveries.js';
import { finalScore, endTitle, endText, ledgerLines, gradeFor, shipCondition } from './economy.js';
import { frontXAt } from './storm.js';
import { reg } from './render.js';

const RECORDS_KEY = 'driftline-records-v2';

const FONT = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Georgia, 'Times New Roman', serif`;
const SANS = (px, bold = true) => `${bold ? '700 ' : ''}${px}px Verdana, Geneva, sans-serif`;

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
  // Painted panel: a darkened cut of the nebula backdrop inside the button,
  // so the brush texture shows through, trimmed with a double gold edge.
  const neb = sprite('nebula');
  if (neb) ctx.drawImage(neb, x, y, w, h, x, y, w, h);
  else { ctx.fillStyle = PALETTE.ink; ctx.fillRect(x, y, w, h); }
  ctx.fillStyle = hot ? 'rgba(6, 37, 78, 0.40)' : 'rgba(4, 26, 56, 0.62)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = 'rgba(245, 198, 29, 0.35)';
  ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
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
  vg.addColorStop(0, 'rgba(4,26,56,0)');
  vg.addColorStop(1, 'rgba(4,26,56,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // The Kestrel, large, above the title.
  drawSprite(ctx, 'kestrel', 640, 150, 420, -0.06);
  ctx.textAlign = 'center';
  ctx.font = FONT(84);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('DRIFTLINE', 640, 320);
  ctx.font = SANS(16, false);
  ctx.fillStyle = PALETTE.pale;
  ctx.fillText('A PAINTED STAR-CHART SURVEY  ·  SURVEY SHIP KESTREL  ·  SECTOR 7G', 640, 352);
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
}

function drawHowTo(ctx, state) {
  ctx.fillStyle = 'rgba(4, 26, 56, 0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 680, h = 560, x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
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
    ['DISCOVER', 'Log 5 discoveries, then reach THE CRADLE at the far edge before DAY 30.'],
    ['UPGRADES', 'Spend SCIENCE in the shop. Find a RELIC STATION to unlock it.'],
    ['LAND', 'Dock, then LAND (6 FUEL) to drive the rover. Surface finds pay more —'],
    ['', 'but every metre out is owed back. The RETURN COST is always on screen.'],
    ['STORM', 'A storm eats the sector from the west, one site at a time, every day.'],
    ['', 'A swallowed site is gone. Cross early, or not at all.'],
    ['LOSE', 'Fuel 0 between sites and the Kestrel is ADRIFT. The survey freezes.'],
  ];
  let cy = y + 92;
  for (const [head, body] of lines) {
    ctx.font = SANS(13);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(head, x + 28, cy);
    ctx.font = SANS(13, false);
    ctx.fillStyle = PALETTE.pale;
    ctx.fillText(body, x + 150, cy);
    cy += 30;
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
  ctx.fillStyle = 'rgba(4, 26, 56, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 780, h = 560, x = (VIEW.width - w) / 2, y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = state.over.kind === 'win' ? PALETTE.gold : PALETTE.red;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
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
  ctx.fillText(`SITES LANDED ${landedCount} · SITES LOST TO THE STORM ${takenCount}`, lx, cy);
  cy += 23;
  ctx.fillText(`ARTIFACTS RECOVERED ${state.artifacts || 0}`, lx, cy);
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
  ctx.font = SANS(13, false);
  ctx.fillStyle = PALETTE.pale;
  // Right column: the route map — the sector as it was flown (v-next).
  const mx = x + w - 296, my = y + 150, mw = 256, mh = 196;
  ctx.fillStyle = 'rgba(4, 26, 56, 0.9)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
  ctx.font = SANS(11);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('THE ROUTE FLOWN', mx + 10, my + 18);
  const px = (sx) => mx + 10 + ((sx - CHART.x) / CHART.w) * (mw - 20);
  const py = (sy) => my + 28 + ((sy - CHART.y) / CHART.h) * (mh - 40);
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
