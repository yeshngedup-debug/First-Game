import { bus } from '../core/state';
import { GUILT } from '../data/blood';
import type { Land } from '../data/sects';
import { STAKE } from '../data/war';
import type { Act } from '../core/keys';
import { clamp, fmt } from '../core/math';
import { ITEMS, PENDANT, rankOf, REALMS, STAGES, WORTH } from '../data/content';
import type { Game } from '../game';
import type { Fellow } from '../net/fellow';
import { RANK_NAMES, type AskKind, type Card, type Offer, type Rank, type Said } from '../net/realm';
import type { Choice } from '../systems/partners';
import { icon } from './icons';
import { brush } from './ink';
import { clock, css, el, esc, flag, put, SEALS, show, text, type UI } from './ui';

type Channel = 'world' | 'near' | 'team' | 'sect' | 'to';
const CHANNELS: Record<Channel, string> = { world: 'World', near: 'Nearby', team: 'Team', sect: 'Sect', to: 'Private' };
const ASKED: Record<AskKind, (o: Offer) => string> = {
  team: (o) => `${o.name} would travel with you`,
  sect: (o) => `${o.name} invites you into ${o.sect}`,
  dao: (o) => `${o.name} holds out twin jade pendants. Will you walk one path as Dao partners?`,
  pupil: (o) => `${o.name} would take you as a disciple`,
  master: (o) => `${o.name} asks to become your disciple`,
  spar: (o) => `${o.name} challenges you to a duel`,
};
const RANKS: Rank[] = ['outer', 'inner', 'elder', 'master'];
/** Realm and stage in words. */
export const strength = rankOf;
const seal = (level: number) => {
  const r = Math.min(REALMS.length - 1, level >> 2);
  return `<span class="pic seal" style="color:${REALMS[r].color}">${brush(SEALS[r])}</span>`;
};
const button = (label: string, a: string, v = '', n = 0, look: 'hot' | 'off' | '' = '') => `<button class="act ${look === 'hot' ? 'hot' : 'quiet'}" data-a="${a}" data-v="${esc(v)}" data-n="${n}" ${look === 'off' ? 'disabled' : ''}>${label}</button>`;
/** Pages of the scroll that belong to the others. */
export type Page = 'here' | 'ties' | 'sects' | 'top';

/** Everything on the screen that has to do with other players: what they say, who travels along, what they ask, and the pages about them. */
export class Society {
  writing = false;
  private c: Channel = 'world';
  private to: { id: number; name: string } | null = null;
  private chat = el('section', 'chat off', '<ol></ol><label class="entry off"><b></b><input type="text" maxlength="200" autocomplete="off" spellcheck="false" aria-label="Say something" /></label>');
  private lines = this.chat.querySelector('ol')!;
  private entry = this.chat.querySelector<HTMLElement>('.entry')!;
  private field = this.chat.querySelector('input')!;
  private team = el('ul', 'mates off');
  private asks = el('div', 'offers');
  private signs = el('div', 'signs');
  /** Over whoever Heaven hunts, wherever they are. */
  private hunted: HTMLElement[] = [];
  private torn = el('div', 'torn off', 'The line to the realm is broken. It is being mended');
  private met: Fellow | null = null;
  private due = 0;
  /** What a second click on the same button would do. */
  private armed = '';
  private asked = { sects: -1e9, stalls: -1e9, top: -1e9 };
  private wares = '';
  private went = 0;

  constructor(private g: Game, private ui: UI) {
    ui.hud.append(this.chat, this.team, this.asks);
    ui.hud.querySelector('.luopan')!.append(this.signs);
    ui.hud.querySelector('.top')!.prepend(this.torn);
    this.field.addEventListener('keydown', (e) => {
      if (e.isComposing || e.code === 'Escape') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        const all = this.channels;
        this.c = all[(all.indexOf(this.c) + (e.shiftKey ? all.length - 1 : 1)) % all.length];
      } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        this.speak(this.field.value.trim());
        this.close();
      }
    });
    this.field.addEventListener('blur', () => this.close());
  }

  // Words ------------------------------------------------------------------------------
  private get channels() {
    const { realm } = this.g;
    const all: Channel[] = ['world', 'near'];
    if (realm.team.all.length > 1) all.push('team');
    if (realm.me.sect) all.push('sect');
    if (this.to) all.push('to');
    return all;
  }
  open(c: Channel = this.c, to = this.to) {
    const { g } = this;
    if (!g.realm.on || !g.started) return;
    [this.c, this.to, this.writing] = [c, to, true];
    if (!this.channels.includes(c)) this.c = 'world';
    // Whatever key was held when the writing began is let go.
    g.input.reset();
    this.field.value = '';
    show(this.entry, true);
    flag(this.chat, 'open', true);
    this.label();
    this.field.focus();
  }
  close() {
    if (!this.writing) return;
    this.writing = false;
    show(this.entry, false);
    flag(this.chat, 'open', false);
    this.field.blur();
  }
  private label() {
    text(this.entry.firstElementChild as HTMLElement, this.c === 'to' ? `To ${this.to?.name}` : CHANNELS[this.c]);
    put(this.entry, 'c', this.c, (c) => (this.entry.dataset.c = c));
  }
  private speak(x: string) {
    const { realm } = this.g;
    if (!x) return;
    const sign = /^\/(bow|wave|cheer)$/i.exec(x)?.[1].toLowerCase();
    if (sign) return this.sign(sign);
    if (!realm.live) return bus.emit('toast', 'Nobody can hear you until the line is mended', 'warn');
    realm.say(this.c, x, this.c === 'to' ? this.to?.id : undefined);
  }
  sign(k: string) {
    this.g.player.salute(k);
    this.g.realm.send({ t: 'sign', k });
  }
  /** One more line, wherever it comes from. Everything is written as plain text. */
  line(m: Said) {
    const { g, ui } = this;
    const mine = m.from === g.realm.id;
    const li = el('li', `c-${m.from === 0 ? 'news' : m.c} ${m.tone ?? ''}`);
    const add = (tag: string, x: string) => {
      const e = el(tag);
      e.textContent = x;
      li.append(e);
    };
    if (m.c !== 'news' && m.from) {
      add('i', CHANNELS[m.c]);
      add('b', m.c !== 'to' ? (m.name ?? '') : m.to ? `To ${m.toName}` : `${m.name} to you`);
      if (m.c === 'to' && !mine) {
        this.to = { id: m.from, name: m.name ?? '' };
        g.audio.play('ui');
      }
      if (m.c === 'near' && g.started) {
        const f = g.realm.fellows.map.get(m.from);
        const short = m.x.length > 70 ? `${m.x.slice(0, 68)}…` : m.x;
        if (f?.human) ui.bark(f.crown, short);
        else if (mine) ui.bark(() => g.player.pos.clone().setY(g.player.pos.y + 2.25), short);
      }
    }
    add('span', m.x);
    // The newest is the first child: the list grows upwards.
    this.lines.prepend(li);
    while (this.lines.children.length > 90) this.lines.lastChild!.remove();
    setTimeout(() => li.classList.add('old'), 15_000);
  }
  /** On stepping into the world: what was said last, and who is there. */
  hail() {
    const { realm } = this.g;
    if (!this.lines.children.length) for (const m of realm.said.slice(-7)) this.line(m);
    const n = [...realm.people.values()].filter((c) => !c.away).length;
    this.line({ c: 'news', x: n ? `${n} ${n > 1 ? 'others walk' : 'other walks'} the world with you. Press ${this.key('chat')} to talk` : `You are the first here today. Press ${this.key('chat')} to leave word for whoever comes`, tone: 'good' });
  }
  private key(a: Act) {
    const { keys } = this.g;
    return keys.name(keys.of(a).find(Boolean) ?? '') || 'the talk key';
  }

  /** Keys that belong to the others: writing, and answering the first thing that has been asked. */
  press(acts: Act[]) {
    const { realm } = this.g;
    if (!realm.on) return false;
    if (acts.includes('chat')) {
      this.open();
      return true;
    }
    if (acts.includes('blood')) {
      realm.blood.bare();
      return true;
    }
    const o = realm.offers[0];
    if (!o || !(acts.includes('yes') || acts.includes('no'))) return false;
    this.g.audio.play('ui');
    realm.answer(o, acts.includes('yes'));
    return true;
  }

  // Face to face --------------------------------------------------------------------------
  lift(f: Fellow) {
    const { g } = this;
    g.realm.send({ t: 'lift', to: f.id });
    g.player.salute('bow');
    g.audio.play('breath');
    bus.emit('toast', `You give ${f.name} a hand`, 'good');
  }
  private sectAsk(c: Card): Choice | null {
    const { realm, sect } = this.g;
    if (!c.sect && realm.me.sect && sect.standing >= 2) return { label: `Invite them into ${realm.me.sect.name}`, act: () => this.ask('sect', c.id) };
    if (c.sect && !realm.me.sect) return { label: `Ask to join ${c.sect.name}`, act: () => this.done(() => realm.send({ t: 'sect', k: 'join', id: c.sect!.id })) };
    return null;
  }
  /** Why the pendants cannot be offered to somebody, or nothing. */
  private daoBar(c: Card) {
    const { realm, state } = this.g;
    if (c.female === realm.me.female) return 'Only between a man and a woman';
    if (realm.me.dao) return `You walk with ${realm.me.dao.name}`;
    if (c.dao) return `Walks with ${c.dao.name}`;
    return state.has(PENDANT) ? '' : `Missing ${state.missing(PENDANT)}`;
  }
  private done(f: () => void) {
    this.ui.closeTalk();
    f();
  }
  private ask(k: AskKind, id: number) {
    this.done(() => this.g.realm.ask(k, id));
  }
  meet(f: Fellow) {
    const { g } = this;
    const { realm } = g;
    const c = f.card;
    if (!c || !f.human || g.player.mode === 'sit') return;
    const { me } = realm;
    const list: Choice[] = [];
    const full = realm.team.all.length >= 5;
    if (!realm.mate(c.id)) list.push({ label: 'Let us travel together', hint: full ? 'Your team is full' : undefined, off: full, act: () => this.ask('team', c.id) });
    const s = this.sectAsk(c);
    if (s) list.push(s);
    list.push({ label: 'A friendly duel', hint: 'Nobody dies of it', act: () => this.ask('spar', c.id) });
    if (me.dao?.id !== c.id) {
      const why = this.daoBar(c);
      list.push({ label: 'Offer the twin jade pendants', tone: 'rose', hint: why || 'Become Dao partners', off: !!why, act: () => this.ask('dao', c.id) });
    }
    const [mine, theirs] = [me.level >> 2, c.level >> 2];
    if (mine > theirs && !c.master) list.push({ label: 'Take them as your disciple', act: () => this.ask('pupil', c.id) });
    else if (theirs > mine && !me.master) list.push({ label: 'Ask them to be your master', act: () => this.ask('master', c.id) });
    list.push({ label: 'Give a gift', act: () => this.gifts(f) });
    list.push({ label: 'A word in private', act: () => this.done(() => this.open('to', { id: c.id, name: c.name })) });
    const safe = realm.blood.bar(f);
    list.push({ label: realm.blood.marks.has(c.id) ? 'Your end has come' : 'Draw your blade on them', tone: 'blood', hint: safe || (realm.blood.marks.has(c.id) ? 'Heaven wants them dead' : 'To the death. Heaven counts it'), off: !!safe, act: () => this.done(() => realm.blood.turnOn(f)) });
    list.push({ label: 'Bow to them', act: () => this.done(() => this.sign('bow')) });
    const deaf = realm.deaf.has(c.id);
    list.push({ label: deaf ? 'Listen to them again' : 'Hear nothing more from them', tone: 'dim', act: () => this.done(() => realm.send({ t: 'shut', id: c.id, on: !deaf })) });
    list.push({ label: 'Farewell', tone: 'dim', act: () => this.ui.closeTalk() });
    const ties = [
      me.dao?.id === c.id ? 'Your Dao partner' : '', me.master?.id === c.id ? 'Your master' : '', realm.pupils.includes(c.name) ? 'Your disciple' : '', c.wins ? `${c.wins} ${c.wins > 1 ? 'duels' : 'duel'} won` : '',
      c.hunted ? 'Heaven hunts them' : c.sin ? `Blood guilt ${c.sin} of ${GUILT}` : c.kills ? `Has slain ${c.kills}` : '',
      c.dao && c.dao.id !== me.id ? `Dao partner of ${c.dao.name}` : '', c.master && c.master.id !== me.id ? `Disciple of ${c.master.name}` : '',
    ].filter(Boolean);
    this.met = f;
    const title = [strength(c.level), c.sect ? `${RANK_NAMES[c.sect.rank]} of ${c.sect.name}` : 'Walks alone'].join('. ');
    this.ui.talk({ human: f.human, yaw: f.yaw, def: { name: c.name, title } }, `${ties.length ? `${ties.join('. ')}.` : 'A fellow cultivator, met on the road.'}${c.away ? ' They are resting just now, and may not answer.' : ''}`, list);
  }
  private gifts(f: Fellow, page = 0) {
    const { state } = this.g;
    if (!f.human) return this.ui.closeTalk();
    const speaker = { human: f.human, yaw: f.yaw, def: { name: f.name, title: 'A gift' } };
    const ids = Object.keys(ITEMS).filter((i) => Math.floor(state.count(i)) > 0).sort((a, b) => Number(b === 'stone') - Number(a === 'stone') || (WORTH[b] ?? 40) - (WORTH[a] ?? 40));
    // Eight kinds to a page, or the list would not fit the screen.
    const pages = Math.max(1, Math.ceil(ids.length / 8));
    const list: Choice[] = ids.slice(page * 8, page * 8 + 8).map((i) => ({
      label: ITEMS[i].name, hint: `${fmt(Math.floor(state.count(i)))} held`, act: () => {
        const have = Math.floor(state.count(i));
        const sizes = [...new Set([1, 5, 10, 50, 100, 500, Math.floor(have / 2), have])].filter((n) => n > 0 && n <= have).sort((a, b) => a - b).slice(-6);
        this.ui.talk(speaker, `How much of it? You have ${fmt(have)} ${ITEMS[i].name}.`, [
          ...sizes.map((n): Choice => ({ label: n === have ? `All ${fmt(n)}` : fmt(n), act: () => this.done(() => this.g.realm.give(f.id, i, n)) })),
          { label: 'Something else', tone: 'dim', act: () => this.gifts(f, page) },
        ]);
      },
    }));
    if (!list.length) list.push({ label: 'My bag is empty', off: true, act: () => {} });
    if (pages > 1) list.push({ label: 'Look further down in the bag', hint: `${page + 1} of ${pages}`, tone: 'dim', act: () => this.gifts(f, (page + 1) % pages) });
    list.push({ label: 'Never mind', tone: 'dim', act: () => this.meet(f) });
    this.ui.talk(speaker, 'What will you give?', list);
  }

  // On the screen ----------------------------------------------------------------------------
  update(dt: number) {
    const { g, ui } = this;
    const { realm } = g;
    const on = realm.on;
    flag(ui.hud, 'online', on);
    show(this.chat, on);
    show(this.torn, realm.state === 'lost');
    if (!on) return;
    if (this.writing) this.label();
    if (this.met && (!ui.talking || !this.met.human)) {
      if (ui.talking) ui.closeTalk();
      this.met = null;
    }
    this.offers();
    this.hunt();
    this.due -= dt;
    if (this.due > 0) return;
    this.due = 0.2;
    this.mates();
    this.news();
  }
  private offers() {
    const { realm, keys } = this.g;
    const l = realm.offers.slice(0, 3);
    put(this.asks, 'html', `${l.map((o) => o.id).join()}|${keys.version}`, () => {
      this.asks.innerHTML = l.map((o, i) => `<div class="offer k-${o.k}"><p>${esc(ASKED[o.k](o))}</p>${i ? '' : `<span>${keys.label('yes')} Accept</span><span>${keys.label('no')} Decline</span>`}<i></i></div>`).join('');
    });
    l.forEach((o, i) => {
      const bar = this.asks.children[i]?.querySelector<HTMLElement>('i');
      if (bar) css(bar, 'transform', `scaleX(${clamp((o.until - performance.now()) / 45_000).toFixed(3)})`);
    });
  }
  /** A red sign over everybody whom Heaven hunts, with the way there and the time that is left. */
  private hunt() {
    const { g, ui } = this;
    const { realm } = g;
    const l = [...realm.blood.marks.values()].filter((q) => q.id !== realm.id).sort((a, b) => a.far - b.far).slice(0, 3);
    while (this.hunted.length < l.length) {
      const e = el('div', 'mark hunted', '<i></i><span></span>');
      this.hunted.push(e);
      ui.hud.append(e);
    }
    this.hunted.forEach((e, i) => {
      const q = l[i];
      show(e, !!q && !ui.talking);
      if (!q) return;
      // Face to face the name over the head is enough.
      flag(e, 'near', q.far < 60);
      ui.pin(e, q.pos.clone().setY(q.pos.y + 3.4));
      text(e.lastElementChild as HTMLElement, `${realm.people.get(q.id)?.name ?? ''} ${fmt(Math.round(q.far))} m`);
    });
  }
  /** Those who travel along, and the Dao partner. */
  private mates() {
    const { realm, player } = this.g;
    const { me } = realm;
    const l = realm.team.all.filter((q) => q.id !== me.id).map((q) => ({ ...q, dao: q.id === me.dao?.id }));
    const love = me.dao && realm.people.get(me.dao.id);
    if (love && !l.some((q) => q.id === love.id)) l.unshift({ id: love.id, name: love.name, level: love.level, on: !love.away, dao: true });
    show(this.team, l.length > 0);
    put(this.team, 'html', l.map((q) => `${q.id}${q.name}${q.dao}`).join(), () => {
      this.team.innerHTML = l.map((q) => `<li class="${q.dao ? 'dao' : ''}"><b>${esc(q.name)}</b><em></em><span><i></i></span></li>`).join('');
    });
    l.forEach((q, i) => {
      const e = this.team.children[i] as HTMLElement;
      const at = realm.mates.get(q.id);
      const near = realm.at(q.id) ?? at;
      const c = realm.people.get(q.id);
      const away = !c ? 'not here' : c.away ? 'resting' : '';
      const down = !away && !!at && at.hp <= 0;
      flag(e, 'away', !!away);
      flag(e, 'down', down);
      text(e.children[1] as HTMLElement, away || (down ? 'has fallen' : near ? `${fmt(Math.round(Math.hypot(near.x - player.pos.x, near.z - player.pos.z)))} m` : ''));
      css(e.querySelector('i')!, 'transform', `scaleX(${clamp(at?.hp ?? 1).toFixed(3)})`);
    });
  }
  /** Under the compass: what is going on in the world, and how many are in it. */
  private news() {
    const { realm, player } = this.g;
    const { rift } = realm.herd;
    const l: [string, string][] = [];
    for (const q of realm.blood.marks.values()) if (q.id !== realm.id) l.push(['doom', `Heaven hunts ${realm.people.get(q.id)?.name ?? 'somebody'}, ${fmt(Math.round(q.far))} m. ${clock(realm.blood.left(q))} left`]);
    if (rift.now) l.push(['rift', `Demon rift near ${rift.near}, ${fmt(Math.round(Math.hypot(rift.at.x - player.pos.x, rift.at.z - player.pos.z)))} m. Closes in ${clock(rift.left)}`]);
    if (realm.raining) l.push(['rain', 'Spirit rain. Sit down and draw it in']);
    const n = realm.people.size + 1;
    l.push(['', n > 1 ? `${n} cultivators in the realm` : 'Nobody else is here']);
    put(this.signs, 'html', l.join('|'), () => (this.signs.innerHTML = l.map(([c, x]) => `<span class="${c}">${esc(x)}</span>`).join('')));
  }

  // Pages --------------------------------------------------------------------------------------
  /** Asks the realm for a list if the last one is old. */
  want(k: 'sects' | 'stalls' | 'top') {
    if (performance.now() - this.asked[k] < 8000) return;
    this.asked[k] = performance.now();
    this.g.realm.send({ t: k });
  }
  private sure(id: string, label: string) {
    return button(this.armed === id ? 'Click again to be sure' : label, 'sure', id);
  }
  private far(id: number) {
    const { realm, player } = this.g;
    const at = realm.at(id);
    const [x, z] = at ? [at.x, at.z] : (realm.dots.get(id) ?? [NaN, NaN]);
    return Math.hypot(x - player.pos.x, z - player.pos.z);
  }
  private row(name: string, level: number, say: string, deal: string, more = '', dim = false) {
    return `<div class="item soulrow ${dim ? 'dim' : ''}">${seal(level)}<div><b>${esc(name)}${more ? `<u>${esc(more)}</u>` : ''}</b><p>${say}</p></div><span class="deal">${deal}</span></div>`;
  }
  people(page: Page) {
    const { realm } = this.g;
    if (!realm.on) return '<p class="empty">You walk alone here. The others are in the shared world.</p>';
    const pages: [Page, string][] = [['here', 'In the world'], ['ties', 'Your ties'], ['sects', 'Sects'], ['top', 'Renown']];
    return `<div class="sub">${pages.map(([id, n]) => `<button data-a="folk" data-v="${id}" class="${page === id ? 'sel' : ''}">${n}</button>`).join('')}</div>${realm.offers.map((o) => `<div class="item plea"><div><b>${esc(ASKED[o.k](o))}</b></div><span class="deal">${button('Accept', 'yes', '', o.id, 'hot')}${button('Decline', 'no', '', o.id)}</span></div>`).join('')}${page === 'here' ? this.here() : page === 'ties' ? this.ties() : page === 'sects' ? this.sects() : this.top()}`;
  }
  private here() {
    const { realm, sect } = this.g;
    const l = [...realm.people.values()].sort((a, b) => Number(a.away) - Number(b.away) || (this.far(a.id) || 1e9) - (this.far(b.id) || 1e9));
    if (!l.length) return `<p class="empty">Nobody else is in the world just now.</p><p class="hint">${this.how()}</p>`;
    return `<div class="grid">${l.map((c) => {
      const far = this.far(c.id);
      const say = [strength(c.level), c.away ? 'resting' : Number.isFinite(far) ? `${fmt(Math.round(far))} m away` : '', c.hunted ? '<mark>hunted by Heaven</mark>' : c.sin ? `<mark>blood guilt ${c.sin} of ${GUILT}</mark>` : ''].filter(Boolean).join(', ');
      return this.row(c.name, c.level, say, [
        !realm.mate(c.id) ? button('Team up', 'ask', 'team', c.id) : far < 20 ? '' : button('Go to them', 'visit', '', c.id),
        !c.sect && realm.me.sect && sect.standing >= 2 ? button('Invite to sect', 'ask', 'sect', c.id) : '',
        button('Write', 'write', c.name, c.id),
        realm.deaf.has(c.id) ? button('Listen again', 'hear', '', c.id) : button('Mute', 'mute', '', c.id),
      ].join(''), c.sect?.name, c.away);
    }).join('')}</div><p class="hint">Walk up to somebody and speak with them for a duel, a gift, a master or a Dao bond. ${this.how()}</p>`;
  }
  /** How others find this world. */
  private how() {
    const { home } = this.g.realm;
    if (home.length) return `Others on the same Wi-Fi join by opening <b>${esc(home[0])}</b> in their browser.`;
    return `Others join by opening ${esc(location.origin + location.pathname)} in their browser.`;
  }
  private ties() {
    const { realm } = this.g;
    const { me, team } = realm;
    const of = (id: number) => realm.people.get(id);
    let h = '<div class="grid ties"><div><h4>Team</h4>';
    h += team.all.length > 1
      ? team.all.map((q) => this.row(q.name, q.level, `${strength(q.level)}${team.lead === q.id ? ', leads the team' : ''}${q.on ? '' : ', not here'}`, q.id === me.id ? button('Leave the team', 'part', 'team') : [q.on ? button('Go to them', 'visit', '', q.id) : '', team.lead === me.id ? button('Send away', 'kick', '', q.id) : ''].join(''))).join('')
      : '<p class="empty">You travel alone. A team of up to five shares its spoils, sees each other on the map and breathes together.</p>';
    h += '<h4>Dao partner</h4>';
    h += me.dao
      ? this.row(me.dao.name, of(me.dao.id)?.level ?? 0, of(me.dao.id) ? `${strength(of(me.dao.id)!.level)}, in the world` : 'Not here just now', `${of(me.dao.id) ? button('Go to them', 'visit', '', me.dao.id) : ''}${this.sure('dao', 'Part ways')}`)
      : `<p class="empty">A man and a woman who offer each other the twin jade pendants walk one path from then on. Sitting side by side they draw in twice the qi. It takes ${Object.entries(PENDANT).map(([i, n]) => `${n} ${ITEMS[i].name}`).join(' and ')}.</p>`;
    h += '</div><div><h4>Master</h4>';
    h += me.master ? this.row(me.master.name, of(me.master.id)?.level ?? 0, of(me.master.id) ? 'In the world' : 'Not here just now', this.sure('master', 'Leave your master')) : '<p class="empty">Somebody a realm above you can teach you. Speak with them and ask.</p>';
    h += `<h4>Disciples<u>${realm.pupils.length} of 3</u></h4>`;
    h += realm.pupils.length ? realm.pupils.map((n) => {
      const c = [...realm.people.values()].find((q) => q.name === n);
      return this.row(n, c?.level ?? 0, c ? `${strength(c.level)}, in the world` : 'Not here just now', this.sure(`pupil:${n}`, 'Send away'));
    }).join('') : '<p class="empty">When a disciple of yours reaches a new realm, you are rewarded for it.</p>';
    const { blood } = realm;
    h += `<h4>Blood<u>${me.hunted ? 'Heaven hunts you' : `guilt ${me.sin} of ${GUILT}`}</u></h4>
      <p class="hint">${me.kills ? `You have slain ${me.kills} ${me.kills > 1 ? 'players' : 'player'}. ` : ''}Whoever you kill loses a tenth of what they carry to you. Every murder weighs on you, and twice if they stand a realm below. At ${GUILT} the Heavenly Dao shows everybody where you are for ten minutes, and whoever slays you takes all you carry, and your realm if it is higher than theirs. One murder is forgiven after twenty minutes in the world, or for closing a demon rift. To strike back is no murder.</p>
      <div class="row">${button(blood.intent ? 'Sheathe your blade' : 'Bare your blade against players', 'bare')}</div>`;
    const deaf = [...realm.deaf].map((id) => of(id)).filter((c) => !!c);
    if (deaf.length) h += `<h4>Those you do not hear</h4>${deaf.map((c) => this.row(c.name, c.level, strength(c.level), button('Listen again', 'hear', '', c.id))).join('')}`;
    return `${h}</div></div>`;
  }
  /** All sects, with a letter to each for whoever has none. */
  /** Who is how strong, who lives in the Sky Palace, and on whom one could make war. */
  wars() {
    const { realm, sect, world } = this.g;
    const { wars } = realm;
    const me = realm.sect;
    if (!me) return '';
    const elder = sect.standing >= 2;
    const all = [...realm.lands].sort((a, b) => b.might - a.might);
    const holder = all.find((q) => q.palace);
    const w = wars.mine;
    const first = all[0]?.id === me.id;
    const palace = holder ? (holder.id === me.id ? 'Your sect lives in the Sky Palace. Whoever wants it has to win it from you in war. If nobody of yours enters the world for three days, it stands open again.' : `${esc(holder.name)} lives in the Sky Palace. Win a war for it and it is yours.`)
      : first ? 'The Sky Palace stands empty, and yours is the strongest sect. Go up to the heart crystal before its great hall and claim it.' : `The Sky Palace stands empty. It opens to the strongest sect: ${esc(all[0]?.name ?? '')}.`;
    const row = (q: Land, i: number) => {
      const mine = q.id === me.id, busy = wars.of(q.id);
      const place = q.palace ? 'Sky Palace' : q.at ? world.region(q.at.x, q.at.z) : 'no ground yet';
      const say = `Might ${fmt(q.might)}. ${place}, ${q.n} ${q.n === 1 ? 'member' : 'members'}${q.glory ? `, ${q.glory} ${q.glory === 1 ? 'war' : 'wars'} won with glory` : ''}`;
      const deal = mine || w || !elder ? '' : busy ? 'At war' : !q.up ? 'Nobody there' : [q.at ? this.sure(`war:${q.id}`, 'Declare war') : '', q.palace ? this.sure(`throne:${q.id}`, 'Fight for the palace') : ''].join('');
      return `<div class="item ${mine ? 'mine' : ''}"><span class="pic">${icon(q.palace ? 'crown' : 'hall')}</span><div><b>${i + 1}. ${esc(q.name)}</b><p>${say}</p></div><span class="deal">${mine ? 'Yours' : deal}</span></div>`;
    };
    return `<h4>The Sky Palace<u>${holder ? esc(holder.name) : 'empty'}</u></h4><p>${palace}</p>
      ${w ? `<h4>Your war<u>${w.s === 'muster' ? 'it begins soon' : 'they are fighting'}</u></h4><p>${esc(wars.name(w.a))} against ${esc(wars.name(w.b))}${w.palace ? ', for the Sky Palace' : ''}. Return to the game and press ${this.ui.say('{home}')} to go there.</p>` : ''}
      <h4>All sects by might</h4><div class="grid">${all.map(row).join('')}</div>
      <p class="hint">${elder ? '' : 'The Sect Master and the elders declare wars. '}A declaration takes ${STAKE} spirit stones, which go to the winner. After two minutes the attackers have ten to break the heart crystal, and everybody who falls moves its strength. A broken heart costs the losers a quarter of their chest and one hall. In a war nobody loses what they carry, and nobody becomes guilty.</p>`;
  }
  sects() {
    const { realm } = this.g;
    this.want('sects');
    const l = realm.sects;
    if (!l) return '<p class="empty">Asking the realm…</p>';
    if (!l.length) return '<p class="empty">There is no sect yet. Yours could be the first.</p>';
    const deal = (id: number, asked: boolean) => (realm.me.sect ? (realm.me.sect.id === id ? 'Yours' : '') : asked ? button('Letter sent', 'join', '', id, 'off') : button('Ask to join', 'join', '', id, 'hot'));
    return `<div class="grid">${l.map((q) => `<div class="item"><span class="pic">${icon('hall')}</span><div><b>${esc(q.name)}<u>${q.palace ? 'Sky Palace, ' : ''}might ${fmt(q.might)}</u></b><p>${esc(q.notice) || 'No notice hangs at the gate.'}</p><small>Sect Master ${esc(q.master)}, ${q.n} ${q.n === 1 ? 'member' : 'members'}, ${q.halls} ${q.halls === 1 ? 'hall' : 'halls'}</small></div><span class="deal">${deal(q.id, q.asked)}</span></div>`).join('')}</div>`;
  }
  /** Who has climbed highest up the Frozen Pagoda. */
  climbers() {
    const { realm } = this.g;
    this.want('top');
    const l = realm.top?.tower ?? [];
    return `<h4>Highest in the realm</h4>${l.length ? `<ol class="ladder">${l.map((q, i) => `<li class="${q.id === realm.id ? 'me' : ''}"><i>${i + 1}</i><b>${esc(q.name)}</b><span>floor ${q.tower}</span></li>`).join('')}</ol>` : `<p class="empty">${realm.top ? 'Nobody yet' : 'Asking the realm…'}</p>`}`;
  }
  private top() {
    const { realm } = this.g;
    this.want('top');
    const t = realm.top;
    if (!t) return '<p class="empty">Asking the realm…</p>';
    const row = (name: string, say: string, n: number, me = false) => `<li class="${me ? 'me' : ''}"><i>${n + 1}</i><b>${esc(name)}</b><span>${esc(say)}</span></li>`;
    const list = (h: string, l: string) => `<div><h4>${h}</h4>${l ? `<ol class="ladder">${l}</ol>` : '<p class="empty">Nobody yet</p>'}</div>`;
    return `<div class="three five">${list('The long path', t.path.map((q, i) => row(q.name, strength(q.level), i, q.id === realm.id)).join(''))}${list('Duels', t.duel.map((q, i) => row(q.name, `${q.wins} won`, i, q.id === realm.id)).join(''))}${list('The Frozen Pagoda', (t.tower ?? []).map((q, i) => row(q.name, `floor ${q.tower}`, i, q.id === realm.id)).join(''))}${list('The ring, this week', (t.ring ?? []).map((q, i) => row(q.name, `${q.bouts} won`, i, q.id === realm.id)).join(''))}${list('Sects', t.sects.map((q, i) => row(q.name, `${q.palace ? 'Sky Palace, ' : ''}might ${fmt(q.might)}`, i, q.name === realm.me.sect?.name)).join(''))}</div>`;
  }

  // The sect, as those who belong to it see it --------------------------------------------------
  members() {
    const { realm, sect } = this.g;
    const q = realm.sect;
    if (!q) return '';
    const rank = sect.standing;
    const all = [...q.all].sort((a, b) => RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank) || b.gave - a.gave);
    return `<label class="own notice">Notice at the gate${rank === 3 ? `<input type="text" maxlength="160" data-f="notice" value="${esc(q.notice)}" placeholder="Who are you looking for?" />` : `<span>${esc(q.notice) || 'Nothing is written there.'}</span>`}</label>${rank === 3 ? `<div class="row">${button('Hang it up', 'notice')}</div>` : ''}
      ${rank >= 2 && q.asks.length ? `<h4>Letters<u>${q.asks.length} ask to join</u></h4><div class="grid">${q.asks.map((k) => this.row(k.name, k.level, strength(k.level), button('Welcome', 'letter', 'yes', k.id, 'hot') + button('Refuse', 'letter', 'no', k.id))).join('')}</div>` : ''}
      <h4>Members<u>${all.length} of 40</u></h4><div class="grid">${all.map((k) => {
        const r = RANKS.indexOf(k.rank);
        const deal = k.id === realm.id ? '' : [
          rank === 3 && r < 2 ? button('Raise', 'rank', RANKS[r + 1], k.id) : '',
          rank === 3 && r === 2 ? this.sure(`heir:${k.id}`, 'Make Sect Master') : '',
          rank === 3 && r > 0 && r < 3 ? button('Lower', 'rank', RANKS[r - 1], k.id) : '',
          rank >= 2 && r < rank ? this.sure(`out:${k.id}`, 'Send away') : '',
        ].join('');
        return this.row(k.name, k.level, `${RANK_NAMES[k.rank]}, ${strength(k.level)}. Has given ${fmt(k.gave)}`, deal, k.on ? 'here' : '', !k.on);
      }).join('')}</div>
      <div class="row last">${this.sure('sect', 'Leave the sect')}<small>${rank === 3 && all.length > 1 ? 'Somebody else becomes Sect Master.' : all.length === 1 ? 'You are the last. The sect ends with you.' : ''}</small></div>`;
  }
  chest() {
    const { realm, state } = this.g;
    const q = realm.sect;
    if (!q) return '';
    const held = Object.entries(q.chest).filter(([i, n]) => n > 0 && i in ITEMS);
    const mine = Object.keys(ITEMS).filter((i) => !ITEMS[i].pill && Math.floor(state.count(i)) > 0);
    return `<h4>In the chest</h4>${held.length ? `<div class="hoard">${held.map(([i, n]) => `<span><i style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}</i><b>${fmt(n)}</b>${ITEMS[i].name}</span>`).join('')}</div>` : '<p class="empty">It is empty.</p>'}<p class="hint">Halls are built from here first. What is missing comes out of the bag of whoever gives the order.</p>
      <h4>From your bag</h4>${mine.length ? `<div class="grid">${mine.map((i) => {
        const n = Math.floor(state.count(i));
        return `<div class="item"><span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(n)}</em></span><div><b>${ITEMS[i].name}</b></div><span class="deal">${[1, 10, 100].filter((k) => k < n).slice(-2).map((k) => button(`Give ${k}`, 'donate', i, k)).join('')}${button('Give all', 'donate', i, n)}</span></div>`;
      }).join('')}</div>` : '<p class="empty">You have nothing a sect could build with.</p>'}`;
  }

  // The market of the players ----------------------------------------------------------------------
  stalls() {
    const { realm, state } = this.g;
    if (!realm.on) return '<p class="empty">No other players are here to trade with.</p>';
    this.want('stalls');
    const l = realm.stalls;
    if (!l) return '<p class="empty">Asking the realm…</p>';
    const pic = (i: string, n: number) => `<span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(n)}</em></span>`;
    const mine = l.filter((q) => q.mine), other = l.filter((q) => !q.mine);
    const bag = Object.keys(ITEMS).filter((i) => i !== 'stone' && Math.floor(state.count(i)) > 0);
    if (!bag.includes(this.wares)) this.wares = '';
    const w = this.wares, have = Math.min(9999, Math.floor(state.count(w)));
    return `${other.length ? `<div class="grid">${other.map((q) => `<div class="item">${pic(q.item, q.n)}<div><b>${fmt(q.n)} ${ITEMS[q.item].name}</b><p>${esc(q.who)} asks ${fmt(q.price)} spirit stones</p></div><span class="deal">${button('Buy', 'take', '', q.id, state.count('stone') >= q.price ? 'hot' : 'off')}</span></div>`).join('')}</div>` : '<p class="empty">No player has anything on offer just now.</p>'}
      <h4>Your stall<u>${mine.length} of 6</u></h4>${mine.length ? `<div class="grid">${mine.map((q) => `<div class="item">${pic(q.item, q.n)}<div><b>${fmt(q.n)} ${ITEMS[q.item].name}</b><p>For ${fmt(q.price)} spirit stones</p></div><span class="deal">${button('Take back', 'take', '', q.id)}</span></div>`).join('')}</div>` : ''}
      ${w ? `<div class="setout">${pic(w, have)}<b>${ITEMS[w].name}</b><label>How many<input type="text" inputmode="numeric" maxlength="4" data-f="n" value="${have}" /></label><label>Price for all of it<input type="text" inputmode="numeric" maxlength="7" data-f="price" value="${Math.max(1, Math.round((WORTH[w] ?? 40) * have * 1.2))}" /></label>${button('Set it out', 'setout', '', 0, 'hot')}</div>` : ''}
      <div class="picks2 wares">${bag.map((i) => `<button data-a="wares" data-v="${i}" class="${i === w ? 'sel' : ''}">${ITEMS[i].name}</button>`).join('')}</div><p class="hint">${bag.length ? 'Pick something to sell to the others.' : 'You have nothing to sell just now.'} The harbour keeps one stone in twenty. What is sold while you are away is paid when you return.</p>`;
  }

  /** The way out for good. */
  end() {
    return button(this.armed === 'life' ? 'Click again. Nothing brings it back' : 'End this life', 'sure', 'life').replace('act quiet', 'act wide danger');
  }

  /** What a button on one of these pages does. False: it is none of theirs. */
  act(a: string, v: string, n: number, body: HTMLElement): boolean {
    const { g, ui } = this;
    const { realm, state } = g;
    const { armed } = this;
    if (a !== 'sure') this.armed = '';
    const field = (k: string) => body.querySelector<HTMLInputElement>(`[data-f="${k}"]`)?.value.trim() ?? '';
    switch (a) {
      case 'yes':
      case 'no': {
        const o = realm.offers.find((q) => q.id === n);
        if (o) realm.answer(o, a === 'yes');
        return true;
      }
      case 'ask':
        realm.ask(v as AskKind, n);
        return true;
      case 'write':
        ui.panels.close();
        this.open('to', { id: n, name: v });
        return true;
      case 'mute':
      case 'hear':
        realm.send({ t: 'shut', id: n, on: a === 'mute' });
        return true;
      case 'bare':
        realm.blood.bare();
        return true;
      case 'visit':
        if (this.visit(n)) ui.panels.close();
        return true;
      case 'part':
        realm.send({ t: 'part', k: v });
        return true;
      case 'kick':
        realm.send({ t: 'kick', id: n });
        return true;
      case 'sure': {
        if (armed !== v) {
          this.armed = v;
          return true;
        }
        this.armed = '';
        const [what, id] = v.split(':');
        if (what === 'pupil') realm.send({ t: 'part', k: 'pupil', name: id });
        else if (what === 'heir') realm.send({ t: 'sect', k: 'rank', id: Number(id), rank: 'master' });
        else if (what === 'out') realm.send({ t: 'sect', k: 'out', id: Number(id) });
        else if (what === 'war' || what === 'throne') realm.wars.declare(Number(id), what === 'throne');
        else if (what === 'sect') realm.send({ t: 'sect', k: 'leave' });
        else if (what === 'life') realm.send({ t: 'gone', sure: realm.me.name });
        else realm.send({ t: 'part', k: what });
        return true;
      }
      case 'join':
        realm.send({ t: 'sect', k: 'join', id: n });
        realm.send({ t: 'sects' });
        return true;
      case 'letter':
        realm.send({ t: 'sect', k: v, id: n });
        return true;
      case 'rank':
        realm.send({ t: 'sect', k: 'rank', id: n, rank: v });
        return true;
      case 'notice':
        realm.send({ t: 'sect', k: 'notice', x: field('notice') });
        bus.emit('toast', 'The notice hangs at the gate', 'good');
        return true;
      case 'donate':
        if (!realm.held() && realm.deal({ [v]: n }, { t: 'sect', k: 'give', item: v, n })) g.audio.play('pickup');
        return true;
      case 'wares':
        this.wares = v === this.wares ? '' : v;
        return true;
      case 'setout': {
        if (realm.held()) return true;
        const [k, price] = [Math.floor(Number(field('n'))), Math.floor(Number(field('price')))];
        if (!(k > 0) || !(price > 0)) bus.emit('toast', 'Say how many, and for how many spirit stones', 'warn');
        else if (state.count(this.wares) < k) bus.emit('toast', `You have only ${Math.floor(state.count(this.wares))}`, 'warn');
        else if (realm.deal({ [this.wares]: k }, { t: 'put', item: this.wares, n: k, price })) this.wares = '';
        return true;
      }
      case 'take': {
        const q = realm.stalls?.find((o) => o.id === n);
        const paid = q?.mine ? 0 : (q?.price ?? 0);
        if (!q || !realm.deal(paid ? { stone: paid } : {}, { t: 'buy', id: q.id, item: q.item, n: q.n, paid })) return true;
        // A second click must not pay a second time.
        realm.stalls = realm.stalls!.filter((o) => o !== q);
        if (!q.mine && !state.s.deeds.includes('traded')) state.s.deeds.push('traded');
        return true;
      }
    }
    return false;
  }
  /** Through space to a companion, once in a minute. */
  visit(id: number) {
    const { g } = this;
    const at = g.realm.at(id) ?? g.realm.mates.get(id);
    const wait = Math.ceil((this.went - performance.now()) / 1000);
    if (!at) bus.emit('toast', 'They cannot be found just now', 'warn');
    else if (wait > 0) bus.emit('toast', `Your spirit needs ${wait} more ${wait === 1 ? 'second' : 'seconds'} for that`, 'warn');
    else if (g.goTo(at)) {
      this.went = performance.now() + 60_000;
      return true;
    }
    g.audio.play('deny');
    return false;
  }
}
