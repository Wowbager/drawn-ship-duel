/** What everything sounds like: dull and mechanical, like an old ship heard through its own hull. */
import type { Hiss, Mixer, Tone } from './mixer.ts';

export type SoundId = 'cannon' | 'shotgun' | 'web' | 'laser' | 'rocket' | 'torpedo' | 'opened' | 'hit' | 'shield' | 'crash' | 'blast' | 'shockwave' | 'destroyed' | 'win' | 'lose' | 'draw' | 'press' | 'go';
type Recipe = { parts: (size: number) => (Tone | Hiss)[]; /** Milliseconds before the same sound may start again. Many ships firing at once would drown everything else. */ gap: number };

/** `size` is 1 for the usual one: a larger weapon or explosion is deeper and longer. */
export const RECIPES: Record<SoundId, Recipe> = {
  cannon: { gap: 45, parts: (s) => [{ type: 'square', from: 420 / s, to: 110 / s, seconds: 0.09, loud: 0.23 }, { filter: 'bandpass', from: 1900 / s, to: 500, seconds: 0.07, loud: 0.69 }] },
  shotgun: { gap: 70, parts: () => [{ filter: 'lowpass', from: 3200, to: 260, seconds: 0.24, loud: 0.55 }, { type: 'triangle', from: 150, to: 48, seconds: 0.2, loud: 0.4 }] },
  web: { gap: 90, parts: () => [{ type: 'sine', from: 160, to: 520, seconds: 0.28, loud: 0.33, attack: 0.03 }, { filter: 'bandpass', from: 500, to: 1500, q: 3, seconds: 0.3, loud: 0.38 }] },
  laser: { gap: 50, parts: (s) => [{ type: 'sawtooth', from: 1500 / s, to: 340 / s, seconds: 0.1, loud: 0.22 }] },
  rocket: { gap: 70, parts: (s) => [{ filter: 'bandpass', from: 320, to: 1500 / s, q: 0.8, seconds: 0.42, loud: 0.55, attack: 0.03 }] },
  torpedo: { gap: 90, parts: (s) => [{ type: 'triangle', from: 210 / s, to: 70, seconds: 0.4, loud: 0.34 }, { filter: 'lowpass', from: 900, to: 200, seconds: 0.4, loud: 0.3 }] },
  opened: { gap: 120, parts: () => [{ filter: 'highpass', from: 1200, to: 3600, seconds: 0.5, loud: 0.21, attack: 0.05 }] },
  hit: { gap: 40, parts: () => [{ filter: 'bandpass', from: 2600, to: 900, q: 2, seconds: 0.05, loud: 0.51 }, { type: 'triangle', from: 240, to: 130, seconds: 0.05, loud: 0.24 }] },
  shield: { gap: 70, parts: () => [{ type: 'sine', from: 940, to: 620, seconds: 0.14, loud: 0.2 }, { type: 'sine', from: 1420, to: 1200, seconds: 0.1, loud: 0.1 }] },
  crash: { gap: 120, parts: (s) => [{ filter: 'bandpass', from: 700, to: 180, q: 2, seconds: 0.3 * s, loud: 0.6 }, { type: 'square', from: 95, to: 40, seconds: 0.22 * s, loud: 0.16 }] },
  blast: { gap: 60, parts: (s) => [{ filter: 'lowpass', from: 1500 / s, to: 90, seconds: 0.3 + 0.22 * s, loud: 0.6 }, { type: 'sine', from: 120 / s, to: 34, seconds: 0.25 + 0.15 * s, loud: 0.45 }] },
  // A torpedo goes off: a deep drop, and air that rushes outwards after it.
  shockwave: { gap: 60, parts: (s) => [{ type: 'sine', from: 260 / s, to: 30, seconds: 0.3 + 0.2 * s, loud: 0.6 }, { filter: 'bandpass', from: 300, to: 1900 / s, q: 1.4, seconds: 0.26 + 0.16 * s, loud: 0.42, attack: 0.05 }] },
  destroyed: { gap: 150, parts: (s) => [{ filter: 'lowpass', from: 2400, to: 60, seconds: 0.9 + 0.5 * s, loud: 0.95 }, { type: 'sine', from: 110, to: 26, seconds: 0.8 + 0.4 * s, loud: 0.8 }, { filter: 'bandpass', from: 900, to: 200, q: 3, seconds: 0.7, loud: 0.3, after: 0.16 }] },
  win: { gap: 0, parts: () => [262, 330, 392, 523].map((f, i): Tone => ({ type: 'triangle', from: f, seconds: i === 3 ? 0.7 : 0.22, loud: 0.26, after: 0.75 + i * 0.13 })) },
  lose: { gap: 0, parts: () => [294, 233, 175].map((f, i): Tone => ({ type: 'triangle', from: f, to: f * 0.96, seconds: i === 2 ? 0.9 : 0.3, loud: 0.26, after: 0.75 + i * 0.22 })) },
  draw: { gap: 0, parts: () => [262, 262].map((f, i): Tone => ({ type: 'triangle', from: f, seconds: 0.3, loud: 0.22, after: 0.4 + i * 0.28 })) },
  press: { gap: 30, parts: () => [{ filter: 'bandpass', from: 1700, to: 1100, q: 4, seconds: 0.03, loud: 0.78 }, { type: 'square', from: 180, to: 120, seconds: 0.03, loud: 0.13 }] },
  go: { gap: 30, parts: () => [{ filter: 'bandpass', from: 1200, to: 500, q: 2, seconds: 0.07, loud: 0.76 }, { type: 'square', from: 130, to: 82, seconds: 0.09, loud: 0.18 }] },
};

const last = new Map<SoundId, number>();
export function playSound(mixer: Mixer, id: SoundId, loud = 1, pan = 0, size = 1) {
  const now = performance.now(), r = RECIPES[id];
  if (now - (last.get(id) ?? -Infinity) < r.gap) return;
  last.set(id, now);
  mixer.play(r.parts(size), loud, pan);
}
