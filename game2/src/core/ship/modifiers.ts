/**
 * Modifiers: small advantages for ships that aren't a neat pile of big blocks. There are four ways to earn levels, and a ship can have one modifier:
 * - mixed: field types so mixed up that the biggest blocks of its class don't fit
 * - apart: every weapon and engine stands well away from the next one
 * - arms: tanks at the ends of separate arms (arms.ts)
 * - space: hull that nothing stands on. Empty fields (drawn boxes without a symbol) are not unused hull.
 * All choices are always on offer, so drawing the same ship again can't bring a better one.
 */
import { polyArea } from '../geometry.ts';
import { armsOf } from './arms.ts';
import { cellsOf, remembered, type ShipDesign } from './design.ts';
import { CLASSES, classOf, fieldType, type FieldType } from './classes.ts';

export const SOURCES = ['mixed', 'apart', 'arms', 'space'] as const;
export type Source = (typeof SOURCES)[number];
export type ModId = 'reload' | 'storage' | 'thrift' | 'regen' | 'engine' | 'light';
/** The one modifier the player chose. */
export type Mods = { id?: ModId };
export type Effects = { rate: number; energy: number; shotCost: number; push: number; turn: number; /** Of the metal it takes to build. */ metal: number; /** Share of the armour that grows back every second. */ regrow: number };
const NONE: Effects = { regrow: 0, rate: 1, energy: 1, shotCost: 1, push: 1, turn: 1, metal: 1 };

export type Modifier = { name: string; source: Source; /** What each level does, as a share: 0.05 is 5 percent. */ step: number; about: (percent: number) => string; effect: (by: number) => Partial<Effects> };
/**
 * Steps come from `npm run balance:modifiers`. Mixed-up ships win almost 40 percent of their fights with compact ones, and up to 45 percent with a modifier.
 * Frigates and cruisers with arms lose 5 to 10 of 100 fights more than compact ones and get close to even with deep tanks. A scout holds too little energy for that to help it much, whatever the step. Weapons and engines apart cost hull but hardly weaken a ship, so thrifty guns have a smaller step.
 * Larger steps bring next to nothing, because the armour those ships lack is not something a gun modifier can replace. Unused hull costs only metal, so its modifiers are small.
 */
export const MODIFIERS: Record<ModId, Modifier> = {
  reload: { name: 'Quick loaders', source: 'mixed', step: 0.12, about: (p) => `Weapons fire ${p}% faster`, effect: (by) => ({ rate: 1 + by }) },
  storage: { name: 'Deep tanks', source: 'arms', step: 0.15, about: (p) => `Stores ${p}% more energy`, effect: (by) => ({ energy: 1 + by }) },
  thrift: { name: 'Thrifty guns', source: 'apart', step: 0.08, about: (p) => `Shots cost ${p}% less energy`, effect: (by) => ({ shotCost: 1 - by }) },
  regen: { name: 'Living hull', source: 'mixed', step: 0.01, about: (p) => `Regrows ${p}% armour a second`, effect: (by) => ({ regrow: by }) },
  engine: { name: 'Strong engines', source: 'space', step: 0.06, about: (p) => `Flies and turns ${p}% faster`, effect: (by) => ({ push: 1 + by, turn: 1 + by }) },
  light: { name: 'Simple frame', source: 'space', step: 0.05, about: (p) => `Takes ${p}% less metal to build`, effect: (by) => ({ metal: 1 - by }) },
};
export const MOD_IDS = Object.keys(MODIFIERS) as ModId[];
export const modsFor = (s: Source) => MOD_IDS.filter((id) => MODIFIERS[id].source === s);

export const LEVELS = {
  most: 3,
  /** Share of strength lost to small blocks, for level 1, 2 and 3. */
  mixed: [0.06, 0.12, 0.18],
  /** Free squares between any weapon or engine and the nearest other one. */
  apart: [1, 2, 3],
  /** Arms with tanks at their ends. One is only a tail, and that is no weakness. */
  arms: [2, 3, 4],
  /** Squares of unused hull for every square with a block on it. */
  space: [0.3, 0.55, 0.8],
};
const level = (v: number, steps: readonly number[]) => steps.filter((s) => v >= s).length;

/** Squares of hull without any block or empty field. */
export const unusedHull = remembered((d): number => Math.max(0, d.hull.reduce((n, o) => n + polyArea(o.map(([x, y]) => ({ x, y }))), 0) - d.blocks.reduce((n, b) => n + cellsOf(b).length, 0)));

/** Top to bottom, so that the order in which blocks were drawn doesn't matter. */
const byPlace = (a: string, b: string) => { const [ax, ay] = a.split(',').map(Number), [bx, by] = b.split(',').map(Number); return ay - by || ax - bx; };
/** What a square is worth inside a block of side k: big blocks do more per square. The same line as reactors and armour follow. */
const worth = (side: number) => 2 + 0.5 * (side - 1);
/** The share of strength lost because the biggest blocks of the class don't fit. How the player split the fields doesn't matter, only where each type is. */
export const mixedUp = remembered((d): number => {
  const c = classOf(d) ?? CLASSES[CLASSES.length - 1];
  let have = 0, could = 0;
  for (const type of ['engine', 'energy', 'defence'] as FieldType[]) {
    const most = Math.floor(Math.sqrt(c.largest[type])), left = new Set(d.blocks.filter((b) => b.symbol !== 'empty' && fieldType(b) === type).flatMap((b) => cellsOf(b).map((q) => q.join())));
    // A type that has no larger block in this class can't be mixed up, so it doesn't count.
    if (most < 2) continue;
    could += left.size * worth(most);
    for (let k = most; k > 0; k--) for (const at of [...left].sort(byPlace)) {
      const [x, y] = at.split(',').map(Number), square = Array.from({ length: k * k }, (_, i) => `${x + (i % k)},${y + Math.floor(i / k)}`);
      if (square.every((q) => left.has(q))) { for (const q of square) left.delete(q); have += k * k * worth(k); }
    }
  }
  return could ? 1 - have / could : 0;
});

/** Free squares between the two weapons or engines that stand closest, or null with fewer than `APART` of them: two are always far apart. */
export const APART = 4;
export const apart = remembered((d): number | null => {
  const all = d.blocks.filter((b) => b.symbol !== 'empty' && ['weapon', 'engine'].includes(fieldType(b)));
  if (all.length < APART) return null;
  let least = Infinity;
  // Corner to corner they touch as well, so the larger of both gaps counts.
  all.forEach((a, i) => { for (const b of all.slice(i + 1)) least = Math.min(least, Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h)); });
  return least;
});
/** Levels from 0 to 3 for each source. */
export const levels = remembered((d): Record<Source, number> => {
  const used = d.blocks.reduce((n, b) => n + cellsOf(b).length, 0);
  return { mixed: level(mixedUp(d), LEVELS.mixed), apart: level(apart(d) ?? 0, LEVELS.apart), arms: level(armsOf(d).count, LEVELS.arms), space: used ? level(unusedHull(d) / used, LEVELS.space) : 0 };
});
/** Small shares keep one digit after the point, or the levels of a living hull would all read the same. */
const percent = (by: number) => (by < 0.02 ? Math.round(by * 1000) / 10 : Math.round(by * 100));
/** What a chosen modifier does on this ship, in words, or null when the ship hasn't earned it. */
export function modText(d: ShipDesign, id: ModId): string | null { const m = MODIFIERS[id], by = levels(d)[m.source] * m.step; return by ? m.about(percent(by)) : null; }
/** What one level of it does, in words. */
export const perLevel = (id: ModId): string => MODIFIERS[id].about(percent(MODIFIERS[id].step));
/** The modifier that works on this ship: the chosen one, once it is earned. */
export function modOf(d: ShipDesign, { id }: Mods = {}): { id: ModId; level: number } | null { const n = id ? levels(d)[MODIFIERS[id].source] : 0; return id && n ? { id, level: n } : null; }
export function effectsOf(d: ShipDesign, mods?: Mods): Effects {
  const m = modOf(d, mods);
  return { ...NONE, ...(m && MODIFIERS[m.id].effect(m.level * MODIFIERS[m.id].step)) };
}
