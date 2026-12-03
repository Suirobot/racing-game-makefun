// Boot and the frame loop: size the canvas to the window (letterboxed to the
// 1280x720 logical view), run the race in fixed steps whatever the display's
// refresh rate, and draw. With ?shot=<scene> the game stages that scene from
// shots.js, draws a single frame and flags window.__shotReady — that is how
// the screenshots in the entry were taken, in this same browser code.
import { STEP, VIEW } from './config.js';
import { attachInput } from './input.js';
import { makeRace, stepRace } from './race.js';
import { makeRenderer } from './render.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let race = makeRace(1);
let renderer = makeRenderer(race.track);
const audio = makeAudio();

function restart() {
  race = makeRace(1);
  renderer = makeRenderer(race.track);
  attachInput(canvas, race, restart);
}

attachInput(canvas, race, restart);
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

/** Draw the race scaled so the 1280x720 logical view fits the window. */
function draw(dt) {
  const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#171310';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate((canvas.width - VIEW.width * scale) / 2, (canvas.height - VIEW.height * scale) / 2);
  ctx.scale(scale, scale);
  renderer.draw(ctx, race, dt);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot !== null) {
  const seed = Number(params.get('seed') ?? '1') || 1;
  race = makeRace(seed);
  renderer = makeRenderer(race.track);
  stageShot(shot, race);
  draw(STEP);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  let lastCount = -1;
  let announcedFinish = false;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 6) {
      const before = race.phase;
      stepRace(race);
      acc -= STEP;
      steps += 1;
      if (race.phase === 'countdown') {
        const n = Math.ceil(3.2 - race.phaseTime);
        if (n !== lastCount && n >= 0) { lastCount = n; audio.countBeep(n === 0); }
      }
      if (before !== 'finished' && race.phase === 'finished' && !announcedFinish) {
        announcedFinish = true;
        audio.finishJingle();
        status.textContent = 'Race finished. Press Enter to race again.';
      }
    }
    draw(dt);
    audio.update(race.cars[0], race.phase === 'racing');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
