/** What can be done with a ship beside the main things: one box for both hangars, each with a few things of its own. */
import './ships.css';
import { LIMITS } from '../../core/ship/design.ts';
import { saveShipFile } from '../../share/index.ts';
import type { SavedShip } from '../store/types.ts';
import type { App } from '../types.ts';
import { dialog } from '../ui.ts';
import { seeDrawing } from './drawing.ts';
import { askName } from './rename.ts';
import { shareShip } from './share.ts';

export type Deed = { label: string; run: (s: SavedShip) => unknown };
/** `name` cut so that the added word still fits. */
const copyName = (name: string) => `${name.slice(0, LIMITS.name - 5).trim()} copy`;

export async function moreFor(app: App, s: SavedShip, own: Deed[], choose: (id: string) => void): Promise<void> {
  const { store } = app, deeds: Deed[] = [...own,
    { label: 'Rename', async run({ id, design }) { const name = await askName(design.name), last = store.ship(id); if (name && last) store.updateShip(id, { ...last.design, name }); } },
    { label: s.place === 'campaign' ? 'Duplicate the plan' : 'Duplicate', run({ id, place }) {
      const copy = store.copyShip(id, place);
      if (!copy) return;
      const name = copyName(copy.design.name);
      store.updateShip(copy.id, { ...copy.design, name }); choose(copy.id);
      app.toast(`${name} is in your hangar now.`);
    } },
    { label: 'See the drawing', run: seeDrawing }, { label: 'Share', run: (now) => shareShip(app, now.design) }, { label: 'Save as a file', run: (now) => saveShipFile(now.design) }];
  const what = await dialog({ title: s.design.name, class: 'more-dialog', choices: [...deeds.map((d, i) => ({ value: String(i), label: d.label })), { value: 'close', label: 'Close', look: 'quiet' as const }] });
  // It may have changed or gone in another tab while the box was open.
  const now = store.ship(s.id);
  if (now && what && what !== 'close') await deeds[Number(what)].run(now);
}
const lastGone: { at: number; ships: SavedShip[] } = { at: 0, ships: [] };
export function removeShip(app: App, s: SavedShip, choose: (id: string) => void) {
  const gone = app.store.removeShip(s.id), now = performance.now();
  if (!gone) return;
  // Several in a row share one message, so its Undo has to bring all of them back.
  if (now - lastGone.at > 8000) lastGone.ships = [];
  lastGone.at = now; const all = (lastGone.ships = [...lastGone.ships, gone]);
  app.toast(all.length > 1 ? `${all.length} ships were deleted.` : `${gone.design.name} was deleted.`, { label: 'Undo', run: () => { lastGone.ships = []; for (const g of all) app.store.restoreShip(g); choose(gone.id); } });
}
