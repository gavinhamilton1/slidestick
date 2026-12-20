import type { PadId, TouchFrame, TouchPoint } from './types';
import type { TrialKind } from './recorder';
import { bestThreshold } from './threshold';

export interface DepartureConfig {
  minPads: number;
  settleMs: number;
  /** Forget a pad that left this long ago if the rest of the piece is still down. */
  dropoutMs: number;
  maxMs: number;
}

/** How the pads left the glass, from the first to the last. */
export interface Departure {
  /** Last pad lost minus first pad lost, in ms. */
  spreadMs: number;
  /** In the order they left. `pad` is null if we couldn't tell which it was. */
  order: { pad: PadId | null; t: number }[];
  /** False if some pads were still touching when we stopped waiting. */
  complete: boolean;
}

interface Contact {
  x: number;
  y: number;
  pad: PadId | null;
}

/**
 * Times every pad leaving the glass. It works from the raw touches, so it
 * doesn't need the piece to be tracked, or the centre pad to register.
 */
export class DepartureWatcher {
  private readonly down = new Map<number, Contact>();
  private lost: { contact: Contact; t: number }[] = [];
  private steadySince: number | null = null;

  constructor(
    private readonly cfg: DepartureConfig,
    private readonly onDeparture: (d: Departure) => void,
    private readonly onCancel: () => void = () => {},
  ) {}

  /** Some pads have left and we are waiting for the rest. */
  get departing(): boolean {
    return this.lost.length > 0;
  }

  /** Have enough pads been down for long enough to time them leaving? */
  ready(t: number): boolean {
    return !this.departing && this.steadySince !== null && t - this.steadySince >= this.cfg.settleMs;
  }

  reset(): void {
    this.down.clear();
    this.lost = [];
    this.steadySince = null;
  }

  /** Say which touch is which pad, whenever that is known. */
  name(touchIds: ReadonlyMap<PadId, number>): void {
    if (touchIds.size === 0) return;
    for (const [id, c] of this.down) {
      c.pad = [...touchIds].find(([, touch]) => touch === id)?.[0] ?? null;
    }
  }

  handleFrame(frame: TouchFrame): void {
    this.tick(frame.t);
    const now = new Map<number, TouchPoint>(frame.touches.map((p) => [p.id, p]));

    if (frame.kind === 'cancel' && frame.changed.some((id) => this.down.has(id))) {
      const timing = this.departing || this.ready(frame.t);
      this.reset();
      if (timing) this.onCancel();
    }

    const timing = this.departing || this.ready(frame.t);
    for (const [id, c] of [...this.down]) {
      const p = now.get(id);
      if (p) {
        c.x = p.x;
        c.y = p.y;
        continue;
      }
      this.down.delete(id);
      if (timing && c.pad !== 'FIRE') this.lost.push({ contact: c, t: frame.t });
    }
    for (const p of frame.touches) {
      if (!this.down.has(p.id)) this.down.set(p.id, { x: p.x, y: p.y, pad: this.takeBack(p) });
    }

    if (this.departing) {
      if (this.counted([...this.down.values()]).length === 0) this.finish(true, frame.t);
    } else if (this.down.size < this.cfg.minPads) this.steadySince = null;
    else this.steadySince ??= frame.t;
  }

  /** Call once per animation frame, so a pad that never leaves can't hold it up. */
  tick(t: number): void {
    if (!this.departing) return;
    const waited = t - this.lost[0]!.t;
    // Most of the piece is still there, so one pad dropping out wasn't a departure.
    if (this.counted([...this.down.values()]).length >= this.cfg.minPads) {
      if (waited >= this.cfg.dropoutMs) this.lost = [];
    } else if (waited >= this.cfg.maxMs) this.finish(false, t);
  }

  /** A pad that flickers comes back as a new touch, so only its last loss counts. */
  private takeBack(p: TouchPoint): PadId | null {
    if (!this.departing) return null;
    const away = (c: Contact) => Math.hypot(c.x - p.x, c.y - p.y);
    const nearest = this.lost.reduce((a, b) => (away(b.contact) < away(a.contact) ? b : a));
    this.lost = this.lost.filter((l) => l !== nearest);
    return nearest.contact.pad;
  }

  /** Leave out the trigger and, once the pads are known, any palm or stray finger. */
  private counted(contacts: Contact[]): Contact[] {
    const all = [...this.down.values(), ...this.lost.map((l) => l.contact)];
    const known = all.filter((c) => c.pad !== null && c.pad !== 'FIRE').length >= this.cfg.minPads;
    return contacts.filter((c) => c.pad !== 'FIRE' && (c.pad !== null || !known));
  }

  private finish(complete: boolean, t: number): void {
    const counted = new Set(this.counted(this.lost.map((l) => l.contact)));
    const lost = this.lost.filter((l) => counted.has(l.contact));
    this.lost = [];
    this.steadySince = null;
    if (lost.length === 0) return;
    const first = lost[0]!.t;
    this.onDeparture({
      spreadMs: (complete ? lost.at(-1)!.t : t) - first,
      order: lost.map((l) => ({ pad: l.contact.pad, t: l.t })),
      complete,
    });
  }
}

/** Did the pads leave far enough apart for this to be a lift? */
export function isLift(d: Pick<Departure, 'spreadMs'>, thresholdMs: number): boolean {
  return d.spreadMs > 0 && d.spreadMs >= thresholdMs;
}

/** One labelled try. */
export interface DepartureTrial {
  label: TrialKind;
  departure: Departure;
}

export function suggestSpread(
  trials: readonly DepartureTrial[], range: { min: number; max: number },
): { thresholdMs: number; accuracy: number } {
  return bestThreshold(
    trials.map((t) => t.departure.spreadMs), (ms) => spreadAccuracy(trials, ms), range,
  );
}

export function spreadAccuracy(trials: readonly DepartureTrial[], thresholdMs: number): number {
  if (trials.length === 0) return 0;
  const right = trials.filter((t) => isLift(t.departure, thresholdMs) === (t.label === 'lift'));
  return right.length / trials.length;
}
