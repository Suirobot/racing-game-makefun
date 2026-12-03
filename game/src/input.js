// Keyboard and pointer input. The keyboard drives the car (arrows or WASD,
// Space drifts, Shift boosts); a held pointer steers toward itself for mouse
// players. Enter or a click starts and restarts. Nothing here knows the rules:
// it only fills the shared input object race.js reads.
import { PHASE_FINISHED, PHASE_TITLE, startRace } from './race.js';

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'boost', ShiftRight: 'boost',
};

/** Attach input to a canvas and a race; returns the live input object the race reads for the player. */
export function attachInput(canvas, race, onRestart) {
  const held = { up: false, down: false, left: false, right: false, drift: false, boost: false };
  const pointer = { active: false, x: 0 };
  const input = race.playerInput;

  function refresh() {
    input.throttle = (held.up ? 1 : 0) + (held.down ? -1 : 0);
    input.steer = (held.right ? 1 : 0) + (held.left ? -1 : 0);
    if (pointer.active && input.steer === 0) {
      const mid = canvas.clientWidth / 2;
      const dx = pointer.x - mid;
      if (Math.abs(dx) > 24) input.steer = Math.max(-1, Math.min(1, dx / (mid * 0.7)));
      input.throttle = 1;
    }
    input.drift = held.drift;
    input.boost = held.boost;
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      if (race.phase === PHASE_TITLE) startRace(race);
      else if (race.phase === PHASE_FINISHED) onRestart();
      return;
    }
    if (event.code === 'KeyR' && race.phase === PHASE_FINISHED) { onRestart(); return; }
    const name = KEYS[event.code];
    if (name === undefined) return;
    held[name] = true;
    refresh();
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYS[event.code];
    if (name === undefined) return;
    held[name] = false;
    refresh();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (race.phase === PHASE_TITLE) { startRace(race); return; }
    if (race.phase === PHASE_FINISHED) { onRestart(); return; }
    pointer.active = true;
    pointer.x = event.clientX;
    refresh();
  });
  canvas.addEventListener('pointermove', (event) => {
    pointer.x = event.clientX;
    if (pointer.active) refresh();
  });
  window.addEventListener('pointerup', () => {
    pointer.active = false;
    refresh();
  });
  return input;
}
