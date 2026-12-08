import { GOAL, PHYSICS, PITCH } from './constants.js';

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const hypot = (dx, dy) => Math.sqrt(dx * dx + dy * dy);

export function createNetRippleState() {
  return {
    left: { impactY: PITCH.centerY, impactZ: 24, energy: 0, phase: 0, dir: -1, waves: [] },
    right: { impactY: PITCH.centerY, impactZ: 24, energy: 0, phase: 0, dir: 1, waves: [] },
  };
}

export function triggerNetImpact(netRipples, side, y, z, strength) {
  const net = netRipples[side];
  if (!net) return;
  const iy = clamp(y, GOAL.topY + 6, GOAL.bottomY - 6);
  const iz = clamp(z, 6, GOAL.crossbarZ);
  const e = clamp(strength, 0.25, 1.55);
  net.impactY = iy; net.impactZ = iz;
  net.energy = clamp(Math.max(net.energy, e), 0, 1.55);
  net.phase = 0;
  net.waves.push({ impactY: iy, impactZ: iz, energy: e, phase: 0 });
  if (net.waves.length > 3) net.waves.shift();
}

export function stepNetRipple(netRipples, dt) {
  for (const side of ['left', 'right']) {
    const net = netRipples[side];
    if (net.energy > 0.002) { net.phase += dt * 16.5; net.energy *= Math.exp(-2.1 * dt); }
    else net.energy = 0;
    for (let i = net.waves.length - 1; i >= 0; i--) {
      const w = net.waves[i];
      w.phase += dt * 17.5; w.energy *= Math.exp(-2.05 * dt);
      if (w.energy <= 0.004) net.waves.splice(i, 1);
    }
  }
}

export function pushBallTrail(ball) {
  const speed = hypot(ball.vx, ball.vy);
  if (speed < 95 && ball.z < 6) {
    if (ball.trail.length > 0) ball.trail.shift();
    return;
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, kind: ball.flightKind, speed, spin: ball.spin || 0 });
  if (ball.trail.length > PHYSICS.maxTrailPoints) ball.trail.shift();
}

function collideWithPost(ball, px, py, events) {
  const dx = ball.x - px, dy = ball.y - py, minD = PHYSICS.ballRadius + GOAL.postRadius;
  const dSq = dx * dx + dy * dy;
  if (dSq >= minD * minD || ball.z > GOAL.crossbarZ + 7) return false;
  const d = Math.sqrt(dSq) || 0.001, nx = dx / d, ny = dy / d;
  ball.x = px + nx * minD; ball.y = py + ny * minD;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + PHYSICS.postRestitution) * vn * nx;
    ball.vy -= (1 + PHYSICS.postRestitution) * vn * ny;
    ball.vz += 42; ball.spin *= -0.45;
    events.push({ type: 'post', x: px, y: py, z: clamp(ball.z, 6, GOAL.crossbarZ), intensity: clamp(Math.abs(vn) / 620, 0.3, 1) });
  }
  return true;
}

function containInGoalPocket(ball, side, groundSpeed, netRipples, events) {
  const isLeft = side === 'left';
  const backX = isLeft ? PITCH.left - GOAL.depth + PHYSICS.ballRadius : PITCH.right + GOAL.depth - PHYSICS.ballRadius;
  if ((isLeft && ball.x < backX) || (!isLeft && ball.x > backX)) {
    ball.x = backX;
    ball.vx = (isLeft ? 1 : -1) * Math.abs(ball.vx) * PHYSICS.netDamping;
    ball.vy *= 0.45; ball.vz *= 0.4;
    triggerNetImpact(netRipples, side, ball.y, ball.z, clamp(groundSpeed / 400, 0.5, 1.45));
    events.push({ type: 'net', intensity: 0.85 });
  }
  if (ball.y < GOAL.topY + PHYSICS.ballRadius) {
    ball.y = GOAL.topY + PHYSICS.ballRadius; ball.vy = Math.abs(ball.vy) * PHYSICS.netDamping;
  } else if (ball.y > GOAL.bottomY - PHYSICS.ballRadius) {
    ball.y = GOAL.bottomY - PHYSICS.ballRadius; ball.vy = -Math.abs(ball.vy) * PHYSICS.netDamping;
  }
  if (ball.z > GOAL.crossbarZ - 4) { ball.z = GOAL.crossbarZ - 4; ball.vz = -Math.abs(ball.vz) * 0.25; }
}

export function stepBallPhysics(state, dt, events) {
  const { ball, netRipples } = state;
  if (ball.ownerId) {
    const o = state.players.find((p) => p.id === ball.ownerId);
    if (o) {
      const bob = Math.sin(o.stridePhase * 2) * 1.6, off = PHYSICS.dribbleOffset + bob;
      ball.x = o.x + Math.cos(o.facing) * off; ball.y = o.y + Math.sin(o.facing) * off;
      ball.z = ball.vz = ball.spin = 0; ball.vx = o.vx; ball.vy = o.vy;
      ball.flightKind = 'dribble'; ball.spinAngle += hypot(o.vx, o.vy) * dt * 0.14;
      if (ball.trail.length > 0) ball.trail.shift();
      return;
    }
    ball.ownerId = null;
  }

  const prevX = ball.x, prevY = ball.y;
  const airborne = ball.z > 0.5 || ball.vz > 0;
  const damp = Math.exp(-(airborne ? PHYSICS.airDrag : PHYSICS.groundDrag) * dt);
  ball.vx *= damp; ball.vy *= damp;

  const spd = hypot(ball.vx, ball.vy), spin = ball.spin || 0;
  if (Math.abs(spin) > 0.01 && spd > 70) {
    const px = -ball.vy / spd, py = ball.vx / spd;
    const magnus = spin * spd * PHYSICS.magnusStrength * (airborne ? 1 : 0.42);
    ball.vx += px * magnus * dt; ball.vy += py * magnus * dt;
    ball.spin *= Math.exp(-(airborne ? 0.55 : 2.4) * dt);
  }
  if (airborne) {
    ball.vz -= PHYSICS.gravity * dt;
    if (ball.curve !== 0 && spd > 60) {
      ball.vx += (-ball.vy / spd) * ball.curve * dt;
      ball.vy += (ball.vx / spd) * ball.curve * dt;
    }
  }

  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;

  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 48) {
      ball.vz = -ball.vz * PHYSICS.turfBounce;
      ball.vx *= 0.88; ball.vy *= 0.88; ball.spin *= 0.65;
      events.push({ type: 'bounce', intensity: clamp(ball.vz / 280, 0.1, 0.7) });
    } else { ball.vz = 0; ball.curve = 0; }
  }

  const gSpd = hypot(ball.vx, ball.vy);
  if (gSpd < 5 && ball.z === 0) { ball.vx = ball.vy = ball.spin = 0; ball.flightKind = 'loose'; }
  ball.spinAngle += (gSpd + Math.abs(ball.vz) * 0.5 + Math.abs(ball.spin || 0) * 140) * dt * 0.12;
  if (ball.kickLockTimer > 0) ball.kickLockTimer = Math.max(0, ball.kickLockTimer - dt);
  pushBallTrail(ball);

  collideWithPost(ball, PITCH.left, GOAL.topY, events);
  collideWithPost(ball, PITCH.left, GOAL.bottomY, events);
  collideWithPost(ball, PITCH.right, GOAL.topY, events);
  collideWithPost(ball, PITCH.right, GOAL.bottomY, events);

  const inMouthY = ball.y > GOAL.topY + GOAL.postRadius && ball.y < GOAL.bottomY - GOAL.postRadius;
  if (inMouthY) {
    const cL = prevX >= PITCH.left && ball.x < PITCH.left, cR = prevX <= PITCH.right && ball.x > PITCH.right;
    if ((cL || cR) && Math.abs(ball.z - GOAL.crossbarZ) < 8) {
      events.push({ type: 'post', x: cL ? PITCH.left : PITCH.right, y: ball.y, z: GOAL.crossbarZ, intensity: 0.95 });
      if (ball.z - GOAL.crossbarZ < -2.2 && Math.abs(ball.vx) > 340) {
        ball.vz = -Math.abs(ball.vz) * 0.65 - 110; ball.vx *= 0.72; ball.z = GOAL.crossbarZ - 5;
      } else {
        ball.vx = -ball.vx * PHYSICS.postRestitution; ball.vz = Math.abs(ball.vz) * 0.65 + 85;
        ball.x = cL ? PITCH.left + 5 : PITCH.right - 5;
        return;
      }
    }
  }

  if (state.phase === 'playing' && inMouthY && ball.z <= GOAL.crossbarZ) {
    if (ball.x + PHYSICS.ballRadius * 0.4 < PITCH.left) {
      triggerNetImpact(netRipples, 'left', ball.y, ball.z, clamp(gSpd / 560, 0.6, 1.45));
      events.push({ type: 'goal', scoringTeam: 'marina' }); return;
    }
    if (ball.x - PHYSICS.ballRadius * 0.4 > PITCH.right) {
      triggerNetImpact(netRipples, 'right', ball.y, ball.z, clamp(gSpd / 560, 0.6, 1.45));
      events.push({ type: 'goal', scoringTeam: 'solaris' }); return;
    }
  }

  if (prevY > GOAL.topY && prevY < GOAL.bottomY) {
    if (ball.x < PITCH.left) { containInGoalPocket(ball, 'left', gSpd, netRipples, events); return; }
    if (ball.x > PITCH.right) { containInGoalPocket(ball, 'right', gSpd, netRipples, events); return; }
  }

  if (state.phase === 'playing') {
    if (ball.y < PITCH.top - 4 || ball.y > PITCH.bottom + 4) {
      events.push({ type: 'out', kind: 'throw_in', x: clamp(ball.x, PITCH.left + 32, PITCH.right - 32), y: ball.y < PITCH.top ? PITCH.top + 8 : PITCH.bottom - 8 });
    } else if (ball.x < PITCH.left - 4 && (!inMouthY || ball.z > GOAL.crossbarZ)) {
      const c = ball.lastTouchTeam === 'solaris';
      events.push({ type: 'out', kind: c ? 'corner' : 'goal_kick', side: 'left', x: c ? PITCH.left + 12 : PITCH.left + 44, y: c ? (ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12) : PITCH.centerY });
    } else if (ball.x > PITCH.right + 4 && (!inMouthY || ball.z > GOAL.crossbarZ)) {
      const c = ball.lastTouchTeam === 'marina';
      events.push({ type: 'out', kind: c ? 'corner' : 'goal_kick', side: 'right', x: c ? PITCH.right - 12 : PITCH.right - 44, y: c ? (ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12) : PITCH.centerY });
    }
  }
}

function clampPlayer(p) {
  const padX = p.role === 'GK' ? 6 : 16;
  p.x = clamp(p.x, PITCH.left - padX, PITCH.right + padX);
  p.y = clamp(p.y, PITCH.top - 12, PITCH.bottom + 12);
}

export function stepPlayerPhysics(p, steerX, steerY, sprinting, hasBall, isPressing, dt) {
  if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt * 4.5);
  if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
  if (p.slideRecoveryTimer > 0) p.slideRecoveryTimer = Math.max(0, p.slideRecoveryTimer - dt);

  if (p.diveTimer > 0 || p.tackleTimer > 0) {
    const isDive = p.diveTimer > 0;
    if (isDive) p.diveTimer = Math.max(0, p.diveTimer - dt);
    else if ((p.tackleTimer = Math.max(0, p.tackleTimer - dt)) === 0) p.slideRecoveryTimer = PHYSICS.tackleRecovery;
    const d = Math.exp(-(isDive ? 3.4 : 3.8) * dt);
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= d; p.vy *= d;
    clampPlayer(p);
    return;
  }

  const mag = hypot(steerX, steerY), moving = mag > 0.08 && p.stunTimer <= 0;
  const canSprint = (sprinting || isPressing) && moving && p.stamina > 6 && p.slideRecoveryTimer <= 0;
  const fatigue = PHYSICS.lowStaminaFloor + (1 - PHYSICS.lowStaminaFloor) * Math.pow(p.stamina / 100, 0.55);
  let maxSpd = PHYSICS.baseSpeed * fatigue;
  if (p.role === 'GK') maxSpd *= 0.88;
  if (canSprint) maxSpd *= PHYSICS.sprintMultiplier;
  if (hasBall) maxSpd *= PHYSICS.dribbleSpeedFactor;
  if (p.slideRecoveryTimer > 0) maxSpd *= 0.45;

  if (moving) {
    const nx = steerX / mag, ny = steerY / mag, blend = 1 - Math.exp(-10.5 * dt);
    p.vx += (nx * maxSpd * Math.min(1, mag) - p.vx) * blend;
    p.vy += (ny * maxSpd * Math.min(1, mag) - p.vy) * blend;
    let diff = Math.atan2(ny, nx) - p.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.facing += diff * Math.min(1, dt * 15);
  } else {
    const damp = Math.exp(-PHYSICS.playerFriction * dt);
    p.vx *= damp; p.vy *= damp;
  }

  if (canSprint) { p.stamina = Math.max(0, p.stamina - (isPressing ? PHYSICS.pressStaminaDrain : PHYSICS.staminaDrainPerSec) * dt); p.sprinting = true; }
  else { p.stamina = Math.min(100, p.stamina + (moving ? PHYSICS.staminaRecoverJog : PHYSICS.staminaRecoverIdle) * dt); p.sprinting = false; }

  p.x += p.vx * dt; p.y += p.vy * dt;
  const speed = hypot(p.vx, p.vy);
  if (speed > 12) p.stridePhase += speed * dt * 0.055;
  clampPlayer(p);
}

export function resolvePlayerCollisions(players) {
  const minD = PHYSICS.playerRadius * 1.9;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j], dx = b.x - a.x, dy = b.y - a.y, dSq = dx * dx + dy * dy;
      if (dSq > 0.001 && dSq < minD * minD) {
        const d = Math.sqrt(dSq), push = (minD - d) * 0.5;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push; b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
}
