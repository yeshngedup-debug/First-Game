import * as THREE from 'three';
import { clamp } from '../core/math';

/** How far each part of a body is thrown by a blow, by the name of its bone, and how long after the trunk it follows. */
const PARTS: [RegExp, number, number][] = [
  [/^(root|hips)$/, 0.2, 0],
  [/^(chest|spine|n1)$/, 0.5, 0],
  [/^(neck|n2)$/, 0.4, 0.025],
  [/^(head|n3)$/, 0.62, 0.045],
  [/^(tail|t0)$/, -0.5, 0.05],
];
/** The spring that brings a struck body back: how stiff, and how much it gives. */
const [STIFF, GIVE] = [17, 0.52];
const [P, Q, R] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const AXIS = new THREE.Vector3();

interface Part { bone: THREE.Bone; chain: THREE.Bone[]; k: number; late: number; own: THREE.Quaternion }

/**
 * A blow that shows on whoever takes it, whatever they were doing: the body is thrown the way the blade went and springs back.
 * It lies on top of the finished pose. Take it off before the next pose is worked out, and put it on again after.
 */
export class Jolt {
  private parts: Part[] = [];
  private root: THREE.Bone;
  private at = new THREE.Vector3();
  private on = false;
  /** Leaning, seen from the body: to its left and ahead. And the speed of it. */
  private x = 0;
  private z = 0;
  private vx = 0;
  private vz = 0;
  private t = 9;
  /** Where the trunk was a moment ago, for what follows after it. */
  private past: [number, number, number][] = [];

  constructor(bones: Record<string, THREE.Bone>) {
    const names = Object.keys(bones);
    this.root = bones[names[0]];
    for (const n of names) {
      const how = PARTS.find(([re]) => re.test(n));
      if (!how) continue;
      const chain: THREE.Bone[] = [];
      for (let b = bones[n].parent; b && (b as THREE.Bone).isBone; b = b.parent) chain.unshift(b as THREE.Bone);
      this.parts.push({ bone: bones[n], chain, k: how[1], late: how[2], own: new THREE.Quaternion() });
    }
  }
  get still() {
    return this.t > 1.2;
  }
  /** Struck along `dx`, `dz` in the world while facing `yaw`. `k`: about 0.4 for a light blow, 1 for a heavy one. */
  hit(dx: number, dz: number, yaw: number, k: number) {
    const l = Math.hypot(dx, dz) || 1, [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const [x, z] = [(dx * c - dz * s) / l, (dx * s + dz * c) / l];
    // Thrown at once, so that a picture held still for a moment already shows it.
    this.x = clamp(this.x * 0.4 + x * 0.55 * k, -1, 1);
    this.z = clamp(this.z * 0.4 + z * 0.55 * k, -1, 1);
    this.vx = x * 9 * k;
    this.vz = z * 9 * k;
    this.t = 0;
    this.past.length = 0;
  }
  /** Somebody new wears this body. */
  reset() {
    this.x = this.z = this.vx = this.vz = 0;
    this.t = 9;
    this.on = false;
    this.past.length = 0;
  }
  off() {
    if (!this.on) return;
    this.on = false;
    for (const p of this.parts) p.bone.quaternion.copy(p.own);
    this.root.position.copy(this.at);
  }
  /** `dt` in seconds of the player, not of the game. `held`: how hard it trembles while time stands still. */
  put(dt: number, held = 0) {
    if (this.still) return;
    this.t += dt;
    for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.008) {
      const h = Math.min(left, 0.008);
      this.vx += (-STIFF * STIFF * this.x - 2 * GIVE * STIFF * this.vx) * h;
      this.vz += (-STIFF * STIFF * this.z - 2 * GIVE * STIFF * this.vz) * h;
      this.x += this.vx * h;
      this.z += this.vz * h;
    }
    this.past.unshift([this.t, this.x, this.z]);
    if (this.past.length > 16) this.past.pop();
    this.on = true;
    // All are read before any is turned, or the first would carry the others along.
    for (const p of this.parts) p.own.copy(p.bone.quaternion);
    this.at.copy(this.root.position);
    for (const p of this.parts) {
      const [, x, z] = this.past.find((q) => q[0] <= this.t - p.late) ?? this.past[this.past.length - 1];
      const a = Math.hypot(x, z) * p.k;
      if (Math.abs(a) < 1e-4) continue;
      // Turned about the axis that lies across the blow, as seen from the whole body.
      P.identity();
      for (const b of p.chain) P.multiply(b.quaternion);
      R.setFromAxisAngle(AXIS.set(z, x * 0.35, -x).normalize(), a);
      p.bone.quaternion.premultiply(Q.copy(P).invert().multiply(R).multiply(P));
    }
    this.root.position.x += this.x * 0.1 + held * Math.sin(this.t * 95) * 0.035;
    this.root.position.z += this.z * 0.12;
  }
}
