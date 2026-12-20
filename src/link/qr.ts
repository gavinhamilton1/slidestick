/**
 * A small QR code maker, for a web address of up to 106 characters. It only does
 * what that needs: byte mode, the lowest error correction and versions 1 to 5.
 */
const DATA_WORDS = [19, 34, 55, 80, 108];
const CHECK_WORDS = [7, 10, 15, 20, 26];

const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = v;
  LOG[v] = i;
  v = v & 128 ? (v << 1) ^ 0x11d : v << 1;
}
const multiply = (a: number, b: number) => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);

/** Reed-Solomon check words. */
function checkWords(data: readonly number[], count: number): number[] {
  let generator = [1];
  for (let i = 0; i < count; i++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((g, j) => {
      next[j]! ^= g;
      next[j + 1]! ^= multiply(g, EXP[i]!);
    });
    generator = next;
  }
  const rest = [...data, ...new Array<number>(count).fill(0)];
  data.forEach((_, i) => {
    const lead = rest[i]!;
    generator.forEach((g, j) => { rest[i + j]! ^= multiply(g, lead); });
  });
  return rest.slice(data.length);
}

const MASKS: readonly ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Rows of squares, true for dark. Leave four light squares all round when drawing it. */
export function makeQr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const index = DATA_WORDS.findIndex((n) => bytes.length + 2 <= n);
  if (index < 0) throw new Error('Too long for a QR code');
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  push(4, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));
  push(0, 4);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; words.length < DATA_WORDS[index]!; pad ^= 0xec ^ 0x11) words.push(pad);
  const stream = [...words, ...checkWords(words, CHECK_WORDS[index]!)]
    .flatMap((w) => Array.from({ length: 8 }, (_, i) => ((w >> (7 - i)) & 1) === 1));

  const size = 21 + index * 4;
  const grid: (boolean | null)[][] = Array.from({ length: size }, () => new Array(size).fill(null));
  const set = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && c >= 0 && r < size && c < size) grid[r]![c] = dark;
  };
  // The three large squares, with a light border.
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      set(r0 + r, c0 + c, ring !== 2 && ring !== 4);
    }
  }
  if (index > 0) { // and the small one
    const m = size - 7;
    for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) {
      set(m + r, m + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    }
  }
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const setFormat = (mask: number) => {
    const data = (1 << 3) | mask; // 1 is the lowest error correction
    let rest = data << 10;
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 0x537 << (i - 10);
    const format = ((data << 10) | rest) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const dark = ((format >> i) & 1) === 1;
      if (i < 6) set(i, 8, dark); else if (i < 8) set(i + 1, 8, dark); else set(size - 15 + i, 8, dark);
      if (i < 8) set(8, size - 1 - i, dark); else if (i === 8) set(8, 7, dark); else set(8, 14 - i, dark);
    }
    set(size - 8, 8, true);
  };
  setFormat(0);

  // The data goes up and down in columns two wide, from the right.
  const cells: [number, number][] = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) for (const c of [right, right - 1]) {
      const r = up ? size - 1 - i : i;
      if (grid[r]![c] === null) cells.push([r, c]);
    }
  }
  let best: boolean[][] | null = null, least = Infinity;
  MASKS.forEach((flip, mask) => {
    setFormat(mask);
    cells.forEach(([r, c], i) => { grid[r]![c] = (stream[i] ?? false) !== flip(r, c); });
    const copy = grid.map((row) => row.map((v) => v === true));
    const score = penalty(copy);
    if (score < least) { least = score; best = copy; }
  });
  return best!;
}

/** The standard scoring, which avoids patterns that cameras find hard to read. */
function penalty(grid: readonly boolean[][]): number {
  const size = grid.length;
  let score = 0, dark = 0;
  const lines = [
    ...grid.map((row) => row.map((v) => (v ? '1' : '0')).join('')),
    ...grid.map((_, c) => grid.map((row) => (row[c] ? '1' : '0')).join('')),
  ];
  for (const line of lines) {
    for (const run of line.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    score += 40 * (line.match(/(?=10111010000|00001011101)/g) ?? []).length;
  }
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const v = grid[r]![c];
    if (v) dark++;
    if (r + 1 < size && c + 1 < size && v === grid[r + 1]![c] && v === grid[r]![c + 1]
      && v === grid[r + 1]![c + 1]) score += 3;
  }
  return score + 10 * Math.floor(Math.abs((dark / (size * size)) * 20 - 10));
}
