/** The privacy notice says what the server really does. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CONTACT, notice } from '../../src/app/privacy.ts';

const server = (f: string) => readFileSync(resolve(import.meta.dirname, '../../server', f), 'utf8');
const words = (s: Parameters<typeof notice>[0]) => JSON.stringify(notice(s));

test('the times promised are the ones the server keeps', () => {
  const days = Number(/bugs_days: int = _set\((\d+)/.exec(server('settings.py'))![1]);
  assert.match(words({ keeps: false, bugDays: days, selfSigned: false }), new RegExp(`deleted after ${days} days`));
  assert.match(server('app.py'), /Memory\(HOUR, 8, .*longest=HOUR\), Memory\(HOUR \/\/ 2,/);
});
test('the notice fits the server', () => {
  const plain = { keeps: false, bugDays: 180, selfSigned: false };
  assert.match(words(plain), /deleted within an hour/); assert.match(words(plain), /Cloudflare/); assert.match(words(plain), /data protection authority/);
  assert.doesNotMatch(words({ ...plain, keeps: true }), /within an hour/); assert.match(words({ ...plain, keeps: true }), /kept photos/);
  assert.doesNotMatch(words({ ...plain, bugDays: 0 }), /after 0/);
  assert.doesNotMatch(words({ ...plain, selfSigned: true }), /Cloudflare/);
  assert.equal(notice(null).length, 1);
  assert.match(CONTACT.mail, /^\S+@\S+\.\S+$/);
});
