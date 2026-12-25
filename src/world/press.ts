import * as THREE from 'three';
import { Press, type Holds, type Wish } from './blocks';

/** Null where pictures cannot be pressed. They look the same then, but take four times the room. */
let hand: Press | null = null;
let gl: WebGL2RenderingContext;
/** Whether a game is being played, which should not suffer from it. */
let soft = false;
export const pressSoftly = () => (soft = true);
/** What a picture that is not ready yet looks like: bare plaster, or a face that points straight up. */
const BLANK: Record<Holds, [number, number, number, number]> = { paint: [140, 130, 116, 255], clear: [140, 135, 125, 90], plain: [128, 255, 128, 255], lean: [128, 128, 255, 255] };
const blanks = new Map<Holds, WebGLTexture>();
/** Has the graphics card of the game press all pictures into blocks from now on. */
export function openPress(renderer: THREE.WebGLRenderer) {
  gl = renderer.getContext() as WebGL2RenderingContext;
  try {
    hand = new Press(gl, () => renderer.resetState());
    hand.ready.catch(shut);
  } catch (e) {
    shut(e);
  }
}
function shut(e: unknown) {
  console.warn('Pictures are not pressed:', e);
  hand = null;
}

/** Unpacked pictures are large: no more than this many lie about at a time. */
const HANDS = 4;
let busy = 0;
const waiting: (() => void)[] = [];
/** Those that can wait until nobody else does. */
const patient: (() => void)[] = [];
let line: Promise<unknown> = Promise.resolve();
const open = (file: Blob, turn = false) => createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: turn ? 'flipY' : 'from-image' });
/** Bytes of pictures the card may have waiting. Handed more than it has room for, it lets the whole page stand still until it caught up. */
const LOAD = 80 << 20;
const owed: { mark: WebGLSync; size: number }[] = [];
async function room(size: number) {
  while (owed.length && !gl.isContextLost()) {
    if (gl.getSyncParameter(owed[0].mark, gl.SYNC_STATUS) === gl.SIGNALED) gl.deleteSync(owed.shift()!.mark);
    else if (owed.reduce((s, q) => s + q.size, size) <= LOAD) return;
    else await new Promise((r) => setTimeout(r, 4));
  }
}
/** Unpacks a picture and has something done with it, one picture after another. */
async function inTurn<T>(file: Blob, f: (pic: ImageBitmap, free: () => void) => Promise<T>, late = false): Promise<T> {
  if (busy >= HANDS) await new Promise<void>((r) => (late ? patient : waiting).push(r));
  busy++;
  try {
    const pic = await open(file);
    let free!: () => void;
    const freed = new Promise<void>((r) => (free = r));
    const done = line.then(async () => {
      const size = pic.width * pic.height * 4;
      await room(size);
      const out = await f(pic, free);
      owed.push({ mark: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, size });
      gl.flush();
      return out;
    });
    // A moment between two of them, so that the page stays awake.
    line = Promise.race([freed, done.catch(() => {})]).then(() => new Promise((r) => setTimeout(r)));
    return await done;
  } finally {
    busy--;
    (waiting.shift() ?? patient.shift())?.();
  }
}

const space = ({ holds }: Wish) => (holds === 'paint' || holds === 'clear' ? THREE.SRGBColorSpace : THREE.NoColorSpace);
/** Something the press has made, for three.js to use like any other picture. */
function worn(t: WebGLTexture, wish: Wish) {
  const out = new THREE.ExternalTexture(t);
  out.format = wish.holds === 'lean' ? THREE.RED_GREEN_RGTC2_Format : THREE.RGBA_BPTC_Format;
  out.colorSpace = space(wish);
  out.wrapS = out.wrapT = THREE.RepeatWrapping;
  out.anisotropy = wish.sharp ?? 1;
  out.addEventListener('dispose', () => {
    if (out.sourceTexture !== blanks.get(wish.holds)) gl.deleteTexture(out.sourceTexture as WebGLTexture);
  });
  return out;
}
/** Late pictures that are still blank. */
const owing = new Set<Promise<unknown>>();
/** Settled when every place has its paint, or after `patience` milliseconds: on a busy card the rest fills in while one plays. */
export const painted = (patience: number) => Promise.race([Promise.all(owing), new Promise((r) => setTimeout(r, patience))]);
/**
 * A picture for the game to wear, as small as the graphics card can take it. A `late` one is given out blank, and fills in when all
 * others are done: it is for places so far away that nobody should have to wait long for their paint.
 */
export async function picture(file: Blob, wish: Wish, late = false): Promise<THREE.Texture> {
  await hand?.ready.catch(() => {});
  if (hand && late) {
    if (!blanks.has(wish.holds)) blanks.set(wish.holds, hand.blank(BLANK[wish.holds], wish.holds));
    const out = worn(blanks.get(wish.holds)!, wish);
    const done = inTurn(file, (pic, free) => hand!.press(pic, wish, soft, undefined, free), true).then(
      (t) => (out.sourceTexture = t),
      (e) => console.warn('A picture stays blank:', e),
    );
    owing.add(done);
    void done.then(() => owing.delete(done));
    return out;
  }
  if (hand) {
    try {
      return worn(await inTurn(file, (pic, free) => hand!.press(pic, wish, soft, undefined, free)), wish);
    } catch (e) {
      console.warn('A picture was not pressed:', e);
    }
  }
  // Clear dots keep the colour that was bled into them, or every leaf would get a dark rim.
  const t = new THREE.Texture(await open(file, wish.turn));
  t.flipY = false;
  t.colorSpace = space(wish);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = wish.sharp ?? 1;
  t.needsUpdate = true;
  // Once the graphics card has it, the page need not keep it as well: a large one is 64 MB.
  t.onUpdate = () => {
    (t.image as ImageBitmap).close();
    t.onUpdate = null;
  };
  return t;
}
/** Pictures of the same size as the pages of one book. Null if that cannot be done. */
export async function pressBook(pages: (() => Promise<Blob>)[], size: number, wish: Wish, one: () => void): Promise<THREE.Texture | null> {
  await hand?.ready.catch(() => {});
  if (!hand) return null;
  const t = hand.book(size, wish, pages.length);
  try {
    await Promise.all(
      pages.map(async (read, page) => {
        await inTurn(await read(), (pic) => hand!.press(pic, wish, soft, { t, page }));
        one();
      }),
    );
    return worn(t, wish);
  } catch (e) {
    console.warn('A book was not pressed:', e);
    gl.deleteTexture(t);
    return null;
  }
}
