import * as THREE from 'three';
import { clamp, hash2, lerp, Rng, TAU } from '../core/math';
import { PALACE, tarnAt } from './isles';
import { COURT_KEEP, COURT_TURN, courtAt, N, SUNKEN, type Heightfield } from './heightfield';
import { HALF, reaches, SIZE, WATERS, type Water } from './layout';
import { GLSL_FOG, GLSL_LAMP, GLSL_TERRAIN, inject, patch, U } from './materials';

/** Carp, their golden and dark cousins, the small blue fish of the sea, silver ones, and those that have drunk so much qi that they glow. */
const KIND = { red: 0, gold: 1, dark: 2, blue: 3, silver: 4, spirit: 5 } as const;
type Kind = keyof typeof KIND;

/** Fish that keep together: they circle one spot, between two depths. */
interface School {
  x: number;
  z: number;
  /** Middle, floor and ceiling of the water they keep to. */
  y: number;
  low: number;
  level: number;
  r: number;
  fish: number[][];
}

/**
 * A carp of one metre, nose towards +z. Its head is a fifth of the body, the back rises highest behind it, and the root of the tail stays
 * thick and round. aFin: what a point belongs to (0 body, 1 fin, 2 eye), its place across a fin, and how far out from the root.
 */
function carp() {
  const pos: number[] = [];
  const fin: number[] = [];
  const ix: number[] = [];
  // Along the body: place, half width, height of the back, depth of the belly.
  const RINGS = [
    [0.4, 0.012, 0.011, 0.013], [0.387, 0.033, 0.025, 0.027], [0.355, 0.052, 0.043, 0.042], [0.305, 0.069, 0.061, 0.057], [0.24, 0.083, 0.08, 0.07],
    [0.15, 0.093, 0.098, 0.081], [0.05, 0.094, 0.103, 0.085], [-0.05, 0.085, 0.097, 0.079], [-0.15, 0.068, 0.081, 0.066], [-0.24, 0.049, 0.061, 0.051],
    [-0.32, 0.034, 0.046, 0.041], [-0.38, 0.025, 0.041, 0.038], [-0.4, 0.012, 0.036, 0.034],
  ];
  const M = 14;
  RINGS.forEach(([z, w, up, down], i) => {
    for (let j = 0; j < M; j++) {
      const a = (j / M) * TAU;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      pos.push(w * s, (c > 0 ? up : down) * c, z);
      fin.push(0, j / M, 0);
      if (!i) continue;
      const [p, q] = [i * M + j, i * M + ((j + 1) % M)];
      ix.push(p - M, p, q, p - M, q, q - M);
    }
  });
  // The mouth, closed.
  for (let j = 1; j < M - 1; j++) ix.push(0, j, j + 1);
  const at = (z: number, k: 2 | 3) => {
    const i = Math.max(1, RINGS.findIndex((r) => r[0] <= z));
    const [a, b] = [RINGS[i - 1], RINGS[i]];
    return lerp(a[k], b[k], (a[0] - z) / (a[0] - b[0]));
  };
  /** A fin: `f` gives a point from its place across (0 to 1) and out (0 to 1). */
  const web = (nu: number, nv: number, f: (u: number, v: number) => [number, number, number]) => {
    const o = pos.length / 3;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        pos.push(...f(i / nu, j / nv));
        fin.push(1, i / nu, j / nv);
        if (i && j) {
          const p = o + i * (nv + 1) + j;
          ix.push(p - nv - 2, p - nv - 1, p, p - nv - 2, p, p - 1);
        }
      }
  };
  // The tail: two lobes with a notch between.
  web(8, 5, (u, v) => {
    const k = Math.abs(2 * u - 1);
    const out = 0.09 + 0.17 * k ** 1.4 * (1 - 0.18 * k ** 8);
    return [0, lerp((0.5 - u) * 0.072, (0.5 - u) * 0.29, v ** 0.85), -0.38 - out * v];
  });
  // Along the back, tall in front.
  web(9, 3, (u, v) => {
    const z = lerp(0.12, -0.2, u);
    const tall = Math.min(1, u * 7 + 0.12) ** 0.6 * (0.098 - 0.058 * u);
    return [0, at(z, 2) - 0.006 + tall * v, z - (0.05 + 0.03 * u) * v];
  });
  web(4, 3, (u, v) => {
    const z = lerp(-0.2, -0.275, u);
    return [0, -at(z, 3) + 0.006 - (0.082 - 0.035 * u) * v, z - 0.055 * v];
  });
  for (const s of [-1, 1]) {
    // Breast fins stand out like fans, the pair behind them hangs lower.
    web(6, 4, (u, v) => {
      const a = lerp(0.18, 1.42, u);
      const r = 0.175 * (1 - 0.3 * u * u) * v * (1 - 0.1 * Math.sin(u * 3.14) * (v > 0.99 ? -1 : 0));
      return [s * (0.066 + Math.cos(a) * r), -0.043 - 0.045 * v - 0.012 * u, 0.235 - 0.03 * u - Math.sin(a) * r];
    });
    web(4, 3, (u, v) => {
      const a = lerp(0.35, 1.4, u);
      const r = 0.098 * (1 - 0.25 * u * u) * v;
      return [s * (0.04 + Math.cos(a) * r * 0.75), -0.072 - 0.045 * v, -0.02 - 0.024 * u - Math.sin(a) * r];
    });
    const o = pos.length / 3;
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j < 7; j++) {
        const [b, a] = [(i / 4) * (Math.PI / 2), (j / 7) * TAU];
        const [cx, r] = [Math.cos(b), Math.sin(b)];
        pos.push(s * (0.058 + cx * 0.011), 0.02 + Math.cos(a) * r * 0.0135, 0.318 + Math.sin(a) * r * 0.0135);
        fin.push(2, 0, cx);
        if (i) {
          const [p, q] = [o + i * 7 + j, o + i * 7 + ((j + 1) % 7)];
          if (s > 0) ix.push(p - 7, q, p, p - 7, q - 7, q);
          else ix.push(p - 7, p, q, p - 7, q, q - 7);
        }
      }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(fin, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Most fish drawn at once. */
const SHOWN = 460;

/** Swims every fish: round its spot, a wave running from head to tail, and out of a swimmer's way. The processor only says where they live. */
function fishMat() {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, roughness: 0.3 });
  return patch(mat, 'fish', (s) => {
    s.vertexShader = inject(
      s.vertexShader,
      'common',
      `attribute vec3 aFin; attribute vec4 iHome, iSwim, iRoom; uniform float uTime; uniform vec3 uPlayer;
      varying vec3 vF, vFin, vAtW; varying vec3 vKin;
      vec3 gP, gN;
      vec3 way(float a, float seed){
        float r = iHome.w * (1.0 + 0.2 * sin(a * 2.0 + iRoom.w * 3.0) + 0.1 * sin(a * 3.0 + seed * 17.0));
        vec2 e = vec2(cos(a), sin(a) * iRoom.z) * r; float k = cos(iRoom.w), l = sin(iRoom.w);
        return vec3(iHome.x + e.x * k - e.y * l, iHome.y + sin(a * 2.3 + seed * 6.283) * 0.3, iHome.z + e.x * l + e.y * k);
      }
      void swim(){
        float seed = fract(iSwim.w) * 1.02, kind = floor(iSwim.w), size = iSwim.z, v = abs(iSwim.y) * iHome.w;
        float slow = uTime * 0.43 + iRoom.w * 5.0 + seed, pace = 1.0 + 0.4 * cos(slow);
        float a = iSwim.x + iSwim.y * (uTime + 0.93 * sin(slow)), sg = sign(iSwim.y);
        vec3 c = way(a, seed), f = normalize(way(a + sg * 0.03, seed) - c);
        // They make room for whoever swims among them.
        vec3 off = c - uPlayer - vec3(0.0, 0.8, 0.0); float d = length(off), shy = smoothstep(3.2, 0.5, d);
        c += off / max(d, 0.1) * shy * 1.7; f = normalize(f + off / max(d, 0.1) * shy);
        c.y = clamp(c.y, iRoom.x + size * 0.12, iRoom.y - size * 0.16);
        vec3 q = position, n = normal; float fin = step(0.5, aFin.x) * step(aFin.x, 1.5);
        // Fish of the open sea are slimmer; the spirits among them trail long tails.
        if (kind > 2.5 && kind < 4.5) q.xy *= mix(vec2(0.72, 0.84), vec2(0.6, 0.8), fin);
        if (kind > 4.5 && q.z < -0.38) { q.z = -0.38 + (q.z + 0.38) * 2.1; q.y *= 1.25; }
        float beat = 6.283 * clamp(1.15 * v / size, 0.7, 3.4), ph = uTime * beat + seed * 40.0 + q.z * 6.2;
        float w = smoothstep(0.42, -0.72, q.z), k = 0.02 + 0.125 * w * w * (0.55 + 0.45 * pace) + 0.05 * shy * w;
        q.x += sin(ph) * k;
        float dx = cos(ph) * 6.2 * k; n = normalize(vec3(n.x, n.y, n.z - n.x * dx));
        // Breast fins paddle, and every web of skin lags behind its root.
        if (fin > 0.5 && q.z > -0.2 && abs(position.x) > 0.02) { float row = sin(uTime * 2.3 + seed * 30.0 + sign(position.x) * 0.5) * aFin.z; q.y += row * 0.035; q.z += row * 0.02; }
        vec3 sd = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = cross(f, sd);
        // They lean into the bend.
        float roll = -sg * 0.16; vec3 s2 = sd * cos(roll) + up * sin(roll); up = up * cos(roll) - sd * sin(roll);
        gP = c + (s2 * q.x + up * q.y + f * q.z) * size; gN = s2 * n.x + up * n.y + f * n.z;
        vF = position; vFin = aFin; vKin = vec3(kind, seed, iRoom.y); vAtW = gP;
      }`,
    );
    s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'transformed = gP;').replace('#include <beginnormal_vertex>', 'swim(); vec3 objectNormal = gN;');
    s.fragmentShader = inject(
      s.fragmentShader,
      'common',
      `varying vec3 vF, vFin, vAtW, vKin; uniform sampler2D uDetail; uniform float uNight; float gShine, gSlick; vec3 gGlow;\n${GLSL_LAMP}`,
    );
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `float kind = vKin.x, seed = vKin.y; gShine = 0.0; gSlick = 0.3; gGlow = vec3(0.0);
      float up = vF.y / 0.09, ang = atan(vF.x, vF.y);
      // Two sets of blots, each fish with its own.
      float b1 = texture2D(uDetail, vec2(vF.z * 0.34 + seed * 3.7, ang * 0.05 + seed * 7.1)).g, b2 = texture2D(uDetail, vec2(vF.z * 0.41 + seed * 5.3 + 0.5, ang * 0.06 + seed * 2.9)).g;
      vec3 c = vec3(0.9, 0.87, 0.81), web = vec3(0.88, 0.88, 0.86);
      float back = smoothstep(-0.35, 0.15, up), head = smoothstep(0.255, 0.275, vF.z);
      if (kind < 0.5) {
        // Red on white: patches above the middle of the flank, none before the tail; one in five carries a single spot on its brow.
        float lone = step(0.8, seed);
        float red = smoothstep(0.5, 0.525, b1) * back * smoothstep(-0.33, -0.28, vF.z) * (1.0 - smoothstep(0.3, 0.325, vF.z));
        float spot = smoothstep(0.042, 0.036, length(vec2(vF.x, vF.z - 0.285))) * step(0.0, up);
        c = mix(c, vec3(0.74, 0.085, 0.018), mix(red, spot, lone));
      } else if (kind < 1.5) {
        c = mix(vec3(0.95, 0.72, 0.3), vec3(0.8, 0.4, 0.05), smoothstep(0.0, 1.0, up)); web = vec3(0.95, 0.72, 0.3); gShine = 0.55;
      } else if (kind < 2.5) {
        // Black, broken by red and white.
        c = mix(vec3(0.022, 0.024, 0.03), mix(vec3(0.88, 0.84, 0.78), vec3(0.72, 0.09, 0.02), smoothstep(0.49, 0.51, b2)), smoothstep(0.49, 0.515, b1));
        web = mix(vec3(0.03), vec3(0.85), smoothstep(0.15, 0.55, vFin.z));
      } else if (kind < 3.5) {
        c = mix(vec3(0.62, 0.72, 0.76), vec3(0.02, 0.2, 0.42), smoothstep(-0.1, 0.45, up)); c = mix(c, vec3(0.95, 0.7, 0.12), smoothstep(0.1, 0.02, abs(up - 0.12)) * 0.8); web = vec3(0.9, 0.72, 0.2); gShine = 0.45;
      } else if (kind < 4.5) {
        float bar = smoothstep(0.0, 0.5, sin(vF.z * 62.0 + sin(ang * 3.0) * 1.2)) * smoothstep(0.2, 0.6, up);
        c = mix(vec3(0.74, 0.79, 0.8), vec3(0.06, 0.16, 0.2), smoothstep(0.0, 0.55, up)); c = mix(c, vec3(0.01, 0.04, 0.06), bar * 0.8); web = vec3(0.5, 0.58, 0.58); gShine = 0.6;
      } else {
        c = mix(vec3(0.5, 0.95, 0.9), vec3(0.08, 0.5, 0.56), smoothstep(-0.2, 0.7, up)); web = vec3(0.55, 1.0, 0.92);
        gGlow = vec3(0.05, 0.75, 0.62) * (0.35 + 0.65 * smoothstep(0.45, 0.6, b1)) + vec3(0.1, 1.1, 0.9) * step(0.5, vFin.x) * vFin.z * 0.6;
      }
      if (vFin.x < 0.5) {
        // Scales lie in rows, each lapping the next; the head has none.
        vec2 sc = vec2(vF.z * 44.0, ang * 7.0); sc.x += 0.5 * mod(floor(sc.y), 2.0); vec2 e = fract(sc) - vec2(0.38, 0.5);
        float lap = smoothstep(0.34, 0.6, length(e)) * (1.0 - head) * smoothstep(-0.39, -0.36, vF.z);
        c *= 1.0 - 0.34 * lap; gSlick = mix(0.22, 0.5, lap);
        // The edge of the gill.
        c *= 1.0 - 0.45 * smoothstep(0.006, 0.0, abs(vF.z - 0.235 - 0.02 * cos(ang))) * step(0.35, abs(ang)) * step(abs(ang), 2.6);
      } else if (vFin.x < 1.5) {
        float ray = 0.5 + 0.5 * sin(vFin.y * 75.0);
        c = mix(c, web, smoothstep(0.0, 0.3, vFin.z)) * (0.78 + 0.22 * ray); gShine *= 0.3; gSlick = 0.45;
        diffuseColor.a = mix(0.95, 0.42 + 0.22 * ray, smoothstep(0.05, 0.8, vFin.z));
      } else {
        c = mix(mix(vec3(0.02), vec3(0.75, 0.6, 0.25), smoothstep(0.72, 0.5, vFin.z)), vec3(0.03), smoothstep(0.35, 0.1, vFin.z)); gSlick = 0.08; gShine = 0.0;
      }
      diffuseColor.rgb = c;
      if (uDive.w <= 0.0) {
        // From above it is seen through the water, less and less the deeper it swims and the flatter one looks.
        vec3 v = normalize(cameraPosition - vAtW); float rim = 0.08 + 0.92 * pow(1.0 - max(v.y, 0.0), 4.0);
        diffuseColor.a *= exp(-max(0.0, vKin.z - vAtW.y) * 0.62 / max(v.y, 0.22)) * (1.0 - rim) * step(0.0, v.y);
        if (diffuseColor.a < 0.02) discard;
      }`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = gSlick;');
    s.fragmentShader = inject(s.fragmentShader, 'metalnessmap_fragment', 'metalnessFactor = gShine;');
    s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += gGlow + diffuseColor.rgb * 0.05; if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vAtW, vec3(0.0, 1.0, 0.0));');
  });
}

/** Where a plant stands on the bottom round the eye, and how deep it is there. The carpet travels along while every plant keeps its place. */
const BED = (side: number, step: number) => `${GLSL_TERRAIN}
  uniform vec2 uMid; uniform vec4 uBed; uniform sampler2D uDetail, uGData; uniform vec3 uPlayer; uniform float uTime;
  varying vec3 vCol, vGlow; varying vec3 vLeaf;
  vec3 gP, gN;
  uvec2 pcg(uvec2 v){ v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
  vec4 rnd(vec2 cell){ uvec2 a = pcg(uvec2(ivec2(cell) + 40000)), b = pcg(a + 77u); return vec4(a, b) / 4294967295.0; }
  vec2 gCell, gW; vec4 gR; float gY, gDeep, gEdge;
  const vec4 BUILT[${COURT_KEEP.length}] = vec4[${COURT_KEEP.length}](${COURT_KEEP.map((q) => `vec4(${q.map((v) => v.toFixed(1)).join(', ')})`).join(', ')});
  /** Nothing grows on the floors of the drowned court. */
  bool built(vec2 p){
    vec2 s = p - vec2(${SUNKEN.x.toFixed(1)}, ${SUNKEN.z.toFixed(1)}); if (dot(s, s) > 9000.0) return false;
    vec2 q = vec2(s.x * ${Math.cos(COURT_TURN).toFixed(4)} - s.y * ${Math.sin(COURT_TURN).toFixed(4)}, s.x * ${Math.sin(COURT_TURN).toFixed(4)} + s.y * ${Math.cos(COURT_TURN).toFixed(4)});
    for (int i = 0; i < ${COURT_KEEP.length}; i++) if (all(lessThan(abs(q - BUILT[i].xy), BUILT[i].zw))) return true;
    return false;
  }
  bool place(){
    gP = vec3(0.0, -9999.0, 0.0); gN = vec3(0.0, 1.0, 0.0); vCol = vGlow = vec3(0.0); vLeaf = vec3(0.0, 0.0, 1.0);
    const float SPAN = ${(side * step).toFixed(3)};
    vec2 base = vec2(float(gl_InstanceID % ${side}), float(gl_InstanceID / ${side})) * ${step.toFixed(3)};
    gCell = floor((base + floor((uMid - base) / SPAN + 0.5) * SPAN) / ${step.toFixed(3)} + 0.5);
    gR = rnd(gCell); gW = (gCell + gR.xy * 0.96 - 0.48) * ${step.toFixed(3)};
    gY = terrainH(gW); gDeep = uBed.x - gY;
    if (gDeep < 0.35 || gDeep > uBed.y || built(gW)) return false;
    vec4 info = textureLod(uGData, (gW + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / N).toFixed(7)}, 0.0);
    if (length(info.rg * 2.0 - 1.0) > 0.7) return false;
    vec2 e = abs(gW - uMid) / (SPAN * 0.5); gEdge = smoothstep(1.0, 0.82, max(e.x, e.y));
    return true;
  }
  /** Everything makes way for a swimmer. */
  void part(inout vec3 c, float reach){ vec2 off = c.xz - uPlayer.xz; float d = length(off), n = d + abs(c.y - uPlayer.y - 0.8) * 0.5; c.xz += off / max(d, 0.1) * smoothstep(reach, 0.3, n) * 0.7; }
  float grove(){ return textureLod(uDetail, gW * 0.0135 + 0.37, 0.0).g; }`;
/** What both kinds share once their points are placed. */
function weedMat(key: string, grow: string, side: number, step: number, mid: { value: THREE.Vector2 }, bed: { value: THREE.Vector4 }) {
  return patch(
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }),
    key,
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `${BED(side, step)}\n${grow}`);
      s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'transformed = gP;').replace('#include <beginnormal_vertex>', 'grow(); vec3 objectNormal = gN;');
      s.fragmentShader = `#define LEAF_THIN\nvec3 gThin = vec3(0.0);\n${s.fragmentShader}`;
      s.fragmentShader = inject(s.fragmentShader, 'common', 'varying vec3 vCol, vGlow, vLeaf; uniform sampler2D uDetail;');
      // A rib down the middle, wrinkles to both sides, and a paler hem.
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `float rib = smoothstep(0.16, 0.04, abs(vLeaf.x)), wr = texture2D(uDetail, vec2(vLeaf.x * 0.12 + abs(vLeaf.x) * 0.2, vLeaf.y * 0.9)).r;
        diffuseColor.rgb = vCol * (0.62 + 0.76 * wr) * (1.0 - 0.35 * rib) * mix(1.0, 1.3, smoothstep(0.75, 1.0, abs(vLeaf.x))); gThin = vec3(1.35, 1.2, 0.45) * vLeaf.z * (1.0 - 0.6 * rib);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal); nonPerturbedNormal = normal;');
      s.fragmentShader = inject(s.fragmentShader, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= vLeaf.z; reflectedLight.indirectSpecular *= vLeaf.z * 0.25; reflectedLight.directSpecular *= 0.4;');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += vGlow;');
    },
    { uMid: mid, uBed: bed },
  );
}
/** A shape made of ribbons: `rows` steps along each, position = (side, share of the way, which ribbon). */
function ribbons(n: number, rows: (k: number) => number, count: number) {
  const [pos, ix]: number[][] = [[], []];
  for (let k = 0; k < n; k++)
    for (let i = 0; i <= rows(k); i++) {
      const o = pos.length / 3;
      pos.push(-1, i / rows(k), k, 1, i / rows(k), k);
      if (i) ix.push(o - 2, o - 1, o + 1, o - 2, o + 1, o);
    }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(ix);
  g.instanceCount = count;
  return g;
}
/** Grass in tufts over the whole bottom. */
function seaGrass(mid: { value: THREE.Vector2 }, bed: { value: THREE.Vector4 }) {
  const [side, step] = [72, 1.15];
  const mat = weedMat(
    'seagrass',
    `void grow(){
      if (!place()) return;
      float patchy = textureLod(uDetail, gW * 0.051 + 0.11, 0.0).r;
      float h = (0.3 + 0.95 * gR.w) * mix(1.7, 1.0, uBed.z) * step(gR.z, smoothstep(0.34, 0.6, patchy)) * smoothstep(0.35, 1.4, gDeep) * gEdge;
      h = min(h, gDeep - 0.2);
      if (h < 0.1) return;
      float k = position.z, t = position.y; vec4 q = rnd(gCell * 7.0 + k + 501.0);
      float a = q.x * 6.283; vec2 f = vec2(cos(a), sin(a)), root = gW + f * (0.05 + 0.34 * q.y);
      h *= 0.6 + 0.55 * q.z;
      float sway = uTime * 0.75 + dot(gW, vec2(0.13, 0.09)) - t * 1.4 * h;
      vec2 push = (vec2(sin(sway), cos(sway * 0.83 + 1.3)) * 0.2 + vec2(0.86, 0.51) * 0.14 + f * 0.24) * h * t * (0.3 + 0.7 * t);
      vec3 c = vec3(root.x + push.x, gY - 0.04 + h * t * (1.0 - 0.12 * t), root.y + push.y);
      part(c, 1.5);
      vec3 up3 = normalize(vec3(push.x * 0.9, h, push.y * 0.9)), eye = normalize(cameraPosition - c), broad = vec3(-f.y, 0.0, f.x), flat3 = normalize(cross(up3, eye));
      broad = normalize(mix(broad * (dot(broad, flat3) < 0.0 ? -1.0 : 1.0), flat3, 0.45));
      vec3 face = normalize(cross(broad, up3)); face *= dot(face, eye) < 0.0 ? -1.0 : 1.0;
      gP = c + broad * position.x * (0.012 + 0.014 * q.y) * (1.0 - t * t * 0.9) * (1.0 + 0.03 * length(c - cameraPosition));
      gN = normalize(face + broad * position.x * 0.7 + vec3(0.0, 0.5, 0.0));
      vCol = mix(mix(vec3(0.10, 0.17, 0.035), vec3(0.045, 0.16, 0.06), q.y), vec3(0.2, 0.19, 0.05), step(0.86, q.w)) * (0.45 + 0.95 * t);
      vLeaf = vec3(position.x, t * 3.0, mix(0.35, 1.0, t));
      vGlow = vec3(0.03, 0.62, 0.5) * pow(t, 4.0) * smoothstep(13.0, 24.0, gDeep) * step(0.7, gR.y) * uBed.z;
    }`,
    side, step, mid, bed,
  );
  return new THREE.Mesh(ribbons(5, () => 5, side * side), mat);
}
/** Groves of kelp: a stem that climbs towards the light with leaves all the way up, and trails along the surface where it gets there. */
function kelp(mid: { value: THREE.Vector2 }, bed: { value: THREE.Vector4 }) {
  const [side, step, leaves] = [48, 1.5, 36];
  const mat = weedMat(
    'kelp',
    `vec3 stem(float t, float h, vec4 q){
      float y = h * t, sway = uTime * 0.5 + dot(gW, vec2(0.11, 0.07)) - y * 0.14;
      vec2 push = (vec2(sin(sway), cos(sway * 0.81 + 1.3)) * 0.11 + vec2(0.86, 0.51) * 0.13 + (q.xy - 0.5) * 0.22) * y * (0.35 + 0.65 * t);
      vec3 c = vec3(gW.x + push.x, gY - 0.05 + y, gW.y + push.y);
      float over = max(0.0, c.y - (uBed.x - 0.25 - 0.3 * q.z)); c.y -= over; c.xz += normalize(vec2(0.86, 0.51) + (q.xy - 0.5)) * over;
      part(c, 1.9);
      return c;
    }
    void grow(){
      if (!place() || uBed.z < 0.5) return;
      float g = grove();
      if (g < 0.5 || gDeep < 2.6 || gR.z > 0.34 + 2.4 * (g - 0.5)) return;
      float h = min((6.0 + 17.0 * gR.w) * smoothstep(0.49, 0.56, g), gDeep + 3.5) * gEdge;
      if (h < 0.8) return;
      vec4 q = rnd(gCell * 3.0 + 77.0);
      float k = position.z, t = position.y; vec3 c, along, broad;
      vec3 gold = mix(vec3(0.24, 0.17, 0.028), vec3(0.13, 0.17, 0.04), q.w);
      if (k < 0.5) {
        c = stem(t, h, q); along = normalize(stem(t + 0.02, h, q) - c + vec3(0.0, 1e-3, 0.0));
        broad = normalize(cross(along, cameraPosition - c)) * 0.02 * (1.2 - t);
        vLeaf = vec3(0.0, t * h, 0.7); vCol = gold * 0.6;
      } else {
        // One leaf: it starts at a small float on the stem and streams out with the swell.
        vec4 l = rnd(gCell * 5.0 + k * 13.0); float at = (k - 0.3) / ${leaves.toFixed(1)}, a = k * 2.4 + q.x * 6.283, len = (0.8 + 0.85 * l.x) * (0.55 + 0.75 * sin(3.1416 * min(1.0, at * 0.9 + 0.12))) * min(1.0, h / 7.0);
        vec3 r0 = stem(at, h, q), d0 = normalize(vec3(cos(a), 0.32 + 0.4 * l.y, sin(a)) + vec3(0.55, 0.0, 0.33) * 0.7);
        float wave = uTime * 1.1 + a + dot(r0, vec3(0.4, 0.3, 0.4));
        c = r0 + d0 * len * t + vec3(sin(wave - t * 3.0) * 0.12, -0.42 * t * t + cos(wave - t * 2.6) * 0.08, cos(wave * 0.9 - t * 3.0) * 0.12) * len * t;
        along = normalize(d0 + vec3(0.0, -0.84 * t, 0.0));
        broad = normalize(cross(along, normalize(vec3(l.z - 0.5, 1.0, l.w - 0.5)))) * (0.012 + 0.115 * sin(3.1416 * pow(t, 0.62)) * (0.7 + 0.6 * l.w));
        c.y = min(c.y, uBed.x - 0.12);
        vLeaf = vec3(position.x, t * len * 2.0 + k, 0.55 + 0.45 * at); vCol = gold * (0.75 + 0.6 * at) * (0.8 + 0.4 * l.z);
      }
      // None of it hangs right before the eye.
      broad *= smoothstep(0.5, 1.5, length(c - cameraPosition));
      vec3 eye = normalize(cameraPosition - c), face = normalize(cross(normalize(broad + 1e-6), along)); face *= dot(face, eye) < 0.0 ? -1.0 : 1.0;
      gP = c + broad * position.x + face * (k > 0.5 ? sin(t * 9.0 + position.x * 1.7 + k) * 0.022 * t : 0.0);
      gN = normalize(face + normalize(broad + 1e-6) * position.x * 0.5 + vec3(0.0, 0.3, 0.0));
      vGlow = vec3(0.03, 0.62, 0.5) * (k > 0.5 ? t * t : 0.0) * smoothstep(13.0, 24.0, gDeep) * step(0.78, q.w) * 0.6;
    }`,
    side, step, mid, bed,
  );
  return new THREE.Mesh(ribbons(leaves + 1, (k) => (k ? 4 : 14), side * side), mat);
}

/** Light laid over the picture, already mixed. */
const glint = (vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform> = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { ...U, ...more } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader,
    fragmentShader,
  });
const card = (n: number, low = -1) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, low, 0, 1, low, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = n;
  return g;
};
const HASH = 'vec4 hash4(vec2 p){ return fract(sin(vec4(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)), dot(p, vec2(97.3, 157.1)))) * 43758.5453); }';

/** What the water carries, shown only to an eye that is under it. */
function drift(px: { value: number }) {
  const n = 620;
  const at = new Float32Array(n * 3).map((_, i) => hash2(i, 77));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const motes = new THREE.Points(
    g,
    glint(
      `uniform float uTime, uPx; uniform vec4 uSurf; varying float vA;
      const vec3 BOX = vec3(30.0, 18.0, 30.0);
      void main(){
        vec3 q = position, p = q * BOX + vec3(sin(uTime * 0.13 + q.y * 40.0), uTime * (q.z > 0.5 ? 0.07 : -0.05) * (0.4 + q.x), cos(uTime * 0.11 + q.x * 40.0));
        vec3 w = cameraPosition + mod(p - cameraPosition, BOX) - BOX * 0.5;
        vec4 mv = viewMatrix * vec4(w, 1.0); float d = -mv.z;
        vA = smoothstep(0.25, 1.4, d) * smoothstep(15.0, 6.0, length(w - cameraPosition)) * step(w.y, uSurf.x - 0.15) * (0.3 + 0.7 * fract(q.x * 91.7));
        gl_PointSize = clamp((0.008 + 0.02 * fract(q.y * 37.1)) * uPx * projectionMatrix[1][1] / max(d, 0.1), 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
      `${GLSL_FOG}
      varying float vA;
      void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float a = (1.0 - dot(q, q)) * vA; if (a < 0.01) discard; gl_FragColor = vec4((uDive.rgb * 1.6 + 0.12) * a * 0.55, 0.0); }`,
      { uPx: px },
    ),
  );
  // Shafts of sunlight, hanging from the waves.
  const shafts = new THREE.Mesh(
    card(100, 0),
    glint(
      `uniform float uTime; uniform vec4 uSurf; uniform vec3 uSunDir; varying vec2 vQ; varying float vA; varying vec3 vW; ${HASH}
      void main(){
        vec2 base = vec2(float(gl_InstanceID % 10), float(gl_InstanceID / 10)) * 5.0;
        vec2 cell = floor((base + floor((cameraPosition.xz - base) / 50.0 + 0.5) * 50.0) / 5.0 + 0.5);
        vec4 r = hash4(cell);
        vec2 top = (cell + r.xy * 0.9 - 0.45) * 5.0 + vec2(sin(uTime * 0.19 + r.x * 40.0), cos(uTime * 0.16 + r.y * 40.0)) * 0.9;
        // Bent towards the depths where it enters.
        vec3 sun = normalize(vec3(uSunDir.x * 0.62, max(uSunDir.y, 0.35), uSunDir.z * 0.62));
        vec3 c = vec3(top.x, uSurf.x, top.y) - sun * (15.0 + 17.0 * r.z) * position.y;
        vec3 side = normalize(cross(sun, c - cameraPosition));
        c += side * position.x * (0.16 + 1.15 * r.w * r.w) * (1.0 + 1.1 * position.y);
        float beat = 0.5 + 0.5 * sin(uTime * (0.35 + 0.5 * r.x) + r.y * 40.0), d = length(c - cameraPosition);
        vA = beat * beat * smoothstep(2.0, 9.0, d) * smoothstep(25.0, 14.0, length(c.xz - cameraPosition.xz)) * mix(1.0, 0.55, r.w) * smoothstep(0.02, 0.3, uSunDir.y);
        vQ = vec2(position.x, position.y); vW = c;
        gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
      }`,
      `${GLSL_FOG}\n${GLSL_TERRAIN}
      uniform float uNight, uClear; varying vec2 vQ; varying float vA; varying vec3 vW;
      void main(){
        // Along the edges the values run a little past their ends, and no root of less than nothing may be drawn.
        float a = pow(max(0.0, 1.0 - vQ.x * vQ.x), 3.0) * smoothstep(0.0, 0.16, vQ.y) * pow(max(0.0, 1.0 - vQ.y), 1.4) * vA * smoothstep(0.0, 2.5, vW.y - terrainH(vW.xz)) * (1.0 - uNight * 0.85) * clamp(uClear, 0.0, 1.0);
        if (a < 0.002) discard;
        gl_FragColor = vec4((uDive.rgb * 1.5 + toLin(uGlow) * 0.25 + 0.06) * a * 0.26, 0.0);
      }`,
    ),
  );
  // Strings of bubbles from cracks in the bottom.
  const bubbles = new THREE.Mesh(
    card(49 * 12),
    glint(
      `${GLSL_TERRAIN}
      uniform float uTime; uniform vec4 uSurf; varying vec2 vQ; varying float vA; ${HASH}
      void main(){
        gl_Position = vec4(0.0, 0.0, 9.0, 1.0); vQ = position.xy; vA = 0.0;
        int c0 = gl_InstanceID / 12, k = gl_InstanceID % 12;
        vec2 base = vec2(float(c0 % 7), float(c0 / 7)) * 9.0;
        vec2 cell = floor((base + floor((cameraPosition.xz - base) / 63.0 + 0.5) * 63.0) / 9.0 + 0.5);
        vec4 r = hash4(cell), q = hash4(cell * 3.0 + float(k) + 0.5);
        if (r.z > 0.4) return;
        vec2 at = (cell + r.xy * 0.9 - 0.45) * 9.0; float y0 = terrainH(at), tall = uSurf.x - y0;
        if (tall < 1.5 || tall > 62.0) return;
        float life = tall / 1.15, t = fract(uTime / life + float(k) * 0.021 + r.w + floor(float(k) / 6.0) * 0.43);
        float size = (0.012 + 0.04 * q.x * q.x) * (0.7 + 0.6 * t);
        vec3 c = vec3(at.x, y0 + tall * t, at.y) + vec3(sin(t * tall * 2.4 + q.y * 6.3), 0.0, cos(t * tall * 2.1 + q.z * 6.3)) * (0.05 + 0.16 * t);
        vec4 mv = viewMatrix * vec4(c, 1.0); vA = smoothstep(0.3, 1.0, -mv.z) * smoothstep(1.0, 0.985, t);
        mv.xy += position.xy * vec2(1.0, 0.82) * size;
        gl_Position = projectionMatrix * mv;
      }`,
      `${GLSL_FOG}
      varying vec2 vQ; varying float vA;
      void main(){
        float r = length(vQ); if (r > 1.0 || vA < 0.01) discard;
        float rim = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.93, r), spark = smoothstep(0.3, 0.05, length(vQ - vec2(-0.35, 0.42)));
        gl_FragColor = vec4((uDive.rgb * 1.8 + 0.1) * (rim * 0.75 + spark * 1.6 + 0.08) * vA, 0.0);
      }`,
    ),
  );
  for (const m of [motes, shafts, bubbles]) {
    m.frustumCulled = false;
    m.renderOrder = 5;
  }
  return [motes, shafts, bubbles];
}

/** All that lives and moves in the waters. */
export class Deep {
  group = new THREE.Group();
  /** For the playtest. */
  readonly schools: School[] = [];
  private fish: THREE.Mesh;
  private rows = [new Float32Array(SHOWN * 4), new Float32Array(SHOWN * 4), new Float32Array(SHOWN * 4)];
  private weeds = new THREE.Group();
  private under: THREE.Object3D[];
  private mid = { value: new THREE.Vector2() };
  /** The water at hand: its level, how deep it can be, 1 for the sea, and spare. */
  private bed = { value: new THREE.Vector4(-1e4, 0, 0, 0) };
  private px = { value: 540 };
  private last = new THREE.Vector4(0, -1e5, 0, 0);
  /** The water nearest to the eye, if any is at hand. */
  near: Water | null = null;

  constructor(private hf: Heightfield) {
    this.stock();
    const g = carp();
    ['iHome', 'iSwim', 'iRoom'].forEach((k, i) => g.setAttribute(k, new THREE.InstancedBufferAttribute(this.rows[i], 4).setUsage(THREE.DynamicDrawUsage)));
    g.instanceCount = 0;
    this.fish = new THREE.Mesh(g, fishMat());
    this.fish.frustumCulled = false;
    this.fish.receiveShadow = true;
    // After the water, which they shine through.
    this.fish.renderOrder = 3;
    for (const m of [seaGrass(this.mid, this.bed), kelp(this.mid, this.bed)]) {
      m.frustumCulled = false;
      m.receiveShadow = true;
      this.weeds.add(m);
    }
    this.under = drift(this.px);
    this.group.add(this.fish, this.weeds, ...this.under);
  }

  /** Puts fish wherever there is room for them. */
  private stock() {
    const rng = new Rng(7721);
    const add = (x: number, z: number, r: number, low: number, level: number, n: number, kinds: Kind[], size: [number, number], y: number, loose: number) => {
      const turn = rng.range(0, TAU);
      const flat = rng.range(0.7, 1);
      const [way, v] = [rng.chance(0.5) ? 1 : -1, rng.range(0.85, 1.15)];
      const fish: number[][] = [];
      const start = rng.range(0, TAU);
      // A school is a loose egg, longer than wide.
      const long = ((size[0] + size[1]) / 2) * n * 0.3;
      for (let i = 0; i < n; i++) {
        const s = rng.range(...size);
        const rr = Math.max(1, loose > 0.5 ? r * rng.range(0.35, 1) : r + rng.range(-0.42, 0.42) * long);
        // One body length a second, a little more for small fish of the sea.
        const speed = ((s * (loose > 0.5 ? 0.62 : 1.7)) / rr) * v * (loose > 0.5 ? (rng.chance(0.5) ? 1 : -1) : way);
        const phase = loose > 0.5 ? rng.range(0, TAU) : start + (rng.range(-1, 1) * long) / r;
        fish.push([x, clamp(y + rng.range(-1, 1) * (loose > 0.5 ? 0.35 : long * 0.34), low + 0.2, level - 0.2), z, rr, phase, speed, s, KIND[rng.pick(kinds)] + rng.next() * 0.98, low, level, flat, turn]);
      }
      this.schools.push({ x, y, z, low, level, r, fish });
    };
    /** Bottom of the shallowest spot on a circle, or null if part of it is dry or lies in another water. */
    const room = (q: Water, x: number, z: number, r: number) => {
      let low = -1e9;
      for (let i = 0; i <= 10; i++) {
        const [a, d] = [(i / 10) * TAU, i === 10 ? 0 : r * 1.35 + 0.6];
        const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        if (this.hf.waterAt(px, pz) !== q) return null;
        low = Math.max(low, this.hf.at(px, pz));
      }
      return low;
    };
    for (const q of WATERS) {
      // Nothing lives in the fire bath, in hot springs, under ice, or in the River of Forgetting.
      if (q.ice || q.bath || q.id === 'sun' || q.id === 'ghost') continue;
      const sea = q.id === 'sea';
      const want = sea ? 78 : q.id === 'lake' ? 22 : q.line ? Math.min(5, q.line.length) : 4;
      const kinds: Kind[] = sea ? ['blue', 'silver'] : q.id === 'dew' || q.id === 'moss' || q.id === 'moon' ? ['spirit', 'gold'] : ['red', 'red', 'red', 'gold', 'dark'];
      for (let i = 0, t = 0; i < want && t < want * 14; t++) {
        const r = sea ? rng.range(4, 13) : Math.min(rng.range(1.6, 6), q.line ? q.w! * 0.42 : q.r * 0.3);
        let [x, z] = [0, 0];
        if (q.line) {
          const k = rng.int(1, q.line.length - 1);
          const m = rng.next();
          [x, z] = [lerp(q.line[k - 1][0], q.line[k][0], m), lerp(q.line[k - 1][1], q.line[k][1], m)];
        } else {
          const [a, d] = [rng.range(0, TAU), Math.sqrt(rng.next()) * (q.r - r)];
          [x, z] = [q.x + Math.cos(a) * d, q.z + Math.sin(a) * d];
        }
        const low = room(q, x, z, r);
        if (low === null || q.level - low < (sea ? 2.4 : 0.75)) continue;
        // In lakes and ponds most of them keep near the surface, where they are seen from the bank.
        const y = sea ? lerp(low + 0.8, q.level - 0.8, rng.next()) : rng.chance(0.75) ? q.level - rng.range(0.22, 0.7) : lerp(low + 0.3, q.level - 0.4, rng.next());
        if (sea) add(x, z, r, low, q.level, rng.int(8, 15), [rng.pick(kinds)], rng.chance(0.25) ? [0.6, 0.85] : [0.24, 0.4], y, 0);
        else add(x, z, r, low, q.level, rng.int(4, q.id === 'lake' ? 9 : 6), kinds, [0.42, 0.86], y, 1);
        i++;
      }
    }
    // Round the drowned palace they turn in great rings: about its walls, about the iron pillar, and high over the roofs.
    const [sea, bottom] = [WATERS.find((q) => q.id === 'sea')!, this.hf.at(SUNKEN.x, SUNKEN.z)];
    const [px, pz] = courtAt(0, 12);
    for (let i = 0; i < 6; i++) add(SUNKEN.x, SUNKEN.z, 57 + i * 4, bottom + 4, sea.level, 16, [i % 3 === 2 ? 'spirit' : i % 2 ? 'silver' : 'blue'], i % 3 === 2 ? [0.7, 1] : [0.3, 0.5], bottom + 6 + ((i * 5) % 13), 0);
    for (let i = 0; i < 4; i++) add(px, pz, 5 + i * 1.9, bottom + 6, sea.level, 13, [i % 2 ? 'gold' : 'spirit'], [0.45, 0.8], bottom + 8.5 + i * 5.2, 0);
    for (let i = 0; i < 3; i++) add(SUNKEN.x + 14, SUNKEN.z, 18 + i * 9, bottom + 32, sea.level, 14, [i % 2 ? 'silver' : 'blue'], [0.3, 0.55], bottom + 34 + i, 0);
    // The springs of the sky palace.
    for (let i = 0, t = 0; i < 6 && t < 900; t++) {
      const [x, z, r] = [PALACE.x + rng.range(-190, 190), PALACE.z + rng.range(-190, 190), rng.range(1.6, 3.4)];
      let [low, top] = [-1e9, 0];
      for (let k = 0; k <= 8 && low < 1e8; k++) {
        const [a, d] = [(k / 8) * TAU, k === 8 ? 0 : r * 1.35 + 0.4];
        const w = tarnAt(x + Math.cos(a) * d, z + Math.sin(a) * d);
        if (!w || (top && Math.abs(w.y - top) > 0.02)) low = 1e9;
        else [low, top] = [Math.max(low, w.y - w.deep), w.y];
      }
      if (low > 1e8 || top - low < 0.7) continue;
      add(x, z, r, low, top, 5, ['red', 'gold', 'spirit'], [0.45, 0.8], top - 0.4, 1);
      i++;
    }
  }

  /** `sunk`: metres of water over the eye, 0 in the open air. */
  update(_dt: number, cam: THREE.PerspectiveCamera, sunk: number) {
    const e = cam.position;
    for (const m of this.under) m.visible = sunk > 0;
    this.px.value = (window.innerHeight * Math.min(2, window.devicePixelRatio)) / 2;
    const l = this.last;
    if (Math.hypot(e.x - l.x, e.y - l.y, e.z - l.z) < 4 && l.w > 0 === sunk > 0) return;
    l.set(e.x, e.y, e.z, sunk);
    // The nearest water decides for the weed.
    let [best, bed]: [number, Water | null] = [48, null];
    for (const q of WATERS) {
      if (q.ice || q.bath || q.id === 'sun' || q.id === 'ghost' || Math.abs(e.y - q.level) > 70) continue;
      const d = this.hf.waterAt(e.x, e.z) === q ? -1 : Math.hypot(e.x - q.x, e.z - q.z) - q.r;
      if (d < best) [best, bed] = [d, q];
    }
    this.near = bed;
    this.weeds.visible = !!bed;
    if (bed) this.bed.value.set(bed.level, reaches(bed), bed.id === 'sea' ? 1 : 0, 0);
    this.mid.value.set(e.x, e.z);
    // And the nearest schools are given to the graphics card.
    const reach = sunk > 0 ? 85 : 60;
    const near = this.schools.map((q) => ({ q, d: Math.hypot(e.x - q.x, e.y - q.y, e.z - q.z) - q.r })).filter((o) => o.d < reach);
    near.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { q } of near)
      for (const f of q.fish) {
        if (n === SHOWN) break;
        this.rows[0].set(f.slice(0, 4), n * 4);
        this.rows[1].set(f.slice(4, 8), n * 4);
        this.rows[2].set(f.slice(8, 12), n * 4);
        n++;
      }
    const g = this.fish.geometry as THREE.InstancedBufferGeometry;
    for (const k of ['iHome', 'iSwim', 'iRoom']) (g.attributes[k] as THREE.InstancedBufferAttribute).needsUpdate = true;
    g.instanceCount = n;
    this.fish.visible = n > 0;
  }
}
