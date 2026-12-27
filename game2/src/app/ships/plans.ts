/** The window with ready-made ships to start from, one shelf at a time. */
import './ships.css';
import type { ShipDesign } from '../../core/ship/design.ts';
import { tabs } from '../pieces.ts';
import { dialog, h, type Child } from '../ui.ts';
import { armed, plated } from './ship-card.ts';

export type Offered = { id: string; design: ShipDesign; role: string; tip: string; /** What the hangar has to say about it, such as the price. */ more?: Child; /** Can't be built for now, whatever the player saves. It waits behind the others, and can't be taken yet. */ later?: boolean };
export type Shelf = { id: string; name: string; ships: Offered[]; /** Why nothing here can be taken, or null. */ shut?: string | null };

/** The id of a ship to take, 'file' when the player wants to open one of their own, or null. */
export async function choosePlan(o: { title: string; intro: string; shelves: Shelf[]; start: string }): Promise<{ take: string } | 'file' | null> {
  const top = h('div'), list = h('div', { class: 'plans scroll' });
  let picked: string | null = null;
  const card = (s: Offered, shut: boolean) => h('article', { class: 'plan', 'aria-label': s.design.name }, plated(s.design),
    h('div', { class: 'words' }, h('h3', null, s.design.name), h('p', null, s.role), h('small', null, armed(s.design)), h('small', null, s.tip), s.more),
    h('button', { type: 'button', class: 'button', disabled: shut || s.later, 'aria-label': `Take ${s.design.name}`, onclick: (e) => { picked = s.id; (e.currentTarget as HTMLElement).closest('dialog')!.close(); } }, s.later ? 'Not yet' : 'Take it'));
  function show(id: string) {
    const shelf = o.shelves.find((s) => s.id === id) ?? o.shelves[0];
    top.replaceChildren(h('p', { class: 'soft' }, o.intro), tabs('Which ships', o.shelves.map((s) => [s.id, s.name] as const), shelf.id, (to) => { show(to); top.querySelector<HTMLElement>(`[data-tab="${to}"]`)?.focus(); }), ...(shelf.shut ? [h('p', { class: 'note' }, shelf.shut)] : []));
    list.replaceChildren(...[...shelf.ships].sort((a, b) => Number(a.later ?? false) - Number(b.later ?? false)).map((s) => card(s, !!shelf.shut)));
    list.scrollTop = 0;
  }
  show(o.start);
  const answer = await dialog({ title: o.title, class: 'plans-dialog', body: [top, list], choices: [{ value: 'file', label: 'Open a ship file' }, { value: 'close', label: 'Close' }] });
  return picked ? { take: picked } : answer === 'file' ? 'file' : null;
}
