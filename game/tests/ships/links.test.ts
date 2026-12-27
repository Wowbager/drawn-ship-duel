import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS } from '../../src/core/ship/design.ts';
import { PART_IDS, partInfo, partOf } from '../../src/core/ship/parts.ts';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { linkHome, reachOf } from '../../src/app/screens/shipyard/link-home.ts';
import { blockFacts, compare, GROUPS } from '../../src/app/screens/editor/facts.ts';
import { DRAW, ORDER, partsOf } from '../../src/app/screens/guide/content.ts';

test('who can open an address', () => {
  for (const a of ['http://localhost:5304/', 'file:///home/x/index.html', 'http://127.0.0.1:8600', 'http://[::1]:80/', 'nonsense']) assert.equal(reachOf(a), 'here', a);
  for (const a of ['https://192.168.1.20:8600', 'http://10.0.0.4', 'http://172.20.3.1/', 'https://box.local:8443', 'http://homeserver:80', 'http://[fd00::1]/']) assert.equal(reachOf(a), 'network', a);
  for (const a of ['https://example.org/game/', 'https://172.40.1.1/', 'https://10.example.org']) assert.equal(reachOf(a), 'all', a);
});
test('links use the best address there is and say who can open them', () => {
  const server = { publicUrl: 'https://192.168.1.20:8600', selfSigned: true };
  const lan = linkHome('http://localhost:8600/#/shipyard', server);
  assert.equal(lan.base, server.publicUrl); assert.match(lan.words, /same network.*certificate/);
  assert.match(linkHome('http://localhost:5304/', null).words, /only here/);
  assert.equal(linkHome('http://localhost:1/', { publicUrl: 'https://localhost:8600', selfSigned: true }).reach, 'here');
  const open = linkHome('https://ships.example.org/#/', server);
  assert.equal(open.base, 'https://ships.example.org/#/'); assert.equal(open.words, 'Anyone with this link can open the ship.');
});
test('the guide knows every symbol, and every part is offered in one group', () => {
  assert.deepEqual([...ORDER].sort(), [...SYMBOLS].sort());
  for (const s of SYMBOLS) assert.ok(DRAW[s] && partsOf(s).length);
  for (const id of PART_IDS) {
    const p = partInfo(id), [w, h] = p.sizes[0];
    assert.equal(GROUPS.filter((g) => g.has.includes(p.group)).length, 1);
    if (p.enemyOnly) continue;
    const b = { symbol: p.symbol, x: 0, y: 0, w, h, ...(p.weapon?.fan && { side: 'right' as const }) };
    assert.equal(partOf(b), id); assert.ok(blockFacts(b).length); assert.doesNotMatch(blockFacts(b).join(), /NaN|undefined|Infinity/);
  }
});
test('the numbers show only what changed', () => {
  const d = READY_SHIPS[0].design;
  assert.ok(compare(d, d).every((r) => !r.change));
  const less = compare(d, { ...d, blocks: d.blocks.filter((b) => b.symbol !== 'armour') }), armour = less.find((r) => r.name === 'Armour')!;
  assert.match(armour.change, /^−\d+$/); assert.equal(armour.good, false);
});
