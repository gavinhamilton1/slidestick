import { FrameEmitter } from './emitter';
import { padPosition } from './solver';
import type { FrameSource, PadId, PieceProfile, Pose, SimulatorConfig, TouchPoint } from './types';

export type SimulatorMode = 'held' | 'released' | 'lifted';

/** Normally distributed random number with a standard deviation of 1. */
export function gaussian(random: () => number = Math.random): number {
  return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

/**
 * A virtual piece. It produces pad touches, not poses, so everything
 * downstream runs exactly as it would with the real thing.
 */
export class PieceSimulator extends FrameEmitter implements FrameSource {
  pose: Pose = { x: 0, y: 0, heading: 0 }; // mm
  noise = false;
  /** Degrees per second while a rotate key is held. */
  spin = 0;

  private mode_: SimulatorMode = 'held';
  private pressed = false;
  private nextId = 1;
  private readonly contacts = new Map<PadId, number>();
  private queue: { t: number; run: (t: number) => void }[] = [];
  private lastUpdate = -Infinity;
  private lastMove = -Infinity;
  private dirty = false;

  constructor(
    private profile: PieceProfile,
    private readonly cfg: SimulatorConfig,
    readonly pxPerMm: number,
    private readonly random: () => number = Math.random,
  ) {
    super();
  }

  get mode(): SimulatorMode {
    return this.mode_;
  }

  setProfile(profile: PieceProfile, t: number): void {
    this.queue = [];
    this.setContacts(t, []);
    this.profile = profile;
    this.pressed = false;
    this.mode_ = 'lifted';
    this.place(t);
  }

  moveTo(xMm: number, yMm: number): void {
    this.pose.x = xMm;
    this.pose.y = yMm;
    this.dirty = true;
  }

  rotateBy(deg: number): void {
    this.pose.heading += (deg * Math.PI) / 180;
    this.dirty = true;
  }

  press(t: number): void {
    if (this.mode_ !== 'held' || this.pressed || this.queue.length > 0) return;
    this.pressed = true;
    this.setContacts(t, this.restingPads());
  }

  unpress(t: number): void {
    if (!this.pressed) return;
    this.pressed = false;
    if (this.mode_ === 'held') this.setContacts(t, this.restingPads());
  }

  /** Let go of the piece. Every pad vanishes although it is still there. */
  release(t: number): void {
    if (this.mode_ !== 'held') return;
    this.mode_ = 'released';
    this.pressed = false;
    this.queue = [];
    this.setContacts(t, []);
  }

  /** Pick the piece up. LIFT stays on the glass a little longer. */
  lift(t: number, gapMs: number = this.cfg.liftGapMs): void {
    if (this.mode_ !== 'held') return;
    this.mode_ = 'lifted';
    this.pressed = false;
    this.queue = [];
    this.setContacts(t, ['LIFT']);
    this.queue.push({ t: t + gapMs, run: (at) => this.setContacts(at, []) });
  }

  /** Touch the piece again, or put it back on the glass. */
  place(t: number): void {
    if (this.mode_ === 'held') return;
    const dropped = this.mode_ === 'lifted';
    this.mode_ = 'held';
    this.queue = [];
    if (!dropped) {
      this.setContacts(t, this.restingPads());
      return;
    }
    this.setContacts(t, ['LIFT']);
    this.queue.push({
      t: t + this.cfg.liftGapMs, run: (at) => this.setContacts(at, this.restingPads()),
    });
  }

  toggleRelease(t: number): void {
    if (this.mode_ === 'held') this.release(t);
    else this.place(t);
  }

  toggleLift(t: number): void {
    if (this.mode_ === 'held') this.lift(t);
    else this.place(t);
  }

  update(now: number): void {
    while (this.queue[0] && this.queue[0].t <= now) {
      const job = this.queue.shift()!;
      job.run(job.t);
    }
    const dt = Math.min(0.1, Math.max(0, (now - this.lastUpdate) / 1000));
    this.lastUpdate = now;
    if (this.spin !== 0) this.rotateBy(this.spin * dt);

    // 1 ms of slack so a 60 Hz display does not skip every other frame.
    const due = now - this.lastMove >= this.cfg.frameMs - 1;
    if (due && this.contacts.size > 0 && (this.dirty || this.noise)) {
      this.lastMove = now;
      this.dirty = false;
      this.emit({
        t: now, kind: 'move', touches: this.sample(), changed: [...this.contacts.values()],
      });
    }
  }

  dispose(): void {
    this.queue = [];
    this.clearListeners();
  }

  private restingPads(): PadId[] {
    return this.profile.pads
      .filter((p) => p.kind !== 'trigger' || this.pressed)
      .map((p) => p.id);
  }

  private setContacts(t: number, pads: PadId[]): void {
    const lost: number[] = [];
    for (const [pad, id] of [...this.contacts]) {
      if (pads.includes(pad)) continue;
      this.contacts.delete(pad);
      lost.push(id);
    }
    if (lost.length > 0) this.emit({ t, kind: 'end', touches: this.sample(), changed: lost });

    const added: number[] = [];
    for (const pad of pads) {
      if (this.contacts.has(pad)) continue;
      // The trigger does not exist on every profile.
      if (!this.profile.pads.some((p) => p.id === pad)) continue;
      const id = this.nextId++;
      this.contacts.set(pad, id);
      added.push(id);
    }
    if (added.length > 0) this.emit({ t, kind: 'start', touches: this.sample(), changed: added });
  }

  private sample(): TouchPoint[] {
    const sd = this.noise ? this.cfg.noiseMm : 0;
    return [...this.contacts].map(([padId, id]) => {
      const pad = this.profile.pads.find((p) => p.id === padId)!;
      const at = padPosition(pad, this.pose);
      return {
        id,
        x: (at.x + sd * gaussian(this.random)) * this.pxPerMm,
        y: (at.y + sd * gaussian(this.random)) * this.pxPerMm,
      };
    });
  }
}

/** Connect mouse and keyboard to a simulated piece. Returns a detach function. */
export function bindSimulatorInput(
  surface: HTMLElement, sim: PieceSimulator, cfg: SimulatorConfig,
): () => void {
  const abort = new AbortController();
  const { signal } = abort;
  const held = new Set<string>();
  const updateSpin = () => {
    sim.spin = ((held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0)) * cfg.keyDegPerSec;
  };

  surface.addEventListener('mousemove', (e) => {
    const box = surface.getBoundingClientRect();
    sim.moveTo((e.clientX - box.left) / sim.pxPerMm, (e.clientY - box.top) / sim.pxPerMm);
  }, { signal });
  surface.addEventListener('mousedown', (e) => {
    if (e.button === 0) sim.press(e.timeStamp);
  }, { signal });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) sim.unpress(e.timeStamp);
  }, { signal });
  surface.addEventListener('wheel', (e) => {
    e.preventDefault();
    sim.rotateBy(e.deltaY * cfg.wheelDegPerPx);
  }, { passive: false, signal });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.code) {
      case 'Space': if (!e.repeat) sim.press(e.timeStamp); break;
      case 'KeyQ': case 'KeyE': held.add(e.code); updateSpin(); break;
      case 'KeyR': if (!e.repeat) sim.toggleRelease(e.timeStamp); break;
      case 'KeyL': if (!e.repeat) sim.toggleLift(e.timeStamp); break;
      case 'KeyN': if (!e.repeat) sim.noise = !sim.noise; break;
      default: return;
    }
    e.preventDefault(); // Space would otherwise click a focused button
  }, { signal });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      sim.unpress(e.timeStamp);
    }
    if (held.delete(e.code)) updateSpin();
  }, { signal });
  window.addEventListener('blur', () => {
    held.clear();
    updateSpin();
    sim.unpress(performance.now());
  }, { signal });

  return () => abort.abort();
}
