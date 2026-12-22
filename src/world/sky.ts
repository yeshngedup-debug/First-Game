import * as THREE from 'three';
import { damp, lerp, smooth } from '../core/math';
import { U } from './materials';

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
  key(0.2, '#1f3358', '#61738c', '#c98d6e', '#7d8ba4', '#c6b8d8', 1.3, '#8ba0ca', '#43464f', 1.6),
  key(0.27, '#4f8fbd', '#f0cfb0', '#ffc27a', '#fbe3cc', '#ffcb94', 2.7, '#c2d4ea', '#8a7c62', 1.55),
  key(0.36, '#3d8ed0', '#cfe8ee', '#fff3d2', '#ffffff', '#fff1d6', 3.6, '#cbe5fa', '#98936a', 1.75),
  key(0.6, '#3a87c8', '#d3e8e6', '#fff0c6', '#fffdf5', '#ffefcd', 3.6, '#c8e1f5', '#98926a', 1.75),
  key(0.7, '#4d6f96', '#eab987', '#ff9e58', '#f5cda5', '#ffae68', 2.6, '#b7b8d0', '#7d6450', 1.4),
  key(0.77, '#28365a', '#8c6d7c', '#e37e5c', '#8a7d96', '#c9a4b8', 1.3, '#8890bc', '#48404a', 1.55),
  key(0.84, '#10204a', '#34567a', '#6a8cb0', '#5a7492', '#a9c8ff', 1.7, '#7f9fd8', '#3a485c', 1.7),
  key(1.0, '#10204a', '#34567a', '#6a8cb0', '#5a7492', '#a9c8ff', 1.7, '#7f9fd8', '#3a485c', 1.7),
];
const DOOM = key(0, '#23060f', '#7c2024', '#ff4a2a', '#8c3a34', '#ff8a6a', 1.9, '#b06070', '#40201c', 1.3);
export const DAY_LENGTH = 780;

export class Sky {
  group = new THREE.Group();
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  /** 0..1, noon at 0.5. */
  time = 0.34;
  /** Red invasion sky, 0..1. */
  doom = 0;
  doomTarget = 0;
  /** Storm darkness for tribulations. */
  storm = 0;
  stormTarget = 0;
  /** Brief white-out from lightning. */
  flash = 0;
  private dome: THREE.Mesh;
  private light = new THREE.Vector3();

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uStorm: { value: 0 }, uMoon: { value: new THREE.Vector3(-0.5, 0.42, -0.75).normalize() }, uFlashS: { value: 0 } } as unknown as Record<string, THREE.IUniform>,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform vec3 uZenith,uHorizon,uGlow,uCloud,uSunDir,uMoon; uniform float uTime,uNight,uDoom,uStorm,uFlashS; uniform sampler2D uDetail; varying vec3 vD;
        // Heaped clouds standing on the horizon. Longitude wraps on whole tiles, so there is no seam.
        float heap(vec2 p){ return textureLod(uDetail, p, 0.0).g*0.6 + textureLod(uDetail, p*vec2(3.0,2.7)+0.3, 0.0).g*0.27 + textureLod(uDetail, p*vec2(4.0,3.6)+0.7, 0.0).r*0.13; }
        float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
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
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(100, 4), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 0.5;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -36;
    cam.right = cam.top = 36;
    cam.near = 10;
    cam.far = 320;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.group.add(this.dome, this.sun, this.sun.target, this.hemi);
  }

  get isNight() {
    return this.time < 0.22 || this.time > 0.8;
  }

  update(dt: number, focus: THREE.Vector3) {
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
    const d = this.doom * 0.88;
    const mix = (f: 'zenith' | 'horizon' | 'glow' | 'cloud' | 'sun' | 'hemiS' | 'hemiG', out: THREE.Color) => {
      out.setRGB(
        lerp(lerp(a[f][0], b[f][0], k), DOOM[f][0], d),
        lerp(lerp(a[f][1], b[f][1], k), DOOM[f][1], d),
        lerp(lerp(a[f][2], b[f][2], k), DOOM[f][2], d),
      );
      return out;
    };
    const st = this.storm;
    const dark = 1 - st * 0.55;
    mix('zenith', U.uZenith.value);
    mix('horizon', U.uHorizon.value).multiplyScalar(dark);
    mix('glow', U.uGlow.value).multiplyScalar(dark);
    mix('cloud', U.uCloud.value).multiplyScalar(dark);
    mix('sun', this.sun.color).convertSRGBToLinear();
    mix('hemiS', this.hemi.color).convertSRGBToLinear();
    mix('hemiG', this.hemi.groundColor).convertSRGBToLinear();
    this.sun.intensity = lerp(lerp(a.sunI, b.sunI, k), DOOM.sunI, d) * (1 - st * 0.72) + this.flash * 5;
    this.hemi.intensity = lerp(lerp(a.hemiI, b.hemiI, k), DOOM.hemiI, d) * (1 - st * 0.35) * 1.25;
    const night = Math.max(1 - smooth(0.2, 0.28, t), smooth(0.74, 0.83, t));
    U.uNight.value = night;
    U.uDoom.value = this.doom;
    // The visual sun arcs; the shadow light never dips low enough to smear shadows.
    const ang = ((t - 0.25) / 0.5) * Math.PI;
    const up = Math.sin(ang);
    U.uSunDir.value.set(Math.cos(ang) * 0.86, Math.max(up, -0.3) * 0.9 + 0.06, 0.42).normalize();
    if (night > 0.5) this.light.set(-0.5, 0.75, -0.5);
    else this.light.set(Math.cos(ang) * 0.8, Math.max(up, 0.34), 0.45);
    this.light.normalize();
    // Snap to shadow texels so edges do not crawl.
    const px = 72 / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / px) * px;
    const fz = Math.round(focus.z / px) * px;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.light, 150);
    const u = (this.dome.material as THREE.ShaderMaterial).uniforms;
    u.uStorm.value = st;
    u.uFlashS.value = this.flash;
    U.uRim.value.copy(this.sun.color).multiplyScalar(0.35 + this.sun.intensity * 0.22);
  }
}
