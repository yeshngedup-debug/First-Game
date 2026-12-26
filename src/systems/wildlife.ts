import * as THREE from 'three';
import { clamp, damp, dampAngle, Facing, rnd, Rng, smooth, TAU } from '../core/math';
import { bus } from '../core/state';
import { GUARDIANS } from '../data/content';
import { bodyHere, bringBody, enemyModel, type BeastAnim, type EnemyModel } from '../entities/beasts';
import type { Game } from '../game';
import { HALF, SECT, FIRST_SHRINES, TOWN, VILLAGE, ZONES } from '../world/layout';

type Kind = 'deer' | 'hare' | 'panda' | 'buffalo' | 'qilin';
/** How a kind of animal lives. Metres and metres a second. */
interface Ways {
  n: [number, number];
  walk: number;
  run: number;
  /** How near somebody in a hurry may come before the herd is gone. Nothing frightens those without it but a drawn sword. */
  shy: number;
  /** How far it strays from the middle of its herd, and how much room it takes. */
  roam: number;
  wide: number;
  size: [number, number];
  /** How deep it will wade, and from how far off it can be seen. */
  wade: number;
  show: number;
  /** The first of the herd wears what only a leader has. */
  lead?: boolean;
}
const WAYS: Record<Kind, Ways> = {
  deer: { n: [4, 7], walk: 1.25, run: 10.5, shy: 13, roam: 13, wide: 0.55, size: [0.88, 1.04], wade: 0.4, show: 150, lead: true },
  hare: { n: [3, 5], walk: 1.3, run: 8, shy: 8, roam: 8, wide: 0.25, size: [0.85, 1.1], wade: 0.05, show: 75 },
  panda: { n: [2, 3], walk: 0.8, run: 3.6, shy: 0, roam: 8, wide: 0.75, size: [0.86, 1.08], wade: 0.3, show: 130 },
  qilin: { n: [1, 1], walk: 1.5, run: 11, shy: 15, roam: 17, wide: 0.7, size: [1.08, 1.08], wade: 0.4, show: 175 },
  buffalo: { n: [3, 5], walk: 0.9, run: 5.5, shy: 0, roam: 11, wide: 0.95, size: [0.86, 1.06], wade: 0.85, show: 160 },
};
/** Which land has how many herds of what. `wet` herds stay by the water. */
const LANDS: { kind: Kind; zone: string; herds: number; ring?: [number, number]; wet?: boolean }[] = [
  { kind: 'deer', zone: 'plain', herds: 10, ring: [120, 1000] },
  { kind: 'deer', zone: 'plain', herds: 12, ring: [1000, 2500] },
  { kind: 'deer', zone: 'maple', herds: 4 },
  { kind: 'deer', zone: 'peach', herds: 3 },
  { kind: 'deer', zone: 'jade', herds: 2 },
  { kind: 'deer', zone: 'azure', herds: 4 },
  { kind: 'deer', zone: 'elder', herds: 3 },
  { kind: 'hare', zone: 'plain', herds: 14, ring: [80, 1100] },
  { kind: 'hare', zone: 'bamboo', herds: 3 },
  { kind: 'hare', zone: 'maple', herds: 3 },
  { kind: 'hare', zone: 'peach', herds: 3 },
  { kind: 'hare', zone: 'frost', herds: 4 },
  { kind: 'hare', zone: 'aurora', herds: 3 },
  { kind: 'panda', zone: 'bamboo', herds: 7 },
  { kind: 'panda', zone: 'azure', herds: 2 },
  { kind: 'buffalo', zone: 'plain', herds: 6, ring: [100, 1100], wet: true },
  { kind: 'buffalo', zone: 'harbour', herds: 3, wet: true },
  { kind: 'buffalo', zone: 'gorge', herds: 2, wet: true },
];
/** Herds that are always to be met near the first village and the sect. */
const HOME: [Kind, number, number][] = [['qilin', -60, 740], ['deer', -6, 318], ['buffalo', -96, 470], ['hare', 128, 366], ['deer', -226, 196], ['panda', -468, 92], ['hare', -84, 214]];
/** Where cranes circle: x, z, how wide, and how many of them. */
const SKIES: [number, number, number, number][] = [[-430, 500, 92, 7], [330, -60, 60, 5], [-1190, -120, 84, 6], [-880, -880, 70, 5], [300, 1230, 96, 6], [-1790, 230, 90, 7], [1880, 1500, 70, 6], [1560, 60, 90, 6], [120, 200, 76, 5]];

const A = new THREE.Vector3();

interface Herd {
  kind: Kind;
  /** Where it lives, and where it is just now. */
  x: number;
  z: number;
  cx: number;
  cz: number;
  n: number;
  live: Critter[];
  /** Which way it runs, and how far it trusts whoever sits quietly beside it (0 to 1). */
  flight: number;
  trust: number;
  /** Not made again before this time. */
  back: number;
}

/** One animal. It eats, looks up, strolls a little, runs when it must, and follows whoever has fed it. */
class Critter {
  pos = new THREE.Vector3();
  yaw = rnd.range(0, TAU);
  st: 'eat' | 'look' | 'walk' | 'flee' | 'follow' = rnd.chance(0.6) ? 'eat' : 'look';
  t = rnd.range(1, 7);
  /** Seconds it will still walk with whoever fed it. */
  fed = 0;
  private speed = 0;
  private gx = 0;
  private gz = 0;
  private shown = 1;
  private owed = 0;
  private skip = rnd.int(0, 2);
  constructor(private g: Game, public herd: Herd, public model: EnemyModel, public lead: boolean, x: number, z: number) {
    const [a, b] = WAYS[herd.kind].size;
    model.rig.group.scale.setScalar(lead ? b * 1.06 : rnd.range(a, b));
    this.pos.set(x, g.world.ground(x, z, g.world.hf.at(x, z) + 1, true), z);
    this.place();
    model.rig.fade(1);
  }
  private facing = new Facing();
  private place(dt = 0) {
    const q = this.model.rig.group;
    q.position.copy(this.pos);
    q.rotation.y = this.facing.to(this.yaw, 10, 6, dt);
  }
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1.5, true);
  /** Whether it can go that way. */
  private open(yaw: number, d: number) {
    const { hf } = this.g.world;
    const [x, z] = [this.pos.x + Math.sin(yaw) * d, this.pos.z + Math.cos(yaw) * d];
    return hf.depthAt(x, z) < WAYS[this.herd.kind].wade && hf.lavaAt(x, z) === null && hf.slopeAt(x, z).ny > 0.74 && Math.abs(hf.at(x, z) - this.pos.y) < 2.4;
  }
  /** Gone, with the whole herd close behind. */
  bolt(yaw: number, late = 0) {
    if (this.fed > 0) return;
    this.st = 'flee';
    this.t = rnd.range(3.2, 5.2) + late;
    this.gx = -late;
    this.gz = yaw + rnd.range(-0.22, 0.22);
  }
  private stroll(x: number, z: number, r: number) {
    const a = rnd.range(0, TAU);
    const q = Math.sqrt(rnd.next()) * r;
    [this.gx, this.gz] = [x + Math.sin(a) * q, z + Math.cos(a) * q];
    this.st = 'walk';
    this.t = 14;
  }
  update(raw: number, at: THREE.Vector3, hero: boolean) {
    const { g, herd } = this;
    const { rig } = this.model;
    const far = Math.hypot(at.x - this.pos.x, at.z - this.pos.z);
    // Those a long way off think and move at every third picture.
    this.owed += raw;
    this.skip = (this.skip + 1) % 3;
    if (far > 62 && this.skip) return;
    const dt = Math.min(0.12, this.owed);
    this.owed = 0;
    rig.setOutline(far < 32);
    rig.mesh.castShadow = far < 80;
    if (this.shown > 0) {
      this.shown = Math.max(0, this.shown - dt * 1.6);
      rig.fade(this.shown);
    }
    const w = WAYS[herd.kind];
    const p = g.player;
    const sits = hero && p.mode === 'sit' && far < 46;
    this.t -= dt;
    this.fed = Math.max(0, this.fed - dt);
    let go = 0;
    let way = this.yaw;
    switch (this.st) {
      case 'eat':
      case 'look':
        if (this.fed > 0) this.st = 'follow';
        else if (this.t < 0) {
          // Whoever sits still long enough has company before long.
          if (sits && herd.trust > 0.35) {
            if (far > 5.5) this.stroll(p.pos.x + ((this.pos.x - p.pos.x) / far) * rnd.range(2.4, 4), p.pos.z + ((this.pos.z - p.pos.z) / far) * rnd.range(2.4, 4), 1.2);
            else [this.st, this.t] = [this.st === 'eat' ? 'look' : 'eat', rnd.range(2, 6)];
          } else if (this.st === 'eat' && rnd.chance(0.45)) [this.st, this.t] = ['look', rnd.range(1.5, 4)];
          else if (rnd.chance(0.3)) [this.st, this.t] = ['eat', rnd.range(4, 10)];
          else this.stroll(herd.cx, herd.cz, w.roam);
        }
        if (this.st === 'look' && far < 14 && hero) way = Math.atan2(at.x - this.pos.x, at.z - this.pos.z);
        break;
      case 'walk': {
        const [dx, dz] = [this.gx - this.pos.x, this.gz - this.pos.z];
        way = Math.atan2(dx, dz);
        go = w.walk;
        if (Math.hypot(dx, dz) < 0.6 || this.t < 0) [this.st, this.t] = [rnd.chance(0.7) ? 'eat' : 'look', rnd.range(3, 9)];
        break;
      }
      case 'flee':
        // The last ones need a moment to notice.
        this.gx += dt;
        if (this.gx < 0) break;
        go = w.run * (0.9 + 0.2 * ((this.pos.x * 7.3) % 1));
        // With somebody at its heels it swerves away and finds a little more.
        if (hero && far < 9) {
          this.gz = dampAngle(this.gz, Math.atan2(this.pos.x - at.x, this.pos.z - at.z), 2.4, dt);
          go *= 1 + 0.4 * (1 - far / 9);
        }
        way = this.gz;
        if (this.t < 0) [this.st, this.t] = ['look', rnd.range(1.5, 3.5)];
        break;
      case 'follow':
        way = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        go = far > 9 ? w.run : far > 3.4 + w.wide ? Math.max(w.walk * 1.4, Math.min(w.run, p.speed)) : 0;
        if (this.fed <= 0 || far > 60) [this.st, this.t] = ['look', 2];
        break;
    }
    // Round whatever is in the way.
    if (go > 0) {
      const d = 0.8 + go * 0.35;
      const turn = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3].find((q) => this.open(way + q, d));
      if (turn === undefined) go = 0;
      else {
        way += turn;
        if (turn && this.st === 'flee') this.gz = way;
        if (Math.abs(turn) > 1.2 && this.st === 'walk') this.t = Math.min(this.t, 0.5);
      }
    }
    this.yaw = dampAngle(this.yaw, way, this.st === 'flee' ? 5.5 : go > 0 ? 3 : 1.6, dt);
    this.speed = damp(this.speed, go, go > this.speed ? 3.2 : 5, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt;
    this.pos.z += Math.cos(this.yaw) * this.speed * dt;
    // Nobody stands on anybody's hooves.
    for (const o of herd.live) if (o !== this) this.shove(o.pos, w.wide * 2, 0.5);
    if (hero) this.shove(p.pos, w.wide + 0.45, 1);
    g.world.collide(this.pos, Math.min(0.7, w.wide));
    const h = g.world.ground(this.pos.x, this.pos.z, this.pos.y + 1.5, true);
    this.pos.y = h > this.pos.y ? damp(this.pos.y, h, 24, dt) : Math.max(h, this.pos.y - 22 * dt);
    this.place(dt);
    // Grass springs up in gold where the holy one sets its feet.
    if (herd.kind === 'qilin' && far < 90) {
      if (rnd.chance(dt * (5 + this.speed * 4))) g.vfx.mote(this.pos.x + rnd.range(-0.5, 0.5), this.pos.y + 0.1, this.pos.z + rnd.range(-0.8, 0.8), rnd.pick(['#ffd36a', '#ffb05a', '#fff0b8']), rnd.range(0.18, 0.34), 1.5, 0.45);
      if (rnd.chance(dt * 3)) g.vfx.mote(this.pos.x + rnd.range(-0.9, 0.9), this.pos.y + rnd.range(0.8, 2.3), this.pos.z + rnd.range(-0.9, 0.9), '#ffe9a8', 0.2, 1.8, 0.25);
    }
    const anim: BeastAnim = { speed: this.speed, state: 'move', t: 0, ground: this.under, graze: this.st === 'eat' && herd.kind !== 'qilin' ? 1 : 0 };
    this.model.animate(Math.max(dt, 1e-4), anim);
  }
  private shove(q: THREE.Vector3, r: number, k: number) {
    const [dx, dz] = [this.pos.x - q.x, this.pos.z - q.z];
    const d = Math.hypot(dx, dz);
    if (d >= r || d < 1e-3 || Math.abs(this.pos.y - q.y) > 2) return;
    this.pos.x += (dx / d) * (r - d) * k;
    this.pos.z += (dz / d) * (r - d) * k;
  }
}

/** Cranes in a wedge, going round and round above the water. */
interface Flock {
  x: number;
  z: number;
  r: number;
  n: number;
  /** How high, how far round, and which way. */
  y: number;
  a: number;
  dir: number;
  birds: EnemyModel[];
}

/** Everything that lives in the world and wants nothing from anybody. */
export class Wildlife {
  herds: Herd[] = [];
  flocks: Flock[] = [];
  private pool = new Map<string, EnemyModel[]>();
  private t = 0;
  private scan = 0;
  private told = false;

  constructor(private g: Game) {
    const { hf } = g.world;
    const rng = new Rng(4711);
    const add = (kind: Kind, x: number, z: number) => this.herds.push({ kind, x, z, cx: x, cz: z, n: rng.int(...WAYS[kind].n), live: [], flight: 0, trust: 0, back: 0 });
    /** Level ground, dry and out of everybody's way. */
    const good = (x: number, z: number) => {
      const h = hf.at(x, z);
      if (h < 25 || hf.slopeAt(x, z).ny < 0.9) return false;
      for (let k = 0; k < 6; k++) {
        const [X, Z] = [x + Math.cos(k * 1.047) * 8, z + Math.sin(k * 1.047) * 8];
        if (Math.abs(hf.at(X, Z) - h) > 3 || hf.depthAt(X, Z) > 0 || hf.lavaAt(X, Z) !== null) return false;
      }
      return !g.enemies.camps.some((c) => Math.hypot(c.x - x, c.z - z) < (c.boss ? 70 : 42)) && !FIRST_SHRINES.some((s) => Math.hypot(s.x - x, s.z - z) < 20);
    };
    for (const [kind, x, z] of HOME)
      for (let r = 0; r < 60; r += 6) {
        const k = [0, 1, 2, 3, 4, 5, 6, 7].find((q) => good(x + Math.cos(q * 0.785) * r, z + Math.sin(q * 0.785) * r));
        if (k === undefined) continue;
        add(kind, x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r);
        break;
      }
    for (const l of LANDS) {
      const q = ZONES.find((o) => o.id === l.zone);
      let made = 0;
      for (let i = 0; i < 900 && made < l.herds; i++) {
        const a = rng.range(0, TAU);
        const r = l.ring ? rng.range(...l.ring) : Math.sqrt(rng.next()) * (q ? q.r - 30 : 400);
        const [x, z] = [(q?.x ?? 0) + Math.sin(a) * r, (q?.z ?? 0) + Math.cos(a) * r];
        if (Math.abs(x) > HALF - 90 || Math.abs(z) > HALF - 90 || hf.biomeAt(x, z) !== l.zone || !good(x, z)) continue;
        if ([[VILLAGE, 74], [SECT, 92], [TOWN, 100]].some(([o, d]) => Math.hypot(x - (o as typeof SECT).x, z - (o as typeof SECT).z) < (d as number))) continue;
        if (l.wet && ![...Array(12)].some((_, k) => hf.depthAt(x + Math.cos(k * 0.524) * (k % 2 ? 26 : 16), z + Math.sin(k * 0.524) * (k % 2 ? 26 : 16)) > 0)) continue;
        if (this.herds.some((s) => Math.hypot(s.x - x, s.z - z) < (s.kind === l.kind ? 90 : 34))) continue;
        add(l.kind, x, z);
        made++;
      }
    }
    for (const [x, z, r, n] of SKIES) {
      // As high as the highest ground they pass over asks for.
      let y = 0;
      for (let k = 0; k < 24; k++) y = Math.max(y, hf.at(x + Math.cos(k * 0.262) * r, z + Math.sin(k * 0.262) * r));
      this.flocks.push({ x, z, r, n, y: Math.min(y, hf.at(x, z) + 50) + 26, a: rng.range(0, TAU), dir: rng.chance(0.5) ? 1 : -1, birds: [] });
    }
  }

  /** Whether anything alive here goes about in this body. */
  wears(body: string) {
    return body === 'crane' ? this.flocks.some((f) => f.birds.length) : this.herds.some((h) => h.kind === body && h.live.length);
  }
  forget(body: string) {
    for (const k of [body, body + '*']) {
      this.pool.get(k)?.forEach((m) => m.rig.dispose());
      this.pool.delete(k);
    }
  }
  private take(body: Kind | 'crane', lead: boolean) {
    const m = this.pool.get(body + (lead ? '*' : ''))?.pop() ?? enemyModel(body, lead);
    m.rig.reset();
    this.g.scene.add(m.rig.group);
    return m;
  }
  private give(m: EnemyModel, lead: boolean) {
    this.g.scene.remove(m.rig.group);
    const k = m.body + (lead ? '*' : '');
    this.pool.set(k, [...(this.pool.get(k) ?? []), m]);
  }

  /** Lives on around a place. Without a hero nobody is afraid. */
  update(dt: number, at: THREE.Vector3, hero = true) {
    const { g } = this;
    const now = g.state.s.play;
    this.t += dt;
    this.scan -= dt;
    // One animal at a time, so that a whole herd never has to be put together in one moment.
    if (this.scan <= 0) {
      this.scan = 0.06;
      this.gather(at, now);
    }
    for (const h of this.herds) {
      if (!h.live.length) continue;
      if (hero) this.nerves(h, dt);
      for (const c of h.live) c.update(dt, at, hero);
    }
    for (const f of this.flocks) if (f.birds.length) this.wheel(f, dt, at);
  }
  private gather(at: THREE.Vector3, now: number) {
    let made = false;
    for (const h of this.herds) {
      const d = Math.hypot(h.cx - at.x, h.cz - at.z);
      const { show, lead, roam } = WAYS[h.kind];
      if (d > show + 28) {
        if (!h.live.length) continue;
        for (const c of h.live) this.give(c.model, c.lead);
        h.live = [];
        [h.cx, h.cz, h.trust] = [h.x, h.z, 0];
        continue;
      }
      if (d < show + 90) void bringBody(h.kind, now);
      if (made || d > show || h.live.length >= h.n || !bodyHere(h.kind) || now < h.back) continue;
      const first = !!lead && !h.live.length;
      const [a, r] = [rnd.range(0, TAU), Math.sqrt(rnd.next()) * roam * 0.7];
      const [x, z] = [h.cx + Math.sin(a) * r, h.cz + Math.cos(a) * r];
      const { hf } = this.g.world;
      if (hf.depthAt(x, z) > 0.2 || hf.slopeAt(x, z).ny < 0.8) continue;
      h.live.push(new Critter(this.g, h, this.take(h.kind, first), first, x, z));
      made = true;
    }
    for (const f of this.flocks) {
      const d = Math.hypot(f.x - at.x, f.z - at.z);
      if (d > 430) {
        f.birds.forEach((b) => this.give(b, false));
        f.birds = [];
      } else {
        if (d < 420) void bringBody('crane', now);
        if (made || d > 390 || f.birds.length >= f.n || !bodyHere('crane')) continue;
        const b = this.take('crane', false);
        b.rig.group.scale.setScalar(rnd.range(0.66, 0.78));
        b.rig.setOutline(false);
        b.rig.mesh.castShadow = false;
        f.birds.push(b);
        made = true;
      }
    }
  }
  /** What the herd makes of whoever is about. */
  private nerves(h: Herd, dt: number) {
    const p = this.g.player;
    const w = WAYS[h.kind];
    let near = 1e9;
    let [x, z] = [0, 0];
    for (const c of h.live) {
      near = Math.min(near, Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z, (c.pos.y - p.pos.y) * 1.6));
      x += c.pos.x / h.live.length;
      z += c.pos.z / h.live.length;
    }
    // Wherever it has run to is where it is, unless that is too far from home.
    const off = Math.hypot(x - h.x, z - h.z);
    const back = smooth(20, 70, off);
    h.cx = damp(h.cx, x + (h.x - x) * back, 0.4, dt);
    h.cz = damp(h.cz, z + (h.z - z) * back, 0.4, dt);
    const sits = p.mode === 'sit' && near < 46;
    h.trust = clamp(h.trust + (sits ? dt / 5 : -dt / 24));
    const loud = p.loud && near < 17;
    if (loud) h.trust = 0;
    const shy = w.shy * (1 - h.trust) * (0.42 + 0.58 * clamp(p.speed / 6.5));
    if (loud || (p.alive && near < shy)) {
      if (h.live.every((c) => c.st === 'flee' && c.t > 1)) return;
      const yaw = Math.atan2(x - p.pos.x, z - p.pos.z);
      h.flight = yaw;
      h.live.forEach((c, i) => (c.st !== 'flee' || c.t < 1) && c.bolt(yaw, i * 0.07));
    }
  }
  private wheel(f: Flock, dt: number, at: THREE.Vector3) {
    const V = 7.5;
    const R = f.r + 9 * Math.sin(this.t * 0.06 + f.x);
    f.a += (f.dir * V * dt) / R;
    f.birds.forEach((b, i) => {
      // The wedge: one ahead, the others in turn to either side and a little behind.
      const k = Math.ceil(i / 2);
      const r = R + (i % 2 ? 1 : -1) * k * 2.5 + Math.sin(this.t * 0.31 + i * 2) * 0.5;
      const a = f.a - (f.dir * (k * 2.8 + Math.sin(this.t * 0.23 + i) * 0.5)) / R;
      const q = b.rig.group;
      q.position.set(f.x + Math.cos(a) * r, f.y + k * 0.35 + Math.sin(this.t * 0.17 + i * 0.6) * 1.6, f.z + Math.sin(a) * r);
      q.rotation.y = Math.atan2(-Math.sin(a) * f.dir, Math.cos(a) * f.dir);
      if (q.position.distanceTo(at) < 260 || (i + Math.floor(this.t * 60)) % 2) b.animate(dt, { speed: V, state: 'move', t: 0 });
    });
  }

  /** Whoever is close enough to eat out of a hand. */
  near(p: THREE.Vector3): Critter | null {
    const fodder = this.g.state.count('herb') > 0;
    let best: Critter | null = null;
    let bd = 2.3;
    for (const h of this.herds)
      for (const c of h.live) {
        if (!fodder && h.kind !== 'qilin') continue;
        const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z) - WAYS[h.kind].wide;
        if (d < bd && c.fed <= 0 && c.st !== 'flee' && Math.abs(c.pos.y - p.y) < 2) [best, bd] = [c, d];
      }
    return best;
  }
  offer(c: Critter) {
    return c.herd.kind === 'qilin' ? 'Bow to the qilin' : `Feed the ${c.herd.kind}`;
  }
  /** It has been waiting for somebody who does not reach for it. */
  private bow(c: Critter) {
    const { g } = this;
    const q = GUARDIANS.find((o) => o.id === 'qilin')!;
    const first = !g.state.blessed('qilin');
    c.fed = 90;
    c.st = 'look';
    c.t = 4;
    c.herd.trust = 1;
    const at = c.pos.clone();
    g.vfx.beam(at, q.color, 1.8, 60, 2.2);
    g.vfx.stroke.sigil(at.clone().setY(at.y + 0.12), 4.5, q.color, 3);
    for (let i = 0; i < 4; i++) g.later(i * 0.3, () => g.vfx.burst(A.copy(at).setY(at.y + 1.2), i % 2 ? '#fff4cc' : q.color, { n: 26, speed: 2 + i * 0.6, up: 3, size: 0.28, life: 1.6, spread: 1.4, grav: -0.8 }));
    g.audio.play(first ? 'realm' : 'bond');
    g.state.s.hp = g.state.maxHp;
    if (!first) return void bus.emit('toast', 'The qilin walks beside you for a while', 'good');
    g.state.s.deeds.push('qilin');
    if (!g.state.atPeak) g.state.gainQi(g.state.need * 0.3);
    bus.emit('banner', q.yields, q.gift, 'gold');
    g.later(4.5, () => bus.emit('toast', 'Four others like it wait at the corners of the world', 'good'));
  }
  feed(c: Critter) {
    const { g } = this;
    if (c.herd.kind === 'qilin') return this.bow(c);
    if (!g.state.pay({ herb: 1 })) return;
    c.fed = 60;
    c.st = 'eat';
    c.t = 3;
    c.herd.trust = 1;
    g.audio.play('pick');
    g.audio.play('breath');
    A.copy(c.pos).setY(c.pos.y + 1);
    g.vfx.burst(A, '#b8ffcf', { n: 16, speed: 1.4, up: 1.6, grav: -0.7, size: 0.22, life: 1.1, spread: 0.4 });
    if (!g.state.atPeak) g.state.gainQi(g.state.need * 0.012);
    if (this.told) return;
    this.told = true;
    bus.emit('toast', `The ${c.herd.kind} will walk with you for a while`, 'good');
  }
}
