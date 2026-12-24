import * as THREE from 'three';
import { clamp, hash2, Rng, TAU } from '../core/math';
import { courtAt, COURT_KEEP, COURT_TURN, SUNKEN } from './heightfield';
import { WATERS } from './layout';
import { Builder, cragMat, U } from './materials';
import type { Kit } from './models';
import { Crowd, seat } from './places';
import type { World } from './world';

/** Everything below is given in metres across and in front of the middle of the court, whose gate looks west to where the ships come from. */
const HALL = { x: 0, z: -26, up: 3.4, k: 1.6 };
const WINGS = { x: 34, z: 10, up: 1.1 };
/** Clams with a pearl: across, in front, size, turn. Whoever is near one can breathe. */
const CLAMS: [number, number, number, number][] = [
  [-20.5, 26, 1.7, 1.2], [20.5, 26, 1.7, -1.2], [-12.5, 56, 1.35, 0.5], [13, 63, 1.5, -0.6], [31, -3.5, 1.3, -2.6], [-31.5, -4, 1.4, 2.4], [24, -54, 1.6, 2.6], [-26, -55, 1.3, -2.4], [58, 18, 1.8, -1], [-57, 24, 1.5, 1.4],
];
const SEA = WATERS.find((q) => q.id === 'sea')!;
/** Corals: how many stand together, how large they grow, the tints they come in, and whether they throw shadows. */
const KINDS: [name: string, share: number, size: [number, number], tints: string[], near: number][] = [
  ['staghorn', 0.24, [0.7, 1.7], ['#ffffff', '#ffd0e4', '#d8e8ff', '#fff2b8', '#c8ffe6'], 30],
  ['braincoral', 0.17, [0.5, 1.5], ['#ffffff', '#ffd8b0', '#ffc4d8', '#d0f0ff'], 26],
  ['tablecoral', 0.15, [0.6, 1.5], ['#ffffff', '#d4c8ff', '#c8fff0', '#ffd4c4'], 34],
  ['tubesponge', 0.12, [0.7, 1.5], ['#ffffff', '#ffb8c8', '#b8e0ff'], 26],
  ['seafan', 0.14, [0.7, 1.6], ['#ffffff', '#ffc0a0', '#ffe28c', '#ff9cb0'], 30],
  ['anemone', 0.13, [0.6, 1.4], ['#ffffff', '#ffd2f0', '#fff0a8'], 22],
  ['redtree', 0.05, [0.35, 0.75], ['#ffffff', '#ffd8c0', '#f0d8ff'], 46],
];

/** Which corner of the sea floor is built over, `room` metres about it included. */
const built = (x: number, z: number, room: number) => COURT_KEEP.some(([a, b, hw, hd]) => Math.abs(x - a) < hw + room && Math.abs(z - b) < hd + room);

/** Room for a swimmer's head: how high the feet can rise under the ceiling of the Crystal Palace. */
export function lidAt(p: THREE.Vector3) {
  const [x, z] = fromCourt(p.x, p.z);
  const floor = SUNKEN.h + HALL.up;
  return Math.abs(x) < 10.2 * HALL.k && Math.abs(z - HALL.z) < 5.6 * HALL.k && p.y > floor - 1 && p.y < floor + 7 ? floor + 4.4 * HALL.k - 1.9 : Infinity;
}
/** Under water one can breathe beside a great pearl, and in the hall. */
export function airAt(p: THREE.Vector3) {
  if (Math.hypot(p.x - SUNKEN.x, p.z - SUNKEN.z) > 90 || p.y > SUNKEN.h + 14) return false;
  const [x, z] = fromCourt(p.x, p.z);
  return lidAt(p) < Infinity || CLAMS.some(([a, b, k]) => Math.hypot(x - a, z - b) < 3.6 + k);
}
const [S, C] = [Math.sin(COURT_TURN), Math.cos(COURT_TURN)];
const fromCourt = (x: number, z: number): [number, number] => [(x - SUNKEN.x) * C - (z - SUNKEN.z) * S, (x - SUNKEN.x) * S + (z - SUNKEN.z) * C];

/** The court of the Dragon King on the floor of his sea, the reef that closes round it, and the lesser reefs along the shores. */
export class Seacourt {
  /** The tide pearl on the throne, until somebody takes it. */
  private pearl: THREE.Mesh | null = null;
  taken = false;
  /** For the playtest. */
  readonly places = { courtAt, CLAMS };
  constructor(private w: World) {}

  raise(court: Kit, reef: Kit | null, crags: Kit | null) {
    const { w } = this;
    const y = SUNKEN.h;
    const put = (kit: Kit, name: string, x: number, z: number, up = 0, turn = 0, o: Parameters<World['stand']>[6] = {}) => {
      const [wx, wz] = courtAt(x, z);
      return w.stand(kit, name, wx, y + up, wz, COURT_TURN + turn, { far: 230, fine: 60, afloat: true, ...o });
    };
    put(court, 'seabase', 0, HALL.z);
    put(court, 'seahall', 0, HALL.z, HALL.up);
    put(court, 'seafloor', 0, 16);
    put(court, 'seapillar', 0, 12);
    put(court, 'shellgate', 0, 46);
    for (const s of [-1, 1]) {
      put(court, 'seaside', s * WINGS.x, WINGS.z, WINGS.up, -s * (Math.PI / 2));
      put(court, s < 0 ? 'sign_treasures' : 'sign_tides', s * WINGS.x, WINGS.z, WINGS.up, -s * (Math.PI / 2), { far: 120 });
      put(court, 'seatower', s * 42, -30, 0, s * 0.3);
    }
    if (!reef) return;
    for (const s of [-1, 1]) {
      for (const z of [-1, 9, 19, 29, 39]) put(reef, 'pearllamp', s * 16.4, z, 0, z, { far: 150, fine: 24 });
      for (const z of [54, 63, 72, 81]) put(reef, 'pearllamp', s * 5.8, z, 0, z, { far: 150, fine: 24 });
      put(reef, 'conch', s * 9.5, 51.5, 0, s * -0.7, { far: 140, fine: 24, scale: 1.25 });
    }
    for (const [x, z, k, turn] of CLAMS) put(reef, 'clam', x, z, -0.05, turn, { far: 150, fine: 26, scale: k });
    for (const [n, x, z, turn, k] of [['oldcolumn', -38, 52, 0.5, 1], ['stump', -30, 58, 0, 1.1], ['stump', 36, 55, 2, 1], ['oldcolumn', 46, 49, 2.2, 1], ['stump', 62, -12, 1, 1.2], ['stump', -64, -8, 3, 1], ['oldcolumn', -60, -44, 1.2, 1.1], ['stump', 10, -62, 0, 1]] as const) put(reef, n, x, z, -0.15, turn, { far: 150, fine: 26, scale: k });

    // Corals: close about the walls of the court, thicker and higher towards the ring of rocks, then in patches wherever the sea is shallow.
    const rng = new Rng(9091);
    const { hf } = w;
    const at: Record<string, [THREE.Matrix4, THREE.Color][]> = {};
    const plant = (name: string, x: number, z: number, k: number, tint: string) => {
      const q = hf.slopeAt(x, z);
      (at[name] ??= []).push([seat(x, hf.at(x, z) - 0.06 * k, z, rng.range(0, TAU), k, q.nz * 0.7 + rng.range(-0.08, 0.08), -q.nx * 0.7 + rng.range(-0.08, 0.08)), new THREE.Color(tint)]);
    };
    const pick = () => {
      let u = rng.next();
      return KINDS.find((q) => (u -= q[1]) <= 0) ?? KINDS[0];
    };
    const taken: [number, number, number][] = [];
    const free = (x: number, z: number, r: number) => !taken.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + r) ** 2);
    const patch = (x: number, z: number, wide: number, n: number, big: number) => {
      // One kind rules each patch, as on a living reef.
      const ruler = pick();
      for (let i = 0; i < n; i++) {
        const [a, d] = [rng.range(0, TAU), wide * Math.sqrt(rng.next())];
        const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        const [name, , [lo, hi], tints] = rng.chance(0.55) ? ruler : pick();
        const k = big * (lo + (hi - lo) * rng.next() ** 1.5) * (1.15 - 0.5 * (d / wide));
        const deep = SEA.level - hf.at(px, pz);
        if (hf.waterAt(px, pz) !== SEA || deep < 1.6 + k * 1.6 || deep > 41 || hf.slopeAt(px, pz).ny < 0.72 || !free(px, pz, k * 0.6)) continue;
        const [cx, cz] = fromCourt(px, pz);
        if (Math.abs(cx) < 80 && Math.abs(cz) < 90 && (built(cx, cz, 0.7 + k) || CLAMS.some(([a, b, c]) => Math.hypot(cx - a, cz - b) < c * 1.7 + k))) continue;
        taken.push([px, pz, k * 0.6]);
        plant(name, px, pz, k, tints[Math.floor(rng.next() ** 1.6 * tints.length)]);
      }
    };
    for (const [x, z] of [[-22, 38], [22, 38], [-9, 49], [9, 49], [-17, 5], [17.5, 5]]) {
      const [px, pz] = courtAt(x, z);
      plant('redtree', px, pz, 1.15 + 0.25 * hash2(x, z), '#ffffff');
      taken.push([px, pz, 1.4]);
    }
    for (let i = 0; i < 96; i++) {
      const [a, r] = [i * 2.39996, 24 + 62 * Math.sqrt((i + 0.5) / 96)];
      const [x, z] = courtAt(Math.sin(a) * r, Math.cos(a) * r);
      patch(x, z, 6.5, 7 + Math.floor((r / 86) * 8), 0.9 + 0.4 * (r / 86));
    }
    for (let i = 0, made = 0; i < 4000 && made < 74; i++) {
      const [a, r] = [rng.range(0, TAU), SEA.r * Math.sqrt(rng.next())];
      const [x, z] = [SEA.x + Math.cos(a) * r, SEA.z + Math.sin(a) * r];
      const deep = SEA.level - hf.at(x, z);
      if (hf.waterAt(x, z) !== SEA || deep < 3 || deep > 17 || Math.hypot(x - SUNKEN.x, z - SUNKEN.z) < 100) continue;
      patch(x, z, rng.range(5, 10), rng.int(8, 17), rng.range(0.8, 1.2));
      made++;
    }
    for (const [name, , , , near] of KINDS) {
      const p = reef.pieces.get(name);
      const all = at[name];
      if (p && all?.length) w.places.crowds.push(new Crowd(w, p, reef.mat, all.map((q) => q[0]), 130, { near, colors: all.map((q) => q[1]), shadow: name === 'redtree' || name === 'tablecoral' }));
    }
    // Rocks close the ring, with gaps to swim through.
    if (crags) {
      const rock = cragMat({ c: '#5d7a76', top: '#8fb39a', moss: 0.5 });
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * TAU + hash2(i, 5) * 0.1;
        const r = 72 + 13 * hash2(i, 8);
        const [cx, cz] = [Math.sin(a) * r, Math.cos(a) * r];
        if (Math.abs(cx) < 11 && cz > 0) continue;
        const k = 2.2 + 4.2 * hash2(i, 3) ** 2;
        const [x, z] = courtAt(cx, cz);
        w.stand(crags, i % 2 ? 'boulder1' : 'boulder2', x, hf.at(x, z) - k * 0.45, z, hash2(i, 2) * TAU, { far: 190, fine: 50, scale: k, mat: rock, notes: false });
        w.heed({ solids: [{ x, z, hw: k * 0.62, hd: 0, rot: 0, y0: hf.at(x, z) - 1, y1: hf.at(x, z) + k * 0.7, free: true } as never], plats: [], lamps: [] });
      }
    }
    const b = new Builder();
    b.ball(0.3, 3, { c: '#e6fbff', c2: '#ffffff', kind: 5 });
    const pearl = new THREE.Mesh(b.build(), w.propMat);
    this.seat(pearl.position);
    pearl.visible = false;
    w.group.add(pearl);
    this.pearl = pearl;
  }
  /** Where the pearl lies. */
  seat(out: THREE.Vector3) {
    const [x, z] = courtAt(0, HALL.z - 4.1);
    return out.set(x, SUNKEN.h + HALL.up + 3.05, z);
  }
  /** The clams near a place, for the air that rises from them. */
  clams(p: THREE.Vector3, reach: number) {
    return CLAMS.map(([x, z, k]) => [...courtAt(x, z), k]).filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < reach);
  }

  update(cam: THREE.Vector3) {
    const m = this.pearl;
    if (!m) return;
    m.visible = !this.taken && Math.hypot(cam.x - m.position.x, cam.z - m.position.z) < 70;
    if (!m.visible) return;
    const t = U.uTime.value;
    m.position.y = SUNKEN.h + HALL.up + 3.05 + 0.07 * Math.sin(t * 0.9);
    m.scale.setScalar(1 + 0.03 * clamp(Math.sin(t * 1.7), -1, 1));
  }
}
