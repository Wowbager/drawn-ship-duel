/** Words of the guide. Names, sizes and numbers of the parts come from the catalogue, so they can't go stale. */
import { SYMBOLS, type SymbolId } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, type PartId } from '../../../core/ship/parts.ts';

/** How to draw each symbol with a pen. */
export const DRAW: Record<SymbolId, string> = {
  cannon: 'A box with an open top and a dot in it', laser: 'A line standing on a flat line', rocket: 'An arrow with two heads', missile: 'An arrow with one head', area: 'A ring with a dot in the middle',
  reactor: 'A second box inside', antimatter: 'Five rings in a plus, joined by lines', tank: 'Two lines side by side', armouredTank: 'A diamond between two lines',
  engine: 'An arch, open at the back', armour: 'A diamond', reactiveArmour: 'A small box inside a diamond', energyShield: 'A diamond inside a box', shieldGenerator: 'Four small rings',
  reloader: 'An arrow going round', amplifier: 'A star of four lines', rangeExtender: 'A hook that ends in an arrow',
};
export const NAMES: Partial<Record<SymbolId, string>> = { cannon: 'Cannon', laser: 'Laser', rocket: 'Rocket', missile: 'Homing missile', area: 'Area weapon', engine: 'Engine' };
export const partsOf = (s: SymbolId): PartId[] => PART_IDS.filter((id) => partInfo(id).symbol === s && !partInfo(id).enemyOnly);
export const symbolName = (s: SymbolId) => NAMES[s] ?? partInfo(partsOf(s)[0]).name;
/** Weapons first: they are what people look up most. */
export const ORDER: SymbolId[] = [...SYMBOLS.slice(12), ...SYMBOLS.slice(0, 12)];
/** The box each symbol is shown in. */
export const boxOf = (s: SymbolId): [number, number] => (s === 'antimatter' ? [3, 3] : s === 'rangeExtender' ? [2, 3] : [1, 1]);
export const RULES = [
  'Use squared paper and a dark pen. The nose of the ship points up the page.',
  'Draw a box along the grid lines for every part, with one symbol in it. Boxes can’t overlap.',
  'The size of the box decides how strong a part is, and which version of a weapon you get.',
  'To make a weapon fire to the side, draw a small notch on that side of its box. Keep the space in front of it free.',
  'Draw a thick closed line around everything. That is the hull. Parts of their own, such as side pods, are fine.',
];
