import * as THREE from 'three';
import { clamp, damp, lerp, rnd, smooth, TAU } from '../core/math';
import { bus } from '../core/state';
import { ANSWER, gap, LAST, MOST, REACH } from '../data/blood';
import { ITEMS, REALMS, STAGES, WORTH } from '../data/content';
import type { Game } from '../game';
import type { Enemy } from '../systems/enemies';
import { haven } from '../world/layout';
import type { Fellow } from './fellow';
import { Foe } from './foe';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const RED = '#ff3a2c';
/** So long without a blow at anybody, and the blade is meant for beasts alone again. */
const QUIET = 90_000;
/** So long after a blow between players one is still in the middle of a fight. */
const HOT = 10_000;

/** Another player who may be struck in earnest. */
class Quarry extends Foe {
  constructor(g: Game, public who: Fellow, private blood: Blood) {
    super(g);
  }
  get pos() {
    return this.who.pos;
  }
  get dead() {
    return !this.who.alive || this.who.gone;
  }
  turn() {
    this.g.realm.send({ t: 'blow', to: this.who.id, a: [-1, 0] });
  }
  protected land(part: number, flags: number) {
    const { g, blood, who } = this;
    g.realm.send({ t: 'blow', to: who.id, a: [part, flags] });
    blood.struckOut(this);
    return Math.min(MOST, part * gap(g.state.level, this.lv, blood.marks.has(who.id) ? 1 : blood.mine ? -1 : 0));
  }
}

/** Somebody whom Heaven hunts, as everybody sees them. */
interface Prey {
  id: number;
  /** Thousandths of a second that were left at the moment `at`. */
  left: number;
  at: number;
  hp: number;
  pos: THREE.Vector3;
  /** Where the realm last saw them. */
  goal: THREE.Vector3;
  far: number;
  light: THREE.Mesh;
  bolt: number;
}
interface Fate {
  f: number;
  lose?: Record<string, number>;
  level?: number;
  qi?: number;
  by?: string;
  heir?: string;
  from?: string;
}

/** Killing among players, and the hunt for whoever does it too often. */
export class Blood {
  /** The blade is meant for other players too. */
  intent = false;
  /** Everybody whom Heaven hunts just now, this player perhaps among them. */
  marks = new Map<number, Prey>();
  /** Those whom a blow would find. */
  foes: Enemy[] = [];
  /** Whom this player fights just now. */
  facing: Quarry | null = null;
  private known = new Map<number, Quarry>();
  /** Who has struck this player, and when. */
  private anger = new Map<number, number>();
  private last = { id: 0, at: -1e9 };
  private struck = -1e9;
  private weary = -1e9;

  constructor(private g: Game) {}
  get mine() {
    return this.marks.get(this.g.realm.id);
  }
  /** In the middle of a fight with another player. */
  get hot() {
    return performance.now() - Math.max(this.struck, this.last.at, this.g.realm.wars.struck) < HOT;
  }
  private angry(id: number) {
    return performance.now() - (this.anger.get(id) ?? -1e9) < ANSWER;
  }
  left(q: Prey) {
    return Math.max(0, q.left - (performance.now() - q.at)) / 1000;
  }

  // Whom one may strike ----------------------------------------------------------------
  /** Why somebody may not be struck, or nothing. The server goes by the same rules, and has the last word. */
  bar(f: Fellow) {
    const { realm, player } = this.g;
    const { me } = realm, c = f.card;
    if (!c) return 'They have left the world';
    if (realm.mate(f.id)) return 'You travel together';
    if (me.dao?.id === f.id) return 'Your Dao partner';
    if (me.master?.id === f.id) return 'Your master';
    if (c.master?.id === me.id) return 'Your disciple';
    if (c.sect && c.sect.id === me.sect?.id) return 'You belong to one sect';
    if (realm.wars.foe(f)) return realm.wars.bar(f);
    if (this.marks.has(f.id) || this.angry(f.id)) return '';
    const town = haven(player.pos.x, player.pos.z) ?? haven(f.pos.x, f.pos.z);
    if (town) return `Nobody draws blood in ${town.name}`;
    if (c.shield) return 'Heaven shields them for a while';
    return c.away && !c.wild ? 'They are resting' : '';
  }
  /** Looks about for them, once a frame. */
  private look() {
    const { realm } = this.g;
    this.foes = [];
    for (const f of realm.fellows.map.values()) {
      if (!f.human || f.far > REACH || !(this.intent || this.marks.has(f.id) || this.angry(f.id) || realm.wars.foe(f)) || this.bar(f)) continue;
      let q = this.known.get(f.id);
      if (q?.who !== f) this.known.set(f.id, (q = new Quarry(this.g, f, this)));
      this.foes.push(q.beast);
    }
    this.foes.push(...realm.wars.targets());
    for (const [id, q] of this.known) if (!realm.fellows.map.has(id)) {
      this.known.delete(id);
      if (this.facing === q) this.facing = null;
    }
    const { facing } = this;
    if (facing && (facing.dead || facing.who.far > 60 || !this.hot)) this.facing = null;
    // Whoever is watched stands before the hero, even before the first blow.
    const { lock } = this.g.player;
    if (!this.facing && lock && lock instanceof Quarry && this.foes.includes(lock)) this.facing = lock as unknown as Quarry;
  }
  /** Whether a blow would find them now. */
  hunts(f: Fellow) {
    const q = this.known.get(f.id);
    return !!q && this.foes.includes(q.beast);
  }
  /** Bares the blade against players, or sheathes it. */
  bare(on = !this.intent, quiet = false) {
    const { g } = this;
    if (!g.realm.on || on === this.intent || (on && g.realm.duel)) return;
    this.intent = on;
    this.struck = Math.max(this.struck, on ? -1e9 : this.struck);
    this.weary = performance.now();
    if (quiet) return;
    g.audio.play(on ? 'heavy' : 'ui');
    if (!on) return bus.emit('toast', 'You fight only beasts and demons again', 'good');
    g.player.human.draw(true);
    g.vfx.ring(A.copy(g.player.pos).setY(g.player.pos.y + 0.2), RED, 4, 0.5);
    const town = haven(g.player.pos.x, g.player.pos.z);
    bus.emit('toast', town ? `You are out for blood, but nobody sheds any in ${town.name}` : 'You are out for blood. Your blows strike players too', 'bad');
  }
  /** Turns on somebody in the middle of a talk. */
  turnOn(f: Fellow) {
    this.bare(true);
    this.look();
    this.g.player.lock = this.known.get(f.id)?.beast ?? null;
  }
  struckOut(q: Quarry) {
    this.struck = this.weary = performance.now();
    this.facing = q;
  }

  // Being struck ------------------------------------------------------------------------
  hear(m: { by: number; a: number[] }) {
    const { g } = this;
    const [part] = m.a;
    const who = g.realm.fellows.map.get(m.by);
    if (!who || !Number.isFinite(part) || !g.player.alive || !g.started) return;
    if (part < 0) return g.player.stagger(who.pos);
    const fresh = !this.angry(m.by);
    const now = performance.now();
    this.anger.set(m.by, now);
    this.last = { id: m.by, at: now };
    if (fresh) {
      // From now on the hero's own blows find them too.
      this.look();
      bus.emit('toast', `${who.name} strikes at your life`, 'bad');
    }
    this.facing ??= this.known.get(m.by) ?? null;
    // Nothing moves in a window nobody looks at. That must not make its player untouchable.
    if (document.hidden) g.player.iframe = 0;
    g.player.hurt(clamp(part, 0, MOST) * g.state.maxHp, who.pos);
  }
  /** Whose blade it was, if the hero falls now. */
  slayer() {
    return performance.now() - this.last.at < LAST ? (this.g.realm.people.get(this.last.id)?.name ?? 'another cultivator') : '';
  }
  /** The hero has fallen to another player. What was carried until now is written down first. */
  fall() {
    this.last.at = -1e9;
    this.bare(false, true);
    this.g.state.save();
    this.g.realm.send({ t: 'slain' });
  }
  /** What a fall has cost or brought, as the realm has settled it. */
  fate(m: Fate) {
    const { g } = this;
    const { state, player } = g;
    const { s } = state;
    s.fate = m.f;
    const lose = Object.entries(m.lose ?? {}).filter(([i]) => i in ITEMS);
    for (const [i, n] of lose) s.items[i] = Math.max(0, state.count(i) - n);
    const say: string[] = [];
    if (lose.length) {
      const l = lose.sort((a, b) => (WORTH[b[0]] ?? 1) * b[1] - (WORTH[a[0]] ?? 1) * a[1]).map(([i, n]) => `${n} ${ITEMS[i].name}`);
      say.push(`Lost: ${l.slice(0, 4).join(', ')}${l.length > 4 ? ' and more' : ''}.`);
    }
    if (m.level !== undefined) {
      const was = s.realm, up = m.level > state.level;
      [s.realm, s.stage] = [m.level >> 2, m.level & 3];
      s.qi = Math.min(m.qi ?? 0, state.need);
      const now = `${REALMS[s.realm].name}, ${STAGES[s.stage]}`;
      if (up) {
        g.tribulation.glory(s.realm > was);
        bus.emit('banner', `The cultivation of ${m.from} is yours`, now, 'gold');
      } else {
        s.hp = Math.min(s.hp, state.maxHp);
        player.spirit = Math.min(player.spirit, state.maxSpirit);
        player.suit();
        say.push(`${m.heir} has taken your cultivation. You are back at ${now}.`);
      }
    }
    if (m.lose) g.ui.toll(say.join(' '));
    state.save();
  }

  // The hunt -----------------------------------------------------------------------------
  /** Heaven calls the hunt, or it is over. */
  doom(m: { k: 'begin' | 'slain' | 'over'; id: number; name: string; by?: number; who?: string; heir?: { id: number; name: string; level: number } | null }) {
    const { g } = this;
    if (!g.started) return;
    const me = m.id === g.realm.id;
    const at = g.realm.at(m.id);
    if (m.k === 'begin') {
      g.audio.play('gong');
      g.audio.play('thunder');
      g.later(0.5, () => g.audio.play('rumble'));
      g.shake = Math.max(g.shake, 0.5);
      g.sky.flash = Math.max(g.sky.flash, 0.3);
      if (me) bus.emit('banner', 'The Heavenly Dao hunts you', 'For ten minutes everybody sees where you are. Stay alive, or lose all you carry, and your realm to whoever is lower', 'doom');
      else bus.emit('banner', `The Heavenly Dao hunts ${m.name}`, 'Slay them within ten minutes. What they carry is yours, and so is their realm if it is higher', 'doom');
      return;
    }
    this.lift(m.id);
    if (m.k === 'over') {
      g.audio.play(me ? 'realm' : 'gong');
      if (me) g.vfx.beam(g.player.pos, '#ffe2a0', 2.4, 60, 2.4);
      return bus.emit('banner', me ? 'You have outlived the wrath of Heaven' : `${m.name} has outlived the wrath of Heaven`, me ? 'Your hands are clean again' : 'Their hands are clean again', 'gold');
    }
    if (at) {
      const from = at.clone();
      g.vfx.beam(from, RED, 5, 160, 2.6);
      g.vfx.beam(from, '#ffd98a', 2, 120, 3.4);
      for (let i = 0; i < 4; i++) g.later(i * 0.2, () => g.vfx.ring(A.copy(from).setY(from.y + 0.3), i % 2 ? '#ffd98a' : RED, 8 + i * 6, 0.9));
      g.vfx.burst(A.copy(from).setY(from.y + 1), '#ffb07a', { n: 90, speed: 12, up: 6, size: 0.42, life: 1.6 });
      // What they had become goes over to the one who takes it.
      const to = m.heir && g.realm.at(m.heir.id);
      if (to) for (let i = 0; i < 26; i++) g.later(0.4 + i * 0.05, () => {
        A.copy(from).lerp(to, i / 25);
        g.vfx.mote(A.x + rnd.range(-0.5, 0.5), A.y + 1.1 + Math.sin((i / 25) * Math.PI) * 2.6, A.z + rnd.range(-0.5, 0.5), i % 3 ? '#ffd98a' : '#fff4d8', 0.42, 0.9, 0.2);
      });
      if (from.distanceTo(g.player.pos) < 120) {
        g.audio.play('blast');
        g.shake = Math.max(g.shake, 0.6);
      }
    }
    g.audio.play('gong');
    if (!me && m.heir?.id !== g.realm.id) bus.emit('banner', `${m.name} has been slain`, m.heir ? `${m.who} brought them down. ${m.heir.name} rises to ${REALMS[m.heir.level >> 2].name}` : `${m.who} brought them down`, 'gold');
  }
  /** Where they are, once a second. */
  told(l: number[][]) {
    const { g } = this;
    for (const id of this.marks.keys()) if (!l.some((q) => q[0] === id)) this.lift(id);
    for (const [id, left, x, y, z, hp] of l) {
      let q = this.marks.get(id);
      if (!q) {
        const light = g.vfx.pillar(RED);
        light.visible = false;
        g.scene.add(light);
        this.marks.set(id, (q = { id, left, at: 0, hp, pos: new THREE.Vector3(x, y, z), goal: new THREE.Vector3(), far: 1e9, light, bolt: 1 }));
      }
      Object.assign(q, { left, at: performance.now(), hp });
      q.goal.set(x, y, z);
    }
  }
  private lift(id: number) {
    const q = this.marks.get(id);
    if (!q) return;
    this.marks.delete(id);
    q.light.removeFromParent();
    q.light.geometry.dispose();
    (q.light.material as THREE.Material).dispose();
  }
  /** Nothing is known any more: the line broke, or the hero has left. */
  clear() {
    for (const id of [...this.marks.keys()]) this.lift(id);
    this.foes = [];
    this.known.clear();
    this.facing = null;
    this.intent = false;
    if (this.g.sky) this.g.sky.wrath = 0;
  }

  update(dt: number) {
    const { g } = this;
    this.look();
    if (this.intent && performance.now() - this.weary > QUIET) this.bare(false);
    const p = g.player.pos;
    if (this.intent && g.player.alive && rnd.chance(dt * 16)) this.ember(p);
    let wrath = 0;
    for (const q of this.marks.values()) {
      const me = q.id === g.realm.id;
      const seen = g.realm.at(q.id);
      if (seen) q.pos.copy(seen);
      else q.pos.lerp(q.goal, 1 - Math.exp(-3 * dt));
      q.far = q.pos.distanceTo(p);
      wrath = Math.max(wrath, me ? 0.5 : 0.42 * smooth(220, 50, q.far));
      // A pillar of red light, as wide from afar as from near. Close by it steps back, and leaves the fight to be seen.
      const near = smooth(8, 70, q.far);
      const w = clamp(q.far * 0.011, 1.5, 30);
      q.light.visible = !me;
      q.light.position.copy(q.pos);
      q.light.scale.set(w, 1100, w);
      (q.light.material as THREE.ShaderMaterial).uniforms.uK.value = lerp(0.16, 1, near) * (0.88 + 0.12 * Math.sin(g.time * 2.3 + q.id));
      if (q.far < 90 && rnd.chance(dt * 22)) this.ember(q.pos);
      q.bolt -= dt;
      if (q.bolt > 0) continue;
      q.bolt = rnd.range(2.6, 6);
      const [a, r] = [rnd.range(0, TAU), rnd.range(4, 10)];
      A.set(q.pos.x + Math.cos(a) * r, 0, q.pos.z + Math.sin(a) * r);
      A.y = q.far < 400 ? g.world.ground(A.x, A.z, q.pos.y + 3) : q.pos.y;
      g.vfx.bolt(B.set(A.x + rnd.range(-18, 18), A.y + 95, A.z + rnd.range(-18, 18)), A, '#ff6a52', 0.9 + q.far * 0.004, 0.34);
      if (q.far > 140) continue;
      g.vfx.ring(A.setY(A.y + 0.2), '#ff8a6a', 4, 0.45);
      g.audio.play(q.far < 60 ? 'thunder' : 'rumble');
      g.sky.flash = Math.max(g.sky.flash, 0.14);
    }
    g.sky.wrath = damp(g.sky.wrath, wrath, 1, dt);
  }
  /** Red sparks that rise from whoever is out for blood. */
  ember(at: THREE.Vector3) {
    const [a, r] = [rnd.range(0, TAU), rnd.range(0.35, 1)];
    this.g.vfx.mote(at.x + Math.cos(a) * r, at.y + rnd.range(0.1, 1.5), at.z + Math.sin(a) * r, rnd.chance(0.4) ? '#ff8a5a' : RED, rnd.range(0.09, 0.17), 1, 1.3);
  }
}
