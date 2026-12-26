/** How often the loudness is measured while recording: one bar of the sound wave each time. */
export const LEVEL_MS = 100;

/** Average loudness in dB (0 = the loudest there is): a quiet room, and a voice close to the phone. */
const QUIET_DB = -45;
const LOUD_DB = -14;

/** The recorder's level in dB as 0 (quiet) to 1 (loud). */
export function loudness(db: number | undefined): number {
  if (db === undefined || Number.isNaN(db)) return 0;
  return Math.min(1, Math.max(0, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

/** The levels up to tick number `ticks`. A busy phone skips ticks; they get the level that came next. */
export function withLevel(levels: readonly number[], ticks: number, level: number): readonly number[] {
  if (ticks <= levels.length) return levels;
  return [...levels, ...Array<number>(ticks - levels.length).fill(level)];
}
