import * as THREE from 'three';
import { Audio } from './core/audio';
import { Input } from './core/input';
import { clamp, damp } from './core/math';
import { bus, State } from './core/state';
import { Phone } from './pad/host';
import { Enemies } from './systems/enemies';
import { Invasion, Meditation, Tribulation } from './systems/events';
import { Partners } from './systems/partners';
import { CamRig, Player } from './systems/player';
import { Quests } from './systems/quests';
import { Loot, Nodes } from './systems/resources';
import { Sect } from './systems/sect';
import { Vfx } from './systems/vfx';
import { UI } from './ui/ui';
import { HEART, ISLES, SECT, SHRINES } from './world/layout';
import { World } from './world/world';

const TIERS = [
  { px: 1, shadow: 1024, grass: 2400, near: 42, far: 420, detail: 0.62, fine: 26 },
  { px: 1.5, shadow: 1024, grass: 5200, near: 60, far: 580, detail: 0.85, fine: 45 },
  { px: 2, shadow: 2048, grass: 9000, near: 80, far: 720, detail: 1, fine: 75 },
];
export const TOUCH = matchMedia('(pointer: coarse)').matches;

export class Game {
  state = new State();
  audio = new Audio();
  world = new World();
  scene = new THREE.Scene();
  input: Input;
  vfx!: Vfx;
  player!: Player;
  enemies!: Enemies;
  cam!: CamRig;
  loot!: Loot;
  nodes!: Nodes;
  sect!: Sect;
  partners!: Partners;
  meditation!: Meditation;
  tribulation!: Tribulation;
  invasion!: Invasion;
  quests!: Quests;
  ui!: UI;
  phone!: Phone;
  started = false;
  time = 0;
  slow = 0;
  hitstop = 0;
  shake = 0;
  healCd = 0;
  quality = 1;
  fps = 60;
  renderer: THREE.WebGLRenderer;
  private timers: { t: number; f: () => void }[] = [];
  private last = 0;
  private scale = 1;
  private frameMs = 16;
  private judge = 3;
  private autosave = 10;
  private shrineT = 0;
  private titleA = 0;
  private showFace = false;
  private useKey = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog(0, 1, 2);
    this.input = new Input(canvas);
  }

  get sky() {
    return this.world.sky;
  }

  async load(progress: (p: number, label: string) => void) {
    this.state.load();
    await this.world.load(progress);
    this.scene.add(this.world.group);
    this.vfx = new Vfx(this.world);
    this.scene.add(this.vfx.group);
    this.cam = new CamRig(this, new THREE.PerspectiveCamera(60, 1, 0.3, 6000));
    this.build();
    this.applyOpts();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.sky.time = this.state.s.day;
    this.cam.cam.position.set(SECT.x + 100, SECT.h + 40, SECT.z + 120);
    // Compile everything up front so the first fight does not hitch.
    progress(0.97, 'Waking the beasts');
    await new Promise((r) => setTimeout(r, 0));
    this.warm();
  }
  private build() {
    this.enemies = new Enemies(this);
    this.player = new Player(this);
    this.loot = new Loot(this);
    this.nodes = new Nodes(this);
    this.invasion = new Invasion(this);
    this.tribulation = new Tribulation(this);
    this.sect = new Sect(this);
    this.partners = new Partners(this);
    this.meditation = new Meditation(this);
    this.quests = new Quests(this);
    this.ui = new UI(this);
    this.phone = new Phone(this);
    this.state.s.shrines.forEach((i) => this.world.lightShrine(i));
    if (this.player.pos.y < 14) this.player.teleport(SHRINES[0].x + 2.6, SHRINES[0].z + 2.6);
    bus.on('kill', () => this.partners.kill());
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'KeyH' && this.started) this.heal();
      if (e.code === 'Escape') {
        if (this.ui.talking) this.ui.closeTalk();
        else this.ui.panels.close();
      }
    });
    const save = () => {
      if (!this.started) return;
      this.keep();
      this.state.save();
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        save();
        this.audio.suspend();
        this.input.reset();
      } else {
        this.last = 0;
        if (this.started) this.audio.start();
      }
    });
    addEventListener('pagehide', save);
  }
  private keep() {
    const p = this.player.pos;
    this.state.s.pos = [p.x, p.y, p.z];
    this.state.s.day = this.sky.time;
  }
  private warm() {
    this.world.update(0, this.cam.cam, 0, this.player.pos);
    const at = this.player.pos.clone();
    const made = ['wolf', 'boar', 'imp'].map((k) => this.enemies.spawn(k, 0, at.x, at.z));
    this.vfx.ring(at, '#fff', 1, 0.1);
    this.vfx.circle(at, 1, 0.1);
    this.renderer.compile(this.scene, this.cam.cam);
    for (const e of made) {
      e.dead = true;
      e.t = 9;
      e.st = 'dead';
    }
  }

  applyOpts() {
    const o = this.state.s.opts;
    this.audio.vMusic = o.music;
    this.audio.vSound = o.sound;
    this.audio.volumes();
    this.quality = o.quality >= 0 ? o.quality : Math.min(this.autoTier, TOUCH ? 1 : 2);
    const t = TIERS[this.quality];
    this.world.flora.setGrass(t.grass);
    this.world.flora.nearR = t.near;
    this.world.flora.farR = t.far;
    this.world.terrain.detail = t.detail;
    this.world.fineR = t.fine;
    this.world.flora.invalidate();
    const sh = this.sky.sun.shadow;
    if (sh.mapSize.x !== t.shadow) {
      sh.mapSize.set(t.shadow, t.shadow);
      sh.map?.dispose();
      sh.map = null;
    }
    this.resize();
  }
  private autoTier = 2;
  private resize() {
    if (!this.cam) return;
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[this.quality].px) * this.scale);
    this.renderer.setSize(w, h, false);
    this.cam.cam.aspect = w / h;
    this.cam.cam.updateProjectionMatrix();
  }
  /** Trade resolution, then detail, for a steady frame rate. */
  private pace(ms: number, dt: number) {
    this.frameMs = damp(this.frameMs, Math.min(ms, 120), 1.4, dt);
    this.fps = 1000 / this.frameMs;
    this.judge -= dt;
    if (this.judge > 0 || this.state.s.opts.quality >= 0) return;
    this.judge = 2;
    if (this.frameMs > 24) {
      if (this.scale > 0.7) this.scale = Math.max(0.65, this.scale - 0.12);
      else if (this.quality > 0) {
        this.autoTier = this.quality - 1;
        this.scale = 0.85;
        this.applyOpts();
        this.judge = 4;
        return;
      } else return;
      this.resize();
    } else if (this.frameMs < 17.4 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.resize();
    }
  }

  later(sec: number, f: () => void) {
    this.timers.push({ t: sec, f });
  }

  // Title -----------------------------------------------------------------------
  run() {
    requestAnimationFrame((t) => this.frame(t));
    this.ui.title((fresh, female) => {
      if (fresh) {
        if (this.state.hadSave) {
          // Reload into a clean world, then walk straight in.
          this.state.wipe();
          sessionStorage.setItem('ninefold-begin', female ? 'f' : 'm');
          location.reload();
          return;
        }
        this.state.s.female = female;
        this.player.setLook(female);
      }
      this.start(fresh);
    });
  }
  /** Skips the title after "New path" cleared an old save. */
  resumeNew(): boolean {
    const v = sessionStorage.getItem('ninefold-begin');
    if (!v) return false;
    sessionStorage.removeItem('ninefold-begin');
    this.state.s.female = v === 'f';
    this.player.setLook(v === 'f');
    requestAnimationFrame((t) => this.frame(t));
    addEventListener('pointerdown', () => this.audio.start(), { once: true });
    this.start(true);
    return true;
  }
  preview(female: boolean | null) {
    this.showFace = female !== null;
    if (female !== null) this.player.setLook(female);
  }
  start(fresh: boolean) {
    this.started = true;
    this.world.idle = false;
    this.showFace = false;
    this.ui.hud.classList.remove('off');
    this.cam.yaw = fresh ? 0.9 : this.player.yaw;
    if (fresh) this.player.yaw = 0.9;
    this.cam.snap();
    if (fresh) {
      this.state.s.hp = this.state.maxHp;
      bus.emit('banner', 'Jade Hollow', 'Where every path begins', 'gold');
      this.state.save();
    } else {
      const got = this.sect.offline();
      if (got) this.ui.welcome(got.min, got.got);
    }
  }

  // Actions -----------------------------------------------------------------------
  heal() {
    const st = this.state;
    if (this.healCd > 0 || !this.player.alive || !st.count('healPill') || st.hurtRatio() >= 1) return;
    st.pay({ healPill: 1 });
    st.s.hp = Math.min(st.maxHp, st.s.hp + st.maxHp * 0.45);
    this.healCd = 5;
    this.audio.play('breath');
    const p = this.player.pos;
    this.vfx.burst(p.clone().setY(p.y + 1), '#9ff0c0', { n: 26, speed: 2.4, up: 2.4, grav: -1, size: 0.3, life: 1 });
  }
  take(id: string) {
    if (id === 'healPill') return this.heal();
    if (id === 'qiPill') {
      if (this.state.atPeak) return bus.emit('toast', 'Your qi is already full. Break through first', 'warn');
      if (!this.state.pay({ qiPill: 1 })) return;
      this.state.gainQi(this.state.need * 0.25);
      this.audio.play('breath');
    }
  }
  private stuck() {
    if (this.tribulation.active) return 'Not during a tribulation';
    if (this.enemies.threat(this.player.pos, 14)) return 'Enemies are too close';
    return null;
  }
  travel(id: string) {
    const why = this.stuck();
    if (why) {
      bus.emit('toast', why, 'warn');
      this.audio.play('deny');
      return false;
    }
    const s = SHRINES.find((q) => q.id === id)!;
    this.player.sit(false);
    this.player.teleport(s.x + 2.6, s.z + 2.6, id === 'isle' ? ISLES[0].top + 6 : 0);
    this.audio.play('fly');
    return true;
  }
  /** Return to the heart crystal when the sect is threatened. */
  rushHome() {
    if (this.tribulation.active || this.sect.inside(this.player.pos)) return;
    const why = this.stuck();
    if (why) return bus.emit('toast', why, 'warn');
    this.player.sit(false);
    this.player.teleport(SECT.x + HEART[0] + 2, SECT.z + HEART[1] + 9);
    this.audio.play('fly');
  }

  /** The one thing worth doing right here. */
  context(): { icon: string; label: string; act: () => void } | null {
    const p = this.player.pos;
    const s = this.state.s;
    if (this.enemies.threat(p, 12)) return null;
    const heart = Math.hypot(p.x - SECT.x - HEART[0], p.z - SECT.z - HEART[1]) < 9 && Math.abs(p.y - SECT.h) < 5;
    if (heart && !s.sect.founded) return { icon: 'hall', label: 'Found your sect', act: () => this.ui.panels.open('found') };
    const n = this.nodes.near(p);
    if (n) return { icon: n.kind === 'chest' ? 'bag' : 'hand', label: this.nodes.label(n), act: () => this.nodes.gather(n) };
    const q = this.partners.near(p);
    if (q && this.invasion.state !== 'fight') return { icon: 'bond', label: `Speak with ${q.def.name}`, act: () => this.partners.talk(q) };
    if (heart && this.invasion.state === 'calm') return { icon: 'hall', label: 'Tend the sect', act: () => this.ui.panels.open('sect') };
    return null;
  }

  private shrines(dt: number) {
    this.shrineT -= dt;
    if (this.shrineT > 0) return;
    this.shrineT = 0.4;
    const p = this.player.pos;
    for (const q of SHRINES) {
      if (this.state.s.shrines.includes(q.id) || Math.hypot(q.x - p.x, q.z - p.z) > 10) continue;
      if (q.id === 'isle' && p.y < ISLES[0].top - 6) continue;
      this.state.s.shrines.push(q.id);
      this.world.lightShrine(q.id);
      this.audio.play('chest');
      this.vfx.beam(new THREE.Vector3(q.x, p.y, q.z), '#8ff5df', 1.6, 40, 1.8);
      bus.emit('banner', q.name, 'Waystone awakened. You can travel here from the map.', 'good', true);
    }
  }

  // Loop ---------------------------------------------------------------------------
  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const ms = this.last ? now - this.last : 16;
    this.last = now;
    // Changing the resolution wipes the screen, so it has to come before drawing or the frame would show blank.
    this.pace(ms, Math.min(0.1, ms / 1000));
    this.step(Math.min(0.05, ms / 1000));
    this.renderer.render(this.scene, this.cam.cam);
  }
  /** One simulation step. Public so the playtest can fast-forward. */
  step(raw: number) {
    this.input.update(raw);
    this.phone.update(raw);
    if (!this.started) return this.idle(raw);
    const paused = this.ui.panels.isOpen || this.phone.lost;
    let dt = paused ? 0 : raw;
    if (this.hitstop > 0) {
      this.hitstop -= raw;
      dt *= 0.04;
    }
    let edt = dt;
    if (this.slow > 0) {
      this.slow -= raw;
      edt = dt * 0.22;
      dt *= 0.8;
    }
    this.shake = Math.max(0, this.shake - raw * 1.9);
    if (this.input.take('menu')) this.ui.panels.toggle();
    if (dt > 0) {
      this.time += dt;
      this.state.s.play += dt;
      this.healCd = Math.max(0, this.healCd - dt);
      if (this.input.take('use')) this.useKey = true;
      if (this.useKey) {
        this.useKey = false;
        if (this.player.mode === 'sit') this.meditation.tap();
        else if (this.player.alive && !this.ui.talking && this.player.mode !== 'fly') this.context()?.act();
      }
      this.player.update(dt);
      this.enemies.update(edt);
      this.partners.update(dt);
      this.sect.update(dt);
      this.nodes.update(dt);
      this.loot.update(dt);
      this.meditation.update(dt);
      this.tribulation.update(edt);
      this.invasion.update(edt);
      this.quests.update(dt);
      this.shrines(dt);
      for (const t of [...this.timers]) {
        t.t -= edt;
        if (t.t <= 0) {
          this.timers.splice(this.timers.indexOf(t), 1);
          t.f();
        }
      }
      this.autosave -= dt;
      if (this.autosave <= 0) {
        this.autosave = 10;
        this.keep();
        this.state.save();
      }
    }
    this.cam.update(raw);
    const p = this.player.pos;
    this.world.update(raw, this.cam.cam, this.cam.yaw, p);
    this.vfx.resize(this.renderer.domElement.height, this.cam.cam.fov);
    this.vfx.update(paused ? raw : edt);
    this.audio.mood = this.invasion.state !== 'calm' ? 'doom' : this.tribulation.active || this.enemies.threat(p, 24) ? 'battle' : this.player.mode === 'sit' ? 'sit' : 'calm';
    this.audio.update(raw, this.player.speed, p.y);
    this.ui.update(raw);
    this.input.endFrame();
  }
  /** Behind the title: a slow drift around the terrace, or the chosen face up close. */
  private idle(dt: number) {
    const cam = this.cam.cam;
    const p = this.player;
    this.titleA += dt * 0.035;
    const portrait = cam.aspect < 1;
    if (this.showFace) {
      p.yaw = damp(p.yaw, 0.4, 3, dt);
      p.human.group.position.copy(p.pos);
      p.human.group.rotation.set(0, p.yaw, 0);
      p.human.animate(dt, { mode: 'ground', speed: 0 });
      const a = 0.4 + Math.sin(this.titleA * 9) * 0.18;
      const d = portrait ? 4.4 : 3.6;
      cam.position.set(p.pos.x + Math.sin(a) * d, p.pos.y + 1.5, p.pos.z + Math.cos(a) * d);
      cam.fov = portrait ? 46 : 40;
      cam.lookAt(p.pos.x, p.pos.y + (portrait ? 0.62 : 1), p.pos.z);
      if (!portrait) cam.rotateY(-0.2);
      this.cam.yaw = a + Math.PI;
      this.world.update(dt, cam, a + Math.PI, p.pos);
    } else {
      const a = this.titleA + 0.9;
      const r = 215;
      const x = SECT.x + Math.sin(a) * r;
      const z = SECT.z + Math.cos(a) * r;
      const y = Math.max(SECT.h + 46, this.world.hf.at(x, z) + 14);
      cam.position.set(x, damp(cam.position.y, y, 0.8, dt), z);
      cam.fov = portrait ? 66 : 48;
      cam.lookAt(SECT.x, SECT.h + (portrait ? 26 : 30), SECT.z);
      this.world.update(dt, cam, a + Math.PI, new THREE.Vector3(SECT.x, SECT.h, SECT.z));
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.vfx.update(dt);
    this.audio.update(dt, 0, clamp(cam.position.y, 0, 100));
    this.input.endFrame();
  }
}
