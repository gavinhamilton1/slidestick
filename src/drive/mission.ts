import type { City } from './city';
import { DRIVE } from './config';
import type { DriveWorld, Place } from './world';

const M = DRIVE.mission;

/** One job. There is only one kind so far, which is to drive somewhere and stop. */
export interface Job { name: string; brief: string; done: string; start: Place; goal: { x: number; z: number } }

/** On the left of a road, as we do here. */
const LANE = 3.5;

/** Going north from the bottom of the map. */
export const startOf = (c: City): Place => ({ x: c.upX[2]! - LANE, z: c.acrossZ.at(-1)! - 20, heading: 0 });

export const delivery = (c: City): Job => ({
  name: 'Special delivery',
  brief: 'Take the parcel to the yellow light and stop inside the ring.',
  done: 'Parcel delivered!',
  start: startOf(c),
  goal: { x: c.upX[4]! - LANE, z: (c.acrossZ[1]! + c.acrossZ[2]!) / 2 },
});

export class Mission {
  done = false;
  private stoppedS = 0;
  constructor(readonly job: Job) {}

  distance(w: DriveWorld): number { return Math.hypot(this.job.goal.x - w.x, this.job.goal.z - w.z); }
  /** Which way it is, in radians clockwise from where the car points. */
  bearing(w: DriveWorld): number {
    const a = Math.atan2(this.job.goal.x - w.x, w.z - this.job.goal.z) - w.heading;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  update(w: DriveWorld, dt: number): void {
    if (this.done) return;
    this.stoppedS = this.distance(w) < M.ringM && Math.hypot(w.vx, w.vz) < M.stopped ? this.stoppedS + dt : 0;
    if (this.stoppedS >= M.holdS) this.done = true;
  }
}
