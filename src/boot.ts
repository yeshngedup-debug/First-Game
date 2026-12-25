import '@fontsource/marcellus/latin-400.css';
import '@fontsource/kaushan-script/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './ui/base.css';
import './style.css';
import './ui/society.css';
import { Game } from './game';
import { brush } from './ui/ink';

const ui = document.getElementById('ui')!;
const load = document.createElement('div');
load.className = 'loading silk';
load.innerHTML = `${brush('dao', 'way', 1)}<h1 class="lettered">Ninefold Sky</h1><p>Opening the gate</p>`;
ui.append(load);
const fail = (msg: string) => {
  load.innerHTML = `<h1>Ninefold Sky</h1><p>${msg}</p>`;
  load.classList.add('failed');
  ui.append(load);
};

async function boot() {
  let game: Game;
  try {
    game = new Game(document.getElementById('view') as HTMLCanvasElement);
  } catch (e) {
    console.error(e);
    return fail('This browser could not start 3D graphics. Try an up-to-date Chrome or Edge, and check that hardware acceleration is on.');
  }
  // The turning ring is painted stroke by stroke as the world comes together.
  const strokes = [...load.querySelectorAll('polyline')];
  for (const s of strokes) s.style.animation = 'none';
  const write = (p: number) => strokes.forEach((s, i) => (s.style.strokeDashoffset = String(101 * (1 - Math.max(0, Math.min(1, p * strokes.length - i))))));
  write(0);
  const label = load.querySelector('p')!;
  await game.load((p, l) => {
    write(p);
    label.textContent = l;
  });
  write(1);
  if (game.chosen) await game.world.ready;
  load.classList.add('gone');
  setTimeout(() => load.remove(), 900);
  if (new URLSearchParams(location.search).has('debug') || import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
  if (!game.resumeNew()) game.run();
}
boot().catch((e) => {
  console.error(e);
  fail('Something went wrong while the world was loading. Reload the page to try again.');
});

document.getElementById('view')!.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fail('The graphics were interrupted. Your journey is saved. Reload the page to continue.');
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
