/** The ship in the middle, with its fields and points over it. Turns fingers and mouse into changes. */
import { isEmpty, type Block, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import { flightDeck } from '../../flight.ts';
import { h } from '../../ui.ts';
import { outside } from '../../../core/ship/problems.ts';
import { addPart, blockAt, drawField, drawnBox, leastSize, moveBlock, pullEdge, type Result } from './blocks.ts';
import { armsOf } from '../../../core/ship/arms.ts';
import { modOf } from '../../../core/ship/modifiers.ts';
import { boundsOf, fit, keep, toPaper, toScreen, zoomAt, type Camera, type Room } from './camera.ts';
import type { Desk } from './desk.ts';
import { fieldSvg, nameOf, typeClass } from './field.ts';
import { directionName } from './parts.ts';
import type { Issue } from './issues.ts';
import { insertPoint, lineAt, movePoint, pointAt, snap, type Spot } from './outline.ts';
import { landing, putOn, takeOut, type Load } from './place.ts';

type Point = { x: number; y: number };
type Size = readonly [w: number, h: number];
/** An edge or corner of the chosen field: -1, 0 or 1 across and down. */
type Grip = { sx: number; sy: number };
const GRIPS: readonly Grip[] = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => ({ sx, sy }));
/** What lies under the pointer. A press on the line becomes a new point. */
type Hit = { grip: Grip; under: Hit } | { block: number } | { spot: Spot } | { line: Spot & { on: Point } } | null;
/** Something the player holds in the air, from the list or from a field. */
export type Carry = { move(e: { clientX: number; clientY: number; pointerType?: string }): void; drop(): void; cancel(): void };
type Drag = { kind: 'wait'; hit: Hit } | { kind: 'pan'; from: Camera } | { kind: 'carry'; carry: Carry } | { kind: 'move'; base: ShipDesign; block: number } | { kind: 'point'; base: ShipDesign; spot: Spot } | ({ kind: 'size'; base: ShipDesign; block: number } & Grip) | { kind: 'draw'; base: ShipDesign; from: Point };

/** A finger hides what is under it, so what it holds floats this many pixels above. */
const ABOVE = 46;
/** The grips of the chosen field stand this many pixels outside of it, so that a small field stays visible. */
const OFF = 9;

/** `below` is how many pixels the messages under the ship take up. */
export function createStage(desk: Desk, below: () => number) {
  const { s } = desk, fields = h('div', { class: 'fields', role: 'group', 'aria-label': 'Fields of the ship', 'aria-describedby': 'yard-keys' }), points = h('div', { class: 'points', role: 'group', 'aria-label': 'Points of the hull', 'aria-describedby': 'yard-keys' }), wire = h('div', { class: 'wires', 'aria-hidden': true }), grips = h('div', { class: 'grips', 'aria-hidden': true }, GRIPS.map(({ sx, sy }) => h('i', { class: sx && sy ? 'corner' : '' })));
  const ghost = h('div', { class: 'ghost', hidden: true, 'aria-hidden': true }), whole = h('button', { type: 'button', class: 'button whole', hidden: true, onclick: () => showAll() }, 'Whole ship');
  let room: Room = { w: 0, h: 0 }, cam: Camera = { x: 0, y: 0, z: 20 }, zoomed = false, touched = false, frame = 0, low = 0, limbs = false, issues: Issue[] = [], glow: Block[] = [];
  let shown = s.settled, painting = 0, focus = 0, fits: Set<number> | null = null, fitsKey: unknown[] = [], lands: Block[] = [];

  const deck = flightDeck(() => {
    const tab = desk.tab();
    // The paper point in the middle of the camera stands in the middle of the canvas, so that the hull and its fields always agree.
    return [{ key: 'ship', design: shown, coat: { mods: s.mods }, keep: true, middle: [cam.x, cam.y], x: room.w / 2, y: room.h / 2, angle: 0, zoom: cam.z, push: tab === 'mods' || tab === 'ship' ? 0.7 : 0, alpha: tab === 'shape' ? 0.5 : 1, drift: [0, 130] }];
  });
  const el = h('div', { class: 'stage' }, deck.el, wire, fields, points, grips, whole);

  /** Painting a large hull takes a moment. It waits until nothing is held, or the drag would get stuck. */
  const paint = () => { if (drag || carried) { painting = window.setTimeout(paint, 80); return; } shown = s.settled; deck.refresh(); };
  const redraw = () => { frame ||= requestAnimationFrame(() => { frame = 0; draw(); }); };
  /** Fields where what is held would fit. */
  function targets(): Set<number> | null {
    const symbol = desk.held(), load: Load | null = carried ?? (symbol && { symbol }), d = s.settled;
    if (!load) return (fits = null);
    if (fits && fitsKey[0] === d && fitsKey[1] === s.fold && JSON.stringify(fitsKey[2]) === JSON.stringify(load)) return fits;
    fitsKey = [d, s.fold, load];
    return (fits = new Set(d.blocks.flatMap((_, i) => ('from' in load && load.from === i ? [] : 'design' in putOn(d, load, i, s.fold) ? [i] : []))));
  }
  /** As many buttons as needed. They are kept, so that the focus and a finger on one stay where they are. */
  function count(list: HTMLElement, n: number, make: (i: number) => HTMLElement) {
    while (list.children.length < n) list.append(make(list.children.length));
    if (list.children.length > n) { const had = list.contains(document.activeElement); while (list.children.length > n) list.lastElementChild!.remove(); if (had && !list.contains(document.activeElement)) (list.lastElementChild as HTMLElement | null)?.focus({ preventScroll: true }); }
    return [...list.children] as HTMLElement[];
  }
  const set = (e: HTMLElement, name: string, v: string) => { if (e.getAttribute(name) !== v) e.setAttribute(name, v); };
  const wires = (inside: string) => { const a = toPaper(cam, room, 0, 0); wire.innerHTML = `<svg viewBox="${a.x} ${a.y} ${room.w / cam.z} ${room.h / cam.z}">${inside}</svg>`; };
  /** From the reactors to the tanks in the arms, for whoever is after deep tanks. Tanks that don't count yet get a broken line. */
  function armLines(d: ShipDesign): string {
    const { count, middle, groups } = armsOf(d);
    if (!middle || (!count && s.mods.id !== 'storage')) return '';
    const on = 0.3, dot = ([x, y]: readonly [number, number], look: string) => `<circle class="${look}" cx="${x}" cy="${y}" r="${on}"/>`;
    return `${[...groups].sort((a, b) => Number(a.counts) - Number(b.counts)).filter((g) => Number.isFinite(g.far)).map((g) => { const look = g.counts ? 'arm' : 'arm not'; return `<path class="${look}" d="M${g.way.map((p) => p.join(' ')).join('L')}"/>${dot([g.x, g.y], look)}`; }).join('')}${dot(middle, 'arm')}`;
  }
  function draw() {
    if (!room.w || !room.h) return;
    const d = s.design, tab = desk.tab(), onFields = tab === 'parts' || tab === 'shape', to = tab === 'parts' ? targets() : null, { z } = cam;
    fields.hidden = !onFields; points.hidden = tab !== 'shape'; wire.hidden = !onFields && tab !== 'mods'; whole.hidden = !zoomed;
    const at = onFields && !carried ? gripsAt() : null;
    grips.hidden = !at; at?.forEach((p, i) => { (grips.children[i] as HTMLElement).style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`; });
    if (onFields) {
      const marks = new Map<Block, string>();
      for (const p of [...issues].reverse()) if (p.level !== 'hint') for (const b of p.blocks) marks.set(b, p.level);
      focus = Math.min(focus, d.blocks.length - 1);
      count(fields, d.blocks.length, (i) => h('button', { type: 'button', 'data-field': i, onclick: (e) => { if (!e.detail) press({ block: i }); }, onfocus: () => { focus = i; redraw(); } })).forEach((f, i) => {
        const b = d.blocks[i], at = toScreen(cam, room, b.x, b.y), on = s.block === i, mark = marks.get(b), fires = b.side ? `, fires ${directionName(b)}` : '';
        set(f, 'class', `field ${typeClass(b)}${on ? ' on' : ''}${to ? (to.has(i) ? ' target' : ' no') : ''}${mark ? ` mark ${mark}` : ''}${glow.includes(b) && !to ? ' tipped' : ''}${carried && 'from' in carried && carried.from === i ? ' lifted' : ''}`);
        set(f, 'style', `left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px;width:${(b.w * z).toFixed(1)}px;height:${(b.h * z).toFixed(1)}px`);
        set(f, 'aria-label', `${nameOf(b)}, ${b.w} by ${b.h}${fires}, column ${b.x + 1}, row ${b.y + 1}${to?.has(i) ? '. It fits here' : ''}`);
        set(f, 'aria-pressed', String(on)); set(f, 'tabindex', i === focus ? '0' : '-1');
        const svg = fieldSvg(b); if (f.dataset.of !== svg) { f.dataset.of = svg; f.innerHTML = svg; }
      });
      const box = (b: Block, look: string) => `<path class="${look}" d="${`M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}z`}"/>`, line = tab === 'shape' ? `<path class="hull" d="${d.hull.map((o) => `M${o.map((p) => p.join(' ')).join('L')}Z`).join('')}"/>` : '';
      wires(`${line}${tab === 'shape' ? armLines(d) : ''}${s.ghosts.map((b) => box(b, 'refused')).join('')}${lands.map((b) => box(b, 'lands')).join('')}`);
    } else if (tab === 'mods') wires(armLines(d));
    if (tab === 'shape') {
      const all = d.hull.flatMap((o, outline) => o.map((p, point) => ({ p, spot: { outline, point } }))), now = all.findIndex(({ spot }) => same(spot, s.spot));
      count(points, all.length, (i) => h('button', { type: 'button', onclick: (e) => { if (!e.detail) press({ spot: spots()[i] }); } })).forEach((f, i) => {
        const at = toScreen(cam, room, all[i].p[0], all[i].p[1]);
        set(f, 'class', `point${i === now ? ' on' : ''}`); set(f, 'style', `left:${at.x.toFixed(1)}px;top:${at.y.toFixed(1)}px`);
        set(f, 'aria-label', `Point ${i + 1} of ${all.length}`); set(f, 'aria-pressed', String(i === now)); set(f, 'tabindex', i === Math.max(0, now) ? '0' : '-1');
      });
    }
  }
  const same = (a: Spot | null, b: Spot | null) => !!a && !!b && a.outline === b.outline && a.point === b.point;
  const spots = () => s.design.hull.flatMap((o, outline) => o.map((_, point): Spot => ({ outline, point })));

  // The camera
  const free = () => ({ top: 14, bottom: below() + 12 });
  const look = (c: Camera) => { cam = c; redraw(); deck.refresh(); };
  /** A fully living hull has limbs outside its line, and they should be seen too. */
  const hasLimbs = () => { const m = modOf(s.settled, s.mods); return m?.id === 'regen' && m.level === 3; };
  const around = () => { const b = boundsOf(s.settled), more = hasLimbs() ? 1.7 : 0; return { x0: b.x0 - more, x1: b.x1 + more, y0: b.y0 - more, y1: b.y1 + more }; };
  const showAll = () => { zoomed = false; low = below(); limbs = hasLimbs(); look(fit(around(), { ...room, ...free() })); };
  const watch = new ResizeObserver(() => {
    const w = el.clientWidth, tall = el.clientHeight;
    if (!w || !tall || (w === room.w && tall === room.h)) return;
    room = { w, h: tall }; touched = matchMedia('(pointer: coarse)').matches;
    if (zoomed) look(keep(cam, around(), room)); else showAll();
  });
  watch.observe(el);

  const place = (e: { clientX: number; clientY: number }): Point => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const paper = (p: Point) => toPaper(cam, room, p.x, p.y);
  /** How far off a finger or the mouse may be, in squares. */
  const reach = (touch: number, mouse: number) => (touched ? touch : mouse) / cam.z;

  /** Where the grips of the chosen field are on the screen, or null without one. */
  function gripsAt(): Point[] | null {
    const b = s.block === null ? null : s.design.blocks[s.block];
    if (!b) return null;
    const a = toScreen(cam, room, b.x, b.y), w = b.w * cam.z, tall = b.h * cam.z;
    return GRIPS.map(({ sx, sy }) => ({ x: a.x + (w * (sx + 1)) / 2 + sx * OFF, y: a.y + (tall * (sy + 1)) / 2 + sy * OFF }));
  }
  function gripAt(p: Point): Grip | null {
    const far = gripsAt()?.map((g) => Math.hypot(g.x - p.x, g.y - p.y)) ?? [], least = Math.min(...far);
    return least <= (touched ? 17 : 10) ? GRIPS[far.indexOf(least)] : null;
  }
  /** The free square of hull under a point, where a new field can begin. */
  function freeAt(p: Point): Point | null {
    const at = paper(p), x = Math.floor(at.x), y = Math.floor(at.y), d = s.settled, on = blockAt(d, at.x, at.y);
    return (on === null || isEmpty(d.blocks[on])) && !outside(d, { symbol: 'empty', x, y, w: 1, h: 1 }).length ? { x, y } : null;
  }
  function hitAt(p: Point): Hit { const grip = desk.tab() === 'parts' || desk.tab() === 'shape' ? gripAt(p) : null, under = fieldAt(p); return grip ? { grip, under } : under; }
  function fieldAt(p: Point): Hit {
    const at = paper(p), d = s.settled, tab = desk.tab();
    if (tab === 'parts') { const i = blockAt(d, at.x, at.y, reach(14, 1), s.block); return i === null ? null : { block: i }; }
    if (tab !== 'shape') return null;
    const inside = blockAt(d, at.x, at.y), spot = pointAt(d, at.x, at.y, reach(26, 13), s.spot), far = (x: number, y: number) => Math.hypot(at.x - x, at.y - y);
    if (spot) {
      const [x, y] = d.hull[spot.outline][spot.point], b = inside === null ? null : d.blocks[inside];
      // Points lie over the corners of fields. In the middle of a small field, a finger means the field.
      if (!b || far(x, y) * cam.z < 9 || far(x, y) < far(b.x + b.w / 2, b.y + b.h / 2)) return { spot };
    }
    if (inside !== null) return { block: inside };
    const line = lineAt(d, at.x, at.y, reach(18, 11));
    if (line) return { line };
    const near = blockAt(d, at.x, at.y, reach(12, 0));
    return near === null ? null : { block: near };
  }
  /** A press without a drag, with the pointer or the keyboard. */
  function press(hit: Hit) {
    const d = s.settled, held = desk.held();
    // A grip that isn't pulled is only in the way.
    if (hit && 'grip' in hit) { press(hit.under); return; }
    if (!hit && held && freeAt(start)) { if (desk.run(addPart(d, held, paper(start), s.fold))) desk.hold(null); return; }
    if (!hit) { desk.hold(null); if (s.picked) s.pick(null); return; }
    if ('spot' in hit) { s.pick(same(hit.spot, s.spot) ? null : { spot: hit.spot }); return; }
    if ('line' in hit) { desk.run(insertPoint(d, hit.line, hit.line.on.x, hit.line.on.y, s.fold)); return; }
    if (held && desk.tab() === 'parts') { if (desk.run(putOn(d, { symbol: held }, hit.block, s.fold))) desk.hold(null); return; }
    s.pick(hit.block === s.block ? null : { block: hit.block });
  }

  /** A new empty field on its way to the ship. */
  function carryNew([w, tall]: Size): Carry {
    stopCarry?.();
    const end = () => { stopCarry = null; ghost.hidden = true; };
    let at: Point | null = null;
    stopCarry = end;
    ghost.className = 'ghost new'; ghost.innerHTML = ''; ghost.style.width = `${w * cam.z}px`; ghost.style.height = `${tall * cam.z}px`;
    return {
      move(e) {
        if (stopCarry !== end) return;
        const y = e.clientY - (e.pointerType === 'touch' ? ABOVE : 0), p = place({ clientX: e.clientX, clientY: y });
        ghost.hidden = false; ghost.style.transform = `translate(${e.clientX}px, ${y}px) translate(-50%, -50%)`;
        at = p.x >= 0 && p.y >= 0 && p.x <= room.w && p.y <= room.h ? paper(p) : null;
      },
      drop() { if (stopCarry !== end) return; end(); if (at) desk.run(addPart(s.settled, 'empty', at, s.fold, [w, tall])); },
      cancel() { if (stopCarry === end) end(); },
    };
  }
  // Carrying a part through the air
  let carried: Load | null = null, stopCarry: (() => void) | null = null;
  function carry(load: Load | { size: Size }): Carry {
    if ('size' in load) return carryNew(load.size);
    stopCarry?.();
    const d = s.settled, b = 'from' in load ? d.blocks[load.from] : null, [w, tall] = b ? [b.w, b.h] : leastSize((load as { symbol: SymbolId }).symbol), what = b ?? { symbol: (load as { symbol: SymbolId }).symbol, w, h: tall };
    carried = load; if (s.picked) s.pick(null);
    ghost.className = `ghost ${typeClass(what)}`; ghost.innerHTML = fieldSvg(what); ghost.style.width = `${w * cam.z}px`; ghost.style.height = `${tall * cam.z}px`;
    let over: number | null = null, onShip = false, said = '', spot = '', result: Result | null = null;
    /** On free hull a new part gets the smallest field it works on, and one from the ship brings its field along. */
    const onHull = (at: Point): Result => (b && 'from' in load ? moveBlock(d, load.from, Math.round(at.x - w / 2) - b.x, Math.round(at.y - tall / 2) - b.y, s.fold) : addPart(d, (load as { symbol: SymbolId }).symbol, at, s.fold));
    const end = () => { carried = null; stopCarry = null; lands = []; ghost.hidden = true; redraw(); };
    stopCarry = end;
    redraw();
    return {
      move(e) {
        if (stopCarry !== end) return;
        const y = e.clientY - (e.pointerType === 'touch' ? ABOVE : 0), p = place({ clientX: e.clientX, clientY: y }), at = paper(p);
        ghost.hidden = false; ghost.style.transform = `translate(${e.clientX}px, ${y}px) translate(-50%, -50%)`;
        onShip = p.x >= 0 && p.y >= 0 && p.x <= room.w && p.y <= room.h;
        const now = onShip ? blockAt(d, at.x, at.y, reach(12, 3)) : null;
        const bare = onShip && now === null && freeAt(p), here = bare ? `${bare.x} ${bare.y}` : String(now);
        if (here === spot) return;
        spot = here; over = now;
        const r = result = bare ? onHull(at) : over === null || ('from' in load && load.from === over) ? null : putOn(d, load, over, s.fold);
        lands = r ? landing(d, r) : [];
        said = r && 'why' in r ? r.why : ''; desk.say(said);
        redraw();
      },
      drop() {
        if (stopCarry !== end) return;
        end();
        if (result) desk.run(result);
        else if (over === null && 'from' in load) desk.run(takeOut(d, load.from, s.fold));
        else if (over === null && onShip) desk.say('There is no hull there. Pull the hull larger under Shape.');
      },
      cancel() { if (stopCarry === end) { end(); desk.say(''); } },
    };
  }

  const pointers = new Map<number, Point>();
  let drag: Drag | null = null, start: Point = { x: 0, y: 0 }, pinch: { far: number; mid: Point } | null = null;
  const inside = (p: Point, b: Block) => { const at = paper(p); return at.x >= b.x && at.y >= b.y && at.x < b.x + b.w && at.y < b.y + b.h; };
  /** Decides what a drag that began at `start` takes hold of. */
  function grab(hit: Hit): Drag {
    const base = s.settled, tab = desk.tab();
    if (hit && 'grip' in hit && s.block !== null) return { kind: 'size', base, block: s.block, ...hit.grip };
    // Next to a field a finger may still mean the free hull beside it.
    const free = tab === 'parts' || (tab === 'shape' && !hit) ? freeAt(start) : null;
    if (free && !(hit && 'block' in hit && !isEmpty(base.blocks[hit.block]) && inside(start, base.blocks[hit.block]))) return { kind: 'draw', base, from: free };
    if (hit && 'block' in hit && tab === 'parts' && !isEmpty(base.blocks[hit.block])) { desk.hold(null); return { kind: 'carry', carry: carry({ from: hit.block }) }; }
    if (hit && tab === 'shape') {
      if ('block' in hit) return { kind: 'move', base, block: hit.block };
      if ('spot' in hit) return { kind: 'point', base, spot: hit.spot };
      if (!('line' in hit)) return { kind: 'pan', from: cam };
      const r = insertPoint(base, hit.line, hit.line.on.x, hit.line.on.y, s.fold);
      if ('design' in r && r.at) return { kind: 'point', base: r.design, spot: r.at };
    }
    return { kind: 'pan', from: cam };
  }
  function follow(e: PointerEvent, p: Point) {
    if (!drag || drag.kind === 'wait') return;
    const dx = (p.x - start.x) / cam.z, dy = (p.y - start.y) / cam.z;
    if (drag.kind === 'pan') { if (zoomed) look(keep({ ...drag.from, x: drag.from.x - dx, y: drag.from.y - dy }, around(), room)); return; }
    if (drag.kind === 'carry') { drag.carry.move(e); return; }
    if (drag.kind === 'size' || drag.kind === 'draw') {
      const at = paper(p), r = drag.kind === 'size' ? pullEdge(drag.base, drag.block, drag.sx, drag.sy, dx, dy, s.fold) : drawField(drag.base, drawnBox(drag.from, { x: Math.floor(at.x), y: Math.floor(at.y) }, s.fold), desk.held() ?? 'empty', s.fold);
      s.preview(r); desk.say('why' in r ? r.why : '');
      return;
    }
    const r = drag.kind === 'move' ? moveBlock(drag.base, drag.block, Math.round(dx), Math.round(dy), s.fold) : (([x, y]) => movePoint(drag.base, drag.spot, snap(x + dx), snap(y + dy), s.fold))(drag.base.hull[drag.spot.outline][drag.spot.point]);
    s.preview(r); desk.say('why' in r ? r.why : '');
  }
  function stop() { const was = drag; drag = null; if (was?.kind === 'carry') was.carry.cancel(); else if (was && was.kind !== 'wait' && was.kind !== 'pan') { s.cancel(); desk.say(''); } }
  const between = () => { const [a, b] = [...pointers.values()]; return { far: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };

  el.addEventListener('pointerdown', (e) => {
    if (e.button || (e.target as Element).closest('.whole')) return;
    touched = e.pointerType === 'touch';
    const p = place(e);
    pointers.set(e.pointerId, p);
    el.setPointerCapture(e.pointerId);
    if (pointers.size === 1) { start = p; drag = { kind: 'wait', hit: hitAt(p) }; }
    // A second finger means zooming: whatever the first one was doing is taken back.
    else if (pointers.size === 2) { stop(); pinch = between(); }
  });
  el.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) { if (e.pointerType === 'mouse') { const g = desk.tab() === 'parts' || desk.tab() === 'shape' ? gripAt(place(e)) : null; el.dataset.grip = !g ? '' : g.sx && g.sy ? (g.sx === g.sy ? 'nwse' : 'nesw') : g.sx ? 'ew' : 'ns'; } return; }
    const p = place(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const now = between();
      zoomed = true;
      look(zoomAt({ ...cam, x: cam.x - (now.mid.x - pinch.mid.x) / cam.z, y: cam.y - (now.mid.y - pinch.mid.y) / cam.z }, room, now.mid.x, now.mid.y, now.far / pinch.far, around()));
      pinch = now;
      return;
    }
    if (!drag) return;
    if (drag.kind === 'wait') { if (Math.hypot(p.x - start.x, p.y - start.y) < (touched ? 9 : 5)) return; drag = grab(drag.hit); }
    follow(e, p);
  });
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pinch) { if (!pointers.size) { pinch = null; if (cam.z <= fit(around(), { ...room, ...free() }).z * 1.05) showAll(); } return; }
    const was = drag;
    if (e.type !== 'pointerup') { stop(); return; }
    drag = null;
    if (was?.kind === 'wait') press(was.hit);
    else if (was?.kind === 'carry') was.carry.drop();
    else if (was?.kind === 'draw') { const why = s.drop(); if (!why && s.block !== null) desk.hold(null); if (why) desk.say(why); }
    else if (was?.kind === 'move' || was?.kind === 'point' || was?.kind === 'size') { const why = s.drop(); desk.say(why ?? ''); }
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, up);
  // Two fingers on a touchpad arrive as a wheel with Ctrl.
  el.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const p = place(e); zoomed = true; look(zoomAt(cam, room, p.x, p.y, Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.01), around())); }, { passive: false });
  // Without this Safari on phones still scrolls or magnifies the page.
  for (const t of ['touchmove', 'gesturestart', 'contextmenu']) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });

  /** The closest field in a direction, for the arrow keys. */
  function stepTo(dx: number, dy: number) {
    const on = document.activeElement, d = s.design;
    if (points.contains(on)) { const n = points.children.length, i = [...points.children].indexOf(on!); (points.children[(i + (dx + dy > 0 ? 1 : -1) + n) % n] as HTMLElement).focus(); return; }
    if (fields.hidden || !d.blocks.length) return;
    const mid = (b: Block) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }), a = mid(d.blocks[focus]);
    let best = -1, least = Infinity;
    d.blocks.forEach((b, i) => { const m = mid(b), along = (m.x - a.x) * dx + (m.y - a.y) * dy, off = Math.abs((m.x - a.x) * dy) + Math.abs((m.y - a.y) * dx), far = along + 2 * off; if (i !== focus && along > 0.2 && far < least) { least = far; best = i; } });
    focusField(fields.contains(on) && best >= 0 ? best : focus);
  }
  const focusField = (i: number) => { focus = i; draw(); (fields.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true }); };

  return {
    /** Fields are hard to hit with a finger at this size. */
    tiny: () => cam.z < 26,
    el, ghost, carry, stepTo, focusField,
    /** True when there was a drag to give up. */
    cancel(): boolean { const had = !!stopCarry || (!!drag && drag.kind !== 'wait'); stop(); stopCarry?.(); return had; },
    /** Draws again on the next refresh of the screen. */
    /** `point` are the fields the player's eye should go to. */
    update(list: Issue[], point: Block[] = []) {
      glow = point;
      issues = list;
      // The ship must not move under a finger that is drawing or pulling. Letting go brings another update.
      if (!zoomed && !drag && !carried && (low !== below() || limbs !== hasLimbs()) && room.h) showAll();
      if (shown !== s.settled) {
        if (!zoomed) showAll();
        clearTimeout(painting); painting = window.setTimeout(paint, 80);
      }
      redraw();
    },
    refresh() { deck.clear(); redraw(); },
    leave() { watch.disconnect(); clearTimeout(painting); cancelAnimationFrame(frame); stopCarry?.(); deck.stop(); },
  };
}
export type Stage = ReturnType<typeof createStage>;
