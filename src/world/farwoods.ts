import * as THREE from 'three';
import type { Dress } from './grove';
import { inject, patch } from './materials';
import { SHEETS } from './sheets';

/** Pictures on a side of the sheet, and dots to a picture. */
const SIDE = 8;
const DOTS = 128;
/** How each tree is taken: turned this way, and from how far above. */
const POSES = [[0.4, 0.06], [2.3, 0.06], [0.9, 0.72], [3.6, 0.72]] as const;
const MOST = (SIDE * SIDE) / POSES.length;

interface Sitter {
  /** Its number among the shapes of flora.ts. */
  form: number;
  geo: THREE.BufferGeometry;
  dress: Dress;
}

/**
 * Trees too far off to show their leaves. Each is a picture of the real one, taken once at the start from four sides together with which
 * way every leaf faces, so that it still takes the sun, the shade of mountains and the haze. That is cheap enough to clothe whole ranges.
 */
export class FarWoods {
  group = new THREE.Group();
  private tiles = new Int8Array(64).fill(-1);
  private size = Array.from({ length: MOST }, () => new THREE.Vector2(1, 1));
  private u = {
    tCol: { value: null as THREE.Texture | null },
    tLie: { value: null as THREE.Texture | null },
    uFrom: { value: 400 },
    uFrame: { value: this.size },
  };
  private waiting: [string, number[]][] | null = [];
  private yards = new Map<string, THREE.Mesh>();
  private quad = new THREE.PlaneGeometry(2, 2);
  private mat = (() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
    m.alphaToCoverage = true;
    return patch(m, 'farwood', (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `attribute vec4 aSpot; attribute vec3 aLook; uniform float uFrom; uniform vec2 uFrame[${MOST}];
        varying vec2 vU; varying vec3 vR, vS, vF; varying float vHue, vLow;`);
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `
        vec2 fr = uFrame[int(aLook.x)] * aSpot.w;
        vec3 mid = aSpot.xyz + vec3(0.0, fr.y * aLook.y, 0.0), to = cameraPosition - mid;
        vF = normalize(to); vR = normalize(vec3(vF.z, 0.0, -vF.x)); vS = cross(vF, vR);
        vec3 objectNormal = vF;`);
      s.vertexShader = inject(s.vertexShader, 'begin_vertex', `
        transformed = mid + (vR * position.x + vS * position.y * aLook.y) * fr.x;
        // Nearer than this it is still drawn as a shape.
        if (length(cameraPosition - aSpot.xyz) < uFrom) transformed = vec3(0.0, -9999.0, 0.0);
        float tile = aLook.x * 4.0 + step(0.5, aLook.z) + 2.0 * step(0.38, vF.y);
        vU = (vec2(mod(tile, ${SIDE}.0), floor(tile / ${SIDE}.0)) + uv) / ${SIDE}.0;
        vHue = aLook.z; vLow = uv.y;`);
      s.fragmentShader = `#define LEAF_THIN\nvec3 gThin = vec3(0.0);\n${s.fragmentShader}`;
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform sampler2D tCol, tLie; varying vec2 vU; varying vec3 vR, vS, vF; varying float vHue, vLow; vec4 kLie;');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        vec2 a = dFdx(vU) * ${(SIDE * DOTS).toFixed(1)}, b = dFdy(vU) * ${(SIDE * DOTS).toFixed(1)};
        // Below eight dots a picture would run into its neighbours.
        float lod = min(4.0, 0.5 * log2(max(dot(a, a), dot(b, b)) + 1e-6));
        vec4 pic = textureLod(tCol, vU, lod);
        if (pic.a < 0.08) discard;
        kLie = textureLod(tLie, vU, lod);
        // Colours were laid down over nothing: what is left of them there is taken out again.
        vec3 kc = pic.rgb / pic.a; kc *= kc;
        diffuseColor = vec4(kc * mix(vec3(0.86, 0.94, 1.0), vec3(1.12, 1.05, 0.88), vHue), min(1.0, pic.a * (1.0 + 0.3 * max(0.0, lod))));
        gThin = kc * 0.35;`);
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'vec3 kn = kLie.xyz / max(kLie.a, 0.05) * 2.0 - 1.0; normal = normalize((viewMatrix * vec4(vR * kn.x + vS * kn.y + vF * max(kn.z, 0.1), 0.0)).xyz); nonPerturbedNormal = normal;');
      // The lower boughs stand in the shade of the wood round them.
      s.fragmentShader = inject(s.fragmentShader, 'aomap_fragment', 'float deep = 0.45 + 0.55 * smoothstep(0.1, 0.75, vLow); reflectedLight.indirectDiffuse *= deep; reflectedLight.directDiffuse *= deep; reflectedLight.indirectSpecular *= 0.3;');
    }, this.u);
  })();

  /** Where pictures take over from shapes. */
  from(far: number) {
    this.u.uFrom.value = far;
  }

  /** Lines up every sitter, each in a frame of its own, and takes all the pictures at once. */
  picture(renderer: THREE.WebGLRenderer, sitters: Sitter[]) {
    const tint = (c: string, d: Dress) => new THREE.Color(c).multiply(new THREE.Color(...(d.gain ?? [1, 1, 1])));
    const scene = new THREE.Scene();
    const uLie = { value: 0 };
    const mats: THREE.Material[] = [];
    sitters.slice(0, MOST).forEach((q, i) => {
      if (!q.geo.boundingBox) q.geo.computeBoundingBox();
      const { min, max } = q.geo.boundingBox!;
      const wide = Math.max(-min.x, max.x, -min.z, max.z);
      const low = Math.max(-0.4, min.y);
      const r = Math.max(wide, (max.y - low) / 2) * 1.05;
      const mid = low + r / 1.05;
      this.tiles[q.form] = i;
      this.size[i].set(r, mid);
      POSES.forEach(([turn, up], k) => {
        const t = i * POSES.length + k;
        const f = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
        const x = new THREE.Vector3(f.z, 0, -f.x).normalize();
        const y = f.clone().cross(x);
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            map: SHEETS.trees.c, uLeafD: SHEETS.trees.d, uLie,
            uTint: { value: tint(q.dress.a, q.dress).lerp(tint(q.dress.b, q.dress), 0.5) },
            uBark: { value: new THREE.Color(q.dress.bark) },
            uSnow: { value: q.dress.snow ?? 0 },
            uPose: { value: new THREE.Matrix3(x.x, x.y, x.z, y.x, y.y, y.z, f.x, f.y, f.z) },
            uMid: { value: new THREE.Vector4(0, mid, 0, r) },
            uTile: { value: new THREE.Vector3((((t % SIDE) + 0.5) / SIDE) * 2 - 1, ((Math.floor(t / SIDE) + 0.5) / SIDE) * 2 - 1, 1 / SIDE) },
          },
          side: THREE.DoubleSide,
          vertexShader: `attribute vec4 aTree; uniform mat3 uPose; uniform vec4 uMid; uniform vec3 uTile; varying vec2 vU; varying vec4 vT; varying vec3 vN, vL;
            void main(){ vU = uv; vT = aTree; vN = normal; vL = uPose * normal; vec3 q = uPose * (position - uMid.xyz) / uMid.w; gl_Position = vec4(uTile.xy + q.xy * uTile.z, -q.z * 0.4, 1.0); }`,
          fragmentShader: `uniform sampler2D map, uLeafD; uniform vec3 uTint, uBark; uniform float uSnow, uLie; varying vec2 vU; varying vec4 vT; varying vec3 vN, vL;
            void main(){
              vec3 c = uBark * 0.6; float open = vT.x;
              if (vT.w > 0.5) {
                vec4 q = texture2D(map, vU); if (q.a * 1.3 < 0.5) discard;
                vec3 form = texture2D(uLeafD, vU).xyz;
                c = q.rgb * uTint * (0.84 + 0.3 * vT.z); open *= 0.45 + 0.55 * form.z;
              } else c = mix(c, vec3(0.82, 0.88, 0.95), uSnow * smoothstep(0.2, 0.6, normalize(vN).y));
              gl_FragColor = uLie > 0.5 ? vec4(normalize(vL) * 0.5 + 0.5, 1.0) : vec4(sqrt(clamp(c * mix(0.4, 1.0, open), 0.0, 1.0)), 1.0);
            }`,
        });
        mats.push(mat);
        const m = new THREE.Mesh(q.geo, mat);
        m.frustumCulled = false;
        scene.add(m);
      });
    });
    const was = { colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.autoUpdate };
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.autoUpdate = false;
    const [colour, lie] = [0, 1].map((k) => {
      const sheet = new THREE.WebGLRenderTarget(SIDE * DOTS, SIDE * DOTS, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      uLie.value = k;
      renderer.setRenderTarget(sheet);
      renderer.clear();
      renderer.render(scene, new THREE.Camera());
      return sheet.texture;
    });
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = was.shadow;
    renderer.setClearColor(was.colour, was.alpha);
    for (const m of mats) m.dispose();
    this.u.tCol.value = colour;
    this.u.tLie.value = lie;
    const all = this.waiting ?? [];
    this.waiting = null;
    for (const [key, q] of all) this.add(key, q);
  }

  /** A yard of trees: x, y, z, size, shape, how much taller than wide, and a number for its tint. It takes the place of what stood in that yard before. */
  add(key: string, list: number[]) {
    if (this.waiting) {
      this.waiting = [...this.waiting.filter(([k]) => k !== key), [key, list]];
      return;
    }
    const old = this.yards.get(key);
    if (old) {
      // Shared corners belong to all yards, and are not let go with one of them.
      old.removeFromParent();
      old.geometry.setIndex(null);
      for (const k of ['position', 'normal', 'uv']) old.geometry.deleteAttribute(k);
      old.geometry.dispose();
      this.yards.delete(key);
    }
    const spot: number[] = [];
    const look: number[] = [];
    for (let i = 0; i < list.length; i += 7) {
      const t = this.tiles[list[i + 4]];
      if (t < 0) continue;
      spot.push(list[i], list[i + 1], list[i + 2], list[i + 3]);
      look.push(t, list[i + 5], list[i + 6]);
    }
    if (!spot.length) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(this.quad.index);
    g.setAttribute('position', this.quad.attributes.position);
    g.setAttribute('normal', this.quad.attributes.normal);
    g.setAttribute('uv', this.quad.attributes.uv);
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(spot), 4));
    g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 3));
    g.instanceCount = spot.length / 4;
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i = 0; i < spot.length; i += 4) box.expandByPoint(p.set(spot[i], spot[i + 1], spot[i + 2]));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += 14;
    const m = new THREE.Mesh(g, this.mat);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    this.group.add(m);
    this.yards.set(key, m);
  }
}
