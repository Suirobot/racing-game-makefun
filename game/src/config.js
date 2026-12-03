// Volcano Ridge Grand Prix — every tuning number and colour in one place.
// The world is measured in abstract "ridge units"; the camera scales the
// world to the window, so no rule below depends on the screen size.

/** Logical canvas size the HUD is laid out for; the renderer letterboxes to it. */
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second at any refresh rate. */
export const STEP = 1 / 60;

/** Race shape: three laps of the ridge, six cars on the grid. */
export const RACE = { laps: 3, cars: 6, countdown: 3.2 };

/** Car physics, shared by the player and the rivals (they differ by skill, not by car). */
export const CAR = {
  length: 46,
  width: 24,
  accel: 430,          // units / s^2 at full throttle
  brake: 620,          // units / s^2 while braking
  reverse: 150,        // top reverse speed
  topSpeed: 615,       // units / s on tarmac with no boost
  boostTopSpeed: 790,  // units / s while the nitro burns
  boostAccel: 340,     // extra units / s^2 while boosting
  drag: 0.55,          // quadratic-ish roll-off near top speed
  grip: 9.5,           // how fast sideways slide is killed on tarmac
  driftGrip: 2.1,      // grip left while the handbrake is held
  steer: 2.65,         // rad / s of heading at full lock, scaled by speed
  offroadTop: 235,     // top speed on the dirt shoulder
  offroadGrip: 5.5,
};

/** Nitro tank: drifting fills it, boosting drains it. */
export const NITRO = { max: 100, drain: 42, driftGain: 26, start: 55 };

/** The six liveries. The player is always the ember-orange car, slot 0. */
export const GRID = [
  { name: 'YOU',        colour: '#ff7a1a', dark: '#b34c05', skill: 1.0,  aggression: 0.5 },
  { name: 'KOBALT',     colour: '#2e7de1', dark: '#174f96', skill: 0.985, aggression: 0.7 },
  { name: 'VERDANT',    colour: '#37b24d', dark: '#1e7031', skill: 0.972, aggression: 0.4 },
  { name: 'SOLSTICE',   colour: '#f2c94c', dark: '#a8831d', skill: 0.962, aggression: 0.6 },
  { name: 'MAGENTA',    colour: '#d6336c', dark: '#8f1f47', skill: 0.95,  aggression: 0.8 },
  { name: 'ASH',        colour: '#c9ced6', dark: '#7d838e', skill: 0.94,  aggression: 0.3 },
];

export const PALETTE = {
  dirt: '#4a3826',       // volcanic soil around the track
  dirtDark: '#3c2d1f',
  grass: '#5d6e35',      // scrub patches
  tarmac: '#33373d',
  tarmacEdge: '#22252a',
  kerbRed: '#c93a2e',
  kerbWhite: '#e8e2d4',
  lineWhite: '#e8e2d4',
  lava: '#ff5a1f',
  lavaHot: '#ffb03a',
  rock: '#6b5d4f',
  text: '#f5efe4',
  muted: '#b8ab93',
  panel: 'rgba(16,12,9,0.72)',
  gold: '#f2c94c',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Control-point loop of the ridge circuit, in world units, driven counter-clockwise. */
export const TRACK_POINTS = [
  [0, -820], [620, -960], [1240, -760], [1520, -260], [1300, 260],
  [1470, 760], [980, 1060], [330, 920], [-180, 1130], [-830, 1010],
  [-1330, 660], [-1180, 90], [-1470, -330], [-950, -660],
];

/** Half the road's width, in world units. */
export const ROAD_HALF = 92;
