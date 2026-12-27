/** Choosing who flies. A fleet is a list of ship keys (ships.ts), so the same ship can come more than once. */
import { TUNING } from '../../core/tuning.ts';
import type { QuickShip } from './ships.ts';

export type Fleet = readonly string[];
export const MOST = TUNING.fleet;
type Ships = readonly QuickShip[];

export const count = (f: Fleet, key: string) => f.filter((k) => k === key).length;
export const strength = (f: Fleet, ships: Ships) => f.reduce((n, k) => n + (ships.find((s) => s.key === k)?.points ?? 0), 0);
export const canAdd = (f: Fleet, ships: Ships, key: string, most = MOST) => f.length < most && ships.some((s) => s.key === key && !s.grounded);
export const add = (f: Fleet, ships: Ships, key: string, most?: number): Fleet => (canAdd(f, ships, key, most) ? [...f, key] : f);
/** Takes out the ship at this place. */
export const without = (f: Fleet, i: number): Fleet => f.filter((_, k) => k !== i);
/** Puts the ship at this place first, so that the player flies it. */
export const lead = (f: Fleet, i: number): Fleet => (i > 0 && i < f.length ? [f[i], ...without(f, i)] : f);
/** Makes the player fly this ship: one that is there already moves to the front, another takes the place of the first. */
export function fly(f: Fleet, ships: Ships, key: string): Fleet { const i = f.indexOf(key); return i >= 0 ? lead(f, i) : canAdd([], ships, key) ? [key, ...f.slice(1)] : f; }
/** A remembered fleet as far as it still holds: ships may be gone or no longer able to fly. */
export const tidy = (f: unknown, ships: Ships, most?: number): Fleet =>
  (Array.isArray(f) ? f : []).reduce<Fleet>((kept, k) => (typeof k === 'string' ? add(kept, ships, k, most) : kept), []);

/** How the sides compare, in words. A quarter more is where it starts to show. */
export function balance(mine: Fleet, foes: Fleet, ships: Ships): string {
  const a = strength(mine, ships), b = strength(foes, ships);
  return !mine.length ? 'Add a ship to your side.' : !foes.length ? 'Add someone to fight against.' : b > a * 1.25 ? 'The other side is stronger.' : a > b * 1.25 ? 'Your side is stronger.' : 'Both sides are about even.';
}

/** Opponents worth about as many points as the player's side. At least one. `random` gives 0 to 1. */
export function surprise(worth: number, ships: Ships, random: () => number, most = MOST): Fleet {
  const able = ships.filter((s) => !s.grounded && s.points > 0);
  if (!able.length) return [];
  const pick = (from: Ships) => from[Math.min(from.length - 1, Math.floor(random() * from.length))];
  const attempt = (): Fleet => {
    // Two kinds at most: a fight against a bit of everything has no character.
    const fits = able.filter((s) => s.points <= worth * 1.1), first = fits.length ? pick(fits) : able.reduce((a, b) => (b.points < a.points ? b : a)), kinds = [first, pick(able)];
    const f = [first.key];
    let left = worth * 1.1 - first.points;
    while (f.length < most) {
      const more = kinds.filter((s) => s.points <= left);
      if (!more.length) break;
      const s = pick(more);
      f.push(s.key); left -= s.points;
    }
    return f;
  };
  const off = (f: Fleet) => Math.abs(strength(f, ships) - worth) / Math.max(1, worth);
  let best = attempt();
  // The first that comes close enough, so that surprises stay surprising.
  for (let i = 0; i < 30 && off(best) > 0.15; i++) { const next = attempt(); if (off(next) < off(best)) best = next; }
  return best;
}
