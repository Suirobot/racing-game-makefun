// The ridge circuit: a closed Catmull-Rom loop through TRACK_POINTS, sampled
// densely once at boot. Everything positional — lap progress, off-road tests,
// the minimap, the AI's racing line — reads from these samples, so the road
// the player sees is exactly the road the rules use.
import { ROAD_HALF, TRACK_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 60;

/** One Catmull-Rom step: the point at t in [0,1] between p1 and p2, cradled by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build the sampled centreline: arrays of x, y, heading and cumulative length,
 * plus the total lap length. Sample 0 sits on the start/finish line.
 */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT);
      xs.push(x);
      ys.push(y);
    }
  }
  const count = xs.length;
  const heading = new Float64Array(count);
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i += 1) {
    const a = (i + 1) % count;
    heading[i] = Math.atan2(ys[a] - ys[i], xs[a] - xs[i]);
    cum[i + 1] = cum[i] + Math.hypot(xs[a] - xs[i], ys[a] - ys[i]);
  }
  return { xs, ys, heading, cum, count, length: cum[count], half: ROAD_HALF };
}

/**
 * The sample nearest to (x, y), searching a window around `hint` first (a car
 * moves a few samples per step, so the window almost always wins) and falling
 * back to a full scan. Returns the sample index; distance via trackDistance.
 */
export function nearestSample(track, x, y, hint) {
  const { xs, ys, count } = track;
  let best = -1;
  let bestD = Infinity;
  const W = 90;
  for (let k = -W; k <= W; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD < (ROAD_HALF * 3) ** 2) return best;
  for (let i = 0; i < count; i += 1) {
    const d = (xs[i] - x) ** 2 + (ys[i] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Signed sideways distance from the centreline at sample i: + is left of travel. */
export function lateralAt(track, i, x, y) {
  const h = track.heading[i];
  const dx = x - track.xs[i];
  const dy = y - track.ys[i];
  return -Math.sin(h) * dx + Math.cos(h) * dy;
}

/** Distance from the centreline at sample i (always positive). */
export function distanceAt(track, i, x, y) {
  return Math.hypot(x - track.xs[i], y - track.ys[i]);
}

/** True when the point is on tarmac (within the road's half width, kerb included). */
export function onRoad(track, i, x, y) {
  return distanceAt(track, i, x, y) <= track.half + 6;
}

/** The point `ahead` samples in front of sample i, shifted `lateral` off the centreline. */
export function pointAhead(track, i, ahead, lateral) {
  const idx = (((i + ahead) % track.count) + track.count) % track.count;
  const h = track.heading[idx];
  return {
    x: track.xs[idx] - Math.sin(h) * lateral,
    y: track.ys[idx] + Math.cos(h) * lateral,
    heading: h,
    index: idx,
  };
}

/** World bounds of the whole circuit, for the minimap and the scenery scatter. */
export function trackBounds(track) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < track.count; i += 1) {
    if (track.xs[i] < minX) minX = track.xs[i];
    if (track.xs[i] > maxX) maxX = track.xs[i];
    if (track.ys[i] < minY) minY = track.ys[i];
    if (track.ys[i] > maxY) maxY = track.ys[i];
  }
  return { minX, maxX, minY, maxY };
}
