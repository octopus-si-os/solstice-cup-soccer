import { CANVAS_HEIGHT, CANVAS_WIDTH, UI_BUTTONS } from './constants.js';
import { hypot } from './physics.js';

const inRect = (x, y, b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

export function getUiHitTarget(x, y, phase, shootoutFinished = false) {
  if (inRect(x, y, UI_BUTTONS.mute)) return 'mute';
  if (phase === 'title') {
    if (inRect(x, y, UI_BUTTONS.kickoff)) return 'kickoff';
    if (inRect(x, y, UI_BUTTONS.shootout)) return 'shootout';
  }
  if (phase === 'fulltime' || (phase === 'shootout' && shootoutFinished)) {
    if (inRect(x, y, UI_BUTTONS.playAgain)) return 'playAgain';
    if (inRect(x, y, UI_BUTTONS.playShootout)) return 'playShootout';
  }
  return null;
}

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  const pointer = { x: CANVAS_WIDTH * 0.5, y: CANVAS_HEIGHT * 0.5, active: false, leftDown: false, rightDown: false };

  let passQueued = false, throughQueued = false, pressQueued = false;
  let slideQueued = false, switchQueued = false, formationQueued = null;
  let shootPressedQueued = false, shootReleasedQueued = false, shootKeyDown = false;
  let hoverTarget = null;

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (CANVAS_WIDTH / Math.max(1, rect.width)),
      y: (ev.clientY - rect.top) * (CANVAS_HEIGHT / Math.max(1, rect.height)),
    };
  }

  const getPhase = () => (callbacks.getPhase ? callbacks.getPhase() : 'playing');
  const isSoDone = () => (callbacks.isShootoutFinished ? callbacks.isShootoutFinished() : false);

  function onKeyDown(ev) {
    const code = ev.code;
    if (code === 'Space' || code === 'Tab' || code.startsWith('Arrow')) ev.preventDefault();
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    if (code === 'KeyM' && !ev.repeat) { if (callbacks.onToggleMute) callbacks.onToggleMute(); return; }

    const phase = getPhase();
    if ((phase === 'title' || phase === 'fulltime' || (phase === 'shootout' && isSoDone())) && code === 'Enter' && !ev.repeat) {
      if (callbacks.onPrimaryAction) callbacks.onPrimaryAction();
      return;
    }

    if (!keys.has(code)) {
      if (code === 'Digit1') formationQueued = '1';
      if (code === 'Digit2') formationQueued = '2';
      if (code === 'Digit3') formationQueued = '3';
      if (code === 'Space') { passQueued = true; slideQueued = true; }
      if (code === 'KeyJ') { passQueued = true; switchQueued = true; }
      if (code === 'Tab') switchQueued = true;
      if (code === 'KeyE') throughQueued = true;
      if (code === 'KeyK') { throughQueued = true; slideQueued = true; }
      if (code === 'KeyQ') pressQueued = true;
      if (code === 'KeyL' || code === 'KeyX') { shootPressedQueued = true; shootKeyDown = true; }
    }
    keys.add(code);
  }

  function onKeyUp(ev) {
    const code = ev.code;
    keys.delete(code);
    if ((code === 'KeyL' || code === 'KeyX') && shootKeyDown && !keys.has('KeyL') && !keys.has('KeyX')) {
      shootKeyDown = false;
      shootReleasedQueued = true;
    }
  }

  function onPointerMove(ev) {
    const pos = toCanvasCoords(ev);
    pointer.x = pos.x; pointer.y = pos.y; pointer.active = true;
    hoverTarget = getUiHitTarget(pos.x, pos.y, getPhase(), isSoDone());
    canvas.style.cursor = hoverTarget ? 'pointer' : 'crosshair';
  }

  function onPointerDown(ev) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    const pos = toCanvasCoords(ev);
    pointer.x = pos.x; pointer.y = pos.y; pointer.active = true;

    const hit = getUiHitTarget(pos.x, pos.y, getPhase(), isSoDone());
    if (hit === 'mute') { if (callbacks.onToggleMute) callbacks.onToggleMute(); return; }
    if (hit === 'kickoff' || hit === 'playAgain') { if (callbacks.onPrimaryAction) callbacks.onPrimaryAction(); return; }
    if (hit === 'shootout' || hit === 'playShootout') { if (callbacks.onShootoutAction) callbacks.onShootoutAction(); return; }

    if (ev.button === 2) { pointer.rightDown = true; throughQueued = true; }
    else if (ev.button === 0) { pointer.leftDown = true; passQueued = true; switchQueued = true; }
  }

  function onPointerUp(ev) {
    if (ev.button === 2) pointer.rightDown = false;
    if (ev.button === 0) pointer.leftDown = false;
  }

  function onBlur() {
    keys.clear(); pointer.leftDown = false; pointer.rightDown = false; shootKeyDown = false;
  }

  const onContextMenu = (ev) => ev.preventDefault();
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function sampleFrame(activePlayer) {
    let moveX = 0, moveY = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

    if (moveX === 0 && moveY === 0 && pointer.leftDown && activePlayer) {
      const dx = pointer.x - activePlayer.x, dy = pointer.y - activePlayer.y, d = hypot(dx, dy);
      if (d > 18) { moveX = dx / d; moveY = dy / d; }
    }

    let aimX = moveX, aimY = moveY;
    if (aimX === 0 && aimY === 0 && pointer.active && activePlayer) {
      const dx = pointer.x - activePlayer.x, dy = pointer.y - activePlayer.y, d = hypot(dx, dy);
      if (d > 14) { aimX = dx / d; aimY = dy / d; }
    }

    const snap = {
      moveX, moveY, aimX, aimY,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      finesseHeld: keys.has('KeyE'),
      passHeld: keys.has('Space') || keys.has('KeyJ'),
      passTriggered: passQueued, throughTriggered: throughQueued,
      pressTriggered: pressQueued, slideTriggered: slideQueued,
      switchTriggered: switchQueued, formationKey: formationQueued,
      shootPressed: shootPressedQueued, shootHeld: shootKeyDown, shootReleased: shootReleasedQueued,
      pointerX: pointer.x, pointerY: pointer.y, pointerActive: pointer.active, hoverTarget,
    };
    passQueued = throughQueued = pressQueued = slideQueued = switchQueued = false;
    shootPressedQueued = shootReleasedQueued = false;
    formationQueued = null;
    return snap;
  }

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  return { sampleFrame, destroy, getHoverTarget: () => hoverTarget };
}
