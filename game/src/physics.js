import { GOAL, PHYSICS, PITCH } from './constants.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function hypot(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy);
}

export function createNetRippleState() {
  return {
    left: { impactY: PITCH.centerY, impactZ: 24, energy: 0, phase: 0, dir: -1 },
    right: { impactY: PITCH.centerY, impactZ: 24, energy: 0, phase: 0, dir: 1 },
  };
}

export function triggerNetImpact(netRipples, side, y, z, strength) {
  const net = netRipples[side];
  if (!net) return;
  net.impactY = clamp(y, GOAL.topY + 6, GOAL.bottomY - 6);
  net.impactZ = clamp(z, 6, GOAL.crossbarZ);
  net.energy = clamp(Math.max(net.energy, strength), 0, 1.5);
  net.phase = 0;
}

export function stepNetRipple(netRipples, dt) {
  for (const side of ['left', 'right']) {
    const net = netRipples[side];
    if (net.energy > 0.002) {
      net.phase += dt * 16.5;
      net.energy *= Math.exp(-2.3 * dt);
    } else {
      net.energy = 0;
    }
  }
}

export function pushBallTrail(ball) {
  const speed = hypot(ball.vx, ball.vy);
  if (speed < 95 && ball.z < 6) {
    if (ball.trail.length > 0) ball.trail.shift();
    return;
  }
  ball.trail.push({
    x: ball.x,
    y: ball.y,
    z: ball.z,
    kind: ball.flightKind,
    speed,
  });
  if (ball.trail.length > PHYSICS.maxTrailPoints) {
    ball.trail.shift();
  }
}

function collideWithPost(ball, postX, postY, events) {
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const minDist = PHYSICS.ballRadius + GOAL.postRadius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist || ball.z > GOAL.crossbarZ + 6) return false;

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = postX + nx * minDist;
  ball.y = postY + ny * minDist;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + PHYSICS.postRestitution) * vn * nx;
    ball.vy -= (1 + PHYSICS.postRestitution) * vn * ny;
    ball.vz += 35;
    events.push({ type: 'post', intensity: clamp(Math.abs(vn) / 650, 0.25, 1) });
  }
  return true;
}

export function stepBallPhysics(state, dt, events) {
  const { ball, netRipples } = state;

  if (ball.ownerId) {
    const owner = state.players.find((p) => p.id === ball.ownerId);
    if (owner) {
      const fx = Math.cos(owner.facing);
      const fy = Math.sin(owner.facing);
      const bob = Math.sin(owner.stridePhase * 2) * 1.6;
      ball.x = owner.x + fx * (PHYSICS.dribbleOffset + bob);
      ball.y = owner.y + fy * (PHYSICS.dribbleOffset + bob);
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      ball.flightKind = 'dribble';
      ball.spinAngle += hypot(owner.vx, owner.vy) * dt * 0.14;
      if (ball.trail.length > 0) ball.trail.shift();
      return;
    }
    ball.ownerId = null;
  }

  const prevX = ball.x;
  const prevY = ball.y;

  // Apply gravity & air/ground drag
  const airborne = ball.z > 0.5 || ball.vz > 0;
  const drag = airborne ? PHYSICS.airDrag : PHYSICS.groundDrag;
  const damp = Math.exp(-drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;

  if (airborne) {
    ball.vz -= PHYSICS.gravity * dt;
    // Slight curve swerve from spin on rising shots
    if (ball.curve !== 0) {
      const spd = hypot(ball.vx, ball.vy);
      if (spd > 60) {
        const px = -ball.vy / spd;
        const py = ball.vx / spd;
        ball.vx += px * ball.curve * dt;
        ball.vy += py * ball.curve * dt;
      }
    }
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Turf bounce
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 48) {
      ball.vz = -ball.vz * PHYSICS.turfBounce;
      ball.vx *= 0.88;
      ball.vy *= 0.88;
      events.push({ type: 'bounce', intensity: clamp(ball.vz / 280, 0.1, 0.7) });
    } else {
      ball.vz = 0;
      ball.curve = 0;
    }
  }

  const groundSpeed = hypot(ball.vx, ball.vy);
  if (groundSpeed < 5 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
    ball.flightKind = 'loose';
  }
  ball.spinAngle += (groundSpeed + Math.abs(ball.vz) * 0.5) * dt * 0.12;
  if (ball.kickLockTimer > 0) {
    ball.kickLockTimer = Math.max(0, ball.kickLockTimer - dt);
  }

  pushBallTrail(ball);

  // Collide with all four goalposts
  collideWithPost(ball, PITCH.left, GOAL.topY, events);
  collideWithPost(ball, PITCH.left, GOAL.bottomY, events);
  collideWithPost(ball, PITCH.right, GOAL.topY, events);
  collideWithPost(ball, PITCH.right, GOAL.bottomY, events);

  const inMouthY = ball.y > GOAL.topY + GOAL.postRadius && ball.y < GOAL.bottomY - GOAL.postRadius;

  // Crossbar deflection
  if (inMouthY) {
    const crossedLeft = prevX >= PITCH.left && ball.x < PITCH.left;
    const crossedRight = prevX <= PITCH.right && ball.x > PITCH.right;
    if ((crossedLeft || crossedRight) && Math.abs(ball.z - GOAL.crossbarZ) < 7) {
      ball.vx = -ball.vx * PHYSICS.postRestitution;
      ball.vz = Math.abs(ball.vz) * 0.6 + 75;
      ball.x = crossedLeft ? PITCH.left + 4 : PITCH.right - 4;
      events.push({ type: 'post', intensity: 0.9 });
      return;
    }
  }

  // Goal detection (playing phase)
  if (state.phase === 'playing' && inMouthY && ball.z <= GOAL.crossbarZ) {
    if (ball.x + PHYSICS.ballRadius * 0.4 < PITCH.left) {
      triggerNetImpact(netRipples, 'left', ball.y, ball.z, clamp(groundSpeed / 580, 0.55, 1.35));
      events.push({ type: 'goal', scoringTeam: 'marina' });
      return;
    }
    if (ball.x - PHYSICS.ballRadius * 0.4 > PITCH.right) {
      triggerNetImpact(netRipples, 'right', ball.y, ball.z, clamp(groundSpeed / 580, 0.55, 1.35));
      events.push({ type: 'goal', scoringTeam: 'solaris' });
      return;
    }
  }

  // Net containment inside goal pockets
  if (ball.x < PITCH.left && prevY > GOAL.topY && prevY < GOAL.bottomY) {
    const minX = PITCH.left - GOAL.depth + PHYSICS.ballRadius;
    if (ball.x < minX) {
      ball.x = minX;
      ball.vx = Math.abs(ball.vx) * PHYSICS.netDamping;
      ball.vy *= 0.45;
      ball.vz *= 0.4;
      triggerNetImpact(netRipples, 'left', ball.y, ball.z, clamp(groundSpeed / 420, 0.45, 1.4));
      events.push({ type: 'net', intensity: 0.85 });
    }
    if (ball.y < GOAL.topY + PHYSICS.ballRadius) {
      ball.y = GOAL.topY + PHYSICS.ballRadius;
      ball.vy = Math.abs(ball.vy) * PHYSICS.netDamping;
    } else if (ball.y > GOAL.bottomY - PHYSICS.ballRadius) {
      ball.y = GOAL.bottomY - PHYSICS.ballRadius;
      ball.vy = -Math.abs(ball.vy) * PHYSICS.netDamping;
    }
    if (ball.z > GOAL.crossbarZ - 4) {
      ball.z = GOAL.crossbarZ - 4;
      ball.vz = -Math.abs(ball.vz) * 0.25;
    }
    return;
  }

  if (ball.x > PITCH.right && prevY > GOAL.topY && prevY < GOAL.bottomY) {
    const maxX = PITCH.right + GOAL.depth - PHYSICS.ballRadius;
    if (ball.x > maxX) {
      ball.x = maxX;
      ball.vx = -Math.abs(ball.vx) * PHYSICS.netDamping;
      ball.vy *= 0.45;
      ball.vz *= 0.4;
      triggerNetImpact(netRipples, 'right', ball.y, ball.z, clamp(groundSpeed / 420, 0.45, 1.4));
      events.push({ type: 'net', intensity: 0.85 });
    }
    if (ball.y < GOAL.topY + PHYSICS.ballRadius) {
      ball.y = GOAL.topY + PHYSICS.ballRadius;
      ball.vy = Math.abs(ball.vy) * PHYSICS.netDamping;
    } else if (ball.y > GOAL.bottomY - PHYSICS.ballRadius) {
      ball.y = GOAL.bottomY - PHYSICS.ballRadius;
      ball.vy = -Math.abs(ball.vy) * PHYSICS.netDamping;
    }
    if (ball.z > GOAL.crossbarZ - 4) {
      ball.z = GOAL.crossbarZ - 4;
      ball.vz = -Math.abs(ball.vz) * 0.25;
    }
    return;
  }

  // Out-of-bounds checks during open play
  if (state.phase === 'playing') {
    if (ball.y < PITCH.top - 4 || ball.y > PITCH.bottom + 4) {
      events.push({
        type: 'out',
        kind: 'throw_in',
        x: clamp(ball.x, PITCH.left + 32, PITCH.right - 32),
        y: ball.y < PITCH.top ? PITCH.top + 8 : PITCH.bottom - 8,
      });
      return;
    }
    if (ball.x < PITCH.left - 4 && (!inMouthY || ball.z > GOAL.crossbarZ)) {
      const corner = ball.lastTouchTeam === 'solaris';
      events.push({
        type: 'out',
        kind: corner ? 'corner' : 'goal_kick',
        side: 'left',
        x: corner ? PITCH.left + 12 : PITCH.left + 44,
        y: corner ? (ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12) : PITCH.centerY,
      });
      return;
    }
    if (ball.x > PITCH.right + 4 && (!inMouthY || ball.z > GOAL.crossbarZ)) {
      const corner = ball.lastTouchTeam === 'marina';
      events.push({
        type: 'out',
        kind: corner ? 'corner' : 'goal_kick',
        side: 'right',
        x: corner ? PITCH.right - 12 : PITCH.right - 44,
        y: corner ? (ball.y < PITCH.centerY ? PITCH.top + 12 : PITCH.bottom - 12) : PITCH.centerY,
      });
    }
  }
}

export function stepPlayerPhysics(player, steerX, steerY, sprinting, hasBall, isPressing, dt) {
  if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  if (player.kickAnim > 0) player.kickAnim = Math.max(0, player.kickAnim - dt * 4.5);
  if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);

  if (player.diveTimer > 0) {
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= Math.exp(-3.4 * dt);
    player.vy *= Math.exp(-3.4 * dt);
    clampPlayerToBounds(player);
    return;
  }

  if (player.tackleTimer > 0) {
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.vx *= Math.exp(-5.0 * dt);
    player.vy *= Math.exp(-5.0 * dt);
    clampPlayerToBounds(player);
    return;
  }

  const mag = hypot(steerX, steerY);
  const nx = mag > 0.01 ? steerX / mag : 0;
  const ny = mag > 0.01 ? steerY / mag : 0;
  const moving = mag > 0.08 && player.stunTimer <= 0;

  const canSprint = (sprinting || isPressing) && moving && player.stamina > 6;
  const staminaNorm = player.stamina / 100;
  const fatigueScale = PHYSICS.lowStaminaFloor + (1 - PHYSICS.lowStaminaFloor) * Math.pow(staminaNorm, 0.55);

  let maxSpeed = PHYSICS.baseSpeed * fatigueScale;
  if (player.role === 'GK') maxSpeed *= 0.88;
  if (canSprint) maxSpeed *= PHYSICS.sprintMultiplier;
  if (hasBall) maxSpeed *= PHYSICS.dribbleSpeedFactor;

  if (moving) {
    const desiredVx = nx * maxSpeed * Math.min(1, mag);
    const desiredVy = ny * maxSpeed * Math.min(1, mag);
    const blend = 1 - Math.exp(-10.5 * dt);
    player.vx += (desiredVx - player.vx) * blend;
    player.vy += (desiredVy - player.vy) * blend;

    const targetFacing = Math.atan2(ny, nx);
    let diff = targetFacing - player.facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.facing += diff * Math.min(1, dt * 15);
  } else {
    const damp = Math.exp(-PHYSICS.playerFriction * dt);
    player.vx *= damp;
    player.vy *= damp;
  }

  // Stamina drain vs recovery: rewards passing & moving over continuous sprinting
  if (canSprint) {
    const drain = isPressing ? PHYSICS.pressStaminaDrain : PHYSICS.staminaDrainPerSec;
    player.stamina = Math.max(0, player.stamina - drain * dt);
    player.sprinting = true;
  } else {
    const recover = moving ? PHYSICS.staminaRecoverJog : PHYSICS.staminaRecoverIdle;
    player.stamina = Math.min(100, player.stamina + recover * dt);
    player.sprinting = false;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const speed = hypot(player.vx, player.vy);
  if (speed > 12) {
    player.stridePhase += speed * dt * 0.055;
  }
  clampPlayerToBounds(player);
}

function clampPlayerToBounds(player) {
  const padX = player.role === 'GK' ? 6 : 16;
  player.x = clamp(player.x, PITCH.left - padX, PITCH.right + padX);
  player.y = clamp(player.y, PITCH.top - 12, PITCH.bottom + 12);
}

export function resolvePlayerCollisions(players) {
  const minDist = PHYSICS.playerRadius * 1.9;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.001 && dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const push = (minDist - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
