/** How much fits in each class: mixes that work well, and what the largest box of each kind may be. */
import { CHEAT_SHEETS } from '../../../core/ship/cheatsheets.ts';
import { CLASSES, FIELD_POINTS, FIELD_TYPES, type Fields, type ShipClass } from '../../../core/ship/classes.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { h } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { meansFor } from './means.ts';
import { perSquare } from './paper-kind.ts';

function table(c: ShipClass) {
  const totals = CHEAT_SHEETS[c.id].map((s) => FIELD_TYPES.reduce((n, t) => n + s.fields[t], 0)), few = Math.min(...totals), many = Math.max(...totals);
  const row = (name: string, counts: Fields, title?: string) => h('tr', { title }, h('th', { scope: 'row' }, name), FIELD_TYPES.map((t) => h('td', null, counts[t])));
  return h('div', null, h('p', null, h('b', null, c.name), `, ${c.points} points. About ${few} to ${many} squares of boxes.`),
    h('table', null,
      h('thead', null, h('tr', null, h('td', null), FIELD_TYPES.map((t) => h('th', { scope: 'col' }, FIELD_NAMES[t])))),
      h('tbody', null, CHEAT_SHEETS[c.id].map((s) => row(s.name, s.fields, s.about))),
      h('tfoot', null, row('Largest box', c.largest))));
}
export function rooms(flow: Flow): HTMLElement[] {
  const open = meansFor(flow)?.classes ?? CLASSES.map((c) => c.id), shown = CLASSES.filter((c) => open.includes(c.id));
  return [
    h('h3', null, 'How much fits'),
    h('p', null, `A square of a weapon or of armour is ${FIELD_POINTS.weapon} points, one of an engine or of energy is ${FIELD_POINTS.engine}. An empty field is free. The numbers below count squares of the ship.${perSquare(flow.app.store) === 2 ? ' On your paper each of them is 2 × 2 small ones.' : ''}`),
    ...shown.map(table), ...(shown.length < CLASSES.length ? [h('p', { class: 'soft' }, 'Win more of the campaign to build larger classes.')] : []),
  ];
}
