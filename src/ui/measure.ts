import { CONFIG } from '../config';
import { Calibrator, type PieceProfile, type TouchPoint } from '../piece';

/**
 * Works out the size of the screen while somebody holds a piece on it, so that nobody has to
 * go through a setup first. It only listens while a piece is down that the game can't recognise.
 */
export class Measurer {
  private touches: readonly TouchPoint[] = [];
  private readonly places: Calibrator[] = [];

  /** `split` keeps pieces apart when there can be more than one on the screen. */
  constructor(
    private readonly profile: PieceProfile,
    private readonly split: (touches: readonly TouchPoint[]) => (readonly TouchPoint[])[] = (all) => [all],
  ) {}

  handleFrame(frame: { touches: readonly TouchPoint[] }): void { this.touches = frame.touches; }

  /** The touches that are down, to pass on again once the size is known. */
  get down(): readonly TouchPoint[] { return this.touches; }

  /** Call once per frame. Gives px per mm when it finds a size that isn't the one in use. */
  update(now: number, pxPerMm: number, tracked: (place: number) => boolean): number | null {
    let found: number | null = null;
    this.split(this.touches).forEach((touches, i) => {
      if (tracked(i)) { delete this.places[i]; return; }
      const status = (this.places[i] ??= new Calibrator(this.profile, CONFIG.piece.measure)).update(now, touches);
      if (status.phase !== 'done') return;
      delete this.places[i];
      if (Math.abs(status.pxPerMm / pxPerMm - 1) > CONFIG.piece.measureChange) found = status.pxPerMm;
    });
    return found;
  }
}
