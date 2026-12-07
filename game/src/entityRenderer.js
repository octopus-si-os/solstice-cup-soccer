import { PHYSICS, TEAMS } from './constants.js';
import { clamp, hypot } from './physics.js';

function drawStaminaArc(ctx, x, y, staminaNorm, isActive) {
  const radius = isActive ? 22.5 : 19;
  const startAngle = Math.PI * 0.22;
  const span = Math.PI * 0.56;
  const endAngle = startAngle + span * clamp(staminaNorm, 0, 1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = isActive ? 4.2 : 3.2;

  ctx.strokeStyle = 'rgba(12, 18, 24, 0.58)';
  ctx.beginPath();
  ctx.arc(x, y + 4, radius, startAngle, startAngle + span);
  ctx.stroke();

  let color = '#4ade80';
  if (staminaNorm < 0.32) color = '#ef4444';
  else if (staminaNorm < 0.62) color = '#facc15';

  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y + 4, radius, startAngle, endAngle);
  ctx.stroke();
  ctx.restore();
}

export function drawTacticalOverlays(ctx, state) {
  const { ball, players, passPreview, teamPress } = state;
  const t = state.ambientTime;

  ctx.save();

  // Subtle dashed passing lane preview when user controls the ball
  if (passPreview && ball.ownerId) {
    const carrier = players.find((p) => p.id === ball.ownerId);
    if (carrier && carrier.team === 'solaris') {
      const mx = (carrier.x + passPreview.leadX) * 0.5;
      const my = (carrier.y + passPreview.leadY) * 0.5 - 12;

      ctx.strokeStyle = 'rgba(255, 232, 134, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -t * 36;
      ctx.beginPath();
      ctx.moveTo(carrier.x, carrier.y + 3);
      ctx.quadraticCurveTo(mx, my, passPreview.leadX, passPreview.leadY + 3);
      ctx.stroke();
      ctx.setLineDash([]);

      // Receiver target ring
      const pulse = 1 + Math.sin(t * 7) * 0.08;
      ctx.strokeStyle = 'rgba(255, 224, 102, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(
        passPreview.target.x,
        passPreview.target.y + 5,
        19 * pulse,
        11.5 * pulse,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  }

  // Overlapping off-ball channel run indicator when present
  if (state.overlapRun) {
    const runner = players.find((p) => p.id === state.overlapRun.playerId);
    if (runner) {
      const tx = state.overlapRun.targetX;
      const ty = state.overlapRun.targetY;
      const mx = (runner.x + tx) * 0.5;
      const my = (runner.y + ty) * 0.5 + 18;
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.82)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(runner.x, runner.y + 4);
      ctx.quadraticCurveTo(mx, my, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(ty - my, tx - mx);
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(ang - 0.5) * 11, ty - Math.sin(ang - 0.5) * 11);
      ctx.lineTo(tx - Math.cos(ang + 0.5) * 11, ty - Math.sin(ang + 0.5) * 11);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Team Press rings & closing vectors
  for (const teamId of ['solaris', 'marina']) {
    const press = teamPress[teamId];
    if (!press || press.timer <= 0 || !press.playerId) continue;
    const presser = players.find((p) => p.id === press.playerId);
    if (!presser) continue;

    const ringColor = teamId === 'solaris' ? '#ff6b35' : '#38bdf8';
    const pulse = 1 + Math.sin(t * 12) * 0.12;

    // Closing line toward ball/carrier
    ctx.strokeStyle = teamId === 'solaris' ? 'rgba(255, 118, 56, 0.62)' : 'rgba(56, 189, 248, 0.62)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(presser.x, presser.y + 4);
    ctx.lineTo(ball.x, ball.y + 4);
    ctx.stroke();
    ctx.setLineDash([]);

    // Pulsing pressing ring
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(presser.x, presser.y + 5, 24 * pulse, 15 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 36, 0.86)';
    ctx.fillRect(presser.x - 24, presser.y - 34, 48, 14);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(presser.x - 24, presser.y - 34, 48, 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRESS', presser.x, presser.y - 27);
  }

  // Active player selection halo + stamina arcs for active/sprinting/pressing players
  for (const p of players) {
    const isActive = p.id === state.activePlayerId;
    const isPressing =
      (teamPress.solaris.playerId === p.id && teamPress.solaris.timer > 0) ||
      (teamPress.marina.playerId === p.id && teamPress.marina.timer > 0);

    if (isActive) {
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 20, 12.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 216, 77, 0.16)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 19, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isActive || isPressing || p.sprinting || p.stamina < 76) {
      drawStaminaArc(ctx, p.x, p.y + 2, p.stamina / 100, isActive);
    }
  }

  ctx.restore();
}

function drawDivingKeeper(ctx, p, team) {
  const dirY = p.diveDirY || -1;
  const outX = p.team === 'solaris' ? 1 : -1;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Extended shadow
  ctx.fillStyle = 'rgba(10, 28, 16, 0.38)';
  ctx.beginPath();
  ctx.ellipse(4, 11, 24, 9, dirY * 0.45, 0, Math.PI * 2);
  ctx.fill();

  const angle = Math.atan2(dirY * 0.95, outX * 0.25);
  ctx.rotate(angle);

  // Legs trailing behind dive
  ctx.strokeStyle = team.gkSecondary;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -3);
  ctx.lineTo(-22, -6);
  ctx.moveTo(-6, 3);
  ctx.lineTo(-20, 6);
  ctx.stroke();

  // Outstretched goalkeeper torso
  ctx.fillStyle = team.gkPrimary;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-10, -8.5, 22, 17, 7);
  ctx.fill();
  ctx.stroke();

  // Extended arms + bright gloves reaching for the corner
  ctx.strokeStyle = team.gkPrimary;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(8, -5);
  ctx.lineTo(25, -4);
  ctx.moveTo(8, 5);
  ctx.lineTo(25, 4);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(27, -4, 4.2, 0, Math.PI * 2);
  ctx.arc(27, 4, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(13, 0, 5.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(12, 0, 5.5, Math.PI * 0.6, Math.PI * 1.4);
  ctx.fill();

  ctx.restore();
}

function drawStandingPlayer(ctx, p, team, isActive) {
  const speed = hypot(p.vx, p.vy);
  const stride = speed > 14 ? Math.sin(p.stridePhase) : 0;
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  const kickShift = p.kickAnim > 0 ? p.kickAnim * 6.5 : 0;
  const isGk = p.role === 'GK';

  ctx.save();
  ctx.translate(p.x, p.y);

  // Soft sunlit turf shadow
  ctx.fillStyle = 'rgba(10, 30, 16, 0.38)';
  ctx.beginPath();
  ctx.ellipse(3.5, 9, 13.5, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated legs & cleats
  const leftFootX = -4 + stride * 4.5 + fx * kickShift;
  const leftFootY = 6 + Math.abs(stride) * 1.5 + fy * kickShift;
  const rightFootX = 4 - stride * 4.5;
  const rightFootY = 6 + Math.abs(stride) * 1.5;

  ctx.strokeStyle = isGk ? team.gkSecondary : team.socks;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(leftFootX, leftFootY);
  ctx.moveTo(4, 0);
  ctx.lineTo(rightFootX, rightFootY);
  ctx.stroke();

  // Cleats
  ctx.fillStyle = '#141821';
  ctx.beginPath();
  ctx.ellipse(leftFootX, leftFootY + 1, 3.8, 2.3, 0, 0, Math.PI * 2);
  ctx.ellipse(rightFootX, rightFootY + 1, 3.8, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shorts
  ctx.fillStyle = isGk ? team.gkSecondary : team.shorts;
  ctx.beginPath();
  ctx.roundRect(-8.5, -2, 17, 7, 3);
  ctx.fill();

  // Jersey torso
  const jerseyTop = -15.5;
  const jerseyH = 15.5;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-11.5, jerseyTop, 23, jerseyH, 6);
  ctx.clip();

  if (isGk) {
    ctx.fillStyle = team.gkPrimary;
    ctx.fillRect(-12, jerseyTop, 24, jerseyH);
    ctx.fillStyle = team.gkSecondary;
    ctx.fillRect(-12, jerseyTop, 4.8, jerseyH);
    ctx.fillRect(7.2, jerseyTop, 4.8, jerseyH);
  } else if (team.pattern === 'stripes') {
    // SOLARIS CF: vermilion with crisp gold vertical stripes
    ctx.fillStyle = team.primary;
    ctx.fillRect(-12, jerseyTop, 24, jerseyH);
    ctx.fillStyle = team.secondary;
    ctx.fillRect(-8.2, jerseyTop, 3.4, jerseyH);
    ctx.fillRect(-1.7, jerseyTop, 3.4, jerseyH);
    ctx.fillRect(4.8, jerseyTop, 3.4, jerseyH);
  } else {
    // MARINA ATHLETIC: deep cobalt with bold ivory sash & shoulders
    ctx.fillStyle = team.primary;
    ctx.fillRect(-12, jerseyTop, 24, jerseyH);
    ctx.fillStyle = team.secondary;
    ctx.beginPath();
    ctx.moveTo(-12, jerseyTop + 2);
    ctx.lineTo(-4.5, jerseyTop);
    ctx.lineTo(12, jerseyTop + jerseyH - 1);
    ctx.lineTo(4.5, jerseyTop + jerseyH);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-12, jerseyTop, 24, 3.4);
  }

  // Sunlit shoulder highlight
  ctx.fillStyle = 'rgba(255, 248, 214, 0.22)';
  ctx.fillRect(-11, jerseyTop, 11, 5.5);
  ctx.restore();

  // Crisp jersey outline for high readability at thumbnail scale
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.roundRect(-11.5, jerseyTop, 23, jerseyH, 6);
  ctx.stroke();

  // Goalkeeper gloves
  if (isGk) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-11.5, -5, 3.1, 0, Math.PI * 2);
    ctx.arc(11.5, -5, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Readable jersey number
  ctx.font = '900 9.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(10, 14, 22, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.strokeText(String(p.number), 0, -7.2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(p.number), 0, -7.2);

  // Head & hair
  ctx.fillStyle = p.skin;
  ctx.strokeStyle = '#161b24';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(fx * 1.4, -20.5 + fy * 0.8, 6.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(fx * 0.8, -22 + fy * 0.5, 6.2, Math.PI * 1.05, Math.PI * 1.98);
  ctx.fill();

  // Overhead active player chevron
  if (isActive) {
    ctx.fillStyle = '#ffd84d';
    ctx.strokeStyle = '#18202c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(-6.5, -39);
    ctx.lineTo(6.5, -39);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawShotChargeGauge(ctx, state) {
  if (!state.shotCharge || !state.shotCharge.active) return;
  const p = state.players.find((pl) => pl.id === state.shotCharge.playerId);
  if (!p) return;

  const val = clamp(state.shotCharge.value, 0, 1);
  const bx = p.x + 22;
  const by = p.y - 28;
  const w = 8;
  const h = 34;

  ctx.save();
  ctx.fillStyle = 'rgba(12, 18, 28, 0.85)';
  ctx.beginPath();
  ctx.roundRect(bx - 1, by - 1, w + 2, h + 2, 4);
  ctx.fill();

  const fillH = h * val;
  const grad = ctx.createLinearGradient(bx, by + h, bx, by);
  grad.addColorStop(0, '#4ade80');
  grad.addColorStop(0.55, '#facc15');
  grad.addColorStop(1, '#ef4444');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(bx, by + h - fillH, w, fillH, 3);
  ctx.fill();

  // Sweet spot rising-shot tick mark
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bx - 2, by + h * 0.25);
  ctx.lineTo(bx + w + 2, by + h * 0.25);
  ctx.stroke();
  ctx.restore();
}

export function drawPlayers(ctx, state) {
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) {
    const team = TEAMS[p.team];
    if (p.role === 'GK' && p.diveTimer > 0) {
      drawDivingKeeper(ctx, p, team);
    } else {
      drawStandingPlayer(ctx, p, team, p.id === state.activePlayerId);
    }
  }
  drawShotChargeGauge(ctx, state);
}

export function drawBallAndTrails(ctx, state) {
  const { ball } = state;
  const trail = ball.trail;

  ctx.save();

  // Draw ground-projected arc + airborne ribbon trail for traveling passes & rising shots
  if (trail && trail.length > 1) {
    const isShot = ball.flightKind === 'shot';
    const isLoft = ball.flightKind === 'loft' || isShot;

    // Ground shadow path when lofted/rising so height reads unmistakably in still frames
    if (isLoft) {
      ctx.strokeStyle = 'rgba(16, 40, 22, 0.34)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i];
        if (i === 0) ctx.moveTo(pt.x + pt.z * 0.22, pt.y + 4);
        else ctx.lineTo(pt.x + pt.z * 0.22, pt.y + 4);
      }
      ctx.lineTo(ball.x + ball.z * 0.22, ball.y + 4);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Tapered glowing flight ribbon
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const ratio = i / trail.length;
      const ax = a.x;
      const ay = a.y - a.z * 0.86;
      const bx = b.x;
      const by = b.y - b.z * 0.86;

      ctx.lineCap = 'round';
      ctx.lineWidth = (isShot ? 14 : 9.5) * ratio;
      ctx.strokeStyle = isShot
        ? `rgba(255, 194, 58, ${ratio * 0.65})`
        : `rgba(255, 252, 232, ${ratio * 0.56})`;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.lineWidth = (isShot ? 6 : 4) * ratio;
      ctx.strokeStyle = isShot
        ? `rgba(255, 252, 226, ${ratio * 0.92})`
        : `rgba(186, 238, 255, ${ratio * 0.82})`;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Connect last trail sample directly to current ball center
    const last = trail[trail.length - 1];
    ctx.lineCap = 'round';
    ctx.lineWidth = isShot ? 13 : 8.5;
    ctx.strokeStyle = isShot ? 'rgba(255, 210, 74, 0.72)' : 'rgba(255, 252, 235, 0.65)';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y - last.z * 0.86);
    ctx.lineTo(ball.x, ball.y - ball.z * 0.86);
    ctx.stroke();
  }

  // Ball ground shadow offset by elevation z
  const shadowScale = clamp(1 - ball.z / 135, 0.48, 1);
  const shadowAlpha = clamp(0.44 - ball.z / 170, 0.16, 0.44);
  ctx.fillStyle = `rgba(10, 26, 14, ${shadowAlpha})`;
  ctx.beginPath();
  ctx.ellipse(
    ball.x + ball.z * 0.24,
    ball.y + 4.5,
    PHYSICS.ballRadius * 1.18 * shadowScale,
    PHYSICS.ballRadius * 0.68 * shadowScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // 2.5D soccer ball body scaling slightly with height z
  const sx = ball.x;
  const sy = ball.y - ball.z * 0.86;
  const radius = PHYSICS.ballRadius + clamp(ball.z * 0.095, 0, 5.2);

  // Bright halo when ball is moving fast or rising so it reads immediately at thumbnail scale
  const speed = hypot(ball.vx, ball.vy);
  if (speed > 260 || ball.z > 8) {
    ctx.fillStyle = ball.flightKind === 'shot' ? 'rgba(255, 214, 84, 0.34)' : 'rgba(255, 255, 240, 0.28)';
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 1.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pearl-white sphere with subtle shading
  const ballGrad = ctx.createRadialGradient(
    sx - radius * 0.35,
    sy - radius * 0.35,
    radius * 0.15,
    sx,
    sy,
    radius,
  );
  ballGrad.addColorStop(0, '#ffffff');
  ballGrad.addColorStop(0.75, '#f1f3f6');
  ballGrad.addColorStop(1, '#c7ced8');

  ctx.fillStyle = ballGrad;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Rotating classic pentagon patches clipped to ball sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, radius - 0.5, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#1b2230';
  const spin = ball.spinAngle;
  const centerPatchX = sx + Math.cos(spin) * radius * 0.26;
  const centerPatchY = sy + Math.sin(spin) * radius * 0.22;
  drawPentagon(ctx, centerPatchX, centerPatchY, radius * 0.36, spin);

  for (let i = 0; i < 5; i++) {
    const a = spin + (i * Math.PI * 2) / 5;
    const px = sx + Math.cos(a) * radius * 0.96;
    const py = sy + Math.sin(a) * radius * 0.96;
    drawPentagon(ctx, px, py, radius * 0.34, a);
  }
  ctx.restore();

  // Crisp dark border + specular highlight
  ctx.strokeStyle = '#121822';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(sx - radius * 0.32, sy - radius * 0.34, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPentagon(ctx, cx, cy, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const angle = rot + (i * Math.PI * 2) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
