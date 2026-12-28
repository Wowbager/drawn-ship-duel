/** The keyboard: everything the mouse can do to a field or a point. */
import { isEmpty } from '../../../core/ship/design.ts';
import { moveBlock, removeBlock, stepSize } from './blocks.ts';
import type { Desk } from './desk.ts';
import { movePoint, removePoint, SNAP } from './outline.ts';
import { takeOut } from './place.ts';
import type { Stage } from './stage.ts';

const ARROWS: Record<string, readonly [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/** What removing means for what is chosen: a part leaves its field, and an empty field goes itself. Under Shape a field goes with its part. Null when there is nothing to remove. */
export function removal(desk: Desk): { label: string; run: () => void } | null {
  const { s, run } = desk, i = s.block, spot = s.spot, d = s.design;
  if (spot) return { label: 'Remove point', run: () => run(removePoint(d, spot, s.fold)) };
  if (i === null) return null;
  if (desk.tab() === 'shape' || isEmpty(d.blocks[i])) return { label: 'Remove field', run: () => run(removeBlock(d, i, s.fold)) };
  return { label: 'Take out', run: () => run(takeOut(d, i, s.fold)) };
}

/** Listens until the returned function is called. `shut` closes a list that is open and says whether there was one. */
export function listenToKeys(desk: Desk, stage: Stage, shut: () => boolean): () => void {
  const { s, run } = desk;
  const keys = (e: KeyboardEvent) => {
    const on = e.target as HTMLElement, ctrl = e.ctrlKey || e.metaKey;
    if (e.defaultPrevented || e.altKey || document.querySelector('dialog[open], .deck > .pop') || on.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase(), i = s.block, spot = s.spot, arrow = ARROWS[k], onShip = stage.el.contains(on) || on === document.body, shape = desk.tab() === 'shape';
    if (ctrl && k === 'z') { stage.cancel(); if (e.shiftKey) s.redo(); else s.undo(); }
    else if (ctrl && k === 'y') { stage.cancel(); s.redo(); }
    else if (ctrl) return;
    else if (arrow && onShip) {
      const [x, y] = arrow;
      if (i !== null && e.shiftKey) run(stepSize(s.design, i, x, y, s.fold));
      else if (shape && i !== null) run(moveBlock(s.design, i, x, y, s.fold));
      else if (shape && spot) { const p = s.design.hull[spot.outline][spot.point]; run(movePoint(s.design, spot, p[0] + x * SNAP, p[1] + y * SNAP, s.fold)); }
      else stage.stepTo(x, y);
    } else if ((k === 'delete' || k === 'backspace') && removal(desk)) removal(desk)!.run();
    else if (k === 'escape') { if (!stage.cancel() && !shut()) { if (desk.held()) desk.hold(null); else s.pick(null); } }
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', keys);
  return () => document.removeEventListener('keydown', keys);
}
