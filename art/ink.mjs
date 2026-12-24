// Paints the materials of the interface: brush strokes, silk and the mountains on the scroll.
//   node art/ink.mjs            writes src/assets/ui/*.webp
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const PAINTER = () => {
  /** Small repeatable randomness, so the paintings look the same on every visit. */
  const dice = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  };
  /** Smooth noise along a line, and mountains made from it. */
  function ridges(seed) {
    const r = dice(seed);
    const v = Array.from({ length: 512 }, r);
    const at = (x) => {
      const i = Math.floor(x);
      const t = x - i;
      const a = v[i & 511];
      return a + (v[(i + 1) & 511] - a) * t * t * (3 - 2 * t);
    };
    return (x) => {
      let s = 0;
      let a = 0.56;
      let f = 1;
      for (let o = 0; o < 6; o++) {
        const n = at(x * f + o * 37.7);
        s += a * (o < 3 ? 1 - Math.abs(n * 2 - 1) : n);
        a *= 0.46;
        f *= 2.13;
      }
      return Math.max(0, s - 0.26) ** 1.25 * 1.5;
    };
  }

  /** One pull of a wide brush, wet on the left and dry on the right. Used as a mask. */
  function stroke(w, h, seed) {
    const c = sheet(w, h);
    const r = dice(seed);
    const wave = ridges(seed + 5);
    c.lineCap = 'round';
    c.strokeStyle = '#000';
    const hairs = 110;
    for (let i = 0; i < hairs; i++) {
      const v = (i / (hairs - 1)) * 2 - 1;
      const edge = Math.abs(v);
      const from = h * 0.12 + edge ** 4 * h * 0.5 + r() * h * 0.12;
      const to = w - h * 0.1 - edge ** 3 * h * 0.8 - r() ** 3 * w * 0.3;
      c.globalAlpha = 0.5 + r() * 0.5;
      c.lineWidth = (h / hairs) * (1.1 + r() * 2.2);
      c.beginPath();
      for (let x = from; x <= to; x += 14) {
        const k = x / w;
        const y = h / 2 + v * h * 0.4 * (0.94 - 0.1 * k) + (wave(k * 3) - 0.4) * h * 0.09 + Math.sin(k * 5 + seed) * h * 0.02;
        if (x === from) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    return c.canvas;
  }
  /** A round bloom of ink with a torn edge. Used as a mask. */
  function blot(size, seed) {
    const c = sheet(size, size);
    const wave = ridges(seed);
    const m = size / 2;
    for (let q = 0; q < 26; q++) {
      c.globalAlpha = 0.09;
      c.beginPath();
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        const t = i === 160 ? 0 : i / 160;
        // Joined smoothly where the circle closes.
        const n = wave(t * 9 + q * 0.13) * (1 - t) + wave((t - 1) * 9 + 512 + q * 0.13) * t;
        const d = m * (0.66 + n * 0.3 - q * 0.006);
        c.lineTo(m + Math.cos(a) * d, m + Math.sin(a) * d);
      }
      c.fill();
    }
    return c.canvas;
  }
  /** The weave of old silk: threads a little lighter or darker than their neighbours. */
  function weave(size) {
    const c = sheet(size, size);
    const r = dice(11);
    for (let i = 0; i < size; i += 1) {
      for (const flat of [0, 1]) {
        const dark = r() < 0.5;
        c.fillStyle = dark ? `rgba(84,58,20,${r() * 0.085})` : `rgba(255,250,226,${r() * 0.12})`;
        if (flat) c.fillRect(0, i, size, 1);
        else c.fillRect(i, 0, 1, size);
      }
    }
    // Slubs, where a thread was spun thick.
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgba(96,66,24,${0.05 + r() * 0.09})`;
      c.fillRect(r() * size, Math.floor(r() * size), 12 + r() * 46, 1);
    }
    return c.canvas;
  }
  /**
   * Mountains in the old blue and green manner: azurite peaks, malachite slopes, a thread of gold along
   * each crest, and mist where one range stands behind another.
   */
  function hills(w, h, seed) {
    const c = sheet(w, h);
    const r = dice(seed);
    const RANGES = 5;
    for (let l = 0; l < RANGES; l++) {
      const near = l / (RANGES - 1);
      const wave = ridges(seed + l * 71);
      const base = h * (0.56 + near * 0.4);
      const tall = h * (0.62 - near * 0.24);
      const wide = 5.6 - near * 1.6;
      // Ranges gather to the sides and leave the middle open to the sky.
      const top = (x) => base - tall * wave((x / w) * wide + l * 11) * (0.42 + 0.72 * Math.abs((x / w) * 2 - 1 + (l % 2 ? 0.24 : -0.2)) ** 1.1);
      const far = 0.42 + near * 0.5;
      for (let x = 0; x < w; x += 2) {
        const y = top(x + 1);
        const g = c.createLinearGradient(0, y, 0, y + tall * 0.95);
        g.addColorStop(0, `rgba(${38 + near * 6},${88 + near * 8},${128 - near * 22},${far})`);
        g.addColorStop(0.32, `rgba(${58 + near * 4},${130 + near * 4},${118 - near * 14},${far * 0.86})`);
        g.addColorStop(0.7, `rgba(150,158,108,${far * 0.36})`);
        g.addColorStop(1, 'rgba(190,166,110,0)');
        c.fillStyle = g;
        c.fillRect(x, y, 2.4, tall);
      }
      // Dry strokes down the slopes give the rock its grain.
      c.lineCap = 'round';
      for (let i = 0; i < 520; i++) {
        const x = r() * w;
        const y = top(x) + r() ** 1.6 * tall * 0.6;
        const lean = Math.max(-14, Math.min(14, (top(x + 6) - top(x - 6)) * 0.9));
        const long = 6 + r() * 30 * (0.5 + near);
        c.strokeStyle = r() < 0.72 ? `rgba(18,34,38,${0.05 + r() * 0.16 * far})` : `rgba(206,232,196,${0.06 + r() * 0.12})`;
        c.lineWidth = 0.6 + r() * 1.7;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + lean * 0.3, y + long * 0.5, x + lean + (r() - 0.5) * 6, y + long);
        c.stroke();
      }
      for (const [style, thick, up] of [[`rgba(20,36,40,${0.5 * far})`, 1.5, 0.8], [`rgba(226,184,98,${0.75 * far})`, 1, -0.6]]) {
        c.strokeStyle = style;
        c.lineWidth = thick;
        c.beginPath();
        for (let x = 0; x <= w; x += 3) c.lineTo(x, top(x) + up);
        c.stroke();
      }
      // Pines, as dabs along the crests.
      for (let i = 0; i < 26 + l * 16; i++) {
        const x = r() * w;
        const y = top(x) + r() * tall * 0.16;
        c.fillStyle = `rgba(16,40,38,${0.28 + near * 0.4})`;
        for (let q = 0; q < 4 + near * 5; q++) {
          c.beginPath();
          c.ellipse(x + (r() - 0.5) * 14, y - r() * 9 * (0.6 + near), 1.4 + r() * 2.6, 0.8 + r(), 0, 0, 7);
          c.fill();
        }
      }
      if (l < RANGES - 1) {
        const m = c.createLinearGradient(0, base - tall * 0.1, 0, base + tall * 0.5);
        m.addColorStop(0, 'rgba(236,222,186,0)');
        m.addColorStop(0.6, 'rgba(236,222,186,.62)');
        m.addColorStop(1, 'rgba(236,222,186,0)');
        c.fillStyle = m;
        c.fillRect(0, base - tall * 0.1, w, tall * 0.6);
      }
    }
    // It fades out at the foot and the sides, as if the silk had worn.
    c.globalCompositeOperation = 'destination-in';
    const v = c.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, '#000');
    v.addColorStop(0.72, '#000');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
    return c.canvas;
  }
  return Object.fromEntries(
    Object.entries({ stroke: stroke(900, 128, 4), stroke2: stroke(620, 150, 23), blot: blot(420, 9), weave: weave(260), hills: hills(2000, 640, 21) }).map(([k, c]) => [k, c.toDataURL('image/webp', k === 'hills' ? 0.82 : 0.9)]),
  );
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const made = await page.evaluate(PAINTER);
await browser.close();
await mkdir('src/assets/ui', { recursive: true });
for (const [k, url] of Object.entries(made)) {
  const body = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  await writeFile(`src/assets/ui/${k}.webp`, body);
  console.log(`${k}.webp ${(body.length / 1024).toFixed(0)} KB`);
}
