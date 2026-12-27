/** Reading and writing numbers as bytes, and bytes as text that is safe in a link. */
export class Writer {
  readonly out: number[] = [];
  byte(v: number) { this.out.push(v & 255); }
  /** Seven bits at a time: small numbers take one byte. */
  count(v: number) { while (v > 127) { this.byte((v & 127) | 128); v >>>= 7; } this.byte(v); }
  /** With a sign; close to zero is short. */
  signed(v: number) { this.count(v < 0 ? -2 * v - 1 : 2 * v); }
}

/** Every read past the end throws, so a cut-off link can never be taken for a whole one. */
export class Reader {
  private at = 0;
  private readonly from: Uint8Array;
  constructor(from: Uint8Array) { this.from = from; }
  byte(): number { if (this.at >= this.from.length) throw new RangeError('cut off'); return this.from[this.at++]; }
  count(max: number): number {
    let v = 0;
    for (let shift = 0; shift < 21; shift += 7) { const b = this.byte(); v |= (b & 127) << shift; if (b < 128) { if (v > max) break; return v; } }
    throw new RangeError('too much');
  }
  signed(max: number): number { const v = this.count(2 * max + 1); return v & 1 ? -(v + 1) / 2 : v / 2; }
  text(length: number): string { return new TextDecoder().decode(Uint8Array.from({ length }, () => this.byte())); }
  get done() { return this.at === this.from.length; }
}

export const toText = (b: Uint8Array) => btoa(Array.from(b, (v) => String.fromCharCode(v)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromText = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Fletcher's checksum: notices links that lost or changed a character on the way. */
export function checksum(b: Uint8Array): number {
  let x = 1, y = 0;
  for (const v of b) { x = (x + v) % 255; y = (y + x) % 255; }
  return (y << 8) | x;
}

/** Pushes bytes through a stream, but stops as soon as more than `limit` come out. */
export async function through(stream: { readable: ReadableStream; writable: WritableStream }, input: Uint8Array, limit: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  // Failures show up on the reading side; these only keep them from being reported twice.
  writer.write(input).catch(() => {}); writer.close().catch(() => {});
  const parts: Uint8Array[] = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > limit) { reader.cancel().catch(() => {}); throw new RangeError('too much'); }
    parts.push(value);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
