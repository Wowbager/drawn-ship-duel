/** The chapter on drawing: the rules, every symbol, and field counts that make good ships. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import { CHEAT_SHEETS } from '../../../core/ship/cheatsheets.ts';
import { CLASSES, FIELD_TYPES } from '../../../core/ship/classes.ts';
import { shipSvg } from '../../../paper/index.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { button } from '../../pieces.ts';
import { plated } from '../../ships/ship-card.ts';
import { h } from '../../ui.ts';
import { tile } from '../draw/tile.ts';
import { DRAW, ORDER, RULES, symbolName } from './content.ts';

export function drawing(): HTMLElement[] {
  const example = (READY_SHIPS.find((s) => s.id === 'mantis') ?? READY_SHIPS[0]).design;
  const counts = CLASSES.map((c) => h('table', null,
    h('caption', null, h('b', null, c.name), `, ${c.points} points`),
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Ship'), FIELD_TYPES.map((t) => h('th', { scope: 'col' }, FIELD_NAMES[t])))),
    h('tbody', null, CHEAT_SHEETS[c.id].map((s) => h('tr', { title: s.about }, h('th', { scope: 'row' }, s.name), FIELD_TYPES.map((t) => h('td', null, s.fields[t])))))));
  return [
    h('div', { class: 'example' }, h('div', { class: 'lines-of', html: shipSvg(example, { label: 'A ship as a drawing: a hull filled with boxes, one symbol in each' }) }), plated(example)),
    h('ol', { class: 'dots numbered' }, RULES.map((r) => h('li', null, r))),
    h('div', { class: 'print' }, button('Print symbols and parts', () => print())),
    h('h3', null, 'The symbols'),
    h('ul', { class: 'symbols' }, ORDER.map((s) => h('li', null, tile(s), h('div', null, h('b', null, symbolName(s)), h('p', null, DRAW[s]))))),
    h('p', { class: 'note' }, 'Do you have ships from before, with the letters C, L, S and M? They can still be read.'),
    h('h3', null, 'Good field counts'),
    h('p', null, 'How many fields of each type make a good ship of a class. Which parts you put there is up to you.'),
    h('div', { class: 'counts' }, counts),
  ];
}
