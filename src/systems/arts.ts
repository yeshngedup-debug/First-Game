import * as THREE from 'three';
import { clamp, damp, rnd, smooth } from '../core/math';
import type { Game } from '../game';
import type { Enemy } from './enemies';
import { ArtFx, type Blade } from './artfx';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** The colour of what lies behind space, whatever the realm of whoever cuts it. */
export const VIOLET = '#a99cff';
const GOLD = '#ffcf6a';
const ICE = '#a8e8ff';
const FIELD = '#6fd6ff';
/** Seconds the golden body and the domain last, and how wide the domain is. */
const DHARMA = 16;
const DOMAIN = 9;
const WIDE = 17;

/** The greater arts, and the wounds a blade leaves in space from Void Refinement on. */
export class Arts {
  fx: ArtFx;
  private dharmaT = 0;
  private dharmaFull = DHARMA;
  private domainT = 0;
  private open = 0;
  private heart = new THREE.Vector3();
  private blades: Blade[] = [];
  private send = 0;
  private wounds: { at: THREE.Vector3; r: number; t: number }[] = [];

  constructor(private g: Game) {
    this.fx = new ArtFx(g.vfx);
  }
  /** The golden body stands behind the hero. */
  get giant() {
    return this.dharmaT > 0.7;
  }
  get slowing() {
    return this.domainT > 0;
  }

  /** Where an art lands: on the target, or some way ahead. */
  private spot(t: Enemy | null, far: number) {
    const { g } = this;
    const p = g.player;
    const at = t ? t.pos.clone() : p.pos.clone().add(A.set(Math.sin(p.yaw) * far, 0, Math.cos(p.yaw) * far));
    at.y = t?.def.flying ? t.pos.y : Math.max(g.world.ground(at.x, at.z, at.y + 2), p.mode === 'void' && !t ? p.pos.y : -1e9);
    return at;
  }

  /**
   * One stroke through space. It opens where it was aimed, however far off that is, and strikes a second time as it closes.
   * `roll` is how the blade was held: 0 lies flat, a quarter turn stands upright.
   */
  cut(at: THREE.Vector3, yaw: number, roll: number, len: number, mult: number, heavy = false) {
    const { g } = this;
    const axis = new THREE.Vector3(Math.cos(yaw) * Math.cos(roll), Math.sin(roll), -Math.sin(yaw) * Math.cos(roll));
    const c = at.clone();
    this.fx.rift(c, axis, len, heavy ? 0.72 : 0.56);
    g.vfx.warp(c, len * 0.75, heavy ? 0.5 : 0.3, 0.45);
    g.later(heavy ? 0.4 : 0.3, () => {
      const hit = g.enemies.within(c, len * 0.42);
      for (const e of hit) g.player.strike(e, mult * 0.45);
      this.fx.shards(c, len * 0.5, VIOLET, 0.12 + len * 0.018, 0.5);
      if (hit.length) g.audio.play('shatter');
    });
  }

  /** A crack left standing where somebody stepped out of the world, or back into it. */
  door(at: THREE.Vector3, yaw: number, size = 2.7) {
    // A little beyond, so that it never stands between the eye and whoever comes out of it.
    A.copy(at).add(B.set(Math.sin(yaw) * 0.7, 1, Math.cos(yaw) * 0.7));
    this.fx.rift(A, B.set(Math.cos(yaw) * 0.12, 1, -Math.sin(yaw) * 0.12), size, 0.55, VIOLET, 0.42);
  }

  cast(id: string, t: Enemy | null) {
    const { g } = this;
    const p = g.player;
    if (id === 'lotus') {
      const at = this.spot(t, 7);
      const r = 5.4;
      g.audio.play('freeze');
      g.vfx.circle(at, r, 0.4, ICE);
      this.fx.lotus(at, r, 1.65, p.carry(() => {
        g.audio.play('shatter');
        g.shake = Math.max(g.shake, 0.45);
        A.copy(at).setY(at.y + 1.6);
        this.fx.shards(A, r * 1.5, ICE, 0.42, 1.1, 3);
        g.vfx.ring(A.setY(at.y + 0.3), ICE, r * 1.9, 0.6);
        g.vfx.burst(A, '#e8faff', { n: 46, speed: 11, up: 4, size: 0.26, life: 0.8, spread: 2.5 });
        for (const e of g.enemies.within(at, r + 0.8)) p.strike(e, 3, true);
      }));
      g.later(0.3, () => {
        for (const e of g.enemies.within(at, r)) {
          e.chill(0, e.boss ? 0.7 : 1.45);
          p.strike(e, 0.9);
        }
      });
    } else if (id === 'thunder') {
      const from = this.spot(t, 8);
      const met = new Map<Enemy, number>();
      for (let i = 0; i < 9; i++) g.later(0.24 + i * 0.16, () => {
        // Each bolt looks for whoever has been struck least.
        const near = g.enemies.within(from, 26).sort((a, b) => (met.get(a) ?? 0) - (met.get(b) ?? 0) || a.pos.distanceToSquared(from) - b.pos.distanceToSquared(from));
        const e = near[0];
        const at = e ? e.pos.clone() : from.clone().add(A.set(rnd.range(-7, 7), 0, rnd.range(-7, 7)));
        if (!e) at.y = g.world.ground(at.x, at.z, at.y + 3);
        this.bolt(at);
        if (!e) return;
        met.set(e, (met.get(e) ?? 0) + 1);
        p.strike(e, 1.25, i % 3 === 2);
        const next = near.find((q) => q !== e && !q.dead && q.pos.distanceTo(e.pos) < 10);
        if (next) {
          g.vfx.bolt(e.center(new THREE.Vector3()), next.center(new THREE.Vector3()), '#a8d4ff', 0.22, 0.26);
          p.strike(next, 0.5);
        }
      });
    } else if (id === 'sever') {
      const at = this.spot(t, 9);
      at.y += 1.5;
      g.audio.play('sever');
      const yaw = p.yaw;
      const roll = rnd.chance(0.5) ? 0.42 : -0.42;
      this.fx.rift(at, A.set(Math.cos(yaw) * Math.cos(roll), Math.sin(roll), -Math.sin(yaw) * Math.cos(roll)), 19, 1.75, VIOLET, 0.36);
      g.vfx.warp(at, 13, 0.75, 1.7);
      g.shake = Math.max(g.shake, 0.4);
      this.wounds.push({ at, r: 13, t: 1.2 });
      for (const e of g.enemies.within(at, 9)) p.strike(e, 1.6);
      g.later(1.32, () => {
        g.audio.play('palm');
        g.shake = Math.max(g.shake, 0.8);
        g.hitstop = 0.08;
        g.vfx.warp(at, 16, -0.9, 0.5);
        this.fx.shards(at, 11, VIOLET, 0.7, 1);
        g.vfx.ring(A.copy(at).setY(at.y - 1), VIOLET, 15, 0.7);
        g.vfx.burst(at, '#d8d0ff', { n: 60, speed: 15, size: 0.35, life: 0.8, spread: 2 });
        for (const e of g.enemies.within(at, 9.5)) p.strike(e, 6, true);
      });
    } else if (id === 'dharma') {
      this.dharmaT = this.dharmaFull = DHARMA * p.lasting;
      g.audio.play('dharma');
      g.vfx.beam(p.pos, GOLD, 4, 60, 1.6);
      for (let i = 0; i < 3; i++) g.later(i * 0.16, () => g.vfx.ring(A.copy(p.pos).setY(p.pos.y + 0.3), GOLD, 8 + i * 4, 0.8));
      g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1), GOLD, { n: 70, speed: 5, up: 9, size: 0.4, life: 1.4, spread: 3, grav: -1 });
      for (const e of g.enemies.within(p.pos, 8)) p.strike(e, 1.5, true);
      g.shake = Math.max(g.shake, 0.6);
    } else if (id === 'domain') {
      this.domainT = DOMAIN * p.lasting;
      this.heart.copy(p.pos).setY(g.world.ground(p.pos.x, p.pos.z, p.pos.y + 1));
      if (p.pos.y - this.heart.y > 4) this.heart.y = p.pos.y - 0.1;
      g.audio.play('domain');
      g.vfx.warp(A.copy(p.pos).setY(p.pos.y + 1), 14, -0.5, 0.9);
      this.blades = Array.from({ length: this.fx.swords }, (_, i) => {
        const a = i * 2.399963;
        const r = 2.6 + (WIDE - 3.6) * Math.sqrt((i + 0.5) / this.fx.swords);
        const [x, z] = [this.heart.x + Math.cos(a) * r, this.heart.z + Math.sin(a) * r];
        const y = Math.max(this.heart.y - 3, g.world.ground(x, z, this.heart.y + 3));
        const at = new THREE.Vector3(x, (Math.abs(y - this.heart.y) < 6 ? y : this.heart.y) + 2.3 + (i % 3) * 0.5, z);
        return { at, pos: at.clone().setY(at.y - 4), dir: new THREE.Vector3(0, -1, 0), t: -r * 0.03, flying: false };
      });
    } else if (id === 'heaven') {
      const yaw = p.yaw;
      const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
      const from = p.pos.clone();
      const LEN = 46;
      p.iframe = Math.max(p.iframe, 1.5);
      g.audio.play('heaven');
      // The sky opens first.
      B.set(from.x + dx * 150, from.y + 105, from.z + dz * 150);
      this.fx.rift(B.clone(), new THREE.Vector3(-dz * 0.25, 1, dx * 0.25), 190, 3.2, GOLD, 0.2);
      g.vfx.beam(from, GOLD, 3, 90, 1.5);
      g.later(0.9, () => g.audio.play('heavy'));
      this.fx.heaven(from, yaw, LEN, p.carry(() => {
        g.audio.play('palm');
        g.audio.play('thunder');
        g.sky.flash = 0.7;
        g.shake = 1.2;
        g.hitstop = 0.14;
        const mid = new THREE.Vector3(from.x + dx * LEN * 0.55, from.y + 0.9, from.z + dz * LEN * 0.55);
        mid.y = Math.max(mid.y, g.world.ground(mid.x, mid.z, from.y + 6) + 0.9);
        this.fx.rift(mid, new THREE.Vector3(dx, 0, dz), LEN * 1.05, 1.5, GOLD, 0.13);
        g.vfx.warp(mid, 26, 0.7, 0.8);
        for (let i = 1; i < 9; i++) {
          const q = new THREE.Vector3(from.x + dx * i * 5.4, 0, from.z + dz * i * 5.4);
          q.y = g.world.ground(q.x, q.z, from.y + 5);
          g.later(i * 0.025, () => {
            g.vfx.ring(A.copy(q).setY(q.y + 0.4), GOLD, 9, 0.7);
            g.vfx.burst(q, '#ffe6ac', { n: 26, speed: 13, up: 9, size: 0.5, life: 1, spread: 1.4 });
            if (i % 2) this.fx.shards(A.copy(q).setY(q.y + 1), 7, GOLD, 0.5, 1, 5);
          });
        }
        for (const e of [...g.enemies.all]) {
          if (e.dead) continue;
          const [x, z] = [e.pos.x - from.x, e.pos.z - from.z];
          const along = x * dx + z * dz;
          if (along > -2 && along < LEN + 4 && Math.abs(x * dz - z * dx) < 6.5 + e.radius && Math.abs(e.pos.y - from.y) < 24) p.strike(e, 18, true);
        }
      }));
    }
  }

  private bolt(at: THREE.Vector3) {
    const { g } = this;
    A.set(at.x + rnd.range(-9, 9), at.y + 55, at.z + rnd.range(-9, 9));
    g.vfx.bolt(A, at, '#a8d4ff', 0.9, 0.34);
    g.vfx.bolt(A, at, '#dbeaff', 0.35, 0.24);
    g.vfx.ring(A.copy(at).setY(at.y + 0.25), '#c4e0ff', 4.6, 0.4);
    g.vfx.burst(at, '#c4e0ff', { n: 18, speed: 10, up: 5, size: 0.28, life: 0.45 });
    g.audio.play('thunder');
    g.sky.flash = Math.max(g.sky.flash, 0.3);
    g.shake = Math.max(g.shake, 0.3);
  }
  /** Thunder that follows a step, from Tribulation Transcendence on. */
  wake(at: THREE.Vector3) {
    this.bolt(at.clone());
    for (const e of this.g.enemies.within(at, 6)) this.g.player.strike(e, 1.8, true);
  }

  /** The giant's own blow, a moment after the hero's. */
  echo(yaw: number, roll: number, dir: number, mult: number) {
    if (!this.giant) return;
    const { g } = this;
    const p = g.player;
    const at = p.pos.clone().add(A.set(Math.sin(yaw) * 4.5, 1.6, Math.cos(yaw) * 4.5));
    g.later(0.1, () => {
      g.vfx.arc(A.copy(p.pos).setY(p.pos.y + 3), yaw, roll * 0.7, GOLD, 11, dir, 0.42);
      g.vfx.ring(A.copy(at).setY(at.y - 1.3), GOLD, 8, 0.5);
      g.shake = Math.max(g.shake, 0.3);
      for (const e of g.enemies.within(at, 7.5)) p.strike(e, mult * 1.2, true);
    });
  }

  update(dt: number) {
    const { g } = this;
    const p = g.player;
    // Whatever is near an open wound slides towards it.
    for (const w of [...this.wounds]) {
      w.t -= dt;
      for (const e of g.enemies.within(w.at, w.r)) e.pull(w.at, e.boss ? 3 : 15, dt);
      if (rnd.chance(dt * 60)) g.vfx.burst(w.at, '#c8beff', { n: 3, implode: true, spread: w.r * 0.8, life: 0.5, size: 0.22 });
      if (w.t <= 0) this.wounds.splice(this.wounds.indexOf(w), 1);
    }
    if (this.dharmaT > 0) {
      this.dharmaT = p.alive ? Math.max(0, this.dharmaT - dt) : 0;
      this.fx.dharma(p.human, p.pos, p.yaw, smooth(this.dharmaFull, this.dharmaFull - 0.8, this.dharmaT) * smooth(0, 0.7, this.dharmaT));
    }
    if (this.domainT > 0 || this.open > 0) {
      this.domainT = p.alive ? Math.max(0, this.domainT - dt) : 0;
      this.open = damp(this.open, this.domainT > 0 ? 1 : 0, this.domainT > 0 ? 4.5 : 9, dt);
      if (this.open < 0.01 && this.domainT <= 0) this.open = 0;
      this.swords(dt);
      this.fx.domain(this.heart, WIDE, this.blades, this.open, FIELD);
    }
  }
  private swords(dt: number) {
    const { g } = this;
    const live = this.domainT > 0;
    const foes = live ? g.enemies.within(this.heart, WIDE) : [];
    for (const e of foes) e.chill(e.boss ? 0.55 : 0.25, 0.2);
    // Orbs and bolts crawl as well.
    if (live) for (const s of g.vfx.shots) if (s.mesh.userData.kind === 'orb' && s.pos.distanceTo(this.heart) < WIDE) s.pos.addScaledVector(s.dir, -s.speed * dt * 0.78);
    this.send -= dt;
    if (foes.length && this.send <= 0) {
      this.send = 0.13;
      const e = rnd.pick(foes);
      const b = this.blades.filter((q) => !q.flying && q.t > 0.9).sort((x, y) => x.pos.distanceToSquared(e.pos) - y.pos.distanceToSquared(e.pos))[rnd.int(0, 5)];
      if (b) {
        b.flying = true;
        b.t = 0;
        const from = b.pos.clone();
        this.flights.push({ b, e, from, at: e.center(new THREE.Vector3()), time: clamp(from.distanceTo(e.pos) / 42, 0.1, 0.4), t: 0 });
      }
    }
    for (const f of [...this.flights]) {
      f.t += dt;
      const { b, e } = f;
      const k = clamp(f.t / f.time);
      if (!e.dead) e.center(f.at);
      b.dir.copy(f.at).sub(f.from).normalize();
      b.pos.lerpVectors(f.from, f.at, k * k);
      if (k < 1) continue;
      if (!e.dead && live) g.player.inName('domain', () => g.player.strike(e, 0.85));
      g.vfx.burst(f.at, FIELD, { n: 6, speed: 6, size: 0.2, life: 0.3 });
      // Spent, it sinks into the ground and rises again where it stood.
      b.flying = false;
      b.t = -0.3;
      b.pos.copy(b.at).setY(b.at.y - 4.5);
      b.dir.set(0, -1, 0);
      this.flights.splice(this.flights.indexOf(f), 1);
    }
    for (const b of this.blades) {
      if (b.flying) continue;
      b.t += dt;
      const up = smooth(0, 0.7, b.t);
      b.pos.set(b.at.x, b.at.y - 4 * (1 - up) + Math.sin(g.time * 1.6 + b.at.x) * 0.12 * up, b.at.z);
    }
  }
  private flights: { b: Blade; e: Enemy; from: THREE.Vector3; at: THREE.Vector3; time: number; t: number }[] = [];

  /** Everything ends at once, as when the hero falls or walks into another place. */
  rest() {
    this.dharmaT = this.domainT = this.open = 0;
    this.wounds.length = this.flights.length = this.blades.length = 0;
    this.fx.dharma(null, this.heart, 0, 0);
    this.fx.domain(this.heart, WIDE, [], 0, '#ffffff');
  }
}
