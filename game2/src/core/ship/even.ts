/**
 * Makes both sides of a hull the same where they were clearly meant to be. Nobody draws two equal curves by hand, but nearly everyone draws the boxes on
 * the squares, so the boxes tell: where every box has its twin across a middle line, the hull was meant to be even there too. That may be the whole ship or
 * only a part, such as the engines. Lines that differ a lot differ on purpose and stay as they were drawn.
 */
import { parseDesign, type Block, type Point, type ShipDesign } from './design.ts';
import { problems } from './problems.ts';
import { mirrorX } from './mirror.ts';

/** Two lines may lie this far apart, in squares, and still be the same line drawn twice. */
const SAME = 1.1;
/** Corners this near belong together. */
const CORNER = 0.9;
/** A point this near to the line between its neighbours is only a tremble. */
const FLAT = 0.13;
/** A line this near to one of the paper's lies on it. */
const SNAP = 0.1;
/** Fewer mirrored squares than this may be chance. */
const LEAST = 4;

/** Rows from `from` to `to` in which the ship is mirrored in `fold`, twice the x of the middle line. */
export type Band = { fold: number; from: number; to: number };
type Side = 'left' | 'right' | null;
type Line = Point[];

const boxKey = (b: Block) => [b.x, b.y, b.w, b.h].join();
const hasTwin = (all: Set<string>, b: Block, fold: number) => all.has(boxKey({ ...b, x: fold - b.x - b.w }));

/** The best middle line for some boxes, by the squares of pairs across it. */
function bestFold(blocks: Block[]): number | null {
  const votes = new Map<number, number>();
  for (const a of blocks) for (const b of blocks) if (a.x < b.x && a.y === b.y && a.w === b.w && a.h === b.h) { const f = a.x + b.x + a.w; votes.set(f, (votes.get(f) ?? 0) + 2 * a.w * a.h); }
  // A box in the middle is no pair, but it speaks for its own middle.
  for (const b of blocks) { const f = 2 * b.x + b.w; if (votes.has(f)) votes.set(f, votes.get(f)! + b.w * b.h); }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= LEAST ? best[0] : null;
}

/** The parts of the ship in which every box has its twin, from the top down. */
export function evenBands(blocks: readonly Block[]): Band[] {
  const all = new Set(blocks.map(boxKey)), top = Math.min(...blocks.map((b) => b.y)), low = Math.max(...blocks.map((b) => b.y + b.h)), folds = new Map<number, number>();
  const at = (y: number) => blocks.filter((b) => b.y <= y && y < b.y + b.h), rows = Array.from({ length: low - top }, (_, i) => top + i);
  // The middle line of the most boxes first. What doesn't follow it may have another one.
  for (let left = [...blocks]; left.length;) {
    const fold = bestFold(left);
    if (fold === null) break;
    const mine = rows.filter((y) => !folds.has(y) && at(y).length > 0 && at(y).every((b) => hasTwin(all, b, fold)));
    if (!mine.length) break;
    for (const y of mine) folds.set(y, fold);
    left = left.filter((b) => !mine.some((y) => b.y <= y && y < b.y + b.h));
  }
  const bands: Band[] = [];
  for (const y of rows) {
    const fold = folds.get(y), last = bands.at(-1), gap = !at(y).length;
    if (last?.to === y && (gap || fold === last.fold)) last.to = y + 1;
    else if (fold !== undefined) bands.push({ fold, from: y, to: y + 1 });
  }
  const strong = bands.filter((v) => blocks.reduce((n, b) => n + (b.y < v.to && b.y + b.h > v.from && 2 * b.x + b.w !== v.fold ? b.w * b.h : 0), 0) >= LEAST);
  // Nothing says otherwise about the hull in front of the first box and behind the last one.
  return strong.map((v) => ({ ...v, from: v.from === top ? -Infinity : v.from, to: v.to === low ? Infinity : v.to }));
}

const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The place on a line nearest to a point: how far away, and how far along, as segment number plus share. */
function nearest(line: Line, p: Point): { far: number; along: number; at: Point } {
  let best = { far: Infinity, along: 0, at: line[0] };
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))), at = between(a, b, t), d = far(at, p);
    if (d < best.far) best = { far: d, along: i + t, at };
  }
  return best;
}
/** A hull that nearly follows a line of the paper was meant to follow it. Anywhere else it stays where it was drawn, to the hundredth that a ship is saved with. */
const onto = (v: number): number => (Math.abs(v - Math.round(v)) <= SNAP ? Math.round(v) : Math.round(v * 100) / 100);
/** Leaves out points that hardly bend the line. The ends stay. */
function simple(line: Line): Line {
  if (line.length < 3) return line;
  const ends: Line = [line[0], line.at(-1)!], [most, i] = line.reduce(([m, k], p, j) => { const d = nearest(ends, p).far; return d > m ? [d, j] : [m, k]; }, [0, 0]);
  return most <= FLAT ? ends : [...simple(line.slice(0, i + 1)).slice(0, -1), ...simple(line.slice(i))];
}
/** The line halfway between two lines that run the same way, or null when they are too different. Corners meet corners, so that they stay sharp. */
function halfway(a: Line, b: Line): Line | null {
  if (far(a[0], b[0]) > SAME || far(a.at(-1)!, b.at(-1)!) > SAME) return null;
  if ([...a.map((p) => nearest(b, p).far), ...b.map((p) => nearest(a, p).far)].some((d) => d > SAME)) return null;
  const out: { along: number; p: Point }[] = [], used = new Set<number>();
  a.forEach((p, i) => {
    const end = i === 0 ? 0 : i === a.length - 1 ? b.length - 1 : -1;
    let k = end;
    if (end < 0) b.forEach((q, j) => { if (j > 0 && j < b.length - 1 && !used.has(j) && far(p, q) < (k < 0 ? CORNER : far(p, b[k]))) k = j; });
    if (k >= 0) used.add(k);
    out.push({ along: i, p: between(p, k >= 0 ? b[k] : nearest(b, p).at, 0.5) });
  });
  b.forEach((q, j) => { if (!used.has(j)) { const n = nearest(a, q); out.push({ along: n.along, p: between(q, n.at, 0.5) }); } });
  return simple(out.sort((x, y) => x.along - y.along).map((v) => v.p)).map(([x, y]): Point => [onto(x), onto(y)]);
}

const long = (line: Line) => line.slice(1).reduce((n, p, i) => n + far(p, line[i]), 0);
/** Splits off what a line has before and after the stretch it shares with another one, such as the shoulder that only one of two engines sits on. */
function shared(line: Line, other: Line): { head: Line; core: Line; tail: Line } {
  const start = nearest(line, other[0]), end = nearest(line, other.at(-1)!), from = far(line[0], other[0]) > SAME && start.far <= SAME ? start.along : 0, to = far(line.at(-1)!, other.at(-1)!) > SAME && end.far <= SAME ? end.along : line.length - 1;
  if (from >= to) return { head: [], core: line, tail: [] };
  const inside = line.filter((_, i) => i > from && i < to), a = from ? start.at : line[0], b = to < line.length - 1 ? end.at : line.at(-1)!;
  return { head: line.filter((_, i) => i < from), core: [a, ...inside, b], tail: line.filter((_, i) => i > to) };
}

type Run = { side: Side; band: Band | null; line: Line };
/** Cuts an outline where it crosses a middle line or the edge of a band. Neighbouring runs share their end points. */
function cut(outline: Line, bands: Band[]): Run[] {
  const place = (p: Point): { side: Side; band: Band | null } => { const band = bands.find((v) => v.from <= p[1] && p[1] < v.to) ?? null; return { band, side: band && (2 * p[0] < band.fold ? 'left' : 'right') }; };
  const runs: Run[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length], cuts = [0, 1];
    for (const v of bands) {
      for (const y of [v.from, v.to]) if (Number.isFinite(y) && a[1] !== b[1]) cuts.push((y - a[1]) / (b[1] - a[1]));
      if (a[0] !== b[0]) cuts.push((v.fold / 2 - a[0]) / (b[0] - a[0]));
    }
    const stops = [...new Set(cuts)].filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y);
    for (let k = 0; k + 1 < stops.length; k++) {
      const from = between(a, b, stops[k]), to = between(a, b, stops[k + 1]);
      if (far(from, to) < 1e-6) continue;
      const here = place(between(from, to, 0.5)), last = runs.at(-1);
      if (last && last.side === here.side && last.band === here.band) last.line.push(to); else runs.push({ ...here, line: [from, to] });
    }
  });
  // The outline is a ring: its first and last run may be one.
  if (runs.length > 1 && runs[0].side === runs.at(-1)!.side && runs[0].band === runs.at(-1)!.band) { const last = runs.pop()!; runs[0].line = [...last.line.slice(0, -1), ...runs[0].line]; }
  return runs;
}
const flip = (line: Line, fold: number): Line => line.map(([x, y]): Point => [mirrorX(x, fold), y]).reverse();
/** A ring starts at its highest point, so that two rings can be compared like lines. */
function fromTop(ring: Line): Line { const open = far(ring[0], ring.at(-1)!) < 1e-6 ? ring.slice(0, -1) : ring; let k = 0; open.forEach((p, i) => { if (p[1] < open[k][1]) k = i; }); return [...open.slice(k), ...open.slice(0, k), open[k]]; }

/** The boxes without those of a part that stands beside the ship on one side only: it says nothing about the rest. */
function together(d: ShipDesign): readonly Block[] {
  if (d.hull.length < 2) return d.blocks;
  const main = bestFold([...d.blocks]), all = new Set(d.blocks.map(boxKey));
  if (main === null) return d.blocks;
  const home = (b: Block) => d.hull.findIndex((o) => within(o, [b.x + b.w / 2, b.y + b.h / 2])), paired = new Set(d.blocks.filter((b) => hasTwin(all, b, main)).map(home));
  return d.blocks.filter((b) => paired.has(home(b)));
}
const within = (o: readonly Point[], [x, y]: Point) => o.reduce((is, [ax, ay], i) => { const [bx, by] = o[(i + 1) % o.length]; return ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax) ? !is : is; }, false);

/** The ship with even sides, or null when there is nothing to make even or nothing would change. Its boxes stay where they are. */
export function evenSides(d: ShipDesign): ShipDesign | null {
  if (!d.blocks.length) return null;
  const bands = evenBands(together(d)), cuts = d.hull.map((o) => cut(o.map(([x, y]): Point => [x, y]), bands)), done = new Set<Run>();
  let any = false;
  for (const runs of cuts) for (const l of runs) {
    if (l.side !== 'left') continue;
    const fold = l.band!.fold, ring = runs.length === 1, own = ring ? fromTop(l.line) : l.line;
    let best: { r: Run; mine: Line; theirs: Line } | null = null, least = Infinity;
    for (const [k, others] of cuts.entries()) for (const r of others) {
      if (r.side !== 'right' || r.band !== l.band || done.has(r) || (others.length === 1) !== ring || (ring && cuts[k] === runs)) continue;
      const back = ring ? fromTop(flip(r.line, fold)) : flip(r.line, fold), whole = { head: [], tail: [] }, a = ring ? { ...whole, core: own } : shared(own, back), b = ring ? { ...whole, core: back } : shared(back, a.core);
      const line = Math.min(long(a.core) / long(own), long(b.core) / long(back)) < 0.5 ? null : halfway(a.core, b.core), off = far(a.core[0], b.core[0]) + far(a.core.at(-1)!, b.core.at(-1)!);
      if (!line || off >= least) continue;
      // Ends in the middle meet their own mirror image there.
      if (!ring) for (const e of [0, line.length - 1]) if (Math.abs(2 * own[e ? own.length - 1 : 0][0] - fold) < 1e-6) line[e] = [fold / 2, line[e][1]];
      best = { r, mine: [...a.head, ...line, ...a.tail], theirs: flip([...b.head, ...line, ...b.tail], fold) }; least = off;
    }
    if (!best) continue;
    l.line = best.mine; best.r.line = best.theirs; done.add(l).add(best.r); any = true;
  }
  if (!any) return null;
  const hull = cuts.map((runs) => tidy(runs.flatMap((r) => (done.has(r) ? r.line : runs.length === 1 ? r.line.slice(0, -1) : r.line.slice(1, -1)))));
  let even: ShipDesign;
  // The same check that every ship has to pass. A hull that would break it stays as it was drawn.
  try { even = parseDesign({ ...d, hull }); } catch { return null; }
  if (JSON.stringify(even.hull) === JSON.stringify(d.hull) || problems(even).filter((p) => p.level === 'error').length > problems(d).filter((p) => p.level === 'error').length) return null;
  return even;
}
/** Leaves out double points, and points in the middle of a straight line. */
function tidy(ring: Line): Line {
  const once = ring.filter((p, i) => far(p, ring[(i + ring.length - 1) % ring.length]) > 1e-6);
  return once.filter((p, i) => { const a = once[(i + once.length - 1) % once.length], b = once[(i + 1) % once.length]; return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) > 1e-6; });
}
