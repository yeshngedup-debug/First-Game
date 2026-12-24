import type { Gesture } from '../entities/gestures';
import type { FigureId } from '../entities/figure';
import { TOWN, VILLAGE } from '../world/layout';
import { CLOUD, JADE, MARKET, spot, STALLS, stream, type Put } from '../world/towns';

/** A place on somebody's round: which way they face there, and for how many seconds they stay. Without `stay` it is only a corner. */
export interface Stop {
  x: number;
  z: number;
  turn?: number;
  stay?: number;
  /** Within the four walls of a shop. */
  inside?: boolean;
}
export interface Townsman {
  id: string;
  name: string;
  title: string;
  figure: FigureId;
  /** Their cloth is pale and takes this colour. */
  dye: string;
  size?: number;
  tool?: string;
  /** Carried on the shoulder or the arm, and what is in it. */
  load?: ['yoke' | 'basket', number];
  /** One place, or a round of several. */
  round: Stop[];
  /** After the last place they go on to the first, instead of back the way they came. */
  loop?: boolean;
  /** Metres a second. */
  pace?: number;
  /** What the hands do at a place, over and over. */
  work?: Gesture;
  /** What the arms do on the way. */
  gait?: Gesture;
  /** Has company there: talks with the hands now and then. */
  chats?: boolean;
  /** Sits: how high the seat is. */
  seat?: number;
  /** Sits on the edge of whatever is ahead, with the legs over it. */
  edge?: boolean;
  /** Children run round something: its middle, how far out, and how far behind the first one. */
  ring?: { x: number; z: number; r: number; lag: number };
  /** Rides the punt on the canal. */
  afloat?: boolean;
  /** Goes home at nightfall. */
  home?: boolean;
  /** Called out to whoever passes. */
  hail?: string[];
  /** Said when spoken to, one after the other. */
  lines: string[];
  /** The line in which they tell of a wonder, and which. */
  rumour?: [line: number, wonder: string];
  /** Buys and sells, or finds berths on the ships. */
  trade?: 'goods' | 'passage';
  /** Something warm for a few spirit stones. */
  serves?: { what: string; for: number; say: string; gives?: string };
}

/** A place by a house or a stall: metres to its right and front, and a turn away from the way it faces. */
const by = (town: Put[], piece: string, u: number, v: number, turn = 0, stay?: number, n = 0): Stop => {
  const p = town.filter((q) => q[0] === piece)[n];
  const [x, z] = spot(p, u, v);
  return { x, z, turn: p[3] + turn, stay, inside: piece.startsWith('shop') && v < 3 };
};
/** On one of the four benches round a tea table, looking over it. */
const seat = (town: Put[], n: number, side: number): Stop => {
  const a = side * (Math.PI / 2);
  return by(town, 'teatable', -Math.sin(a) * 0.86, -Math.cos(a) * 0.86, a, undefined, n);
};
/** Behind and before a stall of the market. */
const keeper = (n: number): Stop => ({ ...by([STALLS[n]], STALLS[n][0], 0, -0.62) });
const buyer = (n: number, u = 0.2): Stop => ({ ...by([STALLS[n]], STALLS[n][0], u, 1.85, Math.PI) });
const { PI } = Math;
const v = (x: number, z: number, turn?: number, stay?: number): Stop => ({ x: VILLAGE.x + x, z: VILLAGE.z + z, turn, stay });
const t = (x: number, z: number, turn?: number, stay?: number): Stop => ({ x, z, turn, stay });
/** On the quay, `side` metres from the middle of the canal. */
const quay = (z: number, side: number, turn?: number, stay?: number): Stop => ({ x: stream(z).x + side, z, turn, stay });

const JADE_HOLLOW: Townsman[] = [
  {
    id: 'wen', name: 'Old Wen', title: 'Drinks tea, remembers everything', figure: 'elder', dye: '#8d9079', tool: 'cup', work: 'drink', seat: 0.48, round: [seat(JADE, 0, 0)],
    hail: ['Sit down, the tea is still hot.', 'Another one with a sword. Good, good.'],
    lines: [
      'When I was your age the mountains were taller. Or I was shorter. One of us has changed.',
      'There is a place on the plain, north-east of here, where the wind blows straight up. Jump into it and it carries you, sword or no sword. From isle to isle, if you dare. I dared once, and landed in a goose pond.',
      'They call the first isle First Light. The sun gets there before it gets anywhere. I have been meaning to go back since before you were born.',
    ],
    rumour: [2, 'light'],
  },
  {
    id: 'bo', name: 'Uncle Bo', title: 'A merchant between two ships', figure: 'merchant', dye: '#3f6d72', chats: true, seat: 0.48, round: [seat(JADE, 0, 2)],
    lines: [
      'I buy what I can carry and I sell what I bought. That leaves out most of the good things in life.',
      'If you have cores or tusks to sell, take them down the south road to Cloudharbour. They pay in spirit stones there, and nobody asks what the wolf was called.',
    ],
    rumour: [1, 'harbour'],
  },
  {
    id: 'su', name: 'Madam Su', title: 'Silk of nine provinces', figure: 'maiden', dye: '#7d5a94', work: 'sort', round: [by(JADE, 'shop_silk', 2.05, 2.02)],
    hail: ['Silk! Softer than your bed!', 'That robe has seen some weather.'],
    lines: [
      'Feel that. Spider silk, from the Elderwood. The spider was asked politely.',
      'It comes from the south-west, past the red lilies. The trees there are as wide as this street, and older than the names of things. My cousin went in to measure one and is still walking round it.',
      'Come back when you have founded something. A sect wants banners, and banners want me.',
    ],
    rumour: [1, 'elderwood'],
  },
  {
    id: 'ma', name: 'Auntie Ma', title: 'Noodles, day and night', figure: 'trader', dye: '#c06a4e', tool: 'ladle', work: 'stir', round: [by(JADE, 'shop_noodle', 1.75, 2.1)],
    hail: ['Hot noodles! Sit, eat!', 'You are too thin to fight anything.'],
    lines: [
      'Sit down and eat. Nobody ever reached heaven on an empty stomach. People have tried.',
      'The broth has been on since my grandmother lit the fire. We only ever add to it. Like a sect, but with onions.',
    ],
    serves: { what: 'A bowl of noodles', for: 4, say: 'The bowl is empty before you know it, and nothing hurts any more' },
  },
  {
    id: 'ye', name: 'Doctor Ye', title: 'Healing herbs and cold hands', figure: 'elder', dye: '#6f9a86', work: 'sort', round: [by(JADE, 'shop_heal', -2.2, 2.02)],
    hail: ['Show me your tongue.', 'Wounds, burns, bad dreams!'],
    lines: [
      'Show me your tongue. Hm. Now put it away and stop fighting wolves with it.',
      'In the east there is a tree where ten suns sleep. A leaf of it under the pillow, and you never have a cold morning again. You never have a pillow again either.',
    ],
    rumour: [1, 'suntree'],
    serves: { what: 'A healing pill', for: 24, gives: 'healPill', say: 'Bitter. That is how you know it works' },
  },
  {
    id: 'kang', name: 'Swordsmith Kang', title: 'Blades and charms', figure: 'smith', dye: '#6a5a55', work: 'sort', round: [by(JADE, 'shop_arms', -2.2, 2.02)],
    hail: ['That edge wants a stone.', 'Swords! Charms! No refunds!'],
    lines: [
      'Give it here. ... You have been cutting rocks with this. Do not tell me you have not.',
      'You want to see a sword? Go west, into the stone pillars. There is one standing there a hundred metres high, up to the hilt in the vale. I went to measure it for a scabbard.',
    ],
    rumour: [1, 'titan'],
  },
  {
    id: 'lu', name: 'Mistress Lu', title: 'Tea of the high places', figure: 'maiden', dye: '#4f7f78', work: 'sort', round: [by(JADE, 'shop_tea', -2.2, 2.02)],
    hail: ['Cloud tea, first picking!'],
    lines: [
      'This one grows at the Roof of the World, north of the broken pillar, and up, and up again. Goats pick it. They are very strict.',
      'Drink it slowly. It climbed further than you have.',
    ],
    rumour: [0, 'roof'],
  },
  {
    id: 'tang', name: 'Sister Tang', title: 'Fruit, fresh this morning', figure: 'trader', dye: '#5f8f58', work: 'sort', round: [by(JADE, 'stall_fruit', 0, -0.62)], home: true,
    hail: ['Peaches! First of the year!', 'Do not squeeze it if you do not mean it.'],
    lines: [
      'Peaches, the first of the year. Not the kind that make you immortal. The kind that make you sticky.',
      'The other kind grow in a valley to the north-west, behind a crack in the rock. A fisherman found the way in once, and talked of nothing else until he died.',
    ],
    rumour: [1, 'valley'],
  },
  {
    id: 'deng', name: 'Master Deng', title: 'Maker of lanterns', figure: 'merchant', dye: '#8a4238', work: 'sort', round: [by(JADE, 'stall_light', 0, -0.62)],
    hail: ['Mind the paper!', 'A light for the road?'],
    lines: [
      'Look up after sunset. Half the lights in the sky are mine. The other half are only stars.',
      'On clear nights I see lamps burning higher than any star ought to hang. A whole palace of them, over the plain. Nobody has lived there for an age, and every evening somebody still lights them.',
    ],
    rumour: [1, 'palace'],
  },
  {
    id: 'gao', name: 'Farmer Gao', title: 'Cabbages, mostly', figure: 'farmer', dye: '#5f7f9a', tool: 'hoe', work: 'hoe', round: [v(-24.8, 19.8, PI / 2, 22), v(-24.8, 21.8, -PI / 2, 22)], home: true,
    hail: ['Mind the cabbages.', 'Good earth, this.'],
    lines: [
      'Mind the cabbages. The small ones are shy.',
      'Boars come out of the bamboo at night and eat what I plant. If you meet one with stone tusks, hit it once for me. Hit it twice, then. It is a big boar.',
      'My brother dug a well where the maples end, north-east, by the black ground. It gave water, all right. It gave it to the clouds. Now it does that twice a minute, and he keeps bees.',
    ],
    rumour: [2, 'geysers'],
  },
  {
    id: 'liu', name: 'Porter Liu', title: 'Carries whatever fits on a pole', figure: 'farmer', dye: '#9a7a4a', load: ['yoke', 0], gait: 'carry', pace: 1.35, home: true,
    round: [v(-23.4, 16.2, 0, 7), v(-14.4, 16.4), v(-7.4, 14.8), v(-4.6, 7), v(-3.4, -4), v(-6.6, -18), v(-10.6, -31), v(-15.4, -47), v(-17.4, -57.6, PI, 6)],
    hail: ['Coming through!', 'Mind the baskets!'],
    lines: [
      'I cannot stop for long. If I put it down I have to pick it up again.',
      'Forty years up to the cloud terrace and down again. The steps have not got any fewer, but the view has got better. Go and see. Somebody ought to live up there.',
    ],
  },
  {
    id: 'lan', name: 'Lan', title: 'Shopping, slowly', figure: 'maiden', dye: '#d9b46a', load: ['basket', 1], gait: 'basket', pace: 1.05, home: true, chats: true,
    round: [by(JADE, 'stall_fruit', -0.6, 1.9, PI, 11), v(8.4, 1.2), v(3.4, -1.4), v(-1.4, -4), by(JADE, 'shop_silk', 2.3, 4.5, PI, 12), v(-6.4, -22), by(JADE, 'shop_tea', -2.2, 4.6, PI, 9), v(-4, -12), v(-2.6, -4), by(JADE, 'stall_light', 0.3, 1.9, PI, 10), v(-2.4, -1.6), v(4, 0.2), v(8.6, 1.4)], loop: true,
    lines: [
      'Forgive me, I have counted my change twice and I am one coin too happy.',
      'My sister washes clothes at Mirror Lake. She says if you hold your breath and look down, there are lights on the bottom, and the fish read by them.',
    ],
  },
  {
    id: 'fang', name: 'Sweeper Fang', title: 'Keeps the yard of the inn', figure: 'farmer', dye: '#7b7264', tool: 'broom', work: 'broom', pace: 0.9, home: true,
    round: [by(JADE, 'inn_jade_', 3.4, 6.7, -0.5, 13), by(JADE, 'inn_jade_', 0.6, 7.2, 0.3, 12), by(JADE, 'inn_jade_', -2.8, 6.8, 0.7, 14)],
    lines: [
      'Every morning I sweep up the leaves. Every evening the old tree has an opinion about it.',
      'My master used to say that sweeping is cultivation. He also said it about chopping wood, and carrying water, and his laundry.',
    ],
  },
  {
    id: 'shi', name: 'Watchman Shi', title: 'Keeper of the gate', figure: 'novice', dye: '#ffffff', tool: 'spear', round: [by(JADE, 'gate_jade', 3.72, -1.7, PI)],
    hail: ['Nothing to report.', 'Wolves on the plain. Watch the grass.'],
    lines: [
      'Nothing to report. Twelve years of nothing to report. I am very good at this.',
      'If the bell rings on the cloud terrace, then demons are climbing it. That is the one day you may run in the street.',
      'When this post ends I am going up the Frostjade Range. There is a hot spring in the snow, with a roof, and towels. No gate, and nothing to report.',
    ],
    rumour: [2, 'bath'],
  },
  {
    id: 'bean', name: 'Little Bean', title: 'Going to be a sword immortal', figure: 'child', dye: '#e0a040', pace: 3.1, ring: { x: VILLAGE.x + 16, z: VILLAGE.z + 13, r: 4.35, lag: 0 }, round: [v(16, 8.6)], home: true,
    hail: ['A sword! A real one!', 'You cannot catch me!'],
    lines: [
      'You are a cultivator! Do a flip! ... That was only a jump.',
      'When I grow up I am going to stand on a sword and fly. Mother says I have to finish my rice first. Every time.',
    ],
  },
  {
    id: 'dou', name: 'Dou', title: 'Not scared of anything', figure: 'child', dye: '#c9605a', pace: 3.1, ring: { x: VILLAGE.x + 16, z: VILLAGE.z + 13, r: 4.35, lag: 0.9 }, round: [v(12, 11)], home: true,
    hail: ['Wait for me!', 'Bean cheats!'],
    lines: [
      'Bean says there is a dragon under the sand, all bones, as long as a mountain. Bean says he is not scared. Bean is lying.',
      'It is past the painted hills, where the sun comes up in winter. We are going to go there. After supper.',
    ],
    rumour: [1, 'dragon'],
  },
  {
    id: 'nian', name: 'Nian', title: 'Cannot decide', figure: 'child', dye: '#6f9ac0', chats: true, round: [by(JADE, 'stall_toys', 0.25, 1.75, PI)], home: true,
    lines: ['The tiger or the drum? The tiger is louder. No, the drum is louder. But the tiger has a face.', 'I have two coins. I had three, but I looked at a goat.'],
  },
  {
    id: 'hu', name: 'Grandpa Hu', title: 'Toys, whistles, wisdom', figure: 'elder', dye: '#a5865c', work: 'sort', round: [by(JADE, 'stall_toys', 0, -0.62)], home: true,
    hail: ['Tigers, drums, whistles!', 'For the young, or the young at heart.'],
    lines: [
      'I carve a dragon every week, and every one looks more like my wife. She has begun to notice.',
      'If you go climbing, go north. Eight pillars once held up the sky, and you can still stand at the foot of one. Bring something warm. Bring something to sit on, too.',
    ],
    rumour: [1, 'pillar'],
  },
];

const CLOUDHARBOUR: Townsman[] = [
  {
    id: 'qiao', name: 'Guard Qiao', title: 'Gate of Cloudharbour', figure: 'novice', dye: '#ffffff', tool: 'spear', round: [by(CLOUD, 'gate_cloud', 3.72, -1.7, PI)],
    hail: ['Blades stay sheathed inside.', 'Welcome to Cloudharbour.'],
    lines: ['Blades stay sheathed inside the gate. Flying ones too. The last cultivator who raced the geese over the market paid for nineteen baskets of eggs.', 'If you came for the ships, go straight on until there is no more ground. Then stop.'],
  },
  {
    id: 'meng', name: 'Guard Meng', title: 'Gate of Cloudharbour', figure: 'novice', dye: '#ffffff', tool: 'spear', round: [by(CLOUD, 'gate_cloud', -3.72, -1.7, PI)],
    lines: ['He does the talking. I do the standing.', 'All right, one thing. They say the frozen pagoda north of the plain has a bell on every storey, and all of them stopped in the middle of a note. I think about that a good deal.'],
    rumour: [1, 'pagoda'],
  },
  {
    id: 'rong', name: 'Auntie Rong', title: 'Melons and more melons', figure: 'trader', dye: '#6d8f4a', work: 'sort', trade: 'goods', round: [keeper(0)],
    hail: ['Melons! Sweet as gossip!'],
    lines: ['Melons from the south. Go on, thump it. Gently! It is not an enemy.'],
  },
  {
    id: 'qu', name: 'Fisher Qu', title: 'Fish out of the clouds', figure: 'farmer', dye: '#50788c', work: 'sort', trade: 'goods', round: [keeper(1)], hail: ['Fresh off the clouds!'],
    lines: ['Caught above the clouds, so they are light. I sell by weight, and that is the sorrow of my life.'],
  },
  {
    id: 'yu', name: 'Shopkeeper Yu', title: 'Lanterns and wishes', figure: 'merchant', dye: '#9a4a3c', work: 'sort', trade: 'goods', round: [keeper(2)], hail: ['A lantern for a wish!'],
    lines: ['A lantern for a wish. The wish is free. The lantern is not.', 'Stay until dark. We let them go all together, and for a while you cannot tell where the town ends and the sky begins.'],
  },
  {
    id: 'hai', name: 'Sister Hai', title: 'Fish, and opinions', figure: 'trader', dye: '#4f7f8f', work: 'sort', trade: 'goods', round: [keeper(3)], hail: ['This one is still cross!'],
    lines: ['This one has been looking me in the eye all morning. Please, take it with you.', 'My cousin dives for pearls off the cove. Past the last island, she says, the fish go round and round over one spot, and there are lamps on the bottom. Lamps! She counted the steps up to the door, and then she remembered she has to breathe.'],
    rumour: [1, 'court'],
  },
  {
    id: 'mu', name: 'Grandpa Mu', title: 'Kites and tigers', figure: 'elder', dye: '#8c7b9a', work: 'sort', trade: 'goods', round: [keeper(4)], hail: ['Kites! No bones broken this week!'],
    lines: ['My kites go up and do not come down. That is not a complaint. That is the guarantee.', 'I flew one from the plain once, with a bell on it. Came back with frost and a white petal. There is a garden up there, I tell you.'],
  },
  {
    id: 'geng', name: 'Old Geng', title: 'Radishes', figure: 'farmer', dye: '#8a6a4a', work: 'sort', trade: 'goods', round: [keeper(5)], hail: ['Radishes! Still angry!'],
    lines: ['Radishes! Pulled this morning, still angry.'],
  },
  {
    id: 'cen', name: 'Widow Cen', title: 'Does not trust scales', figure: 'trader', dye: '#a88aa8', chats: true, round: [buyer(0)], home: true,
    lines: ['She says the scales are honest. The scales say nothing at all. I believe the scales.'],
  },
  {
    id: 'pei', name: 'Scholar Pei', title: 'Came for one fish', figure: 'merchant', dye: '#5a6b86', chats: true, round: [buyer(3, -0.4)], home: true,
    lines: ['I came down to buy one fish. That was in the spring. Have you ever tried to leave a conversation with Sister Hai?', 'I meant to be in the Thousand Mile Mountains by now. A boy of eighteen painted them, all of them, on one roll of silk, and I wanted to see whether he left anything out.'],
    rumour: [1, 'azure'],
  },
  {
    id: 'yun', name: 'Miss Yun', title: 'Out for a walk', figure: 'maiden', dye: '#e6c3c9', tool: 'parasol', gait: 'hold', pace: 0.95, loop: true, home: true,
    round: [t(243, 1123), t(246.6, 1139), t(245.6, 1151.4), t(236, 1154.6), t(224, 1151.6), { x: 204, z: 1151.5, turn: 0, stay: 14 }, t(187, 1151.6), quay(1140, -14.6), quay(1124, -14.6, PI / 2, 6), t(186.2, 1116), t(186.2, 1111), t(206, 1111, 0, 8), t(227, 1111), t(238, 1113)],
    hail: ['What a sky today.'],
    lines: ['Stand on top of the moon bridge at dusk and you see the sun go down twice, once in the sky and once in the canal.', 'They say there is a second moon, a stone one, on an isle beside the sky palace. If you look through it, the moon looks back. I should like to be looked at by a moon.'],
    rumour: [1, 'moonrise'],
  },
  {
    id: 'ning', name: 'Clerk Ning', title: 'Reads the notices aloud', figure: 'merchant', dye: '#74808a', chats: true, round: [by(CLOUD, 'notice', -0.55, 1.55, PI - 0.35)], home: true,
    lines: ['Wanted: a strong arm, for the beating of a drum. Payment: thunder. I believe somebody is making fun of me.', 'It gives directions, too. North-east, under the storm that never moves. Signed with a fist.'],
    rumour: [1, 'drum'],
  },
  {
    id: 'bu', name: 'Carter Bu', title: 'Listens to the notices', figure: 'smith', dye: '#a0663c', chats: true, round: [by(CLOUD, 'notice', 0.75, 1.75, PI + 0.55)], home: true,
    lines: ['I cannot read, so he reads it to me, and then I tell him what it means.'],
  },
  {
    id: 'gu', name: 'Merchant Gu', title: 'Bargaining since breakfast', figure: 'merchant', dye: '#4a6a4e', chats: true, round: [quay(1088.6, 14.2, 0.3)], home: true,
    lines: ['He wants forty. I say thirty. We have been saying so since breakfast. It is going very well.'],
  },
  {
    id: 'tie', name: 'Raftsman Tie', title: 'Bargaining since breakfast', figure: 'smith', dye: '#6b6f52', chats: true, round: [quay(1090.1, 14.8, 0.3 + PI)], home: true,
    lines: ['Do not tell him, but I would have taken twenty-five.', 'I float logs down from the bamboo. Once I went the other way, up past the white pools. The water there is as warm as a hand. West, and up. You will smell nothing at all, and that is how you know.'],
    rumour: [1, 'jade'],
  },
  {
    id: 'luo', name: 'Old Captain Luo', title: 'Ashore for good, he says', figure: 'elder', dye: '#6a7f94', tool: 'cup', work: 'drink', seat: 0.48, round: [seat(CLOUD, 0, 1)],
    hail: ['I could tell you a story.'],
    lines: [
      'I sailed past Penglai once, in fog. I waved. Something waved back.',
      'There is a sea beyond the eastern mountains. Real water, the wet kind. Go down in it with a full chest of air and you will see roofs. The Dragon King keeps house down there.',
      'The ships still make the crossing to the isle of the immortals. The fare is wicked, and worth it.',
    ],
    rumour: [1, 'cove'],
  },
  {
    id: 'fei', name: 'Merchant Fei', title: 'Lost his eyebrows', figure: 'merchant', dye: '#7a4f3a', chats: true, seat: 0.48, round: [seat(CLOUD, 0, 3)],
    lines: ['I went to the Nine Fires for the trade in embers. I came back for the trade in eyebrows.', 'North-east, where the night sky is red. You can hear it before you see it. The rivers there are on fire, and they do not mind who is standing in them.'],
    rumour: [1, 'ninefires'],
  },
  {
    id: 'xiu', name: 'Herb-wife Xiu', title: 'Knows what grows where', figure: 'trader', dye: '#6f8a6a', chats: true, seat: 0.48, round: [seat(CLOUD, 1, 0)], home: true,
    lines: ['Spirit herbs like wet feet and quiet company. Look by the lake, early.', 'Where the lilies are red, do not drink what the old woman gives you, however kindly she asks. Or do. You will feel wonderful, and forget why.'],
    rumour: [1, 'springs'],
  },
  {
    id: 'dan', name: 'Woodcutter Dan', title: 'Walks a long way for wood', figure: 'farmer', dye: '#7c5b45', chats: true, seat: 0.48, round: [seat(CLOUD, 1, 2)], home: true,
    lines: ['There is a field in the west with ten thousand swords in it, standing in the ground like a crop that nobody dares bring in.', 'I put my axe down beside them for a moment, to be polite. They let me take it back. It took a while.'],
    rumour: [0, 'tomb'],
  },
  {
    id: 'zhao', name: 'Noodle Zhao', title: 'Three generations of broth', figure: 'smith', dye: '#b0563c', tool: 'ladle', work: 'stir', round: [by(CLOUD, 'shop_noodle', 1.75, 2.1)], hail: ['Noodles! Long ones, for a long life!'],
    lines: ['Long noodles for a long life. For immortality you need a very large bowl.', 'Every full moon a monk buys one bowl and carries it home, far to the south-east, up a cliff that his house is nailed to. He says it is still hot when he gets there. I say a man who trusts a house like that will say anything.'],
    rumour: [1, 'cloister'],
    serves: { what: 'A bowl of noodles', for: 4, say: 'The bowl is empty before you know it, and nothing hurts any more' },
  },
  {
    id: 'qian', name: 'Madam Qian', title: 'Silk by the bolt', figure: 'maiden', dye: '#9a5a7a', work: 'sort', round: [by(CLOUD, 'shop_silk', 2.05, 2.02)],
    hail: ['Silk off the ships!'],
    lines: ['There is a blue I have tried to dye for twenty years. I saw it once, in the desert: a spring in the shape of a new moon, with the sand standing round it and not daring to touch it.', 'I have the red, though. Everybody has the red.'],
    rumour: [0, 'moon'],
  },
  {
    id: 'ren', name: 'Doctor Ren', title: 'Herbs and balms', figure: 'merchant', dye: '#5f7a5a', work: 'sort', round: [by(CLOUD, 'shop_heal', -2.2, 2.02)],
    hail: ['Seasick? Cloudsick? Come in.'],
    lines: ['Ice from the north-west keeps a fever down for a month. The lake there froze in one breath, and at night the sky over it is on fire, green and quite cold. The man who sells it to me never blinks.', 'If you go up with the ships, chew ginger. If you go up on a sword, chew more of it.'],
    rumour: [0, 'aurora'],
    serves: { what: 'A healing pill', for: 24, gives: 'healPill', say: 'Bitter. That is how you know it works' },
  },
  {
    id: 'hong', name: 'Smith Hong', title: 'Works in iron that fell', figure: 'smith', dye: '#7a4a40', work: 'sort', round: [by(CLOUD, 'shop_arms', -2.2, 2.02)],
    hail: ['Star iron! Still warm!'],
    lines: ['Star iron. It falls, I find it, I hit it. The finding is the hard part.', 'There used to be a watch kept on a high isle, beside the sky palace. They wrote down every star that fell, and where. If the book is still there, I would give an arm for it. Not the good arm.'],
    rumour: [1, 'starwatch'],
  },
  {
    id: 'xi', name: 'Rope-maker Xi', title: 'Second bowl', figure: 'merchant', dye: '#8a7a52', chats: true, seat: 0.43, round: [by(CLOUD, 'shop_noodle', -2.2, -0.07)],
    lines: ['Every ship out there hangs on something I twisted. I sleep badly in a high wind.'],
  },
  {
    id: 'mei', name: 'Xiao Mei', title: 'Chasing the wind', figure: 'child', dye: '#d9728a', pace: 3.2, ring: { x: MARKET.x, z: MARKET.z, r: 4.4, lag: 0 }, round: [t(MARKET.x + 4.4, MARKET.z)], home: true,
    hail: ['Faster! Faster!'],
    lines: ['We are chasing the wind. Ah Bao is the wind. He is not very good at it.', 'The big ship bumps against the pier when it sleeps. I heard it snore.'],
  },
  {
    id: 'bao', name: 'Ah Bao', title: 'Is the wind', figure: 'child', dye: '#5fa38c', pace: 3.2, ring: { x: MARKET.x, z: MARKET.z, r: 4.4, lag: 1.05 }, round: [t(MARKET.x, MARKET.z + 4.4)], home: true,
    lines: ['I am the wind. You cannot see me.', 'There is a place where a river falls out of the sky and never lands! Captain Luo said so, and he has a beard.'],
    rumour: [1, 'gorge'],
  },
  {
    id: 'niu', name: 'Big Niu', title: 'Eighty steps, and eighty back', figure: 'farmer', dye: '#4f6f5f', load: ['yoke', 1], gait: 'carry', pace: 1.35,
    round: [quay(1064, 13, PI, 6), quay(1078, 13), quay(1098, 13.4), t(227.4, 1104), t(228, 1111), t(227.4, 1118), quay(1128, 13), quay(1144, 14.6), t(224.6, 1148), t(224.8, 1156), quay(1166, 14.4, 0, 7)],
    hail: ['Mind your head!', 'Heavy load, light heart!'],
    lines: ['Eighty steps down the quay, and eighty back. I count, so that I do not think.'],
  },
  {
    id: 'jiang', name: 'Angler Jiang', title: 'After the cloud carp', figure: 'farmer', dye: '#7d8b93', tool: 'rod', work: 'rod', edge: true, seat: 0.48, round: [t(172, 1196, 0)],
    lines: ['Quiet, please. I am after the cloud carp. My father saw it once. It is as long as this pier, and very polite.', 'Nothing yet. Forty years. But you should see the sunsets.'],
  },
  {
    id: 'chu', name: 'Boatman Chu', title: 'Knows every stone of the canal', figure: 'farmer', dye: '#6d5a48', tool: 'pole', work: 'punt', afloat: true, round: [quay(1080, 0)],
    lines: ['Under this bridge, mind your head. Under the next one, mind the bride. There is always a wedding.'],
  },
  {
    id: 'ou', name: 'Harbour Master Ou', title: 'Every rope and every tide', figure: 'merchant', dye: '#38506e', pace: 0.9, trade: 'passage',
    round: [t(250, 1181, PI / 2, 12), t(250, 1194, PI / 2, 15), t(250, 1206, 0.4, 12)],
    hail: ['Clear the pier for the next ship!'],
    lines: ['Three ships on the wind today. The tide is a west wind, and the water is four hundred metres deep, all of it air.', 'If you want a berth, say so. If you want to look, look. Everybody stands here for a while with their mouth open. It is allowed.', 'The long crossing goes to Penglai, east by north, over the wet kind of sea. Some come back younger. Some do not come back. Both sorts pay in advance.'],
    rumour: [2, 'penglai'],
  },
  {
    id: 'yin', name: 'Sweeper Yin', title: 'Sweeps up after the clouds', figure: 'trader', dye: '#8f8874', tool: 'broom', work: 'broom', pace: 0.9, home: true,
    round: [t(246.4, 1146.6, 0.4, 13), t(249.6, 1150.4, 1.2, 12), t(246.2, 1155.4, -0.3, 14)],
    lines: ['The clouds come in at night and leave everything damp. I have written to them about it.'],
  },
];
export const CAST: Townsman[] = [...JADE_HOLLOW, ...CLOUDHARBOUR];
/** Where the townspeople are, to know from afar whether there is anybody to draw. */
export const TOWNS = [{ x: VILLAGE.x, z: VILLAGE.z }, { x: TOWN.x + 10, z: TOWN.z }];
