/** localStorage that falls back to memory when the browser blocks it. */
const memory = new Map<string, string>();
const PREFIX = 'rocket-blaster.';

export function load<T>(key: string, isValid: (v: unknown) => v is T): T | null {
  let text: string | null = memory.get(key) ?? null;
  try {
    text ??= localStorage.getItem(PREFIX + key);
  } catch { /* storage is blocked */ }
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return isValid(value) ? value : null;
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown): void {
  const text = JSON.stringify(value);
  try {
    localStorage.setItem(PREFIX + key, text);
    memory.delete(key);
  } catch {
    memory.set(key, text);
  }
}

export function remove(key: string): void {
  memory.delete(key);
  try {
    localStorage.removeItem(PREFIX + key);
  } catch { /* storage is blocked */ }
}

export const isPositive = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;
export const isNonNegative = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;
export const isString = (v: unknown): v is string => typeof v === 'string';
