import { CONFIG } from '../config';

const F = CONFIG.game.flow;

export type Phase = 'placing' | 'countdown' | 'playing' | 'slow' | 'paused';
export type Grip = 'ABSENT' | 'TRACKING' | 'RELEASED' | 'LIFTED';

/** Decides how fast time runs, from whether the rocket is being held. */
export class Flow {
  phase: Phase = 'placing';
  private timer = 0;

  /** Real seconds. Call once per frame. */
  update(dt: number, grip: Grip): void {
    this.timer += dt;
    const held = grip === 'TRACKING';
    switch (this.phase) {
      case 'placing':
      case 'paused':
        if (held) this.enter('countdown');
        break;
      case 'countdown':
        if (!held) this.enter('paused');
        else if (this.timer >= F.countdownS) this.enter('playing');
        break;
      case 'playing':
        if (grip === 'RELEASED') this.enter('slow');
        else if (!held) this.enter('paused');
        break;
      case 'slow':
        // A fast lift can look like a release. It just pauses a little later.
        if (held) this.enter('playing');
        else if (grip !== 'RELEASED' || this.timer >= F.slowMaxS) this.enter('paused');
        break;
    }
  }

  pause(): void {
    if (this.phase !== 'placing') this.enter('paused');
  }

  get timeScale(): number {
    if (this.phase === 'playing') return 1;
    return this.phase === 'slow' ? F.slowScale : 0;
  }

  /** 0 to 1 through the countdown or the slow motion. */
  get progress(): number {
    const total = this.phase === 'countdown' ? F.countdownS : F.slowMaxS;
    return Math.min(1, this.timer / total);
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.timer = 0;
  }
}
