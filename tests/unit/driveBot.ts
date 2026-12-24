import { delivery, Mission } from '../../src/drive/mission';
import { makeCity } from '../../src/drive/city';
import type { Driving } from '../../src/drive/reader';
import { DriveWorld } from '../../src/drive/world';

export const DT = 1 / 120;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Drives the delivery along the roads with only what the piece has: the wheel, the gears and the handbrake. */
export function driveDelivery(limitS = 120) {
  const city = makeCity(), job = delivery(city), w = new DriveWorld(city, job.start), m = new Mission(job);
  const crashes: number[] = [], gears = new Set<number>();
  w.onCrash = (s) => crashes.push(s);
  const corner = city.acrossZ[2]!, path = [{ x: job.start.x, z: corner }, { x: job.goal.x, z: corner }, job.goal];
  let t = 0, at = 0, gear = 1, stopping = false;
  for (; t < limitS && !m.done; t += DT) {
    const to = path[at]!, far = Math.hypot(to.x - w.x, to.z - w.z), last = at === path.length - 1;
    if (!last && far < 9) { at++; continue; }
    const off = wrap(Math.atan2(to.x - w.x, w.z - to.z) - w.heading), safe = last ? Math.sqrt(2 * 5 * Math.max(0, far - 2)) : 6.5 + far * 0.3;
    const straight = Math.abs(off) < 0.15; // nobody changes up halfway round a corner
    if (straight && w.speed > 8.5 && gear === 1 && far > 40) gear = 2;
    else if (straight && w.speed > 16 && gear === 2 && far > 70) gear = 3;
    else if (far < 35) gear = 1;
    stopping ||= last && far < 4;
    gears.add(gear);
    const d: Driving = { holding: !stopping, steer: stopping ? 0 : Math.max(-1, Math.min(1, off * 2)), gear, handbrake: w.speed > safe || stopping ? 0.45 : 0 };
    w.step(DT, d);
    m.update(w, DT);
  }
  return { done: m.done, t, crashes, gears: [...gears], left: m.distance(w) };
}
