// Shapes and painting for the magic and military champions. Models face +z, stand on y = 0 and are about 10 tall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const C = { // paint() puts in the colours of the team
  team: 0x2a9aa3, teamD: 0x17636f, teamL: 0x6fd3d2, teamP: 0xc4f5f0,
  steel: 0x9aa3ae, steelD: 0x5a6270, iron: 0x3a404d, dark: 0x23262f, leather: 0x7a4a2c, wood: 0x8a5a34, skin: 0xe0a57e, white: 0xe9e6dc, grey: 0xb9bcc2,
  gold: 0xd9a43a, olive: 0x6f7a48, oliveD: 0x4a5334, sand: 0xc2a878, stone: 0x6d7079, green: 0x86c94a, purple: 0x6a4a86, smoke: 0xb8b9c0, fire: 0xffb347, pale: 0xfff0b8, red: 0xb5472f,
};
const TEAMS = {
  teal: { team: 0x2a9aa3, teamD: 0x17636f, teamL: 0x6fd3d2, teamP: 0xc4f5f0, glow: 0x7ff0f5, gem: 0x9ff8ff, mid: 0x4fd0dd, hot: 0xeaffff, bg: ['#1c7480', '#08323c'], rim: 0x9fdcff },
  orange: { team: 0xe0762a, teamD: 0xa04516, teamL: 0xffb04e, teamP: 0xffe3a0, glow: 0xffb457, gem: 0xffe08a, mid: 0xff9a3a, hot: 0xfffbe6, bg: ['#a5561a', '#43200b'], rim: 0xffcf9a },
};
let ids = 0;
export function mat(color, { rough = 0.75, metal = 0, glow = 0, vertex = false } = {}) {
  if (glow && vertex) glow = 0;
  const m = new THREE.MeshStandardMaterial({ color: vertex ? 0xffffff : color, roughness: rough, metalness: metal, vertexColors: vertex, side: THREE.DoubleSide });
  if (glow) { m.emissive = new THREE.Color(color); m.emissiveIntensity = glow; }
  return m;
}
const asMat = (m) => (typeof m === 'number' ? mat(m) : m);
export function add(g, geo, m) {
  const mesh = new THREE.Mesh(geo, asMat(m));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.id = ++ids;
  g.add(mesh);
  return mesh;
}
export function ball(g, r, p, m, s = [1, 1, 1], rot = [0, 0, 0]) {
  const b = add(g, new THREE.SphereGeometry(r, 40, 28), m);
  b.position.set(...p); b.scale.set(...s); b.rotation.set(...rot);
  return b;
}
export function box(g, size, p, m, rot = [0, 0, 0], r = 0.12) {
  const b = add(g, new RoundedBoxGeometry(...size, 4, Math.min(r, ...size.map((v) => v / 2.01))), m);
  b.position.set(...p); b.rotation.set(...rot);
  return b;
}
export function cyl(g, r1, r2, h, p, m, rot = [0, 0, 0], n = 40) {
  const b = add(g, new THREE.CylinderGeometry(r2, r1, h, n), m);
  b.position.set(...p); b.rotation.set(...rot);
  return b;
}
export function torus(g, R, r, p, m, rot = [Math.PI / 2, 0, 0], s = [1, 1, 1]) {
  const b = add(g, new THREE.TorusGeometry(R, r, 16, 60), m);
  b.position.set(...p); b.rotation.set(...rot); b.scale.set(...s);
  return b;
}
/** A round thing turned on a lathe. `fold(angle, t)` scales the radius. */
export function lathe(g, profile, m, { fold = () => 1, p = [0, 0, 0], sz = 1, rot = [0, 0, 0], lean = () => [0, 0], smooth = true } = {}) {
  const N = 120, pts = smooth ? new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(60) : profile.map(([r, y]) => new THREE.Vector2(r, y));
  const pos = [], idx = [], K = pts.length;
  pts.forEach((q, i) => { for (let j = 0; j <= N; j++) {
    const a = (j / N) * Math.PI * 2, t = i / (K - 1), r = Math.max(0, q.x) * fold(a, t), [lx, lz] = lean(t);
    pos.push(Math.sin(a) * r + lx, q.y, Math.cos(a) * r * sz + lz);
    if (i < K - 1 && j < N) { const k = i * (N + 1) + j; idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
  } });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const b = add(g, geo, m);
  b.position.set(...p); b.rotation.set(...rot);
  return b;
}
/** A bendy thing: points along it with [x, y, z, radius]. `flat` squashes it, and colours can change on the way. */
export function tube(g, pts, m, { flat = 1, up = [0, 0, 1], n = 48, colours = null, ridge = 0 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), false, 'centripetal'), M = 24, pos = [], idx = [], col = [];
  const lens = c.getLengths(200), total = lens.at(-1), at = pts.map((_, i) => i / (pts.length - 1));
  const rad = new THREE.SplineCurve(pts.map((p, i) => new THREE.Vector2(at[i], p[3])));
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = c.getPoint(t), T = c.getTangent(t), U = V(...up).addScaledVector(T, -V(...up).dot(T)).normalize(), W = T.clone().cross(U);
    const r = Math.max(0.001, rad.getPoint(t).y);
    const co = colours && new THREE.Color(colours[0]).lerp(new THREE.Color(colours[1]), t);
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2, k = 1 + ridge * Math.cos(a * 6), q = p.clone().addScaledVector(W, Math.cos(a) * r * k).addScaledVector(U, Math.sin(a) * r * flat * k);
      pos.push(q.x, q.y, q.z);
      if (co) col.push(co.r, co.g, co.b);
      if (i < n && j < M) { const v = i * (M + 1) + j; idx.push(v, v + M + 1, v + 1, v + 1, v + M + 1, v + M + 2); }
    }
  }
  // close both ends
  for (const [e, i] of [[0, 0], [1, n]]) { const q = c.getPoint(e), v = pos.length / 3; pos.push(q.x, q.y, q.z); if (colours) { const k = new THREE.Color(colours[e]); col.push(k.r, k.g, k.b); }
    for (let j = 0; j < M; j++) idx.push(v, i * (M + 1) + j + (e ? 1 : 0), i * (M + 1) + j + (e ? 0 : 1)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colours) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return add(g, geo, colours ? mat(0, { vertex: true, rough: 0.7, ...(m?.opts ?? {}) }) : m);
}
export const limb = (g, a, r1, b, r2, m) => { // with round ends
  const d = V(...b).sub(V(...a)), n = d.length(), u = d.clone().divideScalar(n), P = (k, r) => [...V(...a).addScaledVector(u, k).toArray(), r];
  ball(g, r1 * 0.995, a, m); const t = tube(g, [P(0, r1), P(n / 2, (r1 + r2) / 2), P(n, r2)], m, { up: Math.abs(u.z) > 0.9 ? [0, 1, 0] : [0, 0, 1] }); ball(g, r2 * 0.995, b, m); return t;
};
/** A flat shape given as points, with rounded edges. */
export function plate(g, points, depth, p, m, rot = [0, 0, 0], bevel = 0.05, curve = false) {
  const s = new THREE.Shape(curve ? new THREE.SplineCurve([...points, points[0]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(80) : points.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 });
  geo.translate(0, 0, -depth / 2);
  const b = add(g, geo, m);
  b.position.set(...p); b.rotation.set(...rot);
  return b;
}
export function rock(g, r, p, m, s = [1, 1, 1], seed = 1) {
  const geo = new THREE.IcosahedronGeometry(r, 1), a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) { const v = V(a.getX(i), a.getY(i), a.getZ(i)), h = Math.sin(v.x * 12.9 * seed + v.y * 78.2 + v.z * 37.7) * 43758.5, k = 0.86 + 0.24 * (h - Math.floor(h)); a.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  geo.computeVertexNormals();
  const b = add(g, geo, m); b.position.set(...p); b.scale.set(...s);
  b.material = asMat(m).clone(); b.material.flatShading = true;
  return b;
}
export const group = (g, p = [0, 0, 0], rot = [0, 0, 0], s = 1) => { const q = new THREE.Group(); q.position.set(...p); q.rotation.set(...rot); q.scale.setScalar(s); g.add(q); return q; };
/** The round stand they all have. */
export function stand(g, r) {
  cyl(g, r * 1.03, r, 0.55, [0, -0.36, 0], C.teamD);
  torus(g, r * 0.955, 0.13, [0, -0.06, 0], mat(C.teamL, { glow: 0.35 }));
  cyl(g, r * 0.9, r * 0.9, 0.08, [0, -0.06, 0], 0x4a4f5c);
}
/** Light that doesn't get an outline: drawn over the top afterwards. [x, y, z, size, colour, strength] */
export const glow = (g, p, size, colour, power = 1) => { const o = new THREE.Object3D(); o.position.set(...p); o.userData.glow = { size, colour, power }; g.add(o); };

const quad = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;uniform vec2 px;${frag}`, depthTest: false });

export function paint(build, { size = 1500, out = 760, turn = 0.6, high = 0.2, look = [0, 5, 0], wide = 13, tall = 13, bg = false, line = 1, team = 'teal', marks = {} }) {
  Object.assign(C, TEAMS[team]);
  if (bg) bg = C.bg;
  const w = size, h = Math.round((size * tall) / wide), gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
  gl.setSize(w, h, false); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.setClearColor(0, 0); gl.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), root = new THREE.Group(); root.rotation.y = turn; scene.add(root); build(root);
  const fov = 20, dist = tall / 2 / Math.tan((fov / 2) * Math.PI / 180), cam = new THREE.PerspectiveCamera(fov, w / h, Math.max(0.5, dist - 14), dist + 16), L = V(...look);
  cam.position.set(L.x, L.y + Math.sin(high) * dist, L.z + Math.cos(high) * dist); cam.lookAt(L); cam.updateMatrixWorld();
  const key = new THREE.DirectionalLight(0xfff1dc, 3.1); key.position.set(-7, 14, 11); key.castShadow = true; key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 11, bottom: -9, near: 1, far: 45 }); key.shadow.radius = 5; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.05; key.target.position.set(0, 4, 0);
  const rim = new THREE.DirectionalLight(C.rim, 2.2); rim.position.set(9, 6, -8);
  const fill = new THREE.DirectionalLight(0xffe9d6, 0.85); fill.position.set(2, 2, 12);
  scene.add(key, key.target, rim, fill, new THREE.HemisphereLight(0xbfd0ff, 0x6a5a6c, 1.75));
  const rt = () => new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace });
  const colour = rt(), info = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), a = rt(), b = rt();
  gl.setRenderTarget(colour); gl.clear(); gl.render(scene, cam);
  // which part it is, how far away, and which way it faces
  const was = new Map();
  scene.traverse((o) => { if (o.isMesh) { was.set(o, o.material); o.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { id: { value: o.userData.id } }, vertexShader: 'varying vec3 n;varying float z;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;z=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n;varying float z;uniform float id;void main(){vec3 m=normalize(n);if(!gl_FrontFacing)m=-m;gl_FragColor=vec4(m.xy,z,id);}' }); } });
  gl.setRenderTarget(info); gl.clear(); gl.render(scene, cam);
  const full = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fs = new THREE.Scene(); full.frustumCulled = false; fs.add(full); const oc = new THREE.Camera();
  const pass = (frag, uniforms, target) => { full.material = quad(frag, { px: { value: new THREE.Vector2(1 / w, 1 / h) }, ...uniforms }); gl.setRenderTarget(target); gl.clear(); gl.render(fs, oc); };
  const T = (t) => ({ value: t.texture });
  // brush strokes: the smoothest of eight wedges round each point, after dark corners and a little mottling
  const noise = 'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}';
  pass(`uniform sampler2D c,f;${noise}
    vec3 srgb(vec3 x){return mix(12.92*x,1.055*pow(max(x,0.),vec3(1./2.4))-.055,step(.0031308,x));}
    void main(){vec4 p=texture2D(c,v),g=texture2D(f,v);if(p.a<.01){gl_FragColor=vec4(0);return;}
    vec3 k=srgb(p.rgb/p.a);float o=0.;for(int i=0;i<24;i++){float a=float(i)*2.4,r=sqrt(float(i)+.5)*9.;vec4 q=texture2D(f,v+vec2(cos(a),sin(a))*r*px);if(q.a>0.){float d=g.z-q.z;o+=smoothstep(.05,.3,d)*(1.-smoothstep(1.2,2.6,d));}}
    k*=1.-.62*o/24.;vec2 s=v/px;float m=ns(s/34.)*.6+ns(s/11.)*.4;k*=.95+.17*m;
    float l=dot(k,vec3(.3,.59,.11));k=mix(vec3(l),k,1.18);float q=floor(l*7.+m*.9)/7.;k*=mix(1.,(q+.09)/(l+.05),.38);k=mix(k,k*vec3(.9,.94,1.08),1.-smoothstep(.1,.5,l));
    gl_FragColor=vec4(clamp(k,0.,1.),p.a);}`, { c: T(colour), f: T(info) }, a);
  pass(`uniform sampler2D c;void main(){vec4 me=texture2D(c,v);vec3 best=me.rgb;float low=9.;for(int s=0;s<8;s++){vec3 m=vec3(0),q=vec3(0);float n=0.;for(int i=1;i<=6;i++)for(int j=-1;j<=1;j++){float a=(float(s)+float(j)*.33)*.7854,r=float(i)*1.1;vec4 t=texture2D(c,v+vec2(cos(a),sin(a))*r*px);if(t.a>.5){m+=t.rgb;q+=t.rgb*t.rgb;n+=1.;}}if(n>8.){m/=n;q=abs(q/n-m*m);float d=q.r+q.g+q.b;if(d<low){low=d;best=m;}}}gl_FragColor=vec4(best,me.a);}`, { c: T(a) }, b);
  // ink: a thick line round the outside, a thinner one between parts and over creases
  pass(`uniform sampler2D c,f;uniform float line;${noise}
    float edge(vec2 at,float r){vec4 g=texture2D(f,at);float e=0.;for(int i=0;i<12;i++){float a=float(i)*.5236;vec4 q=texture2D(f,at+vec2(cos(a),sin(a))*r*px);if((q.a==0.)!=(g.a==0.))e=max(e,1.);else if(q.a!=g.a){e=max(e,.55+.45*smoothstep(.1,.5,abs(q.z-g.z)));}else{e=max(e,smoothstep(.45,1.1,distance(q.xy,g.xy))*.75);e=max(e,smoothstep(.3,.8,abs(q.z-g.z)));}}return e;}
    void main(){vec4 k=texture2D(c,v);vec2 s=v/px;float t=line*(.75+.5*ns(s/40.));float out_=0.;for(int i=0;i<16;i++){float a=float(i)*.3927;if(texture2D(f,v+vec2(cos(a),sin(a))*t*5.*px).a>0.)out_+=1.;}
    float e=k.a>.01?edge(v,t*2.3):0.;vec3 ink=vec3(.055,.06,.13);vec3 col=mix(k.rgb,mix(ink,k.rgb*.25,.3),e*.93);float A=max(k.a,smoothstep(0.,3.,out_));col=mix(ink,col,k.a);
    gl_FragColor=vec4(col,A);}`, { c: T(b), f: T(info), line: { value: line * (size / 1500) } }, null);
  const canvas = document.createElement('canvas'); canvas.width = out; canvas.height = Math.round((out * h) / w);
  const x = canvas.getContext('2d'); x.imageSmoothingQuality = 'high';
  if (bg) { const g = x.createRadialGradient(out / 2, canvas.height * 0.45, 0, out / 2, canvas.height / 2, canvas.height * 0.7); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, out, canvas.height); }
  const glows = []; root.updateMatrixWorld(true);
  canvas.marks = Object.fromEntries(Object.entries(marks).map(([n, p]) => { const q = root.localToWorld(V(...p)).project(cam); return [n, [+((q.x + 1) / 2).toFixed(3), +((1 - q.y) / 2).toFixed(3)]]; }));
  root.traverse((o) => { if (o.userData.glow) { const p = o.getWorldPosition(V(0, 0, 0)).project(cam); glows.push({ x: (p.x + 1) / 2 * out, y: (1 - p.y) / 2 * canvas.height, ...o.userData.glow }); } });
  const shine = (q, k) => { const r = q.size * k * out / wide, g = x.createRadialGradient(q.x, q.y, 0, q.x, q.y, r); const c = new THREE.Color(q.colour).getStyle().replace('rgb(', 'rgba(').replace(')', ''); g.addColorStop(0, `${c},${0.75 * q.power})`); g.addColorStop(0.4, `${c},${0.25 * q.power})`); g.addColorStop(1, `${c},0)`); x.fillStyle = g; x.fillRect(q.x - r, q.y - r, r * 2, r * 2); };
  for (const q of glows) shine(q, 1);
  x.drawImage(gl.domElement, 0, 0, out, canvas.height);
  x.globalCompositeOperation = bg ? 'screen' : 'lighter'; for (const q of glows) shine({ ...q, power: q.power * 0.5 }, 0.7);
  gl.dispose(); gl.forceContextLoss();
  return canvas;
}
