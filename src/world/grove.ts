import * as THREE from 'three';
import { GLSL_LAMP, GLSL_SKIN, GLSL_WIND, inject, page, patch } from './materials';
import { SHEETS, SPRAY } from './sheets';

/** How a kind of tree is coloured: two tints its leaves drift between, its bark, and the light that shines through a leaf. */
export interface Dress {
  a: string;
  b: string;
  bark: string;
  thin?: string;
  /** Makes the leaves paler or brighter than they were printed. */
  gain?: [number, number, number];
  /** Green jointed canes in place of bark. */
  cane?: boolean;
  /** How far the wind bends the trunk itself. */
  limber?: number;
  /** Light still breathing in the cracks of dead wood. */
  glow?: string;
  /** Snow lying on limbs. */
  snow?: number;
  /** How many metres moss climbs up the trunk. */
  moss?: number;
}
export const GROVE: Record<string, Dress> = {
  pine: { a: '#e9f2dc', b: '#fff6d4', bark: '#a08470', thin: '#c8dc7a', gain: [1.18, 1.16, 1.12] },
  camphor: { a: '#e4f2cc', b: '#fff2c4', bark: '#a4957f', thin: '#d6f07a' },
  blossom: { a: '#ffffff', b: '#ffe9f0', bark: '#8f7c76', thin: '#ffd4e0', gain: [1.02, 1.5, 1.42] },
  maple: { a: '#ffe9e0', b: '#fff0d0', bark: '#9a897b', thin: '#ff8a4a' },
  ginkgo: { a: '#fff4dc', b: '#fffbe8', bark: '#a89a86', thin: '#ffd860' },
  willow: { a: '#f0f8dc', b: '#fdf8d0', bark: '#968672', thin: '#e0f08a', limber: 1.5 },
  bamboo: { a: '#eef8dc', b: '#fff8d4', bark: '#86a84e', thin: '#d8f088', gain: [1.3, 1.26, 1.2], cane: true, limber: 2.4 },
  snowpine: { a: '#f2f8ff', b: '#ffffff', bark: '#85726a', thin: '#b8dcc4', gain: [1.4, 1.48, 1.55], snow: 0.9 },
  dead: { a: '#ffffff', b: '#ffffff', bark: '#3a3032', glow: '#ff5a20' },
  charred: { a: '#ffffff', b: '#ffffff', bark: '#3d3a42', glow: '#5a7cff' },
};

/** Moves a point of a tree with the wind. The shadow is cast by the same shape. */
const SWAY = /* glsl */ `
vec3 sway(vec3 p, vec3 n, mat4 m, vec4 tree, float limber){
  vec3 root = m[3].xyz; float big = length(m[0].xyz);
  float g = gust(root.xz), h = max(p.y, 0.0);
  // The whole tree leans before the gust and swings back.
  vec2 lean2 = WIND * (g * 0.0042 + 0.0016 * sin(uTime * 1.3 + root.x * 0.7 + root.z * 0.4)) * h * h * limber;
  // Boughs nod each in their own time, leaves shiver.
  float ph = uTime * 1.55 + dot(p, vec3(0.8, 0.55, 0.95)) + root.x * 1.7;
  vec3 nod = vec3(sin(ph), 0.7 * sin(ph * 1.27 + 1.0), cos(ph * 0.87)) * tree.y * (0.028 + 0.085 * g);
  float sh = uTime * (6.0 + tree.z * 4.0) + tree.z * 43.0 + dot(p, vec3(3.1));
  nod += n * sin(sh) * tree.y * tree.w * (0.008 + 0.028 * g);
  return p + transpose(mat3(m)) * vec3(lean2.x, -0.5 * dot(lean2, lean2) / max(h, 1.0), lean2.y) / (big * big) + nod;
}`;
const HOLD = /* glsl */ `mat4 kM = modelMatrix;
#ifdef USE_INSTANCING
  kM = modelMatrix * instanceMatrix;
#endif`;

const depth = patch(new THREE.MeshDepthMaterial(), 'grove-depth', (s) => {
  s.vertexShader = inject(s.vertexShader, 'common', `attribute vec4 aTree; varying float vLeaf; uniform float uTime;\n${GLSL_WIND}\n${SWAY}`);
  s.vertexShader = inject(s.vertexShader, 'begin_vertex', `${HOLD}\nvLeaf = aTree.w; transformed = sway(position, normal, kM, aTree, 1.0);`);
  s.fragmentShader = inject(s.fragmentShader, 'common', 'varying float vLeaf;').replace('#include <map_fragment>', 'if (vLeaf > 0.5) diffuseColor.a *= min(1.0, texture2D(map, vMapUv).a * 1.35);');
});

/** One material a kind, over a shared sheet of sprays. */
export function groveMat(dress: Dress, sheet: 'trees' | 'herbs' = 'trees') {
  const tint = (c: string) => new THREE.Color(c).multiply(new THREE.Color(...(dress.gain ?? [1, 1, 1])));
  const mat = new THREE.MeshStandardMaterial({ map: SHEETS[sheet].c.value, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.62 });
  mat.alphaToCoverage = true;
  // Light picks out the grain of the bark, and pours through leaves from behind.
  return patch(
    mat,
    `grove${dress.cane ? '-cane' : ''}${dress.glow ? '-glow' : ''}${dress.snow ? '-snow' : ''}`,
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `attribute vec4 aTree; varying vec4 vTree; varying vec3 vKW, vKN, vKO; uniform float uTime, uLimber;\n${GLSL_WIND}\n${SWAY}`);
      s.vertexShader = inject(s.vertexShader, 'begin_vertex', `${HOLD}\ntransformed = sway(position, normal, kM, aTree, uLimber);\nvTree = aTree; vKW = (kM * vec4(position, 1.0)).xyz; vKN = normalize(mat3(kM) * normal); vKO = kM[3].xyz;`);
      s.fragmentShader = `#define LEAF_THIN\nvec3 gThin = vec3(0.0);\n${s.fragmentShader}`;
      s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec4 vTree; varying vec3 vKW, vKN, vKO; uniform sampler2D uLeafD, uDetail; uniform vec3 uTintA, uTintB, uBark, uThin, uGlowC; uniform float uMoss, uTime, uNight, uSnow; vec2 kSt, kLean; float kOpen, kRough;\n${GLSL_LAMP}${GLSL_SKIN}${SPRAY}`);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `kSt = vMapUv; kLean = vec2(0.0); kOpen = vTree.x; kRough = 0.62;
        float kHue = fract(sin(dot(floor(vKO.xz), vec2(12.99, 78.23))) * 43758.5);
        float glowK = 0.0;
        if (vTree.w > 0.5) {
          vec4 q = spray(map, vMapUv);
          diffuseColor.a *= min(1.0, q.a);
          vec3 form = texture2D(uLeafD, vMapUv).xyz;
          kLean = vec2(form.x * 2.0 - 1.0, 1.0 - form.y * 2.0) * 0.75;
          // No two trees share a colour, nor two sprays of one tree.
          float big = texture2D(uDetail, vKW.xz * 0.045).g;
          diffuseColor.rgb = q.rgb * mix(uTintA, uTintB, clamp(kHue * 0.7 + big * 0.6 - 0.15, 0.0, 1.0)) * (0.84 + 0.3 * vTree.z) * (0.9 + 0.2 * kHue);
          kOpen *= 0.45 + 0.55 * form.z;
          kRough = 0.56 + 0.2 * (1.0 - form.z);
          gThin = uThin * (0.35 + 0.65 * kOpen);
        } else {
          vec2 st = vMapUv * 16.0;
          ${
            dress.cane
              ? `float at = fract(st.y), node = min(at, 1.0 - at);
          float seg = fract(sin(floor(st.y) * 3.7 + vKO.x) * 91.7);
          diffuseColor.rgb = uBark * mix(0.72, 1.12, smoothstep(0.0, 1.0, at)) * (0.86 + 0.28 * seg) * (0.85 + 0.3 * texture2D(uDetail, vec2(st.x * 0.3, st.y * 0.02) + vKO.xz).g);
          // A dark seam at every joint, with the white bloom that gathers under it.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.5), smoothstep(0.80, 0.94, at) * 0.55);
          diffuseColor.rgb *= mix(0.35, 1.0, smoothstep(0.012, 0.035, node));
          kRough = 0.36; kSt = st;
          ${dress.glow ? 'glowK = smoothstep(0.075, 0.0, node) * pow(0.5 + 0.5 * sin(uTime * 1.6 - st.y * 0.9 + vKO.x), 2.0) * 0.5;' : ''}`
              : `kSt = st;
          vec3 bc = skinC(${page('bark')}, st); vec4 bd = skinD(${page('bark')}, st);
          diffuseColor.rgb = uBark * bc; kLean = bd.xy * 1.15; kRough = bd.z;
          float up = vKN.y * 0.5 + 0.5, mo = texture2D(uDetail, vKW.xz * 0.21 + vKW.y * 0.13).r;
          // Moss climbs the shaded foot of the trunk and lies along the tops of limbs.
          float moss = smoothstep(0.5, 0.72, mo + (bd.w - 0.5) * 0.3 + (up - 0.62) * 0.55 + smoothstep(uMoss, 0.0, vKW.y - vKO.y) * 0.24) * ${dress.glow || dress.snow ? '0.0' : '0.8'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.17, 0.045) * (0.7 + 0.6 * bd.w), moss);
          kRough = mix(kRough, 0.95, moss);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.88, 0.95), uSnow * smoothstep(0.62, 0.8, up + (mo - 0.5) * 0.35));
          ${dress.glow ? 'glowK = smoothstep(0.42, 0.2, bd.w) * smoothstep(0.5, 0.72, texture2D(uDetail, vKW.xz * 0.11 + vKW.y * 0.17 + vec2(0.0, uTime * 0.006)).g) * (0.65 + 0.35 * sin(uTime * 1.7 + vKO.x + vKW.y * 1.3)) * smoothstep(4.6, 0.6, vKW.y - vKO.y);' : ''}`
          }
        }`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
      // Both faces of a leaf carry the roundness of the crown, tipped a little by the leaf's own lie.
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = lean(normalize(vNormal), -vViewPosition, kSt, kLean); nonPerturbedNormal = normal;');
      s.fragmentShader = inject(s.fragmentShader, 'aomap_fragment', `{
        // Light bounces about between pale petals, so their shade stays bright and takes on their colour.
        vec3 shut = (1.0 - kOpen) * (1.0 - 0.94 * diffuseColor.rgb);
        reflectedLight.indirectDiffuse *= kOpen / (kOpen + shut + 0.02) * (0.52 + 0.48 * kOpen);
      }
      reflectedLight.indirectSpecular *= kOpen * kOpen * (vTree.w > 0.5 ? 0.55 : 1.0); { float deep = mix(0.3, 1.0, smoothstep(0.08, 0.72, kOpen)); reflectedLight.directDiffuse *= deep; reflectedLight.directSpecular *= deep; }`);
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN)) * (0.3 + 0.7 * kOpen); totalEmissiveRadiance += uGlowC * glowK;');
    },
    {
      uLeafD: SHEETS[sheet].d,
      uTintA: { value: tint(dress.a) },
      uTintB: { value: tint(dress.b) },
      uBark: { value: new THREE.Color(dress.bark) },
      uThin: { value: new THREE.Color(dress.thin ?? '#000000') },
      uGlowC: { value: new THREE.Color(dress.glow ?? '#000000').multiplyScalar(3.5) },
      uLimber: { value: dress.limber ?? 1 },
      uSnow: { value: dress.snow ?? 0 },
      uMoss: { value: dress.moss ?? 1.6 },
    },
  );
}
/** What casts the shadow of every tree. */
export const groveDepth = depth;
