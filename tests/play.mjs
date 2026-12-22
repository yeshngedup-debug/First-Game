// Plays the built game on an emulated phone: npm run build && npm run playtest
// Five journeys run side by side. Taps go through the real buttons; long waits are fast-forwarded.
import { launch, ORIGIN } from './offline.mjs';

const only = process.argv[2];
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

async function open(view, name) {
  const t = await launch('dist', { viewport: view, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { page } = t;
  await page.goto(`${ORIGIN}/?debug`);
  await page.waitForSelector('.title', { timeout: 60000 });
  const checks = [];
  return {
    ...t,
    run: (f, a) => page.evaluate(f, a),
    tap: (s) => page.locator(s).first().tap({ timeout: 8000 }),
    wait: (ms) => page.waitForTimeout(ms),
    shot: (n) => page.screenshot({ path: `artifacts/t-${name}-${n}.png` }),
    ff: (s) => page.evaluate((n) => { for (let i = 0; i < n * 30; i++) game.step(1 / 30); }, s),
    begin: async () => { await page.tap('.new'); await page.tap('.begin'); await page.waitForTimeout(400); },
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
      g.input.keys.delete('KeyW');
      if (e && p.alive) {
        g.cam.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        const d = e.pos.distanceTo(p.pos) - e.radius;
        if (d > 2) g.input.keys.add('KeyW');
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
    g.input.keys.clear();
    return { t: Math.round(t), deaths };
  };
  window.nearest = (f) => { const p = game.player.pos; return game.enemies.list.filter((e) => !e.dead && f(e)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; };
};

const JOURNEYS = {
  // Nothing is granted here: the opening quests exactly as a new player gets them.
  async newcomer() {
    const t = await open(PORTRAIT, 'newcomer');
    const { run, tap, wait, ok, page } = t;
    await t.begin();
    await run(BOT);
    const walk = (x, z, r) => run(([x, z, r]) => { const g = game, p = g.player.pos; let t = 0; g.input.keys.add('KeyW'); while (t < 90 && Math.hypot(x - p.x, z - p.z) > r) { g.cam.yaw = Math.atan2(x - p.x, z - p.z); if (Math.random() < 0.01) g.input.tap('jump'); g.step(1 / 30); t += 1 / 30; } g.input.keys.clear(); g.step(1 / 30); return t; }, [x, z, r]);
    await walk(84, 402, 2.4); await wait(300);
    await tap('.use'); await wait(200);
    await tap('.pick:has-text("Farewell")'); await t.ff(1);
    ok('met Shen Rou on foot', await run(() => game.state.s.quest === 1));
    await walk(37, 395, 2); await t.ff(1); await wait(100);
    await tap('.p-sit');
    for (let i = 0; i < 7; i++) { await page.waitForFunction(() => game.meditation.phase > 0.96, null, { polling: 16, timeout: 9000 }); await page.tap('.breath'); }
    await t.ff(45);
    ok('first stage from meditation', await run(() => game.state.level >= 1 && game.state.s.quest === 2), await run(() => `level ${game.state.level}`));
    await run(() => game.player.sit(false));
    const m = await run(() => game.quests.mark);
    await walk(m.x, m.z, 16);
    const w = await run(() => fight(80, () => nearest(() => true), () => game.state.s.quest > 2));
    ok('three wolves beaten', await run(() => game.state.s.quest === 3), JSON.stringify(w));
    for (let i = 0; i < 6 && (await run(() => game.state.s.quest === 3)); i++) {
      const h = await run(() => { const n = game.quests.mark; return [n.x, n.z]; });
      await walk(h[0], h[1], 1.8); await run(() => fight(20, () => nearest((e) => e.st !== 'idle' && e.st !== 'home' && e.pos.distanceTo(game.player.pos) < 20), () => !game.enemies.threat(game.player.pos, 14)));
      await walk(h[0], h[1], 1.8); await wait(120);
      if (await page.locator('.use:not(.off)').count()) await tap('.use');
      await wait(100);
    }
    ok('herbs gathered', await run(() => game.state.s.quest >= 4), await run(() => `stones ${game.state.count('stone')}, herbs ${game.state.count('herb')}, minutes ${(game.state.s.play / 60).toFixed(1)}`));
    await t.shot('end');
    return t;
  },

  async sect() {
    const t = await open(PORTRAIT, 'sect');
    const { run, tap, wait, ok } = t;
    await t.begin();
    await run(() => { const g = game; for (const i of ['bamboo', 'herb', 'core', 'tusk', 'ore']) g.state.add(i, 200); g.state.add('stone', 2000); g.player.teleport(-150, 98.5); });
    await wait(500);
    await tap('.use'); await tap('[data-a=found]'); await wait(300);
    ok('sect founded', await run(() => game.state.s.sect.founded));
    await tap('.m-sect');
    for (const b of ['alchemy', 'pavilion', 'quarters', 'garden', 'vein', 'forge', 'ward']) await tap(`[data-a=build][data-v=${b}]`);
    ok('eight halls raised', await run(() => Object.values(game.state.s.sect.lv).filter(Boolean).length === 8));
    ok('hall capped by realm', await run(() => !game.sect.build('hall')));
    await tap('[data-v=pills]'); await tap('[data-a=brew][data-v=foundationPill]');
    ok('foundation pill brewed', await run(() => game.state.count('foundationPill') === 1));
    await tap('[data-v=forge]'); await tap('[data-a=forge]');
    ok('sword reforged', await run(() => game.state.s.sword === 1));
    await tap('.x');
    const stones = await run(() => game.state.count('stone'));
    await t.ff(130);
    ok('disciples arrive and earn', await run((n) => game.state.s.sect.disciples >= 2 && game.state.count('stone') > n, stones));
    await wait(300); await t.shot('grounds');
    // Away for three hours.
    await run(() => { game.keep(); game.state.save(); const k = 'ninefold-sky-save'; const d = JSON.parse(localStorage[k]); d.t -= 3 * 3600e3; localStorage[k] = JSON.stringify(d); game.state.wipe = () => {}; game.state.save = () => {}; });
    await t.page.reload(); await t.page.waitForSelector('.go', { timeout: 60000 }); await tap('.go'); await wait(500);
    ok('goods waiting after time away', await t.page.locator('.modal .loot span').count()); await t.shot('welcome');
    return t;
  },

  async ascend() {
    const t = await open(LANDSCAPE, 'ascend');
    const { run, tap, wait, ok } = t;
    await t.begin();
    ok('flight locked at first', await run(() => { game.player.toggleFly(); return game.player.mode !== 'fly'; }));
    const ready = () => run(() => { const g = game; g.state.s.stage = 3; g.state.s.qi = g.state.need; g.state.s.items.foundationPill = 1; g.state.s.hp = g.state.maxHp; g.enemies.list.slice().forEach((e) => e.banish()); g.player.teleport(100, 330); });
    await ready(); await wait(500); await tap('.call'); await wait(300);
    const still = await run(() => { const g = game; let n = 0; while (g.tribulation.active && n++ < 1500) g.step(1 / 30); return { realm: g.state.s.realm, pill: g.state.count('foundationPill'), alive: g.player.alive }; });
    ok('standing still fails, pill kept', still.realm === 0 && still.pill === 1 && still.alive, JSON.stringify(still));
    await t.ff(3); await ready(); await wait(300); await tap('.call'); await wait(300);
    const run1 = await run(() => { const g = game; let n = 0; g.input.keys.add('KeyW'); while (g.tribulation.active && n++ < 1500) { g.input.lookX = 0.03; g.step(1 / 30); } g.input.keys.clear(); return g.state.s.realm; });
    ok('dodging the bolts breaks through', run1 === 1);
    await t.ff(3); await tap('.p-fly'); await wait(500);
    ok('takes off', await run(() => game.player.mode === 'fly' && game.player.pos.y > game.world.hf.at(game.player.pos.x, game.player.pos.z) + 1)); await t.shot('fly');
    const f = await run(() => { const g = game, p = g.player.pos; g.input.keys.add('KeyW'); let t = 0; const d = () => Math.hypot(p.x - 212, p.z - 118); while (t < 40 && d() > 9) { g.cam.yaw = Math.atan2(212 - p.x, 118 - p.z); g.cam.pitch = p.y < 245 ? -0.6 : 0.2; if (d() < 70 && p.y < 240) { g.input.keys.delete('KeyW'); g.input.held.add('jump'); } else { g.input.held.clear(); g.input.keys.add('KeyW'); } g.step(1 / 30); t += 1 / 30; } g.input.held.clear(); g.input.keys.clear(); if (g.player.mode === 'fly') g.player.toggleFly(); for (let i = 0; i < 240; i++) g.step(1 / 30); return { t: Math.round(t), y: Math.round(p.y), lit: g.state.s.shrines.includes('isle'), spirit: Math.round(g.player.spirit) }; });
    ok('reaches the sky isle on one breath of spirit', f.lit && f.y > 200, JSON.stringify(f)); await wait(300); await t.shot('isle');
    await tap('.mini'); await wait(200); await tap('.ws[data-v=village]'); await wait(300);
    ok('waystone travel', await run(() => Math.hypot(game.player.pos.x - 34, game.player.pos.z - 392) < 8));
    return t;
  },

  async bond() {
    const t = await open(PORTRAIT, 'bond');
    const { run, tap, wait, ok } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.add('stone', 300); g.state.add('herb', 60); g.state.add('lotus', 10); g.player.teleport(82.5, 404); }); await wait(400);
    const pick = async (s) => { await tap(`.pick:has-text("${s}")`); await wait(60); };
    await tap('.use'); await pick('Can I help'); await pick('Hand over');
    for (let i = 0; i < 8; i++) { await pick('Give a gift'); await pick('Spirit Herb'); }
    await pick('Offer the twin'); await wait(300); await t.shot('vow'); await pick('Until');
    ok('dao bond made', await run(() => game.state.s.bonds.shen.bonded));
    await tap('.use'); await pick('Travel with me'); await wait(400);
    ok('partner follows', await run(() => game.state.s.companion === 'shen'));
    const c = await run(() => { const g = game, q = g.enemies.camps.find((c) => c.kind === 'wolf'); g.player.teleport(q.x + 9, q.z + 9); for (let i = 0; i < 40; i++) g.step(1 / 30); const e = nearest(() => true); g.input.reset(); let n = 0; const hp = g.enemies.list.reduce((s, e) => s + e.hp, 0); while (n++ < 240) { g.state.s.hp = g.state.maxHp; g.step(1 / 30); } return { fell: hp - g.enemies.list.reduce((s, e) => s + (e.dead ? 0 : e.hp), 0) }; });
    ok('partner fights unprompted', c.fell > 0, JSON.stringify(c));
    await run(() => { game.state.s.realm = 1; game.player.spirit = 200; game.player.toggleFly(); game.input.keys.add('KeyW'); }); await t.ff(3); await run(() => game.input.keys.clear()); await wait(200);
    ok('partner flies along', await run(() => game.partners.companion.pos.distanceTo(game.player.pos) < 25 && game.player.mode === 'fly')); await t.shot('flying');
    return t;
  },

  async invasion() {
    const t = await open(PORTRAIT, 'invasion');
    const { run, tap, wait, ok } = t;
    await t.begin();
    await run(BOT);
    await run(() => { const g = game; g.state.add('stone', 900); g.state.add('bamboo', 90); g.state.add('ore', 90); g.state.add('core', 20); g.state.s.stage = 2; g.state.s.hp = g.state.maxHp; g.player.teleport(-150, 98.5); g.sect.found('Test Sect'); g.sect.build('quarters'); g.sect.build('ward'); g.state.s.sect.disciples = 4; g.state.s.sect.jobs.guard = 4; }); await wait(200);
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
    return t;
  },
};

const names = only ? [only] : Object.keys(JOURNEYS);
const results = await Promise.all(
  names.map(async (n) => {
    try {
      const t = await JOURNEYS[n]();
      await t.browser.close();
      t.ok('no console errors', !t.errors.length, t.errors[0]?.slice(0, 200));
      return { n, checks: t.checks };
    } catch (e) {
      return { n, checks: [{ label: 'ran to the end', pass: false, info: e.message.slice(0, 500) }] };
    }
  }),
);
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
