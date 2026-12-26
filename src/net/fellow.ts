import * as THREE from 'three';
import { clamp, damp, Facing, lerp, rnd, smooth, TAU } from '../core/math';
import { REALMS } from '../data/content';
import { artsOf, CHAINS, FORMS, type Blow } from '../data/arts';
import { heroOf } from '../data/heroes';
import { weaponOf } from '../data/weapons';
import { Garb } from '../entities/garb';
import { Humanoid, type ActName } from '../entities/humanoid';
import { turnOf } from '../entities/styles';
import type { Game } from '../game';
import { ArtFx, type Blade } from '../systems/artfx';
import { VIOLET } from '../systems/arts';
import { Aura } from '../systems/aura';
import type { Enemy } from '../systems/enemies';
import { lookOf } from '../entities/looks';
import { ART_GLOW, nearLens, type Actor } from '../systems/player';
import type { Ward, Wielder } from '../systems/schools';
import { Steed } from '../systems/pet';
import { petOf } from '../data/pets';
import { titleOf } from '../data/week';
import { bodyHere, bringBody } from '../entities/beasts';
import { StrokeFx } from '../systems/strokefx';
import { el } from '../ui/ui';
import * as P from './pose';
import type { Card } from './realm';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** Everybody is shown this much in the past, in seconds, so that there is always a next place to go to. */
const LATE = 0.17;
/** How many bodies are drawn at a time, by the level of detail. The rest are names and marks. */
const CROWD = [4, 7, 11, 16];
const REACH = 150;
const GOLD = '#ffcf6a', ICE = '#a8e8ff', FIELD = '#6fd6ff';
/** The dharma body and the domain are too great to be drawn for everybody: the nearest who has one gets it. */
let guest: ArtFx | null = null;

interface Cue { t: number; f: () => void }

/** Another player, as their own computer says they stand and move. */
export class Fellow implements Actor, Wielder {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  radius = 0.4;
  yaw = 0;
  hp = 1;
  alive = true;
  mode: P.Stance = 'ground';
  flags = 0;
  speed = 0;
  /** Metres to this player. */
  far = 1e9;
  human: Humanoid | null = null;
  tag: HTMLElement | null = null;
  private vy = 0;
  private past: { t: number; p: number[] }[] = [];
  private turn = -1;
  private next: { at: number; name: ActName; dur: number; aim: number } | null = null;
  private act: { name: ActName; t: number; dur: number } | null = null;
  /** The art being made, if it is one. */
  private form: (typeof FORMS)[string] | null = null;
  private aim = -1;
  private cues: Cue[] = [];
  private facing = new Facing();
  private bank = 0;
  private aura: Aura | null = null;
  private swords: THREE.Mesh[] = [];
  private swim = { lie: 0, ph: Math.random(), quick: 0 };
  private ringK = 0;
  private bolt = 0;
  private under = (x: number, z: number) => (this.mode === 'void' ? this.pos.y : this.g.world.ground(x, z, this.pos.y + 1, this.mode !== 'ground' || this.speed < 7));

  constructor(private g: Game, public id: number) {}
  /** Tells a beast that this is somebody whose hurts are counted elsewhere. */
  get soul() {
    return this.id;
  }
  get card() {
    return this.g.realm.people.get(this.id);
  }
  get name() {
    return this.card?.name ?? '';
  }
  get realm() {
    return REALMS[Math.min(REALMS.length - 1, (this.card?.level ?? 0) >> 2)];
  }
  get away() {
    return !!this.card?.away;
  }
  /** What they carry. */
  get arms() {
    const c = this.card;
    return c?.arm || `${heroOf(!!c?.female, c?.look ?? 0).arm}1`;
  }

  // As the schools of fighting see whoever wields a weapon -------------------------
  readonly real = false;
  get hue() {
    return weaponOf(this.arms).hue || this.realm.color;
  }
  get down() {
    return this.mode === 'ground' || this.mode === 'sit';
  }
  /** The enemy it was meant for stands about where they aimed. */
  goal(range: number): Enemy | null {
    if (this.aim < 0 || this.aim > range + 4) return null;
    return this.g.enemies.pick(this.pos, this.yaw, this.aim + 4);
  }
  spot(far: number) {
    const d = this.aim > 0 ? this.aim : far;
    const at = this.pos.clone();
    at.x += Math.sin(this.yaw) * d;
    at.z += Math.cos(this.yaw) * d;
    at.y = this.g.world.ground(at.x, at.z, this.pos.y + 3);
    return at;
  }
  /** Good that reaches further than the one who does it also reaches whoever watches, if they belong together. */
  bless(kind: Ward | 'heal', much: number, within: number) {
    const { realm, player } = this.g;
    if (within && this.far < within && (realm.mate(this.id) || realm.me.dao?.id === this.id)) player.bless(kind, much);
  }
  dash() {}
  blink() {}
  get gone() {
    return !!(this.flags & P.GONE);
  }
  /** Where words over the head go. */
  crown = () => A.copy(this.pos).setY(this.pos.y + (this.mode === 'sit' ? 1.55 : 2.25) + 0.95 * this.perch);
  /** Beasts may aim at them. Whether a blow lands is settled on their own computer. */
  hurt() {}
  /** Shown to flinch, without anything being decided by it. */
  shake(way: THREE.Vector3) {
    this.human?.rig.jolt.hit(way.x, way.z, this.yaw, 0.45);
    if (this.human) {
      this.human.rig.fx.uFlashC.value.set('#fff0da');
      this.human.rig.fx.uFlash.value = 0.6;
    }
  }

  hear(p: number[], now: number) {
    const last = this.past[this.past.length - 1];
    if (last && Math.hypot(last.p[P.X] - p[P.X], last.p[P.Y] - p[P.Y], last.p[P.Z] - p[P.Z]) > 14) {
      // Too far for one breath: they stepped through space, or a waystone took them.
      this.past = [];
      this.flash();
    }
    this.past.push({ t: now, p });
    if (this.past.length > 12) this.past.shift();
    if (p[P.TURN] !== this.turn) {
      const fresh = this.turn >= 0;
      this.turn = p[P.TURN];
      const name = P.ACTS[p[P.ACT]];
      if (fresh && name) this.next = { at: now + LATE - p[P.T] * p[P.DUR], name, dur: clamp(p[P.DUR], 0.1, 6), aim: p[P.AIM] };
    }
  }
  private flash() {
    const { g } = this;
    if (this.far > 120 || !this.human) return;
    g.vfx.burst(B.copy(this.pos).setY(this.pos.y + 1), (this.card?.level ?? 0) >= 16 ? '#cfc4ff' : '#c9fff0', { n: 14, speed: 3, size: 0.24, life: 0.5, spread: 0.5 });
  }
  /** Where they were a moment ago, between two messages. */
  step(dt: number, now: number) {
    const at = now - LATE;
    const { past } = this;
    while (past.length > 2 && past[1].t <= at) past.shift();
    const a = past[0], b = past[1] ?? a;
    if (!a) return;
    const k = b === a ? 0 : clamp((at - a.t) / Math.max(0.02, b.t - a.t), 0, 1.6);
    A.set(lerp(a.p[P.X], b.p[P.X], k), lerp(a.p[P.Y], b.p[P.Y], k), lerp(a.p[P.Z], b.p[P.Z], k));
    if (dt > 0) this.vel.lerp(B.copy(A).sub(this.pos).divideScalar(dt).clampLength(0, 90), 1 - Math.exp(-14 * dt));
    this.pos.copy(A);
    const turn = b.p[P.YAW] - a.p[P.YAW];
    this.yaw = a.p[P.YAW] + Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, k);
    this.mode = P.MODES[b.p[P.MODE]] ?? 'ground';
    this.speed = lerp(a.p[P.SPEED], b.p[P.SPEED], Math.min(1, k));
    this.vy = lerp(a.p[P.VY], b.p[P.VY], Math.min(1, k));
    this.hp = b.p[P.HP];
    if (b.p[P.FLAGS] & ~this.flags & P.SLAIN) this.fall();
    this.flags = b.p[P.FLAGS];
    this.alive = this.mode !== 'dead';
    if (this.next && now >= this.next.at) this.begin(this.next, (now - this.next.at) / this.next.dur);
    // The guard stays up as long as they hold it.
    if (this.act?.name === 'guard' && !P.ACTS[b.p[P.ACT]]) this.act = null;
  }

  /** Slain by another player: red light goes up from where they fell. */
  private fall() {
    if (this.far > 130) return;
    const { vfx } = this.g;
    vfx.beam(this.pos, '#ff3a2c', 1.5, 30, 1.6);
    vfx.ring(B.copy(this.pos).setY(this.pos.y + 0.25), '#ff6a52', 6, 0.7);
    vfx.burst(B.setY(this.pos.y + 1), '#ff7a5a', { n: 46, speed: 7, up: 5, size: 0.32, life: 1.2 });
    this.sound('die', 60);
  }

  // The body ----------------------------------------------------------------------
  dress() {
    const c = this.card;
    if (this.human || !c) return;
    const { g } = this;
    this.worn = `${c.female}${c.look}`;
    this.human = new Humanoid(lookOf(c.female, c.look), this.arms);
    this.garb = new Garb(this.human.rig);
    this.level();
    g.scene.add(this.human.group);
  }
  /** Their spirit beast, near enough to be seen, and how far up on it they are. */
  private steed: Steed | null = null;
  private perch = 0;
  private saddle = new THREE.Vector3();
  get rides() {
    return !!(this.flags & P.RIDE) && this.alive;
  }
  /** Keeps the body of their beast as it should be: there or not, and as big as it has grown. */
  private stable() {
    const { g } = this;
    const m = /^([a-z]+)(\d+)$/.exec(this.card?.beast ?? '');
    const def = m && petOf(m[1]);
    const out = !!def && this.alive && !this.gone && (this.rides || (this.far < 60 && (this.mode === 'ground' || this.mode === 'air' || this.mode === 'sit')));
    if (this.steed && (!def || !this.steed.fits(def.id, +m![2]) || this.far > 90)) {
      this.steed.dispose();
      this.steed = null;
    }
    if (def && out) {
      void bringBody(def.id, g.state.s.play);
      if (!this.steed && bodyHere(def.id)) {
        this.steed = new Steed(g, def.id, +m[2]);
        this.steed.set(this.pos.x + Math.cos(this.yaw) * 2.1, this.pos.y, this.pos.z - Math.sin(this.yaw) * 2.1, this.yaw);
      }
    }
    if (!this.steed) return null;
    this.steed.grown = +m![2];
    this.steed.garb.wear(this.card?.coat ?? '');
    if (this.steed.shown !== out) {
      this.steed.shown = out;
      if (out && !this.rides) this.steed.set(this.pos.x + Math.cos(this.yaw) * 2.1, this.pos.y, this.pos.z - Math.sin(this.yaw) * 2.1, this.yaw);
      g.vfx.burst(A.copy(this.steed.pos).setY(this.steed.pos.y + 0.8), def!.color, { n: 16, speed: 3, up: 1, size: 0.24, life: 0.6, spread: 0.5, grav: 0 });
    }
    return out ? this.steed : null;
  }
  strip() {
    this.steed?.dispose();
    this.steed = null;
    if (!this.human) return;
    this.human.group.removeFromParent();
    this.human.rig.dispose();
    this.aura?.dispose();
    this.swords.forEach((m) => {
      m.removeFromParent();
      (m.material as THREE.Material).dispose();
    });
    this.swords = [];
    this.human = this.aura = null;
    this.cues = [];
  }
  private garb: Garb | null = null;
  private worn = '';
  /** Another weapon, or a new realm and with it another light. Whoever has become somebody else altogether is dressed anew. */
  level() {
    const { human, g, card: c } = this;
    if (!human || !c) return;
    if (this.worn !== `${c.female}${c.look}`) return this.strip();
    this.garb?.wear(c.dress ?? '');
    human.setArm(this.arms);
    this.aura?.dispose();
    this.aura = new Aura(g, human, this.hue, 0.85);
    if (human.arm) g.schools.ready(human.arm);
  }

  draw(dt: number) {
    const { human, g } = this;
    if (!human) return;
    const q = human.group;
    q.visible = !this.gone;
    if (this.act) {
      this.act.t += dt / this.act.dur;
      if (this.act.name === 'guard') this.act.t %= 1;
      // Point down until there is ground.
      if (this.act.name === 'stoop') this.act.t = Math.min(this.act.t, 0.98);
      while (this.cues.length && this.act.t >= this.cues[0].t) this.cues.shift()!.f();
      if (this.act.t >= 1) this.act = this.form = null;
    }
    const fly = this.mode === 'fly', swim = this.mode === 'swim';
    human.draw(!!(this.flags & P.DRAWN) || (!!this.act && this.act.name.startsWith('slash')));
    const s = this.swim;
    s.lie = damp(s.lie, this.flags & P.LYING ? 1 : 0, 5, dt);
    s.quick = damp(s.quick, this.flags & P.QUICK ? 1 : 0, 4, dt);
    s.ph = (s.ph + dt * (0.4 + 0.3 * clamp(this.speed / 4.6)) * (1 + 1.4 * s.quick)) % 1;
    const { jolt } = human.rig;
    jolt.off();
    const steed = this.stable();
    const rides = this.rides && !!steed;
    human.animate(dt, { mode: rides ? 'ride' : this.mode === 'void' ? 'ground' : this.mode, speed: this.speed, vy: this.mode === 'void' ? 0 : this.vy, act: this.act, ground: this.under, swim: s });
    if (this.alive) jolt.put(dt, 0);
    q.position.copy(this.pos);
    q.rotation.order = 'YXZ';
    const was = q.rotation.y;
    const yaw = this.facing.to(this.yaw, 22, 22, dt);
    if (fly && dt > 0) this.bank = damp(this.bank, clamp((-Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)) / dt) * 0.32, -0.6, 0.6), 4, dt);
    else this.bank = damp(this.bank, 0, 8, dt);
    const pitch = fly ? clamp(-this.vel.y / Math.max(20, this.speed), -0.6, 0.6) * 0.75 : swim ? s.lie * clamp(Math.atan2(-this.vel.y, Math.max(0.9, Math.hypot(this.vel.x, this.vel.z))), -1.2, 1.2) : 0;
    q.rotation.set(damp(q.rotation.x, pitch, 6, dt), yaw + turnOf(human.arm ?? 'sword', this.act?.name, this.act?.t ?? 0), this.bank);
    if (swim) {
      // Turned about the middle of the body, not the feet.
      A.set(0, 0.95, 0).applyEuler(q.rotation);
      q.position.x -= A.x;
      q.position.y += 0.95 - A.y;
      q.position.z -= A.z;
    }
    if (steed) {
      if (rides) {
        steed.pos.copy(this.pos);
        [steed.yaw, steed.speed] = [yaw, this.speed];
      } else {
        if (steed.pos.distanceTo(this.pos) > 34) steed.set(this.pos.x + Math.cos(this.yaw) * 2.1, this.pos.y, this.pos.z - Math.sin(this.yaw) * 2.1, this.yaw);
        steed.go(dt, this.pos.x + Math.cos(this.yaw) * 1.9 - Math.sin(this.yaw) * 1.3, this.pos.z - Math.sin(this.yaw) * 1.9 - Math.cos(this.yaw) * 1.3, this.speed < 0.5 ? 2.2 : 0.8, 24);
      }
      steed.draw(dt, {}, rides && this.mode === 'air');
      steed.model.rig.fade(g.ui.talking ? 0 : nearLens(g, steed.pos) * 0.9);
    }
    this.perch = damp(this.perch, rides ? 1 : 0, 11, dt);
    if (rides) {
      q.rotation.x = steed!.lean * 0.55;
      this.saddle.copy(human.rig.bones.hips.position).sub(B.set(0, 0.1, 0)).applyEuler(q.rotation).negate().add(steed!.seat).sub(this.pos);
    }
    if (this.perch > 0.01) q.position.addScaledVector(this.saddle, this.perch);
    q.updateMatrixWorld(true);
    const { form } = this;
    this.aura!.update(dt, { name: this.act?.name, t: this.act?.t ?? 1, at: form?.at, held: form?.from === 'blade' || form?.from === 'hand', ride: fly && !this.gone ? this.speed : 0 });
    human.rig.fade(g.ui.talking ? 0 : nearLens(g, this.pos));
    human.rig.setOutline(this.far < 34);
    this.lasting(dt);
  }
  /** What goes on for longer than one movement: guardian swords, heaven's lightning, the quiet lights of somebody who meditates. */
  private lasting(dt: number) {
    const { g } = this;
    const ring = !!(this.flags & P.RING) && this.alive && !this.gone;
    this.ringK = damp(this.ringK, ring ? 1 : 0, 5, dt);
    if (ring && !this.swords.length)
      for (let i = 0; i < 6; i++) {
        const m = StrokeFx.sword();
        this.swords.push(m);
        g.scene.add(m);
      }
    this.swords.forEach((m, i) => {
      m.visible = this.ringK > 0.03;
      if (!m.visible) return;
      const a = g.time * 1.9 + (i / this.swords.length) * TAU;
      m.position.set(this.pos.x + Math.cos(a) * 2.3 * this.ringK, this.pos.y + 1.95 + 0.12 * Math.sin(g.time * 4 + i * 2.4), this.pos.z + Math.sin(a) * 2.3 * this.ringK);
      m.rotation.set(Math.PI, -a, 0);
      m.scale.set(1.9, 1.6, 1.9).multiplyScalar(this.ringK);
      g.vfx.stroke.shine(m, this.realm.color, this.ringK, 0.12);
    });
    if (this.mode === 'sit' && rnd.chance(dt * 9)) {
      const [a, r] = [rnd.range(0, TAU), rnd.range(1.2, 2.6)];
      g.vfx.mote(this.pos.x + Math.cos(a) * r, this.pos.y + rnd.range(0.2, 1.9), this.pos.z + Math.sin(a) * r, this.realm.color, 0.16, 1.3, 0.4);
    }
    if (this.flags & P.WRATH && this.alive && !this.gone && rnd.chance(dt * 16)) g.realm.blood.ember(this.pos);
    if (!(this.flags & P.STORM)) return;
    // Heaven has its eye on them.
    this.bolt -= dt;
    if (this.bolt > 0) return;
    this.bolt = rnd.range(0.5, 1.3);
    const [a, r] = [rnd.range(0, TAU), rnd.range(1.5, 7)];
    const at = new THREE.Vector3(this.pos.x + Math.cos(a) * r, 0, this.pos.z + Math.sin(a) * r);
    at.y = g.world.ground(at.x, at.z, this.pos.y + 3);
    g.vfx.bolt(A.set(at.x + rnd.range(-14, 14), at.y + 75, at.z + rnd.range(-14, 14)), at, '#b9a4ff', 1.1, 0.38);
    g.vfx.ring(A.copy(at).setY(at.y + 0.2), '#d8ccff', 5, 0.45);
    if (this.far < 70) {
      g.audio.play('thunder');
      g.sky.flash = Math.max(g.sky.flash, 0.22);
    }
  }

  // What they do ---------------------------------------------------------------------
  private begin(n: NonNullable<Fellow['next']>, t: number) {
    this.next = null;
    this.act = { name: n.name, t: clamp(t, 0, 0.9), dur: n.dur };
    this.cues = [];
    this.form = null;
    this.aim = n.aim;
    if (!this.human || this.far > 110) return;
    const { schools } = this.g;
    const arm = this.human.arm ?? 'sword';
    this.aura!.shine(this.hue);
    const blow: Blow | undefined = CHAINS[arm].find((c) => c.act === n.name);
    // The movement a body comes down with after a stoop is also that of an art, only quicker.
    const no = artsOf(arm).findIndex((k) => FORMS[k.id].act === n.name && Math.abs(FORMS[k.id].dur - n.dur) < 0.05);
    if (blow) {
      this.cues = blow.hits.map((at, i) => ({ t: at, f: () => (blow.way === 'shot' ? schools.loose(this, blow, i) : schools.cut(this, blow, i)) }));
      if (blow.way !== 'shot' && this.far < 18) schools.swish(this, blow);
    } else if (no >= 0) {
      const { id } = artsOf(arm)[no];
      this.form = FORMS[id];
      this.aura!.shine(ART_GLOW[id] ?? this.hue);
      if (no < 6 && arm !== 'sword') this.own(id);
      else this.show(id, n.aim);
    }
    else if (n.name === 'plant') {
      // Down out of the air, point first.
      const { stroke } = this.g.vfx;
      this.sound('slam');
      stroke.crater(this.floor(A), 3.8, this.realm.color, 1.8);
      stroke.gust(A, 1.3, '#d9d2bd', 18);
      this.g.vfx.ring(A.setY(A.y + 0.15), this.realm.color, 5, 0.45);
    }
    else if (n.name === 'parry') this.cues = [{ t: 0, f: () => {
      A.set(this.pos.x + Math.sin(this.yaw) * 0.6, this.pos.y + 1.25, this.pos.z + Math.cos(this.yaw) * 0.6);
      this.g.vfx.stroke.star(A, 1.1, '#ffe6ac', 0.12);
      this.g.vfx.sparks(A, B.set(rnd.range(-1, 1), 0.7, rnd.range(-1, 1)), '#ffcf70', { n: 20, speed: 18, cone: 0.6, size: 0.026, life: 0.4 });
      this.sound('parry', 26);
    } }];
  }
  private sound(id: string, within = 40) {
    if (this.far < within) this.g.audio.play(id);
  }
  private floor(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6));
  }
  /** An art that belongs to their weapon. */
  private own(id: string) {
    const { g } = this;
    const { stroke } = g.vfx;
    const { from, at } = FORMS[id];
    const wait = Math.max(0.1, (at - this.act!.t) * this.act!.dur);
    const { base, tip, weapon, rig } = this.human!;
    if (wait > 0.2) stroke.gather(this.hue, from === 'heart' ? 2.4 : 1.7, wait, (p) =>
      from === 'heart' ? p.copy(this.pos).setY(this.pos.y + 1.2) : from === 'blade' ? weapon.localToWorld(p.set(0, lerp(base.position.y, tip.position.y, 0.65), 0)) : from === 'hand' ? weapon.localToWorld(p.set(0, 0, 0)) : rig.bones.handL.localToWorld(p.set(0, -0.08, 0)));
    this.sound('gather', 24);
    this.cues = g.schools.art(this, id);
  }
  /** One of the arts, as those who stand by see it: all of its light, and none of its harm. */
  private show(id: string, aim: number) {
    const { g, human } = this;
    const { stroke } = g.vfx;
    const { fx } = g.arts;
    const form = FORMS[id];
    const c = ART_GLOW[id] ?? this.hue;
    const { cues } = this;
    const dur = this.act!.dur;
    const dir = () => B.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const spot = (far: number) => {
      const d = aim > 0 ? aim : far;
      const at = this.pos.clone().addScaledVector(dir(), d);
      at.y = g.world.ground(at.x, at.z, this.pos.y + 3);
      return at;
    };
    const hand = (p: THREE.Vector3) => (form.from === 'blade' ? human!.weapon.localToWorld(p.set(0, 0.78, 0)) : p.copy(this.pos).setY(this.pos.y + 1.2));
    stroke.gather(c, 1.7, Math.max(0.1, (form.at - this.act!.t) * dur), (p) => hand(p));
    this.sound('gather', 24);
    const down = this.mode === 'ground';
    if (id === 'crescent') cues.push({ t: form.at, f: () => {
      this.sound('qi');
      const d = dir().clone();
      if (down) stroke.scar(this.floor(A).addScaledVector(d, 1.2), this.yaw, 17, 0.8, c, 0.6);
      g.vfx.shot('crescent', { pos: this.pos.clone().setY(this.pos.y + 1.15).addScaledVector(d, 1.2), dir: d, speed: 27, life: 0.85, color: c, size: 3.7, roll: -0.42, step: (s) => {
        s.mesh.scale.setScalar(3.7 * (0.55 + 0.45 * smooth(0.85, 0.7, s.life)));
        return false;
      } });
    } });
    else if (id === 'rain') {
      const at = spot(7);
      cues.push({ t: 0.22, f: () => {
        this.sound('rain');
        let n = 0;
        stroke.rain(at, 5, 20, c, (form.at - 0.22) * dur, (p) => {
          if (n++ % 5 === 2) stroke.crater(p, 1.7, c, 1.1);
          g.vfx.burst(p, c, { n: 5, speed: 6, up: 3, size: 0.22, life: 0.4 });
        });
      } });
    } else if (id === 'lotus') cues.push({ t: form.at, f: () => {
      const at = spot(7);
      this.sound('freeze');
      fx.lotus(at, 5.4, 1.65, () => {
        this.sound('shatter');
        fx.shards(A.copy(at).setY(at.y + 1.6), 8, ICE, 0.42, 1.1, 3);
        g.vfx.ring(A.setY(at.y + 0.3), ICE, 10, 0.6);
      });
    } });
    else if (id === 'array') cues.push({ t: 0, f: () => stroke.sigil(this.floor(A).setY(A.y + 0.12).clone(), 2.9, c, dur + 0.5) }, { t: form.at, f: () => {
      this.sound('array');
      g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.8), c, 4.5, 0.5);
    } });
    else if (id === 'palm') cues.push({ t: 0, f: () => {
      const at = spot(9), yaw = this.yaw;
      this.sound('dharma');
      stroke.palm(at, yaw, 6.4, '#ffbf45', form.at * dur, () => {
        this.sound('palm', 60);
        stroke.crater(at, 10.5, '#ffb03a', 3.2, yaw);
        stroke.gust(at, 3.2, '#d8c8a0', 40);
        g.vfx.ring(A.copy(at).setY(at.y + 0.4), '#ffd98a', 17, 0.8);
        if (at.distanceTo(g.player.pos) < 24) g.shake = Math.max(g.shake, 0.5);
      });
    } });
    else if (id === 'thunder') cues.push({ t: form.at, f: () => {
      const at = spot(8);
      for (let i = 0; i < 9; i++) g.later(0.24 + i * 0.16, () => {
        B.set(at.x + rnd.range(-5, 5), 0, at.z + rnd.range(-5, 5));
        B.y = g.world.ground(B.x, B.z, at.y + 3);
        g.vfx.bolt(A.set(B.x + rnd.range(-9, 9), B.y + 55, B.z + rnd.range(-9, 9)), B, '#a8d4ff', 0.9, 0.34);
        g.vfx.ring(A.copy(B).setY(B.y + 0.25), '#c4e0ff', 4.6, 0.4);
        if (i % 2) this.sound('thunder');
      });
    } });
    else if (id === 'sever') cues.push({ t: form.at, f: () => {
      const at = spot(9);
      at.y += 1.5;
      this.sound('sever');
      const roll = 0.42;
      fx.rift(at, A.set(Math.cos(this.yaw) * Math.cos(roll), Math.sin(roll), -Math.sin(this.yaw) * Math.cos(roll)), 19, 1.75, VIOLET, 0.36);
      g.later(1.32, () => {
        this.sound('palm');
        fx.shards(at, 11, VIOLET, 0.7, 1);
        g.vfx.ring(A.copy(at).setY(at.y - 1), VIOLET, 15, 0.7);
      });
    } });
    else if (id === 'dharma') cues.push({ t: form.at, f: () => {
      this.sound('dharma');
      g.vfx.beam(this.pos, GOLD, 4, 60, 1.6);
      for (let i = 0; i < 3; i++) g.later(i * 0.16, () => g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.3), GOLD, 8 + i * 4, 0.8));
    } });
    else if (id === 'domain') cues.push({ t: form.at, f: () => {
      this.sound('domain');
      if (down) stroke.crater(this.floor(A), 6.5, c, 2.2);
      g.vfx.ring(this.floor(A).setY(A.y + 0.3), c, 13, 0.7);
    } });
    else if (id === 'heaven') cues.push({ t: 0, f: () => {
      const from = this.pos.clone(), yaw = this.yaw, d = dir().clone();
      this.sound('heaven', 90);
      stroke.sigil(from.clone().setY(from.y + 0.15), 4.6, c, form.at * dur + 0.3);
      fx.rift(from.clone().addScaledVector(d, 150).setY(from.y + 105), A.set(-d.z * 0.25, 1, d.x * 0.25), 190, 3.2, GOLD, 0.2);
      fx.heaven(from, yaw, 46, () => {
        this.sound('palm', 120);
        const mid = from.clone().addScaledVector(d, 25);
        mid.y = Math.max(from.y, g.world.ground(mid.x, mid.z, from.y + 6)) + 0.9;
        fx.rift(mid, d.clone(), 48, 1.5, GOLD, 0.13);
        if (mid.distanceTo(g.player.pos) < 70) g.shake = Math.max(g.shake, 0.6);
      });
    } });
    cues.sort((a, b) => a.t - b.t);
  }
  /** A greeting, seen by whoever stands near. */
  sign(k: string) {
    if (k === 'cheer') this.act = { name: 'raise', t: 0, dur: 1.4 };
    else this.act = { name: k === 'wave' ? 'wave' : 'bow', t: 0, dur: k === 'wave' ? 2.2 : 2.4 };
    this.cues = [];
  }
}

/** All others who can be seen from here. */
export class Fellows {
  map = new Map<number, Fellow>();
  private due = 0;
  private great: Fellow | null = null;
  private greatK = [0, 0];
  private heart = new THREE.Vector3();
  private blades: Blade[] = [];

  constructor(private g: Game) {}
  get list() {
    return [...this.map.values()];
  }
  /** Those a beast could go for. */
  get prey(): Actor[] {
    return this.list.filter((f) => f.alive && !f.away && !f.gone);
  }
  hear(m: { l: number[][]; out: number[] }) {
    const now = performance.now() / 1000;
    for (const [id, ...p] of m.l) {
      let f = this.map.get(id);
      if (!f) this.map.set(id, (f = new Fellow(this.g, id)));
      f.hear(p, now);
    }
    for (const id of m.out) this.left(id);
  }
  card(c: Card) {
    const f = this.map.get(c.id);
    if (!f?.human) return;
    f.level();
  }
  left(id: number) {
    const f = this.map.get(id);
    if (!f) return;
    f.strip();
    f.tag?.remove();
    this.map.delete(id);
    if (this.great === f) this.grand(null);
  }
  clear() {
    for (const id of [...this.map.keys()]) this.left(id);
  }
  sign(id: number, k: string) {
    this.map.get(id)?.sign(k);
  }
  /** Whoever stands within arm's reach. */
  near(p: THREE.Vector3, r = 3.4) {
    let best: Fellow | null = null;
    for (const f of this.map.values()) {
      const d = f.pos.distanceTo(p);
      if (d < r && f.human && f.alive && !f.gone) [best, r] = [f, d];
    }
    return best;
  }
  /** Somebody who lies there and cannot get up alone. */
  fallen(p: THREE.Vector3) {
    return this.list.find((f) => !f.alive && !(f.flags & P.SLAIN) && f.human && f.pos.distanceTo(p) < 3.2) ?? null;
  }
  update(dt: number) {
    const now = performance.now() / 1000;
    const { g } = this;
    const me = g.player.pos;
    for (const f of this.map.values()) {
      f.step(dt, now);
      f.far = f.pos.distanceTo(me);
    }
    this.due -= dt;
    const seen = [...this.map.values()].filter((f) => f.far < REACH && f.card).sort((a, b) => a.far - b.far).slice(0, CROWD[g.quality] ?? 11);
    for (const f of this.map.values()) if (f.human && !seen.includes(f)) f.strip();
    // One body at a time is put together, so that a crowd coming near never holds up the picture.
    if (this.due <= 0) {
      const f = seen.find((q) => !q.human);
      if (f) {
        f.dress();
        this.due = 0.12;
      }
    }
    for (const f of seen) f.draw(dt);
    this.giants(dt, seen);
    this.room(dt);
    this.names();
  }
  private grand(f: Fellow | null) {
    guest?.dharma(null, this.heart, 0, 0);
    guest?.domain(this.heart, 17, [], 0, FIELD);
    this.great = f;
    this.greatK = [0, 0];
    this.blades = [];
  }
  private giants(dt: number, seen: Fellow[]) {
    const { g } = this;
    if (this.great && (!this.great.human || (!(this.great.flags & (P.DHARMA | P.DOMAIN)) && this.greatK[0] + this.greatK[1] < 0.02))) this.grand(null);
    if (!this.great) {
      const f = seen.find((q) => q.human && q.flags & (P.DHARMA | P.DOMAIN));
      if (!f) return;
      this.grand(f);
    }
    const f = this.great!;
    guest ??= new ArtFx(g.vfx);
    this.greatK[0] = damp(this.greatK[0], f.flags & P.DHARMA && f.alive ? 1 : 0, 4, dt);
    if (this.greatK[0] > 0.01) guest.dharma(f.human, f.pos, f.yaw, this.greatK[0]);
    const open = !!(f.flags & P.DOMAIN) && f.alive;
    if (open && !this.blades.length) {
      this.heart.copy(f.pos).setY(g.world.ground(f.pos.x, f.pos.z, f.pos.y + 1));
      this.blades = Array.from({ length: guest.swords }, (_, i) => {
        const a = i * 2.399963, r = 2.6 + 13.4 * Math.sqrt((i + 0.5) / guest!.swords);
        const [x, z] = [this.heart.x + Math.cos(a) * r, this.heart.z + Math.sin(a) * r];
        const pos = new THREE.Vector3(x, g.world.ground(x, z, this.heart.y + 3) + 2.3 + (i % 3) * 0.5, z);
        return { pos, dir: new THREE.Vector3(0, -1, 0), at: pos.clone(), t: 1, flying: false } as Blade;
      });
    }
    this.greatK[1] = damp(this.greatK[1], open ? 1 : 0, open ? 4.5 : 9, dt);
    if (this.greatK[1] > 0.01) guest.domain(this.heart, 17, this.blades, this.greatK[1], FIELD);
    else if (this.blades.length) {
      guest.domain(this.heart, 17, [], 0, FIELD);
      this.blades = [];
    }
  }
  /** Nobody stands inside another: whoever is on foot gives way a little. */
  private room(dt: number) {
    const { player, world, realm } = this.g;
    if (player.mode !== 'ground' || !player.alive || realm.duel) return;
    for (const f of this.map.values()) {
      if (!f.human || !f.alive || f.gone || f.far > 1.5 || Math.abs(f.pos.y - player.pos.y) > 1.4) continue;
      const [x, z] = [player.pos.x - f.pos.x, player.pos.z - f.pos.z];
      const d = Math.hypot(x, z);
      if (d > 0.72) continue;
      // From one and the same spot everybody steps their own way.
      const a = d > 0.02 ? Math.atan2(x, z) : realm.id * 2.4;
      const s = Math.min(0.72 - d, dt * 1.5);
      player.pos.x += Math.sin(a) * s;
      player.pos.z += Math.cos(a) * s;
      world.collide(player.pos, 0.45);
    }
  }
  /** Names over their heads: friends from afar, strangers from near by. */
  private names() {
    const { g } = this;
    const { realm, ui } = g;
    for (const f of this.map.values()) {
      const c = f.card;
      const close = c && (realm.me.dao?.id === f.id ? 2 : realm.mate(f.id) ? 1 : c.sect && c.sect.id === realm.me.sect?.id ? 3 : 0);
      // Whoever is out for blood is known from afar, and says so in red.
      const hunted = realm.blood.marks.has(f.id);
      const war = realm.wars.foe(f);
      const red = hunted || war || !!c?.wild || !!(f.flags & P.WRATH);
      const wide = close || red ? 140 : 46;
      const at = c && f.human && !f.gone && f.far < wide && !ui.talking ? ui.project(f.crown()) : null;
      if (!at || !c) {
        if (f.tag) f.tag.style.display = 'none';
        continue;
      }
      if (!f.tag) {
        f.tag = el('div', 'soul', '<b></b><em></em><span><i></i></span>');
        ui.hud.prepend(f.tag);
      }
      const { tag } = f;
      const note = hunted ? 'Hunted by Heaven' : c.away ? 'resting' : c.shield ? 'shielded by Heaven' : c.sin ? `Blood guilt ${c.sin}` : [titleOf(c.title ?? '')?.name, c.sect?.name].filter(Boolean).join(', ');
      const say = `${c.name}|${note}|${close}|${c.away}|${c.level}|${red}`;
      if (tag.dataset.v !== say) {
        tag.dataset.v = say;
        tag.className = `soul ${['', 'team', 'dao', 'kin'][close || 0]} ${c.away ? 'away' : ''} ${red ? 'red' : ''}`;
        tag.children[0].textContent = c.name;
        tag.children[1].textContent = note;
        tag.style.setProperty('--c', f.realm.color);
      }
      tag.style.display = '';
      tag.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-100%)`;
      tag.style.opacity = String(clamp((wide - f.far) / 8));
      const bar = f.hp < 0.995 || realm.duel?.id === f.id;
      (tag.children[2] as HTMLElement).style.display = bar ? '' : 'none';
      if (bar) (tag.children[2].firstChild as HTMLElement).style.transform = `scaleX(${clamp(f.hp).toFixed(3)})`;
    }
  }
}
