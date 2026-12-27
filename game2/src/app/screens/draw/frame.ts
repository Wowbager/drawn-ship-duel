/** The one layout of all four steps: the drawing on the left, the steps and words on the right, and the next action in the dock. */
import type { Place } from '../../store/types.ts';
import { h } from '../../ui.ts';
import { STEPS, type View } from './types.ts';

export function frame(dockFor: (v: View, place: Place) => HTMLElement) {
  const title = h('h2'), art = h('div', { class: 'art' }), steps = h('ol', { class: 'steps', 'aria-label': 'Steps' }, STEPS.map((s, i) => h('li', null, `${i + 1} ${s}`))), words = h('div', { class: 'scroll words' });
  const offline = h('p', { class: 'offline', role: 'status', hidden: true }, 'No connection. Trying again…');
  const room = h('div', { class: 'room' }, h('h1', { class: 'sr-only' }, 'Draw a ship'), h('section', { class: 'window drawing' }, title, art), h('section', { class: 'window solid new' }, h('h2', null, 'New ship'), steps, words), offline), foot = h('div', { class: 'foot' });
  return {
    el: h('main', { class: 'deck' }, room, foot), offline,
    show(v: View, place: Place) {
      steps.hidden = !!v.aside;
      const at = STEPS.indexOf(v.step);
      title.textContent = v.title ?? (v.step === 'Ship' ? 'Your ship' : 'Your drawing');
      art.replaceChildren(v.picture);
      [...steps.children].forEach((li, i) => { li.className = i < at ? 'did' : ''; if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
      words.replaceChildren(h('div', { class: 'column' }, v.words)); words.scrollTop = 0;
      foot.replaceChildren(dockFor(v, place));
      room.dataset.step = v.step;
    },
    /** The ship goes somewhere else now, so other places are near. */
    redock(v: View, place: Place) { foot.replaceChildren(dockFor(v, place)); },
  };
}
