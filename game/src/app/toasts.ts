/** Short messages at the bottom of the page. */
import type { App } from './types.ts';
import { h } from './ui.ts';

export function makeToast(): App['toast'] {
  const place = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  document.body.append(place);
  return (text, action) => {
    let timer = 0;
    const away = () => { clearTimeout(timer); el.remove(); };
    const el: HTMLElement = h('div', { class: 'toast' }, h('span', null, text), action && h('button', { type: 'button', onclick: () => { away(); action.run(); } }, action.label));
    // Longer when there is something to press, and never while it is being read or reached for.
    const wait = () => { clearTimeout(timer); timer = window.setTimeout(away, action ? 8000 : 4500); };
    for (const t of ['pointerenter', 'focusin']) el.addEventListener(t, () => clearTimeout(timer));
    for (const t of ['pointerleave', 'focusout']) el.addEventListener(t, wait);
    place.replaceChildren(...[...place.children].slice(-1), el);
    wait();
    return away;
  };
}
