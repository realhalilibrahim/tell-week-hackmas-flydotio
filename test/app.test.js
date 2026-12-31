import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fakeApp, SAID } from '../dev/fake.js';
import { nextQuestion, wake } from '../wake.js';
import { createLimits } from '../src/limits.js';

async function run(options, body) {
  const fake = fakeApp(options);
  const server = createServer(fake.app);
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const go = async (path, { method = 'GET', data, type = 'application/json', headers = {} } = {}) => {
    const res = await fetch(url + path, { method, body: data === undefined ? undefined : type === 'application/json' ? JSON.stringify(data) : data, headers: { 'content-type': type, ...(cookie ? { cookie } : {}), ...headers } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let value = text;
    try { value = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, value, headers: res.headers };
  };
  const post = (path, data, more) => go(path, { method: 'POST', data, ...more });
  const talk = () => go('/api/listen', { method: 'POST', data: new Uint8Array(5000), type: 'audio/webm;codecs=opus' });
  try { await body({ ...fake, go, post, talk, forgetCookie: () => { cookie = ''; } }); } finally { server.close(); server.closeAllConnections(); }
}
const files = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile());
const everything = (dir) => files(dir).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

test('demo: a visitor is heard, and nothing they said is on the disk', () => run({}, async ({ talk, post, go, store, calls }) => {
  const heard = await talk();
  assert.deepEqual(heard.value.sentences.map((s) => s.text), SAID.map((s) => s.text));
  const round = await post('/api/hear', heard.value);
  assert.equal(round.status, 200);
  const friend = round.value.listeners.find((l) => l.who === 'friend');
  assert.equal(friend.quote.text, SAID[1].text);
  assert.equal((await go(`/api/voice/${friend.voice}`)).status, 200);
  const disk = everything(store.dir);
  for (const s of SAID) assert.ok(!disk.includes(s.text));
  assert.ok(!disk.includes('127.0.0.1'), 'no address either');
  assert.deepEqual(files(store.dir), ['usage.json']);
  assert.equal(calls.remembered.length, 0);
}));
test('demo: corrected words are the words that are quoted', () => run({}, async ({ talk, post }) => {
  const { value } = await talk();
  value.sentences[1].text = 'My sister asked me to call her and I did not.';
  value.sentences[0].text = '  ';
  const round = await post('/api/hear', value);
  assert.deepEqual(round.value.listeners.filter((l) => l.quote).map((l) => l.quote.text), ['I am tired but it was a good week.']);
}));
test('demo: one recording gives one round, and made-up ids give none', () => run({}, async ({ talk, post }) => {
  const { value } = await talk();
  await post('/api/hear', value);
  assert.equal((await post('/api/hear', value)).status, 409);
  assert.equal((await post('/api/hear', { ...value, id: 'x' })).status, 409);
}));
test('demo: a visitor has a few turns a day, everyone together has a limit', () => run({ perVisitor: 2, perDay: 3 }, async ({ go, talk, calls }) => {
  const as = (who) => go('/api/listen', { method: 'POST', data: new Uint8Array(5000), type: 'audio/webm', headers: { 'fly-client-ip': who, 'x-forwarded-for': String(Math.random()) } });
  assert.deepEqual([(await as('a')).status, (await as('a')).status], [200, 200]);
  assert.equal((await as('a')).value.error, 'limit-visitor');
  assert.equal((await as('b')).status, 200);
  assert.equal((await as('c')).value.error, 'limit-day');
  assert.equal((await talk()).status, 429);
  assert.equal(calls.listen, 3);
}));
test('the budget is remembered after a restart and stops new turns', () => run({}, async ({ store, limits, talk }) => {
  limits.budget.add(0.99);
  assert.throws(() => createLimits({ store, perVisitor: 1, perDay: 1, totalUsd: 1 }).budget.before(), /limit/);
  limits.budget.add(0.02);
  assert.equal((await talk()).value.error, 'limit-total');
}));
test('heavy words silence everyone', () => run({}, async ({ talk, post }) => {
  const { value } = await talk();
  value.sentences[0].text = 'This is a heavy thing to say.';
  const round = await post('/api/hear', value);
  assert.equal(round.value.heavy, true);
  assert.ok(round.value.listeners.every((l) => !l.question));
}));
test('odd input is refused, and errors never repeat what was said', () => run({ answer: async () => { throw new Error('model down'); } }, async ({ go, post, talk, calls }) => {
  assert.equal((await go('/api/listen', { method: 'POST', data: 'x', type: 'text/plain' })).status, 415);
  assert.equal((await go('/api/listen', { method: 'POST', data: new Uint8Array(4_100_000), type: 'audio/webm' })).status, 413);
  assert.equal((await go('/api/hear', { method: 'POST', data: '{', type: 'text/plain' })).status, 400);
  assert.equal((await post('/api/hear', {}, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  const { value } = await talk();
  for (const sentences of ['x', [], [{ text: 'a', start: 5, end: 1 }], [{ text: 'a'.repeat(3000), start: 0, end: 1 }]]) assert.ok([400, 413, 422].includes((await post('/api/hear', { id: value.id, sentences })).status));
  const failed = await post('/api/hear', value);
  assert.deepEqual([failed.status, failed.value], [502, { error: 'try-again' }]);
  assert.ok(calls.logs.length && !calls.logs.join().includes('brother'));
  assert.equal((await post('/api/hear', value)).status, 502, 'the same recording can be tried again');
}));
test('files outside the public folder cannot be read', () => run({}, async ({ go }) => {
  for (const path of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/.env', '/scene', '/nope']) assert.equal((await go(path)).status, 404, path);
  const page = await go('/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
}));
test('demo has no private doors', () => run({}, async ({ post, go }) => {
  for (const path of ['/api/keep', '/api/push', '/api/enter']) assert.equal((await post(path, { code: 'abcdef' })).status, 404, path);
  assert.equal((await post('/api/forget', {})).status, 404);
  assert.equal((await go('/api/audio/1')).status, 404);
}));

const own = (body, options = {}) => run({ mode: 'home', ...options }, async (t) => {
  const invite = t.door.invite();
  assert.equal((await t.post('/api/enter', { invite, code: 'snow-window' })).status, 200);
  await body({ ...t, invite });
});
test('home: closed without the code, for every door', () => run({ mode: 'home' }, async ({ go, post, talk }) => {
  assert.deepEqual((await go('/api/state')).value, { mode: 'home', locked: true, claimed: false });
  assert.equal((await talk()).status, 401);
  for (const path of ['/api/hear', '/api/keep', '/api/push', '/api/forget']) assert.equal((await post(path, {})).status, 401, path);
  for (const path of ['/api/audio/1', `/api/voice/${'a'.repeat(24)}`]) assert.equal((await go(path)).status, 401, path);
}));
test('home: the private link works once, then only the code opens it', () => own(async ({ post, go, invite, forgetCookie, store }) => {
  forgetCookie();
  assert.equal((await post('/api/enter', { invite, code: 'someone-else' })).status, 403);
  assert.equal((await post('/api/enter', { code: 'wrong-code' })).status, 403);
  assert.equal((await go('/api/state')).value.locked, true);
  assert.equal((await post('/api/enter', { code: 'snow-window' })).status, 200);
  assert.equal((await go('/api/state')).value.locked, undefined);
  assert.ok(!everything(store.dir).includes('snow-window'));
}));
test('home: ten wrong codes close the door for a while', () => own(async ({ post, forgetCookie }) => {
  forgetCookie();
  for (let i = 0; i < 10; i++) assert.equal((await post('/api/enter', { code: 'wrong-code' })).status, 403);
  assert.equal((await post('/api/enter', { code: 'snow-window' })).status, 429);
}));
test('home: weeks are kept, linked, asked again and can all be deleted', () => own(async ({ talk, post, go, store, calls }) => {
  await post('/api/hear', (await talk()).value);
  const second = (await post('/api/hear', (await talk()).value)).value;
  assert.equal(second.week, 2);
  const skeptic = second.listeners.find((l) => l.who === 'skeptic');
  assert.equal(skeptic.earlier[0].id, 'w1s1');
  assert.equal((await go('/api/audio/1')).status, 200);
  assert.equal(calls.remembered.length, 6);
  assert.equal((await post('/api/keep', { week: 2, who: 'strategist' })).status, 404, 'a quiet listener has nothing to keep');
  assert.equal((await post('/api/keep', { week: 2, who: 'friend' })).status, 200);
  const sent = [];
  store.write('phones', [{ endpoint: 'a' }, { endpoint: 'old' }]);
  const result = await wake({ store, sendTo: async (phone, message) => { sent.push(message); return phone.endpoint === 'old' ? 'gone' : 'sent'; } });
  assert.deepEqual(result, { asked: 'Is your brother still waiting for that call?', sent: 1 });
  assert.equal(sent[0].title, 'Socializer has one question for you');
  assert.deepEqual(store.read('phones'), [{ endpoint: 'a' }]);
  assert.equal((await go('/api/state')).value.due.question, 'Is your brother still waiting for that call?');
  assert.equal((await wake({ store, sendTo: async () => 'sent' })).asked, 'How was your week?', 'the same question is not asked twice');
  await post('/api/forget', {});
  assert.deepEqual(calls.forgotten, ['w1s1', 'w1s2', 'w1s3', 'w2s1', 'w2s2', 'w2s3']);
  assert.deepEqual((await go('/api/state')).value.weeks, []);
  assert.equal((await go('/api/audio/1')).status, 404);
  assert.ok(!everything(store.dir).includes('brother'));
}));
test('a typed week works, has nothing to play, and counts as a turn', () => run({ perVisitor: 1 }, async ({ post }) => {
  const typed = (await post('/api/type', { text: 'I wrote this. My brother called and I did not answer. Good week.' })).value;
  assert.equal(typed.sentences.length, 3);
  const round = (await post('/api/hear', typed)).value;
  assert.equal(round.listeners.find((l) => l.who === 'friend').quote.start, null);
  assert.equal((await post('/api/type', { text: 'Again.' })).status, 429);
  assert.equal((await post('/api/type', { text: '  ' })).status, 422);
}));
test('the steps on screen come from the server, and the last line is the same answer', () => run({}, async ({ talk, post }) => {
  const { value } = await talk();
  const { value: text } = await post('/api/hear', value, { headers: { accept: 'application/x-ndjson' } });
  const lines = text.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.slice(0, 3), [{ step: 'read' }, { step: 'remember' }, { step: 'listen' }]);
  assert.equal(lines[3].done.listeners.length, 5);
}));
test('an error halfway is told in the stream, without details', () => run({ answer: async () => { throw Object.assign(new Error('secret detail'), { code: 'ECONNRESET' }); } }, async ({ talk, post }) => {
  const { value: text } = await post('/api/hear', (await talk()).value, { headers: { accept: 'application/x-ndjson' } });
  assert.deepEqual(JSON.parse(text.trim().split('\n').at(-1)), { error: 'try-again' });
}));
test('home: a week in which everybody stayed quiet can be told again, any other week cannot', () => own(async ({ talk, post, go, calls }) => {
  const quiet = (await talk()).value;
  quiet.sentences[0].text = 'There is nothing new.';
  assert.equal((await post('/api/hear', quiet)).value.week, 1);
  assert.equal((await post('/api/hear', { ...(await talk()).value, again: true })).value.week, 1);
  assert.deepEqual(calls.forgotten, ['w1s1', 'w1s2', 'w1s3']);
  assert.equal((await post('/api/hear', { ...(await talk()).value, again: true })).value.week, 2);
  assert.equal((await go('/api/state')).value.weeks.length, 2);
}));
test('nothing to ask means nobody is disturbed', () => assert.equal(nextQuestion([]), null));
test('every sound in Mira’s story exists, and every question belongs to a real sentence', () => {
  const dir = new URL('../public/demo/', import.meta.url);
  const { weeks } = JSON.parse(readFileSync(new URL('mira.json', dir)));
  assert.equal(weeks.length, 12);
  for (const w of weeks) {
    assert.ok(existsSync(new URL(w.audio, dir)));
    const text = w.words.map((x) => x.text).join(' ');
    for (const l of w.listeners.filter((x) => x.question)) {
      assert.ok(existsSync(new URL(l.audio, dir)), l.audio);
      assert.ok(text.includes(l.quote.text));
      for (const e of l.earlier) assert.ok(weeks[e.week - 1].words.map((x) => x.text).join(' ').includes(e.text) && e.week < w.week);
    }
  }
});
test('a long recording is refused before anyone is paid to hear it', () => run({}, async ({ go, calls }) => {
  const long = Buffer.concat([Buffer.from([0x1f, 0x43, 0xb6, 0x75, 0xff, 0xe7, 0x84, 0, 1, 0x86, 0xa0]), Buffer.alloc(2000)]); // a part that starts at 100 s
  const res = await go('/api/listen', { method: 'POST', data: long, type: 'audio/webm' });
  assert.deepEqual([res.status, res.value.error, calls.listen], [413, 'too-long', 0]);
  assert.equal((await go('/api/listen', { method: 'POST', data: new Uint8Array(5000), type: 'audio/mpeg' })).status, 415);
}));
test('the real length counts, so a file that hides it closes the day', () => {
  return run({ seconds: 95, soundPerDay: 100 }, async ({ talk, store, calls }) => {
    assert.equal((await talk()).status, 200);
    assert.equal(store.read('usage').seconds, 95);
    assert.equal((await talk()).value.error, 'limit-day');
    assert.equal(calls.listen, 1);
  });
});
test('recordings sent at the same moment cannot pass the limit together', () => run({ mode: 'demo', perVisitor: 50, soundPerDay: 100 }, async ({ limits }) => {
  const rooms = [1, 2, 3].map(() => limits.sound(40));
  assert.deepEqual(rooms.map(Boolean), [true, true, false]);
  rooms[0].done(5); rooms[0].done(5);
  assert.ok(limits.sound(40));
}));
test('a question asked for many times at once is spoken once', () => run({}, async ({ talk, post, go, calls }) => {
  const round = await post('/api/hear', (await talk()).value);
  const { voice } = round.value.listeners.find((l) => l.voice);
  const all = await Promise.all(Array.from({ length: 12 }, () => go(`/api/voice/${voice}`)));
  assert.ok(all.every((r) => r.status === 200));
  assert.equal(calls.speak, 1);
}));
