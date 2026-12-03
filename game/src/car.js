// One car's physics: a point with a heading and a velocity vector. Grip kills
// the sideways part of the velocity every step; the handbrake lowers the grip
// so the tail steps out (a drift), and drifting is what refills the nitro tank.
// The same step drives the player and every rival — only the inputs differ.
import { CAR, NITRO } from './config.js';
import { nearestSample, onRoad } from './track.js';

/** A fresh car state, placed by race.js on the grid. */
export function makeCar(slot, x, y, heading) {
  return {
    slot, x, y, heading,
    vx: 0, vy: 0,
    speed: 0,            // signed forward speed, for the HUD and the engine note
    steerVis: 0,         // last steering input, for the front-wheel drawing
    drifting: false,
    offroad: false,
    nitro: NITRO.start,
    sample: 0,           // nearest centreline sample (progress + road tests)
    progress: 0,         // continuous unwrapped progress, in samples
    lap: 1,
    finished: false,
    finishTime: null,
    bestLap: null,
    lapStart: 0,
    smoke: 0,            // emitter accumulator for drift smoke
  };
}

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Advance one car by dt. `input` is {throttle -1..1, steer -1..1, drift, boost}.
 * `track` decides tarmac versus dirt. Returns nothing; reads back via car fields.
 */
export function stepCar(car, input, dt, track) {
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  car.offroad = !onRoad(track, car.sample, car.x, car.y);

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  // Split the velocity into forward and sideways parts.
  let forward = car.vx * fx + car.vy * fy;
  let side = -car.vx * fy + car.vy * fx;

  const boosting = input.boost && car.nitro > 0 && forward > 20;
  const topSpeed = car.offroad ? CAR.offroadTop : (boosting ? CAR.boostTopSpeed : CAR.topSpeed);

  // Throttle: strong launch, fading as the car nears its top speed.
  if (input.throttle > 0) {
    const room = Math.max(0, 1 - forward / topSpeed);
    forward += CAR.accel * input.throttle * (0.35 + 0.65 * room) * dt;
    if (boosting) forward += CAR.boostAccel * dt;
  } else if (input.throttle < 0) {
    if (forward > 30) forward -= CAR.brake * dt;             // brake pedal
    else forward = Math.max(-CAR.reverse, forward + CAR.accel * input.throttle * dt);
  }
  // Drag and rolling resistance settle the car at its top speed, and stop it dead eventually.
  forward -= forward * CAR.drag * dt * (Math.abs(forward) / CAR.topSpeed);
  if (input.throttle === 0) forward -= Math.sign(forward) * Math.min(Math.abs(forward), 60 * dt);
  if (car.offroad) forward -= forward * 0.9 * dt;

  // Steering bites harder with speed, up to a point, and reverses in reverse.
  const speedRatio = Math.min(1, Math.abs(forward) / 190);
  const steerRate = CAR.steer * speedRatio * (input.drift ? 1.35 : 1);
  car.heading = wrapAngle(car.heading + input.steer * steerRate * dt * (forward < 0 ? -1 : 1));
  car.steerVis = input.steer;

  // Grip: the handbrake and the dirt both let the tail slide.
  car.drifting = Boolean(input.drift) && Math.abs(forward) > 150 && Math.abs(input.steer) > 0.25;
  const grip = car.offroad ? CAR.offroadGrip : (car.drifting ? CAR.driftGrip : CAR.grip);
  side -= side * Math.min(1, grip * dt);

  // Nitro bookkeeping: drifting on tarmac is the only way to earn it back.
  if (boosting) car.nitro = Math.max(0, car.nitro - NITRO.drain * dt);
  if (car.drifting && !car.offroad) car.nitro = Math.min(NITRO.max, car.nitro + NITRO.driftGain * dt);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  car.vx = nfx * forward - nfy * side;
  car.vy = nfy * forward + nfx * side;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forward;
  car.smoke = car.drifting || (car.offroad && Math.abs(forward) > 120)
    ? car.smoke + dt * 22
    : Math.max(0, car.smoke - dt * 30);
}

/** Separate two cars that overlap: push each half the overlap along the join line, trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const min = 40;
  if (d2 === 0 || d2 >= min * min) return;
  const d = Math.sqrt(d2);
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const damp = 0.94;
  a.vx *= damp; a.vy *= damp;
  b.vx *= damp; b.vy *= damp;
}
