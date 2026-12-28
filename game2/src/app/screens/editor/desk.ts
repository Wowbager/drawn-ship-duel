/** What the windows of the shipyard share: the ship, what the player has unlocked, and how to do and say things. */
import type { SymbolId } from '../../../core/ship/design.ts';
import { h, type Child } from '../../ui.ts';
import type { Result } from './blocks.ts';
import type { Coach } from './coach.ts';
import type { Unlocked } from './issues.ts';
import type { HullResult } from './outline.ts';
import type { Session } from './session.ts';

export type Tab = 'parts' | 'shape' | 'mods' | 'ship';
export type Desk = {
  s: Session;
  coach: Coach;
  tab(): Tab;
  unlocked(): Unlocked;
  /** The part from the list that goes onto the next field that is pressed or drawn. */
  held(): SymbolId | null;
  hold(p: SymbolId | null): void;
  /** A message in the line under the ship. */
  say(text: string): void;
  /** Makes a change, or says why not. */
  run(r: Result | HullResult): boolean;
};

/** `data-k` names a button, so that the focus finds it again after its window was drawn anew. */
export function renew(el: HTMLElement, ...children: Child[]) {
  const had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : null, k = had?.k ?? had?.tab, top = el.scrollTop;
  el.replaceChildren(h('div', null, children));
  el.scrollTop = top;
  if (k !== undefined) [...el.querySelectorAll<HTMLButtonElement>('[data-k], [data-tab]')].find((b) => (b.dataset.k ?? b.dataset.tab) === k && !b.disabled)?.focus({ preventScroll: true });
}
