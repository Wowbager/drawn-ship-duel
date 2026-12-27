/** What the server says about a photo. Everything is in squares of the straightened page. See docs/architecture.md. */
import type { Box, SymbolId } from '../../../core/ship/design.ts';

export type Found = Box & { symbol: SymbolId | null; side?: 'left' | 'right'; /** 0 to 1. */ sure: number; guesses: SymbolId[] };
export type Scan = { id: string; version: string; columns: number; rows: number; blocks: Found[]; unread: Box[]; blurry: Box[]; small: boolean; sureLimit: number; /** After a close-up: how far everything has moved, because the page grew at the left and the top. */ shift?: { x: number; y: number } };

/** One step of the screen. */
export type View = { el: HTMLElement; leave?: () => void; /** Fills the window, without the desk around it. */ full?: boolean };
