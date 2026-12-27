/**
 * A ship as a short code for links.
 *
 * Byte 0: 1 = plain, 2 = compressed with raw deflate. Later formats take new numbers; these two must stay readable for ever.
 * Then, compressed or not: two bytes of checksum, the name, the blocks (all symbols, all sizes, all x, all y) and the outlines.
 */
import { DesignError, LIMITS, parseDesign, type ShipDesign, type SymbolId } from '../core/ship/design.ts';
import { checksum, fromText, Reader, through, toText, Writer } from './bytes.ts';

/** The number of each symbol in a code. Only ever add to the end. */
const NUMBERS: readonly SymbolId[] = ['reactor', 'antimatter', 'tank', 'armouredTank', 'armour', 'reactiveArmour', 'energyShield', 'shieldGenerator',
  'engine', 'reloader', 'amplifier', 'rangeExtender', 'cannon', 'laser', 'rocket', 'missile', 'area'];
const PLAIN = 1, DEFLATED = 2;
/** Outline points are kept to a hundredth of a square. */
const FINE = 100;
const MOST_CODE = 12_000, MOST_BYTES = 9_000;
const BROKEN = 'This link is broken or was cut off. Ask for it again.';

export async function encodeShip(design: ShipDesign): Promise<string> {
  const d = parseDesign(design), w = new Writer(), name = new TextEncoder().encode(d.name);
  w.count(name.length); name.forEach((b) => w.byte(b));
  w.count(d.blocks.length);
  // One property after the other: that way it compresses better.
  for (const b of d.blocks) w.byte(NUMBERS.indexOf(b.symbol) | (b.side === 'left' ? 32 : b.side === 'right' ? 64 : 0) | (b.weak ? 128 : 0));
  for (const b of d.blocks) w.byte(((b.w - 1) << 4) | (b.h - 1));
  for (const k of ['x', 'y'] as const) { let last = 0; for (const b of d.blocks) { w.signed(b[k] - last); last = b[k]; } }
  w.count(d.hull.length);
  for (const o of d.hull) {
    w.count(o.length);
    let last = [0, 0];
    for (const p of o) { const at = p.map((v) => Math.round(v * FINE)); w.signed(at[0] - last[0]); w.signed(at[1] - last[1]); last = at; }
  }
  const body = Uint8Array.from(w.out), sum = checksum(body), whole = Uint8Array.from([sum >> 8, sum & 255, ...body]);
  const small = typeof CompressionStream === 'undefined' ? null : await through(new CompressionStream('deflate-raw'), whole, Infinity).catch(() => null);
  return toText(small && small.length < whole.length ? Uint8Array.from([DEFLATED, ...small]) : Uint8Array.from([PLAIN, ...whole]));
}

/** Throws DesignError with words for the player, whatever it is given. */
export async function decodeShip(code: string): Promise<ShipDesign> {
  if (code.length > MOST_CODE || !/^[\w-]+$/.test(code)) throw new DesignError(BROKEN);
  let raw: unknown;
  try {
    const all = fromText(code), format = all[0];
    if (format > DEFLATED) throw new DesignError('This link was made with a newer version of the game, or it is broken.');
    if (format !== PLAIN && format !== DEFLATED) throw new DesignError(BROKEN);
    if (format === DEFLATED && typeof DecompressionStream === 'undefined') throw new DesignError('This browser is too old to open ship links. Try another one.');
    const whole = format === PLAIN ? all.subarray(1) : await through(new DecompressionStream('deflate-raw'), all.subarray(1), MOST_BYTES), body = whole.subarray(2);
    if (whole.length < 3 || whole.length > MOST_BYTES || ((whole[0] << 8) | whole[1]) !== checksum(body)) throw new DesignError(BROKEN);
    raw = unpack(new Reader(body));
  } catch (e) {
    throw e instanceof DesignError ? e : new DesignError(BROKEN);
  }
  return parseDesign(raw);
}

/** Gives a version 1 design; parseDesign brings it up to date. */
function unpack(r: Reader): unknown {
  const name = r.text(r.count(LIMITS.name * 4)), many = r.count(LIMITS.blocks);
  const list = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, f);
  const kinds = list(many, () => r.byte()), sizes = list(many, () => r.byte());
  const row = () => { let last = 0; return list(many, () => (last += r.signed(2 * LIMITS.size))); }, xs = row(), ys = row();
  const blocks = kinds.map((k, i) => ({ symbol: NUMBERS[k & 31], w: (sizes[i] >> 4) + 1, h: (sizes[i] & 15) + 1, x: xs[i], y: ys[i], ...(k & 96 && { side: k & 32 ? 'left' : 'right' }), ...(k & 128 && { weak: true }) }));
  const most = 2 * LIMITS.size * FINE, hull = list(r.count(LIMITS.outlines), () => { let x = 0, y = 0; return list(r.count(LIMITS.points), () => [(x += r.signed(most)) / FINE, (y += r.signed(most)) / FINE]); });
  if (!r.done) throw new RangeError('something left over');
  return { version: 1, name, blocks, hull };
}
