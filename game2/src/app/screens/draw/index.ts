/** Drawing a ship inside the game: it ends up in the campaign's hangar or in the one of quick battles. */
import { addressOf } from '../../address.ts';
import { toolsOf, wayOut } from '../../game-frame.ts';
import type { ScreenOf } from '../../types.ts';
import { drawing } from './drawing.ts';
import { noScannerView } from './lesson.ts';
import { revealView } from './reveal.ts';

export const create: ScreenOf<'draw'> = (app, route) => {
  const from = app.from()?.screen, out = wayOut(app);
  return drawing(app, app.server, {
    scanner: false, to: null, place: route.place ?? 'campaign', title: 'Draw a ship', help: route.help, asks: from !== 'shipyard' && from !== 'hangar',
    out: () => out, tools: (flow) => toolsOf(app, 'draw', { title: '', lesson: () => ({ label: 'How to draw a ship', run: () => flow.help() }) }),
    // Without a new history entry or a new screen: a code that is on show and a phone on its way stay good.
    moved: (place) => history.replaceState(history.state, '', addressOf({ screen: 'draw', place })),
    ready: (flow, f) => revealView(flow, f, app.go), without: (flow) => noScannerView(flow, app.go),
  });
};
