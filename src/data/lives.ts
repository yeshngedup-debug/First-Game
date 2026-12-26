/** Whoever has reached the last realm can let go of all of it and be born again. One gift comes along each time, and the world has not forgotten either. */
export interface Gift {
  id: string;
  name: string;
  say: string;
  icon: string;
}
export const GIFTS: Gift[] = [
  { id: 'eyes', name: 'Old eyes', say: 'You draw in 20% more qi.', icon: 'lotus' },
  { id: 'hands', name: 'Hands that remember', say: 'Attack is 10% higher.', icon: 'sword' },
  { id: 'bones', name: 'Bones laid down twice', say: 'Health is 12% higher.', icon: 'heart' },
  { id: 'river', name: 'A deeper river', say: 'You have 25 more spirit, and it returns 15% faster.', icon: 'orb' },
  { id: 'feet', name: 'Feet that know the road', say: 'You are 10% faster on foot, in the saddle and in the air.', icon: 'feather' },
  { id: 'edge', name: 'The one opening', say: 'Critical strikes come 7% more often.', icon: 'crescent' },
  { id: 'luck', name: 'Owed by heaven', say: 'Everything you defeat leaves a third more behind.', icon: 'gem' },
  { id: 'breath', name: 'One more breath', say: 'Mending pills close half as much again, and are ready two seconds sooner.', icon: 'pill' },
];
export const giftOf = (id: string) => GIFTS.find((g) => g.id === id) ?? null;
export const isGift = (id: unknown): id is string => typeof id === 'string' && !!giftOf(id);
/** From the ninth life on nothing gets any harder. */
export const LIVES = GIFTS.length;
/** How much harder everything hits, and how much less one's own blows do, for each life that lies behind. */
export const harder = (life: number) => 1 + 0.14 * Math.min(LIVES, life);
export const tougher = (life: number) => 1 / (1 + 0.16 * Math.min(LIVES, life));
/** What the strangers of a harder world leave behind. */
export const richer = (life: number) => 1 + 0.12 * Math.min(LIVES, life);
const COUNT = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth'];
export const lifeName = (life: number) => `${COUNT[life] ?? `${life + 1}th`} life`;
