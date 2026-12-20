import { describe, expect, it } from 'vitest';
import {
  DepartureWatcher, isLift, slidestick, suggestSpread, type Departure, type DepartureTrial, type PadId,
} from '../../src/piece';
import { CONFIG } from '../../src/config';
import { Rig, seeded } from './helpers';

const cfg = { minPads: 3, settleMs: 300, dropoutMs: 200, maxMs: 1000 };
const AT: Record<string, [number, number]> = {
  TAIL: [0, 100], LEFT: [90, 30], RIGHT: [90, 170], LIFT: [65, 100], FIRE: [150, 100], PALM: [400, 400],
};

/** Drives the watcher by naming what is on the glass at each moment. */
function rig(named = true) {
  const seen: Departure[] = [];
  let cancels = 0, t = 0, nextId = 1;
  const ids = new Map<string, number>();
  const watcher = new DepartureWatcher(cfg, (d) => seen.push(d), () => cancels++);
  const at = (time: number, kind: 'auto' | 'cancel', ...pads: string[]) => {
    t = time;
    const lost = [...ids].filter(([p]) => !pads.includes(p)).map(([p, id]) => { ids.delete(p); return id; });
    for (const p of pads) if (!ids.has(p)) ids.set(p, nextId++);
    watcher.handleFrame({
      t, kind: kind === 'cancel' ? 'cancel' : lost.length > 0 ? 'end' : 'start', changed: lost,
      touches: [...ids].map(([p, id]) => ({ id, x: AT[p]![0], y: AT[p]![1] })),
    });
    if (named) watcher.name(new Map([...ids].filter(([p]) => p !== 'PALM') as [PadId, number][]));
  };
  return { watcher, seen, at, cancels: () => cancels };
}
const REST: PadId[] = ['TAIL', 'LEFT', 'RIGHT', 'LIFT'];

describe('the tracker and the Touch Lab', () => {
  it('agree on every way the pads can leave', () => {
    const random = seeded(9);
    let lifts = 0;
    for (let i = 0; i < 2000; i++) {
      const rig = new Rig(slidestick);
      const seen: Departure[] = [];
      const watcher = new DepartureWatcher(CONFIG.lab.departure, (d) => seen.push(d));
      const send = rig.send.bind(rig);
      rig.send = (kind, changed = [], extra = []) => {
        send(kind, changed, extra);
        watcher.handleFrame({ t: rig.t, kind, touches: rig.touches(extra), changed });
        return rig;
      };
      rig.down(...REST).wait(300);
      const left = [...REST].sort(() => random() - 0.5);
      const gap = [2, 12, 60, 240][i % 4]!;
      while (left.length > 0) {
        left.pop();
        rig.down(...left);
        if (left.length > 0) rig.wait(Math.ceil(random() * gap));
        watcher.tick(rig.t);
      }
      expect(seen).toHaveLength(1);
      const lifted = isLift(seen[0]!, CONFIG.piece.tracker.liftGapMs);
      expect(rig.types).toEqual(['acquired', lifted ? 'lifted' : 'released']);
      if (lifted) lifts++;
    }
    expect(lifts).toBeGreaterThan(500);
    expect(lifts).toBeLessThan(1900);
  });
});

describe('timing pads as they leave', () => {
  it('reports no spread when they all go at once', () => {
    const r = rig();
    r.at(0, 'auto', ...REST);
    r.at(500, 'auto');
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]).toMatchObject({ spreadMs: 0, complete: true });
    expect(isLift(r.seen[0]!, 0)).toBe(false);
  });

  it('measures from the first pad to the last, in order', () => {
    const r = rig();
    r.at(0, 'auto', ...REST);
    r.at(500, 'auto', 'LEFT', 'RIGHT', 'LIFT');
    r.at(516, 'auto', 'LIFT');
    r.at(540, 'auto');
    expect(r.seen[0]!.spreadMs).toBe(40);
    expect(r.seen[0]!.order.map((o) => o.pad)).toEqual(['TAIL', 'LEFT', 'RIGHT', 'LIFT']);
    expect(isLift(r.seen[0]!, 12)).toBe(true);
  });

  it('works without the centre pad or any names', () => {
    const r = rig(false);
    r.at(0, 'auto', 'TAIL', 'LEFT', 'RIGHT');
    r.at(500, 'auto', 'TAIL');
    r.at(530, 'auto');
    expect(r.seen[0]).toMatchObject({ spreadMs: 30, order: [{ pad: null }, { pad: null }, { pad: null }] });
  });

  it('ignores the trigger and a palm that stays behind', () => {
    const r = rig();
    r.at(0, 'auto', ...REST, 'FIRE', 'PALM');
    r.at(500, 'auto', ...REST, 'PALM');
    r.at(700, 'auto', 'PALM');
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]).toMatchObject({ spreadMs: 0, complete: true });
    expect(r.seen[0]!.order).toHaveLength(4);
  });

  it('counts the last loss of a pad that flickers', () => {
    const r = rig();
    r.at(0, 'auto', ...REST);
    r.at(500, 'auto', 'LEFT', 'RIGHT', 'LIFT');
    r.at(520, 'auto', ...REST);
    expect(r.watcher.departing).toBe(false);
    r.at(800, 'auto');
    expect(r.seen).toHaveLength(1);
    expect(r.seen[0]!.spreadMs).toBe(0);
  });

  it('stops waiting for a pad that never leaves, and shrugs off one that drops out', () => {
    const stuck = rig();
    stuck.at(0, 'auto', ...REST);
    stuck.at(500, 'auto', 'LIFT');
    stuck.watcher.tick(1500);
    expect(stuck.seen[0]).toMatchObject({ spreadMs: 1000, complete: false });

    const dropped = rig();
    dropped.at(0, 'auto', ...REST);
    dropped.at(500, 'auto', 'TAIL', 'LEFT', 'RIGHT');
    dropped.watcher.tick(700);
    expect(dropped.seen).toHaveLength(0);
    dropped.at(720, 'auto');
    expect(dropped.seen[0]!.spreadMs).toBe(0);
  });

  it('does not count touches the system cancelled, or a brief tap', () => {
    const r = rig();
    r.at(0, 'auto', ...REST);
    r.at(100, 'auto');
    r.at(200, 'auto', ...REST);
    r.at(700, 'cancel');
    expect(r.seen).toHaveLength(0);
    expect(r.cancels()).toBe(1);
  });

  it('suggests a threshold, and is honest when lifts and releases overlap', () => {
    const trial = (label: 'release' | 'lift', spreadMs: number): DepartureTrial => ({
      label, departure: { spreadMs, order: [], complete: true },
    });
    const range = { min: 1, max: 150 };
    expect(suggestSpread([trial('release', 0), trial('release', 8), trial('lift', 40)], range))
      .toEqual({ thresholdMs: 24, accuracy: 1 });
    const mixed = [trial('release', 30), trial('release', 0), trial('lift', 10), trial('lift', 50)];
    expect(suggestSpread(mixed, range).accuracy).toBe(0.75);
  });
});
