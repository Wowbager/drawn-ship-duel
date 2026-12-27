/** Opening a ship that was saved as a file. */
import { DesignError } from '../../core/ship/design.ts';
import { readShipFile } from '../../share/index.ts';
import type { Place, SavedShip } from '../store/types.ts';
import type { App } from '../types.ts';
import { h } from '../ui.ts';

/** `el` has to be on the page: some phones ignore a file box that isn't. */
export function shipFile(app: App, place: Place, done: (s: SavedShip) => void) {
  const { store } = app, el = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    try {
      const design = await readShipFile(file), before = store.ships(place).length, s = store.addShip({ place, source: 'received', design });
      app.toast(store.ships(place).length > before ? `${s.design.name} is in your hangar now.` : `${s.design.name} was already here.`);
      done(s);
    } catch (e) { app.toast(e instanceof DesignError ? e.message : 'This file could not be opened.'); }
  } });
  return { el, open: () => el.click() };
}
