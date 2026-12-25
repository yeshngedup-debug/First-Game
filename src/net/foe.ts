import * as THREE from 'three';
import { clamp } from '../core/math';
import type { Game } from '../game';
import type { Enemy } from '../systems/enemies';
import type { Fellow } from './fellow';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
/** What one plain cut takes from another player, as a part of the whole. */
const CUT = 0.032;

/** Another player, seen as the hero's arts see a beast: whatever finds beasts finds them too. */
export abstract class Foe {
  kind = 'rival';
  radius = 0.45;
  scale = 1;
  boss = null;
  goal = null;
  invader = false;
  lent = false;
  open = 0;
  footing = 0;
  thin = 0;
  t = 0;
  pace = 1;
  st = 'chase';
  maxHp = 1;
  def = { body: 'cultivator', flying: false, demon: false, hp: 1, atk: 1 };
  constructor(protected g: Game) {}
  abstract get who(): Fellow | undefined;
  abstract get pos(): THREE.Vector3;
  abstract get dead(): boolean;
  /** Their blow has been turned back on them. */
  abstract turn(): void;
  /** Sends a blow on its way. Gives how much it takes, or nothing if it may not land. */
  protected abstract land(part: number, flags: number): number;
  /** The same one, where a beast is asked for. */
  get beast() {
    return this as unknown as Enemy;
  }
  get name() {
    return this.who?.card?.name ?? '';
  }
  get lv() {
    return this.who?.card?.level ?? 0;
  }
  get hp() {
    return clamp(this.who?.hp ?? 1);
  }
  get top() {
    return this.pos.y + 1.9;
  }
  center(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + 1.05);
  }
  room() {
    return 0;
  }
  chill() {}
  pull() {}
  hurt(dmg: number, from: THREE.Vector3, crit = false, heavy = false, way?: THREE.Vector3) {
    if (this.dead) return;
    const { g } = this;
    const part = this.land(Math.round(Math.min(0.2, (dmg / g.state.atk) * CUT) * 1e4) / 1e4, Number(heavy) + 2 * Number(crit));
    if (!part) return;
    this.center(A);
    B.copy(this.pos).sub(from).setY(0).normalize();
    g.ui.number(A.clone().setY(this.top), `${Math.max(1, Math.round(part * 100))}%`, crit ? 'crit' : 'dmg');
    g.audio.play(crit ? 'crit' : 'hit');
    A.addScaledVector(B, -0.3);
    if (way) B.add(way);
    g.vfx.sparks(A, B.setY(B.y + 0.35), '#ffe0a0', { n: heavy ? 14 : 8, speed: 11, cone: 0.42, size: 0.022, life: 0.36 });
    g.vfx.stroke.star(A, heavy ? 1.1 : 0.7, '#ffe0a0', 0.17);
    this.who?.shake(B);
  }
}
