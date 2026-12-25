// The rules of the shared realm, without a browser: who may come in, talk, team up, marry, teach, duel, trade, and who moves which beasts.
// Most of it runs on a clock of its own, so that a whole evening passes in a moment. The last part goes over real sockets.
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { PROTO, Realm } from '../server/realm.mjs';
import { openRealm } from '../server/realm-link.mjs';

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
wei.say('sect', { k: 'found', name: 'Azure Peak' });
const azure = r.sects.get(r.souls.get(wei.id).sect);
ok(azure?.lv.hall === 1 && wei.last('sect').s.rank === 'master' && wei.last('sect').did === 'found', 'a sect is founded');
bo.clear();
bo.say('sect', { k: 'found', name: 'azure peak' });
ok(!r.souls.get(bo.id).sect && bo.last('mail').items.stone === 60, 'a name is taken once, and the price comes back');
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
  a.say('sect', { k: 'found', name: 'Long Memory' });
  a.say('put', { item: 'ore', n: 2, price: 9 });
  const token = a.last('in').token;
  let twice = '';
  try { new Realm({ file }).close(); } catch (e) { twice = e.message; }
  ok(/locked|busy/i.test(twice), 'no two servers keep the same realm', twice);
  r.close();
  r = new Realm({ file, now: () => time, calm: true });
  const b = await back({ token });
  ok(b.last('in').save?.items.herb === 9 && b.last('in').sect?.name === 'Long Memory' && r.stalls.size === 1 && b.last('in').me.level === 9, 'everything is still there after the server has slept', b.last('in'));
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
