import * as THREE from 'three';
import { bus } from '../core/state';
import { ARTS, type Act } from '../core/keys';
import { clamp, damp, fmt } from '../core/math';
import { artsOf } from '../data/arts';
import { AFTER } from '../data/paths';
import { AFF_BOND, AFF_COMPANION, ITEMS, rankOf, rarity, REALMS, SKILLS, STAGES } from '../data/content';
import { HEROES } from '../data/heroes';
import { SCHOOLS } from '../data/weapons';
import type { Game } from '../game';
import type { PadState } from '../pad/host';
import { PILLAR } from '../world/layout';
import type { Bond, Save } from '../core/state';
import { WHY } from '../net/realm';
import type { Choice } from '../systems/partners';
import { icon } from './icons';
import { bagua, brush } from './ink';
import { MapArt } from './map';
import { Panels, type Tab } from './panels';
import { Society } from './society';

export const el = <T extends HTMLElement = HTMLElement>(tag: string, cls = '', html = '') => {
  const e = document.createElement(tag) as T;
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The emblem of each realm. */
export const SEALS = ['qi', 'base', 'core', 'soul', 'spirit', 'void', 'unity', 'vast', 'storm', 'immortal'];

/** Only touch the DOM when a value really changed. */
const memo = new WeakMap<Element, Record<string, string>>();
export function put(e: Element, key: string, v: string, apply: (v: string) => void) {
  let m = memo.get(e);
  if (!m) memo.set(e, (m = {}));
  if (m[key] === v) return;
  m[key] = v;
  apply(v);
}
export const text = (e: HTMLElement, v: string) => put(e, 'text', v, () => (e.textContent = v));
export const css = (e: HTMLElement, k: string, v: string) => put(e, k, v, () => e.style.setProperty(k, v));
export const show = (e: HTMLElement, on: boolean) => put(e, 'show', String(on), () => e.classList.toggle('off', !on));
export const flag = (e: HTMLElement, c: string, on: boolean) => put(e, 'c:' + c, String(on), () => e.classList.toggle(c, on));

const V = new THREE.Vector3();
/** Anybody who can be spoken to. Those who keep a bond with the hero show it; children and people on benches are framed lower. */
export interface Speaker {
  human: { group: THREE.Object3D };
  yaw: number;
  def: { name: string; title: string };
  bond?: Bond;
  /** What a sealed bond makes of the two. */
  tie?: string;
  tall?: number;
  /** Where the face will be turned, if not straight ahead. */
  front?: number;
  /** Stands in a narrow room: the camera comes nearer. */
  close?: boolean;
}
interface Tag {
  root: HTMLElement;
  fill: HTMLElement;
  foot: HTMLElement;
  name: HTMLElement;
}
/** Which button on the phone does the same as a key. */
const ON_PHONE: Partial<Record<Act, string>> = { use: 'hand', sit: 'sit', jump: 'jump', fly: 'fly', attack: 'sword', dodge: 'dodge', guard: 'shield', menu: 'dao', heal: 'pill', rise: 'bolt', home: 'skull', ...Object.fromEntries(SKILLS.map((k, i) => [ARTS[i], k.icon])) };
/** The four brothers or the four sisters to choose from, and what there is to know about the one who is looked at. */
const castOf = (female: boolean, look: number) => {
  const all = HEROES[Number(female)], h = all[look];
  return `<div class="duo"><button type="button" class="${female ? '' : 'sel'}">Brother</button><button type="button" class="${female ? 'sel' : ''}">Sister</button></div>
    <div class="looks" role="group" aria-label="Who it is">${all.map((q, i) => `<button type="button" class="${i === look ? 'sel' : ''}">${icon(SCHOOLS[q.arm].icon)}<span>${q.name}</span></button>`).join('')}</div>
    <section class="bio"><b>${h.title}</b><p>${h.line}</p><small><u>${SCHOOLS[h.arm].name}</u>${SCHOOLS[h.arm].way} ${SCHOOLS[h.arm].ride}</small><small><u>${h.gift}</u>${h.say}</small></section>`;
};
/** What an art leaves on the body for a while, and what it does there. */
const WARDS = [['iron', 'shield', 'Blows hurt 40% less'], ['bell', 'bell', 'The bell takes 70%'], ['might', 'banner', 'You strike 25% harder'], ['still', 'orb', 'Blows hurt 30% less']] as const;
const PAGES: Act[] = ['dao', 'bag', 'sect', 'bonds', 'people', 'map'];

/** Hints that go away once a thing has been done often enough. `need` counts presses, or seconds for moving and looking. */
interface Lesson {
  id: string;
  acts: Act[];
  say: string;
  need: number;
  when: (g: Game) => boolean;
}
const afoot = (g: Game) => !g.player.aloft && g.player.mode !== 'sit' && g.player.mode !== 'swim';
const LESSONS: Lesson[] = [
  { id: 'look', acts: [], say: 'Look around', need: 5, when: () => true },
  { id: 'move', acts: ['north', 'west', 'south', 'east'], say: 'Walk', need: 6, when: afoot },
  { id: 'jump', acts: ['jump'], say: 'Jump', need: 4, when: afoot },
  { id: 'attack', acts: ['attack'], say: 'Strike', need: 8, when: afoot },
  { id: 'dodge', acts: ['dodge'], say: 'Dodge', need: 4, when: (g) => afoot(g) },
  { id: 'guard', acts: ['guard'], say: 'Guard. Raised just as a blow lands, it turns it back', need: 5, when: (g) => afoot(g) && g.enemies.threat(g.player.pos, 14) },
  { id: 'lock', acts: ['lock'], say: 'Keep your eyes on one enemy', need: 2, when: (g) => afoot(g) && !g.player.lock && g.enemies.threat(g.player.pos, 14) },
  { id: 'menu', acts: ['menu'], say: 'Open the scroll', need: 3, when: afoot },
  { id: 'map', acts: ['map'], say: 'Map', need: 2, when: (g) => afoot(g) && g.state.s.quest > 1 },
  { id: 'dive', acts: ['sit'], say: 'Dive', need: 4, when: (g) => g.player.mode === 'swim' },
  { id: 'surface', acts: ['jump'], say: 'Swim up', need: 4, when: (g) => g.player.mode === 'swim' && g.player.sunk },
  { id: 'leap', acts: ['jump'], say: 'Leap out of the water', need: 3, when: (g) => g.player.mode === 'swim' && !g.player.sunk },
  { id: 'wind', acts: ['jump'], say: 'Leap into the rising wind', need: 3, when: (g) => g.player.lifted && afoot(g) },
  { id: 'climb', acts: ['jump'], say: 'Rise', need: 4, when: (g) => g.player.mode === 'fly' },
  { id: 'land', acts: ['fly'], say: 'Land', need: 3, when: (g) => g.player.mode === 'fly' },
  { id: 'step', acts: ['fly'], say: 'Void Step where you look. Hold it to go on', need: 6, when: (g) => g.player.canStep },
  { id: 'ride', acts: ['ride'], say: 'Ride your spirit beast', need: 3, when: (g) => afoot(g) && g.pets.grown && !g.player.riding && !g.enemies.threat(g.player.pos, 20) },
  { id: 'walk', acts: ['jump', 'sit'], say: 'Rise and sink', need: 5, when: (g) => g.player.mode === 'void' },
];

export class UI {
  root = document.getElementById('ui')!;
  hud = el('div', 'hud off');
  panels: Panels;
  /** What belongs to the other players. */
  society: Society;
  map: MapArt;
  talking = false;
  /** The game waits behind this card. */
  resting: HTMLElement | null = null;
  private q: Record<string, HTMLElement> = {};
  private tokens = new Map<Act, { root: HTMLElement; cd: HTMLElement; n: HTMLElement }>();
  private nums: HTMLElement[] = [];
  private numI = 0;
  private tags: Tag[] = [];
  private feed: { id: string; n: number; e: HTMLElement; n0: HTMLElement; t: number }[] = [];
  private banners: { title: string; sub: string; tone: string; place?: boolean }[] = [];
  private bannerT = 0;
  private toasts: HTMLElement[] = [];
  private zone = '';
  private mini: CanvasRenderingContext2D;
  private miniT = 0;
  private lessons = new Map<string, HTMLElement>();
  talkEl = el('div', 'talk off');
  private useAct: (() => void) | null = null;
  private useIcon = '';
  private blur = 0;

  constructor(private g: Game) {
    this.map = new MapArt(g);
    this.panels = new Panels(g, this);
    this.root.append(this.hud, this.talkEl, this.panels.root);
    this.hud.innerHTML = `
      <section class="tale off" data-r="quest"><b data-r="qT"></b><p data-r="qD"></p><span class="beads off" data-r="qN"></span></section>
      <section class="luopan">
        <div class="dial"><canvas data-r="mini" width="400" height="400"></canvas>${bagua('', 87, 0.62)}<span class="day" data-r="day"><i></i></span></div>
        <b class="zone" data-r="zoneT"></b>
        <div class="tallies" data-r="tallies"></div>
      </section>
      <div class="top">
        <div class="boss off" data-r="boss"><b data-r="bossN"></b><span class="rail"><i data-r="bossF"></i></span><em><i data-r="bossS"></i></em></div>
        <div class="alarm off" data-r="alarm"><b data-r="alarmT"></b><span class="rail"><i data-r="alarmF"></i></span><em data-r="alarmS"></em></div>
        <div class="survey off" data-r="survey"></div>
        <div class="toasts" data-r="toasts"></div>
      </div>
      <div class="banner off" data-r="banner"><b></b><i></i><span></span></div>
      <div class="feed" data-r="feed"></div>
      <div class="mark off" data-r="mark"><i></i><span data-r="markT"></span></div>
      <div class="bared off" data-r="bared"></div>
      <div class="lock off" data-r="lock"><svg viewBox="-20 -20 40 40"><path d="M-17 0A17 17 0 0 1-12-12M0-17A17 17 0 0 1 12-12M17 0A17 17 0 0 1 12 12M0 17A17 17 0 0 1-12 12"/></svg></div>
      <section class="sitting off" data-r="breath">
        <div class="wheel" data-r="wheel"><span class="rim"></span>${bagua('', 90, 0.5)}<span class="target"></span><span class="ring" data-r="ring"></span></div>
        <div class="say"><b data-r="breathT"></b><span data-r="rate"></span><span data-r="riseT"></span></div>
      </section>
      <section class="belt" data-r="belt">
        <div class="blade hp" data-r="hpB"><span class="edge"></span><span class="well"><i class="lag" data-r="hpLag"></i><i class="now" data-r="hp"></i></span><em data-r="hpT"></em></div>
        <div class="core" data-r="core"><svg class="qi" viewBox="0 0 100 100"><circle class="bed" cx="50" cy="50" r="28"/><circle class="run" cx="50" cy="50" r="28" pathLength="100" data-r="qi"/></svg><span data-r="glyph"></span><span class="stages" data-r="stages">${[0, 1, 2, 3].map((i) => `<i style="transform:rotate(${(i - 1.5) * 27}deg) translateY(3.05rem)"></i>`).join('')}</span></div>
        <div class="blade sp"><span class="edge"></span><span class="well"><i class="now" data-r="sp"></i></span><em data-r="spT"></em></div>
        <div class="arts l" data-r="artsL"></div><div class="arts r" data-r="artsR"></div>
      </section>
      <div class="wards" data-r="wards">${WARDS.map(([, ic, say]) => `<span class="off">${icon(ic)}<b></b><small>${say}</small></span>`).join('')}</div>
      <div class="lungs off" data-r="lungs">${'<i></i>'.repeat(10)}</div>
      <div class="asks"><div class="ask call off" data-r="call"></div><div class="ask use off" data-r="use"></div></div>
      <ul class="lessons" data-r="lessons"></ul>
      <div class="vig" data-r="vig"></div>`;
    this.hud.querySelectorAll<HTMLElement>('[data-r]').forEach((e) => (this.q[e.dataset.r!] = e));
    this.mini = (this.q.mini as HTMLCanvasElement).getContext('2d')!;
    for (let i = 0; i < 30; i++) {
      const e = el('div', 'num');
      this.nums.push(e);
      this.hud.append(e);
    }
    for (let i = 0; i < 9; i++) {
      const root = el('div', 'tag off', '<b></b><span><i></i></span><em><i></i></em>');
      this.tags.push({ root, name: root.children[0] as HTMLElement, fill: root.querySelector('span i')!, foot: root.querySelector('em i')! });
      this.hud.prepend(root);
    }
    const token = (a: Act, ic: string, side: 'artsL' | 'artsR', extra = '') => {
      const root = el('div', `token t-${a}`, `<span class="disc">${icon(ic)}</span><i class="cd"></i><em></em>${extra}<span class="key"></span>`);
      this.q[side].append(root);
      this.tokens.set(a, { root, cd: root.querySelector('.cd')!, n: root.querySelector('em')! });
    };
    token('heal', 'pill', 'artsL', '<u></u>');
    SKILLS.slice(0, 5).forEach((k, i) => token(ARTS[i], k.icon, 'artsL'));
    token('fly', 'fly', 'artsR');
    SKILLS.slice(5).forEach((k, i) => token(ARTS[i + 5], k.icon, 'artsR'));
    for (const [t, ic] of [['dao', 'dao'], ['bag', 'bag'], ['sect', 'hall'], ['bonds', 'bond'], ['people', 'people'], ['map', 'map']] as const) {
      const b = el('div', `tally m-${t}`, `${icon(ic)}<span class="key"></span>`);
      this.q.tallies.append(b);
      this.q['m-' + t] = b;
    }
    this.society = new Society(g, this);
    this.listen();
  }

  /** The key, mouse button or phone button for an action, as a small picture. */
  glyph(a: Act) {
    if (this.g.input.by === 'phone') return `<kbd class="cap pad">${icon(ON_PHONE[a] ?? 'dao')}</kbd>`;
    return this.g.keys.label(a);
  }
  /** Text in which {use} and the like stand for whatever the player presses. */
  /** The ten arts of the weapon that is carried. */
  get arts() {
    return artsOf(this.g.state.weapon.arm);
  }
  say(t: string) {
    // {art8} is whatever art opens at level 8 to those who carry this weapon.
    return esc(t).replace(/\{art(\d+)\}/g, (_, l: string) => this.arts.find((k) => k.level === Number(l))?.name ?? '').replace(/\{(\w+)\}/g, (_, a: string) => this.glyph(a as Act));
  }
  /** Changes whenever key pictures have to be drawn again. */
  private get ver() {
    return `${this.g.keys.version}${this.g.input.by}`;
  }

  private listen() {
    const { g } = this;
    bus.on('toast', (t: string, tone = 'info') => this.toast(t, tone));
    bus.on('banner', (title: string, sub: string, tone = 'gold', place = false) => {
      // Only the latest place is worth announcing.
      if (place) this.banners = this.banners.filter((b) => !b.place);
      // A new realm has an announcement of its own.
      if (REALMS.some((r) => r.name === title)) return;
      this.banners.push({ title, sub, tone, place });
    });
    bus.on('item', (id: string, n: number) => this.item(id, n));
    bus.on('realm', (r: number) => {
      const h = el('div', 'heaven', `${bagua('', 90, 0.6)}${brush(SEALS[r], '', 2.1, 0.5)}<b>${REALMS[r].name}</b><span>${this.say(REALMS[r].unlock)}</span>`);
      h.style.setProperty('--c', REALMS[r].color);
      this.hud.append(h);
      setTimeout(() => h.remove(), 6500);
      this.taught();
    });
    bus.on('stage', () => {
      g.audio.play('stage');
      this.toast(`${STAGES[g.state.s.stage]} stage reached`, 'good');
      g.vfx.beam(g.player.pos, REALMS[g.state.s.realm].color, 1.6, 16, 1.1);
      const art = this.arts.find((k) => k.level === g.state.level && k.level % 4);
      if (art) this.banners.push({ title: art.name, sub: 'A new art opens', tone: 'gold' });
      this.taught();
    });
    bus.on('peak', () => {
      g.audio.play('gong');
      this.toast('Your qi is full. The next realm is in reach', 'good');
    });
    bus.on('quest', (t: string) => {
      this.toast(`Done: ${t}`, 'good');
      const e = this.q.quest;
      e.classList.remove('new');
      void e.offsetWidth;
      e.classList.add('new');
    });
    bus.on('breath', (k: string) => {
      const b = this.q.breath;
      b.classList.remove('perfect', 'good', 'miss');
      void b.offsetWidth;
      b.classList.add(k);
      this.word = { t: 1.1, v: k === 'perfect' ? 'Perfect' : k === 'good' ? 'Good' : 'Too early' };
    });
    bus.on('sit', () => {
      this.q.breath.classList.remove('perfect', 'good', 'miss');
      this.word.t = 0;
    });
    // Using a thing is how its hint is learned.
    g.input.onUse = (a) => g.opts.lessons && this.learn(this.meant(a), 1);
    g.input.onBy = () => this.remote();
  }
  /** The hint a key press belongs to: some keys do another thing in the air and in the water. */
  private meant(a: Act) {
    const p = this.g.player;
    if (a === 'fly') return p.canStep ? 'step' : 'land';
    if (p.mode === 'void' && (a === 'jump' || a === 'sit')) return 'walk';
    if (p.mode === 'swim') return a === 'sit' ? 'dive' : a !== 'jump' ? a : p.sunk ? 'surface' : 'leap';
    return a !== 'jump' ? a : p.mode === 'fly' ? 'climb' : p.lifted ? 'wind' : a;
  }
  private word = { t: 0, v: '' };

  // Keys -----------------------------------------------------------------------
  /** Whatever is on top and wants the keys, or null while playing. */
  layer(): HTMLElement | null {
    const modals = this.root.querySelectorAll<HTMLElement>('.modal');
    if (modals.length) return modals[modals.length - 1];
    if (this.talking) return this.talkEl;
    if (this.panels.isOpen) return this.panels.root;
    return this.root.querySelector<HTMLElement>('.title');
  }
  /** Every key comes here before it reaches the hero. */
  key(code: string, acts: Act[]): boolean {
    const { g, panels } = this;
    if (panels.catching) return panels.caught(code);
    if (this.society.writing) {
      if (code === 'Escape') this.society.close();
      return true;
    }
    const top = this.layer();
    if (code === 'Escape') {
      this.back();
      return true;
    }
    if (!top) {
      if (!g.started) return false;
      if (this.society.press(acts)) return true;
      if (!g.player.alive) return false;
      const page = acts.find((a) => PAGES.includes(a));
      if (acts.includes('menu')) panels.toggle();
      else if (page) panels.open(page as Tab);
      else return false;
      return true;
    }
    const at = document.activeElement as HTMLElement | null;
    // Whoever is writing keeps every key.
    if (at instanceof HTMLInputElement && at.type !== 'range' && at.type !== 'checkbox' && top.contains(at) && !/^Arrow(Up|Down)$/.test(code)) return true;
    if (code.startsWith('Arrow')) {
      // A slider takes left and right for itself.
      if (at instanceof HTMLInputElement && at.type === 'range' && /Left|Right/.test(code)) return false;
      this.roam(top, code);
      return true;
    }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      if (at && top.contains(at) && at.tagName === 'BUTTON') return false;
      top.querySelector<HTMLElement>('.first:not(:disabled)')?.click();
      return true;
    }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (n) {
      top.querySelectorAll<HTMLButtonElement>('.pick')[Number(n[1]) - 1]?.click();
      return true;
    }
    if (top === panels.root && g.started) {
      const page = acts.find((a) => PAGES.includes(a));
      if (acts.includes('menu')) panels.close();
      else if (page) panels.at === page ? panels.close() : panels.open(page as Tab);
      else if (code === 'KeyQ') panels.step(-1);
      else if (code === 'KeyE') panels.step(1);
    }
    return true;
  }
  /** Moves the choice to the nearest button that way. */
  private roam(top: HTMLElement, code: string) {
    const all = [...top.querySelectorAll<HTMLElement>('button:not(:disabled), input')].filter((e) => e.offsetParent);
    if (!all.length) return;
    const at = document.activeElement as HTMLElement | null;
    if (!at || !top.contains(at)) return (top.querySelector<HTMLElement>('.first') ?? all[0]).focus();
    const [dx, dy] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code] ?? [0, 0];
    const mid = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const [x, y] = mid(at);
    let best: HTMLElement | null = null;
    let bd = Infinity;
    for (const e of all) {
      const [a, b] = mid(e);
      const along = (a - x) * dx + (b - y) * dy;
      const off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx);
      if (e === at || along < 4 || along + off * 2.2 > bd) continue;
      bd = along + off * 2.2;
      best = e;
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }
  /** One step back: out of a card, a talk, the scroll. While playing, it stops to rest. */
  back() {
    const top = this.layer();
    if (!top) return this.rest();
    if (top.classList.contains('modal')) (top.querySelector<HTMLElement>('.end') ?? top.querySelector<HTMLElement>('button'))?.click();
    else if (this.talking) this.closeTalk();
    else if (this.panels.isOpen) this.panels.close();
    else top.querySelector<HTMLElement>('.back')?.click();
  }
  /** Stops the world until the player comes back. The shared one goes on. */
  rest() {
    const { g } = this;
    if (this.resting || !g.started || !g.player.alive || this.layer()) return;
    const m = (this.resting = el('div', 'modal rest', `<div>${brush('rest', '', 1.1, 0.1)}<section><h2>${g.realm.on ? 'A step aside' : 'At rest'}</h2>${g.realm.on ? '<p>The world goes on without you. Beasts will not wait.</p>' : ''}<nav class="ways">
      <button class="way end first">Continue</button><button class="way open">Open the scroll</button><button class="way snap">Take a picture</button><button class="way set">Settings and keys</button><button class="way phonebtn">${g.phone.label}</button><button class="way leave">Return to the title</button></nav></section></div>`));
    g.input.enabled = false;
    g.audio.play('page');
    this.root.append(m);
    const on = (c: string, f: () => void) => (m.querySelector<HTMLElement>(c)!.onclick = () => {
      g.audio.play('ui');
      f();
    });
    on('.end', () => this.wake());
    on('.open', () => { this.wake(false); this.panels.open('dao'); });
    on('.set', () => { this.wake(false); this.panels.open('opts'); });
    on('.snap', () => { this.wake(false); g.photo.open(); });
    on('.phonebtn', () => { if (g.phone.on) g.phone.stop(); else { this.wake(false); g.phone.open(); } });
    on('.leave', () => { this.wake(false); g.leave(); });
  }
  private wake(play = true) {
    this.resting?.remove();
    this.resting = null;
    if (play) this.g.input.enabled = true;
  }
  /** The same prompts for the keyboard and the phone. */
  press(what: 'use' | 'call' | 'alarm') {
    const { g } = this;
    if (this.q[what].classList.contains('off')) {
      // Whoever could break through, but not just here, is told why.
      const why = what === 'call' && g.state.atPeak && !g.state.maxed && !g.tribulation.active && g.tribulation.blocked();
      if (why) bus.emit('toast', why, 'warn');
      return;
    }
    if (what === 'use') this.useAct?.();
    else if (what === 'alarm') g.rushHome();
    else if (g.tribulation.blocked()) this.panels.open('dao');
    else g.tribulation.begin();
  }
  /** A card lies over the game, and the world waits for an answer. */
  get carded() {
    return !!this.root.querySelector('.modal');
  }
  /** Signs change with the thing in the player's hands, and grow for someone playing from the sofa. */
  remote() {
    document.documentElement.classList.toggle('far', !!this.g.phone?.on);
    this.hud.classList.toggle('remote', this.g.input.by === 'phone');
    this.resize();
  }

  padState(): Omit<PadState, 'm' | 'list' | 'tabs'> {
    const { q } = this;
    const { g } = this;
    const b: PadState['b'] = {};
    for (const [k, v] of this.tokens) b[k] = [['off', 'shut', 'dry', 'lit'].filter((c) => v.root.classList.contains(c)).join(' '), Number(v.cd.style.getPropertyValue('--k') || v.root.style.getPropertyValue('--k') || 0), k === 'heal' ? v.root.querySelector('u')!.textContent! : v.n.textContent!];
    const p = g.player;
    b.dodge = ['', clamp(p.dodgeCd / 0.75), ''];
    b.guard = [p.mode === 'ground' || p.mode === 'void' ? '' : 'off', 0, ''];
    const swim = p.mode === 'swim';
    b.jump = ['', 0, '', p.aloft ? 'Climb' : swim ? (p.sunk ? 'Swim up' : 'Leap') : p.mode === 'air' || p.mode === 'glide' ? 'Glide' : 'Jump'];
    b.sit = [p.mode === 'fly' ? 'off' : '', 0, '', swim ? 'Dive' : p.mode === 'void' ? 'Sink' : 'Meditate'];
    b.fly = [b.fly[0], b.fly[1], '', p.canStep ? 'Void Step' : 'Ride'];
    const on = (e: HTMLElement) => g.started && !e.classList.contains('off');
    const hot = q.call.classList.contains('hot');
    const words = (e: HTMLElement) => e.querySelector('span')?.textContent ?? '';
    return {
      b,
      use: on(q.use) ? [this.useIcon, words(q.use)] : null,
      call: on(q.call) ? [hot ? 'bolt' : 'pill', words(q.call)] : null,
      arm: g.state.weapon.arm,
      alarm: !on(q.alarm) ? null : g.realm.wars.mine ? 'Go to the battle' : g.invasion.state !== 'calm' && !g.sect.inside(p.pos) ? 'Return to your sect' : null,
    };
  }

  toast(t: string, tone: string) {
    this.toasts.find((e) => e.dataset.t === t)?.remove();
    const e = el('div', `toast ${tone}`, this.say(t));
    e.dataset.t = t;
    // Toasts must stay visible while the scroll covers the game.
    (this.panels.isOpen ? this.panels.toasts : this.q.toasts).append(e);
    this.toasts = this.toasts.filter((x) => x.isConnected);
    this.toasts.push(e);
    if (this.toasts.length > 3) this.toasts.shift()!.remove();
    setTimeout(() => e.remove(), 3400);
  }
  private item(id: string, n: number) {
    let f = this.feed.find((x) => x.id === id);
    if (f) {
      f.n += n;
      f.t = 3.2;
      f.n0.animate([{ transform: 'scale(1.5)', color: ITEMS[id].color }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    } else {
      const it = ITEMS[id];
      const e = el('div', rarity(id) > 1 ? 'got rare' : 'got', `<span style="color:${it.color}">${icon(it.icon)}</span><b></b> ${it.name}`);
      e.style.setProperty('--c', it.color);
      this.q.feed.append(e);
      f = { id, n, e, n0: e.querySelector('b')!, t: 3.2 };
      this.feed.push(f);
      if (this.feed.length > 7) this.feed.shift()!.e.remove();
    }
    f.n0.textContent = `+${fmt(f.n)}`;
  }
  number(pos: THREE.Vector3, t: string, cls: string) {
    const s = this.project(pos);
    if (!s || this.hud.classList.contains('off')) return;
    const e = this.nums[this.numI++ % this.nums.length];
    // Some come as a share, shortened already, or as words: those stay as they are.
    const n = Number(t), said = Number.isFinite(n) ? fmt(n) : t;
    e.textContent = cls === 'hurt' && /^\d/.test(said) ? `-${said}` : said;
    e.className = `num ${cls}`;
    const u = this.unit;
    const dx = (Math.random() - 0.5) * 3.4 * u;
    const big = cls === 'crit' ? 1.6 : 1;
    const at = (x: number, y: number, k: number) => `translate(${s.x + x}px,${s.y + y}px) translate(-50%,-50%) scale(${k})`;
    e.animate(
      [
        { transform: at(0, 0, big * 1.7), opacity: 0 },
        { transform: at(dx * 0.3, -1.1 * u, big), opacity: 1, offset: 0.14 },
        { transform: at(dx * 0.8, -2.9 * u, big * 0.95), opacity: 1, offset: 0.6 },
        { transform: at(dx, -4.2 * u, big * 0.75), opacity: 0 },
      ],
      { duration: cls === 'step' ? 1100 : 760, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
  }
  /** One rem in pixels. */
  private unit = 16;
  resize() {
    this.unit = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  }
  hurt() {
    this.g.phone.buzz(45);
    this.q.vig.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
    this.q.hpB.animate([{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.35rem)' }, { transform: 'none' }], { duration: 180 });
  }
  /** `helped`: somebody stands near enough to lift the hero up. `by`: the player who has done it. */
  death(on: boolean, helped = false, by = '', war = false) {
    this.q.death?.remove();
    if (on) this.root.append((this.q.death = el('div', `death ${by ? 'slain' : ''}`, `${brush('gone', '', 1.5, 0.2)}<b>${by ? `Slain by ${esc(by)}` : 'Your body fails'}</b><p></p><span>${helped ? this.say('Somebody near can help you up. {use} to let go') : war ? 'In war nobody loses what they carry. You rise again where your sect gathers' : 'Your spirit drifts to the nearest waystone'}</span>`)));
  }

  /** What a fall by another player's hand has cost. */
  toll(x: string) {
    const p = this.q.death?.isConnected ? this.q.death.querySelector('p') : null;
    if (p) p.textContent = x;
    else if (x) this.toast(x, 'bad');
  }

  project(p: THREE.Vector3) {
    V.copy(p).project(this.g.cam.cam);
    if (V.z > 1) return null;
    return { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight };
  }

  // Conversation --------------------------------------------------------------
  talk(p: Speaker, line: string, choices: Choice[]) {
    const { g } = this;
    this.talking = true;
    g.input.enabled = false;
    g.cam.face(p.human.group, p.front ?? p.yaw, p.tall ?? 1, p.close);
    p.human.group.rotation.y = p.yaw;
    this.hud.classList.add('hush');
    const b = p.bond;
    const T = this.talkEl;
    T.innerHTML = `<div class="said"><header><b>${esc(p.def.name)}</b><span>${esc(p.def.title)}</span></header>${b ? `${thread(b.aff)}
      <small>${b.bonded ? (p.tie ?? 'Dao partner') : `Affinity ${Math.floor(b.aff)}`}</small>` : ''}<p></p></div><div class="picks"></div>`;
    T.querySelector('p')!.textContent = line;
    const box = T.querySelector('.picks')!;
    choices.forEach((c, i) => {
      const e = el<HTMLButtonElement>('button', `pick ${c.tone ?? ''} ${i ? '' : 'first'}`, `${i < 9 ? `<kbd class="cap">${i + 1}</kbd>` : ''}<span></span>${c.hint ? '<em></em>' : ''}`);
      e.querySelector('span')!.textContent = c.label;
      if (c.hint) e.querySelector('em')!.textContent = c.hint;
      e.disabled = !!c.off;
      e.onclick = () => {
        g.audio.play('ui');
        c.act();
      };
      box.append(e);
    });
    T.classList.remove('off');
  }
  /** Words called out in passing, over the head of whoever calls. */
  bark(who: () => THREE.Vector3, line: string) {
    const e = el('div', 'bark');
    e.textContent = line;
    this.hud.append(e);
    this.barks.push({ e, who, t: 2.2 + line.length * 0.045 });
  }
  private barks: { e: HTMLElement; who: () => THREE.Vector3; t: number }[] = [];
  private calls(dt: number) {
    for (const b of [...this.barks]) {
      b.t -= dt;
      const at = b.t > 0 && !this.talking ? this.project(b.who()) : null;
      if (at) b.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      b.e.style.opacity = at ? String(clamp(b.t * 2.5)) : '0';
      if (b.t > 0) continue;
      b.e.remove();
      this.barks.splice(this.barks.indexOf(b), 1);
    }
  }
  /** Says so when an art of this weapon can be taught one of two ways from now on. */
  private taught() {
    const { state } = this.g;
    const k = this.arts.find((q) => q.level + AFTER === state.level && !state.s.ways[q.id]);
    if (k) this.toast(`${k.name} can be taught one of two ways. Choose under Path, {dao}`, 'good');
  }
  closeTalk() {
    this.talking = false;
    this.g.input.enabled = true;
    this.g.cam.talk = null;
    this.hud.classList.remove('hush');
    this.talkEl.classList.add('off');
  }

  // Per-frame -----------------------------------------------------------------
  update(dt: number) {
    const { g, q } = this;
    const st = g.state;
    const s = st.s;
    const p = g.player;
    const hp = st.hurtRatio();
    const c = REALMS[s.realm].color;
    css(q.core, '--c', c);
    css(q.wheel, '--c', c);
    put(q.glyph, 'g', SEALS[s.realm], (v) => (q.glyph.innerHTML = brush(v)));
    put(q.stages, 'n', String(s.stage), () => [...q.stages.children].forEach((e, i) => e.classList.toggle('on', i <= s.stage)));
    put(q.qi, 'd', (clamp(s.qi / st.need) * 100).toFixed(1), (v) => q.qi.setAttribute('stroke-dasharray', `${v} 100`));
    flag(q.core, 'full', st.atPeak && !st.maxed);
    css(q.hp, 'transform', `scaleX(${hp.toFixed(3)})`);
    css(q.hpLag, 'transform', `scaleX(${hp.toFixed(3)})`);
    text(q.hpT, `${fmt(Math.ceil(Math.max(0, s.hp)))} / ${fmt(st.maxHp)}`);
    flag(q.hpB, 'low', hp < 0.3);
    flag(q.vig, 'low', hp < 0.25 && p.alive);
    css(q.sp, 'transform', `scaleX(${clamp(p.spirit / st.maxSpirit).toFixed(3)})`);
    text(q.spT, `${Math.floor(p.spirit)} / ${Math.round(st.maxSpirit)}`);

    this.calls(dt);
    this.society.update(dt);

    // Breath, for whoever still needs it.
    const lungs = p.lungs;
    const air = lungs === Infinity ? 1 : clamp(p.air / lungs);
    show(q.lungs, p.alive && lungs !== Infinity && (p.sunk || air < 0.99));
    put(q.lungs, 'n', String(Math.ceil(air * 10)), (v) => [...q.lungs.children].forEach((e, i) => e.classList.toggle('pop', (i < 5 ? 9 - 2 * i : 2 * i - 10) >= Number(v))));
    flag(q.lungs, 'low', air < 0.3);

    // What to do next.
    const cur = g.quests.shown;
    show(q.quest, !!cur && !g.tribulation.active && !g.invasion.fighting);
    if (cur) {
      text(q.qT, cur.title);
      put(q.qD, 'html', this.ver + cur.text, () => (q.qD.innerHTML = this.say(cur.text)));
      show(q.qN, !!cur.n);
      const got = cur.got ?? 0;
      if (cur.n) put(q.qN, 'n', `${got}/${cur.n}`, () => (q.qN.innerHTML = Array.from({ length: cur.n! }, (_, i) => `<i class="${i < got ? 'on' : ''}"></i>`).join('')));
    }
    const sit = p.mode === 'sit';
    this.marker(sit);
    this.tokensUpdate();

    // Meditation.
    show(q.breath, sit);
    if (sit) {
      const m = g.meditation;
      css(q.ring, 'transform', `scale(${clamp(2.2 - m.phase * 1.2, 0.8, 2.2).toFixed(3)})`);
      css(q.ring, 'opacity', clamp(m.phase * 2).toFixed(2));
      const src = m.sources();
      this.word.t -= dt;
      const w = this.word.t > 0 ? this.word.v : '';
      put(q.breathT, 'html', this.ver + w, () => (q.breathT.innerHTML = w || `Breathe with ${this.glyph('use')} as the ring closes`));
      text(q.rate, `${fmt(m.rate * 60)} qi a minute${src.length ? '  ·  ' + src.map(([n, v]) => `${n} +${Math.round(v * 100)}%`).join('  ·  ') : ''}`);
      put(q.riseT, 'html', this.ver, () => (q.riseT.innerHTML = `${this.glyph('sit')} Rise`));
    }

    // Break through.
    const ready = p.alive && st.atPeak && !st.maxed && !!REALMS[s.realm].pill && !g.tribulation.active && !g.invasion.fighting && !p.aloft && p.mode !== 'swim' && !sit;
    show(q.call, ready);
    if (ready) {
      const pill = REALMS[s.realm].pill!;
      const have = !!st.count(pill);
      put(q.call, 'html', `${this.ver}${have ? 'go' : pill}`, () => (q.call.innerHTML = `${this.glyph('rise')}<span>${have ? 'Break through' : `Needs ${ITEMS[pill].name}`}</span>`));
      flag(q.call, 'hot', have);
    }

    // The one thing to do here.
    const now = p.alive && !sit && !p.aloft && !g.tribulation.active ? g.context() : null;
    this.useAct = now?.act ?? null;
    this.useIcon = now?.icon ?? '';
    show(q.use, !!now);
    if (now) put(q.use, 'html', this.ver + now.icon + now.label, () => (q.use.innerHTML = `${this.glyph('use')}<span>${esc(now.label)}</span>`));

    // Boss and invasion.
    const b = g.enemies.boss;
    const { duel, blood } = g.realm;
    const foe = b || duel ? null : blood.facing;
    const rival = b ? null : (duel?.rival ?? foe);
    show(q.boss, !!b || !!rival);
    flag(q.boss, 'duel', !!rival);
    flag(q.boss, 'blood', !!foe);
    if (rival) {
      put(q.bossN, 'html', `${rival.name}|${rival.lv}|${!!foe}`, () => (q.bossN.textContent = foe ? `${rival.name}, ${REALMS[Math.min(REALMS.length - 1, rival.lv >> 2)].name}` : rival.name));
      css(q.bossF, 'transform', `scaleX(${rival.hp.toFixed(3)})`);
      if (duel) css(q.bossS, 'transform', `scaleX(${clamp(duel.hp).toFixed(3)})`);
      flag(q.boss, 'open', false);
    } else if (b) {
      // How strong it is, as long as it is worth knowing: red when it is far above whoever looks at it.
      const over = b.lv - st.level, hands = b.titan ? g.week.souls : 0;
      put(q.bossN, 'html', `${b.name}|${b.lv}|${over > 2}|${hands}`, () => (q.bossN.innerHTML = b.titan
        ? `${esc(b.name)}<small>${hands > 1 ? `${hands} have struck at it this week` : 'It takes many hands. What you strike off stays off until Monday'}</small>`
        : `${esc(b.name)}<small class="${over > 2 ? 'dire' : ''}">${rankOf(b.lv)}${over > 5 ? '. Far beyond you' : over > 2 ? '. Stronger than you' : ''}</small>`));
      css(q.bossF, 'transform', `scaleX(${clamp(b.hp / b.maxHp).toFixed(3)})`);
      css(q.bossS, 'transform', `scaleX(${b.footing.toFixed(2)})`);
      flag(q.boss, 'open', b.open > 0);
    }
    const inv = g.invasion;
    const trib = g.tribulation;
    const { mine } = blood;
    const war = g.realm.wars.sign();
    const { run } = g.tower, bout = g.ring.run;
    show(q.alarm, inv.state !== 'calm' || trib.active || !!mine || !!war || !!run || !!bout);
    flag(q.alarm, 'bells', (!!run || !!bout) && !trib.active && !mine && !war);
    flag(q.alarm, 'storm', trib.active);
    flag(q.alarm, 'doom', !!mine && !trib.active);
    show(q.bared, blood.intent && p.alive);
    if (blood.intent) put(q.bared, 'html', this.ver, () => (q.bared.innerHTML = this.say(`You are out for blood: your blows strike players too${g.input.by === 'phone' ? '' : '. {blood} to stop'}`)));
    const under = (t: string) => put(q.alarmS, 'html', this.ver + t, () => (q.alarmS.innerHTML = this.say(t)));
    if (trib.active) {
      text(q.alarmT, 'Heavenly Tribulation');
      css(q.alarmF, 'transform', `scaleX(${clamp(trib.left / trib.total).toFixed(3)})`);
      under(trib.left > 0 ? `${trib.left} bolts left` : 'It is passing');
    } else if (mine) {
      const left = blood.left(mine);
      text(q.alarmT, `Heaven hunts you for ${clock(left)}`);
      css(q.alarmF, 'transform', `scaleX(${clamp(left / 600).toFixed(3)})`);
      under('Everybody can see where you are');
    } else if (war) {
      text(q.alarmT, `${war.title}, ${clock(war.left)}`);
      css(q.alarmF, 'transform', `scaleX(${war.share.toFixed(3)})`);
      under(war.under);
    } else if (run) {
      const { foes } = g.tower;
      text(q.alarmT, `The Frozen Pagoda, floor ${run.floor}`);
      css(q.alarmF, 'transform', `scaleX(${(run.up ? foes.reduce((n, e) => n + clamp(e.hp / e.maxHp), 0) / Math.max(1, foes.length) : 1 - clamp(run.wait / 5)).toFixed(3)})`);
      under(run.up ? `${foes.length} ${foes.length === 1 ? 'stands' : 'stand'} between you and the next bell` : `The bell rings in ${Math.max(1, Math.ceil(run.wait))}`);
    } else if (bout) {
      text(q.alarmT, `The Ring of Nine Swords, bout ${bout.n}`);
      css(q.alarmF, 'transform', `scaleX(${(bout.foe ? clamp(bout.foe.hp / bout.foe.maxHp) : 1 - clamp(bout.wait / 6)).toFixed(3)})`);
      under(bout.foe ? `Until one of you bows` : `${g.ring.rival(bout.n).name} steps in after ${Math.max(1, Math.ceil(bout.wait))}`);
    } else if (inv.state === 'warn') {
      text(q.alarmT, `Demons arrive in ${clock(inv.t)}`);
      css(q.alarmF, 'transform', `scaleX(${clamp(inv.t / 75).toFixed(3)})`);
      under(g.sect.inside(p.pos) ? 'Guard the heart crystal' : '{home} Return to your sect');
    } else if (inv.fighting) {
      text(q.alarmT, `Heart crystal, wave ${Math.max(1, inv.wave)} of ${inv.waves}`);
      css(q.alarmF, 'transform', `scaleX(${clamp(g.sect.heart.hp / g.sect.heart.max).toFixed(3)})`);
      under(g.sect.inside(p.pos) ? `${inv.remaining} demons left` : '{home} Return to your sect');
    }

    show(q.survey, g.survey.on);
    if (g.survey.on) {
      const { site } = g.survey;
      put(q.survey, 'html', `${this.ver} ${site.why} ${site.at?.x} ${site.at?.z} ${Object.keys(site.cost).map((i) => g.state.count(i)).join()}`, () => {
        flag(q.survey, 'bad', !!site.why);
        q.survey.innerHTML = `<b>${site.why || `${esc(g.survey.name())}: good ground`}</b>${site.why ? '' : `<span>${site.rough < 0.4 ? 'Level already' : `The land has to be levelled by ${site.rough.toFixed(1)} m`}</span>${this.panels.price(site.cost)}`}<em>${this.say('{sect} Stop looking')}</em>`;
      });
    }

    this.tagsUpdate();
    this.bannerUpdate(dt);
    for (const f of [...this.feed]) {
      f.t -= dt;
      if (f.t < 0) {
        f.e.remove();
        this.feed.splice(this.feed.indexOf(f), 1);
      }
    }
    const z = g.world.zoneName(p.pos.x, p.pos.z, p.pos.y);
    if (z !== this.zone) {
      this.zone = z;
      text(q.zoneT, z);
      q.zoneT.animate([{ opacity: 0 }, { opacity: 1 }], 900);
    }
    this.miniT -= dt;
    if (this.miniT <= 0) {
      this.miniT = 0.05;
      this.map.mini(this.mini, 200, p.aloft ? 330 : 180);
      // The sun goes round the rim: noon at the top, midnight at the foot.
      css(q.day, 'transform', `rotate(${((g.sky.time - 0.5) * 360).toFixed(1)}deg)`);
      flag(q.day, 'night', g.sky.time < 0.24 || g.sky.time > 0.79);
    }
    flag(q['m-sect'], 'ping', s.sect.founded && (inv.state === 'warn' || g.sect.idle > 0 || g.board.news));
    flag(q['m-dao'], 'ping', this.arts.some((k) => st.level >= k.level + AFTER && !s.ways[k.id]));
    flag(q['m-bonds'], 'ping', st.eggs > 0 || g.partners.list.some((o) => g.tales.waits(o.def.id)));
    this.teach(dt);
    // The land behind a talk or a menu softens, as it would to an eye looking at something near.
    const far = this.talking ? 1 : 0;
    this.blur = damp(this.blur, far, 5, dt);
    // The face stays sharp, and what lies behind it softens within a few metres.
    g.lens.focus.set(g.cam.sharp, this.talking ? 6 : 7, this.blur > 0.01 ? this.blur : 0);
    g.lens.grey = damp(g.lens.grey, p.alive ? 0 : 0.85, p.alive ? 3 : 1.4, dt);
    this.panels.update(dt);
  }

  private tokensUpdate() {
    const { g } = this;
    const p = g.player;
    const st = g.state;
    const v = this.ver;
    for (const [a, t] of this.tokens) {
      const k = t.root.querySelector<HTMLElement>('.key')!;
      put(k, 'html', v, () => (k.innerHTML = g.keys.label(a)));
    }
    for (const t of PAGES) {
      const k = this.q['m-' + t].querySelector<HTMLElement>('.key')!;
      put(k, 'html', v, () => (k.innerHTML = g.keys.label(t)));
    }
    const cool = (a: Act, k: number) => {
      const t = this.tokens.get(a)!;
      const was = memo.get(t.root)?.['--k'];
      css(t.root, '--k', k > 0 ? k.toFixed(2) : '0');
      if (k <= 0 && was && was !== '0') {
        t.root.classList.remove('ripe');
        void t.root.offsetWidth;
        t.root.classList.add('ripe');
      }
    };
    this.arts.forEach((k, i) => {
      const a = ARTS[i];
      const t = this.tokens.get(a)!;
      put(t.root, 'art', k.id, () => (t.root.querySelector('.disc')!.innerHTML = icon(k.icon)));
      const cd = p.cds[i];
      // Only the next art to come is shown beside those that are open.
      flag(t.root, 'shut', st.level < k.level);
      flag(t.root, 'far', st.level < k.level && i > 0 && st.level < SKILLS[i - 1].level);
      cool(a, cd > 0 ? clamp(cd / p.restOf(k)) : 0);
      text(t.n, cd > 0 ? String(Math.ceil(cd)) : '');
      flag(t.root, 'dry', p.spirit < p.costOf(k));
      flag(t.root, 'down', g.input.held.has(a));
    });
    WARDS.forEach(([k], i) => {
      const e = this.q.wards.children[i] as HTMLElement, left = p.wards[k];
      show(e, left > 0);
      text(e.children[1] as HTMLElement, String(Math.ceil(left)));
    });
    const f = this.tokens.get('fly')!;
    flag(f.root, 'shut', !st.s.realm);
    flag(f.root, 'dry', !p.canFly || g.tribulation.active);
    flag(f.root, 'lit', p.aloft);
    const step = p.canStep;
    put(f.root, 'step', String(step), () => (f.root.querySelector('.disc')!.innerHTML = icon(step ? 'step' : 'fly')));
    cool('fly', step ? clamp(p.stepCd / 0.5) : 0);
    const h = this.tokens.get('heal')!;
    const n = st.count('healPill');
    text(h.root.querySelector('u')!, String(n));
    flag(h.root, 'dry', !n);
    cool('heal', clamp(g.healCd / (g.state.gift('breath') ? 3 : 5)));
    flag(h.root, 'lit', st.hurtRatio() < 0.4 && n > 0);
  }

  // Lessons ---------------------------------------------------------------------
  learn(id: string, n: number) {
    const l = LESSONS.find((q) => q.id === id);
    const used = this.g.opts.used;
    if (!l || (used[id] ?? 0) >= l.need) return;
    used[id] = (used[id] ?? 0) + n;
    if (used[id] >= l.need) this.g.saveOpts();
  }
  private teach(dt: number) {
    const { g, q } = this;
    const i = g.input;
    const on = g.opts.lessons && !this.talking && i.by === 'keys' && g.player.alive;
    if (on) {
      if (i.mx || i.my) this.learn('move', dt);
      if (i.lookIdle < 0.05) this.learn('look', dt);
    }
    const want = on ? LESSONS.filter((l) => (g.opts.used[l.id] ?? 0) < l.need && l.when(g)).slice(0, 5) : [];
    for (const [id, e] of this.lessons)
      if (!want.some((l) => l.id === id)) {
        // A hint that was used leaves with a flourish; one that no longer fits just goes.
        const used = on && !LESSONS.some((l) => l.id === id && (g.opts.used[id] ?? 0) < l.need);
        this.lessons.delete(id);
        e.classList.add(used ? 'done' : 'gone');
        setTimeout(() => e.remove(), used ? 900 : 220);
      }
    for (const l of want) {
      let e = this.lessons.get(l.id);
      if (!e) {
        this.lessons.set(l.id, (e = el('li')));
        q.lessons.append(e);
      }
      const loose = l.id === 'look' && i.loose;
      put(e, 'html', `${this.ver}${loose}`, () => (e!.innerHTML = `<span>${loose ? 'Click to take hold of the view' : l.say}</span>${l.acts.length ? l.acts.map((a) => this.glyph(a)).join('') : g.keys.cap(loose ? 'Mouse0' : 'move')}`));
    }
  }

  /** Puts a sign over a place in the world, or at the edge of the picture nearest to it. */
  pin(e: HTMLElement, at: THREE.Vector3) {
    V.copy(at).applyMatrix4(this.g.cam.cam.matrixWorldInverse);
    const behind = V.z > 0;
    V.copy(at).project(this.g.cam.cam);
    // Goals behind the player point to the nearer side.
    let [x, y] = behind ? [V.x > 0 ? -9 : 9, -0.4] : [V.x, V.y];
    // Off-screen goals slide along an inner frame, clear of the belt and the compass.
    const lx = x > 0 && y > 0.2 ? 0.7 : 0.88;
    const k = Math.max(1, Math.abs(x) / lx, y > 0 ? y / 0.62 : y / -0.42);
    x /= k;
    y /= k;
    css(e, 'transform', `translate(${(((x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - y) / 2) * innerHeight).toFixed(1)}px)`);
    flag(e, 'edge', k > 1.001 || behind);
  }
  private marker(sit: boolean) {
    const { g, q } = this;
    const m = !sit && !this.talking && !g.invasion.fighting && !g.tribulation.active ? g.quests.mark : null;
    const p = g.player.pos;
    const d = m ? Math.hypot(m.x - p.x, m.z - p.z) : 0;
    if (!m || d < 7) return show(q.mark, false);
    show(q.mark, true);
    // What stands on a floating isle is marked up there, not on the land below. So is the summit of the great pillar.
    const sky = (m as { sky?: number }).sky;
    this.pin(q.mark, new THREE.Vector3(m.x, (sky ? sky + 3 : g.world.hf.at(m.x, m.z) + (m === PILLAR ? 122 : 0)) + 3.2, m.z));
    text(q.markT, `${Math.round(d)} m`);
  }

  private tagsUpdate() {
    const { g } = this;
    let i = 0;
    for (const e of g.enemies.list) {
      if (i >= this.tags.length) break;
      if (e.dead || e.boss || e.st === 'idle' || e.st === 'home') continue;
      if (e.pos.distanceTo(g.player.pos) > 34) continue;
      const s = this.project(V.copy(e.pos).setY(e.top + 0.45).clone());
      if (!s) continue;
      const t = this.tags[i++];
      show(t.root, true);
      css(t.root, 'transform', `translate(${s.x.toFixed(0)}px,${s.y.toFixed(0)}px) translate(-50%,-100%)`);
      css(t.fill, 'transform', `scaleX(${clamp(e.hp / e.maxHp).toFixed(3)})`);
      css(t.foot, 'transform', `scaleX(${e.footing.toFixed(2)})`);
      flag(t.root, 'open', e.open > 0);
      const over = e.lv - g.state.level;
      text(t.name, e === g.player.target || over > 2 ? `${e.name}${over > 2 ? `, ${rankOf(e.lv)}` : ''}` : '');
      flag(t.root, 'dire', over > 2);
    }
    for (; i < this.tags.length; i++) show(this.tags[i].root, false);
    const t = g.player.target;
    const near = t && !t.dead && t.pos.distanceTo(g.player.pos) < 44 && !this.talking;
    const s = near ? this.project(t.center(V).clone()) : null;
    show(this.q.lock, !!s);
    if (s) css(this.q.lock, 'transform', `translate(${s.x.toFixed(0)}px,${s.y.toFixed(0)}px)`);
    flag(this.q.lock, 'held', !!g.player.lock);
  }

  private bannerUpdate(dt: number) {
    const b = this.q.banner;
    this.bannerT -= dt;
    if (this.bannerT <= 0) {
      const n = this.talking || this.hud.querySelector('.heaven') ? undefined : this.banners.shift();
      if (n) {
        b.className = `banner ${n.tone}`;
        b.children[0].textContent = n.title;
        b.children[2].textContent = n.sub;
        void b.offsetWidth;
        b.classList.add('in');
        // The wrath of Heaven takes more words than a place name.
        this.bannerT = n.tone === 'doom' ? 7 : this.banners.length ? 2.4 : 3.6;
      } else b.classList.add('off');
    }
  }

  // Title ---------------------------------------------------------------------
  private dipped = 0;
  /** Lays ink over the picture behind the title, 0 to 1, while the film goes from one place to the next. */
  dip(k: number) {
    if (k === this.dipped) return;
    this.dipped = k;
    this.root.querySelector<HTMLElement>('.title')?.style.setProperty('--dip', k.toFixed(3));
  }
  title(done: (fresh: boolean, female: boolean, look: number) => void) {
    const { g } = this;
    const t = el('div', 'title');
    this.root.append(t);
    let first = true;
    const home = () => {
      const st = g.state;
      const write = first ? ' write' : '';
      first = false;
      t.classList.remove('choose');
      const { realm } = g;
      const others = [...realm.people.values()].filter((c) => !c.away).length;
      const ways = realm.state === 'alone'
        ? (st.hadSave ? `<button class="way go first">Continue<em>${st.realmName}${st.s.sect.founded ? `, ${esc(st.s.sect.name)}` : ''}</em></button><button class="way new">New path</button>` : '<button class="way new first">Begin the path</button>')
        : realm.on
          ? `<button class="way go first">Enter the world<em>${esc(realm.me.name)}, ${st.realmName}${realm.me.sect ? `, ${esc(realm.me.sect.name)}` : ''}. ${others ? `${others} ${others > 1 ? 'others are' : 'other is'} there now` : 'Nobody else is there yet'}</em></button><button class="way other">Another cultivator</button>`
          : realm.shut === 'away'
            ? `<p class="shut">${WHY.away}</p><button class="way again first">Try again</button>`
            : `${realm.shut ? `<p class="shut">${WHY[realm.shut] ?? WHY.error}</p>` : ''}<button class="way ${realm.shut ? '' : 'first'} new">Begin the path<em>One world, shared with everybody</em></button><button class="way ${realm.shut ? 'first' : ''} back-again">I have walked here before</button>`;
      t.innerHTML = `<div class="logo"><h1 class="lettered${write}"><span>Ninefold</span> <span>Sky</span></h1><span class="stamp${write}">${brush('dao')}</span><p>Hunt spirit beasts. Raise a sect. Fly on your own sword above the clouds.</p></div>
        <nav class="ways">${ways}
        <button class="way phonebtn">${g.phone.label}</button><button class="way set">Settings and keys</button></nav>`;
      const on = (c: string, f: () => void) => t.querySelector(c)?.addEventListener('click', () => {
        g.audio.start();
        g.audio.play('ui');
        f();
      });
      on('.phonebtn', () => g.phone.open());
      on('.set', () => this.panels.open('opts'));
      on('.go', () => {
        t.remove();
        done(!st.hadSave, st.s.female, st.s.look);
      });
      on('.new', realm.state === 'alone' ? pick : join);
      on('.back-again', back);
      on('.again', () => location.reload());
      let sure = false;
      on('.other', () => {
        if (sure) {
          realm.forget();
          return location.reload();
        }
        sure = true;
        t.querySelector('.other')!.innerHTML = `Yes, somebody else<em>${esc(realm.me.name)} can only come back with the password</em>`;
      });
    };
    const pick = () => {
      let f = false;
      let look = 0;
      g.preview(f, look);
      t.classList.add('choose');
      t.innerHTML = `<div class="who"><h2>Who walks the path?</h2>${g.state.hadSave ? '<p>Starting again replaces your saved journey.</p>' : ''}<div class="cast"></div><nav class="ways"><button class="way begin first">Step through the gate</button><button class="way back">Go back</button></nav></div>`;
      this.cast(t.querySelector<HTMLElement>('.cast')!, f, look, (v, n) => ([f, look] = [v, n]));
      t.querySelector('.back')!.addEventListener('click', () => {
        g.preview(null);
        home();
      });
      t.querySelector('.begin')!.addEventListener('click', () => {
        g.audio.play('gong');
        t.remove();
        done(true, f, look);
      });
    };
    /** Knocks at the gate of the shared world, with whatever the form says. */
    const knock = async (form: HTMLFormElement, make?: { female: boolean; look: number; save?: Save }) => {
      const of = (n: string) => form.querySelector<HTMLInputElement>(`[name="${n}"]`)!.value;
      const go = form.querySelector<HTMLButtonElement>('.first')!;
      const why = form.querySelector<HTMLElement>('.why')!;
      const name = of('username').trim().replace(/\s+/g, ' ');
      if (go.disabled) return;
      if (!name || !of('password')) return (why.textContent = 'Both a name and a password are needed.');
      go.disabled = true;
      why.textContent = '';
      const no = await g.realm.enter(name, of('password'), make);
      go.disabled = false;
      if (no) {
        g.audio.play('deny');
        return (why.textContent = no);
      }
      g.audio.play('gong');
      if (!g.realm.walkIn()) return;
      t.remove();
      const { s } = g.state;
      done(true, s.female, s.look);
    };
    const fields = (fresh: boolean) => `<label>Name<input type="text" name="username" maxlength="18" autocomplete="username" spellcheck="false" required /></label><label>Password<input type="password" name="password" maxlength="72" autocomplete="${fresh ? 'new' : 'current'}-password" required /></label>`;
    const form = (inner: string, sent: (f: HTMLFormElement) => void) => {
      t.classList.add('choose');
      t.innerHTML = `<form class="who gate" novalidate>${inner}<p class="why" role="alert"></p><nav class="ways"><button type="submit" class="way begin first">Step through the gate</button><button type="button" class="way back">Go back</button></nav></form>`;
      const f = t.querySelector('form')!;
      f.onsubmit = (e) => {
        e.preventDefault();
        sent(f);
      };
      f.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        // From the name on to the password, and from there through the gate.
        const word = f.querySelector<HTMLInputElement>('[name="password"]')!;
        if (i.name === 'username' && !word.value) word.focus();
        else f.requestSubmit();
      }));
      f.querySelector('.back')!.addEventListener('click', () => {
        g.preview(null);
        home();
      });
      f.querySelector('input')!.focus();
      return f;
    };
    const back = () => void form(`<h2>Who comes back?</h2>${fields(false)}`, (f) => void knock(f));
    /** Somebody new, with a name nobody else bears. */
    const join = () => {
      const { old } = g.state;
      let female = old?.female ?? false;
      let look = old?.look ?? 0;
      const f = form(`<h2>Who walks the path?</h2>${fields(true)}<div class="cast"></div>
        ${old ? `<label class="bring"><input type="checkbox" checked /><span>Bring my earlier journey along<small>${REALMS[old.realm].name}, ${STAGES[old.stage]}${old.sect.founded ? `, and ${esc(old.sect.name)}` : ''}</small></span></label>` : ''}`, (form) => {
        const bring = form.querySelector<HTMLInputElement>('.bring input')?.checked;
        void knock(form, { female, look, ...(old && bring && { save: { ...old, female, look, arm: '' } }) });
      });
      this.cast(f.querySelector<HTMLElement>('.cast')!, female, look, (v, n) => ([female, look] = [v, n]));
      g.preview(female, look);
    };
    home();
  }
  /** Eight people to choose from. Whoever is looked at stands before the gate. */
  private cast(box: HTMLElement, female: boolean, look: number, tell: (female: boolean, look: number) => void) {
    const { g } = this;
    const looks = [female ? 0 : look, female ? look : 0];
    const paint = () => {
      box.innerHTML = castOf(female, looks[Number(female)]);
      box.querySelectorAll('.duo button').forEach((b, i) => b.addEventListener('click', () => pick(!!i, looks[i], '.duo', i)));
      box.querySelectorAll('.looks button').forEach((b, i) => b.addEventListener('click', () => pick(female, i, '.looks', i)));
    };
    const pick = (f: boolean, n: number, row: string, i: number) => {
      female = f;
      looks[Number(f)] = n;
      tell(f, n);
      paint();
      box.querySelectorAll<HTMLElement>(`${row} button`)[i].focus({ preventScroll: true });
      g.preview(f, n);
      g.audio.play('ui');
    };
    paint();
  }
  /** Put out of the realm for good: all that is left is to load the page again. */
  over(why: string) {
    const m = el('div', 'modal', `<div class="card silk"><h2>You have left the realm</h2><p>${esc(why)}</p><button class="act hot end first">Knock again</button></div>`);
    this.g.input.enabled = false;
    m.querySelector('button')!.onclick = () => location.reload();
    this.root.append(m);
  }
  /** Silk before everything until what is returned is called. */
  veil(say = 'The gate swings open') {
    const e = el('div', 'loading silk', `${brush('dao', '', 1.6)}<p>${esc(say)}</p>`);
    this.root.append(e);
    return () => {
      e.classList.add('gone');
      setTimeout(() => e.remove(), 900);
    };
  }
  /** Something that is written somewhere, held before the eyes until it has been read. */
  read(title: string, words: string, done?: () => void) {
    const { g } = this;
    const m = el('div', 'modal', `<div class="card silk stele"><h2>${esc(title)}</h2><p>${esc(words)}</p><button class="act hot end first">Go on</button></div>`);
    g.input.enabled = false;
    g.audio.play('page');
    m.querySelector('button')!.onclick = () => {
      m.remove();
      g.input.enabled = true;
      done?.();
    };
    this.root.append(m);
  }
  /** Goods the sect made while the game was closed. */
  welcome(min: number, got: Record<string, number>) {
    const { g } = this;
    const m = el('div', 'modal', `<div class="card silk"><h2>${esc(g.state.s.sect.name)} kept working</h2><p>You were away ${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}. The disciples set these aside.</p><div class="loot">${Object.entries(got).map(([id, n]) => `<span><i style="color:${ITEMS[id].color}">${icon(ITEMS[id].icon)}</i><b>+${fmt(n)}</b>${ITEMS[id].name}</span>`).join('')}</div><button class="act hot end first">Good work</button></div>`);
    g.input.enabled = false;
    m.querySelector('button')!.onclick = () => {
      m.remove();
      g.input.enabled = true;
    };
    this.root.append(m);
  }
}

/** Affection, with a knot where a companion and a Dao partner begin. */
export const thread = (aff: number) => `<div class="thread"><i style="width:${aff}%"></i>${[AFF_COMPANION, AFF_BOND].map((n) => `<u class="${aff >= n ? 'tied' : ''}" style="left:${n}%"></u>`).join('')}</div>`;
