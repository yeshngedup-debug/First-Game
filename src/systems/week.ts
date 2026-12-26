import * as THREE from 'three';
import { harder } from '../data/lives';
import { bus } from '../core/state';
import { rnd } from '../core/math';
import { ITEMS, type Boss, type Cost } from '../data/content';
import { colossusOf, colossusPay, LAIR, MOST, poolOf, prizeOf, titleOf, weekLeft, weekOf } from '../data/week';
import type { Game } from '../game';
import { beastAtk, type Enemy } from './enemies';

const A = new THREE.Vector3();
/** What is due to somebody from a week that is over, or for a colossus that is down. */
export interface Owed { k: 'ring' | 'titan'; w: number; rank?: number; n?: number; share?: number }
/** How the week stands in the realm. */
export interface Weekly { n: number; bouts: number; hp: number; max: number; felled: boolean; mine: number; souls: number; owed: Owed[]; saint: { name: string; n: number } | null }

/** What begins anew every Monday: the bouts in the ring, and the colossus under the Aurora Ice. The realm keeps the count for everybody; whoever is alone keeps their own. */
export class Week {
  /** The colossus, while it is near enough to be there at all. */
  private e: Enemy | null = null;
  /** Blows that the realm has not been told of yet. */
  private sum = 0;
  private beat = 0;
  private light = 0;
  private due: Owed[] = [];
  private wait = 4;
  constructor(private g: Game) {}

  private get now() {
    const { realm } = this.g;
    return realm.on ? realm.now : Date.now();
  }
  private get doc() {
    return this.g.realm.on ? this.g.realm.week : null;
  }
  get n() {
    return this.doc?.n ?? weekOf(this.now);
  }
  /** Bouts won since Monday. */
  get bouts() {
    const { week } = this.g.state.s;
    return this.doc ? this.doc.bouts : week.n === this.n ? week.bouts : 0;
  }
  get max() {
    return this.doc?.max ?? poolOf(1);
  }
  get hp() {
    const { week } = this.g.state.s;
    return this.doc ? this.doc.hp : Math.max(0, this.max - (week.n === this.n ? week.blows : 0));
  }
  /** How many have struck at it this week. */
  get souls() {
    return this.doc?.souls ?? (this.hp < this.max ? 1 : 0);
  }
  get awake() {
    return this.doc ? !this.doc.felled : this.hp > 0;
  }
  get saint() {
    return this.doc?.saint ?? null;
  }
  /** Seconds until all of it begins anew. */
  get left() {
    return Math.max(0, weekLeft(this.now) / 1000);
  }
  /** The name of the pack that everybody at the lair shares. */
  get lair() {
    return this.g.realm.on && this.awake ? `w${this.n}` : null;
  }
  get boss(): Boss {
    const { kind, name, line } = colossusOf(this.n);
    return { id: 'colossus', kind, name, level: this.g.state.level, x: LAIR.x, z: LAIR.z, drops: [], wakes: line };
  }

  /** As strong as whoever stands before it, whoever that is; and its health is what is left of the whole realm's work. */
  tame(e: Enemy) {
    const { state } = this.g;
    this.e = e;
    e.lv = state.level;
    e.atk = beastAtk(e.lv) * e.def.atk * 1.5 * harder(state.s.life);
    e.maxHp = this.max;
    e.hp = Math.max(1, this.hp - this.sum);
    e.titan = { hit: (n) => (this.sum += n) };
  }
  private rise() {
    const { g } = this;
    const { boss } = this;
    if (!g.realm.on) return this.tame(g.enemies.spawn(boss.kind, boss.level, LAIR.x, LAIR.z, boss));
    const q = g.realm.herd.packs.get(this.lair!);
    if (!q || !g.realm.herd.mine(q)) return;
    const e = g.enemies.spawn(boss.kind, boss.level, LAIR.x, LAIR.z, boss);
    g.realm.herd.join(e, q, 0);
    this.tame(e);
  }

  update(dt: number) {
    const { g } = this;
    const d = Math.hypot(g.player.pos.x - LAIR.x, g.player.pos.z - LAIR.z);
    if (this.e && (this.e.dead || !g.enemies.list.includes(this.e))) this.e = null;
    if (this.awake && d < 520) void g.enemies.bring([this.boss.kind]);
    if (!this.e && this.awake && d < 150) this.rise();
    // Nobody is left to see it: it lies down again, and what has been struck off it stays off.
    if (this.e && !g.realm.on && d > 230) {
      g.enemies.drop(this.e);
      this.e = null;
    }
    this.light -= dt;
    if (this.awake && this.light <= 0 && d < 1700) {
      this.light = 2.6;
      g.vfx.beam(A.set(LAIR.x, g.world.hf.at(LAIR.x, LAIR.z), LAIR.z), '#9fe4ff', 3.2, 130, 3.4);
    }
    if (this.awake && d < 130 && rnd.chance(dt * 14)) g.vfx.mote(LAIR.x + rnd.range(-16, 16), g.world.hf.at(LAIR.x, LAIR.z) + rnd.range(0, 5), LAIR.z + rnd.range(-16, 16), '#d4f4ff', rnd.range(0.1, 0.26), 2, 0.9);
    this.beat -= dt;
    if (this.beat > 0) return;
    this.beat = 1;
    this.turn();
    this.tell();
    this.wait--;
    if (this.wait <= 0 && this.due.length && g.player.alive && !g.enemies.threat(g.player.pos, 24)) this.settle(this.due.shift()!);
  }
  /** Monday. In the shared world the realm says so. */
  private turn() {
    const { week } = this.g.state.s;
    if (week.n === this.n) return;
    // Alone there is nobody to be better than. The bouts themselves count.
    if (week.n && !this.g.realm.on && week.bouts > 2) this.due.push({ k: 'ring', w: week.n, n: week.bouts, rank: week.bouts >= 9 ? 1 : week.bouts >= 6 ? 3 : 10 });
    [week.n, week.bouts, week.blows] = [this.n, 0, 0];
    this.sum = 0;
    if (this.e && !this.g.realm.on) {
      this.g.enemies.drop(this.e);
      this.e = null;
    }
  }
  /** Once a second the blows are added to those of everybody else. */
  private tell() {
    const { g } = this;
    if (this.sum <= 0) return;
    if (g.realm.on) {
      if (!g.realm.live) return;
      const n = Math.min(MOST, this.sum);
      g.realm.send({ t: 'week', k: 'blows', w: this.n, n: Math.round(n * 10) / 10 });
      if (this.doc) this.doc.mine += n;
      this.sum = 0;
      return;
    }
    const was = this.hp;
    g.state.s.week.blows += this.sum;
    this.sum = 0;
    if (this.e) this.e.hp = Math.max(1, this.hp);
    if (was > 0 && this.hp <= 0) this.fall([{ k: 'titan', w: this.n, share: 1 }]);
  }
  private fall(due: Owed[]) {
    this.due.push(...due.filter((q) => !this.due.some((o) => o.k === q.k && o.w === q.w)));
    this.wait = 3;
    const { e, g } = this;
    if (!e || e.dead) return;
    e.end([...e.by, ...(g.realm.on ? [] : [0])]);
    g.shake = Math.max(g.shake, 1);
    for (let i = 0; i < 6; i++) g.later(i * 0.25, () => g.vfx.burst(A.copy(e.pos).setY(e.pos.y + 2 + i), i % 2 ? '#ffffff' : '#9fe4ff', { n: 40, speed: 9, up: 5, size: 0.4, life: 1.5, spread: 3 }));
  }

  /** The realm has counted. */
  told(m: { hp: number; max: number; souls: number }) {
    const { doc, e } = this;
    if (doc) [doc.hp, doc.max, doc.souls] = [m.hp, m.max, m.souls];
    if (e) [e.maxHp, e.hp] = [m.max, Math.max(1, m.hp - this.sum)];
  }
  /** How the week stands, in full: on coming in, after a bout, and when it is over with the colossus. */
  hear() {
    const { doc } = this;
    if (!doc) return;
    if (doc.felled) this.fall(doc.owed);
    else for (const q of doc.owed) if (!this.due.some((o) => o.k === q.k && o.w === q.w)) this.due.push(q);
  }
  /** Hands over what is due, once and never again, and tells the realm that it has arrived. */
  private settle(q: Owed) {
    const { g } = this, { state } = g, { week } = state.s, key = `${q.k}${q.w}`;
    if (!week.got.includes(key)) {
      week.got = [...week.got, key].slice(-8);
      const give = (pay: Cost) => Object.entries(pay).forEach(([id, n]) => state.add(id, n, id === 'stone'));
      const words = (pay: Cost) => Object.entries(pay).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(', ');
      if (q.k === 'titan') {
        const pay = colossusPay(state.level, q.share ?? 0);
        give(pay);
        bus.emit('banner', 'The ice closes over it', `Your share: ${words(pay)}`, 'gold');
        state.honour('colossus');
        state.win('scale');
      } else {
        const [, title, pay] = prizeOf(q.rank ?? 99) ?? [];
        if (pay) {
          give(pay);
          bus.emit('banner', q.rank === 1 ? titleOf('swordsaint')!.name : 'The ring remembers you', `${q.n} bouts last week${g.realm.on ? `, place ${q.rank}` : ''}. ${words(pay)}`, 'gold');
          if (title) state.honour(title);
          if (title === 'swordsaint') state.honour('ninth');
        }
      }
      g.audio.play('realm');
      this.wait = 6;
      state.save();
    }
    g.realm.send({ t: 'week', k: 'got', what: q.k, w: q.w });
    if (this.doc) this.doc.owed = this.doc.owed.filter((o) => o.k !== q.k || o.w !== q.w);
  }
}
