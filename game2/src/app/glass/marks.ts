/** Which marks the player's glass has, and how old ones fade. Only the list; index.ts draws it. */
import type { BattleState, HurtBy } from '../../core/battle/types.ts';

/** `x`, `y` in shares of the window, `size` as a share of its shorter side, `strength` from 0 to 1. The seed gives the shape. */
export type Mark = { by: HurtBy; x: number; y: number; size: number; seed: number; strength: number };

/** The share of its armour a ship loses for every mark. */
export const LOSS = 0.5;
/** What every new mark leaves of the older ones, and of the wear the glass came with. Marks are rare, so an old one stays for many fights. */
export const FADE = 0.93, FADE_WEAR = 0.96;
/** Fainter ones are gone. */
const GONE = 0.1;
const KINDS: readonly HurtBy[] = ['fire', 'electricity', 'acid', 'plasma', 'field', 'impact'];

/** Older marks fade a little, and the new one stands last. */
export const add = (marks: readonly Mark[], m: Mark): Mark[] => [...marks.map((o) => ({ ...o, strength: o.strength * FADE })).filter((o) => o.strength >= GONE), m];

/** What one kind of damage did since the last mark, and the direction it came from. */
type Share = { damage: number; x: number; y: number };

/** Collects the damage of one ship until it has lost enough for a mark. Every fight starts from zero, as the ship is whole again. */
export class Hits {
  private hurt = new Map<HurtBy, Share>();
  /** Damage since the last mark, and the armour the ship had after the last step. */
  private lost = 0; private armour = 0;
  private ship: number | null = null;

  start() { this.hurt.clear(); this.lost = 0; this.ship = null; }
  /** Call after every step of the fight. Gives back the new marks, mostly none. */
  step(state: BattleState, mine: number | null, random: () => number): Mark[] {
    if (mine === null) return [];
    const ship = state.ships[mine], full = ship.stats.armour, marks: Mark[] = [];
    if (mine !== this.ship) { this.start(); this.ship = mine; this.armour = full; }
    // The last hit often does more damage than there was armour left. Only what the ship had can be lost.
    let left = ship.armour > 0 ? Infinity : this.armour;
    this.armour = ship.armour;
    const c = Math.cos(ship.heading), s = Math.sin(ship.heading);
    for (const e of state.events) if (e.kind === 'hurt' && e.ship === mine) {
      let damage = Math.min(e.damage, left);
      left -= damage;
      while (damage > 0) {
        const part = Math.min(damage, full * LOSS - this.lost), h = this.hurt.get(e.material) ?? { damage: 0, x: 0, y: 0 };
        h.damage += part; h.x += (e.local.x * c - e.local.y * s) * part; h.y += (e.local.x * s + e.local.y * c) * part;
        this.hurt.set(e.material, h); this.lost += part; damage -= part;
        // A little less is enough, or rounding could cost a lost ship its second mark.
        if (this.lost >= full * LOSS * (1 - 1e-6)) { marks.push(this.mark(random)); this.hurt.clear(); this.lost = 0; }
      }
    }
    return marks;
  }
  /** Chance picks the kind: what did 70% of the damage leaves its mark 7 times out of 10. It lies on the side that damage came from, away from the middle where the fight is. */
  private mark(random: () => number): Mark {
    const all = [...this.hurt];
    let pick = random() * this.lost, i = 0;
    while (i < all.length - 1 && (pick -= all[i][1].damage) >= 0) i++;
    const [by, from] = all[i], way = Math.atan2(from.y, from.x) + (random() - 0.5) * 1.1, out = 0.72 + 0.24 * random(), dx = Math.cos(way), dy = Math.sin(way), edge = 0.5 / Math.max(Math.abs(dx), Math.abs(dy));
    return { by, x: 0.5 + dx * edge * out, y: 0.5 + dy * edge * out, size: 0.26 + 0.14 * random(), seed: Math.floor(random() * 2 ** 31), strength: 1 };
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
