import { CONFIG } from '../config';

/** What the relay sends. Screens are numbered from 1 in the order they joined. */
export type RelayMessage =
  | { type: 'welcome'; id: number; others: number[] }
  | { type: 'joined'; id: number }
  | { type: 'left'; id: number }
  | { type: 'data'; from: number; data: unknown };

/** Why the relay closed a connection. */
export const CLOSED = { taken: 4001, unknown: 4002, full: 4003, misused: 4004 } as const;

const { letters, length } = CONFIG.link.code;

export const isCode = (text: string): boolean =>
  text.length === length && [...text].every((c) => letters.includes(c));

/** Tidies up what somebody typed. */
export const cleanCode = (text: string): string =>
  [...text.toUpperCase()].filter((c) => letters.includes(c)).join('').slice(0, length);

export function newCode(): string {
  const random = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(random, (n) => letters[n % letters.length]).join('');
}
