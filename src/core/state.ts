import { atkFor, BUILDINGS, hpFor, ITEMS, MAX_BUILDING, MAX_LEVEL, PARTNERS, qiNeed, raiseCost, REALMS, spiritFor, STAGES, WONDERS, type Cost } from '../data/content';
import { heroOf, KINSHIP } from '../data/heroes';
import { isWeapon, weaponOf } from '../data/weapons';
import { clamp } from './math';
import { HALF, SECT, type Ground } from '../world/layout';

const ground = (v: unknown): Ground | null => {
  const q = v as Ground | null;
  return q && typeof q === 'object' && [q.x, q.z, q.h].every((n) => typeof n === 'number' && Math.abs(n) < HALF) ? { x: q.x, z: q.z, h: q.h } : null;
};

export interface Bond {
  met: boolean;
  aff: number;
  bonded: boolean;
  request: 0 | 1 | 2;
  /** Playtime second when talking raises affinity again. */
  talkAt: number;
}
/** Goes up when the land itself changes, so that what a save says about places can be brought up to date. */
export const WORLD = 2;
/** Where each step of the story went when the outer lands brought steps of their own. */
const MOVED = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20, 22, 23];
/** Goes up when a step is put into the story, and from which step on the others then moved up by one. */
export const TALE = 2;
const GUESTS = 24;
export interface Save {
  v: 1;
  world: number;
  tale: number;
  t: number;
  play: number;
  female: boolean;
  /** Which of the four brothers or sisters it is, in the order of HEROES. */
  look: number;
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
    /** Where it stands. Null for a sect that has not found a place. */
    at: Ground | null;
  };
  bonds: Record<string, Bond>;
  companion: string | null;
  quest: number;
  prog: number;
  shrines: string[];
  chests: number[];
  bosses: Record<string, number>;
  /** Wonders seen, and things done once that are remembered. */
  found: string[];
  deeds: string[];
  invasions: number;
  nextInvasion: number;
  /** How often the realm itself has changed this journey, after a fall by another player's hand or a hunt. A copy that knows of fewer is out of date. */
  fate: number;
  /** Weapons that have been forged or came along from the start, and the one that is carried. */
  arms: string[];
  arm: string;
}

const fresh = (): Save => ({
  v: 1, world: WORLD, tale: TALE, t: Date.now(), play: 0, female: false, look: 0, realm: 0, stage: 0, qi: 0, hp: hpFor(0), sword: 0,
  items: { stone: 10, healPill: 2 }, pos: [47.9, 47, 383.6], day: 0.35,
  sect: { founded: false, name: '', lv: {}, broken: {}, disciples: 0, jobs: { gather: 0, mine: 0, train: 0, guard: 0 }, renown: 0, frac: {}, at: null },
  bonds: {}, companion: null, quest: 0, prog: 0, shrines: ['village'], chests: [], bosses: {}, found: [], deeds: [], invasions: 0, nextInvasion: 330, fate: 0, arms: ['sword1'], arm: 'sword1',
});

const num = (v: unknown, or: number, lo = 0, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or);
const whole = (v: unknown, or: number, lo = 0, hi = Infinity) => Math.floor(num(v, or, lo, hi));
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
const nums = (v: unknown, keep: (id: string) => boolean = () => true, hi = Infinity) =>
  Object.fromEntries(Object.entries(obj(v)).filter(([k, n]) => keep(k) && typeof n === 'number' && Number.isFinite(n) && n >= 0).map(([k, n]) => [k, Math.min(n as number, hi)]));

/** Rebuild a save field by field, so one damaged value costs that value and not the whole run. */
export function mend(raw: unknown): Save {
  const d = obj(raw);
  const f = fresh();
  const sect = obj(d.sect);
  const isB = (id: string) => BUILDINGS.some((b) => b.id === id);
  const realm = whole(d.realm, 0, 0, REALMS.length - 1);
  const stage = whole(d.stage, 0, 0, STAGES.length - 1);
  const p = list(d.pos);
  const pos = p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (p as Save['pos']) : f.pos;
  const shrines = list(d.shrines).filter((q): q is string => typeof q === 'string');
  const name = typeof sect.name === 'string' ? sect.name.slice(0, 40) : '';
  const bonds: Save['bonds'] = {};
  for (const { id } of PARTNERS) {
    const b = obj(obj(d.bonds)[id]);
    if (Object.keys(b).length) bonds[id] = { met: !!b.met, aff: num(b.aff, 0, 0, 100), bonded: !!b.bonded, request: whole(b.request, 0, 0, 2) as Bond['request'], talkAt: num(b.talkAt, 0) };
  }
  const hp = hpFor(realm * 4 + stage);
  const strings = (v: unknown) => [...new Set(list(v).filter((q): q is string => typeof q === 'string'))];
  const old = d.world !== WORLD;
  const step = old ? (MOVED[whole(d.quest, 0)] ?? MOVED[MOVED.length - 1]) : whole(d.quest, 0);
  const quest = d.tale !== TALE && step >= GUESTS ? step + 1 : step;
  const [female, look] = [!!d.female, whole(d.look, 0, 0, 3)];
  // Everybody has the weapon they grew up with. Whoever walked the path before there was a choice keeps the old sword as well.
  const own = `${heroOf(female, look).arm}1`;
  const arms = [...new Set([own, ...(Array.isArray(d.arms) ? strings(d.arms) : ['sword1']).filter(isWeapon)])];
  return {
    v: 1,
    world: WORLD,
    tale: TALE,
    t: num(d.t, Date.now()),
    play: num(d.play, 0),
    female,
    look,
    realm,
    stage,
    qi: num(d.qi, 0, 0, qiNeed(realm * 4 + stage)),
    // A partner's gift and a guardian's can carry health over the usual limit.
    hp: num(d.hp, hp, 0, hp * 1.35),
    sword: whole(d.sword, 0, 0, MAX_BUILDING * 4),
    items: d.items && typeof d.items === 'object' ? nums(d.items, (k) => k in ITEMS) : f.items,
    pos: [pos[0], pos[1], pos[2]],
    day: num(d.day, f.day, 0, 1),
    sect: {
      founded: !!sect.founded,
      name: sect.founded && !name.trim() ? 'Azure Cloud Sect' : name,
      lv: nums(sect.lv, isB, MAX_BUILDING),
      broken: Object.fromEntries(Object.entries(obj(sect.broken)).filter(([k, v]) => isB(k) && v === true)) as Record<string, boolean>,
      disciples: whole(sect.disciples, 0, 0, 99),
      jobs: { ...f.sect.jobs, ...nums(sect.jobs, (k) => k in f.sect.jobs) },
      renown: num(sect.renown, 0),
      frac: nums(sect.frac),
      // Every sect used to stand on Cloudrest Terrace.
      at: ground(sect.at) ?? (sect.founded && sect.at !== null ? { x: SECT.x, z: SECT.z, h: SECT.h } : null),
    },
    bonds,
    companion: typeof d.companion === 'string' && bonds[d.companion] ? d.companion : null,
    quest,
    prog: num(d.prog, 0),
    shrines: shrines.length ? shrines : f.shrines,
    // The chests of the smaller world stood elsewhere, so in the new one all are full again.
    chests: old ? [] : list(d.chests).filter((q): q is number => typeof q === 'number'),
    bosses: nums(d.bosses),
    found: strings(d.found).filter((id) => WONDERS.some((w) => w.id === id)),
    deeds: strings(d.deeds),
    invasions: whole(d.invasions, 0),
    nextInvasion: num(d.nextInvasion, f.nextInvasion),
    fate: whole(d.fate, 0),
    arms,
    arm: isWeapon(d.arm) && arms.includes(d.arm) ? d.arm : own,
  };
}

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
  /** Settings used to live inside the journey. They are read once more, then kept apart. */
  oldOpts: Record<string, number> | undefined;
  /** Set while wiping, so the page-hide autosave cannot bring the old run back. */
  private locked = false;
  /** A journey from the days when everybody had a world of their own. It can be brought along into the shared one. */
  old: Save | null = null;
  /** In the shared world the realm keeps the journey, not this browser. */
  keep: ((s: Save) => void) | null = null;

  /** `alone`: go on with the journey kept in this browser. */
  load(alone: boolean) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Save | null;
      if (d?.v !== 1) return;
      this.oldOpts = (d as unknown as { opts?: Record<string, number> }).opts;
      if (!alone) {
        this.old = mend(d);
        return;
      }
      this.s = mend(d);
      this.hadSave = true;
    } catch (e) {
      console.warn('Save could not be read; starting fresh.', e);
    }
  }
  /** Goes on with a journey the realm has kept, or begins one. */
  adopt(save: Save | null, female: boolean, look: number) {
    this.s = save ? mend(save) : fresh();
    this.hadSave = !!save;
    if (save) this.s.female = female;
    else this.become(female, look);
  }
  /** Somebody else walks this path from here on. They bring the weapon they know. */
  become(female: boolean, look: number) {
    const { s } = this;
    [s.female, s.look] = [female, look];
    const own = `${this.hero.arm}1`;
    // Nothing has been earned yet: only what they grew up with is theirs.
    if (!s.play) s.arms = [own];
    else if (!s.arms.includes(own)) s.arms.push(own);
    s.arm = s.arms.filter((id) => weaponOf(id).arm === this.hero.arm).sort().pop()!;
    s.hp = Math.min(s.hp, this.maxHp);
  }
  get hero() {
    return heroOf(this.s.female, this.s.look);
  }
  get weapon() {
    return weaponOf(this.s.arm);
  }
  /** Whether it is the kind of weapon this one grew up with. */
  get kin() {
    return this.hero.arm === this.weapon.arm;
  }
  /** The colour of its light. */
  get hue() {
    return this.weapon.hue || REALMS[this.s.realm].color;
  }
  /** Nothing more is written down from here on. */
  lock() {
    this.locked = true;
  }
  save() {
    if (this.locked) return;
    this.s.t = Date.now();
    if (this.keep) return this.keep(this.s);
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
  /** Whether one of the holy beasts has given its blessing. */
  blessed(id: string) {
    return id === 'qilin' ? this.s.deeds.includes('qilin') : id in this.s.bosses;
  }
  get maxHp() {
    return Math.round(hpFor(this.level) * (this.boon('shen') ? 1.15 : 1) * (this.blessed('blacktortoise') ? 1.15 : 1) * (this.hero.id === 'tiger' ? 1.12 : 1));
  }
  get atk() {
    return atkFor(this.level) * (1 + this.s.sword * 0.09) * (this.boon('yan') ? 1.15 : 1) * (this.blessed('whitetiger') ? 1.12 : 1) * this.weapon.atk * (this.kin ? KINSHIP : 1) * (this.hero.id === 'night' && this.s.hp < this.maxHp * 0.4 ? 1.3 : 1);
  }
  get crit() {
    return 0.08 + (this.boon('lin') ? 0.12 : 0) + (this.blessed('whitetiger') ? 0.05 : 0) + this.weapon.crit + (this.hero.id === 'sister' ? 0.1 : 0);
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
    if (this.blessed('qilin')) n *= 1.1;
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
    return raiseCost(id, this.s.sect.lv[id] ?? 0, this.s.sect.broken[id]);
  }
  hurtRatio() {
    return clamp(this.s.hp / this.maxHp);
  }
}
