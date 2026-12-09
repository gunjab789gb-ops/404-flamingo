/**
 * "Pink Loop" — an original, procedurally synthesised 4-bar loop (Web Audio API).
 * No samples, no third-party material. Scheduled on the AudioContext clock with a
 * look-ahead scheduler, so the loop is seamless and the beat time is exact.
 */

const BPM = 112;
const SPB = 60 / BPM; // seconds per beat
const STEP = SPB / 4; // 16th note
const STEPS = 64; // 4 bars

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// C – Am – F – G
const CHORDS = [
  [60, 64, 67],
  [57, 60, 64],
  [57, 60, 65],
  [55, 59, 62],
];
const ROOTS = [36, 45, 41, 43];
const BASS: [number, number][] = [
  [0, 0],
  [3, 0],
  [4, 12],
  [7, 0],
  [8, 7],
  [10, 12],
  [12, 0],
  [14, 7],
];
// step-in-loop → midi
const MELODY: Record<number, number> = {
  0: 67, 3: 72, 6: 76, 8: 79, 10: 76, 12: 74, 14: 72,
  16: 69, 19: 72, 22: 76, 24: 81, 27: 79, 28: 76, 30: 72,
  32: 69, 35: 72, 38: 77, 40: 81, 42: 79, 44: 77, 46: 76,
  48: 74, 50: 79, 52: 71, 54: 74, 56: 79, 58: 77, 59: 76, 60: 74, 62: 71,
};

export interface AudioLevels {
  level: number; // 0..1 overall
  bands: Float32Array; // 0..1 per band
}

export class SynthLoop {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private noise!: AudioBuffer;
  private bus: GainNode | null = null;
  private timer = 0;
  private nextStep = 0;
  private nextTime = 0;
  private startTime = 0;
  private freq = new Uint8Array(256);
  private levels: AudioLevels = { level: 0, bands: new Float32Array(14) };
  private suspendedByVisibility = false;
  running = false;

  /** Must be called from a user gesture the first time (autoplay policy). */
  async start(): Promise<void> {
    if (!this.ctx) this.init();
    const ctx = this.ctx!;
    if (ctx.state !== 'running') {
      await ctx.resume();
      if ((ctx.state as AudioContextState) !== 'running') throw new Error('Audio playback was blocked');
    }
    this.begin();
  }

  stop(): void {
    if (!this.running || !this.ctx) return;
    this.running = false;
    window.clearInterval(this.timer);
    const bus = this.bus;
    this.bus = null;
    if (bus) {
      const t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + 0.06);
      window.setTimeout(() => bus.disconnect(), 500);
    }
  }

  /** Continuous beat count since the loop started (output-latency compensated), or null. */
  getBeat(): number | null {
    if (!this.running || !this.ctx) return null;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    const t = this.ctx.currentTime - latency - this.startTime;
    return t < 0 ? null : t / SPB;
  }

  getLevels(): AudioLevels {
    const L = this.levels;
    if (!this.ctx || !this.running) {
      L.level *= 0.9;
      for (let i = 0; i < L.bands.length; i++) L.bands[i] *= 0.9;
      return L;
    }
    this.analyser.getByteFrequencyData(this.freq);
    const n = L.bands.length;
    let total = 0;
    for (let i = 0; i < n; i++) {
      // log-spaced bins from ~90 Hz to ~8 kHz
      const a = Math.floor(1 + Math.pow(i / n, 1.7) * 90);
      const b = Math.max(a + 1, Math.floor(1 + Math.pow((i + 1) / n, 1.7) * 90));
      let s = 0;
      for (let k = a; k < b; k++) s += this.freq[k];
      const v = s / (b - a) / 255;
      L.bands[i] = v;
      total += v;
    }
    L.level = Math.min(1, (total / n) * 1.6);
    return L;
  }

  pauseForVisibility(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden && this.running && this.ctx.state === 'running') {
      this.suspendedByVisibility = true;
      void this.ctx.suspend();
    } else if (!hidden && this.suspendedByVisibility) {
      this.suspendedByVisibility = false;
      void this.ctx.resume();
    }
  }

  dispose(): void {
    this.stop();
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  // ---------------------------------------------------------------------------

  private init(): void {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.72;
    this.master.connect(comp);
    comp.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private begin(): void {
    if (this.running || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, t);
    bus.gain.linearRampToValueAtTime(1, t + 0.04);
    bus.connect(this.master);
    this.bus = bus;
    this.startTime = t + 0.06;
    this.nextTime = this.startTime;
    this.nextStep = 0;
    this.running = true;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 25);
  }

  private tick(): void {
    if (!this.ctx || !this.bus) return;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      this.schedule(this.nextStep % STEPS, this.nextTime, this.bus);
      this.nextStep++;
      this.nextTime = this.startTime + this.nextStep * STEP;
    }
  }

  private schedule(step: number, t: number, out: GainNode): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    if (s === 0 || s === 8 || (s === 11 && bar % 2 === 1)) this.kick(t, out, s === 11 ? 0.55 : 0.9);
    if (s === 4 || s === 12) this.clap(t, out);
    if (s % 2 === 0) this.hat(t, out, s % 4 === 2 ? 1 : 0.45);
    if (s === 15) this.hat(t, out, 0.35);
    for (const [bs, iv] of BASS) if (bs === s) this.bass(t, out, ROOTS[bar] + iv, STEP * 1.6);
    if (s === 2 || s === 6 || s === 10 || s === 14) this.stab(t, out, CHORDS[bar], s === 6 || s === 14 ? 1 : 0.6);
    const m = MELODY[step];
    if (m) this.marimba(t, out, m);
  }

  private env(g: AudioParam, t: number, attack: number, peak: number, decay: number): void {
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private kick(t: number, out: AudioNode, vel: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
    this.env(g.gain, t, 0.003, 0.95 * vel, 0.3);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.36);
  }

  private clap(t: number, out: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    src.connect(bp).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.2);
  }

  private hat(t: number, out: AudioNode, vel: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = ctx.createGain();
    this.env(g.gain, t, 0.001, 0.11 * vel, 0.04);
    src.connect(hp).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.07);
  }

  private bass(t: number, out: AudioNode, midi: number, dur: number): void {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = f;
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(320, t + dur);
    const g = ctx.createGain();
    this.env(g.gain, t, 0.006, 0.34, dur);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(out);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  private stab(t: number, out: AudioNode, notes: number[], vel: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const g = ctx.createGain();
    this.env(g.gain, t, 0.004, 0.07 * vel, 0.16);
    lp.connect(g).connect(out);
    for (const n of notes) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = mtof(n);
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.24);
    }
  }

  private marimba(t: number, out: AudioNode, midi: number): void {
    const ctx = this.ctx!;
    const f = mtof(midi);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx.createGain();
    this.env(g.gain, t, 0.002, 0.2, 0.42);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 3.98;
    const g2 = ctx.createGain();
    this.env(g2.gain, t, 0.001, 0.07, 0.07);
    o.connect(g).connect(out);
    o2.connect(g2).connect(out);
    o.start(t);
    o2.start(t);
    o.stop(t + 0.5);
    o2.stop(t + 0.12);
  }
}
