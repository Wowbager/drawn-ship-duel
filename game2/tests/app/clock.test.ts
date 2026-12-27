import test from 'node:test';
import assert from 'node:assert/strict';
import { Clock } from '../../src/app/screens/battle/clock.ts';

const S = 1 / 60;
const run = (frames: number[]) => { const c = new Clock(S); return frames.map((f) => c.advance(f)); };

test('60 pictures a second make one step each', () => { assert.deepEqual(run(Array(300).fill(S)), Array(300).fill(1)); });
test('the same time gives the same number of steps at any rate', () => {
  for (const rate of [30, 48, 60, 75, 144, 240]) { const n = run(Array(rate * 10).fill(1 / rate)).reduce((a, b) => a + b, 0); assert.ok(Math.abs(n - 600) <= 1, `${rate}: ${n}`); }
});
test('a hitch is not caught up, and leaves nothing behind', () => {
  const c = new Clock(S);
  assert.equal(c.advance(30), 5);
  assert.equal(c.ahead, 0);
  assert.equal(c.advance(S), 1);
});
test('odd clocks do no harm, and ahead stays within a step', () => {
  const c = new Clock(S);
  for (const t of [0, -1, NaN]) assert.equal(c.advance(t), 0);
  for (let i = 0; i < 500; i++) { c.advance((i % 7) * 0.004); assert.ok(c.ahead >= 0 && c.ahead <= 1); }
});
