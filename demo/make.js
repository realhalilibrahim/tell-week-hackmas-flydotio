// Makes Mira's twelve weeks once, inside a Sprite, with the same code a real week goes through:
// speak it, listen to it, let the five listeners hear it, speak their questions.
//   node demo/make.js <limit in dollars> [only this week]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { MIRA } from './mira.js';
import { createAsk, createBudget, findConnectors } from '../src/connectors.js';
import { createMemory, recallWeek } from '../src/memory.js';
import { hearWeek } from '../src/round.js';
import { createSpeech } from '../src/speech.js';

const out = new URL('../public/demo/', import.meta.url);
mkdirSync(out, { recursive: true });
const base = await findConnectors();
const speech = createSpeech({ base: base.deepgram });
const budget = createBudget(Number(process.argv[2]), 0.01);
const model = 'anthropic/claude-sonnet-5.6';
const ask = createAsk({ base: base.openrouter, model, budget, effort: 'low' });
const memory = createMemory({ base: base.pinecone, index: 'tellweek', namespace: 'mira' });
const book = new Map();
const save = async (name, make) => { if (!existsSync(new URL(name, out))) writeFileSync(new URL(name, out), await make()); return readFileSync(new URL(name, out)); };

// What a person would correct on the "Is this what you said?" screen.
const FIXES = { 12: [/\bData's\b/g, "Dana's"] };
const only = Number(process.argv[3]) || null;
const before = only ? JSON.parse(readFileSync(new URL('mira.json', out))) : null;

const weeks = [];
for (const [n, text] of MIRA.entries()) {
  const week = n + 1;
  const audio = `week-${week}.mp3`;
  const sentences = await speech.listen(await save(audio, () => speech.speak(text, 'mira')), 'audio/mpeg', week);
  for (const s of sentences) if (FIXES[week]) s.text = s.text.replace(...FIXES[week]);
  for (const s of sentences) book.set(s.id, s);
  await memory.remember(sentences);
  weeks.push({ week, audio, sentences });
}
await new Promise((r) => setTimeout(r, 12_000)); // Pinecone needs a moment before new sentences can be found

for (const [n, w] of weeks.entries()) {
  if (only && w.week !== only) { weeks[n] = before.weeks[n]; continue; }
  const round = await hearWeek(w.sentences, { ask, recall: (s) => recallWeek(s, { memory, book }) });
  if (round.heavy) throw new Error(`week ${w.week} was called heavy`);
  w.listeners = round.listeners;
  for (const l of w.listeners) if (l.question) { l.audio = `week-${w.week}-${l.who}.mp3`; if (only) rmSync(new URL(l.audio, out), { force: true }); await save(l.audio, () => speech.speak(l.question, l.who)); }
  const spoke = w.listeners.filter((l) => l.question);
  const kept = ['friend', 'skeptic', 'strategist', 'witness', 'pulse'].map((who) => spoke.find((l) => l.who === who)).find(Boolean);
  w.kept = kept ? { who: kept.who, name: kept.name, question: kept.question } : null;
  // words with times, for the text that lights up while she talks
  w.words = w.sentences.flatMap((s) => { const parts = s.text.split(' '); const step = (s.end - s.start) / parts.length; return parts.map((t, i) => ({ text: t, start: +(s.start + i * step).toFixed(2), end: +(s.start + (i + 1) * step).toFixed(2) })); });
  delete w.sentences;
  console.log(`\nWEEK ${w.week}  kept: ${kept?.who ?? '-'}`);
  for (const l of spoke) console.log(`  ${l.who}: "${l.quote.text}"${l.earlier.map((e) => ` <- w${e.week} "${e.text}"`).join('')}\n     ${l.question}`);
}
writeFileSync(new URL('mira.json', out), JSON.stringify({ note: 'Mira is made up. Her voice and the listeners are synthetic.', model, made: new Date().toISOString(), costUsd: +(budget.spent + (before?.costUsd ?? 0)).toFixed(4), weeks }));
console.log('\ncost', budget.spent);
