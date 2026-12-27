/** The window for the shape of the ship: new fields, the size of the chosen one, and what the shape earns. */
import { levels } from '../../../core/ship/modifiers.ts';
import { button, lamps } from '../../pieces.ts';
import { h, type Child } from '../../ui.ts';
import { howToEarn, SOURCES } from './advice.ts';
import { addPart } from './blocks.ts';
import { boundsOf } from './camera.ts';
import { renew, type Desk } from './desk.ts';
import { chosenField } from './parts.ts';
import { pullable, wasPulled } from './pull.ts';
import type { Stage } from './stage.ts';
import { removeOutline } from './outline.ts';

/** A group of modifiers: its name, how far the ship is, and how to get further. */
export const earned = (desk: Desk, source: (typeof SOURCES)[number]) => [h('h3', { class: 'earned' }, source.name, lamps(levels(desk.s.design)[source.id])), h('p', { class: 'soft' }, howToEarn(desk.s.design, source.id))];

function chosen(desk: Desk): Child {
  const { s, run } = desk, i = s.block, at = s.spot, d = s.design;
  if (at && d.hull.length > 1) return button('Remove this part of the hull', () => run(removeOutline(d, at.outline)), 'wide', { 'data-k': 'pod' });
  if (i === null) return null;
  return chosenField(desk, i);
}

export function createShape(desk: Desk, stage: () => Stage) {
  const { s } = desk, el = h('div', { class: 'scroll page' });
  const add = (w: number, tall: number) => { const b = boundsOf(s.design); desk.run(addPart(s.design, 'empty', { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, s.fold, [w, tall])); };
  /** Pressed, it lands near the middle; it can also be pulled to where it should go. */
  function tile([w, tall]: readonly [number, number]) {
    const el = button([h('span', { class: 'dashed', style: { '--w': w, '--h': tall }, 'aria-hidden': true }), `${w} by ${tall}`], () => { if (!wasPulled(el)) add(w, tall); }, '', { 'data-k': `add ${w} ${tall}` });
    pullable(el, () => stage().carry({ size: [w, tall] }));
    return el;
  }
  let shown: unknown[] = [];
  return {
    el,
    update() {
      const now = [s.design, s.picked, s.fold, JSON.stringify(desk.unlocked())];
      if (now.every((v, i) => v === shown[i])) return;
      shown = now;
      const pick = chosen(desk);
      renew(el, pick ? pick : h('p', null, 'Pull a point to change the hull. Press the line to add a point. Drag a field to move it, or drag across free hull to draw one.'),
        h('section', null, h('h3', null, 'Add an empty field'), h('div', { class: 'adds' }, ([[1, 1], [1, 2], [2, 2]] as const).map(tile))),
        SOURCES.map((x) => h('section', null, earned(desk, x))));
    },
  };
}
