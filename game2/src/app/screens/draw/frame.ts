/** The one layout of all four steps: the drawing on the left, the steps and words on the right, and the next action at the bottom of them. */
import { feet, topBar, type Top, type Up } from '../../frame.ts';
import { h } from '../../ui.ts';
import { STEPS, type View } from './types.ts';

/** `out` is the way out of drawing, for steps without a way back of their own. */
export function frame(top: Omit<Top, 'up'>, out: () => Up | null) {
  const title = h('h2'), art = h('div', { class: 'art' }), steps = h('ol', { class: 'steps', 'aria-label': 'Steps' }, STEPS.map((s, i) => h('li', null, `${i + 1} ${s}`))), words = h('div', { class: 'scroll words' }), foot = h('div', { class: 'foot' }), bar = topBar({ ...top, up: out() });
  const offline = h('p', { class: 'offline', role: 'status', hidden: true }, 'No connection. Trying again…');
  const room = h('div', { class: 'room' }, h('section', { class: 'window drawing' }, title, art), h('section', { class: 'window solid new' }, h('h2', null, 'New ship'), steps, words, foot), offline);
  return {
    el: h('main', { class: 'deck' }, bar.el, room), offline,
    show(v: View) {
      steps.hidden = !!v.aside;
      const at = STEPS.indexOf(v.step);
      title.textContent = v.title ?? (v.step === 'Ship' ? 'Your ship' : 'Your drawing');
      art.replaceChildren(v.picture);
      [...steps.children].forEach((li, i) => { li.className = i < at ? 'did' : ''; if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
      words.replaceChildren(h('div', { class: 'column' }, v.words)); words.scrollTop = 0;
      foot.replaceChildren(feet(v.acts));
      bar.setUp(v.up ?? out());
      room.dataset.step = v.aside ? 'Aside' : v.step;
    },
  };
}
