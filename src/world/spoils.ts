import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, lerp, smooth, TAU } from '../core/math';
import { ITEMS } from '../data/content';
import { blade, canes, Flesh, fleshMat, prism, type Crop, type CropKind } from './crops';
import { blob, boulder, Builder, crystal, GLSL_LAMP, inject, patch, propMat, type PartOpts } from './materials';

/** What a thing looks like once it is loose: small enough to carry, and round its own middle. */
export type Treasure = { mat: THREE.Material; geo: THREE.BufferGeometry }[];

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Cut stone that never dissolves before the eye. */
const GEM = 7.3;

// Things that live or burn inside -------------------------------------------------------------------------------------------------------
const SKIN = { core: 0, demon: 1, pearl: 2, ember: 3, flame: 4, glaze: 5 } as const;
/** Cores, pearls, hearts and flames: what moves in them never stands still. `aOrb` is which it is, and how far up a flame. */
export const orbMat = patch(
  new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.3 }),
  'orb',
  (s) => {
    s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec2 aOrb; varying vec2 vOrb; varying vec3 vO, vKW, vKN; uniform float uTime;');
    s.vertexShader = inject(
      s.vertexShader,
      'begin_vertex',
      `mat4 kM = modelMatrix;
      #ifdef USE_INSTANCING
        kM = modelMatrix * instanceMatrix;
      #endif
      vOrb = aOrb; vO = position; vKN = normalize(mat3(kM) * normal);
      if (aOrb.x > 3.5 && aOrb.x < 4.5) {
        float kp = position.x * 9.0 + position.z * 7.0, ky = aOrb.y * aOrb.y;
        transformed.xz += vec2(sin(uTime * 8.0 - aOrb.y * 5.0 + kp * 0.2), cos(uTime * 6.7 - aOrb.y * 6.0)) * 0.034 * ky;
        transformed.y += 0.03 * sin(uTime * 11.0 + kp * 0.3) * ky;
      }
      vKW = (kM * vec4(transformed, 1.0)).xyz;`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec2 vOrb; varying vec3 vO, vKW, vKN; uniform float uTime; uniform sampler2D uDetail; float kRough = 0.3; vec3 kE = vec3(0.0);${GLSL_LAMP}`);
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `vec3 kC = diffuseColor.rgb, kd = normalize(vO + vec3(0.0001));
      float kc = abs(dot(normalize(vNormal), normalize(vViewPosition))), kf = pow(1.0 - kc, 2.6);
      if (vOrb.x < 1.5) {
        // Clouds that turn over one another, round something bright.
        float n1 = texture2D(uDetail, kd.xy * 0.34 + vec2(uTime * 0.05, kd.z * 0.3)).r, n2 = texture2D(uDetail, kd.zy * 0.46 - vec2(uTime * 0.045, kd.x * 0.24)).r;
        float swirl = smoothstep(0.36, 0.74, n1 * 0.55 + n2 * 0.5);
        if (vOrb.x < 0.5) {
          diffuseColor.rgb = mix(kC * kC * 0.35, kC, swirl);
          kE = kC * (0.1 + 0.85 * swirl) + mix(kC, vec3(1.0, 0.94, 0.8), 0.55) * (pow(kc, 7.0) * (0.42 + 0.14 * sin(uTime * 2.4)) + kf * 0.55);
        } else {
          // Black, and veined with what it was made of.
          float vein = 1.0 - smoothstep(0.0, 0.17, min(texture2D(uDetail, kd.xy * 0.4 + 0.1).a, texture2D(uDetail, kd.zy * 0.4 + 0.6).a));
          diffuseColor.rgb = kC * 0.05;
          kE = kC * (vein * 1.7 * (0.65 + 0.35 * sin(uTime * 3.4 + kd.y * 3.0)) + swirl * 0.13 + kf * 0.85);
        }
        kRough = 0.16;
      } else if (vOrb.x < 2.5) {
        // Pearl: every colour a little, where it turns away.
        vec3 ir = 0.5 + 0.5 * cos(6.28 * (kf * 1.15 + kd.y * 0.3 + vec3(0.0, 0.33, 0.67)));
        diffuseColor.rgb = kC * mix(vec3(1.0), 0.62 + 0.7 * ir, 0.4);
        kE = kC * 0.13 + ir * kC * kf * 0.55; kRough = 0.17;
      } else if (vOrb.x < 3.5) {
        // A crust that never quite closes. It beats twice and rests.
        float cr = 1.0 - smoothstep(0.02, 0.24, min(texture2D(uDetail, kd.xy * 0.33 + kd.z * 0.12).a, texture2D(uDetail, kd.zy * 0.33 + 0.4 + kd.x * 0.12).a));
        float b = fract(uTime * 0.85), beat = exp(-b * 7.0) + 0.7 * exp(-abs(b - 0.27) * 11.0);
        diffuseColor.rgb = kC * (0.6 + 0.8 * texture2D(uDetail, kd.xz * 0.9).r) * (1.0 - cr);
        kE = mix(vec3(0.95, 0.16, 0.03), vec3(1.0, 0.72, 0.3), cr * cr) * cr * (0.75 + 1.5 * beat) + vec3(0.9, 0.2, 0.05) * kf * (0.12 + 0.4 * beat); kRough = 0.85;
      } else if (vOrb.x < 4.5) {
        // Flame: white at the foot, torn at the tip.
        float y = vOrb.y, n = texture2D(uDetail, vec2(vO.x * 1.9 + vO.z * 1.3, y * 0.55 - uTime * 0.95)).r, m = texture2D(uDetail, vec2(vO.x * 3.1 - vO.z * 2.3 + 0.4, y * 0.9 - uTime * 1.5)).g;
        if (y > 0.3 + 0.9 * n || kc < 0.2 * y + 0.12 * n) discard;
        float hot = pow(kc, 1.6) * (1.12 - y) + (m - 0.5) * 0.5;
        diffuseColor.rgb = vec3(0.0);
        kE = mix(kC * vec3(0.75, 0.2, 0.16), kC, smoothstep(0.05, 0.42, hot)); kE = mix(kE, vec3(1.0, 0.72, 0.3), smoothstep(0.35, 0.62, hot)); kE = mix(kE, vec3(1.0, 0.97, 0.82) * 1.5, smoothstep(0.6, 0.95, hot));
      } else {
        // Glaze: a fine crackle, and a deep shine.
        float ck = smoothstep(0.0, 0.05, texture2D(uDetail, vO.xy * 2.1 + vO.z).a);
        diffuseColor.rgb *= 0.9 + 0.1 * ck; kE = kC * (0.05 + 0.3 * kf); kRough = 0.13;
      }`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
    s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += kE; if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN));');
  },
);
/** Dresses a shape in one of those skins. The colour runs from its foot to its top. */
function live(geo: THREE.BufferGeometry, skin: keyof typeof SKIN, c: string, c2 = c) {
  const g = geo.index ? geo : geo.clone();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.attributes.position, [a, b, m] = [new THREE.Color(c), new THREE.Color(c2), new THREE.Color()];
  const col = new Float32Array(p.count * 3), orb = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const k = (p.getY(i) - min.y) / (max.y - min.y);
    m.copy(a).lerp(b, k).toArray(col, i * 3);
    orb.set([SKIN[skin], k], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aOrb', new THREE.BufferAttribute(orb, 2));
  g.deleteAttribute('uv');
  return g;
}
const ball = (r: number, skin: keyof typeof SKIN, c: string, c2?: string) => live(new THREE.SphereGeometry(r, 26, 18), skin, c, c2);
/** Round an upright line, from the foot up: how wide at which height. */
const turned = (l: [number, number][], n = 18) => new THREE.LatheGeometry(new THREE.SplineCurve(l.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(l.length * 4), n);
function flame(h: number, r: number, c: string, x = 0, y = 0, z = 0) {
  const rim: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const k = i / 14;
    rim.push(new THREE.Vector2(r * Math.sin(Math.PI * k ** 0.62) ** 0.85 + 0.0015, h * k));
  }
  return live(new THREE.LatheGeometry(rim, 14), 'flame', c).translate(x, y, z);
}
/** A tube along a line that runs out to a point: horns, tusks, claws. */
function horn(pts: THREE.Vector3[], r0: number, r1 = 0.002, sides = 9) {
  const line = new THREE.CatmullRomCurve3(pts), n = 18;
  const g = new THREE.TubeGeometry(line, n, 1, sides);
  const p = g.attributes.position, at = v3(), q = v3();
  for (let j = 0; j <= n; j++) {
    line.getPointAt(j / n, at);
    const r = lerp(r0, r1, (j / n) ** 1.35);
    for (let i = 0; i <= sides; i++) {
      const k = j * (sides + 1) + i;
      q.fromBufferAttribute(p, k).sub(at).multiplyScalar(r).add(at);
      p.setXYZ(k, q.x, q.y, q.z);
    }
  }
  return g;
}
const turnTo = (way: THREE.Vector3, spin = 0) => new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), way.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), spin));
/** Prisms that all grow out of one place. */
function cluster(b: Builder, list: [number, number, number, number, number][], o: PartOpts, from = v3()) {
  for (const [i, [x, y, z, h, r]] of list.entries()) {
    b.base.compose(from, turnTo(v3(x, y, z), i * 1.3), v3(r, h, r));
    b.add(prism(i * 7 + 3), o);
  }
  b.base.identity();
}
const prop = (b: Builder) => ({ mat: propMat as THREE.Material, geo: b.build() });
const living = (...l: THREE.BufferGeometry[]) => ({ mat: orbMat as THREE.Material, geo: mergeGeometries(l) });
const gold = { c: '#a87c3e', c2: '#f0cc78', kind: 11 };

const SHAPES: Record<string, () => Treasure> = {
  /** One long clear crystal, and two that grew on it. */
  stone() {
    const b = new Builder(), o = { c: '#1fb698', c2: '#eafffa', kind: GEM };
    b.add(crystal(8), { ...o, s: [0.066, 0.185, 0.066] });
    b.add(crystal(21), { ...o, p: [0.052, -0.055, 0.02], r: [0.1, 0.6, -0.42], s: [0.036, 0.1, 0.036] });
    b.add(crystal(33), { ...o, p: [-0.045, -0.075, -0.018], r: [-0.18, 0.2, 0.5], s: [0.03, 0.08, 0.03] });
    return [prop(b)];
  },
  /** The strength of a beast, still turning, with the last of its breath round it. */
  core: () => [living(ball(0.115, 'core', '#ff9a2e', '#ffd070'), flame(0.17, 0.034, '#ffa03a', 0.02, 0.095, 0), flame(0.11, 0.024, '#ffb85a', -0.04, 0.09, 0.02))],
  /** Black claws that will not let go of it. */
  demon() {
    const b = new Builder();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU, up = i % 2 ? 1 : -1, k = 1 + hash2(i, 4) * 0.25;
      const q = (r: number, y: number, t = 0) => v3(Math.cos(a + t) * r, y * up, Math.sin(a + t) * r);
      b.add(horn([q(0.03, -0.15), q(0.105, -0.1), q(0.14, 0.005, 0.15), q(0.105, 0.1 * k, 0.32), q(0.05, 0.165 * k, 0.5)], 0.028), { c: up > 0 ? '#1c1016' : '#5a2430', c2: up > 0 ? '#5a2430' : '#1c1016', kind: 0 });
    }
    return [living(ball(0.1, 'demon', '#ff2f5e')), prop(b)];
  },
  /** Cold as a well, with two thin moons about it. */
  yinpearl() {
    const b = new Builder(), moon = { c: '#8fe0dc', c2: '#e8fffc', kind: 5 };
    b.add(new THREE.TorusGeometry(0.165, 0.0055, 5, 30, 4.1), { ...moon, r: [1.25, 0.2, 0.4] }).add(new THREE.TorusGeometry(0.142, 0.004, 5, 28, 3.4), { ...moon, r: [1.9, -0.5, 2.6] });
    return [living(ball(0.105, 'pearl', '#bfe9e2', '#f6fffb')), prop(b)];
  },
  /** A crust round a slow furnace. It beats. */
  ember() {
    const g = blob(3, 0.2, 5).scale(0.125, 0.135, 0.12);
    return [living(live(g.index ? g : mergeGeometries([g]), 'ember', '#2c1512', '#4a2a22').toNonIndexed(), flame(0.14, 0.03, '#ff7a2a', 0.02, 0.1, 0.01).toNonIndexed(), flame(0.1, 0.022, '#ff9a3a', -0.045, 0.085, -0.02).toNonIndexed())];
  },
  /** Three tongues of one fire, that needs nothing to burn on. */
  foxfire: () => [living(flame(0.46, 0.074, '#ff7a34', 0, -0.19, 0), flame(0.29, 0.044, '#ff9348', 0.072, -0.15, 0.02), flame(0.24, 0.038, '#ff6a4a', -0.066, -0.13, -0.03), flame(0.15, 0.024, '#ffa858', 0.02, -0.12, 0.08))],
  /** A great tusk and a small one, ringed by the years, broken off at the root. */
  tusk() {
    const b = new Builder();
    for (const [k, s, p, r] of [[1, 1, [-0.02, 0, 0], 0], [0.62, -1, [0.05, -0.05, 0.05], 0.7]] as const) {
      const g = horn([v3(-0.12 * s, -0.17, 0), v3(0.015 * s, -0.13, 0), v3(0.115 * s, -0.01, 0), v3(0.105 * s, 0.12, 0), v3(0.02 * s, 0.21, 0)].map((q) => q.multiplyScalar(k)), 0.052 * k, 0.003, 12);
      const root = new THREE.Color('#7a5a38'), bone = new THREE.Color('#e9d9b4'), tip = new THREE.Color('#fffaec'), c = new THREE.Color();
      b.add(g, { c: '#fff', p: [...p], r: [0, r, 0], paint: (_x, y) => {
        const t = smooth(-0.19 * k, 0.21 * k, y);
        return c.copy(root).lerp(bone, smooth(0, 0.3, t)).lerp(tip, smooth(0.45, 1, t)).multiplyScalar(1 - 0.22 * smooth(0.6, 1, Math.sin(y * 210)) * (1 - t));
      } });
    }
    return [prop(b)];
  },
  /** Two quills with the blue of a thunderhead at their edges. */
  feather() {
    const f = new Flesh(), [pale, blue, night] = ['#eef4ff', '#7ea6f4', '#2f4c9c'].map((c) => new THREE.Color(c)), c = new THREE.Color();
    for (const [L, W, a, lean, y] of [[0.5, 0.088, 0, 0.1, -0.23], [0.34, 0.064, 2.3, -0.32, -0.2]]) {
      f.base.makeRotationZ(lean).setPosition(lean * 0.12, y, 0);
      f.sheet(6, 22, (u, v, o) => {
        blade({ a, L, W, from: 1.5, to: 1.05, cup: 0.35, belly: 0.72 })(u * (0.86 + 0.14 * Math.abs(Math.sin(v * 31))), v, o);
      }, (u, v) => c.copy(pale).lerp(blue, smooth(0.25, 0.9, Math.abs(u) * 0.7 + v * 0.45)).lerp(night, smooth(0.82, 1, v) * 0.8), 'plume');
      f.stalk([v3(0, -0.055, 0), v3(0, 0, 0), v3(0, 0.05, 0)], 0.0035, 0.005, '#dfe6f4', '#ffffff', 5);
    }
    return [{ mat: fleshMat, geo: f.build() }];
  },
  /** A knuckle of bone with the frost still growing out of it. */
  marrow() {
    const b = new Builder();
    b.add(turned([[0.001, -0.17], [0.05, -0.165], [0.062, -0.125], [0.034, -0.075], [0.028, 0], [0.034, 0.07], [0.064, 0.115], [0.052, 0.16], [0.001, 0.165]]), { c: '#c9cfd8', c2: '#f4f7fb', r: [0, 0, 0.5], s: [1, 1, 0.82] });
    const ice = { c: '#2f86cc', c2: '#f2fcff', kind: GEM };
    cluster(b, [[0.25, 1, 0.1, 0.19, 0.03], [-0.5, 0.9, 0.35, 0.13, 0.022], [0.75, 0.6, -0.4, 0.12, 0.022], [0.1, 0.7, 0.9, 0.1, 0.018], [-0.2, 0.75, -0.8, 0.11, 0.018]], ice, v3(-0.045, 0.085, 0));
    cluster(b, [[0.5, -0.9, 0.2, 0.13, 0.022], [-0.2, -1, -0.4, 0.1, 0.018], [0.9, -0.4, 0.5, 0.08, 0.015]], ice, v3(0.05, -0.095, 0));
    return [prop(b)];
  },
  /** Black jade as it broke from the rock. */
  ore() {
    const b = new Builder();
    b.add(boulder(2, 6), { c: '#454956', c2: '#7e8496', kind: 6.3, p: [0, -0.08, 0], s: [0.13, 0.085, 0.11] });
    cluster(b, [[0.05, 1, 0, 0.3, 0.05], [0.6, 0.9, 0.2, 0.21, 0.036], [-0.6, 0.85, 0.15, 0.2, 0.034], [0.15, 0.8, -0.65, 0.17, 0.03], [-0.15, 0.75, 0.7, 0.16, 0.028]], { c: '#0a0e34', c2: '#93a4ff', kind: GEM }, v3(0, -0.08, 0));
    return [prop(b)];
  },
  /** Three links out of a longer chain, and not yet cold. */
  hellchain() {
    const b = new Builder(), link = (r: number, w: number) => new THREE.TorusGeometry(r, w, 8, 22);
    for (const [i, [x, y, t]] of ([[0.02, 0.13, 0.35], [0, 0, 0.05], [-0.03, -0.13, -0.3]] as const).entries()) {
      const o = { p: [x, y, 0] as [number, number, number], r: [0, i % 2 ? Math.PI / 2 : 0.15, t] as [number, number, number] };
      b.add(link(0.058, 0.0185), { ...o, c: '#3a2a26', c2: '#a8703e', kind: 11, s: [0.92, 1.42, 1] });
      b.add(link(0.0405, 0.0035), { ...o, c: '#ff5a1e', c2: '#ff9a3a', kind: 5, s: [0.9, 1.6, 1] });
    }
    return [prop(b)];
  },
  /** A splinter of a broken sky. The smaller ones have not noticed that they came off. */
  riftshard() {
    const b = new Builder(), o = { c: '#1c1270', c2: '#c4b4ff', kind: GEM };
    b.add(crystal(14), { ...o, r: [0.1, 0, 0.22], s: [0.058, 0.23, 0.034] }).add(crystal(15), { ...o, p: [0.05, -0.05, 0.01], r: [0, 0.7, -0.35], s: [0.034, 0.13, 0.024] });
    b.add(new THREE.OctahedronGeometry(1, 0), { c: '#efe6ff', kind: 5, p: [0, 0.01, 0], r: [0.1, 0, 0.22], s: [0.0085, 0.17, 0.04] });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, r = 0.1 + 0.045 * hash2(i, 8);
      b.add(crystal(40 + i), { ...o, p: [Math.cos(a) * r, -0.17 + i * 0.056, Math.sin(a) * r], r: [a, i, a * 0.5], s: [0.011, 0.034, 0.009] });
    }
    return [prop(b)];
  },
  /** As it hangs over the isles, only smaller. */
  skyjade() {
    const b = new Builder(), o = { c: '#3cc4ac', c2: '#f2fffb', kind: GEM };
    b.add(crystal(3), { ...o, s: [0.07, 0.21, 0.07] });
    for (const [x, y, z, h, t] of [[0.065, -0.06, 0.02, 0.11, 0.45], [-0.055, 0.01, 0.04, 0.13, -0.4], [0.005, -0.02, -0.07, 0.095, 0.3]]) b.add(crystal(h * 900), { ...o, p: [x, y, z], r: [t * 0.4, h * 9, t], s: [h * 0.32, h, h * 0.32] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      b.add(crystal(20 + i), { ...o, p: [Math.cos(a) * 0.175, Math.sin(a * 2) * 0.045, Math.sin(a) * 0.175], r: [0.3, a, 0.3], s: [0.014, 0.038, 0.014] });
    }
    return [prop(b)];
  },
  bamboo() {
    const b = new Builder();
    for (const y of [-0.012, 0, 0.012]) b.add(new THREE.TorusGeometry(0.077, 0.0075, 6, 24), { c: '#8e2a2a', c2: '#d04a3c', p: [0, y, -0.002], r: [Math.PI / 2, 0, 0] });
    for (const t of [-0.5, 0.35]) b.add(horn([v3(0, 0, 0.078), v3(t * 0.06, -0.035, 0.092), v3(t * 0.12, -0.1, 0.088)], 0.007, 0.004, 5), { c: '#8e2a2a', c2: '#d04a3c' });
    return [...canes(), prop(b)];
  },
};
/** A gourd in the colour of its pills, stoppered and tied with red cord. */
function gourd(c: string): Treasure {
  const b = new Builder(), deep = `#${new THREE.Color(c).multiplyScalar(0.36).getHexString()}`;
  const body = turned([[0.001, -0.175], [0.05, -0.17], [0.1, -0.125], [0.108, -0.07], [0.075, -0.015], [0.036, 0.018], [0.05, 0.055], [0.06, 0.088], [0.044, 0.122], [0.02, 0.142], [0.018, 0.168]], 22);
  b.add(new THREE.TorusGeometry(0.022, 0.0075, 6, 16), { ...gold, p: [0, 0.166, 0], r: [Math.PI / 2, 0, 0] }).cyl(0.013, 0.017, 0.034, 9, { c: '#8e2a2a', c2: '#e0604a', p: [0, 0.188, 0] });
  for (const y of [0.012, 0.024]) b.add(new THREE.TorusGeometry(0.041, 0.0065, 6, 20), { c: '#8e2a2a', c2: '#d04a3c', p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  for (const t of [-1, 1]) {
    b.add(horn([v3(0, 0.018, 0.042), v3(0.02 * t, -0.03, 0.105), v3(0.026 * t, -0.115, 0.122)], 0.0045, 0.004, 5), { c: '#8e2a2a', c2: '#d04a3c' });
    b.cyl(0.006, 0.013, 0.05, 7, { c: '#7a2020', c2: '#e0604a', p: [0.026 * t, -0.14, 0.122] }).ball(0.009, 1, { ...gold, p: [0.026 * t, -0.112, 0.122] });
  }
  return [living(live(body, 'glaze', deep, c)), prop(b)];
}
/** What was picked rather than won: the same shapes that grow on the land, lying in the hand. */
const PICKED: Partial<Record<CropKind, number>> = { herb: 0.46, lotus: 0.55, peach: 1.05, soullily: 0.52 };

/** Everything that can fall to a player, by its name in the bag. */
export function treasures(crops: Record<CropKind, Crop>): Record<string, Treasure> {
  const out: Record<string, Treasure> = {};
  for (const [id, it] of Object.entries(ITEMS)) {
    const small = PICKED[id as CropKind];
    if (small) out[id] = crops[id as CropKind].ripe.map(({ mat, geo }) => {
      const g = geo.clone().scale(small, small, small);
      return { mat, geo: g.center() };
    });
    else out[id] = it.pill ? gourd(it.color) : (SHAPES[id] ?? SHAPES.stone)();
  }
  return out;
}
