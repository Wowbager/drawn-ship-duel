/** Words of the guide. Names, sizes and numbers of the parts come from the catalogue, so they can't go stale. */
import { DRAW, SYMBOL_NAMES } from '../../symbol-words.ts';
import { SYMBOLS, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, type PartId } from '../../../core/ship/parts.ts';

export { DRAW };
export const partsOf = (s: SymbolId): PartId[] => PART_IDS.filter((id) => partInfo(id).symbol === s && !partInfo(id).enemyOnly);
export const symbolName = (s: SymbolId) => SYMBOL_NAMES[s];
const WEAPONS: SymbolId[] = SYMBOLS.filter((s) => partsOf(s).some((id) => partInfo(id).weapon));
/** Weapons first: they are what people look up most. The empty field comes last. */
export const ORDER: SymbolId[] = [...WEAPONS, ...SYMBOLS.filter((s) => !WEAPONS.includes(s) && s !== 'empty'), 'empty'];
export const RULES = [
  'Use squared paper and a dark pen. The nose of the ship points up the page.',
  'Draw a box along the printed lines for every part, with one symbol in it. Boxes can’t overlap.',
  'Are the squares too small for the symbols? Then let 2 × 2 printed squares be one square of the ship, for the whole ship. The game sees it, and asks when it isn’t sure.',
  'Any size of box works, as long as it is large enough for its part. The size and shape decide what it is good at.',
  'A box without a symbol is empty space, just plain hull. In the shipyard you can add fields to it later.',
  'To make a weapon fire to the side, draw a small notch on that side of its box, or turn its arrow after the scan. Keep the space in front of it free, and give the ship an aiming unit.',
  'Draw one closed line around everything. That is the hull. Parts of their own, such as side pods, are fine.',
  'Then show the page to the game. One free square around the ship is enough, also at the edge of the paper. It reads your boxes and asks about the ones it isn’t sure of.',
];
