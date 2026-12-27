/**
 * The scanner page, which a phone opens with the code on the computer: how to draw a ship, and reading the drawing.
 * It is a page of its own next to the game, with its own memory, so nothing of the campaign or of quick battles is here.
 */
import '../styles/base.css';
import { keepFull } from '../full-screen.ts';
import { button, dock } from '../pieces.ts';
import { drawing } from '../screens/draw/drawing.ts';
import { noComputerView } from '../screens/draw/lesson.ts';
import { sentView } from '../screens/draw/sent.ts';
import { findServer } from '../server.ts';
import { openStore } from '../store/index.ts';
import { makeToast } from '../toasts.ts';
import { h } from '../ui.ts';

async function start() {
  // Ships stay in this memory only until the computer has them.
  const [server, store] = await Promise.all([findServer(), openStore('drawn-ship-duel-scanner')]), app = { store, toast: makeToast() }, root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => { root.toggleAttribute('data-calm', calm.matches); };
  calm.addEventListener('change', motion); motion();
  root.toggleAttribute('data-worn', true);
  keepFull(store);
  const screen = drawing(app, server, {
    scanner: true, to: location.hash.slice(1) || null, place: 'campaign',
    dock: (v, _, flow) => {
      const tab = (name: string, on: boolean, go: () => void) => button(name, go, '', on ? { 'aria-current': 'page' } : {});
      return dock(h('nav', { 'aria-label': 'Scanner' }, tab('How to draw', !!v.aside, () => flow.lesson()), tab('Scan', !v.aside, () => { if (v.aside) flow.start(); })), v.acts);
    },
    ready: sentView, without: noComputerView,
  });
  screen.el.classList.add('screen', 'screen-draw');
  document.getElementById('screen')!.replaceChildren(screen.el);
  // A new code opened in the same tab.
  addEventListener('hashchange', () => location.reload());
}
void start();
