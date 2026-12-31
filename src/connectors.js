// Every outside call goes through the Sprites gateway. No key is ever read here, because none is on the Sprite.
const GATEWAY = process.env.GATEWAY ?? 'http://sprite.internal/v1/gateway';

/** Finds the address of each connector this Sprite may use. */
export async function findConnectors(fetcher = fetch) {
  const res = await fetcher(`${GATEWAY}/list`);
  if (!res.ok) throw new Error(`gateway list: HTTP ${res.status}`);
  const text = await res.text();
  const base = {};
  for (const provider of ['deepgram', 'pinecone', 'openrouter']) {
    const id = text.match(new RegExp(`/v1/gateway/${provider}/([A-Za-z0-9_-]{8,})`))?.[1];
    if (id) base[provider] = `${GATEWAY}/${provider}/${id}`;
  }
  return base;
}

/** Counts real cost and refuses to start a call that could pass the limit. */
export function createBudget(limitUsd, reserveUsd = 0.02) {
  let spent = 0;
  return {
    get spent() { return spent; },
    before() { if (spent + reserveUsd > limitUsd) throw new Error(`spending limit reached: $${spent.toFixed(4)} of $${limitUsd}`); },
    add(usd) { if (!Number.isFinite(usd)) throw new Error('call had no cost'); spent += usd; },
  };
}

export function createAsk({ base, model, budget, fetcher = fetch, maxTokens = 2500, effort }) {
  return async function ask(system, user, schema) {
    budget.before();
    const res = await fetcher(`${base}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ model, max_tokens: maxTokens, usage: { include: true },
        ...(effort ? { reasoning: { effort } } : {}),
        response_format: { type: 'json_schema', json_schema: schema },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.error) throw new Error(`model: HTTP ${res.status} ${JSON.stringify(body?.error ?? '').slice(0, 200)}`);
    budget.add(body.usage?.cost);
    return JSON.parse(body.choices[0].message.content);
  };
}
