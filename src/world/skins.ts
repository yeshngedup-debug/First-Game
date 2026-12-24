import * as THREE from 'three';
import { lay, sheet } from './lens';
import { SKINS, U } from './materials';

const pics = import.meta.glob<string>('../assets/skins/*.webp', { eager: true, query: '?url', import: 'default' });
/** Side of the pictures made by art/surfaces.py. */
const FULL = 1024;

const u = { tFrom: { value: null as THREE.Texture | null }, uEvery: { value: 1 } };
const GATHER = /* glsl */ `
  uniform sampler2D tFrom; uniform int uEvery;
  // The picture's first row is its top; ours is the bottom.
  vec4 get(int x0, int foot){
    ivec2 p = ivec2(gl_FragCoord.xy) * uEvery; vec4 s = vec4(0.0);
    for (int y = 0; y < uEvery; y++) for (int x = 0; x < uEvery; x++) s += texelFetch(tFrom, ivec2(x0 + p.x + x, foot - p.y - y), 0);
    return s / float(uEvery * uEvery);
  }`;
const tint = sheet(`${GATHER} void main(){ gl_FragColor = vec4(get(0, ${FULL - 1}).rgb, 1.0); }`, u);
const form = sheet(`${GATHER} void main(){ gl_FragColor = vec4(get(0, ${2 * FULL - 1}).r, get(${FULL}, ${2 * FULL - 1}).r, get(0, ${FULL - 1}).r, get(${FULL}, ${FULL - 1}).r); }`, u);
const plain = sheet('uniform vec4 uInk; void main(){ gl_FragColor = uInk; }', { uInk: { value: new THREE.Vector4() } });

function book(size: number, sharp: number) {
  return new THREE.WebGLArrayRenderTarget(size, size, SKINS.length, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: sharp,
  });
}

/**
 * Loads the photographed surfaces into two books of pages on the graphics card, one page to a surface, `size` pixels square.
 * A page that cannot be read stays blank, and whatever wears it keeps its painted colour.
 */
export async function loadSkins(renderer: THREE.WebGLRenderer, size: number, done: (part: number) => void = () => {}) {
  const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const books = [book(size, sharp), book(size, sharp)];
  const blank = [new THREE.Vector4(0.5, 0.5, 0.5, 1), new THREE.Vector4(0.5, 0.5, 0.85, 0.5)];
  // Smaller sizes of a page are drawn once, after the last page is in.
  for (const b of books) b.texture.generateMipmaps = false;
  const page = (b: number, k: number, mat: THREE.ShaderMaterial) => lay(renderer, mat, books[b], k);
  for (let k = 0; k < SKINS.length; k++)
    for (const b of [0, 1]) {
      plain.uniforms.uInk.value = blank[b];
      page(b, k, plain);
    }
  const todo = SKINS.flatMap((name, k) => [[name, k, 0], [name, k, 1]] as [string, number, number][]);
  let had = 0;
  const all = todo.length;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let q; (q = todo.shift()); ) {
        const [name, k, b] = q;
        try {
          const url = pics[`../assets/skins/${name}-${b ? 'd' : 'c'}.webp`];
          if (!url) throw new Error('no such picture');
          const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
          if (!res.ok) throw new Error(`${res.status}`);
          const map = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
          const t = new THREE.Texture(map);
          t.generateMipmaps = false;
          t.minFilter = t.magFilter = THREE.NearestFilter;
          t.flipY = false;
          t.needsUpdate = true;
          u.tFrom.value = t;
          u.uEvery.value = FULL / size;
          page(b, k, b ? form : tint);
          t.dispose();
          map.close();
        } catch (e) {
          console.warn(`Surface ${name} was not used:`, e);
        }
        done(++had / all);
      }
    }),
  );
  // Drawing nothing into the first page is enough to have the smaller sizes made for all of them.
  const was = renderer.autoClear;
  renderer.autoClear = false;
  for (const b of books) {
    b.texture.generateMipmaps = true;
    renderer.setRenderTarget(b, 0);
    renderer.render(new THREE.Group(), new THREE.Camera());
  }
  renderer.autoClear = was;
  renderer.setRenderTarget(null);
  const old = [U.uSkinC.value, U.uSkinD.value];
  U.uSkinC.value = books[0].texture;
  U.uSkinD.value = books[1].texture;
  old.forEach((t) => t.dispose());
}
