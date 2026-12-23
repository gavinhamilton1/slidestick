// Shots, flying to the right.
import { C, mat, ball, box, cyl, torus, tube, plate, group, glow } from './kit.js';
const lit = (c, k = 0.7) => mat(c, { glow: k });
const trail = (g, n, len, R, x0) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, y = Math.cos(a) * R, z = Math.sin(a) * R; tube(g, [[x0, y, z, 0.2], [x0 - len * 0.35, y * 1.25 + 0.15 * Math.sin(i * 3), z, 0.17], [x0 - len * 0.7, y * 0.5, z * 0.5, 0.1], [x0 - len * (0.85 + 0.15 * ((i * 7) % 3) / 2), y * 0.8 + 0.2 * Math.sin(i * 5), z * 0.4, 0.01]], {}, { colours: [C.teamP, C.team], up: [0, 1, 0] }); } };
export function spell(g) {
  trail(g, 7, 8, 0.72, 3.4); ball(g, 1.05, [3.9, 0, 0], lit(C.teamL)); ball(g, 0.62, [4.1, 0.1, 0.62], lit(C.hot, 1)); torus(g, 1.32, 0.09, [3.9, 0, 0], lit(C.gold, 0.4), [1.2, 0.5, 0]); torus(g, 1.32, 0.09, [3.9, 0, 0], lit(C.gold, 0.4), [1.9, -0.6, 0]);
  for (const [x, y, r] of [[-0.6, 0.9, 0.16], [-2, -0.8, 0.13], [-3.6, 0.6, 0.1], [0.9, -1.05, 0.15]]) ball(g, r, [x, y, 0.4], lit(C.hot, 1));
  glow(g, [3.9, 0, 0], 2, C.glow, 1); glow(g, [1, 0, 0], 1.6, C.mid, 0.5);
}
export function shell(g) {
  trail(g, 5, 6.5, 0.4, 2.2); cyl(g, 0.72, 0.72, 1.7, [2.9, 0, 0], mat(C.gold, { metal: 0.3, rough: 0.35 }), [0, 0, -Math.PI / 2]); tube(g, [[3.7, 0, 0, 0.72], [4.4, 0, 0, 0.6], [5.1, 0, 0, 0.3], [5.4, 0, 0, 0.02]], mat(C.teamL, { rough: 0.4 }), { up: [0, 1, 0] }); torus(g, 0.73, 0.1, [3.65, 0, 0], C.teamD, [0, Math.PI / 2, 0]); torus(g, 0.73, 0.1, [2.2, 0, 0], C.teamD, [0, Math.PI / 2, 0]);
  glow(g, [2.6, 0, 0], 1.5, C.glow, 0.7);
}
export function missile(g) {
  cyl(g, 0.46, 0.46, 3.6, [2.3, 0, 0], C.white, [0, 0, -Math.PI / 2]); tube(g, [[4, 0, 0, 0.46], [4.7, 0, 0, 0.38], [5.3, 0, 0, 0.18], [5.6, 0, 0, 0.02]], C.team, { up: [0, 1, 0] }); for (const x of [0.9, 3.3]) cyl(g, 0.48, 0.48, 0.32, [x, 0, 0], C.team, [0, 0, -Math.PI / 2]);
  for (const a of [0, 1, 2, 3]) { const q = group(g, [0, 0, 0], [a * Math.PI / 2 + 0.5, 0, 0]); plate(q, [[0.4, 0.4], [1.7, 0.4], [0.9, 1.15], [0.2, 1.15]], 0.08, [0, 0, 0], C.teamD, [0, 0, 0], 0.03); }
  tube(g, [[0.5, 0, 0, 0.4], [-0.6, 0, 0, 0.55], [-2.2, 0.1, 0, 0.36], [-4.4, -0.05, 0, 0.02]], {}, { colours: [0xfff2c0, 0xff7a3a], up: [0, 1, 0] });
  for (const [x, y, r] of [[-3.6, 0.45, 0.34], [-4.6, -0.3, 0.28], [-2.6, -0.5, 0.26]]) ball(g, r, [x, y, 0], 0xd8d9de);
  glow(g, [-0.4, 0, 0], 1.5, 0xffa04a, 0.8);
}
export function star(g) {
  const pts = (R) => Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? R * 0.45 : R; return [Math.cos(a) * r, Math.sin(a) * r]; });
  plate(g, pts(1.3), 0.3, [0, 0, 0], lit(C.teamL, 0.5), [0, 0, 0], 0.08); plate(g, pts(0.75), 0.2, [0, 0, 0.25], lit(C.hot, 0.9), [0, 0, 0], 0.05); glow(g, [0, 0, 0], 1.95, C.glow, 0.9);
}
export function hammer(g) {
  const q = group(g, [0, -0.3, 0], [0, 0.35, -0.5]);
  cyl(q, 0.2, 0.2, 3.4, [0, -0.6, 0], C.wood); cyl(q, 0.28, 0.28, 0.4, [0, -2.2, 0], C.gold); box(q, [2.7, 1.3, 1.3], [0, 1.2, 0], mat(C.steel, { rough: 0.4, metal: 0.3 }), [0, 0, 0], 0.22); for (const s of [-1, 1]) box(q, [0.34, 1.5, 1.5], [s * 1.1, 1.2, 0], C.gold, [0, 0, 0], 0.1); box(q, [0.6, 0.6, 0.12], [0, 1.2, 0.68], lit(C.gem), [0, 0, Math.PI / 4]);
  glow(g, [0.3, 0.6, 0], 2.4, C.glow, 0.7);
}
export function tracer(g) {
  tube(g, [[4.9, 0, 0, 0.05], [4.2, 0, 0, 0.62], [2.4, 0, 0, 0.52], [-1, 0, 0, 0.28], [-5, 0, 0, 0.01]], {}, { colours: [C.teamL, C.team], up: [0, 1, 0] });
  tube(g, [[4.6, 0, 0.5, 0.03], [4.1, 0, 0.5, 0.34], [1.5, 0, 0.42, 0.2], [-0.6, 0, 0.2, 0.01]], lit(C.hot, 1), { up: [0, 1, 0] }); glow(g, [3.9, 0, 0], 1.4, C.glow, 1);
}
export function flare(g) {
  for (const [x, y, r] of [[1.9, 0.25, 0.62], [0.7, -0.3, 0.56], [-0.6, 0.28, 0.48], [-1.9, -0.2, 0.4], [-3.1, 0.2, 0.3], [-4.1, -0.08, 0.2]]) ball(g, r, [x, y, 0], [0xd8d9de, 0xc3c5ce][Math.round(r * 50) % 2]);
  const s = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, r = i % 2 ? 0.75 : i % 4 ? 1.15 : 1.42; return [Math.cos(a) * r, Math.sin(a) * r]; });
  plate(g, s, 0.2, [3.5, 0, 0.3], lit(C.teamL, 0.6), [0, 0, 0], 0.06); ball(g, 0.68, [3.5, 0, 0.6], lit(C.hot, 1), [1, 1, 0.5]); glow(g, [3.5, 0, 0], 1.75, C.glow, 1);
}
