import * as THREE from 'three';
import { bus } from '../core/state';
import { angleDelta, clamp, damp, dampAngle, lerp, rnd, smooth } from '../core/math';
import { REALMS, SKILLS, STAGES } from '../data/content';
import { Humanoid, type Act, type Look } from '../entities/humanoid';
import type { Game } from '../game';
import { ISLES, SHRINES } from '../world/layout';
import type { Enemy } from './enemies';
import { Trail } from './vfx';

/** Anything an enemy can attack. */
export interface Actor {
  pos: THREE.Vector3;
  radius: number;
  alive: boolean;
  hurt(dmg: number, from: THREE.Vector3): void;
}

/** How far to dissolve an ally who has stepped between the lens and the player. */
export const nearLens = (g: Game, p: THREE.Vector3) => {
  const c = g.cam.cam.position;
  return smooth(2.6, 1.5, Math.hypot(c.x - p.x, c.y - p.y - 1, c.z - p.z)) * 0.88;
};

const LOOKS: [Look, Look] = [
  { female: false, robe: '#e9efe9', trim: '#2f7f7a', inner: '#2b4a52', hair: '#1c1a20', eye: '#3f8f86', style: 'knot' },
  { female: true, robe: '#f1ece4', trim: '#b8455a', inner: '#5a2c3c', hair: '#211a1e', eye: '#a0584a', style: 'long' },
];
const COMBO = [
  { act: 'slash1', dur: 0.36, hit: 0.34, mult: 1, roll: 0.25, dir: 1, r: 3 },
  { act: 'slash2', dur: 0.36, hit: 0.34, mult: 1.08, roll: -0.3, dir: -1, r: 3 },
  { act: 'slash3', dur: 0.56, hit: 0.5, mult: 1.9, roll: 1.35, dir: 1, r: 3.6 },
] as const;
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();

export class Player implements Actor {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  radius = 0.4;
  alive = true;
  mode: 'ground' | 'air' | 'glide' | 'fly' | 'sit' = 'ground';
  spirit = 80;
  human!: Humanoid;
  target: Enemy | null = null;
  cds = [0, 0, 0, 0];
  dodgeCd = 0;
  iframe = 0;
  /** Seconds since the last blow given or taken. */
  calm = 9;
  sitTime = 0;
  speed = 0;
  private act: (Act & { dur: number; e: number }) | null = null;
  private combo = 0;
  private comboT = 0;
  private hitDone = false;
  private queued = false;
  private jumps = 0;
  private sprint = 0;
  private dashV = new THREE.Vector3();
  private dashT = 0;
  private lunge = 0;
  private sure = false;
  private arrayT = 0;
  private arrayHit = 0;
  private arraySwords: THREE.Mesh[] = [];
  private orbit: THREE.Mesh;
  private deadT = 0;
  private bank = 0;
  private safe = new THREE.Vector3();
  private trail = new Trail(12, '#bff4ea');
  private wake = new Trail(26, '#a8ecff', 0.6);
  private fireT = 0;

  constructor(private g: Game) {
    this.setLook(g.state.s.female);
    this.pos.set(...g.state.s.pos);
    this.pos.y = Math.max(this.pos.y, g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6));
    this.safe.copy(this.pos);
    // The page may have closed at the moment of death.
    if (g.state.s.hp <= 0) g.state.s.hp = g.state.maxHp * 0.7;
    this.spirit = g.state.maxSpirit;
    g.scene.add(this.trail.mesh, this.wake.mesh);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.human.weapon.geometry, this.human.weapon.material);
      m.visible = false;
      m.scale.setScalar(1.5);
      m.add(g.vfx.aura());
      this.arraySwords.push(m);
      g.scene.add(m);
    }
    this.orbit = g.vfx.orbit();
    this.orbit.visible = false;
    g.scene.add(this.orbit);
  }
  setLook(female: boolean) {
    if (this.human) this.g.scene.remove(this.human.group);
    this.human = new Humanoid(LOOKS[female ? 1 : 0]);
    this.g.scene.add(this.human.group);
    this.syncSword();
  }
  syncSword() {
    const s = this.g.state.s;
    this.human.setSword(Math.max(s.realm, Math.floor(s.sword / 3)));
    const c = REALMS[s.realm].color;
    this.trail.color(c);
    this.wake.color(c);
  }

  get canFly() {
    return this.g.state.s.realm >= 1;
  }
  get flySpeed() {
    return [0, 25, 31, 37, 54, 66][this.g.state.s.realm];
  }
  get busy() {
    return !!this.act && this.act.name !== 'hurt';
  }
  private do(name: Act['name'], dur: number) {
    this.act = { name, t: 0, dur, e: 0 };
  }

  toggleFly() {
    const { g } = this;
    if (this.mode === 'fly') {
      this.mode = 'air';
      this.jumps = 1;
      return;
    }
    if (!this.canFly) {
      bus.emit('toast', 'Sword flight opens at Foundation Establishment', 'warn');
      g.audio.play('deny');
      return;
    }
    if (g.tribulation.active) {
      bus.emit('toast', 'The storm holds you to the ground', 'warn');
      return;
    }
    if (this.spirit < 8) {
      bus.emit('toast', 'Not enough spirit to lift the sword', 'warn');
      return;
    }
    this.mode = 'fly';
    this.act = null;
    this.vel.y = Math.max(this.vel.y, 9);
    g.audio.play('fly');
    g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.1), '#a8ecff', 5, 0.6);
    g.vfx.burst(this.pos, '#a8ecff', { n: 22, speed: 6, up: 2, size: 0.28 });
  }
  sit(on: boolean) {
    if (on === (this.mode === 'sit')) return;
    if (on) {
      if (this.mode !== 'ground' || !this.alive) return;
      if (this.calm < 2.5 || this.g.enemies.threat(this.pos, 16)) {
        bus.emit('toast', 'Enemies are too close to meditate', 'warn');
        this.g.audio.play('deny');
        return;
      }
      if (this.g.tribulation.active) return;
      this.mode = 'sit';
      this.sitTime = 0;
      this.act = null;
      this.vel.set(0, 0, 0);
    } else this.mode = 'ground';
    bus.emit('sit', on);
  }

  hurt(dmg: number, from: THREE.Vector3) {
    const { g } = this;
    if (!this.alive) return;
    if (this.iframe > 0) {
      if (this.dodgeCd > 0.42 && g.slow <= 0) {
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
    if (g.partners.shielded) dmg *= 0.7;
    const s = g.state.s;
    s.hp -= dmg;
    this.calm = 0;
    this.iframe = 0.25;
    this.human.rig.fx.uFlash.value = 0.8;
    g.audio.play('hurt');
    g.shake = Math.max(g.shake, 0.32);
    g.ui.number(A.copy(this.pos).setY(this.pos.y + 1.9), String(Math.ceil(dmg)), 'hurt');
    g.ui.hurt();
    if (this.mode === 'sit') this.sit(false);
    if (dmg > g.state.maxHp * 0.16 && this.mode !== 'fly') {
      this.do('hurt', 0.3);
      B.copy(this.pos).sub(from).setY(0).normalize();
      this.dashV.copy(B).multiplyScalar(6);
      this.dashT = 0.16;
    }
    if (s.hp <= 0) this.die();
  }
  die() {
    const { g } = this;
    if (g.tribulation.active) {
      g.tribulation.fail();
      return;
    }
    g.state.s.hp = 0;
    this.alive = false;
    this.deadT = 3.4;
    this.act = null;
    this.mode = 'ground';
    this.arrayT = 0;
    this.arraySwords.forEach((m) => (m.visible = false));
    this.orbit.visible = false;
    g.audio.play('die');
    g.ui.death(true);
  }
  private respawn() {
    const { g } = this;
    let best = SHRINES[0];
    let bd = 1e9;
    for (const q of SHRINES) {
      if (!g.state.s.shrines.includes(q.id)) continue;
      const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z) + (q.id === 'isle' ? 400 : 0);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    this.teleport(best.x + 2.6, best.z + 2.6, best.id === 'isle' ? ISLES[0].top + 4 : 0);
    g.state.s.hp = g.state.maxHp * 0.7;
    this.spirit = g.state.maxSpirit;
    this.alive = true;
    this.iframe = 2;
    g.ui.death(false);
    g.enemies.calmAll();
  }
  teleport(x: number, z: number, y = 0) {
    const h = this.g.world.ground(x, z, y || this.g.world.hf.at(x, z) + 2);
    this.pos.set(x, h, z);
    this.vel.set(0, 0, 0);
    this.mode = 'ground';
    this.safe.copy(this.pos);
    this.g.cam.snap();
    this.g.vfx.beam(this.pos, '#a8ecff', 1.4, 14, 0.9);
    this.g.vfx.burst(A.copy(this.pos).setY(h + 1), '#c9fff0', { n: 26, speed: 5 });
  }

  private aimAt(range: number) {
    const t = this.g.enemies.pick(this.pos, this.yaw, range);
    if (t) this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    return t;
  }
  /** Damage one enemy with crit, numbers and feedback. */
  strike(e: Enemy, mult: number, heavy = false) {
    const { g } = this;
    const crit = this.sure || rnd.chance(g.state.crit);
    const dmg = g.state.atk * mult * rnd.range(0.92, 1.08) * (crit ? 2 : 1);
    this.calm = 0;
    e.hurt(dmg, this.pos, crit, heavy);
    if (crit) {
      this.sure = false;
      g.hitstop = Math.max(g.hitstop, 0.07);
    }
    this.spirit = Math.min(g.state.maxSpirit, this.spirit + 1.4);
  }
  private swing() {
    const c = COMBO[this.combo];
    const { g } = this;
    this.do(c.act, c.dur);
    this.hitDone = false;
    this.queued = false;
    const t = this.aimAt(8.5);
    this.lunge = t ? clamp(t.pos.distanceTo(this.pos) - t.radius - 1.4, 0, 5) : 0.9;
    g.audio.play(this.combo === 2 ? 'heavy' : 'swing');
    this.human.draw(true);
    this.calm = Math.min(this.calm, 1);
  }
  private bolt() {
    // In the air, or against something out of reach, the sword art flies on its own.
    const { g } = this;
    const t = g.enemies.pick(this.pos, this.mode === 'fly' ? g.cam.yaw : this.yaw, 42);
    A.set(Math.sin(g.cam.yaw), -Math.tan(g.cam.pitch - 0.15), Math.cos(g.cam.yaw)).normalize();
    const from = this.pos.clone().setY(this.pos.y + 1.3);
    if (t) A.copy(t.center(B)).sub(from).normalize();
    from.addScaledVector(A, 0.9);
    from.x += rnd.range(-0.7, 0.7);
    from.y += rnd.range(0, 0.7);
    g.audio.play('swing');
    g.vfx.shot('sword', {
      pos: from, dir: A.clone(), speed: 46 + this.speed, life: 1.1, color: REALMS[g.state.s.realm].color, size: 1.15,
      step: (s, dt) => {
        if (t && !t.dead) {
          C.copy(t.center(B)).sub(s.pos).normalize();
          s.dir.lerp(C, 1 - Math.exp(-9 * dt)).normalize();
        }
        const e = g.enemies.touch(s.pos, 0.5);
        if (!e) return s.pos.y < g.world.ground(s.pos.x, s.pos.z, s.pos.y + 1);
        this.strike(e, 0.8);
        return true;
      },
    });
  }

  cast(i: number) {
    const { g } = this;
    const k = SKILLS[i];
    if (g.state.level < k.level) {
      bus.emit('toast', `${k.name} opens at ${REALMS[Math.floor(k.level / 4)].name}${k.level % 4 ? `, ${STAGES[k.level % 4]}` : ''}`, 'warn');
      return;
    }
    if (this.cds[i] > 0 || !this.alive) return;
    if (this.spirit < k.cost) {
      bus.emit('toast', 'Not enough spirit', 'warn');
      g.audio.play('deny');
      return;
    }
    if (this.mode === 'sit') this.sit(false);
    this.spirit -= k.cost;
    this.cds[i] = k.cd;
    this.calm = Math.min(this.calm, 1);
    this.human.draw(true);
    const col = REALMS[g.state.s.realm].color;
    const t = this.aimAt(26);
    if (k.id === 'crescent') {
      this.do('slash2', 0.36);
      this.hitDone = true;
      g.audio.play('qi');
      const from = this.pos.clone().setY(this.pos.y + 1);
      const dir = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (t) dir.copy(t.center(B)).sub(from).normalize();
      const hit = new Set<Enemy>();
      g.vfx.shot('crescent', {
        pos: from.addScaledVector(dir, 1), dir, speed: 27, life: 0.85, color: col, size: 2.8,
        step: (s) => {
          for (const e of g.enemies.within(s.pos, 2.3)) {
            if (hit.has(e)) continue;
            hit.add(e);
            this.strike(e, 2.1, true);
          }
          return false;
        },
      });
      g.shake = Math.max(g.shake, 0.12);
    } else if (k.id === 'rain') {
      this.do('raise', 0.6);
      const at = t ? t.pos.clone() : this.pos.clone().add(A.set(Math.sin(this.yaw) * 7, 0, Math.cos(this.yaw) * 7));
      at.y = g.world.ground(at.x, at.z, at.y + 2);
      g.vfx.circle(at, 5.4, 0.9, '#8fe8ff');
      g.audio.play('rain');
      g.vfx.swordRain(at, 5, 18, col, (p) => {
        g.vfx.burst(p, col, { n: 5, speed: 5, up: 2, size: 0.25, life: 0.35 });
        for (const e of g.enemies.within(p, 1.9)) this.strike(e, 0.6);
        g.shake = Math.max(g.shake, 0.09);
      });
    } else if (k.id === 'array') {
      this.do('raise', 0.5);
      this.arrayT = 10;
      g.audio.play('array');
      g.vfx.ring(A.copy(this.pos).setY(this.pos.y + 0.8), col, 4.5, 0.6);
      this.arraySwords.forEach((m) => (m.geometry = this.human.weapon.geometry));
    } else {
      this.do('raise', 0.9);
      const at = t ? t.pos.clone() : this.pos.clone().add(A.set(Math.sin(this.yaw) * 9, 0, Math.cos(this.yaw) * 9));
      at.y = g.world.ground(at.x, at.z, at.y + 2);
      g.vfx.circle(at, 9, 0.85, '#ffd36a');
      g.vfx.palm(at, this.yaw, 9, () => {
        g.audio.play('palm');
        g.shake = Math.max(g.shake, 1);
        g.hitstop = 0.09;
        g.vfx.ring(A.copy(at).setY(at.y + 0.4), '#ffd98a', 17, 0.8);
        g.vfx.ring(A.copy(at).setY(at.y + 0.8), '#fff3c9', 11, 0.5);
        g.vfx.burst(at, '#ffd98a', { n: 60, speed: 15, up: 6, size: 0.55, life: 0.9, spread: 5 });
        for (const e of g.enemies.within(at, 9.4)) this.strike(e, 6.5, true);
      });
    }
    bus.emit('cast', k.id);
  }

  private dodge(mx: number, mz: number) {
    const { g } = this;
    const l = Math.hypot(mx, mz);
    if (l > 0.2) this.yaw = Math.atan2(mx, mz);
    this.dashV.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.mode === 'fly' ? 42 : 17);
    if (this.mode === 'fly') this.dashV.y = this.vel.y * 0.5;
    this.dashT = 0.24;
    this.dodgeCd = 0.75;
    this.iframe = 0.36;
    this.do('dodge', 0.32);
    this.hitDone = true;
    g.audio.play('dodge');
    A.copy(this.pos).setY(this.pos.y + 0.9);
    g.vfx.burst(A, '#d8f6ee', { n: 14, speed: 2.4, size: 0.42, life: 0.4, spread: 0.6, grav: 0 });
  }

  update(dt: number) {
    const { g } = this;
    const { input, state, world } = g;
    const s = state.s;
    for (let i = 0; i < 4; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.iframe = Math.max(0, this.iframe - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    this.calm += dt;
    if (!this.alive) {
      this.deadT -= dt;
      // Fall if struck down in the air.
      const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 0.1);
      this.vel.y -= 25 * dt;
      this.pos.y = Math.max(h, this.pos.y + this.vel.y * dt);
      if (this.pos.y === h) this.vel.y = 0;
      this.human.animate(dt, { mode: 'dead', speed: 0 });
      this.place(dt);
      if (this.deadT <= 0) this.respawn();
      return;
    }
    // Recovery: quick once a fight has ended.
    if (this.calm > 5) s.hp = Math.min(state.maxHp, s.hp + state.maxHp * 0.025 * dt * (this.mode === 'sit' ? 3 : 1));
    if (state.boon('shen') && this.calm < 5) s.hp = Math.min(state.maxHp, s.hp + state.maxHp * 0.008 * dt);
    this.spirit = Math.min(state.maxSpirit, this.spirit + (this.mode === 'sit' ? 18 : this.mode === 'fly' ? 0 : 5 + state.level * 0.35) * dt);

    const cy = g.cam.yaw;
    const mx = Math.sin(cy) * input.my - Math.cos(cy) * input.mx;
    const mz = Math.cos(cy) * input.my + Math.sin(cy) * input.mx;
    const mag = Math.min(1, Math.hypot(mx, mz));

    if (this.mode === 'sit') {
      this.sitTime += dt;
      if (mag > 0.3 || input.held.has('jump') || input.held.has('attack') || input.take('sit') || input.take('dodge')) this.sit(false);
    } else if (input.take('sit')) this.sit(true);
    if (input.take('fly')) this.toggleFly();
    for (let i = 0; i < 4; i++) if (input.take((['s0', 's1', 's2', 's3'] as const)[i])) this.cast(i);
    if (input.take('dodge') && this.dodgeCd <= 0) this.dodge(mx, mz);

    // Attack chain.
    const want = input.held.has('attack') || input.take('attack');
    const swinging = this.act && this.act.name.startsWith('slash');
    this.fireT = Math.max(0, this.fireT - dt);
    if (this.mode === 'fly') {
      if (want && this.fireT <= 0) {
        this.bolt();
        this.fireT = 0.3;
      }
    } else if (want) {
      if (swinging) this.queued = true;
      else if ((!this.act || this.act.name === 'dodge') && this.mode !== 'sit') {
        const t = g.enemies.pick(this.pos, this.yaw, 20);
        const reach = t ? Math.abs(t.pos.y - this.pos.y) : 0;
        if (t && reach > 2.4) {
          if (this.fireT <= 0) {
            this.aimAt(20);
            this.do('cast', 0.3);
            this.bolt();
            this.fireT = 0.32;
          }
        } else {
          this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0;
          this.swing();
        }
      }
    }
    if (this.act) {
      this.act.e += dt;
      this.act.t = clamp(this.act.e / this.act.dur);
      if (this.act.name.startsWith('slash') && !this.hitDone) {
        const c = COMBO[this.combo];
        if (this.act.t >= c.hit) {
          this.hitDone = true;
          this.land(c);
        }
      }
      if (this.act.t >= 1) {
        const was = this.act.name;
        this.act = null;
        if (was.startsWith('slash')) {
          this.comboT = 0.5;
          if (this.queued) {
            this.combo = (this.combo + 1) % 3;
            this.swing();
          }
        }
      }
    }
    if (this.calm > 6 && !this.act) this.human.draw(false);

    if (this.mode === 'fly') this.fly(dt, mx, mz, mag);
    else this.walk(dt, mx, mz, mag);

    // Orbiting swords.
    if (this.arrayT > 0) {
      this.arrayT -= dt;
      this.arrayHit -= dt;
      const t = this.arrayT * 5.5;
      const on = smooth(0, 0.4, this.arrayT) * smooth(10, 9.5, this.arrayT);
      this.arraySwords.forEach((m, i) => {
        const a = t + (i / 6) * Math.PI * 2;
        m.visible = true;
        m.position.set(this.pos.x + Math.cos(a) * 2.7 * on, this.pos.y + 1.1 + Math.sin(t * 0.7 + i) * 0.25, this.pos.z + Math.sin(a) * 2.7 * on);
        m.rotation.set(Math.PI / 2, 0, -a - Math.PI);
        m.scale.setScalar(1.9 * on);
        g.vfx.shine(m, REALMS[s.realm].color, 0.85 * on);
        if (rnd.chance(0.3)) g.vfx.mote(m.position.x, m.position.y, m.position.z, REALMS[s.realm].color, 0.25, 0.4, 0);
      });
      if (this.arrayHit <= 0) {
        this.arrayHit = 0.36;
        for (const e of g.enemies.within(A.copy(this.pos).setY(this.pos.y + 1), 3.4)) this.strike(e, 0.55);
      }
      this.orbit.visible = this.arrayT > 0;
      this.orbit.position.copy(this.pos).setY(this.pos.y + 1.1);
      // The tails sit on the swords' own circle.
      this.orbit.scale.setScalar(Math.max(0.01, (2.7 / 0.86) * on));
      g.vfx.paint(this.orbit, REALMS[s.realm].color, t);
      if (this.arrayT <= 0) this.arraySwords.forEach((m) => (m.visible = false));
    }
    this.target = g.enemies.pick(this.pos, this.yaw, this.mode === 'fly' ? 42 : 18);

    const mode = this.mode;
    this.human.animate(dt, { mode, speed: this.speed, vy: this.vel.y, act: this.act });
    this.place(dt);
  }

  private land(c: (typeof COMBO)[number]) {
    const { g } = this;
    const col = REALMS[g.state.s.realm].color;
    A.copy(this.pos).setY(this.pos.y + 1.05);
    g.vfx.arc(A, this.yaw, c.roll, col, c.r, c.dir, c.act === 'slash3' ? 0.34 : 0.26);
    let hits = 0;
    for (const e of g.enemies.within(A, c.r + 0.7)) {
      const a = Math.abs(angleDelta(this.yaw, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)));
      if (a > 1.5 && e.pos.distanceTo(this.pos) > e.radius + 1) continue;
      this.strike(e, c.mult, c.act === 'slash3');
      hits++;
    }
    if (hits) {
      g.hitstop = Math.max(g.hitstop, c.act === 'slash3' ? 0.075 : 0.04);
      g.shake = Math.max(g.shake, c.act === 'slash3' ? 0.26 : 0.12);
    }
    if (c.act === 'slash3') {
      B.set(this.pos.x + Math.sin(this.yaw) * 1.8, this.pos.y + 0.15, this.pos.z + Math.cos(this.yaw) * 1.8);
      g.vfx.ring(B, col, 3, 0.4);
    }
  }

  private walk(dt: number, mx: number, mz: number, mag: number) {
    const { g } = this;
    const { input, world, state } = g;
    const grounded = this.mode === 'ground' || this.mode === 'sit';
    // Running flat out for a moment breaks into a cloud-stepping sprint.
    this.sprint = mag > 0.9 && this.calm > 2 && !this.busy ? this.sprint + dt : 0;
    const top = this.sprint > 0.7 ? 11.5 + state.s.realm * 1.2 : 6.6;
    const slow = this.act?.name.startsWith('slash') || this.act?.name === 'raise' || this.act?.name === 'cast' ? 0.22 : 1;
    if (this.mode === 'sit') mag = 0;
    const glide = this.mode === 'glide';
    const tx = mx * (glide ? 11 : top) * slow;
    const tz = mz * (glide ? 11 : top) * slow;
    const k = grounded ? (mag > 0.1 ? 11 : 15) : glide ? 2.6 : 4;
    this.vel.x = damp(this.vel.x, tx, k, dt);
    this.vel.z = damp(this.vel.z, tz, k, dt);
    if (mag > 0.12 && !this.act?.name.startsWith('slash')) this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), 13, dt);

    if (input.take('jump')) {
      if (grounded && this.mode !== 'sit') {
        this.vel.y = 9.6;
        this.mode = 'air';
        this.jumps = 1;
        g.audio.play('jump');
      } else if (this.jumps < 2 && this.mode !== 'sit') {
        this.vel.y = 10.5;
        this.mode = 'air';
        this.jumps = 2;
        g.audio.play('jump');
        g.vfx.ring(A.copy(this.pos), '#d8f6ee', 1.9, 0.4);
        g.vfx.burst(this.pos, '#eafff8', { n: 10, speed: 2.5, size: 0.35, grav: 1 });
      }
    }
    if (this.mode === 'air' || this.mode === 'glide') {
      this.mode = input.held.has('jump') && this.vel.y < 0 && this.jumps >= 1 ? 'glide' : 'air';
      this.vel.y -= (this.mode === 'glide' ? 10 : 25) * dt;
      if (this.mode === 'glide') this.vel.y = Math.max(this.vel.y, -2.1);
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
      const h = world.ground(this.pos.x + ax, this.pos.z + az, this.pos.y + 0.1);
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
    world.collide(this.pos, this.radius);
    g.enemies.push(this.pos, this.radius);
    const h = world.ground(this.pos.x, this.pos.z, Math.max(this.pos.y, y0) + 0.1);
    const wet = world.onWater;
    if (this.mode === 'ground' || this.mode === 'sit') {
      if (this.pos.y - h > 1.1) {
        this.mode = 'air';
        this.jumps = 1;
        this.vel.y = 0;
      } else {
        this.pos.y = h > this.pos.y ? h : damp(this.pos.y, h, 26, dt);
        if (this.pos.y > 20 && !wet) this.safe.copy(this.pos);
      }
    } else {
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= h) {
        this.pos.y = h;
        if (this.vel.y < -16) {
          g.vfx.ring(A.copy(this.pos).setY(h + 0.1), '#e9e2cc', 2.6, 0.4);
          g.shake = Math.max(g.shake, 0.2);
          g.audio.play('slam');
        }
        this.vel.y = 0;
        this.mode = 'ground';
        this.jumps = 0;
      }
    }
    if (this.pos.y < 6) {
      this.pos.copy(this.safe);
      this.vel.set(0, 0, 0);
      this.mode = 'ground';
      g.cam.snap();
      bus.emit('toast', 'The clouds set you back on solid ground', 'info');
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // Footfalls: ripples on water, dust when sprinting.
    if (this.mode === 'ground' && this.speed > 8 && rnd.chance(dt * 14)) g.vfx.mote(this.pos.x, this.pos.y + 0.1, this.pos.z, wet ? '#eafcff' : '#d8ccaa', 0.4, 0.5, 0.5);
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
    } else this.spirit = Math.min(state.maxSpirit, this.spirit + 3 * dt);
    const top = this.flySpeed;
    // Flying follows the eye: look up to climb, down to dive.
    const climb = -Math.sin(g.cam.pitch - 0.2) * input.my;
    const level = Math.sqrt(1 - Math.min(0.8, climb * climb));
    let vy = climb * top * 1.05;
    if (input.held.has('jump')) vy += top * 0.45;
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
    if (r > 1500) {
      this.pos.x *= 1500 / r;
      this.pos.z *= 1500 / r;
    }
    this.pos.y = Math.min(this.pos.y, 470);
    world.collide(this.pos, 0.6);
    const h = world.ground(this.pos.x, this.pos.z, this.pos.y + 1.5);
    if (this.pos.y < h) this.pos.y = h;
    // Rising blades are never pulled back down, so take-off always clears the ground.
    if (this.pos.y < h + 0.5 && this.vel.y < 1.5) {
      const sink = this.vel.y < -3 && climb < -0.12;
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
    if (!fly) this.bank = damp(this.bank, 0, 8, dt);
    q.position.copy(this.pos);
    q.rotation.order = 'YXZ';
    const pitch = fly ? clamp(-this.vel.y / Math.max(20, this.flySpeed), -0.6, 0.6) * 0.75 : 0;
    q.rotation.set(lerp(q.rotation.x, pitch, 1 - Math.exp(-7 * dt)), this.yaw, this.bank);
    q.updateMatrixWorld(true);
    const w = this.human.weapon;
    this.trail.update(dt, w.localToWorld(A.set(0, 0.35, 0)), this.human.tip.getWorldPosition(B), this.act?.name.startsWith('slash') ? 1 : 0);
    const m = this.human.mount;
    this.wake.update(dt, m.localToWorld(A.set(-0.06, 0.1, 0)), m.localToWorld(B.set(0.06, 0.1, 0)), fly ? clamp(this.speed / 20) : 0);
  }
}

/** Third-person camera: orbits, avoids hills, widens with speed. */
export class CamRig {
  yaw = 0.2;
  pitch = 0.2;
  dist = 6.4;
  private d = 6.4;
  private focus = new THREE.Vector3();
  private hard = true;
  private shakeT = 0;
  /** When set, the camera frames a conversation partner instead. */
  talk: THREE.Object3D | null = null;
  constructor(private g: Game, public cam: THREE.PerspectiveCamera) {}
  snap() {
    this.hard = true;
  }
  update(dt: number) {
    const { g, cam } = this;
    const p = g.player;
    const i = g.input;
    const sens = g.state.s.opts.sens;
    this.yaw -= i.lookX * sens;
    this.pitch = clamp(this.pitch + i.lookY * sens * 0.8, -0.72, 1.2);
    this.dist = clamp(this.dist + i.zoom * 0.7, 3.6, 12);
    const fly = p.mode === 'fly';
    // Drift behind the runner when the thumb is off the camera.
    if (i.lookIdle > 1.3 && Math.abs(i.mx) > 0.15 && i.my > -0.3) this.yaw = dampAngle(this.yaw, p.yaw, fly ? 0.9 : 0.7, dt);
    const portrait = cam.aspect < 1;
    const want = this.dist + (fly ? 2.4 : 0) + (p.mode === 'sit' ? -1.2 : 0) + (portrait ? 1.2 : 0) + g.enemies.bossNear * 2.5;
    this.d = this.hard ? want : damp(this.d, want, 3, dt);
    A.copy(p.pos).setY(p.pos.y + (p.mode === 'sit' ? 0.9 : 1.5));
    if (this.hard) this.focus.copy(A);
    else {
      this.focus.x = damp(this.focus.x, A.x, fly ? 14 : 17, dt);
      this.focus.z = damp(this.focus.z, A.z, fly ? 14 : 17, dt);
      this.focus.y = damp(this.focus.y, A.y, fly ? 12 : 9, dt);
    }
    if (this.talk) {
      this.talk.getWorldPosition(B);
      const a = this.talk.rotation.y + 0.36;
      const back = portrait ? 2.9 : 2.3;
      C.set(B.x + Math.sin(a) * back, B.y + 1.6, B.z + Math.cos(a) * back);
      cam.position.lerp(C, 1 - Math.exp(-6 * dt));
      B.y += portrait ? 1.22 : 1.38;
      cam.lookAt(B);
      if (!portrait) cam.rotateY(-0.16);
      cam.fov = damp(cam.fov, portrait ? 44 : 36, 6, dt);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      this.hard = false;
      return;
    }
    const cp = Math.cos(this.pitch);
    B.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    let d = this.d;
    // Pull in rather than clip through a slope or a wall.
    const near = g.world.solidsNear(this.focus, this.d);
    for (let k = 1; k <= 16; k++) {
      const q = (this.d * k) / 16;
      const x = this.focus.x + B.x * q;
      const y = this.focus.y + B.y * q;
      const z = this.focus.z + B.z * q;
      const wall = near.some((s) => {
        if (y < s.y0 || y > s.y1) return false;
        const dx = x - s.x;
        const dz = z - s.z;
        if (s.hd === 0) return Math.hypot(dx, dz) < s.hw + 0.25;
        const c = Math.cos(s.rot);
        const n = Math.sin(s.rot);
        return Math.abs(dx * c - dz * n) < s.hw + 0.25 && Math.abs(dx * n + dz * c) < s.hd + 0.25;
      });
      if (wall || g.world.hf.at(x, z) + 0.35 > y) {
        d = Math.max(1.3, q - this.d / 16);
        break;
      }
    }
    cam.position.copy(this.focus).addScaledVector(B, d);
    const gh = g.world.hf.at(cam.position.x, cam.position.z) + 0.4;
    if (cam.position.y < gh) cam.position.y = gh;
    this.shakeT += dt * 34;
    const sh = g.shake * g.shake;
    cam.position.x += Math.sin(this.shakeT * 1.1) * sh * 0.5;
    cam.position.y += Math.sin(this.shakeT * 1.7 + 1) * sh * 0.5;
    C.copy(this.focus).setY(this.focus.y + 0.25);
    cam.lookAt(C);
    const base = portrait ? 72 : 58;
    cam.fov = damp(cam.fov, base + clamp((p.speed - 7) / 40) * 20, this.hard ? 99 : 3, dt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.hard = false;
  }
}
