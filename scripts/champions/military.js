import { V, C, mat, ball, box, cyl, torus, lathe, tube, limb, plate, rock, group, stand, glow } from './kit.js';
const TAU = Math.PI * 2, metal = (c) => mat(c, { rough: 0.45, metal: 0.25 });
const star = (g, p, r, rot, m = C.white) => { const s = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, k = i % 2 ? 0.42 : 1; s.push([Math.cos(a) * r * k, Math.sin(a) * r * k]); } return plate(g, s, 0.05, p, m, rot, 0.01); };

export function jet(g) {
  stand(g, 3.2);
  // smoke it is standing on
  let n = 0;
  for (const [y, R, r, k] of [[0.5, 1.7, 0.95, 8], [1.25, 1.05, 0.85, 6], [2, 0.6, 0.7, 5], [2.7, 0.25, 0.55, 3]]) for (let i = 0; i < k; i++) { const a = (i / k) * TAU + y; ball(g, r * (0.85 + 0.3 * ((n * 37) % 10) / 10), [Math.cos(a) * R, y + 0.2 * ((n++ * 53) % 10) / 10, Math.sin(a) * R - 0.38 * y], [0xd8d9de, 0xc3c5ce, 0xe8e8ea][n % 3]); }
  // The plane is built pointing along +z, and then pulled up into a climb.
  const p = group(g, [0, 6.6, 0.75], [-1.0, 0, 0]), q = p, skin = metal(C.team), dark = metal(C.teamD), pale = metal(C.teamL), grey = metal(0x727a88);
  tube(q, [[0, 0, -3.1, 0.62], [0, 0.05, -1.6, 0.86], [0, 0.1, 0.4, 0.88], [0, 0.05, 2.3, 0.62], [0, -0.05, 3.7, 0.33], [0, -0.12, 4.75, 0.02]], skin, { up: [0, 1, 0], flat: 0.88 });
  tube(q, [[0, -0.05, 3.72, 0.345], [0, -0.09, 4.2, 0.2], [0, -0.12, 4.82, 0.02]], grey, { up: [0, 1, 0], flat: 0.9 });
  tube(q, [[0, 0.45, 0.2, 0.2], [0, 0.72, 0.95, 0.45], [0, 0.62, 1.85, 0.42], [0, 0.32, 2.75, 0.06]], mat(0x34305e, { rough: 0.15 }), { up: [0, 1, 0], flat: 1 });
  tube(q, [[-0.44, 0.62, 1.42, 0.05], [0, 1.1, 1.4, 0.05], [0.44, 0.62, 1.42, 0.05]], skin);
  ball(q, 0.13, [0.12, 0.98, 1.75], 0xcdf4ff, [0.8, 0.4, 2]);
  for (const s of [-1, 1]) {
    box(q, [0.62, 0.72, 2.6], [s * 0.92, -0.1, -0.2], dark, [0, 0, 0], 0.18); box(q, [0.42, 0.5, 0.1], [s * 0.92, -0.1, 1.12], 0x15171f);
    // wings, fins and tail, drawn from above
    plate(q, [[0.7 * s, 1.1], [1.3 * s, 0.85], [4.3 * s, -1.5], [4.3 * s, -2.05], [1 * s, -1.75], [0.7 * s, -1.9]], 0.1, [0, -0.02, 0], skin, [Math.PI / 2, 0, 0], 0.05);
    plate(q, [[3.5 * s, -0.95], [3.92 * s, -1.28], [3.92 * s, -1.96], [3.5 * s, -1.94]], 0.13, [0, -0.02, 0], pale, [Math.PI / 2, 0, 0], 0.05);
    star(q, [s * 2.3, 0.1, -0.95], 0.46, [-Math.PI / 2, 0, 0]);
    plate(q, [[0.55 * s, -2.1], [2.05 * s, -3.1], [2.05 * s, -3.5], [0.55 * s, -3.2]], 0.08, [0, 0, 0], dark, [Math.PI / 2, 0, 0], 0.04);
    const f = group(q, [s * 0.62, 0.45, 0], [0, 0, -s * 0.3]); plate(f, [[1.2, 0], [2.3, 1.75], [2.95, 1.75], [2.75, 0]], 0.08, [0, 0, 0], skin, [0, Math.PI / 2, 0], 0.04); plate(f, [[2.02, 1.3], [2.3, 1.76], [2.96, 1.76], [2.9, 1.3]], 0.12, [0, 0, 0], pale, [0, Math.PI / 2, 0], 0.04);
    cyl(q, 0.4, 0.46, 0.7, [s * 0.44, 0, -3.25], grey, [Math.PI / 2, 0, 0]); cyl(q, 0.32, 0.32, 0.1, [s * 0.44, 0, -3.6], mat(C.fire, { glow: 0.9 }), [Math.PI / 2, 0, 0]);
    tube(q, [[s * 0.44, 0, -3.5, 0.34], [s * 0.44, 0, -4.2, 0.36], [s * 0.42, 0, -5.4, 0.03]], {}, { colours: [0xfff2c0, 0xff8a3a], up: [0, 1, 0] });
    // rockets under the wings
    for (const x of [1.9, 2.8]) { cyl(q, 0.13, 0.13, 1.35, [s * x, -0.32, -0.75 - (x - 1.9) * 0.6], C.white, [Math.PI / 2, 0, 0]); const r = q; cyl(r, 0.13, 0.01, 0.4, [s * x, -0.32, 0.12 - (x - 1.9) * 0.6], 0xc2463a, [Math.PI / 2, 0, 0]); }
  }
  glow(q, [0, 0, -4], 2.6, 0xffa04a, 0.8);
}

export function tank(g) {
  stand(g, 3.75);
  const skin = metal(C.team), dark = metal(C.teamD), pale = metal(C.teamL), iron = metal(0x3f444f);
  for (const s of [-1, 1]) {
    // a track is a rounded loop with treads on it
    const t = group(g, [s * 1.95, 0, 0]), L = 2.05, r = 0.98;
    const sh = []; for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + (i / 20) * Math.PI; sh.push([L + Math.cos(a) * r, 1.02 + Math.sin(a) * r]); } for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 + (i / 20) * Math.PI; sh.push([-L + Math.cos(a) * r, 1.02 + Math.sin(a) * r]); }
    plate(t, sh, 0.95, [0, 0, 0], 0x2e323b, [0, -Math.PI / 2, 0], 0.03);
    const per = 4 * L + TAU * r, N = 34;
    for (let i = 0; i < N; i++) { let d = (i / N) * per, z, y, a; if (d < 2 * L) { z = -L + d; y = 1.02 + r; a = 0; } else if ((d -= 2 * L) < Math.PI * r) { a = d / r; z = L + Math.sin(a) * r; y = 1.02 + Math.cos(a) * r; } else if ((d -= Math.PI * r) < 2 * L) { z = L - d; y = 1.02 - r; a = Math.PI; } else { d -= 2 * L; a = Math.PI + d / r; z = -L + Math.sin(a) * r; y = 1.02 + Math.cos(a) * r; } box(t, [1.18, 0.17, 0.27], [0, y, z], 0x555b68, [a, 0, 0], 0.04); }
    for (const z of [-2.05, -1.02, 0, 1.02, 2.05]) { const big = Math.abs(z) < 2 ? 0.55 : 0.68; cyl(t, big, big, 0.2, [s * 0.5, Math.abs(z) < 2 ? 0.72 : 1.02, z], iron, [0, 0, Math.PI / 2]); cyl(t, big * 0.66, big * 0.66, 0.24, [s * 0.52, Math.abs(z) < 2 ? 0.72 : 1.02, z], pale, [0, 0, Math.PI / 2]); ball(t, 0.16, [s * 0.66, Math.abs(z) < 2 ? 0.72 : 1.02, z], iron); }
    box(g, [1.35, 0.16, 5.6], [s * 1.95, 2.2, -0.05], skin, [0, 0, 0], 0.07); box(g, [1.35, 0.16, 0.9], [s * 1.95, 1.98, 3.02], skin, [0.55, 0, 0], 0.07);
    box(g, [0.75, 0.5, 1.3], [s * 2, 2.5, -1.7], s > 0 ? C.olive : C.wood, [0, 0, 0], 0.1);
    ball(g, 0.27, [s * 0.95, 2.05, 2.75], mat(C.pale, { glow: 0.8 }), [1, 1, 0.6]); torus(g, 0.28, 0.06, [s * 0.95, 2.05, 2.78], iron, [0, 0, 0]); glow(g, [s * 0.95, 2.05, 2.9], 0.9, 0xffe9a0, 0.7);
  }
  // hull, seen from the side
  plate(g, [[-2.7, 0.75], [2.4, 0.75], [3.05, 1.35], [1.75, 2.5], [-2.5, 2.5], [-2.95, 1.6]], 2.7, [0, 0, 0], skin, [0, -Math.PI / 2, 0], 0.08);
  for (const x of [-0.6, 0, 0.6]) box(g, [0.4, 0.13, 0.9], [x, 1.82, 2.65], dark, [0.72, 0, 0], 0.04);
  // turret
  lathe(g, [[1.62, 2.5], [1.72, 2.8], [1.55, 3.5], [1.2, 4], [0.9, 4.12], [0.01, 4.14]], skin, { sz: 1.12, p: [0, 0, -0.25] }); torus(g, 1.66, 0.09, [0, 2.62, -0.25], dark, [Math.PI / 2, 0, 0], [1, 1.12, 1]);
  for (const s of [-1, 1]) { const q = group(g, [0, 3.18, -0.25], [0, s * 1.12, 0]); star(q, [0, 0, 1.74], 0.45, [-0.2, 0, 0]); }
  cyl(g, 0.68, 0.62, 0.36, [-0.45, 4.25, -0.65], dark); ball(g, 0.6, [-0.45, 4.42, -0.65], pale, [1, 0.35, 1]); box(g, [0.5, 0.2, 0.12], [-0.45, 4.25, 0], 0xa9dcff);
  box(g, [2, 0.8, 0.8], [0, 3.2, -2.25], C.olive, [0, 0, 0], 0.2); for (const x of [-0.6, 0.6]) box(g, [0.16, 0.86, 0.86], [x, 3.2, -2.25], C.leather, [0, 0, 0], 0.05);
  // the gun, aimed high
  const b = group(g, [0, 3.35, 1.25], [-0.5, 0, 0]);
  ball(b, 0.72, [0, 0, 0.05], dark, [1.05, 0.9, 0.9]); cyl(b, 0.42, 0.36, 0.9, [0, 0, 0.75], skin, [Math.PI / 2, 0, 0]); cyl(b, 0.29, 0.26, 3.1, [0, 0, 2.1], pale, [Math.PI / 2, 0, 0]); cyl(b, 0.42, 0.42, 0.75, [0, 0, 3.75], skin, [Math.PI / 2, 0, 0]); cyl(b, 0.27, 0.27, 0.06, [0, 0, 4.12], 0x11131a, [Math.PI / 2, 0, 0]); torus(b, 0.35, 0.09, [0, 0, 4.12], pale, [0, 0, 0]); torus(b, 0.31, 0.06, [0, 0, 2.3], dark, [0, 0, 0]);
  tube(g, [[0.85, 4, -1.1, 0.07], [0.9, 5.6, -1.2, 0.05], [1.05, 7.3, -1.4, 0.035]], 0x4a4f5c); ball(g, 0.12, [1.05, 7.35, -1.4], C.red); plate(g, [[0, 0], [1.05, -0.28], [0, -0.6]], 0.05, [1.03, 7.1, -1.4], C.teamL, [0, -0.5, 0], 0.01);
}

/** Legs, body and head in uniform. The arms are different for each. */
function trooper(g, { y = 0, feet, scale = 1, arms }) {
  const cloth = mat(C.team), dark = mat(C.teamD), web = mat(C.oliveD);
  for (const [i, s] of [-1, 1].entries()) if (feet) {
    const f = feet[i], hip = [s * 0.52, y + 3.55, 0], knee = f.knee;
    limb(g, hip, 0.6, knee, 0.5, cloth); limb(g, knee, 0.49, [f.at[0], f.at[1] + 0.9, f.at[2]], 0.42, cloth);
    ball(g, 0.42, [knee[0], knee[1], knee[2] + 0.2], web, [1, 1.1, 0.8]);
    cyl(g, 0.44, 0.47, 0.75, [f.at[0], f.at[1] + 0.62, f.at[2]], 0x4a3a30); ball(g, 0.46, [f.at[0], f.at[1] + 0.26, f.at[2] + 0.3], 0x4a3a30, [0.95, 0.62, 1.6]); box(g, [0.85, 0.16, 1.45], [f.at[0], f.at[1] + 0.07, f.at[2] + 0.3], 0x23202a, [0, 0, 0], 0.07);
    box(g, [0.3, 0.7, 0.55], [s * 1.02, y + 3.15, 0.1], cloth, [0, 0, s * 0.12], 0.08);
  }
  lathe(g, [[0.98, y + 3.3], [1, y + 3.8], [1.12, y + 4.7], [1.3, y + 5.6], [1.05, y + 6.2], [0.45, y + 6.5]], cloth, { sz: 0.76 });
  // vest, straps and pouches
  lathe(g, [[1.12, y + 4.05], [1.24, y + 4.8], [1.36, y + 5.5], [1.1, y + 6.12]], web, { sz: 0.79 });
  torus(g, 1.04, 0.16, [0, y + 3.85, 0], C.leather, [Math.PI / 2, 0, 0], [1, 0.78, 1]); box(g, [0.4, 0.34, 0.14], [0, y + 3.85, 0.88], C.gold);
  for (const x of [-0.72, -0.05, 0.62]) { box(g, [0.52, 0.72, 0.36], [x, y + 4.5, 0.98 - Math.abs(x) * 0.2], C.olive, [0, x * 0.5, 0], 0.09); box(g, [0.54, 0.26, 0.4], [x, y + 4.78, 0.99 - Math.abs(x) * 0.2], C.oliveD, [0, x * 0.5, 0], 0.07); }
  for (const s of [-1, 1]) { tube(g, [[s * 0.6, y + 4.95, 1.02, 0.12], [s * 0.66, y + 5.7, 1, 0.13], [s * 0.7, y + 6.25, 0.45, 0.13], [s * 0.66, y + 6.05, -0.5, 0.12]], C.leather, { flat: 0.5 }); ball(g, 0.64, [s * 1.28, y + 5.72, 0], cloth, [1, 0.95, 1]); }
  // head
  cyl(g, 0.4, 0.42, 0.6, [0, y + 6.55, 0.05], C.skin); ball(g, 0.82, [0, y + 7.3, 0.12], C.skin, [0.9, 1.02, 0.95]);
  torus(g, 0.5, 0.17, [0, y + 6.52, 0.08], C.teamL);
  return { cloth, dark, web };
}
function face(g, y, look = 0.2) {
  for (const s of [-1, 1]) { ball(g, 0.14, [s * 0.3, y + 7.36, 0.83], 0xf4f4ee); ball(g, 0.085, [s * 0.3 + look * 0.1, y + 7.36, 0.93], 0x11131f); tube(g, [[s * 0.12, y + 7.56, 0.92, 0.05], [s * 0.35, y + 7.61, 0.87, 0.08], [s * 0.58, y + 7.52, 0.68, 0.03]], 0x4a2f22); ball(g, 0.2, [s * 0.78, y + 7.25, 0.1], C.skin, [0.5, 1, 0.8]); }
  ball(g, 0.16, [0, y + 7.17, 0.95], 0xd48f6a, [0.85, 1.1, 1]); tube(g, [[-0.22, y + 6.88, 0.8, 0.03], [0.02, y + 6.84, 0.88, 0.055], [0.26, y + 6.92, 0.79, 0.03]], 0x8a4038);
}
function helmet(g, y, m, band) {
  lathe(g, [[1.12, y + 7.5], [1.16, y + 7.62], [1.02, y + 7.95], [0.86, y + 8.4], [0.45, y + 8.72], [0.01, y + 8.8]], m, { p: [0, 0, 0.05], sz: 1.08, fold: (a, t) => 1 + (t < 0.3 ? 0.07 * Math.max(0, Math.cos(a)) : 0) });
  lathe(g, [[1.02, y + 7.85], [1.05, y + 7.98], [0.98, y + 8.16]], band, { p: [0, 0, 0.05], sz: 1.08, smooth: false });
  for (const s of [-1, 1]) tube(g, [[s * 0.92, y + 7.6, 0.25, 0.06], [s * 0.72, y + 6.95, 0.5, 0.06], [0, y + 6.62, 0.75, 0.07]], C.leather);
}
const fist = (g, p, m = 0x3a3436) => { ball(g, 0.34, p, m, [1, 0.95, 1]); };

export function ranger(g) {
  stand(g, 2.9);
  rock(g, 1.55, [0.75, 0.55, 0.9], C.stone, [1, 0.95, 0.9], 2); rock(g, 0.9, [-0.2, 0.3, 1.5], 0x5b5e69, [1, 0.8, 1], 5); rock(g, 0.7, [1.9, 0.3, -0.2], 0x5b5e69, [1, 0.8, 1], 7);
  const { cloth, web } = trooper(g, { feet: [{ knee: [-0.85, 2.1, 0.35], at: [-0.95, 0, -0.25] }, { knee: [0.85, 3.05, 1.75], at: [0.85, 1.72, 1.15] }] });
  ball(g, 0.835, [0, 7.05, 0.13], C.teamD, [0.93, 0.8, 0.99]); // scarf over his nose
  face(g, 0); tube(g, [[-0.62, 7.08, 0.66, 0.1], [0, 7.02, 1.06, 0.2], [0.62, 7.08, 0.66, 0.1]], C.teamD); ball(g, 0.5, [0, 6.85, 0.62], C.teamD, [1.25, 0.72, 0.75]);
  helmet(g, 0, cloth, mat(0x23262f));
  // goggles pushed up
  for (const s of [-1, 1]) { cyl(g, 0.3, 0.33, 0.34, [s * 0.36, 8.14, 1.16], 0x3a404d, [Math.PI / 2 - 0.25, 0, 0]); cyl(g, 0.24, 0.24, 0.06, [s * 0.36, 8.19, 1.35], mat(0x9ff0c0, { glow: 0.7 }), [Math.PI / 2 - 0.25, 0, 0]); cyl(g, 0.3, 0.3, 0.24, [s * 0.98, 7.42, 0.1], 0x3a404d, [0, 0, Math.PI / 2]); }
  box(g, [0.3, 0.16, 0.2], [0, 8.14, 1.18], 0x3a404d); tube(g, [[-0.98, 7.35, 0.25, 0.05], [-0.85, 6.95, 0.75, 0.05], [-0.35, 6.75, 1.15, 0.09]], 0x23262f);
  // pack and bedroll
  box(g, [1.9, 2.5, 1], [0, 5, -1.3], web, [0, 0, 0], 0.25); box(g, [1.3, 0.9, 0.5], [0, 4.5, -1.95], C.olive, [0, 0, 0], 0.15); cyl(g, 0.42, 0.42, 2.3, [0, 6.55, -1.2], C.teamL, [0, 0, Math.PI / 2]); for (const x of [-0.6, 0.6]) torus(g, 0.44, 0.07, [x, 6.55, -1.2], C.leather, [0, Math.PI / 2, 0]);
  // rifle across the chest
  const r = group(g, [0.15, 4.95, 1.75], [0, 0, 0.62]);
  box(r, [2.1, 0.42, 0.3], [0, 0, 0], 0x363b47, [0, 0, 0], 0.08); box(r, [1.25, 0.32, 0.26], [1.45, 0.02, 0], 0x4b515f, [0, 0, 0], 0.08); cyl(r, 0.08, 0.08, 1.2, [2.55, 0.05, 0], 0x23262f, [0, 0, Math.PI / 2]); cyl(r, 0.13, 0.13, 0.35, [3.15, 0.05, 0], 0x23262f, [0, 0, Math.PI / 2]);
  plate(r, [[-1, 0.2], [-2.1, 0.12], [-2.1, -0.52], [-1.75, -0.5], [-1, -0.16]], 0.2, [0, 0, 0], 0x363b47); box(r, [0.3, 0.75, 0.22], [-0.55, -0.5, 0], 0x23262f, [0, 0, 0.25], 0.06); box(r, [0.34, 0.8, 0.24], [0.45, -0.55, 0], C.teamL, [0, 0, -0.12], 0.06); cyl(r, 0.15, 0.15, 0.95, [0.1, 0.42, 0], 0x23262f, [0, 0, Math.PI / 2]); cyl(r, 0.11, 0.11, 0.02, [0.6, 0.42, 0], C.glow, [0, 0, Math.PI / 2]);
  limb(g, [-1.35, 5.65, 0], 0.5, [-1.72, 4.35, 0.55], 0.44, cloth); limb(g, [-1.72, 4.35, 0.55], 0.42, [-0.55, 4.25, 1.75], 0.3, cloth); fist(g, [-0.28, 4.3, 1.9]);
  limb(g, [1.35, 5.65, 0], 0.5, [1.95, 4.75, 0.8], 0.44, cloth); limb(g, [1.95, 4.75, 0.8], 0.42, [1.5, 5.6, 1.75], 0.3, cloth); fist(g, [1.38, 5.85, 1.85]);
  for (const s of [-1, 1]) ball(g, 0.4, [s * (s < 0 ? 1.8 : 2.02), s < 0 ? 4.3 : 4.68, s < 0 ? 0.5 : 0.75], web, [0.9, 1, 1]);
  star(group(g, [-1.28, 5.72, 0], [0, -0.75, 0]), [0, -0.05, 0.63], 0.28, [0, 0, 0]);
}

export function soldier(g) {
  stand(g, 3);
  const { cloth, web } = trooper(g, { y: -0.35, feet: [{ knee: [-0.7, 1.8, 0.2], at: [-0.75, 0, -0.35] }, { knee: [0.7, 1.8, 0.2], at: [0.75, 0, -0.35] }] });
  // sandbags
  let n = 0;
  for (const [row, k, from] of [[0, 6, -1.35], [1, 5, -1.12], [2, 4, -0.85]]) for (let i = 0; i < k; i++) { const a = from + (i / (k - 1)) * -from * 2, R = 2.3 - row * 0.1; ball(g, 0.62, [Math.sin(a) * R, 0.38 + row * 0.62, Math.cos(a) * R - 0.12], [0xb9a071, 0xcbb287, 0xa89062][n++ % 3], [1.02, 0.58, 0.72], [0, a, 0.05 * ((n * 7) % 3 - 1)]); }
  face(g, -0.35, 0); helmet(g, -0.35, cloth, C.teamD); star(g, [0, 8.02, 1.18], 0.27, [-0.3, 0, 0]);
  // binoculars up to his eyes
  for (const s of [-1, 1]) { cyl(g, 0.2, 0.25, 0.6, [s * 0.32, 7.03, 1.25], 0x3a404d, [Math.PI / 2, 0, 0]); cyl(g, 0.32, 0.36, 0.75, [s * 0.36, 7.05, 1.85], 0x4b515f, [Math.PI / 2, 0, 0]); cyl(g, 0.29, 0.29, 0.05, [s * 0.36, 7.05, 2.24], mat(0xa9dcff, { glow: 0.6 }), [Math.PI / 2, 0, 0]); torus(g, 0.33, 0.06, [s * 0.36, 7.05, 2.22], 0x23262f, [0, 0, 0]); }
  cyl(g, 0.12, 0.12, 0.5, [0, 7.05, 1.5], 0x23262f, [Math.PI / 2, 0, 0]); box(g, [0.5, 0.16, 0.2], [0, 7.1, 1.55], 0x3a404d);
  for (const s of [-1, 1]) { limb(g, [s * 1.32, 5.35, 0], 0.5, [s * 1.85, 5, 1.25], 0.43, cloth); limb(g, [s * 1.85, 5, 1.25], 0.42, [s * 0.95, 6.5, 1.65], 0.3, cloth); ball(g, 0.34, [s * 0.74, 6.85, 1.7], C.skin, [0.95, 1.1, 1]); for (const z of [-0.18, 0, 0.18]) limb(g, [s * 0.75, 7.02, 1.7 + z], 0.09, [s * 0.52, 7.32, 1.72 + z], 0.08, C.skin); ball(g, 0.4, [s * 1.92, 4.95, 1.2], web); }
  // radio
  box(g, [1.7, 2, 0.9], [0, 4.7, -1.2], C.olive, [0, 0, 0], 0.14); box(g, [1.75, 0.3, 0.95], [0, 5.62, -1.2], C.oliveD, [0, 0, 0], 0.1); for (const x of [-0.45, 0, 0.45]) cyl(g, 0.12, 0.12, 0.2, [x, 5.82, -1.05], 0x23262f);
  tube(g, [[-0.7, 5.7, -1.3, 0.09], [-0.75, 7.8, -1.35, 0.06], [-0.95, 10.4, -1.5, 0.035]], 0x4a4f5c); ball(g, 0.14, [-0.95, 10.45, -1.5], mat(0xff6a4a, { glow: 0.8 })); glow(g, [-0.95, 10.45, -1.5], 1, 0xff8a5a, 0.9);
}
