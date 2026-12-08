import { CANVAS_HEIGHT, CANVAS_WIDTH, TEAMS, UI_BUTTONS } from './constants.js';
import { clamp } from './physics.js';
import { createRng, randRange } from './rng.js';

const FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
export const SO_GOAL = { left: 344, right: 936, top: 196, bottom: 404, cx: 640, cy: 300, w: 592, h: 208 };
const SPOT = { x: 640, y: 576 };

function box(ctx, x, y, w, h, r, fill, stroke, lw = 1.6) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function dot(ctx, x, y, r, fill, stroke, lw = 1.8) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function txt(ctx, s, x, y, sz, fill, align = 'center', wt = 900) {
  ctx.font = `${wt} ${sz}px ${FONT}`; ctx.fillStyle = fill;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}

export function createShootoutState(seed = 23) {
  return {
    rng: createRng(seed + 701), kickerTeam: 'solaris', round: 1,
    kicksTaken: { solaris: 0, marina: 0 }, history: { solaris: [], marina: [] },
    score: { solaris: 0, marina: 0 }, subphase: 'aim', timer: 0, winner: null,
    aimX: 0.62, aimY: 0.72, curl: -0.35, meterPhase: 0.35, power: 0.72,
    strikerOffset: 54, keeperX: 0, keeperY: 0.25, keeperDive: 0,
    keeperChoice: 0, keeperCommitted: false, aiTargetX: 0.55, aiTargetY: 0.45,
    aiPower: 0.72, aiCurl: 0.2,
    ball: { x: SPOT.x, y: SPOT.y, t: 0, scale: 1, spinAngle: 0, trail: [], outcome: null, endX: SPOT.x, endY: SPOT.y },
    netWave: { x: SO_GOAL.cx, y: SO_GOAL.cy, energy: 0, phase: 0 },
    banner: null, kickerIdx: { solaris: 0, marina: 0 }, crowdExcitement: 0.35, sparks: [],
  };
}

const getKicker = (so) => {
  const r = TEAMS[so.kickerTeam].roster.filter((p) => p.role !== 'GK');
  return r[r.length - 1 - (so.kickerIdx[so.kickerTeam] % r.length)];
};

function prepareNextKick(so) {
  Object.assign(so, {
    subphase: 'aim', timer: 0, strikerOffset: 56, keeperX: 0, keeperY: 0.22,
    keeperDive: 0, keeperChoice: 0, keeperCommitted: false, banner: null,
    ball: { x: SPOT.x, y: SPOT.y, t: 0, scale: 1, spinAngle: 0, trail: [], outcome: null, endX: SPOT.x, endY: SPOT.y },
  });
  if (so.kickerTeam === 'solaris') {
    so.aimX = clamp(so.aimX, -0.88, 0.88); so.aimY = clamp(so.aimY, 0.14, 0.88);
  } else {
    const z = [-0.74, -0.58, 0.04, 0.58, 0.76];
    so.aiTargetX = z[Math.floor(so.rng() * z.length)] + randRange(so.rng, -0.1, 0.1);
    so.aiTargetY = randRange(so.rng, 0.18, 0.84);
    so.aiPower = randRange(so.rng, 0.62, 0.88); so.aiCurl = randRange(so.rng, -0.45, 0.45);
  }
}

function checkWinner(so) {
  const { solaris: sT, marina: mT } = so.kicksTaken, { solaris: sS, marina: mS } = so.score;
  if (sT <= 5 && mT <= 5) {
    if (sS > mS + (5 - mT)) return 'solaris';
    if (mS > sS + (5 - sT)) return 'marina';
    return null;
  }
  return sT === mT && sS !== mS ? (sS > mS ? 'solaris' : 'marina') : null;
}

function launchKick(so, events) {
  const isSol = so.kickerTeam === 'solaris';
  const tx = isSol ? so.aimX : so.aiTargetX, ty = isSol ? so.aimY : so.aiTargetY;
  const pwr = isSol ? so.power : so.aiPower, curl = isSol ? so.curl : so.aiCurl;
  const err = pwr > 0.88 ? (pwr - 0.88) * 1.9 : pwr < 0.25 ? 0.18 : 0.03;
  const fx = tx + randRange(so.rng, -err, err), fy = ty + (pwr > 0.88 ? (pwr - 0.85) * 1.15 : 0);
  const endX = SO_GOAL.cx + fx * (SO_GOAL.w * 0.48), endY = SO_GOAL.bottom - 8 - fy * (SO_GOAL.h - 16);

  if (isSol) {
    const read = so.rng() < (pwr > 0.6 && pwr < 0.84 ? 0.34 : 0.56);
    so.keeperChoice = read ? (Math.abs(fx) < 0.22 ? 0 : Math.sign(fx)) : [-1, 0, 1][Math.floor(so.rng() * 3)];
  }
  so.keeperDive = so.keeperChoice;

  const hitPost = Math.abs(fx) > 0.97 && Math.abs(fx) < 1.07 && fy <= 1.03;
  const hitBar = fy > 0.98 && fy < 1.08 && Math.abs(fx) <= 1.02;
  const wide = Math.abs(fx) >= 1.07 || fy >= 1.08;
  const distK = Math.hypot((fx - so.keeperDive * 0.64) * 1.05, (fy - (so.keeperDive === 0 ? 0.48 : 0.44)) * 1.15);
  const outcome = wide ? 'miss' : (hitPost || hitBar) ? 'woodwork' : distK < (pwr >= 0.58 && pwr <= 0.86 ? 0.33 : 0.44) ? 'save' : 'goal';

  so.ball = { x: SPOT.x, y: SPOT.y, t: 0, scale: 1, spinAngle: 0, trail: [], outcome, endX, endY, curl, pwr };
  so.subphase = 'flight'; so.timer = 0;
  events.push({ type: 'kick', power: clamp(0.55 + pwr * 0.45, 0.55, 1) });
}

export function stepShootout(state, input, dt, events) {
  const so = state.shootout;
  if (!so) return;
  so.timer += dt;
  if (so.netWave.energy > 0.004) { so.netWave.phase += dt * 16; so.netWave.energy *= Math.exp(-2.3 * dt); }
  else so.netWave.energy = 0;
  for (let i = so.sparks.length - 1; i >= 0; i--) {
    const sp = so.sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 320 * dt;
    if ((sp.life -= dt) <= 0) so.sparks.splice(i, 1);
  }

  so.crowdExcitement += ((so.subphase === 'result' || so.subphase === 'finished' ? 0.95 : 0.38) - so.crowdExcitement) * Math.min(1, dt * 2.5);
  state.crowdExcitement = so.crowdExcitement;
  if (so.subphase === 'finished') return;

  if (so.subphase === 'aim') {
    so.meterPhase = (so.meterPhase + dt * 1.55) % 2;
    const mv = so.meterPhase <= 1 ? so.meterPhase : 2 - so.meterPhase;
    if (so.kickerTeam === 'solaris') {
      so.aimX = clamp(so.aimX + input.moveX * dt * 1.45, -0.94, 0.94);
      so.aimY = clamp(so.aimY - input.moveY * dt * 1.25, 0.08, 0.94);
      if (input.pointerActive && input.pointerY >= SO_GOAL.top - 24 && input.pointerY <= SO_GOAL.bottom + 24 && input.pointerX >= SO_GOAL.left - 24 && input.pointerX <= SO_GOAL.right + 24) {
        so.aimX = clamp((input.pointerX - SO_GOAL.cx) / (SO_GOAL.w * 0.48), -0.94, 0.94);
        so.aimY = clamp((SO_GOAL.bottom - 8 - input.pointerY) / (SO_GOAL.h - 16), 0.08, 0.94);
      }
      if (input.pressTriggered) so.curl = clamp(so.curl - 0.35, -1, 1);
      if (input.throughTriggered) so.curl = clamp(so.curl + 0.35, -1, 1);
      if (input.passTriggered || input.shootPressed || input.shootReleased) {
        so.power = clamp(mv, 0.2, 0.98); so.subphase = 'runup'; so.timer = 0;
      }
    } else {
      if (input.moveX < -0.2) { so.keeperChoice = -1; so.keeperCommitted = true; }
      else if (input.moveX > 0.2) { so.keeperChoice = 1; so.keeperCommitted = true; }
      else if (Math.abs(input.moveY) > 0.2 || input.passTriggered || input.shootPressed) {
        so.keeperChoice = input.pointerActive && input.passTriggered ? (input.pointerX < SO_GOAL.cx - 80 ? -1 : input.pointerX > SO_GOAL.cx + 80 ? 1 : 0) : 0;
        so.keeperCommitted = true;
      }
      if (so.timer > 1.35 || (so.keeperCommitted && so.timer > 0.55)) { so.subphase = 'runup'; so.timer = 0; }
    }
    return;
  }

  if (so.subphase === 'runup') {
    so.strikerOffset = Math.max(8, 56 - (so.timer / 0.38) * 48);
    if (so.kickerTeam === 'marina') {
      if (input.moveX < -0.2) { so.keeperChoice = -1; so.keeperCommitted = true; }
      else if (input.moveX > 0.2) { so.keeperChoice = 1; so.keeperCommitted = true; }
    }
    if (so.timer >= 0.38) launchKick(so, events);
    return;
  }

  if (so.subphase === 'flight') {
    const t = clamp(so.timer / 0.44, 0, 1);
    so.ball.t = t;
    so.ball.x = SPOT.x + (so.ball.endX - SPOT.x) * t + so.ball.curl * 78 * Math.sin(t * Math.PI);
    so.ball.y = SPOT.y + (so.ball.endY - SPOT.y) * t - Math.sin(t * Math.PI) * (24 + so.ball.pwr * 32);
    so.ball.scale = 1 - t * 0.48; so.ball.spinAngle += dt * (22 + Math.abs(so.ball.curl) * 18);
    so.ball.trail.push({ x: so.ball.x, y: so.ball.y, scale: so.ball.scale });
    if (so.ball.trail.length > 22) so.ball.trail.shift();

    so.keeperX = so.keeperDive * 0.66 * (1 - Math.pow(1 - t, 2.4));
    so.keeperY = 0.22 + (so.keeperDive === 0 ? 0.24 : 0.26) * Math.sin(t * Math.PI * 0.78);

    if (t >= 1) {
      const { outcome } = so.ball, team = so.kickerTeam, kicker = getKicker(so);
      so.kicksTaken[team] += 1; so.kickerIdx[team] += 1;
      if (outcome === 'goal') {
        so.score[team] += 1; so.history[team].push('goal');
        so.netWave = { x: so.ball.endX, y: so.ball.endY, energy: 1.45, phase: 0 };
        so.banner = { text: 'GOAL!', sub: `${TEAMS[team].name} · #${kicker.number} ${kicker.name.toUpperCase()}`, color: '#4ade80' };
        state.cameraShake = 0.34;
        events.push({ type: 'net', intensity: 0.95 }, { type: 'crowd', kind: 'goal' });
      } else if (outcome === 'save') {
        so.history[team].push('save');
        so.banner = { text: 'SAVED!', sub: 'FINGERTIP STOP', color: '#38bdf8' };
        events.push({ type: 'kick', power: 0.5 }, { type: 'crowd', kind: 'foul' });
      } else if (outcome === 'woodwork') {
        so.history[team].push('miss');
        so.banner = { text: 'OFF THE WOODWORK!', sub: 'RATTLES THE FRAME', color: '#facc15' };
        state.cameraShake = 0.38;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          so.sparks.push({ x: so.ball.endX, y: so.ball.endY, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160 - 60, life: 0.45 });
        }
        events.push({ type: 'post', intensity: 1.0 });
      } else {
        so.history[team].push('miss');
        so.banner = { text: 'WIDE OF THE MARK', sub: 'MISSED PENALTY', color: '#f87171' };
        events.push({ type: 'crowd', kind: 'foul' });
      }
      so.subphase = 'result'; so.timer = 0;
    }
    return;
  }

  if (so.subphase === 'result') {
    if (so.ball.outcome === 'save' || so.ball.outcome === 'woodwork') {
      so.ball.x += (so.ball.endX < SO_GOAL.cx ? -140 : 140) * dt; so.ball.y += 120 * dt;
    } else if (so.ball.outcome === 'goal') so.ball.y = Math.min(SO_GOAL.bottom - 14, so.ball.y + 85 * dt);
    if (so.timer >= 1.55) {
      const winner = checkWinner(so);
      if (winner) {
        so.winner = winner; so.subphase = 'finished'; state.crowdTeam = winner;
        events.push({ type: 'whistle', kind: 'fulltime' }, { type: 'crowd', kind: 'goal' });
      } else {
        so.kickerTeam = so.kickerTeam === 'solaris' ? 'marina' : 'solaris';
        if (so.kickerTeam === 'solaris') so.round += 1;
        prepareNextKick(so);
      }
    }
  }
}

export function buildShootoutShowcase(state, seed = 23) {
  const so = createShootoutState(seed);
  Object.assign(so, {
    kickerTeam: 'solaris', round: 4, kicksTaken: { solaris: 3, marina: 3 },
    history: { solaris: ['goal', 'goal', 'save'], marina: ['goal', 'miss', 'goal'] },
    score: { solaris: 2, marina: 2 }, subphase: 'aim',
    aimX: 0.68, aimY: 0.78, curl: -0.45, meterPhase: 0.74, power: 0.74, crowdExcitement: 0.62,
  });
  state.phase = 'shootout'; state.shootout = so; state.crowdTeam = 'solaris'; state.crowdExcitement = 0.62;
  return state;
}

function drawCrestMini(ctx, x, y, r, primary, secondary) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.85, y - r * 0.5); ctx.lineTo(x + r * 0.7, y + r * 0.45);
  ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y + r * 0.45); ctx.lineTo(x - r * 0.85, y - r * 0.5);
  ctx.closePath(); ctx.fillStyle = primary; ctx.fill(); ctx.strokeStyle = secondary; ctx.lineWidth = 2; ctx.stroke();
}

export function drawShootoutScene(ctx, state, hoverTarget, audioMuted) {
  const so = state.shootout;
  if (!so) return;
  const t = state.ambientTime, g = SO_GOAL, cx = CANVAS_WIDTH * 0.5;
  ctx.save();

  const sky = ctx.createLinearGradient(0, 0, 0, 220);
  sky.addColorStop(0, '#1e3554'); sky.addColorStop(0.45, '#54617a'); sky.addColorStop(0.82, '#d88c4a'); sky.addColorStop(1, '#f7cd76');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, CANVAS_WIDTH, 225);
  const sun = ctx.createRadialGradient(210, 88, 10, 210, 88, 220);
  sun.addColorStop(0, 'rgba(255,245,198,0.85)'); sun.addColorStop(0.45, 'rgba(255,204,112,0.28)'); sun.addColorStop(1, 'rgba(255,204,112,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 520, 260);

  const stand = ctx.createLinearGradient(0, 118, 0, 385);
  stand.addColorStop(0, '#5a3d34'); stand.addColorStop(0.45, '#3b333d'); stand.addColorStop(1, '#1e2531');
  ctx.fillStyle = stand; ctx.fillRect(0, 118, CANVAS_WIDTH, 272);
  ctx.fillStyle = '#c89e68'; ctx.fillRect(0, 114, CANVAS_WIDTH, 7);
  for (let row = 0; row < 5; row++) {
    const ry = 148 + row * 38;
    ctx.fillStyle = 'rgba(255,232,186,0.1)'; ctx.fillRect(0, ry + 12, CANVAS_WIDTH, 3);
    for (let i = 0; i < 64; i++) {
      const fx = 12 + i * 20 + ((row * 7) % 9), isSol = fx < 640;
      const b = Math.abs(Math.sin(t * (3.5 + so.crowdExcitement * 7) + i * 0.8 + row)) * (2 + so.crowdExcitement * 7);
      ctx.fillStyle = (i + row) % 3 === 0 ? (isSol ? TEAMS.solaris.primary : TEAMS.marina.primary)
        : (i + row) % 3 === 1 ? (isSol ? TEAMS.solaris.secondary : TEAMS.marina.secondary) : '#d6cfc2';
      ctx.beginPath(); ctx.ellipse(fx, ry + 4 - b, 5.4, 4.4, 0, 0, Math.PI * 2); ctx.fill();
      dot(ctx, fx, ry - 2.5 - b, 3.1, '#e5b895');
    }
  }

  const boards = [
    ['SOLARIS CF', '#b92418', '#ffd86b'], ['SOLSTICE CUP', '#16283d', '#f6c542'],
    ['PENALTY SHOOTOUT', '#164d3b', '#f4f1e6'], ['ESTADIO DEL SOL', '#273043', '#f8e6b8'], ['MARINA ATHLETIC', '#144292', '#f4f1e6'],
  ];
  const bw = CANVAS_WIDTH / boards.length;
  boards.forEach(([lbl, bg, fg], i) => {
    ctx.fillStyle = bg; ctx.fillRect(i * bw, 356, bw - 2, 34);
    txt(ctx, lbl, i * bw + bw * 0.5, 373, 13, fg);
  });

  const turf = ctx.createLinearGradient(0, 390, 0, CANVAS_HEIGHT);
  turf.addColorStop(0, '#2a8f43'); turf.addColorStop(0.5, '#35a551'); turf.addColorStop(1, '#247b3a');
  ctx.fillStyle = turf; ctx.fillRect(0, 390, CANVAS_WIDTH, CANVAS_HEIGHT - 390);
  for (let i = -7; i <= 7; i += 2) {
    ctx.fillStyle = 'rgba(255,250,214,0.065)';
    ctx.beginPath();
    ctx.moveTo(640 + i * 76, 390); ctx.lineTo(640 + (i + 1) * 76, 390);
    ctx.lineTo(640 + (i + 1) * 164, CANVAS_HEIGHT); ctx.lineTo(640 + i * 164, CANVAS_HEIGHT);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,253,245,0.92)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, g.bottom); ctx.lineTo(CANVAS_WIDTH, g.bottom); ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(256, g.bottom); ctx.lineTo(192, 474); ctx.lineTo(1088, 474); ctx.lineTo(1024, g.bottom); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(64, 650); ctx.lineTo(1216, 650); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(SPOT.x, SPOT.y + 8, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();

  const bx = 48, bt = 26, bb = g.bottom - 22;
  ctx.fillStyle = 'rgba(15,28,22,0.24)'; ctx.fillRect(g.left, g.top, g.w, g.h);
  const netPt = (u, v) => {
    const x = g.left + bx + u * (g.w - bx * 2), y = g.top + bt + v * (bb - g.top - bt);
    if (so.netWave.energy <= 0.005) return { x, y };
    const dist = Math.hypot((x - so.netWave.x) / 95, (y - so.netWave.y) / 70);
    const w = Math.sin(so.netWave.phase - dist * 3.4) * Math.exp(-dist * 1.1) * so.netWave.energy;
    return { x: x + w * 14, y: y - Math.abs(w) * 10 + w * 6 };
  };
  ctx.strokeStyle = 'rgba(246,250,255,0.56)'; ctx.lineWidth = 1.3;
  for (let r = 0; r <= 8; r++) {
    ctx.beginPath();
    for (let c = 0; c <= 18; c++) { const p = netPt(c / 18, r / 8); c ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.stroke();
  }
  for (let c = 0; c <= 18; c++) {
    ctx.beginPath();
    for (let r = 0; r <= 8; r++) { const p = netPt(c / 18, r / 8); r ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    const f = i / 6;
    ctx.beginPath();
    ctx.moveTo(g.left, g.top + f * g.h); ctx.lineTo(g.left + bx, g.top + bt + f * (bb - g.top - bt));
    ctx.moveTo(g.right, g.top + f * g.h); ctx.lineTo(g.right - bx, g.top + bt + f * (bb - g.top - bt));
    ctx.stroke();
  }
  for (let i = 1; i < 10; i++) {
    const f = i / 10;
    ctx.beginPath(); ctx.moveTo(g.left + f * g.w, g.top); ctx.lineTo(g.left + bx + f * (g.w - bx * 2), g.top + bt); ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(g.left, g.bottom); ctx.lineTo(g.left, g.top); ctx.lineTo(g.right, g.top); ctx.lineTo(g.right, g.bottom);
  ctx.strokeStyle = 'rgba(10,22,16,0.35)'; ctx.lineWidth = 13; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 9.5; ctx.stroke();
  ctx.strokeStyle = '#fff5cc'; ctx.lineWidth = 2.6; ctx.stroke();

  const gkTeam = TEAMS[so.kickerTeam === 'solaris' ? 'marina' : 'solaris'];
  const gkX = g.cx + so.keeperX * (g.w * 0.44), gkY = g.bottom - 14 - (so.keeperY - 0.22) * 145;
  ctx.save(); ctx.translate(gkX, gkY - (so.subphase === 'aim' ? Math.abs(Math.sin(t * 7)) * 4.5 : 0));
  ctx.fillStyle = 'rgba(10,28,16,0.36)'; ctx.beginPath(); ctx.ellipse(0, 16, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
  const diveAng = so.subphase === 'flight' || so.subphase === 'result' ? so.keeperDive * 1.18 : 0;
  ctx.rotate(diveAng);
  ctx.strokeStyle = gkTeam.gkSecondary; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-10, -24); ctx.lineTo(-16, 10); ctx.moveTo(10, -24); ctx.lineTo(16, 10); ctx.stroke();
  box(ctx, -20, -64, 40, 44, 10, gkTeam.gkPrimary, '#111827', 2.2);
  const armS = diveAng ? 46 : 36, armU = diveAng ? -74 : -46 - Math.sin(t * 7) * 4;
  ctx.strokeStyle = gkTeam.gkPrimary; ctx.lineWidth = 8.5;
  ctx.beginPath(); ctx.moveTo(-18, -54); ctx.lineTo(-armS, armU); ctx.moveTo(18, -54); ctx.lineTo(armS, armU); ctx.stroke();
  dot(ctx, -armS, armU, 8, '#fff', '#111827', 1.8); dot(ctx, armS, armU, 8, '#fff', '#111827', 1.8);
  dot(ctx, 0, -78, 12.5, '#e4b28f', '#111827', 1.8);
  ctx.fillStyle = '#26201c'; ctx.beginPath(); ctx.arc(0, -81, 12, Math.PI, Math.PI * 2); ctx.fill();
  ctx.restore();

  if (so.subphase === 'aim' && so.kickerTeam === 'solaris') {
    const rx = g.cx + so.aimX * (g.w * 0.48), ry = g.bottom - 8 - so.aimY * (g.h - 16);
    ctx.strokeStyle = 'rgba(255,224,102,0.78)'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.lineDashOffset = -t * 42;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const f = i / 16;
      const px = SPOT.x + (rx - SPOT.x) * f + so.curl * 78 * Math.sin(f * Math.PI);
      const py = SPOT.y + (ry - SPOT.y) * f - Math.sin(f * Math.PI) * 44;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke(); ctx.setLineDash([]);
    dot(ctx, rx, ry, 20 * (1 + Math.sin(t * 8) * 0.08), null, '#ffd84d', 3);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx - 28, ry); ctx.lineTo(rx - 10, ry); ctx.moveTo(rx + 10, ry); ctx.lineTo(rx + 28, ry);
    ctx.moveTo(rx, ry - 28); ctx.lineTo(rx, ry - 10); ctx.moveTo(rx, ry + 10); ctx.lineTo(rx, ry + 28);
    ctx.stroke();
    dot(ctx, rx, ry, 4.5, '#ef4444');
  } else if ((so.subphase === 'aim' || so.subphase === 'runup') && so.kickerTeam === 'marina') {
    for (const [dir, zx, lbl] of [[-1, g.left + 104, 'DIVE LEFT [A]'], [0, g.cx, 'STAY [W]'], [1, g.right - 104, 'DIVE RIGHT [D]']]) {
      const sel = so.keeperCommitted && so.keeperChoice === dir;
      box(ctx, zx - 74, g.top + 16, 148, 32, 10, sel ? 'rgba(74,222,128,0.28)' : 'rgba(15,23,36,0.68)', sel ? '#4ade80' : 'rgba(255,255,255,0.45)', sel ? 2.4 : 1.4);
      txt(ctx, lbl, zx, g.top + 32, 12, '#fff', 'center', 800);
    }
  }

  if (so.ball.trail.length > 1) {
    for (let i = 1; i < so.ball.trail.length; i++) {
      const a = so.ball.trail[i - 1], b = so.ball.trail[i], r = i / so.ball.trail.length;
      ctx.strokeStyle = Math.abs(so.ball.curl || 0) > 0.2 ? `rgba(255,204,68,${r * 0.78})` : `rgba(255,255,240,${r * 0.65})`;
      ctx.lineWidth = 18 * r * b.scale; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  const br = 16.5 * so.ball.scale;
  ctx.fillStyle = 'rgba(10,26,14,0.38)'; ctx.beginPath(); ctx.ellipse(so.ball.x + 4, so.ball.y + br + 3, br * 1.1, br * 0.48, 0, 0, Math.PI * 2); ctx.fill();
  const bg = ctx.createRadialGradient(so.ball.x - br * 0.3, so.ball.y - br * 0.3, br * 0.15, so.ball.x, so.ball.y, br);
  bg.addColorStop(0, '#fff'); bg.addColorStop(0.75, '#eceff4'); bg.addColorStop(1, '#bcc4d0');
  dot(ctx, so.ball.x, so.ball.y, br, bg, '#121822', 2);
  dot(ctx, so.ball.x + Math.cos(so.ball.spinAngle) * br * 0.28, so.ball.y + Math.sin(so.ball.spinAngle) * br * 0.24, br * 0.32, '#1b2230');

  const kTeam = TEAMS[so.kickerTeam], kicker = getKicker(so);
  const swing = so.subphase === 'flight' ? 14 : so.subphase === 'runup' ? Math.sin(so.timer * 24) * 10 : 0;
  ctx.save(); ctx.translate(SPOT.x - 28 + (56 - so.strikerOffset) * 0.4, SPOT.y + so.strikerOffset + 22);
  ctx.fillStyle = 'rgba(8,22,12,0.42)'; ctx.beginPath(); ctx.ellipse(0, 28, 32, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = kTeam.socks; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(-14, 24 - swing * 0.4); ctx.moveTo(10, -14); ctx.lineTo(14 + swing * 0.5, 22 - swing); ctx.stroke();
  box(ctx, -20, -24, 40, 18, 6, kTeam.shorts);
  ctx.save(); ctx.beginPath(); ctx.roundRect(-24, -76, 48, 54, 12); ctx.clip();
  ctx.fillStyle = kTeam.primary; ctx.fillRect(-26, -76, 52, 56);
  ctx.fillStyle = kTeam.secondary;
  if (kTeam.pattern === 'stripes') { ctx.fillRect(-16, -76, 7, 56); ctx.fillRect(-3.5, -76, 7, 56); ctx.fillRect(9, -76, 7, 56); }
  else { ctx.beginPath(); ctx.moveTo(-24, -70); ctx.lineTo(-8, -76); ctx.lineTo(24, -22); ctx.lineTo(8, -22); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  box(ctx, -24, -76, 48, 54, 12, null, '#111827', 2.4);
  ctx.font = `900 22px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(10,14,22,0.9)'; ctx.lineWidth = 4; ctx.strokeText(String(kicker.number), 0, -48);
  ctx.fillStyle = '#fff'; ctx.fillText(String(kicker.number), 0, -48);
  dot(ctx, 0, -92, 14.5, kicker.skin, '#111827', 2);
  ctx.fillStyle = kicker.hair; ctx.beginPath(); ctx.arc(0, -94, 14.2, Math.PI * 0.85, Math.PI * 2.15); ctx.fill();
  ctx.restore();

  for (const sp of so.sparks) dot(ctx, sp.x, sp.y, 3.8, `rgba(255,236,130,${clamp(sp.life * 2.4, 0, 1)})`);

  if (so.subphase === 'aim' && so.kickerTeam === 'solaris') {
    const mv = so.meterPhase <= 1 ? so.meterPhase : 2 - so.meterPhase, mx = 744, my = 468, mw = 28, mh = 152;
    box(ctx, mx - 12, my - 26, 152, mh + 48, 12, 'rgba(12,19,31,0.9)', 'rgba(246,197,66,0.55)', 1.6);
    txt(ctx, 'COMPOSURE / POWER', mx - 4, my - 11, 11, '#ffd86b', 'left');
    box(ctx, mx, my, mw, mh, 7, 'rgba(255,255,255,0.12)');
    const mg = ctx.createLinearGradient(mx, my + mh, mx, my);
    mg.addColorStop(0, '#38bdf8'); mg.addColorStop(0.55, '#4ade80'); mg.addColorStop(0.82, '#facc15'); mg.addColorStop(1, '#ef4444');
    box(ctx, mx, my + mh - mh * mv, mw, mh * mv, 7, mg);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(mx - 3, my + mh * 0.16, mw + 6, mh * 0.26);
    const ny = my + mh - mh * mv;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx + mw + 4, ny); ctx.lineTo(mx + mw + 14, ny - 6); ctx.lineTo(mx + mw + 14, ny + 6); ctx.closePath(); ctx.fill();
    txt(ctx, 'SWEET', mx + mw + 18, my + mh * 0.16 + 12, 11, '#86efac', 'left', 800);
    txt(ctx, 'SPOT', mx + mw + 18, my + mh * 0.16 + 26, 11, '#86efac', 'left', 800);
    txt(ctx, `CURL ${so.curl < -0.1 ? '◀ L' : so.curl > 0.1 ? 'R ▶' : 'FLAT'}`, mx + mw + 18, my + mh - 26, 11, '#e2e8f0', 'left', 800);
    txt(ctx, '[Q / E] SPIN', mx + mw + 18, my + mh - 10, 10, '#94a3b8', 'left', 700);
  }

  const barW = 688, barH = 68, barX = (CANVAS_WIDTH - barW) * 0.5, barY = 12;
  box(ctx, barX, barY, barW, barH, 12, 'rgba(9,15,26,0.92)', '#f6c542', 1.8);
  drawCrestMini(ctx, barX + 28, barY + 34, 14, TEAMS.solaris.primary, TEAMS.solaris.secondary);
  drawCrestMini(ctx, barX + barW - 28, barY + 34, 14, TEAMS.marina.primary, TEAMS.marina.secondary);
  txt(ctx, 'SOLARIS CF', barX + 50, barY + 21, 14, '#ffd86b', 'left');
  txt(ctx, 'MARINA ATHLETIC', barX + barW - 50, barY + 21, 14, '#93c5fd', 'right');

  const slots = Math.min(7, Math.max(5, so.round));
  for (const [tid, sx0, dir] of [['solaris', barX + 58, 1], ['marina', barX + barW - 58, -1]]) {
    const hist = so.history[tid];
    for (let i = 0; i < slots; i++) {
      const px = sx0 + dir * i * 24, py = barY + 46, res = hist[i];
      if (res === 'goal') dot(ctx, px, py, 7.5, '#22c55e', '#dcfce7', 1.6);
      else if (res === 'save' || res === 'miss') {
        dot(ctx, px, py, 7.5, 'rgba(239,68,68,0.25)', '#ef4444', 2);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px - 3.5, py - 3.5); ctx.lineTo(px + 3.5, py + 3.5); ctx.moveTo(px + 3.5, py - 3.5); ctx.lineTo(px - 3.5, py + 3.5); ctx.stroke();
      } else dot(ctx, px, py, 7.5, 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.35)', 1.5);
    }
  }

  box(ctx, cx - 94, barY + 8, 188, 22, 8, '#f6c542');
  txt(ctx, so.round > 5 ? `SUDDEN DEATH · RD ${so.round}` : `PENALTY SHOOTOUT · RD ${so.round}/5`, cx, barY + 19.5, 11.5, '#141923');
  txt(ctx, `${so.score.solaris}  -  ${so.score.marina}`, cx, barY + 49, 26, '#fff');

  const m = UI_BUTTONS.mute;
  box(ctx, m.x, m.y, m.w, m.h, 8, 'rgba(15,23,36,0.84)', audioMuted ? 'rgba(239,68,68,0.65)' : 'rgba(99,197,255,0.55)', 1.2);
  txt(ctx, audioMuted ? 'MUTED [M]' : 'SFX [M]', m.x + m.w * 0.5, m.y + m.h * 0.5 + 0.5, 11, audioMuted ? '#fca5a5' : '#e0f2fe', 'center', 800);

  if (so.banner && so.subphase === 'result') {
    box(ctx, cx - 180, 96, 360, 62, 14, 'rgba(12,19,32,0.92)', so.banner.color, 2.4);
    txt(ctx, so.banner.text, cx, 120, 26, so.banner.color);
    txt(ctx, so.banner.sub, cx, 144, 12.5, '#e2e8f0', 'center', 800);
  }

  if (so.subphase !== 'finished') {
    box(ctx, 190, 674, 900, 34, 9, 'rgba(12,19,31,0.88)', 'rgba(246,197,66,0.42)', 1.2);
    txt(ctx, so.kickerTeam === 'solaris'
      ? `STRIKER: #${kicker.number} ${kicker.name.toUpperCase()}   ·   WASD / Mouse: Aim Corner   ·   Q / E: Magnus Curl   ·   SPACE / Click: Strike`
      : 'GOALKEEPER: VALEN (#1)   ·   A / ←: Dive Left   ·   W / SPACE: Hold Center   ·   D / →: Dive Right',
      cx, 691.5, 12.5, '#f8fafc', 'center', 800);
  } else {
    ctx.fillStyle = 'rgba(10,16,26,0.52)'; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    box(ctx, 340, 240, 600, 396, 18, 'rgba(16,25,40,0.96)', '#f6c542', 2.6);
    txt(ctx, so.round > 5 ? 'SUDDEN DEATH PENALTY SHOOTOUT' : 'PENALTY SHOOTOUT FINAL', cx, 286, 13, '#f6c542');
    txt(ctx, so.winner === 'solaris' ? 'SOLARIS CF WIN ON PENALTIES!' : 'MARINA ATHLETIC WIN ON PENALTIES!', cx, 342, 27, '#fff');
    txt(ctx, `${so.score.solaris}  -  ${so.score.marina}`, cx, 424, 52, '#ffd86b');
    txt(ctx, `AFTER ${so.round} ROUNDS  ·  SOLSTICE CUP`, cx, 492, 13, '#cbd5e1', 'center', 700);
    for (const [key, b, lbl, pri] of [['playAgain', UI_BUTTONS.playAgain, 'PLAY 6v6 MATCH', true], ['playShootout', UI_BUTTONS.playShootout, 'REMATCH PENALTIES', false]]) {
      const hov = hoverTarget === key;
      box(ctx, b.x, b.y, b.w, b.h, 12, pri ? (hov ? '#ffe066' : '#f6c542') : (hov ? '#2a3d5a' : '#1b2b44'), pri ? '#fff9db' : '#63c5ff', hov ? 2.4 : 1.5);
      txt(ctx, lbl, b.x + b.w * 0.5, b.y + b.h * 0.5 + 1, 16, pri ? '#141923' : '#e0f2fe');
    }
  }
  ctx.restore();
}
