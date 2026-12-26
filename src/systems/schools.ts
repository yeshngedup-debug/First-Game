import * as THREE from 'three';
import { angleDelta, clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { FORMS, type Blow } from '../data/arts';
import type { Body } from '../data/content';
import type { Humanoid } from '../entities/humanoid';
import type { Arm } from '../entities/parts';
import type { Game } from '../game';
import type { Enemy } from './enemies';
import type { Fling, Flake } from './flakes';
import type { Missile } from './shapes';
import { stoneSpikes } from './shapes';
import { propMat } from '../world/materials';

/** What keeps somebody safe or makes them stronger for a while. */
export type Ward = 'iron' | 'bell' | 'might' | 'still';
/** Whoever fights: the player, or somebody else as this computer sees them. */
export interface Wielder {
  /** Nothing while somebody is too far off to be drawn. */
  human: Humanoid | null;
  pos: THREE.Vector3;
  yaw: number;
  hue: string;
  /** Only what the player does harms anybody here. What others do is settled on their own computers. */
  real: boolean;
  /** Metres to whoever watches. */
  far: number;
  /** Feet on the ground. */
  down: boolean;
  /** The enemy it is meant for, if there is one within so many metres. */
  goal(range: number): Enemy | null;
  /** Where it falls: on whoever it is meant for, or some way ahead. */
  spot(far: number): THREE.Vector3;
  /** Something good, which also reaches friends who stand near. */
  bless(kind: Ward | 'heal', much: number, within: number): void;
  /** Carries the body along, or puts it somewhere else. Others move as their own computers say. */
  dash(dir: THREE.Vector3, far: number, sec: number): void;
  blink(to: THREE.Vector3, yaw: number): void;
}
export interface Cue { t: number; f: () => void }
interface Field { t: number; dur: number; f: (t: number, dt: number) => void; end?: () => void }

const [A, B, C] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const UP = new THREE.Vector3(0, 1, 0);
const M = new THREE.Matrix4();
const BLACK = '#8a5cff', EARTH = '#d9d2bd', ICE = '#bfe8ff', FIRE = '#ff7a2a', LEAF = '#6fd06a', PETAL = '#ffb3c8';
const SWISH: Record<Arm, string> = { sword: 'swing', sabre: 'heavy', spear: 'thrust', fist: 'jab', twin: 'swing', fan: 'flare', flute: 'note', bow: 'twang' };
const ahead = (yaw: number, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));

/** The fighting of the eight kinds of weapon: what each blow and each art looks like, and whom it finds. */
/** Whom each kind of weapon calls. */
const CALLS: Partial<Record<Arm, Body>> = { spear: 'dragon', fan: 'phoenix', bow: 'phoenix', fist: 'whitetiger', twin: 'crane' };
export class Schools {
  private fields: Field[] = [];
  constructor(private g: Game) {}

  update(dt: number) {
    for (const f of [...this.fields]) {
      f.t += dt;
      f.f(f.t, dt);
      if (f.t < f.dur) continue;
      this.fields.splice(this.fields.indexOf(f), 1);
      f.end?.();
    }
  }
  /** Everything that goes on by itself ends. */
  rest() {
    const all = this.fields;
    this.fields = [];
    for (const f of all) f.end?.();
  }
  private field(dur: number, f: Field['f'], end?: () => void) {
    const { player } = this.g;
    this.fields.push({ t: 0, dur, f: player.carry(f), end: end && player.carry(end) });
  }

  // Small tools ---------------------------------------------------------------------------------------
  private say(w: Wielder, id: string, within = 44) {
    if (w.far < within) this.g.audio.play(id);
  }
  private floor(p: THREE.Vector3, y = 1.5) {
    return this.g.world.ground(p.x, p.z, p.y + y);
  }
  private feet(w: Wielder) {
    return w.pos.clone().setY(this.floor(w.pos, 0.6));
  }
  /** The picture jumps, less the further off it happens. */
  private shake(w: Wielder, k: number, at = w.pos, stop = 0) {
    const { g } = this;
    const near = clamp(1.25 - at.distanceTo(g.player.pos) / 34);
    g.shake = Math.max(g.shake, k * near);
    if (!w.real) return;
    g.cam.kick = Math.max(g.cam.kick, Math.min(1, k * 1.5));
    if (stop) g.hitstop = Math.max(g.hitstop, stop);
  }
  private hit(w: Wielder, e: Enemy, mult: number, heavy = false, way?: THREE.Vector3) {
    if (w.real && !e.dead) this.g.player.strike(e, mult, heavy, way);
  }
  private slow(w: Wielder, e: Enemy, pace: number, sec: number) {
    if (w.real) e.chill(e.boss ? Math.max(pace, 0.6) : pace, e.boss ? sec * 0.6 : sec);
  }
  /** Everybody round a point. */
  private round(w: Wielder, p: THREE.Vector3, r: number, mult: number, heavy = false) {
    const all = this.g.enemies.within(p, r);
    for (const e of all) this.hit(w, e, mult, heavy, heavy ? undefined : A.copy(e.pos).sub(p).setY(0.2).normalize());
    return all;
  }
  /** Everybody on a line that starts at `from`. */
  private line(w: Wielder, from: THREE.Vector3, dir: THREE.Vector3, len: number, wide: number, mult: number, heavy = false, met?: Set<Enemy>) {
    let n = 0;
    for (const e of [...this.g.enemies.all]) {
      if (e.dead || met?.has(e)) continue;
      const [x, z] = [e.pos.x - from.x, e.pos.z - from.z], along = x * dir.x + z * dir.z;
      if (along < -0.8 || along > len + e.radius || Math.abs(x * dir.z - z * dir.x) > wide + e.radius || Math.abs(e.center(A).y - from.y) > 3.4 + e.radius) continue;
      met?.add(e);
      this.hit(w, e, mult, heavy, dir);
      n++;
    }
    return n;
  }
  /** Everybody in front, `half` radians to either side. */
  private cone(w: Wielder, r: number, half: number, mult: number, heavy = false) {
    A.copy(w.pos).setY(w.pos.y + 1);
    let n = 0;
    for (const e of this.g.enemies.within(A, r)) {
      const near = e.pos.distanceTo(w.pos) <= e.radius + 1.1;
      if (!near && Math.abs(angleDelta(w.yaw, Math.atan2(e.pos.x - w.pos.x, e.pos.z - w.pos.z))) > half) continue;
      this.hit(w, e, mult, heavy, ahead(w.yaw, B));
      n++;
    }
    return n;
  }
  /** The shape of the body, left standing for a breath. */
  private image(w: Wielder, color: string, dur: number, by?: THREE.Matrix4) {
    if (w.human) this.g.arts.fx.image(w.human, color, dur, by);
  }
  /** Rings that stand across the way something went, one after another. */
  private hoops(from: THREE.Vector3, dir: THREE.Vector3, n: number, gap: number, r: number, grow: number, color: string, wait = 0.03) {
    for (let i = 0; i < n; i++) this.g.later(i * wait, () => this.g.vfx.ring(A.copy(from).addScaledVector(dir, 0.6 + i * gap), color, r + grow * i, 0.34, 0, dir));
  }
  private flakes(at: THREE.Vector3, kind: Flake, color: string, o: Fling) {
    this.g.vfx.flakes.fling(at, kind, color, o);
  }
  /** Air and dust from under the feet. */
  private gust(w: Wielder, k: number) {
    if (w.down) this.g.vfx.stroke.gust(this.feet(w), k, EARTH, Math.round(18 + 12 * k));
  }

  /** Lets something fly. It goes through everybody (`through`), or ends at the first, and may look for somebody on the way. */
  private fly(w: Wielder, kind: 'crescent' | 'orb' | Missile, o: {
    from: THREE.Vector3; dir: THREE.Vector3; speed: number; life: number; size: number; color?: string; roll?: number; r?: number; mult: number; heavy?: boolean;
    through?: boolean; seek?: Enemy | null; turn?: number; hug?: number; grow?: number; met?: (e: Enemy, at: THREE.Vector3) => void; end?: (at: THREE.Vector3) => void; each?: (at: THREE.Vector3, dt: number, left: number) => void;
  }) {
    const { g } = this;
    const met = new Set<Enemy>();
    const color = o.color ?? w.hue;
    const last = o.life;
    let done = false;
    g.vfx.shot(kind, {
      pos: o.from.clone(), dir: o.dir.clone().normalize(), speed: o.speed, life: o.life, color, size: o.size, roll: o.roll,
      step: (s, dt) => {
        if (done) return true;
        if (o.seek && !o.seek.dead) {
          // The nearer it is the harder it turns, or it would only circle whoever it looks for.
          const far = C.copy(o.seek.center(A)).sub(s.pos).length();
          s.dir.lerp(C.normalize(), 1 - Math.exp(-((o.turn ?? 8) + (1.7 * o.speed) / Math.max(0.8, far)) * dt)).normalize();
        }
        if (o.hug !== undefined) s.pos.y = lerp(s.pos.y, this.floor(s.pos) + o.hug, 1 - Math.exp(-12 * dt));
        if (o.grow) s.mesh.scale.setScalar(o.size * (1 + o.grow * (last - s.life)) * smooth(-0.01, 0.12, s.life));
        else if (o.through) s.mesh.scale.setScalar(o.size * smooth(-0.01, 0.14, s.life) * (0.5 + 0.5 * smooth(last, last - 0.1, s.life)));
        o.each?.(s.pos, dt, s.life);
        if (o.through) {
          for (const e of g.enemies.within(s.pos, o.r ?? 1.6)) {
            if (met.has(e)) continue;
            met.add(e);
            this.hit(w, e, o.mult, o.heavy, s.dir);
            o.met?.(e, s.pos);
          }
        } else {
          const e = g.enemies.touch(s.pos, o.r ?? 0.55);
          if (e) {
            done = true;
            this.hit(w, e, o.mult, o.heavy, s.dir);
            o.met?.(e, s.pos);
            o.end?.(s.pos);
            return true;
          }
        }
        if (o.hug === undefined && s.pos.y < g.world.ground(s.pos.x, s.pos.z, s.pos.y + 1, true)) {
          done = true;
          o.end?.(s.pos);
          return true;
        }
        if (s.life <= dt) o.end?.(s.pos);
        return false;
      },
    });
  }
  /** Where a shot leaves from, and the way to whoever it is meant for. */
  private sight(w: Wielder, range: number, high = 1.3) {
    const dir = ahead(w.yaw), from = w.pos.clone().setY(w.pos.y + high), t = w.goal(range);
    if (t) dir.copy(t.center(B)).sub(from).normalize();
    return { from: from.addScaledVector(dir, 0.8), dir, t };
  }
  private burst(at: THREE.Vector3, color: string, r: number, n = 26) {
    this.g.vfx.blast(at, color, r, 0.5);
    this.g.vfx.burst(at, color, { n, speed: 6 + r * 1.6, up: 3, size: 0.3, life: 0.7, spread: r * 0.3 });
  }
  /** Rock or ice comes up out of the ground, stands, and sinks again. */
  private spike(at: THREE.Vector3, high: number, wide: number, stand: number, ice: string | null) {
    const { vfx } = this.g;
    const y = this.floor(at, 3), turn = rnd.range(0, TAU);
    const place = (k: number, o: THREE.Object3D) => {
      const up = smooth(0, 0.09, k) * (1 - 0.12 * smooth(0.09, 0.2, k)) * smooth(1, 0.72, k);
      o.position.set(at.x, y - 0.1, at.z);
      o.rotation.set(0, turn, 0);
      o.scale.set(wide * (0.5 + 0.5 * up), Math.max(0.001, high * up), wide * (0.5 + 0.5 * up));
    };
    if (ice) vfx.stand('ice', ice, stand, (k, o) => (place(k, o), smooth(1, 0.7, k)));
    else {
      const m = vfx.take('stone', () => {
        const g = stoneSpikes();
        // Every face a little different, and paler the higher it stands: fresh rock, not coal.
        const at3 = g.attributes.position, n = at3.count, c = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const face = Math.floor(i / 3), k = (0.75 + 0.45 * (((face * 7919) % 97) / 97)) * (0.62 + 0.75 * clamp(at3.getY(i), 0, 1));
          c.set([0.62 * k, 0.55 * k, 0.45 * k], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        g.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        const q = new THREE.Mesh(g, propMat);
        q.castShadow = true;
        return q;
      });
      vfx.run('stone', m, stand, place);
    }
  }
  /** A holy beast of light goes along a path. `at` says where it is and which way it looks. */
  private beast(body: 'dragon' | 'phoenix' | 'whitetiger' | 'crane', color: string, dur: number, size: number, state: 'move' | 'windup' | 'strike', at: (k: number, p: THREE.Vector3, dir: THREE.Vector3) => void, speed = 14, air = true) {
    const { vfx } = this.g;
    const s = vfx.spirits.take(body, vfx.col(color).clone());
    if (!s) return false;
    vfx.group.add(s.o);
    const [p, d] = [new THREE.Vector3(), new THREE.Vector3(0, 0, 1)];
    s.o.rotation.order = 'YXZ';
    s.o.scale.setScalar(size);
    vfx.timed.push({
      o: s.o, t: 0, dur,
      f: (k, _o, dt) => {
        at(k, p, d);
        s.o.position.copy(p);
        s.o.rotation.set(-Math.asin(clamp(d.y / (d.length() || 1), -1, 1)), Math.atan2(d.x, d.z), 0);
        s.model.animate(dt, { state, t: state === 'move' ? 0 : k, speed, air });
        s.u.uK.value = smooth(0, 0.14, k) * smooth(1, 0.78, k);
      },
      free: () => {
        s.o.removeFromParent();
        s.busy = false;
      },
    });
    return true;
  }
  /** The beasts of light a kind of weapon calls, fetched before they are needed. */
  ready(arm: Arm) {
    const body = CALLS[arm];
    if (body) this.g.vfx.spirits.bring(body);
  }
  /** Whether somebody carries a weapon that may call this beast at any moment, so that its body has to stay at hand. */
  calls(body: string) {
    const { g } = this;
    return [g.player.human.arm, ...g.realm.fellows.list.map((f) => f.human?.arm)].some((arm) => arm && CALLS[arm] === body);
  }

  // Blows ---------------------------------------------------------------------------------------------
  swish(w: Wielder, c: Blow) {
    const arm = w.human?.arm;
    this.say(w, c.way === 'slam' || (c.way === 'round' && arm !== 'fist' && arm !== 'twin') ? 'heavy' : arm && c.way !== 'shot' ? SWISH[arm] : 'gather', w.real ? 1 : 18);
  }
  /** What is seen of a blow as it lands: nobody is harmed by this. `n`: which of its cuts it is. */
  cut(w: Wielder, c: Blow, n: number) {
    const { g } = this;
    const { vfx } = g;
    const arm = w.human?.arm ?? 'sword';
    const col = w.hue;
    const at = new THREE.Vector3(w.pos.x, w.pos.y + 1.05, w.pos.z);
    const dir = ahead(w.yaw);
    const side = n % 2 ? -1 : 1;
    if (c.way === 'point') {
      // The thrust goes on through the air as a line of light, with thinner ones round it.
      const big = c.r > 6;
      for (const [x, up, k] of arm === 'twin' ? [[0.22, 0.05, 0.24], [-0.22, 0.05, 0.24]] : [[0, 0, big ? 0.5 : 0.34], [0.34, 0.2, 0.14], [-0.3, -0.24, 0.14]]) {
        const from = w.pos.clone().addScaledVector(dir, 0.9);
        from.set(from.x + dir.z * x, from.y + 1.22 + up, from.z - dir.x * x);
        g.arts.fx.streak(from, from.clone().addScaledVector(dir, c.r * (k > 0.2 ? 1.15 : 0.8)), col, k, 0.3);
      }
      vfx.burst(C.copy(w.pos).setY(w.pos.y + 1.22).addScaledVector(dir, 2), col, { n: 10, speed: 7, size: 0.16, life: 0.3 });
      if (arm === 'spear') this.hoops(w.pos.clone().setY(w.pos.y + 1.22).addScaledVector(dir, big ? 1.6 : 2.2), dir, big ? 4 : 2, 1.2, big ? 1.1 : 0.6, 0.1, col);
      if (arm === 'twin') this.flakes(at.addScaledVector(dir, 2), 'petal', PETAL, { n: 9, speed: 3, spread: 0.8, life: 1.2 });
      if (w.real) g.cam.kick = Math.max(g.cam.kick, big ? 0.6 : 0.4);
    } else if (c.way === 'cone' && arm === 'fist') {
      // The fist stops, and the air it was pushing does not.
      const big = c.mult > 2;
      const p = at.clone().addScaledVector(dir, big ? 1.1 : 0.9);
      p.x += dir.z * 0.18 * c.dir;
      p.z -= dir.x * 0.18 * c.dir;
      vfx.stroke.star(p, big ? 1.5 : 0.75, col, 0.16);
      this.hoops(p, dir, big ? 4 : 2, 0.55, big ? 0.9 : 0.45, big ? 0.36 : 0.16, col, 0.022);
      vfx.sparks(p, dir, col, { n: big ? 18 : 7, speed: 14, cone: 0.5, size: 0.022, life: 0.28 });
      if (big) {
        vfx.warp(p, 3.4, 0.4, 0.3);
        this.gust(w, 0.9);
        this.shake(w, 0.3);
      }
    } else if (c.way === 'cone') {
      // Both fans thrown open: a wall of flame goes forward and tears.
      for (let i = -2; i <= 2; i++) {
        const d = ahead(w.yaw + i * 0.26);
        this.fly(w, 'feather', { from: at.clone().addScaledVector(d, 0.9), dir: d, speed: 19, life: 0.3, size: 0.9, mult: 0, r: 0.01, through: true, color: col });
      }
      vfx.burst(at.clone().addScaledVector(dir, 1.6), col, { n: 26, speed: 9, up: 1, size: 0.36, life: 0.45, spread: 1.1 });
      this.flakes(at.clone().addScaledVector(dir, 2.4), 'ash', '#ffb45c', { n: 14, speed: 5, spread: 1.4, life: 1, size: 0.07, grav: -0.3 });
    } else {
      const last = c.way === 'slam', round = c.way === 'round';
      const long = last ? 0.34 : 0.28;
      vfx.arc(at, w.yaw, c.roll * (n && arm === 'twin' ? -1 : 1), col, c.r, (c.dir * side) as 1 | -1, long);
      // A broad blade leaves a broad mark: a second arc inside the first.
      if (arm === 'sabre') vfx.arc(A.copy(at).setY(at.y - 0.12), w.yaw, c.roll * 0.92, col, c.r * 0.72, c.dir, long + 0.1);
      if (round) {
        vfx.arc(at, w.yaw + Math.PI, -c.roll, col, c.r, c.dir, 0.34);
        if (!n) this.image(w, col, 0.34);
        if (w.down && !n) vfx.stroke.gust(this.feet(w), arm === 'sabre' ? 1.1 : 0.8, EARTH, 16);
      }
      if (arm === 'twin') this.flakes(at.clone().addScaledVector(dir, 1.3), 'petal', PETAL, { n: round ? 8 : 4, speed: 3.4, spread: 1.2, life: 1.3 });
      if (arm === 'fan') {
        vfx.burst(at.clone().addScaledVector(dir, 1.4), col, { n: 12, speed: 6, up: 1, size: 0.3, life: 0.4, spread: 1.3 });
        this.flakes(at.clone().addScaledVector(dir, 1.6), 'ash', '#ffb45c', { n: 6, speed: 3, spread: 1.5, life: 1, size: 0.06, grav: -0.3 });
      }
      if (last) {
        const p = w.pos.clone().addScaledVector(dir, arm === 'sabre' ? 2.3 : 1.8).setY(w.pos.y + 0.15);
        vfx.ring(p, col, c.r * 0.8, 0.4);
        if (w.down) {
          p.y = this.floor(p, 0.8);
          vfx.stroke.crater(p, c.r * 0.8, col, 1.5);
          vfx.stroke.gust(p, arm === 'sabre' ? 1.5 : 1.1, EARTH, 20);
          if (arm === 'sabre') vfx.stroke.scar(p, w.yaw, 4.5, 0.7, col, 0.14, 1.6);
          if (arm === 'fan') this.burst(p, col, 2.6, 18);
        }
        if (w.real) g.cam.kick = Math.max(g.cam.kick, arm === 'sabre' ? 0.85 : 0.6);
      }
    }
  }
  /** A blow that is let fly. */
  loose(w: Wielder, c: Blow, n: number) {
    const { from, dir, t } = this.sight(w, c.r + 4);
    if (w.human?.arm === 'bow') {
      const heavy = c.mult > 2;
      for (let i = 0; i < (c.n ?? 1); i++) {
        const d = dir.clone();
        if (c.n! > 1) d.applyAxisAngle(UP, (i - (c.n! - 1) / 2) * 0.13);
        this.arrow(w, from, d, { mult: c.mult, size: heavy ? 1.7 : 1, speed: heavy ? 86 : 62, life: c.r / (heavy ? 86 : 62), through: heavy, r: heavy ? 1.1 : 0.55, seek: c.n! > 1 || heavy ? null : t, turn: 5 });
      }
      this.say(w, 'twang');
      this.g.vfx.ring(from, w.hue, heavy ? 1.3 : 0.7, 0.24, 0, dir);
      if (heavy) {
        this.hoops(from, dir, 4, 1.4, 0.8, 0.12, w.hue);
        this.gust(w, 0.6);
        this.shake(w, 0.22);
      }
      return;
    }
    // The flute: rings of sound that pass through and slow whoever hears them.
    const big = c.mult > 1.5, hunt = c.n! > 1;
    this.say(w, 'note', 36);
    const d = hunt ? dir.clone().applyAxisAngle(UP, n ? 0.5 : -0.5) : dir;
    this.fly(w, 'wave', {
      from, dir: d, speed: big ? 24 : 27, life: c.r / (big ? 24 : 27), size: big ? 1.5 : hunt ? 0.62 : 0.8, grow: big ? 1.6 : hunt ? 0 : 0.9, mult: c.mult, through: !hunt, heavy: big, r: big ? 2.6 : 1.3, seek: hunt ? t : null, turn: 9,
      met: (e, p) => {
        this.slow(w, e, 0.6, 1.4);
        this.g.vfx.ring(p, w.hue, 1.3, 0.3, 0, d);
        this.flakes(p, 'snow', '#eaf6ff', { n: 5, speed: 2.4, life: 1.1, size: 0.09 });
      },
    });
    if (big) this.shake(w, 0.2);
  }
  private arrow(w: Wielder, from: THREE.Vector3, dir: THREE.Vector3, o: { mult: number; size?: number; speed?: number; life?: number; through?: boolean; r?: number; seek?: Enemy | null; turn?: number; heavy?: boolean; color?: string; met?: (e: Enemy, at: THREE.Vector3) => void; end?: (at: THREE.Vector3) => void }) {
    const color = o.color ?? w.hue;
    this.fly(w, 'arrow', {
      from, dir, speed: o.speed ?? 62, life: o.life ?? 0.6, size: o.size ?? 1, color, mult: o.mult, heavy: o.heavy ?? o.through, through: o.through, r: o.r, seek: o.seek, turn: o.turn,
      met: (e, p) => {
        this.g.vfx.stroke.star(p, 0.7 * (o.size ?? 1), color, 0.16);
        o.met?.(e, p);
      },
      end: (p) => {
        this.g.vfx.burst(p, color, { n: 8, speed: 5, size: 0.16, life: 0.35 });
        o.end?.(p);
      },
    });
  }
  /** What flies ahead when the enemy is out of reach, or below while one rides through the air. */
  volley(w: Wielder, t: Enemy | null, dir: THREE.Vector3, speed: number, sway: THREE.Vector3) {
    const arm = w.human?.arm ?? 'sword';
    const from = w.pos.clone().setY(w.pos.y + 1.3).addScaledVector(dir, 0.9).add(sway);
    const o = { from, dir, speed: 46 + speed, life: 1.1, seek: t, turn: 9, mult: 0.8, size: 1 };
    this.say(w, SWISH[arm], 24);
    if (arm === 'bow') this.arrow(w, from, dir, { ...o, speed: 66 + speed, life: 0.8 });
    else if (arm === 'fan') this.fly(w, 'feather', o);
    else if (arm === 'flute') this.fly(w, 'wave', { ...o, size: 0.7, met: (e) => this.slow(w, e, 0.7, 1) });
    else if (arm === 'twin') this.fly(w, 'swallow', { ...o, size: 0.85, roll: rnd.range(-0.9, 0.9) });
    else if (arm === 'fist') this.fly(w, 'orb', { ...o, size: 0.8, met: (_e, p) => this.g.vfx.stroke.star(p, 1, w.hue, 0.16) });
    else this.fly(w, 'crescent', { ...o, size: arm === 'sabre' ? 1.5 : 0.8, roll: arm === 'spear' ? Math.PI / 2 : rnd.range(-0.8, 0.8), r: 0.9 });
  }

  // Arts ----------------------------------------------------------------------------------------------
  /** One of the arts that belong to a weapon. Gives what happens, and how far into the movement. */
  art(w: Wielder, id: string): Cue[] {
    const { g } = this;
    const { vfx } = g;
    const { stroke } = vfx;
    const { fx } = g.arts;
    const form = FORMS[id];
    const { at: T, dur } = form;
    const c = w.hue;
    const cues: Cue[] = [];
    const on = (t: number, f: () => void) => cues.push({ t, f });
    const dir = () => ahead(w.yaw);
    const heart = () => w.pos.clone().setY(w.pos.y + 1.1);
    const every = (n: number, from: number, gap: number, f: (i: number) => void) => {
      for (let i = 0; i < n; i++) on(from + i * gap, () => f(i));
    };
    /** The way to whoever it is meant for, and how far that is. */
    const way = (range: number, near = 1.3): [THREE.Vector3, number] => {
      const t = w.goal(range + 3);
      if (!t) return [dir(), range * 0.55];
      const d = new THREE.Vector3(t.pos.x - w.pos.x, 0, t.pos.z - w.pos.z), l = d.length();
      return l < 0.1 ? [dir(), 0] : [d.divideScalar(l), clamp(l - t.radius - near, 0, range)];
    };
    switch (id) {
      // Sabre ----------------------------------------------------------------------------------------
      case 'moonsplit':
        on(T, () => {
          const d = dir(), p = this.feet(w);
          this.say(w, 'heavy');
          this.say(w, 'qi');
          stroke.scar(p.clone().addScaledVector(d, 1), w.yaw, 21, 1.3, c, 0.75);
          this.fly(w, 'crescent', { from: p.clone().addScaledVector(d, 1.4).setY(p.y + 1.6), dir: d, speed: 27, life: 0.82, size: 3.6, roll: Math.PI / 2, through: true, r: 2, mult: 2.5, heavy: true, hug: 1.6, each: (q, dt) => {
            if (rnd.chance(dt * 30)) vfx.puff(q.x, q.y - 1.4, q.z, rnd.range(-2, 2), rnd.range(1, 3), rnd.range(-2, 2), EARTH, 0.9, 0.7, 3);
          } });
          this.gust(w, 1);
          this.shake(w, 0.3);
        });
        break;
      case 'whirl': {
        on(0.1, () => {
          vfx.stand('twister', c, dur * 0.95, (k, o) => {
            o.position.copy(w.pos);
            o.scale.set(4.3, 2.7, 4.3);
            return 0.5 * smooth(0, 0.2, k) * smooth(1, 0.75, k);
          });
        });
        every(7, T, 0.11, (i) => {
          this.say(w, 'swing', 30);
          const p = heart();
          vfx.arc(p.setY(p.y - 0.25 + 0.12 * (i % 3)), w.yaw + i * 2.2, 0.1 * (i % 2 ? 1 : -1), c, 4.8, 1, 0.32);
          if (i % 2) this.gust(w, 0.8);
          this.round(w, p, 4.8, i === 6 ? 1.3 : 0.62, i === 6);
          this.shake(w, 0.14);
        });
        break;
      }
      case 'shroud':
        on(T, () => {
          this.say(w, 'dharma', 24);
          w.bless('iron', 8, 0);
          vfx.ring(heart(), c, 5, 0.5);
          this.gust(w, 1.2);
          this.round(w, heart(), 4.4, 1.3, true);
          stroke.sigil(this.feet(w).setY(w.pos.y + 0.1), 1.9, c, 8, undefined, (p) => p.copy(w.pos).setY(w.pos.y + 0.1));
          // Plates of dark light that turn about the body.
          this.field(8, (t, dt) => {
            for (let i = 0; i < 3; i++) if (rnd.chance(dt * 16)) {
              const a = t * 2.4 + (i / 3) * TAU;
              vfx.mote(w.pos.x + Math.cos(a) * 0.95, w.pos.y + 0.3 + rnd.range(0, 1.6), w.pos.z + Math.sin(a) * 0.95, i ? c : BLACK, 0.24, 0.5, 0.5);
            }
          });
        });
        break;
      case 'nightfall': {
        let far = 0;
        on(0.2, () => {
          const [d, l] = way(15, 1.8);
          far = l;
          this.say(w, 'jump');
          w.dash(d, far, (T - 0.22) * dur);
          this.gust(w, 1);
          this.image(w, c, 0.4);
        });
        on(T, () => {
          const p = w.pos.clone().addScaledVector(dir(), 1.6);
          p.y = this.floor(p);
          this.say(w, 'slam', 60);
          vfx.arc(heart(), w.yaw, 1.45, c, 6, 1, 0.4);
          stroke.crater(p, 5.4, c, 2.4);
          stroke.scar(p, w.yaw, 7, 1.1, c, 0.12);
          stroke.gust(p, 2, EARTH, 40);
          vfx.ring(p.clone().setY(p.y + 0.3), c, 7, 0.5);
          vfx.warp(p.clone().setY(p.y + 0.8), 7, 0.6, 0.45);
          for (let i = 0; i < 5; i++) this.spike(A.copy(p).add(B.set(Math.cos(i * 1.26) * 3.6, 0, Math.sin(i * 1.26) * 3.6)).clone(), 1.1 + (i % 2) * 0.5, 1, 1.4, null);
          this.round(w, p, 5.2, 4.6, true);
          this.shake(w, 0.7, p, 0.09);
        });
        break;
      }
      case 'ghosts':
        on(0.12, () => {
          this.say(w, 'wail', 40);
          const time = (T - 0.14) * dur;
          this.field(time, (_t, dt) => {
            for (const e of g.enemies.within(w.pos, 13)) if (w.real) e.pull(w.pos, e.boss ? 5 : 19, dt);
            if (rnd.chance(dt * 50)) {
              // Pale shapes with nothing under them come in from all sides.
              const a = rnd.range(0, TAU), p = new THREE.Vector3(w.pos.x + Math.cos(a) * 11, w.pos.y + rnd.range(0.5, 3), w.pos.z + Math.sin(a) * 11);
              this.fly(w, 'orb', { from: p, dir: heart().sub(p).normalize(), speed: 21, life: 0.46, size: rnd.range(0.5, 0.9), color: rnd.chance(0.5) ? c : BLACK, mult: 0, r: 0.01, through: true });
            }
          });
          stroke.sigil(this.feet(w).setY(w.pos.y + 0.12), 6, c, time + 0.3);
        });
        on(T, () => {
          const p = heart();
          this.say(w, 'sever', 60);
          for (let i = 0; i < 3; i++) vfx.arc(p, w.yaw + (i * TAU) / 3, 0.12 * (i - 1), c, 7.4, 1, 0.42);
          stroke.crater(this.feet(w), 7, c, 2.2);
          vfx.ring(p, c, 10, 0.55);
          vfx.warp(p, 10, 0.7, 0.5);
          fx.shards(p, 8, c, 0.4, 0.8, 2);
          this.gust(w, 2);
          this.round(w, p, 7.2, 5.8, true);
          this.shake(w, 0.75, w.pos, 0.09);
        });
        break;
      case 'eclipse':
        on(0, () => {
          const d = dir(), from = w.pos.clone().addScaledVector(d, -5), low = 9, y = w.pos.y;
          this.say(w, 'rumble', 70);
          vfx.stand('dark', c, dur, (k, o) => {
            const down = smooth(T - 0.04, T + 0.06, k), up = smooth(0, 0.3, k);
            o.position.copy(from).addScaledVector(d, 13 * down).setY(y + lerp(low + 5 * up, 2, down * down));
            o.scale.setScalar(4.6 * up * (1 - 0.5 * down));
            return smooth(0, 0.16, k) * smooth(T + 0.12, T + 0.03, k);
          });
        });
        on(T, () => {
          const d = dir(), p = this.feet(w);
          this.say(w, 'palm', 90);
          this.say(w, 'sever', 90);
          const mid = p.clone().addScaledVector(d, 21).setY(p.y + 1.6);
          fx.rift(mid, d.clone(), 44, 1.1, c, 0.14);
          stroke.scar(p.clone().addScaledVector(d, 1.5), w.yaw, 40, 2.6, c, 0.32, 3);
          this.fly(w, 'crescent', { from: p.clone().addScaledVector(d, 2).setY(p.y + 3.4), dir: d, speed: 74, life: 0.55, size: 8.5, roll: Math.PI / 2, through: true, r: 4.2, mult: 8.8, heavy: true, hug: 3.4 });
          for (let i = 1; i < 9; i++) g.later(i * 0.035, () => {
            const q = p.clone().addScaledVector(d, i * 4.6);
            q.y = this.floor(q, 4);
            stroke.gust(q, 1.6, EARTH, 16);
            vfx.ring(q.setY(q.y + 0.4), c, 5.5, 0.5);
          });
          vfx.warp(mid, 18, 0.7, 0.6);
          g.sky.flash = Math.max(g.sky.flash, 0.3);
          this.shake(w, 1, w.pos, 0.12);
        });
        break;

      // Spear ----------------------------------------------------------------------------------------
      case 'fang':
        on(T, () => {
          const d = dir(), p = w.pos.clone().setY(w.pos.y + 1.25);
          this.say(w, 'thrust');
          this.say(w, 'qi');
          fx.streak(p, p.clone().addScaledVector(d, 13), c, 0.95, 0.42);
          for (let i = 0; i < 5; i++) {
            const a = i * 1.26, q = p.clone().add(A.set(d.z * Math.cos(a) * 0.4, Math.sin(a) * 0.4, -d.x * Math.cos(a) * 0.4));
            fx.streak(q, q.clone().addScaledVector(d, rnd.range(7, 11)), c, 0.12, 0.34);
          }
          this.hoops(p.clone().addScaledVector(d, 1), d, 7, 1.7, 1.5, -0.12, c, 0.018);
          if (w.down) stroke.scar(this.feet(w).addScaledVector(d, 1.4), w.yaw, 11, 0.6, c, 0.12, 1.4);
          vfx.warp(p.clone().addScaledVector(d, 3), 5, 0.4, 0.3);
          this.line(w, p, d, 12.5, 1.15, 2.6, true);
          this.gust(w, 0.9);
          this.shake(w, 0.28, w.pos, 0.05);
        });
        break;
      case 'rising':
        on(T, () => {
          const p = w.spot(2.6);
          if (p.distanceTo(w.pos) > 6.5) p.copy(w.pos).addScaledVector(dir(), 6).setY(this.floor(p));
          this.say(w, 'fly', 50);
          this.say(w, 'heavy');
          vfx.stand('twister', c, 1.15, (k, o) => {
            o.position.copy(p);
            o.scale.set(3.4, 9 * smooth(0, 0.22, k), 3.4);
            return smooth(0, 0.1, k) * smooth(1, 0.6, k);
          });
          vfx.beam(p, c, 2, 16, 0.9);
          stroke.crater(p, 3.6, c, 1.6);
          stroke.gust(p, 1.3, EARTH, 26);
          for (let i = 0; i < 3; i++) g.later(i * 0.1, () => vfx.ring(A.copy(p).setY(p.y + 0.3 + i * 2.2), c, 4.4 - i * 0.6, 0.5));
          for (const e of this.round(w, p, 3.8, 3, true)) this.slow(w, e, 0.15, 1.3);
          this.shake(w, 0.45, p, 0.06);
        });
        break;
      case 'hundred':
        every(9, T, 0.082, (i) => {
          const d = dir(), last = i === 8, p = w.pos.clone().setY(w.pos.y + 1.25);
          const side = last ? 0 : rnd.range(-0.55, 0.55), up = last ? 0 : rnd.range(-0.5, 0.5);
          p.x += d.z * side;
          p.z -= d.x * side;
          p.y += up;
          const aim = d.clone().addScaledVector(A.set(d.z, 0, -d.x), side * -0.1).setY(-up * 0.1);
          this.say(w, 'thrust', 24);
          fx.streak(p, p.clone().addScaledVector(aim, last ? 9 : 6.8), c, last ? 0.7 : 0.26, last ? 0.36 : 0.18);
          stroke.star(A.copy(p).addScaledVector(aim, last ? 7 : 5.6), last ? 1.8 : 0.7, c, 0.14);
          if (last) this.hoops(p, d, 5, 1.4, 1.2, 0.1, c);
          this.line(w, p, d, last ? 8.5 : 6.8, 1.35, last ? 1.9 : 0.46, last);
          this.shake(w, last ? 0.34 : 0.1);
        });
        break;
      case 'banner':
        on(T, () => {
          const p = w.pos.clone().addScaledVector(dir(), 1.1);
          p.y = this.floor(p);
          this.say(w, 'gong', 50);
          this.say(w, 'slam');
          const own = w.human?.weapon;
          if (!own) return;
          const pole = new THREE.Mesh(own.geometry, own.material);
          pole.castShadow = true;
          pole.position.copy(p).setY(p.y + 1.35);
          pole.scale.setScalar(1.3);
          vfx.group.add(pole);
          const yaw = w.yaw;
          vfx.stand('flag', c, 10, (k, o) => {
            o.position.copy(p).setY(p.y + 2.55);
            o.rotation.set(0, yaw - 0.5 + 0.12 * Math.sin(g.time * 1.3), 0);
            o.scale.setScalar(1.35 * smooth(0, 0.05, k));
            return smooth(0, 0.04, k) * smooth(1, 0.93, k);
          });
          stroke.sigil(p.clone().setY(p.y + 0.12), 6.5, c, 10);
          stroke.crater(p, 2.6, c, 1.6);
          for (let i = 0; i < 3; i++) g.later(i * 0.16, () => vfx.ring(A.copy(p).setY(p.y + 0.3), c, 7 + i * 3, 0.7));
          this.round(w, p, 5, 1.2, true);
          w.bless('might', 10, 14);
          this.shake(w, 0.35);
          this.field(10, (_t, dt) => {
            if (rnd.chance(dt * 9)) vfx.mote(p.x + rnd.range(-6, 6), p.y + 0.2, p.z + rnd.range(-6, 6), c, 0.18, 1.5, 1.1);
          }, () => pole.removeFromParent());
        });
        break;
      case 'charge': {
        const met = new Set<Enemy>();
        let from = w.pos.clone();
        const d = dir();
        on(T, () => {
          from = w.pos.clone().setY(w.pos.y + 1.2);
          d.copy(way(18)[0]);
          this.say(w, 'fly', 50);
          this.say(w, 'thrust');
          w.dash(d, 18, 0.4 * dur);
          this.gust(w, 1.4);
          stroke.scar(this.feet(w), Math.atan2(d.x, d.z), 18, 0.9, c, 0.36);
        });
        every(6, T + 0.05, 0.07, (i) => {
          this.image(w, c, 0.35);
          this.hoops(heart(), d, 1, 0, 1.5, 0, c);
          this.line(w, from, d, 4 + i * 3, 2, 3.5, true, met);
          this.shake(w, 0.2);
        });
        on(T + 0.42, () => {
          fx.streak(from, from.clone().addScaledVector(d, 19), c, 1.3, 0.5);
          vfx.warp(heart().addScaledVector(d, 1), 6, 0.5, 0.35);
        });
        break;
      }
      case 'azure':
        on(T, () => {
          const d = dir(), side = new THREE.Vector3(d.z, 0, -d.x), p = w.pos.clone().setY(w.pos.y + 1.4);
          const base = this.feet(w).y, LEN = 40, TIME = 1.35;
          this.say(w, 'roar', 90);
          this.say(w, 'thunder', 70);
          const path = (k: number, out: THREE.Vector3) => {
            out.copy(p).addScaledVector(d, 1 + LEN * k).addScaledVector(side, Math.sin(k * 9.5) * 1.7 * smooth(0, 0.15, k));
            out.y = Math.max(lerp(p.y, base + 1.9, smooth(0, 0.2, k)) + Math.sin(k * 12) * 0.7, this.floor(out, 4) + 1.2);
            return out;
          };
          const q = new THREE.Vector3();
          this.beast('dragon', c, TIME, 1.5, 'move', (k, o, f) => {
            path(k, o);
            f.copy(path(Math.min(1.03, k + 0.03), q)).sub(o);
          }, 22);
          const met = new Set<Enemy>();
          let bolt = 0;
          this.field(TIME * 0.92, (t, dt) => {
            const o = path(t / TIME, new THREE.Vector3());
            vfx.burst(o, c, { n: 5, speed: 5, size: 0.42, life: 0.6, spread: 1.4, grav: 0 });
            if ((bolt -= dt) < 0) {
              bolt = 0.1;
              const e = A.set(o.x + rnd.range(-4, 4), 0, o.z + rnd.range(-4, 4)).clone();
              e.y = this.floor(e.setY(o.y), 2);
              stroke.bolt(o, e, '#d6f2ff', 0.24, 0.22);
              vfx.ring(e.setY(e.y + 0.2), c, 2.6, 0.35);
              if (rnd.chance(0.4)) this.say(w, 'thunder', 60);
            }
            for (const e of g.enemies.within(o, 3.6)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 8.8, true, d);
            }
          }, () => this.burst(path(0.92, new THREE.Vector3()), c, 4, 40));
          this.hoops(p, d, 5, 1.6, 2, 0.3, c);
          stroke.scar(this.feet(w).addScaledVector(d, 2), w.yaw, 38, 1.5, c, 1.2);
          this.gust(w, 2);
          this.shake(w, 0.9, w.pos, 0.09);
        });
        break;

      // Gauntlets ------------------------------------------------------------------------------------
      case 'clap':
        on(T, () => {
          const d = dir(), p = heart().addScaledVector(d, 0.8);
          this.say(w, 'thunder', 50);
          this.say(w, 'jab');
          stroke.star(p, 2.4, c, 0.2);
          this.hoops(p, d, 7, 1.1, 0.7, 0.5, c, 0.02);
          vfx.warp(p.clone().addScaledVector(d, 2.5), 7, 0.75, 0.4);
          for (let i = -2; i <= 2; i++) {
            const q = p.clone().addScaledVector(ahead(w.yaw + i * 0.26, A), rnd.range(5, 8));
            stroke.bolt(p, q.setY(q.y + rnd.range(-0.7, 1)), c, 0.2, 0.24);
          }
          if (w.down) stroke.gust(this.feet(w).addScaledVector(d, 3), 1.6, EARTH, 34);
          this.cone(w, 8, 0.72, 2.6, true);
          this.shake(w, 0.42, w.pos, 0.06);
        });
        break;
      case 'steps': {
        const met = new Set<Enemy>();
        every(3, T, 0.3, (i) => {
          const from = heart();
          const near = g.enemies.within(w.pos, 14).filter((e) => !met.has(e)).sort((a, b) => a.pos.distanceToSquared(w.pos) - b.pos.distanceToSquared(w.pos));
          const e = (i ? null : w.goal(14)) ?? near[0] ?? w.goal(14);
          this.image(w, c, 0.45);
          this.say(w, 'blink', 40);
          let to = from.clone().addScaledVector(dir(), 5);
          if (e) {
            met.add(e);
            const back = A.set(w.pos.x - e.pos.x, 0, w.pos.z - e.pos.z);
            if (back.lengthSq() < 0.01) back.set(1, 0, 0);
            back.normalize().applyAxisAngle(UP, (i % 2 ? -1 : 1) * 1.2).multiplyScalar(e.radius + 1.15);
            to = e.pos.clone().add(back);
            w.blink(to, Math.atan2(e.pos.x - to.x, e.pos.z - to.z));
            to.y += 1.1;
          } else w.dash(dir(), 5, 0.12);
          stroke.bolt(from, to, c, 0.55, 0.3);
          stroke.bolt(from, to, '#ffffff', 0.18, 0.2);
          const p = e ? e.center(new THREE.Vector3()) : to;
          stroke.star(p, 1.9, c, 0.18);
          vfx.ring(p, c, 3, 0.35);
          vfx.sparks(p, UP, c, { n: 20, speed: 13, cone: 1.1, size: 0.026, life: 0.4 });
          this.say(w, 'thunder', 40);
          this.round(w, p, 2.4, 1.9, true);
          this.shake(w, 0.3, w.pos, 0.05);
        });
        break;
      }
      case 'bell':
        on(T, () => {
          this.say(w, 'bell', 60);
          w.bless('bell', 6, 0);
          vfx.stand('bell', c, 6, (k, o) => {
            o.position.copy(w.pos).setY(w.pos.y - 0.04);
            o.rotation.y = g.time * 0.4;
            o.scale.setScalar(1 + 0.35 * (1 - smooth(0, 0.05, k)));
            return smooth(0, 0.05, k) * smooth(1, 0.92, k);
          });
          vfx.ring(heart(), c, 6, 0.6);
          vfx.ring(this.feet(w).setY(w.pos.y + 0.2), c, 8, 0.8);
          this.gust(w, 1.2);
          this.round(w, heart(), 4.6, 1.5, true);
          this.shake(w, 0.35);
        });
        break;
      case 'stomp':
        on(T, () => {
          const p = this.feet(w);
          this.say(w, 'slam', 70);
          this.say(w, 'rumble', 50);
          stroke.crater(p, 8.4, c, 2.6);
          stroke.gust(p, 2, EARTH, 40);
          vfx.warp(heart(), 9, 0.5, 0.5);
          const met = new Set<Enemy>();
          for (let i = 0; i < 3; i++) g.later(i * 0.12, () => {
            const r = 2.5 + i * 2.5, n = 6 + i * 4;
            for (let k = 0; k < n; k++) {
              const a = (k / n) * TAU + i * 0.5, q = p.clone().add(A.set(Math.cos(a) * r, 0, Math.sin(a) * r));
              this.spike(q, 1.5 + i * 0.35 + rnd.range(0, 0.6), 1.25, 1.7, null);
              if (k % 2) vfx.puff(q.x, p.y + 0.3, q.z, rnd.range(-1, 1), rnd.range(1.5, 3.5), rnd.range(-1, 1), EARTH, 1.2, 0.9, 3);
            }
            this.say(w, 'stomp');
            for (const e of g.enemies.within(p, r + 1.2)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 3.7, true);
            }
          });
          this.shake(w, 0.75, p, 0.08);
        });
        break;
      case 'fists':
        every(8, T, 0.095, (i) => {
          const d = dir(), p = heart().addScaledVector(d, 1.2);
          p.add(A.set(d.z * rnd.range(-0.5, 0.5), rnd.range(-0.4, 0.5), -d.x * rnd.range(-0.5, 0.5)));
          this.say(w, 'jab', 26);
          stroke.star(p, 0.95, c, 0.13);
          this.hoops(p, d, 2, 0.8, 0.5, 0.35, c, 0.02);
          this.cone(w, 3.9, 0.95, i ? 0.62 : 0.8);
          this.shake(w, 0.13);
        });
        on(0.9, () => {
          const d = dir(), p = heart().addScaledVector(d, 1.4);
          this.say(w, 'palm', 50);
          stroke.star(p, 3, c, 0.24);
          this.hoops(p, d, 6, 1.1, 1.3, 0.35, c);
          vfx.warp(p, 6, 0.8, 0.4);
          this.gust(w, 1.4);
          this.cone(w, 5.4, 1, 2.6, true);
          this.shake(w, 0.6, w.pos, 0.1);
        });
        break;
      case 'descent':
        on(0.14, () => {
          this.say(w, 'jump');
          this.gust(w, 1.4);
          const from = w.pos.clone(), size = 2.1;
          // The tiger is above him all the way, and arrives first.
          this.beast('whitetiger', c, dur * 0.94, size, 'move', (k, o, f) => {
            const t = 0.14 + k * 0.94, down = smooth(0.5, T, t);
            o.copy(w.pos);
            o.y = lerp(from.y + 1 + 4.6 * smooth(0.14, 0.44, t), this.floor(w.pos), down);
            f.copy(ahead(w.yaw, A)).setY(0.45 * smooth(0.14, 0.3, t) * (1 - down) - 0.75 * smooth(0.46, 0.6, t) * (1 - smooth(T - 0.02, T + 0.05, t)));
            o.addScaledVector(A.copy(f).setY(0), 0.6);
          }, 10);
          const [d, l] = way(16, 1);
          w.dash(d, l, (T - 0.2) * dur);
        });
        on(T, () => {
          const p = w.pos.clone().addScaledVector(dir(), 0.6);
          p.y = this.floor(p);
          this.say(w, 'roar', 90);
          this.say(w, 'thunder', 90);
          stroke.crater(p, 9, c, 3);
          stroke.gust(p, 3, EARTH, 56);
          vfx.ring(p.clone().setY(p.y + 0.3), c, 14, 0.8);
          vfx.warp(p.clone().setY(p.y + 1), 13, 0.7, 0.6);
          for (let i = 0; i < 7; i++) g.later(i * 0.05, () => {
            const a = i * 0.9, q = p.clone().add(A.set(Math.cos(a) * 5.5, 0, Math.sin(a) * 5.5));
            q.y = this.floor(q);
            stroke.bolt(B.set(q.x * 0.4 + p.x * 0.6, p.y + 22, q.z * 0.4 + p.z * 0.6), q, c, 0.6, 0.3);
            this.spike(q, 1.8, 1.3, 1.6, null);
          });
          g.sky.flash = Math.max(g.sky.flash, 0.35);
          this.round(w, p, 8.6, 8.2, true);
          this.shake(w, 1, p, 0.12);
        });
        break;

      // Twin swords ----------------------------------------------------------------------------------
      case 'swallows':
        on(T, () => {
          this.say(w, 'swing');
          this.say(w, 'qi');
          const d = dir(), side = new THREE.Vector3(d.z, 0, -d.x), from = heart(), FAR = 13, TIME = 0.95;
          for (const s of [1, -1]) {
            const [go, back] = [new Set<Enemy>(), new Set<Enemy>()];
            let t = 0;
            const p = new THREE.Vector3();
            const shot = vfx.shot('swallow', {
              pos: from.clone(), dir: d.clone(), speed: 0, life: TIME, color: c, size: 1.25, roll: s * 0.32,
              step: (q, dt) => {
                t += dt;
                const k = clamp(t / TIME), out = Math.sin(k * Math.PI), home = smooth(0.5, 1, k);
                // Out along one side, home along the other, to wherever she is by then.
                p.copy(from).lerp(B.copy(w.pos).setY(w.pos.y + 1.1), home).addScaledVector(d, FAR * out).addScaledVector(side, s * 3.8 * Math.sin(k * TAU));
                q.pos.copy(p);
                q.dir.copy(d);
                if (rnd.chance(dt * 34)) this.flakes(p, 'petal', PETAL, { n: 1, speed: 1, spread: 0.3, life: 1.2 });
                const met = k < 0.5 ? go : back;
                for (const e of g.enemies.within(p, 1.5)) if (!met.has(e)) {
                  met.add(e);
                  this.hit(w, e, 0.85, false, side);
                }
                return k >= 1;
              },
            });
            shot.mesh.scale.setScalar(1.25);
          }
        });
        break;
      case 'plumstep': {
        const d = dir();
        let from = w.pos.clone();
        on(T, () => {
          const t = w.goal(12);
          if (t) d.set(t.pos.x - w.pos.x, 0, t.pos.z - w.pos.z).normalize();
          from = heart();
          const far = t ? clamp(t.pos.distanceTo(w.pos) + 3, 5, 12) : 9;
          this.say(w, 'blink');
          for (let i = 0; i < 3; i++) this.image(w, c, 0.4 + i * 0.12, M.makeTranslation(d.x * i * far * 0.3, 0, d.z * i * far * 0.3));
          w.dash(d, far, 0.2);
          g.later(0.18, () => {
            fx.streak(from, from.clone().addScaledVector(d, far), c, 0.5, 0.4);
            for (let i = 0; i < 9; i++) this.flakes(A.copy(from).addScaledVector(d, (far * i) / 8), 'petal', PETAL, { n: 5, speed: 1.6, spread: 0.6, life: 1.8 });
            this.say(w, 'swing');
            this.line(w, from, d, far, 1.7, 2.5, true);
            this.shake(w, 0.25, w.pos, 0.05);
          });
        });
        break;
      }
      case 'petals':
        on(T, () => {
          const p = w.spot(7);
          this.say(w, 'fly', 40);
          stroke.sigil(p.clone().setY(p.y + 0.12), 5.2, c, 6);
          let tick = 0;
          this.field(6, (t, dt) => {
            if (rnd.chance(dt * 40)) this.flakes(A.set(p.x, p.y + rnd.range(2, 5.5), p.z), 'petal', PETAL, { n: 3, speed: 1, up: 0, spread: 4.6, life: 2.1, swirl: 0.24, size: rnd.range(0.2, 0.34) });
            if ((tick -= dt) > 0 || t > 5.8) return;
            tick = 0.36;
            const all = this.g.enemies.within(p, 5.2);
            vfx.arc(A.copy(p).setY(p.y + rnd.range(0.5, 1.6)), rnd.range(0, TAU), rnd.range(-0.4, 0.4), c, rnd.range(2.4, 4.8), 1, 0.3);
            for (const e of all) {
              this.hit(w, e, 0.42);
              this.slow(w, e, 0.75, 0.5);
              stroke.gash(e.center(B), A.set(rnd.range(-1, 1), rnd.range(-0.6, 0.6), rnd.range(-1, 1)).normalize(), 1, c);
            }
          });
        });
        break;
      case 'cuts':
        every(10, T, 0.082, (i) => {
          const last = i === 9, p = heart();
          this.say(w, 'swing', 26);
          vfx.arc(p, w.yaw + rnd.range(-1.2, 1.2), rnd.range(-1.3, 1.3), c, last ? 5.6 : 4.4, i % 2 ? 1 : -1, 0.24);
          if (i % 2) vfx.arc(p, w.yaw + Math.PI + rnd.range(-1, 1), rnd.range(-1, 1), c, 4, 1, 0.24);
          if (i % 3 === 0) this.image(w, c, 0.35, M.makeTranslation(rnd.range(-1.6, 1.6), 0, rnd.range(-1.6, 1.6)));
          this.flakes(p, 'petal', PETAL, { n: 5, speed: 5, spread: 1.4, life: 1.2 });
          for (const e of this.round(w, p, last ? 5.4 : 4.6, last ? 1.6 : 0.52, last)) stroke.gash(e.center(B), A.set(rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)).normalize(), 1.4, c);
          this.shake(w, last ? 0.34 : 0.1, w.pos, last ? 0.06 : 0);
        });
        break;
      case 'cross':
        on(T, () => {
          const d = dir(), p = heart().addScaledVector(d, 1.2);
          const t = w.goal(26);
          if (t) d.copy(t.center(B)).sub(p).normalize();
          this.say(w, 'cry', 60);
          this.say(w, 'qi');
          for (const s of [1, -1]) this.fly(w, 'crescent', { from: p, dir: d, speed: 25, life: 1.05, size: 4, roll: s * 0.8, through: true, r: 2.5, mult: 2.3, heavy: true });
          this.beast('crane', c, 1.25, 1.9, 'move', (k, o, f) => {
            o.copy(p).addScaledVector(d, 27 * k).setY(p.y - 0.4 + d.y * 27 * k + 0.5 * Math.sin(k * 5));
            f.copy(d);
          }, 16);
          g.later(0.06, () => this.fly(w, 'crescent', { from: p, dir: d, speed: 24, life: 1.05, size: 0.01, through: true, r: 2.6, mult: 2, heavy: true, each: (q, dt) => {
            if (rnd.chance(dt * 40)) this.flakes(q, 'petal', '#ffffff', { n: 3, speed: 2, spread: 1.6, life: 1.6, size: 0.14 });
          } }));
          this.shake(w, 0.45, w.pos, 0.06);
        });
        break;
      case 'shadows':
        on(T, () => {
          this.say(w, 'cry', 50);
          const p = w.spot(5), hit = this.g.enemies.within(p, 13).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)).slice(0, 5);
          vfx.warp(heart(), 6, -0.5, 0.5);
          const own = w.pos.clone();
          for (let i = 0; i < 9; i++) g.later(i * 0.085, () => {
            const e = hit[i % Math.max(1, hit.length)];
            const to = e ? e.pos.clone() : p.clone().add(A.set(rnd.range(-4, 4), 0, rnd.range(-4, 4)));
            const a = i * 2.4, r = (e?.radius ?? 0.5) + 1.5;
            // Each stands somewhere else, and looks at the same place.
            const x = to.x + Math.cos(a) * r, z = to.z + Math.sin(a) * r, turn = Math.atan2(to.x - x, to.z - z) - w.yaw;
            M.makeRotationY(turn).multiply(new THREE.Matrix4().makeTranslation(-own.x, -own.y, -own.z)).premultiply(new THREE.Matrix4().makeTranslation(x, to.y, z));
            this.image(w, c, 0.5, M);
            this.say(w, 'swing', 40);
            const q = to.setY(to.y + 1.1);
            fx.streak(A.set(x, q.y, z).clone(), q.clone().addScaledVector(B.set(q.x - x, 0, q.z - z).normalize(), 2.4), c, 0.36, 0.3);
            vfx.arc(q, a, rnd.range(-1, 1), c, 2.8, 1, 0.26);
            this.flakes(q, 'petal', PETAL, { n: 7, speed: 4, spread: 0.6, life: 1.3 });
            this.round(w, q, 2.1, i === 8 ? 2.4 : 1.1, i === 8);
            this.shake(w, 0.2, q, i === 8 ? 0.08 : 0);
          });
        });
        break;

      // War fans -------------------------------------------------------------------------------------
      case 'feathers':
        on(T, () => {
          this.say(w, 'flare');
          const p = heart().setY(w.pos.y + 1.5), near = g.enemies.within(w.pos, 24).filter((e) => Math.abs(angleDelta(w.yaw, Math.atan2(e.pos.x - w.pos.x, e.pos.z - w.pos.z))) < 1.3), t = w.goal(26);
          for (let i = 0; i < 7; i++) {
            const d = ahead(w.yaw + (i - 3) * 0.26).setY(0.24 - 0.05 * Math.abs(i - 3)).normalize();
            const e = i % 2 && near.length ? near[i % near.length] : t ?? near[0] ?? null;
            this.fly(w, 'feather', { from: p.clone().addScaledVector(d, 0.8), dir: d, speed: 21, life: 1.25, size: 0.95, mult: 0.52, seek: e, turn: 6, r: 0.6, met: (_e, q) => this.burst(q, c, 1, 8) });
          }
          vfx.burst(p, c, { n: 24, speed: 7, size: 0.3, life: 0.5 });
          this.shake(w, 0.2);
        });
        break;
      case 'ring':
        every(2, 0.24, 0.2, (i) => {
          vfx.arc(heart(), w.yaw + i * 2, 0.1, c, 4.4, 1, 0.34);
          vfx.arc(heart(), w.yaw + Math.PI + i * 2, -0.1, c, 4.4, 1, 0.34);
          this.say(w, 'flare', 30);
          this.round(w, heart(), 4.2, 0.6);
        });
        on(T, () => {
          const p = this.feet(w), met = new Set<Enemy>(), high = heart();
          this.say(w, 'blast', 50);
          for (let i = 0; i < 2; i++) g.later(i * 0.12, () => vfx.ring(A.copy(high).setY(p.y + 0.5), i ? '#ffd27a' : c, 9.5, 0.7));
          stroke.crater(p, 5, c, 1.6);
          this.field(0.62, (t) => {
            const r = 1.6 + 7.4 * smooth(0, 0.62, t);
            for (let i = 0; i < 6; i++) {
              const a = rnd.range(0, TAU);
              A.set(p.x + Math.cos(a) * r, p.y + 0.5, p.z + Math.sin(a) * r);
              vfx.burst(A, rnd.chance(0.3) ? '#ffd27a' : c, { n: 2, speed: 2, up: 3, size: 0.6, life: 0.42, grav: -1 });
              if (i < 2) this.flakes(A, 'ash', '#ffb45c', { n: 1, speed: 2, life: 1.4, size: 0.07, grav: -0.4, swirl: 0.1 });
            }
            for (const e of g.enemies.within(high, r)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 2.4, true);
            }
          });
          this.shake(w, 0.4, w.pos, 0.05);
        });
        break;
      case 'tornado':
        on(T, () => {
          const p = w.spot(5);
          this.say(w, 'flare', 60);
          this.say(w, 'fly', 50);
          let tick = 0;
          vfx.stand('twister', c, 5, (k, o) => {
            o.position.copy(p);
            o.scale.set(3.6, 9.5 * smooth(0, 0.1, k), 3.6);
            return smooth(0, 0.08, k) * smooth(1, 0.88, k);
          });
          this.field(4.8, (_t, dt) => {
            // It goes for whoever is nearest, at a walk.
            const e = g.enemies.within(p, 14).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
            if (e) {
              A.set(e.pos.x - p.x, 0, e.pos.z - p.z);
              if (A.length() > 0.4) p.addScaledVector(A.normalize(), 3.4 * dt);
            }
            p.y = this.floor(p, 2);
            for (const q of g.enemies.within(p, 6)) if (w.real) q.pull(p, q.boss ? 2 : 11, dt);
            if (rnd.chance(dt * 30)) this.flakes(A.set(p.x, p.y + rnd.range(0.4, 5), p.z), 'ash', '#ffb45c', { n: 2, speed: 2, up: 2, spread: 2.2, life: 1.2, size: 0.08, grav: -0.5, swirl: 0.6 });
            if (rnd.chance(dt * 12)) vfx.puff(p.x, p.y + 0.2, p.z, rnd.range(-3, 3), rnd.range(0.4, 1.6), rnd.range(-3, 3), '#8a7460', 1, 0.8, 3);
            if ((tick -= dt) > 0) return;
            tick = 0.3;
            this.round(w, A.copy(p).setY(p.y + 1.5), 3.2, 0.5);
            this.say(w, 'burn', 22);
          }, () => this.burst(p.clone().setY(p.y + 1.4), c, 3.4, 30));
          this.shake(w, 0.3);
        });
        break;
      case 'skyfire':
        on(T, () => {
          const p = w.spot(8);
          this.say(w, 'rumble', 60);
          vfx.circle(p, 7, 0.5, c);
          const near = this.g.enemies.within(p, 9);
          for (let i = 0; i < 12; i++) g.later(0.1 + i * 0.105, () => {
            const e = i % 2 ? near[i % Math.max(1, near.length)] : null;
            const to = e && !e.dead ? e.pos.clone() : p.clone().add(A.set(rnd.range(-6, 6), 0, rnd.range(-6, 6)));
            to.y = this.floor(to, 3);
            const from = to.clone().add(A.set(rnd.range(-7, -3), 24, rnd.range(-6, 6)));
            const d = to.clone().sub(from).normalize();
            this.fly(w, 'orb', { from, dir: d, speed: 52, life: 1, size: 2.1, color: c, mult: 0, r: 0.01, end: (q) => {
              const at = q.clone();
              at.y = this.floor(at, 2);
              this.burst(at.clone().setY(at.y + 0.6), c, 2.4, 16);
              stroke.crater(at, 2.6, c, 1.5);
              this.flakes(at, 'ash', '#ffb45c', { n: 5, speed: 4, up: 4, life: 1.4, size: 0.08, grav: 0.6 });
              this.say(w, 'blast', 60);
              this.round(w, at, 2.9, 0.95, i % 3 === 2);
              this.shake(w, 0.32, at);
            } });
          });
        });
        break;
      case 'nirvana':
        on(0.06, () => {
          this.say(w, 'gather');
          this.field((T - 0.08) * dur, (_t, dt) => {
            const p = heart();
            if (rnd.chance(dt * 60)) vfx.burst(p, rnd.chance(0.4) ? '#ffe08a' : c, { n: 4, implode: true, spread: 3, life: 0.45, size: 0.4 });
            if (rnd.chance(dt * 30)) vfx.burst(this.feet(w), c, { n: 2, speed: 1, up: 4, size: 0.7, life: 0.5, spread: 0.7, grav: -2 });
          });
        });
        on(T, () => {
          const p = this.feet(w), d = dir();
          this.say(w, 'cry', 80);
          this.say(w, 'blast', 70);
          w.bless('heal', 0.34, 8);
          this.burst(heart(), c, 5, 60);
          vfx.beam(p, '#ffd27a', 2.6, 26, 1.4);
          for (let i = 0; i < 3; i++) g.later(i * 0.13, () => vfx.ring(A.copy(p).setY(p.y + 0.4), i ? '#ffd27a' : c, 7 + i * 3.4, 0.7));
          stroke.crater(p, 6, c, 2.2);
          // It stands up behind her with its wings open.
          this.beast('phoenix', c, 1.5, 1.75, 'move', (k, o, f) => {
            o.copy(w.pos).addScaledVector(d, -1.1).setY(w.pos.y + 1.2 + 3.4 * smooth(0, 1, k));
            f.copy(d).setY(0.9 * smooth(0.1, 0.8, k));
          }, 4);
          this.flakes(heart(), 'ash', '#ffcf7a', { n: 40, speed: 6, up: 4, spread: 1.6, life: 2.2, size: 0.09, grav: -0.3, swirl: 0.12 });
          this.round(w, heart(), 7.4, 4.4, true);
          this.shake(w, 0.7, w.pos, 0.08);
        });
        break;
      case 'phoenix':
        on(T, () => {
          const d = dir(), p = heart().addScaledVector(d, 1), t = w.goal(34), LEN = 38, TIME = 1.4;
          if (t) d.copy(t.center(B)).sub(p).setY(clamp(B.y - p.y, -6, 12) / Math.max(4, B.distanceTo(p))).normalize();
          const flat = d.clone().setY(0).normalize();
          this.say(w, 'cry', 90);
          this.say(w, 'flare', 90);
          const path = (k: number, o: THREE.Vector3) => {
            o.copy(p).addScaledVector(d, LEN * k);
            o.y = Math.max(o.y + Math.sin(k * Math.PI) * 1.1, this.floor(o, 4) + 1.4);
            return o;
          };
          const q = new THREE.Vector3();
          this.beast('phoenix', c, TIME, 2.4, 'move', (k, o, f) => {
            path(k, o);
            f.copy(path(k + 0.03, q)).sub(o);
          }, 13);
          const met = new Set<Enemy>();
          this.field(TIME * 0.94, (at) => {
            const o = path(at / TIME, new THREE.Vector3());
            for (let i = 0; i < 3; i++) vfx.burst(A.copy(o).addScaledVector(B.set(flat.z, 0, -flat.x), rnd.range(-3.6, 3.6)), rnd.chance(0.3) ? '#ffe08a' : c, { n: 2, speed: 2.4, up: 1, size: 0.75, life: 0.7, grav: -1.4 });
            if (rnd.chance(0.7)) this.flakes(o, 'ash', '#ffcf7a', { n: 2, speed: 3, spread: 2.6, life: 1.7, size: 0.08, grav: -0.2 });
            for (const e of g.enemies.within(o, 4.2)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 8.8, true, d);
              this.burst(e.center(A).clone(), c, 2.2, 18);
            }
          }, () => this.burst(path(0.94, new THREE.Vector3()), c, 4.4, 46));
          if (w.down) stroke.scar(this.feet(w).addScaledVector(flat, 2), w.yaw, 34, 3, c, 1.25, 3.4);
          vfx.warp(p, 9, 0.5, 0.6);
          this.shake(w, 0.85, w.pos, 0.08);
        });
        break;

      // Flute ----------------------------------------------------------------------------------------
      case 'moonrings':
        for (const t of [0.35, 0.6]) on(t, () => {
          const p = heart(), met = new Set<Enemy>();
          this.say(w, 'note', 40);
          this.say(w, 'freeze', 24);
          vfx.ring(p, c, 11, 0.8);
          vfx.ring(p.clone().setY(p.y - 0.8), '#ffffff', 9, 0.7);
          this.flakes(p, 'snow', '#eaf6ff', { n: 26, speed: 9, spread: 0.8, life: 1.8, size: 0.12, grav: 0.5 });
          this.field(0.5, (s) => {
            for (const e of g.enemies.within(p, 1 + 18 * s)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 1.25);
              this.slow(w, e, 0.45, 2.2);
            }
          });
          this.shake(w, 0.16);
        });
        break;
      case 'chains':
        on(T, () => {
          const p = w.spot(6), all = this.g.enemies.within(p, 11).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)).slice(0, 6);
          this.say(w, 'chain', 40);
          this.say(w, 'freeze', 40);
          stroke.sigil(p.clone().setY(p.y + 0.12), 5, c, 2.2);
          for (const e of all) {
            const r = Math.max(1, e.radius * 1.5), hold = e.boss ? 1.3 : 2.2;
            this.g.arts.fx.streak(this.palm(w), e.center(new THREE.Vector3()), ICE, 0.3, 0.4);
            vfx.stand('links', ICE, hold, (k, o) => {
              o.position.copy(e.pos);
              o.rotation.y = g.time * 0.5 * (1 - k);
              const s = r * lerp(1.9, 1, smooth(0, 0.12, k));
              o.scale.set(s, Math.max(1, (e.top - e.pos.y) / 1.9), s);
              return e.dead ? 0 : smooth(0, 0.1, k) * smooth(1, 0.95, k);
            });
            this.hit(w, e, 1.5);
            this.slow(w, e, 0, hold);
            g.later(hold, () => {
              if (e.dead) return;
              fx.shards(e.center(A), 2.4, ICE, 0.2, 0.7, 4);
              this.say(w, 'shatter', 30);
              this.hit(w, e, 1.6, true);
            });
          }
          if (!all.length) this.flakes(p.setY(p.y + 1), 'snow', '#eaf6ff', { n: 24, speed: 4, spread: 2, life: 1.4 });
          this.shake(w, 0.2);
        });
        break;
      case 'melody':
        on(0.1, () => this.say(w, 'melody', 46));
        on(T, () => {
          const p = this.feet(w), r = 7.5;
          stroke.sigil(p.clone().setY(p.y + 0.12), r, c, 8);
          vfx.ring(p.clone().setY(p.y + 0.4), c, r * 1.3, 0.9);
          let tick = 0, tone = 0;
          this.field(8, (_t, dt) => {
            if (rnd.chance(dt * 40)) this.flakes(A.set(p.x, p.y + rnd.range(3, 6), p.z), 'snow', '#f4faff', { n: 2, speed: 0.6, up: -0.4, spread: r, life: 2.6, size: 0.11, grav: 0.35 });
            if (rnd.chance(dt * 10)) vfx.mote(p.x + rnd.range(-r, r) * 0.7, p.y + 0.3, p.z + rnd.range(-r, r) * 0.7, c, 0.22, 1.7, 0.8);
            if ((tone -= dt) < 0) {
              tone = 1.6;
              vfx.ring(A.copy(p).setY(p.y + 0.25), c, r, 1.4);
            }
            for (const e of g.enemies.within(p, r)) this.slow(w, e, 0.55, 0.3);
            if ((tick -= dt) > 0) return;
            tick = 0.5;
            if (w.pos.distanceTo(p) < r) w.bless('heal', 0.018, 0);
            // Friends are healed by where they stand, not by where she is.
            if (!w.real && g.player.pos.distanceTo(p) < r) w.bless('heal', 0.018, 999);
          });
        });
        break;
      case 'echo':
        on(T, () => {
          const p = w.pos.clone().addScaledVector(dir(), 1.6);
          p.y += 2.1;
          this.say(w, 'note');
          vfx.ring(p, c, 3, 0.5);
          let wait = 0.3;
          this.field(9, (t, dt) => {
            const q = A.copy(p).setY(p.y + 0.14 * Math.sin(t * 2.4));
            if (rnd.chance(dt * 26)) vfx.mote(q.x + rnd.range(-0.3, 0.3), q.y + rnd.range(-0.3, 0.3), q.z + rnd.range(-0.3, 0.3), c, 0.3, 0.6, 0.1);
            if ((wait -= dt) > 0) return;
            wait = 0.42;
            const from = q.clone();
            vfx.ring(from, c, 1.1, 0.5);
            vfx.ring(from, c, 0.9, 0.4, Math.PI / 2);
            const e = g.enemies.within(p, 19).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
            if (!e) return;
            this.say(w, 'note', 30);
            this.fly(w, 'wave', { from, dir: e.center(B).clone().sub(from).normalize(), speed: 25, life: 0.9, size: 0.6, mult: 0.7, seek: e, turn: 9, met: (o) => this.slow(w, o, 0.65, 1) });
          }, () => fx.shards(p, 2, c, 0.16, 0.7, 2));
        });
        break;
      case 'moonfall': {
        const p = w.spot(9);
        on(0, () => {
          this.say(w, 'dharma', 80);
          vfx.circle(p, 8.6, T * dur, c);
          vfx.stand('moon', c, dur * 1.02, (k, o) => {
            const t = k * 1.02, down = smooth(T - 0.2, T, t) ** 2;
            o.position.copy(p).setY(p.y + lerp(26, 2.2, down));
            o.rotation.set(0.2, g.time * 0.3, 0.1);
            o.scale.setScalar(5.2 * smooth(0, 0.34, t) * (1 - 0.65 * smooth(T, T + 0.1, t)));
            return smooth(0, 0.2, t) * smooth(T + 0.1, T + 0.01, t);
          });
        });
        on(T, () => {
          this.say(w, 'palm', 90);
          this.say(w, 'shatter', 70);
          stroke.crater(p, 9.6, c, 3);
          stroke.gust(p, 3, '#dfe8f4', 54);
          fx.shards(A.copy(p).setY(p.y + 2), 12, ICE, 0.6, 1.3, 4);
          for (let i = 0; i < 2; i++) g.later(i * 0.12, () => vfx.ring(A.copy(p).setY(p.y + 0.5), i ? '#ffffff' : c, 15, 0.9));
          vfx.beam(p, c, 5, 34, 0.9);
          vfx.warp(A.copy(p).setY(p.y + 1), 14, 0.7, 0.6);
          this.flakes(A.copy(p).setY(p.y + 2), 'snow', '#f4faff', { n: 60, speed: 12, up: 5, spread: 3, life: 2.6, size: 0.14, grav: 0.8 });
          g.sky.flash = Math.max(g.sky.flash, 0.35);
          for (const e of this.round(w, p, 9, 7, true)) this.slow(w, e, 0, 1.2);
          this.shake(w, 1, p, 0.12);
        });
        break;
      }
      case 'river':
        on(T, () => {
          const d = dir(), from = this.feet(w), met = new Set<Enemy>(), side = new THREE.Vector3(d.z, 0, -d.x);
          this.say(w, 'freeze', 70);
          stroke.scar(from.clone().addScaledVector(d, 1), w.yaw, 31, 3.6, ICE, 0.55, 3);
          for (let i = 0; i < 12; i++) g.later(i * 0.045, () => {
            const q = from.clone().addScaledVector(d, 2.6 + i * 2.5);
            q.y = this.floor(q, 3);
            for (const s of [-1, 0, 1]) this.spike(q.clone().addScaledVector(side, s * 1.7 + rnd.range(-0.4, 0.4)).addScaledVector(d, rnd.range(-0.8, 0.8)), (s ? 1.4 : 2.7) + rnd.range(0, 0.7), s ? 1.2 : 1.7, 2, ICE);
            this.flakes(q.setY(q.y + 1.4), 'snow', '#f4faff', { n: 6, speed: 3, up: 2, spread: 1.6, life: 1.6, size: 0.11 });
            this.say(w, i % 3 ? 'swing' : 'shatter', 40);
            for (const e of g.enemies.within(q, 3.2)) if (!met.has(e)) {
              met.add(e);
              this.hit(w, e, 7.8, true);
              this.slow(w, e, 0, 1.5);
            }
            this.shake(w, 0.35, q);
          });
        });
        break;

      // Bow ------------------------------------------------------------------------------------------
      case 'pierce':
        on(T, () => {
          const { from, dir: d } = this.sight(w, 46);
          this.say(w, 'twang');
          this.say(w, 'qi');
          this.arrow(w, from, d, { mult: 3, size: 2.6, speed: 96, life: 0.5, through: true, r: 1.5 });
          this.hoops(from, d, 9, 2.4, 1.1, 0.14, c, 0.02);
          fx.streak(from, from.clone().addScaledVector(d, 46), c, 0.34, 0.5);
          vfx.warp(from, 4, 0.5, 0.3);
          this.gust(w, 0.9);
          this.shake(w, 0.3, w.pos, 0.04);
        });
        break;
      case 'retreat':
        on(0.16, () => {
          this.say(w, 'dodge');
          this.image(w, c, 0.45);
          this.gust(w, 0.9);
          w.dash(dir().negate(), 8.5, 0.3);
          this.flakes(heart(), 'leaf', LEAF, { n: 16, speed: 3, life: 1.6, size: 0.13 });
        });
        on(T, () => {
          const { from, dir: d, t } = this.sight(w, 34);
          this.say(w, 'twang');
          for (let i = -1; i <= 1; i++) this.arrow(w, from, d.clone().applyAxisAngle(UP, i * 0.12), { mult: 1.05, size: 1.3, speed: 60, seek: i ? null : t, turn: 6, r: 0.8, heavy: !i, end: (p) => this.burst(p.clone(), c, 1.2, 8) });
        });
        break;
      case 'snare':
        on(T, () => {
          const p = w.spot(9), { from } = this.sight(w, 30);
          this.say(w, 'twang');
          this.arrow(w, from, p.clone().sub(from).normalize(), { mult: 0, size: 1.4, speed: 80, life: Math.max(0.05, p.distanceTo(from) / 80), r: 0.01, through: true });
          g.later(p.distanceTo(from) / 80, () => {
            this.say(w, 'raise', 40);
            stroke.sigil(p.clone().setY(p.y + 0.12), 5.4, LEAF, 2.6);
            stroke.crater(p, 3.4, LEAF, 1.6);
            this.flakes(A.copy(p).setY(p.y + 0.8), 'leaf', LEAF, { n: 34, speed: 5, up: 3, spread: 2, life: 2, size: 0.15 });
            const all = this.round(w, p, 5.4, 2.2, true);
            const grow = (at: () => THREE.Vector3, r: number, high: number, sec: number, gone: () => boolean) =>
              vfx.stand('vines', LEAF, sec, (k, o) => {
                o.position.copy(at());
                o.scale.set(r, high, r);
                return gone() ? 0 : smooth(0, 0.22, k) * smooth(1, 0.86, k);
              });
            if (!all.length) for (let i = 0; i < 3; i++) grow(() => A.copy(p).add(B.set(Math.cos(i * 2.1) * 2, 0, Math.sin(i * 2.1) * 2)), 1.2, 1.5, 1.7, () => false);
            for (const e of all.slice(0, 8)) {
              const hold = e.boss ? 1.4 : 2.5;
              this.slow(w, e, 0, hold);
              grow(() => e.pos, Math.max(1.05, e.radius * 1.6), Math.max(1.25, (e.top - e.pos.y) / 1.25), hold, () => e.dead);
            }
            this.shake(w, 0.25, p);
          });
        });
        break;
      case 'starrain':
        on(T, () => {
          const p = w.spot(9);
          this.say(w, 'twang');
          this.arrow(w, heart().setY(w.pos.y + 1.9), ahead(w.yaw).multiplyScalar(0.25).setY(1).normalize(), { mult: 0, size: 2, speed: 70, life: 0.4, r: 0.01, through: true });
          vfx.circle(p, 6.2, 0.6, c);
          stroke.sigil(p.clone().setY(p.y + 13), 5, c, 2.4);
          this.say(w, 'rain', 60);
          for (let i = 0; i < 26; i++) g.later(0.42 + i * 0.07, () => {
            const a = rnd.range(0, TAU), r = 6 * Math.sqrt(rnd.next()), q = new THREE.Vector3(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
            this.arrow(w, q.clone().add(A.set(-1.6, 14, -1)), B.set(1.6, -14, 1).normalize().clone(), { mult: 0, size: 1.2, speed: 60, life: 0.4, r: 0.01, end: (o) => {
              vfx.ring(A.copy(o).setY(this.floor(o) + 0.15), c, 1.5, 0.3);
              for (const e of this.g.enemies.within(o, 1.9)) this.hit(w, e, 0.52);
              if (i % 4 === 0) this.shake(w, 0.12, o);
            } });
          });
        });
        break;
      case 'hunter':
        on(T, () => {
          this.say(w, 'cry', 60);
          vfx.ring(this.palm(w), c, 2.4, 0.5);
          const at = w.pos.clone().setY(w.pos.y + 3), aim = new THREE.Vector3(), v = new THREE.Vector3(0, 6, 0);
          let [prey, wait] = [null as Enemy | null, 0.6];
          this.beast('phoenix', c, 10, 0.42, 'move', (_k, o, f) => {
            o.copy(at);
            f.copy(v);
          }, 9);
          this.field(10, (t, dt) => {
            wait -= dt;
            if (!prey && wait <= 0) {
              prey = g.enemies.within(w.pos, 22).sort((a, b) => a.pos.distanceToSquared(at) - b.pos.distanceToSquared(at))[0] ?? null;
              if (prey) this.say(w, 'cry', 14);
            }
            if (prey?.dead) prey = null;
            // Round over her head, until there is somebody to fall upon.
            if (prey) prey.center(aim);
            else aim.set(w.pos.x + Math.cos(t * 1.7) * 4.2, w.pos.y + 4.4 + 0.5 * Math.sin(t * 1.3), w.pos.z + Math.sin(t * 1.7) * 4.2);
            const far = aim.distanceTo(at);
            v.lerp(A.copy(aim).sub(at).setLength(prey ? 27 : clamp(far * 3, 4, 17)), 1 - Math.exp(-(prey ? 7 : 3.4) * dt));
            at.addScaledVector(v, dt);
            if (rnd.chance(dt * 40)) vfx.mote(at.x, at.y, at.z, c, 0.26, 0.5, 0);
            if (!prey || far > prey.radius + 0.9) return;
            this.hit(w, prey, 1.25, false, v.clone().normalize());
            stroke.star(at, 1.2, c, 0.16);
            this.flakes(at, 'leaf', c, { n: 6, speed: 4, life: 1, size: 0.1 });
            v.multiplyScalar(0.5).setY(15);
            prey = null;
            wait = 0.5;
          });
        });
        break;
      case 'suns':
        on(T, () => {
          const { from, dir: d } = this.sight(w, 40);
          const near = g.enemies.within(w.pos, 34).filter((e) => Math.abs(angleDelta(w.yaw, Math.atan2(e.pos.x - w.pos.x, e.pos.z - w.pos.z))) < 1.4).sort((a, b) => a.pos.distanceToSquared(w.pos) - b.pos.distanceToSquared(w.pos)), t = w.goal(40);
          this.gust(w, 1.4);
          stroke.sigil(from.clone().addScaledVector(d, 0.6), 2.6, '#ffc24a', 1.1, d.clone());
          for (let i = 0; i < 9; i++) g.later(i * 0.055, () => {
            const o = d.clone().applyAxisAngle(UP, (i - 4) * 0.16).setY(d.y + 0.34 - 0.05 * Math.abs(i - 4)).normalize();
            this.say(w, 'twang', 40);
            this.arrow(w, from, o, { mult: 1.15, size: 1.8, speed: 44, life: 1.05, color: '#ffb83a', seek: near.length ? near[i % near.length] : t, turn: 5.5, r: 0.9, heavy: true, end: (q) => {
              // A small sun, for as long as it lasts.
              const p = q.clone();
              vfx.stand('moon', '#ffb83a', 0.42, (k, m) => {
                m.position.copy(p);
                m.scale.setScalar(0.4 + 1.5 * smooth(0, 0.5, k));
                return smooth(1, 0.3, k);
              });
              this.burst(p, FIRE, 2.8, 20);
              vfx.ring(p, '#ffd27a', 4.4, 0.45);
              this.say(w, 'blast', 60);
              this.round(w, p, 3.1, 0.75);
              this.shake(w, 0.34, p);
            } });
          });
          g.sky.flash = Math.max(g.sky.flash, 0.25);
          this.shake(w, 0.4, w.pos, 0.06);
        });
        break;
    }
    return cues.sort((a, b) => a.t - b.t);
  }
  private palm(w: Wielder) {
    return w.human ? w.human.rig.bones.handL.localToWorld(new THREE.Vector3(0, -0.08, 0)) : w.pos.clone().setY(w.pos.y + 1.2);
  }
}
