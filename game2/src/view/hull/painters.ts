/** Hands hulls to painters in the background, so that no screen stands still while one is painted. Where a page may not have any, they are painted here, one between two frames. */
import { doJob, drawingKey, type HullJob, type HullPicture } from './job.ts';
import type { Answer } from './worker.ts';

type Order = { job: HullJob; first: boolean; drawing: string; done(p: HullPicture): void; failed(e: unknown): void };
type Hand = { worker: Worker; order: Order | null; /** Drawings it has planned already, which is half of the work. */ knows: Set<string> };

/** One core stays free for the game. More painters than this only cost memory. */
const HANDS = Math.max(1, Math.min(3, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));
/** Milliseconds a painter gets to say that it has started. */
const PATIENCE = 6000;
const orders: Order[] = [];
let hands: Hand[] = [], state: 'new' | 'hiring' | 'ready' | 'alone' = 'new', busy = false;

async function hire() {
  state = 'hiring';
  try {
    // Part of the script itself, so that it also works in the game that is one file.
    const { default: Painter } = await import('./worker.ts?worker&inline');
    for (let i = 0; i < HANDS; i++) take(new Painter());
    state = 'ready';
  } catch { if (!hands.length) state = 'alone'; else state = 'ready'; }
  next();
}
function take(worker: Worker) {
  const hand: Hand = { worker, order: null, knows: new Set() };
  const lost = () => {
    clearTimeout(late); worker.terminate();
    if (!hands.includes(hand)) return;
    hands = hands.filter((h) => h !== hand);
    if (hand.order) orders.unshift(hand.order);
    if (!hands.length) state = 'alone';
    next();
  };
  const late = setTimeout(lost, PATIENCE);
  worker.onerror = (e) => { e.preventDefault(); lost(); };
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    clearTimeout(late);
    if (!data) return;
    const { order } = hand;
    hand.order = null;
    if ('picture' in data) order?.done(data.picture); else order?.failed(new Error(data.error));
    next();
  };
  hands.push(hand);
}
function next() {
  if (state === 'alone') { if (!busy && orders.length) { busy = true; setTimeout(alone, 0); } return; }
  for (const hand of hands) {
    if (hand.order || !orders.length) continue;
    // Best one whose plan it knows, unless a fight is waiting.
    const known = orders[0].first ? 0 : orders.findIndex((o) => hand.knows.has(o.drawing)), order = orders.splice(Math.max(0, known), 1)[0];
    hand.order = order; hand.knows.add(order.drawing);
    hand.worker.postMessage(order.job);
  }
}
function alone() {
  const order = orders.shift();
  busy = false;
  if (order) try { order.done(doJob(order.job)); } catch (e) { order.failed(e); }
  next();
}
/** `first` goes before everything that waits. */
export function order(job: HullJob, first: boolean): Promise<HullPicture> {
  return new Promise((done, failed) => {
    const { hull, blocks } = job.design, o: Order = { job: { ...job, design: { hull, blocks } as HullJob['design'] }, first, drawing: drawingKey(job.design), done, failed };
    if (first) orders.unshift(o); else orders.push(o);
    if (state === 'new') void hire(); else next();
  });
}
