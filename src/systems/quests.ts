import { bus } from '../core/state';
import { ALL_BOSSES, BOSSES, GUARDIANS, PARTNERS, rankOf } from '../data/content';
import { floorLevel } from '../data/tower';
import { BOUTS, colossusOf, LAIR } from '../data/week';
import type { Game } from '../game';
import { HEART, HOME, PAGODA, PILLAR, RING, SHRINES } from '../world/layout';
import { LAMPS, SEAT, STELES } from '../world/courts';
import { SPOTS } from '../world/places';

type Pt = { x: number; z: number } | null;
/** Something other than the story that somebody can follow: a job off the board, or what a companion asked for. */
export interface Errand {
  title: string;
  text: string;
  n?: number;
  got?: number;
  mark: Pt;
}
interface Quest {
  title: string;
  text: string;
  /** Event to count, with an optional match on its first argument. */
  ev?: [name: string, match?: string];
  n?: number;
  /** How much of it is done, where that is not counted by events. */
  got?: (g: Game) => number;
  /** The boss it leads to, so that nobody goes there much too early. */
  boss?: string;
  /** True as soon as the goal is already met. */
  done?: (g: Game) => boolean;
  reward: [string, number][];
  mark: (g: Game) => Pt;
}
const shrine = (id: string) => () => SHRINES.find((s) => s.id === id)!;
const heart = () => ({ x: HOME.x + HEART[0], z: HOME.z + HEART[1] });
export const camp = (kind: string) => (g: Game): Pt => {
  const p = g.player.pos;
  const now = g.state.s.play;
  const c = g.enemies.camps.filter((q) => q.kind === kind && !q.boss && (q.live.some((e) => !e.dead) || now >= q.back));
  const pick = c.length ? c : g.enemies.camps.filter((q) => q.kind === kind && !q.boss);
  return pick.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) + a.lv * 60 - Math.hypot(b.x - p.x, b.z - p.z) - b.lv * 60)[0] ?? null;
};
const boss = (id: string) => () => ALL_BOSSES.find((b) => b.id === id)!;
/** A step that is over once a boss has been beaten. */
const beat = (id: string) => ({ boss: id, done: (g: Game) => id in g.state.s.bosses, mark: boss(id) });
/** The nearest of the four guardians who has not been won over yet. */
const quarter = (g: Game) => {
  const { x, z } = g.player.pos;
  const far = (b: { x: number; z: number }) => Math.hypot(b.x - x, b.z - z);
  return BOSSES.filter((b) => GUARDIANS.some((q) => q.id === b.id) && !g.state.blessed(b.id)).sort((a, b) => far(a) - far(b))[0] ?? null;
};
const deed = (id: string) => (g: Game) => g.state.s.deeds.includes(id);
/** Of several things of one kind: how many are done, and where the nearest of those is that are left. */
const some = (id: string, all: { x: number; z: number }[]) => ({
  n: all.length,
  got: (g: Game) => all.filter((_, i) => g.state.s.deeds.includes(`${id}${i}`)).length,
  done: (g: Game) => all.every((_, i) => g.state.s.deeds.includes(`${id}${i}`)),
  mark: (g: Game) => all.filter((_, i) => !g.state.s.deeds.includes(`${id}${i}`)).sort((a, b) => Math.hypot(a.x - g.player.pos.x, a.z - g.player.pos.z) - Math.hypot(b.x - g.player.pos.x, b.z - g.player.pos.z))[0] ?? null,
});

/** Steps are saved by number. When one is put in or taken out, `MOVED` in core/state.ts must say where the others went. */
export const QUESTS: Quest[] = [
  { title: 'The physician of Jade Hollow', text: 'Speak with Shen Rou by the village well: walk up and press {use}.', done: (g) => !!g.state.s.bonds.shen?.met, reward: [['stone', 10]], mark: () => PARTNERS[0] },
  { title: 'First breath', text: 'Sit down by the village waystone with {sit}. Press {use} as the ring closes to draw qi. Reach the Middle stage.', done: (g) => g.state.level >= 1, reward: [['stone', 10]], mark: shrine('village') },
  { title: 'Teeth in the grass', text: 'Hunt 3 Greywind Wolves on the plain. Strike with {attack}, and step aside with {dodge}.', ev: ['kill', 'wolf'], n: 3, reward: [['stone', 20], ['healPill', 1]], mark: camp('wolf') },
  { title: 'What the hills provide', text: 'Gather 4 spirit herbs with {use}.', ev: ['gather', 'herb'], n: 4, reward: [['stone', 20], ['bamboo', 4]], mark: (g) => g.nodes.find('herb', g.player.pos) },
  { title: 'A place above the clouds', text: 'Found a sect: touch the heart crystal on Cloudrest Terrace, or press {sect} and look for a place anywhere in the world. You can also ask to join one.', done: (g) => g.state.s.sect.founded, reward: [['stone', 30], ['herb', 6]], mark: heart },
  { title: 'Smoke from the first hall', text: 'Open the sect ledger with {sect} and raise the Alchemy Hall.', done: (g) => (g.state.s.sect.lv.alchemy ?? 0) > 0, reward: [['core', 2]], mark: heart },
  { title: 'Ships on the clouds', text: 'Follow the south road from Jade Hollow to Cloudharbour, where the ships are moored to the sky. Sell something at the market.', done: deed('traded'), reward: [['stone', 40], ['healPill', 2]], mark: () => SPOTS.market },
  { title: 'Stone tusks', text: 'Hunt 3 Stonetusk Boars in the Whispering Bamboo. You need 2 tusks.', ev: ['kill', 'boar'], n: 3, done: (g) => g.state.count('foundationPill') > 0 || g.state.s.realm > 0, reward: [['stone', 30], ['core', 2]], mark: camp('boar') },
  { title: 'The Foundation Pill', text: 'Brew a Foundation Pill at the Alchemy Hall: 5 herbs, 4 cores, 2 tusks.', done: (g) => g.state.count('foundationPill') > 0 || g.state.s.realm > 0, reward: [['qiPill', 2]], mark: heart },
  { title: 'Heaven answers', text: 'Fill your qi at Peak stage, then break through with {rise}. Dodge the lightning.', done: (g) => g.state.s.realm > 0, reward: [['stone', 60]], mark: () => null },
  { title: 'Above the weather', text: 'Fly with {fly} to the Isle of First Light and wake its waystone. Look up to climb.', done: (g) => g.state.s.shrines.includes('isle'), reward: [['skyjade', 1], ['stone', 40]], mark: shrine('isle') },
  { title: 'Bathe like an immortal', text: 'Meditate in one of the Jade Pools, on the white hillside west of the Whispering Bamboo.', done: deed('bathed'), reward: [['lotus', 3], ['peach', 1]], mark: shrine('jade') },
  { title: 'The red sky', text: 'Defend the sect heart through a demon invasion. If you are ready now, light the beacon in the sect ledger, {sect}.', done: (g) => g.state.s.invasions > 0, reward: [['ore', 12], ['demon', 2]], mark: heart },
  { title: 'Three slips of paper', text: 'Every morning three jobs hang on the board of your sect. Open the ledger with {sect}, look under Tasks, and finish one of them.', done: (g) => g.state.s.board.days > 0 || g.state.s.board.tasks.some((t) => t.done), reward: [['stone', 60], ['qiPill', 1]], mark: heart },
  { title: 'Not alone', text: 'Win someone over with talk, gifts and favours, then ask them to travel with you.', done: (g) => !!g.state.s.companion || Object.values(g.state.s.bonds).some((b) => b.bonded), reward: [['lotus', 2]], mark: (g) => PARTNERS.find((p) => !g.state.s.bonds[p.id]?.met) ?? PARTNERS[0] },
  { title: 'Something in the egg', text: 'A spirit egg found its way to you when you laid your foundation. Warm it under Bonds, {bonds}, and choose what hatches. It grows with every meal, and one day it will carry you.', done: (g) => Object.keys(g.state.s.beasts).length > 0, reward: [['core', 4], ['herb', 6]], mark: () => null },
  { title: 'A core of gold', text: 'Hunt foxfire in the Maple Hills, brew the Golden Core Pill and break through.', done: (g) => g.state.s.realm > 1, reward: [['stone', 150]], mark: camp('fox') },
  { title: 'What they do not say', text: 'Everybody who travels with you carries a story. Win 20 affinity, speak with them when something is on their mind, and see the first chapter through.', done: (g) => Object.values(g.state.s.bonds).some((b) => b.tale > 0), reward: [['peach', 1], ['stone', 120]], mark: (g) => { const p = g.partners.companion; return p ? { x: p.pos.x, z: p.pos.z } : PARTNERS[0]; } },
  { title: 'The swords remember', text: 'In the far west lies the Tomb of Ten Thousand Swords. Take hold of the one at its heart, and win.', done: deed('tomb'), reward: [['ore', 20], ['stone', 150]], mark: () => SPOTS.tomb },
  { title: 'Two ways to cut', text: 'Each art can be taught one of two ways. Open Path with {dao} and choose for one of yours. The first choice costs nothing.', done: (g) => Object.keys(g.state.s.ways).length > 0, reward: [['ore', 10], ['stone', 200]], mark: () => null },
  { title: 'Twin pendants', text: 'Bring a companion to 80 affinity and offer the jade pendants.', done: (g) => Object.values(g.state.s.bonds).some((b) => b.bonded), reward: [['skyjade', 2]], mark: () => null },
  { title: 'King of the White Peak', text: 'Defeat the ape king at the end of the Frostjade road.', ...beat('ape'), reward: [['stone', 250]] },
  { title: 'The second self', text: 'Form a Nascent Soul.', done: (g) => g.state.s.realm > 2, reward: [['stone', 400]], mark: camp('ape') },
  { title: 'Thunder in the blood', text: 'Beat the drum of the Thunder Marsh, beyond the Emberwaste, and stand through the storm it calls.', done: deed('drum'), reward: [['skyjade', 2], ['stone', 300]], mark: () => SPOTS.drum },
  { title: 'Bells under the ice', text: 'Ring the bells of the Frozen Pagoda in the Frostjade Range, and clear the first 5 floors.', n: 5, got: (g) => Math.min(5, g.state.s.tower), done: (g) => g.state.s.tower >= 5, reward: [['skyjade', 1], ['stone', 400]], mark: () => PAGODA },
  { title: 'Where the sky was broken', text: 'Fly to the top of the Broken Pillar of Heaven, in the far north.', done: deed('summit'), reward: [['skyjade', 5], ['stone', 1200]], mark: () => PILLAR },
  { title: 'Hold still, world', text: 'It will not look like this again. Stop anywhere you like and take a picture with {photo}.', done: deed('photo'), reward: [['peach', 2]], mark: () => null },
  { title: 'What looks back from the water', text: 'Form your soul. The demons beyond the Emberwaste road, the pagoda and the board all pay in qi. The pill is brewed in your Alchemy Hall.', done: (g) => g.state.s.realm > 3, reward: [['stone', 900]], mark: camp('brute') },
  { title: 'Close the rift', text: 'Defeat Rift Sovereign Moyan in the Emberwaste.', ...beat('lord'), reward: [['skyjade', 5], ['stone', 900]] },
  { title: 'A step through nothing', text: 'Break through to Void Refinement. After that, {fly} carries you through space itself.', done: (g) => g.state.s.realm > 4, reward: [['stone', 5000]], mark: () => null },
  { title: 'Three faces, six arms', text: 'The rift is shut, and something older has heard it close. Defeat Luohou, King of the Asuras, at the foot of Nine Fires.', ...beat('asura'), reward: [['riftshard', 6], ['stone', 8000]] },
  { title: 'Four corners of the sky', text: 'Four holy beasts guard the corners of the world: the White Tiger in the west, the Black Tortoise in the north, the Vermilion Bird in the south and the Azure Dragon in the east. Win the respect of all four.', done: (g) => !quarter(g), reward: [['riftshard', 8], ['skyjade', 10], ['stone', 20000]], mark: (g) => quarter(g) },
  { title: 'The ninefold sky', text: 'Four realms are left, and the last tribulation has eighty-one bolts. Become a True Immortal.', done: (g) => g.state.s.realm > 8, reward: [['stone', 50000]], mark: () => null },
  // The second chapter: what is above the ninth sky.
  { title: 'Nobody came to meet you', text: 'Everybody was told that somebody waits at the end. Fly with {fly} above the Frostjade Range, higher than you have ever been, and wake the waystone of the Last Gate.', done: (g) => g.state.s.shrines.includes('upper'), reward: [['skyjade', 6], ['peach', 2]], mark: shrine('upper') },
  { title: 'The gate has a porter', text: 'It was told to let nobody in. Nobody told it when to stop. Defeat the Porter of the Last Gate.', ...beat('lastgate'), reward: [['riftshard', 4], ['stone', 40000]] },
  { title: 'Five lamps for a dark orchard', text: 'North of the gate, and higher, stars hang in the trees like fruit, and all their lamps are out. Light the five at the rim of the Orchard of Fallen Stars.', ...some('up:lamp', LAMPS), reward: [['lotus', 12], ['yinpearl', 8]] },
  { title: 'She who counted the moons', text: 'She was to count until somebody relieved her. By now she fights whoever interrupts. Defeat Changxi in the orchard.', ...beat('stars'), reward: [['riftshard', 6], ['stone', 60000]] },
  { title: 'What the stones say', text: 'The Empty Court lies highest of all. Read the three steles that stand around it.', ...some('up:stele', STELES), reward: [['skyjade', 10]] },
  { title: 'The first to arrive', text: 'He came up before there was a stair, found nobody, and stayed. Defeat Gu Changsheng.', ...beat('first'), reward: [['riftshard', 10], ['stone', 90000]] },
  { title: 'Mend what was broken', text: 'He broke the pillar, so that nobody would come after him to be as lonely as he was. Go to the top of the Broken Pillar of Heaven and set your hand to it.', done: deed('up:pillar'), reward: [['skyjade', 15], ['stone', 120000]], mark: () => PILLAR },
  { title: 'An empty seat', text: 'There is a seat in the Empty Court. It was never taken. Go back up, and see how it feels.', done: deed('up:seat'), reward: [['peach', 5]], mark: () => SEAT },
];
/** The number of the first step of the second chapter. */
export const CHAPTER_TWO = QUESTS.findIndex((q) => q.title === 'Nobody came to meet you');

export class Quests {
  private scan = 0;
  /** The step that has been looked at and was not met yet. */
  private open = -1;
  constructor(private g: Game) {
    for (const ev of ['kill', 'gather'])
      bus.on(ev, (what: string) => {
        const q = this.cur;
        if (!q?.ev || q.ev[0] !== ev || (q.ev[1] && q.ev[1] !== what)) return;
        g.state.s.prog++;
        if (g.state.s.prog >= (q.n ?? 1)) this.finish();
      });
  }
  get cur(): Quest | undefined {
    return QUESTS[this.g.state.s.quest];
  }
  /** What the player goes after: an errand they chose, or else the story. */
  get shown(): Errand | null {
    const { g, cur, errand } = this;
    if (errand) return errand;
    if (!cur) return this.beyond;
    const b = cur.boss && ALL_BOSSES.find((q) => q.id === cur.boss);
    const early = b && g.state.level < b.level - 1;
    return { title: cur.title, text: early ? `${cur.text} Best faced at ${rankOf(b.level)}. Until then hunt, meditate, or see what hangs on the board.` : cur.text, n: cur.n, got: cur.got ? cur.got(g) : g.state.s.prog, mark: cur.mark(g) };
  }
  /** Once the story has been told there is still something every day and every week, and always one more bell. */
  private get beyond(): Errand {
    const { g } = this;
    const { s } = g.state, { week } = g;
    if (week.awake) return { title: colossusOf(week.n).name, text: 'It is awake under the Aurora Ice until the week is out. Everybody who strikes at it has a share in what it leaves.', mark: LAIR };
    if (week.bouts < BOUTS) return { title: 'The Ring of Nine Swords', text: 'Nine bouts, one after another, anew every Monday. The ring floats east of Cloudharbour.', n: BOUTS, got: week.bouts, mark: RING };
    const job = g.board.tasks.findIndex((t) => !t.done);
    if (job >= 0) return { ...g.board.errand(job)!, title: `From the board: ${g.board.errand(job)!.title}` };
    if (g.state.mayReturn) return { title: 'Once more, from the beginning', text: 'Sit down again in the seat of the Empty Court, whenever you are ready to let go of all this.', mark: SEAT };
    const n = s.tower + 1;
    return { title: `Floor ${n} of the Frozen Pagoda`, text: `There is always one more bell. Those who answer this one have reached ${rankOf(floorLevel(n))}.`, mark: PAGODA };
  }
  private get errand() {
    const { g } = this;
    const [what, id] = g.state.s.follow.split(':');
    return what === 'task' ? g.board.errand(Number(id)) : what === 'tale' ? g.tales.errand(id) : null;
  }
  get mark() {
    return this.shown?.mark ?? null;
  }
  /** Follows an errand, or lets go of the one that is followed. */
  follow(id: string) {
    const { s } = this.g.state;
    s.follow = s.follow === id ? '' : id;
  }
  private finish() {
    const { g } = this;
    const q = this.cur;
    if (!q) return;
    for (const [id, n] of q.reward) g.state.add(id, n);
    g.state.s.quest++;
    g.state.s.prog = 0;
    g.audio.play('chest');
    bus.emit('quest', q.title);
    if (g.state.s.quest === CHAPTER_TWO) g.later(7, () => bus.emit('banner', 'The upper heavens', 'There is a ninth sky, and it has a gate in it', 'gold'));
  }
  update(dt: number) {
    this.scan -= dt;
    if (this.scan > 0 || this.g.ui.talking) return;
    this.scan = 0.6;
    // What is done is no longer followed.
    if (this.g.state.s.follow && !this.errand) this.g.state.s.follow = '';
    const { cur, g } = this, { s } = g.state;
    if (!cur?.done?.(g)) return void (this.open = s.quest);
    // In a later life what has long been done is passed over without a word.
    if (s.life && this.open !== s.quest) {
      s.quest++;
      s.prog = this.scan = 0;
    } else this.finish();
  }
}
