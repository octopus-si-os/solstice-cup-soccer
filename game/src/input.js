import { CANVAS_HEIGHT, CANVAS_WIDTH, UI_BUTTONS } from './constants.js';
import { hypot } from './physics.js';

export function getUiHitTarget(x, y, phase) {
  if (
    x >= UI_BUTTONS.mute.x &&
    x <= UI_BUTTONS.mute.x + UI_BUTTONS.mute.w &&
    y >= UI_BUTTONS.mute.y &&
    y <= UI_BUTTONS.mute.y + UI_BUTTONS.mute.h
  ) {
    return 'mute';
  }
  if (
    phase === 'title' &&
    x >= UI_BUTTONS.kickoff.x &&
    x <= UI_BUTTONS.kickoff.x + UI_BUTTONS.kickoff.w &&
    y >= UI_BUTTONS.kickoff.y &&
    y <= UI_BUTTONS.kickoff.y + UI_BUTTONS.kickoff.h
  ) {
    return 'kickoff';
  }
  if (
    phase === 'fulltime' &&
    x >= UI_BUTTONS.playAgain.x &&
    x <= UI_BUTTONS.playAgain.x + UI_BUTTONS.playAgain.w &&
    y >= UI_BUTTONS.playAgain.y &&
    y <= UI_BUTTONS.playAgain.y + UI_BUTTONS.playAgain.h
  ) {
    return 'playAgain';
  }
  return null;
}

export function createInputController(canvas, callbacks) {
  const keys = new Set();
  const pointer = {
    x: CANVAS_WIDTH * 0.5,
    y: CANVAS_HEIGHT * 0.5,
    active: false,
    leftDown: false,
    rightDown: false,
  };

  let passQueued = false;
  let throughQueued = false;
  let pressQueued = false;
  let shootPressedQueued = false;
  let shootReleasedQueued = false;
  let shootKeyDown = false;
  let hoverTarget = null;

  function toCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / Math.max(1, rect.width);
    const scaleY = CANVAS_HEIGHT / Math.max(1, rect.height);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function onKeyDown(event) {
    const code = event.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      event.preventDefault();
    }

    if (callbacks.onUserGesture) callbacks.onUserGesture();

    if (code === 'KeyM' && !event.repeat) {
      if (callbacks.onToggleMute) callbacks.onToggleMute();
      return;
    }

    const phase = callbacks.getPhase ? callbacks.getPhase() : 'playing';
    if ((phase === 'title' || phase === 'fulltime') && (code === 'Enter' || code === 'Space') && !event.repeat) {
      if (callbacks.onPrimaryAction) callbacks.onPrimaryAction();
      return;
    }

    if (!keys.has(code)) {
      if (code === 'Space' || code === 'KeyJ') passQueued = true;
      if (code === 'KeyE' || code === 'KeyK') throughQueued = true;
      if (code === 'KeyQ') pressQueued = true;
      if (code === 'KeyL' || code === 'KeyX') {
        shootPressedQueued = true;
        shootKeyDown = true;
      }
    }
    keys.add(code);
  }

  function onKeyUp(event) {
    const code = event.code;
    keys.delete(code);
    if (code === 'KeyL' || code === 'KeyX') {
      if (shootKeyDown && !keys.has('KeyL') && !keys.has('KeyX')) {
        shootKeyDown = false;
        shootReleasedQueued = true;
      }
    }
  }

  function onPointerMove(event) {
    const pos = toCanvasCoords(event);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.active = true;
    const phase = callbacks.getPhase ? callbacks.getPhase() : 'playing';
    hoverTarget = getUiHitTarget(pos.x, pos.y, phase);
    canvas.style.cursor = hoverTarget ? 'pointer' : 'crosshair';
  }

  function onPointerDown(event) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    const pos = toCanvasCoords(event);
    pointer.x = pos.x;
    pointer.y = pos.y;
    pointer.active = true;

    const phase = callbacks.getPhase ? callbacks.getPhase() : 'playing';
    const hit = getUiHitTarget(pos.x, pos.y, phase);
    if (hit === 'mute') {
      if (callbacks.onToggleMute) callbacks.onToggleMute();
      return;
    }
    if (hit === 'kickoff' || hit === 'playAgain') {
      if (callbacks.onPrimaryAction) callbacks.onPrimaryAction();
      return;
    }

    if (event.button === 2) {
      pointer.rightDown = true;
      throughQueued = true;
    } else if (event.button === 0) {
      pointer.leftDown = true;
      passQueued = true;
    }
  }

  function onPointerUp(event) {
    if (event.button === 2) pointer.rightDown = false;
    if (event.button === 0) pointer.leftDown = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onBlur() {
    keys.clear();
    pointer.leftDown = false;
    pointer.rightDown = false;
    shootKeyDown = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  function sampleFrame(activePlayer) {
    let moveX = 0;
    let moveY = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveY -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveY += 1;

    // Mouse steering when holding left button without keyboard directions
    if (moveX === 0 && moveY === 0 && pointer.leftDown && activePlayer) {
      const dx = pointer.x - activePlayer.x;
      const dy = pointer.y - activePlayer.y;
      const d = hypot(dx, dy);
      if (d > 18) {
        moveX = dx / d;
        moveY = dy / d;
      }
    }

    let aimX = moveX;
    let aimY = moveY;
    if (aimX === 0 && aimY === 0 && pointer.active && activePlayer) {
      const dx = pointer.x - activePlayer.x;
      const dy = pointer.y - activePlayer.y;
      const d = hypot(dx, dy);
      if (d > 14) {
        aimX = dx / d;
        aimY = dy / d;
      }
    }

    const snapshot = {
      moveX,
      moveY,
      aimX,
      aimY,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      passTriggered: passQueued,
      throughTriggered: throughQueued,
      pressTriggered: pressQueued,
      shootPressed: shootPressedQueued,
      shootHeld: shootKeyDown,
      shootReleased: shootReleasedQueued,
      hoverTarget,
    };

    passQueued = false;
    throughQueued = false;
    pressQueued = false;
    shootPressedQueued = false;
    shootReleasedQueued = false;
    return snapshot;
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
