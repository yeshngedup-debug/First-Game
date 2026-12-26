import { bus } from '../core/state';
import { fmt } from '../core/math';
import { AFF_COMPANION, ITEMS, rankOf, type Cost } from '../data/content';
import { codeOf, dressOf, DYES, dyeOf, FINERY, fineryOf, garbCost, SLOTS, tidy } from '../data/dress';
import { CAVE_COST, CAVE_LEVEL, PIECES, pieceOf } from '../data/home';
import { GIFTS, giftOf, lifeName, LIVES } from '../data/lives';
import { petOf } from '../data/pets';
import { SCHOOLS } from '../data/weapons';
import { BOUTS, boutPay, colossusOf, duelist, RANKS, rivalOf, TITLES, titleOf } from '../data/week';
import type { Game } from '../game';
import { Mirror } from '../systems/mirror';
import { icon } from './icons';
import type { Panels } from './panels';
import { esc, type UI } from './ui';

/** A long time in the two largest words it has. */
const span = (s: number) => {
  const [d, h, m] = [Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60)];
  const n = (k: number, w: string) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return d ? `${n(d, 'day')} ${n(h, 'hour')}` : h ? `${n(h, 'hour')} ${m} min` : `${Math.max(1, m)} min`;
};

/** The pages for what is done when nothing has to be done: the weekly ring, the cave, clothes, and beginning again. */
export class Leisure {
  readonly mirror: Mirror;
  /** Who is being dressed, and what is only being tried on. */
  private who = 'me';
  private trying = '';
  /** The piece of furniture, the gift and the shelf that are looked at. */
  private piece = 'mat';
  private gift = '';
  private sure = false;
  constructor(private g: Game, private ui: UI, private panels: Panels) {
    this.mirror = new Mirror(g);
  }

  private gifts(c: Cost) {
    return `<span class="cost">${Object.entries(c).map(([id, n]) => `<span title="${ITEMS[id].name}"><i>${this.panels.jewel(id)}</i>${fmt(n)}</span>`).join('')}</span>`;
  }

  // The ring -------------------------------------------------------------------------------
  ring() {
    const { g } = this, { week, ring, realm, state } = g, next = ring.next, done = week.bouts;
    const first = done < BOUTS ? 1 : done - 5, rows = Array.from({ length: BOUTS }, (_, i) => first + i);
    const row = (n: number) => {
      const r = rivalOf(week.n, n), over = n <= done, hero = duelist(Number(r.kind.slice(4))), arm = SCHOOLS[hero.arm];
      const say = over ? 'Struck out' : n > next + 2 ? 'Not yet written down' : `${arm.name}. ${rankOf(Math.max(0, state.level + r.over))}`;
      return `<li class="${over ? 'past' : n === next ? 'now' : ''}"><i>${n}</i><span class="pic">${icon(over ? 'check' : arm.icon)}</span><div><b>${n > next + 2 ? 'Somebody' : esc(r.name)}<small>${n > next + 2 ? '' : r.style}</small></b><p>${say}</p></div>${n === next ? '<button class="act hot first" data-a="bout">Step into the ring</button>' : ''}</li>`;
    };
    const table = realm.top?.ring ?? [];
    this.ui.society.want('top');
    const titan = colossusOf(week.n), part = week.hp / week.max;
    return `<div><p>Nine names are written in the book every Monday, and each belongs to somebody better than the last. One against one, on foot, until one of the two bows. Nobody dies here, and whoever loses may try again at once.</p>
      <ol class="bouts">${rows.map(row).join('')}</ol>
      ${done >= BOUTS ? `<p class="hint">All nine are struck out. The names that follow have no end: every bout still pays, and counts for the ranking.</p>` : ''}</div>
      <div><h4>Bout ${next} pays</h4>${this.gifts(boutPay(next, state.level))}
      <h4>${realm.on ? 'This week' : 'Alone in the world'}<u>${span(week.left)} left</u></h4>
      ${!realm.on ? '<p>Whoever plays alone is measured by the bouts themselves: three, six or nine of them earn the prizes on Monday.</p>'
        : table.length ? `<ol class="ladder">${table.map((q, i) => `<li class="${q.id === realm.id ? 'me' : ''}"><i>${i + 1}</i><b>${esc(q.name)}</b><span>${q.bouts} ${q.bouts === 1 ? 'bout' : 'bouts'}</span></li>`).join('')}</ol>` : `<p class="empty">${realm.top ? 'Nobody has won a bout yet' : 'Asking the realm…'}</p>`}
      ${week.saint ? `<p class="gift"><b>${esc(week.saint.name)}</b> won ${week.saint.n} bouts last week, and is the Sword Saint until Monday.</p>` : ''}
      <h4>On Monday</h4><ul class="prizes">${RANKS.map(([n, t, pay], i) => `<li><b>${realm.on ? (i ? `Place ${RANKS[i - 1][0] + 1} to ${n}` : 'The first') : `${[9, 6, 3][i]} bouts`}${t ? `<small>${titleOf(t)!.name}</small>` : ''}</b>${this.gifts(pay)}</li>`).join('')}</ul>
      <h4>Under the Aurora Ice</h4>${week.awake ? `<p><b>${titan.name}</b> is awake this week. ${titan.line}</p><div class="qibar cold"><i style="transform:scaleX(${part.toFixed(3)})"></i></div><small>${part > 0.995 ? 'Nobody has struck at it yet' : `${Math.ceil(part * 100)}% of its strength is left${realm.on ? `. ${week.souls} ${week.souls === 1 ? 'has' : 'have'} struck at it` : ''}`}. Every blow counts the same, whoever deals it.</small>` : `<p>${titan.name} is down. The ice stays quiet until Monday.</p>`}</div>`;
  }

  // The cave -------------------------------------------------------------------------------
  /** What the map says about it. */
  cave() {
    const { home, state } = this.g;
    if (!home.open) return '';
    const inside = home.inside;
    return `<h4>Your cave<u>${home.own ? `${Object.keys(state.s.home.put).length} of ${PIECES.length} pieces` : 'empty'}</u></h4>${home.own
      ? `<div class="row start"><button class="act ${inside ? 'quiet' : ''}" data-a="cave" data-v="${inside ? 'leave' : 'enter'}">${inside ? 'Back to where you were' : 'Go home'}</button><button class="act quiet" data-a="cave" data-v="page">Furnish it</button></div>`
      : `<p>High over the edge of the world, where no road goes, a cave stands empty. Whoever asks for it has it to themselves.</p><div class="row">${this.panels.cost(CAVE_COST)}<button class="act hot" data-a="cave" data-v="buy" ${state.has(CAVE_COST) ? '' : 'disabled'}>Make it yours</button></div>`}`;
  }
  home() {
    const { g } = this, { home, state } = g;
    if (!home.own) return `<div class="whole">${this.cave() || `<p class="empty">A cave waits for you from ${rankOf(CAVE_LEVEL)} on.</p>`}</div>`;
    const p = pieceOf(this.piece) ?? PIECES[0], put = state.s.home.put[p.id];
    return `<div class="cells pieces" data-keep>${PIECES.map((q) => `<button class="cell ${q.id === p.id ? 'sel' : ''} ${home.has(q.id) ? 'have' : ''}" data-a="piece" data-v="${q.id}"><b>${q.name}</b><span>${home.has(q.id) ? 'Yours' : `${this.panels.jewel('stone')}${fmt(q.cost)}`}</span></button>`).join('')}</div>
      <section class="about"><h3>${p.name}</h3><p>${p.note}</p>${p.boon ? `<p class="boon">${p.boon}.</p>` : ''}
      ${put ? `<div class="picks2">${p.styles.map((s, i) => `<button data-a="style" data-v="${p.id}" data-n="${i}" class="${put[3] === i ? 'sel' : ''}">${s}</button>`).join('')}</div><button class="act hot first" data-a="lift" data-v="${p.id}" ${home.inside ? '' : 'disabled'}>${home.inside ? 'Move it' : 'Moved only when you are there'}</button>`
        : `<small>It comes in ${p.styles.map((s) => s.toLowerCase()).join(', ')}, and can be changed at any time.</small>${this.panels.cost({ stone: p.cost })}<button class="act hot first" data-a="piecebuy" data-v="${p.id}" ${state.has({ stone: p.cost }) ? '' : 'disabled'}>Have it brought</button>`}
      <button class="act quiet" data-a="cave" data-v="${home.inside ? 'leave' : 'enter'}">${home.inside ? 'Back to where you were' : 'Go home'}</button></section>`;
  }

  // Clothes -------------------------------------------------------------------------------
  /** Everybody who can be dressed: the hero, those who would travel along, and the beasts that have hatched. */
  private get wearers(): [string, string][] {
    const { state, partners } = this.g;
    return [['me', 'You'], ...partners.list.filter((p) => p.bond.met && (p.bond.bonded || p.follows || p.bond.aff >= AFF_COMPANION)).map((p) => [p.def.id, p.def.name] as [string, string]), ...Object.entries(state.s.beasts).map(([id, b]) => [id, b.name] as [string, string])];
  }
  /** What they would be wearing with the thing that is tried on. */
  private get code() {
    const beast = !!petOf(this.who), d = dressOf(this.g.state.s.dress[this.who], beast), { trying } = this;
    if (dyeOf(trying)) d.dye = trying;
    const f = fineryOf(trying);
    if (f && f.beast === beast) d[f.slot] = trying;
    return tidy(codeOf(d), beast);
  }
  /** `shop`: at the tailor's, where all of it can be bought. */
  clothes(shop: boolean) {
    const { g, mirror } = this, { s } = g.state, all = this.wearers;
    if (!all.some(([id]) => id === this.who)) [this.who, this.trying] = ['me', ''];
    const beast = !!petOf(this.who), on = dressOf(s.dress[this.who], beast), { trying } = this;
    const worn = (id: string) => on.dye === id || on.head === id || on.back === id || on.waist === id, own = (id: string) => s.wear.includes(id);
    const tag = (id: string) => (worn(id) ? 'Worn' : own(id) ? 'Yours' : fineryOf(id)?.earn ? 'To be won' : `${this.panels.jewel('stone')}${fmt(garbCost(id))}`);
    const cls = (id: string) => `${trying === id ? 'sel' : ''} ${worn(id) ? 'worn' : ''} ${own(id) ? '' : 'none'}`;
    const t = trying ? (dyeOf(trying) ?? fineryOf(trying)) : null, f = fineryOf(trying);
    const cost = garbCost(trying);
    const about = t
      ? `<b>${t.name}</b><p>${f?.note ?? 'A colour for all the cloth. What is worked in gold stays gold.'}</p>${f?.earn ? `<small class="why">${f.earn}</small>` : shop ? `<div class="row">${this.panels.cost({ stone: cost })}<button class="act hot first" data-a="garb" data-v="${t.id}" ${g.state.has({ stone: cost }) ? '' : 'disabled'}>Buy it</button></div>` : '<small>The tailor at the Cloudharbour market has it.</small>'}`
      : `<p>${shop ? 'The tailor looks at you, then at the wall, then at you again. Whatever you point at, you see yourself wearing.' : 'What you point at, you see on the wall. What is yours stays on.'} All of it is only for the eye, and none of it gets in the way.</p>`;
    mirror.show(this.who, this.code);
    const dyes = DYES.map((d) => `<button class="dye ${cls(d.id)}" style="--c:${d.color}" data-a="wear" data-v="${d.id}" aria-label="${d.name}"><i></i><b>${d.name}</b><small>${tag(d.id)}</small></button>`).join('');
    return `<div class="wall"><span data-glass></span><div class="fitting">${about}</div></div>
      <div class="closet" data-keep><div class="picks2">${all.map(([id, n]) => `<button data-a="fit" data-v="${id}" class="${id === this.who ? 'sel' : ''}">${esc(n)}</button>`).join('')}</div>
      <h4>Colour of the ${beast ? 'coat' : 'cloth'}</h4><div class="dyes">${dyes}</div>
      ${SLOTS.map(([slot, name]) => `<h4>${beast ? { head: 'Brow', back: 'Back', waist: 'Neck' }[slot] : name}</h4><div class="finery">${FINERY.filter((q) => q.slot === slot && q.beast === beast).map((q) => `<button class="thing ${cls(q.id)}" data-a="wear" data-v="${q.id}" aria-label="${q.name}"><img src="${mirror.icon(q.id)}" alt=""><b>${q.name}</b><small>${tag(q.id)}</small></button>`).join('')}</div>`).join('')}
      ${this.who === 'me' && !shop ? `<h4>Under your name</h4><div class="titles"><button data-a="title" data-v="" class="${s.title ? '' : 'sel'}"><b>Nothing</b><small>Your name is enough</small></button>${TITLES.map((q) => `<button data-a="title" data-v="${q.id}" class="${s.title === q.id ? 'sel' : ''}" ${s.titles.includes(q.id) ? '' : 'disabled'}><b>${q.name}</b><small>${q.how}</small></button>`).join('')}</div>` : ''}</div>`;
  }
  /** Hangs the mirror where the page has left room for it. */
  hang(body: HTMLElement) {
    const at = body.querySelector('[data-glass]');
    if (at) at.append(this.mirror.canvas);
    else this.mirror.stop();
  }
  /** The page has been put away, or another one is open. */
  shut() {
    this.trying = '';
    this.sure = false;
    this.mirror.stop();
  }

  // Beginning again -------------------------------------------------------------------------
  lives() {
    const { state } = this.g, { s } = state;
    const pick = giftOf(this.gift), left = GIFTS.filter((q) => !s.gifts.includes(q.id));
    const now = `This is your ${lifeName(s.life).toLowerCase()}.`;
    if (!state.mayReturn) return `<div class="whole"><p>${now} ${left.length ? 'Whoever sits here as a True Immortal, with the story of the upper heavens behind them, can let go of all of it and begin again.' : 'Nothing is left that could still be taken along. This one is for keeping.'}</p></div>`;
    return `<div><p>${now} You can let go of it here, and wake in Jade Hollow as you once were. One gift comes along. The world comes along too, and it has not forgotten: whatever hunts you hits harder and stands longer in every new life, and leaves more behind.</p>
      <h4>Take one with you<u>${s.gifts.length} of ${LIVES}</u></h4><div class="grid boons">${GIFTS.map((q) => {
        const has = s.gifts.includes(q.id);
        return `<button class="${this.gift === q.id ? 'sel' : ''} ${has ? 'have' : ''}" data-a="boon" data-v="${q.id}" ${has ? 'disabled' : ''}><span class="pic">${icon(q.icon)}</span><span><b>${q.name}</b>${q.say}${has ? ' <em>Yours</em>' : ''}</span></button>`;
      }).join('')}</div></div>
      <div><h4>What stays</h4><ul class="plain"><li>Weapons, pills, stones and everything else in your bag</li><li>Your sect, its halls and its disciples</li><li>Companions, beasts, your partner and your master</li><li>Your cave, clothes and titles</li><li>Waystones you have woken, and wonders you have seen</li><li>The blessings of the pagoda and of the last gate</li></ul>
      <h4>What you let go of</h4><ul class="plain"><li>Your realm and all of your qi</li><li>The rank of your weapon, and the ways of your arts</li><li>The story: it begins again at its first step</li><li>The blessings of the holy beasts, who have to be met again</li></ul>
      <p class="hint">Chests fill up again, and every boss comes back.</p>
      <button class="act ${this.sure ? 'hot' : 'danger'} wide first" data-a="reborn" ${pick ? '' : 'disabled'}>${!pick ? 'Choose a gift first' : this.sure ? `Let go of all of it, and keep: ${pick.name.toLowerCase()}` : 'Begin again'}</button>${this.sure ? '<p class="warn">There is no way back from this.</p>' : ''}</div>`;
  }

  // Buttons ---------------------------------------------------------------------------------
  /** Whether the button was one of these. 'gone' says that the page has put itself away. */
  act(a: string, v: string, n: number): boolean | 'gone' {
    const { g } = this, { state, home } = g, { s } = state;
    if (a !== 'reborn') this.sure = this.sure && a === 'none';
    switch (a) {
      case 'bout':
        this.panels.close();
        g.ring.begin();
        return 'gone';
      case 'cave':
        if (v === 'buy') home.buy();
        else if (v === 'page') {
          this.panels.open('home');
          return 'gone';
        } else {
          this.panels.close();
          if (v === 'enter') home.enter();
          else home.leave();
          return 'gone';
        }
        return true;
      case 'piece':
        this.piece = v;
        return true;
      case 'piecebuy':
        home.take(v);
        return true;
      case 'style':
        home.style(v, n);
        state.save();
        return true;
      case 'lift':
        this.panels.close();
        home.lift(v);
        return 'gone';
      case 'fit':
        [this.who, this.trying] = [v, ''];
        this.mirror.turn = petOf(v) ? 0.95 : 0.45;
        return true;
      case 'wear': {
        const beast = !!petOf(this.who), f = fineryOf(v), d = dressOf(s.dress[this.who], beast), slot = f ? f.slot : 'dye';
        this.mirror.face(slot);
        if (!s.wear.includes(v)) {
          this.trying = this.trying === v ? '' : v;
          return true;
        }
        // What is owned goes on, or comes off again.
        d[slot] = d[slot] === v ? '' : v;
        this.trying = '';
        s.dress[this.who] = tidy(codeOf(d), beast);
        if (this.who === 'me') g.player.garb.wear(s.dress.me);
        g.audio.play('pickup');
        state.save();
        return true;
      }
      case 'garb': {
        const cost = garbCost(v);
        if (!cost || s.wear.includes(v) || !state.pay({ stone: cost })) return true;
        s.wear.push(v);
        g.audio.play('chest');
        this.act('wear', v, 0);
        return true;
      }
      case 'title':
        if (!v || s.titles.includes(v)) s.title = v;
        state.save();
        return true;
      case 'boon':
        this.gift = v;
        return true;
      case 'reborn':
        if (!this.sure) {
          this.sure = true;
          return true;
        }
        this.panels.close();
        g.rebirth(this.gift);
        this.gift = '';
        return 'gone';
    }
    return false;
  }

  /** News of a title or of something to wear. */
  listen() {
    bus.on('title', (t: { name: string }) => this.g.later(4.5, () => {
      this.g.audio.play('stage');
      bus.emit('toast', `A name goes round: ${t.name}. Wear it, or another one, under Clothes in your bag`, 'good');
    }));
    bus.on('garb', (id: string) => this.g.later(6, () => bus.emit('toast', `${fineryOf(id)?.name ?? dyeOf(id)?.name}: yours to wear, under Clothes in your bag`, 'good')));
  }
}
