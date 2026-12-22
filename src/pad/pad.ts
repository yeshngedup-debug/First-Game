// The phone's page: sticks and buttons only. The game itself runs on the computer.
import '@fontsource/marcellus/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '../style.css';
import './pad.css';
import { Input } from '../core/input';
import { icon } from '../ui/icons';
import type { PadMsg, PadState } from './host';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const root = $('#pad');
root.innerHTML = `
  <div class="surface"></div>
  <div class="tip l">Move</div><div class="tip r">Drag to look</div>
  <div class="stick"><i></i></div>
  <div class="pads"></div>
  <div class="chips"><button class="chip c-alarm off"></button><button class="chip c-call off"></button></div>
  <button class="use off"></button>
  <button class="round c-menu" aria-label="Menu">${icon('dao')}</button>
  <div class="track off"><p>Slide to move the pointer. Tap to choose.</p><div class="strip"><span>Scroll</span></div>
    <button class="big ghost c-back">Back</button><button class="big c-ok">Choose</button></div>
  <div class="rest off"><button class="breathe">Tap as the ring closes</button><button class="big ghost c-rise">Rise</button></div>
  <form class="type off"><label>Name<input autocomplete="off" enterkeyhint="done" /></label><button class="big">Done</button></form>
  <div class="cover"><h1>Ninefold Sky</h1><p></p><form class="code off"><input maxlength="6" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Code" /><button class="big">Join</button></form><button class="big c-go off"></button></div>`;

/** Tells this phone apart from any other, so only it can take its place back. */
const id = (() => {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('');
  try {
    const v = localStorage.getItem('ninefold-pad') ?? make();
    localStorage.setItem('ninefold-pad', v);
    return v;
  } catch {
    return make();
  }
})();
let code = location.hash.slice(1).toLowerCase();
let ws: WebSocket | null = null;
let ready = false;
let hosted = false;
let refused = '';
let mode: PadState['m'] = 'wait';
const send = (m: PadMsg) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
};
const buzz = (ms: number) => navigator.vibrate?.(ms);

// Cover: joining, waiting and problems ---------------------------------------------
const go = $('.c-go');
function draw() {
  let say = '';
  let act = '';
  if (!code) say = 'Type the six letters shown at the end of the address on the computer.';
  else if (refused === 'busy') [say, act] = ['Another phone is already the controller. Only one can play at a time.', 'Try again'];
  else if (refused === 'moved') [say, act] = ['The controller moved to another tab on this phone.', 'Use this one'];
  else if (refused === 'bye') [say, act] = ['The computer stopped using this phone.', 'Join again'];
  else if (refused === 'gone') say = 'This code has run out. Scan the new one on the computer.';
  else if (ws?.readyState !== 1 || !hosted) say = 'Looking for the game on your computer.';
  else if (!ready) [say, act] = ['Hold the phone sideways and watch the computer.', 'Start'];
  else if (mode === 'away') say = 'Bring the game to the front on your computer.';
  $('.cover').classList.toggle('off', !say);
  $('.cover p').textContent = say;
  $('.code').classList.toggle('off', !!code);
  go.classList.toggle('off', !act);
  go.textContent = act;
}
go.onclick = () => {
  if (refused) {
    refused = '';
    join();
  } else {
    ready = true;
    // Phones that allow it: full screen, held sideways.
    void document.documentElement
      .requestFullscreen?.()
      .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
  }
  draw();
};
function use(c: string) {
  code = c.trim().toLowerCase();
  refused = '';
  ws?.close();
  ws = null;
  join();
  draw();
}
$<HTMLFormElement>('.code').onsubmit = (e) => {
  e.preventDefault();
  const v = $<HTMLInputElement>('.code input').value;
  if (!v.trim()) return;
  history.replaceState(null, '', `#${v.trim().toLowerCase()}`);
  use(v);
};
addEventListener('hashchange', () => use(location.hash.slice(1)));

let again = 0;
function join() {
  clearTimeout(again);
  if (!code || ws) return;
  const at = new URL('./phone-link', location.href);
  at.protocol = at.protocol === 'https:' ? 'wss:' : 'ws:';
  at.hash = at.search = '';
  const s = (ws = new WebSocket(at));
  s.onopen = () => {
    s.send(JSON.stringify({ role: 'pad', code, id }));
    if (document.hidden) send({ t: 'seen', on: false });
  };
  s.onmessage = (e) => {
    if (ws === s) hear(JSON.parse(e.data));
  };
  s.onclose = () => {
    if (ws !== s) return;
    ws = null;
    hosted = false;
    set('wait');
    draw();
    // An old code may come back to life when the computer reconnects.
    if (!refused || refused === 'gone') again = window.setTimeout(join, refused ? 3000 : 900);
  };
}
type Heard = { t: 'host'; on: boolean } | { t: 'no'; why: string } | { t: 'bye' } | { t: 'buzz'; ms: number } | { t: 'ask'; v: string; max: number } | { t: 'state'; s: PadState };
function hear(m: Heard) {
  if (m.t === 'host') {
    hosted = m.on;
    refused = '';
    if (!m.on) set('wait');
  } else if (m.t === 'no') refused = m.why;
  else if (m.t === 'bye') {
    refused = 'bye';
    ws?.close();
  } else if (m.t === 'buzz') buzz(m.ms);
  else if (m.t === 'ask') {
    const i = $<HTMLInputElement>('.type input');
    i.maxLength = m.max;
    i.value = m.v;
    $('.type').classList.remove('off');
    i.focus();
    i.select();
  } else show(m.s);
  draw();
}
document.addEventListener('visibilitychange', () => {
  input.reset();
  send({ t: 'seen', on: !document.hidden });
  if (!document.hidden && !refused) join();
});

// Sticks ------------------------------------------------------------------------------
const input = new Input($('.surface'));
const stick = $('.stick');
input.onStick = (on, x, y, dx, dy) => {
  stick.classList.toggle('on', on);
  stick.style.cssText = on ? `left:${x}px;top:${y}px;bottom:auto` : '';
  (stick.firstElementChild as HTMLElement).style.transform = on ? `translate(${dx}px,${dy}px)` : '';
  if (on) $('.tip.l').classList.add('off');
};
let then = performance.now();
let moving = false;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
function tick(now: number) {
  requestAnimationFrame(tick);
  input.update((now - then) / 1000);
  then = now;
  const { mx, my, lookX, lookY } = input;
  if (mode === 'play' && ready) {
    const any = !!(mx || my || lookX || lookY);
    // One last message at rest, so the hero stops at once.
    if (any || moving) send({ t: 'm', x: r4(mx), y: r4(my), lx: r4(lookX), ly: r4(lookY) });
    moving = any;
    if (lookX) $('.tip.r').classList.add('off');
  } else moving = false;
  input.endFrame();
}
requestAnimationFrame(tick);

// Buttons -----------------------------------------------------------------------------
type Pad = Extract<PadMsg, { t: 'b' }>['b'];
const PADS: [Pad, string, string][] = [
  ['attack', 'sword', 'Attack'], ['dodge', 'dodge', 'Dodge'], ['s0', 'crescent', 'Sword art 1'], ['s1', 'rain', 'Sword art 2'], ['jump', 'jump', 'Jump'],
  ['heal', 'pill', 'Take a Mending Pill'], ['sit', 'sit', 'Meditate'], ['s2', 'array', 'Sword art 3'], ['s3', 'palm', 'Sword art 4'], ['fly', 'fly', 'Ride sword'],
];
const pads = new Map<string, HTMLElement>();
const lifts: (() => void)[] = [];
for (const [b, ic, label] of PADS) {
  const e = document.createElement('button');
  e.className = `pad p-${b}`;
  e.innerHTML = `${icon(ic)}<i class="cd"></i><em></em>`;
  e.setAttribute('aria-label', label);
  let last: { x: number; y: number } | null = null;
  e.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    e.setPointerCapture(ev.pointerId);
    e.classList.add('down');
    last = { x: ev.clientX, y: ev.clientY };
    send({ t: 'b', b, d: 1 });
    buzz(8);
  });
  // Sliding off the sword or jump button turns the view, as it does in the game.
  e.addEventListener('pointermove', (ev) => {
    if (!last || (b !== 'attack' && b !== 'jump')) return;
    const k = 5.2 / Math.max(520, Math.min(innerWidth, 1200));
    input.lookX += (ev.clientX - last.x) * k;
    input.lookY += (ev.clientY - last.y) * k;
    last = { x: ev.clientX, y: ev.clientY };
  });
  const lift = () => {
    if (!last) return;
    last = null;
    e.classList.remove('down');
    send({ t: 'b', b, d: 0 });
  };
  e.addEventListener('pointerup', lift);
  e.addEventListener('pointercancel', lift);
  lifts.push(lift);
  pads.set(b, e);
  $('.pads').append(e);
}
const press = (s: string, a: Extract<PadMsg, { t: 'do' }>['a']) =>
  $(s).addEventListener('pointerdown', (e) => {
    e.preventDefault();
    buzz(8);
    send({ t: 'do', a });
  });
press('#pad > .use', 'use');
press('.c-call', 'call');
press('.c-alarm', 'alarm');
press('.c-menu', 'menu');
press('.breathe', 'breath');
press('.c-rise', 'rise');
press('.c-ok', 'click');
press('.c-back', 'back');

// Menus: a trackpad for the pointer on the computer -------------------------------------
const track = $('.track');
let held: { id: number; x: number; y: number; far: number; t: number; strip: boolean } | null = null;
track.addEventListener('pointerdown', (e) => {
  const on = e.target as HTMLElement;
  if (on.closest('button') || held) return;
  track.setPointerCapture(e.pointerId);
  held = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, t: e.timeStamp, strip: !!on.closest('.strip') };
});
track.addEventListener('pointermove', (e) => {
  if (held?.id !== e.pointerId) return;
  const dx = e.clientX - held.x;
  const dy = e.clientY - held.y;
  held.x = e.clientX;
  held.y = e.clientY;
  held.far += Math.abs(dx) + Math.abs(dy);
  if (held.far < 6) return;
  // Slow drags are precise, quick ones cross the screen.
  const k = (1.5 + Math.min(2, Math.hypot(dx, dy) / 9)) / 520;
  if (held.strip) send({ t: 's', y: r4(-dy / 200) });
  else send({ t: 'c', x: r4(dx * k), y: r4(dy * k) });
});
const drop = (e: PointerEvent) => {
  if (held?.id !== e.pointerId) return;
  if (e.type === 'pointerup' && !held.strip && held.far < 9 && e.timeStamp - held.t < 350) {
    buzz(8);
    send({ t: 'do', a: 'click' });
  }
  held = null;
};
track.addEventListener('pointerup', drop);
track.addEventListener('pointercancel', drop);
$<HTMLFormElement>('.type').onsubmit = (e) => {
  e.preventDefault();
  const i = $<HTMLInputElement>('.type input');
  send({ t: 'text', v: i.value });
  i.blur();
  $('.type').classList.add('off');
};

// State from the game ---------------------------------------------------------------------
function set(m: PadState['m']) {
  if (m === mode) return;
  mode = m;
  input.reset();
  lifts.forEach((f) => f());
  held = null;
  root.dataset.mode = m;
  track.classList.toggle('off', m !== 'menu');
  $('.rest').classList.toggle('off', m !== 'sit');
  if (m !== 'menu') $('.type').classList.add('off');
}
const seen = new Map<HTMLElement, string>();
function chip(e: HTMLElement, v: [string, string] | null) {
  const key = JSON.stringify(v);
  if (seen.get(e) === key) return;
  seen.set(e, key);
  e.classList.toggle('off', !v);
  if (!v) return;
  e.innerHTML = `${icon(v[0])}<span></span>`;
  e.querySelector('span')!.textContent = v[1];
}
function show(s: PadState) {
  set(s.m);
  for (const [b, [cls, cd, n]] of Object.entries(s.b)) {
    const e = pads.get(b);
    if (!e) continue;
    for (const c of ['off', 'dry', 'lit', 'climb']) e.classList.toggle(c, cls.split(' ').includes(c));
    e.querySelector<HTMLElement>('.cd')!.style.setProperty('--k', String(cd));
    e.querySelector('em')!.textContent = n;
  }
  chip($('#pad > .use'), s.use);
  chip($('.c-call'), s.call);
  chip($('.c-alarm'), s.alarm ? ['skull', s.alarm] : null);
}

for (const t of ['contextmenu', 'gesturestart']) document.addEventListener(t, (e) => e.preventDefault());
join();
draw();
