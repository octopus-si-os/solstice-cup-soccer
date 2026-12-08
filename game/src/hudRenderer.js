import { CANVAS_HEIGHT, CANVAS_WIDTH, FORMATIONS, PHYSICS, PITCH, TEAMS, UI_BUTTONS } from './constants.js';
import { formatMatchClock } from './match.js';
import { clamp } from './physics.js';

const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';

function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.4) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function txt(ctx, s, x, y, sz, fill, align = 'center', wt = 800) {
  ctx.font = `${wt} ${sz}px ${FONT}`; ctx.fillStyle = fill;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function vGrad(ctx, x, y, h, c0, c1) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, c0); g.addColorStop(1, c1); return g;
}

function drawCrestBadge(ctx, x, y, r, primary, secondary, pattern) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.86, y - r * 0.55); ctx.lineTo(x + r * 0.72, y + r * 0.42);
  ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.72, y + r * 0.42); ctx.lineTo(x - r * 0.86, y - r * 0.55);
  ctx.closePath();
  ctx.save(); ctx.clip();
  ctx.fillStyle = primary; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = secondary;
  if (pattern === 'stripes') {
    ctx.fillRect(x - r * 0.48, y - r, r * 0.28, r * 2);
    ctx.fillRect(x + r * 0.2, y - r, r * 0.28, r * 2);
  } else {
    ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.35); ctx.lineTo(x - r * 0.2, y - r);
    ctx.lineTo(x + r, y + r * 0.35); ctx.lineTo(x + r * 0.2, y + r); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

function drawActionButton(ctx, btn, label, primary, hovered) {
  const fill = primary
    ? vGrad(ctx, btn.x, btn.y, btn.h, hovered ? '#ffe066' : '#f7c948', hovered ? '#e69d18' : '#d68910')
    : vGrad(ctx, btn.x, btn.y, btn.h, hovered ? '#274369' : '#1b2e4a', hovered ? '#19304f' : '#122036');
  box(ctx, btn.x, btn.y, btn.w, btn.h, 12, fill, primary ? '#fff9db' : '#63c5ff', hovered ? 2.5 : 1.6);
  txt(ctx, label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 1, 17.5, primary ? '#141923' : '#e0f2fe', 'center', 900);
}

function drawTacticalRadar(ctx, state) {
  // Translucent bottom-center tactical radar minimap (x: 557..723, y: 636..712 — below pitch & boards)
  const rx = 557, ry = 636, rw = 166, rh = 76;
  const px = rx + 6, py = ry + 4, pw = rw - 12, ph = 54;
  const form = FORMATIONS[state.formations?.solaris] || FORMATIONS.balanced;

  box(ctx, rx, ry, rw, rh, 9, 'rgba(10,18,28,0.84)', 'rgba(246,197,66,0.52)', 1.3);
  box(ctx, px, py, pw, ph, 4, 'rgba(34,122,60,0.68)', 'rgba(255,255,255,0.45)', 1);

  ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(px + pw * 0.5, py); ctx.lineTo(px + pw * 0.5, py + ph); ctx.stroke();
  ctx.beginPath(); ctx.arc(px + pw * 0.5, py + ph * 0.5, 7.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(px, py + ph * 0.22, 18, ph * 0.56);
  ctx.strokeRect(px + pw - 18, py + ph * 0.22, 18, ph * 0.56);

  const mapX = (wx) => px + clamp((wx - PITCH.left) / PITCH.width, 0, 1) * pw;
  const mapY = (wy) => py + clamp((wy - PITCH.top) / PITCH.height, 0, 1) * ph;

  if (state.giveAndGo && state.giveAndGo.timer > 0) {
    const r = state.players.find((p) => p.id === state.giveAndGo.playerId);
    if (r) {
      ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(mapX(r.x), mapY(r.y)); ctx.lineTo(mapX(state.giveAndGo.targetX), mapY(state.giveAndGo.targetY)); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  for (const p of state.players) {
    const dx = mapX(p.x), dy = mapY(p.y);
    ctx.fillStyle = p.team === 'solaris' ? '#ff5940' : '#4db8ff';
    ctx.beginPath(); ctx.arc(dx, dy, p.role === 'GK' ? 2.4 : 2.9, 0, Math.PI * 2); ctx.fill();
    if (p.id === state.activePlayerId) {
      ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(dx, dy, 4.8, 0, Math.PI * 2); ctx.stroke();
    }
  }

  const bx = mapX(state.ball.x), by = mapY(state.ball.y);
  const pulse = 2.6 + Math.sin(state.ambientTime * 11) * 0.7;
  ctx.fillStyle = 'rgba(255,240,140,0.35)'; ctx.beginPath(); ctx.arc(bx, by, pulse + 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 2.3, 0, Math.PI * 2); ctx.fill();
  txt(ctx, `RADAR · ${form.shape} ${form.name}`, rx + rw * 0.5, ry + 67.5, 9.5, '#ffd86b', 'center', 900);
}

export function drawBroadcastHud(ctx, state, audioMuted) {
  ctx.save();
  const barW = 572, barH = 44, barX = (CANVAS_WIDTH - barW) * 0.5, barY = 10;
  const cx = CANVAS_WIDTH * 0.5, clockW = 108, clockX = cx - clockW * 0.5, scoreW = 46;

  box(ctx, barX + 2, barY + 4, barW, barH, 10, 'rgba(8,12,18,0.58)');
  box(ctx, barX, barY, barW, barH, 10, vGrad(ctx, barX, barY, barH, '#182436', '#0f1724'), 'rgba(246,197,66,0.52)', 1.6);
  box(ctx, barX, barY, 8, barH, [10, 0, 0, 10], TEAMS.solaris.primary);
  box(ctx, barX + barW - 8, barY, 8, barH, [0, 10, 10, 0], TEAMS.marina.primary);
  drawCrestBadge(ctx, barX + 28, barY + 22, 12, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, barX + barW - 28, barY + 22, 12, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');

  txt(ctx, 'SOLARIS CF', barX + 48, barY + 22.5, 15.5, '#fff9eb', 'left', 800);
  txt(ctx, 'MARINA', barX + barW - 48, barY + 22.5, 15.5, '#fff9eb', 'right', 800);

  const leftSX = clockX - scoreW - 8, rightSX = clockX + clockW + 8;
  box(ctx, leftSX, barY + 5, scoreW, barH - 10, 7, '#090f18', 'rgba(255,255,255,0.16)', 1);
  box(ctx, rightSX, barY + 5, scoreW, barH - 10, 7, '#090f18', 'rgba(255,255,255,0.16)', 1);
  txt(ctx, String(state.stats.solaris.score), leftSX + scoreW * 0.5, barY + 23, 22, '#fff', 'center', 900);
  txt(ctx, String(state.stats.marina.score), rightSX + scoreW * 0.5, barY + 23, 22, '#fff', 'center', 900);

  box(ctx, clockX, barY + 6, clockW, barH - 12, 7, vGrad(ctx, clockX, barY + 5, barH - 10, '#f7cd4f', '#d99a1e'));
  txt(ctx, state.phase === 'fulltime' ? 'FT 90:00' : formatMatchClock(state.matchClockReal), cx, barY + 23, 16, '#141922', 'center', 900);

  box(ctx, 18, 14, 156, 32, 8, 'rgba(15,23,36,0.86)', 'rgba(246,197,66,0.45)', 1.2);
  txt(ctx, 'SOLSTICE CUP · 6v6', 96, 30.5, 12, '#f6c542', 'center', 900);

  if (state.formationToast && state.phase !== 'title' && state.phase !== 'fulltime') {
    const f = FORMATIONS[state.formationToast.id] || FORMATIONS.balanced;
    box(ctx, 18, 52, 204, 26, 8, 'rgba(12,22,36,0.92)', '#6ee7b7', 1.4);
    txt(ctx, `SHAPE [${f.key}]: ${f.shape} ${f.name}`, 120, 65.5, 11, '#a7f3d0', 'center', 900);
  }

  const mBtn = UI_BUTTONS.mute;
  box(ctx, mBtn.x, mBtn.y, mBtn.w, mBtn.h, 8, 'rgba(15,23,36,0.86)', audioMuted ? 'rgba(239,68,68,0.65)' : 'rgba(99,197,255,0.55)', 1.2);
  txt(ctx, audioMuted ? 'MUTED [M]' : 'SFX [M]', mBtn.x + mBtn.w * 0.5, mBtn.y + mBtn.h * 0.5 + 0.5, 11, audioMuted ? '#fca5a5' : '#e0f2fe', 'center', 800);

  if (state.setPieceInfo) {
    box(ctx, cx - 148, 60, 296, 26, 13, 'rgba(15,23,36,0.92)', '#f6c542', 1.5);
    txt(ctx, state.setPieceInfo.label, cx, 73.5, 12, '#fff9e6', 'center', 800);
  }

  if (state.phase !== 'title' && state.phase !== 'fulltime') {
    const active = state.players.find((p) => p.id === state.activePlayerId);
    const stamina = active ? clamp(active.stamina / 100, 0, 1) : 1;
    const press = state.teamPress.solaris;
    const form = FORMATIONS[state.formations?.solaris] || FORMATIONS.balanced;

    box(ctx, 18, 676, 226, 34, 8, 'rgba(14,21,33,0.9)', 'rgba(246,197,66,0.48)', 1.2);
    txt(ctx, active ? `#${active.number} ${active.name.toUpperCase()}` : 'SOLARIS', 28, 693.5, 11.5, '#ffd86b', 'left', 800);
    box(ctx, 114, 687, 86, 12, 6, 'rgba(255,255,255,0.14)');
    box(ctx, 114, 687, Math.max(4, 86 * stamina), 12, 6, stamina < 0.32 ? '#ef4444' : stamina < 0.62 ? '#facc15' : '#4ade80');
    txt(ctx, `${Math.round(stamina * 100)}%`, 236, 693.5, 10.5, '#e5eef8', 'right', 800);

    const toastHot = Boolean(state.formationToast);
    box(ctx, 252, 676, 154, 34, 8, 'rgba(14,21,33,0.9)', toastHot ? '#6ee7b7' : 'rgba(99,197,255,0.5)', toastHot ? 1.8 : 1.2);
    txt(ctx, `[${form.key}] ${form.short}`, 329, 693.5, 11, toastHot ? '#a7f3d0' : '#bae6fd', 'center', 800);

    const pAct = press.timer > 0, pRdy = press.cooldown <= 0 && !pAct;
    box(ctx, 414, 676, 131, 34, 8, 'rgba(14,21,33,0.9)', pAct ? '#ff6b35' : pRdy ? '#4ade80' : 'rgba(148,163,184,0.4)', 1.3);
    txt(ctx, pAct ? `PRESS ${press.timer.toFixed(1)}s` : pRdy ? 'PRESS [Q] RDY' : `PRESS ${Math.round((1 - press.cooldown / PHYSICS.pressCooldown) * 100)}%`, 479.5, 693.5, 10.5, pAct ? '#ff8a5b' : pRdy ? '#86efac' : '#cbd5e1', 'center', 800);

    drawTacticalRadar(ctx, state);

    box(ctx, 735, 676, 527, 34, 8, 'rgba(14,21,33,0.9)', 'rgba(255,255,255,0.16)', 1.1);
    txt(ctx, 'WASD: Move · SPACE: Pass / Slide Tackle · Q: 1-2 Wall Pass / Press · [1-3]: Shape', 998.5, 686.5, 10.5, '#e2e8f0', 'center', 700);
    txt(ctx, 'L / X (Hold): Rising Shot · E: Lob / Curl Spin · J / Click: Switch · SHIFT: Sprint', 998.5, 700.5, 10.5, '#cbd5e1', 'center', 700);
  }
  ctx.restore();
}

export function drawGoalBanner(ctx, state) {
  const banner = state.goalBanner;
  if (!banner) return;
  const team = TEAMS[banner.team], cardW = 436, cardH = 88;
  const cardX = banner.team === 'solaris' ? 124 : CANVAS_WIDTH - 124 - cardW, cardY = 132;
  ctx.save();
  box(ctx, cardX + 4, cardY + 6, cardW, cardH, 12, 'rgba(8,12,20,0.56)');
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, '#121b2b'); grad.addColorStop(0.55, '#19263c'); grad.addColorStop(1, team.primary);
  box(ctx, cardX, cardY, cardW, cardH, 12, grad, team.secondary, 2.6);
  box(ctx, cardX, cardY, 12, cardH, [12, 0, 0, 12], team.secondary);
  drawCrestBadge(ctx, cardX + 48, cardY + 44, 21, team.primary, team.secondary, team.pattern);
  txt(ctx, 'GOAL!', cardX + 84, cardY + 32, 32, '#ffd86b', 'left', 900);
  txt(ctx, `${banner.teamName}  ·  ${banner.scorer}  (${banner.minute})`, cardX + 84, cardY + 64, 14.5, '#fff', 'left', 800);
  ctx.restore();
}

export function drawTitleOverlay(ctx, state, hoverTarget) {
  if (state.phase !== 'title') return;
  ctx.save();
  ctx.fillStyle = 'rgba(11,18,28,0.45)'; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cardW = 684, cardH = 388, cardX = (CANVAS_WIDTH - cardW) * 0.5, cardY = 160, cx = CANVAS_WIDTH * 0.5;
  box(ctx, cardX, cardY, cardW, cardH, 18, vGrad(ctx, cardX, cardY, cardH, 'rgba(19,30,46,0.95)', 'rgba(12,20,31,0.96)'), '#f6c542', 2.4);

  txt(ctx, 'ESTADIO DEL SOL  ·  GOLDEN HOUR 6v6 CHAMPIONSHIP', cx, cardY + 34, 13, '#f6c542', 'center', 800);
  txt(ctx, 'SOLSTICE CUP', cx, cardY + 82, 48, '#fff', 'center', 900);
  drawCrestBadge(ctx, cx - 178, cardY + 136, 17, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, cx + 178, cardY + 136, 17, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');
  txt(ctx, 'SOLARIS CF   vs   MARINA ATHLETIC', cx, cardY + 136, 18, '#ffd86b', 'center', 800);

  box(ctx, cardX + 34, cardY + 168, cardW - 68, 120, 12, 'rgba(255,255,255,0.06)');
  txt(ctx, 'Move: WASD / Arrows   ·   Pass / Sliding Tackle: SPACE   ·   Switch: J / Click', cx, cardY + 194, 13, '#e2e8f0', 'center', 700);
  txt(ctx, 'One-Two Wall Pass / Team Press: Q   ·   Lob / Magnus Curl: E   ·   Rising Shot: L / X', cx, cardY + 224, 13, '#e2e8f0', 'center', 700);
  txt(ctx, 'Live Shapes: [1] 2-2-1 Balanced  ·  [2] 1-2-2 High Press  ·  [3] 3-1-1 Counter', cx, cardY + 256, 13, '#fde68a', 'center', 700);

  drawActionButton(ctx, UI_BUTTONS.kickoff, 'PLAY MATCH', true, hoverTarget === 'kickoff');
  drawActionButton(ctx, UI_BUTTONS.shootout, 'PENALTY SHOOTOUT', false, hoverTarget === 'shootout');
  ctx.restore();
}

function drawStatRow(ctx, y, label, leftText, rightText, leftVal, rightVal) {
  const cx = CANVAS_WIDTH * 0.5, total = Math.max(1, leftVal + rightVal), share = leftVal / total, barW = 246;
  txt(ctx, leftText, cx - 138, y, 14, '#ffd86b', 'right', 800);
  txt(ctx, rightText, cx + 138, y, 14, '#93c5fd', 'left', 800);
  txt(ctx, label, cx, y - 10, 11.5, '#cbd5e1', 'center', 700);
  const bx = cx - barW * 0.5, by = y + 3;
  box(ctx, bx, by, barW, 8, 4, 'rgba(255,255,255,0.14)');
  box(ctx, bx, by, barW * share, 8, [4, 0, 0, 4], TEAMS.solaris.primary);
  box(ctx, bx + barW * share, by, barW * (1 - share), 8, [0, 4, 4, 0], TEAMS.marina.primary);
}

export function drawFullTimeOverlay(ctx, state, hoverTarget) {
  if (state.phase !== 'fulltime') return;
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,26,0.44)'; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const cardW = 680, cardH = 542, cardX = (CANVAS_WIDTH - cardW) * 0.5, cardY = 88, cx = CANVAS_WIDTH * 0.5;
  box(ctx, cardX + 5, cardY + 8, cardW, cardH, 18, 'rgba(0,0,0,0.48)');
  box(ctx, cardX, cardY, cardW, cardH, 18, vGrad(ctx, cardX, cardY, cardH, 'rgba(18,29,46,0.96)', 'rgba(11,18,29,0.97)'), '#f6c542', 2.5);

  box(ctx, cx - 102, cardY + 18, 204, 28, 14, '#f6c542');
  txt(ctx, 'FULL TIME  ·  90:00', cx, cardY + 32.5, 13, '#141923', 'center', 900);

  const s = state.stats.solaris, m = state.stats.marina;
  const headline = s.score > m.score ? 'SOLARIS CF WIN THE SOLSTICE CUP!' : m.score > s.score ? 'MARINA ATHLETIC CLAIM VICTORY!' : 'SOLSTICE CUP DRAW';
  txt(ctx, headline, cx, cardY + 74, 25, '#fff8dc', 'center', 900);

  box(ctx, cardX + 34, cardY + 98, cardW - 68, 92, 12, 'rgba(255,255,255,0.06)');
  drawCrestBadge(ctx, cardX + 86, cardY + 144, 24, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, cardX + cardW - 86, cardY + 144, 24, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');
  txt(ctx, 'SOLARIS CF', cardX + 122, cardY + 144, 17, '#ffd86b', 'left', 800);
  txt(ctx, 'MARINA ATHLETIC', cardX + cardW - 122, cardY + 144, 17, '#93c5fd', 'right', 800);
  txt(ctx, `${s.score}  -  ${m.score}`, cx, cardY + 145, 44, '#fff', 'center', 900);

  const totalPoss = Math.max(0.1, s.possessionSeconds + m.possessionSeconds);
  const sPoss = Math.round((s.possessionSeconds / totalPoss) * 100);
  const sPass = s.passesAttempted ? Math.round((s.passesCompleted / s.passesAttempted) * 100) : 0;
  const mPass = m.passesAttempted ? Math.round((m.passesCompleted / m.passesAttempted) * 100) : 0;

  drawStatRow(ctx, cardY + 232, 'POSSESSION', `${sPoss}%`, `${100 - sPoss}%`, sPoss, 100 - sPoss);
  drawStatRow(ctx, cardY + 286, 'PASS ACCURACY', `${sPass}% (${s.passesCompleted}/${s.passesAttempted})`, `${mPass}% (${m.passesCompleted}/${m.passesAttempted})`, sPass, mPass);
  drawStatRow(ctx, cardY + 340, 'SHOTS (ON TARGET)', `${s.shots} (${s.shotsOnTarget})`, `${m.shots} (${m.shotsOnTarget})`, s.shots, m.shots);
  drawStatRow(ctx, cardY + 394, 'TACKLES WON (FOULS)', `${s.tacklesWon} (${s.fouls})`, `${m.tacklesWon} (${m.fouls})`, s.tacklesWon, m.tacklesWon);

  drawActionButton(ctx, UI_BUTTONS.playAgain, 'PLAY AGAIN', true, hoverTarget === 'playAgain');
  drawActionButton(ctx, UI_BUTTONS.playShootout, 'PENALTY SHOOTOUT', false, hoverTarget === 'playShootout');
  ctx.restore();
}
