/** Pen drawings of ships and symbols as SVG text. No game rules in here. */
import type { Block, ShipDesign, SymbolId } from '../core/ship/design.ts';

export type Frame = { w: number; h: number };
export type PaperOptions = {
  /** Paper squares the picture spans, so several ships can share one scale. Defaults to just the ship. */
  frame?: Frame;
  /** Drawn faintly, such as blocks with symbols not learned yet. */
  faint?: (b: Block) => boolean;
  /** Read out by screen readers. Without it the picture is decoration. */
  label?: string;
};
export type ShipSvg = (d: ShipDesign, o?: PaperOptions) => string;
/** One block in its box, as an icon. */
export type BlockSvg = (b: Pick<Block, 'symbol' | 'w' | 'h' | 'side' | 'slant'>, label?: string) => string;
/** The strokes of one symbol, from 0 to 1 across its box. The scanner's made-up training drawings follow the same shapes. */
export type SymbolStrokes = (s: SymbolId) => [x: number, y: number][][];
