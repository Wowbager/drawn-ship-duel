/** Modifiers the new ship has earned, to pick from right away. Each swatch shows what it does to the hull. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import { levels, MODIFIERS, modsFor, modText, SOURCES, type Mods, type Source } from '../../../core/ship/modifiers.ts';
import { lamps } from '../../pieces.ts';
import type { Place } from '../../store/types.ts';
import { SOURCE_NAMES } from '../../ships/words.ts';
import { h } from '../../ui.ts';

const WHY: Record<Source, string> = {
  mixed: 'Your scattered fields earned this.', apart: 'Your weapons and engines keep their distance.', arms: 'Your tanks sit at the ends of separate arms.', space: 'The free space on your hull earned this.',
};
/** Nothing costs anything in a quick battle, so a cheaper hull is no offer there. */
export const offered = (source: Source, place: Place) => modsFor(source).filter((id) => id !== 'light' || place === 'campaign');

export function earned(d: ShipDesign, place: Place, now: () => Mods, pick: (m: Mods) => void): HTMLElement {
  const box = h('div', { class: 'column' }), l = levels(d), won = SOURCES.filter((s) => l[s] > 0 && offered(s, place).length);
  const show = () => box.replaceChildren(...(won.length ? [h('p', null, 'Pick one modifier for this ship.')] : []), ...won.map((source) => h('section', { class: 'earned' },
    h('h3', null, SOURCE_NAMES[source], lamps(l[source])), h('p', { class: 'soft' }, WHY[source]),
    h('div', { role: 'group', 'aria-label': SOURCE_NAMES[source] }, offered(source, place).map((id) => {
      const on = now().id === id;
      return h('button', { type: 'button', class: `mod x-${id}`, 'data-k': id, 'aria-pressed': on, onclick: () => { pick(on ? {} : { id }); show(); box.querySelector<HTMLElement>(`[data-k=${id}]`)?.focus(); } }, h('s'), h('span', null, MODIFIERS[id].name), h('small', null, modText(d, id)));
    })))));
  show();
  return box;
}
