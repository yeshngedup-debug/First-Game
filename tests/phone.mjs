// Plays the built game on a computer with a phone as the controller: npm run build && node tests/phone.mjs
// A real local server, one desktop browser and two emulated phones. Every touch goes through the touch screen.
import { connect } from 'node:net';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 5197, strictPort: false, host: true }, logLevel: 'error' });
const port = server.httpServer.address().port;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let bad = 0;
const ok = (label, pass, info = '') => {
  if (!pass) bad++;
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${label}${info ? `  ${info}` : ''}`);
};
const watch = (p, who) => {
  p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${who}: ${m.text()}`));
};

async function phone(url) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  watch(page, 'phone');
  await page.goto(url);
  const cdp = await ctx.newCDPSession(page);
  const fingers = new Map();
  const touch = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([id, [x, y]]) => ({ id, x, y })) });
  const t = {
    ctx, page,
    mid: async (s) => { const b = await page.locator(s).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
    down: (id, x, y) => (fingers.set(id, [x, y]), touch('touchStart')),
    move: async (id, x, y, steps = 6) => {
      const [a, b] = fingers.get(id);
      for (let i = 1; i <= steps; i++) {
        fingers.set(id, [a + ((x - a) * i) / steps, b + ((y - b) * i) / steps]);
        await touch('touchMove');
        await page.waitForTimeout(16);
      }
    },
    up: (id) => (fingers.delete(id), touch('touchEnd')),
    tap: async (s) => { await t.down(9, ...(await t.mid(s))); await page.waitForTimeout(50); await t.up(9); await page.waitForTimeout(120); },
    says: () => page.locator('.cover p').textContent(),
  };
  return t;
}

try {
  const desk = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const pc = await desk.newPage();
  watch(pc, 'computer');
  const run = (f, a) => pc.evaluate(f, a);
  const wait = (ms) => pc.waitForTimeout(ms);
  const till = (f, a) => pc.waitForFunction(f, a, { timeout: 8000 }).then(() => true, () => false);
  const shot = (p, n) => p.screenshot({ path: `artifacts/t-phone-${n}.png` });
  const junk = await new Promise((done) => {
    const s = connect(port, 'localhost', () => s.write('GET // HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'));
    s.on('close', () => done(true)).on('error', () => done(true));
    setTimeout(() => done(false), 3000);
  });
  ok('a malformed request is turned away', junk);
  await pc.goto(`http://localhost:${port}/?debug`);
  await pc.waitForSelector('.title', { timeout: 60000 });
  await wait(900);
  await shot(pc, '1-title');
  await pc.click('.phonebtn');
  const url = `http://${await pc.locator('.addr').textContent()}`;
  ok('code card names a network address', /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+\/pad\.html#[a-z2-9]{6}$/.test(url));
  await shot(pc, '2-code');

  const one = await phone(url);
  ok('phone joins and the card closes', await till(() => game.phone.on && !document.querySelector('.pair')));
  await shot(one.page, '3-start');
  await one.tap('.c-go');
  const two = await phone(url);
  await wait(400);
  ok('a second phone is refused', /Another phone/.test(await two.says()));
  await shot(two.page, '4-busy');

  // Menus: pointer on the computer, trackpad on the phone.
  await wait(200);
  ok('pointer waits on the main choice', await run(() => document.querySelector('.new').classList.contains('aim')));
  await shot(one.page, '5-track');
  await one.tap('.c-ok');
  ok('phone presses "Begin the path"', await till(() => !!document.querySelector('.title.choose')));
  const aimAt = async (sel) => {
    for (let i = 0; i < 40; i++) {
      const d = await run((s) => {
        const e = document.querySelector(s);
        const r = e.getBoundingClientRect();
        const c = document.querySelector('.cursor').getBoundingClientRect();
        return e.classList.contains('aim') ? null : [r.left + r.width / 2 - c.left, r.top + r.height / 2 - c.top];
      }, sel);
      if (!d) return true;
      const go = (v) => (Math.abs(v) > 12 ? Math.sign(v) * Math.min(90, Math.max(8, Math.abs(v) * 0.4)) : 0);
      await one.down(1, 380, 150);
      await one.move(1, 380 + go(d[0]), 150 + go(d[1]));
      await one.up(1);
      await wait(120);
    }
    return false;
  };
  const tapTrack = async () => { await one.down(1, 380, 150); await wait(40); await one.up(1); await wait(200); };
  ok('pointer reaches "Sister"', await aimAt('.duo button:last-child'));
  await tapTrack();
  await shot(pc, '6-pointer');
  ok('a tap on the trackpad chooses', await run(() => document.querySelector('.duo button:last-child').classList.contains('sel')));
  await aimAt('.begin');
  await tapTrack();
  ok('game starts from the phone', await till(() => game.started && game.state.s.female));
  await wait(500);

  // Sticks and buttons.
  const at = () => run(() => ({ x: game.player.pos.x, z: game.player.pos.z, yaw: game.cam.yaw }));
  const a = await at();
  await one.down(1, 120, 270);
  await one.move(1, 120, 200);
  await wait(500);
  await one.down(2, 480, 160);
  await one.move(2, 560, 160);
  await one.down(3, ...(await one.mid('.p-attack')));
  await wait(150);
  ok('sword held while moving', await run(() => game.input.held.has('attack') && game.input.my > 0.9));
  await shot(one.page, '7-pad');
  await shot(pc, '8-play');
  await wait(400);
  const b = await at();
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  ok('left thumb walks, right thumb turns', far > 3 && Math.abs(b.yaw - a.yaw) > 0.3, `${far.toFixed(1)} m, ${(b.yaw - a.yaw).toFixed(2)} rad`);
  for (const id of [3, 2, 1]) await one.up(id);
  await wait(200);
  ok('letting go stops', await run(() => game.input.mx === 0 && game.input.my === 0 && !game.input.held.has('attack')));
  const y0 = await run(() => { window.high = 0; const s = game.step.bind(game); game.step = (d) => { s(d); high = Math.max(high, game.player.pos.y); }; return game.player.pos.y; });
  await one.tap('.p-jump');
  await wait(900);
  ok('jump', (await run(() => high)) > y0 + 0.8);

  // Meditation. The game refuses it for a moment after a fight.
  await till(() => game.player.calm > 2.6 && game.player.mode === 'ground');
  await one.tap('.p-sit');
  ok('meditation screen', (await till(() => game.player.mode === 'sit')) && (await one.page.waitForSelector('.breathe:visible').then(() => true)));
  await run(() => { window.breaths = []; const t = game.meditation.tap.bind(game.meditation); game.meditation.tap = () => { breaths.push(+game.meditation.phase.toFixed(2)); t(); }; });
  await one.tap('.breathe');
  ok('breath tap lands', await run(() => breaths.length === 1));
  await shot(one.page, '9-sit');
  await one.tap('.c-rise');
  ok('rise', await till(() => game.player.mode !== 'sit'));

  // Found a sect with a typed name.
  await run(() => { game.state.add('stone', 900); game.player.teleport(-150, 98.5); });
  await one.page.waitForSelector('#pad > .use:visible');
  await wait(300);
  ok('phone names the action', /Found your sect/.test(await one.page.locator('#pad > .use').textContent()));
  await one.tap('#pad > .use');
  ok('panel opens', await till(() => game.ui.panels.isOpen));
  await wait(300);
  await aimAt('.own input');
  await tapTrack();
  await one.page.waitForSelector('.type:visible');
  await one.page.fill('.type input', 'Jade <b>Peak');
  await shot(one.page, '10-type');
  await one.page.press('.type input', 'Enter');
  await wait(200);
  await aimAt('[data-a=found]');
  await tapTrack();
  ok('sect named from the phone', await run(() => game.state.s.sect.name === 'Jade <b>Peak'));

  // Settings: scroll and a slider, then back.
  await wait(400);
  await one.tap('.c-menu');
  await wait(300);
  await aimAt('.t-sect');
  await tapTrack();
  await one.down(1, 810, 240);
  await one.move(1, 810, 60, 10);
  await one.up(1);
  await wait(150);
  ok('scroll strip', await run(() => document.querySelector('.body').scrollTop > 60));
  await aimAt('.t-opts');
  await tapTrack();
  await aimAt('[data-o=music]');
  const m0 = await run(() => game.state.s.opts.music);
  await tapTrack();
  await shot(pc, '11-settings');
  const m1 = await run(() => game.state.s.opts.music);
  ok('slider moves', m1 !== m0, `${m0} to ${m1}`);
  await one.tap('.c-back');
  ok('back closes the panel', await till(() => !game.ui.panels.isOpen));

  // Dropping out pauses, coming back resumes.
  await one.page.close();
  ok('losing the phone pauses the game', await till(() => game.phone.lost && !!document.querySelector('.pair')));
  const t0 = await run(() => game.time);
  await wait(400);
  ok('time stands still', (await run(() => game.time)) === t0);
  await shot(pc, '12-lost');
  one.page = await one.ctx.newPage();
  watch(one.page, 'phone');
  await one.page.goto(url);
  ok('the same phone picks it up again', await till(() => game.phone.on && !document.querySelector('.pair')));
  await wait(300);
  ok('and time runs', (await run(() => game.time)) > t0);

  // Reloading the computer keeps the phone. A free seat can be taken.
  await pc.reload();
  await pc.waitForSelector('.title', { timeout: 60000 });
  ok('phone stays joined when the computer reloads', await till(() => game.phone.on));
  await one.ctx.close();
  await till(() => game.phone.lost);
  await two.tap('.c-go');
  ok('another phone can take the free seat', await till(() => game.phone.on));
  await run(() => game.phone.stop());
  await wait(300);
  ok('stopping tells the phone', /stopped using/.test(await two.says()));
  await two.page.setViewportSize({ width: 390, height: 844 });
  await pc.click('.phonebtn');
  await wait(300);
  await two.tap('.c-go');
  ok('and it can join again', await till(() => game.phone.on));
  await two.tap('.c-go');
  await pc.click('.go');
  await wait(700);
  await shot(two.page, '13-upright');
  const clash = () => { const u = document.querySelector('#pad > .use').getBoundingClientRect(); return [...document.querySelectorAll('.pad:not(.off)')].filter((e) => { const r = e.getBoundingClientRect(); return u.width && r.left < u.right && r.right > u.left && r.top < u.bottom && r.bottom > u.top; }).map((e) => e.className); };
  const up = await two.page.evaluate(clash);
  await two.page.setViewportSize({ width: 667, height: 375 });
  const side = await two.page.evaluate(clash);
  ok('action button clears the others, upright and sideways', !up.length && !side.length, [...up, ...side].join(', '));
  ok('no console errors', !errors.length, errors.slice(0, 3).join(' | ').slice(0, 400));
} catch (e) {
  ok('ran to the end', false, e.message.slice(0, 500));
  console.log(errors.slice(0, 5));
}
await browser.close();
await server.close();
console.log(bad ? `\n${bad} failed` : '\nAll passed');
process.exit(bad ? 1 : 0);
