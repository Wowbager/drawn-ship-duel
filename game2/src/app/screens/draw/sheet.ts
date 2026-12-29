/** Squared paper to draw on, with a cheat sheet below it. The scanner only trusts the squared part, so it never reads the rest. */
import { SYMBOLS, type SymbolId } from '../../../core/ship/design.ts';
import type { Source } from '../../../core/ship/modifiers.ts';
import { symbolStrokes } from '../../../paper/index.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';
import type { Key } from './sheet-key.ts';

/**
 * Millimetres. A4, which also prints whole on Letter when scaled to fit. The squares are large because a photo of the whole page has to show them:
 * at 5 mm the scanner lost most small ships, at 8 mm it reads them. On bought paper with 5 mm squares, 2 by 2 of them are one square of the ship. The largest ready ship is 15 squares wide. server/tests/test_sheet.py uses the same numbers.
 */
const SHEET = { w: 210, h: 297, square: 8, x: 13, y: 17, columns: 23, rows: 23 };
/** Everything is paler and thinner than a pen. The rust is the game's, for corners and numbers only. */
const LINE = '#8f9aa6', INK = '#7c858f', KEY = '#98a0a9', RUST = '#c98f6c', PER_ROW = 11, LOW = 291;

/** A few open strokes for each way to earn a modifier, in a field of 9 by 7. Nothing here may close: the scanner takes closed boxes for parts. */
const DRAWN: Record<Source, string> = {
  apart: 'M1 1.5v4M8 1.5v4M2.6 3.5h3.8M3.4 2.7l-.8.8.8.8M5.6 2.7l.8.8-.8.8',
  arms: 'M4.5 1.2v4.6M4.5 3.2L1.6 4.6M4.5 3.2l2.9 1.4M1 4.6v1.8M2 4.8v1.6M7 4.8v1.6M8 4.6v1.8',
  space: 'M1 5.8C.6 2.6 2.6.8 4.5.8S8.4 2.6 8 5.8M4 3.4v1.8M5 3.4v1.8',
  mixed: 'M1.2 1.2h1.4M4.5.8v1.4M6.6 1.5h1.4M1.8 3v1.4M4 3.6h1.4M7.2 3v1.4M1.2 5.8h1.4M4.6 5.2v1.4M6.6 5.9h1.4',
};
const path = (d: string, colour: string, width: number, at = '') => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}"${at && ` transform="${at}"`}/>`;
const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}"${more}>${words}</text>`;
/** In the letters of the game. */
const head = (x: number, y: number, words: string, size = 5) => text(x, y, size, words, ' class="game"');
const icon = (s: SymbolId, x: number, y: number, size: number) => {
  const [w, h] = s === 'shotgun' ? [2 / 3, 1] : s === 'torpedo' ? [1 / 2, 1] : [1, 1];
  return path(symbolStrokes(s).map((l) => `M${l.map(([u, v]) => `${(x + (u - 0.5) * size * w).toFixed(2)} ${(y + v * size * h).toFixed(2)}`).join('L')}`).join(''), KEY, 0.35);
};
/** Bent corners like the windows of the game, never a closed frame. */
const corners = (x: number, y: number, w: number, h: number, l = 5) => path(`M${x} ${y + l}V${y + 1.4}L${x + 1.4} ${y}H${x + l}M${x + w - l} ${y}H${x + w}V${y + l}M${x + w} ${y + h - l}V${y + h - 1.4}L${x + w - 1.4} ${y + h}H${x + w - l}M${x + l} ${y + h}H${x}V${y + h - l}`, RUST, 0.4);
const panel = (x: number, y: number, w: number, h: number, title: string) => corners(x, y, w, h, 4) + head(x + 3, y + 5.8, title) + path(`M${x + 3} ${y + 7.6}H${x + w - 3}`, LINE, 0.15);

/** The symbols with their names and sizes, in as many rows as they need. */
function parts(k: Key, x: number, y: number, wide: number): { svg: string; h: number } {
  const all = [...SYMBOLS.filter((s) => s !== 'empty').flatMap((s) => k.parts.filter((p) => p.symbol === s)), null], step = wide / PER_ROW, ROW = 14.4;
  const svg = all.map((p, i) => {
    const cx = x + step * ((i % PER_ROW) + 0.5), top = y + Math.floor(i / PER_ROW) * ROW, say = (words: string, down: number, more = '') => text(cx, top + down, 2.4, words, ` text-anchor="middle"${more}`);
    // Words only: a drawn example would be the one closed box on the page that the scanner takes for part of a ship.
    if (!p) return say('Empty box:', 3) + say('plain hull', 5.8);
    // Long names go on two lines, and then stand a little higher.
    const name = SYMBOL_NAMES[p.symbol], [a, ...rest] = name.length > 10 ? name.split(' ') : [name], size = p.sizes.length > 3 ? `${p.sizes[0].join('×')} or more` : p.sizes.map((s) => s.join('×')).join(' ');
    return icon(p.symbol, cx, top, 4.8) + say(a, 7.3) + (rest.length ? say(rest.join(' '), 9.7) : '') + text(cx, top + (rest.length ? 12 : 9.7), 2.1, size, ` text-anchor="middle" fill="${RUST}"`);
  }).join('');
  return { svg, h: Math.ceil(all.length / PER_ROW) * ROW };
}
/** Each symbol once, with how many of which size beside it: the largest ships have a dozen kinds of boxes. */
const grouped = (s: Key['ships'][number]) => [...new Set(s.pieces.map((p) => p.symbol))].map((symbol) => ({ symbol, sizes: s.pieces.filter((p) => p.symbol === symbol) }));
const HEAD = 9, SHIP = (s: Key['ships'][number]) => 6.6 + Math.max(2, ...grouped(s).map((g) => g.sizes.length)) * 2.55;
function ships(k: Key, x: number, y: number, w: number): string {
  let top = y + HEAD;
  return k.ships.map((s) => {
    const groups = grouped(s), step = Math.min(16, (w - 6) / groups.length), at = top;
    top += SHIP(s);
    return head(x + 3, at + 3.4, s.name, 4.2) + text(x + w - 3, at + 3.2, 2.5, s.note, ' text-anchor="end"')
      + groups.map((g, i) => { const left = x + 3 + i * step; return icon(g.symbol, left + 2.4, at + 5, 4.6) + g.sizes.map((p, j) => text(left + 5.9, at + 7 + j * 2.55, 2.4, `<tspan fill="${RUST}">${p.n} of</tspan> ${p.w}×${p.h}`)).join(''); }).join('');
  }).join('');
}
const mods = (k: Key, x: number, y: number) => k.mods.map((m, i) => { const top = y + 9.6 + i * 10.2; return path(DRAWN[m.source], KEY, 0.35, `translate(${x + 3} ${top})`) + head(x + 14, top + 3, m.gives, 3.9) + text(x + 14, top + 6.2, 2.2, m.how); }).join('');
const CLASS = (c: Key['classes'][number]) => 4.6 + c.lines.length * 2.9;
function classes(k: Key, x: number, y: number): string {
  let top = y + 9.4;
  return k.classes.map((c) => { const at = top; top += CLASS(c); return head(x + 3, at + 3, c.name, 4.2) + c.lines.map((l, i) => text(x + 3, at + 6 + i * 2.8, 2.2, l)).join(''); }).join('');
}

/** Text only; symbols are thinner and paler than any pen, and none of them sits in a closed box. `font` is the address of the game's letters. */
export function sheetSvg(k: Key, font?: string): string {
  const { w, h, square: s, x, y, columns, rows } = SHEET, right = x + columns * s, low = y + rows * s, wide = right - x;
  const lines = [...Array.from({ length: columns + 1 }, (_, i) => `M${x + i * s} ${y}V${low}`), ...Array.from({ length: rows + 1 }, (_, j) => `M${x} ${y + j * s}H${right}`)].join('');
  const strip = parts(k, x, low + 5, wide), top = low + 5 + strip.h, gap = 3, a = 81, b = 61, c = wide - a - b - 2 * gap;
  // As high as the fullest of the three, and never off the page.
  const sum = (l: readonly number[]) => l.reduce((n, v) => n + v, 0), tall = Math.min(LOW - top, 1 + Math.max(HEAD + sum(k.ships.map(SHIP)), 9.6 + k.mods.length * 10.2, 9.4 + sum(k.classes.map(CLASS))));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"><style>${font ? `@font-face{font-family:Game;src:url(${font})}` : ''}text{font-family:sans-serif}.game{font-family:Game,VT323,monospace}</style><path fill="#fff" d="M0 0h${w}v${h}H0z"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${lines}" stroke="${LINE}" stroke-width=".22"/><g fill="${INK}" stroke="none">`
    + head(x, 11.4, 'Draw your ship', 7) + text(x + 44, 11, 3, 'One symbol in each box. Follow the lines, with a dark pen. Then one line around it all.') + text(right, 11, 3, 'Nose up', ' text-anchor="end"') + path(`M${right - 13.5} 11.6V7.4m-1.5 1.6l1.5-1.6 1.5 1.6`, RUST, 0.4)
    + strip.svg
    + panel(x, top, a, tall, k.title) + ships(k, x, top, a)
    + panel(x + a + gap, top, b, tall, 'Modifiers, one per ship') + mods(k, x + a + gap, top)
    + panel(right - c, top, c, tall, 'Classes') + classes(k, right - c, top)
    + text(x, top + tall + 3.6, 2.2, k.foot)
    + '</g></g></svg>';
}

/** The letters of the game as text inside the sheet, because a picture can't load anything. Without them the sheet still prints. */
const letters = () => import('@fontsource/vt323/files/vt323-latin-400-normal.woff2?inline').then((m: { default: string }) => m.default, () => undefined);

let printed: HTMLIFrameElement | null = null;
/** Opens the print window with just the sheet. */
export async function printSheet(key: Key) {
  const font = await letters();
  const frame = document.createElement('iframe');
  // Not every browser says when printing is over, so the sheet from last time goes now at the latest.
  printed?.remove(); printed = frame;
  frame.style.cssText = 'position:fixed;right:100%;width:210mm;height:297mm;border:0';
  frame.title = 'Squared paper';
  frame.srcdoc = `<!DOCTYPE html><title>Squared paper</title><style>@page{size:A4;margin:0}html,body{margin:0}svg{display:block;width:100vw;height:auto;max-height:100vh}</style>${sheetSvg(key, font)}`;
  frame.addEventListener('load', async () => {
    const w = frame.contentWindow!;
    await w.document.fonts.ready;
    w.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
    w.focus(); w.print();
  }, { once: true });
  document.body.append(frame);
}

/** The same sheet as a picture, for drawing apps. */
async function sheetPicture(key: Key): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([sheetSvg(key, await letters())], { type: 'image/svg+xml' })), img = new Image();
  try {
    img.src = url; await img.decode();
    const c = document.createElement('canvas'), k = 9;
    c.width = SHEET.w * k; c.height = SHEET.h * k;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export async function saveSheet(key: Key) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await sheetPicture(key)); a.download = 'squared-paper.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
