import * as THREE from 'three';
import { SKYSEAT } from '../data/war';
import { PALACE_AT } from './layout';
import type { Kit } from './models';
import { CLOTH, Colours, HeartStone } from './sectland';
import type { World } from './world';

/** Where the colours of whoever holds the palace fly: metres from its middle, height above its front court, and the way they hang. */
const FLAGS: [number, number, number][] = [[13.5, 62, 42], [13.5, 36, 42], [15, 99, 18], [16, 142, 0], [16, 126, 0]];

/** What a sect puts up in the Sky Palace: its heart crystal over the great seal before the hall, and its colours along the way up. */
export class SkySeat {
  readonly heart = new HeartStone(SKYSEAT.x, SKYSEAT.h, SKYSEAT.z);
  private colours = new Colours('Ninefold Sky');
  private group = new THREE.Group();
  constructor(w: World, kit: Kit | null) {
    w.group.add(this.heart.group, this.group);
    if (!kit) return;
    for (const [a, z, y] of FLAGS) for (const s of [1, -1]) {
      const [px, py, pz, turn] = [PALACE_AT.x + s * a, PALACE_AT.top + y, PALACE_AT.z + z, s > 0 ? 0 : Math.PI];
      w.stand(kit, 'bannerpost', px, py, pz, turn, { far: 900, afloat: true });
      const m = new THREE.Mesh(this.colours.drape, this.colours.cloth);
      m.position.set(px, py + CLOTH.y, pz);
      m.rotation.y = turn;
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
  }
  /** Who lives here, or nobody. */
  hold(name: string | null) {
    this.colours.style(name ?? 'Ninefold Sky');
  }
  update(cam: THREE.Vector3, t: number) {
    const d = Math.hypot(cam.x - SKYSEAT.x, cam.y - SKYSEAT.h, cam.z - SKYSEAT.z);
    this.heart.group.visible = d < 900;
    this.group.visible = d < 700;
    if (d < 900) this.heart.turn(t);
  }
}
