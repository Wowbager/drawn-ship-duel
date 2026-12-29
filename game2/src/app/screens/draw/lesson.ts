/** The rules of drawing in short, and what is left to do where photos can't be read. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import type { SymbolId } from '../../../core/ship/design.ts';
import { shipSvg } from '../../../paper/index.ts';
import { button } from '../../pieces.ts';
import { h } from '../../ui.ts';
import type { App } from '../../types.ts';
import type { Flow } from './flow.ts';
import { rooms } from './rooms.ts';
import { printSheet } from './sheet.ts';
import { keyFor } from './steps.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';

const rule = (picture: Node, title: string, text: string) => h('li', null, picture, h('div', null, h('b', null, title), h('p', null, text)));
const example = () => h('div', { class: 'squares example', html: shipSvg((READY_SHIPS.find((s) => s.id === 'wasp') ?? READY_SHIPS[0]).design, { label: 'A ship as a drawing: a hull filled with boxes, one symbol in each' }) });

export function rulesView(flow: Flow): Pick<View, 'picture' | 'title' | 'words'> {
  const box = (s: SymbolId, size: [number, number], side?: 'right') => tile(s, size, side);
  return {
    title: 'A drawn ship', picture: example(),
    words: [
      h('h3', { class: 'ask', 'data-start': true }, 'The rules'),
      h('ol', { class: 'rules' },
        rule(box('cannon', [1, 2]), 'The nose points up', 'Weapons fire up the page.'),
        rule(box('tank', [2, 2]), 'One symbol in each box', 'Follow the printed lines. Bigger boxes make stronger parts.'),
        rule(box('reactor', [2, 2]), 'Normal squared paper', 'Its squares are small, so 2 × 2 of them make one square of the ship. Do it for the whole ship, and count in twos between boxes too.'),
        rule(box('cannon', [2, 3], 'right'), 'Side guns', 'A small notch makes a weapon fire to that side. The ship needs an aiming unit for it.'),
        rule(box('empty', [2, 2]), 'Empty space', 'A box without a symbol is plain hull. You can add fields later in the shipyard.')),
      ...rooms(flow),
    ],
  };
}

const learn = (flow: Flow) => h('div', { class: 'ways' }, button('How to draw a ship', () => flow.help()), button('What you can draw', () => flow.help('parts')), button('Print squared paper', () => void printSheet(keyFor(flow))));
/** The scanner page when the computer has gone. Drawing works without it. */
export const noComputerView = (flow: Flow): View => ({
  step: 'Photo', title: 'A drawn ship', picture: example(),
  words: [h('h3', { class: 'ask', 'data-start': true }, 'Your computer doesn’t answer.'), h('p', { class: 'note warning' }, 'Check that the game is still running there, and that both are on the same Wi-Fi.'), h('p', null, 'You can draw in the meantime.'), learn(flow)],
  acts: [button('Try again', () => location.reload(), 'main')],
});
/** Without the scanner a drawing can't become a ship, but it can still be made. */
export const noScannerView = (flow: Flow, go: App['go']): View => ({
  step: 'Photo', title: 'A drawn ship', picture: example(),
  words: [
    h('h3', { class: 'ask', 'data-start': true }, 'Photos can’t be read here.'), h('p', { class: 'note warning' }, 'The part of the game that reads drawings is not running, so a photo can’t become a ship now. Everything else works.'),
    h('p', null, 'You can draw anyway, and show it to the game later. Or start from a ready-made ship and change its parts and its hull.'), learn(flow),
  ],
  acts: [button('Ready-made ships', () => go({ screen: flow.place === 'quick' ? 'hangar' : 'shipyard' }), 'main')],
});
