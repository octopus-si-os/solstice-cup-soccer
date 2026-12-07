import { createMatchAudio } from './audio.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, MATCH_RULES, UI_BUTTONS } from './constants.js';
import { drawBallAndTrails, drawPlayers, drawTacticalOverlays } from './entityRenderer.js';
import { drawBroadcastHud, drawFullTimeOverlay, drawGoalBanner, drawTitleOverlay } from './hudRenderer.js';
import { createInputController } from './input.js';
import {
  buildShowcaseScenario,
  createMatchState,
  finishMatch,
  formatMatchClock,
  resetMatch,
  startMatch,
  stepMatch,
} from './match.js';
import { createPitchRenderer, drawGoalConfetti, drawGoalNets, drawStadiumAndPitch } from './pitchRenderer.js';

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  const seed = Number.isFinite(seedRaw) && seedRaw > 0 ? Math.floor(seedRaw) : 7;
  return { shot, seed };
}

function configureCanvasDpr(canvas, ctx) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(CANVAS_WIDTH * dpr);
  canvas.height = Math.round(CANVAS_HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderFrame(ctx, state, pitchRenderer, audioMuted, hoverTarget) {
  ctx.save();
  if (state.cameraShake > 0.01) {
    const mag = state.cameraShake * 5;
    const ox = Math.sin(state.ambientTime * 55) * mag;
    const oy = Math.cos(state.ambientTime * 48) * mag * 0.7;
    ctx.translate(ox, oy);
  }

  drawStadiumAndPitch(ctx, state, pitchRenderer);
  drawTacticalOverlays(ctx, state);
  drawPlayers(ctx, state);
  drawBallAndTrails(ctx, state);
  drawGoalNets(ctx, state);
  drawGoalConfetti(ctx, state);
  ctx.restore();

  drawBroadcastHud(ctx, state, audioMuted);
  drawGoalBanner(ctx, state);
  drawTitleOverlay(ctx, state, hoverTarget);
  drawFullTimeOverlay(ctx, state, hoverTarget);
}

export function bootstrapGame() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { shot, seed } = readParams();
  configureCanvasDpr(canvas, ctx);
  window.addEventListener('resize', () => configureCanvasDpr(canvas, ctx));

  const pitchRenderer = createPitchRenderer(seed);
  const audio = createMatchAudio();

  // Deterministic showcase mode for screenshots (`?shot=cover|buildup|goal|fulltime`)
  if (shot) {
    const state = buildShowcaseScenario(shot, seed);
    renderFrame(ctx, state, pitchRenderer, false, null);
    window.__shotReady = true;
    if (statusEl) {
      statusEl.textContent = `Solstice Cup showcase ${shot}: Solaris ${state.stats.solaris.score} - ${state.stats.marina.score} Marina (${formatMatchClock(state.matchClockReal)})`;
    }
    window.__SOLSTICE_DEBUG__ = {
      mode: 'shot',
      shot,
      getState: () => state,
      getButtons: () => UI_BUTTONS,
    };
    return;
  }

  const state = createMatchState(seed);
  let lastStatusAnnounce = '';

  const input = createInputController(canvas, {
    getPhase: () => state.phase,
    onUserGesture: () => audio.unlock(),
    onToggleMute: () => audio.toggleMute(),
    onPrimaryAction: () => {
      const evs = [];
      if (state.phase === 'title') {
        startMatch(state, evs);
      } else if (state.phase === 'fulltime') {
        resetMatch(state, state.seed + 1);
        evs.push({ type: 'whistle', kind: 'kickoff' });
      }
      audio.handleMatchEvents(evs);
    },
  });

  function announceStatus() {
    if (!statusEl) return;
    const summary = `${state.phase} · Solaris ${state.stats.solaris.score} - ${state.stats.marina.score} Marina · ${formatMatchClock(state.matchClockReal)}`;
    if (summary !== lastStatusAnnounce) {
      lastStatusAnnounce = summary;
      statusEl.textContent = summary;
    }
  }

  window.__SOLSTICE_DEBUG__ = {
    mode: 'live',
    getState: () => state,
    getButtons: () => UI_BUTTONS,
    fastForwardToFullTime: () => {
      const evs = [];
      finishMatch(state, evs);
      audio.handleMatchEvents(evs);
      announceStatus();
      return state.phase;
    },
    isMuted: () => audio.isMuted(),
  };

  let lastTime = performance.now();
  let accumulator = 0;

  function loop(now) {
    const frameDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += frameDt;

    while (accumulator >= MATCH_RULES.fixedDt) {
      const activePlayer = state.players.find((p) => p.id === state.activePlayerId);
      const sampled = input.sampleFrame(activePlayer);
      const events = stepMatch(state, sampled, MATCH_RULES.fixedDt);
      audio.handleMatchEvents(events);
      accumulator -= MATCH_RULES.fixedDt;
    }

    renderFrame(ctx, state, pitchRenderer, audio.isMuted(), input.getHoverTarget());
    announceStatus();
    requestAnimationFrame(loop);
  }

  renderFrame(ctx, state, pitchRenderer, audio.isMuted(), null);
  announceStatus();
  requestAnimationFrame(loop);
}

bootstrapGame();
