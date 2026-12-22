import * as THREE from 'three';
import { bus } from '../core/state';
import { angleDelta, clamp, damp, dampAngle, rnd, Rng, smooth, TAU } from '../core/math';
import { BEASTS, BOSSES, qiNeed, type Beast, type Boss } from '../data/content';
import { BeastModel } from '../entities/beasts';
import type { Game } from '../game';
import { CAMPS, HALF, LAKE, SECT, SHRINES, VILLAGE, ZONES } from '../world/layout';
import type { Actor } from './player';

type St = 'idle' | 'chase' | 'windup' | 'strike' | 'recover' | 'hurt' | 'home' | 'dead';
const A = new THREE.Vector3();
const B = new THREE.Vector3();

export const beastHp = (lv: number) => 62 * Math.pow(1.275, lv);
export const beastAtk = (lv: number) => 9 * Math.pow(1.24, lv);

export class Enemy {
  pos = new THREE.Vector3();
  home = new THREE.Vector3();
  yaw = rnd.range(0, TAU);
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  scale: number;
  dead = false;
  st: St = 'idle';
  t = 0;
  name: string;
  /** Invaders march on the sect heart. */
  invader = false;
  goal: Actor | null = null;
  private wander = rnd.range(0, 4);
  private wx = 0;
  private wz = 0;
  private speed = 0;
  private hitOnce = false;
  private move: Beast['move'];
  private kv = new THREE.Vector3();
  private cool = rnd.range(0.3, 1.4);
  private tele: { stop: () => void } | null = null;
  private stagger = 0;
  private alt = 0;
  private enraged = false;

  constructor(private g: Game, public kind: string, public def: Beast, public model: BeastModel, public lv: number, public boss: Boss | null) {
    this.scale = (def.scale ?? 1) * (boss ? 1.75 : rnd.range(0.94, 1.08));
    this.maxHp = this.hp = beastHp(lv) * def.hp * (boss ? (kind === 'lord' ? 8 : 11) : 1);
    this.atk = beastAtk(lv) * def.atk * (boss ? 1.5 : 1);
    this.radius = def.radius * this.scale;
    this.name = boss?.name ?? def.name;
    this.move = def.move;
    model.rig.group.scale.setScalar(this.scale);
    this.alt = def.flying ? 3.2 : 0;
  }
  center(out: THREE.Vector3) {
    return out.copy(this.pos).setY(this.pos.y + (this.def.flying ? 1.1 : 0.75) * this.scale);
  }
  get top() {
    return this.pos.y + (this.def.body === 'ape' || this.def.body === 'brute' || this.def.body === 'lord' ? 2.4 : this.def.body === 'tortoise' ? 2.2 : 1.55) * this.scale;
  }
  private go(s: St) {
    this.st = s;
    this.t = 0;
  }

  hurt(dmg: number, from: THREE.Vector3, crit = false, heavy = false) {
    if (this.dead) return;
    const { g } = this;
    this.hp -= dmg;
    this.model.rig.fx.uFlash.value = (crit ? 1 : 0.65) * (this.boss ? 0.4 : 1);
    this.center(A);
    g.ui.number(B.copy(A).setY(this.top), String(Math.ceil(dmg)), crit ? 'crit' : 'dmg');
    g.vfx.burst(A, this.def.demon ? '#ff6a7a' : '#fff0c0', { n: crit ? 16 : 7, speed: crit ? 8 : 5, size: 0.24, life: 0.35 });
    g.audio.play(crit ? 'crit' : 'hit');
    if (this.st === 'idle' || this.st === 'home') {
      this.go('chase');
      g.enemies.alert(this);
    }
    // A beast fighting for its life defends where it stands, instead of retreating to heal mid-fight.
    if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 28) this.home.copy(this.pos);
    B.copy(this.pos).sub(from).setY(0).normalize();
    this.kv.addScaledVector(B, (heavy ? 9 : 3.5) / (this.boss ? 6 : this.radius + 0.4));
    // Heavy blows break an attack; light ones chip toward a stagger.
    this.stagger += dmg / this.maxHp + (heavy ? 0.3 : 0);
    if (this.stagger > (this.boss ? 1.3 : 0.45) && this.st !== 'strike') {
      this.stagger = 0;
      this.tele?.stop();
      this.go('hurt');
    }
    if (this.hp <= 0) this.die();
  }
  private die() {
    const { g } = this;
    this.dead = true;
    this.tele?.stop();
    this.go('dead');
    this.center(A);
    g.vfx.burst(A, this.def.demon ? '#ff5a6a' : '#bff4e0', { n: this.boss ? 60 : 20, speed: this.boss ? 11 : 6, up: 2, size: 0.34, life: 0.8 });
    g.audio.play('die');
    const s = g.state;
    const over = s.level - this.lv;
    const qi = qiNeed(this.lv) * 0.115 * Math.sqrt(this.def.hp) * (this.boss ? 7 : 1) * (over > 2 ? Math.pow(0.78, over - 2) : 1);
    g.loot.drop(A, 'qi', qi);
    const more = !this.def.demon && s.boon('bai') ? 1.3 : 1;
    if (this.boss) for (const [id, n] of this.boss.drops) g.loot.drop(A, id, n);
    else
      for (const [id, p, a, b] of this.def.drops) {
        if (rnd.chance(p * more)) g.loot.drop(A, id, rnd.int(a, b));
      }
    if (this.boss) {
      s.s.bosses[this.boss.id] = s.s.play;
      g.slow = 0.9;
      g.shake = 0.9;
      g.audio.play('gong');
      bus.emit('boss', this.boss.id);
    }
    bus.emit('kill', this.kind, this);
  }

  /** Dragged back through the rift: no spoils. */
  banish() {
    if (this.dead) return;
    this.dead = true;
    this.tele?.stop();
    this.go('dead');
    this.g.vfx.burst(this.center(A), '#ff5a6a', { n: 20, implode: true, spread: 2, size: 0.4, life: 0.8 });
  }

  /** Choose who to fight. Invaders divide between the heart and whoever stands in the way. */
  private pick(): Actor | null {
    const { g } = this;
    const foes: Actor[] = [g.player, ...g.partners.fighters, ...(this.invader ? g.sect.guards : [])];
    let best: Actor | null = null;
    let bd = this.invader ? 11 : this.boss ? 46 : 32;
    for (const f of foes) {
      if (!f.alive) continue;
      const d = f.pos.distanceTo(this.pos) * (f === g.player ? 0.85 : 1);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best ?? (this.invader ? g.sect.heart : null);
  }

  update(dt: number) {
    const { g, def } = this;
    this.t += dt;
    const w = g.world;
    let vx = 0;
    let vz = 0;
    const anim = { speed: 0, state: 'move' as 'move' | 'windup' | 'strike' | 'hurt' | 'dead', t: 0, ground: this.under };
    this.stagger = Math.max(0, this.stagger - dt * 0.16);
    if (this.st === 'dead') {
      anim.state = 'dead';
      this.model.rig.fade(clamp((this.t - 0.9) / 0.8));
      if (def.flying) this.pos.y = damp(this.pos.y, w.ground(this.pos.x, this.pos.z, this.pos.y), 4, dt);
    } else {
      this.cool -= dt;
      const tgt = this.st === 'idle' || this.st === 'home' ? null : (this.goal = this.pick());
      const pd = g.player.alive ? this.pos.distanceTo(g.player.pos) : 1e9;
      const homeD = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
      if (this.boss && !this.enraged && this.hp < this.maxHp * 0.5) {
        this.enraged = true;
        g.audio.play('roar');
        g.vfx.ring(this.center(A), '#ff6a4a', 9, 0.7);
        g.shake = Math.max(g.shake, 0.5);
        bus.emit('toast', `${this.name} is enraged`, 'bad');
      }
      if (this.st === 'idle' || this.st === 'home') {
        // Wounds close once a fight is over, and a boss's fury goes with them.
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25 * dt);
        if (this.hp >= this.maxHp) this.enraged = false;
      }
      switch (this.st) {
        case 'idle': {
          this.wander -= dt;
          if (this.wander < 0) {
            this.wander = rnd.range(2.5, 6);
            const a = rnd.range(0, TAU);
            const r = rnd.chance(0.4) ? 0 : 1;
            this.wx = Math.sin(a) * r;
            this.wz = Math.cos(a) * r;
            if (homeD > 9) {
              this.wx = (this.home.x - this.pos.x) / homeD;
              this.wz = (this.home.z - this.pos.z) / homeD;
            }
          }
          vx = this.wx * 1.5;
          vz = this.wz * 1.5;
          const sight = this.boss ? 24 : this.invader ? 60 : def.demon ? 19 : 12.5;
          const dy = Math.abs(g.player.pos.y - this.pos.y);
          if (this.invader || (pd < sight && dy < 12 && g.player.alive && !g.ui.talking)) {
            this.go('chase');
            g.enemies.alert(this);
            if (this.boss) {
              g.audio.play('roar');
              bus.emit('banner', this.name, 'The master of these lands has seen you', 'bad');
            }
          }
          break;
        }
        case 'home': {
          const d = homeD || 1;
          vx = ((this.home.x - this.pos.x) / d) * def.speed;
          vz = ((this.home.z - this.pos.z) / d) * def.speed;
          if (d < 3) this.go('idle');
          break;
        }
        case 'chase': {
          if (!tgt || (!this.invader && homeD > (this.boss ? 70 : 48))) {
            this.go('home');
            break;
          }
          const dx = tgt.pos.x - this.pos.x;
          const dz = tgt.pos.z - this.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          const reach = (this.move === 'bolt' ? def.reach * 0.8 : this.move === 'charge' ? 7 : def.reach * 0.75) * (this.boss ? 1.25 : 1) + tgt.radius;
          this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 7, dt);
          if (d > reach) {
            vx = (dx / d) * def.speed;
            vz = (dz / d) * def.speed;
          } else if (this.move === 'bolt' && d < 5) {
            vx = (-dx / d) * def.speed * 0.6;
            vz = (-dz / d) * def.speed * 0.6;
          } else if (this.cool > 0) {
            // Circle while waiting for an opening.
            const s = this.home.x % 2 > 0 ? 1 : -1;
            vx = (-dz / d) * s * 1.9;
            vz = (dx / d) * s * 1.9;
          }
          const vert = Math.abs(tgt.pos.y - this.pos.y);
          if (d <= reach + 0.6 && this.cool <= 0 && (vert < 5 || this.move === 'bolt') && g.enemies.token(this)) this.wind(tgt);
          break;
        }
        case 'windup': {
          const wt = this.windT;
          anim.state = 'windup';
          anim.t = clamp(this.t / wt);
          if (tgt && this.t < wt * 0.45 && this.move !== 'charge') this.yaw = dampAngle(this.yaw, Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z), 6, dt);
          if (this.t >= wt) {
            this.go('strike');
            this.hitOnce = false;
            this.release();
          }
          break;
        }
        case 'strike': {
          const dur = this.move === 'charge' ? 0.55 : 0.34;
          anim.state = 'strike';
          anim.t = clamp(this.t / dur);
          if (this.move === 'charge') {
            const v = (this.boss ? 13 : 9.5) / 0.55;
            vx = Math.sin(this.yaw) * v;
            vz = Math.cos(this.yaw) * v;
            anim.speed = 9;
            this.sweep(this.radius + 0.75);
          }
          if (this.t >= dur) this.go('recover');
          break;
        }
        case 'recover':
          if (this.t > (this.boss ? 0.55 : 0.7)) {
            this.cool = rnd.range(0.5, 1.7) * (this.boss ? 0.5 : 1);
            this.go('chase');
          }
          break;
        case 'hurt':
          anim.state = 'hurt';
          if (this.t > 0.42) this.go('chase');
          break;
      }
    }
    this.pos.x += (vx + this.kv.x) * dt;
    this.pos.z += (vz + this.kv.z) * dt;
    this.kv.multiplyScalar(Math.exp(-7 * dt));
    if (!this.dead) {
      w.collide(this.pos, Math.min(0.8, this.radius));
      const h = w.ground(this.pos.x, this.pos.z, this.pos.y + 1.5);
      if (def.flying) {
        const ty = Math.max(h + (this.st === 'recover' || this.st === 'hurt' ? 0.7 : this.alt), this.goal && this.st === 'chase' ? this.goal.pos.y + 1.4 : -99);
        this.pos.y = damp(this.pos.y, ty, 2.4, dt);
      } else this.pos.y = h > this.pos.y ? damp(this.pos.y, h, 24, dt) : Math.max(h, this.pos.y - 22 * dt);
    }
    const sp = Math.hypot(vx, vz);
    this.speed = damp(this.speed, sp, 9, dt);
    if (sp > 0.4 && (this.st === 'idle' || this.st === 'home')) this.yaw = dampAngle(this.yaw, Math.atan2(vx, vz), 5, dt);
    anim.speed = Math.max(anim.speed, this.speed / Math.sqrt(this.scale));
    const q = this.model.rig.group;
    q.position.copy(this.pos);
    q.rotation.y = this.yaw;
    this.model.animate(dt, anim);
  }

  private under = (x: number, z: number) => this.g.world.ground(x, z, this.pos.y + 1.5);

  private get windT() {
    return this.def.windup * (this.enraged ? 0.72 : 1) * (this.boss ? 1.1 : 1);
  }
  private wind(t: Actor) {
    const { g, def } = this;
    // Bosses mix in a second move.
    this.move = this.boss && rnd.chance(0.42) ? (def.move === 'slam' ? 'charge' : 'slam') : def.move;
    this.go('windup');
    this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    const dur = this.windT;
    if (this.move === 'charge') this.tele = g.vfx.lane(this.pos, this.yaw, this.boss ? 14.5 : 10.5, this.radius * 2 + 1, dur);
    else if (this.move === 'slam') this.tele = g.vfx.circle(this.slamAt(A), this.slamR, dur);
    else if (this.move === 'bite') this.tele = g.vfx.circle(this.slamAt(A), 1.9 * this.scale, dur);
    else if (this.boss) this.tele = g.vfx.circle(this.pos, 2.2 * this.scale, dur, '#ff9a4a');
    else {
      this.center(A);
      g.vfx.burst(A, this.boltColor, { n: 12, implode: true, spread: 1.5, life: dur * 0.8, size: 0.25 });
      this.tele = null;
    }
  }
  private get slamR() {
    return this.boss ? 6.2 : this.def.reach * 0.78 * this.scale;
  }
  private get boltColor() {
    return this.def.body === 'crane' ? '#8fc0ff' : '#ff9a4a';
  }
  private slamAt(out: THREE.Vector3) {
    const f = this.move === 'bite' ? 1.5 * this.scale : this.boss ? 1.2 : this.radius * 0.9;
    out.copy(this.pos).add(B.set(Math.sin(this.yaw) * f, 0, Math.cos(this.yaw) * f));
    out.y = this.g.world.ground(out.x, out.z, this.pos.y + 1);
    return out;
  }
  private victims() {
    const g = this.g;
    return [g.player, ...g.partners.fighters, ...(this.invader ? [...g.sect.guards, g.sect.heart] : [])].filter((v) => v.alive);
  }
  private release() {
    const { g } = this;
    if (this.move === 'slam' || this.move === 'bite') {
      const slam = this.move === 'slam';
      const at = this.slamAt(new THREE.Vector3());
      const r = slam ? this.slamR : 1.9 * this.scale;
      if (slam) {
        g.audio.play('slam');
        g.vfx.ring(A.copy(at).setY(at.y + 0.25), this.def.body === 'ape' ? '#cfeaff' : '#ffb07a', r * 1.25, 0.5);
        g.vfx.burst(at, this.def.body === 'ape' ? '#e8f6ff' : '#e0b890', { n: 18, speed: 7, up: 4, size: 0.4, spread: r * 0.5, life: 0.6 });
        if (at.distanceTo(g.player.pos) < 16) g.shake = Math.max(g.shake, 0.3);
      } else {
        this.kv.add(B.set(Math.sin(this.yaw) * 7, 0, Math.cos(this.yaw) * 7));
        g.audio.play('swing');
      }
      for (const v of this.victims()) if (Math.hypot(v.pos.x - at.x, v.pos.z - at.z) < r + v.radius && Math.abs(v.pos.y - at.y) < 2.6) v.hurt(this.atk * (slam && this.boss ? 1.35 : 1), this.pos);
    } else if (this.move === 'bolt') {
      const t = this.goal;
      if (!t) return;
      const n = this.boss ? 5 : 1;
      g.audio.play('bolt');
      for (let i = 0; i < n; i++) {
        const from = this.center(new THREE.Vector3());
        const dir = new THREE.Vector3(t.pos.x, t.pos.y + 0.9, t.pos.z).sub(from).normalize();
        dir.applyAxisAngle(B.set(0, 1, 0), (i - (n - 1) / 2) * 0.24);
        g.vfx.shot('orb', {
          pos: from.addScaledVector(dir, this.radius), dir, speed: this.boss ? 14 : 15.5, life: 2, color: this.boltColor, size: this.boss ? 1.7 : 1.1,
          step: (s) => {
            for (const v of this.victims()) {
              A.copy(v.pos).setY(v.pos.y + 0.9);
              if (A.distanceTo(s.pos) < v.radius + 0.55) {
                v.hurt(this.atk * 0.9, s.pos);
                g.vfx.burst(s.pos, this.boltColor, { n: 14, speed: 6 });
                return true;
              }
            }
            return s.pos.y < g.world.ground(s.pos.x, s.pos.z, s.pos.y + 1);
          },
        });
      }
    } else g.audio.play('heavy');
  }
  private sweep(r: number) {
    if (this.hitOnce) return;
    for (const v of this.victims())
      if (Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) < r + v.radius && Math.abs(v.pos.y - this.pos.y) < 2.2) {
        this.hitOnce = true;
        v.hurt(this.atk * 1.15, this.pos);
      }
  }
  calm() {
    if (this.dead || this.invader || this.st === 'idle') return;
    this.tele?.stop();
    this.go('home');
  }
}

interface CampSpot {
  x: number;
  z: number;
  kind: string;
  lv: number;
  n: number;
  live: Enemy[];
  /** Playtime at which this camp fills again. */
  back: number;
  boss: Boss | null;
}

export class Enemies {
  list: Enemy[] = [];
  camps: CampSpot[] = [];
  /** 0..1, eases the camera back near a boss. */
  bossNear = 0;
  boss: Enemy | null = null;
  private pool = new Map<string, BeastModel[]>();
  private scan = 0;

  constructor(private g: Game) {
    const rng = new Rng(606);
    const hf = g.world.hf;
    for (const c of CAMPS) {
      const z = ZONES.find((q) => q.id === c.zone);
      let made = 0;
      for (let i = 0; i < 900 && made < c.camps; i++) {
        const a = rng.range(0, TAU);
        const r = Math.sqrt(rng.next()) * (z ? z.r - 40 : 400);
        const x = (z ? z.x : 40) + Math.sin(a) * r;
        const y = (z ? z.z : 330) + Math.cos(a) * r;
        if (Math.abs(x) > HALF - 90 || Math.abs(y) > HALF - 90) continue;
        if (hf.biomeAt(x, y) !== c.zone || hf.slopeAt(x, y).ny < 0.86) continue;
        if (Math.hypot(x - VILLAGE.x, y - VILLAGE.z) < 92 || Math.hypot(x - SECT.x, y - SECT.z) < 118) continue;
        if (Math.hypot(x - LAKE.x, y - LAKE.z) < LAKE.r + 30 || hf.at(x, y) < 25) continue;
        if (SHRINES.some((s) => Math.hypot(s.x - x, s.z - y) < 34)) continue;
        if (BOSSES.some((s) => Math.hypot(s.x - x, s.z - y) < 48)) continue;
        if (this.camps.some((s) => Math.hypot(s.x - x, s.z - y) < 46)) continue;
        const lv = c.lv[0] + Math.round((made / Math.max(1, c.camps - 1)) * (c.lv[1] - c.lv[0]));
        this.camps.push({ x, z: y, kind: c.kind, lv, n: c.n, live: [], back: 0, boss: null });
        made++;
      }
    }
    // Plains camps get harder with distance from the village.
    const plain = this.camps.filter((c) => c.kind === 'wolf' && hf.biomeAt(c.x, c.z) === 'plain').sort((a, b) => Math.hypot(a.x - VILLAGE.x, a.z - VILLAGE.z) - Math.hypot(b.x - VILLAGE.x, b.z - VILLAGE.z));
    plain.forEach((c, i) => (c.lv = Math.floor(i / 3)));
    for (const b of BOSSES) this.camps.push({ x: b.x, z: b.z, kind: b.kind, lv: b.level, n: 1, live: [], back: 0, boss: b });
  }

  spawn(kind: string, lv: number, x: number, z: number, boss: Boss | null = null) {
    const def = BEASTS[kind];
    const key = def.body + (boss ? '*' : '');
    const model = this.pool.get(key)?.pop() ?? new BeastModel(def.body, !!boss);
    model.rig.reset();
    const e = new Enemy(this.g, kind, def, model, lv, boss);
    e.pos.set(x, this.g.world.ground(x, z, this.g.world.hf.at(x, z) + 1), z);
    e.home.copy(e.pos);
    this.list.push(e);
    this.g.scene.add(model.rig.group);
    return e;
  }
  private remove(e: Enemy) {
    this.g.scene.remove(e.model.rig.group);
    const key = e.def.body + (e.boss ? '*' : '');
    const p = this.pool.get(key) ?? [];
    p.push(e.model);
    this.pool.set(key, p);
    this.list.splice(this.list.indexOf(e), 1);
    for (const c of this.camps) {
      const i = c.live.indexOf(e);
      if (i >= 0) c.live.splice(i, 1);
    }
  }

  update(dt: number) {
    const { g } = this;
    const p = g.player.pos;
    const now = g.state.s.play;
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.5;
      for (const c of this.camps) {
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < 125 && !c.live.length && now >= c.back) {
          if (c.boss && now - (g.state.s.bosses[c.boss.id] ?? -1e9) < 900) continue;
          c.back = now + (c.boss ? 60 : 75);
          for (let i = 0; i < c.n; i++) {
            const a = (i / c.n) * TAU + c.x;
            c.live.push(this.spawn(c.kind, c.lv, c.x + Math.sin(a) * (c.boss ? 0 : 4.5), c.z + Math.cos(a) * (c.boss ? 0 : 4.5), c.boss));
          }
        }
      }
      // A camp leaves as one, so a beast wandering at the edge of sight never goes missing from its pack.
      const held = new Set<Enemy>();
      for (const c of this.camps) {
        const far = Math.hypot(c.x - p.x, c.z - p.z) > 175;
        for (const e of [...c.live]) {
          if (!far) held.add(e);
          else if (!e.dead) this.remove(e);
        }
      }
      for (const e of [...this.list]) if (!held.has(e) && !e.invader && !e.dead && e.pos.distanceTo(p) > 175) this.remove(e);
    }
    this.boss = null;
    for (const e of [...this.list]) {
      const d = e.pos.distanceTo(p);
      e.model.rig.setOutline(d < 38);
      e.update(dt);
      // Thin out a beast that stands between the lens and the player.
      if (!e.dead) e.model.rig.fade(smooth(e.radius * 2.4 + 0.6, e.radius * 1.2 + 0.3, e.center(A).distanceTo(g.cam.cam.position)) * 0.85);
      if (e.dead && e.t > 1.75) {
        for (const c of this.camps) if (c.live.includes(e)) c.back = now + (c.boss ? 900 : 75);
        this.remove(e);
      }
      if (e.boss && !e.dead && d < 60 && e.st !== 'idle' && e.st !== 'home') this.boss = e;
    }
    this.bossNear = damp(this.bossNear, this.boss ? 1 : 0, 1.5, dt);
    // Keep bodies apart.
    for (let i = 0; i < this.list.length; i++)
      for (let j = i + 1; j < this.list.length; j++) {
        const a = this.list[i];
        const b = this.list[j];
        if (a.dead || b.dead) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const r = a.radius + b.radius;
        const d = Math.hypot(dx, dz);
        if (d >= r || d < 1e-3) continue;
        const k = ((r - d) / d) * 0.5;
        a.pos.x -= dx * k;
        a.pos.z -= dz * k;
        b.pos.x += dx * k;
        b.pos.z += dz * k;
      }
  }

  /** Closest living enemy, favouring what the player faces. */
  pick(pos: THREE.Vector3, yaw: number, range: number) {
    let best: Enemy | null = null;
    let bs = range;
    for (const e of this.list) {
      if (e.dead) continue;
      const d = e.pos.distanceTo(pos) - e.radius;
      if (d > range) continue;
      const a = Math.abs(angleDelta(yaw, Math.atan2(e.pos.x - pos.x, e.pos.z - pos.z)));
      const s = d * (1 + a * 0.35) * (e.st === 'idle' ? 1.5 : 1);
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    return best;
  }
  within(p: THREE.Vector3, r: number) {
    return this.list.filter((e) => !e.dead && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < r + e.radius && Math.abs(e.center(A).y - p.y) < r + 1.3 * e.scale);
  }
  touch(p: THREE.Vector3, r: number) {
    return this.list.find((e) => !e.dead && e.center(A).distanceTo(p) < r + e.radius) ?? null;
  }
  threat(p: THREE.Vector3, r: number) {
    return this.list.some((e) => !e.dead && e.st !== 'idle' && e.st !== 'home' && e.pos.distanceTo(p) < r);
  }
  /** At most two attackers commit at once; bosses and invaders ignore the queue. */
  token(me: Enemy) {
    if (me.boss) return true;
    return this.list.filter((e) => e !== me && e.goal === me.goal && (e.st === 'windup' || e.st === 'strike')).length < (me.invader ? 4 : 2);
  }
  alert(from: Enemy) {
    for (const e of this.list) if (e !== from && e.st === 'idle' && e.kind === from.kind && e.pos.distanceTo(from.pos) < 13) e.st = 'chase';
  }
  calmAll() {
    this.list.forEach((e) => e.calm());
  }
  push(p: THREE.Vector3, r: number) {
    for (const e of this.list) {
      if (e.dead || Math.abs(e.pos.y - p.y) > 2) continue;
      const dx = p.x - e.pos.x;
      const dz = p.z - e.pos.z;
      const d = Math.hypot(dx, dz);
      const R = r + e.radius * 0.85;
      if (d < R && d > 1e-3) {
        p.x = e.pos.x + (dx / d) * R;
        p.z = e.pos.z + (dz / d) * R;
      }
    }
  }
}
