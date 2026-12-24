import * as THREE from 'three';
import { angleDelta, clamp, damp, dampAngle, Facing, rnd, smooth, TAU } from '../core/math';
import { bus } from '../core/state';
import { WONDERS } from '../data/content';
import { CAST, TOWNS, type Townsman } from '../data/folk';
import { FIGURES } from '../entities/figure';
import { LASTS, type Gesture } from '../entities/gestures';
import { Humanoid, type Act, type Mode } from '../entities/humanoid';
import type { Game } from '../game';
import { propMat, U } from '../world/materials';
import { STROKE } from '../world/settlement';
import type { Choice } from './partners';
import { nearLens } from './player';

/** Metres at which people are made, are seen, and are drawn every frame. */
const [MAKE, SEEN, CLOSE] = [135, 112, 24];
/** Gestures that go on and on. Between bouts of work the hands rest, for this many seconds. */
const BOUTS: Partial<Record<Gesture, { times: [number, number]; rest: [number, number] }>> = {
  sort: { times: [2, 5], rest: [2, 6] }, broom: { times: [4, 8], rest: [1.2, 3] }, hoe: { times: [3, 6], rest: [1.5, 4] }, stir: { times: [4, 9], rest: [1, 3] },
  drink: { times: [1, 1], rest: [4, 11] }, rod: { times: [99, 99], rest: [0, 0] }, punt: { times: [99, 99], rest: [0, 0] },
};
/** What people hold on to while the work rests: the first moment of it, or something easier. */
const RESTS: Partial<Record<Gesture, Gesture>> = { broom: 'prop', hoe: 'prop', stir: 'stir', drink: 'drink' };
const [A, B] = [new THREE.Vector3(), new THREE.Vector3()];

/** Children who run round something after each other. */
class Ring {
  /** Where the first of them should be by now, which way round they go, and seconds until they stop or start. */
  a = rnd.range(0, TAU);
  dir = 1;
  run = true;
  private t = rnd.range(6, 14);
  readonly kids: Soul[] = [];
  update(dt: number) {
    if (this.kids.some((k) => k.speaking)) return;
    this.t -= dt;
    if (this.t < 0) {
      this.run = !this.run;
      this.t = this.run ? rnd.range(9, 18) : rnd.range(4, 8);
      if (this.run && rnd.chance(0.5)) this.dir *= -1;
    }
    if (this.run) this.a += (this.dir * dt * this.kids[0].def.pace!) / this.kids[0].def.ring!.r;
  }
}

/** Somebody of the towns, at work, on a round, or playing. */
export class Soul {
  pos = new THREE.Vector3();
  yaw: number;
  private facing = new Facing();
  human!: Humanoid;
  /** Being spoken to. */
  speaking = false;
  shown = false;
  /** Against a grown man on his feet. */
  readonly tall: number;
  private n = 0;
  private dir = 1;
  private stay: number;
  private act: (Act & { d: number; left: number }) | null = null;
  private rest = rnd.range(0, 3);
  /** Seconds for which the eyes stay on whoever passes, and until they turn that way again. */
  private eyes = 0;
  private bored = rnd.range(0, 3);
  private stuck = 0;
  private late = 0;
  /** 1 out in the street, 0 at home. */
  private out = 1;
  private readonly dusk = rnd.range(0.35, 0.7);
  hailed = -99;
  private line: THREE.Mesh | null = null;
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 0.7);

  constructor(private g: Game, readonly def: Townsman, private ring: Ring | null) {
    const at = def.round[0];
    this.pos.set(at.x, 47, at.z);
    this.yaw = at.turn ?? rnd.range(0, TAU);
    this.stay = (at.stay ?? 0) * rnd.range(0.2, 1);
    this.tall = def.figure === 'child' ? 0.68 : def.seat ? 0.76 : 1;
    this.close = !!at.inside;
    ring?.kids.push(this);
  }
  /** Made ready the first time somebody comes near. */
  rise() {
    const { def, g } = this;
    const h = new Humanoid({ female: def.figure === 'trader' || def.figure === 'maiden', robe: def.dye, trim: '#c9b48a', inner: '#efe6d2', hair: '#2a211c', eye: '#4a3a2c', style: 'knot', figure: def.figure }, def.tool ?? 'none', { outline: false, mild: true });
    // Dyes come from roots and leaves: a good part of the colour is grey.
    const dye = h.rig.fx.uDye.value.set(def.dye);
    const grey = dye.r * 0.3 + dye.g * 0.59 + dye.b * 0.11;
    dye.lerp(new THREE.Color(grey, grey, grey), 0.42).multiplyScalar(1.3);
    const child = def.figure === 'child';
    h.group.scale.setScalar((child ? 0.66 : 1) * (def.size ?? 1));
    if (child) h.rig.bones.head.scale.setScalar(1.34);
    if (def.load) h.bear(...def.load);
    h.draw(!!def.tool);
    if (def.tool === 'rod') {
      this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 3).translate(0, -0.5, 0), propMat);
      const lure = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: '#d8432f' }));
      lure.name = 'lure';
      g.scene.add(this.line, lure);
    }
    const { world } = g;
    this.pos.y = world.ground(this.pos.x, this.pos.z, 48.3);
    if (def.edge) {
      // Out to where the planks end, and down on them with the legs over the edge.
      const [dx, dz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      const y = this.pos.y;
      for (let i = 0; i < 400 && Math.abs(world.ground(this.pos.x, this.pos.z, y + 0.3) - y) < 0.5; i++) this.pos.set(this.pos.x + dx * 0.1, y, this.pos.z + dz * 0.1);
      this.pos.set(this.pos.x - dx * 0.42, y - def.seat!, this.pos.z - dz * 0.42);
    }
    g.scene.add(h.group);
    this.human = h;
  }

  /** What they answer with: turned to the hero, and a gesture. */
  attend(name: Gesture) {
    this.speaking = true;
    this.gesture(name);
  }
  gesture(name: Gesture) {
    if (this.def.tool || this.def.load) return;
    this.act = { name, t: 0, d: LASTS[name], left: 0 };
  }

  /** `at` is where the picture is taken from, or what it is taken of. Without a hero nobody turns a head. */
  update(dt: number, at: THREE.Vector3, hero: boolean) {
    const { g, def, pos } = this;
    const h = this.human;
    if (def.afloat && g.world.punt) this.ride();
    const d = Math.hypot(at.x - pos.x, at.z - pos.z);
    const p = g.player;
    // At nightfall some go home, but not under somebody's eyes.
    const away = def.home && U.uNight.value > this.dusk;
    if (d > 13 || !hero) this.out = clamp(this.out + (away ? -dt : dt) * 0.6);
    const on = d < SEEN && this.out > 0 && !(def.afloat && !g.world.punt);
    if (on !== h.group.visible) {
      h.group.visible = on;
      if (this.line) this.line.visible = g.scene.getObjectByName('lure')!.visible = on;
    }
    this.shown = on;
    if (!on) return;
    // Those far off move a little less often.
    this.late += dt;
    if (this.late < (d < CLOSE ? 0 : d < 55 ? 0.03 : 0.047)) return;
    dt = Math.min(this.late, 0.1);
    this.late = 0;

    let speed = 0;
    let mode: Mode = def.seat ? 'bench' : 'ground';
    const [dx, dz] = [p.pos.x - pos.x, p.pos.z - pos.z];
    const near = hero ? Math.hypot(dx, dz) : 99;
    if (def.afloat) speed = 0;
    else if (this.speaking) this.face(near);
    else if (this.ring) speed = this.play(dt);
    else if (def.round.length > 1) speed = this.walk(dt, near);
    else if (def.round[0].turn !== undefined) this.yaw = dampAngle(this.yaw, def.round[0].turn, 3, dt);
    if (speed) {
      const [x, z] = [pos.x, pos.z];
      pos.x += Math.sin(this.yaw) * speed * dt;
      pos.z += Math.cos(this.yaw) * speed * dt;
      g.world.collide(pos, 0.34);
      this.stuck = Math.hypot(pos.x - x, pos.z - z) < speed * dt * 0.3 ? this.stuck + dt : 0;
    }
    if (!def.edge && !def.afloat) {
      const y = g.world.ground(pos.x, pos.z, pos.y + 0.5);
      pos.y = Math.abs(y - pos.y) > 1.2 ? y : damp(pos.y, y, 14, dt);
    }
    this.busy(dt, speed);

    // A glance at whoever comes near, now and then again.
    this.bored -= dt;
    this.eyes -= dt;
    const side = angleDelta(this.yaw, Math.atan2(dx, dz));
    if (near < 6.5 && this.bored < 0 && !this.ring) [this.eyes, this.bored] = [rnd.range(2, 4.5), rnd.range(6, 14)];
    const eye = pos.y + 1.55 * this.tall * (def.figure === 'child' ? 0.95 : 1);
    const look: [number, number] | null = hero && Math.abs(side) < 1.9 && (this.speaking || (this.eyes > 0 && near < 9)) ? [side, Math.atan2(eye - p.pos.y - 1.5, Math.max(near, 0.6))] : null;

    h.group.position.copy(pos);
    h.group.rotation.y = this.facing.to(this.yaw, 14, 8, dt);
    const eyes = g.cam.cam;
    eyes.getWorldDirection(B);
    if (d > 9 && B.x * (pos.x - eyes.position.x) + B.z * (pos.z - eyes.position.z) < -4) {
      h.rig.mesh.castShadow = h.weapon.castShadow = false;
      return;
    }
    const child = def.figure === 'child';
    h.animate(dt, { mode, speed: child ? speed / 0.66 : speed, act: this.act, ground: def.seat || def.afloat || child || d > CLOSE ? undefined : this.under, look, high: def.seat });
    const shade = d < 48;
    h.rig.mesh.castShadow = h.weapon.castShadow = shade;
    h.rig.fade(Math.max(1 - smooth(0, 1, this.out), hero ? nearLens(g, pos) * (this.speaking ? 0 : 1) : 0));
    if (this.line) this.cast();
  }

  /** Turns to the hero, as far as the counter lets them. */
  private face(near: number) {
    if (!this.def.seat && near > 0.2) this.yaw = dampAngle(this.yaw, this.front, 5, 1 / 60);
  }
  readonly close: boolean;
  /** Where the face is turned once they speak. Those who sit only turn the head. */
  get front(): number {
    const { def, pos } = this;
    const p = this.g.player.pos;
    const to = Math.atan2(p.x - pos.x, p.z - pos.z);
    if (def.seat || def.afloat) return this.yaw + clamp(angleDelta(this.yaw, to), -1, 1) * 0.5;
    const home = def.round.length > 1 || this.ring ? undefined : def.round[0].turn;
    return home === undefined ? to : home + clamp(angleDelta(home, to), -0.9, 0.9);
  }

  /** One round of work after another, or talk with the hands. */
  private busy(dt: number, speed: number) {
    const { def } = this;
    const a = this.act;
    if (def.afloat) {
      // The strokes keep time with the boat.
      this.act = { name: 'punt', t: this.g.world.punt!.phase, d: STROKE, left: 9, loop: true };
      return;
    }
    if (speed > 0.05) {
      const way = def.gait ?? (def.work && RESTS[def.work]);
      if (way && a?.name !== way) this.act = { name: way, t: 0, d: 1, left: 0, loop: true };
      else if (!way) this.act = null;
      return;
    }
    if (def.gait && def.tool !== 'none') {
      if (def.load?.[0] !== 'basket' || !a || a.name === def.gait) {
        this.act = { name: def.gait, t: 0, d: 1, left: 0, loop: true };
        if (def.load?.[0] !== 'basket') return;
      }
    }
    if (a && a.d > 1) {
      if (this.speaking && a.loop && def.work === a.name) a.left = 0;
      a.t += dt / a.d;
      if (a.t < 1) return;
      if (a.left-- > 0) {
        a.t -= 1;
        return;
      }
      const bout = def.work && BOUTS[def.work];
      this.rest = this.speaking ? rnd.range(1.4, 3) : bout ? rnd.range(...bout.rest) : rnd.range(2, 7);
      const hold = a.loop && RESTS[a.name as Gesture];
      this.act = hold ? { name: hold, t: 0, d: 1, left: 0, loop: true } : null;
    }
    this.rest -= dt;
    if (this.rest > 0) return;
    if (this.speaking || (def.chats && !def.tool)) {
      if (!def.tool && !def.load) this.act = { name: rnd.pick(['chat', 'chat', 'tell'] as const), t: 0, d: rnd.range(2.6, 3.4), left: 0 };
      else this.rest = 2;
    } else if (def.work) {
      const q = BOUTS[def.work]!;
      this.act = { name: def.work, t: 0, d: LASTS[def.work] * rnd.range(0.95, 1.08), left: Math.round(rnd.range(...q.times)) - 1, loop: true };
    } else if (def.tool === 'spear') this.act = { name: 'sentry', t: 0, d: 1, left: 0, loop: true };
  }

  /** From place to place, round whoever stands in the way. */
  private walk(dt: number, near: number): number {
    const { round, loop, pace = 1.15 } = this.def;
    const { pos, g } = this;
    const on = () => {
      if (loop) this.n = (this.n + 1) % round.length;
      else {
        if (!round[this.n + this.dir]) this.dir *= -1;
        this.n += this.dir;
      }
      this.stuck = 0;
    };
    const here = round[this.n];
    if (this.stay > 0) {
      if (here.turn !== undefined) this.yaw = dampAngle(this.yaw, here.turn, 4, dt);
      this.stay -= dt;
      if (this.stay <= 0) on();
      return 0;
    }
    const [dx, dz] = [here.x - pos.x, here.z - pos.z];
    const d = Math.hypot(dx, dz);
    if (d < (here.stay ? 0.2 : 0.8) || this.stuck > 1.4) {
      if (here.stay) this.stay = here.stay * rnd.range(0.8, 1.25);
      else on();
      this.stuck = 0;
      return here.stay ? 0 : pace * 0.8;
    }
    let to = Math.atan2(dx, dz);
    if (near < 2.1) {
      // A step to the side for the hero.
      const q = angleDelta(to, Math.atan2(g.player.pos.x - pos.x, g.player.pos.z - pos.z));
      if (Math.abs(q) < 1) to += (q > 0 ? -1 : 1) * (1.15 - Math.abs(q)) * smooth(2.1, 1, near);
    }
    this.yaw = dampAngle(this.yaw, to, 4.2, dt);
    return Math.min(pace, here.stay ? 0.3 + d * 1.5 : 9) * clamp(Math.cos(angleDelta(this.yaw, to)), 0.12, 1);
  }

  /** Round and round, and a rest in between with a good deal of waving. */
  private play(dt: number): number {
    const ring = this.ring!, { pos } = this, q = this.def.ring!;
    const most = Math.max(...ring.kids.map((k) => k.def.ring!.lag));
    const lag = ring.dir > 0 ? q.lag : most - q.lag;
    const a = ring.a - ring.dir * lag;
    const [x, z] = [q.x + Math.cos(a) * q.r, q.z + Math.sin(a) * q.r];
    const [dx, dz] = [x - pos.x, z - pos.z];
    const d = Math.hypot(dx, dz);
    if (!ring.run && d < 0.5) {
      const pal = ring.kids.find((k) => k !== this);
      if (pal) this.yaw = dampAngle(this.yaw, Math.atan2(pal.pos.x - pos.x, pal.pos.z - pos.z), 6, dt);
      if (!this.act && rnd.chance(dt * 0.8)) this.gesture(rnd.pick(['wave', 'tell', 'chat'] as const));
      return 0;
    }
    this.act = null;
    // Always a little ahead of where they are, so that nobody cuts the corner.
    this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
    if (this.stuck > 0.8) {
      pos.x += dx * dt * 2;
      pos.z += dz * dt * 2;
    }
    return d < 0.25 ? 0 : clamp(d * 2.4, 0.4, this.def.pace! * 1.35);
  }

  /** The boatman stands where the punt carries him. */
  private ride() {
    const { root } = this.g.world.punt!;
    root.updateWorldMatrix(true, false);
    this.pos.set(-0.24, 0.17, 2.02).applyMatrix4(root.matrixWorld);
    this.yaw = root.rotation.y;
    A.set(0, 0, 1).applyQuaternion(root.quaternion);
    this.yaw = Math.atan2(A.x, A.z);
  }
  /** The line hangs from the tip of the rod. */
  private cast() {
    const lure = this.g.scene.getObjectByName('lure')!, line = this.line!;
    this.human.weapon.updateWorldMatrix(true, false);
    A.set(0, 2.46, 0).applyMatrix4(this.human.weapon.matrixWorld);
    line.position.copy(A);
    line.scale.y = 5.2 + Math.sin(this.g.time * 0.7) * 0.12;
    lure.position.copy(A).setY(A.y - line.scale.y);
  }
  /** Where the words hang that they call out. */
  readonly above = () => B.copy(this.pos).setY(this.pos.y + (this.def.edge ? 0.5 : 0) + 1.98 * this.tall);
}

/** The people of Jade Hollow and Cloudharbour. */
export class Folk {
  readonly list: Soul[] = [];
  private with: Soul | null = null;
  private ready = false;
  private quiet = 4;
  private readonly rings = new Map<string, Ring>();
  constructor(private g: Game) {
    for (const def of CAST) {
      const q = def.ring;
      const key = q && `${q.x} ${q.z}`;
      if (key && !this.rings.has(key)) this.rings.set(key, new Ring());
      this.list.push(new Soul(g, def, key ? this.rings.get(key)! : null));
    }
    void g.world.ready.then(() => (this.ready = true));
  }

  update(dt: number, at: THREE.Vector3, hero = true) {
    const { g } = this;
    if (this.with && !g.ui.talking) {
      this.with.speaking = false;
      this.with = null;
    }
    if (!this.ready || !TOWNS.some((t) => Math.hypot(at.x - t.x, at.z - t.z) < 80 + MAKE)) {
      for (const s of this.list) if (s.shown) s.update(dt, at, hero);
      return;
    }
    for (const r of this.rings.values()) r.update(dt);
    // One new face at a time, the nearest first, so that nobody notices them being painted.
    let next: Soul | null = null;
    let best = MAKE;
    for (const s of this.list) {
      if (s.human) {
        s.update(dt, at, hero);
        continue;
      }
      const d = Math.hypot(at.x - s.pos.x, at.z - s.pos.z);
      if (d < best && FIGURES[s.def.figure]) [next, best] = [s, d];
    }
    next?.rise();
    if (!hero) return;
    this.hail(dt);
    this.room();
  }

  /** Those who like to call out do it, one at a time. */
  private hail(dt: number) {
    const { g } = this;
    this.quiet -= dt;
    if (this.quiet > 0 || g.ui.talking) return;
    const p = g.player.pos;
    for (const s of this.list) {
      if (!s.shown || !s.def.hail || g.time - s.hailed < 45) continue;
      const d = s.pos.distanceTo(p);
      if (d > 7 || d < 1) continue;
      s.hailed = g.time;
      this.quiet = rnd.range(5, 9);
      g.ui.bark(s.above, rnd.pick(s.def.hail));
      if (rnd.chance(0.5) && !s.def.ring) s.gesture('wave');
      return;
    }
  }

  /** Nobody walks through anybody. */
  private room() {
    const p = this.g.player;
    if (p.mode !== 'ground' && p.mode !== 'air') return;
    for (const s of this.list) {
      if (!s.shown || s.def.edge || s.def.afloat || Math.abs(s.pos.y - p.pos.y) > 1.5) continue;
      const [dx, dz] = [p.pos.x - s.pos.x, p.pos.z - s.pos.z];
      const d = Math.hypot(dx, dz);
      if (d > 0.62 || d < 0.01) continue;
      const by = (0.62 - d) / d;
      const free = s.def.round.length > 1 || s.def.ring ? 0.6 : 0;
      p.pos.x += dx * by * (1 - free);
      p.pos.z += dz * by * (1 - free);
      s.pos.x -= dx * by * free;
      s.pos.z -= dz * by * free;
    }
  }

  /** Whoever is close enough to be spoken to. */
  near(p: THREE.Vector3): Soul | null {
    let best: Soul | null = null;
    let least = 2.9;
    for (const s of this.list) {
      if (!s.shown || Math.abs(s.pos.y - p.y) > 2) continue;
      const d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z);
      if (d < least) [best, least] = [s, d];
    }
    return best;
  }

  talk(s: Soul) {
    const { g } = this;
    if (g.player.mode === 'sit') return;
    const met = `met:${s.def.id}`;
    const first = !g.state.s.deeds.includes(met);
    if (first) g.state.s.deeds.push(met);
    this.with = s;
    s.attend(first && !s.def.seat ? 'bow' : 'chat');
    s.hailed = g.time;
    this.say(s, 0);
  }
  private say(s: Soul, i: number) {
    const { g } = this;
    const { def } = s;
    const st = g.state;
    const picks: Choice[] = [];
    if (def.lines[i + 1]) picks.push({ label: 'Go on', act: () => { s.gesture(rnd.pick(['chat', 'tell'] as const)); this.say(s, i + 1); } });
    if (def.serves) {
      const { what, say, gives } = def.serves;
      const fee = def.serves.for;
      picks.push({
        label: what, hint: `${fee} spirit stones`, tone: 'gold', off: st.count('stone') < fee,
        act: () => {
          if (!st.pay({ stone: fee })) return;
          bus.emit('toast', say, 'good');
          if (gives) {
            // They may want more than one.
            st.add(gives, 1);
            g.audio.play('pickup');
            return this.say(s, i);
          }
          st.s.hp = st.maxHp;
          g.player.spirit = st.maxSpirit;
          g.audio.play('breath');
          g.ui.closeTalk();
          g.vfx.burst(A.copy(g.player.pos).setY(g.player.pos.y + 1), '#ffe2b0', { n: 18, speed: 1.4, up: 1.6, grav: -0.8, size: 0.26, life: 1.1 });
        },
      });
    }
    if (def.trade) {
      const goods = def.trade === 'goods';
      picks.push({ label: goods ? 'Show me your goods' : 'I am looking for a berth', tone: 'gold', act: () => { g.ui.closeTalk(); g.ui.panels.trade(goods ? 'buy' : 'sail'); } });
    }
    picks.push({ label: 'Farewell', tone: 'dim', act: () => g.ui.closeTalk() });
    g.ui.talk(s, def.lines[i], picks);
    if (def.rumour?.[0] === i) this.tell(def.rumour[1]);
  }
  /** What people say about far places ends up on the map. */
  private tell(id: string) {
    const { g } = this;
    const s = g.state.s;
    const w = WONDERS.find((q) => q.id === id)!;
    if (s.found.includes(id) || s.deeds.includes(`heard:${id}`)) return;
    s.deeds.push(`heard:${id}`);
    g.audio.play('pickup');
    bus.emit('toast', `Marked on your map: ${w.name}`, 'good');
  }
}
