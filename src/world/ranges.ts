import { clamp } from '../core/math';
import { HALF, SIZE } from './layout';

/** Squares along one side of the carved ranges, and metres to a square. */
export const RANGE_N = 768;
const G = SIZE / RANGE_N;
/** Heights are kept to a sixteenth of a metre. */
const FINE = 16;

/** Each height as its difference from what its neighbours suggest, low bytes first: this packs to a fifth. */
export function encodeRanges(h: Float32Array) {
  const n = RANGE_N;
  const out = new Uint8Array(n * n * 2);
  const v = Int32Array.from(h, (y) => Math.round(y * FINE));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const [l, u, ul] = [i ? v[k - 1] : 0, j ? v[k - n] : 0, i && j ? v[k - n - 1] : 0];
      const d = v[k] - (l + u - ul);
      const z = (d << 1) ^ (d >> 31);
      out[k] = z & 255;
      out[n * n + k] = (z >> 8) & 255;
    }
  return out;
}
/** Unpacks `src/assets/ranges.bin`. */
export async function readRanges(file: ArrayBuffer) {
  const raw = new Uint8Array(await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const n = RANGE_N;
  if (raw.length !== n * n * 2) throw new Error(`the ranges hold ${raw.length} bytes instead of ${n * n * 2}`);
  const v = new Int32Array(n * n);
  const out = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const z = raw[k] | (raw[n * n + k] << 8);
      v[k] = ((z >>> 1) ^ -(z & 1)) + (i ? v[k - 1] : 0) + (j ? v[k - n] : 0) - (i && j ? v[k - n - 1] : 0);
      out[k] = v[k] / FINE;
    }
  return out;
}

/** Reads the ranges at any point, bending smoothly between the squares. */
export function rangesAt(r: Float32Array) {
  const n = RANGE_N;
  const w = (t: number, i: number) => {
    // Cubic B-spline weights: soft crests, no ringing.
    if (i === 0) return ((1 - t) * (1 - t) * (1 - t)) / 6;
    if (i === 1) return (3 * t * t * t - 6 * t * t + 4) / 6;
    if (i === 2) return (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
    return (t * t * t) / 6;
  };
  return (x: number, z: number) => {
    const gx = clamp((x + HALF) / G - 0.5, 1, n - 3.001);
    const gz = clamp((z + HALF) / G - 0.5, 1, n - 3.001);
    const i = gx | 0;
    const j = gz | 0;
    const k = (j - 1) * n + i - 1;
    // Open plain, as most of it is.
    if (r[k] + r[k + 3] + r[k + n + 1] + r[k + n + 2] + r[k + n * 2 + 1] + r[k + n * 2 + 2] + r[k + n * 3] + r[k + n * 3 + 3] === 0) return 0;
    const [u, v] = [gx - i, gz - j];
    const [a0, a1, a2, a3] = [w(u, 0), w(u, 1), w(u, 2), w(u, 3)];
    let y = 0;
    for (let q = 0; q < 4; q++) {
      const o = k + q * n;
      y += w(v, q) * (r[o] * a0 + r[o + 1] * a1 + r[o + 2] * a2 + r[o + 3] * a3);
    }
    return y;
  };
}
