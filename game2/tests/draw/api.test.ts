import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ApiError, boxAt, hullAround, isGone, pause, turnPage } from '../../src/app/screens/draw/api.ts';
import type { Flow } from '../../src/app/screens/draw/flow.ts';
import { Waiting } from '../../src/app/screens/draw/handoff.ts';

const reply = (status: number, body: unknown = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
/** Answers one after another; the last one stays. */
function server(t: TestContext, ...answers: (() => Response)[]) {
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => { asked.push(url); return (answers.length > 1 ? answers.shift()! : answers[0])(); });
  return asked;
}
/** Lets time pass in small steps, so that answers can come in between. */
async function pass(t: TestContext, ms: number) { for (let i = 0; i < ms; i += 500) { t.mock.timers.tick(500); for (let k = 0; k < 20; k++) await Promise.resolve(); await new Promise((r) => setImmediate(r)); } }
const page = { id: 'abc', version: 'v7' };

test('every question about a page says which version is on the screen', async (t) => {
  const asked = server(t, () => reply(200, { hull: [] }));
  await hullAround(page, [], {}); await turnPage(page, {});
  assert.deepEqual(asked, ['api/scans/abc/hull?v=v7', 'api/scans/abc/turn?v=v7']);
});
test('stands in line while the server is busy for a moment, and says so when it takes long', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const asked = server(t, () => reply(429, {}, { 'retry-after': '3' }), () => reply(503, {}, { 'retry-after': '4' }), () => reply(200, { hull: [[[0, 0]]] })), done = hullAround(page, [], {});
  await pass(t, 8000);
  assert.deepEqual(await done, [[[0, 0]]]); assert.equal(asked.length, 3);
});
test('a long wait, a crash and a lost page are told apart', async (t) => {
  server(t, () => reply(429, { detail: 'Wait.' }, { 'retry-after': '30' }), () => reply(500), () => reply(409), () => reply(404));
  const fail = async (status: number, gone: boolean) => assert.rejects(hullAround(page, [], {}), (e) => e instanceof ApiError && e.status === status && isGone(e) === gone);
  await fail(429, false); await fail(500, false); await fail(409, true); await fail(404, true);
});
test('pauses grow, up to a minute', () => assert.deepEqual([0, 1, 2, 9].map((n) => Math.round(pause(n))), [2000, 3400, 5780, 60000]));

test('a code for the phone is made in the end, and the player is told why it takes so long', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const stop = new AbortController(), seen: string[] = [];
  const asked = server(t, () => reply(429, {}, { 'retry-after': '30' }), () => reply(503, {}, { 'retry-after': '4' }), () => reply(500), () => reply(200, { id: 'x', url: 'u', qr: '<svg/>' }), () => reply(200, { ship: null }));
  const w = new Waiting({ gone: stop.signal, lost() {}, parcel() {} } as unknown as Flow);
  w.onCode(() => seen.push(w.code?.id ?? w.trouble));
  await pass(t, 20_000);
  assert.equal(asked.length, 1, 'waits as long as the server asked for'); assert.match(seen.at(-1)!, /busy/);
  await pass(t, 40_000);
  assert.equal(seen.at(-1), 'x'); assert.equal(w.trouble, '');
  assert.equal(asked.filter((a) => a === 'api/handoffs').length, 4);
  stop.abort();
});

test('the server never hears of empty boxes: to it they are boxes without a symbol', async (t) => {
  const sent: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (_: string, how: RequestInit) => { sent.push(JSON.parse(String(how.body))); return reply(200, { hull: [] }); });
  const tank = { symbol: 'tank' as const, x: 0, y: 0, w: 1, h: 1 }, empty = { symbol: 'empty' as const, x: 1, y: 0, w: 2, h: 2 };
  await hullAround(page, [tank, empty], {}); await boxAt(page, { x: 5, y: 5 }, [tank, empty], {});
  const boxes = [tank, { x: 1, y: 0, w: 2, h: 2 }];
  assert.deepEqual(sent, [{ blocks: boxes }, { x: 5, y: 5, taken: boxes }]);
});
