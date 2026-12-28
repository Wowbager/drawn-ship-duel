/** What can be drawn now, large enough to copy the symbols, and what comes later and why. */
import type { Drawable } from '../../../core/economy/ideas.ts';
import { blockPrice } from '../../../core/economy/materials.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { inWords } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { DRAW, SYMBOL_NAMES } from '../../symbol-words.ts';
import { h, plural } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { drawables, meansFor } from './means.ts';
import { oneBox } from './picture.ts';
import { paper } from './steps.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';

/** "1 to 4 squares", or "2 squares" when there is no choice. */
export const squares = (d: Pick<Drawable, 'w' | 'h' | 'most'>) => { const least = d.w * d.h; return least === d.most ? plural(least, 'square') : `${least} to ${d.most} squares`; };

export function partsView(flow: Flow): Pick<View, 'picture' | 'title' | 'words'> {
  const m = meansFor(flow), { now, later } = drawables(m), first = now[0][1][0], big = h('div', { class: 'show squares' }), list = h('div', { class: 'column' });
  let on = first;
  function show() {
    const p = partInfo(partOf(on)), name = SYMBOL_NAMES[on.symbol];
    big.replaceChildren(h('div', { class: 'one' }, oneBox(on, `${name}: ${DRAW[on.symbol]}`)), h('div', { class: 'about', 'aria-live': 'polite' },
      h('b', null, name), h('p', null, `${DRAW[on.symbol]}.`), h('p', null, p.about),
      h('p', { class: 'soft' }, `At least ${on.w} wide and ${on.h} high${on.most > on.w * on.h ? `, up to ${on.most} squares` : ''}.${m ? ` From ${inWords(blockPrice(on))}.` : ''}`), on.no && h('p', { class: 'hot' }, `${on.no}.`)));
    for (const b of list.querySelectorAll<HTMLElement>('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === on.symbol));
  }
  const part = (d: Drawable) => h('li', null, h('button', { type: 'button', class: 'button choice', 'data-k': d.symbol, onclick: () => { on = d; show(); } }, tile(d.symbol), h('span', null, SYMBOL_NAMES[d.symbol], h('small', null, d.no ?? squares(d)))));
  list.append(
    ...now.map(([t, l]) => h('section', null, h('h4', null, FIELD_NAMES[t]), h('ul', { class: 'symbols' }, l.map(part)))),
    ...(later.length ? [h('details', null, h('summary', null, `${plural(later.length, 'more part')} later in the campaign`), h('ul', { class: 'symbols later' }, later.map(part)))] : []));
  show();
  return {
    title: 'How to draw it', picture: big,
    words: [h('h3', { class: 'ask', 'data-start': true }, m ? 'You can draw these now.' : 'You can draw all of these.'), h('p', { class: 'soft' }, 'Press one to see it large.'), list, h('div', { class: 'ways' }, paper(flow), button('A list for a ship', () => flow.help('lists')))],
  };
}
