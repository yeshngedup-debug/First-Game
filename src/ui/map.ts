import chart from '../assets/ui/chart.webp?url';
import { ALL_BOSSES, GUARDIANS, WONDERS } from '../data/content';
import { SKYSEAT } from '../data/war';
import type { Game } from '../game';
import { LAIR } from '../data/week';
import { CAVE, HALF, HOME, RING, SHRINES, SIZE } from '../world/layout';

/** The painted chart of the world, and the round window on it that the compass shows. */
export class MapArt {
  private art = new Image();
  constructor(private g: Game) {
    this.art.src = chart;
  }

  /** Points of interest. `at` turns world metres into canvas units. */
  private marks(c: CanvasRenderingContext2D, at: (x: number, z: number) => [number, number]) {
    const s = this.g.state.s;
    const ink = (fill: string) => {
      c.fillStyle = fill;
      c.strokeStyle = 'rgba(16,26,24,.92)';
      c.lineWidth = 3;
      c.stroke();
      c.fill();
    };
    const dot = (x: number, z: number, r: number, fill: string) => {
      const [a, b] = at(x, z);
      c.beginPath();
      c.arc(a, b, r, 0, 7);
      ink(fill);
    };
    const gem = (x: number, z: number, r: number, fill: string) => {
      const [a, b] = at(x, z);
      c.beginPath();
      c.moveTo(a, b - r * 1.3);
      c.lineTo(a + r, b);
      c.lineTo(a, b + r * 1.3);
      c.lineTo(a - r, b);
      c.closePath();
      ink(fill);
    };
    for (const q of SHRINES) gem(q.x, q.z, 8.6, s.shrines.includes(q.id) ? '#8ff5df' : '#8d9890');
    for (const b of ALL_BOSSES) if (!(b.id in s.bosses)) gem(b.x, b.z, 7, GUARDIANS.find((q) => q.id === b.id)?.color ?? '#d8432f');
    gem(RING.x, RING.z, 7, '#ffcf9a');
    if (this.g.week?.awake) gem(LAIR.x, LAIR.z, 9, '#9fe4ff');
    if (this.g.home?.own) gem(CAVE.x, CAVE.z, 7, '#e8d2ff');
    for (const w of WONDERS) {
      if (s.found.includes(w.id)) dot(w.x, w.z, 6, '#ffd36a');
      else if (s.deeds.includes(`heard:${w.id}`)) dot(w.x, w.z, 4.6, '#fff4d8');
    }
    // The sects: a square court with its name's colour, the hero's own the brightest.
    for (const q of this.lands()) {
      const [a, b] = at(q.x, q.z);
      c.beginPath();
      c.rect(a - 6.5, b - 6.5, 13, 13);
      ink(q.mine ? '#63f0cd' : '#c9a24a');
      if (q.war) this.pulse(c, a, b);
    }
    for (const p of this.g.partners.list) dot(p.pos.x, p.pos.z, 7, p.def.color);
    const { realm } = this.g;
    if (realm.on) {
      const { rift } = realm.herd;
      if (rift.now) {
        dot(rift.at.x, rift.at.z, 13, 'rgba(230,40,70,.45)');
        gem(rift.at.x, rift.at.z, 8, '#ff3b58');
      }
      // Whoever is in sight is where they are seen, the rest where the realm last knew them.
      for (const [id, far] of realm.dots) {
        const p = realm.at(id);
        const [x, z] = p ? [p.x, p.z] : far;
        const dao = id === realm.me.dao?.id, team = realm.mate(id);
        dot(x, z, dao || team ? 7.5 : 5.4, dao ? '#ff9db4' : team ? '#7fc4ff' : '#f6fff2');
      }
      for (const q of realm.blood.marks.values()) if (q.id !== realm.id) {
        const [a, b] = at(q.pos.x, q.pos.z);
        this.pulse(c, a, b);
        gem(q.pos.x, q.pos.z, 9.5, '#ff2c1e');
      }
    }
    if (this.g.invasion.state !== 'calm') dot(HOME.x, HOME.z, 14, 'rgba(230,60,60,.6)');
  }

  /** A red ring that widens and fades: blood is shed there. */
  private pulse(c: CanvasRenderingContext2D, a: number, b: number) {
    const k = (this.g.time * 0.8) % 1;
    c.beginPath();
    c.arc(a, b, 10 + 22 * k, 0, 7);
    c.strokeStyle = `rgba(255,44,30,${(1 - k).toFixed(2)})`;
    c.lineWidth = 5;
    c.stroke();
  }
  /** Where sects stand, the hero's own among them. */
  lands() {
    const { realm, sect, state } = this.g;
    const at = (q: { x: number; z: number }, id: number, name: string, mine: boolean, palace = false) => ({ x: q.x, z: q.z, name, mine, palace, war: realm.wars.all.some((w) => w.b === id && w.palace === palace) });
    const all = realm.lands.filter((q) => q.at && q.id !== realm.me.sect?.id).map((q) => at(q.at!, q.id, q.name, false));
    if (sect.at) all.push(at(sect.at, realm.me.sect?.id ?? 0, state.s.sect.name, true));
    const q = realm.lands.find((o) => o.palace);
    if (q) all.push(at(SKYSEAT, q.id, q.name, q.id === realm.me.sect?.id, true));
    return all;
  }

  /** Round, north up. `half` is the canvas radius, `range` the metres it reaches. */
  mini(c: CanvasRenderingContext2D, half: number, range: number) {
    const { g } = this;
    const p = g.player.pos;
    const k = half / range;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    c.beginPath();
    c.arc(half, half, half, 0, 7);
    c.clip();
    c.fillStyle = '#dcc997';
    c.fillRect(0, 0, half * 2, half * 2);
    if (this.art.complete && this.art.naturalWidth) {
      const u = this.art.naturalWidth / SIZE;
      const w = range * 2 * u;
      c.drawImage(this.art, (p.x + HALF - range) * u, (p.z + HALF - range) * u, w, w, 0, 0, half * 2, half * 2);
    }
    const at = (x: number, z: number): [number, number] => [half + (x - p.x) * k, half + (z - p.z) * k];
    // What the player can see from here.
    c.save();
    c.translate(half, half);
    c.rotate(Math.PI - g.cam.yaw);
    const gr = c.createRadialGradient(0, 0, 4, 0, 0, half * 0.8);
    gr.addColorStop(0, 'rgba(255,252,232,.62)');
    gr.addColorStop(1, 'rgba(255,252,232,0)');
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, half * 0.8, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    c.fill();
    c.restore();
    this.marks(c, at);
    for (const e of g.enemies.list) {
      if (e.dead) continue;
      const [a, b] = at(e.pos.x, e.pos.z);
      c.beginPath();
      c.arc(a, b, 4.5, 0, 7);
      c.fillStyle = e.st === 'idle' ? '#a8583c' : '#ff3b28';
      c.strokeStyle = 'rgba(255,244,214,.85)';
      c.lineWidth = 2;
      c.stroke();
      c.fill();
    }
    // What lies beyond the rim is shown on it.
    const rim = (m: { x: number; z: number }, r: number, fill: string, line: string) => {
      let dx = (m.x - p.x) * k;
      let dz = (m.z - p.z) * k;
      const d = Math.hypot(dx, dz);
      if (d > half - 15) {
        dx *= (half - 15) / d;
        dz *= (half - 15) / d;
      }
      c.beginPath();
      c.arc(half + dx, half + dz, r, 0, 7);
      c.fillStyle = fill;
      c.strokeStyle = line;
      c.lineWidth = 4;
      c.stroke();
      c.fill();
    };
    if (g.quests.mark) rim(g.quests.mark, 9, '#ffd36a', '#7a1f16');
    for (const q of g.realm.blood.marks.values()) if (q.id !== g.realm.id) rim(q.pos, 11, '#ff2c1e', '#fff0d8');
    // The player.
    c.translate(half, half);
    c.rotate(Math.PI - g.player.yaw);
    c.beginPath();
    c.moveTo(0, -14);
    c.lineTo(10, 11);
    c.lineTo(0, 5.5);
    c.lineTo(-10, 11);
    c.closePath();
    c.fillStyle = '#fff8e2';
    c.strokeStyle = '#14302f';
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
    c.restore();
  }
}
