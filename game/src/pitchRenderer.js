import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  GOAL,
  PERIMETER_BOARDS,
  PITCH,
  TEAMS,
} from './constants.js';
import { createRng, randChoice, randRange } from './rng.js';

function createSpectators(seed) {
  const rng = createRng(seed + 409);
  const spectators = [];
  const skinTones = ['#f2cbb0', '#e3b08c', '#c88c67', '#9b6446', '#f0c4a0'];
  const neutrals = ['#f4efe6', '#e6c875', '#d97742', '#4c7c9b', '#6d9f71', '#d8a48f'];

  function addRow(y, rowIndex, count, isTop) {
    const startX = 36;
    const endX = CANVAS_WIDTH - 36;
    const step = (endX - startX) / count;
    for (let i = 0; i < count; i++) {
      const x = startX + (i + 0.5) * step + randRange(rng, -4.2, 4.2);
      const isSolarisSide = x < CANVAS_WIDTH * 0.52;
      const teamId = isSolarisSide ? 'solaris' : 'marina';
      const team = TEAMS[teamId];
      const roll = rng();
      let shirt;
      if (roll < 0.44) shirt = team.primary;
      else if (roll < 0.68) shirt = team.secondary;
      else shirt = randChoice(rng, neutrals);

      spectators.push({
        x,
        y: y + randRange(rng, -1.8, 1.8),
        row: rowIndex,
        isTop,
        teamId,
        shirt,
        scarf: roll < 0.6 ? team.secondary : team.primary,
        skin: randChoice(rng, skinTones),
        hair: randChoice(rng, ['#1f1a18', '#3c2516', '#5e3c1f', '#191c24', '#7a5a3a']),
        hasScarf: rng() < 0.42,
        hasFlag: rng() < 0.085,
        phase: randRange(rng, 0, Math.PI * 2),
        size: isTop ? 5.1 + rowIndex * 0.35 : 5.4 + rowIndex * 0.3,
      });
    }
  }

  // Top 3 terraced stadium stand rows
  addRow(24, 0, 74, true);
  addRow(44, 1, 78, true);
  addRow(66, 2, 82, true);

  // Bottom 2 terraced stadium stand rows
  addRow(652, 0, 76, false);
  addRow(676, 1, 78, false);

  // Side end-zone terraced fans behind left (Solaris) and right (Marina) goal aprons
  for (const side of ['left', 'right']) {
    const xBase = side === 'left' ? 18 : CANVAS_WIDTH - 18;
    const teamId = side === 'left' ? 'solaris' : 'marina';
    const team = TEAMS[teamId];
    for (let i = 0; i < 20; i++) {
      const y = 132 + i * 24 + randRange(rng, -3, 3);
      const roll = rng();
      spectators.push({
        x: xBase + randRange(rng, -4, 4),
        y,
        row: 0,
        isTop: side === 'left',
        isSide: true,
        teamId,
        shirt: roll < 0.52 ? team.primary : roll < 0.78 ? team.secondary : randChoice(rng, neutrals),
        scarf: roll < 0.6 ? team.secondary : team.primary,
        skin: randChoice(rng, skinTones),
        hair: randChoice(rng, ['#1f1a18', '#3c2516', '#5e3c1f', '#191c24']),
        hasScarf: rng() < 0.45,
        hasFlag: rng() < 0.14,
        phase: randRange(rng, 0, Math.PI * 2),
        size: 5.2,
      });
    }
  }

  return spectators;
}

function createTurfCanvas(seed) {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = CANVAS_WIDTH;
  off.height = CANVAS_HEIGHT;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  // Lush outer stadium apron turf
  const apronGrad = ctx.createLinearGradient(0, PITCH.top - 16, 0, PITCH.bottom + 18);
  apronGrad.addColorStop(0, '#227238');
  apronGrad.addColorStop(0.5, '#278240');
  apronGrad.addColorStop(1, '#1f6833');
  ctx.fillStyle = apronGrad;
  ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28);

  // Mowed vertical grass stripes across the playing pitch
  const stripeW = PITCH.width / PITCH.stripes;
  for (let i = 0; i < PITCH.stripes; i++) {
    const sx = PITCH.left + i * stripeW;
    ctx.fillStyle = i % 2 === 0 ? '#2f9c4b' : '#39ac56';
    ctx.fillRect(sx, PITCH.top, stripeW + 0.6, PITCH.height);
  }

  // Subtle horizontal cross-cut mow bands
  ctx.fillStyle = 'rgba(255, 248, 214, 0.045)';
  const bandH = PITCH.height / 6;
  for (let row = 0; row < 6; row += 2) {
    ctx.fillRect(PITCH.left, PITCH.top + row * bandH, PITCH.width, bandH);
  }

  // Fine organic turf speckle grain
  const rng = createRng(seed + 911);
  for (let i = 0; i < 3600; i++) {
    const gx = randRange(rng, PITCH.left - 40, PITCH.right + 40);
    const gy = randRange(rng, PITCH.top - 8, PITCH.bottom + 8);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 235, 0.045)' : 'rgba(12, 46, 20, 0.055)';
    ctx.fillRect(gx, gy, 2, 1.5);
  }

  // Subtle golden-hour Mediterranean sunlight diagonal wash
  const sunWash = ctx.createLinearGradient(0, 0, CANVAS_WIDTH * 0.85, CANVAS_HEIGHT * 0.9);
  sunWash.addColorStop(0, 'rgba(255, 224, 146, 0.16)');
  sunWash.addColorStop(0.45, 'rgba(255, 236, 178, 0.05)');
  sunWash.addColorStop(1, 'rgba(18, 42, 34, 0.14)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28);

  // Soft roof canopy shadow along top touchline
  const canopyShadow = ctx.createLinearGradient(0, PITCH.top - 12, 0, PITCH.top + 38);
  canopyShadow.addColorStop(0, 'rgba(14, 28, 26, 0.24)');
  canopyShadow.addColorStop(1, 'rgba(14, 28, 26, 0)');
  ctx.fillStyle = canopyShadow;
  ctx.fillRect(0, PITCH.top - 12, CANVAS_WIDTH, 50);

  return off;
}

export function createPitchRenderer(seed = 7) {
  return {
    spectators: createSpectators(seed),
    turfCanvas: createTurfCanvas(seed),
  };
}

function drawSpectatorRow(ctx, spectators, isTop, state) {
  const excite = state.crowdExcitement;
  const t = state.ambientTime;
  const scoringTeam = state.crowdTeam;

  for (const s of spectators) {
    if (s.isTop !== isTop) continue;
    const fanBoost = s.teamId === scoringTeam ? 1.0 : 0.45;
    const cheer = Math.max(0, excite - 0.2) * fanBoost;
    const wave = Math.sin(t * (cheer > 0.3 ? 11.5 : 2.6) + s.phase);
    const jumpY = cheer > 0.25 ? -Math.abs(wave) * (7.5 + cheer * 6.5) : wave * 0.8;

    const sx = s.x;
    const sy = s.y + jumpY;
    const r = s.size;

    // Seat shadow
    ctx.fillStyle = 'rgba(15, 20, 28, 0.35)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 4, r * 1.05, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Raised arms when cheering
    if (cheer > 0.32) {
      ctx.strokeStyle = s.shirt;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - r * 0.75, sy + 1);
      ctx.lineTo(sx - r * 1.25, sy - r * 1.15 - Math.sin(t * 14 + s.phase) * 2.5);
      ctx.moveTo(sx + r * 0.75, sy + 1);
      ctx.lineTo(sx + r * 1.25, sy - r * 1.15 - Math.cos(t * 14 + s.phase) * 2.5);
      ctx.stroke();

      // Waving scarf held overhead on goals
      if (s.hasScarf) {
        ctx.strokeStyle = s.scarf;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(sx - r * 1.35, sy - r * 1.2);
        ctx.quadraticCurveTo(sx, sy - r * 1.85 + Math.sin(t * 15 + s.phase) * 3, sx + r * 1.35, sy - r * 1.2);
        ctx.stroke();
      }
    }

    // Shoulders / torso
    ctx.fillStyle = s.shirt;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2.2, r * 0.92, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = s.skin;
    ctx.beginPath();
    ctx.arc(sx, sy - r * 0.55, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = s.hair;
    ctx.beginPath();
    ctx.arc(sx, sy - r * 0.72, r * 0.52, Math.PI, Math.PI * 2);
    ctx.fill();

    // Waving supporter flag
    if (s.hasFlag && (cheer > 0.2 || s.phase > 4.2)) {
      const flutter = Math.sin(t * (cheer > 0.3 ? 16 : 5) + s.phase) * (cheer > 0.3 ? 5 : 2);
      const poleTopY = sy - r * 3.1;
      ctx.strokeStyle = '#ece6d8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx + r * 0.9, sy + 1);
      ctx.lineTo(sx + r * 0.9 + flutter * 0.3, poleTopY);
      ctx.stroke();

      ctx.fillStyle = TEAMS[s.teamId].primary;
      ctx.beginPath();
      ctx.moveTo(sx + r * 0.9 + flutter * 0.3, poleTopY);
      ctx.lineTo(sx + r * 0.9 + 14 + flutter, poleTopY + 3);
      ctx.lineTo(sx + r * 0.9 + 12 + flutter * 0.6, poleTopY + 10);
      ctx.lineTo(sx + r * 0.9 + flutter * 0.2, poleTopY + 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = TEAMS[s.teamId].secondary;
      ctx.fillRect(sx + r * 0.9 + 3 + flutter * 0.4, poleTopY + 4, 8, 2.5);
    }
  }

  // Camera flash sparkles during high excitement
  if (excite > 0.65) {
    for (let i = 0; i < 8; i++) {
      const fx = ((i * 173 + Math.floor(t * 22) * 53) % (CANVAS_WIDTH - 120)) + 60;
      const fy = isTop ? 26 + ((i * 29) % 44) : 652 + ((i * 19) % 28);
      const pulse = Math.max(0, Math.sin(t * 24 + i * 2.1));
      if (pulse > 0.65) {
        ctx.fillStyle = `rgba(255, 252, 232, ${(pulse - 0.65) * 2.4})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPerimeterBoards(ctx, y, height) {
  const startX = PITCH.left - 8;
  const totalW = PITCH.width + 16;
  const count = PERIMETER_BOARDS.length;
  const gap = 4;
  const boardW = (totalW - gap * (count - 1)) / count;

  ctx.save();
  ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < count; i++) {
    const b = PERIMETER_BOARDS[i];
    const bx = startX + i * (boardW + gap);

    ctx.fillStyle = b.bg;
    ctx.fillRect(bx, y, boardW, height);

    ctx.fillStyle = b.accent;
    ctx.fillRect(bx, y, 5, height);
    ctx.fillRect(bx + boardW - 5, y, 5, height);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, y + 0.5, boardW - 1, height - 1);

    ctx.fillStyle = b.fg;
    ctx.fillText(b.text, bx + boardW * 0.5, y + height * 0.5 + 0.5);
  }
  ctx.restore();
}

function drawPitchMarkings(ctx, ambientTime) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 253, 245, 0.92)';
  ctx.fillStyle = 'rgba(255, 253, 245, 0.94)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'miter';

  // Outer pitch boundary
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.top);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty areas + 6-yard boxes + penalty spots + D arcs
  const penTop = PITCH.centerY - PITCH.penaltyHeight * 0.5;
  const goalAreaTop = PITCH.centerY - PITCH.goalAreaHeight * 0.5;

  // Left side
  ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
  ctx.strokeRect(PITCH.left, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.left + PITCH.penaltySpotOffset, PITCH.centerY, 62, -0.78, 0.78);
  ctx.stroke();

  // Right side
  ctx.strokeRect(PITCH.right - PITCH.penaltyWidth, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
  ctx.strokeRect(PITCH.right - PITCH.goalAreaWidth, goalAreaTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PITCH.right - PITCH.penaltySpotOffset, PITCH.centerY, 62, Math.PI - 0.78, Math.PI + 0.78);
  ctx.stroke();

  // Corner arcs
  const cr = PITCH.cornerRadius;
  ctx.beginPath();
  ctx.arc(PITCH.left, PITCH.top, cr, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.right, PITCH.top, cr, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.right, PITCH.bottom, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.left, PITCH.bottom, cr, Math.PI * 1.5, Math.PI * 2);
  ctx.stroke();

  // Waving corner flags with shadows
  const corners = [
    { x: PITCH.left, y: PITCH.top, color: '#f6c542' },
    { x: PITCH.right, y: PITCH.top, color: '#63c5ff' },
    { x: PITCH.left, y: PITCH.bottom, color: '#e03524' },
    { x: PITCH.right, y: PITCH.bottom, color: '#f4f1e6' },
  ];
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const wave = Math.sin(ambientTime * 6 + i * 1.7) * 3.2;
    ctx.strokeStyle = 'rgba(12, 32, 16, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + 12, c.y + 6);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, c.y - 20);
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 20);
    ctx.lineTo(c.x + 13, c.y - 16 + wave * 0.5);
    ctx.lineTo(c.x, c.y - 11);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawGoalBaseShadows(ctx) {
  ctx.save();
  // Darkened goal pocket turf & back frame shadow
  ctx.fillStyle = 'rgba(12, 34, 20, 0.28)';
  ctx.fillRect(PITCH.left - GOAL.depth, GOAL.topY, GOAL.depth, GOAL.bottomY - GOAL.topY);
  ctx.fillRect(PITCH.right, GOAL.topY, GOAL.depth, GOAL.bottomY - GOAL.topY);

  // Subtle floor base frame bars
  ctx.strokeStyle = 'rgba(220, 232, 236, 0.58)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(PITCH.left, GOAL.topY);
  ctx.lineTo(PITCH.left - GOAL.depth, GOAL.topY + 6);
  ctx.lineTo(PITCH.left - GOAL.depth, GOAL.bottomY - 6);
  ctx.lineTo(PITCH.left, GOAL.bottomY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(PITCH.right, GOAL.topY);
  ctx.lineTo(PITCH.right + GOAL.depth, GOAL.topY + 6);
  ctx.lineTo(PITCH.right + GOAL.depth, GOAL.bottomY - 6);
  ctx.lineTo(PITCH.right, GOAL.bottomY);
  ctx.stroke();
  ctx.restore();
}

export function drawStadiumAndPitch(ctx, state, renderer) {
  // Warm golden-hour sandstone & terracotta stadium architecture top stand
  const topGrad = ctx.createLinearGradient(0, 0, 0, 108);
  topGrad.addColorStop(0, '#5a3d34');
  topGrad.addColorStop(0.35, '#8c5d43');
  topGrad.addColorStop(0.72, '#4a3d42');
  topGrad.addColorStop(1, '#2a2d37');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, 110);

  // Concrete terraced steps in top stand
  ctx.fillStyle = 'rgba(255, 232, 186, 0.14)';
  ctx.fillRect(0, 28, CANVAS_WIDTH, 3);
  ctx.fillRect(0, 49, CANVAS_WIDTH, 3);
  ctx.fillRect(0, 72, CANVAS_WIDTH, 4);

  // Top fascia wall & golden sunlight trim
  ctx.fillStyle = '#d5b07c';
  ctx.fillRect(0, 86, CANVAS_WIDTH, 9);
  ctx.fillStyle = '#313948';
  ctx.fillRect(0, 95, CANVAS_WIDTH, 17);

  // Bottom stadium stand & warm Mediterranean concrete apron
  const botGrad = ctx.createLinearGradient(0, 616, 0, CANVAS_HEIGHT);
  botGrad.addColorStop(0, '#2a2f3b');
  botGrad.addColorStop(0.25, '#464147');
  botGrad.addColorStop(0.65, '#6d4b3c');
  botGrad.addColorStop(1, '#362728');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, 616, CANVAS_WIDTH, CANVAS_HEIGHT - 616);

  // Pitch turf surface
  if (renderer.turfCanvas) {
    ctx.drawImage(renderer.turfCanvas, 0, 0);
  } else {
    ctx.fillStyle = '#2f9c4b';
    ctx.fillRect(0, PITCH.top - 14, CANVAS_WIDTH, PITCH.height + 28);
  }

  // Terraced end-zone concrete walls behind left & right aprons
  ctx.fillStyle = '#3b3438';
  ctx.fillRect(0, PITCH.top - 14, 34, PITCH.height + 28);
  ctx.fillRect(CANVAS_WIDTH - 34, PITCH.top - 14, 34, PITCH.height + 28);
  ctx.fillStyle = '#c8a371';
  ctx.fillRect(32, PITCH.top - 14, 4, PITCH.height + 28);
  ctx.fillRect(CANVAS_WIDTH - 36, PITCH.top - 14, 4, PITCH.height + 28);

  // Animated spectators on top stand
  drawSpectatorRow(ctx, renderer.spectators, true, state);

  // Perimeter advertising boards (top & bottom touchlines)
  drawPerimeterBoards(ctx, 94, 17);
  drawPerimeterBoards(ctx, 617, 17);

  // Animated spectators on bottom stand
  drawSpectatorRow(ctx, renderer.spectators, false, state);

  // Pitch chalk lines, corner flags & goal pocket shadows
  drawPitchMarkings(ctx, state.ambientTime);
  drawGoalBaseShadows(ctx);
}

function projectGoalPoint(x, y, z) {
  return { sx: x, sy: y - z * 0.86 };
}

function drawSingleGoalNet(ctx, isLeft, ripple) {
  const dir = isLeft ? -1 : 1;
  const lineX = isLeft ? PITCH.left : PITCH.right;
  const backX = lineX + dir * GOAL.depth;
  const topY = GOAL.topY;
  const botY = GOAL.bottomY;
  const barZ = GOAL.crossbarZ;

  function netOffset(y, z, backFactor) {
    if (!ripple || ripple.energy <= 0.004) return { dx: 0, dy: 0 };
    const dy = (y - ripple.impactY) / 48;
    const dz = (z - ripple.impactZ) / 28;
    const dist = Math.sqrt(dy * dy + dz * dz);
    const wave = Math.sin(ripple.phase - dist * 3.1) * Math.exp(-dist * 1.15) * ripple.energy * backFactor;
    return {
      dx: dir * (Math.abs(wave) * 19 + wave * 8),
      dy: wave * 6.5,
    };
  }

  ctx.save();

  // Translucent net body fill for 3D depth readability
  const frontTop = projectGoalPoint(lineX, topY, barZ);
  const frontBot = projectGoalPoint(lineX, botY, barZ);
  const backTopRoof = projectGoalPoint(backX, topY + 6, barZ * 0.78);
  const backBotRoof = projectGoalPoint(backX, botY - 6, barZ * 0.78);
  const backTopFloor = projectGoalPoint(backX, topY + 6, 0);
  const backBotFloor = projectGoalPoint(backX, botY - 6, 0);

  ctx.fillStyle = 'rgba(246, 250, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(frontTop.sx, frontTop.sy);
  ctx.lineTo(backTopRoof.sx, backTopRoof.sy);
  ctx.lineTo(backBotRoof.sx, backBotRoof.sy);
  ctx.lineTo(frontBot.sx, frontBot.sy);
  ctx.closePath();
  ctx.fill();

  // Draw rippling back net & roof net mesh lines
  ctx.strokeStyle = 'rgba(245, 250, 255, 0.64)';
  ctx.lineWidth = 1.25;

  const rows = GOAL.netRows;
  const cols = GOAL.netCols;

  // Back wall vertical & horizontal mesh with physical ripple displacement
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const y = topY + 6 + v * (botY - topY - 12);
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const z = u * barZ * 0.78;
      const off = netOffset(y, z, 0.35 + (1 - Math.abs(u - 0.5) * 1.2) * 0.65);
      const pt = projectGoalPoint(backX + off.dx, y + off.dy, z);
      if (c === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }

  for (let c = 0; c <= cols; c++) {
    const u = c / cols;
    const z = u * barZ * 0.78;
    ctx.beginPath();
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const y = topY + 6 + v * (botY - topY - 12);
      const off = netOffset(y, z, 0.35 + (1 - Math.abs(u - 0.5) * 1.2) * 0.65);
      const pt = projectGoalPoint(backX + off.dx, y + off.dy, z);
      if (r === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }

  // Roof & side netting chords connecting crossbar/posts to back wall
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const yFront = topY + v * (botY - topY);
    const yBack = topY + 6 + v * (botY - topY - 12);
    ctx.beginPath();
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const x = lineX + (backX - lineX) * u;
      const y = yFront + (yBack - yFront) * u;
      const z = barZ * (1 - u * 0.22);
      const off = netOffset(y, z, u);
      const pt = projectGoalPoint(x + off.dx, y + off.dy, z);
      if (c === 0) ctx.moveTo(pt.sx, pt.sy);
      else ctx.lineTo(pt.sx, pt.sy);
    }
    ctx.stroke();
  }

  // Top & bottom side panels
  for (const sideY of [topY, botY]) {
    const backSideY = sideY === topY ? topY + 6 : botY - 6;
    for (let k = 1; k < 5; k++) {
      const u = k / 5;
      const x = lineX + (backX - lineX) * u;
      const y = sideY + (backSideY - sideY) * u;
      const zTop = barZ * (1 - u * 0.22);
      const off = netOffset(y, zTop * 0.5, u);
      const pBot = projectGoalPoint(x + off.dx * 0.4, y, 0);
      const pTop = projectGoalPoint(x + off.dx, y + off.dy, zTop);
      ctx.beginPath();
      ctx.moveTo(pBot.sx, pBot.sy);
      ctx.lineTo(pTop.sx, pTop.sy);
      ctx.stroke();
    }
  }

  // Back support stanchions
  ctx.strokeStyle = 'rgba(204, 214, 224, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(backTopFloor.sx, backTopFloor.sy);
  ctx.lineTo(backTopRoof.sx, backTopRoof.sy);
  ctx.lineTo(frontTop.sx, frontTop.sy);
  ctx.moveTo(backBotFloor.sx, backBotFloor.sy);
  ctx.lineTo(backBotRoof.sx, backBotRoof.sy);
  ctx.lineTo(frontBot.sx, frontBot.sy);
  ctx.stroke();

  // Crisp 3D goal posts & crossbar
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(14, 28, 22, 0.35)';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(lineX, topY);
  ctx.lineTo(frontTop.sx, frontTop.sy);
  ctx.lineTo(frontBot.sx, frontBot.sy);
  ctx.lineTo(lineX, botY);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(lineX, topY);
  ctx.lineTo(frontTop.sx, frontTop.sy);
  ctx.lineTo(frontBot.sx, frontBot.sy);
  ctx.lineTo(lineX, botY);
  ctx.stroke();

  // Warm sunlit highlight on posts & crossbar
  ctx.strokeStyle = '#fff5d1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(frontTop.sx - dir * 1.2, frontTop.sy);
  ctx.lineTo(frontBot.sx - dir * 1.2, frontBot.sy);
  ctx.stroke();

  ctx.restore();
}

export function drawGoalNets(ctx, state) {
  drawSingleGoalNet(ctx, true, state.netRipples.left);
  drawSingleGoalNet(ctx, false, state.netRipples.right);
}

export function drawGoalConfetti(ctx, state) {
  if (!state.confetti || state.confetti.length === 0) return;
  ctx.save();
  for (const c of state.confetti) {
    const alpha = Math.min(1, c.life * 0.9);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size * 0.65, -c.size * 0.35, c.size * 1.3, c.size * 0.7);
    ctx.restore();
  }
  ctx.restore();
}
