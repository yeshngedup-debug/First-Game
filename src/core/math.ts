export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** How far a limb of length `most` reaches when asked for `d`: it comes ever closer to straight and never snaps into it. */
export const reach = (d: number, most: number, give = 0.07) => short(d, most, most * give);
/** The same for anything: left as it is until it comes within `s` of `most`, which it never quite gets to. */
export const short = (x: number, most: number, s: number) => (x <= most - s ? x : most - s * Math.exp((most - s - x) / s));
export const angleDelta = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + angleDelta(a, b) * (1 - Math.exp(-k * dt));

/** The way somebody faces, as it is seen. It is told where to turn, sets off gently, and arrives without swinging past. */
export class Facing {
  yaw = NaN;
  private v = 0;
  /** `k` is how promptly it follows, `most` how many radians a second it can turn at the very most. */
  to(want: number, k: number, most: number, dt: number) {
    if (!(this.yaw === this.yaw)) {
      this.yaw = want;
      this.v = 0;
    }
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v = damp(this.v, clamp(angleDelta(this.yaw, want) * k, -most, most), k * 3.4, h);
      this.yaw += this.v * h;
    }
    return this.yaw;
  }
}

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p: number) {
    return this.next() < p;
  }
}

/** Shared gameplay randomness. */
export const rnd = new Rng(Date.now() & 0xffffffff);

export function hash2(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in -1..1. */
export function noise2(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}

export function fbm(x: number, y: number, oct: number) {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += noise2(x, y) * a;
    // Rotating each octave hides the lattice of value noise.
    const nx = x * 1.62 + y * 1.18 + 17.3;
    y = y * 1.62 - x * 1.18 - 9.1;
    x = nx;
    a *= 0.5;
  }
  return s;
}

/** Ridged noise in 0..1, sharp crests. */
export function ridged(x: number, y: number, oct: number) {
  let s = 0;
  let a = 0.5;
  let w = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    let v = 1 - Math.abs(noise2(x, y));
    v *= v;
    s += v * a * w;
    n += a;
    w = clamp(v * 1.4);
    const nx = x * 1.62 + y * 1.18 + 5.7;
    y = y * 1.62 - x * 1.18 + 3.3;
    x = nx;
    a *= 0.5;
  }
  return s / n;
}

/**
 * `fbm` and `ridged` for points visited in rows. Each octave remembers the lattice square it was last in,
 * so neighbours cost a fraction of the price. The values are the same to the last digit. One per call site.
 */
export function inRows(oct: number, kind: 'fbm' | 'ridged' = 'fbm') {
  const X = new Int32Array(oct).fill(0x7fffffff);
  const Y = new Int32Array(oct);
  const V = new Float64Array(oct * 4);
  const near = (i: number, x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const o = i * 4;
    if (X[i] !== xi || Y[i] !== yi) {
      X[i] = xi;
      Y[i] = yi;
      V[o] = hash2(xi, yi);
      V[o + 1] = hash2(xi + 1, yi);
      V[o + 2] = hash2(xi, yi + 1);
      V[o + 3] = hash2(xi + 1, yi + 1);
    }
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = V[o];
    const b = V[o + 1];
    const c = V[o + 2];
    return (a + (b - a) * fx + (c - a) * fy + (a - b - c + V[o + 3]) * fx * fy) * 2 - 1;
  };
  if (kind === 'fbm')
    return (x: number, y: number) => {
      let s = 0;
      let a = 0.5;
      for (let i = 0; i < oct; i++) {
        s += near(i, x, y) * a;
        const nx = x * 1.62 + y * 1.18 + 17.3;
        y = y * 1.62 - x * 1.18 - 9.1;
        x = nx;
        a *= 0.5;
      }
      return s;
    };
  return (x: number, y: number) => {
    let s = 0;
    let a = 0.5;
    let w = 1;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(near(i, x, y));
      v *= v;
      s += v * a * w;
      n += a;
      w = clamp(v * 1.4);
      const nx = x * 1.62 + y * 1.18 + 5.7;
      y = y * 1.62 - x * 1.18 + 3.3;
      x = nx;
      a *= 0.5;
    }
    return s / n;
  };
}

export function fmt(n: number) {
  if (n < 1000) return String(Math.floor(n));
  const units = ['K', 'M', 'B', 'T'];
  let i = -1;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : String(Math.floor(n))) + units[i];
}
