import * as THREE from 'three';
import { bus } from '../core/state';
import { clamp, damp, rnd } from '../core/math';
import { CAVE_COST, CAVE_LEVEL, MAT_NEAR, pieceOf, PIECES, putOf, ROOM, SMOKE_LASTS, type Put } from '../data/home';
import { today } from '../data/tasks';
import { weaponOf } from '../data/weapons';
import { ARMORY } from '../entities/humanoid';
import type { Game } from '../game';
import { GLOW, WARM, type Lamp } from '../world/architecture';
import { DEN } from '../world/courts';
import { BULK, GLOWS, NOTCHES, pieceGeo } from '../world/hearth';
import { holdOn } from '../world/isles';
import { CAVE, SHRINES } from '../world/layout';
import { propMat } from '../world/materials';

const A = new THREE.Vector3();
/** How high the floor of the cave lies. */
const FLOOR = CAVE.top + DEN.top + 0.02;
interface Stand { id: string; group: THREE.Group; mesh: THREE.Mesh; style: number; lamp: Lamp | null }

/** A cave of one's own: buying it, going there and back, and everything that is put into it. */
export class Home {
  private stands = new Map<string, Stand>();
  private arms: THREE.Mesh[] = [];
  private shown = '';
  /** What is being carried about, until it is put down again. */
  carry = '';
  /** Where its owner came from. */
  private back: THREE.Vector3 | null = null;
  private wasIn = false;
  constructor(private g: Game) {
    // The first heaven gives wings, and with them somewhere to fly to.
    bus.on('realm', () => g.later(13, () => !this.own && g.state.level < 8 && bus.emit('toast', 'High over the edge of the world a cave stands empty. Your map knows the way, {map}', 'good')));
  }
  private get s() {
    return this.g.state.s.home;
  }
  get own() {
    return this.s.own;
  }
  /** Somewhere on the isle of the cave, and so out of everybody's sight. */
  get inside() {
    const p = this.g.player?.pos;
    return !!p && this.own && Math.hypot(p.x - CAVE.x, p.z - CAVE.z) < CAVE.r + 6 && Math.abs(p.y - CAVE.top) < 40;
  }
  get open() {
    return this.g.state.level >= CAVE_LEVEL;
  }
  has(id: string) {
    return this.own && id in this.s.put;
  }
  private get now() {
    return this.g.realm.on ? this.g.realm.now : Date.now();
  }
  private get day() {
    return today(this.now);
  }

  buy() {
    const { state, audio } = this.g;
    if (this.own || !this.open || !state.pay(CAVE_COST)) return false;
    this.s.own = true;
    audio.play('realm');
    bus.emit('banner', 'A cave of your own', 'Nobody else will ever find it. It is a little empty', 'gold');
    state.save();
    return true;
  }
  enter() {
    const { g } = this;
    if (!this.own || this.inside) return false;
    const why = g.stuck();
    if (why) {
      bus.emit('toast', why, 'warn');
      g.audio.play('deny');
      return false;
    }
    this.back = g.player.pos.clone();
    g.player.sit(false);
    g.player.teleport(CAVE.x, CAVE.z + 8.5, FLOOR + 1);
    g.player.yaw = g.cam.yaw = Math.PI;
    g.cam.snap();
    g.audio.play('fly');
    bus.emit('banner', 'Your cave', this.s.put.mat ? 'It is as you left it' : 'Bare rock, and all the sky in the world', 'gold', true);
    return true;
  }
  leave() {
    const { g } = this;
    if (!this.inside) return;
    this.drop();
    g.player.sit(false);
    const q = this.back ?? SHRINES[0];
    g.player.teleport(q.x + (this.back ? 0 : 2.6), q.z + (this.back ? 0 : 2.6), this.back ? this.back.y + 1 : 0);
    this.back = null;
    g.audio.play('fly');
  }

  // Furniture ------------------------------------------------------------------------
  take(id: string) {
    const { state, audio } = this.g, p = pieceOf(id);
    if (!p || !this.own || this.has(id) || !state.pay({ stone: p.cost })) return false;
    this.s.put[id] = putOf(id);
    audio.play('chest');
    bus.emit('toast', `${p.name}: it stands in your cave now`, 'good');
    state.save();
    return true;
  }
  style(id: string, n: number) {
    const q = this.s.put[id];
    if (q && n >= 0 && n < 3) q[3] = n;
  }
  lift(id: string) {
    if (!this.has(id) || !this.inside) return;
    this.carry = id;
    this.g.audio.play('pick');
    bus.emit('toast', `You lift it. Walk and turn to where it should stand, then {use}`, 'info');
  }
  /** Where the carried thing would stand: before its owner, looking at them. */
  private spot(): Put {
    const { pos, yaw } = this.g.player, p = pieceOf(this.carry)!, far = p.room + 1;
    return [pos.x + Math.sin(yaw) * far - CAVE.x, pos.z + Math.cos(yaw) * far - CAVE.z, Math.atan2(-Math.sin(yaw), -Math.cos(yaw)), this.s.put[this.carry]?.[3] ?? 0];
  }
  /** Why it cannot stand there, or nothing. */
  private bar(id: string, q: Put) {
    if (Math.hypot(q[0], q[1]) + pieceOf(id)!.room * 0.6 > ROOM) return 'It would not stand there';
    const hit = Object.entries(this.s.put).find(([o, w]) => o !== id && Math.hypot(w[0] - q[0], w[1] - q[1]) < (pieceOf(o)!.room + pieceOf(id)!.room) * 0.82);
    return hit ? `${pieceOf(hit[0])!.name}: in the way` : '';
  }
  private drop() {
    this.carry = '';
    this.shown = '';
  }
  private set() {
    const q = this.spot(), id = this.carry;
    if (this.bar(id, q)) return this.g.audio.play('deny');
    this.s.put[id] = q.map((n, i) => (i < 3 ? Math.round(n * 100) / 100 : n)) as Put;
    this.drop();
    this.g.audio.play('thud');
    this.g.vfx.burst(A.set(q[0] + CAVE.x, FLOOR + 0.1, q[1] + CAVE.z), '#cfc4b0', { n: 14, speed: 2, up: 0.5, size: 0.4, life: 0.6, dust: true });
    this.g.state.save();
  }

  // What can be done here --------------------------------------------------------------
  private by(id: string, r: number) {
    const q = this.s.put[id], { pos } = this.g.player;
    return !!q && Math.hypot(pos.x - CAVE.x - q[0], pos.z - CAVE.z - q[1]) < r;
  }
  use(): { icon: string; label: string; act: () => void } | null {
    if (!this.inside) return null;
    const { g, s } = this;
    if (this.carry) {
      const why = this.bar(this.carry, this.spot());
      return { icon: 'hand', label: why || 'Put it down here', act: () => this.set() };
    }
    if (this.by('table', 2.3) && s.tea !== this.day) return { icon: 'soup', label: 'Drink tea', act: () => this.tea() };
    if (this.by('garden', 2.7) && s.herbs !== this.day) return { icon: 'leaf', label: 'Pick what has grown', act: () => this.pick() };
    if (this.by('burner', 2) && s.smoke <= g.state.s.play) return { icon: 'flame', label: 'Light the censer', act: () => this.light() };
    return { icon: 'hall', label: 'Arrange the cave', act: () => g.ui.panels.open('home') };
  }
  private tea() {
    const { g, s } = this, c = g.partners.companion;
    s.tea = this.day;
    g.state.s.hp = g.state.maxHp;
    g.player.spirit = g.state.maxSpirit;
    if (c) g.partners.gain(c, 2);
    g.player.salute('bow');
    g.audio.play('breath');
    g.vfx.burst(A.copy(g.player.pos).setY(g.player.pos.y + 1), '#f0dca0', { n: 22, speed: 1.6, up: 1.6, grav: -0.8, size: 0.26, life: 1.2 });
    bus.emit('toast', c ? `You drink to nothing in particular. ${c.def.name} fills your cup again` : 'You drink one cup, and leave the other one full', 'good');
    g.state.save();
  }
  private pick() {
    const { g, s } = this;
    s.herbs = this.day;
    g.state.add('herb', 6);
    g.state.add('lotus', 1);
    g.audio.play('pick');
    g.vfx.burst(A.set(CAVE.x + s.put.garden[0], FLOOR + 0.5, CAVE.z + s.put.garden[1]), '#9fe8b0', { n: 18, speed: 1.6, up: 1.8, grav: -0.5, size: 0.22, life: 1 });
    g.state.save();
  }
  private light() {
    const { g, s } = this;
    s.smoke = g.state.s.play + SMOKE_LASTS;
    g.audio.play('burn');
    bus.emit('toast', 'The smoke stays in your sleeves. For an hour everything you defeat gives 12% more qi', 'good');
    g.state.save();
  }

  // Every frame ------------------------------------------------------------------------
  update(dt: number) {
    const { g, inside } = this;
    if (inside !== this.wasIn) {
      this.wasIn = inside;
      if (inside) g.realm.hide();
      else this.drop();
    }
    if (!this.own) return this.guard();
    if (!inside) {
      if (this.stands.size && g.player.pos.distanceTo(A.set(CAVE.x, CAVE.top, CAVE.z)) > 700) this.clear();
      return;
    }
    this.build();
    const { pos, vel, aloft } = g.player;
    // Nobody falls off the edge of their own home.
    if (!aloft) holdOn(CAVE, pos, vel);
    for (const [id, st] of this.stands) {
      const q = this.s.put[id];
      if (!q) continue;
      if (id === this.carry) {
        const [x, z, turn] = this.spot(), ok = !this.bar(id, [x, z, turn, 0]);
        st.group.position.set(damp(st.group.position.x, x + CAVE.x, 14, dt), FLOOR + 0.35 + Math.sin(g.time * 3) * 0.04, damp(st.group.position.z, z + CAVE.z, 14, dt));
        st.group.rotation.y = turn;
        if (rnd.chance(dt * 24)) {
          const a = rnd.range(0, 6.283), r = pieceOf(id)!.room;
          g.vfx.mote(st.group.position.x + Math.cos(a) * r, FLOOR + 0.05, st.group.position.z + Math.sin(a) * r, ok ? '#a8ffe2' : '#ff6a5a', 0.16, 0.7, 0.8);
        }
        continue;
      }
      if (aloft || Math.abs(pos.y - FLOOR) > 2.5) continue;
      const [c, n] = [Math.cos(q[2]), Math.sin(q[2])];
      for (const [lx, lz, r] of BULK[id] ?? []) {
        const [x, z] = [CAVE.x + q[0] + lx * c + lz * n, CAVE.z + q[1] - lx * n + lz * c], [dx, dz] = [pos.x - x, pos.z - z], d = Math.hypot(dx, dz), R = r + 0.35;
        if (d < R && d > 1e-3) [pos.x, pos.z] = [x + (dx / d) * R, z + (dz / d) * R];
      }
    }
    const { s } = this, { state } = g;
    if (this.has('spring') && this.by('spring', 1.6) && this.carry !== 'spring') {
      state.s.hp = Math.min(state.maxHp, state.s.hp + state.maxHp * 0.28 * dt);
      g.player.spirit = Math.min(state.maxSpirit, g.player.spirit + state.maxSpirit * 0.28 * dt);
      if (rnd.chance(dt * 8)) g.vfx.mote(pos.x + rnd.range(-0.7, 0.7), FLOOR + 0.3, pos.z + rnd.range(-0.7, 0.7), '#e8fffa', rnd.range(0.2, 0.4), 1.4, 0.7);
    }
    if (this.has('spring') && rnd.chance(dt * 5)) g.vfx.mote(CAVE.x + s.put.spring[0] + rnd.range(-1.2, 1.2), FLOOR + 0.3, CAVE.z + s.put.spring[1] + rnd.range(-1.2, 1.2), '#ffffff', rnd.range(0.3, 0.6), 2.4, 0.5);
    if (this.has('burner') && s.smoke > state.s.play && rnd.chance(dt * 14)) g.vfx.mote(CAVE.x + s.put.burner[0] + rnd.range(-0.08, 0.08), FLOOR + 1.05, CAVE.z + s.put.burner[1] + rnd.range(-0.08, 0.08), '#d8e4ea', rnd.range(0.14, 0.26), 3, 0.65);
  }
  /** A wind keeps those away who fly here before the cave is theirs. */
  private guard() {
    const { pos } = this.g.player, [dx, dz] = [pos.x - CAVE.x, pos.z - CAVE.z], d = Math.hypot(dx, dz);
    if (d > 120 || pos.y < CAVE.top - 160) return;
    pos.x = CAVE.x + (dx / (d || 1)) * 120;
    pos.z = CAVE.z + (dz / (d || 1)) * 120;
    if (!this.warned) bus.emit('toast', this.open ? 'A wind keeps you off. Whoever wants to live here has to ask for the cave first, on the map' : 'A wind keeps you off', 'info');
    this.warned = true;
  }
  private warned = false;
  /** Sees to it that everything stands where it was put, in the shape it was given. */
  private build() {
    const { put } = this.s, key = JSON.stringify(put) + (put.rack ? this.g.state.s.arms.join() : '') + this.carry;
    if (key === this.shown) return;
    this.shown = key;
    for (const { id } of PIECES) {
      const q = put[id];
      if (!q) continue;
      let st = this.stands.get(id);
      if (!st) {
        const group = new THREE.Group(), mesh = new THREE.Mesh(pieceGeo(id, q[3]), propMat);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        this.g.scene.add(group);
        const l = GLOWS[id];
        st = { id, group, mesh, style: q[3], lamp: l ? { x: 0, y: FLOOR + l[0], z: 0, r: l[1], c: id === 'gate' || id === 'spring' ? GLOW : WARM } : null };
        if (st.lamp) this.g.world.extra.add(st.lamp);
        this.stands.set(id, st);
      }
      if (st.style !== q[3]) [st.mesh.geometry, st.style] = [pieceGeo(id, q[3]), q[3]];
      if (id !== this.carry) {
        st.group.position.set(CAVE.x + q[0], FLOOR, CAVE.z + q[1]);
        st.group.rotation.y = q[2];
      }
      if (st.lamp) [st.lamp.x, st.lamp.z] = [CAVE.x + q[0], CAVE.z + q[1]];
    }
    this.hang();
  }
  /** The five finest weapons that are owned lean in the rack. */
  private hang() {
    for (const m of this.arms.splice(0)) m.removeFromParent();
    const rack = this.stands.get('rack'), { kit } = ARMORY;
    if (!rack || !kit) return;
    const own = this.g.state.s.arms.map(weaponOf).filter((w) => kit.pieces.has(w.id)).sort((a, b) => b.tier - a.tier).slice(0, 5);
    own.forEach((w, i) => {
      const { geo } = kit.pieces.get(w.id)!, m = new THREE.Mesh(geo, kit.mat);
      geo.computeBoundingBox();
      const box = geo.boundingBox!, tall = box.max.y - box.min.y, up = tall > 0.7 ? 0 : 0.42, [x, y, z] = NOTCHES[[2, 1, 3, 0, 4][i]];
      m.position.set(x - (box.max.x + box.min.x) / 2, y + up - box.min.y, z + 0.06);
      m.rotation.x = -clamp(0.06 / Math.max(tall, 0.6), 0, 0.12);
      m.castShadow = true;
      rack.group.add(m);
      this.arms.push(m);
    });
  }
  private clear() {
    for (const st of this.stands.values()) {
      st.group.removeFromParent();
      if (st.lamp) this.g.world.extra.delete(st.lamp);
    }
    this.stands.clear();
    this.arms = [];
    this.shown = '';
  }
  /** Whether somebody who sits here sits near the mat. */
  get rests() {
    return this.has('mat') && this.inside && this.by('mat', MAT_NEAR);
  }
}
