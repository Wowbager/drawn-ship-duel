import type { Block, ShipDesign } from '../sim/design.ts';

export type EnemyId = 'dot' | 'compass' | 'protractor' | 'pencil' | 'setSquare' | 'longRuler';
/** The Compass Order draws in violet, the Ruler Guard in red. */
const VIOLET = 0x7a2b8f, RED = 0xb3202c;

type Part = [type: Block['type'], x: number, y: number, w: number, h: number, more?: Partial<Block>];
/** Every enemy is symmetrical, so only its left half is written down. `width` is in paper squares. */
function ship(id: EnemyId, name: string, role: string, ink: number, width: number, left: number[][], parts: Part[]): ShipDesign {
  const blocks = parts.flatMap(([type, x, y, w, h, more]): Block[] => {
    const b: Block = { type, x, y, w, h, ...more }, across = width - x - w;
    return across === x ? [b] : [b, { ...b, x: across, ...(b.angle && { angle: -b.angle }) }];
  });
  const right = left.filter(([x]) => x !== width / 2).map(([x, y]) => [width - x, y]).reverse();
  return { id, name, role, ink, hull: [[...left, ...right]], blocks };
}

export const ENEMIES: Record<EnemyId, ShipDesign> = {
  dot: ship('dot', 'Dot', 'Small pulsar ship', VIOLET, 8, [[4, 0], [1, 2], [0, 4], [0, 8], [1.5, 10]], [
    ['pulsar', 3, 1, 2, 2], ['reactor', 2, 3, 2, 2], ['armour', 0, 5, 2, 2], ['tank', 2, 5, 2, 2], ['turnEngine', 0, 7, 2, 1], ['speedEngine', 3, 7, 2, 2],
  ]),
  compass: ship('compass', 'Compass', 'Acid ahead, pulsars at the sides', VIOLET, 11, [[5.5, 0], [2.5, 1], [0, 4], [0, 9], [2.5, 12]], [
    ['acid', 4, 1, 3, 2], ['reactor', 4, 3, 3, 3], ['pulsar', 1, 4, 2, 2, { mark: 2 }], ['armour', 3, 4, 1, 2], ['armouredTank', 1, 6, 2, 2], ['reactor', 4, 6, 3, 3], ['turnEngine', 1, 8, 2, 1], ['speedEngine', 3, 9, 2, 2],
  ]),
  protractor: ship('protractor', 'Protractor', 'Shielded, with a plasma web', VIOLET, 13, [[4, 0], [1, 2], [0, 5], [0, 11], [2, 14], [5, 14]], [
    ['plasmaWeb', 6, 0, 1, 4], ['energyShield', 4, 1, 2, 2], ['energyShield', 2, 3, 2, 2], ['reactor', 5, 4, 3, 3], ['pulsar', 3, 5, 2, 2, { mark: 2 }], ['tank', 1, 5, 2, 2],
    ['reactor', 5, 7, 3, 3], ['armouredTank', 1, 7, 2, 2], ['tank', 3, 7, 2, 2], ['shieldGenerator', 3, 9, 2, 2], ['turnEngine', 1, 9, 2, 1], ['titanEngine', 5, 10, 3, 3], ['speedEngine', 2, 11, 2, 2],
  ]),
  pencil: ship('pencil', 'Pencil', 'Thin and quick, guided rockets', RED, 4, [[2, 0], [0, 3], [0, 14]], [
    ['missile', 1, 2, 1, 2], ['reactor', 1, 4, 2, 2], ['tank', 0, 4, 1, 2], ['reactor', 0, 6, 2, 2], ['tank', 0, 8, 2, 2], ['turnEngine', 0, 10, 2, 1], ['speedEngine', 0, 11, 2, 2],
  ]),
  setSquare: ship('setSquare', 'Set square', 'Laser cannon in the nose', RED, 9, [[4.5, 0], [0, 11], [0, 15]], [
    ['laser', 4, 2, 1, 3], ['pulse', 3, 4, 1, 2], ['reactor', 3, 6, 3, 3], ['lightning', 2, 8, 1, 1], ['reactor', 3, 9, 3, 3], ['armouredTank', 1, 9, 2, 2], ['turnEngine', 0, 11, 2, 1], ['titanEngine', 3, 12, 3, 3], ['speedEngine', 0, 12, 2, 2],
  ]),
  longRuler: ship('longRuler', 'Long ruler', 'Long guns ahead, shotguns at the sides', RED, 8, [[1, 0], [0, 1], [0, 20]], [
    ['laser', 1, 1, 1, 3], ['neutron', 2, 1, 1, 4], ['rangeExtender', 3, 1, 2, 3], ['tank', 3, 4, 2, 2], ['reactor', 0, 6, 3, 3], ['tank', 3, 6, 2, 2], ['armouredTank', 0, 9, 2, 2], ['tank', 2, 9, 2, 2],
    ['shotgun', 0, 11, 2, 3, { angle: -90 }], ['reactor', 2, 11, 2, 2], ['tank', 2, 13, 2, 2], ['titanEngine', 0, 15, 3, 3], ['tank', 3, 15, 2, 2], ['turnEngine', 0, 18, 2, 1], ['speedEngine', 2, 18, 2, 2],
  ]),
};
