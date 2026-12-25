import * as THREE from 'three';
import { bus } from '../core/state';
import { clamp, rnd, TAU } from '../core/math';
import type { Game } from '../game';
import { Foe } from './foe';

const A = new THREE.Vector3();

/** The other one in a duel. Both hold back to the same measure, whatever their realms. */
class Rival extends Foe {
  constructor(g: Game, private duel: Duel) {
    super(g);
  }
  get who() {
    return this.g.realm.fellows.map.get(this.duel.id);
  }
  get pos() {
    return this.who?.pos ?? this.duel.at;
  }
  get dead() {
    return this.duel.done || !this.who?.alive;
  }
  turn() {
    this.g.realm.send({ t: 'spar', k: 'hit', a: [-1] });
  }
  protected land(part: number, flags: number) {
    if (this.duel.wait > 0) return 0;
    this.g.realm.send({ t: 'spar', k: 'hit', a: [part, flags] });
    return part;
  }
}

/** Two cultivators measure themselves against each other in a ring of light. Nobody dies of it. */
export class Duel {
  id: number;
  at: THREE.Vector3;
  r: number;
  /** Seconds until it begins. */
  wait: number;
  hp = 1;
  done = false;
  rival: Rival;
  private out = 0;
  private spark = 0;

  constructor(private g: Game, m: { with: number; at: [number, number, number]; r: number; wait: number }) {
    this.id = m.with;
    this.at = new THREE.Vector3(...m.at);
    this.r = m.r;
    this.wait = m.wait;
    this.rival = new Rival(g, this);
    g.player.sit(false);
    g.audio.play('gong');
    bus.emit('banner', `Duel with ${this.rival.name}`, 'Stay inside the ring of light. Nobody dies here.', 'gold');
  }
  /** A blow of the other has arrived. Dodging, guarding and turning it work as against any other. */
  struck(a: number[]) {
    const { g } = this;
    if (this.done || !Array.isArray(a) || !Number.isFinite(a[0])) return;
    const who = this.rival.who;
    if (a[0] < 0) return who && g.player.stagger(who.pos);
    if (!who || this.wait > 0 || !g.player.alive) return;
    g.player.hurt(clamp(a[0], 0, 0.2) * g.state.maxHp, who.pos, true);
  }
  /** So much of the hero's strength for this duel is gone. */
  lose(part: number) {
    this.hp = Math.max(0, this.hp - part);
    if (this.hp <= 0 && !this.done) this.yield('beaten');
  }
  private yield(why: 'beaten' | 'far') {
    this.done = true;
    this.g.realm.send({ t: 'spar', k: 'end', why });
  }
  update(dt: number) {
    const { g } = this;
    if (this.done) return;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) {
        g.audio.play('parry');
        g.vfx.ring(A.copy(this.at).setY(this.at.y + 0.4), '#ffe2a0', this.r, 0.8);
        bus.emit('toast', 'Begin', 'good');
      }
    }
    if (!g.player.alive) return this.yield('beaten');
    const far = Math.hypot(g.player.pos.x - this.at.x, g.player.pos.z - this.at.z) > this.r;
    this.out = far ? this.out + dt : 0;
    if (far && Math.floor(this.out / 0.8) > Math.floor((this.out - dt) / 0.8)) bus.emit('toast', 'Back into the ring', 'warn');
    if (this.out > 3.5) return this.yield('far');
    // The ring: lights that rise where the ground ends for the two of them.
    this.spark += dt * 70;
    while (this.spark > 1) {
      this.spark--;
      const a = rnd.range(0, TAU);
      const [x, z] = [this.at.x + Math.cos(a) * this.r, this.at.z + Math.sin(a) * this.r];
      g.vfx.mote(x, g.world.ground(x, z, this.at.y + 3) + 0.1, z, rnd.chance(0.3) ? '#fff2cc' : '#ffcf6a', rnd.range(0.14, 0.3), rnd.range(0.8, 1.5), rnd.range(0.5, 1.6));
    }
  }
  /** The realm has decided. */
  end(won: boolean, why: string) {
    const { g } = this;
    const { name } = this.rival;
    this.stop();
    g.audio.play(won ? 'realm' : 'gong');
    const how = why === 'far' ? (won ? `${name} left the ring` : 'You left the ring') : why === 'left' ? `${name || 'The other'} has left the world` : won ? `${name} bows to you` : `${name} was the better one today`;
    bus.emit('banner', won ? 'You have won the duel' : 'You have lost the duel', how, won ? 'gold' : 'info');
    if (won) g.vfx.beam(g.player.pos, '#ffe2a0', 1.6, 24, 1.4);
    g.player.salute('bow');
  }
  stop() {
    const { g } = this;
    this.done = true;
    if (g.player.lock === this.rival.beast) g.player.lock = null;
    if (g.realm.duel === this) g.realm.duel = null;
  }
}
