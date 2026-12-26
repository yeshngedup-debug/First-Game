/** What an art can be taught. Of the two on offer for each art, somebody has one at a time. */
export type Way = 'keen' | 'swift' | 'light' | 'drain' | 'frost' | 'burn' | 'guard' | 'echo' | 'mark' | 'long' | 'crush' | 'mercy' | 'surge';
export const WAYS: Record<Way, { name: string; say: string }> = {
  keen: { name: 'Whetted', say: 'Strikes 30% harder.' },
  swift: { name: 'Quick hand', say: 'Ready again 30% sooner.' },
  light: { name: 'Light breath', say: 'Costs half the spirit.' },
  drain: { name: 'Thirst', say: 'Every enemy it strikes gives back 2% of your health, up to 12%.' },
  frost: { name: 'Cold iron', say: 'Slows whoever it strikes for three seconds.' },
  burn: { name: 'Slow fire', say: 'What it strikes goes on burning, for another third of the damage.' },
  guard: { name: 'Still water', say: 'For four seconds after it, blows hurt you 30% less.' },
  echo: { name: 'Second voice', say: 'One blow in four strikes twice.' },
  mark: { name: 'Open wound', say: 'Whoever it strikes takes 15% more from you for six seconds.' },
  long: { name: 'Long memory', say: 'Lasts half as long again.' },
  crush: { name: 'Giant slayer', say: 'Strikes masters and guardians 45% harder.' },
  mercy: { name: 'Last breath', say: 'Strikes 80% harder once an enemy is below a third of its health.' },
  surge: { name: 'Unsated', say: 'Every enemy it fells makes it ready three seconds sooner.' },
};
/** The two ways each art can go. */
export const PATHS: Record<string, [Way, Way]> = {
  crescent: ['echo', 'swift'], rain: ['keen', 'frost'], lotus: ['mark', 'surge'], array: ['long', 'drain'], palm: ['crush', 'swift'], thunder: ['echo', 'burn'],
  moonsplit: ['keen', 'surge'], whirl: ['drain', 'guard'], shroud: ['long', 'swift'], nightfall: ['mercy', 'swift'], ghosts: ['mark', 'drain'], eclipse: ['crush', 'mercy'],
  fang: ['echo', 'swift'], rising: ['mark', 'guard'], hundred: ['keen', 'drain'], banner: ['long', 'swift'], charge: ['surge', 'burn'], azure: ['crush', 'burn'],
  clap: ['echo', 'frost'], steps: ['surge', 'drain'], bell: ['long', 'light'], stomp: ['keen', 'frost'], fists: ['mercy', 'drain'], descent: ['crush', 'guard'],
  swallows: ['echo', 'swift'], plumstep: ['guard', 'surge'], petals: ['burn', 'drain'], cuts: ['mercy', 'keen'], cross: ['mark', 'light'], shadows: ['crush', 'echo'],
  feathers: ['burn', 'swift'], ring: ['keen', 'guard'], tornado: ['mark', 'burn'], skyfire: ['burn', 'crush'], nirvana: ['swift', 'keen'], phoenix: ['crush', 'surge'],
  moonrings: ['echo', 'drain'], chains: ['mark', 'light'], melody: ['swift', 'light'], echo: ['keen', 'mark'], moonfall: ['crush', 'frost'], river: ['mercy', 'surge'],
  pierce: ['crush', 'swift'], retreat: ['guard', 'surge'], snare: ['mark', 'light'], starrain: ['keen', 'burn'], hunter: ['echo', 'drain'], suns: ['mercy', 'crush'],
  sever: ['mark', 'swift'], dharma: ['long', 'swift'], domain: ['long', 'drain'], heaven: ['crush', 'surge'],
};
/** How many stages after the art itself its two ways open. */
export const AFTER = 3;
/** The first choice is free. After that, a master wants to be paid for making somebody forget. */
export const relearn = (level: number) => Math.round(30 * Math.pow(1.17, level));
