/** Choosing which ships go into a fight. A fleet is a list of keys (see hangar.ts); the player flies the first. */
import { TUNING } from '../core/tuning.ts';
import type { Pick } from './hangar.ts';

export type Fleet = readonly string[];
export const MOST = TUNING.fleet;

type Ships = readonly Pick[];
const find = (ships: Ships, key: string) => ships.find((s) => s.key === key);
export const count = (f: Fleet, key: string) => f.filter((k) => k === key).length;
export const spent = (f: Fleet, ships: Ships) => f.reduce((n, k) => n + (find(ships, k)?.cost ?? 0), 0);

/** Null when one more of this ship may come, otherwise the reason. */
export function whyNot(f: Fleet, ships: Ships, key: string, points = Infinity, most = MOST): string | null {
  const s = find(ships, key);
  if (!s) return 'This ship is gone.';
  if (s.grounded) return s.grounded;
  if (f.length >= most) return `At most ${most} ships.`;
  if (spent(f, ships) + s.cost > points) return s.cost > points ? 'Too expensive for now.' : 'Not enough fleet points left.';
  return null;
}
export const add = (f: Fleet, ships: Ships, key: string, points?: number, most?: number): Fleet => (whyNot(f, ships, key, points, most) ? f : [...f, key]);
/** Takes out the last one of its kind. */
export function remove(f: Fleet, key: string): Fleet { const i = f.lastIndexOf(key); return i < 0 ? f : [...f.slice(0, i), ...f.slice(i + 1)]; }
/** Puts the ship at this place first, so that the player flies it. */
export const lead = (f: Fleet, i: number): Fleet => (i > 0 && i < f.length ? [f[i], ...f.slice(0, i), ...f.slice(i + 1)] : f);

/** A remembered fleet as far as it still holds: ships may be gone, grounded or have grown too expensive since. */
export const tidy = (f: unknown, ships: Ships, points?: number, most?: number): Fleet =>
  (Array.isArray(f) ? f : []).reduce<Fleet>((kept, k) => (typeof k === 'string' ? add(kept, ships, k, points, most) : kept), []);

/** Opponents worth about as much as the player's side. At least one, at most `most`. `random` gives 0 to 1. */
export function surprise(worth: number, ships: Ships, random: () => number, most = MOST): Fleet {
  const able = ships.filter((s) => !s.grounded);
  if (!able.length) return [];
  const cheapest = able.reduce((a, b) => (b.cost < a.cost ? b : a)), pick = (from: Ships) => from[Math.min(from.length - 1, Math.floor(random() * from.length))];
  let f: string[] = [], left = worth * (0.8 + random() * 0.4);
  // Two kinds at most: a fight against a bit of everything has no character.
  const first = pick(able.filter((s) => s.cost <= left).length ? able.filter((s) => s.cost <= left) : [cheapest]), kinds = [first, pick(able)];
  f = [first.key]; left -= first.cost;
  while (f.length < most) {
    const fit = kinds.filter((s) => s.cost <= left);
    if (!fit.length) break;
    const s = pick(fit);
    f.push(s.key); left -= s.cost;
  }
  return f;
}
