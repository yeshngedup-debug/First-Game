import * as THREE from 'three';
import { clamp, hash2, Rng, TAU } from '../core/math';
import { gate, giantSword, hall, isleEdge, isleGeo, isleTop, lampPost, lantern, RUIN_PAL, SECT_PAL, shrine, Site, stall, VILLAGE_PAL, well, type Platform, type Solid } from './architecture';
import { Flora } from './flora';
import { Heightfield } from './heightfield';
import { GATE, HEART, ISLES, LAKE, PLOTS, RIFT, SECT, SHRINES, VILLAGE, ZONES } from './layout';
import { blob, Builder, leafMat, propMat, qiMat, U, uploadWorld } from './materials';
import { Sky } from './sky';
import { makeCloudSea, makeLake, Terrain } from './terrain';

interface Landmark {
  mesh: THREE.Mesh;
  far: number;
}

export class World {
  group = new THREE.Group();
  hf = new Heightfield();
  sky!: Sky;
  terrain!: Terrain;
  flora!: Flora;
  heart!: THREE.Group;
  heartShell!: THREE.Mesh;
  /** True when the last ground() call landed on lake water. */
  onWater = false;
  private solids: Solid[] = [];
  private plats: Platform[] = [];
  private marks: Landmark[] = [];
  private sectMeshes = new Map<string, { lv: number; mesh: THREE.Mesh; solids: Solid[]; plats: Platform[]; pal: boolean }>();
  private orbs: { id: string; mesh: THREE.Mesh }[] = [];
  private riftFx: THREE.Mesh[] = [];
  private meadow!: THREE.InstancedMesh;

  async load(progress: (p: number, label: string) => void) {
    await this.hf.generate((p) => progress(p * 0.78, 'Raising the mountains'));
    uploadWorld(this.hf);
    progress(0.8, 'Gathering the clouds');
    await new Promise((r) => setTimeout(r, 0));
    this.sky = new Sky();
    this.terrain = new Terrain(this.hf);
    progress(0.86, 'Planting ten thousand trees');
    await new Promise((r) => setTimeout(r, 0));
    this.flora = new Flora(this.hf);
    this.group.add(this.sky.group, this.terrain.group, this.flora.group, makeCloudSea(), makeLake());
    progress(0.93, 'Hanging the lanterns');
    await new Promise((r) => setTimeout(r, 0));
    this.village();
    this.sectGrounds();
    this.landmarks();
    this.isles();
    this.shrines();
    this.farPeaks();
  }

  private addSite(s: Site, far = 520) {
    const mesh = s.mesh();
    this.group.add(mesh);
    this.marks.push({ mesh, far });
    this.solids.push(...s.solids);
    this.plats.push(...s.plats);
  }

  private village() {
    const s = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
    const V = VILLAGE_PAL;
    const houses: [number, number, number, number, number][] = [
      [-32, -22, 0.9, 8, 6], [-38, 8, 1.6, 9, 6], [-28, 34, 2.3, 7, 6], [2, 44, 3.1, 11, 7], [32, 32, -2.2, 8, 6], [42, 2, -1.5, 9, 6], [34, -28, -0.8, 8, 6],
    ];
    houses.forEach(([x, z, r, w, d], i) => s.at(x, 0, z, r, () => hall(s, { w, d, pal: V, floors: i === 3 ? 2 : 1, plinth: 0.45 })));
    s.at(-9, 0, -54, 0.25, () => gate(s, 7, V));
    s.at(3, 0, 4, 0, () => well(s));
    s.at(-13, 0, -14, 0.7, () => stall(s, '#b5493a'));
    s.at(15, 0, -14, -0.7, () => stall(s, '#3f7f78'));
    s.at(18, 0, 16, -2.3, () => stall(s, '#c98f3a'));
    for (const [x, z] of [[-18, -34], [2, -30], [-20, 0], [24, 0], [-10, 24], [14, 28]]) s.at(x, 0, z, (x * z) % 6, () => lampPost(s));
    this.addSite(s);
  }

  private sectGrounds() {
    const s = new Site(SECT.x, SECT.h, SECT.z);
    s.at(GATE[0], 0, GATE[1], GATE[2], () => gate(s, 8, SECT_PAL));
    // Dais for the heart crystal.
    s.at(HEART[0], 0, HEART[1], 0, () => {
      s.b.cyl(6.6, 7, 0.5, 24, { c: '#b7b2a2', kind: 3, uv: 14, p: [0, 0.05, 0] }).cyl(4.4, 4.8, 0.45, 24, { c: '#c7c2b0', kind: 3, uv: 10, p: [0, 0.4, 0] });
      s.b.add(new THREE.TorusGeometry(5.7, 0.07, 4, 40), { c: '#d9a94e', p: [0, 0.33, 0], r: [Math.PI / 2, 0, 0] });
      s.b.cyl(1.1, 1.5, 1.1, 8, { c: '#8f8a7c', c2: '#bdb8a6', p: [0, 1.1, 0] });
      s.plat(0, 0, 4.7, 4.7, 0.3);
      s.plat(0, 0, 3.1, 3.1, 0.62);
      s.solid(0, 0, 1.4, 0, 3);
    });
    // Bare foundations show where halls can rise.
    for (const id of Object.keys(PLOTS)) {
      const [x, z, r] = PLOTS[id];
      s.at(x, 0, z, r, () => {
        const w = id === 'hall' ? 17 : 9;
        s.b.box(w, 0.3, id === 'hall' ? 11 : 8, { c: '#9d9886', kind: 3, uv: 5, p: [0, 0.02, 0] });
        for (const q of [-1, 1]) s.b.box(0.5, 0.8, 0.5, { c: '#aaa592', p: [q * (w / 2 - 0.4), 0.3, 3.4] });
      });
    }
    for (const [x, z] of [[-14, -14], [14, -14], [18, 18], [-16, 22], [32, 26]]) s.at(x, 0, z, 1, () => lampPost(s));
    this.addSite(s, 900);

    this.heart = new THREE.Group();
    const hb = new Builder();
    hb.add(new THREE.OctahedronGeometry(1, 0), { c: '#3fc9b4', c2: '#d8fff2', kind: 5, s: [0.8, 1.7, 0.8] });
    for (let i = 0; i < 4; i++) hb.add(new THREE.OctahedronGeometry(1, 0), { c: '#58d8c2', c2: '#d8fff2', kind: 5, s: [0.2, 0.5, 0.2], p: [Math.cos((i * TAU) / 4) * 1.4, -0.4, Math.sin((i * TAU) / 4) * 1.4] });
    this.heart.add(new THREE.Mesh(hb.build(), propMat));
    this.heartShell = new THREE.Mesh(new THREE.SphereGeometry(9, 28, 14, 0, TAU, 0, Math.PI / 2), qiMat('#7ff0d8', { opacity: 0, edge: 3 }));
    this.heartShell.visible = false;
    this.heartShell.position.y = -3;
    this.heart.add(this.heartShell);
    this.heart.position.set(SECT.x + HEART[0], SECT.h + 3.5, SECT.z + HEART[1]);
    this.heart.visible = false;
    this.group.add(this.heart);
  }

  /** Swap building models to match the save. Returns ids that changed. */
  setSect(founded: boolean, levels: Record<string, number>) {
    this.heart.visible = founded;
    const changed: string[] = [];
    for (const id of Object.keys(PLOTS)) {
      const lv = founded ? (levels[id] ?? 0) : 0;
      const cur = this.sectMeshes.get(id);
      if ((cur?.lv ?? 0) === lv) continue;
      changed.push(id);
      if (cur) {
        this.group.remove(cur.mesh);
        cur.mesh.geometry.dispose();
        this.sectMeshes.delete(id);
      }
      if (!lv) continue;
      const s = new Site(SECT.x, SECT.h, SECT.z);
      const [x, z, r] = PLOTS[id];
      s.at(x, 0.15, z, r, () => buildSect(s, id, lv));
      const mesh = s.mesh();
      this.group.add(mesh);
      this.sectMeshes.set(id, { lv, mesh, solids: s.solids, plats: s.plats, pal: true });
    }
    return changed;
  }

  plotPos(id: string, out = new THREE.Vector3()) {
    const [x, z] = PLOTS[id];
    return out.set(SECT.x + x, SECT.h, SECT.z + z);
  }

  private landmarks() {
    const g = (x: number, z: number) => this.hf.at(x, z);
    const one = (x: number, z: number, fn: (s: Site) => void, far = 600, y = g(x, z)) => {
      const s = new Site(x, y, z);
      fn(s);
      this.addSite(s, far);
    };
    // Lake: a pier out to an open pavilion.
    one(-300, 470, (s) => {
      s.at(0, 0.5, 0, 0.6, () => hall(s, { w: 6, d: 6, pal: SECT_PAL, open: true, plinth: 0.6, fh: 3.1 }));
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        s.at(5 + t * 26, 0.55, -3 - t * 12, 0.43, () => {
          s.b.box(3.6, 0.14, 2, { c: i % 2 ? '#8a6242' : '#7a5538', p: [0, 0.15, 0] });
          s.b.cyl(0.12, 0.12, 5, 5, { c: '#4d3426', p: [1.4, -2.2, 0.9] }).cyl(0.12, 0.12, 5, 5, { c: '#4d3426', p: [1.4, -2.2, -0.9] });
          s.plat(0, 0, 1.9, 1.05, 0.22);
        });
      }
    }, 600, LAKE.level);
    one(-528, 72, (s) => s.at(0, 0, 0, 0.8, () => hall(s, { w: 6, d: 5, pal: { ...VILLAGE_PAL, wall: '#b9a56a', roof: '#6d6a44', roof2: '#a39a62' }, plinth: 0.5 })));
    one(462, 224, (s) => s.at(0, 0, 0, -0.6, () => hall(s, { w: 7, d: 7, pal: { ...SECT_PAL, roof: '#4a2a26', roof2: '#8a4a36' }, open: true, floors: 2, plinth: 0.8 })));
    one(-596, -372, (s) => giantSword(s, 96), 1600);
    one(70, -460, (s) => {
      s.at(0, 0, 0, 0.3, () => hall(s, { w: 10, d: 10, pal: RUIN_PAL, floors: 5, plinth: 1.2 }));
      for (let i = 0; i < 6; i++) s.b.add(blob(1, 0.5, i, true), { c: '#8b98a4', c2: '#eef4f8', p: [Math.cos(i) * 11, 0.2, Math.sin(i) * 11], s: 1 + (i % 3) * 0.6 });
    }, 1300);
    // The demon rift: a broken black arch around a tear in the air.
    one(RIFT.x, RIFT.z, (s) => {
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * (0.02 + (i / 11) * 0.96);
        if (i === 7) continue;
        s.b.add(blob(1, 0.5, i, true), { c: '#1c1418', c2: '#4a2c34', p: [Math.cos(a) * 9, Math.sin(a) * 12 + 0.4, 0], s: [1.7, 2.1, 1.7], r: [0, i, a] });
      }
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4;
        const r = 14 + (i % 4) * 4;
        s.b.add(new THREE.ConeGeometry(0.9, 5 + (i % 3) * 2.5, 5), { c: '#1c1418', c2: '#6e2430', p: [Math.cos(a) * r, 1.6, Math.sin(a) * r], r: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] });
      }
      s.solid(-9, 0, 2, 0, 10);
      s.solid(9, 0, 2, 0, 10);
    }, 1300);
    for (const [r, o] of [[7.6, 0.9], [5.2, 1]] as const) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), riftMat(o));
      m.position.set(RIFT.x, this.hf.at(RIFT.x, RIFT.z) + 7, RIFT.z + (r > 6 ? 0 : 0.4));
      m.scale.y = 1.3;
      this.riftFx.push(m);
      this.group.add(m);
    }
    // Roadside lamps give the long walks a rhythm.
    const lamps = new Site(0, 0, 0);
    const rng = new Rng(31);
    let placed = 0;
    for (let i = 0; i < 5000 && placed < 46; i++) {
      const x = rng.range(-640, 640);
      const z = rng.range(-200, 460);
      const rd = this.hf.roadAt(x, z);
      if (rd < 4.2 || rd > 5.4 || this.hf.slopeAt(x, z).ny < 0.93) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 60 || Math.hypot(x - SECT.x, z - SECT.z) < 60) continue;
      if (lamps.solids.some((q) => Math.hypot(q.x - x, q.z - z) < 38)) continue;
      lamps.at(x, this.hf.at(x, z), z, rng.range(0, 6), () => lampPost(lamps));
      placed++;
    }
    this.addSite(lamps, 1e9);
  }

  private isles() {
    const pines: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    ISLES.forEach((q, i) => {
      const m = new THREE.Mesh(isleGeo(q.r, q.x, q.z), propMat);
      m.position.set(q.x, q.top, q.z);
      this.group.add(m);
      this.marks.push({ mesh: m, far: 1700 });
      const n = Math.round(q.r / 4);
      for (let k = 0; k < n; k++) {
        const a = k * 2.399 + i;
        const d = q.r * (0.35 + 0.42 * hash2(k, i));
        const x = Math.cos(a) * d;
        const z = Math.sin(a) * d;
        if (q.main && Math.hypot(x, z) < 17) continue;
        o.position.set(q.x + x, q.top + isleTop(q.r, d, q.x + x, q.z + z) - 0.1, q.z + z);
        o.rotation.y = a * 3;
        o.scale.setScalar(0.7 + hash2(i, k) * 0.5);
        o.updateMatrix();
        pines.push(o.matrix.clone());
      }
      // Waterfall thinning to mist.
      const wa = i * 1.7;
      const e = isleEdge(q.r, wa);
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(q.r * 0.16, q.r * 2.2, 1, 8), fallMat);
      fall.position.set(q.x + Math.cos(wa) * (e + 0.1), q.top - q.r * 1.1, q.z + Math.sin(wa) * (e + 0.1));
      fall.rotation.y = Math.PI / 2 - wa;
      this.group.add(fall);
      this.marks.push({ mesh: fall, far: 700 });
    });
    const geo = (() => {
      const b = new Builder();
      b.cyl(0.16, 0.34, 4.6, 6, { c: '#5a433a', p: [0, 2, 0] });
      for (const [x, y, z, s] of [[-1.3, 4.3, 0.6, 1.5], [1.4, 4.6, -0.5, 1.6], [0.1, 5.7, 0, 1.9], [0.5, 4.4, 1.3, 1.2]]) b.add(blob(1, 0.4, x * 9), { c: '#d88ba6', c2: '#ffe9ee', p: [x, y, z], s: [s, s * 0.72, s], sway: 0.1 });
      return b.build();
    })();
    const im = new THREE.InstancedMesh(geo, leafMat, pines.length);
    pines.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true;
    im.frustumCulled = false;
    this.group.add(im);
    // Meadow tufts and flowers, so the isles are as alive as the land below.
    const tuft = (() => {
      const b = new Builder();
      for (let k = 0; k < 7; k++) b.add(new THREE.ConeGeometry(0.06, 0.62 + (k % 3) * 0.16, 3).translate(0, 0.3, 0), { c: '#5f8a2e', c2: '#c3dc72', p: [Math.cos(k * 2.2) * 0.2, 0, Math.sin(k * 2.2) * 0.2], r: [Math.sin(k * 2.2) * 0.35, k, -Math.cos(k * 2.2) * 0.35], sway: 0.05 });
      b.ball(0.07, 0, { c: '#fff0f4', p: [0.05, 0.86, 0.05], sway: 0.06 });
      return b.build();
    })();
    const spots: THREE.Matrix4[] = [];
    ISLES.forEach((q, i) => {
      for (let k = 0; k < q.r * q.r * 0.3; k++) {
        const a = hash2(k, i + 40) * TAU;
        const d = q.r * 0.88 * Math.sqrt(hash2(k + 9, i + 70));
        const x = q.x + Math.cos(a) * d;
        const z = q.z + Math.sin(a) * d;
        if (d > isleEdge(q.r, a) - 0.8 || (q.main && d < 6)) continue;
        o.position.set(x, q.top + isleTop(q.r, d, x, z) - 0.03, z);
        o.rotation.y = k;
        o.scale.setScalar(0.7 + hash2(k, 3) * 0.8);
        o.updateMatrix();
        spots.push(o.matrix.clone());
      }
    });
    const meadow = new THREE.InstancedMesh(tuft, leafMat, spots.length);
    spots.forEach((m, i) => meadow.setMatrixAt(i, m));
    meadow.frustumCulled = false;
    meadow.receiveShadow = true;
    this.group.add(meadow);
    this.meadow = meadow;
    const main = ISLES[0];
    const s = new Site(main.x, main.top + 1.2, main.z);
    s.at(0, 0, 0, 0.5, () => hall(s, { w: 7, d: 7, pal: SECT_PAL, open: true, floors: 2, plinth: 0.6 }));
    this.addSite(s, 900);
  }

  private shrines() {
    const all = new Site(0, 0, 0);
    const orbGeo = new Builder().add(new THREE.IcosahedronGeometry(0.42, 1), { c: '#6fe8d2', c2: '#eafff8', kind: 5 }).build();
    const dimGeo = new Builder().add(new THREE.IcosahedronGeometry(0.34, 1), { c: '#6f7a78', c2: '#9aa5a0' }).build();
    for (const q of SHRINES) {
      const y = this.ground(q.x, q.z, q.id === 'isle' ? 400 : 200);
      all.at(q.x, y, q.z, q.x * 0.1, () => shrine(all));
      const mesh = new THREE.Mesh(dimGeo, propMat);
      mesh.userData.lit = orbGeo;
      mesh.position.set(q.x, y + 2.3, q.z);
      this.group.add(mesh);
      this.orbs.push({ id: q.id, mesh });
    }
    this.addSite(all, 1e9);
  }
  lightShrine(id: string) {
    const o = this.orbs.find((q) => q.id === id);
    if (o) o.mesh.geometry = o.mesh.userData.lit;
  }

  /** Unreachable pillars out in the cloud sea, so the horizon is never empty. */
  private farPeaks() {
    const b = new Builder();
    const g = new THREE.CylinderGeometry(0.62, 1, 1, 9, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.8 + 0.4 * hash2(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9) + Math.round(p.getZ(i) * 9) * 7);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    for (let i = 0; i < p.count; i++) {
      // Taper, then round the crown.
      const t = p.getY(i) + 0.5;
      const k = Math.sqrt(Math.max(0, 1 - Math.pow(t, 5) * 0.93));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) + (1 - Math.hypot(p.getX(i), p.getZ(i))) * 0.05 * t, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    b.add(g, { c: '#7d8a80', c2: '#5e7a5a' });
    const n = 54;
    const m = new THREE.InstancedMesh(b.build(), propMat, n);
    const rng = new Rng(8);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (Math.floor(i / 3) / (n / 3)) * TAU + rng.range(-0.1, 0.1);
      const d = rng.range(1150, 1800);
      const ht = rng.range(90, 330);
      o.position.set(Math.cos(a) * d, ht / 2 - 30, Math.sin(a) * d);
      o.rotation.y = rng.range(0, 6);
      const w = rng.range(24, 62);
      o.scale.set(w, ht, w * rng.range(0.7, 1.2));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.frustumCulled = false;
    this.group.add(m);
  }

  /** Walkable height under a point. `y` is the feet height, so roofs overhead are ignored. */
  ground(x: number, z: number, y: number) {
    let g = this.hf.at(x, z);
    this.onWater = false;
    if (g > 14 && g < LAKE.level && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 118) {
      g = LAKE.level;
      this.onWater = true;
    }
    for (const q of ISLES) {
      const dx = x - q.x;
      const dz = z - q.z;
      const d = Math.hypot(dx, dz);
      if (d < q.r && y > q.top - 4 && d < isleEdge(q.r, Math.atan2(dz, dx)) - 0.2) g = Math.max(g, q.top + isleTop(q.r, d, x, z));
    }
    const test = (p: Platform) => {
      if (p.y <= g || y < p.y - 0.95) return;
      const dx = x - p.x;
      const dz = z - p.z;
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      if (Math.abs(dx * c - dz * s) < p.hw && Math.abs(dx * s + dz * c) < p.hd) {
        g = p.y;
        this.onWater = false;
      }
    };
    for (const p of this.plats) test(p);
    for (const m of this.sectMeshes.values()) for (const p of m.plats) test(p);
    return g;
  }

  collide(p: THREE.Vector3, r: number) {
    this.flora.collide(p, r);
    const push = (s: Solid) => {
      if (p.y > s.y1 || p.y + 1.6 < s.y0) return;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      if (s.hd === 0) {
        const d = Math.hypot(dx, dz);
        const R = s.hw + r;
        if (d < R && d > 1e-4) {
          p.x = s.x + (dx / d) * R;
          p.z = s.z + (dz / d) * R;
        }
        return;
      }
      const reach = s.hw + s.hd + r;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) return;
      const c = Math.cos(s.rot);
      const n = Math.sin(s.rot);
      let lx = dx * c - dz * n;
      let lz = dx * n + dz * c;
      const ox = s.hw + r - Math.abs(lx);
      const oz = s.hd + r - Math.abs(lz);
      if (ox <= 0 || oz <= 0) return;
      if (ox < oz) lx = (lx < 0 ? -1 : 1) * (s.hw + r);
      else lz = (lz < 0 ? -1 : 1) * (s.hd + r);
      p.x = s.x + lx * c + lz * n;
      p.z = s.z - lx * n + lz * c;
    };
    for (const s of this.solids) push(s);
    for (const m of this.sectMeshes.values()) for (const s of m.solids) push(s);
    // The rock under a floating isle.
    for (const q of ISLES) {
      const below = q.top - p.y;
      if (below < 1.5 || below > q.r) continue;
      const dx = p.x - q.x;
      const dz = p.z - q.z;
      const d = Math.hypot(dx, dz);
      const R = q.r * 0.86 * (1 - below / q.r) + r;
      if (d < R && d > 0.01) {
        p.x = q.x + (dx / d) * R;
        p.z = q.z + (dz / d) * R;
      }
    }
  }

  /** Solids within reach of a point, for the camera to test against. */
  solidsNear(p: THREE.Vector3, r: number) {
    const out: Solid[] = [];
    const near = (s: Solid) => Math.hypot(s.x - p.x, s.z - p.z) < r + s.hw + s.hd && out.push(s);
    for (const s of this.solids) near(s);
    for (const m of this.sectMeshes.values()) for (const s of m.solids) near(s);
    return out;
  }

  zoneName(x: number, z: number, y: number) {
    for (const q of ISLES) if (Math.hypot(x - q.x, z - q.z) < q.r && y > q.top - 8) return q.main ? 'Isle of First Light' : 'Sky Isle';
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 80) return 'Jade Hollow';
    if (Math.hypot(x - SECT.x, z - SECT.z) < 90) return 'Cloudrest Terrace';
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 60) return 'Mirror Lake';
    const b = this.hf.biomeAt(x, z);
    return ZONES.find((q) => q.id === b)?.name ?? 'Azure Plain';
  }

  update(dt: number, cam: THREE.PerspectiveCamera, yaw: number, focus: THREE.Vector3) {
    U.uTime.value += dt;
    const t = U.uTime.value;
    this.sky.update(dt, focus);
    this.terrain.update(cam);
    const hf = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect);
    // Looking steeply down widens the ground footprint.
    const pitch = Math.asin(clamp(cam.matrixWorld.elements[9], -1, 1));
    this.flora.update(cam.position, yaw, hf + Math.max(0, pitch - 0.3) * 1.4, focus);
    for (const l of this.marks) {
      if (!l.mesh.geometry.boundingSphere) l.mesh.geometry.computeBoundingSphere();
      const bs = l.mesh.geometry.boundingSphere!;
      const cx = l.mesh.position.x + bs.center.x;
      const cz = l.mesh.position.z + bs.center.z;
      l.mesh.visible = Math.hypot(cx - cam.position.x, cz - cam.position.z) < l.far + bs.radius;
    }
    for (const o of this.orbs) {
      o.mesh.rotation.y = t;
      o.mesh.position.y += Math.sin(t * 1.6) * 0.0016;
    }
    this.meadow.visible = cam.position.y > 150;
    this.heart.children[0].rotation.y = t * 0.5;
    this.heart.children[0].position.y = Math.sin(t * 1.3) * 0.18;
    this.riftFx.forEach((m, i) => {
      m.quaternion.copy(cam.quaternion);
      m.rotateZ(t * (i ? -0.3 : 0.2));
    });
  }
}

const fallMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uDetail: U.uDetail, uNight: U.uNight },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: `varying vec2 vU; void main(){ vU=uv; vec3 p=position; p.x*=1.0+(1.0-uv.y)*1.4; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
  fragmentShader: `uniform sampler2D uDetail; uniform float uTime,uNight; varying vec2 vU; void main(){
    float n=texture2D(uDetail,vec2(vU.x*0.5,vU.y*0.7+uTime*0.22)).r; float m=texture2D(uDetail,vec2(vU.x*0.9+0.4,vU.y*1.6+uTime*0.36)).r;
    float e=smoothstep(0.0,0.25,vU.x)*smoothstep(1.0,0.75,vU.x);
    gl_FragColor=vec4(mix(vec3(0.72,0.88,0.92),vec3(1.0),m)*(1.0-uNight*0.6), e*pow(vU.y,0.8)*smoothstep(0.25,0.6,n)*0.85); }`,
});

function riftMat(o: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uDetail: U.uDetail, uO: { value: o } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU; void main(){ vU=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uDetail; uniform float uTime,uO; varying vec2 vU; void main(){
      float r=length(vU), a=atan(vU.y,vU.x);
      float n=texture2D(uDetail,vec2(a*0.32+r*0.6-uTime*0.05, r*0.35-uTime*0.09)).g;
      float k=smoothstep(1.0,0.55,r)*smoothstep(0.32,0.7,n+0.25*(1.0-r));
      gl_FragColor=vec4(mix(vec3(0.75,0.05,0.16),vec3(1.0,0.5,0.28),smoothstep(0.55,0.85,n))*k*1.6, k*uO); }`,
  });
}

function buildSect(s: Site, id: string, lv: number) {
  const P = SECT_PAL;
  if (id === 'hall') {
    hall(s, { w: 13 + lv, d: 8 + lv * 0.5, floors: lv, pal: P, plinth: 1.3, fh: 3.8 });
  } else if (id === 'alchemy') {
    hall(s, { w: 7.5, d: 5.5, floors: lv > 1 ? 2 : 1, pal: P });
    const c = (x: number) => {
      s.b.add(new THREE.SphereGeometry(0.75, 10, 8), { c: '#4c5a4c', c2: '#8aa07a', p: [x, 1.35, 5.8], s: [1, 0.85, 1] }).cyl(0.62, 0.62, 0.12, 10, { c: '#ff8a3a', kind: 5, p: [x, 1.95, 5.8] });
      for (let i = 0; i < 3; i++) s.b.cyl(0.08, 0.12, 0.9, 5, { c: '#3e4a40', p: [x + Math.cos(i * 2.1) * 0.5, 0.45, 5.8 + Math.sin(i * 2.1) * 0.5] });
      s.solid(x, 5.8, 0.8, 0, 2);
    };
    c(-2.7);
    if (lv > 1) c(2.7);
  } else if (id === 'pavilion') {
    hall(s, { w: 6.5, d: 6.5, floors: lv, pal: P, open: true, plinth: 0.8 });
    s.b.cyl(1.1, 1.2, 0.22, 16, { c: '#c65a4a', c2: '#e08a6a', p: [0, 0.98, 0] });
  } else if (id === 'quarters') {
    hall(s, { w: 11, d: 5, floors: Math.min(lv, 2), pal: { ...P, roof: '#39454f', roof2: '#6f8086' }, plinth: 0.5 });
    if (lv > 2) s.at(-42 + 0.01, 0.15, 33, Math.PI / 2, () => hall(s, { w: 7, d: 5, pal: { ...P, roof: '#39454f', roof2: '#6f8086' }, plinth: 0.5 }));
  } else if (id === 'garden') {
    for (let r = 0; r < 2 + lv; r++) {
      s.b.box(8, 0.35, 0.95, { c: '#5a4030', c2: '#6d4f38', p: [0, 0.2, -3.4 + r * 1.55] });
      for (let i = 0; i < 9; i++) s.b.add(new THREE.OctahedronGeometry(0.27, 0), { c: '#3f8a4c', c2: i % 3 ? '#a8e07a' : '#8ff0d0', kind: i % 3 ? 0 : 5, s: [1, 1.5, 1], sway: 0.03, p: [-3.6 + i * 0.9, 0.66, -3.4 + r * 1.55], r: [0, i, 0] });
    }
    for (const q of [-1, 1]) for (let i = 0; i < 6; i++) s.b.box(0.12, 1, 0.12, { c: '#7a5538', p: [q * 4.6, 0.5, -4 + i * 1.7] });
    for (const q of [-1, 1]) s.b.box(0.08, 0.1, 9, { c: '#8a6242', p: [q * 4.6, 0.85, 0.2] });
  } else if (id === 'vein') {
    for (let i = 0; i < 5 + lv * 3; i++) {
      const a = i * 2.4;
      const r = 0.4 + i * 0.26;
      s.b.add(new THREE.ConeGeometry(0.42, 1.6 + ((i * 7) % 5) * 0.4 + lv * 0.3, 5), { c: '#2f9a8c', c2: '#c9fff0', kind: 5, p: [Math.cos(a) * r, 1, Math.sin(a) * r], r: [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4] });
      s.b.add(blob(1, 0.5, i, true), { c: '#6d6f68', c2: '#9ea093', p: [Math.cos(a) * (r + 0.7), 0.2, Math.sin(a) * (r + 0.7)], s: 0.7 });
    }
    s.solid(0, 0, 2, 0, 4);
  } else if (id === 'forge') {
    hall(s, { w: 7, d: 5.5, floors: 1, pal: { ...P, roof: '#3a3436', roof2: '#6e5f5a' }, plinth: 0.4 });
    s.b.box(1.5, 5.5 + lv, 1.5, { c: '#6b6660', kind: 3, uv: 3, p: [4.6, 2.6, -1] }).box(1, 0.8, 0.2, { c: '#ff6a2a', kind: 5, p: [4.6, 1, -0.2] });
    s.b.box(1.3, 0.35, 0.55, { c: '#4c5258', p: [-1.6, 0.95, 5.2] }).box(0.5, 0.8, 0.45, { c: '#5a4030', p: [-1.6, 0.4, 5.2] });
    for (let i = 0; i < lv + 2; i++) s.b.box(0.09, 1.7, 0.03, { c: '#b9c9cc', p: [1 + i * 0.45, 1.1, 4.9], r: [-0.2, 0, 0] });
    s.solid(4.6, -1, 0.9, 0.9, 6);
  } else if (id === 'ward') {
    const n = 3 + lv;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const x = Math.cos(a) * 3.2;
      const z = Math.sin(a) * 3.2;
      s.b.add(new THREE.CylinderGeometry(0.28, 0.5, 3 + lv * 0.5, 4), { c: '#5b6470', c2: '#9aa6ae', p: [x, 1.6, z], r: [0, a, 0] });
      s.b.box(0.12, 1.8, 0.86, { c: '#7fe0ff', kind: 5, p: [x, 1.7, z], r: [0, -a, 0] });
      s.solid(x, z, 0.5, 0, 3);
    }
    s.b.add(new THREE.TorusGeometry(3.2, 0.09, 4, 32), { c: '#7fe0ff', kind: 5, p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0] });
  }
  if (id !== 'vein' && id !== 'ward' && id !== 'garden') for (const q of [-1, 1]) lantern(s, q * 1.6, 2.7, 4.4);
}
