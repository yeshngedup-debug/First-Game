import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import type { Fall } from './falls';
import type { TreeKind } from './flora';
import { overIsle, PALACE, paved, rimAt, TARNS, tarnAt, turfAt } from './isles';
import { ISLES } from './layout';
import { GLSL_FOG, hdr, U } from './materials';
import type { Kit } from './models';
import { Crowd, seat, settle } from './places';
import type { Vent } from './puffs';
import type { World } from './world';

const H = Math.PI / 2;
const BOTH = [-1, 1] as const;
/** A thing that stands on the palace isle: its name in the file, where in metres round the isle's middle, how high, and which way it looks. */
type Spot = [string, number, number, number, number];

/** What stands there once. */
const HALLS: Spot[] = [
  ['greathall', 0, 49.8, 0, 0], ['skytower', 0, 78.6, -86, 0],
  ['sign_scriptures', -78, 43.25, 42, H], ['sign_elixirs', 78, 43.25, 42, -H], ['sign_star', -48, 73.25, -86, H], ['sign_spirit', 48, 73.25, -86, -H],
];
const COURT: Spot[] = [['court0', 0, 0, 0, 0], ['court1', 0, 0, 0, 0], ['court2', 0, 0, 0, 0], ['court3', 0, 0, 0, 0], ['base_hall', 0, 42, 0, 0], ['base_tower', 0, 72, -86, 0], ['gate', 0, 0, 156, 0]];
/** And what stands there many times over. */
const HALLS_MANY: Spot[] = BOTH.flatMap((s): Spot[] => [
  ['gallery4', s * 51, 49.8, 0, 0], ['wing', s * 72.4, 49.8, 0, s > 0 ? 0 : Math.PI], ['sidehall', s * 78, 43.25, 42, -s * H], ['gallery4', s * 95.5, 42, -8, H], ['gallery8', s * 95.5, 42, 22, H],
  ['gallery4', s * 95.5, 42, 53, H], ['gallery4', s * 77, 42, 64.4, 0], ['wing', s * 78, 18, 104, 0], ['sidehall', s * 48, 73.25, -86, -s * H], ['wing', s * 51, 72, -116, 0],
]);
const COURT_MANY: Spot[] = [
  ['bridge', 0, 0, 208, 0], ['bridge', 186, 33.5, -37, H], ['bridge', -186, 33.5, -37, H],
  ...BOTH.flatMap((s): Spot[] => [
    ['cauldron', s * 17, 42, 45, 0], ['base_fly', s * 51, 42, 0, 0], ['base_wing', s * 72.4, 42, 0, s > 0 ? 0 : Math.PI],
    ['dragonpillar', s * 30, 0, 160, 0], ['dragonpillar', s * 30, 0, 126, Math.PI], ['dragonpillar', s * 38, 42, 60, 0], ['crane', s * 12, 49.8, 18.6, 0], ['crane', s * 26, 49.8, 18.6, 0],
    ...([[168, 0], [150, 0], [142, 0], [99, 18], [62, 42], [54, 42], [46, 42], [38, 42]] as const).map(([z, y]): Spot => ['stonelamp', s * 7.6, y, z, 0]),
  ]),
];
const PLANTERS: [number, number, number][] = BOTH.flatMap((s): [number, number, number][] => [[s * 26, 18, 104], [s * 42, 18, 104], [s * 58, 18, 98], [s * 62, 18, 76], [s * 44, 0, 150], [s * 44, 0, 136]]);
const isle = (name: string) => ISLES.find((q) => q.name === name)!;
/** Where the seat of heaven stands, for whoever comes to sit on it. */
export const THRONE = { x: PALACE.x, y: PALACE.top + 49.8, z: PALACE.z - 8 };
export const GLOBE = { x: isle('Starwatch').x - 2, z: isle('Starwatch').z };
export const MOONGATE = { x: isle('Moonrise').x + 2, z: isle('Moonrise').z };

/** Trees of the palace: blossoms in the planters of its courts, pines and blossoms on the hill behind and at its sides. */
export function palaceTrees() {
  const out: { x: number; y: number; z: number; s: number; kind: TreeKind }[] = [];
  const { x, z, top } = PALACE;
  PLANTERS.forEach(([a, y, b], i) => out.push({ x: x + a, y: top + y + 0.45, z: z + b, s: 0.62 + 0.12 * hash2(i, 5), kind: 'blossom' }));
  for (let i = 0; i < 900 && out.length < 190; i++) {
    const a = i * 2.39996;
    const d = 215 * Math.sqrt((i + 0.5) / 900);
    const [lx, lz] = [Math.cos(a) * d + (hash2(i, 1) - 0.5) * 9, Math.sin(a) * d + (hash2(i, 2) - 0.5) * 9];
    const [wx, wz] = [x + lx, z + lz];
    if (!overIsle(PALACE, wx, wz, 5) || paved(lx, lz) > -7 || (Math.abs(lz + 37) < 7 && Math.abs(lx) < 165) || tarnAt(wx, wz)) continue;
    // Groves with open turf between them, thickest behind the tower.
    if (Math.sin(lx * 0.052 + 1) * Math.sin(lz * 0.047 + 2.1) + (lz < -110 ? 0.45 : 0) < -0.12 + 0.5 * hash2(i, 3)) continue;
    if (out.some((q) => Math.hypot(q.x - wx, q.z - wz) < 6.5)) continue;
    const wet = TARNS.some((t) => Math.hypot(t.x - lx, t.z - lz) < t.r + 9);
    out.push({ x: wx, y: turfAt(PALACE, wx, wz) - 0.15, z: wz, s: 0.85 + hash2(i, 4) * 0.75, kind: wet ? 'willow' : hash2(i, 6) < 0.52 ? 'pine' : hash2(i, 7) < 0.7 ? 'blossom' : 'maple' });
  }
  return out;
}
/** The streams of its tarns go over the rim and never reach the ground. */
export const palaceFalls: Fall[] = TARNS.map((t) => ({ x: PALACE.x + t.to[0], y: PALACE.top + t.lip, z: PALACE.z + t.to[1], way: Math.atan2(t.to[0] - t.from[0], t.to[1] - t.from[1]), wide: 5.4, drop: 190, dash: 4.5, fray: true }));
/** Clouds that gather under the rock and round the steps, and the smoke of the cauldrons. */
export const palaceVents: Vent[] = [
  ...Array.from({ length: 26 }, (_, i): Vent => {
    const a = (i / 26) * TAU + hash2(i, 8) * 0.2;
    const e = rimAt(PALACE, a) * (0.82 + 0.34 * hash2(i, 9));
    return { x: PALACE.x + Math.cos(a) * e, y: PALACE.top - 48 - 46 * hash2(i, 10), z: PALACE.z + Math.sin(a) * e, n: 5, wide: 26, tall: 9, rise: 5, life: 46, size: [18, 40], c: '#f4f8fc', a: 0.42, drift: 24 };
  }),
  ...BOTH.map((s): Vent => ({ x: PALACE.x + s * 17, y: PALACE.top + 46.4, z: PALACE.z + 45, n: 14, wide: 0.5, rise: 13, life: 7, size: [0.35, 2.7], c: '#d9dde6', a: 0.34, drift: 6 })),
  // A thin mist lies over the courts at the foot of the stairs.
  ...[[0, 1.2, 120, 30], [0, 19, 74, 34], [-60, 43, 60, 20], [60, 43, 60, 20]].map(([x, y, z, wide]): Vent => ({ x: PALACE.x + x, y: PALACE.top + y, z: PALACE.z + z, n: 8, wide, long: 1, rise: 1, life: 22, size: [4, 9], c: '#f2f6fa', a: 0.1, drift: 9 })),
];

const veilMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uDetail: U.uDetail },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  // A curtain of light that parts for whoever walks through.
  fragmentShader: hdr(`uniform float uTime; uniform sampler2D uDetail; varying vec2 vU; varying vec3 vW; void main(){
    float a = texture2D(uDetail, vec2(vU.x * 0.42, vU.y * 0.05 - uTime * 0.012)).r, b = texture2D(uDetail, vec2(vU.x * 0.9 + 0.3, vU.y * 0.09 - uTime * 0.021)).r;
    float folds = smoothstep(0.42, 0.7, a * 0.6 + b * 0.5);
    float edge = smoothstep(0.0, 0.1, vU.x) * smoothstep(1.0, 0.9, vU.x) * smoothstep(1.0, 0.82, vU.y) * smoothstep(0.0, 0.05, vU.y);
    float near = smoothstep(2.5, 14.0, length(vW - cameraPosition));
    gl_FragColor = vec4(mix(vec3(1.0, 0.78, 0.38), vec3(0.75, 0.95, 1.0), vU.y) * (0.1 + folds * 0.55) * edge * near, 1.0); }`, 1.7),
});
/** A great ring of golden light with the marks of the eight directions, turning over the hall. English letters only: its marks are lines and stars. */
const ringMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uNight: U.uNight },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: hdr(`uniform float uTime, uNight; varying vec2 vP;
    float line(float d, float w){ return smoothstep(w, 0.0, abs(d)); }
    void main(){
      float r = length(vP), a = atan(vP.y, vP.x), g = 0.0;
      for (int i = 0; i < 3; i++) {
        float R = i == 0 ? 0.97 : i == 1 ? 0.78 : 0.52, s = i == 1 ? -0.05 : 0.035 + 0.03 * float(i);
        float b = a + uTime * s, n = i == 0 ? 48.0 : i == 1 ? 8.0 : 24.0;
        g += line(r - R, 0.006) + line(r - R + 0.028, 0.0035) * 0.7;
        float c = (fract(b / 6.28318 * n) - 0.5) / n * 6.28318 * r;
        if (i == 1) {
          // Three bars for each of the eight signs, whole or broken.
          float k = floor(fract(b / 6.28318) * 8.0);
          for (int j = 0; j < 3; j++) { float whole = step(1.0, mod(floor(k / exp2(float(j))), 2.0)); g += line(r - 0.87 + float(j) * 0.024, 0.007) * step(abs(c), 0.085) * (whole > 0.5 ? 1.0 : step(0.014, abs(c))); }
        } else g += line(c, 0.004) * step(R - 0.028, r) * step(r, R) * 0.8;
      }
      // An eight-pointed star of two squares inside.
      for (int i = 0; i < 2; i++) { float t = uTime * 0.03 + float(i) * 0.7854; vec2 q = abs(mat2(cos(t), sin(t), -sin(t), cos(t)) * vP); g += line(max(q.x, q.y) - 0.36, 0.004); }
      g *= 0.75 + 0.25 * sin(uTime * 0.8 + r * 9.0);
      g += 0.05 * smoothstep(1.0, 0.3, r) * smoothstep(0.0, 0.3, r);
      gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.92, 0.7), g * 0.4) * g * (0.42 + 0.5 * uNight), 1.0); }`, 1.9),
});
/** The disc of still light held by the moon gate. */
const moonMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uDetail: U.uDetail, uNight: U.uNight },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: hdr(`uniform float uTime, uNight; uniform sampler2D uDetail; varying vec2 vP; void main(){
    float r = length(vP); if (r > 1.0) discard;
    float n = texture2D(uDetail, vP * 0.13 + 0.3).g, m = texture2D(uDetail, vP * 0.4 + 0.7).r;
    float sea = smoothstep(0.52, 0.66, n * 0.75 + m * 0.3);
    float ripple = sin(r * 40.0 - uTime * 1.4) * 0.5 + 0.5;
    vec3 c = mix(vec3(0.9, 0.97, 1.0), vec3(0.62, 0.76, 0.86), sea) + 0.06 * ripple;
    float rim = pow(r, 6.0);
    gl_FragColor = vec4(c * (0.75 + 0.45 * uNight) + vec3(0.5, 0.8, 0.9) * rim * 0.4, 0.5 + 0.38 * rim + 0.1 * uNight); }`, 1.35),
});
/** Water that is let down the wall by the dragon, lies in its basin, or stands in the tarns and runs from them. */
const springMat = new THREE.ShaderMaterial({
  uniforms: U as unknown as Record<string, THREE.IUniform>,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: 'attribute vec3 aRun; varying vec3 vW, vR; void main(){ vR = aRun; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${GLSL_FOG}
    uniform sampler2D uDetail; uniform float uTime, uNight; varying vec3 vW, vR;
    void main(){
      // vR: how deep, how fast it runs, metres along.
      vec2 p = vW.xz; float run = vR.z - uTime * vR.y;
      float still = 1.0 - smoothstep(0.2, 1.2, vR.y);
      float a = mix(texture2D(uDetail, vec2(dot(p, vec2(0.05, 0.04)), run * 0.09)).r, texture2D(uDetail, p * 0.06 + uTime * vec2(0.01, 0.014)).r, still);
      float b = mix(texture2D(uDetail, vec2(dot(p, vec2(0.11, -0.09)), run * 0.17)).r, texture2D(uDetail, p * 0.13 - uTime * vec2(0.012, 0.007)).r, still);
      vec3 n = normalize(vec3((a - 0.5) * 0.34, 1.0, (b - 0.5) * 0.34));
      vec3 dir = vW - cameraPosition, v = normalize(-dir);
      float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 4.0), day = 1.0 - uNight * 0.75;
      vec3 r = reflect(-v, n);
      vec3 c = mix(vec3(0.5, 0.82, 0.78), vec3(0.1, 0.42, 0.5), smoothstep(0.1, 2.2, vR.x)) * day;
      c = mix(c, mix(uHorizon, uZenith, smoothstep(0.0, 0.55, r.y)), fr * 0.85) + uGlow * pow(max(dot(r, uSunDir), 0.0), 200.0) * 1.5;
      float foam = max(smoothstep(0.25, 0.02, vR.x) * 0.7, (1.0 - still) * smoothstep(0.52, 0.72, a * 0.6 + b * 0.5));
      c = mix(c, vec3(0.95, 0.98, 0.97) * day, foam * 0.8);
      gl_FragColor = vec4(applyFog(toLin(c), dir), smoothstep(0.0, 0.18, vR.x) * mix(0.72, 0.95, smoothstep(0.0, 2.0, vR.x)));
    }`,
});

/** Discs of water with a depth that falls away from the rim, and ribbons that run from them. */
function waters() {
  const pos: number[] = [];
  const run: number[] = [];
  const ix: number[] = [];
  const { x, z, top } = PALACE;
  const put = (a: number, b: number, y: number, fast: number, far: number) => {
    pos.push(x + a, y, z + b);
    run.push(Math.max(0, y - turfAt(PALACE, x + a, z + b)), fast, far);
  };
  for (const t of TARNS) {
    const base = pos.length / 3;
    const [A, R] = [56, 9];
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) put(t.x + Math.cos((i / A) * TAU) * (j / R) * (t.r + 1), t.z + Math.sin((i / A) * TAU) * (j / R) * (t.r + 1), top + t.level, 0, 0);
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) ix.push(base + j * (A + 1) + i, base + j * (A + 1) + i + 1, base + (j + 1) * (A + 1) + i, base + j * (A + 1) + i + 1, base + (j + 1) * (A + 1) + i + 1, base + (j + 1) * (A + 1) + i);
    const [dx, dz] = [t.to[0] - t.from[0], t.to[1] - t.from[1]];
    const l = Math.hypot(dx, dz);
    const first = pos.length / 3;
    const [N, C] = [Math.ceil(l), 6];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= C; i++) {
      const [k, u] = [j / N, ((i / C) * 2 - 1) * 3.2];
      const [a, b] = [t.from[0] + dx * k - (dz / l) * u, t.from[1] + dz * k + (dx / l) * u];
      const w = tarnAt(x + a, z + b);
      put(a, b, w ? w.y : turfAt(PALACE, x + a, z + b) - 0.02, 0.4 + k * 5, k * l);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < C; i++) { const q = first + j * (C + 1) + i; ix.push(q, q + C + 1, q + 1, q + 1, q + C + 1, q + C + 2); }
  }
  // The dragon's basin: half a round, before the wall of the great court.
  const base = pos.length / 3;
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    pos.push(x + Math.cos(a) * (j / 8) * 8.4, top + 18.9, z + 69.2 + Math.sin(a) * (j / 8) * 8.4);
    run.push(1.05, 0, 0);
  }
  for (let j = 0; j < 8; j++) for (let i = 0; i < 24; i++) { const q = base + j * 25 + i; ix.push(q, q + 1, q + 25, q + 1, q + 26, q + 25); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 3));
  g.setIndex(ix);
  return g;
}

/** The palace isle and what belongs to it, laid out once its models have come. The rock and the turf are the business of `World.isles`. */
export class Skyland {
  private rings: THREE.Mesh[] = [];
  private seal: THREE.Mesh;
  private near: { m: THREE.Mesh; x: number; z: number; far: number }[] = [];
  constructor(private w: World) {
    const { x, z, top } = PALACE;
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, far: number, px = 0, py = 0, pz = 0, size = 1, order = 4) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.scale.setScalar(size);
      m.renderOrder = order;
      w.group.add(m);
      this.near.push({ m, x: px || x, z: pz || z, far });
      return m;
    };
    add(waters(), springMat, 900, 0, 0, 0, 1, 2);
    add(new THREE.PlaneGeometry(10.6, 12), veilMat, 700, x, top + 6, z + 156);
    this.seal = add(new THREE.RingGeometry(0.001, 1, 96, 1).rotateX(-H), ringMat, 2600, x, top + 112, z, 46);
    const moon = add(new THREE.CircleGeometry(1, 64), moonMat, 1600, MOONGATE.x, turfAt(isle('Moonrise'), MOONGATE.x, MOONGATE.z) + 9.2, MOONGATE.z, 7.5);
    moon.rotation.y = H;
  }
  /** Stands the halls and the courts on their isle. */
  raise(halls: Kit, court: Kit) {
    const { w } = this;
    const { x, z, top } = PALACE;
    for (const [kit, spots] of [[halls, HALLS], [court, COURT]] as const) for (const [name, a, y, b, turn] of spots) w.stand(kit, name, x + a, top + y, z + b, turn, { far: name.startsWith('sign') ? 420 : 4600, fine: name === 'greathall' || name === 'skytower' ? 120 : 60, afloat: true });
    const many = (kit: Kit, spots: Spot[]) => {
      const by = new Map<string, THREE.Matrix4[]>();
      for (const [name, a, y, b, turn] of spots) {
        const p = kit.pieces.get(name);
        if (!p) continue;
        by.set(name, [...(by.get(name) ?? []), seat(x + a, top + y, z + b, turn)]);
        const q = settle(p.notes, x + a, top + y, z + b, turn);
        for (const s of q.solids) s.free = true;
        w.heed(q);
      }
      for (const [name, mats] of by) {
        const small = ['stonelamp', 'planter', 'crane', 'cauldron'].includes(name);
        w.places.crowds.push(new Crowd(w, kit.pieces.get(name)!, kit.mat, mats, small ? 420 : 4600, { near: small ? 40 : 95 }));
      }
    };
    many(halls, HALLS_MANY);
    many(court, [...COURT_MANY, ...PLANTERS.map(([a, y, b]): Spot => ['planter', a, y, b, 0])]);
    // The star globe on the western isle, and the moon gate on the eastern.
    const star = isle('Starwatch');
    const gy = turfAt(star, GLOBE.x, GLOBE.z) - 0.25;
    w.stand(court, 'globe_stand', GLOBE.x, gy, GLOBE.z, 0, { far: 1700, afloat: true });
    for (const [i, name] of ['globe_ring1', 'globe_ring2', 'globe_ring3'].entries()) {
      const p = court.pieces.get(name);
      if (!p) continue;
      const m = new THREE.Mesh(p.geo, court.mat);
      m.position.set(GLOBE.x, gy + 6.4, GLOBE.z);
      m.castShadow = true;
      if (p.lit) m.add(new THREE.Mesh(p.lit, w.propMat));
      w.group.add(m);
      this.rings[i] = m;
      this.near.push({ m, ...GLOBE, far: 1300 });
    }
    const moon = isle('Moonrise');
    w.stand(court, 'moongate', MOONGATE.x, turfAt(moon, MOONGATE.x, MOONGATE.z) - 0.2, MOONGATE.z, H, { far: 1700, afloat: true });
  }
  update(cam: THREE.PerspectiveCamera) {
    const t = U.uTime.value;
    for (const q of this.near) q.m.visible = Math.hypot(cam.position.x - q.x, cam.position.z - q.z) < q.far;
    this.rings.forEach((m, i) => m.rotation.set(0.42 + i * 0.5 + t * [0.05, -0.08, 0.02][i], t * [0.11, 0.17, -0.24][i], i * 0.4));
    this.seal.position.y = PALACE.top + 112 + Math.sin(t * 0.4) * 1.6;
  }
}
