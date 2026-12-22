// Plays the built game on an emulated phone: npm run build && npm run playtest
// Seven journeys run side by side. Taps go through the real buttons; long waits are fast-forwarded.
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
    ok('a boss that is left alone heals and calms down', await run(() => {
      const g = game, c = g.enemies.camps.find((q) => q.boss), p = g.player;
      const e = g.enemies.spawn(c.kind, 1, p.pos.x + 20, p.pos.z, c.boss);
      e.hp = e.maxHp * 0.3; e.st = 'chase'; p.iframe = 99; e.update(1 / 30);
      const mad = e.enraged;
      p.teleport(p.pos.x + 160, p.pos.z);
      for (let i = 0; i < 400; i++) e.update(1 / 30);
      const calm = !e.enraged && e.hp === e.maxHp;
      g.enemies.remove(e);
      return mad && calm;
    }));
    return t;
  },

  // Everything built stands on the ground: nothing buried, nothing hanging, and the roads can be walked.
  async footing() {
    const t = await open(LANDSCAPE, 'footing');
    const { run, ok } = t;
    await t.begin();
    const bad = await run(() => {
      const w = game.world, out = [];
      const lv = Object.fromEntries(['hall', 'alchemy', 'pavilion', 'quarters', 'garden', 'vein', 'forge', 'ward'].map((k) => [k, 1]));
      w.setSect(true, lv);
      const halls = [...w.sectMeshes.values()];
      const look = (s, base, kind) => {
        // The floating isles are not part of the height map.
        if (base > 200) return;
        const c = Math.cos(s.rot), n = Math.sin(s.rot), hd = s.hd || s.hw;
        const gaps = [];
        for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) gaps.push(w.hf.at(s.x + a * s.hw * c + b * hd * n, s.z - a * s.hw * n + b * hd * c) - base);
        const lo = Math.min(...gaps), hi = Math.max(...gaps);
        if (kind === 'wall' ? lo < -0.5 || hi > 0.5 : hi > 0.5) out.push([kind, Math.round(s.x), Math.round(s.z), +lo.toFixed(1), +hi.toFixed(1)]);
      };
      for (const s of [...w.solids, ...halls.flatMap((h) => h.solids)]) look(s, s.y0 + 1, 'wall');
      for (const p of [...w.plats, ...halls.flatMap((h) => h.plats)]) look(p, p.y, 'floor');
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
      g.player.teleport(60, 410);
      let t = 0;
      for (const [x, z] of [[45, 376], [41, 360], [30, 335], [-30, 262], [-52, 190], [-92, 142], [-105, 131], [-122, 116]]) {
        g.input.keys.add('KeyW');
        for (let s = 0; s < 60 && Math.hypot(x - p.x, z - p.z) > 3; s += 1 / 30) { g.cam.yaw = Math.atan2(x - p.x, z - p.z); g.player.iframe = 9; g.step(1 / 30); t += 1 / 30; }
        if (Math.hypot(x - p.x, z - p.z) > 3) { g.input.keys.clear(); return `stuck at ${p.x.toFixed()},${p.z.toFixed()}`; }
      }
      g.input.keys.clear();
      return Math.round(t);
    });
    ok('walked village gate to sect gate', typeof trip === 'number', `${trip}`);
    await t.shot('gate');
    // The sculpted waystones: in use, standing on the ground, and replaced by the built-in ones if the file is damaged.
    const stones = () => run(() => {
      const w = game.world, of = (n) => w.marks.map((q) => q.mesh).filter((q) => q.name === n), m = of('waystone');
      // How far the sect gate's posts, at 4 and 6.4 m either side, are sunk below the ground.
      const gate = of('sectgate').map((q) => [-6.4, -4, 4, 6.4].map((x) => +(w.hf.at(q.position.x + Math.cos(q.rotation.y) * x, q.position.z - Math.sin(q.rotation.y) * x) - q.position.y).toFixed(2)));
      const h = game.player.human, blade = !!h.weapon.material.map && !!h.mount.material.map;
      const homes = ['cottage', 'farmhouse', 'manor'].flatMap(of);
      // How far each house's footing is sunk at its corners, and whether a lighter shape stands in from afar.
      const sunk = homes.flatMap((q) => [-4.5, 4.5].flatMap((x) => [-3.5, 3.5].map((z) => w.hf.at(q.position.x + Math.cos(q.rotation.y) * x + Math.sin(q.rotation.y) * z, q.position.z - Math.sin(q.rotation.y) * x + Math.cos(q.rotation.y) * z) - q.position.y)));
      const light = homes.every((q) => { const s = w.marks.find((m) => m.mesh === q).shapes; return s && s[1].index.count < s[0].index.count * 0.4; });
      const F = w.flora, size = (m) => m.geometry.index ? m.geometry.index.count / 3 : 0;
      const trees = [0, 1, 2, 3, 4].map((k) => [F.near[k], F.far[k]].map((m) => (m.material.map ? size(m) : 0)));
      return { trees, homes: homes.length, sunk: [Math.min(...sunk), Math.max(...sunk)].map((v) => +v.toFixed(2)), light, blade, tea: of('teaset').length, gate, n: m.length, low: m.every((q) => { const h = w.hf.at(q.position.x, q.position.z); return h > 0 && (q.position.y > 200 || Math.abs(q.position.y + 0.36 - h) < 0.3); }), tris: m.length ? m[0].geometry.index.count / 3 : 0, solid: w.solids.length };
    });
    const real = await stones();
    ok('nine sculpted waystones on the ground', real.n === 9 && real.low && real.tris < 15000, JSON.stringify(real));
    // Ridden point first, with the blade under both feet and the grip behind them.
    const ride = await run(() => {
      const g = game, h = g.player.human; g.state.s.realm = 2; g.player.syncSword(); g.player.teleport(-60, 210); g.step(1 / 30); g.player.toggleFly();
      for (let i = 0; i < 30; i++) { g.player.iframe = 9; g.step(1 / 30); }
      const b = h.mount.geometry.boundingBox ?? (h.mount.geometry.computeBoundingBox(), h.mount.geometry.boundingBox), z = h.mount.position.z;
      return { fly: g.player.mode, seen: h.mount.visible && !h.weapon.visible, tail: +(z + b.min.y).toFixed(2), tip: +(z + b.max.y).toFixed(2), trim: h.mount.children.length };
    });
    ok('the sculpted sword carries its rider', real.blade && ride.fly === 'fly' && ride.seen && ride.tail < -1.2 && ride.tip > 1.2 && ride.trim === 1, JSON.stringify(ride));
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
      for (let i = 0; i < (e.model.prowl ? P.count : 0); i++) if (P.getY(i) < 0.2) { let k = 0; for (const c of ['X', 'Y', 'Z', 'W']) if (trunk.has(J['get' + c](i))) k += W['get' + c](i); if (k > 0.05) torn++; }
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
          for (const l of m.prowl.legs) {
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
          const off = m.prowl.legs.map((l) => { const p = m.rig.bones['p' + l.n].localToWorld(new V(0, -l.heel[0], -l.heel[1])); return p.y - h(p.x, p.z); }), low = Math.min(...off);
          n++; if (low > 0.015) air++; high = Math.max(high, low); sunk = Math.min(sunk, low);
        }
        return [+(air / n).toFixed(2), +high.toFixed(3), +sunk.toFixed(3)];
      };
      const hills = [[0, 0], [0.32, 0], [-0.32, 0], [0, 0.32]].map(([a, b]) => [0, 1.4, 3.2, 7.2].map((v) => tread(v, a, b)));
      // And in a real chase the ground it is told of is the ground of the world.
      const near = (() => { e.pos.set(15, g.world.hf.at(15, 290), 290); g.player.teleport(24, 296); let far = 0, k = 0; for (let i = 0; i < 80; i++) { g.player.iframe = 9; e.update(1 / 60); G.updateMatrixWorld(true); if (i < 20) continue; const s = G.scale.x; const low = Math.min(...m.prowl.legs.map((l) => { const p = m.rig.bones['p' + l.n].localToWorld(new V(0, -l.heel[0], -l.heel[1])); return p.y - g.world.hf.at(p.x, p.z); })) / s; k = Math.max(k, -low); far = Math.max(far, low); } G.scale.setScalar(1); return [+far.toFixed(3), +k.toFixed(3)]; })();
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
    ok('a wolf treads on the ground, on the level and on hills', paws.hills.every((r) => r.every(([air, high, sunk], i) => air <= [0, 0.02, 0.05, 0.3][i] && high < [0.015, 0.02, 0.03, 0.13][i] && sunk > -0.03)) && paws.near[0] < 0.14 && paws.near[1] < 0.05, JSON.stringify([paws.hills, paws.near]));
    ok('a fallen wolf lies down, and the next one stands', paws.fall[0] > 0.7 && paws.fall[1] < 0.45 && paws.fall[2] > 0.7, JSON.stringify(paws.fall));
    ok('five sculpted trees, light from afar', real.trees.every(([a, b]) => a > 500 && a < 2000 && b > 50 && b < 300), JSON.stringify(real.trees));
    // Lowering the resolution to keep pace must not leave that frame blank.
    const shown = await run(() => {
      const g = game, raf = window.requestAnimationFrame, gl = g.renderer.getContext(), px = new Uint8Array(4);
      window.requestAnimationFrame = () => 0;
      const q = g.state.s.opts.quality;
      Object.assign(g, { frameMs: 60, judge: 0, scale: 1 });
      g.state.s.opts.quality = -1;
      g.frame(g.last + 60);
      gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      g.state.s.opts.quality = q;
      window.requestAnimationFrame = raf;
      return { scale: g.scale, px: [...px] };
    });
    ok('no blank frame when the resolution drops', shown.scale < 1 && shown.px[0] + shown.px[1] + shown.px[2] > 0, JSON.stringify(shown));
    ok('seven sculpted houses on the ground', real.homes === 7 && real.light && real.sunk[0] > -0.9 && real.sunk[1] < 0.45, JSON.stringify([real.homes, real.light, real.sunk]));
    ok('the sculpted sect gate has all four posts in the ground', real.gate.length === 1 && real.gate[0].every((h) => h > 0.1 && h < 0.7), JSON.stringify(real.gate));
    await t.ctx.route('**/*.glb', (r) => r.fulfill({ body: 'damaged' }));
    await t.page.reload();
    await t.page.waitForSelector('.title', { timeout: 60000 });
    const spare = await stones();
    const plain = await wolves();
    ok('the built-in wolf steps in for a damaged one', !plain.painted && plain.tris > 1000 && plain.jaw > 0.25, JSON.stringify(plain));
    ok('a damaged model file still opens the game', spare.n === 0 && !spare.blade && spare.tea === 0 && spare.gate.length === 0 && spare.homes === 0 && spare.trees.flat().every((v) => v === 0) && spare.solid === real.solid - 8, JSON.stringify(spare));
    return t;
  },

  async saves() {
    const t = await open(PORTRAIT, 'saves');
    const { run, ok, page, wait } = t;
    await t.begin();
    await run(() => { const g = game; g.state.s.realm = 2; g.state.s.stage = 1; g.state.add('stone', 500); g.player.teleport(-150, 98.5); g.sect.found('Kept Sect'); });
    const good = await run(() => { game.keep(); game.state.save(); return JSON.parse(localStorage['ninefold-sky-save']); });
    const load = async (d) => {
      await run((v) => { game.state.save = () => {}; localStorage['ninefold-sky-save'] = v; }, typeof d === 'string' ? d : JSON.stringify(d));
      await page.reload(); await page.waitForSelector('.title', { timeout: 60000 });
      if (!(await page.locator('.go').count())) return null;
      await page.click('.go'); await wait(400);
      return run(() => { for (let i = 0; i < 30; i++) game.step(1 / 30); const s = game.state.s; return { realm: s.realm, stage: s.stage, stone: s.items.stone, name: s.sect.name, x: Math.round(game.player.pos.x), hp: s.hp > 0 }; });
    };
    const a = await load(good);
    ok('a sound save comes back whole', a?.realm === 2 && a.stage === 1 && a.stone === good.items.stone && a.name === 'Kept Sect' && Math.abs(a.x + 150) < 8, JSON.stringify(a));
    const b = await load({ ...good, hp: 'x', qi: null, pos: null, bonds: 7, chests: null, items: { ...good.items, nonsense: 5, ore: -4 } });
    ok('damaged values are repaired, the rest is kept', b?.realm === 2 && b.stone === good.items.stone && b.name === 'Kept Sect' && b.hp, JSON.stringify(b));
    const c = await load({ ...good, realm: 99, stage: 9, sword: 99 });
    ok('impossible ranks are brought back in range', c?.realm === 5 && c.stage === 3, JSON.stringify(c));
    ok('an unreadable save starts a new path', (await load('{oops')) === null);
    // The game says so on the console; that one is expected.
    t.errors = t.errors.filter((e) => !/Save could not be read/.test(e));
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
