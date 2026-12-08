import { CANVAS_HEIGHT, CANVAS_WIDTH, GOAL, PERIMETER_BOARDS, PITCH, TEAMS } from './constants.js';
import { createRng, randChoice, randRange } from './rng.js';

const TAU = Math.PI * 2;
function vGrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

function createSpectators(seed) {
  const rng = createRng(seed + 409), spectators = [];
  const skins = ['#f2cbb0', '#e3b08c', '#c88c67', '#9b6446', '#f0c4a0'];
  const neutrals = ['#f4efe6', '#e6c875', '#d97742', '#4c7c9b', '#6d9f71', '#d8a48f'];
  const hairs = ['#1f1a18', '#3c2516', '#5e3c1f', '#191c24', '#7a5a3a'];
  const makeFan = (x, y, isTop, teamId, size, flagP) => {
    const team = TEAMS[teamId], roll = rng();
    spectators.push({
      x, y, isTop, teamId,
      shirt: roll < 0.48 ? team.primary : roll < 0.72 ? team.secondary : randChoice(rng, neutrals),
      scarf: roll < 0.6 ? team.secondary : team.primary,
      skin: randChoice(rng, skins), hair: randChoice(rng, hairs),
      hasScarf: rng() < 0.43, hasFlag: rng() < flagP, phase: randRange(rng, 0, TAU), size,
    });
  };
  for (const [y, row, count, isTop] of [[24, 0, 74, true], [44, 1, 78, true], [66, 2, 82, true], [652, 0, 76, false], [676, 1, 78, false]]) {
    const step = (CANVAS_WIDTH - 72) / count;
    for (let i = 0; i < count; i++) {
      const x = 36 + (i + 0.5) * step + randRange(rng, -4.2, 4.2);
      makeFan(x, y + randRange(rng, -1.8, 1.8), isTop, x < CANVAS_WIDTH * 0.52 ? 'solaris' : 'marina', (isTop ? 5.1 : 5.4) + row * 0.32, 0.085);
    }
  }
  for (const [xBase, isTop, teamId] of [[18, true, 'solaris'], [CANVAS_WIDTH - 18, false, 'marina']]) {
    for (let i = 0; i < 20; i++) makeFan(xBase + randRange(rng, -4, 4), 132 + i * 24 + randRange(rng, -3, 3), isTop, teamId, 5.2, 0.14);
  }
  return spectators;
}

function createTurfCanvas(seed) {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = CANVAS_WIDTH; off.height = CANVAS_HEIGHT;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = vGrad(ctx, PITCH.top - 16, PITCH.bottom + 18, [[0, '#227238'], [0.5, '#278240'], [1, '#1f6833']]);
  ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28);

  const stripeW = PITCH.width / PITCH.stripes;
  for (let i = 0; i < PITCH.stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9c4b' : '#39ac56';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.6, PITCH.height);
  }
  ctx.fillStyle = 'rgba(255,248,214,0.045)';
  const bandH = PITCH.height / 6;
  for (let row = 0; row < 6; row += 2) ctx.fillRect(PITCH.left, PITCH.top + row * bandH, PITCH.width, bandH);

  const rng = createRng(seed + 911);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,235,0.045)' : 'rgba(12,46,20,0.055)';
    ctx.fillRect(randRange(rng, PITCH.left - 40, PITCH.right + 40), randRange(rng, PITCH.top - 8, PITCH.bottom + 8), 2, 1.5);
  }
  const sunWash = ctx.createLinearGradient(0, 0, CANVAS_WIDTH * 0.85, CANVAS_HEIGHT * 0.9);
  sunWash.addColorStop(0, 'rgba(255,224,146,0.16)'); sunWash.addColorStop(0.45, 'rgba(255,236,178,0.05)'); sunWash.addColorStop(1, 'rgba(18,42,34,0.14)');
  ctx.fillStyle = sunWash; ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28);

  ctx.fillStyle = vGrad(ctx, PITCH.top - 12, PITCH.top + 38, [[0, 'rgba(14,28,26,0.24)'], [1, 'rgba(14,28,26,0)']]);
  ctx.fillRect(0, PITCH.top - 12, CANVAS_WIDTH, 50);
  return off;
}

export const createPitchRenderer = (seed = 7) => ({ spectators: createSpectators(seed), turfCanvas: createTurfCanvas(seed) });

function drawSpectatorRow(ctx, spectators, isTop, state) {
  const excite = state.crowdExcitement, t = state.ambientTime, scoringTeam = state.crowdTeam;
  for (const s of spectators) {
    if (s.isTop !== isTop) continue;
    const cheer = Math.max(0, excite - 0.2) * (s.teamId === scoringTeam ? 1 : 0.45);
    const wave = Math.sin(t * (cheer > 0.3 ? 11.5 : 2.6) + s.phase);
    const sy = s.y + (cheer > 0.25 ? -Math.abs(wave) * (7.5 + cheer * 6.5) : wave * 0.8), sx = s.x, r = s.size;

    ctx.fillStyle = 'rgba(15,20,28,0.35)';
    ctx.beginPath(); ctx.ellipse(sx, s.y + 4, r * 1.05, r * 0.45, 0, 0, TAU); ctx.fill();

    if (cheer > 0.32) {
      ctx.strokeStyle = s.shirt; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.75, sy + 1); ctx.lineTo(sx - r * 1.25, sy - r * 1.15 - Math.sin(t * 14 + s.phase) * 2.5);
      ctx.moveTo(sx + r * 0.75, sy + 1); ctx.lineTo(sx + r * 1.25, sy - r * 1.15 - Math.cos(t * 14 + s.phase) * 2.5);
      ctx.stroke();
      if (s.hasScarf) {
        ctx.strokeStyle = s.scarf; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(sx - r * 1.35, sy - r * 1.2);
        ctx.quadraticCurveTo(sx, sy - r * 1.85 + Math.sin(t * 15 + s.phase) * 3, sx + r * 1.35, sy - r * 1.2); ctx.stroke();
      }
    }
    ctx.fillStyle = s.shirt; ctx.beginPath(); ctx.ellipse(sx, sy + 2.2, r * 0.92, r * 0.72, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = s.skin; ctx.beginPath(); ctx.arc(sx, sy - r * 0.55, r * 0.56, 0, TAU); ctx.fill();
    ctx.fillStyle = s.hair; ctx.beginPath(); ctx.arc(sx, sy - r * 0.72, r * 0.52, Math.PI, TAU); ctx.fill();

    if (s.hasFlag && (cheer > 0.2 || s.phase > 4.2)) {
      const fl = Math.sin(t * (cheer > 0.3 ? 16 : 5) + s.phase) * (cheer > 0.3 ? 5 : 2), topY = sy - r * 3.1, px = sx + r * 0.9;
      ctx.strokeStyle = '#ece6d8'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(px, sy + 1); ctx.lineTo(px + fl * 0.3, topY); ctx.stroke();
      ctx.fillStyle = TEAMS[s.teamId].primary;
      ctx.beginPath(); ctx.moveTo(px + fl * 0.3, topY); ctx.lineTo(px + 14 + fl, topY + 3);
      ctx.lineTo(px + 12 + fl * 0.6, topY + 10); ctx.lineTo(px + fl * 0.2, topY + 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = TEAMS[s.teamId].secondary; ctx.fillRect(px + 3 + fl * 0.4, topY + 4, 8, 2.5);
    }
  }
  if (excite > 0.65) {
    for (let i = 0; i < 8; i++) {
      const fx = ((i * 173 + Math.floor(t * 22) * 53) % (CANVAS_WIDTH - 120)) + 60;
      const fy = isTop ? 26 + ((i * 29) % 44) : 652 + ((i * 19) % 28);
      const pulse = Math.max(0, Math.sin(t * 24 + i * 2.1));
      if (pulse > 0.65) { ctx.fillStyle = `rgba(255,252,232,${(pulse - 0.65) * 2.4})`; ctx.beginPath(); ctx.arc(fx, fy, 4.5, 0, TAU); ctx.fill(); }
    }
  }
}

function drawPerimeterBoards(ctx, y, height) {
  const startX = PITCH.left - 8, count = PERIMETER_BOARDS.length, gap = 4, boardW = (PITCH.width + 16 - gap * (count - 1)) / count;
  ctx.save(); ctx.font = '800 10.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < count; i++) {
    const b = PERIMETER_BOARDS[i], bx = startX + i * (boardW + gap);
    ctx.fillStyle = b.bg; ctx.fillRect(bx, y, boardW, height);
    ctx.fillStyle = b.accent; ctx.fillRect(bx, y, 5, height); ctx.fillRect(bx + boardW - 5, y, 5, height);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, y + 0.5, boardW - 1, height - 1);
    ctx.fillStyle = b.fg; ctx.fillText(b.text, bx + boardW * 0.5, y + height * 0.5 + 0.5);
  }
  ctx.restore();
}

function drawPitchMarkings(ctx, ambientTime) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,253,245,0.92)'; ctx.fillStyle = 'rgba(255,253,245,0.94)'; ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath(); ctx.moveTo(PITCH.centerX, PITCH.top); ctx.lineTo(PITCH.centerX, PITCH.bottom); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleRadius, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.centerX, PITCH.centerY, 4.5, 0, TAU); ctx.fill();

  const penTop = PITCH.centerY - PITCH.penaltyHeight * 0.5, goalAreaTop = PITCH.centerY - PITCH.goalAreaHeight * 0.5;
  ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
  ctx.strokeRect(PITCH.left, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
  ctx.beginPath(); ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 3.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 62, -0.78, 0.78); ctx.stroke();

  ctx.strokeRect(PITCH.right - PITCH.penaltyWidth, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
  ctx.strokeRect(PITCH.right - PITCH.goalAreaWidth, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
  ctx.beginPath(); ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 3.8, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 62, Math.PI - 0.78, Math.PI + 0.78); ctx.stroke();

  const cr = PITCH.cornerRadius;
  for (const [cx, cy, a0, a1] of [
    [PITCH.left, PITCH.top, 0, Math.PI * 0.5], [PITCH.right, PITCH.top, Math.PI * 0.5, Math.PI],
    [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5], [PITCH.left, PITCH.bottom, Math.PI * 1.5, TAU],
  ]) { ctx.beginPath(); ctx.arc(cx, cy, cr, a0, a1); ctx.stroke(); }

  [[PITCH.left, PITCH.top, '#f6c542'], [PITCH.right, PITCH.top, '#63c5ff'], [PITCH.left, PITCH.bottom, '#e03524'], [PITCH.right, PITCH.bottom, '#f4f1e6']].forEach(([x, y, color], i) => {
    const wave = Math.sin(ambientTime * 6 + i * 1.7) * 3.2;
    ctx.strokeStyle = 'rgba(12,32,16,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 12, y + 6); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 20); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.lineTo(x + 13, y - 16 + wave * 0.5); ctx.lineTo(x, y - 11); ctx.closePath(); ctx.fill();
  });
  ctx.restore();
}

function drawSkidMarks(ctx, skidMarks) {
  if (!skidMarks || !skidMarks.length) return;
  ctx.save(); ctx.lineCap = 'round';
  for (const sk of skidMarks) {
    const fade = Math.max(0, 1 - sk.age / 24) * sk.alpha;
    if (fade <= 0.02) continue;
    const dx = sk.x2 - sk.x1, dy = sk.y2 - sk.y1, len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * 2.8, py = (dx / len) * 2.8;
    ctx.strokeStyle = `rgba(34,48,24,${fade * 0.55})`; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.moveTo(sk.x1, sk.y1); ctx.lineTo(sk.x2, sk.y2); ctx.stroke();
    ctx.strokeStyle = `rgba(88,66,38,${fade * 0.72})`; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(sk.x1 + px, sk.y1 + py); ctx.lineTo(sk.x2 + px, sk.y2 + py);
    ctx.moveTo(sk.x1 - px, sk.y1 - py); ctx.lineTo(sk.x2 - px, sk.y2 - py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGoalBaseShadows(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,34,20,0.28)';
  ctx.fillRect(PITCH.left - GOAL.depth, GOAL.topY, GOAL.depth, GOAL.bottomY - GOAL.topY);
  ctx.fillRect(PITCH.right, GOAL.topY, GOAL.depth, GOAL.bottomY - GOAL.topY);
  ctx.strokeStyle = 'rgba(220,232,236,0.58)'; ctx.lineWidth = 2.4;
  for (const [lx, bx] of [[PITCH.left, PITCH.left - GOAL.depth], [PITCH.right, PITCH.right + GOAL.depth]]) {
    ctx.beginPath(); ctx.moveTo(lx, GOAL.topY); ctx.lineTo(bx, GOAL.topY + 6);
    ctx.lineTo(bx, GOAL.bottomY - 6); ctx.lineTo(lx, GOAL.bottomY); ctx.stroke();
  }
  ctx.restore();
}

export function drawStadiumAndPitch(ctx, state, renderer) {
  ctx.fillStyle = vGrad(ctx, 0, 108, [[0, '#5a3d34'], [0.35, '#8c5d43'], [0.72, '#4a3d42'], [1, '#2a2d37']]);
  ctx.fillRect(0, 0, CANVAS_WIDTH, 110);
  ctx.fillStyle = 'rgba(255,232,186,0.14)';
  ctx.fillRect(0, 28, CANVAS_WIDTH, 3); ctx.fillRect(0, 49, CANVAS_WIDTH, 3); ctx.fillRect(0, 72, CANVAS_WIDTH, 4);
  ctx.fillStyle = '#d5b07c'; ctx.fillRect(0, 86, CANVAS_WIDTH, 9);
  ctx.fillStyle = '#313948'; ctx.fillRect(0, 95, CANVAS_WIDTH, 17);

  ctx.fillStyle = vGrad(ctx, 616, CANVAS_HEIGHT, [[0, '#2a2f3b'], [0.25, '#464147'], [0.65, '#6d4b3c'], [1, '#362728']]);
  ctx.fillRect(0, 616, CANVAS_WIDTH, CANVAS_HEIGHT - 616);

  if (renderer.turfCanvas) ctx.drawImage(renderer.turfCanvas, 0, 0);
  else { ctx.fillStyle = '#2f9c4b'; ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28); }

  ctx.fillStyle = '#3b3438';
  ctx.fillRect(0, PITCH.top - 14, 34, PITCH.height + 28); ctx.fillRect(CANVAS_WIDTH - 34, PITCH.top - 14, 34, PITCH.height + 28);
  ctx.fillStyle = '#c8a371';
  ctx.fillRect(32, PITCH.top - 14, 4, PITCH.height + 28); ctx.fillRect(CANVAS_WIDTH - 36, PITCH.top - 14, 4, PITCH.height + 28);

  drawSpectatorRow(ctx, renderer.spectators, true, state);
  drawPerimeterBoards(ctx, 94, 17);
  drawPerimeterBoards(ctx, 617, 17);
  drawSpectatorRow(ctx, renderer.spectators, false, state);
  drawPitchMarkings(ctx, state.ambientTime);
  drawSkidMarks(ctx, state.skidMarks);
  drawGoalBaseShadows(ctx);
}

const projectGoalPoint = (x, y, z) => ({ sx: x, sy: y - z * 0.86 });

function drawSingleGoalNet(ctx, isLeft, ripple) {
  const dir = isLeft ? -1 : 1, lineX = isLeft ? PITCH.left : PITCH.right, backX = lineX + dir * GOAL.depth;
  const topY = GOAL.topY, botY = GOAL.bottomY, barZ = GOAL.crossbarZ;
  const waves = ripple && ripple.waves && ripple.waves.length ? ripple.waves : (ripple && ripple.energy > 0.004 ? [ripple] : []);

  function netOffset(y, z, backFactor) {
    if (!waves.length) return { dx: 0, dy: 0 };
    let dx = 0, dy = 0;
    for (const w of waves) {
      if (w.energy <= 0.004) continue;
      const dist = Math.hypot((y - w.impactY) / 46, (z - w.impactZ) / 26);
      const amp = Math.sin(w.phase - dist * 3.4) * Math.exp(-dist * 1.05) * w.energy * backFactor;
      dx += dir * (Math.abs(amp) * 21 + amp * 9); dy += amp * 7.2;
    }
    return { dx, dy };
  }

  ctx.save();
  const frontTop = projectGoalPoint(lineX, topY, barZ), frontBot = projectGoalPoint(lineX, botY, barZ);
  const backTopRoof = projectGoalPoint(backX, topY + 6, barZ * 0.78), backBotRoof = projectGoalPoint(backX, botY - 6, barZ * 0.78);
  const backTopFloor = projectGoalPoint(backX, topY + 6, 0), backBotFloor = projectGoalPoint(backX, botY - 6, 0);

  ctx.fillStyle = 'rgba(246,250,255,0.14)';
  ctx.beginPath(); ctx.moveTo(frontTop.sx, frontTop.sy); ctx.lineTo(backTopRoof.sx, backTopRoof.sy);
  ctx.lineTo(backBotRoof.sx, backBotRoof.sy); ctx.lineTo(frontBot.sx, frontBot.sy); ctx.closePath(); ctx.fill();

  ctx.strokeStyle = 'rgba(245,250,255,0.66)'; ctx.lineWidth = 1.25;
  const rows = GOAL.netRows, cols = GOAL.netCols;
  for (let r = 0; r <= rows; r++) {
    const y = topY + 6 + (r / rows) * (botY - topY - 12);
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const u = c / cols, z = u * barZ * 0.78, off = netOffset(y, z, 0.35 + (1 - Math.abs(u - 0.5) * 1.2) * 0.65);
      const pt = projectGoalPoint(backX + off.dx, y + off.dy, z);
      c ? ctx.lineTo(pt.sx, pt.sy) : ctx.moveTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    const u = c / cols, z = u * barZ * 0.78;
    ctx.beginPath();
    for (let r = 0; r <= rows; r++) {
      const y = topY + 6 + (r / rows) * (botY - topY - 12), off = netOffset(y, z, 0.35 + (1 - Math.abs(u - 0.5) * 1.2) * 0.65);
      const pt = projectGoalPoint(backX + off.dx, y + off.dy, z);
      r ? ctx.lineTo(pt.sx, pt.sy) : ctx.moveTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const v = r / rows, yF = topY + v * (botY - topY), yB = topY + 6 + v * (botY - topY - 12);
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const u = c / cols, x = lineX + (backX - lineX) * u, y = yF + (yB - yF) * u, z = barZ * (1 - u * 0.22);
      const off = netOffset(y, z, u), pt = projectGoalPoint(x + off.dx, y + off.dy, z);
      c ? ctx.lineTo(pt.sx, pt.sy) : ctx.moveTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }
  for (const sideY of [topY, botY]) {
    const backSideY = sideY === topY ? topY + 6 : botY - 6;
    for (let k = 1; k < 5; k++) {
      const u = k / 5, x = lineX + (backX - lineX) * u, y = sideY + (backSideY - sideY) * u, zTop = barZ * (1 - u * 0.22);
      const off = netOffset(y, zTop * 0.5, u);
      const pBot = projectGoalPoint(x + off.dx * 0.4, y, 0), pTop = projectGoalPoint(x + off.dx, y + off.dy, zTop);
      ctx.beginPath(); ctx.moveTo(pBot.sx, pBot.sy); ctx.lineTo(pTop.sx, pTop.sy); ctx.stroke();
    }
  }

  ctx.strokeStyle = 'rgba(204,214,224,0.88)'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(backTopFloor.sx, backTopFloor.sy); ctx.lineTo(backTopRoof.sx, backTopRoof.sy); ctx.lineTo(frontTop.sx, frontTop.sy);
  ctx.moveTo(backBotFloor.sx, backBotFloor.sy); ctx.lineTo(backBotRoof.sx, backBotRoof.sy); ctx.lineTo(frontBot.sx, frontBot.sy);
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(lineX, topY); ctx.lineTo(frontTop.sx, frontTop.sy); ctx.lineTo(frontBot.sx, frontBot.sy); ctx.lineTo(lineX, botY);
  ctx.strokeStyle = 'rgba(14,28,22,0.35)'; ctx.lineWidth = 7.5; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 5.4; ctx.stroke();
  ctx.strokeStyle = '#fff5d1'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(frontTop.sx - dir * 1.2, frontTop.sy); ctx.lineTo(frontBot.sx - dir * 1.2, frontBot.sy); ctx.stroke();
  ctx.restore();
}

export function drawGoalNets(ctx, state) {
  drawSingleGoalNet(ctx, true, state.netRipples.left);
  drawSingleGoalNet(ctx, false, state.netRipples.right);
}

export function drawGoalConfetti(ctx, state) {
  if (!state.confetti || !state.confetti.length) return;
  ctx.save();
  for (const c of state.confetti) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.globalAlpha = Math.min(1, c.life * 0.9); ctx.fillStyle = c.color;
    ctx.fillRect(-c.size * 0.65, -c.size * 0.35, c.size * 1.3, c.size * 0.7);
    ctx.restore();
  }
  ctx.restore();
}
