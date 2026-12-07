import {
  GOAL,
  KICKOFF_ANCHORS,
  MATCH_RULES,
  PHYSICS,
  PITCH,
  TEAMS,
} from './constants.js';
import {
  clamp,
  createNetRippleState,
  hypot,
  resolvePlayerCollisions,
  stepBallPhysics,
  stepNetRipple,
  stepPlayerPhysics,
  triggerNetImpact,
} from './physics.js';
import { createRng, randRange } from './rng.js';
import {
  findBestPassTarget,
  updateAiPlayer,
  updateGoalkeeper,
  updateTeamPress,
} from './tactics.js';

function createTeamStats() {
  return {
    score: 0,
    possessionSeconds: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    shots: 0,
    shotsOnTarget: 0,
    pressesWon: 0,
    tacklesWon: 0,
  };
}

function createPlayers() {
  const players = [];
  for (const teamId of ['solaris', 'marina']) {
    const team = TEAMS[teamId];
    for (const member of team.roster) {
      const anchor = KICKOFF_ANCHORS[member.role];
      const normX = team.attackDir === 1 ? anchor.x : 1 - anchor.x;
      players.push({
        id: `${teamId}_${member.role}_${member.number}`,
        team: teamId,
        role: member.role,
        number: member.number,
        name: member.name,
        hair: member.hair,
        skin: member.skin,
        x: PITCH.left + normX * PITCH.width,
        y: PITCH.top + anchor.y * PITCH.height,
        vx: 0,
        vy: 0,
        facing: team.attackDir === 1 ? 0 : Math.PI,
        stamina: 100,
        sprinting: false,
        stridePhase: (member.number * 0.9) % (Math.PI * 2),
        tackleTimer: 0,
        tackleCooldown: 0,
        diveTimer: 0,
        diveDirY: 0,
        kickAnim: 0,
        stunTimer: 0,
        aiDecisionTimer: 0.35 + (member.number % 3) * 0.14,
        aiHoldTimer: 0,
      });
    }
  }
  return players;
}

export function createMatchState(seed = 1) {
  const rng = createRng(seed);
  const players = createPlayers();
  const state = {
    seed,
    rng,
    phase: 'title', // title | kickoff | playing | goal | set_piece | fulltime
    phaseTimer: 0,
    matchClockReal: 0,
    crowdExcitement: 0.15,
    crowdTeam: 'solaris',
    goalBanner: null,
    setPieceInfo: null,
    kickoffTeam: 'solaris',
    possessionTeam: 'solaris',
    activePlayerId: 'solaris_ST_9',
    passPreview: null,
    shotCharge: { active: false, value: 0, playerId: null },
    pendingPass: null,
    teamPress: {
      solaris: { playerId: null, timer: 0, cooldown: 0 },
      marina: { playerId: null, timer: 0, cooldown: 0 },
    },
    stats: {
      solaris: createTeamStats(),
      marina: createTeamStats(),
    },
    players,
    ball: {
      x: PITCH.centerX,
      y: PITCH.centerY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      curve: 0,
      spinAngle: 0,
      ownerId: null,
      lastTouchTeam: 'solaris',
      lastTouchPlayerId: 'solaris_ST_9',
      kickLockTimer: 0,
      flightKind: 'loose', // dribble | loose | pass | loft | shot
      trail: [],
    },
    netRipples: createNetRippleState(),
    confetti: [],
    cameraShake: 0,
    ambientTime: 0,
    kickoffGraceTimer: 0,
    lastGoalScorer: null,
  };
  placeForKickoff(state, 'solaris');
  return state;
}

export function placeForKickoff(state, kickoffTeam) {
  state.kickoffTeam = kickoffTeam;
  state.ball.x = PITCH.centerX;
  state.ball.y = PITCH.centerY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.curve = 0;
  state.ball.trail = [];
  state.ball.ownerId = null;
  state.ball.flightKind = 'loose';
  state.ball.kickLockTimer = 0;
  state.pendingPass = null;
  state.shotCharge = { active: false, value: 0, playerId: null };
  state.teamPress.solaris.timer = 0;
  state.teamPress.solaris.playerId = null;
  state.teamPress.marina.timer = 0;
  state.teamPress.marina.playerId = null;

  for (const p of state.players) {
    const team = TEAMS[p.team];
    const anchor = KICKOFF_ANCHORS[p.role];
    let normX = team.attackDir === 1 ? anchor.x : 1 - anchor.x;
    let normY = anchor.y;
    if (p.role === 'ST' && p.team !== kickoffTeam) {
      normX = team.attackDir === 1 ? 0.38 : 0.62;
      normY = 0.44;
    }
    p.x = PITCH.left + normX * PITCH.width;
    p.y = PITCH.top + normY * PITCH.height;
    p.vx = 0;
    p.vy = 0;
    p.facing = team.attackDir === 1 ? 0 : Math.PI;
    p.tackleTimer = 0;
    p.diveTimer = 0;
    p.stunTimer = 0;
    p.stamina = Math.min(100, Math.max(p.stamina, 82));
  }

  const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'ST');
  if (taker) {
    taker.x = PITCH.centerX - TEAMS[kickoffTeam].attackDir * 16;
    taker.y = PITCH.centerY;
    state.ball.ownerId = taker.id;
    state.ball.lastTouchTeam = kickoffTeam;
    state.ball.lastTouchPlayerId = taker.id;
    state.possessionTeam = kickoffTeam;
  }
  state.activePlayerId = 'solaris_ST_9';
  state.kickoffGraceTimer = 1.35;
}

export function startMatch(state, events = []) {
  state.phase = 'kickoff';
  state.phaseTimer = MATCH_RULES.kickoffFreezeSeconds;
  state.goalBanner = null;
  state.setPieceInfo = null;
  placeForKickoff(state, 'solaris');
  events.push({ type: 'whistle', kind: 'kickoff' });
}

export function resetMatch(state, seed = state.seed + 1) {
  const fresh = createMatchState(seed);
  Object.assign(state, fresh);
  startMatch(state);
}

export function formatMatchClock(realSeconds) {
  const ratio = clamp(realSeconds / MATCH_RULES.realDurationSeconds, 0, 1);
  const totalMatchSec = Math.round(ratio * MATCH_RULES.displayTotalMinutes * 60);
  const mins = Math.floor(totalMatchSec / 60);
  const secs = totalMatchSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function spawnCelebrationConfetti(state, teamId, count = 88) {
  const team = TEAMS[teamId];
  const palette = [team.primary, team.secondary, '#ffffff', team.accent, '#ff9f1c'];
  for (let i = 0; i < count; i++) {
    const fromTop = i % 2 === 0;
    state.confetti.push({
      x: randRange(state.rng, PITCH.left - 30, PITCH.right + 30),
      y: fromTop ? randRange(state.rng, 32, 118) : randRange(state.rng, 612, 696),
      vx: randRange(state.rng, -68, 68),
      vy: fromTop ? randRange(state.rng, 36, 130) : randRange(state.rng, -135, -40),
      size: randRange(state.rng, 4, 8),
      rot: randRange(state.rng, 0, Math.PI * 2),
      vrot: randRange(state.rng, -9, 9),
      color: palette[i % palette.length],
      life: randRange(state.rng, 1.8, 3.6),
    });
  }
}

export function resolveGoal(state, scoringTeam, events = []) {
  if (state.phase === 'goal' || state.phase === 'fulltime') return;
  state.stats[scoringTeam].score += 1;
  state.phase = 'goal';
  state.phaseTimer = MATCH_RULES.goalCelebrationSeconds;
  state.crowdExcitement = 1.0;
  state.crowdTeam = scoringTeam;
  state.cameraShake = 0.42;
  state.shotCharge = { active: false, value: 0, playerId: null };

  const scorer =
    state.players.find((p) => p.id === state.ball.lastTouchPlayerId && p.team === scoringTeam) ||
    state.players.find((p) => p.team === scoringTeam && p.role === 'ST');

  state.lastGoalScorer = scorer ? `#${scorer.number} ${scorer.name.toUpperCase()}` : TEAMS[scoringTeam].name;
  state.goalBanner = {
    team: scoringTeam,
    teamName: TEAMS[scoringTeam].name,
    scorer: state.lastGoalScorer,
    minute: formatMatchClock(state.matchClockReal),
    age: 0,
  };
  spawnCelebrationConfetti(state, scoringTeam, 95);
  events.push({ type: 'whistle', kind: 'goal' });
  events.push({ type: 'crowd', kind: 'goal' });
}

export function finishMatch(state, events = []) {
  if (state.phase === 'fulltime') return;
  state.phase = 'fulltime';
  state.matchClockReal = MATCH_RULES.realDurationSeconds;
  state.phaseTimer = 0;
  state.shotCharge = { active: false, value: 0, playerId: null };
  state.goalBanner = null;
  state.setPieceInfo = null;
  const winner =
    state.stats.solaris.score > state.stats.marina.score
      ? 'solaris'
      : state.stats.marina.score > state.stats.solaris.score
        ? 'marina'
        : 'solaris';
  state.crowdTeam = winner;
  state.crowdExcitement = 0.85;
  spawnCelebrationConfetti(state, winner, 80);
  events.push({ type: 'whistle', kind: 'fulltime' });
  events.push({ type: 'crowd', kind: 'fulltime' });
}

export function triggerPass(state, passer, aimX, aimY, lofted = false, events = []) {
  if (!passer || state.ball.ownerId !== passer.id) return false;
  const best = findBestPassTarget(passer, aimX, aimY, state.players, lofted);
  let targetX;
  let targetY;
  let receiverId = null;

  if (best) {
    targetX = best.leadX;
    targetY = best.leadY;
    receiverId = best.target.id;
  } else {
    const dirX = hypot(aimX, aimY) > 0.15 ? aimX : Math.cos(passer.facing);
    const dirY = hypot(aimX, aimY) > 0.15 ? aimY : Math.sin(passer.facing);
    const d = hypot(dirX, dirY) || 1;
    targetX = passer.x + (dirX / d) * (lofted ? 270 : 210);
    targetY = passer.y + (dirY / d) * (lofted ? 270 : 210);
  }

  const dx = targetX - passer.x;
  const dy = targetY - passer.y;
  const dist = Math.max(40, hypot(dx, dy));
  const nx = dx / dist;
  const ny = dy / dist;

  const speed = lofted
    ? clamp(470 + dist * 0.62, 480, 740)
    : clamp(540 + dist * 0.72, 540, 760);

  state.ball.ownerId = null;
  state.ball.x = passer.x + nx * (PHYSICS.dribbleOffset + 3);
  state.ball.y = passer.y + ny * (PHYSICS.dribbleOffset + 3);
  state.ball.z = lofted ? 4 : 0;
  state.ball.vx = nx * speed;
  state.ball.vy = ny * speed;
  state.ball.vz = lofted ? clamp(210 + dist * 0.22, 215, 290) : 14;
  state.ball.curve = 0;
  state.ball.flightKind = lofted ? 'loft' : 'pass';
  state.ball.lastTouchTeam = passer.team;
  state.ball.lastTouchPlayerId = passer.id;
  state.ball.kickLockTimer = 0.13;
  passer.facing = Math.atan2(ny, nx);
  passer.kickAnim = 1;

  state.stats[passer.team].passesAttempted += 1;
  state.pendingPass = { team: passer.team, passerId: passer.id, receiverId };

  if (passer.team === 'solaris' && receiverId) {
    const rec = state.players.find((p) => p.id === receiverId);
    if (rec && rec.role !== 'GK') {
      state.activePlayerId = receiverId;
    }
  }
  events.push({ type: 'kick', power: lofted ? 0.7 : 0.48 });
  return true;
}

export function triggerThroughBall(state, passer, aimX, aimY, events = []) {
  return triggerPass(state, passer, aimX, aimY, true, events);
}

export function triggerRisingShot(state, shooter, powerNorm, aimYOverride = null, aimX = 0, aimY = 0, events = []) {
  if (!shooter || state.ball.ownerId !== shooter.id) return false;
  const team = TEAMS[shooter.team];
  const goalX = team.attackDir === 1 ? PITCH.right + 16 : PITCH.left - 16;

  let targetY = PITCH.centerY;
  if (aimYOverride !== null) {
    targetY = aimYOverride;
  } else if (Math.abs(aimY) > 0.15) {
    targetY = PITCH.centerY + clamp(aimY, -1, 1) * (GOAL.mouthHalfHeight - 16);
  } else {
    // Smartly favor the corner further from the opposing goalkeeper
    const oppGk = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
    targetY = oppGk && oppGk.y > PITCH.centerY ? GOAL.topY + 20 : GOAL.bottomY - 20;
  }

  const dx = goalX - shooter.x;
  const dy = targetY - shooter.y;
  const dist = Math.max(40, hypot(dx, dy));
  const nx = dx / dist;
  const ny = dy / dist;

  const pwr = clamp(powerNorm, 0.25, 1);
  const staminaBonus = 0.88 + 0.12 * (shooter.stamina / 100);
  const speed = (650 + pwr * 340) * staminaBonus;
  const riseVz = 148 + pwr * 158;

  state.ball.ownerId = null;
  state.ball.x = shooter.x + nx * (PHYSICS.dribbleOffset + 4);
  state.ball.y = shooter.y + ny * (PHYSICS.dribbleOffset + 4);
  state.ball.z = 5;
  state.ball.vx = nx * speed;
  state.ball.vy = ny * speed;
  state.ball.vz = riseVz;
  state.ball.curve = (targetY < PITCH.centerY ? -1 : 1) * (24 + pwr * 42) * team.attackDir;
  state.ball.flightKind = 'shot';
  state.ball.lastTouchTeam = shooter.team;
  state.ball.lastTouchPlayerId = shooter.id;
  state.ball.kickLockTimer = 0.16;
  shooter.facing = Math.atan2(ny, nx);
  shooter.kickAnim = 1;

  state.stats[shooter.team].shots += 1;
  if (targetY > GOAL.topY + 4 && targetY < GOAL.bottomY - 4) {
    state.stats[shooter.team].shotsOnTarget += 1;
  }
  state.pendingPass = null;
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.48 + pwr * 0.22);
  events.push({ type: 'kick', power: 0.72 + pwr * 0.28 });
  return true;
}

export function triggerTackle(state, player, events = []) {
  if (!player || player.tackleCooldown > 0 || player.tackleTimer > 0) return false;
  const carrier = state.players.find((p) => p.id === state.ball.ownerId);
  let dirX = Math.cos(player.facing);
  let dirY = Math.sin(player.facing);
  if (carrier && carrier.team !== player.team) {
    const dx = carrier.x - player.x;
    const dy = carrier.y - player.y;
    const d = hypot(dx, dy);
    if (d > 1 && d < 120) {
      dirX = dx / d;
      dirY = dy / d;
    }
  }
  player.tackleTimer = PHYSICS.tackleDuration;
  player.tackleCooldown = PHYSICS.tackleCooldown;
  player.vx = dirX * PHYSICS.tackleSpeed;
  player.vy = dirY * PHYSICS.tackleSpeed;
  player.facing = Math.atan2(dirY, dirX);
  player.stamina = Math.max(0, player.stamina - 8);

  if (carrier && carrier.team !== player.team) {
    const dist = hypot(carrier.x - player.x, carrier.y - player.y);
    if (dist < 42) {
      const wasPressing = state.teamPress[player.team].playerId === player.id && state.teamPress[player.team].timer > 0;
      state.ball.ownerId = player.id;
      state.ball.lastTouchTeam = player.team;
      state.ball.lastTouchPlayerId = player.id;
      state.possessionTeam = player.team;
      carrier.stunTimer = 0.42;
      state.stats[player.team].tacklesWon += 1;
      if (wasPressing) state.stats[player.team].pressesWon += 1;
      if (player.team === 'solaris' && player.role !== 'GK') {
        state.activePlayerId = player.id;
      }
      events.push({ type: 'kick', power: 0.35 });
      return true;
    }
  }
  return false;
}

export function triggerTeamPress(state, teamId = 'solaris') {
  const press = state.teamPress[teamId];
  if (press.cooldown > 0) return false;
  const carrier = state.players.find((p) => p.id === state.ball.ownerId);
  if (carrier && carrier.team === teamId) return false;

  const targetX = carrier ? carrier.x : state.ball.x;
  const targetY = carrier ? carrier.y : state.ball.y;

  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== teamId || p.role === 'GK') continue;
    if (teamId === 'solaris' && p.id === state.activePlayerId) continue;
    if (p.stamina < 16) continue;
    const d = hypot(p.x - targetX, p.y - targetY);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  if (!best) return false;
  press.playerId = best.id;
  press.timer = PHYSICS.pressDuration;
  press.cooldown = PHYSICS.pressCooldown;
  return true;
}

export function switchActivePlayer(state) {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== 'solaris' || p.role === 'GK') continue;
    const d = hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  if (best) state.activePlayerId = best.id;
  return best;
}

function handleBallPickup(state, events) {
  const { ball } = state;
  if (ball.ownerId || ball.kickLockTimer > 0 || ball.z > PHYSICS.controlMaxZ) return;

  for (const p of state.players) {
    if (p.stunTimer > 0 || p.role === 'GK') continue;
    const dist = hypot(p.x - ball.x, p.y - ball.y);
    if (dist < PHYSICS.controlDistance) {
      if (state.pendingPass && state.pendingPass.team === p.team && state.pendingPass.passerId !== p.id) {
        state.stats[p.team].passesCompleted += 1;
      } else if (state.pendingPass && state.pendingPass.team !== p.team) {
        if (state.teamPress[p.team].timer > 0) {
          state.stats[p.team].pressesWon += 1;
        }
      }
      state.pendingPass = null;
      ball.ownerId = p.id;
      ball.lastTouchTeam = p.team;
      ball.lastTouchPlayerId = p.id;
      ball.z = 0;
      ball.vz = 0;
      ball.curve = 0;
      state.possessionTeam = p.team;
      if (p.team === 'solaris') {
        state.activePlayerId = p.id;
      }
      events.push({ type: 'touch', intensity: 0.25 });
      return;
    }
  }
}

function setupSetPiece(state, outEvent, events) {
  const receivingTeam = state.ball.lastTouchTeam === 'solaris' ? 'marina' : 'solaris';
  state.phase = 'set_piece';
  state.phaseTimer = MATCH_RULES.setPieceHoldSeconds;
  state.ball.ownerId = null;
  state.ball.x = outEvent.x;
  state.ball.y = outEvent.y;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.trail = [];
  state.ball.flightKind = 'loose';

  const labelMap = {
    throw_in: 'THROW-IN',
    corner: 'CORNER KICK',
    goal_kick: 'GOAL KICK',
  };
  state.setPieceInfo = {
    kind: outEvent.kind,
    label: `${labelMap[outEvent.kind] || 'RESTART'} · ${TEAMS[receivingTeam].shortName}`,
    team: receivingTeam,
  };

  let taker;
  if (outEvent.kind === 'goal_kick') {
    taker = state.players.find((p) => p.team === receivingTeam && p.role === 'GK');
  } else {
    let best = null;
    let bestDist = Infinity;
    for (const p of state.players) {
      if (p.team !== receivingTeam || p.role === 'GK') continue;
      const d = hypot(p.x - outEvent.x, p.y - outEvent.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    taker = best;
  }

  if (taker) {
    taker.x = clamp(outEvent.x, PITCH.left + 12, PITCH.right - 12);
    taker.y = clamp(outEvent.y, PITCH.top + 12, PITCH.bottom - 12);
    taker.vx = 0;
    taker.vy = 0;
    state.ball.ownerId = taker.id;
    state.ball.lastTouchTeam = receivingTeam;
    state.ball.lastTouchPlayerId = taker.id;
    state.possessionTeam = receivingTeam;
    if (receivingTeam === 'solaris' && taker.role !== 'GK') {
      state.activePlayerId = taker.id;
    }
  }
  events.push({ type: 'whistle', kind: 'short' });
}

export function stepMatch(state, input, dt) {
  const events = [];
  state.ambientTime += dt;
  stepNetRipple(state.netRipples, dt);

  if (state.cameraShake > 0) {
    state.cameraShake = Math.max(0, state.cameraShake - dt * 1.4);
  }

  // Update confetti particles
  for (let i = state.confetti.length - 1; i >= 0; i--) {
    const c = state.confetti[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 45 * dt;
    c.vx *= Math.exp(-0.7 * dt);
    c.rot += c.vrot * dt;
    c.life -= dt;
    if (c.life <= 0) state.confetti.splice(i, 1);
  }

  // Relax crowd excitement outside celebrations
  const targetCrowd = state.phase === 'goal' ? 1.0 : state.phase === 'fulltime' ? 0.78 : 0.16;
  state.crowdExcitement += (targetCrowd - state.crowdExcitement) * Math.min(1, dt * 1.8);

  if (state.phase === 'title') {
    // Gentle idle animation on pitch behind title card
    for (const p of state.players) {
      p.stridePhase += dt * 1.1;
    }
    return events;
  }

  if (state.phase === 'fulltime') {
    for (const p of state.players) {
      p.vx *= Math.exp(-4 * dt);
      p.vy *= Math.exp(-4 * dt);
      p.stridePhase += dt * 1.5;
    }
    return events;
  }

  if (state.phase === 'kickoff' || state.phase === 'set_piece') {
    state.phaseTimer -= dt;
    const userKick =
      state.phase === 'set_piece' &&
      state.possessionTeam === 'solaris' &&
      (input.passTriggered || input.throughTriggered || input.shootPressed);
    if (state.phaseTimer <= 0 || userKick) {
      state.phase = 'playing';
      state.setPieceInfo = null;
      if (!userKick) return events;
    } else {
      return events;
    }
  }

  if (state.phase === 'goal') {
    if (state.goalBanner) state.goalBanner.age += dt;
    stepBallPhysics(state, dt, events);
    for (const p of state.players) {
      if (p.team === state.crowdTeam) {
        const cheerX = p.x < PITCH.centerX ? 0.4 : -0.4;
        stepPlayerPhysics(p, cheerX, -0.55, false, false, false, dt);
      } else {
        stepPlayerPhysics(p, 0, 0, false, false, false, dt);
      }
    }
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.goalBanner = null;
      const concedingTeam = state.crowdTeam === 'solaris' ? 'marina' : 'solaris';
      placeForKickoff(state, concedingTeam);
      state.phase = 'kickoff';
      state.phaseTimer = MATCH_RULES.kickoffFreezeSeconds;
      events.push({ type: 'whistle', kind: 'kickoff' });
    }
    return events;
  }

  // Playing phase
  state.matchClockReal = Math.min(MATCH_RULES.realDurationSeconds, state.matchClockReal + dt);
  if (state.possessionTeam) {
    state.stats[state.possessionTeam].possessionSeconds += dt;
  }
  if (state.matchClockReal >= MATCH_RULES.realDurationSeconds) {
    finishMatch(state, events);
    return events;
  }

  if (state.kickoffGraceTimer > 0) {
    state.kickoffGraceTimer = Math.max(0, state.kickoffGraceTimer - dt);
    if (
      Math.abs(input.moveX) > 0.1 ||
      Math.abs(input.moveY) > 0.1 ||
      input.passTriggered ||
      input.throughTriggered ||
      input.shootHeld
    ) {
      state.kickoffGraceTimer = 0;
    }
  }

  updateTeamPress(state, dt);

  // Trigger Marina tactical press occasionally when Solaris holds possession in midfield
  if (
    state.possessionTeam === 'solaris' &&
    state.teamPress.marina.cooldown <= 0 &&
    state.ball.x > PITCH.centerX - 180 &&
    state.rng() < 0.015
  ) {
    triggerTeamPress(state, 'marina');
  }

  // Handle user active player controls
  let active = state.players.find((p) => p.id === state.activePlayerId);
  if (!active || active.team !== 'solaris') {
    active = switchActivePlayer(state);
  }
  const activeHasBall = active && state.ball.ownerId === active.id;

  if (input.pressTriggered) {
    triggerTeamPress(state, 'solaris');
  }

  if (activeHasBall) {
    if (input.passTriggered) {
      triggerPass(state, active, input.aimX, input.aimY, false, events);
      state.shotCharge = { active: false, value: 0, playerId: null };
    } else if (input.throughTriggered) {
      triggerThroughBall(state, active, input.aimX, input.aimY, events);
      state.shotCharge = { active: false, value: 0, playerId: null };
    } else if (input.shootHeld) {
      state.shotCharge.active = true;
      state.shotCharge.playerId = active.id;
      state.shotCharge.value = clamp(state.shotCharge.value + dt / PHYSICS.shotChargeSeconds, 0, 1);
    } else if (input.shootReleased && state.shotCharge.active) {
      triggerRisingShot(
        state,
        active,
        Math.max(0.28, state.shotCharge.value),
        null,
        input.aimX,
        input.aimY,
        events,
      );
      state.shotCharge = { active: false, value: 0, playerId: null };
    }
  } else {
    state.shotCharge = { active: false, value: 0, playerId: null };
    if (input.passTriggered) {
      switchActivePlayer(state);
      active = state.players.find((p) => p.id === state.activePlayerId);
    } else if (input.shootPressed) {
      triggerTackle(state, active, events);
    }
  }

  // Step active player & AI teammates/opponents
  const aiActions = [];
  for (const p of state.players) {
    if (p.role === 'GK') {
      const gkAction = updateGoalkeeper(p, state, dt, events);
      if (gkAction && gkAction.action === 'pass') {
        triggerPass(state, p, gkAction.target.leadX - p.x, gkAction.target.leadY - p.y, false, events);
      }
      continue;
    }
    if (p.id === state.activePlayerId) {
      stepPlayerPhysics(p, input.moveX, input.moveY, input.sprint, state.ball.ownerId === p.id, false, dt);
    } else if (state.kickoffGraceTimer > 0 && p.team !== state.kickoffTeam) {
      stepPlayerPhysics(p, 0, 0, false, false, false, dt);
    } else {
      updateAiPlayer(p, state, dt, aiActions);
    }
  }

  for (const act of aiActions) {
    if (act.type === 'pass') {
      triggerPass(state, act.player, act.target.leadX - act.player.x, act.target.leadY - act.player.y, act.lofted, events);
    } else if (act.type === 'shoot') {
      triggerRisingShot(state, act.player, act.power, act.aimY, 0, 0, events);
    } else if (act.type === 'tackle') {
      triggerTackle(state, act.player, events);
    }
  }

  resolvePlayerCollisions(state.players);
  stepBallPhysics(state, dt, events);
  handleBallPickup(state, events);

  // Process goal or out-of-bounds events generated by ball physics
  for (const ev of events) {
    if (ev.type === 'goal') {
      resolveGoal(state, ev.scoringTeam, events);
      break;
    }
    if (ev.type === 'out') {
      setupSetPiece(state, ev, events);
      break;
    }
  }

  // Compute passing lane preview for active Solaris ball carrier
  const carrier = state.players.find((p) => p.id === state.ball.ownerId && p.team === 'solaris');
  if (carrier) {
    state.passPreview = findBestPassTarget(carrier, input.aimX, input.aimY, state.players, false);
  } else {
    state.passPreview = null;
  }

  return events;
}

function setPlayerPose(state, id, x, y, facing, stamina = 86, vx = 0, vy = 0, extra = {}) {
  const p = state.players.find((pl) => pl.id === id);
  if (!p) return null;
  p.x = x;
  p.y = y;
  p.facing = facing;
  p.stamina = stamina;
  p.vx = vx;
  p.vy = vy;
  Object.assign(p, extra);
  return p;
}

export function buildShowcaseScenario(shotName, seed = 7) {
  const state = createMatchState(seed);
  state.phase = 'playing';
  state.goalBanner = null;
  state.setPieceInfo = null;
  state.confetti = [];

  if (shotName === 'cover') {
    // Sunlit panoramic open play: full marked pitch, both goals, crisp 6v6 shape, passing lane
    state.matchClockReal = (38.2 / 90) * MATCH_RULES.realDurationSeconds;
    state.stats.solaris = { score: 1, possessionSeconds: 29, passesAttempted: 16, passesCompleted: 14, shots: 5, shotsOnTarget: 3, pressesWon: 4, tacklesWon: 3 };
    state.stats.marina = { score: 0, possessionSeconds: 22, passesAttempted: 13, passesCompleted: 10, shots: 3, shotsOnTarget: 1, pressesWon: 2, tacklesWon: 2 };
    state.possessionTeam = 'solaris';
    state.crowdExcitement = 0.28;

    setPlayerPose(state, 'solaris_GK_1', 152, 364, 0, 96);
    setPlayerPose(state, 'solaris_LCB_4', 368, 258, 0.12, 88, 52, 8);
    setPlayerPose(state, 'solaris_RCB_5', 384, 466, -0.1, 84, 46, -12);
    setPlayerPose(state, 'solaris_LM_8', 658, 204, 0.22, 78, 128, 14, { stridePhase: 1.4 });
    setPlayerPose(state, 'solaris_RM_10', 612, 396, -0.24, 82, 134, -22, { stridePhase: 2.3 });
    setPlayerPose(state, 'solaris_ST_9', 846, 312, 0.08, 72, 152, 12, { stridePhase: 3.8 });

    setPlayerPose(state, 'marina_GK_1', 1134, 358, Math.PI, 95);
    setPlayerPose(state, 'marina_LCB_3', 918, 286, 2.96, 82, -46, 10);
    setPlayerPose(state, 'marina_RCB_6', 906, 444, -2.92, 80, -40, -14);
    setPlayerPose(state, 'marina_LM_7', 718, 242, 2.75, 74, -82, 26);
    setPlayerPose(state, 'marina_RM_11', 694, 452, -2.55, 68, -96, -42);
    setPlayerPose(state, 'marina_ST_9', 494, 354, 0.1, 84, -24, 6);

    state.activePlayerId = 'solaris_RM_10';
    state.ball.ownerId = 'solaris_RM_10';
    state.ball.x = 630;
    state.ball.y = 392;
    state.ball.z = 0;
    state.ball.lastTouchTeam = 'solaris';
    state.ball.lastTouchPlayerId = 'solaris_RM_10';
    state.passPreview = findBestPassTarget(
      state.players.find((p) => p.id === 'solaris_RM_10'),
      0.92,
      -0.36,
      state.players,
      false,
    );
    return state;
  }

  if (shotName === 'buildup') {
    // Tactical passing & pressing move: crisp traveling pass with trail + active Marina press ring + overlapping run
    state.matchClockReal = (54.47 / 90) * MATCH_RULES.realDurationSeconds;
    state.stats.solaris = { score: 1, possessionSeconds: 41, passesAttempted: 24, passesCompleted: 21, shots: 7, shotsOnTarget: 4, pressesWon: 6, tacklesWon: 4 };
    state.stats.marina = { score: 1, possessionSeconds: 32, passesAttempted: 19, passesCompleted: 15, shots: 5, shotsOnTarget: 3, pressesWon: 4, tacklesWon: 3 };
    state.possessionTeam = 'solaris';
    state.crowdExcitement = 0.36;

    setPlayerPose(state, 'solaris_GK_1', 158, 364, 0, 97);
    setPlayerPose(state, 'solaris_LCB_4', 410, 268, 0.12, 91, 48, 4);
    setPlayerPose(state, 'solaris_RCB_5', 432, 476, -0.15, 86, 54, -8);
    setPlayerPose(state, 'solaris_LM_8', 544, 248, 0.36, 44, 96, 32, { kickAnim: 0.72, sprinting: true, stridePhase: 2.6 });
    setPlayerPose(state, 'solaris_RM_10', 816, 468, -0.18, 76, 178, -28, { stridePhase: 4.1 });
    setPlayerPose(state, 'solaris_ST_9', 822, 318, 0.06, 62, 165, 16, { stridePhase: 1.9 });

    setPlayerPose(state, 'marina_GK_1', 1136, 356, Math.PI, 95);
    setPlayerPose(state, 'marina_LCB_3', 936, 294, 2.95, 79, -45, 12);
    setPlayerPose(state, 'marina_RCB_6', 612, 276, 2.78, 38, -172, -48, { sprinting: true, stridePhase: 3.1 });
    setPlayerPose(state, 'marina_LM_7', 736, 212, 2.6, 68, -74, 34);
    setPlayerPose(state, 'marina_RM_11', 762, 434, -2.7, 72, -62, -18);
    setPlayerPose(state, 'marina_ST_9', 518, 388, 0.25, 81, -22, 14);

    // Show Solaris #8 Lucia having just pressed/released a crisp lead pass toward #9 Clara while Marina #6 presses & Solaris #10 overlaps
    state.activePlayerId = 'solaris_ST_9';
    state.teamPress.marina = { playerId: 'marina_RCB_6', timer: 2.4, cooldown: 3.1 };
    state.teamPress.solaris = { playerId: null, timer: 0, cooldown: 0 };
    state.overlapRun = {
      playerId: 'solaris_RM_10',
      targetX: 982,
      targetY: 452,
    };

    // Fire a genuine traveling ground/driven pass and simulate 0.26s of real physics for authentic trail
    state.ball.ownerId = 'solaris_LM_8';
    triggerPass(state, state.players.find((p) => p.id === 'solaris_LM_8'), 0.94, 0.24, false, []);
    state.activePlayerId = 'solaris_ST_9';
    for (let i = 0; i < 15; i++) {
      stepBallPhysics(state, MATCH_RULES.fixedDt, []);
    }
    return state;
  }

  if (shotName === 'goal') {
    // Dramatic rising shot arcing into upper-right corner crossing the goal line, diving keeper, rippling net, cheering crowd & confetti
    state.matchClockReal = (73.75 / 90) * MATCH_RULES.realDurationSeconds;
    state.stats.solaris = { score: 2, possessionSeconds: 56, passesAttempted: 33, passesCompleted: 29, shots: 10, shotsOnTarget: 7, pressesWon: 8, tacklesWon: 5 };
    state.stats.marina = { score: 1, possessionSeconds: 42, passesAttempted: 26, passesCompleted: 20, shots: 6, shotsOnTarget: 3, pressesWon: 5, tacklesWon: 4 };
    state.possessionTeam = 'solaris';

    setPlayerPose(state, 'solaris_GK_1', 166, 364, 0, 96);
    setPlayerPose(state, 'solaris_LCB_4', 524, 272, 0.08, 86, 48, 4);
    setPlayerPose(state, 'solaris_RCB_5', 540, 464, -0.1, 88, 42, -6);
    setPlayerPose(state, 'solaris_LM_8', 816, 224, 0.25, 68, 120, 20, { stridePhase: 2.1 });
    setPlayerPose(state, 'solaris_RM_10', 874, 468, -0.35, 74, 112, -32, { stridePhase: 3.4 });
    setPlayerPose(state, 'solaris_ST_9', 956, 372, -0.24, 54, 88, -24, { kickAnim: 0.95, stridePhase: 4.5 });

    setPlayerPose(state, 'marina_GK_1', 1146, 326, -1.2, 82, -16, -210, { diveTimer: 0.32, diveDirY: -1 });
    setPlayerPose(state, 'marina_LCB_3', 1022, 344, -0.4, 64, 42, -30);
    setPlayerPose(state, 'marina_RCB_6', 996, 434, -0.65, 61, 36, -42);
    setPlayerPose(state, 'marina_LM_7', 842, 266, 0.2, 72, 52, 12);
    setPlayerPose(state, 'marina_RM_11', 836, 456, -0.2, 70, 48, -16);
    setPlayerPose(state, 'marina_ST_9', 642, 358, 0, 84, 24, 0);

    // Fire a genuine rising top-corner strike from Solaris #9 Clara and step physics right until it slams into the upper-right net!
    state.activePlayerId = 'solaris_ST_9';
    state.ball.ownerId = 'solaris_ST_9';
    triggerRisingShot(state, state.players.find((p) => p.id === 'solaris_ST_9'), 0.88, GOAL.topY + 28, 0, 0, []);
    state.ball.vz = 198;
    state.ball.trail = [];
    for (let i = 0; i < 24; i++) {
      stepBallPhysics(state, MATCH_RULES.fixedDt, []);
      if (state.ball.x >= PITCH.right + 18) break;
    }
    triggerNetImpact(state.netRipples, 'right', state.ball.y, state.ball.z, 1.48);
    state.netRipples.right.phase = 1.25;

    state.phase = 'goal';
    state.phaseTimer = 2.2;
    state.crowdExcitement = 1.0;
    state.crowdTeam = 'solaris';
    state.goalBanner = {
      team: 'solaris',
      teamName: TEAMS.solaris.name,
      scorer: '#9 CLARA',
      minute: '73:45',
      age: 0.55,
    };
    spawnCelebrationConfetti(state, 'solaris', 105);
    for (let i = 0; i < 16; i++) {
      for (const c of state.confetti) {
        c.x += c.vx * MATCH_RULES.fixedDt;
        c.y += c.vy * MATCH_RULES.fixedDt;
        c.rot += c.vrot * MATCH_RULES.fixedDt;
      }
    }
    return state;
  }

  // Full-time showcase
  state.matchClockReal = MATCH_RULES.realDurationSeconds;
  state.stats.solaris = {
    score: 3,
    possessionSeconds: 69.6,
    passesAttempted: 44,
    passesCompleted: 38,
    shots: 13,
    shotsOnTarget: 9,
    pressesWon: 11,
    tacklesWon: 7,
  };
  state.stats.marina = {
    score: 1,
    possessionSeconds: 50.4,
    passesAttempted: 35,
    passesCompleted: 26,
    shots: 8,
    shotsOnTarget: 4,
    pressesWon: 6,
    tacklesWon: 5,
  };
  state.phase = 'fulltime';
  state.crowdTeam = 'solaris';
  state.crowdExcitement = 0.88;
  state.ball.ownerId = null;
  state.ball.x = PITCH.centerX;
  state.ball.y = PITCH.centerY;
  state.ball.z = 0;
  spawnCelebrationConfetti(state, 'solaris', 90);
  for (let i = 0; i < 14; i++) {
    for (const c of state.confetti) {
      c.x += c.vx * MATCH_RULES.fixedDt;
      c.y += c.vy * MATCH_RULES.fixedDt;
      c.rot += c.vrot * MATCH_RULES.fixedDt;
    }
  }
  return state;
}
