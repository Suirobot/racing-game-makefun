// The screenshot scenes behind ?shot=start|play|chase|end. Each one runs the
// real race forward from a fresh grid for a fixed number of steps, with a
// competent autopilot standing in for the player, so the frame is what a real
// race looks like — same seed, same frame, every time. The camera and HUD in
// the shots are the game's own; nothing is staged that the game cannot do.
// The pilot is deliberately a touch slower than a perfect driver (skill
// 0.978) so the chase scene catches the pack still fighting, not a parade.
import { STEP } from './config.js';
import { driverInput, makeDriver } from './ai.js';
import { PHASE_FINISHED, startRace, stepRace } from './race.js';

const PLAY_SECONDS = 24;
const CHASE_SECONDS = 46;
const END_LIMIT_SECONDS = 240;

/** Run `seconds` of racing with the autopilot driving the player's car. */
function runWithPilot(race, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.playerInput = driverInput(pilot, race.cars[0], race.track, race.cars, race.raceTime);
    stepRace(race);
    if (race.phase === PHASE_FINISHED) break;
  }
}

/** Skip the countdown and put the race straight into its running phase. */
function beginRacing(race) {
  startRace(race);
  race.phase = 'racing';
  race.phaseTime = 0;
}

/**
 * Set `race` to the named scene. Returns nothing; main.js draws one frame of
 * whatever state the scene leaves behind.
 */
export function stageShot(name, race) {
  const pilot = makeDriver(0, 0.978, 0.55, race.seed);
  if (name === 'play') {
    beginRacing(race);
    runWithPilot(race, PLAY_SECONDS, pilot);
    return;
  }
  if (name === 'chase') {
    beginRacing(race);
    runWithPilot(race, CHASE_SECONDS, pilot);
    return;
  }
  if (name === 'end') {
    beginRacing(race);
    runWithPilot(race, END_LIMIT_SECONDS, pilot);
    return;
  }
  // 'start' (and anything else): the grid under the countdown lamps.
  startRace(race);
  race.phaseTime = 0.55;
}
