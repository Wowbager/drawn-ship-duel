import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { DesignError, parseDesign, type ShipDesign } from '../../src/core/ship/design.ts';
import { checksum, toText } from '../../src/share/bytes.ts';
import { decodeShip, encodeShip, qrSvg, readShipFile, shipLink } from '../../src/share/index.ts';
import { shipFileText } from '../../src/share/files.ts';

const folder = new URL('../../src/core/content/', import.meta.url);
const ready = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json')).map((f) => parseDesign(JSON.parse(readFileSync(new URL(f, folder), 'utf8'))));
const small: ShipDesign = parseDesign({ version: 2, name: 'Käthe 🚀', hull: [[[0, 0], [3.25, -0.5], [4, 6], [0, 6]]], blocks: [{ symbol: 'cannon', x: 0, y: 0, w: 2, h: 3, side: 'left', slant: true }, { symbol: 'area', x: 2, y: 0, w: 2, h: 2, weak: true }, { symbol: 'torpedo', x: 2, y: 2, w: 1, h: 2, side: 'right' }, { symbol: 'aimingUnit', x: 3, y: 2, w: 1, h: 2 }, { symbol: 'rangeExtender', x: 0, y: 3, w: 2, h: 3 }] });
const fails = (code: string) => assert.rejects(decodeShip(code), (e) => e instanceof DesignError && e.message.length > 10, code.slice(0, 40));
const wrap = (body: number[] | Uint8Array, format = 1) => { const b = Uint8Array.from(body), sum = checksum(b), whole = Uint8Array.from([sum >> 8, sum & 255, ...b]); return toText(Uint8Array.from([format, ...(format === 2 ? deflateRawSync(whole) : whole)])); };

test('every ship survives the trip through a link', async () => {
  for (const d of [small, ...ready]) {
    const code = await encodeShip(d);
    assert.match(code, /^[\w-]+$/);
    assert.deepEqual(await decodeShip(code), d);
  }
});
/** Links in chats live for years. These codes were made with the first version and must never stop working. Don't change them; add new ones. */
test('codes from the first version still open', async () => {
  assert.deepEqual(await decodeShip('AT-uC0vDpHRoZSDwn5qAAyyQCxIREgAEAwAABgEEAACKBWOWAZQKnwYA'), {"version":2,"name":"Käthe 🚀","hull":[[[0,0],[3.25,-0.5],[4,6],[0,6]]],"blocks":[{"symbol":"shotgun","x":0,"y":0,"w":2,"h":3,"side":"left"},{"symbol":"area","x":2,"y":0,"w":2,"h":2,"weak":true},{"symbol":"rangeExtender","x":0,"y":3,"w":2,"h":3}]});
  assert.deepEqual(await decodeShip('Ah3CwQmAMBAEwL3NJdxHku3MHsSHILaiH1HwY1mWI4SZ5yzjvE3LOtQKEiAjIsxkJkmtSaRZyZ46hwPeEZaPhD19jltvAS79'), {"version":2,"name":"Pencil","hull":[[[2,0],[0,3],[0,14],[4,14],[4,3]]],"blocks":[{"symbol":"missile","x":1,"y":2,"w":1,"h":2},{"symbol":"missile","x":2,"y":2,"w":1,"h":2},{"symbol":"reactor","x":1,"y":4,"w":2,"h":2},{"symbol":"tank","x":0,"y":4,"w":1,"h":2},{"symbol":"tank","x":3,"y":4,"w":1,"h":2},{"symbol":"reactor","x":0,"y":6,"w":2,"h":2},{"symbol":"reactor","x":2,"y":6,"w":2,"h":2},{"symbol":"tank","x":0,"y":8,"w":2,"h":2},{"symbol":"tank","x":2,"y":8,"w":2,"h":2},{"symbol":"engine","x":0,"y":10,"w":2,"h":1},{"symbol":"engine","x":2,"y":10,"w":2,"h":1},{"symbol":"engine","x":0,"y":11,"w":2,"h":2},{"symbol":"engine","x":2,"y":11,"w":2,"h":2}]});
});
test('a link to a ship with an antimatter reactor opens with reactors on the same squares', async () => {
  const d = await decodeShip('AzhyA09sZAMBAhMiAAEAAAAEAAMBBAAAoAYAALAJnwYA');
  assert.deepEqual(d.blocks, [{ symbol: 'reactor', x: 1, y: 2, w: 1, h: 3 }, { symbol: 'reactor', x: 0, y: 3, w: 1, h: 1 }, { symbol: 'reactor', x: 2, y: 3, w: 1, h: 1 }, { symbol: 'tank', x: 0, y: 2, w: 1, h: 1 }, { symbol: 'torpedo', x: 0, y: 0, w: 1, h: 2 }]);
  assert.deepEqual(parseDesign(d), d);
});
test('works without compression, too', async () => {
  const had = globalThis.CompressionStream;
  // @ts-expect-error an old browser
  delete globalThis.CompressionStream;
  try { assert.deepEqual(await decodeShip(await encodeShip(ready[0])), ready[0]); } finally { globalThis.CompressionStream = had; }
});
test('a changed or cut-off code is refused', async () => {
  const code = await encodeShip(ready[0]);
  for (let n = 0; n < code.length; n += 7) await fails(code.slice(0, n));
  let through = 0;
  for (let i = 0; i < code.length; i++) await decodeShip(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)).then((d) => { if (JSON.stringify(d) !== JSON.stringify(ready[0])) through++; }, (e) => assert.ok(e instanceof DesignError));
  assert.equal(through, 0);
});
test('hostile codes fail quickly with words for the player', async () => {
  const start = performance.now();
  for (const c of ['', '%', 'A', '../../etc', '<script>', 'A'.repeat(1e6), toText(Uint8Array.from([2, 1, 2, 3, 4])), toText(Uint8Array.from([9, 1, 1, 1]))]) await fails(c);
  await fails(wrap(new Uint8Array(6_000_000), 2)); // a small code that unpacks to megabytes
  await fails(wrap([0, 255, 255, 127])); // claims two million blocks
  await fails(wrap([0, 1, 31, 0, 0, 0, 0])); // unknown symbol
  await fails(wrap([0, 0, 0])); // nothing in it
  await fails(wrap([1, 65, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 0, 0, 200, 1, 0, 0, 200, 1])); // two blocks on one square
  let seed = 1;
  for (let i = 0; i < 400; i++) await decodeShip(wrap(Array.from({ length: i % 60 }, () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 16 & 255))).then(() => {}, (e) => assert.ok(e instanceof DesignError));
  assert.ok(performance.now() - start < 3000);
});
test('the name can’t carry anything but a short name', async () => {
  const d = await decodeShip(await encodeShip({ ...small, name: '  <b>x</b>\n'.repeat(20) }));
  assert.ok(d.name.length <= 30 && !d.name.includes('\n'));
});
test('links point into the game wherever it lives', () => {
  for (const base of ['https://a.b/g', 'https://a.b/g/', 'https://a.b/g/index.html', 'https://a.b/g/#/shipyard', 'https://a.b/g/index.html?x=1#/home']) assert.equal(shipLink('Ab-_', base), 'https://a.b/g/#/ship/Ab-_');
});
test('every ready-made ship fits in a QR code, a book does not', async () => {
  for (const d of ready) assert.ok(qrSvg(shipLink(await encodeShip(d), 'https://a-rather-long-address.example.org/some/folder')), d.name);
  assert.equal(qrSvg('x'.repeat(5000)), null);
});
test('files: own, from the first demo, and nonsense', async () => {
  assert.deepEqual(await readShipFile(new Blob([shipFileText(small)])), small);
  const old = await readShipFile(new Blob([JSON.stringify({ id: 'x', name: 'Old', hull: [[[0.5, 0], [4.5, 0], [4.5, 4], [0.5, 4]]], blocks: [{ type: 'shotgun', x: 0.5, y: 0, w: 2, h: 3, angle: -90 }] })]));
  assert.deepEqual(old.blocks, [{ symbol: 'shotgun', x: 0, y: 0, w: 2, h: 3, side: 'left' }]);
  for (const bad of ['', '[]', '{}', 'null', '{"version":99}']) await assert.rejects(readShipFile(new Blob([bad])), DesignError);
  await assert.rejects(readShipFile(new Blob(['x'.repeat(600_000)])), DesignError);
});
