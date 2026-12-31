// The real server with stand-ins for Deepgram, Pinecone and the model. Costs nothing.
//   MODE=home node dev/fake.js   opens it on http://localhost:8080
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createDoor } from '../src/door.js';
import { createLimits } from '../src/limits.js';
import { createKeys } from '../src/push.js';
import { createStore } from '../src/store.js';

export const SAID = [['I finished the report on Tuesday.', 0.2, 2], ['My brother asked me to call him and I did not.', 2.2, 5], ['I am tired but it was a good week.', 5.2, 7.4]]
  .map(([text, start, end], n) => ({ id: `w1s${n + 1}`, week: 1, text, start, end }));

export function fakeApp({ mode = 'demo', perVisitor = 3, perDay = 50, soundPerDay, seconds = 8, dir = mkdtempSync(join(tmpdir(), 'tw-')), clock, answer } = {}) {
  const store = createStore(dir);
  const calls = { listen: 0, ask: 0, speak: 0, remembered: [], forgotten: [], logs: [] };
  const ask = answer ?? (async (system, user, schema) => {
    calls.ask++;
    if (process.env.SLOW) await new Promise((r) => setTimeout(r, Number(process.env.SLOW)));
    if (schema.name === 'care') return { heavy: /heavy/.test(user) };
    const ids = schema.schema.properties.listeners.items.properties.sentence.enum;
    if (/nothing new/.test(user)) return { listeners: [] };
    const past = schema.schema.properties.listeners.items.properties.earlier.items.enum[1];
    return { listeners: [
      { who: 'friend', sentence: ids[2] ?? ids[1], earlier: [], question: 'Is your brother still waiting for that call?' },
      { who: 'pulse', sentence: ids[3] ?? 'none', earlier: [], question: 'What made it good while you were tired?' },
      ...(past ? [{ who: 'skeptic', sentence: ids[1], earlier: [past], question: 'What was different about finishing it this time?' }] : []),
    ] };
  });
  const limits = Object.assign(createLimits({ store, perVisitor, perDay, soundPerDay, totalUsd: 1, clock }), { totalUsd: 1 });
  const door = createDoor({ store, clock });
  const app = createApp({ mode, publicDir: fileURLToPath(new URL('../public', import.meta.url)), store, door, limits, ask, clock,
    pushKey: createKeys().publicKey, log: (...a) => calls.logs.push(a.join(' ')),
    speech: { listen: async (audio, type, week, names, heard) => { calls.listen++; heard(seconds); return SAID.map((s) => ({ ...s })); },
      speak: async () => { calls.speak++; return readFileSync(new URL('../public/demo/week-1-friend.mp3', import.meta.url)); } },
    memory: { remember: async (s) => calls.remembered.push(...s), forget: async (ids) => calls.forgotten.push(...ids) },
    recall: async (now) => store.weeks().filter((w) => w.week < now[0].week).flatMap((w) => w.sentences) });
  return { app, store, door, limits, calls };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.env.MODE ?? 'demo';
  const { app, door } = fakeApp({ mode, perVisitor: 1000, perDay: 1000 });
  const port = Number(process.env.PORT ?? 8080);
  createServer(app).listen(port, () => console.log(`http://localhost:${port}/${mode === 'home' ? `#invite=${door.invite()}` : ''}`));
}
