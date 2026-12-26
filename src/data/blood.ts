/** What killing another player costs, and what it brings. The game and the server both go by these. */
const MIN = 60_000;
/** So much blood on somebody's hands, and Heaven turns on them. */
export const GUILT = 3;
/** How long everybody can see where they are, how much each further murder adds, and the most it can come to. */
export const [HUNT, MORE, LONGEST] = [10 * MIN, 2 * MIN, 15 * MIN];
/** Time in the world until one murder is forgiven. */
export const FADE = 20 * MIN;
/** After being slain nobody may touch them for so long, unless they strike first. */
export const SHIELD = 3 * MIN;
/** Whoever has been struck may strike back for so long, and whoever began it is fair game for everybody. */
export const ANSWER = MIN;
/** Whoever struck last has done it, if the fall comes within this time. */
export const LAST = 12_000;
/** Whoever leaves the world in the middle of a fight has so long to come back. After that it counts as their death. */
export const FLED = 40_000;
/** From how far a blow can reach somebody. */
export const REACH = 62;
/** The part of the bag that is lost to an ordinary murderer. Whoever Heaven hunts loses all of it. */
export const SHARE = 0.1;
/** No single blow takes more than this part of somebody's health. */
export const MOST = 0.25;

/** How much harder the higher cultivator strikes. `hunted`: 1 if Heaven hunts the one who is struck, -1 if it hunts the one who strikes. Its weight on them takes away what they are ahead. */
export function gap(mine: number, theirs: number, hunted: -1 | 0 | 1 = 0) {
  const k = Math.min(2.5, Math.max(0.4, 1.05 ** (mine - theirs)));
  return hunted > 0 ? Math.max(1, k) : hunted < 0 ? Math.min(1, k) : k;
}
/** Killing somebody a whole realm below weighs twice. */
export const weight = (mine: number, theirs: number) => (mine - theirs >= 4 ? 2 : 1);
