import test from 'node:test';
import assert from 'node:assert/strict';
import { Sharpness } from '../../src/view/battle/sharpness.ts';

/** Plays `seconds` of fight on a device that needs `cost(pixels per CSS pixel)` seconds for a picture. */
function play(s: Sharpness, screen: number, seconds: number, cost: (sharp: number) => number) {
  const seen: number[] = [];
  for (let t = 0; t < seconds;) { const dt = cost(s.on(screen)); s.watch(dt, screen); t += dt; if (seen.at(-1) !== s.on(screen)) seen.push(s.on(screen)); }
  return seen;
}
test('a quick device keeps the sharpest picture', () => assert.deepEqual(play(new Sharpness(), 3, 60, () => 1 / 60), [2]));
test('a slow graphics card gets fewer pixels, only as far as needed', () => {
  assert.deepEqual(play(new Sharpness(), 3, 60, (k) => 0.008 * k * k), [2, 1.5]);
  assert.deepEqual(play(new Sharpness(), 3, 60, (k) => 0.025 * k * k), [2, 1.5, 1]);
});
test('where fewer pixels do not help, the picture gets sharp again and stays so', () => assert.deepEqual(play(new Sharpness(), 2, 60, () => 1 / 30), [2, 1.5, 1, 2]));
test('a step that changes nothing because the screen waits for its next moment does not end the search', () => assert.deepEqual(play(new Sharpness(), 3, 60, (k) => Math.ceil(0.0072 * k * k * 60) / 60), [2, 1.5]));
test('the same when only the last step helps', () => assert.deepEqual(play(new Sharpness(), 3, 60, (k) => Math.ceil((0.008 * k * k + 0.001) * 60) / 60), [2, 1.5, 1]));
test('a plain screen never changes, and hitches do not count', () => {
  assert.deepEqual(play(new Sharpness(), 1, 60, () => 1 / 20), [1]);
  let n = 0;
  assert.deepEqual(play(new Sharpness(), 2, 60, () => (++n % 20 ? 1 / 60 : 0.3)), [2]);
});
