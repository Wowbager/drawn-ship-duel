import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDesign, sameDrawing, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { PART_IDS } from '../../src/core/ship/parts.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { addPart } from '../../src/app/screens/editor/blocks.ts';

const raider = READY_SHIPS[0].design;
const with0 = (change: (b: Block) => Block): ShipDesign => ({ ...raider, blocks: raider.blocks.map((b, i) => (i ? b : change(b))) });

test('the order of a block\'s fields does not make another ship', () => {
  assert.ok(sameDrawing(raider, with0((b) => Object.fromEntries(Object.entries(b).reverse()) as Block)));
  assert.ok(sameDrawing(raider, with0((b) => ({ ...b, side: undefined, weak: false } as unknown as Block))));
  assert.ok(!sameDrawing(raider, with0((b) => ({ ...b, side: 'left' }))));
  assert.ok(!sameDrawing(raider, with0((b) => ({ ...b, weak: true }))));
});

test('a part added in the editor is the same ship once it is saved', () => {
  for (const part of PART_IDS) {
    const r = addPart(raider, part, { x: 0, y: 0 });
    if ('design' in r) assert.ok(sameDrawing(r.design, parseDesign(r.design)), part);
  }
});
