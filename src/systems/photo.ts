import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import { bus } from '../core/state';
import type { Act, Mode } from '../entities/humanoid';
import type { Game } from '../game';
import { icon } from '../ui/icons';
import { el } from '../ui/ui';

/** How far from the hero the eye may wander, in metres, and how fast it goes. */
const LEASH = 45, PACE = 3.6;
/** Pictures are made at least this wide, whatever the screen shows. */
const WIDE = 2560;
/** What the hero can be asked to do: how they stand, and a movement held at its best moment, or going round if it has none. */
const POSES: [name: string, mode: Mode | null, act?: Act['name'], at?: number][] = [
  ['As I am', null], ['Standing', 'ground'], ['Meditating', 'sit'], ['On guard', 'ground', 'guard', 0.4], ['Sword seal', 'ground', 'seal', 0.45], ['Bowing', 'ground', 'bow', 0.45], ['Waving', 'ground', 'wave'], ['Calling the sky', 'ground', 'raise', 0.6],
];
/** The shape of the picture: width against height. Nought is the whole screen. */
const SHAPES: [string, number][] = [['Screen', 0], ['Square', 1], ['Tall', 0.8], ['Wide', 2.35]];
const A = new THREE.Vector3();
const E = new THREE.Euler(0, 0, 0, 'YXZ');

/** Holds the world still, or steps out of it, while the eye goes for a walk and takes pictures. */
export class Photo {
  on = false;
  /** Nobody in the picture. */
  hide = false;
  /** What the hero does for it, in place of what they were doing. */
  pose: { mode: Mode; act: Act | null } | null = null;
  private root: HTMLElement | null = null;
  private at = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private roll = 0;
  private fov = 50;
  private soft = 0;
  private colour = 1;
  /** The hour that is shown, and the one it really is. */
  private hour = 0.4;
  private was = 0.4;
  private moved = false;
  private shape = 0;
  private stance = 0;
  private keys = new Set<string>();
  private drag: [number, number] | null = null;
  private count = 0;

  constructor(private g: Game) {
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  /** Why not just now. */
  private get why() {
    const { player, enemies, tribulation, realm, tower, wonders, ring } = this.g;
    if (player.calm < 3 || enemies.threat(player.pos, 14) || realm.duel || realm.blood.hot) return 'Not in the middle of a fight';
    if (tribulation.active || wonders.storm) return 'Heaven does not hold still for a picture';
    if (tower.on) return 'Nobody poses on the Court of Bells';
    if (ring.on) return 'Nobody poses between two bouts';
    return realm.on && !/ground|sit|swim|void/.test(player.mode) ? 'Come down first: the world goes on while you take pictures' : '';
  }
  open() {
    const { g } = this;
    if (this.on || !g.started || !g.player.alive || g.ui.layer()) return;
    const { why } = this;
    if (why) {
      bus.emit('toast', why, 'warn');
      g.audio.play('deny');
      // The rest menu had the keys until now.
      g.input.enabled = true;
      return;
    }
    const cam = g.cam.cam;
    this.on = true;
    this.at.copy(cam.position);
    E.setFromQuaternion(cam.quaternion);
    [this.pitch, this.yaw, this.roll, this.fov] = [E.x, E.y, 0, clamp(cam.fov, 14, 80)];
    [this.soft, this.colour, this.shape, this.stance, this.hide, this.pose, this.moved] = [0, 1, 0, 0, false, null, false];
    this.was = this.hour = g.sky.time;
    g.input.enabled = false;
    document.documentElement.classList.add('posing');
    this.draw();
    g.audio.play('page');
  }
  close() {
    if (!this.on) return;
    const { g } = this;
    this.on = this.hide = false;
    if (this.pose) g.player.human.draw(false);
    this.pose = null;
    this.keys.clear();
    this.root?.remove();
    this.root = null;
    if (!g.realm.on) g.sky.time = this.was;
    g.lens.grey = 0;
    document.documentElement.classList.remove('posing');
    g.cam.snap();
    g.input.enabled = true;
    g.audio.play('page');
  }
  private draw() {
    const { g } = this;
    const k = (a: Parameters<typeof g.keys.label>[0]) => g.keys.label(a);
    const range = (id: string, name: string, lo: number, hi: number, v: number) => `<label class="line"><span>${name}</span><input type="range" data-k="${id}" min="${lo}" max="${hi}" step="0.01" value="${v}" /></label>`;
    const pick = (id: string, all: readonly { 0: string }[], n: number) => `<div class="shots" data-g="${id}">${all.map((q, i) => `<button type="button" data-n="${i}" class="${i === n ? 'sel' : ''}">${q[0]}</button>`).join('')}</div>`;
    this.root = el('div', 'modal photo', `<div class="crop"></div><section class="silk">
      <h3>Take a picture</h3>
      <p>${k('north')}${k('west')}${k('south')}${k('east')} move, ${k('jump')} ${k('sit')} up and down. Drag to look, turn the wheel to zoom.</p>
      ${range('fov', 'Zoom', 0, 1, this.near)}${range('roll', 'Tilt', -0.6, 0.6, 0)}${range('hour', 'Hour', 0, 1, this.hour)}${range('soft', 'Soft distance', 0, 1, 0)}${range('colour', 'Colour', 0, 1, 1)}
      <h4>You</h4>${pick('stance', POSES, 0)}
      <label class="tick"><input type="checkbox" data-k="hide" /><span>Leave me out</span></label>
      <h4>Shape</h4>${pick('shape', SHAPES, 0)}
      <div class="row"><button type="button" class="act hot snap">${icon('check')}Take it ${k('photo')}</button><button type="button" class="act quiet end">Done</button></div>
      <small class="note" role="status"></small></section>`);
    const { root } = this;
    root.addEventListener('pointerdown', (e) => {
      if (e.target !== root && !(e.target as HTMLElement).classList.contains('crop')) return;
      this.drag = [e.clientX, e.clientY];
      root.setPointerCapture(e.pointerId);
      (document.activeElement as HTMLElement | null)?.blur();
    });
    root.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const s = 0.0042 * (this.fov / 60) * g.opts.sens;
      this.yaw += (e.clientX - this.drag[0]) * s;
      this.pitch = clamp(this.pitch + (e.clientY - this.drag[1]) * s * (g.opts.invert ? -1 : 1), -1.45, 1.45);
      this.drag = [e.clientX, e.clientY];
    });
    for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, () => (this.drag = null));
    root.addEventListener('wheel', (e) => {
      this.near = clamp(this.near - Math.sign(e.deltaY) * 0.05);
      root.querySelector<HTMLInputElement>('[data-k=fov]')!.value = String(this.near);
      this.paint();
    }, { passive: true });
    root.querySelectorAll<HTMLInputElement>('input').forEach((i) => {
      i.oninput = () => this.set(i.dataset.k!, i.type === 'checkbox' ? Number(i.checked) : Number(i.value));
      // The keys belong to the eye again.
      i.onchange = () => i.blur();
    });
    root.querySelectorAll<HTMLElement>('.shots').forEach((box) => box.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      g.audio.play('ui');
      box.querySelectorAll('button').forEach((o) => o.classList.toggle('sel', o === b));
      this.set(box.dataset.g!, Number(b.dataset.n));
      b.blur();
    })));
    root.querySelector<HTMLElement>('.snap')!.onclick = (e) => {
      (e.currentTarget as HTMLElement).blur();
      this.take();
    };
    root.querySelector<HTMLElement>('.end')!.onclick = () => this.close();
    g.ui.root.append(root);
    this.paint();
    this.crop();
  }
  /** 0 to 1: from the widest view to the longest lens. */
  private get near() {
    return 1 - Math.sqrt((this.fov - 12) / 68);
  }
  private set near(v: number) {
    this.fov = 12 + 68 * (1 - v) ** 2;
  }
  /** Fills the sliders up to where they stand. */
  private paint() {
    this.root!.querySelectorAll<HTMLInputElement>('input[type=range]').forEach((i) => i.style.setProperty('--v', `${((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min))) * 100}%`));
  }
  private set(k: string, v: number) {
    if (k === 'fov') this.near = v;
    else if (k === 'roll') this.roll = Math.abs(v) < 0.02 ? 0 : v;
    else if (k === 'hour') [this.hour, this.moved] = [v % 1, true];
    else if (k === 'soft') this.soft = v;
    else if (k === 'colour') this.colour = v;
    else if (k === 'hide') this.hide = !!v;
    else if (k === 'shape') {
      this.shape = v;
      this.crop();
    } else if (k === 'stance') {
      this.stance = v;
      const [, mode, name, at] = POSES[v];
      this.pose = mode ? { mode, act: name ? { name, t: 0, loop: at === undefined } : null } : null;
      // Nobody stands on guard with an empty hand.
      this.g.player.human.draw(name === 'guard');
    }
    this.paint();
  }
  /** What will be cut away is dimmed. */
  private crop() {
    const c = this.root!.querySelector<HTMLElement>('.crop')!, want = SHAPES[this.shape][1];
    c.style.display = want ? '' : 'none';
    if (!want) return;
    const full = innerWidth / innerHeight;
    c.style.width = `${want < full ? (want / full) * 100 : 100}%`;
    c.style.height = `${want < full ? 100 : (full / want) * 100}%`;
  }
  private key(e: KeyboardEvent) {
    if (!this.on || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.repeat) return;
    if (e.code === 'Enter' || this.g.keys.acts(e.code).includes('photo')) this.take();
    else this.keys.add(e.code);
  }
  private want(a: Parameters<Game['keys']['acts']>[0]) {
    for (const code of this.keys) if ((this.g.keys.acts(code) as string[]).includes(a)) return 1;
    return 0;
  }
  /** Moves the eye, and holds the hero in the pose that was asked for. */
  update(raw: number) {
    const { g } = this;
    const p = g.player;
    // The shared world does not wait: whoever is struck has other things to do.
    if (!p.alive || p.calm < 0.5) return this.close();
    const cam = g.cam.cam;
    const [x, z, y] = [this.want('east') - this.want('west'), this.want('north') - this.want('south'), this.want('jump') - this.want('sit')];
    const v = PACE * (this.want('dodge') ? 3 : 1) * raw * clamp(this.fov / 50, 0.35, 1);
    const [c, n] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    this.at.x += (x * c - z * n) * v;
    this.at.z += (-x * n - z * c) * v;
    this.at.y += y * v * 0.8 + z * Math.sin(this.pitch) * v;
    A.copy(p.pos).setY(p.pos.y + 1);
    this.at.sub(A).clampLength(0, LEASH).add(A);
    this.at.y = Math.max(this.at.y, g.world.hf.at(this.at.x, this.at.z) + 0.25);
    // Either in the water or out of it, never half and half.
    const pool = g.world.waterAt(this.at.x, this.at.z, this.at.y);
    if (pool && Math.abs(this.at.y - pool.level) < 0.36) this.at.y = pool.level + (this.at.y < pool.level && p.sunk ? -0.42 : 0.36);
    cam.position.copy(this.at);
    cam.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll));
    cam.fov = damp(cam.fov, this.fov, 12, raw);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const { pose } = this;
    if (pose?.act) {
      const at = POSES[this.stance][3];
      pose.act.t = at === undefined ? (pose.act.t + raw / 2.2) % 1 : Math.min(at, pose.act.t + raw * 0.7);
    }
    // Alone, the world stands still, but robes and hair may settle.
    if (!g.realm.on) p.hold(raw);
  }
  /** After the page has had its say about the light and the lens. */
  tint() {
    const { g } = this;
    if (this.moved) g.sky.time = this.hour;
    g.lens.grey = 1 - this.colour;
    g.lens.focus.set(this.at.distanceTo(A.copy(g.player.pos).setY(g.player.pos.y + 1.2)), 9, this.soft);
  }
  take() {
    const { g } = this;
    if (!this.on) return;
    const want = SHAPES[this.shape][1];
    const page = document.createElement('canvas');
    g.shoot(WIDE, (c) => {
      const full = c.width / c.height, [w, h] = !want ? [c.width, c.height] : want < full ? [c.height * want, c.height] : [c.width, c.width / want];
      [page.width, page.height] = [Math.round(w), Math.round(h)];
      page.getContext('2d')!.drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 0, 0, page.width, page.height);
    });
    g.audio.play('snip');
    if (!g.state.s.deeds.includes('photo')) g.state.s.deeds.push('photo');
    this.root?.querySelector('.crop')?.insertAdjacentHTML('afterend', '<i class="flash"></i>');
    const flash = this.root?.querySelector('.flash');
    setTimeout(() => flash?.remove(), 500);
    const say = (t: string) => {
      const note = this.root?.querySelector('.note');
      if (note) note.textContent = t;
    };
    page.toBlob((b) => {
      if (!b) return say('That one did not come out. Try again');
      const d = new Date(), two = (v: number) => String(v).padStart(2, '0');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = `Ninefold Sky ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20_000);
      say(`${++this.count === 1 ? 'Saved' : `${this.count} saved`} in your downloads, ${page.width} by ${page.height}`);
    }, 'image/png');
  }
}
