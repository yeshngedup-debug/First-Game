import * as THREE from 'three';
import { bus } from '../core/state';
import { rnd } from '../core/math';
import type { Game } from '../game';
import { GLOW, type Lamp } from '../world/architecture';
import { LAMPS, SEAT, STELES } from '../world/courts';
import { turfAt } from '../world/isles';
import { EMPTY, ORCHARD, PILLAR } from '../world/layout';
import { Builder, propMat } from '../world/materials';

const A = new THREE.Vector3();
/** What the three stones say, from the first to the last. */
const WORDS: [title: string, text: string][] = [
  ['The first stele', 'Here is the Empty Court. Nine seats were set for those who would come after, and one was set higher, for whoever would look after the nine. The masons were told that the first guests would arrive within a year or two. They left the lamps burning.'],
  ['The second stele', 'I, Gu Changsheng, came up on foot, before there was a road. I bowed to every seat. I waited a hundred years for somebody to bow back. Then I stopped counting the years. The lady in the orchard does that better than I do.'],
  ['The third stele', 'Today I broke the pillar. Whoever climbs it now will turn round halfway and go home to people they know. If you can read this, you did not turn round. I am sorry. If you know how to mend it, I will not stand in your way for long.'],
];

/** What there is to do in the upper heavens: lamps to light, stones to read, a pillar to mend, and a seat. */
export class Courts {
  private flames: THREE.Mesh[] = [];
  private lamps: Lamp[] = [];
  private light = 0;
  private shown = -1;
  constructor(private g: Game) {
    const b = new Builder();
    b.add(new THREE.OctahedronGeometry(0.26), { c: '#cfeaff', c2: '#ffffff', kind: 5, s: [1, 1.35, 1] });
    const geo = b.build();
    LAMPS.forEach(({ x, z }) => {
      const m = new THREE.Mesh(geo, propMat), y = turfAt(ORCHARD, x, z) + 2.5;
      m.position.set(x, y, z);
      m.visible = false;
      g.scene.add(m);
      this.flames.push(m);
      this.lamps.push({ x, y, z, r: 13, c: GLOW });
    });
  }
  private did(id: string) {
    return this.g.state.s.deeds.includes(id);
  }
  private deed(id: string) {
    if (!this.did(id)) this.g.state.s.deeds.push(id);
    this.g.state.save();
  }
  private beaten(id: string) {
    return id in this.g.state.s.bosses;
  }
  private by(q: { x: number; z: number }, r: number, y: number) {
    const { pos } = this.g.player;
    return Math.hypot(pos.x - q.x, pos.z - q.z) < r && Math.abs(pos.y - y) < 6;
  }

  use(): { icon: string; label: string; act: () => void } | null {
    const { pos } = this.g.player;
    if (pos.y > ORCHARD.top - 20) {
      const i = LAMPS.findIndex((q, n) => !this.did(`up:lamp${n}`) && this.by(q, 3.4, ORCHARD.top));
      if (i >= 0) return { icon: 'flame', label: 'Light the lamp', act: () => this.kindle(i) };
      const k = STELES.findIndex((q) => this.by(q, 3.6, EMPTY.top));
      if (k >= 0) return { icon: 'map', label: 'Read the stele', act: () => this.read(k) };
      if (this.by(SEAT, 3.6, EMPTY.top + 3) && this.did('up:pillar')) return { icon: 'crown', label: this.did('up:seat') ? 'Sit down again' : 'Sit down', act: () => this.sit() };
    }
    if (this.beaten('first') && !this.did('up:pillar') && pos.y > PILLAR.h + 100 && Math.hypot(pos.x - PILLAR.x, pos.z - PILLAR.z) < 20) return { icon: 'hand', label: 'Set your hand to the pillar', act: () => this.mend() };
    return null;
  }
  private kindle(i: number) {
    const { g } = this;
    this.deed(`up:lamp${i}`);
    g.player.salute('bow');
    g.audio.play('chest');
    const at = this.flames[i].position;
    g.vfx.burst(at, '#cfeaff', { n: 40, speed: 4, up: 2, size: 0.3, life: 1.2, grav: -0.5 });
    g.vfx.beam(A.set(at.x, at.y - 2.4, at.z), '#cfeaff', 1.4, 40, 1.6);
    const left = LAMPS.filter((_, n) => !this.did(`up:lamp${n}`)).length;
    bus.emit('toast', left ? `The lamp burns. ${left === 1 ? 'One is' : `${left} are`} still dark` : 'All five burn. In the middle of the orchard somebody stops counting', 'good');
  }
  private read(i: number) {
    const { g } = this;
    g.ui.read(...WORDS[i], () => {
      if (this.did(`up:stele${i}`)) return;
      this.deed(`up:stele${i}`);
      g.audio.play('stage');
    });
  }
  private mend() {
    const { g } = this;
    this.deed('up:pillar');
    g.player.salute('bow');
    g.audio.play('realm');
    g.shake = Math.max(g.shake, 0.9);
    const at = g.player.pos.clone();
    for (let i = 0; i < 9; i++) g.later(i * 0.28, () => {
      g.vfx.ring(A.copy(at).setY(at.y + i * 3), i % 2 ? '#fff2c8' : '#ffd27a', 6 + i * 2.4, 1.1);
      g.vfx.burst(A, '#ffe6a8', { n: 26, speed: 7, up: 5, size: 0.36, life: 1.5, spread: 3 });
    });
    this.light = 0;
    g.later(2.4, () => bus.emit('banner', 'The pillar stands again', 'Not in stone. Whoever looks north from now on sees where the way up begins', 'gold'));
  }
  private sit() {
    const { g } = this;
    if (this.did('up:seat')) return g.ui.panels.open('lives');
    this.deed('up:seat');
    g.audio.play('realm');
    g.vfx.beam(g.player.pos, '#ffe6a8', 3, 90, 3);
    for (let i = 0; i < 9; i++) {
      // A light over each of the nine cushions, one after another.
      const a = Math.PI * (0.08 + (i / 8) * 0.84), [x, z] = [EMPTY.x + Math.cos(a) * 22.5, EMPTY.z + Math.sin(a) * 22.5];
      g.later(0.4 + i * 0.35, () => g.vfx.beam(A.set(x, EMPTY.top + 2, z), '#cfeaff', 1.1, 26, 2.6));
    }
    g.later(3.8, () => bus.emit('banner', 'It feels like a seat', 'Below, at the foot of the light, somebody has begun to climb', 'gold'));
    g.state.honour('keeper');
    g.later(9, () => bus.emit('toast', 'Whoever sits here can also let go of all of it, and begin again. Sit down once more when you want to know how', 'info'));
  }

  update(dt: number) {
    const { g } = this, { pos } = g.player;
    const lit = LAMPS.reduce((n, _, i) => n | (Number(this.did(`up:lamp${i}`)) << i), 0);
    if (lit !== this.shown) {
      this.shown = lit;
      this.flames.forEach((m, i) => {
        m.visible = !!(lit & (1 << i));
        if (m.visible) g.world.extra.add(this.lamps[i]);
        else g.world.extra.delete(this.lamps[i]);
      });
    }
    // What has been mended is seen from all over the north, and best at night.
    this.light -= dt;
    if (this.light <= 0 && this.did('up:pillar') && Math.hypot(pos.x - PILLAR.x, pos.z - PILLAR.z) < 2600) {
      this.light = 2.8;
      g.vfx.beam(A.set(PILLAR.x, PILLAR.h + 100, PILLAR.z), '#ffe2a0', 5, 420, 3.8);
    }
    if (pos.y > ORCHARD.top - 30 && Math.hypot(pos.x - ORCHARD.x, pos.z - ORCHARD.z) < 60 && rnd.chance(dt * 9)) g.vfx.mote(pos.x + rnd.range(-16, 16), pos.y + rnd.range(2, 9), pos.z + rnd.range(-16, 16), rnd.chance(0.3) ? '#ffe9b0' : '#cfe4ff', 0.14, 3, -0.9);
  }
}
