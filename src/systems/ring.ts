import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd, TAU } from '../core/math';
import { ITEMS } from '../data/content';
import { BOUTS, boutPay, rivalOf } from '../data/week';
import type { Game } from '../game';
import { TABLE } from '../world/courts';
import { RING } from '../world/layout';
import type { Enemy } from './enemies';

const A = new THREE.Vector3();
/** How far from the middle the floor goes, how high it lies, and how near the table one has to stand. */
const [EDGE, FLOOR, NEAR] = [14.7, RING.top + 2.05, 4.5];
/** Seconds before the first bout, and between two. */
const [READY, BREATH] = [4, 6];

/** The Ring of Nine Swords: one cultivator after another, by themselves. Nobody dies of it. */
export class Ring {
  run: { n: number; foe: Enemy | null; wait: number; won: number } | null = null;
  constructor(private g: Game) {}
  get on() {
    return !!this.run;
  }
  /** The bout that comes next. */
  get next() {
    return this.g.week.bouts + 1;
  }
  rival(n = this.run?.n ?? this.next) {
    return rivalOf(this.g.week.n, n);
  }
  level(n = this.next) {
    return Math.max(0, this.g.state.level + this.rival(n).over);
  }

  use(p: THREE.Vector3): { icon: string; label: string; act: () => void } | null {
    if (this.run) return this.run.foe ? null : { icon: 'sword', label: 'Leave the ring', act: () => this.leave() };
    if (Math.hypot(p.x - TABLE.x, p.z - TABLE.z) > NEAR || Math.abs(p.y - RING.top) > 8) return null;
    return { icon: 'sword', label: 'Look into the book of the ring', act: () => this.g.ui.panels.open('ring') };
  }
  begin() {
    const { g } = this;
    if (this.run || !g.player.alive) return false;
    this.run = { n: this.next, foe: null, wait: READY, won: 0 };
    void g.enemies.bring([this.rival().kind]);
    g.player.sit(false);
    g.player.teleport(RING.x, RING.z + 8, FLOOR + 1);
    g.player.yaw = g.cam.yaw = Math.PI;
    g.cam.snap();
    g.audio.play('gong');
    this.call();
    return true;
  }
  private call() {
    const { n } = this.run!, { name, style } = this.rival(n);
    bus.emit('banner', `Bout ${n}`, `${name} ${style}`, 'gold', true);
  }
  /** Down from the floor, by one's own will or on one's back. */
  leave() {
    const { g, run } = this;
    if (!run) return;
    run.foe?.banish();
    this.run = null;
    g.player.teleport(TABLE.x - 1.6, TABLE.z + 1.8, RING.top + 4);
    g.player.yaw = g.cam.yaw = Math.PI;
    g.cam.snap();
    bus.emit('toast', run.won ? `${run.won} ${run.won === 1 ? 'bout' : 'bouts'} won. ${this.next > BOUTS ? 'All nine names are struck out' : `${this.rival(this.next).name} is next`}` : 'The ring waits until Monday, and then it begins anew', run.won ? 'good' : 'info');
    g.state.save();
  }
  /** Beaten. The other bows, somebody brings water, and the same bout can be tried again at once. */
  lose() {
    const { g } = this, { name } = this.rival();
    const { state } = g;
    state.s.hp = state.maxHp;
    g.player.spirit = state.maxSpirit;
    this.leave();
    g.audio.play('gong');
    bus.emit('banner', `${name} was the better one`, 'They bow, and help you up. The bout can be fought again', 'info');
  }
  /** Gone from here some other way. */
  stop() {
    this.run?.foe?.banish();
    this.run = null;
  }

  update(dt: number) {
    const { g, run } = this;
    if (!run) return;
    const { player: p } = g;
    if (Math.hypot(p.pos.x - RING.x, p.pos.z - RING.z) > 50 || p.pos.y < RING.top - 40) return this.stop();
    for (const q of [p, run.foe]) if (q) {
      const [dx, dz] = [q.pos.x - RING.x, q.pos.z - RING.z], d = Math.hypot(dx, dz);
      if (d <= EDGE) continue;
      q.pos.x = RING.x + (dx / d) * EDGE;
      q.pos.z = RING.z + (dz / d) * EDGE;
      if (q === p && rnd.chance(0.3)) g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1.2), '#ffcf9a', { n: 3, speed: 1.2, size: 0.16, life: 0.4 });
    }
    if (run.foe) return run.foe.dead ? this.win() : undefined;
    if ((run.wait -= dt) > 0 || !p.alive) return;
    this.enter();
  }
  private enter() {
    const { g } = this, run = this.run!, { name, style, kind } = this.rival(run.n), lv = this.level(run.n);
    const p = g.player.pos, a = Math.atan2(RING.x - p.x, RING.z - p.z);
    const [x, z] = [RING.x + Math.sin(a) * 9, RING.z + Math.cos(a) * 9];
    const e = g.enemies.spawn(kind, lv, x, z, { id: 'ring', kind, name, level: lv, x, z, drops: [], sky: RING.top, wakes: style });
    e.own = e.eager = true;
    e.home.set(RING.x, FLOOR, RING.z);
    e.yaw = a + Math.PI;
    run.foe = e;
    g.vfx.beam(A.set(x, FLOOR, z), '#ffcf9a', 1.3, 24, 0.8);
    for (let i = 0; i < 9; i++) g.vfx.mote(x + Math.cos((i / 9) * TAU), FLOOR + 0.4, z + Math.sin((i / 9) * TAU), '#ffe2b0', 0.3, 1, 1.4);
    g.audio.play('gong');
  }
  private win() {
    const { g } = this, run = this.run!, { state } = g, { week } = state.s, n = run.n;
    [run.foe, run.wait, run.n] = [null, BREATH, n + 1];
    run.won++;
    // Each bout pays once a week, whatever the realm has or has not heard of it.
    if (n > week.bouts) {
      week.bouts = n;
      const pay = boutPay(n, state.level);
      for (const [id, k] of Object.entries(pay)) state.add(id, k, id === 'stone');
      bus.emit('toast', `Bout ${n} is yours: ${pay.stone} ${ITEMS.stone.name}s`, 'good');
    } else bus.emit('toast', `Bout ${n} is yours`, 'good');
    if (g.realm.week) g.realm.week.bouts = Math.max(g.realm.week.bouts, n);
    g.realm.send({ t: 'week', k: 'bout', w: g.week.n, n });
    state.s.hp = state.maxHp;
    g.player.spirit = state.maxSpirit;
    g.vfx.ring(A.copy(g.player.pos).setY(g.player.pos.y + 0.2), '#ffcf9a', 7, 0.8);
    g.audio.play('chest');
    void g.enemies.bring([this.rival(n + 1).kind]);
    if (n === BOUTS) {
      state.honour('ring');
      state.win('laurels');
      bus.emit('banner', 'Nine swords, nine names', 'All of them are struck out. Whoever comes now has heard about it', 'gold');
    }
    state.save();
    g.later(2.6, () => this.run && !this.run.foe && this.call());
  }
}
