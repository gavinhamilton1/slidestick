import { CONFIG } from '../config';
import { toScreen, toWorld, type Pose, type Vec } from '../link/layout';
import { prepareCanvas } from './labDraw';

const LINK = CONFIG.link;

export interface LinkedView {
  /** Where this screen is, once it has been lined up. */
  pose: Pose | null;
  ball: Vec | null;
  /** The middles of the other screens. All positions are in this screen's mm. */
  others: readonly Vec[];
  swipe: { from: Vec; to: Vec } | null;
}

/** One screen's window onto a table that all the linked screens share. */
export function drawLinked(canvas: HTMLCanvasElement, pxPerMm: number, view: LinkedView): void {
  const { ctx, w, h } = prepareCanvas(canvas);
  ctx.fillStyle = '#070b16';
  ctx.fillRect(0, 0, w, h);
  ctx.scale(pxPerMm, pxPerMm);
  const width = w / pxPerMm, height = h / pxPerMm;
  ctx.lineCap = 'round';
  const stroke = (a: Vec, b: Vec) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  if (view.pose) {
    // One grid for every screen, so the lines should carry on across the gap.
    const { pose } = view;
    const corners = [[0, 0], [width, 0], [0, height], [width, height]]
      .map(([x, y]) => toWorld({ x: x!, y: y! }, pose));
    const xs = corners.map((c) => c.x), ys = corners.map((c) => c.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    ctx.strokeStyle = '#1b2744';
    ctx.lineWidth = 0.4;
    for (let x = Math.ceil(left / LINK.grid) * LINK.grid; x <= right; x += LINK.grid) {
      stroke(toScreen({ x, y: top }, pose), toScreen({ x, y: bottom }, pose));
    }
    for (let y = Math.ceil(top / LINK.grid) * LINK.grid; y <= bottom; y += LINK.grid) {
      stroke(toScreen({ x: left, y }, pose), toScreen({ x: right, y }, pose));
    }
    ctx.strokeStyle = '#3f67b8';
    ctx.lineWidth = 1.2;
    for (const other of view.others) stroke({ x: width / 2, y: height / 2 }, other);
  }
  if (view.swipe) {
    ctx.strokeStyle = '#ffb454';
    ctx.lineWidth = 2.5;
    stroke(view.swipe.from, view.swipe.to);
  }
  if (view.ball) {
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(view.ball.x, view.ball.y, LINK.ball.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}
