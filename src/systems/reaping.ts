import * as THREE from 'three';
import { clamp, rnd, smooth, TAU } from '../core/math';
import type { Game } from '../game';
import { chipShapes, type Chip, type Crop, type CropKind } from '../world/crops';

const A = new THREE.Vector3();
const B = new THREE.Vector3();
const Q = new THREE.Quaternion();
const M = new THREE.Matrix4();
const S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;

/** How each kind is taken: the movement, how near one stands, how long it takes, when the hand closes, and what it leaves in the air. */
export const TAKE: Record<CropKind, { act: 'pluck' | 'hew' | 'knock' | 'reach' | 'coax' | 'unlid'; near: number; dur: number; at: number; light: string }> = {
  herb: { act: 'pluck', near: 0.86, dur: 1.7, at: 0.4, light: '#c9ffd8' },
  bamboo: { act: 'hew', near: 1.2, dur: 1.15, at: 0.4, light: '#9df5c4' },
  ore: { act: 'knock', near: 1.55, dur: 1.2, at: 0.42, light: '#a8b8ff' },
  lotus: { act: 'pluck', near: 1.0, dur: 1.8, at: 0.4, light: '#ffd0e4' },
  skyjade: { act: 'coax', near: 1.35, dur: 1.5, at: 0.45, light: '#c9fff0' },
  peach: { act: 'reach', near: 0.42, dur: 1.5, at: 0.4, light: '#ffd2b4' },
  soullily: { act: 'pluck', near: 0.82, dur: 2, at: 0.4, light: '#d6e6ff' },
  chest: { act: 'unlid', near: 1.02, dur: 1.3, at: 0.42, light: '#ffe08a' },
};
/** Where along itself a thing is held, and how much smaller it is in the hand. */
const GRIP: Partial<Record<CropKind, [number, number]>> = { herb: [0.02, 0.86], soullily: [0.3, 0.9], lotus: [0, 0.72], peach: [-0.16, 1] };

interface Part {
  kind: CropKind;
  mesh: THREE.InstancedMesh;
  /** Seconds since it came loose; below 0 it still waits. */
  t: number;
  i: number;
  p: THREE.Vector3;
  from: THREE.Vector3;
  q: THREE.Quaternion;
  v: THREE.Vector3;
  size: number;
  axis: THREE.Vector3;
  spin: number;
  /** A falling cane: how far it has tipped over, and how fast. */
  tip: number;
  rate: number;
  long: number;
  floor: number;
  /** Seconds until it is drawn to the hand, and where it was then. */
  free: number;
  left: THREE.Vector3 | null;
  held: boolean;
}
interface Bit { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; t: number; life: number; floor: number; size: number; heavy: boolean }
const MOST = 60;

/** Everything that has come loose: fruit in the hand, falling canes, crystals that jump, petals, leaves and splinters. */
export class Reaping {
  private parts: Part[] = [];
  private bits = new Map<Chip, { mesh: THREE.InstancedMesh; list: Bit[] }>();
  constructor(private g: Game) {
    for (const [k, { geo, mat, heavy }] of Object.entries(chipShapes()) as [Chip, ReturnType<typeof chipShapes>[Chip]][]) {
      const mesh = new THREE.InstancedMesh(geo, mat, MOST);
      mesh.frustumCulled = mesh.visible = false;
      mesh.userData.heavy = heavy;
      mesh.count = 0;
      g.scene.add(mesh);
      this.bits.set(k, { mesh, list: [] });
    }
  }
  /** Something has not reached the hand yet. */
  get busy() {
    return this.parts.length > 0;
  }

  /** Throws bits about. `floor` is where they come to rest. */
  strew(k: Chip, at: THREE.Vector3, n: number, floor: number, { speed = 1.6, up = 1.8, spread = 0.2 } = {}) {
    const { mesh, list } = this.bits.get(k)!;
    const heavy = !!mesh.userData.heavy;
    for (let i = 0; i < n && list.length < MOST; i++) {
      const a = rnd.range(0, TAU), q = rnd.range(0.3, 1);
      const v = new THREE.Vector3(Math.cos(a) * speed * q, up * rnd.range(0.3, 1), Math.sin(a) * speed * q);
      list.push({
        p: at.clone().add(A.set(rnd.range(-1, 1), rnd.range(-0.5, 1), rnd.range(-1, 1)).multiplyScalar(spread)), v,
        r: new THREE.Euler(rnd.range(0, TAU), rnd.range(0, TAU), rnd.range(0, TAU)), w: new THREE.Vector3(rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)).multiplyScalar(heavy ? 11 : 4),
        t: 0, life: heavy ? rnd.range(0.9, 1.5) : rnd.range(1.8, 3.4), floor, size: rnd.range(0.7, 1.3), heavy,
      });
    }
  }

  /** The ripe part comes away. `m` is how the whole stood, and `held` whether a hand is there to take it. */
  loosen(kind: CropKind, crop: Crop, m: THREE.Matrix4, floor: number, held: boolean) {
    const { player, scene } = this.g;
    const ps = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    m.decompose(ps, q, s);
    const away = new THREE.Vector3(ps.x - player.pos.x, 0, ps.z - player.pos.z);
    if (away.lengthSq() < 0.01) away.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    away.normalize();
    let i = 0;
    for (const l of crop.ripe) for (const piece of l.pieces) {
      // Like the ones that stand, so that no shader has to be made for them in the middle of the game.
      const mesh = new THREE.InstancedMesh(piece.geo, l.mat, 1);
      mesh.frustumCulled = false;
      mesh.castShadow = !!l.shadow;
      if (l.depth) mesh.customDepthMaterial = l.depth;
      const p = piece.at.clone().applyMatrix4(m);
      const part: Part = { kind, mesh, t: 0, i, p, from: p.clone(), q: q.clone(), v: new THREE.Vector3(), size: s.x, axis: UP.clone(), spin: 0, tip: 0, rate: 0, long: 1, floor, free: 0.75, left: null, held: held && kind in GRIP };
      if (kind === 'bamboo') {
        piece.geo.computeBoundingBox();
        const a = [0.15, 0.85, -0.75][i % 3] + rnd.range(-0.12, 0.12);
        const way = away.clone().applyAxisAngle(UP, a);
        part.axis.crossVectors(UP, way).normalize();
        part.long = piece.geo.boundingBox!.max.y * s.x;
        part.t = -0.05 * i;
        part.rate = 0.75 + 0.2 * i;
        part.free = 1.18 + 0.06 * i;
      } else if (kind === 'ore') {
        const out = p.clone().sub(ps).setY(0);
        part.v.copy(out.lengthSq() > 0.001 ? out.normalize() : away).multiplyScalar(rnd.range(0.7, 1.5)).setY(rnd.range(3, 4.3)).addScaledVector(away, -0.5);
        part.axis.set(rnd.range(-1, 1), rnd.range(-0.4, 0.4), rnd.range(-1, 1)).normalize();
        part.spin = rnd.range(4, 8);
        part.free = 0.72 + 0.07 * i;
      } else if (kind === 'skyjade') {
        part.spin = i ? -9 : 7;
        part.free = 0.55 + 0.12 * i;
      } else if (part.held) part.free = TAKE[kind].dur * (1 - TAKE[kind].at) * 0.8;
      else part.free = 0.3;
      i++;
      this.set(part);
      scene.add(mesh);
      this.parts.push(part);
    }
  }
  private set(o: Part) {
    o.mesh.setMatrixAt(0, M.compose(o.p, o.q, S.setScalar(Math.max(0.001, o.size))));
    o.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) {
    const { g } = this;
    if (this.parts.length) {
      const hand = g.player.hand(new THREE.Vector3());
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const o = this.parts[i];
        o.t += dt;
        if (o.t < 0) continue;
        if (this.move(o, dt, hand)) this.set(o);
        else {
          g.scene.remove(o.mesh);
          o.mesh.dispose();
          this.parts.splice(i, 1);
          g.vfx.burst(hand, TAKE[o.kind].light, { n: 9, speed: 1.6, size: 0.12, life: 0.45, grav: -0.3 });
          g.audio.play('pickup');
        }
      }
    }
    for (const { mesh, list } of this.bits.values()) {
      if (!list.length && !mesh.visible) continue;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        o.t += dt;
        if (o.t > o.life) {
          list.splice(i, 1);
          continue;
        }
        const down = o.p.y <= o.floor + 0.02;
        if (o.heavy) o.v.y -= 13 * dt;
        else {
          // Petals sail down from side to side.
          const k = Math.exp(-2.6 * dt);
          o.v.multiplyScalar(k);
          o.v.y -= 2.1 * dt;
          if (!down) o.v.addScaledVector(A.set(Math.sin(o.t * 3.1 + o.w.x * 3), 0, Math.cos(o.t * 2.7 + o.w.z * 3)), 2.2 * dt);
        }
        o.p.addScaledVector(o.v, dt);
        if (o.p.y < o.floor + 0.015) {
          o.p.y = o.floor + 0.015;
          o.v.set(o.v.x * 0.5, o.heavy ? Math.abs(o.v.y) * 0.34 : 0, o.v.z * 0.5);
          o.w.multiplyScalar(0.55);
          if (!o.heavy) o.r.set(o.r.x * 0.9, o.r.y, o.r.z * 0.9);
        }
        o.r.set(o.r.x + o.w.x * dt, o.r.y + o.w.y * dt, o.r.z + o.w.z * dt);
      }
      list.forEach((o, i) => mesh.setMatrixAt(i, M.compose(o.p, Q.setFromEuler(o.r), S.setScalar(o.size * smooth(0, 0.35, o.life - o.t) + 0.001))));
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /** False once it has reached the hand and is gone. */
  private move(o: Part, dt: number, hand: THREE.Vector3) {
    const { g } = this;
    if (o.t >= o.free) {
      if (o.held) {
        // Looked at for a moment, then it turns to light in the hand.
        this.hold(o, hand);
        o.size *= Math.exp(-9 * dt);
        return o.t < o.free + 0.24;
      }
      o.left ??= o.p.clone();
      const k = clamp((o.t - o.free) / 0.36), e = k * k * (1.6 - 0.6 * k);
      o.p.lerpVectors(o.left, hand, e);
      o.p.y += Math.sin(Math.PI * e) * 0.35;
      o.size *= Math.exp(-(o.kind === 'bamboo' ? 9 : 4.5) * dt);
      o.q.multiply(Q.setFromAxisAngle(UP, 9 * dt));
      if (rnd.chance(dt * 40)) g.vfx.mote(o.p.x, o.p.y, o.p.z, TAKE[o.kind].light, 0.13, 0.5, 0.2);
      return k < 1;
    }
    if (o.held) {
      this.hold(o, hand);
      return true;
    }
    switch (o.kind) {
      case 'bamboo': {
        // The cane slips off its cut, leans, and goes over by its own weight.
        const was = o.tip;
        o.rate += ((3 * 9.8) / (2 * o.long)) * Math.sin(Math.max(o.tip, 0.05)) * dt;
        o.tip += o.rate * dt;
        const flat = 1.5;
        if (o.tip > flat) {
          if (was <= flat && o.rate > 1) {
            g.audio.play('timber');
            for (const k of [0.45, 0.75, 1]) {
              A.copy(UP).applyAxisAngle(o.axis, o.tip).multiplyScalar(o.long * k).add(o.p);
              g.vfx.burst(A.setY(o.floor + 0.1), '#cfc6a4', { n: 4, speed: 1.4, up: 0.5, size: 0.5, life: 0.6, dust: true });
              this.strew('leaf', A, 5, o.floor, { speed: 1.3, up: 1.7, spread: 0.3 });
            }
          }
          o.tip = flat;
          o.rate *= -0.22;
        }
        const slip = smooth(0, 0.16, o.t);
        B.crossVectors(o.axis, UP).multiplyScalar(-1);
        o.p.copy(o.from).addScaledVector(B, 0.09 * slip + 0.12 * smooth(0.3, 1.1, o.tip));
        o.p.y = o.from.y - (o.from.y - o.floor - 0.07) * smooth(0.5, 1.4, o.tip) - 0.03 * slip;
        o.q.setFromAxisAngle(o.axis, o.tip);
        if (rnd.chance(dt * 9)) this.strew('leaf', A.copy(UP).applyAxisAngle(o.axis, o.tip).multiplyScalar(o.long * rnd.range(0.4, 0.95)).add(o.p), 1, o.floor, { speed: 0.5, up: 0.4 });
        break;
      }
      case 'ore':
        o.v.y -= 13 * dt;
        o.p.addScaledVector(o.v, dt);
        if (o.p.y < o.floor + 0.06 && o.v.y < 0) {
          o.p.y = o.floor + 0.06;
          o.v.set(o.v.x * 0.5, -o.v.y * 0.36, o.v.z * 0.5);
          o.spin *= 0.4;
        }
        o.q.premultiply(Q.setFromAxisAngle(o.axis, o.spin * dt));
        break;
      case 'skyjade':
        // Faster and faster round itself, and up.
        o.q.multiply(Q.setFromAxisAngle(UP, o.spin * (0.4 + o.t * 3) * dt));
        o.p.y = o.from.y + 0.42 * easeOut(o.t / 0.6);
        o.size *= Math.exp(-0.9 * dt);
        break;
      default:
        o.p.y = o.from.y + 0.35 * easeOut(o.t / 0.3);
    }
    return true;
  }
  private hold(o: Part, hand: THREE.Vector3) {
    const [grip, small] = GRIP[o.kind]!;
    const k = smooth(0, 0.34, o.t);
    // It leans a little towards whoever holds it.
    const { yaw } = this.g.player;
    Q.setFromAxisAngle(B.set(Math.cos(yaw), 0, -Math.sin(yaw)), 0.16 * Math.sin(o.t * 2.2));
    o.q.slerp(Q, 1 - Math.exp(-0.12 * (1 + 30 * k)));
    A.set(0, -grip * small * 1.15, 0).applyQuaternion(o.q).add(hand);
    o.p.lerpVectors(o.from, A, k);
    if (o.t < o.free) o.size += (small * 1.15 - o.size) * 0.06;
  }
}
