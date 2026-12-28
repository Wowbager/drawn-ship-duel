/** The ships in the lesson for a first drawing: the same boxes in very different places, so that nobody takes one of them for the right answer. */
import { parseDesign, type Block, type Point, type ShipDesign, type SymbolId } from '../ship/design.ts';

type At = [x: number, y: number];
const ship = (name: string, at: { cannon: At; reactor: [At, At]; tank: At; engine: [At, At]; armour: [At, At] }, hull: Point[]): ShipDesign => {
  const box = (symbol: SymbolId, h: number) => ([x, y]: At): Block => ({ symbol, x, y, w: 1, h });
  return parseDesign({ version: 2, name, hull: [hull], blocks: [box('cannon', 2)(at.cannon), ...at.reactor.map(box('reactor', 2)), box('tank', 2)(at.tank), ...at.engine.map(box('engine', 2)), ...at.armour.map(box('armour', 1))] });
};
/** The one to copy, for players who would rather not think of a shape. Without gaps between its boxes, because the scanner may take a gap for a box and ask about it. */
export const COPY_SHIP = ship('First ship', { cannon: [1, 0], reactor: [[0, 2], [2, 2]], tank: [1, 2], engine: [[0, 4], [2, 4]], armour: [[1, 4], [1, 5]] },
  [[1.5, -0.5], [2.2, 0], [2.4, 1.5], [3.3, 1.8], [3.4, 6.2], [-0.4, 6.2], [-0.3, 1.8], [0.6, 1.5], [0.8, 0]]);
/** One wide, one long, one lopsided. Nothing starts halfway down the side of the cannon: the scanner would take its edge for the notch of a side gun. */
export const FIRST_SHIPS: readonly ShipDesign[] = [
  ship('Wide', { cannon: [3, 0], reactor: [[2, 2], [4, 2]], tank: [3, 2], engine: [[0, 2], [6, 2]], armour: [[1, 2], [5, 2]] },
    [[3.5, -0.5], [4.2, 0.1], [4.4, 1.6], [7.2, 1.8], [7.2, 4.2], [5.9, 4.2], [5.7, 3.3], [5.2, 4.2], [1.8, 4.2], [1.3, 3.3], [1.1, 4.2], [-0.2, 4.2], [-0.2, 1.8], [2.6, 1.6], [2.8, 0.1]]),
  ship('Long', { cannon: [1, 0], reactor: [[1, 4], [1, 6]], tank: [1, 2], engine: [[0, 6], [2, 6]], armour: [[0, 2], [2, 2]] },
    [[1.5, -0.5], [2.2, 0.2], [2.2, 1.7], [3.2, 1.9], [3.1, 3.2], [2.2, 3.8], [2.2, 5.6], [3.2, 5.9], [3.2, 8.2], [-0.2, 8.2], [-0.2, 5.9], [0.8, 5.6], [0.8, 3.8], [-0.1, 3.2], [-0.2, 1.9], [0.8, 1.7], [0.8, 0.2]]),
  ship('Lopsided', { cannon: [0, 0], reactor: [[1, 2], [2, 2]], tank: [0, 2], engine: [[1, 4], [2, 4]], armour: [[3, 2], [3, 3]] },
    [[0.5, -0.4], [1.1, 0.2], [1.2, 1.7], [4.1, 1.8], [4.6, 2.8], [4.2, 4.2], [3.2, 4.4], [3.1, 6.2], [0.9, 6.2], [0.8, 4.3], [-0.2, 4.2], [-0.2, 0.3]]),
];
