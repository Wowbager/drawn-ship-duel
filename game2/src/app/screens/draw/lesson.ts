/** How to draw a ship: the rules that matter, every symbol, paper to print, and how much fits in each class. Also what is left to do where photos can't be read. */
import { READY_SHIPS } from '../../../core/content/index.ts';
import { SYMBOLS } from '../../../core/ship/design.ts';
import { shipSvg } from '../../../paper/index.ts';
import { button } from '../../pieces.ts';
import { h } from '../../ui.ts';
import type { App } from '../../types.ts';
import type { Flow } from './flow.ts';
import { rooms } from './rooms.ts';
import { printSheet, saveSheet } from './sheet.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';

const OUTLINE = '<svg viewBox="0 0 40 40"><path style="stroke:var(--line)" d="M4 0v40M14 0v40M24 0v40M34 0v40M0 4h40M0 14h40M0 24h40M0 34h40"/><path stroke-width="2.6" d="M20 3 34 24v11L24 32H16L6 35V24Z"/></svg>';
const rule = (picture: Node, title: string, text: string) => h('li', null, picture, h('div', null, h('b', null, title), h('p', null, text)));

const lesson = (flow: Flow) => [
  h('ol', { class: 'rules' },
    rule(h('span', { class: 'tile', 'aria-hidden': true, html: OUTLINE }), 'Hull', 'Draw one closed line around the ship on squared paper. The nose points up.'),
    rule(tile('reactor', [2, 2]), 'Boxes', 'Fill it with boxes along the printed lines. Bigger boxes do more.'),
    rule(tile('engine'), 'Symbols', 'One symbol in each box says what it is.'),
    rule(tile('cannon', [2, 3], 'right'), 'Side guns', 'A small notch makes a weapon fire to that side. The ship needs an aiming unit for it. You can also turn weapons after the scan.'),
    rule(tile('empty', [2, 2]), 'Empty space', 'A box without a symbol is plain hull. You can add fields later in the shipyard.')),
  h('div', { class: 'ways' }, button('Print squared paper', () => printSheet()), button('Save it for a drawing app', () => void saveSheet().catch(() => flow.app.toast('This browser could not save the picture.')))),
  h('h3', null, 'All symbols'),
  h('ul', { class: 'symbols' }, SYMBOLS.filter((s) => s !== 'empty').map((s) => h('li', null, tile(s), SYMBOL_NAMES[s]))),
  ...rooms(flow),
];
function example() {
  const ship = READY_SHIPS.find((s) => s.id === 'wasp') ?? READY_SHIPS[0];
  return h('div', { class: 'squares example', html: shipSvg(ship.design, { label: 'A ship as a drawing: a hull filled with boxes, one symbol in each' }) });
}

export const lessonView = (flow: Flow): View => ({
  step: 'Photo', aside: true, title: 'A drawn ship', picture: example(), words: [h('h3', { class: 'ask', 'data-start': true }, 'How to draw a ship'), ...lesson(flow)],
  acts: [button('I have a drawing', () => flow.start(), 'main')],
});
/** The scanner page when the computer has gone. Drawing works without it. */
export const noComputerView = (flow: Flow): View => ({
  step: 'Photo', aside: true, title: 'A drawn ship', picture: example(),
  words: [h('h3', { class: 'ask', 'data-start': true }, 'Your computer doesn’t answer.'), h('p', { class: 'note warning' }, 'Check that the game is still running there, and that both are on the same Wi-Fi. You can draw in the meantime.'), ...lesson(flow)],
  acts: [button('Try again', () => location.reload(), 'main')],
});
/** Without the scanner a drawing can't become a ship, but it can still be made. */
export const noScannerView = (flow: Flow, go: App['go']): View => ({
  step: 'Photo', title: 'A drawn ship', picture: example(),
  words: [
    h('h3', { class: 'ask', 'data-start': true }, 'Photos can’t be read here.'), h('p', { class: 'note warning' }, 'The part of the game that reads drawings is not running, so a photo can’t become a ship now. Everything else works.'),
    h('p', null, 'You can print squared paper and draw anyway, and show it to the game later. Or start from a ready-made ship and change its parts and its hull.'), ...lesson(flow),
  ],
  acts: [button('Ready-made ships', () => go({ screen: flow.place === 'quick' ? 'hangar' : 'shipyard' }), 'main')],
});
