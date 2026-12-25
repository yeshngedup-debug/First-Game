import * as THREE from 'three';
import { bus } from '../core/state';
import { clamp, dampAngle, Facing, rnd, TAU } from '../core/math';
import { BUILDINGS, hpFor, JOBS, MAX_BUILDING, REALMS, RECIPES, type Cost } from '../data/content';
import { weaponOf } from '../data/weapons';
import { Humanoid, type Act } from '../entities/humanoid';
import type { Game } from '../game';
import { HEART, HOME, PLOTS, SECT } from '../world/layout';
import { posts, type Post, type Work } from '../world/sectland';
import { isCloudrest } from '../data/sects';
import type { SectDoc } from '../net/realm';
import type { Ground } from '../world/layout';
import type { Site } from './survey';
import { nearLens, type Actor } from './player';

const A = new THREE.Vector3();

/** The crystal at the centre of the sect. */
class Heart implements Actor {
  pos = new THREE.Vector3();
  radius = 1.6;
  alive = true;
  hp = 1;
  max = 1;
  constructor(private g: Game) {
    this.move();
  }
  /** The sect stands somewhere else now. */
  move() {
    this.pos.set(HOME.x + HEART[0], HOME.h + 0.6, HOME.z + HEART[1]);
  }
  reset() {
    this.max = this.hp = hpFor(this.g.state.level) * 5 * (1 + this.g.state.lv('ward') * 0.5);
    this.alive = true;
  }
  hurt(d: number) {
    if (!this.alive) return;
    this.hp -= d;
    this.g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 3), '#8ff5df', { n: 10, speed: 5, size: 0.3 });
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
  }
}

/** How each kind of work looks: the gestures made at it, seconds from one to the next, how long each takes, and the sparks it gives. */
const WORKS: Record<Work, { acts: Act['name'][]; rest: [number, number]; long: number; c?: string }> = {
  guard: { acts: [], rest: [9, 9], long: 1 },
  tend: { acts: ['press', 'cast'], rest: [2.2, 5], long: 1.3, c: '#b8f59a' },
  draw: { acts: ['seal', 'raise'], rest: [2.6, 5], long: 1.7, c: '#8ff5df' },
  drill: { acts: ['slash1', 'slash2', 'slash3'], rest: [0.25, 0.9], long: 0.72 },
  sit: { acts: [], rest: [1.4, 3], long: 1, c: '#d8f0ff' },
  smith: { acts: ['slash2'], rest: [0.5, 1.1], long: 0.8, c: '#ffb45a' },
  ward: { acts: ['raise', 'seal'], rest: [3, 6], long: 1.8, c: '#9fe0ff' },
  talk: { acts: ['press'], rest: [5, 9], long: 1.2 },
};
/** Posts that are taken, so that no two stand in one place. */
const taken = new Set<string>();
const key = (p: Post) => `${p.x.toFixed(1)} ${p.z.toFixed(1)}`;

/** A disciple of the sect: walks to his work, does it for a while, and fights when demons come. */
class Disciple implements Actor {
  pos = new THREE.Vector3();
  radius = 0.4;
  alive = true;
  human: Humanoid;
  hp = 1;
  private yaw = rnd.range(0, TAU);
  private facing = new Facing();
  /** What he was told to do. */
  job = 'train';
  private post: Post | null = null;
  /** Corners still ahead on the way to the post. */
  private trail: [number, number][] = [];
  private t = 0;
  /** Seconds in which he has hardly come any further. */
  private stuck = 0;
  private fought = false;
  private act: (Act & { d: number }) | null = null;
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1);
  private cd = 0;
  constructor(private g: Game, i: number) {
    const f = i % 2 === 1;
    this.human = new Humanoid({ female: f, robe: ['#dfe8e2', '#c9dcd6'][(i >> 1) % 2], trim: '#3f7f86', inner: '#4a5f68', hair: ['#1d1a20', '#3a2a22', '#23262e'][i % 3], eye: '#4a6a6a', style: (['knot', 'long', 'tail'] as const)[i % 3], figure: f ? 'maid' : 'novice' }, 'sword', { outline: false });
    g.scene.add(this.human.group);
    this.revive();
  }
  /** Looks for work. The first time he is found at it already. */
  private seek(settled = false) {
    const lv = this.g.state.s.sect.lv;
    const free = [this.job, 'train', 'guard'].map((j) => posts(j, lv).filter((p) => !taken.has(key(p)))).find((q) => q.length);
    const old = this.post;
    if (old) taken.delete(key(old));
    this.t = rnd.range(35, 80);
    if (!free) return;
    const to = rnd.pick(free);
    this.post = to;
    taken.add(key(to));
    this.stuck = 0;
    if (settled) {
      this.pos.set(to.x, HOME.h, to.z);
      this.pos.y = this.g.world.ground(to.x, to.z, HOME.h + 2.4);
      this.yaw = to.turn;
      this.trail = [];
      return;
    }
    // Out by the walk he came, round the heart, and in by the other.
    const [hx, hz] = [HOME.x + HEART[0], HOME.z + HEART[1]];
    const out = Math.hypot(this.pos.x - hx, this.pos.z - hz) < 20 ? [] : [...(old?.way ?? [])].reverse();
    const last = out[out.length - 1] ?? [this.pos.x, this.pos.z];
    const first = to.way[0] ?? [to.x, to.z];
    const a = Math.atan2(last[1] - hz, last[0] - hx);
    const turn = Math.atan2(Math.sin(Math.atan2(first[1] - hz, first[0] - hx) - a), Math.cos(Math.atan2(first[1] - hz, first[0] - hx) - a));
    const n = Math.floor(Math.abs(turn) / 0.5);
    const round = Array.from({ length: n }, (_, i): [number, number] => {
      const q = a + (turn * (i + 1)) / (n + 1);
      return [hx + Math.cos(q) * 12.6, hz + Math.sin(q) * 12.6];
    });
    this.trail = [...out, ...round, ...to.way, [to.x, to.z]];
  }
  /** Leaves his post free for another. */
  leave() {
    if (this.post) taken.delete(key(this.post));
    this.post = null;
  }
  revive() {
    this.alive = true;
    this.hp = hpFor(this.g.state.level) * 0.7;
  }
  hurt(d: number, from?: THREE.Vector3) {
    if (!this.alive) return;
    this.hp -= d;
    this.human.rig.fx.uFlashC.value.set('#ff7a5a');
    this.human.rig.fx.uFlash.value = 0.7;
    if (from) this.human.rig.jolt.hit(this.pos.x - from.x, this.pos.z - from.z, this.yaw, 0.55);
    if (this.hp <= 0) this.alive = false;
  }
  update(dt: number, fighting: boolean) {
    const { g } = this;
    this.t -= dt;
    this.cd -= dt;
    if (!this.post && this.alive) this.seek(true);
    let speed = 0;
    let mode: 'ground' | 'sit' | 'dead' = this.alive ? 'ground' : 'dead';
    if (this.act) {
      this.act.t += dt / this.act.d;
      if (this.act.t >= 1) this.act = null;
    }
    const e = fighting && this.alive ? g.enemies.pick(this.pos, this.yaw, 36) : null;
    if (e) {
      const dx = e.pos.x - this.pos.x;
      const dz = e.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
      if (d > e.radius + 1.8) speed = 6.4;
      else if (this.cd <= 0) {
        this.cd = rnd.range(0.9, 1.5);
        this.act = { name: rnd.chance(0.5) ? 'slash1' : 'slash2', t: 0, d: 0.4 };
        this.human.draw(true);
        // Beasts that another computer moves are struck by the disciples there.
        if (!e.far) e.hurt(g.state.atk * 0.3 * rnd.range(0.8, 1.2), this.pos);
      }
      this.fought = true;
    } else if (this.alive) {
      if (this.fought && this.post) this.trail = [[this.post.x, this.post.z]];
      this.fought = false;
      if (this.t <= 0 && !this.trail.length) this.seek();
      const to = this.trail[0];
      const post = this.post;
      if (to) {
        const dx = to[0] - this.pos.x;
        const dz = to[1] - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < (this.trail.length > 1 ? 1.3 : 0.25)) this.trail.shift();
        else {
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 5, dt);
          speed = Math.min(1.9, 0.5 + d * 2);
        }
        this.human.draw(false);
      } else if (post) {
        const w = WORKS[post.work];
        // A guard's eyes wander.
        const look = post.work === 'guard' ? Math.sin(g.time * 0.23 + post.x) * 0.5 : 0;
        this.yaw = dampAngle(this.yaw, post.turn + look, 4, dt);
        if (post.work === 'sit') mode = 'sit';
        this.human.draw(post.work === 'drill' || post.work === 'smith');
        if (this.cd <= 0 && !this.act) {
          this.cd = rnd.range(...w.rest) + w.long;
          if (w.acts.length) this.act = { name: rnd.pick(w.acts), t: 0, d: w.long };
          if (w.c) {
            const [fx, fz] = [this.pos.x + Math.sin(this.yaw) * 1.1, this.pos.z + Math.cos(this.yaw) * 1.1];
            for (let i = 0; i < 5; i++) g.vfx.mote(fx + rnd.range(-0.5, 0.5), this.pos.y + rnd.range(0.4, 1.2), fz + rnd.range(-0.5, 0.5), w.c, 0.13, 1.6, 0.9);
          }
        }
      }
    }
    if (speed) {
      const [x, z] = [this.pos.x, this.pos.z];
      this.pos.x += Math.sin(this.yaw) * speed * dt;
      this.pos.z += Math.cos(this.yaw) * speed * dt;
      g.world.collide(this.pos, 0.4);
      // Something stands in the way: go on to the next corner, or stay and work where he is.
      this.stuck = !e && Math.hypot(this.pos.x - x, this.pos.z - z) < speed * dt * 0.3 ? this.stuck + dt : 0;
      if (this.stuck > 1.2) {
        this.trail.shift();
        this.stuck = 0;
      }
    }
    this.pos.y = g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.3);
    this.human.group.position.copy(this.pos);
    this.human.group.rotation.y = this.facing.to(this.yaw, 16, 11, dt);
    const { jolt } = this.human.rig;
    jolt.off();
    this.human.animate(dt, { mode, speed, act: this.act, ground: this.under });
    if (this.alive) jolt.put(dt);
    this.human.rig.fade(nearLens(g, this.pos));
  }
}

export class Sect {
  heart: Heart;
  people: Disciple[] = [];
  private recruit = 60;
  private near = false;
  constructor(private g: Game) {
    this.heart = new Heart(g);
    this.heart.reset();
  }
  /** Stands the sect as this journey has left it. Until then the title shows it at its height. */
  settle() {
    this.stand();
    this.around();
  }
  /** Puts up the sect's own halls where it stands. Without a place of its own nothing is put up. */
  private stand(show = false) {
    const { world } = this.g;
    const { founded, lv, broken, name } = this.s;
    world.moveHome(this.at);
    this.heart.move();
    this.people.forEach((p) => p.leave());
    if (!this.at) return;
    world.sectland.style(name || 'Cloudrest Sect');
    world.setSect(founded, lv, broken, show);
  }
  /** Where the sect stands. Null for whoever has none, and for a sect that is still looking for a place. */
  get at(): Ground | null {
    return this.s.founded ? this.s.at : null;
  }
  /** The levels of all its halls together: so much has to be carried when it moves. */
  get weight() {
    return Object.values(this.s.lv).reduce((a, b) => a + b, 0);
  }
  /** The place in words. */
  get place() {
    return this.at ? (isCloudrest(this.at) ? 'Cloudrest Terrace' : this.g.world.region(this.at.x, this.at.z)) : '';
  }
  /** The other sects have built, moved or gone. */
  around() {
    if (this.g.started) this.g.world.neighbours(this.g.realm.lands);
  }
  get s() {
    return this.g.state.s.sect;
  }
  get cap() {
    return this.g.state.lv('quarters') * 6;
  }
  get idle() {
    return this.s.disciples - JOBS.reduce((n, j) => n + (this.s.jobs[j.id] ?? 0), 0);
  }
  /** Disciples standing guard, available as fighters during an invasion. */
  get guards(): Actor[] {
    return this.g.invasion.fighting ? this.people.slice(0, this.guardCount) : [];
  }
  get guardCount() {
    return Math.min(this.s.jobs.guard ?? 0, this.people.length);
  }
  inside(p: THREE.Vector3) {
    return !!this.at && Math.hypot(p.x - HOME.x, p.z - HOME.z) < SECT.r + 8 && Math.abs(p.y - HOME.h) < 30;
  }

  /** The realm says how the sect stands. `did` is what has just happened to it. */
  hear(doc: SectDoc | null, did: string) {
    const { g } = this;
    const { s } = g.state;
    const had = this.s.founded, was = JSON.stringify([had, this.s.name, this.s.lv, this.s.broken]), place = JSON.stringify(this.at);
    if (doc) {
      Object.assign(this.s, { founded: true, name: doc.name, lv: { ...doc.lv }, broken: { ...doc.broken }, disciples: doc.disciples, jobs: { ...doc.jobs }, renown: doc.renown, at: doc.at });
      s.invasions = doc.wins;
      s.nextInvasion = doc.next;
    } else {
      Object.assign(this.s, { founded: false, name: '', lv: {}, broken: {}, disciples: 0, jobs: {}, renown: 0, at: null });
      g.invasion.quiet();
    }
    // At the title the terrace is shown at its height, whoever is looking.
    if (!g.started) return;
    const now = JSON.stringify([this.s.founded, this.s.name, this.s.lv, this.s.broken]);
    if (JSON.stringify(this.at) !== place) {
      this.stand(!!did && !!doc);
      this.heart.reset();
      // Whatever stood on the old ground goes, unless somebody else has it now.
      this.around();
    } else if (now !== was && this.at) {
      if (this.s.name) g.world.sectland.style(this.s.name);
      g.world.setSect(this.s.founded, this.s.lv, this.s.broken, !!did);
      if (!had || !doc) this.heart.reset();
    }
    const [what, id] = did.split(':');
    const hall = BUILDINGS.find((b) => b.id === id);
    if (did === 'found') {
      this.raise('hall');
      bus.emit('banner', this.s.name, `A new sect rises: ${this.place}`, 'good');
      g.audio.play('gong');
    } else if (did === 'settle' && doc) {
      this.raise('hall');
      bus.emit('banner', doc.name, `The sect stands here now: ${this.place}`, 'good');
      g.audio.play('gong');
    } else if (doc && !had) {
      bus.emit('banner', doc.name, this.at ? `You are one of us now. Your home: ${this.place}` : 'You are one of us now', 'good');
      g.audio.play('gong');
    } else if (did === 'out') bus.emit('toast', 'You belong to no sect now', 'warn');
    else if (what === 'raise' && hall) {
      this.raise(id);
      bus.emit('toast', `${hall.name} raised to level ${this.s.lv[id]}`, 'good');
    } else if (what === 'mend' && hall) {
      g.audio.play('build');
      bus.emit('toast', `${hall.name} repaired`, 'good');
    } else if (did === 'disciple') bus.emit('toast', 'A disciple has joined the sect', 'good');
    if (id === 'ward') this.temper();
    bus.emit('sect', id ?? did);
  }
  /** What the hero may do in the sect: 0 outer disciple, 1 inner, 2 elder, 3 master. Alone everybody is master. */
  get standing() {
    const { realm } = this.g;
    return realm.on ? ['outer', 'inner', 'elder', 'master'].indexOf(realm.sect?.rank ?? 'outer') : 3;
  }
  /** What there is to build with: the sect's chest and the hero's own bag. */
  store(id: string) {
    const { realm, state } = this.g;
    return Math.floor(state.count(id)) + (realm.on ? (realm.sect?.chest[id] ?? 0) : 0);
  }
  affords(c: Cost) {
    return Object.entries(c).every(([i, n]) => this.store(i) >= n);
  }

  /** Takes the whole sect to another place. The chest helps to pay. */
  shift(site: Site) {
    const { g } = this;
    if (!this.s.founded || site.why || !site.at) return false;
    const { chest } = g.realm.sect ?? { chest: {} as Record<string, number> };
    const paid = Object.fromEntries(Object.entries(site.cost).map(([i, n]) => [i, Math.max(0, n - (g.realm.on ? (chest[i] ?? 0) : 0))] as const).filter(([, n]) => n > 0));
    if (!g.state.pay(paid)) {
      g.audio.play('deny');
      return false;
    }
    g.survey.stop();
    if (g.realm.on) {
      g.realm.send({ t: 'sect', k: 'settle', at: site.at, rough: site.rough, paid });
      return true;
    }
    this.s.at = site.at;
    g.world.neighbours([]);
    this.stand(true);
    g.world.neighbours([]);
    this.raise('hall');
    this.heart.reset();
    bus.emit('banner', this.s.name, `The sect stands here now: ${this.place}`, 'good');
    bus.emit('sect', 'settle');
    g.audio.play('gong');
    g.state.save();
    return true;
  }
  found(name: string, site: Site) {
    const { g } = this;
    if (this.s.founded || site.why || !site.at || !g.state.pay(site.cost)) return false;
    g.survey.stop();
    if (g.realm.on) {
      g.realm.send({ t: 'sect', k: 'found', name, at: site.at, rough: site.rough, paid: site.cost });
      return true;
    }
    this.s.at = site.at;
    this.s.founded = true;
    this.s.name = name;
    this.s.lv.hall = 1;
    g.state.s.nextInvasion = 420;
    this.stand(true);
    this.raise('hall');
    this.heart.reset();
    bus.emit('banner', name, `A new sect rises: ${this.place}`, 'good');
    bus.emit('sect', 'found');
    g.audio.play('gong');
    return true;
  }
  private raise(id: string) {
    const { g } = this;
    const p = g.world.plotPos(id);
    g.audio.play('build');
    const wide = id === 'hall' ? 11 : 6.5;
    g.shake = Math.max(g.shake, 0.3);
    g.vfx.ring(A.copy(p).setY(p.y + 0.4), '#ffe0a0', wide * 1.8, 0.9);
    g.vfx.beam(p, '#ffe9b8', 4, 34, 2.8);
    // Earth and light for as long as it is coming up.
    for (let i = 0; i < 9; i++) g.later(i * 0.28, () => {
      g.vfx.burst(A.copy(p).setY(p.y + 0.6), i % 2 ? '#e8d8b0' : '#b9a583', { n: 34, speed: 6, up: 3.4, size: 0.9, spread: wide, life: 1.3, grav: 2 });
      g.shake = Math.max(g.shake, 0.22 * (1 - i / 9));
    });
    g.later(2.3, () => {
      g.vfx.ring(A.copy(p).setY(p.y + 0.4), '#fff0c8', wide * 2.4, 1.1);
      g.vfx.burst(A.copy(p).setY(p.y + 5), '#ffe9b0', { n: 60, speed: 5, up: 2, size: 0.3, spread: wide * 0.8, life: 2, grav: 0.3 });
    });
  }
  /** Why a building cannot be raised right now, or null. */
  blocked(id: string): string | null {
    const lv = this.s.lv[id] ?? 0;
    if (this.s.broken[id]) return null;
    if (lv >= MAX_BUILDING) return 'Fully raised';
    if (id !== 'hall' && lv >= (this.s.lv.hall ?? 0)) return `Needs Sect Hall level ${lv + 1}`;
    if (id === 'hall' && lv >= 1 && this.g.state.s.realm < lv) return lv === 1 ? 'Needs Foundation Establishment' : 'Needs Golden Core';
    return null;
  }
  build(id: string) {
    const { g } = this;
    const cost = g.state.buildCost(id);
    if (g.realm.on) {
      if (this.blocked(id) || this.standing < 2 || !this.affords(cost)) {
        g.audio.play('deny');
        return false;
      }
      // The chest pays first. What it lacks comes out of the bag.
      const paid = Object.fromEntries(Object.entries(cost).map(([i, n]) => [i, Math.max(0, n - (g.realm.sect?.chest[i] ?? 0))] as const).filter(([, n]) => n > 0));
      if (!g.state.pay(paid)) return false;
      g.realm.send({ t: 'sect', k: 'build', id, paid });
      return true;
    }
    if (this.blocked(id) || !g.state.pay(cost)) {
      g.audio.play('deny');
      return false;
    }
    const b = BUILDINGS.find((q) => q.id === id)!;
    const mend = !!this.s.broken[id];
    if (mend) {
      delete this.s.broken[id];
      bus.emit('toast', `${b.name} repaired`, 'good');
    } else {
      this.s.lv[id] = (this.s.lv[id] ?? 0) + 1;
      this.s.renown += 10;
      bus.emit('toast', `${b.name} raised to level ${this.s.lv[id]}`, 'good');
    }
    g.world.setSect(true, this.s.lv, this.s.broken, true);
    if (!mend) this.raise(id);
    else g.audio.play('build');
    if (id === 'ward') this.temper();
    bus.emit('sect', id);
    g.state.save();
    return true;
  }
  /** A stronger ward adds to the heart; it does not undo the damage of a fight. */
  private temper() {
    const lost = this.g.invasion.fighting ? this.heart.max - this.heart.hp : 0;
    this.heart.reset();
    this.heart.hp = Math.max(1, this.heart.hp - lost);
  }
  brew(id: string) {
    const { g } = this;
    const r = RECIPES.find((q) => q.id === id)!;
    if (g.state.lv('alchemy') < r.hall || !g.state.pay(r.cost)) {
      g.audio.play('deny');
      return false;
    }
    g.state.add(id, r.make);
    g.audio.play('chest');
    bus.emit('brew', id);
    return true;
  }
  /** Why a weapon cannot be forged yet, or nothing. */
  unforged(id: string) {
    const { state } = this.g, w = weaponOf(id);
    if (state.level < w.level) return `From ${REALMS[w.level >> 2].name} on`;
    if (state.lv('forge') < w.hall) return `Sword Forge level ${w.hall}`;
    return '';
  }
  /** Forges another weapon. A plain one takes no more than a fire and an anvil. */
  make(id: string) {
    const { g } = this, { s } = g.state, w = weaponOf(id);
    if (s.arms.includes(id)) return this.carry(id);
    if (this.unforged(id) || !g.state.pay(w.cost)) {
      g.audio.play('deny');
      return false;
    }
    s.arms.push(id);
    g.audio.play('build');
    bus.emit('toast', `${w.name} is yours`, 'good');
    return this.carry(id);
  }
  /** Takes up a weapon that is owned already. */
  carry(id: string) {
    const { g } = this, { s } = g.state;
    if (!s.arms.includes(id) || s.arm === id) return false;
    s.arm = id;
    g.player.rearm();
    // The others should see it at once.
    g.state.save();
    return true;
  }
  forgeCost(): Cost {
    const l = this.g.state.s.sword;
    return { stone: Math.round(30 * Math.pow(1.45, l)), ore: Math.round(4 + l * 3), ...(l >= 4 ? { core: 2 + l } : {}), ...(l >= 8 ? { ember: l - 6 } : {}) };
  }
  forge() {
    const { g } = this;
    if (g.state.s.sword >= g.state.lv('forge') * 4 || !g.state.pay(this.forgeCost())) {
      g.audio.play('deny');
      return false;
    }
    g.state.s.sword++;
    g.player.suit();
    g.audio.play('build');
    bus.emit('toast', `Your weapon is now rank ${g.state.s.sword}`, 'good');
    bus.emit('forge');
    return true;
  }
  assign(job: string, d: number) {
    const j = this.s.jobs;
    if (d > 0 && this.idle <= 0) return;
    if (this.g.realm.on) return this.g.realm.send({ t: 'sect', k: 'job', id: job, d });
    j[job] = Math.max(0, (j[job] ?? 0) + d);
  }

  /** Income per minute. */
  rates(): Record<string, number> {
    if (!this.s.founded) return {};
    const st = this.g.state;
    const j = this.s.jobs;
    return {
      herb: st.lv('garden') * 2 + (j.gather ?? 0) * 0.5,
      bamboo: (j.gather ?? 0) * 0.4,
      stone: st.lv('vein') * 6 + (j.mine ?? 0) * 1.2,
      ore: (j.mine ?? 0) * 0.45,
      qi: (j.train ?? 0) * st.need * 0.006,
    };
  }
  private produce(sec: number) {
    const got: Record<string, number> = {};
    for (const [id, r] of Object.entries(this.rates())) {
      if (!r) continue;
      if (id === 'qi') {
        this.g.state.gainQi((r / 60) * sec);
        continue;
      }
      const f = (this.s.frac[id] ?? 0) + (r / 60) * sec;
      const n = Math.floor(f);
      this.s.frac[id] = f - n;
      if (n) {
        this.g.state.add(id, n, true);
        got[id] = n;
      }
    }
    return got;
  }
  /** Goods gathered while the game was closed, up to eight hours. */
  offline() {
    if (!this.s.founded) return null;
    const sec = clamp((Date.now() - this.g.state.s.t) / 1000, 0, 8 * 3600);
    if (sec < 120) return null;
    const got = this.produce(sec * 0.6);
    return Object.keys(got).length ? { min: Math.round(sec / 60), got } : null;
  }

  update(dt: number) {
    if (!this.s.founded) return;
    const { g } = this;
    this.produce(dt);
    if (!this.at) {
      for (const p of this.people) p.human.group.visible = false;
      return;
    }
    // In the shared world the realm sends new disciples.
    if (!g.realm.on) this.recruit -= dt * (1 + this.s.renown / 200);
    if (this.recruit <= 0) {
      this.recruit = 55;
      if (this.s.disciples < this.cap) {
        this.s.disciples++;
        const j = JOBS.reduce((a, b) => ((this.s.jobs[a.id] ?? 0) <= (this.s.jobs[b.id] ?? 0) ? a : b));
        this.s.jobs[j.id] = (this.s.jobs[j.id] ?? 0) + 1;
        bus.emit('toast', `A disciple has joined and will ${j.name.toLowerCase()}`, 'good');
        bus.emit('sect', 'disciple');
      }
    }
    const d = Math.hypot(g.player.pos.x - HOME.x, g.player.pos.z - HOME.z);
    this.near = this.near ? d < 210 : d < 180;
    const want = this.near ? Math.min(this.s.disciples, g.quality === 0 ? 4 : 8) : 0;
    while (this.people.length < want) this.people.push(new Disciple(g, this.people.length));
    // The guards first, for they are the ones who fight; then one of every other calling by turns.
    const list = Array.from({ length: this.guardCount }, () => 'guard');
    const others = ['gather', 'mine', 'train'].map((j) => Array.from({ length: this.s.jobs[j] ?? 0 }, () => j));
    for (let k = 0; others.some((q) => q.length > k); k++) for (const q of others) if (q[k]) list.push(q[k]);
    this.people.forEach((p, i) => {
      p.job = list[i] ?? 'train';
      if (i >= want) p.leave();
      p.human.group.visible = i < want;
      if (i < want) p.update(dt, g.invasion.fighting && i < this.guardCount);
    });
    // Smoke, sparks and drifting qi show which halls are working.
    if (this.near && rnd.chance(dt * 5)) {
      const id = rnd.pick(Object.keys(PLOTS));
      if (g.state.lv(id)) {
        const p = g.world.plotPos(id);
        const c = { alchemy: '#ffb070', forge: '#ff8a4a', vein: '#8ff5df', ward: '#8fe0ff', garden: '#c9ffb0' }[id];
        if (c) g.vfx.mote(p.x + rnd.range(-3, 3), p.y + 1.2, p.z + rnd.range(-3, 3), c, 0.24, 2.4, 0.9);
      }
    }
  }
}
