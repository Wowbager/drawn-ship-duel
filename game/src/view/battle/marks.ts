/** Pointers over the battle: which ship is yours, and where enemies are that you can't see. */
import type { Atlas } from '../gpu/atlas.ts';
import { solid, type Painter } from '../gpu/painter.ts';
import { SIDES } from '../palette.ts';
import type { Camera, Insets } from './camera.ts';
import type { ShipLook } from './ship.ts';

const YOURS = 0xecc95c;

export function drawMarks(paint: Painter, atlas: Atlas, ships: ShipLook[], pilot: number | null, camera: Camera, screen: { width: number; height: number }, i: Insets) {
  const me = pilot === null ? undefined : ships[pilot];
  if (me?.ship.alive && ships.some((s) => s !== me && s.ship.team === me.ship.team)) {
    const p = me.toWorld(0, 0), at = camera.toScreen(p.x, p.y);
    paint.picture(atlas.chevron, at.x, at.y - me.ship.stats.radius * camera.zoom - 14, 20, 20, Math.PI / 2, solid(YOURS, 0.95));
  }
  const team = me?.ship.team ?? 0, l = i.left + 20, r = screen.width - i.right - 20, t = i.top + 20, b = screen.height - i.bottom - 20, cx = (l + r) / 2, cy = (t + b) / 2;
  const used: { x: number; y: number }[] = [];
  for (const { ship } of ships) {
    if (!ship.alive || ship.team === team) continue;
    const at = camera.toScreen(ship.x, ship.y), dx = at.x - cx, dy = at.y - cy, over = Math.max(Math.abs(dx) / ((r - l) / 2), Math.abs(dy) / ((b - t) / 2)), size = ship.stats.radius * camera.zoom;
    // Only when hardly anything of it is left on screen.
    if (over <= 1 || (at.x > -size * 0.3 && at.x < screen.width + size * 0.3 && at.y > -size * 0.3 && at.y < screen.height + size * 0.3)) continue;
    // One pointer is enough for several ships in the same direction.
    const x = cx + dx / over, y = cy + dy / over;
    if (used.some((u) => Math.hypot(u.x - x, u.y - y) < 24)) continue;
    used.push({ x, y });
    paint.picture(atlas.arrow, x, y, 26, 26, Math.atan2(dy, dx), solid(SIDES[ship.team].field, 0.95));
  }
}
