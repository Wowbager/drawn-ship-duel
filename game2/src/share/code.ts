/**
 * A ship as a short code for links.
 *
 * Byte 0: 3 = plain, 4 = compressed with raw deflate. 1 and 2 were the same for ships of version 1. Later formats take new numbers; all of these must stay readable for ever.
 * Then, compressed or not: two bytes of checksum, the name, the blocks (all symbols, all sizes, all x, all y) and the outlines.
 */
import { DesignError, LIMITS, parseDesign, type ShipDesign, type SymbolId } from '../core/ship/design.ts';
import { checksum, fromText, Reader, through, toText, Writer } from './bytes.ts';

/** The number of each symbol in a code. Only ever add to the end. 'antimatter' is gone from the game, but keeps its number so that old links open. */
const NUMBERS: readonly (SymbolId | 'antimatter')[] = ['reactor', 'antimatter', 'tank', 'armouredTank', 'armour', 'reactiveArmour', 'energyShield', 'shieldGenerator',
  'engine', 'reloader', 'amplifier', 'rangeExtender', 'cannon', 'laser', 'rocket', 'missile', 'area', 'empty', 'shotgun', 'torpedo', 'aimingUnit'];
const OLD_PLAIN = 1, OLD_DEFLATED = 2, PLAIN = 3, DEFLATED = 4;
/** The upper three bits of a block: which way it points, or that it is the weak version, which never points anywhere. */
const MARKS = [{}, { side: 'left' }, { side: 'right' }, { side: 'left', slant: true }, { side: 'right', slant: true }, { weak: true }] as const, WEAK = 5;
/** Outline points are kept to a hundredth of a square. */
const FINE = 100;
const MOST_CODE = 12_000, MOST_BYTES = 9_000;
const BROKEN = 'This link is broken or was cut off. Ask for it again.';

export async function encodeShip(design: ShipDesign): Promise<string> {
  const d = parseDesign(design), w = new Writer(), name = new TextEncoder().encode(d.name);
  w.count(name.length); name.forEach((b) => w.byte(b));
  w.count(d.blocks.length);
  // One property after the other: that way it compresses better.
  for (const b of d.blocks) w.byte(NUMBERS.indexOf(b.symbol) | ((b.weak ? WEAK : b.side ? (b.side === 'left' ? 1 : 2) + (b.slant ? 2 : 0) : 0) << 5));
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
    if (!Number.isInteger(format) || format < OLD_PLAIN) throw new DesignError(BROKEN);
    const small = format === DEFLATED || format === OLD_DEFLATED;
    if (small && typeof DecompressionStream === 'undefined') throw new DesignError('This browser is too old to open ship links. Try another one.');
    const whole = small ? await through(new DecompressionStream('deflate-raw'), all.subarray(1), MOST_BYTES) : all.subarray(1), body = whole.subarray(2);
    if (whole.length < 3 || whole.length > MOST_BYTES || ((whole[0] << 8) | whole[1]) !== checksum(body)) throw new DesignError(BROKEN);
    raw = unpack(new Reader(body), format <= OLD_DEFLATED ? 1 : 2);
  } catch (e) {
    throw e instanceof DesignError ? e : new DesignError(BROKEN);
  }
  return parseDesign(raw);
}

/** Gives a design of the version the link was made for; parseDesign brings it up to date. */
function unpack(r: Reader, version: 1 | 2): unknown {
  const name = r.text(r.count(LIMITS.name * 4)), many = r.count(LIMITS.blocks);
  const list = <T>(n: number, f: () => T): T[] => Array.from({ length: n }, f);
  const kinds = list(many, () => r.byte()), sizes = list(many, () => r.byte());
  const row = () => { let last = 0; return list(many, () => (last += r.signed(2 * LIMITS.size))); }, xs = row(), ys = row();
  const blocks = kinds.map((k, i) => ({ symbol: NUMBERS[k & 31], w: (sizes[i] >> 4) + 1, h: (sizes[i] & 15) + 1, x: xs[i], y: ys[i], ...(version === 1 ? { ...(k & 96 && { side: k & 32 ? 'left' : 'right' }), ...(k & 128 && { weak: true }) } : MARKS[k >> 5]) }));
  const most = 2 * LIMITS.size * FINE, hull = list(r.count(LIMITS.outlines), () => { let x = 0, y = 0; return list(r.count(LIMITS.points), () => [(x += r.signed(most)) / FINE, (y += r.signed(most)) / FINE]); });
  if (!r.done) throw new RangeError('something left over');
  return { version, name, blocks, hull };
}
