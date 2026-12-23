export const SIDE_COLOURS = ['#5fd4ff', '#ffa64d'] as const;
export const SIDE_NAMES = ['Blue', 'Orange'] as const;

export function formatClock(seconds: number): string {
  const s = Math.ceil(seconds - 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
