import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd, Rng, TAU } from '../core/math';
import { BOSSES, type Boss } from '../data/content';
import { LAIR } from '../data/week';
import type { Game } from '../game';
import type { Enemy, Row } from '../systems/enemies';
import { HOME, SHRINES, SECT, TOWN, VILLAGE } from '../world/layout';
import { short } from './pose';
import type { RiftNow } from './realm';

const A = new THREE.Vector3();
/** A pack is shared from this near on, and let go of beyond that. */
const [NEAR, FAR] = [125, 175];
/** Seconds between two messages about a pack that fights, and about one that grazes. */
const [QUICK, SLOW] = [0.1, 0.33];
const clock = () => performance.now() / 1000;

/** A camp, the demons before a sect or those out of the rift: beasts that several players may stand around at once. One player's computer moves them. */
export interface Pack {
  id: string;
  /** The realm has said who moves them. */
  told: boolean;
  by: number;
  /** How many players are near them. */
  n: number;
  /** When they will be back if they have been slain, on this computer's clock. */
  back: number;
  /** The next number that has not been given to a beast. */
  next: number;
  wave: number;
  due: number;
  gap: number;
}
interface Blow { e: Enemy; dmg: number; flags: number; a: number[]; t: number; pull: number[] | null }

export class Herd {
  packs = new Map<string, Pack>();
  rift: Rift;
  private scan = 0;
  private asked = '';
  private blows = new Map<Enemy, Blow>();
  /** The rift as it stood when the gate opened, until the beasts are there to be told of it. */
  private first: RiftNow | null | undefined;

  constructor(private g: Game) {
    this.rift = new Rift(g, this);
  }
  /** Through the gate, for the first time or again: who moves what is not known yet. */
  renew(rift: RiftNow | null) {
    this.first = rift;
    this.g.tower?.again();
    this.asked = '';
    this.scan = 0;
    for (const q of this.packs.values()) [q.told, q.by] = [false, 0];
    this.blows.clear();
  }
  /** The line is broken. Until it is mended everything near is this player's own. */
  alone() {
    for (const q of this.packs.values()) {
      [q.told, q.by, q.n] = [true, this.g.realm.id, 1];
      this.take(q);
    }
    this.blows.clear();
  }
  /** Asks once more for what is near: the realm may have refused it, and think otherwise now. */
  ask() {
    this.asked = '';
  }
  /** Out of the world. */
  none() {
    for (const id of [...this.packs.keys()]) this.drop(id);
    this.asked = '[]';
    this.g.realm.send({ t: 'near', g: [] });
  }
  live(q: Pack) {
    return this.g.enemies.list.filter((e) => e.pack === q);
  }
  /** This player's computer moves them. */
  mine(q: Pack | undefined) {
    return !!q?.told && q.by === this.g.realm.id;
  }
  /** Others are standing around the beasts here, so time cannot slow down for one of them alone. */
  get shared() {
    for (const q of this.packs.values()) if (q.n > 1) return true;
    return false;
  }
  /** The camp of this number may be filled now, and by this computer. */
  free(i: number, d: number) {
    const q = this.packs.get(`c${i}`);
    return this.mine(q) && clock() >= q!.back && d < (q!.n > 1 ? FAR + 3 : NEAR) ? q! : null;
  }
  holds(i: number) {
    return this.packs.has(`c${i}`);
  }
  /** Gives a beast its number, by which all others know it. */
  join(e: Enemy, q: Pack, nid = q.next) {
    e.pack = q;
    e.nid = nid;
    q.next = Math.max(q.next, nid + 1);
    q.due = 0;
  }

  private drop(id: string) {
    const q = this.packs.get(id);
    if (!q) return;
    for (const e of this.live(q)) if (!e.dead) this.g.enemies.drop(e);
    this.packs.delete(id);
  }
  /** Whether the beasts of a pack go by their own heads here, or as somebody else says. */
  private take(q: Pack) {
    const mine = this.mine(q);
    for (const e of this.live(q)) {
      if (e.far === mine) e.take(mine);
      q.next = Math.max(q.next, e.nid + 1);
    }
    q.due = 0;
  }
  private want() {
    const { g } = this;
    const p = g.player.pos;
    const out: string[] = [];
    const near = (id: string, x: number, z: number, a = NEAR, b = FAR, y = p.y) => {
      if (Math.hypot(x - p.x, z - p.z, y - p.y) < (this.packs.has(id) ? b : a)) out.push(id);
    };
    if (!g.started) return out;
    if (g.tower.pack) out.push(g.tower.pack);
    // Beasts keep away from ground that a sect has settled.
    g.enemies.camps.forEach((c, i) => !g.world.landAt(c.x, c.z, 104) && near(`c${i}`, c.x, c.z, NEAR, FAR, c.sky));
    const w = g.week?.lair;
    if (w) near(w, LAIR.x, LAIR.z, 230, 270);
    const { sect } = g.realm.me;
    if (sect && g.sect.at) near(`s${sect.id}`, HOME.x, HOME.z, 170, 190);
    if (this.rift.now) near(`e${this.rift.now.id}`, this.rift.at.x, this.rift.at.z, 170, 200);
    return out.slice(0, 60);
  }

  update(dt: number) {
    const { g } = this;
    if (this.first !== undefined && g.enemies) {
      this.rift.hear(this.first);
      this.first = undefined;
    }
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.4;
      const want = this.want();
      const say = JSON.stringify(want);
      if (say !== this.asked) {
        this.asked = say;
        for (const id of [...this.packs.keys()]) if (!want.includes(id)) this.drop(id);
        for (const id of want) if (!this.packs.has(id)) this.packs.set(id, { id, told: !g.realm.live, by: g.realm.live ? 0 : g.realm.id, n: 1, back: 0, next: 0, wave: -1, due: 0, gap: 1.5 });
        g.realm.send({ t: 'near', g: want });
      }
      // What was here before the gate opened belongs to nobody.
      for (const e of [...g.enemies.list]) if (!e.pack && !e.own && !e.dead) g.enemies.drop(e);
      const now = clock();
      for (const e of [...g.enemies.list]) if (e.far && !e.dead && now - e.told > (e.net ? 0.9 : 3)) g.enemies.drop(e);
    }
    this.rift.update(dt);
    if (!g.realm.live) return;
    for (const q of this.packs.values()) {
      q.due -= dt;
      if (q.due > 0 || q.n < 2 || !this.mine(q)) continue;
      const l = this.live(q).filter((e) => !e.dead);
      q.due = l.some((e) => e.st !== 'idle') ? QUICK : SLOW;
      if (l.length) g.realm.send({ t: 'm', g: q.id, l: l.slice(0, 40).map((e) => e.tell()) });
    }
    for (const b of [...this.blows.values()]) {
      b.t -= dt;
      if (b.t > 0) continue;
      if (b.e.dead || (!b.dmg && !b.pull)) this.blows.delete(b.e);
      else this.loose(b);
    }
  }

  // What this player does to beasts that somebody else moves -----------------------------
  private send(e: Enemy, k: string, a: number[]) {
    this.g.realm.send({ t: 'hit', g: e.pack!.id, n: e.nid, k, a });
  }
  private blow(e: Enemy) {
    let b = this.blows.get(e);
    if (!b) this.blows.set(e, (b = { e, dmg: 0, flags: 0, a: [], t: 0, pull: null }));
    return b;
  }
  /** The first blow goes out at once. Those that follow on its heels go together. */
  private loose(b: Blow) {
    if (b.dmg) this.send(b.e, 'hurt', [Math.round(b.dmg * 10) / 10, b.flags, ...b.a]);
    if (b.pull) this.send(b.e, 'pull', b.pull.map(short));
    [b.dmg, b.flags, b.pull, b.t] = [0, 0, null, 0.12];
  }
  hurt(e: Enemy, dmg: number, from: THREE.Vector3, crit: boolean, heavy: boolean, way?: THREE.Vector3) {
    const b = this.blow(e);
    b.dmg += dmg;
    b.flags |= Number(crit) + 2 * Number(heavy);
    b.a = [from.x, from.z, way?.x ?? 0, way?.y ?? 0, way?.z ?? 0].map(short);
    if (b.t <= 0) this.loose(b);
  }
  pull(e: Enemy, to: THREE.Vector3, force: number, dt: number) {
    const b = this.blow(e);
    b.pull = [to.x, to.z, force, (b.pull?.[3] ?? 0) + dt];
  }
  turn(e: Enemy) {
    const p = this.g.player.pos;
    this.send(e, 'turn', [short(p.x), short(p.z)]);
  }
  chill(e: Enemy, pace: number, sec: number) {
    this.send(e, 'chill', [short(pace), short(sec)]);
  }

  // What the others say --------------------------------------------------------------------
  /** Somebody else says how the beasts of a pack are doing. */
  seen(m: { g: string; l: Row[] }) {
    const q = this.packs.get(m.g);
    if (!q || q.by === this.g.realm.id || !Array.isArray(m.l)) return;
    const live = this.live(q);
    const now = clock();
    for (const r of m.l) {
      const e = live.find((o) => o.nid === r[0] && !o.dead) ?? this.g.enemies.guest(q, r, this.rift);
      if (!e) continue;
      e.told = now;
      e.heed(r);
      q.wave = Math.max(q.wave, Math.floor(e.nid / 100));
    }
  }
  /** Somebody has struck one that this computer moves. */
  struck(m: { g: string; n: number; k: string; a: number[]; by: number }) {
    const q = this.packs.get(m.g);
    const e = q && this.live(q).find((o) => o.nid === m.n && !o.dead);
    if (!e || e.far || !m.a.every((v) => Number.isFinite(v))) return;
    const [a, b, c, d] = m.a;
    if (m.k === 'hurt' && a > 0) {
      e.by.add(m.by);
      e.hurt(a, new THREE.Vector3(c, e.pos.y, d), !!(b & 1), !!(b & 2), new THREE.Vector3(m.a[4] || 0, m.a[5] || 0, m.a[6] || 0), m.by);
    } else if (m.k === 'turn') e.turn(A.set(a, e.pos.y, b));
    else if (m.k === 'chill') e.chill(a, Math.min(b, 12));
    else if (m.k === 'pull') e.pull(A.set(a, e.pos.y, b), c, Math.min(d, 0.3));
  }
  fallen(m: { g: string; n: number; by: number[] }) {
    const q = this.packs.get(m.g);
    const e = q && this.live(q).find((o) => o.nid === m.n && !o.dead);
    e?.end(m.by);
  }
  own(m: { g: string; by: number; n: number; back: number }) {
    const q = this.packs.get(m.g);
    if (!q) return;
    [q.told, q.by, q.n, q.back] = [true, m.by, m.n, clock() + m.back / 1000];
    this.take(q);
  }

  // What this player has to say ---------------------------------------------------------------
  /** One of the beasts this computer moves is dead. */
  fell(e: Enemy) {
    const q = e.pack;
    if (!q || e.far || !this.g.realm.live) return;
    this.g.realm.send({ t: 'fell', g: q.id, n: e.nid, by: [...e.by], ...(e.boss && { boss: e.name }) });
    if (q.id[0] !== 'c' || this.live(q).some((o) => !o.dead)) return;
    q.back = clock() + (e.boss ? 900 : 75);
    this.g.realm.send({ t: 'clear', g: q.id, sec: e.boss ? 900 : 75 });
  }
  /** The spoils belong to whoever struck it, and to those who travel with them. */
  mineToo(e: Enemy) {
    const { realm, player } = this.g;
    if (!e.pack || !realm.on || e.by.has(realm.id)) return true;
    return e.pos.distanceTo(player.pos) < 90 && [...e.by].some((id) => realm.mate(id) || realm.me.dao?.id === id);
  }
}

/** What comes through, wave by wave. The last of all is somebody with a name. */
const HOSTS: { waves: [string, number][][]; warden: string; name: string }[] = [
  { waves: [[['imp', 5], ['hound', 2]], [['imp', 3], ['brute', 1], ['cultivator', 1]], [['imp', 3]]], warden: 'lord', name: 'The Rift Marshal' },
  { waves: [[['bat', 4], ['corpse', 1]], [['corpse', 4], ['bride', 1]], [['bat', 3]]], warden: 'horse', name: 'The Gaoler of Lost Roads' },
  { waves: [[['hound', 6]], [['brute', 2], ['bat', 3]], [['hound', 3]]], warden: 'ox', name: 'The Gate-Breaker' },
];

/** Every now and then the world tears open somewhere, for everybody. Whoever closes the tear is thanked by the whole realm. */
export class Rift {
  now: RiftNow | null = null;
  at = new THREE.Vector3();
  /** The nearest place with a name. */
  near = '';
  boss: Boss | null = null;
  private until = 0;
  private light = 0;
  private host = HOSTS[0];

  constructor(private g: Game, private herd: Herd) {}
  get left() {
    return Math.max(0, this.until - clock());
  }
  private get id() {
    return `e${this.now?.id}`;
  }
  hear(r: RiftNow | null) {
    const { g } = this;
    if (!r) {
      if (!this.now) return;
      const q = this.herd.packs.get(this.id);
      for (const e of g.enemies.list) if (q && e.pack === q) e.banish();
      if (this.at.distanceTo(g.player.pos) < 400) {
        A.copy(this.at).setY(this.at.y + 6);
        g.vfx.burst(A, '#ff5a6a', { n: 60, implode: true, spread: 7, size: 0.5, life: 0.8 });
        g.vfx.ring(A.copy(this.at).setY(this.at.y + 0.4), '#ffd0c0', 18, 1);
        g.audio.play('palm');
      }
      this.now = this.boss = null;
      return;
    }
    this.until = clock() + r.left / 1000;
    if (this.now?.id === r.id) return;
    this.now = r;
    this.host = r.lv >= 26 ? { ...HOSTS[r.seed % HOSTS.length], warden: 'asura', name: 'The Asura of the Open Wound' } : HOSTS[r.seed % HOSTS.length];
    this.place(r.seed);
    this.boss = { id: 'rift', kind: this.host.warden, name: this.host.name, level: r.lv, x: this.at.x, z: this.at.z, drops: [['demon', 4], ['riftshard', 2], ['stone', 40 + r.lv * 14]], wakes: 'It has come through itself, to see who keeps closing its doors' };
    g.audio.play('roar');
    bus.emit('banner', 'A demon rift has opened', `Near ${this.near}. It is marked in red on your map`, 'bad');
  }
  /** The same for everybody, out of the one number the realm has drawn. */
  private place(seed: number) {
    const { g } = this;
    const rng = new Rng(seed);
    const free = (l: { x: number; z: number }[], x: number, z: number, r: number) => l.every((q) => Math.hypot(q.x - x, q.z - z) > r);
    let [x, z] = [VILLAGE.x + 190, VILLAGE.z + 60];
    for (let i = 0; i < 500; i++) {
      const [a, r] = [rng.range(0, TAU), rng.range(230, 900)];
      const [px, pz] = [VILLAGE.x + Math.cos(a) * r, VILLAGE.z + Math.sin(a) * r];
      if (!free([SECT, TOWN], px, pz, 200) || g.world.landAt(px, pz, 200) || !free(SHRINES, px, pz, 60) || !free(BOSSES, px, pz, 90) || !free(g.enemies.camps, px, pz, 62) || !g.enemies.flat(px, pz)) continue;
      [x, z] = [px, pz];
      break;
    }
    this.at.set(x, g.world.hf.at(x, z), z);
    this.near = SHRINES.filter((s) => s.sky === undefined).reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)).name;
  }
  update(dt: number) {
    const { g, now, at } = this;
    if (!now) return;
    const d = at.distanceTo(g.player.pos);
    this.light -= dt;
    if (this.light <= 0 && d < 1500) {
      // Seen from far off as a red pillar, and from near by as a wound in the air.
      this.light = 2.3;
      g.vfx.beam(at, '#ff3348', 3.6, 150, 3);
      if (d < 300) {
        g.arts.fx.rift(A.copy(at).setY(at.y + 6.5), new THREE.Vector3(Math.cos(now.seed) * 0.3, 1, Math.sin(now.seed) * 0.3), 11, 2.7, '#ff4058', 0.42);
        g.vfx.ring(A.copy(at).setY(at.y + 0.3), '#ff4a5a', 9, 1.6);
      }
    }
    if (d < 120 && rnd.chance(dt * 26)) g.vfx.mote(at.x + rnd.range(-4, 4), at.y + rnd.range(0, 8), at.z + rnd.range(-4, 4), rnd.chance(0.5) ? '#ff4a5a' : '#ff9a6a', rnd.range(0.2, 0.5), 1.2, 1.3);
    if (d < 320) void g.enemies.bring([...new Set([...this.host.waves.flat().map((w) => w[0]), this.host.warden])]);
    const q = this.herd.packs.get(this.id);
    if (!q || !this.herd.mine(q)) return;
    if (this.herd.live(q).some((e) => !e.dead)) {
      q.gap = 2.6;
      return;
    }
    q.gap -= dt;
    if (q.gap > 0 || d > 150) return;
    if (q.wave >= this.host.waves.length - 1) {
      // Nothing more comes through. The realm is told, and closes it.
      q.gap = 5;
      g.realm.send({ t: 'clear', g: q.id });
      return;
    }
    q.wave++;
    const lv = Math.max(0, now.lv - 1);
    let n = q.wave * 100;
    for (const [kind, c] of this.host.waves[q.wave]) for (let i = c + Math.min(3, q.n - 1); i > 0; i--) this.come(q, n++, kind, lv);
    if (q.wave === this.host.waves.length - 1) this.come(q, n, this.host.warden, lv, this.boss);
    g.audio.play('roar');
    g.shake = Math.max(g.shake, 0.3);
    bus.emit('toast', q.wave === this.host.waves.length - 1 ? `${this.host.name} steps out of the rift` : `Wave ${q.wave + 1} of ${this.host.waves.length} comes through the rift`, 'bad');
  }
  private come(q: Pack, nid: number, kind: string, lv: number, boss: Boss | null = null) {
    const { g } = this;
    const [a, r] = [rnd.range(0, TAU), boss ? 0 : rnd.range(3, 9)];
    const e = g.enemies.spawn(kind, lv, this.at.x + Math.cos(a) * r, this.at.z + Math.sin(a) * r, boss);
    e.home.copy(this.at);
    e.eager = true;
    this.herd.join(e, q, nid);
    g.vfx.burst(e.center(A), '#ff4a5a', { n: 20, speed: 6, size: 0.4 });
  }
}
