/** What stands beside the drawing: the chosen block or point, or the list of parts to add. */
import { LIMITS } from '../../../core/ship/design.ts';
import { PART_IDS, partInfo, partOf, type PartId } from '../../../core/ship/parts.ts';
import { blockSvg } from '../../../paper/index.ts';
import { h } from '../../ui.ts';
import { addPart, anySize, canTurn, duplicateBlock, isDone, moveBlock, removeBlock, setSide, setSize, sizesOf, stepSize, turnInto, type Result } from './blocks.ts';
import { blockFacts, familyNote, GROUPS } from './facts.ts';
import { movePoint, removeOutline, removePoint, SNAP, type HullResult } from './outline.ts';
import type { Session } from './session.ts';
import type { Stage } from './stage.ts';

export type Panel = { el: HTMLElement; update(): void; /** The chosen block turns into the next part that is pressed. */ readonly swapping: boolean; stopSwapping(): void };

const icon = (name: 'delete' | 'copy' | 'swap' | 'up' | 'down' | 'left' | 'right') => ({
  delete: 'M5 7H19M9 7V4H15V7M7 7L8 20H16L17 7M10.5 11V16M13.5 11V16', copy: 'M8 8H20V20H8ZM16 8V4H4V16H8', swap: 'M4 9H18L14 5M20 15H6L10 19',
  up: 'M12 19V5M6 11L12 5L18 11', down: 'M12 5V19M6 13L12 19L18 13', left: 'M19 12H5M11 6L5 12L11 18', right: 'M5 12H19M13 6L19 12L13 18',
}[name]);
export const signSvg = (name: Parameters<typeof icon>[0]) => `<svg viewBox="0 0 24 24" stroke-width="2.4" aria-hidden="true"><path d="${icon(name)}"/></svg>`;

export function createPanel(s: Session, stage: () => Stage, say: (why: string) => void, known: ReadonlySet<string>): Panel {
  const el = h('div', { class: 'panel' });
  let group = GROUPS[0].id, swap = false, shown = '';

  const run = (r: Result | HullResult) => { const why = s.apply(r); if (why) say(why); else stage().reveal(); };
  const add = (id: PartId) => {
    if (swap && s.block !== null) { const r = turnInto(s.design, s.block, id, s.fold); if (isDone(r)) swap = false; run(r); return; }
    const r = addPart(s.design, id, stage().middle(), s.fold);
    run(r);
    if (r.outside && isDone(r)) say('The hull is full, so it was put beside the ship. Move it, or pull the outline around it.');
  };
  const button = (key: string, label: string, onclick: () => void, more: Record<string, unknown> = {}) => h('button', { type: 'button', class: 'button small', 'data-k': key, onclick, ...more }, label);
  const nudge = (move: (dx: number, dy: number) => void, what: string) => h('div', { class: 'nudge', role: 'group', 'aria-label': `Move the ${what} one step` },
    ([['up', 0, -1], ['left', -1, 0], ['right', 1, 0], ['down', 0, 1]] as const).map(([name, x, y]) => h('button', { type: 'button', class: `icon-button to-${name}`, 'data-k': name, 'aria-label': `Move ${name}`, onclick: () => move(x, y), html: signSvg(name) })));

  function palette() {
    const g = GROUPS.find((v) => v.id === group)!, now = swap && s.block !== null ? partOf(s.design.blocks[s.block]) : null;
    return [
      now ? h('div', { class: 'line' }, h('h2', null, 'Turn it into'), button('cancel', 'Cancel', () => { swap = false; update(); }, { class: 'button quiet' })) : h('h2', null, 'Add a part'),
      h('div', { class: 'groups', role: 'group', 'aria-label': 'Kinds of parts' }, GROUPS.map((v) => button(`group ${v.id}`, v.name, () => { group = v.id; update(); }, { 'aria-pressed': v.id === group }))),
      h('p', { class: 'soft more-words' }, g.about),
      h('div', { class: 'parts' }, PART_IDS.filter((id) => g.has.includes(partInfo(id).group) && !partInfo(id).enemyOnly).map((id) => {
        const p = partInfo(id), [w, tall] = p.sizes[0], side = p.weapon?.fan ? 'right' as const : undefined;
        const card = h('button', { type: 'button', class: 'part', 'data-k': `part ${id}`, 'aria-pressed': now ? now === id : undefined, onclick: () => add(id) }, h('span', { class: 'icon', html: blockSvg({ symbol: p.symbol, w, h: tall, side }) }), h('span', null, h('b', null, p.name), h('small', null, p.about)));
        if (!now) card.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) stage().pull(id, e); });
        return card;
      })),
    ];
  }

  function chosen(i: number) {
    const b = s.design.blocks[i], id = partOf(b), p = partInfo(id), n = s.design.blocks.length, note = familyNote(id, known);
    const step = (by: number) => { s.pick({ block: (i + by + n) % n }); stage().reveal(); };
    const size = anySize(b.symbol)
      ? h('div', { class: 'steps' }, ([['Width', b.w, 1, 0], ['Height', b.h, 0, 1]] as const).map(([name, v, dw, dh]) => h('div', { class: 'count', role: 'group', 'aria-label': name }, h('span', null, name),
        h('button', { type: 'button', class: 'icon-button', 'data-k': `${name} less`, 'aria-label': `${name}: one less`, disabled: v <= 1, onclick: () => run(stepSize(s.design, i, -dw, -dh, s.fold)) }, '−'), h('output', null, v),
        h('button', { type: 'button', class: 'icon-button', 'data-k': `${name} more`, 'aria-label': `${name}: one more`, disabled: v >= LIMITS.block, onclick: () => run(stepSize(s.design, i, dw, dh, s.fold)) }, '+'))))
      : sizesOf(b.symbol).length > 1 ? h('div', { class: 'sizes', role: 'group', 'aria-label': 'Size' }, sizesOf(b.symbol).map(([w, tall]) => {
        const v = { symbol: b.symbol, w, h: tall, ...(b.side && canTurn({ ...b, w, h: tall }) && { side: b.side }) };
        return h('button', { type: 'button', class: 'size', 'data-k': `size ${w} ${tall}`, 'aria-pressed': w === b.w && tall === b.h, onclick: () => run(setSize(s.design, i, w, tall, s.fold)) }, h('span', { class: 'icon', html: blockSvg(v) }), h('span', null, h('b', null, `${w}×${tall}`), h('small', null, partInfo(partOf(v)).name)));
      })) : null;
    return [
      h('div', { class: 'line' }, h('span', { class: 'icon', html: blockSvg(b) }), h('div', { class: 'who' }, h('h2', null, p.name), h('span', { class: 'soft' }, `${b.w}×${b.h} squares`)),
        h('button', { type: 'button', class: 'icon-button', 'data-k': 'before', 'aria-label': 'Block before', onclick: () => step(-1) }, '‹'), h('button', { type: 'button', class: 'icon-button', 'data-k': 'after', 'aria-label': 'Next block', onclick: () => step(1) }, '›')),
      h('div', { class: 'doings row' },
        h('button', { type: 'button', class: 'button small', 'data-k': 'swap', onclick: () => { swap = true; group = GROUPS.find((g) => g.has.includes(p.group))!.id; update(); el.scrollTop = 0; } }, h('span', { html: signSvg('swap') }), 'Change'),
        h('button', { type: 'button', class: 'button small', 'data-k': 'copy', onclick: () => { const r = duplicateBlock(s.design, i, s.fold); run(r); if (r.outside && isDone(r)) say('The hull is full, so the copy was put beside the ship.'); } }, h('span', { html: signSvg('copy') }), 'Copy'),
        h('button', { type: 'button', class: 'button small danger', 'data-k': 'delete', onclick: () => run(removeBlock(s.design, i, s.fold)) }, h('span', { html: signSvg('delete') }), 'Delete')),
      h('p', null, p.about),
      h('ul', { class: 'facts' }, blockFacts(b).map((f) => h('li', null, f))),
      size && h('h3', null, 'Size'), size && !anySize(b.symbol) && h('p', { class: 'soft' }, 'The size decides which version it is.'), size,
      canTurn({ ...b, side: 'left' }) && [h('h3', null, 'Fires'), h('div', { class: 'groups', role: 'group', 'aria-label': 'Fires' }, ([['Left', 'left'], ['Forward', undefined], ['Right', 'right']] as const).map(([name, side]) => button(`side ${name}`, name, () => run(setSide(s.design, i, side, s.fold)), { 'aria-pressed': b.side === side }))), b.side && h('p', { class: 'soft' }, 'A notch lets it fire to the side by itself. Nothing of the ship may be in front of it.')],
      h('h3', null, 'Move'), nudge((dx, dy) => run(moveBlock(s.design, i, dx, dy, s.fold)), 'block'),
      note && h('p', { class: 'soft' }, note),
      h('button', { type: 'button', class: 'button quiet', 'data-k': 'done', onclick: () => s.pick(null) }, 'Add another part'),
    ];
  }

  function outline() {
    const at = s.spot;
    if (!at) return [h('h2', null, 'Shape the hull'), h('ul', { class: 'tips' }, h('li', null, 'Pull a point to move it.'), h('li', null, 'Pull a line to bend it. A new point appears there.'), h('li', null, 'Tap a point to remove it, or to move it step by step.')), h('p', { class: 'soft' }, 'A bigger hull has more armour, but it is heavier and costs more.')];
    const [x, y] = s.design.hull[at.outline][at.point];
    return [
      h('div', { class: 'line' }, h('div', { class: 'who' }, h('h2', null, 'Outline point')), button('done', 'Done', () => s.pick(null), { class: 'button quiet' })),
      h('div', { class: 'acts' }, nudge((dx, dy) => run(movePoint(s.design, at, x + dx * SNAP, y + dy * SNAP, s.fold)), 'point'),
        h('div', { class: 'doings' }, h('button', { type: 'button', class: 'button small danger', 'data-k': 'delete', onclick: () => run(removePoint(s.design, at, s.fold)) }, h('span', { html: signSvg('delete') }), 'Remove point'),
          s.design.hull.length > 1 && button('pod', 'Remove this whole part of the hull', () => run(removeOutline(s.design, at.outline))))),
    ];
  }

  function update() {
    if (s.block === null) swap = false;
    const i = s.block, key = JSON.stringify([s.tool, swap, group, s.fold, i !== null && !swap ? [i, s.design.blocks[i], s.design.blocks.length] : null, s.spot, s.spot && s.design.hull[s.spot.outline][s.spot.point], s.design.hull.length]);
    if (key === shown) return;
    const kind = `${s.tool} ${i === null || swap}`, had = el.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined, top = el.dataset.kind === kind ? el.scrollTop : 0;
    shown = key; el.dataset.kind = kind;
    el.replaceChildren(h('div', { class: 'panel-body' }, s.tool === 'outline' ? outline() : i !== null && !swap ? chosen(i) : palette()));
    el.scrollTop = top;
    // The buttons are new, so the focus has to be carried over, or keyboard users would start again at the top.
    if (had) (el.querySelector<HTMLElement>(`[data-k="${had}"]:not(:disabled)`) ?? stage().el).focus({ preventScroll: true });
  }
  return { el, update, get swapping() { return swap; }, stopSwapping() { swap = false; update(); } };
}
