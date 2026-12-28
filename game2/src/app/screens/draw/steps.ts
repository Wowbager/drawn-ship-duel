/** The first ship, one box at a time. Where the boxes go is up to the player; three very different ships show that. Whoever would rather copy one can. */
import { COPY_SHIP, FIRST_SHIPS } from '../../../core/content/first-ships.ts';
import type { Block, SymbolId } from '../../../core/ship/design.ts';
import { lessonHead } from '../../frame.ts';
import { button } from '../../pieces.ts';
import { h, type Child } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { drawables, meansFor } from './means.ts';
import { onSquares, oneBox } from './picture.ts';
import { printSheet, saveSheet, type Key } from './sheet.ts';
import type { View } from './types.ts';

/** Remembered once the player has been through the lesson, or said that they don't need it. */
export const LEARNED = 'learned.draw';
/** Drawing takes a while and phones forget pages, so the step is kept until the lesson is over. */
const WHERE = 'draw:step';
type Where = { at: number; copy: boolean };

type Step = { ask: string; /** One short line. */ say: string; /** The same for the ship to copy: only where it goes. */ copy: string; symbol?: SymbolId; h?: number };
/** What comes before the first box is paper; after the last one comes the line around them. */
export const STEPS: readonly Step[] = [
  { ask: 'Take squared paper and a dark pen.', say: 'You will draw boxes, then a line around them. It may look any way you like.', copy: 'This is the ship you will draw.' },
  { ask: 'Draw a cannon.', say: 'One box, 1 wide and 2 high. Anywhere on the page.', copy: 'One box, 1 wide and 2 high. At the top.', symbol: 'cannon', h: 2 },
  { ask: 'Add 2 reactors.', say: 'They make energy. Put them where you like.', copy: 'Below it, left and right.', symbol: 'reactor', h: 2 },
  { ask: 'Add a tank.', say: 'It stores energy, so you can fire for longer.', copy: 'Between the reactors.', symbol: 'tank', h: 2 },
  { ask: 'Add 2 engines.', say: 'The open end is the back.', copy: 'Below the reactors.', symbol: 'engine', h: 2 },
  { ask: 'Add armour, if you like.', say: 'Small boxes of one square. They take hits.', copy: 'Between the engines, one above the other.', symbol: 'armour', h: 1 },
  { ask: 'Draw one line around it all.', say: 'That is the hull. Any shape will do, as long as the line is closed.', copy: 'That is the hull. It doesn’t have to be neat.' },
];

/** What the edge of the squared paper shows: what can be drawn now. */
export const keyFor = (flow: Flow): Key => ({ symbols: drawables(meansFor(flow)).now.flatMap(([, l]) => l.map((d) => d.symbol)) });
export const paper = (flow: Flow, key = keyFor(flow)): Child => [button('Print squared paper', () => printSheet(key)), button('Save it for a drawing app', () => void saveSheet(key).catch(() => flow.app.toast('This browser could not save the picture.')))];
export const toPhone = (flow: Flow, tab: 'steps' | 'lists', words: string): Child => !!flow.server && !flow.phone && !flow.scanner && button(words, () => flow.phoneCode(tab));

/** What comes after the help. */
export const onward = (flow: Flow) => (flow.server ? 'Go to the photo' : 'Close');
export function lessonDone(flow: Flow) {
  const { store } = flow.app;
  store.remember(LEARNED, true); store.remember(WHERE, null);
  flow.start();
}

/** How a box looks at a step: the ones to draw now stand out, the ones before stay, the ones after are not there yet. */
export function lookAt(at: number, b: Pick<Block, 'symbol'>): 'hot' | 'plain' | 'none' {
  const of = STEPS.findIndex((s) => s.symbol === b.symbol);
  return at === 0 || of < at ? 'plain' : of === at ? 'hot' : 'none';
}
function picture(at: number, copy: boolean): HTMLElement {
  const s = STEPS[at], hull = at === 0 ? 'plain' : at === STEPS.length - 1 ? 'hot' : 'none', ship = (d: typeof COPY_SHIP, name: string) => onSquares(d, { label: `${name}: ${at === 0 ? 'the finished drawing' : s.symbol ? 'the boxes so far' : 'the line around it'}`, box: (b) => lookAt(at, b), hull });
  if (copy) return h('div', { class: 'show squares' }, ship(COPY_SHIP, 'The ship to copy'));
  return h('div', { class: 'show squares' }, s.symbol && h('div', { class: 'one' }, oneBox({ symbol: s.symbol, w: 1, h: s.h! }, `The box to draw, 1 wide and ${s.h} high`)), h('div', { class: 'three' }, FIRST_SHIPS.map((d) => ship(d, `${d.name} ship`))));
}

export function stepsView(flow: Flow): Pick<View, 'picture' | 'title' | 'words' | 'acts'> {
  const { store } = flow.app, kept = store.recall<Where | null>(WHERE), at = Math.min(STEPS.length - 1, Math.max(0, kept?.at ?? 0)), copy = kept?.copy === true, s = STEPS[at], last = at === STEPS.length - 1;
  const go = (w: Partial<Where>) => { store.remember(WHERE, { at, copy, ...w } satisfies Where); flow.help('steps'); };
  if (last) store.remember(LEARNED, true);
  return {
    title: copy ? 'A ship to copy' : at === 0 ? 'Three ways to draw it' : s.symbol ? 'The box, and three ways to place it' : 'Three ways to do it', picture: picture(at, copy),
    words: [
      lessonHead({ at, of: STEPS.length, skip: last || flow.aside ? null : () => lessonDone(flow) }),
      h('h3', { class: 'ask', 'data-start': true }, s.ask), h('p', null, copy ? s.copy : s.say),
      h('div', { class: 'ways' }, button(copy ? 'I’ll place them myself' : 'Show me one to copy', () => go({ copy: !copy })), at === 0 && [paper(flow), toPhone(flow, 'steps', 'Show the steps on my phone')]),
    ],
    acts: [...(at > 0 ? [button('Back', () => go({ at: at - 1 }))] : []), last ? button(flow.aside ? 'Done' : onward(flow), () => (flow.aside ? flow.aside.go() : lessonDone(flow)), 'main') : button('Next', () => go({ at: at + 1 }), 'main')],
  };
}
