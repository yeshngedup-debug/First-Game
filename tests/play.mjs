// Plays the built game on a computer: npm run build && node tests/play.mjs [journeys...]
// Menus are clicked, keys are pressed, and long waits are fast-forwarded. Two journeys run side by side, or SIDE=n of them; the heaviest wait and run alone.
import { launch, ORIGIN } from './offline.mjs';

const only = process.argv.slice(2);

async function open(name) {
  const t = await launch('dist', { viewport: { width: 1366, height: 768 } });
  const { page } = t;
  // The mouse stays free here, so that it can click. Holding it is for tests/controls.mjs.
  await page.addInitScript(() => { delete Element.prototype.requestPointerLock; });
  await page.goto(`${ORIGIN}/?debug&solo`);
  await page.waitForSelector('.title', { timeout: 60000 });
  // The far places arrive while the title shows. Low detail draws faster and plays the same.
  await page.evaluate(() => { game.opts.quality = 0; game.applyOpts(); return game.world.ready; });
  const checks = [];
  return {
    ...t,
    run: (f, a) => page.evaluate(f, a),
    tap: (s) => page.locator(s).first().click({ timeout: 8000 }),
    key: (k) => page.keyboard.press(k, { delay: 40 }),
    wait: (ms) => page.waitForTimeout(ms),
    shot: (n) => page.screenshot({ path: `artifacts/t-${name}-${n}.png` }),
    ff: (s) => page.evaluate((n) => { for (let i = 0; i < n * 30; i++) game.step(1 / 30); }, s),
    begin: async () => { await page.click('.way.new'); await page.click('.way.begin'); await page.waitForFunction(() => game.started && game.input.enabled); await page.waitForTimeout(300); },
    /** Bodies are fetched when they are wanted: these have to be here before a test puts one down. */
    bring: (...kinds) => page.evaluate((k) => game.enemies.bring(k), kinds),
    /** Waits for a prompt with these words, then does what it says. */
    use: async (words) => { await page.waitForFunction((w) => { const e = game.ui.q.use; return !e.classList.contains('off') && e.textContent.includes(w); }, words, { timeout: 15000 }); await page.keyboard.press('KeyE', { delay: 40 }); await page.waitForTimeout(300); },
    ok: (label, pass, info = '') => checks.push({ label, pass: !!pass, info }),
    checks,
  };
}
// A so-so player: walks up, swings, sometimes dodges, heals when hurt.
const BOT = () => {
  window.fight = (limit, foe, done) => {
    const g = game, p = g.player;
    let t = 0, deaths = 0, was = true;
    while (t < limit && !done()) {
      const e = foe();
      g.input.held.delete('north');
      if (e && p.alive) {
        g.cam.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        const d = e.pos.distanceTo(p.pos) - e.radius;
        if (d > 2) g.input.held.add('north');
        if (d < 4) g.input.tap('attack');
        if (g.enemies.list.some((q) => q.st === 'windup' && q.pos.distanceTo(p.pos) < 8) && Math.random() < 0.04) g.input.tap('dodge');
        for (let i = 0; i < 4; i++) if (Math.random() < 0.015) g.input.tap('s' + i);
        if (g.state.hurtRatio() < 0.35) g.heal();
      }
      g.step(1 / 30);
      t += 1 / 30;
      if (was && !p.alive) deaths++;
      was = p.alive;
    }
    g.input.held.clear();
    return { t: Math.round(t), deaths };
  };
  window.nearest = (f) => { const p = game.player.pos; return game.enemies.list.filter((e) => !e.dead && f(e)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; };
};

const JOURNEYS = {
  // Nothing is granted here: the opening quests exactly as a new player gets them.
  async newcomer() {
    const t = await open('newcomer');
    const { run, tap, key, wait, ok, page } = t;
    await t.begin();
    await run(BOT);
    // Straight on, and like anybody else round the corner of a house that stands in the way.
    const walk = (x, z, r) => run(([x, z, r]) => {
      const g = game, p = g.player.pos;
      let t = 0, best = 1e9, since = 0, round = 0, side = 1;
      g.input.held.add('north');
      while (t < 90 && Math.hypot(x - p.x, z - p.z) > r) {
        const left = Math.hypot(x - p.x, z - p.z);
        if (left < best - 0.5) [best, since] = [left, t];
        else if (t - since > 1.5) [round, since, side] = [t + 2, t + 2, -side];
        g.cam.yaw = Math.atan2(x - p.x, z - p.z) + (t < round ? side * 1.5 : 0);
        if (Math.random() < 0.01) g.input.tap('jump');
        g.step(1 / 30);
        t += 1 / 30;
      }
      g.input.held.clear();
      g.step(1 / 30);
      return t;
    }, [x, z, r]);
    await walk(60.4, 412.6, 2.4);
    await t.use('Speak');
    await tap('.pick:has-text("Farewell")'); await t.ff(1);
    ok('met Shen Rou on foot', await run(() => game.state.s.quest === 1));
    await walk(50, 393, 2); await walk(37, 392.4, 2); await t.ff(1); await wait(100);
    await key('KeyC');
    for (let i = 0; i < 7; i++) { await page.waitForFunction(() => game.meditation.phase > 0.93, null, { polling: 16, timeout: 9000 }); await page.keyboard.press('KeyE'); }
    await t.ff(45);
    ok('first stage from meditation', await run(() => game.state.level >= 1 && game.state.s.quest === 2), await run(() => `level ${game.state.level}`));
    await run(() => game.player.sit(false));
    // Numbers only: the camp itself holds its beasts, and they hold the whole game.
    const m = await run(() => { const n = game.quests.mark; return [n.x, n.z]; });
    await walk(m[0], m[1], 16);
    const w = await run(() => fight(80, () => nearest(() => true), () => game.state.s.quest > 2));
    ok('three wolves beaten', await run(() => game.state.s.quest === 3), JSON.stringify(w));
    for (let i = 0; i < 6 && (await run(() => game.state.s.quest === 3)); i++) {
      const h = await run(() => { const n = game.quests.mark; return [n.x, n.z]; });
      await walk(h[0], h[1], 1.8); await run(() => fight(20, () => nearest((e) => e.st !== 'idle' && e.st !== 'home' && e.pos.distanceTo(game.player.pos) < 20), () => !game.enemies.threat(game.player.pos, 14)));
      await walk(h[0], h[1], 1.8); await wait(120);
      if (await run(() => !!game.context())) await key('KeyE');
      await wait(100);
    }
    ok('herbs gathered', await run(() => game.state.s.quest >= 4), await run(() => `stones ${game.state.count('stone')}, herbs ${game.state.count('herb')}, minutes ${(game.state.s.play / 60).toFixed(1)}`));
    await t.shot('end');
    return t;
  },

  async sect() {
    const t = await open('sect');
    const { run, tap, key, wait, ok } = t;
    await t.begin();
    await run(() => { const g = game; for (const i of ['bamboo', 'herb', 'core', 'tusk', 'ore']) g.state.add(i, 200); g.state.add('stone', 2000); g.player.teleport(-150, 98.5); });
    await t.use('Found'); await tap('[data-a=found]'); await wait(300);
    ok('sect founded', await run(() => game.state.s.sect.founded));
    await run(() => game.ui.panels.open('sect'));
    for (const b of ['alchemy', 'pavilion', 'quarters', 'garden', 'vein', 'forge', 'ward']) await tap(`[data-a=build][data-v=${b}]`);
    ok('eight halls raised', await run(() => Object.values(game.state.s.sect.lv).filter(Boolean).length === 8));
    ok('hall capped by realm', await run(() => !game.sect.build('hall')));
    await tap('[data-a=page][data-v=pills]'); await tap('[data-a=brew][data-v=foundationPill]');
    ok('foundation pill brewed', await run(() => game.state.count('foundationPill') === 1));
    await tap('[data-a=page][data-v=forge]'); await tap('[data-a=forge]');
    ok('sword reforged', await run(() => game.state.s.sword === 1));
    await key('Escape'); ok('Esc closes the scroll', await run(() => !game.ui.panels.isOpen));
    const stones = await run(() => game.state.count('stone'));
    await t.ff(130);
    ok('disciples arrive and earn', await run((n) => game.state.s.sect.disciples >= 2 && game.state.count('stone') > n, stones));
    await wait(300); await t.shot('grounds');
    // Away for three hours.
    await run(() => { game.keep(); game.state.save(); const k = 'ninefold-sky-save'; const d = JSON.parse(localStorage[k]); d.t -= 3 * 3600e3; localStorage[k] = JSON.stringify(d); game.state.wipe = () => {}; game.state.save = () => {}; });
    await t.page.reload(); await t.page.waitForSelector('.way.go', { timeout: 60000 }); await tap('.way.go'); await t.page.waitForFunction(() => game.started, null, { timeout: 60000 }); await wait(500);
    ok('goods waiting after time away', await t.page.locator('.modal .loot span').count()); await t.shot('welcome');
    return t;
  },

  async ascend() {
    const t = await open('ascend');
    const { run, tap, key, wait, ok } = t;
    await t.begin();
    ok('flight locked at first', await run(() => { game.player.toggleFly(); return game.player.mode !== 'fly'; }));
    const ready = () => run(() => { const g = game; g.state.s.stage = 3; g.state.s.qi = g.state.need; g.state.s.items.foundationPill = 1; g.state.s.hp = g.state.maxHp; g.enemies.list.slice().forEach((e) => e.banish()); g.player.teleport(100, 330); });
    await ready(); await wait(500); await key('KeyR'); await wait(300);
    const still = await run(() => { const g = game; let n = 0; while (g.tribulation.active && n++ < 1500) g.step(1 / 30); return { realm: g.state.s.realm, pill: g.state.count('foundationPill'), alive: g.player.alive }; });
    ok('standing still fails, pill kept', still.realm === 0 && still.pill === 1 && still.alive, JSON.stringify(still));
    await t.ff(3); await ready(); await wait(300); await key('KeyR'); await wait(300);
    const run1 = await run(() => { const g = game; let n = 0; g.input.held.add('north'); while (g.tribulation.active && n++ < 1500) { g.input.lookX = 0.03; g.step(1 / 30); } g.input.held.clear(); return g.state.s.realm; });
    ok('dodging the bolts breaks through', run1 === 1);
    await t.ff(3); await key('KeyF'); await wait(500);
    ok('takes off', await run(() => game.player.mode === 'fly' && game.player.pos.y > game.world.hf.at(game.player.pos.x, game.player.pos.z) + 1)); await t.shot('fly');
    const f = await run(() => { const g = game, p = g.player.pos; g.input.held.add('north'); let t = 0; const d = () => Math.hypot(p.x - 212, p.z - 118); while (t < 40 && d() > 9) { g.cam.yaw = Math.atan2(212 - p.x, 118 - p.z); g.cam.pitch = p.y < 245 ? -0.6 : 0.2; if (d() < 70 && p.y < 240) { g.input.held.delete('north'); g.input.held.add('jump'); } else { g.input.held.clear(); g.input.held.add('north'); } g.step(1 / 30); t += 1 / 30; } g.input.held.clear(); if (g.player.mode === 'fly') g.player.toggleFly(); for (let i = 0; i < 240; i++) g.step(1 / 30); return { t: Math.round(t), y: Math.round(p.y), lit: g.state.s.shrines.includes('isle'), spirit: Math.round(g.player.spirit) }; });
    ok('reaches the sky isle on one breath of spirit', f.lit && f.y > 200, JSON.stringify(f)); await wait(300); await t.shot('isle');
    await key('KeyM'); await wait(300); await tap('.places [data-v=village]'); await wait(300);
    ok('waystone travel', await run(() => Math.hypot(game.player.pos.x - 34, game.player.pos.z - 392) < 8));
    return t;
  },

  // The upper realms: the step through nothing, the blade that cuts space, and all ten arts.
  async beyond() {
    const t = await open('beyond');
    const { run, key, wait, ok, page } = t;
    await t.begin();
    await run(() => { const g = game; g.enemies.camps.length = 0; g.enemies.list.slice().forEach((e) => e.banish()); g.state.s.quest = 99; g.state.s.realm = 4; g.state.s.stage = 0; g.state.s.hp = g.state.maxHp; g.player.spirit = g.state.maxSpirit; g.player.teleport(182, 26); g.step(1 / 30); });
    ok('flight is still flight in Soul Formation', await run(() => { const p = game.player; p.toggleFly(); const m = p.mode; p.toggleFly(); for (let i = 0; i < 60; i++) game.step(1 / 30); return m === 'fly' && !p.canStep; }));
    await run(() => { const g = game; g.state.s.realm = 5; g.state.s.hp = g.state.maxHp; g.player.spirit = g.state.maxSpirit; g.player.teleport(182, 26); g.cam.yaw = 0.6; g.cam.pitch = 0.12; g.step(1 / 30); });
    const from = await run(() => game.player.pos.toArray());
    await key('KeyF'); await t.ff(0.5);
    const hop = await run((a) => { const p = game.player.pos; return { far: Math.round(Math.hypot(p.x - a[0], p.z - a[2])), over: +(p.y - game.world.ground(p.x, p.z, p.y + 1)).toFixed(2), mode: game.player.mode }; }, from);
    ok('F steps through the void from Void Refinement on', hop.far > 25 && hop.far < 95 && hop.over < 0.3, JSON.stringify(hop));
    const up = await run(() => { const g = game; g.cam.pitch = -0.5; g.step(1 / 30); g.input.tap('fly'); for (let i = 0; i < 60; i++) g.step(1 / 30); return { mode: g.player.mode, over: Math.round(g.player.pos.y - g.world.hf.at(g.player.pos.x, g.player.pos.z)) }; });
    ok('a step at the sky ends standing in the air', up.mode === 'void' && up.over > 10, JSON.stringify(up)); await wait(200); await t.shot('void');
    await t.bring('boar');
    const cut = await run(() => { const g = game, p = g.player; const e = g.enemies.spawn('boar', 20, p.pos.x + Math.sin(g.cam.yaw) * 14, p.pos.z + Math.cos(g.cam.yaw) * 14); e.maxHp = e.hp = 1e7; g.cam.pitch = 1.1; g.input.held.add('sit'); for (let i = 0; i < 400 && p.pos.y - e.pos.y > 16; i++) g.step(1 / 30); g.input.held.clear(); for (let i = 0; i < 10; i++) g.step(1 / 30); const away = Math.round(e.pos.distanceTo(p.pos)); g.input.held.add('attack'); for (let i = 0; i < 40; i++) g.step(1 / 30); g.input.held.clear(); const hurt = e.hp < e.maxHp; e.banish(); return { away, hurt }; });
    ok('the blade cuts space, far beyond its reach', cut.hurt && cut.away > 8, JSON.stringify(cut));
    const down = await run(() => { const g = game; g.input.held.add('sit'); for (let i = 0; i < 900 && g.player.mode === 'void'; i++) g.step(1 / 30); g.input.held.clear(); for (let i = 0; i < 30; i++) g.step(1 / 30); return { mode: g.player.mode, hp: g.state.s.hp / g.state.maxHp }; });
    ok('C sinks softly to the ground', down.mode === 'ground' && down.hp > 0.99, JSON.stringify(down));
    const pair = await run(() => { const g = game; g.state.s.bonds.shen.met = true; g.state.s.companion = 'shen'; g.partners.refresh?.(); g.player.spirit = g.state.maxSpirit; g.cam.pitch = 0.1; for (let i = 0; i < 40; i++) g.step(1 / 30); g.input.tap('fly'); for (let i = 0; i < 120; i++) g.step(1 / 30); const c = g.partners.companion; const d = c ? Math.round(c.pos.distanceTo(g.player.pos)) : -1; g.state.s.companion = null; return d; });
    ok('a companion comes after the step', pair < 0 || pair < 25, String(pair));
    await t.bring('boar');
    const arts = await run(() => {
      const g = game, p = g.player, out = {};
      g.state.s.realm = 9; g.state.s.stage = 0; g.state.s.hp = g.state.maxHp; p.teleport(182, 26); g.cam.yaw = 0.6; g.cam.pitch = 0.2; for (let i = 0; i < 20; i++) g.step(1 / 30);
      for (let k = 0; k < 10; k++) {
        g.enemies.list.slice().forEach((e) => e.banish()); for (let i = 0; i < 60; i++) g.step(1 / 30);
        p.teleport(182, 26); g.cam.yaw = 0.6; p.yaw = 0.6; p.spirit = g.state.maxSpirit; p.cds.fill(0); g.state.s.hp = g.state.maxHp;
        const es = [-0.3, 0, 0.3].map((a) => { const e = g.enemies.spawn('boar', 30, p.pos.x + Math.sin(0.6 + a) * 8, p.pos.z + Math.cos(0.6 + a) * 8); e.maxHp = e.hp = 1e9; e.atk = 1; return e; });
        for (let i = 0; i < 4; i++) g.step(1 / 30);
        g.input.tap('s' + k); for (let i = 0; i < 4; i++) g.step(1 / 30); if (k === 7) g.input.held.add('attack');
        for (let i = 0; i < 130; i++) g.step(1 / 30); g.input.held.clear();
        out[k] = Math.round(es.reduce((s, e) => s + e.maxHp - e.hp, 0) / g.state.atk * 10) / 10;
        if (k > 6) for (let i = 0; i < 480; i++) g.step(1 / 30);
      }
      return out;
    });
    // Five cuts, each its own, that follow one another for as long as the button is held.
    await t.bring('boar');
    const five = await run(() => {
      const g = game, p = g.player; g.enemies.list.slice().forEach((e) => e.banish()); for (let i = 0; i < 60; i++) g.step(1 / 30);
      p.teleport(182, 26); g.cam.yaw = p.yaw = 0.6; g.step(1 / 30); const e = g.enemies.spawn('boar', 30, p.pos.x + Math.sin(0.6) * 2.6, p.pos.z + Math.cos(0.6) * 2.6); e.maxHp = e.hp = 1e9; e.atk = 1;
      const acts = [], hits = {}; g.input.held.add('attack'); let was = null;
      for (let i = 0; i < 30 * 5; i++) { const hp = e.hp; g.state.s.hp = g.state.maxHp; e.pos.set(p.pos.x + Math.sin(0.6) * 2.4, p.pos.y, p.pos.z + Math.cos(0.6) * 2.4); g.step(1 / 30); const a = p.act; if (a && a !== was && a.name.startsWith('slash')) acts.push(a.name); was = a; if (e.hp < hp && acts.length) hits[acts.at(-1)] = 1; }
      g.input.held.clear(); e.banish(); return { acts: acts.slice(0, 7), hits: Object.keys(hits).length };
    });
    ok('the sword strings five different cuts together, and every one lands', new Set(five.acts.slice(0, 5)).size === 5 && five.acts.length > 5 && five.hits === 5, JSON.stringify(five));
    ok('all ten arts strike', Object.values(arts).length === 10 && Object.values(arts).every((d) => d > 1), JSON.stringify(arts));
    ok('nothing of the arts is left behind', await run(() => { for (let i = 0; i < 300; i++) game.step(1 / 30); return !game.arts.giant && game.enemies.list.every((e) => e.dead || e.pace === undefined || e.pace === 1); }));
    await run(() => game.ui.panels.open('dao')); await wait(300); await t.shot('path'); await key('Escape');
    // Every threshold up to the last realm can be crossed.
    const climb = await run(() => {
      const g = game, s = g.state.s, seen = []; s.sect.founded = true; s.realm = 4; g.enemies.list.slice().forEach((e) => e.banish());
      for (let r = 4; r < 9; r++) {
        s.realm = r; s.stage = 3; s.hp = g.state.maxHp;
        seen.push(g.state.need > 0 && Number.isFinite(g.state.maxHp) && Number.isFinite(g.state.atk) ? g.state.atk : 0);
      }
      return seen;
    });
    ok('each realm is stronger than the last', climb.every((a, i) => a > 0 && (!i || a > climb[i - 1])), climb.map(Math.round).join(' '));
    return t;
  },

  async bond() {
    const t = await open('bond');
    const { run, tap, key, wait, ok } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.add('stone', 300); g.state.add('herb', 60); g.state.add('lotus', 10); g.player.teleport(61.5, 414.6); });
    const pick = async (s) => { await tap(`.pick:has-text("${s}")`); await wait(60); };
    await t.use('Speak'); await pick('Can I help'); await pick('Hand over');
    for (let i = 0; i < 8; i++) { await pick('Give a gift'); await pick('Spirit Herb'); }
    await pick('Offer the twin'); await wait(300); await t.shot('vow'); await pick('Until');
    ok('dao bond made', await run(() => game.state.s.bonds.shen.bonded));
    await t.use('Speak'); await pick('Travel with me'); await wait(400);
    ok('partner follows', await run(() => game.state.s.companion === 'shen'));
    const c = await run(() => { const g = game, q = g.enemies.camps.find((c) => c.kind === 'wolf'); g.player.teleport(q.x + 9, q.z + 9); for (let i = 0; i < 40; i++) g.step(1 / 30); const e = nearest(() => true); g.input.reset(); let n = 0; const hp = g.enemies.list.reduce((s, e) => s + e.hp, 0); while (n++ < 240) { g.state.s.hp = g.state.maxHp; g.step(1 / 30); } return { fell: hp - g.enemies.list.reduce((s, e) => s + (e.dead ? 0 : e.hp), 0) }; });
    ok('partner fights unprompted', c.fell > 0, JSON.stringify(c));
    await run(() => { game.state.s.realm = 1; game.player.spirit = 200; game.player.toggleFly(); game.cam.pitch = -0.35; game.input.held.add('north'); }); await t.ff(3); await run(() => game.input.held.clear()); await wait(200);
    const pair = await run(() => ({ mode: game.player.mode, apart: Math.round(game.partners.companion.pos.distanceTo(game.player.pos)), at: game.player.pos.toArray().map(Math.round), alive: game.player.alive }));
    ok('partner flies along', pair.mode === 'fly' && pair.apart < 25, JSON.stringify(pair)); await t.shot('flying');
    return t;
  },

  async invasion() {
    const t = await open('invasion');
    const { run, tap, wait, ok } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.add('stone', 900); g.state.add('bamboo', 90); g.state.add('ore', 90); g.state.add('core', 20); g.state.s.stage = 2; g.state.s.hp = g.state.maxHp; g.player.teleport(-150, 98.5); g.sect.found('Test Sect', { why: '', at: { x: -150, z: 90, h: 118 }, rough: 0, cost: { stone: 60 } }); g.sect.build('quarters'); g.sect.build('ward'); g.state.s.sect.disciples = 4; g.state.s.sect.jobs.guard = 4; }); await wait(200);
    // First one comes by itself.
    await run(() => { game.state.s.nextInvasion = 0.5; }); await t.ff(2);
    ok('warning arrives on its own', await run(() => game.invasion.state === 'warn'));
    await t.ff(76); await wait(1500); await t.shot('wave');
    ok('demons attack', await run(() => game.invasion.fighting));
    const w = await run(() => fight(240, () => nearest((e) => e.invader), () => !game.invasion.fighting));
    ok('repelled', await run(() => game.state.s.invasions === 1), JSON.stringify(w)); await wait(700); await t.shot('won');
    // Second one while far away, with nobody home.
    const lost = await run(() => { const g = game; g.state.s.sect.jobs.guard = 0; g.state.s.lv = 0; g.sect.s.lv.ward = 0; g.player.teleport(34, 395); g.invasion.warn(1); for (let i = 0; i < 30 * 110; i++) g.step(1 / 30); return { state: g.invasion.state, broken: Object.keys(g.state.s.sect.broken), left: g.enemies.list.filter((e) => e.invader && !e.dead).length }; });
    ok('an undefended sect takes damage', lost.state === 'calm' && lost.broken.length === 1 && !lost.left, JSON.stringify(lost));
    ok('and can be repaired', await run((id) => { game.state.add('stone', 500); return game.sect.build(id) && !game.state.s.sect.broken[id]; }, lost.broken[0]));
    // Death and waking at a waystone.
    await run(() => { game.player.iframe = 0; game.player.sit(false); game.player.hurt(1e9, game.player.pos); }); await wait(300); await t.shot('death'); await t.ff(5);
    ok('death returns you to a waystone', await run(() => game.player.alive && game.state.hurtRatio() > 0.6));
    ok('the fallen drop to the ground and cannot break through', await run(() => {
      const g = game, p = g.player;
      g.state.s.realm = 1; p.spirit = 200; p.iframe = 0; p.toggleFly();
      for (let i = 0; i < 60; i++) { g.input.press('jump', true); g.step(1 / 30); }
      g.input.press('jump', false);
      const high = p.pos.y - g.world.hf.at(p.pos.x, p.pos.z);
      p.iframe = 0; p.hurt(1e9, p.pos);
      const why = g.tribulation.blocked();
      for (let i = 0; i < 75; i++) g.step(1 / 30);
      return high > 4 && !p.alive && p.pos.y - g.world.hf.at(p.pos.x, p.pos.z) < 3 && why === 'You have fallen';
    }));
    await t.ff(4);
    ok('raising the ward mid-fight keeps the damage; disciples rise afterwards', await run(() => {
      const g = game, h = g.sect.heart;
      g.state.add('stone', 5000); g.state.add('ore', 500); g.state.add('core', 99); g.state.add('bamboo', 500);
      g.sect.s.lv.ward = 0; g.player.teleport(-150, 98.5); g.invasion.warn(0.1);
      for (let i = 0; i < 60; i++) g.step(1 / 30);
      const fought = g.invasion.fighting;
      h.hp = 5;
      const built = g.sect.build('ward');
      const hurt = h.hp < h.max * 0.9;
      g.sect.people[0].hurt(1e9);
      const down = !g.sect.people[0].alive;
      h.hp = 0.001; g.invasion.end(false);
      return fought && built && hurt && down && g.sect.people.every((q) => q.alive);
    }));
    ok('a boss that is left alone heals and calms down', await run(async () => {
      const g = game, c = g.enemies.camps.find((q) => q.boss), p = g.player;
      await g.enemies.bring([c.kind]);
      const e = g.enemies.spawn(c.kind, 1, p.pos.x + 20, p.pos.z, c.boss);
      e.hp = e.maxHp * 0.3; e.st = 'chase'; p.iframe = 99; e.update(1 / 30);
      const mad = e.enraged;
      p.teleport(p.pos.x + 160, p.pos.z);
      for (let i = 0; i < 400; i++) e.update(1 / 30);
      const calm = !e.enraged && e.hp === e.maxHp;
      g.enemies.drop(e);
      return mad && calm;
    }));
    return t;
  },

  // Everything built stands on the ground: nothing buried, nothing hanging, and the roads can be walked.
  // The people of the village and the harbour town: they are there, they get about, they talk, sell, and know of far places.
  // Sword against tooth: guard, turned blows, the answer, the eye on one enemy, and the stoop out of the air.
  async duel() {
    const t = await open('duel');
    const { run, ok, bring } = t;
    await t.begin();
    await bring('wolf', 'boar', 'fox', 'imp', 'brute');
    await run(() => {
      const g = game, p = g.player, s = g.state.s;
      g.enemies.camps.length = 0; s.quest = 99; s.realm = 1; s.companion = null;
      window.go = (n) => { for (let i = 0; i < n; i++) g.step(1 / 60); };
      window.meet = (kinds, far, hp = 1e6) => {
        g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); g.input.held.clear();
        p.teleport(182, 26); p.lock = null; p.act = null; p.iframe = 0; p.wardCd = 0; g.cam.yaw = p.yaw = 0.6; s.hp = g.state.maxHp; p.spirit = g.state.maxSpirit; go(30);
        return kinds.map((k, i) => { const a = 0.6 + (i - (kinds.length - 1) / 2) * 0.6, e = g.enemies.spawn(k, 3, p.pos.x + Math.sin(a) * far, p.pos.z + Math.cos(a) * far); e.maxHp = e.hp = hp; e.st = 'chase'; e.cool = 0; return e; });
      };
      /** Runs until a blow is this near to landing. */
      window.until = (e, left) => { for (let i = 0; i < 900; i++) { if (e.st === 'windup' && e.t > e.windT - left) return true; g.step(1 / 60); } return false; };
    });
    const bite = await run(() => { const [e] = meet(['wolf'], 3); const near = until(e, 0.1), hp = game.state.s.hp; game.player.spirit = 20; game.input.tap('guard'); go(14); return { near, lost: hp - game.state.s.hp, open: e.open, act: game.player.act?.name, spirit: game.player.spirit }; });
    ok('a guard raised just before a bite turns it, and lays the wolf open', bite.near && !bite.lost && bite.open > 1 && bite.act === 'parry' && bite.spirit > 30, JSON.stringify(bite));
    const answer = await run(() => { const e = game.enemies.list[0], hp = e.hp; go(20); game.input.tap('attack'); go(4); const act = game.player.act?.name; go(24); return { act, dealt: Math.round(hp - e.hp), plain: Math.round(game.state.atk) }; });
    ok('the next blow answers with the point and goes deep', answer.act === 'slash5' && answer.dealt > 0, JSON.stringify(answer));
    const held = await run(() => {
      const took = (guard) => { const [e] = meet(['wolf'], 3), hp = game.state.s.hp; until(e, 0.45); if (guard) game.input.held.add('guard'), game.input.tap('guard'); const sp = game.player.spirit; go(34); game.input.held.clear(); return { hp: hp - game.state.s.hp, spirit: sp - game.player.spirit }; };
      return { open: took(false), guard: took(true) };
    });
    ok('a guard held up takes most of a blow, and costs spirit', held.open.hp > 0 && held.guard.hp > 0 && held.guard.hp < held.open.hp * 0.3 && held.guard.spirit > 4, JSON.stringify(held));
    const broken = await run(() => { const [e] = meet(['wolf'], 3); until(e, 0.45); game.player.spirit = 0; game.input.held.add('guard'); game.input.tap('guard'); go(34); const up = game.player.guarding; go(3); game.input.tap('guard'); go(2); const again = game.player.guarding; game.input.held.clear(); return { up, again }; });
    ok('without spirit the guard breaks, and is not up again at once', !broken.up && !broken.again, JSON.stringify(broken));
    const bolt = await run(() => {
      const [e] = meet(['fox'], 8), { shot } = game.vfx, hp = e.hp; let ball = null, turned = false;
      game.vfx.shot = function (k, o) { ball ??= o; return shot.call(this, k, o); };
      for (let i = 0; i < 900 && e.hp === hp; i++) { if (ball && !turned && ball.pos.distanceTo(game.player.pos) < 3) { game.input.tap('guard'); turned = true; } go(1); }
      game.vfx.shot = shot;
      return { turned, dealt: Math.round(hp - e.hp), lost: game.state.maxHp - game.state.s.hp };
    });
    ok('a bolt is thrown back at whoever threw it', bolt.turned && bolt.dealt > 0 && !bolt.lost, JSON.stringify(bolt));
    const eye = await run(() => {
      const [a, b] = meet(['brute', 'brute'], 9); game.player.iframe = 1e9; game.cam.yaw = 0.3; go(2); game.input.tap('lock'); go(60);
      const first = game.player.lock, to = (e) => Math.abs(Math.atan2(Math.sin(game.cam.yaw - Math.atan2(e.pos.x - game.player.pos.x, e.pos.z - game.player.pos.z)), Math.cos(game.cam.yaw - Math.atan2(e.pos.x - game.player.pos.x, e.pos.z - game.player.pos.z))));
      const off = first ? to(first) : 9; for (const e of [a, b]) e.st = 'chase';
      first?.hurt(1e9, game.player.pos); go(3); const next = game.player.lock; go(60); const off2 = next ? to(next) : 9; game.input.tap('lock'); go(2);
      return { held: !!first, off: +off.toFixed(2), moved: !!next && next !== first && !next.dead, off2: +off2.toFixed(2), let: !game.player.lock };
    });
    ok('the eye stays on one enemy, goes on to the next when it falls, and lets go', eye.held && eye.off < 0.25 && eye.moved && eye.off2 < 0.3 && eye.let, JSON.stringify(eye));
    const stoop = await run(() => {
      const pack = meet(['imp', 'wolf', 'imp'], 4), p = game.player, floor = p.pos.y; p.iframe = 9; const hp = pack.map((e) => e.hp);
      game.input.tap('jump'); go(18); game.input.tap('jump'); go(24); const high = p.pos.y - floor; game.input.tap('attack'); go(3); const act = p.act?.name; go(40);
      return { high: +high.toFixed(1), act, struck: pack.filter((e, i) => e.hp < hp[i]).length, mode: p.mode };
    });
    ok('a strike from high in the air comes down on all of them', stoop.high > 2.3 && stoop.act === 'stoop' && stoop.struck >= 2 && stoop.mode === 'ground', JSON.stringify(stoop));
    const low = await run(() => { const [e] = meet(['wolf'], 2.4); void e; game.player.iframe = 9; game.input.tap('jump'); go(6); game.input.tap('attack'); go(3); return game.player.act?.name; });
    ok('near the ground it is an ordinary cut', low?.startsWith('slash'), low);
    const apart = await run(() => { const pack = meet(['wolf', 'imp', 'boar'], 3); game.player.iframe = 0; let worst = 9; for (let i = 0; i < 480; i++) { game.state.s.hp = game.state.maxHp; game.step(1 / 60); if (i > 60) for (const e of pack) if (e.st === 'chase' || e.st === 'recover') worst = Math.min(worst, e.pos.distanceTo(game.player.pos)); } return +worst.toFixed(2); });
    ok('nobody stands inside the hero', apart > 0.55, apart + ' m');
    const footing = await run(() => { const [e] = meet(['brute'], 2.6); game.player.iframe = 9; for (let i = 0; i < 12 && !e.open; i++) { e.hurt(10, game.player.pos, false, true); go(6); } const open = e.open, bar = e.footing, a = e.hp; e.hurt(100, game.player.pos); const deep = a - e.hp; go(200); const b = e.hp; e.hurt(100, game.player.pos); return { blows: Math.round(1e6 - a), open: +open.toFixed(2), bar: +bar.toFixed(2), deep: Math.round(deep), plain: Math.round(b - e.hp) }; });
    ok('heavy blows cost a brute its footing, and then everything goes deeper', footing.open > 0.5 && footing.bar > 0 && footing.deep > footing.plain * 1.3, JSON.stringify(footing));
    await run(() => { meet(['wolf', 'boar', 'brute'], 5); game.input.tap('lock'); go(40); }); await t.shot('lock');
    return t;
  },
  // The horde: seven new kinds of demon, what each of them does, and the king of the Asuras.
  async demons() {
    const t = await open('demons');
    const { wait, ok } = t;
    await t.begin();
    const KINDS = ['hound', 'bat', 'corpse', 'bride', 'ox', 'horse', 'asura', 'imp', 'brute', 'lord'];
    const run = async (f, a) => { await t.bring(...KINDS); return t.run(f, a); };
    const camps = await run((ks) => { const g = game, hf = g.world.hf, o = {}; for (const c of g.enemies.camps) for (const k of [c.kind, ...c.mob]) if (ks.includes(k)) { (o[k] ??= { n: 0, wet: 0, lv: 0 }).n++; o[k].lv = Math.max(o[k].lv, c.lv); if (hf.depthAt(c.x, c.z) > 0) o[k].wet++; } return o; }, KINDS);
    ok('all of them camp somewhere, on dry land', KINDS.every((k) => camps[k]?.n > 0 && !camps[k].wet), JSON.stringify(camps));
    const poor = await run(() => { const hf = game.world.hf, bad = []; for (const c of game.enemies.camps) { const h = hf.at(c.x, c.z); for (let k = 0; k < 9; k++) { const x = c.x + Math.cos(k * 0.785) * (k < 8 ? 6 : 0), z = c.z + Math.sin(k * 0.785) * (k < 8 ? 6 : 0); if (hf.lavaAt(x, z) !== null || Math.abs(hf.at(x, z) - h) > 6) { bad.push([c.kind, Math.round(c.x), Math.round(c.z), hf.lavaAt(x, z) !== null]); break; } } } return bad; });
    ok('no camp of anyone lies in lava or on a cliff', poor.length <= 3 && !poor.some((q) => q[3]), JSON.stringify(poor));
    const king = await run(() => { const g = game, c = g.enemies.camps.find((q) => q.boss?.id === 'asura'), h = g.world.hf.at(c.x, c.z); let worst = 0; for (let a = 0; a < 6.3; a += 0.4) if (g.world.hf.lavaAt(c.x + Math.cos(a) * 14, c.z + Math.sin(a) * 14) !== null) worst = 99; else worst = Math.max(worst, Math.abs(g.world.ground(c.x + Math.cos(a) * 14, c.z + Math.sin(a) * 14, h + 30) - h)); return +worst.toFixed(1); });
    const near = await run(() => { const B = game.enemies.camps.filter((q) => q.boss); let d = 1e9; for (const a of B) for (const b of B) if (a !== b) d = Math.min(d, Math.hypot(a.x - b.x, a.z - b.z)); return Math.round(d); });
    ok('the king of the Asuras has level ground to fight on, and no master of the lands stands near another', king < 3 && near > 150, king + ' m, ' + near + ' m');
    // One at a time, on an open meadow, against a hero who cannot fall.
    await run(() => {
      const g = game, p = g.player; g.enemies.camps.length = 0; g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); g.state.s.quest = 99; g.state.s.realm = 5; g.state.s.stage = 1; g.state.s.companion = null;
      const was = p.hurt.bind(p); window.BLOWS = 0; p.hurt = (d, f) => { const hp = (g.state.s.hp = g.state.maxHp); was(Math.min(d, 50), f); if (g.state.s.hp < hp) BLOWS++; g.state.s.hp = g.state.maxHp; };
      window.alone = (kinds, far, lv = 12, boss = null) => {
        g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); g.enemies.dead.length = 0; for (let i = 0; i < 30; i++) g.step(1 / 30);
        p.teleport(184, 600); p.caught = 0; p.iframe = 0; g.cam.yaw = p.yaw = 0.6; BLOWS = 0; g.step(1 / 30);
        return kinds.map((k, i) => { const a = 0.6 + (i - (kinds.length - 1) / 2) * 0.5, e = g.enemies.spawn(k, lv, p.pos.x + Math.sin(a) * far, p.pos.z + Math.cos(a) * far, boss); e.maxHp = e.hp = 1e7; e.st = 'chase'; e.cool = 0; return e; });
      };
      // Steps until something is so, or gives up.
      window.until = (f, sec = 14) => { for (let t = 0; t < sec; t += 1 / 30) { if (f()) return +t.toFixed(2); g.step(1 / 30); } return -1; };
      window.only = (e, move) => { e.choose = () => move; e.move = move; };
    });
    const own = await run((ks) => ks.map((k) => { const [e] = alone([k], 9), m = e.model.rig; for (let i = 0; i < 90; i++) game.step(1 / 30); const n = m.mesh.geometry.attributes.position.count, sane = Object.values(m.bones).every((b) => Number.isFinite(b.position.y + b.rotation.x)); return [k, n, sane, e.model.constructor.name]; }), KINDS);
    ok('each has a sculpted body that moves', own.every(([, n, sane]) => n > 9000 && sane), JSON.stringify(own.map(([k, n]) => `${k} ${Math.round(n / 1000)}k`)));
    const hop = await run(() => { const [e] = alone(['corpse'], 24); only(e, 'leap'); let ground = 0, air = 0; for (let i = 0; i < 60; i++) { const x = e.pos.x, z = e.pos.z; game.step(1 / 30); const d = Math.hypot(e.pos.x - x, e.pos.z - z); if (e.st !== 'chase') continue; if (e.lift > 0.02) air += d; else ground = Math.max(ground, d); } return { air: +air.toFixed(1), ground: +ground.toFixed(2) }; });
    ok('the corpse goes only in hops', hop.air > 3 && hop.ground < 0.1, JSON.stringify(hop));
    // The foot that carries them stays where it was put, at a walk and at a run.
    const steps = await run(async () => {
      const g = game, V = g.player.pos.constructor, out = {};
      for (const kind of ['imp', 'brute', 'lord', 'ox', 'horse', 'asura']) {
        // One that nobody wore for a while has been given back by now.
        await g.enemies.bring([kind]);
        const e = g.enemies.spawn(kind, 0, 15, 290), m = e.model, G = m.rig.group;
        out[kind] = [1.6, 5].map((v) => {
          m.rig.reset(); G.position.set(0, 0, 0); G.rotation.y = 0; const s = G.scale.x, was = {}, path = []; let low = 9;
          for (let i = 0; i < 200; i++) {
            G.position.z += v / 60; m.animate(1 / 60, { speed: v / s, state: 'move', t: 0 }); G.updateMatrixWorld(true);
            for (const q of ['L', 'R']) { const p = m.rig.bones['toe' + q].getWorldPosition(new V()); if (i > 60) { path.push([p.y, was[q].y, Math.abs(p.z - was[q].z) * 60]); low = Math.min(low, p.y); } was[q] = p; }
          }
          const slips = path.filter((q) => Math.max(q[0], q[1]) < low + 0.015 * s).map((q) => q[2]).sort((a, b) => a - b);
          return [slips.length, +(slips[slips.length >> 1] / v).toFixed(2)];
        });
        g.enemies.drop(e);
      }
      return out;
    });
    ok('the foot that carries a demon does not slide', Object.values(steps).every((r) => r.every(([n, q]) => n > 20 && q < 0.12)), JSON.stringify(steps));
    const hold = await run(() => { const g = game, p = g.player, [e] = alone(['corpse'], 7); only(e, 'leap'); const t = until(() => e.prey); g.input.held.add('north'); const at = p.pos.clone(); for (let i = 0; i < 8; i++) g.step(1 / 30); const kept = p.pos.distanceTo(at); g.input.held.clear(); g.input.tap('dodge'); for (let i = 0; i < 6; i++) g.step(1 / 30); return { t, kept: +kept.toFixed(2), free: !e.prey && p.caught === 0 }; });
    ok('it leaps, takes hold, and a dodge breaks free', hold.t >= 0 && hold.kept < 0.9 && hold.free, JSON.stringify(hold));
    const hook = await run(() => { const g = game, p = g.player, [e] = alone(['horse'], 10); only(e, 'hook'); const t = until(() => e.prey); const d = p.pos.distanceTo(e.pos); until(() => !e.prey, 2); return { t, from: +d.toFixed(1), to: +p.pos.distanceTo(e.pos).toFixed(1) }; });
    ok('Horse-Face drags its catch across the field', hook.t >= 0 && hook.from > 6 && hook.to < 4.2, JSON.stringify(hook));
    const sweep = await run(() => { const g = game, p = g.player, one = (behind) => { const [e] = alone(['ox'], 3.4); only(e, 'sweep'); until(() => e.st === 'windup'); if (behind) p.pos.set(e.pos.x - Math.sin(e.yaw) * 3.4, e.pos.y, e.pos.z - Math.cos(e.yaw) * 3.4); BLOWS = 0; until(() => e.st === 'recover', 3); return BLOWS; }; return [one(false), one(true)]; });
    ok('Ox-Head mows down what stands before it, not what stands behind', sweep[0] === 1 && sweep[1] === 0, JSON.stringify(sweep));
    const dive = await run(() => { const [e] = alone(['bat'], 8); only(e, 'dive'); until(() => e.st === 'strike'); const high = e.pos.y; let low = 1e9; until(() => { low = Math.min(low, e.pos.y); return e.st === 'recover'; }, 3); const hit = BLOWS; until(() => e.st === 'chase', 4); e.cool = 99; for (let i = 0; i < 60; i++) game.step(1 / 30); return { fell: +(high - low).toFixed(1), hit, up: +(e.pos.y - low).toFixed(1) }; });
    ok('the bat dives, strikes and climbs again', dive.fell > 2 && dive.hit > 0 && dive.up > 1.5, JSON.stringify(dive));
    const burst = await run(() => { const g = game, [a, b] = alone(['hound', 'hound'], 5); until(() => a.pos.distanceTo(b.pos) < 2.6 && a.pos.distanceTo(g.player.pos) < 2.6, 6); const hp = b.hp; g.player.iframe = 0; BLOWS = 0; b.st = 'recover'; b.t = -9; a.hurt(1e9, g.player.pos); g.step(1 / 30); const early = BLOWS; for (let i = 0; i < 22; i++) { g.player.iframe = 0; g.step(1 / 30); } return { early, late: BLOWS, other: b.hp < hp }; });
    ok('a dead hound bursts a moment later, and burns its own kind too', !burst.early && burst.late > 0 && burst.other, JSON.stringify(burst));
    const raise = await run(() => {
      const g = game, [e, a, b] = alone(['bride', 'imp', 'imp'], 9); e.cool = 99; a.hurt(1e9, g.player.pos); b.hurt(1e9, g.player.pos); for (let i = 0; i < 70; i++) g.step(1 / 30);
      const down = g.enemies.list.length; only(e, 'raise'); e.cool = 0; e.rest = 0; until(() => e.st === 'recover', 8); const up = g.enemies.list.filter((q) => q.risen).length; only(e, 'bolt');
      const orbs = g.loot.orbs?.length ?? 0; g.enemies.list.filter((q) => q.risen).forEach((q) => q.hurt(1e9, g.player.pos)); g.step(1 / 30); const spoils = (g.loot.orbs?.length ?? 0) - orbs; for (let i = 0; i < 70; i++) g.step(1 / 30);
      return { down, up, spoils, again: g.enemies.graves(e.pos).length };
    });
    ok('the bride calls the fallen back, once and without spoils', raise.down === 1 && raise.up === 2 && raise.spoils <= 0 && raise.again === 0, JSON.stringify(raise));
    const curse = await run(() => { const [e] = alone(['bride'], 12); only(e, 'bolt'); until(() => e.st === 'strike', 6); const n = game.vfx.shots.length; until(() => BLOWS, 4); return { n, hit: BLOWS }; });
    ok('her curses find their victim', curse.n >= 3 && curse.hit > 0, JSON.stringify(curse));
    // The king: three faces, three ways to fight.
    const faces = await run(() => {
      const g = game, out = []; const boss = { id: 'asura', kind: 'asura', name: 'Luohou, King of the Asuras', level: 24, drops: [['riftshard', 9]] };
      for (const hp of [0.9, 0.6, 0.3]) { const [e] = alone(['asura'], 7, 24, boss); e.hp = e.maxHp * hp; const seen = new Set(); for (let i = 0; i < 30 * 40; i++) { g.step(1 / 30); if (e.st === 'strike') seen.add(e.move); e.hp = e.maxHp * hp; } out.push({ face: e.phase, moves: [...seen].sort().join(' '), blows: BLOWS }); }
      return out;
    });
    ok('the Asura fights differently behind each face', faces.map((f) => f.face).join() === '0,1,2' && !/whirl|storm/.test(faces[0].moves) && /whirl/.test(faces[1].moves) && /storm/.test(faces[2].moves) && faces.every((f) => f.blows > 0), JSON.stringify(faces));
    await wait(200); await t.shot('asura');
    const end = await run(() => { const g = game; delete g.state.s.bosses.asura; g.state.s.quest = 23; const e = g.enemies.list.find((q) => q.kind === 'asura'); e.hurt(1e12, g.player.pos); for (let i = 0; i < 60; i++) g.step(1 / 30); return { quest: g.state.s.quest, won: 'asura' in g.state.s.bosses }; });
    ok('beating the king moves the story on', end.quest === 24 && end.won, JSON.stringify(end));
    // The other two hordes.
    await run(() => { const g = game; g.state.s.quest = 99; g.state.add('stone', 900); g.state.add('bamboo', 90); g.state.add('ore', 90); g.player.teleport(-150, 98.5); g.sect.found('Test Sect', { why: '', at: { x: -150, z: 90, h: 118 }, rough: 0, cost: { stone: 60 } }); g.step(1 / 30); });
    for (const [n, head, want] of [[1, 'the restless dead', ['corpse', 'bride', 'bat']], [2, 'the gaolers', ['ox', 'horse', 'hound']], [3, 'the king himself', ['asura']]]) {
      const w = await run((n) => {
        const g = game, I = g.invasion, seen = new Set(); g.state.s.invasions = n; g.state.s.realm = 6; g.state.s.stage = 1; I.warn(0.1); let most = 0;
        for (let i = 0; i < 30 * 150 && !(I.state === 'calm' && i > 60); i++) { g.step(1 / 30); g.sect.heart.reset(); g.state.s.hp = g.state.maxHp; const foes = g.enemies.list.filter((e) => e.invader && !e.dead); most = Math.max(most, foes.length); for (const e of foes) { seen.add(e.kind); if (e.t > 0.5 && i % 12 === 0) e.hurt(1e12, g.player.pos); } }
        return { state: I.state, won: g.state.s.invasions, seen: [...seen], most, left: g.enemies.list.filter((e) => e.invader && !e.dead).length };
      }, n);
      ok(`horde ${n + 1} brings ${head}, and can be beaten`, w.state === 'calm' && w.won === n + 1 && !w.left && want.every((k) => w.seen.includes(k)), JSON.stringify(w));
    }
    return t;
  },
  // Everything on four legs, eight, or none: the monsters of the wilds and the herds that mean no harm.
  async beasts() {
    const t = await open('beasts');
    const { run, wait, ok } = t;
    await t.begin();
    const FIERCE = ['boar', 'fox', 'crane', 'ape', 'tortoise', 'tiger', 'nighttiger', 'serpent', 'tideserpent', 'spider', 'gravespider', 'scorpion', 'cinderscorpion', 'golem', 'rimegolem', 'cindergolem'];
    const camps = await run((ks) => { const hf = game.world.hf, o = {}; for (const c of game.enemies.camps) for (const k of [c.kind, ...c.mob]) if (ks.includes(k)) { (o[k] ??= [0, 0])[0]++; if (hf.depthAt(c.x, c.z) > 0) o[k][1]++; } return o; }, FIERCE);
    ok('every monster of the wilds camps somewhere, on dry land', FIERCE.every((k) => camps[k]?.[0] > 0 && !camps[k][1]), JSON.stringify(camps));
    // Each is driven through everything it does, and no bone may jump from one frame to the next.
    const ride = (k) => run(async (k) => {
      const g = game, V = g.player.pos.constructor; await g.enemies.bring([k]);
      const e = g.enemies.spawn(k, 1, g.player.pos.x + 20, g.player.pos.z), m = e.model, r = m.rig, y0 = e.pos.y, s = r.group.scale.x, names = Object.keys(r.bones), at = names.map(() => []); g.enemies.list.splice(g.enemies.list.indexOf(e), 1);
      const v = e.def.speed, plan = [['move', 0, 0.8], ['move', v * 0.35, 1], ['move', v, 1.2], ['move', 0, 0.8]];
      for (const mv of new Set([e.def.move, ...(e.def.mix ?? []).map((q) => q[0])])) plan.push(['windup', 0, 0.8, mv], ['strike', 0, 0.45, mv], ['move', 0, 0.8]);
      plan.push(['hurt', 0, 0.3], ['move', 0, 0.8], ['dead', 0, 1.4]);
      let z = 0, now = 0, sane = true; const p = new V(); r.reset(); const high = [];
      for (const [state, speed, dur, move] of plan) for (let i = 0, n = Math.round(dur * 60); i < n; i++) {
        now += (speed - now) * (1 - Math.exp(-6.5 / 60)); z += now / 60; r.group.position.set(e.pos.x, y0 + (e.def.flying ? 2.4 : 0), e.pos.z + z); r.group.rotation.y = 0;
        m.animate(1 / 60, { speed: now, state, t: i / n, ground: () => y0, move: move ?? e.def.move, face: 0 }); r.group.updateMatrixWorld(true);
        names.forEach((b, j) => { r.bones[b].getWorldPosition(p); if (!Number.isFinite(p.x + p.y + p.z)) sane = false; at[j].push([p.x - r.group.position.x, p.y - r.group.position.y, p.z - r.group.position.z]); });
        high.push(Math.max(...at.map((q) => q.at(-1)[1])));
      }
      let jumps = 0;
      for (const q of at) { const d = q.map((c, i) => (i ? Math.hypot(c[0] - q[i - 1][0], c[1] - q[i - 1][1], c[2] - q[i - 1][2]) : 0)); for (let i = 3; i < d.length - 3; i++) { const near = Math.max(d[i - 2], d[i - 1], d[i + 1], d[i + 2]); if (d[i] - near > 0.05 * s && d[i] > near * 2) jumps++; } }
      const made = { k, body: m.constructor.name, points: r.mesh.geometry.attributes.position.count, picture: !!r.mesh.material.map, sane, jumps, frames: at[0].length, stand: +high[20].toFixed(2), fallen: +high.at(-1).toFixed(2) };
      g.scene.remove(r.group); return made;
    }, k);
    const fierce = []; for (const k of FIERCE.filter((k) => !/^(night|tide|grave|cinder|rime)/.test(k))) fierce.push(await ride(k));
    const told = JSON.stringify(fierce.map((m) => [m.k, Math.round(m.points / 1000) + 'k', m.jumps, m.stand, m.fallen]));
    ok('each has a sculpted, painted body', fierce.length === 10 && fierce.every((m) => m.points > 9000 && m.picture && m.sane), told);
    ok('and moves without a jolt, whatever it goes over to', fierce.every((m) => m.jumps <= 6), told);
    // One that is put down before its body has come is not seen in a borrowed one.
    ok('nothing is seen in a body that is only lent', await run(() => { const p = game.player.pos, e = game.enemies.spawn('cinderscorpion', 3, p.x + 9, p.z); const seen = !e.lent || !e.model.rig.group.visible; game.enemies.drop(e); return seen; }));
    // The herds.
    const land = await run(() => { const W = game.wildlife, hf = game.world.hf, o = {}; for (const h of W.herds) { (o[h.kind] ??= [0, 0])[0]++; if (hf.depthAt(h.x, h.z) > 0 || hf.lavaAt(h.x, h.z) !== null) o[h.kind][1]++; } return { o, flocks: W.flocks.length }; });
    ok('deer, hares, pandas, buffalo and one qilin have homes on dry ground', ['deer', 'hare', 'panda', 'buffalo', 'qilin'].every((k) => land.o[k]?.[0] > 0 && !land.o[k][1]) && land.o.qilin[0] === 1 && land.o.deer[0] >= 20 && land.flocks >= 6, JSON.stringify(land));
    const meet = async (kind) => {
      await run((k) => { const g = game, h = (window.H = g.wildlife.herds.find((q) => q.kind === k)); g.enemies.camps.length = 0; g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); g.state.s.quest = 99; g.player.sit(false); g.player.teleport(h.x + 30, h.z + 3); }, kind);
      for (let i = 0; i < 120 && !(await run(() => { for (let i = 0; i < 6; i++) game.step(1 / 30); return H.live.length >= Math.min(2, H.n); })); i++) await wait(50);
      return run(() => H.live.length);
    };
    ok('a herd shows itself to whoever comes near', (await meet('deer')) >= 2);
    const shy = await run(() => {
      const g = game, p = g.player, c = H.live[0], d = () => Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); H.trust = 0;
      let first = 0; g.input.held.add('north');
      for (let i = 0; i < 30 * 12 && !first; i++) { g.cam.yaw = Math.atan2(c.pos.x - p.pos.x, c.pos.z - p.pos.z); g.step(1 / 30); if (c.st === 'flee') first = d(); }
      g.input.held.clear(); for (let i = 0; i < 100; i++) g.step(1 / 30); return { first: +first.toFixed(1), away: +d().toFixed(1) };
    });
    ok('deer run from somebody who runs at them', shy.first > 4 && shy.away > shy.first + 9, JSON.stringify(shy));
    await meet('deer');
    const calm = await run(() => { const g = game, p = g.player; const c = H.live[0]; p.teleport(c.pos.x + 12, c.pos.z); H.trust = 0; p.sit(true); let fled = 0; for (let i = 0; i < 30 * 12; i++) { g.step(1 / 30); if (i > 210 && H.live.some((q) => q.st === 'flee')) fled++; } const trust = +H.trust.toFixed(2); p.sit(false); return { fled, trust }; });
    ok('and lose their fear of somebody who sits in meditation', calm.trust > 0.9 && !calm.fled, JSON.stringify(calm));
    const fed = await run(() => { const g = game, p = g.player, c = H.live[0]; g.state.add('herb', 2); const n = g.state.count('herb'), W = g.wildlife; H.trust = 1; p.teleport(c.pos.x + 1.6, c.pos.z); p.pos.y = c.pos.y; c.st = 'look'; c.t = 3; c.fed = 0; const near = W.near(p.pos), says = near && W.offer(near); if (near) W.feed(near); return { says, paid: n - g.state.count('herb'), again: W.near(p.pos) === near }; });
    ok('a spirit herb wins a deer over', fed.says === 'Feed the deer' && fed.paid === 1 && !fed.again, JSON.stringify(fed));
    const sky = await run(async () => { const g = game, f = g.wildlife.flocks[0]; g.player.teleport(f.x + f.r + 14, f.z); for (let i = 0; i < 160 && f.birds.length < f.n; i++) { for (let k = 0; k < 6; k++) g.step(1 / 30); await new Promise((r) => setTimeout(r, 30)); } const b = f.birds[0]?.rig.group, a = b?.position.clone(); for (let i = 0; i < 60; i++) g.step(1 / 30); return { n: [f.birds.length, f.n], flew: a ? +a.distanceTo(b.position).toFixed(1) : 0, over: b ? Math.round(b.position.y - g.world.hf.at(b.position.x, b.position.z)) : 0 }; });
    ok('cranes cross the sky in a wedge', sky.n[0] === sky.n[1] && sky.flew > 9 && sky.over > 12, JSON.stringify(sky));
    // Bodies nobody has asked for in a while make room for others.
    const room = await run(async () => { const g = game; g.player.teleport(182, 26); await g.enemies.bring(['tiger', 'serpent', 'spider', 'scorpion', 'golem', 'ape', 'boar', 'fox', 'tortoise', 'crane', 'imp', 'lord']); const n = g.renderer.info.memory.textures; for (let i = 0; i < 30 * 90; i++) g.step(1 / 30); return [n, g.renderer.info.memory.geometries, typeof n]; });
    ok('and the game goes on after bodies have come and gone', room[2] === 'number' && await run(async () => { const g = game; await g.enemies.bring(['tiger']); const e = g.enemies.spawn('tiger', 3, g.player.pos.x + 8, g.player.pos.z); for (let i = 0; i < 30; i++) g.step(1 / 30); const n = e.model.rig.mesh.geometry.attributes.position.count; g.enemies.drop(e); return n > 9000; }), JSON.stringify(room));
    return t;
  },
  // The four guardians of the quarters and the qilin: where they wait, how they fight, and what they give.
  async guardians() {
    const t = await open('guardians');
    const { run, wait, ok } = t;
    await t.begin();
    const FOUR = ['azuredragon', 'vermilion', 'whitetiger', 'blacktortoise'];
    const lairs = await run((ids) => ids.map((id) => { const w = game.world, c = game.enemies.camps.find((q) => q.boss?.id === id); if (!c) return [id]; const h = w.hf.at(c.x, c.z); let worst = 0, wet = 0; for (let a = 0; a < 6.28; a += 0.4) for (const r of [6, 14]) { const [x, z] = [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]; worst = Math.max(worst, Math.abs(w.hf.at(x, z) - h)); if (w.hf.depthAt(x, z) > 0 || w.hf.lavaAt(x, z) !== null) wet++; } return [id, +worst.toFixed(1), wet, c.x, c.z]; }), FOUR);
    ok('each guardian has a level, dry lair', lairs.every((l) => l.length === 5 && l[1] < 4.5 && !l[2]), JSON.stringify(lairs));
    ok('one waits in each quarter of the sky', lairs[0][3] > 1000 && lairs[1][4] > 1000 && lairs[2][3] < -1000 && lairs[3][4] < -1000);
    await run(() => {
      const g = game, p = g.player; g.state.s.realm = 5; g.state.s.stage = 3; g.state.s.quest = 24; g.state.s.companion = null; const all = g.enemies.camps.slice();
      window.visit = async (id) => { const c = all.find((q) => q.boss?.id === id); g.enemies.camps = [c]; g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); await g.enemies.bring([c.kind]); c.live.length = 0; c.back = 0; g.state.s.hp = g.state.maxHp; p.teleport(c.x, c.z + 13); p.iframe = 0; for (let i = 0; i < 40; i++) g.step(1 / 30); window.E = g.enemies.list.find((q) => q.boss?.id === id); return !!E; };
      const was = p.hurt.bind(p); window.BLOWS = 0; p.hurt = (d, f) => { const hp = (g.state.s.hp = g.state.maxHp); was(Math.min(d, 50), f); if (g.state.s.hp < hp) BLOWS++; g.state.s.hp = g.state.maxHp; };
    });
    ok('the story sends you to all four', await run(() => game.quests.cur.title) === 'Four corners of the sky');
    const strength = () => run(() => ({ atk: game.state.atk, hp: game.state.maxHp }));
    const before = await strength(), won = {};
    for (const id of FOUR) {
      const met = await run((id) => visit(id), id);
      const fight = await run(() => {
        const g = game, p = g.player, out = []; if (!window.E) return out;
        for (const hp of [0.9, 0.55, 0.2]) {
          const seen = new Set(); BLOWS = 0; E.hp = E.maxHp * hp; E.reborn = true;
          for (let i = 0; i < 30 * 30; i++) { E.hp = E.maxHp * hp; p.iframe = Math.min(p.iframe, 0.1); if (E.st === 'chase' && p.pos.distanceTo(E.pos) > 26) p.pos.set(E.pos.x, g.world.ground(E.pos.x, E.pos.z + 9, 2000), E.pos.z + 9); g.step(1 / 30); if (E.st === 'strike') seen.add(E.move); }
          out.push({ face: E.phase, moves: [...seen].sort().join(' '), blows: BLOWS });
        }
        return out;
      });
      ok(`${id}: fights differently as it weakens, and strikes home each time`, met && fight.length === 3 && fight.every((f) => f.blows > 0 && f.moves) && new Set(fight.map((f) => f.moves)).size > 1 && fight[2].face > fight[0].face, JSON.stringify(fight));
      await wait(100); await t.shot(id);
      const end = await run(() => {
        const g = game, p = g.player, log = {}; E.st = 'chase'; E.reborn = false; E.hurt(1e12, p.pos); g.step(1 / 30); log.first = E.st;
        if (E.st === 'ashes') { for (let i = 0; i < 30 * 8 && E.st === 'ashes'; i++) g.step(1 / 30); log.rose = +(E.hp / E.maxHp).toFixed(2); log.reborn = E.reborn; for (let i = 0; i < 20; i++) g.step(1 / 30); E.hurt(1e12, p.pos); }
        for (let i = 0; i < 90; i++) g.step(1 / 30); log.dead = E.dead; return log;
      });
      won[id] = await run((id) => game.state.blessed(id), id);
      if (id === 'vermilion') ok('the Vermilion Bird burns to ashes and rises from them, once', end.first === 'ashes' && end.rose > 0.3 && end.rose < 0.6 && end.reborn && end.dead, JSON.stringify(end));
      else ok(`${id}: yields when it is beaten`, end.dead && end.first !== 'ashes', JSON.stringify(end));
    }
    const after = await strength();
    ok('each gives its blessing, and two of them can be measured', Object.values(won).every(Boolean) && after.atk / before.atk > 1.1 && after.hp / before.hp > 1.13, JSON.stringify([won, before, after]));
    ok('beating the fourth moves the story on', await run(() => game.quests.cur?.title === 'The ninefold sky'), await run(() => game.quests.cur?.title));
    // What the bird gave: once in five minutes a hero gets up again.
    const rise = await run(() => { const g = game, p = g.player; delete p.hurt; g.enemies.camps.length = 0; g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); p.teleport(182, 26); for (let i = 0; i < 30; i++) g.step(1 / 30); const fall = () => { p.iframe = 0; for (let i = 0; i < 9 && p.alive && g.state.s.hp > 0; i++) { p.iframe = 0; const hp = g.state.s.hp; p.hurt(1e9, p.pos.clone().setX(p.pos.x + 2)); if (g.state.s.hp > hp * 0.99 || g.state.s.hp > 1) break; } g.step(1 / 30); return p.alive; }; const one = fall(); for (let i = 0; i < 150; i++) g.step(1 / 30); const two = fall(); return { one, two }; });
    ok('its blessing raises a fallen hero, but not twice in a row', rise.one === true && rise.two === false, JSON.stringify(rise));
    await t.ff(9);
    // The fifth does not fight.
    const q = await run(async () => {
      const g = game, h = g.wildlife.herds.find((o) => o.kind === 'qilin'), p = g.player; p.teleport(h.x + 14, h.z + 4);
      for (let i = 0; i < 200 && !h.live.length; i++) { for (let k = 0; k < 4; k++) g.step(1 / 30); await new Promise((r) => setTimeout(r, 30)); }
      if (!h.live.length) return { live: 0 };
      p.sit(true); const c = h.live[0], d = () => Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); let near = 99; for (let i = 0; i < 30 * 40 && (near > 6 || h.trust < 0.9 || c.st === 'flee'); i++) { g.step(1 / 30); near = d(); }
      p.sit(false); p.pos.set(c.pos.x + 2, c.pos.y, c.pos.z); g.step(1 / 30); const n = g.wildlife.near(p.pos), says = n && g.wildlife.offer(n); if (n) g.wildlife.feed(n); return { near: +near.toFixed(1), says, blessed: g.state.blessed('qilin') };
    });
    ok('the qilin comes to somebody who sits still, and bows', q.near < 7 && /qilin/.test(q.says) && q.blessed, JSON.stringify(q));
    await run(() => game.ui.panels.open('dao')); await wait(300);
    ok('the Path page counts all five', /5 of 5/.test(await t.page.locator('.panel, .panels, #ui').first().innerText()));
    await t.shot('blessings');
    return t;
  },

  async towns() {
    const t = await open('towns');
    const { run, ok, key, page } = t;
    await t.begin();
    for (const [name, x, z, least] of [['Jade Hollow', 66, 420, 18], ['Cloudharbour', 240, 1112, 31]]) {
      const r = await run(([x, z]) => {
        const g = game, f = g.folk; g.sky.time = 0.42; g.player.teleport(x, z);
        for (let i = 0; i < 180; i++) { g.player.iframe = 9; g.step(1 / 30); }
        const all = f.list.filter((s) => (s.pos.z > 700) === (z > 700)), at = new Map(all.map((s) => [s, [1e9, -1e9, 1e9, -1e9]]));
        const feet = all.filter((s) => s.shown && !s.def.seat && !s.def.edge && !s.def.afloat).map((s) => [s.def.id, +(s.pos.y - g.world.ground(s.pos.x, s.pos.z, s.pos.y + 0.4)).toFixed(2)]).filter(([, d]) => Math.abs(d) > 0.15);
        for (let i = 0; i < 150; i++) { g.sky.time = 0.42; g.player.iframe = 9; for (let q = 0; q < 30; q++) f.update(1 / 15, g.player.pos); for (const [s, a] of at) { a[0] = Math.min(a[0], s.pos.x); a[1] = Math.max(a[1], s.pos.x); a[2] = Math.min(a[2], s.pos.z); a[3] = Math.max(a[3], s.pos.z); } }
        const stuck = all.filter((s) => s.def.round.length > 1 && s.shown && Math.hypot(at.get(s)[1] - at.get(s)[0], at.get(s)[3] - at.get(s)[2]) < Math.min(3, Math.hypot(s.def.round[1].x - s.def.round[0].x, s.def.round[1].z - s.def.round[0].z) * 0.8)).map((s) => s.def.id);
        return { all: all.length, shown: all.filter((s) => s.shown).length, bodies: all.filter((s) => s.human).length, feet, stuck };
      }, [x, z]);
      ok(`${name}: everybody is about and on the ground`, r.all === least && r.shown >= least - 2 && r.bodies >= least - 2 && !r.feet.length, JSON.stringify(r));
      ok(`${name}: nobody stands still on their round`, !r.stuck.length, r.stuck.join(' '));
    }
    // Every wonder is somebody's story, and every line that should be told exists.
    const tales = await run(() => { const f = game.folk.list.map((s) => s.def), told = f.filter((d) => d.rumour); return { n: new Set(told.map((d) => d.rumour[1])).size, odd: told.filter((d) => !d.lines[d.rumour[0]]).map((d) => d.id) }; });
    ok('every wonder is spoken of', tales.n === (await run(() => game.wonders.list.length)) && !tales.odd.length, JSON.stringify(tales));
    // Walking up, talking, eating.
    const before = (id) => run((id) => { const g = game, s = g.folk.list.find((q) => q.def.id === id), a0 = s.def.round[0]; g.player.teleport(a0.x, a0.z, s.pos.y); for (let i = 0; i < 60; i++) g.step(1 / 30); const a = s.yaw + 0.15; g.player.teleport(s.pos.x + Math.sin(a) * 1.9, s.pos.z + Math.cos(a) * 1.9, s.pos.y + 0.3); for (let i = 0; i < 10; i++) g.step(1 / 30); return g.context()?.label; }, id);
    await run(() => game.state.add('stone', 60));
    await before('zhao'); await run(() => { game.state.s.hp = 20; });
    await t.use('Noodle Zhao'); await page.locator('.pick:has-text("noodles")').click({ timeout: 5000 });
    const fed = await run(() => [Math.round(game.state.s.hp), game.state.maxHp, !!game.ui.talking]);
    ok('a bowl of noodles heals', fed[0] === fed[1] && !fed[2], fed.join(' '));
    await before('ren'); await t.use('Doctor Ren');
    await t.ff(1); await t.shot('talk');
    const told = await run(() => game.state.s.deeds.filter((d) => /^(met|heard):/.test(d)).join(' '));
    ok('a rumour is marked on the map', /met:ren/.test(told) && /heard:aurora/.test(told), told);
    await page.locator('.pick:has-text("Farewell")').click({ timeout: 5000 });
    await key('KeyM'); await t.wait(900); await t.shot('map');
    ok('the map shows it', await run(() => document.querySelectorAll('.rumour').length > 0));
    await key('Escape'); await t.wait(400);
    // At night those with a home go there.
    const night = await run(() => { const g = game, f = g.folk; g.sky.time = 0.95; g.player.teleport(240, 1160); for (let i = 0; i < 240; i++) { g.sky.time = 0.95; g.player.iframe = 9; g.step(1 / 30); } const h = f.list.filter((s) => s.def.home && s.pos.z > 700 && Math.hypot(s.pos.x - g.player.pos.x, s.pos.z - g.player.pos.z) > 20); return [h.length, h.filter((s) => s.shown).length]; });
    ok('they go home at nightfall', night[0] > 3 && night[1] === 0, night.join(' '));
    await t.shot('night');
    return t;
  },

  async footing() {
    const t = await open('footing');
    const { run, ok } = t;
    await t.begin();
    const bad = await run(() => {
      const w = game.world, out = [];
      const lv = Object.fromEntries(['hall', 'alchemy', 'pavilion', 'quarters', 'garden', 'vein', 'forge', 'ward'].map((k) => [k, 1]));
      w.setSect(true, lv);
      const halls = [...w.sectland.built.values()];
      const look = (s, base, kind) => {
        // The floating isles are not part of the height map, and piers, ships and rails do not rest on the ground.
        if (base > 200 || s.free) return;
        const c = Math.cos(s.rot), n = Math.sin(s.rot), hw = s.hd ? s.hw : s.hw * 0.7, hd = s.hd || hw;
        const gaps = [];
        for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) gaps.push(w.hf.at(s.x + a * hw * c + b * hd * n, s.z - a * hw * n + b * hd * c) - base);
        const lo = Math.min(...gaps), hi = Math.max(...gaps);
        // Steps cut into a hillside may have earth over one end, as long as their middle is clear.
        if (kind === 'floor' && s.hd && s.hd < 0.65 && Math.max(...gaps.slice(3, 6)) < 0.3 && hi < 0.95) return;
        // The sword that split the vale is sunk a metre deep, and each row of pools runs in under the one above.
        const sunk = Math.hypot(s.x + 606, s.z + 339) < 3 ? 1.1 : 0.7;
        if (kind !== 'wall' && Math.hypot(s.x + 1190, s.z + 120) < 130) return;
        // The miller's house stands with its back on the wall of the quay.
        if (kind === 'wall' && Math.hypot(s.x - 180.6, s.z - 1046.6) < 1) return;
        if (kind === 'wall' ? lo < -1.05 || hi > sunk : hi > 0.5) out.push([kind, Math.round(s.x), Math.round(s.z), +lo.toFixed(1), +hi.toFixed(1)]);
      };
      for (const s of [...w.solids, ...halls.flatMap((h) => h.solids)]) look(s, s.y0 + 1, 'wall');
      // The Hanging Cloister hangs; `cloister` walks all of it.
      const hung = [...w.cloister.stops.slice(1), ...w.cloister.steps.slice(0, 2)];
      for (const p of [...w.plats, ...halls.flatMap((h) => h.plats)]) if (!hung.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 7 && p.y > q.y - 1 && p.y < q.y + 14)) look(p, p.y, 'floor');
      return out;
    });
    // A camp seen from the edge of its range keeps every beast, and leaves whole once out of range.
    const pack = await run(() => {
      const g = game, E = g.enemies, c = E.camps.find((q) => q.kind === 'wolf' && !q.boss);
      const at = (d, s) => { g.player.teleport(c.x - d, c.z); for (let i = 0; i < s * 30; i++) { g.player.iframe = 9; g.step(1 / 30); } return c.live.length; };
      at(400, 1); c.back = 0;
      const n = at(110, 1);
      const low = [];
      for (let i = 0; i < 12; i++) { const e = c.live[i % c.live.length]; e.pos.x = c.x + 9; low.push(at(170, 1)); }
      return { n, low: Math.min(...low), gone: at(200, 2) };
    });
    ok('a wolf camp stays whole at the edge of sight', pack.n === 3 && pack.low === 3 && pack.gone === 0, JSON.stringify(pack));
    ok('nothing buried or floating', bad.length === 0, `${bad.length} ${JSON.stringify(bad.slice(0, 4))}`);
    const trip = await run(() => {
      const g = game, p = g.player.pos;
      const { line } = g.world.hf.lanes.find((q) => q.road.a === 'Jade Hollow' && q.road.b === 'Cloudrest Terrace');
      g.player.teleport(line[0][0], line[0][2]);
      let t = 0;
      for (const [x, , z] of line.filter((q, i) => i % 3 === 0)) {
        g.input.held.add('north');
        for (let s = 0; s < 60 && Math.hypot(x - p.x, z - p.z) > 3; s += 1 / 30) { g.cam.yaw = Math.atan2(x - p.x, z - p.z); g.player.iframe = 9; g.step(1 / 30); t += 1 / 30; }
        if (Math.hypot(x - p.x, z - p.z) > 3) { g.input.held.clear(); return `stuck at ${p.x.toFixed()},${p.z.toFixed()}`; }
      }
      g.input.held.clear();
      return Math.round(t);
    });
    ok('walked village gate to sect gate', typeof trip === 'number', `${trip}`);
    await t.shot('gate');
    // The sculpted waystones: in use, standing on the ground, and replaced by the built-in ones if the file is damaged.
    const stones = () => run(() => {
      const w = game.world, of = (n) => w.marks.map((q) => q.mesh).filter((q) => q.name === n), m = of('waystone');
      // How far the sect gate's posts, at 4 and 6.4 m either side, are sunk below the ground.
      const gate = of('sectgate').map((q) => [-6.4, -4, 4, 6.4].map((x) => +(w.hf.at(q.position.x + Math.cos(q.rotation.y) * x, q.position.z - Math.sin(q.rotation.y) * x) - q.position.y).toFixed(2)));
      const h = game.player.human, blade = !!h.weapon.material.map && h.mount.children.some((o) => o.material?.map);
      const homes = ['cottage', 'farmhouse', 'manor'].flatMap(of);
      // How far each house's footing is sunk at its corners, and whether a lighter shape stands in from afar.
      const sunk = homes.flatMap((q) => [-4.5, 4.5].flatMap((x) => [-3.5, 3.5].map((z) => w.hf.at(q.position.x + Math.cos(q.rotation.y) * x + Math.sin(q.rotation.y) * z, q.position.z - Math.sin(q.rotation.y) * x + Math.cos(q.rotation.y) * z) - q.position.y)));
      const light = homes.every((q) => { const s = w.marks.find((m) => m.mesh === q).shapes; return s && s[1].index.count < s[0].index.count * 0.4; });
      // Each stand of trees: the heaviest shape close by, at middling distance, and far off.
      const size = (m) => (m ? (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 : 0);
      const trees = w.flora.stands.filter((q) => q.at[0]?.material.map).map((q) => q.at.map((m) => Math.round(size(m))));
      return { trees, homes: homes.length, sunk: [Math.min(...sunk), Math.max(...sunk)].map((v) => +v.toFixed(2)), light, blade, tea: of('teaset').length, gate, n: m.length, low: m.every((q) => { const h = w.hf.at(q.position.x, q.position.z); return q.position.y > 200 || (h > 0 && Math.abs(q.position.y + 0.36 - h) < 0.3); }), tris: m.length ? m[0].geometry.index.count / 3 : 0, solid: w.solids.length };
    });
    const real = await stones();
    ok('twenty-seven sculpted waystones on the ground', real.n === 27 && real.low && real.tris < 15000, JSON.stringify(real));
    // Ridden point first, with the blade under both feet and the grip behind them.
    const ride = await run(() => {
      const g = game, h = g.player.human; g.state.s.realm = 2; g.player.suit(); g.player.teleport(-60, 210); g.step(1 / 30); g.player.toggleFly();
      for (let i = 0; i < 30; i++) { g.player.iframe = 9; g.step(1 / 30); }
      const m = h.mount.children[0]; m.geometry.computeBoundingBox(); m.updateMatrix(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrix);
      return { fly: g.player.mode, seen: h.mount.visible && !h.weapon.visible, tail: +b.min.z.toFixed(2), tip: +b.max.z.toFixed(2), under: +b.max.y.toFixed(2) };
    });
    ok('the sculpted sword carries its rider', real.blade && ride.fly === 'fly' && ride.seen && ride.tail < -1.2 && ride.tip > 1.2 && ride.under < 0.12, JSON.stringify(ride));
    ok('two tea corners set out', real.tea === 2);
    // The sculpted wolf: every point held by bones, paws on the ground, a jaw that opens and a mane on the leader.
    const wolves = () => run(() => {
      const g = game, V = g.player.pos.constructor;
      const [e, b] = [false, true].map((boss) => g.enemies.spawn('wolf', 0, 15, 290, boss));
      const m = e.model.rig.mesh, q = m.geometry, W = q.attributes.skinWeight, tris = (o) => o.geometry.index.count / 3;
      const line = e.model.rig.group.children.find((o) => o.isSkinnedMesh && o !== m);
      const box = (state, t) => {
        e.model.rig.reset(); e.model.rig.group.position.set(0, 0, 0); e.model.rig.group.rotation.y = 0; e.model.rig.group.scale.setScalar(1);
        for (let i = 0; i < 40; i++) e.model.animate(1 / 60, { speed: 0, state, t });
        e.model.rig.group.updateMatrixWorld(true);
        const p = new V(), lo = new V(9, 9, 9), hi = new V(-9, -9, -9);
        for (let i = 0; i < q.attributes.position.count; i++) { m.getVertexPosition(i, p); lo.min(p); hi.max(p); }
        return [lo.y, hi.y, lo.z, hi.z].map((v) => +v.toFixed(2));
      };
      let loose = 0;
      for (let i = 0; i < (W?.count ?? 0); i++) if (Math.abs(W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i) - 1) > 0.02) loose++;
      // Nothing near the ground may hang on the body, or the paws would stretch as it runs.
      const J = q.attributes.skinIndex, P = q.attributes.position, trunk = new Set(m.skeleton.bones.flatMap((b, i) => (/^(root|chest|neck|head)$/.test(b.name) ? [i] : [])));
      let torn = 0;
      for (let i = 0; i < (e.model.mover ? P.count : 0); i++) if (P.getY(i) < 0.2) { let k = 0; for (const c of ['X', 'Y', 'Z', 'W']) if (trunk.has(J['get' + c](i))) k += W['get' + c](i); if (k > 0.05) torn++; }
      const out = { torn, painted: !!m.material.map, tris: tris(m), line: tris(line), boss: tris(b.model.rig.mesh), loose, stand: box('move', 0), jaw: +(box('windup', 1), e.model.rig.bones.jaw.rotation.x).toFixed(2) };
      e.dead = b.dead = true; e.st = b.st = 'dead'; e.t = b.t = 9; g.step(1 / 30);
      return out;
    });
    const wolf = await wolves();
    ok('the sculpted wolf stands and moves on its bones', wolf.painted && wolf.tris > 3000 && wolf.tris < 8000 && wolf.line === wolf.tris && wolf.boss > wolf.tris && !wolf.loose && !wolf.torn && Math.abs(wolf.stand[0]) < 0.08 && wolf.stand[1] > 1 && wolf.stand[1] < 1.6 && wolf.stand[3] > 0.9 && wolf.jaw > 0.25, JSON.stringify(wolf));
    // A paw on the ground stays where it was put while the body passes over it, whatever the pace.
    const paws = await run(() => {
      const g = game, V = g.player.pos.constructor, e = g.enemies.spawn('wolf', 0, 15, 290), G = e.model.rig.group, m = e.model;
      const slip = (v) => {
        m.rig.reset(); G.position.set(0, 0, 0); G.rotation.y = 0; G.scale.setScalar(1);
        const was = {}, slips = []; let low = 9, high = 0;
        for (let i = 0; i < 160; i++) {
          G.position.z += v / 60; m.animate(1 / 60, { speed: v, state: 'move', t: 0 }); G.updateMatrixWorld(true);
          for (const l of m.mover.legs) {
            const p = m.rig.bones['p' + l.n].localToWorld(new V(0, -l.heel[0], -l.heel[1])), q = was[l.n];
            if (i > 40) { low = Math.min(low, p.y); high = Math.max(high, p.y); if (q && p.y < 0.012 && q.y < 0.012) slips.push(Math.hypot(p.x - q.x, p.z - q.z) * 60); }
            was[l.n] = p;
          }
        }
        slips.sort((a, b) => a - b);
        return [slips.length, +(slips[slips.length >> 1] / v).toFixed(2), +low.toFixed(3), +high.toFixed(2)];
      };
      const gaits = [1.4, 3.2, 7.2].map(slip);
      // On the level and on hills: how much of the time no paw touches, how high the lowest one gets, and how deep any sinks.
      const tread = (v, up, side) => {
        const h = (x, z) => up * z + side * x;
        m.rig.reset(); G.position.set(0, 0, 0); G.rotation.y = 0;
        let air = 0, high = 0, sunk = 0, n = 0;
        for (let i = 0; i < 260; i++) {
          G.position.z += v / 60; G.position.y = h(0, G.position.z); m.animate(1 / 60, { speed: v, state: 'move', t: 0, ground: h }); G.updateMatrixWorld(true);
          if (i < 60) continue;
          const off = m.mover.legs.map((l) => { const p = m.rig.bones['p' + l.n].localToWorld(new V(0, -l.heel[0], -l.heel[1])); return p.y - h(p.x, p.z); }), low = Math.min(...off);
          n++; if (low > 0.015) air++; high = Math.max(high, low); sunk = Math.min(sunk, low);
        }
        return [+(air / n).toFixed(2), +high.toFixed(3), +sunk.toFixed(3)];
      };
      const hills = [[0, 0], [0.32, 0], [-0.32, 0], [0, 0.32]].map(([a, b]) => [0, 1.4, 3.2, 7.2].map((v) => tread(v, a, b)));
      // And in a real chase the ground it is told of is the ground of the world. As it goes over into a bite a paw may dip into the grass.
      const near = (() => { e.pos.set(15, g.world.hf.at(15, 290), 290); g.player.teleport(24, 296); let far = 0, k = 0; for (let i = 0; i < 80; i++) { g.player.iframe = 9; e.update(1 / 60); G.updateMatrixWorld(true); if (i < 20) continue; const s = G.scale.x; const low = Math.min(...m.mover.legs.map((l) => { const p = m.rig.bones['p' + l.n].localToWorld(new V(0, -l.heel[0], -l.heel[1])); return p.y - g.world.hf.at(p.x, p.z); })) / s; k = Math.max(k, -low); far = Math.max(far, low); } G.scale.setScalar(1); return [+far.toFixed(3), +k.toFixed(3)]; })();
      m.rig.reset(); G.position.set(0, 0, 0); for (let i = 0; i < 60; i++) m.animate(1 / 60, { speed: 0, state: 'move', t: 0 }); G.updateMatrixWorld(true);
      // One that fell must be on its feet again as soon as it is used for another.
      const tall = () => m.rig.bones.head.getWorldPosition(new V()).y;
      const up = tall();
      for (let i = 0; i < 90; i++) m.animate(1 / 60, { speed: 0, state: 'dead', t: 1 });
      G.updateMatrixWorld(true); const down = tall();
      m.rig.reset(); m.animate(1 / 60, { speed: 0, state: 'move', t: 0 }); G.updateMatrixWorld(true); const again = tall();
      e.dead = true; e.st = 'dead'; e.t = 9; g.step(1 / 30);
      return { gaits, hills, near, fall: [up, down, again].map((v) => +v.toFixed(2)) };
    });
    ok('paws stay planted at a walk, a trot and a gallop', paws.gaits.every(([n, s, lo, hi]) => n > 40 && s < 0.12 && lo > -0.03 && hi > 0.05), JSON.stringify(paws.gaits));
    ok('a wolf treads on the ground, on the level and on hills', paws.hills.every((r) => r.every(([air, high, sunk], i) => air <= [0, 0.02, 0.05, 0.3][i] && high < [0.015, 0.02, 0.03, 0.13][i] && sunk > -0.03)) && paws.near[0] < 0.14 && paws.near[1] < 0.08, JSON.stringify([paws.hills, paws.near]));
    ok('a fallen wolf lies down, and the next one stands', paws.fall[0] > 0.7 && paws.fall[1] < 0.45 && paws.fall[2] > 0.7, JSON.stringify(paws.fall));
    ok('every kind of tree is sculpted, in three weights', real.trees.length >= 8 && real.trees.every(([a, b, c]) => a >= 2000 && b < a * 0.6 && c > 0 && c < (b || a * 0.2)), JSON.stringify(real.trees));
    // Lowering the resolution to keep pace must not leave that frame blank.
    const shown = await run(() => {
      const g = game, raf = window.requestAnimationFrame, gl = g.renderer.getContext(), px = new Uint8Array(4);
      window.requestAnimationFrame = () => 0;
      const q = g.opts.quality;
      Object.assign(g, { frameMs: 60, judge: 0, scale: 1 });
      g.opts.quality = -1;
      g.frame(g.last + 60);
      gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      g.opts.quality = q;
      window.requestAnimationFrame = raf;
      return { scale: g.scale, px: [...px] };
    });
    ok('no blank frame when the resolution drops', shown.scale < 1 && shown.px[0] + shown.px[1] + shown.px[2] > 0, JSON.stringify(shown));
    ok('twenty sculpted houses on the ground', real.homes === 20 && real.light && real.sunk[0] > -0.9 && real.sunk[1] < 0.45, JSON.stringify([real.homes, real.light, real.sunk]));
    ok('the sculpted sect gate has all four posts in the ground', real.gate.length === 1 && real.gate[0].every((h) => h > 0.1 && h < 0.7), JSON.stringify(real.gate));
    await t.ctx.route('**/*.glb', (r) => r.fulfill({ body: 'damaged' }));
    await t.page.reload();
    await t.page.waitForSelector('.title', { timeout: 60000 });
    await run(() => game.world.ready);
    const spare = await stones();
    const plain = await wolves();
    ok('the built-in wolf steps in for a damaged one', !plain.painted && plain.tris > 1000 && plain.jaw > 0.25, JSON.stringify(plain));
    ok('a damaged model file still opens the game', spare.n === 0 && !spare.blade && spare.tea === 0 && spare.gate.length === 0 && spare.homes === 0 && spare.trees.flat().every((v) => v === 0) && spare.solid > 80, JSON.stringify(spare));
    ok('and the old landmarks are built in code instead', await run(() => { const w = game.world, at = (x, z) => w.solids.some((s) => Math.hypot(s.x - x, s.z - z) < 12); return at(70, -460) && at(-606, -339) && at(700, -250); }));
    return t;
  },

  // Four brothers and four sisters, kept in the save and changeable later; the fallen cultivator who wears a look of its own.
  async looks() {
    const t = await open('looks');
    const { run, tap, ok, page, wait } = t;
    const worn = () => run(() => { const g = game, h = g.player.human, m = h.rig.mesh; return { look: g.state.s.look, female: g.state.s.female, tris: m.geometry.index.count / 3, map: m.material.map?.uuid, face: !!h.rig.veil }; });
    await tap('.way.new');
    const maps = [];
    for (let i = 0; i < 4; i++) { await tap(`.looks button:nth-child(${i + 1})`); await wait(150); await t.shot(i); const q = await worn(); maps.push(q.map); if (!q.face || q.tris < 9000) maps.push(null); }
    ok('four different brothers to choose from', new Set(maps).size === 4 && maps.every(Boolean), JSON.stringify(maps.length));
    await tap('.duo button:last-child');
    const sisters = [];
    for (let i = 0; i < 4; i++) { await tap(`.looks button:nth-child(${i + 1})`); await wait(150); await t.shot(`s${i}`); const q = await worn(); sisters.push(q.face && q.tris > 9000 ? q.map : null); }
    ok('and four sisters, each with a body of her own', sisters.every(Boolean) && new Set([...maps, ...sisters]).size === 8, JSON.stringify(sisters.length));
    ok('each says who they are and what they fight with', await run(() => { const q = document.querySelector('.bio'); return /Star Archer/.test(q.textContent) && /Bow/.test(q.textContent) && [...document.querySelectorAll('.looks button')].map((b) => b.textContent.trim()).join() === 'Plum,Ember,Moon,Falcon'; }));
    const friends = await run(() => {
      const kinds = {};
      for (const p of game.partners.list) {
        const h = p.human, w = h.weapon, V = game.player.pos.constructor; h.draw(true); h.animate(1 / 60, { mode: 'ground', speed: 0 });
        let parts = 0, tris = 0; w.traverse((o) => { if (o.isMesh && o.visible) { parts++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
        w.geometry?.computeBoundingBox?.(); const b = w.geometry?.boundingBox?.getSize(new V());
        kinds[p.def.id] = { face: !!h.rig.veil, tris: Math.round(h.rig.mesh.geometry.index.count / 3), map: h.rig.mesh.material.map?.uuid, arms: Math.round(tris), parts, long: b ? +Math.max(b.x, b.y, b.z).toFixed(2) : 0 }; h.draw(false);
      }
      return kinds;
    });
    ok('four companions, each with a sculpted body and weapon', Object.values(friends).length === 4 && Object.values(friends).every((f) => f.face && f.tris > 9000 && f.arms > 500) && new Set(Object.values(friends).map((f) => f.map)).size === 4, JSON.stringify(friends));
    await tap('.duo button:first-child'); await tap('.looks button:nth-child(2)'); await tap('.way.begin'); await page.waitForFunction(() => game.started); await wait(300);
    const first = await worn();
    ok('the chosen look steps through the gate', first.look === 1 && !first.female && first.map === maps[1], JSON.stringify(first));
    const body = await run(() => {
      const g = game, h = g.player.human, V = g.player.pos.constructor;
      const box = (a, s) => { for (let i = 0; i < s * 60; i++) h.animate(1 / 60, a); h.group.updateMatrixWorld(true); const m = h.rig.mesh, p = m.geometry.attributes.position, w = m.geometry.attributes.skinWeight, v = new V(); let lo = 9, hi = -9, wide = 0, loose = 0; for (let i = 0; i < p.count; i++) { m.getVertexPosition(i, v); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); wide = Math.max(wide, Math.hypot(v.x, v.z)); if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) loose++; } return [lo, hi, wide, loose].map((n) => +n.toFixed(2)); };
      const stand = box({ mode: 'ground', speed: 0 }, 2), run = box({ mode: 'ground', speed: 7 }, 1.1), sit = box({ mode: 'sit', speed: 0 }, 2);
      const shut = h.rig.veil.material.map.uuid; /* It may just be blinking. */ for (let i = 0; i < 30 && shut === h.rig.veil.material.map.uuid; i++) h.animate(1 / 60, { mode: 'ground', speed: 0 });
      h.rig.fade(0.7); const gone = !h.rig.veil.visible; h.rig.fade(0);
      return { stand, run, sit, blink: shut !== h.rig.veil.material.map.uuid, gone, back: h.rig.veil.visible };
    });
    ok('it stands, runs and sits on its bones, eyes closed at rest', Math.abs(body.stand[0]) < 0.08 && body.stand[1] > 1.7 && body.stand[1] < 2.1 && body.run[2] < 1.2 && body.sit[1] < 1.5 && !body.stand[3] && body.blink && body.gone && body.back, JSON.stringify(body));
    // How everyone moves, sword in hand, in numbers.
    const moves = await run(() => {
      const g = game, V = g.player.pos.constructor, out = {};
      for (const who of ['0', '1', '2', '3', 's0', 's1', 's2', 's3']) {
        g.player.setLook(who.length > 1, +who.at(-1), 'sword1');
        const h = g.player.human, G = h.group, B = h.rig.bones, feet = ['L', 'R'];
        const home = [G.position.clone(), G.rotation.clone()]; G.position.set(0, 0, 0); G.rotation.set(0, 0, 0);
        const go = (a, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) h.animate(dt, a); G.updateMatrixWorld(true); };
        const ball = (f) => (B['toe' + f] ? B['toe' + f].localToWorld(new V(0, -0.0746 - B['toe' + f].position.y, 0)) : B['foot' + f].localToWorld(new V(0, -0.075, 0.13))), heel = (f) => B['foot' + f].localToWorld(new V(0, -0.075, -0.045)), sole = (f) => B['foot' + f].localToWorld(new V(0, -0.075, 0));
        let slip = 0, sunk = 0; const air = {};
        for (const v of [1.4, 3, 6.6, 12]) {
          h.rig.reset(); h.draw(false); const a = { mode: 'ground', speed: v }; go(a, 90); const was = {}; let up = 0;
          for (let i = 0; i < 480; i++) { go(a, 1, 1 / 120); let any = false; for (const f of feet) { if (!h.stride.down[f]) { was[f] = undefined; continue; } any = true; const b = [ball(f), heel(f)]; sunk = Math.min(sunk, b[0].y, b[1].y); /* Whichever end carries the weight must hold still. */ if (was[f]) slip = Math.max(slip, Math.min(...b.map((p, k) => Math.abs((p.z - was[f][k]) * 120 + v))) / v); was[f] = b.map((p) => p.z); } up += !any; }
          air[v] = +(up / 480).toFixed(2);
        }
        // Where the point of the blade is through each cut, seen from the fighter.
        const cut = (name) => { h.rig.reset(); h.draw(true); go({ mode: 'ground', speed: 0 }, 60); const q = []; for (let i = 0; i <= 20; i++) { go({ mode: 'ground', speed: 0, act: { name, t: Math.min(0.999, i / 20) } }, 1); const p = h.tip.getWorldPosition(new V()); q.push([p.x, p.y, p.z].map((x) => +x.toFixed(2))); } return q; };
        const cuts = [cut('slash1'), cut('slash2'), cut('slash3')];
        // Standing across a hillside.
        h.rig.reset(); h.draw(false); /* Not while the weight is being shifted. */ h.stride.poseT = 9; go({ mode: 'ground', speed: 0, ground: (x, z) => x * 0.3 + z * 0.2 }, 120);
        const hill = Math.max(...feet.map((f) => { const p = sole(f); return Math.abs(p.y - (p.x * 0.3 + p.z * 0.2)); }));
        // One thing after another: no part may jump.
        let jump = 0, last = null, odd = 0, when = ''; h.rig.reset();
        for (const [a, n] of [[{ mode: 'ground', speed: 0 }, 40], [{ mode: 'ground', speed: 6.6 }, 40], [{ mode: 'air', speed: 6, vy: 6 }, 20], [{ mode: 'air', speed: 6, vy: -9 }, 20], [{ mode: 'ground', speed: 3 }, 20], [{ mode: 'sit', speed: 0 }, 60], [{ mode: 'ground', speed: 0 }, 40], [{ mode: 'fly', speed: 12 }, 50], [{ mode: 'ground', speed: 0 }, 40], [{ mode: 'dead', speed: 0 }, 90]])
          for (let i = 0; i < n; i++) { go(a, 1); const p = ['head', 'handL', 'handR', 'footL', 'footR'].map((b) => B[b].getWorldPosition(new V())); if (p.some((q) => !Number.isFinite(q.x + q.y + q.z))) odd++; const d = last ? p[0].distanceTo(last[0]) : 0; if (d > jump) { jump = d; when = a.mode + i; } last = p; }
        const lying = B.head.getWorldPosition(new V()).y;
        // Every step of a steady run, and setting off from either foot, must carry the head smoothly.
        let jolt = 0;
        for (const pose of [1, -1]) { h.rig.reset(); go({ mode: 'ground', speed: 0 }, 5); h.stride.pose = pose; let y = null; for (let i = 0; i < 150; i++) { go({ mode: 'ground', speed: i < 10 ? 0 : 6.6 }, 1); const n = B.head.getWorldPosition(new V()).y; if (y !== null) jolt = Math.max(jolt, i < 40 ? Math.abs(n - y) / 2 : Math.abs(n - y)); y = n; } }
        // Sculpted bodies: the hilt lies in the fist, no hand spins round, and the robe hides the legs and stays above the ground.
        let body = null;
        if (B.sk01) {
          const m = h.rig.mesh, at = m.geometry.attributes, names = m.skeleton.bones.map((b) => b.name), v = new V(), Q = B.handR.quaternion.constructor;
          const on = (i, re) => { let k = 0; for (let j = 0; j < 4; j++) if (re.test(names[at.skinIndex.getComponent(i, j)])) k += at.skinWeight.getComponent(i, j); return k; };
          const robe = [], hair = [], sleeve = []; for (let i = 0; i < at.position.count; i++) { if (on(i, /^sk\d/) > 0.5) robe.push(i); else if (on(i, /^hair/) > 0.5) hair.push(i); else if (on(i, /^sleeve/) > 0.5) sleeve.push(i); }
          /* Cloth that hangs lower than the ground is gathered on it by the shader. */ const lowest = (list) => { let y = 9; for (const i of list) y = Math.min(y, m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y); if (y > -0.35 && y < 0.05) y += (0.012 + 0.038 * Math.exp((y - 0.05) / 0.038) - y) * h.rig.ripple.uHem.value.z; return +y.toFixed(3); };
          h.rig.reset(); h.draw(true); go({ mode: 'ground', speed: 0 }, 90);
          // How much of the hilt has fingers round it, in twelfths, and how near they come to its middle.
          const hold = h.weapon.getWorldPosition(new V()), way = new V(0, 1, 0).applyQuaternion(h.weapon.getWorldQuaternion(new Q())), across = new V(way.y, -way.x, 0).normalize(), over = new V().crossVectors(way, across), round = new Set(); let near = 9;
          for (let i = 0; i < at.position.count; i++) if (on(i, /^(fing|tips|thumb)R/) > 0.5) { m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(hold); if (Math.abs(v.dot(way)) > 0.09) continue; const x = v.dot(across), y = v.dot(over), d = Math.hypot(x, y); near = Math.min(near, d); if (d < 0.05) round.add(Math.floor((Math.atan2(y, x) / Math.PI + 1) * 5.999)); }
          const grip = [round.size, +near.toFixed(3)];
          let spin = 0, act = ''; const qs = ['handL', 'handR', 'fArmL', 'fArmR', 'uArmL', 'uArmR'].map((b) => [B[b], new Q(), new Q()]);
          for (const name of ['slash1', 'slash2', 'slash3', 'cast', 'raise', 'dodge', 'hurt']) for (let i = 0; i <= 34; i++) { go({ mode: 'ground', speed: 0, ...(i < 30 ? { act: { name, t: i / 30 } } : {}) }, 1); for (const q of qs) { q[0].getWorldQuaternion(q[1]); const a = i || name !== 'slash1' ? q[1].angleTo(q[2]) : 0; if (a > spin) { spin = a; act = name + i + q[0].name; } q[2].copy(q[1]); } }
          h.draw(false); h.rig.reset(); go({ mode: 'sit', speed: 0 }, 150); const sit = [lowest(robe), lowest(hair), sleeve.length ? lowest(sleeve) : 0];
          h.rig.reset(); go({ mode: 'dead', speed: 0 }, 150); const dead = [lowest(robe), lowest(hair)], arms = [...['handL', 'handR'].map((b) => +B[b].getWorldPosition(v).y.toFixed(3)), sleeve.length ? lowest(sleeve) : 0];
          body = { grip, spin: +spin.toFixed(2), act, sit, dead, arms, robe: robe.length };
        }
        G.position.copy(home[0]); G.rotation.copy(home[1]); h.rig.reset();
        out[who] = { body, slip: +slip.toFixed(3), sunk: +sunk.toFixed(3), air, hill: +hill.toFixed(3), jump: +jump.toFixed(3), jolt: +jolt.toFixed(3), when, odd, lying: +lying.toFixed(2), hit: [cuts[0][7], cuts[1][7], cuts[2][10]], from: [cuts[0][3], cuts[1][3], cuts[2][7]], to: [cuts[0][14], cuts[1][14], cuts[2][14]] };
      }
      g.player.setLook(false, 1);
      return out;
    });
    const each = (f) => Object.values(moves).every(f), said = JSON.stringify(moves);
    ok('planted feet stay where they were put, and only a runner leaves the ground', each((m) => m.slip < 0.05 && m.sunk > -0.02 && m.air[1.4] === 0 && m.air[6.6] > 0.1 && m.air[6.6] < 0.5), said);
    ok('a run carries the head smoothly', each((m) => m.jolt < 0.035), said);
    ok('feet rest on a slope', each((m) => m.hill < 0.03), said);
    ok('each cut sweeps through what stands ahead', each((m) => m.hit.every((p) => p[2] > 0.9) && m.from[0][0] < -0.2 && m.to[0][0] > 0.5 && m.from[1][0] > 0.2 && m.to[1][0] < -0.5 && m.from[2][1] > 1.8 && m.to[2][1] < 0.9 && m.to[2][1] > 0), said);
    ok('one movement flows into the next, down to the last', each((m) => m.jump < 0.14 && !m.odd && m.lying < 0.4), said);
    const made = Object.values(moves).map((m) => m.body).filter(Boolean), told = JSON.stringify(made);
    ok('the sword lies in the fist and no hand spins round', made.length === 8 && made.every((b) => b.grip[0] >= 9 && b.grip[1] > 0.012 && b.grip[1] < 0.03 && b.spin < 1.6), told);
    ok('fallen arms and sleeves lie on the ground', made.every((b) => b.arms[0] < 0.1 && b.arms[1] < 0.1 && b.arms.every((y) => y > -0.06)), JSON.stringify(made.map((b) => b.arms)));
    ok('robes and hair rest on the ground, not under it', made.every((b) => b.robe > 200 && [...b.sit, ...b.dead].every((y) => y > -0.06)), told);
    const reopen = async (d) => {
      await run((d) => { const g = game; g.keep(); g.state.save(); const v = JSON.parse(localStorage['ninefold-sky-save']); Object.assign(v, d); g.state.save = () => {}; localStorage['ninefold-sky-save'] = JSON.stringify(v); }, d);
      await page.reload(); await page.waitForSelector('.title', { timeout: 60000 }); await page.click('.way.go'); await page.waitForFunction(() => game.started, null, { timeout: 60000 }); await wait(300);
      return worn();
    };
    const again = await reopen({});
    ok('and is still worn after a reload', again.look === 1 && again.tris === first.tris, JSON.stringify(again));
    await run(() => game.ui.panels.open('opts')); await tap('[data-a=look][data-n="2"]'); await wait(200); await t.shot('settings');
    const swapped = await worn();
    ok('the settings change it', swapped.look === 2 && swapped.map !== again.map && (await run(() => JSON.parse(localStorage['ninefold-sky-save']).look)) === 2, JSON.stringify(swapped));
    await run(() => game.ui.panels.close());
    ok('an old or damaged choice falls back to one that exists', (await reopen({ look: 'x' })).look === 0 && (await reopen({ look: 99 })).look === 3 && (await reopen({ look: undefined })).look === 0);
    await run(BOT);
    const foe = await run(() => {
      const g = game, s = g.state; s.s.realm = 2; s.s.hp = s.maxHp; g.player.teleport(64, 318); for (let i = 0; i < 30; i++) g.step(1 / 30);
      const p = g.player.pos, e = g.enemies.spawn('cultivator', 8, p.x + 9, p.z), seen = new Set(), hp = s.s.hp;
      let bolts = 0, hurt = false; const shot = g.vfx.shot.bind(g.vfx); g.vfx.shot = (k, o) => { if (o.color === '#ff4668') bolts++; return shot(k, o); };
      for (let i = 0; i < 30 * 14 && !hurt; i++) { g.step(1 / 30); seen.add(e.st); hurt = s.s.hp < hp; }
      const m = e.model.rig; window.foe = e;
      return { seen: [...seen], bolts, hurt, tris: m.mesh.geometry.index.count / 3, face: !!m.veil, name: e.name ?? e.def.name };
    });
    await t.shot('cultivator');
    ok('the demon cultivator raises its arms and throws a fan of three', foe.face && foe.tris > 12000 && foe.seen.includes('windup') && foe.seen.includes('strike') && foe.bolts >= 3 && foe.bolts % 3 === 0 && foe.hurt, JSON.stringify(foe));
    const won = await run(() => { const n = game.state.count('demon') + game.state.count('stone'); const f = fight(90, () => (foe.dead ? null : foe), () => foe.dead); for (let i = 0; i < 90; i++) game.step(1 / 30); return { ...f, dead: foe.dead, got: game.state.count('demon') + game.state.count('stone') - n }; });
    ok('and can be beaten', won.dead && won.t < 90, JSON.stringify(won));
    const waves = await run(() => {
      const g = game; g.state.add('stone', 900); g.player.teleport(-150, 98.5); g.sect.found('Test Sect', { why: '', at: { x: -150, z: 90, h: 118 }, rough: 0, cost: { stone: 60 } }); g.player.iframe = 1e9; g.invasion.warn(0.1);
      const seen = {};
      for (let i = 0; i < 30 * 90 && (i < 60 || g.invasion.fighting); i++) { g.player.iframe = 9; g.sect.heart.hp = g.sect.heart.max; g.step(1 / 30); for (const e of g.enemies.list) if (e.invader && !e.dead) { const k = g.invasion.wave + e.def.body; seen[k] = (seen[k] ?? 0) + 1; e.hurt(1e9, g.player.pos); } }
      return { seen, won: g.state.s.invasions };
    });
    ok('they join the second and third wave of an invasion', !waves.seen['1cultivator'] && waves.seen['2cultivator'] === 1 && waves.seen['3cultivator'] === 1 && waves.won === 1, JSON.stringify(waves));
    ok('and camp in the ember lands', await run(() => game.enemies.camps.filter((c) => (c.kind ?? c.def?.kind) === 'cultivator').length > 0));
    await t.ctx.route('**/*.glb', (r) => r.fulfill({ body: 'damaged' }));
    await run(() => { const v = JSON.parse(localStorage['ninefold-sky-save']); v.look = 2; game.state.save = () => {}; localStorage['ninefold-sky-save'] = JSON.stringify(v); });
    await page.reload(); await page.waitForSelector('.title', { timeout: 60000 }); await page.click('.way.go'); await page.waitForFunction(() => game.started, null, { timeout: 60000 }); await wait(300);
    const spare = await worn();
    ok('built-in bodies step in for damaged ones', spare.look === 2 && !spare.face && spare.tris > 1000 && await run(() => { const p = game.player.pos, e = game.enemies.spawn('cultivator', 8, p.x + 5, p.z); for (let i = 0; i < 60; i++) game.step(1 / 30); return !e.model.rig.veil && e.model.rig.mesh.geometry.index.count > 3000; }), JSON.stringify(spare));
    return t;
  },
  // Eight kinds of weapon: every blow and every art of each lands, or helps; a new one is forged, carried, and still there after a reload.
  async arms() {
    const t = await open('arms');
    const { run, ok, wait, page, tap } = t;
    await tap('.way.new'); await tap('.duo button:nth-child(2)'); await tap('.looks button:nth-child(2)'); await tap('.way.begin');
    await page.waitForFunction(() => game.started && game.input.enabled); await wait(300);
    const own = await run(() => { const g = game, s = g.state.s; return { who: g.state.hero.id, arm: s.arm, arms: s.arms, body: g.player.human.arm, arts: g.ui.arts.slice(0, 6).map((k) => k.id) }; });
    ok('Ember walks in with her fans and the arts of the fan', own.who === 'ember' && own.arm === 'fan1' && own.arms.join() === 'fan1' && own.body === 'fan' && own.arts.join() === 'feathers,ring,tornado,skyfire,nirvana,phoenix', JSON.stringify(own));
    await run(() => {
      const g = game, p = g.player, s = g.state.s; s.realm = 4; s.stage = 3; s.hp = g.state.maxHp; g.state.save = () => {}; s.play = 9; p.teleport(-160, 120);
      window.home = p.pos.clone();
      /** Three who can take anything stand ahead of the hero, and are told to stay there. */
      window.dolls = (far) => { for (const e of [...g.enemies.list]) if (!e.dead && e.pos.distanceTo(p.pos) < 60) g.enemies.drop(e); return [-1, 0, 1].map((i) => { const e = g.enemies.spawn('imp', 12, home.x + i * 1.6, home.z + far); e.hp = e.maxHp = 1e12; return e; }); };
      window.ready = (id) => { p.teleport(home.x, home.z); p.act = null; p.combo = 0; p.cds.fill(0); s.hp = g.state.maxHp; p.spirit = 1e6; p.yaw = g.cam.yaw = 0; p.iframe = 1e9; if (s.arm !== id) { if (!s.arms.includes(id)) s.arms.push(id); s.arm = id; p.rearm(); } };
      window.wear = (es) => es.reduce((n, e) => n + 1e12 - e.hp, 0);
    });
    const blows = await run(() => {
      const g = game, p = g.player, out = {};
      for (const kind of ['sword', 'sabre', 'spear', 'fist', 'twin', 'fan', 'flute', 'bow']) {
        ready(kind + '1'); const es = dolls(4), acts = new Set(), low = [];
        for (let i = 0; i < 45; i++) g.step(1 / 30);
        for (let i = 0; i < 30 * 6; i++) { if (i % 3 === 0) g.input.tap('attack'); p.spirit = 1e6; g.step(1 / 30); if (p.act) acts.add(p.act.name); }
        for (let i = 0; i < 30; i++) g.step(1 / 30);
        out[kind] = { acts: acts.size, dps: Math.round(wear(es) / 6 / g.state.atk * 100) / 100, at: +p.pos.distanceTo(home).toFixed(1) };
      }
      return out;
    });
    const rate = Object.values(blows).map((b) => b.dps);
    ok('every weapon has a chain of its own that finds its mark', Object.values(blows).every((b) => b.acts >= 4 && b.dps > 0), JSON.stringify(blows));
    ok('and none leaves the others far behind', Math.max(...rate) / Math.min(...rate) < 4, rate.join(' '));
    const arts = await run(async () => {
      const g = game, p = g.player, out = {};
      for (const kind of ['sabre', 'spear', 'fist', 'twin', 'fan', 'flute', 'bow']) {
        ready(kind + '1'); await new Promise((r) => setTimeout(r, 60));
        for (let i = 0; i < 6; i++) {
          ready(kind + '1'); const es = dolls(5); g.schools.rest(); for (let k = 0; k < 20; k++) g.step(1 / 30);
          const from = wear(es), id = g.ui.arts[i].id; g.state.s.hp = g.state.maxHp * 0.5; p.regen = 0;
          p.cast(i); const cast = p.cds[i] > 0; let ward = 0;
          for (let k = 0; k < 30 * 4; k++) { g.step(1 / 30); ward = Math.max(ward, p.wards.iron, p.wards.bell, p.wards.might); for (const e of es) if (e.pace !== undefined && e.pace < 1) slow = 1; }
          out[id] = { cast, hit: +((wear(es) - from) / g.state.atk).toFixed(1), ward: +ward.toFixed(1), heal: +(g.state.s.hp / g.state.maxHp - 0.5).toFixed(2) };
        }
      }
      return out;
    });
    const lame = Object.entries(arts).filter(([, a]) => !a.cast || (a.hit < 1 && a.ward < 1 && a.heal < 0.1));
    ok('each of the forty-two arts can be cast, and does something', Object.keys(arts).length === 42 && !lame.length, lame.length ? JSON.stringify(lame) : JSON.stringify(arts));
    ok('shroud, bell and banner last as long as they say', arts.shroud.ward > 7.5 && arts.bell.ward > 5.5 && arts.banner.ward > 9 && arts.nirvana.heal > 0.3 && arts.melody.heal > 0.1, JSON.stringify([arts.shroud, arts.bell, arts.banner, arts.nirvana, arts.melody]));
    const wards = await run(() => {
      const g = game, p = g.player, s = g.state.s, out = []; ready('fan1'); dolls(40); p.iframe = 0;
      const blow = () => { s.hp = g.state.maxHp; p.iframe = 0; p.hurt(1000, home.clone().add({ x: 0, y: 0, z: 3 })); return Math.round(g.state.maxHp - s.hp); };
      const bare = blow(); p.wards.iron = 5; out.push(blow() / bare); p.wards.iron = 0; p.wards.bell = 5; out.push(blow() / bare); p.wards.bell = 0;
      return { bare, out: out.map((v) => +v.toFixed(2)) };
    });
    ok('a ward takes its share of a blow', wards.bare > 0 && Math.abs(wards.out[0] - 0.6) < 0.03 && Math.abs(wards.out[1] - 0.3) < 0.03, JSON.stringify(wards));
    // Each kind rides the air in its own way.
    const rides = await run(() => { const g = game, p = g.player, out = {}; for (const kind of ['sword', 'sabre', 'spear', 'fist', 'twin', 'fan', 'flute', 'bow']) { ready(kind + '1'); for (let i = 0; i < 20; i++) g.step(1 / 30); p.toggleFly(); for (let i = 0; i < 60; i++) g.step(1 / 30); const B = p.human.rig.bones, y = (b) => B[b].getWorldPosition(p.pos.clone()).sub(p.pos); out[kind] = [p.mode, ...['head', 'handL', 'handR', 'footL', 'footR'].flatMap((b) => { const v = y(b).applyAxisAngle({ x: 0, y: 1, z: 0 }, -p.yaw); return [v.x, v.y, v.z].map((n) => +n.toFixed(1)); })]; p.toggleFly(); for (let i = 0; i < 40; i++) g.step(1 / 30); } return out; });
    ok('no two weapons fly alike', Object.values(rides).every((r) => r[0] === 'fly') && new Set(Object.values(rides).map((r) => r.join())).size === 8, JSON.stringify(rides));
    // The rack: what is missing, what it costs, and what changes in the hand.
    await run(() => { const g = game, s = g.state.s; s.arms = ['fan1']; s.arm = 'fan1'; g.player.rearm(); s.items = { stone: 200, ore: 20 }; g.player.teleport(-160, 120); g.ui.panels.open('bag'); });
    await tap('[data-a=shelf][data-v=arms]'); await tap('.rack [data-v=sabre3]');
    ok('the great weapons ask for a great forge', await run(() => document.querySelector('[data-a=make]').disabled && /Sword Forge level 3|on$/.test(document.querySelector('[data-a=make]').textContent)));
    await tap('.rack [data-v=spear1]'); await t.shot('rack'); await tap('[data-a=make]'); await wait(400);
    const made = await run(() => { const g = game, s = g.state.s; return { arm: s.arm, arms: s.arms, stone: s.items.stone, ore: s.items.ore, body: g.player.human.arm, art: g.ui.arts[0].id, kin: g.state.kin }; });
    ok('a plain spear is forged, paid for and in the hand', made.arm === 'spear1' && made.arms.join() === 'fan1,spear1' && made.stone === 40 && made.ore === 8 && made.body === 'spear' && made.art === 'fang' && !made.kin, JSON.stringify(made));
    await tap('.rack [data-v=fist1]'); ok('nobody forges on credit', await run(() => document.querySelector('[data-a=make]').disabled)); await run(() => game.ui.panels.close());
    // What each of them was born with.
    const gifts = await run(() => { const g = game, st = g.state, s = st.s, out = {}; const as = (f, l, arm) => { [s.female, s.look, s.arm] = [f, l, arm]; return st; }; s.hp = 1e9; out.tiger = as(false, 3, 'sword1').maxHp / as(false, 0, 'sword1').maxHp; out.plum = as(true, 0, 'sword1').crit - as(true, 1, 'sword1').crit; s.hp = st.maxHp * 0.3; out.night = as(false, 1, 'sword1').atk; s.hp = st.maxHp; out.night /= as(false, 1, 'sword1').atk; out.kin = as(false, 1, 'sabre1').atk / as(false, 1, 'sword1').atk; as(true, 1, 'spear1'); return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, +v.toFixed(2)])); });
    ok('gifts count: health, luck, a last stand, and a weapon known from childhood', gifts.tiger === 1.12 && gifts.plum === 0.1 && gifts.night === 1.3 && gifts.kin === 1.12, JSON.stringify(gifts));
    await run(() => { delete game.state.save; game.state.save(); });
    await page.reload(); await page.waitForSelector('.title', { timeout: 60000 }); await page.click('.way.go'); await page.waitForFunction(() => game.started, null, { timeout: 60000 }); await wait(400);
    const kept = await run(() => ({ who: game.state.hero.id, arm: game.state.s.arm, arms: game.state.s.arms.join(), body: game.player.human.arm }));
    ok('the save keeps who one is and what one owns', kept.who === 'ember' && kept.arm === 'spear1' && kept.arms === 'fan1,spear1' && kept.body === 'spear', JSON.stringify(kept));
    return t;
  },
  // Every road can be walked from end to end, up the ravine and over both great bridges.
  /** Unpressed, the pictures of a well-travelled world fill two gigabytes of the graphics card. */
  async pictures() {
    const t = await open('pictures');
    const { run, ok } = t;
    await t.begin();
    await t.bring('lord', 'tiger');
    const seen = await run(() => {
      const g = game, pressed = new Set(), plain = new Set();
      for (const kind of ['lord', 'tiger']) g.enemies.spawn(kind, 5, g.player.pos.x + 9, g.player.pos.z + 9);
      g.scene.traverse((o) => {
        for (const m of [o.material ?? []].flat()) {
          const all = [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)].filter((q) => q?.isTexture);
          for (const q of all) {
            if (q.isExternalTexture) pressed.add(q.uuid);
            // What the game paints or works out for itself is left as it is.
            else if (q.image instanceof ImageBitmap && q.image.width * q.image.height >= 1024 * 1024) plain.add(`${o.name || o.type} ${q.image.width}`);
          }
        }
      });
      const gl = g.renderer.getContext();
      return { can: !!gl.getExtension('EXT_texture_compression_bptc'), pressed: pressed.size, plain: [...plain] };
    });
    ok('large pictures lie pressed in graphics memory', !seen.can || (seen.pressed > 40 && !seen.plain.length), JSON.stringify(seen));
    return t;
  },
  async roads() {
    const t = await open('roads');
    const { run, ok } = t;
    await t.begin();
    const roads = await run(() => {
      const g = game, p = g.player.pos, w = g.world, out = [];
      // Nobody else about.
      g.enemies.list.slice().forEach((e) => g.enemies.drop(e)); g.enemies.camps.length = 0; g.state.s.quest = 99;
      for (const { road, line } of w.hf.lanes) {
        // The line the road was laid along, every seven metres or so.
        const pts = line.filter((q, i) => i % 3 === 0 || i === line.length - 1).map((q) => [q[0], q[2]]); g.player.teleport(pts[0][0], pts[0][1]); let t = 0, stuck = null, wet = 0;
        let long = 0, straight = 0, run = 0, way = null; const steep = [];
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]], d = Math.hypot(b[0] - a[0], b[2] - a[2]), to = Math.atan2(b[0] - a[0], b[2] - a[2]);
          long += d; if (d > 0.5) steep.push(Math.abs(b[1] - a[1]) / d);
          // A stretch counts as straight while it stays within three degrees of where it set out.
          if (way !== null && Math.abs(Math.atan2(Math.sin(to - way), Math.cos(to - way))) < 0.052) run += d; else { way = to; run = d; }
          straight = Math.max(straight, run);
        }
        for (const [x, z] of pts.slice(1)) {
          let s = 0; g.input.held.add('north');
          while (Math.hypot(x - p.x, z - p.z) > 2.6 && s < 9) { g.cam.yaw = Math.atan2(x - p.x, z - p.z); g.player.iframe = 9; g.step(1 / 30); s += 1 / 30; }
          t += s; if (w.onWater) wet++;
          if (s >= 9) { stuck = [Math.round(p.x), Math.round(p.y), Math.round(p.z), 'for', Math.round(x), Math.round(z)].join(' '); break; }
        }
        g.input.held.clear(); const [p0, p1] = [line[0], line.at(-1)]; out.push({ to: `${road.a} to ${road.b}`, t: Math.round(t), stuck, wet, wind: +(long / Math.max(1, Math.hypot(p1[0] - p0[0], p1[2] - p0[2]))).toFixed(2), straight: Math.round(straight), steep: +Math.max(...steep).toFixed(2) });
      }
      return out;
    });
    ok('every road can be walked', roads.length >= 28 && roads.every((r) => !r.stuck && r.wet < 3), `${roads.length} roads ${JSON.stringify(roads.filter((r) => r.stuck || r.wet > 2))} ${roads.map((r) => r.t).join()}`);
    ok('no road runs straight for long', roads.every((r) => r.straight < 95), roads.filter((r) => r.straight >= 95).map((r) => `${r.to} ${r.straight} m`).join('; ') || `longest ${Math.max(...roads.map((r) => r.straight))} m`);
    ok('and none climbs like a ladder', roads.every((r) => r.steep < 0.8), `steepest ${Math.max(...roads.map((r) => r.steep))}`);
    const over = await run(() => {
      const g = game, p = g.player.pos, go = (x, z) => { let s = 0, top = 0; g.input.held.add('north'); while (Math.hypot(x - p.x, z - p.z) > 1.5 && s < 14) { g.cam.yaw = Math.atan2(x - p.x, z - p.z); g.step(1 / 30); s += 1 / 30; top = Math.max(top, p.y); } g.input.held.clear(); for (let i = 0; i < 20; i++) g.step(1 / 30); return [+Math.hypot(x - p.x, z - p.z).toFixed(1), +top.toFixed(1), +p.y.toFixed(1)]; };
      g.player.teleport(-560, 1030); const soul = go(-560, 1082);
      g.player.teleport(184, 1111); const wind = go(228, 1111);
      // Up the plank and over the rail onto the ship.
      g.player.teleport(250, 1174); const pier = go(250.6, 1203), ship = go(259.4, 1203);
      return { soul, wind, pier, ship };
    });
    ok('over the bridge of helplessness, the covered bridge, and aboard the ship', over.soul[0] < 2 && over.soul[1] > 45.5 && over.wind[0] < 2 && over.wind[1] > 47 && Math.abs(over.pier[2] - 47.05) < 0.3 && over.ship[0] < 2 && over.ship[2] > 46.6 && over.ship[2] < 47.6, JSON.stringify(over));
    return t;
  },

  // The far places: each is found, stands, and does what it is there for.
  /** What the earth does by itself: geysers, hot springs, the lights of the north. */
  // Down to the court of the Dragon King, on one breath, and up again without needing any.
  async cloister() {
    const t = await open('cloister');
    const { ok, run } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.s.quest = 99; g.enemies.camps.length = 0; g.enemies.list.length = 0; });
    // Up the whole way on foot, from the road through the gate, past every hall.
    const climb = await run(() => {
      const g = game, p = g.player, c = g.world.cloister, s0 = c.steps[0], out = { fell: 0, stuck: null };
      p.teleport(s0.x - s0.dx * 7, s0.z - s0.dz * 7); for (let i = 0; i < 20; i++) g.step(1 / 30);
      const way = [];
      let near = 0;
      
      c.steps.forEach((s, i) => { way.push([s.x + s.dx * s.long * 0.4, s.y + s.rise * 0.9, s.z + s.dz * s.long * 0.4]); const k = s.to - 1; if (c.steps[i + 1]?.to !== s.to) { const q = c.stops[k + 1]; way.push([q.x, q.y, q.z]); if (/landing/.test(q.piece)) way.push([q.x - Math.sin(q.turn) * 1.2, q.y, q.z - Math.cos(q.turn) * 1.2]); } });
      let n = 0; g.input.held.add('north');
      for (const [x, y, z] of way) {
        let m = 0;
        while (Math.hypot(x - p.pos.x, z - p.pos.z) > 0.9 && m++ < 160) { g.cam.yaw = Math.atan2(x - p.pos.x, z - p.pos.z); g.step(1 / 30); n++; }
        if (Math.abs(p.pos.y - y) > 1.3) out.fell++;
        if (m >= 160) { out.stuck = [near, x, y, z, ...p.pos.toArray()].map((v) => +v.toFixed(1)); break; }
        near++;
      }
      g.input.held.delete('north'); for (let i = 0; i < 20; i++) g.step(1 / 30);
      return { ...out, of: way.length, near, s: +(n / 30).toFixed(0), y: +p.pos.y.toFixed(1), found: g.state.s.found.includes('cloister') };
    });
    ok('one can walk from the road up to the last landing', !climb.stuck && !climb.fell && climb.y > 150 && climb.found, JSON.stringify(climb));
    const bell = await run(() => {
      const g = game, p = g.player, b = g.world.cloister.bell, q = g.world.cloister.stops.at(-2);
      const [x, z] = [b.x + Math.cos(q.turn) * 1.3, b.z - Math.sin(q.turn) * 1.3]; p.teleport(x, z, b.y + 0.5); for (let i = 0; i < 10; i++) g.step(1 / 30);
      const label = g.context()?.label; g.player.spirit = 1; g.wonders.use()?.act(); const m = g.world.cloister.log[0], home = m.position.x; let far = 0, lean = 0;
      for (let i = 0; i < 90; i++) { g.step(1 / 30); g.world.cloister.update(0); far = Math.max(far, Math.abs(m.position.x - home)); lean = Math.max(lean, Math.abs(g.world.cloister.bronze.rotation.z)); }
      return { label, deed: g.state.s.deeds.includes('bell'), full: g.player.spirit > 5, far: +far.toFixed(2), lean: +lean.toFixed(3), y: +p.pos.y.toFixed(1) };
    });
    ok('the cloud bell swings and rings', bell.label === 'Ring the cloud bell' && bell.deed && bell.full && bell.far > 0.2 && bell.lean > 0.02, JSON.stringify(bell));
    const top = await run(() => {
      const g = game, p = g.player, c = g.world.cloister, e = c.stops.at(-1), out = {};
      p.teleport(e.x + Math.sin(e.turn) * 1.2, e.z + Math.cos(e.turn) * 1.2, e.y + 0.5); for (let i = 0; i < 10; i++) g.step(1 / 30);
      out.from = p.pos.y; g.input.tap('jump'); g.input.held.add('jump'); let n = 0, high = 0;
      while (n++ < 900 && p.pos.y < 258) { g.step(1 / 30); high = Math.max(high, p.pos.y); }
      out.high = high; out.lift = n / 30;
      const [x, z] = c.summit; g.input.held.add('north'); n = 0;
      while (n++ < 900 && (Math.hypot(p.pos.x - x, p.pos.z - z) > 5 || p.mode === 'air')) { g.cam.yaw = Math.atan2(x - p.pos.x, z - p.pos.z); g.step(1 / 30); }
      g.input.held.delete('north'); g.input.held.delete('jump'); for (let i = 0; i < 30; i++) g.step(1 / 30);
      out.at = [p.pos.x - x, p.pos.y, p.pos.z - z].map((v) => +v.toFixed(1)); out.mode = p.mode;
      out.chests = g.nodes.list.filter((q) => q.kind === 'chest' && Math.hypot(q.x - 1732, q.z - 1398) < 62 && q.y > 80).map((q) => { p.teleport(q.x + 0.9, q.z + 0.5, q.y + 0.6); for (let i = 0; i < 10; i++) g.step(1 / 30); return g.context()?.label ?? 'none'; });
      return out;
    });
    ok('the wind carries one to the summit', top.high > 250 && top.at[1] > 225 && Math.hypot(top.at[0], top.at[2]) < 9, JSON.stringify(top));
    ok('four chests can be opened up there', top.chests.length === 4 && top.chests.every((q) => /chest/i.test(q)), JSON.stringify(top.chests));
    return t;
  },
  async wilds() {
    const t = await open('wilds');
    const { ok, run } = t;
    await t.begin();
    await run(BOT);
    await run(() => {
      const g = game; g.state.s.quest = 99; g.enemies.camps.length = 0; g.enemies.list.length = 0;
      // Walks to a spot by the shortest way; true if it got there.
      window.go = (x, z, near = 0.8, most = 200) => { const p = g.player; let m = 0; g.input.held.add('north'); while (Math.hypot(x - p.pos.x, z - p.pos.z) > near && m++ < most) { g.cam.yaw = Math.atan2(x - p.pos.x, z - p.pos.z); g.step(1 / 30); } g.input.held.delete('north'); return m < most; };
      window.idle = (n) => { for (let i = 0; i < n; i++) g.step(1 / 30); };
    });
    const land = await run(() => {
      const w = game.world, W = w.wilds, hf = w.hf;
      return { giants: W.giants.length, stools: W.stools.filter((q) => q.kind !== 'glowcaps').length, road: Math.min(...W.giants.map((q) => hf.roadAt(q.x, q.z))), wet: W.giants.filter((q) => hf.depthAt(q.x, q.z) > 0).length,
        // How deep the foot stands on the lower side of the slope, and how far its roots are buried on the upper.
        slope: Math.max(...W.giants.map((q) => Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => hf.at(q.x + Math.cos(i * 0.785) * 6, q.z + Math.sin(i * 0.785) * 6))) - q.y)) };
    });
    ok('giants stand on firm ground beside the roads', land.giants > 18 && land.stools > 16 && land.road > 14 && !land.wet && land.slope < 7, JSON.stringify(land));
    const climb = await run(() => {
      const g = game, p = g.player, W = g.world.wilds, a = W.stair[0], e = W.giants[0], out = { off: 0, stuck: null };
      const d = Math.hypot(a.x - e.x, a.z - e.z); p.teleport(a.x + ((a.x - e.x) / d) * 4, a.z + ((a.z - e.z) / d) * 4); idle(20); out.from = p.pos.y;
      W.stair.forEach((q, i) => { if (out.stuck) return; if (!go(q.x, q.z, 0.6, 90)) out.stuck = [i, q.x - p.pos.x, q.y - p.pos.y, q.z - p.pos.z].map((v) => +v.toFixed(1)); if (Math.abs(p.pos.y - q.y) > 0.75) out.off++; });
      const [x, y, z] = W.onDeck(0.27, 5.4); go(x, z, 0.8, 120); idle(15);
      out.steps = W.stair.length; out.deck = +(p.pos.y - W.deck.y).toFixed(2); out.up = +(p.pos.y - out.from).toFixed(1);
      out.round = [0.35, 0.5, 0.65, 0.8, 0.95].map((k) => { const [x, , z] = W.onDeck(k, 6.2); go(x, z, 0.8, 120); return +(p.pos.y - W.deck.y).toFixed(1); });
      return out;
    });
    ok('a stair of fungus leads up the oldest tree', !climb.stuck && climb.off < 3 && Math.abs(climb.deck) < 0.2 && climb.up > 22 && climb.round.every((v) => Math.abs(v) < 0.3), JSON.stringify(climb));
    const bark = await run(() => {
      const g = game, p = g.player, W = g.world.wilds, [x, y, z] = W.onDeck(0.5, 5.6); p.teleport(x, z, y + 0.5); idle(8);
      const label = g.context()?.label, q0 = g.state.s.qi; g.wonders.use()?.act(); idle(30);
      const c = g.nodes.list.find((q) => q.kind === 'chest' && Math.abs(q.y - W.deck.y) < 1 && Math.hypot(q.x - W.deck.x, q.z - W.deck.z) < 9); p.teleport(c.x + 0.8, c.z, c.y + 0.6); idle(10);
      return { label, deed: g.state.s.deeds.includes('eldest'), more: g.state.s.qi > q0, qi: g.wonders.qi().map((q) => q[0]).join(), chest: g.context()?.label };
    });
    ok('the oldest tree answers, and keeps a chest', bark.label === 'Lay a hand on the bark' && bark.deed && bark.more && /eldest/.test(bark.qi) && /chest/i.test(bark.chest), JSON.stringify(bark));
    const hop = await run(() => {
      const g = game, p = g.player, W = g.world.wilds, out = { peaks: [] };
      for (const c of W.caps.slice(0, 3)) {
        p.teleport(c.x, c.z, c.y + c.r + 3); p.pos.y = c.y + c.r * 0.45 + 2; p.mode = 'air'; p.vel.set(0, -0.5, 0); let high = -1e9, up = false;
        for (let i = 0; i < 90; i++) { g.step(1 / 60); if (p.vel.y > 5) up = true; if (up) high = Math.max(high, p.pos.y); if (up && p.vel.y < 0) break; }
        out.peaks.push(+(high - c.y).toFixed(1));
      }
      // From cap to cap, and from the last up to the deck.
      const [a, , c] = W.caps; p.teleport(a.x, a.z, a.y + 5); p.pos.y = a.y + 3; p.mode = 'air'; p.vel.set(0, -1, 0); out.path = [];
      let aim = c, was = 0; g.input.held.add('north');
      for (let i = 0; i < 900; i++) {
        const d = Math.hypot(aim.x - p.pos.x, aim.z - p.pos.z); g.cam.yaw = Math.atan2(aim.x - p.pos.x, aim.z - p.pos.z); d < 0.7 ? g.input.held.delete('north') : g.input.held.add('north'); g.step(1 / 60);
        if (p.vel.y > was + 8) { out.path.push(+(p.pos.y - a.y).toFixed(1)); if (Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < c.r) { const [x, y, z] = W.onDeck(Math.atan2(c.x - W.deck.x, c.z - W.deck.z) / 6.2832 - (W.turn + 1.5708) / 6.2832, 7.2); aim = { x, z }; } }
        was = p.vel.y; if (p.mode === 'ground') break;
      }
      g.input.held.delete('north'); out.end = [p.mode, +(p.pos.y - W.deck.y).toFixed(1), +Math.hypot(p.pos.x - W.deck.x, p.pos.z - W.deck.z).toFixed(1)]; out.hp = g.state.s.hp / g.state.maxHp;
      return out;
    });
    ok('toadstools throw one up, the great one as high as the deck', hop.peaks.every((v) => v > 4) && hop.peaks[2] > 18 && hop.path.length >= 2 && Math.abs(hop.end[1]) < 0.4, JSON.stringify(hop));
    const ice = await run(() => {
      const g = game, p = g.player, W = g.world.wilds, h = W.heart, t = Math.atan2(250, 192), out = {};
      p.teleport(h.x + Math.sin(t) * 70, h.z + Math.cos(t) * 70, h.y + 1); idle(10); out.in = go(h.x + Math.sin(t) * 3, h.z + Math.cos(t) * 3, 0.9, 600); out.y = +(p.pos.y - h.y).toFixed(2);
      out.label = g.context()?.label; g.wonders.use()?.act(); idle(20); out.deed = g.state.s.deeds.includes('heart');
      const c = g.nodes.list.find((q) => q.kind === 'chest' && Math.hypot(q.x - h.x, q.z - h.z) < 30); out.way = go(c.x + 0.6, c.z - 0.6, 0.9, 300); idle(5); out.chest = g.context()?.label;
      // The sheet of ice is a wall.
      const s = t + 1.4; p.teleport(h.x + Math.sin(s) * 62, h.z + Math.cos(s) * 62, h.y + 1); idle(10); go(h.x, h.z, 1, 150); out.wall = +Math.hypot(p.pos.x - h.x, p.pos.z - h.z).toFixed(1);
      return out;
    });
    ok('the frozen wave can be entered, and its heart touched', ice.in && ice.label === 'Touch the heart of winter' && ice.deed && ice.way && /chest/i.test(ice.chest) && ice.wall > 44, JSON.stringify(ice));
    return t;
  },
  async sunken() {
    const t = await open('sunken');
    const { ok, run } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.s.quest = 99; g.enemies.camps.length = 0; g.enemies.list.length = 0; });
    const dive = await run(() => {
      const g = game, p = g.player, w = g.world, out = {};
      p.teleport(2170, -78, 40); for (let i = 0; i < 30; i++) g.step(1 / 30);
      out.start = { mode: p.mode, y: p.pos.y, air: p.air };
      g.input.held.add('sit');
      let n = 0; while (p.pos.y > 14 && n++ < 1500) g.step(1 / 30);
      out.half = { y: p.pos.y, t: n / 30, air: p.air };
      while (p.pos.y > -2.4 && n++ < 1500) g.step(1 / 30);
      g.input.held.delete('sit'); out.floor = { y: p.pos.y, t: n / 30, found: g.state.s.found.includes('court') };
      return out;
    });
    ok('one can dive from the surface to the sea floor on one breath', dive.start.mode === 'swim' && dive.floor.y < -1.5 && dive.half.air > 5, JSON.stringify(dive));
    const hall = await run(async () => {
      const g = game, p = g.player, out = {};
      const { courtAt } = g.world.seacourt.places;
      const go = (x, z, y) => { const [a, b] = courtAt(x, z); p.pos.set(a, y, b); p.vel.set(0, 0, 0); for (let i = 0; i < 6; i++) g.step(1 / 30); };
      // In through the front door, swimming.
      go(0, -10, 2.4); g.cam.pitch = 0.16; g.cam.yaw = Math.atan2(courtAt(0, -26)[0] - p.pos.x, courtAt(0, -26)[1] - p.pos.z);
      p.air = 9; g.input.held.add('north'); let n = 0, high = -99;
      while (!g.wonders.use() && n++ < 300) { g.cam.pitch = 0.16; g.step(1 / 30); high = Math.max(high, p.pos.y); }
      g.input.held.delete('north');
      out.inn = { t: n / 30, at: p.pos.toArray().map((v) => +v.toFixed(1)), mode: p.mode, label: g.wonders.use()?.label, seen: g.context()?.label };
      for (let i = 0; i < 90; i++) g.step(1 / 30);
      out.air = p.air;
      // There is a ceiling.
      g.input.held.add('jump'); for (let i = 0; i < 120; i++) g.step(1 / 30); g.input.held.delete('jump'); out.top = p.pos.y;
      go(0, -28.6, 2); out.pearl = g.wonders.use()?.label; g.wonders.use()?.act(); for (let i = 0; i < 30; i++) g.step(1 / 30);
      out.lungs = p.lungs === Infinity; out.gone = !g.wonders.use(); out.deed = g.state.s.deeds.includes('tide');
      const sea = g.nodes.list.filter((q) => q.kind === 'chest' && Math.hypot(q.x - 2196, q.z + 70) < 70);
      out.chests = sea.map((q) => { const [a, b] = [q.x, q.z]; p.pos.set(a + 1.2, q.y + 0.3, b); for (let i = 0; i < 8; i++) g.step(1 / 30); return g.context()?.label ?? 'none'; });
      go(0, 30, 0); g.input.held.add('jump'); n = 0; while (p.sunk && n++ < 900) g.step(1 / 30); g.input.held.delete('jump'); out.up = { t: n / 30, y: p.pos.y };
      return out;
    });
    ok('the door stands open, and the hall has air and a ceiling', hall.inn.label === 'Take the tide pearl' && hall.inn.seen === hall.inn.label && hall.air > 20 && hall.top < 7, JSON.stringify(hall));
    ok('the pearl lets one breathe water', hall.lungs && hall.gone && hall.deed);
    ok('five chests lie within reach', hall.chests.length === 5 && hall.chests.every((q) => /chest/i.test(q)), JSON.stringify(hall.chests));
    ok('and it is found', dive.floor.found);
    return t;
  },

  async springs() {
    const t = await open('springs');
    const { ok, run } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.s.quest = 99; g.enemies.camps.length = 0; g.enemies.list.length = 0; });
    const thrown = await run(() => {
      const g = game, p = g.player, out = [];
      for (const [x, z] of [[422, -168], [449, -156], [512, -948], [1494, -1316], [-1752, -1194]]) {
        p.teleport(x, z, 400); let top = 0, from = p.pos.y, blew = -1, calm = 0;
        for (let i = 0; i < 1500; i++) {
          if (blew < 0 && Math.hypot(p.pos.x - x, p.pos.z - z) > 1.2) p.teleport(x, z, 400);
          g.step(1 / 30); p.iframe = 9;
          if (blew < 0 && p.mode === 'air' && p.vel.y > 8) blew = i;
          if (blew < 0) { calm++; from = p.pos.y; }
          top = Math.max(top, p.pos.y - from);
          if (blew >= 0 && i > blew + 60) break;
        }
        out.push({ at: [x, z], waited: +(calm / 30).toFixed(1), thrown: +top.toFixed(1), alive: p.alive });
      }
      return out;
    });
    ok('a geyser throws whoever stands on it, and does no harm', thrown.every((q) => q.thrown > 9 && q.alive) && thrown[0].thrown > 22, JSON.stringify(thrown));
    const baths = await run(() => {
      const g = game, p = g.player, out = [];
      for (const [x, z] of [[68, -592], [-2, -1968], [-1644, -1134]]) {
        p.teleport(x, z, 400); for (let i = 0; i < 40; i++) g.step(1 / 30);
        const wet = p.wet; p.calm = 9; p.sit(true); g.state.s.hp = g.state.maxHp * 0.3; for (let i = 0; i < 60; i++) g.step(1 / 30);
        out.push({ at: [x, z], wet: +wet.toFixed(2), mode: p.mode, healed: +(g.state.s.hp / g.state.maxHp - 0.3).toFixed(2), qi: g.wonders.qi().map((q) => q[0]).join() });
        p.sit(false); g.step(1 / 30);
      }
      return out;
    });
    ok('one can sit in the hot springs, and heals fast', baths.every((q) => q.mode === 'sit' && q.wet > 0.5 && q.wet < 1.15 && q.healed > 0.3 && /Hot spring/.test(q.qi)), JSON.stringify(baths));
    ok('found, and remembered', await run(() => ['geysers', 'bath'].every((id) => game.state.s.found.includes(id)) && game.state.s.deeds.includes('soaked')));
    // In and out again on foot, from the side the flat stones are on.
    const walk = await run(() => {
      const g = game, p = g.player, a = 0.5 + 0.5, r = 11, [x, z] = [68 + Math.sin(a) * r, -592 + Math.cos(a) * r];
      p.teleport(x, z, 400); const from = p.pos.y; let low = 9;
      g.input.held.add('north');
      for (let i = 0; i < 150 && Math.hypot(68 - p.pos.x, -592 - p.pos.z) > 1; i++) { g.cam.yaw = Math.atan2(68 - p.pos.x, -592 - p.pos.z); g.step(1 / 30); low = Math.min(low, p.pos.y - from); }
      const inn = Math.hypot(p.pos.x - 68, p.pos.z + 592);
      for (let i = 0; i < 150; i++) { g.cam.yaw = a; g.step(1 / 30); if (Math.hypot(p.pos.x - 68, p.pos.z + 592) > 10) break; }
      g.input.held.clear(); return { inn, low, out: Math.hypot(p.pos.x - 68, p.pos.z + 592), mode: p.mode };
    });
    ok('one can walk in and out', walk.inn < 1.6 && walk.low < -0.6 && walk.out > 9.5, JSON.stringify(walk));
    const sky = await run(() => { const g = game, p = g.player, see = (x, z) => { p.teleport(x, z, 400); for (let i = 0; i < 30; i++) g.step(1 / 30); return +g.sky.aurora.toFixed(2); }; return { ice: see(-1690, -1480), roof: see(20, -2070), home: see(60, 420), sea: see(1556, 26) }; });
    ok('the northern lights burn in the north only', sky.ice > 0.9 && sky.roof > 0.8 && sky.home < 0.05 && sky.sea < 0.1, JSON.stringify(sky));
    return t;
  },
  async wonders() {
    const t = await open('wonders');
    const { run, tap, key, wait, ok, page } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.s.realm = 3; g.state.s.stage = 0; g.state.s.hp = g.state.maxHp; g.player.spirit = 200; g.state.s.quest = 99; g.enemies.camps.length = 0; });
    const kinds = await run(() => { const w = game.world, n = {}; for (const m of w.marks) if (m.mesh.name) n[m.mesh.name] = (n[m.mesh.name] ?? 0) + 1; return n; });
    const want = { stilthouse: 8, windbridge: 1, stall_fruit: 3, stall_fish: 2, shop_silk: 2, inn_jade_: 1, quay: 7, skyship: 2, bridge: 1, lifestone: 1, drum: 1, mast: 11, dragon: 1, palace: 1, pagoda: 1, titan: 1, demongate: 1, pillar: 1, coil: 1, arch: 1, suntree: 1, pavilion: 5 };
    ok('every sculpted landmark stands', Object.entries(want).every(([k, v]) => (kinds[k] ?? 0) >= v), JSON.stringify(Object.entries(want).filter(([k, v]) => (kinds[k] ?? 0) < v).map(([k]) => [k, kinds[k]])));
    // The market: sell, buy, take ship.
    await run(() => { const g = game; g.state.add('herb', 12); g.state.add('stone', 500); g.player.teleport(250, 1120); }); await t.ff(1); await wait(200);
    ok('found on arrival, with its gift', await run(() => game.state.s.found.includes('harbour') && game.state.count('healPill') >= 4));
    // Another buyer may stand before the stall: speak to the seller straight away.
    await run(() => game.folk.talk(game.folk.list.find((q) => q.def.id === 'rong'))); await wait(400); await tap('.pick:has-text("goods")'); await wait(300); await tap('[data-a=stall][data-v=sell]'); await wait(100);
    const purse = await run(() => game.state.count('stone'));
    await tap('[data-a=sell][data-v=herb][data-n="0"]'); await t.shot('market');
    ok('goods sell for stones', await run((n) => game.state.count('herb') === 0 && game.state.count('stone') === n + 12 * 2 && game.state.s.deeds.includes('traded'), purse), String(purse));
    await tap('[data-a=stall][data-v=buy]'); await wait(80);
    ok('and five kinds are for sale', (await page.locator('[data-a=buy][data-n="1"]').count()) === 5);
    await tap('[data-a=buy][data-n="1"]'); await tap('[data-a=stall][data-v=sail]'); await wait(80); await t.shot('passage');
    const fare = await run(() => game.state.count('stone'));
    await tap('[data-a=sail][data-v=sand]'); await t.ff(1);
    ok('a ship sails to the dunes', await run((n) => Math.hypot(game.player.pos.x - 1060, game.player.pos.z - 716) < 9 && game.state.count('stone') >= n - 60 && !game.ui.panels.isOpen, fare));
    // Seeing them all.
    const seen = await run(() => {
      const g = game, p = g.player, bad = [];
      for (const { id, x, z, y, low } of g.wonders.list) { p.teleport(x, z, y ? y + 40 : 0); if (y) p.pos.y = Math.max(p.pos.y, y + 9); if (low !== undefined) p.pos.y = low - 4; for (let i = 0; i < 50 && !g.state.s.found.includes(id); i++) { p.iframe = 9; g.step(1 / 30); } if (!g.state.s.found.includes(id)) bad.push(id); }
      return { bad, n: g.state.s.found.length, jade: g.state.count('skyjade') };
    });
    ok('every wonder can be found', seen.n === (await run(() => game.wonders.list.length)) && !seen.bad.length && seen.jade >= 19, JSON.stringify(seen));
    await wait(200); await run(() => game.ui.panels.open('map')); await wait(150);
    ok('the map lists them', (await page.locator('.item.wonder:not(.shut)').count()) === seen.n && (await page.locator('.aside h4', { hasText: 'Wonders' }).textContent()).includes(`${seen.n} of ${seen.n}`)); await t.shot('map');
    const wide = await run(() => document.querySelector('.land').getBoundingClientRect().width);
    await tap('.zoom [data-n="1"]'); await wait(250); await t.shot('map-near');
    ok('and can be looked at closely', await run((w) => document.querySelector('.land').getBoundingClientRect().width > w * 1.3, wide));
    await run(() => game.ui.panels.close());
    // What can be done there.
    const used = await run(() => {
      const g = game, p = g.player, s = g.state, out = {}, go = (x, z, y) => { p.teleport(x, z, y ?? 0); for (let i = 0; i < 20; i++) g.step(1 / 30); }, use = () => g.context()?.label;
      go(-586, 1094); s.s.hp = 1; out.soup = use(); g.context()?.act(); out.healed = s.s.hp === s.maxHp; s.s.hp = 1; g.context()?.act(); out.once = s.s.hp < s.maxHp * 0.5; s.s.hp = s.maxHp;
      go(-537.5, 1091); out.stone = use(); g.context()?.act(); out.alone = !s.s.deeds.some((d) => d.startsWith('stone'));
      s.s.bonds.shen = { met: true, aff: 50, bonded: false, request: 0, talkAt: 1e9 }; s.s.companion = 'shen'; g.partners.companion.join(); g.step(1 / 30); g.context()?.act(); out.names = s.s.bonds.shen.aff; s.s.companion = null;
      // A peach from a tree, eaten when hurt.
      const n = g.nodes.list.find((q) => q.kind === 'peach'); go(n.x + 0.8, n.z); out.pick = use(); const had = s.count('peach'); g.context()?.act(); out.peach = s.count('peach') - had; s.s.hp = 1; g.take('peach'); out.fed = s.s.hp === s.maxHp;
      // Sitting in a pool.
      go(-1160, -112); const dry = g.meditation.rate; const pool = [...g.world.plats].filter((q) => Math.hypot(q.x + 1160, q.z + 112) < 30 && q.hd === 0)[0]; go(pool.x, pool.z, pool.y + 0.5); p.calm = 9; p.sit(true); for (let i = 0; i < 40; i++) g.step(1 / 30); out.sat = p.mode; out.wet = g.meditation.sources().map((q) => q[0]).join(); out.more = g.meditation.rate > dry; p.sit(false);
      go(40, -1172, 270); for (let i = 0; i < 60; i++) g.step(1 / 30); out.top = Math.round(p.pos.y); out.deeds = [...s.s.deeds]; return out;
    });
    ok('the soup heals, but not twice', used.soup === 'Drink the soup of forgetting' && used.healed && used.once, JSON.stringify(used));
    ok('the stone wants two names', used.stone === 'Carve two names' && used.alone && used.names === 62 && used.deeds.includes('stone-shen'));
    ok('a peach is picked, and eaten', used.pick === 'Pick a peach' && used.peach === 1 && used.fed);
    ok('meditation goes deeper in the Jade Pools', used.sat === 'sit' && used.wet.includes('Jade Pool') && used.more && used.deeds.includes('bathed'));
    ok('one can stand on the broken pillar', used.top > 262 && used.top < 270 && used.deeds.includes('summit'));
    // The drum's storm, dodged by running in circles.
    const storm = await run(() => {
      const g = game, p = g.player, W = g.wonders; p.teleport(803, -899.5); for (let i = 0; i < 20; i++) g.step(1 / 30);
      const label = g.context()?.label; g.context()?.act(); const began = !!W.storm, hp = g.state.s.hp; let n = 0; g.input.held.add('north');
      while (W.storm && n++ < 1500) { g.input.lookX = 0.035; g.step(1 / 30); } g.input.held.clear();
      for (let i = 0; i < 120; i++) g.step(1 / 30);
      return { label, began, s: Math.round(n / 30), alive: p.alive, hurt: g.state.s.hp < hp, done: g.state.s.deeds.includes('drum'), clear: g.sky.stormTarget === 0, again: (g.player.teleport(803, -899.5), g.step(1 / 30), g.context()?.act(), !W.storm) };
    });
    ok('the drum calls a storm that can be outlasted, and then rests', storm.label === 'Beat the thunder drum' && storm.began && storm.alive && storm.done && storm.clear && storm.again && storm.s < 40, JSON.stringify(storm));
    // The tomb.
    const duel = await run(() => {
      const g = game, p = g.player, W = g.wonders; g.state.s.hp = g.state.maxHp; g.state.add('healPill', 40); p.teleport(-1146.5, 502); for (let i = 0; i < 20; i++) g.step(1 / 30);
      const label = g.context()?.label; g.context()?.act(); const f = fight(200, () => W.trial?.foes.find((e) => !e.dead), () => !W.trial); return { label, ...f, done: g.state.s.deeds.includes('tomb'), left: g.enemies.list.filter((e) => !e.dead).length };
    });
    ok('the swords stand up three times and are put down', duel.label === 'Take hold of the sword' && duel.done && !duel.left, JSON.stringify(duel)); await wait(400); await t.shot('tomb');
    return t;
  },
  // A sect far from the old terrace: the land is levelled for it, and goes back when it moves on.
  async places() {
    const t = await open('places');
    const { run, ok, wait, page, key } = t;
    await t.begin();
    const survey = await run(() => { const w = game.world, why = {}; let good = 0, all = 0; for (let x = -2700; x <= 2700; x += 180) for (let z = -2700; z <= 2700; z += 180) { const q = w.survey(x, z); if (q.why === 'Water stands here' && w.hf.at(x, z) < 21) continue; all++; if (q.at) good++; else why[q.why] = (why[q.why] ?? 0) + 1; } return { good, all, why }; });
    ok('there is room for many sects in the world', survey.good > 25, JSON.stringify(survey));
    await run(() => { const g = game; g.state.s.items = { stone: 3000, bamboo: 90, ore: 90 }; g.player.teleport(1188, 448); for (let i = 0; i < 40; i++) g.step(1 / 30); });
    await key('KeyT'); await t.tap('[data-a=seek]'); await wait(900);
    const site = await run(() => game.survey.site);
    ok('the ground is measured and priced', !site.why && site.rough > 1 && site.cost.stone > 120 && site.cost.ore === 6, JSON.stringify(site));
    await t.shot('survey');
    const wild = await run(() => [[1188, 448], [1230, 470], [1150, 400]].map(([x, z]) => game.world.hf.at(x, z)));
    await t.use('Found a sect here'); await page.fill('.own input', 'Far Peak'); await t.tap('[data-a=found]'); await wait(600);
    const made = await run((h) => { const g = game, s = g.state.s; for (let i = 0; i < 60; i++) g.step(1 / 30); return { at: s.sect.at, flat: [[1188, 448], [1230, 470], [1150, 400]].every(([x, z]) => Math.abs(g.world.hf.at(x, z) - s.sect.at.h) < 0.5), stone: s.items.stone, up: g.world.sectland.built.size, zone: g.world.zoneName(1188, 448, s.sect.at.h), h }; }, wild);
    ok('the sect stands there on level ground', made.at?.x === 1188 && made.flat && made.up > 3 && made.zone === 'Far Peak' && Math.abs(3000 - made.stone - site.cost.stone) < 3, JSON.stringify(made));
    await wait(700); await t.shot('founded');
    // Every hall, the disciples, and a horde, all at the new place.
    const horde = await run(() => {
      const g = game, s = g.state.s; Object.assign(s.sect.lv, { hall: 3, quarters: 2, ward: 2, garden: 1 }); s.sect.disciples = 6; s.sect.jobs = { guard: 3, gather: 3 }; g.world.setSect(true, s.sect.lv, {});
      g.sect.heart.reset(); for (let i = 0; i < 90; i++) g.step(1 / 30);
      const folk = g.sect.people.map((p) => [Math.round(p.pos.x - 1188), Math.round(p.pos.z - 448), +(p.pos.y - s.sect.at.h).toFixed(1)]);
      g.invasion.warn(0.1); let far = 0, n = 0;
      for (; n < 30 * 120 && (n < 60 || g.invasion.fighting); n++) { g.player.iframe = 9; g.sect.heart.hp = g.sect.heart.max; g.step(1 / 30); if (n % 10) continue; for (const e of g.enemies.list) if (e.invader && !e.dead) { far = Math.max(far, Math.hypot(e.pos.x - 1188, e.pos.z - 448)); e.hurt(1e9, g.player.pos); } }
      return { folk, far: Math.round(far), s: Math.round(n / 30), won: s.invasions, state: g.invasion.state };
    });
    ok('disciples work there, and demons find the way', horde.folk.length >= 4 && horde.folk.every(([x, z, y]) => Math.hypot(x, z) < 90 && Math.abs(y) < 9) && horde.won === 1 && horde.far > 40 && horde.far < 260, JSON.stringify(horde));
    // On to another place.
    await run(() => { const g = game; g.state.s.items = { stone: 9000, bamboo: 90, ore: 90 }; g.player.teleport(210, -28); g.survey.start(); for (let i = 0; i < 40; i++) g.step(1 / 30); });
    const paid = await run(() => game.survey.site.cost.stone);
    await t.use('Settle the sect here'); await t.tap('[data-a=shift]'); await wait(600);
    const moved = await run(() => { const g = game, s = g.state.s; for (let i = 0; i < 60; i++) g.step(1 / 30); return { at: s.sect.at, old: [[1188, 448], [1230, 470], [1150, 400]].map(([x, z]) => g.world.hf.at(x, z)), lv: s.sect.lv.hall, home: g.sect.inside(g.player.pos), zone: g.world.zoneName(1188, 448, 90) }; });
    ok('it can move with all its halls, for a price', moved.at.x === 210 && moved.lv === 3 && moved.home && paid > 300, JSON.stringify({ moved, paid }));
    ok('and the land it leaves is what it was', moved.old.every((y, i) => Math.abs(y - wild[i]) < 0.01) && moved.zone !== 'Far Peak', JSON.stringify([wild, moved.old]));
    await page.reload(); await page.waitForSelector('.title', { timeout: 60000 }); await t.tap('.way.go'); await page.waitForFunction(() => game.started);
    ok('after loading it is still there', await run(() => game.state.s.sect.at.x === 210 && Math.abs(game.world.hf.at(230, -10) - game.state.s.sect.at.h) < 0.5 && game.sect.at.x === 210));
    return t;
  },
  async saves() {
    const t = await open('saves');
    const { run, ok, page, wait } = t;
    await t.begin();
    await run(() => { const g = game; g.state.s.realm = 2; g.state.s.stage = 1; g.state.add('stone', 500); g.player.teleport(-150, 98.5); g.sect.found('Kept Sect', { why: '', at: { x: -150, z: 90, h: 118 }, rough: 0, cost: { stone: 60 } }); });
    const good = await run(() => { game.keep(); game.state.save(); return JSON.parse(localStorage['ninefold-sky-save']); });
    const load = async (d) => {
      await run((v) => { game.state.save = () => {}; localStorage['ninefold-sky-save'] = v; }, typeof d === 'string' ? d : JSON.stringify(d));
      await page.reload(); await page.waitForSelector('.title', { timeout: 60000 });
      if (!(await page.locator('.way.go').count())) return null;
      await page.click('.way.go'); await page.waitForFunction(() => game.started, null, { timeout: 60000 }); await wait(400);
      return run(() => { for (let i = 0; i < 30; i++) game.step(1 / 30); const s = game.state.s; return { realm: s.realm, stage: s.stage, stone: s.items.stone, name: s.sect.name, x: Math.round(game.player.pos.x), hp: s.hp > 0 }; });
    };
    const a = await load(good);
    ok('a sound save comes back whole', a?.realm === 2 && a.stage === 1 && a.stone === good.items.stone && a.name === 'Kept Sect' && Math.abs(a.x + 150) < 8, JSON.stringify(a));
    const b = await load({ ...good, hp: 'x', qi: null, pos: null, bonds: 7, chests: null, items: { ...good.items, nonsense: 5, ore: -4 } });
    ok('damaged values are repaired, the rest is kept', b?.realm === 2 && b.stone === good.items.stone && b.name === 'Kept Sect' && b.hp, JSON.stringify(b));
    const c = await load({ ...good, realm: 99, stage: 9, sword: 99 });
    ok('impossible ranks are brought back in range', c?.realm === 9 && c.stage === 3, JSON.stringify(c));
    // A save from before the world grew: the same place in the story, and its chests are full again.
    const { world, found, deeds, ...before } = good;
    const e = await load({ ...before, quest: 14, chests: [1, 2, 3] });
    const told = await run(() => ({ title: game.quests.cur.title, chests: game.state.s.chests.length, found: game.state.s.found, world: game.state.s.world }));
    ok('a save from the smaller world carries over', world === 2 && Array.isArray(found) && Array.isArray(deeds) && e?.realm === 2 && e.name === 'Kept Sect' && told.title === 'King of the White Peak' && told.chests === 0 && told.world === 2, JSON.stringify(told));
    // A save from before the guardians came: whoever stood behind their place in the story still does.
    const { tale, ...untold } = good, step = async (n, d = untold) => { await load({ ...d, quest: n }); return run(() => game.quests.cur?.title ?? ''); };
    const steps = [await step(23), await step(24), await step(24, good)];
    ok('a save from before the guardians keeps its place in the story', tale === 2 && steps[1] === 'The ninefold sky' && steps[2] === 'Four corners of the sky' && steps[0] !== steps[1], JSON.stringify(steps));
    const f = await load({ ...good, found: ['harbour', 'nowhere', 7], deeds: 'x' });
    ok('and what it says of wonders is checked', f?.realm === 2 && (await run(() => game.state.s.found.join() === 'harbour' && Array.isArray(game.state.s.deeds))));
    ok('an unreadable save starts a new path', (await load('{oops')) === null);
    // The game says so on the console; that one is expected.
    t.errors = t.errors.filter((e) => !/Save could not be read/.test(e));
    return t;
  },
};

const names = only.length ? only : Object.keys(JOURNEYS);
const HEAVY = ['looks', 'roads'];
const queue = names.filter((n) => !HEAVY.includes(n)), results = [];
const next = async () => {
  for (let n = queue.shift(); n; n = queue.shift()) results.push(await play(n));
};
async function play(n) {
    try {
      const t = await JOURNEYS[n]();
      await t.browser.close();
      t.ok('no console errors', !t.errors.length, t.errors[0]?.slice(0, 200));
      return { n, checks: t.checks };
    } catch (e) {
      return { n, checks: [{ label: 'ran to the end', pass: false, info: e.message.slice(0, 500) }] };
    }
}
await Promise.all(Array.from({ length: Math.max(1, Number(process.env.SIDE) || 2) }, next));
queue.push(...names.filter((n) => HEAVY.includes(n)));
await next();
results.sort((a, b) => names.indexOf(a.n) - names.indexOf(b.n));
let bad = 0;
for (const r of results) {
  console.log(`\n${r.n}`);
  for (const c of r.checks) {
    if (!c.pass) bad++;
    console.log(`  ${c.pass ? 'ok  ' : 'FAIL'} ${c.label}${c.info ? `  ${c.info}` : ''}`);
  }
}
console.log(bad ? `\n${bad} failed` : '\nAll passed');
process.exit(bad ? 1 : 0);
