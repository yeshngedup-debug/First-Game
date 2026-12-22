export type Btn = 'attack' | 'jump' | 'dodge' | 'fly' | 'use' | 'sit' | 's0' | 's1' | 's2' | 's3' | 'menu';

const KEYS: Record<string, Btn> = {
  KeyJ: 'attack', Space: 'jump', ShiftLeft: 'dodge', KeyF: 'fly', KeyE: 'use', KeyC: 'sit',
  Digit1: 's0', Digit2: 's1', Digit3: 's2', Digit4: 's3', Tab: 'menu', KeyM: 'menu',
};

/** Touch first: floating stick on the left, drag anywhere else to look. Keyboard and mouse mirror it. */
export class Input {
  mx = 0;
  my = 0;
  lookX = 0;
  lookY = 0;
  zoom = 0;
  held = new Set<Btn>();
  /** Seconds since the player last steered the camera by hand. */
  lookIdle = 9;
  enabled = true;
  private pressed = new Set<Btn>();
  private keys = new Set<string>();
  private stick: { id: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number; moved: number; mouse: boolean } | null = null;
  private sx = 0;
  private sy = 0;
  /** A phone used as the controller: stick, and view movement still to be applied. */
  private far = { x: 0, y: 0, lx: 0, ly: 0, t: 0 };
  onStick: (on: boolean, x: number, y: number, dx: number, dy: number) => void = () => {};

  constructor(surface: HTMLElement) {
    surface.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      surface.setPointerCapture(e.pointerId);
      const left = e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.28;
      if (e.pointerType !== 'mouse' && left && !this.stick) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.onStick(true, e.clientX, e.clientY, 0, 0);
      } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, mouse: e.pointerType === 'mouse' };
      e.preventDefault();
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.stick?.id === e.pointerId) {
        const R = 56;
        let dx = e.clientX - this.stick.x;
        let dy = e.clientY - this.stick.y;
        const d = Math.hypot(dx, dy);
        if (d > R) {
          // The base trails the thumb so long drags never run out of travel.
          this.stick.x += (dx / d) * (d - R);
          this.stick.y += (dy / d) * (d - R);
          dx *= R / d;
          dy *= R / d;
        }
        const k = Math.min(1, d / R);
        const dead = k < 0.14 ? 0 : 1;
        this.sx = (dx / R) * dead;
        this.sy = (-dy / R) * dead;
        this.onStick(true, this.stick.x, this.stick.y, dx, dy);
      } else if (this.look?.id === e.pointerId) {
        const dx = e.clientX - this.look.x;
        const dy = e.clientY - this.look.y;
        this.look.x = e.clientX;
        this.look.y = e.clientY;
        this.look.moved += Math.abs(dx) + Math.abs(dy);
        const k = 5.2 / Math.max(520, Math.min(innerWidth, 1200));
        this.lookX += dx * k;
        this.lookY += dy * k;
        this.lookIdle = 0;
      }
    });
    const end = (e: PointerEvent) => {
      if (this.stick?.id === e.pointerId) {
        this.stick = null;
        this.sx = this.sy = 0;
        this.onStick(false, 0, 0, 0, 0);
      } else if (this.look?.id === e.pointerId) {
        if (this.look.mouse && this.look.moved < 5) this.tap('attack');
        this.look = null;
      }
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    surface.addEventListener('wheel', (e) => (this.zoom += Math.sign(e.deltaY)), { passive: true });
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const b = KEYS[e.code];
      if (b) this.press(b, true);
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const b = KEYS[e.code];
      if (b) this.press(b, false);
    });
    addEventListener('blur', () => this.reset());
  }

  press(b: Btn, down: boolean) {
    if (down) {
      this.held.add(b);
      this.pressed.add(b);
    } else this.held.delete(b);
  }
  tap(b: Btn) {
    this.pressed.add(b);
  }
  /** One message from the phone controller. */
  pad(x: number, y: number, lx: number, ly: number) {
    const f = this.far;
    f.x = x;
    f.y = y;
    f.lx += lx;
    f.ly += ly;
    f.t = 0.5;
    if (lx || ly) this.lookIdle = 0;
  }
  /** True once per press. */
  take(b: Btn) {
    return this.pressed.delete(b);
  }
  reset() {
    this.keys.clear();
    this.held.clear();
    this.pressed.clear();
    this.stick = this.look = null;
    this.sx = this.sy = 0;
    this.onStick(false, 0, 0, 0, 0);
  }

  update(dt: number) {
    this.lookIdle += dt;
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    const f = this.far;
    // Messages stop when the connection does. Never keep walking on an old one.
    if ((f.t -= dt) < 0 || !this.enabled) f.x = f.y = f.lx = f.ly = 0;
    // Spread uneven network arrival over a few frames.
    const part = 1 - Math.exp(-dt * 38);
    this.lookX += f.lx * part;
    this.lookY += f.ly * part;
    f.lx -= f.lx * part;
    f.ly -= f.ly * part;
    let x = this.sx + f.x + k('KeyD') - k('KeyA');
    let y = this.sy + f.y + k('KeyW') - k('KeyS');
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    this.mx = this.enabled ? x : 0;
    this.my = this.enabled ? y : 0;
    const turn = k('ArrowRight') - k('ArrowLeft');
    if (turn) {
      this.lookX += turn * dt * 2.4;
      this.lookIdle = 0;
    }
    const tilt = k('ArrowDown') - k('ArrowUp');
    if (tilt) {
      this.lookY += tilt * dt * 1.6;
      this.lookIdle = 0;
    }
  }
  endFrame() {
    this.pressed.clear();
    this.lookX = this.lookY = this.zoom = 0;
  }
}
