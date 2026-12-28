/** Squared paper to draw on, with the symbols along the bottom edge. The scanner only trusts the squared part, so it never reads the key. */
import type { Piece } from '../../../core/economy/ideas.ts';
import { SYMBOLS, type SymbolId } from '../../../core/ship/design.ts';
import { symbolStrokes } from '../../../paper/index.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';

/**
 * Millimetres. A4, which also prints whole on Letter when scaled to fit. The squares are large because a photo of the whole page has to show them:
 * at 5 mm the scanner lost most small ships, at 8 mm it reads them. On bought paper with 5 mm squares, 2 by 2 of them can be one square of the ship. The largest ready ship is 15 squares wide. server/tests/test_sheet.py uses the same numbers.
 */
const SHEET = { w: 210, h: 297, square: 8, x: 13, y: 17, columns: 23, rows: 30 };
const LINE = '#8f9aa6', KEY = '#98a0a9', PER_ROW = 11, LIST_ROW = 8;

/** What stands below the squares: the symbols that can be drawn, or the boxes of one ship. All symbols when nothing is said. */
export type Key = { symbols?: readonly SymbolId[]; list?: readonly Piece[]; name?: string };

/** Text only; symbols are thinner and paler than any pen, and none of them sits in a closed box. */
export function sheetSvg(o: Key = {}): string {
  const { w, h, square: s, x, y, columns, rows } = SHEET, right = x + columns * s, low = y + rows * s;
  const lines = [...Array.from({ length: columns + 1 }, (_, i) => `M${x + i * s} ${y}V${low}`), ...Array.from({ length: rows + 1 }, (_, j) => `M${x} ${y + j * s}H${right}`)].join('');
  const icon = 5.6;
  const entries: readonly { symbol: SymbolId; piece?: Piece }[] = o.list?.map((piece) => ({ symbol: piece.symbol, piece })) ?? [...SYMBOLS.filter((s) => s !== 'empty' && (o.symbols?.includes(s) ?? true)), 'empty' as const].map((symbol) => ({ symbol }));
  // Two rows fit. A list has more to say about each box, so it gets more room.
  const perRow = o.list ? Math.max(LIST_ROW, Math.ceil(entries.length / 2)) : PER_ROW, wide = (right - x) / perRow;
  const key = entries.map(({ symbol, piece }, i) => {
    const cx = x + wide * ((i % perRow) + 0.5), top = low + 3.5 + Math.floor(i / perRow) * 12.6;
    const label = (words: string, down: number) => `<text x="${cx.toFixed(1)}" y="${top + down}" text-anchor="middle" font-size="2.5">${words}</text>`;
    /** Long names go on two lines. */
    const named = (name: string) => { const [a, ...rest] = name.length > 10 ? name.split(' ') : [name]; return label(a, icon + 2.4) + (rest.length ? label(rest.join(' '), icon + 4.9) : ''); };
    // Words only: a drawn example would be the one closed box on the page that the scanner takes for part of a ship.
    if (symbol === 'empty') return label('Empty box:', icon - 1) + label('plain hull', icon + 1.6);
    const [kw, kh] = symbol === 'shotgun' ? [2 / 3, 1] : symbol === 'torpedo' ? [1 / 2, 1] : [1, 1];
    const d = symbolStrokes(symbol).map((l) => `M${l.map(([u, v]) => `${(cx + (u - 0.5) * icon * kw).toFixed(2)} ${(top + v * icon * kh).toFixed(2)}`).join('L')}`).join('');
    // How many on its left, how large on its right.
    const count = piece ? `<text x="${(cx - 3.4).toFixed(1)}" y="${top + 3.8}" text-anchor="end" font-size="3">${piece.n} ×</text><text x="${(cx + 3.3).toFixed(1)}" y="${top + 2.4}" font-size="2.1">${piece.w} wide</text><text x="${(cx + 3.3).toFixed(1)}" y="${top + 4.9}" font-size="2.1">${piece.h} high</text>` : '';
    return `<path d="${d}" stroke="${KEY}" stroke-width=".35"/>${count}${named(SYMBOL_NAMES[symbol])}`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"><path fill="#fff" d="M0 0h${w}v${h}H0z"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${lines}" stroke="${LINE}" stroke-width=".22"/><g fill="#7c858f" stroke="none" font-family="sans-serif"><text x="${x}" y="11" font-size="3.4">${o.name ? `${o.name}: one` : 'One'} symbol in each box. Draw along the lines, with a dark pen.</text><text x="${w / 2 + 38}" y="11" font-size="3.4">Nose up</text></g><path d="M${w / 2 + 34} 12.2V7.2m-1.6 1.8l1.6-1.8 1.6 1.8" stroke="#7c858f" stroke-width=".4"/><g fill="#7c858f" font-family="sans-serif" stroke="none">${key.replace(/<path/g, '<path fill="none"')}</g></g></svg>`;
}

let printed: HTMLIFrameElement | null = null;
/** Opens the print window with just the sheet. */
export function printSheet(key?: Key) {
  const frame = document.createElement('iframe');
  // Not every browser says when printing is over, so the sheet from last time goes now at the latest.
  printed?.remove(); printed = frame;
  frame.style.cssText = 'position:fixed;right:100%;width:210mm;height:297mm;border:0';
  frame.title = 'Squared paper';
  frame.srcdoc = `<!DOCTYPE html><title>Squared paper</title><style>@page{size:A4;margin:0}html,body{margin:0}svg{display:block;width:100vw;height:auto;max-height:100vh}</style>${sheetSvg(key)}`;
  frame.addEventListener('load', () => {
    const w = frame.contentWindow!;
    w.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
    w.focus(); w.print();
  }, { once: true });
  document.body.append(frame);
}

/** The same sheet as a picture, for drawing apps. */
async function sheetPicture(key?: Key): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([sheetSvg(key)], { type: 'image/svg+xml' })), img = new Image();
  try {
    img.src = url; await img.decode();
    const c = document.createElement('canvas'), k = 9;
    c.width = SHEET.w * k; c.height = SHEET.h * k;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export async function saveSheet(key?: Key) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await sheetPicture(key)); a.download = 'squared-paper.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
