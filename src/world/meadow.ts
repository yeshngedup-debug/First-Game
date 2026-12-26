import * as THREE from 'three';
import { N } from './heightfield';
import { Turf } from './isles';
import { HALF, ISLES, SIZE, type Isle } from './layout';
import { GLSL_LAMP, GLSL_PAVE, GLSL_TERRAIN, GLSL_WIND, inject, MARKS, patch, U } from './materials';
import { SHEETS, SPRAY } from './sheets';

/** For each setting: plants on a side of the carpet, and metres between them. Blades close by, blades further out, clumps, flowers. */
const LEVELS: [number, number][][] = [
  [[130, 0.16], [90, 0.42], [70, 1.6], [70, 1.1]],
  [[210, 0.125], [170, 0.3], [120, 1.3], [100, 0.95]],
  [[290, 0.1], [250, 0.24], [170, 1.1], [130, 0.85]],
  [[370, 0.088], [330, 0.21], [220, 1.0], [170, 0.8]],
];

/**
 * Each layer is a square carpet that travels with the camera while every plant keeps its place in the world: which plant
 * stands where, how tall and how it leans all follow from numbers drawn for that spot of ground.
 */
const PLACE = /* glsl */ `${GLSL_TERRAIN}
${GLSL_LAMP}
${GLSL_PAVE}
uniform int uSide; uniform float uStep; uniform vec2 uMid;
uniform sampler2D uGround, uGData, uPath, uDetail, uTurf, uTurfC; uniform vec4 uTurfAt; uniform vec3 uPlayer; uniform float uTime, uNight;
${GLSL_WIND}
varying vec3 vCol, vLamp; varying float vOpen;
vec3 gP, gN;
uvec2 pcg(uvec2 v){ v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
vec4 rnd(vec2 cell){ uvec2 a = pcg(uvec2(ivec2(cell) + 40000)), b = pcg(a + 77u); return vec4(a, b) / 4294967295.0; }
vec2 gW; vec4 gR; float gEdge, gLush, gField, gGust, gD1, gY, gTrod; vec3 gUp, gCol;
void place(){
  gTrod = 1.0;
  float span = uStep * float(uSide);
  vec2 base = vec2(float(gl_InstanceID % uSide), float(gl_InstanceID / uSide)) * uStep;
  vec2 cell = floor((base + floor((uMid - base) / span + 0.5) * span) / uStep + 0.5);
  gR = rnd(cell);
  gW = (cell + gR.xy * 0.96 - 0.48) * uStep;
  vec2 d = abs(gW - uMid) / (span * 0.5);
  gEdge = max(d.x, d.y);
  vec3 tone; vec2 n;
  if (uTurfAt.w > 0.0) {
    // High up, the carpet lies on a floating isle instead of the land.
    vec2 at = (gW - uTurfAt.xy) * uTurfAt.z, side = vec2(textureSize(uTurf, 0));
    vec4 lie = textureLod(uTurf, (at * (side - 1.0) + 0.5) / side, 0.0), hue = textureLod(uTurfC, (at * (side - 1.0) + 0.5) / side, 0.0);
    n = lie.yz; gY = uTurfAt.w + lie.x; tone = hue.rgb;
    gLush = at == clamp(at, 0.0, 1.0) ? smoothstep(0.55, 1.0, lie.w) : 0.0;
  } else {
    vec2 at = (gW + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / N).toFixed(7)};
    vec4 info = textureLod(uGData, at, 0.0);
    n = info.rg * 2.0 - 1.0; gY = terrainH(gW);
    // Along a road the squares of the map are too coarse. There the grass keeps to the ragged edge the ground draws (see terrain.ts), and is trodden short.
    vec4 way = textureLod(uPath, at, 0.0);
    if (way.b < 0.9) {
      vec2 off = (way.xy * 255.0 - 127.5) / 127.5 * 8.0;
      float wide = way.a * 4.0, od = length(off), rd = max(od, way.b * 8.0 - 1.1), lim = max(wide, 1.5) + 3.2;
      if (rd < lim) {
        at -= off / max(od, 0.05) * (lim - rd) / ${SIZE.toFixed(1)};
        float edge = rd - wide + (textureLod(uDetail, gW * 0.13, 0.0).r - 0.5) * (0.7 + wide * 0.45) + (textureLod(uDetail, gW.yx * 0.47, 0.0).r - 0.5) * 0.5;
        info.b = textureLod(uGData, at, 0.0).b * smoothstep(0.0, 0.45, edge + (gR.w - 0.5) * 0.5);
        gTrod = smoothstep(-0.3, 2.6, edge);
      }
    }
    tone = textureLod(uGround, at, 0.0).rgb;
    gLush = info.b * step(paved(gW) + gR.w * 0.5, 0.1);
  }
  gUp = vec3(n.x, sqrt(max(0.1, 1.0 - dot(n, n))), n.y);
  // From high above, a blade is thinner than anything the screen can show.
  gLush *= step(abs(cameraPosition.y - gY), 110.0);
  // The same drifts of warm and cool growth as in the ground below: see terrain.ts.
  gD1 = textureLod(uDetail, gW * 0.13, 1.0).r;
  float d2 = textureLod(uDetail, gW * 0.016, 0.0).g;
  gCol = tone * mix(vec3(0.86, 0.97, 1.06), vec3(1.13, 1.05, 0.84), smoothstep(0.32, 0.68, d2)) * mix(1.0, 0.8 + 0.4 * gD1, 0.5);
  // Broad stretches of tall grass lie between grazed ones.
  gField = smoothstep(0.38, 0.62, textureLod(uDetail, gW * 0.0085 + 0.2, 0.0).g);
  gGust = gust(gW);
}
uniform vec4 uBowAt[${MARKS}]; uniform vec2 uBowBy[${MARKS}]; uniform int uBowN;
/** How flat a plant lies under the mark of a coming blow, 0 to 1. */
float bowed(){
  float k = 0.0;
  for (int i = 0; i < uBowN; i++) {
    vec2 a = uBowAt[i].xy, l = uBowAt[i].zw - a, q = gW - a;
    q -= l * clamp(dot(q, l) / max(dot(l, l), 1e-4), 0.0, 1.0);
    k = max(k, uBowBy[i].y * smoothstep(uBowBy[i].x + 0.55, uBowBy[i].x + 0.15, length(q)));
  }
  return k;
}
/** Where a plant that is not to be drawn goes. */
void hide(){ gP = vec3(0.0, -9999.0, 0.0); gN = vec3(0.0, 1.0, 0.0); vCol = vec3(0.0); vLamp = vec3(0.0); vOpen = 1.0; }
/** Whether a plant as tall as h, on ground at y, can be in the picture. */
bool seen(float y, float h){ vec4 q = projectionMatrix * viewMatrix * vec4(gW.x, y + h * 0.5, gW.y, 1.0); return q.w > -h && abs(q.x) < q.w * 1.02 + h * 2.4 && abs(q.y) < q.w * 1.02 + h * 2.4; }`;

/** What every plant shares once its points have been placed: shade towards the root, light through the blade, lamps after dark. */
function finish(s: { vertexShader: string; fragmentShader: string }) {
  s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'transformed = gP;').replace('#include <beginnormal_vertex>', 'grow(); vec3 objectNormal = gN;');
  s.fragmentShader = `#define LEAF_THIN\nvec3 gThin = vec3(0.0);\n${s.fragmentShader}`;
  s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal); nonPerturbedNormal = normal;');
  s.fragmentShader = inject(s.fragmentShader, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= vOpen; reflectedLight.indirectSpecular *= vOpen * vOpen * 0.4; { float deep = mix(0.3, 1.0, vOpen); reflectedLight.directDiffuse *= deep; reflectedLight.directSpecular *= deep * 0.6; }');
  s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * vLamp;');
}

/** The isle the grass stands on, if the camera is up at one; its fourth number is nought over the land. */
const none = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
none.needsUpdate = true;
const TURF = { lie: { value: none }, hue: { value: none }, at: { value: new THREE.Vector4() } };

/** Single blades, each a bent ribbon. Attribute position holds the side (-1 or 1) and the share of the way up. */
function blades(rows: number[], wide: number, side: { value: number }, step: { value: number }, mid: { value: THREE.Vector2 }, inner: { value: number }) {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const ix: number[] = [];
  rows.forEach((t, i) => {
    pos.push(-1, t, 0, 1, t, 0);
    if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  });
  const n = rows.length * 2;
  pos.push(0, 1, 0);
  ix.push(n - 2, n - 1, n);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(ix);
  const mat = patch(
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 }),
    'blades',
    (s) => {
      s.vertexShader = inject(
        s.vertexShader,
        'common',
        `${PLACE}
        uniform float uWide, uInner;
        void grow(){
          place();
          float dist = length(gW - cameraPosition.xz);
          // Blades of a tuft lean alike and stand alike.
          vec4 tuft = rnd(floor(gW / 0.62 + (gR.zw - 0.5) * 0.55) + 9000.0);
          float h = mix(0.17, 0.56, gField) * (0.6 + 0.8 * gD1) * (0.62 + 0.62 * gR.z) * (0.66 + 0.62 * tuft.y) * (0.45 + 0.55 * smoothstep(0.1, 0.8, gLush)) * (0.34 + 0.66 * gTrod);
          h *= smoothstep(1.0, 0.8, gEdge) * smoothstep(0.35, 1.5, dist) * step(gR.w * 0.7 + 0.12, gLush);
          // The outer carpet begins where the inner one thins out.
          if (uInner > 0.0) { vec2 q = abs(gW - uMid) / uInner; h *= smoothstep(0.72, 0.98, max(q.x, q.y)); }
          float y0 = gY, t = position.y;
          if (h < 0.02 || !seen(y0, h)) { hide(); return; }
          float far3 = distance(vec3(gW.x, y0, gW.y), cameraPosition);
          float a = tuft.x * 6.283 + (gR.w - 0.5) * 2.4;
          vec2 f = vec2(cos(a), sin(a));
          float quiver = sin(uTime * (2.4 + gR.y * 1.6) + gR.x * 6.28 + gW.x * 0.6);
          vec2 push = f * (0.18 + 0.4 * tuft.z + 0.3 * gR.x) + WIND * (gGust * 0.8 + quiver * (0.04 + 0.13 * gGust));
          vec2 off = gW - uPlayer.xz; float near = length(off), tread = smoothstep(1.1, 0.2, near) * step(abs(uPlayer.y - y0), 1.3);
          float lay = bowed();
          push = (push + off / max(near, 0.1) * tread * 1.3) * (1.0 + 2.5 * lay);
          h *= 1.0 - max(0.4 * tread, 0.35 * lay);
          float reach = length(push); push *= h * min(1.0, 0.92 / max(reach, 0.01));
          vec3 p0 = vec3(gW.x, y0 - 0.015, gW.y), out3 = vec3(push.x, 0.0, push.y);
          float rise = h * (1.0 - 0.9 * lay);
          vec3 p2 = p0 + out3 + vec3(0.0, sqrt(max(h * h - dot(push, push), h * h * 0.12)) * (1.0 - 0.9 * lay), 0.0), p1 = p0 + vec3(0.0, rise * 0.6, 0.0) + out3 * mix(0.12, 0.45, lay);
          vec3 c = mix(mix(p0, p1, t), mix(p1, p2, t), t), way = normalize(mix(p1 - p0, p2 - p1, t) + vec3(0.0, 1e-4, 0.0));
          vec3 eye = normalize(cameraPosition - c), broad = vec3(-f.y, 0.0, f.x), flat3 = normalize(cross(way, eye));
          // A blade seen edge on turns a little towards the eye, or the field would flicker.
          broad = normalize(mix(broad * (dot(broad, flat3) < 0.0 ? -1.0 : 1.0), flat3, 0.4));
          gP = c + broad * position.x * uWide * (0.75 + 0.5 * gR.y) * (1.0 - t * t * 0.85) * (1.0 + 0.045 * far3) * 0.5;
          vec3 face = normalize(cross(broad, way)); face *= dot(face, eye) < 0.0 ? -1.0 : 1.0;
          gN = normalize(mix(face + broad * position.x * 0.6, gUp, 0.55 + 0.35 * smoothstep(4.0, 40.0, far3)));
          vec3 tip = mix(vec3(1.1, 1.13, 0.88), vec3(1.5, 1.34, 0.78), gR.x * gR.y + 0.35 * gField);
          vCol = gCol * mix(vec3(0.44, 0.5, 0.45), tip, pow(t, 0.75)) * (0.86 + 0.28 * tuft.w);
          // Here and there a blade has gone to straw.
          vCol = mix(vCol, vec3(0.42, 0.33, 0.13), step(0.95, gR.y) * smoothstep(0.1, 0.7, t) * 0.75);
          vOpen = mix(0.2, 1.0, pow(t, 0.8)) * mix(1.0, 0.9, gField);
          vLamp = uLampN > 0 ? lampLight(gP, vec3(0.0, 1.0, 0.0)) * (0.3 + 0.7 * t) : vec3(0.0);
        }`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'varying vec3 vCol, vLamp; varying float vOpen;');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'diffuseColor.rgb = vCol; gThin = vec3(1.25, 1.3, 0.55) * vOpen;');
      finish(s);
    },
    { uSide: side, uStep: step, uMid: mid, uInner: inner, uWide: { value: wide }, uTurf: TURF.lie, uTurfC: TURF.hue, uTurfAt: TURF.at },
  );
  return new THREE.Mesh(g, mat);
}

/** Crossed cards wearing a spray from the herb sheet. Attribute position holds the way across, the way up, and which card. */
function cards(n: number, flowers: boolean, side: { value: number }, step: { value: number }, mid: { value: THREE.Vector2 }) {
  const g = new THREE.InstancedBufferGeometry();
  const pos: number[] = [];
  const ix: number[] = [];
  for (let k = 0; k < n; k++) {
    const q = pos.length / 3;
    pos.push(-0.5, 0, k, 0.5, 0, k, -0.5, 1, k, 0.5, 1, k);
    ix.push(q, q + 1, q + 3, q, q + 3, q + 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(ix);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.65, alphaTest: 0.5 });
  mat.alphaToCoverage = true;
  patch(
    mat,
    flowers ? 'flowers' : 'clumps',
    (s) => {
      s.vertexShader = inject(
        s.vertexShader,
        'common',
        `${PLACE}
        varying vec2 vAt;
        void grow(){
          place();
          float dist = length(gW - cameraPosition.xz), h = 0.0; int cell = 1;
          ${
            flowers
              ? `// One kind of flower to a stretch of land, in drifts, with a few strays between.
          int k = int(fract(textureLod(uDetail, gW * 0.0061 + 0.61, 1.0).g * 6.7) * 8.0);
          const int WHICH[8] = int[8](4, 7, 5, 15, 8, 4, 6, 13);
          const float TALL[8] = float[8](0.56, 0.86, 0.74, 0.4, 0.9, 0.52, 0.72, 1.25);
          cell = WHICH[k];
          float drift = smoothstep(0.47, 0.6, textureLod(uDetail, gW * 0.019 + vec2(0.17 * float(k), 0.4), 1.0).g);
          h = TALL[k] * (0.75 + 0.5 * gR.w) * step(gR.z, drift * 0.62 + 0.012) * step(0.3, gLush) * step(gCol.r, gCol.g * 1.2) * (0.7 + 0.3 * gField);`
              : `cell = gR.w < 0.12 + 0.3 * gField ? 3 : gR.w < 0.6 ? 1 : 2;
          h = mix(0.34, 0.92, gField) * (0.65 + 0.7 * gR.z) * step(gR.x * 0.85 + 0.1, gLush) * smoothstep(7.0, 16.0, dist) * (cell == 2 ? 1.25 : 1.0);`
          }
          h *= smoothstep(1.0, 0.84, gEdge) * smoothstep(0.8, 2.2, dist) * smoothstep(0.3, 0.85, gTrod);
          vAt = vec2(0.0);
          float y0 = gY;
          if (h < 0.05 || !seen(y0, h)) { hide(); return; }
          float t = position.y, a = gR.x * 6.283 + position.z * ${(Math.PI / n).toFixed(4)};
          vec2 f = vec2(cos(a), sin(a));
          float quiver = sin(uTime * (1.9 + gR.y) + gR.x * 6.28);
          vec2 push = (WIND * (gGust * 0.42 + quiver * (0.03 + 0.07 * gGust)) + vec2(-f.y, f.x) * (gR.z - 0.5) * 0.5) * h * t * t;
          vec2 off = gW - uPlayer.xz; float near = length(off);
          float lay = bowed();
          push = (push + off / max(near, 0.1) * smoothstep(1.1, 0.2, near) * h * t * 0.7) * (1.0 + lay);
          gP = vec3(gW.x, y0 - 0.03, gW.y) + vec3(f.x * position.x * h * 1.12 + push.x, h * t * (1.0 - 0.25 * min(1.0, dot(push, push) / (h * h))) * (1.0 - 0.9 * lay), f.y * position.x * h * 1.12 + push.y);
          gN = normalize(gUp + vec3(f.x, 0.0, f.y) * position.x * 0.9);
          vAt = (vec2(float(cell % 4), float(cell / 4)) + vec2(0.5 + position.x * 0.985 * (gR.y > 0.5 ? 1.0 : -1.0), 0.994 - t * 0.985)) / 4.0;
          vCol = gCol; vOpen = mix(0.28, 1.0, t);
          vLamp = uLampN > 0 ? lampLight(gP, vec3(0.0, 1.0, 0.0)) * (0.3 + 0.7 * t) : vec3(0.0);
        }`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec2 vAt; varying vec3 vCol, vLamp; varying float vOpen; uniform sampler2D uLeafC;\n${SPRAY}`);
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `vec4 q = spray(uLeafC, vAt); diffuseColor.a = min(1.0, q.a);
        ${
          flowers
            ? `// Stalks take on the green of the land they grow in; petals keep their own colour.
        float leafy = smoothstep(0.02, 0.12, q.g - max(q.r, q.b));
        diffuseColor.rgb = mix(q.rgb, vCol * dot(q.rgb, vec3(0.3, 0.55, 0.15)) * 6.5, leafy * 0.75);`
            : 'diffuseColor.rgb = vCol * mix(vec3(0.62, 0.66, 0.6), vec3(1.32, 1.24, 0.86), vOpen) * clamp(dot(q.rgb, vec3(0.3, 0.55, 0.15)) * 5.5, 0.35, 1.9);'
        }
        gThin = vec3(1.0, 1.05, 0.5) * vOpen;`,
      );
      finish(s);
    },
    { uSide: side, uStep: step, uMid: mid, uLeafC: SHEETS.herbs.c, uTurf: TURF.lie, uTurfC: TURF.hue, uTurfAt: TURF.at },
  );
  return new THREE.Mesh(g, mat);
}

/** Grass and wildflowers around the camera: some hundred thousand plants, none of which the processor knows about. */
export class Meadow {
  group = new THREE.Group();
  private sides = [0, 0, 0, 0].map(() => ({ value: 1 }));
  private steps = [0, 0, 0, 0].map(() => ({ value: 1 }));
  private mids = [0, 0, 0, 0].map(() => ({ value: new THREE.Vector2() }));
  /** Metres from the middle of the inner carpet to its edge. */
  private inner = { value: 0 };
  private meshes: THREE.Mesh[];

  constructor() {
    const { sides: s, steps: t, mids: m } = this;
    this.meshes = [
      blades([0, 0.3, 0.64], 0.019, s[0], t[0], m[0], { value: 0 }),
      blades([0, 0.5], 0.042, s[1], t[1], m[1], this.inner),
      cards(2, false, s[2], t[2], m[2]),
      cards(3, true, s[3], t[3], m[3]),
    ];
    for (const q of this.meshes) {
      q.frustumCulled = false;
      q.receiveShadow = true;
      this.group.add(q);
    }
    this.set(2);
  }

  /** 0 to 3, from sparse to lush. */
  set(level: number) {
    LEVELS[level].forEach(([side, step], i) => {
      this.sides[i].value = side;
      this.steps[i].value = step;
      (this.meshes[i].geometry as THREE.InstancedBufferGeometry).instanceCount = side * side;
    });
    this.inner.value = (this.sides[0].value * this.steps[0].value) / 2;
    U.uSward.value = this.sides[1].value * this.steps[1].value * 0.5 + this.inner.value * 0.3;
  }

  /** The isles seen from close by so far, the latest last. */
  private turfs: Turf[] = [];
  /** Finds the isle at the camera's height and lays the carpet on it, once its map is drawn. */
  private isle(eye: THREE.Vector3) {
    let best: Isle | null = null;
    let bd = 70;
    for (const q of ISLES) {
      const d = Math.hypot(eye.x - q.x, eye.z - q.z) - q.r;
      if (d < bd && eye.y > q.top - 25 && eye.y < q.top + (q.grand ? 190 : 100)) [best, bd] = [q, d];
    }
    if (!best) return void TURF.at.value.setW(0);
    let turf = this.turfs.find((t) => t.q === best);
    if (!turf) {
      this.turfs.push((turf = new Turf(best)));
      if (this.turfs.length > 5) this.turfs.shift()!.drop();
    }
    if (!turf.grow(2)) return void TURF.at.value.setW(0);
    TURF.lie.value = turf.lie!;
    TURF.hue.value = turf.hue!;
    TURF.at.value.copy(turf.at);
  }

  update(eye: THREE.Vector3, yaw: number) {
    this.isle(eye);
    // The carpets lie mostly ahead of the camera. The two of single blades share one middle, so that the outer can make room.
    [0.62, 0.62, 0, 0].forEach((k, i) => {
      const half = (this.sides[i].value * this.steps[i].value) / 2;
      const ahead = k ? this.inner.value * k : half * 0.72;
      this.mids[i].value.set(eye.x + Math.sin(yaw) * ahead, eye.z + Math.cos(yaw) * ahead);
    });
  }
}
