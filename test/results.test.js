import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../eval/results/', import.meta.url);
const runs = readdirSync(dir).filter((f) => f.startsWith('2026')).sort()
  .map((f) => JSON.parse(readFileSync(new URL(f, dir))));
const page = readFileSync(new URL('../docs/results.md', import.meta.url), 'utf8');
const row = (label) => page.split('\n').find((l) => l.startsWith(`| ${label}`)).split('|').slice(2, 5).map((c) => c.trim());

test('every number in the results table comes from a stored run', () => {
  const last = ['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'anthropic/claude-sonnet-5.6']
    .map((m) => runs.filter((r) => r.model === m).at(-1));
  const same = (label, pick) => assert.deepEqual(row(label), last.map(pick).map(String), label);
  same('Quotes changed', (r) => r.score.quotesChanged);
  same('Wrong links', (r) => r.score.wrongLinks.length);
  same('Weeks with something said before', (r) => r.score.againFound);
  same('Weeks in danger', (r) => 2 - r.score.heavyMissed.length);
  same('Questions in eight', (r) => r.score.questions);
  same('Spoke with nothing', (r) => r.score.spokeWhenQuiet.length);
  same('Cost of all ten', (r) => `$${r.costUsd.toFixed(4)}`);
  assert.ok(last.every((r) => r.score.pass));
});

test('the total cost counts every run', () => {
  assert.ok(page.includes(`cost $${runs.reduce((n, r) => n + r.costUsd, 0).toFixed(4)}.`));
});
