import test from 'node:test';
import assert from 'node:assert/strict';
import { createAsk, createBudget } from '../src/connectors.js';

const answer = (value) => new Response(JSON.stringify({ usage: { cost: 0.001 }, choices: [{ message: { content: JSON.stringify(value) } }] }));
const setup = (reply, more = {}) => {
  const used = [];
  const budget = createBudget(1);
  const ask = createAsk({ base: 'http://x', model: 'first', spare: 'second', budget, fetcher: async (_, o) => { const { model } = JSON.parse(o.body); used.push(model); return reply(model); }, ...more });
  return { ask: () => ask('s', 'u', { name: 'x' }), used, budget };
};
test('a busy model is replaced by the spare one', async () => {
  const t = setup((m) => (m === 'first' ? new Response('{"error":{"message":"slow down"}}', { status: 429 }) : answer({ ok: 1 })));
  assert.deepEqual(await t.ask(), { ok: 1 });
  assert.deepEqual(t.used, ['first', 'second']);
  assert.equal(t.budget.spent, 0.001);
});
test('a wrong request is not tried twice, and without a spare the error is told', async () => {
  const wrong = setup(() => new Response('{"error":{"message":"bad"}}', { status: 400 }));
  await assert.rejects(wrong.ask(), /400/);
  assert.deepEqual(wrong.used, ['first']);
  await assert.rejects(setup(() => new Response('{}', { status: 503 }), { spare: null }).ask(), /503/);
});
test('the budget stops the spare model too', async () => {
  const t = setup(() => answer({}));
  t.budget.add(0.99);
  await assert.rejects(t.ask(), /limit/);
  assert.deepEqual(t.used, []);
});
