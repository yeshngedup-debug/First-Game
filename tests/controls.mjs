// Plays the built game with real keys and a real mouse, menus included: npm run build && node tests/controls.mjs [built folder]
// Also opens it as a phone would, which must lead to the controller and never to the game.
import { launch, ORIGIN } from './offline.mjs';

const dist = process.argv[2] ?? 'dist';
const t = await launch(dist, { viewport: { width: 1366, height: 768 } });
const { page, errors } = t;
let bad = 0;
const ok = (label, pass, info = '') => {
  if (!pass) bad++;
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${label}${info !== '' ? `  ${info}` : ''}`);
};
const run = (f, a) => page.evaluate(f, a);
const wait = (ms) => page.waitForTimeout(ms);
const key = (k) => page.keyboard.press(k, { delay: 40 });
const hold = async (k, ms) => { await page.keyboard.down(k); await wait(ms); await page.keyboard.up(k); };
const until = (f, ms = 4000, a) => page.waitForFunction(f, a, { timeout: ms, polling: 50 }).then(() => true, () => false);
const seen = (s) => run((q) => { const e = document.querySelector(q); return !!e && !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; }, s);

console.log('A phone that opens the game');
{
  const ctx = await t.browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36' });
  const p = await ctx.newPage();
  const { readFile } = await import('node:fs/promises');
  const { extname, join } = await import('node:path');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
  const asked = [];
  await ctx.route(`${ORIGIN}/**`, async (r) => {
    const path = new URL(r.request().url()).pathname.replace(/^\/$/, '/index.html');
    asked.push(path);
    try { await r.fulfill({ body: await readFile(join(dist, path)), contentType: TYPES[extname(path)] ?? 'application/octet-stream' }); } catch { await r.fulfill({ status: 404, body: '' }); }
  });
  await p.goto(ORIGIN);
  await p.waitForURL(/pad\.html/, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(500);
  ok('it is sent to the controller page', /pad\.html/.test(p.url()), p.url().replace(ORIGIN, ''));
  ok('and never downloads the game itself', !asked.some((a) => /boot|\.glb/.test(a)));
  ok('which says what to do', /computer/i.test(await p.locator('body').innerText()));
  await ctx.close();
}

console.log('From the title into the world, by keyboard alone');
await page.goto(`${ORIGIN}/?debug&solo`);
await page.waitForSelector('.title', { timeout: 90000 });
await run(() => { game.opts.quality = 0; game.applyOpts(); });
await wait(300);
await key('ArrowDown');
ok('arrows choose on the title', await run(() => document.activeElement?.classList.contains('way') ?? false));
await run(() => document.activeElement?.blur());
await key('Enter');
ok('Enter begins', await until(() => !!document.querySelector('.who')));
await key('Enter');
// The gate opens once the houses stand.
ok('Enter again steps through the gate', await until(() => game.started, 60000));
await until(() => game.input.enabled, 8000);
await wait(400);

console.log('Moving and looking');
const at = () => run(() => ({ x: game.player.pos.x, y: game.player.pos.y, z: game.player.pos.z, yaw: game.cam.yaw, mode: game.player.mode }));
let locked = await run(() => !!document.pointerLockElement);
if (!locked) { await page.mouse.click(700, 380); locked = await until(() => !!document.pointerLockElement, 3000); }
ok('the mouse belongs to the view', locked);
// Right after the gate the game meets everything for the first time and halts now and then. The walk is measured once it runs evenly.
await run(() => Promise.race([new Promise((r) => setTimeout(r, 8000)), new Promise((r) => { let [n, was] = [0, performance.now()]; const f = (t) => { n = t - was < 50 ? n + 1 : 0; was = t; if (n > 30) r(); else requestAnimationFrame(f); }; requestAnimationFrame(f); })]));
let a = await at();
await hold('KeyW', 900);
let b = await at();
ok('W walks', Math.hypot(b.x - a.x, b.z - a.z) > 2, `${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m`);
await page.mouse.move(700, 380);
await page.mouse.move(980, 380, { steps: 8 });
await wait(250);
a = await at();
ok('the mouse turns the view', Math.abs(a.yaw - b.yaw) > 0.3, `${Math.abs(a.yaw - b.yaw).toFixed(2)} rad`);
await page.keyboard.down('Space');
ok('Space jumps', await until(() => game.player.mode === 'air' || game.player.mode === 'glide', 1200));
await page.keyboard.up('Space');
await until(() => game.player.mode === 'ground', 5000);

console.log('Fighting');
await run(() => { window.blows = 0; const p = game.player, o = p.strike ?? null; const q = game.audio.play.bind(game.audio); game.audio.play = (id, ...r) => { if (id === 'swing') window.blows++; return q(id, ...r); }; });
await page.mouse.down();
await wait(60);
await page.mouse.up();
await wait(1100);
const one = await run(() => window.blows);
ok('one click is one blow', one === 1, one);
await page.mouse.down();
await wait(1900);
await page.mouse.up();
const more = (await run(() => window.blows)) - one;
ok('holding goes on through the combination', more >= 3, more);
await wait(700);
a = await at();
await page.mouse.click(700, 380, { button: 'right' });
await wait(500);
b = await at();
ok('the right button dodges', Math.hypot(b.x - a.x, b.z - a.z) > 1.5, `${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m`);

console.log('Meditating');
await until(() => game.player.mode === 'ground', 3000);
await key('KeyC');
ok('C sits down', await until(() => game.player.mode === 'sit', 3000));
await key('KeyC');
ok('C stands up again', await until(() => game.player.mode === 'ground', 3000));

console.log('The scroll');
await key('Tab');
ok('Tab opens it and the world waits', (await until(() => game.ui.panels.open || !document.querySelector('.scroll.off'), 2000)) && (await seen('.scroll .tags')));
ok('the mouse is free', await until(() => !document.pointerLockElement, 1500));
const page0 = await run(() => document.querySelector('.scroll h1, .scroll h2')?.textContent);
await key('KeyE');
await wait(250);
const page1 = await run(() => document.querySelector('.scroll h1, .scroll h2')?.textContent);
ok('E turns to the next page', page0 !== page1, `${page0} to ${page1}`);
await key('KeyM');
await wait(300);
ok('M goes to the map', await run(() => /world/i.test(document.querySelector('.scroll header')?.textContent ?? '')));
await key('Escape');
ok('Esc closes it', await until(() => !!document.querySelector('.scroll.off'), 1500));
ok('and the mouse comes back', await until(() => !!document.pointerLockElement, 4000));

console.log('Changing a key');
await run(() => game.ui.panels.open('opts'));
await wait(300);
ok('settings are open', await run(() => /Settings/.test(document.querySelector('.scroll header')?.textContent ?? '')));
const slot = (name) => page.locator('.scroll .body :text-is("' + name + '")').locator('xpath=..').locator('button').first();
await slot('Forward').click();
await key('KeyI');
await wait(200);
ok('Forward moves to I', await run(() => game.keys.acts('KeyI').includes('north') && !game.keys.acts('KeyW').includes('north')));
await slot('Meditate, dive, sink').click();
await key('KeyI');
await wait(200);
ok('a key in use is swapped, never doubled', await run(() => game.keys.acts('KeyI').join() === 'sit' && game.keys.acts('KeyC').join() === 'north'));
await key('Escape');
await until(() => !!document.querySelector('.scroll.off'), 1500);
await until(() => game.input.enabled, 1500);
a = await at();
await hold('KeyC', 700);
b = await at();
ok('the new key walks', Math.hypot(b.x - a.x, b.z - a.z) > 1.4, `${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m`);
await run(() => game.ui.panels.open('opts'));
await wait(300);
await page.locator('.scroll button', { hasText: 'usual keys' }).click();
await wait(150);
ok('the usual keys come back', await run(() => game.keys.acts('KeyW').includes('north') && game.keys.acts('KeyC').includes('sit')));
await key('Escape');
await until(() => !!document.querySelector('.scroll.off'), 1500);

console.log('Resting');
await until(() => !!document.pointerLockElement, 4000);
await run(() => document.exitPointerLock());
ok('losing the mouse opens the rest page', await until(() => !!document.querySelector('.rest'), 2000));
const still = await run(() => game.time ?? performance.now());
await key('Enter');
ok('Enter goes on', await until(() => !document.querySelector('.rest'), 1500));
await until(() => game.input.enabled, 2000);
await page.keyboard.down('KeyW');
await wait(200);
await run(() => window.dispatchEvent(new Event('blur')));
await wait(60);
ok('going to another window lets go of every key', await run(() => game.input.held.size === 0));
await page.keyboard.up('KeyW');

console.log('Talking');
if (await seen('.rest')) await key('Enter');
await run(() => { const p = game.partners.list[0].pos; game.player.teleport(p.x + 1.4, p.z + 1.2); });
ok('the sign shows the key', await until(() => !game.ui.q.use.classList.contains('off') && /Speak with/.test(game.ui.q.use.textContent), 8000));
await key('KeyE');
ok('E speaks', await until(() => game.ui.talking, 2500));
await wait(500);
ok('the choices are numbered', await run(() => document.querySelectorAll('.talk button').length >= 1));
await key('Escape');
ok('Esc says farewell', await until(() => !game.ui.talking, 2500));

console.log('Leaving and coming back');
await until(() => !!document.pointerLockElement, 4000);
await run(() => game.leave());
ok('back at the title, journey kept', await until(() => !!document.querySelector('.title') && !game.started, 20000));
await wait(300);
await key('Enter');
ok('Enter continues it', await until(() => window.game?.started, 20000));

const real = errors.filter((e) => !/favicon/.test(e));
ok('no errors on any page', !real.length, real.slice(0, 3).join(' | '));
console.log(bad ? `${bad} failed` : 'all good');
await t.browser.close();
process.exit(bad ? 1 : 0);
