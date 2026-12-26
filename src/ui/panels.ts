import { bus } from '../core/state';
import { ACTIONS, ARTS, type Act } from '../core/keys';
import { clamp, fmt, hash2 } from '../core/math';
import { AFF_BOND, AFF_COMPANION, ALL_BOSSES, askFor, BUILDINGS, GUARDIANS, ITEMS, JOBS, MAX_BUILDING, MAX_LEVEL, PARTNERS, PASSAGES, payFor, rankOf, REALMS, RECIPES, SECT_NAMES, STAGES, STEP, VOID, WARES, WONDERS, WORTH, type Cost, type Skill } from '../data/content';
import { HEROES } from '../data/heroes';
import { KINDS, SCHOOLS, WEAPONS, weaponOf } from '../data/weapons';
import type { Game } from '../game';
import { isCloudrest, siteCost } from '../data/sects';
import { GOOD_DAY, taskName, taskText } from '../data/tasks';
import { BLESSINGS, floorLevel, FLOORS, floorPay, isMaster, masterOf, startsFor, storeyOf } from '../data/tower';
import { lifeName } from '../data/lives';
import { colossusOf, LAIR } from '../data/week';
import { CAVE, HALF, RING, SECT, SHRINES, SIZE, ZONES } from '../world/layout';
import { AFTER, PATHS, relearn, WAYS } from '../data/paths';
import { AGES, ageOf, EGGS, GROWN, PETS, YOUNG } from '../data/pets';
import { DAY_LENGTH } from '../world/sky';
import chart from '../assets/ui/chart.webp?url';
import { icon } from './icons';
import { brush } from './ink';
import { Leisure } from './leisure';
import type { Page } from './society';
import { clock, el, esc, SEALS, thread, type UI } from './ui';

export type Tab = 'dao' | 'bag' | 'sect' | 'bonds' | 'people' | 'map' | 'opts' | 'found' | 'market' | 'tower' | 'ring' | 'home' | 'lives';
/** Pages without a ribbon of their own, and the one they belong to. */
const UNDER: Partial<Record<Tab, Tab>> = { found: 'sect', market: 'bag', tower: 'map', ring: 'map', home: 'map', lives: 'dao' };
const TABS: [Tab, string][] = [['dao', 'Path'], ['bag', 'Bag'], ['sect', 'Sect'], ['bonds', 'Bonds'], ['people', 'People'], ['map', 'Map'], ['opts', 'Settings']];
const FACES = import.meta.glob('../assets/faces/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
/** The brushed sign of each page. */
const sign = (t: Tab) => brush(({ people: 'unity', tower: 'immortal', ring: 'duel', home: 'rest', lives: 'again' } as Partial<Record<Tab, string>>)[t] ?? t);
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

/** A long wait in words, a short one by the clock. */
const hours = (s: number) => (s < 3600 ? clock(s) : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`);

export class Panels {
  root = el('div', 'scroll off');
  toasts = el('div', 'toasts');
  private tab: Tab = 'dao';
  private body = el('div', 'body');
  private tags = el('nav', 'tags');
  private head = el('header');
  private live = 0;
  private page = 'halls';
  /** Friends or beasts. */
  private ties = 'friends';
  /** Which people are looked at. */
  private circle: Page = 'here';
  /** The state of the realm this page was drawn from. */
  private seen = 0;
  private stall = 'sell';
  private item = '';
  /** What part of the bag is open, and the weapon that is looked at. */
  private part: 'goods' | 'arms' | 'clothes' = 'goods';
  readonly leisure: Leisure;
  private weapon = '';
  private wipeArmed = false;
  /** Goods of which everything is about to be sold, and what has been sold on this visit to the market. */
  private selling = '';
  private sold: [string, number][] = [];
  /** The key slot that is waiting for a new key. */
  private catch: [Act, 0 | 1] | null = null;
  /** The chart: how large, and which part. */
  private look = { k: 0, x: 0, y: 0 };
  private dragged = 0;

  constructor(private g: Game, private ui: UI) {
    this.leisure = new Leisure(g, ui, this);
    this.leisure.listen();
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
    this.selling = '';
    if (!same) {
      this.sold = [];
      this.leisure.shut();
    }
    this.catch = null;
    if (t === 'map') this.look.k = 0;
    g.audio.play(was ? 'ui' : 'page');
    g.input.enabled = false;
    this.root.classList.toggle('alone', !g.started);
    this.root.classList.remove('off');
    this.tags.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.classList.contains(`t-${UNDER[t] ?? t}`)));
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
    this.leisure.shut();
    this.root.classList.add('off');
    this.toasts.replaceChildren();
    this.g.audio.play('page');
    if (!this.g.started) return;
    this.g.input.enabled = true;
    this.g.state.save();
  }
  toggle() {
    if (this.isOpen) this.close();
    else this.open(UNDER[this.tab] ? 'dao' : this.tab);
  }
  step(d: number) {
    const i = TABS.findIndex(([id]) => id === (UNDER[this.tab] ?? this.tab));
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
    this.leisure.mirror.update(dt);
    this.live -= dt;
    if (this.live > 0) return;
    this.live = 1;
    const c = this.body.querySelector('[data-live=inv]');
    if (c) c.textContent = clock(this.g.invasion.eta);
    const b = this.body.querySelector('[data-live=board]');
    if (b) b.textContent = hours(this.g.board.left);
    this.body.querySelectorAll<HTMLElement>('[data-live=full]').forEach((e) => (e.textContent = clock(this.g.pets.sated(e.dataset.v))));
    const f = this.body.querySelector('[data-live=fps]');
    if (f) f.textContent = this.speed();
    // Other people never hold still.
    if (this.g.realm.on && this.g.started && (this.tab === 'people' || (['sect', 'market', 'found', 'ring'].includes(this.tab) && this.seen !== this.g.realm.ver))) this.fresh();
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
  cost(c: Cost, shared = false) {
    const { state, sect } = this.g;
    return `<span class="cost">${Object.entries(c).map(([id, n]) => {
      const have = shared ? sect.store(id) : state.count(id);
      return `<span class="${have >= n ? '' : 'short'}" title="${ITEMS[id].name}"><i>${this.jewel(id)}</i>${fmt(have)}/${fmt(n)}</span>`;
    }).join('')}</span>`;
  }
  /** A thing's picture in its own colour, dark enough to read on silk. */
  jewel(id: string) {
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
      tower: ['The Frozen Pagoda', g.tower.best ? `Your best: floor ${g.tower.best}` : 'Nobody has heard you ring yet'],
      ring: ['The Ring of Nine Swords', g.started && g.week.bouts ? `${g.week.bouts} ${g.week.bouts === 1 ? 'bout' : 'bouts'} won this week` : 'Anew every Monday'],
      home: ['Your cave', g.home.own ? 'Nobody else will ever find it' : ''],
      lives: ['Beginning again', lifeName(s.life)],
    };
    const [title, sub] = titles[this.tab];
    this.seen = g.realm.ver;
    // Scrolling and the chosen button stay where they were when a page is drawn again.
    const keep = still ? [this.body, ...this.body.querySelectorAll('[data-keep]')].map((e) => e.scrollTop) : [];
    const at = document.activeElement as HTMLElement | null;
    const was = still && at && this.root.contains(at) && at.dataset.a ? `[data-a="${at.dataset.a}"]${at.dataset.v ? `[data-v="${at.dataset.v}"]` : ''}${at.dataset.n ? `[data-n="${at.dataset.n}"]` : ''}` : '';
    const purse = g.started && ['sect', 'found', 'market', 'bag', 'home'].includes(this.tab);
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
    this.leisure.hang(this.body);
    if (this.tab === 'map') this.chart();
    if (this.tab === 'opts') this.wire();
    this.body.querySelectorAll<HTMLInputElement>('input[data-pet]').forEach((i) => (i.onchange = () => {
      g.pets.rename(i.dataset.pet!, i.value);
      i.value = g.state.s.beasts[i.dataset.pet!].name;
      i.closest('.friend')!.querySelector('em')!.textContent = i.value;
    }));
    if (this.tab === 'found') {
      const i = this.body.querySelector('input');
      if (i) i.oninput = () => (this.body.querySelector('.plaque')!.textContent = i.value.trim() || SECT_NAMES[0]);
    }
  }

  // Pages ----------------------------------------------------------------------
  private people() {
    return this.ui.society.people(this.circle);
  }
  private ring() {
    return this.leisure.ring();
  }
  private home() {
    return this.leisure.home();
  }
  private lives() {
    return this.leisure.lives();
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
        return `<div class="art item"><span class="pic">${icon(k.icon)}</span><div><b>${k.name}<small>${g.player.costOf(k)} spirit, ${Math.round(g.player.restOf(k) * 10) / 10} s</small></b><p>${k.desc}</p>${this.ways(k)}</div>${g.keys.label(ARTS[i])}</div>`;
      }).join('')}</div>
      <p class="gift"><b>${hero.name}, ${hero.title}.</b> ${hero.gift}: ${hero.say}</p>${this.holy()}</div>`;
  }

  /** The two ways an art can be taught, and the one it has been taught. */
  private ways(k: Skill) {
    const st = this.g.state, mine = st.s.ways[k.id], from = k.level + AFTER;
    if (st.level < from) return `<small class="later">Two ways to teach it open at ${REALMS[from >> 2].name}, ${STAGES[from & 3]}</small>`;
    const price = mine ? relearn(k.level) : 0;
    return `<span class="paths">${PATHS[k.id].map((w, i) => `<button data-a="teach" data-v="${k.id}" data-n="${i + 1}" class="${mine === i + 1 ? 'sel' : ''}" ${mine && mine !== i + 1 && st.count('stone') < price ? 'disabled' : ''}><b>${WAYS[w].name}</b>${WAYS[w].say}${mine && mine !== i + 1 ? ` <i>${this.jewel('stone')}${fmt(price)}</i>` : ''}</button>`).join('')}</span>`;
  }

  /** The five holy beasts: where to look for each, and what it gave to whoever won it over. */
  private holy() {
    const st = this.g.state;
    return `<h4>Holy beasts<u>${GUARDIANS.filter((q) => st.blessed(q.id)).length} of ${GUARDIANS.length} blessings</u></h4><div class="holy">${GUARDIANS.map((q) => `<div class="${st.blessed(q.id) ? 'lit' : ''}" style="--c:${q.color}"><i></i><span><b>${q.name}</b>${st.blessed(q.id) ? q.gift : q.where}</span></div>`).join('')}</div>`;
  }

  private bag() {
    return `<div class="sub">${([['goods', 'Goods'], ['arms', 'Weapons'], ['clothes', 'Clothes']] as const).map(([id, n]) => `<button data-a="shelf" data-v="${id}" class="${this.part === id ? 'sel' : ''}">${n}</button>`).join('')}</div>${this.part === 'arms' ? this.arms() : this.part === 'clothes' ? this.leisure.clothes(false) : this.goods()}`;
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
    const pages: [string, string][] = [['sell', 'Sell'], ['buy', 'Buy'], ...(this.g.realm.on ? [['stalls', 'Stalls of others'] as [string, string]] : []), ['tailor', 'The tailor'], ['sail', 'Passage']];
    const row = (i: string, price: number, buttons: string) => `<div class="item"><span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(st.count(i))}</em></span><div><b>${ITEMS[i].name}</b><p class="price">${this.jewel('stone')}${price} each</p></div><span class="deal">${buttons}</span></div>`;
    let h = `<div class="sub">${pages.map(([id, n]) => `<button data-a="stall" data-v="${id}" class="${this.stall === id ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    if (this.stall === 'sell') {
      const ids = Object.keys(WORTH).filter((i) => st.count(i) >= 1).sort((a, b) => WORTH[b] - WORTH[a]);
      h += ids.length ? `<div class="grid">${ids.map((i) => row(i, payFor(i), `<button class="act" data-a="sell" data-v="${i}" data-n="1">Sell 1</button><button class="act ${this.selling === i ? 'hot' : 'quiet'}" data-a="sell" data-v="${i}" data-n="0">${this.selling === i ? `Sell all ${fmt(Math.floor(st.count(i)))}?` : 'All'}</button>`)).join('')}</div>` : '<p class="empty">You have nothing anyone here would want. Beasts and herbs would change that.</p>';
      if (this.sold.length) h += `<h4>Sold by mistake?</h4><p class="hint">The trader gives back what you sold on this visit, for what you were paid.</p><div class="grid">${this.sold.map(([i, n], k) => `<div class="item"><span class="pic" style="color:${ITEMS[i].color}">${icon(ITEMS[i].icon)}<em>${fmt(n)}</em></span><div><b>${ITEMS[i].name}</b><p class="price">${this.jewel('stone')}${fmt(payFor(i) * n)}</p></div><span class="deal"><button class="act quiet" data-a="unsell" data-n="${k}" ${st.count('stone') >= payFor(i) * n ? '' : 'disabled'}>Take back</button></span></div>`).join('')}</div>`;
    } else if (this.stall === 'buy') {
      const day = Math.floor(st.s.play / DAY_LENGTH);
      const out = [...WARES].sort((a, b) => hash2(day, WARES.indexOf(a) + 7) - hash2(day, WARES.indexOf(b) + 7)).slice(0, 5);
      h += `<div class="grid">${out.map((i) => row(i, askFor(i), [1, 5].map((n) => `<button class="act ${n > 1 ? 'quiet' : ''}" data-a="buy" data-v="${i}" data-n="${n}" ${st.count('stone') >= askFor(i) * n ? '' : 'disabled'}>Buy ${n}</button>`).join(''))).join('')}</div><p class="hint">Other goods come in with the morning ships.</p>`;
    } else if (this.stall === 'tailor') h += this.leisure.clothes(true);
    else if (this.stall === 'stalls') h += this.ui.society.stalls();
    else
      h += `<div class="grid">${PASSAGES.map(([id, fare, say]) => `<div class="item"><span class="pic">${icon('ship')}</span><div><b>${SHRINES.find((q) => q.id === id)!.name}</b><p>${say}</p><div class="row">${this.cost({ stone: fare })}<button class="act" data-a="sail" data-v="${id}" ${st.count('stone') >= fare ? '' : 'disabled'}>Sail</button></div></div></div>`).join('')}</div><p class="hint">The voyage takes the best part of a day.</p>`;
    return h;
  }

  /** The foot of the pagoda: where to begin, who is up there, and how far others have come. */
  private tower() {
    const { g } = this;
    const { tower, realm, state } = g;
    const { best } = tower, next = best + 1, starts = startsFor(best).slice(-6);
    const gifts = (c: Cost) => `<span class="cost">${Object.entries(c).map(([id, n]) => `<span title="${ITEMS[id].name}"><i>${this.jewel(id)}</i>${fmt(n)}</span>`).join('')}</span>`;
    const strength = (n: number) => rankOf(floorLevel(n));
    const mates = [...tower.calls].filter(([id]) => realm.mate(id)), own = tower.left ? tower.calls.get(realm.id) : 0;
    const lost = state.level < floorLevel(next) - 3;
    return `<div><p>Seven storeys, and a bell on every one of them. Ring, and the sound carries you up to a court above the clouds. Somebody answers every bell, and each is stronger than the last. Nobody leaves the ground there, and whoever falls wakes at the door.</p>
      ${mates.map(([id, n]) => `<div class="item"><span class="pic">${icon('people')}</span><div><b>${esc(realm.people.get(id)?.name ?? 'A friend')} is at floor ${n}</b><p>Climb with them. Floors count for you from ${next} on.</p></div><button class="act hot" data-a="climb" data-v="mate" data-n="${id}">Join them</button></div>`).join('')}
      ${own ? `<div class="item"><span class="pic">${icon('people')}</span><div><b>Your friends are at floor ${own}</b><p>They climb on without you. A new run can begin once they have come down.</p></div><button class="act hot first" data-a="climb" data-v="mate" data-n="${realm.id}">Back up to them</button></div>` : `<h4>Where to begin</h4><div class="grid">${starts.map((n) => `<div class="item"><span class="pic">${icon('bell')}<em>${n}</em></span><div><b>Floor ${n}</b><p>${storeyOf(n).name}. ${strength(n)}</p></div><button class="act ${n === starts[starts.length - 1] ? 'hot first' : 'quiet'}" data-a="climb" data-n="${n}">Ring</button></div>`).join('')}</div>`}
      <p class="hint">${lost ? 'Those who wait above are far stronger than you are now. ' : ''}A run can begin behind every fifth floor you have cleared.${realm.on ? ' Your team can join you at any time.' : ''}</p></div>
      <div><h4>Floor ${next}</h4><p>${strength(next)}. The first time it is cleared, it pays:</p>${gifts(floorPay(next))}
      ${isMaster(next) ? '' : `<p>${masterOf(Math.ceil(next / 5) * 5)[1]} waits on floor ${Math.ceil(next / 5) * 5}.</p>`}
      <h4>Blessings<u>${tower.blessings} of ${BLESSINGS}</u></h4><p>${tower.blessings ? `Attack and health ${tower.blessings * 2}% higher, for good. ` : ''}${tower.blessings < BLESSINGS ? `The next comes with floor ${(tower.blessings + 1) * FLOORS}.` : ''}</p>
      ${realm.on ? this.ui.society.climbers() : ''}</div>`;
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
    const open = g.board.tasks.filter((t) => !t.done).length;
    const pages: [string, string][] = [['halls', 'Halls'], ['tasks', open ? `Tasks (${open})` : 'Tasks'], ['pills', 'Pills'], ['forge', 'Forge'], ['people', 'Disciples'], ...(others ? [['members', `Members${rank >= 2 && g.realm.sect?.asks.length ? ` (${g.realm.sect.asks.length})` : ''}`], ['chest', 'Chest'], ['war', g.realm.wars.mine ? 'Wars (now)' : 'Wars']] as [string, string][] : [])];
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
    else if (this.page === 'tasks') h += this.tasks();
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

  /** A button that points the way to an errand, or lets it go again. */
  private trail(id: string) {
    const on = this.g.state.s.follow === id;
    return `<button class="act ${on ? 'quiet' : ''}" data-a="trail" data-v="${id}">${on ? 'Stop following' : 'Show me the way'}</button>`;
  }
  /** The board: three small jobs a day. */
  private tasks() {
    const { board, state } = this.g;
    const { tasks } = board;
    board.look();
    if (!tasks.length) return '<p class="empty">The board is empty. New jobs are put up in a moment.</p>';
    const gifts = (c: Cost) => `<span class="cost">${Object.entries(c).map(([id, n]) => `<span title="${ITEMS[id].name}"><i>${this.jewel(id)}</i>${fmt(n)}</span>`).join('')}</span>`;
    const all = tasks.every((t) => t.done), full = board.days + (all ? 0 : 1);
    return `<div class="grid">${tasks.map((t, i) => {
      const got = t.kind === 'deliver' && !t.done ? Math.min(t.n, state.count(t.id)) : t.got;
      return `<div class="item job-slip ${t.done ? 'over' : ''}"><span class="pic">${icon(t.done ? 'check' : t.kind === 'hunt' ? 'sword' : t.kind === 'gather' ? 'hand' : 'bag')}</span><div><b>${taskName(t)}</b>
        <span class="lamps" aria-label="${got} of ${t.n}">${Array.from({ length: t.n }, (_, k) => `<i class="${k < got ? 'on' : ''}"></i>`).join('')}</span><p>${t.done ? 'Done, and paid.' : taskText(t)}</p>
        ${t.done ? '' : `<div class="row">${gifts(board.pay(i))}${this.trail(`task:${i}`)}</div>`}</div></div>`;
    }).join('')}
      <div class="item job-slip ${all ? 'over' : 'chest'}"><span class="pic">${icon(all ? 'check' : 'crown')}</span><div><b>${all ? 'The chest is yours' : full % GOOD_DAY ? 'When all three are done' : 'When all three are done: the better chest'}</b><p>${all ? 'Three new jobs come at midnight.' : `The elders open a chest. Every ${GOOD_DAY}th full day it is a better one: this would be full day ${full}.`}</p>
        <div class="row">${gifts(board.chest())}</div></div></div></div>
      <p class="hint">New jobs in <span data-live="board">${hours(board.left)}</span>. Each job also earns the sect a little renown.</p>`;
  }

  private bonds() {
    const { eggs } = this.g.state;
    const pages = [['friends', 'Companions'], ['beasts', eggs ? `Spirit beasts (${eggs})` : 'Spirit beasts']];
    return `<div class="sub">${pages.map(([id, n]) => `<button data-a="ties" data-v="${id}" class="${this.ties === id ? 'sel' : ''}">${n}</button>`).join('')}</div>${this.ties === 'beasts' ? this.beasts() : this.friends()}`;
  }
  /** The spirit beasts: those that have hatched, and the eggs that wait. */
  private beasts() {
    const { state, pets } = this.g;
    const { s } = state;
    const next = EGGS.find((r) => r > s.realm);
    return PETS.map((d) => {
      const b = s.beasts[d.id], pic = face(`beast-${d.id}`);
      const card = (name: string, rest: string) => `<section class="friend beast ${b ? '' : 'egg'}" style="--c:${d.color}"><div class="face">${pic ? `<img src="${pic}" alt="" />` : ''}<em>${esc(name)}</em></div>${rest}</section>`;
      const about = `<p>${d.say}</p><p class="habit">${d.way}</p>`;
      if (!b) return card(d.kind, `${about}${state.eggs ? `<button class="act hot" data-a="hatch" data-v="${d.id}">Warm the egg</button>` : `<small>${next === undefined ? 'Three beasts are as many as one heart holds.' : `The next egg comes with ${REALMS[next].name}.`}</small>`}`);
      const here = s.beast === d.id, age = ageOf(b.grown), full = pets.sated(d.id);
      return card(b.name, `<small>${d.kind}, ${AGES[age].toLowerCase()}${here ? ', walking with you' : ''}</small>
        <div class="thread"><i style="width:${b.grown}%"></i><u class="${age ? 'tied' : ''}" style="left:${YOUNG}%"></u></div>
        <small>${age === 2 ? 'Fully grown. It can carry you.' : `Growth ${Math.floor(b.grown)} of ${GROWN}. It grows by eating, and by hunting beside you.`}</small>${about}
        <div class="meals"><small>${full > 0 ? `Fed: 15% stronger for <span data-live="full" data-v="${d.id}">${clock(full)}</span>` : 'Hungry. A meal helps it grow and makes it 15% stronger.'}</small>${full > 0 ? '' : d.eats.map((c, i) => `<button class="act quiet" data-a="feed" data-v="${d.id}" data-n="${i}" ${state.has(c) ? '' : 'disabled'}>Feed ${this.cost(c)}</button>`).join('')}</div>
        <label class="own">Its name<input type="text" maxlength="16" value="${esc(b.name)}" data-pet="${d.id}" /></label>
        <div class="row"><button class="act ${here ? 'quiet' : ''}" data-a="heel" data-v="${here ? '' : d.id}">${here ? 'Let it rest' : 'Walk with me'}</button>${here && age === 2 ? '<button class="act" data-a="ride">Ride</button>' : ''}</div>`);
    }).join('');
  }
  private friends() {
    const { g } = this;
    return PARTNERS.map((d) => {
      const p = g.partners.list.find((q) => q.def === d)!;
      const b = p.bond;
      const far = Math.hypot(d.x - g.player.pos.x, d.z - g.player.pos.z);
      if (!b.met) return `<section class="friend"><div class="face">${brush('bonds')}<em>Someone unmet</em></div><p>${d.title}. Somewhere near ${ZONES.find((z) => Math.hypot(z.x - d.x, z.z - d.z) < z.r)?.name ?? (d.id === 'lin' ? 'Mirror Lake' : 'Jade Hollow')}, ${Math.round(far)} m away.</p></section>`;
      const step = b.bonded ? `Your ${p.tie}. Their gift is yours for good.` : b.aff >= AFF_BOND ? 'Offer the twin jade pendants when you next speak.' : b.aff >= AFF_COMPANION ? `Will travel with you. ${p.kin ? 'An oath' : 'A Dao bond'} needs ${AFF_BOND}.` : `Will travel with you at ${AFF_COMPANION} affinity.`;
      const tale = g.tales.state(d.id);
      return `<section class="friend" style="--c:${d.color}"><div class="face">${face(d.id) ? `<img src="${face(d.id)}" alt="" />` : ''}<em>${d.name}</em></div><small>${d.title}${p.follows ? ', travelling with you' : ''}</small>${thread(b.aff)}<small>Affinity ${Math.floor(b.aff)}. ${step}</small><p>${d.bonus}</p>
        ${tale ? `<div class="story"><b>${esc(tale.title)}</b><small>${this.ui.say(tale.text)}</small>${tale.go ? this.trail(`tale:${d.id}`) : ''}</div>` : ''}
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
    const cur = g.quests.shown;
    const m = g.quests.mark;
    const seen = WONDERS.filter((w) => s.found.includes(w.id));
    const told = WONDERS.filter((w) => !s.found.includes(w.id) && s.deeds.includes(`heard:${w.id}`));
    const dot = (x: number, z: number, cls: string, name: string, c = '') => `<span class="pin" style="${at(x, z)}"><i class="dot ${cls}" ${c ? `style="--c:${c}"` : ''} title="${esc(name)}"></i></span>`;
    return `<div class="chart"><div class="land"><img src="${chart}" alt="" draggable="false" />
        ${ALL_BOSSES.filter((b) => !(b.id in s.bosses)).map((b) => dot(b.x, b.z, GUARDIANS.some((q) => q.id === b.id) ? 'boss holy' : 'boss', `${b.name}. ${rankOf(b.level)}`, GUARDIANS.find((q) => q.id === b.id)?.color)).join('')}
        ${dot(RING.x, RING.z, 'ring', 'The Ring of Nine Swords')}${g.week.awake ? dot(LAIR.x, LAIR.z, 'titan', `${colossusOf(g.week.n).name}, awake until Monday`) : ''}${g.home.own ? dot(CAVE.x, CAVE.z, 'cave', 'Your cave') : ''}
        ${seen.map((w) => dot(w.x, w.z, 'wonder', w.name)).join('')}
        ${told.map((w) => dot(w.x, w.z, 'rumour', `${w.name}, so they say`)).join('')}
        ${g.partners.list.filter((q) => q.bond.met).map((q) => dot(q.pos.x, q.pos.z, 'friend', q.def.name, q.def.color)).join('')}
        ${SHRINES.map((q) => `<span class="pin" style="${at(q.x, q.z)}"><button class="ws ${s.shrines.includes(q.id) ? 'lit' : ''}" data-a="go" data-v="${q.id}" aria-label="${q.name}">${icon('shrine')}</button><span class="zn">${q.name}</span></span>`).join('')}
        ${this.ui.map.lands().map((q) => `<span class="pin" style="${at(q.x, q.z)}"><i class="dot seat ${q.mine ? 'mine' : ''} ${q.war ? 'war' : ''}"></i><span class="zn seat">${esc(q.name)}</span></span>`).join('')}
        ${this.others(dot)}
        ${m ? `<span class="pin" style="${at(m.x, m.z)}"><i class="goal"></i></span>` : ''}
        <span class="pin" style="${at(p.x, p.z)}"><svg class="me" viewBox="-12 -12 24 24" style="transform:rotate(${(180 - (g.player.yaw * 180) / Math.PI).toFixed(1)}deg)"><path d="M0-10 7 8 0 4-7 8z"/></svg></span></div>
        <div class="zoom"><button data-a="zoom" data-n="1" aria-label="Closer">${icon('plus')}</button><button data-a="zoom" data-n="-1" aria-label="Wider">${icon('minus')}</button><button data-a="zoom" data-n="0" aria-label="Where I am">${icon('here')}</button></div></div>
      <div class="aside" data-keep>${cur ? `<h4>${cur.title}</h4><p>${this.ui.say(cur.text)}</p>` : ''}
        ${this.leisure.cave()}${this.holy()}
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
    if (v.k !== this.named || !land.dataset.named) {
      this.named = v.k;
      land.dataset.named = '1';
      this.space(land);
    }
  }
  private named = 0;
  /** Names move out of each other's way: below their mark, above it, to its right, to its left. One that finds no room waits for the pointer. */
  private space(land: HTMLElement) {
    const kept: { l: number; r: number; t: number; b: number }[] = [];
    const names = [...land.querySelectorAll<HTMLElement>('.zn')];
    for (const e of names) e.classList.remove('hid', 'up', 'right', 'left');
    const all = names.filter((e) => e.offsetWidth).map((e) => ({ e, lit: Number(!!e.previousElementSibling?.classList.contains('lit') || e.classList.contains('seat')) })).sort((a, b) => b.lit - a.lit);
    // The marks themselves are in the way too.
    const marks = [...land.querySelectorAll<HTMLElement>('.ws, .dot.seat')].map((e) => ({ e, q: e.getBoundingClientRect() }));
    for (const { e } of all) {
      const own = e.previousElementSibling;
      const fits = ['', 'up', 'right', 'left'].some((way) => {
        e.classList.remove('up', 'right', 'left');
        if (way) e.classList.add(way);
        const q = e.getBoundingClientRect(), box = { l: q.left - 2, r: q.right + 2, t: q.top, b: q.bottom };
        const hits = (o: { l: number; r: number; t: number; b: number }) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t;
        if (kept.some(hits) || marks.some((m) => m.e !== own && hits({ l: m.q.left, r: m.q.right, t: m.q.top, b: m.q.bottom }))) return false;
        kept.push(box);
        return true;
      });
      if (!fits) {
        e.classList.remove('up', 'right', 'left');
        e.classList.add('hid');
      }
    }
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
    const own = this.leisure.act(a, v, n);
    if (own) {
      if (own !== 'gone') this.draw(true);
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
    if (a === 'climb') {
      this.close();
      if (v === 'mate') g.tower.join(n);
      else g.tower.begin(n);
      return;
    }
    if (a === 'teach') {
      const k = this.ui.arts.find((q) => q.id === v);
      if (k && g.state.teach(k, n)) {
        g.audio.play('stage');
        g.state.save();
      }
    }
    if (a === 'trail') g.quests.follow(v);
    if (a === 'ties') {
      this.ties = v;
      this.body.scrollTop = 0;
    }
    if (a === 'hatch') g.pets.hatch(v);
    if (a === 'feed') g.pets.feed(v, n);
    if (a === 'heel') g.pets.call(v);
    if (a === 'ride') {
      this.close();
      g.pets.ride();
      return;
    }
    if (a === 'item') this.item = v;
    if (a === 'use') g.take(v);
    if (a === 'shelf') this.part = v as 'goods';
    if (a === 'shelf' || a === 'stall') this.leisure.shut();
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
      if (!n && k > 1 && this.selling !== v) {
        this.selling = v;
        return this.draw(true);
      }
      if (!g.state.pay({ [v]: k })) return;
      g.state.add('stone', payFor(v) * k, true);
      const last = this.sold.find((q) => q[0] === v);
      if (last) last[1] += k;
      else this.sold = [[v, k] as [string, number], ...this.sold].slice(0, 6);
      if (!g.state.s.deeds.includes('traded')) g.state.s.deeds.push('traded');
      g.audio.play('pickup');
    }
    this.selling = '';
    if (a === 'unsell') {
      const [i, k] = this.sold[n] ?? [];
      if (!i || !k || !g.state.pay({ stone: payFor(i) * k })) return;
      g.state.add(i, k, true);
      this.sold.splice(n, 1);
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
