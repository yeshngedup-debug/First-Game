import * as THREE from 'three';
import { clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { bareSword } from '../entities/humanoid';
import { MODELS, unpack } from '../world/models';
import { hdr, U } from '../world/materials';
import type { Vfx } from './vfx';

/** Half additive, half opaque, like every other effect. */
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const P = new THREE.Vector3();
const W = new THREE.Vector3();
const Q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const uniforms = () => ({ uC: { value: new THREE.Color() }, uK: { value: 0 }, uT: { value: 0 }, uSeed: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail });
type Fx = ReturnType<typeof uniforms>;
const HEAD = 'varying vec2 vU; uniform vec3 uC; uniform float uK, uT, uSeed, uTime; uniform sampler2D uDetail;';
const FLAT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const paint = (vertexShader: string, frag: string, more: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: uniforms(), vertexShader, fragmentShader: hdr(`${HEAD} ${frag}`, 2.2), ...more });
const on = (m: THREE.Object3D) => ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms as unknown as Fx;

/** Marks round a ring, as on the plate of a compass: strokes and notches that mean nothing in any script. */
const RINGS = `float line(float x, float w){ return smoothstep(w, w * 0.35, abs(x)); }
  float marks(vec2 p, float turn){ float d = length(p), a = atan(p.y, p.x), s = 0.0;
    s += line(d - 0.975, 0.012) + line(d - 0.945, 0.004) + line(d - 0.74, 0.006) + line(d - 0.7, 0.003) + line(d - 0.4, 0.007) + line(d - 0.36, 0.003);
    float a1 = a + turn, g = fract(a1 / 6.2832 * 28.0), i = floor(a1 / 6.2832 * 28.0), y = (d - 0.76) / 0.165;
    float row = floor(y * 3.0), fy = fract(y * 3.0), bit = fract(sin(i * 12.9 + row * 78.2) * 43758.5);
    s += step(0.0, y) * step(y, 1.0) * step(0.18, g) * step(g, 0.82) * step(0.3, fy) * step(fy, 0.68) * (bit > 0.45 ? 1.0 : step(abs(g - 0.5), 0.1));
    float a2 = a - turn * 1.6;
    for (int k = 0; k < 2; k++) { float q = a2 + float(k) * 0.3927, c = cos(mod(q, 0.7854) - 0.3927) * d; s += line(c - 0.645, 0.006) * step(0.4, d) * step(d, 0.71); }
    float g3 = fract((a2) / 6.2832 * 8.0) - 0.5; s += line(g3 * d * 0.785, 0.006) * step(0.1, d) * step(d, 0.36) + line(d - 0.1, 0.008);
    return s; }`;

/** Whatever a blow leaves on the blade, in the air and in the ground. */
export class StrokeFx {
  constructor(private v: Vfx) {}

  /** Fire along the edge, brighter the more is gathered in it. Hang it on a weapon and set its heat with `heat`. */
  static flame() {
    const rim: THREE.Vector2[] = [];
    for (let i = 0; i <= 22; i++) {
      const y = i / 22;
      rim.push(new THREE.Vector2(0.004 + 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, y * 0.94 + 0.06)), 0.7) * (1 - y * 0.42), 0.13 + y * 1.16));
    }
    const m = new THREE.Mesh(new THREE.LatheGeometry(rim, 14), paint(
      'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      `varying float vF; void main(){ float y = vU.y, n = texture2D(uDetail, vec2(vU.x * 2.0 + uSeed, y * 0.8 - uTime * 1.9)).r, n2 = texture2D(uDetail, vec2(vU.x * 3.0, y * 2.1 - uTime * 3.1)).r;
        float lick = smoothstep(1.05, 0.35, y + (0.75 - n) * 0.9) * smoothstep(0.0, 0.06, y), body = smoothstep(0.12, 0.9, vF) * (0.35 + n * n2 * 2.6);
        float a = body * lick * uK; if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), smoothstep(0.7, 1.0, vF) * 0.55 + n2 * 0.15) * a * 1.5, a * 0.4); }`));
    m.renderOrder = 7;
    m.frustumCulled = false;
    m.visible = false;
    return m;
  }
  heat(m: THREE.Mesh, color: string, k: number) {
    m.visible = k > 0.01;
    on(m).uC.value.copy(this.v.col(color));
    on(m).uK.value = k;
  }

  /** Threads of qi drawn in along a spiral to a point that may move. */
  gather(color: string, r: number, dur: number, at: (p: THREE.Vector3) => void, ends = 0.12) {
    const m = this.v.take('gather', () => {
      const n = 90;
      const seed: number[] = [], side: number[] = [], idx: number[] = [];
      for (let i = 0; i < n; i++) {
        const h = [i * 2.399963, Math.asin(((i * 0.618034) % 1) * 1.7 - 0.8), (i * 0.7548777) % 1, 0.55 + ((i * 0.5698403) % 1) * 0.6];
        for (const e of [0, 1]) for (const s of [-1, 1]) { seed.push(...h); side.push(s, e, 0); }
        idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(side, 3));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(seed, 4));
      g.setIndex(idx);
      const q = new THREE.Mesh(g, paint(`attribute vec4 aS; varying vec2 vU; varying float vL; uniform float uK, uT, uSeed;
        vec3 at(float t){ float a = aS.x + uSeed + t * 2.6 * aS.w, r = pow(1.0 - t, 1.35) * aS.w; float e = aS.y * (1.0 - t * 0.5); return vec3(cos(a) * cos(e), sin(e) + 0.12 * sin(t * 6.0 + aS.x), sin(a) * cos(e)) * r; }
        void main(){ float t = fract(aS.z + uT * (1.5 + aS.w)), tail = max(0.0, t - 0.2 * (0.4 + t)); vec3 h = at(t), b = at(tail), c = mix(b, h, position.y);
          vec4 w = modelMatrix * vec4(c, 1.0); vec3 d = mat3(modelMatrix) * (h - b), e = cameraPosition - w.xyz; vec3 s = normalize(cross(d, e) + vec3(1e-5)); w.xyz += s * position.x * (0.0015 + 0.0055 * position.y) * (0.6 + length(e) * 0.14);
          vU = vec2(position.x, position.y); vL = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.9, t); gl_Position = projectionMatrix * viewMatrix * w; }`,
        'varying float vL; void main(){ float a = (1.0 - abs(vU.x)) * vU.y * vL * uK; if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), vU.y * 0.55) * a * 1.7, a * 0.35); }'));
      q.frustumCulled = false;
      q.renderOrder = 7;
      return q;
    });
    const u = on(m);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.range(0, TAU);
    m.scale.setScalar(r);
    return this.v.run('gather', m, dur, (k, o) => {
      at(o.position);
      u.uT.value = k * dur;
      u.uK.value = smooth(0, 0.2, k) * smooth(1, 1 - ends, k);
    });
  }

  /** A line torn in the ground, running away along `yaw`. It glows, and cools. */
  scar(at: THREE.Vector3, yaw: number, len: number, w: number, color: string, run = 0.35, dur = 2.2) {
    const m = this.v.take('scar', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 36).rotateX(-Math.PI / 2).translate(0, 0, 0.5), paint(FLAT, `void main(){ float f = 1.0 - vU.y, x = (vU.x - 0.5) * 2.0;
          float n = texture2D(uDetail, vec2(f * 1.7 + uSeed, 0.2)).r - 0.5, n2 = texture2D(uDetail, vec2(f * 6.0, uSeed)).r - 0.5; float y = x + n * 0.55 + n2 * 0.3;
          float gone = smoothstep(uT - 0.02, uT - 0.12, f), slim = (1.0 - f * 0.75) * smoothstep(0.0, 0.04, f) * gone, half_ = 0.26 * slim * (0.6 + 1.4 * texture2D(uDetail, vec2(f * 3.0, 0.7 + uSeed)).r);
          float in0 = smoothstep(half_, half_ * 0.4, abs(y)) * step(0.001, slim), c = abs(texture2D(uDetail, vec2(x * 0.22, f * 1.6) + uSeed).r - 0.5), crack = smoothstep(0.03, 0.0, c) * smoothstep(0.95, 0.2, abs(y)) * slim;
          float heat = 1.0 - uK, front = smoothstep(uT - 0.25, uT - 0.05, f) * gone * step(uT, 1.05); float a = max(in0, crack * 0.8) * smoothstep(1.0, 0.8, uK), hot = (in0 * (0.5 + front * 2.2) + crack * 0.8) * heat * heat;
          if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(in0 * heat * 0.6 + front, 0.0, 1.0)) * hot * 1.5, a * (0.5 + 0.35 * uK)); }`, { polygonOffset: true, polygonOffsetFactor: -4 }));
      q.renderOrder = 3;
      q.frustumCulled = false;
      return q;
    });
    this.v.drape(m, at, yaw, w * 2, len);
    const u = on(m);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.next();
    this.v.run('scar', m, dur, (k) => {
      u.uT.value = (k * dur) / run * 1.15;
      u.uK.value = smooth(run * 0.6, dur, k * dur);
    });
  }

  /** Broken ground round a point: cracks that glow and cool. With `hand`, the print of a palm is pressed into the middle of it. */
  crater(at: THREE.Vector3, r: number, color: string, dur = 2.4, hand: number | null = null) {
    const m = this.v.take('crater', () => {
      const q = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 44, 9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, uniforms: { ...uniforms(), uHand: { value: 0 } }, vertexShader: FLAT,
        fragmentShader: hdr(`${HEAD} uniform float uHand; float seg(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - r; }
          float cell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(float(x), float(y)), h = fract(sin(vec2(dot(i + g, vec2(127.1, 311.7)), dot(i + g, vec2(269.5, 183.3)))) * 43758.5); float d = length(g + h - f); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); } return d2 - d1; }
          void main(){ vec2 p = (vU - 0.5) * 2.0; float d = length(p), a0 = atan(p.y, p.x); float n = texture2D(uDetail, p * 0.4 + uSeed).r; float reach = (0.62 + 0.38 * texture2D(uDetail, vec2(a0 * 0.5 + uSeed, 0.3)).r) * min(1.0, uT);
            float c = cell(vec2(a0 * 2.3 + n * 0.8, pow(d, 0.55) * 4.2) + uSeed * 40.0), crack = smoothstep(0.1 * (1.1 - d), 0.0, c) * smoothstep(reach, reach * 0.55, d);
            float heat = 1.0 - uK, print = 0.0, rim = 0.0;
            if (uHand > 0.5) { vec2 q = p * vec2(-1.55, 1.55); float s = min(seg(q, vec2(-0.02, 0.18), vec2(0.0, -0.12), 0.34), min(min(seg(q, vec2(-0.27, -0.3), vec2(-0.38, -0.82), 0.09), seg(q, vec2(-0.1, -0.36), vec2(-0.13, -1.02), 0.1)), min(min(seg(q, vec2(0.09, -0.36), vec2(0.13, -0.99), 0.095), seg(q, vec2(0.26, -0.28), vec2(0.37, -0.78), 0.082)), seg(q, vec2(0.28, 0.16), vec2(0.64, -0.2), 0.1))));
              print = smoothstep(0.02, -0.03, s); rim = smoothstep(0.07, 0.0, abs(s)); crack *= 1.0 - print * 0.6; }
            float a = clamp(crack + print * 0.8 + rim * 0.5 + smoothstep(0.5, 0.0, d) * 0.3 * (1.0 - uHand), 0.0, 1.0) * smoothstep(1.0, 0.75, uK) * smoothstep(1.0, 0.86, d); if (a < 0.01) discard;
            gl_FragColor = vec4(mix(uC, vec3(1.0), (crack * 0.4 + rim * 0.5) * heat) * (crack * 1.2 + rim * 1.6 + print * (0.35 + n * 0.5)) * heat * heat * 1.3, a * (0.55 + 0.25 * uK)); }`, 2.2),
      }));
      q.renderOrder = 3;
      q.frustumCulled = false;
      return q;
    });
    this.v.drape(m, at, hand ?? rnd.range(0, TAU), r, r);
    const u = on(m) as Fx & { uHand: { value: number } };
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.next();
    u.uHand.value = hand === null ? 0 : 1;
    this.v.run('crater', m, dur, (k) => {
      u.uT.value = (k * dur) / 0.16;
      u.uK.value = smooth(0.05, 1, k);
    });
  }

  /** A turning seal of light, facing along `face`. It writes itself, stands, and goes out. */
  sigil(at: THREE.Vector3, r: number, color: string, dur: number, face: THREE.Vector3 = UP, follow?: (p: THREE.Vector3) => void) {
    const m = this.v.take('sigil', () => {
      const q = new THREE.Mesh(new THREE.CircleGeometry(1, 64), paint(FLAT, `${RINGS} void main(){ vec2 p = (vU - 0.5) * 2.0; float d = length(p), a = atan(p.y, p.x); float s = marks(p, uT * 0.55 + uSeed), show = smoothstep(uK * 1.25 - 0.15, uK * 1.25 - 0.3, fract(a / 6.2832 + 0.5 + d * 0.35) * 0.75 + d * 0.2);
          show = 1.0 - smoothstep(uK * 1.3 - 0.12, uK * 1.3, fract(a / 6.2832 + 0.5) * 0.55 + d * 0.45); float n = texture2D(uDetail, p * 0.5 + uTime * 0.03).r, wash = (0.05 + 0.16 * n * d) * smoothstep(1.0, 0.9, d);
          float edge = smoothstep(0.1, 0.0, abs(uK * 1.3 - 0.06 - fract(a / 6.2832 + 0.5) * 0.55 - d * 0.45)) * step(uK, 0.98); float v = (s * (0.75 + 0.6 * n) + wash + edge * s) * show * step(d, 1.0); if (v < 0.006) discard;
          gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(s, 0.0, 1.0) * 0.4) * v * 1.35, min(0.7, v * 0.4)); }`));
      q.renderOrder = 6;
      q.frustumCulled = false;
      return q;
    });
    const u = on(m);
    m.position.copy(at);
    m.quaternion.setFromUnitVectors(P.set(0, 0, 1), W.copy(face).normalize());
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.range(0, TAU);
    return this.v.run('sigil', m, dur, (k, o) => {
      const t = k * dur;
      follow?.(o.position);
      u.uT.value = t;
      u.uK.value = smooth(0, Math.min(0.4, dur * 0.35), t) * smooth(dur, dur - 0.3, t);
      o.scale.setScalar(r * (0.86 + 0.14 * smooth(0, 0.4, t)));
    });
  }

  /** The great crescent of sword qi, for `Vfx.shot`: a blade of light that drags long torn threads behind it. */
  static crescent() {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const [nu, nv] = [40, 10];
    // It leans back, its edge high and its threads low, so that whoever sent it sees all of it. A second, smaller one runs inside.
    const [lc, ls] = [Math.cos(0.72), Math.sin(0.72)];
    for (const [tilt, size, deep] of [[0, 1, 1], [0.16, 0.66, 0.7]]) {
      const base = pos.length / 3;
      const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const [u, v] = [(i / nu) * 2 - 1, j / nv];
        const a = u * 1.32;
        const [x, z] = [Math.sin(a) * size, (Math.cos(a) - 0.62) * size - v * deep * (0.25 + 0.95 * (1 - u * u))];
        const y = -0.1 * v * (1 - u * u);
        const [px, py] = [x * c - y * s, x * s + y * c];
        pos.push(px, py * lc + z * ls, z * lc - py * ls);
        uv.push(i / nu, v);
        if (i < nu && j < nv) idx.push(base + i * (nv + 1) + j, base + (i + 1) * (nv + 1) + j, base + i * (nv + 1) + j + 1, base + (i + 1) * (nv + 1) + j, base + (i + 1) * (nv + 1) + j + 1, base + i * (nv + 1) + j + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, paint(FLAT, `void main(){ float e = abs(vU.x - 0.5) * 2.0, tip = smoothstep(1.0, 0.55, e), v = vU.y; float n = texture2D(uDetail, vec2(vU.x * 2.6, v * 0.35 + uTime * 1.5)).r, n2 = texture2D(uDetail, vec2(vU.x * 7.0, v * 0.5 + uTime * 2.6)).r;
        float edge = smoothstep(0.16, 0.0, v) * smoothstep(1.02, 0.9, e), body = pow(max(0.0001, 1.0 - v), 1.5) * smoothstep(v * 0.75, v * 0.75 + 0.3, n * 0.75 + n2 * 0.4) * tip;
        float a = clamp(edge * 1.4 + body * (0.55 + 0.6 * n2), 0.0, 1.0); if (a < 0.01) discard; vec3 c = mix(uC * uC * 1.1, uC, body); gl_FragColor = vec4(mix(c, vec3(1.0), edge * 0.9 + smoothstep(0.65, 0.9, n2 * body) * 0.4) * a * 1.7, a * 0.6); }`));
    m.renderOrder = 6;
    m.frustumCulled = false;
    return m;
  }

  /** A sword of light: a clear blade with a burning outline, and behind the pommel the thread it draws through the air. */
  static sword() {
    const m = bareSword();
    const mat = paint(
      'varying vec2 vU; varying float vF, vY; void main(){ vU = uv; vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      `varying float vF, vY; void main(){ float f = 1.0 - vF, run = smoothstep(0.1, 0.0, abs(fract(vY * 0.8 - uTime * 0.9) - 0.5)) * 0.5; float a = clamp(0.55 + 0.6 * f + run, 0.0, 1.0) * uK; if (a < 0.01) discard;
        gl_FragColor = vec4(mix(uC * (0.55 + 0.35 * vF), vec3(1.0), clamp(pow(f, 1.6) * 0.9 + run, 0.0, 1.0)) * a * 1.25, a * 0.92); }`, { depthWrite: true, side: THREE.FrontSide });
    const body = new THREE.Mesh(m.geometry, mat);
    body.renderOrder = 6;
    body.frustumCulled = false;
    const w: number[] = [];
    // Two crossed leaves of light, narrow at the blade and gone at the end.
    for (const a of [0, Math.PI / 2]) for (const [x, y] of [[-1, 1.02], [1, 1.02], [0.55, -2.4], [-1, 1.02], [0.55, -2.4], [-0.55, -2.4]]) w.push(Math.cos(a) * x * 0.075, y, Math.sin(a) * x * 0.075);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(w, 3));
    const uv: number[] = [];
    for (let i = 0; i < 2; i++) uv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const tail = new THREE.Mesh(g, paint(FLAT, `void main(){ float x = 1.0 - abs(vU.x - 0.5) * 2.0, n = texture2D(uDetail, vec2(vU.x * 0.5, vU.y * 0.7 + uTime * 2.2)).r; float a = pow(max(0.0001, x), 2.2) * pow(max(0.0001, vU.y), 1.6) * (0.35 + n) * uK; if (a < 0.008) discard;
        gl_FragColor = vec4(mix(uC, vec3(1.0), pow(max(0.0001, x), 6.0) * 0.6) * a * 1.4, a * 0.3); }`));
    tail.renderOrder = 7;
    tail.frustumCulled = false;
    body.add(tail);
    return body;
  }
  /** `k`: how bright the blade is; `tail`: how much light it trails. */
  shine(sword: THREE.Object3D, c: string, k = 1, tail = 0.8) {
    for (const [o, q] of [[sword, k], [sword.children[0], tail]] as const) {
      on(o).uC.value.copy(this.v.col(c));
      on(o).uK.value = q;
    }
    sword.children[0].visible = tail > 0.01;
  }

  /** Swords written out of a seal in the air. They hang there with their points down, and then they come. */
  rain(at: THREE.Vector3, r: number, n: number, color: string, wait: number, land: (p: THREE.Vector3, i: number) => void) {
    const HIGH = 8.2;
    const top = new THREE.Vector3(at.x, at.y + HIGH, at.z);
    this.sigil(top, r * 1.35, color, wait + 0.95, W.set(0, -1, 0).clone());
    const SPAN = 0.62, LONG = wait + SPAN + 1.15;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963, d = Math.sqrt((i + 0.5) / n) * r;
      const x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
      const y = this.v.floor(x, z, at.y + 2);
      const m = this.v.take('fall', () => StrokeFx.sword());
      const go = wait + ((i * 7) % n) / n * SPAN;
      const [rx, rz] = [rnd.range(-0.15, 0.15), rnd.range(-0.15, 0.15)];
      let hit = false;
      this.v.run('fall', m, LONG, (k, o) => {
        const t = k * LONG;
        const born = smooth(0.12 + (i / n) * wait * 0.5, 0.32 + (i / n) * wait * 0.5, t);
        // A breath upwards before it is let go.
        const pull = smooth(go - 0.16, go, t) * 0.7, f = clamp((t - go) / 0.17), out = smooth(LONG - 0.25, LONG, t);
        const start = at.y + HIGH + 0.4 - born * 1.9 + Math.sin(t * 7 + i) * 0.05 + pull;
        o.visible = born > 0 && out < 1;
        this.shine(o, color, born * (1 - out) * (f < 1 ? 1 : 0.95), f > 0 && f < 1 ? 1.2 : 0.25 * born * (1 - f));
        o.children[0].scale.y = f > 0 && f < 1 ? 2 : 0.6;
        o.scale.set(2.5, 2.2, 2.5).multiplyScalar(0.4 + 0.6 * born);
        o.rotation.set(Math.PI + rx * f, a, rz * f);
        // The point is a sword's length below the hilt.
        o.position.set(x, lerp(start, y + 1.45, f * f), z);
        if (f >= 1 && !hit) {
          hit = true;
          land(new THREE.Vector3(x, y, z), i);
        }
      });
    }
  }

  /** Until it has been fetched, a plain golden boulder stands in for it. */
  private hand: THREE.BufferGeometry = new THREE.SphereGeometry(1, 24, 16).scale(0.6, 0.2, 1);
  async bring() {
    try {
      (await unpack(MODELS['../assets/hand.glb'])).traverse((o) => {
        if ((o as THREE.Mesh).isMesh) this.hand = (o as THREE.Mesh).geometry;
      });
    } catch (e) {
      console.warn('The golden hand could not be read, a plain one takes its place', e);
    }
  }
  /** The golden hand of heaven. It forms in the clouds with its fingers raised, leans over, and comes down flat. Lands after `at_` seconds. */
  palm(at: THREE.Vector3, yaw: number, size: number, color: string, at_: number, land: () => void) {
    const m = this.v.take('hand', () => {
      const vert = 'varying vec3 vN, vW, vP; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
      const body = new THREE.Mesh(this.hand, new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, depthWrite: true, uniforms: { ...uniforms(), uSun: U.uSunDir }, vertexShader: vert,
        fragmentShader: hdr(`${HEAD} varying vec3 vN, vW, vP; uniform vec3 uSun; void main(){ vec3 e = normalize(cameraPosition - vW), n = normalize(vN); float f = 1.0 - max(0.0, dot(n, e)), wrist = smoothstep(-1.02, -0.45, vP.z), t1 = texture2D(uDetail, vP.xz * 0.9 + vec2(0.0, -uTime * 0.12)).r;
            float show = smoothstep(0.0, 0.35, uK * 1.5 - (1.0 - (vP.z + 1.0) * 0.5) * 0.55 - (t1 - 0.4) * 0.7) * smoothstep(0.0, 0.3, wrist - (1.0 - wrist) * t1); if (show < 0.02) discard;
            // Cast in gold: dark in its folds, bright along its edges, and a light that runs from the wrist to the fingertips.
            vec3 key = normalize(vec3(-0.35, 0.9, 0.0) + e * 0.35); float lit = pow(max(0.0001, 0.5 + 0.5 * dot(n, key)), 2.0), spec = pow(max(0.0, dot(reflect(-key, n), e)), 34.0), run = smoothstep(0.16, 0.0, abs(fract(vP.z * 0.45 - uTime * 0.7) - 0.5));
            // Whoever looks into the wrist sees nothing but light.
            float dawn = smoothstep(-0.25, -0.95, vP.z); if (!gl_FrontFacing) { gl_FragColor = vec4(mix(uC, vec3(1.0, 0.93, 0.7), 0.45 + 0.3 * t1) * show, show * 0.85); return; }
            vec3 c = mix(uC * uC * vec3(0.26, 0.15, 0.10), uC * 0.62, lit) + vec3(1.0, 0.86, 0.5) * (pow(max(0.0001, f), 3.0) * 1.1 + spec * 0.55 + run * 0.16 * (0.4 + t1)); c = mix(c, mix(uC, vec3(1.0, 0.93, 0.7), 0.5), dawn * 0.85); gl_FragColor = vec4(c * show, show * 0.97); }`, 1.7),
      }));
      const halo = new THREE.Mesh(this.hand, new THREE.ShaderMaterial({
        ...OVER, side: THREE.BackSide, uniforms: uniforms(), vertexShader: vert.replace('vec4(position, 1.0); vW', 'vec4(position + normal * 0.045, 1.0); vW'),
        fragmentShader: hdr(`${HEAD} varying vec3 vN, vW, vP; void main(){ float f = abs(dot(normalize(vN), normalize(cameraPosition - vW))), n = texture2D(uDetail, vP.xz * 1.4 - uTime * 0.2).r, a = pow(max(0.0001, f), 1.4) * (0.25 + n * 0.6) * uK * smoothstep(-0.95, -0.5, vP.z); if (a < 0.01) discard; gl_FragColor = vec4(uC * a * 1.3, a * 0.2); }`, 2.2),
      }));
      const g = new THREE.Group();
      g.add(body, halo);
      body.renderOrder = 6;
      halo.renderOrder = 7;
      body.frustumCulled = halo.frustumCulled = false;
      return g;
    });
    for (const c of m.children) on(c).uC.value.copy(this.v.col(color));
    const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
    const LONG = at_ + 1.15;
    let hit = false;
    return this.v.run('hand', m, LONG, (k, o) => {
      const t = k * LONG;
      const form = smooth(0, at_ * 0.6, t), drop = clamp((t - at_ * 0.68) / (at_ * 0.32)), fall = drop * drop * drop, gone = smooth(at_ + 0.16, LONG - 0.2, t);
      for (const c of m.children) on(c).uK.value = form * (1 - gone);
      // Fingers to the sky at first, the palm towards the enemy; flat by the time it meets the ground, which it sinks into a little.
      const lean = lerp(-1.02 - 0.12 * smooth(at_ * 0.4, at_ * 0.68, t), 0, fall);
      const s = size * (0.55 + 0.45 * form) * (1 + gone * 0.08);
      const back = lerp(0.2, 0, fall) * size, high = lerp(size * 0.92 + form * 1.2, size * 0.1, fall);
      o.rotation.set(lean, yaw, 0, 'YXZ');
      o.position.set(at.x - dx * back, at.y + high, at.z - dz * back);
      o.scale.set(s, s * (1 - gone * 0.7), s);
      if (drop >= 1 && !hit) {
        hit = true;
        land();
      }
    });
  }

  /** Dust and air pushed out along the ground. */
  gust(at: THREE.Vector3, r: number, color = '#d9d2bd', n = 26) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd.range(-0.1, 0.1), s = r * rnd.range(2, 3.4);
      this.v.puff(at.x + Math.cos(a) * 0.4, at.y + 0.2, at.z + Math.sin(a) * 0.4, Math.cos(a) * s, rnd.range(0.2, 1.2), Math.sin(a) * s, color, rnd.range(0.5, 1.1) * (0.6 + 0.4 * r), rnd.range(0.5, 1), 3);
    }
  }

  /** Forked lightning. The path is broken in the middle again and again, as the real one is. */
  bolt(from: THREE.Vector3, to: THREE.Vector3, color: string, w = 0.5, dur = 0.32) {
    const SEG = 32, FORK = 10, FORKS = 4, N = SEG + 1 + FORKS * (FORK + 1);
    const m = this.v.take('bolt', () => {
      const g = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['aDir', 3], ['aE', 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(N * 2 * size), size));
      const idx: number[] = [];
      const strip = (base: number, n: number) => { for (let i = 0; i < n; i++) { const q = (base + i) * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } };
      strip(0, SEG);
      for (let f = 0; f < FORKS; f++) strip(SEG + 1 + f * (FORK + 1), FORK);
      g.setIndex(idx);
      const q = new THREE.Mesh(g, paint('attribute vec3 aDir, aE; varying vec2 vU; varying float vA; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vec3 s = normalize(cross(aDir, cameraPosition - p.xyz) + vec3(1e-5)); p.xyz += s * aE.x * aE.y; vU = vec2(aE.x, aE.z); vA = min(1.0, aE.y * 6.0); gl_Position = projectionMatrix * viewMatrix * p; }',
        `varying float vA; void main(){ float d = abs(vU.x), n = texture2D(uDetail, vec2(vU.y * 3.0 + uSeed, uTime * 3.0)).r; float beat = 0.55 + 0.45 * step(0.35, fract(uK * 3.0 + 0.6)), live = pow(max(0.0001, 1.0 - uK), 0.8) * beat * smoothstep(uK * 9.0 + 0.02, uK * 9.0 - 0.1, vU.y * 0.5);
          float core = smoothstep(0.17, 0.05, d), halo = pow(max(0.0001, 1.0 - d), 3.2) * (0.3 + 0.35 * n); float a = (core + halo) * live * vA; if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), core * 0.92) * a * 2.1, a * 0.45); }`));
      q.frustumCulled = false;
      q.renderOrder = 7;
      return q;
    });
    const g = (m as THREE.Mesh).geometry;
    const [pos, dir, ext] = ['position', 'aDir', 'aE'].map((n) => g.attributes[n] as THREE.BufferAttribute);
    const path = (a: THREE.Vector3, b: THREE.Vector3, n: number, rough: number) => {
      const p = Array.from({ length: n + 1 }, () => new THREE.Vector3());
      p[0].copy(a);
      p[n].copy(b);
      const go = (i: number, j: number, r: number) => {
        if (j - i < 2) return;
        const h = (i + j) >> 1, t = (h - i) / (j - i);
        p[h].lerpVectors(p[i], p[j], t).add(P.set(rnd.range(-r, r), rnd.range(-r, r) * 0.35, rnd.range(-r, r)));
        go(i, h, r * 0.56);
        go(h, j, r * 0.56);
      };
      go(0, n, rough);
      return p;
    };
    const lay = (p: THREE.Vector3[], base: number, wide: (t: number) => number, t0: number, t1: number) => p.forEach((q, i) => {
      const t = i / (p.length - 1);
      P.copy(p[Math.min(i + 1, p.length - 1)]).sub(p[Math.max(i - 1, 0)]).normalize();
      for (const s of [0, 1]) {
        const k = (base + i) * 2 + s;
        pos.setXYZ(k, q.x, q.y, q.z);
        dir.setXYZ(k, P.x, P.y, P.z);
        ext.setXYZ(k, s * 2 - 1, wide(t), lerp(t0, t1, t));
      }
    });
    const len = from.distanceTo(to);
    const main = path(from, to, SEG, len * 0.085);
    lay(main, 0, (t) => w * (0.85 + 0.5 * t), 0, 1);
    for (let f = 0; f < FORKS; f++) {
      const i = Math.floor(rnd.range(4, SEG - 6)), l = len * rnd.range(0.12, 0.3);
      W.copy(to).sub(from).normalize().multiplyScalar(l * 0.8);
      const end = main[i].clone().add(W).add(P.set(rnd.range(-l, l), rnd.range(-l, l) * 0.3, rnd.range(-l, l)).multiplyScalar(0.7));
      lay(path(main[i].clone(), end, FORK, l * 0.16), SEG + 1 + f * (FORK + 1), (t) => w * 0.55 * (1 - t), i / SEG, i / SEG + 0.25);
    }
    pos.needsUpdate = dir.needsUpdate = ext.needsUpdate = true;
    const u = on(m);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.next();
    this.v.run('bolt', m, dur, (k) => (u.uK.value = k));
  }

  /** The flash of steel meeting something: a star of four long rays, there and gone. */
  star(at: THREE.Vector3, r: number, color: string, dur = 0.2) {
    const m = this.v.take('star', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint(`varying vec2 vU; uniform float uK, uSeed; void main(){ vU = uv; float a = uSeed, r = length(modelMatrix[0].xyz) * (0.55 + 0.6 * sqrt(uK)); vec2 p = position.xy * r; p = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
          vec4 c = viewMatrix * modelMatrix[3]; c.xy += p; c.z += 0.5; gl_Position = projectionMatrix * c; }`,
        `void main(){ vec2 p = abs(vU - 0.5) * 2.0; float d = length(p), thin = 0.022 * (1.0 - uK * 0.8); float ray = max(smoothstep(thin * (1.0 - p.x) + 0.001, 0.0, p.y) * pow(max(0.0001, 1.0 - p.x), 1.4), smoothstep(thin * (1.0 - p.y) + 0.001, 0.0, p.x) * pow(max(0.0001, 1.0 - p.y), 1.4));
          float core = pow(max(0.0001, 1.0 - d * 2.4), 2.5), a = (ray + core + pow(max(0.0001, 1.0 - d), 4.0) * 0.35) * smoothstep(1.0, 0.35, uK); if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(ray * 0.7 + core, 0.0, 1.0)) * a * 1.9, a * 0.4); }`));
      q.frustumCulled = false;
      q.renderOrder = 9;
      return q;
    });
    m.position.copy(at);
    m.scale.setScalar(r);
    const u = on(m);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.range(-0.5, 0.5);
    this.v.run('star', m, dur, (k) => (u.uK.value = k));
  }

  /** A cut left in the air where somebody was struck. */
  gash(at: THREE.Vector3, dir: THREE.Vector3, len: number, color: string, dur = 0.24) {
    const m = this.v.take('gash', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint(`varying vec2 vU; uniform float uK; void main(){ vU = uv; vec4 c = viewMatrix * modelMatrix[3]; vec2 x = normalize((viewMatrix * vec4(modelMatrix[0].xyz, 0.0)).xy + vec2(1e-5, 0.0)); float l = length(modelMatrix[0].xyz), w = length(modelMatrix[1].xyz);
          vec2 p = x * position.x * l * (0.45 + 0.75 * sqrt(uK)) + vec2(-x.y, x.x) * position.y * w * (1.0 - uK * 0.85); c.xy += p; c.z += 0.6; gl_Position = projectionMatrix * c; }`,
        'void main(){ float x = abs(vU.x - 0.5) * 2.0, y = abs(vU.y - 0.5) * 2.0, h = 1.0 - x; float core = smoothstep(h * 0.5, h * 0.14, y) * step(0.001, h), glow = pow(max(0.0001, h), 1.5) * pow(max(0.0001, 1.0 - y), 3.0) * 0.55; float a = (core + glow) * smoothstep(1.0, 0.55, uK); if (a < 0.01) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), core * 0.75) * a * 1.5, a * 0.5); }'));
      q.frustumCulled = false;
      q.renderOrder = 8;
      return q;
    });
    m.position.copy(at);
    m.quaternion.copy(Q.setFromUnitVectors(P.set(1, 0, 0), W.copy(dir).normalize()));
    m.scale.set(len, len * 0.11, 1);
    const u = on(m);
    u.uC.value.copy(this.v.col(color));
    this.v.run('gash', m, dur, (k) => (u.uK.value = k));
  }
}
