import * as THREE from 'three';
import { clamp, smooth } from '../core/math';
import { propMat } from '../world/materials';
import type { Kit } from '../world/models';
import type { Arm } from './parts';

/** Lays a weapon down: its point ahead, its flat to the sky. */
const LAID = new THREE.Euler(Math.PI / 2, 0, 0);
/** For what was made standing on its side: its x becomes up, and its length lies along the way. */
const KEELED = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
const e = new THREE.Euler();

/** What carries each kind of fighter through the air, and how it moves under them. */
export class Mount extends THREE.Group {
  /** Wings are worn on the back, so they are hung there and not under the feet. */
  readonly wings: THREE.Object3D[] = [];
  private parts: THREE.Object3D[] = [];
  /** The ends of each ribbon of light it leaves in the air, seen from the person. */
  private ends: [THREE.Vector3, THREE.Vector3][] = [];

  constructor(readonly arm: Arm, kit: Kit | null, piece: string, plain: () => THREE.Mesh) {
    super();
    const part = (name: string, scale: [number, number, number]) => {
      const p = kit?.pieces.get(name);
      const m = p ? new THREE.Mesh(p.geo, kit!.mat) : plain();
      if (p?.lit) m.add(new THREE.Mesh(p.lit, propMat));
      m.castShadow = true;
      m.scale.set(...scale);
      return m;
    };
    const end = (x0: number, x1: number, y: number, z: number) => this.ends.push([new THREE.Vector3(x0, y, z), new THREE.Vector3(x1, y, z)]);
    const add = (o: THREE.Object3D) => (this.parts.push(o), this.add(o), o);
    if (arm === 'sabre') {
      const m = part(piece, [2.5, 2.1, 2.5]);
      m.rotation.copy(LAID);
      m.position.set(0.05, -0.05, -1.05);
      add(m);
      end(-0.24, 0.24, -0.04, -1.1);
    } else if (arm === 'spear') {
      const m = part(piece, [2.1, 1.7, 2.1]);
      m.rotation.copy(LAID);
      m.position.set(0, -0.05, -1);
      add(m);
      end(-0.05, 0.05, -0.04, -1.9);
    } else if (arm === 'twin') {
      for (const s of [1, -1]) {
        const m = part(piece, [2.7, 1.75, 2.7]);
        m.rotation.copy(LAID);
        add(m);
        end(s * 0.14 - 0.06, s * 0.14 + 0.06, -0.03, -0.9);
      }
    } else if (arm === 'fan') {
      for (const s of [1, -1]) {
        const w = new THREE.Group(), m = part(piece, [3.4, 3.4, 3.4]);
        m.castShadow = false;
        m.rotation.z = -s * 1.05;
        w.add(m);
        w.position.set(s * 0.05, 0.12, -0.17);
        this.wings.push(w);
        end(0, 0, 0, 0);
      }
    } else if (arm === 'flute') {
      const m = part('moonboat', [1, 1, 1]);
      m.quaternion.copy(KEELED);
      add(m);
      end(-0.1, 0.1, 0.3, -0.75);
    } else if (arm === 'bow') {
      const m = part('arrow', [7, 4.2, 7]);
      m.rotation.copy(LAID);
      m.position.set(0, -0.06, -1.7);
      add(m);
      end(-0.07, 0.07, -0.04, -1.7);
    } else if (arm === 'fist') {
      const m = part('nimbus', [1, 1, 1]);
      m.quaternion.copy(KEELED);
      m.castShadow = false;
      add(m);
      end(-0.4, 0.4, -0.12, -0.8);
    } else {
      const m = part(piece, [3, 2.35, 3]);
      m.rotation.copy(LAID);
      m.position.set(0, -0.05, -1.05);
      add(m);
      end(-0.07, 0.07, -0.04, -1.15);
    }
  }

  /** `t`: the time the body moves by, `k`: how fast it goes, 0 to 1. */
  animate(t: number, k: number) {
    const [m, n] = this.parts;
    if (this.arm === 'sabre') {
      m.rotation.set(Math.PI / 2 - 0.03 * Math.sin(t * 1.9), 0.05 * Math.sin(t * 2.7 + 1), 0);
    } else if (this.arm === 'spear') m.rotation.set(Math.PI / 2 - 0.015 * Math.sin(t * 1.5), t * 0.6, 0);
    else if (this.arm === 'twin') {
      // They go where the feet go: see the ride in styles.ts.
      const w = t * 1.9, a = 0.06 + 0.15 * smooth(0.1, 0.7, k), s = Math.sin(w), c = Math.cos(w);
      m.position.set(0.135, -0.05 + 0.02 * Math.max(0, -s), -0.62 + a * c);
      n.position.set(-0.135, -0.05 + 0.02 * Math.max(0, s), -0.62 - a * c);
      m.rotation.set(Math.PI / 2, 0.1 * s, -0.06 - 0.05 * s);
      n.rotation.set(Math.PI / 2, 0.1 * s, 0.06 - 0.05 * s);
    } else if (this.arm === 'fan') {
      // The beat comes from the shoulder, and the feathers are a little late.
      const w = t * (3.4 - 1.2 * k), beat = Math.sin(w);
      this.wings.forEach((o, i) => {
        const s = i ? -1 : 1;
        o.rotation.set(0.1 - 0.35 * k, s * (0.32 + 0.4 * beat), s * (0.12 * Math.cos(w) - 0.1 * k));
      });
    } else if (this.arm === 'flute') {
      m.position.y = 0.012 * Math.sin(t * 0.9);
      m.quaternion.setFromEuler(e.set(0.05 * Math.sin(t * 0.9), 0, 0.04 * Math.sin(t * 1.35))).multiply(KEELED);
    } else if (this.arm === 'bow') m.rotation.set(Math.PI / 2, t * (0.4 + 5 * k), 0);
    else if (this.arm === 'fist') {
      const s = 1 + 0.03 * Math.sin(t * 2.3);
      m.quaternion.setFromEuler(e.set(0.03 * Math.sin(t * 1.6), 0, 0.03 * Math.sin(t * 1.1))).multiply(KEELED);
      m.scale.set(s, 1 / s, s);
    }
  }

  get ribbons() {
    return this.ends.length;
  }
  /** Where the ends of a ribbon are now, in the world. */
  ribbon(i: number, a: THREE.Vector3, b: THREE.Vector3) {
    if (this.wings.length) {
      const m = this.wings[i].children[0];
      m.localToWorld(a.set(0, 0.28, 0));
      m.localToWorld(b.set(0, 0.4, 0));
    } else {
      this.parent!.localToWorld(a.copy(this.ends[i][0]));
      this.parent!.localToWorld(b.copy(this.ends[i][1]));
    }
  }
}
export const flightOf = (speed: number) => clamp(speed / 30);
