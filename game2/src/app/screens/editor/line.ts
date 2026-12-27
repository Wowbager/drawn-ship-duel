/** The line under the ship: what is chosen, what to do next, or why something didn't work. Problems stand above it, one at a time, and all of them in a small list. */
import { h, type Child } from '../../ui.ts';
import type { Issue } from './issues.ts';

export type Fix = { label: string; run: () => void } | null;
type Doings = { /** Chooses a field it is about, or opens the tab that helps. */ show(i: Issue): void; /** A quick way out, where there is one. */ fix(i: Issue): Fix };

export function createLine(act: Doings) {
  const worst = h('div', { class: 'worst' }), rows = h('div', { class: 'window solid all', hidden: true }), text = h('div', { class: 'text', role: 'status' }), el = h('div', { class: 'line' }, rows, worst, text);
  let open = false, shown: Issue[] = [], said = '';
  const press = (i: Issue, more: Child = null) => h('button', { type: 'button', class: `issue ${i.level}`, disabled: !i.blocks.length && !i.tab, onclick: () => { open = false; act.show(i); draw(); } }, i.text, more);
  function draw() {
    // What is only a hint waits in the list while something matters more.
    const [first, ...rest] = shown;
    if (!rest.length) open = false;
    const had = el.contains(document.activeElement) && document.activeElement?.classList.contains('others');
    worst.hidden = !first || open; rows.hidden = !open;
    const others = (label: string, name: string) => h('button', { type: 'button', class: 'others', 'aria-expanded': open, 'aria-label': name, onclick: () => { open = !open; draw(); (el.querySelector('.others') as HTMLElement | null)?.focus(); } }, label);
    const fixed = (i: Issue) => { const f = act.fix(i); return f && h('button', { type: 'button', class: 'others', onclick: f.run }, f.label); };
    worst.replaceChildren(...(first ? [press(first), ...(rest.length ? [others(`${rest.length} more`, `Show ${rest.length} more`)] : [fixed(first)].filter((v) => !!v))] : []));
    rows.replaceChildren(...(open ? [h('h2', null, 'Good to know', others('Close', 'Close the list')), ...shown.map((i) => h('div', null, press(i), fixed(i)))] : []));
    if (had) el.querySelector<HTMLElement>('.others')?.focus({ preventScroll: true });
  }
  return {
    el,
    issues(list: Issue[]) { if (list !== shown) { shown = list; draw(); } },
    /** `key` tells whether anything is new, so that it isn't read out twice. */
    say(key: string, ...what: Child[]) { if (key !== said) { said = key; text.replaceChildren(h('div', null, what)); } },
    /** True when the list was open. */
    shut(): boolean { const was = open; open = false; if (was) draw(); return was; },
  };
}
