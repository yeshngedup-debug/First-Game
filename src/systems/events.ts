import * as THREE from 'three';
import { bus } from '../core/state';
import { clamp, rnd, TAU } from '../core/math';
import { BUILDINGS, REALMS, STAGES } from '../data/content';
import type { Game } from '../game';
import { isleUnder } from '../world/isles';
import { GATE, SECT, SHRINES } from '../world/layout';
import type { Enemy } from './enemies';

const A = new THREE.Vector3();
const B = new THREE.Vector3();

/** Seated breathing. Qi flows by itself; tapping in time with the ring draws far more. */
export class Meditation {
  phase = 0;
  streak = 0;
  readonly period = 2.6;
  constructor(private g: Game) {
    bus.on('sit', () => {
      this.phase = 0.35;
      this.streak = 0;
    });
  }
  /** What the current spot is worth. */
  sources(): [string, number][] {
    const { g } = this;
    const p = g.player.pos;
    const out: [string, number][] = [];
    if (SHRINES.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 15)) out.push(['Waystone', 0.5]);
    if (g.sect.inside(p) && g.state.lv('pavilion')) out.push(['Pavilion', g.state.lv('pavilion') * 0.6]);
    const isle = isleUnder(p.x, p.y, p.z);
    if (isle) out.push(isle.grand ? ['Ninth heaven', 1.8] : isle.r > 60 ? ['Isle of immortals', 1.4] : ['Sky isle', 0.8]);
    out.push(...g.wonders.qi());
    const c = g.partners.companion;
    if (c?.alive && c.bond.aff > 20) out.push([c.bond.bonded ? 'Dao partner' : 'Companion', c.bond.bonded ? 0.7 : 0.25]);
    return out;
  }
  get rate() {
    const st = this.g.state;
    return (st.need / (75 + st.level * 11)) * this.sources().reduce((n, s) => n + s[1], 1);
  }
  update(dt: number) {
    const { g } = this;
    if (g.player.mode !== 'sit') return;
    g.state.gainQi(this.rate * dt);
    this.phase += dt / this.period;
    if (this.phase > 1.16) {
      this.phase -= 1;
      this.streak = 0;
    }
    const p = g.player.pos;
    if (rnd.chance(dt * 22)) {
      // Motes spiral toward the lower dantian.
      const a = rnd.range(0, TAU);
      const r = rnd.range(1.6, 3.4);
      A.set(p.x + Math.cos(a) * r, p.y + rnd.range(0.1, 2.4), p.z + Math.sin(a) * r);
      g.vfx.burst(A, REALMS[g.state.s.realm].color, { n: 1, speed: 0.2, size: 0.2, life: 1, grav: -0.5, spread: 0 });
    }
    if (rnd.chance(dt * 4)) g.vfx.burst(A.copy(p).setY(p.y + 0.7), REALMS[g.state.s.realm].color, { n: 8, implode: true, spread: 2.2, life: 1, size: 0.17 });
  }
  tap() {
    const { g } = this;
    if (g.player.mode !== 'sit') return null;
    const off = Math.abs(this.phase - 1);
    if (this.phase < 0.45) return null;
    let q: 'perfect' | 'good' | 'miss' = 'miss';
    if (off < 0.055) q = 'perfect';
    else if (off < 0.13) q = 'good';
    if (q === 'miss') this.streak = 0;
    else {
      this.streak = Math.min(8, this.streak + 1);
      const n = this.rate * (q === 'perfect' ? 7 : 3.6) * (1 + this.streak * 0.1);
      g.state.gainQi(n);
      g.audio.play('breath');
      const p = g.player.pos;
      g.vfx.ring(A.copy(p).setY(p.y + 0.15), REALMS[g.state.s.realm].color, q === 'perfect' ? 4.4 : 2.8, 0.7);
      g.vfx.burst(A.copy(p).setY(p.y + 0.8), REALMS[g.state.s.realm].color, { n: q === 'perfect' ? 26 : 12, implode: true, spread: 3, life: 0.6, size: 0.26 });
    }
    this.phase = 0;
    bus.emit('breath', q);
    return q;
  }
}

/** Heaven's answer to a cultivator who reaches for the next realm. */
export class Tribulation {
  active = false;
  left = 0;
  total = 0;
  private next = 0;
  private t = 0;
  private tail = 0;
  constructor(private g: Game) {}

  /** Reason the attempt cannot start, or null. */
  blocked(): string | null {
    const { g } = this;
    const s = g.state.s;
    if (!g.player.alive) return 'You have fallen';
    if (g.state.maxed || !REALMS[s.realm].pill) return 'There is nothing above you';
    if (!g.state.atPeak) return `Fill your qi at ${STAGES[3]} stage first`;
    if (!g.state.count(REALMS[s.realm].pill!)) return 'You need the breakthrough pill';
    if (g.invasion.fighting) return 'Not while demons are at the gate';
    if (g.enemies.threat(g.player.pos, 20)) return 'Enemies are too close';
    return null;
  }
  begin() {
    const { g } = this;
    if (this.active || this.blocked()) return;
    if (g.player.aloft) return;
    g.player.sit(false);
    this.active = true;
    this.total = this.left = REALMS[g.state.s.realm + 1].bolts;
    this.next = 3.4;
    this.t = 0;
    this.tail = 0;
    g.state.s.hp = g.state.maxHp;
    g.sky.stormTarget = 1;
    g.audio.play('gong');
    bus.emit('banner', 'Heavenly Tribulation', 'Read the marks. Leave them before the sky does.', 'storm');
  }
  private strike(x: number, z: number, r: number, delay: number) {
    const { g } = this;
    const at = new THREE.Vector3(x, g.world.ground(x, z, g.player.pos.y + 3), z);
    g.vfx.circle(at, r, delay, '#b9a4ff');
    g.later(delay, () => {
      if (!this.active) return;
      g.vfx.bolt(B.set(x + rnd.range(-14, 14), at.y + 75, z + rnd.range(-14, 14)), at, '#b9a4ff', 1.1, 0.38);
      g.vfx.ring(A.copy(at).setY(at.y + 0.2), '#d8ccff', r * 1.7, 0.45);
      g.vfx.burst(at, '#d8ccff', { n: 24, speed: 9, up: 5, size: 0.32, life: 0.5 });
      g.audio.play('thunder');
      g.sky.flash = 0.42;
      g.shake = Math.max(g.shake, 0.55);
      const p = g.player;
      if (Math.hypot(p.pos.x - x, p.pos.z - z) < r && p.pos.y - at.y < 7) p.hurt(g.state.maxHp * 0.24, at);
    });
  }
  update(dt: number) {
    if (!this.active) return;
    const { g } = this;
    this.t += dt;
    this.next -= dt;
    const p = g.player;
    if (this.left > 0 && this.next <= 0) {
      const k = 1 - this.left / this.total;
      const delay = 1.15 - k * 0.32;
      // The first bolt hunts where you are heading; the rest close the exits.
      const lead = rnd.range(0, 0.55);
      this.strike(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, 3.3, delay);
      const extra = Math.min(this.left - 1, Math.floor(k * 3 + g.state.s.realm * 0.6));
      for (let i = 0; i < extra; i++) {
        const a = rnd.range(0, TAU);
        const r = rnd.range(4.5, 9);
        this.strike(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r, 3.1, delay + 0.12 * i);
      }
      this.left -= 1 + extra;
      this.next = 1.55 - k * 0.55;
    }
    if (this.left <= 0) {
      this.tail += dt;
      if (this.tail > 2.3) this.ascend();
    }
  }
  fail() {
    const { g } = this;
    this.active = false;
    g.sky.stormTarget = 0;
    const s = g.state.s;
    s.hp = g.state.maxHp * 0.3;
    s.qi *= 0.7;
    g.player.iframe = 2;
    g.audio.play('die');
    bus.emit('banner', 'The heavens refuse you', 'Some qi scatters. The pill is unspent. Recover and try again.', 'bad');
  }
  private ascend() {
    const { g } = this;
    const s = g.state.s;
    this.active = false;
    g.sky.stormTarget = 0;
    g.state.pay({ [REALMS[s.realm].pill!]: 1 });
    s.realm++;
    s.stage = 0;
    s.qi = 0;
    s.hp = g.state.maxHp;
    const p = g.player;
    p.spirit = g.state.maxSpirit;
    p.syncSword();
    const c = REALMS[s.realm].color;
    g.vfx.beam(p.pos, c, 5, 120, 3.2);
    for (let i = 0; i < 4; i++) g.later(i * 0.24, () => g.vfx.ring(A.copy(p.pos).setY(p.pos.y + 0.3), c, 9 + i * 5, 1));
    g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1), c, { n: 110, speed: 13, up: 5, size: 0.45, life: 1.6 });
    g.audio.play('realm');
    g.shake = 0.8;
    g.slow = 0.7;
    bus.emit('banner', REALMS[s.realm].name, REALMS[s.realm].unlock, 'gold');
    bus.emit('realm', s.realm);
    g.state.save();
  }
}

/** Demons pour from rifts around the sect and march on its heart. */
export class Invasion {
  state: 'calm' | 'warn' | 'fight' = 'calm';
  wave = 0;
  waves = 3;
  /** Countdown shown while warning. */
  t = 0;
  private foes: Enemy[] = [];
  private queue: { kind: string; at: number }[] = [];
  private clock = 0;
  private away = 0;
  private lv = 0;
  private gates: THREE.Vector3[] = [];
  private wardT = 0;
  private bugle = 0;

  constructor(private g: Game) {}
  get fighting() {
    return this.state === 'fight';
  }
  /** One more for the horde. */
  join(e: Enemy) {
    e.invader = true;
    this.foes.push(e);
  }
  get remaining() {
    return this.foes.filter((f) => !f.dead).length + this.queue.length;
  }

  update(dt: number) {
    const { g } = this;
    const s = g.state.s;
    if (!s.sect.founded) return;
    const present = Math.hypot(g.player.pos.x - SECT.x, g.player.pos.z - SECT.z) < 170;
    if (this.state === 'calm') {
      if (!g.tribulation.active && !g.ui.talking) s.nextInvasion -= dt;
      if (s.nextInvasion <= 0) this.warn(75);
      return;
    }
    if ((this.bugle -= dt) <= 0) {
      this.bugle = 8;
      this.muster();
    }
    if (this.state === 'warn') {
      // Heaven goes first: the horde waits for a tribulation to pass.
      if (!g.tribulation.active) this.t -= dt;
      if (this.t <= 0) this.start();
      return;
    }
    // Fighting.
    const heart = g.sect.heart;
    g.world.heartShell.visible = true;
    const u = (g.world.heartShell.material as THREE.ShaderMaterial).uniforms.uO;
    u.value = 0.25 + 0.75 * (heart.hp / heart.max);
    if (!present) {
      // Without you, the sect holds or breaks on its own strength.
      this.away += dt;
      heart.hp -= (heart.max * dt) / (70 + g.sect.guardCount * 24 + g.state.lv('ward') * 30);
      if (this.away > 75 + g.sect.guardCount * 4) return this.end(heart.hp > 0);
      if (heart.hp <= 0) return this.end(false);
      return;
    }
    this.clock += dt;
    for (const q of [...this.queue])
      if (this.clock >= q.at) {
        this.queue.splice(this.queue.indexOf(q), 1);
        const gate = rnd.pick(this.gates);
        const e = g.enemies.spawn(q.kind, this.lv, gate.x + rnd.range(-3, 3), gate.z + rnd.range(-3, 3));
        e.invader = true;
        this.foes.push(e);
        g.vfx.burst(e.center(A), '#ff4a5a', { n: 20, speed: 6, size: 0.4 });
      }
    for (const q of this.gates) if (rnd.chance(dt * 14)) g.vfx.mote(q.x + rnd.range(-2, 2), q.y + rnd.range(0, 4), q.z + rnd.range(-2, 2), '#ff4a5a', 0.5, 1, 1.4);
    // The ward burns what gathers around the heart.
    this.wardT -= dt;
    if (g.state.lv('ward') && this.wardT <= 0) {
      this.wardT = 2.4;
      const near = g.enemies.within(heart.pos, 10);
      if (near.length) {
        g.vfx.ring(A.copy(heart.pos).setY(heart.pos.y + 0.4), '#8fe0ff', 11, 0.6);
        for (const e of near) e.hurt(g.state.atk * 0.45 * g.state.lv('ward'), heart.pos);
      }
    }
    if (!heart.alive) return this.end(false);
    if (!this.remaining) {
      if (this.wave >= this.waves) return this.end(true);
      this.nextWave();
    }
  }
  /** Player can also light the beacon and call them early. */
  warn(sec: number) {
    if (this.state !== 'calm') return;
    this.state = 'warn';
    this.t = sec;
    this.bugle = 0;
    this.g.sky.doomTarget = 0.55;
    this.g.audio.play('roar');
    bus.emit('banner', 'Demons stir beyond the rift', `They will reach ${this.g.state.s.sect.name} soon`, 'bad');
  }
  private start() {
    const { g } = this;
    this.state = 'fight';
    this.wave = 0;
    this.away = 0;
    this.lv = Math.max(0, g.state.level - 1 + Math.min(2, Math.floor(g.state.s.invasions / 2)));
    g.sky.doomTarget = 1;
    g.sect.heart.reset();
    g.sect.people.forEach((p) => p.revive());
    this.foes = [];
    this.gates = [
      [GATE[0] + 26, GATE[1] + 22],
      [-66, 40],
      [52, -52],
    ].map(([x, z]) => {
      const q = new THREE.Vector3(SECT.x + x, 0, SECT.z + z);
      q.y = g.world.hf.at(q.x, q.z);
      return q;
    });
    this.nextWave();
  }
  /** Who comes this time, wave by wave. */
  private hordes(): Record<string, number>[] {
    const { g } = this;
    const n = g.state.s.invasions;
    const extra = Math.min(4, Math.floor(n / 2));
    const half = Math.floor(extra / 2);
    // Three hordes take turns: the beasts of the pit, the restless dead, and the gaolers of the deep. A sect that has grown great meets the Asura.
    const king = n >= 3 && g.state.level >= 24;
    const all: Record<string, number>[][] = [
      [
        { imp: 5 + extra, ...(n && { hound: 1 + half }) },
        { imp: 3 + extra, brute: 1 + Math.min(2, n), cultivator: 1, ...(n && { hound: 2 }) },
        { imp: 2 + extra, brute: 1 + half, cultivator: 1 + half, [king ? 'asura' : 'lord']: 1 },
      ],
      [
        { imp: 2 + half, bat: 3 + extra },
        { corpse: 3 + extra, bride: 1 },
        { corpse: 2 + extra, bride: 1, bat: 2, lord: 1 },
      ],
      [
        { hound: 5 + extra },
        { brute: 2 + half, bat: 2 + half, cultivator: 1 + half },
        { hound: 2 + half, corpse: 1 + half, ox: 1, horse: 1 },
      ],
    ];
    return all[n % all.length];
  }
  /** Has the bodies of the whole horde fetched, and kept until it is over. */
  private muster() {
    void this.g.enemies.bring(this.hordes().flatMap((w) => Object.keys(w)));
  }
  private nextWave() {
    const { g } = this;
    this.wave++;
    this.clock = 0;
    const plan = this.hordes()[this.wave - 1];
    const head = 'asura' in plan ? 'The King of the Asuras' : 'ox' in plan ? 'The Gaolers of the Deep' : 'The Demon General';
    this.queue = [];
    let at = this.wave === 1 ? 1.2 : 2.6;
    for (const [kind, c] of Object.entries(plan)) for (let i = 0; i < c; i++) this.queue.push({ kind, at: (at += 0.8) });
    for (const q of this.gates) {
      g.vfx.beam(q, '#ff3a4a', 3.4, 60, 2.6);
      g.vfx.ring(A.copy(q).setY(q.y + 0.4), '#ff5a5a', 9, 0.9);
    }
    g.audio.play(this.wave === 3 ? 'roar' : 'gong');
    g.shake = Math.max(g.shake, 0.4);
    bus.emit('banner', this.wave === 3 ? head : `Wave ${this.wave} of ${this.waves}`, 'Guard the heart crystal', 'bad');
  }
  private end(won: boolean) {
    const { g } = this;
    const s = g.state.s;
    this.state = 'calm';
    this.queue = [];
    g.sky.doomTarget = 0;
    g.world.heartShell.visible = false;
    for (const f of this.foes) f.banish();
    this.foes = [];
    s.nextInvasion = 540;
    if (won) {
      s.invasions++;
      s.sect.renown += 30;
      const stones = Math.round(60 * Math.pow(1.35, Math.min(14, g.state.level)) * 0.6 + 40);
      g.state.add('stone', stones);
      g.state.add('demon', 2 + Math.floor(g.state.level / 3));
      g.audio.play('realm');
      g.vfx.beam(g.sect.heart.pos, '#8ff5df', 8, 90, 2.6);
      bus.emit('banner', 'The sect stands', `Demons repelled. ${stones} spirit stones recovered.`, 'good');
      bus.emit('invasion', true);
    } else {
      const lost = Math.floor(g.state.count('stone') * 0.2);
      s.items.stone = g.state.count('stone') - lost;
      const up = Object.keys(s.sect.lv).filter((i) => i !== 'hall' && s.sect.lv[i] > 0 && !s.sect.broken[i]);
      const hit = up.length ? rnd.pick(up) : null;
      if (hit) {
        s.sect.broken[hit] = true;
        g.world.setSect(true, s.sect.lv, s.sect.broken);
      }
      g.audio.play('die');
      bus.emit('banner', 'The heart has cracked', hit ? `${BUILDINGS.find((b) => b.id === hit)!.name} needs repair. ${lost} stones lost.` : `${lost} stones lost. The sect will rebuild.`, 'bad');
      bus.emit('invasion', false);
    }
    g.sect.heart.reset();
    g.sect.people.forEach((p) => p.revive());
    g.state.save();
  }
  get eta() {
    return clamp(this.g.state.s.nextInvasion, 0, 9999);
  }
}
