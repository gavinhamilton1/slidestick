import { FrameEmitter } from './emitter';
import type { FrameKind, FrameSource, TouchFrame, TouchPoint } from './types';

const KINDS: Record<string, FrameKind> = {
  touchstart: 'start', touchmove: 'move', touchend: 'end', touchcancel: 'cancel',
};

export function hasTouchSupport(): boolean {
  return navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
}

/**
 * Turns DOM touch events on one element into frames.
 *
 * Touch Events are used rather than Pointer Events because one touchend can
 * report several pads lost together, and lift detection depends on that.
 */
export class TouchSource extends FrameEmitter implements FrameSource {
  private active: TouchPoint[] = [];
  private readonly abort = new AbortController();

  constructor(private readonly surface: HTMLElement) {
    super();
    const { style } = surface;
    style.touchAction = 'none';
    style.userSelect = 'none';
    style.setProperty('-webkit-user-select', 'none');
    style.setProperty('-webkit-touch-callout', 'none');
    style.overscrollBehavior = 'none';

    const { signal } = this.abort;
    const options = { passive: false, signal };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
      surface.addEventListener(type, this.handle, options);
    }
    // Safari ignores user-scalable=no, so block its pinch gesture here.
    surface.addEventListener('gesturestart', (e) => e.preventDefault(), options);
    surface.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    // A hidden page may never hear that its touches ended.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.cancelAll(performance.now());
    }, { signal });
  }

  update(): void {
    // Event driven: frames are sent as the browser delivers them.
  }

  dispose(): void {
    this.abort.abort();
    this.clearListeners();
  }

  private readonly handle = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
    const box = this.surface.getBoundingClientRect();
    // targetTouches leaves out fingers on buttons elsewhere on the page.
    this.active = Array.from(e.targetTouches, (p) => ({
      id: p.identifier, x: p.clientX - box.left, y: p.clientY - box.top,
      radiusX: p.radiusX, radiusY: p.radiusY, force: p.force,
    }));
    const frame: TouchFrame = {
      t: e.timeStamp,
      kind: KINDS[e.type]!,
      touches: this.active,
      changed: Array.from(e.changedTouches, (p) => p.identifier),
    };
    this.emit(frame);
  };

  private cancelAll(t: number): void {
    if (this.active.length === 0) return;
    const changed = this.active.map((p) => p.id);
    this.active = [];
    this.emit({ t, kind: 'cancel', touches: [], changed });
  }
}
