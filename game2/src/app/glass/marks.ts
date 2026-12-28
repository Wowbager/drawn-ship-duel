/** Which marks the player's glass has, and how old ones fade. Only the list; index.ts draws it. */
import type { BattleState, HurtBy } from '../../core/battle/types.ts';
import { clamp } from '../../core/geometry.ts';

/** `x`, `y` in shares of the window, `size` as a share of its shorter side, `strength` from 0 to 1. The seed gives the shape. */
export type Mark = { by: HurtBy; x: number; y: number; size: number; seed: number; strength: number };

/** What every new mark leaves of the older ones, and of the wear the glass came with. */
export const FADE = 0.87, FADE_WEAR = 0.96;
/** Fainter ones are gone. */
const GONE = 0.1;
/** Seconds between two marks. What burns or shocks without a pause would cover the glass in no time. */
const PAUSE = 0.7;
const KINDS: readonly HurtBy[] = ['fire', 'electricity', 'acid', 'plasma', 'field', 'impact'];

/** Older marks fade a little, and the new one stands last. */
export const add = (marks: readonly Mark[], m: Mark): Mark[] => [...marks.map((o) => ({ ...o, strength: o.strength * FADE })).filter((o) => o.strength >= GONE), m];

/** Collects the damage of one ship until it is time for a mark. */
export class Hits {
  private hurt = new Map<HurtBy, number>();
  private x = 0; private y = 0;
  private last = -Infinity;
  private ship: number | null = null;

  start() { this.hurt.clear(); this.x = this.y = 0; this.last = -Infinity; this.ship = null; }
  /** Call after every step of the fight. Gives back a new mark or null. */
  step(state: BattleState, mine: number | null, random: () => number): Mark | null {
    if (mine === null) return null;
    if (mine !== this.ship) { this.hurt.clear(); this.x = this.y = 0; this.ship = mine; }
    const ship = state.ships[mine];
    for (const e of state.events) if (e.kind === 'hurt' && e.ship === mine) {
      this.hurt.set(e.material, (this.hurt.get(e.material) ?? 0) + e.damage);
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading);
      this.x += (e.local.x * c - e.local.y * s) * e.damage; this.y += (e.local.x * s + e.local.y * c) * e.damage;
    }
    if (!this.hurt.size || state.time - this.last < PAUSE) return null;
    // Most of it was done by one of them; the mark is of that kind. It lies on the side the damage came from, away from the middle where the fight is.
    const all = [...this.hurt], damage = all.reduce((n, [, d]) => n + d, 0), by = all.reduce((a, b) => (b[1] > a[1] ? b : a))[0], way = Math.atan2(this.y, this.x) + (random() - 0.5) * 1.1, out = 0.72 + 0.24 * random(), dx = Math.cos(way), dy = Math.sin(way), edge = 0.5 / Math.max(Math.abs(dx), Math.abs(dy));
    this.hurt.clear(); this.x = this.y = 0; this.last = state.time;
    return { by, x: 0.5 + dx * edge * out, y: 0.5 + dy * edge * out, size: clamp(0.13 + 0.55 * Math.sqrt(damage / ship.stats.armour) * 0.6, 0.15, 0.4), seed: Math.floor(random() * 2 ** 31), strength: 1 };
  }
}

/** What was kept from the last visit. Anything that can't be read is left out. */
export function readMarks(v: unknown): { wear: number; marks: Mark[] } {
  const o = (typeof v === 'object' && v !== null ? v : {}) as { wear?: unknown; marks?: unknown }, number = (n: unknown, a: number, b: number) => typeof n === 'number' && n >= a && n <= b;
  return {
    wear: number(o.wear, 0, 1) ? (o.wear as number) : 1,
    marks: (Array.isArray(o.marks) ? (o.marks as Mark[]) : []).filter((m) => m && KINDS.includes(m.by) && number(m.x, 0, 1) && number(m.y, 0, 1) && number(m.size, 0, 1) && number(m.seed, 0, 2 ** 31) && number(m.strength, 0, 1)).slice(-40),
  };
}
