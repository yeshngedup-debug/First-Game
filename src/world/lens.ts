import * as THREE from 'three';
import { GLSL_LIN, U } from './materials';

/** What the lens spends at each graphics setting. */
export interface Glass {
  /** Samples per pixel along the edges of shapes. */
  msaa: number;
  /** Rays felt out from each spot for the dark of corners; 0 leaves it out. */
  ao: number;
  /** Beams of light round whatever stands before the sun. */
  rays: boolean;
}

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(tri);
quad.frustumCulled = false;

/** One full-screen step. */
export function sheet(frag: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 v;\n${frag}`,
  });
}
/** Draws one step into `to` (or one `layer` of it), or onto the screen. */
export function lay(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, layer = 0) {
  quad.material = mat;
  const was = renderer.autoClear;
  renderer.autoClear = false;
  renderer.setRenderTarget(to, layer);
  renderer.render(quad, flat);
  renderer.autoClear = was;
}
const pane = (type: THREE.TextureDataType = THREE.HalfFloatType, format: THREE.PixelFormat = THREE.RGBAFormat) =>
  new THREE.WebGLRenderTarget(4, 4, { type, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

const GLSL_DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform vec2 uNF, uTan;
float far(vec2 u){ float d = textureLod(tDepth, u, 0.0).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 at(vec2 u){ float z = far(u); return vec3((u * 2.0 - 1.0) * uTan * z, -z); }
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const LEVELS = 6;

/**
 * Everything between the world and the eye. The world is drawn in linear light with no upper limit, then: corners darken, bright
 * things bleed into their surroundings, the sun throws beams past whatever hides it, and the whole is brought into the screen's range
 * and graded.
 */
export class Lens {
  /** Where the world itself is drawn. */
  main: THREE.WebGLRenderTarget;
  /** 0 to 1: the colour drains out, as when life ebbs away. */
  grey = 0;
  /** Blur by distance: metres to what is sharp, metres over which it softens, and how much. */
  focus = new THREE.Vector3(5, 6, 0);
  exposure = 1;
  /** Where space is bent just now: a place in the world, how many metres round it, and how hard. */
  warps: { at: THREE.Vector3; r: number; k: number }[] = [];
  private glass: Glass = { msaa: 4, ao: 12, rays: true };
  private shade = [pane(THREE.HalfFloatType, THREE.RGFormat), pane(THREE.HalfFloatType, THREE.RGFormat)];
  private down = Array.from({ length: LEVELS }, () => pane());
  private up = Array.from({ length: LEVELS - 1 }, () => pane());
  private beam = pane(THREE.HalfFloatType, THREE.RedFormat);
  private u = {
    tMain: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    tShade: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    tSoft: { value: null as THREE.Texture | null },
    tSofter: { value: null as THREE.Texture | null },
    tBeam: { value: null as THREE.Texture | null },
    uNF: { value: new THREE.Vector2(0.3, 9500) },
    uTan: { value: new THREE.Vector2(1, 1) },
    uPx: { value: new THREE.Vector2() },
    uSun: { value: new THREE.Vector4() },
    uGrey: { value: 0 },
    uExp: { value: 1 },
    uFocus: { value: new THREE.Vector3(5, 6, 0) },
    uDive: U.uDive,
    uSurf: U.uSurf,
    uGlow: U.uGlow,
    uNight: U.uNight,
    uDoom: U.uDoom,
    uAo: { value: 1 },
    uWarp: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  };
  private step = { tFrom: { value: null as THREE.Texture | null }, tOver: { value: null as THREE.Texture | null }, uPx: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2() }, uK: { value: 0 } };
  private corners: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private shrink: THREE.ShaderMaterial;
  private grow: THREE.ShaderMaterial;
  private rays: THREE.ShaderMaterial;
  private last: THREE.ShaderMaterial;
  private sun = new THREE.Vector3();

  constructor(private renderer: THREE.WebGLRenderer) {
    this.main = this.make(4);
    this.corners = sheet(
      `${GLSL_DEPTH}
      uniform vec2 uPx;
      // This runs at half size, so its pixels lie between those of the depth picture: always read from the middle of one.
      vec3 spot(vec2 u){ return at((floor(u / uPx) + 0.5) * uPx); }
      void main(){
        vec2 m = (floor(v / uPx + 0.01) + 0.5) * uPx;
        vec3 p = at(m); float z = -p.z;
        if (z > 260.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
        // The slope of the surface, from whichever neighbours lie on the same one.
        vec3 l = at(m - vec2(uPx.x, 0.0)), r = at(m + vec2(uPx.x, 0.0)), b = at(m - vec2(0.0, uPx.y)), t = at(m + vec2(0.0, uPx.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p;
        vec3 dy = abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p;
        vec3 n = normalize(cross(dx, dy));
        float reach = 1.15 + z * 0.02;
        float span = min(reach / (uTan.y * 2.0 * z), 0.16);
        float a = grain(gl_FragCoord.xy) * 6.28318, s = 0.0;
        for (int i = 0; i < RAYS; i++) {
          float k = (float(i) + 0.6) / float(RAYS);
          float g = a + float(i) * 2.39996;
          vec3 q = spot(m + vec2(cos(g) * uTan.y / uTan.x, sin(g)) * span * k * k) - p;
          float d2 = dot(q, q);
          s += max(0.0, dot(q, n) - 0.0015 * z - 0.015) / (d2 + 0.02) * max(0.0, 1.0 - d2 / (reach * reach)) * (0.35 + k);
        }
        float ao = exp(-s * 1.9 / float(RAYS));
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(90.0, 260.0, z)), z, 0.0, 1.0);
      }`,
      this.u,
    );
    this.corners.defines = { RAYS: 12 };
    this.blur = sheet(
      `uniform sampler2D tFrom; uniform vec2 uDir;
      void main(){
        vec2 c = textureLod(tFrom, v, 0.0).rg; float s = c.r * 0.28, w = 0.28;
        for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) {
          vec2 q = textureLod(tFrom, v + uDir * float(i * k), 0.0).rg;
          float g = (0.24 - 0.05 * float(i)) * exp(-abs(q.g - c.g) / (0.03 * c.g + 0.06));
          s += q.r * g; w += g;
        }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
      }`,
      this.step,
    );
    this.shrink = sheet(
      `uniform sampler2D tFrom; uniform vec2 uPx; uniform float uK;
      vec4 f(float x, float y){ vec3 c = min(textureLod(tFrom, v + vec2(x, y) * uPx, 0.0).rgb, vec3(24.0)); return vec4(c, 1.0) / (1.0 + uK * max(c.r, max(c.g, c.b))); }
      void main(){
        vec4 s = (f(-1.0,-1.0) + f(1.0,-1.0) + f(-1.0,1.0) + f(1.0,1.0)) * 0.125 + f(0.0,0.0) * 0.125
          + (f(-2.0,0.0) + f(2.0,0.0) + f(0.0,-2.0) + f(0.0,2.0)) * 0.0625 + (f(-2.0,-2.0) + f(2.0,-2.0) + f(-2.0,2.0) + f(2.0,2.0)) * 0.03125;
        gl_FragColor = vec4(max(s.rgb / max(s.a, 1e-5), vec3(0.0)), 1.0);
      }`,
      this.step,
    );
    this.grow = sheet(
      `uniform sampler2D tFrom, tOver; uniform vec2 uPx; uniform float uK;
      vec3 f(float x, float y){ return textureLod(tFrom, v + vec2(x, y) * uPx, 0.0).rgb; }
      void main(){
        vec3 s = f(0.0,0.0) * 0.25 + (f(-1.0,0.0) + f(1.0,0.0) + f(0.0,-1.0) + f(0.0,1.0)) * 0.125 + (f(-1.0,-1.0) + f(1.0,-1.0) + f(-1.0,1.0) + f(1.0,1.0)) * 0.0625;
        gl_FragColor = vec4(mix(textureLod(tOver, v, 0.0).rgb, s, uK), 1.0);
      }`,
      this.step,
    );
    this.rays = sheet(
      `${GLSL_DEPTH}
      uniform sampler2D tMain; uniform vec4 uSun;
      void main(){
        vec2 d = (uSun.xy - v) * 0.94 / 30.0, p = v + d * grain(gl_FragCoord.xy);
        float s = 0.0, w = 1.0, all = 0.0;
        for (int i = 0; i < 30; i++) {
          vec2 q = (p - uSun.xy) * vec2(uSun.z, 1.0);
          float open = step(0.999999, textureLod(tDepth, p, 0.0).r) * min(dot(textureLod(tMain, p, 0.0).rgb, vec3(0.3, 0.5, 0.2)), 3.0);
          s += open * exp(-dot(q, q) * 5.0) * w; all += w; w *= 0.965; p += d;
        }
        gl_FragColor = vec4(s / all, 0.0, 0.0, 1.0);
      }`,
      this.u,
    );
    this.last = sheet(
      `${GLSL_DEPTH}\n${GLSL_LIN}
      uniform sampler2D tMain, tShade, tBloom, tSoft, tSofter, tBeam;
      uniform vec2 uPx; uniform vec4 uSun, uDive, uSurf; uniform vec3 uGlow, uFocus; uniform float uGrey, uExp, uNight, uDoom, uAo; uniform vec4 uWarp[4];
      // The Khronos neutral curve: colours keep their hue, and only the brightest are bent to fit.
      vec3 fit(vec3 c){
        const float S = 0.76, D = 0.15;
        float x = min(c.r, min(c.g, c.b)); float o = x < 0.08 ? x - 6.25 * x * x : 0.04;
        c -= o;
        float p = max(c.r, max(c.g, c.b));
        if (p < S) return c;
        float d = 1.0 - S, n = 1.0 - d * d / (p + d - S);
        c *= n / p;
        return mix(c, vec3(n), 1.0 - 1.0 / (D * (p - n) + 1.0));
      }
      void main(){
        // Under water everything sways a little.
        vec2 g0 = uDive.w > 0.0 ? v + vec2(sin(v.y * 17.0 + uSurf.y * 1.5) + 0.6 * sin(v.y * 41.0 - uSurf.y * 2.3), cos(v.x * 21.0 + uSurf.y * 1.2)) * 0.0011 * min(1.0, 8.0 * min(min(v.x, 1.0 - v.x), min(v.y, 1.0 - v.y))) : v;
        // Where space is being cut, the picture is pulled towards the wound and its colours come apart.
        vec2 pull = vec2(0.0);
        for (int i = 0; i < 4; i++) if (uWarp[i].w != 0.0) {
          vec2 q = (v - uWarp[i].xy) * vec2(uTan.x / uTan.y, 1.0); float r = length(q) / uWarp[i].z;
          if (r < 1.0) pull += q * vec2(uTan.y / uTan.x, 1.0) * (1.0 - r) * (1.0 - r) * uWarp[i].w * (1.0 + 0.5 * sin(r * 22.0));
        }
        g0 = clamp(g0 + pull, 0.001, 0.999);
        vec3 c = textureLod(tMain, g0, 0.0).rgb;
        if (dot(pull, pull) > 1e-7) c = vec3(textureLod(tMain, clamp(g0 + pull * 0.28, 0.001, 0.999), 0.0).r, c.g, textureLod(tMain, clamp(g0 - pull * 0.28, 0.001, 0.999), 0.0).b);
        #ifdef CRISP
          vec3 a = textureLod(tMain, g0 + vec2(uPx.x, 0.0), 0.0).rgb, b = textureLod(tMain, g0 - vec2(uPx.x, 0.0), 0.0).rgb, e = textureLod(tMain, g0 + vec2(0.0, uPx.y), 0.0).rgb, f = textureLod(tMain, g0 - vec2(0.0, uPx.y), 0.0).rgb;
          vec3 lo = min(c, min(min(a, b), min(e, f))), hi = max(c, max(max(a, b), max(e, f)));
          c = clamp(c + (c * 4.0 - a - b - e - f) * 0.11, lo, hi);
        #endif
        float z = far(v);
        #ifdef RAYS
          // Corner shade was found at half size: take it from the neighbours that lie as far off as this spot.
          vec2 hs = vec2(textureSize(tShade, 0)), g = v * hs - 0.5, i0 = floor(g), fr = g - i0;
          float s = 0.0, w = 0.0;
          for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
            vec2 q = texelFetch(tShade, clamp(ivec2(i0) + ivec2(x, y), ivec2(0), ivec2(hs) - 1), 0).rg;
            float k = (x == 0 ? 1.0 - fr.x : fr.x) * (y == 0 ? 1.0 - fr.y : fr.y) * exp(-abs(q.g - z) / (0.04 * z + 0.04)) + 1e-5;
            s += q.r * k; w += k;
          }
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float ao = mix(1.0, s / w, uAo * mix(1.0, 0.45, smoothstep(0.35, 1.5, lum)));
          // Light that finds its way into a corner has picked up warmth from the walls.
          c *= pow(vec3(ao), vec3(0.86, 1.0, 1.08));
        #endif
        if (uFocus.z > 0.0) {
          float k = smoothstep(0.0, 1.0, abs(z - uFocus.x) / uFocus.y) * uFocus.z;
          c = mix(c, mix(textureLod(tSoft, v, 0.0).rgb, textureLod(tSofter, v, 0.0).rgb, smoothstep(0.4, 1.0, k)), smoothstep(0.0, 0.45, k));
        }
        vec3 bl = textureLod(tBloom, v, 0.0).rgb;
        c = mix(c, bl, 0.075) + max(bl - 0.75, vec3(0.0)) * 0.16;
        #ifdef BEAMS
          c += toLin(uGlow) * textureLod(tBeam, v, 0.0).r * uSun.w;
        #endif
        c = toScreen(fit(max(c * uExp, vec3(0.0))));
        // Grade: a gentle curve, livelier dull tones, cool shade and warm light.
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);
        float l = dot(c, vec3(0.299, 0.587, 0.114)), hi2 = max(c.r, max(c.g, c.b)), lo2 = min(c.r, min(c.g, c.b));
        c = l + (c - l) * (1.0 + 0.2 * (1.0 - (hi2 - lo2)));
        // Warm sun on green growth would run to lime: hold it back towards moss and jade.
        float leafy = clamp((c.g - c.b) * 2.4, 0.0, 1.0) * smoothstep(-0.12, 0.04, c.g - c.r);
        c = mix(c, l + (c - l) * vec3(0.7, 0.74, 0.6), leafy * 0.85);
        c += vec3(-0.014, -0.002, 0.022) * (1.0 - l) * (1.0 - l) * (1.0 - uDoom) + vec3(0.016, 0.006, -0.016) * l * l * (1.0 - uNight);
        c = mix(c, vec3(l) * vec3(0.9, 0.94, 1.0), uGrey);
        vec2 e2 = (v - 0.5) * vec2(1.12, 1.0);
        c *= 1.0 - 0.22 * smoothstep(0.18, 0.66, dot(e2, e2) * 1.5) - uGrey * 0.3 * smoothstep(0.1, 0.5, dot(e2, e2));
        c += (grain(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
      this.u,
    );
    renderer.info.autoReset = false;
  }

  private make(samples: number) {
    const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    return new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }
  set(glass: Glass) {
    if (glass.msaa !== this.main.samples) {
      const { width, height } = this.main;
      this.main.depthTexture?.dispose();
      this.main.dispose();
      this.main = this.make(glass.msaa);
      this.main.setSize(width, height);
    }
    this.glass = glass;
    if (glass.ao) this.corners.defines.RAYS = glass.ao;
    this.corners.needsUpdate = true;
    this.last.defines = { ...(glass.ao ? { RAYS: 1 } : {}), ...(glass.rays ? { BEAMS: 1 } : {}), CRISP: 1 };
    this.last.needsUpdate = true;
  }
  /** Sizes in real pixels. */
  size(w: number, h: number) {
    w = Math.max(16, Math.round(w));
    h = Math.max(16, Math.round(h));
    if (this.main.width === w && this.main.height === h) return;
    this.main.setSize(w, h);
    const [hw, hh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    this.shade.forEach((t) => t.setSize(hw, hh));
    this.beam.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    this.down.forEach((t, i) => t.setSize(Math.max(2, Math.ceil(hw / 2 ** i)), Math.max(2, Math.ceil(hh / 2 ** i))));
    this.up.forEach((t, i) => t.setSize(this.down[i].width, this.down[i].height));
  }

  private spot = new THREE.Vector3();
  /** Turns places in the world where space is bent into places on the screen. At most four count, the latest first. */
  private bend(cam: THREE.PerspectiveCamera) {
    const list = this.u.uWarp.value as THREE.Vector4[];
    for (let i = 0; i < 4; i++) {
      const w = this.warps[this.warps.length - 1 - i];
      const p = w && this.spot.copy(w.at).applyMatrix4(cam.matrixWorldInverse);
      if (!p || p.z > -0.6 || w.k < 0.002) {
        list[i].w = 0;
        continue;
      }
      const tall = (w.r / -p.z / this.u.uTan.value.y) * 0.5;
      p.applyMatrix4(cam.projectionMatrix);
      list[i].set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.min(1.4, tall), w.k);
    }
  }
  draw(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const { renderer, u, step, glass } = this;
    renderer.info.reset();
    renderer.setRenderTarget(this.main);
    renderer.render(scene, cam);
    const { width: w, height: h } = this.main;
    u.tMain.value = this.main.texture;
    u.tDepth.value = this.main.depthTexture;
    u.uNF.value.set(cam.near, cam.far);
    u.uTan.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
    this.bend(cam);
    u.uGrey.value = this.grey;
    u.uExp.value = this.exposure;
    u.uFocus.value.copy(this.focus);
    if (glass.ao) {
      u.uPx.value.set(1 / w, 1 / h);
      lay(renderer, this.corners, this.shade[0]);
      step.tFrom.value = this.shade[0].texture;
      step.uDir.value.set(2 / w, 0);
      lay(renderer, this.blur, this.shade[1]);
      step.tFrom.value = this.shade[1].texture;
      step.uDir.value.set(0, 2 / h);
      lay(renderer, this.blur, this.shade[0]);
      u.tShade.value = this.shade[0].texture;
    }
    // Glow: halve the picture again and again, then lay each size softly over the one before.
    let from: THREE.WebGLRenderTarget = this.main;
    this.down.forEach((to, i) => {
      step.tFrom.value = from.texture;
      step.uPx.value.set(1 / from.width, 1 / from.height);
      step.uK.value = i ? 0 : 0.6;
      lay(renderer, this.shrink, to);
      from = to;
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      step.tFrom.value = from.texture;
      step.tOver.value = this.down[i].texture;
      step.uPx.value.set(1 / from.width, 1 / from.height);
      step.uK.value = 0.68;
      lay(renderer, this.grow, this.up[i]);
      from = this.up[i];
    }
    u.tBloom.value = from.texture;
    u.tSoft.value = this.down[0].texture;
    u.tSofter.value = this.down[1].texture;
    if (glass.rays) {
      // Where the sun stands on the screen, and how strongly it streams: nothing from behind, at night or in a storm.
      const s = this.sun.copy(U.uSunDir.value);
      const ahead = -s.clone().transformDirection(cam.matrixWorldInverse).z;
      s.multiplyScalar(1000).add(cam.position).project(cam);
      const near = Math.max(0, 1 - Math.max(Math.abs(s.x), Math.abs(s.y)) * 0.42);
      const k = ahead > 0.1 ? near * Math.min(1, (ahead - 0.1) * 3) * (1 - U.uNight.value) * Math.min(1, Math.max(0, U.uSunDir.value.y * 14 + 0.4)) : 0;
      u.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, u.uTan.value.x / u.uTan.value.y, k * U.uClear.value * 0.85);
      if (k > 0.004) lay(renderer, this.rays, this.beam);
      else u.uSun.value.w = 0;
      u.tBeam.value = this.beam.texture;
    }
    u.uPx.value.set(1 / w, 1 / h);
    lay(renderer, this.last, null);
  }
}
