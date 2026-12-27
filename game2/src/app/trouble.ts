/** Shown instead of a screen that failed, so there is always a way on. */
import { button, dock, panel } from './pieces.ts';
import type { App, Screen } from './types.ts';
import { h } from './ui.ts';

/** Browsers remember a file that failed to load, so only loading the page again helps. */
const notLoaded = (e: unknown) => /dynamically imported module|importing a module|module script|preload/i.test(String(e));

export function troubleScreen(app: Pick<App, 'go'>, e: unknown, again: () => void): Screen {
  const load = notLoaded(e);
  return {
    title: 'Something went wrong',
    el: h('main', { class: 'deck' },
      h('div', { class: 'room', style: 'display:grid;place-items:center;overflow:auto' }, h('h1', { class: 'sr-only' }, 'Something went wrong'),
        panel('Something went wrong', { style: 'width:min(560px,100%)' }, h('p', null, load ? 'This page could not be loaded. Check your connection and try again.' : 'This page of the game failed. Your ships and your progress are safe.'),
          !load && h('details', { style: 'margin-top:14px' }, h('summary', { style: 'min-height:44px;cursor:pointer' }, 'What happened, in computer words'), h('p', { class: 'soft', style: 'user-select:text' }, String(e))))),
      dock(h('nav', { 'aria-label': 'Menu' }, button('Menu', () => app.go({ screen: 'home' }))), button('Try again', () => (load ? location.reload() : again()), 'main'))),
  };
}
