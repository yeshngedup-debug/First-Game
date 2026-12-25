import * as THREE from 'three';
import { load } from '../core/load';
import { lay, sheet } from './lens';
import { SKINS, U } from './materials';
import { pressBook } from './press';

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

async function read(name: string) {
  const url = pics[`../assets/skins/${name}.webp`];
  if (!url) throw new Error('no such picture');
  return load(url, 'blob');
}
/** The colours (0) or the leans (1) of all surfaces, drawn page by page. A page that cannot be read stays blank, and whatever wears it keeps its painted colour. */
async function drawn(renderer: THREE.WebGLRenderer, b: 0 | 1, size: number, sharp: number, one: () => void) {
  const to = book(size, sharp);
  // Smaller sizes of a page are drawn once, after the last page is in.
  to.texture.generateMipmaps = false;
  const page = (k: number, mat: THREE.ShaderMaterial) => lay(renderer, mat, to, k);
  plain.uniforms.uInk.value = b ? new THREE.Vector4(0.5, 0.5, 0.85, 0.5) : new THREE.Vector4(0.5, 0.5, 0.5, 1);
  for (let k = 0; k < SKINS.length; k++) page(k, plain);
  const todo = [...SKINS.entries()];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let q; (q = todo.shift()); ) {
        const [k, name] = q;
        try {
          const map = await createImageBitmap(await read(`${name}-${b ? 'd' : 'c'}`), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
          const t = new THREE.Texture(map);
          t.generateMipmaps = false;
          t.minFilter = t.magFilter = THREE.NearestFilter;
          t.flipY = false;
          t.needsUpdate = true;
          u.tFrom.value = t;
          u.uEvery.value = FULL / size;
          page(k, b ? form : tint);
          t.dispose();
          map.close();
        } catch (e) {
          console.warn(`Surface ${name} was not used:`, e);
        }
        one();
      }
    }),
  );
  // Drawing nothing into the first page is enough to have the smaller sizes made for all of them.
  const was = renderer.autoClear;
  renderer.autoClear = false;
  to.texture.generateMipmaps = true;
  renderer.setRenderTarget(to, 0);
  renderer.render(new THREE.Group(), new THREE.Camera());
  renderer.autoClear = was;
  renderer.setRenderTarget(null);
  return to.texture as THREE.Texture;
}

/** Loads the photographed surfaces into two books of pages on the graphics card, one page to a surface, `size` pixels square. */
export async function loadSkins(renderer: THREE.WebGLRenderer, size: number, done: (part: number) => void = () => {}) {
  const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let had = 0;
  const one = () => done(Math.min(1, ++had / (2 * SKINS.length)));
  // The leans stay as they are: their four numbers have nothing to do with each other, and pressed they would make the ground blocky.
  const [colours, leans] = await Promise.all([pressBook(SKINS.map((name) => () => read(`${name}-c`)), size, { holds: 'plain', turn: true, every: FULL / size, sharp }, one).then((t) => t ?? drawn(renderer, 0, size, sharp, one)), drawn(renderer, 1, size, sharp, one)]);
  const old = [U.uSkinC.value, U.uSkinD.value];
  U.uSkinC.value = colours;
  U.uSkinD.value = leans;
  old.forEach((t) => t.dispose());
}
