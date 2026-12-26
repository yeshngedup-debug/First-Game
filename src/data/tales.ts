import type { Cost } from './content';

/** What one part of a story asks for. */
export type Errands =
  | { k: 'hunt'; id: string; n: number }
  | { k: 'bring'; cost: Cost }
  /** Somewhere the two go together. What is said there is said by them. */
  | { k: 'go'; x: number; z: number; r: number; say: string[]; picks?: [answer: string, reply: string][] };
export type Step = Errands & { text: string };
export interface Chapter {
  title: string;
  /** How close the two must be, and how strong the player. */
  aff: number;
  level: number;
  /** What the companion says when asked about it, line by line. */
  ask: string[];
  steps: Step[];
  end: string[];
  gift: [string, number][];
}
/** What the last chapter leaves behind, for good. */
export const KEEPSAKES: Record<string, string> = {
  shen: 'Her own pulse book: health 4% higher',
  lin: 'The tassel of her sword: critical chance 2% higher',
  bai: "A whistle cut from Radish's old tusk: spirit 12 higher",
  yan: 'A shard of the first thing he ever broke: attack 4% higher',
};

export const TALES: Record<string, Chapter[]> = {
  shen: [
    {
      title: 'A carrier who does not come', aff: 20, level: 1,
      ask: [
        'There is a man who walks medicine up from the harbour. Six days, every month, for eleven years. He is four days late.',
        'He is not late. He is in a tree. I have sent him food by crane. The wolves below it have not lost interest.',
      ],
      steps: [
        { k: 'hunt', id: 'wolf', n: 4, text: 'Drive the wolves off the south road: hunt 4 Greywind Wolves.' },
        { k: 'bring', cost: { healPill: 2 }, text: 'Bring Shen Rou 2 Mending Pills for the carrier.' },
      ],
      end: [
        'Two cracked ribs, one bruised opinion of himself. He asked who cleared the road. I said a patient of mine.',
        'He said I must be a very good physician. I said no. I have very stubborn patients.',
      ],
      gift: [['stone', 60], ['qiPill', 1]],
    },
    {
      title: 'The patient who walked out', aff: 45, level: 6,
      ask: [
        'You read the list of your injuries when I was out. Do not deny it, you put it back upside down. There is a page at the end without a name.',
        'He was my teacher. I told him he had a year. He thanked me, washed his cup, and was gone in the morning. I would like to give him back his pulse pillow. I know where people go when they leave like that.',
      ],
      steps: [
        {
          k: 'go', x: -560, z: 1056, r: 26, text: 'Travel with Shen Rou to the Bridge of Helplessness, at the Yellow Springs.',
          say: [
            'So this is the bridge. I expected it to be longer.',
            'I used to think he left because I was wrong. I have checked that diagnosis two hundred times. I was not wrong. He left because I was right, and he did not want to watch me be right every day for a year.',
            '...There. On the rail. Somebody will find a use for it. He hated waste.',
          ],
          picks: [
            ['He would be proud of you.', 'He would say my handwriting is a disgrace. ...And then he would be proud. Yes.'],
            ['Say nothing, and stand beside her', 'You are good at this. Most people talk. Hold my sleeve a moment. The planks are wet.'],
          ],
        },
      ],
      end: ['I have started a new page. It has a name on it. The name is mine: slept badly for nine years, now improving.'],
      gift: [['stone', 200], ['lotus', 4], ['qiPill', 2]],
    },
    {
      title: 'What the lily is for', aff: 70, level: 10,
      ask: [
        'My teacher left a recipe unfinished. The last line says only: "ask the lily". I took it for poetry. He did not write poetry.',
        'It is for the marsh fever. Not for a dose of it. For all of it. Every spring I lose two or three. I should like to lose none.',
      ],
      steps: [
        { k: 'bring', cost: { soullily: 2, herb: 10 }, text: 'Bring Shen Rou 2 Soul Lilies from the Yellow Springs, and 10 Spirit Herbs.' },
        {
          k: 'go', x: 44, z: 404, r: 26, text: 'Go with Shen Rou to the well of Jade Hollow, and see whether it works.',
          say: [
            'One spoon in the well bucket. One. If I have the measure wrong, the whole village will sleep until autumn.',
            'I have treated three sect masters and one emperor, and my hand has never shaken. Look at it.',
            '...The Lu child has just asked for a second bowl of rice. Did you hear that? She has not asked for anything in a week.',
          ],
          picks: [
            ['Hold her hand still', 'Oh. That is not a treatment I had written down.'],
            ['You did it, Shen Rou.', 'We did. I shall put it in the book like that. He would have corrected it, and he would have been wrong.'],
          ],
        },
      ],
      end: ['This is my pulse book. Every page of it. You know where your own begins. Keep it: I know it by heart, and I have started to trust you with things that tear.'],
      gift: [['stone', 700], ['peach', 1], ['qiPill', 3]],
    },
  ],
  lin: [
    {
      title: 'The fourth form', aff: 20, level: 3,
      ask: [
        'The fourth form has one cut in it. My master spent nine years on that cut. I have spent four, and it is still only a cut.',
        'She used to say: learn it from something that does not turn aside. You have met boars. Fight them where I can hear it.',
      ],
      steps: [{ k: 'hunt', id: 'boar', n: 4, text: 'Hunt 4 Stonetusk Boars in the Whispering Bamboo. Do not turn aside.' }],
      end: [
        'I listened. On the third one you stopped thinking about your feet. That is what it is. Nobody can teach it, and you did it by accident.',
        'I am not jealous. I am a little jealous.',
      ],
      gift: [['stone', 90], ['ore', 6]],
    },
    {
      title: 'A sword left standing', aff: 45, level: 8,
      ask: [
        'When a master of my school dies, their sword goes west and is left standing among the others. I carried hers there. I did not look at it. I wrote that down as a duty done.',
        'I would like to go and look at it. Not alone. I notice that I have said that out loud.',
      ],
      steps: [
        {
          k: 'go', x: -1150, z: 505, r: 46, text: 'Travel with Lin Yue to the Tomb of Ten Thousand Swords, in the far west.',
          say: [
            'Third row. No rust. She would have been unbearable about that.',
            '...This is not her name on the blade. It is mine. The date is the week I came to her. I was seven. I could not lift it.',
            'She fought with my sword for fourteen years, so that it would be good by the time I was.',
          ],
          picks: [
            ['Then take it. It was always yours.', 'No. It has stood here longer than I have stood anywhere. But I will visit. I will bring you, and it can look at both of us.'],
            ['She was waiting for you to look.', 'She was patient about everything except footwork. ...Give me a moment. There is a great deal of wind here.'],
          ],
        },
      ],
      end: ['I slept until noon today. The heron came and went without me. It seems that is allowed.'],
      gift: [['stone', 300], ['ore', 14], ['skyjade', 1]],
    },
    {
      title: 'The fifth form', aff: 70, level: 13,
      ask: [
        'There is no fifth form. The school has four. I have been told so since I was seven.',
        'Last night I moved, and it was not one of the four. I need it tested against swords that remember everything and forgive nothing. You know which I mean.',
      ],
      steps: [
        { k: 'hunt', id: 'wraith', n: 3, text: 'Defeat 3 Sword Wraiths at the Tomb of Ten Thousand Swords.' },
        {
          k: 'go', x: -262, z: 448, r: 24, text: 'Go back to Mirror Lake with Lin Yue.',
          say: [
            'Stand there. No, closer. It does not work at a distance, that is the whole of it.',
            'The first form is for one sword. So are the others. This one has a gap in it, on the left, wide enough to die through. I could not see why I kept leaving it open.',
            'It is where you stand.',
          ],
          picks: [
            ['Then I had better stand still.', 'You have never once stood still. It allows for that. I built it around you.'],
            ['What is it called?', 'My master named hers after mountains. I was going to call it Loud Footsteps.'],
          ],
        },
      ],
      end: ['Take the tassel off my sword. It is for students who have finished. I have decided that one can finish and still come to practice.'],
      gift: [['stone', 1200], ['skyjade', 2], ['marrow', 6]],
    },
  ],
  bai: [
    {
      title: 'Where is Radish?', aff: 20, level: 2,
      ask: [
        'Have you seen Radish? Big. Bristly. Looks as if he has just remembered something sad. He did not come for breakfast.',
        'The rat says wolves. The other rat says also wolves. They never agree, so I am worried.',
      ],
      steps: [
        { k: 'hunt', id: 'wolf', n: 5, text: 'Hunt 5 Greywind Wolves, until they leave the herd alone.' },
        { k: 'bring', cost: { herb: 6 }, text: 'Bring Bai Zhen 6 Spirit Herbs. Radish will not come out for less.' },
      ],
      end: [
        'He was in a hole. He had dug it himself and then felt foolish. We have all been there.',
        'He ate all six and looked at me as if I had eaten them. That is how you know he is well.',
      ],
      gift: [['stone', 80], ['core', 4]],
    },
    {
      title: 'A door at knee height', aff: 45, level: 7,
      ask: [
        'People ask where I learned to talk to animals. I say: from animals. Then they laugh and I laugh. It is true, though.',
        'I do not remember a house. I remember pink trees, and a doe who snored. There is a valley the cranes talk about. I have never dared to ask them the way. If I ask with you there, I cannot run off afterwards.',
      ],
      steps: [
        {
          k: 'go', x: -850, z: -900, r: 60, text: 'Travel with Bai Zhen to Peach Blossom Valley, north-west beyond the pillars.',
          say: [
            'Oh. It is smaller. No. I am larger. That takes a moment.',
            'Look at this trunk. Down here, at the height of a knee. Somebody has scratched a boy, badly, and a deer, very well. I was always better at deer.',
            'So there was nobody. I used to make up a mother who had lost me on the road. There was only ever a doe. She did not lose me. She kept me.',
          ],
          picks: [
            ['She did well.', 'She did, did she not? I turned out rather tame.'],
            ['Then this is your family house.', 'It is! And I have brought somebody home to it. Nobody tell the ferret, he will want a room.'],
          ],
        },
      ],
      end: ['I left a bowl of salt under that tree. When I woke up it was licked clean. It could have been any deer. I have decided it was not.'],
      gift: [['stone', 260], ['peach', 1], ['core', 6]],
    },
    {
      title: 'What hangs in the Elderwood', aff: 70, level: 14,
      ask: [
        'The birds have stopped coming out of the Elderwood. Not fewer. None. I went to listen, and it was quiet the way a held breath is quiet.',
        'There are bundles in the trees. Some of them move. I do not hate anything that eats, you know that. But they are not eating. They are collecting.',
      ],
      steps: [
        { k: 'hunt', id: 'spider', n: 4, text: 'Hunt 4 Moonsilk Spiders. The Elderwood, far to the south-west, is full of them.' },
        {
          k: 'go', x: -1650, z: 1520, r: 110, text: 'Go into the Elderwood with Bai Zhen and cut down what hangs there.',
          say: [
            'Give me your blade a moment. Slowly. Slowly! He is only a badger, he does not know we are helping.',
            'Forty-one. Two cranes, a fox with a torn ear, and a great many offended badgers. Listen. No, listen: they are all shouting.',
            'I used to sleep under a different tree every night, so that no tree would miss me. That was a stupid way to be careful.',
          ],
          picks: [
            ['Choose one, then. A tree.', 'I have. It is wherever you hang your cloak. It is not strictly a tree.'],
            ['What are they shouting?', 'Mostly your name. They have it wrong. They think you are called Mind-The-Ones-Attached-To-Boars.'],
          ],
        },
      ],
      end: ['Radish has shed the big tusk. He carried it to me himself. I cut a whistle from it. Blow it when you are tired: he is very far away, and he will come anyway, and by then you will feel better.'],
      gift: [['stone', 1300], ['skyjade', 2], ['core', 12]],
    },
  ],
  yan: [
    {
      title: 'Nine exits', aff: 20, level: 4,
      ask: [
        'This hill has nine exits. Since the last new moon, eight of them are watched. Foxes. They carry sparks that never grew in any maple.',
        'Something on the other side would like to know where I sleep. I would rather it did not.',
      ],
      steps: [{ k: 'hunt', id: 'fox', n: 4, text: 'Hunt 4 Maple Foxes in the Crimson Maple Hills, before they carry word.' }],
      end: [
        'Nine again. I counted twice.',
        'You did not ask what they would have told it. Most people ask. Then they step back a little, and think that I do not see.',
      ],
      gift: [['stone', 130], ['foxfire', 3]],
    },
    {
      title: 'The wrong side', aff: 45, level: 11,
      ask: [
        'I tell everybody that I was born on the wrong side of the rift. Nobody has asked what it was like. You are about to. I can hear you breathing in.',
        'I will not tell you here. Come to the waste with me. It is easier to say in a place that already knows.',
      ],
      steps: [
        { k: 'hunt', id: 'imp', n: 5, text: 'Clear the way: defeat 5 Rift Imps in the Emberwaste.' },
        {
          k: 'go', x: 606, z: -150, r: 40, text: 'Travel with Yan Luo to the waystone of the Emberwaste.',
          say: [
            'Here. I came out on my hands. It was raining. I had never seen water fall, and I thought the sky was wounded, and I was sorry for it.',
            'There is no sky there. There is a ceiling, and the ceiling watches. They make you for one thing. I was made to hold the door.',
            'I held it. Eleven of us went through before I understood that nobody would ever hold it for me. So I let go, and fell on this side.',
          ],
          picks: [
            ['I would have held it.', '...I know. That is the difficult thing about you.'],
            ['And the rain?', 'I stood in it until I was ill. The physician in your village has an entire page about it.'],
          ],
        },
      ],
      end: ['I slept last night without counting. I woke up angry about it, and then I was not.'],
      gift: [['stone', 420], ['demon', 5], ['skyjade', 1]],
    },
    {
      title: 'Say my name', aff: 70, level: 15,
      ask: [
        'It has begun to call. Not with words. It is a pull, as when you stand too near an edge. The ones who carry the call are men who sold their names for it.',
        'Break them. And if I should start walking east at night and do not answer, you know what I asked of you.',
      ],
      steps: [
        { k: 'hunt', id: 'cultivator', n: 4, text: 'Defeat 4 Demon Cultivators in the Emberwaste, who carry the call.' },
        {
          k: 'go', x: 44, z: 404, r: 26, text: 'Yan Luo wants to be among people tonight. Go with him to Jade Hollow.',
          say: [
            'Do not go far. It is loud today. There are four exits in this square, and I am looking at none of them. You see how I try.',
            'That boy by the well. He has something in his hand. I know that arm. I have seen that arm in every village since I fell. Let him. It does not hurt.',
            '...It is a peach. He threw me a peach.',
          ],
          picks: [
            ['Yan Luo. Yan Luo!', 'I hear you. I heard you the first time. Say it once more anyway.'],
            ['Catch the next one.', 'There is a next one? ...There are four children, and they have a basket. We may have to retreat.'],
          ],
        },
      ],
      end: ['It has stopped. I think it called, and found that somebody already lived here. Take this. It is the first thing I broke on this side, a stone from the edge of the rift. I will not need to hold on to it.'],
      gift: [['stone', 1600], ['riftshard', 1], ['skyjade', 2]],
    },
  ],
};
