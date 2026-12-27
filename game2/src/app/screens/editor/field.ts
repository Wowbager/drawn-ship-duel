/** The picture of a field: a box in the colour of its type with the exact symbol, or an empty dashed one. */
import { canTurn, turnOf } from '../../../core/ship/aiming.ts';
import { fieldType } from '../../../core/ship/classes.ts';
import { cellsOf, isEmpty, type Block } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { blockPaths } from '../../../paper/index.ts';

type Kind = Pick<Block, 'symbol' | 'w' | 'h' | 'side' | 'slant' | 'weak'>;
export const typeClass = (b: Kind) => (isEmpty(b) ? 'empty' : `full ${fieldType(b)}`);
export const nameOf = (b: Kind) => partInfo(partOf(b)).name;
/** The squares it covers, as one path from its top-left corner. */
export const cellsPath = (b: Kind, x = 0, y = 0) => cellsOf({ ...b, x, y }).map(([i, j]) => `M${i} ${j}h1v1h-1z`).join('');

const made = new Map<string, string>();
/** `alone` leaves the notch out, for a list where a part has no side yet. */
export function fieldSvg(b: Kind, alone = false): string {
  const side = alone || !canTurn(b) ? undefined : b.side, key = `${b.symbol} ${b.w} ${b.h} ${side ?? ''}${b.slant ? '+' : ''}`;
  let svg = made.get(key);
  if (!svg) {
    const p = blockPaths({ symbol: b.symbol, w: b.w, h: b.h }), shaped = cellsOf({ ...b, x: 0, y: 0 }).length < b.w * b.h, thin = 0.075 + 0.015 * Math.min(b.w, b.h);
    // Where it fires: a small arrow at that edge, or at the corner between.
    const right = side === 'right', x = right ? b.w - 0.07 : 0.07, y = b.slant ? 0.07 : b.h / 2, arrow = side ? `<path class="arrow" transform="translate(${x} ${y}) rotate(${turnOf({ side, slant: b.slant })})" d="M-0.22 0.17L0 0L0.22 0.17Z"/>` : '';
    svg = `<svg viewBox="0 0 ${b.w} ${b.h}" aria-hidden="true">${shaped ? `<path class="cells" d="${cellsPath(b)}"/>` : ''}<path d="${isEmpty(b) ? '' : p.symbol}" stroke-width="${thin}"/><path d="${p.dots}" stroke-width="${thin * 1.4}"/>${arrow}</svg>`;
    made.set(key, svg);
  }
  return svg;
}
export const isShapedBox = (b: Kind) => cellsOf({ ...b, x: 0, y: 0 }).length < b.w * b.h;
