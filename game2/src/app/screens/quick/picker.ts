/** The window for adding ships to a side: all of them, narrowed by where they come from and by class. It stays open, so that several can be added in a row. */
import { CLASSES } from '../../../core/ship/classes.ts';
import { count, MOST, type Fleet } from '../../quick/fleet.ts';
import type { Kind, QuickShip } from '../../quick/ships.ts';
import { button, tabs } from '../../pieces.ts';
import { className } from '../../ships/facts.ts';
import { album } from '../../ships/ship-card.ts';
import { h } from '../../ui.ts';

export type Side = 'mine' | 'foes';
const KINDS: [Kind | 'all', string][] = [['all', 'All'], ['own', 'Yours'], ['ready', 'Ready-made'], ['classic', 'Classic'], ['enemy', 'Enemies']];
const SIZES: [string, string][] = [['all', 'Any size'], ...CLASSES.map((c): [string, string] => [c.id, `${c.name}s`]), ['large', 'Larger']];
/** Kept while the game is open, so that picking several ships doesn't mean filtering again. */
const filter = { kind: 'all' as Kind | 'all', size: 'all' };

export function picker(o: { add: (side: Side, key: string) => void; closed: (side: Side) => void }) {
  let side: Side | null = null, ships: readonly QuickShip[] = [], fleet: Fleet = [], tiles: [QuickShip, HTMLButtonElement, HTMLElement][] = [];
  const picture = album(), head = h('h2', { tabindex: -1 }), filters = h('div', { class: 'filters' }), list = h('div', { class: 'tiles scroll' }), full = h('p', { class: 'hot', role: 'status' });
  const el = h('section', { class: 'window solid picker', hidden: true, 'aria-label': 'Add a ship' }, head, filters, full, list);
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };

  function counts() {
    const none = fleet.length >= MOST;
    head.textContent = side === 'mine' ? 'Add to your side' : 'Add to the other side';
    full.textContent = none ? `This side is full. It holds ${MOST} ships.` : '';
    for (const [s, tile, tally] of tiles) { const n = count(fleet, s.key); tally.textContent = n ? `${n} here` : ''; tile.disabled = none || !!s.grounded; }
  }
  function draw() {
    const shown = ships.filter((s) => (filter.kind === 'all' || s.kind === filter.kind) && (filter.size === 'all' || (s.classId ?? 'large') === filter.size));
    const row = <T extends string>(name: string, options: [T, string][], now: T, set: (v: T) => void) => tabs(name, options, now, (v) => { set(v); draw(); filters.querySelector<HTMLElement>(`[aria-label="${name}"] [data-tab="${v}"]`)?.focus(); });
    filters.replaceChildren(row('Ships from', KINDS, filter.kind, (v) => { filter.kind = v; }), row('Class', SIZES, filter.size, (v) => { filter.size = v; }), button('Done', () => close(), 'done'));
    tiles = shown.map((s) => {
      const tally = h('b', { class: 'tally' }), tile = h('button', { type: 'button', class: 'tile', onclick: () => { if (side) o.add(side, s.key); } }, picture(`${side} ${s.key}`, s.design, { mods: s.mods, ...(side === 'foes' && { metal: s.metal, side: 1 as const }) }), h('span', null, s.design.name), h('small', null, s.grounded ? `Can’t fly. ${s.grounded}` : `${className(s.design)}, ${s.points} points`), tally);
      return [s, tile, tally];
    });
    list.replaceChildren(...(tiles.length ? tiles.map((t) => t[1]) : [h('p', { class: 'soft' }, filter.kind === 'own' && !ships.some((s) => s.kind === 'own') ? 'You have no ship of your own yet. Make one under My ships.' : 'No ship like that.')]));
    counts();
  }
  function close(tell = true) {
    if (!side) return;
    const was = side;
    side = null; el.hidden = true; removeEventListener('keydown', escape);
    if (tell) o.closed(was);
  }
  return {
    el, close, get side() { return side; },
    open(to: Side, all: readonly QuickShip[], f: Fleet) {
      if (!side) addEventListener('keydown', escape);
      side = to; ships = all; fleet = f; el.hidden = false; draw(); list.scrollTop = 0; head.focus({ preventScroll: true });
    },
    sync(all: readonly QuickShip[], f: Fleet) { fleet = f; if (all !== ships) { ships = all; draw(); } else counts(); },
  };
}
