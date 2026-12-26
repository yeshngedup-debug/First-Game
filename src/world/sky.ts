import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { damp, lerp, smooth } from '../core/math';
import { hdr, U } from './materials';

type RGB = [number, number, number];
interface Key {
  t: number;
  zenith: RGB;
  horizon: RGB;
  glow: RGB;
  cloud: RGB;
  sun: RGB;
  sunI: number;
  hemiS: RGB;
  hemiG: RGB;
  hemiI: number;
}
const h = (s: string): RGB => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const key = (t: number, zenith: string, horizon: string, glow: string, cloud: string, sun: string, sunI: number, hemiS: string, hemiG: string, hemiI: number): Key => ({
  t, zenith: h(zenith), horizon: h(horizon), glow: h(glow), cloud: h(cloud), sun: h(sun), sunI, hemiS: h(hemiS), hemiG: h(hemiG), hemiI,
});
const KEYS: Key[] = [
  key(0.0, '#10204a', '#34567a', '#6a8cb0', '#5a7492', '#a9c8ff', 1.7, '#7f9fd8', '#3a485c', 1.7),
  key(0.2, '#1f3358', '#61738c', '#c98d6e', '#7d8ba4', '#c6b8d8', 1.6, '#93a6cc', '#4a4c54', 1.75),
  key(0.27, '#4f8fbd', '#f0cfb0', '#ffc27a', '#fbe3cc', '#ffcb94', 2.7, '#c2d4ea', '#8a7c62', 1.55),
  key(0.36, '#3d8ed0', '#cfe8ee', '#fff3d2', '#ffffff', '#fff1d6', 3.6, '#cbe5fa', '#98936a', 1.75),
  key(0.6, '#3a87c8', '#d3e8e6', '#fff0c6', '#fffdf5', '#ffefcd', 3.6, '#c8e1f5', '#98926a', 1.75),
  key(0.7, '#4d6f96', '#eab987', '#ff9e58', '#f5cda5', '#ffae68', 2.6, '#b7b8d0', '#7d6450', 1.4),
  key(0.77, '#28365a', '#8c6d7c', '#e37e5c', '#8a7d96', '#d6adb4', 1.7, '#9a9cc4', '#5a4e54', 1.75),
  key(0.84, '#10204a', '#34567a', '#6a8cb0', '#5a7492', '#a9c8ff', 1.7, '#7f9fd8', '#3a485c', 1.7),
  key(1.0, '#10204a', '#34567a', '#6a8cb0', '#5a7492', '#a9c8ff', 1.7, '#7f9fd8', '#3a485c', 1.7),
];
const DOOM = key(0, '#23060f', '#7c2024', '#ff4a2a', '#8c3a34', '#ff8a6a', 1.9, '#b06070', '#40201c', 1.3);
export const DAY_LENGTH = 780;
/** How much stronger the sun is, and how much weaker the sky, than the colours above were first chosen for: deeper shade, more shape. */
const SUN_K = 1.5;
const SHADE_K = 0.66;
/** The least light there is under an open sky: as much as a clear midnight has. */
const LEAST = 1.58;

/**
 * The air of each outer land: the colour the distance takes, how strongly, how much sun gets through, how thick the haze is,
 * and how much of a storm hangs over it. Above `top` metres (230 unless said) one stands clear of it.
 */
export const AIR: Record<string, { tint: RGB; k: number; sun: number; haze: number; storm?: number; top?: number }> = {
  marsh: { tint: h('#4e6270'), k: 0.5, sun: 0.8, haze: 1.35, storm: 0.62 },
  ghost: { tint: h('#7a4656'), k: 0.62, sun: 0.55, haze: 1.5 },
  sun: { tint: h('#ffd58c'), k: 0.34, sun: 1.06, haze: 1.05 },
  sand: { tint: h('#f3d3a0'), k: 0.42, sun: 1.05, haze: 1.2 },
  blade: { tint: h('#93a3ac'), k: 0.42, sun: 0.82, haze: 1.3 },
  heaven: { tint: h('#dbe9f7'), k: 0.2, sun: 1, haze: 0.8 },
  peach: { tint: h('#ffe3e6'), k: 0.24, sun: 1.02, haze: 1.1 },
  jade: { tint: h('#dff3ea'), k: 0.16, sun: 1.04, haze: 0.95 },
  roof: { tint: h('#e4effa'), k: 0.24, sun: 1.02, haze: 0.85, top: 640 },
  abyss: { tint: h('#7c3c2e'), k: 0.58, sun: 0.62, haze: 1.5, storm: 0.22, top: 460 },
  sea: { tint: h('#cdeef2'), k: 0.22, sun: 1.06, haze: 0.8 },
  azure: { tint: h('#cfe6ec'), k: 0.24, sun: 1, haze: 1.15, top: 330 },
  elder: { tint: h('#86b394'), k: 0.42, sun: 0.82, haze: 1.55 },
  gorge: { tint: h('#e2f0f0'), k: 0.2, sun: 1.02, haze: 1.1, top: 380 },
  aurora: { tint: h('#b7d3ee'), k: 0.36, sun: 0.9, haze: 1.1, top: 300 },
};
export class Sky {
  group = new THREE.Group();
  /** What the land underfoot does to the light. Eased towards by `breathe`. */
  private air = { tint: [1, 1, 1] as RGB, k: 0, sun: 1, haze: 1, storm: 0 };
  /** `felt` says how strongly each land with weather of its own is felt here, 0 to 1. */
  breathe(felt: Record<string, number>, dt: number) {
    const to = { tint: [0, 0, 0] as RGB, k: 0, sun: 1, haze: 1, storm: 0 };
    let all = 0;
    for (const id in felt) {
      const q = AIR[id];
      const w = felt[id];
      if (!q || w <= 0) continue;
      all += w;
      for (let i = 0; i < 3; i++) to.tint[i] += q.tint[i] * w;
      to.k += q.k * w;
      to.sun += (q.sun - 1) * w;
      to.haze += (q.haze - 1) * w;
      to.storm += (q.storm ?? 0) * w;
    }
    const a = this.air;
    const s = 1 - Math.exp(-1.1 * dt);
    if (all > 0.02) for (let i = 0; i < 3; i++) a.tint[i] = lerp(a.tint[i], to.tint[i] / all, a.k < 0.02 ? 1 : s);
    for (const f of ['k', 'sun', 'haze', 'storm'] as const) a[f] = lerp(a[f], to[f], s);
  }
  /** Two shadow maps, near and far, laid out afresh each frame round what the eye can see. */
  sun = new SunLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  /** 0..1, noon at 0.5. */
  time = 0.34;
  /** Red invasion sky, 0..1. */
  doom = 0;
  doomTarget = 0;
  /** The same red, over whoever Heaven hunts and those close by. */
  wrath = 0;
  /** Storm darkness for tribulations. */
  storm = 0;
  stormTarget = 0;
  /** How brightly the northern lights burn on a clear night, 0 to 1. */
  aurora = 0;
  /** How much of the ground about is snow, which throws the light of the sky back up. */
  snow = 0;
  /** Brief white-out from lightning. */
  flash = 0;
  private dome: THREE.Mesh;
  /** From the land towards the light. It moves in small steps, so shadows hold still in between. */
  light = new THREE.Vector3(0, 1, 0);
  private lightTo = new THREE.Vector3();

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uStorm: { value: 0 }, uMoon: { value: new THREE.Vector3(-0.5, 0.42, -0.75).normalize() }, uAurora: { value: 0 }, uFlashS: { value: 0 } } as unknown as Record<string, THREE.IUniform>,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: hdr(`uniform vec3 uZenith,uHorizon,uGlow,uCloud,uSunDir,uMoon; uniform float uTime,uNight,uDoom,uStorm,uFlashS,uAurora; uniform sampler2D uDetail; varying vec3 vD;
        // Heaped clouds standing on the horizon. Longitude wraps on whole tiles, so there is no seam.
        float heap(vec2 p){ return textureLod(uDetail, p, 0.0).g*0.6 + textureLod(uDetail, p*vec2(3.0,2.7)+0.3, 0.0).g*0.27 + textureLod(uDetail, p*vec2(4.0,3.6)+0.7, 0.0).r*0.13; }
        float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        // One fold of the northern lights over a spot of the sky: a bright hem that wanders, and rays that stand on it.
        float fold(vec2 p, float t){
          vec2 w = p + 0.55 * (textureLod(uDetail, p * 0.045 + t * vec2(0.0021, 0.0013), 1.0).rg - 0.5) * vec2(3.4, 3.4);
          float a = textureLod(uDetail, w * vec2(0.05, 0.021) + t * vec2(0.0011, 0.0), 1.5).g;
          float line = 1.0 - smoothstep(0.0, 0.05, abs(a - 0.5)), wide = 1.0 - smoothstep(0.0, 0.2, abs(a - 0.5));
          float ray = textureLod(uDetail, w * vec2(0.36, 0.29) + t * vec2(0.0045, 0.002), 0.0).r;
          float where = 0.3 + 0.7 * smoothstep(0.36, 0.56, textureLod(uDetail, p * 0.013 + t * 0.0008, 1.0).r);
          return (line * (0.35 + 1.1 * smoothstep(0.35, 0.75, ray)) + wide * 0.16) * where;
        }
        vec3 northern(vec3 n){
          if (n.y < 0.015) return vec3(0.0);
          vec3 sum = vec3(0.0);
          float grain = hs(gl_FragCoord.xy * 0.37);
          for (int i = 0; i < 22; i++) {
            float h = (float(i) + grain) / 22.0;
            vec2 p = n.xz / (n.y + 0.1) * (3.0 + 2.6 * h);
            // Sharp below, long and thin above; green at the hem, then teal, then violet.
            float a = smoothstep(0.0, 0.05, h) * exp(-h * 3.1);
            vec3 c = mix(vec3(0.12, 1.0, 0.42), vec3(0.1, 0.62, 0.86), smoothstep(0.1, 0.45, h));
            c = mix(c, vec3(0.62, 0.2, 0.86), smoothstep(0.4, 0.95, h));
            sum += c * a * fold(p, uTime);
          }
          return min(sum * 0.36, vec3(0.62, 0.95, 0.8)) * smoothstep(0.015, 0.2, n.y);
        }
        void main(){
          vec3 n = normalize(vD); float s = max(dot(n,uSunDir),0.0);
          vec3 hor = mix(uHorizon,uGlow,pow(s,5.0)*0.7);
          vec3 c = mix(hor,uZenith,pow(smoothstep(-0.02,0.8,n.y),0.62));
          c += uGlow*(pow(s,42.0)*0.35)*(1.0-uNight);
          c = mix(c, vec3(1.0,0.97,0.86), smoothstep(0.99930,0.99962,s)*(1.0-uNight)*(1.0-uStorm));
          // Stars and a large moon.
          if (uNight > 0.01 && n.y > 0.0) {
            vec2 g = n.xz/(n.y+0.35)*70.0; vec2 id=floor(g); float r=hs(id);
            float tw = 0.6+0.4*sin(uTime*2.0+r*60.0);
            c += vec3(0.9,0.95,1.0)*step(0.965,r)*smoothstep(0.32,0.0,length(fract(g)-0.5))*tw*uNight*smoothstep(0.03,0.3,n.y);
            float m = dot(n,uMoon);
            vec3 mc = vec3(0.98,0.96,0.86)*(0.86+0.14*texture2D(uDetail,n.xy*2.2).g);
            c += vec3(0.45,0.55,0.75)*pow(max(m,0.0),60.0)*0.55*uNight;
            c = mix(c, mix(mc, vec3(1.0,0.3,0.2), uDoom), smoothstep(0.9958,0.9963,m)*uNight);
          }
          float lights = uAurora * uNight * (1.0 - uStorm) * (1.0 - uDoom);
          if (lights > 0.01) c += northern(n) * lights;
          // Long brushed clouds.
          if (n.y > 0.01) {
            vec2 p = n.xz/(n.y+0.16);
            float a = texture2D(uDetail,p*vec2(0.10,0.17)+uTime*vec2(0.0012,0.0003)).g;
            float b = texture2D(uDetail,p*vec2(0.27,0.52)-uTime*vec2(0.0009,0.0)).r;
            float d = a*0.72+b*0.36 + uStorm*0.24 + uDoom*0.07;
            float k = smoothstep(0.50,0.74,d)*smoothstep(0.01,0.17,n.y);
            vec3 cc = mix(uCloud, uGlow, pow(s,3.0)*0.45)*mix(1.0,0.86,smoothstep(0.7,0.95,d));
            cc = mix(cc, vec3(0.13,0.13,0.2), uStorm*0.82);
            c = mix(c, cc, k*(0.78+0.2*uStorm));
          }
          if (n.y > -0.05 && n.y < 0.62) {
            vec2 q = vec2(atan(n.x,n.z)/6.28318*3.0 + uTime*0.00022, n.y*0.95);
            float h1 = heap(q);
            float floorY = 0.035 + 0.05*textureLod(uDetail, vec2(q.x*2.0, 0.37), 0.0).g;
            float body = h1 - 0.40 - max(0.0, n.y-floorY)*0.62;
            float k2 = smoothstep(0.0,0.075,body)*smoothstep(floorY-0.05,floorY+0.03,n.y);
            float up = clamp((heap(q+vec2(0.0,0.045))-h1)*-5.0+0.62, 0.0, 1.0);
            vec3 shade = mix(uHorizon,uZenith,0.42);
            vec3 cc = mix(shade, uCloud*1.04, up);
            cc = mix(cc, uGlow, pow(s,4.0)*0.5);
            cc = mix(cc, vec3(0.13,0.13,0.2), uStorm*0.82);
            c = mix(c, mix(cc, hor, smoothstep(0.16,0.0,n.y)*0.55), k2*0.94);
          }
          c = mix(c, c*vec3(0.34,0.36,0.48), uStorm*0.7) + uFlashS*vec3(0.75,0.8,1.0);
          gl_FragColor = vec4(c,1.0);
        }`),
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(100, 4), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 0.5;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 190;
    this.sun.shadow.bias = -0.00016;
    this.sun.shadow.normalBias = 0.07;
    this.group.add(this.dome, this.sun, this.hemi);
  }

  get isNight() {
    return this.time < 0.22 || this.time > 0.8;
  }

  update(dt: number) {
    this.time = (this.time + dt / DAY_LENGTH) % 1;
    this.doom = damp(this.doom, this.doomTarget, 0.7, dt);
    this.storm = damp(this.storm, this.stormTarget, 0.9, dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    const t = this.time;
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const k = smooth(a.t, b.t, t);
    const doom = Math.max(this.doom, this.wrath);
    const d = doom * 0.88;
    const mix = (f: 'zenith' | 'horizon' | 'glow' | 'cloud' | 'sun' | 'hemiS' | 'hemiG', out: THREE.Color) => {
      out.setRGB(
        lerp(lerp(a[f][0], b[f][0], k), DOOM[f][0], d),
        lerp(lerp(a[f][1], b[f][1], k), DOOM[f][1], d),
        lerp(lerp(a[f][2], b[f][2], k), DOOM[f][2], d),
      );
      return out;
    };
    const { air } = this;
    const st = Math.max(this.storm, air.storm);
    const dark = 1 - st * 0.55;
    mix('zenith', U.uZenith.value);
    mix('horizon', U.uHorizon.value).multiplyScalar(dark);
    mix('glow', U.uGlow.value).multiplyScalar(dark);
    mix('cloud', U.uCloud.value).multiplyScalar(dark);
    // The land's own colour gathers in the distance first, and least overhead. After dark there is less of it to see.
    const lum = 0.25 + 0.75 * (1 - Math.max(1 - smooth(0.2, 0.28, t), smooth(0.74, 0.83, t)));
    for (const [c, w] of [[U.uHorizon.value, 1], [U.uGlow.value, 0.75], [U.uCloud.value, 0.55], [U.uZenith.value, 0.42]] as const) {
      const q = air.k * w * (1 - d);
      c.setRGB(lerp(c.r, air.tint[0] * lum, q), lerp(c.g, air.tint[1] * lum, q), lerp(c.b, air.tint[2] * lum, q));
    }
    // The northern lights fall on snow and water too.
    const lights = this.aurora * (1 - smooth(0.2, 0.28, t) + smooth(0.74, 0.83, t)) * (1 - st) * (1 - d) * (0.8 + 0.2 * Math.sin(U.uTime.value * 0.21));
    U.uZenith.value.g += lights * 0.085;
    U.uZenith.value.b += lights * 0.045;
    U.uHorizon.value.g += lights * 0.06;
    U.uFogD.value = 0.00128 * air.haze;
    mix('sun', this.sun.color).convertSRGBToLinear();
    mix('hemiS', this.hemi.color).convertSRGBToLinear();
    mix('hemiG', this.hemi.groundColor).convertSRGBToLinear();
    const { color: over, groundColor: under } = this.hemi;
    under.setRGB(lerp(under.r, over.r * 0.62, this.snow), lerp(under.g, over.g * 0.72, this.snow), lerp(under.b, over.b * 0.84, this.snow));
    this.hemi.color.g *= 1 + lights * 0.35;
    this.hemi.color.r *= 1 - lights * 0.22;
    const night = Math.max(1 - smooth(0.2, 0.28, t), smooth(0.74, 0.83, t));
    // Sun and moon change places while neither casts any light to speak of.
    const swap = smooth(0, 0.3, Math.abs(night - 0.5));
    this.sun.intensity = (lerp(lerp(a.sunI, b.sunI, k), DOOM.sunI, d) * (1 - st * 0.72) * air.sun * (0.25 + 0.75 * swap) + this.flash * 5) * SUN_K;
    this.hemi.intensity = lerp(lerp(a.hemiI, b.hemiI, k), DOOM.hemiI, d) * (1 - st * 0.35) * 1.25 * lerp(1, air.sun, 0.4) * lerp(SHADE_K, 0.95, night);
    // The sun goes down behind hills long before the moon has any strength, and the lower it stands the less ground it reaches. The glow of the whole sky fills in, or dusk would be darker than midnight.
    const bright = (c: THREE.Color) => c.r * 0.21 + c.g * 0.72 + c.b * 0.07;
    const direct = this.sun.intensity * bright(this.sun.color) * this.light.y, glow = this.hemi.intensity * bright(this.hemi.color);
    const least = LEAST * (1 - d) * (1 - st * 0.45) * lerp(1, air.sun, 0.6) - direct * lerp(0.3, 0.82, smooth(0.2, 0.45, this.light.y));
    if (glow > 0 && glow < least) this.hemi.intensity *= least / glow;
    U.uNight.value = night;
    U.uDoom.value = doom;
    // The visual sun arcs; the light that casts shadows stays a little above the ground.
    const ang = ((t - 0.25) / 0.5) * Math.PI;
    const up = Math.sin(ang);
    U.uSunDir.value.set(Math.cos(ang) * 0.86, Math.max(up, -0.3) * 0.9 + 0.06, 0.42).normalize();
    if (night > 0.5) this.lightTo.set(-0.5, 0.75, -0.5);
    else this.lightTo.set(Math.cos(ang) * 0.8, Math.max(up, 0.2), 0.45);
    this.lightTo.normalize();
    if (this.lightTo.angleTo(this.light) > 0.0016) this.light.copy(this.lightTo);
    this.sun.position.copy(this.light);
    const near = this.sun.shadow.getCamera(0) as THREE.OrthographicCamera;
    U.uSunSpan.value = Math.max(50, near.far - near.near);
    U.uClear.value = 1 - st;
    const w = U.uTime.value;
    U.uVeil.value.set((w * 0.0016) % 1, (w * 0.0006) % 1, 0.62 * (1 - st) * (1 - night * 0.6), 0);
    const u = (this.dome.material as THREE.ShaderMaterial).uniforms;
    u.uStorm.value = st;
    u.uAurora.value = this.aurora;
    u.uFlashS.value = this.flash;
    U.uRim.value.copy(this.sun.color).multiplyScalar(0.35 + (this.sun.intensity / SUN_K) * 0.22);
  }
}
