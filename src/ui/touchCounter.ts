import type { TouchFrame } from '../piece';

export interface Dropped { count: number; of: number }

/**
 * Counts touches, to find out how many a screen can see at once.
 *
 * A touch over the limit is usually ignored, and then we never hear about it:
 * the count just stops going up. Some devices cancel touches instead.
 */
export class TouchCounter {
  now = 0;
  most = 0;
  /** The last time the device cancelled touches, and how many there were. */
  dropped: Dropped | null = null;
  private cancelling = false;

  handleFrame({ kind, touches, changed }: TouchFrame): void {
    if (kind === 'cancel') {
      // One cancellation can arrive as several events.
      if (!this.cancelling || !this.dropped) this.dropped = { count: 0, of: this.now };
      this.dropped.count += changed.length;
    }
    this.cancelling = kind === 'cancel';
    this.now = touches.length;
    this.most = Math.max(this.most, this.now);
  }

  /** Start again from whatever is touching now. */
  reset(): void {
    this.most = this.now;
    this.dropped = null;
    this.cancelling = false;
  }
}
