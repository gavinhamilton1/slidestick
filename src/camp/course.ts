import { CAMP } from './config';

const C = CAMP.course, R = CAMP.runner, T = CAMP.things;

export type Kind = keyof typeof T;
export interface Thing {
  id: number;
  kind: Kind;
  /** Where its near edge is along the course. */
  z: number;
  /** From the middle of the course. */
  x: number;
  /** It goes right across. */
  wide: boolean;
  /** For a bag, where it is in its swing, from 0 to 1. */
  swing: number;
  /** A drum that is on its way. */
  rolling: boolean;
  done: boolean;
}
export interface Tag { id: number; x: number; y: number; z: number; got: boolean }
/** One row of the course, with a lane that is good to be in. */
export interface Row { z: number; end: number; open: number }

export const laneX = (lane: number): number => (lane - 1) * R.laneM;
export const speedAt = (z: number): number => R.start + R.gain * (1 - Math.exp(-Math.max(0, z) / R.gainOver));

/** Makes the course up as you go. The same seed always makes the same one, and every row can be got through. */
export class Course {
  things: Thing[] = [];
  tags: Tag[] = [];
  rows: Row[] = [];
  private nextZ: number = C.firstM;
  private made = 0;
  private id = 0;
  private lastOpen = 1;

  constructor(private seed: number) { this.seed = (Math.abs(Math.floor(seed)) % 2147483646) + 1; }

  private random(): number { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  private pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]!; }

  /** Makes everything up to here, and forgets what has gone past. */
  upTo(z: number, behind: number): void {
    while (this.nextZ < z) this.row();
    this.things = this.things.filter((t) => t.z + T[t.kind].long > behind);
    this.tags = this.tags.filter((t) => t.z > behind && !t.got);
    this.rows = this.rows.filter((r) => r.end > behind);
  }

  private put(kind: Kind, z: number, lane: number, wide = false, swing = 0): Thing {
    const t: Thing = { id: this.id++, kind, z, x: wide ? 0 : laneX(lane), wide, swing, rolling: false, done: false };
    this.things.push(t);
    return t;
  }

  private row(): void {
    const z = this.nextZ, n = this.made++, hard = Math.min(1, z / C.hardAt), v = speedAt(z);
    let open = 1, long = 1, high = 0;
    const others = (lane: number) => [0, 1, 2].filter((l) => l !== lane);
    // The first three are one of each, so that everybody finds out how to move.
    const roll = n < 3 ? -1 : this.random();
    if (n === 0) { open = this.pick([0, 2]); for (const l of others(open)) this.put('wall', z, l); }
    else if (n === 1 || (roll >= 0 && roll < 0.13)) { open = this.lastOpen; this.put('log', z, 1, true); high = 1; }
    else if (n === 2 || (roll >= 0 && roll < 0.27)) { open = this.lastOpen; this.put('tank', z, 1, true); }
    else if (roll < 0.38) {
      // It is on the far side of its swing, or nearly, when you get there.
      open = this.pick([0, 2]);
      this.put('bag', z, 1, false, this.random());
      if (hard > 0.6) this.put('sandbags', z + v * 0.75, open);
      long = hard > 0.6 ? v * 0.75 + 1 : 1;
    } else if (roll < 0.52) {
      open = this.pick([0, 1, 2]);
      const lanes = others(open);
      for (const l of hard > 0.35 ? lanes : [this.pick(lanes)]) this.put('drum', z + (C.drum.speed * C.drum.from) / (v + C.drum.speed), l);
    } else if (roll < 0.64) {
      // Up over the lorry, or round it
      const lane = this.pick([0, 1, 2]), up = R.bounce / R.gravity;
      open = lane;
      const at = z + T.mat.long / 2 + v * up - T.lorry.long / 2;
      this.put('mat', z, lane);
      this.put('lorry', at, lane);
      const rest = others(lane), blocked = this.pick(rest);
      this.put('wall', at, blocked);
      if (hard > 0.5) this.put('sandbags', at, rest.find((l) => l !== blocked)!);
      for (let i = -1; i <= 1; i++) this.tag(lane, z + T.mat.long / 2 + v * (up + i * 0.14), 3.6 - Math.abs(i) * 0.3);
      long = at - z + T.lorry.long + v * 0.35;
    } else {
      open = this.pick([0, 1, 2]);
      const free = this.random() > hard * 0.75; // later on there isn't always an empty lane
      if (!free) { const k = this.pick(['sandbags', 'trench', 'wire', 'log'] as const); this.put(k, z, open); long = T[k].long; high = k === 'wire' ? 0 : 1; }
      for (const l of others(open)) {
        if (this.random() > 0.55 + 0.45 * hard) continue;
        const k = this.pick(['wall', 'sandbags', 'trench', 'wire', 'wall'] as const);
        this.put(k, z, l);
        long = Math.max(long, T[k].long);
      }
    }
    // Tags lead you to a good lane, or over what is in it.
    if (this.random() < 0.7) for (let i = 0; i < C.tags; i++) this.tag(open, z - 1 - (C.tags - i) * C.tagM, 0.9);
    if (high) this.tag(open, z + 0.4, 1.9);
    this.rows.push({ z, end: z + long, open });
    this.lastOpen = open;
    this.nextZ = z + long + v * (C.gapS + (C.gapFastS - C.gapS) * hard);
  }

  private tag(lane: number, z: number, y: number): void { this.tags.push({ id: this.id++, x: laneX(lane), y, z, got: false }); }
}
