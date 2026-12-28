/** What a ship is and how it flies, in the words and bars every window about a ship uses. */
import './ships.css';
import { classOf } from '../../core/ship/classes.ts';
import type { ShipDesign } from '../../core/ship/design.ts';
import { levels, MODIFIERS, modOf, modText, SOURCES, type Mods } from '../../core/ship/modifiers.ts';
import { flies, seg } from '../pieces.ts';
import { h, plural } from '../ui.ts';
import { SOURCE_NAMES } from './words.ts';

export const className = (d: ShipDesign) => classOf(d)?.name ?? 'Too large';
export function classLine(d: ShipDesign): string { const c = classOf(d); return c ? `${c.name}, ${plural(c.fleet, 'place')} in a fleet` : 'Too large for any class'; }
export const bars = (d: ShipDesign, mods?: Mods) => h('div', { class: 'bars' }, flies(d, mods, classOf(d)).map(([name, share]) => h('div', null, h('span', null, name), h('span', { class: 'sr-only' }, `: ${Math.round(share * 100)} of 100`), seg(share))));

/** The modifier of a ship. When it earned one that wasn't picked yet, this leads to where that is done. */
export function gifts(d: ShipDesign, mods: Mods, pick?: () => void): HTMLElement[] {
  // A ship that fits no class has other worries first.
  if (!classOf(d)) return [];
  const m = modOf(d, mods), l = levels(d), earned = SOURCES.filter((s) => l[s]);
  if (m) return [h('div', { class: 'gift' }, h('i', { class: `swatch ${m.id}`, 'aria-hidden': true }), h('span', null, `${MODIFIERS[m.id].name}, level ${m.level}`), h('small', null, modText(d, m.id)))];
  return pick && earned.length ? [h('button', { type: 'button', class: 'gift open', 'data-k': 'pick', onclick: pick }, h('i', { class: 'swatch', 'aria-hidden': true }), h('span', null, earned.map((s) => SOURCE_NAMES[s]).join(', ')), h('small', null, 'Pick a modifier in the shipyard'))] : [];
}
