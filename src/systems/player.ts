import * as THREE from 'three';
import { bus } from '../core/state';
import { angleDelta, clamp, damp, dampAngle, Facing, fmt, lerp, rnd, smooth } from '../core/math';
import { ANSWER, artsOf, CHAINS, FORMS, RANGED, type Blow, type Form, type Source } from '../data/arts';
import { REALMS, SKILLS, STAGES, STEP, VOID } from '../data/content';
import type { Way } from '../data/paths';
import { heroOf } from '../data/heroes';
import { ARTS } from '../core/keys';
import { Garb } from '../entities/garb';
import { Humanoid, type Act } from '../entities/humanoid';
import { lookOf } from '../entities/looks';
import { turnOf } from '../entities/styles';
import type { Game } from '../game';
import type { Solid } from '../world/architecture';
import { overIsle, rockAt, turfAt } from '../world/isles';
import { HALF, ISLES, SHRINES } from '../world/layout';
import { U } from '../world/materials';
import { bathAt, spoutAt } from '../world/features';
import { airAt, lidAt } from '../world/seacourt';
import { windAt } from '../world/winds';
import { whirlOf } from '../entities/blows';
import { VIOLET } from './arts';
import * as P from '../net/pose';
import { Aura } from './aura';
import type { Enemy } from './enemies';
import type { Ward, Wielder } from './schools';
import { StrokeFx } from './strokefx';

/** Anything an enemy can attack. */
export interface Actor {
  pos: THREE.Vector3;
  radius: number;
  alive: boolean;
  /** Another player, by number. What becomes of them is settled on their own computer. */
  soul?: number;
  hurt(dmg: number, from: THREE.Vector3): void;
}

/** How far to dissolve an ally who has stepped between the lens and the player. */
export const nearLens = (g: Game, p: THREE.Vector3) => {
  // Whoever takes a picture may come as close as they like.
  if (g.photo.on) return 0;
  const c = g.cam.cam.position;
  return smooth(2.6, 1.5, Math.hypot(c.x - p.x, c.y - p.y - 1, c.z - p.z)) * 0.88;
};

/** Seconds after the guard goes up in which a blow is turned back, and how short that gets when the guard is only being waved about. */
const [WARD, HASTY] = [0.2, 0.09];
/** So many seconds after a dodge a blow still counts as slipped at the last moment. The same for everybody, however soon they can dodge again. */
const READ = 0.33;
/** From how high up a blow becomes a stoop, and how fast that comes down. */
const [HIGH, STOOP] = [2.3, 40];
interface Mark { t: number; f: () => void }
/** Taking something from the land; and whatever else is dropped at once for a step or a blow. */
const TAKING = /^(pluck|hew|knock|reach|coax|unlid)$/;
const IDLE = /^(bow|wave|pluck|hew|knock|reach|coax|unlid)$/;
/** Arts that shine in a colour of their own, whatever the realm. */
export const ART_GLOW: Record<string, string> = { lotus: '#a8e8ff', palm: '#ffcf6a', thunder: '#a8d4ff', sever: VIOLET, dharma: '#ffcf6a', domain: '#6fd6ff', heaven: '#ffbf4a' };
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const D = new THREE.Vector3();
const guard = new THREE.Matrix4();

export class Player implements Actor, Wielder {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  private facing = new Facing();
  radius = 0.4;
  alive = true;
  /** 'void' is standing or walking on nothing at all, as one can after Void Refinement. */
  mode: 'ground' | 'air' | 'glide' | 'fly' | 'void' | 'sit' | 'swim' = 'ground';
  /** Seconds of breath left under water. */
  air = 40;
  /** Metres of water over the feet, and whether the head is under. */
  wet = 0;
  sunk = false;
  /** A wind that bears whoever lets go of the ground blows here. */
  lifted = false;
  spirit = 80;
  human!: Humanoid;
  target: Enemy | null = null;
  /** The one enemy the eye stays on, if the player wants it so. */
  lock: Enemy | null = null;
  cds = SKILLS.map(() => 0);
  /** Seconds until space lets the next step through. */
  stepCd = 0;
  /** Seconds the body is nowhere at all, between leaving one place and reaching another. */
  private gone = 0;
  /** What a blow is meant for when that is out of the blade's reach. */
  private distant: Enemy | null = null;
  private ripple = 0;
  dodgeCd = 0;
  /** While it lasts, a blow that would have landed counts as read. */
  private readT = 0;
  /** Something has hold of the hero for this long yet. Only a dodge breaks free. */
  caught = 0;
  iframe = 0;
  /** Seconds since the last blow given or taken. */
  calm = 9;
  sitTime = 0;
  speed = 0;
  private act: (Act & { dur: number; e: number }) | null = null;
  /** Water gives way underfoot, except to somebody running flat out. */
  private wade = true;
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1, this.wade);
  /** Swimming: how far the body lies forward, the stroke (0 to 1), and how much of it is the quick one. */
  private lie = 0;
  private stroke = 0;
  private quick = 0;
  private float = 0;
  /** Shooting up out of the deep to mount the sword. */
  private breach = false;
  private drown = 0;
  private burn = 0;
  private bubble = 0;
  private wake2 = 0;
  private afloat = 0;
  private combo = 0;
  private comboT = 0;
  /** Which of its cuts a blow has made already. */
  private hits = 9;
  private queued = false;
  private jumps = 0;
  private sprint = 0;
  private dashV = new THREE.Vector3();
  private dashT = 0;
  private lunge = 0;
  private sure = false;
  private arrayT = 0;
  private arrayFull = 10;
  /** For each guardian sword, how much is left of its thrust. */
  private stab = new Array<number>(8).fill(0);
  private arrayHit = 0;
  private arraySwords: THREE.Mesh[] = [];
  private orbit: THREE.Mesh;
  private deadT = 0;
  private bank = 0;
  private safe = new THREE.Vector3();
  private aura!: Aura;
  /** Whom the present movement is meant for. */
  private meant: Enemy | null = null;
  /** Seconds left of what keeps this body safe or makes it stronger. */
  wards: Record<Ward, number> = { iron: 0, bell: 0, might: 0, still: 0 };
  private fireT = 0;
  /** Seconds the guard has been up, or -1; since it last came down; how long a blow is turned; and until it may go up again. */
  private wardT = -1;
  private wardOld = 9;
  private wardK = WARD;
  private wardCd = 0;
  /** For this long yet a blow answers the one just turned. */
  private answer = 0;
  private riposte = false;
  /** 0 to 1 through the turn of a second leap. */
  private whirl = 1;
  /** Coming down point first: from where, onto whom, and how long it still hangs in the air. */
  private stoopY = 0;
  private prey: Enemy | null = null;
  private hang = 0;
  /** The way the last cut went. */
  private cut = new THREE.Vector3();
  /** How many movements there have been, and how far off the last art was meant to fall: others see the same by these. */
  private turns = 0;
  private aimD = -1;

  constructor(private g: Game) {
    this.setLook(g.state.s.female, g.state.s.look);
    this.pos.set(...g.state.s.pos);
    this.pos.y = Math.max(this.pos.y, g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6));
    this.safe.copy(this.pos);
    // The page may have closed at the moment of death.
    if (g.state.s.hp <= 0) g.state.s.hp = g.state.maxHp * 0.7;
    this.spirit = g.state.maxSpirit;
    for (let i = 0; i < 8; i++) {
      const m = StrokeFx.sword();
      m.visible = false;
      this.arraySwords.push(m);
      g.scene.add(m);
    }
    this.orbit = g.vfx.orbit();
    this.orbit.visible = false;
    g.scene.add(this.orbit);
  }
  /** Colours and finery, as they were last chosen. */
  garb!: Garb;
  /** `arm`: what to hold, if it is only somebody trying on another life. */
  setLook(female: boolean, look: number, arm = this.g.state.s.arm) {
    if (this.human) {
      this.aura.dispose();
      this.g.scene.remove(this.human.group);
      this.human.rig.dispose();
    }
    this.human = new Humanoid(lookOf(female, look), arm);
    this.garb = new Garb(this.human.rig);
    this.garb.wear(this.g.state.s.dress.me ?? '');
    this.g.scene.add(this.human.group);
    this.suit();
  }
  /** Somebody seen before the path is taken, each with the weapon they know. */
  tryOn(female: boolean, look: number) {
    this.setLook(female, look, `${heroOf(female, look).arm}1`);
  }
  /** Takes up the weapon the state says is carried. */
  rearm() {
    this.human.setArm(this.g.state.s.arm);
    this.suit();
    this.combo = this.comboT = 0;
    this.hits = 9;
    if (!this.art) this.act = null;
    bus.emit('armed');
  }
  /** New hands, a new weapon, or a new realm: the light of it follows. */
  suit() {
    const { g } = this;
    this.aura?.dispose();
    this.aura = new Aura(g, this.human, g.state.hue);
    if (this.human.arm) g.schools.ready(this.human.arm);
  }

  // As the schools of fighting see whoever wields a weapon -------------------------
  readonly real = true;
  readonly far = 0;
  get hue() {
    return this.g.state.hue;
  }
  get down() {
    return this.mode === 'ground' || this.mode === 'sit' || (this.mode === 'air' && this.pos.y - this.g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6) < 0.6);
  }
  goal(range: number) {
    const m = this.meant;
    return m && !m.dead && m.pos.distanceTo(this.pos) - m.radius < range ? m : this.foe(range);
  }
  spot(far: number) {
    const m = this.meant;
    const at = m ? m.pos.clone() : this.pos.clone().add(A.set(Math.sin(this.yaw) * far, 0, Math.cos(this.yaw) * far));
    at.y = this.g.world.ground(at.x, at.z, at.y + 2);
    return at;
  }
  bless(kind: Ward | 'heal', much: number) {
    if (!this.alive) return;
    if (kind !== 'heal') {
      this.wards[kind] = Math.max(this.wards[kind], much * (kind === 'still' ? 1 : this.lasting));
      return;
    }
    const { g } = this;
    const { s, maxHp } = g.state;
    const n = Math.min(maxHp - s.hp, maxHp * much);
    if (n <= 0) return;
    s.hp += n;
    g.ui.number(A.copy(this.pos).setY(this.pos.y + 2), `+${fmt(Math.max(1, Math.round(n)))}`, 'mend');
  }
  dash(dir: THREE.Vector3, far: number, sec: number) {
    if (this.caught > 0 || far < 0.05) return;
    this.dashV.copy(dir).setY(0).normalize().multiplyScalar(far / Math.max(0.05, sec));
    this.dashT = Math.max(0.05, sec);
    this.iframe = Math.max(this.iframe, this.dashT + 0.05);
  }
  blink(to: THREE.Vector3, yaw: number) {
    const { world } = this.g;
    this.pos.set(to.x, this.aloft ? to.y + 0.2 : world.ground(to.x, to.z, to.y + 1.2), to.z);
    world.collide(this.pos, 0.45);
    this.yaw = yaw;
    this.dashT = 0;
    this.vel.set(0, 0, 0);
    this.iframe = Math.max(this.iframe, 0.3);
  }

  get canFly() {
    return this.g.state.s.realm >= 1;
  }
  /** Space opens for this one: no more need of a sword to stand on. */
  get canStep() {
    return this.g.state.s.realm >= VOID;
  }
  get aloft() {
    return this.mode === 'fly' || this.mode === 'void';
  }
  get flySpeed() {
    const { state } = this.g;
    return ([0, 25, 31, 37, 54][state.s.realm] ?? 66) * (state.gift('feet') ? 1.1 : 1);
  }
  /** How long one breath lasts, in seconds. From Nascent Soul on nobody needs one, nor does whoever carries the tide pearl. */
  get lungs() {
    return this.g.state.s.realm >= 3 || this.g.state.s.deeds.includes('tide') ? Infinity : 40 + this.g.state.s.realm * 20;
  }
  get busy() {
    return !!this.act && this.act.name !== 'hurt';
  }
  private do(name: Act['name'], dur: number, marks: Mark[] = []) {
    this.dismount();
    this.release();
    this.turns = (this.turns + 1) % 1000;
    this.act = { name, t: 0, dur, e: 0 };
    this.marks = marks.sort((a, b) => a.t - b.t);
    this.art = null;
  }
  /** On the back of the spirit beast. Whatever else the body is asked to do, it does on its own feet. */
  riding = false;
  /** How far up on it the body is, and where its back was. */
  private perch = 0;
  private saddle = new THREE.Vector3();
  mount() {
    if (this.riding) return;
    this.lower();
    this.sit(false);
    [this.riding, this.act, this.errand] = [true, null, null];
    this.human.draw(false);
    this.g.audio.play('jump');
  }
  dismount() {
    if (!this.riding) return;
    this.riding = false;
    this.speed = Math.min(this.speed, 7);
  }
  /** Something to take, a few steps off. */
  private errand: { at: THREE.Vector3; near: number; left: number; go: () => void } | null = null;
  get toiling() {
    return !!this.errand || (!!this.act && TAKING.test(this.act.name));
  }
  /**
   * Walks up to something and takes it: `f` happens when the hand closes, `at` of the way through. On foot the whole body does it; from the air
   * or the water it comes by qi. A step to anywhere else calls it off, unless the hand has closed already.
   */
  toil(name: Act['name'], to: THREE.Vector3, near: number, dur: number, at: number, f: () => void, begin?: () => void) {
    if (this.mode === 'swim') this.do('cast', 0.55, [{ t: 0.5, f }]);
    if (this.mode === 'swim') return begin?.();
    if (this.mode !== 'ground') return f();
    this.human.draw(false);
    this.errand = {
      at: to.clone(), near, left: 1.1, go: () => {
        // Unlike an art that was paid for, this is lost when it is broken off early.
        this.do(name, dur, [{ t: at, f: () => this.act === mine && mine!.t >= at && f() }]);
        const mine = this.act;
        begin?.();
      },
    };
  }
  /** Where the right hand is. */
  hand(p: THREE.Vector3) {
    return this.human.rig.bones.handR.localToWorld(p.set(0, -0.08, 0));
  }
  /** What the present movement will do, and when. */
  private marks: Mark[] = [];
  private art: Form | null = null;
  /** Whatever was paid for and not yet let go goes now: stepping aside or being struck does not lose it. */
  private release() {
    const all = this.marks;
    this.marks = [];
    if (this.alive) for (const m of all) m.f();
  }
  private glow = '#ffffff';
  /** Where the qi of an art comes together. */
  private source(from: Source, p: THREE.Vector3) {
    const { human } = this;
    if (from === 'heart') return p.copy(this.pos).setY(this.pos.y + 1.2);
    if (from === 'blade') return human.weapon.localToWorld(p.set(0, lerp(human.base.position.y, human.tip.position.y, 0.65), 0));
    if (from === 'hand') return human.weapon.localToWorld(p.set(0, human.arm === 'sword' ? 0.1 : 0, 0));
    return human.rig.bones.handL.localToWorld(p.set(0, -0.08, 0));
  }
  /** The mark a cut leaves on whoever it went through. `roll` is how the blade was held. */
  private gash(e: Enemy, roll: number, dir = 1) {
    const { yaw } = this;
    e.center(C);
    B.set(Math.cos(yaw) * Math.cos(roll) * dir, Math.sin(roll), -Math.sin(yaw) * Math.cos(roll) * dir);
    this.cut.copy(B);
    this.g.vfx.stroke.gash(C, B, 0.8 + e.radius * 0.85, this.hue);
  }

  /**
   * Out of the world here and back into it there. It goes where the eye goes, or where the keys point; an enemy in the middle of the
   * view is stepped up to. What ends on the ground stands on the ground, and what ends in the air stands on the air.
   */
  step() {
    const { g } = this;
    if (!this.alive || this.stepCd > 0) return;
    if (g.tribulation.active) {
      bus.emit('toast', 'The storm holds you to the ground', 'warn');
      return;
    }
    if (this.mode === 'sit') this.sit(false);
    const { world, input, cam } = g;
    const from = this.pos.clone();
    const keys = Math.hypot(input.mx, input.my);
    const side = keys > 0.3 && (Math.abs(input.mx) > 0.4 || input.my < -0.3);
    const [sx, sz] = side
      ? [(Math.sin(cam.yaw) * input.my - Math.cos(cam.yaw) * input.mx) / keys, (Math.cos(cam.yaw) * input.my + Math.sin(cam.yaw) * input.mx) / keys]
      : [Math.sin(cam.yaw), Math.cos(cam.yaw)];
    const look = side ? 0 : -Math.sin(cam.pitch - 0.2);
    // Looking level is meant level, not a hair up or down.
    const climb = Math.abs(look) < 0.13 ? 0 : look;
    const flat = Math.sqrt(1 - climb * climb);
    const reach = STEP[g.state.s.realm];
    let foe: Enemy | null = null;
    let best = 0.19;
    if (!side) for (const e of g.enemies.all) {
      if (e.dead) continue;
      e.center(A).sub(cam.focus);
      const d = A.length();
      if (d > reach + 12 || e.pos.distanceTo(from) < e.radius + 4) continue;
      const off = Math.hypot(angleDelta(cam.yaw, Math.atan2(A.x, A.z)), Math.asin(clamp(A.y / d, -1, 1)) + (cam.pitch - 0.12) * 0.8) + (e.st === 'idle' ? 0.05 : 0);
      if (off < best) [best, foe] = [off, e];
    }
    const onGround = this.mode === 'ground';
    let stand = false;
    if (foe) {
      A.set(from.x - foe.pos.x, 0, from.z - foe.pos.z);
      if (A.lengthSq() < 0.01) A.set(-sx, 0, -sz);
      A.normalize().multiplyScalar(foe.radius + 1.7);
      this.pos.copy(foe.pos).add(A);
      if (foe.def.flying) this.pos.y = foe.pos.y - 0.3;
    } else for (let n = 14; n > 0; n--) {
      const d = (reach * n) / 14;
      const x = from.x + sx * flat * d;
      const z = from.z + sz * flat * d;
      let y = from.y + climb * d;
      const land = world.hf.at(x, z);
      // Hills are stepped over. A mountain has to be looked at first.
      if (land - y > (climb ? 5 + d * 0.3 : d * 0.7) || Math.hypot(x, z) > HALF + 420) continue;
      y = clamp(Math.max(y, land), 10, 1150);
      const isle = ISLES.find((q) => inRock(q, x, y + 0.9, z));
      if (isle) {
        if (!overIsle(isle, x, z) || turfAt(isle, x, z) - y > d * 0.5 + 6) continue;
        y = turfAt(isle, x, z);
      }
      this.pos.set(x, y, z);
      if (climb === 0 && onGround) {
        // On foot it follows the land, down into a valley as well.
        const h = world.ground(x, z, y + 2);
        if (y - h < 6 + d * 0.3) [this.pos.y, stand] = [h, true];
      }
      break;
    }
    const pool = world.waterAt(this.pos.x, this.pos.z, this.pos.y);
    if (pool && this.pos.y < pool.level + 0.4) [this.pos.y, stand] = [pool.level + 0.4, false];
    world.collide(this.pos, 0.45);
    const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 1.5, true);
    if (this.pos.y < h) this.pos.y = h;
    if (!pool && (stand || this.pos.y - h < 1.3)) {
      this.pos.y = h;
      this.mode = 'ground';
      if (world.water === null && !world.onLava) this.safe.copy(this.pos);
    } else this.mode = 'void';
    this.jumps = 0;
    this.sunk = this.breach = false;
    this.wet = 0;
    this.act = null;
    this.dashT = this.lunge = 0;
    this.yaw = foe ? Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z) : Math.atan2(sx, sz);
    this.vel.set(sx * 5, 0, sz * 5);
    this.stepCd = 0.5;
    this.iframe = Math.max(this.iframe, 0.4);
    this.gone = 0.07;
    this.cross(from);
    if (g.state.s.realm >= 8) g.later(0.1, () => g.arts.wake(this.pos));
    bus.emit('step');
  }
  /** What is seen of a body that leaves one place and is in another. */
  private cross(from: THREE.Vector3, small = false) {
    const { g } = this;
    const { arts } = g;
    arts.fx.image(this.human, VIOLET, small ? 0.38 : 0.62);
    if (!small) {
      arts.door(from, g.cam.yaw);
      arts.door(this.pos, g.cam.yaw, 3.2);
      arts.fx.streak(A.copy(from).setY(from.y + 1), B.copy(this.pos).setY(this.pos.y + 1), VIOLET, 0.8, 0.4);
      g.cam.punch = 1;
      g.vfx.warp(B, 5, 0.6, 0.5);
      g.vfx.burst(B, '#d8d0ff', { n: 20, speed: 6, size: 0.2, life: 0.5, spread: 0.6, grav: 0 });
    }
    g.audio.play(small ? 'blink' : 'step');
  }

  toggleFly() {
    const { g } = this;
    if ((g.tower.on || g.ring.on) && this.mode !== 'fly') {
      bus.emit('toast', g.ring.on ? 'Whoever flies has lost. That is the oldest rule of the ring' : 'The bells let nobody leave the ground here', 'warn');
      return;
    }
    if (this.canStep && this.mode !== 'fly') return this.step();
    if (this.mode === 'fly') {
      this.mode = 'air';
      this.jumps = 1;
      return;
    }
    if (!this.canFly) {
      bus.emit('toast', 'Flight opens at Foundation Establishment', 'warn');
      g.audio.play('deny');
      return;
    }
    if (g.tribulation.active) {
      bus.emit('toast', 'The storm holds you to the ground', 'warn');
      return;
    }
    if (this.spirit < 8) {
      bus.emit('toast', 'Not enough spirit to fly', 'warn');
      return;
    }
    if (this.mode === 'swim' && this.sunk) {
      // First out of the water, like an arrow.
      this.breach = true;
      this.vel.y = Math.max(this.vel.y, 6);
      g.audio.play('fly');
      return;
    }
    if (this.mode === 'swim') this.splash(7);
    this.mode = 'fly';
    this.act = null;
    this.vel.y = Math.max(this.vel.y, 9);
    g.audio.play('fly');
    g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.1), '#a8ecff', 5, 0.6);
    g.vfx.burst(this.pos, '#a8ecff', { n: 22, speed: 6, up: 2, size: 0.28 });
  }
  /** A blade is out, or something is being called down: no animal stays for that. */
  get loud() {
    return this.calm < 0.5 || /slash|cast|raise|palm/.test(this.act?.name ?? '');
  }
  sit(on: boolean) {
    if (on === (this.mode === 'sit')) return;
    if (on) {
      if (this.mode !== 'ground' || this.wet > (bathAt(this.pos) ? 1.2 : 0.7) || !this.alive) return;
      if (this.g.enemies.threat(this.pos, 16)) {
        bus.emit('toast', 'Enemies are too close to meditate', 'warn');
        this.g.audio.play('deny');
        return;
      }
      if (this.g.tribulation.active) return;
      this.mode = 'sit';
      this.sitTime = 0;
      this.act = null;
      this.vel.set(0, 0, 0);
      this.human.draw(false);
    } else this.mode = 'ground';
    bus.emit('sit', on);
  }

  /** `duel`: a blow of the other in a duel, which costs strength there and no life. */
  hurt(dmg: number, from: THREE.Vector3, duel = false) {
    const { g } = this;
    if (!this.alive) return;
    if (this.iframe > 0) {
      if (this.readT > 0 && g.slow <= 0) {
        // The blow would have landed: reward the read.
        g.slow = 0.55;
        this.sure = true;
        this.spirit = Math.min(g.state.maxSpirit, this.spirit + 16);
        g.audio.play('perfect');
        g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 1), '#c9fff0', 3.4, 0.5);
        g.ui.number(A.copy(this.pos).setY(this.pos.y + 2.2), 'Flowing Step', 'step');
      }
      return;
    }
    const guarded = this.guarding;
    if (guarded) {
      dmg = this.meet(dmg, from);
      if (!dmg) return;
    }
    if (g.partners.shielded) dmg *= 0.7;
    if (g.state.blessed('blacktortoise')) dmg *= 0.9;
    if (g.state.hero.id === 'tiger') dmg *= 0.9;
    if (this.wards.iron > 0) dmg *= 0.6;
    if (this.wards.still > 0) dmg *= 0.7;
    if (this.wards.bell > 0) {
      // The bell sounds, and little of it comes through.
      dmg *= 0.3;
      g.audio.play('bell');
      A.copy(from).sub(this.pos).setY(0).normalize();
      g.vfx.ring(B.copy(this.pos).addScaledVector(A, 1.1).setY(this.pos.y + 1.2), '#ffd98a', 1.5, 0.35, 0, A);
    }
    const s = g.state.s;
    if (duel) g.realm.duel?.lose(dmg / g.state.maxHp);
    else s.hp -= dmg;
    this.calm = 0;
    this.iframe = 0.25;
    const { fx, jolt } = this.human.rig;
    fx.uFlashC.value.set('#ff5a3c');
    fx.uFlash.value = guarded ? 0.35 : 0.9;
    A.copy(this.pos).sub(from);
    jolt.hit(A.x, A.z, this.yaw, guarded ? 0.3 : clamp(0.36 + (dmg / g.state.maxHp) * 1.6, 0.36, 0.75));
    if (!guarded) g.audio.play('hurt');
    g.shake = Math.max(g.shake, guarded ? 0.16 : 0.32);
    g.ui.number(A.copy(this.pos).setY(this.pos.y + 1.9), duel ? `${Math.max(1, Math.round((dmg / g.state.maxHp) * 100))}%` : dmg < 9999 ? String(Math.ceil(dmg)) : fmt(dmg), 'hurt');
    g.ui.hurt();
    if (this.mode === 'sit') this.sit(false);
    // Nobody is shaken out of an art.
    if (!guarded && dmg > g.state.maxHp * 0.16 && this.mode !== 'fly' && !this.art && this.act?.name !== 'stoop') {
      this.do('hurt', 0.3);
      B.copy(this.pos).sub(from).setY(0).normalize();
      this.dashV.copy(B).multiplyScalar(6);
      this.dashT = 0.16;
    }
    if (s.hp <= 0) this.die();
  }
  get guarding() {
    return this.wardT >= 0;
  }
  /** Another player has turned the blow: off balance for a moment. */
  stagger(from: THREE.Vector3) {
    if (!this.alive) return;
    this.lower();
    this.do('hurt', 0.7);
    this.dashV.copy(this.pos).sub(from).setY(0).normalize().multiplyScalar(6);
    this.dashT = 0.16;
    this.g.ui.number(A.copy(this.pos).setY(this.pos.y + 2.2), 'Turned away', 'hurt');
  }
  /** A greeting. Walking on ends it. */
  salute(k: string) {
    if (!this.alive || this.mode !== 'ground' || this.act) return;
    if (k === 'cheer') this.do('raise', 1.4);
    else this.do(k === 'wave' ? 'wave' : 'bow', k === 'wave' ? 2.2 : 2.4);
    this.hits = 9;
  }
  /** What the others are told about this body, in the order of net/pose.ts. */
  pose() {
    const { g, act, pos, human } = this;
    const duel = g.realm.duel;
    const flags = (human.drawn ? P.DRAWN : 0) | (g.tribulation.active ? P.STORM : 0) | (g.arts.giant ? P.DHARMA : 0) | (g.arts.slowing ? P.DOMAIN : 0) | (this.arrayT > 0 ? P.RING : 0)
      | (g.realm.blood.intent ? P.WRATH : 0) | (this.riding ? P.RIDE : 0) | (this.slain ? P.SLAIN : 0) | (this.gone > 0 ? P.GONE : 0) | (this.lie > 0.5 ? P.LYING : 0) | (this.quick > 0.5 ? P.QUICK : 0);
    return [
      pos.x, pos.y, pos.z, this.yaw % (Math.PI * 2), P.MODES.indexOf(this.alive ? this.mode : 'dead'), this.speed, this.vel.y, clamp(duel ? duel.hp : g.state.s.hp / g.state.maxHp),
      act ? Math.max(0, P.ACTS.indexOf(act.name)) : 0, this.turns, act?.t ?? 0, act?.dur ?? 0, this.aimD, flags,
    ].map(P.short);
  }
  /** Lets the blade sink again. */
  private lower() {
    this.wardT = -1;
    this.wardOld = 0;
    if (this.act?.name === 'guard') this.act = null;
  }
  /** A blow meets the blade. It is thrown back if the guard went up just before it, and mostly caught if not. Gives what still gets through. */
  private meet(dmg: number, from: THREE.Vector3) {
    const { g } = this;
    D.copy(from).sub(this.pos).setY(0);
    if (D.lengthSq() < 0.01) D.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    D.normalize();
    const at = A.copy(this.pos).addScaledVector(D, 0.6).setY(this.pos.y + 1.25).clone();
    this.calm = 0;
    if (this.wardT <= this.wardK) {
      this.yaw = Math.atan2(D.x, D.z);
      this.lower();
      this.do('parry', 0.4);
      this.iframe = 0.4;
      this.answer = 1.1;
      // Whoever turns one blow well may turn the next as well.
      this.wardOld = 9;
      this.sure = true;
      this.spirit = Math.min(g.state.maxSpirit, this.spirit + 14);
      g.hitstop = Math.max(g.hitstop, 0.11);
      g.slow = Math.max(g.slow, 0.45);
      g.shake = Math.max(g.shake, 0.3);
      g.cam.kick = Math.max(g.cam.kick, 0.7);
      g.audio.play('parry');
      // A glint and flying steel, and nothing that hides the two of them. Time runs slowly now, so this is longer than it looks.
      g.vfx.stroke.star(at, 1.15, '#ffe6ac', 0.055);
      g.vfx.warp(at, 2, 0.35, 0.12);
      g.vfx.sparks(at, B.set(-D.z * 0.75 + D.x * 0.15, 0.7, D.x * 0.75 + D.z * 0.15), '#ffcf70', { n: 38, speed: 24, cone: 0.55, size: 0.03, life: 0.42 });
      g.vfx.sparks(at, B.set(D.z * 0.6, -0.1, -D.x * 0.6), '#fff0c8', { n: 12, speed: 15, cone: 0.5, size: 0.022, life: 0.3 });
      if (this.mode === 'ground') g.vfx.stroke.gust(C.copy(this.pos), 0.7, '#d9d2bd', 14);
      g.ui.number(B.copy(this.pos).setY(this.pos.y + 2.2), 'Blow turned', 'step');
      const e = g.enemies.all.find((q) => q.pos === from);
      if (e) e.turn();
      else {
        // What was thrown goes back to where it came from.
        const t = g.enemies.pick(this.pos, this.yaw, 44);
        if (t && Math.abs(angleDelta(this.yaw, Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z))) < 0.7) this.give(at, t);
      }
      return 0;
    }
    this.spirit -= 7 + (dmg / g.state.maxHp) * 90;
    if (this.spirit < 0) {
      this.spirit = 0;
      this.lower();
      this.wardCd = 1.2;
      this.do('hurt', 0.5);
      this.dashV.copy(D).multiplyScalar(-6);
      this.dashT = 0.16;
      g.audio.play('break');
      g.ui.number(B.copy(this.pos).setY(this.pos.y + 2.2), 'Guard broken', 'hurt');
      return dmg * 0.6;
    }
    this.dashV.copy(D).multiplyScalar(-4);
    this.dashT = 0.09;
    g.hitstop = Math.max(g.hitstop, 0.035);
    g.audio.play('block');
    g.vfx.stroke.star(at, 0.9, '#ffe6ac', 0.16);
    g.vfx.sparks(at, B.set(D.x * -0.3, 0.8, D.z * -0.3), '#ffd98a', { n: 10, speed: 9, cone: 0.8, life: 0.34 });
    return dmg * 0.2;
  }
  /** Sends something that was thrown at the hero back to whoever threw it. */
  private give(from: THREE.Vector3, t: Enemy) {
    const { g } = this;
    const dir = t.center(new THREE.Vector3()).sub(from).normalize();
    g.vfx.shot('orb', {
      pos: from.clone().addScaledVector(dir, 0.5), dir, speed: 30, life: 2, color: '#ffd98a', size: 1.2,
      step: (s, dt) => {
        if (!t.dead) s.dir.lerp(C.copy(t.center(B)).sub(s.pos).normalize(), 1 - Math.exp(-10 * dt)).normalize();
        const e = g.enemies.touch(s.pos, 0.6);
        if (!e) return false;
        this.strike(e, 1.6, true, s.dir);
        return true;
      },
    });
  }
  /** Out of the air, point first. */
  private stoop() {
    const { g } = this;
    this.do('stoop', 0.42);
    this.hits = 9;
    this.queued = false;
    this.whirl = 1;
    this.stoopY = this.pos.y;
    this.hang = 0.15;
    this.prey = this.aimAt(13);
    this.vel.set(this.vel.x * 0.3, 2.4, this.vel.z * 0.3);
    this.iframe = Math.max(this.iframe, 0.2);
    this.calm = 0;
    this.mode = 'air';
    this.glow = this.hue;
    this.aura.shine(this.glow);
    this.human.draw(true);
    g.audio.play('heavy');
  }
  /** And into the ground. The higher it began, the harder it lands. */
  private crash() {
    const { g } = this;
    const fell = clamp((this.stoopY - this.pos.y) / 13);
    const col = this.glow;
    this.do('plant', 0.86);
    // The blade is in the earth already: only the getting up is left.
    this.act!.e = 0.43;
    this.vel.set(0, 0, 0);
    this.prey = null;
    const r = 3 + 1.8 * fell;
    const at = this.pos.clone();
    const { stroke } = g.vfx;
    stroke.crater(at, r, col, 1.9);
    stroke.gust(at, 1 + fell * 0.8, '#d9d2bd', 26);
    g.vfx.ring(A.copy(at).setY(at.y + 0.15), col, r * 1.25, 0.45);
    g.vfx.warp(A.setY(at.y + 0.6), r, 0.4 + 0.3 * fell, 0.4);
    stroke.star(A, 1.8 + fell, col, 0.24);
    g.vfx.sparks(A.setY(at.y + 0.2), B.set(0, 1, 0), col, { n: 26, speed: 13, cone: 0.9, life: 0.6 });
    g.audio.play('slam');
    let hits = 0;
    for (const e of g.enemies.within(at, r)) {
      this.strike(e, 1.6 + 2.2 * fell, true);
      hits++;
    }
    g.hitstop = Math.max(g.hitstop, hits ? 0.1 : 0.03);
    g.shake = Math.max(g.shake, 0.34 + 0.3 * fell);
    g.cam.kick = Math.max(g.cam.kick, 0.7 + 0.3 * fell);
    this.iframe = Math.max(this.iframe, 0.15);
  }
  /** The enemy nearest to the middle of the view, or on that side of it. */
  private seek(side = 0) {
    const { g } = this;
    let best: Enemy | null = null, bs = Infinity;
    for (const e of g.enemies.all) {
      const d = e.pos.distanceTo(this.pos);
      if (e.dead || d > 38 || (side && e === this.lock)) continue;
      // To the right of the view is a falling angle.
      const a = angleDelta(g.cam.yaw, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z));
      if (side ? a * side > -0.02 : Math.abs(a) > 1.3 && d > 9) continue;
      const s = Math.abs(a) * 9 + d * (side ? 0.3 : 0.7) + (e.st === 'idle' ? 8 : 0);
      if (s < bs) [best, bs] = [e, s];
    }
    return best;
  }
  /** Looks to the next enemy on one side: 1 to the right, -1 to the left. */
  shift(side: number) {
    const e = this.lock && this.seek(side);
    if (!e) return;
    this.lock = e;
    this.g.audio.play('ui');
  }
  /** Dragged along at so many metres a second. */
  haul(v: THREE.Vector3, dt: number) {
    this.dashV.copy(v).setY(0);
    this.dashT = dt + 0.02;
    this.act = null;
    if (this.mode === 'ground' || this.mode === 'sit') return;
    this.pos.y += v.y * dt;
    this.vel.y = 0;
  }
  die() {
    const { g } = this;
    this.caught = 0;
    this.wardT = -1;
    this.lock = null;
    this.dismount();
    const slayer = g.realm.on ? g.realm.blood.slayer() : '';
    if (g.tribulation.active) {
      // Heaven spares whom it strikes down itself, but nobody who falls by another player's blade.
      if (!slayer) return g.tribulation.fail();
      g.tribulation.stop();
    }
    // A bout is over before anybody dies of it.
    if (g.ring.on) {
      if (!slayer) return g.ring.lose();
      g.ring.stop();
    }
    if (g.state.blessed('vermilion') && g.state.s.play >= this.embers) return this.rekindle();
    g.state.s.hp = 0;
    this.alive = false;
    this.marks = [];
    // With somebody near who could help, there is time to wait for a hand.
    this.slain = slayer;
    this.helped = g.realm.on && !this.slain && g.realm.fellows.list.some((f) => f.alive && !f.away && f.far < 60);
    // In a war one is soon back on one's feet.
    this.war = !!this.slain && g.realm.wars.mine?.s === 'battle';
    this.deadT = this.war ? 5 : this.helped ? 16 : this.slain ? 7 : 3.4;
    this.act = null;
    this.mode = 'ground';
    this.breach = false;
    this.arrayT = this.gone = 0;
    this.arraySwords.forEach((m) => (m.visible = false));
    this.orbit.visible = false;
    g.audio.play('die');
    g.ui.death(true, this.helped, this.slain, this.war);
    if (this.slain) g.realm.blood.fall();
  }
  /** Fell in a war between sects. */
  private war = false;
  /** Who has slain the hero, if it was another player. Nobody helps those up. */
  slain = '';
  /** Lies there with others about, one of whom may help. */
  helped = false;
  /** Somebody has given the hero a hand. */
  raised(name: string) {
    const { g } = this;
    if (this.alive || this.slain) return;
    g.state.s.hp = g.state.maxHp * 0.4;
    this.spirit = Math.max(this.spirit, g.state.maxSpirit * 0.4);
    this.alive = true;
    this.iframe = 2;
    this.vel.set(0, 0, 0);
    g.ui.death(false);
    g.vfx.beam(this.pos, '#9ff0c0', 1.4, 18, 1);
    g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 0.6), '#9ff0c0', { n: 30, speed: 2.6, up: 2.6, grav: -0.8, size: 0.28, life: 1.2 });
    g.audio.play('breath');
    bus.emit('toast', `${name} has helped you up`, 'good');
  }
  /** From when on the Vermilion Bird will catch the next fall. */
  embers = 0;
  private rekindle() {
    const { g } = this;
    const s = g.state.s;
    this.embers = s.play + 300;
    s.hp = Math.round(g.state.maxHp * 0.45);
    this.spirit = Math.max(this.spirit, g.state.maxSpirit * 0.5);
    this.iframe = 2.4;
    this.act = null;
    const at = this.pos.clone().setY(this.pos.y + 0.2);
    g.vfx.beam(at, '#ffb04a', 1.4, 40, 0.9);
    g.vfx.blast(A.copy(at).setY(at.y + 0.8), '#ff6a1a', 5, 0.7);
    g.vfx.stroke.crater(at, 4, '#ff7a2a', 2.6);
    for (let i = 0; i < 3; i++) g.later(i * 0.11, () => g.vfx.ring(at, i ? '#ffd08a' : '#ff8a3a', 5 + i * 2, 0.6));
    g.vfx.burst(at, '#ffb35a', { n: 70, speed: 11, up: 6, size: 0.45, life: 1.1 });
    g.audio.play('blast');
    g.audio.play('screech');
    g.shake = Math.max(g.shake, 0.5);
    g.slow = 0.5;
    for (const e of g.enemies.within(at, 7)) e.hurt(g.state.atk * 2, at, false, true);
    bus.emit('toast', 'The Vermilion Bird lifts you out of the ashes', 'good');
  }
  private respawn() {
    const { g } = this;
    // Whoever falls in the court of bells wakes at the foot of the pagoda.
    const bells = g.tower.on;
    let best = SHRINES[0];
    let bd = 1e9;
    for (const q of SHRINES) {
      if (!g.state.s.shrines.includes(q.id)) continue;
      // One that floats far above does not count as near, and neither does the ground for whoever fell in the upper heavens.
      const up = this.pos.y - (q.sky ?? 0), d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z) + (q.sky ? (up < -60 ? 400 : 0) : up > 780 ? 900 : 0);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    const post = this.war ? g.realm.wars.post() : null;
    if (post) {
      this.teleport(post.x, post.z, post.y);
      g.realm.wars.face();
    } else if (bells) g.tower.leave(true);
    else this.teleport(best.x + 2.6, best.z + 2.6, best.sky ? best.sky + 4 : 0);
    this.war = false;
    g.state.s.hp = g.state.maxHp * (post ? 1 : 0.7);
    this.spirit = g.state.maxSpirit;
    this.alive = true;
    this.slain = '';
    this.iframe = 2;
    g.ui.death(false);
    g.enemies.calmAll();
  }
  teleport(x: number, z: number, y = 0) {
    this.g.arts?.rest();
    const h = this.g.world.ground(x, z, y || this.g.world.hf.at(x, z) + 2);
    this.pos.set(x, h, z);
    this.vel.set(0, 0, 0);
    this.mode = 'ground';
    this.lock = null;
    if (this.act?.name === 'stoop') this.act = null;
    this.sunk = this.breach = false;
    this.air = Math.min(200, this.lungs);
    this.safe.copy(this.pos);
    this.g.cam.snap();
    this.g.vfx.beam(this.pos, '#a8ecff', 1.4, 14, 0.9);
    this.g.vfx.burst(A.copy(this.pos).setY(h + 1), '#c9fff0', { n: 26, speed: 5 });
  }

  /** Whoever is meant, within so many metres: the one being watched, or else the nearest in that direction. */
  private foe(range: number, yaw = this.yaw) {
    const l = this.lock;
    return l && !l.dead && l.pos.distanceTo(this.pos) - l.radius < range ? l : this.g.enemies.pick(this.pos, yaw, range);
  }
  private aimAt(range: number) {
    const t = this.foe(range);
    if (t) this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    return t;
  }
  /** The art that is at work just now, if it is one: what it lets fly, and what it leaves behind, goes on striking in its name. */
  work: string | null = null;
  /** How much of one's health the art at work has given back already. */
  private drunk = 0;
  /** Enemies an art has opened up, and until when. */
  private opened = new WeakMap<Enemy, number>();
  /** Does something later, in the name of the art that is at work now. */
  carry<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
    const { work } = this;
    return work ? (...a) => this.inName(work, () => f(...a)) : f;
  }
  /** Does something in the name of an art. */
  inName<R>(work: string, f: () => R) {
    const was = this.work;
    this.work = work;
    try {
      return f();
    } finally {
      this.work = was;
    }
  }
  /** What an art costs, and how long it rests, the way it has been taught. */
  costOf(k: { id: string; cost: number }) {
    return Math.round(k.cost * (this.g.state.way(k.id) === 'light' ? 0.5 : 1));
  }
  restOf(k: { id: string; cd: number }) {
    return k.cd * (this.g.state.way(k.id) === 'swift' ? 0.7 : 1);
  }
  /** How many times as long as others the art at work goes on. */
  get lasting() {
    return this.work && this.g.state.way(this.work) === 'long' ? 1.5 : 1;
  }
  /** What the way of an art adds to a blow before it lands. */
  private edge(e: Enemy, way: Way | null) {
    const open = (this.opened.get(e) ?? 0) > this.g.time ? 1.15 : 1;
    return open * (way === 'keen' ? 1.3 : way === 'crush' && e.boss ? 1.45 : way === 'mercy' && e.hp < e.maxHp / 3 ? 1.8 : 1);
  }
  /** And what it does once the blow has landed. */
  private after(e: Enemy, way: Way, dmg: number) {
    const { g } = this;
    if (way === 'drain' && this.drunk < 0.119) {
      this.drunk += 0.02;
      this.bless('heal', 0.02);
    }
    if (way === 'surge' && e.dead) {
      const i = artsOf(this.human.arm ?? 'sword').findIndex((k) => k.id === this.work);
      if (i >= 0) this.cds[i] = Math.max(0, this.cds[i] - 3);
    }
    if (e.dead) return;
    if (way === 'frost') e.chill(e.boss ? 0.8 : 0.6, 3);
    if (way === 'mark') this.opened.set(e, g.time + 6);
    const again = (sec: number, k: number, color: string) => g.later(sec, () => {
      if (e.dead) return;
      e.hurt(dmg * k, this.pos, false);
      g.vfx.burst(e.center(new THREE.Vector3()), color, { n: 7, speed: 3, up: 1.5, size: 0.2, life: 0.45 });
    });
    if (way === 'burn') for (let i = 1; i < 4; i++) again(i * 0.7, 0.11, '#ff9a4a');
    if (way === 'echo' && rnd.chance(0.25)) again(0.14, 1, '#e6f2ff');
  }
  /** Damage one enemy with crit, numbers and feedback. */
  strike(e: Enemy, mult: number, heavy = false, way?: THREE.Vector3) {
    const { g } = this;
    const taught = this.work ? g.state.way(this.work) : null;
    const crit = this.sure || rnd.chance(g.state.crit);
    const might = this.edge(e, taught) * (this.wards.might > 0 ? 1.25 : 1) * (g.state.hero.id === 'falcon' && e.pos.distanceTo(this.pos) > 9 ? 1.18 : 1);
    const dmg = g.state.atk * mult * might * rnd.range(0.92, 1.08) * (crit ? 2 : 1);
    this.calm = 0;
    e.hurt(dmg, this.pos, crit, heavy, way);
    if (taught) this.after(e, taught, dmg);
    if (e.dead && g.state.hero.id === 'ember') this.bless('heal', 0.05);
    if (crit) {
      this.sure = false;
      g.hitstop = Math.max(g.hitstop, 0.07);
    }
    this.spirit = Math.min(g.state.maxSpirit, this.spirit + 1.4);
  }
  /** The blows this weapon knows. */
  private get chain() {
    return CHAINS[this.human.arm ?? 'sword'];
  }
  private swing() {
    const c = this.chain[this.combo] ?? this.chain[0];
    const { g } = this;
    this.do(c.act, c.dur);
    this.hits = 0;
    this.queued = false;
    const shot = c.way === 'shot';
    // A blade that cuts space does not have to be near.
    if (this.mode === 'void') this.yaw = g.cam.yaw;
    let t = this.aimAt(shot ? c.r + 3 : this.canStep ? (this.mode === 'void' ? 46 : 24) : 8.5);
    if (shot && !t) {
      // Whoever shoots looks where the eye looks.
      this.yaw = g.cam.yaw;
      t = this.aimAt(c.r + 3);
    }
    this.meant = t;
    this.aimD = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : -1;
    const gap = t ? Math.max(t.pos.distanceTo(this.pos) - t.radius, 0) : 0;
    this.distant = !shot && this.canStep && t && (gap > Math.max(6, c.r + 0.6) || Math.abs(t.pos.y - this.pos.y) > 2.4) ? t : null;
    // Up to where the blow is at its best, and no nearer.
    this.lunge = shot || this.distant || this.mode === 'void' ? 0 : t ? clamp(gap - clamp(c.r * 0.45, 1.1, 2.7), 0, 5) : c.way === 'point' ? 1.5 : 0.9;
    this.glow = this.hue;
    this.aura.shine(this.glow);
    g.schools.swish(this, c);
    this.human.draw(true);
    this.calm = Math.min(this.calm, 1);
  }
  private bolt() {
    // In the air, or against something out of reach, the sword art flies on its own.
    const { g } = this;
    const t = this.foe(42, this.mode === 'fly' || this.mode === 'swim' ? g.cam.yaw : this.yaw);
    A.set(Math.sin(g.cam.yaw), -Math.tan(g.cam.pitch - 0.15), Math.cos(g.cam.yaw)).normalize();
    const from = this.pos.clone().setY(this.pos.y + 1.3);
    if (t) A.copy(t.center(B)).sub(from).normalize();
    const sway = B.set(rnd.range(-0.7, 0.7), rnd.range(0, 0.7), 0);
    if (this.human.arm !== 'sword') return g.schools.volley(this, t, A.clone(), this.speed, sway.clone());
    from.addScaledVector(A, 0.9).add(sway);
    g.audio.play('swing');
    g.vfx.shot('sword', {
      pos: from, dir: A.clone(), speed: 46 + this.speed, life: 1.1, color: this.hue, size: 1.15,
      step: (s, dt) => {
        if (t && !t.dead) {
          C.copy(t.center(B)).sub(s.pos).normalize();
          s.dir.lerp(C, 1 - Math.exp(-9 * dt)).normalize();
        }
        const e = g.enemies.touch(s.pos, 0.5);
        if (!e) return s.pos.y < g.world.ground(s.pos.x, s.pos.z, s.pos.y + 1, true);
        this.strike(e, 0.8);
        return true;
      },
    });
  }

  cast(i: number) {
    const { g } = this;
    const { arm } = this.human;
    const k = artsOf(arm ?? 'sword')[i];
    if (g.state.level < k.level) {
      bus.emit('toast', `${k.name} opens at ${REALMS[Math.floor(k.level / 4)].name}${k.level % 4 ? `, ${STAGES[k.level % 4]}` : ''}`, 'warn');
      return;
    }
    if (this.cds[i] > 0 || !this.alive) return;
    if (this.spirit < this.costOf(k)) {
      bus.emit('toast', 'Not enough spirit', 'warn');
      g.audio.play('deny');
      return;
    }
    if (g.tribulation.active && k.id === 'heaven') {
      bus.emit('toast', 'Heaven is already open', 'warn');
      return;
    }
    if (this.mode === 'sit') this.sit(false);
    this.spirit -= this.costOf(k);
    this.cds[i] = this.restOf(k);
    this.work = k.id;
    this.drunk = 0;
    if (g.state.way(k.id) === 'guard') this.bless('still', 4);
    this.calm = Math.min(this.calm, 1);
    this.human.draw(true);
    const col = this.hue;
    const own = i < 6 && arm !== 'sword';
    if (arm && RANGED.has(arm) && !this.foe(26)) this.yaw = g.cam.yaw;
    const t = this.meant = this.aimAt(own ? 34 : 26);
    this.aimD = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : -1;
    const { stroke } = g.vfx;
    const art = FORMS[k.id];
    const rest = art.at * art.dur;
    const down = this.mode === 'ground' || this.mode === 'sit' || this.mode === 'air';
    const floor = () => A.copy(this.pos).setY(g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6));
    /** The spot it falls on: under the target, or some way ahead. */
    const spot = (far: number) => {
      const at = t ? t.pos.clone() : this.pos.clone().add(A.set(Math.sin(this.yaw) * far, 0, Math.cos(this.yaw) * far));
      at.y = g.world.ground(at.x, at.z, at.y + 2);
      return at;
    };
    const glow = ART_GLOW[k.id] ?? col;
    const marks: Mark[] = [];
    this.hits = 9;
    this.glow = glow;
    this.aura.shine(glow);
    // Qi runs in to the blade, the open hand or the heart until it is let go.
    if (rest > 0.2) stroke.gather(glow, art.from === 'heart' ? 2.4 : 1.7, rest + 0.06, (p) => this.source(art.from, p));
    g.audio.play('gather');
    g.cam.stage(art.stage, art.up, art.at * art.dur + 0.5);
    /** Air and dust thrown out from the feet, and a jolt through the picture. */
    const jolt = (k: number) => {
      if (down) stroke.gust(floor(), k);
      g.cam.kick = Math.max(g.cam.kick, k);
      g.shake = Math.max(g.shake, 0.22 * k);
    };
    if (own) marks.push(...g.schools.art(this, k.id));
    else if (k.id === 'crescent') {
      marks.push({ t: art.at, f: () => {
        g.audio.play('qi');
        jolt(0.8);
        const from = this.pos.clone().setY(this.pos.y + 1.15);
        const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        if (t && !t.dead) dir.copy(t.center(B)).sub(from).normalize();
        if (down) stroke.scar(floor().addScaledVector(dir, 1.2), this.yaw, 17, 0.8, col, 0.6);
        const hit = new Set<Enemy>();
        g.vfx.shot('crescent', {
          pos: from.addScaledVector(dir, 1.2), dir, speed: 27, life: 0.85, color: col, size: 3.7, roll: -0.42,
          step: (s) => {
            s.mesh.scale.setScalar(3.7 * (0.55 + 0.45 * smooth(0.85, 0.7, s.life)) * (0.4 + 0.6 * smooth(0, 0.14, s.life)));
            for (const e of g.enemies.within(s.pos, 2.5)) {
              if (hit.has(e)) continue;
              hit.add(e);
              this.gash(e, -0.42);
              this.strike(e, 2.1, true, this.cut);
            }
            return false;
          },
        });
      } });
    } else if (k.id === 'rain') {
      const at = spot(7);
      g.vfx.circle(at, 5.4, art.at * art.dur + 0.3, '#8fe8ff');
      marks.push({ t: 0.22, f: () => {
        g.audio.play('rain');
        let n = 0;
        stroke.rain(at, 5, 20, col, (art.at - 0.22) * art.dur, this.carry((p) => {
          if (n++ % 5 === 2) stroke.crater(p, 1.7, col, 1.1);
          g.vfx.burst(p, col, { n: 7, speed: 6, up: 3, size: 0.22, life: 0.4 });
          for (const e of g.enemies.within(p, 1.9)) this.strike(e, 0.54);
          g.shake = Math.max(g.shake, 0.1);
        }));
      } }, { t: art.at, f: () => jolt(0.7) });
    } else if (k.id === 'array') {
      marks.push({ t: 0, f: () => stroke.sigil(floor().setY(A.y + 0.12).clone(), 2.9, col, art.dur + 0.5, undefined, (p) => p.copy(floor().setY(A.y + 0.12))) }, { t: art.at, f: () => {
        this.arrayT = this.arrayFull = 10 * this.lasting;
        g.audio.play('array');
        jolt(0.8);
        g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.8), col, 4.5, 0.5);
      } });
    } else if (k.id === 'palm') {
      const at = spot(9);
      g.vfx.circle(at, 9, art.at * art.dur, '#ffd36a');
      marks.push({ t: 0, f: () => {
        g.audio.play('dharma');
        const { yaw } = this;
        stroke.palm(at, yaw, 6.4, '#ffbf45', art.at * art.dur, this.carry(() => {
          g.audio.play('palm');
          g.shake = Math.max(g.shake, 1);
          g.hitstop = 0.09;
          g.cam.kick = 1;
          stroke.crater(at, 10.5, '#ffb03a', 3.2, yaw);
          stroke.gust(at, 3.2, '#d8c8a0', 60);
          g.vfx.warp(A.copy(at).setY(at.y + 1), 15, 0.7, 0.6);
          g.vfx.ring(A.copy(at).setY(at.y + 0.4), '#ffd98a', 17, 0.8);
          g.vfx.burst(at, '#ffd98a', { n: 60, speed: 15, up: 6, size: 0.45, life: 0.9, spread: 5 });
          for (const e of g.enemies.within(at, 9.4)) this.strike(e, 6.5, true);
        }));
      } });
    } else if (k.id === 'heaven') {
      // The great sword keeps its own time, and the hero's arms follow it.
      marks.push({ t: 0, f: () => {
        g.arts.cast(k.id, t);
        stroke.sigil(this.pos.clone().setY(this.pos.y + 0.15), 4.6, glow, art.at * art.dur + 0.3);
      } }, { t: art.at, f: () => {
        jolt(1);
        if (down) stroke.crater(floor().addScaledVector(B.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 1.6), 4.5, glow, 2.4);
      } });
    } else {
      if (k.id === 'lotus') marks.push({ t: 0.32, f: () => {
        // Frost runs along the ground to where it will open.
        const at = spot(7);
        const far = Math.hypot(at.x - this.pos.x, at.z - this.pos.z);
        if (down) stroke.scar(floor(), this.yaw, Math.max(far, 3), 1, glow, 0.2, 1.6);
        g.vfx.burst(this.source('palm', B), glow, { n: 16, speed: 2, size: 0.12, life: 0.7, grav: -0.5, spread: 0.3 });
      } });
      if (k.id === 'thunder') marks.push({ t: 0.24, f: () => {
        // The sky answers the raised point first.
        const p = this.source('blade', new THREE.Vector3());
        stroke.bolt(A.set(p.x + rnd.range(-6, 6), p.y + 48, p.z + rnd.range(-6, 6)), p, glow, 0.6, 0.4);
        g.audio.play('thunder');
        g.sky.flash = Math.max(g.sky.flash, 0.4);
        g.vfx.burst(p, '#e6f2ff', { n: 20, speed: 7, size: 0.18, life: 0.4 });
        jolt(0.5);
      } }, ...[0.32, 0.4, 0.47].map((at) => ({ t: at, f: () => {
        const p = this.source('blade', new THREE.Vector3()), q = this.source('hand', new THREE.Vector3());
        stroke.bolt(q, p.add(A.set(rnd.range(-0.3, 0.3), rnd.range(-0.1, 0.3), rnd.range(-0.3, 0.3))), glow, 0.07, 0.16);
      } })));
      if (k.id === 'dharma') marks.push({ t: 0.02, f: () => stroke.sigil(this.pos.clone(), 2.6, glow, art.dur + 0.4, A.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).clone(), (p) => p.copy(this.pos).add(A.set(-Math.sin(this.yaw) * 0.9, 1.55, -Math.cos(this.yaw) * 0.9))) });
      marks.push({ t: art.at, f: () => {
        jolt(1);
        if (k.id === 'domain' && down) {
          stroke.crater(floor(), 6.5, glow, 2.2);
          g.vfx.ring(A.setY(A.y + 0.3), glow, 13, 0.7);
          g.audio.play('palm');
        }
        if (k.id === 'sever') {
          g.arts.fx.image(this.human, VIOLET, 0.5);
          g.hitstop = Math.max(g.hitstop, 0.07);
        }
        if (k.id === 'thunder') {
          A.set(Math.sin(this.yaw), 0.05, Math.cos(this.yaw));
          const p = this.source('blade', new THREE.Vector3());
          stroke.bolt(p, p.clone().addScaledVector(A, t ? Math.max(3, t.pos.distanceTo(this.pos) - 1) : 8), glow, 0.35, 0.26);
        }
        g.arts.cast(k.id, t);
      } });
    }
    this.do(art.act, art.dur, marks.map((m) => ({ ...m, f: this.carry(m.f) })));
    this.work = null;
    this.art = art;
    bus.emit('cast', k.id);
  }

  private dodge(mx: number, mz: number) {
    const { g } = this;
    const l = Math.hypot(mx, mz);
    this.caught = 0;
    const { hero } = g.state;
    if (hero.id === 'cloud') this.sure = true;
    if (l > 0.2) this.yaw = Math.atan2(mx, mz);
    if (this.mode === 'swim') {
      // One great stroke, whichever way the eye and the keys point: up through the surface too.
      const { held } = g.input;
      const up = held.has('jump') ? 1 : held.has('sit') ? -1 : this.sunk ? -Math.sin(g.cam.pitch - 0.16) * g.input.my : 0;
      this.dashV.set(Math.sin(this.yaw) * (l > 0.2 || !up ? 1 : 0.15), up, Math.cos(this.yaw) * (l > 0.2 || !up ? 1 : 0.15)).normalize().multiplyScalar(15 + g.state.s.realm);
      this.vel.copy(this.dashV).multiplyScalar(0.7);
      this.dashT = 0.34;
      this.dodgeCd = 0.8;
      this.readT = READ;
      this.iframe = 0.36;
      this.sprint = 2;
      this.quick = this.lie = 1;
      this.stroke = 0;
      g.audio.play('splash');
      A.copy(this.pos).setY(this.pos.y + 1);
      g.vfx.burst(A, '#d8f6ff', { n: 26, speed: 2.6, size: 0.12, life: 0.9, spread: 0.7, grav: -0.12, drag: 2.5 });
      return;
    }
    if (this.canStep) {
      // Not aside but elsewhere: for a tenth of a second there is nobody to hit, and nothing in the way.
      this.dashV.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(62);
      this.dashT = this.gone = 0.12;
      this.dodgeCd = hero.id === 'blade' ? 0.46 : 0.62;
      this.readT = READ;
      this.iframe = 0.36;
      this.hits = 9;
      this.act = null;
      this.cross(this.pos, true);
      return;
    }
    this.dashV.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.mode === 'fly' ? 42 : 17);
    if (this.mode === 'fly') this.dashV.y = this.vel.y * 0.5;
    this.dashT = 0.24;
    this.dodgeCd = hero.id === 'blade' ? 0.54 : 0.75;
    this.readT = READ;
    this.iframe = 0.36;
    this.do('dodge', 0.32);
    this.hits = 9;
    g.audio.play('dodge');
    // What stays behind: the shape of the body for a breath, and the dust it pushed off from.
    g.arts.fx.image(this.human, this.hue, 0.3);
    if (this.mode === 'ground' && !g.world.onWater) {
      const [dx, dz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      for (let i = 0; i < 9; i++) g.vfx.puff(this.pos.x + rnd.range(-0.3, 0.3), this.pos.y + 0.12, this.pos.z + rnd.range(-0.3, 0.3), -dx * rnd.range(1, 4) + rnd.range(-1, 1), rnd.range(0.2, 1), -dz * rnd.range(1, 4) + rnd.range(-1, 1), '#cfc3a4', rnd.range(0.5, 0.9), rnd.range(0.4, 0.7), 3);
    }
  }

  update(dt: number) {
    const { g } = this;
    const { input, state, world } = g;
    const s = state.s;
    for (let i = 0; i < this.cds.length; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.stepCd = Math.max(0, this.stepCd - dt);
    if (this.gone > 0 && (this.gone -= dt) <= 0) this.arrive();
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.readT = Math.max(0, this.readT - dt);
    this.iframe = Math.max(0, this.iframe - dt);
    this.caught = Math.max(0, this.caught - dt);
    for (const k of ['iron', 'bell', 'might', 'still'] as const) this.wards[k] = this.alive ? Math.max(0, this.wards[k] - dt) : 0;
    this.comboT = Math.max(0, this.comboT - dt);
    this.wardOld += dt;
    this.wardCd = Math.max(0, this.wardCd - dt);
    this.answer = Math.max(0, this.answer - dt);
    this.whirl = this.mode === 'air' ? Math.min(1, this.whirl + dt / 0.58) : 1;
    this.calm += dt;
    if (!this.alive) {
      this.deadT -= dt;
      // Fall if struck down in the air.
      const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.1);
      if (world.onWater && h > this.pos.y) {
        // The water bears the body up.
        this.vel.y = 0;
        this.pos.y = Math.min(h, this.pos.y + dt * Math.max(1.6, (h - this.pos.y) * 0.8));
      } else {
        this.vel.y -= 25 * dt;
        this.pos.y = Math.max(h, this.pos.y + this.vel.y * dt);
        if (this.pos.y === h) this.vel.y = 0;
      }
      this.human.rig.jolt.off();
      this.human.animate(dt, { mode: 'dead', speed: 0 });
      this.place(dt);
      if (this.deadT <= 0 || (this.helped && this.deadT < 14 && g.input.take('use'))) this.respawn();
      return;
    }
    // Recovery: quick once a fight has ended, and quickest up to the chin in hot water.
    if (this.calm > 5) s.hp = Math.min(state.maxHp, s.hp + state.maxHp * 0.025 * dt * (bathAt(this.pos) ? 7 : this.mode === 'sit' ? 3 : 1));
    if (state.boon('shen') && this.calm < 5) s.hp = Math.min(state.maxHp, s.hp + state.maxHp * 0.008 * dt);
    this.spirit = Math.min(state.maxSpirit, this.spirit + (this.mode === 'sit' ? 18 : this.mode === 'fly' ? 0 : 5 + state.level * 0.35) * (state.blessed('azuredragon') ? 1.4 : 1) * (state.hero.id === 'moon' ? 1.35 : 1) * (state.gift('river') ? 1.15 : 1) * dt);

    const cy = g.cam.yaw;
    let mx = Math.sin(cy) * input.my - Math.cos(cy) * input.mx;
    let mz = Math.cos(cy) * input.my + Math.sin(cy) * input.mx;
    let mag = this.caught > 0 ? 0 : Math.min(1, Math.hypot(mx, mz));
    const { errand } = this;
    if (errand) {
      A.copy(errand.at).sub(this.pos);
      const d = Math.hypot(A.x, A.z);
      errand.left -= dt;
      if (mag > 0.2 || this.mode !== 'ground' || (this.act && !/^(bow|wave)$/.test(this.act.name))) this.errand = null;
      else if (d > errand.near + 0.06 && errand.left > 0) [mx, mz, mag] = [(A.x / d) * 0.55, (A.z / d) * 0.55, 0.55];
      else {
        this.errand = null;
        if (d > 0.05) this.yaw = Math.atan2(A.x, A.z);
        // Too close to bend down: the step back is part of the movement.
        const back = Math.min(0.9, errand.near - d);
        const [bx, bz] = [this.pos.x - Math.sin(this.yaw) * back, this.pos.z - Math.cos(this.yaw) * back];
        // Never over an edge.
        if (back > 0.1 && Math.abs(world.ground(bx, bz, this.pos.y + 0.6) - this.pos.y) < 0.5) this.vel.set(-Math.sin(this.yaw) * back * 15, this.vel.y, -Math.cos(this.yaw) * back * 15);
        errand.go();
      }
    }

    if (this.mode === 'sit') {
      this.sitTime += dt;
      if (mag > 0.3 || input.take('sit') || input.take('dodge')) this.sit(false);
    } else if (this.mode === 'swim' || this.mode === 'void') input.take('sit');
    else if (input.take('sit')) this.sit(true);
    if (!this.canStep || this.mode === 'fly') {
      if (input.take('fly')) this.toggleFly();
    } else if (this.stepCd <= 0) {
      // Held down, one step follows another.
      if (input.take('fly')) [this.keep, this.held] = [0.3, true];
      else if (!input.held.has('fly')) this.held = false;
      this.keep -= dt;
      if (this.held && (this.keep > 0.29 - dt || this.keep <= 0)) this.step();
    }
    if (input.take('ride')) g.pets.ride();
    if (this.riding && ((this.mode !== 'ground' && this.mode !== 'air') || this.errand || g.ui.talking || g.tower.on || g.ring.on)) this.dismount();
    if (input.take('lock')) {
      this.lock = this.lock ? null : this.seek();
      g.audio.play(this.lock ? 'ui' : 'deny');
    }
    if (this.lock && (this.lock.dead || this.lock.pos.distanceTo(this.pos) > 46 || !g.enemies.all.includes(this.lock))) {
      // One is down: on to the next that is fighting.
      const next = this.lock.dead ? g.enemies.pick(this.pos, g.cam.yaw, 20) : null;
      this.lock = next && next.st !== 'idle' && next.st !== 'home' ? next : null;
    }
    // Guard: up at once, whatever else the blade was doing, short of an art.
    const steady = (this.mode === 'ground' || this.mode === 'void') && !this.art && this.wardCd <= 0 && this.caught <= 0 && this.act?.name !== 'hurt';
    const raised = steady && !this.guarding && input.take('guard');
    if (this.guarding) {
      this.wardT += dt;
      if (!steady || this.act?.name !== 'guard' || (!input.held.has('guard') && this.wardT > WARD)) this.lower();
    } else if (raised || (steady && input.held.has('guard') && !this.act && this.dashT <= 0)) {
      // Held down all along, it comes up again by itself, but turns nothing: that takes a hand on the key at the right moment.
      this.wardK = !raised ? -1 : this.wardOld < 0.4 ? HASTY : WARD;
      this.wardT = 0;
      this.do('guard', 1.6);
      this.act!.loop = true;
      this.hits = 9;
      this.queued = false;
      this.human.draw(true);
      this.calm = Math.min(this.calm, 1);
      g.audio.play('swing');
    }
    // A key pressed a moment too early waits until its turn comes.
    for (let i = 0; i < ARTS.length; i++) if (this.cds[i] <= 0 && input.take(ARTS[i])) this.cast(i);
    if (this.dodgeCd <= 0 && input.take('dodge')) this.dodge(mx, mz);

    // Attack chain.
    const click = input.take('attack');
    const want = click || input.held.has('attack');
    const swinging = this.act && this.act.name.startsWith('slash');
    if (this.act && mag > 0.2 && IDLE.test(this.act.name)) this.act = null;
    const loose = !this.act || /^(dodge|guard|parry)$/.test(this.act.name) || IDLE.test(this.act.name);
    const flier = this.foe(12)?.def.flying;
    this.fireT = Math.max(0, this.fireT - dt);
    if (this.mode === 'fly' || this.mode === 'swim') {
      if (want && this.fireT <= 0) {
        if (this.mode === 'swim') this.do('cast', 0.3);
        this.bolt();
        this.fireT = this.mode === 'swim' ? 0.36 : 0.3;
      }
    } else if (click && !this.art && !flier && (this.mode === 'air' || this.mode === 'glide') && this.act?.name !== 'stoop' && this.pos.y - world.ground(this.pos.x, this.pos.z, this.pos.y + 0.1, this.wade) > HIGH) this.stoop();
    else if (want && this.act?.name !== 'stoop') {
      // One click is one blow. Holding the button keeps them coming.
      if (swinging) this.queued ||= click || this.act!.t > 0.5;
      else if (loose && (click || !this.guarding) && this.mode !== 'sit') {
        if (this.guarding) this.lower();
        const t = this.foe(20);
        const reach = t ? Math.abs(t.pos.y - this.pos.y) : 0;
        if (t && reach > 2.4 && !this.canStep) {
          if (this.fireT <= 0) {
            this.aimAt(20);
            this.do('cast', 0.3);
            this.bolt();
            this.fireT = 0.32;
          }
        } else {
          // Whoever has just turned a blow answers it with the point.
          this.riposte = this.answer > 0;
          this.combo = this.riposte ? ANSWER[this.human.arm ?? 'sword'] : this.comboT > 0 ? (this.combo + 1) % this.chain.length : 0;
          this.answer = 0;
          this.swing();
        }
      }
    }
    if (this.act) {
      this.act.e += dt;
      if (this.act.loop) this.act.e %= this.act.dur;
      // Point down until there is ground.
      if (this.act.name === 'stoop') this.act.e = this.mode === 'air' ? Math.min(this.act.e, this.act.dur * 0.98) : this.act.dur;
      this.act.t = clamp(this.act.e / this.act.dur);
      if (this.act.name.startsWith('slash')) {
        const c = this.chain[this.combo];
        while (this.act && c && this.hits < c.hits.length && this.act.t >= c.hits[this.hits]) this.land(c, this.hits++);
      }
      while (this.marks.length && this.act.t >= this.marks[0].t) this.marks.shift()!.f();
      if (this.act.t >= 1) {
        const was = this.act.name;
        this.act = this.art = null;
        if (was.startsWith('slash')) {
          this.comboT = 0.5;
          if (this.queued) {
            this.combo = (this.combo + 1) % this.chain.length;
            this.swing();
          }
        }
      }
    }
    if (this.calm > 6 && !this.act) this.human.draw(false);
    if (!this.act) {
      this.art = null;
      if (this.marks.length) this.release();
    }

    this.lifted = windAt(this.pos.x, this.pos.y, this.pos.z);
    if (this.lifted && (this.mode === 'ground' || this.mode === 'sit')) {
      // Nobody stands still on a geyser.
      const q = spoutAt(this.pos);
      if (q) {
        this.sit(false);
        this.mode = 'air';
        this.jumps = 1;
        this.act = null;
        this.vel.y = Math.min(26, 9 + q.high * 0.5);
        this.pos.y += 0.3;
        g.audio.play('plunge');
        g.vfx.burst(A.copy(this.pos), '#eafcff', { n: 60, speed: 4.5, up: 9, size: 0.1, life: 0.9, spread: 0.7, grav: 1 });
        g.shake = Math.max(g.shake, 0.25);
      }
    }
    if (this.mode === 'air' || this.mode === 'glide') {
      // Toadstools throw off whoever lands on them.
      const b = g.world.wilds.bounceAt(this.pos, this.vel.y, dt);
      if (b) {
        this.mode = 'air';
        this.jumps = 1;
        this.act = null;
        this.vel.y = b.v;
        g.world.wilds.shake(b.cap);
        g.audio.play('bounce');
        g.vfx.burst(A.copy(this.pos), '#ffe2ac', { n: 26, speed: 2.6 + b.cap.r, up: 1.6, size: 0.07, life: 1.6, spread: 0.5 + b.cap.r * 0.4, grav: 0.12, drag: 1.8 });
        g.vfx.burst(A.copy(this.pos).setY(this.pos.y - 0.9 * b.cap.r * 0.4), '#7dffe0', { n: 18, speed: 1.6 + b.cap.r, up: 0.2, size: 0.09, life: 1.8, spread: b.cap.r * 0.8, grav: 0.1, drag: 1.6 });
        g.shake = Math.max(g.shake, 0.08);
      }
    }
    if (this.mode === 'fly') this.fly(dt, mx, mz, mag);
    else if (this.mode === 'void') this.hover(dt, mx, mz, mag);
    else if (this.mode === 'swim') this.swim(dt, mx, mz, mag);
    else this.walk(dt, mx, mz, mag);
    this.breathe(dt);
    if (!this.alive) return;

    // The guardian swords stand in a ring, points down. When something comes too near, one after another turns and stabs.
    if (this.arrayT > 0) {
      this.arrayT -= dt;
      this.arrayHit -= dt;
      const t = this.arrayT * 1.9;
      const on = smooth(0, 0.4, this.arrayT) * smooth(this.arrayFull, this.arrayFull - 0.5, this.arrayT);
      this.arraySwords.forEach((m, i) => {
        const a = t + (i / this.arraySwords.length) * Math.PI * 2;
        this.stab[i] = Math.max(0, this.stab[i] - dt / 0.46);
        const k = 1 - this.stab[i], out = this.stab[i] ? smooth(0, 0.3, k) * (1 - smooth(0.5, 1, k)) : 0;
        // From hanging by the hilt to level, the point away from the hero.
        const lean = lerp(0.2 + 0.05 * Math.sin(t * 1.6 + i * 1.9), 1.5, out), r = (2.35 + 1.5 * out) * on;
        A.set(Math.cos(a), 0, Math.sin(a));
        B.copy(A).multiplyScalar(Math.sin(lean)).setY(-Math.cos(lean));
        C.set(-A.z, 0, A.x);
        m.visible = true;
        m.position.set(this.pos.x + A.x * r, this.pos.y + lerp(1.95 + 0.12 * Math.sin(t * 2.1 + i * 2.4), 1.15, out), this.pos.z + A.z * r);
        m.quaternion.setFromRotationMatrix(guard.makeBasis(C, B, D.crossVectors(C, B)));
        m.scale.set(1.9, 1.6, 1.9).multiplyScalar(on);
        g.vfx.stroke.shine(m, REALMS[s.realm].color, on, 0.12 + 0.8 * out);
        if (rnd.chance(0.12)) g.vfx.mote(m.position.x, m.position.y, m.position.z, REALMS[s.realm].color, 0.12, 0.5, 0);
      });
      if (this.arrayHit <= 0) {
        this.arrayHit = 0.36;
        for (const e of g.enemies.within(A.copy(this.pos).setY(this.pos.y + 1), 3.4)) {
          this.inName('array', () => this.strike(e, 0.55));
          // Whichever sword is nearest does it.
          const at = Math.atan2(e.pos.z - this.pos.z, e.pos.x - this.pos.x), n = this.arraySwords.length;
          const i = ((Math.round(((at - t) / (Math.PI * 2)) * n) % n) + n) % n;
          if (!this.stab[i]) this.stab[i] = 1;
        }
      }
      this.orbit.visible = this.arrayT > 0;
      this.orbit.position.copy(this.pos).setY(this.pos.y + 1.05);
      // The tails sit on the swords' own circle.
      this.orbit.scale.setScalar(Math.max(0.01, (2.5 / 0.86) * on));
      g.vfx.paint(this.orbit, REALMS[s.realm].color, t);
      if (this.arrayT <= 0) this.arraySwords.forEach((m) => (m.visible = false));
    }
    this.target = this.lock ?? g.enemies.pick(this.pos, this.aloft ? g.cam.yaw : this.yaw, this.aloft ? 42 : this.canStep ? 24 : 18);

    this.show(dt);
  }
  /** Only the body, while everything else stands still: it may be asked to pose. */
  hold(dt: number) {
    this.show(dt);
  }
  private show(dt: number) {
    const { g } = this;
    // Standing on nothing looks like standing.
    const hover = this.mode === 'void';
    const pose = g.photo.pose;
    const { jolt } = this.human.rig;
    jolt.off();
    this.human.animate(dt, { mode: this.riding ? 'ride' : pose ? pose.mode : this.mode === 'void' ? 'ground' : this.mode, speed: pose ? 0 : this.speed, vy: hover ? 0 : this.vel.y, whirl: this.whirl, act: pose ? pose.act : this.act, ground: hover ? this.level : this.under, swim: { lie: this.lie, ph: this.stroke, quick: this.quick } });
    jolt.put(g.raw, 0);
    this.place(dt);
  }

  /** Back in the world after a step or a blink. */
  private arrive() {
    this.gone = 0;
    this.human.group.visible = true;
    A.copy(this.pos).setY(this.pos.y + 1);
    this.g.vfx.burst(A, '#cfc4ff', { n: 12, speed: 3, size: 0.24, life: 0.4, spread: 0.5, grav: 0 });
  }
  private keep = 0;
  private held = false;
  private level = () => this.pos.y;

  /** A blow lands: `n` is which of its cuts. */
  private land(c: Blow, n: number) {
    const { g } = this;
    if (c.way === 'shot') return g.schools.loose(this, c, n);
    const [last, round, point] = [c.way === 'slam', c.way === 'round', c.way === 'point'];
    const roll = n % 2 ? -c.roll : c.roll, side = n % 2 ? -c.dir : c.dir;
    const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    g.schools.cut(this, c, n);
    let hits = 0;
    if (last) this.cut.set(0, -1, 0);
    if (this.canStep && !n) {
      const e = this.distant && !this.distant.dead ? this.distant : null;
      const at = new THREE.Vector3();
      if (e) e.center(at);
      else {
        // At nobody, it opens where the eye rests.
        const far = this.mode === 'void' ? 9 : 2.6;
        at.set(this.pos.x + Math.sin(this.yaw) * far, this.pos.y + 1.15 - (this.mode === 'void' ? Math.sin(g.cam.pitch - 0.2) * far : 0), this.pos.z + Math.cos(this.yaw) * far);
      }
      const len = (e ? 5.2 : 4) + (last ? 2 : 0) + e_(e), all = c.mult * c.hits.length;
      if (e) for (const q of g.enemies.within(at, len * 0.4)) {
        this.strike(q, all, last);
        hits++;
      }
      g.arts.cut(at, g.cam.yaw, (roll + rnd.range(-0.16, 0.16)) * side, len, all, last);
    }
    g.arts.echo(this.yaw, roll, side, c.mult);
    A.copy(this.pos).setY(this.pos.y + 1.05);
    // A wall of fire is wide, a fist less so.
    const half = c.way === 'cone' ? (this.human.arm === 'fan' ? 0.85 : 1.15) : 1.5;
    for (const e of g.enemies.within(A, c.r + 0.7)) {
      const a = Math.abs(angleDelta(this.yaw, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)));
      const near = e.pos.distanceTo(this.pos) <= e.radius + 1;
      if (point) {
        // All that stand in line, not beside it.
        const far = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
        if (!near && (a > 1.4 || Math.sin(a) * far > e.radius + 1)) continue;
      } else if (a > half && !near && !round) continue;
      if (e === this.distant) continue;
      if (c.way !== 'cone') this.gash(e, point ? 0.1 : roll, side);
      // The point goes in and on, and so does a fist; an edge goes across.
      this.strike(e, c.mult * (this.riposte ? 1.3 : 1), last || this.riposte || (c.mult > 2 && !n), point || c.way === 'cone' ? dir : this.cut);
      hits++;
    }
    if (hits) {
      const big = last || c.mult > 2;
      g.hitstop = Math.max(g.hitstop, big ? (this.human.arm === 'sabre' ? 0.1 : 0.075) : c.hits.length > 1 ? 0.025 : 0.04);
      g.shake = Math.max(g.shake, big ? 0.26 : 0.12);
    }
  }

  private walk(dt: number, mx: number, mz: number, mag: number) {
    const { g } = this;
    const { input, world, state } = g;
    const grounded = this.mode === 'ground' || this.mode === 'sit';
    // Running flat out for a moment breaks into a cloud-stepping sprint.
    this.sprint = mag > 0.9 && this.calm > 2 && !this.busy ? this.sprint + dt : 0;
    const { riding } = this;
    // From Foundation Establishment on, such a runner does not break the surface of water, as long as the spirit lasts.
    this.wade = riding || !(state.s.realm > 0 && this.sprint > 0.7 && this.spirit > 1);
    const run = riding ? Math.min(23, 15 + state.s.realm * 1.4) * (g.pets.def?.pace ?? 1) : this.sprint > 0.7 ? 11.5 + state.s.realm * 1.2 : 6.6;
    const top = run * (state.hero.id === 'blade' ? 1.12 : 1) * (state.gift('feet') ? 1.1 : 1) * (this.wade ? 1 - 0.45 * clamp(this.wet / 1.3) : 1);
    const slow = this.guarding ? 0.4 : this.act && this.act.name !== 'dodge' && this.act.name !== 'hurt' ? (this.human.arm && RANGED.has(this.human.arm) && !this.art ? 0.5 : 0.22) : 1;
    const stoops = this.act?.name === 'stoop';
    if (this.mode === 'sit') mag = 0;
    const glide = this.mode === 'glide';
    const tx = mx * (glide ? 11 : top) * slow;
    const tz = mz * (glide ? 11 : top) * slow;
    // A big animal needs a moment to get going, and to come round.
    const k = riding ? (grounded ? (mag > 0.1 ? 3.4 : 4.6) : 1.2) : grounded ? (mag > 0.1 ? 11 : 15) : glide ? 2.6 : 4;
    this.vel.x = damp(this.vel.x, tx, k, dt);
    this.vel.z = damp(this.vel.z, tz, k, dt);
    this.look(mx, mz, mag, riding ? 5.5 : 13, dt);
    if (g.cam.talk && this.mode === 'ground') {
      // Face to face, and not nose to nose.
      g.cam.talk.getWorldPosition(A).sub(this.pos);
      const to = Math.atan2(A.x, A.z);
      this.yaw = dampAngle(this.yaw, to, 7, dt);
      if (Math.hypot(A.x, A.z) < APART) [this.vel.x, this.vel.z] = [-Math.sin(to) * 1.2, -Math.cos(to) * 1.2];
    }

    if (this.mode !== 'sit' && !stoops && (grounded || (this.jumps < 2 && !riding)) && input.take('jump')) {
      if (grounded) {
        this.vel.y = riding ? 11.4 : 9.6;
        this.mode = 'air';
        this.jumps = 1;
        g.audio.play('jump');
      } else {
        this.vel.y = 10.5;
        this.mode = 'air';
        this.jumps = 2;
        g.audio.play('jump');
        this.whirl = 0;
        g.vfx.ring(A.copy(this.pos), '#d8f6ee', 1.9, 0.4);
        g.vfx.burst(this.pos, '#e4f2ee', { n: 9, speed: 2.8, up: 0.2, size: 0.5, life: 0.5, dust: true });
      }
    }
    if (stoops) {
      this.mode = 'air';
      this.hang -= dt;
      if (this.hang > 0) this.vel.y = damp(this.vel.y, 0, 14, dt);
      else {
        this.vel.y = -STOOP;
        const t = this.prey && !this.prey.dead ? this.prey : null;
        const [dx, dz] = t ? [t.pos.x - this.pos.x, t.pos.z - this.pos.z] : [0, 0];
        const d = Math.hypot(dx, dz), v = d > 0.6 ? Math.min(26, d / Math.max(0.05, (this.pos.y - (t?.pos.y ?? 0)) / STOOP)) : 0;
        [this.vel.x, this.vel.z] = d > 0.01 ? [(dx / d) * v, (dz / d) * v] : [0, 0];
      }
    } else if (this.mode === 'air' || this.mode === 'glide') {
      this.mode = input.held.has('jump') && this.vel.y < 0 && this.jumps >= 1 && !riding ? 'glide' : 'air';
      this.vel.y -= (this.mode === 'glide' ? 10 : 25) * dt;
      if (this.mode === 'glide') this.vel.y = Math.max(this.vel.y, -2.1);
      if (this.lifted && !g.tribulation.active) {
        // Carried up, best with robes spread. A leap out of it starts afresh.
        this.vel.y = damp(this.vel.y, 17, 4, dt);
        this.jumps = 1;
      }
      this.vel.y = Math.max(this.vel.y, -42);
    }
    let dx = this.vel.x * dt;
    let dz = this.vel.z * dt;
    if (this.dashT > 0) {
      this.dashT -= dt;
      dx = this.dashV.x * dt;
      dz = this.dashV.z * dt;
    } else if (this.lunge > 0 && this.act?.name.startsWith('slash') && this.act.t < 0.5) {
      const step = Math.min(this.lunge, 21 * dt);
      this.lunge -= step;
      dx += Math.sin(this.yaw) * step;
      dz += Math.cos(this.yaw) * step;
    }
    const y0 = this.pos.y;
    const len = Math.hypot(dx, dz);
    const tryMove = (ax: number, az: number) => {
      const h = world.ground(this.pos.x + ax, this.pos.z + az, this.pos.y + 0.1, this.wade);
      const rise = h - this.pos.y;
      const l = Math.hypot(ax, az);
      // Cultivators climb anything short of a cliff.
      if (rise > 0.75 && rise > l * 1.75) return false;
      const sl = l > 0 ? clamp(rise / l, 0, 2) : 0;
      const f = 1 - sl * 0.3;
      this.pos.x += ax * f;
      this.pos.z += az * f;
      return true;
    };
    if (len > 0 && !tryMove(dx, dz) && !tryMove(dx, 0)) tryMove(0, dz);
    world.collide(this.pos, riding ? 0.6 : this.radius);
    if (this.gone <= 0) g.enemies.push(this.pos, this.radius);
    const h = world.ground(this.pos.x, this.pos.z, Math.max(this.pos.y, y0) + 0.1, this.wade);
    const wet = world.onWater;
    const level = world.water;
    const hot = world.onLava;
    this.wet = level === null ? 0 : Math.max(0, level - this.pos.y);
    if (wet && this.mode === 'ground') this.spirit = Math.max(0, this.spirit - dt * (9 + state.level * 0.35));
    if (this.mode === 'ground' || this.mode === 'sit') {
      if (this.pos.y - h > 1.1) {
        this.mode = 'air';
        this.jumps = 1;
        this.vel.y = 0;
      } else {
        this.pos.y = h > this.pos.y ? h : damp(this.pos.y, h, 26, dt);
        if (this.pos.y > 20 && !wet && level === null && !hot) this.safe.copy(this.pos);
      }
    } else {
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= h) {
        this.pos.y = h;
        const v = -this.vel.y;
        if (this.wet > 0.15) this.splash(v * 0.6);
        else if (!wet && v > 8 && v < 16) g.vfx.burst(A.copy(this.pos).setY(h), '#cfc3a4', { n: 7, speed: 2.6, up: 0.5, size: 0.55, life: 0.55, spread: 0.15, dust: true });
        if (stoops && this.wet < 1.2) {
          [this.mode, this.jumps] = ['ground', 0];
          this.crash();
        } else if (this.wet <= 0.15 && this.vel.y < -16) {
          g.vfx.stroke.gust(A.copy(this.pos).setY(h), 0.9, '#d9d2bd', 16);
          g.vfx.ring(A.copy(this.pos).setY(h + 0.1), '#e9e2cc', 2.6, 0.4);
          g.shake = Math.max(g.shake, 0.2);
          g.audio.play('slam');
        }
        this.vel.y = 0;
        this.mode = 'ground';
        this.jumps = 0;
      }
    }
    if (hot && this.pos.y < h + 0.2) this.scorch(dt);
    else this.burn = 0;
    if (level !== null && level - this.pos.y > 1.35) {
      this.plunge(level);
      return;
    }
    if (this.wet > 0.12 && this.speed > 1.5 && (this.wake2 -= dt) < 0) {
      this.wake2 = 0.34;
      g.world.ripple(this.pos.x, this.pos.z, 0.35 + this.wet * 0.3);
    }
    if (this.pos.y < 6 && level === null) {
      this.pos.copy(this.safe);
      this.vel.set(0, 0, 0);
      this.mode = 'ground';
      g.cam.snap();
      bus.emit('toast', 'The clouds set you back on solid ground', 'info');
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // Footfalls: ripples on water, dust when sprinting.
    if (wet && this.speed > 8 && (this.wake2 -= dt) < 0) {
      this.wake2 = 0.16;
      g.world.ripple(this.pos.x, this.pos.z, 0.55);
      g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 0.05), '#e6fbff', { n: 9, speed: 1.7, up: 1.7, size: 0.055, life: 0.4, grav: 1 });
    }
    if (this.mode === 'ground' && this.speed > 8 && !this.wet && !wet && rnd.chance(dt * 14)) g.vfx.puff(this.pos.x + rnd.range(-0.15, 0.15), this.pos.y + 0.1, this.pos.z + rnd.range(-0.15, 0.15), this.vel.x * 0.12, rnd.range(0.3, 0.9), this.vel.z * 0.12, '#cfc3a4', rnd.range(0.45, 0.8), rnd.range(0.5, 0.9), 2.2);
  }

  /** Water thrown up by something that hits it `v` metres a second fast. */
  private splash(v: number) {
    const { g } = this;
    const top = this.wet > 0 ? this.pos.y + this.wet : this.pos.y;
    const k = clamp(v / 14, 0.2, 1.5);
    g.world.ripple(this.pos.x, this.pos.z, 0.5 + k);
    g.audio.play(k > 0.6 ? 'plunge' : 'splash');
    A.set(this.pos.x, top + 0.05, this.pos.z);
    g.vfx.burst(A, '#eafcff', { n: Math.round(26 + 60 * k), speed: 2.2 + 2.6 * k, up: 2.5 + 5.5 * k, size: 0.07 + 0.03 * k, life: 0.6 + 0.4 * k, spread: 0.7, grav: 1 });
  }
  /** Out of depth: from here on one swims. */
  private plunge(level: number) {
    const v = -this.vel.y;
    this.wet = level - this.pos.y;
    this.splash(Math.max(2, v));
    this.mode = 'swim';
    this.act = null;
    this.jumps = 0;
    this.vel.y = clamp(this.vel.y * 0.42, -9, 0);
    this.sunk = false;
    this.breach = false;
    this.float = v > 6 ? 2.6 : 0.8;
    this.lie = 0;
    this.quick = 0;
    this.human.draw(false);
  }
  /** Lava: it does not kill at once, but nobody stands in it for long. */
  private scorch(dt: number) {
    const { g } = this;
    this.calm = 0;
    g.state.s.hp -= g.state.maxHp * 0.09 * dt;
    if ((this.burn -= dt) < 0) {
      this.burn = 0.42;
      this.human.rig.fx.uFlashC.value.set('#ff8a3c');
      this.human.rig.fx.uFlash.value = 0.55;
      g.audio.play('burn');
      g.ui.hurt();
      g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 0.3), '#ff9a3c', { n: 14, speed: 2.4, up: 3.5, size: 0.16, life: 0.8, spread: 0.6, grav: 0.2 });
    }
    if (g.state.s.hp <= 0) this.die();
  }
  /** Air: it runs out under water, comes back quickly above, and without it life ebbs away. */
  private breathe(dt: number) {
    const { g } = this;
    const all = this.lungs;
    const under = this.mode === 'swim' && this.sunk;
    U.uWade.value = damp(U.uWade.value, this.mode === 'swim' || this.wet > 0.2 ? 1 : 0, 5, dt);
    if (this.mode !== 'swim' && this.mode !== 'ground') this.wet = 0;
    if (all === Infinity) {
      this.air = 200;
      return;
    }
    if (!under || airAt(this.pos)) {
      this.air = Math.min(all, this.air + (all / 3) * dt);
      this.drown = 0;
      return;
    }
    this.air = Math.max(0, Math.min(this.air, all) - dt);
    if (this.air > 0) return;
    if (!this.drown) bus.emit('toast', 'You are out of breath. Swim up', 'warn');
    this.drown += dt;
    const beat = Math.floor(this.drown / 1.1);
    if (beat > Math.floor((this.drown - dt) / 1.1)) {
      g.state.s.hp -= g.state.maxHp * 0.075;
      this.calm = 0;
      g.audio.play('hurt');
      g.ui.hurt();
      this.human.rig.fx.uFlashC.value.set('#a8e4ff');
      this.human.rig.fx.uFlash.value = 0.5;
      g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 1.4), '#dff6ff', { n: 12, speed: 0.8, up: 1, size: 0.1, life: 1.2, grav: -0.15, drag: 2 });
      if (g.state.s.hp <= 0) this.die();
    }
  }

  /** In the water: along the surface with the head above it, or below, wherever the eye leads. */
  private swim(dt: number, mx: number, mz: number, mag: number) {
    const { g } = this;
    const { input, world, state } = g;
    const { held } = input;
    const { realm } = state.s;
    const over = world.waterAt(this.pos.x, this.pos.z, this.pos.y);
    if (!over) {
      // Carried over the lip of a fall, or the water has ended.
      this.mode = 'air';
      this.jumps = 1;
      this.sunk = false;
      return;
    }
    const W = over.level;
    const deep = W - this.pos.y;
    const was = this.sunk;
    this.sunk = deep > (was ? 1.42 : 1.8);
    if (was && !this.sunk) {
      world.ripple(this.pos.x, this.pos.z, 0.8);
      g.audio.play('surface');
      g.vfx.burst(A.set(this.pos.x, W, this.pos.z), '#eafcff', { n: 26, speed: 1.9, up: 2.2, size: 0.06, life: 0.55, grav: 1 });
    }

    // Swimming hard for a second turns into the quick stroke, driven by qi.
    this.sprint = mag > 0.9 ? this.sprint + dt : Math.max(0, this.sprint - dt * 3);
    const fast = this.sprint > 1.1 || this.dashT > 0 || this.breach;
    this.quick = damp(this.quick, fast ? 1 : 0, fast ? 5 : 3, dt);
    const looksDown = g.cam.pitch > 0.62 && input.my > 0.3;
    let climb = -Math.sin(g.cam.pitch - 0.16) * input.my;
    // Along the surface only a look well down leads under it.
    if (!this.sunk && !(climb < 0 && looksDown)) climb = 0;
    const down = held.has('sit');
    const up = held.has('jump') && this.sunk;
    const lead = Math.sqrt(1 - Math.min(0.92, climb * climb));
    // Every stroke pushes, and between two of them one glides.
    const p = this.stroke;
    const kick = 0.7 * Math.sin(Math.PI * clamp((p - 0.3) / 0.32)) + Math.sin(Math.PI * clamp((p - 0.7) / 0.24));
    const surge = lerp(0.76 + 0.46 * kick, 0.95 + 0.08 * Math.sin(p * Math.PI * 2), this.quick);
    const top = lerp(4.6 + realm * 0.3, 8.6 + realm * 0.9, this.quick) * surge * (state.s.deeds.includes('tide') ? 1.25 : 1);
    let vy = climb * top * 1.02 + (up ? 4.8 : 0) - (down ? 4.6 : 0);
    const steered = Math.abs(vy) > 0.6;
    this.float = steered && vy < 0 ? 0 : Math.max(0, this.float - dt);
    if (this.float > 0 && this.sunk) vy = Math.max(vy, 2.4);
    this.lie = damp(this.lie, mag > 0.15 || steered || this.dashT > 0 ? 1 : 0, 3.4, dt);
    // Where the body comes to rest at the surface: upright to the shoulders, or lying along it.
    const rest = W - lerp(1.38, 1.06, this.lie) + 0.05 * Math.sin(U.uTime.value * 1.4);
    if (!this.sunk && !down && climb === 0) vy = clamp((rest - this.pos.y) * 4, -1.6, 2.4);
    const k = mag > 0.1 || steered ? 3 : 1.7;
    this.vel.x = damp(this.vel.x, mx * top * lead, k, dt);
    this.vel.z = damp(this.vel.z, mz * top * lead, k, dt);
    this.vel.y = this.breach ? damp(this.vel.y, 26, 3.4, dt) : damp(this.vel.y, vy, this.sunk ? 3 : 6, dt);

    if (mag > 0.1) {
      const w = Math.atan2(mx, mz);
      this.bank = damp(this.bank, clamp(-angleDelta(this.yaw, w) * 0.7, -0.6, 0.6) * this.lie, 4, dt);
      this.yaw = dampAngle(this.yaw, w, 5.5, dt);
    } else this.bank = damp(this.bank, 0, 4, dt);

    if (!this.sunk && input.take('jump')) {
      this.leap(9.4 + 2.4 * this.quick);
      return;
    }

    // Rivers carry one along.
    const [cx, cz] = this.pos.y < 400 ? world.hf.flowAt(this.pos.x, this.pos.z) : [0, 0];
    let [dx, dy, dz] = [(this.vel.x + cx) * dt, this.vel.y * dt, (this.vel.z + cz) * dt];
    if (this.dashT > 0) {
      this.dashT -= dt;
      [dx, dy, dz] = [this.dashV.x * dt, this.dashV.y * dt, this.dashV.z * dt];
    }
    const tryMove = (ax: number, az: number) => {
      const h = world.ground(this.pos.x + ax, this.pos.z + az, this.pos.y + 0.3, true);
      const rise = h - this.pos.y;
      if (rise > 0.5 && rise > Math.hypot(ax, az) * 2.4) return false;
      this.pos.x += ax;
      this.pos.z += az;
      return true;
    };
    if ((dx || dz) && !tryMove(dx, dz) && !tryMove(dx, 0)) tryMove(0, dz);
    world.collide(this.pos, this.radius + 0.1);
    g.enemies.push(this.pos, this.radius);
    // Indoors there is a ceiling.
    const lid = lidAt(this.pos);
    this.pos.y += dy;
    if (this.pos.y > lid) {
      this.pos.y = lid;
      this.vel.y = Math.min(0, this.vel.y);
    }
    const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.3, true);
    const now = world.water;
    if (this.pos.y < h + 0.04) {
      this.pos.y = h + 0.04;
      this.vel.y = Math.max(0, this.vel.y);
    }
    if (now === null) {
      this.mode = this.pos.y - h > 1.1 ? 'air' : 'ground';
      this.jumps = this.mode === 'air' ? 1 : 0;
      this.sunk = false;
      this.wet = 0;
      return;
    }
    this.wet = now - this.pos.y;
    if (this.wet < 0.7 && (this.vel.y > 6 || this.breach)) {
      // Fast enough to leave the water altogether.
      if (this.breach) {
        this.breach = this.sunk = false;
        this.splash(12);
        this.mode = 'fly';
        this.act = null;
        this.vel.y = 13;
        g.vfx.burst(A.set(this.pos.x, now + 0.1, this.pos.z), '#eafcff', { n: 70, speed: 1.6, up: 11, size: 0.08, life: 1.1, spread: 0.5, grav: 1 });
      } else this.leap(Math.min(14, this.vel.y + 1.5));
      return;
    }
    // It holds one a little below that otherwise.
    if (!this.sunk && this.pos.y > rest + 0.12 && !this.breach) {
      this.pos.y = damp(this.pos.y, rest, 7, dt);
      this.vel.y = Math.min(this.vel.y, 0.4);
    }
    if (now - h < 1.18) {
      // Ground underfoot again.
      this.mode = 'ground';
      this.sunk = false;
      this.jumps = 0;
      return;
    }

    this.speed = this.vel.length();
    const ph = this.stroke;
    this.stroke = (ph + dt * lerp(0.4 + 0.3 * clamp(this.speed / 4.6), 1.55, this.quick)) % 1;
    if (this.lie > 0.5 && this.quick < 0.5 && ((ph < 0.36 && this.stroke >= 0.36) || (ph < 0.74 && this.stroke >= 0.74))) g.audio.play('stroke');
    // What the water shows of it.
    if (!this.sunk && this.speed > 0.8 && (this.wake2 -= dt) < 0) {
      this.wake2 = lerp(0.4, 0.17, clamp(this.speed / 9));
      world.ripple(this.pos.x, this.pos.z, 0.3 + clamp(this.speed / 14, 0, 0.6));
      if (this.quick > 0.5) g.vfx.burst(A.set(this.pos.x + Math.sin(this.yaw) * 0.8, now + 0.02, this.pos.z + Math.cos(this.yaw) * 0.8), '#eafcff', { n: 12, speed: 2.1, up: 1.8, size: 0.055, life: 0.45, spread: 0.45, grav: 1 });
    }
    if (this.sunk && (this.bubble -= dt) < 0) {
      // Bubbles from the mouth, and a trail of them behind a quick swimmer.
      this.bubble = this.quick > 0.6 ? 0.07 : this.bubble < -9 ? 0.4 : rnd.chance(0.75) ? 0.12 : 2 + rnd.next();
      const b = this.lie * 0.85;
      const e = this.quick > 0.6 ? -rnd.range(0, 0.9) : b;
      g.vfx.mote(this.pos.x + Math.sin(this.yaw) * e + rnd.range(-0.12, 0.12), this.pos.y + 1.05 + 0.5 * (1 - this.lie) - Math.sin(this.tilt) * e, this.pos.z + Math.cos(this.yaw) * e + rnd.range(-0.12, 0.12), '#dff6ff', rnd.range(0.05, 0.12), 1.3, 1.1);
    }
  }
  /** Up out of the water. */
  private leap(v: number) {
    this.splash(v);
    this.mode = 'air';
    this.jumps = 1;
    this.sunk = false;
    this.vel.y = v;
    this.dashT = 0;
    this.g.audio.play('jump');
  }
  /** Which way a swimmer's body slants: head down when diving. */
  private get tilt() {
    return this.lie * clamp(Math.atan2(-this.vel.y, Math.max(0.9, Math.hypot(this.vel.x, this.vel.z))), -1.25, 1.25);
  }

  /** Turns the way he goes, but keeps his face to the enemy while the guard is up. */
  private look(mx: number, mz: number, mag: number, k: number, dt: number) {
    const t = this.target;
    if (this.guarding && t && t.pos.distanceTo(this.pos) < 14) this.yaw = dampAngle(this.yaw, Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z), 13, dt);
    else if (mag > 0.12 && this.act?.name !== 'stoop' && !this.act?.name.startsWith('slash')) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), k, dt);
  }
  /** On foot, on nothing. Space rises, the diving key sinks, and touching the ground is landing. */
  private hover(dt: number, mx: number, mz: number, mag: number) {
    const { g } = this;
    const { input, world } = g;
    input.take('jump');
    const slow = this.act && this.act.name !== 'hurt' ? 0.3 : 1;
    const top = (11 + g.state.s.realm * 0.9) * slow;
    let vy = input.held.has('jump') ? 13 : input.held.has('sit') ? -18 : 0;
    if (this.lifted) vy += 9;
    this.vel.x = damp(this.vel.x, mx * top, 6, dt);
    this.vel.z = damp(this.vel.z, mz * top, 6, dt);
    this.vel.y = damp(this.vel.y, vy, 6, dt);
    this.look(mx, mz, mag, 11, dt);
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.pos.addScaledVector(this.dashV, dt);
    }
    this.pos.addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z);
    const edge = HALF + 420;
    if (r > edge) {
      this.pos.x *= edge / r;
      this.pos.z *= edge / r;
    }
    this.pos.y = clamp(this.pos.y, 10, 1150);
    world.collide(this.pos, 0.5);
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 1.5, true);
    const pool = world.waterAt(this.pos.x, this.pos.z, this.pos.y);
    if (pool && this.pos.y < pool.level + 0.06) {
      this.pos.y = pool.level + 0.06;
      this.vel.y = Math.max(0, this.vel.y);
      // Held down, the water takes one in after all.
      if (input.held.has('sit') && pool.level - h > 2) {
        this.pos.y = pool.level - 1.2;
        this.mode = 'swim';
        this.plunge(pool.level);
        this.vel.y = -5;
        this.float = 0;
        return;
      }
    } else if (this.pos.y <= h + 0.04) {
      this.pos.y = h;
      this.vel.y = 0;
      this.mode = 'ground';
      this.jumps = 0;
      g.vfx.ring(A.copy(this.pos).setY(h + 0.1), VIOLET, 2.6, 0.45);
      return;
    }
    // The void answers every footfall like still water.
    if ((this.ripple -= dt * (0.7 + this.speed * 0.28)) < 0) {
      this.ripple = 1;
      g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.02), VIOLET, 0.8 + this.speed * 0.06, 0.75);
    }
  }

  private fly(dt: number, mx: number, mz: number, mag: number) {
    const { g } = this;
    const { input, world, state } = g;
    if (state.s.realm === 1) {
      this.spirit -= dt * 1.7;
      if (this.spirit <= 0) {
        this.spirit = 0;
        this.mode = 'air';
        this.jumps = 1;
        bus.emit('toast', 'Your spirit is spent. Hold jump to glide down', 'warn');
        return;
      }
    } else this.spirit = Math.min(state.maxSpirit, this.spirit + 3 * (state.blessed('azuredragon') ? 1.4 : 1) * (state.hero.id === 'moon' ? 1.35 : 1) * (state.gift('river') ? 1.15 : 1) * dt);
    const top = this.flySpeed;
    // Flying follows the eye: look up to climb, down to dive.
    const climb = -Math.sin(g.cam.pitch - 0.2) * input.my;
    const level = Math.sqrt(1 - Math.min(0.8, climb * climb));
    let vy = climb * top * 1.05;
    if (input.held.has('jump')) vy += top * 0.45;
    if (this.lifted) vy += 13;
    A.set(mx * top * level, vy, mz * top * level);
    const k = mag > 0.1 ? 1.9 : 1.5;
    this.vel.x = damp(this.vel.x, A.x, k, dt);
    this.vel.y = damp(this.vel.y, A.y, k * 1.25, dt);
    this.vel.z = damp(this.vel.z, A.z, k, dt);
    if (mag > 0.1) {
      const w = Math.atan2(mx, mz);
      const d = angleDelta(this.yaw, w);
      this.bank = damp(this.bank, clamp(-d * 1.1, -0.75, 0.75), 4, dt);
      this.yaw = dampAngle(this.yaw, w, 3.6, dt);
    } else this.bank = damp(this.bank, 0, 4, dt);
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.pos.addScaledVector(this.dashV, dt);
    }
    this.pos.addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z);
    const edge = HALF + 420;
    if (r > edge) {
      this.pos.x *= edge / r;
      this.pos.z *= edge / r;
    }
    this.pos.y = Math.min(this.pos.y, 1150);
    world.collide(this.pos, 0.6);
    const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 1.5);
    if (this.pos.y < h) this.pos.y = h;
    // Rising blades are never pulled back down, so take-off always clears the ground.
    if (this.pos.y < h + 0.5 && this.vel.y < 1.5) {
      const sink = this.vel.y < -3 && climb < -0.12;
      const wet = world.onWater ? world.waterAt(this.pos.x, this.pos.z, this.pos.y) : null;
      if (wet) {
        // A steep dive goes on below; otherwise the sword hovers over the water.
        if (climb < -0.34 && wet.level - world.ground(this.pos.x, this.pos.z, this.pos.y, true) > 2) {
          this.pos.y = wet.level - 1.4;
          this.mode = 'swim';
          this.plunge(wet.level);
          this.vel.multiplyScalar(0.45);
          this.vel.y = -8;
          this.float = 0;
          this.lie = this.quick = 1;
          this.sprint = 2;
          return;
        }
        this.pos.y = h + 0.5;
        this.vel.y = Math.max(0, this.vel.y);
        if (this.speed > 9 && (this.wake2 -= dt) < 0) {
          this.wake2 = 0.12;
          world.ripple(this.pos.x, this.pos.z, 0.7);
          g.vfx.burst(A.copy(this.pos).setY(h + 0.05), '#eafcff', { n: 14, speed: 2.6, up: 2.3, size: 0.07, life: 0.5, spread: 0.6, grav: 1 });
        }
        this.speed = this.vel.length();
        return;
      }
      this.pos.y = h + 0.5;
      this.vel.y = Math.max(0, this.vel.y);
      if ((sink || mag < 0.1) && h > 15) {
        this.pos.y = h;
        this.mode = 'ground';
        this.jumps = 0;
        g.vfx.ring(A.copy(this.pos).setY(h + 0.1), '#d8f6ee', 3, 0.45);
        return;
      }
    }
    if (this.pos.y < 10) this.pos.y = damp(this.pos.y, 10, 5, dt);
    this.speed = this.vel.length();
    if (this.speed > top * 0.55 && rnd.chance(dt * 26)) {
      B.copy(this.vel).normalize();
      g.vfx.mote(this.pos.x + B.x * 14 + rnd.range(-7, 7), this.pos.y + B.y * 14 + rnd.range(-3, 5), this.pos.z + B.z * 14 + rnd.range(-7, 7), '#f2fbff', 0.14, 0.8, 0);
    }
  }

  private place(dt: number) {
    const q = this.human.group;
    const fly = this.mode === 'fly';
    const swim = this.mode === 'swim';
    if (!fly && !swim) this.bank = damp(this.bank, 0, 8, dt);
    q.position.copy(this.pos);
    q.visible = this.gone <= 0 && !this.g.photo.hide;
    q.rotation.order = 'YXZ';
    const pitch = fly ? clamp(-this.vel.y / Math.max(20, this.flySpeed), -0.6, 0.6) * 0.75 : swim ? this.tilt : 0;
    q.rotation.set(lerp(q.rotation.x, pitch, 1 - Math.exp(-(swim ? 5 : 7) * dt)), this.facing.to(this.yaw, 26, 26, dt) + turnOf(this.human.arm ?? 'sword', this.act?.name, this.act?.t ?? 0) + whirlOf(this.whirl), this.bank);
    this.afloat = damp(this.afloat, swim ? 1 : 0, 9, dt);
    if (this.afloat > 0.01) {
      // A swimmer turns about the middle of the body, not about the feet.
      A.set(0, 0.95, 0).applyEuler(q.rotation);
      q.position.x -= A.x * this.afloat;
      q.position.y += (0.95 - A.y) * this.afloat;
      q.position.z -= A.z * this.afloat;
    }
    const beast = this.riding ? this.g.pets.carry(dt, this.pos, q.rotation.y, this.speed, this.mode === 'air') : null;
    // Its body may still be on the way, or gone.
    if (this.riding && !beast) this.dismount();
    this.perch = damp(this.perch, beast ? 1 : 0, 11, dt);
    if (beast) {
      q.rotation.x = beast.lean * 0.55;
      // One sits on the bones below the hips.
      this.saddle.copy(this.human.rig.bones.hips.position).sub(D.set(0, 0.1, 0)).applyEuler(q.rotation).negate().add(beast.seat).sub(this.pos);
    }
    if (this.perch > 0.01) q.position.addScaledVector(this.saddle, this.perch);
    q.updateMatrixWorld(true);
    const { act, art } = this;
    this.aura.update(dt, { name: act?.name, t: act?.t ?? 1, at: art?.at, held: art?.from === 'blade' || art?.from === 'hand', ride: fly ? this.speed : 0 });
  }
}

/** A cut has to be longer to go through something bigger. */
const e_ = (e: Enemy | null) => (e ? Math.min(5, e.radius * 1.4) : 0);
/** Whether a spot lies inside the turf or rock of a floating isle. */
const inRock = (q: (typeof ISLES)[number], x: number, y: number, z: number) => {
  if (overIsle(q, x, z)) {
    const top = turfAt(q, x, z);
    if (y < top + 0.35 && y > top - 1.6) return true;
  }
  const rock = rockAt(q, x, z);
  return !!rock && y > rock[0] && y < rock[1] + 0.3;
};

/** Whether a wall, a post or a trunk stands within a hand's breadth of a spot. */
const walled = (near: Solid[], x: number, y: number, z: number) =>
  near.some((s) => {
    if (y < s.y0 || y > s.y1) return false;
    const dx = x - s.x;
    const dz = z - s.z;
    if (s.hd === 0) return Math.hypot(dx, dz) < s.hw + 0.25;
    const c = Math.cos(s.rot);
    const n = Math.sin(s.rot);
    return Math.abs(dx * c - dz * n) < s.hw + 0.25 && Math.abs(dx * n + dz * c) < s.hd + 0.25;
  });
/** Metres between two who talk. */
const APART = 1.35;

/** Third-person camera: orbits, avoids hills, widens with speed. */
export class CamRig {
  yaw = 0.2;
  pitch = 0.2;
  dist = 6.4;
  private d = 6.4;
  /** What it looks at: the hero, or for a moment after a step the way there. */
  focus = new THREE.Vector3();
  /** Widens the view for a moment, 0 to 1. */
  punch = 0;
  /** A jolt as a blow is let go, 0 to 1: the view springs open and closes again. */
  kick = 0;
  private stageK = 0;
  private stageUp = 0;
  private up = 0;
  private stageT = 0;
  /** Steps back by `k` metres for a while and looks `up` metres higher, so that something great fits in the picture. */
  stage(k: number, up: number, sec: number) {
    this.stageK = k;
    this.stageUp = up;
    this.stageT = sec;
  }
  private wide = 58;
  /** In a fight the eye stands a little to the right of the hero, so that whoever is in front of him can be seen. */
  private beside = 0;
  /** How far the eye has risen with somebody on the back of a beast. */
  private mount = 0;
  /** How far the mouse has just been flicked, to look to another enemy. */
  private flick = 0;
  private flicked = 0;
  private hard = true;
  private shakeT = 0;
  /** When set, the camera frames a conversation partner instead. */
  talk: THREE.Object3D | null = null;
  /** How tall that one is, sitting or standing, against a grown man on his feet. */
  private tall = 1;
  /** From where: the turn round the one who speaks, how far off, and on which side of the picture they stand. */
  private spot = { turn: 0, back: 2.3, way: 1 };
  private glow = 0;
  private close = false;
  /** Metres to the face the camera looks at, or to the hero. */
  sharp = 5.5;
  constructor(private g: Game, public cam: THREE.PerspectiveCamera) {}
  snap() {
    this.hard = true;
  }
  /** Turns to somebody who speaks and will look towards `front`: before the face, with nobody's back and no post in between. */
  face(who: THREE.Object3D, front: number, tall: number, close = false) {
    if (this.talk === who) return;
    [this.talk, this.tall, this.close] = [who, tall, close];
    const { g } = this;
    const at = who.getWorldPosition(new THREE.Vector3());
    const p = g.player.pos;
    const h = Math.max(Math.hypot(p.x - at.x, p.z - at.z), 0.01);
    // The hero makes room first.
    const far = Math.max(h, APART) / h;
    const crowd = [{ x: at.x + (p.x - at.x) * far, z: at.z + (p.z - at.z) * far }];
    for (const s of [...g.folk.list.filter((q) => q.shown), ...g.partners.list.filter((q) => q.human.group.visible)]) if (s.human.group !== who && Math.hypot(s.pos.x - at.x, s.pos.z - at.z) < 5) crowd.push(s.pos);
    const near = g.world.solidsNear(at, 3.6);
    const y = at.y + 0.12 + 1.48 * tall;
    const portrait = this.cam.aspect < 1;
    let best = -Infinity;
    for (const [back, less] of close ? [[1.55, 0], [1.9, 0.2]] : portrait ? [[2.9, 0], [2.4, 0.3]] : [[2.3, 0], [1.9, 0.36]]) for (const side of [0.36, 0.55, 0.78, 1.05]) for (const way of [1, -1]) {
      const turn = front + side * way;
      const [sx, sz] = [Math.sin(turn), Math.cos(turn)];
      let good = -side - less - (way < 0 ? 0.1 : 0);
      for (const o of crowd) {
        // As the camera would see them: how far off, and how far beside the face.
        const [dx, dz] = [o.x - at.x - sx * back, o.z - at.z - sz * back];
        const off = -(dx * sx + dz * sz);
        if (off < 0.12 || off > back - 0.15) continue;
        good -= clamp((Math.atan2(0.46, off) + 0.16 - Math.atan2(Math.abs(dx * sz - dz * sx), off)) * 4, 0, 3);
      }
      for (let q = 0.6; q <= back + 0.2; q += 0.2) if (walled(near, at.x + sx * q, y, at.z + sz * q) || g.world.hf.at(at.x + sx * q, at.z + sz * q) + 0.3 > y) {
        good -= 4;
        break;
      }
      if (good > best) [best, this.spot] = [good, { turn, back, way }];
    }
  }
  update(dt: number) {
    const { g, cam } = this;
    const p = g.player;
    const i = g.input;
    const watch = this.talk ? null : p.lock;
    this.flicked -= dt;
    if (watch) {
      // The eye stays on one enemy. A flick to the side finds the next.
      this.flick = damp(this.flick, 0, 9, dt) + i.lookX;
      if (Math.abs(this.flick) > 0.42 && this.flicked <= 0) {
        p.shift(Math.sign(this.flick));
        [this.flick, this.flicked] = [0, 0.35];
      }
      const [dx, dz] = [watch.pos.x - p.pos.x, watch.pos.z - p.pos.z], d = Math.hypot(dx, dz);
      if (d > 0.5) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 7 * smooth(0.5, 3, d), dt);
      const drop = Math.atan2(this.focus.y - watch.pos.y - watch.radius, Math.max(3, d));
      this.pitch = damp(this.pitch, clamp(0.24 + drop * 0.5, -0.4, 0.9), 2.2, dt);
    } else this.yaw -= i.lookX;
    this.pitch = clamp(this.pitch + i.lookY * 0.8, -0.72, 1.2);
    this.dist = clamp(this.dist + i.zoom * 0.7, 3.2, 14);
    const fly = p.aloft;
    // Without a mouse to steer it, the view drifts round behind the runner.
    if (!i.locked && i.lookIdle > 1.3 && Math.abs(i.mx) > 0.15 && i.my > -0.3) this.yaw = dampAngle(this.yaw, p.yaw, fly ? 0.9 : 0.7, dt);
    const portrait = cam.aspect < 1;
    const swim = p.mode === 'swim';
    this.stageT -= dt;
    const want = this.dist + (this.stageT > 0 ? this.stageK : 0) + (g.arts.giant ? 4 : 0) + (p.mode === 'fly' ? 2.4 : fly ? 1.4 : 0) + 1.1 * this.beside + (p.mode === 'sit' ? -1.2 : 0) + (swim ? 0.6 : 0) + 2.1 * this.mount + (portrait ? 1.2 : 0) + g.enemies.bossNear * 2.5;
    this.d = this.hard ? want : damp(this.d, want, 3, dt);
    this.mount = damp(this.mount, p.riding ? 1 : 0, 4, dt);
    A.copy(p.pos).setY(p.pos.y + (p.mode === 'sit' ? 0.9 : swim ? 1.15 : 1.5) + 0.95 * this.mount);
    if (this.hard) this.focus.copy(A);
    else {
      this.focus.x = damp(this.focus.x, A.x, fly || this.punch > 0 ? 14 : 17, dt);
      this.focus.z = damp(this.focus.z, A.z, fly || this.punch > 0 ? 14 : 17, dt);
      this.focus.y = damp(this.focus.y, A.y, fly || swim || this.punch > 0 ? 13 : 9, dt);
    }
    if (this.talk) {
      this.talk.getWorldPosition(B);
      const { turn, back, way } = this.spot;
      C.set(B.x + Math.sin(turn) * back, B.y + 0.12 + 1.48 * this.tall, B.z + Math.cos(turn) * back);
      cam.position.lerp(C, 1 - Math.exp(-6 * dt));
      B.y += (portrait ? 1.22 : 1.38) - 1.5 * (1 - this.tall);
      cam.lookAt(B);
      this.sharp = cam.position.distanceTo(B);
      if (!portrait) cam.rotateY(-0.16 * way);
      this.wide = cam.fov = damp(cam.fov, portrait ? 44 : 36, 6, dt);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      this.hard = false;
      // As on a stage: a lamp a little above and beside the lens.
      this.glow = damp(this.glow, lerp(this.close ? 0.36 : 0.26, 0.22, U.uNight.value), 4, dt);
      A.set(0.9 * way, 0.55, 0).applyQuaternion(cam.quaternion).add(cam.position);
      g.world.key = { x: A.x, y: A.y, z: A.z, r: 5.4, c: [1.15 * this.glow, this.glow, 0.82 * this.glow] };
      return;
    }
    this.glow = 0;
    this.sharp = 5.5;
    g.world.key = null;
    const cp = Math.cos(this.pitch);
    B.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    let d = this.d;
    // Pull in rather than clip through a slope or a wall.
    const near = g.world.solidsNear(this.focus, this.d);
    const fight = p.mode === 'ground' || p.mode === 'air' ? p.calm < 4 || !!p.lock : false;
    this.beside = damp(this.beside, fight && !portrait && !this.hard ? 1 : 0, fight ? 2.6 : 1.4, dt);
    // Aside, unless a wall is there.
    let aside = 0.72 * this.beside;
    while (aside > 0.05 && walled(near, this.focus.x - Math.cos(this.yaw) * aside, this.focus.y, this.focus.z + Math.sin(this.yaw) * aside)) aside -= 0.18;
    aside = Math.max(0, aside);
    this.focus.x -= Math.cos(this.yaw) * aside;
    this.focus.z += Math.sin(this.yaw) * aside;
    const isles = ISLES.filter((q) => Math.abs(this.focus.y - q.top) < 220 && Math.hypot(this.focus.x - q.x, this.focus.z - q.z) < q.r * 1.15 + this.d);
    for (let k = 1; k <= 16; k++) {
      const q = (this.d * k) / 16;
      const x = this.focus.x + B.x * q;
      const y = this.focus.y + B.y * q;
      const z = this.focus.z + B.z * q;
      if (walled(near, x, y, z) || g.world.hf.at(x, z) + 0.35 > y || isles.some((q) => inRock(q, x, y, z))) {
        d = Math.max(1.3, q - this.d / 16);
        break;
      }
    }
    cam.position.copy(this.focus).addScaledVector(B, d);
    const gh = g.world.hf.at(cam.position.x, cam.position.z) + 0.4;
    if (cam.position.y < gh) cam.position.y = gh;
    // Either in the water or out of it, never half and half.
    const pool = g.world.waterAt(cam.position.x, cam.position.z, cam.position.y);
    if (pool) {
      const under = swim && p.sunk && p.wet > 2.1;
      cam.position.y = under ? Math.min(cam.position.y, pool.level - 0.42) : Math.max(cam.position.y, pool.level + 0.36);
    }
    this.shakeT += dt * 34;
    const sh = g.shake * g.shake;
    cam.position.x += Math.sin(this.shakeT * 1.1) * sh * 0.5;
    cam.position.y += Math.sin(this.shakeT * 1.7 + 1) * sh * 0.5;
    this.up = damp(this.up, this.stageT > 0 ? this.stageUp : 0, 3.2, dt);
    // However great the thing up there is, the hero stays in the picture.
    const room = Math.max(0, cam.position.distanceTo(this.focus) * 0.4 - 1.75);
    C.copy(this.focus).setY(this.focus.y + 0.25 + Math.min(this.up, room));
    cam.lookAt(C);
    // It is only lent to the picture: what follows the hero stays with the hero.
    this.focus.x += Math.cos(this.yaw) * aside;
    this.focus.z -= Math.sin(this.yaw) * aside;
    const base = portrait ? 72 : 58;
    this.wide = damp(this.wide, base + clamp((p.speed - 7) / 40) * 20, this.hard ? 99 : 3, dt);
    this.punch = Math.max(0, this.punch - dt * 2.6);
    this.kick = Math.max(0, this.kick - dt * 3.4);
    cam.fov = this.wide + 24 * this.punch * this.punch + 5.5 * this.kick * this.kick;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.hard = false;
  }
}
