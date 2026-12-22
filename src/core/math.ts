export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const angleDelta = (a: number, b: number) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + angleDelta(a, b) * (1 - Math.exp(-k * dt));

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
