import * as THREE from 'three';
import { Rng, TAU } from '../core/math';
import type { Solid } from './architecture';
import { clothMat, drape, type Cloth } from './cloth';
import type { TreeKind } from './flora';
import { TOWN, VILLAGE } from './layout';
import { Builder, hdr, patch, propMat, U } from './materials';
import type { Kit } from './models';
import { Crowd, seat, settle } from './places';
import type { Vent } from './puffs';
import { pile, scanMat, type Shapes } from './sheets';
import { BOATS, CANAL, CLOUD, FENCES, HARBOUR, JADE, MARKET, MOON_BRIDGE, QUAY, QUAYS, spot, STALLS, stream, type Put } from './towns';
import type { World } from './world';

/** Trees set by hand among the houses: kind, x, z, size, metres above the ground they stand on. */
const TREES: [TreeKind, number, number, number, number?][] = [
  // The old one in the square, and what grows by the walls and gardens of the village.
  ['ginkgo', 76, 433, 1.55, 0.2],
  ['bamboo', 28, 403.5, 1], ['bamboo', 25.6, 407.4, 0.85], ['blossom', 52.4, 451.4, 0.9], ['blossom', 24, 455, 0.8], ['camphor', 83.4, 399, 0.85],
  ['maple', 101, 443, 0.8], ['blossom', 41.4, 372.6, 0.9], ['pine', 37.4, 361, 1], ['maple', 53.6, 362, 0.85], ['willow', 21.6, 441.6, 0.75],
  // Willows and blossom behind the quays.
  ...([[1056, 1, 'willow'], [1090, 1, 'blossom'], [1124, 1, 'willow'], [1136.5, 1, 'blossom'], [1171, 1, 'willow'], [1056, -1, 'willow'], [1076.5, -1, 'blossom'], [1130, -1, 'willow'], [1166, -1, 'blossom']] as const).map(
    ([z, side, kind]): [TreeKind, number, number, number] => [kind, stream(z).x + side * (QUAY.back + 1.4), z, kind === 'willow' ? 0.9 : 0.8],
  ),
  ['maple', 290, 1108, 0.9], ['camphor', 281, 1137, 0.9], ['blossom', 268, 1101, 0.85], ['bamboo', 156, 1104, 0.9], ['pine', 249, 1040, 1], ['pine', 232.4, 1046.6, 0.9], ['blossom', 172, 1140, 0.85],
];
export const townTrees = (at: (x: number, z: number) => number) => TREES.map(([kind, x, z, s, up = -0.12]) => ({ kind, x, z, y: at(x, z) + up, s }));

/** A scanned thing among others: name, metres to the right, to the front and up, turn and size. */
type Thing = [name: string, x: number, z: number, y: number, turn: number, k?: number];
/** What gets in the way: half width, half depth (0 for round), height. */
const BULK: Record<string, [number, number, number]> = { barrel: [0.4, 0, 0.87], crate: [0.42, 0.22, 0.36], bucket: [0.3, 0, 0.35], fire: [0.72, 0, 0.4], cabinet: [0.65, 0.3, 2.8], commode: [2.2, 0.55, 2], altar: [0.86, 0.2, 0.7], daybed: [1.14, 0.48, 0.5], table: [0.42, 0.42, 0.5], screen: [0.65, 0.2, 1.6], armchair: [0.42, 0.4, 0.9] };
/** Goods and household things, as they lie about. */
const HEAPS: Record<string, Thing[]> = {
  cargo: [['crate', 0, 0, 0, 0.1, 1.5], ['crate', 0.2, -0.05, 0.52, -0.25, 1.3], ['crate', -1.1, 0.35, 0, 1.2, 1.4], ['barrel', 1.15, 0.1, 0, 0.4], ['barrel', 1.0, -0.85, 0, 2], ['basket', -0.3, 0.9, 0, 0.5, 1.7]],
  kegs: [['barrel', 0, 0, 0, 0], ['barrel', 0.85, 0.12, 0, 1], ['barrel', 0.4, -0.7, 0, 2], ['bucket', -0.75, 0.3, 0, 0.4], ['crate', 1.6, -0.4, 0, 1.3, 1.3]],
  yard: [['bucket', 0, 0, 0, 0], ['bucket', 0.62, 0.2, 0, 1.2, 0.9], ['basket', -0.6, 0.3, 0, 0.4, 1.8], ['hamper', -0.2, 0.62, 0, 1.4, 1.7], ['barrel', 0.2, -0.75, 0, 0.6]],
  spinner: [['wheel', 0, 0, 0, 0.3, 1.25], ['stool', 0.2, 1.05, 0, 0.2, 0.8], ['hamper', 0.8, 0.3, 0, 1, 1.8]],
  porcelain: [['vase4', 0, 0, 0, 0, 1.5], ['vase1', 0.36, 0.14, 0, 1, 1.5], ['vase2', -0.34, 0.16, 0, 2, 1.5], ['vase3', 0.12, 0.42, 0, 0, 1.4], ['urn1', -0.1, -0.4, 0, 0, 1.2]],
  camp: [['fire', 0, 0, 0, 0], ['stool', 1.35, 0.3, 0, -1.4, 0.75], ['crate', -1.3, 0.5, 0, 1.2, 1.3], ['bucket', 0.6, -1.3, 0, 0]],
  // Rooms, measured from the middle of the house.
  inn: [
    ['screen', -4.6, 1.6, 0, 0.5, 1.25], ['screen', 4.7, 1.5, 0, -0.5, 1.25], ['daybed', -5.1, -1.5, 0, 1.57], ['cabinet', 5.75, -1.7, 0, -1.57, 0.95], ['altar', -1.9, -2.2, 0, 0, 1.1], ['vase4', -1.9, -2.2, 0.74, 0, 1.2], ['vase1', -2.45, -2.2, 0.74, 0, 1.2],
    ['urn1', 1.2, 1.95, 0, 0, 1.3], ['palace_lamp', -2.9, 0.4, 2.35, 0, 1.1], ['palace_lamp', 2.9, 0.4, 2.35, 0.5, 1.1],
  ],
  silk: [['altar', 0, -0.35, 0, 0, 1], ['vase4', -0.42, -0.35, 0.67, 0, 1], ['vase2', 0.4, -0.35, 0.67, 0, 1.1], ['stool', 1.1, 0.6, 0, 0.5, 0.75]],
  arms: [['rack', -0.6, -0.4, 0.67, 0, 2.6], ['altar', -0.6, -0.4, 0, 0, 1], ['armchair', 1.2, -0.3, 0, -0.4, 0.9]],
  heal: [['table', 0.1, -0.2, 0, 0.2, 1.3], ['tea', 0.1, -0.2, 0.65, 0.3, 0.9], ['stool', 0.95, 0.2, 0, -1.3, 0.75], ['books', -1.2, -0.3, 0.67, 0, 1.2], ['altar', -1.2, -0.3, 0, 0, 0.8]],
};
/** Where the heaps lie: which, x, z, turn, height above the ground. */
const LYING: [string, number, number, number, number?][] = [
  // Jade Hollow.
  ['yard', 66.4, 427.4, 0.6], ['spinner', 37.6, 418.2, 0.2], ['porcelain', 52.4, 390.4, 1.9], ['cargo', 51.2, 383.2, 1.4], ['kegs', 83.4, 409.2, 0.4], ['yard', 100.6, 416.6, -1.4], ['cargo', 37.6, 390.6, 2.7], ['yard', 32.4, 455.6, 2.4], ['kegs', 91, 445.4, -2],
  // Cloudharbour: along the quays and round the market.
  ['cargo', 217.6, 1062, 0.4], ['kegs', 219.4, 1082, 1.4], ['cargo', 221, 1120.6, 2.4], ['yard', 219.4, 1140, 0.9], ['cargo', 219.6, 1160, -0.6], ['camp', 221.4, 1168.4, 0], ['kegs', 188.6, 1124.6, 2], ['cargo', 186.6, 1096, 0.8], ['yard', 184.4, 1080, 0.3],
  ['cargo', 247.6, 1166.4, 0.3], ['kegs', 254, 1173.4, 1], ['porcelain', 238.4, 1091.6, 1.2], ['yard', 238.6, 1126.4, 0.2], ['camp', 261, 1172, 1], ['cargo', 238.6, 1064, 1.7], ['spinner', 275.6, 1098, -1.4], ['kegs', 264.6, 1110.4, 0.4],
];
/** Rooms with things in them: heap, by the piece they belong to, with the height of its floor. */
const ROOMS: Record<string, [string, number]> = { inn_jade_: ['inn', 0.37], inn_cloud_: ['inn', 0.37], shop_silk: ['silk', 0.27], shop_arms: ['arms', 0.27], shop_heal: ['heal', 0.27] };

/** Words on cloth, hung out from the galleries: which piece, the word, cloth and thread. */
const SIGNS: Record<string, [string, string, string]> = {
  shop_tea: ['WINE', '#c98a34', '#3a1d10'], shop_silk: ['SILK', '#7a3a6c', '#f3dca4'], shop_heal: ['HERBS', '#e6dcc0', '#2f5a3c'], shop_arms: ['BLADES', '#22464c', '#f0cf86'], inn_jade_: ['INN', '#a93226', '#f6dc9a'], inn_cloud_: ['INN', '#a93226', '#f6dc9a'],
};
/** Which gables are painted: the side with +1 is on the right hand of somebody who comes out of the door. */
const MURALS: [Put[], string, 1 | -1, string][] = [
  [JADE, 'shop_arms', -1, 'BLADES & CHARMS'], [JADE, 'shop_heal', -1, 'HEALING HERBS'], [JADE, 'shop_silk', 1, 'FINE SILK'],
  [CLOUD, 'shop_silk', -1, 'FINE SILK'], [CLOUD, 'shop_arms', 1, 'BLADES & CHARMS'], [CLOUD, 'shop_heal', -1, 'HEALING HERBS'], [CLOUD, 'shop_heal', 1, 'HERBS & BALMS'],
  [CLOUD, 'shop_tea', 1, 'GOOD WINE'], [CLOUD, 'shop_tea', -1, 'HOT TEA'],
];
/** The cloth of a shop: how far from the wall it begins, its width and drop. */
const SIGN: Cloth = { in: 0.12, w: 0.72, h: 2.7 };

/** Strings of lanterns, from one spot to another: x, z and height of both ends, and how far the middle hangs down. */
const STRINGS: [number, number, number, number, number, number, number][] = [
  // Over the street of the village.
  ...([['shop_heal', 3, 'shop_tea', 3.2], ['shop_silk', 0, 'shop_tea', -3], ['shop_silk', -3.1, 'shop_arms', 3.2], ['house1', 3, 'shop_arms', -1]] as const).map(([a, u, b, v]): (typeof STRINGS)[number] => [...eaves(JADE, a, u), ...eaves(JADE, b, v), 1.2]),
  // From the lantern tree of the market to the roofs round it.
  ...([['shop_tea', 2.6], ['shop_heal', 3], ['shop_grain', -3], ['inn_cloud_', 3.4], ['inn_cloud_', -3.4]] as const).map(([p, u]): (typeof STRINGS)[number] => [MARKET.x, MARKET.z, 54.4, ...eaves(CLOUD, p, u), 1.9]),
  ...([['shop_silk', 0, 236.6, 1057.6], ['shop_arms', 0, 235.4, 1075]] as const).map(([p, u, x, z]): (typeof STRINGS)[number] => [...eaves(CLOUD, p, u), x, z, 51.1, 1]),
];
/** A spot under the eaves on the front of a house, `u` metres to the right of its middle. */
function eaves(town: Put[], piece: string, u: number): [number, number, number] {
  const [, x, z, t] = town.find((q) => q[0] === piece)!;
  const [front, up] = piece.startsWith('inn') ? [4.6, 8.0] : piece === 'house1' ? [3.9, 5.3] : piece === 'shop_grain' || piece === 'shop_noodle' ? [4.3, 3.9] : [4.05, 5.75];
  return [x + Math.cos(t) * u + Math.sin(t) * front, z - Math.sin(t) * u + Math.cos(t) * front, 47 + up];
}
const smoke = (x: number, y: number, z: number, o: Partial<Vent> = {}): Vent => ({ x, y, z, n: 7, wide: 0.25, rise: 6, life: 7, size: [0.35, 2.2], c: '#d8d6d2', a: 0.2, drift: 5, ...o });

/** Paper lanterns that people let go at nightfall. The graphics card moves them all; by day there are none. */
function skyLanterns(): THREE.Mesh {
  const n = 90;
  const shell = new THREE.CylinderGeometry(0.42, 0.3, 0.74, 9, 3, true).toNonIndexed();
  const cap = new THREE.SphereGeometry(0.42, 9, 3, 0, TAU, 0, Math.PI / 2).scale(1, 0.45, 1).translate(0, 0.37, 0).toNonIndexed();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...shell.attributes.position.array, ...cap.attributes.position.array], 3));
  const rng = new Rng(77);
  const from: number[] = [];
  for (let i = 0; i < n; i++) {
    // Most rise from the market, some from the village and some off the quays.
    const o = i % 5 === 0 ? { x: VILLAGE.x + 3, z: VILLAGE.z + 8, r: 16 } : i % 5 === 1 ? { x: 212, z: 1140, r: 24 } : { ...MARKET, r: 22 };
    const a = rng.range(0, TAU);
    const r = o.r * Math.sqrt(rng.next());
    from.push(o.x + Math.cos(a) * r, 48.5, o.z + Math.sin(a) * r, rng.next());
  }
  geo.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(from), 4));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 iAt; uniform float uTime, uNight; varying vec3 vP, vW; varying float vA;
      void main(){
        float t = fract(uTime / 130.0 + iAt.w), s = iAt.w * 6.283 * 7.0;
        vec3 c = iAt.xyz + vec3(0.0, 96.0 * t + 40.0 * t * t, 0.0);
        c.xz += vec2(0.86, 0.51) * (46.0 * t * t + 6.0 * t) + vec2(sin(uTime * 0.21 + s), cos(uTime * 0.17 + s * 1.7)) * (0.4 + 3.4 * t);
        vA = smoothstep(0.25, 0.6, uNight) * smoothstep(0.0, 0.012, t) * smoothstep(1.0, 0.86, t);
        float a = sin(uTime * 0.5 + s) * 0.07;
        vec3 p = position; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
        vP = position; vW = c + p;
        gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(vW, 1.0) : vec4(0.0, 0.0, 9.0, 1.0);
      }`,
    fragmentShader: hdr(
      `varying vec3 vP, vW; varying float vA; uniform float uTime;
      void main(){
        // The flame lights the paper from below; ribs of bamboo show dark.
        float up = smoothstep(-0.4, 0.6, vP.y), rib = smoothstep(0.02, 0.07, abs(fract(atan(vP.z, vP.x) * 9.0 / 6.28318) - 0.5));
        vec3 c = mix(vec3(1.0, 0.86, 0.5), vec3(0.98, 0.42, 0.14), up) * (0.82 + 0.18 * rib);
        gl_FragColor = vec4(c, vA * 0.94);
      }`,
      2.1,
    ),
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.name = 'skylanterns';
  return m;
}

/** A clip of something that floats at its mooring: a slow roll and a breath up and down. */
function bobClip() {
  const [t, pos, rot]: number[][] = [[], [], []];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * TAU;
    t.push((i / 32) * 9);
    q.setFromEuler(e.set(Math.sin(a) * 0.012, Math.sin(a + 1) * 0.02, Math.sin(a * 2 + 0.6) * 0.03));
    pos.push(0, Math.sin(a * 2) * 0.03 + Math.sin(a + 1) * 0.02, 0);
    rot.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.AnimationClip('AN_Boat_Bob', 9, [new THREE.VectorKeyframeTrack('.position', t, pos), new THREE.QuaternionKeyframeTrack('.quaternion', t, rot)]);
}

/** Seconds from one push of the pole to the next. */
export const STROKE = 3.6;
/** Up one side of the canal and down the other, a push at a time: the boat runs on while the pole is drawn up, and slows. */
function puntClip() {
  const way: THREE.Vector3[] = [];
  const at = (z: number, side: number) => {
    const s = stream(z);
    way.push(new THREE.Vector3(s.x + side * s.dz, CANAL.level + 0.04, z - side * s.dx));
  };
  for (let z = 1063; z <= 1097; z += 5) at(z, 2.5);
  at(1099.4, 0);
  for (let z = 1097; z >= 1063; z -= 5) at(z, -2.5);
  at(1060.6, 0);
  const curve = new THREE.CatmullRomCurve3(way, true, 'centripetal');
  const long = curve.getLength();
  const strokes = Math.round(long / 2.5);
  const [t, pos, rot]: number[][] = [[], [], []];
  const q = new THREE.Quaternion();
  const last = new THREE.Quaternion();
  const [here, ahead] = [new THREE.Vector3(), new THREE.Vector3()];
  const n = strokes * 8;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    // Slowest just before the pole bites.
    const u = (s + Math.sin(s * strokes * TAU - 0.9) * (0.36 / (strokes * TAU)) + 1) % 1;
    curve.getPointAt(u, here);
    curve.getPointAt((u + 1.6 / long) % 1, ahead);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ahead.x - here.x, ahead.z - here.z));
    if (i && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    last.copy(q);
    t.push(s * strokes * STROKE);
    pos.push(here.x, here.y, here.z);
    rot.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.AnimationClip('AN_Punt_Round', strokes * STROKE, [new THREE.VectorKeyframeTrack('.position', t, pos), new THREE.QuaternionKeyframeTrack('.quaternion', t, rot)]);
}

/** Everything built by hand in the two towns. */
export class Settlement {
  constructor(private w: World) {
    w.group.add(skyLanterns());
  }

  /** Houses, shops, stalls and gardens. */
  streets(k: Kit) {
    const { w } = this;
    const y = VILLAGE.h;
    const strings = new Builder();
    for (const p of [...JADE, ...CLOUD, ...STALLS]) {
      const big = /^(shop|inn|house|court|gate)/.test(p[0]);
      const small = /^(tea|candy|washing|veg|cart|notice|sedan|umbrella|tray|corn)/.test(p[0]);
      w.stand(k, p[0], p[1], y, p[2], p[3], { far: big ? 900 : small ? 190 : 300, fine: big ? 62 : 34 });
    }
    const fence = k.pieces.get('fence');
    if (fence) {
      w.places.crowds.push(new Crowd(w, fence, k.mat, FENCES.map(([, x, z, t]) => seat(x, y, z, t)), 170, { near: 60 }));
      for (const [, x, z, t] of FENCES) w.heed(settle(fence.notes, x, y, z, t));
    }
    for (const s of STRINGS) this.festoon(strings, ...s);
    const mesh = new THREE.Mesh(strings.build(), propMat);
    mesh.name = 'festoons';
    w.group.add(mesh);
    // Two halves of the world apart, but together they are one light draw.
    mesh.frustumCulled = false;
    this.signs();
    this.murals();
    this.poles(k);
  }

  /** A rope of lanterns, hanging in a curve. */
  private festoon(b: Builder, x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, sag: number) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const at = (t: number) => new THREE.Vector3(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t);
    const sway = (_: number, y: number) => Math.min(1, Math.max(0, (Math.max(y0, y1) - y) * 0.03));
    b.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(at(0), at(0.5).multiplyScalar(2).addScaledVector(at(0), -0.5).addScaledVector(at(1), -0.5), at(1)), Math.round(long), 0.016, 3), { c: '#4a3426', sway });
    const n = Math.max(3, Math.round(long / 1.7));
    const hues = [['#ff7a3a', '#ffb468'], ['#ffc27a', '#ffe0a8'], ['#ff5a30', '#ff9a50']];
    for (let i = 1; i < n; i++) {
      const p = at(i / n);
      const r = i % 3 ? 0.17 : 0.23;
      const [c, c2] = hues[i % 3];
      const y = p.y - r * 1.5;
      b.cyl(0.008, 0.008, r, 3, { c: '#3b2620', p: [p.x, p.y - r * 0.4, p.z], sway });
      b.add(new THREE.SphereGeometry(r, 9, 6), { c, c2, kind: 2, p: [p.x, y, p.z], s: [1, i % 2 ? 0.84 : 1.14, 1], sway });
      b.cyl(r * 0.5, r * 0.5, 0.05, 7, { c: '#c79a4a', p: [p.x, y + r * (i % 2 ? 0.84 : 1.12), p.z], sway });
      b.cyl(r * 0.1, r * 0.22, r * 1.1, 4, { c: '#c0392b', p: [p.x, y - r * (i % 2 ? 1.4 : 1.7), p.z], sway });
    }
  }
  /** Posts for the strings that have no house to hang from. */
  private poles(k: Kit) {
    for (const [x, z] of [[236.6, 1057.6], [235.4, 1075]]) this.w.stand(k, 'flagpole', x, TOWN.h, z, 0.6, { far: 300 });
  }

  /** Cloth with a word on it, waving over the street. */
  private signs() {
    const rod = new THREE.CylinderGeometry(0.022, 0.022, SIGN.w + 0.42, 5).rotateX(Math.PI / 2);
    const wood = patch(new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.8 }), 'rod');
    const cloth = drape(SIGN, 0.3, 5, 14);
    const mats = new Map<string, THREE.Material>();
    for (const q of [...JADE, ...CLOUD]) {
      const word = SIGNS[q[0]];
      if (!word) continue;
      let mat = mats.get(word[0]);
      if (!mat) mats.set(word[0], (mat = clothMat(paintSign(...word), SIGN)));
      const inn = q[0].startsWith('inn');
      const [u, v, up] = inn ? [-5.9, 5.9, 4.4] : [3.05, 4.1, 5.62];
      const [x, z] = spot(q, u, v);
      const y = VILLAGE.h + up;
      const m = new THREE.Mesh(cloth, mat);
      m.position.set(x, y, z);
      // The rod points out over the street, and the cloth hangs along it.
      m.rotation.y = q[3] - Math.PI / 2;
      m.castShadow = m.receiveShadow = true;
      const r = new THREE.Mesh(rod, wood);
      r.position.set(x + Math.sin(q[3]) * (SIGN.w / 2 - 0.05), y + 0.02, z + Math.cos(q[3]) * (SIGN.w / 2 - 0.05));
      r.rotation.y = q[3];
      this.w.group.add(m, r);
      this.w.mark(m, 230);
      this.w.mark(r, 160);
      if (inn) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, up + 0.3, 7).translate(0, (up + 0.3) / 2, 0), wood);
        pole.position.set(x - Math.sin(q[3]) * 0.08, VILLAGE.h, z - Math.cos(q[3]) * 0.08);
        pole.castShadow = true;
        this.w.group.add(pole);
        this.w.mark(pole, 230);
        this.w.heed({ solids: [{ x: pole.position.x, z: pole.position.z, hw: 0.08, hd: 0, rot: 0, y0: VILLAGE.h, y1: VILLAGE.h + up }], plats: [], lamps: [] });
      }
    }
  }

  /** What a shop sells, painted long ago on the side of its house. */
  private murals() {
    const mats = new Map<string, THREE.Material>();
    const wall = new THREE.PlaneGeometry(4.7, 1.28);
    for (const [town, piece, side, words] of MURALS) {
      const [, x, z, t] = town.find((q) => q[0] === piece)!;
      let mat = mats.get(words);
      if (!mat) {
        const paint = new THREE.MeshStandardMaterial({ map: paintMural(words), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.96 });
        mats.set(words, (mat = patch(paint, 'mural', () => undefined)));
      }
      const m = new THREE.Mesh(wall, mat);
      m.position.set(x + Math.cos(t) * side * 3.725, VILLAGE.h + 3.56, z - Math.sin(t) * side * 3.725);
      m.rotation.y = t + (side * Math.PI) / 2;
      m.receiveShadow = true;
      this.w.group.add(m);
      this.w.mark(m, 210);
    }
  }

  /** Quays, bridge, boats, beacon, and the well of the village. */
  waterside(k: Kit) {
    const { w } = this;
    w.stand(k, 'well', VILLAGE.x + 3, VILLAGE.h, VILLAGE.z + 4, -2.77, { far: 420, fine: 40 });
    const kinds = new Map<string, THREE.Matrix4[]>();
    for (const [p, x, z, t] of QUAYS) {
      const piece = k.pieces.get(p);
      if (!piece) continue;
      (kinds.get(p) ?? kinds.set(p, []).get(p)!).push(seat(x, CANAL.level, z, t));
      const q = settle(piece.notes, x, CANAL.level, z, t);
      for (const s of q.solids) s.free = true;
      w.heed(q);
    }
    for (const [p, mats] of kinds) w.places.crowds.push(new Crowd(w, k.pieces.get(p)!, k.mat, mats, 620, { near: 70 }));
    w.stand(k, 'moonbridge', MOON_BRIDGE.x, CANAL.level, MOON_BRIDGE.z, 0, { far: 900, afloat: true, fine: 80 });
    for (const [p, x, z, t] of HARBOUR) w.stand(k, p, x, w.hf.at(x, z) + (p === 'beacon' ? -0.05 : 0), z, t, { far: p === 'beacon' ? 1800 : p === 'lanterntree' ? 700 : 260, fine: p === 'beacon' ? 90 : 42 });
    // Boats ride at the quays, each in its own time.
    const bob = bobClip();
    BOATS.forEach(([p, x, z, t], i) => {
      const root = new THREE.Group();
      const boat = k.pieces.get(p);
      if (!boat) return;
      root.position.set(x, CANAL.level + 0.04, z);
      root.rotation.y = t;
      const hull = new THREE.Group();
      const body = new THREE.Mesh(boat.geo, k.mat);
      body.castShadow = body.receiveShadow = true;
      hull.add(body);
      if (boat.lit) hull.add(new THREE.Mesh(boat.lit, propMat));
      root.add(hull);
      w.group.add(root);
      root.updateMatrixWorld();
      for (const m of hull.children) w.mark(m as THREE.Mesh, 280);
      w.life.play(bob, hull).time = i * 2.3;
      const q = settle(boat.notes, x, CANAL.level + 0.04, z, t);
      for (const s of q.solids) s.free = true;
      w.heed(q);
    });
    const punt = k.pieces.get('sampan');
    if (punt) {
      const [root, hull] = [new THREE.Group(), new THREE.Group()];
      const body = new THREE.Mesh(punt.geo, k.mat);
      body.castShadow = body.receiveShadow = true;
      hull.add(body);
      if (punt.lit) hull.add(new THREE.Mesh(punt.lit, propMat));
      root.add(hull);
      w.group.add(root);
      const round = w.life.play(puntClip(), root);
      w.life.play(bob, hull).time = 5;
      w.punt = { root, get phase() { return (round.time / STROKE) % 1; } };
    }
    // The wheel of the mill turns with the stream.
    const [mx, my, mz, mt] = [186.4, CANAL.level + 1.72, 1048.6, 0.479];
    w.stand(k, 'millstand', mx, my, mz, mt, { far: 260, afloat: true });
    const wheel = k.pieces.get('millwheel');
    if (wheel) {
      const m = new THREE.Mesh(wheel.geo, k.mat);
      m.position.set(mx, my, mz);
      m.castShadow = m.receiveShadow = true;
      w.group.add(m);
      w.mark(m, 420);
      const square = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), mt);
      const turn = Array.from({ length: 5 }, (_, i) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (i / 4) * TAU).premultiply(square)).flatMap((q) => [q.x, q.y, q.z, q.w]);
      w.life.play(new THREE.AnimationClip('AN_Mill_Turn', 17, [new THREE.QuaternionKeyframeTrack('.quaternion', [0, 4.25, 8.5, 12.75, 17], turn)]), m);
    }
    const [bx, bz] = [HARBOUR[1][1], HARBOUR[1][2]];
    const by = w.hf.at(bx, bz);
    const steam = [...JADE, ...CLOUD].filter((q) => q[0] === 'shop_noodle').flatMap((q) => {
      const [x, z] = spot(q, 1.75, 2.8);
      const [x2, z2] = spot(q, 2.72, 2.8);
      const o = { n: 6, wide: 0.12, rise: 1.7, life: 2.6, size: [0.16, 0.7] as [number, number], c: '#f4f2ec', a: 0.3, drift: 0.7 };
      return [smoke(x, 48.9, z, o), smoke(x2, 48.6, z2, o)];
    });
    // Hearths: the kitchens of both inns, and a few houses.
    const hearths = ([[JADE, 'inn_jade_', 3.4, -4.6, 5.2], [CLOUD, 'inn_cloud_', 3.4, -4.6, 5.2], [JADE, 'court', -7, 0.6, 6], [JADE, 'house2', 2.4, -1.6, 6], [CLOUD, 'house1', 2.6, -2.4, 8.4], [CLOUD, 'house2', 2, -1.4, 6]] as const).map(([town, p, u, v, up]) => {
      const [x, z] = spot(town.find((q) => q[0] === p)!, u, v);
      return smoke(x, 47 + up, z);
    });
    const wheelSpray: Vent[] = [{ x: mx + Math.sin(mt) * 1.6, y: CANAL.level + 0.2, z: mz + Math.cos(mt) * 1.6, n: 9, wide: 0.6, rise: 0.7, life: 1.3, size: [0.2, 0.8], c: '#eef8f6', a: 0.4 }];
    w.puffs.set('towns', [
      ...steam,
      ...hearths,
      ...wheelSpray,
      { x: bx, y: by + 11.5, z: bz, n: 14, wide: 0.5, rise: 5, life: 2.2, size: [0.07, 0.02], c: '#ffb45a', a: 1, drift: 1.6, glow: 3 },
      smoke(bx, by + 12.6, bz, { n: 8, rise: 9, c: '#6e6a68', a: 0.22, drift: 9 }),
      ...LYING.filter((q) => q[0] === 'camp').flatMap(([, x, z]): Vent[] => [
        { x, y: TOWN.h + 0.35, z, n: 9, wide: 0.22, rise: 1.6, life: 1.1, size: [0.12, 0.03], c: '#ff9a3a', a: 1, drift: 0.3, glow: 2.6 },
        smoke(x, TOWN.h + 0.8, z, { rise: 5, a: 0.16 }),
      ]),
    ]);
  }

  /** Scanned goods and furniture. */
  goods(from: Shapes) {
    const { w } = this;
    const mat = scanMat('wares');
    const lay = (heap: Thing[], x: number, z: number, y: number, turn: number, far: number) => {
      const list = heap.map(([n, u, v, h, t, k = 1]): [string, number, number, number, number, number] => [n, u, v, t, k, h]);
      const [near, light] = [pile(from, list), pile(from, list, true)];
      const m = new THREE.Mesh(near, mat);
      m.name = 'goods';
      m.position.set(x, y, z);
      m.rotation.y = turn;
      m.castShadow = m.receiveShadow = true;
      m.updateMatrixWorld();
      m.matrixAutoUpdate = false;
      w.group.add(m);
      w.watch([{ mesh: m, far, shapes: [near, light], fine: 20 }]);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const solids = heap.flatMap(([n, u, v, h, t, k = 1]): Solid[] => {
        const b = BULK[n];
        if (!b || h > 0.4) return [];
        return [{ x: x + u * c + v * s, z: z - u * s + v * c, hw: b[0] * k, hd: b[1] * k, rot: t + turn, y0: y + h, y1: y + h + b[2] * k, free: true }];
      });
      w.heed({ solids, plats: [], lamps: [] });
    };
    for (const [heap, x, z, turn, up = 0] of LYING) lay(HEAPS[heap], x, z, w.ground(x, z, TOWN.h + 1) + up, turn, 130);
    for (const p of [...JADE, ...CLOUD]) {
      const room = ROOMS[p[0]];
      if (room) lay(HEAPS[room[0]], p[1], p[2], VILLAGE.h + room[1], p[3], 70);
    }
  }
}

/** A narrow cloth with a word down its length, a letter to a line. */
function paintSign(word: string, silk: string, thread: string) {
  const [w, h] = [160, 600];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    g.fillStyle = silk;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0, 0, 0, 0.05)';
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
    g.strokeStyle = g.fillStyle = thread;
    g.lineWidth = 5;
    g.strokeRect(11, 11, w - 22, h + 40);
    g.lineWidth = 1.6;
    g.strokeRect(20, 20, w - 40, h + 40);
    const step = Math.min(108, 440 / word.length);
    g.font = `600 ${Math.round(step * 0.96)}px Marcellus, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...word].forEach((q, i) => g.fillText(q, w / 2, 250 - ((word.length - 1) * step) / 2 + i * step));
    t.needsUpdate = true;
  };
  draw();
  // Once more when the lettering has come.
  void document.fonts.load('600 80px Marcellus').then(draw, () => undefined);
  return t;
}

/** Letters on lime plaster, as many summers have left them: thin where the rain runs, gone where the plaster has come away. */
function paintMural(words: string) {
  const [w, h] = [1128, 308];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(238, 230, 208, 0.34)';
    g.fillRect(6, 6, w - 12, h - 12);
    g.strokeStyle = g.fillStyle = '#26302f';
    g.lineWidth = 9;
    g.strokeRect(16, 16, w - 32, h - 32);
    g.lineWidth = 3;
    g.strokeRect(32, 32, w - 64, h - 64);
    const spread = [...words].join('\u200a');
    let size = 190;
    do g.font = `400 ${(size -= 4)}px Marcellus, serif`;
    while (g.measureText(spread).width > w - 130);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(spread, w / 2, h / 2 + size * 0.05);
    // Weather.
    const rng = new Rng(words.length * 131 + words.charCodeAt(0));
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 210; i++) {
      const [x, y, r] = [rng.range(0, w), rng.range(0, h), rng.range(2, 15)];
      g.globalAlpha = rng.range(0.1, 0.62);
      g.beginPath();
      for (let k = 0; k < 9; k++) g.lineTo(x + Math.cos((k / 9) * TAU) * r * rng.range(0.5, 1.4), y + Math.sin((k / 9) * TAU) * r * rng.range(0.4, 1.1));
      g.fill();
    }
    for (let i = 0; i < 90; i++) {
      const [x, y, long] = [rng.range(0, w), rng.range(-20, h * 0.7), rng.range(40, 240)];
      const run = g.createLinearGradient(0, y, 0, y + long);
      run.addColorStop(0, 'rgba(0,0,0,0)');
      run.addColorStop(0.3, `rgba(0,0,0,${rng.range(0.1, 0.42).toFixed(2)})`);
      run.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 1;
      g.fillStyle = run;
      g.fillRect(x, y, rng.range(2, 13), long);
    }
    g.globalAlpha = 0.2;
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
    t.needsUpdate = true;
  };
  draw();
  void document.fonts.load('400 80px Marcellus').then(draw, () => undefined);
  return t;
}
