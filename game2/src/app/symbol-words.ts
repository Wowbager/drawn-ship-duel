/** What the symbols are called, and what a larger field does for each. The shipyard, the scan and the guide all use these. */
import type { SymbolId } from '../core/ship/design.ts';

export const SYMBOL_NAMES: Record<SymbolId, string> = {
  reactor: 'Reactor', tank: 'Tank', armouredTank: 'Armoured tank', armour: 'Armour', reactiveArmour: 'Reactive armour', energyShield: 'Energy shield', shieldGenerator: 'Shield generator',
  engine: 'Engine', reloader: 'Reloader', amplifier: 'More damage', rangeExtender: 'More range', aimingUnit: 'Aiming unit',
  cannon: 'Cannon', shotgun: 'Shotgun', laser: 'Laser', rocket: 'Rocket', missile: 'Homing missile', torpedo: 'Torpedo', area: 'Area weapon', empty: 'Empty space',
};
/** "a tank", "an engine", "more damage": what a box is, inside a sentence. */
export const aPart = (s: SymbolId) => { const name = SYMBOL_NAMES[s].toLowerCase(); return /^(more|armour$|reactive)/.test(name) ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`; };
const SQUARE = 'Any size, squares are best.';
/** What the size of its field does for a part, in a sentence or two. */
export const SIZE_WORDS: Record<SymbolId, string> = {
  reactor: SQUARE, tank: SQUARE, armouredTank: SQUARE, armour: SQUARE, reactiveArmour: SQUARE, energyShield: SQUARE, shieldGenerator: SQUARE,
  engine: 'Tall ones push, wide ones turn. Large squares do both.',
  reloader: 'Up to 2 by 2. One large one beats four small ones.', amplifier: 'Up to 2 by 2. One large one beats four small ones.',
  rangeExtender: 'From 2 by 2. Every square adds reach.', aimingUnit: 'Any size. Squares hold more weapons to the side.',
  cannon: 'Longer ones reach further and aim truer, wider ones fire faster.', shotgun: 'From 1 by 3. Wider fires more shots, longer groups them tighter and reaches further.',
  laser: 'One square is lightning, a tall field a laser cannon, a square one a strong beam. Wider beams are thicker.',
  rocket: 'From 1 by 2. Longer flies faster and further, wider explodes bigger. Enemy fire can set them off.', missile: 'From 1 by 2. Enemy fire can set them off. A wide field, from 2 by 1, fires a volley of small ones.',
  torpedo: 'From 1 by 2. Longer flies faster, wider explodes bigger. They are energy, so only rockets and missiles can stop them. From 2 by 3 they follow enemies.',
  area: 'Square, from 2 by 2, is a pulsar. Tall, from 1 by 3, is a web. Wide, from 3 by 2, is acid. Wider webs and acid spread further, longer ones are thrown further.',
  empty: 'Room for a part of your choice.',
};
/** How to draw each symbol with a pen. */
export const DRAW: Record<SymbolId, string> = {
  cannon: 'A box with an open top and a dot in it', laser: 'A line standing on a flat line', rocket: 'An arrow with two heads', missile: 'An arrow with one head', area: 'A ring with a dot in the middle',
  shotgun: 'A Y with a dot in its fork', torpedo: 'A ring on a stick', aimingUnit: 'Crosshairs: a ring with lines that reach out of it',
  reactor: 'A second box inside', tank: 'Two lines side by side', armouredTank: 'A diamond between two lines',
  engine: 'An arch, open at the back', armour: 'A diamond', reactiveArmour: 'A small box inside a diamond', energyShield: 'A diamond inside a box', shieldGenerator: 'Four small rings',
  reloader: 'An arrow going round', amplifier: 'A star of four lines', rangeExtender: 'A hook that ends in an arrow', empty: 'A box with nothing in it',
};
