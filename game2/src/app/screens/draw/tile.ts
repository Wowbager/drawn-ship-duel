/** A symbol in light lines on the colour of its field, the way parts look everywhere in the game. */
import { fieldType, type FieldType } from '../../../core/ship/classes.ts';
import { isEmpty, type SymbolId } from '../../../core/ship/design.ts';
import { blockPaths } from '../../../paper/index.ts';
import { h } from '../../ui.ts';

const COLOUR: Record<FieldType, string> = { weapon: 'var(--weapon)', engine: 'var(--engine)', energy: 'var(--energy-field)', defence: 'var(--defence)' };
/** A size each symbol is easy to recognise at. */
export const sizeOf = (s: SymbolId): [number, number] => (s === 'antimatter' ? [3, 3] : s === 'shotgun' ? [2, 3] : s === 'torpedo' ? [1, 2] : [1, 1]);

export function tile(symbol: SymbolId, [w, tall] = sizeOf(symbol), side?: 'left' | 'right'): HTMLElement {
  const b = { symbol, w, h: tall, side }, p = blockPaths(b), empty = isEmpty(b), size = Math.max(w, tall), pen = Math.min(w, tall) > 1 ? 0.12 : 0.09, out = side ? 0.4 : 0, x = side === 'left' ? -out : 0;
  const fill = empty ? 'none' : COLOUR[fieldType(b)], paths = `<path d="${p.symbol}" stroke-width="${pen}"/><path d="${p.dots}" stroke-width="${pen * 1.6}"/>`;
  // Shaped parts and side weapons show their outline; for the others the coloured square says it.
  const whole = symbol === 'antimatter', box = whole ? `<path d="${p.box}" style="fill:${fill}" stroke="none"/>` : `<path d="M0 0h${w}v${tall}H0z" style="fill:${fill}" stroke="none"/>${side || empty ? `<path d="${p.box}" stroke-width="${pen * 0.7}"/>` : ''}`;
  return h('span', { class: 'tile', 'aria-hidden': true, style: { '--w': w / size, '--h': tall / size }, html: `<svg viewBox="${x - 0.05} -0.05 ${w + out + 0.1} ${tall + 0.1}">${box}${paths}</svg>` });
}
