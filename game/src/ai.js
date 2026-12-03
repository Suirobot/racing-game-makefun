// Rival drivers: each one steers for a point on the racing line ahead of its
// nose, brakes for the bend that point is entering, and holds a lane offset
// that wanders slowly so the field strings out and bunches up like a real
// race. Skill scales corner speed; aggression scales how much of the road a
// driver is willing to use and how late it brakes.
import { CAR } from './config.js';
import { wrapAngle } from './car.js';
import { lateralAt, pointAhead } from './track.js';

/** Per-driver memory, created once at the grid: a lane to hold and a mood. */
export function makeDriver(slot, skill, aggression, seed) {
  return {
    slot, skill, aggression,
    lane: (seeded(seed + slot * 7) - 0.5) * 90,
    laneTimer: 0,
    lookSeed: seeded(seed + slot * 13),
  };
}

/** Small deterministic hash-noise in [0,1), so a staged screenshot is repeatable. */
export function seeded(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** How tight the bend `samples` ahead is, as the heading change across it (radians). */
function bendAhead(track, sample, samples) {
  const a = track.heading[sample % track.count];
  const b = track.heading[(sample + samples) % track.count];
  return Math.abs(wrapAngle(b - a));
}

/**
 * The input a driver gives its car this step. `rivals` is every car, so a
 * driver can lift rather than rear-end the car in front.
 */
export function driverInput(driver, car, track, rivals, raceTime) {
  driver.laneTimer -= 1 / 60;
  if (driver.laneTimer <= 0) {
    driver.laneTimer = 2.5 + driver.lookSeed * 3;
    driver.lane = (seeded(Math.floor(raceTime * 2) + driver.slot * 31) - 0.5) * (60 + driver.aggression * 55);
  }
  // Look further ahead the faster the car goes; aim at the lane point there.
  const speed = Math.max(0, car.speed);
  const ahead = Math.round(14 + speed * 0.16);
  const target = pointAhead(track, car.sample, ahead, driver.lane);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const err = wrapAngle(want - car.heading);
  const steer = Math.max(-1, Math.min(1, err * 2.6));

  // Corner speed: the sharper the bend in the next stretch, the slower the target.
  // race.js sets driver.catchUp (1.0 at the front, up to ~1.07 for a car far
  // behind) so the field stays close for a whole race instead of stringing out.
  const bend = Math.max(bendAhead(track, car.sample, 26), bendAhead(track, car.sample, 52) * 0.8);
  const cornerTop = CAR.topSpeed * driver.skill * (driver.catchUp ?? 1) * Math.max(0.34, 1 - bend * 0.62);
  let throttle = speed < cornerTop ? 1 : 0;
  let brake = speed > cornerTop * 1.13;

  // Do not drive into the car ahead: match it or lift, and sidestep a little.
  for (const other of rivals) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 95) continue;
    const aheadDot = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
    if (aheadDot > 10) {
      if (speed > other.speed + 12) { throttle = 0; brake = speed > other.speed + 55; }
    }
  }

  // Boost on the straights when the tank is healthy and the road ahead is open.
  const boost = car.nitro > 55 && bend < 0.12 && throttle === 1;
  // A handbrake flick for the hairpins: sharp bend, still fast, steering hard.
  const drift = bend > 0.5 && speed > 330 && Math.abs(steer) > 0.75;

  return { throttle: brake ? -1 : throttle, steer, drift, boost };
}

/** Where a car sits across the road right now (for the renderer's dust and the AI's own checks). */
export function carLateral(track, car) {
  return lateralAt(track, car.sample, car.x, car.y);
}
