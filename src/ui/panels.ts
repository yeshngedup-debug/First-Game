import { bus } from '../core/state';
import { ACTIONS, ARTS, type Act } from '../core/keys';
import { clamp, fmt, hash2 } from '../core/math';
import { AFF_BOND, AFF_COMPANION, askFor, BOSSES, BUILDINGS, GUARDIANS, ITEMS, JOBS, MAX_BUILDING, MAX_LEVEL, PARTNERS, PASSAGES, payFor, REALMS, RECIPES, SECT_NAMES, STAGES, STEP, VOID, WARES, WONDERS, WORTH, type Cost } from '../data/content';
import { HEROES } from '../data/heroes';
import { KINDS, SCHOOLS, WEAPONS, weaponOf } from '../data/weapons';
import type { Game } from '../game';
import { isCloudrest, siteCost } from '../data/sects';
import { HALF, SECT, SHRINES, SIZE, ZONES } from '../world/layout';
import { DAY_LENGTH } from '../world/sky';
import chart from '../assets/ui/chart.webp?url';
import { icon } from './icons';
import { brush } from './ink';
import type { Page } from './society';
import { clock, el, esc, SEALS, thread, type UI } from './ui';

export type Tab = 'dao' | 'bag' | 'sect' | 'bonds' | 'people' | 'map' | 'opts' | 'found' | 'market';
const TABS: [Tab, string][] = [['dao', 'Path'], ['bag', 'Bag'], ['sect', 'Sect'], ['bonds', 'Bonds'], ['people', 'People'], ['map', 'Map'], ['opts', 'Settings']];
const FACES = import.meta.glob('../assets/faces/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** The brushed sign of each page. */
const sign = (t: Tab) => brush(t === 'people' ? 'unity' : t);
const face = (id: string) => FACES[`../assets/faces/${id}.webp`] ?? '';

/** Where qi gathers in a seated body, lowest first: elixir field, palms, knees, sea, heart, shoulders, throat, brow, crown. Measured by art/faces.mjs. */
const gates = (palm: number): [number, number][] => [[200, 320], [200 - palm, 300], [200 + palm, 300], [104, 334], [296, 334], [200, 286], [200, 256], [160, 224], [240, 224], [200, 212], [200, 164], [200, 124]];
const veins = (p: number) => [
  'M200 124V320',
  'M200 320C174 336 136 340 104 334', 'M200 320C226 336 264 340 296 334',
  `M200 214C182 212 168 216 160 224C146 244 ${200 - p - 14} 264 ${200 - p} 300`, `M200 214C218 212 232 216 240 224C254 244 ${200 + p + 14} 264 ${200 + p} 300`,
];
/** How far from the middle the hands rest: folded in the sleeves, or on the knees. */
const PALM: Record<string, number> = { cloud: 16, night: 75, blade: 75, tiger: 75, sister: 16, ember: 60, moon: 60, falcon: 73 };
/** The hero in meditation, with as many gates alight as the path so far has opened. */
const figure = (who: string, open: number, color: string) => {
  const pic = face(`sit-${who}`), GATES = gates(PALM[who] ?? 16), VEINS = veins(PALM[who] ?? 16);
  return `<div class="figure" style="--c:${color}"><svg viewBox="0 0 400 452" aria-hidden="true">
  <g class="aura"><circle cx="200" cy="200" r="186" stroke-width="1"/><circle cx="200" cy="200" r="172" stroke-width="5" stroke-dasharray="2 14"/><circle cx="200" cy="200" r="158" stroke-width="1"/>${Array.from({ length: 24 }, (_, i) => `<path d="M200 14v${i % 2 ? 5 : 11}" transform="rotate(${i * 15} 200 200)"/>`).join('')}</g>
  ${pic ? `<image href="${pic}" width="400" height="452"/>` : ''}<circle class="sea" cx="200" cy="318" r="34"/>
  ${VEINS.map((d) => `<path class="vein" d="${d}"/>`).join('')}${VEINS.slice(0, open > 8 ? 5 : open > 3 ? 3 : 1).map((d) => `<path class="flow" d="${d}"/>`).join('')}
  ${GATES.map(([x, y], i) => `<circle class="gate ${i < open ? 'on' : i === open ? 'now' : ''}" cx="${x}" cy="${y}" r="${i === 0 || i === 11 ? 6 : 4.4}"/>`).join('')}</svg></div>`;
};

export class Panels {
  root = el('div', 'scroll off');
  toasts = el('div', 'toasts');
  private tab: Tab = 'dao';
  private body = el('div', 'body');
  private tags = el('nav', 'tags');
  private head = el('header');
  private live = 0;
  private page = 'halls';
  /** Which people are looked at. */
  private circle: Page = 'here';
  /** The state of the realm this page was drawn from. */
  private seen = 0;
  private stall = 'sell';
  private item = '';
  /** What part of the bag is open, and the weapon that is looked at. */
  private part: 'goods' | 'arms' = 'goods';
  private weapon = '';
  private wipeArmed = false;
  /** The key slot that is waiting for a new key. */
  private catch: [Act, 0 | 1] | null = null;
  /** The chart: how large, and which part. */
  private look = { k: 0, x: 0, y: 0 };
  private dragged = 0;

  constructor(private g: Game, private ui: UI) {
    const hand = el('div', 'hand', '<span class="rod l"></span>');
    const leaf = el('div', 'leaf silk', '<span class="paint"></span>');
    leaf.append(this.head, this.body);
    hand.append(leaf, el('span', 'rod r'));
    this.tags.append(el('kbd', 'cap', 'Q'));
    for (const [id, label] of TABS) {
      const b = el<HTMLButtonElement>('button', `hang t-${id}`, `${sign(id)}<b>${label}</b>`);
      b.onclick = () => this.open(id);
      this.tags.append(b);
    }
    this.tags.append(el('kbd', 'cap', 'E'));
    this.root.append(hand, this.tags, this.toasts);
    // A click beside the scroll puts it away.
    this.root.addEventListener('click', (e) => e.target === this.root && !this.dragged && this.close());
    leaf.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (b && !(b as HTMLButtonElement).disabled && !this.dragged) this.act(b.dataset.a!, b.dataset.v ?? '', Number(b.dataset.n ?? 0));
    });
    // While a key is awaited, mouse buttons count as keys.
    this.root.addEventListener('mousedown', (e) => {
      if (!this.catch) return;
      e.preventDefault();
      e.stopPropagation();
      this.caught(`Mouse${e.button}`);
      this.dragged = 1;
      setTimeout(() => (this.dragged = 0), 250);
    }, true);
    bus.on('sect', () => this.isOpen && this.draw(true));
  }
  get isOpen() {
    return !this.root.classList.contains('off');
  }
  get at() {
    return this.tab;
  }
  open(t: Tab) {
    const { g } = this;
    // Before the journey begins only the settings make sense.
    if (this.ui.talking || (g.started ? !g.player.alive : t !== 'opts')) return;
    const was = this.isOpen;
    const same = was && this.tab === t;
    this.tab = t;
    this.wipeArmed = false;
    this.catch = null;
    if (t === 'map') this.look.k = 0;
    g.audio.play(was ? 'ui' : 'page');
    g.input.enabled = false;
    this.root.classList.toggle('alone', !g.started);
    this.root.classList.remove('off');
    this.tags.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.classList.contains(`t-${t === 'found' ? 'sect' : t}`)));
    this.draw(same);
  }
  /** The market, opened at a page of it. */
  trade(page: 'buy' | 'sail') {
    this.stall = page;
    this.open('market');
  }
  close() {
    if (!this.isOpen) return;
    this.catch = null;
    this.root.classList.add('off');
    this.toasts.replaceChildren();
    this.g.audio.play('page');
    if (!this.g.started) return;
    this.g.input.enabled = true;
    this.g.state.save();
  }
  toggle() {
    if (this.isOpen) this.close();
    else this.open(this.tab === 'found' || this.tab === 'market' ? 'dao' : this.tab);
  }
  step(d: number) {
    const i = TABS.findIndex(([id]) => id === (this.tab === 'found' ? 'sect' : this.tab));
    this.open(TABS[(Math.max(0, i) + d + TABS.length) % TABS.length][0]);
  }
  /** Drawn again with what has just come in, unless something is being written or chosen on it. */
  fresh() {
    if (!this.isOpen || this.catch || this.dragged) return;
    const at = document.activeElement;
    if (at instanceof HTMLInputElement && this.body.contains(at)) return;
    const words = () => [...this.body.querySelectorAll<HTMLInputElement>('input[type=text]')];
    const kept = words().map((i) => i.value);
    this.draw(true);
    // What was written before stays written.
    words().forEach((i, k) => (i.value = kept[k] ?? i.value));
    if (this.tab === 'found') this.body.querySelector('.plaque')!.textContent = kept[0] || SECT_NAMES[0];
  }
  update(dt: number) {
    if (!this.isOpen) return;
    this.live -= dt;
    if (this.live > 0) return;
    this.live = 1;
    const c = this.body.querySelector('[data-live=inv]');
    if (c) c.textContent = clock(this.g.invasion.eta);
    const f = this.body.querySelector('[data-live=fps]');
    if (f) f.textContent = this.speed();
    // Other people never hold still.
    if (this.g.realm.on && this.g.started && (this.tab === 'people' || (['sect', 'market', 'found'].includes(this.tab) && this.seen !== this.g.realm.ver))) this.fresh();
  }

  // Changing keys ----------------------------------------------------------------
  get catching() {
    return !!this.catch;
  }
  caught(code: string) {
    const { g } = this;
    const [act, slot] = this.catch!;
    const name = (a: Act) => ACTIONS.find((q) => q.id === a)!.name;
    const say = (t: string, tone = 'good') => bus.emit('toast', t, tone);
    if (code === 'Escape') this.catch = null;
    else if (code === 'Backspace' || code === 'Delete') {
      if (!g.keys.of(act)[1 - slot]) say(`${name(act)} needs at least one key`, 'warn');
      else {
        g.keys.set(act, slot, '');
        this.catch = null;
      }
    } else if (!g.keys.allowed(code)) say('That key belongs to the browser. Try another', 'warn');
    else {
      const lost = g.keys.set(act, slot, code);
      if (lost) {
        const left = g.keys.of(lost).filter(Boolean);
        say(left.length ? `${g.keys.name(code)} used to be ${name(lost)}. That is now ${left.map((c) => g.keys.name(c)).join(' or ')}` : `${name(lost)} has no key now`, left.length ? 'good' : 'warn');
      }
      this.catch = null;
      g.audio.play('ui');
    }
    g.opts.keys = g.keys.changed;
    g.saveOpts();
    this.draw(true);
    return true;
  }

  // Drawing ------------------------------------------------------------------------
  /** `shared`: the chest of the sect pays as well. */
  /** A price, with what there is of each thing. */
  price(c: Cost) {
    return Object.keys(c).length ? this.cost(c) : '<span class="cost free">The first place costs nothing</span>';
  }
  private cost(c: Cost, shared = false) {
    const { state, sect } = this.g;
    return `<span class="cost">${Object.entries(c).map(([id, n]) => {
      const have = shared ? sect.store(id) : state.count(id);
      return `<span class="${have >= n ? '' : 'short'}" title="${ITEMS[id].name}"><i>${this.jewel(id)}</i>${fmt(have)}/${fmt(n)}</span>`;
    }).join('')}</span>`;
  }
  /** A thing's picture in its own colour, dark enough to read on silk. */
  private jewel(id: string) {
    return `<span class="jewel" style="color:${ITEMS[id].color}">${icon(ITEMS[id].icon)}</span>`;
  }
  private draw(still = false) {
    const { g } = this;
    const s = g.state.s;
    const titles: Record<Tab, [string, string]> = {
      dao: ['Cultivation', g.state.realmName],
      bag: ['Bag', ''],
      sect: [s.sect.founded ? s.sect.name : 'Your sect', g.sect.place],
      bonds: ['Bonds', 'Those who walk beside you'],
      people: ['People', g.realm.on ? `${g.realm.people.size + 1} in the world now` : ''],
      map: ['The known world', g.started ? g.world.zoneName(g.player.pos.x, g.player.pos.z, g.player.pos.y) : ''],
      opts: ['Settings', ''],
      found: [s.sect.founded ? 'A new place' : 'Found your sect', g.started ? g.survey.name(this.site.at) : ''],
      market: ['Cloudharbour market', ''],
    };
    const [title, sub] = titles[this.tab];
    this.seen = g.realm.ver;
    // Scrolling and the chosen button stay where they were when a page is drawn again.
    const keep = still ? [this.body, ...this.body.querySelectorAll('[data-keep]')].map((e) => e.scrollTop) : [];
    const at = document.activeElement as HTMLElement | null;
    const was = still && at && this.root.contains(at) && at.dataset.a ? `[data-a="${at.dataset.a}"]${at.dataset.v ? `[data-v="${at.dataset.v}"]` : ''}${at.dataset.n ? `[data-n="${at.dataset.n}"]` : ''}` : '';
    const purse = g.started && ['sect', 'found', 'market', 'bag'].includes(this.tab);
    this.head.innerHTML = `${sign(this.tab)}<h2>${esc(title)}</h2><p>${esc(sub)}</p>${purse ? `<span class="purse">${icon('gem')}<b>${fmt(g.state.count('stone'))}</b> spirit stones</span>` : ''}<button class="x" aria-label="Close">Close <kbd class="cap">Esc</kbd></button>`;
    this.head.querySelector<HTMLElement>('.x')!.onclick = () => this.close();
    this.body.className = `body b-${this.tab}${still ? ' still' : ''}`;
    if (!still) {
      // Restarts the ink soaking in.
      this.body.style.animation = 'none';
      void this.body.offsetWidth;
      this.body.style.animation = '';
    }
    this.body.innerHTML = this[this.tab]();
    [this.body, ...this.body.querySelectorAll('[data-keep]')].forEach((e, i) => (e.scrollTop = keep[i] ?? 0));
    if (was) this.body.querySelector<HTMLElement>(was)?.focus({ preventScroll: true });
    if (this.tab === 'map') this.chart();
    if (this.tab === 'opts') this.wire();
    if (this.tab === 'found') {
      const i = this.body.querySelector('input');
      if (i) i.oninput = () => (this.body.querySelector('.plaque')!.textContent = i.value.trim() || SECT_NAMES[0]);
    }
  }

  // Pages ----------------------------------------------------------------------
  private people() {
    return this.ui.society.people(this.circle);
  }
  private dao() {
    const { g, ui } = this;
    const st = g.state;
    const s = st.s;
    const R = REALMS[s.realm];
    const why = g.tribulation.blocked();
    const next = REALMS[s.realm + 1];
    const pct = Math.min(1, s.qi / st.need);
    const { hero, weapon } = st, who = hero.id, school = SCHOOLS[weapon.arm];
    return `<div class="self">${figure(who, Math.floor((st.level / MAX_LEVEL) * 11) + 1, R.color)}<h4>Strength</h4><section class="stats"><span>Attack<b>${fmt(st.atk)}</b></span><span>Health<b>${fmt(st.maxHp)}</b></span><span>Spirit<b>${st.maxSpirit}</b></span><span>Critical<b>${Math.round(st.crit * 100)}%</b></span><span>Weapon rank<b>${s.sword}</b></span>${s.realm >= VOID ? `<span>Void Step<b>${STEP[s.realm]} m</b></span>` : `<span>Flight<b>${s.realm ? `${g.player.flySpeed} m/s` : 'Not yet'}</b></span>`}</section></div>
      <div><ul class="heavens" style="--c:${R.color}">${REALMS.map((r, i) => (i === s.realm
        ? `<li class="here">${brush(SEALS[i])}<div><b>${r.name}</b><span class="steps">${STAGES.map((n, j) => `<span class="${j < s.stage ? 'past' : j === s.stage ? 'now' : ''}">${n}</span>`).join('')}</span></div></li>`
        : `<li class="${i < s.realm ? 'past' : ''}">${brush(SEALS[i])}<b>${r.name}</b></li>`)).join('')}</ul>
        <div class="qibar"><i style="transform:scaleX(${pct})"></i></div><small>${fmt(s.qi)} of ${fmt(st.need)} qi</small>
        ${next ? `<section class="next"><h4>To reach ${next.name}</h4><p>${ui.say(next.unlock)}</p><div class="row"><span class="need ${st.count(R.pill!) ? 'ok' : ''}">${icon('pill')}${ITEMS[R.pill!].name}${st.count(R.pill!) ? '' : ' needed'}</span>
        <button class="act hot first" data-a="break" ${why ? 'disabled' : ''}>${icon('bolt')}Break through</button></div><small>${why ? `${why}.` : `${next.bolts} bolts will fall. Keep moving.`}</small></section>` : '<section class="next"><h4>The last heaven</h4><p>There is no higher realm. The sky is yours to wander.</p></section>'}</div>
      <div><h4>Arts of the ${school.name.toLowerCase()}<u>${weapon.name}</u></h4><div class="arms">${ui.arts.map((k, i) => {
        const open = st.level >= k.level;
        if (!open) return `<div class="art item shut"><span class="pic">${icon('lock')}</span><div><b>${k.name}<small>${REALMS[Math.floor(k.level / 4)].name}, ${STAGES[k.level % 4]}</small></b></div></div>`;
        return `<div class="art item"><span class="pic">${icon(k.icon)}</span><div><b>${k.name}<small>${k.cost} spirit, ${k.cd} s</small></b><p>${k.desc}</p></div>${g.keys.label(ARTS[i])}</div>`;
      }).join('')}</div>
      <p class="gift"><b>${hero.name}, ${hero.title}.</b> ${hero.gift}: ${hero.say}</p>${this.holy()}</div>`;
  }

  /** The five holy beasts: where to look for each, and what it gave to whoever won it over. */
  private holy() {
    const st = this.g.state;
    return `<h4>Holy beasts<u>${GUARDIANS.filter((q) => st.blessed(q.id)).length} of ${GUARDIANS.length} blessings</u></h4><div class="holy">${GUARDIANS.map((q) => `<div class="${st.blessed(q.id) ? 'lit' : ''}" style="--c:${q.color}"><i></i><span><b>${q.name}</b>${st.blessed(q.id) ? q.gift : q.where}</span></div>`).join('')}</div>`;
  }

  private bag() {
    return `<div class="sub">${([['goods', 'Goods'], ['arms', 'Weapons']] as const).map(([id, n]) => `<button data-a="shelf" data-v="${id}" class="${this.part === id ? 'sel' : ''}">${n}</button>`).join('')}</div>${this.part === 'arms' ? this.arms() : this.goods()}`;
  }
  /** The twenty-four things one can fight with: those that are owned, and what it takes to forge the others. */
  private arms() {
    const { g } = this, st = g.state, { s } = st;
    if (!this.weapon) this.weapon = s.arm;
    const w = weaponOf(this.weapon), school = SCHOOLS[w.arm], own = s.arms.includes(w.id), no = g.sect.unforged(w.id);
    const pic = (id: string) => (face(`arm-${id}`) ? `<img src="${face(`arm-${id}`)}" alt="">` : icon(SCHOOLS[weaponOf(id).arm].icon));
    const gain = [`Attack +${Math.round((w.atk - 1) * 100)}%`, `Critical +${Math.round(w.crit * 100)}%`];
    const kin = HEROES[Number(s.female)].find((h) => h.arm === w.arm);
    return `<div class="rack" data-keep>${KINDS.map((k) => `<section class="k-${k}"><h5>${SCHOOLS[k].name}</h5>${WEAPONS.filter((q) => q.arm === k).map((q) => `<button class="cell ${q.id === w.id ? 'sel' : ''} ${s.arms.includes(q.id) ? '' : 'none'} ${q.id === s.arm ? 'worn' : ''}" data-a="weapon" data-v="${q.id}" aria-label="${q.name}">${pic(q.id)}</button>`).join('')}</section>`).join('')}</div>
      <section class="about blade-of" style="--c:${w.hue || REALMS[s.realm].color}"><span class="show">${pic(w.id)}</span><h3>${w.name}</h3><p>${w.note}</p>
        <p class="way"><b>${school.name}.</b> ${school.way} ${school.ride}</p>
        <small>${w.tier > 1 ? gain.join(', ') : 'A plain weapon'}. ${kin ? (kin.id === st.hero.id ? 'You grew up with it: every blow is 12% harder.' : `${kin.name} grew up with it.`) : ''}</small>
        ${own ? `<button class="act ${w.id === s.arm ? '' : 'hot'} first" data-a="make" data-v="${w.id}" ${w.id === s.arm ? 'disabled' : ''}>${w.id === s.arm ? 'In your hands' : 'Take it up'}</button>`
          : `${this.cost(w.cost)}<button class="act hot first" data-a="make" data-v="${w.id}" ${no || !st.has(w.cost) ? 'disabled' : ''}>${no || 'Forge it'}</button>`}</section>`;
  }
  private goods() {
    const st = this.g.state;
    const ids = Object.keys(ITEMS).filter((i) => st.count(i) > 0).sort((a, b) => Number(!!ITEMS[b].pill) - Number(!!ITEMS[a].pill));
    if (!ids.length) return '<p class="empty">Nothing yet. Beasts, herbs and chests will fix that.</p>';
    if (!ids.includes(this.item)) this.item = ids[0];
    const it = ITEMS[this.item];
    const use = ['healPill', 'qiPill', 'peach'].includes(this.item);
    const worth = WORTH[this.item];
    return `<div class="cells" data-keep>${ids.map((i) => `<button class="cell ${i === this.item ? 'sel' : ''}" data-a="item" data-v="${i}"><span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(st.count(i))}</em></span><span>${ITEMS[i].name}</span></button>`).join('')}</div>
      <section class="about"><span class="pic" style="color:${it.color}">${icon(it.icon)}</span><h3>${it.name}</h3><p>${it.desc}</p><small>You have ${fmt(st.count(this.item))}${worth ? `. Cloudharbour pays ${payFor(this.item)} each` : ''}.</small>${use ? `<button class="act hot first" data-a="use" data-v="${this.item}">${this.item === 'peach' ? 'Eat one' : 'Take one'}</button>` : ''}</section>`;
  }

  /** Five kinds of goods are out each day, and the ships take passengers. */
  private market() {
    const st = this.g.state;
    const pages: [string, string][] = [['sell', 'Sell'], ['buy', 'Buy'], ...(this.g.realm.on ? [['stalls', 'Stalls of others'] as [string, string]] : []), ['sail', 'Passage']];
    const row = (i: string, price: number, buttons: string) => `<div class="item"><span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(st.count(i))}</em></span><div><b>${ITEMS[i].name}</b><p class="price">${this.jewel('stone')}${price} each</p></div><span class="deal">${buttons}</span></div>`;
    let h = `<div class="sub">${pages.map(([id, n]) => `<button data-a="stall" data-v="${id}" class="${this.stall === id ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    if (this.stall === 'sell') {
      const ids = Object.keys(WORTH).filter((i) => st.count(i) >= 1).sort((a, b) => WORTH[b] - WORTH[a]);
      h += ids.length ? `<div class="grid">${ids.map((i) => row(i, payFor(i), `<button class="act" data-a="sell" data-v="${i}" data-n="1">Sell 1</button><button class="act quiet" data-a="sell" data-v="${i}" data-n="0">All</button>`)).join('')}</div>` : '<p class="empty">You have nothing anyone here would want. Beasts and herbs would change that.</p>';
    } else if (this.stall === 'buy') {
      const day = Math.floor(st.s.play / DAY_LENGTH);
      const out = [...WARES].sort((a, b) => hash2(day, WARES.indexOf(a) + 7) - hash2(day, WARES.indexOf(b) + 7)).slice(0, 5);
      h += `<div class="grid">${out.map((i) => row(i, askFor(i), [1, 5].map((n) => `<button class="act ${n > 1 ? 'quiet' : ''}" data-a="buy" data-v="${i}" data-n="${n}" ${st.count('stone') >= askFor(i) * n ? '' : 'disabled'}>Buy ${n}</button>`).join(''))).join('')}</div><p class="hint">Other goods come in with the morning ships.</p>`;
    } else if (this.stall === 'stalls') h += this.ui.society.stalls();
    else
      h += `<div class="grid">${PASSAGES.map(([id, fare, say]) => `<div class="item"><span class="pic">${icon('ship')}</span><div><b>${SHRINES.find((q) => q.id === id)!.name}</b><p>${say}</p><div class="row">${this.cost({ stone: fare })}<button class="act" data-a="sail" data-v="${id}" ${st.count('stone') >= fare ? '' : 'disabled'}>Sail</button></div></div></div>`).join('')}</div><p class="hint">The voyage takes the best part of a day.</p>`;
    return h;
  }

  /** The ground the page is about: where the player is looking, or else the old foundations. */
  private get site() {
    const { survey } = this.g;
    return survey.on ? survey.site : survey.judge(SECT.x, SECT.z);
  }
  private found() {
    const { g } = this;
    const { site } = this;
    const old = !!site.at && isCloudrest(site.at);
    if (g.state.s.sect.founded) {
      const ok = !site.why && Object.entries(site.cost).every(([i, n]) => g.sect.store(i) >= n);
      return `<div class="whole"><p>${g.sect.at ? 'Every hall is taken down, carried here and raised again. The old ground goes back to the wild.' : 'Your halls are packed and waiting. Here they can stand again.'}</p>
        <div class="row">${Object.keys(site.cost).length ? this.cost(site.cost, true) : this.price({})}<button class="act hot first" data-a="shift" ${ok ? '' : 'disabled'}>Settle the sect here</button><button class="act quiet" data-a="seek">${g.survey.on ? 'Look elsewhere' : 'Look for another place'}</button></div>${site.why ? `<p class="warn">${site.why}</p>` : ''}</div>`;
    }
    const ok = !site.why && g.state.has(site.cost);
    return `<div><div class="plaque">${SECT_NAMES[0]}</div><p>${old ? 'Cloudrest Terrace has been empty for a hundred years. Its heart crystal still hums, and the old foundations make the work cheap.' : `${esc(g.survey.name(site.at))}. The ground will be levelled, the wood cleared, and a heart crystal set in the middle.`} Put a name to it.</p>
      <div class="row">${this.cost(site.cost)}<button class="act hot first" data-a="found" ${ok ? '' : 'disabled'}>Found the sect</button>${g.survey.on ? '' : '<button class="act quiet" data-a="seek">Look for another place</button>'}</div>
      <p class="${ok ? 'warn' : 'empty'}">${site.why || (ok ? 'Once the heart wakes, demons will notice. The first invasion comes a few minutes later.' : 'Hunt beasts, cut bamboo, mine ore and open chests.')}</p></div>
      <div><h4>Its name</h4><div class="names">${SECT_NAMES.map((n, i) => `<button data-a="name" data-v="${n}" class="${i ? '' : 'sel'}">${n}</button>`).join('')}</div>
      <label class="own">Or your own<input type="text" maxlength="26" value="${SECT_NAMES[0]}" aria-label="Sect name" /></label></div>${this.g.realm.on ? `<div class="whole"><h4>Or join one that stands already</h4>${this.ui.society.sects()}</div>` : ''}`;
  }

  private sect() {
    const { g } = this;
    const st = g.state;
    const s = st.s.sect;
    const { society } = this.ui;
    const others = g.realm.on;
    const rank = g.sect.standing;
    const look = `<button class="act hot" data-a="seek">${g.survey.on ? 'Stop looking' : 'Look for a place'}</button>`;
    if (!s.founded) {
      const wild = siteCost({ x: 0, z: 0, h: 0 }, 0);
      const free = !g.realm.lands.some((q) => q.at && isCloudrest(q.at));
      return `<div class="ground"><p>You belong to no sect. Found your own on any good ground in the world: level, dry, and away from roads, towns and other sects. The more uneven the land, the more stones it takes to level it.${free ? ' The old foundations on Cloudrest Terrace, north-west of Jade Hollow, stand empty and need only 60 spirit stones.' : ''}</p><div class="row">${this.cost(wild)}${look}</div></div>${others ? `<h4>Or join one that stands already</h4>${society.sects()}` : ''}`;
    }
    const inv = g.invasion;
    const pages: [string, string][] = [['halls', 'Halls'], ['pills', 'Pills'], ['forge', 'Forge'], ['people', 'Disciples'], ...(others ? [['members', `Members${rank >= 2 && g.realm.sect?.asks.length ? ` (${g.realm.sect.asks.length})` : ''}`], ['chest', 'Chest'], ['war', g.realm.wars.mine ? 'Wars (now)' : 'Wars']] as [string, string][] : [])];
    const lamps = (n: number) => `<span class="lamps" aria-label="Level ${n} of ${MAX_BUILDING}">${Array.from({ length: MAX_BUILDING }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
    let h = `${g.sect.at && rank < 3 ? '' : `<div class="ground"><p>${g.sect.at ? `The sect stands here: ${esc(g.sect.place)}.${g.realm.sect?.palace ? ' It holds the Sky Palace as its seat.' : ''}` : `Your sect has no ground to stand on. ${rank < 3 ? 'The Sect Master has to find a place for it.' : 'Find it a place: the first costs nothing.'}`}</p>${rank < 3 ? '' : `<div class="row">${look.replace('Look for a place', g.sect.at ? 'Look for a better place' : 'Look for a place').replace('hot', g.sect.at && !g.survey.on ? 'quiet' : 'hot')}</div>`}</div>`}<section class="threat ${inv.state}"><span class="pic">${icon('skull')}</span><div><b>${inv.state === 'calm' ? 'Next demon invasion' : inv.state === 'warn' ? 'Demons are close' : 'Under attack'}</b><small>${st.s.invasions} repelled, renown ${s.renown}</small></div>${inv.state === 'calm' ? `<em data-live="inv">${clock(inv.eta)}</em>${rank >= 2 ? '<button class="act quiet" data-a="beacon">Call them now</button>' : ''}` : ''}</section>
      <div class="sub">${pages.map(([id, n]) => `<button data-a="page" data-v="${id}" class="${this.page === id ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    if (this.page === 'halls')
      h += `<div class="grid">${BUILDINGS.map((b) => {
        const lv = s.lv[b.id] ?? 0;
        const bad = s.broken[b.id];
        const why = g.sect.blocked(b.id);
        const cost = st.buildCost(b.id);
        return `<div class="item ${bad ? 'bad' : ''}"><span class="pic">${icon(b.icon)}</span><div><b>${b.name}</b>${lamps(lv)}<p>${b.desc}</p><small>${bad ? 'Broken. Gives nothing until repaired.' : lv ? b.effect(lv) : `First level: ${b.effect(1)}`}${lv && lv < MAX_BUILDING && !bad ? `<br>Next: ${b.effect(lv + 1)}` : ''}</small>
          ${why ? `<small class="why">${why}</small>` : `<div class="row">${this.cost(cost, true)}${rank >= 2 ? `<button class="act" data-a="build" data-v="${b.id}" ${g.sect.affords(cost) ? '' : 'disabled'}>${bad ? 'Repair' : lv ? 'Raise' : 'Build'}</button>` : ''}</div>`}</div></div>`;
      }).join('')}</div>`;
    else if (others && this.page === 'members') h += society.members();
    else if (others && this.page === 'chest') h += society.chest();
    else if (others && this.page === 'war') h += society.wars();
    else if (this.page === 'pills') {
      const lv = st.lv('alchemy');
      h += `${lv ? '' : '<p class="empty">Build the Alchemy Hall to brew pills.</p>'}<div class="grid">${RECIPES.map((r) => {
        const it = ITEMS[r.id];
        const ok = lv >= r.hall;
        return `<div class="item ${ok ? '' : 'shut'}"><span class="pic" style="color:${it.color}">${icon('pill')}<em>${st.count(r.id)}</em></span><div><b>${it.name}${r.make > 1 ? `, ${r.make} at a time` : ''}</b><p>${it.desc}</p><div class="row">${this.cost(r.cost)}<button class="act" data-a="brew" data-v="${r.id}" ${ok && st.has(r.cost) ? '' : 'disabled'}>${ok ? 'Brew' : `Hall level ${r.hall}`}</button></div></div></div>`;
      }).join('')}</div>`;
    } else if (this.page === 'forge') {
      const cap = st.lv('forge') * 4;
      const c = g.sect.forgeCost();
      h += `<div class="forge">${face(`arm-${st.s.arm}`) ? `<img src="${face(`arm-${st.s.arm}`)}" alt="">` : icon(SCHOOLS[st.weapon.arm].icon)}<section><h3>Rank ${st.s.sword}</h3><p>Whatever you fight with strikes ${Math.round(st.s.sword * 9)}% harder than an untempered weapon.</p>${!cap ? '<p class="empty">Build the Sword Forge to temper it.</p>' : st.s.sword >= cap ? '<p class="empty">This forge can do no more. Raise it to go further.</p>' : `<div class="row">${this.cost(c)}<button class="act hot" data-a="forge" ${st.has(c) ? '' : 'disabled'}>Temper to rank ${st.s.sword + 1}</button></div>`}<button class="act quiet" data-a="rack">See all weapons</button></section></div>`;
    } else {
      const r = g.sect.rates();
      const line = Object.entries(r).filter(([, n]) => n > 0).map(([id, n]) => `<span>${id === 'qi' ? 'Qi' : ITEMS[id].name}<b>+${n < 10 ? n.toFixed(1) : fmt(n)}</b></span>`).join('');
      h += `<p>${s.disciples} of ${g.sect.cap} disciples. ${g.sect.idle ? `${g.sect.idle} idle.` : ''} ${g.sect.cap ? 'New ones arrive on their own.' : 'Build the Disciple Quarters to take people in.'}</p>
        <div class="grid">${JOBS.map((j) => `<div class="item job"><div><b>${j.name}</b><p>${j.desc}</p></div><span class="count"><button data-a="job" data-v="${j.id}" data-n="-1" aria-label="Fewer" ${s.jobs[j.id] && rank >= 2 ? '' : 'disabled'}>${icon('minus')}</button><b>${s.jobs[j.id] ?? 0}</b><button data-a="job" data-v="${j.id}" data-n="1" aria-label="More" ${g.sect.idle > 0 && rank >= 2 ? '' : 'disabled'}>${icon('plus')}</button></span></div>`).join('')}</div>
        ${line ? `<h4>Each minute</h4><section class="stats">${line}</section>` : ''}`;
    }
    return h;
  }

  private bonds() {
    const { g } = this;
    return PARTNERS.map((d) => {
      const p = g.partners.list.find((q) => q.def === d)!;
      const b = p.bond;
      const far = Math.hypot(d.x - g.player.pos.x, d.z - g.player.pos.z);
      if (!b.met) return `<section class="friend"><div class="face">${brush('bonds')}<em>Someone unmet</em></div><p>${d.title}. Somewhere near ${ZONES.find((z) => Math.hypot(z.x - d.x, z.z - d.z) < z.r)?.name ?? (d.id === 'lin' ? 'Mirror Lake' : 'Jade Hollow')}, ${Math.round(far)} m away.</p></section>`;
      const step = b.bonded ? `Your ${p.tie}. Their gift is yours for good.` : b.aff >= AFF_BOND ? 'Offer the twin jade pendants when you next speak.' : b.aff >= AFF_COMPANION ? `Will travel with you. ${p.kin ? 'An oath' : 'A Dao bond'} needs ${AFF_BOND}.` : `Will travel with you at ${AFF_COMPANION} affinity.`;
      return `<section class="friend" style="--c:${d.color}"><div class="face">${face(d.id) ? `<img src="${face(d.id)}" alt="" />` : ''}<em>${d.name}</em></div><small>${d.title}${p.follows ? ', travelling with you' : ''}</small>${thread(b.aff)}<small>Affinity ${Math.floor(b.aff)}. ${step}</small><p>${d.bonus}</p>
        <div class="likes"><small>Likes</small>${d.likes.map((i) => `<span>${this.jewel(i)}${ITEMS[i].name}</span>`).join('')}</div>${b.request === 1 ? `<small class="why">Asked you for ${d.request.n} ${ITEMS[d.request.item].name}</small>` : ''}${p.follows ? `<button class="act" data-a="speak" data-v="${d.id}">Speak</button>` : ''}</section>`;
    }).join('');
  }

  // The chart --------------------------------------------------------------------------
  private map() {
    const { g } = this;
    const s = g.state.s;
    const p = g.player.pos;
    const at = (x: number, z: number) => `left:${(((x + HALF) / SIZE) * 100).toFixed(2)}%;top:${(((z + HALF) / SIZE) * 100).toFixed(2)}%`;
    const far = (x: number, z: number) => Math.round(Math.hypot(x - p.x, z - p.z));
    const cur = g.quests.cur;
    const m = g.quests.mark;
    const seen = WONDERS.filter((w) => s.found.includes(w.id));
    const told = WONDERS.filter((w) => !s.found.includes(w.id) && s.deeds.includes(`heard:${w.id}`));
    const dot = (x: number, z: number, cls: string, name: string, c = '') => `<span class="pin" style="${at(x, z)}"><i class="dot ${cls}" ${c ? `style="--c:${c}"` : ''} title="${esc(name)}"></i></span>`;
    return `<div class="chart"><div class="land"><img src="${chart}" alt="" draggable="false" />
        ${BOSSES.filter((b) => !(b.id in s.bosses)).map((b) => dot(b.x, b.z, GUARDIANS.some((q) => q.id === b.id) ? 'boss holy' : 'boss', b.name, GUARDIANS.find((q) => q.id === b.id)?.color)).join('')}
        ${seen.map((w) => dot(w.x, w.z, 'wonder', w.name)).join('')}
        ${told.map((w) => dot(w.x, w.z, 'rumour', `${w.name}, so they say`)).join('')}
        ${g.partners.list.filter((q) => q.bond.met).map((q) => dot(q.pos.x, q.pos.z, 'friend', q.def.name, q.def.color)).join('')}
        ${SHRINES.map((q) => `<span class="pin" style="${at(q.x, q.z)}"><button class="ws ${s.shrines.includes(q.id) ? 'lit' : ''}" data-a="go" data-v="${q.id}" aria-label="${q.name}">${icon('shrine')}</button><span class="zn ${['isle', 'karst', 'harbour', 'ghost', 'blade'].includes(q.id) ? 'up' : ''}">${q.name}</span></span>`).join('')}
        ${this.ui.map.lands().map((q) => `<span class="pin" style="${at(q.x, q.z)}"><i class="dot seat ${q.mine ? 'mine' : ''} ${q.war ? 'war' : ''}"></i><span class="zn seat ${q.palace ? 'up' : ''}">${esc(q.name)}</span></span>`).join('')}
        ${this.others(dot)}
        ${m ? `<span class="pin" style="${at(m.x, m.z)}"><i class="goal"></i></span>` : ''}
        <span class="pin" style="${at(p.x, p.z)}"><svg class="me" viewBox="-12 -12 24 24" style="transform:rotate(${(180 - (g.player.yaw * 180) / Math.PI).toFixed(1)}deg)"><path d="M0-10 7 8 0 4-7 8z"/></svg></span></div>
        <div class="zoom"><button data-a="zoom" data-n="1" aria-label="Closer">${icon('plus')}</button><button data-a="zoom" data-n="-1" aria-label="Wider">${icon('minus')}</button><button data-a="zoom" data-n="0" aria-label="Where I am">${icon('here')}</button></div></div>
      <div class="aside" data-keep>${cur ? `<h4>${cur.title}</h4><p>${this.ui.say(cur.text)}</p>` : ''}
        ${this.holy()}
        <h4>Waystones<u>${s.shrines.length} of ${SHRINES.length} awake</u></h4><div class="places">${[...SHRINES].sort((a, b) => Number(s.shrines.includes(b.id)) - Number(s.shrines.includes(a.id)) || far(a.x, a.z) - far(b.x, b.z)).map((q) => `<button class="${s.shrines.includes(q.id) ? 'lit' : 'dark'}" data-a="${s.shrines.includes(q.id) ? 'go' : 'show'}" data-v="${q.id}">${q.name}<em>${s.shrines.includes(q.id) ? 'Travel' : `Asleep, ${far(q.x, q.z)} m`}</em></button>`).join('')}</div>
        <h4>Wonders<u>${seen.length} of ${WONDERS.length} seen</u></h4>${WONDERS.map((w) => (s.found.includes(w.id) ? `<div class="item wonder"><div><b>${w.name}</b><p>${w.lore}</p></div></div>` : `<div class="item wonder shut"><div><b>${told.includes(w) ? `${w.name}, so they say` : 'Not yet seen'}</b><p>${w.hint}</p></div></div>`)).join('')}</div>`;
  }
  /** Everybody else on the chart, and where the demons come through. */
  private others(dot: (x: number, z: number, cls: string, name: string) => string) {
    const { realm } = this.g;
    if (!realm.on) return '';
    const { rift } = realm.herd;
    return [...realm.dots].map(([id, [x, z]]) => dot(x, z, id === realm.me.dao?.id ? 'soul dao' : realm.mate(id) ? 'soul team' : 'soul', realm.people.get(id)?.name ?? 'Somebody')).join('') + (rift.now ? dot(rift.at.x, rift.at.z, 'rift', 'Demon rift') : '')
      + [...realm.blood.marks.values()].filter((q) => q.id !== realm.id).map((q) => dot(q.pos.x, q.pos.z, 'hunted', `${realm.people.get(q.id)?.name}, hunted by Heaven`)).join('');
  }
  /** Wheel to zoom about the pointer, drag to move. */
  private chart() {
    const box = this.body.querySelector<HTMLElement>('.chart')!;
    if (!this.look.k) {
      this.look.k = 4;
      this.centre(this.g.player.pos.x, this.g.player.pos.z);
    } else this.place();
    box.onwheel = (e) => {
      e.preventDefault();
      const r = box.getBoundingClientRect();
      this.zoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top);
    };
    let from: { x: number; y: number } | null = null;
    box.onpointerdown = (e) => {
      if ((e.target as HTMLElement).closest('.zoom')) return;
      from = { x: e.clientX, y: e.clientY };
      this.dragged = 0;
    };
    box.onpointermove = (e) => {
      if (!from || !e.buttons) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      // A trembling hand on a waystone is still a click.
      if (!this.dragged && Math.hypot(dx, dy) < 5) return;
      if (!this.dragged) box.setPointerCapture(e.pointerId);
      this.dragged = 1;
      box.classList.add('drag');
      from = { x: e.clientX, y: e.clientY };
      this.look.x += dx;
      this.look.y += dy;
      this.place();
    };
    box.onpointerup = box.onpointercancel = () => {
      from = null;
      box.classList.remove('drag');
      setTimeout(() => (this.dragged = 0));
    };
  }
  private zoom(f: number, x: number, y: number) {
    const v = this.look;
    const k = clamp(v.k * f, 1, 11);
    v.x = x - ((x - v.x) * k) / v.k;
    v.y = y - ((y - v.y) * k) / v.k;
    v.k = k;
    this.place();
  }
  private centre(x: number, z: number) {
    const box = this.body.querySelector<HTMLElement>('.chart');
    if (!box) return;
    const n = box.clientHeight * this.look.k;
    this.look.x = box.clientWidth / 2 - ((x + HALF) / SIZE) * n;
    this.look.y = box.clientHeight / 2 - ((z + HALF) / SIZE) * n;
    this.place();
  }
  private place() {
    const box = this.body.querySelector<HTMLElement>('.chart');
    if (!box) return;
    const v = this.look;
    const n = box.clientHeight * v.k;
    const fit = (o: number, w: number) => (n <= w ? (w - n) / 2 : clamp(o, w - n, 0));
    v.x = fit(v.x, box.clientWidth);
    v.y = fit(v.y, box.clientHeight);
    const land = box.querySelector<HTMLElement>('.land')!;
    land.style.width = land.style.height = `${n}px`;
    land.style.transform = `translate(${v.x}px,${v.y}px)`;
    // Close to, every name fits. From afar only the lit ones and those under the pointer do.
    land.classList.toggle('wide', v.k < 2.6);
  }

  // Settings ------------------------------------------------------------------------------
  private speed() {
    const { g } = this;
    return `Now ${['low', 'medium', 'high', 'ultra'][g.quality]}, ${Math.round(g.fps)} frames a second${g.gpu ? ` on ${g.gpu}` : ''}`;
  }
  private opts() {
    const { g } = this;
    const o = g.opts;
    const s = g.state.s;
    const pick = (a: string, list: [number, string][], now: number) => `<div class="picks2">${list.map(([n, l]) => `<button data-a="${a}" data-n="${n}" class="${Math.abs(now - n) < 0.01 ? 'sel' : ''}">${l}</button>`).join('')}</div>`;
    const line = (name: string, inner: string) => `<div class="line"><span>${name}</span>${inner}</div>`;
    const range = (name: string, k: string, lo: number, hi: number, v: number) => `<label class="line"><span>${name}</span><input type="range" min="${lo}" max="${hi}" step="0.05" value="${v}" data-o="${k}" /></label>`;
    const [hold, ask] = [this.catch, '<button class="wait">Press a key</button>'];
    return `<div data-keep><h4>Picture</h4>${line('Detail', pick('quality', [[-1, 'Auto'], [0, 'Low'], [1, 'Medium'], [2, 'High'], [3, 'Ultra']], o.quality))}<small data-live="fps">${this.speed()}</small>
      ${line('Size of signs', pick('size', [[0.85, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Largest']], o.size))}
      ${document.fullscreenEnabled ? line('Full screen', pick('full', [[1, 'On'], [0, 'Off']], document.fullscreenElement ? 1 : 0)) : ''}
      <h4>Sound</h4>${range('Music', 'music', 0, 1, o.music)}${range('Effects', 'sound', 0, 1, o.sound)}
      <h4>View</h4>${range('Mouse speed', 'sens', 0.2, 3, o.sens)}${range('Phone swipe speed', 'phone', 0.2, 3, o.phone)}${line('Up and down', pick('invert', [[0, 'Normal'], [1, 'Reversed']], Number(o.invert)))}${line('Control hints', pick('lessons', [[1, 'Until learned'], [0, 'Never']], Number(o.lessons)))}
      <h4>Phone as the controller</h4><p class="hint">Play on this screen and hold a phone like a gamepad. Both must be on the same Wi-Fi.</p><button class="act wide" data-a="phone">${g.phone.label}</button>
      ${g.started ? `<h4>Who you are</h4><div class="picks2">${HEROES[Number(s.female)].map((h, i) => `<button data-a="look" data-n="${i}" class="${s.look === i ? 'sel' : ''}">${h.name}</button>`).join('')}</div><p class="hint">${g.state.hero.title}. ${g.state.hero.gift}: ${g.state.hero.say} Each brings the weapon they grew up with.</p>
      <h4>Journey</h4>${g.realm.on
        ? `<p class="hint">The realm keeps the journey of ${esc(g.realm.me.name)} as you play. Your name and password open it on any computer.</p><button class="act wide" data-a="other">${this.wipeArmed ? 'Click again. You come back only with the password' : 'Come in as somebody else'}</button> ${this.ui.society.end()}`
        : `<p class="hint">Saved in this browser as you play.</p><button class="act wide danger" data-a="wipe">${this.wipeArmed ? 'Click again to erase everything' : 'Erase and start over'}</button>`}` : ''}</div>
      <div data-keep><h4>Keys<u><button class="act quiet" data-a="keys">Back to the usual keys</button></u></h4><p class="hint">Click a key to change it. Backspace clears it, Esc leaves it as it was.</p>
      <div class="keys">${(['Moving', 'Fighting', 'The world', 'Pages'] as const).map((q) => `<section><h5>${q}</h5><ul>${ACTIONS.filter((a) => a.group === q).map((a) => `<li><span>${a.name}</span>${([0, 1] as const).map((i) => (hold?.[0] === a.id && hold[1] === i ? ask : `<button data-a="bind" data-v="${a.id}" data-n="${i}" aria-label="${a.name}, ${i ? 'second' : 'first'} key: ${g.keys.name(g.keys.of(a.id)[i]) || 'none'}">${g.keys.cap(g.keys.of(a.id)[i])}</button>`)).join('')}</li>`).join('')}</ul></section>`).join('')}</div></div>`;
  }
  private wire() {
    const { g } = this;
    this.body.querySelectorAll<HTMLInputElement>('[data-o]').forEach((i) => {
      const fill = () => i.style.setProperty('--v', `${((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min))) * 100}%`);
      fill();
      i.oninput = () => {
        g.opts[i.dataset.o as 'music' | 'sound' | 'sens' | 'phone'] = Number(i.value);
        fill();
        g.tune();
      };
      i.onchange = () => {
        g.saveOpts();
        if (i.dataset.o === 'sound') g.audio.play('chest');
      };
    });
  }

  private act(a: string, v: string, n: number) {
    const { g } = this;
    if (a !== 'build' && a !== 'found' && a !== 'go') g.audio.play('ui');
    if (this.ui.society.act(a, v, n, this.body)) {
      if (this.isOpen) this.draw(true);
      return;
    }
    if (a === 'folk') {
      this.circle = v as Page;
      this.body.scrollTop = 0;
    }
    if (a === 'break') {
      this.close();
      g.tribulation.begin();
      return;
    }
    if (a === 'speak') {
      this.close();
      const p = g.partners.list.find((q) => q.def.id === v)!;
      if (g.enemies.threat(g.player.pos, 16) || !p.alive) bus.emit('toast', 'Not in the middle of a fight', 'warn');
      else g.partners.talk(p);
      return;
    }
    if (a === 'item') this.item = v;
    if (a === 'use') g.take(v);
    if (a === 'shelf') this.part = v as 'goods';
    if (a === 'weapon') this.weapon = v;
    if (a === 'make') g.sect.make(v);
    if (a === 'rack') {
      [this.part, this.weapon] = ['arms', g.state.s.arm];
      return this.open('bag');
    }
    if (a === 'zoom') {
      const box = this.body.querySelector<HTMLElement>('.chart')!;
      if (n) this.zoom(n > 0 ? 1.6 : 0.625, box.clientWidth / 2, box.clientHeight / 2);
      else this.centre(g.player.pos.x, g.player.pos.z);
      return;
    }
    if (a === 'show') {
      const q = SHRINES.find((w) => w.id === v)!;
      this.look.k = Math.max(this.look.k, 5);
      this.centre(q.x, q.z);
      return;
    }
    if (a === 'stall') this.stall = v;
    if (a === 'sell') {
      const k = n || Math.floor(g.state.count(v));
      if (!g.state.pay({ [v]: k })) return;
      g.state.add('stone', payFor(v) * k, true);
      if (!g.state.s.deeds.includes('traded')) g.state.s.deeds.push('traded');
      g.audio.play('pickup');
    }
    if (a === 'buy' && g.state.pay({ stone: askFor(v) * n })) {
      g.state.add(v, n, true);
      if (!g.state.s.deeds.includes('traded')) g.state.s.deeds.push('traded');
      g.audio.play('pickup');
    }
    if (a === 'sail') {
      if (g.wonders.sail(v)) this.close();
      return;
    }
    if (a === 'name') {
      this.body.querySelectorAll('.names button').forEach((b) => b.classList.toggle('sel', (b as HTMLElement).dataset.v === v));
      this.body.querySelector('input')!.value = v;
      this.body.querySelector('.plaque')!.textContent = v;
      return;
    }
    if (a === 'found') {
      const name = this.body.querySelector('input')!.value.trim() || SECT_NAMES[0];
      if (g.sect.found(name, this.site)) this.close();
      return;
    }
    if (a === 'shift') {
      if (g.sect.shift(this.site)) this.close();
      return;
    }
    if (a === 'seek') {
      if (g.survey.on && this.tab === 'sect') g.survey.stop();
      else if (!g.survey.on) g.survey.start();
      this.close();
      return;
    }
    if (a === 'page') {
      this.page = v;
      this.body.scrollTop = 0;
    }
    if (a === 'build') g.sect.build(v);
    if (a === 'brew') g.sect.brew(v);
    if (a === 'forge') g.sect.forge();
    if (a === 'job') g.sect.assign(v, n);
    if (a === 'beacon') {
      this.close();
      if (g.realm.on) g.realm.send({ t: 'sect', k: 'beacon' });
      else g.invasion.warn(20);
      g.rushHome();
      return;
    }
    if (a === 'go') {
      const s = SHRINES.find((q) => q.id === v)!;
      if (!g.state.s.shrines.includes(v)) bus.emit('toast', `The ${s.name} waystone is still asleep`, 'warn');
      else if (g.travel(v)) this.close();
      return;
    }
    if (a === 'quality') g.opts.quality = n;
    if (a === 'size') g.opts.size = n;
    if (a === 'invert') g.opts.invert = !!n;
    if (a === 'lessons') {
      g.opts.lessons = !!n;
      if (n) g.opts.used = {};
    }
    if (['quality', 'size', 'invert', 'lessons'].includes(a)) {
      g.applyOpts();
      g.saveOpts();
    }
    if (a === 'bind') this.catch = [v as Act, n as 0 | 1];
    if (a === 'keys') {
      g.keys.reset();
      g.opts.keys = {};
      g.saveOpts();
    }
    if (a === 'look') {
      if (g.player.calm < 5) bus.emit('toast', 'Not in the middle of a fight', 'warn');
      else {
        g.state.become(g.state.s.female, n);
        g.player.setLook(g.state.s.female, n);
        bus.emit('armed');
        g.state.save();
      }
    }
    if (a === 'full') {
      void g.fullscreen(!!n).then(() => this.isOpen && this.tab === 'opts' && this.draw(true));
      return;
    }
    if (a === 'phone') g.phone.on ? g.phone.stop() : g.phone.open();
    if (a === 'other') {
      if (this.wipeArmed) {
        g.state.save();
        g.realm.forget();
        location.reload();
        return;
      }
      this.wipeArmed = true;
    }
    if (a === 'wipe') {
      if (this.wipeArmed) {
        g.state.wipe();
        location.reload();
        return;
      }
      this.wipeArmed = true;
    }
    this.draw(true);
  }
}
