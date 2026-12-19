import type { FrameListener, TouchFrame } from './types';

/** Minimal frame broadcaster shared by every source. */
export class FrameEmitter {
  private readonly listeners = new Set<FrameListener>();

  onFrame(listener: FrameListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected emit(frame: TouchFrame): void {
    for (const l of this.listeners) l(frame);
  }

  protected clearListeners(): void {
    this.listeners.clear();
  }
}
