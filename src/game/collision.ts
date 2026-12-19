/**
 * First moment, as a fraction 0 to 1 of the step, that two moving circles
 * touch. Returns null if they do not. Both are given by their start and end
 * positions, so nothing can pass through anything in one step.
 */
export function sweep(
  ax0: number, ay0: number, ax1: number, ay1: number,
  bx0: number, by0: number, bx1: number, by1: number, reach: number,
): number | null {
  const px = ax0 - bx0, py = ay0 - by0;
  const dx = ax1 - ax0 - (bx1 - bx0), dy = ay1 - ay0 - (by1 - by0);
  const c = px * px + py * py - reach * reach;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  const b = px * dx + py * dy;
  if (a === 0 || b >= 0) return null;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : null;
}
