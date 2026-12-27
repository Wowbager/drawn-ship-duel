/** Ships as links, QR codes and files. */
import qrcode from 'qrcode-generator';

export { decodeShip, encodeShip } from './code.ts';
export { readShipFile, saveShipFile } from './files.ts';

/** `base` is the address of the game; anything after a # in it is dropped. */
export const shipLink = (code: string, base: string): string => `${base.replace(/[?#].*$/s, '').replace(/\/(index\.html)?$/, '')}/#/ship/${code}`;

/** Codes with more squares than this are too fine for a phone camera on a normal screen. */
const MOST_SQUARES = 129;
/** Null when the text is too long to scan comfortably. Black on white, because some cameras need that. */
export function qrSvg(text: string): string | null {
  const qr = qrcode(0, 'L');
  try { qr.addData(text, 'Byte'); qr.make(); } catch { return null; }
  const n = qr.getModuleCount(), edge = 4;
  if (n > MOST_SQUARES) return null;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) { let k = 1; while (x + k < n && qr.isDark(y, x + k)) k++; d += `M${x} ${y}h${k}v1h-${k}z`; x += k; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-edge} ${-edge} ${n + 2 * edge} ${n + 2 * edge}" role="img" aria-label="QR code" shape-rendering="crispEdges"><path fill="#fff" d="M${-edge} ${-edge}h${n + 2 * edge}v${n + 2 * edge}h-${n + 2 * edge}z"/><path fill="#000" d="${d}"/></svg>`;
}
