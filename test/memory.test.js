import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemory, createQueue, recallWeek } from '../src/memory.js';
import { fromText } from '../src/sentences.js';

const memory = (fetcher) => createMemory({ base: 'http://x', index: 'i', namespace: 'n', wait: 1, fetcher });
const ok = (matches) => new Response(JSON.stringify({ matches }));

test('never more than three searches at once', async () => {
  let now = 0, most = 0;
  const queue = createQueue(3);
  await Promise.all(Array.from({ length: 10 }, () => queue(async () => { most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 3)); now--; })));
  assert.equal(most, 3);
});
test('a busy gateway is tried again, a wrong request is not', async () => {
  let calls = 0;
  await memory(async () => (++calls < 3 ? new Response('busy', { status: 502 }) : ok([]))).search('hi', 2);
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(memory(async () => { calls++; return new Response('no', { status: 400 }); }).search('hi', 2), /400/);
  assert.equal(calls, 1);
});
test('the text is sent to be read but the index does not store it', async () => {
  const { INDEX_SCHEMA } = await import('../src/memory.js');
  assert.equal(INDEX_SCHEMA.fields.said.store_text, false);
});
test('recall returns the sentences kept on the Sprite, weak matches left out', async () => {
  const book = new Map(fromText('Dana asked. It rained.', 1).map((s) => [s.id, s]));
  const m = memory(async () => ok([{ _id: 'w1s1', _score: 0.6 }, { _id: 'w1s2', _score: 0.1 }, { _id: 'gone', _score: 0.9 }]));
  assert.deepEqual((await recallWeek(fromText('Dana again.', 2), { memory: m, book })).map((s) => s.text), ['Dana asked.']);
});
