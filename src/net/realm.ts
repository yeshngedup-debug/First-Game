import * as THREE from 'three';
import { bus, type Save } from '../core/state';
import { fmt } from '../core/math';
import { ITEMS, PENDANT, REALMS, type Cost } from '../data/content';
import type { Land } from '../data/sects';
import type { Fray } from '../data/war';
import type { Game } from '../game';
import type { Weekly } from '../systems/week';
import type { Ground } from '../world/layout';
import { DAY_LENGTH } from '../world/sky';
import { Blood } from './blood';
import { Wars } from './war';
import { Duel } from './duel';
import { Fellows } from './fellow';
import { Herd } from './herd';

/** Goes up together with the same number in server/realm.mjs. */
const PROTO = 5;
const TOKEN = 'ninefold-realm-token';
/** What was played last, by the number of the soul: it counts if the realm could not be told in time. */
const COPY = 'ninefold-soul-';

export type Rank = 'outer' | 'inner' | 'elder' | 'master';
export const RANK_NAMES: Record<Rank, string> = { outer: 'Outer disciple', inner: 'Inner disciple', elder: 'Elder', master: 'Sect Master' };
export interface Card {
  id: number;
  name: string;
  female: boolean;
  look: number;
  /** The weapon they carry, or nothing if it is still the one they grew up with. */
  arm: string;
  /** The spirit beast that walks with them and how grown it is, as in `wolf70`, or nothing. */
  beast?: string;
  /** What they and their beast wear, as one word each. */
  dress?: string;
  coat?: string;
  /** The title under their name, and how many lives lie behind them. */
  title?: string;
  life?: number;
  level: number;
  wins: number;
  sect: { id: number; name: string; rank: Rank } | null;
  dao: { id: number; name: string } | null;
  master: { id: number; name: string } | null;
  away: boolean;
  /** Murders Heaven has not forgiven yet, and all players ever slain. */
  sin: number;
  kills: number;
  /** Hunted by Heaven. Struck first a moment ago, so anybody may strike them. Slain a moment ago, so nobody may. */
  hunted: boolean;
  wild: boolean;
  shield: boolean;
}
export interface Kin {
  id: number;
  name: string;
  level: number;
  female: boolean;
  on: boolean;
  seen: number;
  rank: Rank;
  gave: number;
}
export interface SectDoc {
  id: number;
  name: string;
  at: Ground | null;
  might: number;
  glory: number;
  palace: boolean;
  notice: string;
  renown: number;
  wins: number;
  lv: Record<string, number>;
  broken: Record<string, boolean>;
  disciples: number;
  jobs: Record<string, number>;
  chest: Record<string, number>;
  next: number;
  rank: Rank;
  all: Kin[];
  asks: Kin[];
}
export interface SectRow { id: number; name: string; renown: number; might: number; palace: boolean; notice: string; n: number; halls: number; master: string; asked: boolean }
export interface StallRow { id: number; item: string; n: number; price: number; mine: boolean; who: string }
export interface TopRow { id: number; name: string; level: number; wins: number; tower?: number; bouts?: number; title?: string; life?: number; sect: string; on: boolean }
export interface Top { path: TopRow[]; duel: TopRow[]; tower?: TopRow[]; ring?: TopRow[]; saint?: { name: string; n: number } | null; sects: { name: string; renown: number; might: number; palace: boolean; n: number }[] }
export interface Said { c: 'world' | 'near' | 'team' | 'sect' | 'to' | 'news'; from?: number; name?: string; x: string; to?: number; toName?: string; tone?: string }
export type AskKind = 'team' | 'sect' | 'dao' | 'pupil' | 'master' | 'spar';
export interface Offer { id: number; k: AskKind; from: number; name: string; sect: string; until: number }
export interface RiftNow { id: number; seed: number; lv: number; left: number }
interface Mate { x: number; y: number; z: number; hp: number }
interface In {
  t: 'in';
  token: string;
  me: Card;
  now: number;
  save: Save | null;
  cards: Card[];
  said: Said[];
  sect: SectDoc | null;
  lands: Land[];
  wars: Fray[];
  shut: number[];
  rain: number;
  rift: RiftNow | null;
  pupils: string[];
  fate: number;
  week: Weekly;
}

/** Why the realm would not let somebody in, in words for them. */
export const WHY: Record<string, string> = {
  away: 'The realm cannot be reached. Is its server running?', old: 'This page and the realm are not of the same age. Reload the page. If that does not help, the server of the realm has to be started again.', token: 'The realm does not know you any more. Enter with your name and password.',
  wait: 'Too many wrong passwords. Wait a minute and try again.', name: 'A name has 2 to 18 letters or numbers.', short: 'The password needs at least 6 characters.', taken: 'Somebody already walks under that name.',
  unknown: 'Nobody in the realm bears that name.', word: 'That is not the password of this cultivator.', error: 'The realm stumbled. Try once more.', gone: 'This life has ended.', elsewhere: 'You have entered the realm from another window.',
};
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* no room, or not allowed */ } },
  drop: (k: string) => { try { localStorage.removeItem(k); } catch { /* not allowed */ } },
};

/** The one world everybody shares, as this player's game knows it: who is in it, what they say, and the line to the server. */
export class Realm {
  /** alone: a journey without others, for tests. gate: not yet in. in: among the others. lost: the line broke and is being mended. over: put out of the realm for good. */
  state: 'alone' | 'gate' | 'in' | 'lost' | 'over' = 'gate';
  /** Why the kept key did not open the gate. */
  shut = '';
  me: Card = { id: 0, name: '', female: false, look: 0, arm: '', level: 0, wins: 0, sect: null, dao: null, master: null, away: false, sin: 0, kills: 0, hunted: false, wild: false, shield: false };
  /** Everybody who is in the world just now, except this player. */
  people = new Map<number, Card>();
  fellows: Fellows;
  herd: Herd;
  duel: Duel | null = null;
  blood: Blood;
  wars: Wars;
  sect: SectDoc | null = null;
  /** Every sect there is, and where it stands. */
  lands: Land[] = [];
  team: { lead: number; all: { id: number; name: string; level: number; on: boolean }[] } = { lead: 0, all: [] };
  mates = new Map<number, Mate>();
  dots = new Map<number, [number, number]>();
  pupils: string[] = [];
  offers: Offer[] = [];
  said: Said[] = [];
  deaf = new Set<number>();
  /** Lists the server gives when asked. */
  sects: SectRow[] | null = null;
  stalls: StallRow[] | null = null;
  top: Top | null = null;
  /** The ring and the colossus, as the realm counts them. */
  week: Weekly | null = null;
  /** Where others in the same house find this world, if it runs on this very computer. */
  home: string[] = [];
  /** Goes up with every change that a page of the scroll might show. */
  ver = 0;
  private ws: WebSocket | null = null;
  /** What came in before the world was built. */
  private queue: { t: string }[] | null = [];
  private ahead = 0;
  private rainTo = 0;
  private wait = 0;
  private tries = 0;
  private beat = 0;
  private told = '';
  private still = 0;
  private sent = 0;
  private resting = true;
  private gone = 0;

  constructor(private g: Game) {
    this.fellows = new Fellows(g);
    this.herd = new Herd(g);
    this.blood = new Blood(g);
    this.wars = new Wars(g);
    const q = new URLSearchParams(location.search);
    if (q.has('solo') && (q.has('debug') || import.meta.env.DEV)) this.state = 'alone';
    document.addEventListener('visibilitychange', () => this.rest());
    bus.on('realm', (k: number) => this.send({ t: 'rose', realm: k }));
  }
  /** This journey belongs to the shared world, even while the line is broken. */
  get on() {
    return this.state === 'in' || this.state === 'lost';
  }
  get live() {
    return this.state === 'in';
  }
  get id() {
    return this.me.id;
  }
  /** The time of the server, in thousandths of a second. */
  get now() {
    return Date.now() + this.ahead;
  }
  /** One sun for everybody, 0 to 1. */
  get day() {
    return (this.now / 1000 / DAY_LENGTH) % 1;
  }
  get raining() {
    return this.on && this.now < this.rainTo;
  }
  /** Other players whom the hero's blows can find: the one in a duel, or those one fights in earnest. */
  get foes() {
    return this.duel ? [this.duel.rival.beast] : this.blood.foes;
  }
  get known() {
    return !!store.get(TOKEN);
  }

  // The gate ---------------------------------------------------------------------
  private address() {
    const at = new URL(import.meta.env.VITE_REALM || 'realm', document.baseURI);
    at.protocol = at.protocol.replace(/^http/, 'ws');
    at.search = at.hash = '';
    return at;
  }
  /** Knocks. Gives what the realm answers, or the reason why it stays shut. */
  private knock(first: object) {
    return new Promise<In | string>((done) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.address());
      } catch {
        return done('away');
      }
      this.ws = ws;
      let told = false;
      const end = (v: In | string) => {
        if (told) return;
        told = true;
        clearTimeout(late);
        done(v);
      };
      const late = setTimeout(() => {
        end('away');
        ws.close();
      }, 9000);
      ws.onopen = () => ws.send(JSON.stringify(first));
      ws.onmessage = (e) => {
        if (this.ws !== ws) return;
        const m = JSON.parse(e.data as string);
        if (m.t === 'in') {
          this.enterAs(m);
          end(m);
        } else if (m.t === 'no') {
          if (told) this.put(m.why);
          else end(m.why);
        } else if (this.queue) this.queue.push(m);
        else this.hear(m);
      };
      ws.onclose = () => {
        end('away');
        if (this.ws !== ws) return;
        this.ws = null;
        if (this.state === 'in') this.lose();
      };
    });
  }
  /** With the key kept from last time, if there is one. */
  async wake() {
    if (this.state === 'alone') return;
    const token = store.get(TOKEN);
    if (!token) return;
    const r = await this.knock({ t: 'enter', v: PROTO, token });
    if (typeof r !== 'string') return this.adopt(r);
    this.shut = r;
    if (r === 'token' || r === 'gone') store.drop(TOKEN);
  }
  /** By name and password. `make`: somebody new. Gives the reason if it did not work. */
  async enter(name: string, word: string, make?: { female: boolean; look: number; save?: Save }) {
    this.ws?.close();
    this.ws = null;
    this.state = 'gate';
    this.people.clear();
    this.queue ??= [];
    const r = await this.knock({ t: 'enter', v: PROTO, name, word, ...(make && { make }) });
    if (typeof r === 'string') return WHY[r] ?? WHY.error;
    this.arrived = r;
    return null;
  }
  /** What the realm gave to somebody who came in at the title. */
  arrived: In | null = null;
  private enterAs(m: In) {
    const again = this.state === 'lost';
    store.set(TOKEN, m.token);
    this.state = 'in';
    this.shut = '';
    this.tries = 0;
    this.me = m.me;
    this.ahead = m.now - Date.now();
    this.people = new Map(m.cards.map((c) => [c.id, c]));
    this.said = m.said;
    this.deaf = new Set(m.shut);
    this.rainTo = m.now + m.rain;
    this.pupils = m.pupils;
    this.sect = m.sect;
    this.lands = m.lands;
    this.wars.told(m.wars);
    this.week = m.week;
    this.g.week?.hear();
    this.offers = [];
    this.team = { lead: 0, all: [] };
    this.mates.clear();
    this.told = '';
    this.resting = true;
    this.herd.renew(m.rift);
    this.g.state.keep = (s) => this.keep(s);
    this.ver++;
    this.send({ t: 'away', on: true });
    if (!again) return;
    // Somebody played on elsewhere while this window was cut off, or the realm itself has settled something: theirs is the later story.
    if (m.fate !== this.g.state.s.fate) return this.reload();
    if (m.save && m.save.t > this.sent + 1500 && m.save.t > this.gone) return this.reload();
    // They have traded elsewhere: what is still in this bag has another owner by now.
    if ((m.save?.deals ?? 0) > this.g.state.s.deals) return this.reload();
    this.g.sect.hear(m.sect, '');
    this.g.sect.around();
    this.g.state.save();
    this.rest();
    bus.emit('toast', 'You are back among the others', 'good');
  }
  /** Takes over the journey as the realm keeps it, or as it was last played here if that is later. */
  adopt(m: In) {
    let save: Save | null = m.save;
    try {
      const here = JSON.parse(store.get(COPY + m.me.id) ?? 'null') as Save | null;
      if (here && (here.fate ?? 0) === m.fate && (here.deals ?? 0) >= (save?.deals ?? 0) && (!save || here.t > save.t + 1500)) save = here;
    } catch { /* a damaged copy is no copy */ }
    this.sent = save?.t ?? 0;
    this.g.state.adopt(save, m.me.female, m.me.look);
    this.arrived = null;
  }
  /** Goes on as whoever has just come in at the title. False: there is a journey already, and the page is loaded again to build the world as it has left it. */
  walkIn() {
    this.adopt(this.arrived!);
    this.ready();
    if (!this.g.state.hadSave) return true;
    this.reload();
    return false;
  }
  /** The world stands: now everything that has been heard can be shown. */
  ready() {
    const q = this.queue;
    this.queue = null;
    if (this.on) {
      this.g.sect.hear(this.sect, '');
      this.g.sect.around();
      this.g.week.hear();
    }
    for (const m of q ?? []) this.hear(m);
  }
  /** Forgets who this was. The next one through the gate is somebody else. */
  forget() {
    store.drop(TOKEN);
    this.state = 'gate';
    this.ws?.close();
    this.ws = null;
  }
  /** Straight in again, without the title. */
  reload() {
    this.g.again('here');
  }
  private put(why: string) {
    this.state = 'over';
    this.g.state.lock();
    if (why === 'gone') {
      store.drop(TOKEN);
      store.drop(COPY + this.me.id);
      location.reload();
      return;
    }
    this.g.ui?.over(WHY[why] ?? WHY.error);
  }
  private lose() {
    this.state = 'lost';
    this.gone = Date.now();
    this.wait = 1.5;
    this.herd.alone();
    this.fellows.clear();
    this.people.clear();
    this.offers = [];
    this.dots.clear();
    this.mates.clear();
    this.duel?.stop();
    this.blood.clear();
    this.wars.clear();
    this.ver++;
  }
  private async again() {
    this.wait = Infinity;
    const r = await this.knock({ t: 'enter', v: PROTO, token: store.get(TOKEN) ?? '' });
    if (typeof r !== 'string') return;
    if (r === 'token' || r === 'old') return this.put(r);
    this.tries++;
    this.wait = Math.min(15, 2 + this.tries * 2);
  }

  // Speaking ----------------------------------------------------------------------
  send(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  /** The journey is written down here and in the realm. */
  private keep(s: Save) {
    store.set(COPY + this.me.id, JSON.stringify(s));
    if (!this.live) return;
    this.sent = s.t;
    this.send({ t: 'save', s });
  }
  /** Not looking: in another window, or still at the title. */
  rest() {
    const on = document.hidden || !this.g.started;
    if (on === this.resting) return;
    this.resting = on;
    this.send({ t: 'away', on });
  }
  /** Steps out of the world without leaving the realm. */
  aside() {
    this.told = '';
    this.send({ t: 'p', p: null });
    this.herd.none();
    this.fellows.clear();
    this.blood.clear();
    this.rest();
  }
  /** Goes where nobody else can follow. The realm is told that there is nothing to see. */
  hide() {
    this.told = '';
    this.fellows.clear();
  }
  say(c: Said['c'], x: string, to?: number) {
    this.send({ t: 'say', c, x, to });
  }
  ask(k: AskKind, to: number) {
    this.send({ t: 'ask', k, to });
  }
  answer(o: Offer, yes: boolean) {
    this.offers = this.offers.filter((q) => q !== o);
    this.ver++;
    this.send({ t: 'answer', id: o.id, yes });
  }
  /**
   * Goods leave the bag, and the realm is told what for: it sends them back if nothing comes of it.
   * The lighter bag is written down before the word goes out. Otherwise a second window, opened a moment later, would still find everything in it.
   */
  deal(cost: Cost, m: object) {
    const { state } = this.g;
    if (!this.live || !state.pay(cost)) return false;
    state.s.deals++;
    state.save();
    this.send(m);
    return true;
  }
  give(to: number, item: string, n: number) {
    return !this.held() && this.deal({ [item]: n }, { t: 'give', to, item, n });
  }
  /** Whoever Heaven hunts cannot bring their goods to safety. */
  held() {
    if (!this.blood.mine) return false;
    bus.emit('toast', 'Heaven holds what you carry until the hunt is over', 'warn');
    this.g.audio.play('deny');
    return true;
  }
  card(id: number) {
    return id === this.me.id ? this.me : this.people.get(id);
  }
  /** Travels in the same team. */
  mate(id: number) {
    return id !== this.me.id && this.team.all.some((q) => q.id === id);
  }

  /** Once a frame, also while a page of the scroll is open. `dt` is as long as the frame. */
  update(dt: number) {
    if (this.state === 'lost' && (this.wait -= dt) <= 0) void this.again();
    const { g } = this;
    if (!this.on || !g.started) return;
    this.fellows.update(dt);
    this.duel?.update(dt);
    this.wars.update();
    this.blood.update(dt);
    this.herd.update(dt);
    if (this.offers.some((o) => o.until < performance.now())) {
      this.offers = this.offers.filter((o) => o.until >= performance.now());
      this.ver++;
    }
    if (this.raining) this.drizzle(dt);
    if (!this.live) return;
    this.beat += dt;
    this.still += dt;
    if (this.beat < 1 / 12) return;
    this.beat %= 1 / 12;
    const p = g.home.inside ? null : g.player.pose();
    const x = String(p?.join());
    // Whoever stands still says so once a second.
    if (x === this.told && this.still < 1) return;
    this.told = x;
    this.still = 0;
    this.send({ t: 'p', p });
  }
  private drops = 0;
  /** Spirit rain: slow lights falling out of a clear sky. */
  private drizzle(dt: number) {
    const { g } = this;
    const p = g.player.pos;
    this.drops += dt * 46;
    while (this.drops > 1) {
      this.drops--;
      const [a, r] = [Math.random() * 6.283, 2 + Math.random() * 17];
      g.vfx.mote(p.x + Math.sin(a) * r, p.y + 2 + Math.random() * 9, p.z + Math.cos(a) * r, Math.random() < 0.6 ? '#a8ffe2' : '#e8fff4', 0.1 + Math.random() * 0.1, 1.9, -3.6);
    }
  }

  // Hearing -------------------------------------------------------------------------
  private hear(m: any) {
    const { g } = this;
    const { ui } = g;
    this.ver++;
    switch (m.t) {
      case 'w':
        this.ver--;
        return this.fellows.hear(m);
      case 'm':
        this.ver--;
        return this.herd.seen(m);
      case 'hit':
        this.ver--;
        return this.herd.struck(m);
      case 'fell':
        return this.herd.fallen(m);
      case 'own':
        return this.herd.own(m);
      case 'card': {
        if (m.c.id === this.me.id) this.me = m.c;
        else {
          this.people.set(m.c.id, m.c);
          this.fellows.card(m.c);
          if (m.new && !this.deaf.has(m.c.id)) ui.society.line({ c: 'news', x: `${m.c.name} has come into the world`, tone: 'dim' });
        }
        return;
      }
      case 'left': {
        const c = this.people.get(m.id);
        this.people.delete(m.id);
        this.mates.delete(m.id);
        this.dots.delete(m.id);
        this.fellows.left(m.id);
        if (c && (this.mate(m.id) || c.sect?.id === this.me.sect?.id && c.sect || this.me.dao?.id === m.id)) ui.society.line({ c: 'news', x: `${c.name} has left the world`, tone: 'dim' });
        return;
      }
      case 'news':
        ui.society.line({ c: 'news', x: m.x, tone: m.tone });
        if (m.big) bus.emit('banner', m.big, m.x, m.tone === 'info' ? 'gold' : m.tone);
        return;
      case 'word':
        return bus.emit('toast', m.x, m.tone);
      case 'said':
        return ui.society.line(m);
      case 'mail':
        for (const [i, n] of Object.entries(m.items as Record<string, number>)) if (i in ITEMS && n > 0) g.state.add(i, n);
        if (m.x) bus.emit('toast', m.x, 'good');
        if (Object.keys(m.items).length) g.audio.play('pickup');
        g.state.save();
        return;
      case 'mates':
        this.ver--;
        for (const [id, x, y, z, hp] of m.l) this.mates.set(id, { x, y, z, hp });
        return;
      case 'map':
        this.ver--;
        this.dots = new Map(m.l.filter((q: number[]) => q[0] !== this.me.id).map((q: number[]) => [q[0], [q[1], q[2]]]));
        return;
      case 'team':
        this.team = { lead: m.lead, all: m.all };
        for (const id of this.mates.keys()) if (!this.mate(id) && this.me.dao?.id !== id) this.mates.delete(id);
        // Nobody tells of the climbs of those who have gone their own way.
        for (const id of g.tower.calls.keys()) if (!this.mate(id) && this.me.id !== id) g.tower.calls.delete(id);
        return;
      case 'asked':
        this.offers.push({ id: m.id, k: m.k, from: m.from, name: m.name, sect: m.sect, until: performance.now() + 45_000 });
        g.audio.play('stage');
        return;
      case 'unask':
        this.offers = this.offers.filter((o) => o.id !== m.id);
        return;
      case 'pupils':
        this.pupils = m.l;
        return;
      case 'dao':
        return this.vow(m.a, m.b);
      case 'spar':
        if (m.k === 'start') this.duel = new Duel(g, m);
        else if (m.k === 'hit') this.duel?.struck(m.a);
        else this.duel?.end(!!m.won, m.why);
        return;
      case 'blow':
        this.ver--;
        return this.blood.hear(m);
      case 'fate':
        return this.blood.fate(m);
      case 'doom':
        return this.blood.doom(m);
      case 'marks':
        this.ver--;
        return this.blood.told(m.l);
      case 'sect':
        this.sect = m.s;
        return g.sect.hear(m.s, m.did);
      case 'lands':
        this.lands = m.l;
        return g.sect.around();
      case 'war':
        return g.invasion.hear(m);
      case 'wars':
        this.ver--;
        return this.wars.told(m.l);
      case 'siege':
        return this.wars.hear(m);
      case 'rift':
        return this.herd.rift.hear(m.r);
      case 'rain':
        this.rainTo = this.now + m.left;
        g.audio.play('realm');
        return;
      case 'sects':
        this.sects = m.l;
        return ui.panels.fresh();
      case 'stalls':
        this.stalls = m.l;
        return ui.panels.fresh();
      case 'tower':
        return g.tower.hear(m);
      case 'week':
        this.week = m.w;
        g.week.hear();
        return ui.panels.fresh();
      case 'titan':
        this.ver--;
        return g.week.told(m);
      case 'top':
        this.top = m;
        return ui.panels.fresh();
      case 'shut':
        this.deaf = new Set(m.l);
        return;
      case 'home':
        this.home = m.l;
        return;
      case 'sign':
        return this.fellows.sign(m.id, m.k);
      case 'lift':
        return g.player.raised(m.name);
    }
  }
  /** Two have become Dao partners before everybody's eyes. */
  private vow(a: number, b: number) {
    const { g } = this;
    // The pendants come from whoever asked.
    if (a === this.id && g.state.pay(PENDANT)) {
      g.state.s.deals++;
      g.state.save();
    }
    const [p, q] = [this.at(a), this.at(b)];
    if (!p || !q || !this.g.started) return;
    const mid = p.clone().add(q).multiplyScalar(0.5);
    g.vfx.beam(mid, '#ffc4d4', 2.4, 70, 3);
    g.vfx.stroke.sigil(mid.clone().setY(mid.y + 0.12), 4.2, '#ffb0c4', 5);
    for (let i = 0; i < 8; i++) g.later(i * 0.3, () => g.vfx.burst(mid.clone().setY(mid.y + 1 + i * 0.35), i % 2 ? '#ffd0dc' : '#fff0c8', { n: 34, speed: 4, up: 3, grav: 0.7, size: 0.17, life: 2.6, spread: 1.2 }));
    if (mid.distanceTo(g.player.pos) < 40) g.audio.play('bond');
    if (a === this.id || b === this.id) g.state.s.hp = g.state.maxHp;
  }
  /** Where somebody stands, if that can be seen from here. */
  at(id: number): THREE.Vector3 | null {
    return id === this.me.id ? this.g.player.pos : (this.fellows.map.get(id)?.pos ?? null);
  }
  /** Name of a realm and stage, short. */
  static strength(level: number) {
    return REALMS[Math.min(REALMS.length - 1, level >> 2)].name;
  }
  static coins(n: number) {
    return `${fmt(n)} spirit stones`;
  }
}
