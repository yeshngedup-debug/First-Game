// Wars between sects: who may declare one, how the fight for a heart goes, what the winner takes, and who lives in the Sky Palace.
import { ABSENT, BATTLE, heartAt, heartOf, MUSTER, NEAR, NEWBORN, RATE, RENOWN_LOST, RENOWN_WON, ROUT, SKYSEAT, SPOILS, STAKE, TOLL, TRUCE, WORTHY } from '../src/data/war.ts';
import { RANKS } from './realm.mjs';

const far = (g, p) => Math.hypot(g.x - p[0], g.h - p[1], g.z - p[2]);

export class Wars {
  constructor(realm) {
    this.r = realm;
    this.all = new Map();
    /** Two sects by both their numbers, and until when they leave each other in peace. */
    this.truces = new Map();
    this.told = false;
  }
  key(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  }
  /** The war a sect is in, if any. */
  of(id) {
    for (const w of this.all.values()) if (w.a === id || w.b === id) return w;
    return null;
  }
  /** Whether two people stand against each other in a battle just now. */
  between(x, y) {
    const w = x.sect && y.sect && x.sect !== y.sect && this.of(x.sect);
    return w && w.s === 'battle' && (w.a === y.sect || w.b === y.sect) ? w : null;
  }
  /** Where the heart hangs that is fought over. */
  ground(w) {
    return heartAt(this.r.sects.get(w.b)?.at ?? null, w.palace);
  }
  up(q) {
    return Object.keys(q.all).some((id) => this.r.here.get(Number(id))?.pose);
  }
  get holder() {
    return [...this.r.sects.values()].find((q) => q.palace) ?? null;
  }
  /** The strongest sect there is. Of two that are equal, the older. */
  get strongest() {
    return [...this.r.sects.values()].sort((a, b) => this.r.might(b) - this.r.might(a) || a.born - b.born)[0] ?? null;
  }

  // Beginning ------------------------------------------------------------------------------
  hear(seat, m) {
    const { r } = this;
    const q = r.sects.get(seat.soul.sect);
    if (m.k === 'hit') return this.hit(seat, m);
    if (m.k === 'claim') return this.claim(seat, q);
    if (m.k !== 'declare') return;
    const o = r.sects.get(m.id), paid = Number.isInteger(m.paid) && m.paid > 0 ? Math.min(m.paid, STAKE) : 0;
    const why = this.barred(seat, q, o, !!m.palace, paid);
    if (why) {
      r.word(seat.id, why, 'warn');
      if (paid) r.post(seat.id, { stone: paid }, 'No war was declared. Your spirit stones are back in your bag');
      return;
    }
    const rest = STAKE - paid;
    if (rest && !(q.chest.stone -= rest)) delete q.chest.stone;
    const w = { id: r.id(), a: q.id, b: o.id, s: 'muster', until: r.now() + MUSTER, palace: !!m.palace, max: heartOf(o), hp: 1, ka: 0, kb: 0, seen: r.now(), hands: new Map() };
    this.all.set(w.id, w);
    r.sectTold(q);
    r.all({ t: 'siege', k: 'declare', w: this.show(w), a: q.name, b: o.name });
    r.news(`${q.name} has declared war on ${o.name}${w.palace ? ', for the Sky Palace' : ''}. The fighting begins in two minutes`, 'bad');
    this.tell();
  }
  /** Why no war can be declared, or nothing. */
  barred(seat, q, o, palace, paid) {
    const { r } = this;
    const now = r.now();
    if (!q) return 'Only a sect can go to war';
    if (RANKS.indexOf(q.all[seat.id]?.rank) < 2) return 'That is for the Sect Master and the elders';
    if (!o || o === q) return 'There is no such sect';
    if (this.of(q.id)) return 'Your sect is at war already';
    if (this.of(o.id)) return `${o.name} is at war already`;
    if (palace && !o.palace) return `${o.name} does not hold the Sky Palace`;
    if (!palace && !o.at) return `${o.name} has no ground to fight over`;
    if (!palace && now - o.born < NEWBORN) return `${o.name} is too young. Give them half an hour`;
    const peace = (this.truces.get(this.key(q.id, o.id)) ?? 0) - now;
    if (peace > 0) return `There is a truce between you for ${Math.ceil(peace / 60_000)} more minutes`;
    if (!this.up(o)) return `Nobody of ${o.name} is in the world. There is no honour in that`;
    if (q.war || o.war) return 'Not while demons are attacking';
    return (q.chest.stone ?? 0) + paid >= STAKE ? '' : `A declaration of war takes ${STAKE} spirit stones`;
  }

  // Fighting -------------------------------------------------------------------------------
  /** Somebody strikes the enemy's heart. Their computer says how hard, and nobody is believed more than so much in a second. */
  hit(seat, m) {
    const w = this.of(seat.soul.sect), now = this.r.now();
    const at = w && this.ground(w);
    if (!at || w.s !== 'battle' || w.a !== seat.soul.sect || !seat.pose || far(at, seat.pose) > NEAR || !Number.isFinite(m.n) || m.n <= 0) return;
    const h = w.hands.get(seat.id) ?? { fuel: RATE * 2, at: now };
    h.fuel = Math.min(RATE * 2, h.fuel + ((now - h.at) / 1000) * RATE);
    h.at = now;
    const n = Math.min(m.n, h.fuel);
    h.fuel -= n;
    w.hands.set(seat.id, h);
    w.hp -= n / w.max;
    if (w.hp <= 0) this.over(w, true);
  }
  /** Somebody has fallen to the other side. Nobody carries guilt for it, and nobody loses what they carry. */
  slain(w, x, k) {
    const mine = k.sect === w.a;
    if (mine) w.ka++;
    else w.kb++;
    w.hp = Math.min(1, w.hp + (mine ? -TOLL : TOLL));
    this.r.all({ t: 'siege', k: 'fell', id: x.id, by: k.id, who: x.name, name: k.name, a: w.a, b: w.b });
    if (w.hp <= 0) this.over(w, true);
    else this.tell();
  }
  /** `won`: the attackers have done it. */
  over(w, won, why = '') {
    const { r } = this;
    if (!this.all.delete(w.id)) return;
    const now = r.now();
    this.truces.set(this.key(w.a, w.b), now + TRUCE);
    const [a, b] = [r.sects.get(w.a), r.sects.get(w.b)];
    const [win, lose] = won ? [a, b] : [b, a];
    let took = {}, hit = null, glory = false;
    if (win) {
      const worthy = lose && r.might(lose) >= r.might(win) * WORTHY;
      win.renown += RENOWN_WON;
      win.chest.stone = (win.chest.stone ?? 0) + STAKE;
      if (worthy) {
        glory = true;
        win.glory = (win.glory ?? 0) + 1;
      }
    }
    if (lose) {
      lose.renown = Math.max(0, lose.renown - RENOWN_LOST);
      if (won && win) {
        took = Object.fromEntries(Object.entries(lose.chest).map(([i, n]) => [i, Math.floor(n * SPOILS)]).filter(([, n]) => n > 0));
        for (const [i, n] of Object.entries(took)) {
          win.chest[i] = (win.chest[i] ?? 0) + n;
          if (!(lose.chest[i] -= n)) delete lose.chest[i];
        }
        if (!w.palace) {
          const up = Object.keys(lose.lv).filter((i) => i !== 'hall' && lose.lv[i] > 0 && !lose.broken[i]);
          if (up.length) lose.broken[(hit = up[Math.floor(Math.random() * up.length)])] = true;
        }
      }
    }
    if (won && win && w.palace) {
      if (lose) delete lose.palace;
      win.palace = win.last = now;
    }
    const [x, y] = [win?.name ?? 'Nobody', lose?.name ?? 'a sect that is no more'];
    r.all({ t: 'siege', k: 'end', id: w.id, a: w.a, b: w.b, won, win: x, lose: y, palace: w.palace, took, hit, glory, why, ka: w.ka, kb: w.kb });
    r.news(won ? (w.palace ? `${x} has taken the Sky Palace from ${y}` : `${x} has broken the heart of ${y} and carries off a quarter of its chest`) : `${x} has held its ground against ${y}${why ? `: ${why}` : ''}`, 'gold');
    for (const q of [win, lose]) if (q) r.sectTold(q);
    r.landsTold();
    this.tell();
  }

  // The Sky Palace ---------------------------------------------------------------------------
  claim(seat, q) {
    const { r } = this;
    const no = (x) => r.word(seat.id, x, 'warn');
    if (!q) return no('The Sky Palace is for sects');
    if (RANKS.indexOf(q.all[seat.id]?.rank) < 2) return no('That is for the Sect Master and the elders');
    const { holder, strongest } = this;
    if (holder === q) return no('The Sky Palace is yours already');
    if (holder) return no(`${holder.name} holds the Sky Palace. Only a war can take it from them`);
    if (strongest !== q) return no(`The palace opens only to the strongest sect. That is ${strongest.name}, with a might of ${r.might(strongest)}. Yours is ${r.might(q)}`);
    if (!seat.pose || far(SKYSEAT, seat.pose) > NEAR) return no('Stand before the heart of the palace');
    q.palace = q.last = r.now();
    r.keep('sects', q);
    r.all({ t: 'siege', k: 'claim', id: q.id, name: q.name });
    r.news(`${q.name}, the strongest sect under heaven, has taken the Sky Palace as its seat`, 'gold');
    r.sectTold(q);
    r.landsTold();
  }

  // Telling, and the passing of time -----------------------------------------------------------
  show(w) {
    return { id: w.id, a: w.a, b: w.b, s: w.s, left: Math.max(0, w.until - this.r.now()), hp: Math.max(0, Math.round(w.hp * 1000) / 1000), palace: w.palace, ka: w.ka, kb: w.kb };
  }
  list() {
    return [...this.all.values()].map((w) => this.show(w));
  }
  tell() {
    const l = this.list();
    if (l.length || this.told) this.r.all({ t: 'wars', l });
    this.told = l.length > 0;
  }
  /** Once a second. */
  second(dt) {
    const { r } = this;
    const now = r.now();
    for (const [k, t] of this.truces) if (t <= now) this.truces.delete(k);
    for (const w of [...this.all.values()]) {
      const [a, b] = [r.sects.get(w.a), r.sects.get(w.b)];
      if (!a || !b) {
        this.over(w, !b && !!a, 'the other sect is no more');
        continue;
      }
      if (this.up(a)) w.seen = now;
      if (w.s === 'muster' && now >= w.until) {
        Object.assign(w, { s: 'battle', until: now + BATTLE, max: heartOf(b) });
        r.all({ t: 'siege', k: 'start', w: this.show(w), a: a.name, b: b.name });
      } else if (w.s === 'battle' && now >= w.until) this.over(w, false);
      else if (now - w.seen > ROUT) this.over(w, false, 'the attackers have left the world');
    }
    for (const q of r.sects.values()) if (q.palace) {
      if (this.up(q)) {
        // Written down now and then, so that a server that starts again knows how long they have been away.
        if (now - (q.last ?? 0) > 60_000) {
          q.last = now;
          r.keep('sects', q);
        }
      } else if (now - (q.last ?? q.palace) > ABSENT && !this.of(q.id)) {
        delete q.palace;
        r.keep('sects', q);
        r.news(`${q.name} has left the Sky Palace empty for three days. It is open to the strongest sect again`, 'gold');
        r.landsTold();
      }
    }
    if (this.all.size || this.told) this.tell();
  }
}
