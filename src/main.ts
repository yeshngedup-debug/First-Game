import '@fontsource/marcellus/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import { Game } from './game';

const ui = document.getElementById('ui')!;
const load = document.createElement('div');
load.className = 'loading';
load.innerHTML = '<h1>Ninefold Sky</h1><span class="bar"><i></i></span><p>Opening the gate</p>';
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
    return fail('This browser could not start 3D graphics. Try an up-to-date Chrome or Safari, and check that hardware acceleration is on.');
  }
  const bar = load.querySelector('i')!;
  const label = load.querySelector('p')!;
  await game.load((p, l) => {
    bar.style.transform = `scaleX(${p})`;
    label.textContent = l;
  });
  load.classList.add('gone');
  setTimeout(() => load.remove(), 700);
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
