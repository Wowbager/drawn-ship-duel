/** What the symbols are called, and what a larger field does for each. The shipyard, the scan and the guide all use these. */
import type { SymbolId } from '../core/ship/design.ts';

export const SYMBOL_NAMES: Record<SymbolId, string> = {
  reactor: 'Reactor', antimatter: 'Antimatter', tank: 'Tank', armouredTank: 'Armoured tank', armour: 'Armour', reactiveArmour: 'Reactive armour', energyShield: 'Energy shield', shieldGenerator: 'Shield generator',
  engine: 'Engine', reloader: 'Reloader', amplifier: 'More damage', rangeExtender: 'More range', aimingUnit: 'Aiming unit',
  cannon: 'Cannon', shotgun: 'Shotgun', laser: 'Laser', rocket: 'Rocket', missile: 'Homing missile', torpedo: 'Torpedo', area: 'Area weapon', empty: 'Empty space',
};
const SQUARE = 'Any size, squares are best.';
/** What the size of its field does for a part, in a sentence or two. */
export const SIZE_WORDS: Record<SymbolId, string> = {
  reactor: SQUARE, tank: SQUARE, armouredTank: SQUARE, armour: SQUARE, reactiveArmour: SQUARE, energyShield: SQUARE, shieldGenerator: SQUARE,
  antimatter: 'Always 3 by 3, in the shape of a plus.',
  engine: 'Tall ones push, wide ones turn. Large squares do both.',
  reloader: 'Up to 2 by 2. One large one beats four small ones.', amplifier: 'Up to 2 by 2. One large one beats four small ones.',
  rangeExtender: 'From 2 by 2. Every square adds reach.', aimingUnit: 'Any size. Squares hold more weapons to the side.',
  cannon: 'Longer ones reach further and aim truer, wider ones fire faster.', shotgun: 'From 2 by 3. Wider fires more shots, longer groups them tighter and reaches further.',
  laser: 'One square is lightning, a tall field a laser cannon, a square one a strong beam. Wider beams are thicker.',
  rocket: 'From 1 by 2. Longer flies faster and further, wider explodes bigger.', missile: 'From 1 by 2. A wide field, from 2 by 1, fires a volley of small ones.',
  torpedo: 'From 1 by 2. Longer flies faster, wider is harder to shoot down. 2 by 3 follows enemies, 2 by 4 is antimatter.',
  area: 'Square, from 2 by 2, is a pulsar. Tall, from 1 by 3, is a web. Wide, from 3 by 2, is acid. Wider webs and acid spread further, longer ones are thrown further.',
  empty: 'Room for a part of your choice.',
};
