/** What can be drawn now, large enough to copy the symbols, and what comes later and why. */
import type { Drawable } from '../../../core/economy/ideas.ts';
import { blockPrice } from '../../../core/economy/materials.ts';
import { CLASSES, pointsOfBox, shipClass } from '../../../core/ship/classes.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { FIELD_NAMES } from '../../field-names.ts';
import { inWords } from '../../materials.ts';
import { button } from '../../pieces.ts';
import { DRAW, SYMBOL_NAMES } from '../../symbol-words.ts';
import { h, plural } from '../../ui.ts';
import type { Flow } from './flow.ts';
import { drawables, meansFor } from './means.ts';
import { across, paperSwitch, perSquare, type Per } from './paper-kind.ts';
import { sizedBox } from './picture.ts';
import { paper } from './steps.ts';
import { tile } from './tile.ts';
import type { View } from './types.ts';

/** Every shape by itself while there are few, and what is possible at all where there are many. */
const FEW = 8;
/** "1 × 1, 1 × 2 or 2 × 1", or "1 × 1 and larger, up to 9 squares": wide × high, in squares of the paper. */
export function shapes(d: Pick<Drawable, 'sizes' | 'most'>, per: Per): string {
  const all = d.sizes.map(([w, tall]) => across(w, tall, per));
  return all.length > 3 ? `${all[0]} and larger, up to ${plural(d.most * per * per, 'square')}` : all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0];
}

export function partsView(flow: Flow): Pick<View, 'picture' | 'title' | 'words'> {
  const m = meansFor(flow), { now, later } = drawables(m), first = now[0][1][0], big = h('div', { class: 'show squares' }), list = h('div', { class: 'column' });
  let on = first, size = first.sizes[0];
  const per = perSquare(flow.app.store), small = per === 2, roomy = shipClass(m?.classes.at(-1) ?? CLASSES[0].id);
  function show() {
    const box = { symbol: on.symbol, w: size[0], h: size[1] }, p = partInfo(partOf(box)), name = SYMBOL_NAMES[on.symbol], had = big.contains(document.activeElement);
    const sizes = on.sizes.length > 1 && on.sizes.length <= FEW;
    big.replaceChildren(h('div', { class: 'one' }, sizedBox(box, per, `${name}: ${DRAW[on.symbol]}. ${across(...size, per)} squares`)), h('div', { class: 'about', 'aria-live': 'polite' },
      h('b', null, name), h('p', null, `${DRAW[on.symbol]}.`), h('p', null, p.about),
      sizes ? h('div', { class: 'tabs sizes', role: 'group', 'aria-label': 'Sizes, wide and high' }, on.sizes.map((s) => h('button', { type: 'button', 'aria-pressed': s === size, onclick: () => { size = s; show(); } }, across(...s, per)))) : h('p', null, `Size: ${shapes(on, per)}.`),
      h('p', { class: 'soft' }, `${plural(pointsOfBox(box), 'point')} each. A ${roomy.name.toLowerCase()} has ${roomy.points}.${m ? ` Costs ${inWords(blockPrice(box))}.` : ''}`), on.no && h('p', { class: 'hot' }, `${on.no}.`)));
    if (had) big.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    for (const b of list.querySelectorAll<HTMLElement>('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === on.symbol));
  }
  const part = (d: Drawable) => h('li', null, h('button', { type: 'button', class: 'button choice', 'data-k': d.symbol, onclick: () => { on = d; size = d.sizes[0]; show(); } }, tile(d.symbol), h('span', null, SYMBOL_NAMES[d.symbol], h('small', null, d.no ?? shapes(d, per)))));
  list.append(
    ...now.map(([t, l]) => h('section', null, h('h4', null, FIELD_NAMES[t]), h('ul', { class: 'symbols' }, l.map(part)))),
    ...(later.length ? [h('details', null, h('summary', null, `${plural(later.length, 'more part')} later in the campaign`), h('ul', { class: 'symbols later' }, later.map(part)))] : []));
  show();
  return {
    title: 'How to draw it', picture: big,
    words: [h('h3', { class: 'ask', 'data-start': true }, m ? 'You can draw these now.' : 'You can draw all of these.'), h('p', { class: 'soft' }, `Press one to see it large. Sizes are wide × high, in squares of your paper.${small ? ' 2 × 2 small squares count as one.' : ''}`), paperSwitch(flow.app.store, () => flow.help('parts')), list, h('p', { class: 'soft' }, 'How many of each is up to you, as long as the points last. A list has good numbers to start with.'), h('div', { class: 'ways' }, paper(flow, undefined, () => flow.help('parts')), button('A list for a ship', () => flow.help('lists')))],
  };
}
