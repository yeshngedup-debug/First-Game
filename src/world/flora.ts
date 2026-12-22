import * as THREE from 'three';
import { hash2, Rng, TAU } from '../core/math';
import type { Heightfield } from './heightfield';
import { HALF, LAKE, RIFT, SECT, SHRINES, SIZE, VILLAGE } from './layout';
import { blob, Builder, GLSL_TERRAIN, inject, leafMat, patch, propMat, U } from './materials';

type Kind = 'pine' | 'bamboo' | 'maple' | 'blossom' | 'snowpine' | 'dead' | 'rock';
const KINDS: Kind[] = ['pine', 'bamboo', 'maple', 'blossom', 'snowpine', 'dead', 'rock'];
const SOLID: Record<Kind, number> = { pine: 0.5, bamboo: 0.7, maple: 0.5, blossom: 0.5, snowpine: 0.55, dead: 0.4, rock: 1.1 };

function limb(b: Builder, pts: [number, number, number][], r0: number, r1: number, c: string, seg: number, sway = 0) {
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]);
    const d = new THREE.Vector3(...pts[i + 1]).sub(a);
    const len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    const mid = a.addScaledVector(d, 0.5);
    b.cyl(r0 + (r1 - r0) * t1, r0 + (r1 - r0) * t0, len * 1.06, seg, { c, p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], sway: (_x, y) => Math.max(0, y - 1) * sway }, true);
  }
}

function puff(n: number, seed: number, size: number, s: [number, number, number]) {
  const rng = new Rng(seed * 97 + n);
  const pos: number[] = [];
  const nor: number[] = [];
  const m = (s[0] + s[1] + s[2]) / 3;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996 + seed;
    const r = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = d.clone().multiply(new THREE.Vector3(...s)).multiplyScalar(rng.range(0.86, 1.1));
    const u = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(d).normalize();
    const v = d.clone().cross(u).addScaledVector(d, rng.range(-0.7, 0.7)).normalize();
    const q = size * m * rng.range(0.7, 1.25);
    const p = (e: number, f: number) => pos.push(c.x + (u.x * e + v.x * f) * q, c.y + (u.y * e + v.y * f) * q, c.z + (u.z * e + v.z * f) * q);
    p(-0.62, 0);
    p(0, -1);
    p(0.62, 0);
    p(-0.62, 0);
    p(0.62, 0);
    p(0, 1);
    for (let k = 0; k < 6; k++) nor.push(d.x, d.y, d.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function treeGeo(kind: Kind, far: boolean): THREE.BufferGeometry {
  const b = new Builder();
  const det = far ? 0 : 1;
  const seg = far ? 3 : 6;
  // A dark core wrapped in loose leaf cards; the cards borrow the core's round normals so light stays soft.
  const leaf = (x: number, y: number, z: number, s: [number, number, number], c: string, c2: string, seed: number, sway = 0.08) => {
    b.add(blob(det, far ? 0.2 : 0.42, seed), { c, c2, p: [x, y, z], s: far ? s : [s[0] * 0.8, s[1] * 0.76, s[2] * 0.8], sway, r: [0, seed, 0] });
    b.add(puff(far ? 9 : 84, seed, far ? 0.62 : 0.21, s), { c, c2, p: [x, y, z], sway });
  };
  if (kind === 'pine') {
    // Leaning ink-painting pine with flat cloud pads.
    limb(b, far ? [[0, -0.5, 0], [0.8, 7, 0.1]] : [[0, -0.5, 0], [0.25, 2, 0.1], [-0.1, 4, 0.2], [0.7, 6, 0], [1, 7.6, -0.1]], 0.34, 0.1, '#5c4636', seg, 0.012);
    if (!far) {
      limb(b, [[0, 4, 0.2], [-1.4, 4.9, 0.3]], 0.13, 0.06, '#5c4636', 4);
      limb(b, [[0.5, 5.4, 0], [2.1, 5.9, -0.6]], 0.12, 0.05, '#5c4636', 4);
    }
    leaf(-1.7, 5, 0.3, [1.6, 0.55, 1.35], '#2f5a40', '#6f9a56', 1);
    leaf(2.2, 6.1, -0.6, [1.7, 0.55, 1.3], '#2c553e', '#6f9a56', 2);
    leaf(0.8, 7.6, 0, [1.9, 0.75, 1.6], '#33604a', '#83aa5e', 3);
    if (!far) {
      leaf(0.3, 6.5, 1.1, [1.3, 0.42, 1.0], '#2f5a40', '#6f9a56', 4);
      leaf(0.1, 5.6, -1.2, [1.2, 0.42, 1.0], '#2c553e', '#648f50', 5);
    }
  } else if (kind === 'bamboo') {
    const n = far ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 0.25 + i * 0.16;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const ht = 7.5 + ((i * 37) % 5) * 0.8;
      const lean = 0.5 + (i % 3) * 0.25;
      const tx = x + Math.cos(a) * lean;
      const tz = z + Math.sin(a) * lean;
      limb(b, far ? [[x, -0.4, z], [tx, ht, tz]] : [[x, -0.4, z], [x * 1.1, ht * 0.5, z * 1.1], [tx, ht, tz]], 0.1, 0.045, i % 2 ? '#7da25a' : '#94b266', far ? 3 : 5, 0.03);
      const L = far ? 2 : 5;
      for (let k = 0; k < L; k++) {
        const f = far ? 0.65 + k * 0.32 : 0.46 + k * 0.135;
        const la = a + k * 2.1;
        const lx = x + (tx - x) * f + Math.cos(la) * 0.55;
        const lz = z + (tz - z) * f + Math.sin(la) * 0.55;
        if (far) b.add(puff(7, i * 5 + k, 0.8, [1.1, 0.8, 1.1]), { c: '#55843f', c2: '#a2c468', p: [lx, ht * f, lz], sway: 0.18 * f });
        else
          for (let q = 0; q < 6; q++) {
            // Narrow drooping blades fanning from each node.
            const qa = la + (q - 2.5) * 0.62;
            b.add(new THREE.ConeGeometry(0.13, 1.25, 3), { c: q % 2 ? '#5a8a44' : '#6f9c4c', c2: '#b4d078', p: [lx + Math.cos(qa) * 0.5, ht * f + 0.05 - (q % 3) * 0.13, lz + Math.sin(qa) * 0.5], r: [0, -qa, -1.95 - (q % 3) * 0.16], s: [1, 1, 0.3], sway: 0.18 * f });
          }
      }
    }
  } else if (kind === 'maple' || kind === 'blossom') {
    const [c, c2, t] = kind === 'maple' ? ['#a83a24', '#f0913e', '#4c3a30'] : ['#d98aa4', '#fce3e8', '#54403a'];
    limb(b, far ? [[0, -0.5, 0], [0.2, 4, 0]] : [[0, -0.5, 0], [0.15, 1.6, 0], [-0.1, 3, 0.2], [0.3, 4.6, 0.1]], 0.32, 0.12, t, seg, 0.012);
    if (!far) {
      limb(b, [[0, 2.7, 0.15], [-1.5, 4.1, 0.6]], 0.14, 0.06, t, 4);
      limb(b, [[0, 3, 0.1], [1.5, 4.3, -0.6]], 0.14, 0.06, t, 4);
    }
    leaf(-1.6, 4.6, 0.7, [1.6, 1.15, 1.5], c, c2, 1, 0.1);
    leaf(1.7, 4.8, -0.6, [1.7, 1.2, 1.5], c, c2, 2, 0.1);
    leaf(0.2, 6, 0, [2.0, 1.35, 1.9], c, c2, 3, 0.12);
    if (!far) {
      leaf(0.6, 4.7, 1.4, [1.3, 0.9, 1.2], c, c2, 4, 0.1);
      leaf(-0.6, 5, -1.4, [1.4, 1.0, 1.2], c, c2, 5, 0.1);
    }
  } else if (kind === 'snowpine') {
    limb(b, [[0, -0.5, 0], [0, 3, 0]], 0.3, 0.2, '#4a3e3a', seg);
    const L = far ? 2 : 4;
    for (let i = 0; i < L; i++) {
      const f = i / (L - 1);
      b.add(new THREE.ConeGeometry(2.4 - f * 1.5, far ? 4.2 : 2.7, far ? 5 : 8, 1), { c: '#3c6660', c2: '#f2f8fb', p: [0, 2.6 + f * 4.6, 0], r: [0, i, 0], sway: 0.05 + f * 0.05 });
    }
  } else if (kind === 'dead') {
    limb(b, [[0, -0.5, 0], [0.3, 2, 0.1], [-0.2, 3.8, 0]], 0.28, 0.07, '#2c2426', seg);
    limb(b, [[0.2, 2, 0.1], [1.4, 3.6, 0.4]], 0.12, 0.03, '#2c2426', 4);
    limb(b, [[0, 2.7, 0], [-1.3, 4.1, -0.5]], 0.1, 0.03, '#2c2426', 4);
    b.ball(0.13, 0, { c: '#ff7a30', kind: 5, p: [0.25, 1.7, 0.24] });
  } else {
    b.add(blob(det, 0.55, 3, true), { c: '#6f6f66', c2: '#a9a894', p: [0, 0.35, 0], s: [1.3, 0.95, 1.1] });
    if (!far) b.add(blob(det, 0.5, 8, true), { c: '#6a6a62', c2: '#a3a58e', p: [1.1, 0.1, 0.5], s: [0.6, 0.5, 0.7] });
  }
  return b.build();
}

export interface Tree {
  i: number;
  x: number;
  y: number;
  z: number;
  s: number;
  kind: number;
  r: number;
}
const TC = 64;
const TN = SIZE / TC;

export class Flora {
  group = new THREE.Group();
  trees: Tree[] = [];
  private cells: Tree[][] = Array.from({ length: TN * TN }, () => []);
  private mats: Float32Array;
  private near: THREE.InstancedMesh[] = [];
  private far: THREE.InstancedMesh[] = [];
  private lx = 1e9;
  private lz = 0;
  private lyaw = 9;
  nearR = 80;
  farR = 720;
  grass: THREE.Mesh;

  constructor(hf: Heightfield) {
    const rng = new Rng(977);
    const step = 9;
    for (let gz = -HALF + 40; gz < HALF - 40; gz += step)
      for (let gx = -HALF + 40; gx < HALF - 40; gx += step) {
        const x = gx + rng.range(-4.2, 4.2);
        const z = gz + rng.range(-4.2, 4.2);
        const p = rng.next();
        const s = rng.range(0.9, 1.55);
        const y = hf.at(x, z);
        if (y < 20) continue;
        const { ny } = hf.slopeAt(x, z);
        const biome = hf.biomeAt(x, z);
        if (hf.roadAt(x, z) < 6.5 || Math.hypot(x - RIFT.x, z - RIFT.z) < 48) continue;
        const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
        const sd = Math.hypot(x - SECT.x, z - SECT.z);
        if (vd < VILLAGE.r + 2 || sd < SECT.r + 3) continue;
        if (SHRINES.some((q) => Math.hypot(q.x - x, q.z - z) < 9)) continue;
        if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 90 && y < LAKE.level + 1) continue;
        // Trees gather in groves rather than spreading evenly.
        const grove = hash2(Math.floor(x / 42), Math.floor(z / 42));
        let kind: Kind | null = null;
        if (ny < 0.72) kind = p < 0.12 && ny > 0.5 && biome !== 'ember' ? (biome === 'frost' ? 'snowpine' : 'pine') : null;
        else if (y > 165) kind = p < 0.1 ? 'snowpine' : p > 0.985 ? 'rock' : null;
        else if (biome === 'bamboo') kind = p < 0.62 * (0.4 + grove) ? 'bamboo' : p > 0.98 ? 'rock' : null;
        else if (biome === 'maple') kind = p < 0.42 * (0.3 + grove) ? 'maple' : p > 0.98 ? 'rock' : null;
        else if (biome === 'karst') kind = p < 0.24 * (0.3 + grove) ? 'pine' : p > 0.97 ? 'rock' : null;
        else if (biome === 'frost') kind = p < 0.24 * (0.3 + grove) ? 'snowpine' : p > 0.975 ? 'rock' : null;
        else if (biome === 'ember') kind = p < 0.07 ? 'dead' : p > 0.95 ? 'rock' : null;
        else if (Math.min(vd - VILLAGE.r, sd - SECT.r) < 45) kind = p < 0.24 ? 'blossom' : p < 0.32 ? 'pine' : null;
        else kind = p < 0.42 * grove * grove ? (grove > 0.86 ? 'blossom' : 'pine') : p > 0.988 ? 'rock' : null;
        if (!kind) continue;
        const t: Tree = { x, y: y - 0.1, z, s: kind === 'rock' ? s * rng.range(0.6, 1.7) : s, kind: KINDS.indexOf(kind), r: SOLID[kind] * s, i: this.trees.length };
        this.trees.push(t);
        this.cells[Math.floor((z + HALF) / TC) * TN + Math.floor((x + HALF) / TC)].push(t);
      }
    this.mats = new Float32Array(this.trees.length * 16);
    const o = new THREE.Object3D();
    this.trees.forEach((t, i) => {
      o.position.set(t.x, t.y, t.z);
      o.rotation.set(0, hash2(i, 5) * TAU, 0);
      o.scale.setScalar(t.s);
      o.updateMatrix();
      o.matrix.toArray(this.mats, i * 16);
    });
    KINDS.forEach((k, i) => {
      const total = this.trees.reduce((n, t) => n + (t.kind === i ? 1 : 0), 0);
      const mk = (far: boolean, cap: number) => {
        const m = new THREE.InstancedMesh(treeGeo(k, far), k === 'rock' ? propMat : leafMat, Math.max(1, cap));
        m.frustumCulled = false;
        m.castShadow = !far;
        m.receiveShadow = !far;
        m.count = 0;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(m);
        return m;
      };
      this.near.push(mk(false, Math.min(total, 420)));
      this.far.push(mk(true, total));
    });
    this.grass = this.makeGrass(9000);
    this.group.add(this.grass);
  }

  setGrass(count: number) {
    (this.grass.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
    this.grass.visible = count > 0;
  }

  private makeGrass(max: number) {
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    const nor: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.39;
      const r = 0.05 + i * 0.05;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const w = 0.055;
      const ht = 0.62 + ((i * 7) % 4) * 0.13;
      const lx = Math.cos(a) * 0.22;
      const lz = Math.sin(a) * 0.22;
      pos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + lx, ht, z + lz);
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const off = new Float32Array(max * 4);
    const rng = new Rng(5);
    for (let i = 0; i < max * 4; i++) off[i] = rng.next();
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = max;
    const mat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'grass', (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `${GLSL_TERRAIN}\nattribute vec4 aOff; uniform sampler2D uGround,uGData; uniform vec3 uPlayer,uGrassC; uniform float uTime; varying vec3 vGC;`);
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `float GS = 84.0;
        vec2 base = (aOff.xy - 0.5) * GS;
        vec2 w = base + floor((uGrassC.xz - base) / GS + 0.5) * GS;
        vec2 guv = (w + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)};
        vec4 gi = texture2D(uGData, guv);
        float ed = length(w - uGrassC.xz) / (GS * 0.5);
        float keep = step(aOff.w * 0.85 + 0.12, gi.b) * smoothstep(1.0, 0.72, ed);
        float sc = keep * (0.65 + 0.75 * aOff.w) * (0.22 + 0.78 * smoothstep(1.6, 6.0, length(w - cameraPosition.xz)));
        float ca = cos(aOff.z * 6.283), sa = sin(aOff.z * 6.283);
        vec3 q = position * vec3(1.35, 1.0, 1.35) * sc;
        q.xz = mat2(ca, -sa, sa, ca) * q.xz;
        float tip = position.y;
        float wv = sin(uTime * 1.7 + w.x * 0.22 + w.y * 0.17) + 0.5 * sin(uTime * 3.1 + w.x * 0.7);
        q.x += wv * 0.13 * tip * sc; q.z += wv * 0.07 * tip * sc;
        vec2 away = w - uPlayer.xz; float pd = length(away);
        q.xz += away / max(pd, 0.1) * smoothstep(1.3, 0.2, pd) * tip * 0.6 * step(abs(uPlayer.y - terrainH(w)), 1.5);
        transformed = vec3(w.x, terrainH(w) - 0.03, w.y) + q;
        vec3 gcol = texture2D(uGround, guv).rgb;
        vec3 fl = aOff.z < 0.33 ? vec3(0.95,0.85,0.9) : aOff.z < 0.66 ? vec3(0.95,0.7,0.2) : vec3(0.5,0.55,0.9);
        float isF = step(0.972, aOff.w) * smoothstep(0.2, 0.5, tip);
        vGC = mix(gcol * mix(0.7, 1.55, tip) * vec3(0.96, 1.03, 0.92), fl * 1.5, isF);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'varying vec3 vGC;');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'diffuseColor.rgb = vGC;');
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize((viewMatrix * vec4(0.0,1.0,0.0,0.0)).xyz);');
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.receiveShadow = true;
    return m;
  }

  /** Refill the instance buffers around the camera when it has moved or turned enough. */
  update(cam: THREE.Vector3, yaw: number, halfFov: number, focus: THREE.Vector3) {
    U.uGrassC.value.set(focus.x + Math.sin(yaw) * 24, 0, focus.z + Math.cos(yaw) * 24);
    const turn = Math.abs(Math.atan2(Math.sin(yaw - this.lyaw), Math.cos(yaw - this.lyaw)));
    if (Math.hypot(cam.x - this.lx, cam.z - this.lz) < 7 && turn < 0.16) return;
    this.lx = cam.x;
    this.lz = cam.z;
    this.lyaw = yaw;
    const { mats } = this;
    const nc = KINDS.map(() => 0);
    const fc = KINDS.map(() => 0);
    const cosLim = Math.cos(Math.min(Math.PI, halfFov + 0.24));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    for (let cj = 0; cj < TN; cj++)
      for (let ci = 0; ci < TN; ci++) {
        const cell = this.cells[cj * TN + ci];
        if (!cell.length) continue;
        const dx = ci * TC - HALF + 32 - cam.x;
        const dz = cj * TC - HALF + 32 - cam.z;
        const d = Math.hypot(dx, dz);
        if (d > this.farR + 45) continue;
        if (d > 110 && (dx * fx + dz * fz) / d < cosLim - 45 / d) continue;
        for (const t of cell) {
          const td = Math.hypot(t.x - cam.x, t.z - cam.z);
          if (td > this.farR) continue;
          // Thin out the horizon.
          const i = t.i;
          if (td > 380 && i % 2) continue;
          const isNear = td < this.nearR && nc[t.kind] < this.near[t.kind].instanceMatrix.count;
          const m = isNear ? this.near[t.kind] : this.far[t.kind];
          const cnt = isNear ? nc : fc;
          const out = m.instanceMatrix.array as Float32Array;
          const o = cnt[t.kind]++ * 16;
          for (let q = 0, s = i * 16; q < 16; q++) out[o + q] = mats[s + q];
        }
      }
    const flush = (m: THREE.InstancedMesh, n: number) => {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, n * 16);
      m.instanceMatrix.needsUpdate = true;
    };
    KINDS.forEach((_, i) => {
      flush(this.near[i], nc[i]);
      flush(this.far[i], fc[i]);
    });
  }
  invalidate() {
    this.lx = 1e9;
  }

  /** Push a circle out of nearby trunks. */
  collide(p: THREE.Vector3, r: number) {
    const ci = Math.floor((p.x + HALF) / TC);
    const cj = Math.floor((p.z + HALF) / TC);
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= TN || j >= TN) continue;
        for (const t of this.cells[j * TN + i]) {
          const dx = p.x - t.x;
          const dz = p.z - t.z;
          const R = r + t.r;
          const d2 = dx * dx + dz * dz;
          if (d2 > R * R || d2 < 1e-6 || p.y > t.y + (KINDS[t.kind] === 'rock' ? 1.2 * t.s : 4)) continue;
          const d = Math.sqrt(d2);
          p.x = t.x + (dx / d) * R;
          p.z = t.z + (dz / d) * R;
        }
      }
  }
}
