import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { PARTS, type Part } from '../../src/core/ship/parts.ts';
import { blockPaths, blockSvg, frameFor, shipSvg, symbolStrokes } from '../../src/paper/index.ts';
import { symbolIn } from '../../src/paper/symbols.ts';

const ship: ShipDesign = { version: 2, name: 'T', hull: [[[0, 0], [4, 0], [4, 4], [0, 4]]], blocks: [{ symbol: 'cannon', x: 0, y: 0, w: 2, h: 3 }, { symbol: 'tank', x: 2, y: 0, w: 1, h: 1 }] };

test('every symbol stays inside its box, in every size on offer', () => {
  for (const p of Object.values(PARTS) as Part[]) for (const [w, h] of p.sizes) for (const l of symbolIn(p.symbol, w, h)) for (const [x, y] of l.points)
    assert.ok(x > 0 && x < w && y > 0 && y < h, `${p.name} ${w}x${h}: ${x}, ${y}`);
});
test('strokes run from 0 to 1 and no two symbols are the same', () => {
  const seen = new Set<string>();
  for (const s of SYMBOLS) {
    const strokes = symbolStrokes(s);
    // An empty field is only its box.
    assert.ok((strokes.length || s === 'empty') && strokes.flat(2).every((v) => v > 0 && v < 1), s);
    seen.add(JSON.stringify(strokes));
  }
  assert.equal(seen.size, SYMBOLS.length);
});
test('drawings are the same every time and never contain broken numbers', () => {
  assert.equal(shipSvg(ship), shipSvg(ship));
  for (const s of SYMBOLS) assert.doesNotMatch(blockSvg({ symbol: s, w: 1, h: 4 }), /NaN|undefined|Infinity/);
});
test('the notch of a sideways weapon is drawn, and only on parts that can have one', () => {
  const part = (b: Partial<Block>) => blockSvg({ symbol: 'cannon', w: 1, h: 2, ...b });
  assert.notEqual(part({}), part({ side: 'left' }));
  assert.notEqual(part({ side: 'right' }), part({ side: 'left' }));
  assert.equal(blockSvg({ symbol: 'tank', w: 1, h: 1, side: 'left' }).match(/viewBox="[^"]+"/)![0], blockSvg({ symbol: 'tank', w: 1, h: 1 }).match(/viewBox="[^"]+"/)![0]);
});
test('an empty field is a dashed box and nothing else', () => {
  const p = blockPaths({ symbol: 'empty', w: 2, h: 3 }), closed = blockPaths({ symbol: 'tank', w: 2, h: 3 });
  assert.equal(p.symbol + p.dots, '');
  assert.equal(closed.box.match(/M/g)?.length, 1);
  assert.ok(p.box.match(/M/g)!.length >= 14);
});
test('labels can’t smuggle in markup', () => {
  const svg = shipSvg(ship, { label: '"><img src=x onerror=alert(1)>&\'' });
  assert.doesNotMatch(svg, /<img|onerror=[^"]*</);
  assert.match(svg, /aria-label="[^"<>']*"/);
  assert.match(svg, /role="img"/);
});
test('one frame fits all ships', () => {
  const wide = { ...ship, hull: [[[0, 0], [20, 0], [20, 2]]] } as ShipDesign, f = frameFor([ship, wide]);
  assert.ok(f.w > 20 && f.h > 4);
  assert.match(shipSvg(ship, { frame: f }), new RegExp(`viewBox="[-\\d.]+ [-\\d.]+ ${f.w} ${f.h}"`));
});
test('faint blocks are marked', () => assert.equal(shipSvg(ship, { faint: (b) => b.symbol === 'tank' }).match(/class="faint"/g)?.length, 1));
