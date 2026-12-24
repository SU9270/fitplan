/** Sharp enough to tell foods apart, and the size the accuracy was measured with (docs/photo-eval.md). */
const SHORT_EDGE = 1024;
/** Screenshots and panoramas are very long; this keeps them under the server's size limit. */
const LONG_EDGE = 2048;

/** The one edge to resize to (the other follows), or null when the photo is small enough already. */
export function fitPhoto(width: number, height: number): { width: number } | { height: number } | null {
  const [short, long] = [Math.min(width, height), Math.max(width, height)];
  const toShort = SHORT_EDGE / short;
  const toLong = LONG_EDGE / long;
  if (Math.min(toShort, toLong) >= 1) return null;
  const target = toShort < toLong ? SHORT_EDGE : LONG_EDGE;
  const byWidth = toShort < toLong ? width === short : width === long;
  return byWidth ? { width: target } : { height: target };
}
