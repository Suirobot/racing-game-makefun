// The renderer: the whole circuit is painted once onto an offscreen canvas
// (dirt, scrub, rocks, a lava lake in the infield, kerbs, the start gantry),
// then each frame blits the camera's slice of it, draws the cars with their
// drift smoke, and lays the HUD on top — lap counter, position, race clock,
// a big speed readout, the nitro gauge and a minimap. The HUD never covers
// the middle of the road: panels live in the corners, the speedo low-right.
import { CAR, FONT, GRID, PALETTE, RACE, VIEW } from './config.js';
import { countdownLeft, formatTime, playerPosition, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE } from './race.js';
import { seeded } from './ai.js';

const WORLD = { minX: -1850, minY: -1400, w: 3700, h: 2800 };
const CAMERA_SCALE = 0.82; // canvas pixels per world unit at 1280x720

/** Paint the static world once. Deterministic: the scatter uses seeded noise. */
function paintWorld(track) {
  const c = document.createElement('canvas');
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext('2d');
  const X = (x) => x - WORLD.minX;
  const Y = (y) => y - WORLD.minY;

  g.fillStyle = PALETTE.dirt;
  g.fillRect(0, 0, c.width, c.height);
  // Mottled soil: hundreds of soft ellipses in two darker and one lighter tone.
  for (let i = 0; i < 900; i += 1) {
    const x = seeded(i * 3 + 1) * c.width;
    const y = seeded(i * 3 + 2) * c.height;
    const r = 18 + seeded(i * 3 + 3) * 70;
    g.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.10)' : (i % 3 === 1 ? PALETTE.dirtDark : 'rgba(255,214,150,0.05)');
    g.beginPath();
    g.ellipse(x, y, r, r * 0.6, seeded(i) * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Scrub patches, kept off the road by testing the nearest coarse sample.
  for (let i = 0; i < 260; i += 1) {
    const x = seeded(i * 5 + 11) * c.width + WORLD.minX;
    const y = seeded(i * 5 + 12) * c.height + WORLD.minY;
    if (nearRoad(track, x, y, 150)) continue;
    g.fillStyle = PALETTE.grass;
    g.beginPath();
    g.ellipse(X(x), Y(y), 26 + seeded(i) * 42, 16 + seeded(i * 2) * 26, seeded(i * 7) * 3, 0, Math.PI * 2);
    g.fill();
  }
  // The lava lake in the infield: a glowing blob the whole field can see from the far side.
  g.save();
  g.translate(X(60), Y(120));
  g.fillStyle = PALETTE.lava;
  g.beginPath();
  for (let k = 0; k <= 14; k += 1) {
    const a = (k / 14) * Math.PI * 2;
    const r = 300 + seeded(k * 9 + 4) * 130;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r * 0.72;
    if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fill();
  g.fillStyle = PALETTE.lavaHot;
  g.beginPath();
  g.ellipse(0, 0, 170, 105, 0.4, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Rocks scattered outside the road.
  for (let i = 0; i < 130; i += 1) {
    const x = seeded(i * 7 + 21) * c.width + WORLD.minX;
    const y = seeded(i * 7 + 22) * c.height + WORLD.minY;
    if (nearRoad(track, x, y, 130)) continue;
    const r = 7 + seeded(i * 3) * 20;
    g.fillStyle = PALETTE.rock;
    g.beginPath();
    g.ellipse(X(x), Y(y), r, r * 0.75, seeded(i) * 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.beginPath();
    g.ellipse(X(x) - r * 0.25, Y(y) - r * 0.25, r * 0.5, r * 0.35, 0, 0, Math.PI * 2);
    g.fill();
  }

  drawRoad(g, track, X, Y);
  return c;
}

/** True when (x,y) is within `clear` of any coarse centreline sample. */
function nearRoad(track, x, y, clear) {
  for (let i = 0; i < track.count; i += 24) {
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    if (dx * dx + dy * dy < clear * clear) return true;
  }
  return false;
}

/** Road surface, kerbs, edge lines and the chequered start line, in world space. */
function drawRoad(g, track, X, Y) {
  const path = () => {
    g.beginPath();
    for (let i = 0; i <= track.count; i += 2) {
      const idx = i % track.count;
      if (i === 0) g.moveTo(X(track.xs[idx]), Y(track.ys[idx]));
      else g.lineTo(X(track.xs[idx]), Y(track.ys[idx]));
    }
    g.closePath();
  };
  // Soft dark shoulder, then the tarmac itself.
  g.lineJoin = 'round';
  g.strokeStyle = PALETTE.tarmacEdge;
  g.lineWidth = track.half * 2 + 26;
  path(); g.stroke();
  g.strokeStyle = PALETTE.tarmac;
  g.lineWidth = track.half * 2;
  path(); g.stroke();
  // Centre dashes, faint, so speed reads against the road.
  g.strokeStyle = 'rgba(232,226,212,0.20)';
  g.lineWidth = 5;
  g.setLineDash([46, 60]);
  path(); g.stroke();
  g.setLineDash([]);
  // Kerbs: alternating red and white blocks hugging both edges on the bends.
  for (let i = 0; i < track.count; i += 6) {
    const h = track.heading[i];
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    g.fillStyle = (i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    for (const sideSign of [-1, 1]) {
      const cx = track.xs[i] + nx * sideSign * (track.half + 4);
      const cy = track.ys[i] + ny * sideSign * (track.half + 4);
      g.save();
      g.translate(X(cx), Y(cy));
      g.rotate(h);
      g.fillRect(-13, -6, 26, 12);
      g.restore();
    }
  }
  // The start/finish line: two rows of chequers across the road at sample 0.
  const h0 = track.heading[0];
  const nx = -Math.sin(h0);
  const ny = Math.cos(h0);
  const cell = (track.half * 2) / 8;
  for (let row = 0; row < 2; row += 1) {
    for (let k = 0; k < 8; k += 1) {
      const off = -track.half + cell * (k + 0.5);
      g.fillStyle = (row + k) % 2 === 0 ? '#111' : '#f4f1e8';
      g.save();
      g.translate(X(track.xs[0] + nx * off + Math.cos(h0) * row * cell), Y(track.ys[0] + ny * off + Math.sin(h0) * row * cell));
      g.rotate(h0);
      g.fillRect(-cell / 2, -cell / 2, cell, cell);
      g.restore();
    }
  }
  // Start gantry: two posts and a banner over the line.
  g.fillStyle = '#241d16';
  for (const sideSign of [-1, 1]) {
    g.fillRect(X(track.xs[0] + nx * sideSign * (track.half + 22)) - 7, Y(track.ys[0] + ny * sideSign * (track.half + 22)) - 7, 14, 14);
  }
  g.save();
  g.translate(X(track.xs[0]), Y(track.ys[0]));
  g.rotate(h0);
  g.fillStyle = '#241d16';
  g.fillRect(-14, -track.half - 30, 28, track.half * 2 + 60);
  g.fillStyle = PALETTE.gold;
  g.font = `bold 25px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.rotate(Math.PI / 2);
  g.fillText('VOLCANO RIDGE', 0, 2);
  g.restore();
  g.restore();
}

/** One car: shadow, body with a centre stripe, cockpit, nose cone and wheels. */
function drawCar(g, car, isPlayer) {
  const def = GRID[car.slot];
  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.heading);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(3, 5, CAR.length * 0.55, CAR.width * 0.62, 0, 0, Math.PI * 2);
  g.fill();
  // Wheels first, the front pair turned with the steering.
  g.fillStyle = '#14161a';
  for (const [wx, wy] of [[15, -13], [15, 13], [-15, -13], [-15, 13]]) {
    g.save();
    g.translate(wx, wy);
    if (wx > 0) g.rotate(car.steerVis * 0.4);
    g.fillRect(-6, -3.4, 12, 6.8);
    g.restore();
  }
  // Body.
  g.fillStyle = def.colour;
  roundRect(g, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 8);
  g.fill();
  g.strokeStyle = def.dark;
  g.lineWidth = 2.5;
  g.stroke();
  // Nose taper and tail wing.
  g.fillStyle = def.dark;
  g.beginPath();
  g.moveTo(CAR.length / 2 - 12, -CAR.width / 2 + 3);
  g.lineTo(CAR.length / 2 + 2, 0);
  g.lineTo(CAR.length / 2 - 12, CAR.width / 2 - 3);
  g.closePath();
  g.fill();
  g.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 3, 7, CAR.width + 6);
  // Centre stripe and cockpit.
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillRect(-CAR.length / 2 + 6, -2.6, CAR.length - 20, 5.2);
  g.fillStyle = '#1b2430';
  g.beginPath();
  g.ellipse(-3, 0, 9.5, 7.6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#dfe9f5';
  g.beginPath();
  g.ellipse(-3, 0, 4.6, 3.8, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  if (isPlayer) {
    // A floating marker so the player can always find their car in a pack.
    g.save();
    g.translate(car.x, car.y - 44);
    g.fillStyle = PALETTE.gold;
    g.beginPath();
    g.moveTo(0, 10);
    g.lineTo(-9, -4);
    g.lineTo(9, -4);
    g.closePath();
    g.fill();
    g.restore();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The full renderer: build once with the race's track, then draw(ctx, race) per frame. */
export function makeRenderer(track) {
  const world = paintWorld(track);
  const particles = [];
  let camX = 0;
  let camY = 0;
  let camInit = false;

  function spawnSmoke(car, dt) {
    if (car.smoke <= 0) return;
    car._emit = (car._emit ?? 0) + car.smoke * dt;
    while (car._emit >= 1) {
      car._emit -= 1;
      particles.push({
        x: car.x - Math.cos(car.heading) * 16 + (Math.random() - 0.5) * 10,
        y: car.y - Math.sin(car.heading) * 16 + (Math.random() - 0.5) * 10,
        life: 0.7 + Math.random() * 0.4,
        age: 0,
        size: 7 + Math.random() * 8,
      });
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }

  function draw(ctx, race, dt) {
    const player = race.cars[0];
    // Camera: follow the player with a look-ahead along the velocity.
    const tx = player.x + player.vx * 0.42;
    const ty = player.y + player.vy * 0.42;
    if (!camInit) { camX = tx; camY = ty; camInit = true; }
    const ease = 1 - Math.pow(0.0015, dt);
    camX += (tx - camX) * ease;
    camY += (ty - camY) * ease;

    ctx.fillStyle = PALETTE.dirt;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(CAMERA_SCALE, CAMERA_SCALE);
    ctx.translate(-camX, -camY);
    ctx.drawImage(world, WORLD.minX, WORLD.minY);

    for (const car of race.cars) spawnSmoke(car, dt);
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) { particles.splice(i, 1); continue; }
      const a = 0.34 * (1 - p.age / p.life);
      ctx.fillStyle = `rgba(226,220,208,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + p.age * 26, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rivals first, the player last so it is never hidden under a rival.
    for (const car of race.cars) if (car.slot !== 0) drawCar(ctx, car, false);
    drawCar(ctx, player, true);
    ctx.restore();

    drawHud(ctx, race);
  }

  return { draw };
}

/** Corner panels, speedo, countdown, title and results — everything not in the world. */
function drawHud(ctx, race) {
  const player = race.cars[0];
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position, the two numbers a driver checks most.
  panel(ctx, 18, 18, 252, 96);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 40px ${FONT}`;
  ctx.textAlign = 'left';
  const lapShown = Math.min(player.lap, RACE.laps);
  ctx.fillText(`LAP ${lapShown}/${RACE.laps}`, 36, 62);
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`P${playerPosition(race)} of ${RACE.cars}`, 36, 98);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `17px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(race.raceTime), 254, 98);

  drawMinimap(ctx, race);
  drawSpeedo(ctx, player);

  if (race.phase === PHASE_COUNTDOWN) drawCountdown(ctx, race);
  if (race.phase === PHASE_TITLE) drawTitle(ctx);
  if (race.phase === PHASE_FINISHED) drawResults(ctx, race);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,239,228,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** The minimap: the whole ridge in a top-right panel, cars as coloured dots. */
function drawMinimap(ctx, race) {
  const x = VIEW.width - 238;
  const y = 18;
  const w = 220;
  const h = 158;
  panel(ctx, x, y, w, h);
  const track = race.track;
  const sx = (wx) => x + 14 + ((wx + 1850) / 3700) * (w - 28);
  const sy = (wy) => y + 12 + ((wy + 1400) / 2800) * (h - 24);
  ctx.strokeStyle = 'rgba(245,239,228,0.85)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 6) {
    const idx = i % track.count;
    if (i === 0) ctx.moveTo(sx(track.xs[idx]), sy(track.ys[idx]));
    else ctx.lineTo(sx(track.xs[idx]), sy(track.ys[idx]));
  }
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = GRID[car.slot].colour;
    ctx.beginPath();
    ctx.arc(sx(car.x), sy(car.y), car.slot === 0 ? 5 : 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Bottom-right: the big speed readout and the nitro gauge under it. */
function drawSpeedo(ctx, player) {
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  panel(ctx, VIEW.width - 268, VIEW.height - 138, 250, 120);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 62px ${FONT}`;
  ctx.fillText(String(kmh), VIEW.width - 92, VIEW.height - 62);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillText('km/h', VIEW.width - 34, VIEW.height - 62);
  // Nitro bar.
  const bx = VIEW.width - 250;
  const by = VIEW.height - 44;
  const bw = 214;
  ctx.fillStyle = 'rgba(245,239,228,0.16)';
  roundRect(ctx, bx, by, bw, 13, 6);
  ctx.fill();
  ctx.fillStyle = player.nitro > 25 ? '#38b6e8' : '#e8572a';
  if (player.nitro > 0.5) {
    roundRect(ctx, bx, by, bw * (player.nitro / 100), 13, 6);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('NITRO — drift to refill, SHIFT to burn', bx, by - 5);
  // Best lap, bottom-left, small.
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 18, VIEW.height - 62, 268, 44, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `16px ${FONT}`;
  ctx.fillText(`BEST LAP ${formatTime(player.bestLap)}`, 34, VIEW.height - 34);
}

/** Three lamps and a number: the start, made to feel like a start. */
function drawCountdown(ctx, race) {
  const left = countdownLeft(race);
  const n = Math.ceil(left);
  ctx.fillStyle = 'rgba(10,8,6,0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < 3 - n + 1 && n >= 1 ? '#e8321e' : 'rgba(245,239,228,0.22)';
    if (n === 0) ctx.fillStyle = '#37b24d';
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 + (i - 1) * 74, 210, 27, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 92px ${FONT}`;
  ctx.fillText(n >= 1 ? String(n) : 'GO!', VIEW.width / 2, 356);
  ctx.font = `21px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Hold your nerve — jumping the start gains nothing here.', VIEW.width / 2, 396);
}

function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('VOLCANO RIDGE', VIEW.width / 2, 218);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText('GRAND PRIX', VIEW.width / 2, 268);
  ctx.font = `21px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Three laps of a smoking ridge circuit. Six cars. One chequered flag.', VIEW.width / 2, 316);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `19px ${FONT}`;
  ctx.fillText('Drive: WASD or arrow keys · Drift: SPACE · Nitro: SHIFT · Mouse: hold and steer', VIEW.width / 2, 386);
  ctx.fillText('Brake early for the hairpins — drifting through them refills your nitro.', VIEW.width / 2, 418);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 27px ${FONT}`;
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 486);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(10,8,6,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pos = playerPosition(race);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText(pos === 1 ? 'YOU WIN THE RIDGE!' : `FINISH — P${pos}`, VIEW.width / 2, 168);
  const x = VIEW.width / 2 - 250;
  panel(ctx, x, 200, 500, 268);
  ctx.textAlign = 'left';
  race.standings.forEach((slot, i) => {
    const car = race.cars[slot];
    const def = GRID[slot];
    const y = 248 + i * 42;
    ctx.fillStyle = def.colour;
    ctx.fillRect(x + 26, y - 19, 26, 22);
    ctx.fillStyle = slot === 0 ? PALETTE.gold : PALETTE.text;
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText(`${i + 1}.  ${def.name}`, x + 66, y);
    ctx.textAlign = 'right';
    ctx.font = `19px ${FONT}`;
    // A car still running when the player finishes is not a DNF: show the gap
    // to the winner in seconds, estimated from the distance still to cover.
    let resultText;
    if (car.finished) resultText = formatTime(car.finishTime);
    else {
      const winner = race.cars[race.standings[0]];
      const metresLeft = (winner.progress - car.progress) * (race.track.length / race.track.count);
      resultText = `+${(metresLeft / 305).toFixed(1)}s`;
    }
    ctx.fillText(resultText, x + 474, y);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('Press ENTER or R to race again', VIEW.width / 2, 522);
}
