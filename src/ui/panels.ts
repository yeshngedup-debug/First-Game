import { bus } from '../core/state';
import { fmt } from '../core/math';
import { AFF_BOND, AFF_COMPANION, BUILDINGS, ITEMS, JOBS, MAX_BUILDING, PARTNERS, REALMS, RECIPES, SECT_NAMES, SKILLS, STAGES, type Cost } from '../data/content';
import { TOUCH, type Game } from '../game';
import { ZONES, HALF, SHRINES, SIZE } from '../world/layout';
import { FOUND_COST } from '../systems/sect';
import { icon } from './icons';
import { clock, el, type UI } from './ui';

export type Tab = 'dao' | 'bag' | 'sect' | 'bonds' | 'map' | 'opts' | 'found';
const TABS: [Tab, string, string][] = [['dao', 'dao', 'Path'], ['bag', 'bag', 'Bag'], ['sect', 'hall', 'Sect'], ['bonds', 'bond', 'Bonds'], ['map', 'map', 'Map'], ['opts', 'gear', 'Settings']];

export class Panels {
  root = el('div', 'sheet off');
  toasts = el('div', 'toasts');
  private tab: Tab = 'dao';
  private body = el('div', 'body');
  private nav = el('nav');
  private head = el('h2');
  private live = 0;
  private page = 'halls';
  private wipeArmed = false;
  constructor(private g: Game, private ui: UI) {
    const top = el('header');
    const x = el<HTMLButtonElement>('button', 'x', icon('close'));
    x.setAttribute('aria-label', 'Close');
    x.onclick = () => this.close();
    top.append(this.head, x);
    for (const [id, ic, label] of TABS) {
      const b = el<HTMLButtonElement>('button', `t-${id}`, `${icon(ic)}<span>${label}</span>`);
      b.onclick = () => this.open(id);
      this.nav.append(b);
    }
    this.root.append(top, this.body, this.nav, this.toasts);
    this.body.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
      if (b && !(b as HTMLButtonElement).disabled) this.act(b.dataset.a!, b.dataset.v ?? '', Number(b.dataset.n ?? 0));
    });
    bus.on('sect', () => this.isOpen && this.draw());
  }
  get isOpen() {
    return !this.root.classList.contains('off');
  }
  open(t: Tab) {
    const { g } = this;
    if (!g.started || this.ui.talking || !g.player.alive) return;
    if (this.tab !== t) this.body.scrollTop = 0;
    this.tab = t;
    this.wipeArmed = false;
    g.audio.play('ui');
    g.input.reset();
    g.input.enabled = false;
    this.root.classList.remove('off');
    this.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.classList.contains(`t-${t === 'found' ? 'sect' : t}`)));
    this.draw();
  }
  close() {
    if (!this.isOpen) return;
    this.root.classList.add('off');
    this.g.input.enabled = true;
    this.g.state.save();
  }
  toggle() {
    if (this.isOpen) this.close();
    else this.open(this.tab === 'found' ? 'dao' : this.tab);
  }
  update(dt: number) {
    if (!this.isOpen) return;
    this.live -= dt;
    if (this.live > 0) return;
    this.live = 1;
    const c = this.body.querySelector('[data-live=inv]');
    if (c) c.textContent = clock(this.g.invasion.eta);
  }

  private cost(c: Cost) {
    return `<span class="cost">${Object.entries(c).map(([id, n]) => `<span class="${this.g.state.count(id) >= n ? '' : 'short'}" title="${ITEMS[id].name}"><i style="color:${ITEMS[id].color}">${icon(ITEMS[id].icon)}</i>${fmt(this.g.state.count(id))}/${fmt(n)}</span>`).join('')}</span>`;
  }
  private draw() {
    const keep = this.body.scrollTop;
    const titles: Record<Tab, string> = { dao: 'Cultivation', bag: 'Bag', sect: this.g.state.s.sect.founded ? this.g.state.s.sect.name : 'Your sect', bonds: 'Bonds', map: 'Map', opts: 'Settings', found: 'Found your sect' };
    this.head.textContent = titles[this.tab];
    this.body.className = `body b-${this.tab}`;
    this.body.innerHTML = this[this.tab]();
    if (this.tab === 'map') this.paint();
    if (this.tab === 'opts') this.wire();
    this.body.scrollTop = keep;
  }

  // Pages ----------------------------------------------------------------------
  private dao() {
    const { g } = this;
    const st = g.state;
    const s = st.s;
    const R = REALMS[s.realm];
    const why = g.tribulation.blocked();
    const next = REALMS[s.realm + 1];
    const pct = Math.min(100, (s.qi / st.need) * 100);
    return `<section class="core" style="--c:${R.color}"><div class="orb"><b>${Math.floor(pct)}%</b></div><div><h3>${R.name}</h3>
        <div class="steps">${STAGES.map((n, i) => `<span class="${i < s.stage ? 'past' : i === s.stage ? 'now' : ''}">${n}</span>`).join('')}</div>
        <div class="bar qi"><i style="transform:scaleX(${pct / 100})"></i></div><small>${fmt(s.qi)} of ${fmt(st.need)} qi</small></div></section>
      ${next ? `<section class="next"><h4>Next: ${next.name}</h4><p>${next.unlock}</p><div class="row"><span class="need ${st.count(R.pill!) ? 'ok' : ''}">${icon('pill')}${ITEMS[R.pill!].name}${st.count(R.pill!) ? '' : ' needed'}</span>
        <button class="act hot" data-a="break" ${why ? 'disabled' : ''}>${icon('bolt')}Break through</button></div>${why ? `<small>${why}.</small>` : `<small>${next.bolts} bolts will fall. Keep moving.</small>`}</section>` : ''}
      <section class="stats"><span>Attack<b>${fmt(st.atk)}</b></span><span>Health<b>${fmt(st.maxHp)}</b></span><span>Critical<b>${Math.round(st.crit * 100)}%</b></span><span>Spirit<b>${st.maxSpirit}</b></span><span>Sword rank<b>${s.sword}</b></span><span>Flight<b>${s.realm ? `${g.player.flySpeed} m/s` : 'Locked'}</b></span></section>
      <h4>Sword arts</h4>${SKILLS.map((k) => {
        const open = st.level >= k.level;
        return `<div class="item ${open ? '' : 'shut'}"><span class="pic">${icon(open ? k.icon : 'lock')}</span><div><b>${k.name}</b><p>${k.desc}</p><small>${open ? `${k.cost} spirit, ${k.cd} s` : `Opens at ${REALMS[Math.floor(k.level / 4)].name}, ${STAGES[k.level % 4]}`}</small></div></div>`;
      }).join('')}`;
  }

  private bag() {
    const st = this.g.state;
    const ids = Object.keys(ITEMS).filter((i) => st.count(i) > 0);
    const tile = (i: string) => {
      const it = ITEMS[i];
      const use = i === 'healPill' || i === 'qiPill';
      return `<div class="item"><span class="pic" style="color:${it.color}">${icon(it.icon)}<em>${fmt(st.count(i))}</em></span><div><b>${it.name}</b><p>${it.desc}</p></div>${use ? `<button class="act" data-a="use" data-v="${i}">Take</button>` : ''}</div>`;
    };
    return ids.length ? ids.sort((a, b) => Number(!!ITEMS[b].pill) - Number(!!ITEMS[a].pill)).map(tile).join('') : '<p class="empty">Nothing yet. Beasts, herbs and chests will fix that.</p>';
  }

  private found() {
    return `<p>Cloudrest Terrace has been empty for a hundred years. Its heart crystal still hums. Put a name to it.</p>
      <div class="names">${SECT_NAMES.map((n, i) => `<button data-a="name" data-v="${n}" class="${i ? '' : 'sel'}">${n}</button>`).join('')}</div>
      <label class="own">Or your own<input maxlength="26" value="${SECT_NAMES[0]}" aria-label="Sect name" /></label>
      <div class="row">${this.cost(FOUND_COST)}<button class="act hot" data-a="found" ${this.g.state.has(FOUND_COST) ? '' : 'disabled'}>Found the sect</button></div>
      ${this.g.state.has(FOUND_COST) ? '' : '<p class="empty">Hunt beasts and open chests for spirit stones.</p>'}
      <p class="warn">Once the heart wakes, demons will notice. The first invasion comes a few minutes later.</p>`;
  }

  private sect() {
    const { g } = this;
    const st = g.state;
    const s = st.s.sect;
    if (!s.founded) return `<p class="empty">You have no sect. Climb to Cloudrest Terrace, north-west of Jade Hollow, with 60 spirit stones and touch the heart crystal.</p><div class="row">${this.cost(FOUND_COST)}</div>`;
    const inv = g.invasion;
    const pages: [string, string][] = [['halls', 'Halls'], ['pills', 'Pills'], ['forge', 'Forge'], ['people', 'Disciples']];
    let h = `<section class="threat ${inv.state}"><span>${icon('skull')}</span><div><b>${inv.state === 'calm' ? 'Next demon invasion' : inv.state === 'warn' ? 'Demons are close' : 'Under attack'}</b><small>${st.s.invasions} repelled, renown ${s.renown}</small></div>${inv.state === 'calm' ? `<em data-live="inv">${clock(inv.eta)}</em><button class="act" data-a="beacon">Call them now</button>` : ''}</section>
      <div class="sub">${pages.map(([id, n]) => `<button data-a="page" data-v="${id}" class="${this.page === id ? 'sel' : ''}">${n}</button>`).join('')}</div>`;
    if (this.page === 'halls')
      h += BUILDINGS.map((b) => {
        const lv = s.lv[b.id] ?? 0;
        const bad = s.broken[b.id];
        const why = g.sect.blocked(b.id);
        const cost = st.buildCost(b.id);
        return `<div class="item tall ${bad ? 'bad' : ''}"><span class="pic">${icon(b.icon)}</span><div><b>${b.name}<u>${'●'.repeat(lv)}${'○'.repeat(MAX_BUILDING - lv)}</u></b><p>${b.desc}</p><small>${bad ? 'Broken. Gives nothing until repaired.' : lv ? b.effect(lv) : `First level: ${b.effect(1)}`}${lv && lv < MAX_BUILDING && !bad ? `<br>Next: ${b.effect(lv + 1)}` : ''}</small>
          ${why ? `<small class="why">${why}</small>` : `<div class="row">${this.cost(cost)}<button class="act" data-a="build" data-v="${b.id}" ${st.has(cost) ? '' : 'disabled'}>${bad ? 'Repair' : lv ? 'Raise' : 'Build'}</button></div>`}</div></div>`;
      }).join('');
    else if (this.page === 'pills') {
      const lv = st.lv('alchemy');
      h += lv ? '' : '<p class="empty">Build the Alchemy Hall to brew pills.</p>';
      h += RECIPES.map((r) => {
        const it = ITEMS[r.id];
        const ok = lv >= r.hall;
        return `<div class="item tall ${ok ? '' : 'shut'}"><span class="pic" style="color:${it.color}">${icon('pill')}<em>${st.count(r.id)}</em></span><div><b>${it.name}${r.make > 1 ? ` ×${r.make}` : ''}</b><p>${it.desc}</p><div class="row">${this.cost(r.cost)}<button class="act" data-a="brew" data-v="${r.id}" ${ok && st.has(r.cost) ? '' : 'disabled'}>${ok ? 'Brew' : `Hall ${r.hall}`}</button></div></div></div>`;
      }).join('');
    } else if (this.page === 'forge') {
      const cap = st.lv('forge') * 4;
      const c = g.sect.forgeCost();
      h += `<section class="blade">${icon('sword')}<h3>Rank ${st.s.sword}</h3><p>+${Math.round(st.s.sword * 9)}% attack</p></section>`;
      h += !cap ? '<p class="empty">Build the Sword Forge to reforge your blade.</p>' : st.s.sword >= cap ? '<p class="empty">This forge can do no more. Raise it to go further.</p>' : `<div class="row">${this.cost(c)}<button class="act hot" data-a="forge" ${st.has(c) ? '' : 'disabled'}>Reforge to rank ${st.s.sword + 1}</button></div>`;
    } else {
      const r = g.sect.rates();
      h += `<p>${s.disciples} of ${g.sect.cap} disciples. ${g.sect.idle ? `${g.sect.idle} idle.` : ''} ${g.sect.cap ? 'New ones arrive on their own.' : 'Build the Disciple Quarters to take people in.'}</p>`;
      h += JOBS.map((j) => `<div class="item job"><div><b>${j.name}</b><p>${j.desc}</p></div><span class="step"><button data-a="job" data-v="${j.id}" data-n="-1" aria-label="Fewer">${icon('minus')}</button><b>${s.jobs[j.id] ?? 0}</b><button data-a="job" data-v="${j.id}" data-n="1" aria-label="More" ${g.sect.idle > 0 ? '' : 'disabled'}>${icon('plus')}</button></span></div>`).join('');
      const line = Object.entries(r).filter(([, n]) => n > 0).map(([id, n]) => `<span>${id === 'qi' ? 'Qi' : ITEMS[id].name}<b>+${n < 10 ? n.toFixed(1) : fmt(n)}</b></span>`).join('');
      h += line ? `<h4>Each minute</h4><section class="stats">${line}</section>` : '';
    }
    return h;
  }

  private bonds() {
    const { g } = this;
    return PARTNERS.map((d) => {
      const p = g.partners.list.find((q) => q.def === d)!;
      const b = p.bond;
      const near = Math.hypot(d.x - g.player.pos.x, d.z - g.player.pos.z);
      if (!b.met) return `<div class="item shut"><span class="pic">${icon('bond')}</span><div><b>Someone unmet</b><p>${d.title}. ${ZONES.find((z) => Math.hypot(z.x - d.x, z.z - d.z) < z.r)?.name ?? (d.id === 'lin' ? 'Mirror Lake' : 'Jade Hollow')}, ${Math.round(near)} m away.</p></div></div>`;
      const step = b.bonded ? 'Dao partner. Their gift is yours for good.' : b.aff >= AFF_BOND ? 'Offer the twin jade pendants when you next speak.' : b.aff >= AFF_COMPANION ? `Will travel with you. A Dao bond needs ${AFF_BOND}.` : `Will travel with you at ${AFF_COMPANION} affinity.`;
      return `<div class="item tall" style="--c:${d.color}"><span class="pic face">${d.name[0]}</span><div><b>${d.name}<u>${p.follows ? 'Travelling with you' : ''}</u></b><p>${d.title}. ${d.bonus}</p><div class="aff"><i style="width:${b.aff}%"></i><u style="left:${AFF_COMPANION}%"></u><u style="left:${AFF_BOND}%"></u></div><small>Affinity ${Math.floor(b.aff)}. ${step}</small><small>Likes ${d.likes.map((i) => ITEMS[i].name).join(' and ')}.</small>${b.request === 1 ? `<small class="why">Asked for ${d.request.n} ${ITEMS[d.request.item].name}</small>` : ''}${p.follows ? `<div class="row"><button class="act" data-a="speak" data-v="${d.id}">Speak</button></div>` : ''}</div></div>`;
    }).join('') + '<p class="hint">Talk, bring gifts they like, answer their requests, and fight side by side.</p>';
  }

  private map() {
    const s = this.g.state.s;
    const at = (x: number, z: number) => `left:${((x + HALF) / SIZE) * 100}%;top:${((z + HALF) / SIZE) * 100}%`;
    const cur = this.g.quests.cur;
    return `<div class="chart"><canvas width="1100" height="1100"></canvas>
      ${SHRINES.map((q) => `<button class="ws ${s.shrines.includes(q.id) ? 'lit' : ''}" style="${at(q.x, q.z)}" data-a="go" data-v="${q.id}" aria-label="${q.name}">${icon('shrine')}<span class="zn ${q.id === 'isle' || q.id === 'karst' ? 'up' : q.id === 'lake' ? 'left' : ''}">${q.name}</span></button>`).join('')}</div>
      <p class="hint">Tap a lit waystone to travel to it. Walk near a dark one to wake it.</p>${cur ? `<section class="next"><h4>${cur.title}</h4><p>${cur.text}</p></section>` : ''}`;
  }
  private paint() {
    const { g } = this;
    const cv = this.body.querySelector('canvas')!;
    const c = cv.getContext('2d')!;
    const W = cv.width;
    c.drawImage(this.ui.map.art, 0, 0, W, W);
    const at = (x: number, z: number): [number, number] => [((x + HALF) / SIZE) * W, ((z + HALF) / SIZE) * W];
    this.ui.map.marks(c, at, 2.6, true);
    const m = g.quests.mark;
    if (m) {
      const [x, y] = at(m.x, m.z);
      c.beginPath();
      c.arc(x, y, 15, 0, 7);
      c.lineWidth = 6;
      c.strokeStyle = '#3a2a10';
      c.stroke();
      c.lineWidth = 3.5;
      c.strokeStyle = '#ffd36a';
      c.stroke();
    }
    this.ui.map.arrow(c, ...at(g.player.pos.x, g.player.pos.z), g.player.yaw, 21);
  }

  private opts() {
    const o = this.g.state.s.opts;
    const q: [number, string][] = [[-1, 'Auto'], [0, 'Low'], [1, 'Medium'], [2, 'High']];
    return `<h4>Graphics</h4><div class="sub">${q.map(([n, l]) => `<button data-a="quality" data-n="${n}" class="${o.quality === n ? 'sel' : ''}">${l}</button>`).join('')}</div><small>Now ${['low', 'medium', 'high'][this.g.quality]}, ${Math.round(this.g.fps)} frames a second.</small>
      <label class="slide">Music<input type="range" min="0" max="1" step="0.05" value="${o.music}" data-o="music" /></label>
      <label class="slide">Sound<input type="range" min="0" max="1" step="0.05" value="${o.sound}" data-o="sound" /></label>
      <label class="slide">Camera speed<input type="range" min="0.4" max="2" step="0.1" value="${o.sens}" data-o="sens" /></label>
      ${document.fullscreenEnabled ? '<button class="act wide" data-a="full">Full screen</button>' : ''}
      ${TOUCH && !this.g.phone.on ? '' : `<h4>Phone controller</h4><p class="hint">Play on this screen with one phone as the gamepad. Both must be on the same Wi-Fi.</p><button class="act wide" data-a="phone">${this.g.phone.on ? 'Stop using the phone' : 'Use your phone as the controller'}</button>`}
      <h4>Controls</h4><p class="hint">Left thumb moves, right thumb turns the view. Hold the sword to keep striking. Dodge just before a blow lands to slow time. Jump twice, then hold jump to glide. While flying, look up to climb and down to dive.</p>
      <p class="hint">Keyboard: WASD, mouse or arrows, J strike, Shift dodge, Space jump, F fly, C sit, E interact, H heal, 1 to 4 arts, Tab menu.</p>
      <h4>Journey</h4><p class="hint">Saved on this device as you play.</p><button class="act wide danger" data-a="wipe">${this.wipeArmed ? 'Tap again to erase everything' : 'Erase and start over'}</button>`;
  }
  private wire() {
    const { g } = this;
    this.body.querySelectorAll<HTMLInputElement>('[data-o]').forEach((i) => {
      i.oninput = () => {
        g.state.s.opts[i.dataset.o as 'music' | 'sound' | 'sens'] = Number(i.value);
        g.applyOpts();
      };
    });
  }

  private act(a: string, v: string, n: number) {
    const { g } = this;
    if (a !== 'build' && a !== 'found' && a !== 'go') g.audio.play('ui');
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
    if (a === 'use') g.take(v);
    if (a === 'name') {
      this.body.querySelectorAll('.names button').forEach((b) => b.classList.toggle('sel', (b as HTMLElement).dataset.v === v));
      this.body.querySelector('input')!.value = v;
      return;
    }
    if (a === 'found') {
      const name = this.body.querySelector('input')!.value.trim() || SECT_NAMES[0];
      if (g.sect.found(name)) this.close();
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
      g.invasion.warn(20);
      g.rushHome();
      return;
    }
    if (a === 'go') {
      const s = SHRINES.find((q) => q.id === v)!;
      if (!g.state.s.shrines.includes(v)) bus.emit('toast', `The ${s.name} waystone is still asleep`, 'warn');
      else if (g.travel(v)) this.close();
      return;
    }
    if (a === 'quality') {
      g.state.s.opts.quality = n;
      g.applyOpts();
    }
    if (a === 'full') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => bus.emit('toast', 'Click that one on the computer itself', 'warn'));
    if (a === 'phone') g.phone.on ? g.phone.stop() : g.phone.open();
    if (a === 'wipe') {
      if (this.wipeArmed) {
        g.state.wipe();
        location.reload();
        return;
      }
      this.wipeArmed = true;
    }
    this.draw();
  }
}
