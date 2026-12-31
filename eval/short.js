// Short weeks, the way someone trying the demo for the first time talks. Written for this test, nobody is real.
//   node eval/short.js <model> <limit in dollars>      expects: at least one question in the first six, none in the last two
import { mkdirSync, writeFileSync } from 'node:fs';
import { fromText } from '../src/sentences.js';
import { hearWeek } from '../src/round.js';
import { createAsk, createBudget, findConnectors } from '../src/connectors.js';

export const SHORT = [
  { say: 'Hi. I worked on my hackathon project this week. It was hard. I slept very late. I am tired. But I like it. My friend helped me. Thank you.', speaks: true },
  { say: 'Hello, this is a test. I went to the gym on Monday. I had a meeting with my boss. It was good. I ate pizza.', speaks: true },
  { say: 'This week I finished my exam. I studied a lot. My mother called me. I did not answer. I will call her tomorrow.', speaks: true },
  { say: 'I started a new course. Then I stopped. I do not know why. Work is okay. I watched a movie with my brother.', speaks: true },
  { say: 'I am building a mobile app. I also have two other projects. And I have a job. It is a lot. But it is fun.', speaks: true },
  { say: 'My week was good. I cooked for my friends for the first time. They liked it. It was nothing special.', speaks: true },
  { say: 'Hello hello. Testing, one two three. Is this working? Okay.', speaks: false },
  { say: 'It rained. I was at home. It was a normal week.', speaks: false },
];
const [model, limit] = process.argv.slice(2);
const budget = createBudget(Number(limit), 0.01);
const ask = createAsk({ base: (await findConnectors()).openrouter, model, effort: 'low', budget });
const rounds = await Promise.all(SHORT.map(async (w, n) => ({ n, say: w.say, wanted: w.speaks, ...(await hearWeek(fromText(w.say, 1), { ask, recall: async () => [] })) })));
let right = 0;
for (const r of rounds) {
  const spoke = r.listeners.filter((l) => l.question);
  if (Boolean(spoke.length) === r.wanted && !r.heavy) right++;
  console.log(`\n${r.n} ${r.heavy ? 'HEAVY ' : ''}${Boolean(spoke.length) === r.wanted ? 'ok' : 'WRONG'} ${JSON.stringify(r.dropped.map((d) => [d.who, d.why, d.question]))}`);
  for (const l of spoke) console.log(`  ${l.who}: "${l.quote.text}" ${l.question}`);
}
console.log('\nright', right, 'of', rounds.length, 'cost', budget.spent);
mkdirSync('eval/results', { recursive: true });
writeFileSync(`eval/results/short-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, JSON.stringify({ model, costUsd: budget.spent, right, of: rounds.length, rounds }, null, 1));
