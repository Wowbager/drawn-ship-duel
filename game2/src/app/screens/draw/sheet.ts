/** Squared paper to draw on, with the symbols along the bottom edge. The scanner only trusts the squared part, so it never reads the key. */
import { SYMBOLS } from '../../../core/ship/design.ts';
import { symbolStrokes } from '../../../paper/index.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';

/** Millimetres. A4, which also prints whole on Letter when scaled to fit. */
export const SHEET = { w: 210, h: 297, square: 5, x: 10, y: 17, columns: 38, rows: 49 };
const LINE = '#8f9aa6', KEY = '#98a0a9', PER_ROW = 11;

/** Text only; symbols are thinner and paler than any pen, and none of them sits in a closed box. */
export function sheetSvg(): string {
  const { w, h, square: s, x, y, columns, rows } = SHEET, right = x + columns * s, low = y + rows * s;
  const lines = [...Array.from({ length: columns + 1 }, (_, i) => `M${x + i * s} ${y}V${low}`), ...Array.from({ length: rows + 1 }, (_, j) => `M${x} ${y + j * s}H${right}`)].join('');
  const wide = (right - x) / PER_ROW, icon = 5.6;
  const key = SYMBOLS.map((symbol, i) => {
    const cx = x + wide * ((i % PER_ROW) + 0.5), top = low + 3.5 + Math.floor(i / PER_ROW) * 12.6;
    const label = (words: string, down: number) => `<text x="${cx.toFixed(1)}" y="${top + down}" text-anchor="middle" font-size="2.5">${words}</text>`;
    /** Long names go on two lines. */
    const named = (name: string) => { const [a, ...rest] = name.length > 10 ? name.split(' ') : [name]; return label(a, icon + 2.4) + (rest.length ? label(rest.join(' '), icon + 4.9) : ''); };
    // Words only: a drawn example would be the one closed box on the page that the scanner takes for part of a ship.
    if (symbol === 'empty') return label('Empty box:', icon - 1) + label('plain hull', icon + 1.6);
    const [kw, kh] = symbol === 'shotgun' ? [2 / 3, 1] : symbol === 'torpedo' ? [1 / 2, 1] : [1, 1];
    const d = symbolStrokes(symbol).map((l) => `M${l.map(([u, v]) => `${(cx + (u - 0.5) * icon * kw).toFixed(2)} ${(top + v * icon * kh).toFixed(2)}`).join('L')}`).join('');
    return `<path d="${d}" stroke="${KEY}" stroke-width=".35"/>${named(SYMBOL_NAMES[symbol])}`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"><path fill="#fff" d="M0 0h${w}v${h}H0z"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${lines}" stroke="${LINE}" stroke-width=".22"/><g fill="#7c858f" stroke="none" font-family="sans-serif"><text x="${x}" y="11" font-size="3.4">One symbol in each box. Draw along the lines, with a dark pen.</text><text x="${w / 2 + 38}" y="11" font-size="3.4">Nose up</text></g><path d="M${w / 2 + 34} 12.2V7.2m-1.6 1.8l1.6-1.8 1.6 1.8" stroke="#7c858f" stroke-width=".4"/><g fill="#7c858f" font-family="sans-serif" stroke="none">${key.replace(/<path/g, '<path fill="none"')}</g></g></svg>`;
}

/** Opens the print window with just the sheet. */
export function printSheet() {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:100%;width:210mm;height:297mm;border:0';
  frame.title = 'Squared paper';
  frame.srcdoc = `<!DOCTYPE html><title>Squared paper</title><style>@page{size:A4;margin:0}html,body{margin:0}svg{display:block;width:100vw;height:auto;max-height:100vh}</style>${sheetSvg()}`;
  frame.addEventListener('load', () => {
    const w = frame.contentWindow!;
    w.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
    w.focus(); w.print();
  }, { once: true });
  document.body.append(frame);
}

/** The same sheet as a picture, for drawing apps. */
export async function sheetPicture(): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([sheetSvg()], { type: 'image/svg+xml' })), img = new Image();
  try {
    img.src = url; await img.decode();
    const c = document.createElement('canvas'), k = 9;
    c.width = SHEET.w * k; c.height = SHEET.h * k;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export async function saveSheet() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await sheetPicture()); a.download = 'squared-paper.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
