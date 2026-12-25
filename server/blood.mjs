// Players who kill players: who may strike whom, whose fault it was, what a fall costs, and the hunt that Heaven calls when somebody has killed too often.
// Each player's own computer says how hard they struck, and the one who was struck says when they fell. What follows from it is settled here.
import { ANSWER, FADE, FLED, gap, GUILT, HUNT, LAST, LONGEST, MORE, MOST, REACH, SHARE, SHIELD, weight } from '../src/data/blood.ts';
import { ITEMS, REALMS, STAGES } from '../src/data/content.ts';
import { haven } from '../src/world/layout.ts';
import { dist, list, POSE, realmOf } from './realm.mjs';

const strength = (level) => `${REALMS[realmOf(level)].name}, ${STAGES[level % 4]}`;
/** Whole things out of a bag, so large a part of each kind. */
const goods = (save, part) => Object.fromEntries(Object.entries(save?.items ?? {}).filter(([i, n]) => Object.hasOwn(ITEMS, i) && Number.isFinite(n)).map(([i, n]) => [i, Math.min(1e7, Math.floor(n * part))]).filter(([, n]) => n > 0));

export class Blood {
  constructor(realm) {
    this.r = realm;
    /** Two who fight, by both their numbers: who began it, and when the last blow fell. Nobody began it if the other was fair game. */
    this.feuds = new Map();
    /** Those who have left in the middle of a fight, by their number: the seat they had, and until when they may come back to it. */
    this.fled = new Map();
    this.hunting = false;
  }
  /** What everybody may know about somebody. */
  card(s) {
    const now = this.r.now();
    return { sin: s.sin ?? 0, kills: s.kills ?? 0, hunted: !!s.mark, wild: (this.r.here.get(s.id)?.wild ?? 0) > now, shield: (s.shield ?? 0) > now };
  }
  feud(a, b) {
    const k = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
    const f = this.feuds.get(k);
    return { k, f: f && this.r.now() - f.at < ANSWER ? f : null };
  }
  /** Whether the first has been struck by the second a short while ago. */
  hurtBy(a, b, ms = ANSWER) {
    return this.r.now() - (a.struck.get(b.id) ?? -Infinity) < ms;
  }
  /** What binds two people, so that no blade of theirs finds the other. */
  bond(a, b) {
    const [x, y] = [a.soul, b.soul];
    if (a.team && a.team === b.team) return 'travels with you';
    if (x.dao === y.id) return 'is your Dao partner';
    if (x.master === y.id) return 'is your master';
    if (y.master === x.id) return 'is your disciple';
    return x.sect && x.sect === y.sect ? 'belongs to your sect' : '';
  }
  /** Why one may not strike the other, or nothing. */
  bar(a, b) {
    const { name, mark, shield } = b.soul;
    const bond = this.bond(a, b);
    if (bond) return `${name} ${bond}`;
    if (a.spar || b.spar) return 'A duel is between two';
    if (dist(a.pose, b.pose) > REACH) return `${name} is too far away`;
    // In a war between their sects neither rest nor a shield helps, only a town.
    if (this.r.wars.between(a.soul, b.soul)) {
      const safe = haven(a.pose[0], a.pose[2]) ?? haven(b.pose[0], b.pose[2]);
      return safe ? `Nobody draws blood in ${safe.name}` : '';
    }
    // Heaven leaves its prey no refuge, and whoever has been struck may always answer.
    if (mark || this.hurtBy(a, b)) return '';
    const town = haven(a.pose[0], a.pose[2]) ?? haven(b.pose[0], b.pose[2]);
    if (town) return `Nobody draws blood in ${town.name}`;
    if (shield > this.r.now()) return `${name} has only just come back from death. Heaven shields them`;
    // Looking away in the middle of a fight saves nobody.
    if (b.away && b.wild < this.r.now() && !this.hurtBy(b, a, 15_000)) return `${name} is resting`;
    return '';
  }

  blow(a, m) {
    const { r } = this;
    const now = r.now(), b = r.here.get(m.to), [part, flags] = Array.isArray(m.a) ? m.a : [];
    if (!b || b === a || !Number.isFinite(part)) return;
    if (part < 0) {
      // A blow turned back: whoever made it stumbles.
      if (this.hurtBy(a, b, 3000)) r.to(b.id, { t: 'blow', by: a.id, a: [-1, 0] });
      return;
    }
    const why = this.bar(a, b);
    if (why) {
      if (now - a.warned > 3000) {
        a.warned = now;
        r.word(a.id, why, 'warn');
      }
      return;
    }
    const [x, y] = [a.soul, b.soul];
    const n = Math.min(MOST, part * gap(x.level, y.level, y.mark ? 1 : x.mark ? -1 : 0));
    if (!(n > 0)) return;
    let { k, f } = this.feud(a, b);
    // War is nobody's murder.
    const war = r.wars.between(x, y);
    if (!f && !war) this.feuds.set(k, (f = { by: y.mark || b.wild > now ? 0 : a.id, at: now }));
    if (f) f.at = now;
    const calm = a.wild <= now, shielded = x.shield > now;
    if (f?.by === a.id && !war) a.wild = now + ANSWER;
    // Whoever strikes has no more need of a shield.
    x.shield = 0;
    if (shielded || (calm && a.wild > now)) r.show(a.id);
    // Whoever struck last stands last.
    b.struck.delete(a.id);
    b.struck.set(a.id, now);
    if (y.mark) y.mark.hits[a.id] = (y.mark.hits[a.id] ?? 0) + n;
    r.to(b.id, { t: 'blow', by: a.id, a: [Math.round(n * 1e4) / 1e4, flags & 3] });
  }

  /** Somebody has fallen. If another player's blade was the last to touch them, it was that player's doing. */
  slain(seat, fled = false) {
    const { r } = this;
    const now = r.now();
    const last = [...seat.struck].at(-1);
    if (!last || (now - last[1] > LAST && !fled) || now - seat.fell < 4000) return;
    seat.fell = now;
    seat.struck.clear();
    const x = seat.soul, k = r.souls.get(last[0]);
    if (!k) return;
    const war = !x.mark && r.wars.between(x, k);
    if (war) {
      seat.wild = 0;
      return r.wars.slain(war, x, k);
    }
    k.kills = (k.kills ?? 0) + 1;
    const pair = this.feud(seat, k);
    this.feuds.delete(pair.k);
    seat.wild = 0;
    if (x.mark) return this.judged(x, k);
    const took = goods(r.shelf.saves.read(x.id), SHARE);
    x.shield = now + SHIELD;
    this.fate(x, { lose: took, by: k.name });
    r.show(x.id);
    const guilty = pair.f?.by === k.id;
    r.news(`${k.name} has slain ${x.name}${guilty ? '' : pair.f?.by === x.id ? ', who struck first' : ''}`, 'bad');
    r.post(k.id, took, Object.keys(took).length ? `You take a tenth of what ${x.name} carried` : `${x.name} carried nothing worth taking`);
    r.keep('souls', k);
    if (guilty) this.sin(k, weight(k.level, x.level));
  }
  /** Somebody leaves the world. Lines break, and pages are loaded again: in the middle of a fight they have a moment to come back. */
  left(seat) {
    const { r } = this;
    const last = [...seat.struck].at(-1);
    if (!last || r.now() - last[1] > LAST) return;
    this.fled.set(seat.id, { seat, until: r.now() + FLED });
    if (r.here.has(last[0])) r.word(last[0], `${seat.soul.name} has left in the middle of the fight. If they stay away it counts as their death`, 'warn');
  }
  /** They are back in time, and the fight goes on where it was. */
  back(seat) {
    const q = this.fled.get(seat.id);
    if (!q) return;
    this.fled.delete(seat.id);
    [seat.struck, seat.wild, seat.fell] = [q.seat.struck, q.seat.wild, q.seat.fell];
  }
  sin(k, n) {
    const { r } = this;
    k.sin = (k.sin ?? 0) + n;
    k.cool = FADE;
    if (k.mark) {
      k.mark.left = Math.min(LONGEST, k.mark.left + MORE);
      r.word(k.id, 'Heaven will watch you for two minutes more', 'bad');
    } else if (k.sin >= GUILT) return this.wrath(k);
    else r.word(k.id, `${n > 1 ? 'Killing the weak weighs twice. ' : ''}Blood guilt ${k.sin} of ${GUILT}. At ${GUILT}, Heaven will hunt you`, 'bad');
    r.keep('souls', k);
    r.show(k.id);
  }
  /** A good deed makes up for one murder. */
  atone(s) {
    if (!s.sin || s.mark) return;
    s.sin--;
    this.r.keep('souls', s);
    this.r.show(s.id);
    this.r.word(s.id, s.sin ? `Heaven forgives you one murder. Blood guilt ${s.sin} of ${GUILT}` : 'Heaven forgives you. Your hands are clean', 'good');
  }

  // The hunt -----------------------------------------------------------------------------
  /** Heaven has seen enough: from now on everybody knows where they are. */
  wrath(s) {
    const { r } = this;
    s.mark = { left: HUNT, hits: {} };
    r.keep('souls', s);
    const seat = r.here.get(s.id);
    if (seat?.spar) r.sparOver(seat, 'left');
    r.show(s.id);
    r.all({ t: 'doom', k: 'begin', id: s.id, name: s.name, level: s.level });
    r.news(`The Heavenly Dao hunts ${s.name}, who has killed too often. For ten minutes everybody can see where they are. Whoever slays them takes what they carry, and their realm if it is higher`, 'bad');
    this.tell();
  }
  /** Whoever Heaven hunted is dead. Those who fought share what was in the bag, and the one who did most of it takes the realm. */
  judged(x, k) {
    const { r } = this;
    const hits = { ...x.mark.hits };
    hits[k.id] ??= 0.01;
    const hunters = Object.entries(hits).map(([id, n]) => ({ s: r.souls.get(Number(id)), n })).filter((q) => q.s && q.s !== x).sort((a, b) => b.n - a.n);
    const all = hunters.reduce((n, q) => n + q.n, 0);
    const save = r.shelf.saves.read(x.id), bag = goods(save, 1);
    const heir = hunters.find((q) => q.s.level < x.level)?.s ?? null;
    const was = { level: x.level, qi: save?.qi ?? 0 };
    x.mark = null;
    x.sin = 0;
    x.shield = r.now() + SHIELD;
    const shares = hunters.map((q) => ({ s: q.s, items: Object.fromEntries(Object.entries(bag).map(([i, n]) => [i, Math.floor((n * q.n) / all + 1e-6)])) }));
    // What cannot be divided goes to whoever struck last.
    const last = shares.find((q) => q.s === k);
    for (const i of Object.keys(bag)) last.items[i] += bag[i] - shares.reduce((n, q) => n + q.items[i], 0);
    if (heir) {
      // One rises to where the other stood, and the other falls to where the first came from: no strength comes out of nothing.
      const mine = { level: heir.level, qi: r.shelf.saves.read(heir.id)?.qi ?? 0 };
      this.fate(heir, { ...was, from: x.name });
      this.fate(x, { lose: bag, ...mine, by: k.name, heir: heir.name });
      if (!r.here.has(heir.id)) r.post(heir.id, {}, `The cultivation of ${x.name} is yours: ${strength(was.level)}`);
    } else this.fate(x, { lose: bag, by: k.name });
    for (const q of shares) {
      const items = Object.fromEntries(Object.entries(q.items).filter(([, n]) => n > 0));
      if (Object.keys(items).length) r.post(q.s.id, items, `${hunters.length > 1 ? 'Your share of' : 'You take'} everything ${x.name} carried`);
      r.keep('souls', q.s);
    }
    r.show(x.id);
    r.all({ t: 'doom', k: 'slain', id: x.id, name: x.name, by: k.id, who: list(hunters.map((q) => q.s.name)), heir: heir && { id: heir.id, name: heir.name, level: heir.level } });
    r.news(`Heaven's hunt is over: ${list(hunters.map((q) => q.s.name))} brought down ${x.name}${heir ? `, and ${heir.name} has taken their cultivation: ${strength(heir.level)}` : ''}`, 'gold');
    this.tell();
  }
  /** They have lived through it, and are clean again. */
  outlived(s) {
    const { r } = this;
    s.mark = null;
    s.sin = 0;
    r.keep('souls', s);
    r.show(s.id);
    r.all({ t: 'doom', k: 'over', id: s.id, name: s.name });
    r.news(`${s.name} has outlived the wrath of Heaven`, 'gold');
  }
  /** Changes what somebody has become, in the realm's own book. Their game does the same when it hears of it, and what it had written down before no longer counts. */
  fate(s, m) {
    const { r } = this;
    s.fate = (s.fate ?? 0) + 1;
    const save = r.shelf.saves.read(s.id);
    if (save) {
      for (const [i, n] of Object.entries(m.lose ?? {})) save.items[i] = Math.max(0, save.items[i] - n);
      if (m.level !== undefined) [save.realm, save.stage, save.qi] = [realmOf(m.level), m.level % 4, m.qi];
      save.fate = s.fate;
      r.shelf.saves.put(s.id, save);
    }
    const seat = r.here.get(s.id);
    if (m.level !== undefined) {
      [s.level, s.qi] = [m.level, m.qi];
      if (seat) seat.rose = realmOf(m.level);
      r.show(s.id);
      const t = seat && r.teams.get(seat.team);
      if (t) r.teamTold(t);
    }
    r.keep('souls', s);
    r.to(s.id, { t: 'fate', f: s.fate, ...m });
  }

  /** Where those are whom Heaven hunts, for everybody. */
  tell() {
    const l = [...this.r.here.values()].filter((s) => s.soul.mark && s.pose).map((s) => [s.id, Math.round(s.soul.mark.left), ...s.pose.slice(0, 3).map(Math.round), s.pose[POSE.hp]]);
    if (l.length || this.hunting) this.r.all({ t: 'marks', l });
    this.hunting = l.length > 0;
  }
  /** Once a second. Time passes for them only while they are in the world: nobody sleeps through a hunt, nor through their guilt. */
  second(dt) {
    const { r } = this;
    const now = r.now();
    for (const [k, f] of this.feuds) if (now - f.at > ANSWER) this.feuds.delete(k);
    for (const [id, q] of this.fled) if (q.until <= now) {
      this.fled.delete(id);
      if (!r.souls.has(id)) continue;
      const by = r.souls.get([...q.seat.struck.keys()].at(-1));
      this.slain(q.seat, true);
      if (by) r.post(id, {}, `You left in the middle of a fight. ${by.name} has slain you`);
    }
    for (const seat of r.here.values()) {
      const s = seat.soul;
      if (seat.wild && seat.wild <= now) {
        seat.wild = 0;
        r.show(s.id);
      }
      if (s.shield && s.shield <= now) {
        s.shield = 0;
        r.keep('souls', s);
        r.show(s.id);
      }
      if (!seat.pose) continue;
      if (s.mark) {
        s.mark.left -= dt;
        if (s.mark.left <= 0) this.outlived(s);
        else r.keep('souls', s);
      } else if (s.sin && (s.cool = (s.cool ?? FADE) - dt) <= 0) {
        s.cool = FADE;
        this.atone(s);
      }
    }
    this.tell();
  }
}
