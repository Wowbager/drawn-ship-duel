import assert from 'node:assert/strict';
import test from 'node:test';
import { sheetSvg } from '../../src/app/screens/draw/sheet.ts';

test('the printed key tells what an empty box is for, without drawing one', () => {
  const svg = sheetSvg();
  assert.match(svg, />Empty box:<\/text><text[^>]*>plain hull</);
  assert.ok(!svg.includes('undefined') && !svg.includes('d=""'));
});
