/** Which boxes make a good ship: choose a class and a kind of ship, and tick the boxes off while drawing. Never where they go. */
import { bestIdeas, listsFor } from '../../../core/economy/ideas.ts';
import { CLASSES, shipClass, type ClassId } from '../../../core/ship/classes.ts';
import { inWords, tooLittle } from '../../materials.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';
import { h } from '../../ui.ts';
import { asChosen, chosen, keepList, type Chosen } from './chosen.ts';
import type { Flow } from './flow.ts';
import { meansFor } from './means.ts';
import { paperSwitch, perSquare, wideHigh } from './paper-kind.ts';
import { loose } from './picture.ts';
import { keyFor, paper, toPhone } from './steps.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';

export function listsView(flow: Flow): Pick<View, 'picture' | 'title' | 'words'> {
  const { store } = flow.app, m = meansFor(flow), open = (c: ClassId) => !m || m.classes.includes(c), shut = CLASSES.filter((c) => !open(c.id));
  const big = h('div', { class: 'show squares' }), box = h('div', { class: 'column' });
  // A list from the other place, or from a class that isn't open here, is no start.
  const kept = chosen(store), last = kept && open(kept.classId) ? kept : null;
  let at: ClassId = last?.classId ?? (m ? bestIdeas(m)?.classId ?? 'scout' : 'scout'), now = last ?? fresh(at);
  function fresh(c: ClassId, sheet?: string): Chosen { const all = listsFor(c, m); return asChosen(c, all.find((i) => i.sheet.id === sheet) ?? all[0]); }
  /** Looking around chooses nothing. Ticking, printing and going on do. */
  const keep = (c = now) => { now = c; keepList(store, c); };

  const per = perSquare(store);
  function show() {
    const k = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined, all = listsFor(at, m), sheet = all.find((i) => i.sheet.id === now.sheetId)?.sheet, lack = m && tooLittle(now.price, m.bank);
    big.replaceChildren(loose(now.pieces, per, now.done, `The kinds of boxes of a ${now.name}, with how many of each`));
    box.replaceChildren(
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Class' }, CLASSES.map((c) => h('button', { type: 'button', 'data-k': c.id, 'aria-pressed': c.id === at, disabled: !open(c.id), onclick: () => { at = c.id; now = fresh(at, now.sheetId); show(); } }, c.name))),
      ...(shut.length ? [h('p', { class: 'soft' }, `${shut.map((c) => c.name).join(' and ')}: win more of the campaign first.`)] : []),
      h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kind of ship' }, all.map((i) => h('button', { type: 'button', 'data-k': `s-${i.sheet.id}`, 'aria-pressed': i.sheet.id === now.sheetId, onclick: () => { now = asChosen(at, i); show(); } }, i.sheet.name))),
      ...(sheet ? [h('p', null, sheet.about)] : []),
      h('ul', { class: 'boxes' }, now.pieces.map((p, i) => { const done = now.done.includes(i); return h('li', null, h('button', { type: 'button', class: 'button choice', 'data-k': `p-${i}`, 'aria-pressed': done, onclick: () => { keep({ ...now, done: done ? now.done.filter((n) => n !== i) : [...now.done, i] }); show(); } }, tile(p.symbol, [p.w, p.h]), h('span', null, `${p.n} × ${SYMBOL_NAMES[p.symbol]}`, h('small', null, wideHigh(p.w, p.h, per))), h('i', { class: 'tick', 'aria-hidden': true }, done ? 'Done' : ''))); })),
      h('p', { class: lack ? 'hot' : 'soft' }, `${now.points} of ${shipClass(at).points} points.${m ? ` About ${inWords(now.price)}, with its hull. ${lack ? `${lack}. Fights on the map bring it.` : `You have ${inWords(m.bank)}.`}` : ''}`),
      h('div', { class: 'ways' }, paper(flow, keyFor(flow, now), () => flow.help('lists')), toPhone(flow, 'lists', 'Take it to my phone')));
    if (k) box.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus({ preventScroll: true });
  }
  box.addEventListener('click', (e) => { if ((e.target as Element).closest('.ways')) keep(); }, true);
  show();
  return {
    title: 'The boxes to draw', picture: big,
    words: [h('h3', { class: 'ask', 'data-start': true }, 'Choose a ship, then tick off its boxes.'), h('p', { class: 'soft' }, `Put them where you like. Any shape can fly.${per === 2 ? ' Sizes are in small squares of your paper.' : ''}`), paperSwitch(store, () => { keep(); flow.help('lists'); }), box],
  };
}
