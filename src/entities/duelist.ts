import type { Body, Move } from '../data/content';
import { CHAINS } from '../data/arts';
import { clamp } from '../core/math';
import type { BeastAnim, EnemyModel } from './beasts';
import { Humanoid, type ActName } from './humanoid';
import { lookOf } from './looks';
import type { Arm } from './parts';
import { Garb } from './garb';

/** Which gesture a blow is made with, and how far through it the blow falls. */
type Turn = [name: ActName, at: number];
/** The blows of each weapon that do for the moves of a beast: a cut round about, a thrust, and the heavy one at the end. */
function turnsOf(arm: Arm): Record<Move, Turn[]> {
  const all = CHAINS[arm].map((b): Turn => [b.act, b.hits[0]]);
  const form = (...f: (string | undefined)[]) => CHAINS[arm].flatMap((b, i) => (f.includes(b.way) ? [all[i]] : []));
  const last = [all[all.length - 1]], cuts = form(undefined), round = form('round'), thrust = form('point', 'cone');
  const or = (...l: Turn[][]) => l.find((q) => q.length)!;
  return {
    bite: or(cuts, all), sweep: or(cuts, all), slam: last, charge: or(thrust, last), hook: last, whirl: or(round, last),
    bolt: arm === 'bow' || arm === 'flute' ? all : [['cast', 0.45]], leap: [['stoop', 0.3]], dive: [['stoop', 0.3]], storm: [['summon', 0.4]], raise: [['summon', 0.4]],
  };
}

/** Somebody who has walked the path as far as the hero, with a weapon in hand and manners: whoever is beaten bows, and is gone. */
export class Duelist implements EnemyModel {
  body: Body = 'duelist';
  private human: Humanoid;
  private turns: Record<Move, Turn[]>;
  private n = 0;
  private was = '';
  private turn: Turn = ['slash1', 0.4];
  rig;
  constructor(who: number, arms: string) {
    this.human = new Humanoid(lookOf(who > 3, who & 3), arms);
    this.human.draw(true);
    this.rig = this.human.rig;
    this.turns = turnsOf(this.human.arm ?? 'sword');
    const ready = this.rig.onReset;
    this.rig.onReset = () => {
      ready?.();
      this.human.draw(true);
      this.was = '';
    };
  }
  /** Clothes of a colour, and what goes with them. */
  dress(cloth?: [string, number], code = '') {
    const g = new Garb(this.human.rig);
    g.wear(code);
    if (cloth) g.tint(...cloth);
  }
  animate(dt: number, a: BeastAnim) {
    const h = this.human;
    if (a.state === 'dead') return h.animate(dt, { mode: 'ground', speed: 0, act: { name: 'bow', t: clamp(a.t || (this.gone += dt / 1.7)) }, ground: a.ground });
    this.gone = 0;
    if (a.state === 'windup' || a.state === 'strike') {
      const k = (a.move ?? 'sweep') as Move;
      if (a.state === 'windup' && this.was !== 'windup') this.turn = this.turns[k][this.n++ % this.turns[k].length];
      this.was = a.state;
      const [name, at] = this.turn, t = a.state === 'windup' ? a.t * at * 0.94 : at * 0.94 + (1 - at * 0.94) * a.t;
      // A whirling cut goes round for as long as it lasts.
      const spun = k === 'whirl' && a.state === 'strike' ? at * 0.94 + (((a.t * 3) % 1) * (0.92 - at * 0.94)) : t;
      h.animate(dt, { mode: (a.hop ?? 0) > 0.25 ? 'air' : 'ground', vy: 0, speed: a.speed, act: { name, t: Math.min(0.999, spun) }, ground: a.ground });
      this.rig.bones.hips.position.y += a.hop ?? 0;
      return;
    }
    this.was = a.state;
    h.animate(dt, { mode: 'ground', speed: a.speed, act: a.state === 'hurt' ? { name: 'hurt', t: a.t } : null, ground: a.ground });
  }
  private gone = 0;
}
