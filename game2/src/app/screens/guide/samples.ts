/** Ships that show what a chapter is about, made from the ready ones so that they always look like the game. */
import { ENEMIES, READY_SHIPS } from '../../../core/content/index.ts';
import { cellsOf, isEmpty, type Block, type ShipDesign } from '../../../core/ship/design.ts';
import { MODIFIERS, type ModId, type Source } from '../../../core/ship/modifiers.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';

const ready = (id: string): ShipDesign => (READY_SHIPS.find((s) => s.id === id) ?? READY_SHIPS[0]).design;
export const TYPES = [
  ['gunship', 'mantis', 'Gunship', 'Brass brown. More weapons than usual.'],
  ['tank', 'badger', 'Heavy', 'Green. More armour and shields than usual.'],
  ['fast', 'firefly', 'Fast ship', 'Pale metal. More engines than usual.'],
  ['all-round', 'stingray', 'All-round ship', 'Grey steel. Some of everything.'],
] as const;
export const sample = ready;

/** A ship with mixed-up fields and unused hull: its fields are dealt out one by one, and its hull is wider than it has to be. */
export function awkward(): ShipDesign {
  const d = ready('stingray'), xs = d.hull.flat().map((p) => p[0]), middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const weapons = d.blocks.filter((b) => partInfo(partOf(b)).weapon), cells = d.blocks.filter((b) => !weapons.includes(b)).flatMap((b) => cellsOf(b).map((c) => ({ c, symbol: b.symbol })));
  // Both sides alike: every row is dealt from the middle outwards.
  const kinds: Block['symbol'][] = ['reactor', 'armour', 'tank', 'engine'], blocks = cells.map(({ c: [x, y] }): Block => ({ symbol: kinds[(Math.floor(Math.abs(x + 0.5 - middle)) + y) % kinds.length], x, y, w: 1, h: 1 }));
  return { ...d, name: 'Sample', blocks: [...weapons.filter((b) => !isEmpty(b)), ...blocks], hull: d.hull.map((o) => o.map(([x, y]) => [middle + (x - middle) * 1.45, y * 1.12 - 0.6])) };
}

const pair = (symbol: Block['symbol'], x: number, y: number, w: number, h: number): Block[] => [{ symbol, x, y, w, h }, { symbol, x: -x - w, y, w, h }];
const even = (right: [number, number][]): ShipDesign['hull'] => [[...right, ...right.map(([x, y]): [number, number] => [-x, y]).reverse()]];
/** For each modifier, the enemy that shows it best. */
export const showing = (id: ModId): ShipDesign => Object.values(ENEMIES).find((e) => e.mods?.id === id)?.design ?? earning(MODIFIERS[id].source);
/** For each way to earn a modifier, a ship that has all its levels. */
export const earning = (source: Source): ShipDesign => source === 'apart' ? {
  version: 2, name: 'Sample', hull: even([[0.5, -1], [3, 0], [3.6, 4], [7, 5], [7, 8], [4, 10], [3, 11], [0.5, 10.6]]),
  blocks: [...pair('cannon', 2, 0, 1, 2), ...pair('laser', 6, 5, 1, 3), ...pair('engine', 2, 9, 1, 2), ...pair('reactor', 0, 1, 2, 2), ...pair('armour', 1, 3, 2, 2), ...pair('tank', 0, 5, 2, 2), ...pair('reactor', 2, 5, 2, 2), ...pair('armour', 0, 7, 2, 2)],
} : source === 'arms' ? ENEMIES.fountainPen.design : awkward();
