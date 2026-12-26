import * as THREE from 'three';
import { clamp, dampAngle } from '../core/math';
import { fineryOf } from '../data/dress';
import { petOf, YOUNG } from '../data/pets';
import { PARTNERS } from '../data/content';
import { bodyHere, bringBody } from '../entities/beasts';
import { Garb, sample } from '../entities/garb';
import { Humanoid } from '../entities/humanoid';
import { lookOf } from '../entities/looks';
import type { Game } from '../game';
import { lay, sheet } from '../world/lens';
import { propMat } from '../world/materials';
import { Steed } from './pet';

/** How large the picture is, in points, and how often it is drawn anew. */
const [W, H, EVERY] = [460, 640, 1 / 24];
/** Small pictures of single things. */
const SMALL = 112;
/** How far above the hero the body stands while it is looked at: out of every shadow. */
const HIGH = 60;
const A = new THREE.Vector3();

/** What a tailor has on the wall: whoever is being dressed, seen from all sides, apart from the rest of the world. */
export class Mirror {
  readonly canvas = document.createElement('canvas');
  /** Which way they are turned: towards the front, or the back when something is put on there. */
  turn = 0.45;
  private who = '';
  private code = '';
  private body: { group: THREE.Object3D; garb: Garb; step: (dt: number) => void; tall: number; long: number; end: () => void } | null = null;
  private yaw = 0.45;
  private at = new THREE.Vector3();
  private wait = 0;
  private busy = false;
  private raw = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 });
  private done = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  private bytes = new Uint8Array(W * H * 4);
  private cam = new THREE.PerspectiveCamera(20, W / H, 0.1, 60);
  private u = { tMap: { value: null as THREE.Texture | null }, uGain: { value: 1 } };
  /** The lens in short: the light of the scene brought into the range of a screen, with nothing behind it. */
  private tone = sheet(/* glsl */ `uniform sampler2D tMap; uniform float uGain;
    vec3 fit(vec3 c){
      float x = min(c.r, min(c.g, c.b)), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off;
      float p = max(c.r, max(c.g, c.b)), s = 0.76; if (p < s) return c;
      float d = 1.0 - s, n = 1.0 - d * d / (p + d - s); c *= n / p;
      return mix(c, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0));
    }
    void main(){
      vec4 q = texture2D(tMap, v);
      vec3 c = clamp(fit(max(q.rgb / max(q.a, 0.004) * uGain, vec3(0.0))), 0.0, 1.0);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      gl_FragColor = vec4(l + (c - l) * 1.1, clamp(q.a, 0.0, 1.0));
    }`, this.u);
  private icons = new Map<string, string>();

  constructor(private g: Game) {
    [this.canvas.width, this.canvas.height] = [W, H];
    this.canvas.className = 'glass';
    let from: number | null = null;
    this.canvas.onpointerdown = (e) => {
      from = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    };
    this.canvas.onpointermove = (e) => {
      if (from === null || !e.buttons) return;
      this.turn += (e.clientX - from) * 0.011;
      this.yaw = this.turn;
      from = e.clientX;
    };
    this.canvas.onpointerup = this.canvas.onpointercancel = () => (from = null);
  }

  /** Who stands before it, and in what. */
  show(who: string, code: string) {
    if (who !== this.who) {
      this.stop();
      this.who = who;
      this.at.copy(this.g.player.pos).setY(this.g.player.pos.y + HIGH);
      void this.make(who);
    }
    this.code = code;
    this.body?.garb.wear(code);
    this.wait = 0;
  }
  private async make(who: string) {
    const { g } = this, beast = petOf(who), partner = PARTNERS.find((p) => p.id === who);
    if (beast) {
      const { grown } = g.state.s.beasts[who] ?? { grown: 0 };
      if (!bodyHere(beast.id)) await bringBody(beast.id, g.state.s.play);
      if (this.who !== who || !bodyHere(beast.id)) return;
      const s = new Steed(g, beast.id, Math.max(YOUNG, grown)), { group } = s.model.rig;
      group.removeFromParent();
      const step = (dt: number) => {
        // It stands on air here, and turns only when it is turned.
        const { y } = group.rotation;
        s.pos.copy(group.position);
        s.draw(dt, { ground: () => s.pos.y });
        group.rotation.y = y;
        group.updateMatrixWorld(true);
      };
      step(1 / 30);
      const box = new THREE.Box3().setFromBufferAttribute(s.model.rig.mesh.geometry.attributes.position as THREE.BufferAttribute), k = group.scale.x;
      this.body = { group, garb: s.garb, step, tall: box.max.y * k, long: (box.max.z - box.min.z) * k, end: () => s.dispose() };
    } else {
      const { female, look, arm } = g.state.s, h = partner ? new Humanoid(partner.look, partner.weapon) : new Humanoid(lookOf(female, look), arm);
      h.draw(false);
      this.body = { group: h.group, garb: new Garb(h.rig), step: (dt) => h.animate(dt, { mode: 'ground', speed: 0, ground: () => h.group.position.y }), tall: 1.95, long: 0.8, end: () => h.rig.dispose() };
      for (let i = 0; i < 40; i++) this.body.step(1 / 30);
    }
    this.body.garb.wear(this.code);
  }
  stop() {
    this.body?.group.removeFromParent();
    this.body?.end();
    this.body = null;
    this.who = '';
  }

  update(dt: number) {
    const { body, g, canvas } = this;
    if (!body || !canvas.isConnected) return;
    this.yaw = dampAngle(this.yaw, this.turn, 6, dt);
    if ((this.wait -= dt) > 0 || this.busy) return;
    this.wait = EVERY;
    const { at } = this;
    body.group.position.copy(at);
    body.group.rotation.set(0, this.yaw, 0);
    body.group.visible = true;
    body.step(Math.min(0.05, Math.max(dt, EVERY)));
    // Room above for hats and halos, and below for the feet.
    const [tall, wide] = [body.tall * 1.24, body.long * 1.22], far = Math.max(tall, (wide * H) / W) / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
    this.cam.position.set(at.x, at.y + body.tall * 0.62, at.z + far);
    this.cam.lookAt(at.x, at.y + body.tall * 0.55, at.z);
    this.paint(body.group, this.raw, this.done);
    this.busy = true;
    void g.renderer.readRenderTargetPixelsAsync(this.done, 0, 0, W, H, this.bytes).then(() => {
      this.busy = false;
      this.put(canvas, this.bytes);
    }, () => (this.busy = false));
  }
  /** Draws one thing by itself, in light that does not know what time it is. */
  private paint(what: THREE.Object3D, raw: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) {
    const { g } = this, { renderer: r, scene, sky } = g, { sun, hemi } = sky, { group } = g.world;
    const hid = [...scene.children.filter((c) => c !== group), ...group.children.filter((c) => c !== sky.group), ...sky.group.children.filter((c) => c !== sun && c !== hemi)].filter((c) => c.visible);
    for (const c of hid) c.visible = false;
    scene.add(what);
    const was = {
      back: scene.background, clear: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha(), shadows: r.shadowMap.autoUpdate, target: r.getRenderTarget(),
      sun: sun.position.clone(), si: sun.intensity, sc: sun.color.clone(), hi: hemi.intensity, hc: hemi.color.clone(), hg: hemi.groundColor.clone(),
    };
    scene.background = null;
    r.shadowMap.autoUpdate = false;
    // From above and a little to the right of whoever looks.
    sun.position.set(0.5, 0.75, 0.9).applyQuaternion(this.cam.quaternion).multiplyScalar(100);
    sun.intensity = 2.5;
    sun.color.setRGB(1, 0.96, 0.89);
    hemi.intensity = 1.5;
    hemi.color.setRGB(0.86, 0.93, 1);
    hemi.groundColor.setRGB(0.62, 0.55, 0.46);
    this.cam.updateMatrixWorld(true);
    r.setClearColor(0, 0);
    r.setRenderTarget(raw);
    r.clear();
    r.render(scene, this.cam);
    this.u.tMap.value = raw.texture;
    lay(r, this.tone, to);
    r.setRenderTarget(was.target);
    r.setClearColor(was.clear, was.alpha);
    r.shadowMap.autoUpdate = was.shadows;
    scene.background = was.back;
    sun.position.copy(was.sun);
    [sun.intensity, hemi.intensity] = [was.si, was.hi];
    sun.color.copy(was.sc);
    hemi.color.copy(was.hc);
    hemi.groundColor.copy(was.hg);
    sun.updateMatrixWorld();
    what.removeFromParent();
    for (const c of hid) c.visible = true;
  }
  private put(canvas: HTMLCanvasElement, bytes: Uint8Array) {
    const { width: w, height: h } = canvas, c = canvas.getContext('2d')!, im = c.createImageData(w, h);
    // The first line of the picture is the lowest one here.
    for (let y = 0; y < h; y++) im.data.set(bytes.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    c.putImageData(im, 0, 0);
  }

  /** A small picture of something to wear, drawn once. */
  icon(id: string) {
    const known = this.icons.get(id);
    if (known) return known;
    const f = fineryOf(id);
    if (!f) return '';
    const m = new THREE.Mesh(sample(id, f.beast), propMat), box = new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const at = A.copy(this.g.player.pos).setY(this.g.player.pos.y + HIGH);
    m.position.copy(at).sub(mid);
    // Things for the back are seen from behind, all others a little from the side and from above.
    const a = f.slot === 'back' && !f.beast ? Math.PI + 0.35 : f.id === 'peony' ? 1.25 : 0.5, r = Math.max(size.x, size.y, size.z * 0.8) * 0.56, far = r / Math.tan((this.cam.fov * Math.PI) / 360);
    this.cam.aspect = 1;
    this.cam.updateProjectionMatrix();
    this.cam.position.set(at.x + Math.sin(a) * far, at.y + far * 0.22, at.z + Math.cos(a) * far);
    this.cam.lookAt(at);
    const [raw, done] = [new THREE.WebGLRenderTarget(SMALL * 2, SMALL * 2, { type: THREE.HalfFloatType, samples: 4 }), new THREE.WebGLRenderTarget(SMALL, SMALL, { depthBuffer: false })], bytes = new Uint8Array(SMALL * SMALL * 4);
    this.paint(m, raw, done);
    this.g.renderer.readRenderTargetPixels(done, 0, 0, SMALL, SMALL, bytes);
    raw.dispose();
    done.dispose();
    this.cam.aspect = W / H;
    this.cam.updateProjectionMatrix();
    const c = document.createElement('canvas');
    c.width = c.height = SMALL;
    this.put(c, bytes);
    const url = c.toDataURL('image/png');
    this.icons.set(id, url);
    return url;
  }
  /** Turned so that what has just been put on can be seen. */
  face(slot: string) {
    this.turn = slot === 'back' && !petOf(this.who) ? Math.PI + 0.45 : petOf(this.who) ? 0.95 : 0.45;
    this.yaw = clamp(this.yaw, this.turn - Math.PI, this.turn + Math.PI);
  }
}
