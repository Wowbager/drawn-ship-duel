/** Living ships behind a screen's windows: a canvas that fills its box, on which ships glow, drift and leave trails. */
import type { ShipDesign } from '../core/ship/design.ts';
import { Flight, type Actor } from '../view/hull/flight.ts';
import type { Coat } from '../view/hull/looks.ts';
import { extent, hull } from './pieces.ts';
import { h, isCalm } from './ui.ts';

/** Where a ship is at a moment. `zoom` is in CSS pixels per square of its drawing. */
export type Part = { key: string; design: ShipDesign; coat?: Coat } & Pick<Actor, 'x' | 'y' | 'angle' | 'zoom' | 'push' | 'alpha' | 'drift'> & { /** The point of the drawing that stands at x, y; the ship's middle when left out. */ middle?: readonly [number, number]; /** Shows the last picture under this key until a new one is painted, for a ship that is being changed. */ keep?: boolean };
/** Says who is on stage at `t` seconds, on a canvas of w by h CSS pixels. */
export type Cast = (t: number, w: number, h: number) => Part[];

/** Paints hulls one after another between frames, so that a screen appears at once. One that can't be painted doesn't hold up the others. */
const queue: (() => void)[] = [];
let busy = false;
function work() { const job = queue.shift(); if (!job) { busy = false; return; } try { job(); } catch (e) { console.error(e); } setTimeout(work, 0); }
const ready = new WeakMap<ShipDesign, Set<string>>();
/** True once the picture is there; `then` runs when it gets there. */
function painted(d: ShipDesign, coat: Coat, scale: number, then: () => void): boolean {
  const key = JSON.stringify([coat, scale]), has = ready.get(d) ?? new Set<string>();
  ready.set(d, has);
  if (has.has(key)) return true;
  if (has.has(`?${key}`)) return false;
  has.add(`?${key}`);
  queue.push(() => { hull(d, coat, scale); has.add(key); then(); });
  if (!busy) { busy = true; setTimeout(work, 0); }
  return false;
}
/** A few fixed sizes, so that a ship isn't painted again for every pixel. */
const sizeFor = (pixels: number) => [8, 14, 20, 32, 48].find((s) => s >= pixels) ?? 60;

/** Draws on top of the ships, in CSS pixels, `dt` seconds after the last time. Not called while nothing moves. */
export type Over = (g: CanvasRenderingContext2D, dt: number) => void;

export function flightDeck(cast: Cast, over?: Over) {
  const el = h('canvas', { class: 'flight', 'aria-hidden': true }), g = el.getContext('2d')!, flight = new Flight();
  let w = 0, tall = 0, dense = 1, t = 0, last = 0, handle = 0, gone = false, soon = 0;
  const kept = new Map<string, Actor['art']>();
  /** Who is in the picture now. */
  let on = new Set<string>();
  const actors = (): Actor[] => cast(t, w, tall).flatMap((p): Actor[] => {
    const coat = p.coat ?? {}, scale = sizeFor(p.zoom * dense), art = painted(p.design, coat, scale, refresh) ? hull(p.design, coat, scale) : p.keep && kept.get(p.key);
    if (!art) return [];
    if (p.keep) kept.set(p.key, art);
    const e = extent(p.design);
    return [{ key: p.key, art, middle: p.middle ?? [e.x, e.y], x: p.x, y: p.y, angle: p.angle, zoom: p.zoom, push: p.push, alpha: p.alpha, drift: p.drift, side: coat.side }];
  });
  const paint = (all: Actor[]) => { on = new Set(all.map((a) => a.key)); g.setTransform(dense, 0, 0, dense, 0, 0); g.clearRect(0, 0, w, tall); flight.paint(g, all); };
  /** One still picture with full trails, for players who want less movement. */
  function still() {
    flight.clear();
    let all: Actor[] = [];
    for (let i = 0; i < 100; i++) { t += 1 / 60; all = actors(); flight.step(1 / 60, all); }
    t -= 100 / 60;
    paint(all);
  }
  function frame(now: number) {
    if (gone) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now; t += dt;
    const all = actors();
    flight.step(dt, all); paint(all); over?.(g, dt);
    handle = requestAnimationFrame(frame);
  }
  /** Something about the ships changed. Needed only while nothing moves. */
  function refresh() {
    if (gone || !w) return;
    if (isCalm()) { cancelAnimationFrame(handle); handle = 0; soon ||= requestAnimationFrame(() => { soon = 0; if (!gone) still(); }); } else if (!handle) { last = 0; handle = requestAnimationFrame(frame); }
  }
  const watcher = new ResizeObserver(() => {
    w = el.clientWidth; tall = el.clientHeight; dense = Math.min(2, devicePixelRatio || 1);
    if (!w || !tall) return;
    el.width = Math.round(w * dense); el.height = Math.round(tall * dense);
    flight.clear(); refresh();
  });
  watcher.observe(el);
  return { el, refresh, /** False while a ship's picture isn't painted yet. */ shown: (key: string) => on.has(key), /** Trails from before belong to another picture. */ clear() { flight.clear(); refresh(); }, stop() { gone = true; cancelAnimationFrame(handle); cancelAnimationFrame(soon); watcher.disconnect(); } };
}

/** Ships of both sides facing each other across the middle, as before a fight. The windows leave the box `area` free. */
export function facing(left: { design: ShipDesign; coat?: Coat }[], right: { design: ShipDesign; coat?: Coat }[], area: { x: number; y: number; w: number; h: number }, t: number): Part[] {
  // One scale for all, so that a large ship looks large.
  const plan = (side: { design: ShipDesign; coat?: Coat }[]) => {
    const rows = side.length <= 3 ? Math.max(1, side.length) : side.length <= 8 ? 4 : 6, columns = Array.from({ length: Math.ceil(side.length / rows) }, (_, c) => side.slice(c * rows, (c + 1) * rows).map((s) => ({ ...s, size: extent(s.design) })));
    const deep = columns.map((c) => Math.max(...c.map((s) => s.size.h)) + 2.2), tall = columns.map((c) => c.reduce((n, s) => n + s.size.w + 1.4, 0));
    return { columns, deep, tall, w: deep.reduce((n, d) => n + d, 0), h: Math.max(1, ...tall) };
  };
  const sides = [plan(left), plan(right)], zoom = Math.min(17, area.h / Math.max(sides[0].h, sides[1].h), area.w / (2 * Math.max(sides[0].w, sides[1].w) + 5));
  return sides.flatMap((p, side) => {
    const dir = side ? 1 : -1;
    let out = area.x + area.w / 2 + dir * Math.min(area.w * 0.09, 5 * zoom);
    return p.columns.flatMap((column, c) => {
      let y = area.y + area.h / 2 - (p.tall[c] * zoom) / 2;
      const x = out + (dir * p.deep[c] * zoom) / 2;
      out += dir * p.deep[c] * zoom;
      return column.map((s, i): Part => {
        const middle = y + ((s.size.w + 1.4) * zoom) / 2;
        y += (s.size.w + 1.4) * zoom;
        return { key: `${side} ${c} ${i}`, design: s.design, coat: { ...s.coat, side: side as 0 | 1 }, x: x + (i % 2 ? dir * zoom : 0), y: middle + Math.sin(t * 0.8 + i * 1.7 + side) * 4, angle: (-dir * Math.PI) / 2, zoom, push: 0.5, drift: [dir * 90, 0] };
      });
    });
  });
}
