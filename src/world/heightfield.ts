import { clamp, fbm, hash2, lerp, noise2, ridged, Rng, smooth } from '../core/math';
import { FLATS, HALF, LAKE, PADS, ROADS, SECT, SIZE, VILLAGE, VOLCANO, ZONES } from './layout';

export const N = 1024;
export const CELL = SIZE / N;
export const BIOMES = ['plain', 'bamboo', 'maple', 'karst', 'frost', 'ember'] as const;

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const GRASS: RGB[] = ['#7a9854', '#587f45', '#b98a45', '#74985a', '#e9f0f4', '#5b4a44'].map(hex);
const GRASS2: RGB[] = ['#9bab62', '#7b9a4c', '#cf6f3a', '#9caf68', '#cfe0ea', '#3d3331'].map(hex);
const ROCK: RGB[] = ['#8d8b7c', '#7d8474', '#97806b', '#9aa094', '#8497a8', '#4a3f3f'].map(hex);
const PATH = hex('#c3a878');
const SAND = hex('#cbbd8e');

/** The whole continent as one height grid. The CPU and the terrain shader read the same numbers. */
export class Heightfield {
  h = new Float32Array(N * N);
  /** Ground colour (sRGB) and lava glow in alpha. */
  color = new Uint8Array(N * N * 4);
  /** normal.x, normal.z, grass density, ambient occlusion. */
  data = new Uint8Array(N * N * 4);
  biome = new Uint8Array(N * N);
  private zone = new Uint8Array(N * N);
  private zoneW = new Float32Array(N * N);
  private road = new Float32Array(N * N).fill(1e9);
  private roadH = new Float32Array(N * N);

  async generate(progress: (p: number) => void) {
    const pause = () => new Promise<void>((r) => setTimeout(r, 0));
    const { h } = this;
    const w = new Float32Array(ZONES.length);
    const rows = 96;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = i * CELL - HALF;
        const z = j * CELL - HALF;
        const warp = fbm(x * 0.006, z * 0.006, 3) * 110;
        let best = 0;
        let bestW = 0;
        for (let k = 0; k < ZONES.length; k++) {
          const q = ZONES[k];
          w[k] = smooth(q.r + 30, q.r - 110, Math.hypot(x - q.x, z - q.z) + warp);
          if (w[k] > bestW) {
            bestW = w[k];
            best = k + 1;
          }
        }
        const [bam, map, kar, fro, emb] = w;
        const roll = fbm(x * 0.0042 + 3, z * 0.0042, 4);
        let y = 50 + roll * 24 + fbm(x * 0.021, z * 0.021, 2) * 3;
        y += bam * (8 + fbm(x * 0.012, z * 0.012, 3) * 16);
        y += map * (14 + Math.abs(fbm(x * 0.008, z * 0.008, 3)) * 62);
        if (fro > 0.001) y += fro * (24 + Math.pow(ridged(x * 0.0048, z * 0.0048, 5), 1.5) * 260);
        if (emb > 0.001) y += emb * (ridged(x * 0.007 + 9, z * 0.007, 4) * 62 - 10);
        y += kar * 4;
        // The sect mountain.
        const sd = Math.hypot(x - SECT.x, (z - SECT.z + 40) * 0.9);
        const sm = Math.exp(-((sd / 150) ** 2));
        y += sm * (66 + ridged(x * 0.012, z * 0.012, 4) * 55 * smooth(50, 140, sd));
        // Volcano with a crater.
        const vd = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) + noise2(x * 0.03, z * 0.03) * 8;
        if (vd < VOLCANO.r) {
          const c = 1 - vd / VOLCANO.r;
          y += VOLCANO.h * Math.pow(c, 1.5) - Math.max(0, 46 - vd) * 2.4;
        }
        h[j * N + i] = y;
        this.zone[j * N + i] = best;
        this.zoneW[j * N + i] = bestW;
        this.biome[j * N + i] = bestW > 0.42 ? best : 0;
      }
      if (j % rows === 0) {
        progress((j / N) * 0.6);
        await pause();
      }
    }
    this.pillars();
    this.roads();
    progress(0.66);
    await pause();
    // Lake, flat places, roads, then the coast.
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = i * CELL - HALF;
        const z = j * CELL - HALF;
        let y = h[k];
        const ld = Math.hypot(x - LAKE.x, z - LAKE.z) + fbm(x * 0.012, z * 0.012, 3) * 46;
        y = lerp(y, LAKE.level + 3, smooth(LAKE.r + 90, LAKE.r + 8, ld));
        y = lerp(y, LAKE.level - 13, smooth(LAKE.r + 10, LAKE.r - 70, ld));
        for (const f of FLATS) {
          const d = Math.hypot(x - f.x, z - f.z);
          y = lerp(y, f.h, smooth(f.r + 34, f.r, d));
        }
        const rd = this.road[k];
        if (rd < 40) y = lerp(y, this.roadH[k], smooth(20, 4.5, rd));
        const edge = Math.hypot(x, z) + fbm(x * 0.005 + 40, z * 0.005, 4) * 130;
        y = lerp(y, -70, smooth(905, 985, edge));
        h[k] = y;
      }
    }
    this.pads();
    progress(0.74);
    await pause();
    this.bake();
    progress(1);
  }

  /** Sheer stone columns, the signature silhouette of the west and the coast. */
  private pillars() {
    const rng = new Rng(4242);
    const spots: [number, number, number, number][] = [];
    const tryAdd = (x: number, z: number, r: number, ht: number) => {
      if (Math.hypot(x, z) > 930) return;
      if (Math.hypot(x - SECT.x, z - SECT.z) < 125 + r || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 125 + r) return;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 20 && r > 22) return;
      for (const s of spots) if (Math.hypot(s[0] - x, s[1] - z) < (s[2] + r) * 0.82) return;
      spots.push([x, z, r, ht]);
    };
    const kz = ZONES[2];
    for (let i = 0; i < 190; i++) {
      const a = rng.range(0, 6.283);
      const d = Math.sqrt(rng.next()) * (kz.r - 10);
      tryAdd(kz.x + Math.cos(a) * d, kz.z + Math.sin(a) * d, rng.range(12, 34), rng.range(50, 165));
    }
    for (let i = 0; i < 80; i++) {
      const a = rng.range(0, 6.283);
      const d = rng.range(690, 900);
      tryAdd(Math.cos(a) * d, Math.sin(a) * d, rng.range(14, 36), rng.range(40, 120));
    }
    for (const [x, z, r, ht] of [[-60, 560, 24, 78], [250, 500, 28, 96], [-300, 330, 20, 70], [-330, 40, 26, 105], [-250, -60, 30, 120], [130, 210, 19, 72], [-520, 640, 26, 74], [-610, 520, 30, 92]]) tryAdd(x, z, r, ht);
    for (const [px, pz, r, ht] of spots) {
      const R = r * 1.7;
      const i0 = Math.max(0, Math.floor((px - R + HALF) / CELL));
      const i1 = Math.min(N - 1, Math.ceil((px + R + HALF) / CELL));
      const j0 = Math.max(0, Math.floor((pz - R + HALF) / CELL));
      const j1 = Math.min(N - 1, Math.ceil((pz + R + HALF) / CELL));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = i * CELL - HALF;
          const z = j * CELL - HALF;
          const d = (Math.hypot(x - px, z - pz) / r) * (1 + noise2(x * 0.07 + px, z * 0.07) * 0.24);
          const body = smooth(1.12, 0.68, d);
          const top = 1 - d * d * 0.16 + noise2(x * 0.11, z * 0.11) * 0.05;
          const skirt = smooth(1.7, 0.9, d) * 0.13;
          const add = ht * Math.max(body * top, skirt);
          const k = j * N + i;
          this.h[k] += add;
        }
    }
  }

  /** Level a footing under each lone landmark so nothing hangs in the air or sinks into a slope. */
  private pads() {
    for (const [px, pz, r, blend, from] of PADS) {
      let top = 0;
      if (from) top = this.at(from[0], from[1]);
      else {
        for (let a = 0; a < 12; a++) top += this.at(px + Math.cos(a * 0.5236) * r * 0.6, pz + Math.sin(a * 0.5236) * r * 0.6);
        top /= 12;
      }
      const R = r + blend;
      for (let j = Math.ceil((pz - R + HALF) / CELL); j <= (pz + R + HALF) / CELL; j++)
        for (let i = Math.ceil((px - R + HALF) / CELL); i <= (px + R + HALF) / CELL; i++) {
          const d = Math.hypot(i * CELL - HALF - px, j * CELL - HALF - pz);
          // One cell of slack keeps the whole footprint on the flat.
          this.h[j * N + i] = lerp(this.h[j * N + i], top, smooth(R, r + 1, d));
        }
    }
  }

  private roads() {
    const nat = (x: number, z: number) => {
      // Wide average so a road glides over bumps instead of copying them.
      let s = 0;
      let n = 0;
      for (let a = -3; a <= 3; a++)
        for (let b = -3; b <= 3; b++) {
          s += Math.min(this.at(x + a * 9, z + b * 9), 150);
          n++;
        }
      return s / n;
    };
    for (const road of ROADS) {
      const pts: [number, number, number][] = [];
      for (let s = 0; s < road.length - 1; s++) {
        const p0 = road[Math.max(0, s - 1)];
        const p1 = road[s];
        const p2 = road[s + 1];
        const p3 = road[Math.min(road.length - 1, s + 2)];
        const steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 12);
        const h1 = p1[2] ?? nat(p1[0], p1[1]);
        const h2 = p2[2] ?? nat(p2[0], p2[1]);
        for (let q = 0; q < steps; q++) {
          const t = q / steps;
          const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
          pts.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), lerp(h1, h2, t)]);
        }
        if (s === road.length - 2) pts.push([p2[0], p2[1], h2]);
      }
      // Level across the settlements, then a steady ramp until the road meets its natural height.
      const flat = pts.map((p) => FLATS.find((f) => Math.hypot(p[0] - f.x, p[1] - f.z) < f.r + 9));
      pts.forEach((p, i) => flat[i] && (p[2] = flat[i]!.h));
      for (const dir of [1, -1]) {
        let ramp = false;
        for (let i = dir > 0 ? 1 : pts.length - 2; i >= 0 && i < pts.length; i += dir) {
          const a = pts[i - dir];
          const p = pts[i];
          if (flat[i]) continue;
          if (flat[i - dir]) ramp = true;
          if (!ramp) continue;
          const most = Math.hypot(p[0] - a[0], p[1] - a[1]) * 0.32;
          const to = clamp(p[2], a[2] - most, a[2] + most);
          ramp = to !== p[2];
          p[2] = to;
        }
      }
      for (let s = 0; s < pts.length - 1; s++) {
        const [ax, az, ah] = pts[s];
        const [bx, bz, bh] = pts[s + 1];
        const R = 42;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + HALF) / CELL));
        const i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R + HALF) / CELL));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R + HALF) / CELL));
        const j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + R + HALF) / CELL));
        const dx = bx - ax;
        const dz = bz - az;
        const ll = dx * dx + dz * dz || 1;
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const x = i * CELL - HALF;
            const z = j * CELL - HALF;
            const t = clamp(((x - ax) * dx + (z - az) * dz) / ll);
            const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
            const k = j * N + i;
            if (d < this.road[k]) {
              this.road[k] = d;
              this.roadH[k] = lerp(ah, bh, t);
            }
          }
      }
    }
  }

  private bake() {
    const { h, color, data, biome, road } = this;
    // Blurred heights give cheap valley shading.
    const blur = new Float32Array(N * N);
    const tmp = new Float32Array(N * N);
    const R = 7;
    for (let j = 0; j < N; j++) {
      let s = 0;
      for (let i = -R; i <= R; i++) s += h[j * N + clamp(i, 0, N - 1)];
      for (let i = 0; i < N; i++) {
        tmp[j * N + i] = s / (2 * R + 1);
        s += h[j * N + Math.min(N - 1, i + R + 1)] - h[j * N + Math.max(0, i - R)];
      }
    }
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = -R; j <= R; j++) s += tmp[clamp(j, 0, N - 1) * N + i];
      for (let j = 0; j < N; j++) {
        blur[j * N + i] = s / (2 * R + 1);
        s += tmp[Math.min(N - 1, j + R + 1) * N + i] - tmp[Math.max(0, j - R) * N + i];
      }
    }
    const rgb: RGB = [0, 0, 0];
    const mix = (c: RGB, t: number) => {
      rgb[0] += (c[0] - rgb[0]) * t;
      rgb[1] += (c[1] - rgb[1]) * t;
      rgb[2] += (c[2] - rgb[2]) * t;
    };
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = i * CELL - HALF;
        const z = j * CELL - HALF;
        const l = h[j * N + Math.max(0, i - 1)];
        const r = h[j * N + Math.min(N - 1, i + 1)];
        const u = h[Math.max(0, j - 1) * N + i];
        const d = h[Math.min(N - 1, j + 1) * N + i];
        let nx = (l - r) / (2 * CELL);
        let nz = (u - d) / (2 * CELL);
        const len = Math.hypot(nx, 1, nz);
        nx /= len;
        nz /= len;
        const ny = 1 / len;
        const y = h[k];
        const b = biome[k];
        const n1 = fbm(x * 0.03, z * 0.03, 3);
        const n2 = noise2(x * 0.19, z * 0.19);
        // Regions bleed into one another across a ragged border.
        const zn = this.zone[k];
        const zt = smooth(0.24, 0.62, this.zoneW[k] + n2 * 0.07 + n1 * 0.12);
        const gm = clamp(0.5 + n1 * 1.5 + n2 * 0.16);
        rgb[0] = GRASS[0][0];
        rgb[1] = GRASS[0][1];
        rgb[2] = GRASS[0][2];
        mix(GRASS2[0], gm);
        if (zt > 0) for (let q = 0; q < 3; q++) rgb[q] = lerp(rgb[q], lerp(GRASS[zn][q], GRASS2[zn][q], gm), zt);
        // Snow settles on every high shelf, not just the frost zone.
        const snow = smooth(150, 185, y + n1 * 30) * (b === 5 ? 0 : 1);
        mix(GRASS[4], snow);
        const steep = smooth(0.8, 0.64, ny + n2 * 0.05);
        mix(ROCK[b], steep);
        const lakeD = Math.hypot(x - LAKE.x, z - LAKE.z);
        const shore = lakeD < LAKE.r + 130 ? smooth(LAKE.level + 2.6, LAKE.level + 0.5, y + n2 * 0.5) : 0;
        mix(SAND, shore);
        const rd = road[k] + n2 * 0.9;
        const vd = Math.min(Math.hypot(x - VILLAGE.x, z - VILLAGE.z) - 20, Math.hypot(x - SECT.x, z - SECT.z) - 30) + n1 * 14;
        const path = Math.max(smooth(4.8, 2.8, rd), smooth(8, -8, vd) * 0.75) * (1 - steep);
        mix(PATH, path * (b === 4 ? 0.34 : b === 5 ? 0.35 : 0.88));
        let lava = 0;
        if (b === 5) {
          const crack = 1 - Math.abs(fbm(x * 0.028 + 60, z * 0.028, 3)) * 13;
          lava = clamp(crack) * smooth(74, 52, y) * (1 - path);
        }
        const vol = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
        if (vol < 40) lava = Math.max(lava, smooth(34, 24, vol));
        const o = k * 4;
        const v = 1 + (hash2(i, j) - 0.5) * 0.05;
        color[o] = clamp(rgb[0] * v, 0, 255);
        color[o + 1] = clamp(rgb[1] * v, 0, 255);
        color[o + 2] = clamp(rgb[2] * v, 0, 255);
        color[o + 3] = lava * 255;
        data[o] = (nx * 0.5 + 0.5) * 255;
        data[o + 1] = (nz * 0.5 + 0.5) * 255;
        let grass = smooth(0.76, 0.86, ny) * (1 - path * 1.3) * (1 - shore) * (1 - snow) * [1, 0.75, 1, 1, 0, 0.12][b];
        if (y < LAKE.level + 0.8) grass = 0;
        data[o + 2] = clamp(grass) * 255;
        data[o + 3] = clamp(1 - (blur[k] - y) * 0.032, 0.42, 1) * 255;
      }
  }

  /** Height at a point, using the same triangle split as the mesh. */
  at(x: number, z: number) {
    const gx = clamp((x + HALF) / CELL, 0, N - 1.001);
    const gz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = gx | 0;
    const j = gz | 0;
    const fx = gx - i;
    const fz = gz - j;
    const k = j * N + i;
    const { h } = this;
    const a = h[k];
    const b = h[k + 1];
    const c = h[k + N];
    const d = h[k + N + 1];
    // Diagonal runs from b to c.
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  private idx(x: number, z: number) {
    return clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1);
  }
  biomeAt(x: number, z: number) {
    return BIOMES[this.biome[this.idx(x, z)]];
  }
  grassAt(x: number, z: number) {
    return this.data[this.idx(x, z) * 4 + 2] / 255;
  }
  roadAt(x: number, z: number) {
    return this.road[this.idx(x, z)];
  }
  slopeAt(x: number, z: number) {
    const k = this.idx(x, z) * 4;
    const nx = this.data[k] / 127.5 - 1;
    const nz = this.data[k + 1] / 127.5 - 1;
    return { nx, nz, ny: Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)) };
  }
}
