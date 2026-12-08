import { createMatchAudio } from './audio.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, MATCH_RULES, UI_BUTTONS } from './constants.js';
import { drawBallAndTrails, drawPlayers, drawTacticalOverlays } from './entityRenderer.js';
import { drawBroadcastHud, drawFullTimeOverlay, drawGoalBanner, drawTitleOverlay } from './hudRenderer.js';
import { createInputController } from './input.js';
import {
  buildShowcaseScenario, createMatchState, finishMatch, formatMatchClock,
  resetMatch, setTeamFormation, setupDirectFreeKick, startMatch, startShootout, stepMatch,
} from './match.js';
import { createPitchRenderer, drawGoalConfetti, drawGoalNets, drawStadiumAndPitch } from './pitchRenderer.js';
import { drawShootoutScene } from './shootout.js';

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  return { shot, seed: Number.isFinite(seedRaw) && seedRaw > 0 ? Math.floor(seedRaw) : 7 };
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
    ctx.translate(Math.sin(state.ambientTime * 55) * mag, Math.cos(state.ambientTime * 48) * mag * 0.7);
  }

  if (state.phase === 'shootout') {
    drawShootoutScene(ctx, state, hoverTarget, audioMuted);
    ctx.restore();
    return;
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

  // Deterministic showcase mode (`?shot=cover|buildup|goal|shootout`)
  if (shot) {
    const state = buildShowcaseScenario(shot, seed);
    renderFrame(ctx, state, pitchRenderer, false, null);
    window.__shotReady = true;
    if (statusEl) {
      statusEl.textContent = shot === 'shootout'
        ? `Solstice Cup shootout: Solaris ${state.shootout.score.solaris} - ${state.shootout.score.marina} Marina`
        : `Solstice Cup showcase ${shot}: Solaris ${state.stats.solaris.score} - ${state.stats.marina.score} Marina (${formatMatchClock(state.matchClockReal)})`;
    }
    window.__SOLSTICE_DEBUG__ = { mode: 'shot', shot, getState: () => state, getButtons: () => UI_BUTTONS };
    return;
  }

  const state = createMatchState(seed);
  let lastStatusAnnounce = '';

  const input = createInputController(canvas, {
    getPhase: () => state.phase,
    isShootoutFinished: () => Boolean(state.shootout && state.shootout.subphase === 'finished'),
    onUserGesture: () => audio.unlock(),
    onToggleMute: () => audio.toggleMute(),
    onPrimaryAction: () => {
      const evs = [];
      if (state.phase === 'title') startMatch(state, evs);
      else if (state.phase === 'fulltime' || state.phase === 'shootout') {
        resetMatch(state, state.seed + 1);
        evs.push({ type: 'whistle', kind: 'kickoff' });
      }
      audio.handleMatchEvents(evs);
    },
    onShootoutAction: () => {
      const evs = [];
      startShootout(state, evs);
      audio.handleMatchEvents(evs);
    },
  });

  function announceStatus() {
    if (!statusEl) return;
    const summary = state.phase === 'shootout' && state.shootout
      ? `shootout · RD ${state.shootout.round} · Solaris ${state.shootout.score.solaris} - ${state.shootout.score.marina} Marina`
      : `${state.phase} · Solaris ${state.stats.solaris.score} - ${state.stats.marina.score} Marina · ${formatMatchClock(state.matchClockReal)}`;
    if (summary !== lastStatusAnnounce) { lastStatusAnnounce = summary; statusEl.textContent = summary; }
  }

  window.__SOLSTICE_DEBUG__ = {
    mode: 'live',
    getState: () => state,
    getButtons: () => UI_BUTTONS,
    startMatch: () => { const evs = []; startMatch(state, evs); audio.handleMatchEvents(evs); return state.phase; },
    startShootout: () => { const evs = []; startShootout(state, evs); audio.handleMatchEvents(evs); return state.phase; },
    setFormation: (id) => setTeamFormation(state, 'solaris', id),
    setupFreeKick: () => { const evs = []; setupDirectFreeKick(state, 'solaris', 940, 290, evs); audio.handleMatchEvents(evs); return state.phase; },
    fastForwardToFullTime: (allowShootout = true) => {
      const evs = []; finishMatch(state, evs, allowShootout); audio.handleMatchEvents(evs); announceStatus(); return state.phase;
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
      const events = stepMatch(state, input.sampleFrame(activePlayer), MATCH_RULES.fixedDt);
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
