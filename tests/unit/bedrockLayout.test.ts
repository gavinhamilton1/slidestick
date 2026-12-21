import { describe, expect, it } from 'vitest';
import { BoardLayout } from '../../src/bedrock/layout';
import { BedrockWorld, CELLS } from '../../src/bedrock/world';
import { CONFIG } from '../../src/config';

const Z = CONFIG.bedrock.zoom;
const MM = 160 / 25.4;
const SCREENS = { fold: [150, 112], foldUpright: [134, 118], tablet: [228, 140], bigTablet: [280, 185] } as const;
const mm = (layout: BoardLayout, cell: number) => {
  const { x, y, w, h } = layout.box(cell), k = layout.scale / MM;
  return { x: x * k, y: y * k, w: w * k, h: h * k };
};

describe('the zooming board', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) {
    it(`keeps every square in view on a ${name}, with room for the printed piece`, () => {
      const world = new BedrockWorld(3);
      for (let id = 0; id < 8; id++) {
        for (let at = 0; at < CELLS; at++) {
          const reach = [];
          world.state.turn = world.state.pieces[id]!.side;
          const was = world.state.pieces[id]!.at;
          if (at !== was && world.pieceAt(at) >= 0) continue;
          world.state.pieces[id]!.at = at;
          reach.push(...world.moves(id), ...world.actions(id).map((a) => a.at));
          for (const over of [null, { x: w * MM * 0.1, y: h * MM * 0.9 }, { x: w * MM / 2, y: h * MM / 2 }]) {
            const layout = new BoardLayout(w * MM, h * MM, MM);
            layout.aim({ at, reach, over, printed: true, leaving: over !== null });
            layout.update(1);
            const own = mm(layout, at);
            expect(Math.min(own.w, own.h)).toBeGreaterThanOrEqual(Z.pieceMm - 0.01);
            for (let c = 0; c < CELLS; c++) {
              const b = mm(layout, c);
              expect(b.x - b.w / 2).toBeGreaterThanOrEqual(-0.01);
              expect(b.y - b.h / 2).toBeGreaterThanOrEqual(-0.01);
              expect(b.x + b.w / 2).toBeLessThanOrEqual(w + 0.01);
              expect(b.y + b.h / 2).toBeLessThanOrEqual(h + 0.01);
              expect(Math.min(b.w, b.h)).toBeGreaterThan(3);
              expect(layout.cellAt(b.x * MM, b.y * MM)).toBe(c);
            }
            for (const c of reach) expect(Math.min(mm(layout, c).w, mm(layout, c).h)).toBeGreaterThanOrEqual(14);
          }
          world.state.pieces[id]!.at = was;
        }
      }
    });
  }

  it('opens the square up under the piece when there is room round it', () => {
    const layout = new BoardLayout(150 * MM, 112 * MM, MM), at = 3 * 6 + 2;
    const over = { x: 70 * MM, y: 50 * MM };
    layout.aim({ at, reach: [at + 1, at - 1, at + 6, at - 6], over, printed: true, leaving: false });
    layout.update(1);
    expect(mm(layout, at).x).toBeCloseTo(70, 0);
    expect(mm(layout, at).y).toBeCloseTo(50, 0);
  });

  it('leaves the squares alone on a screen that is big enough', () => {
    const layout = new BoardLayout(330 * MM, 250 * MM, MM), before = mm(layout, 20);
    layout.aim({ at: 20, reach: [21], over: null, printed: true, leaving: true });
    layout.update(1);
    expect(layout.roomy).toBe(true);
    expect(mm(layout, 20)).toEqual(before);
  });
});
