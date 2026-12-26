// What begins anew every Monday: the bouts in the Ring of Nine Swords, and what lies awake under the Aurora Ice.
import { colossusOf, COLOSSI, LAIR, MOST, poolOf, prizeOf, SHARE, titleOf, weekOf } from '../src/data/week.ts';

/** Seconds that a bout takes at the very least. */
const BOUT = 6;
/** Metres round the lair from which somebody can strike at what lies there. */
const REACH = 160;
const DAY = 86_400_000;

export class Week {
  constructor(realm, doc) {
    this.r = realm;
    this.d = doc ?? this.fresh();
    /** When somebody was last heard, so that nobody can say more than one can do. */
    this.last = new Map();
    this.told = '';
  }
  fresh(owed = {}, saint = null) {
    const n = weekOf(this.r.now());
    const souls = [...this.r.souls.values()].filter((s) => this.r.now() - (s.seen ?? 0) < 7 * DAY).length;
    const max = poolOf(souls);
    // `owed`: what is due to somebody until their own computer says that they have it.
    return { id: 1, n, ring: {}, hp: max, max, by: {}, felled: false, owed, saint };
  }
  keep() {
    this.r.keep('weeks', this.d);
  }
  get pack() {
    return `w${this.d.n}`;
  }
  /** Whether what lies in the ice can be fought. */
  get awake() {
    return !this.d.felled;
  }
  /** Those who have won most, and of two who are level the one who got there first. */
  ranks() {
    return Object.entries(this.d.ring).map(([id, [n, at]]) => ({ id: Number(id), n, at })).filter((q) => this.r.souls.has(q.id)).sort((a, b) => b.n - a.n || a.at - b.at);
  }
  /** The first ten, as they are shown to somebody who asks. */
  rows() {
    return this.ranks().slice(0, 10).map(({ id, n }) => ({ id, n }));
  }
  tell(id) {
    const { d } = this;
    return { n: d.n, bouts: d.ring[id]?.[0] ?? 0, hp: d.hp, max: d.max, felled: d.felled, mine: Math.round(d.by[id] ?? 0), souls: Object.keys(d.by).length, owed: d.owed[id] ?? [], saint: d.saint };
  }
  owe(id, what) {
    (this.d.owed[id] ??= []).push(what);
  }
  /** Once a second. */
  second() {
    const { r, d } = this;
    if (weekOf(r.now()) > d.n) this.turn();
    const s = `${d.n} ${Math.round(this.d.hp)} ${d.felled}`;
    if (s === this.told) return;
    this.told = s;
    const near = r.packs.get(this.pack)?.who;
    if (near) for (const id of near) r.to(id, { t: 'titan', hp: Math.round(this.d.hp), max: this.d.max, souls: Object.keys(this.d.by).length });
  }
  /** Monday: the best are named, and it all begins again. */
  turn() {
    const { r, d } = this;
    const all = this.ranks();
    all.forEach(({ id, n }, i) => prizeOf(i + 1) && this.owe(id, { k: 'ring', w: d.n, rank: i + 1, n }));
    const best = all[0] && r.souls.get(all[0].id);
    if (best) r.news(`${best.name} won ${all[0].n} bouts in the Ring of Nine Swords last week and is ${titleOf('swordsaint').name} now`, 'gold', `${best.name}, ${titleOf('swordsaint').name}`);
    r.packs.delete(this.pack);
    for (const s of r.here.values()) s.near.delete(this.pack);
    this.d = this.fresh(d.owed, best ? { name: best.name, n: all[0].n } : null);
    this.keep();
    r.news(`A new week. ${colossusOf(this.d.n).name.split(',')[0]} has woken under the Aurora Ice, and the ring is swept`, 'info');
    this.all();
  }
  all() {
    for (const s of this.r.here.values()) this.r.to(s.id, { t: 'week', w: this.tell(s.id) });
  }
  soon(id, sec) {
    const now = this.r.now(), last = this.last.get(id) ?? -1e12;
    if (now - last < sec * 1000) return true;
    this.last.set(id, now);
    return false;
  }

  hear(seat, m) {
    const { r, d } = this, { id } = seat;
    if (m.k === 'bout') {
      const had = d.ring[id]?.[0] ?? 0;
      // One after another, in order, and none of them in no time at all.
      if (m.w !== d.n || m.n !== had + 1 || this.soon(`b${id}`, BOUT)) return r.to(id, { t: 'week', w: this.tell(id) });
      d.ring[id] = [m.n, r.now()];
      this.keep();
      if (m.n % 9 === 0) r.news(`${seat.soul.name} has won ${m.n} bouts in the Ring of Nine Swords`, 'gold');
      return r.to(id, { t: 'week', w: this.tell(id) });
    }
    if (m.k === 'blows') {
      if (d.felled || m.w !== d.n || !(m.n > 0) || !seat.pose || Math.hypot(seat.pose[0] - LAIR.x, seat.pose[2] - LAIR.z) > REACH || this.soon(`t${id}`, 0.8)) return;
      const n = Math.min(MOST, m.n, d.hp);
      d.hp -= n;
      d.by[id] = (d.by[id] ?? 0) + n;
      this.keep();
      if (d.hp <= 0) this.fall();
      return;
    }
    // What was owed has arrived.
    if (m.k === 'got') {
      const left = (d.owed[id] ?? []).filter((q) => q.k !== m.what || q.w !== m.w);
      if (left.length) d.owed[id] = left;
      else delete d.owed[id];
      this.keep();
    }
  }
  fall() {
    const { r, d } = this;
    d.felled = true;
    const all = Object.entries(d.by).map(([id, n]) => ({ id: Number(id), n })).filter((q) => q.n >= SHARE && r.souls.has(q.id)).sort((a, b) => b.n - a.n);
    for (const { id, n } of all) this.owe(id, { k: 'titan', w: d.n, share: Math.min(1, (n / d.max) * all.length) });
    this.keep();
    const names = all.map((q) => r.souls.get(q.id).name), { name } = COLOSSI[d.n % COLOSSI.length];
    r.news(`${names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} others` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? 'Somebody')} brought down ${name}`, 'gold', name);
    for (const id of new Set(all.map((q) => r.souls.get(q.id).sect))) {
      const q = r.sects.get(id);
      if (!q) continue;
      q.renown += 20;
      r.sectTold(q);
    }
    this.all();
  }
  /** Somebody has ended their life. Their number may go to somebody else. */
  forget(id) {
    for (const l of [this.d.ring, this.d.by, this.d.owed]) delete l[id];
    this.keep();
  }
}
