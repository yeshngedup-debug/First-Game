// Two players in one realm, each in a browser of their own, with real keys: npm run build && node tests/realm.mjs [built folder]
// The realm lives in memory and nothing happens in it by itself, so every run is the same.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { openRealm } from '../server/realm-link.mjs';

const dist = process.argv[2] ?? 'dist';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const web = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  try {
    const body = await readFile(join(dist, p === '/' ? 'index.html' : p));
    res.writeHead(200, { 'content-type': p === '/' ? 'text/html' : (TYPES[extname(p)] ?? 'application/octet-stream') });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
const { realm, close } = await openRealm(web, { calm: true });
await new Promise((f) => web.listen(0, '127.0.0.1', f));
const at = `http://127.0.0.1:${web.address().port}/?debug`;

let bad = 0;
const ok = (label, pass, info = '') => {
  if (!pass) bad++;
  console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${label}${info !== '' && !pass ? `  ${JSON.stringify(info)}` : ''}`);
};
const start = performance.now();
const part = (t) => console.log(`${t}  (${Math.round((performance.now() - start) / 1000)} s)`);
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const errors = [];

/** One player at a window of their own. */
class Player {
  constructor(name, female) {
    Object.assign(this, { name, female });
  }
  async open() {
    this.browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
    const ctx = await this.browser.newContext({ serviceWorkers: 'block', viewport: { width: 1024, height: 576 } });
    this.page = await ctx.newPage();
    this.page.setDefaultTimeout(15000);
    this.page.on('console', (m) => m.type() === 'error' && errors.push(`${this.name}: ${m.text().slice(0, 400)}`));
    this.page.on('pageerror', (e) => errors.push(`${this.name}: ${(e.stack || e.message).slice(0, 600)}`));
    // Without a hold on the mouse in a window nobody sees, clicks count as strikes all the same.
    await this.page.addInitScript(() => delete Element.prototype.requestPointerLock);
    await this.page.goto(at);
    await this.page.waitForSelector('.title', { timeout: 90000 });
    await this.run(() => {
      game.opts.quality = 0;
      game.applyOpts();
      game.saveOpts();
    });
  }
  run(f, a) {
    return this.page.evaluate(f, a);
  }
  key(k) {
    return this.page.keyboard.press(k, { delay: 40 });
  }
  until(f, a, ms = 6000) {
    return this.page.waitForFunction(f, a, { timeout: ms, polling: 50 }).then(() => true, () => false);
  }
  async inside() {
    const yes = await this.until(() => window.game?.started && game.input.enabled, null, 60000);
    await this.run(() => {
      game.input.locked = true;
    });
    return yes;
  }
  async say(x) {
    await this.key('Enter');
    await this.page.keyboard.type(x);
    await this.key('Enter');
  }
  /** What the talk menu offers. */
  choices() {
    return this.run(() => [...document.querySelectorAll('.pick')].map((e) => ({ x: e.innerText.replace(/\n/g, ' '), off: e.disabled })));
  }
  async choose(x) {
    const i = (await this.choices()).findIndex((q) => q.x.includes(x));
    if (i < 0) return false;
    await this.run((n) => document.querySelectorAll('.pick')[n].click(), i);
    return true;
  }
}
const wei = new Player('Wei Long', false);
const lan = new Player('Lan Yue', true);
const both = (f) => Promise.all([wei, lan].map(f));
/** Wei Long steps up to Lan Yue, and each looks at the other. */
const meet = async () => {
  await wei.run(() => {
    const f = game.realm.fellows.list[0];
    game.player.pos.set(f.pos.x + 1.5, f.pos.y, f.pos.z + 0.6);
    game.player.yaw = game.cam.yaw = Math.atan2(-1.5, -0.6);
  });
  await lan.run(() => {
    game.player.yaw = game.cam.yaw = Math.atan2(1.5, 0.6);
  });
  await wait(350);
};
const speak = async () => {
  for (let i = 0; i < 4; i++) {
    await meet();
    await wei.until(() => /^Speak with Lan/.test(game.context()?.label ?? ''), null, 2000);
    await wei.key('KeyE');
    if (await wei.until(() => document.querySelectorAll('.pick').length > 3, null, 2500)) return;
  }
};

try {
  await both((p) => p.open());

  part('One gate for everybody');
  ok('the title leads into the shared world', (await wei.run(() => document.querySelector('.ways').innerText)).includes('One world, shared with everybody'));
  await both(async (p) => {
    await p.page.click('.way.new');
    await p.page.fill('[name=username]', p.name);
    if (p.female) await p.page.click('.duo button:nth-child(2)');
  });
  await wei.page.click('.way.begin');
  ok('nobody comes in without a password', (await wei.run(() => document.querySelector('.why').textContent)).includes('password'));
  await both((p) => p.page.fill('[name=password]', 'long enough'));
  await wei.page.click('.way.begin');
  ok('the first one steps through', await wei.inside());
  await lan.page.fill('[name=username]', 'WEI LONG');
  await lan.key('Enter');
  ok('a name is taken once', await lan.until(() => document.querySelector('.why').textContent.length > 5));
  await lan.page.fill('[name=username]', lan.name);
  await lan.page.click('.way.begin');
  ok('the second one comes into the same world', await lan.inside());
  ok('and they see each other', (await both((p) => p.until(() => game.realm.fellows.list[0]?.human))).every(Boolean));
  ok('nothing is kept in the browser but a key', await wei.run(() => !localStorage['ninefold-sky-save'] && !JSON.stringify(localStorage).includes('long enough')));

  part('Words');
  const from = await lan.run(() => game.player.pos.toArray());
  await lan.say('Peace, <b>friend</b> wasd');
  ok('what one says the other reads, as plain text', await wei.until(() => document.querySelector('.chat ol').textContent.includes('Peace, <b>friend</b> wasd') && !document.querySelector('.chat ol b b')));
  ok('and writing moves nobody', await lan.run((q) => Math.hypot(game.player.pos.x - q[0], game.player.pos.z - q[2]) < 0.5 && !game.ui.society.writing, from));

  part('Teams and pendants');
  await speak();
  const menu = await wei.choices();
  ok('a stranger can be asked for a team, a duel and a gift', ['travel together', 'duel', 'gift'].every((x) => menu.some((q) => q.x.includes(x) && !q.off)), menu);
  ok('the pendants have their price', menu.some((q) => q.x.includes('pendants') && q.off && q.x.includes('Missing')), menu);
  await wei.choose('travel together');
  await lan.until(() => document.querySelector('.offer'));
  await lan.key('KeyY');
  ok('Y accepts, and both are in one team', (await both((p) => p.until(() => game.realm.team.all.length === 2 && !!document.querySelector('.mates li')))).every(Boolean));
  await wei.run(() => {
    game.state.add('lotus', 2, true);
    game.state.add('stone', 500, true);
  });
  const stones = await wei.run(() => game.state.count('stone'));
  await speak();
  await wei.choose('pendants');
  await lan.until(() => document.querySelector('.offer.k-dao'));
  await lan.key('KeyY');
  ok('a man and a woman become Dao partners', (await wei.until(() => game.realm.me.dao?.name === 'Lan Yue')) && (await lan.until(() => game.realm.me.dao?.name === 'Wei Long')));
  ok('and the pendants are paid for', await wei.run((n) => game.state.count('lotus') === 0 && game.state.count('stone') === n - 30, stones));
  await wait(400);
  await meet();
  await both((p) => p.key('KeyC'));
  ok('side by side they draw in more qi', await wei.until(() => game.meditation.sources().some((q) => /Dao|together/i.test(q[0])), null, 5000), await wei.run(() => game.meditation.sources()));
  await both((p) => p.key('KeyC'));
  await both((p) => p.until(() => game.player.mode === 'ground'));

  part('A duel');
  await meet();
  await wei.run(() => game.realm.ask('spar', game.realm.fellows.list[0].id));
  await lan.until(() => document.querySelector('.offer.k-spar'));
  await lan.key('KeyY');
  ok('both are called to it', (await both((p) => p.until(() => !!game.realm.duel))).every(Boolean));
  // On a busy computer the count goes slower than the clock on the wall.
  await both((p) => p.until(() => game.realm.duel?.wait <= 0, null, 20000));
  const strike = async (n) => {
    for (let i = 0; i < n && (await lan.run(() => !!game.realm.duel)); i++) {
      if (i % 6 === 0) await meet();
      await wei.page.mouse.down();
      await wait(50);
      await wei.page.mouse.up();
      await wait(230);
    }
  };
  await strike(4);
  const left = await lan.run(() => game.realm.duel?.hp ?? 0);
  ok('a blow lands on the other one, wherever they sit', left < 1, left);
  // The rest of a long fight is left out.
  await lan.run(() => {
    if (game.realm.duel) game.realm.duel.hp = Math.min(game.realm.duel.hp, 0.12);
  });
  await strike(16);
  ok('blows decide it', await wei.until(() => !game.realm.duel && game.realm.me.wins === 1), await wei.run(() => game.realm.me.wins));
  ok('and nobody is hurt by it', await lan.run(() => game.player.alive && game.state.s.hp >= game.state.maxHp * 0.9));

  part('Beasts');
  const camp = await wei.run(() => {
    const p = game.player.pos;
    const far = (c) => Math.hypot(c.x - p.x, c.z - p.z);
    return game.enemies.camps.filter((c) => !c.boss).map((c) => ({ x: c.x, z: c.z, d: far(c) })).sort((a, b) => a.d - b.d)[0];
  });
  await both((p) => p.run(([c, d]) => {
    game.player.teleport(c.x + d, c.z + 3);
    game.player.iframe = 1e9;
    game.player.yaw = game.cam.yaw = Math.atan2(-d, -3);
  }, [camp, p === wei ? 9 : 11]));
  await both((p) => p.until(() => game.enemies.list.some((e) => !e.dead && e.pack), null, 12000));
  await wait(1200);
  const herd = () => both((p) => p.run(() => game.enemies.list.filter((e) => !e.dead && e.pack).map((e) => ({ n: e.nid, kind: e.kind, far: e.far, x: e.pos.x, z: e.pos.z })).sort((a, b) => a.n - b.n)));
  const [mine, theirs] = await herd();
  ok('both stand before the same beasts', mine.length > 0 && mine.length === theirs.length && mine.every((e, i) => e.kind === theirs[i].kind && Math.hypot(e.x - theirs[i].x, e.z - theirs[i].z) < 2.5), { mine, theirs });
  ok('and one computer moves them', mine.every((e, i) => e.far !== theirs[i]?.far));
  const wealth = () => both((p) => p.run(() => game.state.s.qi + game.state.level * 1e6));
  const before = await wealth();
  await both((p) => p.run(() => {
    for (const e of game.enemies.list) if (!e.dead && e.pack) e.hurt(e.maxHp * 0.7, game.player.pos);
  }));
  ok('what both have struck falls in both windows', (await both((p) => p.until(() => !game.enemies.list.some((e) => !e.dead && e.pack), null, 8000))).every(Boolean), await herd());
  // The spoils take a moment to fly to them.
  ok('and both are the richer for it', (await both((p) => p.until((q) => game.state.s.qi + game.state.level * 1e6 > q, before[p === wei ? 0 : 1], 8000))).every(Boolean), { before, after: await wealth() });

  part('A sect');
  await both((p) => p.run((d) => {
    const at = game.sect.heart.pos;
    game.state.add('stone', 400, true);
    game.state.add('bamboo', 60, true);
    game.player.teleport(at.x + d, at.z + 4, at.y + 3);
  }, p === wei ? 2 : 4));
  await wei.until(() => /heart|sect/i.test(game.context()?.label ?? ''));
  await wei.key('KeyE');
  await wei.page.waitForSelector('.own input');
  await wei.page.fill('.own input', 'Azure Peak Sect');
  await wei.page.click('[data-a=found]');
  ok('one founds it', await wei.until(() => game.realm.me.sect?.rank === 'master' && game.state.s.sect.founded));
  await lan.key('KeyT');
  await lan.page.click('[data-a=join]');
  await wei.until(() => game.realm.sect?.asks.length === 1);
  await wei.run(() => game.ui.panels.close());
  await wait(200);
  await wei.key('KeyT');
  await wei.page.click('[data-a=page][data-v=members]');
  await wei.page.click('[data-a=letter][data-v=yes]');
  ok('the other asks and is taken in', await lan.until(() => game.realm.me.sect?.name === 'Azure Peak Sect' && game.state.s.sect.founded));
  await wei.page.click('[data-a=page][data-v=halls]');
  await wei.page.click('[data-a=build][data-v=quarters]');
  ok('what one builds stands for both', (await both((p) => p.until(() => game.state.s.sect.lv.quarters === 1))).every(Boolean));
  await both((p) => p.run(() => game.ui.panels.close()));

  part('Falling, and the line');
  await wei.until(() => game.realm.fellows.list.length === 1);
  await meet();
  await wei.run(() => {
    game.player.iframe = 0;
    game.player.hurt(1e9, game.player.pos.clone().setX(game.player.pos.x + 1));
  });
  ok('whoever is near can help', await lan.until(() => /Help Wei Long up/.test(game.context()?.label ?? '')), await lan.run(() => game.context()?.label));
  await lan.key('KeyE');
  ok('and the fallen one stands again', await wei.until(() => game.player.alive));
  const id = await wei.run(() => game.realm.me.id);
  realm.here.get(id).link.close();
  ok('a broken line is told of', await wei.until(() => !document.querySelector('.torn').classList.contains('off'), null, 3000));
  ok('and mends by itself, with team, partner and sect as they were', await wei.until(() => game.realm.state === 'in' && game.realm.team.all.length === 2 && game.realm.me.dao?.name === 'Lan Yue' && game.realm.me.sect?.name === 'Azure Peak Sect' && game.realm.fellows.list.length === 1, null, 12000));
  const goods = () => wei.run(() => [game.realm.me.name, game.state.level, game.state.count('stone')]);
  const had = await goods();
  await wei.run(() => game.state.save());
  await wait(400);
  await wei.page.reload();
  await wei.page.waitForSelector('.way.go', { timeout: 60000 });
  await wei.page.click('.way.go');
  await wei.inside();
  // The disciples have gone on working in between.
  const now = await goods();
  ok('after loading the page again everything is where it was', now[0] === had[0] && now[1] >= had[1] && now[2] >= had[2], [had, now]);
  ok('no errors in either window', !errors.length, errors);
} catch (e) {
  bad++;
  console.log('  FAIL', (e.stack || e).slice(0, 900), errors.slice(0, 5));
}
await both((p) => p.browser?.close());
close();
web.close();
console.log(bad ? `\n${bad} FAILED` : '\nAll passed');
process.exit(bad ? 1 : 0);
