import * as THREE from 'three';
import { Audio } from './core/audio';
import { Input } from './core/input';
import { Keys } from './core/keys';
import { clamp, damp } from './core/math';
import { Opening } from './core/opening';
import { loadSettings, saveSettings, type Settings } from './core/settings';
import { bus, State } from './core/state';
import { isCloudrest } from './data/sects';
import { SKYSEAT } from './data/war';
import { Realm } from './net/realm';
import { Phone } from './pad/host';
import { Folk } from './systems/folk';
import { Enemies } from './systems/enemies';
import { Invasion, Meditation, Tribulation } from './systems/events';
import { Partners } from './systems/partners';
import { Pets } from './systems/pet';
import { Photo } from './systems/photo';
import { CamRig, Player } from './systems/player';
import { Board } from './systems/board';
import { Courts } from './systems/courts';
import { Home } from './systems/home';
import { Quests } from './systems/quests';
import { Ring } from './systems/ring';
import { Tales } from './systems/tales';
import { Tower } from './systems/tower';
import { Loot } from './systems/loot';
import { Nodes } from './systems/resources';
import { Sect } from './systems/sect';
import { Survey } from './systems/survey';
import { Arts } from './systems/arts';
import { Schools } from './systems/schools';
import { Vfx } from './systems/vfx';
import { Week } from './systems/week';
import { Wildlife } from './systems/wildlife';
import { Wonders } from './systems/wonders';
import { nextPicture } from './entities/beasts';
import { UI } from './ui/ui';
import { HEART, HOME, SECT, SHRINES } from './world/layout';
import { patchWorld } from './world/materials';
import { Lens } from './world/lens';
import { LandShade } from './world/shade';
import { openPress, pressSoftly } from './world/press';
import { loadSkins } from './world/skins';
import { World } from './world/world';

/** Low, medium, high, ultra. `reach` is how far the sun's sharp shadows go, in metres. */
const TIERS = [
  { px: 1, shadow: 1024, reach: 80, grass: 0, near: 42, far: 230, detail: 0.62, fine: 26, glass: { msaa: 2, ao: 0, rays: false } },
  { px: 1, shadow: 1536, reach: 130, grass: 1, near: 60, far: 320, detail: 0.85, fine: 45, glass: { msaa: 4, ao: 8, rays: true } },
  { px: 1.5, shadow: 2048, reach: 190, grass: 2, near: 80, far: 430, detail: 1, fine: 75, glass: { msaa: 4, ao: 12, rays: true } },
  { px: 2, shadow: 3072, reach: 260, grass: 3, near: 110, far: 560, detail: 1.35, fine: 110, glass: { msaa: 4, ao: 20, rays: true } },
];
/** The name of the graphics card, without the driver's small print. */
const card = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
  const x = gl.getExtension('WEBGL_debug_renderer_info');
  const s = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '';
  return (/^ANGLE \([^,]+, (?:ANGLE Metal Renderer: )?(.+?)(?: \(0x| Direct3D| OpenGL|, |\)$)/.exec(s)?.[1] ?? '').replace(/^NVIDIA (GeForce)/, '$1');
};

export class Game {
  state = new State();
  audio = new Audio();
  world = new World();
  scene = new THREE.Scene();
  opts: Settings;
  keys: Keys;
  input: Input;
  vfx!: Vfx;
  player!: Player;
  enemies!: Enemies;
  cam!: CamRig;
  loot!: Loot;
  nodes!: Nodes;
  sect!: Sect;
  survey!: Survey;
  partners!: Partners;
  pets!: Pets;
  meditation!: Meditation;
  tribulation!: Tribulation;
  invasion!: Invasion;
  arts!: Arts;
  schools!: Schools;
  quests!: Quests;
  board!: Board;
  tales!: Tales;
  tower!: Tower;
  week!: Week;
  ring!: Ring;
  courts!: Courts;
  home!: Home;
  wonders!: Wonders;
  folk!: Folk;
  wildlife!: Wildlife;
  ui!: UI;
  phone!: Phone;
  photo!: Photo;
  /** The one world, and everybody else in it. */
  realm = new Realm(this);
  started = false;
  time = 0;
  /** How long this frame lasts for the player, whatever time does in the game. */
  raw = 0;
  slow = 0;
  hitstop = 0;
  shake = 0;
  healCd = 0;
  quality = 1;
  fps = 60;
  gpu = '';
  renderer: THREE.WebGLRenderer;
  lens: Lens;
  private shade!: LandShade;
  private timers: { t: number; f: () => void }[] = [];
  private last = 0;
  private scale = 1;
  private frameMs = 16;
  private judge = 3;
  private autosave = 10;
  private shrineT = 0;
  private titleA = 0;
  readonly opening = new Opening();
  /** Everything has been built, near and far. */
  private stands = false;
  private showFace = false;

  constructor(private canvas: HTMLCanvasElement) {
    // The lens smooths edges and fits the light to the screen, so the canvas itself needs neither.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.lens = new Lens(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    openPress(this.renderer);
    this.scene.fog = new THREE.Fog(0, 1, 2);
    this.gpu = card(this.renderer.getContext());
    this.state.load(this.realm.state === 'alone');
    this.opts = loadSettings(this.state.oldOpts);
    this.keys = new Keys(this.opts.keys);
    this.input = new Input(canvas, this.keys);
  }

  get sky() {
    return this.world.sky;
  }

  async load(progress: (p: number, label: string) => void) {
    // The land and the pictures of its surfaces are fetched side by side.
    // Meanwhile the realm is asked who this is.
    await Promise.all([this.world.load(progress), loadSkins(this.renderer, this.opts.quality === 0 ? 512 : 1024), this.realm.wake()]);
    this.scene.add(this.world.group);
    this.world.flora.picture(this.renderer);
    this.shade = new LandShade();
    this.vfx = new Vfx(this.world);
    this.vfx.bind = (f) => this.player?.carry(f) ?? f;
    this.scene.add(this.vfx.group);
    this.cam = new CamRig(this, new THREE.PerspectiveCamera(60, 1, 0.3, 9500));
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
    // The far places have shaders of their own: ready them before anyone gets there.
    void this.world.ready.then(() => {
      this.stands = this.opening.free = true;
      this.renderer.setRenderTarget(this.lens.main);
      void this.renderer.compileAsync(this.scene, this.cam.cam);
      this.renderer.setRenderTarget(null);
    });
  }
  private build() {
    this.arts = new Arts(this);
    this.schools = new Schools(this);
    this.enemies = new Enemies(this);
    this.player = new Player(this);
    this.nodes = new Nodes(this);
    this.loot = new Loot(this, this.nodes.crops);
    this.world.shaped = (at, on) => this.nodes.settle(at, on);
    this.invasion = new Invasion(this);
    this.tribulation = new Tribulation(this);
    this.sect = new Sect(this);
    this.survey = new Survey(this);
    this.partners = new Partners(this);
    this.pets = new Pets(this);
    this.meditation = new Meditation(this);
    this.quests = new Quests(this);
    this.board = new Board(this);
    this.tales = new Tales(this);
    this.tower = new Tower(this);
    this.week = new Week(this);
    this.ring = new Ring(this);
    this.courts = new Courts(this);
    this.home = new Home(this);
    this.wonders = new Wonders(this);
    this.folk = new Folk(this);
    this.wildlife = new Wildlife(this);
    this.ui = new UI(this);
    this.phone = new Phone(this);
    this.photo = new Photo(this);
    this.state.s.shrines.forEach((i) => this.world.lightShrine(i));
    if (this.player.pos.y < 14) this.player.teleport(SHRINES[0].x + 2.6, SHRINES[0].z + 2.6);
    bus.on('kill', () => this.partners.kill());
    this.input.onKey = (code, acts) => this.ui.key(code, acts);
    // Escape or another window took the mouse. Whoever was only writing something goes on playing.
    this.input.onFree = () => {
      if (!this.ui.society.writing) return this.ui.rest();
      this.ui.society.close();
      void this.input.grab();
    };
    const save = () => {
      if (!this.started) return;
      this.loot.flush();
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
    this.realm.ready();
  }
  private keep() {
    const p = this.player.pos;
    this.state.s.pos = [p.x, p.y, p.z];
    this.state.s.day = this.sky.time;
  }
  private warm() {
    this.world.update(0, this.cam.cam, 0, this.player.pos);
    const at = this.player.pos.clone();
    const made = ['wolf', 'boar', 'bride'].map((k) => this.enemies.spawn(k, 0, at.x, at.z));
    this.vfx.ring(at, '#fff', 1, 0.1);
    this.vfx.circle(at, 1, 0.1);
    this.vfx.fan(at, 0, 1, 0.1);
    this.vfx.blast(at, '#fff', 1, 0.1);
    this.vfx.lane(at, 0, 1, 1, 0.1);
    const { stroke } = this.vfx;
    void stroke.bring();
    stroke.scar(at, 0, 1, 0.1, '#fff', 0.1, 0.1);
    stroke.crater(at, 0.1, '#fff', 0.1, 0);
    stroke.sigil(at, 0.1, '#fff', 0.1);
    stroke.gather('#fff', 0.1, 0.1, (p) => p.copy(at));
    stroke.gash(at, at, 0.1, '#fff', 0.1);
    stroke.bolt(at, this.cam.cam.position, '#fff', 0.01, 0.1);
    stroke.rain(at, 0.1, 1, '#fff', 0.01, () => {});
    const cool = this.arts.fx.warm(this.player.human, at);
    this.shade.settle(this.renderer, this.sky.light);
    // Shaders are made for the place they draw into.
    this.renderer.setRenderTarget(this.lens.main);
    this.renderer.compile(this.scene, this.cam.cam);
    this.renderer.setRenderTarget(null);
    cool();
    for (const e of made) {
      e.dead = true;
      e.t = 9;
      e.st = 'dead';
    }
  }

  saveOpts() {
    saveSettings(this.opts);
  }
  /** The settings that cost nothing to change, so they follow a slider as it moves. */
  tune() {
    const o = this.opts;
    this.audio.vMusic = o.music;
    this.audio.vSound = o.sound;
    this.audio.volumes();
    this.input.sens = o.sens;
    this.input.far = o.phone;
    this.input.invert = o.invert;
  }
  applyOpts() {
    const o = this.opts;
    this.tune();
    document.documentElement.style.setProperty('--size', String(o.size));
    this.quality = o.quality >= 0 ? o.quality : this.autoTier;
    const t = TIERS[this.quality];
    this.world.flora.setGrass(t.grass);
    this.world.flora.nearR = t.near;
    this.world.flora.farR = t.far;
    this.world.terrain.detail = t.detail;
    this.world.fineR = t.fine;
    this.world.flora.invalidate();
    this.lens.set(t.glass);
    const sh = this.sky.sun.shadow;
    sh.camera.far = t.reach;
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[this.quality].px));
    this.renderer.setSize(w, h, false);
    const c = this.renderer.domElement;
    this.lens.size(c.width * this.scale, c.height * this.scale);
    this.cam.cam.aspect = w / h;
    this.cam.cam.updateProjectionMatrix();
    this.ui.resize();
  }
  /** Full screen, with Escape kept for the game: held down, it still leaves. */
  async fullscreen(on: boolean) {
    const kb = (navigator as unknown as { keyboard?: { lock?: (k: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
    try {
      if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      else if (!on && document.fullscreenElement) await document.exitFullscreen();
      if (on) await kb?.lock?.(['Escape']);
      else kb?.unlock?.();
    } catch {
      bus.emit('toast', 'Click that one on the computer itself', 'warn');
    }
  }
  /** Trade resolution, then detail, for a steady frame rate. */
  private pace(ms: number, dt: number) {
    this.frameMs = damp(this.frameMs, Math.min(ms, 120), 1.4, dt);
    this.fps = 1000 / this.frameMs;
    this.judge -= dt;
    if (this.judge > 0 || this.opts.quality >= 0) return;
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
    // What an art does a moment later is still its doing.
    this.timers.push({ t: sec, f: this.player?.carry(f) ?? f });
  }

  // Title -----------------------------------------------------------------------
  run() {
    requestAnimationFrame((t) => this.frame(t));
    this.title();
  }
  /** Back to the title, with the journey saved. */
  leave() {
    this.loot.flush();
    this.keep();
    this.state.save();
    this.state.hadSave = true;
    this.player.sit(false);
    this.started = false;
    this.realm.aside();
    this.world.idle = true;
    this.input.enabled = false;
    this.ui.hud.classList.add('off');
    this.opening.rewind();
    this.world.dream();
    this.title();
  }
  private title() {
    this.ui.title((fresh, female, look) => {
      if (fresh && this.realm.on) this.become(female, look);
      else if (fresh) {
        if (this.state.hadSave) {
          // Reload into a clean world, then walk straight in.
          this.state.wipe();
          sessionStorage.setItem('ninefold-begin', `${female ? 'f' : 'm'}${look}`);
          location.reload();
          return;
        }
        this.become(female, look);
      }
      if (this.stands) return this.start(fresh);
      // Somebody quick: the houses are still being raised. Nobody sets foot in a place without a floor.
      const veil = this.ui.veil();
      void this.world.ready.then(() => {
        this.start(fresh);
        veil();
      });
    });
  }
  /** A new path has been chosen already, before the page was loaded again. */
  get chosen() {
    const enter = sessionStorage.getItem('ninefold-enter');
    return !!sessionStorage.getItem('ninefold-begin') || enter === 'anew' || (this.realm.on && !!enter);
  }
  /** Skips the title after "New path" cleared an old save. */
  resumeNew(): boolean {
    const v = sessionStorage.getItem('ninefold-begin');
    const enter = sessionStorage.getItem('ninefold-enter'), anew = enter === 'anew';
    sessionStorage.removeItem('ninefold-begin');
    sessionStorage.removeItem('ninefold-enter');
    if (!v && !anew && !(enter && this.realm.on)) return false;
    if (v) this.become(v[0] === 'f', Number(v[1]) || 0);
    requestAnimationFrame((t) => this.frame(t));
    addEventListener('pointerdown', () => this.audio.start(), { once: true });
    this.start(!!v || anew || !this.state.hadSave);
    return true;
  }
  /** The page is loaded again, and the journey goes on without the title: `here`, or `anew` where every path begins. */
  again(how: 'here' | 'anew') {
    this.state.lock();
    sessionStorage.setItem('ninefold-enter', how);
    location.reload();
  }
  /** Lets go of this life, and takes one gift along into the next. */
  rebirth(gift: string) {
    const { state, player } = this;
    if (!state.reborn(gift)) return;
    this.input.enabled = false;
    this.audio.play('realm');
    this.vfx.beam(player.pos, '#ffe6a8', 4, 120, 4);
    for (let i = 0; i < 5; i++) this.later(i * 0.3, () => this.vfx.ring(player.pos.clone().setY(player.pos.y + 0.3 + i), '#fff2c8', 5 + i * 3, 1.2));
    state.save();
    // Written down first, then the world is built anew, with every chest full again and every beast at home.
    state.lock();
    setTimeout(() => this.ui.veil('You let go'), 1500);
    setTimeout(() => this.again('anew'), 3400);
  }
  private become(female: boolean, look: number) {
    this.state.become(female, look);
    this.player.setLook(female, look);
  }
  preview(female: boolean | null, look = 0) {
    this.showFace = female !== null;
    if (female !== null) this.player.tryOn(female, look);
  }
  start(fresh: boolean) {
    this.started = true;
    pressSoftly();
    this.sky.time = this.realm.on ? this.realm.day : this.state.s.day;
    this.realm.rest();
    this.sect.settle();
    this.world.idle = false;
    this.showFace = false;
    this.ui.hud.classList.remove('off');
    this.input.enabled = true;
    this.cam.yaw = fresh ? 0.41 : this.player.yaw;
    if (fresh) this.player.yaw = 0.41;
    this.cam.snap();
    if (fresh) {
      this.state.s.hp = this.state.maxHp;
      if (this.realm.on) {
        // Many begin here. Each steps out of the light at a place of their own.
        const { id } = this.realm, { x, z } = this.player.pos;
        const r = 1.5 + (id % 4) * 0.7;
        this.player.teleport(x + Math.sin(id * 2.4) * r, z + Math.cos(id * 2.4) * r);
      }
      bus.emit('banner', 'Jade Hollow', 'Where every path begins', 'gold');
      this.state.save();
    } else {
      const got = this.sect.offline();
      if (got) this.ui.welcome(got.min, got.got);
    }
    if (this.realm.on) this.ui.society.hail();
  }

  // Actions -----------------------------------------------------------------------
  heal() {
    const st = this.state;
    if (this.healCd > 0 || !this.player.alive || !st.count('healPill') || st.hurtRatio() >= 1) return;
    st.pay({ healPill: 1 });
    // Between players a fight is not decided by who has brought more pills.
    const { hot } = this.realm.blood;
    if (hot) bus.emit('toast', 'In a fight between cultivators a pill mends little', 'warn');
    st.s.hp = Math.min(st.maxHp, st.s.hp + st.maxHp * (hot ? 0.15 : 0.45) * (st.gift('breath') ? 1.5 : 1));
    this.healCd = st.gift('breath') ? 3 : 5;
    this.audio.play('breath');
    const p = this.player.pos;
    this.vfx.burst(p.clone().setY(p.y + 1), '#9ff0c0', { n: 26, speed: 2.4, up: 2.4, grav: -1, size: 0.3, life: 1 });
  }
  take(id: string) {
    if (id === 'healPill') return this.heal();
    if (id === 'peach') {
      const st = this.state;
      if (this.realm.blood.hot) return bus.emit('toast', 'Nobody eats peaches in the middle of a fight', 'warn');
      if (!this.player.alive || !st.pay({ peach: 1 })) return;
      st.s.hp = st.maxHp;
      this.player.spirit = st.maxSpirit;
      if (!st.atPeak) st.gainQi(st.need * 0.12);
      this.audio.play('bond');
      this.vfx.burst(this.player.pos.clone().setY(this.player.pos.y + 1), '#ffb09a', { n: 40, speed: 2.6, up: 2.6, grav: -0.8, size: 0.3, life: 1.2 });
    }
    if (id === 'qiPill') {
      if (this.state.atPeak) return bus.emit('toast', 'Your qi is already full. Break through first', 'warn');
      if (!this.state.pay({ qiPill: 1 })) return;
      this.state.gainQi(this.state.need * 0.25);
      this.audio.play('breath');
    }
  }
  /** Why nobody can be carried off just now, or nothing. */
  stuck() {
    if (this.tribulation.active) return 'Not during a tribulation';
    if (this.wonders.storm) return 'Not while the storm has you';
    if (this.ring.run?.foe) return 'Not in the middle of a bout';
    if (this.realm.blood.mine) return 'Heaven holds you here. You have to walk, or fly';
    if (this.realm.blood.hot) return 'Not in the middle of a fight';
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
    this.player.teleport(s.x + 2.6, s.z + 2.6, s.sky ? s.sky + 6 : 0);
    this.audio.play('fly');
    return true;
  }
  /** To the side of a companion, wherever they are. */
  goTo(at: { x: number; y: number; z: number }) {
    const why = this.stuck();
    if (why) {
      bus.emit('toast', why, 'warn');
      return false;
    }
    const a = Math.random() * 6.283;
    const [x, z] = [at.x + Math.sin(a) * 2.2, at.z + Math.cos(a) * 2.2];
    this.player.sit(false);
    this.player.teleport(x, z, at.y + 1.5);
    this.audio.play('fly');
    return true;
  }
  /** Return to the heart crystal when the sect is threatened. */
  rushHome() {
    // A war comes first: to the heart that is fought over, or to the camp before it.
    const post = this.realm.wars.post();
    if (this.tribulation.active || (!post && this.sect.inside(this.player.pos))) return;
    const why = this.stuck();
    if (why) return bus.emit('toast', why, 'warn');
    this.player.sit(false);
    if (post) {
      this.player.teleport(post.x, post.z, post.y);
      this.realm.wars.face();
    } else this.player.teleport(HOME.x + HEART[0] + 2, HOME.z + HEART[1] + 9);
    this.audio.play('fly');
  }

  /** The one thing worth doing right here. */
  context(): { icon: string; label: string; act: () => void } | null {
    const p = this.player.pos;
    const s = this.state.s;
    const { fellows } = this.realm;
    // A hand to somebody who has fallen comes before everything, even in the middle of a fight.
    const fallen = fellows.fallen(p);
    if (fallen) return { icon: 'hand', label: `Help ${fallen.name} up`, act: () => this.ui.society.lift(fallen) };
    if (this.realm.duel || this.realm.blood.hot || this.enemies.threat(p, 12)) return null;
    const heart = Math.hypot(p.x - HOME.x - HEART[0], p.z - HOME.z - HEART[1]) < 9 && Math.abs(p.y - HOME.h) < 5;
    if (this.survey.on) {
      const { site } = this.survey;
      return site.why || !site.at ? null : { icon: 'hall', label: s.sect.founded ? 'Settle the sect here' : 'Found a sect here', act: () => this.ui.panels.open('found') };
    }
    if (this.realm.on && Math.hypot(p.x - SKYSEAT.x, p.y - SKYSEAT.h, p.z - SKYSEAT.z) < 9) {
      const holder = this.realm.lands.find((q) => q.palace);
      if (!holder && s.sect.founded) return { icon: 'hall', label: 'Claim the Sky Palace for your sect', act: () => this.realm.send({ t: 'siege', k: 'claim' }) };
      if (holder?.id === this.realm.me.sect?.id) return { icon: 'hall', label: 'Tend the sect', act: () => this.ui.panels.open('sect') };
    }
    // The old foundations on Cloudrest Terrace, as long as nobody has built on them.
    if (heart && !this.sect.at && !this.realm.lands.some((q) => q.at && isCloudrest(q.at))) return { icon: 'hall', label: s.sect.founded ? 'Settle the sect here' : this.realm.on ? 'Found or join a sect' : 'Found your sect', act: () => this.ui.panels.open('found') };
    // Hands that are busy want nothing else.
    if (this.player.toiling) return null;
    const n = this.nodes.near(p);
    if (n) return { icon: n.kind === 'chest' ? 'bag' : 'hand', label: this.nodes.label(n), act: () => this.nodes.gather(n) };
    const here = this.board.due(p) ?? this.tower.use(p) ?? this.ring.use(p) ?? this.home.use() ?? this.courts.use();
    if (here) return here;
    const q = this.partners.near(p);
    if (q && this.invasion.state !== 'fight') return { icon: 'bond', label: `Speak with ${q.def.name}`, act: () => this.partners.talk(q) };
    const soul = this.folk.near(p);
    if (soul) return { icon: 'people', label: `Speak with ${soul.def.name}`, act: () => this.folk.talk(soul) };
    const pet = this.wildlife.near(p);
    if (pet) return { icon: 'leaf', label: this.wildlife.offer(pet), act: () => this.wildlife.feed(pet) };
    const other = fellows.near(p);
    if (other && !this.realm.blood.hunts(other)) return { icon: 'people', label: `Speak with ${other.name}`, act: () => this.ui.society.meet(other) };
    if (heart && this.sect.at && this.invasion.state === 'calm') return { icon: 'hall', label: 'Tend the sect', act: () => this.ui.panels.open('sect') };
    return this.wonders.use();
  }

  private shrines(dt: number) {
    this.shrineT -= dt;
    if (this.shrineT > 0) return;
    this.shrineT = 0.4;
    const p = this.player.pos;
    for (const q of SHRINES) {
      if (this.state.s.shrines.includes(q.id) || Math.hypot(q.x - p.x, q.z - p.z) > 10) continue;
      if (q.sky && p.y < q.sky - 6) continue;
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
    const ms = this.last ? Math.max(0, now - this.last) : 16;
    this.last = now;
    // Changing the resolution wipes the screen, so it has to come before drawing or the frame would show blank.
    this.pace(ms, Math.min(0.1, ms / 1000));
    this.step(Math.min(0.05, ms / 1000));
    this.draw();
  }
  /** One picture of the world as it stands. */
  draw() {
    // A beast's skin goes to the graphics card one picture at a time, before the beast is in sight.
    const picture = nextPicture();
    if (picture) this.renderer.initTexture(picture);
    this.shade.update(this.renderer, this.sky.light);
    // Land that a sect has levelled, or left, since the last picture.
    for (const p of this.world.fresh.splice(0)) patchWorld(this.renderer, p);
    this.lens.warps = this.vfx.warps;
    this.lens.draw(this.scene, this.cam.cam);
  }
  /** Draws one picture at least so many pixels wide, and lends the canvas while the picture is still on it. */
  shoot(wide: number, f: (c: HTMLCanvasElement) => void) {
    const { renderer } = this, c = renderer.domElement, k = Math.max(1, wide / c.width);
    if (k > 1) {
      renderer.setPixelRatio(renderer.getPixelRatio() * k);
      renderer.setSize(innerWidth, innerHeight, false);
    }
    this.lens.size(c.width, c.height);
    this.vfx.resize(this.lens.main.height, this.cam.cam.fov);
    this.draw();
    f(c);
    this.resize();
  }
  /** One simulation step. Public so the playtest can fast-forward. */
  step(raw: number) {
    this.raw = raw;
    this.input.update(raw);
    this.phone.update(raw);
    if (!this.started) return this.idle(raw);
    // Others live in this world too. It waits for nobody.
    const paused = !this.realm.on && (this.ui.panels.isOpen || this.ui.carded);
    let dt = paused ? 0 : raw;
    if (this.hitstop > 0) {
      this.hitstop -= raw;
      dt *= 0.04;
    }
    let edt = dt;
    if (this.slow > 0) {
      this.slow -= raw;
      // Where others fight the same beasts, time can hardly stand still for one alone.
      edt = dt * (this.realm.on && (this.realm.herd.shared || this.realm.duel || this.realm.blood.hot) ? 0.6 : 0.22);
      dt *= 0.8;
    }
    this.shake = Math.max(0, this.shake - raw * 1.9);
    this.realm.update(raw);
    if (dt > 0) {
      this.time += dt;
      this.state.s.play += dt;
      this.healCd = Math.max(0, this.healCd - dt);
      const i = this.input;
      if (this.player.mode === 'sit') {
        // Any of the big keys will do for a breath. All are read, so that none is left over.
        const [a, b, c] = [i.take('use'), i.take('attack'), i.take('jump')];
        if (a || b || c) this.meditation.tap();
      } else if (this.player.alive && i.take('use') && !this.ui.talking) this.ui.press('use');
      if (i.take('heal')) this.heal();
      if (i.take('rise')) this.ui.press('call');
      if (i.take('home')) this.ui.press('alarm');
      if (i.take('photo')) this.photo.open();
      this.player.update(dt);
      this.enemies.update(edt);
      this.arts.update(dt);
      this.schools.update(dt);
      this.partners.update(dt);
      this.pets.update(dt);
      this.folk.update(dt, this.player.pos);
      this.wildlife.update(dt, this.player.pos);
      this.sect.update(dt);
      this.survey.update(dt);
      this.nodes.update(dt);
      this.loot.update(dt);
      this.meditation.update(dt);
      this.tribulation.update(edt);
      this.invasion.update(edt);
      this.quests.update(dt);
      this.board.update(dt);
      this.tales.update(dt);
      this.tower.update(edt);
      this.week.update(dt);
      this.ring.update(edt);
      this.courts.update(dt);
      this.home.update(dt);
      this.wonders.update(dt);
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
    if (this.photo.on) this.photo.update(raw);
    else this.cam.update(raw);
    if (this.realm.on) this.sky.time = this.realm.day;
    if (this.photo.on) this.photo.tint();
    const p = this.player.pos;
    this.world.update(raw, this.cam.cam, this.cam.yaw, p);
    this.vfx.resize(this.lens.main.height, this.cam.cam.fov);
    this.vfx.update(paused ? raw : edt);
    this.audio.mood = this.invasion.state !== 'calm' ? 'doom' : this.tribulation.active || this.realm.blood.hot || this.enemies.threat(p, 24) ? 'battle' : this.player.mode === 'sit' ? 'sit' : 'calm';
    this.audio.update(raw, this.player.speed, p.y, this.world.sunk);
    this.ui.update(raw);
    if (this.photo.on) this.photo.tint();
    this.input.endFrame(dt);
  }
  /** Behind the title: a slow drift around the terrace, or the chosen face up close. */
  private idle(dt: number) {
    this.realm.update(dt);
    const cam = this.cam.cam;
    const p = this.player;
    const { opening } = this;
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
      // The words stand on the left, whoever they are about on the right.
      if (!portrait) cam.rotateY(0.17);
      this.cam.yaw = a + Math.PI;
      this.sky.time = this.state.s.day;
      this.ui.dip(0);
      this.world.update(dt, cam, a + Math.PI, p.pos);
    } else {
      const yaw = opening.step(dt, cam);
      const { next } = opening;
      if (next) this.world.flora.grow(next[0], next[2], 4, 520);
      this.sky.time = opening.hour;
      this.ui.dip(opening.dip);
      this.folk.update(dt, opening.target, false);
      this.wildlife.update(dt, opening.target, false);
      this.world.update(dt, cam, yaw, opening.focus);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.vfx.update(dt);
    this.audio.update(dt, 0, clamp(cam.position.y, 0, 100));
    this.input.endFrame();
  }
}
