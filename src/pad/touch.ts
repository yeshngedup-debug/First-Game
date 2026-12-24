/** Thumbs on a phone: a floating stick on one side, and drags anywhere else to look. */
export class Touch {
  mx = 0;
  my = 0;
  lookX = 0;
  lookY = 0;
  /** The stick sits under the right thumb instead. */
  mirror = false;
  onStick: (on: boolean, x: number, y: number, dx: number, dy: number) => void = () => {};
  private stick: { id: number; x: number; y: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;

  constructor(surface: HTMLElement) {
    surface.addEventListener('pointerdown', (e) => {
      surface.setPointerCapture(e.pointerId);
      const near = this.mirror ? innerWidth - e.clientX : e.clientX;
      if (near < innerWidth * 0.42 && e.clientY > innerHeight * 0.2 && !this.stick) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.onStick(true, e.clientX, e.clientY, 0, 0);
      } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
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
        const live = Math.min(1, d / R) < 0.14 ? 0 : 1;
        this.mx = (dx / R) * live;
        this.my = (-dy / R) * live;
        this.onStick(true, this.stick.x, this.stick.y, dx, dy);
      } else if (this.look?.id === e.pointerId) {
        this.slide(e.clientX - this.look.x, e.clientY - this.look.y);
        this.look.x = e.clientX;
        this.look.y = e.clientY;
      }
    });
    const end = (e: PointerEvent) => {
      if (this.stick?.id === e.pointerId) {
        this.stick = null;
        this.mx = this.my = 0;
        this.onStick(false, 0, 0, 0, 0);
      } else if (this.look?.id === e.pointerId) this.look = null;
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.reset());
  }
  /** A drag of so many pixels, turned into an angle. */
  slide(dx: number, dy: number) {
    const k = 5.2 / Math.max(520, Math.min(innerWidth, 1200));
    this.lookX += dx * k;
    this.lookY += dy * k;
  }
  reset() {
    this.stick = this.look = null;
    this.mx = this.my = 0;
    this.onStick(false, 0, 0, 0, 0);
  }
  endFrame() {
    this.lookX = this.lookY = 0;
  }
}
