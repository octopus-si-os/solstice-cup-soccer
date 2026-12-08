import { PHYSICS, PITCH, TEAMS } from './constants.js';
import { clamp, hypot } from './physics.js';

const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
const TAU = Math.PI * 2;

function circ(ctx, x, y, r, fill, stroke, lw = 1.6) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, rot, fill, stroke, lw = 2) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function rbox(ctx, x, y, w, h, r, fill, stroke, lw = 1.5) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function drawStaminaArc(ctx, x, y, norm, isActive) {
  const r = isActive ? 22.5 : 19, a0 = Math.PI * 0.22, span = Math.PI * 0.56;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = isActive ? 4.2 : 3.2;
  ctx.strokeStyle = 'rgba(12,18,24,0.58)';
  ctx.beginPath(); ctx.arc(x, y + 4, r, a0, a0 + span); ctx.stroke();
  ctx.strokeStyle = norm < 0.32 ? '#ef4444' : norm < 0.62 ? '#facc15' : '#4ade80';
  ctx.beginPath(); ctx.arc(x, y + 4, r, a0, a0 + span * clamp(norm, 0, 1)); ctx.stroke();
  ctx.restore();
}

export function drawTacticalOverlays(ctx, state) {
  const { ball, players, passPreview, teamPress, giveAndGo, freeKick } = state;
  const t = state.ambientTime;
  ctx.save();

  if (passPreview && ball.ownerId) {
    const carrier = players.find((p) => p.id === ball.ownerId);
    if (carrier && carrier.team === 'solaris') {
      const mx = (carrier.x + passPreview.leadX) * 0.5, my = (carrier.y + passPreview.leadY) * 0.5 - 12;
      ctx.strokeStyle = 'rgba(255,232,134,0.68)'; ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 7]); ctx.lineDashOffset = -t * 36;
      ctx.beginPath(); ctx.moveTo(carrier.x, carrier.y + 3);
      ctx.quadraticCurveTo(mx, my, passPreview.leadX, passPreview.leadY + 3);
      ctx.stroke(); ctx.setLineDash([]);
      const pulse = 1 + Math.sin(t * 7) * 0.08;
      ell(ctx, passPreview.target.x, passPreview.target.y + 5, 19 * pulse, 11.5 * pulse, 0, null, 'rgba(255,224,102,0.85)', 2.2);
    }
  }

  // One-Two Give-and-Go dashed tactical run-lane arrow
  if (giveAndGo && giveAndGo.timer > 0) {
    const runner = players.find((p) => p.id === giveAndGo.playerId);
    if (runner) {
      const tx = giveAndGo.targetX, ty = giveAndGo.targetY;
      const mx = (runner.x + tx) * 0.5, my = (runner.y + ty) * 0.5 - 22;
      ctx.strokeStyle = 'rgba(74,222,128,0.28)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(runner.x, runner.y + 4); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
      ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 3; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -t * 48;
      ctx.beginPath(); ctx.moveTo(runner.x, runner.y + 4); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(ty - my, tx - mx);
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(ang - 0.52) * 13, ty - Math.sin(ang - 0.52) * 13);
      ctx.lineTo(tx - Math.cos(ang + 0.52) * 13, ty - Math.sin(ang + 0.52) * 13);
      ctx.closePath(); ctx.fill();
      const pulse = 1 + Math.sin(t * 9) * 0.1;
      ell(ctx, tx, ty + 2, 14 * pulse, 8 * pulse, 0, null, 'rgba(110,231,183,0.85)', 2);
      rbox(ctx, mx - 28, my - 15, 56, 16, 6, 'rgba(12,22,34,0.88)', '#6ee7b7', 1.2);
      ctx.font = `900 9.5px ${FONT}`; ctx.fillStyle = '#a7f3d0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('1-2 RUN', mx, my - 7);
    }
  }

  // Direct Free Kick curved aim/spin preview + wall markers
  if (state.phase === 'free_kick' && freeKick) {
    const team = TEAMS[freeKick.team], goalX = team.attackDir === 1 ? PITCH.right + 12 : PITCH.left - 12;
    const ctrlX = (freeKick.x + goalX) * 0.5, ctrlY = (freeKick.y + freeKick.aimY) * 0.5 - freeKick.curl * 48 * team.attackDir;
    for (const wid of freeKick.wallIds || []) {
      const wp = players.find((pl) => pl.id === wid);
      if (wp) ell(ctx, wp.x, wp.y + 6, 17, 10, 0, null, 'rgba(248,113,113,0.85)', 2.2);
    }
    ctx.strokeStyle = 'rgba(255,224,102,0.82)'; ctx.lineWidth = 3; ctx.setLineDash([7, 7]); ctx.lineDashOffset = -t * 42;
    ctx.beginPath(); ctx.moveTo(freeKick.x, freeKick.y); ctx.quadraticCurveTo(ctrlX, ctrlY, goalX, freeKick.aimY);
    ctx.stroke(); ctx.setLineDash([]);
    circ(ctx, goalX - team.attackDir * 8, freeKick.aimY, 11, null, '#ffd84d', 2.4);
    circ(ctx, goalX - team.attackDir * 8, freeKick.aimY, 3.6, '#ef4444');
    if (freeKick.team === 'solaris') {
      const gx = freeKick.x - 42, gy = freeKick.y - 46;
      rbox(ctx, gx, gy, 84, 24, 6, 'rgba(12,18,28,0.88)', '#f6c542', 1.2);
      rbox(ctx, gx + 5, gy + 14, 74 * clamp(freeKick.power || 0.25, 0, 1), 6, 3, '#4ade80');
      ctx.font = `800 9px ${FONT}`; ctx.fillStyle = '#fff9db'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`CURL ${freeKick.curl > 0.15 ? 'R ▶' : freeKick.curl < -0.15 ? '◀ L' : 'FLAT'}`, gx + 42, gy + 7.5);
    }
  }

  for (const teamId of ['solaris', 'marina']) {
    const press = teamPress[teamId];
    if (!press || press.timer <= 0 || !press.playerId) continue;
    const presser = players.find((p) => p.id === press.playerId);
    if (!presser) continue;
    const ringColor = teamId === 'solaris' ? '#ff6b35' : '#38bdf8', pulse = 1 + Math.sin(t * 12) * 0.12;
    ctx.strokeStyle = teamId === 'solaris' ? 'rgba(255,118,56,0.62)' : 'rgba(56,189,248,0.62)';
    ctx.lineWidth = 2.2; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(presser.x, presser.y + 4); ctx.lineTo(ball.x, ball.y + 4); ctx.stroke();
    ctx.setLineDash([]);
    ell(ctx, presser.x, presser.y + 5, 24 * pulse, 15 * pulse, 0, null, ringColor, 3.2);
    ctx.fillStyle = 'rgba(15,23,36,0.86)'; ctx.fillRect(presser.x - 24, presser.y - 34, 48, 14);
    ctx.strokeStyle = ringColor; ctx.lineWidth = 1.2; ctx.strokeRect(presser.x - 24, presser.y - 34, 48, 14);
    ctx.fillStyle = '#fff'; ctx.font = `800 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PRESS', presser.x, presser.y - 27);
  }

  for (const p of players) {
    const isActive = p.id === state.activePlayerId;
    const isPressing = (teamPress.solaris.playerId === p.id && teamPress.solaris.timer > 0) ||
      (teamPress.marina.playerId === p.id && teamPress.marina.timer > 0);
    if (isActive) {
      ell(ctx, p.x, p.y + 6, 20, 12.5, 0, 'rgba(255,216,77,0.16)', '#ffd84d', 3);
    }
    if (isActive || isPressing || p.sprinting || p.stamina < 76) drawStaminaArc(ctx, p.x, p.y + 2, p.stamina / 100, isActive);
  }

  for (const im of state.impacts || []) {
    const a = clamp(im.life / 0.36, 0, 1);
    ctx.globalAlpha = a;
    ell(ctx, im.x, im.y + 4, im.r, im.r * 0.62, 0, null, im.color || '#ffd86b', 3.2 * a);
  }
  ctx.restore();
}

function drawDivingKeeper(ctx, p, team) {
  const dirY = p.diveDirY || -1, outX = p.team === 'solaris' ? 1 : -1;
  ctx.save(); ctx.translate(p.x, p.y);
  ell(ctx, 4, 11, 24, 9, dirY * 0.45, 'rgba(10,28,16,0.38)');
  ctx.rotate(Math.atan2(dirY * 0.95, outX * 0.25));
  ctx.strokeStyle = team.gkSecondary; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(-22, -6); ctx.moveTo(-6, 3); ctx.lineTo(-20, 6); ctx.stroke();
  rbox(ctx, -10, -8.5, 22, 17, 7, team.gkPrimary, '#111827', 1.6);
  ctx.strokeStyle = team.gkPrimary; ctx.lineWidth = 4.6;
  ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(25, -4); ctx.moveTo(8, 5); ctx.lineTo(25, 4); ctx.stroke();
  circ(ctx, 27, -4, 4.2, '#fff', '#111827', 1.2); circ(ctx, 27, 4, 4.2, '#fff', '#111827', 1.2);
  circ(ctx, 13, 0, 5.8, p.skin);
  ctx.fillStyle = p.hair; ctx.beginPath(); ctx.arc(12, 0, 5.5, Math.PI * 0.6, Math.PI * 1.4); ctx.fill();
  ctx.restore();
}

function drawSlidingPlayer(ctx, p, team, isActive) {
  const ang = Math.atan2(p.slideDirY || Math.sin(p.facing), p.slideDirX || Math.cos(p.facing));
  ctx.save(); ctx.translate(p.x, p.y);
  ell(ctx, 0, 9, 22, 8.5, ang * 0.3, 'rgba(10,28,16,0.4)');
  ctx.rotate(ang);
  circ(ctx, -18, -5, 3, 'rgba(167,243,208,0.55)'); circ(ctx, -23, 3, 2.5, 'rgba(167,243,208,0.55)');
  ctx.strokeStyle = team.socks; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(24, -1); ctx.moveTo(2, 4); ctx.lineTo(10, 9); ctx.stroke();
  ell(ctx, 25, -1, 4.4, 2.5, 0, '#141821');
  rbox(ctx, -2, -6.5, 11, 13, 4, team.shorts);
  rbox(ctx, -16, -7.5, 16, 15, 5, team.primary, '#111827', 1.7);
  ctx.fillStyle = team.secondary; ctx.fillRect(-11, -7, 4, 14);
  circ(ctx, -20, 0, 6, p.skin, '#161b24', 1.3);
  ctx.fillStyle = p.hair; ctx.beginPath(); ctx.arc(-21, 0, 5.6, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
  ctx.restore();
  if (isActive) {
    ctx.save(); ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#18202c'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 22); ctx.lineTo(p.x - 6, p.y - 31); ctx.lineTo(p.x + 6, p.y - 31); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
}

function drawStandingPlayer(ctx, p, team, isActive) {
  const speed = hypot(p.vx, p.vy), stride = speed > 14 ? Math.sin(p.stridePhase) : 0;
  const fx = Math.cos(p.facing), fy = Math.sin(p.facing), kickShift = p.kickAnim > 0 ? p.kickAnim * 6.5 : 0, isGk = p.role === 'GK';
  ctx.save(); ctx.translate(p.x, p.y);
  ell(ctx, 3.5, 9, 13.5, 7.5, 0, 'rgba(10,30,16,0.38)');

  const lfX = -4 + stride * 4.5 + fx * kickShift, lfY = 6 + Math.abs(stride) * 1.5 + fy * kickShift;
  const rfX = 4 - stride * 4.5, rfY = 6 + Math.abs(stride) * 1.5;
  ctx.strokeStyle = isGk ? team.gkSecondary : team.socks; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(lfX, lfY); ctx.moveTo(4, 0); ctx.lineTo(rfX, rfY); ctx.stroke();
  ell(ctx, lfX, lfY + 1, 3.8, 2.3, 0, '#141821'); ell(ctx, rfX, rfY + 1, 3.8, 2.3, 0, '#141821');
  rbox(ctx, -8.5, -2, 17, 7, 3, isGk ? team.gkSecondary : team.shorts);

  const jTop = -15.5, jH = 15.5;
  ctx.save(); ctx.beginPath(); ctx.roundRect(-11.5, jTop, 23, jH, 6); ctx.clip();
  ctx.fillStyle = isGk ? team.gkPrimary : team.primary; ctx.fillRect(-12, jTop, 24, jH);
  ctx.fillStyle = isGk ? team.gkSecondary : team.secondary;
  if (isGk) { ctx.fillRect(-12, jTop, 4.8, jH); ctx.fillRect(7.2, jTop, 4.8, jH); }
  else if (team.pattern === 'stripes') { ctx.fillRect(-8.2, jTop, 3.4, jH); ctx.fillRect(-1.7, jTop, 3.4, jH); ctx.fillRect(4.8, jTop, 3.4, jH); }
  else {
    ctx.beginPath(); ctx.moveTo(-12, jTop + 2); ctx.lineTo(-4.5, jTop); ctx.lineTo(12, jTop + jH - 1); ctx.lineTo(4.5, jTop + jH); ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, jTop, 24, 3.4);
  }
  ctx.fillStyle = 'rgba(255,248,214,0.22)'; ctx.fillRect(-11, jTop, 11, 5.5);
  ctx.restore();
  rbox(ctx, -11.5, jTop, 23, jH, 6, null, '#111827', 1.85);

  if (isGk) { circ(ctx, -11.5, -5, 3.1, '#fff', '#111827', 1); circ(ctx, 11.5, -5, 3.1, '#fff', '#111827', 1); }
  ctx.font = `900 9.5px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(10,14,22,0.85)'; ctx.lineWidth = 2.6; ctx.strokeText(String(p.number), 0, -7.2);
  ctx.fillStyle = '#fff'; ctx.fillText(String(p.number), 0, -7.2);

  circ(ctx, fx * 1.4, -20.5 + fy * 0.8, 6.6, p.skin, '#161b24', 1.35);
  ctx.fillStyle = p.hair; ctx.beginPath(); ctx.arc(fx * 0.8, -22 + fy * 0.5, 6.2, Math.PI * 1.05, Math.PI * 1.98); ctx.fill();
  if (isActive) {
    ctx.fillStyle = '#ffd84d'; ctx.strokeStyle = '#18202c'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(-6.5, -39); ctx.lineTo(6.5, -39); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawShotChargeGauge(ctx, state) {
  if (!state.shotCharge || !state.shotCharge.active) return;
  const p = state.players.find((pl) => pl.id === state.shotCharge.playerId);
  if (!p) return;
  const val = clamp(state.shotCharge.value, 0, 1), bx = p.x + 22, by = p.y - 28, w = 8, h = 34;
  ctx.save();
  rbox(ctx, bx - 1, by - 1, w + 2, h + 2, 4, 'rgba(12,18,28,0.85)');
  const fillH = h * val, grad = ctx.createLinearGradient(bx, by + h, bx, by);
  grad.addColorStop(0, '#4ade80'); grad.addColorStop(0.55, '#facc15'); grad.addColorStop(1, '#ef4444');
  rbox(ctx, bx, by + h - fillH, w, fillH, 3, grad);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(bx - 2, by + h * 0.25); ctx.lineTo(bx + w + 2, by + h * 0.25); ctx.stroke();
  if (state.shotCharge.finesse) {
    rbox(ctx, bx + 12, by + 6, 36, 15, 5, 'rgba(14,24,38,0.9)', '#38bdf8', 1.1);
    ctx.font = `900 8.5px ${FONT}`; ctx.fillStyle = '#7dd3fc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CURL', bx + 30, by + 13.5);
  }
  ctx.restore();
}

export function drawPlayers(ctx, state) {
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const team = TEAMS[p.team];
    if (p.role === 'GK' && p.diveTimer > 0) drawDivingKeeper(ctx, p, team);
    else if (p.tackleTimer > 0) drawSlidingPlayer(ctx, p, team, p.id === state.activePlayerId);
    else drawStandingPlayer(ctx, p, team, p.id === state.activePlayerId);
  }
  drawShotChargeGauge(ctx, state);
}

function drawPentagon(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rot + (i * TAU) / 5;
    i ? ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
}

export function drawBallAndTrails(ctx, state) {
  const { ball } = state, trail = ball.trail;
  ctx.save();
  if (trail && trail.length > 1) {
    const isShot = ball.flightKind === 'shot';
    const isCurl = isShot && (ball.isFinesse || Math.abs(ball.spin || 0) > 0.35);
    if (ball.flightKind === 'loft' || isShot) {
      ctx.strokeStyle = 'rgba(16,40,22,0.34)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]);
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        i ? ctx.lineTo(pt.x + pt.z * 0.22, pt.y + 4) : ctx.moveTo(pt.x + pt.z * 0.22, pt.y + 4);
      }
      ctx.lineTo(ball.x + ball.z * 0.22, ball.y + 4); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], r = i / trail.length;
      const ax = a.x, ay = a.y - a.z * 0.86, bx = b.x, by = b.y - b.z * 0.86;
      ctx.lineWidth = (isShot ? 16 : 9.5) * r;
      ctx.strokeStyle = isCurl ? `rgba(255,168,44,${r * 0.72})` : isShot ? `rgba(255,194,58,${r * 0.65})` : `rgba(255,252,232,${r * 0.56})`;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      ctx.lineWidth = (isShot ? 6.5 : 4) * r;
      ctx.strokeStyle = isCurl ? `rgba(125,236,255,${r * 0.94})` : isShot ? `rgba(255,252,226,${r * 0.92})` : `rgba(186,238,255,${r * 0.82})`;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    const last = trail[trail.length - 1];
    ctx.lineWidth = isShot ? 13 : 8.5;
    ctx.strokeStyle = isCurl ? 'rgba(255,196,68,0.8)' : isShot ? 'rgba(255,210,74,0.72)' : 'rgba(255,252,235,0.65)';
    ctx.beginPath(); ctx.moveTo(last.x, last.y - last.z * 0.86); ctx.lineTo(ball.x, ball.y - ball.z * 0.86); ctx.stroke();
  }

  const sScale = clamp(1 - ball.z / 135, 0.48, 1), sAlpha = clamp(0.44 - ball.z / 170, 0.16, 0.44);
  ell(ctx, ball.x + ball.z * 0.24, ball.y + 4.5, PHYSICS.ballRadius * 1.18 * sScale, PHYSICS.ballRadius * 0.68 * sScale, 0, `rgba(10,26,14,${sAlpha})`);

  const sx = ball.x, sy = ball.y - ball.z * 0.86, radius = PHYSICS.ballRadius + clamp(ball.z * 0.095, 0, 5.2);
  if (hypot(ball.vx, ball.vy) > 260 || ball.z > 8) {
    circ(ctx, sx, sy, radius * 1.58, ball.flightKind === 'shot' ? 'rgba(255,214,84,0.36)' : 'rgba(255,255,240,0.28)');
  }
  const grad = ctx.createRadialGradient(sx - radius * 0.35, sy - radius * 0.35, radius * 0.15, sx, sy, radius);
  grad.addColorStop(0, '#fff'); grad.addColorStop(0.75, '#f1f3f6'); grad.addColorStop(1, '#c7ced8');
  circ(ctx, sx, sy, radius, grad);

  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, radius - 0.5, 0, TAU); ctx.clip();
  ctx.fillStyle = '#1b2230';
  const sp = ball.spinAngle;
  drawPentagon(ctx, sx + Math.cos(sp) * radius * 0.26, sy + Math.sin(sp) * radius * 0.22, radius * 0.36, sp);
  for (let i = 0; i < 5; i++) {
    const a = sp + (i * TAU) / 5;
    drawPentagon(ctx, sx + Math.cos(a) * radius * 0.96, sy + Math.sin(a) * radius * 0.96, radius * 0.34, a);
  }
  ctx.restore();
  circ(ctx, sx, sy, radius, null, '#121822', 1.6);
  circ(ctx, sx - radius * 0.32, sy - radius * 0.34, radius * 0.22, 'rgba(255,255,255,0.72)');

  for (const sk of state.sparks || []) {
    ctx.globalAlpha = clamp(sk.life * 2.2, 0, 1);
    circ(ctx, sk.x, sk.y, 3.2, sk.color || '#facc15');
  }
  ctx.restore();
}
