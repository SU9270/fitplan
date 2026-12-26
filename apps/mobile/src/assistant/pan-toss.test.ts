import { EGG, HANDLE, LANDS, LEAVES, pose, type Pose } from './pan-toss';

const FRAMES = Array.from({ length: 91 }, (_, i) => i / 90);

/** How far the egg is above its place in the pan, measured from the pan as it is held right now. */
function above({ pan, x, y }: Pose): number {
  const angle = (pan * Math.PI) / 180;
  const fromHandle = { x: EGG.x + x - HANDLE.x, y: EGG.y + y - HANDLE.y };
  return EGG.y - HANDLE.y - (fromHandle.y * Math.cos(angle) - fromHandle.x * Math.sin(angle));
}

describe('pose', () => {
  it('ends as it began, one full turn later, so the loop has no seam', () => {
    const [start, end] = [pose(0), pose(1)];
    expect(start).toEqual({ pan: 0, x: 0, y: 0, egg: 0 });
    expect(end.pan).toBeCloseTo(0);
    expect(end.x).toBeCloseTo(0);
    expect(end.y).toBeCloseTo(0);
    expect(end.egg).toBeCloseTo(-360);
  });

  it('keeps the egg in the pan until it is tossed and after it is caught', () => {
    for (const at of FRAMES.filter((t) => t <= LEAVES || t >= LANDS)) expect(above(pose(at))).toBeCloseTo(0);
  });

  it('never lets the egg fall through the pan', () => {
    for (const at of FRAMES) expect(above(pose(at))).toBeGreaterThan(-0.01);
  });

  it('tosses the egg well out of the pan', () => {
    expect(Math.max(...FRAMES.map((at) => above(pose(at))))).toBeGreaterThan(28);
  });

  it('has no jumps', () => {
    for (const at of FRAMES.slice(1)) {
      const [before, now] = [pose(at - 1 / 90), pose(at)];
      expect(Math.abs(now.y - before.y)).toBeLessThan(4);
      expect(Math.abs(now.pan - before.pan)).toBeLessThan(4);
      expect(Math.abs(now.egg - before.egg)).toBeLessThan(10);
    }
  });
});
