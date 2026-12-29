/** The first ship, one box at a time. Where the boxes go is up to the player; three very different ships show that. Whoever would rather copy one can. */
import { COPY_SHIP, FIRST_SHIPS } from '../../../core/content/first-ships.ts';
import type { Piece } from '../../../core/economy/ideas.ts';
import { pointsOfBox, shipClass } from '../../../core/ship/classes.ts';
import type { Block, SymbolId } from '../../../core/ship/design.ts';
import { lessonHead } from '../../frame.ts';
import { button } from '../../pieces.ts';
import { h, type Child } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { drawables, meansFor } from './means.ts';
import { keepPaper, paperOf, per, wideHigh, type Paper } from './paper-kind.ts';
import { onSquares, sizedBox } from './picture.ts';
import { printSheet, saveSheet } from './sheet.ts';
import { sheetKey, type Key } from './sheet-key.ts';
import type { View } from './types.ts';

/** Remembered once the player has been through the lesson, or said that they don't need it. */
export const LEARNED = 'learned.draw';
/** Drawing takes a while and phones forget pages, so the step is kept until the lesson is over. */
const WHERE = 'draw:step';
type Where = { at: number; copy: boolean };

type Step = { ask: string; /** One short line. */ say: string; /** The same for the ship to copy: only where it goes. */ copy: string; symbol?: SymbolId; /** How many squares of the ship high; all of them are one wide. */ h?: number; /** How many to draw. */ n?: number };
/** What comes before the first box is paper; after the last one comes the line around them. */
export const STEPS: readonly Step[] = [
  { ask: 'Which paper do you have?', say: 'You need a dark pen as well. A ship is a few boxes with a line around them.', copy: 'This is the ship you will draw. You need a dark pen as well.' },
  { ask: 'Draw a cannon.', say: 'Put it anywhere on the page.', copy: 'At the top.', symbol: 'cannon', h: 2, n: 1 },
  { ask: 'Add 2 reactors.', say: 'They make energy. Put them where you like.', copy: 'Below the cannon, left and right.', symbol: 'reactor', h: 2, n: 2 },
  { ask: 'Add a tank.', say: 'It stores energy, so you can fire for longer.', copy: 'Between the reactors.', symbol: 'tank', h: 2, n: 1 },
  { ask: 'Add 2 engines.', say: 'The open end is the back.', copy: 'Below the reactors.', symbol: 'engine', h: 2, n: 2 },
  { ask: 'Add 2 armour, if you like.', say: 'Small boxes that take hits.', copy: 'Between the engines, one above the other.', symbol: 'armour', h: 1, n: 2 },
  { ask: 'Draw one line around it all.', say: 'That is the hull. Any shape will do, as long as the line is closed.', copy: 'That is the hull. It doesn’t have to be neat.' },
];
/** Points of everything drawn up to a step. */
export const pointsAt = (at: number) => STEPS.slice(0, at + 1).reduce((n, s) => n + (s.symbol ? s.n! * pointsOfBox({ symbol: s.symbol, w: 1, h: s.h! }) : 0), 0);
const SCOUT = shipClass('scout').points;

/** What stands below the printed squares: what can be drawn now, and ships that can be paid for or the list that was chosen. */
export const keyFor = (flow: Flow, list?: { name: string; pieces: readonly Piece[] }): Key => { const m = meansFor(flow); return sheetKey(drawables(m).now.flatMap(([, l]) => l), m, list); };
/** Whoever prints draws on large squares from now on. */
export const paper = (flow: Flow, key = keyFor(flow), changed = () => {}): Child => {
  const large = () => { keepPaper(flow.app.store, 'large'); changed(); };
  return [button('Print squared paper', () => { void printSheet(key); large(); }), button('Save it for a drawing app', () => { void saveSheet(key).catch(() => flow.app.toast('This browser could not save the picture.')); large(); })];
};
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
function picture(at: number, copy: boolean, paper: Paper | null): HTMLElement {
  const s = STEPS[at], n = per(paper), hull = at === 0 ? 'plain' : at === STEPS.length - 1 ? 'hot' : 'none', ship = (d: typeof COPY_SHIP, name: string) => onSquares(d, { label: `${name}: ${at === 0 ? 'the finished drawing' : s.symbol ? 'the boxes so far' : 'the line around it'}`, box: (b) => lookAt(at, b), hull, per: n });
  if (copy) return h('div', { class: 'show squares' }, ship(COPY_SHIP, 'The ship to copy'));
  // One kind of box, once, with its number and size. Whole ships beside it made players count boxes that weren't meant.
  if (s.symbol) return h('div', { class: 'show squares' }, h('div', { class: 'one' }, sizedBox({ symbol: s.symbol, w: 1, h: s.h! }, n, `Draw ${s.n} of these, ${wideHigh(1, s.h!, n)}`, s.n)));
  return h('div', { class: 'show squares' }, h('div', { class: 'three' }, FIRST_SHIPS.map((d) => ship(d, `${d.name} ship`))));
}

/** The paper decides how large everything is drawn, so it is the first question. Pressing an answer goes on. */
function papers(flow: Flow, now: Paper | null, next: () => void) {
  const pick = (p: Paper, title: string, text: string) => h('button', { type: 'button', class: 'button choice', 'data-k': p, 'aria-pressed': p === now, onclick: () => { keepPaper(flow.app.store, p); next(); } },
    onSquares({ hull: [], blocks: [{ symbol: 'reactor', x: 0, y: 0, w: 1, h: 1 }] }, { label: `One box on ${title.toLowerCase()}`, per: per(p) }), h('b', null, title), h('small', null, text));
  return h('div', { class: 'either papers' }, pick('small', 'Normal squared paper', '2 × 2 small squares make one'), pick('large', 'Printed from the game', 'Large squares: each one counts'));
}

export function stepsView(flow: Flow): Pick<View, 'picture' | 'title' | 'words' | 'acts'> {
  const { store } = flow.app, kept = store.recall<Where | null>(WHERE), paperNow = paperOf(store), n = per(paperNow), last = STEPS.length - 1, at = Math.min(last, Math.max(0, paperNow ? kept?.at ?? 0 : 0)), copy = kept?.copy === true, s = STEPS[at];
  const go = (w: Partial<Where>) => { store.remember(WHERE, { at, copy, ...w } satisfies Where); flow.help('steps'); };
  if (at === last) store.remember(LEARNED, true);
  const next = button('Next', () => go({ at: at + 1 }), 'main');
  return {
    title: copy ? 'A ship to copy' : at === 0 ? 'Three drawn ships' : s.symbol ? 'Draw this' : 'Three ways to do it', picture: picture(at, copy, paperNow),
    words: [
      lessonHead({ at, of: STEPS.length, skip: at === last || flow.aside ? null : () => lessonDone(flow) }),
      h('h3', { class: 'ask', 'data-start': true }, s.ask),
      s.symbol && h('p', { class: 'hot' }, `${s.n! > 1 ? 'Each one is ' : ''}${wideHigh(1, s.h!, n)}${n === 2 ? ' on your paper' : ''}.`),
      h('p', null, copy ? s.copy : s.say),
      at === 0 && papers(flow, paperNow, () => go({ at: 1 })),
      // The scanner lays double squares over the whole ship, so one box beside them would spoil it.
      n === 2 && at > 1 && !!s.symbol && h('p', { class: 'soft' }, 'Count in twos: leave 0, 2 or 4 small squares between boxes, never 1 or 3.'),
      !!s.symbol && h('p', { class: 'soft' }, `${pointsAt(at)} of ${SCOUT} points for a small ship.${at === 1 ? ' The numbers are a good start, not a rule.' : ''}`),
      h('div', { class: 'ways' }, button(copy ? 'I’ll place them myself' : 'Show me one to copy', () => go({ copy: !copy })), at === 0 && [paper(flow, keyFor(flow), () => go({})), toPhone(flow, 'steps', 'Show the steps on my phone')]),
    ],
    acts: [...(at > 0 ? [button('Back', () => go({ at: at - 1 }))] : []), ...(at === last ? [button(flow.aside ? 'Done' : onward(flow), () => (flow.aside ? flow.aside.go() : lessonDone(flow)), 'main')] : paperNow ? [next] : [])],
  };
}
