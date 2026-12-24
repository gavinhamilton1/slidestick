import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clearTo, makeCity, type City } from '../../src/drive/city';
import { DRIVE } from '../../src/drive/config';
import { delivery, Mission, startOf } from '../../src/drive/mission';
import { Driver, DriveReader, GEARS, gearLevel, steerFor, type Driving } from '../../src/drive/reader';
import { DriveWorld } from '../../src/drive/world';
import { driveDelivery, DT } from './driveBot';
import { DEG, SCALE } from './helpers';

const P = DRIVE.piece, C = DRIVE.car, MID = { x: 80, y: 180 };
const PLACES = { wheel: { x: MID.x + P.wheel.x, y: MID.y + P.wheel.y }, gear: { x: MID.x + P.gear.x, y: MID.y + P.gear.y }, brake: { x: MID.x + P.brake.x, y: MID.y + P.brake.y } };
interface Pt { id: number; x: number; y: number }

function rig(fingers = false, shift = { x: 0, y: 0 }) {
  const reader = new DriveReader(PLACES, SCALE, fingers);
  let t = 1000;
  const send = (points: Pt[], dt = 8) => {
    t += dt;
    reader.handleFrame({ t, kind: 'move', changed: [], touches: points.map((p) => ({ id: p.id, x: (p.x + shift.x) * SCALE, y: (p.y + shift.y) * SCALE })) });
  };
  const wheel = (deg: number, id = 1, r = P.wheel.contactR): Pt => ({ id, x: PLACES.wheel.x + r * Math.sin(deg * DEG), y: PLACES.wheel.y - r * Math.cos(deg * DEG) });
  const gear = (g: number, id = 2): Pt => ({ id, x: PLACES.gear.x, y: PLACES.gear.y + P.gear.travel * (0.5 - gearLevel(g)) });
  const brake = (pulled: number, id = 3): Pt => ({ id, x: PLACES.brake.x, y: PLACES.brake.y + P.brake.travel * (pulled - 0.5) });
  return { reader, send, wheel, gear, brake, now: () => t };
}

describe('the driving tapbit', () => {
  it('has its controls where the 3D model does', () => {
    const scad = readFileSync('models/drive/Drive.scad', 'utf8');
    const read = (name: string) => JSON.parse(new RegExp(`^${name}\\s*=\\s*([^;]+);`, 'm').exec(scad)![1]!) as number & number[];
    const [w, d] = [read('W'), read('D')], from = ([x, y]: number[]) => ({ x: x! - w / 2, y: d / 2 - y! });
    expect(P.frame).toMatchObject({ w, h: d, front: read('front') });
    expect(P.wheel).toEqual({ ...from(read('wheel_at')), r: read('wheel_d') / 2, contactR: read('contact_r') });
    expect(P.gear).toMatchObject({ ...from(read('gear_at')), travel: read('gear_travel') });
    expect(P.brake).toMatchObject({ ...from(read('brake_at')), travel: read('brake_travel') });
    expect(P.lock / DEG).toBeCloseTo(read('lock'));
  });

  it('knows how far the wheel is turned from the moment it is held', () => {
    for (const deg of [-135, -90, -20, 0, 45, 90, 135]) {
      const { reader, send, wheel } = rig();
      send([wheel(deg)]);
      expect(reader.angle / DEG).toBeCloseTo(deg, 5);
    }
  });

  it('follows the wheel from lock to lock, with the frame out of place', () => {
    const { reader, send, wheel } = rig(false, { x: 2, y: -2 });
    for (let n = 0; n < 2; n++) {
      for (let a = -135; a <= 135; a += 3) send([wheel(a)]);
      for (let a = 135; a >= -135; a -= 3) send([wheel(a)]);
    }
    for (let a = -135; a <= 60; a += 3) send([wheel(a)]);
    expect(reader.wheel.measured).not.toBeNull();
    expect(reader.angle / DEG).toBeCloseTo(60, 0);
    expect(reader.strays).toBe(0);
  });

  it('turns the car more as the wheel turns more, the same both ways', () => {
    expect(steerFor(0)).toBe(0);
    expect(steerFor(1 * DEG)).toBe(0);
    expect(steerFor(P.lock)).toBe(1);
    let last = 0;
    for (let a = 5; a <= 135; a += 5) {
      const s = steerFor(a * DEG);
      expect(s).toBeGreaterThan(last);
      expect(steerFor(-a * DEG)).toBeCloseTo(-s);
      last = s;
    }
  });

  it('reads forward, neutral and reverse, and drops into the nearest when it is let go between two', () => {
    const { reader, send, gear } = rig();
    expect(reader.gear).toBe(0); // so that the car waits for you
    for (const g of [0, 1, 0, -1, 1, -1]) { send([gear(g)]); expect(reader.gear).toBe(g); }
    send([gear(0.7)]);
    send([]);
    expect(reader.gear).toBe(1);
    expect(reader.gearSlide.level).toBeCloseTo(gearLevel(1));
  });

  it('does not flicker between two gears', () => {
    const { reader, send, gear } = rig(), seen: number[] = [];
    send([gear(0)]);
    for (let i = 0; i < 40; i++) { send([gear(0.5 + (i % 2 ? 0.08 : -0.08))]); seen.push(reader.gear); }
    expect(new Set(seen)).toEqual(new Set([0]));
  });

  it('pulls the handbrake on, and takes it off when it is let go', () => {
    const { reader, send, brake } = rig();
    send([brake(0)]); expect(reader.handbrake).toBe(0);
    send([brake(0.5)]); expect(reader.handbrake).toBeGreaterThan(0.4); expect(reader.handbrake).toBeLessThan(0.7);
    send([brake(1)]); expect(reader.handbrake).toBe(1);
    send([]); expect(reader.handbrake).toBe(0);
  });

  it('needs 3 touches at the most, and never mixes the controls up with the frame 3 mm out', () => {
    for (const shift of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
      const { reader, send, wheel, gear, brake } = rig(false, { x: shift[0]!, y: shift[1]! });
      for (let a = -135; a <= 135; a += 9) for (const g of GEARS) {
        send([wheel(a), gear(g), brake((g + 1) / 2)]);
        expect([reader.wheel.id, reader.gearSlide.id, reader.brakeSlide.id]).toEqual([1, 2, 3]);
        expect(reader.gear).toBe(g);
        send([]);
      }
      expect([reader.most, reader.strays]).toEqual([3, 0]);
    }
  });

  it('is held until the hand has been gone for a moment, and a cut-out changes nothing', () => {
    const { reader, send, wheel, now } = rig();
    expect(reader.holding(now())).toBe(false);
    send([wheel(40)]); send([], 8);
    expect(reader.holding(now() + 100)).toBe(true);
    expect(reader.angle / DEG).toBeCloseTo(40);
    expect(reader.holding(now() + DRIVE.reading.gapMs + 1)).toBe(false);
    reader.settle(now() + 1000, 1); // a printed wheel stays where it is
    expect(reader.angle / DEG).toBeCloseTo(40);
  });

  it('works with fingers on a drawn wheel, which never jumps and goes back to the middle', () => {
    const { reader, send, wheel, now } = rig(true);
    send([wheel(70)]); expect(reader.angle).toBe(0);
    for (let a = 70; a <= 130; a += 5) send([wheel(a)]);
    expect(reader.angle / DEG).toBeCloseTo(60, 5);
    for (let a = 130; a <= 400; a += 5) send([wheel(a)]);
    expect(reader.angle).toBeCloseTo(P.lock);
    send([]);
    reader.settle(now() + 1000, 1);
    expect(Math.abs(reader.angle)).toBeLessThan(0.01);
  });

  it('works with the keyboard as well', () => {
    const { reader } = rig(true), d = new Driver();
    const go = (s: number) => { let r!: Driving; for (let i = 0; i < s * 60; i++) r = d.update(reader, 1e6, 1 / 60); return r; };
    d.keys.add('arrowleft'); reader.setGear(1);
    expect(go(1)).toMatchObject({ steer: -DRIVE.keys.most, gear: 1, handbrake: 0 });
    d.keys.clear(); d.keys.add(' '); reader.setGear(-1);
    expect(go(1)).toMatchObject({ steer: 0, gear: -1, handbrake: 1 });
  });
});

/** A car in the middle of nowhere, or with only what you give it. */
function lonely(solid: City['solid'] = []) {
  const city = { ...makeCity(), solid, trees: [], posts: [] }, w = new DriveWorld(city, { x: 0, z: 0, heading: 0 });
  const run = (s: number, d: Partial<Driving>, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(s / DT); i++) { w.step(DT, { holding: true, steer: 0, gear: 1, handbrake: 0, ...d }); each(); }
  };
  return { w, run };
}

describe('the car', () => {
  it('sets off by itself in forward, and rolls to a stop in neutral', () => {
    const { w, run } = lonely();
    run(2, { gear: 0 });
    expect(w.speed).toBe(0);
    run(3, { holding: false }); // whether or not anybody is steering
    expect(w.speed).toBeGreaterThan(8);
    expect(w.z).toBeLessThan(-10); // north
    run(1, { gear: 0 });
    expect(w.speed).toBeGreaterThan(5);
    run(8, { gear: 0 });
    expect(w.speed).toBe(0);
  });

  it('has a top speed, and gets near it in a few seconds', () => {
    const { w, run } = lonely();
    run(5, {});
    expect(w.speed).toBeGreaterThan(C.forward.top * 0.9);
    run(20, {});
    expect(w.speed).toBeLessThanOrEqual(C.forward.top);
  });

  it('eases off by itself, so that a corner fits in the road at top speed', () => {
    const { w, run } = lonely(), road = DRIVE.city.road;
    run(10, {});
    const z = w.z, before = w.speed;
    let across = Infinity;
    run(3, { steer: DRIVE.keys.most }, () => { if (w.heading < Math.PI / 2) across = z - w.z; });
    expect(across).toBeLessThan(road * 1.05);
    expect(w.speed).toBeLessThan(before * 0.65);
    run(4, {});
    expect(w.speed).toBeGreaterThan(before * 0.9); // and then it picks up again
  });

  it('turns the way that the wheel does, and tighter when it is slower', () => {
    const wide = (speed: number) => {
      const { w, run } = lonely();
      w.vz = -speed;
      run(0.4, { steer: 1 });
      expect(w.yawRate).toBeGreaterThan(0);
      return Math.hypot(w.vx, w.vz) / w.yawRate;
    };
    expect(wide(7)).toBeLessThan(12); // round a corner in this city
    expect(wide(16)).toBeGreaterThan(wide(7) * 1.5);
    const { w, run } = lonely();
    run(2, {}); run(1, { steer: -1 });
    expect(w.heading).toBeLessThan(-0.3);
  });

  it('slides with the handbrake on in a turn, and grips again when it comes off', () => {
    const corner = (handbrake: number) => {
      const { w, run } = lonely();
      let most = 0;
      run(5, {});
      run(0.9, { steer: 1, handbrake }, () => { most = Math.max(most, Math.abs(w.slide)); });
      return { w, run, most, turned: w.heading };
    };
    const grip = corner(0), slide = corner(1);
    expect(grip.most).toBeLessThan(C.skid);
    expect(slide.most).toBeGreaterThan(5);
    expect(slide.w.skidding).toBe(true);
    expect(slide.turned).toBeGreaterThan(grip.turned * 1.2);
    slide.run(1.2, {});
    expect(Math.abs(slide.w.slide)).toBeLessThan(0.5);
    expect(slide.w.speed).toBeGreaterThan(5);
  });

  it('is stopped and held by the handbrake, even in forward', () => {
    const { w, run } = lonely();
    run(5, {});
    run(3, { handbrake: 1 });
    expect(Math.hypot(w.vx, w.vz)).toBeLessThan(0.05);
    const z = w.z;
    run(2, { handbrake: 1 });
    expect(w.z).toBeCloseTo(z, 2);
    run(3, {}); run(8, { handbrake: 0.45 }); // and halfway on is enough
    expect(Math.hypot(w.vx, w.vz)).toBeLessThan(0.05);
  });

  it('never goes through a wall, at any speed or angle', () => {
    const wall = { x0: -200, z0: -72, x1: 200, z1: -60 };
    for (const heading of [0, 0.4, 0.9, 1.3]) {
      const { w, run } = lonely([wall]);
      w.put({ x: 0, z: -20, heading });
      w.vx = Math.sin(heading) * 37; w.vz = -Math.cos(heading) * 37;
      let hits = 0;
      w.onCrash = () => hits++;
      run(10, {}, () => expect(w.z).toBeGreaterThan(-60 + 0.9));
      expect(hits).toBeGreaterThan(0);
    }
  });

  it('knows when its nose is stuck, and reverse gets it out', () => {
    const { w, run } = lonely([{ x0: -8, z0: -30, x1: 8, z1: -12 }]);
    run(6, {});
    expect(w.stuck).toBeGreaterThan(C.stuckS);
    const at = w.z;
    run(2, { gear: -1 });
    expect(w.stuck).toBe(0);
    expect(w.z).toBeGreaterThan(at + 5);
  });

  it('reverses slowly, and the back goes the way that the wheel is turned', () => {
    const { w, run } = lonely();
    run(4, { gear: -1 });
    expect(w.speed).toBeLessThan(-C.reverse.top * 0.85);
    expect(w.speed).toBeGreaterThanOrEqual(-C.reverse.top);
    run(1, { gear: -1, steer: 1 });
    expect(w.heading).toBeLessThan(-0.3); // so the nose swings left
    expect(w.x).toBeGreaterThan(0); // and it backs away to the right
    run(2, { gear: -1, handbrake: 1 });
    expect(w.speed).toBeCloseTo(0);
  });

  it('slows down before it changes direction, both ways', () => {
    const { w, run } = lonely();
    run(3, {});
    run(0.5, { gear: -1 });
    expect(w.speed).toBeGreaterThan(3);
    run(3, { gear: -1 });
    expect(w.speed).toBeLessThan(-3);
    run(3, {});
    expect(w.speed).toBeGreaterThan(3);
  });
});

describe('damage', () => {
  const wall = [{ x0: -200, z0: -72, x1: 200, z1: -60 }];
  /** Hits a wall head on, and says where. */
  const crash = (speed: number, heading = 0) => {
    const { w, run } = lonely(wall), hits: { hard: number; at: { x: number; z: number; nx: number; nz: number } }[] = [];
    w.onCrash = (hard, at) => hits.push({ hard, at: { ...at } });
    w.put({ x: 0, z: -56, heading });
    w.vx = Math.sin(heading) * speed; w.vz = -Math.cos(heading) * speed;
    run(1, { gear: 0 });
    return { w, run, hits };
  };

  it('comes from hard knocks and not from gentle ones', () => {
    expect(crash(2).w.damage).toBe(0);
    expect(crash(6).w.damage).toBeGreaterThan(0.05);
    expect(crash(C.forward.top).w.damage).toBeGreaterThan(crash(6).w.damage * 2);
    expect(crash(C.forward.top).w.damage).toBeLessThan(0.5); // so it takes a few of them
  });

  it('says where the car was hit, and which way that pushes the metal', () => {
    const front = crash(10).hits[0]!;
    expect(front.hard).toBeGreaterThan(8);
    expect(front.at.z).toBeCloseTo(-(C.hit.out + C.hit.r));
    expect(front.at.x).toBeCloseTo(0);
    expect(front.at.nz).toBeCloseTo(1); // towards the back
    const back = crash(-6, Math.PI).hits; // facing away and rolling backwards into it
    expect(back[0]!.at.z).toBeCloseTo(C.hit.out + C.hit.r);
    expect(back[0]!.at.nz).toBeCloseTo(-1);
    const right = crash(10, -0.9).hits[0]!; // going left along it, so that the right side of the nose touches
    expect(right.at.x).toBeGreaterThan(0.5);
    expect(right.at.nx).toBeLessThan(-0.5);
  });

  it('makes the car slower', () => {
    const { w, run } = lonely();
    w.damage = 0.9;
    run(12, {});
    expect(w.speed).toBeGreaterThan(C.forward.top * 0.5); // it can still limp along
    expect(w.speed).toBeLessThan(C.forward.top * 0.7);
  });

  it('breaks the car down in the end, and it goes nowhere until it is mended', () => {
    const { w, run } = lonely(wall);
    for (let i = 0; i < 6 && !w.broken; i++) { w.vz = -C.forward.top; w.x = 0; w.z = -50; w.heading = 0; run(1, { gear: 0 }); }
    expect(w.damage).toBe(1);
    run(8, {});
    expect(Math.hypot(w.vx, w.vz)).toBeLessThan(0.05);
    expect(w.brokenS).toBeGreaterThan(C.damage.stopS);
    expect(w.stuck).toBe(0);
    w.repair();
    run(3, { gear: -1 });
    expect(w.speed).toBeLessThan(-3);
    expect([w.damage, w.brokenS]).toEqual([0, 0]);
  });

  it('is gone when you start again', () => {
    const { w } = crash(16);
    w.put({ x: 0, z: 0, heading: 0 });
    expect(w.damage).toBe(0);
  });
});

describe('the city', () => {
  const city = makeCity();
  it('is the same every time, with clear roads', () => {
    expect(makeCity()).toEqual(city);
    const clear = (x: number, z: number) => city.solid.every((b) => x < b.x0 - 3 || x > b.x1 + 3 || z < b.z0 - 3 || z > b.z1 + 3);
    for (const x of city.upX) for (let z = -city.halfD + 7; z <= city.halfD - 7; z += 2) expect(clear(x, z)).toBe(true);
    for (const z of city.acrossZ) for (let x = -city.halfW + 7; x <= city.halfW - 7; x += 2) expect(clear(x, z)).toBe(true);
  });
  it('keeps the things beside the road out of the way', () => {
    const job = delivery(city), round = [...city.trees, ...city.posts];
    expect(city.posts.length).toBeGreaterThan(100);
    expect(city.parked.length).toBeGreaterThan(20);
    // Off the road, off the buildings, and not in a parked car
    for (const p of round) {
      expect(Math.min(...city.upX.map((x) => Math.abs(p.x - x)), ...city.acrossZ.map((z) => Math.abs(p.z - z)))).toBeGreaterThan(DRIVE.city.road / 2);
      expect(city.solid.every((b) => p.x < b.x0 - p.r || p.x > b.x1 + p.r || p.z < b.z0 - p.r || p.z > b.z1 + p.r)).toBe(true);
    }
    for (const at of [job.start, job.goal]) expect(city.parked.every((b) => Math.hypot(Math.max(b.x0 - at.x, 0, at.x - b.x1), Math.max(b.z0 - at.z, 0, at.z - b.z1)) > 1.3)).toBe(true);
    expect(city.parked.every((b) => Math.hypot((b.x0 + b.x1) / 2 - job.goal.x, (b.z0 + b.z1) / 2 - job.goal.z) > DRIVE.mission.ringM + 2)).toBe(true);
  });
  it('has walls all the way round', () => {
    const w = new DriveWorld(city, startOf(city));
    for (const heading of [0, 1, 2, 3, 4, 5, 6]) {
      w.put({ ...startOf(city), heading });
      for (let i = 0; i < 60 / DT; i++) w.step(DT, { holding: true, steer: Math.sin(i / 900) * 0.4, gear: 1, handbrake: 0 });
      expect(Math.abs(w.x)).toBeLessThan(city.halfW);
      expect(Math.abs(w.z)).toBeLessThan(city.halfD);
      expect([w.x, w.z, w.heading].every(Number.isFinite)).toBe(true);
    }
  }, 30000); // seven minutes of driving, which GitHub's computer takes a while over
  it('tells the camera when a building is in the way', () => {
    const box = [{ x0: 10, z0: -5, x1: 20, z1: 5 }];
    expect(clearTo(box, 0, 0, 40, 0, 0)).toBeCloseTo(0.25);
    expect(clearTo(box, 0, 20, 40, 20, 1)).toBe(1);
    expect(clearTo(box, 0, 0, 5, 0, 1)).toBe(1);
  });
});

describe('the delivery', () => {
  it('can be done in forward all the way, with the wheel and the handbrake', () => {
    const r = driveDelivery();
    expect(r.done).toBe(true);
    expect(r.crashes).toEqual([]);
    expect(r.t).toBeGreaterThan(15);
    expect(r.t).toBeLessThan(60);
  });
  it('needs the car to stop, and points the way there', () => {
    const city = makeCity(), job = delivery(city), w = new DriveWorld(city, job.start), m = new Mission(job);
    expect(m.bearing(w)).toBeGreaterThan(0); // up and to the right
    expect(m.bearing(w)).toBeLessThan(Math.PI / 2);
    w.x = job.goal.x; w.z = job.goal.z; w.vz = -5;
    for (let i = 0; i < 200; i++) m.update(w, DT);
    expect(m.done).toBe(false);
    w.vz = 0;
    for (let i = 0; i < 200; i++) m.update(w, DT);
    expect(m.done).toBe(true);
  });
});
