import { atkFor, BUILDINGS, hpFor, ITEMS, MAX_LEVEL, qiNeed, REALMS, spiritFor, STAGES, type Cost } from '../data/content';
import { clamp } from './math';

export interface Bond {
  met: boolean;
  aff: number;
  bonded: boolean;
  request: 0 | 1 | 2;
  /** Playtime second when talking raises affinity again. */
  talkAt: number;
}
export interface Save {
  v: 1;
  t: number;
  play: number;
  female: boolean;
  realm: number;
  stage: number;
  qi: number;
  hp: number;
  sword: number;
  items: Record<string, number>;
  pos: [number, number, number];
  day: number;
  sect: {
    founded: boolean;
    name: string;
    lv: Record<string, number>;
    broken: Record<string, boolean>;
    disciples: number;
    jobs: Record<string, number>;
    renown: number;
    frac: Record<string, number>;
  };
  bonds: Record<string, Bond>;
  companion: string | null;
  quest: number;
  prog: number;
  shrines: string[];
  chests: number[];
  bosses: Record<string, number>;
  invasions: number;
  nextInvasion: number;
  opts: { quality: number; music: number; sound: number; sens: number };
}

const fresh = (): Save => ({
  v: 1, t: Date.now(), play: 0, female: false, realm: 0, stage: 0, qi: 0, hp: hpFor(0), sword: 0,
  items: { stone: 10, healPill: 2 }, pos: [52, 47, 392], day: 0.3,
  sect: { founded: false, name: '', lv: {}, broken: {}, disciples: 0, jobs: { gather: 0, mine: 0, train: 0, guard: 0 }, renown: 0, frac: {} },
  bonds: {}, companion: null, quest: 0, prog: 0, shrines: ['village'], chests: [], bosses: {}, invasions: 0, nextInvasion: 330,
  opts: { quality: -1, music: 0.7, sound: 0.9, sens: 1 },
});

type Handler = (...a: any[]) => void;
class Bus {
  private m = new Map<string, Handler[]>();
  on(e: string, f: Handler) {
    this.m.set(e, [...(this.m.get(e) ?? []), f]);
  }
  emit(e: string, ...a: unknown[]) {
    for (const f of this.m.get(e) ?? []) f(...a);
  }
}
/** Gameplay events: toast, item, stage, realm, kill, gather, sect, bond, invasion, quest. */
export const bus = new Bus();

const KEY = 'ninefold-sky-save';

export class State {
  s: Save = fresh();
  hadSave = false;
  /** Set while wiping, so the page-hide autosave cannot bring the old run back. */
  private locked = false;

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Save;
      if (d.v !== 1) return;
      const f = fresh();
      this.s = { ...f, ...d, sect: { ...f.sect, ...d.sect }, opts: { ...f.opts, ...d.opts } };
      this.hadSave = true;
    } catch (e) {
      console.warn('Save could not be read; starting fresh.', e);
    }
  }
  save() {
    if (this.locked) return;
    this.s.t = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch (e) {
      console.warn('Save failed', e);
    }
  }
  wipe() {
    this.locked = true;
    localStorage.removeItem(KEY);
  }

  get level() {
    return this.s.realm * 4 + this.s.stage;
  }
  get need() {
    return qiNeed(this.level);
  }
  get realmName() {
    return `${REALMS[this.s.realm].name}, ${STAGES[this.s.stage]}`;
  }
  /** A partner's gift applies while travelling together, and for good once bonded. */
  boon(id: string) {
    return this.s.companion === id || !!this.s.bonds[id]?.bonded;
  }
  get maxHp() {
    return Math.round(hpFor(this.level) * (this.boon('shen') ? 1.15 : 1));
  }
  get atk() {
    return atkFor(this.level) * (1 + this.s.sword * 0.09) * (this.boon('yan') ? 1.15 : 1);
  }
  get crit() {
    return 0.08 + (this.boon('lin') ? 0.12 : 0);
  }
  get maxSpirit() {
    return spiritFor(this.level);
  }
  get atPeak() {
    return this.s.stage === 3 && this.s.qi >= this.need;
  }
  get maxed() {
    return this.level >= MAX_LEVEL;
  }

  count(id: string) {
    return this.s.items[id] ?? 0;
  }
  add(id: string, n: number, quiet = false) {
    if (!n) return;
    this.s.items[id] = this.count(id) + n;
    if (!quiet) bus.emit('item', id, n);
  }
  has(c: Cost) {
    return Object.entries(c).every(([k, v]) => this.count(k) >= v);
  }
  pay(c: Cost) {
    if (!this.has(c)) return false;
    for (const [k, v] of Object.entries(c)) this.s.items[k] -= v;
    return true;
  }
  missing(c: Cost) {
    return Object.entries(c)
      .filter(([k, v]) => this.count(k) < v)
      .map(([k, v]) => `${v - this.count(k)} ${ITEMS[k].name}`)
      .join(', ');
  }

  gainQi(n: number) {
    const s = this.s;
    s.qi += n;
    while (s.stage < 3 && s.qi >= this.need) {
      s.qi -= this.need;
      const ratio = s.hp / this.maxHp;
      s.stage++;
      s.hp = Math.min(this.maxHp, Math.max(ratio + 0.4, 0.6) * this.maxHp);
      bus.emit('stage');
    }
    if (s.qi >= this.need) {
      if (s.qi - n < this.need && s.stage === 3) bus.emit('peak');
      s.qi = this.need;
    }
  }

  lv(id: string) {
    return this.s.sect.broken[id] ? 0 : (this.s.sect.lv[id] ?? 0);
  }
  buildCost(id: string): Cost {
    const b = BUILDINGS.find((q) => q.id === id)!;
    const lv = this.s.sect.lv[id] ?? 0;
    if (this.s.sect.broken[id]) return { stone: Math.round(b.cost.stone * 0.4 * Math.max(1, lv)) };
    const k = [1, 3.2, 8][lv] ?? 1;
    return Object.fromEntries(Object.entries(b.cost).map(([i, n]) => [i, Math.round(n * k)]));
  }
  hurtRatio() {
    return clamp(this.s.hp / this.maxHp);
  }
}
