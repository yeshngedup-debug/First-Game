import * as THREE from 'three';
import { clamp, damp, dampAngle, Facing, rnd } from '../core/math';
import { bus } from '../core/state';
import { ageOf, BALM, BALM_AT, BALM_EVERY, FED, GROWN, MEAL, mightOf, petName, petOf, PREY, PRIZE, SATED, sizeOf, type PetDef, type PetKind } from '../data/pets';
import { CUSHION } from '../data/home';
import { bodyHere, bringBody, enemyModel, type BeastAnim, type EnemyModel } from '../entities/beasts';
import { Garb } from '../entities/garb';
import type { Game } from '../game';
import { RING } from '../world/layout';
import type { Enemy } from './enemies';
import { nearLens } from './player';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** Bodies that are out walking, by kind. As long as one is, nobody may put its pictures away. */
const out = new Map<string, number>();
export const steeds = (body: string) => !!out.get(body);
/** How high the back of each kind is, and how far ahead of the middle one sits on it, as it was sculpted. */
const backs = new Map<string, [number, number]>();
const backOf = (m: EnemyModel): [number, number] => {
  let q = backs.get(m.body);
  if (q) return q;
  const { root, chest } = m.rig.bones;
  const z = root.position.z + chest.position.z * 0.62;
  const p = m.rig.mesh.geometry.attributes.position;
  let y = 0;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.06 && Math.abs(p.getZ(i) - z) < 0.08) y = Math.max(y, p.getY(i));
  backs.set(m.body, (q = [y || root.position.y * 1.2, z]));
  return q;
};

/** The body of a spirit beast, whoever it belongs to. */
export class Steed {
  model: EnemyModel;
  garb: Garb;
  pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  /** Where somebody sits on it, in the world, and how far it leans forward there. */
  seat = new THREE.Vector3();
  lean = 0;
  private spot = new THREE.Object3D();
  private facing = new Facing();
  private hop = 0;
  private size = 0;
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1.2, true);

  /** Only a grown deer has antlers. */
  private crowned: boolean;

  constructor(private g: Game, public kind: PetKind, public grown: number) {
    this.crowned = kind === 'deer' && grown >= GROWN;
    this.model = enemyModel(kind, this.crowned);
    out.set(kind, (out.get(kind) ?? 0) + 1);
    const { rig } = this.model;
    rig.reset();
    this.garb = new Garb(rig, true);
    const [y, z] = backOf(this.model);
    this.spot.position.set(0, y - rig.bones.root.position.y, z - rig.bones.root.position.z);
    rig.bones.root.add(this.spot);
    g.scene.add(rig.group);
  }
  /** Whether this body will do for such a beast. */
  fits(kind: string, grown: number) {
    return kind === this.kind && this.crowned === (kind === 'deer' && grown >= GROWN);
  }
  get shown() {
    return this.model.rig.group.visible;
  }
  set shown(on: boolean) {
    this.model.rig.group.visible = on;
  }
  /** Its height at the shoulder, in metres. */
  get high() {
    return petOf(this.kind)!.back * this.size;
  }
  dispose() {
    out.set(this.kind, (out.get(this.kind) ?? 1) - 1);
    this.model.rig.group.removeFromParent();
    this.model.rig.dispose();
  }
  /** Puts it somewhere at once. */
  set(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, this.g.world.ground(x, z, y + 1, true), z);
    this.yaw = yaw;
    this.speed = 0;
  }
  /** Runs towards a place at most so fast, and stands on whatever is there. */
  go(dt: number, x: number, z: number, near: number, most: number) {
    const { world } = this.g;
    const [dx, dz] = [x - this.pos.x, z - this.pos.z], d = Math.hypot(dx, dz);
    const want = d > near ? clamp((d - near) * 2.2 + 1, 1, most) : 0;
    this.speed = damp(this.speed, want, want > this.speed ? 4 : 7, dt);
    if (want) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 7, dt);
    if (this.speed > 0.05) {
      this.pos.x += Math.sin(this.yaw) * this.speed * dt;
      this.pos.z += Math.cos(this.yaw) * this.speed * dt;
      world.collide(this.pos, 0.45);
    }
    let h = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.8, true);
    // Where it is too deep to stand it swims, with its back out of the water.
    const top = world.water;
    if (top !== null) h = Math.max(h, top - this.high * 0.72);
    this.pos.y = h > this.pos.y ? damp(this.pos.y, h, 20, dt) : Math.max(h, this.pos.y - 24 * dt);
    return d;
  }
  draw(dt: number, a: Partial<BeastAnim> = {}, air = false) {
    const { rig } = this.model;
    const q = rig.group;
    this.size = this.size ? damp(this.size, sizeOf(this.grown), 1.2, dt) : sizeOf(this.grown);
    const k = (petOf(this.kind)!.back / backOf(this.model)[0]) * this.size;
    q.scale.setScalar(k);
    q.position.copy(this.pos);
    q.rotation.y = this.facing.to(this.yaw, 16, 11, dt);
    this.hop = damp(this.hop, air ? 0.3 : 0, 12, dt);
    this.model.animate(Math.max(dt, 1e-4), { speed: this.speed, state: 'move', t: 0, ground: this.under, hop: this.hop, ...a });
    q.updateMatrixWorld(true);
    this.spot.getWorldPosition(this.seat);
    // How far its back is tipped, without what it is leaning on.
    B.set(0, 0, 1).transformDirection(this.spot.matrixWorld);
    this.lean = -Math.asin(clamp(B.y, -1, 1));
    const far = this.g.cam.cam.position.distanceTo(this.pos);
    rig.setOutline(far < 32);
    rig.mesh.castShadow = far < 80;
  }
}

/** The spirit beast of this player: it hatches, eats, grows, fights beside them, and in the end carries them. */
export class Pets {
  steed: Steed | null = null;
  /** Seconds until it may come back, after it had to stay behind. */
  private wait = 0;
  private cd = 0;
  private act: { t: number; d: number; foe: Enemy; hit: boolean } | null = null;
  private eats = 0;
  private balm = 4;
  private told = 0;

  constructor(private g: Game) {
    bus.on('kill', (_: string, e?: Enemy) => {
      if (this.steed?.shown && e && e.pos.distanceTo(this.steed.pos) < 40) this.grow(e.boss ? PRIZE : PREY);
    });
    bus.on('realm', () => g.later(9, () => this.news()));
  }
  get def(): PetDef | null {
    return petOf(this.g.state.s.beast);
  }
  /** The one that walks along. */
  get me() {
    return this.g.state.s.beasts[this.g.state.s.beast] ?? null;
  }
  get grown() {
    return (this.me?.grown ?? 0) >= GROWN;
  }
  /** Seconds until it is hungry again. */
  sated(id = this.g.state.s.beast) {
    return Math.max(0, (this.g.state.s.beasts[id]?.full ?? 0) - this.g.state.s.play);
  }
  private news() {
    if (this.g.state.eggs) bus.emit('toast', 'A spirit egg has rolled into your path, still warm. Choose what hatches from it under Bonds, {bonds}', 'good');
  }
  /** An egg opens for whoever has one. */
  hatch(id: string) {
    const { state, audio } = this.g;
    const def = petOf(id);
    if (!def || state.s.beasts[id] || !state.eggs) return false;
    state.s.beasts[id] = { name: def.name, grown: 0, full: 0 };
    state.s.beast = id;
    audio.play('bond');
    bus.emit('banner', def.name, `${def.kind}. It opens its eyes, and you are the first thing it sees`, 'gold');
    state.save();
    return true;
  }
  /** Another of them walks along from now on, or none. */
  call(id: string) {
    const { state, player } = this.g;
    if (id && !state.s.beasts[id]) return;
    player.dismount();
    state.s.beast = id;
    this.wait = 0;
    this.g.audio.play('ui');
  }
  rename(id: string, name: string) {
    const b = this.g.state.s.beasts[id];
    if (b) b.name = petName(name, b.name);
  }
  feed(id: string, meal: number) {
    const { g } = this, { state, audio, vfx } = g;
    const b = state.s.beasts[id], food = petOf(id)?.eats[meal];
    if (!b || !food) return false;
    if (this.sated(id) > 0) {
      bus.emit('toast', `${b.name} has eaten enough for now`, 'info');
      return false;
    }
    if (!state.pay(food)) return false;
    b.full = state.s.play + SATED;
    audio.play('pick');
    audio.play('breath');
    if (id === state.s.beast) {
      this.eats = 2.6;
      if (this.steed?.shown) vfx.burst(A.copy(this.steed.pos).setY(this.steed.pos.y + 0.8), petOf(id)!.color, { n: 18, speed: 1.6, up: 1.8, grav: -0.7, size: 0.22, life: 1.1, spread: 0.4 });
    }
    this.grow(MEAL * (g.home.has('bed') ? CUSHION : 1), id);
    return true;
  }
  private grow(n: number, id = this.g.state.s.beast) {
    const b = this.g.state.s.beasts[id];
    if (!b || b.grown >= GROWN) return;
    const was = ageOf(b.grown);
    b.grown = Math.min(GROWN, b.grown + n);
    if (this.steed?.kind === id) this.steed.grown = b.grown;
    const age = ageOf(b.grown);
    if (age === was) return;
    this.g.audio.play('stage');
    if (age === 2) {
      bus.emit('banner', `${b.name} is grown`, 'Its back is broad enough for two journeys at once', 'gold');
      this.g.later(3, () => bus.emit('toast', `Ride ${b.name} with {ride}`, 'good'));
    } else bus.emit('toast', `${b.name} is no longer a cub`, 'good');
  }
  /** Up on its back, or down again. */
  ride() {
    const { g } = this, p = g.player;
    if (p.riding) return p.dismount();
    const why = !this.def ? (g.state.eggs ? 'A spirit egg is waiting for you under Bonds, {bonds}' : 'You have no beast to ride. The first egg comes with Foundation Establishment')
      : !this.grown ? `${this.me!.name} is still too small to carry you`
      : g.tower.on ? 'The bells let nobody ride here'
      : g.ring.on ? 'No beast steps over the red rope'
      : g.home.inside ? 'There is no room to ride in here'
      : g.tribulation.active ? 'No beast stays under a sky like this'
      : g.realm.duel ? 'A duel is fought on foot'
      : p.mode !== 'ground' || !p.alive || p.caught > 0 ? 'Stand on firm ground first'
      : !this.steed ? `${this.me!.name} is on its way` : '';
    if (!why) return p.mount();
    bus.emit('toast', why, 'warn');
    g.audio.play('deny');
  }
  /** Under its rider: it is where they are, and they sit where its back is. */
  carry(dt: number, pos: THREE.Vector3, yaw: number, speed: number, air: boolean) {
    const s = this.steed;
    if (!s) return null;
    s.pos.copy(pos);
    s.yaw = yaw;
    s.speed = speed;
    s.shown = true;
    this.act = null;
    s.draw(dt, {}, air);
    s.model.rig.fade(nearLens(this.g, pos) * 0.8);
    return s;
  }
  private puff() {
    const { steed, g, def } = this;
    if (steed && def) g.vfx.burst(A.copy(steed.pos).setY(steed.pos.y + steed.high * 0.7), def.color, { n: 22, speed: 3, up: 1, size: 0.24, life: 0.6, spread: 0.5, grav: 0 });
  }
  private hide() {
    if (!this.steed?.shown) return;
    this.puff();
    this.steed.shown = false;
    this.act = null;
  }
  update(dt: number) {
    const { g, def, me } = this;
    const p = g.player;
    if (this.told < 1 && (this.told += dt / 20) >= 1) this.news();
    if (!def || !me) {
      if (this.steed) {
        this.hide();
        this.steed.dispose();
        this.steed = null;
      }
      return;
    }
    if (this.steed && !this.steed.fits(def.id, me.grown)) {
      this.hide();
      this.steed.dispose();
      this.steed = null;
      this.wait = 0;
    }
    void bringBody(def.id, g.state.s.play);
    if (!bodyHere(def.id)) return;
    if (!this.steed) {
      this.steed = new Steed(g, def.id, me.grown);
      this.steed.shown = false;
    }
    const s = this.steed;
    s.garb.wear(g.state.s.dress[def.id] ?? '');
    if (p.riding) return;
    // It cannot follow into the air or the depths, and finds its way back on its own.
    this.wait -= dt;
    if (p.aloft || p.mode === 'swim') {
      this.hide();
      this.wait = 0.5;
      return;
    }
    const side = () => s.set(p.pos.x + Math.cos(p.yaw) * 2.1 - Math.sin(p.yaw), p.pos.y, p.pos.z - Math.sin(p.yaw) * 2.1 - Math.cos(p.yaw), p.yaw);
    if (!s.shown) {
      if (this.wait > 0 || (p.mode !== 'ground' && p.mode !== 'sit')) return;
      side();
      s.shown = true;
      this.puff();
    } else if (s.pos.distanceTo(p.pos) > 34) {
      this.puff();
      side();
      this.puff();
    }
    if (g.ring.on) {
      s.set(RING.x - 6, RING.top + 4, RING.z + 19.4, Math.atan2(p.pos.x - s.pos.x, p.pos.z - s.pos.z));
      s.draw(dt);
      return;
    }
    this.cd -= dt;
    this.eats -= dt;
    const might = g.state.atk * mightOf(me.grown) * (this.sated() > 0 ? FED : 1);
    if (def.id === 'deer') this.mend(dt, me.grown);
    const anim: Partial<BeastAnim> = {};
    const foe = this.act?.foe ?? (g.ui.talking ? null : this.prey(s));
    if (this.act) {
      const { act } = this;
      const gather = def.wide ? 0.42 : 0.24, blow = 0.34;
      act.t += dt;
      if (!act.foe.dead) s.yaw = dampAngle(s.yaw, Math.atan2(act.foe.pos.x - s.pos.x, act.foe.pos.z - s.pos.z), 9, dt);
      if (act.t < gather) [anim.state, anim.t] = ['windup', act.t / gather];
      else {
        [anim.state, anim.t] = ['strike', clamp((act.t - gather) / blow)];
        if (def.wide) anim.move = 'slam';
        if (!act.hit && act.t > gather + 0.1) {
          act.hit = true;
          this.strike(def, act.foe, might);
        }
      }
      s.go(dt, s.pos.x, s.pos.z, 1, 0);
      if (act.t > gather + blow) this.act = null;
    } else if (foe) {
      const d = s.go(dt, foe.pos.x, foe.pos.z, foe.radius + def.reach, 11);
      if (d < foe.radius + def.reach + 0.5) {
        s.yaw = dampAngle(s.yaw, Math.atan2(foe.pos.x - s.pos.x, foe.pos.z - s.pos.z), 9, dt);
        if (this.cd <= 0) {
          this.cd = def.cd * rnd.range(0.9, 1.15);
          this.act = { t: 0, d, foe, hit: false };
        }
      }
    } else {
      // At heel, on the side the companion leaves free.
      const [x, z] = [p.pos.x + Math.cos(p.yaw) * 1.9 - Math.sin(p.yaw) * 1.3, p.pos.z - Math.sin(p.yaw) * 1.9 - Math.cos(p.yaw) * 1.3];
      const still = p.speed < 0.5;
      s.go(dt, x, z, still ? 2.2 : 0.8, 24);
      if (still && s.speed < 0.3) s.yaw = dampAngle(s.yaw, Math.atan2(p.pos.x - s.pos.x, p.pos.z - s.pos.z), 1.6, dt);
      anim.graze = this.eats > 0 ? 1 : 0;
      this.apart(s);
    }
    s.draw(dt, anim);
    s.model.rig.fade(g.ui.talking ? 0 : nearLens(g, s.pos) * 0.9);
    if (rnd.chance(dt * 1.6)) g.vfx.mote(s.pos.x + rnd.range(-0.4, 0.4), s.pos.y + s.high * rnd.range(0.4, 1.1), s.pos.z + rnd.range(-0.4, 0.4), def.color, 0.12, 1.2, 0.3);
  }
  /** Never inside whoever it belongs to. */
  private apart(s: Steed) {
    const { pos } = this.g.player;
    const [dx, dz] = [s.pos.x - pos.x, s.pos.z - pos.z], d = Math.hypot(dx, dz), room = 0.45 + 0.4 * s.high;
    if (d >= room || d < 1e-3 || Math.abs(s.pos.y - pos.y) > 1.5) return;
    s.pos.x += (dx / d) * (room - d) * 0.5;
    s.pos.z += (dz / d) * (room - d) * 0.5;
  }
  /** Whatever its master is fighting. It never starts anything. */
  private prey(s: Steed) {
    const { enemies, player, ring } = this.g;
    // A bout is between two.
    if (ring.on) return null;
    let [best, bd] = [null as Enemy | null, 1e9];
    for (const e of enemies.list) {
      if (e.dead || e.st === 'idle' || e.st === 'home' || e.pos.distanceTo(player.pos) > 22 || (e.def.flying && this.def!.id !== 'fox') || Math.abs(e.pos.y - s.pos.y) > 6) continue;
      const d = e.pos.distanceTo(s.pos) - (e === player.target ? 6 : 0);
      if (d < bd) [best, bd] = [e, d];
    }
    return best;
  }
  private strike(def: PetDef, foe: Enemy, might: number) {
    const { g, steed } = this;
    const s = steed!;
    const dmg = might * def.mult * rnd.range(0.9, 1.1);
    if (def.id === 'fox') {
      const from = new THREE.Vector3(s.pos.x + Math.sin(s.yaw) * 0.6 * s.high, s.pos.y + s.high * 0.95, s.pos.z + Math.cos(s.yaw) * 0.6 * s.high);
      const dir = foe.center(new THREE.Vector3()).sub(from).normalize();
      g.vfx.shot('orb', { pos: from, dir, speed: 22, life: 1.2, color: def.color, size: 0.6 + 0.5 * s.high, step: (q) => {
        const e = g.enemies.touch(q.pos, 0.45);
        e?.hurt(dmg, s.pos);
        return !!e;
      } });
      return;
    }
    const far = foe.pos.distanceTo(s.pos) - foe.radius;
    if (far > def.reach + 1.4) return;
    A.set(s.pos.x + Math.sin(s.yaw) * 0.9, s.pos.y + 0.7 * s.high, s.pos.z + Math.cos(s.yaw) * 0.9);
    g.vfx.arc(A, s.yaw, rnd.range(-0.5, 0.5), def.color, 0.9 + s.high * (def.wide ? 1.1 : 0.5), rnd.chance(0.5) ? 1 : -1);
    if (!def.wide) return void foe.hurt(dmg, s.pos);
    for (const e of g.enemies.within(A.clone(), def.wide * (0.6 + 0.4 * s.high))) e.hurt(dmg, s.pos, false, true);
  }
  /** The deer closes wounds, wherever its master is within reach of its breath. */
  private mend(dt: number, grown: number) {
    const { g, steed } = this;
    const { s, maxHp } = g.state;
    this.balm -= dt;
    if (this.balm > 0 || g.ring.on || !g.player.alive || g.state.hurtRatio() > BALM_AT || steed!.pos.distanceTo(g.player.pos) > 16 || g.realm.blood.hot || g.realm.duel) return;
    this.balm = BALM_EVERY;
    s.hp = Math.min(maxHp, s.hp + maxHp * BALM * mightOf(grown));
    const at = g.player.pos;
    g.vfx.ring(A.copy(at).setY(at.y + 0.3), '#9ff0c0', 2.4, 0.6);
    g.vfx.burst(A.setY(at.y + 1), '#9ff0c0', { n: 16, speed: 1.8, up: 2, grav: -1, size: 0.26, life: 0.9 });
  }
}
