import * as THREE from 'three';
import { rnd, TAU } from '../core/math';
import { bus } from '../core/state';
import { PASSAGES, WONDERS } from '../data/content';
import { MAT_QI } from '../data/home';
import type { Game } from '../game';
import { MESA, PILLAR, SHRINES, zone } from '../world/layout';
import { bathAt, geysersNear } from '../world/features';
import { U } from '../world/materials';
import { MASTS, poolAt, SPOTS, SUN_TREE } from '../world/places';
import { SPLASH } from '../world/wilds';
import type { Enemy } from './enemies';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** Seconds of play before a thing can be done again. */
const REST = { drum: 420, tomb: 600, soup: 120, bell: 15, eldest: 240, heart: 240 };
/** Whoever has failed may soon try again. */
const AGAIN = 45;
/** So that nobody has to guess: 40 seconds, 3 minutes. */
const span = (s: number) => (s < 90 ? `${Math.ceil(s / 5) * 5} seconds` : `${Math.ceil(s / 60)} minutes`);

/** What the far places are for: finding them, using what stands there, and the weather they keep. */
export class Wonders {
  readonly list = WONDERS;
  private scan = 0;
  private next = 3;
  private clock = 0;
  private ready: Record<string, number> = {};
  /** The storm the drum calls down. */
  storm: { left: number; next: number; read: number } | null = null;
  /** The fight at the heart of the tomb. */
  trial: { wave: number; foes: Enemy[]; rest: number } | null = null;
  constructor(private g: Game) {}

  private did(id: string) {
    return this.g.state.s.deeds.includes(id);
  }
  private deed(id: string) {
    if (!this.did(id)) this.g.state.s.deeds.push(id);
  }
  private near(q: { x: number; z: number }, r: number, tall = 5) {
    const p = this.g.player.pos;
    return Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - this.g.world.hf.at(q.x, q.z)) < tall;
  }

  /** What the ground under the player adds to meditation. */
  qi(): [string, number][] {
    const { g } = this;
    const p = g.player.pos;
    const night = g.sky.isNight;
    const out: [string, number][] = [];
    if (poolAt(p.x, p.y, p.z)) out.push(['Jade Pool', 1]);
    if (bathAt(p)) out.push(['Hot spring', 0.9]);
    if (g.home.rests) out.push(['Your own mat', MAT_QI - 1]);
    const tree = Math.hypot(p.x - SUN_TREE.x, p.z - SUN_TREE.z);
    if (tree < 112) out.push(['Ten suns', night ? 1.2 : 0.8]);
    if (Math.hypot(p.x - 1100, p.z - 742) < 48) out.push(['Moon Spring', night ? 1.3 : 0.5]);
    if (this.near(SPOTS.drum, 30, 9)) out.push(['Thunder in the ground', 1.2]);
    if (p.y > 86 && p.y < 176 && Math.hypot(p.x - MESA.x, p.z - MESA.z) < 58) out.push(['Between earth and cloud', 0.9]);
    if (this.near(SPOTS.tomb, 62, 12)) out.push(['Will of the swords', 0.7]);
    if (this.aloft()) out.push(['In the arms of the eldest', 1.1]);
    if (Math.hypot(p.x - SPLASH.x, p.z - SPLASH.z) < 40 && p.y < g.world.wilds.heart.y + 12) out.push(['A breath held since the first winter', night ? 1.2 : 0.9]);
    const v = zone('peach');
    if (Math.hypot(p.x - v.x, p.z - v.z) < 110 && p.y < 72) out.push(['Untroubled air', 0.6]);
    if (p.y > PILLAR.h + 100 && Math.hypot(p.x - PILLAR.x, p.z - PILLAR.z) < 26) out.push(['Nearest to heaven', 1.8]);
    return out;
  }

  /** The one thing that can be done at this spot, if any. */
  use(): { icon: string; label: string; act: () => void } | null {
    const { g } = this;
    if (this.storm || this.trial) return null;
    if (this.near(SPOTS.market, 13)) return { icon: 'coin', label: 'Trade at the market', act: () => g.ui.panels.open('market') };
    if (this.near(SPOTS.soup, 5)) return { icon: 'soup', label: 'Drink the soup of forgetting', act: () => this.sip() };
    if (this.near(SPOTS.lifestone, 4)) return { icon: 'bond', label: 'Carve two names', act: () => this.carve() };
    if (this.near(SPOTS.drum, 7.4)) return { icon: 'drum', label: 'Beat the thunder drum', act: () => this.beat() };
    if (this.near(SPOTS.tomb, 5)) return { icon: 'sword', label: 'Take hold of the sword', act: () => this.challenge() };
    const bell = g.world.cloister.bell;
    if (Math.hypot(g.player.pos.x - bell.x, g.player.pos.z - bell.z) < 3.7 && Math.abs(g.player.pos.y - bell.y) < 1.5) return { icon: 'bell', label: 'Ring the cloud bell', act: () => this.toll() };
    if (this.aloft() && Math.hypot(g.player.pos.x - g.world.wilds.deck.x, g.player.pos.z - g.world.wilds.deck.z) < 6.6) return { icon: 'leaf', label: 'Lay a hand on the bark', act: () => this.hearken() };
    if (Math.hypot(g.player.pos.x - SPLASH.x, g.player.pos.z - SPLASH.z) < 5.4 && Math.abs(g.player.pos.y - g.world.wilds.heart.y) < 3) return { icon: 'snow', label: 'Touch the heart of winter', act: () => this.thaw() };
    if (!this.did('tide') && this.near(SPOTS.tide, 4.6, 9)) return { icon: 'orb', label: 'Take the tide pearl', act: () => this.tide() };
    return null;
  }
  private resting(id: keyof typeof REST, say: string) {
    const left = (this.ready[id] ?? 0) - this.g.state.s.play;
    if (left <= 0) return false;
    bus.emit('toast', `${say}. Come back in ${span(left)}`, 'info');
    this.g.audio.play('deny');
    return true;
  }

  /** The gift of the Dragon King: whoever carries it breathes water. */
  private tide() {
    const { g } = this;
    this.deed('tide');
    const at = g.world.seacourt.seat(A);
    g.world.seacourt.taken = true;
    g.audio.play('stage');
    g.vfx.ring(at, '#c9f4ff', 9, 1.1);
    g.vfx.burst(at, '#dff8ff', { n: 60, speed: 3.2, up: 1.6, size: 0.12, life: 1.8, grav: -0.12, drag: 1.6 });
    g.vfx.burst(g.player.pos, '#9ff2ff', { n: 40, speed: 1.2, up: 1.5, size: 0.2, life: 1.6, grav: -0.3 });
    bus.emit('banner', 'The Tide Pearl', 'You breathe water now, as the fish do, and swim like one', 'good');
    g.state.save();
  }
  /** Whether the player stands on the deck round the oldest tree. */
  private aloft() {
    const [p, d] = [this.g.player.pos, this.g.world.wilds.deck];
    return Math.abs(p.y - d.y) < 2.5 && Math.hypot(p.x - d.x, p.z - d.z) < 9;
  }
  /** What the oldest tree has to say. The first time it takes a while. */
  private hearken() {
    const { g } = this;
    if (this.resting('eldest', 'It is thinking, and trees take their time')) return;
    this.ready.eldest = g.state.s.play + REST.eldest;
    const { deck } = g.world.wilds;
    g.audio.play('breath');
    for (let i = 0; i < 3; i++) g.later(i * 0.7, () => g.vfx.ring(A.copy(deck).setY(deck.y + 0.4), i % 2 ? '#fff0b8' : '#b8f5c8', 9 + i * 3, 1.8));
    // Leaves come down round whoever listens.
    for (let i = 0; i < 46; i++) g.later(i * 0.08, () => g.vfx.mote(deck.x + rnd.range(-9, 9), deck.y + rnd.range(4, 9), deck.z + rnd.range(-9, 9), i % 3 ? '#a8d66a' : '#f3e27a', 0.16, 3.4, -1.7));
    g.player.spirit = g.state.maxSpirit;
    g.state.s.hp = g.state.maxHp;
    if (this.did('eldest')) return bus.emit('toast', 'It remembers you, and is glad you came back so soon', 'good');
    this.deed('eldest');
    g.state.gainQi(g.state.need * 0.12);
    g.audio.play('stage');
    bus.emit('banner', 'The Eldest', 'It says one word, slowly, and by the time it is done you understand it', 'good');
    g.state.save();
  }
  /** The light in the ice answers, up in the sky as well. */
  private thaw() {
    const { g } = this;
    if (this.resting('heart', 'The light is still climbing back down into the ice')) return;
    this.ready.heart = g.state.s.play + REST.heart;
    const { heart } = g.world.wilds;
    g.audio.play('bell');
    g.shake = Math.max(g.shake, 0.2);
    g.vfx.beam(A.copy(heart), '#9fe8ff', 2.2, 120, 2.6);
    for (let i = 0; i < 5; i++) g.later(i * 0.3, () => g.vfx.ring(A.copy(heart).setY(heart.y + 0.3), i % 2 ? '#e8fbff' : '#8fe0ff', 12 + i * 11, 1.8));
    g.vfx.burst(A.copy(heart).setY(heart.y + 3), '#dff6ff', { n: 90, speed: 9, up: 7, size: 0.12, life: 2.6, grav: 0.35, drag: 0.7 });
    g.player.spirit = g.state.maxSpirit;
    if (this.did('heart')) return bus.emit('toast', 'Cold goes through you like a bright idea', 'good');
    this.deed('heart');
    g.state.gainQi(g.state.need * 0.12);
    bus.emit('banner', 'The Heart of Winter', 'For one moment the wave remembers falling. Then it thinks better of it', 'good');
    g.state.save();
  }
  /** The bell under the clouds: a note one can sit down in. */
  private toll() {
    const { g } = this;
    if (this.resting('bell', 'It is still humming')) return;
    this.ready.bell = g.state.s.play + REST.bell;
    const at = g.world.cloister.bell.clone().setY(g.world.cloister.bell.y + 1.5);
    g.world.cloister.ring(() => {
      g.audio.play('bell');
      g.shake = Math.max(g.shake, 0.12);
      for (let i = 0; i < 4; i++) g.later(i * 0.42, () => g.vfx.ring(at, i % 2 ? '#fff3cf' : '#bff0e2', 7 + i * 6, 1.9));
      g.vfx.burst(at, '#ffeebc', { n: 40, speed: 4.5, up: 0.8, size: 0.13, life: 2.2, grav: -0.05, drag: 1.4 });
      g.player.spirit = g.state.maxSpirit;
      if (this.did('bell')) return bus.emit('toast', 'The note goes through you and takes the dust along', 'good');
      this.deed('bell');
      bus.emit('banner', 'The Cloud Bell', 'Down in the valley they stop, look up, and know that somebody made it to the top', 'good');
      g.state.save();
    });
  }
  private sip() {
    const { g } = this;
    if (this.resting('soup', 'The pot is empty, and fills again on its own')) return;
    this.ready.soup = g.state.s.play + REST.soup;
    const s = g.state.s;
    s.hp = g.state.maxHp;
    g.player.spirit = g.state.maxSpirit;
    s.qi = Math.max(0, s.qi - g.state.need * 0.05);
    this.deed('soup');
    g.audio.play('breath');
    g.vfx.burst(A.copy(g.player.pos).setY(g.player.pos.y + 1), '#9ff5dc', { n: 30, speed: 1.6, up: 1.8, grav: -0.8, size: 0.3, life: 1.4 });
    bus.emit('toast', 'You forget every wound, and a little of what you knew', 'good');
  }
  private carve() {
    const { g } = this;
    const c = g.partners.companion;
    if (!c) {
      bus.emit('toast', 'The stone wants two names. Come back with someone', 'info');
      return;
    }
    const id = `stone-${c.def.id}`;
    if (this.did(id)) {
      bus.emit('toast', `Your names are still here, yours and ${c.def.name}'s`, 'good');
      g.vfx.burst(A.set(SPOTS.lifestone.x, g.player.pos.y + 1.6, SPOTS.lifestone.z), '#ff8a9a', { n: 16, speed: 1, up: 1, grav: -0.5, size: 0.24, life: 1.4 });
      return;
    }
    this.deed(id);
    g.partners.gain(c, 12);
    g.audio.play('bond');
    g.vfx.beam(A.set(SPOTS.lifestone.x, g.player.pos.y, SPOTS.lifestone.z), '#ff8a9a', 1.6, 18, 1.6);
    bus.emit('banner', 'Three Lives', `${c.def.name} cuts the second name deeper than the first`, 'rose');
    g.state.save();
  }

  // The thunder drum -----------------------------------------------------------------
  private beat() {
    const { g } = this;
    if (g.tribulation.active || this.resting('drum', 'The skin is still humming')) return;
    this.storm = { left: 14, next: 2.4, read: 0 };
    g.sky.stormTarget = 1;
    g.shake = 0.6;
    g.audio.play('gong');
    g.audio.play('rumble');
    g.vfx.ring(A.set(SPOTS.drum.x, g.player.pos.y + 1.4, SPOTS.drum.z), '#b9d4ff', 26, 1.4);
    bus.emit('banner', 'The marsh answers', 'Stay near the drum. Leave each mark at the last moment', 'storm');
  }
  private strike(x: number, z: number, r: number, delay: number) {
    const { g } = this;
    const p = g.player;
    const at = new THREE.Vector3(x, g.world.ground(x, z, p.pos.y + 3), z);
    const high = g.vfx.skyMark(at, p.pos, r, delay, '#9fc4ff');
    g.later(delay, () => {
      const run = this.storm;
      if (!run) return;
      g.vfx.bolt(B.set(x + rnd.range(-14, 14), Math.max(at.y, p.pos.y) + 75, z + rnd.range(-14, 14)), at, '#b9d4ff', 1, 0.36);
      g.vfx.ring(A.copy(at).setY(at.y + 0.2), '#d8e6ff', r * 1.6, 0.45);
      g.audio.play('thunder');
      g.sky.flash = 0.4;
      g.shake = Math.max(g.shake, 0.45);
      const d = Math.hypot(p.pos.x - x, p.pos.z - z);
      if (high) g.vfx.ring(A.copy(at).setY(p.pos.y), '#d8e6ff', r * 1.4, 0.4);
      if (d < r) p.hurt(g.state.maxHp * 0.13, at);
      else if (d < r + 5 && p.alive) {
        // Standing close is what tempers the body.
        run.read++;
        g.state.gainQi(g.state.need * 0.012);
        g.vfx.burst(A.copy(p.pos).setY(p.pos.y + 1), '#b9d4ff', { n: 14, implode: true, spread: 3, life: 0.5, size: 0.24 });
      }
    });
  }
  private weather(dt: number) {
    const { g, storm } = this;
    if (!storm) return;
    const p = g.player;
    const gone = !p.alive || Math.hypot(p.pos.x - SPOTS.drum.x, p.pos.z - SPOTS.drum.z) > 60;
    if (gone) {
      this.storm = null;
      this.ready.drum = g.state.s.play + AGAIN;
      g.sky.stormTarget = 0;
      if (p.alive) bus.emit('toast', `The storm lets you go. The drum can be beaten again in ${span(AGAIN)}`, 'info');
      return;
    }
    storm.next -= dt;
    if (storm.next > 0) return;
    if (storm.left > 0) {
      storm.left--;
      storm.next = 0.95 + rnd.range(0, 0.35);
      const lead = rnd.range(0, 0.6);
      this.strike(p.pos.x + p.vel.x * lead, p.pos.z + p.vel.z * lead, 3.2, 1.05);
      if (storm.left % 3 === 0) this.strike(p.pos.x + rnd.range(-8, 8), p.pos.z + rnd.range(-8, 8), 3, 1.2);
      if (!storm.left) storm.next = 2.4;
      return;
    }
    const { read } = storm;
    this.storm = null;
    this.ready.drum = g.state.s.play + REST.drum;
    g.sky.stormTarget = 0;
    const first = !this.did('drum');
    this.deed('drum');
    const stones = 40 + read * (6 + g.state.level * 2);
    g.state.add('stone', stones);
    g.state.gainQi(g.state.need * 0.06);
    if (first) g.state.add('skyjade', 1);
    g.audio.play('realm');
    g.vfx.beam(p.pos, '#b9d4ff', 3, 60, 2);
    bus.emit('banner', 'Tempered', `${read} bolts passed within reach of you, and you let them`, 'good');
    g.state.save();
  }

  // The tomb -----------------------------------------------------------------------------
  private challenge() {
    const { g } = this;
    if (this.resting('tomb', 'The swords are quiet for now')) return;
    if (g.state.level < 6) {
      bus.emit('toast', 'It will not move. Come back stronger', 'warn');
      g.audio.play('deny');
      return;
    }
    this.trial = { wave: 0, foes: [], rest: 2.2 };
    g.audio.play('roar');
    g.shake = 0.5;
    g.vfx.ring(A.set(SPOTS.tomb.x, g.player.pos.y + 0.4, SPOTS.tomb.z), '#9fe0ff', 40, 1.6);
    bus.emit('banner', 'The swords remember', 'Three times they will stand up. Put them down again', 'bad');
  }
  private duel(dt: number) {
    const { g, trial: t } = this;
    if (!t) return;
    const p = g.player;
    if (!p.alive || Math.hypot(p.pos.x - SPOTS.tomb.x, p.pos.z - SPOTS.tomb.z) > 90) {
      for (const e of t.foes) e.banish();
      this.trial = null;
      this.ready.tomb = g.state.s.play + AGAIN;
      if (p.alive) bus.emit('toast', `Ten thousand swords watch you go. They will stand up again in ${span(AGAIN)}`, 'info');
      return;
    }
    if (t.foes.some((e) => !e.dead)) return;
    t.rest -= dt;
    if (t.rest > 0) return;
    if (t.wave === 3) return this.won();
    t.wave++;
    t.rest = 1.6;
    const n = [2, 3, 4][t.wave - 1];
    const lv = Math.max(6, g.state.level - 1 + (t.wave === 3 ? 1 : 0));
    t.foes = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU + t.wave;
      const e = g.enemies.spawn('wraith', lv, SPOTS.tomb.x + Math.cos(a) * 15, SPOTS.tomb.z + Math.sin(a) * 15);
      e.st = 'chase';
      e.own = true;
      g.vfx.beam(e.pos, '#9fe0ff', 1.2, 16, 0.9);
      return e;
    });
    g.audio.play('array');
    bus.emit('toast', t.wave === 3 ? 'The last of them' : `They rise. ${3 - t.wave} more to come`, 'warn');
  }
  private won() {
    const { g } = this;
    this.trial = null;
    this.ready.tomb = g.state.s.play + REST.tomb;
    const first = !this.did('tomb');
    this.deed('tomb');
    const lv = g.state.level;
    g.state.add('ore', 10 + Math.floor(lv / 2));
    g.state.add('stone', 60 + lv * 16);
    if (first) g.state.add('skyjade', 2);
    g.audio.play('realm');
    g.vfx.beam(A.set(SPOTS.tomb.x, g.world.hf.at(SPOTS.tomb.x, SPOTS.tomb.z), SPOTS.tomb.z), '#9fe0ff', 6, 90, 2.6);
    bus.emit('banner', 'The tomb approves', 'It gives you iron from swords that have finished arguing', 'gold');
    g.state.save();
  }

  /** Buys a berth on a sky ship. The voyage takes the best part of a day. */
  sail(id: string) {
    const { g } = this;
    const berth = PASSAGES.find((q) => q[0] === id);
    const why = g.realm.blood.mine ? 'No captain takes somebody whom Heaven hunts' : g.realm.blood.hot ? 'Not in the middle of a fight' : '';
    if (why) {
      bus.emit('toast', why, 'warn');
      return false;
    }
    if (!berth || !g.state.pay({ stone: berth[1] })) return false;
    // In the shared world there is one sun for everybody, and it waits for nobody's voyage.
    if (!g.realm.on) g.sky.time = (g.sky.time + 0.4) % 1;
    const s = SHRINES.find((q) => q.id === id)!;
    g.player.sit(false);
    g.player.teleport(s.x + 2.6, s.z + 2.6, s.sky ? s.sky + 6 : 0);
    g.audio.play('fly');
    bus.emit('banner', s.name, 'The ship puts you ashore and does not wait', 'gold');
    return true;
  }

  // Every frame --------------------------------------------------------------------------------
  update(dt: number) {
    this.weather(dt);
    this.duel(dt);
    this.mood(dt);
    this.ground();
    this.bubbles(dt);
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 0.5;
    const { g } = this;
    const p = g.player.pos;
    const s = g.state.s;
    for (const w of WONDERS) {
      if (s.found.includes(w.id) || Math.hypot(p.x - w.x, p.z - w.z) > w.r || (w.y !== undefined && p.y < w.y) || (w.low !== undefined && p.y > w.low)) continue;
      s.found.push(w.id);
      for (const [id, n] of w.gift) g.state.add(id, n);
      g.audio.play('stage');
      g.vfx.beam(p, '#ffe6a8', 2, 40, 1.8);
      bus.emit('banner', w.name, w.lore, 'gold');
      bus.emit('wonder', w.id);
      if (s.found.length === WONDERS.length) {
        g.state.add('skyjade', 10);
        bus.emit('banner', 'Nothing left unseen', 'Every wonder under the ninefold sky, and one traveller who saw them all', 'gold');
      }
      g.state.save();
      break;
    }
    if (g.player.mode === 'sit' && !this.did('bathed') && poolAt(p.x, p.y, p.z)) {
      this.deed('bathed');
      bus.emit('toast', 'The water is exactly as warm as you are', 'good');
    }
    if (g.player.mode === 'sit' && !this.did('soaked') && bathAt(p)) {
      this.deed('soaked');
      bus.emit('toast', 'Snow on your hair, and not one thing left to worry about', 'good');
    }
    if (!this.did('summit') && p.y > PILLAR.h + 108 && Math.hypot(p.x - PILLAR.x, p.z - PILLAR.z) < 18) {
      this.deed('summit');
      bus.emit('toast', 'From here you can see where the rest of it went', 'good');
    }
  }
  /** Air rises from the great clams, for whoever comes down without gills. */
  private bubbles(dt: number) {
    const { g } = this;
    g.world.seacourt.taken = this.did('tide');
    if (g.player.pos.y > 34 || g.player.mode !== 'swim') return;
    for (const [x, z, k] of g.world.seacourt.clams(g.player.pos, 34)) if (rnd.chance(dt * 7)) g.vfx.mote(x + rnd.range(-0.9, 0.9) * k, g.world.hf.at(x, z) + 0.8 * k, z + rnd.range(-0.9, 0.9) * k, '#e2faff', rnd.range(0.05, 0.16), 5, rnd.range(1.1, 1.9));
  }
  /** Geysers: heard before they are seen, and felt in the knees. */
  private ground() {
    const { g } = this;
    const [was, now] = [this.clock, U.uTime.value];
    this.clock = now;
    if (now - was > 0 && now - was < 1) geysersNear(g.player.pos, was, now, (what, q, d) => {
      if (what === 'swell' ? d < 40 : d < 220) g.audio.play(what === 'swell' ? 'rumble' : d < 90 ? 'geyser' : 'far-geyser');
      if (what === 'burst' && d < 55) g.shake = Math.max(g.shake, 0.32 * (1 - d / 55));
    });
  }
  /** Drifting things and distant thunder, each where it belongs. */
  private mood(dt: number) {
    const { g } = this;
    const { felt, hf } = g.world;
    const p = g.player.pos;
    const f = (id: string) => felt[id] ?? 0;
    const at = (r: number) => [p.x + rnd.range(-r, r), p.z + rnd.range(-r, r)] as const;
    const drift = (id: string, rate: number, color: string, y: [number, number], vy: number, size: number, life: number) => {
      if (f(id) < 0.2 || !rnd.chance(dt * rate * f(id))) return;
      const [x, z] = at(16);
      g.vfx.mote(x, Math.max(p.y, hf.at(x, z)) + rnd.range(...y), z, color, size, life, vy);
    };
    drift('ghost', 9, '#8ff5dc', [0.2, 1.6], 0.35, 0.22, 3.2);
    drift('sun', 8, '#ffd27a', [0.4, 5], 0.25, 0.16, 3);
    drift('peach', 9, '#ffc4d4', [3, 7], -1, 0.17, 4);
    drift('jade', 5, '#e8fff6', [0.2, 2], 0.6, 0.3, 2.2);
    drift('heaven', 16, '#ffffff', [4, 9], -1.5, 0.12, 4);
    drift('blade', 4, '#a8d4ff', [0.2, 1.4], 0.5, 0.14, 2.4);
    // The storm over the marsh never moves and never stops.
    this.next -= dt;
    if (this.next > 0 || f('marsh') < 0.1 || this.storm) return;
    this.next = rnd.range(2.2, 6.5);
    const [x, z] = rnd.pick(MASTS);
    const top = Math.max(hf.at(x, z), 39.2) + 11.2;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d > 420) return;
    g.vfx.bolt(A.set(x + rnd.range(-26, 26), top + 130, z + rnd.range(-26, 26)), B.set(x, top, z), '#b9d4ff', 0.6 + d * 0.004, 0.34);
    g.vfx.burst(B, '#cfe0ff', { n: 14, speed: 7, up: 2, size: 0.3, life: 0.5 });
    g.sky.flash = Math.max(g.sky.flash, 0.22 * f('marsh'));
    // Sound comes after light.
    g.later(d / 340, () => g.audio.play(d < 70 ? 'thunder' : 'rumble'));
  }
}
