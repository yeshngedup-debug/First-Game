import { clamp } from '../core/math';
import { BOSSES } from '../data/content';
import type { Game } from '../game';
import { HALF, ISLES, LAKE, SECT, SHRINES, SIZE } from '../world/layout';

const R = 768;
/** Paints the world once from its own height and colour data, then reuses it for both maps. */
export class MapArt {
  art = document.createElement('canvas');
  constructor(private g: Game) {
    const { hf } = g.world;
    this.art.width = this.art.height = R;
    const c = this.art.getContext('2d')!;
    const im = c.createImageData(R, R);
    const N = 1024;
    const step = SIZE / R;
    for (let j = 0; j < R; j++)
      for (let i = 0; i < R; i++) {
        const x = -HALF + (i + 0.5) * step;
        const z = -HALF + (j + 0.5) * step;
        const h = hf.at(x, z);
        const o = (j * R + i) * 4;
        const k = (Math.min(N - 1, Math.floor((j / R) * N)) * N + Math.min(N - 1, Math.floor((i / R) * N))) * 4;
        // Light falls from the north-west.
        const sh = clamp(1 + (h - hf.at(x - step * 1.5, z - step * 1.5)) * 0.075, 0.45, 1.55);
        let r = hf.color[k] * 1.12 * sh + 14;
        let gg = hf.color[k + 1] * 1.08 * sh + 14;
        let b = hf.color[k + 2] * sh + 12;
        if (h > 14 && h < LAKE.level && Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 118) {
          r = 74;
          gg = 134;
          b = 142;
        } else if (h < 20) {
          const t = clamp((20 - h) / 14);
          r += (206 - r) * t;
          gg += (218 - gg) * t;
          b += (210 - b) * t;
        }
        im.data[o] = r;
        im.data[o + 1] = gg;
        im.data[o + 2] = b;
        im.data[o + 3] = 255;
      }
    c.putImageData(im, 0, 0);
    // Sky isles lie over the land as pale shapes.
    for (const q of ISLES) {
      c.beginPath();
      c.arc(((q.x + HALF) / SIZE) * R, ((q.z + HALF) / SIZE) * R, (q.r / SIZE) * R, 0, 7);
      c.fillStyle = 'rgba(214,240,232,.72)';
      c.strokeStyle = 'rgba(30,60,58,.8)';
      c.lineWidth = 1.2;
      c.fill();
      c.stroke();
    }
  }

  /** Points of interest for either map. `at` turns world metres into canvas units. */
  marks(c: CanvasRenderingContext2D, at: (x: number, z: number) => [number, number], k: number, big: boolean) {
    const s = this.g.state.s;
    const ink = (fill: string) => {
      c.fillStyle = fill;
      c.strokeStyle = 'rgba(10,24,24,.9)';
      c.lineWidth = 1.4 * k;
      c.fill();
      c.stroke();
    };
    const dot = (x: number, z: number, r: number, fill: string) => {
      const [a, b] = at(x, z);
      c.beginPath();
      c.arc(a, b, r * k, 0, 7);
      ink(fill);
    };
    // The big map draws waystones as buttons instead.
    if (!big)
      for (const q of SHRINES) {
        const [a, b] = at(q.x, q.z);
        const r = 4.2 * k;
        c.beginPath();
        c.moveTo(a, b - r * 1.3);
        c.lineTo(a + r, b);
        c.lineTo(a, b + r * 1.3);
        c.lineTo(a - r, b);
        c.closePath();
        ink(s.shrines.includes(q.id) ? '#8ff5df' : '#7f8c88');
      }
    for (const b of BOSSES) if (!(b.id in s.bosses)) dot(b.x, b.z, 3.6, '#c8483a');
    for (const p of this.g.partners.list) if (!big || p.bond.met) dot(p.pos.x, p.pos.z, 3.4, p.def.color);
    if (this.g.invasion.state !== 'calm') dot(SECT.x, SECT.z, 7, 'rgba(230,60,60,.6)');
  }
  arrow(c: CanvasRenderingContext2D, x: number, y: number, yaw: number, r: number) {
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI - yaw);
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(r * 0.72, r * 0.8);
    c.lineTo(0, r * 0.4);
    c.lineTo(-r * 0.72, r * 0.8);
    c.closePath();
    c.fillStyle = '#fff6dc';
    c.strokeStyle = '#14302f';
    c.lineWidth = r * 0.24;
    c.stroke();
    c.fill();
    c.restore();
  }

  /** Round minimap, north up. */
  mini(c: CanvasRenderingContext2D, half: number, range: number) {
    const { g } = this;
    const p = g.player.pos;
    const k = half / range;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, half * 2, half * 2);
    c.save();
    c.beginPath();
    c.arc(half, half, half, 0, 7);
    c.clip();
    c.fillStyle = '#ced8d0';
    c.fillRect(0, 0, half * 2, half * 2);
    const u = R / SIZE;
    const w = range * 2 * u;
    c.drawImage(this.art, (p.x + HALF - range) * u, (p.z + HALF - range) * u, w, w, 0, 0, half * 2, half * 2);
    const at = (x: number, z: number): [number, number] => [half + (x - p.x) * k, half + (z - p.z) * k];
    // View cone.
    c.save();
    c.translate(half, half);
    c.rotate(Math.PI - g.cam.yaw);
    const gr = c.createRadialGradient(0, 0, 4, 0, 0, half * 0.75);
    gr.addColorStop(0, 'rgba(255,250,225,.55)');
    gr.addColorStop(1, 'rgba(255,250,225,0)');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, half * 0.75, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5);
    c.fill();
    c.restore();
    this.marks(c, at, 2, false);
    for (const e of g.enemies.list) {
      if (e.dead) continue;
      const [a, b] = at(e.pos.x, e.pos.z);
      c.beginPath();
      c.arc(a, b, 4, 0, 7);
      c.fillStyle = e.st === 'idle' ? '#e0a07a' : '#ff5a4a';
      c.fill();
    }
    const m = g.quests.mark;
    if (m) {
      let dx = (m.x - p.x) * k;
      let dz = (m.z - p.z) * k;
      const d = Math.hypot(dx, dz);
      if (d > half - 13) {
        dx *= (half - 13) / d;
        dz *= (half - 13) / d;
      }
      c.beginPath();
      c.arc(half + dx, half + dz, 7.5, 0, 7);
      c.fillStyle = '#ffd36a';
      c.strokeStyle = '#3a2a10';
      c.lineWidth = 3;
      c.stroke();
      c.fill();
    }
    this.arrow(c, half, half, g.player.yaw, 12);
    c.restore();
  }
}
