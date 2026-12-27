/** Drawing a ship inside the game: it ends up in the campaign's hangar or in the one of quick battles. */
import { addressOf } from '../../address.ts';
import { campaignDock } from '../../campaign/dock.ts';
import { button, dock } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';
import { drawing } from './drawing.ts';
import { noScannerView } from './lesson.ts';
import { revealView } from './reveal.ts';

export const create: ScreenOf<'draw'> = (app, route) => {
  const go = (name: string, screen: 'home' | 'hangar' | 'quick') => button(name, () => app.go({ screen }));
  return drawing(app, app.server, {
    scanner: false, to: null, place: route.place ?? 'campaign',
    dock: (v, place) => (place === 'campaign' ? campaignDock(app, 'hangar', v.acts) : dock(h('nav', { 'aria-label': 'Quick battle' }, go('Menu', 'home'), go('My ships', 'hangar'), go('Quick battle', 'quick')), v.acts)),
    // Without a new history entry or a new screen: a code that is on show and a phone on its way stay good.
    moved: (place) => history.replaceState(history.state, '', addressOf({ screen: 'draw', place })),
    ready: (flow, f) => revealView(flow, f, app.go), without: (flow) => noScannerView(flow, app.go),
  });
};
