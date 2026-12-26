import type { Look } from './humanoid';

/** In the order of HEROES. The colours dress a stand-in if a sculpted file cannot be used. */
export const BROTHERS: Look[] = [
  { female: false, robe: '#e9efe9', trim: '#2f7f7a', inner: '#2b4a52', hair: '#1c1a20', eye: '#3f8f86', style: 'knot', figure: 'cloud' },
  { female: false, robe: '#2c2d35', trim: '#a8863c', inner: '#e8e2d4', hair: '#1a171c', eye: '#8a5a34', style: 'long', figure: 'night' },
  { female: false, robe: '#dcdbe4', trim: '#2a2c38', inner: '#3b4350', hair: '#141822', eye: '#5f7fc4', style: 'tail', figure: 'blade' },
  { female: false, robe: '#2b2b30', trim: '#d08a2c', inner: '#8a3a22', hair: '#1c1614', eye: '#b4761c', style: 'tail', figure: 'tiger' },
];
export const SISTERS: Look[] = [
  { female: true, robe: '#f1ece4', trim: '#b8455a', inner: '#5a2c3c', hair: '#211a1e', eye: '#a0584a', style: 'long', figure: 'sister' },
  { female: true, robe: '#a82c22', trim: '#e0a63c', inner: '#5c1a18', hair: '#1e1210', eye: '#b4481c', style: 'long', figure: 'ember' },
  { female: true, robe: '#2a3054', trim: '#c4cce8', inner: '#1c2040', hair: '#c4c8d8', eye: '#7a78c8', style: 'long', figure: 'moon' },
  { female: true, robe: '#22625c', trim: '#d8942c', inner: '#e8dcc4', hair: '#2e1e18', eye: '#22887c', style: 'tail', figure: 'falcon' },
];
/** How somebody who walks the path looks. */
export const lookOf = (female: boolean, look: number): Look => (female ? SISTERS : BROTHERS)[look] ?? (female ? SISTERS : BROTHERS)[0];
