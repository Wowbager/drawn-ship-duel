/**
 * The scanner page, which a phone opens with the code on the computer: how to draw a ship, and reading the drawing.
 * It is a page of its own next to the game, with its own memory, so nothing of the campaign or of quick battles is here.
 */
import '../styles/base.css';
import { keepFull } from '../full-screen.ts';
import { listenForErrors } from '../report/errors.ts';
import { openReport } from '../report/index.ts';
import { drawing } from '../screens/draw/drawing.ts';
import { noComputerView } from '../screens/draw/lesson.ts';
import { readLink } from '../screens/draw/means.ts';
import { sentView } from '../screens/draw/sent.ts';
import { findServer } from '../server.ts';
import { openStore } from '../store/index.ts';
import { makeToast } from '../toasts.ts';

async function start() {
  listenForErrors();
  // Ships stay in this memory only until the computer has them.
  const [server, store] = await Promise.all([findServer(), openStore('drawn-ship-duel-scanner')]), app = { store, toast: makeToast() }, root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), given = readLink(location.hash.slice(1));
  const motion = () => { root.toggleAttribute('data-calm', calm.matches); };
  calm.addEventListener('change', motion); motion();
  root.toggleAttribute('data-worn', true);
  keepFull(store);
  const screen = drawing(app, server, {
    scanner: true, to: given.to, given, place: 'campaign',
    title: 'Scan a drawing', asks: false,
    // This page is all there is, so the only way back is from the help to the scanner.
    out: () => null, tools: (flow) => ({ report: () => void openReport({ app, screen: 'scanner page', server, sight: screen.report?.() }), help: () => flow.help() }),
    ready: sentView, without: noComputerView,
  });
  screen.el.classList.add('screen', 'screen-draw');
  document.getElementById('screen')!.replaceChildren(screen.el);
  // A new code opened in the same tab.
  addEventListener('hashchange', () => location.reload());
}
void start();
