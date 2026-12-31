// The web server. One program, two ways to run:
//   demo: open to everyone, keeps nothing a visitor says
//   home: one person's own Tell Week Agent, behind a code, remembers their weeks
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { AUDIO_TYPES, namesIn } from './speech.js';
import { secondsIn } from './length.js';
import { hearWeek } from './round.js';
import { fromText } from './sentences.js';
import { isSubscription } from './push.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };
const HEADERS = {
  'content-security-policy': "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'permissions-policy': 'microphone=(self), camera=(), geolocation=()', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };
const MAX_AUDIO = 1_500_000; // the app records one minute, about half a megabyte
const MAX_SECONDS = 75;
const THINNEST = 750; // bytes a second: speech is not packed smaller than this
const MAX_TEXT = 2500;

class Refuse extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

async function body(req, max) {
  if (Number(req.headers['content-length'] ?? 0) > max) throw new Refuse(413, 'too-long');
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > max) throw new Refuse(413, 'too-long');
    parts.push(part);
  }
  return Buffer.concat(parts);
}
async function json(req) {
  try { return JSON.parse((await body(req, 60_000)).toString()); } catch (e) { throw e instanceof Refuse ? e : new Refuse(400, 'bad-request'); }
}

/** Sentences come back from the browser after the person has fixed them, so nothing in them is trusted. */
export function readSentences(input, week) {
  if (!Array.isArray(input) || input.length > 40) throw new Refuse(400, 'bad-request');
  const out = [];
  for (const s of input) {
    const text = String(s?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const typed = s.start == null; // written, not spoken: there is nothing to play back
    const [start, end] = typed ? [null, null] : [Number(s.start), Number(s.end)];
    if (!typed && !(start >= 0 && end >= start && end < 200)) throw new Refuse(400, 'bad-request');
    out.push({ id: `w${week}s${out.length + 1}`, week, text, start, end });
  }
  if (!out.length) throw new Refuse(422, 'nothing-heard');
  if (out.reduce((n, s) => n + s.text.length, 0) > MAX_TEXT) throw new Refuse(413, 'too-long');
  return out;
}

export function createApp({ mode, publicDir, speech, ask, limits, store, door, memory, recall, pushKey, log = console.log, clock = Date.now }) {
  const home = mode === 'home';
  const waiting = new Map(); // home: a recording between "heard" and "hear it". Never written to disk before the person says yes
  const spoken = new Map(); //  questions the listeners may say out loud
  const keepFew = (map, max) => { while (map.size > max) map.delete(map.keys().next().value); };

  // Fly.io sets this one itself and drops a visitor's own. X-Forwarded-For can be made up, so it is never used.
  const address = (req) => String(req.headers['fly-client-ip'] ?? req.socket.remoteAddress ?? '').replace(/^((?:[0-9a-f]*:){4}).*/i, '$1'); // one home, one IPv6 network
  const inside = (req) => !home || door.knows(/(?:^|; )pass=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]);
  const pass = (value) => ({ 'set-cookie': `pass=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=15552000` });

  const forBrowser = (week) => ({ week: week.week, date: week.date, heavy: week.heavy, kept: week.kept ?? null, listeners: week.listeners });
  const sayable = (who, question) => {
    const id = createHash('sha256').update(`${who}:${question}`).digest('base64url').slice(0, 24);
    spoken.set(id, { who, text: question, audio: null });
    keepFew(spoken, 400);
    return id;
  };
  const withVoices = (listeners) => listeners.map((l) => (l.question ? { ...l, voice: sayable(l.who, l.question) } : l));

  const api = {
    'GET /api/state': async (req) => {
      if (!home) return { mode, open: limits.usd < limits.totalUsd };
      if (!inside(req)) return { mode, locked: true, claimed: door.claimed() };
      const weeks = store.weeks();
      const due = store.read('due', null);
      return { mode, weeks: weeks.map(forBrowser), due, pushKey };
    },
    'POST /api/enter': async (req) => {
      if (!home) throw new Refuse(404, 'not-found');
      const { invite, code } = await json(req);
      if (typeof code !== 'string' || code.length < 6 || code.length > 100) throw new Refuse(400, 'short-code');
      const got = invite ? door.claim(String(invite), code) : door.enter(code);
      if (got === 'wait') throw new Refuse(429, 'wait');
      if (!got) throw new Refuse(403, 'wrong-code');
      return [{ ok: true }, pass(got)];
    },
    'POST /api/listen': async (req) => {
      const type = String(req.headers['content-type'] ?? '').split(';')[0].trim();
      if (!AUDIO_TYPES.includes(type)) throw new Refuse(415, 'bad-audio');
      const audio = await body(req, MAX_AUDIO);
      if (audio.length < 1000) throw new Refuse(422, 'nothing-heard');
      const said = secondsIn(audio, type);
      if (said > MAX_SECONDS) throw new Refuse(413, 'too-long');
      const room = limits.sound(audio.length / THINNEST);
      if (!room) throw new Refuse(429, 'limit-day');
      let seconds = said ?? 60;
      let sentences;
      try {
        const full = home ? null : limits.take(address(req));
        if (full) { seconds = 0; throw new Refuse(429, `limit-${full}`); }
        sentences = await speech.listen(audio, type, 1, home ? namesIn(store.weeks().flatMap((w) => w.sentences)) : [], (real) => { seconds = real; });
      } finally { room.done(seconds); }
      if (!sentences.length) throw new Refuse(422, 'nothing-heard');
      const id = randomUUID();
      waiting.set(id, home ? { audio, type } : {}); // the demo keeps no recording, only the right to one round
      keepFew(waiting, home ? 3 : 200);
      return { id, sentences };
    },
    'POST /api/type': async (req) => {
      const { text } = await json(req);
      const sentences = fromText(String(text ?? '').slice(0, MAX_TEXT), 1);
      if (!sentences.length) throw new Refuse(422, 'nothing-heard');
      const full = home ? null : limits.take(address(req));
      if (full) throw new Refuse(429, `limit-${full}`);
      const id = randomUUID();
      waiting.set(id, {});
      keepFew(waiting, home ? 3 : 200);
      return { id, sentences };
    },
    'POST /api/hear': async (req, onStep) => {
      const input = await json(req);
      const turn = waiting.get(input.id);
      if (!turn) throw new Refuse(409, 'start-again');
      const weeks = home ? store.weeks() : [];
      const last = weeks.at(-1);
      const redo = Boolean(input.again && last && !last.heavy && last.listeners.every((l) => !l.question)); // a week nobody could ask about may be told again
      const number = (last?.week ?? 0) + (redo ? 0 : 1);
      const sentences = readSentences(input.sentences, number);
      waiting.delete(input.id);
      let round;
      try {
        round = await hearWeek(sentences, { ask, onStep, recall: home ? recall : async () => [] });
      } catch (error) { waiting.set(input.id, turn); throw error; }
      const listeners = withVoices(round.listeners);
      if (!home) return { week: 1, heavy: round.heavy, listeners };
      const week = { week: number, date: new Date(clock()).toISOString(), type: turn.type, sentences, heavy: round.heavy, listeners, kept: null };
      if (redo) await memory.forget(last.sentences.map((s) => s.id)).catch((e) => log('forget failed:', e.message));
      store.saveWeek(week, turn.audio);
      if (!round.heavy) await memory.remember(sentences).catch((e) => log('remember failed:', e.message));
      return forBrowser(week);
    },
    'POST /api/keep': async (req) => {
      if (!home) throw new Refuse(404, 'not-found');
      const { week, who } = await json(req);
      const found = store.weeks().find((w) => w.week === week);
      const listener = found?.listeners.find((l) => l.who === who && l.question);
      if (!listener) throw new Refuse(404, 'not-found');
      store.updateWeek(week, { kept: { who, name: listener.name, question: listener.question, asked: false } });
      store.write('due', null);
      return { ok: true };
    },
    'POST /api/push': async (req) => {
      if (!home) throw new Refuse(404, 'not-found');
      const { subscription } = await json(req);
      if (!isSubscription(subscription)) throw new Refuse(400, 'bad-request');
      const all = store.read('phones', []).filter((s) => s.endpoint !== subscription.endpoint);
      store.write('phones', [...all, { endpoint: subscription.endpoint, keys: subscription.keys }].slice(-10));
      return { ok: true };
    },
    'POST /api/forget': async () => {
      if (!home) throw new Refuse(404, 'not-found');
      const ids = store.weeks().flatMap((w) => w.sentences.map((s) => s.id));
      if (ids.length) await memory.forget(ids);
      store.forgetAll();
      for (const name of ['due', 'phones']) store.write(name, name === 'phones' ? [] : null);
      waiting.clear();
      spoken.clear();
      return { ok: true };
    },
  };

  async function sound(url, res, head) {
    const voice = /^\/api\/voice\/([\w-]{24})$/.exec(url)?.[1];
    if (voice) {
      const line = spoken.get(voice) ?? (home && store.weeks().flatMap((w) => w.listeners).map((l) => l.voice === voice && { who: l.who, text: l.question }).find(Boolean));
      if (!line) throw new Refuse(404, 'not-found');
      spoken.set(voice, line);
      line.audio ??= speech.speak(line.text, line.who).catch((error) => { line.audio = null; throw error; }); // asked for twice, paid for once
      const audio = await line.audio;
      res.writeHead(200, { ...head, 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' }).end(audio);
      return true;
    }
    const week = home && /^\/api\/audio\/(\d{1,4})$/.exec(url)?.[1];
    if (!week) return false;
    const recording = store.recording(week);
    if (!recording) throw new Refuse(404, 'not-found');
    res.writeHead(200, { ...head, 'content-type': store.weeks().find((w) => w.week === Number(week))?.type ?? 'application/octet-stream', 'cache-control': 'private, no-store' }).end(recording);
    return true;
  }

  function page(url, req, res) {
    const path = normalize(url === '/' ? '/index.html' : url);
    if (path.includes('..') || path.includes('\0') || path.split(sep).some((p) => p.startsWith('.'))) throw new Refuse(404, 'not-found');
    let info;
    try { info = statSync(join(publicDir, path)); } catch { throw new Refuse(404, 'not-found'); }
    if (!info.isFile()) throw new Refuse(404, 'not-found');
    const tag = `"${info.size}-${Math.round(info.mtimeMs)}"`;
    const fresh = /\.(jpg|png|woff2|mp3)$/.test(path) ? 'public, max-age=86400' : 'no-cache';
    const head = { ...HEADERS, 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': fresh, etag: tag };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    res.writeHead(200, { ...head, 'content-length': info.size });
    if (req.method === 'HEAD') res.end(); else createReadStream(join(publicDir, path)).pipe(res);
  }

  return async function handler(req, res) {
    const head = { ...HEADERS, 'cache-control': 'no-store' };
    try {
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const route = api[`${req.method} ${url}`];
      if (req.method === 'POST' && req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) throw new Refuse(403, 'not-here');
      if (route) {
        if (!inside(req) && !['/api/state', '/api/enter'].includes(url)) throw new Refuse(401, 'locked');
        if (req.headers.accept === 'application/x-ndjson') { // the same answer, with a line for each step on the way
          const line = (value) => res.write(`${JSON.stringify(value)}\n`);
          const start = () => { if (!res.headersSent) res.writeHead(200, { ...head, 'content-type': 'application/x-ndjson', 'x-accel-buffering': 'no' }); };
          try {
            const done = await route(req, (step) => { start(); line({ step }); });
            start();
            line({ done });
            res.end();
          } catch (error) {
            if (!res.headersSent) throw error;
            if (!(error instanceof Refuse)) log(new Date().toISOString(), req.method, error.message);
            line({ error: error instanceof Refuse ? error.code : error.limit ? 'limit-total' : 'try-again' });
            res.end();
          }
          return;
        }
        const out = await route(req);
        const [value, extra] = Array.isArray(out) ? out : [out, {}];
        res.writeHead(200, { ...head, ...extra, 'content-type': 'application/json' }).end(JSON.stringify(value));
        return;
      }
      if (url.startsWith('/api/')) {
        if (!inside(req)) throw new Refuse(401, 'locked');
        if (req.method === 'GET' && await sound(url, res, head)) return;
        throw new Refuse(404, 'not-found');
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw new Refuse(405, 'not-found');
      page(url, req, res);
    } catch (error) {
      const refused = error instanceof Refuse;
      const status = refused ? error.status : error.limit ? 429 : 502;
      if (!refused) log(new Date().toISOString(), req.method, error.message); // never the person's words
      if (res.headersSent) { res.destroy(); return; }
      if (!req.complete) { res.setHeader('connection', 'close'); req.resume(); } // let a refused upload end quietly
      res.writeHead(status, { ...head, 'content-type': 'application/json' }).end(JSON.stringify({ error: refused ? error.code : error.limit ? 'limit-total' : 'try-again' }));
    }
  };
}
