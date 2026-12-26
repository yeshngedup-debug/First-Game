import { clamp } from './math';

type Mood = 'calm' | 'battle' | 'doom' | 'sit';
const SCALES: Record<Mood, number[]> = {
  calm: [0, 2, 4, 7, 9],
  sit: [0, 2, 4, 7, 9],
  battle: [0, 3, 5, 7, 10],
  doom: [0, 1, 5, 7, 8],
};

/** Everything is synthesised: plucked zither, bamboo flute, drums, wind and combat sounds. */
export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;
  private windF!: BiquadFilterNode;
  /** Shuts out all but the low notes while the ears are under water. */
  private ear!: BiquadFilterNode;
  private under = false;
  private plucks = new Map<number, AudioBuffer>();
  private next = 0;
  private step = 0;
  private note = 5;
  private tune = 0;
  /** How far up the ladder the last thing picked up was, and when. */
  private rung = { n: 0, t: 0 };
  mood: Mood = 'calm';
  vMusic = 0.7;
  vSound = 0.9;

  /** Browsers only allow sound after a touch, so this runs from the first tap. */
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    this.ear = c.createBiquadFilter();
    this.ear.frequency.value = 20000;
    this.master.connect(this.ear).connect(comp).connect(c.destination);
    this.music = c.createGain();
    this.sfx = c.createGain();
    this.wet = c.createGain();
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    // Mountain echo.
    const d = c.createDelay(1);
    d.delayTime.value = 0.34;
    const fb = c.createGain();
    fb.gain.value = 0.36;
    const lp = c.createBiquadFilter();
    lp.frequency.value = 1900;
    this.wet.gain.value = 0.42;
    this.wet.connect(d).connect(lp).connect(fb).connect(d);
    lp.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const w = c.createBufferSource();
    w.buffer = this.noise;
    w.loop = true;
    this.windF = c.createBiquadFilter();
    this.windF.type = 'bandpass';
    this.windF.frequency.value = 320;
    this.windF.Q.value = 0.7;
    this.wind = c.createGain();
    this.wind.gain.value = 0;
    w.connect(this.windF).connect(this.wind).connect(this.sfx);
    w.start();
    this.next = c.currentTime + 0.4;
    this.volumes();
  }
  volumes() {
    if (!this.ctx) return;
    this.music.gain.value = this.vMusic * 0.5;
    this.sfx.gain.value = this.vSound * 0.75;
  }
  /** The browser has not allowed sound yet. */
  get quiet() {
    return this.ctx?.state !== 'running';
  }
  suspend() {
    void this.ctx?.suspend();
  }

  private pluckBuf(freq: number) {
    const key = Math.round(freq * 10);
    let b = this.plucks.get(key);
    if (b) return b;
    const c = this.ctx!;
    const len = Math.floor(c.sampleRate * 2.4);
    b = c.createBuffer(1, len, c.sampleRate);
    const o = b.getChannelData(0);
    const n = Math.max(2, Math.round(c.sampleRate / freq));
    const ring = new Float32Array(n);
    for (let i = 0; i < n; i++) ring[i] = (Math.random() * 2 - 1) * Math.sin((i / n) * Math.PI);
    let p = 0;
    for (let i = 0; i < len; i++) {
      const q = (p + 1) % n;
      o[i] = ring[p];
      ring[p] = (ring[p] * 0.52 + ring[q] * 0.48) * 0.9965;
      p = q;
    }
    this.plucks.set(key, b);
    return b;
  }
  private pluck(freq: number, t: number, v: number, bend = 0) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.pluckBuf(freq);
    if (bend) {
      s.playbackRate.setValueAtTime(1 - bend, t);
      s.playbackRate.linearRampToValueAtTime(1, t + 0.14);
    }
    const g = c.createGain();
    g.gain.value = v;
    s.connect(g);
    g.connect(this.music);
    g.connect(this.wet);
    s.start(t);
  }
  private flute(freq: number, t: number, dur: number, v: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq * 0.97, t);
    o.frequency.linearRampToValueAtTime(freq, t + 0.09);
    const vib = c.createOscillator();
    vib.frequency.value = 5.2;
    const vg = c.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(freq * 0.009, t + dur * 0.7);
    vib.connect(vg).connect(o.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.12);
    g.gain.setValueAtTime(v, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g);
    g.connect(this.music);
    g.connect(this.wet);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }
  private drum(t: number, f: number, v: number, dest = this.music) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(f * 2, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.45);
  }

  update(dt: number, speed: number, height: number, sunk = 0) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const under = sunk > 0;
    if (under !== this.under) {
      this.under = under;
      this.ear.frequency.setTargetAtTime(under ? 560 : 20000, c.currentTime, under ? 0.05 : 0.14);
    }
    const w = under ? 0.5 + clamp(speed / 12) * 0.5 : clamp(speed / 40) * 0.5 + clamp((height - 80) / 260) * 0.08 + 0.025;
    this.wind.gain.setTargetAtTime(w, c.currentTime, 0.3);
    this.windF.frequency.setTargetAtTime(under ? 120 + speed * 9 : 260 + speed * 16, c.currentTime, 0.3);
    if (under && Math.random() < dt * 0.5) this.play('bubbles');
    if (this.vMusic <= 0) {
      this.next = c.currentTime + 0.1;
      return;
    }
    // After a stall, carry on from now instead of playing every missed note at once.
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.25) {
      const m = this.mood;
      const beat = m === 'battle' ? 0.21 : m === 'doom' ? 0.235 : m === 'sit' ? 0.62 : 0.4;
      const sc = SCALES[m];
      const base = m === 'doom' ? 130.8 : m === 'battle' ? 146.8 : 174.6;
      const f = (n: number) => base * Math.pow(2, Math.floor(n / 5) + sc[((n % 5) + 5) % 5] / 12);
      const i = this.step++;
      const bar = i % 16;
      const t = this.next + Math.random() * 0.012;
      const dense = m === 'battle' || m === 'doom' ? 0.66 : m === 'sit' ? 0.34 : 0.5;
      if (bar === 0 || Math.random() < dense * (bar % 2 ? 0.55 : 1)) {
        this.note = clamp(this.note + Math.round((Math.random() - 0.5) * 4.4), 0, 12);
        if (bar === 0) this.note = Math.random() < 0.6 ? 5 : 7;
        this.pluck(f(this.note), t, 0.42 + Math.random() * 0.14, Math.random() < 0.14 ? 0.055 : 0);
      }
      if (bar % 8 === 0) this.pluck(f(bar ? -2 : -5), t, 0.5);
      if ((m === 'calm' || m === 'sit') && bar === 4 && Math.random() < 0.55) {
        const a = 5 + Math.floor(Math.random() * 5);
        this.flute(f(a), t, beat * 4, 0.1);
        this.flute(f(a + (Math.random() < 0.5 ? 1 : -1)), t + beat * 4, beat * 5, 0.085);
      }
      if (m === 'battle' || m === 'doom') {
        if (bar % 4 === 0) this.drum(t, 62, 0.75);
        if (bar % 8 === 6 || bar === 11) this.drum(t, 92, 0.4);
        if (m === 'doom' && bar % 2) this.hiss(t, 5200, 0.03, 0.05, this.music);
      }
      this.next += beat;
    }
  }

  private hiss(t: number, f: number, dur: number, v: number, dest = this.sfx, f2 = f, q = 1.2) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = 'bandpass';
    b.Q.value = q;
    b.frequency.setValueAtTime(f, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(b).connect(g).connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }
  private tone(t: number, f: number, f2: number, dur: number, v: number, type: OscillatorType = 'sine', echo = false) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.sfx);
    if (echo) g.connect(this.wet);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private bubbles(t: number, n: number) {
    for (let i = 0; i < n; i++) {
      const f = 260 + Math.random() * 420;
      this.tone(t + i * 0.055 + Math.random() * 0.04, f, f * 1.75, 0.07, 0.13, 'sine', true);
    }
  }

  play(id: string) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.vSound <= 0) return;
    const t = c.currentTime;
    const r = 0.92 + Math.random() * 0.16;
    switch (id) {
      case 'swing': return this.hiss(t, 900 * r, 0.17, 0.5, this.sfx, 3800, 1.6);
      case 'thrust': this.hiss(t, 1500 * r, 0.12, 0.5, this.sfx, 5200, 2.4); return;
      case 'jab': this.hiss(t, 700 * r, 0.09, 0.5, this.sfx, 1900, 1.4); this.tone(t, 130 * r, 60, 0.09, 0.26, 'triangle'); return;
      case 'flare': this.hiss(t, 380 * r, 0.34, 0.6, this.sfx, 2300, 0.7); this.hiss(t + 0.05, 3200, 0.22, 0.16, this.sfx, 900, 0.6); return;
      case 'twang': this.tone(t, 330 * r, 168, 0.16, 0.3, 'triangle', true); this.tone(t, 990 * r, 640, 0.08, 0.1, 'sawtooth'); this.hiss(t + 0.02, 4200, 0.16, 0.34, this.sfx, 1400, 1.6); return;
      case 'note': {
        // One note after another out of the same five, so that a chain of blows is a tune.
        const f = 587 * [1, 1.125, 1.335, 1.5, 1.78, 2][(this.tune = (this.tune + 1) % 6)];
        this.tone(t, f * 0.97, f, 0.42, 0.17, 'sine', true); this.tone(t, f * 2, f * 2, 0.26, 0.05, 'sine', true); this.hiss(t, f * 2, 0.14, 0.12, this.sfx, f * 3, 6); return;
      }
      case 'melody': [587, 784, 880, 1174, 1046, 880, 784].forEach((f, i) => { this.tone(t + i * 0.2, f * 0.985, f, 0.62, 0.13, 'sine', true); this.tone(t + i * 0.2, f * 2, f * 2, 0.3, 0.03, 'sine', true); }); return;
      case 'cry': this.tone(t, 1500 * r, 2300 * r, 0.16, 0.12, 'sawtooth', true); this.tone(t + 0.13, 2400 * r, 1250, 0.6, 0.12, 'sawtooth', true); this.hiss(t, 2600, 0.7, 0.2, this.sfx, 1400, 3); return;
      case 'heavy': this.hiss(t, 500 * r, 0.28, 0.7, this.sfx, 2600, 1.2); return;
      case 'hit': this.hiss(t, 2400 * r, 0.08, 0.75, this.sfx, 700); this.tone(t, 210 * r, 70, 0.13, 0.5, 'triangle'); return;
      case 'crit': this.hiss(t, 3600, 0.12, 0.8, this.sfx, 900); this.tone(t, 1900 * r, 1500, 0.25, 0.14, 'square', true); this.tone(t, 160, 50, 0.2, 0.7); return;
      case 'hurt': this.tone(t, 190, 60, 0.22, 0.7, 'sawtooth'); this.hiss(t, 700, 0.14, 0.5); return;
      case 'dodge': return this.hiss(t, 2600, 0.24, 0.42, this.sfx, 500, 0.8);
      // Steel on something hard; steel that turns a blow; and a stance that gives way.
      case 'block': this.hiss(t, 3200 * r, 0.07, 0.6, this.sfx, 1400, 2); this.tone(t, 640 * r, 600, 0.16, 0.12, 'triangle', true); this.tone(t, 150, 70, 0.12, 0.4); return;
      case 'parry': this.hiss(t, 6200, 0.06, 0.8, this.sfx, 3600, 1.4); for (const [f, v, d] of [[1174, 0.2, 0.9], [1761, 0.15, 1.1], [2637, 0.1, 0.7], [3520, 0.05, 0.5]]) this.tone(t, f * r, f * r * 0.995, d, v, 'sine', true); this.tone(t, 180, 60, 0.18, 0.6); return;
      case 'break': this.hiss(t, 1500, 0.3, 0.8, this.sfx, 220, 0.7); this.tone(t, 98, 40, 0.6, 0.8, 'sine', true); for (let i = 0; i < 4; i++) this.tone(t + i * 0.028, 900 + Math.random() * 1500, 700, 0.18, 0.06, 'triangle', true); return;
      case 'perfect': this.tone(t, 1320, 1320, 0.7, 0.2, 'sine', true); this.tone(t + 0.05, 1980, 1980, 0.7, 0.13, 'sine', true); return;
      case 'jump': return this.hiss(t, 500, 0.2, 0.34, this.sfx, 1500);
      case 'splash': this.hiss(t, 1500 * r, 0.32, 0.5, this.sfx, 520, 0.7); this.hiss(t + 0.03, 3600, 0.24, 0.26, this.sfx, 1300, 0.8); return;
      case 'plunge': this.hiss(t, 760 * r, 0.75, 0.9, this.sfx, 170, 0.6); this.hiss(t + 0.04, 2800, 0.5, 0.5, this.sfx, 760, 0.7); this.tone(t, 125, 44, 0.36, 0.6); this.bubbles(t + 0.25, 7); return;
      case 'bounce': this.tone(t, 96 * r, 250 * r, 0.3, 0.62); this.tone(t + 0.05, 190 * r, 420 * r, 0.24, 0.16, 'triangle'); this.hiss(t, 900, 0.3, 0.2, this.sfx, 2600, 0.7); return;
      case 'surface': this.hiss(t, 700, 0.3, 0.42, this.sfx, 2700, 0.8); this.hiss(t + 0.14, 3000, 0.3, 0.18, this.sfx, 1400); return;
      case 'stroke': this.hiss(t, 420 * r, 0.42, 0.26, this.sfx, 1150, 0.7); return;
      case 'bubbles': this.bubbles(t, 3 + Math.floor(Math.random() * 4)); return;
      case 'geyser': this.tone(t, 74, 38, 0.9, 0.5, 'sine'); this.hiss(t, 300, 0.7, 0.8, this.sfx, 1500, 0.5); this.hiss(t + 0.25, 1900 * r, 3.4, 0.42, this.sfx, 900, 0.4); this.hiss(t + 0.5, 5200, 2.6, 0.13, this.sfx, 2600, 0.6); return;
      case 'far-geyser': this.hiss(t, 420, 2.8, 0.13, this.sfx, 700, 0.5); return;
      case 'burn': this.hiss(t, 5400, 0.4, 0.5, this.sfx, 2100, 0.8); this.tone(t, 150, 70, 0.24, 0.26, 'sawtooth'); return;
      case 'gather': this.hiss(t, 500, 0.5, 0.3, this.sfx, 4200, 3); this.tone(t, 160, 520, 0.5, 0.12, 'sine', true); return;
      case 'qi': this.hiss(t, 1200, 0.42, 0.55, this.sfx, 5200, 2); this.tone(t, 420, 940, 0.34, 0.18, 'triangle', true); return;
      case 'rain': for (let i = 0; i < 8; i++) this.hiss(t + 0.2 + i * 0.07, 4200 * r, 0.09, 0.34, this.sfx, 1200, 3); return;
      case 'step': this.hiss(t, 5200, 0.2, 0.55, this.sfx, 260, 0.7); this.tone(t, 1500, 60, 0.24, 0.32, 'sine', true); this.tone(t + 0.07, 52, 34, 0.5, 0.7, 'sine', true); this.hiss(t + 0.09, 320, 0.5, 0.4, this.sfx, 4200, 0.8); return;
      case 'blink': this.hiss(t, 4200 * r, 0.12, 0.4, this.sfx, 500, 0.8); this.tone(t, 1100, 160, 0.13, 0.18, 'sine', true); return;
      case 'shatter': for (let i = 0; i < 5; i++) { const f = 1700 + Math.random() * 2600; this.tone(t + i * 0.022, f, f * 0.96, 0.22, 0.06, 'triangle', true); } this.hiss(t, 5200 * r, 0.2, 0.4, this.sfx, 2600, 1.2); return;
      case 'freeze': this.hiss(t, 6400, 0.7, 0.32, this.sfx, 2400, 2); for (let i = 0; i < 7; i++) this.tone(t + i * 0.05, 900 + i * 260, 940 + i * 270, 0.5, 0.06, 'sine', true); this.tone(t, 180, 90, 0.5, 0.3); return;
      case 'sever': this.hiss(t, 7000, 0.3, 0.8, this.sfx, 300, 0.6); this.tone(t, 2400, 40, 0.5, 0.35, 'sawtooth', true); this.tone(t + 0.1, 44, 30, 1.5, 0.9, 'sine', true); this.hiss(t + 0.3, 180, 1.2, 0.5, this.sfx, 900, 0.5); return;
      case 'dharma': for (const [f, v] of [[65, 0.6], [98, 0.4], [131, 0.3], [196, 0.18], [262, 0.12]]) this.tone(t, f, f, 3.4, v, 'sine', true); this.hiss(t, 200, 1.4, 0.4, this.sfx, 1800, 0.6); return;
      case 'domain': this.tone(t, 48, 48, 2.4, 0.8, 'sine', true); for (let i = 0; i < 9; i++) this.tone(t + 0.1 + i * 0.07, 440 + i * 110, 430 + i * 108, 0.9, 0.06, 'triangle', true); this.hiss(t, 2600, 1, 0.3, this.sfx, 300, 0.8); return;
      case 'heaven': [98, 147, 196, 294, 392, 588].forEach((f, i) => this.tone(t + i * 0.12, f, f, 2.4, 0.2, 'triangle', true)); this.hiss(t, 200, 1.1, 0.7, this.sfx, 5200, 0.5); this.tone(t, 40, 40, 2.4, 0.8, 'sine', true); return;
      case 'array': for (let i = 0; i < 5; i++) this.tone(t + i * 0.06, 700 + i * 190, 700 + i * 190, 0.5, 0.09, 'sine', true); return;
      case 'palm': this.tone(t, 90, 32, 1.1, 1, 'sine', true); this.hiss(t, 260, 0.9, 1, this.sfx, 60, 0.6); return;
      case 'slam': this.tone(t, 110, 34, 0.42, 0.9); this.hiss(t, 380, 0.3, 0.6, this.sfx, 90, 0.7); return;
      case 'bolt': this.tone(t, 760 * r, 260, 0.22, 0.16, 'sawtooth'); return;
      case 'thunder': this.hiss(t, 3200, 0.13, 1, this.sfx, 900, 0.5); this.hiss(t + 0.03, 420, 1.3, 1, this.sfx, 50, 0.4); this.tone(t, 70, 30, 0.9, 0.8, 'sine', true); return;
      case 'rumble': this.hiss(t, 300, 1.9, 0.42, this.sfx, 45, 0.4); this.tone(t, 58, 30, 1.4, 0.3, 'sine', true); return;
      // A handful thrown up; something precious; one thing after another put away, each a step higher; and a chest that will not keep still.
      case 'toss': this.hiss(t, 700 * r, 0.2, 0.16, this.sfx, 2600, 1.4); this.tone(t + 0.02, 1500 * r, 1900 * r, 0.09, 0.035, 'sine', true); return;
      case 'rare': [1174, 1568, 2093, 2637].forEach((f, i) => { this.tone(t + i * 0.055, f, f, 1.1 - i * 0.15, 0.075, 'sine', true); this.tone(t + i * 0.055, f * 2.01, f * 2, 0.5, 0.02, 'sine', true); }); return;
      case 'gain': {
        const q = this.rung;
        q.n = t - q.t > 0.7 ? 0 : Math.min(11, q.n + 1);
        q.t = t;
        const f = 659 * [1, 1.125, 1.25, 1.5, 1.667][q.n % 5] * 2 ** Math.floor(q.n / 5);
        this.tone(t, f, f * 1.004, 0.3, 0.12, 'sine', true); this.tone(t, f * 2, f * 2, 0.14, 0.04, 'triangle', true); this.hiss(t, f * 2, 0.05, 0.08, this.sfx, f * 3, 4); return;
      }
      case 'rattle': for (let i = 0; i < 4; i++) { this.tone(t + i * 0.075, (170 + (i % 2) * 40) * r, 110, 0.06, 0.2, 'triangle'); this.hiss(t + i * 0.075, 2600 * r, 0.03, 0.12, this.sfx, 1200, 2); } return;
      case 'pickup': this.tone(t, 880 * r, 1320 * r, 0.12, 0.12, 'sine', true); return;
      // A stalk nipped off; a cane cut through, and the length of it coming down; stone that splits and rings; jade that hums; blossom shaken off; old hinges; and something growing.
      case 'snip': this.hiss(t, 3400 * r, 0.05, 0.4, this.sfx, 1500, 2.4); this.hiss(t + 0.07, 900 * r, 0.2, 0.2, this.sfx, 2400, 0.8); this.tone(t + 0.12, 660 * r, 990 * r, 0.24, 0.09, 'sine', true); return;
      case 'hew': this.hiss(t, 1100 * r, 0.16, 0.5, this.sfx, 5200, 1.5); for (const [i, f] of [820, 690, 930].entries()) { this.tone(t + 0.05 + i * 0.045, f * r, f * 0.86, 0.13, 0.26, 'triangle', true); this.hiss(t + 0.05 + i * 0.045, 2600, 0.04, 0.44, this.sfx, 1200, 3); } return;
      case 'timber': this.tone(t, 260 * r, 150, 0.14, 0.24, 'triangle', true); this.tone(t + 0.07, 390 * r, 300, 0.1, 0.1, 'triangle', true); this.hiss(t, 1300, 0.45, 0.3, this.sfx, 3800, 0.6); return;
      case 'knock': this.tone(t, 128 * r, 46, 0.3, 0.8); this.hiss(t, 900, 0.22, 0.75, this.sfx, 180, 0.7); this.hiss(t + 0.02, 4800, 0.05, 0.5, this.sfx, 2600, 2); for (let i = 0; i < 6; i++) { const f = 1500 + Math.random() * 2300; this.tone(t + 0.03 + i * 0.05, f, f * 0.98, 0.5, 0.05, 'sine', true); } for (let i = 0; i < 5; i++) this.hiss(t + 0.25 + i * 0.07 + Math.random() * 0.04, 1700, 0.04, 0.2, this.sfx, 700, 2); return;
      case 'coax': this.tone(t, 392, 784, 0.75, 0.09, 'sine', true); this.tone(t + 0.1, 588, 1176, 0.7, 0.07, 'sine', true); this.hiss(t, 1800, 0.7, 0.12, this.sfx, 6200, 4); return;
      case 'rustle': this.hiss(t, 3800 * r, 0.3, 0.3, this.sfx, 2200, 0.7); this.hiss(t + 0.14, 4600, 0.5, 0.2, this.sfx, 2600, 0.6); this.tone(t, 240, 170, 0.06, 0.2, 'triangle'); this.tone(t + 0.16, 784, 1046, 0.3, 0.1, 'sine', true); return;
      case 'creak': for (let i = 0; i < 5; i++) this.tone(t + i * 0.05, (150 + i * 22) * r, (170 + i * 26) * r, 0.055, 0.07, 'sawtooth'); this.tone(t + 0.36, 120, 60, 0.16, 0.45, 'triangle'); this.hiss(t + 0.36, 900, 0.08, 0.3, this.sfx, 300); return;
      case 'sprout': for (let i = 0; i < 4; i++) this.tone(t + i * 0.13, 523 * [1, 1.25, 1.5, 2][i], 530 * [1, 1.25, 1.5, 2][i], 0.5, 0.05, 'sine', true); this.hiss(t, 1400, 0.6, 0.07, this.sfx, 3600, 1); return;
      case 'pick': this.hiss(t, 1500, 0.13, 0.32, this.sfx, 600); this.tone(t + 0.05, 660, 990, 0.2, 0.13, 'sine', true); return;
      case 'chest': [523, 659, 784, 1046].forEach((f, i) => this.tone(t + i * 0.09, f, f, 0.6, 0.14, 'triangle', true)); return;
      case 'stage': [392, 523, 659, 784].forEach((f, i) => this.tone(t + i * 0.1, f, f, 1, 0.16, 'triangle', true)); this.hiss(t, 400, 0.9, 0.4, this.sfx, 3600); return;
      case 'realm': [261, 392, 523, 659, 784, 1046].forEach((f, i) => this.tone(t + i * 0.13, f, f, 1.9, 0.17, 'triangle', true)); this.tone(t, 65, 65, 2.6, 0.7, 'sine', true); return;
      case 'gong': for (const [f, v] of [[98, 0.7], [147, 0.35], [233, 0.2], [311, 0.12]]) this.tone(t, f, f * 0.985, 3, v, 'sine', true); return;
      case 'bell': for (const [f, v, d] of [[82, 0.5, 8], [164, 0.55, 6.5], [195, 0.28, 5], [246, 0.2, 4], [329, 0.16, 2.8], [493, 0.07, 1.6]]) this.tone(t, f, f * 0.997, d, v, 'sine', true); this.hiss(t, 900, 0.09, 0.4, this.sfx, 300); return;
      case 'fly': this.hiss(t, 300, 0.7, 0.7, this.sfx, 3000, 0.9); this.tone(t, 300, 900, 0.5, 0.12, 'sine', true); return;
      case 'build': for (let i = 0; i < 4; i++) { this.drum(t + i * 0.14, 150 + i * 14, 0.6, this.sfx); this.hiss(t + i * 0.14, 1800, 0.06, 0.4); } return;
      case 'breath': this.tone(t, 528, 528, 0.8, 0.15, 'sine', true); this.tone(t, 792, 792, 0.8, 0.08, 'sine', true); return;
      case 'bond': [523, 659, 880, 1046, 1318].forEach((f, i) => this.tone(t + i * 0.16, f, f, 1.6, 0.14, 'sine', true)); return;
      case 'deny': this.tone(t, 200, 150, 0.16, 0.2, 'triangle'); return;
      case 'ui': this.hiss(t, 2300 * r, 0.03, 0.3, this.sfx, 900, 3); this.tone(t, 330 * r, 250, 0.06, 0.12, 'triangle'); return;
      // Paper being drawn out along a table, and the rod coming to rest.
      case 'page': this.hiss(t, 1500 * r, 0.3, 0.3, this.sfx, 3600, 0.7); this.hiss(t + 0.12, 3000 * r, 0.22, 0.2, this.sfx, 1700, 0.9); this.tone(t + 0.34, 210, 150, 0.08, 0.2, 'triangle'); return;
      case 'die': this.tone(t, 260 * r, 60, 0.4, 0.3, 'triangle'); this.hiss(t, 1100, 0.45, 0.35, this.sfx, 200); return;
      // A heavy foot, a stiff body coming down, iron links, a bat, a widow's song, the dead getting up, and fire let go.
      case 'stomp': this.tone(t, 74 * r, 36, 0.2, 0.3); this.hiss(t, 260, 0.12, 0.16, this.sfx, 90, 0.7); return;
      case 'hop': this.tone(t, 120 * r, 52, 0.13, 0.26, 'triangle'); this.hiss(t, 620, 0.09, 0.16, this.sfx, 180, 0.7); return;
      case 'chain': for (let i = 0; i < 7; i++) this.tone(t + i * 0.035 + Math.random() * 0.02, 1500 + Math.random() * 1700, 1300, 0.09, 0.045, 'square', true); this.hiss(t, 3800, 0.26, 0.16, this.sfx, 2300, 3); return;
      case 'screech': this.tone(t, 2300 * r, 3300 * r, 0.14, 0.07, 'sawtooth', true); this.tone(t + 0.12, 3100 * r, 1700, 0.2, 0.06, 'sawtooth', true); return;
      case 'wail': for (const [q, v] of [[1, 0.1], [1.012, 0.08], [1.5, 0.05]]) { this.tone(t, 392 * q * r, 587 * q * r, 0.55, v, 'sine', true); this.tone(t + 0.45, 587 * q * r, 330 * q, 0.9, v, 'sine', true); } return;
      case 'raise': this.tone(t, 60, 130, 1.1, 0.5, 'sawtooth', true); for (let i = 0; i < 4; i++) this.tone(t + i * 0.12, 220 + i * 66, 233 + i * 66, 1.1, 0.07, 'sine', true); this.hiss(t, 300, 0.9, 0.35, this.sfx, 1700, 0.8); return;
      case 'blast': this.tone(t, 130 * r, 34, 0.5, 0.7); this.hiss(t, 1700, 0.45, 0.6, this.sfx, 160, 0.6); return;
      case 'roar': this.tone(t, 120, 55, 0.95, 0.7, 'sawtooth', true); this.hiss(t, 500, 0.9, 0.6, this.sfx, 130, 0.7); return;
    }
  }
}
