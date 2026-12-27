/** The chapter with every part, its sizes and what it does. */
import { needsOf } from '../../../core/economy/materials.ts';
import type { SymbolId } from '../../../core/ship/design.ts';
import { partInfo } from '../../../core/ship/parts.ts';
import { h } from '../../ui.ts';
import { SIZE_WORDS } from '../../symbol-words.ts';
import { tile } from '../draw/tile.ts';
import { blockFacts, GROUPS } from '../editor/facts.ts';
import { ORDER, partsOf } from './content.ts';
import { boxFor, materialNames } from './needs.ts';

const versions = (s: SymbolId) => partsOf(s).map((id, i) => {
  const p = partInfo(id), [w, tall] = p.sizes[0], b = boxFor(id, p.sizes[0]);
  if (!b) throw new Error(`The guide shows the wrong box for ${id}`);
  const needs = needsOf(b);
  // Every picture at the same scale, so that sizes can be compared.
  const picture = h('span', { class: 'box', style: { '--side': Math.max(w, tall) } }, tile(s, [w, tall]));
  return h('li', null, picture, h('div', null, h('b', null, p.name), ' ', h('small', null, `${w}×${tall}`), h('p', null, p.about), i === 0 && h('p', null, SIZE_WORDS[s]), h('p', { class: 'soft' }, `At this size: ${blockFacts(b).join(', ').toLowerCase()}`), needs.length > 0 && h('p', { class: 'soft' }, `Needs ${materialNames(needs)}`)));
});
export const parts = (): HTMLElement[] => [
  h('p', null, 'Any size of box works from the smallest one on. The size and shape decide what a part is good at, and one big box is better than several small ones that cover the same squares. The pictures show the usual sizes.'),
  ...GROUPS.flatMap((g) => [h('h3', null, g.name), h('p', { class: 'soft' }, g.about), h('ul', { class: 'versions' }, ORDER.filter((s) => s !== 'empty' && g.has.includes(partInfo(partsOf(s)[0]).group)).map(versions))]),
];
