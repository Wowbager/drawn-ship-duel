import assert from 'node:assert/strict';
import test from 'node:test';
import { hint, judge } from '../../src/app/screens/draw/judge.ts';

const W = 160, H = 120;
const picture = (paint: (x: number, y: number) => [number, number, number]) => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set([...paint(x, y), 255], (y * W + x) * 4);
  return judge(d, W, H);
};
const ship = (x: number, y: number, shift = 0) => { const i = x - shift; return i > 40 && i < 120 && y > 25 && y < 95 && (i % 16 < 2 || y % 16 < 2); };
const page = (light: number, shift = 0, ink = [0.25, 0.35, 0.8]) => picture((x, y) => (ship(x, y, shift) ? ink.map((c) => c * light) : [light, light * 0.97, light * 0.9]) as [number, number, number]);

test('says what is wrong with the view', () => {
  const good = page(200);
  assert.ok(hint(good, good.sharp, false).good);
  assert.match(hint(page(40), 1, false).text, /dark/);
  assert.match(hint(picture(() => [200, 195, 185]), 1, false).text, /Point/);
  assert.match(hint(page(200, 60), 1, false).text, /cut off/);
  assert.match(hint(good, good.sharp * 3, false).text, /still/);
});
test('a desk beside the page is not taken for pen', () => {
  // The page ends just right of the ship, and the desk goes on to the edge of the picture.
  for (const desk of [[165, 115, 70], [215, 185, 140], [35, 35, 35], [120, 120, 120], [50, 95, 150], [235, 235, 235]] as [number, number, number][]) {
    const v = picture((x, y) => (x > 124 ? desk : ship(x, y) ? [50, 70, 160] : [200, 194, 180]));
    assert.ok(!v.cut, `desk ${desk}`); assert.ok(v.ink > 0.01 && v.ink < 0.2, `desk ${desk}: ${v.ink}`);
  }
});
test('something else at the edge does not cut the ship off', () => assert.ok(!picture((x, y) => (ship(x, y) || (y < 12 && x > 140 && x % 8 < 2) ? [50, 70, 160] : [200, 194, 180])).cut));
test('with zoom on, less of it is the first way out', () => assert.match(hint(page(200, 60), 1, false, true).text, /Zoom out/));
test('black pens and yellow lamps are fine too', () => {
  const black = page(200, 0, [0.15, 0.15, 0.15]);
  assert.ok(hint(black, black.sharp, false).good);
  assert.match(hint(picture(() => [220, 180, 110]), 1, false).text, /Point/);
});
