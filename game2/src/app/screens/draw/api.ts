/** Talks to the server. Phones lose their connection all the time, so everything here tries again before giving up. */
import type { Block, Box, Point } from '../../../core/ship/design.ts';
import type { Found, Scan } from './types.ts';

export class ApiError extends Error {
  /** 0 when there was no answer at all. */
  readonly status: number;
  /** Seconds after which the server wants to be asked again. */
  readonly after: number;
  constructor(text: string, status: number, after = 0) { super(text); this.status = status; this.after = after; }
}
/** The server no longer has what this is about, or not this version of it. */
export const isGone = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 409);
/** Pauses that grow, in milliseconds. */
export const pause = (tries: number, most = 60_000) => Math.min(most, 2000 * 1.7 ** tries);

const sleep = (ms: number, stop?: AbortSignal) => new Promise<void>((done, no) => {
  if (stop?.aborted) { no(stop.reason); return; }
  const t = setTimeout(done, ms);
  stop?.addEventListener('abort', () => { clearTimeout(t); no(stop.reason); }, { once: true });
});
type How = { method?: 'POST' | 'PUT'; json?: unknown; form?: () => FormData; stop?: AbortSignal; /** Milliseconds to keep trying without a connection. */ patience?: number; /** Milliseconds to stand in line while the server is busy. */ queue?: number; /** Milliseconds for one try. */ wait?: number; /** Called when the connection is lost, and with false once it is back. */ lost?: (is: boolean) => void };

async function ask(path: string, how: How = {}): Promise<Response> {
  const start = performance.now();
  let away = false;
  for (let tries = 0; ; tries++) {
    try {
      const time = AbortSignal.timeout(how.wait ?? 25_000), r = await fetch(`api/${path}`, {
        method: how.method ?? (how.json !== undefined || how.form ? 'POST' : 'GET'), signal: how.stop ? AbortSignal.any([time, how.stop]) : time,
        ...(how.form ? { body: how.form() } : how.json !== undefined && { body: JSON.stringify(how.json), headers: { 'content-type': 'application/json' } }),
      });
      // A proxy answers like this while the server starts again.
      if (r.status === 502 || r.status === 504) throw new TypeError('no server');
      if (away) how.lost?.(away = false);
      if (r.ok) return r;
      const say = await r.json().then((v) => v?.detail, () => null);
      const after = Number(r.headers.get('retry-after')) || 0;
      if (after && after <= 5 && performance.now() - start < (how.queue ?? 0)) { await sleep(after * 1000, how.stop); continue; }
      throw new ApiError(typeof say === 'string' ? say : 'Something went wrong. Please try again.', r.status, after);
    } catch (e) {
      if (e instanceof ApiError || how.stop?.aborted) throw e;
      if (performance.now() - start > (how.patience ?? 20_000)) throw new ApiError('No connection to the server. Is it still running, and are you on the same Wi-Fi?', 0);
      how.lost?.(away = true);
      await sleep(Math.min(5000, 600 * 1.6 ** tries), how.stop);
    }
  }
}
const photoForm = (photo: Blob) => () => { const f = new FormData(); f.append('photo', photo, 'photo.jpg'); return f; };
type Quiet = Pick<How, 'stop' | 'lost' | 'patience'>;
const LONG = { wait: 120_000, patience: 45_000, queue: 90_000 }, SHORT = { queue: 10_000 };
/** The page as it is on the screen. */
export type Page = { id: string; version: string };
const on = (p: Page, what: string) => `scans/${p.id}/${what}?v=${p.version}`;

export const readPhoto = async (photo: Blob, how: Quiet): Promise<Scan> => (await ask('scans', { ...LONG, ...how, form: photoForm(photo) })).json();
export const readCloseup = async (p: Page, photo: Blob, how: Quiet): Promise<Scan> => (await ask(on(p, 'closeup'), { ...LONG, ...how, form: photoForm(photo) })).json();
export const turnPage = async (p: Page, how: Quiet): Promise<Scan> => (await ask(on(p, 'turn'), { ...LONG, ...how, method: 'POST' })).json();
/** Reads the page again with one or with 2 by 2 printed squares as a square of the ship. */
export const readSquares = async (p: Page, scale: 1 | 2, how: Quiet): Promise<Scan> => (await ask(on(p, 'squares'), { ...LONG, ...how, json: { scale } })).json();
export const pagePicture = async (p: Page, how: Quiet): Promise<Blob> => (await ask(on(p, 'page.jpg'), how)).blob();
/** The server only knows its own symbols; to it an empty box is just a box. */
const plain = <B extends { symbol?: string }>(b: B) => { if (b.symbol !== 'empty') return b; const { symbol: _, ...box } = b; return box; };
export const boxAt = async (p: Page, at: { x: number; y: number }, taken: (Box & { symbol?: string })[], how: Quiet): Promise<Found> => (await ask(on(p, 'box'), { ...SHORT, ...how, json: { ...at, taken: taken.map(plain) } })).json();
/** Reads boxes again after the player has cut one in two or joined two. */
export const readBoxes = async (p: Page, boxes: Box[], taken: (Box & { symbol?: string })[], how: Quiet): Promise<Found[]> => (await (await ask(on(p, 'boxes'), { ...SHORT, ...how, json: { boxes: boxes.map(({ x, y, w, h }) => ({ x, y, w, h })), taken: taken.map(plain) } })).json()).boxes;
/** Tells the server what the player made of the scan, so that mistakes of the scanner can be found. Nobody waits for it. */
export const sendResult = async (p: Page, blocks: Block[], hull: Point[][]): Promise<void> => { await ask(on(p, 'result'), { method: 'PUT', json: { blocks: blocks.map(({ x, y, w, h, symbol, side, slant }) => ({ x, y, w, h, symbol, ...(side && { side }), ...(slant && { slant }) })), hull } }); };
export const hullAround = async (p: Page, blocks: Block[], how: Quiet): Promise<Point[][]> => (await (await ask(on(p, 'hull'), { ...SHORT, ...how, json: { blocks: blocks.map(plain) } })).json()).hull;

export type Handoff = { id: string; url: string; qr: string };
export const newHandoff = async (how: Quiet): Promise<Handoff> => (await ask('handoffs', { ...how, method: 'POST' })).json();
export const deliver = async (id: string, parcel: unknown, how: Quiet): Promise<void> => { await ask(`handoffs/${encodeURIComponent(id)}`, { ...how, method: 'PUT', json: parcel }); };
/** The next ship after the `seen` that are here already, or null while there is none. */
export async function collect(id: string, seen: number, how: Quiet): Promise<{ parcel: unknown; seen: number } | null> {
  const r = await ask(`handoffs/${id}?seen=${seen}`, how), v = await r.json();
  return v.ship ? { parcel: v, seen: Number(r.headers.get('x-arrived')) || seen + 1 } : null;
}
export { sleep };
