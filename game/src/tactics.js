import { FORMATION_ANCHORS, GOAL, PHYSICS, PITCH, TEAMS } from './constants.js';
import { clamp, hypot, stepPlayerPhysics } from './physics.js';

export function computeFormationTarget(player, state) {
  const team = TEAMS[player.team];
  const anchor = FORMATION_ANCHORS[player.role] || { x: 0.5, y: 0.5 };
  const attackDir = team.attackDir;
  const ballNormX = clamp((state.ball.x - PITCH.left) / PITCH.width, 0, 1);
  const ballNormY = clamp((state.ball.y - PITCH.top) / PITCH.height, 0, 1);
  const hasTeamBall = state.possessionTeam === player.team;

  const baseNormX = attackDir === 1 ? anchor.x : 1 - anchor.x;
  const baseNormY = anchor.y;

  // Dynamic tactical shift based on ball position and team possession
  const ballShiftX = (ballNormX - 0.5) * 0.34;
  const attackPushX = hasTeamBall ? attackDir * 0.11 : -attackDir * 0.06;
  let normX = clamp(baseNormX + ballShiftX + attackPushX, 0.08, 0.92);
  let normY = clamp(baseNormY + (ballNormY - 0.5) * 0.24, 0.10, 0.90);

  // Off-ball channel runs when team holds possession
  if (hasTeamBall && player.id !== state.ball.ownerId) {
    const wave = Math.sin(state.matchClockReal * 1.4 + player.number * 1.7);
    if (player.role === 'ST') {
      normX = clamp(normX + attackDir * 0.09, 0.14, 0.89);
      normY = clamp(0.5 + (ballNormY < 0.5 ? 0.16 : -0.16) + wave * 0.06, 0.18, 0.82);
    } else if (player.role === 'LM') {
      normX = clamp(normX + attackDir * 0.10, 0.14, 0.88);
      normY = clamp(0.16 + wave * 0.04, 0.10, 0.34);
    } else if (player.role === 'RM') {
      normX = clamp(normX + attackDir * 0.10, 0.14, 0.88);
      normY = clamp(0.84 + wave * 0.04, 0.66, 0.90);
    }
  }

  return {
    x: PITCH.left + normX * PITCH.width,
    y: PITCH.top + normY * PITCH.height,
  };
}

export function findBestPassTarget(passer, aimX, aimY, players, lofted = false) {
  const aimMag = hypot(aimX, aimY);
  const team = TEAMS[passer.team];
  const dirX = aimMag > 0.15 ? aimX / aimMag : Math.cos(passer.facing);
  const dirY = aimMag > 0.15 ? aimY / aimMag : Math.sin(passer.facing);

  let best = null;
  for (const candidate of players) {
    if (candidate.team !== passer.team || candidate.id === passer.id) continue;
    const dx = candidate.x - passer.x;
    const dy = candidate.y - passer.y;
    const dist = hypot(dx, dy);
    if (dist < 38 || dist > (lofted ? 620 : 520)) continue;

    const align = (dx * dirX + dy * dirY) / dist;
    if (align < -0.15) continue;

    // Evaluate defender congestion along the passing corridor
    let lanePenalty = 0;
    for (const opp of players) {
      if (opp.team === passer.team) continue;
      const t = clamp(((opp.x - passer.x) * dx + (opp.y - passer.y) * dy) / (dist * dist), 0.1, 0.92);
      const px = passer.x + dx * t;
      const py = passer.y + dy * t;
      const sep = hypot(opp.x - px, opp.y - py);
      if (sep < 34) lanePenalty += (34 - sep) * (lofted ? 0.012 : 0.04);
    }

    const forwardBonus = ((candidate.x - passer.x) * team.attackDir) / 480;
    const distScore = 1 - Math.abs(dist - (lofted ? 270 : 195)) / 420;
    const gkPenalty = candidate.role === 'GK' ? -0.55 : 0;
    const score = align * 1.9 + distScore * 0.75 + forwardBonus * 0.45 - lanePenalty + gkPenalty;

    if (!best || score > best.score) {
      const leadScale = lofted ? 0.42 : 0.26;
      const leadX = clamp(
        candidate.x + candidate.vx * leadScale + team.attackDir * (lofted ? 54 : 18),
        PITCH.left + 26,
        PITCH.right - 26,
      );
      const leadY = clamp(
        candidate.y + candidate.vy * leadScale,
        PITCH.top + 24,
        PITCH.bottom - 24,
      );
      best = { target: candidate, leadX, leadY, score, dist };
    }
  }
  return best;
}

export function updateTeamPress(state, dt) {
  for (const teamId of ['solaris', 'marina']) {
    const press = state.teamPress[teamId];
    if (press.cooldown > 0) press.cooldown = Math.max(0, press.cooldown - dt);
    if (press.timer > 0) {
      press.timer = Math.max(0, press.timer - dt);
      const presser = state.players.find((p) => p.id === press.playerId);
      const carrier = state.players.find((p) => p.id === state.ball.ownerId);
      if (!presser || presser.stamina < 8 || state.possessionTeam === teamId || (carrier && carrier.team === teamId)) {
        press.timer = 0;
        press.playerId = null;
      }
    } else {
      press.playerId = null;
    }
  }
}

export function updateGoalkeeper(gk, state, dt, events) {
  const isLeft = gk.team === 'solaris';
  const goalX = isLeft ? PITCH.left : PITCH.right;
  const outDir = isLeft ? 1 : -1;
  const { ball } = state;

  // Check if an incoming shot threatens the goal mouth
  const approaching = isLeft ? ball.vx < -220 : ball.vx > 220;
  const distToGoalX = Math.abs(ball.x - goalX);
  const canDive = !ball.ownerId && approaching && distToGoalX < 340 && gk.diveTimer <= 0 && gk.tackleCooldown <= 0;

  if (canDive) {
    const timeToLine = distToGoalX / Math.max(120, Math.abs(ball.vx));
    if (timeToLine < 0.72) {
      const predictedY = ball.y + ball.vy * timeToLine;
      if (predictedY > GOAL.topY - 26 && predictedY < GOAL.bottomY + 26) {
        const dy = clamp(predictedY, GOAL.topY + 12, GOAL.bottomY - 12) - gk.y;
        if (Math.abs(dy) > 14) {
          gk.diveTimer = 0.48;
          gk.tackleCooldown = 0.85;
          gk.diveDirY = Math.sign(dy);
          gk.vx = outDir * 32;
          gk.vy = gk.diveDirY * clamp(Math.abs(dy) * 3.1, 165, 290);
          gk.facing = Math.atan2(gk.vy, outDir * 40);
          events.push({ type: 'dive', playerId: gk.id });
        }
      }
    }
  }

  // Save/parry check when ball nears goalkeeper
  if (!ball.ownerId && ball.kickLockTimer <= 0) {
    const dist = hypot(ball.x - gk.x, ball.y - gk.y);
    const reach = gk.diveTimer > 0 ? 31 : 22;
    const maxReachZ = gk.diveTimer > 0 ? 34 : 26;
    if (dist < reach && ball.z <= maxReachZ && ball.lastTouchTeam !== gk.team) {
      const shotSpeed = hypot(ball.vx, ball.vy);
      if (shotSpeed > 520) {
        // Parry wide
        ball.vx = outDir * (210 + shotSpeed * 0.25);
        ball.vy = (ball.y < PITCH.centerY ? -1 : 1) * (160 + (state.rng() * 90));
        ball.vz = 95;
        ball.lastTouchTeam = gk.team;
        ball.kickLockTimer = 0.22;
        ball.flightKind = 'pass';
        events.push({ type: 'kick', power: 0.55 });
      } else {
        // Clean catch
        ball.ownerId = gk.id;
        ball.lastTouchTeam = gk.team;
        state.possessionTeam = gk.team;
        gk.aiHoldTimer = 0.45;
      }
    }
  }

  // If GK holds ball, quickly distribute to a free defender/midfielder
  if (ball.ownerId === gk.id) {
    gk.aiHoldTimer -= dt;
    if (gk.aiHoldTimer <= 0) {
      const target = findBestPassTarget(gk, outDir, (state.rng() - 0.5) * 0.8, state.players, false);
      if (target) {
        return { action: 'pass', target };
      }
    }
    stepPlayerPhysics(gk, 0, 0, false, true, false, dt);
    return null;
  }

  // Track angle along the 6-yard arc
  const targetX = goalX + outDir * (distToGoalX < 320 ? 34 : 52);
  const angleFactor = clamp((ball.y - PITCH.centerY) / (PITCH.height * 0.5), -1, 1);
  const targetY = PITCH.centerY + angleFactor * (GOAL.mouthHalfHeight - 16);

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const d = hypot(dx, dy);
  const steerX = d > 6 ? dx / d : 0;
  const steerY = d > 6 ? dy / d : 0;
  stepPlayerPhysics(gk, steerX, steerY, d > 44, false, false, dt);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
  return null;
}

export function updateAiPlayer(player, state, dt, actionsOut) {
  const { ball } = state;
  const team = TEAMS[player.team];
  const isOwner = ball.ownerId === player.id;
  const isPresser = state.teamPress[player.team].playerId === player.id && state.teamPress[player.team].timer > 0;

  if (isOwner) {
    player.aiDecisionTimer -= dt;
    const goalX = team.attackDir === 1 ? PITCH.right : PITCH.left;
    const distToGoal = hypot(goalX - player.x, PITCH.centerY - player.y);

    // Shoot if in good striking zone
    if (player.team === 'marina' && distToGoal < 305 && player.aiDecisionTimer <= 0) {
      const cornerY = state.rng() > 0.5 ? GOAL.topY + 18 : GOAL.bottomY - 18;
      actionsOut.push({
        type: 'shoot',
        player,
        power: 0.62 + state.rng() * 0.28,
        aimY: cornerY,
      });
      player.aiDecisionTimer = 0.6;
      return;
    }

    // Look for nearest opponent pressure
    let nearestOppDist = 999;
    for (const opp of state.players) {
      if (opp.team === player.team) continue;
      const d = hypot(opp.x - player.x, opp.y - player.y);
      if (d < nearestOppDist) nearestOppDist = d;
    }

    if (player.team === 'marina' && (nearestOppDist < 72 || player.aiDecisionTimer <= 0)) {
      const passChoice = findBestPassTarget(player, team.attackDir, (state.rng() - 0.5) * 1.1, state.players, distToGoal > 360 && state.rng() > 0.62);
      if (passChoice && passChoice.score > 0.45) {
        actionsOut.push({
          type: 'pass',
          player,
          target: passChoice,
          lofted: distToGoal > 360 && state.rng() > 0.62,
        });
        player.aiDecisionTimer = 0.55 + state.rng() * 0.5;
        return;
      }
      player.aiDecisionTimer = 0.35;
    }

    // Dribble toward open space ahead
    const targetY = PITCH.centerY + (player.y < PITCH.centerY ? -78 : 78) * (distToGoal > 320 ? 1 : 0.25);
    const dx = goalX - player.x;
    const dy = targetY - player.y;
    const d = hypot(dx, dy) || 1;
    stepPlayerPhysics(player, dx / d, dy / d, nearestOppDist < 95 && player.stamina > 35, true, false, dt);
    return;
  }

  // Active presser closes down opponent ball carrier
  if (isPresser) {
    const carrier = state.players.find((p) => p.id === ball.ownerId);
    const tx = carrier ? carrier.x + Math.cos(carrier.facing) * 14 : ball.x;
    const ty = carrier ? carrier.y + Math.sin(carrier.facing) * 14 : ball.y;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = hypot(dx, dy) || 1;
    stepPlayerPhysics(player, dx / d, dy / d, true, false, true, dt);
    if (carrier && d < 32 && player.tackleCooldown <= 0) {
      actionsOut.push({ type: 'tackle', player });
    }
    return;
  }

  // Decide if this AI outfielder should chase loose ball or defend carrier
  const isClosestOnTeam = isClosestOutfielder(player, state.players, ball.x, ball.y);
  const shouldChase =
    (player.team === 'marina' && isClosestOnTeam && state.possessionTeam !== 'marina') ||
    (player.team === 'solaris' && !ball.ownerId && isClosestOnTeam && player.id !== state.activePlayerId && hypot(ball.x - player.x, ball.y - player.y) < 120);

  if (shouldChase) {
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const d = hypot(dx, dy) || 1;
    stepPlayerPhysics(player, dx / d, dy / d, d > 70 && player.stamina > 30, false, false, dt);
    if (ball.ownerId && d < 30 && player.tackleCooldown <= 0 && player.team === 'marina' && state.rng() < 0.08) {
      actionsOut.push({ type: 'tackle', player });
    }
    return;
  }

  // Hold dynamic formation anchor
  const anchor = computeFormationTarget(player, state);
  const dx = anchor.x - player.x;
  const dy = anchor.y - player.y;
  const d = hypot(dx, dy);
  if (d > 10) {
    stepPlayerPhysics(player, dx / d, dy / d, d > 175 && player.stamina > 45, false, false, dt);
  } else {
    stepPlayerPhysics(player, 0, 0, false, false, false, dt);
    player.facing = Math.atan2(ball.y - player.y, ball.x - player.x);
  }
}

export function isClosestOutfielder(player, players, x, y) {
  let bestId = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== player.team || p.role === 'GK') continue;
    const d = hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      bestId = p.id;
    }
  }
  return bestId === player.id;
}
