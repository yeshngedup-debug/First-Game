import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd, Rng, TAU } from '../core/math';
import { ITEMS } from '../data/content';
import type { Game } from '../game';
import { HALF, ISLES, LAKE, SECT, VILLAGE, ZONES } from '../world/layout';
import { isleTop } from '../world/architecture';
import { blob, Builder, leafMat, propMat } from '../world/materials';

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

type NodeKind = 'herb' | 'bamboo' | 'ore' | 'lotus' | 'skyjade' | 'chest';
export interface Node {
  kind: NodeKind;
  x: number;
  y: number;
  z: number;
  back: number;
  id: number;
  idx: number;
}
const LABEL: Record<NodeKind, string> = { herb: 'Gather herb', bamboo: 'Cut bamboo', ore: 'Mine ore', lotus: 'Pick lotus', skyjade: 'Take sky jade', chest: 'Open chest' };

function nodeGeo(k: NodeKind) {
  const b = new Builder();
  if (k === 'herb') {
    for (let i = 0; i < 6; i++) b.add(new THREE.ConeGeometry(0.09, 0.62, 4), { c: '#2f7a4a', c2: '#a8ec8a', p: [Math.cos(i) * 0.13, 0.3, Math.sin(i) * 0.13], r: [Math.sin(i) * 0.5, i, -Math.cos(i) * 0.5], s: [1, 1, 0.4], sway: 0.02 });
    b.ball(0.085, 0, { c: '#ffd0e8', kind: 5, p: [0, 0.68, 0], sway: 0.03 }).cyl(0.015, 0.02, 0.6, 4, { c: '#58a860', p: [0, 0.34, 0], sway: 0.02 });
  } else if (k === 'bamboo') {
    for (let i = 0; i < 3; i++) for (let s = 0; s < 4; s++) b.cyl(0.075, 0.085, 0.52, 7, { c: '#2f5a4a', c2: '#6fae8a', p: [(i - 1) * 0.24, 0.28 + s * 0.55, (i % 2) * 0.2] });
    for (let i = 0; i < 3; i++) b.ball(0.05, 0, { c: '#8ff0c0', kind: 5, p: [(i - 1) * 0.24, 2.28, (i % 2) * 0.2] });
  } else if (k === 'ore') {
    b.add(blob(1, 0.5, 4, true), { c: '#4a4e5a', c2: '#7a8090', p: [0, 0.25, 0], s: [0.85, 0.6, 0.75] });
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.13, 0.6, 5), { c: '#38406a', c2: '#a8b8ff', kind: 5, p: [Math.cos(i * 1.3) * 0.35, 0.6, Math.sin(i * 1.3) * 0.3], r: [Math.sin(i * 1.3) * 0.7, 0, -Math.cos(i * 1.3) * 0.7] });
  } else if (k === 'lotus') {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + r * 0.4;
      b.add(new THREE.OctahedronGeometry(0.2, 0), { c: '#e88ab8', c2: '#fff0f6', p: [Math.cos(a) * (0.24 - r * 0.1), 0.2 + r * 0.09, Math.sin(a) * (0.24 - r * 0.1)], s: [0.55, 1.15, 0.3], r: [0, -a + Math.PI / 2, 0] });
    }
    b.ball(0.08, 0, { c: '#ffe07a', kind: 5, p: [0, 0.32, 0] });
    for (let i = 0; i < 3; i++) b.cyl(0.4, 0.4, 0.02, 9, { c: '#3f8a58', c2: '#6fb070', p: [Math.cos(i * 2.1) * 0.6, 0.04, Math.sin(i * 2.1) * 0.6] });
  } else if (k === 'skyjade') {
    for (let i = 0; i < 5; i++) b.add(new THREE.OctahedronGeometry(0.3, 0), { c: '#7ff0d8', c2: '#f0fffb', kind: 5, p: [Math.cos(i * 2.4) * 0.25 * (i ? 1 : 0), 0.5 - (i ? 0.2 : 0), Math.sin(i * 2.4) * 0.25 * (i ? 1 : 0)], s: [0.6, i ? 1 : 1.9, 0.6], r: [Math.sin(i) * 0.4, i, Math.cos(i) * 0.4] });
  } else {
    b.box(1, 0.5, 0.66, { c: '#6e3426', c2: '#8f4a34', p: [0, 0.27, 0] }).cyl(0.34, 0.34, 1, 10, { c: '#8f4a34', p: [0, 0.52, 0], r: [0, 0, Math.PI / 2], s: [1, 1, 0.98] });
    for (const x of [-0.4, 0, 0.4]) b.box(0.09, 0.56, 0.7, { c: '#d9a94e', p: [x, 0.28, 0] }).add(new THREE.TorusGeometry(0.345, 0.045, 4, 12), { c: '#d9a94e', p: [x, 0.52, 0], r: [0, Math.PI / 2, 0] });
    b.box(0.16, 0.2, 0.08, { c: '#8ff0d0', kind: 5, p: [0, 0.5, 0.36] });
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
      for (let i = 0; i < 9000 && made < n; i++) {
        const x = rng.range(-HALF + 100, HALF - 100);
        const z = rng.range(-HALF + 100, HALF - 100);
        const y = hf.at(x, z);
        if (y < LAKE.level + 0.6 || hf.slopeAt(x, z).ny < slope || hf.roadAt(x, z) < 4) continue;
        if (Math.hypot(x - SECT.x, z - SECT.z) < 74 || Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 46) continue;
        if (!ok(x, z, hf.biomeAt(x, z))) continue;
        add(kind, x, y, z);
        made++;
      }
    };
    scatter('herb', 34, (x, z) => Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 240);
    scatter('herb', 120, (_x, _z, b) => b !== 'ember' && b !== 'frost');
    scatter('bamboo', 46, (_x, _z, b) => b === 'bamboo');
    scatter('ore', 14, (x, z) => Math.hypot(x - SECT.x, z - SECT.z) < 210, 0.7);
    scatter('ore', 80, (_x, _z, b) => b !== 'plain' && b !== 'bamboo', 0.7);
    for (let i = 0, made = 0; i < 400 && made < 26; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(30, LAKE.r - 10);
      const x = LAKE.x + Math.cos(a) * r;
      const z = LAKE.z + Math.sin(a) * r;
      if (hf.at(x, z) > LAKE.level - 0.7 || Math.hypot(x + 300, z - 470) < 9) continue;
      add('lotus', x, LAKE.level, z);
      made++;
    }
    ISLES.forEach((q, i) => {
      for (let k = 0; k < (q.main ? 5 : 3); k++) {
        const a = k * 1.9 + i * 0.7;
        const r = q.r * (0.3 + 0.13 * k);
        const x = q.x + Math.cos(a) * r;
        const z = q.z + Math.sin(a) * r;
        add(k === 0 ? 'chest' : k === 1 ? 'skyjade' : k === 2 && i % 2 ? 'skyjade' : 'lotus', x, q.top + isleTop(q.r, r, x, z), z);
      }
    });
    // Chests wait on pillar tops, mountain shelves and forest clearings.
    let tops = 0;
    for (let i = 0; i < 30000 && tops < 12; i++) {
      const z0 = ZONES[2];
      const x = z0.x + rng.range(-300, 420);
      const z = z0.z + rng.range(-280, 700);
      const y = hf.at(x, z);
      if (y < 105 || hf.slopeAt(x, z).ny < 0.86 || Math.hypot(x - SECT.x, z - SECT.z) < 130) continue;
      if (this.list.some((n) => n.kind === 'chest' && Math.hypot(n.x - x, n.z - z) < 90)) continue;
      add('chest', x, y, z);
      tops++;
    }
    let low = 0;
    for (let i = 0; i < 9000 && low < 18; i++) {
      const x = rng.range(-820, 820);
      const z = rng.range(-800, 780);
      const y = hf.at(x, z);
      if (y < 38 || hf.slopeAt(x, z).ny < 0.9 || hf.roadAt(x, z) < 45) continue;
      if (this.list.some((n) => n.kind === 'chest' && Math.hypot(n.x - x, n.z - z) < 130)) continue;
      add('chest', x, y, z);
      low++;
    }
    for (const k of Object.keys(LABEL) as NodeKind[]) {
      const ns = this.list.filter((n) => n.kind === k);
      const m = new THREE.InstancedMesh(nodeGeo(k), k === 'herb' ? leafMat : propMat, ns.length);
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
  private show(n: Node) {
    const m = this.meshes.get(n.kind)!;
    O.position.set(n.x, n.y, n.z);
    O.rotation.set(0, n.id * 1.7, 0);
    O.scale.setScalar(n.back > this.g.state.s.play ? 0 : n.kind === 'herb' ? 1.25 : 1.1);
    O.updateMatrix();
    m.setMatrixAt(n.idx, O.matrix);
    m.instanceMatrix.needsUpdate = true;
  }
  update(dt: number) {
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
      if (!n.back && n.kind !== 'bamboo' && Math.hypot(n.x - p.x, n.z - p.z) < 60) this.g.vfx.mote(n.x + rnd.range(-0.4, 0.4), n.y + 0.5, n.z + rnd.range(-0.4, 0.4), n.kind === 'chest' ? '#ffe08a' : n.kind === 'ore' ? '#a8b8ff' : '#c9ffd8', 0.15, 1.8, 0.55);
    }
  }
  near(p: THREE.Vector3) {
    let best: Node | null = null;
    let bd = 2.7;
    for (const n of this.list) {
      if (n.back) continue;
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
      if (n.kind !== kind || n.back) continue;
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
      n.back = s.s.play + (n.kind === 'skyjade' ? 900 : 200);
      s.add(n.kind, n.kind === 'herb' ? rnd.int(1, 2) : n.kind === 'ore' || n.kind === 'bamboo' ? rnd.int(2, 3) : 1);
      g.audio.play('gather');
      g.vfx.burst(A, ITEMS[n.kind].color, { n: 14, speed: 3.5, up: 2, size: 0.24 });
    }
    this.show(n);
    bus.emit('gather', n.kind);
  }
}
