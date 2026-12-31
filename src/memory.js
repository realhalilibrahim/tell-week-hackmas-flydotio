// Finds earlier sentences by meaning. Pinecone gets the text once to read its meaning and does not store it
// (store_text: false). The sentences themselves stay in a file on the Sprite.
const HEADERS = { 'content-type': 'application/json', 'x-pinecone-api-version': '2026-10' };

export const INDEX_SCHEMA = { fields: {
  said: { type: 'string', embed: { model: 'llama-text-embed-v2', dimension: 1024 }, store_text: false },
} }; // "week" is sent with each sentence and can be filtered without being declared

/** Runs at most `size` jobs at a time: the gateway refuses a burst ("bridge stream limit exceeded"). */
export function createQueue(size) {
  let running = 0;
  const waiting = [];
  const next = () => { if (running < size && waiting.length) { running++; waiting.shift()(); } };
  return (job) => new Promise((resolve, reject) => {
    waiting.push(() => job().then(resolve, reject).finally(() => { running--; next(); }));
    next();
  });
}
const BUSY = new Set([429, 502, 503]);

export function createMemory({ base, index, namespace, fetcher = fetch, minScore = 0.3, wait = 400 }) {
  const queue = createQueue(3);
  const call = (path, body, method) => queue(() => attempt(path, body, method, 3));
  const attempt = async (path, body, method = 'POST', triesLeft) => {
    const res = await fetcher(`${base}${path}`, { method, headers: HEADERS, signal: AbortSignal.timeout(30_000),
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const text = await res.text();
    if (BUSY.has(res.status) && triesLeft > 0) {
      await new Promise((r) => setTimeout(r, wait * 2 ** (3 - triesLeft)));
      return attempt(path, body, method, triesLeft - 1);
    }
    if (!res.ok) throw new Error(`pinecone ${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : {};
  };
  const space = `/indexes/${index}/namespaces/${encodeURIComponent(namespace)}/documents`;
  return {
    createIndex: () => call('/indexes', { name: index, schema: INDEX_SCHEMA }),
    describe: () => call(`/indexes/${index}`, null, 'GET'),
    remember: (sentences) => call(`${space}/upsert`, { documents: sentences.map((s) => ({ _id: s.id, said: s.text, week: s.week })) }),
    forget: (ids) => call(`${space}/delete`, { ids }),
    async search(text, beforeWeek, topK = 4) {
      const found = await call(`${space}/search`, { top_k: topK, filter: { week: { $lt: beforeWeek } },
        score_by: [{ type: 'embed', fields: ['said'], query: text }], include_fields: ['week'] });
      return (found.matches ?? []).map((m) => ({ id: m._id ?? m.id, score: m._score ?? m.score })).filter((m) => m.score >= minScore);
    },
  };
}

/** Best earlier sentences for a whole week, looked up in the book kept on the Sprite. */
export async function recallWeek(sentences, { memory, book, keep = 12 }) {
  const best = new Map();
  await Promise.all(sentences.map(async (s) => {
    for (const m of await memory.search(s.text, s.week)) best.set(m.id, Math.max(m.score, best.get(m.id) ?? -1));
  }));
  return [...best].sort((a, b) => b[1] - a[1]).map(([id]) => book.get(id)).filter(Boolean).slice(0, keep)
    .sort((a, b) => a.week - b.week);
}
