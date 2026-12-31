// How much the public demo may be used. Counts survive a restart. A visitor's address is never written down:
// only a short fingerprint made with a key that changes every day.
import { createHash, randomBytes } from 'node:crypto';

const today = (now) => new Date(now).toISOString().slice(0, 10);

export function createLimits({ store, perVisitor, perDay, totalUsd, clock = Date.now }) {
  const load = () => {
    const saved = store.read('usage', { usd: 0 });
    if (saved.day !== today(clock())) return { usd: saved.usd ?? 0, day: today(clock()), salt: randomBytes(16).toString('hex'), count: 0, visitors: {} };
    return saved;
  };
  return {
    get usd() { return load().usd; },
    /** Takes one turn, or says why not. */
    take(address) {
      const use = load();
      if (use.usd >= totalUsd) return 'total';
      if (use.count >= perDay) return 'day';
      const who = createHash('sha256').update(`${use.salt}:${address}`).digest('hex').slice(0, 16);
      if ((use.visitors[who] ?? 0) >= perVisitor) return 'visitor';
      use.visitors[who] = (use.visitors[who] ?? 0) + 1;
      use.count++;
      store.write('usage', use);
      return null;
    },
    /** The same shape as a budget, but it remembers what was spent. */
    budget: {
      before() { if (load().usd + 0.02 > totalUsd) throw Object.assign(new Error('spending limit reached'), { limit: 'total' }); },
      add(usd) {
        if (!Number.isFinite(usd)) throw new Error('call had no cost');
        const use = load();
        use.usd += usd;
        store.write('usage', use);
      },
    },
  };
}
