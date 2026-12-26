// Photographs the game's own people for its pages: each companion's head and shoulders, each hero in meditation, every weapon, and the spirit beasts.
//   npm run build && node art/faces.mjs [built folder] [names...]      writes src/assets/faces/*.webp
import { mkdir, writeFile } from 'node:fs/promises';
import { launch, ORIGIN } from '../tests/offline.mjs';

const STUDIO = async (names) => {
  const g = window.game;
  // The game stands still from here on.
  window.requestAnimationFrame = () => 0;
  await new Promise((r) => setTimeout(r, 120));
  const R = g.renderer, S = g.scene, P = g.player;
  const V = P.pos.constructor, Cam = g.cam.cam.constructor, RT = g.lens.main.constructor;
  document.querySelector('#ui')?.remove();
  g.applyOpts?.();
  // An open spot in good morning light.
  const spot = new V(84, 0, 452);
  spot.y = g.world.ground(spot.x, spot.z, 999);
  g.world.sky.time = 0.4;
  P.pos.copy(spot);
  g.cam.cam.position.copy(spot).add(new V(0, 1.6, 4));
  g.cam.cam.lookAt(spot.x, spot.y + 1.4, spot.z);
  for (let i = 0; i < 4; i++) g.world.update(0.016, g.cam.cam, 0, spot);
  const from = g.world.sky.sun.position.clone().setY(0).normalize();
  const sunny = Math.atan2(from.x, from.z);

  const half = (h) => {
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
    return e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? 65504 : s * 2 ** (e - 15) * (1 + f / 1024);
  };
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const tone = (c) => {
    // The same neutral curve the game's own lens uses.
    const x = Math.min(...c), off = x < 0.08 ? x - 6.25 * x * x : 0.04, start = 0.8 - 0.04, des = 0.15;
    let q = c.map((v) => v - off);
    const peak = Math.max(...q);
    if (peak < start) return q;
    const d = 1 - start, np = 1 - (d * d) / (peak + d - start);
    q = q.map((v) => (v * np) / peak);
    const k = 1 - 1 / (des * (peak - np) + 1);
    return q.map((v) => v * (1 - k) + np * k);
  };
  const shoot = (only, cam, W, H, gain, floor = 1e9) => {
    const k = 2, w = W * k, h = H * k;
    const rt = new RT(w, h, { type: g.lens.main.texture.type, samples: 4 });
    const hid = [];
    const keep = new Set();
    only.traverse((o) => keep.add(o));
    for (let p = only.parent; p; p = p.parent) keep.add(p);
    S.traverse((o) => {
      if (keep.has(o) || o.isLight || o === S || !o.visible) return;
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hid.push(o); o.visible = false; }
    });
    const back = S.background;
    S.background = null;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const old = R.getClearAlpha();
    R.setClearAlpha(0);
    R.setRenderTarget(rt);
    R.clear();
    R.render(S, cam);
    const px = new Uint16Array(w * h * 4);
    R.readRenderTargetPixels(rt, 0, 0, w, h, px);
    R.setRenderTarget(null);
    R.setClearAlpha(old);
    rt.dispose();
    for (const o of hid) o.visible = true;
    S.background = back;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    const im = x.createImageData(w, h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const a = (j * w + i) * 4, b = ((h - 1 - j) * w + i) * 4;
        // Sleeves that hang into the ground are not seen in the game either.
        const al = clamp(half(px[a + 3])) * clamp((floor * k - (h - 1 - j)) / 6);
        if (al <= 0.003) continue;
        const q = tone([0, 1, 2].map((n) => (Math.max(0, half(px[a + n])) / al) * gain)).map((v) => { v = clamp(v); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; });
        const l = q[0] * 0.299 + q[1] * 0.587 + q[2] * 0.114;
        for (let n = 0; n < 3; n++) {
          let v = q[n] * 0.82 + q[n] * q[n] * (3 - 2 * q[n]) * 0.18;
          v = l + (v - l) * 1.1;
          im.data[b + n] = Math.round(clamp(v) * 255);
        }
        im.data[b + 3] = Math.round(al * 255);
      }
    x.putImageData(im, 0, 0);
    const o = document.createElement('canvas');
    o.width = W;
    o.height = H;
    const y = o.getContext('2d');
    y.imageSmoothingQuality = 'high';
    y.drawImage(c, 0, 0, W, H);
    return o.toDataURL('image/webp', 0.9);
  };
  const pose = (human, yaw, mode, seconds) => {
    human.group.visible = true;
    human.group.position.copy(spot);
    human.group.rotation.set(0, yaw, 0);
    human.rig.fx?.uFade && (human.rig.fx.uFade.value = 0);
    for (let i = 0; i < seconds * 60; i++) {
      human.animate(1 / 60, { mode, speed: 0, ground: (x, z) => g.world.ground(x, z, spot.y + 1) });
      human.group.updateMatrixWorld(true);
    }
    // A blink would spoil the picture.
    if (human.lids && mode !== 'sit') human.lids.mat.map = human.lids.open;
  };
  const out = {};
  const aim = (cam, yaw, turn, at, far) => {
    cam.position.set(at.x + Math.sin(yaw + turn) * far, at.y + 0.02, at.z + Math.cos(yaw + turn) * far);
    cam.lookAt(at);
  };
  const want = (n) => !names.length || names.includes(n);
  for (const p of g.partners.list) {
    const id = p.def.id;
    if (!want(id)) continue;
    const yaw = sunny - 0.62;
    p.human.draw?.(false);
    pose(p.human, yaw, 'ground', 2);
    const head = p.human.rig.bones.head.getWorldPosition(new V());
    const cam = new Cam(20, 1, 0.1, 60);
    const at = head.clone().add(new V(0, 0.0, 0));
    aim(cam, yaw, 0.32, at, 2.75);
    out[id] = shoot(p.human.group, cam, 480, 564, 1.12);
    p.human.group.visible = false;
  }
  for (const [female, all] of [[false, ['cloud', 'night', 'blade', 'tiger']], [true, ['sister', 'ember', 'moon', 'falcon']]])
    for (const [n, id] of all.entries()) {
      if (!want(`sit-${id}`)) continue;
      P.setLook(female, n, 'sword1');
      const yaw = sunny - 0.35;
      pose(P.human, yaw, 'sit', 4);
      out[`sit-${id}`] = sitting(P.human, yaw);
    }
  function sitting(human, yaw) {
    human.weapon.visible = false;
    // The scabbard would cut the figure in two.
    const B = human.rig.bones;
    B.sheath?.scale.setScalar(1e-4);
    human.group.updateMatrixWorld(true);
    const cam = new Cam(18, 1, 0.1, 60);
    aim(cam, yaw, 0, spot.clone().add(new V(0, 0.6, 0)), 5.9);
    const low = spot.clone().add(new V(Math.sin(yaw) * 0.62, 0.15, Math.cos(yaw) * 0.62)).project(cam);
    const url = shoot(human.group, cam, 800, 904, 1.12, (0.5 - low.y * 0.5) * 904);
    human.weapon.visible = true;
    B.sheath?.scale.setScalar(1);
    // Where the body's gates fall on the page, in the units of the drawing over it.
    const at = (o) => { const q = o.getWorldPosition(new V()).project(cam); return [Math.round((q.x * 0.5 + 0.5) * 400), Math.round((0.5 - q.y * 0.5) * 452)]; };
    out.gates = Object.fromEntries(Object.keys(B).filter((b) => !/tip|toe|foot|skirt|robe|hair|cape|sash|hem/i.test(b)).map((b) => [b, at(B[b])]));
    return url;
  }
  // The spirit beasts, grown, looking past whoever turns the page.
  for (const id of ['wolf', 'fox', 'tiger', 'deer']) {
    if (!want(`beast-${id}`)) continue;
    P.mode = 'ground';
    g.state.s.beasts = { [id]: { name: id, grown: 100, full: 0 } };
    g.state.s.beast = id;
    for (let i = 0; i < 300 && !g.pets.steed?.shown; i++) {
      g.pets.update(0.05);
      await new Promise((r) => setTimeout(r, 50));
    }
    const q = g.pets.steed, yaw = sunny + 0.5;
    q.pos.copy(spot);
    q.yaw = yaw;
    for (let i = 0; i < 90; i++) q.draw(1 / 60);
    const { rig } = q.model;
    rig.fade(0);
    const [head, root] = ['head', 'chest'].map((n) => rig.bones[n].getWorldPosition(new V()));
    const cam = new Cam(20, 1, 0.1, 60);
    aim(cam, yaw, 0.55, head.clone().lerp(root, id === 'deer' ? 0.1 : 0.3), id === 'deer' ? 6.6 : 4.9);
    out[`beast-${id}`] = shoot(rig.group, cam, 560, 420, 1.12);
    rig.group.visible = false;
  }
  // Each weapon by itself: long ones aslant, so that they fill the page; the others upright.
  const LONG = { sword: 0.34, sabre: 0.34, spear: 0.4, twin: 0.34, flute: 0.4, bow: 0.12, fist: 0, fan: 0 };
  for (const arm of Object.keys(LONG)) for (const n of [1, 2, 3]) {
    const id = `${arm}${n}`;
    if (!want(`arm-${id}`)) continue;
    P.setLook(false, 0, id);
    const w = P.human.weapon;
    P.human.draw(true);
    S.attach(w);
    w.position.copy(spot).add(new V(0, 1.2, 0));
    w.scale.setScalar(1);
    w.rotation.set(0, sunny + (arm === 'fist' ? 0.7 : 0.18), 0);
    w.updateMatrixWorld(true);
    // What the light of qi and the arrow would cover is left out.
    for (const o of w.children) if (o.renderOrder === 7) o.visible = false;
    const lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9), q = new V();
    const right = new V(Math.cos(sunny), 0, -Math.sin(sunny)), tilt = LONG[arm];
    const X = right.clone().multiplyScalar(Math.cos(tilt)).add(new V(0, Math.sin(tilt), 0)), Y = right.clone().multiplyScalar(-Math.sin(tilt)).add(new V(0, Math.cos(tilt), 0));
    w.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        q.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).sub(spot);
        const v = new V(q.dot(X), q.dot(Y), 0);
        lo.min(v);
        hi.max(v);
      }
    });
    const W = 260, H = 420, high = Math.max(hi.y - lo.y, (hi.x - lo.x) * (H / W)) * 1.06, far = 9;
    const mid = spot.clone().addScaledVector(X, (lo.x + hi.x) / 2).addScaledVector(Y, (lo.y + hi.y) / 2).add(new V(Math.sin(sunny), 0, Math.cos(sunny)).multiplyScalar(0));
    const cam = new Cam((Math.atan(high / 2 / far) * 360) / Math.PI, 1, 0.1, 60);
    cam.up.copy(Y);
    cam.position.copy(mid).add(new V(Math.sin(sunny) * far, 0, Math.cos(sunny) * far));
    cam.lookAt(mid);
    out[`arm-${id}`] = shoot(w, cam, W, H, 1.25);
    w.removeFromParent();
    P.human.group.add(w);
  }
  return out;
};

const [dist = 'dist', ...names] = process.argv.slice(2);
const t = await launch(dist, { viewport: { width: 640, height: 360 } });
await t.page.goto(`${ORIGIN}/?debug`);
await t.page.waitForSelector('.title', { timeout: 90000 });
const out = await t.page.evaluate(`(${STUDIO.toString()})(${JSON.stringify(names)})`);
await mkdir('src/assets/faces', { recursive: true });
for (const [id, url] of Object.entries(out)) {
  if (typeof url !== 'string') { console.log(id, JSON.stringify(url)); continue; }
  const data = Buffer.from(url.split(',')[1], 'base64');
  await writeFile(`src/assets/faces/${id}.webp`, data);
  console.log(`src/assets/faces/${id}.webp`, Math.round(data.length / 1024), 'KB');
}
await t.browser.close();
