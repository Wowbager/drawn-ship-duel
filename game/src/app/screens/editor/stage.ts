/** The sheet with the ship on it: shows it, and turns fingers, mouse and wheel into changes. */
import type { ShipDesign } from '../../../core/ship/design.ts';
import { partInfo, partOf, type PartId } from '../../../core/ship/parts.ts';
import type { Problem } from '../../../core/ship/problems.ts';
import type { MetalId } from '../../../core/battle/types.ts';
import { renderHull } from '../../../view/hull/index.ts';
import type { SavedShip } from '../../store/types.ts';
import { h } from '../../ui.ts';
import { addAt, blockAt, isDone, moveBlock, resizeBlock, type Result } from './blocks.ts';
import { boundsOf, fit, keep, toPaper, toScreen, zoomAt, type Camera, type Room } from './camera.ts';
import { insertPoint, lineAt, movePoint, pointAt, snap, type Spot } from './outline.ts';
import { drawScene, gripGap, gripsOf } from './scene.ts';
import type { Session } from './session.ts';

const METAL: MetalId = 'blue';
type Point = { x: number; y: number };
type Drag =
  | { kind: 'wait'; pan?: boolean }
  | { kind: 'pan'; from: Camera }
  | { kind: 'move'; base: ShipDesign; block: number }
  | { kind: 'size'; base: ShipDesign; block: number; i: number; j: number }
  | { kind: 'point'; base: ShipDesign; spot: Spot };

export type Stage = {
  el: HTMLElement;
  /** Redraws on the next screen refresh. */
  update(problems: Problem[]): void;
  setFinished(on: boolean): void;
  setPhoto(on: boolean): void;
  /** Shows the whole ship again. */
  fit(): void;
  zoom(by: number): void;
  /** Moves the paper so that the chosen thing is in sight. */
  reveal(): void;
  /** The middle of what is on show, for new blocks. */
  middle(): Point;
  /** A short message over the drawing, where it doesn't cover the tools. */
  say(text: string): void;
  /** Starts pulling a new part out of the list with the mouse. */
  pull(part: PartId, e: PointerEvent): void;
  destroy(): void;
};

export function createStage(s: Session, ship: Pick<SavedShip, 'picture' | 'pictureAt'>): Stage {
  const art = h('div', { class: 'art', 'aria-hidden': true }), svg = h('div', { class: 'drawing' }), tag = h('div', { class: 'tag', 'aria-hidden': true }), loupe = h('div', { class: 'loupe', hidden: true, 'aria-hidden': true }), word = h('p', { class: 'word', role: 'status' });
  const el = h('div', { class: 'stage', tabindex: 0, role: 'application', 'aria-label': 'Ship drawing', 'aria-describedby': 'editor-keys' }, art, svg, tag, loupe, word);
  const url = ship.picture && ship.pictureAt ? URL.createObjectURL(ship.picture) : null;
  let room: Room = { w: 0, h: 0 }, cam: Camera = { x: 0, y: 0, z: 20 }, touched = false, whole = true, finished = false, photo = false, problems: Problem[] = [], frame = 0, hull: { of: ShipDesign; copy: HTMLCanvasElement; x: number; y: number; scale: number } | null = null;
  const pointers = new Map<number, Point>();
  let drag: Drag | null = null, start: Point = { x: 0, y: 0 }, pinch: { far: number; mid: Point } | null = null, finger: Point | null = null;

  let quiet = 0;
  const say = (text: string) => { word.textContent = text; clearTimeout(quiet); quiet = window.setTimeout(() => { word.textContent = ''; }, 2200 + text.length * 45); };
  const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };
  const look = (z: number, plated: boolean) => ({ finished: plated, photo: photo && !finished && url && ship.pictureAt ? { url, ...ship.pictureAt } : null, problems, z, touch: touched });
  function draw() {
    if (!room.w || !room.h) return;
    const a = toPaper(cam, room, 0, 0), { z } = cam;
    // Painting a hull takes a moment, and blocks can't be seen in it, so the drawing comes back while something is moved.
    const plated = finished && !s.dragging && !s.ghosts.length;
    const scene = drawScene(s, look(z, plated));
    const paper = plated ? '' : `<defs><pattern id="editor-squares" width="1" height="1" patternUnits="userSpaceOnUse"><path class="square" d="M0 1V0H1" stroke-width="${1 / z}"/></pattern></defs><rect class="sheet-fill" x="${a.x}" y="${a.y}" width="${room.w / z}" height="${room.h / z}" fill="url(#editor-squares)"/>`;
    svg.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${a.x} ${a.y} ${room.w / z} ${room.h / z}" aria-hidden="true">${paper}${scene}</svg>`;
    el.classList.toggle('finished', plated);
    art.hidden = !plated;
    if (plated) {
      if (!hull || hull.of !== s.design) {
        // The painter shares its canvas with everyone, so this one is a copy.
        const p = renderHull(s.design, METAL, { scale: 24 }), copy = h('canvas', { width: p.canvas.width, height: p.canvas.height });
        copy.getContext('2d')!.drawImage(p.canvas, 0, 0);
        art.replaceChildren(copy); hull = { of: s.design, copy, x: p.x, y: p.y, scale: p.scale };
      }
      const at = toScreen(cam, room, hull.x, hull.y);
      hull.copy.style.transform = `translate(${at.x}px, ${at.y}px) scale(${z / hull.scale})`;
    }
    label(); magnify();
  }
  /** Says what the chosen block is right beside it, because its size decides that. */
  function label() {
    const b = s.block === null ? null : s.design.blocks[s.block];
    tag.hidden = !b;
    if (!b) return;
    const why = s.ghosts.length > 0;
    tag.textContent = why ? 'No room here' : `${partInfo(partOf(b)).name} ${b.w}×${b.h}`;
    tag.classList.toggle('no', why);
    const gap = gripGap(cam.z, touched) * cam.z + 12, top = toScreen(cam, room, b.x + b.w / 2, b.y), bottom = toScreen(cam, room, 0, b.y + b.h), half = tag.offsetWidth / 2, tall = tag.offsetHeight;
    const above = top.y - gap - tall, y = above > 56 ? above : bottom.y + gap;
    tag.style.transform = `translate(${Math.round(Math.max(6, Math.min(room.w - 2 * half - 6, top.x - half)))}px, ${Math.round(Math.max(4, Math.min(room.h - tall - 4, y)))}px)`;
  }
  /** The finger hides what it moves, so a magnified copy appears in the corner away from it. */
  function magnify() {
    const show = touched && !!finger && !!drag && (drag.kind === 'move' || drag.kind === 'size' || drag.kind === 'point');
    loupe.hidden = !show;
    if (!show) return;
    const b = s.block === null ? null : s.design.blocks[s.block], at = s.spot && s.design.hull[s.spot.outline][s.spot.point];
    const mid = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : at ? { x: at[0], y: at[1] } : toPaper(cam, room, finger!.x, finger!.y);
    const span = Math.max(3.4, Math.min(136 / (cam.z * 1.8), 9), b ? Math.max(b.w, b.h) + 2 : 0);
    loupe.classList.toggle('right', finger!.x < room.w / 2);
    loupe.innerHTML = `<svg viewBox="${mid.x - span / 2} ${mid.y - span / 2} ${span} ${span}">${drawScene(s, look(136 / span, false))}</svg>`;
  }

  const move = (c: Camera) => { cam = keep(c, boundsOf(s.settled), room); redraw(); };
  const showAll = () => { whole = true; cam = fit(boundsOf(s.settled), { ...room, top: 46, bottom: 8 }); redraw(); };
  const measure = () => {
    const r = el.getBoundingClientRect();
    if (!r.width || (r.width === room.w && r.height === room.h)) return;
    room = { w: r.width, h: r.height };
    if (whole) showAll(); else move(cam);
  };
  const watch = new ResizeObserver(measure);
  watch.observe(el);

  const place = (e: { clientX: number; clientY: number }): Point => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const paper = (p: Point) => toPaper(cam, room, p.x, p.y);
  /** How far off a finger or the mouse may be, in squares. */
  const reach = (touch: number, mouse: number) => (touched ? touch : mouse) / cam.z;

  /** Decides what a drag that began at `start` takes hold of. The chosen block or point comes first. */
  function grab(): Drag {
    const at = paper(start), base = s.settled;
    if (drag?.kind === 'wait' && drag.pan) return { kind: 'pan', from: cam };
    if (s.tool === 'outline') {
      const spot = pointAt(base, at.x, at.y, reach(26, 12), s.spot);
      if (spot) return { kind: 'point', base, spot };
      const line = lineAt(base, at.x, at.y, reach(18, 8));
      if (line) { const r = insertPoint(base, line, line.on.x, line.on.y, s.fold); if ('design' in r && r.at) return { kind: 'point', base: r.design, spot: r.at }; }
      return { kind: 'pan', from: cam };
    }
    if (s.block !== null) {
      const b = base.blocks[s.block], over = blockAt(base, at.x, at.y) === s.block, grips = gripsOf(b, gripGap(cam.z, touched)).map((g) => ({ ...g, far: Math.hypot(g.x - at.x, g.y - at.y) })).sort((p, q) => p.far - q.far);
      if (!over && grips[0].far < reach(22, 11)) return { kind: 'size', base, block: s.block, i: grips[0].i, j: grips[0].j };
    }
    const block = blockAt(base, at.x, at.y, reach(20, 2), s.block);
    if (block === null) return { kind: 'pan', from: cam };
    // Close to the chosen block still means the chosen block, even over a neighbour: small blocks are hard to hit.
    const mine = s.block !== null && blockAt({ ...base, blocks: [base.blocks[s.block]] }, at.x, at.y, reach(12, 0)) === 0;
    return { kind: 'move', base, block: mine ? s.block! : block };
  }
  function follow(p: Point) {
    if (!drag || drag.kind === 'wait') return;
    const at = paper(p), from = paper(start);
    if (drag.kind === 'pan') { whole = false; move({ ...drag.from, x: drag.from.x - (p.x - start.x) / cam.z, y: drag.from.y - (p.y - start.y) / cam.z }); }
    else if (drag.kind === 'move') s.preview(moveBlock(drag.base, drag.block, Math.round(at.x - from.x), Math.round(at.y - from.y), s.fold));
    else if (drag.kind === 'size') {
      const b = drag.base.blocks[drag.block], gap = gripGap(cam.z, touched), x = at.x - drag.i * gap, y = at.y - drag.j * gap;
      const across = s.fold !== null && b.x * 2 + b.w === s.fold;
      // Across the middle both edges move, two squares at a time.
      const w = across ? Math.max(b.w % 2 || 2, b.w + 2 * Math.round(Math.abs(x - s.fold! / 2) - b.w / 2)) : drag.i > 0 ? x - b.x : b.x + b.w - x, tall = drag.j > 0 ? y - b.y : b.y + b.h - y;
      s.preview(resizeBlock(drag.base, drag.block, w, tall, s.fold, { right: drag.i < 0, bottom: drag.j < 0 }));
    } else s.preview(movePoint(drag.base, drag.spot, snap(at.x), snap(at.y), s.fold));
  }
  function tap() {
    const at = paper(start), d = s.settled;
    if (s.tool === 'blocks') { const k = blockAt(d, at.x, at.y, reach(18, 2)); s.pick(k === null ? null : { block: k }); return; }
    const spot = pointAt(d, at.x, at.y, reach(24, 11));
    if (spot) { s.pick({ spot }); return; }
    const line = lineAt(d, at.x, at.y, reach(18, 8));
    if (!line) { s.pick(null); return; }
    const why = s.apply(insertPoint(d, line, line.on.x, line.on.y, s.fold));
    if (why) say(why);
  }
  const giveUp = () => { s.cancel(); drag = null; finger = null; };

  const down = (e: PointerEvent) => {
    if (e.button > 1) return;
    el.classList.remove('keys');
    touched = e.pointerType === 'touch';
    if (e.button === 1) e.preventDefault();
    const p = place(e);
    pointers.set(e.pointerId, p);
    el.focus({ preventScroll: true });
    el.setPointerCapture(e.pointerId);
    if (pointers.size === 1) { start = p; finger = p; drag = { kind: 'wait', pan: e.button === 1 }; }
    // A second finger means zooming: whatever the first one was doing is taken back.
    else if (pointers.size === 2) { giveUp(); const [a, b] = [...pointers.values()]; pinch = { far: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; }
  };
  const moved = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const p = place(e);
    pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()], far = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, bounds = boundsOf(s.settled);
      whole = false;
      cam = zoomAt({ ...cam, x: cam.x - (mid.x - pinch.mid.x) / cam.z, y: cam.y - (mid.y - pinch.mid.y) / cam.z }, room, mid.x, mid.y, far / Math.max(10, pinch.far), bounds);
      pinch = { far, mid }; redraw();
      return;
    }
    if (!drag) return;
    finger = p;
    if (drag.kind === 'wait') {
      if (Math.hypot(p.x - start.x, p.y - start.y) < (touched ? 9 : 4)) return;
      drag = grab();
      el.classList.toggle('panning', drag.kind === 'pan');
    }
    follow(p); redraw();
  };
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pinch) { if (!pointers.size) pinch = null; return; }
    const was = drag;
    drag = null; finger = null; el.classList.remove('panning');
    if (!was) return;
    if (e.type === 'pointercancel') { s.cancel(); redraw(); return; }
    if (was.kind === 'wait') { if (!was.pan) tap(); } else if (was.kind !== 'pan') {
      const blocked = s.ghosts.length > 0, why = s.drop();
      if (why) say(why); else if (blocked) say('There was no room there, so it stayed at the last free place.');
    }
    redraw();
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = place(e), by = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    whole = false;
    if (e.shiftKey && !e.ctrlKey) move({ ...cam, x: cam.x + (e.deltaX || by) / cam.z });
    else { cam = zoomAt(cam, room, p.x, p.y, Math.exp(-Math.max(-160, Math.min(160, by)) * (e.ctrlKey ? 0.01 : 0.002)), boundsOf(s.settled)); redraw(); }
  };
  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', moved); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  // The ring that shows the focus is only for people who use the keyboard.
  el.addEventListener('focus', () => { if (el.matches(':focus-visible') && !pointers.size) el.classList.add('keys'); });
  el.addEventListener('wheel', wheel, { passive: false });
  // Without this Safari on phones still scrolls or magnifies the page.
  const still = (e: Event) => e.preventDefault();
  for (const t of ['touchmove', 'gesturestart', 'contextmenu']) el.addEventListener(t, still, { passive: false });

  let stopPull = () => {};
  function pull(part: PartId, e: PointerEvent) {
    const p = partInfo(part), [w, tall] = p.sizes[0], from = { x: e.clientX, y: e.clientY }, base = s.settled;
    let going = false, last: Result | null = null;
    const over = (m: PointerEvent) => {
      if (!going && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 6) return;
      going = true;
      const q = place(m), at = paper(q);
      if (q.x < 0 || q.y < 0 || q.x > room.w || q.y > room.h) { last = null; s.cancel(); return; }
      const x = Math.round(at.x - w / 2), y = Math.round(at.y - tall / 2), xs = boundsOf(base);
      last = addAt(base, { symbol: p.symbol, x, y, w, h: tall, ...(p.weapon?.fan && { side: at.x * 2 < xs.x0 + xs.x1 ? 'left' : 'right' }) }, s.fold);
      if (!isDone(last)) s.cancel();
      s.preview(last);
    };
    const end = (m: PointerEvent) => {
      stopPull();
      if (!going) return;
      if (m.type === 'pointercancel' || !last || !isDone(last)) { s.cancel(); if (last) say('There is no room there.'); } else { const why = s.drop(); if (why) say(why); }
    };
    stopPull = () => { removeEventListener('pointermove', over); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
    addEventListener('pointermove', over); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  return {
    el, pull, say,
    update(list) { problems = list; redraw(); },
    setFinished(on) { finished = on; redraw(); }, setPhoto(on) { photo = on; redraw(); },
    fit: showAll, zoom(by) { whole = false; cam = zoomAt(cam, room, room.w / 2, room.h / 2, by, boundsOf(s.settled)); redraw(); },
    reveal() {
      const b = s.block === null ? null : s.design.blocks[s.block], q = s.spot && s.design.hull[s.spot.outline][s.spot.point], c = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : q ? { x: q[0], y: q[1] } : null;
      if (!c || !room.w) return;
      const at = toScreen(cam, room, c.x, c.y);
      if (at.x > 50 && at.y > 70 && at.x < room.w - 50 && at.y < room.h - 50) return;
      if (whole && b) { showAll(); return; }
      whole = false; move({ ...cam, x: c.x, y: c.y });
    },
    middle: () => ({ x: cam.x, y: cam.y }),
    destroy() { watch.disconnect(); clearTimeout(quiet); cancelAnimationFrame(frame); stopPull(); if (url) URL.revokeObjectURL(url); },
  };
}
