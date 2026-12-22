import { bus } from '../core/state';
import { BOSSES, PARTNERS } from '../data/content';
import type { Game } from '../game';
import { HEART, SECT, SHRINES } from '../world/layout';

type Pt = { x: number; z: number } | null;
interface Quest {
  title: string;
  text: string;
  /** Event to count, with an optional match on its first argument. */
  ev?: [name: string, match?: string];
  n?: number;
  /** True as soon as the goal is already met. */
  done?: (g: Game) => boolean;
  reward: [string, number][];
  mark: (g: Game) => Pt;
}
const shrine = (id: string) => () => SHRINES.find((s) => s.id === id)!;
const heart = () => ({ x: SECT.x + HEART[0], z: SECT.z + HEART[1] });
const camp = (kind: string) => (g: Game): Pt => {
  const p = g.player.pos;
  const now = g.state.s.play;
  const c = g.enemies.camps.filter((q) => q.kind === kind && !q.boss && (q.live.some((e) => !e.dead) || now >= q.back));
  const pick = c.length ? c : g.enemies.camps.filter((q) => q.kind === kind && !q.boss);
  return pick.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) + a.lv * 60 - Math.hypot(b.x - p.x, b.z - p.z) - b.lv * 60)[0] ?? null;
};
const boss = (id: string) => () => BOSSES.find((b) => b.id === id)!;

export const QUESTS: Quest[] = [
  { title: 'The physician of Jade Hollow', text: 'Speak with Shen Rou by the village well.', done: (g) => !!g.state.s.bonds.shen?.met, reward: [['stone', 10]], mark: () => PARTNERS[0] },
  { title: 'First breath', text: 'Meditate at the village waystone. Tap as the ring closes to draw qi. Reach the Middle stage.', done: (g) => g.state.level >= 1, reward: [['stone', 10]], mark: shrine('village') },
  { title: 'Teeth in the grass', text: 'Hunt 3 Greywind Wolves on the plain.', ev: ['kill', 'wolf'], n: 3, reward: [['stone', 20], ['healPill', 1]], mark: camp('wolf') },
  { title: 'What the hills provide', text: 'Gather 4 spirit herbs.', ev: ['gather', 'herb'], n: 4, reward: [['stone', 20], ['bamboo', 4]], mark: (g) => g.nodes.find('herb', g.player.pos) },
  { title: 'A place above the clouds', text: 'Climb to Cloudrest Terrace and found your sect. It costs 60 spirit stones.', done: (g) => g.state.s.sect.founded, reward: [['stone', 30], ['herb', 6]], mark: heart },
  { title: 'Smoke from the first hall', text: 'Open the Sect panel and raise the Alchemy Hall.', done: (g) => (g.state.s.sect.lv.alchemy ?? 0) > 0, reward: [['core', 2]], mark: heart },
  { title: 'Stone tusks', text: 'Hunt 3 Stonetusk Boars in the Whispering Bamboo. You need 2 tusks.', ev: ['kill', 'boar'], n: 3, done: (g) => g.state.count('foundationPill') > 0 || g.state.s.realm > 0, reward: [['stone', 30], ['core', 2]], mark: camp('boar') },
  { title: 'The Foundation Pill', text: 'Brew a Foundation Pill at the Alchemy Hall: 5 herbs, 4 cores, 2 tusks.', done: (g) => g.state.count('foundationPill') > 0 || g.state.s.realm > 0, reward: [['qiPill', 2]], mark: heart },
  { title: 'Heaven answers', text: 'Fill your qi at Peak stage, then break through. Dodge the lightning.', done: (g) => g.state.s.realm > 0, reward: [['stone', 60]], mark: () => null },
  { title: 'Above the weather', text: 'Ride your sword to the Isle of First Light and wake its waystone.', done: (g) => g.state.s.shrines.includes('isle'), reward: [['skyjade', 1], ['stone', 40]], mark: shrine('isle') },
  { title: 'The red sky', text: 'Defend the sect heart through a demon invasion. Light the beacon in the Sect panel if you are ready now.', done: (g) => g.state.s.invasions > 0, reward: [['ore', 12], ['demon', 2]], mark: heart },
  { title: 'Not alone', text: 'Win someone over with talk, gifts and favours, then ask them to travel with you.', done: (g) => !!g.state.s.companion || Object.values(g.state.s.bonds).some((b) => b.bonded), reward: [['lotus', 2]], mark: (g) => PARTNERS.find((p) => !g.state.s.bonds[p.id]?.met) ?? PARTNERS[0] },
  { title: 'A core of gold', text: 'Hunt foxfire in the Maple Hills, brew the Golden Core Pill and break through.', done: (g) => g.state.s.realm > 1, reward: [['stone', 150]], mark: camp('fox') },
  { title: 'Twin pendants', text: 'Bring a companion to 80 affinity and offer the jade pendants.', done: (g) => Object.values(g.state.s.bonds).some((b) => b.bonded), reward: [['skyjade', 2]], mark: () => null },
  { title: 'King of the White Peak', text: 'Defeat the ape king at the end of the Frostjade road.', done: (g) => 'ape' in g.state.s.bosses, reward: [['stone', 250]], mark: boss('ape') },
  { title: 'The second self', text: 'Form a Nascent Soul.', done: (g) => g.state.s.realm > 2, reward: [['stone', 400]], mark: camp('ape') },
  { title: 'Close the rift', text: 'Defeat Rift Sovereign Moyan in the Emberwaste.', done: (g) => 'lord' in g.state.s.bosses, reward: [['skyjade', 5], ['stone', 900]], mark: boss('lord') },
  { title: 'The ninefold sky', text: 'Survive the last tribulation and ascend.', done: (g) => g.state.s.realm > 4, reward: [['stone', 5000]], mark: () => null },
];

export class Quests {
  private scan = 0;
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
  get mark() {
    return this.cur?.mark(this.g) ?? null;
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
  }
  update(dt: number) {
    this.scan -= dt;
    if (this.scan > 0 || this.g.ui.talking) return;
    this.scan = 0.6;
    if (this.cur?.done?.(this.g)) this.finish();
  }
}
