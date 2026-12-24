import type { Act, Pair } from './keys';

/** How this player likes the game set up. Kept apart from the journey, so starting over does not touch it. */
export interface Settings {
  /** -1 lets the game choose, else a tier from low (0) to ultra (3). */
  quality: number;
  /** Size of the signs and letters on screen. */
  size: number;
  lessons: boolean;
  music: number;
  sound: number;
  sens: number;
  invert: boolean;
  /** How far the view turns for a swipe on the phone. */
  phone: number;
  keys: Partial<Record<Act, Pair>>;
  /** How often each thing has been done, so its hint can retire. */
  used: Record<string, number>;
}
const KEY = 'ninefold-settings';
const fresh = (): Settings => ({ quality: -1, size: 1, lessons: true, music: 0.7, sound: 0.9, sens: 1, invert: false, phone: 1, keys: {}, used: {} });
const num = (v: unknown, or: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);

/** `old` is what earlier versions kept inside the saved journey. */
export function loadSettings(old?: Partial<Settings>): Settings {
  const f = fresh();
  let d: Partial<Settings> = old ?? {};
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) d = (JSON.parse(raw) as Partial<Settings> | null) ?? {};
  } catch (e) {
    console.warn('Settings could not be read; using the usual ones.', e);
  }
  const pair = (v: unknown): v is Pair => Array.isArray(v) && v.length === 2 && v.every((q) => typeof q === 'string');
  return {
    quality: Math.round(num(d.quality, f.quality, -1, 3)),
    size: num(d.size, f.size, 0.7, 1.5),
    lessons: d.lessons !== false,
    music: num(d.music, f.music, 0, 1),
    sound: num(d.sound, f.sound, 0, 1),
    sens: num(d.sens, f.sens, 0.2, 3),
    invert: !!d.invert,
    phone: num(d.phone, f.phone, 0.2, 3),
    keys: Object.fromEntries(Object.entries(d.keys ?? {}).filter(([, v]) => pair(v))) as Settings['keys'],
    used: Object.fromEntries(Object.entries(d.used ?? {}).filter(([, v]) => typeof v === 'number')) as Settings['used'],
  };
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch (e) {
    console.warn('Settings were not saved', e);
  }
}
