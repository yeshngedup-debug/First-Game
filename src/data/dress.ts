/** What people and beasts can be dressed in: colours for the cloth, and things to put on. All of it is only for the eye. */
export interface Dye {
  id: string;
  name: string;
  color: string;
  /** Spirit stones. */
  cost: number;
}
export const DYES: Dye[] = [
  { id: 'ink', name: 'Ink black', color: '#2b2e38', cost: 400 },
  { id: 'indigo', name: 'Harbour indigo', color: '#2f4f9a', cost: 400 },
  { id: 'moss', name: 'Moss green', color: '#4f7a4a', cost: 400 },
  { id: 'rust', name: 'Maple rust', color: '#b0562c', cost: 600 },
  { id: 'peach', name: 'Peach petal', color: '#eba3a8', cost: 900 },
  { id: 'jade', name: 'Pool jade', color: '#2fa08c', cost: 1200 },
  { id: 'violet', name: 'Dusk violet', color: '#6d54b0', cost: 1800 },
  { id: 'cinnabar', name: 'Cinnabar', color: '#b8262c', cost: 2600 },
  { id: 'snow', name: 'First snow', color: '#eef2f4', cost: 4000 },
  { id: 'gold', name: 'Imperial gold', color: '#d9a32c', cost: 9000 },
];
export type Slot = 'head' | 'back' | 'waist';
export interface Finery {
  id: string;
  name: string;
  slot: Slot;
  /** Who can wear it. */
  beast: boolean;
  /** Spirit stones, or how it is come by if no tailor makes it. */
  cost: number;
  earn?: string;
  note: string;
}
export const FINERY: Finery[] = [
  { id: 'hat', name: 'Bamboo hat', slot: 'head', beast: false, cost: 500, note: 'Keeps off rain, sun and conversation.' },
  { id: 'peony', name: 'Peony', slot: 'head', beast: false, cost: 900, note: 'Worn over the ear. It has not noticed yet that it was picked.' },
  { id: 'circlet', name: 'Silver circlet', slot: 'head', beast: false, cost: 3200, note: 'A thin band with one drop of jade.' },
  { id: 'crown', name: 'Jade crown', slot: 'head', beast: false, cost: 14000, note: 'Five points of jade. The neck learns to be straight.' },
  { id: 'laurels', name: 'Crown of nine swords', slot: 'head', beast: false, cost: 0, earn: 'Win nine bouts in one week at the Ring of Nine Swords', note: 'Nine blades as long as a finger. All of them are sharp.' },
  { id: 'scroll', name: 'Scroll case', slot: 'back', beast: false, cost: 700, note: 'What is in it is nobody’s business, and mostly poems.' },
  { id: 'umbrella', name: 'Paper umbrella', slot: 'back', beast: false, cost: 1600, note: 'Oiled paper on forty ribs, carried across the back.' },
  { id: 'halo', name: 'Heaven’s halo', slot: 'back', beast: false, cost: 40000, note: 'A ring of light that follows whoever has stopped looking for it.' },
  { id: 'scale', name: 'Colossus plate', slot: 'back', beast: false, cost: 0, earn: 'Help to bring down a colossus on the Aurora Ice', note: 'A shield’s worth of something that thought it was a mountain.' },
  { id: 'gourd', name: 'Wine gourd', slot: 'waist', beast: false, cost: 300, note: 'It has never been full, and never empty.' },
  { id: 'bell', name: 'Silver bell', slot: 'waist', beast: false, cost: 800, note: 'It rings only when somebody lies.' },
  { id: 'pendant', name: 'Jade pendant', slot: 'waist', beast: false, cost: 2400, note: 'A disc of old jade on a long red tassel.' },
  { id: 'collar', name: 'Bell collar', slot: 'waist', beast: true, cost: 600, note: 'So that you hear it coming. It knows how to walk without a sound all the same.' },
  { id: 'wreath', name: 'Flower wreath', slot: 'waist', beast: true, cost: 1100, note: 'Plaited fresh. Not to be eaten.' },
  { id: 'cloth', name: 'Brocade saddle', slot: 'back', beast: true, cost: 3500, note: 'In whatever colour its cloth is dyed.' },
  { id: 'brow', name: 'Jade brow plate', slot: 'head', beast: true, cost: 5200, note: 'It holds its head a little higher.' },
];
export const dyeOf = (id: string) => DYES.find((d) => d.id === id) ?? null;
export const fineryOf = (id: string) => FINERY.find((f) => f.id === id) ?? null;
export const SLOTS: [Slot, string][] = [['head', 'Head'], ['back', 'Back'], ['waist', 'Waist']];

/** What somebody wears. It travels and is saved as one word: `jade.hat..gourd`, the dye first. */
export interface Dress { dye: string; head: string; back: string; waist: string }
export const plain: Dress = { dye: '', head: '', back: '', waist: '' };
/** Reads that word. Whatever is unknown, or does not belong there, is left out. */
export function dressOf(code: unknown, beast = false): Dress {
  const [dye, ...on] = (typeof code === 'string' ? code.slice(0, 60) : '').split('.');
  const fit = (slot: Slot, id = '') => { const f = fineryOf(id); return f && f.slot === slot && f.beast === beast ? id : ''; };
  return { dye: dyeOf(dye) ? dye : '', head: fit('head', on[0]), back: fit('back', on[1]), waist: fit('waist', on[2]) };
}
export const codeOf = (d: Dress) => (d.dye || d.head || d.back || d.waist ? [d.dye, d.head, d.back, d.waist].join('.') : '');
/** The same word with nothing in it that does not belong. */
export const tidy = (code: unknown, beast = false) => codeOf(dressOf(code, beast));
/** Whether something can be owned: a dye or a thing to wear. */
export const isGarb = (id: unknown): id is string => typeof id === 'string' && !!(dyeOf(id) ?? fineryOf(id));
export const garbCost = (id: string) => (dyeOf(id) ?? fineryOf(id))?.cost ?? 0;
