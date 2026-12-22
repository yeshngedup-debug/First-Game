import * as THREE from 'three';
import { HALF, LAKE, SIZE } from './layout';
import type { Heightfield } from './heightfield';
import { GLSL_FOG, GLSL_LAMP, GLSL_PAVE, GLSL_TERRAIN, inject, patch, U } from './materials';

const CHUNK = 64;
const COUNT = SIZE / CHUNK;
/** Cells per chunk side at each level, and how far that level reaches. */
const LODS = [
  { n: 32, far: 110 },
  { n: 16, far: 270 },
  { n: 8, far: 760 },
  { n: 4, far: 1e9 },
];

function gridGeo(n: number) {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const push = (x: number, z: number, skirt: number) => {
    pos.push(x, skirt, z);
    nor.push(0, 1, 0);
  };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) push(i / n, j / n, 0);
  const W = n + 1;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * W + i;
      idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
  // Skirts hide the seams between levels.
  const edge = (f: (t: number) => [number, number], flip: boolean) => {
    const o = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const [x, z] = f(i / n);
      push(x, z, 0);
      push(x, z, -1);
    }
    for (let i = 0; i < n; i++) {
      const a = o + i * 2;
      if (flip) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  edge((t) => [t, 0], true);
  edge((t) => [t, 1], false);
  edge((t) => [0, t], false);
  edge((t) => [1, t], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export class Terrain {
  group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private boxes: THREE.Box3[] = [];
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  detail = 1;

  constructor(hf: Heightfield) {
    const mat = patch(new THREE.MeshLambertMaterial(), 'terrain', (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `${GLSL_TERRAIN}\nvarying vec3 vW;`);
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `vec2 wxz = (instanceMatrix * vec4(position.x, 0.0, position.z, 1.0)).xz;
        transformed.y = terrainH(wxz) + position.y * 9.0;
        vW = vec3(wxz.x, transformed.y, wxz.y);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform sampler2D uGround, uGData, uDetail; uniform float uTime, uDoom, uNight; varying vec3 vW; float gRock, gPlate; vec4 gInfo;' + GLSL_LAMP + GLSL_PAVE);
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `vec2 tuv = (vW.xz + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / 1024).toFixed(7)};
        vec4 gnd = texture2D(uGround, tuv);
        gInfo = texture2D(uGData, tuv);
        vec2 nxz = gInfo.xy * 2.0 - 1.0;
        float ny = sqrt(max(0.02, 1.0 - dot(nxz, nxz)));
        gRock = smoothstep(0.84, 0.62, ny);
        float dNear = 1.0 - smoothstep(20.0, 160.0, length(vW - cameraPosition));
        float d1 = texture2D(uDetail, vW.xz * 0.13).r;
        float d2 = texture2D(uDetail, vW.xz * 0.016).g;
        float close = 1.0 - smoothstep(6.0, 46.0, length(vW - cameraPosition));
        vec4 d3 = texture2D(uDetail, vW.zx * 0.47);
        float eyeD = length(vW - cameraPosition);
        // Broad drifts of warmer and cooler growth, then grit and litter underfoot.
        vec3 soil = gnd.rgb * mix(vec3(0.86, 0.97, 1.06), vec3(1.13, 1.05, 0.84), smoothstep(0.32, 0.68, d2));
        soil *= mix(1.0, 0.76 + 0.48 * d1, 0.4 + 0.6 * dNear) * mix(1.0, 0.62 + 0.76 * d3.r, close);
        float tiny = 1.0 - smoothstep(3.0, 20.0, eyeD);
        if (tiny > 0.0) {
          vec4 d4 = texture2D(uDetail, vW.xz * 1.35 + 0.21);
          soil *= mix(1.0, (0.58 + 0.84 * d4.r) * mix(0.8, 1.0, smoothstep(0.02, 0.2, d4.a)), tiny * 0.85);
        }
        float pd = paved(vW.xz);
        if (pd > -0.8) {
          // Flagstones: rings round a centre, courses along the paths, grass creeping in at the edge.
          vec2 pp = vW.xz - PC;
          bool sq = length(vW.xz - PV) < 9.6;
          if (sq) pp = vW.xz - PV;
          float pr = length(pp);
          vec2 id; vec2 e;
          if (sq || pr < 15.6) {
            float ring = floor(pr / 1.5);
            float n = floor(ring * 4.2 + 5.0);
            float a = (atan(pp.y, pp.x) / 6.28318 + 0.5) * n + ring * 0.37;
            id = vec2(mod(floor(a), n), ring);
            vec2 f = vec2(fract(a), fract(pr / 1.5));
            e = min(f, 1.0 - f) * vec2(6.28318 * max(pr, 0.4) / n, 1.5);
          } else {
            vec2 ax = normalize(strip(pp, PH) > strip(pp, PG) ? PH : PG);
            vec2 q = vec2(dot(pp, ax) / 1.15, dot(pp, vec2(-ax.y, ax.x)) / 1.27 + 0.5);
            q.x += floor(q.y) * 0.5;
            id = floor(q);
            vec2 f = fract(q);
            e = min(f, 1.0 - f) * vec2(1.15, 1.27);
          }
          float hs = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
          float fw = eyeD * 0.0022;
          float joint = smoothstep(0.02, 0.075 + fw, min(e.x, e.y) + (d3.r - 0.5) * 0.05);
          vec3 slab = mix(vec3(0.39, 0.375, 0.31), vec3(0.5, 0.485, 0.42), hs) * (0.72 + 0.56 * d3.r) * (0.86 + 0.28 * d1);
          slab = mix(slab, soil, smoothstep(0.58, 0.78, d1 + hs * 0.12) * 0.55);
          soil = mix(soil, mix(soil * 0.62, slab, mix(joint, 0.85, smoothstep(40.0, 120.0, eyeD))), smoothstep(-0.25, 0.3, pd + (d1 - 0.5) * 1.5 - hs * 0.25));
        }
        // Rock is mapped from the side it faces, with broken horizontal strata.
        vec2 aw = abs(nxz); float tw = smoothstep(0.35, 0.65, aw.x / (aw.x + aw.y + 0.001));
        float warp = (d2 - 0.5) * 9.0;
        vec2 ux = vec2(vW.z, vW.y), uz = vec2(vW.x, vW.y);
        float st = mix(texture2D(uDetail, vec2(uz.x * 0.006, (uz.y + warp) * 0.034)).b, texture2D(uDetail, vec2(ux.x * 0.006, (ux.y + warp) * 0.034)).b, tw);
        float cr = mix(texture2D(uDetail, uz * vec2(0.06, 0.032)).r, texture2D(uDetail, ux * vec2(0.06, 0.032)).r, tw);
        float big = mix(texture2D(uDetail, uz * 0.011).g, texture2D(uDetail, ux * 0.011).g, tw);
        // Tall fissures, then fine grain up close.
        float fis = mix(texture2D(uDetail, uz * vec2(0.021, 0.0065) + big * 0.06).a, texture2D(uDetail, ux * vec2(0.021, 0.0065) + big * 0.06).a, tw);
        fis = smoothstep(0.0, 0.2, fis);
        float grain = mix(texture2D(uDetail, uz * 0.31).r, texture2D(uDetail, ux * 0.31).r, tw);
        vec3 rock = gnd.rgb * (0.66 + 0.5 * smoothstep(0.35, 0.85, st)) * (0.55 + 0.85 * cr) * (0.62 + 0.8 * big) * mix(0.5, 1.06, fis) * mix(1.0, 0.6 + 0.8 * grain, 0.3 + 0.7 * dNear);
        // Moss on ledges softens the pillars.
        rock = mix(rock, rock * vec3(0.72, 0.95, 0.62), smoothstep(0.45, 0.75, d2) * 0.8);
        diffuseColor.rgb = mix(soil, rock, gRock) * mix(0.55, 1.0, gInfo.a);
        float wet = smoothstep(${(LAKE.level + 0.7).toFixed(1)}, ${(LAKE.level - 0.2).toFixed(1)}, vW.y) * step(length(vW.xz - vec2(${LAKE.x}.0, ${LAKE.z}.0)), 330.0);
        diffuseColor.rgb *= mix(1.0, 0.6, wet);
        // Lava wears a crust of dark plates; heat shows between them.
        vec2 lp = vW.xz * 0.034 + (vec2(d2, d1) - 0.5) * 0.05 + uTime * vec2(0.0011, 0.0007);
        gPlate = smoothstep(0.03, 0.3, texture2D(uDetail, lp).a + (d1 - 0.5) * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.032, 0.034) * (0.6 + d1), smoothstep(0.25, 0.7, gnd.a) * gPlate);`,
      );
      s.fragmentShader = inject(
        s.fragmentShader,
        'normal_fragment_begin',
        `{ vec3 wn = vec3(nxz.x, ny, nxz.y);
          float bx = texture2D(uDetail, vW.xz * 0.13 + vec2(0.02, 0.0)).r - d1;
          float bz = texture2D(uDetail, vW.xz * 0.13 + vec2(0.0, 0.02)).r - d1;
          wn.xz -= vec2(bx, bz) * 1.5 * dNear;
          wn += vec3(0.0, (st - 0.5) * 0.7 + (cr - 0.5) * 1.1 + (grain - 0.5) * 0.9 * dNear, 0.0) * gRock;
          wn.xz -= vec2(d3.r - 0.5, d3.g - 0.5) * 0.7 * close * (1.0 - gRock);
          normal = normalize((viewMatrix * vec4(normalize(wn), 0.0)).xyz); }`,
      );
      s.fragmentShader = inject(
        s.fragmentShader,
        'emissivemap_fragment',
        `float flow = texture2D(uDetail, vW.xz * 0.05 + vec2(uTime * 0.012, uTime * 0.007)).g;
        float heat = smoothstep(0.18, 0.75, gnd.a);
        if (uNight > 0.02) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vW, vec3(nxz.x, ny, nxz.y)) * uNight;
        totalEmissiveRadiance += (mix(vec3(3.4, 1.15, 0.16), vec3(0.5, 0.05, 0.01), gPlate) * heat + vec3(0.5, 0.07, 0.01) * gnd.a * (1.0 - heat)) * (0.4 + flow * 1.15);`,
      );
    });
    for (const l of LODS) {
      const m = new THREE.InstancedMesh(gridGeo(l.n), mat, COUNT * COUNT);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(m);
      this.group.add(m);
    }
    for (let j = 0; j < COUNT; j++)
      for (let i = 0; i < COUNT; i++) {
        const x = i * CHUNK - HALF;
        const z = j * CHUNK - HALF;
        let lo = 1e9;
        let hi = -1e9;
        for (let b = 0; b <= 16; b++)
          for (let a = 0; a <= 16; a++) {
            const y = hf.at(x + a * 4, z + b * 4);
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
          }
        this.boxes.push(new THREE.Box3(new THREE.Vector3(x, lo - 10, z), new THREE.Vector3(x + CHUNK, hi + 4, z + CHUNK)));
      }
  }

  update(cam: THREE.PerspectiveCamera) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    const counts = [0, 0, 0, 0];
    for (const b of this.boxes) {
      if (b.max.y < -40 || !this.frustum.intersectsBox(b)) continue;
      const d = b.distanceToPoint(cam.position) / this.detail;
      let l = 0;
      while (d > LODS[l].far) l++;
      const arr = this.meshes[l].instanceMatrix.array as Float32Array;
      const o = counts[l]++ * 16;
      arr.fill(0, o, o + 16);
      arr[o] = CHUNK;
      arr[o + 5] = 1;
      arr[o + 10] = CHUNK;
      arr[o + 12] = b.min.x;
      arr[o + 14] = b.min.z;
      arr[o + 15] = 1;
    }
    this.meshes.forEach((m, i) => {
      m.count = counts[i];
      m.visible = counts[i] > 0;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, counts[i] * 16);
      m.instanceMatrix.needsUpdate = true;
    });
  }
}

export function makeLake() {
  const geo = new THREE.CircleGeometry(LAKE.r + 120, 48).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL_FOG}\n${GLSL_TERRAIN}
      uniform sampler2D uDetail; uniform vec3 uZenith, uPlayer; uniform float uTime, uNight; varying vec3 vW;
      void main(){
        float depth = vW.y - terrainH(vW.xz);
        if (depth < 0.0 || depth > 21.0) discard;
        vec2 p = vW.xz;
        float a = texture2D(uDetail, p*0.03 + uTime*vec2(0.008,0.005)).r;
        float b = texture2D(uDetail, p*0.047 - uTime*vec2(0.006,0.009)).r;
        vec3 n = normalize(vec3((a-0.5)*0.26, 1.0, (b-0.5)*0.26));
        vec3 dir = vW - cameraPosition; vec3 v = normalize(-dir);
        float fr = 0.08 + 0.92*pow(1.0-max(dot(n,v),0.0), 4.0);
        vec3 r = reflect(-v,n);
        vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0,0.55,r.y));
        float day = 1.0 - uNight*0.75;
        vec3 deep = mix(vec3(0.36,0.66,0.6), vec3(0.06,0.25,0.31), smoothstep(0.0,7.0,depth))*day;
        vec3 c = mix(deep, sky, fr*0.85);
        c += uGlow*pow(max(dot(r,uSunDir),0.0), 220.0)*1.6;
        c += vec3(0.9,0.95,0.85)*smoothstep(0.74,0.86,a+b*0.35)*0.05*day;
        float shore = smoothstep(0.55,0.0,depth + sin(uTime*0.9+a*9.0)*0.14);
        c = mix(c, vec3(0.94,0.97,0.92)*day, shore*0.65);
        // Ripples around a cultivator standing on the water.
        float pd = length(p-uPlayer.xz);
        float onW = step(abs(uPlayer.y-vW.y), 0.5);
        c += vec3(0.5)*onW*day*smoothstep(3.6,0.4,pd)*smoothstep(0.8,1.0,sin(pd*7.0-uTime*7.0));
        gl_FragColor = vec4(applyFog(c,dir), smoothstep(0.0,0.35,depth)*mix(0.74,0.96,smoothstep(0.0,5.0,depth)));
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(LAKE.x, LAKE.level, LAKE.z);
  m.renderOrder = 2;
  return m;
}

/** Two drifting decks of cloud around and beneath the island. */
export function makeCloudSea() {
  const g = new THREE.Group();
  const geo = new THREE.RingGeometry(1, 5200, 48, 6).rotateX(-Math.PI / 2);
  [
    { y: 2, o: 1, s: 0.0011 },
    { y: 15, o: 0.72, s: 0.0017 },
  ].forEach((l, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uL: { value: new THREE.Vector4(l.o, l.s, i, 0) } } as unknown as Record<string, THREE.IUniform>,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${GLSL_FOG}\n${GLSL_TERRAIN}
        uniform sampler2D uDetail; uniform vec4 uL; uniform vec3 uZenith; uniform float uTime; varying vec3 vW;
        float cl(vec2 p){ return texture2D(uDetail,p*uL.y+uTime*vec2(0.0011,0.0006)).g*0.62 + texture2D(uDetail,p*uL.y*3.1-uTime*vec2(0.0013,0.0004)).g*0.38; }
        void main(){
          float gap = 30.0;
          if (max(abs(vW.x),abs(vW.z)) < 1020.0) gap = vW.y - terrainH(vW.xz);
          if (gap < 0.0) discard;
          float n = cl(vW.xz), n2 = cl(vW.xz + uSunDir.xz*26.0);
          float lit = clamp(0.62 + (n-n2)*4.2 + (n-0.5)*0.9, 0.0, 1.15);
          vec3 c = mix(mix(uZenith,uHorizon,0.55), uCloud, lit);
          float a = uL.z < 0.5 ? 1.0 : smoothstep(0.46,0.66,n)*uL.x;
          a *= smoothstep(0.0,16.0,gap + (n-0.5)*14.0);
          vec3 dir = vW-cameraPosition; float d=length(dir);
          gl_FragColor = vec4(mix(c, fogTint(dir/d), smoothstep(900.0,4200.0,d)), a);
        }`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.y = l.y;
    m.renderOrder = 1 + i * 0.1;
    m.frustumCulled = false;
    g.add(m);
  });
  return g;
}
