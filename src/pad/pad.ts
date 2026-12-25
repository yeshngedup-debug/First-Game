// The phone's page: a gamepad made of jade. The game itself runs on the computer.
import '@fontsource/marcellus/latin-400.css';
import '@fontsource/kaushan-script/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '../ui/base.css';
import './pad.css';
import { artsOf } from '../data/arts';
import { SCHOOLS } from '../data/weapons';
import type { Arm } from '../entities/parts';
import { icon } from '../ui/icons';
import { bagua, brush } from '../ui/ink';
import type { PadMsg, PadState } from './host';
import { Touch } from './touch';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const root = $('#pad');
root.innerHTML = `
  <div class="surface"></div>
  <div class="tip move">Move</div><div class="tip look">Swipe to look around</div>
  <div class="stick">${bagua('', 84, 0.7)}<i></i></div>
  <div class="pads"></div>
  <div class="chips"><button class="chip c-alarm off"></button><button class="chip c-call off"></button></div>
  <button class="use off"></button>
  <button class="c-menu" aria-label="Open the scroll">${brush('dao')}</button>
  <div class="menu off">
    <nav class="tabs"></nav>
    <div class="list"></div>
    <div class="track"><p>Slide to move the pointer.<br />Tap to choose.</p><div class="strip"><span>Scroll</span></div></div>
    <div class="feet"><button class="big c-back">Back</button><button class="big red c-ok">Choose</button></div>
  </div>
  <div class="rest off"><button class="breathe">${bagua('', 88, 0.55)}<span>Tap as the ring closes</span></button><button class="big c-rise">Rise</button></div>
  <form class="type off"><label>Name<input autocomplete="off" enterkeyhint="done" /></label><button class="big red">Done</button></form>
  <div class="cover">${brush('dao', 'way')}<div><h1 class="lettered">Ninefold Sky</h1><p></p><form class="code off"><input maxlength="6" autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Code" /><button class="big red">Join</button></form><button class="big red c-go off"></button><button class="hand off"></button></div></div>`;

const store = (k: string, v?: string) => {
  try {
    if (v !== undefined) localStorage.setItem(k, v);
    return localStorage.getItem(k);
  } catch {
    return v ?? null;
  }
};
/** Tells this phone apart from any other, so only it can take its place back. */
const id = store('ninefold-pad') ?? store('ninefold-pad', Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join(''))!;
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
const hand = $('.hand');
function draw() {
  let say = '';
  let act = '';
  if (!code) say = 'The game is played on a computer, and this phone becomes its controller. On the computer, choose “Use a phone as the controller” and scan the code, or type its last six letters here.';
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
  hand.classList.toggle('off', act !== 'Start');
}
let left = store('ninefold-hand') === 'left';
function side() {
  hand.textContent = left ? 'Left-handed: the stick is on the right' : 'Right-handed: the stick is on the left';
  touch.mirror = left;
  root.classList.toggle('mirror', left);
  layout();
}
hand.onclick = () => {
  left = !left;
  store('ninefold-hand', left ? 'left' : 'right');
  side();
};
go.onclick = () => {
  if (refused) {
    refused = '';
    join();
  } else {
    ready = true;
    // Phones that allow it: full screen, held sideways, and awake.
    void document.documentElement
      .requestFullscreen?.()
      .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
      .catch(() => {});
    awake();
  }
  draw();
};
const awake = () => void (navigator as { wakeLock?: { request(k: 'screen'): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {});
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
  } else if (m.t === 'state') show(m.s);
  draw();
}
document.addEventListener('visibilitychange', () => {
  touch.reset();
  send({ t: 'seen', on: !document.hidden });
  if (document.hidden) return;
  if (ready) awake();
  if (!refused) join();
});

// Sticks ------------------------------------------------------------------------------
const touch = new Touch($('.surface'));
const stick = $('.stick');
touch.onStick = (on, x, y, dx, dy) => {
  stick.classList.toggle('on', on);
  stick.style.cssText = on ? `left:${x}px;top:${y}px;right:auto;bottom:auto` : '';
  stick.querySelector<HTMLElement>('i')!.style.transform = on ? `translate(${dx}px,${dy}px)` : '';
  if (on) $('.tip.move').classList.add('off');
};
let moving = false;
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
function tick() {
  requestAnimationFrame(tick);
  const { mx, my, lookX, lookY } = touch;
  if (mode === 'play' && ready) {
    const any = !!(mx || my || lookX || lookY);
    // One last message at rest, so the hero stops at once.
    if (any || moving) send({ t: 'm', x: r4(mx), y: r4(my), lx: r4(lookX), ly: r4(lookY) });
    moving = any;
    if (lookX) $('.tip.look').classList.add('off');
  } else moving = false;
  touch.endFrame();
}
requestAnimationFrame(tick);

// Buttons -----------------------------------------------------------------------------
type Pad = Extract<PadMsg, { t: 'b' }>['b'];
/** Name, picture, caption, then where on the fan round the sword button: angle in degrees, distance and size in hundredths of the short side. */
const PADS: [Pad, string, string, number, number, number][] = [
  ['attack', 'sword', 'Strike', 0, 0, 27], ['dodge', 'dodge', 'Dodge', 182, 25, 17], ['s0', 'crescent', '', 137, 26, 17], ['jump', 'jump', 'Jump', 92, 25, 17],
  ['guard', 'shield', 'Guard', 177, 43, 14.5], ['heal', 'pill', 'Heal', 165, 59, 13.5], ['s1', 'rain', '', 152, 44, 15.5], ['s2', 'array', '', 128, 45, 15.5], ['s3', 'palm', '', 105, 44, 15.5], ['fly', 'fly', 'Ride', 82, 43, 15.5],
];
/** Ten arts do not fit under one thumb: four buttons show them page by page. */
const SLOTS = ['s0', 's1', 's2', 's3'];
const SHORT: Record<string, string> = { crescent: 'Crescent', rain: 'Rain', lotus: 'Lotus', array: 'Array', palm: 'Palm', thunder: 'Thunder', sever: 'Sever', dharma: 'Dharma', domain: 'Domain', heaven: 'Heaven',
  moonsplit: 'Cleaver', whirl: 'Whirl', shroud: 'Shroud', nightfall: 'Leap', ghosts: 'Ghosts', eclipse: 'Eclipse', fang: 'Fang', rising: 'Rising', hundred: 'Hundred', banner: 'Banner', charge: 'Charge', azure: 'Dragon',
  clap: 'Clap', steps: 'Steps', bell: 'Bell', stomp: 'Stomp', fists: 'Fists', descent: 'Tiger', swallows: 'Swallows', plumstep: 'Plum Step', petals: 'Petals', cuts: 'Cuts', cross: 'Cross', shadows: 'Shadows',
  feathers: 'Feathers', ring: 'Embers', tornado: 'Tornado', skyfire: 'Sky fire', nirvana: 'Nirvana', phoenix: 'Phoenix', moonrings: 'Moon', chains: 'Chains', melody: 'Melody', echo: 'Echo', moonfall: 'Moonfall', river: 'River',
  pierce: 'Star', retreat: 'Retreat', snare: 'Snare', starrain: 'Star rain', hunter: 'Falcon', suns: 'Suns' };
let arm: Arm = 'sword';
let page = 0;
const artOf = (b: string) => (SLOTS.includes(b) ? page * 4 + SLOTS.indexOf(b) : -1);
const pads = new Map<string, HTMLElement>();
const lifts: (() => void)[] = [];
const known: Record<string, number> = JSON.parse(store('ninefold-known') ?? '{}');
function make(b: Pad, ic: string, label: string) {
  const e = document.createElement('button');
  e.className = `pad p-${b}`;
  e.innerHTML = `<span class="disc">${icon(ic)}</span><i class="cd"></i><em></em><small>${label}</small>`;
  e.setAttribute('aria-label', label);
  e.dataset.word = e.dataset.own = label;
  e.classList.toggle('known', (known[b] ?? 0) > 5);
  let last: { x: number; y: number } | null = null;
  // What was pressed is what is let go of, whatever page is showing by then.
  let sent: Pad = b;
  e.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    e.setPointerCapture(ev.pointerId);
    e.classList.add('down');
    last = { x: ev.clientX, y: ev.clientY };
    const art = artOf(b);
    sent = art < 0 ? b : (`s${art}` as Pad);
    send({ t: 'b', b: sent, d: 1 });
    buzz(8);
    // Captions go once a button is familiar.
    known[b] = (known[b] ?? 0) + 1;
    if (known[b] === 6) {
      e.classList.add('known');
      store('ninefold-known', JSON.stringify(known));
    }
  });
  // Sliding off the sword or jump button turns the view, so the thumb never has to leave it.
  e.addEventListener('pointermove', (ev) => {
    if (!last || (b !== 'attack' && b !== 'jump')) return;
    touch.slide(ev.clientX - last.x, ev.clientY - last.y);
    last = { x: ev.clientX, y: ev.clientY };
  });
  const lift = () => {
    if (!last) return;
    last = null;
    e.classList.remove('down');
    send({ t: 'b', b: sent, d: 0 });
  };
  e.addEventListener('pointerup', lift);
  e.addEventListener('pointercancel', lift);
  lifts.push(lift);
  pads.set(b, e);
  return e;
}
for (const [b, ic, label] of PADS) $('.pads').append(make(b, ic, label));
$('.pads').append(make('sit', 'sit', 'Meditate'));
const turn = document.createElement('button');
turn.className = 'pad p-turn off';
turn.setAttribute('aria-label', 'More arts');
turn.innerHTML = '<span class="disc"><i></i><i></i><i></i></span>';
turn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  buzz(8);
  page = (page + 1) % pages;
  leaf();
});
$('.pads').append(turn);
let pages = 1;
let state: PadState['b'] = {};
/** Dresses the four buttons for the page that is open. */
function leaf() {
  if (page >= pages) page = 0;
  turn.classList.toggle('off', pages < 2);
  [...turn.querySelectorAll('i')].forEach((q, i) => {
    q.classList.toggle('on', i === page);
    q.classList.toggle('off', i >= pages);
  });
  for (const b of SLOTS) {
    const e = pads.get(b)!;
    const k = artsOf(arm)[artOf(b)];
    e.classList.toggle('off', !k);
    if (!k || e.dataset.art === k.id) continue;
    e.dataset.art = k.id;
    e.querySelector('.disc')!.innerHTML = icon(k.icon);
    e.querySelector('small')!.textContent = SHORT[k.id];
    e.setAttribute('aria-label', k.name);
    e.classList.remove('known');
  }
  dress();
}
function dress() {
  for (const [b, e] of pads) {
    const art = artOf(b);
    const s = state[art < 0 ? b : `s${art}`];
    if (!s || (art >= 0 && !artsOf(arm)[art])) continue;
    const [cls, cd, n, word] = s;
    for (const c of ['off', 'dry', 'lit', 'climb', 'shut']) e.classList.toggle(c, cls.split(' ').includes(c));
    e.style.setProperty('--k', String(cd));
    e.querySelector('em')!.textContent = n;
    if (word && e.dataset.word !== word) {
      e.dataset.word = word;
      e.querySelector('small')!.textContent = word;
      e.setAttribute('aria-label', word);
      // A button that does another thing now says so, however well it is known.
      e.classList.toggle('known', word === e.dataset.own && (known[b] ?? 0) > 5);
    }
  }
}
/** The fan opens towards the middle of the phone, from whichever side the sword hand is. */
function layout() {
  for (const [b, , , deg, far, size] of PADS) {
    const a = (deg * Math.PI) / 180;
    const x = 18.5 - Math.cos(a) * far - size / 2;
    const y = 18.5 + Math.sin(a) * far - size / 2;
    pads.get(b)!.style.cssText = `width:${size}vmin;height:${size}vmin;bottom:calc(var(--sb) + ${y.toFixed(2)}vmin);${left ? 'left:calc(var(--sl)' : 'right:calc(var(--sr)'} + ${x.toFixed(2)}vmin)`;
  }
}
side();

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

// Menus: the choices themselves, or a trackpad for the pointer on the computer -------------------------
const track = $('.track');
let held: { id: number; x: number; y: number; far: number; t: number; strip: boolean } | null = null;
track.addEventListener('pointerdown', (e) => {
  if (held) return;
  track.setPointerCapture(e.pointerId);
  held = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, t: e.timeStamp, strip: !!(e.target as HTMLElement).closest('.strip') };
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
  touch.reset();
  lifts.forEach((f) => f());
  held = null;
  root.dataset.mode = m;
  $('.menu').classList.toggle('off', m !== 'menu');
  $('.rest').classList.toggle('off', m !== 'sit');
  if (m !== 'menu') $('.type').classList.add('off');
}
/** A tap, worked out from the touch itself: after a quick swipe phones swallow the next click. */
function onTap(e: HTMLButtonElement, f: () => void) {
  let at: PointerEvent | null = null;
  e.addEventListener('pointerdown', (ev) => (at = ev));
  e.addEventListener('pointercancel', () => (at = null));
  e.addEventListener('pointerup', (ev) => {
    const near = at?.pointerId === ev.pointerId && Math.hypot(ev.clientX - at.clientX, ev.clientY - at.clientY) < 14;
    at = null;
    if (!near || e.disabled) return;
    buzz(8);
    f();
  });
  // Enter on a keyboard, and screen readers.
  e.addEventListener('click', (ev) => ev.detail === 0 && f());
}
const seen = new Map<HTMLElement, string>();
const fresh = (e: HTMLElement, v: unknown) => {
  const key = JSON.stringify(v);
  if (seen.get(e) === key) return false;
  seen.set(e, key);
  return true;
};
function chip(e: HTMLElement, v: [string, string] | null) {
  if (!fresh(e, v)) return;
  e.classList.toggle('off', !v);
  if (!v) return;
  e.innerHTML = `${icon(v[0])}<span></span>`;
  e.querySelector('span')!.textContent = v[1];
}
function show(s: PadState) {
  set(s.m);
  state = s.b;
  // As many pages as there are arts open, and the one to come.
  if (s.arm && s.arm !== arm) {
    arm = s.arm;
    pads.get('attack')!.querySelector('.disc')!.innerHTML = icon(SCHOOLS[arm].icon);
  }
  const open = artsOf(arm).filter((_, i) => s.b[`s${i}`] && !s.b[`s${i}`][0].includes('shut')).length;
  const want = Math.max(1, Math.ceil(open / 4));
  if (want !== pages) pages = want;
  leaf();
  chip($('#pad > .use'), s.use);
  chip($('.c-call'), s.call);
  chip($('.c-alarm'), s.alarm ? ['skull', s.alarm] : null);
  const list = $('.list');
  if (fresh(list, s.list)) {
    list.replaceChildren(
      ...(s.list ?? []).map(([v, hint, cls], i) => {
        const e = document.createElement('button');
        e.className = `choice ${cls}`;
        e.innerHTML = `<span></span>${hint ? '<em></em>' : ''}`;
        e.querySelector('span')!.textContent = v;
        if (hint) e.querySelector('em')!.textContent = hint;
        e.disabled = cls.includes('shut');
        onTap(e, () => send({ t: 'pick', i, v }));
        return e;
      }),
    );
    list.scrollTop = 0;
  }
  list.classList.toggle('off', !s.list);
  track.classList.toggle('off', !!s.list);
  $('.c-ok').classList.toggle('off', !!s.list);
  const tabs = $('.tabs');
  if (fresh(tabs, s.tabs))
    tabs.replaceChildren(
      ...(s.tabs ?? []).map(([v, on], i) => {
        const e = document.createElement('button');
        e.className = on ? 'sel' : '';
        e.textContent = v;
        onTap(e, () => send({ t: 'tab', i }));
        return e;
      }),
    );
  tabs.classList.toggle('off', !s.tabs);
}

for (const t of ['contextmenu', 'gesturestart']) document.addEventListener(t, (e) => e.preventDefault());
join();
draw();
