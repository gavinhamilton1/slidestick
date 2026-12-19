import type { FingerTracker } from '../piece';

export const FINGER_HELP =
  'Steer with your thumb, middle and ring fingers. Tap with your index finger to fire.';

/** Rings around each finger in use, wide enough to see past a fingertip. */
export function drawFingers(
  ctx: CanvasRenderingContext2D, pxPerMm: number, tracker: FingerTracker, colour: string,
): void {
  ctx.save();
  ctx.scale(pxPerMm, pxPerMm);
  for (const f of tracker.fingers) {
    ctx.strokeStyle = f.trigger ? '#ffffff' : colour;
    ctx.globalAlpha = f.trigger ? 0.9 : 0.45;
    ctx.lineWidth = f.trigger ? 1.2 : 0.7;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
