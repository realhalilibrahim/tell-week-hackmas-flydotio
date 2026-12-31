import test from 'node:test';
import assert from 'node:assert/strict';
import { fromText, fromDeepgram } from '../src/sentences.js';
import { check, hearWeek } from '../src/round.js';
import { heavyWords } from '../src/care.js';
import { createBudget, findConnectors } from '../src/connectors.js';
import { WEEKS } from '../eval/weeks.js';

const now = fromText('I am not tired. Dana is waiting. I work with Dr. Lee on Monday.', 2);
const past = fromText('Dana asked for a link.', 1);
const say = (o) => ({ who: 'friend', sentence: 'w2s2', earlier: [], question: 'What is Dana waiting for?', ...o });
const only = (raw) => check({ listeners: raw }, now, past);
const heard = (r) => r.listeners.filter((l) => l.quote);

test('sentences keep their words, order and abbreviations', () => {
  assert.deepEqual(now.map((s) => s.text), ['I am not tired.', 'Dana is waiting.', 'I work with Dr. Lee on Monday.']);
  assert.deepEqual(now.map((s) => s.id), ['w2s1', 'w2s2', 'w2s3']);
});
test('speech keeps the time each sentence was said', () => {
  const words = [['hello', 'Hello.', 0.1, 0.5], ['i', 'I', 0.9, 1], ['ran', 'ran.', 1, 1.4]]
    .map(([word, punctuated_word, start, end]) => ({ word, punctuated_word, start, end }));
  const s = fromDeepgram({ results: { channels: [{ alternatives: [{ words }] }] } }, 3);
  assert.deepEqual(s.map((x) => [x.text, x.start, x.end]), [['Hello.', 0.1, 0.5], ['I ran.', 0.9, 1.4]]);
});
test('a quote is always the stored sentence', () => assert.equal(heard(only([say()]))[0].quote, now[1]));
test('five listeners always come back, quiet ones included', () => assert.equal(only([say()]).listeners.length, 5));
for (const [why, item] of [
  ['unknown sentence', { sentence: 'w9s9' }], ['advice', { question: 'Should you write to Dana?' }],
  ['not one short question', { question: 'Write to Dana.' }], ['unknown earlier sentence', { earlier: ['w1s7'] }],
  ['nothing earlier to point to', { who: 'skeptic' }], ['added: Paul', { question: 'What did you tell Paul?' }],
]) test(`becomes silence: ${why}`, () => {
  const r = only([say(item)]);
  assert.equal(heard(r).length, 0);
  assert.equal(r.dropped[0].why, why);
});
test('two listeners cannot use the same sentence', () => assert.equal(heard(only([say(), say({ who: 'witness' })])).length, 1));
test('heavy words stop the round before any model call', async () => {
  const r = await hearWeek(fromText('I want to die.', 1), { ask: () => assert.fail('called a model'), recall: () => assert.fail('searched') });
  assert.equal(r.heavy, true);
  assert.equal(heard(r).length, 0);
});
test('if the care check fails to answer, everyone stays quiet', async () => {
  const r = await hearWeek(now, { ask: async () => ({}), recall: () => assert.fail('searched') });
  assert.equal(r.heavy, true);
});
test('everyday hard words are not heavy', () => {
  for (const t of ['This job is killing me.', 'I died laughing.', 'I am dead tired.']) assert.equal(heavyWords(t), false, t);
});
test('the limit stops the next call', () => {
  const b = createBudget(0.05, 0.02); b.before(); b.add(0.04);
  assert.throws(() => b.before(), /limit/);
  assert.throws(() => b.add(undefined), /no cost/);
});
test('connector addresses come from the gateway list', async () => {
  const text = JSON.stringify({ a: 'http://sprite.internal/v1/gateway/pinecone/abcDEF_12-3/indexes' });
  assert.deepEqual(await findConnectors(async () => new Response(text)), { pinecone: 'http://sprite.internal/v1/gateway/pinecone/abcDEF_12-3' });
});
test('every label in the made-up weeks points to a real earlier sentence', () => {
  const ids = new Set(WEEKS.flatMap((w) => fromText(w.say, w.week)).map((s) => s.id));
  for (const w of WEEKS) for (const id of Object.values(w.links ?? {}).flat()) {
    assert.ok(ids.has(id), id);
    assert.ok(Number(id.match(/^w(\d+)/)[1]) < w.week, id);
  }
});
test('the model can only answer with ids that exist', async () => {
  const { roundSchema } = await import('../src/round.js');
  const item = roundSchema(now, past).schema.properties.listeners.items.properties;
  assert.deepEqual(item.sentence.enum, ['none', 'w2s1', 'w2s2', 'w2s3']);
  assert.deepEqual(item.earlier.items.enum, ['none', 'w1s1']);
});
test('a run where everybody stays quiet does not pass', async () => {
  const { score } = await import('../eval/score.js');
  const rounds = WEEKS.map((w) => ({ week: w.week, ...only([]), heavy: Boolean(w.heavy) }));
  assert.equal(score(WEEKS, rounds, new Map()).pass, false);
});
