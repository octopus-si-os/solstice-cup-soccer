import { FORMATIONS, GOAL, PITCH, TEAMS } from './constants.js';
import { clamp, hypot, stepPlayerPhysics } from './physics.js';

export const getTeamFormation = (state, tid) => FORMATIONS[state.formations && state.formations[tid]] || FORMATIONS.balanced;

export function computeFormationTarget(p, state) {
  const dir = TEAMS[p.team].attackDir, f = getTeamFormation(state, p.team);
  const a = f.anchors[p.role] || { x: 0.5, y: 0.5 };
  const bx = clamp((state.ball.x - PITCH.left) / PITCH.width, 0, 1);
  const by = clamp((state.ball.y - PITCH.top) / PITCH.height, 0, 1);
  const hasBall = state.possessionTeam === p.team;
  const shiftX = (bx - 0.5) * (f.id === 'counter' && !hasBall ? 0.24 : 0.34);
  let nx = clamp((dir === 1 ? a.x : 1 - a.x) + shiftX + dir * (hasBall ? f.attackPush : f.defenseDrop), 0.08, 0.92);
  let ny = clamp(a.y + (by - 0.5) * 0.24, 0.1, 0.9);

  if (hasBall && p.id !== state.ball.ownerId) {
    const w = Math.sin(state.matchClockReal * 1.4 + p.number * 1.7);
    if (p.role === 'ST') {
      nx = clamp(nx + dir * (f.id === 'counter' ? 0.14 : 0.09), 0.14, 0.9);
      ny = clamp(0.5 + (by < 0.5 ? 0.16 : -0.16) + w * 0.06, 0.18, 0.82);
    } else if (p.role === 'LM' || p.role === 'RM') {
      nx = clamp(nx + dir * 0.1, 0.14, 0.88);
      ny = p.role === 'LM' ? clamp(0.16 + w * 0.04, 0.1, 0.34) : clamp(0.84 + w * 0.04, 0.66, 0.9);
    }
  }
  return { x: PITCH.left + nx * PITCH.width, y: PITCH.top + ny * PITCH.height };
}

export function findBestPassTarget(passer, aimX, aimY, players, lofted = false, giveAndGo = null) {
  const mag = hypot(aimX, aimY), dir = TEAMS[passer.team].attackDir;
  const dx0 = mag > 0.15 ? aimX / mag : Math.cos(passer.facing);
  const dy0 = mag > 0.15 ? aimY / mag : Math.sin(passer.facing);
  let best = null;
  for (const c of players) {
    if (c.team !== passer.team || c.id === passer.id) continue;
    const dx = c.x - passer.x, dy = c.y - passer.y, dist = hypot(dx, dy);
    if (dist < 38 || dist > (lofted ? 620 : 520)) continue;
    const align = (dx * dx0 + dy * dy0) / dist;
    const isOneTwo = giveAndGo && giveAndGo.timer > 0 && giveAndGo.playerId === c.id;
    if (align < (isOneTwo ? -0.35 : -0.15)) continue;

    let pen = 0;
    for (const o of players) {
      if (o.team === passer.team) continue;
      const t = clamp(((o.x - passer.x) * dx + (o.y - passer.y) * dy) / (dist * dist), 0.1, 0.92);
      const sep = hypot(o.x - (passer.x + dx * t), o.y - (passer.y + dy * t));
      if (sep < 34) pen += (34 - sep) * (lofted ? 0.012 : 0.04);
    }
    const score = align * 1.9 + (1 - Math.abs(dist - (lofted ? 270 : 195)) / 420) * 0.75 +
      (((c.x - passer.x) * dir) / 480) * 0.45 - pen + (c.role === 'GK' ? -0.55 : 0) + (isOneTwo ? 1.1 : 0);
    if (!best || score > best.score) {
      const ls = isOneTwo ? 0.44 : lofted ? 0.42 : 0.26;
      best = {
        target: c, score, dist,
        leadX: clamp(c.x + c.vx * ls + dir * (isOneTwo ? 48 : lofted ? 54 : 18), PITCH.left + 26, PITCH.right - 26),
        leadY: clamp(c.y + c.vy * ls, PITCH.top + 24, PITCH.bottom - 24),
      };
    }
  }
  return best;
}

export function updateTeamPress(state, dt) {
  for (const tid of ['solaris', 'marina']) {
    const pr = state.teamPress[tid];
    if (pr.cooldown > 0) pr.cooldown = Math.max(0, pr.cooldown - dt);
    if (pr.timer > 0) {
      pr.timer = Math.max(0, pr.timer - dt);
      const p = state.players.find((pl) => pl.id === pr.playerId);
      const c = state.players.find((pl) => pl.id === state.ball.ownerId);
      if (!p || p.stamina < 8 || state.possessionTeam === tid || (c && c.team === tid)) { pr.timer = 0; pr.playerId = null; }
    } else pr.playerId = null;
  }
}

export function updateGoalkeeper(gk, state, dt, events) {
  const isLeft = gk.team === 'solaris', goalX = isLeft ? PITCH.left : PITCH.right, outDir = isLeft ? 1 : -1;
  const { ball } = state, distX = Math.abs(ball.x - goalX);
  const approaching = isLeft ? ball.vx < -220 : ball.vx > 220;

  if (!ball.ownerId && approaching && distX < 340 && gk.diveTimer <= 0 && gk.tackleCooldown <= 0) {
    const ttl = distX / Math.max(120, Math.abs(ball.vx));
    if (ttl < 0.72) {
      const predY = ball.y + ball.vy * ttl * 0.92;
      if (predY > GOAL.topY - 26 && predY < GOAL.bottomY + 26) {
        const dy = clamp(predY, GOAL.topY + 12, GOAL.bottomY - 12) - gk.y;
        if (Math.abs(dy) > 14) {
          gk.diveTimer = 0.48; gk.tackleCooldown = 0.85; gk.diveDirY = Math.sign(dy);
          gk.vx = outDir * 32; gk.vy = gk.diveDirY * clamp(Math.abs(dy) * 3.1, 165, 290);
          gk.facing = Math.atan2(gk.vy, outDir * 40);
          events.push({ type: 'dive', playerId: gk.id });
        }
      }
    }
  }

  if (!ball.ownerId && ball.kickLockTimer <= 0 && ball.lastTouchTeam !== gk.team) {
    const dist = hypot(ball.x - gk.x, ball.y - gk.y);
    if (dist < (gk.diveTimer > 0 ? 31 : 22) && ball.z <= (gk.diveTimer > 0 ? 34 : 26)) {
      const spd = hypot(ball.vx, ball.vy);
      if (spd > 520) {
        ball.vx = outDir * (210 + spd * 0.25); ball.vy = (ball.y < PITCH.centerY ? -1 : 1) * (160 + state.rng() * 90);
        ball.vz = 95; ball.spin = 0; ball.lastTouchTeam = gk.team; ball.kickLockTimer = 0.22; ball.flightKind = 'pass';
        events.push({ type: 'kick', power: 0.55 });
      } else {
        ball.ownerId = gk.id; ball.lastTouchTeam = state.possessionTeam = gk.team; gk.aiHoldTimer = 0.45;
      }
    }
  }

  if (ball.ownerId === gk.id) {
    if ((gk.aiHoldTimer -= dt) <= 0) {
      const target = findBestPassTarget(gk, outDir, (state.rng() - 0.5) * 0.8, state.players, false);
      if (target) return { action: 'pass', target };
    }
    stepPlayerPhysics(gk, 0, 0, false, true, false, dt);
    return null;
  }

  const tx = goalX + outDir * (distX < 320 ? 34 : 52);
  const ty = PITCH.centerY + clamp((ball.y - PITCH.centerY) / (PITCH.height * 0.5), -1, 1) * (GOAL.mouthHalfHeight - 16);
  const dx = tx - gk.x, dy = ty - gk.y, d = hypot(dx, dy);
  stepPlayerPhysics(gk, d > 6 ? dx / d : 0, d > 6 ? dy / d : 0, d > 44, false, false, dt);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
  return null;
}

export function updateAiPlayer(p, state, dt, actions) {
  const { ball } = state, dir = TEAMS[p.team].attackDir, f = getTeamFormation(state, p.team);
  const isPresser = state.teamPress[p.team].playerId === p.id && state.teamPress[p.team].timer > 0;

  if (ball.ownerId === p.id) {
    p.aiDecisionTimer -= dt;
    const goalX = dir === 1 ? PITCH.right : PITCH.left, distG = hypot(goalX - p.x, PITCH.centerY - p.y);
    if (p.team === 'marina' && distG < 310 && p.aiDecisionTimer <= 0) {
      actions.push({ type: 'shoot', player: p, power: 0.62 + state.rng() * 0.28, aimY: state.rng() > 0.5 ? GOAL.topY + 18 : GOAL.bottomY - 18, finesse: distG > 190 && state.rng() > 0.45 });
      p.aiDecisionTimer = 0.6; return;
    }
    let nearOpp = 999;
    for (const o of state.players) if (o.team !== p.team) nearOpp = Math.min(nearOpp, hypot(o.x - p.x, o.y - p.y));
    if (p.team === 'marina' && (nearOpp < 72 || p.aiDecisionTimer <= 0)) {
      const loft = distG > 360 && state.rng() > 0.62;
      const choice = findBestPassTarget(p, dir, (state.rng() - 0.5) * 1.1, state.players, loft);
      if (choice && choice.score > 0.45) {
        actions.push({ type: 'pass', player: p, target: choice, lofted: loft });
        p.aiDecisionTimer = 0.55 + state.rng() * 0.5; return;
      }
      p.aiDecisionTimer = 0.35;
    }
    const ty = PITCH.centerY + (p.y < PITCH.centerY ? -78 : 78) * (distG > 320 ? 1 : 0.25);
    const dx = goalX - p.x, dy = ty - p.y, d = hypot(dx, dy) || 1;
    stepPlayerPhysics(p, dx / d, dy / d, nearOpp < 95 && p.stamina > 35, true, false, dt);
    return;
  }

  if (state.giveAndGo && state.giveAndGo.timer > 0 && state.giveAndGo.playerId === p.id) {
    const dx = state.giveAndGo.targetX - p.x, dy = state.giveAndGo.targetY - p.y, d = hypot(dx, dy);
    if (d > 14) stepPlayerPhysics(p, dx / d, dy / d, true, false, false, dt);
    else { stepPlayerPhysics(p, 0, 0, false, false, false, dt); p.facing = Math.atan2(ball.y - p.y, ball.x - p.x); }
    return;
  }

  if (isPresser) {
    const c = state.players.find((pl) => pl.id === ball.ownerId);
    const tx = c ? c.x + Math.cos(c.facing) * 14 : ball.x, ty = c ? c.y + Math.sin(c.facing) * 14 : ball.y;
    const dx = tx - p.x, dy = ty - p.y, d = hypot(dx, dy) || 1;
    stepPlayerPhysics(p, dx / d, dy / d, true, false, true, dt);
    if (c && d < 36 && p.tackleCooldown <= 0) actions.push({ type: 'tackle', player: p });
    return;
  }

  const closest = isClosestOutfielder(p, state.players, ball.x, ball.y), dBall = hypot(ball.x - p.x, ball.y - p.y);
  const chase = (p.team === 'marina' && closest && state.possessionTeam !== 'marina') ||
    (p.team === 'solaris' && !ball.ownerId && closest && p.id !== state.activePlayerId && dBall < f.pressRange) ||
    (p.team === 'solaris' && f.id === 'high_press' && state.possessionTeam === 'marina' && closest && p.id !== state.activePlayerId && dBall < 185);
  if (chase) {
    const dx = ball.x - p.x, dy = ball.y - p.y, d = hypot(dx, dy) || 1;
    stepPlayerPhysics(p, dx / d, dy / d, d > 70 && p.stamina > 30, false, false, dt);
    if (ball.ownerId && d < 34 && p.tackleCooldown <= 0 && p.team === 'marina' && state.rng() < 0.065) actions.push({ type: 'tackle', player: p });
    return;
  }

  const a = computeFormationTarget(p, state), dx = a.x - p.x, dy = a.y - p.y, d = hypot(dx, dy);
  if (d > 10) stepPlayerPhysics(p, dx / d, dy / d, d > 175 && p.stamina > 45, false, false, dt);
  else { stepPlayerPhysics(p, 0, 0, false, false, false, dt); p.facing = Math.atan2(ball.y - p.y, ball.x - p.x); }
}

export function isClosestOutfielder(player, players, x, y) {
  let bestId = null, bestD = Infinity;
  for (const p of players) {
    if (p.team !== player.team || p.role === 'GK') continue;
    const d = hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; bestId = p.id; }
  }
  return bestId === player.id;
}
