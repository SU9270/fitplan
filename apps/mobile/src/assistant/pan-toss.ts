/**
 * The moves of the fried egg that is tossed in a pan while the assistant thinks. Only numbers here;
 * `components/pan-toss.tsx` draws them.
 */

/** One toss, from pan at rest to pan at rest. */
export const TOSS_MS = 1500;

/** The end of the handle: the pan turns around it. In points, from the top left of the picture. */
export const HANDLE = { x: 8, y: 47 };
/** The middle of the egg when it lies in the pan. */
export const EGG = { x: 61, y: 38 };

/** When the egg leaves the pan and when it is back, as parts of one toss. */
export const LEAVES = 0.2;
export const LANDS = 0.74;
/** How high it flies, in points. */
const HEIGHT = 34;

/** The pan's angle in degrees (positive = the pan end is down): a dip, the toss, level again, and giving way to the egg. */
const PAN = [
  { at: 0, angle: 0 },
  { at: 0.12, angle: 7 },
  { at: 0.24, angle: -13 },
  { at: 0.48, angle: 0 },
  { at: LANDS, angle: 0 },
  { at: 0.82, angle: 4 },
  { at: 0.92, angle: 0 },
  { at: 1, angle: 0 },
];

export type Pose = {
  /** Degrees. */
  pan: number;
  /** How far the egg is from its place at rest, in points. */
  x: number;
  y: number;
  /** Degrees; one full turn back per toss. */
  egg: number;
};

function panAngle(at: number): number {
  const next = PAN.findIndex((key) => key.at >= at);
  const to = PAN[next]!;
  const from = PAN[next - 1];
  if (!from) return to.angle;
  const part = (at - from.at) / (to.at - from.at);
  // Slow at both ends: a hand does not stop dead.
  return from.angle + (to.angle - from.angle) * part * part * (3 - 2 * part);
}

/** Where the egg is while it lies in the pan. */
function inPan(at: number): Pose {
  const pan = panAngle(at);
  const angle = (pan * Math.PI) / 180;
  const [x, y] = [EGG.x - HANDLE.x, EGG.y - HANDLE.y];
  return {
    pan,
    x: x * Math.cos(angle) - y * Math.sin(angle) - x,
    y: x * Math.sin(angle) + y * Math.cos(angle) - y,
    egg: pan,
  };
}

/** Pan and egg at one moment of the toss, from 0 to 1. */
export function pose(at: number): Pose {
  if (at <= LEAVES) return inPan(at);
  if (at >= LANDS) {
    const back = inPan(at);
    return { ...back, egg: back.egg - 360 };
  }
  // In the air nothing holds it: it moves sideways and turns evenly, and rises and falls in a parabola.
  const [from, to] = [inPan(LEAVES), inPan(LANDS)];
  const part = (at - LEAVES) / (LANDS - LEAVES);
  return {
    pan: panAngle(at),
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part - 4 * HEIGHT * part * (1 - part),
    egg: from.egg + (to.egg - 360 - from.egg) * part,
  };
}
