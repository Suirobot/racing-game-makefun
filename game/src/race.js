// The race itself: the grid, the countdown, lap and progress bookkeeping,
// positions, the finish and the results. Pure state and rules — no drawing,
// no DOM — so the screenshot stager can run whole races headlessly.
import { GRID, RACE, STEP } from './config.js';
import { buildTrack, pointAhead } from './track.js';
import { collideCars, makeCar, stepCar } from './car.js';
import { driverInput, makeDriver } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

/** A whole race, ready to sit on its title screen. `seed` varies the AI lanes. */
export function makeRace(seed = 1) {
  const track = buildTrack();
  const cars = [];
  const drivers = [];
  for (let slot = 0; slot < RACE.cars; slot += 1) {
    // Two columns behind the start line, staggered like a club-racing grid.
    const back = 70 + Math.floor(slot / 2) * 64;
    const side = slot % 2 === 0 ? -34 : 34;
    const spot = pointAhead(track, 0, track.count - Math.round(back / (track.length / track.count)), side);
    const car = makeCar(slot, spot.x, spot.y, spot.heading);
    car.sample = spot.index;
    car.progress = -back / (track.length / track.count);
    cars.push(car);
    drivers.push(makeDriver(slot, GRID[slot].skill, GRID[slot].aggression, seed));
  }
  return {
    track, cars, drivers, seed,
    phase: PHASE_TITLE,
    phaseTime: 0,
    raceTime: 0,
    playerInput: { throttle: 0, steer: 0, drift: false, boost: false },
    standings: cars.map((c) => c.slot),
    events: [],
  };
}

/** Leave the title screen and start the countdown. */
export function startRace(race) {
  if (race.phase !== PHASE_TITLE) return;
  race.phase = PHASE_COUNTDOWN;
  race.phaseTime = 0;
}

/** Total race distance a car has covered, in samples: lap progress that never goes backwards across the line. */
function updateProgress(race, car) {
  const count = race.track.count;
  let delta = car.sample - (car.lastSample ?? car.sample);
  if (delta < -count / 2) delta += count;
  if (delta > count / 2) delta -= count;
  car.lastSample = car.sample;
  car.progress += delta;
  const lap = Math.floor(car.progress / count) + 1;
  if (lap > car.lap && !car.finished) {
    const lapTime = race.raceTime - car.lapStart;
    if (car.lap >= 1 && race.raceTime > 5) {
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      if (car.slot === 0) race.events.push({ type: 'lap', lap: car.lap, time: lapTime });
    }
    car.lap = lap;
    car.lapStart = race.raceTime;
    if (car.lap > RACE.laps) {
      car.finished = true;
      car.finishTime = race.raceTime;
      if (car.slot === 0) race.events.push({ type: 'finish' });
    }
  }
}

/** Order the field: finishers by time, then everyone else by distance covered. */
function updateStandings(race) {
  race.standings = race.cars
    .map((c) => c.slot)
    .sort((a, b) => {
      const ca = race.cars[a];
      const cb = race.cars[b];
      if (ca.finished && cb.finished) return ca.finishTime - cb.finishTime;
      if (ca.finished) return -1;
      if (cb.finished) return 1;
      return cb.progress - ca.progress;
    });
}

/** The player's position, 1-based. */
export function playerPosition(race) {
  return race.standings.indexOf(0) + 1;
}

/**
 * Advance the whole race one fixed step. During the countdown the cars are
 * held; during racing the player uses race.playerInput and the rivals drive
 * themselves. Finished cars keep cruising so the world never freezes.
 */
export function stepRace(race) {
  race.phaseTime += STEP;
  if (race.phase === PHASE_COUNTDOWN && race.phaseTime >= RACE.countdown) {
    race.phase = PHASE_RACING;
    race.phaseTime = 0;
    for (const car of race.cars) car.lapStart = 0;
  }
  if (race.phase !== PHASE_RACING && race.phase !== PHASE_FINISHED) return;
  race.raceTime += STEP;

  // Rubber-banding, kept gentle: a rival more than a third of a lap behind the
  // leader gains up to 7% corner speed, so packs reform after every hairpin
  // instead of the field stringing out by skill alone. The player never gains.
  const leaderProgress = Math.max(...race.cars.map((c) => c.progress));
  for (let slot = 1; slot < race.cars.length; slot += 1) {
    const gap = leaderProgress - race.cars[slot].progress;
    race.drivers[slot].catchUp = 1 + Math.min(0.07, Math.max(0, gap / race.track.count - 0.1) * 0.22);
  }

  for (let slot = 0; slot < race.cars.length; slot += 1) {
    const car = race.cars[slot];
    const input = slot === 0
      ? race.playerInput
      : driverInput(race.drivers[slot], car, race.track, race.cars, race.raceTime);
    stepCar(car, input, STEP, race.track);
    updateProgress(race, car);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) collideCars(race.cars[i], race.cars[j]);
  }
  updateStandings(race);

  if (race.phase === PHASE_RACING && race.cars[0].finished) {
    race.phase = PHASE_FINISHED;
    race.phaseTime = 0;
  }
}

/** Seconds on the countdown clock still to go (3, 2, 1, then 0 at GO). */
export function countdownLeft(race) {
  return Math.max(0, RACE.countdown - race.phaseTime);
}

/** mm:ss.t for lap and race times. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
