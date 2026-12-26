// The one world that everybody shares: who is in it, what they say, their teams, sects and bonds, and who looks after which beasts.
// It knows nothing of the network: whoever comes in is handed over as something with send() and close(). That lets the tests live through a whole evening in a second.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { BUILDINGS, ITEMS, JOBS, MAX_BUILDING, REALMS, raiseCost } from '../src/data/content.ts';
import { tidy } from '../src/data/dress.ts';
import { LIVES, lifeName } from '../src/data/lives.ts';
import { titleOf } from '../src/data/week.ts';
import { barred, isCloudrest, might, siteCost } from '../src/data/sects.ts';
import { SECT as CLOUDREST } from '../src/world/layout.ts';
import { Blood } from './blood.mjs';
import { Wars } from './war.mjs';
import { Week } from './week.mjs';

/** Goes up whenever the game and the realm could no longer understand each other. */
export const PROTO = 5;
const derive = promisify(scrypt);
const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N}]|[ '-](?=[\p{L}\p{N}])){1,17}$/u;
const SECT = /^[\p{L}\p{N}](?:[\p{L}\p{N}]|[ '-](?=[\p{L}\p{N}])){2,25}$/u;
/** One of the twenty-four things people fight with. */
const WEAPON = /^(?:sword|sabre|spear|fist|twin|fan|flute|bow)[123]$/;
const [TEAM, SECTSIZE, PUPILS, STALLS] = [5, 40, 3, 6];
/** Metres within which people see each other, and within which they hear each other. */
const [SIGHT, EARSHOT] = [230, 60];
const MIN = 60_000;
/** Between two attacks on a sect, from its founding to the first, and how long the horns are heard beforehand. */
const [PEACE, FIRST, HORNS] = [15 * MIN, 7 * MIN, 75_000];
const [RIFT_EACH, RIFT_LASTS, RAIN_EACH, RAIN_LASTS] = [18 * MIN, 12 * MIN, 32 * MIN, 5 * MIN];
/** Rises from the last to the first. */
export const RANKS = ['outer', 'inner', 'elder', 'master'];
export const realmOf = (level) => Math.floor(level / 4);
/** The beast that walks with somebody, as others are told: its kind, and how grown it is, in tens. */
const beastOf = (save) => {
  const b = typeof save.beast === 'string' && /^(?:wolf|fox|tiger|deer)$/.test(save.beast) ? save.beasts?.[save.beast] : null;
  return b && Number.isFinite(b.grown) ? `${save.beast}${Math.floor(Math.min(100, Math.max(0, b.grown)) / 10) * 10}` : '';
};
export const dist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : Infinity);
const digest = (s) => createHash('sha256').update(s).digest('hex');
const whole = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** One line of plain words, without anything that could break a line or turn it round. */
const plain = (v, most) => (typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');
export const list = (names) => (names.length < 2 ? names.join('') : names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} others` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Where things stand in what a player sends about their own body. The first three are the place. */
export const POSE = { yaw: 3, mode: 4, speed: 5, vy: 6, hp: 7, act: 8, turn: 9, t: 10, dur: 11, aim: 12, flags: 13 };

/** Documents by number. What has changed is written down every few seconds, all at once. */
class Shelf {
  constructor(db, name) {
    db.exec(`create table if not exists ${name} (id integer primary key, doc text not null)`);
    this.q = { all: db.prepare(`select doc from ${name}`), one: db.prepare(`select doc from ${name} where id = ?`), put: db.prepare(`insert or replace into ${name} (id, doc) values (?, ?)`), drop: db.prepare(`delete from ${name} where id = ?`) };
    this.due = new Map();
  }
  all() {
    return this.q.all.all().map((r) => JSON.parse(r.doc));
  }
  read(id) {
    const d = this.due.get(id);
    if (d !== undefined) return d;
    const r = this.q.one.get(id);
    return r ? JSON.parse(r.doc) : null;
  }
  /** `null` takes the document away. */
  put(id, doc) {
    this.due.set(id, doc);
  }
  flush() {
    for (const [id, doc] of this.due) doc === null ? this.q.drop.run(id) : this.q.put.run(id, JSON.stringify(doc));
  }
}

export class Realm {
  /** `calm`: nothing happens by itself. For tests. */
  constructor({ file = ':memory:', now = () => Date.now(), calm = false } = {}) {
    this.now = now;
    this.calm = calm;
    this.db = new DatabaseSync(file);
    // The file belongs to one server at a time: two would each hold a world of their own and write over the other's.
    try {
      if (file !== ':memory:') this.db.exec('pragma locking_mode = exclusive; pragma journal_mode = wal; pragma synchronous = normal; begin immediate; commit');
    } catch (e) {
      this.db.close();
      throw e;
    }
    this.shelf = { souls: new Shelf(this.db, 'souls'), saves: new Shelf(this.db, 'saves'), sects: new Shelf(this.db, 'sects'), stalls: new Shelf(this.db, 'stalls'), weeks: new Shelf(this.db, 'weeks') };
    this.souls = new Map(this.shelf.souls.all().map((s) => [s.id, s]));
    this.sects = new Map(this.shelf.sects.all().map((s) => [s.id, { ...s, war: null }]));
    this.stalls = new Map(this.shelf.stalls.all().map((s) => [s.id, s]));
    this.spread();
    this.names = new Map([...this.souls.values()].map((s) => [s.name.toLowerCase(), s.id]));
    /** Those who are in the world just now, by number. */
    this.here = new Map();
    this.teams = new Map();
    /** Beasts that several people can see: one of those people moves them, and the others are told. */
    this.packs = new Map();
    /** Who is climbing the Frozen Pagoda, by the one who rang the first bell, and the floor they are at. */
    this.climbs = new Map();
    this.asks = new Map();
    this.said = [];
    this.tries = new Map();
    this.count = 0;
    this.beat = 0;
    this.old = now();
    this.rift = null;
    this.rainTo = 0;
    this.nextRift = now() + 6 * MIN;
    this.nextRain = now() + 14 * MIN;
    this.blood = new Blood(this);
    this.wars = new Wars(this);
    this.week = new Week(this, this.shelf.weeks.read(1));
  }
  id() {
    return ++this.count;
  }
  fresh(map) {
    let n = 1;
    for (const k of map.keys()) if (k >= n) n = k + 1;
    return n;
  }
  keep(kind, doc) {
    if (kind === 'sects') {
      // An attack does not outlive the server.
      const { war, ...rest } = doc;
      this.shelf.sects.put(doc.id, rest);
    } else this.shelf[kind].put(doc.id, doc);
  }
  flush() {
    const all = Object.values(this.shelf);
    if (!all.some((s) => s.due.size)) return;
    this.db.exec('begin');
    try {
      for (const s of all) s.flush();
      this.db.exec('commit');
    } catch (e) {
      this.db.exec('rollback');
      throw e;
    }
    // Only now: what could not be written is tried again next time.
    for (const s of all) s.due.clear();
  }
  close() {
    for (const s of [...this.here.values()]) this.leave(s);
    this.flush();
    this.db.close();
  }

  // Sending ------------------------------------------------------------------------
  to(id, m) {
    this.here.get(id)?.link.send(JSON.stringify(m));
  }
  /** To everybody, or to those the test lets through. */
  all(m, who = null) {
    const s = JSON.stringify(m);
    for (const q of this.here.values()) if (!who || who(q)) q.link.send(s);
  }
  word(id, x, tone = 'info') {
    this.to(id, { t: 'word', x, tone });
  }
  /** Something the whole world hears about. `big`: across the screen, not only in the chat. */
  news(x, tone = 'gold', big = '') {
    this.said.push({ c: 'news', x, tone, at: this.now() });
    if (this.said.length > 40) this.said.shift();
    this.all({ t: 'news', x, tone, big });
  }
  /** Things on their way to somebody. Whoever is not in the world finds them on coming back. */
  post(id, items, x) {
    const s = this.souls.get(id);
    if (!s) return;
    if (this.here.has(id)) return this.to(id, { t: 'mail', items, x });
    s.mail = [...(s.mail ?? []), { items, x }];
    this.keep('souls', s);
  }

  // Coming and going ---------------------------------------------------------------
  /** What everybody may know about somebody. */
  card(s) {
    const q = s.sect && this.sects.get(s.sect);
    return {
      id: s.id, name: s.name, female: s.female, look: s.look, arm: s.arm ?? '', beast: s.beast ?? '', dress: s.dress ?? '', coat: s.coat ?? '', title: s.title ?? '', life: s.life ?? 0, level: s.level, wins: s.wins ?? 0, sect: q ? { id: q.id, name: q.name, rank: q.all[s.id]?.rank ?? 'outer' } : null,
      dao: s.dao ? { id: s.dao, name: this.souls.get(s.dao)?.name ?? '' } : null, master: s.master ? { id: s.master, name: this.souls.get(s.master)?.name ?? '' } : null, away: !!this.here.get(s.id)?.away,
      ...this.blood.card(s),
    };
  }
  show(id) {
    const s = this.souls.get(id);
    if (s && this.here.has(id)) this.all({ t: 'card', c: this.card(s) });
  }
  /** Too many wrong words from one place: it has to wait. */
  barred(ip) {
    const q = this.tries.get(ip);
    return !!q && q.n >= 6 && this.now() - q.t < MIN;
  }
  missed(ip) {
    const q = this.tries.get(ip);
    const n = q && this.now() - q.t < MIN ? q.n + 1 : 1;
    this.tries.set(ip, { n, t: this.now() });
    if (this.tries.size > 5000) this.tries.delete(this.tries.keys().next().value);
  }
  /** Somebody at the gate. Gives their seat in the world, or a reason why not. */
  async enter(link, m, ip = '') {
    if (m?.v !== PROTO) return { no: 'old' };
    if (typeof m.token === 'string') {
      const h = digest(m.token);
      for (const s of this.souls.values()) if (s.tokens?.includes(h)) return this.seat(link, s, m.token);
      return { no: 'token' };
    }
    if (this.barred(ip)) return { no: 'wait' };
    const name = plain(m.name, 40), word = typeof m.word === 'string' ? m.word : '';
    if (!NAME.test(name)) return { no: 'name' };
    if (word.length < 6 || word.length > 200) return { no: 'short' };
    const known = this.souls.get(this.names.get(name.toLowerCase()));
    if (m.make) {
      if (known) return { no: 'taken' };
      const salt = randomBytes(16).toString('hex');
      const hash = (await derive(word, salt, 32)).toString('hex');
      // Somebody else may have been quicker while the word was being worked on.
      if (this.names.has(name.toLowerCase())) return { no: 'taken' };
      const s = { id: this.fresh(this.souls), name, salt, hash, tokens: [], female: !!m.make.female, look: whole(m.make.look, 0, 3) ?? 0, level: 0, qi: 0, wins: 0, sect: 0, dao: 0, master: 0, mail: [], shut: [], born: this.now(), seen: this.now() };
      this.souls.set(s.id, s);
      this.names.set(name.toLowerCase(), s.id);
      if (m.make.save && typeof m.make.save === 'object' && !Array.isArray(m.make.save)) this.bring(s, m.make.save);
      this.keep('souls', s);
      this.news(`${s.name} has stepped onto the path`, 'good');
      return this.seat(link, s, '', true);
    }
    if (!known) {
      this.missed(ip);
      return { no: 'unknown' };
    }
    const hash = await derive(word, known.salt, 32);
    if (!timingSafeEqual(hash, Buffer.from(known.hash, 'hex'))) {
      this.missed(ip);
      return { no: 'word' };
    }
    // They may have ended this life while the word was being worked on.
    return this.souls.get(known.id) === known ? this.seat(link, known) : { no: 'unknown' };
  }
  /** Sects from the time when all of them stood on Cloudrest Terrace: the strongest stays there, the others look for a place of their own. */
  spread() {
    const old = [...this.sects.values()].filter((q) => q.at === undefined).sort((a, b) => this.might(b) - this.might(a));
    for (const q of old) {
      q.at = this.spare() ? { x: CLOUDREST.x, z: CLOUDREST.z, h: CLOUDREST.h } : null;
      this.keep('sects', q);
    }
  }
  /** Whether nobody stands on Cloudrest Terrace. */
  spare() {
    return ![...this.sects.values()].some((q) => q.at && isCloudrest(q.at));
  }
  might(q) {
    return might(q, Object.keys(q.all).map((id) => this.souls.get(Number(id))?.level ?? 0));
  }
  /** Where every sect stands, for everybody to see. */
  lands() {
    return [...this.sects.values()].map((q) => ({ id: q.id, name: q.name, lv: q.lv, broken: q.broken, at: q.at ?? null, might: this.might(q), n: Object.keys(q.all).length, glory: q.glory ?? 0, palace: !!q.palace, up: this.wars.up(q) }));
  }
  /** The same once more, if anything about it is new. */
  landsTold() {
    const s = JSON.stringify({ t: 'lands', l: this.lands() });
    if (s === this.landed) return;
    this.landed = s;
    for (const o of this.here.values()) o.link.send(s);
  }

  /** A journey that began before the realm was shared comes along, and its sect with it. */
  bring(s, save) {
    this.level(s, save);
    this.shelf.saves.put(s.id, save);
    const q = save.sect;
    if (!q?.founded) return;
    const want = plain(q.name, 26);
    const name = SECT.test(want) && !this.sectNamed(want) ? want : `Sect of ${s.name}`;
    if (this.sectNamed(name)) return;
    const n = (v, hi) => (Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0);
    const d = this.raise(s, name, this.spare() ? { x: CLOUDREST.x, z: CLOUDREST.z, h: CLOUDREST.h } : null);
    for (const b of BUILDINGS) if (n(q.lv?.[b.id], MAX_BUILDING)) d.lv[b.id] = n(q.lv[b.id], MAX_BUILDING);
    for (const b of BUILDINGS) if (q.broken?.[b.id] === true && d.lv[b.id]) d.broken[b.id] = true;
    d.renown = n(q.renown, 5000);
    d.wins = n(save.invasions, 500);
    d.disciples = n(q.disciples, (d.lv.quarters ?? 0) * 6);
    let left = d.disciples;
    for (const j of JOBS) left -= d.jobs[j.id] = Math.min(left, n(q.jobs?.[j.id], 99));
    this.keep('sects', d);
  }
  /** `born`: everybody has heard of them a moment ago. */
  seat(link, s, token = '', born = false) {
    const old = this.here.get(s.id);
    if (old) {
      old.link.send(JSON.stringify({ t: 'no', why: 'elsewhere' }));
      this.leave(old, true);
      old.link.close();
    }
    if (!token) {
      token = randomBytes(24).toString('hex');
      s.tokens = [...(s.tokens ?? []), digest(token)].slice(-4);
    }
    const seat = { id: s.id, soul: s, link, pose: null, stamp: 0, seen: new Map(), near: new Set(), away: false, team: 0, spar: 0, rose: realmOf(s.level), fuel: 160, words: 6, struck: new Map(), wild: 0, fell: 0, warned: 0 };
    this.here.set(s.id, seat);
    this.blood.back(seat);
    for (const t of this.teams.values()) if (t.all.includes(s.id)) seat.team = t.id;
    s.seen = this.now();
    const mail = s.mail ?? [];
    s.mail = [];
    this.keep('souls', s);
    this.to(s.id, {
      t: 'in', v: PROTO, token, me: this.card(s), now: this.now(), save: this.shelf.saves.read(s.id), cards: [...this.here.values()].filter((q) => q !== seat).map((q) => this.card(q.soul)),
      said: this.said.filter((q) => q.c === 'news' || !s.shut?.includes(q.from)), sect: this.sectFor(s), lands: this.lands(), wars: this.wars.list(), shut: s.shut ?? [], week: this.week.tell(s.id), rain: Math.max(0, this.rainTo - this.now()), rift: this.riftNow(), pupils: this.pupils(s.id).map((q) => q.name), fate: s.fate ?? 0,
    });
    for (const q of mail) this.to(s.id, { t: 'mail', ...q });
    this.all({ t: 'card', c: this.card(s), new: !born }, (q) => q !== seat);
    if (seat.team) this.teamTold(this.teams.get(seat.team));
    this.climbsTold(seat);
    const q = this.sects.get(s.sect);
    if (q) this.sectTold(q);
    if (q?.war) this.to(s.id, { t: 'war', k: q.war.s === 'warn' ? 'warn' : 'start', left: q.war.s === 'warn' ? (q.war.at - this.now()) / 1000 : 0 });
    if (s.mark && !old) this.news(`${s.name}, whom Heaven hunts, is back in the world`, 'bad');
    return { seat };
  }
  /** `moved`: they go on playing in another window. */
  leave(seat, moved = false) {
    if (this.here.get(seat.id) !== seat) return;
    for (const g of [...seat.near]) this.out(seat, g);
    if (seat.spar) this.sparOver(seat, 'left');
    for (const [k, a] of this.asks) if (a.from === seat.id || a.to === seat.id) {
      this.asks.delete(k);
      if (a.from === seat.id) this.to(a.to, { t: 'unask', id: k });
    }
    this.here.delete(seat.id);
    this.blood.left(seat);
    seat.soul.seen = this.now();
    if (this.souls.has(seat.id)) this.keep('souls', seat.soul);
    this.all({ t: 'left', id: seat.id });
    if (seat.soul.mark && !moved) this.news(`${seat.soul.name} has fled from the world. Heaven waits for them`, 'bad');
    const t = this.teams.get(seat.team);
    if (t) t.all.some((id) => this.here.has(id)) ? this.teamTold(t) : this.teams.delete(t.id);
    this.sectTold(this.sects.get(seat.soul.sect));
  }
  /** What a save says about strength. True if that has changed. */
  level(s, save) {
    const [r, g] = [whole(save.realm, 0, REALMS.length - 1), whole(save.stage, 0, 3)];
    if (r === null || g === null) return false;
    s.qi = Number.isFinite(save.qi) ? save.qi : 0;
    if (s.level === r * 4 + g) return false;
    const was = realmOf(s.level);
    s.level = r * 4 + g;
    if (r > was) this.grown(s, r);
    return true;
  }
  /** A new realm: a master is proud of it, and at some point has nothing left to teach. */
  grown(s, r) {
    const m = this.souls.get(s.master);
    if (!m) return;
    this.post(m.id, { stone: 40 * r * r + 60 }, `${s.name}, your disciple, has reached ${REALMS[r].name}`);
    if (r < realmOf(m.level)) return;
    s.master = 0;
    this.post(s.id, { qiPill: 3 }, `${m.name} has nothing left to teach you, and is glad of it`);
    this.to(m.id, { t: 'pupils', l: this.pupils(m.id).map((q) => q.name) });
  }
  pupils(id) {
    return [...this.souls.values()].filter((q) => q.master === id);
  }

  // Hearing ------------------------------------------------------------------------
  hear(seat, m) {
    if (this.here.get(seat.id) !== seat || !m || typeof m.t !== 'string') return;
    // Nobody may talk without end: what goes over the measure is not heard.
    if (seat.fuel < 1) return;
    seat.fuel--;
    if (Object.hasOwn(HEARS, m.t)) HEARS[m.t](this, seat, m);
  }
  /** Ten times a second. */
  tick() {
    const now = this.now(), dt = Math.min(5000, now - this.old);
    this.old = now;
    this.beat++;
    for (const s of this.here.values()) {
      s.fuel = Math.min(160, s.fuel + dt * 0.12);
      s.words = Math.min(6, s.words + dt / 1600);
    }
    this.sights();
    if (this.beat % 5 === 0) this.mates();
    if (this.beat % 10 === 0) this.second(dt * 10);
    if (this.beat % 40 === 0) this.all({ t: 'map', l: [...this.here.values()].filter((s) => s.pose).map((s) => [s.id, Math.round(s.pose[0]), Math.round(s.pose[2])]) });
    if (this.beat % 50 === 0) this.flush();
  }
  /** Everybody hears how those around them have moved since they last heard. */
  sights() {
    const seats = [...this.here.values()].filter((s) => s.pose);
    for (const a of seats) {
      const l = [], out = [];
      for (const b of seats) {
        if (a === b) continue;
        const far = Math.hypot(a.pose[0] - b.pose[0], a.pose[2] - b.pose[2]);
        if (far > SIGHT + (a.seen.has(b.id) ? 25 : 0)) {
          if (a.seen.delete(b.id)) out.push(b.id);
        } else if (a.seen.get(b.id) !== b.stamp) {
          a.seen.set(b.id, b.stamp);
          l.push([b.id, ...b.pose]);
        }
      }
      for (const id of [...a.seen.keys()]) if (!this.here.get(id)?.pose) {
        a.seen.delete(id);
        out.push(id);
      }
      if (l.length || out.length) a.link.send(JSON.stringify({ t: 'w', l, out }));
    }
  }
  /** Team and Dao partner know of each other however far apart they are. */
  mates() {
    for (const a of this.here.values()) {
      const ids = new Set([...(this.teams.get(a.team)?.all ?? []), a.soul.dao]);
      ids.delete(a.id);
      const l = [...ids].map((id) => this.here.get(id)).filter((b) => b?.pose).map((b) => [b.id, ...b.pose.slice(0, 3).map(Math.round), b.pose[POSE.hp]]);
      if (l.length) this.to(a.id, { t: 'mates', l });
    }
  }
  /** Once a second. */
  second(dt) {
    const now = this.now();
    for (const [k, a] of this.asks) if (now > a.until) {
      this.asks.delete(k);
      this.to(a.to, { t: 'unask', id: k });
      this.word(a.from, `${this.souls.get(a.to)?.name} did not answer`);
    }
    for (const p of [...this.packs.values()]) {
      // Whoever moves them has fallen silent: the next takes over.
      if (p.who.size > 1 && p.by && now - p.heard > 4000) this.hand(p, p.by);
      if (!p.who.size && now > p.back) this.packs.delete(p.id);
    }
    for (const q of [...this.sects.values()]) this.sectSecond(q, dt);
    this.wars.second(dt);
    this.week.second();
    this.landsTold();
    this.blood.second(dt);
    if (this.calm || ![...this.here.values()].some((s) => s.pose)) {
      // Nothing begins while nobody is there to see it.
      this.nextRift = Math.max(this.nextRift, now + MIN);
      this.nextRain = Math.max(this.nextRain, now + 2 * MIN);
    }
    if (this.rift && now > this.rift.until) this.riftOver(false);
    if (!this.rift && now > this.nextRift) this.riftOpen();
    if (now > this.nextRain) this.rain();
  }

  // Beasts that several can see ------------------------------------------------------
  /** Tells everybody near a pack who moves it, how many are looking, and when it will be back if it has been slain. */
  packTold(p) {
    const m = { t: 'own', g: p.id, by: p.by, n: p.who.size, back: Math.max(0, p.back - this.now()) };
    for (const id of p.who) this.to(id, m);
  }
  hand(p, not = 0) {
    const next = [...p.who].find((id) => id !== not && !this.here.get(id)?.away);
    p.by = next ?? (p.who.has(not) ? not : (p.who.values().next().value ?? 0));
    p.heard = this.now();
    this.packTold(p);
  }
  /** Sects fight their own wars, and only the rift that is open can be fought at. */
  open(seat, g) {
    if (/^c\d{1,4}$/.test(g)) return true;
    if (g[0] === 's') return seat.soul.sect > 0 && g === `s${seat.soul.sect}`;
    if (g[0] === 't') return this.climbs.has(Number(g.slice(1))) && this.climber(seat, Number(g.slice(1)));
    if (g[0] === 'w') return this.week.awake && g === this.week.pack;
    return !!this.rift && g === `e${this.rift.id}`;
  }
  /** Whether somebody may join a climb up the pagoda: the one who rang the first bell, and their team. */
  climber(seat, lead) {
    return seat.id === lead || !!this.teams.get(seat.team)?.all.includes(lead);
  }
  /** Tells a climber and their team how far they are. Whoever rang the first bell may have fallen, and want to go back up. */
  climbTold(lead, m) {
    for (const s of this.here.values()) if (this.climber(s, lead)) this.to(s.id, { t: 'tower', by: lead, ...m });
  }
  /** Tells somebody who has just come to a team which climbs are going on. */
  climbsTold(seat) {
    for (const [lead, n] of this.climbs) if (this.climber(seat, lead)) this.to(seat.id, { t: 'tower', by: lead, k: 'call', n });
  }
  into(seat, g) {
    let p = this.packs.get(g);
    if (!p) this.packs.set(g, (p = { id: g, by: 0, who: new Set(), back: 0, heard: 0 }));
    seat.near.add(g);
    p.who.add(seat.id);
    // Whoever was alone with them had nobody to tell, and is not late for that.
    p.heard = this.now();
    if (!p.by || (this.here.get(p.by)?.away && !seat.away)) this.hand(p);
    else this.packTold(p);
  }
  out(seat, g) {
    seat.near.delete(g);
    const p = this.packs.get(g);
    if (!p?.who.delete(seat.id)) return;
    if (!p.who.size) {
      p.by = 0;
      if (g[0] === 't') {
        this.climbTold(Number(g.slice(1)), { k: 'end' });
        this.climbs.delete(Number(g.slice(1)));
        this.packs.delete(g);
      }
    } else if (p.by === seat.id) this.hand(p);
    else this.packTold(p);
  }

  // Teams ------------------------------------------------------------------------------
  teamTold(t) {
    for (const id of t.all) this.to(id, { t: 'team', lead: t.lead, all: t.all.map((q) => ({ id: q, name: this.souls.get(q)?.name ?? '', level: this.souls.get(q)?.level ?? 0, on: this.here.has(q) })) });
  }
  teamOut(id) {
    const seat = this.here.get(id);
    const t = [...this.teams.values()].find((q) => q.all.includes(id));
    if (seat) seat.team = 0;
    if (!t) return;
    t.all = t.all.filter((q) => q !== id);
    this.to(id, { t: 'team', lead: 0, all: [] });
    if (t.all.length < 2) {
      for (const q of t.all) {
        const o = this.here.get(q);
        if (o) o.team = 0;
        this.to(q, { t: 'team', lead: 0, all: [] });
      }
      this.teams.delete(t.id);
      return;
    }
    if (t.lead === id) t.lead = t.all.find((q) => this.here.has(q)) ?? t.all[0];
    this.teamTold(t);
  }

  // Questions from one to another -------------------------------------------------------
  /** Why this cannot be asked of that one, or null. Looked at again when the answer comes. */
  bar(k, a, b) {
    const [x, y] = [a.soul, b.soul];
    if (k === 'team') {
      if (b.team) return b.team === a.team ? `${y.name} is in your team already` : `${y.name} is in another team`;
      const t = this.teams.get(a.team);
      return t && t.all.length >= TEAM ? 'Your team is full' : null;
    }
    if (k === 'sect') {
      const q = this.sects.get(x.sect);
      if (!q || RANKS.indexOf(q.all[x.id]?.rank) < 2) return 'Only the Sect Master and the elders can invite';
      if (y.sect) return `${y.name} belongs to a sect already`;
      return Object.keys(q.all).length >= SECTSIZE ? 'Your sect is full' : null;
    }
    if (k === 'dao') {
      if (x.female === y.female) return 'Dao partners must be a man and a woman';
      if (x.dao) return x.dao === y.id ? `${y.name} is your Dao partner already` : 'You have a Dao partner already';
      if (y.dao) return `${y.name} has a Dao partner already`;
      return dist(a.pose, b.pose) > 20 ? 'Stand before them to ask this' : null;
    }
    if (k === 'pupil') return this.barTeach(x, y);
    if (k === 'master') return this.barTeach(y, x, true);
    if (k === 'spar') {
      if (x.mark || y.mark) return 'Not while Heaven is watching';
      if (a.spar || b.spar) return a.spar ? 'One duel at a time' : `${y.name} is in a duel already`;
      return dist(a.pose, b.pose) > 25 ? 'Stand before them to ask this' : null;
    }
    return 'Nobody understands the question';
  }
  barTeach(m, p, asked = false) {
    if (p.master) return asked ? 'You have a master already' : `${p.name} has a master already`;
    if (realmOf(m.level) <= realmOf(p.level)) return asked ? `${m.name} must be at least one realm above you` : `You must be at least one realm above ${p.name}`;
    return this.pupils(m.id).length >= PUPILS ? `${asked ? m.name : 'You'} can teach no more than ${PUPILS}` : null;
  }
  agreed(k, a, b) {
    const [x, y] = [a.soul, b.soul];
    if (k === 'team') {
      let t = this.teams.get(a.team);
      if (!t) {
        t = { id: this.id(), lead: a.id, all: [a.id] };
        this.teams.set(t.id, t);
        a.team = t.id;
      }
      t.all.push(b.id);
      b.team = t.id;
      for (const id of t.all) if (id !== b.id) this.word(id, `${y.name} has joined the team`, 'good');
      this.word(b.id, `You are travelling with ${list(t.all.filter((id) => id !== b.id).map((id) => this.souls.get(id)?.name ?? ''))}`, 'good');
      this.teamTold(t);
      for (const id of t.all) if (this.here.has(id)) this.climbsTold(this.here.get(id));
    } else if (k === 'sect') this.sectJoin(this.sects.get(x.sect), y);
    else if (k === 'dao') {
      x.dao = y.id;
      y.dao = x.id;
      for (const q of [x, y]) {
        this.keep('souls', q);
        this.show(q.id);
      }
      this.all({ t: 'dao', a: x.id, b: y.id }, (q) => q === a || q === b || dist(q.pose, a.pose) < SIGHT);
      this.news(`${x.name} and ${y.name} are Dao partners now. May their path be long`, 'rose', `${x.name} and ${y.name}`);
    } else if (k === 'pupil' || k === 'master') {
      const [m, p] = k === 'pupil' ? [x, y] : [y, x];
      p.master = m.id;
      this.keep('souls', p);
      this.show(p.id);
      this.word(p.id, `${m.name} is your master now. You draw in more qi until you stand beside them`, 'good');
      this.word(m.id, `${p.name} is your disciple now`, 'good');
      this.to(m.id, { t: 'pupils', l: this.pupils(m.id).map((q) => q.name) });
    } else if (k === 'spar') {
      a.spar = b.id;
      b.spar = a.id;
      const at = a.pose.slice(0, 3).map((v, i) => (v + b.pose[i]) / 2);
      for (const [p, q] of [[a, b], [b, a]]) this.to(p.id, { t: 'spar', k: 'start', with: q.id, at, r: 22, wait: 3.2 });
    }
  }
  sparOver(loser, why) {
    const won = this.here.get(loser.spar);
    loser.spar = 0;
    if (!won) return;
    won.spar = 0;
    won.soul.wins = (won.soul.wins ?? 0) + 1;
    this.keep('souls', won.soul);
    this.show(won.id);
    for (const q of [loser, won]) this.to(q.id, { t: 'spar', k: 'end', won: q === won, why });
    this.all({ t: 'said', c: 'near', from: 0, name: '', x: `${won.soul.name} has beaten ${loser.soul.name} in a duel` }, (q) => dist(q.pose, won.pose) < EARSHOT * 2 && q !== won && q !== loser);
  }

  // Sects ---------------------------------------------------------------------------------
  sectNamed(name) {
    return [...this.sects.values()].find((q) => q.name.toLowerCase() === name.toLowerCase());
  }
  raise(s, name, at) {
    const d = { id: this.fresh(this.sects), name, at, notice: '', renown: 0, wins: 0, lv: { hall: 1 }, broken: {}, disciples: 0, jobs: Object.fromEntries(JOBS.map((j) => [j.id, 0])), chest: {}, next: this.now() + FIRST, recruit: 60, all: { [s.id]: { rank: 'master', gave: 0 } }, asks: [], born: this.now(), war: null };
    this.sects.set(d.id, d);
    s.sect = d.id;
    this.keep('sects', d);
    this.keep('souls', s);
    return d;
  }
  /** The sect as its own people see it. */
  sectFor(s) {
    const q = this.sects.get(s.sect);
    if (!q) return null;
    const who = (id) => {
      const o = this.souls.get(id);
      return o && { id, name: o.name, level: o.level, female: o.female, on: this.here.has(id), seen: o.seen };
    };
    return {
      id: q.id, name: q.name, at: q.at ?? null, might: this.might(q), glory: q.glory ?? 0, palace: !!q.palace, notice: q.notice, renown: q.renown, wins: q.wins, lv: q.lv, broken: q.broken, disciples: q.disciples, jobs: q.jobs, chest: q.chest, next: Math.max(0, q.next - this.now()) / 1000, rank: q.all[s.id]?.rank ?? 'outer',
      all: Object.entries(q.all).map(([id, m]) => ({ ...who(Number(id)), ...m })).filter((m) => m.name), asks: q.asks.map(who).filter(Boolean),
    };
  }
  sectTold(q, did = '') {
    if (!q || !this.sects.has(q.id)) return;
    this.keep('sects', q);
    for (const id of Object.keys(q.all)) {
      const seat = this.here.get(Number(id));
      if (seat) this.to(seat.id, { t: 'sect', s: this.sectFor(seat.soul), did });
    }
  }
  sectWord(q, x, tone = 'info') {
    for (const id of Object.keys(q.all)) this.word(Number(id), x, tone);
  }
  sectJoin(q, s) {
    q.all[s.id] = { rank: 'outer', gave: 0 };
    q.asks = q.asks.filter((id) => id !== s.id);
    s.sect = q.id;
    // Whoever has found a home stops knocking on other doors.
    for (const o of this.sects.values()) if (o !== q && o.asks.includes(s.id)) {
      o.asks = o.asks.filter((id) => id !== s.id);
      this.sectTold(o);
    }
    this.keep('souls', s);
    this.sectTold(q, 'join');
    this.show(s.id);
    this.sectWord(q, `${s.name} has joined ${q.name}`, 'good');
  }
  sectOut(q, id) {
    const s = this.souls.get(id);
    const rank = q.all[id]?.rank;
    delete q.all[id];
    if (s) {
      s.sect = 0;
      this.keep('souls', s);
    }
    const seat = this.here.get(id);
    if (seat) {
      if (seat.near.has(`s${q.id}`)) this.out(seat, `s${q.id}`);
      this.to(id, { t: 'sect', s: null, did: 'out' });
      this.show(id);
    }
    const left = Object.entries(q.all);
    if (!left.length) {
      this.sects.delete(q.id);
      this.shelf.sects.put(q.id, null);
      this.packs.delete(`s${q.id}`);
      return;
    }
    if (rank === 'master') {
      // The highest of those who are left, and among them the one who gave most.
      const [next, m] = left.sort((a, b) => RANKS.indexOf(b[1].rank) - RANKS.indexOf(a[1].rank) || b[1].gave - a[1].gave)[0];
      m.rank = 'master';
      this.sectWord(q, `${this.souls.get(Number(next))?.name} is Sect Master now`, 'gold');
      this.show(Number(next));
    }
    this.sectTold(q);
  }
  warTo(q, m) {
    for (const id of Object.keys(q.all)) this.to(Number(id), { t: 'war', ...m });
  }
  sectSecond(q, dt) {
    const now = this.now();
    // Without anybody at home nothing happens to a sect, good or bad. While sects fight each other, the demons only watch.
    if (!q.at || this.wars.of(q.id) || !Object.keys(q.all).some((id) => this.here.get(Number(id))?.pose)) {
      q.next += dt;
      if (q.war) q.war = null;
      return;
    }
    q.recruit -= (dt / 1000) * (1 + q.renown / 200);
    if (q.recruit <= 0) {
      q.recruit = 55;
      if (q.disciples < (q.broken.quarters ? 0 : (q.lv.quarters ?? 0)) * 6) {
        q.disciples++;
        const j = JOBS.reduce((a, b) => ((q.jobs[a.id] ?? 0) <= (q.jobs[b.id] ?? 0) ? a : b));
        q.jobs[j.id] = (q.jobs[j.id] ?? 0) + 1;
        this.sectTold(q, 'disciple');
      }
    }
    if (!q.war && now >= q.next && !this.calm) this.horns(q, HORNS);
    if (q.war?.s === 'warn' && now >= q.war.at) {
      q.war = { s: 'fight', since: now, alone: 0 };
      this.warTo(q, { k: 'start' });
    } else if (q.war?.s === 'fight') {
      // With nobody on the terrace the sect holds or breaks on its own strength.
      if (this.packs.get(`s${q.id}`)?.who.size) q.war.alone = 0;
      else if ((q.war.alone += dt / 1000) > 60) this.warOver(q, (q.jobs.guard ?? 0) + (q.lv.ward ?? 0) > 1, []);
      if (q.war && now - q.war.since > 20 * MIN) this.warOver(q, true, []);
    }
  }
  horns(q, ms) {
    if (q.war || !q.at || this.wars.of(q.id)) return;
    q.war = { s: 'warn', at: this.now() + ms };
    this.warTo(q, { k: 'warn', left: ms / 1000 });
  }
  warOver(q, won, here) {
    q.war = null;
    q.next = this.now() + PEACE;
    let hit = null, lost = 0;
    if (won) {
      q.wins++;
      q.renown += 30;
      this.news(`${q.name} has thrown back the demons`, 'good');
    } else {
      lost = Math.floor((q.chest.stone ?? 0) * 0.2);
      if (lost) q.chest.stone -= lost;
      const up = Object.keys(q.lv).filter((i) => i !== 'hall' && q.lv[i] > 0 && !q.broken[i]);
      if (up.length) q.broken[(hit = up[randomInt(up.length)])] = true;
      this.news(`Demons have broken into ${q.name}`, 'bad');
    }
    this.warTo(q, { k: 'end', won, hit, lost, here });
    this.sectTold(q, won ? 'won' : 'lost');
  }

  // What happens to the whole world ----------------------------------------------------------
  rain() {
    this.rainTo = this.now() + RAIN_LASTS;
    this.nextRain = this.now() + RAIN_EACH;
    this.all({ t: 'rain', left: RAIN_LASTS });
    this.news('Spirit rain falls. For five minutes, everybody who meditates draws in twice the qi', 'good', 'Spirit rain');
  }
  riftNow() {
    return this.rift && { id: this.rift.id, seed: this.rift.seed, lv: this.rift.lv, left: this.rift.until - this.now() };
  }
  riftOpen() {
    const lvs = [...this.here.values()].map((s) => s.soul.level).sort((a, b) => a - b);
    this.rift = { id: this.id(), seed: randomInt(1e9), lv: Math.max(1, lvs[lvs.length >> 1] ?? 1), until: this.now() + RIFT_LASTS, by: new Set() };
    this.all({ t: 'rift', r: this.riftNow() });
  }
  riftOver(won) {
    const r = this.rift;
    if (!r) return;
    this.rift = null;
    this.nextRift = this.now() + RIFT_EACH;
    this.all({ t: 'rift', r: null });
    if (!won) return this.news('The demon rift has closed by itself, and nobody was thanked for it', 'bad');
    const who = [...r.by].map((id) => this.souls.get(id)).filter(Boolean);
    const stone = Math.round(90 * Math.pow(1.26, Math.min(18, r.lv)));
    for (const s of who) {
      this.post(s.id, { stone, demon: 3 + Math.floor(r.lv / 4), qiPill: 1 }, 'The realm thanks you for closing the rift');
      this.blood.atone(s);
      const q = this.sects.get(s.sect);
      if (q) {
        q.renown += 8;
        this.sectTold(q);
      }
    }
    this.news(`${list(who.map((s) => s.name)) || 'Somebody'} closed the demon rift`, 'good', 'The rift is closed');
  }
}

const HELD = 'Heaven holds what you carry. It stays with you until this is over';
const HEARS = {
  /** How somebody stands, moves and strikes. */
  p(r, s, m) {
    const p = m.p;
    // Back at the title: still in the realm, but nowhere to be seen.
    if (p === null) {
      s.pose = null;
      // Whoever comes back sees everybody anew.
      s.seen.clear();
      return;
    }
    if (!Array.isArray(p) || p.length !== 14 || !p.every((v) => typeof v === 'number' && Number.isFinite(v)) || p.slice(0, 3).some((v) => Math.abs(v) > 4000)) return;
    s.pose = p;
    s.stamp = r.id();
  },
  away(r, s, m) {
    if (s.away === !!m.on) return;
    s.away = !!m.on;
    r.show(s.id);
    for (const g of s.near) {
      const p = r.packs.get(g);
      if (!p) continue;
      if (s.away && p.by === s.id && p.who.size > 1) r.hand(p, s.id);
      else if (!s.away && (!p.by || r.here.get(p.by)?.away)) r.hand(p);
    }
  },
  save(r, s, m) {
    if (!m.s || typeof m.s !== 'object' || Array.isArray(m.s)) return;
    // Written down before they learned what a fall had cost or brought them: that story is over.
    if ((m.s.fate ?? 0) !== (s.soul.fate ?? 0)) return;
    r.shelf.saves.put(s.id, m.s);
    const look = whole(m.s.look, 0, 3), arm = WEAPON.test(m.s.arm) ? m.s.arm : null;
    const beast = beastOf(m.s);
    const mine = m.s.dress && typeof m.s.dress === 'object' ? m.s.dress : {};
    const worn = { dress: tidy(mine.me), coat: beast ? tidy(mine[m.s.beast], true) : '', title: titleOf(m.s.title)?.id ?? '', life: whole(m.s.life, 0, LIVES) ?? 0 };
    const again = worn.life > (s.soul.life ?? 0);
    const other = Object.keys(worn).some((k) => worn[k] !== (s.soul[k] ?? (k === 'life' ? 0 : '')));
    Object.assign(s.soul, worn);
    if (again) {
      s.rose = 0;
      r.news(`${s.soul.name} has let go of everything, and walks the path from its first step: their ${lifeName(worn.life).toLowerCase()}`, 'gold');
    }
    const changed = r.level(s.soul, m.s) || other || (look !== null && look !== s.soul.look) || (arm !== null && arm !== s.soul.arm) || beast !== (s.soul.beast ?? '');
    if (look !== null) s.soul.look = look;
    if (arm !== null) s.soul.arm = arm;
    s.soul.beast = beast;
    s.soul.tower = whole(m.s.tower, 0, 999) ?? 0;
    r.keep('souls', s.soul);
    if (!changed) return;
    r.show(s.id);
    const t = r.teams.get(s.team);
    if (t) r.teamTold(t);
  },
  /** Words. */
  say(r, s, m) {
    const x = plain(m.x, 200);
    if (!x) return;
    if (s.words < 1) return r.word(s.id, 'One breath between two sentences', 'warn');
    s.words--;
    const out = { t: 'said', c: m.c, from: s.id, name: s.soul.name, x };
    const heard = (q) => !q.soul.shut?.includes(s.id);
    if (m.c === 'world') {
      r.said.push({ c: 'world', from: s.id, name: s.soul.name, x, at: r.now() });
      if (r.said.length > 40) r.said.shift();
      r.all(out, heard);
    } else if (m.c === 'near') r.all(out, (q) => q === s || (heard(q) && dist(q.pose, s.pose) < EARSHOT));
    else if (m.c === 'team') s.team ? r.all(out, (q) => q.team === s.team && heard(q)) : r.word(s.id, 'You have no team', 'warn');
    else if (m.c === 'sect') s.soul.sect ? r.all(out, (q) => q.soul.sect === s.soul.sect && heard(q)) : r.word(s.id, 'You have no sect', 'warn');
    else if (m.c === 'to') {
      const q = r.here.get(m.to);
      if (!q || q === s) return r.word(s.id, 'They are not in the world just now', 'warn');
      if (heard(q)) r.to(q.id, out);
      r.to(s.id, { ...out, to: q.id, toName: q.soul.name });
    }
  },
  /** A gesture, for everybody who can see it. */
  sign(r, s, m) {
    if (!['bow', 'wave', 'cheer'].includes(m.k)) return;
    r.all({ t: 'sign', id: s.id, k: m.k }, (q) => q !== s && q.seen.has(s.id));
  },
  shut(r, s, m) {
    const id = whole(m.id, 1, 1e9);
    if (!id || id === s.id || !r.souls.has(id)) return;
    const l = s.soul.shut ?? [];
    s.soul.shut = m.on ? [...new Set([...l, id])].slice(-200) : l.filter((q) => q !== id);
    r.keep('souls', s.soul);
    r.to(s.id, { t: 'shut', l: s.soul.shut });
  },
  ask(r, s, m) {
    const b = r.here.get(m.to);
    if (!b || b === s) return r.word(s.id, 'They are not in the world just now', 'warn');
    const why = r.bar(m.k, s, b);
    if (why) return r.word(s.id, why, 'warn');
    const open = [...r.asks.values()].filter((a) => a.from === s.id);
    if (open.some((a) => a.to === b.id)) return r.word(s.id, `${b.soul.name} has not answered your last question yet`, 'warn');
    if (open.length >= 5) return r.word(s.id, 'Wait for an answer first', 'warn');
    r.word(s.id, `You have asked ${b.soul.name}`);
    // Whoever has shut their ears is not disturbed, and the other is not told.
    if (b.soul.shut?.includes(s.id)) return;
    const id = r.id();
    r.asks.set(id, { k: m.k, from: s.id, to: b.id, until: r.now() + 45_000 });
    r.to(b.id, { t: 'asked', id, k: m.k, from: s.id, name: s.soul.name, sect: m.k === 'sect' ? r.sects.get(s.soul.sect).name : '' });
  },
  answer(r, s, m) {
    const a = r.asks.get(m.id);
    if (!a || a.to !== s.id) return;
    r.asks.delete(m.id);
    const o = r.here.get(a.from);
    if (!o) return r.word(s.id, 'They have left the world', 'warn');
    if (!m.yes) return r.word(o.id, `${s.soul.name} declines`, 'warn');
    // Much may have changed since the question was put.
    const why = r.bar(a.k, o, s);
    if (why) return [o, s].forEach((q) => r.word(q.id, why, 'warn'));
    r.agreed(a.k, o, s);
  },
  /** Leaving a team, a Dao partner, a master or a disciple. */
  part(r, s, m) {
    const me = s.soul;
    if (m.k === 'team') r.teamOut(s.id);
    else if (m.k === 'dao' && me.dao) {
      const o = r.souls.get(me.dao);
      me.dao = 0;
      if (o) {
        o.dao = 0;
        r.keep('souls', o);
        r.show(o.id);
        r.post(o.id, {}, `${me.name} has set out on a path of their own`);
      }
      r.show(s.id);
    } else if (m.k === 'master' && me.master) {
      const o = me.master;
      me.master = 0;
      r.show(s.id);
      r.to(o, { t: 'pupils', l: r.pupils(o).map((q) => q.name) });
    } else if (m.k === 'pupil') {
      const o = r.souls.get(r.names.get(plain(m.name, 40).toLowerCase()));
      if (o?.master !== s.id) return;
      o.master = 0;
      r.keep('souls', o);
      r.show(o.id);
      r.to(s.id, { t: 'pupils', l: r.pupils(s.id).map((q) => q.name) });
    }
    r.keep('souls', me);
  },
  kick(r, s, m) {
    const t = r.teams.get(s.team);
    if (!t || t.lead !== s.id || m.id === s.id || !t.all.includes(m.id)) return;
    r.word(m.id, 'You have been sent out of the team', 'warn');
    r.teamOut(m.id);
  },
  give(r, s, m) {
    const n = whole(m.n, 1, 1e7);
    if (!n || !Object.hasOwn(ITEMS, m.item)) return;
    if (s.soul.mark) return r.post(s.id, { [m.item]: n }, HELD);
    const o = r.here.get(m.to);
    if (!o || o === s) return r.post(s.id, { [m.item]: n }, 'They are gone. Your gift is back in your bag');
    r.post(o.id, { [m.item]: n }, `A gift from ${s.soul.name}`);
    r.word(s.id, `${o.soul.name} has your gift`, 'good');
  },
  /** Helps somebody up who has fallen close by. */
  lift(r, s, m) {
    const o = r.here.get(m.to);
    // Nobody gets up again from another player's blade.
    if (o && dist(o.pose, s.pose) < 8 && r.now() - o.fell > 8000) r.to(o.id, { t: 'lift', by: s.id, name: s.soul.name });
  },

  // Blood
  blow(r, s, m) {
    r.blood.blow(s, m);
  },
  slain(r, s) {
    r.blood.slain(s);
  },
  /** War between sects, and the Sky Palace. */
  siege(r, s, m) {
    r.wars.hear(s, m);
  },

  // Beasts
  near(r, s, m) {
    if (!Array.isArray(m.g)) return;
    const want = new Set(m.g.filter((g) => typeof g === 'string' && r.open(s, g)).slice(0, 60));
    for (const g of [...s.near]) if (!want.has(g)) r.out(s, g);
    for (const g of want) if (!s.near.has(g)) r.into(s, g);
  },
  m(r, s, m) {
    const p = r.packs.get(m.g);
    if (!p || p.by !== s.id || !Array.isArray(m.l) || m.l.length > 40) return;
    p.heard = r.now();
    if (p.who.size < 2) return;
    const out = JSON.stringify({ t: 'm', g: m.g, l: m.l });
    for (const id of p.who) if (id !== s.id) r.here.get(id)?.link.send(out);
  },
  /** A blow, or something else that happens to a beast somebody else moves. */
  hit(r, s, m) {
    const p = r.packs.get(m.g);
    if (!p?.who.has(s.id) || p.by === s.id || !Array.isArray(m.a) || m.a.length > 8) return;
    r.to(p.by, { t: 'hit', g: m.g, n: m.n, k: m.k, a: m.a, by: s.id });
  },
  fell(r, s, m) {
    const p = r.packs.get(m.g);
    // How it stands with the colossus is counted here, and nobody else can say that it has fallen.
    if (!p || p.by !== s.id || m.g[0] === 'w') return;
    const by = Array.isArray(m.by) ? [...new Set(m.by)].filter((id) => p.who.has(id)) : [];
    const out = JSON.stringify({ t: 'fell', g: m.g, n: m.n, by });
    for (const id of p.who) if (id !== s.id) r.here.get(id)?.link.send(out);
    if (r.rift && m.g === `e${r.rift.id}`) for (const id of by) r.rift.by.add(id);
    const boss = plain(m.boss, 40);
    // Those who answer the bells of the pagoda are nobody's news.
    if (!boss || !by.length || m.g[0] === 't') return;
    r.news(`${list(by.map((id) => r.souls.get(id)?.name).filter(Boolean))} overcame ${boss}`, 'gold');
    for (const q of new Set(by.map((id) => r.sects.get(r.souls.get(id)?.sect)).filter(Boolean))) {
      q.renown += 15;
      r.sectTold(q);
    }
  },
  /** The last of a pack is down. */
  clear(r, s, m) {
    const p = r.packs.get(m.g);
    if (!p || p.by !== s.id) return;
    if (r.rift && m.g === `e${r.rift.id}`) return r.riftOver(true);
    p.back = r.now() + (whole(m.sec, 10, 1200) ?? 75) * 1000;
    r.packTold(p);
  },

  /** The climb up the Frozen Pagoda: the first bell, and every floor that is cleared. */
  tower(r, s, m) {
    const n = whole(m.n, 1, 999);
    if (!n) return;
    if (m.k === 'start') {
      // Somebody is up there still. A climb that was cut off before it began leaves nothing behind.
      if (r.climbs.has(s.id) && r.packs.get(`t${s.id}`)?.who.size) return;
      r.climbs.set(s.id, n);
      return r.climbTold(s.id, { k: 'call', n });
    }
    const p = r.packs.get(m.g), lead = Number(String(m.g).slice(1));
    if (m.k !== 'clear' || !p || p.by !== s.id || !r.climbs.has(lead)) return;
    r.climbs.set(lead, n + 1);
    for (const id of p.who) if (id !== s.id) r.to(id, { t: 'tower', k: 'clear', by: lead, n });
    r.climbTold(lead, { k: 'call', n: n + 1 });
  },

  /** Bouts in the ring, and blows struck at the colossus. */
  week(r, s, m) {
    r.week.hear(s, m);
  },

  // Duels
  spar(r, s, m) {
    if (!s.spar) return;
    if (m.k === 'end') r.sparOver(s, m.why === 'far' ? 'far' : 'beaten');
    else if (m.k === 'hit' && Array.isArray(m.a) && m.a.length <= 6) r.to(s.spar, { t: 'spar', k: 'hit', a: m.a });
  },

  // Sects
  sects(r, s) {
    const master = (q) => r.souls.get(Number(Object.keys(q.all).find((id) => q.all[id].rank === 'master')))?.name ?? '';
    r.to(s.id, { t: 'sects', l: [...r.sects.values()].sort((a, b) => r.might(b) - r.might(a)).slice(0, 60).map((q) => ({ id: q.id, name: q.name, renown: q.renown, might: r.might(q), palace: !!q.palace, notice: q.notice, n: Object.keys(q.all).length, halls: Object.values(q.lv).filter(Boolean).length, master: master(q), asked: q.asks.includes(s.id) })) });
  },
  sect(r, s, m) {
    const me = s.soul;
    if (m.k === 'found') {
      const name = plain(m.name, 40), { paid, at, back } = place(r, s, m);
      const why = me.sect ? 'You belong to a sect already' : !SECT.test(name) ? 'A sect needs a name of 3 to 26 letters' : r.sectNamed(name) ? 'Another sect bears that name' : misplaced(r, at, paid, m.rough);
      if (why) return back(why);
      const d = r.raise(me, name, at);
      r.sectTold(d, 'found');
      r.show(s.id);
      return r.news(`${me.name} has founded ${name}`, 'gold');
    }
    if (m.k === 'join') {
      const q = r.sects.get(m.id);
      if (!q || me.sect) return;
      if (q.asks.includes(me.id)) return r.word(s.id, 'Your letter is there already');
      q.asks = [...q.asks, me.id].slice(-30);
      r.word(s.id, `Your letter is on its way to ${q.name}`, 'good');
      for (const [id, o] of Object.entries(q.all)) if (RANKS.indexOf(o.rank) > 1) r.word(Number(id), `${me.name} asks to join the sect`, 'good');
      return r.sectTold(q);
    }
    const q = r.sects.get(me.sect);
    if (!q) return;
    const mine = q.all[me.id], rank = RANKS.indexOf(mine.rank);
    // Only a real number: names such as `__proto__` must not reach the list.
    const other = whole(m.id, 1, 1e9) ? q.all[m.id] : undefined;
    if (m.k === 'leave') return r.sectOut(q, me.id);
    if (m.k === 'give') {
      const n = whole(m.n, 1, 1e7);
      if (!n || !Object.hasOwn(ITEMS, m.item) || ITEMS[m.item].pill) return;
      if (me.mark) return r.post(me.id, { [m.item]: n }, HELD);
      q.chest[m.item] = (q.chest[m.item] ?? 0) + n;
      mine.gave += Math.round(n * (m.item === 'stone' ? 1 : 6));
      return r.sectTold(q, 'gave');
    }
    // A job off the board. There are three a day, and more than that do nothing for a good name.
    if (m.k === 'task') {
      // The day is that of whoever did it, wherever they live. It only ever goes forward, so nobody has one twice.
      const now = Math.floor(r.now() / 86_400_000), day = whole(m.d, now - 1, now + 1) ?? now;
      if (day > (me.tasks?.day ?? 0)) me.tasks = { day, n: 0 };
      if (me.tasks.n >= 3 || day < me.tasks.day) return;
      me.tasks.n++;
      q.renown += 5;
      r.keep('souls', me);
      return r.sectTold(q);
    }
    if (m.k === 'build') return build(r, s, q, m, rank);
    if (m.k === 'settle') return settle(r, s, q, m, rank);
    if (rank < 2) return r.word(s.id, 'That is for the Sect Master and the elders', 'warn');
    if (m.k === 'yes' || m.k === 'no') {
      const o = r.souls.get(m.id);
      if (!o || !q.asks.includes(m.id)) return;
      q.asks = q.asks.filter((id) => id !== m.id);
      if (m.k === 'no' || o.sect || Object.keys(q.all).length >= SECTSIZE) return r.sectTold(q);
      r.sectJoin(q, o);
      if (!r.here.has(o.id)) r.post(o.id, {}, `${q.name} has taken you in`);
      return;
    }
    if (m.k === 'job') {
      if (!JOBS.some((j) => j.id === m.id) || (m.d !== 1 && m.d !== -1)) return;
      const idle = q.disciples - JOBS.reduce((n, j) => n + (q.jobs[j.id] ?? 0), 0);
      if (m.d > 0 && idle < 1) return;
      q.jobs[m.id] = Math.max(0, (q.jobs[m.id] ?? 0) + m.d);
      return r.sectTold(q);
    }
    if (m.k === 'beacon') return r.horns(q, 20_000);
    if (m.k === 'out' && other && RANKS.indexOf(other.rank) < rank) {
      r.word(m.id, `You have been sent away from ${q.name}`, 'warn');
      return r.sectOut(q, m.id);
    }
    if (rank < 3) return r.word(s.id, 'That is for the Sect Master', 'warn');
    if (m.k === 'notice') {
      q.notice = plain(m.x, 160);
      return r.sectTold(q);
    }
    if (m.k === 'rank' && other && m.id !== me.id && RANKS.includes(m.rank)) {
      other.rank = m.rank;
      if (m.rank === 'master') mine.rank = 'elder';
      r.word(m.id, m.rank === 'master' ? `You are Sect Master of ${q.name} now` : `Your standing in ${q.name} has changed`, 'gold');
      r.show(m.id);
      r.show(me.id);
      return r.sectTold(q);
    }
  },
  /** How the fight on a terrace stands, from the one who moves the demons there. */
  war(r, s, m) {
    const q = r.sects.get(s.soul.sect);
    const p = q && r.packs.get(`s${q.id}`);
    if (q?.war?.s !== 'fight' || p?.by !== s.id) return;
    if (m.k === 'end') r.warOver(q, !!m.won, [...p.who]);
    else if (m.k === 'now') for (const id of p.who) if (id !== s.id) r.to(id, { t: 'war', k: 'now', wave: whole(m.wave, 0, 9) ?? 1, left: whole(m.left, 0, 99) ?? 0, hp: Math.min(1, Math.max(0, Number(m.hp) || 0)) });
  },

  // The market of the players
  stalls(r, s) {
    r.to(s.id, { t: 'stalls', l: [...r.stalls.values()].sort((a, b) => b.at - a.at).slice(0, 80).map((q) => ({ id: q.id, item: q.item, n: q.n, price: q.price, mine: q.who === s.id, who: r.souls.get(q.who)?.name ?? 'Somebody' })) });
  },
  put(r, s, m) {
    const [n, price] = [whole(m.n, 1, 9999), whole(m.price, 1, 1e7)];
    if (!n || !Object.hasOwn(ITEMS, m.item) || m.item === 'stone') return;
    const back = (why) => {
      r.word(s.id, why, 'warn');
      r.post(s.id, { [m.item]: n }, 'Your goods are back in your bag');
    };
    if (s.soul.mark) return back(HELD);
    if (!price) return back('Name a price in whole spirit stones');
    if ([...r.stalls.values()].filter((q) => q.who === s.id).length >= STALLS) return back(`You can offer ${STALLS} things at a time`);
    const d = { id: r.fresh(r.stalls), who: s.id, item: m.item, n, price, at: r.now() };
    r.stalls.set(d.id, d);
    r.keep('stalls', d);
    HEARS.stalls(r, s);
  },
  buy(r, s, m) {
    const d = r.stalls.get(m.id), paid = whole(m.paid, 0, 1e7) ?? 0, mine = d?.who === s.id;
    // A stall may have got a new owner under an old number, so what was seen has to fit what is there.
    if (!d || (!mine && (paid !== d.price || m.item !== d.item || m.n !== d.n))) {
      r.word(s.id, 'Somebody else was quicker', 'warn');
      if (paid) r.post(s.id, { stone: paid }, 'Your spirit stones are back in your bag');
      return HEARS.stalls(r, s);
    }
    r.stalls.delete(d.id);
    r.shelf.stalls.put(d.id, null);
    r.post(s.id, { [d.item]: d.n }, mine ? 'You have taken your goods back' : `Bought from ${r.souls.get(d.who)?.name ?? 'somebody'}`);
    // The harbour keeps one stone in twenty.
    if (!mine) r.post(d.who, { stone: Math.max(1, Math.floor(d.price * 0.95)) }, `${s.soul.name} has bought your ${ITEMS[d.item].name}`);
    HEARS.stalls(r, s);
  },

  top(r, s) {
    const row = (q) => ({ id: q.id, name: q.name, level: q.level, wins: q.wins ?? 0, tower: q.tower ?? 0, title: q.title ?? '', life: q.life ?? 0, sect: r.sects.get(q.sect)?.name ?? '', on: r.here.has(q.id) });
    const souls = [...r.souls.values()];
    r.to(s.id, {
      t: 'top', path: souls.toSorted((a, b) => b.level - a.level || b.qi - a.qi).slice(0, 20).map(row), duel: souls.filter((q) => q.wins).sort((a, b) => b.wins - a.wins).slice(0, 10).map(row),
      tower: souls.filter((q) => q.tower).sort((a, b) => b.tower - a.tower || a.level - b.level).slice(0, 10).map(row),
      ring: r.week.rows().map(({ id, n }) => ({ ...row(r.souls.get(id)), bouts: n })), saint: r.week.d.saint,
      sects: [...r.sects.values()].sort((a, b) => r.might(b) - r.might(a)).slice(0, 10).map((q) => ({ name: q.name, renown: q.renown, might: r.might(q), palace: !!q.palace, n: Object.keys(q.all).length })),
    });
  },
  rose(r, s, m) {
    const k = whole(m.realm, 1, REALMS.length - 1);
    if (!k || k <= s.rose) return;
    s.rose = k;
    r.news(`${s.soul.name} has reached ${REALMS[k].name}`, 'gold');
  },
  /** An end to this life. The name is free again. */
  gone(r, s, m) {
    const me = s.soul;
    if (m.sure !== me.name) return;
    if (me.dao) HEARS.part(r, s, { k: 'dao' });
    for (const p of r.pupils(me.id)) {
      p.master = 0;
      r.keep('souls', p);
      r.show(p.id);
    }
    r.teamOut(me.id);
    if (me.sect) r.sectOut(r.sects.get(me.sect), me.id);
    for (const d of [...r.stalls.values()]) if (d.who === me.id) {
      r.stalls.delete(d.id);
      r.shelf.stalls.put(d.id, null);
    }
    // Their number may go to somebody new, who has asked nobody for anything and annoyed no one.
    for (const q of r.sects.values()) if (q.asks.includes(me.id)) {
      q.asks = q.asks.filter((id) => id !== me.id);
      r.sectTold(q);
    }
    for (const o of r.souls.values()) if (o.shut?.includes(me.id)) {
      o.shut = o.shut.filter((id) => id !== me.id);
      r.keep('souls', o);
    }
    me.mark = null;
    r.to(s.id, { t: 'no', why: 'gone' });
    r.souls.delete(me.id);
    r.names.delete(me.name.toLowerCase());
    r.week.forget(me.id);
    r.leave(s);
    r.shelf.souls.put(me.id, null);
    r.shelf.saves.put(me.id, null);
    s.link.close();
  },
};

/** Raises or mends a hall. What the chest does not hold, the builder has laid down out of their own bag: it comes with the message, and goes back if nothing is built. */
/** Goods that come with a wish, and only what there is. */
const goods = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([i, n]) => Object.hasOwn(ITEMS, i) && whole(n, 1, 1e7)));
/** Where somebody wants to settle, what they have paid, and how they get it back. */
function place(r, s, m) {
  const paid = goods(m.paid), a = m.at;
  const at = a && [a.x, a.z, a.h].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 4000) ? { x: Math.round(a.x), z: Math.round(a.z), h: Math.round(a.h * 10) / 10 } : null;
  return { paid, at, back(why) {
    r.word(s.id, why, 'warn');
    if (Object.keys(paid).length) r.post(s.id, paid, 'Nothing was built. Your goods are back in your bag');
  } };
}
/** Why a sect cannot settle there, or an empty string. What the ground is like only the player's own computer knows. */
function misplaced(r, at, paid, rough, own = null) {
  if (!at) return 'Look for a place first';
  const why = barred(at.x, at.z, [...r.sects.values()].filter((q) => q !== own && q.at).map((q) => q.at));
  if (why) return why;
  const cost = own && !own.at ? {} : siteCost(at, Number(rough) || 0, own ? Object.values(own.lv).reduce((a, b) => a + b, 0) : 0);
  return Object.entries(cost).every(([i, n]) => (paid[i] ?? 0) + (own?.chest[i] ?? 0) >= n) ? '' : 'That does not pay for the work';
}
/** A sect goes to stand somewhere else, with everything it has raised. */
function settle(r, s, q, m, rank) {
  const { paid, at, back } = place(r, s, m);
  const why = rank < 3 ? 'That is for the Sect Master' : q.war || r.wars.of(q.id) ? 'Not while the sect is under attack' : misplaced(r, at, paid, m.rough, q);
  if (why) return back(why);
  if (q.at) {
    const cost = siteCost(at, Number(m.rough) || 0, Object.values(q.lv).reduce((a, b) => a + b, 0));
    for (const [i, n] of Object.entries(cost)) {
      const rest = n - (paid[i] ?? 0);
      if (rest > 0 && !(q.chest[i] -= rest)) delete q.chest[i];
    }
  } else if (Object.keys(paid).length) r.post(s.id, paid, 'The first place costs nothing');
  // Whatever was coming for them does not know the way any more.
  r.packs.delete(`s${q.id}`);
  for (const o of r.here.values()) o.near.delete(`s${q.id}`);
  q.at = at;
  q.next = Math.max(q.next, r.now() + FIRST);
  r.sectTold(q, 'settle');
  r.landsTold();
  r.news(`${q.name} has settled in a new place`, 'gold');
}
function build(r, s, q, m, rank) {
  const me = s.soul;
  const paid = goods(m.paid);
  const back = (why) => {
    r.word(s.id, why, 'warn');
    if (Object.keys(paid).length) r.post(s.id, paid, 'Nothing was built. Your goods are back in your bag');
  };
  if (rank < 2) return back('That is for the Sect Master and the elders');
  const b = BUILDINGS.find((o) => o.id === m.id);
  if (!b) return back('There is no such hall');
  const lv = q.lv[b.id] ?? 0, mend = !!q.broken[b.id];
  if (!mend && lv >= MAX_BUILDING) return back('Fully raised');
  if (!mend && b.id !== 'hall' && lv >= (q.lv.hall ?? 0)) return back(`Needs Sect Hall level ${lv + 1}`);
  if (!mend && b.id === 'hall' && realmOf(me.level) < lv) return back(`Needs ${REALMS[lv].name}`);
  const cost = raiseCost(b.id, lv, mend);
  if (!Object.entries(cost).every(([i, n]) => (q.chest[i] ?? 0) + (paid[i] ?? 0) >= n)) return back('The sect cannot pay for that yet');
  for (const [i, n] of Object.entries(paid)) {
    q.all[me.id].gave += Math.round(n * (i === 'stone' ? 1 : 6));
    q.chest[i] = (q.chest[i] ?? 0) + n;
  }
  for (const [i, n] of Object.entries(cost)) if (!(q.chest[i] -= n)) delete q.chest[i];
  if (mend) delete q.broken[b.id];
  else {
    q.lv[b.id] = lv + 1;
    q.renown += 10;
  }
  r.sectTold(q, `${mend ? 'mend' : 'raise'}:${b.id}`);
}
