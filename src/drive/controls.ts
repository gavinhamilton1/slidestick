import { DRIVE } from './config';
import type { Layout } from './layout';
import { GEARS, gearLevel, type DriveReader, type Driving } from './reader';

const P = DRIVE.piece;

/** Draws the wheel and the sliders, in mm, or only their outlines when the printed piece is standing on them. */
export class ControlsView {
  readonly el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private wheel!: SVGElement; private gear!: SVGElement; private brake!: SVGElement;
  private numbers: SVGElement[] = [];

  constructor() { this.el.setAttribute('class', 'controls'); this.el.setAttribute('aria-hidden', 'true'); }

  place(l: Layout, w: number, h: number, printed: boolean): void {
    const { wheel, gear, brake } = l.places, G = P.gear.travel, B = P.brake.travel, R = P.wheel.r, C = P.cap;
    this.el.setAttribute('viewBox', `0 0 ${w / l.pxPerMm} ${h / l.pxPerMm}`);
    this.el.toggleAttribute('data-printed', printed);
    const slot = (travel: number) => `<rect class="slot" x="-7" y="${-travel / 2 - 9}" width="14" height="${travel + 18}" rx="5"/>`;
    const cap = (name: string) => `<g data-part="${name}" class="cap"><rect x="${-C.w / 2}" y="${-C.l / 2}" width="${C.w}" height="${C.l}" rx="3"/><path d="M-5 -3H5M-5 0H5M-5 3H5"/></g>`;
    this.el.innerHTML = `
      ${l.over ? `<rect class="panel" x="${gear.x - 18}" y="${brake.y - B / 2 - 14}" width="${brake.x - gear.x + 30}" height="80" rx="7"/>` : ''}
      <g transform="translate(${wheel.x} ${wheel.y})">
        <circle class="well" r="${R}"/>
        <g data-part="wheel" class="wheel">
          <path class="spokes" d="M-34 0H34M0 0V34"/>
          <circle class="rim" r="${R - 6.5}"/>
          <circle class="hub" r="12"/>
          <circle class="top" cy="${-P.wheel.contactR - 4}" r="3"/>
        </g>
      </g>
      <g transform="translate(${gear.x} ${gear.y})">${slot(G)}
        ${GEARS.map((n) => `<text data-gear="${n}" x="-12.5" y="${G * (0.5 - gearLevel(n)) + 2.4}">${'RNF'[n + 1]}</text>`).join('')}
        ${cap('gear')}<text class="name" y="${G / 2 + 16}">GEAR</text></g>
      <g transform="translate(${brake.x} ${brake.y})">${slot(B)}${cap('brake')}<text class="name" y="${B / 2 + 16}">BRAKE</text></g>`;
    const part = (n: string) => this.el.querySelector<SVGElement>(`[data-part="${n}"]`)!;
    [this.wheel, this.gear, this.brake] = [part('wheel'), part('gear'), part('brake')];
    this.numbers = [...this.el.querySelectorAll<SVGElement>('[data-gear]')];
  }

  draw(r: DriveReader, d: Driving): void {
    // With the keyboard the wheel turns as if somebody was turning it.
    const angle = r.wheel.held || Math.abs(r.angle) > 0.02 ? r.angle : d.steer * P.lock * 0.75;
    this.wheel.setAttribute('transform', `rotate(${((angle * 180) / Math.PI).toFixed(1)})`);
    this.wheel.toggleAttribute('data-held', d.holding);
    this.gear.setAttribute('transform', `translate(0 ${(P.gear.travel * (0.5 - r.gearSlide.level)).toFixed(2)})`);
    this.gear.toggleAttribute('data-held', r.gearSlide.held);
    const level = r.brakeSlide.held ? r.brakeSlide.level : 1 - d.handbrake;
    this.brake.setAttribute('transform', `translate(0 ${(P.brake.travel * (0.5 - level)).toFixed(2)})`);
    this.brake.toggleAttribute('data-held', d.handbrake > 0);
    this.numbers.forEach((n, i) => n.toggleAttribute('data-on', d.gear === GEARS[i]));
  }
}
