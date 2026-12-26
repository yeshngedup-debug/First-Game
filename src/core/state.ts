import { atkFor, BUILDINGS, HIGH_BOSSES, hpFor, ITEMS, LEGACY, MAX_BUILDING, MAX_LEVEL, PARTNERS, qiNeed, raiseCost, REALMS, spiritFor, STAGES, WONDERS, type Cost } from '../data/content';
import { heroOf, KINSHIP } from '../data/heroes';
import { isWeapon, weaponOf } from '../data/weapons';
import { taskValid, type Task } from '../data/tasks';
import { AFTER, PATHS, relearn, type Way } from '../data/paths';
import { eggs, GROWN, petName, petOf, type Pet } from '../data/pets';
import { TALES } from '../data/tales';
import { BLESSING, blessings } from '../data/tower';
import { isGarb, tidy } from '../data/dress';
import { pieceOf, putValid, type Put } from '../data/home';
import { isGift, LIVES } from '../data/lives';
import { titleOf } from '../data/week';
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
  /** Chapters of their story that are over, the step of the one that has begun (from 1), and how much of it is done. */
  tale: number;
  step: number;
  prog: number;
}
export const newBond = (): Bond => ({ met: false, aff: 0, bonded: false, request: 0, talkAt: 0, tale: 0, step: 0, prog: 0 });
/** Goes up when the land itself changes, so that what a save says about places can be brought up to date. */
export const WORLD = 2;
/** Where each step of the story went when the outer lands brought steps of their own. */
const MOVED = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20, 22, 23];
/** Goes up when steps are put into the story. */
export const TALE = 3;
/** The second time from this step on all moved up by one. */
const GUESTS = 24;
/** The third time steps came in between that lead to the board, the beasts, the pagoda and the rest. Whoever was at the end begins the second chapter. */
const LATER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 21, 22, 23, 24, 25, 29, 30, 31, 32, 33];
/** The step a saved story has reached, as the steps are counted now. */
function stepOf(quest: number, tale: number, old: boolean) {
  let n = old ? (MOVED[quest] ?? MOVED[MOVED.length - 1]) : quest;
  if ((old || tale < 2) && n >= GUESTS) n++;
  return old || tale < 3 ? (LATER[n] ?? Math.max(n, LATER[LATER.length - 1])) : n;
}
/** Where every path begins, in Jade Hollow. */
const BEGIN: Save['pos'] = [47.9, 47, 383.6];
/** Deeds that have to be done again in every life. */
const EACH_LIFE = ['tomb', 'drum', 'summit'];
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
  /** How often goods have left the bag for somebody else's. A copy that knows of fewer would bring them back a second time. */
  deals: number;
  /** Weapons that have been forged or came along from the start, and the one that is carried. */
  arms: string[];
  arm: string;
  /** The jobs of the day, the day they are for, and how many days have been done in full. */
  board: { day: number; tasks: Task[]; days: number; seen: boolean };
  /** The highest floor of the Frozen Pagoda that has been cleared. */
  tower: number;
  /** Which of its two ways each art has been taught, 1 or 2. */
  ways: Record<string, number>;
  /** An errand that is followed instead of the story: `task:0`, `tale:shen`. */
  follow: string;
  /** Spirit beasts that have hatched, by kind, and the one that walks along. */
  beasts: Record<string, Pet>;
  beast: string;
  /** The floor of the pagoda that was being climbed when the page was closed. 0 for none. */
  climb: number;
  /** Titles that have been earned, and the one that is worn under the name. */
  titles: string[];
  title: string;
  /** Dyes and finery that have been bought or won, and what everybody wears of it: `me`, companions and beasts by their names. */
  wear: string[];
  dress: Record<string, string>;
  /** The cave: whether there is one, what stands in it and where, the days of the last tea and the last harvest, and the second of play until which the censer smokes. */
  home: { own: boolean; put: Record<string, Put>; tea: number; herbs: number; smoke: number };
  /** How many lives lie behind this one, and the gifts that came along from them. */
  life: number;
  gifts: string[];
  /** The week the numbers are for, bouts won in it, blows struck at its colossus, and what has been paid out lately, as in `ring2904`. */
  week: { n: number; bouts: number; blows: number; got: string[] };
}

const fresh = (): Save => ({
  v: 1, world: WORLD, tale: TALE, t: Date.now(), play: 0, female: false, look: 0, realm: 0, stage: 0, qi: 0, hp: hpFor(0), sword: 0,
  items: { stone: 10, healPill: 2 }, pos: [...BEGIN], day: 0.35,
  sect: { founded: false, name: '', lv: {}, broken: {}, disciples: 0, jobs: { gather: 0, mine: 0, train: 0, guard: 0 }, renown: 0, frac: {}, at: null },
  bonds: {}, companion: null, quest: 0, prog: 0, shrines: ['village'], chests: [], bosses: {}, found: [], deeds: [], invasions: 0, nextInvasion: 330, fate: 0, deals: 0, arms: ['sword1'], arm: 'sword1',
  board: { day: 0, tasks: [], days: 0, seen: true }, tower: 0, ways: {}, follow: '', beasts: {}, beast: '',
  climb: 0, titles: [], title: '', wear: [], dress: {}, home: { own: false, put: {}, tea: 0, herbs: 0, smoke: 0 }, life: 0, gifts: [], week: { n: 0, bouts: 0, blows: 0, got: [] },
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
  const board = obj(d.board);
  const beasts: Save['beasts'] = {};
  for (const [k, v] of Object.entries(obj(d.beasts)).slice(0, 4)) {
    const def = petOf(k), b = obj(v);
    if (def) beasts[k] = { name: petName(b.name, def.name), grown: num(b.grown, 0, 0, GROWN), full: num(b.full, 0) };
  }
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
    if (Object.keys(b).length) bonds[id] = { met: !!b.met, aff: num(b.aff, 0, 0, 100), bonded: !!b.bonded, request: whole(b.request, 0, 0, 2) as Bond['request'], talkAt: num(b.talkAt, 0), tale: whole(b.tale, 0, 0, TALES[id].length), step: whole(b.step, 0, 0, 9), prog: whole(b.prog, 0) };
  }
  const hp = hpFor(realm * 4 + stage);
  const strings = (v: unknown) => [...new Set(list(v).filter((q): q is string => typeof q === 'string'))];
  const old = d.world !== WORLD;
  const quest = stepOf(whole(d.quest, 0), whole(d.tale, 1), old);
  const home = obj(d.home), week = obj(d.week);
  const gifts = strings(d.gifts).filter(isGift).slice(0, LIVES);
  const titles = strings(d.titles).filter((t) => titleOf(t));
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
    hp: num(d.hp, hp, 0, hp * 1.5),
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
    deals: whole(d.deals, 0),
    arms,
    arm: isWeapon(d.arm) && arms.includes(d.arm) ? d.arm : own,
    board: { day: whole(board.day, 0), tasks: list(board.tasks).filter(taskValid).slice(0, 3).map((t) => ({ kind: t.kind, id: t.id, n: t.n, got: clamp(t.got, 0, t.n), done: !!t.done, ...(t.to ? { to: t.to } : {}) })), days: whole(board.days, 0), seen: !!board.seen },
    tower: whole(d.tower, 0, 0, 999),
    ways: Object.fromEntries(Object.entries(obj(d.ways)).filter(([k, v]) => Object.hasOwn(PATHS, k) && (v === 1 || v === 2))) as Record<string, number>,
    follow: typeof d.follow === 'string' ? d.follow.slice(0, 20) : '',
    beasts,
    beast: typeof d.beast === 'string' && Object.hasOwn(beasts, d.beast) ? d.beast : '',
    climb: whole(d.climb, 0, 0, 999),
    titles,
    title: typeof d.title === 'string' && titles.includes(d.title) ? d.title : '',
    wear: strings(d.wear).filter(isGarb),
    dress: Object.fromEntries(Object.entries(obj(d.dress)).filter(([k]) => k === 'me' || PARTNERS.some((p) => p.id === k) || petOf(k)).map(([k, v]) => [k, tidy(v, !!petOf(k))]).filter(([, v]) => v)),
    home: {
      own: !!home.own,
      put: Object.fromEntries(Object.entries(obj(home.put)).filter(([k, v]) => pieceOf(k) && putValid(v))) as Record<string, Put>,
      tea: whole(home.tea, 0), herbs: whole(home.herbs, 0), smoke: num(home.smoke, 0),
    },
    // A life is counted by the gift that came out of it.
    life: gifts.length,
    gifts,
    week: { n: whole(week.n, 0), bouts: whole(week.bouts, 0, 0, 999), blows: num(week.blows, 0), got: strings(week.got).slice(-8) },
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
  /** Whether somebody has told their whole story, and given what they had kept. */
  kept(id: string) {
    return (this.s.bonds[id]?.tale ?? 0) >= TALES[id].length;
  }
  /** What an art has been taught, if anything. */
  way(id: string): Way | null {
    const n = this.s.ways[id];
    return n ? PATHS[id][n - 1] : null;
  }
  /** Teaches an art one of its two ways. The first time costs nothing. */
  teach(art: { id: string; level: number }, n: number) {
    const { ways } = this.s;
    if (!PATHS[art.id] || (n !== 1 && n !== 2) || this.level < art.level + AFTER || ways[art.id] === n) return false;
    if (ways[art.id] && !this.pay({ stone: relearn(art.level) })) return false;
    ways[art.id] = n;
    return true;
  }
  /** Spirit eggs that have come and not been warmed yet. */
  get eggs() {
    return Math.max(0, eggs(this.s.realm) - Object.keys(this.s.beasts).length);
  }
  /** What the bells of the Frozen Pagoda have left in the bones: attack and health together. */
  get bells() {
    return 1 + BLESSING * blessings(this.s.tower);
  }
  /** What came along from an earlier life. */
  gift(id: string) {
    return this.s.gifts.includes(id);
  }
  /** What the three at the last gate have taught: attack and health together, for good. */
  get legacy() {
    return 1 + LEGACY * HIGH_BOSSES.filter((b) => b.id in this.s.bosses).length;
  }
  /** Whether everything has been done in this life that can be, and there is a gift left to take along. */
  get mayReturn() {
    return this.s.realm >= REALMS.length - 1 && this.s.deeds.includes('up:seat') && this.s.gifts.length < LIVES;
  }
  /** Lets go of it all, and begins again. What has been made, bought, tamed and befriended stays. */
  reborn(gift: string) {
    const { s } = this;
    if (!this.mayReturn || !isGift(gift) || s.gifts.includes(gift)) return false;
    s.gifts.push(gift);
    s.life = s.gifts.length;
    Object.assign(s, { realm: 0, stage: 0, qi: 0, sword: 0, quest: 0, prog: 0, follow: '', ways: {}, chests: [], invasions: 0, nextInvasion: 330 });
    s.bosses = Object.fromEntries(Object.entries(s.bosses).filter(([id]) => HIGH_BOSSES.some((b) => b.id === id)));
    s.deeds = s.deeds.filter((d) => !EACH_LIFE.includes(d));
    s.pos = [...BEGIN];
    s.hp = this.maxHp;
    this.honour('reborn');
    return true;
  }
  /** A title that has been earned. The first one is worn at once. */
  honour(id: string) {
    const { s } = this, t = titleOf(id);
    if (!t || s.titles.includes(id)) return false;
    s.titles.push(id);
    s.title ||= id;
    bus.emit('title', t);
    return true;
  }
  /** Something to wear that was won, not bought. */
  win(id: string) {
    if (!isGarb(id) || this.s.wear.includes(id)) return false;
    this.s.wear.push(id);
    bus.emit('garb', id);
    return true;
  }
  /** Whether one of the holy beasts has given its blessing. */
  blessed(id: string) {
    return id === 'qilin' ? this.s.deeds.includes('qilin') : id in this.s.bosses;
  }
  get maxHp() {
    return Math.round(hpFor(this.level) * (this.boon('shen') ? 1.15 : 1) * (this.kept('shen') ? 1.04 : 1) * this.bells * this.legacy * (this.gift('bones') ? 1.12 : 1) * (this.blessed('blacktortoise') ? 1.15 : 1) * (this.hero.id === 'tiger' ? 1.12 : 1));
  }
  get atk() {
    return atkFor(this.level) * (1 + this.s.sword * 0.09) * (this.boon('yan') ? 1.15 : 1) * (this.kept('yan') ? 1.04 : 1) * this.bells * this.legacy * (this.gift('hands') ? 1.1 : 1) * (this.blessed('whitetiger') ? 1.12 : 1) * this.weapon.atk * (this.kin ? KINSHIP : 1) * (this.hero.id === 'night' && this.s.hp < this.maxHp * 0.4 ? 1.3 : 1);
  }
  get crit() {
    return 0.08 + (this.boon('lin') ? 0.12 : 0) + (this.kept('lin') ? 0.02 : 0) + (this.blessed('whitetiger') ? 0.05 : 0) + this.weapon.crit + (this.hero.id === 'sister' ? 0.1 : 0) + (this.gift('edge') ? 0.07 : 0);
  }
  get maxSpirit() {
    return spiritFor(this.level) + (this.kept('bai') ? 12 : 0) + (this.gift('river') ? 25 : 0);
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
    if (this.gift('eyes')) n *= 1.2;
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
