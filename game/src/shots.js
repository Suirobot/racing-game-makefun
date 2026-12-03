// The screenshot scenes behind ?shot=start|play|chase|end. Each one runs the
// real race forward from a fresh grid for a fixed number of steps, with a
// competent autopilot standing in for the player, so the frame is what a real
// race looks like — same seed, same frame, every time. The camera and HUD in
// the shots are the game's own; nothing is staged that the game cannot do.
import { STEP } from './config.js';
import { driverInput, makeDriver } from './ai.js';
import { PHASE_FINISHED, startRace } from './race.js';

const PLAY_SECONDS = 24;
const CHASE_SECONDS = 57;
const END_LIMIT_SECONDS = 240;

/** Run `seconds` of racing with the autopilot driving the player's car. */
function runWithPilot(race, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.playerInput = driverInput(pilot, race.cars[0], race.track, race.cars, race.raceTime);
    stepOnce(race);
    if (race.phase === PHASE_FINISHED) break;
  }
}

function stepOnce(race) {
  // Imported lazily through a static re-export below to keep the module graph one-way.
  raceStep(race);
}

// race.js's step, bound here so shots.js never duplicates the rules.
import { stepRace } from './race.js';
function raceStep(race) { stepRace(race); }

/**
 * Set `race` to the named scene. Returns nothing; main.js draws one frame of
 * whatever state the scene leaves behind.
 */
export function stageShot(name, race) {
  const pilot = makeDriver(0, 1.0, 0.55, race.seed);
  if (name === 'play') {
    startRace(race);
    race.phase = 'racing'; // skip the countdown: the shot is mid-race
    race.phaseTime = 0;
    runWithPilot(race, PLAY_SECONDS, pilot);
    return;
  }
  if (name === 'chase') {
    startRace(race);
    race.phase = 'racing';
    race.phaseTime = 0;
    runWithPilot(race, CHASE_SECONDS, pilot);
    return;
  }
  if (name === 'end') {
    startRace(race);
    race.phase = 'racing';
    race.phaseTime = 0;
    runWithPilot(race, END_LIMIT_SECONDS, pilot);
    return;
  }
  // 'start' (and anything else): the grid under the countdown lamps.
  startRace(race);
  race.phaseTime = 0.55;
}
