/** Step 2: a line sweeps over the photo while it is read, and what was found is said as soon as it is known. */
import { button } from '../../pieces.ts';
import { h, isCalm, plural } from '../../ui.ts';
import { rect } from './marks.ts';
import type { View } from './types.ts';
import { isUnsure, type Work } from './work.ts';

/** Only what the server really said. */
export function findings(w: Work): string[] {
  const n = w.marks.length, open = w.marks.filter((m) => isUnsure(w, m)).length;
  return ['Page found.', ...(w.scale === 2 ? ['A square of the ship is 2 × 2 printed ones.'] : []), `${plural(n, 'box', 'boxes')} found.`, !n ? 'Press the boxes on the page to point them out.' : !open ? 'Every box is clear.' : open === n ? 'None of them is clear.' : `${n - open} of ${n} are clear.`];
}
/** Seconds the result stays before the check begins, long enough to see the line pass over it once. */
const SHOW = 1.4;

export type Reading = View & {
  /** Shows the straightened page with its boxes. Done when the player has seen it. */
  found: (w: Work, page: HTMLImageElement) => Promise<void>;
  fail: (why: string, again: () => void, other: () => void, instead?: string) => void;
};
export function readingView(photo: Blob, text: string, cancel: () => void, back = 'Photo'): Reading {
  const url = URL.createObjectURL(photo), log = h('div', { class: 'log', role: 'status' }), say = (t: string, look = '') => log.append(h('p', { class: look }, t));
  const page = h('div', { class: 'paper' }, h('img', { src: url, alt: 'Your photo' })), sweep = h('div', { class: 'sweep' }), picture = h('div', { class: `squares reading${isCalm() ? '' : ' moving'}` }, page, sweep);
  const words = h('div', { class: 'column' }, h('h3', { class: 'ask', 'data-start': true }, text), log), main = h('div', { class: 'way' });
  say('Looking for the page and its boxes. This takes a few seconds.', 'soft');
  const slow = setTimeout(() => say('Still reading. Big ships take a little longer.', 'soft'), 9000);
  return {
    step: 'Read', picture, words: [words], acts: [main], up: { label: back, go: cancel }, busy: true,
    leave: () => { clearTimeout(slow); URL.revokeObjectURL(url); },
    async found(w, img) {
      clearTimeout(slow);
      const seconds = isCalm() ? 0 : SHOW;
      img.className = ''; img.alt = 'Your drawing, straightened';
      page.style.setProperty('--shape', String(w.columns / w.rows));
      page.classList.add('flat');
      page.innerHTML = `<svg class="overlay" viewBox="0 0 ${w.columns} ${w.rows}" aria-hidden="true">${w.marks.map((m) => `<g style="animation-delay:${(((m.y + m.h) / w.rows) * seconds * 0.8).toFixed(2)}s">${rect(m, `mark ${isUnsure(w, m) ? 'open' : ''}`)}</g>`).join('')}</svg>`;
      page.prepend(img);
      picture.classList.remove('moving'); picture.classList.add('once');
      log.replaceChildren();
      const all = findings(w);
      for (const t of all) { say(t); if (seconds) await new Promise((r) => setTimeout(r, (seconds / all.length) * 1000)); }
    },
    fail(why, again, other, instead = 'Take another photo') {
      clearTimeout(slow);
      picture.classList.remove('moving'); picture.classList.add('failed');
      words.replaceChildren(h('h3', { class: 'ask', tabindex: -1 }, 'That didn’t work.'), h('p', { class: 'note warning', role: 'alert' }, why), h('div', { class: 'ways' }, button('Try this one again', again)));
      main.replaceChildren(button(instead, other, 'main'));
    },
  };
}
