import type { ActName } from '../entities/humanoid';

/** What a player tells the realm about their own body, a dozen times a second: fourteen numbers. The server keeps the same order in `POSE`. */
export const [X, Y, Z, YAW, MODE, SPEED, VY, HP, ACT, TURN, T, DUR, AIM, FLAGS] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export const MODES = ['ground', 'air', 'glide', 'fly', 'void', 'sit', 'swim', 'dead'] as const;
export type Stance = (typeof MODES)[number];
/** Only ever add to the end: the number of a movement is what travels. */
export const ACTS: (ActName | '')[] = [
  '', 'slash1', 'slash2', 'slash3', 'slash4', 'slash5', 'cast', 'raise', 'dodge', 'hurt', 'sweep', 'summon', 'bloom', 'seal', 'press', 'call', 'rend', 'pray', 'plant', 'cleave', 'guard', 'parry', 'stoop', 'bow', 'wave', 'pluck', 'hew', 'knock', 'reach', 'coax', 'unlid',
];
/** Things that last: the sword drawn, heaven's lightning, the golden body, the sword domain, the guardian swords, out of the world for a moment, lying in the water, the quick stroke, a blade meant for players too, slain by one of them, on the back of a beast. */
export const DRAWN = 1, STORM = 2, DHARMA = 4, DOMAIN = 8, RING = 16, GONE = 32, LYING = 64, QUICK = 128, WRATH = 256, SLAIN = 512, RIDE = 1024;

/** Two places behind the point are plenty, and keep the message short. */
export const short = (v: number) => Math.round(v * 100) / 100;
