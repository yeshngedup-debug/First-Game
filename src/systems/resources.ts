import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd, Rng, TAU } from '../core/math';
import { ITEMS } from '../data/content';
import type { Game } from '../game';
import { HALF, ISLES, LAKE, offSlope, onSlope, PILLAR, poolsWide, RIMLAND, SECT, SLOPE, TOWN, VILLAGE, WATERS, zone } from '../world/layout';
import { courtAt, SUNKEN } from '../world/heightfield';
import { SUN_TREE } from '../world/places';
import { isleUnder, PALACE, turfAt } from '../world/isles';
import { blob, boulder, Builder, crystal, leafMat, propMat } from '../world/materials';

const A = new THREE.Vector3();
const O = new THREE.Object3D();

interface Orb {
  p: THREE.Vector3;
  v: THREE.Vector3;
  t: number;
  id: string;
  n: number;
}
/** Spoils burst out of a fallen beast, then stream to the player. */
export class Loot {
  private orbs: Orb[] = [];
  private mesh: THREE.InstancedMesh;
  private pickup = 0;
  constructor(private g: Game) {
    const geo = new Builder().add(new THREE.OctahedronGeometry(0.16, 0), { c: '#ffffff', kind: 5, s: [1, 1.35, 1] }).build();
    this.mesh = new THREE.InstancedMesh(geo, propMat, 90);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, new THREE.Color());
    g.scene.add(this.mesh);
  }
  drop(at: THREE.Vector3, id: string, n: number) {
    const k = id === 'qi' ? 5 : Math.min(3, Math.ceil(n));
    for (let i = 0; i < k; i++) {
      // Split whole items so the total is exact.
      const part = id === 'qi' ? n / k : Math.floor(n / k) + (i < Math.floor(n) % k ? 1 : 0);
      if (this.orbs.length >= 90) this.collect({ id, n: part } as Orb);
      else {
        const a = rnd.range(0, TAU);
        this.orbs.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * rnd.range(1.5, 4), rnd.range(4, 7), Math.sin(a) * rnd.range(1.5, 4)), t: rnd.range(-0.15, 0.1), id, n: part });
      }
    }
  }
  private collect(o: Orb) {
    if (o.id === 'qi') this.g.state.gainQi(o.n);
    else this.g.state.add(o.id, o.n);
  }
  update(dt: number) {
    const p = this.g.player;
    this.pickup -= dt;
    const c = new THREE.Color();
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt;
      A.copy(p.pos).setY(p.pos.y + 1);
      if (o.t < 0.7) {
        o.v.y -= 15 * dt;
        o.p.addScaledVector(o.v, dt);
        const h = this.g.world.ground(o.p.x, o.p.z, o.p.y + 1) + 0.25;
        if (o.p.y < h) {
          o.p.y = h;
          o.v.set(o.v.x * 0.5, Math.abs(o.v.y) * 0.4, o.v.z * 0.5);
        }
      } else {
        const d = A.distanceTo(o.p);
        o.p.lerp(A, Math.min(1, (dt * (9 + (o.t - 0.7) * 34)) / Math.max(d, 0.4)));
        if (d < 0.7 || o.t > 5) {
          this.collect(o);
          this.orbs.splice(i, 1);
          if (this.pickup <= 0) {
            this.g.audio.play('pickup');
            this.pickup = 0.07;
          }
          this.g.vfx.burst(A, o.id === 'qi' ? '#a9f5df' : ITEMS[o.id].color, { n: 3, speed: 2, size: 0.22, life: 0.3 });
        }
      }
    }
    this.mesh.count = this.orbs.length;
    this.orbs.forEach((o, i) => {
      O.position.copy(o.p);
      O.rotation.set(0, o.t * 5, 0);
      O.scale.setScalar(o.id === 'qi' ? 0.72 : 1.25);
      O.updateMatrix();
      this.mesh.setMatrixAt(i, O.matrix);
      this.mesh.setColorAt(i, c.set(o.id === 'qi' ? '#7ff0d0' : ITEMS[o.id].color));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

type NodeKind = 'herb' | 'bamboo' | 'ore' | 'lotus' | 'skyjade' | 'peach' | 'soullily' | 'chest';
export interface Node {
  kind: NodeKind;
  x: number;
  y: number;
  z: number;
  back: number;
  id: number;
  idx: number;
  /** A sect stands on this spot now. */
  under?: boolean;
}
const LABEL: Record<NodeKind, string> = { herb: 'Gather herb', bamboo: 'Cut bamboo', ore: 'Mine ore', lotus: 'Pick lotus', skyjade: 'Take sky jade', peach: 'Pick a peach', soullily: 'Pick the white lily', chest: 'Open chest' };

function nodeGeo(k: NodeKind) {
  const b = new Builder();
  if (k === 'herb') {
    // A rosette of broad leaves, a taller inner whorl, and a spike of glowing blossom.
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const inner = i > 6;
      const L = inner ? 0.62 : 0.5;
      const t = inner ? 0.38 : 1.05;
      b.add(new THREE.ConeGeometry(0.075, L, 4).translate(0, L / 2, 0), { c: '#1f6a40', c2: inner ? '#b8f094' : '#7fd07a', p: [Math.cos(a) * 0.04, 0.02, Math.sin(a) * 0.04], r: [Math.sin(a) * t, -a, -Math.cos(a) * t], s: [1, 1, 1], sway: 0.02 });
    }
    b.cyl(0.012, 0.02, 0.72, 5, { c: '#58a860', p: [0, 0.38, 0], sway: 0.02 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const y = 0.5 + i * 0.04;
      const r = 0.1 - i * 0.008;
      b.add(new THREE.OctahedronGeometry(0.05 - i * 0.002, 0), { c: '#ff9cc8', c2: '#fff0f8', kind: 5, p: [Math.cos(a) * r, y, Math.sin(a) * r], s: [1, 1.3, 1], sway: 0.03 });
    }
  } else if (k === 'bamboo') {
    for (let i = 0; i < 3; i++) for (let s = 0; s < 4 + (i % 2); s++) {
      const x = (i - 1) * 0.24;
      const z = (i % 2) * 0.2;
      b.cyl(0.075, 0.085, 0.5, 9, { c: '#2f5a4a', c2: '#6fae8a', p: [x, 0.28 + s * 0.55, z] }).add(new THREE.TorusGeometry(0.083, 0.014, 4, 9), { c: '#c9f0d0', p: [x, 0.54 + s * 0.55, z], r: [Math.PI / 2, 0, 0] });
      if (s > 1) for (let k = 0; k < 4; k++) {
        const a = k * 1.4 + s * 2 + i;
        b.add(new THREE.ConeGeometry(0.045, 0.42, 3).translate(0, 0.21, 0), { c: '#2f7a5a', c2: '#a8ecc0', p: [x, 0.54 + s * 0.55, z], r: [Math.sin(a) * 1.35, -a, -Math.cos(a) * 1.35] });
      }
    }
    for (let i = 0; i < 3; i++) b.ball(0.05, 0, { c: '#8ff0c0', kind: 5, p: [(i - 1) * 0.24, 2.28, (i % 2) * 0.2] });
  } else if (k === 'ore') {
    // Dark host rock split open around shards of spirit ore.
    b.add(boulder(2, 4), { c: '#5a5e6a', c2: '#8a90a0', kind: 6.3, p: [0, 0.24, 0], s: [0.72, 0.46, 0.64] }).add(boulder(1, 9), { c: '#5a5e6a', c2: '#8a90a0', kind: 6.3, p: [0.62, 0.1, 0.35], s: 0.3 }).add(boulder(1, 6), { c: '#5a5e6a', c2: '#8a90a0', kind: 6.3, p: [-0.55, 0.08, 0.45], s: 0.24 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.26;
      const h = i ? 0.3 + ((i * 7) % 4) * 0.06 : 0.56;
      const r = i ? 0.4 : 0.05;
      b.add(crystal(i + 1), { c: '#141c78', c2: '#7f96ff', kind: 5, p: [Math.cos(a) * r, i ? 0.5 : 0.74, Math.sin(a) * r * 0.9], s: [h * 0.34, h, h * 0.34], r: [Math.sin(a) * (i ? 0.7 : 0.1), i, -Math.cos(a) * (i ? 0.7 : 0.1)] });
    }
  } else if (k === 'lotus') {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + r * 0.4;
      b.add(new THREE.OctahedronGeometry(0.2, 0), { c: '#e88ab8', c2: '#fff0f6', p: [Math.cos(a) * (0.28 - r * 0.08), 0.15 + r * 0.07, Math.sin(a) * (0.28 - r * 0.08)], s: [0.5, 1.15, 0.26], r: [Math.sin(a) * (0.75 - r * 0.28), -a + Math.PI / 2, -Math.cos(a) * (0.75 - r * 0.28)] });
    }
    b.ball(0.08, 0, { c: '#ffe07a', kind: 5, p: [0, 0.32, 0] });
    for (let i = 0; i < 3; i++) b.cyl(0.4, 0.4, 0.02, 9, { c: '#3f8a58', c2: '#6fb070', p: [Math.cos(i * 2.1) * 0.6, 0.04, Math.sin(i * 2.1) * 0.6] });
  } else if (k === 'peach') {
    // A crooked little tree, no taller than a man, bowed under three fruit that shine.
    const wood = { c: '#4a332c', c2: '#7a5a4c' };
    for (const [x, y, z, h, rx, rz] of [[0, 0.35, 0, 0.8, 0.1, 0.18], [-0.06, 0.92, 0.05, 0.62, -0.2, -0.42], [0.16, 0.98, -0.06, 0.6, 0.3, -0.7], [-0.2, 1.2, 0.1, 0.5, 0.5, 0.8]]) b.cyl(0.035, 0.065, h, 6, { ...wood, p: [x, y, z], r: [rx, 0, rz] });
    for (const [x, y, z, s] of [[-0.42, 1.42, 0.16, 0.34], [0.5, 1.28, -0.16, 0.36], [0.06, 1.6, -0.04, 0.42], [0.02, 1.3, 0.34, 0.26]]) b.add(blob(1, 0.5, x * 9), { c: '#e88aa6', c2: '#fff0f2', kind: 4, p: [x, y, z], s: [s, s * 0.62, s], sway: 0.02 });
    for (const [x, y, z] of [[-0.34, 1.12, 0.3], [0.42, 0.98, 0.1], [0.1, 1.2, -0.34]]) b.ball(0.12, 1, { c: '#ff8a5a', c2: '#ffe0c0', kind: 5, p: [x, y, z], s: [1, 1.08, 1] }).add(new THREE.ConeGeometry(0.05, 0.16, 4), { c: '#5f9a44', c2: '#b4dc78', p: [x + 0.05, y + 0.15, z], r: [0, 0, -0.9] });
  } else if (k === 'soullily') {
    // Paler than anything round it, and lit from inside.
    for (let i = 0; i < 9; i++) {
      const q = (i / 9) * TAU;
      b.add(new THREE.ConeGeometry(0.035, 0.36, 4).translate(0, 0.18, 0), { c: '#9fc8ff', c2: '#ffffff', kind: 5, p: [Math.cos(q) * 0.03, 0.72, Math.sin(q) * 0.03], r: [Math.sin(q) * 1.05, -q, -Math.cos(q) * 1.05], s: [1, 1, 0.5], sway: 0.03 });
      b.add(new THREE.ConeGeometry(0.008, 0.42, 3).translate(0, 0.21, 0), { c: '#d6e6ff', kind: 5, p: [0, 0.72, 0], r: [Math.sin(q + 0.3) * 0.55, -q, -Math.cos(q + 0.3) * 0.55], sway: 0.03 });
    }
    b.cyl(0.014, 0.022, 0.72, 5, { c: '#5a7a72', c2: '#a8c8c4', p: [0, 0.36, 0], sway: 0.02 }).ball(0.05, 0, { c: '#ffffff', kind: 5, p: [0, 0.74, 0] });
  } else if (k === 'skyjade') {
    for (let i = 0; i < 5; i++) b.add(new THREE.OctahedronGeometry(0.3, 0), { c: '#7ff0d8', c2: '#f0fffb', kind: 5, p: [Math.cos(i * 2.4) * 0.25 * (i ? 1 : 0), 0.5 - (i ? 0.2 : 0), Math.sin(i * 2.4) * 0.25 * (i ? 1 : 0)], s: [0.6, i ? 1 : 1.9, 0.6], r: [Math.sin(i) * 0.4, i, Math.cos(i) * 0.4] });
  } else {
    const gold = { c: '#a87c3e', c2: '#ecc46a', kind: 11 };
    b.box(1, 0.48, 0.66, { c: '#8f4a34', kind: 9.5, grain: 0, p: [0, 0.3, 0] }).cyl(0.34, 0.34, 1, 18, { c: '#8f4a34', kind: 9, p: [0, 0.54, 0], r: [0, 0, Math.PI / 2], s: [1, 1, 0.98] });
    b.box(1.06, 0.07, 0.72, { ...gold, p: [0, 0.54, 0] }).box(1.06, 0.07, 0.72, { ...gold, p: [0, 0.08, 0] });
    for (const x of [-0.46, 0, 0.46]) {
      b.box(0.09, 0.5, 0.7, { ...gold, p: [x, 0.3, 0] }).add(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2), { ...gold, p: [x, 0.54, 0], r: [0, 0, 0] });
      for (let k = 1; k < 6; k++) b.ball(0.024, 0, { c: '#ffe6a8', p: [x, 0.54 + Math.sin((k * Math.PI) / 6) * 0.362, Math.cos((k * Math.PI) / 6) * 0.362] });
      for (const e of [-1, 1]) b.ball(0.024, 0, { c: '#ffe6a8', p: [x, 0.2, e * 0.355] }).ball(0.024, 0, { c: '#ffe6a8', p: [x, 0.42, e * 0.355] });
    }
    // Clouded lock plate around a jade eye, ring handles, claw feet.
    b.cyl(0.15, 0.15, 0.04, 14, { ...gold, p: [0, 0.52, 0.375], r: [Math.PI / 2, 0, 0] }).ball(0.075, 1, { c: '#3fd0b0', c2: '#c9fff0', kind: 5, p: [0, 0.52, 0.39], s: [1, 1, 0.6] }).box(0.05, 0.16, 0.05, { ...gold, p: [0, 0.38, 0.37] });
    for (const q of [-1, 1]) {
      b.add(new THREE.TorusGeometry(0.09, 0.018, 5, 12), { ...gold, p: [q * 0.545, 0.36, 0], r: [0, Math.PI / 2, 0] });
      for (const e of [-1, 1]) b.ball(0.08, 0, { ...gold, p: [q * 0.46, 0.04, e * 0.31], s: [1, 0.8, 1.2] });
    }
  }
  return b.build();
}

/** Things to gather: herbs, ore, bamboo, lotus, sky jade and one-time chests. */
export class Nodes {
  list: Node[] = [];
  private meshes = new Map<NodeKind, THREE.InstancedMesh>();
  private scan = 0;

  constructor(private g: Game) {
    const rng = new Rng(1717);
    const hf = g.world.hf;
    const add = (kind: NodeKind, x: number, y: number, z: number) => this.list.push({ kind, x, y, z, back: 0, id: this.list.length, idx: 0 });
    const scatter = (kind: NodeKind, n: number, ok: (x: number, z: number, b: string) => boolean, slope = 0.85) => {
      let made = 0;
      for (let i = 0; i < 26000 && made < n; i++) {
        const x = rng.range(-HALF + 100, HALF - 100);
        const z = rng.range(-HALF + 100, HALF - 100);
        const y = hf.at(x, z);
        if (y < (hf.poolAt(x, z)?.level ?? LAKE.level) + 0.6 || hf.slopeAt(x, z).ny < slope || hf.roadAt(x, z) < 4) continue;
        if (Math.hypot(x - SECT.x, z - SECT.z) < 74 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 46 || Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r) continue;
        const b = hf.biomeAt(x, z);
        if (b === 'jade') {
          const [p, s] = onSlope(x, z);
          if (Math.abs(p) < SLOPE.half + 12 && Math.abs(s) < poolsWide(p) + 5) continue;
        }
        if (!ok(x, z, b)) continue;
        add(kind, x, y, z);
        made++;
      }
    };
    scatter('herb', 34, (x, z) => Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 240);
    const inner = (x: number, z: number) => Math.hypot(x, z) < 1500;
    const BARE = ['ember', 'frost', 'heaven', 'sand', 'ghost', 'blade', 'abyss', 'roof', 'aurora', 'sea'];
    scatter('herb', 230, (x, z, b) => inner(x, z) && !BARE.includes(b));
    scatter('herb', 260, (x, z, b) => !inner(x, z) && !BARE.includes(b));
    scatter('bamboo', 46, (_x, _z, b) => b === 'bamboo');
    scatter('ore', 14, (x, z) => Math.hypot(x - SECT.x, z - SECT.z) < 210, 0.7);
    scatter('ore', 80, (_x, _z, b) => ['maple', 'karst', 'frost', 'ember'].includes(b), 0.7);
    scatter('ore', 90, (_x, _z, b) => ['heaven', 'sand', 'blade', 'marsh', 'jade'].includes(b), 0.7);
    scatter('ore', 110, (_x, _z, b) => ['abyss', 'roof', 'aurora', 'azure', 'gorge'].includes(b), 0.7);
    scatter('soullily', 15, (_x, _z, b) => b === 'ghost');
    for (let i = 0, made = 0; i < 400 && made < 26; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(30, LAKE.r - 10);
      const x = LAKE.x + Math.cos(a) * r;
      const z = LAKE.z + Math.sin(a) * r;
      if (hf.at(x, z) > LAKE.level - 0.7 || Math.hypot(x + 300, z - 470) < 9) continue;
      add('lotus', x, LAKE.level, z);
      made++;
    }
    // Smaller waters grow a few of their own.
    for (const [id, n] of [['heron', 5], ['reed', 5], ['moon', 5], ['spring', 3]] as const) {
      const q = WATERS.find((w) => w.id === id)!;
      for (let i = 0, made = 0; i < 300 && made < n; i++) {
        const a = rng.range(0, TAU);
        const r = q.r * Math.sqrt(rng.next());
        const [x, z] = [q.x + Math.cos(a) * r, q.z + Math.sin(a) * r];
        if (hf.depthAt(x, z) < 0.8 || this.list.some((k) => k.kind === 'lotus' && Math.hypot(k.x - x, k.z - z) < 5)) continue;
        add('lotus', x, q.level, z);
        made++;
      }
    }
    // Immortal peaches lean over the pools, and stand among the fields of the hidden valley.
    for (let i = 0; i < 9; i++) {
      const p = -78 + i * 19;
      const [x, z] = offSlope(p, (i % 2 ? 1 : -1) * (poolsWide(p) + 9));
      add('peach', x, hf.at(x, z), z);
    }
    const v = zone('peach');
    for (let i = 0, made = 0; i < 400 && made < 9; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(20, 100);
      const [x, z] = [v.x + Math.cos(a) * r, v.z + Math.sin(a) * r];
      if (hf.depthAt(x, z) > 0 || hf.slopeAt(x, z).ny < 0.9 || hf.roadAt(x, z) < 5 || this.list.some((k) => k.kind === 'peach' && Math.hypot(k.x - x, k.z - z) < 18)) continue;
      add('peach', x, hf.at(x, z), z);
      made++;
    }
    ISLES.forEach((q, i) => {
      if (q.grand) return;
      for (let k = 0; k < (q.main ? 5 : 3); k++) {
        const a = k * 1.9 + i * 0.7;
        const r = q.r * (0.3 + 0.13 * k);
        const x = q.x + Math.cos(a) * r;
        const z = q.z + Math.sin(a) * r;
        add(k === 0 ? 'chest' : k === 1 ? 'skyjade' : k === 2 && i % 2 ? 'skyjade' : 'lotus', x, turfAt(q, x, z), z);
      }
    });
    // In the palace of heaven: behind the throne, under the eaves of the side halls, by the tower and out on the hill.
    for (const [kind, x, y, z] of [
      ['chest', 0, 49.85, -13.2], ['chest', -78, 43.4, 34], ['chest', 78, 43.4, 34], ['chest', -40, 72.05, -122], ['chest', 40, 72.05, -122], ['chest', 0, 72.05, -124], ['chest', -52, 18.05, 72], ['chest', 52, 18.05, 72],
      ['skyjade', -140, NaN, -96], ['skyjade', 142, NaN, -92], ['skyjade', -96, NaN, -158], ['skyjade', 98, NaN, -154], ['skyjade', 12, NaN, -182], ['skyjade', -146, NaN, 20], ['skyjade', 150, NaN, 24],
      ['lotus', -112, NaN, 72], ['lotus', -138, NaN, 78], ['lotus', 116, NaN, 74], ['lotus', 140, NaN, 76], ['lotus', -96, NaN, 128], ['lotus', 98, NaN, 126], ['chest', -84, NaN, -170], ['chest', 118, NaN, -136], ['chest', -118, NaN, 118],
    ] as [NodeKind, number, number, number][]) {
      const [wx, wz] = [PALACE.x + x, PALACE.z + z];
      if (y === y || isleUnder(wx, 900, wz, 999)) add(kind, wx, y === y ? PALACE.top + y : turfAt(PALACE, wx, wz), wz);
    }
    // Chests wait on pillar tops, mountain shelves and forest clearings.
    let tops = 0;
    for (let i = 0; i < 60000 && tops < 60; i++) {
      // The heartland first, then the ranges beyond it.
      const far = tops < 22 ? 1250 : HALF - 260;
      const x = rng.range(-far, far);
      const z = rng.range(-far, far);
      const y = hf.at(x, z);
      if (y < 105 || hf.slopeAt(x, z).ny < 0.86 || Math.hypot(x - SECT.x, z - SECT.z) < 130 || hf.biomeAt(x, z) === 'jade' || Math.hypot(x - PILLAR.x, z - PILLAR.z) < 80) continue;
      if (this.list.some((n) => n.kind === 'chest' && Math.hypot(n.x - x, n.z - z) < 90)) continue;
      add('chest', x, y, z);
      tops++;
    }
    let low = 0;
    for (let i = 0; i < 30000 && low < 96; i++) {
      const far = low < 38 ? 1320 : HALF - 300;
      const x = rng.range(-far, far);
      const z = rng.range(-far, far);
      const y = hf.at(x, z);
      if (y < 38 || y > 105 || hf.depthAt(x, z) > 0 || hf.slopeAt(x, z).ny < 0.9 || hf.roadAt(x, z) < 24) continue;
      if (this.list.some((n) => n.kind === 'chest' && Math.hypot(n.x - x, n.z - z) < 130)) continue;
      add('chest', x, y, z);
      low++;
    }
    // And some lie where only the curious look.
    const tree = hf.at(SUN_TREE.x, SUN_TREE.z) + 0.5;
    for (const [x, y, z] of [
      [SUN_TREE.x + 39, tree + 53.7, SUN_TREE.z - 19.5], [SUN_TREE.x - 23.5, tree + 65.2, SUN_TREE.z - 30.5],
      [PILLAR.x + 3, PILLAR.h + 120.4, PILLAR.z - 2],
      [259.4, TOWN.h + 0.15, 1209],
      [917.5, hf.at(917.5, 703), 703], [-1176, hf.at(-1176, 556), 556], [-538, hf.at(-538, 1122), 1122], [-894, hf.at(-894, -958), -958], [823, hf.at(823, -893), -893],
    ]) add('chest', x, y, z);
    // The Dragon King's own, in his hall, on the porches of his stores, and behind the house.
    for (const [cx, cz, up] of [[-13.4, -29, 3.42], [13.4, -29, 3.42], [-29.3, 16, 1.12], [29.3, 4, 1.12], [0, -49.5, 0.02]]) {
      const [x, z] = courtAt(cx, cz);
      add('chest', x, SUNKEN.h + up, z);
    }
    // In the halls of the Hanging Cloister, and where its wind sets one down.
    for (const [stop, across, front] of [[1, 3.1, -3.7], [3, -5.6, -4], [4, -3.1, -3.7]]) add('chest', ...g.world.cloister.at(stop, across, front));
    const [tx, tz] = g.world.cloister.summit;
    add('chest', tx + 4.4, hf.at(tx + 4.4, tz + 3.2), tz + 3.2);
    // On the deck round the oldest tree, and behind the heart of the frozen wave.
    add('chest', ...g.world.wilds.onDeck(0.62, 7.3));
    const { heart } = g.world.wilds;
    add('chest', heart.x - 12, heart.y, heart.z + 15);
    for (const k of Object.keys(LABEL) as NodeKind[]) {
      const ns = this.list.filter((n) => n.kind === k);
      const m = new THREE.InstancedMesh(nodeGeo(k), k === 'herb' || k === 'peach' ? leafMat : propMat, ns.length);
      m.castShadow = k === 'chest' || k === 'bamboo';
      ns.forEach((n, i) => (n.idx = i));
      this.meshes.set(k, m);
      m.frustumCulled = false;
      g.scene.add(m);
    }
    this.list.forEach((n) => {
      if (n.kind === 'chest' && g.state.s.chests.includes(n.id)) n.back = 1e12;
      this.show(n);
    });
  }
  /** A sect has levelled the ground, or left it: what grew there is gone or back again, and what grows round it stands higher or lower. */
  settle(at: { x: number; z: number }, on: boolean) {
    for (const n of this.list) {
      const d = Math.hypot(n.x - at.x, n.z - at.z);
      if (d > SECT.r + RIMLAND || n.y > this.g.world.hf.at(n.x, n.z) + 60) continue;
      n.under = on && d < SECT.r + 4;
      n.y = this.g.world.hf.at(n.x, n.z);
    }
    this.stale = true;
  }
  private stale = true;
  private at = new THREE.Vector3(1e9, 0, 0);
  /** Only what is near enough to make out is drawn; the island holds hundreds. */
  private draw() {
    const c = this.g.cam.cam.position;
    if (!this.stale && c.distanceToSquared(this.at) < 225) return;
    this.stale = false;
    this.at.copy(c);
    for (const m of this.meshes.values()) m.count = 0;
    for (const n of this.list) {
      if (n.under || n.back > this.g.state.s.play) continue;
      // Chests are worth spotting from the sky.
      const far = n.kind === 'chest' ? 260 : 130;
      if ((n.x - c.x) ** 2 + (n.y - c.y) ** 2 + (n.z - c.z) ** 2 > far * far) continue;
      const m = this.meshes.get(n.kind)!;
      O.position.set(n.x, n.y, n.z);
      O.rotation.set(0, n.id * 1.7, 0);
      O.scale.setScalar(n.kind === 'herb' ? 1.25 : 1.1);
      O.updateMatrix();
      m.setMatrixAt(m.count++, O.matrix);
    }
    for (const m of this.meshes.values()) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  }
  private show(_n: Node) {
    this.stale = true;
  }
  update(dt: number) {
    this.draw();
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 1;
    const now = this.g.state.s.play;
    const p = this.g.player.pos;
    for (const n of this.list) {
      if (n.back && n.back <= now) {
        n.back = 0;
        this.show(n);
      }
      if (!n.back && !n.under && n.kind !== 'bamboo' && Math.hypot(n.x - p.x, n.z - p.z) < 60) this.g.vfx.mote(n.x + rnd.range(-0.4, 0.4), n.y + 0.5, n.z + rnd.range(-0.4, 0.4), n.kind === 'chest' ? '#ffe08a' : n.kind === 'ore' ? '#a8b8ff' : '#c9ffd8', 0.15, 1.8, 0.55);
    }
  }
  near(p: THREE.Vector3) {
    let best: Node | null = null;
    let bd = 2.7;
    for (const n of this.list) {
      if (n.back || n.under) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bd && Math.abs(n.y - p.y) < 2.6) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
  /** Closest ready node of a kind, for quest markers. */
  find(kind: string, p: THREE.Vector3) {
    let best: Node | null = null;
    let bd = 1e9;
    for (const n of this.list) {
      if (n.kind !== kind || n.back || n.under) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
  label(n: Node) {
    return LABEL[n.kind];
  }
  gather(n: Node) {
    const { g } = this;
    const s = g.state;
    A.set(n.x, n.y + 0.5, n.z);
    if (n.kind === 'chest') {
      n.back = 1e12;
      s.s.chests.push(n.id);
      const r = new Rng(n.id * 91 + 7);
      const L = s.level;
      g.loot.drop(A, 'stone', 14 + L * 7 + r.int(0, 10));
      g.loot.drop(A, r.pick(['core', 'ore', 'herb', 'bamboo']), r.int(3, 6));
      if (r.chance(0.55)) g.loot.drop(A, 'qiPill', 1);
      if (n.y > 190) g.loot.drop(A, 'skyjade', 2);
      g.audio.play('chest');
      g.vfx.burst(A, '#ffe08a', { n: 40, speed: 7, up: 5, size: 0.32, life: 0.9 });
      g.vfx.beam(A.set(n.x, n.y, n.z), '#ffe08a', 0.9, 9, 1);
    } else {
      n.back = s.s.play + (n.kind === 'skyjade' || n.kind === 'peach' ? 900 : n.kind === 'soullily' ? 500 : 200);
      s.add(n.kind, n.kind === 'herb' ? rnd.int(1, 2) : n.kind === 'ore' || n.kind === 'bamboo' ? rnd.int(2, 3) : 1);
      g.audio.play('pick');
      g.vfx.burst(A, ITEMS[n.kind].color, { n: 14, speed: 3.5, up: 2, size: 0.24 });
    }
    this.show(n);
    bus.emit('gather', n.kind);
  }
}
