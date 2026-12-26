import { bus } from '../core/state';
import { ITEMS, PARTNERS } from '../data/content';
import { KEEPSAKES, TALES, type Chapter, type Step } from '../data/tales';
import type { Game } from '../game';
import type { Choice, Partner } from './partners';
import { camp, type Errand } from './quests';

/** The stories of the companions: three chapters each, told as the two grow closer. */
export class Tales {
  private scan = 0;
  constructor(private g: Game) {
    bus.on('kill', (what: string) => {
      for (const { id } of PARTNERS) {
        const s = this.step(id);
        if (s?.k !== 'hunt' || s.id !== what) continue;
        const b = this.of(id).bond;
        if (++b.prog >= s.n) this.on(id);
      }
    });
  }
  private of(id: string) {
    return this.g.partners.list.find((p) => p.def.id === id)!;
  }
  /** The chapter somebody is at, whether it has begun or not. */
  chapter(id: string): Chapter | null {
    return TALES[id][this.g.state.s.bonds[id]?.tale ?? 0] ?? null;
  }
  /** What is to be done now. Null before a chapter begins, and when only its end is left to be told. */
  step(id: string): Step | null {
    const b = this.g.state.s.bonds[id];
    return b?.step ? (this.chapter(id)?.steps[b.step - 1] ?? null) : null;
  }
  /** Everything has been done, and they do not know it yet. */
  private told(id: string) {
    const b = this.g.state.s.bonds[id], c = this.chapter(id);
    return !!b?.step && !!c && b.step > c.steps.length;
  }
  /** Whether somebody has something to tell. */
  waits(id: string) {
    const b = this.g.state.s.bonds[id], c = this.chapter(id);
    return !!b?.met && !!c && !b.step && b.aff >= c.aff && this.g.state.level >= c.level;
  }
  /** One line about where the story stands, for the page of bonds. */
  state(id: string): { title: string; text: string; go: boolean } | null {
    const b = this.g.state.s.bonds[id], c = this.chapter(id), n = b?.tale ?? 0;
    if (!b?.met) return null;
    if (!c) return { title: 'Their story is told', text: KEEPSAKES[id], go: false };
    const title = `${n + 1} of ${TALES[id].length}: ${c.title}`;
    if (b.step) return { title, text: this.errand(id)!.text, go: true };
    if (this.waits(id)) return { title: 'Something is on their mind', text: 'Speak with them.', go: false };
    return { title: n ? 'There is more to tell' : 'They have a story', text: b.aff < c.aff ? `They would tell you at ${c.aff} affinity.` : 'They would tell you if you were a little stronger.', go: false };
  }

  /** One part is done; on to the next. */
  private on(id: string) {
    const { g } = this;
    const b = this.of(id).bond;
    b.step++;
    b.prog = 0;
    g.audio.play('breath');
    const next = this.step(id);
    if (next || !g.ui.talking) bus.emit('toast', next ? next.text : `Tell ${this.of(id).def.name} that it is done`, 'good');
  }
  private begin(p: Partner) {
    p.bond.step = 1;
    p.bond.prog = 0;
    this.g.state.s.follow = `tale:${p.def.id}`;
    bus.emit('toast', this.step(p.def.id)!.text, 'good');
  }
  /** Lines said one after another, and then whatever comes of them. */
  private say(p: Partner, lines: string[], last: Choice[]) {
    const [line, ...rest] = lines;
    this.g.ui.talk(p, line, rest.length ? [{ label: 'Go on', act: () => this.say(p, rest, last) }] : last);
  }
  private finish(p: Partner) {
    const { g } = this;
    const { id, name } = p.def;
    const c = this.chapter(id)!;
    this.say(p, c.end, [{
      label: 'Thank you', tone: 'gold', act: () => {
        const b = p.bond;
        b.tale++;
        b.step = b.prog = 0;
        for (const [i, n] of c.gift) g.state.add(i, n);
        g.partners.gain(p, 12);
        const whole = !this.chapter(id);
        g.audio.play(whole ? 'bond' : 'chest');
        bus.emit('banner', c.title, whole ? `${name} gave you something to keep. ${KEEPSAKES[id]}` : `You know ${name} a little better`, 'rose');
        g.ui.closeTalk();
        g.state.save();
      },
    }]);
  }

  /** What can be said about their story when the two talk. */
  choices(p: Partner): Choice[] {
    const { g } = this;
    const { id } = p.def;
    const c = this.chapter(id), step = this.step(id);
    if (!c) return [];
    if (this.waits(id)) return [{ label: 'Something is on your mind', tone: 'gold', act: () => this.say(p, c.ask, [
      { label: 'I will see to it', tone: 'gold', act: () => { this.begin(p); g.ui.closeTalk(); } },
      { label: 'Not now', tone: 'dim', act: () => g.ui.closeTalk() },
    ]) }];
    if (this.told(id)) return [{ label: 'It is done', tone: 'gold', act: () => this.finish(p) }];
    if (step?.k === 'bring') {
      const all = Object.entries(step.cost).map(([i, n]) => `${n} ${ITEMS[i].name}`).join(', ');
      return [{ label: `Hand over ${all}`, tone: 'gold', off: !g.state.has(step.cost), hint: g.state.has(step.cost) ? undefined : `Missing ${g.state.missing(step.cost)}`, act: () => {
        if (!g.state.pay(step.cost)) return;
        this.on(id);
        if (this.told(id)) this.finish(p);
        else g.ui.closeTalk();
      } }];
    }
    return [];
  }

  errand(id: string): Errand | null {
    const { g } = this;
    const b = g.state.s.bonds[id], c = this.chapter(id);
    if (!b?.step || !c) return null;
    const p = this.of(id), step = this.step(id), { name } = p.def;
    const here = p.follows ? null : { x: p.pos.x, z: p.pos.z };
    if (!step) return { title: c.title, text: `Tell ${name} that it is done.${p.follows ? ' You will find them under Bonds, {bonds}.' : ''}`, mark: here };
    if (step.k === 'hunt') return { title: c.title, text: step.text, n: step.n, got: b.prog, mark: camp(step.id)(g) };
    if (step.k === 'bring') return { title: c.title, text: g.state.has(step.cost) ? `You have it all. Give it to ${name}.` : step.text, mark: g.state.has(step.cost) ? here : this.source(step.cost) };
    return p.follows ? { title: c.title, text: step.text, mark: step } : { title: c.title, text: `${step.text} Ask them to travel with you first.`, mark: here };
  }
  /** Where to find what is still missing, if it grows somewhere. */
  private source(cost: Record<string, number>) {
    const { g } = this;
    const id = Object.keys(cost).find((i) => g.state.count(i) < cost[i]);
    return id ? g.nodes.find(id, g.player.pos) : null;
  }

  /** Two who have arrived where the story led them. */
  update(dt: number) {
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 0.5;
    const { g } = this;
    const p = g.partners.companion;
    if (!p?.alive || g.ui.talking || g.ui.panels.isOpen || g.player.mode !== 'ground' || !g.player.alive || g.player.toiling) return;
    const step = this.step(p.def.id);
    if (step?.k !== 'go') return;
    const { x, z } = g.player.pos;
    if (Math.hypot(step.x - x, step.z - z) > step.r || p.pos.distanceTo(g.player.pos) > 9 || g.enemies.threat(g.player.pos, 24) || g.tribulation.active || g.invasion.fighting || g.realm.duel || g.realm.blood.hot) return;
    const go = () => {
      this.on(p.def.id);
      if (this.told(p.def.id)) this.finish(p);
      else g.ui.closeTalk();
    };
    const answers = step.picks?.map(([label, reply]): Choice => ({ label, act: () => {
      g.partners.gain(p, 4);
      this.say(p, [reply], [{ label: 'Go on', tone: 'rose', act: go }]);
    } }));
    p.yaw = Math.atan2(x - p.pos.x, z - p.pos.z);
    this.say(p, step.say, answers ?? [{ label: 'Go on', act: go }]);
  }
}

