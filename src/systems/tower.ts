import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd, TAU } from '../core/math';
import { BEASTS, ITEMS, type Boss } from '../data/content';
import { blessings, floorLevel, floorPay, FLOORS, hostOf, isMaster, kindsOf, masterOf, startsFor, storeyOf } from '../data/tower';
import type { Game } from '../game';
import type { Pack } from '../net/herd';
import { COURT, PAGODA } from '../world/layout';
import { holdOn, turfAt } from '../world/isles';
import type { Enemy } from './enemies';

const A = new THREE.Vector3();
/** Seconds of quiet before a bell, for whoever has just arrived and between two floors. */
const [ARRIVE, BREATH] = [4, 5];

interface Run {
  /** Who rang the first bell. All who climb with them are in the same run. */
  lead: number;
  /** The floor that is fought over, or that comes next. */
  floor: number;
  /** Those of this floor have come. */
  up: boolean;
  wait: number;
  /** Floors cleared since the run began. */
  done: number;
}

/** The trial of the Frozen Pagoda. The bells carry whoever rings them up to a court in the sky, and floor by floor somebody stronger answers. */
export class Tower {
  run: Run | null = null;
  /** Climbs that are going on just now, by whoever rang the first bell, and the floor they are at. */
  readonly calls = new Map<number, number>();
  private asks = 2;
  constructor(private g: Game) {}

  get on() {
    return !!this.run;
  }
  get best() {
    return this.g.state.s.tower;
  }
  get blessings() {
    return blessings(this.best);
  }
  /** The name of the pack that all who climb together share. */
  get pack() {
    return this.run ? `t${this.run.lead}` : null;
  }
  private get herd() {
    return this.g.realm.on ? this.g.realm.herd : null;
  }
  private get q(): Pack | undefined {
    return this.herd?.packs.get(this.pack!);
  }
  get foes(): Enemy[] {
    const { q } = this;
    return this.g.enemies.list.filter((e) => (this.herd ? !!q && e.pack === q : e.bell) && !e.dead);
  }
  boss(n: number): Boss {
    const [kind, name] = masterOf(n);
    return { id: 'tower', kind, name, level: floorLevel(n), x: COURT.x, z: COURT.z, drops: [['stone', 20 + floorLevel(n) * 6], ['core', 3]] };
  }

  // Coming and going -------------------------------------------------------------------
  /** What can be done at the foot of the pagoda, or up in the court between two bells. */
  use(p: THREE.Vector3): { icon: string; label: string; act: () => void } | null {
    if (this.run) return this.run.up || Math.hypot(p.x - COURT.x, p.z - COURT.z) > COURT.r ? null : { icon: 'bell', label: 'Leave the pagoda', act: () => this.leave() };
    if (Math.hypot(p.x - PAGODA.x, p.z - PAGODA.z) > 15 || Math.abs(p.y - this.g.world.hf.at(PAGODA.x, PAGODA.z)) > 9) return null;
    return { icon: 'bell', label: 'Ring the bells of the pagoda', act: () => this.g.ui.panels.open('tower') };
  }
  /** A climb this player began goes on without them: friends are still up there. */
  get left() {
    return !this.run && this.g.realm.on && this.calls.has(this.g.realm.id);
  }
  begin(floor: number) {
    const { g } = this;
    if (!startsFor(this.best).includes(floor) || this.run || this.left) return false;
    if (g.realm.live) g.realm.send({ t: 'tower', k: 'start', n: floor });
    return this.rise({ lead: g.realm.on ? g.realm.id : 0, floor, up: false, wait: ARRIVE, done: 0 });
  }
  /** Up to a friend who is climbing already. */
  join(lead: number) {
    const floor = this.calls.get(lead);
    return floor && !this.run ? this.rise({ lead, floor, up: false, wait: ARRIVE, done: 0 }) : false;
  }
  /** The way to the realm was lost and found again. It may have forgotten that anybody was climbing. */
  again() {
    const { g, run } = this;
    // What others are doing will be told anew.
    this.calls.clear();
    if (run && run.lead === g.realm.id) g.realm.send({ t: 'tower', k: 'start', n: run.floor });
  }
  private rise(run: Run) {
    const { g } = this;
    this.run = run;
    void g.enemies.bring(kindsOf(run.floor));
    g.player.sit(false);
    const a = Math.PI + rnd.range(-0.5, 0.5), [x, z] = [COURT.x + Math.sin(a) * 9, COURT.z - Math.cos(a) * 9];
    g.player.teleport(x, z, turfAt(COURT, x, z) + 0.6);
    g.player.yaw = g.cam.yaw = Math.atan2(COURT.x - x, COURT.z - z);
    g.cam.snap();
    g.audio.play('gong');
    bus.emit('banner', `Floor ${run.floor}`, storeyOf(run.floor).name, 'gold', true);
    return true;
  }
  /** Down again to the door, by one's own will or carried. */
  leave(fallen = false) {
    const { g, run } = this;
    if (!run) return;
    if (!this.herd) for (const e of this.foes) e.banish();
    this.run = null;
    g.state.s.climb = 0;
    const [x, z] = [PAGODA.x - 5, PAGODA.z + 17];
    g.player.teleport(x, z);
    g.player.yaw = g.cam.yaw = Math.atan2(PAGODA.x - x, PAGODA.z - z);
    g.cam.snap();
    g.audio.play(fallen ? 'deny' : 'fly');
    bus.emit('toast', run.done ? `${run.done} ${run.done === 1 ? 'floor' : 'floors'} cleared. Your best is floor ${this.best}` : 'The bells fall silent', run.done ? 'good' : 'info');
    g.state.save();
  }

  /** Seconds until it is known who else is up here. */
  private hush = 1.6;
  /** The page was closed in the middle of a climb. It goes on at the bell that was heard last. */
  private wake(dt: number) {
    if ((this.hush -= dt) > 0) return;
    const { g } = this, { s } = g.state, { pos, alive } = g.player, floor = s.climb;
    s.climb = 0;
    if (!alive || Math.hypot(pos.x - COURT.x, pos.z - COURT.z) > COURT.r + 20 || Math.abs(pos.y - COURT.top) > 60) return;
    const mate = [...this.calls].find(([id]) => g.realm.mate(id) || id === g.realm.id);
    if (mate) this.join(mate[0]);
    else {
      if (g.realm.live) g.realm.send({ t: 'tower', k: 'start', n: floor });
      this.rise({ lead: g.realm.on ? g.realm.id : 0, floor, up: false, wait: ARRIVE, done: 0 });
    }
    bus.emit('toast', 'The bells have waited for you', 'good');
  }

  // The climb ---------------------------------------------------------------------------
  update(dt: number) {
    const { g, run } = this;
    if (!run) return g.state.s.climb ? this.wake(dt) : undefined;
    const { player: p } = g;
    g.state.s.climb = run.floor;
    const off = Math.hypot(p.pos.x - COURT.x, p.pos.z - COURT.z);
    // Carried off by a waystone or a friend: the run is over, and nobody is called back.
    if (off > COURT.r + 60 || p.pos.y < COURT.top - 60) {
      if (!this.herd) for (const e of this.foes) e.banish();
      this.run = null;
      g.state.s.climb = 0;
      return;
    }
    // Nobody falls, and nobody runs.
    if (holdOn(COURT, p.pos, p.vel) && rnd.chance(0.3)) g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1.2), '#ffe2a0', { n: 3, speed: 1.2, size: 0.16, life: 0.4 });
    for (const e of this.foes) holdOn(COURT, e.pos);
    const { q } = this;
    // Whoever joins, or takes over from somebody, sees by the numbers of the beasts which floor this is.
    if (q && q.wave > run.floor) [run.floor, run.up] = [q.wave, true];
    const { foes } = this;
    if (foes.length) {
      run.up = true;
      run.wait = BREATH;
      return;
    }
    // Whoever only sees what another computer moves waits to be told.
    if (q && !q.told && (this.asks -= dt) <= 0) {
      this.asks = 2;
      this.herd!.ask();
    }
    if (run.up) return this.herd && !this.herd.mine(q) ? undefined : this.cleared(run.floor);
    run.wait -= dt;
    // One computer rings the bell for all.
    if (run.wait > 0 || !p.alive || (this.herd && !this.herd.mine(q))) return;
    this.ring(run);
  }
  private ring(run: Run) {
    const { g, q } = this;
    const n = run.floor, lv = floorLevel(n), host = hostOf(n, q?.n ?? 1);
    run.up = true;
    run.wait = BREATH;
    if (q) q.wave = n;
    const p = g.player.pos;
    // They step out opposite the climbers, side by side.
    const far = Math.atan2(COURT.x - p.x, COURT.z - p.z);
    const all: [string, Boss | null][] = host.map((k) => [k, null]);
    if (isMaster(n)) all.unshift([masterOf(n)[0], this.boss(n)]);
    all.forEach(([kind, boss], i) => {
      const a = far + (boss ? 0 : ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 17), r = boss ? 13 : 17 + (i % 3) * 2;
      const [x, z] = [COURT.x + Math.sin(a) * r, COURT.z + Math.cos(a) * r];
      const e = g.enemies.spawn(kind, lv, x, z, boss);
      e.pos.y = turfAt(COURT, x, z) + (BEASTS[kind].flying ? 3 : 0);
      e.bell = e.eager = true;
      e.home.set(COURT.x, COURT.top, COURT.z);
      if (q) this.herd!.join(e, q, n * 100 + i);
      g.vfx.beam(A.set(x, e.pos.y, z), '#ffd890', boss ? 2.4 : 1.1, 26, 0.9);
      g.vfx.burst(e.center(A), '#ffe2a0', { n: 16, speed: 5, size: 0.34 });
    });
    g.audio.play('gong');
    if (isMaster(n)) g.shake = Math.max(g.shake, 0.3);
    bus.emit('banner', `Floor ${n}`, isMaster(n) ? `${masterOf(n)[1]} has heard you` : storeyOf(n).name, isMaster(n) ? 'bad' : 'gold', true);
    void g.enemies.bring(kindsOf(n + 1));
  }
  private cleared(n: number) {
    const { g, run } = this;
    const { state, player } = g;
    [run!.up, run!.floor, run!.wait] = [false, n + 1, BREATH];
    run!.done++;
    if (this.herd?.mine(this.q) && g.realm.live) g.realm.send({ t: 'tower', k: 'clear', g: this.pack, n });
    if (!player.alive) return;
    // A breath between two bells, and a long one after a master.
    state.s.hp = Math.min(state.maxHp, Math.max(state.s.hp, state.s.hp + state.maxHp * (isMaster(n) ? 1 : 0.14)));
    player.spirit = Math.min(state.maxSpirit, player.spirit + state.maxSpirit * (isMaster(n) ? 1 : 0.4));
    g.vfx.ring(A.copy(player.pos).setY(player.pos.y + 0.2), '#ffd890', 7, 0.8);
    g.audio.play('chest');
    // The bells count in order: a friend cannot carry anybody past a floor of their own.
    if (n !== this.best + 1) return bus.emit('toast', n > this.best + 1 ? `Floor ${n} is clear. Yours is counted from floor ${this.best + 1} on` : `Floor ${n} is clear`, 'good');
    state.s.tower = n;
    if (n >= 30) state.honour('bells');
    const pay = floorPay(n);
    for (const [id, k] of Object.entries(pay)) state.add(id, k, id === 'stone');
    if (!state.atPeak) state.gainQi(state.need * (isMaster(n) ? 0.12 : 0.03));
    if (n % FLOORS === 0 && blessings(n) > blessings(n - 1)) bus.emit('banner', storeyOf(n).name, 'climbed to its last bell. Attack and health are 2% higher, for good', 'gold');
    else bus.emit('toast', `Floor ${n} is clear for the first time: ${pay.stone} ${ITEMS.stone.name}s`, 'good');
    state.save();
  }

  // What friends are doing --------------------------------------------------------------
  hear(m: { k: string; by: number; n: number }) {
    const { g, run } = this;
    if (m.k === 'end') return void this.calls.delete(m.by);
    if (m.k === 'clear') return run && run.floor <= m.n ? this.cleared(m.n) : undefined;
    const fresh = !this.calls.has(m.by) && run?.lead !== m.by;
    this.calls.set(m.by, m.n);
    if (fresh) bus.emit('toast', `${g.realm.people.get(m.by)?.name ?? 'A friend'} is climbing the Frozen Pagoda. Ring its bells to join in`, 'good');
  }
}
