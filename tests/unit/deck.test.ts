import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { DeckReader, fitCircle, SLIDES, TURNS, type TurnName } from '../../src/deck/reader';
import { DEG, SCALE, seeded } from './helpers';

const D = CONFIG.deck, ORIGIN = { x: 400, y: 500 };
interface P { id: number; x: number; y: number }
function rig(shift = { x: 0, y: 0 }) {
  const reader = new DeckReader(ORIGIN, SCALE);
  let t = 1000, id = 0;
  const send = (points: P[], dt = 8) => {
    t += dt;
    reader.handleFrame({ t, kind: 'move', changed: [], touches: points.map((p) => ({
      id: p.id, x: ORIGIN.x + (p.x + shift.x) * SCALE, y: ORIGIN.y + (p.y + shift.y) * SCALE })) });
  };
  const turn = (name: TurnName, deg: number, key = 0): P => ({
    id: key, x: D[name].x + D[name].contactR * Math.cos(deg * DEG), y: D[name].y + D[name].contactR * Math.sin(deg * DEG) });
  return { reader, send, turn, next: () => ++id };
}

describe('deck reader', () => {
  it.each(TURNS)('follows the %s round, both ways and past a full turn', (name) => {
    const { reader, send, turn } = rig();
    for (let a = 0; a <= 720; a += 6) send([turn(name, a)]);
    expect(reader.turns[name].turned).toBeCloseTo(720, 0);
    for (let a = 720; a >= 90; a -= 6) send([turn(name, a)]);
    expect(reader.turns[name].turned).toBeCloseTo(90, 0);
    expect(reader.strays).toBe(0);
  });

  it.each(TURNS)('finds the middle of the %s when the frame is out of place', (name) => {
    const { reader, send, turn } = rig({ x: 2.5, y: -2 });
    const c = reader.turns[name];
    for (let a = 0; a <= 720; a += 6) send([turn(name, a)]);
    expect(c.measured!.x).toBeCloseTo(D[name].x + 2.5, 1);
    expect(c.measured!.y).toBeCloseTo(D[name].y - 2, 1);
    const before = c.turned;
    for (let a = 720; a <= 810; a += 6) send([turn(name, a)]);
    expect(c.turned - before).toBeCloseTo(90, 0);
  });

  it('counts a cut-out, and carries on from it, but not letting go', () => {
    const { reader, send, turn } = rig(), c = reader.turns.platter;
    send([turn('platter', 0)]); send([turn('platter', 20)]); send([]);
    send([turn('platter', 30, 1)], 60);
    expect([c.cutOuts, c.longestMs]).toEqual([1, 60]);
    expect(c.turned).toBeCloseTo(30, 0);
    send([]);
    send([turn('platter', 200, 2)], D.gapMs + 50);
    expect(c.cutOuts).toBe(1);
    expect(c.turned).toBeCloseTo(30, 0);
  });

  it('reads every slider from end to end', () => {
    const { reader, send } = rig();
    for (const [k, level] of [[-0.5, 0], [0.5, 1]] as const) {
      send([{ id: 1, x: D.cross.x + k * D.cross.travel, y: D.cross.y }, { id: 2, x: D.volume.x, y: D.volume.y - k * D.volume.travel },
        { id: 3, x: D.tempo.x, y: D.tempo.y - k * D.tempo.travel }]);
      for (const name of SLIDES) expect(reader.slides[name].level).toBeCloseTo(level);
    }
  });

  it('counts every quick press of a button while the jog wheel is scratched, and every time it is let go', () => {
    const { reader, send, turn, next } = rig(), hits: string[] = [];
    reader.onPad = (name, down) => hits.push(`${name} ${down}`);
    for (let i = 0; i < 20; i++) {
      const pad = i % 2 ? D.cue : D.play;
      send([turn('platter', i * 5), { id: next(), x: pad.x, y: pad.y }], 50);
      send([turn('platter', i * 5)], 50);
    }
    expect(hits).toHaveLength(40);
    expect(hits.slice(0, 4)).toEqual(['play true', 'play false', 'cue true', 'cue false']);
    expect(reader.pads.play.presses).toBe(10);
    expect([reader.most, reader.strays]).toEqual([2, 0]);
  });

  it('never mistakes one control for another, with the frame 3 mm out any way', () => {
    for (const shift of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
      const { reader, send, turn, next } = rig({ x: shift[0]!, y: shift[1]! });
      const check = (p: P, name: string) => {
        send([p]);
        const held = [...Object.entries(reader.turns), ...Object.entries(reader.slides), ...Object.entries(reader.pads)].filter(([, c]) => c.held);
        expect(held.map(([n]) => n)).toEqual([name]);
        send([]);
      };
      for (const name of TURNS) for (let a = 0; a < 360; a += 15) check(turn(name, a, next()), name);
      for (const name of SLIDES) for (let k = -0.5; k <= 0.5; k += 0.1) {
        const s = D[name], by = k * s.travel;
        check({ id: next(), x: s.x + (s.across ? by : 0), y: s.y + (s.across ? 0 : by) }, name);
      }
      for (const name of ['play', 'cue'] as const) check({ id: next(), x: D[name].x, y: D[name].y }, name);
    }
  });

  it('counts touches that are not on a control', () => {
    const { reader, send } = rig();
    send([{ id: 5, x: -8, y: 40 }]); send([{ id: 5, x: -7, y: 40 }]);
    expect(reader.strays).toBe(1);
  });

  it('fits a circle to noisy points', () => {
    const random = seeded(3), noise = () => (random() - 0.5) * 0.4;
    const c = fitCircle(Array.from({ length: 80 }, (_, i) => ({ x: 7 + 5 * Math.cos(i) + noise(), y: -3 + 5 * Math.sin(i) + noise() })))!;
    expect(c.x).toBeCloseTo(7, 1); expect(c.y).toBeCloseTo(-3, 1); expect(c.r).toBeCloseTo(5, 1);
  });
});
