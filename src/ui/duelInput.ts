import { CONFIG } from '../config';
import {
  bindSimulatorInput, PairSimulator, PieceSimulator, TouchSource, slidestick, type FrameSource,
} from '../piece';
import type { InputKind } from './input';

const K = CONFIG.duel.keyboard;

export interface DuelInput {
  source: FrameSource;
  sims: readonly [PieceSimulator, PieceSimulator] | null;
  /** Move the keyboard piece. Call once per frame. */
  update(dt: number): void;
  dispose(): void;
}

/**
 * On a touchscreen, one source carries both pieces. On a computer, the left
 * player has the mouse and the right player has the arrow keys.
 */
export function createDuelInput(
  kind: InputKind, surface: HTMLElement, pxPerMm: number, rightIsPerson: () => boolean,
): DuelInput {
  if (kind === 'touch') {
    const source = new TouchSource(surface);
    return { source, sims: null, update: () => {}, dispose: () => source.dispose() };
  }
  const make = () => new PieceSimulator(slidestick, CONFIG.piece.simulator, pxPerMm);
  const sims = [make(), make()] as const;
  const source = new PairSimulator(sims);
  const unbind = bindSimulatorInput(surface, sims[0], CONFIG.piece.simulator);
  const abort = new AbortController();
  const { signal } = abort;
  const down = new Set<string>();
  const right = sims[1];

  window.addEventListener('keydown', (e) => {
    if (!rightIsPerson() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Enter') {
      if (e.target instanceof HTMLButtonElement) return; // let menus have it
      if (!e.repeat) right.press(e.timeStamp);
    } else if (e.code === 'KeyP') {
      if (!e.repeat) right.toggleLift(e.timeStamp);
    } else if (/^Arrow|^Comma$|^Period$/.test(e.code)) down.add(e.code);
    else return;
    e.preventDefault();
  }, { signal });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
    if (e.code === 'Enter') right.unpress(e.timeStamp);
  }, { signal });
  window.addEventListener('blur', () => {
    down.clear();
    right.unpress(performance.now());
  }, { signal });

  return {
    source, sims,
    update(dt) {
      const axis = (plus: string, minus: string) => (down.has(plus) ? 1 : 0) - (down.has(minus) ? 1 : 0);
      const dx = axis('ArrowRight', 'ArrowLeft'), dy = axis('ArrowDown', 'ArrowUp');
      const turn = axis('Period', 'Comma');
      if (dx !== 0 || dy !== 0) {
        const step = (K.moveSpeed * dt) / Math.hypot(dx, dy);
        const w = surface.clientWidth / pxPerMm, h = surface.clientHeight / pxPerMm;
        right.moveTo(
          Math.max(w / 2, Math.min(w, right.pose.x + dx * step)),
          Math.max(0, Math.min(h, right.pose.y + dy * step)),
        );
      }
      if (turn !== 0) right.rotateBy(turn * K.turnDegPerS * dt);
    },
    dispose() {
      unbind();
      abort.abort();
      source.dispose();
    },
  };
}
