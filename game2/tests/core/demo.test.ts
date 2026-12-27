import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, demoOf, MISSIONS } from '../../src/core/campaign/missions.ts';

test('the demo is a whole campaign of its own, and only a demo build has it', () => {
  assert.equal(DEMO, false);
  const demo = demoOf(MISSIONS), ids = new Set(demo.map((m) => m.id));
  assert.equal(demo.length, 8);
  for (const m of demo) for (const id of m.after) assert.ok(ids.has(id), `${m.id} waits for ${id}`);
  assert.equal(demo.at(-1)!.id, 'gate1');
});
