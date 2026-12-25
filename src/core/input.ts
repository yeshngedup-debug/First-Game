import type { Act, Keys } from './keys';

/** Radians the view turns for each step of the mouse, before the player's own setting. */
const TURN = 0.0023;
/** Presses that come a moment too early still count, for this many seconds. */
const EARLY: Partial<Record<Act, number>> = { attack: 0.16, dodge: 0.16, guard: 0.12, jump: 0.14, s0: 0.2, s1: 0.2, s2: 0.2, s3: 0.2, s4: 0.2, s5: 0.2, s6: 0.2, s7: 0.2, s8: 0.2, s9: 0.2, fly: 0.2 };

/** Keyboard and mouse, or a phone in their place. The game only ever hears about actions. */
export class Input {
  mx = 0;
  my = 0;
  lookX = 0;
  lookY = 0;
  zoom = 0;
  held = new Set<Act>();
  /** Seconds since the player last steered the camera by hand. */
  lookIdle = 9;
  /** Mouse and phone speeds, and which way is up. Set from the settings. */
  sens = 1;
  far = 1;
  invert = false;
  /** What the player last used, so that hints show the right buttons. */
  by: 'keys' | 'phone' = 'keys';
  /** The mouse belongs to the game: hidden, and turning the view. */
  locked = false;
  /** A phone is the controller. The mouse is left alone. */
  remote = false;
  /** Menus hear about every key first. True means it was dealt with. */
  onKey: (code: string, acts: Act[], e: KeyboardEvent) => boolean = () => false;
  /** The player took the mouse back, with Escape or by going to another window. */
  onFree = () => {};
  onBy = () => {};
  onUse: (a: Act) => void = () => {};

  private on = false;
  private pressed = new Map<Act, number>();
  private down = new Set<string>();
  /** Stands in for the locked mouse where the browser will not lock it. */
  private drag: { x: number; y: number; far: number; button: number } | null = null;
  private asking = 0;
  private freed = 0;
  private phone = { x: 0, y: 0, lx: 0, ly: 0, t: 0 };

  constructor(private surface: HTMLElement, private keys: Keys) {
    surface.addEventListener('mousedown', (e) => {
      this.mark('keys');
      if (!this.on) return;
      e.preventDefault();
      if (this.locked) return this.code(`Mouse${e.button}`, true);
      // The first click takes hold of the view. It is not a blow.
      this.drag = { x: e.clientX, y: e.clientY, far: 0, button: e.button };
      void this.grab();
    });
    addEventListener('mouseup', (e) => {
      // Side buttons would leave the page.
      if (e.button > 2) e.preventDefault();
      this.code(`Mouse${e.button}`, false);
      const d = this.drag;
      this.drag = null;
      if (d && this.on && !this.locked && this.refused && d.far < 5) for (const a of this.keys.acts(`Mouse${d.button}`)) this.tap(a);
    });
    addEventListener('mousemove', (e) => {
      if (this.locked) {
        // Now and then Windows reports one enormous jump.
        if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
        this.turn(e.movementX * TURN, e.movementY * TURN);
      } else if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
        this.drag.far += Math.abs(dx) + Math.abs(dy);
        this.turn(dx * TURN * 1.8, dy * TURN * 1.8);
      }
    });
    surface.addEventListener('wheel', (e) => this.on && (this.zoom += Math.sign(e.deltaY)), { passive: true });
    for (const t of ['contextmenu', 'auxclick', 'dragstart']) addEventListener(t, (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === surface;
      if (this.locked) {
        this.drag = null;
        this.refused = false;
        // A menu opened while the browser was still thinking about it.
        if (!this.on || this.remote) document.exitPointerLock();
      } else if (was) {
        this.freed = performance.now();
        this.let();
        if (this.on && !this.remote) this.onFree();
      }
    });
    addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement && /^(text|password)$/.test(t.type) && e.code !== 'Escape') return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      this.mark('keys');
      const acts = this.keys.acts(e.code);
      // Escape frees the mouse by itself, and some browsers report the key as well.
      if (e.code === 'Escape' && performance.now() - this.freed < 200) return;
      if (!e.repeat && this.onKey(e.code, acts, e)) return e.preventDefault();
      if (!this.on) return;
      if (acts.length || e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (!e.repeat) this.code(e.code, true);
    });
    addEventListener('keyup', (e) => this.code(e.code, false));
    addEventListener('blur', () => this.reset());
  }
  /** The browser would not hand the mouse over: dragging turns the view instead. */
  private refused = false;

  get enabled() {
    return this.on;
  }
  /** Off while a menu or a conversation has the keys. The mouse goes with it. */
  set enabled(v: boolean) {
    if (this.on === v) return;
    this.on = v;
    if (v) void this.grab();
    else {
      this.let();
      if (this.locked) document.exitPointerLock();
    }
  }
  /** Asks for the mouse. Right after Escape browsers make us wait a second, so it asks again. */
  async grab() {
    const turn = ++this.asking;
    for (const wait of [0, 350, 500, 700]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      if (turn !== this.asking || !this.on || this.locked || this.remote || !this.surface.requestPointerLock) return;
      try {
        // Raw movement: no speeding up by the system.
        await this.surface.requestPointerLock({ unadjustedMovement: true });
        return;
      } catch (e) {
        if ((e as DOMException).name === 'NotSupportedError')
          try {
            await this.surface.requestPointerLock();
            return;
          } catch { /* asked again below */ }
      }
    }
    this.refused = !this.locked;
  }
  /** The view is loose while the player should be holding it. */
  get loose() {
    return this.on && !this.locked && !this.remote;
  }
  mark(by: 'keys' | 'phone') {
    if (this.by === by) return;
    this.by = by;
    this.onBy();
  }
  private turn(x: number, y: number) {
    this.lookX += x * this.sens;
    this.lookY += y * this.sens * (this.invert ? -1 : 1);
    this.lookIdle = 0;
  }
  private code(code: string, on: boolean) {
    if (on && this.on) {
      this.down.add(code);
      for (const a of this.keys.acts(code)) this.press(a, true);
    } else if (!on && this.down.delete(code)) {
      // Two keys may do the same thing. Let go only when both are up.
      for (const a of this.keys.acts(code)) if (![...this.down].some((c) => this.keys.acts(c).includes(a))) this.press(a, false);
    }
  }

  press(a: Act, on: boolean) {
    if (on) {
      this.held.add(a);
      this.tap(a);
    } else this.held.delete(a);
  }
  tap(a: Act) {
    this.pressed.set(a, EARLY[a] ?? 0);
    this.onUse(a);
  }
  /** One message from the phone controller. */
  pad(x: number, y: number, lx: number, ly: number) {
    const f = this.phone;
    f.x = x;
    f.y = y;
    f.lx += lx * this.far;
    f.ly += ly * this.far * (this.invert ? -1 : 1);
    f.t = 0.5;
    if (lx || ly) this.lookIdle = 0;
    if (x || y || lx || ly) this.mark('phone');
  }
  /** A button on the phone. */
  touch(a: Act, on: boolean) {
    if (on) this.mark('phone');
    this.press(a, on);
  }
  /** True once per press. */
  take(a: Act) {
    return this.pressed.delete(a);
  }
  private let() {
    this.down.clear();
    this.held.clear();
    this.pressed.clear();
    this.drag = null;
  }
  reset() {
    this.let();
    this.phone.x = this.phone.y = 0;
  }

  update(dt: number) {
    this.lookIdle += dt;
    const k = (a: Act) => (this.held.has(a) ? 1 : 0);
    const f = this.phone;
    // Messages stop when the connection does. Never keep walking on an old one.
    if ((f.t -= dt) < 0 || !this.on) f.x = f.y = f.lx = f.ly = 0;
    // Spread uneven network arrival over a few frames.
    const part = 1 - Math.exp(-dt * 38);
    this.lookX += f.lx * part;
    this.lookY += f.ly * part;
    f.lx -= f.lx * part;
    f.ly -= f.ly * part;
    let x = f.x + k('east') - k('west');
    let y = f.y + k('north') - k('south');
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.mx = this.on ? x : 0;
    this.my = this.on ? y : 0;
    const turn = k('lookR') - k('lookL');
    const tilt = k('lookD') - k('lookU');
    if (turn || tilt) {
      this.lookX += turn * dt * 2.4;
      this.lookY += tilt * dt * 1.6;
      this.lookIdle = 0;
    }
  }
  /** `dt` is game time, so an early press does not run out while the game holds still. */
  endFrame(dt = 1) {
    for (const [a, t] of this.pressed) if (t <= 0) this.pressed.delete(a);
      else this.pressed.set(a, t - dt);
    this.lookX = this.lookY = this.zoom = 0;
  }
}
