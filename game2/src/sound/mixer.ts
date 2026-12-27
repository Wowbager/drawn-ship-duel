/** Makes every sound of the game out of tones and noise, so there is nothing to load. Knows nothing about ships. */

export type Tone = { type?: OscillatorType; /** Pitch at the start and the end, in hertz. */ from: number; to?: number; seconds: number; loud: number; attack?: number; /** Seconds to wait first. */ after?: number };
export type Hiss = { filter: BiquadFilterType; from: number; to?: number; q?: number; seconds: number; loud: number; attack?: number; after?: number };
export type Loop = { /** 0 to 1; it glides there. */ level(v: number, pan?: number): void; end(): void };

/** Brings everything up to a level that carries over a phone's loudspeaker. The compressor behind it keeps large fights from clipping. */
const BOOST = 2.4;
/** More at once is only mud, and slow phones start to crackle. */
const VOICES = 26;

export class Mixer {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private white!: AudioBuffer;
  private voices = 0; private loud = 0;

  /** Browsers only allow sound after a press, so this is called from one. */
  wake() {
    if (!this.loud || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      const c = this.ctx, squash = c.createDynamicsCompressor();
      this.out = c.createGain(); this.out.gain.value = this.loud * BOOST; this.out.connect(squash); squash.connect(c.destination);
      squash.threshold.value = -16; squash.ratio.value = 6;
      this.white = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.white.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }
  sleep() { if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {}); }
  /** 0 is off. Half way sounds about half as loud. */
  volume(v: number) { this.loud = v * v; if (this.ctx) this.out.gain.setTargetAtTime(this.loud * BOOST, this.ctx.currentTime, 0.02); }
  get started() { return !!this.ctx; }
  get awake() { return this.ctx?.state === 'running' && this.loud > 0; }

  /** Plays the parts of one sound together. `loud` scales all of them, `pan` goes from -1 to 1. */
  play(parts: readonly (Tone | Hiss)[], loud = 1, pan = 0) {
    if (!this.awake || this.voices + parts.length > VOICES) return;
    for (const p of parts) this.one(p, loud, pan);
  }
  private one(p: Tone | Hiss, loud: number, pan: number) {
    const c = this.ctx!, t = c.currentTime + (p.after ?? 0), end = t + p.seconds, g = c.createGain(), side = c.createStereoPanner(), glide = (a: AudioParam) => { a.setValueAtTime(p.from, t); if (p.to) a.exponentialRampToValueAtTime(p.to, end); };
    let source: OscillatorNode | AudioBufferSourceNode;
    if ('filter' in p) {
      const f = c.createBiquadFilter();
      source = c.createBufferSource(); source.buffer = this.white; source.loop = true;
      f.type = p.filter; f.Q.value = p.q ?? 1; glide(f.frequency); source.connect(f); f.connect(g);
    } else { source = c.createOscillator(); source.type = p.type ?? 'sine'; glide(source.frequency); source.connect(g); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p.loud * loud, t + (p.attack ?? 0.004)); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, p.loud * loud * 0.06), end); g.gain.linearRampToValueAtTime(0, end + 0.015);
    side.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(side); side.connect(this.out);
    if (source instanceof AudioBufferSourceNode) source.start(t, Math.random()); else source.start(t);
    source.stop(end + 0.02); this.voices++;
    source.onended = () => { this.voices--; side.disconnect(); g.disconnect(); };
  }

  /** A sound that goes on until it is turned down. Null while sound is off. */
  loop(p: { filter: BiquadFilterType; at: number; q?: number; /** A tone under the noise, and how much of it. */ hum?: number; type?: OscillatorType; /** How often a second it flutters. */ flutter?: number }): Loop | null {
    if (!this.ctx) return null;
    const c = this.ctx, g = c.createGain(), side = c.createStereoPanner(), f = c.createBiquadFilter(), noise = c.createBufferSource(), sources: AudioScheduledSourceNode[] = [noise];
    noise.buffer = this.white; noise.loop = true; f.type = p.filter; f.frequency.value = p.at; f.Q.value = p.q ?? 1;
    noise.connect(f); f.connect(g); g.gain.value = 0; g.connect(side); side.connect(this.out);
    if (p.hum) { const o = c.createOscillator(), k = c.createGain(); o.type = p.type ?? 'sine'; o.frequency.value = p.hum; k.gain.value = 0.5; o.connect(k); k.connect(g); sources.push(o); }
    if (p.flutter) { const o = c.createOscillator(), k = c.createGain(); o.type = 'square'; o.frequency.value = p.flutter; k.gain.value = p.at * 0.45; o.connect(k); k.connect(f.frequency); sources.push(o); }
    for (const s of sources) s.start();
    let was = 0, where = 0;
    return {
      level(v, pan = where) {
        if (Math.abs(v - was) > 0.004 || (v === 0 && was !== 0)) g.gain.setTargetAtTime((was = v), c.currentTime, 0.05);
        if (Math.abs(pan - where) > 0.05) side.pan.setTargetAtTime((where = Math.max(-1, Math.min(1, pan))), c.currentTime, 0.08);
      },
      end() { g.gain.setTargetAtTime(0, c.currentTime, 0.04); for (const s of sources) s.stop(c.currentTime + 0.3); sources[0].onended = () => side.disconnect(); },
    };
  }
}
