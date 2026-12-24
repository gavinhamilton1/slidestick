import { DRIVE } from './config';
import type { Places } from './reader';

const P = DRIVE.piece, S = DRIVE.screen;

export interface Layout {
  pxPerMm: number;
  /** The middle of each control, in mm from the top left of the screen. */
  places: Places;
  /** Where the city is drawn, in px. */
  view: { w: number; h: number };
  /** The controls are over the city, one hand on each side. */
  over: boolean;
}

/** Where everything goes. A printed piece stands at the bottom of an upright screen, at its real size. */
export function layoutFor(w: number, h: number, printedPxPerMm: number | null): Layout {
  const from = (x: number, y: number): Places => ({ wheel: { x: x + P.wheel.x, y: y + P.wheel.y }, gear: { x: x + P.gear.x, y: y + P.gear.y }, brake: { x: x + P.brake.x, y: y + P.brake.y } });
  if (printedPxPerMm === null && w > h) {
    const tall = P.frame.h + S.roomMm * 2, s = Math.min((h * S.wideShare) / tall, (w * S.wideSide) / (P.wheel.r * 2 + S.roomMm * 2));
    const mmW = w / s, y = h / s - S.roomMm - P.frame.h / 2, right = from(mmW - S.roomMm - P.brake.x - P.cap.w / 2 - 2, y);
    return { pxPerMm: s, places: { ...right, wheel: { x: S.roomMm + P.wheel.r, y } }, view: { w, h }, over: true };
  }
  const s = printedPxPerMm ?? Math.min(w / (P.frame.w + S.roomMm * 2), (h * S.share) / (P.frame.h + S.roomMm * 2));
  const y = h / s - (printedPxPerMm === null ? S.roomMm : P.edgeMm) - P.frame.h / 2;
  return { pxPerMm: s, places: from(w / s / 2, y), view: { w, h: Math.max(80, Math.round((y - P.frame.h / 2 - S.roomMm) * s)) }, over: false };
}
