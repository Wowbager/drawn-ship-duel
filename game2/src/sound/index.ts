/** The sound of the game. One mixer for everything; it stays silent until the first press, as browsers want it. */
import type { BattleState } from '../core/battle/types.ts';
import type { WeaponSpec } from '../core/ship/weapons.ts';
import { clamp } from '../core/geometry.ts';
import { heard, hums, shotOf, type HumId } from './heard.ts';
import { Mixer, type Loop } from './mixer.ts';
import { playSound } from './recipes.ts';

const mixer = new Mixer();
const HUMS: Record<HumId, { make: Parameters<Mixer['loop']>[0]; loud: number }> = {
  engine: { make: { filter: 'lowpass', at: 210, hum: 46, type: 'triangle' }, loud: 0.1 },
  beam: { make: { filter: 'bandpass', at: 1300, q: 5, hum: 128, type: 'sawtooth' }, loud: 0.15 },
  crackle: { make: { filter: 'bandpass', at: 2600, q: 1.5, flutter: 23 }, loud: 0.17 },
  bubble: { make: { filter: 'bandpass', at: 420, q: 4, hum: 74, type: 'sawtooth', flutter: 7 }, loud: 0.17 },
};

/** Starts listening for presses: they wake the sound up, and buttons click. `volume` is from 0 to 1. */
export function startSound(volume: number) {
  mixer.volume(volume);
  // Which of these counts as a press differs between browsers.
  for (const t of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const) addEventListener(t, () => { if (!document.hidden) mixer.wake(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) mixer.sleep(); else if (mixer.started) mixer.wake(); });
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element && e.target.closest<HTMLButtonElement>('button, a[href], [role=button]');
    // Firing has a sound of its own.
    if (b && !b.classList.contains('fire') && !b.disabled) playSound(mixer, b.classList.contains('main') ? 'go' : 'press', 0.7);
  }, { capture: true });
}
export const setVolume = (v: number) => { mixer.volume(v); if (v) mixer.wake(); };
/** So that somebody moving the volume hears what they get. */
export const tryVolume = () => playSound(mixer, 'cannon');

/** One shot outside a fight. Weapons that hum in battle buzz for a moment here. */
export const fireSound = (spec: WeaponSpec) => { const shot = shotOf(spec) ?? { id: 'laser' as const, size: spec.kind === 'field' ? 2.2 : 1.7 }; playSound(mixer, shot.id, 0.5, 0, clamp(shot.size, 0.6, 2.2)); };

/** Listens to one fight after another. Call `step` after every step of the engine. */
export class BattleSound {
  private loops = new Map<HumId, Loop>();
  private lately: Parameters<typeof hums>[2] = new Map();
  private ended = false;

  start() { this.hush(); this.lately.clear(); this.ended = false; }
  step(state: BattleState, mine: number | null) {
    if (!mixer.awake) return;
    for (const s of heard(state, mine)) playSound(mixer, s.id, s.loud, s.pan, s.size);
    const now = hums(state, mine, this.lately);
    for (const id of Object.keys(HUMS) as HumId[]) {
      let loop = this.loops.get(id);
      if (!loop) { if (!now[id].loud) continue; const made = mixer.loop(HUMS[id].make); if (!made) continue; this.loops.set(id, (loop = made)); }
      loop.level(now[id].loud * HUMS[id].loud, now[id].loud ? now[id].pan : undefined);
    }
    if (state.winner !== null && !this.ended) { this.ended = true; playSound(mixer, state.winner < 0 ? 'draw' : state.winner === 0 || mine === null ? 'win' : 'lose'); }
  }
  /** While the fight stands still. */
  hush() { for (const l of this.loops.values()) l.level(0); }
  end() { for (const l of this.loops.values()) l.end(); this.loops.clear(); }
}
