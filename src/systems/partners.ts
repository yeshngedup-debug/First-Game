import * as THREE from 'three';
import { bus, newBond, type Bond } from '../core/state';
import { clamp, damp, dampAngle, Facing, rnd } from '../core/math';
import { AFF_BOND, AFF_COMPANION, ITEMS, PARTNERS, PENDANT, type PartnerDef } from '../data/content';
import { Garb } from '../entities/garb';
import { Humanoid, type Act, type Mode } from '../entities/humanoid';
import type { Game } from '../game';
import { HOME, RING } from '../world/layout';
import { nearLens, type Actor } from './player';

const A = new THREE.Vector3();
const STYLE: Record<string, { cd: number; mult: number; aoe: number; reach: number }> = {
  shen: { cd: 1.5, mult: 0.4, aoe: 0, reach: 11 },
  lin: { cd: 0.75, mult: 0.42, aoe: 0, reach: 2 },
  bai: { cd: 1.5, mult: 0.7, aoe: 2, reach: 2.4 },
  yan: { cd: 1.25, mult: 0.75, aoe: 2.6, reach: 2.8 },
};

/** Where each of them waits at the sect, in metres from its middle: by the herbs, at the drill yard, on the lawn, and near the wards. */
const HOMES = [[-33.4, -5], [-14.6, 26.4], [36, 6], [-11.4, 38.4]];

export class Partner implements Actor {
  pos = new THREE.Vector3();
  radius = 0.4;
  alive = true;
  human: Humanoid;
  garb: Garb;
  yaw = rnd.range(0, 6);
  private facing = new Facing();
  hp = 1;
  private vel = new THREE.Vector3();
  private act: (Act & { d: number }) | null = null;
  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1, this.wades);
  private wades = false;
  private cd = 0;
  private down = 0;
  private heal = 6;
  private calm = 9;
  private side = 1;
  /** Swimming: how far the body lies forward, the stroke, and how much of it is the quick one. */
  private swim = { lie: 0, ph: Math.random(), quick: 0 };
  constructor(private g: Game, public def: PartnerDef) {
    this.human = new Humanoid(def.look, def.weapon);
    this.garb = new Garb(this.human.rig);
    this.goHome();
    g.scene.add(this.human.group);
  }
  get bond(): Bond {
    const b = this.g.state.s.bonds;
    return (b[this.def.id] ??= newBond());
  }
  get follows() {
    return this.g.state.s.companion === this.def.id;
  }
  /** Dao partners are a man and a woman. Between two of a kind the same vow makes a family. */
  get kin() {
    return !!this.def.look.female === this.g.state.s.female;
  }
  /** What the vow makes of the two. */
  get tie() {
    return !this.kin ? 'Dao partner' : this.def.look.female ? 'Sworn sister' : 'Sworn brother';
  }
  goHome() {
    // Once bonded, a partner waits at the sect rather than the wilds.
    const [dx, dz] = HOMES[PARTNERS.indexOf(this.def)] ?? [16, 24];
    const at = this.bond.bonded && this.g.state.s.sect.founded ? { x: HOME.x + dx, z: HOME.z + dz } : this.def;
    this.pos.set(at.x, this.g.world.ground(at.x, at.z, this.g.world.hf.at(at.x, at.z) + 2), at.z);
  }
  hurt(d: number, from?: THREE.Vector3) {
    if (!this.alive) return;
    this.hp -= d * 0.7;
    this.calm = 0;
    if (from) this.human.rig.jolt.hit(this.pos.x - from.x, this.pos.z - from.z, this.yaw, 0.55);
    this.human.rig.fx.uFlashC.value.set('#ff7a5a');
    this.human.rig.fx.uFlash.value = 0.7;
    if (this.hp <= 0) {
      this.alive = false;
      this.down = 9;
      bus.emit('toast', `${this.def.name} is down, and will rise shortly`, 'warn');
    }
  }
  join() {
    this.hp = this.g.state.maxHp * 0.9;
    this.alive = true;
  }

  update(dt: number) {
    const { g, def } = this;
    const p = g.player;
    const dist = this.pos.distanceTo(p.pos);
    if (!this.follows && dist > 150) {
      this.human.group.visible = false;
      return;
    }
    this.human.group.visible = true;
    this.garb.wear(g.state.s.dress[def.id] ?? '');
    this.cd -= dt;
    this.calm += dt;
    if (this.act) {
      this.act.t += dt / this.act.d;
      if (this.act.t >= 1) this.act = null;
    }
    let mode: Mode = 'ground';
    let speed = 0;
    if (!this.alive) {
      mode = 'dead';
      this.down -= dt;
      if (this.down <= 0) this.join();
    } else if (this.follows && g.ring.on) {
      // Those who came along watch from the rope, and keep their hands to themselves.
      const [x, z] = [RING.x - 3.4, RING.z + 19.6];
      this.pos.set(x, g.world.ground(x, z, RING.top + 5), z);
      this.yaw = dampAngle(this.yaw, Math.atan2(p.pos.x - x, p.pos.z - z), 6, dt);
      this.human.draw(false);
      this.hp = g.state.maxHp * 0.9;
    } else if (this.follows) {
      const st = STYLE[def.id];
      if (this.calm > 5) this.hp = Math.min(g.state.maxHp * 0.9, this.hp + g.state.maxHp * 0.06 * dt);
      const foe = p.aloft || g.ui.talking ? null : g.enemies.list.filter((e) => !e.dead && e.st !== 'idle' && e.st !== 'home' && e.pos.distanceTo(p.pos) < 22).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0];
      const fly = p.aloft && p.pos.y - g.world.ground(this.pos.x, this.pos.z, this.pos.y) > 2;
      if (def.id === 'shen' && g.state.hurtRatio() < 0.75) {
        this.heal -= dt;
        if (this.heal <= 0) {
          this.heal = 8;
          this.act = { name: 'cast', t: 0, d: 0.7 };
          g.state.s.hp = Math.min(g.state.maxHp, g.state.s.hp + g.state.maxHp * 0.09);
          g.vfx.ring(A.copy(p.pos).setY(p.pos.y + 0.3), '#9ff0c0', 2.6, 0.6);
          g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1), '#9ff0c0', { n: 18, speed: 2, up: 2, grav: -1, size: 0.28, life: 0.9 });
        }
      }
      if (dist > 60 || (dist > 26 && !fly && !p.aloft)) {
        this.pos.copy(p.pos).add(A.set(Math.cos(p.yaw) * 2, 0, -Math.sin(p.yaw) * 2));
        this.pos.y = p.aloft || p.mode === 'swim' ? p.pos.y : g.world.ground(this.pos.x, this.pos.z, p.pos.y + 1);
        g.vfx.burst(A.copy(this.pos).setY(this.pos.y + 1), def.color, { n: 18, speed: 4 });
      }
      if (foe) {
        const dx = foe.pos.x - this.pos.x;
        const dz = foe.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
        this.human.draw(true);
        this.calm = 0;
        if (d > foe.radius + st.reach) speed = 9.2;
        else if (this.cd <= 0) {
          this.cd = st.cd * rnd.range(0.85, 1.2);
          this.act = { name: st.reach > 5 ? 'cast' : rnd.chance(0.5) ? 'slash1' : 'slash2', t: 0, d: 0.42 };
          const dmg = g.state.atk * st.mult * (this.bond.bonded ? 1.35 : 1) * rnd.range(0.9, 1.1);
          if (st.reach > 5) {
            const from = new THREE.Vector3().copy(this.pos).setY(this.pos.y + 1.2);
            const dir = foe.center(new THREE.Vector3()).sub(from).normalize();
            g.vfx.shot('orb', { pos: from, dir, speed: 24, life: 1, color: def.color, step: (s) => {
              const e = g.enemies.touch(s.pos, 0.4);
              e?.hurt(dmg, this.pos);
              return !!e;
            } });
          } else {
            g.vfx.arc(A.copy(this.pos).setY(this.pos.y + 1), this.yaw, rnd.range(-0.4, 0.4), def.color, st.reach + 0.6, rnd.chance(0.5) ? 1 : -1);
            if (st.aoe) for (const e of g.enemies.within(A, st.reach + 0.4)) e.hurt(dmg, this.pos, false, def.id === 'bai');
            else foe.hurt(dmg, this.pos);
          }
        }
      } else if (fly || (p.aloft && dist > 5)) {
        mode = 'fly';
        A.set(p.pos.x - Math.sin(p.yaw) * 2 - Math.cos(p.yaw) * 3.4, p.pos.y + 0.4 + Math.sin(g.time * 1.3) * 0.4, p.pos.z - Math.cos(p.yaw) * 2 + Math.sin(p.yaw) * 3.4);
        this.vel.copy(A).sub(this.pos).multiplyScalar(3.4);
        this.pos.addScaledVector(this.vel, dt);
        this.yaw = dampAngle(this.yaw, p.yaw, 5, dt);
        this.human.group.rotation.x = damp(this.human.group.rotation.x, 0, 5, dt);
        this.pos.y = Math.max(this.pos.y, g.world.ground(this.pos.x, this.pos.z, this.pos.y + 1) + 0.5);
        this.finish(dt, 'fly', this.vel.length());
        return;
      } else if (p.mode === 'swim' && this.dip(dt)) return;
      else if (p.mode === 'sit') {
        // Sit back to back while the other breathes.
        A.set(p.pos.x - Math.sin(p.yaw) * 1.15, 0, p.pos.z - Math.cos(p.yaw) * 1.15);
        const dx = A.x - this.pos.x;
        const dz = A.z - this.pos.z;
        if (Math.hypot(dx, dz) > 0.35) {
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 10, dt);
          speed = Math.min(5, Math.hypot(dx, dz) * 4);
        } else {
          mode = 'sit';
          this.yaw = dampAngle(this.yaw, p.yaw + Math.PI, 5, dt);
        }
      } else {
        if (this.calm > 6) this.human.draw(false);
        A.set(p.pos.x - Math.sin(p.yaw) * 1.4 - Math.cos(p.yaw) * 1.9 * this.side, 0, p.pos.z - Math.cos(p.yaw) * 1.4 + Math.sin(p.yaw) * 1.9 * this.side);
        const dx = A.x - this.pos.x;
        const dz = A.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.6) {
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 9, dt);
          speed = clamp(d * 1.8, 2, 17);
        } else if (p.speed < 0.5) this.yaw = dampAngle(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 3, dt);
      }
    } else {
      this.human.draw(false);
      if (dist < 9) this.yaw = dampAngle(this.yaw, Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), 4, dt);
    }
    if (speed) {
      this.pos.x += Math.sin(this.yaw) * speed * dt;
      this.pos.z += Math.cos(this.yaw) * speed * dt;
      g.world.collide(this.pos, 0.35);
    }
    // Through the shallows on foot; where it is deeper, over the top.
    let h = g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.6, true);
    const top = g.world.water;
    this.wades = top === null || top - h < 1.25;
    if (!this.wades) h = top!;
    this.pos.y = h > this.pos.y ? damp(this.pos.y, h, 20, dt) : Math.max(h, this.pos.y - 24 * dt);
    this.finish(dt, mode, speed);
  }
  /** Swims along beside the other, as deep as they. False where the water is too low for it. */
  private dip(dt: number) {
    const { g, swim } = this;
    const p = g.player;
    A.set(p.pos.x - Math.sin(p.yaw) * 1.3 - Math.cos(p.yaw) * 2.2 * this.side, p.pos.y, p.pos.z - Math.cos(p.yaw) * 1.3 + Math.sin(p.yaw) * 2.2 * this.side);
    A.sub(this.pos);
    const far = A.length();
    A.multiplyScalar(2.4 * clamp((far - 0.4) / Math.max(far, 0.01))).clampLength(0, 15);
    this.vel.lerp(A, 1 - Math.exp(-3 * dt));
    this.pos.addScaledVector(this.vel, dt);
    g.world.collide(this.pos, 0.4);
    const h = g.world.ground(this.pos.x, this.pos.z, this.pos.y + 0.5, true);
    const top = g.world.water;
    if (top === null || top - h < 1.25) return false;
    const speed = this.vel.length();
    const sunk = p.sunk && p.wet > 2;
    swim.lie = damp(swim.lie, speed > 1 || sunk ? 1 : 0, 3, dt);
    swim.quick = damp(swim.quick, speed > 6.5 ? 1 : 0, 3, dt);
    swim.ph = (swim.ph + dt * (0.4 + 0.3 * clamp(speed / 4.6)) * (1 + 1.4 * swim.quick)) % 1;
    const rest = top - (1.38 - 0.32 * swim.lie);
    this.pos.y = Math.max(h + 0.05, sunk ? Math.min(this.pos.y, rest) : damp(this.pos.y, rest, 4, dt));
    if (speed > 0.6) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt);
    if (this.calm > 6) this.human.draw(false);
    const q = this.human.group;
    q.rotation.order = 'YXZ';
    q.rotation.x = damp(q.rotation.x, swim.lie * clamp(Math.atan2(-this.vel.y, Math.max(0.9, Math.hypot(this.vel.x, this.vel.z))), -1.1, 1.1), 4, dt);
    if (!sunk && speed > 1.2 && rnd.chance(dt * 3)) g.world.ripple(this.pos.x, this.pos.z, 0.4);
    if (sunk && rnd.chance(dt * 4)) g.vfx.mote(this.pos.x + Math.sin(this.yaw) * 0.8, this.pos.y + 1.1, this.pos.z + Math.cos(this.yaw) * 0.8, '#dff6ff', rnd.range(0.05, 0.11), 1.2, 1);
    this.finish(dt, 'swim', speed);
    return true;
  }
  private finish(dt: number, mode: Mode, speed: number) {
    const q = this.human.group;
    q.position.copy(this.pos);
    q.rotation.y = this.facing.to(this.yaw, 16, 11, dt);
    if (mode === 'swim') {
      // Turned about the middle of the body, not the feet.
      const a = q.rotation.x;
      q.position.y += 0.95 * (1 - Math.cos(a));
      q.position.x -= 0.95 * Math.sin(a) * Math.sin(this.yaw);
      q.position.z -= 0.95 * Math.sin(a) * Math.cos(this.yaw);
    } else if (mode !== 'fly') q.rotation.x = damp(q.rotation.x, 0, 7, dt);
    const { jolt } = this.human.rig;
    jolt.off();
    this.human.animate(dt, { mode, speed, vy: this.vel.y, act: this.act, ground: this.under, swim: this.swim });
    if (this.alive) jolt.put(dt);
    this.human.rig.fade(this.g.ui.talking ? 0 : nearLens(this.g, this.pos));
  }
}

export interface Choice {
  label: string;
  hint?: string;
  tone?: 'gold' | 'rose' | 'dim' | 'blood';
  off?: boolean;
  act: () => void;
}

export class Partners {
  list: Partner[];
  constructor(private g: Game) {
    this.list = PARTNERS.map((d) => new Partner(g, d));
    this.companion?.join();
  }
  get companion() {
    return this.list.find((p) => p.follows) ?? null;
  }
  get fighters(): Actor[] {
    const c = this.companion;
    return c?.alive && !this.g.ring.on ? [c] : [];
  }
  /** A bonded partner close by takes part of the blow when you are weak. */
  get shielded() {
    const c = this.companion;
    return !!c && c.alive && !this.g.ring.on && c.bond.bonded && this.g.state.hurtRatio() < 0.4 && c.pos.distanceTo(this.g.player.pos) < 9;
  }
  near(p: THREE.Vector3) {
    // A companion is always near, so they are spoken to from the Bonds panel instead.
    return this.list.find((q) => !q.follows && q.human.group.visible && q.alive && q.pos.distanceTo(p) < 3.2) ?? null;
  }
  update(dt: number) {
    for (const p of this.list) p.update(dt);
  }
  kill() {
    const c = this.companion;
    if (c) this.gain(c, 0.35, true);
  }
  gain(p: Partner, n: number, quiet = false) {
    const b = p.bond;
    const was = b.aff;
    b.aff = clamp(b.aff + n, 0, 100);
    if (!quiet && b.aff > was) this.g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1.9), '#ffb0c4', { n: 10, speed: 1.4, up: 1.4, grav: -0.6, size: 0.3, life: 1.1 });
    for (const [lim, text] of [[AFF_COMPANION, 'would travel with you now'], [AFF_BOND, p.kin ? `would swear to be your ${p.def.look.female ? 'sister' : 'brother'}` : 'would accept a Dao bond']] as const) if (was < lim && b.aff >= lim) bus.emit('toast', `${p.def.name} ${text}`, 'good');
  }

  talk(p: Partner) {
    const { g } = this;
    const b = p.bond;
    if (g.player.mode === 'sit') return;
    p.yaw = Math.atan2(g.player.pos.x - p.pos.x, g.player.pos.z - p.pos.z);
    const L = p.def.lines;
    let line: string;
    if (!b.met) {
      b.met = true;
      line = L.first;
      this.gain(p, 5, true);
      bus.emit('met', p.def.id);
    } else line = rnd.pick(b.bonded ? L.bonded : b.aff >= 60 ? L.high : b.aff >= 25 ? L.mid : L.low);
    if (g.state.s.play >= b.talkAt) {
      b.talkAt = g.state.s.play + 75;
      this.gain(p, 4);
    }
    this.menu(p, line);
  }
  private menu(p: Partner, line: string) {
    const { g } = this;
    const b = p.bond;
    const d = p.def;
    const s = g.state;
    const c: Choice[] = g.tales.choices(p);
    if (b.request < 2) {
      const have = s.count(d.request.item) >= d.request.n;
      if (b.request === 0) c.push({ label: 'Can I help with anything?', act: () => { b.request = 1; this.menu(p, d.request.ask); } });
      else c.push({
        label: `Hand over ${d.request.n} ${ITEMS[d.request.item].name}`, hint: `${s.count(d.request.item)} of ${d.request.n}`, off: !have, tone: 'gold',
        act: () => {
          if (!s.pay({ [d.request.item]: d.request.n })) return;
          b.request = 2;
          this.gain(p, 26);
          g.audio.play('chest');
          bus.emit('bond', 'request');
          this.menu(p, d.request.thanks);
        },
      });
    }
    c.push({ label: 'Give a gift', act: () => this.gifts(p) });
    if (p.follows) c.push({ label: 'Let us part ways for now', tone: 'dim', act: () => { s.s.companion = null; p.goHome(); bus.emit('bond', 'part'); g.ui.closeTalk(); } });
    else c.push({
      label: 'Travel with me', hint: b.aff >= AFF_COMPANION ? undefined : `Needs ${AFF_COMPANION} affinity`, off: b.aff < AFF_COMPANION,
      act: () => {
        const old = this.companion;
        s.s.companion = d.id;
        old?.goHome();
        p.join();
        bus.emit('bond', 'join');
        bus.emit('toast', `${d.name} walks beside you. ${d.bonus}`, 'good');
        g.audio.play('stage');
        g.ui.closeTalk();
      },
    });
    if (!b.bonded) {
      const ok = b.aff >= AFF_BOND && s.has(PENDANT);
      c.push({ label: 'Offer the twin jade pendants', tone: 'rose', off: !ok, hint: b.aff < AFF_BOND ? `Needs ${AFF_BOND} affinity` : s.has(PENDANT) ? (p.kin ? `Become ${p.tie.toLowerCase()}s` : 'Become Dao partners') : `Missing ${s.missing(PENDANT)}`, act: () => this.bondWith(p) });
    }
    c.push({ label: 'Farewell', tone: 'dim', act: () => g.ui.closeTalk() });
    g.ui.talk(p, line, c);
  }
  private gifts(p: Partner) {
    const { g } = this;
    const s = g.state;
    const ids = Object.keys(ITEMS).filter((i) => !ITEMS[i].pill && i !== 'stone' && s.count(i) > 0);
    const sorted = ids.sort((a, b) => Number(p.def.likes.includes(b)) - Number(p.def.likes.includes(a))).slice(0, 5);
    const c: Choice[] = sorted.map((i) => ({
      label: ITEMS[i].name, hint: `${s.count(i)} held`, tone: p.bond.met && p.def.likes.includes(i) && p.bond.aff > 12 ? 'gold' : undefined,
      act: () => {
        if (!s.pay({ [i]: 1 })) return;
        const like = p.def.likes.includes(i);
        this.gain(p, like ? 7 : 2);
        g.audio.play(like ? 'breath' : 'pickup');
        if (like) this.menu(p, `${ITEMS[i].name}. You remembered. Thank you.`);
        else this.menu(p, 'That is kind of you. I will find a use for it.');
      },
    }));
    if (!c.length) c.push({ label: 'My bag is empty', off: true, act: () => {} });
    c.push({ label: 'Never mind', tone: 'dim', act: () => this.menu(p, 'Another time, then.') });
    g.ui.talk(p, 'For me?', c);
  }
  private bondWith(p: Partner) {
    const { g } = this;
    if (!g.state.pay(PENDANT)) return;
    p.bond.bonded = true;
    g.audio.play('bond');
    for (let i = 0; i < 3; i++) g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1 + i), '#ffd0dc', { n: 40, speed: 5, up: 3, grav: 1, size: 0.17, life: 2.4 });
    bus.emit('banner', p.kin ? `${p.tie}s` : 'Dao Partners', p.kin ? `You and ${p.def.name} are family from today` : `You and ${p.def.name} walk one path`, 'rose');
    bus.emit('bond', 'bonded');
    g.state.s.hp = g.state.maxHp;
    g.state.save();
    g.ui.talk(p, p.kin ? 'Then let heaven and earth hear it. From today we are family.' : p.def.lines.accept, [{ label: 'Until the sky falls', tone: 'rose', act: () => g.ui.closeTalk() }]);
  }
}
