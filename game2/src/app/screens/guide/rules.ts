/** The chapter on the campaign: fights, materials, classes, and how a ship gets built. */
import { MATERIAL_INFO, MATERIALS } from '../../../core/economy/materials.ts';
import { MIXED, REPEAT } from '../../../core/campaign/progress.ts';
import { CLASSES, FIELD_POINTS, FIELD_TYPES } from '../../../core/ship/classes.ts';
import { materialIcon } from '../../materials.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { h } from '../../ui.ts';
import { partsNeeding } from './needs.ts';

const step = (name: string, about: string) => h('li', null, h('b', null, name), h('p', null, about));

export function campaign(): HTMLElement[] {
  const fields = (worth: number) => FIELD_TYPES.filter((t) => FIELD_POINTS[t] === worth).map((t) => FIELD_NAMES[t].toLowerCase()).join(' and ');
  const values = [...new Set(Object.values(FIELD_POINTS))].sort((a, b) => b - a);
  return [
    h('p', { class: 'soft' }, 'These rules belong to the campaign. In a quick battle every ship and every part works, and nothing costs anything.'),
    h('ol', { class: 'steps-of' },
      step('Map', 'Pick a fight. It shows who waits there and what you get for winning.'),
      step('Get ready', `Choose who flies. Your fleet has places: a scout takes 1, a frigate 3, a cruiser 10. Winning fights brings more places. Different ships in one fleet bring up to ${Math.round(MIXED.each * MIXED.most * 100)}% more materials.`),
      step('Fight', `You fly one ship, the others fly themselves. Losing costs nothing, and the enemies you destroyed still bring scrap metal. A fight you have won can be flown again for ${Math.round(REPEAT * 100)}% of the reward.`),
      step('Hangar', 'All your ships are here, built or not. Take a plan, draw a new ship, build it, or take it apart.'),
      step('Shipyard', 'Here you change one ship. Drag across free hull to draw a field, press it, and say what stands on it. The list shows what every part would do at that size. Pull the edges of a field to change it. A weapon can be turned to the side when the ship has an aiming unit. Under Shape you move fields and pull the hull.')),
    h('h3', null, 'Plans and built ships'),
    h('p', null, 'A drawing or a ready-made ship is a plan, and plans are free. It flies once it is built, and every copy has to be built too. If you change a built ship, you pay or get back the difference. If you take it apart, you get everything back.'),
    h('h3', null, 'Classes'),
    h('p', null, `Every square of a part is a field. A field of ${values.map((v) => `${fields(v)} is worth ${v} ${v === 1 ? 'point' : 'points'}`).join(', one of ')}. Which weapon stands on a field doesn’t change the points. Empty fields are free.`),
    h('div', { class: 'wide', tabindex: 0, role: 'region', 'aria-label': 'Classes' }, h('table', null,
      h('thead', null, h('tr', null, ['Class', 'Points', 'Places', ...FIELD_TYPES.map((t) => FIELD_NAMES[t])].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', null, CLASSES.map((c) => h('tr', null, h('th', { scope: 'row' }, c.name), h('td', null, c.points), h('td', null, c.fleet), FIELD_TYPES.map((t) => h('td', null, c.largest[t]))))))),
    h('p', { class: 'soft' }, 'Points are the most a ship of the class can have. Places are what it takes in a fleet. The last four numbers are the largest single part, in fields.'),
    h('h3', null, 'Materials'),
    h('p', null, 'Building costs materials, and winning brings them. A part opens up once you have found everything it needs.'),
    h('ul', { class: 'stuff' }, MATERIALS.map((m) => h('li', null, materialIcon(m), h('div', null, h('b', null, MATERIAL_INFO[m].name), h('p', null, MATERIAL_INFO[m].about), m !== 'metal' && h('p', { class: 'soft' }, partsNeeding(m).join(', ')))))),
  ];
}
