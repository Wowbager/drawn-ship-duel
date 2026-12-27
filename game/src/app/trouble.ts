/** Shown instead of a screen that failed, so there is always a way on. */
import type { App, Screen } from './types.ts';
import { h } from './ui.ts';

/** Browsers remember a file that failed to load, so only loading the page again helps. */
const notLoaded = (e: unknown) => /dynamically imported module|importing a module|module script|preload/i.test(String(e));

export function troubleScreen(app: Pick<App, 'go'>, e: unknown, again: () => void): Screen {
  const load = notLoaded(e);
  return {
    title: 'Something went wrong',
    el: h('main', null, h('div', { class: 'sheet' },
      h('h1', null, 'Something went wrong'),
      h('p', { style: 'margin: 10px 0 20px; max-width: 34em' }, load ? 'This page could not be loaded. Check your connection and try again.' : 'This page of the game failed. Your ships and your progress are safe.'),
      h('div', { style: 'display: flex; flex-wrap: wrap; gap: 10px' },
        h('button', { class: 'button main', onclick: () => (load ? location.reload() : again()) }, 'Try again'),
        h('button', { class: 'button', onclick: () => app.go({ screen: 'home' }) }, 'Go home')),
      !load && h('details', { style: 'margin-top: 22px' }, h('summary', null, 'What happened, in computer words'), h('p', { style: 'user-select: text' }, String(e))))),
  };
}
