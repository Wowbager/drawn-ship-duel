import assert from 'node:assert/strict';
import test from 'node:test';
import { cutMost, lensZoom, middle } from '../../src/app/screens/draw/camera.ts';

test('zooming in cuts out the middle', () => {
  assert.deepEqual(middle(4000, 3000, 1), { x: 0, y: 0, w: 4000, h: 3000 });
  assert.deepEqual(middle(4000, 3000, 2), { x: 1000, y: 750, w: 2000, h: 1500 });
});
test('a cut out picture keeps enough for the scanner', () => {
  assert.equal(cutMost(3840, 2160), 3.84); assert.equal(cutMost(2160, 3840), 3.84); assert.equal(cutMost(640, 480), 1.5); assert.equal(cutMost(9000, 6000), 4);
});
test('the zoom of the lens counts from how the camera starts', () => {
  assert.deepEqual(lensZoom({ min: 0.5, max: 10 }, 1), { base: 1, most: 8 });
  assert.deepEqual(lensZoom({ min: 100, max: 400 }, 100), { base: 100, most: 4 });
  assert.equal(lensZoom({ min: 1, max: 1 }, 1), null); assert.equal(lensZoom(undefined, undefined), null);
});
