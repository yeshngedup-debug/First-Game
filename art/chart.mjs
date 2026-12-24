// Paints the map of the world on silk, in mineral blue and green, from the game's own land, water, roads and trees.
//   npm run build && node art/chart.mjs [built folder]      writes src/assets/ui/chart.webp
import { writeFile } from 'node:fs/promises';
import { launch, ORIGIN } from '../tests/offline.mjs';

const PAINTER = async () => {
  const g = window.game;
  await g.world.ready;
  // The far woods are planted only when somebody comes near. For the map, plant them all.
  while (g.world.flora.grow(0, 0, 50)) await new Promise((r) => setTimeout(r, 0));
  const hf = g.world.hf;
  const M = 3072;
  const SIZE = SIZE_;
  const HALF = SIZE / 2;
  const step = SIZE / M;
  const px = (v) => ((v + HALF) / SIZE) * M;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hex = (s) => [1, 3, 5].map((n) => parseInt(s.slice(n, n + 2), 16));
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const hash = new Float32Array(65536).map(rnd);
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const h = (p, q) => hash[((p & 255) + (q & 255) * 256) & 65535];
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
  };

  // The land, read once.
  const H = new Float32Array(M * M);
  const lake = new Uint8Array(M * M);
  const lava = new Float32Array(M * M);
  const tint = new Map();
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const x = -HALF + (i + 0.5) * step;
      const z = -HALF + (j + 0.5) * step;
      const h = hf.at(x, z);
      H[j * M + i] = h;
      const q = h > -40 ? hf.waterAt(x, z) : null;
      if (q && h < q.level) {
        // The floor of a deep sea lies as low as the clouds do. It is still not a hole in the land.
        H[j * M + i] = Math.max(h, 21);
        lake[j * M + i] = 1 + Math.min(200, Math.round((q.level - h) * 12));
        tint.set(j * M + i, q);
      }
      lava[j * M + i] = hf.heatAt(x, z);
    }
  // Distance to the shore, from both sides (Felzenszwalb).
  const far = (inside) => {
    const INF = 1e12;
    const f = new Float64Array(M * M);
    for (let k = 0; k < M * M; k++) f[k] = inside(k) ? INF : 0;
    const d = new Float64Array(M), v = new Int32Array(M), z = new Float64Array(M + 1), line = new Float64Array(M);
    const pass = (at, gap) => {
      for (let q = 0; q < M; q++) line[q] = f[at + q * gap];
      let k = 0;
      v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < M; q++) {
        let s;
        do { const p = v[k]; s = (line[q] + q * q - (line[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
        k++;
        v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < M; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + line[v[k]]; }
      for (let q = 0; q < M; q++) f[at + q * gap] = d[q];
    };
    for (let i = 0; i < M; i++) pass(i, M);
    for (let j = 0; j < M; j++) pass(j * M, 1);
    return Float32Array.from(f, Math.sqrt);
  };
  const SEA = 20;
  const off = far((k) => H[k] < SEA);
  const wetFar = far((k) => lake[k] > 0);
  // A softened land gives the brush its direction; the sharp one gives the light.
  const soft = new Float32Array(H);
  const tmp = new Float32Array(M * M);
  for (let r = 0; r < 3; r++) {
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let s = 0, n = 0; for (let q = -3; q <= 3; q++) { const a = i + q; if (a < 0 || a >= M) continue; s += soft[j * M + a]; n++; } tmp[j * M + i] = s / n; }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let s = 0, n = 0; for (let q = -3; q <= 3; q++) { const a = j + q; if (a < 0 || a >= M) continue; s += tmp[a * M + i]; n++; } soft[j * M + i] = s / n; }
  }
  const S = (i, j) => soft[clamp(j, 0, M - 1) * M + clamp(i, 0, M - 1)];
  // Hairs of the brush: noise drawn out along the fall of the land.
  const grain = new Float32Array(M * M).map(() => rnd());
  const hairs = new Float32Array(M * M);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const k = j * M + i;
      if (H[k] < SEA) continue;
      let s = 0, n = 0;
      for (const way of [1, -1]) {
        let x = i, y = j;
        for (let q = 0; q < 9; q++) {
          const a = x | 0, b = y | 0;
          if (a < 1 || b < 1 || a >= M - 1 || b >= M - 1) break;
          s += grain[b * M + a]; n++;
          const gx = S(a + 1, b) - S(a - 1, b), gy = S(a, b + 1) - S(a, b - 1), l = Math.hypot(gx, gy) || 1;
          x += (gx / l) * way * 1.2; y += (gy / l) * way * 1.2;
        }
      }
      hairs[k] = s / n;
    }

  const cv = document.createElement('canvas');
  cv.width = cv.height = M;
  const c = cv.getContext('2d');
  const im = c.createImageData(M, M);
  const [silk, silk2, earth, moss, malachite, azurite, deep, snow] = ['#e7d6ab', '#d9c48e', '#cdb878', '#9fae6c', '#4f9273', '#2f6f86', '#1f4f70', '#f1ead2'].map(hex);
  // Every land keeps a colour of its own under the mineral paint.
  const LAND = { maple: ['#c4683c', 0.6], ember: ['#8a4a3c', 0.68], sand: ['#e0b878', 0.72], ghost: ['#8a6a72', 0.55], marsh: ['#6f8a80', 0.5], sun: ['#e2b04e', 0.5], blade: ['#8f9a94', 0.5], jade: ['#e9eadb', 0.55], peach: ['#d99a94', 0.4], frost: ['#dfe8e4', 0.5], heaven: ['#cfd6cc', 0.45], roof: ['#e6ecec', 0.6], aurora: ['#c2e0dd', 0.6], abyss: ['#6a332c', 0.75], sea: ['#7fb3a4', 0.4], azure: ['#6f9fb4', 0.5], elder: ['#3f7a4c', 0.62], gorge: ['#8fae7c', 0.4], bamboo: ['#5f9a5c', 0.45], karst: ['#4b8f86', 0.4], harbour: ['#cdbb86', 0.35], plain: ['#a9b571', 0.3] };
  for (const k of Object.keys(LAND)) LAND[k][0] = hex(LAND[k][0]);
  /** Lands where snow lies far down the hills. */
  const COLD = { frost: 1, heaven: 0.8, roof: 1, aurora: 1 };
  // The edges between lands are blurred, or the paint would run in squares.
  const B = 384;
  const land = new Float32Array(B * B * 5);
  for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
    const id = hf.biomeAt(-HALF + ((i + 0.5) / B) * SIZE, -HALF + ((j + 0.5) / B) * SIZE);
    const [col, w] = LAND[id] ?? LAND.plain;
    land.set([...col, w, COLD[id] ?? 0], (j * B + i) * 5);
  }
  for (let r = 0; r < 4; r++) for (const gap of [1, B]) {
    const was = land.slice();
    for (let k = 0; k < B * B; k++) for (let q = 0; q < 5; q++) land[k * 5 + q] = (was[k * 5 + q] * 2 + (was[(k - gap) * 5 + q] ?? was[k * 5 + q]) + (was[(k + gap) * 5 + q] ?? was[k * 5 + q])) / 4;
  }
  const wash = (i, j) => {
    const x = clamp((i / M) * B - 0.5, 0, B - 1.001), y = clamp((j / M) * B - 0.5, 0, B - 1.001), a = x | 0, b = y | 0, u = x - a, v = y - b, out = [0, 0, 0, 0, 0];
    for (let q = 0; q < 5; q++) out[q] = (land[(b * B + a) * 5 + q] * (1 - u) + land[(b * B + a + 1) * 5 + q] * u) * (1 - v) + (land[((b + 1) * B + a) * 5 + q] * (1 - u) + land[((b + 1) * B + a + 1) * 5 + q] * u) * v;
    return out;
  };
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const k = j * M + i;
      const h = H[k];
      const n = noise(i / 90, j / 90) * 0.6 + noise(i / 31, j / 31) * 0.4;
      let q;
      if (h < SEA) {
        // Open silk, with lines of cloud running along the coast.
        const d = off[k] + (noise(i / 26, j / 26) - 0.5) * 9;
        q = mix(silk, silk2, n * 0.55);
        q = mix(q, hex('#7fa7a0'), 0.5 * smooth(70, 0, d));
        for (const [at, w, a] of [[9, 1.3, 0.55], [21, 1.2, 0.36], [37, 1.1, 0.22], [57, 1, 0.12]]) q = mix(q, [52, 78, 76], a * smooth(w + 0.9, w - 0.5, Math.abs(d - at)));
      } else if (lake[k]) {
        const w = tint.get(k);
        const [a, b] = w.c.map(hex);
        q = mix(mix(a, silk, 0.25), mix(b, azurite, 0.25), 0.25 + 0.75 * smooth(0, 60, lake[k]));
        if (w.ice) {
          // Ice: pale, with cracks running through it.
          q = mix(q, [226, 240, 240], 0.55 + 0.3 * n);
          const crack = Math.min(Math.abs(noise(i / 17 + 5, j / 17) - 0.5), Math.abs(noise(i / 29, j / 29 + 9) - 0.5));
          q = mix(q, [96, 150, 172], 0.6 * smooth(0.022, 0.006, crack));
        }
        const d = wetFar[k];
        for (const [at, al] of [[4, 0.4], [9, 0.22]]) q = mix(q, [235, 240, 220], al * smooth(1.5, 0.3, Math.abs(d - at)));
      } else {
        const gx = (S(i + 1, j) - S(i - 1, j)) / (2 * step), gy = (S(i, j + 1) - S(i, j - 1)) / (2 * step);
        const steep = Math.hypot(gx, gy);
        const v = h + (n - 0.5) * 34;
        // Tea-coloured flats, then malachite, then azurite, and snow over the top.
        q = mix(earth, moss, smooth(44, 62, v));
        q = mix(q, malachite, smooth(58, 110, v) * 0.9);
        q = mix(q, azurite, smooth(110, 270, v) * 0.92);
        q = mix(q, deep, smooth(270, 460, v) * 0.6);
        const L = wash(i, j);
        q = mix(q, L, L[3] * (1 - 0.6 * smooth(110, 300, v)));
        q = mix(q, snow, Math.max(smooth(520, 660, v), L[4] * smooth(110, 260, v)) * 0.82);
        q = mix(q, [226, 92, 34], smooth(0.35, 0.7, lava[k]));
        q = mix(q, [255, 214, 110], smooth(0.8, 1, lava[k]) * 0.8);
        // Light from the north-west, and dark ink gathered on the far side of every ridge.
        const lit = clamp((gx + gy) * 0.42, -1, 1);
        q = lit > 0 ? mix(q, [252, 243, 210], lit * 0.4) : mix(q, [22, 42, 48], -lit * 0.6);
        const curl = S(i + 3, j) + S(i - 3, j) + S(i, j + 3) + S(i, j - 3) - 4 * S(i, j);
        q = mix(q, [24, 40, 42], clamp(curl * 0.05) * 0.6);
        q = mix(q, [250, 238, 200], clamp(-curl * 0.045) * 0.42);
        const ink = smooth(0.3, 1.2, steep);
        q = mix(q, [26, 42, 44], ink * clamp((0.5 - hairs[k]) * 5.2) * 0.62);
        q = mix(q, [246, 234, 196], ink * clamp((hairs[k] - 0.52) * 4) * 0.3);
        // Mist lies in the low ground between the hills.
        q = mix(q, silk, 0.42 * smooth(0.55, 0.8, noise(i / 150 + 9, j / 60 + 4)) * smooth(84, 52, h));
        q = mix(q, [30, 48, 46], 0.7 * smooth(2.4, 0.2, off[k] === 0 ? shore(i, j) : 9));
      }
      const o = k * 4;
      const t = 0.965 + grain[k] * 0.07;
      im.data[o] = q[0] * t; im.data[o + 1] = q[1] * t; im.data[o + 2] = q[2] * t; im.data[o + 3] = 255;
    }
  function shore(i, j) {
    // Dry ground beside the sea: how many steps to it, up to three.
    for (let r = 1; r <= 3; r++) for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < M && y < M && H[y * M + x] < SEA) return r - 0.6; }
    return 9;
  }
  c.putImageData(im, 0, 0);

  // Scale-shaped waves on the open sea, fading before the coast and before the edge.
  c.save();
  c.lineWidth = 1.1;
  const R = 23;
  for (let y = -R, row = 0; y < M + R; y += R * 0.52, row++)
    for (let x = row % 2 ? 0 : -R; x < M + R; x += R * 2) {
      const a = clamp(Math.round(x), 0, M - 1), b = clamp(Math.round(y), 0, M - 1);
      const d = off[b * M + a];
      const n = noise(x / 130 + 40, y / 130);
      const al = smooth(64, 120, d) * smooth(0.42, 0.62, n) * 0.36;
      if (al < 0.02) continue;
      c.strokeStyle = `rgba(58,92,92,${al})`;
      for (const r of [R, R * 0.7, R * 0.4]) { c.beginPath(); c.arc(x, y, r, Math.PI * 1.14, Math.PI * 1.86); c.stroke(); }
    }
  c.restore();
  // Drifting clouds in outline, white inside.
  const cloud = (x, y, s, al) => {
    const puffs = [[0, 0, 20], [-24, 5, 14], [23, 4, 15], [-42, 11, 9], [42, 10, 10], [8, -9, 15], [-12, -8, 13]];
    c.save();
    c.translate(x, y);
    c.scale(s, s * 0.8);
    c.globalAlpha = al;
    c.strokeStyle = '#3d5f60';
    c.lineWidth = 3 / s;
    c.beginPath();
    for (const [a, b, r] of puffs) { c.moveTo(a + r, b); c.arc(a, b, r, 0, 7); }
    c.stroke();
    c.fillStyle = '#f6efda';
    c.fill();
    c.fillRect(-46, 8, 92, 12);
    c.strokeStyle = 'rgba(61,95,96,.55)';
    c.lineWidth = 1.5 / s;
    for (const [a, b, r, t] of [[2, 0, 12, 0.5], [-24, 5, 8, 2], [23, 4, 9, 1], [8, -9, 8, 3.4]]) { c.beginPath(); c.arc(a, b, r, t, t + 3.6); c.arc(a + 1, b + 1, r * 0.5, t + 3.6, t + 6.4); c.stroke(); }
    c.beginPath(); c.moveTo(-54, 20); c.lineTo(58, 20); c.moveTo(-30, 25); c.lineTo(74, 25); c.stroke();
    c.restore();
  };
  let left = 44;
  for (let t = 0; t < 6000 && left; t++) {
    const x = rnd() * M, y = rnd() * M, s = 0.6 + rnd() * 1.1;
    const k = clamp(Math.round(y), 0, M - 1) * M + clamp(Math.round(x), 0, M - 1);
    if (off[k] < 80 * s + 14) continue;
    cloud(x, y, s, 0.8);
    // Keeps the next one at a distance.
    for (let b = -130; b <= 130; b++) for (let a = -190; a <= 190; a++) { const i = Math.round(x) + a, j = Math.round(y) + b; if (i >= 0 && j >= 0 && i < M && j < M) off[j * M + i] = 0; }
    left--;
  }

  // Roads: pale earth between two hairlines. Planks over water are hatched.
  for (const [w, col] of [[5.4, 'rgba(40,34,22,.78)'], [3, '#f3e2b4']])
    for (const l of hf.lanes) {
      const trail = !!l.road.trail;
      c.beginPath();
      l.line.forEach(([x, , z], i) => (i ? c.lineTo(px(x), px(z)) : c.moveTo(px(x), px(z))));
      c.lineWidth = trail ? w * 0.7 : w;
      c.lineJoin = c.lineCap = 'round';
      c.setLineDash(trail && w < 5 ? [7, 5] : []);
      c.strokeStyle = col;
      c.stroke();
    }
  c.setLineDash([]);

  // Woods, one dab for each tree that stands there.
  const DAB = { pine: ['#1f4a3c', '#5f9a72', 4.2], bamboo: ['#3b6a37', '#a4cc6c', 3.2], maple: ['#7a2a1a', '#e0703a', 4.4], blossom: ['#9a4a58', '#f6bcc4', 4.4], snowpine: ['#24505a', '#e8f2ee', 4.2], ginkgo: ['#8a6418', '#f2c84a', 4.6], willow: ['#4a6a36', '#b9cf76', 4.4], camphor: ['#2f5636', '#79a85a', 5.4], charred: ['#2a1c1a', '#5a4038', 3], dead: ['#4a3a34', '#8a7464', 3] };
  const K = ['pine', 'bamboo', 'maple', 'blossom', 'snowpine', 'dead', 'rock', 'ginkgo', 'charred', 'willow', 'camphor'];
  for (const t of [...g.world.flora.trees].sort((a, b) => a.z - b.z)) {
    const d = DAB[K[t.kind]];
    if (!d || t.y > 520) continue;
    const x = px(t.x), y = px(t.z), r = d[2] * (0.5 + 0.26 * t.s);
    c.globalAlpha = 0.85;
    c.fillStyle = d[0];
    c.beginPath(); c.ellipse(x + 0.7, y + 0.8, r, r * 0.9, 0, 0, 7); c.fill();
    c.globalAlpha = 0.9;
    c.fillStyle = d[1];
    c.beginPath(); c.ellipse(x - r * 0.24, y - r * 0.3, r * 0.6, r * 0.5, 0, 0, 7); c.fill();
  }
  c.globalAlpha = 1;

  // Isles float: a thin green table, bare rock hanging under it to a ragged point, a thread of water, and their shadow on the land below.
  ISLES_.forEach((q, n) => {
    const x = px(q.x), y = px(q.z), w = Math.max(15, (q.r / SIZE) * M * 1.05);
    const h = (a) => hash[(a * 71 + n * 977 + 13) & 65535];
    c.save();
    c.translate(x, y - w * 0.5);
    const under = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    under.addColorStop(0, 'rgba(18,34,36,.5)'); under.addColorStop(0.55, 'rgba(18,34,36,.3)'); under.addColorStop(1, 'rgba(18,34,36,0)');
    c.save(); c.translate(w * 0.3, w * 1.75); c.scale(w * 1.15, w * 0.42); c.fillStyle = under; c.fillRect(-1, -1, 2, 2); c.restore();
    // Rock: long teeth of stone, longest in the middle.
    const teeth = 7;
    const edge = [];
    for (let a = 0; a <= teeth * 2; a++) {
      const u = a / (teeth * 2) * 2 - 1;
      const deep = Math.pow(1 - Math.abs(u) ** 1.5, 0.8) * w * 1.25;
      edge.push([u * w * 0.97, w * 0.06 + deep * (a % 2 ? 0.86 + 0.3 * h(a) : 0.5 + 0.2 * h(a))]);
    }
    const stone = c.createLinearGradient(-w, 0, w, 0);
    stone.addColorStop(0, '#b9c0ae'); stone.addColorStop(0.42, '#7c8f8e'); stone.addColorStop(1, '#3b5058');
    c.fillStyle = stone; c.strokeStyle = '#1d2f31'; c.lineWidth = 1.3; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-w, 0); for (const [a, b] of edge) c.lineTo(a, b); c.lineTo(w, 0); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(24,40,44,.5)'; c.lineWidth = 0.9;
    for (let a = 1; a < teeth * 2; a += 1) { const [ex, ey] = edge[a]; c.beginPath(); c.moveTo(ex * 1.02, w * 0.12); c.lineTo(ex * 0.96, ey * (0.55 + 0.35 * h(a + 40))); c.stroke(); }
    // Grass, seen almost from the side, with a lit near edge.
    const lawn = c.createLinearGradient(-w, 0, w, 0);
    lawn.addColorStop(0, '#d2e3a0'); lawn.addColorStop(0.5, '#8fbd7c'); lawn.addColorStop(1, '#4e8a6c');
    c.fillStyle = lawn; c.strokeStyle = '#1f3b36'; c.lineWidth = 1.3;
    c.beginPath(); c.moveTo(-w, 0); c.bezierCurveTo(-w * 0.7, -w * 0.24, w * 0.7, -w * 0.24, w, 0);
    for (let a = 12; a >= 0; a--) { const u = a / 12 * 2 - 1; c.lineTo(u * w, w * (0.1 + 0.1 * h(a + 70)) * Math.sqrt(1 - u * u * 0.98)); }
    c.closePath(); c.fill(); c.stroke();
    // Trees along the crown.
    const kinds = [['#1f4a3c', '#6aa57a'], ['#9a4a58', '#f6bcc4'], ['#1f4a3c', '#6aa57a']];
    const grove = q.grand ? 11 : 4;
    for (let a = 0; a < grove; a++) {
      const u = (a - (grove - 1) / 2) * (1.6 / grove) + (h(a + 90) - 0.5) * 0.2, s = Math.min(w, 34) * (0.17 + 0.08 * h(a + 100)), ty = -w * 0.14 * (1 - u * u);
      const [dark, bright] = kinds[(a + n) % 3];
      c.strokeStyle = '#3a2a22'; c.lineWidth = Math.max(1, s * 0.18); c.beginPath(); c.moveTo(u * w, ty + 1); c.lineTo(u * w, ty - s); c.stroke();
      c.fillStyle = dark; c.beginPath(); c.ellipse(u * w, ty - s * 1.3, s, s * 0.72, 0, 0, 7); c.fill();
      c.fillStyle = bright; c.beginPath(); c.ellipse(u * w - s * 0.22, ty - s * 1.48, s * 0.66, s * 0.42, 0, 0, 7); c.fill();
    }
    c.strokeStyle = 'rgba(240,250,246,.9)'; c.lineWidth = Math.max(1.2, w * 0.06); c.lineCap = 'round';
    c.lineWidth = Math.min(4, c.lineWidth);
    for (const [a, b] of q.grand ? [[0.42, 1.35], [-0.5, 1.1], [0.78, 0.9]] : [[0.42, 1.35]]) { c.beginPath(); c.moveTo(w * a, w * 0.08); c.quadraticCurveTo(w * (a + 0.08), w * 0.7, w * (a + 0.05), w * b); c.stroke(); }
    c.restore();
    const puff = Math.min(1, w / 62);
    cloud(x - w * 0.72, y + w * 0.28, puff, 0.94);
    cloud(x + w * 0.7, y + w * 0.62, puff * 0.84, 0.9);
    if (q.grand) { cloud(x - w * 0.2, y + w * 0.5, puff * 0.8, 0.92); cloud(x + w * 0.96, y - w * 0.3, puff * 0.7, 0.92); cloud(x - w * 1.02, y - w * 0.32, puff * 0.62, 0.9); }
  });

  // Small ink pictures of what stands there.
  const roof = (x, y, w, tiers = 1, col = '#2f5f62') => {
    c.lineJoin = 'round';
    for (let t = tiers - 1; t >= 0; t--) {
      const s = w * (1 - t * 0.2), b = y - t * w * 0.42;
      c.fillStyle = '#efe0b6'; c.strokeStyle = '#1c2a28'; c.lineWidth = 1.4;
      c.fillRect(x - s * 0.34, b - s * 0.26, s * 0.68, s * 0.26); c.strokeRect(x - s * 0.34, b - s * 0.26, s * 0.68, s * 0.26);
      c.fillStyle = '#8f2f22';
      for (const a of [-0.3, 0, 0.24]) c.fillRect(x + a * s, b - s * 0.24, s * 0.06, s * 0.24);
      c.fillStyle = col;
      c.beginPath(); c.moveTo(x - s * 0.62, b - s * 0.3); c.quadraticCurveTo(x - s * 0.24, b - s * 0.34, x - s * 0.18, b - s * 0.6); c.lineTo(x + s * 0.18, b - s * 0.6); c.quadraticCurveTo(x + s * 0.24, b - s * 0.34, x + s * 0.62, b - s * 0.3); c.quadraticCurveTo(x, b - s * 0.18, x - s * 0.62, b - s * 0.3); c.closePath(); c.fill(); c.stroke();
    }
  };
  const P = (x, z) => [px(x), px(z)];
  const put = (list, f) => { for (const [x, z, ...a] of list) f(...P(x, z), ...a); };
  put([[36, 392, 20], [84, 398, 18], [44, 446, 20], [92, 440, 17], [62, 366, 17]], roof);
  put([[-150, 62, 34, 2, '#8a5a1c'], [-190, 100, 22], [-112, 100, 22], [-150, 128, 18]], roof);
  put([[180, 1080, 22], [226, 1072, 20], [252, 1108, 24, 2], [176, 1130, 20], [232, 1146, 20]], roof);
  put([[70, -460, 20, 5, '#4a7f96']], roof);
  put([[-826, -930, 15], [-858, -944, 15], [-800, -890, 15]], roof);
  // The palace of heaven: three terraces, one behind the other, and the tower over all.
  for (const q of ISLES_) if (q.grand) {
    const x = px(q.x), w = (q.r / SIZE) * M * 1.05, y = px(q.z) - w * 0.56;
    roof(x, y - 62, 30, 5, '#c08a2a');
    for (const [k, h] of [[0.5, 40], [0.78, 24], [1.05, 8]]) {
      c.fillStyle = '#ece2c6'; c.strokeStyle = '#1c2a28'; c.lineWidth = 1.5;
      c.fillRect(x - w * k * 0.62, y - h, w * k * 1.24, 17); c.strokeRect(x - w * k * 0.62, y - h, w * k * 1.24, 17);
      c.lineWidth = 0.8;
      for (let a = -5; a <= 5; a++) { c.beginPath(); c.moveTo(x + a * w * k * 0.11, y - h + 3); c.lineTo(x + a * w * k * 0.11, y - h + 17); c.stroke(); }
      for (const s of [-1, 1]) roof(x + s * w * k * 0.52, y - h, 20, 2, '#c08a2a');
      if (h === 40) roof(x, y - h, 46, 2, '#c08a2a');
      else { c.fillStyle = '#d9c89a'; c.beginPath(); c.moveTo(x - 7, y - h); c.lineTo(x + 7, y - h); c.lineTo(x + 11, y - h + 17); c.lineTo(x - 11, y - h + 17); c.closePath(); c.fill(); c.stroke(); }
    }
  }
  // A temple on Penglai, and the monastery of the far mountains.
  for (const q of ISLES_) if (q.name === 'Penglai') roof(px(q.x), px(q.z) - (q.r / SIZE) * M * 0.62, 20, 3, '#2f6f7c');
  // Ships beside the harbour.
  put([[262, 1330, 1], [170, 1410, 0.8], [350, 1450, 0.9], [330, 2020, 0.8], [2080, 180, 0.8], [2330, -160, 0.7]], (x, y, s) => {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#6a3a24'; c.strokeStyle = '#1c2a28'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-20, 0); c.quadraticCurveTo(0, 14, 22, -3); c.lineTo(15, 9); c.quadraticCurveTo(0, 14, -14, 8); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#efe0b6'; for (const [a, h] of [[-7, 22], [7, 28]]) { c.beginPath(); c.moveTo(a, 2); c.lineTo(a, -h); c.quadraticCurveTo(a + 13, -h * 0.6, a + 9, 0); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  });
  // Swords standing in the ground, one of them a mountain.
  const blade = (x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#cfe2e0'; c.strokeStyle = '#1c2a28'; c.lineWidth = 1.6 / s; c.beginPath(); c.moveTo(-3, 0); c.lineTo(-3, -34); c.lineTo(3, -34); c.lineTo(3, 0); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#b98f45'; c.fillRect(-9, -38, 18, 4); c.strokeRect(-9, -38, 18, 4); c.fillStyle = '#54291d'; c.fillRect(-2.2, -50, 4.4, 12); c.strokeRect(-2.2, -50, 4.4, 12); c.restore(); };
  put([[-606, -339, 1.25], [-1150, 505, 0.95], [-1180, 520, 0.6], [-1122, 520, 0.62], [-1168, 484, 0.55]], blade);
  // The pillar, the tree of suns, the drum, the dragon, the volcano.
  { const [x, y] = P(40, -1176); c.fillStyle = '#9aa7a4'; c.strokeStyle = '#1c2a28'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 18, y + 12); c.lineTo(x - 13, y - 62); c.lineTo(x - 4, y - 50); c.lineTo(x + 3, y - 70); c.lineTo(x + 12, y - 54); c.lineTo(x + 18, y + 12); c.closePath(); c.fill(); c.stroke(); c.lineWidth = 1; for (const a of [-8, 0, 8]) { c.beginPath(); c.moveTo(x + a, y + 10); c.lineTo(x + a * 0.8, y - 44); c.stroke(); } cloud(x - 20, y + 14, 0.6, 0.95); cloud(x + 18, y - 22, 0.5, 0.95); }
  { const [x, y] = P(1170, 10); c.strokeStyle = '#3a2012'; c.lineCap = 'round'; for (const [a, b, w] of [[0, -40, 6], [-20, -34, 4], [20, -34, 4], [-30, -20, 3], [30, -20, 3]]) { c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + a * 0.2, y - 20, x + a, y + b); c.stroke(); } for (let q = 0; q < 10; q++) { const a = Math.PI * (1.02 + 0.96 * (q / 9)), r = 34 + (q % 2) * 8, u = x + Math.cos(a) * r, v = y - 12 + Math.sin(a) * r * 0.9; const s = c.createRadialGradient(u, v, 0, u, v, 9); s.addColorStop(0, '#fff6c8'); s.addColorStop(0.45, '#ffb43a'); s.addColorStop(1, 'rgba(255,150,40,0)'); c.fillStyle = s; c.beginPath(); c.arc(u, v, 9, 0, 7); c.fill(); } }
  { const [x, y] = P(806, -906); c.fillStyle = '#8f2f22'; c.strokeStyle = '#1c1413'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, y, 17, 9, 0, 0, 3.15); c.lineTo(x - 17, y - 13); c.ellipse(x, y - 13, 17, 7, 0, Math.PI, 0, true); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ecd9a8'; c.beginPath(); c.ellipse(x, y - 13, 17, 7, 0, 0, 7); c.fill(); c.stroke(); }
  { const [x, y] = P(968, 694); c.strokeStyle = '#1c2a28'; for (const [w, col] of [[5, '#2a2a22'], [2.8, '#f6ecd0']]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(x - 36, y + 8); c.bezierCurveTo(x - 16, y - 20, x + 8, y + 22, x + 34, y - 8); c.stroke(); for (let q = 0; q < 7; q++) { const u = x - 24 + q * 8, v = y - 4 + Math.sin(q * 0.9) * 5; c.beginPath(); c.arc(u, v + 3, 8, Math.PI * 1.05, Math.PI * 1.7); c.stroke(); } } }

  // The giants of the Elderwood: straight trunks, and crowns like clouds, far above the other trees.
  for (const q of [...g.world.wilds.giants].sort((a, b) => a.z - b.z)) {
    const x = px(q.x), y = px(q.z), s = q.k * (q.k > 7.4 ? 1.15 : 0.8);
    c.strokeStyle = '#1f2a1c'; c.lineWidth = 1.3;
    c.fillStyle = '#6b4a30'; c.beginPath(); c.moveTo(x - s * 0.44, y + 2); c.quadraticCurveTo(x - s * 0.18, y - s, x - s * 0.16, y - s * 2.5); c.lineTo(x + s * 0.16, y - s * 2.5); c.quadraticCurveTo(x + s * 0.18, y - s, x + s * 0.44, y + 2); c.closePath(); c.fill(); c.stroke();
    for (const [a, b, r, col] of [[-0.95, -2.5, 0.85, '#2f5636'], [0.95, -2.6, 0.85, '#2f5636'], [0, -3.1, 1.15, '#3c6b41'], [-0.5, -3.0, 0.6, '#8fbd66'], [0.35, -3.45, 0.55, '#a4cc78'], [0.95, -2.85, 0.4, '#8fbd66']]) { c.fillStyle = col; c.beginPath(); c.ellipse(x + a * s, y + b * s, r * s, r * s * 0.66, 0, 0, 7); c.fill(); if (r > 0.8) c.stroke(); }
  }
  // The wave that froze as it stood.
  {
    const [x, y] = P(-1690, -1480); c.lineJoin = 'round';
    for (const back of [true, false]) {
      c.fillStyle = back ? '#8cc3dc' : '#c9ecf7'; c.strokeStyle = '#1f4a5e'; c.lineWidth = 1.5; c.beginPath();
      const n = 15;
      for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI + (back ? Math.PI : 0), r = 27; const [ox, oy] = [Math.cos(a), Math.sin(a) * 0.42]; if (!i) c.moveTo(x + ox * r, y + oy * r); const tall = i % 2 ? 27 + 9 * ((i * 7) % 3) : 13; c.lineTo(x + ox * (r + (i % 2 ? 9 : 3)), y + oy * (r + 4) - tall); }
      for (let i = n; i >= 0; i--) { const a = (i / n) * Math.PI + (back ? Math.PI : 0); c.lineTo(x + Math.cos(a) * 27, y + Math.sin(a) * 0.42 * 27); }
      c.closePath(); c.fill(); c.stroke();
      if (back) { c.fillStyle = '#e9fbff'; c.beginPath(); c.moveTo(x - 4, y + 3); c.lineTo(x, y - 14); c.lineTo(x + 4, y + 3); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y - 17, 3.4, 0, 7); c.fill(); c.stroke(); }
    }
  }
  // Halls pinned to a cliff, one above the other, with the stair between them.
  {
    const [x, y] = P(1720, 1404); c.strokeStyle = '#6a3a24'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 30, y + 26); c.lineTo(x + 14, y + 6); c.lineTo(x - 16, y - 12); c.lineTo(x + 16, y - 32); c.stroke();
    roof(x + 14, y + 6, 17, 1, '#8a5a1c'); roof(x - 16, y - 12, 17, 1, '#8a5a1c'); roof(x + 16, y - 32, 15, 2, '#8a5a1c');
  }
  // The Dragon King's court lies under the water, and is painted as one sees it: paler, with fish going round above.
  {
    const [x, y] = P(2196, -70); c.save(); c.globalAlpha = 0.62;
    roof(x, y + 6, 40, 2, '#2c8f96'); roof(x - 30, y + 14, 18, 1, '#2c8f96'); roof(x + 30, y + 14, 18, 1, '#2c8f96');
    c.globalAlpha = 0.9; c.strokeStyle = '#eefaf4'; c.lineWidth = 1.6; for (let i = 0; i < 11; i++) { const a = i * 0.571, X = x + Math.cos(a) * 46, Y = y - 6 + Math.sin(a) * 25; c.beginPath(); c.moveTo(X - Math.sin(a) * 4, Y + Math.cos(a) * 2.4); c.lineTo(X + Math.sin(a) * 4, Y - Math.cos(a) * 2.4); c.stroke(); }
    c.restore();
  }
  // Where the ground breathes, and where it is warm: plumes over pale rings.
  put([[422, -168, 1], [404, -150, 0.7], [440, -190, 0.6]], (x, y, s) => {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#f0e2bd'; c.strokeStyle = '#3b5a58'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, 0, 13, 5, 0, 0, 7); c.fill(); c.stroke();
    // A thin jet, water falling back from its head, and loose steam blown to one side.
    c.lineCap = 'round'; c.strokeStyle = 'rgba(59,90,88,.8)'; c.lineWidth = 5; const jet = () => { c.beginPath(); c.moveTo(0, -1); c.lineTo(0, -33); for (const [a, h] of [[-9, 12], [9, 12], [-5, 20], [5, 20]]) { c.moveTo(0, -33); c.quadraticCurveTo(a * 0.8, -38, a, -h); } c.stroke(); }; jet(); c.strokeStyle = '#f6fdfb'; c.lineWidth = 2.6; jet();
    c.fillStyle = 'rgba(248,253,252,.9)'; for (const [px, py, r] of [[4, -39, 4.5], [11, -44, 5.5], [20, -47, 4.5], [28, -52, 3]]) { c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); } c.restore();
  });
  put([[68, -592, 0.8]], (x, y, s) => {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#7fd0cf'; c.strokeStyle = '#2b4c4c'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, 0, 15, 6, 0, 0, 7); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(250,254,252,.95)'; c.lineWidth = 2.6; c.lineCap = 'round'; for (const a of [-7, 0, 7]) { c.beginPath(); c.moveTo(a, -4); c.bezierCurveTo(a - 6, -12, a + 6, -18, a, -27); c.stroke(); } c.restore();
  });

  // The weave of the silk over everything, and the corners darkened by handling.
  const weave = await createImageBitmap(await (await fetch(WEAVE)).blob());
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = 0.5;
  c.fillStyle = c.createPattern(weave, 'repeat');
  c.fillRect(0, 0, M, M);
  c.globalAlpha = 1;
  const v = c.createRadialGradient(M / 2, M / 2, M * 0.46, M / 2, M / 2, M * 0.74);
  c.globalCompositeOperation = 'multiply';
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(1, 'rgba(176,142,88,1)');
  c.fillStyle = v;
  c.fillRect(0, 0, M, M);
  return cv.toDataURL('image/webp', 0.86);
};

const dist = process.argv[2] ?? 'dist';
const t = await launch(dist, { viewport: { width: 640, height: 360 } });
await t.page.goto(`${ORIGIN}/?debug`);
await t.page.waitForSelector('.title', { timeout: 90000 });
const { readFile } = await import('node:fs/promises');
const weave = `data:image/webp;base64,${(await readFile('src/assets/ui/weave.webp')).toString('base64')}`;
const { ISLES, SIZE } = await import('../src/world/layout.ts');
const url = await t.page.evaluate(`(async () => { window.requestAnimationFrame = () => 0; const WEAVE = ${JSON.stringify(weave)}; const SIZE_ = ${SIZE}; const ISLES_ = ${JSON.stringify(ISLES)}; return (${PAINTER.toString()})(); })()`);
const data = Buffer.from(url.split(',')[1], 'base64');
await writeFile('src/assets/ui/chart.webp', data);
console.log('src/assets/ui/chart.webp', Math.round(data.length / 1024), 'KB');
await t.browser.close();
