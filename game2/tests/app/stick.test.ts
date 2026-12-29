import test from 'node:test';
import assert from 'node:assert/strict';
import { Stick } from '../../src/app/screens/battle/stick.ts';
import { angleDiff } from '../../src/core/geometry.ts';
import { idle, STEP } from '../../src/core/battle/types.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';

test('a resting thumb does nothing, a short pull is enough', () => {
  const s = new Stick(100, 100);
  s.move(104, 103); assert.equal(s.steer(0), null);
  s.move(100, 88); assert.deepEqual(s.steer(0), { course: 0, thrust: 1 });
});
test('it only turns until the nose is almost there, and small corrections keep the push', () => {
  const s = new Stick(0, 0);
  s.move(20, 0);
  assert.equal(s.steer(0)!.thrust, 0); assert.equal(s.steer(Math.PI / 2 - 0.5)!.thrust, 0);
  assert.equal(s.steer(Math.PI / 2 - 0.3)!.thrust, 1); assert.equal(s.steer(Math.PI / 2 - 0.5)!.thrust, 1);
  assert.equal(s.steer(Math.PI / 2 - 0.8)!.thrust, 0);
  // Also where the angles start again.
  const down = new Stick(0, 0); down.move(-1, 20); assert.equal(down.steer(Math.PI - 0.1)!.thrust, 1);
});
test('the centre stays where the thumb came down, however far it goes', () => {
  const s = new Stick(0, 0);
  s.move(300, 0); assert.ok(Math.abs(s.steer(0)!.course - Math.PI / 2) < 1e-9);
  s.move(260, 0); assert.ok(Math.abs(s.steer(0)!.course - Math.PI / 2) < 1e-9);
  s.move(-20, 0); assert.ok(Math.abs(s.steer(0)!.course + Math.PI / 2) < 1e-9);
  assert.deepEqual([s.x, s.y], [0, 0]);
});
test('every ready ship turns round and flies off when the stick is held', () => {
  for (const { design } of READY_SHIPS) {
    const state = createBattle({ teams: [[{ design, metal: 'plain' }], [{ design: READY_SHIPS[0].design, metal: 'dusk' }]], goal: { kind: 'lastStanding' }, seed: 7, page: { w: 300, h: 300 } });
    const me = state.ships[0], stick = new Stick(0, 0), course = me.heading + Math.PI;
    stick.move(20 * Math.sin(course), -20 * Math.cos(course));
    let early = false;
    for (let t = 0; t < 8; t += STEP) {
      const c = stick.steer(me.heading)!;
      if (c.thrust && Math.abs(angleDiff(me.heading, course)) > 0.7) early = true;
      me.controls = { ...idle(), ...c }; state.ships[1].controls = idle();
      state.step(STEP);
    }
    assert.ok(!early && Math.abs(angleDiff(me.heading, course)) < 0.1, design.name);
    assert.ok(me.vx * Math.sin(course) - me.vy * Math.cos(course) > 0.5, `${design.name} doesn't fly`);
  }
});
