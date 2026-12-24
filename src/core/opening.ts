import * as THREE from 'three';
import { clamp, lerp, smooth } from './math';

type Spot = [number, number, number];
/** One slow move of the camera: the eye and what it looks at, each from and to, the hour of the day, and how long it lasts. */
interface Shot {
  eye: [Spot, Spot];
  look: [Spot, Spot];
  hour: number;
  sec: number;
  fov: number;
}
/** What the title shows, one after the other. */
const SHOTS: Shot[] = [
  // The sect on its terrace, the isles of the sky and the burning mountain behind it.
  { eye: [[-296, 164, 104], [-254, 141, 26]], look: [[-120, 154, 56], [-112, 150, 44]], hour: 0.355, sec: 26, fov: 46 },
  // The palace above the clouds.
  { eye: [[372, 520, -160], [488, 484, -70]], look: [[566, 482, -400], [560, 492, -412]], hour: 0.33, sec: 20, fov: 45 },
  // The great fall at the head of the gorge.
  { eye: [[-1942, 158, 158], [-1996, 140, 124]], look: [[-2254, 164, 134], [-2254, 160, 131]], hour: 0.4, sec: 16, fov: 48 },
  // The sea at sundown.
  { eye: [[2342, 58, 92], [2304, 66, 34]], look: [[1890, 98, -124], [1886, 98, -136]], hour: 0.697, sec: 20, fov: 45 },
  // The nine fires.
  { eye: [[1726, 356, -1366], [1690, 334, -1420]], look: [[1712, 270, -1650], [1712, 268, -1650]], hour: 0.44, sec: 15, fov: 50 },
  // The harbour by lamplight.
  { eye: [[356, 90, 1256], [318, 74, 1200]], look: [[206, 62, 1106], [196, 60, 1096]], hour: 0.87, sec: 18, fov: 46 },
];
/** Seconds one picture takes to sink into the ink, and the next to come out of it. */
const DIP = 1.1;

/** The film behind the title. */
export class Opening {
  private n = 0;
  private t = DIP;
  /** Until the far places stand, it stays with the first shot. */
  free = false;
  /** How deep in ink the picture lies, 0 to 1. */
  dip = 0;
  hour = SHOTS[0].hour;
  readonly focus = new THREE.Vector3();
  private look = new THREE.Vector3();
  /** What the picture is of. */
  get target() {
    return this.look;
  }

  rewind() {
    [this.n, this.t] = [0, DIP];
  }
  /** Where the next shot begins once this one draws to its end, so that its woods can be planted in time. */
  get next(): Spot | null {
    return this.free && this.t > SHOTS[this.n].sec * 0.35 ? SHOTS[(this.n + 1) % SHOTS.length].eye[0] : null;
  }

  /** Moves the camera on. Returns the way it faces. */
  step(dt: number, cam: THREE.PerspectiveCamera) {
    this.t += dt;
    if (this.t >= SHOTS[this.n].sec && this.free) [this.n, this.t] = [(this.n + 1) % SHOTS.length, 0];
    const q = SHOTS[this.n];
    const k = clamp(this.t / q.sec);
    // Even all the way, with a soft start and end.
    const e = k * 0.7 + smooth(0, 1, k) * 0.3;
    const at = (v: [Spot, Spot], i: number) => lerp(v[0][i], v[1][i], e);
    cam.position.set(at(q.eye, 0), at(q.eye, 1), at(q.eye, 2));
    this.look.set(at(q.look, 0), at(q.look, 1), at(q.look, 2));
    const tall = cam.aspect < 1;
    cam.fov = tall ? q.fov * 1.4 : q.fov;
    cam.lookAt(this.look);
    // The words of the title stand on the left, so what matters stands right of the middle.
    if (!tall) cam.rotateY(0.09);
    this.dip = Math.max(1 - this.t / DIP, this.free ? 1 - (q.sec - this.t) / DIP : 0, 0);
    this.hour = q.hour + this.t * 0.00025;
    cam.getWorldDirection(this.focus);
    const yaw = Math.atan2(this.focus.x, this.focus.z);
    this.focus.multiplyScalar(30).add(cam.position);
    return yaw;
  }
}
