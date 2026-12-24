import { emblem } from './emblems';

const TRIGRAMS: [number, number, number][] = [[0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 1], [1, 0, 1], [0, 0, 0], [1, 1, 0], [1, 1, 1]];
/** The eight trigrams round a compass, water to the north and fire to the south. */
export const bagua = (cls = '', r = 84, k = 1) =>
  `<svg class="bagua ${cls}" viewBox="-100 -100 200 200" aria-hidden="true">${TRIGRAMS.map((t, i) => `<g transform="rotate(${i * 45}) translate(0 ${-r}) scale(${k})">${t.map((solid, j) => `<path d="${solid ? `M-9 ${5 - j * 5}h18` : `M-9 ${5 - j * 5}h7M2 ${5 - j * 5}h7`}"/>`).join('')}</g>`).join('')}</svg>`;

let count = 0;
/** An emblem in brushed ink. With `write`, its strokes are painted in order, taking that many seconds. */
export function brush(id: string, cls = '', write = 0, wait = 0) {
  const s = emblem(id);
  if (!write) return `<svg class="hz ${cls}" viewBox="0 0 1024 1024" aria-hidden="true">${s.map(([d]) => `<path fill-rule="evenodd" d="${d}"/>`).join('')}</svg>`;
  const own = `hz${++count}`;
  const long = s.map(([, m]) => {
    const p = m.split(' ').map(Number);
    let n = 120;
    for (let i = 2; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return n;
  });
  const all = long.reduce((a, b) => a + b, 0);
  let t = wait;
  return `<svg class="hz write ${cls}" viewBox="0 0 1024 1024" aria-hidden="true">${s.map(([d, m, w], i) => {
    const span = (long[i] / all) * write;
    const at = t;
    t += span;
    return `<clipPath id="${own}-${i}"><path clip-rule="evenodd" d="${d}"/></clipPath><polyline points="${m}" pathLength="100" clip-path="url(#${own}-${i})" style="stroke-width:${Math.round(w)};animation:write ${(span * 0.92).toFixed(3)}s ${at.toFixed(3)}s cubic-bezier(.4,.1,.5,1) both"/>`;
  }).join('')}</svg>`;
}
