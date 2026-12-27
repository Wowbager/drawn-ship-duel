/** Sensible ways to finish the ready-made plans, used by the balance tools and the tests. */
import { READY_SHIPS } from '../src/core/content/index.ts';
import { isEmpty, parseDesign, type ShipDesign, type SymbolId } from '../src/core/ship/design.ts';

/** One word for each empty field, in the order of the drawing. A mirrored pair always gets the same part. */
export const FILLS: Record<string, string[]> = {
  wasp: ['armour reloader', 'energyShield reactor', 'armour tank'],
  beetle: ['tank', 'reactor'],
  firefly: ['armour tank', 'energyShield tank', 'armour reactor'],
  mantis: ['armour tank', 'energyShield reactor'],
  stingray: ['tank', 'reactor'],
  badger: ['tank', 'reactor'],
  hornbill: ['armour tank', 'energyShield reactor', 'armour reloader'],
  walrus: ['armour', 'energyShield'],
  heron: ['energyShield', 'armour'],
};
/** The empty fields in the order they get their parts: mirrored pairs count once. */
export function emptyGroups(d: ShipDesign): number[][] {
  const xs = d.hull.flat().map((p) => p[0]), sum = Math.min(...xs) + Math.max(...xs), groups: number[][] = [], done = new Set<number>();
  d.blocks.forEach((b, i) => {
    if (!isEmpty(b) || done.has(i)) return;
    const twin = d.blocks.findIndex((o, k) => k !== i && isEmpty(o) && o.y === b.y && o.h === b.h && o.w === b.w && Math.abs(o.x - (sum - b.x - b.w)) < 0.01), g = twin < 0 ? [i] : [i, twin];
    for (const k of g) done.add(k);
    groups.push(g);
  });
  return groups;
}
export function fill(d: ShipDesign, words: string): ShipDesign {
  const parts = words.split(' ') as SymbolId[], to = new Map(emptyGroups(d).flatMap((g, i) => g.map((k) => [k, parts[i] ?? 'empty'] as const)));
  return parseDesign({ ...d, blocks: d.blocks.map((b, i) => (to.has(i) ? { ...b, symbol: to.get(i)! } : b)) });
}
/** All finished versions of a ready-made plan. */
export const finished = (id: string): ShipDesign[] => { const d = READY_SHIPS.find((s) => s.id === id)!.design; return FILLS[id].map((w) => fill(d, w)); };
