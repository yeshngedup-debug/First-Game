import * as THREE from 'three';
import { clamp, hash2, Rng, TAU } from '../core/math';
import { gate, giantSword, hall, house, HOUSES, isleEdge, isleGeo, isleTop, lampPost, lantern, RUIN_PAL, SECT_PAL, shrine, Site, stall, TEAL, VILLAGE_PAL, WARM, well, type Lamp, type HouseKind, type Platform, type Solid } from './architecture';
import { Flora, TREES, type TreeKind, type TreeModels } from './flora';
import { Heightfield } from './heightfield';
import { GATE, HEART, ISLES, LAKE, PLOTS, RIFT, SECT, SHRINES, VILLAGE, ZONES } from './layout';
import { blob, boulder, crystal, Builder, leafMat, propMat, qiMat, U, uploadWorld } from './materials';
import { useWolf } from '../entities/beasts';
import { SWORDS } from '../entities/humanoid';
import { PROWL_BONES } from '../entities/prowl';
import { loadCreature, loadModel, type Model } from './models';
import { banner, barrel, basket, bench, clothRack, crate, crystals, ding, dummy, handcart, herb, jar, lion, obelisk, potPlant, sacks, stoneLantern, weaponRack, woodpile } from './props';
import { Sky } from './sky';
import { makeCloudSea, makeLake, Terrain } from './terrain';

/** Close-up detail of one site, shaped the first time it is needed or when the game is idle. */
interface Fine {
  site: Site;
  main: THREE.Mesh;
  mesh: THREE.Mesh | null;
}
interface Landmark {
  mesh: THREE.Mesh;
  far: number;
  /** The full shape, and the lighter one that replaces it at a distance. */
  shapes?: [THREE.BufferGeometry, THREE.BufferGeometry];
}

/** Sculpted models are optional: without `src/assets/waystone.glb` the waystones are built in code. */
const MODELS = import.meta.glob<string>('../assets/*.glb', { query: '?url', import: 'default', eager: true });
/** How the waystone model stands: its height in metres, the turn that sets its pillars left and right, and how deep its foot sits. */
const WAYSTONE_H = 4.707;
const WAYSTONE_TURN = 0;
const WAYSTONE_SINK = -0.36;
const TEASET_H = 2.164;
// Length of each sword, and how far its pommel lies below the grip.
const SWORD = { ride: [2.968, -0.348], hand: [2.964 / 2.35, -0.344 / 2.35] } as const;
const SECTGATE_H = 9.526;
const SECTGATE_SINK = -0.365;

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
  private sectMeshes = new Map<string, { lv: number; mesh: THREE.Mesh; fine: Fine; solids: Solid[]; plats: Platform[]; lamps: Lamp[]; pal: boolean }>();
  private orbs: { id: string; mesh: THREE.Mesh; y: number }[] = [];
  private lamps: Lamp[] = [];
  private riftFx: THREE.Mesh[] = [];
  private meadow!: THREE.InstancedMesh;

  async load(progress: (p: number, label: string) => void) {
    // Fetched while the land is being raised, so it costs no extra wait.
    const waystone = loadModel(MODELS['../assets/waystone.glb'], WAYSTONE_H, WAYSTONE_TURN);
    const teaset = loadModel(MODELS['../assets/teaset.glb'], TEASET_H);
    const sectgate = loadModel(MODELS['../assets/sectgate.glb'], SECTGATE_H);
    const blades = (['ride', 'hand'] as const).map(async (k) => {
      const m = await loadModel(MODELS[k === 'ride' ? '../assets/flysword.glb' : '../assets/sword.glb'], SWORD[k][0]);
      if (m) {
        m.geo.translate(0, SWORD[k][1], 0);
        // Spirit steel gives off a little light of its own, so the blade never goes dark from below.
        m.mat.emissiveMap = m.mat.map;
        m.mat.emissive.set('#6c7f79');
      }
      SWORDS[k] = m;
    });
    const wolf = loadCreature(MODELS['../assets/wolf.glb'], PROWL_BONES).then(useWolf);
    const homes = Promise.all((Object.keys(HOUSES) as HouseKind[]).map(async (k) => [k, await loadModel(MODELS[`../assets/${k}.glb`])] as const));
    const trees = Promise.all((Object.keys(TREES) as TreeKind[]).map(async (k) => [k, await loadModel(MODELS[`../assets/${k}.glb`])] as const));
    await this.hf.generate((p) => progress(p * 0.78, 'Raising the mountains'));
    uploadWorld(this.hf);
    await wolf;
    progress(0.8, 'Gathering the clouds');
    await new Promise((r) => setTimeout(r, 0));
    this.sky = new Sky();
    this.terrain = new Terrain(this.hf);
    progress(0.86, 'Planting ten thousand trees');
    await new Promise((r) => setTimeout(r, 0));
    this.flora = new Flora(this.hf, Object.fromEntries(await trees) as TreeModels);
    this.group.add(this.sky.group, this.terrain.group, this.flora.group, makeCloudSea(), makeLake());
    progress(0.93, 'Hanging the lanterns');
    await new Promise((r) => setTimeout(r, 0));
    this.village(Object.fromEntries(await homes));
    this.sectGrounds(await sectgate);
    this.landmarks();
    this.isles();
    this.shrines(await waystone);
    this.teaCorners(await teaset);
    this.farPeaks();
    await Promise.all(blades);
  }

  /** How far the small carved work is drawn, set by the graphics level. */
  fineR = 70;
  /** True while nothing is being played, when a slow frame goes unnoticed. */
  idle = true;
  private fines = new Set<Fine>();
  private addSite(s: Site, far = 520) {
    const mesh = s.mesh();
    this.group.add(mesh);
    if (!s.f.empty) this.fines.add({ site: s, main: mesh, mesh: null });
    this.marks.push({ mesh, far });
    this.solids.push(...s.solids);
    this.plats.push(...s.plats);
    this.lamps.push(...s.lamps);
  }

  private village(models: Record<string, Model | null>) {
    const s = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
    const V = VILLAGE_PAL;
    const houses: [number, number, number, number, number, HouseKind][] = [
      [-32, -22, 0.9, 8, 6, 'cottage'], [-38, 8, 1.6, 9, 6, 'farmhouse'], [-28, 34, 2.3, 7, 6, 'cottage'], [2, 44, 3.1, 11, 7, 'manor'],
      [32, 32, -2.2, 8, 6, 'farmhouse'], [42, 2, -1.5, 9, 6, 'cottage'], [34, -28, -0.8, 8, 6, 'farmhouse'],
    ];
    houses.forEach(([x, z, r, w, d, kind], i) => {
      const model = models[kind];
      const stretch = w / HOUSES[kind][0];
      if (model) this.place(kind, model, VILLAGE.x + x, VILLAGE.h, VILLAGE.z + z, r, 520, stretch);
      const q = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
      q.at(x, 0, z, r, () => {
        if (model) house(q, kind, stretch);
        else hall(q, { w, d, pal: V, floors: i === 3 ? 2 : 1, plinth: 0.45 });
        // Every household keeps its own things along the side walls and by the step.
        const e = w / 2 + 1.75;
        const back = -d / 2;
        const f = d / 2 + 1.75;
        // Keep the lakeward house clear of the road beside it.
        const side = i % 2 && i !== 1 ? 1 : -1;
        if (i % 3 === 0) {
          woodpile(q, side * e, back + 1.6, Math.PI / 2);
          barrel(q, side * e, back + 3.2);
          jar(q, side * (e - 0.1), back + 4);
        } else if (i % 3 === 1) {
          crate(q, side * e, back + 1.2, 0.1);
          crate(q, side * e, back + 2.05, -0.15, 0.6);
          sacks(q, side * (e + 0.1) - 0.25, back + 3.4);
        } else {
          jar(q, side * e, back + 1, 1.25, '#4a5a5a');
          jar(q, side * (e + 0.15), back + 1.8);
          barrel(q, side * e, back + 2.8, 0.9);
          basket(q, side * e, back + 3.7, '#c0432e', '#ef8a4a');
        }
        if (i % 2) clothRack(q, 0, back - 3, 0.1);
        else if (i) handcart(q, -side * (e + 0.9), 0.4, Math.PI / 2 + 0.3);
        potPlant(q, side * (w / 2 + 0.6), f, i % 2 ? '#ee86a8' : '');
        basket(q, -side * (w / 2 + 0.3), f, '#7d9a3c', '#c8d880');
        bench(q, side * w * 0.36, f + 0.1, 0);
      });
      this.addSite(q);
    });
    // Each its own site, so close-up detail loads piece by piece.
    const put = (x: number, z: number, r: number, fn: (q: Site) => void) => {
      const q = new Site(VILLAGE.x, VILLAGE.h, VILLAGE.z);
      q.at(x, 0, z, r, () => fn(q));
      this.addSite(q);
    };
    put(-17, -54, 0.3, (q) => gate(q, 7, V));
    put(3, 4, 0, (q) => well(q));
    put(-13, -14, 0.7, (q) => stall(q, '#b5493a'));
    put(15, -14, -0.7, (q) => stall(q, '#3f7f78'));
    put(18, 16, -2.3, (q) => stall(q, '#c98f3a'));
    for (const [x, z] of [[-18, -34], [2, -30], [-20, 7], [24, 0], [-10, 24], [14, 28]]) s.at(x, 0, z, (x * z) % 6, () => lampPost(s));
    this.addSite(s);
  }

  private sectGrounds(portal: Model | null) {
    const s = new Site(SECT.x, SECT.h, SECT.z);
    s.at(GATE[0], 0, GATE[1], GATE[2], () => {
      gate(s, 8, SECT_PAL, !!portal);
      for (const q of [-1, 1]) lion(s, q * 8.6, 2.2, 0);
    });
    if (portal) this.place('sectgate', portal, SECT.x + GATE[0], SECT.h + SECTGATE_SINK, SECT.z + GATE[1], GATE[2], 700);
    // Stone lanterns pace the walk from the gate to the court.
    s.at(0, 0, 0, 0, () => {
      for (const t of [0.5, 0.72]) for (const q of [-1, 1]) {
        const [dx, dz] = [GATE[0] - HEART[0], GATE[1] - HEART[1]];
        const len = Math.hypot(dx, dz);
        stoneLantern(s, HEART[0] + dx * t + (dz / len) * q * 3.3, HEART[1] + dz * t - (dx / len) * q * 3.3);
      }
    });
    // Dais for the heart crystal.
    s.at(HEART[0], 0, HEART[1], 0, () => {
      s.b.cyl(6.6, 7, 0.5, 24, { c: '#b7b2a2', kind: 3, uv: 14, p: [0, 0.05, 0] }).cyl(4.4, 4.8, 0.45, 24, { c: '#c7c2b0', kind: 3, uv: 10, p: [0, 0.4, 0] });
      // Plain risers; the paving pattern belongs on top.
      s.b.cyl(6.61, 7.01, 0.5, 24, { c: '#8f8a7b', c2: '#bdb8a8', p: [0, 0.05, 0] }, true).cyl(4.41, 4.81, 0.45, 24, { c: '#9d9888', c2: '#cdc8b8', p: [0, 0.4, 0] }, true);
      s.b.add(new THREE.TorusGeometry(5.7, 0.07, 4, 40), { c: '#d9a94e', p: [0, 0.33, 0], r: [Math.PI / 2, 0, 0] });
      // Lotus plinth under the crystal.
      s.b.cyl(1.25, 1.5, 0.32, 16, { c: '#a8a392', c2: '#cfcab8', kind: 3, uv: 4, p: [0, 0.78, 0] }).cyl(0.8, 1.05, 0.42, 16, { c: '#8f8a7c', c2: '#c9c4b2', p: [0, 1.14, 0] });
      s.b.add(new THREE.TorusGeometry(1.27, 0.045, 5, 24), { c: '#d9a94e', p: [0, 0.95, 0], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 20; i++) {
        const a = (i * TAU) / 10 + (i > 9 ? 0.31 : 0);
        const q = i > 9 ? 1 : 0;
        const petal = new THREE.SphereGeometry(1, 8, 8);
        const pp = petal.attributes.position;
        for (let v = 0; v < pp.count; v++) {
          // Broad at the base, drawn to a point that curls outward.
          const t = (pp.getY(v) + 1) / 2;
          pp.setXYZ(v, pp.getX(v) * 0.05 + t * t * 0.2, t, pp.getZ(v) * (1 - t * t * 0.6));
        }
        petal.computeVertexNormals();
        s.b.add(petal, { c: '#7fb3a2', c2: '#f6dfe0', p: [Math.cos(a) * (0.72 + q * 0.2), 1.12 - q * 0.1, Math.sin(a) * (0.72 + q * 0.2)], s: [1, 0.5 - q * 0.12, 0.23], r: [0, -a, 0] });
      }
      s.plat(0, 0, 4.7, 4.7, 0.3);
      s.plat(0, 0, 3.1, 3.1, 0.62);
      s.solid(0, 0, 1.4, 0, 3);
    });
    // Bare foundations show where halls can rise.
    for (const id of Object.keys(PLOTS)) {
      const [x, z, r] = PLOTS[id];
      s.at(x, 0, z, r, () => {
        const w = id === 'hall' ? 17 : 9;
        s.b.box(w, 0.3, id === 'hall' ? 11 : 8, { c: '#9d9886', kind: 3, p: [0, 0.02, 0] });
        for (const q of [-1, 1]) s.b.box(0.5, 0.8, 0.5, { c: '#aaa592', p: [q * (w / 2 - 0.4), 0.3, 3.4] });
      });
    }
    for (const [x, z] of [[-14, -14], [14, -14], [23, 13], [-16, 22], [32, 26]]) s.at(x, 0, z, 1, () => lampPost(s));
    this.addSite(s, 900);

    this.heart = new THREE.Group();
    const hb = new Builder();
    const jade = { c: '#0c8f88', c2: '#7dffe4', kind: 7 };
    hb.add(crystal(1), { ...jade, s: [0.62, 1.75, 0.62] });
    // Lesser points lean out from the root of the great one.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + 0.3;
      const k = 0.55 + (i % 3) * 0.14;
      hb.add(crystal(i + 2), { ...jade, s: [0.27, k, 0.27], p: [Math.cos(a) * 0.5, -0.72 + k * 0.3, Math.sin(a) * 0.5], r: [Math.sin(a) * 0.5, i, -Math.cos(a) * 0.5] });
    }
    for (let i = 0; i < 6; i++) hb.add(crystal(i + 9), { ...jade, s: [0.09, 0.24, 0.09], p: [Math.cos((i * TAU) / 6) * 1.5, -0.3 + (i % 2) * 0.7, Math.sin((i * TAU) / 6) * 1.5], r: [0.2, i, 0.15] });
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
        this.fines.delete(cur.fine);
        if (cur.fine.mesh) {
          this.group.remove(cur.fine.mesh);
          cur.fine.mesh.geometry.dispose();
        }
        this.sectMeshes.delete(id);
      }
      if (!lv) continue;
      const s = new Site(SECT.x, SECT.h, SECT.z);
      const [x, z, r] = PLOTS[id];
      s.at(x, 0.15, z, r, () => buildSect(s, id, lv));
      const mesh = s.mesh();
      this.group.add(mesh);
      const fine: Fine = { site: s, main: mesh, mesh: null };
      this.fines.add(fine);
      this.sectMeshes.set(id, { lv, mesh, fine, solids: s.solids, plats: s.plats, lamps: s.lamps, pal: true });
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
        // The pier ends where the bank rises to meet it.
        if (g(-295 + t * 26, 467 - t * 12) > LAKE.level + 0.7) break;
        s.at(5 + t * 26, 0.55, -3 - t * 12, 0.43, () => {
          s.b.box(3.6, 0.14, 2, { c: i % 2 ? '#8a6242' : '#7a5538', p: [0, 0.15, 0] });
          s.b.cyl(0.12, 0.12, 5, 5, { c: '#4d3426', p: [1.4, -2.2, 0.9] }).cyl(0.12, 0.12, 5, 5, { c: '#4d3426', p: [1.4, -2.2, -0.9] });
          s.plat(0, 0, 1.9, 1.05, 0.22);
        });
      }
    }, 600, LAKE.level);
    one(-528, 72, (s) => s.at(0, 0, 0, 0.8, () => hall(s, { w: 6, d: 5, pal: { ...VILLAGE_PAL, wall: '#b9a56a', roof: '#6d6a44', roof2: '#a39a62' }, plinth: 0.5 })));
    one(462, 224, (s) => s.at(0, 0, 0, -0.6, () => hall(s, { w: 7, d: 7, pal: { ...SECT_PAL, roof: '#4a2a26', roof2: '#8a4a36' }, open: true, floors: 2, plinth: 0.8 })));
    one(-606, -339, (s) => giantSword(s, 96), 1600);
    one(70, -460, (s) => {
      s.at(0, 0, 0, 0.3, () => hall(s, { w: 10, d: 10, pal: RUIN_PAL, floors: 5, plinth: 1.2 }));
      for (let i = 0; i < 6; i++) s.b.add(boulder(2, i), { c: '#8b98a4', c2: '#eef4f8', kind: 6, p: [Math.cos(i) * 11, 0.2, Math.sin(i) * 11], s: 1 + (i % 3) * 0.6 });
    }, 1300);
    // The demon rift: a broken black arch around a tear in the air.
    one(RIFT.x, RIFT.z, (s) => {
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * (0.02 + (i / 11) * 0.96);
        if (i === 7) continue;
        s.b.add(boulder(2, i), { c: '#2c2026', c2: '#6a3f4a', kind: 6, p: [Math.cos(a) * 9, Math.sin(a) * 12 + 0.4, 0], s: [1.7, 2.1, 1.7], r: [0, i, a] });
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
      const q = new Site(x, this.hf.at(x, z), z);
      q.at(0, 0, 0, rng.range(0, 6), () => lampPost(q));
      lamps.solids.push(...q.solids);
      this.addSite(q, 420);
      placed++;
    }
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
      for (const [x, y, z, s] of [[-1.3, 4.3, 0.6, 1.5], [1.4, 4.6, -0.5, 1.6], [0.1, 5.7, 0, 1.9], [0.5, 4.4, 1.3, 1.2]]) b.add(blob(1, 0.4, x * 9), { c: '#ee86a8', c2: '#fff1f2', kind: 4, p: [x, y, z], s: [s, s * 0.72, s], sway: 0.1 });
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

  /** Table, stools and folding screen: by the village well, and in the maple pavilion. */
  private teaCorners(set: Model | null) {
    if (!set) return;
    // Place, turn, and the height of the floor above the ground.
    for (const [x, z, r, up] of [[57.6, 429.6, 2.4, 0], [462, 224, -0.6, 0.87]]) {
      const y = this.hf.at(x, z);
      this.place('teaset', set, x, y + up, z, r, 130);
      const s = new Site(x, y, z);
      s.at(0, 0, 0, r, () => {
        s.solid(0, 0.5, 0.48, 0.48, up + 0.57);
        for (const q of [-1, 1]) s.solid(q * 0.98, 0.48, 0.24, 0.24, up + 0.52);
        s.solid(0, -0.56, 0.88, 0.2, up + 2.1);
      });
      this.solids.push(...s.solids);
    }
  }

  /** Stands a sculpted model in the world, hidden beyond `far` metres. */
  private place(name: string, model: Model, x: number, y: number, z: number, turn: number, far: number, stretch = 1) {
    const body = new THREE.Mesh(model.geo, model.mat);
    body.name = name;
    body.position.set(x, y, z);
    body.rotation.y = turn;
    body.scale.x = stretch;
    body.castShadow = body.receiveShadow = true;
    body.updateMatrixWorld();
    body.matrixAutoUpdate = false;
    this.group.add(body);
    this.marks.push({ mesh: body, far, shapes: model.far && [model.geo, model.far] });
  }

  private shrines(stone: Model | null) {
    // A cut jade bead held in crossed bronze rings: dull stone until someone wakes it.
    const bead = (lit: boolean) => {
      const b = new Builder().add(crystal(4), lit ? { c: '#12a596', c2: '#a8fff0', kind: 7, s: [0.33, 0.52, 0.33] } : { c: '#5f6c6a', c2: '#9aa8a2', s: [0.31, 0.5, 0.31] });
      const ring = lit ? { c: '#d9b066', c2: '#ffe6a8' } : { c: '#7d6a48', c2: '#a08a60' };
      b.add(new THREE.TorusGeometry(0.62, 0.028, 5, 28), { ...ring, r: [1.2, 0.3, 0] }).add(new THREE.TorusGeometry(0.7, 0.024, 5, 28), { ...ring, r: [1.75, -0.5, 0] });
      if (lit) for (let i = 0; i < 4; i++) b.add(crystal(i + 6), { c: '#6fe8d2', c2: '#eafff8', kind: 5, s: [0.05, 0.13, 0.05], p: [Math.cos((i * TAU) / 4) * 0.66, (i % 2) * 0.3 - 0.15, Math.sin((i * TAU) / 4) * 0.66] });
      return b.build();
    };
    const orbGeo = bead(true);
    const dimGeo = bead(false);
    for (const q of SHRINES) {
      const y = this.ground(q.x, q.z, q.id === 'isle' ? 400 : 200);
      const all = new Site(q.x, y, q.z);
      all.at(0, 0, 0, q.x * 0.1, () => shrine(all, !!stone));
      this.addSite(all, 500);
      if (stone) {
        this.place('waystone', stone, q.x, y + WAYSTONE_SINK, q.z, q.x * 0.1, 500);
      }
      const mesh = new THREE.Mesh(dimGeo, propMat);
      mesh.userData.lit = orbGeo;
      mesh.position.set(q.x, y + 2.3, q.z);
      this.group.add(mesh);
      this.orbs.push({ id: q.id, mesh, y: y + 2.3 });
    }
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

  private near: { l: Lamp; d: number }[] = [];
  private crystalLamp: Lamp = { x: SECT.x + HEART[0], y: SECT.h + 4.2, z: SECT.z + HEART[1], r: 19, c: TEAL };
  /** Give the shaders the six nearest lamps, each fading out before another takes its place. */
  private light(at: THREE.Vector3) {
    const near = this.near;
    near.length = 0;
    const add = (l: Lamp) => {
      const d = Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z);
      if (d < 110) near.push({ l, d });
    };
    this.lamps.forEach(add);
    for (const m of this.sectMeshes.values()) m.lamps.forEach(add);
    if (this.heart.visible) add(this.crystalLamp);
    near.sort((a, b) => a.d - b.d);
    const end = Math.min(110, near[6]?.d ?? 110);
    for (let i = 0; i < 6; i++) {
      const q = near[i];
      const k = q ? clamp((end - q.d) / (end * 0.18)) * (q.l.c === WARM ? 0.94 + 0.06 * Math.sin(U.uTime.value * 7 + q.l.x) : 1) : 0;
      if (q) U.uLampP.value[i].set(q.l.x, q.l.y, q.l.z, q.l.r);
      if (q) U.uLampC.value[i].set(q.l.c[0], q.l.c[1], q.l.c[2]).multiplyScalar(k);
      else U.uLampC.value[i].set(0, 0, 0);
    }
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
      const geo = l.shapes?.[0] ?? l.mesh.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const bs = geo.boundingSphere!;
      const cx = l.mesh.position.x + bs.center.x;
      const cz = l.mesh.position.z + bs.center.z;
      const away = Math.hypot(cx - cam.position.x, cz - cam.position.z) - bs.radius;
      l.mesh.visible = away < l.far;
      if (l.shapes) l.mesh.geometry = l.shapes[away < this.fineR ? 0 : 1];
    }
    let next: Fine | null = null;
    let nd = Infinity;
    for (const f of this.fines) {
      const p = f.main.position;
      const bs = f.main.geometry.boundingSphere!;
      const d = Math.hypot(p.x + bs.center.x - cam.position.x, p.y + bs.center.y - cam.position.y, p.z + bs.center.z - cam.position.z) - bs.radius;
      if (f.mesh) f.mesh.visible = d < this.fineR;
      else if (d < nd) {
        nd = d;
        next = f;
      }
    }
    // At most one site a frame: at once when it is wanted, otherwise in the title screen's spare time.
    if (next && (nd < this.fineR + 25 || this.idle)) {
      next.mesh = next.site.fine();
      if (next.mesh) {
        next.mesh.visible = nd < this.fineR;
        this.group.add(next.mesh);
      } else this.fines.delete(next);
    }
    for (const o of this.orbs) {
      o.mesh.rotation.y = t;
      o.mesh.position.y = o.y + Math.sin(t * 1.6) * 0.09;
    }
    if (U.uNight.value > 0.02) this.light(focus);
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
    const f = 4 + lv * 0.25 + 3.9;
    for (const q of [-1, 1]) {
      ding(s, q * 4.4, f, 0.8, false);
      potPlant(s, q * (6.2 + lv * 0.5), f - 0.9, '#ee86a8');
    }
    // Colours of the sect, flown round the court. Placed from the sect's centre.
    for (const [x, z, r] of [[-15.5, 14, 0.4], [16, -6, -0.3], [-16.5, -4, 0.2], [12.5, -17.5, 0]]) s.at(x, 0, z, 0, () => banner(s, 0, 0, r));
  } else if (id === 'alchemy') {
    hall(s, { w: 7.5, d: 5.5, floors: lv > 1 ? 2 : 1, pal: P });
    ding(s, -2.9, 6);
    if (lv > 1) ding(s, 2.9, 6);
    if (lv > 2) ding(s, 5.9, 3.4, 0.7);
    for (let i = 0; i < 4; i++) jar(s, -5.6 + (i % 2) * 0.6, -1.6 + Math.floor(i / 2) * 0.65, 0.8 + (i % 3) * 0.15, ['#4a5a5a', '#6a4a3a', '#5a4a6a'][i % 3]);
    basket(s, -5.5, 0.6, '#3f8a4c', '#a8e07a');
    basket(s, -5.5, 1.5, '#c0303a', '#ff8a7a');
    crate(s, 5.6, -1.6, 0.2);
  } else if (id === 'pavilion') {
    hall(s, { w: 6.5, d: 6.5, floors: lv, pal: P, open: true, plinth: 0.8 });
    s.b.cyl(1.7, 1.75, 0.05, 28, { c: '#8a2f2a', c2: '#b8483a', p: [0, 0.9, 0] });
    for (const r of [1.25, 1.6]) s.f.add(new THREE.TorusGeometry(r, 0.025, 4, 36), { c: '#d9b066', p: [0, 0.935, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.4] });
    // Scroll table with brush, inkstone and open manual, and four cushions.
    s.b.box(1.3, 0.09, 0.75, { c: '#5a2c20', kind: 9, p: [0, 1.3, 0] });
    for (const q of [-1, 1]) {
      s.f.box(0.1, 0.4, 0.66, { c: '#5a2c20', kind: 9, p: [q * 0.55, 1.08, 0] }).cyl(0.045, 0.045, 0.6, 8, { c: '#efe4c8', p: [q * 0.28, 1.39, 0], r: [Math.PI / 2, 0, 0] });
      for (const e of [-1, 1]) s.b.cyl(0.3, 0.33, 0.13, 14, { c: '#2f6a68', c2: '#5aa89a', p: [q * 1.15, 0.99, e * 0.62] });
    }
    s.f.box(0.54, 0.012, 0.52, { c: '#f6eed8', p: [0, 1.352, 0] });
    for (let k = 0; k < 5; k++) s.f.box(0.02, 0.006, 0.4, { c: '#3a322c', p: [-0.2 + k * 0.1, 1.362, 0] });
    s.f.cyl(0.05, 0.06, 0.12, 9, { c: '#5a7a86', p: [0.52, 1.4, -0.24] }).cyl(0.008, 0.012, 0.3, 5, { c: '#8a5e3e', p: [0.52, 1.55, -0.24], r: [0.2, 0, 0.2] }).box(0.16, 0.04, 0.12, { c: '#2a2a2e', p: [0.5, 1.36, 0.16] });
  } else if (id === 'quarters') {
    const pal = { ...P, roof: '#39454f', roof2: '#6f8086' };
    hall(s, { w: 11, d: 5, floors: Math.min(lv, 2), pal, plinth: 0.5 });
    clothRack(s, -8.2, -0.6, Math.PI / 2);
    woodpile(s, 7.2, -1.4, Math.PI / 2);
    barrel(s, 7.2, 0.2);
    bench(s, 3.4, 4.6, 0);
    if (lv > 2) s.at(-42 + 0.01, 0.15, 33, Math.PI / 2, () => hall(s, { w: 7, d: 5, pal, plinth: 0.5 }));
    // Practice yard between the quarters and the hall.
    s.at(-23, 0.02, -22, 0.7, () => {
      for (let i = 0; i < Math.min(4, lv + 1); i++) dummy(s, -2.2 + i * 1.5, 0, 0);
      weaponRack(s, 0, -2.6, 0, 6);
    });
  } else if (id === 'garden') {
    const rows = 2 + lv;
    for (let r = 0; r < rows; r++) {
      const z = -3.4 + r * 1.55;
      s.b.box(8, 0.3, 0.95, { c: '#7a5236', kind: 9, p: [0, 0.15, z] }).box(7.86, 0.1, 0.8, { c: '#3a2a1e', c2: '#4f3a28', p: [0, 0.3, z] });
      for (let i = 0; i < 26; i++) s.f.ball(0.09, 0, { c: '#3a2a1e', c2: '#5f4632', p: [-3.8 + i * 0.304, 0.34, z + (hash2(i, r) - 0.5) * 0.6], s: [1.2, 0.5, 1] });
      for (let i = 0; i < 10; i++) for (const e of [-0.2, 0.2]) herb(s, -3.6 + i * 0.8 + (e > 0 ? 0.3 : 0), 0.33, z + e, r % 3, i * 1.7 + e);
      s.f.box(0.05, 0.6, 0.05, { c: '#7a5236', kind: 9, p: [-4.2, 0.4, z] }).box(0.34, 0.22, 0.03, { c: '#cfae78', kind: 9, p: [-4.2, 0.72, z + 0.03] });
    }
    const zz = -4.1 + rows * 1.55;
    for (const q of [-1, 1]) {
      const n = Math.ceil((zz + 4) / 1.5);
      for (let i = 0; i <= n; i++) s.b.cyl(0.07, 0.08, 1.1, 7, { c: '#7a5538', kind: 9, p: [q * 4.7, 0.5, -4.2 + (i / n) * (zz + 4.2)] });
      for (const y of [0.45, 0.85]) s.b.cyl(0.045, 0.045, zz + 4.4, 7, { c: '#9aa05a', p: [q * 4.7, y, (zz - 4.2) / 2], r: [Math.PI / 2, 0, 0] });
    }
    barrel(s, 5.5, -3.2);
    basket(s, 5.5, -2.2, '#3f8a4c', '#a8e07a');
  } else if (id === 'vein') {
    for (let i = 0; i < 5 + lv * 2; i++) {
      const a = i * 2.4;
      const r = i ? 0.9 + i * 0.27 : 0;
      crystals(s, Math.cos(a) * r, Math.sin(a) * r, (i ? 0.8 + ((i * 7) % 5) * 0.14 : 1.5) + lv * 0.1, i + 1);
    }
    s.solid(0, 0, 2, 0, 4);
    s.lamp(0, 1.8, 0, 12, TEAL);
    // Miners' corner.
    handcart(s, 4.6, 2.6, 0.5);
    crate(s, -4.6, 2.4, 0.4);
    for (const q of [0, 1]) s.f.cyl(0.03, 0.035, 1.1, 6, { c: '#8a5e3e', kind: 9, p: [-4 + q * 0.3, 0.55, 2.9], r: [0.25, 0, q * 0.3 - 0.1] }).box(0.6, 0.06, 0.06, { c: '#4c5258', p: [-4 + q * 0.3 - q * 0.12, 1.06, 3.04], r: [0, 0.3, 0.1] });
  } else if (id === 'forge') {
    hall(s, { w: 7, d: 5.5, floors: 1, pal: { ...P, roof: '#3a3436', roof2: '#6e5f5a' }, plinth: 0.4 });
    s.b.box(1.7, 2.2, 1.7, { c: '#7a746a', kind: 3, p: [5, 1.1, -0.6] }).box(1.15, 4 + lv, 1.15, { c: '#6b6660', kind: 3, p: [5, 3.2 + lv / 2, -0.7] }).box(1.35, 0.2, 1.35, { c: '#8f8a7b', p: [5, 5.2 + lv, -0.7] });
    // Hearth mouth, coals and flame.
    s.b.box(1, 0.9, 0.1, { c: '#1a1412', p: [5, 0.95, 0.26] }).box(0.9, 0.24, 0.16, { c: '#ff6a2a', c2: '#ffb04a', kind: 5, p: [5, 0.62, 0.28] });
    for (let i = 0; i < 9; i++) s.f.add(boulder(1, i), { c: i % 3 ? '#2a2422' : '#ff7a2a', kind: i % 3 ? 6 : 5, p: [4.6 + (i % 5) * 0.2, 0.76, 0.34 + (i % 2) * 0.08], s: 0.1 });
    for (let i = 0; i < 4; i++) s.f.add(new THREE.ConeGeometry(0.11, 0.5, 5), { c: '#ff6a2a', c2: '#ffe08a', kind: 5, p: [4.65 + i * 0.23, 0.98, 0.33], sway: 0.03 });
    for (const q of [-1, 1]) s.f.box(0.2, 1.1, 0.24, { c: '#a39d8c', kind: 3, p: [5 + q * 0.62, 0.9, 0.3] });
    s.f.box(1.5, 0.22, 0.3, { c: '#a39d8c', p: [5, 1.5, 0.3] });
    // Anvil on its stump, hammer and glowing blank on top, quench trough beside it.
    s.b.cyl(0.36, 0.42, 0.55, 12, { c: '#6a4a36', kind: 9, p: [-1.9, 0.28, 5.6] }).box(0.36, 0.2, 0.3, { c: '#3c4146', p: [-1.9, 0.65, 5.6] }).box(0.8, 0.2, 0.36, { c: '#4c5258', c2: '#7f8890', p: [-1.9, 0.84, 5.6] }).add(new THREE.ConeGeometry(0.17, 0.5, 9), { c: '#4c5258', c2: '#7f8890', p: [-1.28, 0.86, 5.6], r: [0, 0, -Math.PI / 2] });
    s.f.box(0.6, 0.03, 0.07, { c: '#ff8a3a', c2: '#ffd08a', kind: 5, p: [-1.85, 0.96, 5.62], r: [0, 0.2, 0] }).cyl(0.025, 0.03, 0.5, 6, { c: '#8a5e3e', p: [-2.05, 1.0, 5.45], r: [0, 0.7, 1.5] }).box(0.12, 0.13, 0.24, { c: '#3a3e42', p: [-1.84, 1.03, 5.27], r: [0, 0.7, 0] });
    s.b.box(1.3, 0.45, 0.6, { c: '#7a5236', kind: 9.5, p: [-3.7, 0.25, 5.4] }).box(1.18, 0.02, 0.48, { c: '#2a5a64', p: [-3.7, 0.46, 5.4] });
    s.solid(-1.9, 5.6, 0.5, 0, 1.2);
    s.solid(-3.7, 5.4, 0.7, 0.35, 0.8);
    weaponRack(s, 2, 5, 0, Math.min(7, lv + 3));
    barrel(s, 6.5, 0.6);
    woodpile(s, 6.9, -1.6, Math.PI / 2);
    s.solid(5, -0.6, 0.95, 0.95, 6);
    s.lamp(5, 1.2, 1, 8);
  } else if (id === 'ward') {
    const n = 3 + lv;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      obelisk(s, Math.cos(a) * 3.2, Math.sin(a) * 3.2, 2.6 + lv * 0.45, -a);
      // Links of light and bronze chain between neighbours.
      const b = ((i + 1) / n) * TAU;
      for (let k = 1; k < 9; k++) {
        const t = k / 9;
        const x = Math.cos(a) * 3.2 * (1 - t) + Math.cos(b) * 3.2 * t;
        const z = Math.sin(a) * 3.2 * (1 - t) + Math.sin(b) * 3.2 * t;
        s.f.add(new THREE.TorusGeometry(0.1, 0.024, 4, 9), { c: '#a87c3e', c2: '#d9b066', kind: 11, p: [x, 1.75 - Math.sin(t * Math.PI) * 0.45, z], s: [1.4, 0.8, 1], r: [k % 2 ? Math.PI / 2 : 0, -Math.atan2(Math.sin(b) - Math.sin(a), Math.cos(b) - Math.cos(a)), 0] });
      }
    }
    s.b.cyl(3.9, 4, 0.12, 40, { c: '#8f979c', kind: 6, p: [0, 0.14, 0] });
    for (const r of [3.2, 1.7, 0.7]) s.b.add(new THREE.TorusGeometry(r, 0.05, 4, 40), { c: '#7fe0ff', kind: 5, p: [0, 0.21, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.5] });
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      s.f.box(1.4, 0.03, 0.06, { c: '#7fe0ff', kind: 5, p: [Math.cos(a) * 2.45, 0.22, Math.sin(a) * 2.45], r: [0, -a, 0] });
      for (let k = 0; k < 3; k++) for (const e of (i >> k) & 1 ? [-1, 1] : [0]) s.f.box(0.05, 0.03, (i >> k) & 1 ? 0.16 : 0.42, { c: '#c9f4ff', kind: 5, p: [Math.cos(a) * (1 + k * 0.17) - Math.sin(a) * e * 0.13, 0.22, Math.sin(a) * (1 + k * 0.17) + Math.cos(a) * e * 0.13], r: [0, -a, 0] });
    }
  }
  if (id !== 'vein' && id !== 'ward' && id !== 'garden') for (const q of [-1, 1]) lantern(s, q * 1.6, 2.7, 4.4);
}
