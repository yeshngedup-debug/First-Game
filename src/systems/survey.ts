import * as THREE from 'three';
import { bus } from '../core/state';
import type { Cost } from '../data/content';
import { barred, isCloudrest, siteCost } from '../data/sects';
import type { Game } from '../game';
import { GATE, HEART, PLOTS, SECT, YARDS, type Ground } from '../world/layout';

/** What the ground under somebody's feet is worth to a sect. */
export interface Site {
  /** Why nothing can be built here, or an empty string. */
  why: string;
  at: Ground | null;
  /** Metres the land has to be raised or cut on the whole. */
  rough: number;
  cost: Cost;
}
const POINTS = 144;
const V = new THREE.Vector3();

/** Looking for a place where a sect can stand: the outline of its ground goes along with whoever looks, and says whether it would do. */
export class Survey {
  on = false;
  site: Site = { why: 'Look for a place', at: null, rough: 0, cost: {} };
  private lines: { mesh: THREE.LineSegments; pts: [number, number][] }[] = [];
  private rim: THREE.Mesh;
  private group = new THREE.Group();
  private was = new THREE.Vector3(1e9, 0, 0);
  private due = 0;
  private good = new THREE.Color('#8ff5df');
  private bad = new THREE.Color('#ff5a48');

  constructor(private g: Game) {
    // A broad ribbon round the rim, and on the ground inside it the court, the gate and every hall.
    const ring = new THREE.BufferGeometry();
    ring.setAttribute('position', new THREE.BufferAttribute(new Float32Array((POINTS + 1) * 6), 3));
    ring.setIndex(Array.from({ length: POINTS }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat());
    const mat = (o: number) => new THREE.MeshBasicMaterial({ color: '#8ff5df', transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, fog: false });
    this.rim = new THREE.Mesh(ring, mat(0.72));
    this.rim.frustumCulled = false;
    const outline = (pts: [number, number][]) => {
      const seg: [number, number][] = [];
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2));
        for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) seg.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg.length * 3), 3));
      const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#8ff5df', transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
      mesh.frustumCulled = false;
      this.lines.push({ mesh, pts: seg });
      this.group.add(mesh);
    };
    outline(Array.from({ length: 48 }, (_, i) => [HEART[0] + Math.cos((i / 48) * 6.2832) * 17, HEART[1] + Math.sin((i / 48) * 6.2832) * 17]));
    const box = (x: number, z: number, r: number, w: number, d: number): [number, number][] => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + a * Math.cos(r) + b * Math.sin(r), z - a * Math.sin(r) + b * Math.cos(r)]);
    for (const [id, [x, z, r]] of Object.entries(PLOTS)) outline(box(x, z, r, YARDS[id][0] - 1, YARDS[id][1] - 0.6));
    outline(box(GATE[0], GATE[1], GATE[2], 7, 1.4));
    this.group.add(this.rim);
    this.group.visible = false;
    this.group.renderOrder = 4;
    g.scene.add(this.group);
  }

  /** What the land at a spot is good for. Whoever moves a sect may stay as near to its old place as they like. */
  judge(x: number, z: number): Site {
    const { world, sect, realm } = this.g;
    const mine = sect.at;
    const taken = [...realm.lands.filter((q) => q.at && q.id !== realm.me.sect?.id).map((q) => q.at!)];
    const near = Math.hypot(x - SECT.x, z - SECT.z) < 90;
    const s = world.survey(near ? SECT.x : x, near ? SECT.z : z);
    if ('why' in s) return { why: s.why, at: null, rough: 0, cost: {} };
    const why = barred(s.at.x, s.at.z, taken) ?? (mine && s.at.x === mine.x && s.at.z === mine.z ? 'The sect stands here already' : '');
    return { why, at: s.at, rough: s.rough, cost: sect.s.founded && !mine ? {} : siteCost(s.at, s.rough, mine ? sect.weight : 0) };
  }
  start() {
    this.on = true;
    this.was.setX(1e9);
    this.due = 0;
    bus.emit('toast', 'Walk or fly over the land. The outline shows whether a sect could stand there', 'info');
  }
  stop() {
    this.on = false;
    this.group.visible = false;
  }
  /** Where the ground would be, in words. */
  name(at = this.site.at) {
    return at ? (isCloudrest(at) ? 'Cloudrest Terrace' : this.g.world.region(at.x, at.z)) : '';
  }

  update(dt: number) {
    if (!this.on) return;
    const p = this.g.player.pos;
    this.group.visible = true;
    if ((this.due -= dt) > 0) return;
    this.due = 0.12;
    if (Math.hypot(p.x - this.was.x, p.z - this.was.z) < 0.6) return;
    this.was.copy(p);
    this.site = this.judge(p.x, p.z);
    const at = this.site.at ?? { x: p.x, z: p.z };
    const { hf } = this.g.world;
    const lift = (x: number, z: number) => Math.max(hf.at(x, z), hf.waterAt(x, z)?.level ?? -1e9) + 0.5;
    const rim = this.rim.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i <= POINTS; i++) {
      const a = (i / POINTS) * 6.2832;
      for (const [k, r] of [[0, SECT.r - 0.9], [1, SECT.r + 0.9]]) {
        V.set(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
        rim.setXYZ(i * 2 + k, V.x, lift(V.x, V.z), V.z);
      }
    }
    rim.needsUpdate = true;
    const c = this.site.why ? this.bad : this.good;
    (this.rim.material as THREE.MeshBasicMaterial).color.copy(c);
    for (const { mesh, pts } of this.lines) {
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      pts.forEach(([x, z], i) => pos.setXYZ(i, at.x + x, lift(at.x + x, at.z + z), at.z + z));
      pos.needsUpdate = true;
      (mesh.material as THREE.LineBasicMaterial).color.copy(c);
    }
  }
}
