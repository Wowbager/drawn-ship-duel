/** Which class a ship falls into, and because of what. It only informs: nothing here ever stops an edit. */
import { classFit, classOf, FIELD_POINTS, fieldType, type ShipClass } from '../../../core/ship/classes.ts';
import { isEmpty, type Block, type ShipDesign } from '../../../core/ship/design.ts';
import { fieldsOf } from '../../../core/ship/parts.ts';
import { plural } from '../../ui.ts';

const pointsOfBlock = (b: Block) => (isEmpty(b) ? 0 : fieldsOf(b) * FIELD_POINTS[fieldType(b)]);
/** The parts that keep the ship out of a class: the ones that are too large, or else the last ones added. */
export function culprits(d: ShipDesign, c: ShipClass): Block[] {
  const { over, tooLarge } = classFit(d, c), last: Block[] = [];
  // New parts may stand anywhere in the list, but fields added late are at its end.
  for (let i = d.blocks.length - 1, left = over; i >= 0 && left > 0; i--) { const p = pointsOfBlock(d.blocks[i]); if (p) { last.unshift(d.blocks[i]); left -= p; } }
  return tooLarge.length ? tooLarge : last;
}
export const placesText = (c: ShipClass) => `Takes ${plural(c.fleet, 'place')} in a fleet`;
/** Said when an edit moves the ship into another class. */
export function classNews(was: ShipDesign, is: ShipDesign): string | null {
  const a = classOf(was), b = classOf(is);
  if (a === b) return null;
  return b ? `It is a ${b.name.toLowerCase()} now. It takes ${plural(b.fleet, 'place')} in a fleet.` : 'It is too big for every class now.';
}
