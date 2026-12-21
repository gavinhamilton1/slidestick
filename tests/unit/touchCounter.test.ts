import { expect, it } from 'vitest';
import type { TouchFrame } from '../../src/piece';
import { TouchCounter } from '../../src/ui/touchCounter';

function rig() {
  const counter = new TouchCounter();
  const send = (kind: TouchFrame['kind'], touching: number, changed = 1) => counter.handleFrame({
    t: 0, kind, changed: Array.from({ length: changed }, (_, i) => i),
    touches: Array.from({ length: touching }, (_, id) => ({ id, x: 0, y: 0 })),
  });
  return { counter, send };
}

it('keeps the most touches seen at once until it is reset', () => {
  const { counter, send } = rig();
  for (let n = 1; n <= 11; n++) send('start', n);
  send('end', 2, 9);
  expect(counter).toMatchObject({ now: 2, most: 11, dropped: null });
  counter.reset();
  expect(counter).toMatchObject({ now: 2, most: 2 });
});

it('tells all the touches being cancelled from one', () => {
  const { counter, send } = rig();
  send('start', 5, 5);
  send('cancel', 4);
  expect(counter.dropped).toEqual({ count: 1, of: 5 });
  send('start', 5);
  send('cancel', 2, 3); // one cancellation, sent in two parts
  send('cancel', 0, 2);
  expect(counter.dropped).toEqual({ count: 5, of: 5 });
  send('start', 3, 3);
  expect(counter.dropped).toEqual({ count: 5, of: 5 }); // still there to read
  counter.reset();
  expect(counter.dropped).toBeNull();
});
