import * as THREE from 'three';
import { bus } from '../core/state';
import { angleDelta, clamp, damp, dampAngle, Facing, fmt, rnd, Rng, smooth, TAU } from '../core/math';
import { ALL_BOSSES, BEASTS, BOSSES, GUARDIANS, qiNeed, type Beast, type Body, type Boss, type Move } from '../data/content';
import { bodyHere, bringBody, dropBody, enemyModel, idleBody, type BeastAnim, type EnemyModel } from '../entities/beasts';
import { Duelist } from '../entities/duelist';
import type { Game } from '../game';
import type { Pack, Rift } from '../net/herd';
import { short } from '../net/pose';
import { CAMPS, COURT, FIRST_SHRINES, HALF, ISLES, SECT, TOWN, VILLAGE, ZONES, type Isle } from '../world/layout';
import { holdOn } from '../world/isles';
import { harder, richer, tougher } from '../data/lives';
import { SMOKE_QI } from '../data/home';
import type { Actor } from './player';
import { steeds } from './pet';
import { SWEEP } from './vfx';

type St = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'home' | 'ashes' | 'dead';
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();

/** Seconds a blow takes once it is loosed. */
const LASTS: Record<Move, number> = { bite: 0.34, slam: 0.34, bolt: 0.34, sweep: 0.42, charge: 0.55, hook: 0.85, leap: 0.6, dive: 0.8, whirl: 1.7, storm: 1.8, raise: 0.6 };
/** Jaws, fists and claws set out this long before the blow counts, so that they are there when it does. */
const LEAD: Partial<Record<Move, number>> = { bite: 0.1, slam: 0.1, sweep: 0.08 };
/** How far a head sticks out in front of the body, for those who go on four legs. */
const SNOUT: Partial<Record<Body, number>> = { wolf: 0.45, boar: 0.4, fox: 0.35, hound: 0.45, tiger: 0.6, whitetiger: 0.6, dragon: 0.8, scorpion: 0.4, spider: 0.3, serpent: 0.5, tortoise: 0.4 };
/** Blows that keep the direction their mark was drawn in. */
const SET: Move[] = ['charge', 'sweep', 'hook', 'leap', 'dive'];
/** How tall they stand, and where their hearts are. */
const TALL: Partial<Record<Body, number>> = { wolf: 1.15, boar: 1.2, fox: 1.1, imp: 1.25, ape: 2.4, brute: 2.5, lord: 2.6, cultivator: 2.4, tortoise: 2.2, ox: 2.75, horse: 2.75, asura: 3.7, corpse: 2.1, bride: 2.3, hound: 1.4, bat: 1.9, tiger: 1.75, serpent: 1.9, spider: 1.9, scorpion: 2, golem: 3.2, dragon: 2.1, phoenix: 1.7, whitetiger: 1.8, guardian: 2.1, duelist: 1.95 };
const HEART: Partial<Record<Body, number>> = { crane: 1.1, bat: 1.05, brute: 1.2, lord: 1.25, ox: 1.3, horse: 1.3, asura: 1.7, corpse: 1, bride: 1.25, tiger: 0.95, serpent: 0.8, spider: 0.85, scorpion: 0.6, golem: 1.6, dragon: 1.05, phoenix: 1, whitetiger: 0.95, guardian: 1.05, duelist: 1.05 };
/** The heavy ones are heard coming. */
const HEAVY: Body[] = ['brute', 'lord', 'ox', 'horse', 'asura', 'golem'];
/** Those who eat, or follow a scent, while nobody disturbs them. */
const GRAZES: Body[] = ['boar', 'fox', 'tortoise', 'tiger'];
/** Blows that reach somebody high above, or far below. */
const FAR: Move[] = ['bolt', 'hook', 'dive', 'storm', 'raise'];
/** How far a chain is thrown, how wide a dead hound bursts, and how long after its death. */
const [THROW, BLAST, FUSE] = [13, 2.7, 0.6];
/** Blows for which whoever flies has to come down. */
const LOW: Move[] = ['bite', 'slam', 'sweep', 'charge', 'whirl'];
/** What a master does about somebody who hangs in the air above it, and from how high up on. */
const SKYWARD: Move[] = ['bolt', 'storm'];
const OVER = 5;
/** How much deeper a blow goes into somebody who has lost their footing. */
const OPEN = 1.5;
/** How long a bird lies in its ashes, and how far the fire reaches when it rises. */
const [ASHES, RISE] = [3.4, 6.5];
/** States and blows by number, as they travel from the computer that moves a beast to the others. Only ever add to the end. */
const STATES: St[] = ['idle', 'chase', 'windup', 'strike', 'recover', 'hurt', 'home', 'ashes', 'dead'];
const MOVES: Move[] = ['bite', 'slam', 'bolt', 'sweep', 'charge', 'hook', 'leap', 'dive', 'whirl', 'storm', 'raise'];
/** Blows that are meant for a place, and those that carry the beast along with them. */
const SPOTTED: Move[] = ['hook', 'leap', 'dive'];
const CARRIES: Move[] = ['charge', 'leap', 'dive', 'whirl'];
const [MASTER, INVADES, RAISED, HASTES, AGAIN, RAGES, REBORN] = [1, 2, 4, 8, 16, 32, 64];
/** One beast as the others are told of it: number, kind, level, place (3), facing, health, state, count of states, blow, time in the state, whom it means, where that is (3), face, marks, how long it lies, how long open, pace, footing, and who has struck it. */
export type Row = [number, string, ...number[]];
/** What was last heard of a beast that somebody else moves. */
interface Heard { x: number; y: number; z: number; yaw: number; vx: number; vz: number; at: number; st: St; seq: number; move: Move; t: number; spot: THREE.Vector3; marks: number; down: number; open: number; done: number; wound: number }

export const beastHp = (lv: number) => 62 * Math.pow(1.275, lv);
export const beastAtk = (lv: number) => 9 * Math.pow(1.24, lv);

export class Enemy {
  pos = new THREE.Vector3();
  home = new THREE.Vector3();
  yaw = rnd.range(0, TAU);
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  scale: number;
  dead = false;
  st: St = 'idle';
  t = 0;
  name: string;
  /** Invaders march on the sect heart. */
  invader = false;
  goal: Actor | null = null;
  private wander = rnd.range(0, 4);
  private wx = 0;
  private wz = 0;
  private speed = 0;
  /** The way it is going, which takes a moment to change, and the way it is seen to face. */
  private gx = 0;
  private gz = 0;
  private facing = new Facing();
  private hitOnce = false;
  private move: Move;
  private kv = new THREE.Vector3();
  private cool = rnd.range(0.3, 1.4);
  private tele: { stop: () => void } | null = null;
  private line: { stop: () => void } | null = null;
  /** It goes about in a borrowed skin until its own has been fetched. */
  lent = false;
  /** Called back from the dead: it leaves nothing behind the second time. */
  risen = false;
  /** How far off the ground it is in the middle of a hop, how far through the hop, and how hard it has just come down. */
  private lift = 0;
  private beat = 0;
  private landed = 0;
  /** Whom it holds, and where a leap, a dive or a chain is meant to end. */
  private prey: Actor | null = null;
  private hold = 0;
  private spot = new THREE.Vector3();
  /** Where a bite or a slam will fall. */
  private mark = new THREE.Vector3();
  private start = new THREE.Vector3();
  private tip = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private pulse = 0;
  private count = 0;
  private fuse = 0;
  /** How far it has been driven: which of its faces looks at its enemy, for those who change. */
  private phase = 0;
  /** It has been to ashes and back. How much of its body is embers, how many leaps it has made in a row, and when its next cloud or spark is due. */
  private reborn = false;
  thin = 0;
  private again = 0;
  private air = 0;
  private glyph = 0;
  /** Which way its enemy is going, and how fast they turn. */
  private course = 0;
  private bend = 0;
  /** Until it may call the dead, or slip away, again. */
  private rest = 0;
  private hasty = false;
  private called: Grave[] = [];
  /** How near it is to losing its footing, and once it has: how long it takes to get up, and for how long yet it lies open. */
  private stagger = 0;
  private down = 0.42;
  open = 0;
  /** Its last blow was thrown back at it. It is told at once and feels it on its next step. */
  private turned = false;
  /** Seconds since it was last hit, and for how long the shock of it keeps its feet still. */
  private since = 9;
  private daze = 0;
  private alt = 0;
  private enraged = false;
  /** Shared with other players: its pack, its number in it, everybody who has struck it, and how often its state has changed. */
  pack: Pack | null = null;
  nid = 0;
  /** It has come for this player and for nobody else, and no other computer hears of it. */
  own = false;
  /** The floating isle it keeps to. */
  isle: Isle | null = null;
  /** The colossus: its health is counted in blows, each as hard as whoever deals it can strike, and somebody else keeps the count. */
  titan: { hit: (blows: number) => void } | null = null;
  by = new Set<number>();
  seq = 0;
  /** Another player's computer moves it. Here it is only shown, and what it does to this player is settled here. */
  far = false;
  net: Heard | null = null;
  /** When it was last heard of. */
  told = 0;
  /** It needs nobody to come close. */
  eager = false;
  /** A bell of the Frozen Pagoda called it. */
  bell = false;
  private thrower = new THREE.Vector3();
  private ghost: Actor = { pos: new THREE.Vector3(), radius: 0.4, alive: true, soul: -1, hurt() {} };
  /** How fast time runs for it, and for how long yet. Ice stops it, a sword domain slows it. */
  pace = 1;
  private held = 0;

  constructor(private g: Game, public kind: string, public def: Beast, public model: EnemyModel, public lv: number, public boss: Boss | null) {
    this.scale = (def.scale ?? 1) * (boss ? (def.grand ?? 1.75) : rnd.range(0.94, 1.08));
    this.maxHp = this.hp = beastHp(lv) * def.hp * (boss ? (def.hp >= 8 ? 8 : 11) : 1);
    this.atk = beastAtk(lv) * def.atk * (boss ? 1.5 : 1) * harder(g.state.s.life);
    this.radius = def.radius * this.scale;
    this.name = boss?.name ?? def.name;
    this.move = def.move;
    this.alt = def.flying ? (def.body === 'bat' ? 4.3 : 3.2) : 0;
    this.wear(model);
  }
  wear(model: EnemyModel) {
    this.model = model;
    model.rig.group.scale.setScalar(this.scale);
    model.tread?.(HEAVY.includes(this.def.body) ? this.tread : undefined);
  }
  private tread = () => {
    const { g } = this;
    const d = this.pos.distanceTo(g.player.pos);
    if (d > 24 || this.speed < 0.8) return;
    if (d < 15) g.audio.play('stomp');
    if (this.boss) g.shake = Math.max(g.shake, 0.14 * (1 - d / 24));
    if (rnd.chance(0.6)) g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 0.1), '#b8a890', { n: 5, speed: 1.6, up: 0.6, size: 0.6, life: 0.7, spread: 0.5, dust: true });
  };
  center(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + this.lift + (HEART[this.def.body] ?? 0.75) * this.scale);
  }
  get top() {
    return this.pos.y + this.lift + (TALL[this.def.body] ?? 1.55) * this.scale;
  }
  private go(s: St) {
    // Whatever cuts a blow short lets go of whoever was caught in it.
    if (s === 'hurt' || s === 'dead' || s === 'home') this.drop();
    if (s === 'chase' && !this.far) this.move = this.choose();
    if (s !== 'hurt') this.open = 0;
    this.st = s;
    this.t = 0;
    this.seq++;
    // What the others have to see coming is told at once.
    if (this.pack && (s === 'windup' || s === 'hurt' || s === 'ashes')) this.pack.due = 0;
  }
  /** Woken by one of its own. */
  rouse() {
    this.st = 'chase';
    this.seq++;
  }

  // Beasts that several players see ------------------------------------------------------
  tell(): Row {
    const { goal, g } = this;
    const who = !goal ? 0 : goal === g.player ? g.realm.id : goal === g.sect.heart ? -1 : (goal.soul ?? -2);
    const to = SPOTTED.includes(this.move) && (this.st === 'windup' || this.st === 'strike') ? this.spot : (goal ?? this).pos;
    const marks = (this.boss ? MASTER : 0) | (this.invader ? INVADES : 0) | (this.risen ? RAISED : 0) | (this.hasty ? HASTES : 0) | (this.again ? AGAIN : 0) | (this.enraged ? RAGES : 0) | (this.reborn ? REBORN : 0);
    return [
      this.nid, this.kind, this.lv, short(this.pos.x), short(this.pos.y), short(this.pos.z), short(this.yaw), Math.round((this.hp / this.maxHp) * 1e4) / 1e4, STATES.indexOf(this.st), this.seq, MOVES.indexOf(this.move), short(this.t),
      who, short(to.x), short(to.y), short(to.z), this.phase, marks, short(this.down), short(this.open), short(this.pace), short(this.footing), ...this.by,
    ];
  }
  /** Listens to whoever moves it. */
  heed(r: Row) {
    const [, , , x, y, z, yaw, hp, st, seq, move, t, who, sx, sy, sz, phase, marks, down, open, pace, footing, ...by] = r as unknown as number[];
    const now = performance.now() / 1000;
    let n = this.net;
    if (!n) {
      n = this.net = { x, y, z, yaw, vx: 0, vz: 0, at: now, st: 'idle', seq: -1, move: 'bite', t: 0, spot: new THREE.Vector3(), marks, down, open, done: -1, wound: -9 };
      this.pos.set(x, y, z);
      this.yaw = yaw;
      this.phase = phase;
      this.enraged = !!(marks & RAGES);
      this.risen = !!(marks & RAISED);
      this.hp = hp * this.maxHp;
    } else {
      const gap = clamp(now - n.at, 0.05, 0.5);
      const d = Math.hypot(x - n.x, z - n.z);
      const k = d > 9 ? 0 : 0.6;
      n.vx = d > 9 ? 0 : n.vx + ((x - n.x) / gap - n.vx) * k;
      n.vz = d > 9 ? 0 : n.vz + ((z - n.z) / gap - n.vz) * k;
      [n.x, n.y, n.z, n.yaw, n.at] = [x, y, z, yaw, now];
    }
    [n.st, n.seq, n.move, n.t, n.marks, n.down, n.open] = [STATES[st] ?? 'chase', seq, MOVES[move] ?? 'bite', t, marks, down, open];
    n.spot.set(sx, sy, sz);
    this.by = new Set(by);
    this.reborn = !!(marks & REBORN);
    // A blow that has just been dealt here has perhaps not been counted over there yet.
    if (hp * this.maxHp < this.hp || this.since > 0.5) this.hp = Math.max(1, hp * this.maxHp);
    if (pace < 1) [this.pace, this.held] = [pace, Math.max(this.held, 0.35)];
    if (open <= 0) this.stagger = footing * this.limit;
    const { g } = this;
    const goal = who === 0 ? null : who === g.realm.id ? g.player : who === -1 ? g.sect.heart : who > 0 ? (g.realm.fellows.map.get(who) ?? this.ghost) : this.ghost;
    this.ghost.pos.copy(n.spot);
    if (this.st !== 'windup' && this.st !== 'strike') this.goal = goal;
    this.obey();
  }
  /** Does what it was last heard doing, but always finishes a blow whose mark has been seen on the ground here. */
  private obey() {
    const n = this.net;
    if (!n || n.done === n.seq || this.dead) return;
    const busy = this.st === 'windup' || this.st === 'strike';
    switch (n.st) {
      case 'windup': {
        if (busy) return;
        n.done = n.wound = n.seq;
        this.move = n.move;
        this.hasty = !!(n.marks & HASTES);
        this.again = n.marks & AGAIN ? 1 : 0;
        this.enraged = !!(n.marks & RAGES);
        this.yaw = n.yaw;
        this.spot.copy(n.spot);
        this.wind(this.goal ?? this.ghost, Math.min(n.t + performance.now() / 1000 - n.at, this.windT * 0.6));
        return;
      }
      case 'strike': case 'recover':
        n.done = n.seq;
        if (!busy && n.wound < n.seq - 2) this.go('recover');
        return;
      case 'hurt':
        n.done = n.seq;
        return this.topple(Math.max(0.1, n.down - n.t), n.open > 0, n.open > 0 && (!!this.boss || n.down > 1));
      case 'ashes':
        n.done = n.seq;
        if (!this.reborn || this.st !== 'ashes') this.burn();
        return;
      case 'dead':
        return;
      default: {
        if (busy && n.seq >= n.wound + 3) return;
        n.done = n.seq;
        const woke = this.boss && this.st === 'idle' && n.st === 'chase';
        this.go(n.st);
        if (woke && this.pos.distanceTo(this.g.player.pos) < 60) this.announce();
      }
    }
  }
  /** Towards where it must be by now. */
  private follow(): [number, number] {
    const n = this.net;
    if (!n) return [0, 0];
    const k = Math.min(performance.now() / 1000 - n.at, 0.22);
    const [dx, dz] = [n.x + n.vx * k - this.pos.x, n.z + n.vz * k - this.pos.z];
    if (Math.hypot(dx, dz) > 9) {
      this.pos.x += dx;
      this.pos.z += dz;
      return [0, 0];
    }
    const q = Math.max(0.1, this.pace);
    return [(n.vx + dx * 9) / q, (n.vz + dz * 9) / q];
  }
  /** From now on this computer moves it, or somebody else's does. */
  take(mine: boolean) {
    this.far = !mine;
    this.told = performance.now() / 1000;
    if (mine && this.net) this.seq = this.net.seq + 4;
    this.net = null;
  }
  /** Whoever moves it says that it is dead. */
  end(by: number[]) {
    this.by = new Set(by);
    this.hp = 0;
    this.die(true);
  }
  private announce() {
    // Whoever steps into the ring has been called by name already.
    if (this.own) return;
    this.g.audio.play('roar');
    bus.emit('banner', this.name, this.boss!.wakes ?? 'The master of these lands has seen you', 'bad');
  }
  private drop() {
    this.tele?.stop();
    this.line?.stop();
    this.tele = this.line = this.prey = null;
    this.hold = 0;
  }
  /** What it will try next. */
  private choose(): Move {
    const { def } = this;
    if (this.hasty) return 'slam';
    if (def.faces) return rnd.pick(def.faces[this.phase].filter((m) => m !== this.move));
    for (const [m, p] of def.mix ?? []) if (rnd.chance(p) && (m !== 'raise' || (this.rest <= 0 && this.g.enemies.graves(this.pos).length))) return m;
    // Bosses mix in a second move.
    if (this.boss && rnd.chance(0.42)) return def.move === 'slam' ? 'charge' : 'slam';
    return def.move;
  }
  /** How near it wants to be for that. */
  private get span() {
    const { def, move } = this;
    const k = this.boss ? 1.25 : 1;
    switch (move) {
      case 'bolt': return (move === def.move ? def.reach : 15) * 0.8 * k;
      case 'charge': return 7 * k;
      case 'hook': return THROW * 0.82;
      case 'sweep': return this.sweepR * 0.78;
      case 'leap': case 'dive': return this.spring * 0.85;
      case 'whirl': return 5.5;
      case 'storm': case 'raise': return 14;
      default: return this.boss ? Math.max(this.radius * 1.5, Math.min(def.reach * 0.94, 5.6)) : (move === def.move ? def.reach : 4) * 0.75;
    }
  }

  /** How far it springs, and how wide the place is where it comes down. */
  private get spring() {
    const { def } = this;
    return def.move === 'leap' || def.move === 'dive' ? def.reach : this.boss ? 11 : 8.5;
  }
  private get landR() {
    return this.def.move === 'leap' ? 2.2 : 2 * this.scale;
  }

  /** How much it takes to make it lose its footing. */
  private get limit() {
    return this.boss ? 1.2 : 0.45;
  }
  /** 0 to 1: how near it is to losing its footing, or how much is left of the time it lies open. */
  get footing() {
    return this.open > 0 ? this.open / this.down : clamp(this.stagger / this.limit);
  }
  /** Its blow has been met with a blade and turned. */
  turn(by = this.g.player.pos) {
    if (this.far) {
      this.g.realm.herd.turn(this);
      B.copy(this.pos).sub(by).setY(0).normalize();
      this.model.rig.jolt.hit(B.x, B.z, this.yaw, this.boss ? 0.5 : 0.8);
      return;
    }
    this.turned = true;
    this.thrower.copy(by);
  }
  /** Off its feet for so many seconds. If it lies `open`, everything that hits it meanwhile goes deeper. `loud`: worth telling the player. */
  private topple(sec: number, open: boolean, loud = open) {
    this.stagger = 0;
    this.go('hurt');
    this.down = sec;
    if (!open) return;
    const { g } = this;
    this.open = sec;
    if (!loud) return;
    g.audio.play('break');
    this.center(A);
    // Where time already runs slowly, a flash must be brief to stay one.
    g.vfx.stroke.star(A.setY(this.top), 0.7 + this.radius * 0.6, '#ffe2a0', g.slow > 0 ? 0.05 : 0.22);
    if (!this.def.flying) g.vfx.stroke.gust(A.copy(this.pos), 0.5 + this.radius * 0.4, '#d9d2bd', 12);
    g.ui.number(B.copy(A).setY(this.top + 0.3), 'Footing lost', 'step');
    if (this.boss) {
      g.slow = Math.max(g.slow, 0.4);
      g.shake = Math.max(g.shake, 0.45);
    }
  }

  /** `way`: where the blade was going as it went through. `who`: the number of the player who struck, if that was not this one. */
  hurt(dmg: number, from: THREE.Vector3, crit = false, heavy = false, way?: THREE.Vector3, who = 0) {
    if (this.dead || this.st === 'ashes') return;
    const { g } = this;
    const { fx, jolt } = this.model.rig;
    if (this.pack && !who) this.by.add(g.realm.id);
    const shown = dmg;
    if (this.titan) {
      if (!who) this.titan.hit((dmg /= g.state.atk));
    } else if (!who) dmg *= tougher(g.state.s.life);
    if (this.far) g.realm.herd.hurt(this, dmg, from, crit, heavy, way);
    // A master that several have come for is a match for several.
    if (this.boss && !this.titan && this.by.size > 1) dmg /= 1 + 0.45 * (this.by.size - 1);
    if (this.open > 0) dmg *= OPEN;
    this.hp -= dmg;
    if (this.far || this.titan) this.hp = Math.max(1, this.hp);
    // One of a whole rain of blows: it need not be told of each.
    const more = this.since < 0.09;
    this.since = 0;
    fx.uFlashC.value.set(crit ? '#ffcf70' : this.def.demon ? '#ffb4a0' : '#fff0da');
    fx.uFlash.value = (crit ? 1.3 : heavy ? 1.1 : 0.85) * (this.boss ? 0.6 : 1);
    this.center(A);
    const said = this.titan ? shown * (who ? g.state.atk : 1) : dmg;
    g.ui.number(B.copy(A).setY(this.top), said < 9999 ? String(Math.ceil(said)) : fmt(said), who ? 'dmg other' : crit ? 'crit' : 'dmg');
    if (!who || this.pos.distanceTo(g.player.pos) < 14) g.audio.play(crit ? 'crit' : 'hit');
    if (!this.far && (this.st === 'idle' || this.st === 'home')) {
      this.go('chase');
      g.enemies.alert(this);
    }
    // A beast fighting for its life defends where it stands, instead of retreating to heal mid-fight.
    if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 28) this.home.copy(this.pos);
    B.copy(this.pos).sub(from).setY(0).normalize();
    this.kv.addScaledVector(B, (heavy ? 12 : 4.4) / (this.boss ? 6 : this.radius + 0.4));
    // The body is thrown the way the blade went, the more the lighter it is.
    const k = heavy || crit ? 1 : 0.6;
    jolt.hit(B.x + (way?.x ?? 0) * 0.8, B.z + (way?.z ?? 0) * 0.8, this.yaw, k * clamp(1.2 - this.radius * 0.32, 0.3, 1));
    this.daze = this.boss ? 0 : heavy ? 0.3 : 0.16;
    // Sparks fly off where the steel went in, along the cut and away from whoever dealt it.
    const c = crit ? '#ffc24a' : this.def.demon ? '#ff6a4a' : '#ffe0a0';
    A.addScaledVector(B, -this.radius * 0.55);
    B.multiplyScalar(0.75).add(way ? C.copy(way) : C.set(rnd.range(-0.5, 0.5), 0.2, rnd.range(-0.5, 0.5))).setY(B.y + 0.35);
    g.vfx.sparks(A, B, c, { n: more ? 3 : crit ? 22 : heavy ? 15 : 9, speed: heavy || crit ? 15 : 11, cone: 0.42, size: crit ? 0.03 : 0.022, life: crit ? 0.5 : 0.36 });
    if (!more) {
      g.vfx.stroke.star(A, (crit ? 1.5 : heavy ? 1.15 : 0.75) * (this.boss ? 1.4 : 1), c, crit ? 0.26 : 0.17);
      for (let i = heavy || crit ? 5 : 2; i > 0; i--) g.vfx.puff(A.x, A.y, A.z, B.x * 2 + rnd.range(-1, 1), rnd.range(0.2, 1.4), B.z * 2 + rnd.range(-1, 1), this.def.demon ? '#6a2430' : '#cfc4b0', rnd.range(0.3, 0.6), rnd.range(0.35, 0.6), 3);
    }
    if (this.far) return;
    if (this.hp <= 0) return this.die();
    // Heavy blows break an attack; light ones chip toward a stagger.
    if (this.open <= 0) this.stagger += dmg / this.maxHp + (heavy ? 0.3 : 0);
    if (this.stagger > this.limit && this.st !== 'strike') this.topple(this.boss ? 2.6 : 0.8, true, !!this.boss);
  }
  /** `told`: somebody else's computer has decided it. */
  private die(told = false) {
    const { g } = this;
    if (!told && this.def.ashes && this.boss && !this.reborn) return this.burn();
    this.dead = true;
    this.go('dead');
    g.realm.herd.fell(this);
    this.center(A);
    g.vfx.burst(A, this.def.demon ? '#ff5a6a' : '#bff4e0', { n: this.boss ? 60 : 20, speed: this.boss ? 11 : 6, up: 2, size: 0.34, life: 0.8 });
    g.audio.play('die');
    if (this.def.burst) {
      this.fuse = FUSE;
      // It drops where it was struck, and whoever struck it had better leave.
      this.kv.multiplyScalar(0.4);
      this.tele = g.vfx.circle(A.copy(this.pos), BLAST, FUSE, '#ff8a2a');
    }
    if (!this.risen) g.enemies.bury(this);
    // Whoever only stood by has no share in it.
    if (!g.realm.herd.mineToo(this)) return;
    if (this.risen) return void bus.emit('kill', this.kind, this);
    const s = g.state;
    const over = s.level - this.lv;
    const rich = richer(s.s.life);
    const qi = qiNeed(this.lv) * 0.115 * Math.sqrt(this.def.hp) * (this.boss ? 7 : 1) * (over > 2 ? Math.pow(0.78, over - 2) : 1) * rich * (s.s.home.smoke > s.s.play ? SMOKE_QI : 1);
    const lot = rich * (s.gift('luck') ? 4 / 3 : 1);
    /** What is left over of a whole one falls now and then. */
    const give = (id: string, n: number) => {
      const all = id === 'qi' ? n : Math.floor(n * lot + (lot > 1 ? rnd.range(0, 0.999) : 0));
      if (all) g.loot.drop(A, id, all, this.radius, !!this.def.demon);
    };
    give('qi', qi);
    const more = !this.def.demon && s.boon('bai') ? 1.3 : 1;
    if (this.boss) for (const [id, n] of this.boss.drops) give(id, n);
    else
      for (const [id, p, a, b] of this.def.drops) {
        if (rnd.chance(p * more)) give(id, rnd.int(a, b));
      }
    if (this.boss) {
      const holy = GUARDIANS.find((q) => q.id === this.boss!.id);
      if (holy) this.bow(holy, !s.blessed(holy.id));
      s.s.bosses[this.boss.id] = s.s.play;
      g.slow = 0.9;
      g.shake = 0.9;
      g.audio.play('gong');
      bus.emit('boss', this.boss.id);
    }
    bus.emit('kill', this.kind, this);
  }

  /** A guardian is not killed. It goes back to where it came from, and leaves something of itself behind. */
  private bow(who: (typeof GUARDIANS)[number], first: boolean) {
    const { g } = this;
    const at = this.center(new THREE.Vector3());
    const low = at.clone().setY(g.world.ground(at.x, at.z, at.y));
    g.vfx.beam(low, who.color, 3.2, 90, 2.6);
    g.vfx.stroke.sigil(low.clone().setY(low.y + 0.12), 8, who.color, 3);
    for (let i = 0; i < 5; i++) g.later(i * 0.34, () => g.vfx.burst(at, i % 2 ? '#fff6d8' : who.color, { n: 34, speed: 3 + i, up: 4, size: 0.34, life: 1.6, spread: 2.6, grav: -0.8 }));
    g.later(0.9, () => {
      if (first) {
        g.audio.play('realm');
        bus.emit('banner', who.yields, who.gift, 'gold');
        g.later(4.5, () => bus.emit('toast', `The blessing of the ${who.name} is yours for good`, 'good'));
      } else bus.emit('banner', who.yields, 'It has not forgotten you', 'gold');
    });
  }
  /** Beaten for the first time, the bird falls into its own fire. */
  private burn() {
    const { g } = this;
    this.hp = 1;
    this.reborn = true;
    this.go('ashes');
    g.audio.play('burn');
    g.audio.play('wail');
    g.vfx.stroke.sigil(A.copy(this.pos).setY(g.world.ground(this.pos.x, this.pos.z, this.pos.y) + 0.12), 5, '#ff8a2a', ASHES);
    g.vfx.burst(this.center(A), '#ff8a2a', { n: 60, speed: 9, up: 3, size: 0.45, life: 0.9 });
    this.tele = g.vfx.circle(A.copy(this.pos).setY(g.world.ground(this.pos.x, this.pos.z, this.pos.y)), RISE, ASHES, '#ff7a2a');
    this.pulse = this.count = 0;
    bus.emit('toast', 'The Vermilion Bird is ash. The ash is still warm', 'warn');
  }
  /** And out of it again. */
  private rise() {
    const { g } = this;
    const at = this.pos.clone().setY(g.world.ground(this.pos.x, this.pos.z, this.pos.y) + 0.4);
    this.hp = this.maxHp * 0.45;
    this.phase = 1;
    this.enraged = true;
    this.model.rig.ember.value = 2;
    g.vfx.beam(at, '#ffb04a', 2.4, 60, 1);
    g.vfx.blast(at, '#ff6a1a', RISE * 0.9, 0.8);
    g.vfx.stroke.crater(at, RISE * 0.8, '#ff7a2a', 3.2);
    for (let i = 0; i < 3; i++) g.later(i * 0.12, () => g.vfx.ring(at, i ? '#ffd08a' : '#ff8a3a', RISE * (0.8 + i * 0.35), 0.6));
    g.vfx.burst(at, '#ffb35a', { n: 80, speed: 13, up: 6, size: 0.5, life: 1.1 });
    g.audio.play('blast');
    g.audio.play('screech');
    g.shake = Math.max(g.shake, 0.6);
    for (const v of this.victims()) if (Math.hypot(v.pos.x - at.x, v.pos.z - at.z) < RISE + v.radius && Math.abs(v.pos.y - at.y) < 4) v.hurt(this.atk * 1.3, at);
    this.go('recover');
  }
  /** What the air does around a guardian. */
  private aura(dt: number) {
    const { g, pos, scale: k } = this;
    const { vfx } = g;
    const some = (n: number) => rnd.chance(dt * n);
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    /** A place seen from the beast: to its left, up, and ahead. */
    const at = (x: number, y: number, z: number) => A.set(pos.x + (x * c + z * s) * k, pos.y + this.lift + y * k, pos.z + (z * c - x * s) * k);
    this.air -= dt;
    this.glyph -= dt;
    // While nobody disturbs it, its sign lies on the ground under it.
    if (this.st === 'idle' && this.glyph <= 0 && g.player.pos.distanceTo(pos) < 80) {
      this.glyph = 5.2;
      B.copy(this.home).setY(g.world.ground(this.home.x, this.home.z, this.home.y + 1) + 0.12);
      vfx.stroke.sigil(B, 9, this.def.glow ?? '#ffe9b0', 6);
    }
    if (this.def.body === 'phoenix') {
      for (let i = 0; i < 2; i++)
        if (some(30)) {
          const x = rnd.range(-1.7, 1.7);
          at(x, rnd.range(0.8, 1.2), rnd.range(-1.9, 0.2));
          vfx.mote(A.x, A.y, A.z, rnd.pick(['#ffb43a', '#ff6a2a', '#ffe08a']), rnd.range(0.2, 0.42), rnd.range(0.6, 1.2), -0.5);
        }
    } else if (this.def.body === 'dragon') {
      // It brings its own weather.
      if (some(9 + this.phase * 5)) {
        at(rnd.range(-0.9, 0.9), rnd.range(0.2, 1), rnd.range(-3.6, 0.8));
        vfx.puff(A.x, A.y, A.z, rnd.range(-0.4, 0.4), rnd.range(-0.1, 0.3), rnd.range(-0.4, 0.4), this.phase > 1 ? '#7f92ab' : '#c9d8ea', rnd.range(1.1, 2.2), rnd.range(1.2, 2.2), 0.6);
      }
      if (this.air <= 0) {
        this.air = rnd.range(0.7, 2) / (1 + this.phase);
        B.copy(at(rnd.range(-0.5, 0.5), rnd.range(0.7, 1.2), rnd.range(-2.8, 0.4)));
        vfx.bolt(B.clone(), at(rnd.range(-1, 1), rnd.range(0, 1.4), rnd.range(-3, 1)).clone(), '#a8dcff', 0.16, 0.2);
      }
    } else if (this.def.body === 'whitetiger') {
      if (some(7)) {
        at(rnd.range(-0.4, 0.4), rnd.range(0.5, 1.3), rnd.range(-0.9, 0.9));
        vfx.mote(A.x, A.y, A.z, '#fff0c4', 0.2, 0.9, 0.5);
      }
      if (this.speed > 4 && some(16)) {
        at(rnd.range(-0.3, 0.3), 0.1, -0.8);
        vfx.puff(A.x, A.y, A.z, -s * 1.5, 0.5, -c * 1.5, '#e6dcc4', rnd.range(0.5, 1), 0.7, 1.4);
      }
    } else if (this.def.body === 'guardian') {
      if (some(15)) {
        at(rnd.range(-1.6, 1.6), rnd.range(1, 2.2), rnd.range(-1.6, 1.6));
        vfx.mote(A.x, A.y, A.z, '#d6f1ff', 0.18, 1.6, -0.55);
      }
      if (some(5)) {
        at(rnd.range(-1.5, 1.5), 0.08, rnd.range(-1.5, 1.5));
        vfx.puff(A.x, A.y, A.z, rnd.range(-0.7, 0.7), 0.08, rnd.range(-0.7, 0.7), '#dcecf4', rnd.range(0.9, 1.7), 1.6, 0.7);
      }
    }
  }

  chill(pace: number, sec: number) {
    if (this.dead || this.st === 'ashes' || (this.held > sec && this.pace < pace)) return;
    if (this.far && (this.pace !== pace || sec > this.held + 0.2)) this.g.realm.herd.chill(this, pace, sec);
    // What it was about to do is forgotten, so that the mark on the ground never lies about when the blow falls.
    if (this.pace === 1 && this.st === 'windup') {
      this.drop();
      this.go('chase');
      this.cool = 0.4;
    }
    this.pace = pace;
    this.held = sec;
  }
  /** Drawn towards a spot, the harder the lighter it is. */
  pull(to: THREE.Vector3, force: number, dt: number) {
    if (this.dead) return;
    if (this.far) this.g.realm.herd.pull(this, to, force, dt);
    B.set(to.x - this.pos.x, 0, to.z - this.pos.z);
    const d = B.length();
    if (d > 1.2) this.kv.lerp(B.multiplyScalar((force * Math.min(1, d / 4)) / d / Math.sqrt(this.radius + 0.4)), 1 - Math.exp(-9 * dt));
  }
  /** The enemy's own share of a moment. */
  tick(dt: number) {
    if (this.held > 0) {
      this.held -= dt;
      if (this.held <= 0 || this.dead) this.pace = 1;
    }
    this.update(dt * this.pace);
  }

  /** Dragged back through the rift: no spoils. */
  banish() {
    if (this.dead) return;
    this.dead = true;
    this.go('dead');
    this.g.vfx.burst(this.center(A), '#ff5a6a', { n: 20, implode: true, spread: 2, size: 0.4, life: 0.8 });
  }

  /** Choose who to fight. Invaders divide between the heart and whoever stands in the way. */
  private pick(): Actor | null {
    const { g } = this;
    const foes: Actor[] = [g.player, ...g.partners.fighters, ...(this.invader ? g.sect.guards : []), ...this.others];
    let best: Actor | null = null;
    let bd = this.invader ? 11 : this.boss ? 46 : 32;
    for (const f of foes) {
      if (!f.alive) continue;
      const d = f.pos.distanceTo(this.pos) * (f === g.player ? 0.85 : 1);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best ?? (this.invader ? g.sect.heart : null);
  }

  /** Other players it may go for as well. */
  private get others(): Actor[] {
    return this.pack && this.pack.n > 1 ? this.g.realm.fellows.prey : [];
  }

  update(dt: number) {
    const { g, def } = this;
    // Nobody fights before they can be seen.
    if (this.lent && !this.dead) return;
    this.t += dt;
    const w = g.world;
    let vx = 0;
    let vz = 0;
    const anim: BeastAnim = { speed: 0, state: 'move', t: 0, ground: this.under, move: this.move, face: this.phase };
    this.stagger = Math.max(0, this.stagger - dt * 0.16);
    this.daze -= dt;
    if (this.turned) {
      this.turned = false;
      if (this.st !== 'dead' && this.st !== 'ashes') {
        const s = this.stagger + 0.5;
        B.copy(this.pos).sub(this.thrower).setY(0).normalize();
        this.kv.addScaledVector(B, 9 / (this.boss ? 5 : this.radius + 0.4));
        this.model.rig.jolt.hit(B.x, B.z, this.yaw, this.boss ? 0.7 : 1.1);
        if (!this.boss || s > this.limit) this.topple(this.boss ? 2.6 : 1.6, true);
        else {
          this.topple(0.6, false);
          this.stagger = s;
        }
      }
    }
    if (this.st === 'dead') {
      anim.state = 'dead';
      this.model.rig.fade(def.burst ? clamp((this.t - FUSE) / 0.12) : clamp((this.t - 0.9 - this.late) / 0.8));
      if (this.fuse > 0 && this.t >= this.fuse) this.blow();
      this.lift = Math.max(0, this.lift - dt * 6);
      if (def.flying) this.pos.y = damp(this.pos.y, w.ground(this.pos.x, this.pos.z, this.pos.y), 4, dt);
    } else {
      this.cool -= dt;
      this.rest -= dt;
      this.landed = damp(this.landed, 0, 9, dt);
      if (this.far) this.obey();
      const tgt = this.st === 'idle' || this.st === 'home' ? null : this.far ? this.goal : (this.goal = this.pick());
      if (this.net && this.st !== 'windup' && this.st !== 'strike' && !this.prey) this.yaw = dampAngle(this.yaw, this.net.yaw, 10, dt);
      const go = this.boss && (tgt as { vel?: THREE.Vector3 } | null)?.vel;
      if (go && dt > 0) {
        const h = Math.atan2(go.x, go.z);
        this.bend = damp(this.bend, clamp(angleDelta(this.course, h) / dt, -1.4, 1.4), 5, dt);
        this.course = h;
      }
      const pd = g.player.alive ? this.pos.distanceTo(g.player.pos) : 1e9;
      const homeD = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
      if (this.boss && def.faces && this.st !== 'ashes') {
        const n = def.faces.length;
        const face = Math.min(n - 1, Math.floor((1 - this.hp / this.maxHp) * n));
        if (face > this.phase) {
          this.phase = face;
          this.enraged = face === n - 1;
          this.model.rig.ember.value = 1 + face * 0.8;
          this.cool = 0.2;
          if (this.st === 'chase' && !this.far) this.move = this.choose();
          g.audio.play('roar');
          const c = def.body !== 'asura' ? (def.glow ?? '#ffb060') : this.enraged ? '#ff5a2a' : '#6a8cff';
          for (let i = 0; i < 3; i++) g.later(i * 0.16, () => g.vfx.ring(this.center(A), c, 7 + i * 4, 0.7));
          g.vfx.burst(this.center(A), def.demon ? '#ffb060' : c, { n: 50, speed: 10, up: 3, size: 0.4, life: 0.9 });
          if (def.storm === 'thunder') for (let i = 0; i < 4; i++) g.later(0.1 + i * 0.13, () => this.strike(this.pos.x + rnd.range(-7, 7), this.pos.z + rnd.range(-7, 7)));
          g.shake = Math.max(g.shake, 0.6);
          bus.emit('toast', def.turns?.[face - 1] ?? (def.body === 'duelist' ? `${this.name} ${this.enraged ? 'holds nothing back any more' : 'draws a deeper breath'}` : `${this.name} is enraged`), 'bad');
        }
      } else if (this.boss && !this.enraged && this.hp < this.maxHp * 0.5) {
        this.enraged = true;
        g.audio.play('roar');
        g.vfx.ring(this.center(A), '#ff6a4a', 9, 0.7);
        g.shake = Math.max(g.shake, 0.5);
        bus.emit('toast', `${this.name} is enraged`, 'bad');
      }
      if (this.st === 'idle' || this.st === 'home') {
        // Wounds close once a fight is over, and a boss's fury goes with them.
        if (!this.far && !this.titan) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25 * dt);
        if (this.hp >= this.maxHp && (this.enraged || this.phase || this.reborn)) {
          this.enraged = this.reborn = false;
          this.phase = 0;
          this.model.rig.ember.value = 1;
        }
      }
      switch (this.st) {
        case 'idle': {
          if (this.far) {
            if (this.speed < 0.3 && GRAZES.includes(def.body)) anim.graze = def.body === 'fox' || def.body === 'tiger' ? 0.6 : 1;
            break;
          }
          this.wander -= dt;
          if (this.wander < 0) {
            this.wander = rnd.range(2.5, 6);
            const a = rnd.range(0, TAU);
            const r = rnd.chance(0.4) ? 0 : 1;
            this.wx = Math.sin(a) * r;
            this.wz = Math.cos(a) * r;
            if (homeD > 9) {
              this.wx = (this.home.x - this.pos.x) / homeD;
              this.wz = (this.home.z - this.pos.z) / homeD;
            }
          }
          vx = this.wx * 1.5;
          vz = this.wz * 1.5;
          if (!this.wx && !this.wz && GRAZES.includes(def.body)) anim.graze = def.body === 'fox' || def.body === 'tiger' ? 0.6 : 1;
          const sight = this.eager ? 60 : this.boss ? 24 : this.invader ? 60 : def.demon ? 19 : 12.5;
          const sees = (a: Actor) => a.alive && a.pos.distanceTo(this.pos) < sight && Math.abs(a.pos.y - this.pos.y) < 12;
          if (this.invader || (sees(g.player) && !g.ui.talking) || this.others.some(sees)) {
            this.go('chase');
            g.enemies.alert(this);
            if (this.boss && pd < 60) this.announce();
          }
          break;
        }
        case 'home': {
          if (this.far) break;
          const d = homeD || 1;
          vx = ((this.home.x - this.pos.x) / d) * def.speed;
          vz = ((this.home.z - this.pos.z) / d) * def.speed;
          if (d < 3) this.go('idle');
          break;
        }
        case 'chase': {
          if (this.far) break;
          if (!tgt || (!this.invader && homeD > (this.boss ? 70 : 48))) {
            this.go('home');
            break;
          }
          const dx = tgt.pos.x - this.pos.x;
          const dz = tgt.pos.z - this.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          const vert = Math.abs(tgt.pos.y - this.pos.y);
          // Too close to throw a chain at.
          if (this.move === 'hook' && d < 4.4) this.move = 'slam';
          // Nobody is safe from a master only because they have a sword to stand on. It throws what it has, or calls the sky down where that does not reach.
          const lofty = this.lofty(tgt);
          if (lofty && !SKYWARD.includes(this.move)) this.move = Math.hypot(vert, 12) > 24 || (def.storm && rnd.chance(0.5)) ? 'storm' : 'bolt';
          // What is thrown at a flier goes as far as a flier can throw back.
          const reach = lofty ? Math.max(this.span + tgt.radius, 38) : this.span + tgt.radius;
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 7, dt);
          if (d > reach) {
            vx = (dx / d) * def.speed;
            vz = (dz / d) * def.speed;
          } else if (this.aloof && d < 5.5) {
            vx = (-dx / d) * def.speed * 0.6;
            vz = (-dz / d) * def.speed * 0.6;
          } else if (this.cool > 0) {
            // Circle while waiting for an opening.
            const s = this.home.x % 2 > 0 ? 1 : -1;
            const v = def.body === 'bat' ? 6.5 : 1.9;
            vx = (-dz / d) * s * v;
            vz = (dx / d) * s * v;
          }
          if (this.daze > 0) vx = vz = 0;
          if (d <= reach + 0.6 && this.cool <= 0 && (vert < OVER || FAR.includes(this.move)) && g.enemies.token(this)) this.wind(tgt);
          break;
        }
        case 'windup': {
          const wt = this.windT, lead = LEAD[this.move] ?? 0, off = this.t - (wt - lead);
          anim.state = off < 0 || !lead ? 'windup' : 'strike';
          anim.t = clamp(anim.state === 'windup' ? this.t / (wt - lead) : off / (LASTS[this.move] + lead));
          // The body goes along with the bite.
          if (this.move === 'bite' && off >= 0 && off < dt) {
            this.kv.add(B.set(Math.sin(this.yaw) * 7, 0, Math.cos(this.yaw) * 7));
            g.audio.play('swing');
          }
          if (tgt && this.t < wt * 0.45 && !SET.includes(this.move)) this.yaw = dampAngle(this.yaw, Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z), 6, dt);
          if (this.t >= wt) {
            this.go('strike');
            this.hitOnce = this.hasty = false;
            this.pulse = this.count = 0;
            this.start.copy(this.pos);
            this.release();
          }
          break;
        }
        case 'strike': {
          const dur = LASTS[this.move], lead = LEAD[this.move] ?? 0;
          anim.state = 'strike';
          anim.t = clamp((this.t + lead) / (dur + lead));
          if (this.move === 'charge') {
            const v = (this.boss ? 13 : 9.5) / 0.55;
            vx = Math.sin(this.yaw) * v;
            vz = Math.cos(this.yaw) * v;
            anim.speed = 9;
            this.graze(this.radius + 0.75);
          } else [vx, vz] = this.during(anim.t, dt);
          if (this.t >= dur) {
            if (this.move === 'leap') this.come();
            this.go('recover');
          }
          break;
        }
        case 'recover': {
          if (this.prey) {
            this.clutch(dt);
            anim.grip = true;
            this.t = 0;
          } else if (this.far) break;
          else if (this.move === 'leap' && def.body === 'whitetiger' && this.again < this.phase && this.goal) {
            // It lands and is already in the air again.
            if (this.t > 0.16) {
              this.again++;
              this.move = 'leap';
              this.wind(this.goal);
            }
          } else if (this.t > (this.hasty ? 0.12 : this.boss ? 0.55 : def.body === 'bat' ? 1.2 : 0.7)) {
            this.cool = this.hasty ? 0 : rnd.range(0.5, 1.7) * (this.boss ? 0.5 : 1);
            this.again = 0;
            this.go('chase');
          }
          break;
        }
        case 'ashes': {
          anim.state = 'dead';
          this.thin = 0.93 * smooth(0.5, 1.2, this.t);
          this.hp = Math.max(1, this.maxHp * 0.45 * smooth(0.9, ASHES, this.t));
          this.pulse -= dt;
          if (this.pulse <= 0) {
            this.pulse = 0.3;
            A.copy(this.pos).setY(this.pos.y + 0.4);
            g.vfx.burst(A, this.count++ % 2 ? '#ffb43a' : '#ff6a2a', { n: 16, implode: true, spread: 1.2 + this.t * 0.9, size: 0.34, life: 0.6 });
            const up = this.t / ASHES;
            g.vfx.blast(A, this.count % 2 ? '#ff6a1a' : '#ff8a2a', 0.7 + 1.5 * up * up, 0.5);
            g.vfx.beam(A.setY(this.pos.y), '#ffa040', 0.25 + 0.5 * up, 6 + 26 * up, 0.45);
            if (this.count % 3 === 0) {
              g.vfx.ring(A, '#ff9a3a', 2 + 3.5 * up, 0.7);
              g.audio.play('burn');
            }
          }
          if (this.t >= ASHES) this.rise();
          break;
        }
        case 'hurt':
          anim.state = 'hurt';
          anim.t = clamp(this.t / this.down);
          if (this.open > 0) {
            this.open = Math.max(1e-3, this.open - dt);
            // Swaying on its feet.
            if (Math.floor(this.t / 0.55) > Math.floor((this.t - dt) / 0.55)) this.model.rig.jolt.hit(Math.cos(this.yaw) * (this.count++ % 2 ? 1 : -1), -Math.sin(this.yaw) * (this.count % 2 ? -1 : 1), this.yaw, 0.3);
          }
          if (this.t > this.down) {
            if (def.body === 'bride' && !this.far && this.rest < 4 && this.goal) this.flit(this.goal);
            this.go('chase');
          }
          break;
      }
      // Somebody else's beast goes where it is said to be, except while a leap or a charge carries it or it has hold of somebody.
      const led = this.far && !this.prey && !(this.st === 'strike' && CARRIES.includes(this.move));
      if (led) [this.gx, this.gz] = [vx, vz] = this.follow();
      // Weight: nobody is off at full speed at once, or stands still from one step to the next.
      else if (this.st === 'strike') [this.gx, this.gz] = this.move === 'charge' ? [vx * 0.4, vz * 0.4] : [vx * 0.15, vz * 0.15];
      else {
        const quick = (vx * vx + vz * vz > this.gx * this.gx + this.gz * this.gz ? 6.5 : 8) / Math.sqrt(Math.max(0.7, this.scale));
        this.gx = damp(this.gx, vx, quick, dt);
        this.gz = damp(this.gz, vz, quick, dt);
        const still = !vx && !vz && this.gx * this.gx + this.gz * this.gz < 0.01;
        [vx, vz] = still ? [0, 0] : [this.gx, this.gz];
      }
      if (def.body === 'corpse' && this.st !== 'strike') {
        // Its knees will not bend, so it goes in hops, and only while it is off the ground.
        const AIR = 0.66;
        if (this.beat > 0 || (Math.hypot(vx, vz) > 0.3 && this.st !== 'windup')) {
          const was = this.beat;
          this.beat += dt / 0.6;
          if (was < AIR && this.beat >= AIR) this.thud(1);
          if (this.beat >= 1) this.beat = 0;
        }
        const up = this.beat < AIR ? this.beat / AIR : 0;
        this.lift = 1.7 * up * (1 - up) * this.scale;
        const go = led ? 1 : up > 0 ? 1 / AIR : 0;
        vx *= go;
        vz *= go;
      }
      anim.hop = this.lift / this.scale;
      anim.land = this.landed;
      // What burns, burns; and the dead bring their own lights.
      if (def.body === 'hound' && rnd.chance(dt * 11)) g.vfx.mote(this.pos.x - Math.sin(this.yaw) * rnd.range(-0.4, 0.6), this.pos.y + 0.95 * this.scale, this.pos.z - Math.cos(this.yaw) * rnd.range(-0.4, 0.6), '#ff8a3a', 0.26, 0.7, 1.1);
      if (this.st !== 'ashes') this.thin = damp(this.thin, 0, 5, dt);
      if (def.faces && !def.demon && pd < 95 && this.st !== 'ashes') this.aura(dt);
      if (def.body === 'bride' && pd < 70)
        for (const k of [0, 1]) if (rnd.chance(dt * 24)) {
          const a = g.time * 1.1 + k * Math.PI + this.home.x;
          g.vfx.mote(this.pos.x + Math.sin(a) * 1.5, this.pos.y + 1.7 + Math.sin(a * 1.7) * 0.4, this.pos.z + Math.cos(a) * 1.5, k ? '#9affd8' : '#ff6a92', 0.3, 0.55, 0.15);
        }
    }
    const [ox, oz] = [this.pos.x, this.pos.z];
    this.pos.x += (vx + this.kv.x) * dt;
    this.pos.z += (vz + this.kv.z) * dt;
    if (this.wades && !this.dead && !this.far) this.shore(ox, oz, dt);
    this.kv.multiplyScalar(Math.exp(-7 * dt));
    if (!this.dead) {
      if (!this.far) w.collide(this.pos, Math.min(0.8, this.radius));
      let h = w.ground(this.pos.x, this.pos.z, this.pos.y + 1.5, this.wades);
      // Out of its depth it paddles.
      if (w.water !== null) h = Math.max(h, w.water - this.scale);
      if (this.st === 'strike' && this.move === 'dive') this.pos.y = Math.max(h + 0.1, this.swoop(clamp(this.t / LASTS.dive)));
      else if (def.flying && this.net) this.pos.y = damp(this.pos.y, Math.max(h, this.net.y), 7, dt);
      else if (def.flying) {
        const down = (this.st === 'windup' || this.st === 'strike') && LOW.includes(this.move);
        const over = this.st === 'ashes' ? 0 : this.st === 'recover' || this.st === 'hurt' ? 0.7 : down ? 0.35 : this.alt;
        const ty = Math.max(h + over, this.goal && this.st === 'chase' ? this.goal.pos.y + 1.4 : -99);
        this.pos.y = damp(this.pos.y, ty, down ? 4.5 : 2.4, dt);
      } else this.pos.y = h > this.pos.y ? damp(this.pos.y, h, 24, dt) : Math.max(h, this.pos.y - 22 * dt);
    }
    const sp = Math.hypot(vx, vz);
    this.speed = damp(this.speed, sp, 9, dt);
    if (sp > 0.4 && !this.far && (this.st === 'idle' || this.st === 'home')) this.yaw = dampAngle(this.yaw, Math.atan2(vx, vz), 5, dt);
    anim.speed = Math.max(anim.speed, this.speed / Math.sqrt(this.scale));
    const q = this.model.rig.group;
    q.position.copy(this.pos);
    q.rotation.y = this.facing.to(this.yaw, this.st === 'windup' ? 13 : 9, (this.st === 'windup' ? 13 : 8) / Math.sqrt(Math.max(0.8, this.scale)), dt);
    // Held fast by ice or a domain no time passes at all, and nothing can be measured in no time.
    const { jolt } = this.model.rig;
    jolt.off();
    this.model.animate(Math.max(dt, 1e-4), anim);
    this.since += dt;
    if (!this.dead) jolt.put(this.g.raw, this.g.hitstop > 0 ? 1 : 0);
  }

  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1.5, this.wades);
  /** Beasts go into water no deeper than their chest. Whoever has cultivated a body walks upon it. */
  private get wades() {
    return !this.def.flying && !['cultivator', 'bride', 'duelist'].includes(this.def.body);
  }
  /** How long it has stood at the water's edge. */
  private halt = 0;
  private shore(ox: number, oz: number, dt: number) {
    const w = this.g.world, { pos } = this;
    const deep = (x: number, z: number) => w.hf.depthAt(x, z) > 0.9 * this.scale && w.ground(x, z, pos.y + 1.5, true) < (w.water ?? -1e9) - 0.9 * this.scale;
    if (this.st === 'home' || !deep(pos.x, pos.z) || deep(ox, oz)) {
      this.halt = Math.max(0, this.halt - dt);
      return;
    }
    // Along the edge, if that is any use.
    if (!deep(pos.x, oz)) pos.z = oz;
    else if (!deep(ox, pos.z)) pos.x = ox;
    else [pos.x, pos.z] = [ox, oz];
    this.wander = Math.min(this.wander, 0.1);
    this.halt += dt * 2;
    if (this.halt > 9 && this.st === 'chase' && !this.invader) {
      this.halt = 0;
      this.go('home');
    }
  }

  private get windT() {
    const long = this.move === 'raise' ? 1.5 : this.move === 'whirl' || this.move === 'storm' ? 1.15 : 1;
    return this.def.windup * long * (this.enraged ? 0.72 : 1) * (this.boss ? 1.1 : 1) * (this.hasty ? 0.72 : this.again ? 0.55 : 1);
  }
  /** Masters lie a little longer where they fell. */
  get late() {
    return this.boss ? 1.2 : 0;
  }
  /** Those who throw things keep their distance. */
  private get aloof() {
    return this.def.move === 'bolt' && (this.move === 'bolt' || this.move === 'raise');
  }
  /** `gone`: somebody else's beast has begun so many seconds ago. Then its aim has been taken already. */
  private wind(t: Actor, gone = -1) {
    const { g } = this;
    this.go('windup');
    const told = gone >= 0;
    if (told) this.t = gone;
    else this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    const dur = (this.windT - this.t) / Math.max(0.1, this.pace);
    if (this.move === 'charge') this.tele = g.vfx.lane(this.pos, this.yaw, this.boss ? 14.5 : 10.5, this.radius * 2 + 1, dur);
    else if (this.move === 'slam') this.tele = g.vfx.circle(this.slamAt(this.mark), this.slamR, dur);
    else if (this.move === 'bite') this.tele = g.vfx.circle(this.slamAt(this.mark), 1.9 * this.scale, dur);
    else if (this.move === 'sweep') this.tele = g.vfx.fan(this.pos, this.yaw, this.sweepR, dur);
    else if (this.move === 'whirl') this.tele = g.vfx.circle(this.pos, this.whirlR, dur);
    else if (this.move === 'hook') {
      if (!told) this.spot.copy(t.pos);
      this.tele = g.vfx.lane(this.pos, this.yaw, THROW, 1.5, dur);
      g.audio.play('chain');
    } else if (this.move === 'leap') {
      // It reckons a little with where its prey is going.
      const { vel } = t as { vel?: THREE.Vector3 };
      if (!told) {
        this.spot.copy(t.pos);
        if (vel && (t === g.player || t.soul)) this.spot.add(B.set(vel.x, 0, vel.z).clampLength(0, 7).multiplyScalar(0.35));
      }
      B.copy(this.spot).sub(this.pos).setY(0);
      if (B.length() > this.spring) this.spot.copy(this.pos).add(B.setLength(this.spring));
      this.spot.y = g.world.ground(this.spot.x, this.spot.z, (told ? this.spot.y : t.pos.y) + 1);
      this.yaw = Math.atan2(this.spot.x - this.pos.x, this.spot.z - this.pos.z);
      this.tele = g.vfx.circle(this.spot, this.landR, dur + LASTS.leap);
    } else if (this.move === 'dive') {
      if (!told) this.spot.copy(t.pos);
      const { spot } = this;
      const d = Math.hypot(spot.x - this.pos.x, spot.z - this.pos.z);
      this.tele = g.vfx.lane(A.copy(this.pos).setY(spot.y), this.yaw, d + 5, 1.9, dur + LASTS.dive * 0.5);
      g.audio.play('screech');
    } else if (this.move === 'raise') {
      this.called = g.enemies.graves(this.pos).slice(0, 2);
      for (const q of this.called) {
        g.vfx.circle(A.set(q.x, q.y, q.z), 1.3, dur, '#ff4a78');
        g.vfx.burst(A.setY(q.y + 0.5), '#ff6a92', { n: 26, implode: true, spread: 2.4, life: dur, size: 0.3 });
      }
      this.tele = null;
      g.audio.play('wail');
    }
    else if (this.boss) this.tele = g.vfx.circle(this.pos, 2.2 * this.scale, dur, '#ff9a4a');
    else {
      this.center(A);
      g.vfx.burst(A, this.boltColor, { n: 12, implode: true, spread: 1.5, life: dur * 0.8, size: 0.25 });
      this.tele = null;
    }
  }
  private get slamR() {
    if (this.def.body === 'duelist') return 4.2;
    return this.boss ? Math.max(6.2, this.radius * 1.75) : (this.def.move === 'slam' || this.def.body === 'asura' ? this.def.reach : 4) * 0.78 * this.scale;
  }
  private get sweepR() {
    return Math.min(Math.max(8.4, this.radius * 2.3), this.def.reach * 0.98 * this.scale);
  }
  private get whirlR() {
    return 3.5 * this.scale;
  }
  private get boltColor() {
    return this.def.glow ?? (this.def.body === 'crane' ? '#8fc0ff' : this.def.body === 'cultivator' ? '#ff4668' : '#ff9a4a');
  }
  private slamAt(out: THREE.Vector3) {
    const f = this.move === 'bite' ? 1.5 * this.scale : this.boss ? Math.max(1.2, this.radius * 0.8 - 1) : this.radius * 0.9;
    out.copy(this.pos).add(B.set(Math.sin(this.yaw) * f, 0, Math.cos(this.yaw) * f));
    out.y = this.g.world.ground(out.x, out.z, this.pos.y + 1);
    return out;
  }
  private victims() {
    const g = this.g;
    return [g.player, ...g.partners.fighters, ...(this.invader && !this.far ? [...g.sect.guards, g.sect.heart] : []), ...this.others].filter((v) => v.alive) as Actor[];
  }
  private release() {
    const { g } = this;
    if (this.move === 'slam' || this.move === 'bite') {
      const slam = this.move === 'slam';
      const at = this.slamAt(new THREE.Vector3());
      // It falls where its mark was drawn, unless it has been knocked away from there.
      if (at.distanceTo(this.mark) < 1.4 * this.scale) at.copy(this.mark);
      const r = slam ? this.slamR : 1.9 * this.scale;
      if (slam) {
        g.audio.play('slam');
        g.vfx.ring(A.copy(at).setY(at.y + 0.25), this.def.body === 'ape' ? '#cfeaff' : '#ffb07a', r * 1.25, 0.5);
        g.vfx.burst(at, this.def.body === 'ape' ? '#e8f6ff' : '#e0b890', { n: 22, speed: 6, up: 2.4, size: 0.9, spread: r * 0.5, life: 0.8, dust: true });
        if (at.distanceTo(g.player.pos) < 16) g.shake = Math.max(g.shake, 0.3);
      }
      for (const v of this.victims()) if (Math.hypot(v.pos.x - at.x, v.pos.z - at.z) < r + v.radius && Math.abs(v.pos.y - at.y) < 2.6) v.hurt(this.atk * (slam && this.boss ? 1.35 : 1), this.pos);
    } else if (this.move === 'sweep') {
      const r = this.sweepR;
      g.audio.play('heavy');
      A.copy(this.pos).setY(this.pos.y + 1.05 * this.scale);
      g.vfx.arc(A, this.yaw, rnd.range(-0.16, 0.16), this.def.glow ?? '#ff6a4a', r, 1, 0.36);
      // Four claws, four cuts.
      if (this.def.body === 'whitetiger' || this.def.body === 'dragon') for (const q of [0.62, 0.78, 0.9]) g.vfx.arc(A, this.yaw, (q - 0.75) * 0.9, '#fff6e0', r * q, 1, 0.3);
      g.vfx.burst(A.set(this.pos.x + Math.sin(this.yaw) * r * 0.7, this.pos.y + 0.2, this.pos.z + Math.cos(this.yaw) * r * 0.7), '#d8b894', { n: 14, speed: 5, up: 1.5, size: 0.8, spread: r * 0.45, life: 0.7, dust: true });
      if (this.boss) g.shake = Math.max(g.shake, 0.25);
      for (const v of this.victims()) {
        const [dx, dz] = [v.pos.x - this.pos.x, v.pos.z - this.pos.z];
        const d = Math.hypot(dx, dz);
        // Somebody hard against its legs is as good as in front of it.
        if (d < r + v.radius && Math.abs(v.pos.y - this.pos.y) < 2.6 * this.scale && (d < this.radius + 0.6 || Math.abs(angleDelta(this.yaw, Math.atan2(dx, dz))) < SWEEP + 0.08)) v.hurt(this.atk * 1.15, this.pos);
      }
    } else if (this.move === 'raise') {
      this.rest = 9;
      if (!this.far) g.enemies.wake(this.called, this);
      this.called = [];
    } else if (this.move === 'whirl' || this.move === 'leap') g.audio.play(this.move === 'leap' ? 'jump' : 'heavy');
    else if (this.move === 'dive') g.audio.play('swing');
    else if (this.move === 'storm') g.audio.play('roar');
    else if (this.move === 'hook') {
      this.tip.copy(this.fist());
      this.line = g.vfx.chain(LASTS.hook / Math.max(0.1, this.pace), (_, hand, hook) => {
        hand.copy(this.fist());
        hook.copy(this.tip);
      });
      g.audio.play('chain');
      g.audio.play('swing');
    } else if (this.move === 'bolt' && this.def.body === 'whitetiger') {
      // The wind off its claws cuts as well as they do.
      g.audio.play('heavy');
      g.audio.play('swing');
      const t = this.goal, up = t && this.lofty(t) ? this.bound(t, Math.min(1.6, t.pos.distanceTo(this.pos) / 19)) : null;
      for (const q of [-1, 0, 1]) {
        const from = this.center(new THREE.Vector3());
        from.y = this.pos.y + 1.1;
        const dir = (up ? up.clone().sub(from).normalize() : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))).applyAxisAngle(B.set(0, 1, 0), q * 0.36);
        g.vfx.shot('crescent', { pos: from.addScaledVector(dir, this.radius), dir, speed: 19, life: up ? 1.7 : 1.05, color: this.boltColor, size: 1.15, roll: q * 0.5 + 0.2, step: (s) => this.struck(s.pos, 0.95, 1.5) });
      }
    } else if (this.move === 'bolt' && (this.def.body === 'bride' || this.def.body === 'dragon')) {
      // Three curses, or three pearls full of thunder, that know where their victim lives.
      const t = this.goal;
      const pearl = this.def.body === 'dragon';
      if (!t) return;
      g.audio.play(pearl ? 'rumble' : 'wail');
      for (const q of [-1, 0, 1]) {
        const from = pearl ? this.mouth().clone() : this.center(new THREE.Vector3());
        const dir = new THREE.Vector3(t.pos.x, t.pos.y + 0.9, t.pos.z).sub(from).normalize().applyAxisAngle(B.set(0, 1, 0), q * 0.7);
        g.vfx.shot('orb', {
          pos: from.addScaledVector(dir, 0.8), dir, speed: pearl ? 12 : 9.5, life: 2.7, color: pearl ? '#5fb4ff' : '#ff2a62', size: pearl ? 1.7 : 0.95,
          step: (s, dt) => {
            if (pearl && rnd.chance(dt * 9)) g.vfx.bolt(s.pos.clone(), s.pos.clone().add(B.set(rnd.range(-1.3, 1.3), rnd.range(-1.3, 1.3), rnd.range(-1.3, 1.3))), '#c4e8ff', 0.1, 0.14);
            A.copy(t.pos).setY(t.pos.y + 0.9).sub(s.pos).normalize();
            s.dir.lerp(A, 1 - Math.exp(-(s.life > 0.8 ? 1.9 : 0) * dt)).normalize();
            return this.struck(s.pos, 0.8);
          },
        });
      }
    } else if (this.move === 'bolt') {
      const t = this.goal;
      if (!t) return;
      // A fallen cultivator throws three curses in a fan.
      const n = this.def.body === 'asura' || this.def.body === 'phoenix' ? 7 : this.boss ? 5 : this.def.body === 'cultivator' ? 3 : 1;
      g.audio.play('bolt');
      const pace = this.boss ? 14 : 15.5, up = this.lofty(t) ? 1.5 : 1;
      const aim = this.bound(t, Math.min(2.2, t.pos.distanceTo(this.pos) / (pace * up)));
      for (let i = 0; i < n; i++) {
        const from = this.def.body === 'phoenix' || this.def.body === 'guardian' ? this.mouth().clone() : this.center(new THREE.Vector3());
        const dir = aim.clone().sub(from).normalize();
        dir.applyAxisAngle(B.set(0, 1, 0), (i - (n - 1) / 2) * 0.24);
        g.vfx.shot('orb', {
          pos: from.addScaledVector(dir, this.radius), dir, speed: pace * up, life: 1 + up, color: this.boltColor, size: this.boss ? 1.7 : 1.1,
          step: (s) => this.struck(s.pos, 0.9),
        });
      }
    } else g.audio.play('heavy');
  }
  /** Somebody in the air, as a master sees it: high above it, or, for one with wings of its own, high above the land. */
  private lofty(t: Actor) {
    const { x, y, z } = t.pos;
    return !!this.boss && (y - this.pos.y >= OVER || (!!this.def.flying && y - this.g.world.ground(x, z, y) >= OVER));
  }
  /** Where somebody in the air will be in so many seconds, if they go on turning as they do. A master reckons with it, so only a change of course helps. On the ground it aims at where they stand. */
  private bound(t: Actor, sec: number) {
    const { vel } = t as { vel?: THREE.Vector3 };
    const at = new THREE.Vector3(t.pos.x, t.pos.y + 0.9, t.pos.z);
    if (!vel || (t !== this.g.player && !t.soul) || !this.lofty(t)) return at;
    const s = sec * rnd.range(0.75, 1.05), v = Math.min(60, Math.hypot(vel.x, vel.z)), h = Math.atan2(vel.x, vel.z), w = Math.abs(this.bend) < 0.03 ? 0.03 : this.bend;
    return at.add(B.set((v / w) * (Math.cos(h) - Math.cos(h + w * s)), clamp(vel.y, -12, 12) * s, (v / w) * (Math.sin(h + w * s) - Math.sin(h))));
  }
  /** Whether something it threw has found somebody, or the ground. */
  private struck(at: THREE.Vector3, k: number, wide = 0.55) {
    const { g } = this;
    for (const v of this.victims()) {
      A.copy(v.pos).setY(v.pos.y + 0.9);
      if (A.distanceTo(at) < v.radius + wide) {
        const slipped = v === g.player && (g.player.iframe > 0 || g.player.guarding);
        v.hurt(this.atk * k, at);
        if (this.def.snare && v === g.player && !slipped && g.player.alive) this.bind(this.def.snare);
        g.vfx.burst(at, this.boltColor, { n: 14, speed: 6 });
        return true;
      }
    }
    return at.y < g.world.ground(at.x, at.z, at.y + 1);
  }

  /** Silk, or ice: whoever it finds cannot walk for a moment, but can still throw themselves clear. */
  private bind(sec: number) {
    const { g } = this;
    g.player.caught = sec;
    g.vfx.burst(A.copy(g.player.pos).setY(g.player.pos.y + 0.9), this.boltColor, { n: 30, implode: true, spread: 1.7, size: 0.3, life: 0.5 });
    const ice = this.def.storm === 'frost';
    if (ice) g.audio.play('freeze');
    if (g.enemies.taught) return;
    g.enemies.taught = true;
    bus.emit('toast', `${ice ? 'Ice' : 'Silk'} holds your feet. Dodge to tear free`, 'warn');
  }

  /** What goes on while a longer blow lasts. Gives the way it moves meanwhile. */
  private during(k: number, dt: number): [number, number] {
    const { g, start, spot } = this;
    if (this.move === 'leap') {
      this.lift = (this.def.move === 'leap' ? 9.6 : 6.6 * Math.sqrt(this.scale)) * k * (1 - k);
      return [(spot.x - start.x) / LASTS.leap, (spot.z - start.z) / LASTS.leap];
    }
    if (this.move === 'dive') {
      const v = (Math.hypot(spot.x - start.x, spot.z - start.z) + 5) / LASTS.dive;
      if (!this.hitOnce)
        for (const q of this.victims())
          if (this.center(A).distanceTo(B.copy(q.pos).setY(q.pos.y + 1)) < this.radius + q.radius + 0.55) {
            this.hitOnce = true;
            q.hurt(this.atk, this.pos);
          }
      if (this.def.body === 'phoenix') {
        // Fire along the whole of its way.
        this.pulse -= dt;
        if (this.pulse <= 0) {
          this.pulse = 0.05;
          g.vfx.burst(this.center(A), this.count++ % 2 ? '#ffb43a' : '#ff5a1a', { n: 7, speed: 2.4, up: 1, size: 0.55, life: 0.7, spread: this.scale * 0.8, grav: -0.5 });
        }
      }
      return [Math.sin(this.yaw) * v, Math.cos(this.yaw) * v];
    }
    if (this.move === 'whirl') {
      this.pulse -= dt;
      if (this.pulse <= 0) {
        this.pulse = 0.2;
        this.count++;
        A.copy(this.pos).setY(this.pos.y + (0.7 + (this.count % 3) * 0.45) * this.scale);
        g.vfx.arc(A, this.yaw + this.count * 2.2, rnd.range(-0.3, 0.3), this.count % 2 ? '#ffb04a' : '#ff5a3a', this.whirlR, 1, 0.3);
        if (this.count % 2) {
          g.audio.play('swing');
          for (const v of this.victims()) if (Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < this.whirlR + v.radius && Math.abs(v.pos.y - this.pos.y) < 3.4) v.hurt(this.atk * 0.5, this.pos);
        }
      }
      const t = this.goal;
      if (!t) return [0, 0];
      const [dx, dz] = [t.pos.x - this.pos.x, t.pos.z - this.pos.z];
      const d = Math.hypot(dx, dz) || 1;
      const v = d > 1.6 ? 5.4 : 0;
      return [(dx / d) * v, (dz / d) * v];
    }
    if (this.move === 'storm') {
      this.pulse -= dt;
      const t = this.goal;
      if (this.pulse <= 0 && this.count < (this.def.faces && !this.def.demon ? 11 : 8) && t) {
        this.pulse = this.def.faces && !this.def.demon ? 0.15 : 0.2;
        // The first where its enemy stands, the rest round about, and every third one on the heels again.
        const near = this.count % 3 === 0;
        const [a, r] = [rnd.range(0, TAU), near ? 0 : rnd.range(2.4, 6.5)];
        const at = this.bound(t, 0.92);
        this.rain(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, at.y - 0.9);
        this.count++;
      }
    }
    if (this.move === 'hook') this.reel(k, dt);
    return [0, 0];
  }
  /** Fire, lightning or ice comes down out of the sky on a marked spot. */
  private rain(x: number, z: number, y: number) {
    const { g } = this;
    const { vfx } = g;
    const at = new THREE.Vector3(x, g.world.ground(x, z, y + 1), z);
    // Meant for somebody in the air, it bursts up there.
    const high = y - at.y > OVER - 1;
    if (high) at.y = y;
    const kind = this.def.storm ?? 'fire';
    const [r, wait] = kind === 'thunder' ? [2.5, 0.9] : [2.3, 0.95];
    vfx.circle(at, r, wait, kind === 'thunder' ? '#6fb8ff' : kind === 'frost' ? '#2f7dff' : '#ff7a2a', high);
    if (kind !== 'thunder') {
      const [high, fall] = kind === 'frost' ? [22, 0.34] : [20, 0.42];
      const [dx, dz] = kind === 'frost' ? [1.2, 0.8] : [5, 3];
      const color = kind === 'frost' ? '#a8e4ff' : '#ff7a2a';
      g.later(wait - fall, () => vfx.shot('orb', { pos: new THREE.Vector3(x + dx, at.y + high, z + dz), dir: new THREE.Vector3(-dx, -high, -dz).normalize(), speed: Math.hypot(dx, high, dz) / fall, life: fall, color, size: 2.2, step: () => false }));
    }
    g.later(wait, () => {
      if (kind === 'thunder') this.strike(x, z, y, high);
      else {
        const ice = kind === 'frost';
        vfx.ring(A.copy(at).setY(at.y + 0.2), ice ? '#d6f3ff' : '#ff9a4a', r * 1.3, 0.45);
        if (ice && !high) vfx.stroke.crater(at, r * 0.95, '#a8e4ff', 2.2);
        else vfx.blast(at, ice ? '#a8e4ff' : '#ff6a1a', r * 0.95, 0.5);
        vfx.burst(at, ice ? '#e4f7ff' : '#ff8a3a', { n: 24, speed: ice ? 6 : 8, up: 4, size: ice ? 0.3 : 0.42, life: 0.7 });
        g.audio.play(ice ? 'shatter' : 'blast');
      }
      if (at.distanceTo(g.player.pos) < 14) g.shake = Math.max(g.shake, 0.18);
      if (this.dead) return;
      for (const v of this.victims()) if (Math.hypot(v.pos.x - x, v.pos.z - z) < r + v.radius && Math.abs(v.pos.y - at.y) < (high ? 4 : 3)) v.hurt(this.atk * 0.85, at);
    });
  }
  /** One bolt out of the clouds, forked on its way down. */
  private strike(x: number, z: number, y = this.pos.y, high = false) {
    const { g } = this;
    const { vfx } = g;
    const at = new THREE.Vector3(x, high ? y + 0.8 : g.world.ground(x, z, y + 1), z);
    const top = new THREE.Vector3(x + rnd.range(-5, 5), at.y + 34, z + rnd.range(-5, 5));
    vfx.bolt(top, at, '#9fd6ff', 1.05, 0.36);
    vfx.bolt(top.clone().lerp(at, rnd.range(0.35, 0.6)), at.clone().add(B.set(rnd.range(-4, 4), rnd.range(1, 5), rnd.range(-4, 4))), '#7fbcff', 0.4, 0.26);
    vfx.ring(A.copy(at).setY(at.y + 0.2), '#cfeaff', 3.2, 0.4);
    if (!high) vfx.stroke.crater(at, 1.9, '#8fcaff', 1.8);
    vfx.burst(at, '#dff2ff', { n: 22, speed: 9, up: 4, size: 0.28, life: 0.5 });
    g.audio.play('thunder');
  }
  /** Where its mouth is just now. */
  private mouth() {
    const b = this.model.rig.bones.jaw ?? this.model.rig.bones.head ?? this.model.rig.group;
    b.updateWorldMatrix(true, false);
    return this.hand.setFromMatrixPosition(b.matrixWorld);
  }
  /** Where its right hand is just now. */
  private fist() {
    const b = this.model.rig.bones.handR ?? this.model.rig.group;
    b.updateWorldMatrix(true, false);
    return this.hand.setFromMatrixPosition(b.matrixWorld);
  }
  /** The chain flies out, and comes back with whatever it found. */
  private reel(k: number, dt: number) {
    const { g, hand, tip } = this;
    const OUT = 0.34;
    const p = g.player;
    if (k < OUT || (!this.prey && k < OUT + 0.06)) {
      const d = Math.min(1, k / OUT) * THROW;
      const far = Math.hypot(this.spot.x - this.pos.x, this.spot.z - this.pos.z) || 1;
      tip.set(hand.x + Math.sin(this.yaw) * d, hand.y + (this.spot.y + 1 - hand.y) * Math.min(1, d / far), hand.z + Math.cos(this.yaw) * d);
      if (!this.prey && !this.hitOnce)
        for (const v of this.victims())
          if (Math.hypot(v.pos.x - tip.x, v.pos.z - tip.z) < 1 + v.radius && Math.abs(v.pos.y + 1 - tip.y) < 1.9) {
            this.hitOnce = true;
            const slipped = v === p && (p.iframe > 0 || p.guarding);
            v.hurt(this.atk * 0.55, this.pos);
            if (!slipped && v.alive && v !== g.sect.heart && !v.soul) this.prey = v;
            g.audio.play('chain');
            break;
          }
      return;
    }
    const v = this.prey;
    if (v && (!v.alive || (v === p && p.iframe > 0.26))) this.prey = null;
    const left = Math.max(dt, (1 - k) * LASTS.hook);
    if (this.prey && v) {
      const near = this.radius + 1.5;
      B.set(this.pos.x + Math.sin(this.yaw) * near - v.pos.x, this.pos.y - v.pos.y, this.pos.z + Math.cos(this.yaw) * near - v.pos.z).multiplyScalar(1 / Math.max(left, 0.1)).clampLength(0, 34);
      if (v === p) {
        p.haul(B, dt);
        p.caught = 0.12;
      } else v.pos.addScaledVector(B, dt);
      tip.copy(v.pos).setY(v.pos.y + 1.1);
      // What has been fetched is hit at once.
      this.hasty = true;
    } else {
      this.hasty = false;
      tip.lerp(hand, Math.min(1, dt / left));
    }
  }
  /** Down out of the air, past its prey, and up again. */
  private swoop(k: number) {
    const d = Math.hypot(this.spot.x - this.start.x, this.spot.z - this.start.z);
    const mid = d / (d + 5);
    const low = this.spot.y + 0.25;
    return k < mid ? this.start.y + (low - this.start.y) * smooth(0, 1, k / mid) : low + 3 * smooth(0, 1, (k - mid) / (1 - mid));
  }
  /** Lands on whoever has not moved, and takes hold. */
  private come() {
    const { g } = this;
    this.lift = this.beat = 0;
    this.thud(1.6);
    // Only the dead hold on to what they have caught.
    const grips = this.def.body === 'corpse', r = this.landR;
    g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.2), grips ? '#a8c8b0' : this.boltColor, r + 0.8, 0.45);
    const p = g.player;
    let bd = 1.75;
    for (const v of this.victims()) {
      const d = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z);
      if (d > r + v.radius || Math.abs(v.pos.y - this.pos.y) > 2) continue;
      const slipped = v === p && (p.iframe > 0 || p.guarding);
      v.hurt(this.atk, this.pos);
      if (grips && !slipped && v.alive && v !== g.sect.heart && !v.soul && d < bd) {
        bd = d;
        this.prey = v;
      }
    }
    this.hold = 1.05;
    this.pulse = 0.3;
  }
  /** Cold fingers, and the warmth going out of whoever they hold. */
  private clutch(dt: number) {
    const { g } = this;
    const v = this.prey!;
    const p = g.player;
    this.hold -= dt;
    this.pulse -= dt;
    if (this.hold <= 0 || !v.alive || (v === p && p.iframe > 0.26)) {
      this.prey = null;
      return;
    }
    const [dx, dz] = [v.pos.x - this.pos.x, v.pos.z - this.pos.z];
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 12, dt);
    if (v === p) p.caught = 0.12;
    if (rnd.chance(dt * 26)) g.vfx.mote(v.pos.x + rnd.range(-0.3, 0.3), v.pos.y + rnd.range(0.8, 1.6), v.pos.z + rnd.range(-0.3, 0.3), '#8affc0', 0.24, 0.5, 0.4);
    if (this.pulse <= 0) {
      this.pulse = 0.3;
      const drink = this.atk * 0.24;
      v.hurt(drink, this.pos);
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.04);
    }
  }
  private thud(k: number) {
    const { g } = this;
    this.landed = 1;
    const d = this.pos.distanceTo(g.player.pos);
    if (d < 22) g.audio.play('hop');
    if (d < 40) g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 0.08), '#a8a48c', { n: Math.round(7 * k), speed: 2.2 * k, up: 0.7, size: 0.55, life: 0.7, spread: 0.3, dust: true });
    if (k > 1 && d < 12) g.shake = Math.max(g.shake, 0.2);
  }
  /** How near somebody can stand, and whether bodies count at all just now: nothing stops a charge or a leap. */
  room(to: THREE.Vector3) {
    if (this.dead || this.lent || this.prey || this.lift > 0.3 || (this.st === 'strike' && !LEAD[this.move]) || Math.abs(to.y - this.pos.y) > 1.7 * this.scale) return 0;
    const ahead = Math.cos(angleDelta(this.yaw, Math.atan2(to.x - this.pos.x, to.z - this.pos.z)));
    return Math.min(this.radius, 2.4) + 0.3 + (SNOUT[this.def.body] ?? 0) * this.scale * Math.max(0, ahead);
  }
  /** She is no longer where she was struck. */
  private flit(from: Actor) {
    const { g } = this;
    this.rest = Math.max(this.rest, 6);
    for (let i = 0; i < 9; i++) {
      const a = rnd.range(0, TAU);
      const [x, z] = [from.pos.x + Math.sin(a) * 9, from.pos.z + Math.cos(a) * 9];
      const y = g.world.ground(x, z, this.pos.y + 2);
      if (Math.abs(y - this.pos.y) > 3 || g.world.hf.depthAt(x, z) > 0.5) continue;
      g.vfx.burst(this.center(A), '#ff6a92', { n: 34, speed: 3.4, size: 0.4, life: 0.7, spread: 0.6, grav: -0.6 });
      this.pos.set(x, y, z);
      this.kv.set(0, 0, 0);
      g.vfx.burst(this.center(A), '#ff6a92', { n: 34, implode: true, spread: 2, size: 0.36, life: 0.45 });
      this.yaw = Math.atan2(from.pos.x - x, from.pos.z - z);
      g.audio.play('blink');
      return;
    }
  }
  /** A dead hound goes up in flames, and is not particular about whom it takes along. */
  private blow() {
    const { g } = this;
    this.fuse = 0;
    const at = this.pos.clone().setY(this.pos.y + 0.5);
    g.vfx.ring(at, '#ff8a3a', BLAST * 1.3, 0.45);
    g.vfx.burst(at, '#ff7a2a', { n: 34, speed: 9, up: 3, size: 0.45, life: 0.7 });
    g.vfx.blast(at, '#ff5a14', BLAST * 0.92, 0.55);
    g.audio.play('blast');
    if (at.distanceTo(g.player.pos) < 14) g.shake = Math.max(g.shake, 0.25);
    for (const v of this.victims()) if (at.distanceTo(A.copy(v.pos).setY(v.pos.y + 0.5)) < BLAST + v.radius) v.hurt(this.atk * 0.95, at);
    if (this.far) return;
    for (const e of g.enemies.within(at, BLAST)) if (e !== this && !e.far) e.hurt(this.maxHp * 0.7, at, false, true);
  }
  private graze(r: number) {
    if (this.hitOnce) return;
    for (const v of this.victims())
      if (Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < r + v.radius && Math.abs(v.pos.y - this.pos.y) < 2.2) {
        this.hitOnce = true;
        v.hurt(this.atk * 1.15, this.pos);
      }
  }
  calm() {
    // Not while others are still fighting it.
    if (this.dead || this.invader || this.st === 'idle' || this.far || (this.pack && this.pack.n > 1)) return;
    this.go('home');
  }
}

/** Where a demon fell, and what it was. */
export interface Grave {
  kind: string;
  lv: number;
  x: number;
  y: number;
  z: number;
  /** When. */
  t: number;
}

interface CampSpot {
  x: number;
  z: number;
  kind: string;
  lv: number;
  n: number;
  /** Others who camp with them, by name. */
  mob: string[];
  live: Enemy[];
  /** Playtime at which this camp fills again. */
  back: number;
  boss: Boss | null;
  /** How high the isle floats that it is on. */
  sky?: number;
}
/** How far somebody is from a camp. One on a floating isle is not near for whoever walks under it. */
export const campAway = (c: { x: number; z: number; sky?: number }, p: THREE.Vector3) => Math.hypot(c.x - p.x, c.z - p.z, c.sky ? c.sky - p.y : 0);

export class Enemies {
  list: Enemy[] = [];
  /** Everybody whom a blow of the hero's can find, other players among them. */
  get all() {
    const { foes } = this.g.realm;
    return foes.length ? [...this.list, ...foes.filter((f) => !f.dead)] : this.list;
  }
  camps: CampSpot[] = [];
  /** 0..1, eases the camera back near a boss. */
  bossNear = 0;
  boss: Enemy | null = null;
  private pool = new Map<string, EnemyModel[]>();
  private scan = 0;
  /** The player has been told how to get out of silk. */
  taught = false;

  constructor(private g: Game) {
    const rng = new Rng(606);
    const hf = g.world.hf;
    for (const c of CAMPS) {
      const z = ZONES.find((q) => q.id === c.zone);
      let made = 0;
      for (let i = 0; i < 1500 && made < c.camps; i++) {
        const a = rng.range(0, TAU);
        const r = c.ring ? rng.range(...c.ring) : Math.sqrt(rng.next()) * (z ? z.r - 40 : 400);
        const x = (z ? z.x : c.ring ? 0 : 40) + Math.sin(a) * r;
        const y = (z ? z.z : c.ring ? 0 : 330) + Math.cos(a) * r;
        if (Math.abs(x) > HALF - 90 || Math.abs(y) > HALF - 90) continue;
        if (hf.biomeAt(x, y) !== c.zone || hf.slopeAt(x, y).ny < 0.86) continue;
        if (Math.hypot(x - VILLAGE.x, y - VILLAGE.z) < 92 || Math.hypot(x - SECT.x, y - SECT.z) < 118 || Math.hypot(x - TOWN.x, y - TOWN.z) < 130) continue;
        if (hf.at(x, y) < 25 || [0, 1.57, 3.14, 4.71].some((q) => hf.depthAt(x + Math.cos(q) * 9, y + Math.sin(q) * 9) > 0)) continue;
        if (FIRST_SHRINES.some((s) => Math.hypot(s.x - x, s.z - y) < 34)) continue;
        if (BOSSES.some((s) => Math.hypot(s.x - x, s.z - y) < 48)) continue;
        if (this.camps.some((s) => Math.hypot(s.x - x, s.z - y) < 46)) continue;
        const spot = this.firm(x, y, c.zone);
        if (!spot && i < 1300) continue;
        const [cx, cz] = spot ?? [x, y];
        const lv = c.lv[0] + Math.round((made / Math.max(1, c.camps - 1)) * (c.lv[1] - c.lv[0]));
        this.camps.push({ x: cx, z: cz, kind: c.kind, lv, n: c.n, mob: c.mob ?? [], live: [], back: 0, boss: null });
        made++;
      }
    }
    // Plains camps get harder with distance from the village.
    const plain = this.camps.filter((c) => c.kind === 'wolf' && hf.biomeAt(c.x, c.z) === 'plain' && Math.hypot(c.x, c.z) < 600).sort((a, b) => Math.hypot(a.x - VILLAGE.x, a.z - VILLAGE.z) - Math.hypot(b.x - VILLAGE.x, b.z - VILLAGE.z));
    plain.forEach((c, i) => (c.lv = Math.floor(i / 3)));
    for (const b of ALL_BOSSES) this.camps.push({ x: b.x, z: b.z, kind: b.kind, lv: b.level, n: 1, mob: [], live: [], back: 0, boss: b, ...(b.sky && { sky: b.sky }) });
  }

  /** Level and dry for a whole camp. */
  flat(x: number, z: number) {
    const { hf } = this.g.world;
    const h = hf.at(x, z);
    for (let k = 0; k < 9; k++) {
      const [a, r] = [k * 0.7854, k < 8 ? 8 : 0];
      const [X, Z] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (Math.abs(hf.at(X, Z) - h) > 4.5 || hf.depthAt(X, Z) > 0 || hf.lavaAt(X, Z) !== null) return false;
    }
    return true;
  }
  /** The nearest place to one where a whole camp finds level ground under it, and none of it is water or fire. */
  private firm(x: number, z: number, zone: string): [number, number] | null {
    const { hf } = this.g.world;
    const good = (x: number, z: number) => this.flat(x, z);
    if (good(x, z)) return [x, z];
    for (let r = 8; r <= 96; r += 8)
      for (let k = 0; k < 16; k++) {
        const [X, Z] = [x + Math.cos(k * 0.3927) * r, z + Math.sin(k * 0.3927) * r];
        if (hf.biomeAt(X, Z) === zone && good(X, Z) && !BOSSES.some((s) => Math.hypot(s.x - X, s.z - Z) < 48) && !FIRST_SHRINES.some((s) => Math.hypot(s.x - X, s.z - Z) < 34) && !this.camps.some((s) => Math.hypot(s.x - X, s.z - Z) < 34)) return [X, Z];
      }
    return null;
  }

  /** Bodies are used again, but one that was tinted only for its own kind. */
  private shelf = (kind: string, boss: boolean) => (BEASTS[kind].tint || BEASTS[kind].dye || BEASTS[kind].arms ? kind : BEASTS[kind].body) + (boss ? '*' : '');
  /** Sees to it that the bodies of these kinds are at hand. */
  bring(kinds: string[]) {
    return Promise.all(kinds.map((k) => bringBody(BEASTS[k].body, this.g.state.s.play)));
  }
  private body(kind: string, boss: boolean) {
    const def = BEASTS[kind];
    const kept = this.pool.get(this.shelf(kind, boss))?.pop();
    const model = kept ?? enemyModel(def.body, boss, def.who, def.arms);
    if (!kept && model instanceof Duelist) model.dress(def.cloth, def.cloth && '..halo.');
    if (!kept && def.tint) (model.rig.mesh.material as THREE.MeshLambertMaterial).color.multiply(new THREE.Color().setRGB(...def.tint));
    if (!kept) model.rig.paint(def.dye, def.hue ?? (def.dye && def.glow));
    model.rig.reset();
    return model;
  }
  spawn(kind: string, lv: number, x: number, z: number, boss: Boss | null = null) {
    const def = BEASTS[kind];
    const lent = !bodyHere(def.body);
    const model = this.body(kind, !!boss);
    const e = new Enemy(this.g, kind, def, model, lv, boss);
    if (lent) {
      // Nobody saw to it in time: it is not seen before its own body has come.
      e.lent = true;
      model.rig.group.visible = false;
      void this.bring([kind]).then(() => {
        if (!this.list.includes(e)) return;
        this.g.scene.remove(e.model.rig.group);
        e.model.rig.dispose();
        e.wear(this.body(kind, !!boss));
        e.lent = false;
        this.g.scene.add(e.model.rig.group);
      });
    }
    e.pos.set(x, this.g.world.ground(x, z, (boss?.sky ? boss.sky + 5 : this.g.world.hf.at(x, z)) + 1), z);
    if (boss?.sky) e.isle = ISLES.reduce((a, b) => (Math.hypot(a.x - x, a.z - z, a.top - boss.sky!) < Math.hypot(b.x - x, b.z - z, b.top - boss.sky!) ? a : b));
    e.home.copy(e.pos);
    this.list.push(e);
    this.g.scene.add(model.rig.group);
    return e;
  }
  /** A beast that somebody else moves has come into view. */
  guest(q: Pack, r: Row, rift: Rift) {
    const [nid, kind, lv, x, , z] = r as unknown as [number, string, number, number, number, number];
    if (!(kind in BEASTS)) return null;
    const marks = Number(r[17]);
    const camp = q.id[0] === 'c' ? this.camps[Number(q.id.slice(1))] : undefined;
    const e = this.spawn(kind, lv, x, z, marks & MASTER ? (camp?.boss ?? (q.id[0] === 't' ? this.g.tower.boss(Math.floor(nid / 100)) : q.id[0] === 'w' ? this.g.week.boss : rift.boss)) : null);
    this.g.realm.herd.join(e, q, nid);
    e.far = true;
    if (camp) {
      e.home.set(camp.x, e.pos.y, camp.z);
      camp.live.push(e);
    } else if (q.id[0] === 't') {
      e.home.set(COURT.x, COURT.top, COURT.z);
      e.pos.y = Number(r[4]);
      e.bell = e.eager = true;
    } else if (q.id[0] === 'w') this.g.week.tame(e);
    else if (q.id[0] === 'e') {
      e.home.copy(rift.at);
      e.eager = true;
    } else this.g.invasion.join(e);
    if (marks & RAISED) this.risen(e.pos);
    return e;
  }
  drop(e: Enemy) {
    this.g.scene.remove(e.model.rig.group);
    if (e.lent) e.model.rig.dispose();
    else {
      const key = this.shelf(e.kind, !!e.boss);
      const p = this.pool.get(key) ?? [];
      p.push(e.model);
      this.pool.set(key, p);
    }
    this.list.splice(this.list.indexOf(e), 1);
    for (const c of this.camps) {
      const i = c.live.indexOf(e);
      if (i >= 0) c.live.splice(i, 1);
    }
  }

  /** A body that has not been needed for a while is given back, with everybody on the shelf who wears it. */
  private tidy(now: number) {
    const { g } = this;
    const out = idleBody(now, (b) => this.list.some((e) => e.def.body === b) || g.wildlife.wears(b) || g.schools.calls(b) || steeds(b));
    if (!out) return;
    for (const [k, kept] of this.pool)
      if (kept.some((m) => m.body === out)) {
        kept.forEach((m) => m.rig.dispose());
        this.pool.delete(k);
      }
    g.wildlife.forget(out);
    g.vfx.spirits.forget(out);
    dropBody(out);
  }

  update(dt: number) {
    const { g } = this;
    const p = g.player.pos;
    const now = g.state.s.play;
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.5;
      this.tidy(now);
      const { herd, on } = g.realm;
      const due = this.camps.map((c, i) => ({ c, i, d: campAway(c, p) })).filter((q) => q.d < 270).sort((a, b) => a.d - b.d);
      for (const { c, i, d } of due) {
        // Their bodies are sent for while they are still beyond the next hill.
        const kinds = [c.kind, ...c.mob];
        void this.bring(kinds);
        // In the shared world only one of those who are near fills a camp, and only once it is due for everybody.
        const pack = on && !c.live.length ? herd.free(i, d) : null;
        if (on ? pack : d < 125 && !c.live.length && now >= c.back) {
          if (!on && c.boss && now - (g.state.s.bosses[c.boss.id] ?? -1e9) < 900) continue;
          if (!kinds.every((k) => bodyHere(BEASTS[k].body))) continue;
          c.back = now + (c.boss ? 60 : 75);
          const all = [...Array(c.n).fill(c.kind), ...c.mob] as string[];
          all.forEach((kind, i) => {
            const a = (i / all.length) * TAU + c.x;
            const r = c.boss ? 0 : all.length > 5 ? 6 : 4.5;
            const e = this.spawn(kind, c.lv, c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, c.boss);
            if (pack) herd.join(e, pack, i);
            c.live.push(e);
          });
        }
      }
      // A camp leaves as one, so a beast wandering at the edge of sight never goes missing from its pack.
      const held = new Set<Enemy>();
      for (const c of this.camps) {
        const far = !on && campAway(c, p) > 175;
        for (const e of [...c.live]) {
          if (!far) held.add(e);
          else if (!e.dead) this.drop(e);
        }
      }
      if (!on) for (const e of [...this.list]) if (!held.has(e) && !e.invader && !e.titan && !e.dead && e.pos.distanceTo(p) > 175) this.drop(e);
    }
    this.boss = null;
    for (const e of [...this.list]) {
      const d = e.pos.distanceTo(p);
      e.model.rig.setOutline(d < 38);
      e.tick(dt);
      if (e.isle && !e.dead) holdOn(e.isle, e.pos);
      // Tall grass bends round what is too low to be seen over it.
      if (d < 26 && !e.dead && !e.def.flying && e.top - e.pos.y < 2.2) {
        const [sx, sz] = [Math.sin(e.yaw) * e.radius * 0.7, Math.cos(e.yaw) * e.radius * 0.7];
        g.vfx.tread(e.pos.x - sx, e.pos.z - sz, e.radius * 0.9 + 0.25, e.pos.x + sx * 1.5, e.pos.z + sz * 1.5);
      }
      // Thin out a beast that stands between the lens and the player.
      if (!e.dead) e.model.rig.fade(Math.max(e.thin, smooth(e.radius * 2.4 + 0.6, e.radius * 1.2 + 0.3, e.center(A).distanceTo(g.cam.cam.position)) * 0.85));
      if (e.dead && e.t > 1.75 + e.late) {
        for (const c of this.camps) if (c.live.includes(e)) c.back = now + (c.boss ? 900 : 75);
        this.drop(e);
      }
      if (e.boss && !e.dead && d < 60 && e.st !== 'idle' && e.st !== 'home') this.boss = e;
    }
    this.bossNear = damp(this.bossNear, this.boss ? 1 : 0, 1.5, dt);
    // Nobody stands inside the hero. The light ones give way, and the hero does before the heavy ones; a dodge slips through.
    const hero = g.player;
    if (hero.alive && hero.iframe <= 0 && hero.mode !== 'fly')
      for (const e of this.list) {
        const [dx, dz] = [e.pos.x - hero.pos.x, e.pos.z - hero.pos.z], d = Math.hypot(dx, dz);
        if (d > 4.5 || d < 1e-3) continue;
        const r = e.room(hero.pos);
        if (d >= r) continue;
        const k = ((r - d) / d) * Math.min(1, dt * 14), give = e.far ? 1 : clamp((e.radius - 0.8) / 1.2, 0, 0.9);
        e.pos.x += dx * k * (1 - give);
        e.pos.z += dz * k * (1 - give);
        hero.pos.x -= dx * k * give;
        hero.pos.z -= dz * k * give;
      }
    // Keep bodies apart.
    for (let i = 0; i < this.list.length; i++)
      for (let j = i + 1; j < this.list.length; j++) {
        const a = this.list[i];
        const b = this.list[j];
        if (a.dead || b.dead || a.far || b.far) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const r = a.radius + b.radius;
        const d = Math.hypot(dx, dz);
        if (d >= r || d < 1e-3) continue;
        const k = ((r - d) / d) * 0.5;
        a.pos.x -= dx * k;
        a.pos.z -= dz * k;
        b.pos.x += dx * k;
        b.pos.z += dz * k;
      }
  }

  /** Closest living enemy, favouring what the player faces. */
  pick(pos: THREE.Vector3, yaw: number, range: number) {
    let best: Enemy | null = null;
    let bs = range;
    for (const e of this.all) {
      if (e.dead) continue;
      const d = e.pos.distanceTo(pos) - e.radius;
      if (d > range) continue;
      const a = Math.abs(angleDelta(yaw, Math.atan2(e.pos.x - pos.x, e.pos.z - pos.z)));
      const s = d * (1 + a * 0.35) * (e.st === 'idle' ? 1.5 : 1);
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }
  within(p: THREE.Vector3, r: number) {
    return this.all.filter((e) => !e.dead && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius && Math.abs(e.center(A).y - p.y) < r + 1.3 * e.scale);
  }
  touch(p: THREE.Vector3, r: number) {
    return this.all.find((e) => !e.dead && e.center(A).distanceTo(p) < r + e.radius) ?? null;
  }
  threat(p: THREE.Vector3, r: number) {
    return this.list.some((e) => !e.dead && e.st !== 'idle' && e.st !== 'home' && e.pos.distanceTo(p) < r);
  }
  /** At most two attackers commit at once; bosses and invaders ignore the queue. */
  token(me: Enemy) {
    if (me.boss) return true;
    return this.list.filter((e) => e !== me && e.goal === me.goal && (e.st === 'windup' || e.st === 'strike')).length < (me.invader ? 4 : me.kind === 'hound' ? 3 : 2);
  }
  alert(from: Enemy) {
    for (const e of this.list) if (e !== from && !e.far && e.st === 'idle' && (e.kind === from.kind || (e.def.demon && from.def.demon)) && e.pos.distanceTo(from.pos) < 14) e.rouse();
  }
  // The restless dead -------------------------------------------------------------
  private dead: Grave[] = [];
  /** Remembers a fallen demon for a while: somebody may want it back. */
  bury(e: Enemy) {
    if (!e.def.demon || e.boss || e.kind === 'bride' || e.def.hp > 5) return;
    this.dead.push({ kind: e.kind, lv: e.lv, x: e.pos.x, y: e.pos.y, z: e.pos.z, t: this.g.time });
    if (this.dead.length > 12) this.dead.shift();
  }
  graves(at: THREE.Vector3) {
    return this.dead.filter((q) => this.g.time - q.t < 16 && this.g.time - q.t > 1.2 && Math.hypot(q.x - at.x, q.z - at.z) < 18);
  }
  wake(graves: Grave[], by: Enemy) {
    const { g } = this;
    for (const q of graves) {
      const i = this.dead.indexOf(q);
      if (i < 0) continue;
      this.dead.splice(i, 1);
      const e = this.spawn(q.kind, q.lv, q.x, q.z);
      e.risen = true;
      e.hp = e.maxHp * 0.5;
      e.home.copy(by.home);
      e.yaw = by.yaw;
      e.eager = by.eager;
      e.own = by.own;
      e.isle = by.isle;
      e.st = 'chase';
      if (by.pack) g.realm.herd.join(e, by.pack);
      if (by.invader) g.invasion.join(e);
      else for (const c of this.camps) if (c.live.includes(by)) c.live.push(e);
      this.risen(e.pos);
    }
    if (graves.length) g.audio.play('raise');
  }
  /** Somebody gets up out of the ground. */
  private risen(at: THREE.Vector3) {
    const { vfx } = this.g;
    A.copy(at);
    vfx.beam(A, '#ff4a78', 1.3, 9, 1.1);
    vfx.ring(A.setY(A.y + 0.2), '#ff6a92', 3, 0.7);
    vfx.burst(A, '#ff8ab0', { n: 24, speed: 3, up: 4, size: 0.34, life: 0.9, spread: 0.6, grav: 1 });
  }
  calmAll() {
    this.list.forEach((e) => e.calm());
  }
  push(p: THREE.Vector3, r: number) {
    for (const e of this.list) {
      if (e.dead || Math.abs(e.pos.y - p.y) > 2) continue;
      const dx = p.x - e.pos.x;
      const dz = p.z - e.pos.z;
      const d = Math.hypot(dx, dz);
      const R = r + e.radius * 0.85;
      if (d < R && d > 1e-3) {
        p.x = e.pos.x + (dx / d) * R;
        p.z = e.pos.z + (dz / d) * R;
      }
    }
  }
}
