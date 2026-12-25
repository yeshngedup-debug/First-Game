import * as THREE from 'three';
import { HALF, LAKE, reaches, SECT, SIZE, TOWN, VILLAGE, WATERS, type Water } from './layout';
import { CELL, N, SOIL_N, type Heightfield } from './heightfield';
import { GLSL_FOG, GLSL_LAMP, GLSL_PAVE, GLSL_SKIN, GLSL_TERRAIN, inject, page, patch, U } from './materials';

const CHUNK = 64;
const COUNT = SIZE / CHUNK;
/** The room one piece of land takes up, and how far off it was when last looked at. */
type Chunk = THREE.Box3 & { far: number };
/** Chunks along one side of a yard: whole yards out of sight are passed over at once. */
const YARD = 8;
/** Cells per chunk side at each level, and how far that level reaches. The crests of far mountains need their points. */
const LODS = [
  { n: 32, far: 190 },
  { n: 16, far: 850 },
  { n: 8, far: 2900 },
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
      // The coarser the level, the further its edge can stray from its neighbour's.
      push(x, z, -8 - 110 / n);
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

const SEA = WATERS.find((q) => q.id === 'sea')!;
/** Metres to one tile of each soil, in the order of the pages. */
const SOILS = '\nconst float TILE[8] = float[8](2.7, 2.6, 2.3, 3.6, 3.2, 2.6, 2.9, 1.9);\n';

export class Terrain {
  group = new THREE.Group();
  private meshes: THREE.InstancedMesh[] = [];
  private yards: { box: THREE.Box3; chunks: Chunk[] }[] = [];
  /** The chunks in sight, nearest first. */
  private seen: Chunk[] = [];
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  detail = 1;

  constructor(hf: Heightfield) {
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.92 }), 'terrain', (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `${GLSL_TERRAIN}\nvarying vec3 vW;`);
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `vec2 wxz = (instanceMatrix * vec4(position.x, 0.0, position.z, 1.0)).xz;
        transformed.y = terrainH(wxz) + position.y;
        vW = vec3(wxz.x, transformed.y, wxz.y);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform sampler2D uGround, uGData, uPath, uDetail, uRock, uSoilA, uSoilB; uniform float uTime, uDoom, uNight, uSward; varying vec3 vW; float gRock, gPlate, gCold, gStone, gRough; vec3 gWay; vec4 gInfo;' +
      `
        vec2 th(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        // Distance to the nearest seam between plates of crust.
        float seams(vec2 p){
          vec2 g = floor(p), f = fract(p), mr = vec2(0.0); float md = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), r = o + th(g + o) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } }
          md = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), r = o + th(g + o) - f; if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
          return md;
        }` + GLSL_LAMP + GLSL_PAVE + GLSL_SKIN + SOILS);
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `vec2 tuv = (vW.xz + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / N).toFixed(7)};
        vec4 gnd = texture2D(uGround, tuv);
        gInfo = texture2D(uGData, tuv);
        vec2 nxz = gInfo.xy * 2.0 - 1.0;
        float ny = sqrt(max(0.02, 1.0 - dot(nxz, nxz)));
        // Where the land drops away within one square of the map its own slope tells more than the map does.
        vec3 slope = cross(dFdx(vW), dFdy(vW)); slope /= max(length(slope), 1e-9);
        float eyeD = length(vW - cameraPosition);
        float sheer = smoothstep(0.68, 0.44, abs(slope.y)) * (1.0 - smoothstep(110.0, 180.0, eyeD));
        gRock = max(smoothstep(0.84, 0.62, ny), sheer);
        float d1 = texture2D(uDetail, vW.xz * 0.13).r;
        float d2 = texture2D(uDetail, vW.xz * 0.016).g;
        vec4 d3 = texture2D(uDetail, vW.zx * 0.47);
        // Roads. The baked colour shows them from afar; close by they get a trodden bed, a ragged edge, ruts and flagstones.
        gStone = 0.0;
        vec4 way = texture2D(uPath, tuv);
        vec2 suv = tuv + ${((0.5 / SOIL_N) - (0.5 / N)).toFixed(7)};
        vec4 sa = texture2D(uSoilA, suv), sb = texture2D(uSoilB, suv);
        float onRoad = 0.0, worn = 0.0;
        if (way.b < 0.9 && eyeD < 190.0) {
          vec2 off = (way.xy * 255.0 - 127.5) / 127.5 * 8.0;
          float wide = way.a * 4.0;
          float od = length(off);
          float rd = max(od, way.b * 8.0 - 1.1);
          float seen = 1.0 - smoothstep(130.0, 190.0, eyeD);
          float edge = rd - wide + (d1 - 0.5) * (0.7 + wide * 0.45) + (d3.r - 0.5) * 0.5;
          float lim = max(wide, 1.5) + 3.2;
          vec3 bed = textureLod(uGround, tuv + off / ${SIZE.toFixed(1)}, 0.0).rgb;
          vec3 sod = rd < lim ? textureLod(uGround, tuv - off / max(od, 0.05) * (lim - rd) / ${SIZE.toFixed(1)}, 0.0).rgb : gnd.rgb;
          onRoad = smoothstep(0.3, -0.35, edge);
          // Carts wear two ruts and leave a crown of grass; feet wear one hollow.
          float cart = smoothstep(1.7, 2.0, wide);
          worn = mix(smoothstep(wide * 0.75, 0.1, rd), smoothstep(0.42, 0.12, abs(rd - 0.92 + (d2 - 0.5) * 0.5)), cart);
          vec3 trod = mix(vec3(dot(bed, vec3(0.3, 0.55, 0.15))), bed, 0.7) * mix(0.96, 0.68, worn * (0.55 + 0.6 * d1));
          // Feet stray from it: the turf alongside is short, brown and thin.
          if (rd < lim) {
            float lush = textureLod(uGData, tuv - off / max(od, 0.05) * (lim - rd) / ${SIZE.toFixed(1)}, 0.0).b;
            gInfo.b = mix(gInfo.b, lush * smoothstep(0.0, 0.45, edge), seen);
            sod *= mix(vec3(1.0), vec3(0.74, 0.66, 0.52), smoothstep(1.9, 0.0, edge) * (0.2 + 0.7 * lush));
          }
          float crown = cart * smoothstep(0.5, 0.12, rd + (d1 - 0.5) * 0.9) * smoothstep(0.42, 0.6, d2) * 0.8;
          trod = mix(trod, sod * 0.94, crown);
          // Flagstones close to the settlements and up the great stair. They go missing towards the end of the paving.
          float town = min(min(length(vW.xz - vec2(${VILLAGE.x.toFixed(1)}, ${VILLAGE.z.toFixed(1)})) - 66.0, length(vW.xz - vec2(${SECT.x.toFixed(1)}, ${SECT.z.toFixed(1)})) - 130.0), length(vW.xz - vec2(${TOWN.x.toFixed(1)}, ${TOWN.z.toFixed(1)})) - 100.0);
          float laid = max(smoothstep(62.0, 0.0, town + (d2 - 0.5) * 90.0) * cart, smoothstep(70.0, 62.0, length(fromCourt(vW.xz))));
          gStone = smoothstep(0.35, 0.55, laid + (d1 - 0.5) * 0.7) * onRoad * seen;
          gnd.rgb = mix(gnd.rgb, mix(sod, trod, onRoad), seen);
          onRoad *= seen;
          float earth = onRoad * (1.0 - crown);
          sa.r *= 1.0 - earth; sa.b *= 1.0 - earth * 0.6; sa.g = max(sa.g, earth);
        }
        // Broad drifts of warmer and cooler growth.
        vec3 drifts = mix(vec3(0.86, 0.97, 1.06), vec3(1.13, 1.05, 0.84), smoothstep(0.32, 0.68, d2));
        // Snow has no warm growth in it, only blue hollows; and it leaves the light some room to show them.
        drifts = mix(drifts, mix(vec3(0.62, 0.71, 0.82), vec3(0.79, 0.83, 0.87), smoothstep(0.3, 0.66, d2)), min(1.0, sa.a));
        vec3 soil = gnd.rgb * drifts * mix(1.0, 0.8 + 0.4 * d1, 0.5);
        // The two soils that count for most here, each lying in the other's hollows.
        float wt[8] = float[8](max(0.0, 1.0 - sa.r - sa.g - sa.b - sa.a - sb.r - sb.g - sb.b), sa.r, sa.g, sa.b, sa.a, sb.r, sb.g, sb.b);
        int ka = 0, kb = 0; float wa = -1.0, wb = -1.0;
        for (int i = 0; i < 8; i++) { if (wt[i] > wa) { wb = wa; kb = ka; wa = wt[i]; ka = i; } else if (wt[i] > wb) { wb = wt[i]; kb = i; } }
        vec2 gx = dFdx(vW.xz), gy = dFdy(vW.xz);
        vec3 sc = skinCg(float(ka), vW.xz / TILE[ka], gx / TILE[ka], gy / TILE[ka]);
        vec4 sd = skinDg(float(ka), vW.xz / TILE[ka], gx / TILE[ka], gy / TILE[ka]);
        if (wb > 0.03) {
          // The second is laid crosswise, so the two never fall in step.
          vec2 p = vec2(vW.z, -vW.x) / TILE[kb] + 0.37, qx = vec2(gx.y, -gx.x) / TILE[kb], qy = vec2(gy.y, -gy.x) / TILE[kb];
          vec3 c2 = skinCg(float(kb), p, qx, qy);
          vec4 e2 = skinDg(float(kb), p, qx, qy);
          e2.xy = vec2(-e2.y, e2.x);
          float t = smoothstep(-0.14, 0.14, wb + e2.w * 0.5 - wa - sd.w * 0.5);
          sc = mix(sc, c2, t); sd = mix(sd, e2, t);
        }
        // The same turf again, five times the size and turned, hides the repeats further off.
        vec2 mp = mat2(0.8, -0.6, 0.6, 0.8) * vW.xz / (TILE[ka] * 5.3), mx = mat2(0.8, -0.6, 0.6, 0.8) * gx / (TILE[ka] * 5.3), my = mat2(0.8, -0.6, 0.6, 0.8) * gy / (TILE[ka] * 5.3);
        vec3 mc = skinCg(float(ka), mp, mx, my);
        soil *= mix(vec3(1.0), sc, 0.95) * mix(vec3(1.0), mc, 0.3 + 0.45 * smoothstep(8.0, 60.0, eyeD));
        gWay = vec3(sd.x, 0.0, sd.y) * (1.0 - 0.45 * worn * onRoad);
        gRough = sd.z;
        if (gStone > 0.01) {
          vec2 p = vW.xz / 3.3;
          vec3 c2 = skinCg(${page('paving')}, p, gx / 3.3, gy / 3.3);
          vec4 e2 = skinDg(${page('paving')}, p, gx / 3.3, gy / 3.3);
          float t = smoothstep(-0.2, 0.2, gStone * 1.5 - 0.62 + (e2.w - sd.w) * 0.6);
          soil = mix(soil, vec3(0.31, 0.29, 0.25) * c2 * mix(0.8, 1.2, d2), t);
          gWay = mix(gWay, vec3(e2.x, 0.0, e2.y), t); gRough = mix(gRough, e2.z, t);
        }
        // Soil lies in the shade of the grass standing on it.
        soil *= mix(vec3(1.0), mix(vec3(0.4, 0.45, 0.42), vec3(0.8, 0.84, 0.8), smoothstep(uSward * 0.3, uSward * 1.15, eyeD)), smoothstep(0.15, 0.75, gInfo.b) * (1.0 - onRoad));
        float pd = paved(vW.xz);
        if (pd > -0.8) {
          // Flagstones: rings round a centre, courses along the paths, grass creeping in at the edge.
          vec2 pp = fromCourt(vW.xz);
          bool town = length(vW.xz - PT) < 14.0;
          bool sq = town || length(vW.xz - PV) < 9.6;
          if (sq) pp = vW.xz - (town ? PT : PV);
          float pr = length(pp);
          vec2 id; vec2 e;
          float dark = 0.0;
          if (sq || pr < COURT) {
            float ring = floor(pr / 1.5);
            float n = floor(ring * 4.2 + 5.0);
            float a = (atan(pp.y, pp.x) / 6.28318 + 0.5) * n + ring * 0.37;
            id = vec2(mod(floor(a), n), ring);
            vec2 f = vec2(fract(a), fract(pr / 1.5));
            e = min(f, 1.0 - f) * vec2(6.28318 * max(pr, 0.4) / n, 1.5);
            // A border of slate runs round the court of the sect.
            if (!sq) dark = step(10.0, ring) * step(ring, 10.5);
          } else {
            vec3 ln = lane(vW.xz);
            bool mews = ln.x > -0.8;
            vec2 ax = mews ? ln.yz : normalize(strip(pp, PH) > strip(pp, PG) ? PH : PG);
            if (mews) pp = vW.xz - PV;
            vec2 q = vec2(dot(pp, ax) / 1.15, dot(pp, vec2(-ax.y, ax.x)) / 1.27 + 0.5);
            q.x += floor(q.y) * 0.5;
            id = floor(q);
            vec2 f = fract(q);
            e = min(f, 1.0 - f) * vec2(1.15, 1.27);
            if (!mews && ax.y < -0.9) dark = step(2.5, abs(id.y - 0.0));
          }
          float hs = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
          float fw = eyeD * 0.0022;
          float joint = smoothstep(0.02, 0.075 + fw, min(e.x, e.y) + (d3.r - 0.5) * 0.05);
          vec2 sp = vW.xz / 2.6 + hs * 7.0;
          vec3 slab = mix(vec3(0.33, 0.315, 0.26), vec3(0.45, 0.43, 0.37), hs) * skinCg(${page('stone')}, sp, gx / 2.6, gy / 2.6) * (0.86 + 0.28 * d1);
          vec4 sl = skinDg(${page('stone')}, sp, gx / 2.6, gy / 2.6);
          slab *= mix(vec3(1.0), vec3(0.5, 0.55, 0.62), dark);
          slab = mix(slab, soil, smoothstep(0.58, 0.78, d1 + hs * 0.12) * 0.55);
          float on = smoothstep(-0.25, 0.3, pd + (d1 - 0.5) * 1.5 - hs * 0.25);
          soil = mix(soil, mix(soil * 0.62, slab, mix(joint, 0.85, smoothstep(40.0, 120.0, eyeD))), on);
          gWay = mix(gWay, vec3(sl.x, 0.0, sl.y) * 0.8, on * joint); gRough = mix(gRough, sl.z - 0.12, on * joint);
        }
        // Rock is mapped from the side it faces, with broken horizontal strata.
        vec2 aw = mix(abs(nxz), abs(slope.xz), sheer); float tw = smoothstep(0.35, 0.65, aw.x / (aw.x + aw.y + 0.001));
        float warp = (d2 - 0.5) * 9.0;
        vec3 rock = gnd.rgb;
        if (gRock > 0.01) {
          vec2 ux = vec2(vW.z, vW.y), uz = vec2(vW.x, vW.y);
          float big = mix(texture2D(uDetail, uz * 0.011).g, texture2D(uDetail, ux * 0.011).g, tw);
          // The chiselled cliff from art/rockface.py gives the great blocks; photographed rock, laid in beds or not, gives the rest at two sizes.
          vec3 r1 = mix(texture2D(uRock, uz * 0.024).rgb, texture2D(uRock, ux * 0.024).rgb, tw);
          float bed = step(0.5, sb.a + (d2 - 0.5) * 0.5), kr = mix(${page('cliff')}, ${page('strata')}, bed), z1 = mix(6.0, 8.0, bed), z2 = mix(29.0, 38.0, bed);
          vec3 c1 = vec3(0.0), c2 = vec3(0.0), wy = vec3(0.0); float rr = 0.0, hh = 0.0;
          vec2 wx = dFdx(vW.xy), wv = dFdy(vW.xy), hx = dFdx(vW.zy), hv = dFdy(vW.zy);
          if (tw < 0.98) {
            vec4 e = skinDg(kr, uz / z1, wx / z1, wv / z1), g = skinDg(kr, uz / z2 + 0.3, wx / z2, wv / z2); float k = 1.0 - tw;
            c1 += skinCg(kr, uz / z1, wx / z1, wv / z1) * k; c2 += skinCg(kr, uz / z2 + 0.3, wx / z2, wv / z2) * k; wy += vec3(e.xy + g.xy, 0.0) * k; rr += e.z * k; hh += g.w * k;
          }
          if (tw > 0.02) {
            vec4 e = skinDg(kr, ux / z1, hx / z1, hv / z1), g = skinDg(kr, ux / z2 + 0.3, hx / z2, hv / z2);
            c1 += skinCg(kr, ux / z1, hx / z1, hv / z1) * tw; c2 += skinCg(kr, ux / z2 + 0.3, hx / z2, hv / z2) * tw; wy += vec3(0.0, e.y + g.y, e.x + g.x) * tw; rr += e.z * tw; hh += g.w * tw;
          }
          // Close to, the great blocks would only blur: the finer grain takes over, and a finer one still at arm's length.
          float off1 = smoothstep(3.0, 48.0, eyeD), by = 1.0 - smoothstep(5.0, 26.0, eyeD);
          if (by > 0.0) { vec2 q = tw < 0.5 ? uz : ux; vec4 e = textureLod(uSkinD, vec3(q / 1.7, kr), max(0.0, log2(eyeD * 0.35))) * vec4(2.0, 2.0, 1.0, 1.0) - vec4(1.0, 1.0, 0.0, 0.0); vec3 c0 = textureLod(uSkinC, vec3(q / 1.7, kr), max(0.0, log2(eyeD * 0.35))).rgb; c1 *= mix(vec3(1.0), c0 * c0 * 4.0, by * 0.7); wy += (tw < 0.5 ? vec3(e.xy, 0.0) : vec3(0.0, e.y, e.x)) * by * 0.6; }
          rock *= pow(r1 * 2.0, vec3(0.75 * off1)) * mix(vec3(1.0), c1, 0.95) * mix(vec3(1.0), c2, 0.2 + 0.5 * off1) * (0.76 + 0.48 * big) * 0.94;
          // Moss on ledges softens the pillars.
          rock = mix(rock, rock * vec3(0.72, 0.95, 0.62), smoothstep(0.45, 0.75, d2) * 0.6 * (1.0 - bed));
          // Soil gives way to rock in the hollows between stones first.
          gRock = smoothstep(0.12, 0.88, gRock + (hh - sd.w) * 0.35 * (1.0 - gRock) * step(0.02, gRock));
          gWay = mix(gWay, wy * 0.95 + vec3(0.0, (r1.g - 0.5) * 0.8 * off1, 0.0), gRock); gRough = mix(gRough, rr, gRock);
        }
        diffuseColor.rgb = mix(soil, rock, gRock) * mix(0.55, 1.0, gInfo.a);
        float wet = max(smoothstep(${(LAKE.level + 0.7).toFixed(1)}, ${(LAKE.level - 0.2).toFixed(1)}, vW.y) * step(length(vW.xz - vec2(${LAKE.x}.0, ${LAKE.z}.0)), 330.0), smoothstep(${(SEA.level + 1.1).toFixed(1)}, ${(SEA.level - 0.1).toFixed(1)}, vW.y) * step(length(vW.xz - vec2(${SEA.x.toFixed(1)}, ${SEA.z.toFixed(1)})), ${(SEA.r + 40).toFixed(1)}));
        diffuseColor.rgb *= mix(1.0, 0.6, wet);
        gRough = mix(gRough, 0.22, wet * 0.85);
        // Lava wears a crust of dark plates; heat shows between them.
        vec2 lp = vW.xz * 0.034 + (vec2(d2, d1) - 0.5) * 0.05 + uTime * vec2(0.0011, 0.0007);
        gPlate = smoothstep(0.03, 0.3, texture2D(uDetail, lp).a + (d1 - 0.5) * 0.12);
        gCold = 0.0;
        if (gnd.a > 0.02) {
          // Close to, the glow between them has a skin of its own, cracked finer and finer.
          float eye = length(vW - cameraPosition);
          float near = 1.0 - smoothstep(26.0, 80.0, eye);
          if (near > 0.0) {
            vec2 np = vW.xz + (d3.rg - 0.5) * 0.5 + (vec2(d1, d2) - 0.5) * 0.9;
            // Where the melt is hottest the plates have drifted apart.
            float gap = mix(0.15, 0.045, smoothstep(0.05, 0.7, gPlate)), fine = 1.0 - smoothstep(9.0, 26.0, eye);
            float s1 = seams(np * 0.62), s2 = fine > 0.0 ? seams(np * 1.9 + 7.3) : 1.0;
            float skin = smoothstep(gap * 0.55, gap, s1) * mix(1.0, smoothstep(0.012, 0.045, s2) * 0.6 + 0.4, fine);
            gPlate = mix(gPlate, skin, near);
            // Away from the seams the crust is as good as cold.
            gCold = near * skin * smoothstep(gap, gap + 0.2, s1) * mix(1.0, 0.7 + 0.3 * smoothstep(0.03, 0.16, s2), fine);
          }
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.032, 0.034) * (0.6 + d1), smoothstep(0.25, 0.7, gnd.a) * gPlate);`,
      );
      s.fragmentShader = inject(
        s.fragmentShader,
        'normal_fragment_begin',
        'normal = normalize((viewMatrix * vec4(normalize(vec3(nxz.x, ny, nxz.y) + gWay * 0.95), 0.0)).xyz);',
      );
      s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = gRough;');
      s.fragmentShader = inject(
        s.fragmentShader,
        'emissivemap_fragment',
        `float flow = texture2D(uDetail, vW.xz * 0.05 + vec2(uTime * 0.012, uTime * 0.007)).g;
        float heat = smoothstep(0.18, 0.75, gnd.a);
        if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vW, vec3(nxz.x, ny, nxz.y));
        totalEmissiveRadiance += (mix(vec3(3.4, 1.15, 0.16), vec3(0.5, 0.05, 0.01) * (1.0 - 0.95 * gCold), gPlate) * heat + vec3(0.5, 0.07, 0.01) * gnd.a * (1.0 - heat)) * (0.4 + flow * 1.15);`,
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
    const wide = CHUNK / CELL;
    for (let j = 0; j < COUNT; j++)
      for (let i = 0; i < COUNT; i++) {
        let lo = 1e9;
        let hi = -1e9;
        for (let b = 0; b <= wide; b++) {
          const row = Math.min(N - 1, j * wide + b) * N;
          for (let a = 0; a <= wide; a++) {
            const y = hf.h[row + Math.min(N - 1, i * wide + a)];
            if (y < lo) lo = y;
            if (y > hi) hi = y;
          }
        }
        // Nothing under the clouds is ever seen.
        if (hi < -40) continue;
        const x = i * CHUNK - HALF;
        const z = j * CHUNK - HALF;
        const box: Chunk = Object.assign(new THREE.Box3(new THREE.Vector3(x, lo - 10, z), new THREE.Vector3(x + CHUNK, hi + 4, z + CHUNK)), { far: 0 });
        const yard = (this.yards[Math.floor(j / YARD) * Math.ceil(COUNT / YARD) + Math.floor(i / YARD)] ??= { box: new THREE.Box3(), chunks: [] });
        yard.box.union(box);
        yard.chunks.push(box);
      }
    this.yards = this.yards.filter(Boolean);
  }

  /** The land has changed within `r` metres of a spot: what is drawn there may reach higher or lower now. */
  heed(hf: Heightfield, x: number, z: number, r: number) {
    for (const yard of this.yards)
      for (const b of yard.chunks) {
        if (b.max.x < x - r || b.min.x > x + r || b.max.z < z - r || b.min.z > z + r) continue;
        let [lo, hi] = [1e9, -1e9];
        for (let q = b.min.z; q <= b.max.z; q += CELL) for (let p = b.min.x; p <= b.max.x; p += CELL) {
          const y = hf.at(p, q);
          if (y < lo) lo = y;
          if (y > hi) hi = y;
        }
        b.min.y = lo - 10;
        b.max.y = hi + 4;
        yard.box.union(b);
      }
  }

  update(cam: THREE.PerspectiveCamera) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    const counts = [0, 0, 0, 0];
    const eye = cam.position;
    this.seen.length = 0;
    for (const yard of this.yards) {
      if (!this.frustum.intersectsBox(yard.box)) continue;
      for (const b of yard.chunks) {
        if (!this.frustum.intersectsBox(b)) continue;
        const dx = Math.max(b.min.x - eye.x, 0, eye.x - b.max.x);
        const dy = Math.max(b.min.y - eye.y, 0, eye.y - b.max.y);
        const dz = Math.max(b.min.z - eye.z, 0, eye.z - b.max.z);
        b.far = Math.sqrt(dx * dx + dy * dy + dz * dz) / this.detail;
        this.seen.push(b);
      }
    }
    // Nearest first: whatever lies behind a hill is then never coloured in.
    this.seen.sort((a, b) => a.far - b.far);
    for (const b of this.seen) {
      let l = 0;
      while (b.far > LODS[l].far) l++;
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

/** A flat strip along a line, `w` metres to each side. */
function strip(line: [number, number][], w: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)];
    const [bx, bz] = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
    // The first end runs back under its bank.
    const back = i ? 0 : w;
    pos.push(x + nx * w - nz * back, 0, z + nz * w - -nx * back, x - nx * w - nz * back, 0, z - nz * w - -nx * back);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** How many metres down the bottom can still be made out. */
const CLEAR: Record<string, number> = { sea: 23, rim1: 16, rim2: 16, rim3: 16, lake: 9, gorge: 8, plunge: 9, azure: 9, cranes: 10, moor: 10, sun: 3.2, marsh: 2.4, ghost: 2.2, canal: 4.5 };
/** Every lake, river and pond. Each is one flat sheet, seen only where the ground lies below it. */
export function makeWaters() {
  const g = new THREE.Group();
  for (const q of WATERS) {
    if (q.ice) {
      g.add(iceSheet(q));
      continue;
    }
    const m = new THREE.Mesh(q.line ? strip(q.line, q.w! + 7) : new THREE.CircleGeometry(q.r, q.r > 300 ? 128 : 48).rotateX(-Math.PI / 2), waterMat());
    // How deep it can lie over the ground before that ground must belong to something else, and how soon the bottom is lost to sight.
    const deep = new THREE.Vector2(reaches(q), CLEAR[q.id] ?? 7.5);
    m.material.uniforms = { ...m.material.uniforms, uShoal: { value: new THREE.Color(q.c[0]).convertLinearToSRGB() }, uDeep: { value: new THREE.Color(q.c[1]).convertLinearToSRGB() }, uHot: { value: q.id === 'sun' ? 1 : 0 }, uFloor: { value: deep } };
    m.name = `water-${q.id}`;
    if (q.line) m.position.y = q.level;
    else m.position.set(q.x, q.level, q.z);
    m.renderOrder = 2;
    g.add(m);
  }
  return g;
}
/** A frozen lake: clear black ice under drifts of snow, crossed by white cracks that go deep into it. It bears whoever walks there. */
function iceSheet(q: Water) {
  const mat = patch(
    new THREE.MeshStandardMaterial({ color: new THREE.Color(q.c[0]), roughness: 0.16, metalness: 0 }),
    'ice',
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'varying vec3 vW;');
      s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'vW = (modelMatrix * vec4(position, 1.0)).xyz;');
      s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec3 vW; uniform sampler2D uDetail; uniform vec3 uIceDeep; uniform float uNight; float gSnow, gCrack;\n${GLSL_TERRAIN}\n${GLSL_LAMP}\n${GLSL_SKIN}
        vec2 ih(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        // Distance to the nearest edge between plates of ice.
        float plates(vec2 p){
          vec2 g = floor(p), f = fract(p), mr = vec2(0.0); float md = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), r = o + ih(g + o) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } }
          md = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), r = o + ih(g + o) - f; if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
          return md;
        }`);
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `float depth = vW.y - terrainH(vW.xz);
        if (depth < 0.0 || depth > 21.0) discard;
        vec3 eye = normalize(vW - cameraPosition); float far1 = 1.0 - smoothstep(60.0, 420.0, length(vW - cameraPosition));
        vec2 bend = (texture2D(uDetail, vW.xz * 0.05).rg - 0.5) * 0.7 + (texture2D(uDetail, vW.zx * 0.0063).rg - 0.5) * 2.4;
        // The same cracks again a little lower down, seen through the ice.
        vec2 down = eye.xz / max(0.18, -eye.y);
        float w = 0.012 + 0.03 * (1.0 - far1);
        float c1 = plates(vW.xz * 0.07 + bend), c2 = plates((vW.xz + down * 0.5) * 0.07 + bend), c3 = plates(vW.xz * 0.31 + bend * 2.0);
        gCrack = max(smoothstep(w, 0.0, c1), smoothstep(w * 2.4, 0.0, c2) * 0.34) + smoothstep(w * 1.4, 0.0, c3) * 0.3 * far1;
        // Snow lies in tongues the wind has laid, never two alike: three sizes that do not fit each other.
        vec2 lay = mat2(0.82, 0.57, -0.57, 0.82) * vW.xz + bend * 26.0;
        float drift = texture2D(uDetail, lay * vec2(0.0127, 0.0051)).g * 0.42 + texture2D(uDetail, vW.zx * vec2(0.0037, 0.0061) + 0.37).r * 0.34 + texture2D(uDetail, vW.xz * 0.083).r * 0.24;
        gSnow = smoothstep(0.52, 0.6, drift + smoothstep(1.4, 0.0, depth) * 0.5);
        vec3 sk = skinC(${page('snow')}, vW.xz / 3.2);
        // Old bubbles frozen in rows on their way up.
        float bub = smoothstep(0.62, 0.7, texture2D(uDetail, (vW.xz + down * 0.8) * 0.37).r) * 0.25 * far1;
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, uIceDeep * 0.55, smoothstep(0.2, 5.0, depth)) + vec3(0.6, 0.75, 0.82) * (gCrack * 0.7 + bub);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.93) * sk, gSnow);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = mix(0.1 + 0.3 * min(1.0, gCrack), 0.85, gSnow);');
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize((viewMatrix * vec4(normalize(vec3((texture2D(uDetail, vW.xz * 0.11).r - 0.5) * mix(0.1, 0.5, gSnow), 1.0, (texture2D(uDetail, vW.zx * 0.13).r - 0.5) * mix(0.1, 0.5, gSnow))), 0.0)).xyz);');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vW, vec3(0.0, 1.0, 0.0));');
    },
    { uIceDeep: { value: new THREE.Color(q.c[1]) } },
  );
  const m = new THREE.Mesh(new THREE.CircleGeometry(q.r, 96).rotateX(-Math.PI / 2), mat);
  m.name = `water-${q.id}`;
  m.position.set(q.x, q.level, q.z);
  m.receiveShadow = true;
  return m;
}
function waterMat() {
  return new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL_FOG}\n${GLSL_TERRAIN}
      uniform sampler2D uDetail; uniform vec3 uPlayer, uShoal, uDeep; uniform vec2 uFloor; uniform float uTime, uNight, uHot, uWade; uniform vec4 uRip[10]; varying vec3 vW;
      // Rings that spread from whatever has touched the water.
      vec2 rings(vec2 p){
        vec2 s = vec2(0.0);
        for (int i = 0; i < 10; i++) {
          float t = uTime - uRip[i].z;
          if (t > 4.0) continue;
          vec2 d = p - uRip[i].xy; float r = length(d), f = r - 0.2 - t * 2.2;
          if (f > 1.5) continue;
          s += d / max(r, 0.1) * sin(f * 5.2) * exp(-f * f * (f > 0.0 ? 4.0 : 0.55)) * uRip[i].w * (1.0 - t * 0.25) * smoothstep(0.0, 0.6, r);
        }
        return s;
      }
      void main(){
        float depth = vW.y - terrainH(vW.xz);
        if (depth < 0.0 || depth > uFloor.x) discard;
        vec2 p = vW.xz;
        float a = texture2D(uDetail, p*0.03 + uTime*vec2(0.008,0.005)).r;
        float b = texture2D(uDetail, p*0.047 - uTime*vec2(0.006,0.009)).r;
        vec3 dir = vW - cameraPosition; vec3 v = normalize(-dir);
        vec2 rg = length(p - uPlayer.xz) < 60.0 ? rings(p) : vec2(0.0);
        if (v.y < 0.0) {
          // Seen from below: the whole sky drawn together into a bright round window overhead, and beyond its rim a mirror of the deep.
          vec3 up = normalize(vec3((a - 0.5) * 0.8 + rg.x * 0.5, 1.0, (b - 0.5) * 0.8 + rg.y * 0.5));
          float ci = max(dot(up, -v), 0.0), k = 1.0 - 1.7689 * (1.0 - ci * ci);
          vec3 t = normalize(-1.33 * v + (sqrt(max(k, 0.0)) - 1.33 * ci) * up);
          vec3 open = toLin(mix(uHorizon, uZenith, smoothstep(0.0, 0.75, t.y))) * 1.15 + toLin(uGlow) * (pow(max(dot(t, uSunDir), 0.0), 260.0) * 9.0 + pow(max(dot(t, uSunDir), 0.0), 14.0) * 0.8);
          vec3 back = uDive.rgb * (0.35 + 0.5 * smoothstep(0.3, 0.8, a * 0.6 + b * 0.5));
          gl_FragColor = vec4(applyFog(mix(back, open, smoothstep(0.0, 0.22, k) * (1.0 - 0.5 * pow(1.0 - ci, 3.0))), dir), 1.0);
          return;
        }
        float close = 1.0 - smoothstep(20.0, 160.0, length(dir));
        vec2 fine = (vec2(texture2D(uDetail, p*0.19 + uTime*vec2(0.021,0.013)).r, texture2D(uDetail, p.yx*0.23 - uTime*vec2(0.017,0.024)).r) - 0.5) * 0.2 * close;
        vec3 n = normalize(vec3((a-0.5)*0.26 + rg.x * 0.55 + fine.x, 1.0, (b-0.5)*0.26 + rg.y * 0.55 + fine.y));
        float fr = 0.08 + 0.92*pow(1.0-max(dot(n,v),0.0), 4.0);
        vec3 r = reflect(-v,n);
        vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0,0.55,r.y));
        float day = 1.0 - uNight*0.75;
        // The deeper the water and the flatter one looks into it, the less comes back from the bottom.
        float thick = depth / max(v.y, 0.2), thru = exp(-thick * 2.3 / uFloor.y);
        // Round a swimmer it is clear enough to see the whole body.
        thru = max(thru, 0.62 * uWade * smoothstep(5.5, 1.0, length(p-uPlayer.xz)) * step(abs(uPlayer.y + 1.0 - vW.y), 4.0));
        float mirror = fr*mix(0.85, 0.5, uHot), veil = 1.0 - thru * (1.0 - mirror);
        vec3 deep = mix(uShoal * mix(vec3(0.5, 0.68, 0.66), vec3(1.0), uHot), uDeep * mix(vec3(0.62, 0.84, 0.84), vec3(1.0), uHot), smoothstep(0.0, uFloor.y * 0.8, depth))*mix(day, 1.0, uHot);
        vec3 c = (deep * (1.0 - thru) * (1.0 - mirror) + sky * mirror) / veil;
        // The suns' bath glows from below.
        c += vec3(1.0,0.6,0.2)*uHot*(0.1 + 0.16*smoothstep(0.25,0.95,a*0.6+b*0.5))*smoothstep(0.0,5.0,depth);
        c += uGlow*pow(max(dot(r,uSunDir),0.0), 220.0)*1.6/veil;
        c += vec3(0.9,0.95,0.85)*smoothstep(0.74,0.86,a+b*0.35)*0.05*day;
        float shore = smoothstep(0.55,0.0,depth + sin(uTime*0.9+a*9.0)*0.14);
        c = mix(c, vec3(0.94,0.97,0.92)*day, shore*0.65); veil = max(veil, shore * 0.7);
        // The rings round whoever moves in it, breaking into froth where they run together.
        float ring = length(rg);
        if (ring > 0.05) {
          float froth = texture2D(uDetail, p * 0.83 + rg * 0.12).r * 0.6 + texture2D(uDetail, p * 2.1 - rg * 0.2).r * 0.45;
          float foam = smoothstep(0.3, 1.15, ring) * smoothstep(0.42, 0.74, froth) + 0.16 * smoothstep(0.1, 0.8, ring);
          c += vec3(0.62) * day * foam; veil = max(veil, 0.6 * min(1.0, foam * 1.4));
        }
        // Far off nobody sees the bottom.
        gl_FragColor = vec4(applyFog(toLin(c),dir), smoothstep(0.0,0.3,depth)*mix(veil, 1.0, smoothstep(260.0, 900.0, length(dir))));
      }`,
  });
}

/** Two drifting decks of cloud around and beneath the island. */
export function makeCloudSea() {
  const g = new THREE.Group();
  const geo = new THREE.RingGeometry(1, 9000, 64, 8).rotateX(-Math.PI / 2);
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
        uniform sampler2D uDetail; uniform vec4 uL; uniform float uTime; varying vec3 vW;
        float cl(vec2 p){ return texture2D(uDetail,p*uL.y+uTime*vec2(0.0011,0.0006)).g*0.62 + texture2D(uDetail,p*uL.y*3.1-uTime*vec2(0.0013,0.0004)).g*0.38; }
        void main(){
          float gap = 30.0;
          if (max(abs(vW.x),abs(vW.z)) < ${(HALF - 4).toFixed(1)}) gap = vW.y - terrainH(vW.xz);
          // It does not fill the basin of the real sea.
          if (gap < 0.0 || length(vW.xz - vec2(${SEA.x.toFixed(1)}, ${SEA.z.toFixed(1)})) < ${(SEA.r + 16).toFixed(1)}) discard;
          float n = cl(vW.xz), n2 = cl(vW.xz + uSunDir.xz*26.0);
          float lit = clamp(0.62 + (n-n2)*4.2 + (n-0.5)*0.9, 0.0, 1.15);
          vec3 c = mix(mix(uZenith,uHorizon,0.55), uCloud, lit);
          float a = uL.z < 0.5 ? 1.0 : smoothstep(0.46,0.66,n)*uL.x;
          a *= smoothstep(0.0,16.0,gap + (n-0.5)*14.0);
          vec3 dir = vW-cameraPosition; float d=length(dir);
          gl_FragColor = vec4(mix(toLin(c), fogTint(dir/d), smoothstep(1100.0,7600.0,d)), a);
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
