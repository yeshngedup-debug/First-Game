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
    this.ctx = await this.browser.newContext({ serviceWorkers: 'block', viewport: { width: 1024, height: 576 } });
    await this.window();
  }
  /** Another window of the same browser. From here on it is the one that is played in. */
  async window() {
    this.page = await this.ctx.newPage();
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
  /** One stroke with the left button. */
  async click() {
    await this.page.mouse.down();
    await wait(60);
    await this.page.mouse.up();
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

  part('Characters and weapons');
  const seen = (p, look, arm) => p.until(([l, a]) => { const f = game.realm.fellows.list[0]; return f?.card.look === l && f.arms === a && f.human?.arm === a.slice(0, -1); }, [look, arm]);
  ok('each carries what they grew up with', (await seen(lan, 0, 'sword1')) && (await seen(wei, 0, 'twin1')));
  await wei.run(() => game.ui.panels.open('opts'));
  await wei.page.click('[data-a=look][data-n="1"]');
  await wei.key('Escape');
  ok('whoever takes another shape is seen in it, with its weapon in hand', await seen(lan, 1, 'sabre1'));
  await meet();
  await wei.key('Digit1');
  ok('an art of the sabre is seen as one', await lan.until(() => game.realm.fellows.list[0].form, null, 2500));
  await lan.run(() => { const g = game; g.state.add('stone', 160, true); g.state.add('ore', 12, true); g.sect.make('fan1'); });
  ok('a new weapon out of the forge is seen too', (await seen(wei, 0, 'fan1')) && (await lan.run(() => game.sect.carry('twin1') !== false)) && (await seen(wei, 0, 'twin1')));

  part('Words');
  const from = await lan.run(() => game.player.pos.toArray());
  await lan.say('Peace, <b>friend</b> wasd');
  ok('what one says the other reads, as plain text', await wei.until(() => document.querySelector('.chat ol').textContent.includes('Peace, <b>friend</b> wasd') && !document.querySelector('.chat ol b b')));
  ok('and writing moves nobody', await lan.run((q) => Math.hypot(game.player.pos.x - q[0], game.player.pos.z - q[2]) < 0.5 && !game.ui.society.writing, from));

  part('Blood, and the hunt of Heaven');
  const spot = await wei.run(() => {
    const e = game.enemies;
    for (let r = 130; r < 420; r += 20) for (let k = 0; k < 16; k++) {
      const [x, z] = [60 + Math.cos(k * 0.39) * r, 420 + Math.sin(k * 0.39) * r];
      if (e.flat(x, z) && !e.camps.some((c) => Math.hypot(c.x - x, c.z - z) < 90)) return [x, z];
    }
  });
  /** The first deals so many blows, or goes on until the other one has fallen. */
  const fight = async (p, q, n) => {
    for (let i = 0; i < n && (await q.run(() => game.player.alive)); i++) {
      if (i % 5 === 0) await p.run(() => {
        const [f, me] = [game.realm.fellows.list[0]?.pos, game.player.pos];
        if (!f) return;
        if (me.distanceTo(f) > 3) me.set(f.x + 1.8, f.y, f.z);
        game.player.yaw = game.cam.yaw = Math.atan2(f.x - me.x, f.z - me.z);
      });
      await p.page.mouse.down();
      await wait(50);
      await p.page.mouse.up();
      await wait(230);
    }
  };
  const health = (p) => p.run(() => game.state.s.hp / game.state.maxHp);
  const has = (p) => p.run(() => ({ stone: game.state.count('stone'), level: game.state.level }));
  await wei.key('KeyZ');
  ok('Z bares the blade, but not against anybody in a town', await wei.until(() => game.realm.blood.intent && !game.realm.foes.length));
  await wei.key('KeyZ');
  await both((p) => p.run(([x, z]) => {
    game.player.teleport(x, z);
    game.state.add('stone', 500, true);
    game.state.save();
  }, [spot[0] + (p === wei ? 0 : 2.4), spot[1]]));
  await wait(700);
  await fight(wei, lan, 3);
  ok('a sheathed blade hurts nobody', (await health(lan)) > 0.99);
  await wei.key('KeyZ');
  await wei.until(() => game.realm.foes.length === 1);
  await fight(wei, lan, 3);
  ok('a bared one does', (await health(lan)) < 0.99, await health(lan));
  await wei.run(() => { game.player.cds.fill(0); game.player.spirit = game.state.maxSpirit; });
  await lan.run(() => { game.state.s.hp = game.state.maxHp; });
  await wei.key('Digit1');
  ok('and so do the arts of the weapon', await lan.until(() => game.state.s.hp < game.state.maxHp * 0.99, null, 3000), await health(lan));
  ok('whoever is struck may strike back, and cannot slip away', await lan.until(() => game.realm.foes.length === 1 && !game.travel('village')));
  // Most of a long fight is left out.
  const weaken = (p) => p.run(() => {
    game.state.s.hp = Math.min(game.state.s.hp, game.state.maxHp * 0.12);
  });
  const rich = [await has(wei), await has(lan)];
  await weaken(lan);
  await fight(wei, lan, 40);
  ok('the slain one learns whose blade it was', await lan.until(() => !game.player.alive && document.body.innerText.includes('Slain by Wei Long')));
  ok('and a tenth of what they carried is gone', await lan.until((n) => game.state.count('stone') === n - Math.floor(n / 10), rich[1].stone), [rich, await has(lan)]);
  ok('it goes to the killer, with the guilt', await wei.until((n) => game.state.count('stone') === n && game.realm.me.sin === 1, rich[0].stone + Math.floor(rich[1].stone / 10)), [rich, await has(wei)]);
  ok('they rise again, and Heaven shields them', (await lan.until(() => game.player.alive && game.realm.me.shield, null, 15000)) && (await wei.until(() => !game.realm.foes.length)));
  // The next murder is one too many. The killer stands a realm above the other by now.
  await wei.run(() => {
    game.state.s.realm = 2;
    game.state.s.stage = 1;
    game.state.save();
  });
  const killer = [...realm.souls.values()].find((s) => s.name === 'Wei Long');
  const victim = [...realm.souls.values()].find((s) => s.name === 'Lan Yue');
  await wait(400);
  killer.sin = 2;
  victim.shield = 0;
  realm.show(victim.id);
  await lan.run(([x, z]) => {
    game.player.teleport(x + 2.4, z);
    game.state.s.hp = game.state.maxHp;
  }, spot);
  await wei.run(([x, z]) => game.player.teleport(x, z), spot);
  await wei.until(() => game.realm.foes.length === 1);
  await wait(500);
  await weaken(lan);
  await fight(wei, lan, 40);
  ok('too many murders, and Heaven hunts the killer', (await wei.until(() => !!game.realm.blood.mine)) && killer.mark?.left > 590_000, killer);
  ok('everybody sees where they are, and for how long', await lan.until(() => game.realm.blood.marks.size === 1 && /Heaven hunts Wei Long/.test(document.body.innerText) && !!document.querySelector('.mark.hunted')));
  ok('and no waystone takes them away', await wei.run(() => !game.travel('village')));
  await lan.until(() => game.player.alive, null, 15000);
  const [prey, hunter] = [await has(wei), await has(lan)];
  await lan.run(() => {
    game.state.s.hp = game.state.maxHp;
    const q = [...game.realm.blood.marks.values()][0].pos;
    game.player.teleport(q.x + 2, q.z);
  });
  ok('the hunted one is fair game without any baring', await lan.until(() => !game.realm.blood.intent && game.realm.foes.length === 1));
  await wait(500);
  await weaken(wei);
  await fight(lan, wei, 40);
  ok('whoever slays them takes all they carried', (await lan.until((n) => game.state.count('stone') === n, prey.stone + hunter.stone)) && (await wei.until(() => game.state.count('stone') === 0)), [prey, hunter, await has(wei), await has(lan)]);
  ok('and their realm, if it is the higher one', (await lan.until((n) => game.state.level === n, prey.level)) && (await wei.until((n) => game.state.level === n, hunter.level)) && prey.level > hunter.level, [prey, hunter, await has(wei), await has(lan)]);
  ok('the hunt is over, and the guilt with it', (await both((p) => p.until(() => !game.realm.blood.marks.size && !game.realm.me.sin))).every(Boolean));
  await wei.until(() => game.player.alive, null, 15000);
  // They make their peace, back in the village.
  await both((p) => p.run((d) => {
    const { blood } = game.realm;
    blood.bare(false, true);
    blood.anger.clear();
    blood.struck = blood.last.at = -1e9;
    game.state.s.hp = game.state.maxHp;
    game.travel('village');
  }, 0));
  await both((p) => p.until(() => game.realm.fellows.list.length === 1 && !document.querySelector('.fade.on')));
  await wait(1500);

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
  ok('side by side they draw in more qi', await wei.until(() => game.meditation.sources().some((q) => q[0] === 'Two breaths as one'), null, 5000), await wei.run(() => game.meditation.sources()));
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
  // The key counts from the moment the words stand on the screen.
  await wei.until(() => /join a sect/.test(document.querySelector('.hud').innerText));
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

  part('Goods change hands only once');
  // What the realm would hand to a second window. Nobody but the players themselves touches their lotus blossoms.
  const kept = (n) => realm.shelf.saves.read(n)?.items ?? {};
  const her = await lan.run(() => game.realm.me.id);
  await both((p) => p.run(() => {
    game.state.s.items.lotus = 0;
    game.state.save();
  }));
  await wei.run(() => {
    game.state.add('lotus', 100, true);
    game.state.save();
  });
  await wei.until(() => game.realm.live);
  const blossoms = () => Promise.all([wei, lan].map((p) => p.run(() => game.state.count('lotus'))));
  await wei.run((n) => game.realm.give(n, 'lotus', 40), her);
  ok('a gift arrives', await lan.until(() => game.state.count('lotus') === 40), await blossoms());
  ok('and the realm knows at once that the giver has it no more', kept(id).lotus === 60, kept(id).lotus);

  // The way it was once copied: a second window, opened straight after the gift.
  const first = wei.page;
  await wei.window();
  await wei.page.click('.way.go');
  await wei.inside();
  const after = await blossoms();
  ok('a second window does not bring a gift back', after[0] === 60 && after[1] === 40, after);
  ok('and the first window is out', await first.waitForFunction(() => game.realm.state === 'over', null, { timeout: 5000 }).then(() => true, () => false));
  await first.close();

  // A window that was cut off went on with the full bag, and was played for longer than the one that traded.
  await wei.run((n) => {
    const old = structuredClone(game.state.s);
    game.realm.give(n, 'lotus', 10);
    game.state.lock();
    localStorage.setItem('ninefold-soul-' + game.realm.me.id, JSON.stringify({ ...old, t: Date.now() + 60_000 }));
  }, her);
  await lan.until(() => game.state.count('lotus') === 50);
  await wei.page.reload();
  await wei.page.waitForSelector('.way.go', { timeout: 60000 });
  await wei.page.click('.way.go');
  await wei.inside();
  const late = await blossoms();
  ok('nor does an outdated copy of the journey', late[0] === 50 && late[1] === 50, late);

  await wei.run(() => {
    const page = document.createElement('div');
    page.innerHTML = '<input data-f="n" value="20"><input data-f="price" value="30">';
    game.ui.society.act('wares', 'lotus', 0, page);
    game.ui.society.act('setout', '', 0, page);
  });
  ok('goods on a stall are out of the bag', (await wei.until(() => game.realm.stalls?.length === 1)) && kept(id).lotus === 30, kept(id).lotus);
  await lan.run(() => {
    game.state.s.items.stone = 5000;
    game.state.save();
    game.realm.send({ t: 'stalls' });
  });
  await lan.until(() => game.realm.stalls?.length === 1);
  await lan.run(() => game.ui.society.act('take', '', game.realm.stalls[0].id, document.body));
  // A few stones may come in from the work of the disciples in the same moment.
  ok('whoever buys them has paid', (await lan.until(() => game.state.count('lotus') === 70)) && kept(her).stone < 5000 && kept(her).lotus === 70, kept(her));
  await wei.run(() => game.ui.society.act('donate', 'lotus', 5, document.body));
  ok('and what lies in the sect chest is in nobody\'s bag', (await wei.until(() => game.realm.sect?.chest.lotus === 5)) && kept(id).lotus === 25, kept(id).lotus);
  await wei.run((n) => game.realm.give(n, 'lotus', 26), her);
  await wait(400);
  const none = await blossoms();
  ok('nobody gives what they do not have', none[0] === 25 && none[1] === 70, none);

  part('Spirit beasts, jobs, pictures, and the Frozen Pagoda');
  await wei.run(async () => {
    const g = game, s = g.state.s;
    s.realm = Math.max(s.realm, 1);
    s.hp = g.state.maxHp;
    g.pets.hatch('wolf');
    s.beasts.wolf.grown = 100;
    s.stone = 0;
    g.state.save();
  });
  await meet();
  const wolf = (f) => lan.until(f, null, 20000);
  ok('one sees the beast that walks beside the other', await wolf(() => { const f = game.realm.fellows.list[0]; return f.card.beast === 'wolf100' && f.steed?.shown && f.steed.pos.distanceTo(f.pos) < 9; }), await lan.run(() => game.realm.fellows.list[0]?.card));
  await wei.until(() => game.pets.steed?.shown, null, 20000);
  await wei.run(() => { game.player.calm = 9; });
  await wei.key('KeyL');
  ok('and sees them up on its back', (await wei.until(() => game.player.riding)) && (await wolf(() => { const f = game.realm.fellows.list[0]; return f.rides && f.steed?.shown && f.human.group.position.distanceTo(f.steed.seat) < 1.6; })));
  const run0 = await wei.run(() => game.player.pos.toArray());
  await wei.page.keyboard.down('KeyW');
  await wait(1500);
  await wei.page.keyboard.up('KeyW');
  ok('and riding off', await wolf((q) => 1) && (await lan.until((q) => Math.hypot(game.realm.fellows.list[0].pos.x - q[0], game.realm.fellows.list[0].pos.z - q[2]) > 6, run0)));
  await wei.key('KeyL');
  ok('until they get off again', await lan.until(() => !game.realm.fellows.list[0].rides));

  const fame = () => [...realm.sects.values()].find((q) => q.name === 'Azure Peak Sect').renown;
  await wei.until(() => game.board.tasks.length === 3, null, 5000);
  const fame0 = fame();
  await wei.run(() => { for (const q of game.board.tasks) if (!q.done) game.board.finish(q); });
  ok('jobs off the board raise the good name of the sect for both', (await both((p) => p.until((n) => game.state.s.sect.renown >= n, fame0 + 15))).every(Boolean) && fame() === fame0 + 15, [fame0, fame()]);

  await wei.run(() => { game.player.calm = 9; });
  await wei.key('KeyI');
  ok('one may take a picture while the world goes on', await wei.until(() => game.photo.on));
  await wei.run(() => { const i = document.querySelector('[data-k=hour]'); i.value = 0.8; i.oninput(); });
  await wait(300);
  await wei.run(() => { game.player.iframe = 0; game.player.hurt(1, game.player.pos.clone().setX(game.player.pos.x + 1)); });
  ok('a blow ends that at once, and the hour is that of the world again', (await wei.until(() => !game.photo.on && game.input.enabled)) && (await wei.until(() => Math.abs(game.sky.time - game.realm.day) < 0.01)), await wei.run(() => [game.photo.on, game.input.enabled, game.sky.time, game.realm.day, game.player.calm, game.player.alive, game.player.iframe]));

  await both((p) => p.run((d) => { game.state.s.realm = Math.max(game.state.s.realm, 1); game.state.s.tower = 0; game.state.s.hp = game.state.maxHp; game.player.iframe = 1e9; game.player.teleport(58 + d, -456); }, p === wei ? 0 : 2));
  await both((p) => p.run(() => game.enemies.bring(['wolf', 'boar', 'fox', 'tiger'])));
  await wei.until(() => /Ring the bells/.test(document.querySelector('.hud').innerText));
  await wei.key('KeyE');
  await wei.page.click('[data-a=climb]');
  ok('one rings, and the friend hears of it', (await wei.until(() => game.tower.on && game.player.pos.y > 500)) && (await lan.until(() => game.tower.calls.size === 1)));
  await lan.until(() => /Ring the bells/.test(document.querySelector('.hud').innerText));
  await lan.key('KeyE');
  await lan.page.click('[data-a=climb][data-v=mate]');
  ok('and comes up after them', (await lan.until(() => game.tower.on && game.player.pos.y > 500)) && (await wei.until(() => game.realm.fellows.list[0]?.pos.y > 500)));
  const up = () => both((p) => p.run(() => ({ floor: game.tower.run?.floor, foes: game.tower.foes.map((e) => e.nid).sort((a, b) => a - b) })));
  ok('both stand before the same enemies', (await both((p) => p.until(() => game.tower.foes.length > 0, null, 15000))).every(Boolean) && (await lan.until((n) => game.tower.foes.length === n, (await up())[0].foes.length)) && JSON.stringify((await up())[0]) === JSON.stringify((await up())[1]), await up());
  // Whoever does not move them strikes the last blows.
  const slay = (p) => p.run(() => { for (const e of game.tower.foes) e.hurt(1e12, game.player.pos); });
  await slay(lan);
  ok('and the floor counts for both, whoever struck', (await both((p) => p.until(() => game.state.s.tower === 1 && game.tower.run.floor === 2, null, 8000))).every(Boolean), await both((p) => p.run(() => [game.state.s.tower, game.tower.run?.floor])));
  await both((p) => p.until(() => game.tower.run.floor === 2 && game.tower.foes.length > 0, null, 15000));
  await wei.run(() => game.tower.leave());
  ok('if one goes home the other fights on', (await wei.until(() => !game.tower.on && game.player.pos.y < 300)) && (await lan.until(() => game.tower.on && game.tower.foes.length > 0 && game.tower.foes.every((e) => !e.far), null, 8000)));
  await slay(lan);
  ok('and climbs higher than the first', (await lan.until(() => game.state.s.tower === 2, null, 8000)) && (await wei.run(() => game.state.s.tower === 1)));
  await wei.until(() => game.tower.calls.get(game.realm.id) === 3);
  await wei.run(() => game.ui.panels.open('tower'));
  ok('whoever rang the first bell can go back up to them', /Your friends are at floor 3/.test(await wei.run(() => document.querySelector('.scroll').innerText)) && !(await wei.run(() => game.tower.begin(1))));
  await wei.page.click('[data-a=climb][data-v=mate]');
  ok('and stands beside them again', (await wei.until(() => game.tower.on && game.player.pos.y > 500 && game.tower.run.floor === 3)) && (await both((p) => p.until(() => game.tower.foes.length > 0 && game.tower.run.floor === 3, null, 15000))).every(Boolean));
  await wei.run(() => game.tower.leave());
  await wei.until(() => !game.tower.on);
  await lan.run(() => { game.tower.leave(); game.state.save(); });
  ok('then the bells are still', (await wei.until(() => game.tower.calls.size === 0)) && !realm.climbs.size);
  await wait(300);
  await wei.run(() => { game.realm.send({ t: 'top' }); game.ui.panels.open('tower'); });
  ok('the pagoda tells who has been highest', await wei.until(() => /Lan Yue/.test(document.querySelector('.ladder li')?.textContent ?? '')), await wei.run(() => document.querySelector('.ladder')?.textContent));
  await wei.page.screenshot({ path: 'artifacts/r-pagoda.png' });
  await wei.run(() => game.ui.panels.close());

  part('Swords, a ring, a colossus, a cave, and clothes');
  await both((p) => p.run(() => { const s = game.state.s; s.realm = Math.max(s.realm, 3); s.stage = 1; s.hp = game.state.maxHp; s.items.stone = 9000; game.player.iframe = 1e9; void game.enemies.bring(['wraith', game.week.boss.kind, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => 'duel' + i)]); }));
  await wei.run(() => game.player.teleport(-1146.5, 502));
  await wei.until(() => /Take hold of the sword/.test(document.querySelector('.hud').innerText));
  await wei.key('KeyE');
  // They belong to nobody but the one who took hold of the sword, and the realm knows nothing of them.
  let waves = 0;
  for (let i = 0; i < 3; i++) {
    if (!(await wei.until(() => game.wonders.trial?.foes.some((e) => !e.dead), null, 9000))) break;
    await wait(1500);
    if (!(await wei.run(() => game.wonders.trial?.foes.some((e) => !e.dead && game.enemies.list.includes(e))))) break;
    waves++;
    await wei.run(() => game.wonders.trial.foes.forEach((e) => e.hurt(1e12, game.player.pos)));
    await wait(500);
  }
  ok('the swords stand up three times, in the shared world too', waves === 3 && (await wei.until(() => !game.wonders.trial && game.state.s.deeds.includes('tomb'), null, 9000)), [waves, await wei.run(() => [game.wonders.trial?.wave, game.state.s.deeds])]);

  await wei.run(() => { const b = game.ring.begin(); return b; });
  ok('a rival steps into the ring, and stays', (await wei.until(() => game.ring.run?.foe, null, 9000)) && (await wait(1500), await wei.run(() => game.enemies.list.includes(game.ring.run?.foe) && !game.ring.run.foe.dead)));
  await wait(3500);
  await wei.run(() => game.ring.run.foe.hurt(1e15, game.player.pos));
  ok('a bout that is won goes into the book of the realm', await wei.until(() => game.week.bouts === 1 && game.realm.week.bouts === 1, null, 5000) && realm.week.rows()[0]?.n === 1, [realm.week.d.ring]);
  await wei.run(() => { game.ring.leave(); });
  await lan.run(() => { game.realm.send({ t: 'top' }); game.ui.panels.open('ring'); });
  ok('where everybody can read it', await lan.until(() => /Wei Long/.test(document.querySelector('.ladder li')?.textContent ?? '')), await lan.run(() => document.querySelector('.scroll')?.innerText.slice(0, 300)));
  await lan.page.screenshot({ path: 'artifacts/r-ring.png' });
  await lan.run(() => game.ui.panels.close());

  await both((p) => p.run((d) => { const b = game.week.boss; game.player.teleport(b.x + 26, b.z + d); }, p === wei ? 0 : 4));
  const titan = () => both((p) => p.run(() => { const e = game.enemies.list.find((q) => q.titan && !q.dead); return e && { nid: e.nid, far: !!e.far, hp: Math.round(e.hp) }; }));
  const there = (await both((p) => p.until(() => game.enemies.list.some((e) => e.titan && !e.dead), null, 12000))).every(Boolean);
  const seen2 = await titan();
  ok('both stand before the same colossus', there && seen2[0].nid === seen2[1].nid && seen2[0].far !== seen2[1].far, seen2);
  const full = realm.week.d.hp;
  await both((p) => p.run(() => { const e = game.enemies.list.find((q) => q.titan); for (let i = 0; i < 40; i++) e.hurt(game.state.atk, game.player.pos); }));
  ok('what each of them strikes off is gone for both', (await wei.until((n) => game.week.hp < n - 60, full, 5000)) && (await lan.until((n) => game.week.hp < n - 60, full, 5000)) && Object.keys(realm.week.d.by).length === 2, [full, realm.week.d.hp, realm.week.d.by]);
  await wei.page.screenshot({ path: 'artifacts/r-colossus.png' });
  for (const id of Object.keys(realm.week.d.by)) realm.week.d.by[id] += 60;
  realm.week.d.hp = 5;
  const purse = await both((p) => p.run(() => game.state.count('stone')));
  await wait(1100);
  await lan.run(() => { const e = game.enemies.list.find((q) => q.titan); for (let i = 0; i < 30; i++) e.hurt(game.state.atk, game.player.pos); });
  ok('it falls for both, and each has a share', realm.week && (await both((p) => p.until((n) => !game.week.awake && !game.enemies.list.some((e) => e.titan && !e.dead) && game.state.s.titles.includes('colossus') && game.state.count('stone') > n, purse[p === wei ? 0 : 1], 25000))).every(Boolean) && (await wei.until(() => !game.realm.week.owed.length)), [purse, realm.week.d.owed, await both((p) => p.run(() => [game.week.awake, game.state.s.titles, game.state.count('stone'), game.state.s.week]))]);

  await both((p) => p.run((d) => { game.player.teleport(60 + d, 420); }, p === wei ? 0 : 3));
  await wei.run(() => { const s = game.state.s; s.wear = ['jade', 'hat']; s.dress.me = 'jade.hat..'; s.title = 'colossus'; game.player.garb.wear(s.dress.me); game.state.save(); });
  ok('the other sees what one wears, and the title under the name', await lan.until(() => { const f = game.realm.fellows.list[0]; return f?.human?.rig.worn.length === 1 && f.card.title === 'colossus' && /Colossus-Feller/.test(document.body.innerText); }, null, 8000), await lan.run(() => { const f = game.realm.fellows.list[0]; return [f?.card, f?.human?.rig.worn.length]; }));
  await wei.run(() => { game.state.s.home.own = true; game.home.enter(); });
  ok('nobody can follow anybody into their cave, or see them there', (await wei.until(() => game.home.inside && !game.realm.fellows.list.length)) && (await lan.until(() => !game.realm.fellows.list.length, null, 9000)), await lan.run(() => game.realm.fellows.list.map((f) => f.pos.toArray())));
  await wei.run(() => game.home.leave());
  ok('outside again they meet', (await both((p) => p.until(() => game.realm.fellows.list[0]?.human, null, 9000))).every(Boolean));

  part('War between sects, and the Sky Palace');
  await lan.run(() => game.realm.send({ t: 'sect', k: 'leave' }));
  await lan.until(() => !game.state.s.sect.founded);
  // A place in the wild, looked for with the page, the eyes and the feet.
  await lan.run(() => {
    game.state.add('stone', 2000, true);
    game.state.add('bamboo', 60, true);
    game.state.add('ore', 60, true);
  });
  await lan.key('KeyT');
  await lan.page.click('[data-a=seek]');
  ok('one looks for a place of one\'s own', await lan.until(() => game.survey.on && !document.querySelector('.survey').classList.contains('off')));
  await lan.run(() => game.player.teleport(60, 420));
  ok('a village is no place for a sect', await lan.until(() => /town/.test(game.survey.site.why)), await lan.run(() => game.survey.site));
  await lan.run(() => game.player.teleport(210, -28));
  ok('level land is', await lan.until(() => !game.survey.site.why && game.survey.site.at && /Found a sect here/.test(document.querySelector('.hud').innerText)), await lan.run(() => game.survey.site));
  const before2 = await lan.run(() => [game.state.count('stone'), game.survey.site.cost.stone]);
  await lan.key('KeyE');
  await lan.page.fill('.own input', 'Crimson Lotus');
  await lan.page.click('[data-a=found]');
  ok('and there the new sect rises, for what it costs', await lan.until((want) => game.state.s.sect.name === 'Crimson Lotus' && game.state.s.sect.at.x === 210 && Math.abs(game.state.count('stone') - want) < 40, before2[0] - before2[1]), [before2, await lan.run(() => game.state.count('stone'))]);
  ok('the other sees it on the levelled ground', await wei.until(() => game.realm.lands.length === 2 && Math.abs(game.world.hf.at(230, -10) - game.realm.lands.find((q) => q.at.x === 210).at.h) < 0.6), await wei.run(() => [game.realm.lands, game.world.hf.at(230, -10)]));
  for (const q of realm.sects.values()) q.born -= 1e9;
  await wei.run(() => {
    game.player.teleport(-150, 98.5);
    game.state.add('stone', 500, true);
  });
  await wei.key('KeyT');
  await wei.page.click('[data-a=page][data-v=war]');
  await wei.page.click('[data-v^="war:"]');
  await wei.page.click('[data-v^="war:"]');
  ok('war is declared in two clicks', (await both((p) => p.until(() => game.realm.wars.mine?.s === 'muster'))).every(Boolean));
  await wei.run(() => game.ui.panels.close());
  await wait(200);
  await wei.key('KeyG');
  ok('one key leads to the camp before their gate', await wei.until(() => Math.hypot(game.player.pos.x - 210, game.player.pos.z + 28) < 130));
  const war = [...realm.wars.all.values()][0];
  war.until = realm.now();
  ok('then it begins', (await both((p) => p.until(() => game.realm.wars.mine?.s === 'battle'))).every(Boolean));
  await wei.run(() => {
    game.player.teleport(214, -15);
    game.realm.wars.face();
  });
  await wait(600);
  for (let i = 0; i < 8; i++) {
    await wei.click();
    await wait(260);
  }
  ok('a sword finds the heart of the other sect', war.hp < 0.995, war.hp);
  ok('and both see it weaken', (await both((p) => p.until(() => game.realm.wars.mine?.hp < 1))).every(Boolean));
  war.hp = 0.004;
  for (let i = 0; i < 6 && realm.wars.all.size; i++) {
    await wei.click();
    await wait(260);
  }
  ok('until it breaks', !realm.wars.all.size && (await both((p) => p.until(() => !game.realm.wars.mine))).every(Boolean));
  await wei.run(() => game.player.teleport(560, -345, 485));
  for (const q of realm.sects.values()) if (q.name === 'Azure Peak Sect') q.renown = 900;
  ok('the strongest sect may claim the Sky Palace', await wei.until(() => /Claim the Sky Palace/.test(document.querySelector('.hud').innerText), null, 14000));
  await wei.key('KeyE');
  ok('and lives there from now on, for all to see', (await both((p) => p.until(() => game.realm.lands.some((q) => q.palace && q.name === 'Azure Peak Sect')))).every(Boolean));

  part('A second life');
  await lan.run(() => { const s = game.state.s; [s.realm, s.stage] = [9, 0]; s.deeds.push('up:seat'); s.items.herb = 21; s.hp = game.state.maxHp; window.old = true; game.rebirth('eyes'); });
  ok('whoever begins again wakes in Jade Hollow, in the same world', (await lan.until(() => !window.old && window.game?.started && game.input.enabled && game.realm.live, null, 60000)) && (await lan.run(() => { const s = game.state.s, p = game.player.pos; return s.life === 1 && s.realm === 0 && s.items.herb === 21 && Math.hypot(p.x - 48, p.z - 384) < 8; })), await lan.run(() => { const s = game.state?.s; return [s?.life, s?.realm, s?.items.herb, game.player?.pos.toArray()]; }));
  ok('and everybody hears of it', realm.souls.get(victim.id).life === 1 && (await wei.until(() => /Lan Yue has let go of everything/.test(document.querySelector('.chat')?.textContent ?? '') || game.realm.said?.some((q) => /let go of everything/.test(q.x)), null, 5000)));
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
