/** Words of the guide. Names, sizes and numbers of the parts come from the catalogue, so they can't go stale. */
import { SYMBOL_NAMES } from '../../symbol-words.ts';
import { SYMBOLS, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, type PartId } from '../../../core/ship/parts.ts';

/** How to draw each symbol with a pen. */
export const DRAW: Record<SymbolId, string> = {
  cannon: 'A box with an open top and a dot in it', laser: 'A line standing on a flat line', rocket: 'An arrow with two heads', missile: 'An arrow with one head', area: 'A ring with a dot in the middle',
  shotgun: 'A Y with a dot in its fork', torpedo: 'A ring on a stick', aimingUnit: 'Crosshairs: a ring with lines that reach out of it',
  reactor: 'A second box inside', antimatter: 'Five rings in a plus, joined by lines', tank: 'Two lines side by side', armouredTank: 'A diamond between two lines',
  engine: 'An arch, open at the back', armour: 'A diamond', reactiveArmour: 'A small box inside a diamond', energyShield: 'A diamond inside a box', shieldGenerator: 'Four small rings',
  reloader: 'An arrow going round', amplifier: 'A star of four lines', rangeExtender: 'A hook that ends in an arrow', empty: 'A box with nothing in it',
};
export const partsOf = (s: SymbolId): PartId[] => PART_IDS.filter((id) => partInfo(id).symbol === s && !partInfo(id).enemyOnly);
export const symbolName = (s: SymbolId) => SYMBOL_NAMES[s];
const WEAPONS: SymbolId[] = SYMBOLS.filter((s) => partsOf(s).some((id) => partInfo(id).weapon));
/** Weapons first: they are what people look up most. The empty field comes last. */
export const ORDER: SymbolId[] = [...WEAPONS, ...SYMBOLS.filter((s) => !WEAPONS.includes(s) && s !== 'empty'), 'empty'];
export const RULES = [
  'Use squared paper and a dark pen. The nose of the ship points up the page.',
  'Draw a box along the printed lines for every part, with one symbol in it. Boxes can’t overlap.',
  'Any size of box works, as long as it is large enough for its part. The size and shape decide what it is good at.',
  'A box without a symbol is empty space, just plain hull. In the shipyard you can add fields to it later.',
  'To make a weapon fire to the side, draw a small notch on that side of its box, or turn its arrow after the scan. Keep the space in front of it free, and give the ship an aiming unit.',
  'Draw one closed line around everything. That is the hull. Parts of their own, such as side pods, are fine.',
  'Then show the page to the game. It reads your boxes and asks about the ones it isn’t sure of.',
];
