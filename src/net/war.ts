import * as THREE from 'three';
import { clamp, rnd } from '../core/math';
import { bus } from '../core/state';
import { ITEMS } from '../data/content';
import { CUT, heartAt, MUSTER, NEAR, RATE, STAKE, type Fray } from '../data/war';
import type { Game } from '../game';
import { GATE, haven, SHRINES } from '../world/layout';
import type { Fellow } from './fellow';
import { Foe } from './foe';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const RED = '#ff5a44';
const JADE = '#8ff5df';

/** The heart of the other side, seen as the hero's arts see a beast. */
class Bastion extends Foe {
  kind = 'heart';
  /** The shell round the crystal takes the blows. */
  radius = 7.4;
  pos = new THREE.Vector3();
  maxHp = 1;
  private fuel = RATE;
  private at = 0;
  constructor(g: Game, private war: Wars) {
    super(g);
  }
  get who() {
    return undefined;
  }
  get dead() {
    return this.war.mine?.s !== 'battle' || this.war.side !== 'a';
  }
  get name() {
    return 'Heart crystal';
  }
  get hp() {
    return this.war.mine?.hp ?? 0;
  }
  get lv() {
    return this.g.state.level;
  }
  get top() {
    return this.pos.y + 5.6;
  }
  center(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + 2.6);
  }
  turn() {}
  protected land() {
    return 0;
  }
  hurt(dmg: number, from: THREE.Vector3, crit = false, heavy = false) {
    const { g, war } = this;
    if (this.dead || g.player.pos.distanceTo(this.pos) > NEAR) return;
    // The realm believes nobody more than so much in a second, and no more is shown than counts.
    const now = performance.now();
    this.fuel = Math.min(RATE * 1.5, this.fuel + ((now - this.at) / 1000) * RATE);
    this.at = now;
    const n = Math.min(this.fuel, (dmg / g.state.atk) * CUT);
    // Where the blow meets the shell, or the crystal itself for whoever stands inside.
    B.copy(this.pos).sub(from).setY(0);
    const d = B.length();
    B.normalize();
    A.copy(this.pos).addScaledVector(B, d > this.radius ? -this.radius : -1.4).setY(g.player.pos.y + 1.3);
    const hit = A.clone();
    g.audio.play(heavy ? 'heavy' : 'hit');
    g.vfx.sparks(A, B.negate().setY(0.4), JADE, { n: heavy ? 18 : 9, speed: 10, cone: 0.7, size: 0.03, life: 0.5 });
    g.vfx.stroke.star(A, heavy ? 1.8 : 1.1, '#d8fff4', 0.17);
    if (heavy) g.vfx.ring(B.copy(this.pos).setY(this.pos.y + 0.4), JADE, 6, 0.5);
    if (n < 0.5) return;
    this.fuel -= n;
    g.ui.number(hit.setY(hit.y + 0.9), String(Math.round(n)), crit ? 'crit' : 'dmg');
    g.realm.send({ t: 'siege', k: 'hit', n: Math.round(n * 10) / 10 });
    war.struck = now;
  }
}

/** Wars between sects, as this player's game knows them. */
export class Wars {
  all: (Fray & { at: number })[] = [];
  struck = -1e9;
  private heart: Bastion;
  private far = 1e9;
  constructor(private g: Game) {
    this.heart = new Bastion(g, this);
  }
  /** The war the hero's own sect is in. */
  get mine() {
    const id = this.g.realm.me.sect?.id;
    return id ? (this.all.find((w) => w.a === id || w.b === id) ?? null) : null;
  }
  /** Attacking, or defending. */
  get side(): 'a' | 'b' | null {
    const w = this.mine;
    return w && (w.a === this.g.realm.me.sect?.id ? 'a' : 'b');
  }
  of(id: number) {
    return this.all.find((w) => w.a === id || w.b === id);
  }
  name(id: number) {
    return this.g.realm.lands.find((q) => q.id === id)?.name ?? 'Another sect';
  }
  left(w: { left: number; at: number }) {
    return Math.max(0, w.left - (performance.now() - w.at)) / 1000;
  }
  /** Where the heart hangs that is fought over. */
  ground(w: Fray) {
    return heartAt(w.palace ? null : (this.g.realm.lands.find((q) => q.id === w.b)?.at ?? null), w.palace);
  }
  /** Whether somebody stands on the other side of a battle just now. */
  foe(f: Fellow) {
    const w = this.mine;
    const id = f.card?.sect?.id;
    return !!w && w.s === 'battle' && !!id && id !== this.g.realm.me.sect?.id && (w.a === id || w.b === id);
  }
  /** Why somebody may not be struck in war, or nothing. */
  bar(f: Fellow) {
    const { pos } = this.g.player;
    const town = haven(pos.x, pos.z) ?? haven(f.pos.x, f.pos.z);
    return town ? `Nobody draws blood in ${town.name}` : '';
  }
  /** Where the hero joins the fight, and rises again after falling in it: the defenders at their heart, the attackers before the gate. */
  post() {
    const w = this.mine;
    const at = w && this.ground(w);
    if (!w || !at) return null;
    const [a, r] = [rnd.range(0, 6.28), rnd.range(0, 4)];
    const near = (x: number, z: number, y: number) => ({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y });
    if (this.side === 'b') return near(at.x, at.z - 9, at.h + 3);
    if (w.palace) {
      const q = SHRINES.find((s) => s.id === 'palace')!;
      return near(q.x + 6, q.z + 4, q.sky! + 6);
    }
    const ground = this.g.realm.lands.find((q) => q.id === w.b)!.at!;
    const [x, z] = [ground.x + GATE[0] + Math.sin(GATE[2]) * 46, ground.z + GATE[1] + Math.cos(GATE[2]) * 46];
    return near(x, z, this.g.world.hf.at(x, z) + 3);
  }
  /** Turns the hero, and the eye, to where the fight is. */
  face() {
    const w = this.mine;
    const at = w && this.ground(w);
    const { player, cam } = this.g;
    if (!at || this.side === 'b') return;
    player.yaw = cam.yaw = Math.atan2(at.x - player.pos.x, at.z - player.pos.z);
    cam.pitch = 0.2;
  }
  /** What the hero's blows can find besides people. */
  targets() {
    const w = this.mine;
    if (!w || w.s !== 'battle' || this.side !== 'a') return [];
    const at = this.ground(w);
    if (!at) return [];
    this.heart.pos.set(at.x, at.h, at.z);
    return this.g.player.pos.distanceTo(this.heart.pos) < NEAR ? [this.heart.beast] : [];
  }
  /** Lays down the stake and sends word. */
  declare(id: number, palace: boolean) {
    const { realm, state, audio } = this.g;
    const paid = Math.max(0, STAKE - (realm.sect?.chest.stone ?? 0));
    if (paid && !state.pay({ stone: paid })) return audio.play('deny');
    realm.send({ t: 'siege', k: 'declare', id, palace, paid });
  }

  told(l: Fray[]) {
    const at = performance.now();
    this.all = l.map((w) => ({ ...w, at }));
  }
  hear(m: any) {
    const { g } = this;
    const id = g.realm.me.sect?.id;
    const ours = !!id && (m.a === id || m.b === id || m.w?.a === id || m.w?.b === id);
    if (!g.started) return;
    switch (m.k) {
      case 'declare': {
        if (!ours) return;
        const attack = m.w.a === id;
        for (let i = 0; i < 3; i++) g.later(i * 0.6, () => g.audio.play('gong'));
        bus.emit('banner', attack ? `War on ${m.b}` : `${m.a} declares war on you`, `${m.w.palace ? 'They fight for the Sky Palace. ' : ''}${attack ? 'In two minutes you may strike at their heart crystal' : 'In two minutes they come for your heart crystal'}`, 'doom');
        return;
      }
      case 'start':
        if (!ours) return;
        g.audio.play('gong');
        g.audio.play('thunder');
        g.shake = Math.max(g.shake, 0.4);
        bus.emit('banner', 'The war has begun', m.w.a === id ? `Break the heart of ${m.b} within ten minutes` : `Hold your heart for ten minutes against ${m.a}`, 'doom');
        return;
      case 'fell': {
        const p = g.realm.at(m.id);
        if (p) {
          g.vfx.beam(p, RED, 1.6, 30, 1.4);
          g.vfx.burst(A.copy(p).setY(p.y + 1), RED, { n: 26, speed: 7, up: 4, size: 0.3, life: 1 });
        }
        if (ours) g.ui.society.line({ c: 'news', x: `${m.name} has brought down ${m.who}`, tone: 'warn' });
        return;
      }
      case 'claim': {
        const at = heartAt(null, true)!;
        if (A.set(at.x, at.h, at.z).distanceTo(g.player.pos) < 400) {
          g.vfx.beam(A.clone(), '#ffe2a0', 5, 160, 4);
          for (let i = 0; i < 4; i++) g.later(i * 0.25, () => g.vfx.ring(A.set(at.x, at.h + 0.4, at.z), i % 2 ? JADE : '#ffe2a0', 12 + i * 7, 1.2));
        }
        if (m.id !== id) return;
        g.audio.play('realm');
        bus.emit('banner', 'The Sky Palace is yours', `${m.name} lives above the clouds now, until another sect takes it in war`, 'gold');
        return;
      }
      case 'end': {
        const at = m.palace ? heartAt(null, true) : heartAt(g.realm.lands.find((q) => q.id === m.b)?.at ?? null, false);
        if (at && m.won) {
          const p = A.set(at.x, at.h + 3, at.z).clone();
          if (p.distanceTo(g.player.pos) < 400) {
            g.vfx.beam(p, JADE, 4, 120, 2.6);
            g.vfx.burst(p, JADE, { n: 120, speed: 16, up: 8, size: 0.5, life: 2 });
            for (let i = 0; i < 3; i++) g.later(i * 0.2, () => g.vfx.ring(B.copy(p).setY(at.h + 0.4), '#d8fff4', 12 + i * 9, 1.1));
            g.audio.play('blast');
            g.shake = Math.max(g.shake, 0.8);
          }
        }
        if (!ours) return;
        const won = (m.a === id) === m.won;
        const goods = Object.entries(m.took as Record<string, number>).filter(([i]) => i in ITEMS).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, n]) => `${n} ${ITEMS[i].name}`).join(', ');
        const say = won
          ? [m.palace && m.won ? 'The Sky Palace is yours now' : m.won ? `Their heart is broken${goods ? `, and you carry off ${goods}` : ''}` : m.why ? `Won: ${m.why}` : 'Your heart has held', m.glory ? 'Your sect has won glory' : ''].filter(Boolean).join('. ')
          : m.won ? (m.palace ? `${m.win} lives in the Sky Palace now` : `${m.win} has broken your heart crystal${goods ? ` and taken ${goods}` : ''}. One of your halls needs repair`) : 'You could not break them. The stake is theirs';
        g.audio.play(won ? 'realm' : 'gong');
        bus.emit('banner', won ? 'Your sect has won the war' : 'Your sect has lost the war', say, won ? 'gold' : 'doom');
      }
    }
  }
  clear() {
    this.all = [];
    this.g.world?.skyseat?.heart.guard(null);
  }

  update() {
    const { g } = this;
    // Every heart that is fought over shows how much of its strength is left.
    const { skyseat, grounds } = g.world;
    const seen = new Map(this.all.filter((w) => w.s === 'battle').map((w) => {
      const at = g.realm.lands.find((q) => q.id === w.b)?.at;
      return [w.palace ? 'palace' : at ? `${at.x} ${at.z}` : '', w.hp];
    }));
    skyseat?.heart.guard(seen.get('palace') ?? null);
    for (const q of grounds.values()) {
      const hp = seen.get(`${q.at.x} ${q.at.z}`);
      if (hp !== undefined) q.heart.guard(hp);
      else if (q !== g.world.sectland || !g.invasion.fighting) q.heart.guard(null);
    }
    const w = this.mine;
    const at = w && this.ground(w);
    this.far = at ? A.set(at.x, at.h, at.z).distanceTo(g.player.pos) : 1e9;
  }
  /** What stands under the clouds of war at the top of the screen. */
  sign() {
    const w = this.mine;
    if (!w) return null;
    const a = this.side === 'a';
    const other = this.name(a ? w.b : w.a);
    const left = this.left(w);
    if (w.s === 'muster') return { title: a ? `War on ${other}` : `${other} attacks`, share: clamp((left * 1000) / MUSTER), left, under: this.far > 130 ? '{home} Go to the battle' : 'Make ready' };
    return { title: a ? `Heart of ${other}` : 'Your heart crystal', share: w.hp, left, under: this.far > 130 ? '{home} Go to the battle' : `Brought down: ${a ? w.ka : w.kb} of theirs, ${a ? w.kb : w.ka} of yours` };
  }
}
