import { renderSVG } from 'uqr';
import { ARTS, type Act } from '../core/keys';
import { bus } from '../core/state';
import type { Arm } from '../entities/parts';
import type { Game } from '../game';
import { el } from '../ui/ui';

/** What the phone shows. Sent whenever it changes. */
export interface PadState {
  m: 'play' | 'sit' | 'menu' | 'wait' | 'away';
  /** Where a menu is nothing but choices, the phone shows them itself: words, small print, state. */
  list: [string, string, string][] | null;
  /** The pages of the scroll, and which is open. */
  tabs: [string, boolean][] | null;
  /** Per button: state classes, cooldown 0..1, small number, and its caption if that can change. */
  b: Record<string, [string, number, string, string?]>;
  /** What is fought with: it decides which arts the buttons call. */
  arm: Arm;
  use: [string, string] | null;
  call: [string, string] | null;
  alarm: string | null;
}
type PadBtn = 'attack' | 'dodge' | 'guard' | 'jump' | 'fly' | 'sit' | 'heal' | (typeof ARTS)[number];
/** What the phone sends. */
export type PadMsg =
  | { t: 'm'; x: number; y: number; lx: number; ly: number }
  | { t: 'b'; b: PadBtn; d: 0 | 1 }
  | { t: 'do'; a: 'use' | 'call' | 'alarm' | 'menu' | 'breath' | 'rise' | 'click' | 'back' }
  | { t: 'pick'; i: number; v: string }
  | { t: 'tab'; i: number }
  | { t: 'c'; x: number; y: number }
  | { t: 's'; y: number }
  | { t: 'text'; v: string }
  | { t: 'seen'; on: boolean };

const KEY = 'ninefold-phone';
const BTNS = new Set<string>(['attack', 'dodge', 'guard', 'jump', 'fly', 'sit', 'heal', ...ARTS] satisfies (PadBtn & Act)[]);
const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-max, Math.min(max, v)) : 0);

/** The game's end of the phone controller: pairing card, button input and a cursor for menus. */
export class Phone {
  /** off: unused. wait: code on screen. on: phone in hand. lost: was on, now gone. */
  state: 'off' | 'wait' | 'on' | 'lost' = 'off';
  private ws: WebSocket | null = null;
  private code = sessionStorage.getItem(KEY) ?? '';
  private urls: string[] = [];
  private url = 0;
  private joined = false;
  private card: HTMLElement | null = null;
  private cursor = el('div', 'cursor off');
  private aim: HTMLElement | null = null;
  private x = 0;
  private y = 0;
  private layer: HTMLElement | null = null;
  private last = '';
  private wait = 0;
  private typing: HTMLInputElement | null = null;

  constructor(private g: Game) {
    g.ui.root.append(this.cursor);
    document.addEventListener('visibilitychange', () => this.push(true));
    // The page was reloaded with a phone in use: pick it up again.
    if (this.code) {
      this.state = 'lost';
      g.input.remote = true;
      this.show();
      this.connect();
    }
  }
  get on() {
    return this.state === 'on';
  }
  /** The world holds still while the phone is missing. */
  get lost() {
    return this.state === 'lost';
  }
  get label() {
    return this.on ? 'Stop using the phone' : 'Use a phone as the controller';
  }

  open() {
    if (this.state === 'on') return;
    if (this.state === 'off') this.state = 'wait';
    this.g.input.enabled = false;
    this.connect();
    this.show();
  }
  stop() {
    this.state = 'off';
    sessionStorage.removeItem(KEY);
    this.send({ t: 'bye' });
    this.ws?.close();
    this.ws = null;
    this.release();
    this.g.input.remote = false;
    this.g.input.mark('keys');
    this.g.ui.remote();
    this.show();
    this.wake();
  }
  buzz(ms: number) {
    if (this.on) this.send({ t: 'buzz', ms });
  }
  /** Gives the controls back once no card or menu needs them. */
  private wake() {
    const { g } = this;
    if (!g.started || g.ui.layer()) return;
    g.input.enabled = true;
    if (!g.input.remote && !g.input.locked) void g.input.grab();
  }

  // Connection ------------------------------------------------------------------
  private send(m: object) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
  private connect() {
    if (this.ws) return;
    this.joined = false;
    const at = new URL('./phone-link', location.href);
    at.protocol = at.protocol === 'https:' ? 'wss:' : 'ws:';
    at.hash = at.search = '';
    const ws = (this.ws = new WebSocket(at));
    ws.onopen = () => ws.send(JSON.stringify({ role: 'host', code: this.code }));
    ws.onmessage = (e) => {
      if (this.ws === ws) this.hear(JSON.parse(e.data));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.state === 'off') return;
      if (!this.joined && this.state === 'wait') return this.show(true);
      if (this.state === 'on') this.gone();
      setTimeout(() => this.state !== 'off' && this.connect(), 1200);
    };
  }
  private hear(m: { t: 'room'; code: string; urls: string[] } | { t: 'pad'; on: boolean } | PadMsg) {
    if (m.t === 'room') {
      this.joined = true;
      this.code = m.code;
      this.urls = m.urls;
      this.show();
    } else if (m.t === 'pad' || m.t === 'seen') {
      if (m.on) this.found();
      else this.gone();
    } else if (this.on) this.act(m);
  }
  private found() {
    if (this.state === 'off') return;
    const { g } = this;
    const fresh = this.state !== 'on';
    this.state = 'on';
    sessionStorage.setItem(KEY, this.code);
    g.input.remote = true;
    if (g.input.locked) document.exitPointerLock();
    g.input.mark('phone');
    g.ui.remote();
    this.layer = null;
    this.show();
    this.wake();
    this.push(true);
    if (!fresh) return;
    if (g.audio.quiet && g.started) bus.emit('toast', 'Click once on the computer to turn the sound on', 'info');
    else bus.emit('toast', 'Phone connected', 'good');
  }
  private gone() {
    if (this.state !== 'on') return;
    this.state = 'lost';
    this.release();
    this.g.input.enabled = false;
    this.show();
  }
  private release() {
    this.g.input.reset();
    this.g.input.pad(0, 0, 0, 0);
    this.cursor.classList.add('off');
    this.setAim(null);
    this.last = '';
  }

  // Pairing card ------------------------------------------------------------------
  private show(failed = false) {
    this.card?.remove();
    this.card = null;
    document.querySelectorAll('.phonebtn').forEach((b) => (b.textContent = this.label));
    if (this.state === 'off' || this.state === 'on') return;
    const lost = this.state === 'lost';
    const c = el('div', 'modal pair');
    const url = this.urls.length ? `${this.urls[this.url % this.urls.length]}${new URL('./pad.html', location.href).pathname}#${this.code}` : '';
    if (failed) {
      c.innerHTML = '<div class="card silk"><h2>The phone link is not running</h2><p>It is part of the game’s own server. Start the game on this computer with <b>npm run dev</b>, open the address it prints, and try again.</p><button class="act end first">Close</button></div>';
    } else {
      c.innerHTML = `<div class="card silk"><h2>${lost ? 'Waiting for your phone' : 'Scan with your phone'}</h2>
        <p>${lost ? 'The game is paused. Wake the phone, or scan again.' : 'Point the phone camera at the code. The phone must be on the same Wi-Fi as this computer.'}</p>
        ${url ? `<div class="qr">${renderSVG(url, { border: 3 })}</div><small class="addr"></small>` : ''}
        ${this.urls.length > 1 ? '<button class="act quiet other">Page not opening? Try another address</button>' : ''}
        <button class="act end first">${lost ? 'Play without the phone' : 'Cancel'}</button></div>`;
      if (url) c.querySelector('.addr')!.textContent = url.replace(/^https?:\/\//, '');
      c.querySelector('.other')?.addEventListener('click', () => {
        this.url++;
        this.show();
      });
    }
    c.querySelector('.end')!.addEventListener('click', () => this.stop());
    this.card = c;
    this.g.ui.root.append(c);
  }

  // Input -------------------------------------------------------------------------
  private act(m: PadMsg) {
    const { g } = this;
    const mode = this.mode();
    if (m.t === 'm') {
      if (mode === 'play') g.input.pad(num(m.x, 1), num(m.y, 1), num(m.lx, 2), num(m.ly, 2));
    } else if (m.t === 'b') {
      if (BTNS.has(m.b) && (!m.d || mode === 'play')) g.input.touch(m.b, !!m.d);
    } else if (m.t === 'pick') {
      const e = this.choices()?.[Math.trunc(num(m.i, 99))];
      // The list may have changed while the thumb was on its way.
      if (e && words(e)[0] === m.v) e.click();
    } else if (m.t === 'tab') g.ui.panels.root.querySelectorAll<HTMLElement>('.hang')[Math.trunc(num(m.i, 99))]?.click();
    else if (m.t === 'c') this.move(num(m.x, 1) * innerHeight, num(m.y, 1) * innerHeight);
    else if (m.t === 's') this.scroll(num(m.y, 1) * innerHeight);
    else if (m.t === 'text') {
      const i = this.typing;
      if (i?.isConnected) {
        i.value = String(m.v).slice(0, i.maxLength > 0 ? i.maxLength : 40);
        i.dispatchEvent(new Event('input'));
      }
      this.typing = null;
    } else if (m.t === 'do') {
      g.input.mark('phone');
      if (m.a === 'click') this.click();
      else if (m.a === 'back') mode === 'menu' && g.ui.back();
      else if (m.a === 'breath') mode === 'sit' && g.meditation.tap();
      else if (m.a === 'rise') mode === 'sit' && g.player.sit(false);
      else if (mode === 'play' || mode === 'sit') {
        if (m.a === 'menu') g.ui.panels.toggle();
        else if (m.a === 'use' || m.a === 'call' || m.a === 'alarm') g.ui.press(m.a);
      }
    }
  }

  // Menus --------------------------------------------------------------------------
  private mode(): PadState['m'] {
    if (document.hidden) return 'away';
    if (this.g.ui.layer()) return 'menu';
    if (!this.g.player.alive) return 'wait';
    return this.g.player.mode === 'sit' ? 'sit' : 'play';
  }
  /** The buttons of a menu that has nothing else in it. */
  private choices(): HTMLButtonElement[] | null {
    const top = this.g.ui.layer();
    if (!top || top === this.g.ui.panels.root) return null;
    return [...top.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden');
  }
  private setAim(e: HTMLElement | null) {
    if (this.aim === e) return;
    this.aim?.classList.remove('aim');
    e?.classList.add('aim');
    this.aim = e;
  }
  private move(dx: number, dy: number) {
    this.x = Math.max(2, Math.min(innerWidth - 2, this.x + dx));
    this.y = Math.max(2, Math.min(innerHeight - 2, this.y + dy));
    this.place();
  }
  private place() {
    this.cursor.style.transform = `translate(${this.x}px,${this.y}px)`;
    this.setAim(this.find());
  }
  /** The control under the cursor, or the closest one within easy reach. */
  private find() {
    const at = this.layer;
    if (!at) return null;
    const hit = (x: number, y: number) => {
      const e = document.elementFromPoint(x, y)?.closest<HTMLElement>('button, input');
      return e && at.contains(e) && !(e as HTMLButtonElement).disabled ? e : null;
    };
    const direct = hit(this.x, this.y);
    if (direct) return direct;
    let best: HTMLElement | null = null;
    let bd = innerHeight * 0.05;
    for (const e of at.querySelectorAll<HTMLElement>('button:not(:disabled), input')) {
      const r = e.getBoundingClientRect();
      const nx = Math.max(r.left + 3, Math.min(r.right - 3, this.x));
      const ny = Math.max(r.top + 3, Math.min(r.bottom - 3, this.y));
      const d = Math.hypot(nx - this.x, ny - this.y);
      if (d < bd && hit(nx, ny) === e) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  private click() {
    this.setAim(this.find());
    const e = this.aim;
    if (!e) return;
    if (e instanceof HTMLInputElement) {
      if (e.type === 'range') {
        const r = e.getBoundingClientRect();
        const k = Math.max(0, Math.min(1, (this.x - r.left - 8) / (r.width - 16)));
        e.value = String(Number(e.min) + (Number(e.max) - Number(e.min)) * k);
        e.dispatchEvent(new Event('input'));
        e.dispatchEvent(new Event('change'));
      } else {
        this.typing = e;
        this.send({ t: 'ask', v: e.value, max: e.maxLength > 0 ? e.maxLength : 40 });
      }
    } else e.click();
  }
  private scroll(dy: number) {
    // The page under the pointer, or the first one that moves at all.
    const can = (e: Element) => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY);
    let e: Element | null = document.elementFromPoint(this.x, this.y);
    while (e && !can(e)) e = e.parentElement;
    e ??= [...(this.layer?.querySelectorAll('*') ?? [])].find(can) ?? null;
    if (e) e.scrollTop += dy;
    this.place();
  }

  // Per frame -------------------------------------------------------------------------
  update(dt: number) {
    if (!this.on) return;
    const top = this.g.ui.layer();
    if (top !== this.layer) {
      this.layer = top;
      this.cursor.classList.toggle('off', top !== this.g.ui.panels.root);
      this.setAim(null);
      if (top) {
        // Start on the choice most people want.
        const r = top.querySelector<HTMLElement>('.first:not(:disabled), .body .act:not(:disabled), .x')?.getBoundingClientRect();
        this.x = r ? r.left + r.width / 2 : innerWidth / 2;
        this.y = r ? Math.min(innerHeight - 20, r.top + r.height / 2) : innerHeight / 2;
      }
      this.g.input.reset();
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.08;
    // Pages redraw themselves, so the highlight has to be found again.
    if (top === this.g.ui.panels.root) this.place();
    this.push();
  }
  private push(force = false) {
    if (!this.on) return;
    const { ui } = this.g;
    const list = this.choices()?.map((b): [string, string, string] => [...words(b), [b.disabled ? 'shut' : '', b.classList.contains('sel') ? 'sel' : '', b.classList.contains('first') ? 'first' : ''].join(' ').trim()]) ?? null;
    const tabs = ui.panels.isOpen && this.layer === ui.panels.root ? [...ui.panels.root.querySelectorAll('.hang')].map((b): [string, boolean] => [b.querySelector('b')!.textContent!, b.classList.contains('sel')]) : null;
    const s = JSON.stringify({ t: 'state', s: { m: this.mode(), list, tabs, ...ui.padState() } satisfies PadState });
    if (!force && s === this.last) return;
    this.last = s;
    if (this.ws?.readyState === 1) this.ws.send(s);
  }
}
/** A button's words, and the small print beside them, without its key sign. */
function words(b: HTMLElement): [string, string] {
  const small = b.querySelector('em')?.textContent ?? '';
  const c = b.cloneNode(true) as HTMLElement;
  c.querySelectorAll('em, kbd').forEach((e) => e.remove());
  return [c.textContent!.trim(), small];
}
