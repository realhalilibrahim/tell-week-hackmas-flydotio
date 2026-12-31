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

/** `model` answers. If it is busy or down, `spare` answers instead: new OpenRouter accounts get 20 calls a minute per model. */
export function createAsk({ base, model, spare = null, budget, fetcher = fetch, maxTokens = 2500, effort }) {
  async function once(name, system, user, schema) {
    budget.before();
    const res = await fetcher(`${base}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({ model: name, max_tokens: maxTokens, usage: { include: true },
        ...(effort ? { reasoning: { effort } } : {}),
        response_format: { type: 'json_schema', json_schema: schema },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    const body = await res.json().catch(() => null);
    const status = body?.error?.code ?? res.status;
    if (!res.ok || body?.error) throw Object.assign(new Error(`model: HTTP ${status} ${JSON.stringify(body?.error?.message ?? '').slice(0, 160)}`), { busy: status === 429 || status >= 500 });
    budget.add(body.usage?.cost);
    return JSON.parse(body.choices[0].message.content);
  }
  return async function ask(system, user, schema) {
    try { return await once(model, system, user, schema); } catch (error) {
      if (!spare || error.limit) throw error;
      if (!(error.busy || error.name === 'TimeoutError' || error instanceof SyntaxError)) throw error;
      return once(spare, system, user, schema);
    }
  };
}
