import { loudness, withLevel } from './voice-level';

describe('loudness', () => {
  it('goes from a quiet room to a loud voice', () => {
    expect([-160, -45, -29.5, -14, 0].map(loudness)).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('is silence when the recorder gives no level', () => {
    expect(loudness(undefined)).toBe(0);
    expect(loudness(Number.NaN)).toBe(0);
  });
});

describe('withLevel', () => {
  it('adds one level per tick', () => {
    expect(withLevel([0.1, 0.2], 3, 0.3)).toEqual([0.1, 0.2, 0.3]);
  });

  it('fills the ticks that were missed while the phone was busy', () => {
    expect(withLevel([0.1], 4, 0.3)).toEqual([0.1, 0.3, 0.3, 0.3]);
  });

  it('changes nothing when the tick is already there', () => {
    const levels = [0.1, 0.2];
    expect(withLevel(levels, 2, 0.9)).toBe(levels);
  });
});
