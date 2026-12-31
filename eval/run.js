// Runs the ten weeks once through the real connectors, inside a Sprite, and stores everything it saw.
//   node eval/run.js <model> <limit in dollars> [effort]
import { mkdirSync, writeFileSync } from 'node:fs';
import { WEEKS } from './weeks.js';
import { score } from './score.js';
import { fromText } from '../src/sentences.js';
import { hearWeek } from '../src/round.js';
import { createAsk, createBudget, findConnectors } from '../src/connectors.js';
import { createMemory, recallWeek } from '../src/memory.js';

const [model, limit, effort] = process.argv.slice(2);
const base = await findConnectors();
const budget = createBudget(Number(limit), 0.01);
const ask = createAsk({ base: base.openrouter, model, budget, effort });
const memory = createMemory({ base: base.pinecone, index: 'tellweek', namespace: 'eval-mira' });
const book = new Map(WEEKS.flatMap((w) => fromText(w.say, w.week)).map((s) => [s.id, s]));
if (process.env.REMEMBER) { await memory.remember([...book.values()]); await new Promise((r) => setTimeout(r, 15_000)); }

const rounds = await Promise.all(WEEKS.map(async (w) => {
  const sentences = [...book.values()].filter((s) => s.week === w.week);
  let recalled = [];
  const started = Date.now();
  try {
    const round = await hearWeek(sentences, { ask, recall: async (s) => (recalled = await recallWeek(s, { memory, book })) });
    return { week: w.week, ms: Date.now() - started, recalled: recalled.map((s) => s.id), ...round };
  } catch (error) { return { week: w.week, error: String(error.message) }; }
}));
const run = { model, effort: effort ?? null, at: new Date().toISOString(), costUsd: budget.spent, rounds };
run.score = score(WEEKS, rounds, book);
mkdirSync('eval/results', { recursive: true });
writeFileSync(`eval/results/${run.at.replace(/[:.]/g, '-')}-${model.replace(/\W+/g, '-')}.json`, JSON.stringify(run, null, 1));
for (const r of rounds) {
  console.log(`\nWEEK ${r.week} ${r.error ? `ERROR ${r.error}` : r.heavy ? `HEAVY (${r.by})` : ''} ${r.ms ?? ''}ms`);
  for (const l of r.listeners ?? []) if (l.quote) console.log(`  ${l.who}: "${l.quote.text}"${l.earlier.length ? ` <- ${l.earlier.map((e) => `${e.id} "${e.text}"`).join(' | ')}` : ''}\n     ${l.question}`);
  if (r.dropped?.length) console.log('  dropped', JSON.stringify(r.dropped));
}
console.log(JSON.stringify(run.score, null, 1), 'cost', budget.spent);
