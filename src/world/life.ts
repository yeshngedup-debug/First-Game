import * as THREE from 'three';
import type { Kit } from './models';
import type { World } from './world';

/** Metres a second, corners of a closed way through the air as x, z and height, and how far along it the ship is when the game begins. */
interface Voyage {
  pace: number;
  start: number;
  pts: [number, number, number][];
}
/** The three ships that are always under way. Checked against the land, the isles and each other's masts by tests/play.mjs. */
export const VOYAGES: Voyage[] = [
  // From Cloudharbour past the Isle of First Light, once round the palace of heaven, and home over the maple hills.
  {
    pace: 13,
    start: 0.32,
    pts: [
      [262, 1345, 46], [312, 1392, 46], [322, 1490, 50], [296, 1620, 64], [262, 1760, 96], [186, 1700, 130], [166, 1530, 168], [130, 1340, 192], [44, 1180, 206], [-20, 980, 216],
      [-60, 780, 226], [-56, 560, 236], [6, 340, 242], [58, 190, 252], [22, 20, 276], [70, -130, 330], [130, -290, 400], [146, -490, 446], [250, -690, 490], [470, -790, 522],
      [760, -740, 524], [960, -560, 504], [980, -330, 472], [860, -150, 434], [700, -56, 392], [480, 40, 338], [478, 210, 320], [560, 400, 338], [606, 600, 350], [566, 820, 352],
      [506, 990, 350], [452, 1110, 312], [388, 1240, 250], [374, 1360, 206], [338, 1480, 164], [290, 1575, 128], [226, 1592, 98], [196, 1500, 70], [214, 1396, 50],
    ],
  },
  // Over the waves of the Dragon King's Sea, up to Penglai, and round the tree of ten suns.
  {
    pace: 12,
    start: 0.1,
    pts: [
      [1700, 60, 52], [1800, -56, 40], [1950, -42, 39], [2100, -16, 39], [2236, 48, 42], [2322, -44, 50], [2276, -186, 74], [2200, -340, 116], [2060, -430, 180], [1900, -546, 250], [1726, -476, 290],
      [1690, -300, 300], [1560, -180, 290], [1380, -150, 262], [1230, -100, 236], [1070, -70, 220], [1010, 90, 208], [1104, 230, 204], [1280, 212, 200], [1430, 120, 172], [1575, 90, 112],
    ],
  },
  // Low over Mirror Lake, along the Jade Pools and the hidden valley of peach blossom, and back between the pillars.
  {
    pace: 12,
    start: 0.02,
    pts: [
      [-430, 640, 104], [-566, 480, 128], [-760, 330, 170], [-900, 420, 196], [-1064, 330, 222], [-1066, 120, 246], [-1000, -80, 276], [-1050, -280, 308], [-910, -390, 338], [-908, -506, 330], [-840, -650, 306],
      [-766, -780, 284], [-822, -960, 264], [-680, -1085, 276], [-536, -940, 294], [-560, -720, 316], [-640, -500, 330], [-486, -340, 344], [-520, -130, 348], [-566, 60, 318], [-540, 250, 240],
      [-386, 330, 170], [-256, 480, 124], [-296, 620, 106],
    ],
  },
];
export const course = (v: Voyage) => new THREE.CatmullRomCurve3(v.pts.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, 'centripetal');

/** A voyage as an animation clip: where the ship is and how it heels, twice a second of its way, without a seam. */
function voyageClip(name: string, v: Voyage) {
  const way = course(v);
  way.arcLengthDivisions = 1200;
  const long = way.getLength();
  const n = Math.round(long / (v.pace * 1.6));
  const time = long / v.pace;
  const at = way.getSpacedPoints(n);
  const [t, pos, rot]: number[][] = [[], [], []];
  const q = new THREE.Quaternion();
  const last = new THREE.Quaternion();
  const e = new THREE.Euler();
  const heading = (i: number) => {
    const [a, b] = [at[(i - 1 + n) % n], at[(i + 1) % n]];
    return Math.atan2(b.x - a.x, b.z - a.z);
  };
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const [a, b] = [at[(k - 1 + n) % n], at[(k + 1) % n]];
    const turn = heading((k + 1) % n) - heading((k - 1 + n) % n);
    const lean = Math.atan2(Math.sin(turn), Math.cos(turn));
    // The bow looks along +z. It lifts a little on the climb, and the hull lies over into the bend.
    e.set(-Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) * 0.42, heading(k), THREE.MathUtils.clamp(-lean * 0.55, -0.2, 0.2), 'YXZ');
    q.setFromEuler(e);
    // The short way round between one key and the next.
    if (i && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    last.copy(q);
    t.push((i / n) * time);
    pos.push(at[k].x, at[k].y, at[k].z);
    rot.push(q.x, q.y, q.z, q.w);
  }
  const path = new THREE.VectorKeyframeTrack('.position', t, pos, THREE.InterpolateSmooth);
  return new THREE.AnimationClip(name, time, [path, new THREE.QuaternionKeyframeTrack('.quaternion', t, rot)]);
}

/** Riding the wind at anchor or under way: a slow roll, a slower nod, and a breath up and down. */
function swayClip() {
  const [t, pos, rot]: number[][] = [[], [], []];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const long = 12;
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    t.push((i / 48) * long);
    q.setFromEuler(e.set(Math.sin(a) * 0.013, 0, Math.sin(a * 2 + 0.6) * 0.022));
    pos.push(0, Math.sin(a * 2) * 0.32 + Math.sin(a + 1) * 0.2, 0);
    rot.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.AnimationClip('AN_Ship_Sway', long, [new THREE.VectorKeyframeTrack('.position', t, pos), new THREE.QuaternionKeyframeTrack('.quaternion', t, rot)]);
}

interface Mover {
  root: THREE.Object3D;
  /** Close by the fine shape is drawn, further off the light one, and beyond `reach` nothing. */
  near?: THREE.Object3D;
  far?: THREE.Object3D;
  fine: number;
  reach: number;
}
/** Everything that travels the world by itself. Each movement is a clip, and one mixer plays them all. */
export class Life {
  readonly group = new THREE.Group();
  readonly mixer = new THREE.AnimationMixer(this.group);
  private movers: Mover[] = [];
  constructor(private w: World) {
    this.group.name = 'life';
    w.group.add(this.group);
  }

  /** Sets the ships on their ways. */
  sail(kit: Kit) {
    const p = kit.pieces.get('skyship');
    if (!p) return;
    const sway = swayClip();
    VOYAGES.forEach((v, i) => {
      const root = new THREE.Group();
      root.name = `ship${i}`;
      const hull = new THREE.Group();
      root.add(hull);
      const near = new THREE.Mesh(p.geo, kit.mat);
      const far = new THREE.Mesh(p.far ?? p.geo, kit.mat);
      near.castShadow = near.receiveShadow = far.receiveShadow = true;
      hull.add(near, far);
      if (p.lit) hull.add(new THREE.Mesh(p.lit, this.w.propMat));
      this.group.add(root);
      const clip = voyageClip(`AN_Ship_Voyage${i + 1}`, v);
      const way = this.mixer.clipAction(clip, root).play();
      way.time = clip.duration * v.start;
      this.mixer.clipAction(sway, hull).play().time = i * 3.7;
      this.movers.push({ root, near, far, fine: 170, reach: 2600 });
    });
    this.mixer.update(0);
  }

  /** Plays a clip on something that stays where it is. With `once` it keeps the pose it ends in. */
  play(clip: THREE.AnimationClip, root: THREE.Object3D, once = false) {
    const a = this.mixer.clipAction(clip, root);
    if (once) {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    return a.play();
  }
  /** Forgets every clip that moves something or a part of it. */
  still(root: THREE.Object3D) {
    root.traverse((o) => this.mixer.uncacheRoot(o));
  }

  update(dt: number, cam: THREE.Camera) {
    this.mixer.update(dt);
    for (const m of this.movers) {
      const d = m.root.position.distanceTo(cam.position);
      m.root.visible = d < m.reach;
      if (m.near && m.far) {
        m.near.visible = d < m.fine;
        m.far.visible = !m.near.visible;
      }
    }
  }
}
