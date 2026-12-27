/** What part of the paper the stage shows. `x` and `y` are the paper squares in the middle, `z` is pixels per square. */
import type { ShipDesign } from '../../../core/ship/design.ts';

export type Camera = { x: number; y: number; z: number };
export type Room = { w: number; h: number; /** Pixels covered by buttons. */ top?: number; bottom?: number };
export type Bounds = { x0: number; x1: number; y0: number; y1: number };
const MOST = 110;

export function boundsOf(d: ShipDesign): Bounds {
  const xs = [...d.hull.flatMap((o) => o.map((p) => p[0])), ...d.blocks.flatMap((b) => [b.x, b.x + b.w])], ys = [...d.hull.flatMap((o) => o.map((p) => p[1])), ...d.blocks.flatMap((b) => [b.y, b.y + b.h])];
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
export function fit(b: Bounds, room: Room): Camera {
  const top = room.top ?? 0, bottom = room.bottom ?? 0, h = Math.max(40, room.h - top - bottom);
  const z = Math.min(66, room.w / (b.x1 - b.x0 + 1.4), h / (b.y1 - b.y0 + 0.8));
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 - (top - bottom) / 2 / z, z };
}
/** Keeps some of the ship in sight, and the zoom useful. */
export function keep(c: Camera, b: Bounds, room: Room): Camera {
  const z = Math.max(fit(b, room).z * 0.6, Math.min(MOST, c.z)), mx = Math.max(0, room.w / 2 / z - 3), my = Math.max(0, room.h / 2 / z - 3);
  return { z, x: Math.max(b.x0 - mx, Math.min(b.x1 + mx, c.x)), y: Math.max(b.y0 - my, Math.min(b.y1 + my, c.y)) };
}
export const toPaper = (c: Camera, room: Room, px: number, py: number) => ({ x: c.x + (px - room.w / 2) / c.z, y: c.y + (py - room.h / 2) / c.z });
export const toScreen = (c: Camera, room: Room, x: number, y: number) => ({ x: (x - c.x) * c.z + room.w / 2, y: (y - c.y) * c.z + room.h / 2 });
/** Zooms while the paper under one point stays where it is. */
export function zoomAt(c: Camera, room: Room, px: number, py: number, by: number, b: Bounds): Camera {
  const p = toPaper(c, room, px, py), z = keep({ ...c, z: c.z * by }, b, room).z;
  return keep({ z, x: p.x - (px - room.w / 2) / z, y: p.y - (py - room.h / 2) / z }, b, room);
}
