import { defaultFilterVert, Filter, GlProgram } from 'pixi.js';

const WAVES = 4;

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform vec4 uOutputFrame;
uniform vec4 uWaves[${WAVES}]; // x, y, how far out, how strong
uniform vec4 uRift; // x, y, which way across, how strong
uniform vec4 uFlash; // colour, how much
uniform vec2 uSize;
uniform float uTime;
uniform float uSplit;

float wobble(vec2 p) {
  return sin(p.x * 0.031 + uTime * 5.0) + sin(p.y * 0.043 - uTime * 7.0) + sin((p.x + p.y) * 0.019 + uTime * 3.0);
}

void main(void) {
  vec2 p = vTextureCoord * uInputSize.xy + uOutputFrame.xy;
  vec2 push = vec2(0.0);
  for (int i = 0; i < ${WAVES}; i++) {
    vec4 w = uWaves[i];
    if (w.w == 0.0) continue;
    vec2 d = p - w.xy;
    float r = length(d) + 0.001, band = (r - w.z) / 34.0;
    push += d / r * exp(-band * band) * w.w * sin(band * 1.6 + 1.2);
  }
  // The air ripples along the rift.
  float away = mix(abs(p.x - uRift.x), abs(p.y - uRift.y), uRift.z);
  push += vec2(wobble(p), wobble(p.yx + 91.0)) * exp(-away * away / 4200.0) * uRift.w;

  vec2 uv = vTextureCoord + push * uInputSize.zw;
  vec2 middle = p / uSize - 0.5;
  vec2 split = middle * uSplit * uInputSize.zw;
  vec4 c = texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw));
  if (uSplit > 0.01) {
    c.r = texture(uTexture, clamp(uv + split, uInputClamp.xy, uInputClamp.zw)).r;
    c.b = texture(uTexture, clamp(uv - split, uInputClamp.xy, uInputClamp.zw)).b;
  }
  c.rgb *= 1.0 - dot(middle, middle) * 0.75; // darker towards the corners
  c.rgb += uFlash.rgb * uFlash.a;
  finalColor = vec4(c.rgb, 1.0);
}`;

/** Bends the whole picture: shockwaves, the ripple along the rift, colours splitting on a hit, and flashes. */
export class Lens {
  readonly filter: Filter;
  private readonly waves = new Float32Array(WAVES * 4);
  private readonly moving: { x: number; y: number; r: number; speed: number; power: number; age: number }[] = [];
  private readonly u: {
    uWaves: Float32Array; uRift: Float32Array; uFlash: Float32Array; uSize: Float32Array; uTime: number; uSplit: number;
  };
  split = 0;
  flash = 0;
  rift = 1;
  calm = false;

  constructor() {
    this.filter = new Filter({
      glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'clash-lens', preferredFragmentPrecision: 'highp' }),
      resources: {
        lens: {
          uWaves: { value: this.waves, type: 'vec4<f32>', size: WAVES },
          uRift: { value: new Float32Array(4), type: 'vec4<f32>' },
          uFlash: { value: new Float32Array(4), type: 'vec4<f32>' },
          uSize: { value: new Float32Array(2), type: 'vec2<f32>' },
          uTime: { value: 0, type: 'f32' },
          uSplit: { value: 0, type: 'f32' },
        },
      },
      resolution: 'inherit',
    });
    this.u = (this.filter.resources.lens as { uniforms: Lens['u'] }).uniforms;
  }

  place(w: number, h: number, facing: boolean): void {
    this.u.uSize.set([w, h]);
    this.u.uRift.set([w / 2, h / 2, facing ? 1 : 0, 0]);
  }

  wave(x: number, y: number, power: number, speed = 620): void {
    if (this.calm) return;
    if (this.moving.length >= WAVES) this.moving.shift();
    this.moving.push({ x, y, r: 0, speed, power, age: 0 });
  }

  colour(hex: number, amount: number): void {
    if (this.calm) return;
    this.u.uFlash.set([(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]);
    this.flash = amount;
  }

  update(dt: number): void {
    this.waves.fill(0);
    for (let i = this.moving.length - 1; i >= 0; i--) {
      const w = this.moving[i]!;
      w.age += dt;
      w.r += w.speed * dt;
      if (w.age > 0.9) this.moving.splice(i, 1);
    }
    this.moving.forEach((w, i) => this.waves.set([w.x, w.y, w.r, w.power * (1 - w.age / 0.9) ** 2], i * 4));
    this.split *= Math.exp(-7 * dt);
    this.flash *= Math.exp(-9 * dt);
    this.u.uTime = (this.u.uTime + dt) % 1000;
    this.u.uSplit = this.calm || this.split < 0.2 ? 0 : this.split;
    this.u.uFlash[3] = this.flash;
    this.u.uRift[3] = this.calm ? 0 : this.rift;
  }
}
