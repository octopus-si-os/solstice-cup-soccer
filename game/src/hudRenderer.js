import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PHYSICS,
  TEAMS,
  UI_BUTTONS,
} from './constants.js';
import { formatMatchClock } from './match.js';
import { clamp } from './physics.js';

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function drawCrestBadge(ctx, x, y, r, primary, secondary, pattern) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.86, y - r * 0.55);
  ctx.lineTo(x + r * 0.72, y + r * 0.42);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.72, y + r * 0.42);
  ctx.lineTo(x - r * 0.86, y - r * 0.55);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = primary;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = secondary;
  if (pattern === 'stripes') {
    ctx.fillRect(x - r * 0.48, y - r, r * 0.28, r * 2);
    ctx.fillRect(x + r * 0.2, y - r, r * 0.28, r * 2);
  } else {
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.35);
    ctx.lineTo(x - r * 0.2, y - r);
    ctx.lineTo(x + r, y + r * 0.35);
    ctx.lineTo(x + r * 0.2, y + r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawBroadcastHud(ctx, state, audioMuted) {
  ctx.save();

  // Top-center broadcast scoreboard & clock (sits cleanly in upper stadium band, never blocks pitch)
  const barW = 572;
  const barH = 44;
  const barX = (CANVAS_WIDTH - barW) * 0.5;
  const barY = 10;

  // Drop shadow
  ctx.fillStyle = 'rgba(8, 12, 18, 0.58)';
  ctx.beginPath();
  ctx.roundRect(barX + 2, barY + 4, barW, barH, 10);
  ctx.fill();

  // Main slate scoreboard body
  const bgGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
  bgGrad.addColorStop(0, '#182436');
  bgGrad.addColorStop(1, '#0f1724');
  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 10);
  ctx.fill();

  ctx.strokeStyle = 'rgba(246, 197, 66, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Left team accent (SOLARIS CF)
  ctx.fillStyle = TEAMS.solaris.primary;
  ctx.beginPath();
  ctx.roundRect(barX, barY, 8, barH, [10, 0, 0, 10]);
  ctx.fill();

  // Right team accent (MARINA ATHLETIC)
  ctx.fillStyle = TEAMS.marina.primary;
  ctx.beginPath();
  ctx.roundRect(barX + barW - 8, barY, 8, barH, [0, 10, 10, 0]);
  ctx.fill();

  drawCrestBadge(ctx, barX + 28, barY + 22, 12, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, barX + barW - 28, barY + 22, 12, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');

  ctx.textBaseline = 'middle';

  // Symmetrical broadcast layout: [SOLARIS CF] [score] [CLOCK] [score] [MARINA]
  ctx.font = `800 15.5px ${FONT_SANS}`;
  ctx.fillStyle = '#fff9eb';
  ctx.textAlign = 'left';
  ctx.fillText('SOLARIS CF', barX + 48, barY + 22.5);

  ctx.textAlign = 'right';
  ctx.fillText('MARINA', barX + barW - 48, barY + 22.5);

  const cx = CANVAS_WIDTH * 0.5;
  const clockW = 108;
  const clockX = cx - clockW * 0.5;
  const scoreW = 46;
  const leftScoreX = clockX - scoreW - 8;
  const rightScoreX = clockX + clockW + 8;

  // Solaris & Marina score boxes
  ctx.fillStyle = '#090f18';
  ctx.beginPath();
  ctx.roundRect(leftScoreX, barY + 5, scoreW, barH - 10, 7);
  ctx.roundRect(rightScoreX, barY + 5, scoreW, barH - 10, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `900 22px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(String(state.stats.solaris.score), leftScoreX + scoreW * 0.5, barY + 23);
  ctx.fillText(String(state.stats.marina.score), rightScoreX + scoreW * 0.5, barY + 23);

  // Centered golden match clock pill
  const clockGrad = ctx.createLinearGradient(clockX, barY + 5, clockX, barY + barH - 5);
  clockGrad.addColorStop(0, '#f7cd4f');
  clockGrad.addColorStop(1, '#d99a1e');
  ctx.fillStyle = clockGrad;
  ctx.beginPath();
  ctx.roundRect(clockX, barY + 6, clockW, barH - 12, 7);
  ctx.fill();

  const clockLabel = state.phase === 'fulltime' ? 'FT 90:00' : formatMatchClock(state.matchClockReal);
  ctx.font = `900 16px ${FONT_SANS}`;
  ctx.fillStyle = '#141922';
  ctx.textAlign = 'center';
  ctx.fillText(clockLabel, clockX + clockW * 0.5, barY + 23);

  // Top-left tournament ribbon
  ctx.fillStyle = 'rgba(15, 23, 36, 0.84)';
  ctx.beginPath();
  ctx.roundRect(18, 14, 152, 32, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 197, 66, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = `900 12px ${FONT_SANS}`;
  ctx.fillStyle = '#f6c542';
  ctx.textAlign = 'center';
  ctx.fillText('SOLSTICE CUP · 6v6', 94, 30.5);

  // Top-right Audio toggle button
  const mBtn = UI_BUTTONS.mute;
  ctx.fillStyle = 'rgba(15, 23, 36, 0.84)';
  ctx.beginPath();
  ctx.roundRect(mBtn.x, mBtn.y, mBtn.w, mBtn.h, 8);
  ctx.fill();
  ctx.strokeStyle = audioMuted ? 'rgba(239, 68, 68, 0.65)' : 'rgba(99, 197, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = `800 11px ${FONT_SANS}`;
  ctx.fillStyle = audioMuted ? '#fca5a5' : '#e0f2fe';
  ctx.textAlign = 'center';
  ctx.fillText(audioMuted ? 'MUTED [M]' : 'SFX [M]', mBtn.x + mBtn.w * 0.5, mBtn.y + mBtn.h * 0.5 + 0.5);

  // Set-piece callout pill
  if (state.setPieceInfo) {
    ctx.fillStyle = 'rgba(15, 23, 36, 0.9)';
    ctx.beginPath();
    ctx.roundRect(CANVAS_WIDTH * 0.5 - 110, 60, 220, 26, 13);
    ctx.fill();
    ctx.strokeStyle = '#f6c542';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillStyle = '#fff9e6';
    ctx.textAlign = 'center';
    ctx.fillText(state.setPieceInfo.label, CANVAS_WIDTH * 0.5, 73.5);
  }

  // Bottom compact tactical HUD strip (sits cleanly at y: 676..712 inside lower stadium border)
  if (state.phase !== 'title' && state.phase !== 'fulltime') {
    const active = state.players.find((p) => p.id === state.activePlayerId);
    const stamina = active ? clamp(active.stamina / 100, 0, 1) : 1;
    const press = state.teamPress.solaris;

    // Left: Active player + stamina meter
    ctx.fillStyle = 'rgba(14, 21, 33, 0.88)';
    ctx.beginPath();
    ctx.roundRect(18, 676, 286, 34, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 197, 66, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillStyle = '#ffd86b';
    ctx.textAlign = 'left';
    const label = active ? `#${active.number} ${active.name.toUpperCase()}` : 'SOLARIS CF';
    ctx.fillText(label, 30, 693.5);

    const barStart = 132;
    const meterW = 118;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(barStart, 687, meterW, 12, 6);
    ctx.fill();

    ctx.fillStyle = stamina < 0.32 ? '#ef4444' : stamina < 0.62 ? '#facc15' : '#4ade80';
    ctx.beginPath();
    ctx.roundRect(barStart, 687, Math.max(4, meterW * stamina), 12, 6);
    ctx.fill();

    ctx.font = `800 10.5px ${FONT_SANS}`;
    ctx.fillStyle = '#e5eef8';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(stamina * 100)}%`, 294, 693.5);

    // Center-left: Team Press status pill
    ctx.fillStyle = 'rgba(14, 21, 33, 0.88)';
    ctx.beginPath();
    ctx.roundRect(316, 676, 188, 34, 8);
    ctx.fill();
    const pressActive = press.timer > 0;
    const pressReady = press.cooldown <= 0 && !pressActive;
    ctx.strokeStyle = pressActive ? '#ff6b35' : pressReady ? '#4ade80' : 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.font = `800 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    if (pressActive) {
      ctx.fillStyle = '#ff8a5b';
      ctx.fillText(`TEAM PRESS ACTIVE (${press.timer.toFixed(1)}s)`, 410, 693.5);
    } else if (pressReady) {
      ctx.fillStyle = '#86efac';
      ctx.fillText('TEAM PRESS [Q] · READY', 410, 693.5);
    } else {
      const pct = Math.round((1 - press.cooldown / PHYSICS.pressCooldown) * 100);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`PRESS RECOVER ${pct}%`, 410, 693.5);
    }

    // Right: Compact controls reference pill
    ctx.fillStyle = 'rgba(14, 21, 33, 0.88)';
    ctx.beginPath();
    ctx.roundRect(518, 676, 744, 34, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.font = `700 11.5px ${FONT_SANS}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(
      'WASD / Arrows: Move   ·   SPACE / Click: Pass / Switch   ·   E / R-Click: Lob   ·   L / X (Hold): Rising Shot   ·   SHIFT: Sprint   ·   Q: Press',
      890,
      693.5,
    );
  }

  ctx.restore();
}

export function drawGoalBanner(ctx, state) {
  const banner = state.goalBanner;
  if (!banner) return;

  const team = TEAMS[banner.team];
  // Position opposite the scored goal so the ball, diving keeper, and rippling net stay 100% unobstructed!
  const cardW = 430;
  const cardH = 88;
  const cardX = banner.team === 'solaris' ? 124 : CANVAS_WIDTH - 124 - cardW;
  const cardY = 132;

  ctx.save();

  // Outer glow & shadow
  ctx.fillStyle = 'rgba(8, 12, 20, 0.56)';
  ctx.beginPath();
  ctx.roundRect(cardX + 4, cardY + 6, cardW, cardH, 12);
  ctx.fill();

  // Vibrant team gradient panel
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, '#121b2b');
  grad.addColorStop(0.55, '#19263c');
  grad.addColorStop(1, team.primary);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 12);
  ctx.fill();

  ctx.strokeStyle = team.secondary;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Left vertical color stripe
  ctx.fillStyle = team.secondary;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, 12, cardH, [12, 0, 0, 12]);
  ctx.fill();

  drawCrestBadge(ctx, cardX + 48, cardY + 44, 21, team.primary, team.secondary, team.pattern);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = `900 32px ${FONT_SANS}`;
  ctx.fillStyle = '#ffd86b';
  ctx.fillText('GOAL!', cardX + 84, cardY + 32);

  ctx.font = `800 15px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${banner.teamName}  ·  ${banner.scorer}  (${banner.minute})`, cardX + 84, cardY + 64);

  ctx.restore();
}

export function drawTitleOverlay(ctx, state, hoverTarget) {
  if (state.phase !== 'title') return;
  ctx.save();

  // Subtle translucent backdrop keeping the sunlit stadium visible
  ctx.fillStyle = 'rgba(11, 18, 28, 0.52)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const cardW = 640;
  const cardH = 382;
  const cardX = (CANVAS_WIDTH - cardW) * 0.5;
  const cardY = 164;

  const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  grad.addColorStop(0, 'rgba(19, 30, 46, 0.96)');
  grad.addColorStop(1, 'rgba(12, 20, 31, 0.96)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 18);
  ctx.fill();

  ctx.strokeStyle = '#f6c542';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `800 13px ${FONT_SANS}`;
  ctx.fillStyle = '#f6c542';
  ctx.fillText('ESTADIO DEL SOL  ·  GOLDEN HOUR 6v6 CHAMPIONSHIP', CANVAS_WIDTH * 0.5, cardY + 34);

  ctx.font = `900 46px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('SOLSTICE CUP', CANVAS_WIDTH * 0.5, cardY + 82);

  // Team matchup banner
  drawCrestBadge(ctx, CANVAS_WIDTH * 0.5 - 172, cardY + 138, 17, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, CANVAS_WIDTH * 0.5 + 172, cardY + 138, 17, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');

  ctx.font = `800 18px ${FONT_SANS}`;
  ctx.fillStyle = '#ffd86b';
  ctx.fillText('SOLARIS CF   vs   MARINA ATHLETIC', CANVAS_WIDTH * 0.5, cardY + 138);

  // Tactical pitch guide box
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.roundRect(cardX + 36, cardY + 172, cardW - 72, 114, 12);
  ctx.fill();

  ctx.font = `700 13.5px ${FONT_SANS}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('Move: WASD / Arrows    ·    Ground Pass / Switch: SPACE / J / Click', CANVAS_WIDTH * 0.5, cardY + 198);
  ctx.fillText('Through Lob: E / K / Right-Click    ·    Rising Shot (Hold) / Tackle: L / X', CANVAS_WIDTH * 0.5, cardY + 228);
  ctx.fillStyle = '#fde68a';
  ctx.fillText('Sprint: SHIFT (drains stamina — pass & move to shape attacks!)    ·    Team Press: Q', CANVAS_WIDTH * 0.5, cardY + 258);

  // Primary KICKOFF button
  const btn = UI_BUTTONS.kickoff;
  const hovered = hoverTarget === 'kickoff';
  const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  btnGrad.addColorStop(0, hovered ? '#ffe066' : '#f7c948');
  btnGrad.addColorStop(1, hovered ? '#e69d18' : '#d68910');
  ctx.fillStyle = btnGrad;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#fff9db';
  ctx.lineWidth = hovered ? 2.5 : 1.5;
  ctx.stroke();

  ctx.font = `900 20px ${FONT_SANS}`;
  ctx.fillStyle = '#141923';
  ctx.fillText('KICKOFF MATCH', btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 1);

  ctx.restore();
}

function drawStatRow(ctx, y, label, leftText, rightText, leftVal, rightVal) {
  const cx = CANVAS_WIDTH * 0.5;
  const total = Math.max(1, leftVal + rightVal);
  const leftShare = leftVal / total;
  const barW = 246;

  ctx.font = `800 14px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffd86b';
  ctx.textAlign = 'right';
  ctx.fillText(leftText, cx - 138, y);

  ctx.fillStyle = '#93c5fd';
  ctx.textAlign = 'left';
  ctx.fillText(rightText, cx + 138, y);

  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, y - 10);

  const bx = cx - barW * 0.5;
  const by = y + 3;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, 8, 4);
  ctx.fill();

  ctx.fillStyle = TEAMS.solaris.primary;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW * leftShare, 8, [4, 0, 0, 4]);
  ctx.fill();

  ctx.fillStyle = TEAMS.marina.primary;
  ctx.beginPath();
  ctx.roundRect(bx + barW * leftShare, by, barW * (1 - leftShare), 8, [0, 4, 4, 0]);
  ctx.fill();
}

export function drawFullTimeOverlay(ctx, state, hoverTarget) {
  if (state.phase !== 'fulltime') return;
  ctx.save();

  ctx.fillStyle = 'rgba(10, 16, 26, 0.44)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const cardW = 680;
  const cardH = 542;
  const cardX = (CANVAS_WIDTH - cardW) * 0.5;
  const cardY = 88;

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.roundRect(cardX + 5, cardY + 8, cardW, cardH, 18);
  ctx.fill();

  const grad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  grad.addColorStop(0, 'rgba(18, 29, 46, 0.96)');
  grad.addColorStop(1, 'rgba(11, 18, 29, 0.97)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 18);
  ctx.fill();

  ctx.strokeStyle = '#f6c542';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const cx = CANVAS_WIDTH * 0.5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Full-time header badge
  ctx.fillStyle = '#f6c542';
  ctx.beginPath();
  ctx.roundRect(cx - 102, cardY + 18, 204, 28, 14);
  ctx.fill();
  ctx.font = `900 13px ${FONT_SANS}`;
  ctx.fillStyle = '#141923';
  ctx.fillText('FULL TIME  ·  90:00', cx, cardY + 32.5);

  // Crisp Solstice Cup trophy silhouette flanking the header badge
  for (const tx of [cx - 128, cx + 128]) {
    ctx.fillStyle = '#f6c542';
    ctx.beginPath();
    ctx.moveTo(tx - 8, cardY + 21);
    ctx.lineTo(tx + 8, cardY + 21);
    ctx.lineTo(tx + 5, cardY + 33);
    ctx.lineTo(tx - 5, cardY + 33);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(tx - 2, cardY + 33, 4, 6);
    ctx.fillRect(tx - 7, cardY + 39, 14, 3);
  }

  // Winner headline & trophy crest
  const s = state.stats.solaris;
  const m = state.stats.marina;
  let headline = 'SOLSTICE CUP DRAW';
  if (s.score > m.score) headline = 'SOLARIS CF WIN THE SOLSTICE CUP!';
  else if (m.score > s.score) headline = 'MARINA ATHLETIC CLAIM VICTORY!';

  ctx.font = `900 25px ${FONT_SANS}`;
  ctx.fillStyle = '#fff8dc';
  ctx.fillText(headline, cx, cardY + 74);

  // Final Score Display
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.beginPath();
  ctx.roundRect(cardX + 34, cardY + 98, cardW - 68, 92, 12);
  ctx.fill();

  drawCrestBadge(ctx, cardX + 86, cardY + 144, 24, TEAMS.solaris.primary, TEAMS.solaris.secondary, 'stripes');
  drawCrestBadge(ctx, cardX + cardW - 86, cardY + 144, 24, TEAMS.marina.primary, TEAMS.marina.secondary, 'sash');

  ctx.font = `800 17px ${FONT_SANS}`;
  ctx.fillStyle = '#ffd86b';
  ctx.textAlign = 'left';
  ctx.fillText('SOLARIS CF', cardX + 122, cardY + 144);

  ctx.fillStyle = '#93c5fd';
  ctx.textAlign = 'right';
  ctx.fillText('MARINA ATHLETIC', cardX + cardW - 122, cardY + 144);

  ctx.font = `900 44px ${FONT_SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(`${s.score}  -  ${m.score}`, cx, cardY + 145);

  // Match Statistics Comparison
  const totalPoss = Math.max(0.1, s.possessionSeconds + m.possessionSeconds);
  const sPossPct = Math.round((s.possessionSeconds / totalPoss) * 100);
  const mPossPct = 100 - sPossPct;

  const sPassPct = s.passesAttempted > 0 ? Math.round((s.passesCompleted / s.passesAttempted) * 100) : 0;
  const mPassPct = m.passesAttempted > 0 ? Math.round((m.passesCompleted / m.passesAttempted) * 100) : 0;

  drawStatRow(ctx, cardY + 232, 'POSSESSION', `${sPossPct}%`, `${mPossPct}%`, sPossPct, mPossPct);
  drawStatRow(
    ctx,
    cardY + 286,
    'PASS ACCURACY',
    `${sPassPct}% (${s.passesCompleted}/${s.passesAttempted})`,
    `${mPassPct}% (${m.passesCompleted}/${m.passesAttempted})`,
    sPassPct,
    mPassPct,
  );
  drawStatRow(
    ctx,
    cardY + 340,
    'SHOTS (ON TARGET)',
    `${s.shots} (${s.shotsOnTarget})`,
    `${m.shots} (${m.shotsOnTarget})`,
    s.shots,
    m.shots,
  );
  drawStatRow(
    ctx,
    cardY + 394,
    'TEAM PRESSES WON',
    `${s.pressesWon}`,
    `${m.pressesWon}`,
    s.pressesWon,
    m.pressesWon,
  );

  // Play Again button (matches UI_BUTTONS.playAgain)
  const btn = UI_BUTTONS.playAgain;
  const hovered = hoverTarget === 'playAgain';
  const btnGrad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  btnGrad.addColorStop(0, hovered ? '#ffe066' : '#f7c948');
  btnGrad.addColorStop(1, hovered ? '#e69d18' : '#d68910');
  ctx.fillStyle = btnGrad;
  ctx.beginPath();
  ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#fff9db';
  ctx.lineWidth = hovered ? 2.5 : 1.5;
  ctx.stroke();

  ctx.font = `900 19px ${FONT_SANS}`;
  ctx.fillStyle = '#141923';
  ctx.textAlign = 'center';
  ctx.fillText('PLAY AGAIN', btn.x + btn.w * 0.5, btn.y + btn.h * 0.5 + 1);

  ctx.restore();
}
