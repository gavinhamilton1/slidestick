import { CONFIG } from '../config';
import {
  bindSimulatorInput, hasTouchSupport, PieceSimulator, TouchSource, type FrameSource,
  type PieceProfile,
} from '../piece';
import { loadControls } from './settings';
import { isPositive, load, remove, save } from './storage';

export type InputKind = 'touch' | 'sim';

/** Whether there is a touchscreen. `?sim=1` pretends there isn't and `?sim=0` that there is. */
export function canTouch(): boolean {
  const flag = new URLSearchParams(location.search).get('sim');
  return flag === null ? hasTouchSupport() : flag !== '1';
}

/** Whether a touchscreen device has a mouse or trackpad as well, like many laptops. */
export const hasMouse = (): boolean => matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;

export function inputKind(): InputKind {
  return canTouch() && loadControls() !== 'mouse' ? 'touch' : 'sim';
}

/** A starting guess, good enough to show something before calibration. */
function guessPxPerMm(kind: InputKind): number {
  if (kind === 'sim') return CONFIG.scale.simulatorPxPerMm;
  // iPadOS reports itself as a Mac, but Macs have no touch screen.
  const apple = /iPad|iPhone|Macintosh/.test(navigator.userAgent);
  return apple ? CONFIG.scale.ipadPxPerMm : CONFIG.scale.androidPxPerMm;
}

const scaleKey = (kind: InputKind, profile: PieceProfile) => `scale.${kind}.${profile.id}`;

export function loadScale(
  kind: InputKind, profile: PieceProfile,
): { pxPerMm: number; calibrated: boolean } {
  const saved = load(scaleKey(kind, profile), isPositive);
  return { pxPerMm: saved ?? guessPxPerMm(kind), calibrated: saved !== null };
}

export function saveScale(kind: InputKind, profile: PieceProfile, pxPerMm: number): void {
  save(scaleKey(kind, profile), pxPerMm);
}

export function clearScale(kind: InputKind, profile: PieceProfile): void {
  remove(scaleKey(kind, profile));
}

export interface Input {
  source: FrameSource;
  simulator: PieceSimulator | null;
  dispose(): void;
}

export function createInput(
  kind: InputKind, surface: HTMLElement, profile: PieceProfile,
  simulatorPxPerMm = CONFIG.scale.simulatorPxPerMm,
): Input {
  if (kind === 'touch') {
    const source = new TouchSource(surface);
    return { source, simulator: null, dispose: () => source.dispose() };
  }
  // `?simScale=6.4` gives the virtual screen another size, to try calibration.
  const asked = Number(new URLSearchParams(location.search).get('simScale'));
  const sim = new PieceSimulator(
    profile, CONFIG.piece.simulator, asked > 0 ? asked : simulatorPxPerMm,
  );
  const unbind = bindSimulatorInput(surface, sim, CONFIG.piece.simulator);
  return { source: sim, simulator: sim, dispose: () => { unbind(); sim.dispose(); } };
}
