import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import { GEYSERS, gush, WATERS, type Geyser } from './layout';
import { cragMat, GLSL_FOG, U } from './materials';
import type { Kit } from './models';
import type { Vent } from './puffs';
import type { World } from './world';

/** Hot springs one can sit in: how each looks out, where its rocks stand and which way its bath house faces. */
export const BATHS = WATERS.filter((q) => q.bath).map((q, i) => ({ q, turn: [0.5, 2.5, -1.1][i % 3] }));
/** Kept free of trees. */
export const FEATURE_CLEAR: [number, number, number][] = [
  ...GEYSERS.map((q): [number, number, number] => [q.x, q.z, (q.cone ? 9 : 11) * q.k]),
  ...BATHS.map(({ q }): [number, number, number] => [q.x, q.z, 15]),
];
/** The hot spring somebody stands or sits in. */
export const bathAt = (p: THREE.Vector3) => BATHS.find(({ q }) => Math.hypot(p.x - q.x, p.z - q.z) < q.r && p.y < q.level - 0.12 && p.y > q.level - 2)?.q;

/** Where the water stands at rest, over the foot of the geyser. */
const rest = (q: Geyser) => (q.cone ? 2.55 : 0.3) * q.k;
/** How far a pan stands out of the ground, so that no earth shows in its pool. */
const lift = (q: Geyser) => (q.cone ? 0 : 0.34 * q.k);

/**
 * Geysers. The graphics card throws the water: every drop knows when it leaves the mouth, how fast and how far aside, and falls back
 * as thrown things do. Before each eruption the pool swells into a dome, as at Strokkur; after it the steam drifts away downwind.
 */
export class Features {
  private g = new THREE.InstancedBufferGeometry();
  private tray: THREE.Object3D[] = [];
  readonly vents: Vent[] = [];
  readonly group = new THREE.Group();

  constructor(private w: World) {
    const rows: number[][] = [[], [], []];
    GEYSERS.forEach((q, n) => {
      q.y = w.hf.at(q.x, q.z) + 0.02;
      const y = q.y + rest(q);
      const drops = Math.round(340 + q.high * 17);
      const steam = Math.round(26 + q.high * 1.3);
      for (let i = 0; i < drops + steam; i++) {
        const [a, r] = [hash2(i, n + 3) * TAU, hash2(i, n + 11)];
        rows[0].push(q.x, y, q.z, i < drops ? (i + 0.5) / drops : (i - drops + 0.5) / steam);
        rows[1].push(q.high, (q.cone ? 0.42 : 0.8) * q.k, q.every, q.blow);
        rows[2].push(q.lag, a, r, i < drops ? 0 : 1);
      }
      this.vents.push({ x: q.x, y: y + 0.4, z: q.z, n: 11, wide: q.k * (q.cone ? 0.5 : 2.2), rise: 15 * q.k, life: 8, size: [1 * q.k, 5 * q.k], c: '#f4faf9', a: 0.17, drift: 11 });
      if (q.cone) this.vents.push({ x: q.x - 2.4 * q.k, y: q.y + 1.3 * q.k, z: q.z - 2.2 * q.k, n: 6, wide: 0.3, rise: 5, life: 5, size: [0.4, 1.9], c: '#f4faf9', a: 0.16, drift: 5 });
    });
    for (const { q } of BATHS) {
      this.vents.push({ x: q.x, y: q.level + 0.2, z: q.z, n: 22, wide: 6.4, rise: 4.4, life: 7, size: [1.1, 3.6], c: '#f7fbfb', a: 0.24, drift: 4 });
      this.vents.push({ x: q.x, y: q.level + 1, z: q.z, n: 8, wide: 4, rise: 17, life: 13, size: [2.4, 8], c: '#f7fbfb', a: 0.17, drift: 15 });
    }
    const { g } = this;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    ['iAt', 'iHow', 'iWay'].forEach((k, i) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(rows[i]), 4)));
    g.instanceCount = rows[0].length / 4;
    const jets = new THREE.Mesh(g, jetMat());
    jets.name = 'geysers';
    jets.frustumCulled = false;
    jets.renderOrder = 4;
    this.group.add(jets, pools());
  }

  /** Stone and timber, once they have been fetched. */
  raise(k: Kit, crags: Kit | null) {
    const { w } = this;
    for (const q of GEYSERS) w.stand(k, q.cone ? 'cone' : 'pan', q.x, q.y! + lift(q), q.z, q.lag * 1.7, { far: 700, scale: q.k, fine: 90 });
    const rock = cragMat({ c: '#7f8286', top: '#e9f1f8', moss: 0 });
    for (const { q, turn } of BATHS) {
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      // The house looks along `turn` over the water, its steps in it.
      const [hx, hz] = [q.x - s * 7.6, q.z - c * 7.6];
      w.stand(k, 'bathhouse', hx, q.level + 0.35, hz, turn, { far: 420, fine: 60 });
      const at = (a: number, r: number) => [q.x + Math.sin(turn + a) * r, q.z + Math.cos(turn + a) * r] as const;
      if (crags) {
        // Rocks all round but for the house and the way in; the largest behind, against the wind.
        for (let i = 0; i < 25; i++) {
          const a = 0.62 + (i / 24) * (TAU - 1.24) + Math.PI + (hash2(i, 4) - 0.5) * 0.14;
          const open = Math.abs(Math.atan2(Math.sin(a - 0.5), Math.cos(a - 0.5)));
          if (open < 0.3) continue;
          const big = 0.42 + 0.75 * hash2(i, 9) ** 2 + (i % 6 === 2 ? 0.55 : 0);
          const [x, z] = at(a, 7.5 + hash2(i, 6) * 0.9 + big * 0.35);
          w.stand(crags, i % 2 ? 'boulder1' : 'boulder2', x, w.hf.at(x, z) - big * 0.24, z, hash2(i, 12) * TAU, { far: 420, scale: big * 1.5, mat: rock, fine: 40, notes: false });
          if (big > 0.7) w.heed({ solids: [{ x, z, hw: big * 0.8, hd: 0, rot: 0, y0: w.hf.at(x, z) - 1, y1: w.hf.at(x, z) + big * 1.1 } as never], plats: [], lamps: [] });
        }
        // Flat ones to step in by.
        for (const [r, up] of [[8.6, 0.42], [7.1, 0.1], [5.9, -0.22]]) {
          const [x, z] = at(0.5, r);
          w.stand(crags, 'boulder2', x, q.level + up - 0.5, z, r, { far: 260, scale: 0.8, mat: rock, fine: 40, notes: false });
        }
      }
      const [tx, tz] = at(-0.5, 2.1);
      const tray = w.stand(k, 'tray', tx, q.level, tz, 1, { far: 60 });
      if (tray) {
        tray.userData.home = [tx, tz, q.level];
        this.tray.push(tray);
      }
    }
  }

  update() {
    const t = U.uTime.value;
    for (const m of this.tray) {
      if (!m.visible) continue;
      const [x, z, y] = m.userData.home;
      m.position.set(x + Math.sin(t * 0.13) * 0.9, y + 0.012 * Math.sin(t * 1.4), z + Math.cos(t * 0.11) * 0.7);
      m.rotation.set(0.012 * Math.sin(t * 1.1), t * 0.05, 0.012 * Math.cos(t * 1.3));
      m.updateMatrix();
      m.updateMatrixWorld(true);
    }
  }
}

/** How strongly water leaves the mouth, `b` seconds into an eruption that lasts `blow`: the same curve as `gush`, for the graphics card. */
const GLSL_GUSH = 'float gush(float b, float blow){ return b < 0.0 || b > blow ? 0.0 : smoothstep(0.0, 0.35, b) * smoothstep(blow, blow * 0.5, b) * (0.86 + 0.14 * sin(b * 5.0)); }';

function jetMat() {
  return new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 iAt, iHow, iWay; uniform float uTime; varying vec2 vQ; varying vec4 vK; varying vec3 vW; ${GLSL_GUSH}
      const float G = 9.0;
      void main(){
        float high = iHow.x, wide = iHow.y, every = iHow.z, blow = iHow.w, seed = iAt.w, r = iWay.z;
        float clock = uTime + iWay.x, T = mod(clock, every);
        vec2 side = vec2(cos(iWay.y), sin(iWay.y));
        vec3 c = iAt.xyz, along = vec3(0.0, 1.0, 0.0); float size, a, t;
        gl_Position = vec4(0.0, 0.0, 9.0, 1.0); vQ = vec2(9.0); vK = vec4(0.0); vW = c;
        if (iWay.w < 0.5) {
          // A drop: thrown once in every span of flight, for as long as the mouth is blowing.
          float v = sqrt(2.0 * G * high), span = 2.0 * v / G * 1.04;
          t = mod(T - seed * span, span);
          float s = gush(T - t, blow);
          if (T - t < 0.0 || s < 0.02) return;
          // Most of the water falls short of the top; the top is only spray.
          float q = sqrt(s) * mix(1.0, 0.3, r * r * r);
          v *= q;
          float y = v * t - 0.5 * G * t * t;
          if (y < -1.6) return;
          c.xz += side * wide * (0.2 + 0.5 * r) + side * v * (0.012 + 0.05 * r * r) * t + vec2(0.86, 0.51) * t * t * (0.05 + 0.3 * r * r * r);
          c.y += y;
          float vy = v - G * t;
          along = normalize(vec3(side.x * v * 0.05, vy, side.y * v * 0.05));
          size = (0.16 + 0.3 * t) * (0.5 + high * 0.017) * (0.7 + 0.6 * r);
          a = smoothstep(0.0, 0.08, t) * smoothstep(span, span * 0.7, t) * (0.5 + 0.5 * s);
          float fast = clamp(abs(vy) * 0.13, 0.15, 2.2);
          vK = vec4(seed * 17.0 + iWay.y, 0.0, fast, a);
        } else {
          // Steam: born all the way up the column, and slow to go.
          float at = seed * blow * 0.95, life = 9.0;
          t = (T - at) / life;
          if (t < 0.0 || t > 1.0) return;
          float s = gush(at, blow);
          c.y += high * s * r * 0.95 + 9.0 * t;
          c.xz += side * (1.0 + high * 0.05) * (0.4 + 2.2 * t) + vec2(0.86, 0.51) * (4.0 + high * 0.4) * t * t;
          size = mix(1.2, 3.2, t) * (0.7 + high * 0.055);
          a = 0.42 * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.35, t) * s;
          vK = vec4(seed * 17.0 + iWay.y, 1.0, 0.0, a);
        }
        vec4 mv = viewMatrix * vec4(c, 1.0);
        float d = -mv.z;
        vK.w *= iWay.w > 0.5 ? smoothstep(size * 0.3, size + 2.0, d) : smoothstep(0.3, 1.2, d);
        if (vK.w < 0.004) return;
        vec2 up = (viewMatrix * vec4(along, 0.0)).xy;
        up = length(up) > 0.05 ? normalize(up) : vec2(0.0, 1.0);
        vec2 p = position.xy * size;
        if (iWay.w < 0.5) p = up * p.y * (1.0 + vK.z) + vec2(up.y, -up.x) * p.x * 0.62;
        mv.xy += p;
        vW = (inverse(viewMatrix) * mv).xyz; vQ = position.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `${GLSL_FOG}
      uniform sampler2D uDetail; uniform float uTime, uNight; varying vec2 vQ; varying vec4 vK; varying vec3 vW;
      void main(){
        float r = dot(vQ, vQ);
        if (r > 1.0) discard;
        bool steam = vK.y > 0.5;
        float n = steam ? texture2D(uDetail, vQ * 0.23 + vK.x).r * 0.62 + texture2D(uDetail, vQ * 0.6 + vK.x * 0.7).g * 0.38
                        : texture2D(uDetail, vQ * vec2(0.5, 0.26) + vK.x).g * 0.55 + texture2D(uDetail, vQ * vec2(1.3, 0.7) + vK.x * 1.3).r * 0.45;
        float a = steam ? smoothstep(0.0, 0.75, (1.0 - r) * (0.35 + n * 1.25) - 0.12) : smoothstep(0.1, 0.62, (1.0 - r) * (0.25 + n * 1.5) - 0.1);
        a *= vK.w;
        if (a < 0.004) discard;
        float up = 0.5 + 0.5 * vQ.y, day = 1.0 - uNight * 0.7;
        vec3 dir = vW - cameraPosition;
        // Against the sun the spray lights up.
        float glow = pow(max(dot(normalize(dir), uSunDir), 0.0), 6.0) * (1.0 - uNight);
        vec3 c = steam ? mix(uHorizon, vec3(1.0), 0.6) * (0.74 + 0.34 * up) : mix(vec3(0.72, 0.86, 0.9), vec3(1.0), smoothstep(0.35, 0.75, n)) * (0.86 + 0.22 * up);
        c = toLin(min(c * mix(vec3(1.0), vec3(0.62, 0.8, 1.05), uNight), 1.0)) * day * 1.12 + uGlow * glow * 0.7;
        gl_FragColor = vec4(applyFog(c, dir) * a, a);
      }`,
  });
}

/** The water in the mouths: deep blue over the pipe, green where it is shallow, and never quite still. */
function pools() {
  const pos: number[] = [];
  const at: number[] = [];
  const how: number[] = [];
  const idx: number[] = [];
  const [R, A] = [12, 44];
  for (const q of GEYSERS) {
    const base = pos.length / 3;
    const wide = (q.cone ? 0.85 : 3.25) * q.k;
    for (let j = 0; j <= R; j++)
      for (let i = 0; i <= A; i++) {
        const [a, r] = [(i / A) * TAU, j / R];
        pos.push(q.x + Math.cos(a) * r * wide, q.y! + rest(q), q.z + Math.sin(a) * r * wide);
        at.push(r, q.every, q.blow, q.lag);
        how.push(q.k * (q.cone ? 0.5 : 1), q.cone ? 1 : 0);
        if (j < R && i < A) {
          const k = base + j * (A + 1) + i;
          idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
        }
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 2));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 aAt; attribute vec2 aHow; uniform float uTime; varying vec3 vW; varying vec4 vS; ${GLSL_GUSH}
      void main(){
        float r = aAt.x, T = mod(uTime + aAt.w, aAt.y);
        // A dome of water over the rising steam, just before it bursts; then the pool is drained, and fills again.
        float swell = smoothstep(aAt.y - 1.15, aAt.y - 0.02, T), boil = smoothstep(aAt.y - 5.0, aAt.y - 0.5, T);
        float low = smoothstep(0.2, aAt.z, T) * (1.0 - smoothstep(aAt.z, aAt.y * 0.8, T));
        vec4 w = modelMatrix * vec4(position, 1.0);
        float d = 1.0 - r * r;
        w.y += aHow.x * (swell * swell * 1.15 * d * d - low * 0.5 + boil * 0.05 * sin(uTime * 11.0 + r * 14.0) * d);
        vW = w.xyz; vS = vec4(r, boil, gush(T, aAt.z), aHow.y);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${GLSL_FOG}
      uniform sampler2D uDetail; uniform float uTime, uNight; varying vec3 vW; varying vec4 vS;
      void main(){
        float r = vS.x, rough = 0.25 + vS.y * 1.6 + vS.z * 2.0;
        float a = texture2D(uDetail, vW.xz * 0.13 + uTime * vec2(0.03, 0.045)).r, b = texture2D(uDetail, vW.zx * 0.27 - uTime * vec2(0.05, 0.02)).r;
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        if (n.y < 0.0) n = -n;
        n = normalize(n + vec3((a - 0.5) * rough, 0.0, (b - 0.5) * rough));
        vec3 dir = vW - cameraPosition, v = normalize(-dir), q = reflect(-v, n);
        float day = 1.0 - uNight * 0.72;
        vec3 deep = mix(vec3(0.02, 0.2, 0.42), vec3(0.06, 0.55, 0.72), smoothstep(0.1, 0.5, r));
        deep = mix(deep, vec3(0.45, 0.86, 0.78), smoothstep(0.45, 0.82, r));
        deep = mix(deep, vec3(0.96, 0.86, 0.5), smoothstep(0.8, 1.0, r) * 0.8);
        // Bubbles crowd the middle when it boils.
        float froth = smoothstep(0.62, 0.8, a * 0.5 + b * 0.5 + vS.y * 0.24 * (1.0 - r) + vS.z * 0.5);
        deep = mix(deep, vec3(0.93, 0.98, 1.0), froth * (vS.y * 0.7 + vS.z));
        float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 c = mix(deep * day, mix(uHorizon, uZenith, smoothstep(0.0, 0.55, q.y)), fr * 0.8) + uGlow * pow(max(dot(q, uSunDir), 0.0), 140.0) * 1.2;
        gl_FragColor = vec4(applyFog(toLin(c), dir), mix(0.94, 0.0, smoothstep(0.86, 1.0, r)));
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.name = 'geyser-pools';
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

/** What the player hears and feels of the geysers: `did` is called with 'swell' and 'burst' as each comes to that point. */
export function geysersNear(p: THREE.Vector3, was: number, now: number, did: (what: 'swell' | 'burst', q: Geyser, d: number) => void) {
  for (const q of GEYSERS) {
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    if (d > 260) continue;
    const [a, b] = [was + q.lag, now + q.lag];
    if (Math.floor(b / q.every) > Math.floor(a / q.every)) did('burst', q, d);
    else if (Math.floor((b + 2) / q.every) > Math.floor((a + 2) / q.every)) did('swell', q, d);
  }
}
/** The geyser whose column stands over a spot at this moment. */
export const spoutAt = (p: THREE.Vector3) => GEYSERS.find((q) => Math.hypot(p.x - q.x, p.z - q.z) < reachOf(q) && p.y > q.y! - 1 && gush(q, U.uTime.value) > 0.15 && p.y < q.y! + q.high * gush(q, U.uTime.value));
const reachOf = (q: Geyser) => (q.cone ? 1.9 : 3) * q.k;
