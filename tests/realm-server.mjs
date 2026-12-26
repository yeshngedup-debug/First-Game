// The rules of the shared realm, without a browser: who may come in, talk, team up, marry, teach, duel, trade, and who moves which beasts.
// Most of it runs on a clock of its own, so that a whole evening passes in a moment. The last part goes over real sockets.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { PROTO, Realm } from '../server/realm.mjs';
import { openRealm } from '../server/realm-link.mjs';
import { siteCost } from '../src/data/sects.ts';
import { SKYSEAT } from '../src/data/war.ts';
import { COLOSSI, LAIR, MOST, poolOf, SHARE, weekLeft, weekOf } from '../src/data/week.ts';
import { SECT } from '../src/world/layout.ts';

let bad = 0;
const ok = (yes, what, more = '') => {
  if (!yes) bad++;
  console.log(`  ${yes ? 'ok  ' : 'FAIL'} ${what}${yes ? '' : `  ${more ? JSON.stringify(more).slice(0, 300) : ''}`}`);
};
const part = (t) => console.log(`\n${t}`);

let time = 1_800_000_000_000;
let r = new Realm({ now: () => time, calm: true });
const pass = (sec) => {
  for (let i = 0; i < sec * 10; i++) {
    time += 100;
    r.tick();
  }
};
/** Somebody in the realm, with everything they have heard. */
class Soul {
  heard = [];
  send(s) {
    this.heard.push(JSON.parse(s));
  }
  close() {
    this.shut = true;
  }
  say(t, m = {}) {
    r.hear(this.seat, { t, ...m });
  }
  /** The last thing of a kind they heard since `clear`. */
  last(t, f = () => true) {
    return this.heard.findLast((m) => m.t === t && f(m));
  }
  clear() {
    this.heard = [];
  }
  at(x, z, y = 0) {
    this.say('p', { p: [x, y, z, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0] });
  }
  get id() {
    return this.seat.id;
  }
}
const come = async (name, female = false, save = undefined, word = 'long enough') => {
  const s = new Soul();
  const got = await r.enter(s, { v: PROTO, name, word, make: { female, look: 0, save } });
  s.no = got.no;
  s.seat = got.seat;
  return s;
};
const back = async (m) => {
  const s = new Soul();
  const got = await r.enter(s, { v: PROTO, ...m });
  s.no = got.no;
  s.seat = got.seat;
  return s;
};
/** Asks, and has the other one answer. */
const agree = (a, k, b, yes = true) => {
  b.clear();
  a.say('ask', { k, to: b.id });
  const q = b.last('asked');
  if (q) b.say('answer', { id: q.id, yes });
  return !!q;
};
/** Cloudrest Terrace, and what it takes to found a sect there. */
const old0 = { at: { x: SECT.x, z: SECT.z, h: SECT.h }, rough: 0, paid: { stone: 60 } };
/** A place in the wild, paid for. */
const wild = (x, z, rough = 2) => ({ at: { x, z, h: 50 }, rough, paid: siteCost({ x, z, h: 50 }, rough) });
const strong = (realm, stage = 0) => ({ v: 1, realm, stage, qi: 5, look: 0 });

part('At the gate');
const wei = await come('Wei Long');
ok(wei.seat && wei.last('in').token && wei.last('in').save === null, 'a new soul comes in with nothing yet');
ok((await come('wei long')).no === 'taken', 'a name belongs to one soul, however it is written');
ok((await come('  ')).no === 'name' && (await come('<b>x</b>')).no === 'name', 'a name is letters and digits');
ok((await come('Short', false, undefined, '123')).no === 'short', 'the password has a least length');
ok((await back({ name: 'Wei Long', word: 'not the word' })).no === 'word', 'a wrong password is refused');
ok((await back({ name: 'Nobody', word: 'long enough' })).no === 'unknown', 'an unknown name is told so');
ok((await back({ v: 0, name: 'Wei Long', word: 'long enough' })).no === 'old', 'an old game is told to load again');
ok(!JSON.stringify(r.souls.get(wei.id)).includes('long enough') && !JSON.stringify(wei.heard).includes('salt'), 'the password itself is kept nowhere');
const lan = await come('Lan', true);
ok(wei.last('card')?.c.name === 'Lan' && !wei.last('card').new && wei.last('news').x.includes('Lan'), 'the others hear who has come, and hear it once');
ok(lan.last('in').cards.some((c) => c.name === 'Wei Long'), 'and the newcomer hears who is there');
for (let i = 0; i < 6; i++) await r.enter(new Soul(), { v: PROTO, name: 'Wei Long', word: 'guess number ' + i }, 'far away');
ok((await r.enter(new Soul(), { v: PROTO, name: 'Wei Long', word: 'long enough' }, 'far away')).no === 'wait', 'after six wrong passwords one has to wait');
time += 61_000;
{
  const token = wei.last('in').token;
  const again = await back({ token });
  ok(again.seat && wei.last('no')?.why === 'elsewhere' && wei.shut, 'the same soul from another place takes over its seat');
  ok(lan.last('card').new && lan.last('card').c.id === wei.id, 'the others hear who has come back');
  ok((await back({ token: 'made up' })).no === 'token', 'a made-up key opens nothing');
  wei.seat = again.seat;
  wei.shut = false;
  again.send = (s) => wei.send(s);
}

part('Seeing and hearing');
const [bo, hua] = [await come('Bo'), await come('Hua', true)];
wei.at(0, 0);
lan.at(40, 0);
bo.at(150, 0);
hua.at(1500, 0);
pass(0.2);
ok(wei.last('w').l.some((p) => p[0] === lan.id && p[1] === 40), 'those nearby are seen');
ok(!wei.heard.some((m) => m.t === 'w' && m.l.some((p) => p[0] === hua.id)), 'those far away are not');
lan.at(900, 0);
pass(0.2);
ok(wei.last('w').out.includes(lan.id), 'whoever goes away goes out of sight');
lan.at(40, 0);
pass(0.2);
lan.say('p', { p: null });
pass(0.2);
ok(wei.last('w').out.includes(lan.id) && wei.last('card', (m) => m.c.id === lan.id), 'whoever is back at the title stands nowhere, and still belongs to the realm');
lan.at(40, 0);
wei.say('p', { p: [NaN, 0, 0] });
wei.say('p', { p: Array(14).fill('1') });
ok(r.here.get(wei.id).pose[0] === 0, 'a senseless place is not believed');
for (const s of [wei, lan, bo, hua]) s.clear();
wei.say('say', { c: 'world', x: '  Peace\u202e\n to all  ' });
ok([lan, bo, hua].every((s) => s.last('said')?.x === 'Peace to all'), 'the whole world hears a call, cleaned of tricks', lan.last('said'));
lan.say('say', { c: 'near', x: 'Quietly' });
ok(wei.last('said').x === 'Quietly' && !bo.last('said', (m) => m.x === 'Quietly'), 'words spoken nearby stay nearby');
hua.say('say', { c: 'to', to: bo.id, x: 'For you' });
ok(bo.last('said').x === 'For you' && hua.last('said').toName === 'Bo' && !wei.last('said', (m) => m.x === 'For you'), 'a private word reaches one');
bo.say('shut', { id: hua.id, on: true });
bo.clear();
hua.say('say', { c: 'world', x: 'Hello?' });
hua.say('ask', { k: 'team', to: bo.id });
ok(!bo.last('said') && !bo.last('asked') && hua.last('word').x.startsWith('You have asked'), 'whoever is shut out is not heard, and does not learn of it');
bo.say('shut', { id: hua.id, on: false });
pass(50);
wei.clear();
for (let i = 0; i < 12; i++) wei.say('say', { c: 'world', x: 'spam ' + i });
ok(wei.heard.filter((m) => m.t === 'said').length === 6, 'nobody can flood the world with words');
pass(20);

part('Teams');
ok(agree(wei, 'team', lan) && r.here.get(wei.id).team === r.here.get(lan.id).team, 'two make a team');
agree(lan, 'team', bo);
ok(wei.last('team').all.length === 3 && wei.last('team').lead === wei.id, 'a third joins, and the first leads');
wei.clear();
pass(1);
ok(wei.last('mates').l.length === 2, 'they know where the others are');
wei.say('say', { c: 'team', x: 'This way' });
ok(bo.last('said')?.x === 'This way' && !hua.last('said', (m) => m.x === 'This way'), 'the team has words of its own');
lan.say('kick', { id: bo.id });
ok(r.here.get(bo.id).team, 'only the leader sends people out');
wei.say('kick', { id: bo.id });
ok(!r.here.get(bo.id).team && bo.last('team').all.length === 0, 'the leader can');
wei.say('part', { k: 'team' });
ok(!r.here.get(lan.id).team && !r.teams.size, 'a team of one is no team');
wei.say('ask', { k: 'team', to: hua.id });
pass(50);
ok(hua.last('unask') && wei.last('word').x.includes('did not answer'), 'an unanswered question goes away');

part('Dao partners');
bo.at(2, 0);
wei.clear();
wei.say('ask', { k: 'dao', to: bo.id });
ok(!bo.last('asked', (m) => m.k === 'dao') && wei.last('word').x.includes('a man and a woman'), 'two men cannot be Dao partners');
hua.at(3, 0);
lan.at(1, 0);
lan.clear();
lan.say('ask', { k: 'dao', to: hua.id });
ok(!hua.last('asked', (m) => m.k === 'dao') && lan.last('word').x.includes('a man and a woman'), 'nor can two women');
ok(agree(wei, 'dao', lan, false) && !r.souls.get(wei.id).dao, 'a refusal is a refusal');
agree(wei, 'dao', lan);
ok(r.souls.get(wei.id).dao === lan.id && r.souls.get(lan.id).dao === wei.id && hua.last('news').x.includes('Dao partners'), 'a man and a woman can, and the world hears of it');
hua.clear();
hua.say('ask', { k: 'dao', to: wei.id });
ok(hua.last('word').x.includes('has a Dao partner already'), 'one at a time');
wei.say('part', { k: 'dao' });
ok(!r.souls.get(lan.id).dao && lan.last('mail').x.includes('path of their own'), 'they can part again');
hua.at(400, 0);
wei.say('ask', { k: 'dao', to: hua.id });
ok(wei.last('word').x.includes('Stand before them'), 'it is asked face to face');

part('Master and disciple');
wei.say('save', { s: strong(1) });
ok(wei.last('card', (m) => m.c.id === wei.id).c.level === 4, 'a save tells the realm how strong somebody is');
wei.say('save', { s: { ...strong(1), look: 2, arm: 'spear3' } });
ok(bo.last('card', (m) => m.c.id === wei.id).c.arm === 'spear3' && bo.last('card', (m) => m.c.id === wei.id).c.look === 2, 'and which character and weapon they have chosen');
wei.say('save', { s: { ...strong(1), look: 9, arm: '<b>axe</b>' } });
ok([0, 1, 2, 3].includes(r.souls.get(wei.id).look) && r.souls.get(wei.id).arm === 'spear3', 'but nothing that does not exist');
wei.say('ask', { k: 'pupil', to: bo.id });
bo.say('answer', { id: bo.last('asked').id, yes: true });
ok(r.souls.get(bo.id).master === wei.id && wei.last('pupils').l[0] === 'Bo', 'whoever is a realm above can teach');
bo.say('ask', { k: 'pupil', to: lan.id });
ok(bo.last('word').x.includes('at least one realm above'), 'whoever is not cannot');
wei.clear();
bo.clear();
bo.say('save', { s: strong(1) });
ok(!r.souls.get(bo.id).master && wei.last('mail').items.stone && bo.last('mail').items.qiPill === 3, 'a disciple who has caught up is let go with gifts, and the master rewarded');
bo.say('rose', { realm: 1 });
ok(lan.last('news').x === 'Bo has reached Foundation Establishment', 'the world hears of a new realm', lan.last('news'));

part('Sects');
wei.say('sect', { k: 'found', name: 'Azure Peak', ...old0 });
const azure = r.sects.get(r.souls.get(wei.id).sect);
ok(azure?.lv.hall === 1 && wei.last('sect').s.rank === 'master' && wei.last('sect').did === 'found', 'a sect is founded');
bo.clear();
bo.say('sect', { k: 'found', name: 'azure peak', ...wild(600, -900) });
ok(!r.souls.get(bo.id).sect && bo.last('mail').items.stone === 200, 'a name is taken once, and the price comes back');
bo.say('sect', { k: 'join', id: azure.id });
wei.say('sect', { k: 'yes', id: bo.id });
ok(azure.all[bo.id]?.rank === 'outer' && bo.last('sect').s.name === 'Azure Peak', 'a letter is answered, and there are two');
lan.at(1, 0);
agree(wei, 'sect', lan);
ok(azure.all[lan.id], 'others are invited');
bo.clear();
bo.say('sect', { k: 'build', id: 'quarters', paid: { stone: 50, bamboo: 12 } });
ok(!azure.lv.quarters && bo.last('mail')?.items.stone === 50, 'an outer disciple builds nothing, and keeps what was laid down');
bo.say('sect', { k: 'give', item: 'stone', n: 40 });
bo.say('sect', { k: 'give', item: 'healPill', n: 40 });
bo.say('sect', { k: 'give', item: '__proto__', n: 40 });
ok(azure.chest.stone === 40 && Object.keys(azure.chest).length === 1 && azure.all[bo.id].gave === 40, 'everybody can give to the sect');
wei.say('sect', { k: 'build', id: 'quarters', paid: { stone: 10, bamboo: 12 } });
ok(azure.lv.quarters === 1 && !azure.chest.stone && !azure.chest.bamboo && bo.last('sect').did === 'raise:quarters', 'the master builds from the chest and their own bag', azure);
wei.clear();
wei.say('sect', { k: 'build', id: 'garden', paid: { stone: 1 } });
ok(!azure.lv.garden && wei.last('mail').items.stone === 1, 'nothing is built on credit');
wei.say('sect', { k: 'rank', id: '__proto__', rank: 'master' });
ok({}.rank === undefined && azure.all[wei.id].rank === 'master', 'a rank cannot be given to nothing');
bo.say('sect', { k: 'rank', id: bo.id, rank: 'master' });
ok(azure.all[bo.id].rank === 'outer', 'nobody raises themselves');
wei.say('sect', { k: 'rank', id: bo.id, rank: 'elder' });
bo.say('sect', { k: 'out', id: wei.id });
ok(azure.all[bo.id].rank === 'elder' && azure.all[wei.id], 'an elder cannot send the master away');
bo.say('sect', { k: 'out', id: lan.id });
ok(!azure.all[lan.id] && lan.last('sect').s === null, 'but can send away a disciple');
pass(130);
ok(azure.disciples >= 1 && Object.values(azure.jobs).some(Boolean), 'disciples come by themselves');
lan.say('say', { c: 'sect', x: 'secret?' });
ok(!wei.last('said', (m) => m.x === 'secret?') && lan.last('word').x === 'You have no sect', 'outsiders have no word in it');

part('Jobs off the board, spirit beasts, and the Frozen Pagoda');
{
  const day = Math.floor(time / 86_400_000), was = azure.renown;
  for (let i = 0; i < 5; i++) wei.say('sect', { k: 'task', d: day });
  ok(azure.renown === was + 15 && wei.last('sect').s.renown === was + 15, 'three jobs a day raise the good name of a sect, and no more', azure.renown - was);
  for (const d of [day - 1, day + 9, 'x', null]) wei.say('sect', { k: 'task', d });
  ok(azure.renown === was + 15, 'not for days that are over, or have not come');
  wei.say('sect', { k: 'task', d: day + 1 });
  ok(azure.renown === was + 20, 'where the sun has risen already the next three count', azure.renown - was);
  lan.clear();
  wei.say('save', { s: { ...strong(1), beast: 'wolf', beasts: { wolf: { name: 'Shade', grown: 73.4 } }, tower: 12 } });
  ok(lan.last('card', (m) => m.c.id === wei.id)?.c.beast === 'wolf70', 'the others are shown which beast walks along, and how grown it is', lan.last('card'));
  lan.clear();
  for (const q of [{ beast: 'dragon', beasts: { dragon: { grown: 9 } } }, { beast: '__proto__', beasts: {} }, { beast: 'fox', beasts: { fox: { grown: 'x' } } }, { beast: 'wolf' }]) wei.say('save', { s: { ...strong(1), tower: 12, ...q } });
  ok(!lan.last('card', (m) => m.c.beast), 'but none that does not exist', lan.last('card'));
  bo.say('save', { s: { ...strong(1), tower: 'high' } });
  bo.say('top');
  ok(bo.last('top').tower.length === 1 && bo.last('top').tower[0].name === 'Wei Long' && bo.last('top').tower[0].tower === 12, 'the highest climbers are known by name', bo.last('top').tower);
  // Wei Long rings, and a friend comes after him.
  const g = `t${wei.id}`;
  for (const s of [wei, lan, bo]) s.say('part', { k: 'team' });
  wei.at(0, 0);
  lan.at(1, 0);
  agree(wei, 'team', lan);
  for (const s of [wei, lan, bo]) s.clear();
  lan.say('near', { g: [g] });
  ok(!r.packs.get(g), 'nobody goes up before the bell has rung');
  wei.say('tower', { k: 'start', n: 6 });
  wei.say('near', { g: [g] });
  ok(lan.last('tower')?.k === 'call' && lan.last('tower').n === 6 && lan.last('tower').by === wei.id && !bo.last('tower'), 'the team hears who is climbing, and strangers do not', lan.last('tower'));
  bo.say('near', { g: [g] });
  lan.say('near', { g: [g] });
  ok(r.packs.get(g).who.size === 2 && !r.packs.get(g).who.has(bo.id) && r.packs.get(g).by === wei.id, 'the team may follow, strangers may not');
  lan.say('tower', { k: 'clear', g, n: 6 });
  ok(!wei.last('tower', (m) => m.k === 'clear') && r.climbs.get(wei.id) === 6, 'only whoever moves the beasts can say that a floor is clear');
  wei.say('tower', { k: 'clear', g, n: 6 });
  ok(lan.last('tower', (m) => m.k === 'clear')?.n === 6 && lan.last('tower', (m) => m.k === 'call').n === 7, 'then it is clear for both');
  wei.say('near', { g: [] });
  ok(r.packs.get(g).by === lan.id && r.climbs.has(wei.id), 'if one goes the other climbs on');
  lan.say('tower', { k: 'clear', g, n: 7 });
  ok(wei.last('tower').k === 'call' && wei.last('tower').n === 8, 'and whoever rang the first bell hears how far, and may come back', wei.last('tower'));
  bo.at(0, 1);
  bo.clear();
  agree(wei, 'team', bo);
  ok(bo.last('tower')?.n === 8, 'whoever joins the team in the middle of a climb is told of it', bo.last('tower'));
  bo.say('part', { k: 'team' });
  wei.clear();
  lan.say('near', { g: [] });
  ok(!r.packs.get(g) && !r.climbs.size && wei.last('tower')?.k === 'end', 'and when the last one has gone the bells are still');
  for (const m of [{ k: 'start', n: 0 }, { k: 'start', n: 1e9 }, { k: 'clear', g: 't99', n: 3 }, { k: 'clear', g: null, n: 3 }, {}]) bo.say('tower', m);
  ok(!r.climbs.size, 'senseless bells ring nowhere');
  // Cut off between the bell and the court.
  wei.say('tower', { k: 'start', n: 1 });
  wei.say('tower', { k: 'start', n: 11 });
  ok(r.climbs.get(wei.id) === 11, 'a climb that was cut off does not stand in the way of the next');
  r.climbs.clear();
  for (const s of [wei, lan]) s.say('part', { k: 'team' });
  wei.say('save', { s: strong(1) });
}

part('What begins anew every Monday');
{
  const was = r;
  r = new Realm({ now: () => time, calm: true });
  const [wei, lan, bo] = [await come('Wei Long'), await come('Lan Yue', true), await come('Bo Hai')];
  const w = () => r.week.d, week = w().n, win = (s, n, k = week) => { pass(7); s.say('week', { k: 'bout', w: k, n }); };
  ok(week === weekOf(time) && wei.last('in').week.bouts === 0 && wei.last('in').week.max === poolOf(1), 'everybody is told how the week stands', wei.last('in').week);
  win(wei, 1);
  ok(wei.last('week').w.bouts === 1 && w().ring[wei.id][0] === 1, 'a bout that is won is written down');
  wei.say('week', { k: 'bout', w: week, n: 2 });
  ok(w().ring[wei.id][0] === 1, 'but nobody wins two in the same breath');
  win(wei, 5);
  win(wei, 2, week - 1);
  win(wei, '__proto__');
  ok(w().ring[wei.id][0] === 1, 'and none can be left out, or carried over from last week');
  for (const n of [2, 3]) win(wei, n);
  for (const n of [1, 2, 3]) win(lan, n);
  win(bo, 1);
  bo.say('top');
  ok(bo.last('top').ring.map((q) => [q.name, q.bouts].join()).join(' ') === 'Wei Long,3 Lan Yue,3 Bo Hai,1', 'the ring has a ranking, and whoever was there first stands before those who are level', bo.last('top').ring);
  // The colossus.
  const g = r.week.pack, blow = (s, n) => { pass(1); s.say('week', { k: 'blows', w: week, n }); };
  blow(wei, 20);
  ok(w().hp === w().max, 'nobody strikes the colossus from the other end of the world');
  wei.at(LAIR.x + 20, LAIR.z);
  lan.at(LAIR.x - 20, LAIR.z);
  for (const s of [wei, lan]) s.say('near', { g: [g] });
  ok(r.packs.get(g)?.who.size === 2, 'everybody at the lair stands before the same beast, team or no team', [...(r.packs.get(g)?.who ?? [])]);
  blow(wei, 20);
  ok(w().max - w().hp === 20 && lan.last('titan') === undefined, 'a blow counts');
  pass(2);
  ok(lan.last('titan').hp === Math.round(w().hp) && lan.last('titan').souls === 1, 'and those beside them see it', lan.last('titan'));
  blow(wei, 1e9);
  ok(w().max - w().hp === 20 + MOST, 'but nobody can do more in one breath than anybody could', w().max - w().hp);
  for (const n of [-5, NaN, 'x', null, {}]) blow(wei, n);
  ok(w().max - w().hp === 20 + MOST, 'and nothing heals it');
  for (let i = 0; i < Math.ceil(SHARE / 30); i++) blow(lan, 30);
  bo.at(LAIR.x, LAIR.z + 9);
  blow(bo, 1);
  w().hp = 1;
  for (const s of [wei, lan, bo]) s.clear();
  blow(wei, 5);
  ok(w().felled && wei.last('week').w.felled && wei.last('news').x.includes(COLOSSI[week % COLOSSI.length].name), 'when it falls everybody hears who did it', wei.last('news'));
  const due = (s) => s.last('week').w.owed.filter((q) => q.k === 'titan');
  ok(due(wei).length === 1 && due(lan).length === 1 && !due(bo).length && due(wei)[0].share >= due(lan)[0].share, 'those who had a hand in it have a share, by how much they did', [due(wei), due(lan), due(bo)]);
  blow(lan, 30);
  bo.say('near', { g: [] });
  ok(w().hp <= 0 && !r.open(bo.seat, g), 'and then it is gone until Monday');
  wei.say('week', { k: 'got', what: 'titan', w: week });
  ok(!r.week.tell(wei.id).owed.length && r.week.tell(lan.id).owed.length === 1, 'what has arrived is no longer owed');
  // Monday.
  time += weekLeft(time) - 1000;
  pass(3);
  const rank = (s) => r.week.tell(s.id).owed.find((q) => q.k === 'ring');
  ok(w().n === week + 1 && !w().felled && !Object.keys(w().ring).length && w().hp === w().max, 'on Monday all of it begins anew');
  ok(rank(wei).rank === 1 && rank(wei).n === 3 && rank(lan).rank === 2 && rank(bo).rank === 3 && w().saint.name === 'Wei Long', 'the best of the ring are owed their prizes, and the first is named', [rank(wei), rank(lan), rank(bo), w().saint]);
  ok(r.week.tell(lan.id).owed.length === 2, 'and what was still owed is not forgotten', r.week.tell(lan.id).owed);
  ok(w().max === poolOf(3), 'three who have been here lately wake a stronger one than one alone', w().max);
  // Clothes, titles and lives.
  lan.clear();
  const bare = { v: 1, realm: 0, stage: 0, tower: 0, fate: 0 };
  wei.say('save', { s: { ...bare, dress: { me: 'jade.hat..gourd' }, title: 'ring' } });
  ok(lan.last('card').c.dress === 'jade.hat..gourd' && lan.last('card').c.title === 'ring', 'others see what somebody wears, and the title under their name', lan.last('card'));
  wei.say('save', { s: { ...bare, dress: { me: '<b>.x.__proto__.' }, title: 'king' } });
  ok(lan.last('card').c.dress === '' && lan.last('card').c.title === '', 'but nothing that no tailor ever made');
  wei.say('save', { s: { ...bare, life: 1 } });
  ok(lan.last('card').c.life === 1 && /let go of everything/.test(lan.last('news').x) && /second life/.test(lan.last('news').x), 'whoever begins again is spoken of', lan.last('news'));
  for (const m of [{}, { k: 'bout' }, { k: 'blows', w: 'x' }, { k: 'got' }, { k: '__proto__' }]) bo.say('week', m);
  r.close();
  r = was;
}

part('Demons at the gate of a sect');
wei.at(0, 0);
wei.say('near', { g: [`s${azure.id}`, 'c1'] });
lan.say('near', { g: [`s${azure.id}`] });
ok(!r.packs.get(`s${azure.id}`).who.has(lan.id), 'strangers stay out of it');
wei.say('sect', { k: 'beacon' });
ok(bo.last('war')?.k === 'warn', 'the horns are heard by all of the sect');
pass(21);
ok(bo.last('war').k === 'start' && azure.war.s === 'fight', 'then the demons come');
bo.say('war', { k: 'end', won: false });
ok(azure.war, 'only the one who moves them says how it ends');
const renown = azure.renown;
wei.say('war', { k: 'end', won: true });
ok(!azure.war && azure.wins === 1 && azure.renown === renown + 30 && bo.last('war').won, 'a victory counts for everybody');
wei.say('near', { g: [] });
wei.say('sect', { k: 'beacon' });
azure.jobs.guard = 0;
pass(21 + 62);
ok(!azure.war && azure.broken.quarters, 'with nobody there and no guards a hall is broken');
wei.say('sect', { k: 'leave' });
ok(azure.all[bo.id].rank === 'master', 'when the master leaves the next one leads');
bo.say('sect', { k: 'leave' });
ok(!r.sects.has(azure.id), 'an empty sect is gone');

part('Beasts');
for (const s of [wei, lan, bo]) s.say('near', { g: ['c7'] });
const p = r.packs.get('c7');
ok(p.by === wei.id && lan.last('own').by === wei.id && lan.last('own').n === 3, 'the first one there moves the pack');
bo.clear();
lan.say('m', { g: 'c7', l: [[1, 2, 3]] });
ok(!bo.last('m'), 'nobody else can');
wei.say('m', { g: 'c7', l: [[1, 2, 3]] });
ok(bo.last('m').l[0][2] === 3, 'the others are told how it moves');
wei.clear();
lan.say('hit', { g: 'c7', n: 1, k: 'hurt', a: [12] });
ok(wei.last('hit').by === lan.id && wei.last('hit').a[0] === 12, 'a blow of theirs reaches the one who moves it');
wei.say('fell', { g: 'c7', n: 1, by: [wei.id, lan.id, hua.id], boss: 'The Ape King' });
ok(lan.last('fell').by.length === 2 && hua.last('news').x === 'Wei Long and Lan overcame The Ape King', 'those who fought share the kill', hua.last('news'));
wei.say('away', { on: true });
ok(p.by === lan.id && bo.last('own').by === lan.id, 'whoever looks away hands the pack over');
wei.say('away', { on: false });
for (let i = 0; i < 60; i++) {
  pass(0.1);
  if (p.by !== lan.id) break;
}
ok(p.by !== lan.id, 'and so does whoever falls silent');
r.hear(r.here.get(p.by), { t: 'clear', g: 'c7', sec: 75 });
const late = await come('Late', true);
late.say('near', { g: ['c7'] });
ok(late.last('own').back > 70_000, 'a pack that has been slain is slain for everybody, for a while');
r.riftOpen();
const g = `e${r.rift.id}`;
wei.say('near', { g: [g, 'c7'] });
wei.say('fell', { g, n: 1, by: [wei.id] });
wei.clear();
wei.say('clear', { g });
ok(!r.rift && wei.last('mail').items.stone > 0 && lan.last('news').big, 'whoever closes a rift is thanked');
r.riftOpen();
pass(12 * 60 + 2);
ok(!r.rift, 'a rift nobody closes goes by itself');
wei.say('near', { g: ['e999', 's5', '../x'] });
ok(!r.here.get(wei.id).near.size, 'made-up packs are not opened');

part('Duels, gifts and trade');
wei.at(0, 0);
lan.at(5, 0);
bo.at(8, 0);
ok(agree(wei, 'spar', lan) && lan.last('spar').with === wei.id && lan.last('spar').at[0] === 2.5, 'a duel begins between the two');
lan.clear();
wei.say('spar', { k: 'hit', a: [3] });
ok(lan.last('spar').a[0] === 3, 'its blows reach the other one');
lan.say('spar', { k: 'end' });
ok(wei.last('spar').won && !lan.last('spar').won && r.souls.get(wei.id).wins === 1 && bo.last('said').x.includes('beaten'), 'the loser says so, and those around hear it');
wei.say('give', { to: lan.id, item: 'herb', n: 3 });
ok(lan.last('mail').items.herb === 3, 'a gift arrives');
wei.clear();
wei.say('give', { to: 999, item: 'herb', n: 3 });
ok(wei.last('mail').items.herb === 3, 'a gift to nobody comes back');
wei.say('put', { item: 'tusk', n: 4, price: 100 });
lan.say('stalls');
const stall = lan.last('stalls').l[0];
ok(stall.n === 4 && stall.who === 'Wei Long' && !stall.mine, 'goods lie on the market for all to see');
r.leave(r.here.get(wei.id));
lan.clear();
lan.say('buy', { id: stall.id, item: 'tusk', n: 4, paid: 1 });
ok(lan.last('mail').items.stone === 1 && r.stalls.size === 1, 'the wrong price buys nothing');
lan.say('buy', { id: stall.id, item: 'tusk', n: 4, paid: 100 });
ok(lan.last('mail').items.tusk === 4 && !r.stalls.size, 'the right one does');
const home = await back({ name: 'Wei Long', word: 'long enough' });
ok(home.last('mail').items.stone === 95, 'the seller finds the stones on coming back');
home.say('top');
ok(home.last('top').path[0].level === 4 && home.last('top').duel[0].name === 'Wei Long', 'the realm keeps its rankings');

part('Blood, and the hunt of Heaven');
{
  // Five people far from any town: a killer, a victim, two hunters, and one in the same sect as the killer.
  const [mo, xin, gu, tao, kin] = await Promise.all([come('Mo'), come('Xin', true), come('Gu'), come('Tao', true), come('Kin')]);
  const bag = (n) => ({ stone: 10 * n, herb: n, healPill: 3 });
  const save = (s, level, items = {}, fate = 0) => s.say('save', { s: { v: 1, realm: level >> 2, stage: level & 3, qi: level + 0.5, look: 0, items, fate } });
  const stand = () => [mo, xin, gu, tao, kin].forEach((s, i) => s.at(1000 + i * 4, 1000));
  const kill = (a, b, n = 6) => {
    for (let i = 0; i < n; i++) a.say('blow', { to: b.id, a: [0.2, 0] });
    b.say('slain');
  };
  const doc = (s) => r.souls.get(s.id);
  save(mo, 14, bag(200));
  save(xin, 13, bag(50));
  save(gu, 6, bag(10));
  save(tao, 11, bag(10));
  stand();

  mo.say('sect', { k: 'found', name: 'Red Hand', ...wild(1500, 900) });
  agree(mo, 'sect', kin);
  mo.clear();
  mo.say('blow', { to: kin.id, a: [0.1, 0] });
  ok(!kin.last('blow') && mo.last('word').x.includes('your sect'), 'nobody strikes their own sect');
  mo.at(60, 420);
  xin.at(64, 420);
  mo.say('blow', { to: xin.id, a: [0.1, 0] });
  pass(4);
  mo.say('blow', { to: xin.id, a: [0.1, 0] });
  ok(!xin.last('blow') && mo.last('word').x.includes('Jade Hollow'), 'nor anybody in a town', mo.last('word'));
  mo.at(1000, 1000);
  pass(4);
  mo.say('blow', { to: xin.id, a: [0.1, 0] });
  ok(!xin.last('blow'), 'nor from the other end of the world');
  stand();
  xin.say('away', { on: true });
  mo.say('blow', { to: xin.id, a: [0.1, 0] });
  ok(!xin.last('blow'), 'nor somebody who rests');
  xin.say('away', { on: false });

  mo.say('blow', { to: xin.id, a: [0.1, 2] });
  const first = xin.last('blow');
  ok(first.by === mo.id && Math.abs(first.a[0] - 0.105) < 1e-6 && first.a[1] === 2, 'a blow in the open reaches the other, a little harder from above', first);
  mo.say('blow', { to: xin.id, a: [99, 0] });
  ok(xin.last('blow').a[0] === 0.25, 'and no blow takes more than a quarter');
  ok(xin.last('card', (m) => m.c.id === mo.id).c.wild, 'everybody sees who struck first');
  xin.say('blow', { to: mo.id, a: [-1, 0] });
  ok(mo.last('blow').a[0] === -1, 'a blow can be turned back');
  gu.clear();
  gu.say('slain');
  ok(!gu.last('fate') && !doc(gu).fate, 'whoever falls by themselves loses nothing');

  mo.clear();
  xin.clear();
  kill(mo, xin);
  ok(xin.last('fate').f === 1 && xin.last('fate').lose.stone === 50 && xin.last('fate').lose.herb === 5 && !xin.last('fate').lose.healPill && xin.last('fate').by === 'Mo', 'the slain lose a tenth of what they carry', xin.last('fate'));
  ok(mo.last('mail').items.stone === 50 && doc(mo).sin === 1 && doc(mo).kills === 1 && gu.last('news').x === 'Mo has slain Xin', 'the killer has it, and blood on their hands');
  xin.say('slain');
  ok(doc(mo).kills === 1, 'nobody dies twice of one blow');
  save(xin, 13, bag(50), 0);
  ok(r.shelf.saves.read(xin.id).items.stone === 450, 'what was written down before the fall no longer counts');
  save(xin, 13, bag(45), 1);
  ok(r.shelf.saves.read(xin.id).items.herb === 45, 'what is written down after it does');
  xin.clear();
  pass(4);
  mo.say('blow', { to: xin.id, a: [0.1, 0] });
  ok(!xin.last('blow') && xin.last('card', (m) => m.c.id === xin.id) === undefined && doc(xin).shield, 'Heaven shields the slain for a while');

  pass(61);
  stand();
  xin.say('blow', { to: mo.id, a: [0.1, 0] });
  ok(!doc(xin).shield && gu.last('card', (m) => m.c.id === xin.id).c.wild, 'until they strike themselves');
  kill(mo, xin);
  ok(doc(mo).sin === 1 && gu.last('news').x.includes('who struck first'), 'to strike back is no murder', doc(mo));
  save(xin, 13, bag(40), 2);
  pass(181);
  stand();
  pass(1200);
  ok(!doc(mo).sin && mo.last('word').x.includes('clean'), 'a murder is forgiven in time', doc(mo));

  save(gu, 6, bag(10));
  kill(mo, gu);
  ok(doc(mo).sin === 2 && mo.last('word').x.includes('weak'), 'killing the weak weighs twice');
  ok(!mo.last('marks')?.l.length, 'and Heaven is still patient');
  tao.clear();
  kill(mo, tao);
  ok(doc(mo).mark && tao.last('doom').k === 'begin' && tao.last('doom').id === mo.id && tao.last('news').x.includes('The Heavenly Dao hunts Mo'), 'but not for long: then it hunts the killer');
  pass(1);
  const [id, left, x, , z] = hua.last('marks').l[0];
  ok(id === mo.id && left <= 600_000 && left > 597_000 && x === 1000 && z === 1000, 'and everybody in the world sees where they are', hua.last('marks'));

  mo.clear();
  mo.say('give', { to: kin.id, item: 'stone', n: 5 });
  mo.say('sect', { k: 'give', item: 'stone', n: 6 });
  mo.say('put', { item: 'herb', n: 7, price: 1 });
  ok(mo.heard.filter((m) => m.t === 'mail').map((m) => Object.values(m.items)[0]).join() === '5,6,7' && !r.stalls.size, 'what they carry cannot be brought to safety', mo.heard);
  gu.clear();
  gu.say('ask', { k: 'spar', to: mo.id });
  ok(gu.last('word').x.includes('Heaven'), 'nor can they hide in a duel');
  const was = doc(mo).mark.left;
  mo.say('p', { p: null });
  pass(100);
  ok(doc(mo).mark.left === was && !hua.last('marks').l.length, 'time stands still for whoever leaves the world');
  mo.at(60, 420);
  gu.at(64, 420);
  pass(1);
  gu.clear();
  mo.clear();
  gu.say('blow', { to: mo.id, a: [0.1, 0] });
  ok(mo.last('blow').a[0] === 0.1 && !r.here.get(gu.id).wild, 'a town is no refuge for them, their strength is no shield, and it is no crime', mo.last('blow'));
  mo.say('blow', { to: gu.id, a: [0.1, 0] });
  ok(gu.last('blow').a[0] === 0.1, 'though they may defend themselves, with no more than the strength of the other');
  mo.say('away', { on: true });
  gu.say('blow', { to: mo.id, a: [0.1, 0] });
  ok(mo.heard.filter((m) => m.t === 'blow').length === 2, 'and looking away does not save them');
  mo.say('away', { on: false });

  // Gu does two thirds of the work, and Tao, who strikes last, the rest.
  doc(mo).mark.hits = {};
  tao.at(66, 420);
  [gu, tao, hua, mo].forEach((s) => s.clear());
  save(mo, 14, { stone: 900, herb: 2, voidPill: 1 });
  for (let i = 0; i < 4; i++) gu.say('blow', { to: mo.id, a: [0.1, 0] });
  for (let i = 0; i < 2; i++) tao.say('blow', { to: mo.id, a: [0.1, 0] });
  save(gu, 6, bag(9), 1);
  mo.say('slain');
  ok(gu.last('mail').items.stone === 600 && tao.last('mail').items.stone === 300 && tao.last('mail').items.voidPill === 1, 'the hunters share everything that was carried', [gu.last('mail'), tao.last('mail')]);
  ok(doc(gu).level === 14 && doc(mo).level === 6 && gu.last('fate').level === 14 && gu.last('fate').qi === 14.5 && mo.last('fate').level === 6 && mo.last('fate').heir === 'Gu', 'and the one who did most changes places with the fallen', [doc(gu), doc(mo)]);
  ok(doc(tao).level === 11 && !tao.last('fate'), 'the other keeps their own');
  const [g2, m2] = [r.shelf.saves.read(gu.id), r.shelf.saves.read(mo.id)];
  ok(g2.realm === 3 && g2.stage === 2 && g2.fate === 2 && m2.realm === 1 && m2.stage === 2 && m2.items.stone === 0 && m2.fate === 1, 'both journeys are written down so', [g2, m2]);
  ok(!doc(mo).mark && !doc(mo).sin && hua.last('doom').k === 'slain' && hua.last('doom').heir.name === 'Gu', 'the hunt is over for everybody');
  gu.say('rose', { realm: 3 });
  ok(!hua.last('news', (m) => m.x.startsWith('Gu has reached')), 'and nobody is praised for a realm they took');
  pass(1);
  ok(!hua.last('marks').l.length, 'the light goes out');

  // Whoever is stronger than the hunted takes only the goods.
  pass(8);
  save(mo, 6, bag(10), 1);
  doc(mo).sin = 5;
  r.blood.wrath(doc(mo));
  mo.at(1000, 1000);
  tao.at(1003, 1000);
  tao.clear();
  tao.say('blow', { to: mo.id, a: [0.2, 0] });
  mo.say('slain');
  ok(doc(mo).level === 6 && doc(tao).level === 11 && tao.last('mail').items.stone === 100 && tao.last('doom').heir === null, 'a higher hunter takes the goods and leaves the realm');
  // A hunt that is lived through.
  r.blood.wrath(doc(mo));
  mo.at(1000, 1000);
  pass(601);
  ok(!doc(mo).mark && !doc(mo).sin && tao.last('doom').k === 'over', 'whoever outlives it is clean again');
  // A hunter who is not there to see the end.
  save(kin, 2, bag(1));
  r.blood.wrath(doc(mo));
  mo.say('sect', { k: 'out', id: kin.id });
  kin.at(1002, 1000);
  mo.at(1000, 1000);
  save(mo, 6, bag(10), 2);
  kin.say('blow', { to: mo.id, a: [0.2, 0] });
  r.leave(r.here.get(kin.id));
  mo.say('slain');
  const again = await back({ name: 'Kin', word: 'long enough' });
  ok(again.last('in').save.realm === 1 && again.last('in').fate === 1 && again.last('mail', (m) => m.items.stone === 100) && again.last('mail', (m) => m.x.includes('cultivation of Mo')), 'who dealt the last blow and left finds everything on coming back', again.last('in').save);
  // Closing the window is no way out of a fight, but a broken line is no death.
  pass(181);
  stand();
  save(xin, 5, bag(100), doc(xin).fate);
  tao.say('blow', { to: xin.id, a: [0.1, 0] });
  const [kills, fate] = [doc(tao).kills ?? 0, doc(xin).fate];
  tao.clear();
  r.leave(xin.seat);
  ok(tao.last('word').x.includes('Xin has left in the middle'), 'whoever fights somebody hears that they have left');
  pass(20);
  const xin2 = await back({ name: 'Xin', word: 'long enough' });
  xin2.at(1004, 1000);
  pass(60);
  ok((doc(tao).kills ?? 0) === kills && doc(xin).fate === fate, 'back in time, and nothing is lost');
  tao.say('blow', { to: xin2.id, a: [0.1, 0] });
  r.leave(xin2.seat);
  pass(5);
  const xin3 = await back({ name: 'Xin', word: 'long enough' });
  xin3.say('slain');
  ok(doc(tao).kills === kills + 1 && doc(xin).fate === fate + 1, 'loading the page anew does not wipe the blow away');
  pass(181);
  xin3.at(1004, 1000);
  tao.at(1000, 1000);
  save(xin3, 5, bag(100), fate + 1);
  tao.clear();
  tao.say('blow', { to: xin3.id, a: [0.1, 0] });
  r.leave(xin3.seat);
  pass(41);
  ok(doc(tao).kills === kills + 2 && tao.last('mail').items.stone === 100, 'whoever stays away has fallen', tao.last('mail'));
  pass(60);
  const xin4 = await back({ name: 'Xin', word: 'long enough' });
  ok(xin4.last('in').save.items.stone === 900 && xin4.last('in').fate === fate + 2 && xin4.last('mail', (m) => m.x.includes('Tao has slain you')) && doc(tao).kills === kills + 2, 'and hears of it on coming back, once', xin4.last('in').save);
  for (const m of [{}, { to: mo.id }, { to: mo.id, a: ['x'] }, { to: gu.id, a: [NaN] }, { to: '__proto__', a: [1] }]) tao.say('blow', m);
  ok(true, 'senseless blows harm nobody');
  for (const s of [mo, xin4, gu, tao, again]) r.leave(s.seat);
}

part('Where sects stand');
{
  for (const q of [...r.sects.keys()]) r.sects.delete(q);
  for (const s of r.souls.values()) s.sect = 0;
  const [an, ben, cai, dan, eve] = [await come('An'), await come('Ben'), await come('Cai'), await come('Dan'), await come('Eve')];
  const sect = (s) => r.sects.get(r.souls.get(s.id).sect);
  an.say('sect', { k: 'found', name: 'Red Maple', ...wild(500, 700, 10) });
  pass(2);
  ok(sect(an)?.at.x === 500 && ben.last('lands')?.l.some((q) => q.name === 'Red Maple' && q.at.z === 700), 'a sect stands where its founder wants it, and everybody sees it', sect(an));
  for (const [m, why, what] of [
    [wild(600, 760), 'another sect', 'too near to another sect'], [wild(60, 440), 'town', 'in a village'], [wild(-150, 200), 'Cloudrest', 'beside the old terrace'], [wild(3050, 0), 'world ends', 'over the edge of the world'],
    [{ ...wild(1500, 900), paid: { stone: 200 } }, 'pay', 'without bamboo and ore'], [{ ...wild(1500, 900, 20), paid: siteCost({ x: 1500, z: 900, h: 50 }, 2) }, 'pay', 'on rough land for the price of level land'], [{}, 'place', 'nowhere at all'],
  ]) {
    ben.clear();
    ben.say('sect', { k: 'found', name: 'Blue Heron', ...m });
    ok(!sect(ben) && ben.last('word').x.includes(why) && (!m.paid || ben.last('mail').items.stone === m.paid.stone), `nobody settles ${what}`, ben.last('word'));
  }
  ben.say('sect', { k: 'found', name: 'Blue Heron', ...wild(1500, 900) });
  cai.say('sect', { k: 'found', name: 'White Crane', ...old0 });
  dan.clear();
  dan.say('sect', { k: 'found', name: 'Late Comers', ...old0 });
  ok(sect(cai) && !sect(dan) && dan.last('mail').items.stone === 60, 'only one sect lives on Cloudrest Terrace');
  ben.at(0, 0);
  dan.at(1, 0);
  agree(ben, 'sect', dan);
  dan.clear();
  dan.say('sect', { k: 'settle', ...wild(-1500, 1500) });
  ok(sect(ben).at.x === 1500 && dan.last('word').x.includes('Sect Master'), 'a disciple cannot move the sect');
  sect(ben).lv = { hall: 2, garden: 1 };
  sect(ben).chest = { stone: 900 };
  const dear = siteCost({ x: -1500, z: 1500, h: 50 }, 2, 3);
  ben.say('sect', { k: 'settle', at: { x: -1500, z: 1500, h: 50 }, rough: 2, paid: { bamboo: dear.bamboo, ore: dear.ore } });
  ok(sect(ben).at.x === -1500 && sect(ben).chest.stone === 900 - dear.stone && dear.stone === 275 && sect(ben).lv.garden === 1, 'the master can, with all its halls, and the chest pays', sect(ben));
  // From the days when all sects stood in one place.
  delete sect(an).at;
  delete sect(cai).at;
  sect(cai).renown = 50;
  sect(an).renown = 400;
  r.spread();
  ok(sect(an).at.x === SECT.x && sect(cai).at === null, 'of sects from before, the strongest keeps the terrace and the others look for a place');
  cai.clear();
  cai.say('sect', { k: 'settle', ...wild(1500, 900) });
  ok(sect(cai).at.x === 1500 && cai.last('mail').items.stone === 200, 'the first place costs a homeless sect nothing');

  part('War between sects');
  const [red, blue, crane] = [sect(an), sect(ben), sect(cai)];
  const by = (q) => ({ x: q.at.x, z: q.at.z, y: q.at.h });
  for (const s of [an, ben, cai, dan, eve]) s.at(0, 0);
  red.chest = { stone: 30 };
  blue.chest = { stone: 1000, ore: 9, herb: 3 };
  blue.lv = { hall: 2, garden: 1 };
  blue.renown = 320;
  for (const q of [red, blue, crane]) q.born = time;
  an.clear();
  an.say('siege', { k: 'declare', id: blue.id, paid: 70 });
  ok(!r.wars.all.size && an.last('word').x.includes('young') && an.last('mail').items.stone === 70, 'a young sect is left alone', an.last('word'));
  for (const q of [red, blue, crane]) q.born = time - 1e9;
  dan.say('siege', { k: 'declare', id: red.id, paid: 100 });
  ok(!r.wars.all.size && dan.last('word').x.includes('elders'), 'a disciple declares no wars');
  an.say('siege', { k: 'declare', id: blue.id, paid: 20 });
  ok(!r.wars.all.size && an.last('word').x.includes('100 spirit stones'), 'nor does anybody without paying for it');
  ben.say('p', { p: null });
  dan.say('p', { p: null });
  an.say('siege', { k: 'declare', id: blue.id, paid: 70 });
  ok(!r.wars.all.size && an.last('word').x.includes('Nobody of Blue Heron'), 'nor against a sect that is asleep');
  ben.at(0, 0);
  dan.at(0, 0);
  an.say('siege', { k: 'declare', id: blue.id, paid: 70 });
  ok(r.wars.all.size === 1 && !red.chest.stone && ben.last('siege').k === 'declare' && eve.last('news').x.includes('declared war'), 'a war is declared, and the whole world hears of it');
  cai.say('siege', { k: 'declare', id: blue.id, paid: 100 });
  ok(r.wars.all.size === 1 && cai.last('word').x.includes('at war already'), 'one war at a time');
  ben.say('sect', { k: 'settle', ...wild(-200, 1900) });
  ok(blue.at.x === -1500, 'nobody moves away from a war');
  an.say('siege', { k: 'hit', n: 50 });
  an.at(...Object.values(by(blue)));
  an.say('siege', { k: 'hit', n: 50 });
  an.say('blow', { to: ben.id, a: [0.1, 0] });
  const war = r.wars.of(red.id);
  ok(war.hp === 1 && !ben.last('blow'), 'nobody strikes before the time');
  pass(121);
  ok(war.s === 'battle' && ben.last('wars').l[0].s === 'battle' && an.last('siege').k === 'start', 'after two minutes it begins');
  an.at(0, 0);
  an.say('siege', { k: 'hit', n: 50 });
  ok(war.hp === 1, 'the heart cannot be struck from afar');
  an.at(...Object.values(by(blue)));
  ben.at(blue.at.x + 2, blue.at.z, blue.at.h);
  ben.say('siege', { k: 'hit', n: 50 });
  ok(war.hp === 1, 'nor by its own people');
  an.say('siege', { k: 'hit', n: 60 });
  ok(Math.abs(war.hp - (1 - 60 / war.max)) < 1e-9, 'but by the attackers', war.hp);
  an.say('siege', { k: 'hit', n: 1e9 });
  ok(war.hp >= 1 - 121 / war.max, 'and never faster than anybody could');
  const [sin, kills] = [r.souls.get(an.id).sin ?? 0, r.souls.get(an.id).kills ?? 0];
  const hp = war.hp;
  ben.clear();
  an.clear();
  r.souls.get(ben.id).shield = time + 1e6;
  for (let i = 0; i < 5; i++) an.say('blow', { to: ben.id, a: [0.2, 0] });
  ben.say('slain');
  ok(war.ka === 1 && Math.abs(hp - war.hp - 0.04) < 1e-9 && !ben.last('fate') && (r.souls.get(an.id).sin ?? 0) === sin && (r.souls.get(an.id).kills ?? 0) === kills && !an.last('mail'), 'to fall in a war costs neither goods nor guilt, but moves the heart', war);
  pass(5);
  ben.say('blow', { to: an.id, a: [0.2, 0] });
  an.say('slain');
  ok(war.kb === 1 && Math.abs(war.hp - hp) < 1e-9, 'and the defenders win it back the same way', war);
  const steps = Math.ceil((war.hp * war.max) / 60) + 1;
  for (let i = 0; i < steps && r.wars.all.size; i++) {
    pass(1);
    an.say('siege', { k: 'hit', n: 60 });
  }
  ok(!r.wars.all.size && red.chest.stone === 350 && red.chest.ore === 2 && blue.chest.stone === 750 && blue.broken.garden && red.glory === 1 && red.renown === 440 && blue.renown === 300, 'a broken heart gives a quarter of the chest, the stake back, renown and glory', [red, blue]);
  an.clear();
  an.say('siege', { k: 'declare', id: blue.id, paid: 100 });
  ok(!r.wars.all.size && an.last('word').x.includes('truce'), 'then there is a truce');
  pass(1801);
  ben.say('siege', { k: 'declare', id: red.id, paid: 0 });
  pass(121);
  ok(r.wars.of(red.id)?.s === 'battle', 'and after half an hour the other side may answer');
  pass(601);
  ok(!r.wars.all.size && red.chest.stone === 450 && ben.last('siege').won === false, 'whoever holds out for ten minutes has won, and keeps the stake', red.chest);
  pass(1801);
  ben.say('siege', { k: 'declare', id: red.id, paid: 0 });
  pass(121);
  for (const s of [ben, dan]) s.say('p', { p: null });
  pass(70);
  ok(!r.wars.all.size && red.chest.stone === 550, 'attackers who leave the world have lost', red.chest);
  for (const s of [ben, dan]) s.at(0, 0);

  part('The Sky Palace');
  crane.renown = 100;
  const up = (s) => s.at(SKYSEAT.x + 3, SKYSEAT.z, SKYSEAT.h);
  up(cai);
  cai.say('siege', { k: 'claim' });
  ok(!r.wars.holder && cai.last('word').x.includes('strongest sect. That is Red Maple'), 'it does not open to a weaker sect', cai.last('word'));
  an.at(0, 0);
  an.say('siege', { k: 'claim' });
  ok(!r.wars.holder && an.last('word').x.includes('Stand before'), 'nor to somebody far away');
  up(an);
  an.say('siege', { k: 'claim' });
  pass(2);
  ok(r.wars.holder === red && eve.last('lands').l.find((q) => q.palace)?.name === 'Red Maple' && red.at, 'the strongest sect takes it, and keeps its own ground', r.wars.holder);
  crane.renown = 9000;
  cai.say('siege', { k: 'claim' });
  ok(r.wars.holder === red && cai.last('word').x.includes('Only a war'), 'from then on only a war can take it');
  cai.say('siege', { k: 'declare', id: red.id, paid: 100, palace: true });
  pass(121);
  cai.at(...Object.values(by(red)));
  const w2 = r.wars.of(red.id);
  cai.say('siege', { k: 'hit', n: 60 });
  ok(w2.palace && w2.hp === 1, 'such a war is fought in the palace, not on the ground below');
  up(cai);
  for (let i = 0; i < 60 && r.wars.all.size; i++) {
    pass(1);
    cai.say('siege', { k: 'hit', n: 60 });
  }
  ok(r.wars.holder === crane && !red.palace && !Object.keys(red.broken).length && cai.last('siege').palace, 'whoever wins it moves in');
  cai.say('p', { p: null });
  time += 3 * 24 * 3600_000;
  pass(2);
  ok(!r.wars.holder && eve.last('news').x.includes('three days'), 'after three days without anybody it stands open again');
  for (const m of [{}, { k: 'declare' }, { k: 'declare', id: '__proto__' }, { k: 'hit' }, { k: 'hit', n: 'x' }, { k: 'claim' }]) eve.say('siege', m);
  ok(true, 'senseless calls to war harm nobody');
  for (const s of [an, ben, cai, dan, eve]) r.leave(s.seat);
}

part('An older journey, and what stays');
const old = await come('Old One', false, { v: 1, realm: 3, stage: 2, qi: 1, items: { stone: 5 }, invasions: 2, sect: { founded: true, name: 'Quiet Hall', lv: { hall: 2, garden: 9, nonsense: 3 }, broken: {}, disciples: 50, jobs: { gather: 2 }, renown: 70 } });
const quiet = r.sects.get(r.souls.get(old.id).sect);
ok(old.last('in').save.realm === 3 && quiet.name === 'Quiet Hall' && quiet.lv.garden === 3 && !quiet.lv.nonsense && quiet.disciples === 0 && quiet.renown === 70, 'a journey from before comes along with its sect', quiet);
{
  // The same realm, put away and opened again from its file.
  const dir = mkdtempSync(join(tmpdir(), 'ninefold-realm-'));
  const file = join(dir, 'r.db');
  const was = r;
  r = new Realm({ file, now: () => time, calm: true });
  const a = await come('Keeper', true);
  a.say('save', { s: { ...strong(2, 1), items: { herb: 9 } } });
  a.say('sect', { k: 'found', name: 'Long Memory', ...wild(1500, 900) });
  a.say('put', { item: 'ore', n: 2, price: 9 });
  a.say('week', { k: 'bout', w: r.week.d.n, n: 1 });
  const token = a.last('in').token;
  let twice = '';
  try { new Realm({ file }).close(); } catch (e) { twice = e.message; }
  ok(/locked|busy/i.test(twice), 'no two servers keep the same realm', twice);
  r.close();
  r = new Realm({ file, now: () => time, calm: true });
  const b = await back({ token });
  ok(b.last('in').save?.items.herb === 9 && b.last('in').sect?.name === 'Long Memory' && r.stalls.size === 1 && b.last('in').me.level === 9 && b.last('in').week.bouts === 1, 'everything is still there after the server has slept', b.last('in'));
  const c = await come('Passer-by');
  c.say('sect', { k: 'join', id: b.last('in').sect.id });
  b.say('shut', { id: c.id, on: true });
  c.say('gone', { sure: 'Passer-by' });
  ok(!r.sects.get(b.last('in').sect.id).asks.length && !r.souls.get(b.id).shut.length, 'whoever ends a life leaves no letters behind for the next one of that number');
  b.say('gone', { sure: 'Somebody else' });
  ok(r.souls.size === 1, 'a life is not ended by mistake');
  b.say('gone', { sure: 'Keeper' });
  r.flush();
  ok(!r.souls.size && !r.sects.size && !r.stalls.size && b.shut && !r.db.prepare('select count(*) n from saves').get().n, 'but can be ended, and then nothing is left');
  r.close();
  rmSync(dir, { recursive: true });
  r = was;
}
for (const m of [null, 3, 'x', [], { t: 3 }, { t: 'constructor' }, { t: 'near', g: 5 }, { t: 'm' }, { t: 'hit', g: '__proto__' }, { t: 'sect', k: 'rank' }, { t: 'answer' }, { t: 'save', s: null }, { t: 'part', k: 'pupil' }, { t: 'gone' }]) r.hear(home.seat, m);
ok(true, 'senseless messages harm nobody');
r.close();

part('Over real sockets');
const http = createServer((_, res) => res.end());
const { realm, close } = await openRealm(http, { calm: true });
await new Promise((f) => http.listen(0, '127.0.0.1', f));
const at = `127.0.0.1:${http.address().port}`;
const dial = (origin) => new Promise((done) => {
  const ws = new WebSocket(`ws://${at}/realm`, { origin });
  ws.heard = [];
  ws.on('message', (d) => ws.heard.push(JSON.parse(d)));
  ws.on('open', () => done(ws));
  ws.on('error', () => done(null));
});
const until = async (f) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((q) => setTimeout(q, 20));
  return !!f();
};
ok((await dial('http://elsewhere.test')) === null, 'pages from elsewhere are turned away');
const [x, y] = [await dial(`http://${at}`), await dial(`http://${at}`)];
x.send(JSON.stringify({ t: 'enter', v: PROTO, name: 'Xu', word: 'long enough', make: { female: false, look: 1 } }));
y.send(JSON.stringify({ t: 'enter', v: PROTO, name: 'Yue', word: 'long enough', make: { female: true, look: 0 } }));
ok(await until(() => realm.here.size === 2 && x.heard.some((m) => m.t === 'in') && y.heard.some((m) => m.t === 'in')), 'two come in over the network');
for (const [q, px] of [[x, 1], [y, 9]]) q.send(JSON.stringify({ t: 'p', p: [px, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0] }));
ok(await until(() => x.heard.some((m) => m.t === 'w' && m.l[0]?.[1] === 9) && y.heard.some((m) => m.t === 'w' && m.l[0]?.[1] === 1)), 'and see each other');
ok(x.heard.find((m) => m.t === 'home')?.l.every((u) => /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(u)) ?? true, 'whoever plays on the server itself is told the address for the others');
x.send('{ not a message');
ok(await until(() => y.heard.some((m) => m.t === 'left')) && realm.here.size === 1, 'nonsense closes the line, and only that one');
close();
ok(await until(() => y.readyState === 3), 'when the realm closes everybody is let go');
http.close();
console.log(bad ? `\n${bad} FAILED` : '\nAll passed');
process.exitCode = bad ? 1 : 0;
