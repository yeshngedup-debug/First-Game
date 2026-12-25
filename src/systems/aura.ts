import * as THREE from 'three';
import { clamp, damp, rnd, smooth } from '../core/math';
import type { Humanoid } from '../entities/humanoid';
import { flightOf, type Mount } from '../entities/mounts';
import type { Arm } from '../entities/parts';
import { edgeOf } from '../entities/styles';
import type { Game } from '../game';
import { StrokeFx } from './strokefx';
import { Trail } from './trail';

const [A, B, C] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
/** How far the light of a cut goes on beyond the steel, and how wide the fire of gathered qi stands around it. */
const BEYOND: Partial<Record<Arm, number>> = { sabre: 0.32, spear: 0.3, fist: 0.3, twin: 0.22, fan: 0.34, flute: 0.3 };
const WIDE: Record<Arm, number> = { sword: 1, sabre: 1.9, spear: 1.3, fist: 2.1, twin: 0.9, fan: 3.2, flute: 0.8, bow: 0.8 };

export interface Doing {
  /** The movement and how far into it. */
  name?: string;
  t: number;
  /** If it is an art: when it is let go, and whether its qi gathers in the weapon at all. */
  at?: number;
  held?: boolean;
  /** Metres a second while riding through the air, or 0. */
  ride: number;
}

/** The light a weapon gives: along its edge as it cuts, all round it when qi gathers, and behind whoever rides on it. */
export class Aura {
  private edges: Trail[] = [];
  private wakes: Trail[] = [];
  private flames: THREE.Mesh[] = [];
  private heat = 0;
  private arm: Arm;
  private glow: string;

  constructor(private g: Game, private human: Humanoid, private hue: string, max = 0.95) {
    const { base, base2, tip, tip2, off, weapon } = human;
    this.glow = hue;
    this.arm = human.arm ?? 'sword';
    const hands = off ? 2 : 1;
    if (this.arm !== 'bow') for (let i = 0; i < hands; i++) this.edges.push(new Trail(this.arm === 'twin' ? 13 : 15, hue, max, true));
    for (let i = 0; i < (human.mount as Mount).ribbons; i++) this.wakes.push(new Trail(this.arm === 'fan' ? 34 : 26, hue, max * 0.64));
    [[weapon, base, tip], [off, base2, tip2]].slice(0, hands).forEach(([on, from, to]) => {
      const f = StrokeFx.flame(), high = to!.position.y - from!.position.y + 0.16;
      f.scale.set(WIDE[this.arm], high / 1.16, WIDE[this.arm]);
      f.position.y = from!.position.y - 0.08 - (0.13 * high) / 1.16;
      on!.add(f);
      this.flames.push(f);
    });
    g.scene.add(...this.edges.map((t) => t.mesh), ...this.wakes.map((t) => t.mesh));
  }
  /** What it shines in for the present movement. */
  shine(c: string) {
    if (c === this.glow) return;
    this.glow = c;
    for (const t of this.edges) t.color(c);
  }
  dispose() {
    for (const t of [...this.edges, ...this.wakes]) {
      t.mesh.removeFromParent();
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    for (const f of this.flames) {
      f.removeFromParent();
      f.geometry.dispose();
      (f.material as THREE.Material).dispose();
    }
    this.edges = [];
    this.wakes = [];
    this.flames = [];
  }

  /** Once the body stands where it is drawn. */
  update(dt: number, d: Doing) {
    const { human, arm } = this;
    const edge = d.name ? edgeOf(arm, d.name) : undefined;
    const on = edge ? smooth(edge[0], edge[0] + 0.05, d.t) * smooth(edge[1], edge[1] - 0.06, d.t) : 0;
    this.edges.forEach((t, i) => {
      (i ? human.base2 : human.base).getWorldPosition(A);
      (i ? human.tip2 : human.tip).getWorldPosition(B);
      B.addScaledVector(C.copy(B).sub(A).normalize(), (BEYOND[arm] ?? 0.22) * (d.at ? 1.7 : 1));
      t.update(dt, A, B, on);
    });
    // Gathered qi burns along the weapon, brightest as it is let go.
    const hot = !d.name || !human.weapon.visible ? 0 : d.at ? (d.t < d.at ? 0.15 + 0.85 * smooth(0, d.at * 0.8, d.t) : 1 - smooth(d.at + 0.08, Math.min(1, d.at + 0.4), d.t)) : edge ? 0.5 * smooth(0, 0.2, d.t) * smooth(1, 0.6, d.t) : 0;
    this.heat = damp(this.heat, hot, hot > this.heat ? 18 : 9, dt);
    for (const f of this.flames) this.g.vfx.stroke.heat(f, this.glow, this.heat * (d.at && !d.held ? 0.4 : 1));
    const k = d.ride > 0 ? clamp(d.ride / 20) : 0;
    this.wakes.forEach((t, i) => {
      (human.mount as Mount).ribbon(i, A, B);
      t.update(dt, A, B, k);
    });
    if (k > 0.1) this.ride(dt, flightOf(d.ride));
  }

  /** What each of them leaves in the sky. */
  private ride(dt: number, k: number) {
    const { vfx } = this.g;
    const { arm } = this;
    if (arm === 'sword' || !rnd.chance(dt * (10 + 34 * k))) return;
    const m = this.human.mount as Mount;
    m.ribbon(rnd.chance(0.5) ? m.ribbons - 1 : 0, A, B);
    A.lerp(B, Math.random());
    if (arm === 'sabre') vfx.puff(A.x, A.y, A.z, rnd.range(-1.4, 1.4), rnd.range(-0.4, 0.6), rnd.range(-1.4, 1.4), '#e8edf2', rnd.range(0.5, 1), 0.8, 2);
    else if (arm === 'fist') {
      vfx.puff(A.x + rnd.range(-0.5, 0.5), A.y, A.z + rnd.range(-0.5, 0.5), rnd.range(-0.8, 0.8), rnd.range(-0.5, 0.3), rnd.range(-0.8, 0.8), '#8e93a6', rnd.range(0.8, 1.4), 1, 2);
      if (rnd.chance(0.16)) this.spark(0.13);
    } else if (arm === 'spear') {
      vfx.mote(A.x, A.y, A.z, this.hue, 0.2, 0.7, 0.1);
      if (rnd.chance(0.14)) this.spark(0.09);
    } else if (arm === 'twin') vfx.flakes.fling(A, 'petal', '#ffb3c8', { n: 1, speed: 1, spread: 0.2, life: 1.8, swirl: 0.1 });
    else if (arm === 'fan') {
      vfx.burst(A, this.hue, { n: 1, speed: 1, size: 0.4, life: 0.5, grav: -0.6 });
      vfx.flakes.fling(A, 'ash', '#ffcf7a', { n: 1, speed: 1.2, spread: 0.2, life: 1.6, size: 0.07, grav: 0.1 });
    } else if (arm === 'flute') vfx.flakes.fling(A, 'snow', '#eef4ff', { n: 1, speed: 0.8, spread: 0.6, life: 2.2, size: 0.1, grav: 0.4 });
    else vfx.mote(A.x + rnd.range(-0.2, 0.2), A.y + rnd.range(-0.2, 0.2), A.z + rnd.range(-0.2, 0.2), rnd.chance(0.3) ? '#ffffff' : this.hue, rnd.range(0.12, 0.3), 1.1, 0.1);
  }
  private spark(w: number) {
    this.g.vfx.stroke.bolt(A, B.copy(A).add(C.set(rnd.range(-1.3, 1.3), rnd.range(-1.4, 0.3), rnd.range(-1.3, 1.3))), this.hue, w, 0.16);
  }
}
