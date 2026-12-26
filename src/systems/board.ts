import { bus } from '../core/state';
import type { Cost } from '../data/content';
import { dayChest, drawTasks, TASK_FAME, TASK_QI, taskName, taskPay, taskText, today } from '../data/tasks';
import type { Game } from '../game';
import { SHRINES } from '../world/layout';
import { camp, type Errand } from './quests';

/** The board in the hall of a sect: three small jobs a day. */
export class Board {
  private scan = 0;
  constructor(private g: Game) {
    for (const ev of ['kill', 'gather'])
      bus.on(ev, (what: string) => {
        for (const t of this.tasks) if (!t.done && t.kind === (ev === 'kill' ? 'hunt' : 'gather') && t.id === what && ++t.got >= t.n) this.finish(t);
      });
  }
  private get s() {
    return this.g.state.s.board;
  }
  /** Only a sect has a board. */
  get tasks() {
    return this.g.state.s.sect.founded ? this.s.tasks : [];
  }
  get days() {
    return this.s.days;
  }
  /** Something new hangs there, and nobody has looked yet. */
  get news() {
    return !this.s.seen && this.tasks.length > 0;
  }
  look() {
    this.s.seen = true;
  }
  /** Seconds until the next three are put up. */
  get left() {
    const now = this.now;
    return (today(now) + 1) * 86_400 + new Date(now).getTimezoneOffset() * 60 - now / 1000;
  }
  private get now() {
    return this.g.realm.on ? this.g.realm.now : Date.now();
  }
  pay(i: number): Cost {
    return { stone: taskPay(this.tasks[i], this.g.state.level) };
  }
  chest() {
    return dayChest(this.g.state.level, this.s.days + (this.tasks.every((t) => t.done) ? 0 : 1));
  }

  update(dt: number) {
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 1;
    const { s } = this.g.state;
    const day = today(this.now);
    // A clock that was set back does not bring yesterday's jobs again.
    if (!s.sect.founded || (day <= s.board.day && s.board.tasks.length)) return;
    if (day < s.board.day) return;
    Object.assign(s.board, { day, tasks: drawTasks(day, this.g.state.level, s.shrines), seen: false });
    bus.emit('toast', 'Three new jobs hang on the board of your sect', 'good');
  }

  private finish(t: Board['tasks'][number]) {
    const { g } = this;
    const { state } = g;
    [t.done, t.got] = [true, t.n];
    state.add('stone', taskPay(t, state.level));
    if (!state.atPeak) state.gainQi(state.need * TASK_QI);
    // In the shared world the realm keeps the good name of a sect.
    if (g.realm.on) g.realm.send({ t: 'sect', k: 'task', d: this.s.day });
    else state.s.sect.renown += TASK_FAME;
    g.audio.play('chest');
    const left = this.tasks.filter((q) => !q.done).length;
    if (left) return bus.emit('toast', `Job done. ${left === 1 ? 'One is' : 'Two are'} left today`, 'good');
    this.s.days++;
    if (this.s.days >= 7) this.g.state.honour('jobs');
    const chest = dayChest(state.level, this.s.days);
    for (const [id, n] of Object.entries(chest)) state.add(id, n);
    bus.emit('banner', 'The board is empty', 'All three jobs are done. The elders have opened a chest for you.', 'gold');
  }

  /** Goods that somebody waits for right here, if they are in the bag. */
  due(p: { x: number; y: number; z: number }): { icon: string; label: string; act: () => void } | null {
    const t = this.tasks.find((q) => {
      const s = q.kind === 'deliver' && !q.done && SHRINES.find((w) => w.id === q.to);
      return s && Math.hypot(s.x - p.x, s.z - p.z) < 9 && (!s.sky || p.y > s.sky - 6);
    });
    if (!t || this.g.state.count(t.id) < t.n) return null;
    return { icon: 'bag', label: taskName(t).replace(/^Bring (\d+) to .*: /, 'Hand over $1 '), act: () => this.g.state.pay({ [t.id]: t.n }) && this.finish(t) };
  }

  /** The way to one of the jobs, for whoever follows it. */
  errand(i: number): Errand | null {
    const t = this.tasks[i], { g } = this;
    if (!t || t.done) return null;
    const short = t.kind === 'deliver' && g.state.count(t.id) < t.n;
    return {
      title: taskName(t), text: short ? `You have ${g.state.count(t.id)} of ${t.n}. ${taskText(t)}` : taskText(t), ...(t.kind === 'deliver' ? {} : { n: t.n, got: t.got }),
      mark: t.kind === 'hunt' ? camp(t.id)(g) : t.kind === 'gather' ? g.nodes.find(t.id, g.player.pos) : SHRINES.find((s) => s.id === t.to) ?? null,
    };
  }
}
