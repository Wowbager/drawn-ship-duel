import assert from 'node:assert/strict';
import test from 'node:test';
import { sheetSvg } from '../../src/app/screens/draw/sheet.ts';

test('the printed key tells what an empty box is for, without drawing one', () => {
  const svg = sheetSvg();
  assert.match(svg, />Empty box:<\/text><text[^>]*>plain hull</);
  assert.ok(!svg.includes('undefined') && !svg.includes('d=""'));
});
test('the key shows only what can be drawn, or the boxes of a list with how many and how large', () => {
  const some = sheetSvg({ symbols: ['cannon', 'tank'] });
  assert.match(some, />Cannon</); assert.match(some, />Empty box:</); assert.ok(!some.includes('>Laser<'));
  const list = sheetSvg({ name: 'Gunship', list: [{ symbol: 'cannon', w: 1, h: 2, n: 2 }] });
  assert.match(list, />Gunship: one symbol/); assert.match(list, />2 ×<\/text><text[^>]*>1 wide<\/text><text[^>]*>2 high</); assert.ok(!list.includes('>Tank<'));
});
