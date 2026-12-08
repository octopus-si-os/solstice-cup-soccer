import { FORMATIONS, GOAL, KICKOFF_ANCHORS, MATCH_RULES, PHYSICS, PITCH, TEAMS } from './constants.js';
import {
  clamp, createNetRippleState, hypot, resolvePlayerCollisions,
  stepBallPhysics, stepNetRipple, stepPlayerPhysics, triggerNetImpact,
} from './physics.js';
import { createRng, randRange } from './rng.js';
import { buildShootoutShowcase, createShootoutState, stepShootout } from './shootout.js';
import { findBestPassTarget, getTeamFormation, updateAiPlayer, updateGoalkeeper, updateTeamPress } from './tactics.js';

const blankStats = () => ({
  score: 0, possessionSeconds: 0, passesAttempted: 0, passesCompleted: 0,
  shots: 0, shotsOnTarget: 0, pressesWon: 0, tacklesWon: 0, fouls: 0,
});
const blankCharge = () => ({ active: false, value: 0, playerId: null, finesse: false, curl: 0 });
const byId = (s, id) => s.players.find((p) => p.id === id);

function createPlayers() {
  const players = [];
  for (const tid of ['solaris', 'marina']) {
    const t = TEAMS[tid];
    for (const m of t.roster) {
      const a = KICKOFF_ANCHORS[m.role], nx = t.attackDir === 1 ? a.x : 1 - a.x;
      players.push({
        id: `${tid}_${m.role}_${m.number}`, team: tid, role: m.role, number: m.number,
        name: m.name, hair: m.hair, skin: m.skin,
        x: PITCH.left + nx * PITCH.width, y: PITCH.top + a.y * PITCH.height,
        vx: 0, vy: 0, facing: t.attackDir === 1 ? 0 : Math.PI,
        stamina: 100, sprinting: false, stridePhase: (m.number * 0.9) % (Math.PI * 2),
        tackleTimer: 0, slideRecoveryTimer: 0, tackleCooldown: 0,
        slideDirX: 1, slideDirY: 0, slideHitBall: false,
        diveTimer: 0, diveDirY: 0, kickAnim: 0, stunTimer: 0,
        aiDecisionTimer: 0.35 + (m.number % 3) * 0.14, aiHoldTimer: 0,
      });
    }
  }
  return players;
}

export function createMatchState(seed = 1) {
  const state = {
    seed, rng: createRng(seed), phase: 'title', phaseTimer: 0, matchClockReal: 0,
    crowdExcitement: 0.18, crowdTeam: 'solaris', goalBanner: null, setPieceInfo: null,
    kickoffTeam: 'solaris', possessionTeam: 'solaris', activePlayerId: 'solaris_ST_9',
    passPreview: null, shotCharge: blankCharge(), pendingPass: null, giveAndGo: null,
    freeKick: null, shootout: null, formations: { solaris: 'balanced', marina: 'balanced' },
    formationToast: null,
    teamPress: {
      solaris: { playerId: null, timer: 0, cooldown: 0 },
      marina: { playerId: null, timer: 0, cooldown: 0 },
    },
    stats: { solaris: blankStats(), marina: blankStats() },
    players: createPlayers(),
    ball: {
      x: PITCH.centerX, y: PITCH.centerY, z: 0, vx: 0, vy: 0, vz: 0,
      curve: 0, spin: 0, isFinesse: false, spinAngle: 0, ownerId: null,
      lastTouchTeam: 'solaris', lastTouchPlayerId: 'solaris_ST_9',
      kickLockTimer: 0, flightKind: 'loose', trail: [],
    },
    netRipples: createNetRippleState(), skidMarks: [], impacts: [], sparks: [], confetti: [],
    cameraShake: 0, ambientTime: 0, kickoffGraceTimer: 0, lastGoalScorer: null,
  };
  placeForKickoff(state, 'solaris');
  return state;
}

export function setTeamFormation(state, teamId, formationId) {
  if (!FORMATIONS[formationId]) return false;
  state.formations[teamId] = formationId;
  if (teamId === 'solaris') state.formationToast = { id: formationId, timer: 2.3 };
  return true;
}

export function placeForKickoff(state, kickoffTeam) {
  state.kickoffTeam = kickoffTeam;
  Object.assign(state.ball, {
    x: PITCH.centerX, y: PITCH.centerY, z: 0, vx: 0, vy: 0, vz: 0,
    curve: 0, spin: 0, isFinesse: false, trail: [], ownerId: null, flightKind: 'loose', kickLockTimer: 0,
  });
  state.pendingPass = state.giveAndGo = state.freeKick = null;
  state.shotCharge = blankCharge();
  for (const tid of ['solaris', 'marina']) { state.teamPress[tid].timer = 0; state.teamPress[tid].playerId = null; }

  for (const p of state.players) {
    const t = TEAMS[p.team], a = KICKOFF_ANCHORS[p.role];
    let nx = t.attackDir === 1 ? a.x : 1 - a.x, ny = a.y;
    if (p.role === 'ST' && p.team !== kickoffTeam) { nx = t.attackDir === 1 ? 0.38 : 0.62; ny = 0.44; }
    p.x = PITCH.left + nx * PITCH.width; p.y = PITCH.top + ny * PITCH.height;
    p.vx = p.vy = p.tackleTimer = p.slideRecoveryTimer = p.diveTimer = p.stunTimer = 0;
    p.facing = t.attackDir === 1 ? 0 : Math.PI;
    p.stamina = Math.min(100, Math.max(p.stamina, 82));
  }

  const taker = state.players.find((p) => p.team === kickoffTeam && p.role === 'ST');
  if (taker) {
    taker.x = PITCH.centerX - TEAMS[kickoffTeam].attackDir * 16; taker.y = PITCH.centerY;
    state.ball.ownerId = state.ball.lastTouchPlayerId = taker.id;
    state.ball.lastTouchTeam = state.possessionTeam = kickoffTeam;
  }
  state.activePlayerId = 'solaris_ST_9';
  state.kickoffGraceTimer = 1.35;
}

export function startMatch(state, events = []) {
  state.phase = 'kickoff'; state.phaseTimer = MATCH_RULES.kickoffFreezeSeconds;
  state.goalBanner = state.setPieceInfo = state.shootout = null;
  placeForKickoff(state, 'solaris');
  events.push({ type: 'whistle', kind: 'kickoff' });
}

export function startShootout(state, events = []) {
  state.phase = 'shootout'; state.goalBanner = state.setPieceInfo = state.freeKick = null;
  state.shootout = createShootoutState(state.seed + 17);
  events.push({ type: 'whistle', kind: 'kickoff' });
}

export function resetMatch(state, seed = state.seed + 1) {
  Object.assign(state, createMatchState(seed));
  startMatch(state);
}

export function formatMatchClock(realSeconds) {
  const totalSec = Math.round(clamp(realSeconds / MATCH_RULES.realDurationSeconds, 0, 1) * MATCH_RULES.displayTotalMinutes * 60);
  return `${String(Math.floor(totalSec / 60)).padStart(2, '0')}:${String(totalSec % 60).padStart(2, '0')}`;
}

export function spawnCelebrationConfetti(state, teamId, count = 88) {
  const t = TEAMS[teamId], pal = [t.primary, t.secondary, '#ffffff', t.accent, '#ff9f1c'];
  for (let i = 0; i < count; i++) {
    const top = i % 2 === 0;
    state.confetti.push({
      x: randRange(state.rng, PITCH.left - 30, PITCH.right + 30),
      y: top ? randRange(state.rng, 32, 118) : randRange(state.rng, 612, 696),
      vx: randRange(state.rng, -68, 68), vy: top ? randRange(state.rng, 36, 130) : randRange(state.rng, -135, -40),
      size: randRange(state.rng, 4, 8), rot: randRange(state.rng, 0, Math.PI * 2),
      vrot: randRange(state.rng, -9, 9), color: pal[i % pal.length], life: randRange(state.rng, 1.8, 3.6),
    });
  }
}

function spawnSparks(state, x, y, z, count = 14) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + randRange(state.rng, -0.2, 0.2), spd = randRange(state.rng, 70, 210);
    state.sparks.push({
      x, y: y - z * 0.86, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 45,
      life: randRange(state.rng, 0.28, 0.55), color: i % 2 ? '#fff8cc' : '#facc15',
    });
  }
}

export function resolveGoal(state, scoringTeam, events = []) {
  if (state.phase === 'goal' || state.phase === 'fulltime') return;
  state.stats[scoringTeam].score += 1;
  state.phase = 'goal'; state.phaseTimer = MATCH_RULES.goalCelebrationSeconds;
  state.crowdExcitement = 1.0; state.crowdTeam = scoringTeam; state.cameraShake = 0.42;
  state.shotCharge = blankCharge(); state.giveAndGo = state.freeKick = null;
  const sc = state.players.find((p) => p.id === state.ball.lastTouchPlayerId && p.team === scoringTeam) ||
    state.players.find((p) => p.team === scoringTeam && p.role === 'ST');
  state.lastGoalScorer = sc ? `#${sc.number} ${sc.name.toUpperCase()}` : TEAMS[scoringTeam].name;
  state.goalBanner = {
    team: scoringTeam, teamName: TEAMS[scoringTeam].name,
    scorer: state.lastGoalScorer, minute: formatMatchClock(state.matchClockReal), age: 0,
  };
  spawnCelebrationConfetti(state, scoringTeam, 95);
  events.push({ type: 'whistle', kind: 'goal' }, { type: 'crowd', kind: 'goal' });
}

export function finishMatch(state, events = [], allowShootoutOnDraw = true) {
  if (state.phase === 'fulltime') return;
  state.matchClockReal = MATCH_RULES.realDurationSeconds;
  state.shotCharge = blankCharge(); state.goalBanner = state.giveAndGo = state.freeKick = null;
  const sS = state.stats.solaris.score, mS = state.stats.marina.score;
  if (allowShootoutOnDraw && sS === mS) {
    state.phase = 'draw_to_shootout'; state.phaseTimer = 1.65;
    state.setPieceInfo = { kind: 'shootout', label: 'LEVEL AT 90:00 · PENALTY SHOOTOUT!', team: 'solaris' };
    events.push({ type: 'whistle', kind: 'fulltime' }, { type: 'crowd', kind: 'fulltime' });
    return;
  }
  state.phase = 'fulltime'; state.phaseTimer = 0; state.setPieceInfo = null;
  const winner = sS >= mS ? 'solaris' : 'marina';
  state.crowdTeam = winner; state.crowdExcitement = 0.85;
  spawnCelebrationConfetti(state, winner, 80);
  events.push({ type: 'whistle', kind: 'fulltime' }, { type: 'crowd', kind: 'fulltime' });
}

export function triggerPass(state, passer, aimX, aimY, lofted = false, events = [], giveAndGo = false) {
  if (!passer || state.ball.ownerId !== passer.id) return false;
  const best = findBestPassTarget(passer, aimX, aimY, state.players, lofted, state.giveAndGo);
  let tx, ty, recId = null;
  if (best) { tx = best.leadX; ty = best.leadY; recId = best.target.id; }
  else {
    const dx0 = hypot(aimX, aimY) > 0.15 ? aimX : Math.cos(passer.facing);
    const dy0 = hypot(aimX, aimY) > 0.15 ? aimY : Math.sin(passer.facing);
    const d0 = hypot(dx0, dy0) || 1;
    tx = passer.x + (dx0 / d0) * (lofted ? 270 : 210);
    ty = passer.y + (dy0 / d0) * (lofted ? 270 : 210);
  }
  const dx = tx - passer.x, dy = ty - passer.y, dist = Math.max(40, hypot(dx, dy));
  const nx = dx / dist, ny = dy / dist;
  const speed = lofted ? clamp(470 + dist * 0.62, 480, 740) : clamp(545 + dist * 0.72, 545, 770);

  Object.assign(state.ball, {
    ownerId: null, x: passer.x + nx * (PHYSICS.dribbleOffset + 3), y: passer.y + ny * (PHYSICS.dribbleOffset + 3),
    z: lofted ? 4 : 0, vx: nx * speed, vy: ny * speed, vz: lofted ? clamp(210 + dist * 0.22, 215, 290) : 14,
    curve: 0, spin: 0, isFinesse: false, flightKind: lofted ? 'loft' : 'pass',
    lastTouchTeam: passer.team, lastTouchPlayerId: passer.id, kickLockTimer: 0.13,
  });
  passer.facing = Math.atan2(ny, nx); passer.kickAnim = 1;
  state.stats[passer.team].passesAttempted += 1;
  state.pendingPass = { team: passer.team, passerId: passer.id, receiverId: recId };

  if (giveAndGo && recId) {
    const t = TEAMS[passer.team];
    state.giveAndGo = {
      team: passer.team, playerId: passer.id, partnerId: recId,
      targetX: clamp(passer.x + t.attackDir * 205, PITCH.left + 80, PITCH.right - 80),
      targetY: clamp(passer.y + (passer.y < PITCH.centerY ? -24 : 24), PITCH.top + 48, PITCH.bottom - 48),
      timer: 2.8,
    };
  } else if (state.giveAndGo && state.giveAndGo.playerId === recId) {
    state.giveAndGo.timer = Math.min(state.giveAndGo.timer, 0.75);
  }
  if (passer.team === 'solaris' && recId) {
    const rec = byId(state, recId);
    if (rec && rec.role !== 'GK') state.activePlayerId = recId;
  }
  events.push({ type: 'kick', power: lofted ? 0.7 : 0.48 });
  return true;
}

export const triggerThroughBall = (s, p, ax, ay, evs = []) => triggerPass(s, p, ax, ay, true, evs, false);

export function triggerRisingShot(state, shooter, powerNorm, aimYOverride = null, aimX = 0, aimY = 0, events = [], curlInput = 0, isFinesse = false) {
  if (!shooter || state.ball.ownerId !== shooter.id) return false;
  const t = TEAMS[shooter.team], goalX = t.attackDir === 1 ? PITCH.right + 16 : PITCH.left - 16;
  let targetY = PITCH.centerY;
  if (aimYOverride !== null) targetY = aimYOverride;
  else if (Math.abs(aimY) > 0.15) targetY = PITCH.centerY + clamp(aimY, -1, 1) * (GOAL.mouthHalfHeight - 16);
  else {
    const gk = state.players.find((p) => p.team !== shooter.team && p.role === 'GK');
    targetY = gk && gk.y > PITCH.centerY ? GOAL.topY + 20 : GOAL.bottomY - 20;
  }

  const pwr = clamp(powerNorm, 0.25, 1), autoDir = targetY < PITCH.centerY ? -1 : 1;
  const rawCurl = Math.abs(curlInput) > 0.12 ? clamp(curlInput, -1, 1) : isFinesse ? autoDir : autoDir * 0.35;
  const spin = rawCurl * (isFinesse ? 1.38 : 0.68) * (0.65 + pwr * 0.5) * t.attackDir;
  const dx = goalX - shooter.x, dy = (targetY - spin * 38 * t.attackDir) - shooter.y;
  const dist = Math.max(40, hypot(dx, dy)), nx = dx / dist, ny = dy / dist;
  const speed = ((isFinesse ? 615 : 655) + pwr * (isFinesse ? 295 : 340)) * (0.88 + 0.12 * (shooter.stamina / 100));

  Object.assign(state.ball, {
    ownerId: null, x: shooter.x + nx * (PHYSICS.dribbleOffset + 4), y: shooter.y + ny * (PHYSICS.dribbleOffset + 4),
    z: 5, vx: nx * speed, vy: ny * speed, vz: (isFinesse ? 165 : 148) + pwr * 155,
    curve: 0, spin, isFinesse: isFinesse || Math.abs(spin) > 0.55,
    flightKind: 'shot', lastTouchTeam: shooter.team, lastTouchPlayerId: shooter.id, kickLockTimer: 0.16,
  });
  shooter.facing = Math.atan2(ny, nx); shooter.kickAnim = 1;
  state.stats[shooter.team].shots += 1;
  if (targetY > GOAL.topY + 4 && targetY < GOAL.bottomY - 4) state.stats[shooter.team].shotsOnTarget += 1;
  state.pendingPass = null;
  state.crowdExcitement = Math.max(state.crowdExcitement, 0.48 + pwr * 0.22);
  events.push({ type: 'kick', power: 0.72 + pwr * 0.28 });
  return true;
}

export function triggerSlideTackle(state, player, aimX = 0, aimY = 0, events = []) {
  if (!player || player.tackleCooldown > 0 || player.tackleTimer > 0) return false;
  const carrier = byId(state, state.ball.ownerId);
  let dirX = hypot(aimX, aimY) > 0.15 ? aimX : Math.cos(player.facing);
  let dirY = hypot(aimX, aimY) > 0.15 ? aimY : Math.sin(player.facing);
  const mag = hypot(dirX, dirY) || 1;
  dirX /= mag; dirY /= mag;
  if (hypot(aimX, aimY) <= 0.15 && carrier && carrier.team !== player.team) {
    const dx = carrier.x - player.x, dy = carrier.y - player.y, d = hypot(dx, dy);
    if (d > 1 && d < 130) { dirX = dx / d; dirY = dy / d; }
  }
  Object.assign(player, {
    tackleTimer: PHYSICS.tackleDuration, tackleCooldown: PHYSICS.tackleCooldown,
    slideDirX: dirX, slideDirY: dirY, slideHitBall: false,
    vx: dirX * PHYSICS.tackleSpeed, vy: dirY * PHYSICS.tackleSpeed,
    facing: Math.atan2(dirY, dirX), stamina: Math.max(0, player.stamina - 9),
  });
  state.skidMarks.push({ x1: player.x, y1: player.y + 6, x2: player.x + dirX * 48, y2: player.y + 6 + dirY * 48, alpha: 0.72, age: 0 });
  if (state.skidMarks.length > 26) state.skidMarks.shift();
  events.push({ type: 'tackle', clean: true });
  return true;
}

export const triggerTackle = (s, p, evs = []) => triggerSlideTackle(s, p, 0, 0, evs);

export function setupDirectFreeKick(state, fouledTeam, foulX, foulY, events = []) {
  const dir = TEAMS[fouledTeam].attackDir, goalX = dir === 1 ? PITCH.right : PITCH.left;
  const fx = dir === 1
    ? clamp(foulX, PITCH.left + 140, PITCH.right - PITCH.penaltyWidth - 18)
    : clamp(foulX, PITCH.left + PITCH.penaltyWidth + 18, PITCH.right - 140);
  const fy = clamp(foulY, PITCH.top + 48, PITCH.bottom - 48);

  state.phase = 'free_kick'; state.phaseTimer = 0; state.giveAndGo = state.pendingPass = null;
  state.shotCharge = blankCharge();
  Object.assign(state.ball, { ownerId: null, x: fx, y: fy, z: 0, vx: 0, vy: 0, vz: 0, curve: 0, spin: 0, trail: [], flightKind: 'loose' });

  const taker = state.players.find((p) => p.team === fouledTeam && p.role === 'ST') ||
    state.players.find((p) => p.team === fouledTeam && p.role !== 'GK');
  const defTeam = fouledTeam === 'solaris' ? 'marina' : 'solaris';
  const wall = state.players.filter((p) => p.team === defTeam && p.role !== 'GK')
    .sort((a, b) => hypot(a.x - fx, a.y - fy) - hypot(b.x - fx, b.y - fy)).slice(0, 2);

  const gx = goalX - fx, gy = PITCH.centerY - fy, gd = Math.max(80, hypot(gx, gy));
  const ux = gx / gd, uy = gy / gd, px = -uy, py = ux, wallDist = Math.min(108, gd * 0.44);
  wall.forEach((wp, i) => {
    const off = i === 0 ? -15 : 15;
    wp.x = clamp(fx + ux * wallDist + px * off, PITCH.left + 32, PITCH.right - 32);
    wp.y = clamp(fy + uy * wallDist + py * off, PITCH.top + 28, PITCH.bottom - 28);
    wp.vx = wp.vy = wp.tackleTimer = wp.stunTimer = 0;
    wp.facing = Math.atan2(-uy, -ux);
  });
  if (taker) {
    taker.x = clamp(fx - ux * 32, PITCH.left + 20, PITCH.right - 20);
    taker.y = clamp(fy - uy * 32, PITCH.top + 20, PITCH.bottom - 20);
    taker.vx = taker.vy = taker.tackleTimer = taker.stunTimer = 0;
    taker.facing = Math.atan2(uy, ux);
    if (fouledTeam === 'solaris') state.activePlayerId = taker.id;
  }

  state.freeKick = {
    team: fouledTeam, takerId: taker ? taker.id : null, x: fx, y: fy,
    aimY: fy < PITCH.centerY ? GOAL.topY + 20 : GOAL.bottomY - 20,
    curl: fy < PITCH.centerY ? 0.85 : -0.85, power: 0, charging: false,
    runUpTimer: 0, runningUp: false, wallIds: wall.map((w) => w.id), aiTimer: 0.95,
  };
  state.setPieceInfo = { kind: 'free_kick', team: fouledTeam, label: `FOUL! DIRECT FREE KICK · ${TEAMS[fouledTeam].shortName}` };
  state.crowdExcitement = 0.55;
  events.push({ type: 'whistle', kind: 'foul' }, { type: 'crowd', kind: 'foul' });
}

function stepFreeKick(state, input, dt, events) {
  const fk = state.freeKick;
  if (!fk) { state.phase = 'playing'; return; }
  const taker = byId(state, fk.takerId), t = TEAMS[fk.team];
  const goalX = t.attackDir === 1 ? PITCH.right + 12 : PITCH.left - 12;

  if (fk.runningUp) {
    fk.runUpTimer += dt;
    if (taker) {
      const f = clamp(fk.runUpTimer / 0.22, 0, 1), ang = Math.atan2(fk.aimY - fk.y, goalX - fk.x);
      taker.x = fk.x - Math.cos(ang) * (32 * (1 - f) + 12);
      taker.y = fk.y - Math.sin(ang) * (32 * (1 - f) + 12);
      taker.facing = ang; taker.stridePhase += dt * 16;
    }
    if (fk.runUpTimer >= 0.22) {
      const pwr = clamp(fk.power || 0.76, 0.35, 1), spin = fk.curl * 1.48 * t.attackDir;
      const dx = goalX - fk.x, dy = (fk.aimY - spin * 46 * t.attackDir) - fk.y, d = Math.max(40, hypot(dx, dy));
      const spd = 610 + pwr * 290;
      Object.assign(state.ball, {
        ownerId: null, x: fk.x, y: fk.y, z: 6, vx: (dx / d) * spd, vy: (dy / d) * spd, vz: 195 + pwr * 120,
        spin, curve: 0, isFinesse: true, flightKind: 'shot',
        lastTouchTeam: fk.team, lastTouchPlayerId: fk.takerId, kickLockTimer: 0.18,
      });
      if (taker) taker.kickAnim = 1;
      state.stats[fk.team].shots += 1; state.stats[fk.team].shotsOnTarget += 1;
      state.freeKick = state.setPieceInfo = null; state.phase = 'playing';
      events.push({ type: 'kick', power: 0.88 });
    }
    return;
  }

  if (fk.team === 'solaris') {
    fk.aimY = clamp(fk.aimY + input.moveY * dt * 155, GOAL.topY - 12, GOAL.bottomY + 12);
    if (input.moveX < -0.2 || input.pressTriggered) fk.curl = clamp(fk.curl - dt * 2.1, -1.1, 1.1);
    if (input.moveX > 0.2 || input.throughTriggered) fk.curl = clamp(fk.curl + dt * 2.1, -1.1, 1.1);
    if (input.shootHeld || input.passHeld) { fk.charging = true; fk.power = clamp(fk.power + dt / 0.65, 0.25, 1); }
    else if (fk.charging || input.passTriggered || input.shootReleased) {
      fk.power = Math.max(0.55, fk.power || 0.76); fk.runningUp = true; fk.runUpTimer = 0;
    }
  } else if ((fk.aiTimer -= dt) <= 0) {
    fk.power = 0.74 + state.rng() * 0.2; fk.runningUp = true; fk.runUpTimer = 0;
  }
}

function evaluateSlideContacts(state, events) {
  const { ball, players } = state, carrier = byId(state, ball.ownerId);
  for (const p of players) {
    if (p.tackleTimer <= 0 || p.slideHitBall) continue;
    const distBall = hypot(ball.x - p.x, ball.y - p.y);
    const opp = carrier && carrier.team !== p.team ? carrier : null;
    const distOpp = opp ? hypot(opp.x - p.x, opp.y - p.y) : Infinity;

    if (distBall < 32 && distBall <= distOpp + 8 && (!opp || distBall < 27)) {
      p.slideHitBall = true;
      if (opp) {
        opp.stunTimer = 0.42; state.stats[p.team].tacklesWon += 1;
        if (state.teamPress[p.team].playerId === p.id && state.teamPress[p.team].timer > 0) state.stats[p.team].pressesWon += 1;
      }
      ball.ownerId = ball.lastTouchPlayerId = p.id; ball.lastTouchTeam = state.possessionTeam = p.team; ball.spin = 0;
      if (p.team === 'solaris' && p.role !== 'GK') state.activePlayerId = p.id;
      state.impacts.push({ x: ball.x, y: ball.y, r: 8, maxR: 34, life: 0.34, color: '#ffd86b' });
      state.cameraShake = Math.max(state.cameraShake, 0.18);
      events.push({ type: 'tackle', clean: true });
      continue;
    }

    if (opp && distOpp < 28 && distBall > distOpp + 5) {
      const behind = p.slideDirX * Math.cos(opp.facing) + p.slideDirY * Math.sin(opp.facing);
      if (behind > 0.18 || distBall > 34) {
        p.slideHitBall = true; state.stats[p.team].fouls += 1;
        state.impacts.push({ x: opp.x, y: opp.y, r: 10, maxR: 38, life: 0.42, color: '#ef4444' });
        state.cameraShake = 0.28;
        setupDirectFreeKick(state, opp.team, opp.x, opp.y, events);
        return true;
      }
    }
  }
  return false;
}

export function triggerTeamPress(state, teamId = 'solaris') {
  const press = state.teamPress[teamId];
  if (press.cooldown > 0) return false;
  const carrier = byId(state, state.ball.ownerId);
  if (carrier && carrier.team === teamId) return false;
  const tx = carrier ? carrier.x : state.ball.x, ty = carrier ? carrier.y : state.ball.y;
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== teamId || p.role === 'GK' || p.stamina < 16 || (teamId === 'solaris' && p.id === state.activePlayerId)) continue;
    const d = hypot(p.x - tx, p.y - ty);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best) return false;
  press.playerId = best.id; press.timer = PHYSICS.pressDuration; press.cooldown = PHYSICS.pressCooldown;
  return true;
}

export function switchActivePlayer(state) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 'solaris' || p.role === 'GK') continue;
    const d = hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) state.activePlayerId = best.id;
  return best;
}

function handleBallPickup(state, events) {
  const { ball } = state;
  if (ball.ownerId || ball.kickLockTimer > 0 || ball.z > PHYSICS.controlMaxZ) return;
  for (const p of state.players) {
    if (p.stunTimer > 0 || p.role === 'GK' || hypot(p.x - ball.x, p.y - ball.y) >= PHYSICS.controlDistance) continue;
    if (state.pendingPass) {
      if (state.pendingPass.team === p.team && state.pendingPass.passerId !== p.id) state.stats[p.team].passesCompleted += 1;
      else if (state.pendingPass.team !== p.team && state.teamPress[p.team].timer > 0) state.stats[p.team].pressesWon += 1;
    }
    state.pendingPass = null;
    Object.assign(ball, { ownerId: p.id, lastTouchTeam: p.team, lastTouchPlayerId: p.id, z: 0, vz: 0, curve: 0, spin: 0, isFinesse: false });
    state.possessionTeam = p.team;
    if (p.team === 'solaris') state.activePlayerId = p.id;
    events.push({ type: 'touch', intensity: 0.25 });
    return;
  }
}

function setupSetPiece(state, outEv, events) {
  const recTeam = state.ball.lastTouchTeam === 'solaris' ? 'marina' : 'solaris';
  state.phase = 'set_piece'; state.phaseTimer = MATCH_RULES.setPieceHoldSeconds; state.giveAndGo = null;
  Object.assign(state.ball, { ownerId: null, x: outEv.x, y: outEv.y, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, trail: [], flightKind: 'loose' });
  const labels = { throw_in: 'THROW-IN', corner: 'CORNER KICK', goal_kick: 'GOAL KICK' };
  state.setPieceInfo = { kind: outEv.kind, label: `${labels[outEv.kind] || 'RESTART'} · ${TEAMS[recTeam].shortName}`, team: recTeam };
  const taker = outEv.kind === 'goal_kick'
    ? state.players.find((p) => p.team === recTeam && p.role === 'GK')
    : state.players.filter((p) => p.team === recTeam && p.role !== 'GK')
      .sort((a, b) => hypot(a.x - outEv.x, a.y - outEv.y) - hypot(b.x - outEv.x, b.y - outEv.y))[0];
  if (taker) {
    taker.x = clamp(outEv.x, PITCH.left + 12, PITCH.right - 12); taker.y = clamp(outEv.y, PITCH.top + 12, PITCH.bottom - 12);
    taker.vx = taker.vy = 0;
    state.ball.ownerId = state.ball.lastTouchPlayerId = taker.id;
    state.ball.lastTouchTeam = state.possessionTeam = recTeam;
    if (recTeam === 'solaris' && taker.role !== 'GK') state.activePlayerId = taker.id;
  }
  events.push({ type: 'whistle', kind: 'short' });
}

export function stepMatch(state, input, dt) {
  const events = [];
  state.ambientTime += dt;
  stepNetRipple(state.netRipples, dt);
  if (state.cameraShake > 0) state.cameraShake = Math.max(0, state.cameraShake - dt * 1.4);
  if (state.formationToast && (state.formationToast.timer -= dt) <= 0) state.formationToast = null;
  if (input.formationKey) {
    const map = { '1': 'balanced', '2': 'high_press', '3': 'counter' };
    if (map[input.formationKey]) setTeamFormation(state, 'solaris', map[input.formationKey]);
  }

  for (let i = state.confetti.length - 1; i >= 0; i--) {
    const c = state.confetti[i];
    c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 45 * dt; c.vx *= Math.exp(-0.7 * dt); c.rot += c.vrot * dt;
    if ((c.life -= dt) <= 0) state.confetti.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const sp = state.sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 260 * dt;
    if ((sp.life -= dt) <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.impacts.length - 1; i >= 0; i--) {
    const im = state.impacts[i]; im.r += (im.maxR - im.r) * Math.min(1, dt * 14);
    if ((im.life -= dt) <= 0) state.impacts.splice(i, 1);
  }
  for (let i = state.skidMarks.length - 1; i >= 0; i--) {
    if ((state.skidMarks[i].age += dt) > 24) state.skidMarks.splice(i, 1);
  }

  if (state.phase === 'shootout') { stepShootout(state, input, dt, events); return events; }
  const targetCrowd = state.phase === 'goal' ? 1.0 : state.phase === 'fulltime' ? 0.78 : 0.16;
  state.crowdExcitement += (targetCrowd - state.crowdExcitement) * Math.min(1, dt * 1.8);

  if (state.phase === 'title') { for (const p of state.players) p.stridePhase += dt * 1.3; return events; }
  if (state.phase === 'fulltime') {
    for (const p of state.players) { p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); p.stridePhase += dt * 1.5; }
    return events;
  }
  if (state.phase === 'draw_to_shootout') {
    if ((state.phaseTimer -= dt) <= 0) startShootout(state, events);
    return events;
  }
  if (state.phase === 'free_kick') { stepFreeKick(state, input, dt, events); return events; }
  if (state.phase === 'kickoff' || state.phase === 'set_piece') {
    state.phaseTimer -= dt;
    const uKick = state.phase === 'set_piece' && state.possessionTeam === 'solaris' && (input.passTriggered || input.throughTriggered || input.shootPressed);
    if (state.phaseTimer <= 0 || uKick) { state.phase = 'playing'; state.setPieceInfo = null; if (!uKick) return events; }
    else return events;
  }
  if (state.phase === 'goal') {
    if (state.goalBanner) state.goalBanner.age += dt;
    stepBallPhysics(state, dt, events);
    for (const p of state.players) {
      stepPlayerPhysics(p, p.team === state.crowdTeam ? (p.x < PITCH.centerX ? 0.4 : -0.4) : 0, p.team === state.crowdTeam ? -0.55 : 0, false, false, false, dt);
    }
    if ((state.phaseTimer -= dt) <= 0) {
      state.goalBanner = null; placeForKickoff(state, state.crowdTeam === 'solaris' ? 'marina' : 'solaris');
      state.phase = 'kickoff'; state.phaseTimer = MATCH_RULES.kickoffFreezeSeconds;
      events.push({ type: 'whistle', kind: 'kickoff' });
    }
    return events;
  }

  state.matchClockReal = Math.min(MATCH_RULES.realDurationSeconds, state.matchClockReal + dt);
  if (state.possessionTeam) state.stats[state.possessionTeam].possessionSeconds += dt;
  if (state.matchClockReal >= MATCH_RULES.realDurationSeconds) { finishMatch(state, events, true); return events; }
  if (state.giveAndGo && ((state.giveAndGo.timer -= dt) <= 0 || state.possessionTeam !== state.giveAndGo.team)) state.giveAndGo = null;
  if (state.kickoffGraceTimer > 0) {
    state.kickoffGraceTimer = Math.max(0, state.kickoffGraceTimer - dt);
    if (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 || input.passTriggered || input.throughTriggered || input.shootHeld) state.kickoffGraceTimer = 0;
  }

  updateTeamPress(state, dt);
  if (state.matchClockReal > 70) {
    const diff = state.stats.marina.score - state.stats.solaris.score;
    state.formations.marina = diff < 0 ? 'high_press' : diff > 0 ? 'counter' : 'balanced';
  }
  const mForm = getTeamFormation(state, 'marina');
  if (state.possessionTeam === 'solaris' && state.teamPress.marina.cooldown <= 0 && state.ball.x > PITCH.centerX - 180 && state.rng() < mForm.pressFreq) {
    triggerTeamPress(state, 'marina');
  }

  let active = byId(state, state.activePlayerId);
  if (!active || active.team !== 'solaris') active = switchActivePlayer(state);
  if (active && state.ball.ownerId === active.id) {
    if (input.pressTriggered || (input.passTriggered && input.sprint)) {
      triggerPass(state, active, input.aimX, input.aimY, false, events, true); state.shotCharge = blankCharge();
    } else if (input.passTriggered) {
      triggerPass(state, active, input.aimX, input.aimY, false, events, false); state.shotCharge = blankCharge();
    } else if (input.throughTriggered && !input.shootHeld) {
      triggerThroughBall(state, active, input.aimX, input.aimY, events); state.shotCharge = blankCharge();
    } else if (input.shootHeld) {
      state.shotCharge.active = true; state.shotCharge.playerId = active.id;
      state.shotCharge.value = clamp(state.shotCharge.value + dt / PHYSICS.shotChargeSeconds, 0, 1);
      state.shotCharge.finesse = input.finesseHeld || Math.abs(input.moveY) > 0.35;
      state.shotCharge.curl = input.moveY !== 0 ? input.moveY : (input.finesseHeld ? (active.y > PITCH.centerY ? -1 : 1) : 0);
    } else if (input.shootReleased && state.shotCharge.active) {
      triggerRisingShot(state, active, Math.max(0.28, state.shotCharge.value), null, input.aimX, input.aimY, events, state.shotCharge.curl, state.shotCharge.finesse);
      state.shotCharge = blankCharge();
    }
  } else {
    state.shotCharge = blankCharge();
    if (input.pressTriggered) triggerTeamPress(state, 'solaris');
    if (input.slideTriggered || input.shootPressed) triggerSlideTackle(state, active, input.moveX, input.moveY, events);
    else if (input.switchTriggered) { switchActivePlayer(state); active = byId(state, state.activePlayerId); }
  }

  const aiActions = [];
  for (const p of state.players) {
    if (p.role === 'GK') {
      const gk = updateGoalkeeper(p, state, dt, events);
      if (gk && gk.action === 'pass') triggerPass(state, p, gk.target.leadX - p.x, gk.target.leadY - p.y, false, events, false);
    } else if (p.id === state.activePlayerId) {
      stepPlayerPhysics(p, input.moveX, input.moveY, input.sprint, state.ball.ownerId === p.id, false, dt);
    } else if (state.kickoffGraceTimer > 0 && p.team !== state.kickoffTeam) {
      stepPlayerPhysics(p, 0, 0, false, false, false, dt);
    } else updateAiPlayer(p, state, dt, aiActions);
  }
  for (const a of aiActions) {
    if (a.type === 'pass') triggerPass(state, a.player, a.target.leadX - a.player.x, a.target.leadY - a.player.y, a.lofted, events, false);
    else if (a.type === 'shoot') triggerRisingShot(state, a.player, a.power, a.aimY, 0, 0, events, 0, a.finesse);
    else if (a.type === 'tackle') triggerSlideTackle(state, a.player, 0, 0, events);
  }

  resolvePlayerCollisions(state.players);
  if (evaluateSlideContacts(state, events)) return events;
  stepBallPhysics(state, dt, events);
  handleBallPickup(state, events);

  for (const ev of events) {
    if (ev.type === 'post' && ev.x !== undefined) { spawnSparks(state, ev.x, ev.y, ev.z || 24, 14); state.cameraShake = Math.max(state.cameraShake, 0.28); }
    else if (ev.type === 'goal') { resolveGoal(state, ev.scoringTeam, events); break; }
    else if (ev.type === 'out') { setupSetPiece(state, ev, events); break; }
  }
  const carrier = state.players.find((p) => p.id === state.ball.ownerId && p.team === 'solaris');
  state.passPreview = carrier ? findBestPassTarget(carrier, input.aimX, input.aimY, state.players, false, state.giveAndGo) : null;
  return events;
}

function applyPoses(state, rows) {
  for (const [id, x, y, facing, stamina = 86, vx = 0, vy = 0, extra = {}] of rows) {
    const p = byId(state, id);
    if (p) Object.assign(p, { x, y, facing, stamina, vx, vy }, extra);
  }
}

export function buildShowcaseScenario(shotName, seed = 7) {
  const state = createMatchState(seed);
  state.goalBanner = state.setPieceInfo = null; state.confetti = [];
  if (shotName === 'shootout') return buildShootoutShowcase(state, seed);

  if (shotName === 'cover') {
    state.phase = 'title'; state.matchClockReal = (38.2 / 90) * MATCH_RULES.realDurationSeconds;
    state.stats.solaris.score = 1; state.possessionTeam = 'solaris'; state.crowdExcitement = 0.34;
    applyPoses(state, [
      ['solaris_GK_1', 152, 364, 0, 96], ['solaris_LCB_4', 240, 224, 0.12, 88, 52, 8],
      ['solaris_RCB_5', 252, 502, -0.1, 84, 46, -12], ['solaris_LM_8', 658, 162, 0.22, 78, 128, 14, { stridePhase: 1.4 }],
      ['solaris_RM_10', 220, 396, -0.18, 82, 134, -22, { stridePhase: 2.3 }], ['solaris_ST_9', 1020, 260, 0.08, 72, 152, 12, { stridePhase: 3.8 }],
      ['marina_GK_1', 1138, 358, Math.PI, 95], ['marina_LCB_3', 1044, 210, 2.96, 82, -46, 10],
      ['marina_RCB_6', 1036, 488, -2.92, 80, -40, -14], ['marina_LM_7', 748, 156, 2.75, 74, -82, 26],
      ['marina_RM_11', 966, 548, -2.55, 68, -96, -42], ['marina_ST_9', 362, 546, 0.1, 84, -24, 6],
    ]);
    state.activePlayerId = state.ball.ownerId = 'solaris_ST_9'; state.ball.x = 1038; state.ball.y = 262;
    return state;
  }

  state.phase = 'playing';
  if (shotName === 'buildup') {
    state.matchClockReal = (54.47 / 90) * MATCH_RULES.realDurationSeconds;
    state.formations.solaris = 'high_press'; state.formationToast = { id: 'high_press', timer: 1.8 };
    state.stats.solaris.score = 1; state.stats.marina.score = 1;
    state.possessionTeam = 'solaris'; state.crowdExcitement = 0.36;
    applyPoses(state, [
      ['solaris_GK_1', 158, 364, 0, 97], ['solaris_LCB_4', 402, 294, 0.12, 91, 48, 4],
      ['solaris_RCB_5', 448, 484, -0.15, 86, 54, -8], ['solaris_LM_8', 586, 224, 0.08, 66, 215, 14, { kickAnim: 0.55, sprinting: true, stridePhase: 2.6 }],
      ['solaris_RM_10', 816, 466, -0.18, 76, 178, -28, { stridePhase: 4.1 }], ['solaris_ST_9', 798, 344, -0.24, 72, 92, -16, { stridePhase: 1.9 }],
      ['marina_GK_1', 1136, 356, Math.PI, 95], ['marina_LCB_3', 936, 286, 2.95, 79, -45, 12],
      ['marina_RCB_6', 636, 294, 2.78, 46, -158, -42, { sprinting: true, stridePhase: 3.1 }], ['marina_LM_7', 748, 210, 2.6, 68, -74, 34],
      ['marina_RM_11', 766, 444, -2.7, 72, -62, -18], ['marina_ST_9', 514, 412, 0.25, 81, -22, 14],
    ]);
    state.skidMarks.push({ x1: 486, y1: 368, x2: 534, y2: 350, alpha: 0.62, age: 4 });
    state.teamPress.marina = { playerId: 'marina_RCB_6', timer: 2.2, cooldown: 3.1 };
    state.ball.ownerId = 'solaris_LM_8';
    triggerPass(state, byId(state, 'solaris_LM_8'), 0.86, 0.5, false, [], true);
    state.giveAndGo = { team: 'solaris', playerId: 'solaris_LM_8', partnerId: 'solaris_ST_9', targetX: 874, targetY: 204, timer: 2.1 };
    state.activePlayerId = 'solaris_ST_9';
    for (let i = 0; i < 13; i++) stepBallPhysics(state, MATCH_RULES.fixedDt, []);
    return state;
  }

  state.matchClockReal = (73.75 / 90) * MATCH_RULES.realDurationSeconds;
  state.stats.solaris.score = 2; state.stats.marina.score = 1; state.possessionTeam = 'solaris';
  applyPoses(state, [
    ['solaris_GK_1', 166, 364, 0, 96], ['solaris_LCB_4', 524, 272, 0.08, 86, 48, 4],
    ['solaris_RCB_5', 540, 464, -0.1, 88, 42, -6], ['solaris_LM_8', 804, 222, 0.25, 68, 120, 20, { stridePhase: 2.1 }],
    ['solaris_RM_10', 874, 468, -0.35, 74, 112, -32, { stridePhase: 3.4 }], ['solaris_ST_9', 906, 408, -0.34, 54, 88, -24, { kickAnim: 0.95, stridePhase: 4.5 }],
    ['marina_GK_1', 1146, 326, -1.2, 82, -16, -210, { diveTimer: 0.32, diveDirY: -1 }], ['marina_LCB_3', 1012, 354, -0.4, 64, 42, -30],
    ['marina_RCB_6', 984, 444, -0.65, 61, 36, -42], ['marina_LM_7', 842, 266, 0.2, 72, 52, 12],
    ['marina_RM_11', 836, 456, -0.2, 70, 48, -16], ['marina_ST_9', 642, 358, 0, 84, 24, 0],
  ]);
  state.activePlayerId = state.ball.ownerId = 'solaris_ST_9';
  triggerRisingShot(state, byId(state, 'solaris_ST_9'), 0.88, GOAL.topY + 24, 0, 0, [], -1.0, true);
  state.ball.vz = 192; state.ball.spin = -1.65; state.ball.trail = [];
  for (let i = 0; i < 28; i++) {
    stepBallPhysics(state, MATCH_RULES.fixedDt, []);
    if (state.ball.x >= PITCH.right + 20) break;
  }
  triggerNetImpact(state.netRipples, 'right', state.ball.y, state.ball.z, 1.52);
  state.netRipples.right.phase = 1.2; state.netRipples.right.waves[0].phase = 1.2;
  spawnSparks(state, PITCH.right, GOAL.topY + 4, GOAL.crossbarZ, 8);
  state.phase = 'goal'; state.phaseTimer = 2.2; state.crowdExcitement = 1.0; state.crowdTeam = 'solaris';
  state.goalBanner = { team: 'solaris', teamName: TEAMS.solaris.name, scorer: '#9 CLARA · CURL', minute: '73:45', age: 0.55 };
  spawnCelebrationConfetti(state, 'solaris', 105);
  for (let i = 0; i < 16; i++) for (const c of state.confetti) { c.x += c.vx * MATCH_RULES.fixedDt; c.y += c.vy * MATCH_RULES.fixedDt; c.rot += c.vrot * MATCH_RULES.fixedDt; }
  return state;
}
