/** Everything the player can do, by name. Keys, mouse buttons and the phone all point at these. */
export type Act =
  | 'north' | 'south' | 'west' | 'east' | 'lookL' | 'lookR' | 'lookU' | 'lookD'
  | 'attack' | 'dodge' | 'guard' | 'lock' | 'blood' | 'jump' | 's0' | 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 's7' | 's8' | 's9' | 'heal'
  | 'use' | 'sit' | 'fly' | 'ride' | 'rise' | 'home' | 'photo'
  | 'menu' | 'dao' | 'bag' | 'sect' | 'bonds' | 'people' | 'map' | 'chat' | 'yes' | 'no';
export type Pair = [string, string];

interface Action {
  id: Act;
  name: string;
  group: 'Moving' | 'Fighting' | 'The world' | 'Pages';
  keys: Pair;
}
/** Keys are kept by their place on the board, not their letter, so WASD sits under the same fingers everywhere. */
export const ACTIONS: Action[] = [
  { id: 'north', name: 'Forward', group: 'Moving', keys: ['KeyW', ''] },
  { id: 'south', name: 'Back', group: 'Moving', keys: ['KeyS', ''] },
  { id: 'west', name: 'Left', group: 'Moving', keys: ['KeyA', ''] },
  { id: 'east', name: 'Right', group: 'Moving', keys: ['KeyD', ''] },
  { id: 'jump', name: 'Jump, glide, rise, leap out of water', group: 'Moving', keys: ['Space', ''] },
  { id: 'fly', name: 'Fly, Void Step', group: 'Moving', keys: ['KeyF', ''] },
  { id: 'ride', name: 'Ride your spirit beast', group: 'Moving', keys: ['KeyL', ''] },
  { id: 'lookL', name: 'Look left', group: 'Moving', keys: ['ArrowLeft', ''] },
  { id: 'lookR', name: 'Look right', group: 'Moving', keys: ['ArrowRight', ''] },
  { id: 'lookU', name: 'Look up', group: 'Moving', keys: ['ArrowUp', ''] },
  { id: 'lookD', name: 'Look down', group: 'Moving', keys: ['ArrowDown', ''] },
  { id: 'attack', name: 'Strike', group: 'Fighting', keys: ['Mouse0', 'KeyJ'] },
  { id: 'dodge', name: 'Dodge', group: 'Fighting', keys: ['Mouse2', 'ShiftLeft'] },
  { id: 'guard', name: 'Guard, turn a blow', group: 'Fighting', keys: ['KeyV', 'Mouse4'] },
  { id: 'lock', name: 'Watch one enemy', group: 'Fighting', keys: ['Mouse1', 'KeyX'] },
  { id: 'blood', name: 'Strike players too', group: 'Fighting', keys: ['KeyZ', ''] },
  { id: 's0', name: 'First art', group: 'Fighting', keys: ['Digit1', ''] },
  { id: 's1', name: 'Second art', group: 'Fighting', keys: ['Digit2', ''] },
  { id: 's2', name: 'Third art', group: 'Fighting', keys: ['Digit3', ''] },
  { id: 's3', name: 'Fourth art', group: 'Fighting', keys: ['Digit4', ''] },
  { id: 's4', name: 'Fifth art', group: 'Fighting', keys: ['Digit5', ''] },
  { id: 's5', name: 'Sixth art', group: 'Fighting', keys: ['Digit6', ''] },
  { id: 's6', name: 'Seventh art', group: 'Fighting', keys: ['Digit7', ''] },
  { id: 's7', name: 'Eighth art', group: 'Fighting', keys: ['Digit8', ''] },
  { id: 's8', name: 'Ninth art', group: 'Fighting', keys: ['Digit9', ''] },
  { id: 's9', name: 'Tenth art', group: 'Fighting', keys: ['Digit0', ''] },
  { id: 'heal', name: 'Take a Mending Pill', group: 'Fighting', keys: ['KeyQ', 'KeyH'] },
  { id: 'use', name: 'Talk, gather, open, breathe', group: 'The world', keys: ['KeyE', ''] },
  { id: 'sit', name: 'Meditate, dive, sink', group: 'The world', keys: ['KeyC', ''] },
  { id: 'rise', name: 'Break through', group: 'The world', keys: ['KeyR', ''] },
  { id: 'home', name: 'Go to your sect in danger, or to a war', group: 'The world', keys: ['KeyG', ''] },
  { id: 'photo', name: 'Take a picture', group: 'The world', keys: ['KeyI', ''] },
  { id: 'menu', name: 'Open or close the scroll', group: 'Pages', keys: ['Tab', ''] },
  { id: 'dao', name: 'Path', group: 'Pages', keys: ['KeyK', ''] },
  { id: 'bag', name: 'Bag', group: 'Pages', keys: ['KeyB', ''] },
  { id: 'sect', name: 'Sect', group: 'Pages', keys: ['KeyT', ''] },
  { id: 'bonds', name: 'Bonds', group: 'Pages', keys: ['KeyO', ''] },
  { id: 'people', name: 'People', group: 'Pages', keys: ['KeyP', ''] },
  { id: 'map', name: 'Map', group: 'Pages', keys: ['KeyM', ''] },
  { id: 'chat', name: 'Talk to other players', group: 'Pages', keys: ['Enter', ''] },
  { id: 'yes', name: 'Accept an invitation', group: 'Pages', keys: ['KeyY', ''] },
  { id: 'no', name: 'Decline an invitation', group: 'Pages', keys: ['KeyN', ''] },
];

/** The arts, in the order of their keys. */
export const ARTS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'] as const satisfies readonly Act[];

const NAMES: Record<string, string> = {
  Space: 'Space', Tab: 'Tab', Enter: 'Enter', Escape: 'Esc', Backspace: 'Back', CapsLock: 'Caps', ShiftLeft: 'Shift', ShiftRight: 'R Shift',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Insert: 'Ins', Delete: 'Del', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
};
const MOUSE: Record<string, string> = { Mouse0: 'Left mouse button', Mouse1: 'Mouse wheel button', Mouse2: 'Right mouse button', Mouse3: 'Back mouse button', Mouse4: 'Forward mouse button' };
const mouse = (part: string) => `<svg viewBox="0 0 16 20" aria-hidden="true"><rect x="1.5" y="1.500" width="13" height="17" rx="6.500"/><path d="M8 2v6.500M1.500 8.500h13"/>${part}</svg>`;
const PICS: Record<string, string> = {
  Mouse0: mouse('<path class="on" d="M7.300 2.200A6 6 0 0 0 2.200 7.800h5.100z"/>'),
  Mouse1: mouse('<rect class="on" x="6.200" y="3.500" width="3.600" height="5" rx="1.800"/>'),
  Mouse2: mouse('<path class="on" d="M8.700 2.200a6 6 0 0 1 5.100 5.600H8.700z"/>'),
  move: mouse(''),
};
/** Keys the browser or the system would answer first, and Escape, which always means "back". */
const REFUSED = /^(Escape|F\d+|Control|Alt|Meta|OS|ContextMenu|PrintScreen|ScrollLock|Pause|NumLock|Media|Audio|Launch|Browser|Power|Sleep|WakeUp|Unidentified|$)/;

/** Which key does what. */
export class Keys {
  private map = new Map<Act, Pair>();
  private by = new Map<string, Act[]>();
  private layout: Map<string, string> | null = null;
  /** Goes up when a label may have changed. */
  version = 0;

  constructor(saved: Partial<Record<Act, Pair>> = {}) {
    for (const a of ACTIONS) this.map.set(a.id, [...(saved[a.id] ?? a.keys)] as Pair);
    this.index();
    // The letters printed on this player's keyboard, where the browser will say.
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
    kb?.getLayoutMap?.().then((m) => {
      this.layout = m;
      this.version++;
    }).catch(() => {});
  }
  private index() {
    this.by.clear();
    for (const [act, pair] of this.map) for (const code of pair) if (code) this.by.set(code, [...(this.by.get(code) ?? []), act]);
    this.version++;
  }
  of(act: Act): Pair {
    return this.map.get(act)!;
  }
  acts(code: string): Act[] {
    return this.by.get(code) ?? [];
  }
  /** What the player changed, to be saved. */
  get changed(): Partial<Record<Act, Pair>> {
    return Object.fromEntries(ACTIONS.filter((a) => a.keys.join() !== this.of(a.id).join()).map((a) => [a.id, this.of(a.id)]));
  }
  allowed(code: string) {
    return !REFUSED.test(code);
  }
  /** Gives a key to an action. If another action had it, that one takes the old key in exchange, and is returned. */
  set(act: Act, slot: 0 | 1, code: string): Act | null {
    const mine = this.of(act);
    const old = mine[slot];
    if (old === code) return null;
    const other = ((1 - slot) as 0 | 1);
    if (mine[other] === code) mine[other] = old;
    let lost: Act | null = null;
    for (const [id, pair] of this.map) {
      if (id === act) continue;
      const i = pair.indexOf(code);
      if (i >= 0) {
        pair[i] = old;
        lost = id;
      }
    }
    mine[slot] = code;
    this.index();
    return lost;
  }
  reset() {
    for (const a of ACTIONS) this.map.set(a.id, [...a.keys] as Pair);
    this.index();
  }

  /** The name of a key, as this player's keyboard shows it. */
  name(code: string) {
    if (MOUSE[code]) return MOUSE[code];
    if (NAMES[code]) return NAMES[code];
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
    return (this.layout?.get(code) ?? code.replace(/^Key/, '')).toUpperCase();
  }
  /** A key drawn as a small bone tile. */
  cap(code: string) {
    if (!code) return '<kbd class="cap none">–</kbd>';
    return PICS[code] ? `<kbd class="cap mouse" aria-label="${MOUSE[code] ?? 'Mouse'}">${PICS[code]}</kbd>` : `<kbd class="cap">${this.name(code).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}</kbd>`;
  }
  /** The key for an action, whichever of its two is set. */
  label(act: Act) {
    const [a, b] = this.of(act);
    return this.cap(a || b);
  }
}
