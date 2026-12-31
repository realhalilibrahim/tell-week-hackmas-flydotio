// Starts Tell Week Agent on a Sprite.
//   MODE=demo|home  PORT=8080  DATA=/home/sprite/data
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './src/app.js';
import { createAsk, findConnectors } from './src/connectors.js';
import { createDoor } from './src/door.js';
import { createLimits } from './src/limits.js';
import { createMemory, recallWeek } from './src/memory.js';
import { createKeys } from './src/push.js';
import { createSpeech } from './src/speech.js';
import { createStore } from './src/store.js';

const mode = process.env.MODE === 'home' ? 'home' : 'demo';
const store = createStore(process.env.DATA ?? '/home/sprite/data');
const base = await findConnectors();
for (const name of ['deepgram', 'pinecone', 'openrouter']) if (!base[name]) throw new Error(`the ${name} connector is not open to this Sprite`);

// Spending: the key itself also has a $2 limit at OpenRouter.
const limits = Object.assign(createLimits({ store, perVisitor: 4, perDay: 80, totalUsd: mode === 'home' ? 0.4 : 1.2 }), { totalUsd: mode === 'home' ? 0.4 : 1.2 });
const ask = createAsk({ base: base.openrouter, model: 'anthropic/claude-sonnet-5.6', spare: 'anthropic/claude-haiku-5.5', effort: 'low', budget: limits.budget });
const memory = createMemory({ base: base.pinecone, index: 'tellweek', namespace: process.env.SPACE ?? `me-${mode}` });
const recall = (sentences) => recallWeek(sentences, { memory, book: new Map(store.weeks().flatMap((w) => w.sentences).map((s) => [s.id, s])) });

const door = createDoor({ store });
let pushKey = null;
if (mode === 'home') {
  if (!store.read('push', null)) store.write('push', createKeys());
  pushKey = store.read('push').publicKey;
}

const handler = createApp({ mode, publicDir: fileURLToPath(new URL('./public', import.meta.url)), speech: createSpeech({ base: base.deepgram }),
  ask, limits, store, door, memory, recall, pushKey });
const port = Number(process.env.PORT ?? 8080);
createServer({ requestTimeout: 90_000 }, handler).listen(port, '0.0.0.0', () => console.log(`Tell Week Agent (${mode}) on ${port}`));
