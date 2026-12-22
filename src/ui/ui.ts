import * as THREE from 'three';
import { bus } from '../core/state';
import type { Btn } from '../core/input';
import { clamp, fmt } from '../core/math';
import { AFF_BOND, AFF_COMPANION, ITEMS, REALMS, SKILLS, STAGES } from '../data/content';
import { TOUCH, type Game } from '../game';
import type { PadState } from '../pad/host';
import { ISLES } from '../world/layout';
import type { Choice, Partner } from '../systems/partners';
import { icon } from './icons';
import { MapArt } from './map';
import { Panels, type Tab } from './panels';

export const el = <T extends HTMLElement = HTMLElement>(tag: string, cls = '', html = '') => {
  const e = document.createElement(tag) as T;
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Only touch the DOM when a value really changed. */
const memo = new WeakMap<HTMLElement, Record<string, string>>();
function put(e: HTMLElement, key: string, v: string, apply: (v: string) => void) {
  let m = memo.get(e);
  if (!m) memo.set(e, (m = {}));
  if (m[key] === v) return;
  m[key] = v;
  apply(v);
}
const text = (e: HTMLElement, v: string) => put(e, 'text', v, () => (e.textContent = v));
const css = (e: HTMLElement, k: string, v: string) => put(e, k, v, () => e.style.setProperty(k, v));
const show = (e: HTMLElement, on: boolean) => put(e, 'show', String(on), () => e.classList.toggle('off', !on));
const flag = (e: HTMLElement, c: string, on: boolean) => put(e, 'c:' + c, String(on), () => e.classList.toggle(c, on));

const V = new THREE.Vector3();
interface Tag {
  root: HTMLElement;
  fill: HTMLElement;
  name: HTMLElement;
}

export class UI {
  root = document.getElementById('ui')!;
  hud = el('div', 'hud off');
  panels: Panels;
  map: MapArt;
  talking = false;
  private q: Record<string, HTMLElement> = {};
  private btns = new Map<Btn, { root: HTMLElement; cd: HTMLElement; n: HTMLElement }>();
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
  talkEl = el('div', 'talk off');
  private useAct: (() => void) | null = null;
  private useIcon = '';

  constructor(private g: Game) {
    this.map = new MapArt(g);
    this.panels = new Panels(g, this);
    this.root.append(this.hud, this.talkEl, this.panels.root);
    this.hud.innerHTML = `
      <button class="me" data-r="me" aria-label="Cultivation">
        <span class="seal" data-r="seal"><i data-r="stageNo"></i></span>
        <span class="bars">
          <b data-r="realm"></b>
          <span class="bar hp"><i data-r="hpLag" class="lag"></i><i data-r="hp"></i><em data-r="hpT"></em></span>
          <span class="bar sp"><i data-r="sp"></i></span>
        </span>
      </button>
      <button class="quest" data-r="quest"><b data-r="qT"></b><span data-r="qD"></span></button>
      <div class="corner">
        <button class="mini" data-r="mini" aria-label="Map"><canvas width="176" height="176"></canvas></button>
        <span class="zone" data-r="zoneT"></span>
        <div class="menu" data-r="menu"></div>
      </div>
      <div class="top">
        <div class="boss off" data-r="boss"><b data-r="bossN"></b><span class="bar"><i data-r="bossF"></i></span></div>
        <button class="alarm off" data-r="alarm"><b data-r="alarmT"></b><span class="bar"><i data-r="alarmF"></i></span><em data-r="alarmS"></em></button>
        <div class="toasts" data-r="toasts"></div>
      </div>
      <div class="banner off" data-r="banner"><b></b><i></i><span></span></div>
      <div class="feed" data-r="feed"></div>
      <div class="mark off" data-r="mark"><i></i><span data-r="markT"></span></div>
      <div class="lock off" data-r="lock"></div>
      <button class="call off" data-r="call"></button>
      <button class="use off" data-r="use"></button>
      <div class="stick" data-r="stick"><i></i></div>
      <div class="pads" data-r="pads"></div>
      <button class="breath off" data-r="breath"><span class="target"></span><span class="ring" data-r="ring"></span><b data-r="breathT"></b><em data-r="rate"></em></button>
      <button class="rise off" data-r="rise">Rise</button>
      <div class="vig" data-r="vig"></div>`;
    this.hud.querySelectorAll<HTMLElement>('[data-r]').forEach((e) => (this.q[e.dataset.r!] = e));
    this.mini = this.q.mini.querySelector('canvas')!.getContext('2d')!;
    for (let i = 0; i < 26; i++) {
      const e = el('div', 'num');
      this.nums.push(e);
      this.hud.append(e);
    }
    for (let i = 0; i < 7; i++) {
      const root = el('div', 'tag off', '<b></b><span class="bar"><i></i></span>');
      this.tags.push({ root, name: root.children[0] as HTMLElement, fill: root.querySelector('i')! });
      this.hud.prepend(root);
    }
    this.pads();
    const tabs: [Tab, string, string][] = [['dao', 'dao', 'Cultivation'], ['bag', 'bag', 'Bag'], ['sect', 'hall', 'Sect'], ['bonds', 'bond', 'Bonds']];
    for (const [t, ic, label] of tabs) {
      const b = el<HTMLButtonElement>('button', `round m-${t}`, icon(ic));
      b.setAttribute('aria-label', label);
      b.onclick = () => this.panels.open(t);
      this.q.menu.append(b);
      this.q['m-' + t] = b;
    }
    this.q.me.onclick = () => this.panels.open('dao');
    this.q.mini.onclick = () => this.panels.open('map');
    this.q.quest.onclick = () => this.panels.open('map');
    this.q.use.onclick = () => this.useAct?.();
    this.q.rise.onclick = () => g.player.sit(false);
    this.q.breath.addEventListener('pointerdown', () => this.breathe());
    this.q.call.onclick = () => {
      if (g.tribulation.blocked()) this.panels.open('dao');
      else g.tribulation.begin();
    };
    this.q.alarm.onclick = () => g.rushHome();
    g.input.onStick = (on, x, y, dx, dy) => {
      const s = this.q.stick;
      s.classList.toggle('on', on);
      s.style.cssText = on ? `left:${x}px;top:${y}px;bottom:auto` : '';
      (s.firstElementChild as HTMLElement).style.transform = on ? `translate(${dx}px,${dy}px)` : '';
    };
    this.listen();
  }

  private pads() {
    const defs: [Btn, string, string][] = [
      ['attack', 'sword', 'Attack'], ['dodge', 'dodge', 'Dodge'], ['s0', SKILLS[0].icon, SKILLS[0].name], ['s1', SKILLS[1].icon, SKILLS[1].name], ['jump', 'jump', 'Jump'],
      ['sit', 'sit', 'Meditate'], ['s2', SKILLS[2].icon, SKILLS[2].name], ['s3', SKILLS[3].icon, SKILLS[3].name], ['fly', 'fly', 'Ride sword'],
    ];
    for (const [b, ic, label] of defs) {
      const root = el('button', `pad p-${b}`, `${icon(ic)}<i class="cd"></i><em></em>`);
      root.setAttribute('aria-label', label);
      let last: { x: number; y: number } | null = null;
      root.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        root.setPointerCapture(e.pointerId);
        root.classList.add('down');
        last = { x: e.clientX, y: e.clientY };
        this.g.input.press(b, true);
      });
      // Sliding off the attack button keeps attacking and turns the camera.
      root.addEventListener('pointermove', (e) => {
        if (!last || (b !== 'attack' && b !== 'jump')) return;
        const k = 5.2 / Math.max(520, Math.min(innerWidth, 1200));
        this.g.input.lookX += (e.clientX - last.x) * k;
        this.g.input.lookY += (e.clientY - last.y) * k;
        if (Math.abs(e.clientX - last.x) > 1) this.g.input.lookIdle = 0;
        last = { x: e.clientX, y: e.clientY };
      });
      const up = () => {
        last = null;
        root.classList.remove('down');
        this.g.input.press(b, false);
      };
      root.addEventListener('pointerup', up);
      root.addEventListener('pointercancel', up);
      root.addEventListener('contextmenu', (e) => e.preventDefault());
      this.q.pads.append(root);
      this.btns.set(b, { root, cd: root.querySelector('.cd')!, n: root.querySelector('em')! });
    }
    const heal = el('button', 'pad p-heal', `${icon('pill')}<i class="cd"></i><em></em>`);
    heal.setAttribute('aria-label', 'Take a Mending Pill');
    heal.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.g.heal();
    });
    this.q.pads.append(heal);
    this.q.heal = heal;
  }

  private listen() {
    const { g } = this;
    bus.on('toast', (t: string, tone = 'info') => this.toast(t, tone));
    bus.on('banner', (title: string, sub: string, tone = 'gold', place = false) => {
      // Only the latest place is worth announcing.
      if (place) this.banners = this.banners.filter((b) => !b.place);
      this.banners.push({ title, sub, tone, place });
    });
    bus.on('item', (id: string, n: number) => this.item(id, n));
    bus.on('stage', () => {
      g.audio.play('stage');
      this.toast(`${STAGES[g.state.s.stage]} stage reached`, 'good');
      g.vfx.beam(g.player.pos, REALMS[g.state.s.realm].color, 1.6, 16, 1.1);
      if (SKILLS.some((k) => k.level === g.state.level && k.level % 4)) this.banners.push({ title: SKILLS.find((k) => k.level === g.state.level)!.name, sub: 'A new sword art opens', tone: 'gold' });
    });
    bus.on('peak', () => {
      g.audio.play('gong');
      this.toast('Your qi is full. The next realm is in reach', 'good');
    });
    bus.on('quest', (t: string) => this.toast(`Done: ${t}`, 'good'));
    bus.on('breath', (q: string) => {
      const b = this.q.breath;
      b.classList.remove('perfect', 'good', 'miss');
      void b.offsetWidth;
      b.classList.add(q);
      this.q.breathT.textContent = q === 'perfect' ? 'Perfect' : q === 'good' ? 'Good' : 'Too early';
    });
    bus.on('sit', () => {
      this.q.breath.classList.remove('perfect', 'good', 'miss');
      this.q.breathT.textContent = 'Tap as the ring closes';
    });
  }
  /** The same controls, for the phone. */
  press(what: 'use' | 'call' | 'alarm') {
    if (!this.q[what].classList.contains('off')) this.q[what].click();
  }
  padState(): Omit<PadState, 'm'> {
    const { q } = this;
    const b: PadState['b'] = {};
    const add = (k: string, e: HTMLElement) => (b[k] = [['off', 'dry', 'lit', 'climb'].filter((c) => e.classList.contains(c)).join(' '), Number(e.querySelector<HTMLElement>('.cd')!.style.getPropertyValue('--k') || 0), e.querySelector('em')!.textContent!]);
    for (const [k, v] of this.btns) add(k, v.root);
    add('heal', q.heal);
    const on = (e: HTMLElement) => this.g.started && !e.classList.contains('off');
    const hot = q.call.classList.contains('hot');
    return {
      b,
      use: on(q.use) ? [this.useIcon, q.use.textContent!] : null,
      call: on(q.call) ? [hot ? 'bolt' : 'pill', q.call.textContent!] : null,
      alarm: on(q.alarm) && this.g.invasion.state !== 'calm' && !this.g.sect.inside(this.g.player.pos) ? 'Return to your sect' : null,
    };
  }
  breathe() {
    this.g.meditation.tap();
  }

  toast(t: string, tone: string) {
    const old = this.toasts.find((e) => e.textContent === t);
    old?.remove();
    const e = el('div', `toast ${tone}`);
    e.textContent = t;
    // Toasts must stay visible while a panel covers the HUD.
    (this.panels.isOpen ? this.panels.toasts : this.q.toasts).append(e);
    this.toasts = this.toasts.filter((x) => x.isConnected);
    this.toasts.push(e);
    if (this.toasts.length > 2) this.toasts.shift()!.remove();
    setTimeout(() => e.remove(), 3400);
  }
  private item(id: string, n: number) {
    let f = this.feed.find((x) => x.id === id);
    if (f) {
      f.n += n;
      f.t = 2.4;
    } else {
      const it = ITEMS[id];
      const e = el('div', 'got', `<span style="color:${it.color}">${icon(it.icon)}</span><b></b> ${it.name}`);
      this.q.feed.append(e);
      f = { id, n, e, n0: e.querySelector('b')!, t: 2.4 };
      this.feed.push(f);
      if (this.feed.length > 5) this.feed.shift()!.e.remove();
    }
    f.n0.textContent = `+${fmt(f.n)}`;
  }
  number(pos: THREE.Vector3, t: string, cls: string) {
    const s = this.project(pos);
    if (!s || this.hud.classList.contains('off')) return;
    const e = this.nums[this.numI++ % this.nums.length];
    const n = Number(t);
    e.textContent = cls === 'hurt' ? `-${fmt(n)}` : Number.isFinite(n) ? fmt(n) : t;
    e.className = `num ${cls}`;
    const dx = (Math.random() - 0.5) * 46;
    const big = cls === 'crit' ? 1.5 : 1;
    const at = (x: number, y: number, k: number) => `translate(${s.x + x}px,${s.y + y}px) translate(-50%,-50%) scale(${k})`;
    e.animate(
      [
        { transform: at(0, 0, big * 1.7), opacity: 0 },
        { transform: at(dx * 0.3, -16, big), opacity: 1, offset: 0.14 },
        { transform: at(dx * 0.8, -42, big * 0.95), opacity: 1, offset: 0.6 },
        { transform: at(dx, -62, big * 0.75), opacity: 0 },
      ],
      { duration: cls === 'step' ? 1100 : 760, easing: 'cubic-bezier(.2,.8,.3,1)' },
    );
  }
  hurt() {
    this.g.phone.buzz(45);
    this.q.vig.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 480, easing: 'ease-out' });
  }
  death(on: boolean) {
    let d = this.q.death;
    if (!d) {
      d = this.q.death = el('div', 'death off', '<b>Your body fails</b><span>Your spirit drifts to the nearest waystone</span>');
      this.root.append(d);
    }
    d.classList.toggle('off', !on);
  }

  project(p: THREE.Vector3) {
    V.copy(p).project(this.g.cam.cam);
    if (V.z > 1) return null;
    return { x: ((V.x + 1) / 2) * innerWidth, y: ((1 - V.y) / 2) * innerHeight };
  }

  // Conversation --------------------------------------------------------------
  talk(p: Partner, line: string, choices: Choice[]) {
    const { g } = this;
    this.talking = true;
    g.input.reset();
    g.input.enabled = false;
    g.cam.talk = p.human.group;
    p.human.group.rotation.y = p.yaw;
    this.hud.classList.add('hush');
    const b = p.bond;
    const T = this.talkEl;
    T.innerHTML = `<div class="say"><header><b>${p.def.name}</b><span>${p.def.title}</span></header>
      <div class="aff" style="--c:${p.def.color}"><i style="width:${b.aff}%"></i><u style="left:${AFF_COMPANION}%"></u><u style="left:${AFF_BOND}%"></u></div>
      <small>${b.bonded ? 'Dao partner' : `Affinity ${Math.floor(b.aff)}`}</small><p></p></div><div class="picks"></div>`;
    T.querySelector('p')!.textContent = line;
    const box = T.querySelector('.picks')!;
    for (const c of choices) {
      const e = el<HTMLButtonElement>('button', `pick ${c.tone ?? ''}`, `<span></span>${c.hint ? '<em></em>' : ''}`);
      e.querySelector('span')!.textContent = c.label;
      if (c.hint) e.querySelector('em')!.textContent = c.hint;
      e.disabled = !!c.off;
      e.onclick = () => {
        g.audio.play('ui');
        c.act();
      };
      box.append(e);
    }
    T.classList.remove('off');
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
    text(q.realm, st.realmName);
    text(q.stageNo, String(s.stage + 1));
    css(q.seal, '--c', REALMS[s.realm].color);
    css(q.seal, '--q', (clamp(s.qi / st.need) * 100).toFixed(1));
    css(q.hp, 'transform', `scaleX(${hp.toFixed(3)})`);
    css(q.hpLag, 'transform', `scaleX(${hp.toFixed(3)})`);
    text(q.hpT, `${fmt(Math.ceil(Math.max(0, s.hp)))} / ${fmt(st.maxHp)}`);
    flag(q.hp, 'low', hp < 0.3);
    flag(q.vig, 'low', hp < 0.25 && p.alive);
    css(q.sp, 'transform', `scaleX(${clamp(p.spirit / st.maxSpirit).toFixed(3)})`);

    // Quest.
    const cur = g.quests.cur;
    show(q.quest, !!cur && !g.tribulation.active && !g.invasion.fighting);
    if (cur) {
      text(q.qT, cur.title);
      text(q.qD, cur.text + (cur.n ? `  ${s.prog}/${cur.n}` : ''));
    }
    const sit = p.mode === 'sit';
    this.marker(sit);
    this.padsUpdate(sit);

    // Meditation.
    show(q.breath, sit);
    show(q.rise, sit);
    if (sit) {
      const m = g.meditation;
      css(q.ring, 'transform', `scale(${clamp(2.5 - m.phase * 1.5, 0.7, 2.5).toFixed(3)})`);
      css(q.ring, 'opacity', clamp(m.phase * 2).toFixed(2));
      const src = m.sources();
      text(q.rate, `${fmt(m.rate * 60)} qi a minute${src.length ? '  ·  ' + src.map(([n, v]) => `${n} +${Math.round(v * 100)}%`).join('  ·  ') : ''}`);
    }

    // Break through.
    const ready = p.alive && st.atPeak && !st.maxed && !!REALMS[s.realm].pill && !g.tribulation.active && !g.invasion.fighting && p.mode !== 'fly';
    show(q.call, ready);
    if (ready) {
      const pill = REALMS[s.realm].pill!;
      put(q.call, 'html', st.count(pill) ? 'go' : pill, (v) => (q.call.innerHTML = v === 'go' ? `${icon('bolt')}<span>Break through</span>` : `${icon('pill')}<span>Needs ${ITEMS[pill].name}</span>`));
      flag(q.call, 'hot', !!st.count(pill));
    }

    // Context action.
    const c = p.alive && !sit && p.mode !== 'fly' && !g.tribulation.active ? g.context() : null;
    this.useAct = c?.act ?? null;
    this.useIcon = c?.icon ?? '';
    show(q.use, !!c);
    if (c) put(q.use, 'html', c.icon + c.label, () => (q.use.innerHTML = `${icon(c.icon)}<span>${esc(c.label)}</span>`));

    // Boss and invasion bars.
    const b = g.enemies.boss;
    show(q.boss, !!b);
    if (b) {
      text(q.bossN, b.name);
      css(q.bossF, 'transform', `scaleX(${clamp(b.hp / b.maxHp).toFixed(3)})`);
    }
    const inv = g.invasion;
    const trib = g.tribulation;
    show(q.alarm, inv.state !== 'calm' || trib.active);
    flag(q.alarm, 'storm', trib.active);
    if (trib.active) {
      text(q.alarmT, 'Heavenly Tribulation');
      css(q.alarmF, 'transform', `scaleX(${clamp(trib.left / trib.total).toFixed(3)})`);
      text(q.alarmS, trib.left > 0 ? `${trib.left} bolts left` : 'It is passing');
    } else if (inv.state === 'warn') {
      text(q.alarmT, `Demons arrive in ${clock(inv.t)}`);
      css(q.alarmF, 'transform', `scaleX(${clamp(inv.t / 75).toFixed(3)})`);
      text(q.alarmS, g.sect.inside(p.pos) ? 'Hold the terrace' : 'Tap to return to your sect');
    } else if (inv.fighting) {
      text(q.alarmT, `Heart crystal  ·  wave ${inv.wave} of ${inv.waves}`);
      css(q.alarmF, 'transform', `scaleX(${clamp(g.sect.heart.hp / g.sect.heart.max).toFixed(3)})`);
      text(q.alarmS, g.sect.inside(p.pos) ? `${inv.remaining} demons left` : 'Tap to return to your sect');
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
      this.miniT = 0.08;
      this.map.mini(this.mini, 88, p.mode === 'fly' ? 300 : 170);
    }
    flag(q['m-sect'], 'ping', s.sect.founded && (inv.state === 'warn' || g.sect.idle > 0));
    this.panels.update(dt);
  }

  private padsUpdate(sit: boolean) {
    const { g } = this;
    const p = g.player;
    const st = g.state;
    flag(this.q.pads, 'gone', sit);
    flag(this.q.stick, 'gone', sit);
    SKILLS.forEach((k, i) => {
      const b = this.btns.get(`s${i}` as Btn)!;
      show(b.root, st.level >= k.level);
      const cd = p.cds[i];
      css(b.cd, '--k', cd > 0 ? clamp(cd / k.cd).toFixed(2) : '0');
      text(b.n, cd > 0 ? String(Math.ceil(cd)) : '');
      flag(b.root, 'dry', p.spirit < k.cost);
    });
    css(this.btns.get('dodge')!.cd, '--k', clamp(p.dodgeCd / 0.75).toFixed(2));
    const f = this.btns.get('fly')!;
    flag(f.root, 'dry', !p.canFly || g.tribulation.active);
    flag(f.root, 'lit', p.mode === 'fly');
    flag(this.btns.get('jump')!.root, 'climb', p.mode === 'fly');
    show(this.btns.get('sit')!.root, p.mode !== 'fly');
    const n = st.count('healPill');
    const h = this.q.heal;
    show(h, n > 0);
    put(h, 'n', String(n), (v) => (h.querySelector('em')!.textContent = v));
    css(h.querySelector<HTMLElement>('.cd')!, '--k', clamp(g.healCd / 5).toFixed(2));
    flag(h, 'lit', st.hurtRatio() < 0.4);
  }

  private marker(sit: boolean) {
    const { g, q } = this;
    const m = !sit && !this.talking && !g.invasion.fighting && !g.tribulation.active ? g.quests.mark : null;
    const p = g.player.pos;
    const d = m ? Math.hypot(m.x - p.x, m.z - p.z) : 0;
    if (!m || d < 7) return show(q.mark, false);
    show(q.mark, true);
    const isle = ISLES.find((i) => Math.hypot(i.x - m.x, i.z - m.z) < i.r);
    V.set(m.x, (isle ? isle.top + 3 : g.world.hf.at(m.x, m.z)) + 3.2, m.z);
    const world = V.clone();
    V.applyMatrix4(g.cam.cam.matrixWorldInverse);
    const behind = V.z > 0;
    world.project(g.cam.cam);
    let x = world.x;
    let y = world.y;
    if (behind) {
      // Goals behind the player point to the nearer side.
      x = x > 0 ? -9 : 9;
      y = -0.4;
    }
    // Off-screen goals slide along an inner frame that avoids the controls.
    const lx = innerWidth > innerHeight && x > 0 ? 0.44 : 0.86;
    const ly0 = -0.25;
    const ly1 = 0.55;
    const k = Math.max(1, Math.abs(x) / lx, y > 0 ? y / ly1 : y / ly0);
    const off = k > 1.001 || behind;
    x /= k;
    y /= k;
    css(q.mark, 'transform', `translate(${(((x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - y) / 2) * innerHeight).toFixed(1)}px)`);
    flag(q.mark, 'edge', off);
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
      const over = e.lv - g.state.level;
      text(t.name, e === g.player.target || over > 2 ? e.name : '');
      flag(t.root, 'dire', over > 2);
    }
    for (; i < this.tags.length; i++) show(this.tags[i].root, false);
    const t = g.player.target;
    const near = t && !t.dead && t.pos.distanceTo(g.player.pos) < 44 && !this.talking;
    const s = near ? this.project(t.center(V).clone()) : null;
    show(this.q.lock, !!s);
    if (s) css(this.q.lock, 'transform', `translate(${s.x.toFixed(0)}px,${s.y.toFixed(0)}px)`);
  }

  private bannerUpdate(dt: number) {
    const b = this.q.banner;
    this.bannerT -= dt;
    if (this.bannerT <= 0) {
      const n = this.talking ? undefined : this.banners.shift();
      if (n) {
        b.className = `banner ${n.tone}`;
        b.children[0].textContent = n.title;
        b.children[2].textContent = n.sub;
        void b.offsetWidth;
        b.classList.add('in');
        this.bannerT = this.banners.length ? 2.4 : 3.6;
      } else b.classList.add('off');
    }
  }

  // Title ---------------------------------------------------------------------
  title(done: (fresh: boolean, female: boolean) => void) {
    const { g } = this;
    const t = el('div', 'title');
    this.root.append(t);
    const home = () => {
      const st = g.state;
      t.innerHTML = `<div class="logo"><h1>Ninefold Sky</h1><p>Hunt spirit beasts. Raise a sect. Ride your sword above the clouds.</p></div>
        <div class="acts">${st.hadSave ? `<button class="big go">Continue<em>${st.realmName}${st.s.sect.founded ? `, ${esc(st.s.sect.name)}` : ''}</em></button><button class="big ghost new">New path</button>` : '<button class="big new">Begin the path</button>'}${TOUCH ? '' : `<button class="big ghost phonebtn">${g.phone.label}</button>`}</div>`;
      t.querySelector('.phonebtn')?.addEventListener('click', () => {
        g.audio.start();
        g.phone.open();
      });
      t.querySelector<HTMLElement>('.go')?.addEventListener('click', () => {
        g.audio.start();
        t.remove();
        done(false, st.s.female);
      });
      t.querySelector<HTMLElement>('.new')!.addEventListener('click', () => {
        g.audio.start();
        g.audio.play('ui');
        pick();
      });
    };
    const pick = () => {
      let f = false;
      g.preview(f);
      t.classList.add('choose');
      t.innerHTML = `<div class="who"><h2>Who walks the path?</h2>${g.state.hadSave ? '<p>Starting again replaces your saved journey.</p>' : ''}<div class="duo"><button class="sel">Brother</button><button>Sister</button></div><button class="big begin">Step through the gate</button>${g.state.hadSave ? '<button class="big ghost back">Go back</button>' : ''}</div>`;
      const [a, b] = [...t.querySelectorAll('.duo button')];
      const set = (v: boolean) => {
        f = v;
        a.classList.toggle('sel', !v);
        b.classList.toggle('sel', v);
        g.preview(v);
        g.audio.play('ui');
      };
      a.addEventListener('click', () => set(false));
      b.addEventListener('click', () => set(true));
      t.querySelector('.back')?.addEventListener('click', () => {
        t.classList.remove('choose');
        g.preview(null);
        home();
      });
      t.querySelector('.begin')!.addEventListener('click', () => {
        g.audio.play('gong');
        t.remove();
        done(true, f);
      });
    };
    home();
  }
  /** Goods the sect made while the game was closed. */
  welcome(min: number, got: Record<string, number>) {
    const m = el('div', 'modal', `<div class="card"><h2>${esc(this.g.state.s.sect.name)} kept working</h2><p>You were away ${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}. The disciples set these aside.</p><div class="loot">${Object.entries(got).map(([id, n]) => `<span style="color:${ITEMS[id].color}">${icon(ITEMS[id].icon)}<b>+${fmt(n)}</b>${ITEMS[id].name}</span>`).join('')}</div><button class="big">Good work</button></div>`);
    m.querySelector('button')!.onclick = () => m.remove();
    this.root.append(m);
  }
}
