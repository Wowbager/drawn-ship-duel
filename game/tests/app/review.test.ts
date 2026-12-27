/** Problems found by the first review, so that they stay fixed. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Keeper } from '../../src/app/store/keeper.ts';
import { hangar } from '../../src/app/hangar.ts';
import { Session } from '../../src/app/screens/editor/session.ts';
import { movePoint } from '../../src/app/screens/editor/outline.ts';
import { moveBlock } from '../../src/app/screens/editor/blocks.ts';
import { secondsToDraw } from '../../src/core/battle/goals.ts';
import { STEP } from '../../src/core/battle/types.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { DesignError, parseDesign, type Point } from '../../src/core/ship/design.ts';
import { shipStats } from '../../src/core/ship/stats.ts';

const raider = READY_SHIPS[0].design;

test('lessons never end as a draw, other fights do', () => {
  const run = (noDraw?: true) => { const b = createBattle({ teams: [[{ design: raider, metal: 'blue' }], [{ design: ENEMIES.dot, metal: 'violet' }]], goal: { kind: 'lastStanding' }, seed: 1, ...(noDraw && { noDraw }) }); for (let t = 0; t < 70 && b.winner === null; t += STEP) b.step(STEP); return b; };
  assert.equal(run().winner, -1);
  const lesson = run(true);
  assert.equal(lesson.winner, null); assert.equal(secondsToDraw(lesson), Infinity);
});

test('a copy on purpose is a second ship', async () => {
  const k = await Keeper.open(null), one = k.addShip({ source: 'copy', design: raider });
  assert.notEqual(k.addShip({ source: 'copy', design: { ...one.design, name: 'Copy' }, again: true }).id, one.id);
  assert.equal(k.ships().length, 2);
});

test('undo brings back the tool that shows what is chosen', () => {
  const s = new Session(raider, () => {}, () => {}), spot = { outline: 0, point: 0 };
  s.setTool('outline'); s.pick({ spot });
  const [x, y] = raider.hull[0][0];
  assert.equal(s.apply(movePoint(s.design, spot, x, y - 1, null)), null);
  s.setTool('blocks'); s.undo();
  assert.equal(s.tool === 'outline', s.spot !== null);
  const t = new Session(raider, () => {}, () => {});
  t.pick({ block: 0 });
  for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) if (t.apply(moveBlock(t.design, 0, dx, dy, null)) === null && t.canUndo) break;
  t.setTool('outline'); t.undo();
  assert.equal(t.tool === 'blocks', t.block !== null);
});

test('numbers are worked out once per ship, and a page full of hull is the limit', async () => {
  const k = await Keeper.open(null);
  for (let i = 0; i < 40; i++) k.addShip({ source: 'copy', design: { ...READY_SHIPS[2].design, name: `C${i}` }, again: true });
  hangar(k);
  const t = performance.now(); for (let i = 0; i < 20; i++) hangar(k);
  assert.ok(performance.now() - t < 200, `${performance.now() - t} ms`);
  assert.equal(shipStats(raider), shipStats(raider));
  const page: Point[] = [[0, 0], [80, 0], [80, 80], [0, 80]];
  assert.ok(parseDesign({ ...raider, hull: [page] }));
  assert.throws(() => parseDesign({ ...raider, hull: [page, page] }), DesignError);
});
