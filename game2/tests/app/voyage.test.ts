import test from 'node:test';
import assert from 'node:assert/strict';
import { pace, Voyage } from '../../src/app/campaign/voyage.ts';

const C = { x: 700, y: 300 }, R = 66, DT = 1 / 60;
/** Flies until it circles, and says how long that took and how far the nose and the ship jumped at most. */
function fly(v: Voyage, c: { x: number; y: number }, cruise: number) {
  let seconds = 0, jump = 0, twist = 0;
  while (v.flying && seconds < 20) {
    const { x, y, angle } = v;
    v.step(DT, c, R, cruise); seconds += DT;
    jump = Math.max(jump, Math.hypot(v.x - x, v.y - y)); twist = Math.max(twist, Math.abs(Math.atan2(Math.sin(v.angle - angle), Math.cos(v.angle - angle))));
  }
  return { seconds, jump, twist };
}
test('faster ships arrive sooner, and even one without engines arrives soon', () => {
  const times = [0, 4.5, 7.4, 11.6].map((top) => { const v = new Voyage(), cruise = pace(top, 1280); v.settle({ x: 150, y: 400 }, R); v.flyTo(C, R); const f = fly(v, C, cruise); assert.ok(f.jump <= cruise * DT * 1.01 + 0.5, `jumped ${f.jump}`); return f.seconds; });
  for (let i = 1; i < times.length; i++) assert.ok(times[i] < times[i - 1], times.join());
  assert.ok(times[0] < 4, `${times[0]}`);
});
test('it never teleports or snaps round, from any side and when sent elsewhere on the way', () => {
  for (let a = 0; a < 12; a++) {
    const v = new Voyage(); v.settle({ x: C.x + Math.cos(a) * 400, y: C.y + Math.sin(a) * 250 }, R, a); v.flyTo(C, R);
    for (let i = 0; i < 25; i++) v.step(DT, C, R, 500);
    const other = { x: 300, y: 500 }, { x, y } = v; v.flyTo(other, R); assert.deepEqual([v.x, v.y], [x, y]);
    const f = fly(v, other, 500);
    assert.ok(!v.flying && f.jump < 9 && f.twist < 0.14, `${a}: ${JSON.stringify(f)}`);
    assert.ok(Math.abs(Math.hypot(v.x - other.x, v.y - other.y) - R) < 1);
  }
});
test('it follows a fight whose mark moves on the page', () => {
  const v = new Voyage(), moved = { x: 640, y: 350 }; v.settle({ x: 100, y: 100 }, R); v.flyTo(C, R);
  v.step(DT, C, R, 400); fly(v, moved, 400);
  assert.ok(Math.abs(Math.hypot(v.x - moved.x, v.y - moved.y) - R) < 1);
});
