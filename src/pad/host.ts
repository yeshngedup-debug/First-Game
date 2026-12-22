import { renderSVG } from 'uqr';
import { bus } from '../core/state';
import type { Btn } from '../core/input';
import type { Game } from '../game';
import { el } from '../ui/ui';

/** What the phone shows. Sent whenever it changes. */
export interface PadState {
  m: 'play' | 'sit' | 'menu' | 'wait' | 'away';
  /** Per button: state classes, cooldown 0..1, small number. */
  b: Record<string, [string, number, string]>;
  use: [string, string] | null;
  call: [string, string] | null;
  alarm: string | null;
}
/** What the phone sends. */
export type PadMsg =
  | { t: 'm'; x: number; y: number; lx: number; ly: number }
  | { t: 'b'; b: Btn | 'heal'; d: 0 | 1 }
  | { t: 'do'; a: 'use' | 'call' | 'alarm' | 'menu' | 'breath' | 'rise' | 'click' | 'back' }
  | { t: 'c'; x: number; y: number }
  | { t: 's'; y: number }
  | { t: 'text'; v: string }
  | { t: 'seen'; on: boolean };

const KEY = 'ninefold-phone';
const BTNS = new Set<string>(['attack', 'jump', 'dodge', 'fly', 'sit', 's0', 's1', 's2', 's3']);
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

  open() {
    if (this.state === 'on') return;
    if (this.state === 'off') this.state = 'wait';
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
    this.show();
  }
  buzz(ms: number) {
    if (this.on) this.send({ t: 'buzz', ms });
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
    const fresh = this.state !== 'on';
    this.state = 'on';
    sessionStorage.setItem(KEY, this.code);
    this.g.ui.hud.classList.add('remote');
    this.layer = null;
    this.show();
    this.push(true);
    if (!fresh) return;
    if (this.g.audio.quiet && this.g.started) bus.emit('toast', 'Click once on the computer to turn the sound on', 'info');
    else bus.emit('toast', 'Phone connected', 'good');
  }
  private gone() {
    if (this.state !== 'on') return;
    this.state = 'lost';
    this.release();
    this.show();
  }
  private release() {
    for (const b of BTNS) this.g.input.press(b as Btn, false);
    this.g.input.pad(0, 0, 0, 0);
    this.cursor.classList.add('off');
    this.setAim(null);
    this.last = '';
    if (this.state === 'off') this.g.ui.hud.classList.remove('remote');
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
      c.innerHTML = '<div class="card"><h2>The phone link is not running</h2><p>It is part of the game’s own server. Start the game on this computer with <b>npm run dev</b>, open the address it prints, and try again.</p><button class="big end">Close</button></div>';
    } else {
      c.innerHTML = `<div class="card"><h2>${lost ? 'Waiting for your phone' : 'Scan with your phone'}</h2>
        <p>${lost ? 'The game is paused. Wake the phone, or scan again.' : 'Point the phone camera at the code. The phone must be on the same Wi-Fi as this computer.'}</p>
        ${url ? `<div class="qr">${renderSVG(url, { border: 3 })}</div><small class="addr"></small>` : ''}
        ${this.urls.length > 1 ? '<button class="act other">Page not opening? Try another address</button>' : ''}
        <button class="big ghost end">${lost ? 'Play without the phone' : 'Cancel'}</button></div>`;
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
  get label() {
    return this.on ? 'Phone connected' : 'Use your phone as the controller';
  }

  // Input -------------------------------------------------------------------------
  private act(m: PadMsg) {
    const { g } = this;
    const mode = this.mode();
    if (m.t === 'm') {
      if (mode === 'play') g.input.pad(num(m.x, 1), num(m.y, 1), num(m.lx, 2), num(m.ly, 2));
    } else if (m.t === 'b') {
      if (m.b === 'heal') {
        if (m.d && mode === 'play') g.heal();
      } else if (BTNS.has(m.b) && (!m.d || mode === 'play')) g.input.press(m.b, !!m.d);
    } else if (m.t === 'c') this.move(num(m.x, 1) * innerHeight, num(m.y, 1) * innerHeight);
    else if (m.t === 's') this.scroll(num(m.y, 1) * innerHeight);
    else if (m.t === 'text') {
      if (this.typing?.isConnected) this.typing.value = String(m.v).slice(0, this.typing.maxLength > 0 ? this.typing.maxLength : 40);
      this.typing = null;
    } else if (m.t === 'do') {
      if (m.a === 'click') this.click();
      else if (m.a === 'back') this.back();
      else if (m.a === 'breath') mode === 'sit' && g.meditation.tap();
      else if (m.a === 'rise') mode === 'sit' && g.player.sit(false);
      else if (mode === 'play' || mode === 'sit') {
        if (m.a === 'menu') g.ui.panels.toggle();
        else if (m.a === 'use' || m.a === 'call' || m.a === 'alarm') g.ui.press(m.a);
      }
    }
  }

  // Cursor for menus ----------------------------------------------------------------
  private top(): HTMLElement | null {
    const { ui } = this.g;
    const modals = ui.root.querySelectorAll<HTMLElement>('.modal');
    if (modals.length) return modals[modals.length - 1];
    if (ui.talking) return ui.talkEl;
    if (ui.panels.isOpen) return ui.panels.root;
    return ui.root.querySelector<HTMLElement>('.title');
  }
  private mode(): PadState['m'] {
    if (document.hidden) return 'away';
    if (this.top()) return 'menu';
    if (!this.g.player.alive) return 'wait';
    return this.g.player.mode === 'sit' ? 'sit' : 'play';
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
    let bd = 44;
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
      } else {
        this.typing = e;
        this.send({ t: 'ask', v: e.value, max: e.maxLength > 0 ? e.maxLength : 40 });
      }
    } else e.click();
  }
  private back() {
    const { ui } = this.g;
    const top = this.top();
    if (top?.classList.contains('modal')) top.querySelector<HTMLElement>('button')?.click();
    else if (ui.talking) ui.closeTalk();
    else if (ui.panels.isOpen) ui.panels.close();
    else top?.querySelector<HTMLElement>('.back')?.click();
  }
  private scroll(dy: number) {
    for (const e of this.layer?.querySelectorAll<HTMLElement>('*') ?? [])
      if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) {
        e.scrollTop += dy;
        break;
      }
    this.place();
  }

  // Per frame -------------------------------------------------------------------------
  update(dt: number) {
    if (!this.on) return;
    const top = this.top();
    if (top !== this.layer) {
      this.layer = top;
      this.cursor.classList.toggle('off', !top);
      this.setAim(null);
      if (top) {
        // Start on the choice most people want.
        const r = top.querySelector<HTMLElement>('.go, .begin, .pick:not(:disabled), .body .act:not(:disabled), .big, .x')?.getBoundingClientRect();
        this.x = r ? r.left + r.width / 2 : innerWidth / 2;
        this.y = r ? Math.min(innerHeight - 20, r.top + r.height / 2) : innerHeight / 2;
      }
      for (const b of BTNS) this.g.input.press(b as Btn, false);
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.08;
    // Pages redraw themselves, so the highlight has to be found again.
    if (top) this.place();
    this.push();
  }
  private push(force = false) {
    if (!this.on) return;
    const s = JSON.stringify({ t: 'state', s: { m: this.mode(), ...this.g.ui.padState() } });
    if (!force && s === this.last) return;
    this.last = s;
    if (this.ws?.readyState === 1) this.ws.send(s);
  }
}
