import * as THREE from 'three';
import { bus } from '../core/state';
import { angleDelta, hash2, rnd, Rng, smooth, TAU } from '../core/math';
import type { Game } from '../game';
import { HALF, ISLES, LAKE, offSlope, onSlope, PILLAR, poolsWide, RIMLAND, SECT, SLOPE, TOWN, VILLAGE, WATERS, zone } from '../world/layout';
import { courtAt, SUNKEN } from '../world/heightfield';
import { SUN_TREE } from '../world/places';
import { isleUnder, PALACE, turfAt } from '../world/isles';
import { basin, DEW, growCrops, type Crop, type CropKind, type Layer } from '../world/crops';
import { Reaping, TAKE } from './reaping';

const A = new THREE.Vector3();
const O = new THREE.Object3D();
const S = new THREE.Vector3();
const M = new THREE.Matrix4();
const N = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

type NodeKind = CropKind;
export interface Node {
  kind: NodeKind;
  x: number;
  y: number;
  z: number;
  back: number;
  id: number;
  /** A sect stands on this spot now. */
  under?: boolean;
  /** How much of it has grown again, 0 to 1, or for a chest how far it is shut. */
  ripe: number;
  /** Still shaking from a blow. */
  jolt: number;
  /** How it stands, once somebody has been near it. */
  m?: THREE.Matrix4;
  /** Not in any lake. */
  dry?: boolean;
  /** A chest that turns its lock to whoever wants to open it: from where, how far, and how much of that is done. */
  turn?: { from: number; by: number; k: number };
}
const LABEL: Record<NodeKind, string> = { herb: 'Gather herb', bamboo: 'Cut bamboo', ore: 'Mine ore', lotus: 'Pick lotus', skyjade: 'Take sky jade', peach: 'Pick a peach', soullily: 'Pick the white lily', chest: 'Open chest' };

/** One layer of a kind, as it stands all over the land. */
interface Sown { l: Layer; near: THREE.InstancedMesh; far?: THREE.InstancedMesh }
interface Field { crop: Crop; rest: Sown[]; ripe: Sown[] }
const SIZE: Record<NodeKind, number> = { herb: 1.15, bamboo: 1, ore: 1.1, lotus: 1.15, skyjade: 1.1, peach: 1, soullily: 1.1, chest: 1.1 };
/** Shoots up, a little beyond its size, and settles. */
const sprout = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
/** A lid thrown back: it strikes its chain and falls to rest. */
const open = (k: number) => 1 - Math.exp(-6 * k) * Math.cos(9 * k) * (1 - k);

/** Things to gather: herbs, ore, bamboo, lotus, sky jade and one-time chests. */
export class Nodes {
  list: Node[] = [];
  private scan = 0;
  private fields = {} as Record<NodeKind, Field>;
  /** The dew under a lotus that stands on dry land. */
  private dew: Field['rest'] = [];
  private reaping: Reaping;
  /** Those near enough to be drawn, and how many metres off they were when last counted. */
  private seen: { n: Node; d: number }[] = [];
  /** Growing, shaking or swinging open, and so drawn anew in every picture. */
  private astir = new Set<Node>();
  private clock = 0;

  constructor(private g: Game) {
    const rng = new Rng(1717);
    const hf = g.world.hf;
    const add = (kind: NodeKind, x: number, y: number, z: number) => this.list.push({ kind, x, y, z, back: 0, id: this.list.length, ripe: 1, jolt: 0 });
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
      if (q.grand || q.arena) return;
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
    this.reaping = new Reaping(g);
    const { grown, wild } = g.world.flora;
    const crops = growCrops(grown, wild);
    const raise = (l: Layer, n: number): Sown => {
      const mk = (geo: THREE.BufferGeometry) => {
        const m = new THREE.InstancedMesh(geo, l.mat, n);
        m.castShadow = !!l.shadow;
        if (l.depth) m.customDepthMaterial = l.depth;
        // They stand all over the island, so the whole field has no useful bounds.
        m.frustumCulled = false;
        m.count = 0;
        g.scene.add(m);
        return m;
      };
      return { l, near: mk(l.geo), far: l.far && mk(l.far) };
    };
    for (const k of Object.keys(LABEL) as NodeKind[]) {
      const n = this.list.filter((q) => q.kind === k).length;
      this.fields[k] = { crop: crops[k], rest: crops[k].rest.map((l) => raise(l, n)), ripe: crops[k].ripe.map((l) => raise(l, n)) };
    }
    for (const n of this.list) {
      if (n.kind === 'chest' && g.state.s.chests.includes(n.id)) [n.back, n.ripe] = [1e12, 0];
      if (n.kind === 'lotus') {
        const w = g.world.waterAt(n.x, n.z, n.y + 0.5);
        if (w && Math.abs(w.level - n.y) < 0.9) n.y = w.level;
        else {
          n.dry = true;
          n.y += DEW;
        }
      }
    }
    this.dew = basin(wild).map((l) => raise(l, this.list.filter((n) => n.dry).length));
  }
  /** A sect has levelled the ground, or left it: what grew there is gone or back again, and what grows round it stands higher or lower. */
  settle(at: { x: number; z: number }, on: boolean) {
    for (const n of this.list) {
      const d = Math.hypot(n.x - at.x, n.z - at.z);
      if (d > SECT.r + RIMLAND || n.y > this.g.world.hf.at(n.x, n.z) + 60) continue;
      n.under = on && d < SECT.r + 4;
      // What floats stays on its water.
      if (n.kind !== 'lotus') n.y = this.g.world.hf.at(n.x, n.z);
      n.m = undefined;
    }
    this.stale = true;
  }
  private stale = true;
  private at = new THREE.Vector3(1e9, 0, 0);
  /** How a thing stands: turned its own way, no two of one size, and leaning with the hill. */
  private stand(n: Node) {
    const { hf } = this.g.world;
    const { turn } = n;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, turn ? turn.from + turn.by * smooth(0, 1, turn.k) : n.id * 1.7);
    // What lies on a floor or an isle stands upright, and so does whatever floats.
    if (n.kind !== 'lotus' && Math.abs(hf.at(n.x, n.z) - n.y) < 0.4) {
      const s = hf.slopeAt(n.x, n.z);
      const lean = n.kind === 'bamboo' || n.kind === 'peach' || n.kind === 'soullily' ? 0.15 : n.kind === 'chest' ? 1 : 0.75;
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, A.set(s.nx * lean, s.ny, s.nz * lean).normalize()));
    }
    const k = SIZE[n.kind] * (n.kind === 'chest' ? 1 : 0.88 + hash2(n.id, 77) * 0.24);
    // It hops as it turns.
    const hop = turn ? Math.sin(Math.PI * turn.k) * 0.05 * Math.min(3, Math.abs(turn.by) + 0.6) : 0;
    return new THREE.Matrix4().compose(A.set(n.x, n.y + hop, n.z), q, S.setScalar(k));
  }
  /** Its lid would swing through whoever opened it from behind. */
  private face(n: Node) {
    const p = this.g.player.pos, from = n.turn ? n.turn.from + n.turn.by : n.id * 1.7;
    const by = angleDelta(from, Math.atan2(p.x - n.x, p.z - n.z));
    n.jolt = 1;
    n.turn = { from, by: Math.abs(by) > 0.45 ? by : 0, k: 0 };
    this.astir.add(n);
    this.g.audio.play('rattle');
  }
  /** Only what is near enough to make out is drawn; the island holds hundreds. */
  private draw() {
    const c = this.g.cam.cam.position;
    const all = this.stale || c.distanceToSquared(this.at) > 225;
    if (all) {
      this.stale = false;
      this.at.copy(c);
      this.seen = [];
      for (const n of this.list) {
        if (n.under) continue;
        // Chests are worth spotting from the sky, as long as there is something in them.
        const far = n.kind === 'chest' && !n.back ? 260 : 130;
        const d = Math.hypot(n.x - c.x, n.y - c.y, n.z - c.z);
        if (d < far) this.seen.push({ n, d });
      }
    }
    const stir = new Set([...this.astir].map((n) => n.kind));
    for (const [k, f] of Object.entries(this.fields) as [NodeKind, Field][]) {
      for (const [sown, ripe] of [[f.rest, false], [f.ripe, true]] as const) for (const o of sown) if (all || stir.has(k) || o.l.move) this.fill(o, k, ripe);
    }
    if (all) for (const o of this.dew) this.fill(o, 'lotus', false, true);
  }
  private fill({ l, near, far }: Sown, k: NodeKind, ripe: boolean, dew = false) {
    near.count = 0;
    if (far) far.count = 0;
    for (const { n, d } of this.seen) {
      if (n.kind !== k || (dew && !n.dry) || (ripe && n.ripe <= 0 && l.move !== 'lid')) continue;
      const m = far && d > 36 ? far : near;
      M.copy((n.m ??= this.stand(n)));
      if (n.jolt > 0) {
        const j = n.jolt * n.jolt * (k === 'peach' ? 0.045 : 0.03), t = this.clock * (k === 'peach' ? 17 : 44) + n.id;
        M.multiply(N.makeRotationFromEuler(E.set(Math.sin(t) * j, 0, Math.cos(t * 0.83) * j)));
      }
      if (ripe || l.move) {
        const t = this.clock + n.id * 1.37;
        let [y, s] = [0, 1];
        E.set(0, 0, 0);
        if (l.move === 'lid') E.x = -1.95 * open(1 - n.ripe);
        else if (ripe && n.ripe < 1) s = Math.max(0.001, sprout(n.ripe));
        if (l.move === 'hover') [y, E.y] = [Math.sin(t * 1.25) * 0.055, t * 0.45];
        else if (l.move === 'orbit') [y, E.y, E.z] = [Math.sin(t * 1.25 - 0.9) * 0.075, -t * 0.7, Math.sin(t * 0.6) * 0.09];
        else if (l.move === 'float') [y, E.x, E.z] = [Math.sin(t * 0.9) * 0.01, Math.sin(t * 0.77) * 0.016, Math.cos(t * 0.61) * 0.016];
        // About the place it grows from.
        M.multiply(N.compose(A.copy(l.root).setY(l.root.y + y), Q.setFromEuler(E), S.setScalar(s))).multiply(N.makeTranslation(-l.root.x, -l.root.y, -l.root.z));
      }
      m.setMatrixAt(m.count++, M);
    }
    for (const m of [near, far]) {
      if (!m) continue;
      m.visible = m.count > 0;
      if (m.count) m.instanceMatrix.needsUpdate = true;
    }
  }
  update(dt: number) {
    this.clock += dt;
    for (const n of this.astir) {
      n.jolt = Math.max(0, n.jolt - dt * 1.5);
      if (n.turn && n.turn.k < 1) {
        n.turn.k = Math.min(1, n.turn.k + dt / 0.36);
        n.m = undefined;
        if (n.turn.k === 1 && n.turn.by) this.g.vfx.burst(A.set(n.x, n.y + 0.1, n.z), '#b7a98c', { n: 8, speed: 1.6, up: 0.4, size: 0.5, life: 0.5, dust: true, spread: 0.5 });
      }
      if (n.kind === 'chest') {
        // Until the hand has lifted the lid it only shakes.
        if (n.back) n.ripe = Math.max(0, n.ripe - dt * 1.25);
      }
      else if (!n.back && n.ripe < 1) {
        n.ripe = Math.min(1, n.ripe + dt / 2.8);
        if (rnd.chance(dt * 14)) this.g.vfx.mote(n.x + rnd.range(-0.4, 0.4), n.y + rnd.range(0, 0.9), n.z + rnd.range(-0.4, 0.4), TAKE[n.kind].light, 0.16, 1.1, 0.7);
      }
      if (n.jolt <= 0 && (n.kind === 'chest' ? (!n.back || n.ripe <= 0) && (n.turn?.k ?? 1) >= 1 : n.back || n.ripe >= 1)) {
        this.astir.delete(n);
        // Once more, as it will stay.
        this.stale = true;
      }
    }
    this.draw();
    this.reaping.update(dt);
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 1;
    const now = this.g.state.s.play;
    const p = this.g.player.pos;
    for (const n of this.list) {
      if (n.back && n.back <= now) {
        n.back = 0;
        // Whoever stands by sees it grow.
        if (this.seen.some((q) => q.n === n)) {
          this.astir.add(n);
          if (Math.hypot(n.x - p.x, n.z - p.z) < 12) this.g.audio.play('sprout');
        } else n.ripe = 1;
        this.stale = true;
      }
      if (!n.back && !n.under && Math.hypot(n.x - p.x, n.z - p.z) < 60) {
        this.spot(n, A);
        if (n.kind !== 'peach') A.y += n.kind === 'bamboo' ? rnd.range(0.6, 2.6) : 0.5;
        this.g.vfx.mote(A.x + rnd.range(-0.4, 0.4), A.y, A.z + rnd.range(-0.4, 0.4), TAKE[n.kind].light, 0.15, 1.8, n.kind === 'peach' ? -0.1 : 0.55);
      }
    }
  }
  near(p: THREE.Vector3) {
    let best: Node | null = null;
    let bd = 2.7;
    for (const n of this.list) {
      if (n.back || n.under || n.ripe < 1) continue;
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
  /** The shapes of all that grows. */
  get crops() {
    return Object.fromEntries(Object.entries(this.fields).map(([k, f]) => [k, f.crop])) as Record<CropKind, Crop>;
  }
  /** Where the hand goes: for a peach that is the bough it hangs on. */
  private spot(n: Node, out: THREE.Vector3) {
    if (n.kind !== 'peach') return out.set(n.x, n.y, n.z);
    return out.copy(this.fields.peach.crop.ripe[0].root).applyMatrix4((n.m ??= this.stand(n)));
  }
  label(n: Node) {
    return LABEL[n.kind];
  }
  /** Goes up to it and takes it. It is only gone, and paid out, when the hand closes. */
  gather(n: Node) {
    const { player, audio, vfx } = this.g;
    if (n.back || player.toiling) return;
    const how = TAKE[n.kind];
    const by = player.mode === 'ground';
    player.toil(how.act, this.spot(n, A), how.near, how.dur, how.at, () => !n.back && this.take(n, by), () => {
      // What happens on the way there.
      if (n.kind === 'chest') this.face(n);
      if (n.kind === 'skyjade') {
        audio.play('coax');
        vfx.stroke.gather(how.light, 0.9, how.dur * how.at, (p) => p.set(n.x, n.y + 0.85, n.z));
      }
    });
  }
  private take(n: Node, by: boolean) {
    const { g } = this;
    const s = g.state;
    const { vfx, audio } = g;
    const { crop } = this.fields[n.kind];
    const [x, y, z] = [n.x, n.y, n.z];
    const light = TAKE[n.kind].light;
    const m = (n.m ??= this.stand(n)).clone();
    const wet = n.kind === 'lotus' && !n.dry;
    const away = new THREE.Vector3(x - g.player.pos.x, 0, z - g.player.pos.z).normalize();
    n.jolt = 1;
    this.astir.add(n);
    if (n.kind === 'chest') {
      if (!n.turn) this.face(n);
      n.back = 1e12;
      s.s.chests.push(n.id);
      const r = new Rng(n.id * 91 + 7);
      const L = s.level;
      const inside: [string, number][] = [['stone', 14 + L * 7 + r.int(0, 10)], [r.pick(['core', 'ore', 'herb', 'bamboo']), r.int(3, 6)]];
      if (r.chance(0.55)) inside.push(['qiPill', 1]);
      if (n.y > 190) inside.push(['skyjade', 2]);
      g.loot.spill(A.set(x, y + 0.42, z), inside);
      audio.play('creak');
      audio.play('chest');
      vfx.burst(A.set(x, y + 0.6, z), '#ffe08a', { n: 26, speed: 2.6, up: 4.5, size: 0.14, life: 0.9, spread: 0.35 });
    } else {
      n.back = s.s.play + (n.kind === 'skyjade' || n.kind === 'peach' ? 900 : n.kind === 'soullily' ? 500 : 200);
      n.ripe = 0;
      s.add(n.kind, n.kind === 'herb' ? rnd.int(1, 2) : n.kind === 'ore' || n.kind === 'bamboo' ? rnd.int(2, 3) : 1);
      this.reaping.loosen(n.kind, crop, m, y, by);
      switch (n.kind) {
        case 'bamboo':
          audio.play('hew');
          vfx.arc(A.set(x, y + 0.56, z).addScaledVector(away, -0.75), Math.atan2(away.x, away.z), 0.3, '#a8ffd2', 1.7, 1, 0.24);
          this.reaping.strew('leaf', A.set(x, y + 1.7, z), 12, y, { speed: 1.2, up: 1.2, spread: 0.7 });
          vfx.burst(A.set(x, y + 0.6, z), '#d9f7c4', { n: 12, speed: 3, size: 0.12, life: 0.4 });
          break;
        case 'ore':
          audio.play('knock');
          g.shake = Math.max(g.shake, 0.16);
          this.reaping.strew('stone', A.set(x, y + 0.5, z), 16, y, { speed: 2.4, up: 4, spread: 0.3 });
          this.reaping.strew('gem', A, 12, y, { speed: 2.2, up: 4.6, spread: 0.25 });
          vfx.burst(A, '#8e93a6', { n: 14, speed: 2.4, up: 1, size: 0.75, life: 0.8, dust: true, spread: 0.4 });
          vfx.burst(A, light, { n: 22, speed: 5, up: 2, size: 0.18, life: 0.5 });
          vfx.ring(A.set(x, y + 0.15, z), light, 1.9, 0.4);
          break;
        case 'skyjade':
          audio.play('shatter');
          this.reaping.strew('jade', A.set(x, y + 0.85, z), 14, y, { speed: 1.8, up: 2.6, spread: 0.2 });
          vfx.burst(A, light, { n: 26, speed: 3.4, size: 0.2, life: 0.7, grav: 0.1 });
          vfx.ring(A, light, 1.5, 0.5);
          break;
        case 'lotus':
          audio.play('snip');
          if (wet) {
            g.world.ripple(x, z, 1.1);
            g.later(0.22, () => g.world.ripple(x, z, 0.6));
            audio.play('stroke');
            vfx.burst(A.set(x, y + 0.1, z), '#e6fbff', { n: 16, speed: 1.6, up: 2.2, size: 0.08, life: 0.5, grav: 1, spread: 0.25 });
          }
          this.reaping.strew('petal', A.set(x, y + 0.35, z), 9, y, { speed: 0.9, up: 1.5, spread: 0.2 });
          break;
        case 'peach':
          audio.play('rustle');
          // The whole tree lets go of its blossom.
          this.reaping.strew('petal', A.set(x, y + 2.7, z), 38, y, { speed: 1.1, up: 0.7, spread: 1.15 });
          break;
        case 'soullily':
          audio.play('snip');
          audio.play('breath');
          this.reaping.strew('white', A.set(x, y + 0.7, z), 10, y, { speed: 0.7, up: 1.2, spread: 0.12 });
          for (let i = 0; i < 14; i++) vfx.mote(x + rnd.range(-0.3, 0.3), y + rnd.range(0.2, 1), z + rnd.range(-0.3, 0.3), light, rnd.range(0.12, 0.26), rnd.range(1.2, 2.6), rnd.range(0.5, 1.3));
          break;
        default:
          audio.play('snip');
          this.reaping.strew('leaf', A.set(x, y + 0.3, z), 4, y, { speed: 0.8, up: 1.4 });
          vfx.burst(A.set(x, y + 0.05, z), '#8a6a4a', { n: 7, speed: 1.1, up: 0.9, size: 0.3, life: 0.5, dust: true, spread: 0.08 });
          vfx.burst(A.set(x, y + 0.5, z), light, { n: 12, speed: 1.6, up: 1, size: 0.14, life: 0.7, grav: -0.1 });
      }
    }
    this.stale = true;
    bus.emit('gather', n.kind);
  }
}
