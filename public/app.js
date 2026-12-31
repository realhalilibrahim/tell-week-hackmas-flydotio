import { ANGLES, dial, lamp, light, listenNeedle, needle, restNeedle } from './room.js';
import { decode, play, record, stop, wakeSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const say = $('say');
const foot = $('foot');
const WHO = ['strategist', 'pulse', 'friend', 'skeptic', 'witness'];
const SHORT = ['Strategist', 'Recharger', 'Socializer', 'Historian', 'Optimist'];
const nameOf = (l) => SHORT[WHO.indexOf(l.who)];
const HEARS = ['where your time went', 'how much energy you had', 'who is waiting for you', 'what you said before', 'the good you skipped'];
const LIMIT = 60;
let state = { mode: 'demo' };
let turn = 0; // goes up with every screen, so a late answer cannot draw over a new one

/** h('p', { class: 'sub' }, 'text'): text is always text, never markup. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value != null) el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
/** Straight quotes from the model become typographic ones. */
const neat = (text) => text.replace(/"([^"]+)"/g, '“$1”').replace(/'/g, '’');
const main = (label, onclick, more = {}) => h('button', { class: 'main', onclick, ...more }, label);
const alt = (label, onclick, more = {}) => h('button', { class: 'alt', onclick, ...more }, label);

const STEPS = ['Tell', 'Check', 'Listen', 'Keep'];
/** The line under the name: which step of your own week, or which of Mira's twelve weeks. */
function flow(at) {
  const el = $('flow');
  const story12 = Array.isArray(at);
  el.className = story12 ? 'thin' : '';
  el.setAttribute('role', 'img');
  if (at == null) { el.replaceChildren(); el.removeAttribute('aria-label'); return; }
  const now = story12 ? at[0] : at;
  const names = story12 ? Array(at[1]).fill('') : STEPS;
  el.setAttribute('aria-label', story12 ? `Week ${now + 1} of ${at[1]}` : `Step ${now + 1} of 4: ${STEPS[now]}`);
  el.replaceChildren(...names.map((name, n) => h('span', { class: n < now ? 'past' : n === now ? 'now' : '' }, name)));
}

function screen(content, buttons, { where = '', focus = true, at = null } = {}) {
  turn++;
  stop();
  document.querySelector('.sheet')?.remove();
  say.replaceChildren(...content.filter(Boolean));
  foot.replaceChildren(...buttons.filter(Boolean));
  flow(at);
  $('where').textContent = where;
  $('menu').hidden = !(state.mode === 'home' && !state.locked);
  say.scrollTop = 0;
  if (focus) say.focus({ preventScroll: true });
  return turn;
}

const ERRORS = {
  'limit-visitor': 'You have used today’s four turns on this demo. Mira’s weeks are still open.',
  'limit-day': 'The demo has reached today’s limit. Mira’s weeks are still open.',
  'limit-total': 'The demo has used its whole budget. Mira’s weeks are still open.',
  'nothing-heard': 'No words came through. Try again a little closer to the microphone.',
  'too-long': 'That was too long. One minute is enough.',
  'start-again': 'This recording is no longer here. Please tell it again.',
  'bad-audio': 'This browser records in a format we cannot read. Try Chrome or Safari.',
};
async function api(path, options) {
  let res;
  try { res = await fetch(path, options); } catch { throw new Error('No connection. Check your internet and try again.'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(ERRORS[body.error] ?? 'Something went wrong on our side. Try again.'), { code: body.error });
  return body;
}
const post = (path, value) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });

/* ---------- Start ---------- */

function start() {
  lamp(true); dial(true); restNeedle(0);
  if (state.mode === 'home') return startHome();
  light(0);
  screen([
    h('h1', {}, 'How was your week?'),
    h('p', { class: 'sub' }, 'Talk for up to one minute. Five listeners will each play back one thing you said and ask one question, or stay quiet.'),
    h('p', { class: 'small' }, 'This demo keeps nothing. Your voice goes to Deepgram and your words to a language model, only to answer you.'),
  ], [
    main('Start talking', talk, { disabled: !state.open }),
    alt('Hear Mira’s twelve weeks', () => { wakeSound(); mira(0); }),
    h('button', { class: 'plain', onclick: write, disabled: !state.open }, 'Type it instead'),
  ]);
}

function startHome() {
  const { weeks, due } = state;
  light(weeks.length);
  const kept = weeks.at(-1)?.kept;
  const asking = due?.week && due.question;
  const last = weeks.at(-1);
  const silent = last && !last.heavy && !last.listeners.some((l) => l.question);
  screen(asking ? [
    h('p', { class: 'who' }, `${nameOf(due)} is back`),
    h('p', { class: 'ask' }, neat(due.question)),
    h('p', { class: 'sub' }, 'Start there, or anywhere you like.'),
  ] : [
    h('h1', {}, 'How was your week?'),
    h('p', { class: 'sub' }, silent ? `All five stayed quiet in week ${last.week}. Tell it again with a little more, or go on.` : weeks.length ? (kept ? `${nameOf(kept)} will ask you again on Sunday.` : `${weeks.length} ${weeks.length === 1 ? 'week' : 'weeks'} told so far.`)
      : 'Talk for up to one minute. Five listeners are tuned in.'),
  ], [silent ? main(`Tell week ${last.week} again`, () => { again = true; talk(); }) : null, silent ? alt('Start a new week', () => { again = false; talk(); }) : main('Start talking', talk),
    h('button', { class: 'plain', onclick: () => { again = Boolean(silent); write(); } }, 'Type it instead')], { where: silent ? '' : weeks.length ? `Week ${weeks.length + 1}` : '' });
}

/** For a quiet office, or no microphone. The listeners still speak, but there is no voice of yours to play. */
function write() {
  const own = h('textarea', { id: 'own', maxlength: 2000, 'aria-label': 'Your week', placeholder: 'I finished… I met… I still have not…' });
  const wrong = h('p', { class: 'wrong', role: 'alert' });
  screen([], [], { at: 0 });
  const go = async () => {
    try { fix({ ...(await post('/api/type', { text: own.value })), sound: null }); } catch (error) { if (error.code === 'nothing-heard') wrong.textContent = 'Write a few sentences first.'; else trouble(error, write); }
  };
  document.body.append(h('section', { class: 'sheet', role: 'dialog', 'aria-label': 'Type your week' },
    h('div', {}, h('h2', {}, 'How was your week?'), h('p', { class: 'small' }, 'Five to ten short sentences work best.')),
    h('div', { class: 'scroll' }, own, wrong), h('div', { class: 'foot' }, main('Next', go), alt('Back', start))));
  own.focus();
}

/* ---------- Talking ---------- */

const ASIDE = ['What did you finish, even something small?', 'Who was there this week?', 'What is still open?', 'What did you put off?', 'How did you sleep?'];

async function talk() {
  wakeSound();
  const mine = screen([h('h1', {}, 'One moment.'), h('p', { class: 'sub' }, 'Your browser may ask to use the microphone.')], []);
  let mic;
  try { mic = await record({ onLevel: (level) => { if (turn === mine + 1) listenNeedle(level); } }); } catch (error) {
    const blocked = error.name === 'NotAllowedError' || error.name === 'SecurityError';
    screen([h('h1', {}, blocked ? 'The microphone is off.' : 'No microphone found.'),
      h('p', { class: 'sub' }, blocked ? 'Allow the microphone for this page in your browser settings, then try again.' : 'Connect a microphone, or open this page on your phone.')],
    [main('Try again', talk), alt('Back', start)]);
    return;
  }
  if (turn !== mine) { await mic.stop(); return; }
  const clock = h('p', { class: 'sub', role: 'timer', 'aria-live': 'off' }, `0:00 of 1:00`);
  const began = Date.now();
  let over = false;
  const finish = async (send) => {
    if (over) return;
    over = true;
    clearInterval(tick);
    const blob = await mic.stop();
    restNeedle(0);
    if (!send) { start(); return; }
    if (mic.heard < 0.03) { trouble(new Error(ERRORS['nothing-heard'])); return; }
    send(blob);
  };
  const bar = h('i');
  const aside = h('div', { class: 'hint', 'aria-live': 'off' }, h('p', {}, ASIDE[0]));
  let shown = 0;
  const tick = setInterval(() => {
    const s = Math.min(LIMIT, Math.floor((Date.now() - began) / 1000));
    bar.style.width = `${(Math.min(LIMIT, (Date.now() - began) / 1000) / LIMIT) * 100}%`;
    const next = Math.floor(s / 9) % ASIDE.length;
    if (next !== shown) { shown = next; aside.replaceChildren(h('p', {}, ASIDE[next])); }
    clock.textContent = s >= LIMIT ? '1:00 of 1:00' : `0:${String(s).padStart(2, '0')} of 1:00`;
    if (s >= LIMIT) finish(understand);
  }, 250);
  screen([h('h1', {}, 'I’m listening.'), clock, h('div', { class: 'bar' }, bar), aside],
    [main('I’m done', () => finish(understand)), alt('Cancel', () => finish(null))], { at: 0 });
}

function wait(title, text) { restNeedle(0); return screen([h('h1', {}, title), h('p', { class: 'sub' }, text)], [], { at: 1 }); }

function trouble(error, again = talk) {
  dial(true);
  const closed = String(error.code ?? '').startsWith('limit');
  screen([h('h1', {}, closed ? 'That’s all for today.' : 'That didn’t work.'), h('p', { class: 'sub' }, error.message)],
    [closed ? null : main('Try again', again), state.mode === 'demo' && alt('Hear Mira’s twelve weeks', () => mira(0)), closed || state.mode === 'home' ? alt('Back', start) : null]);
}

async function understand(blob) {
  const mine = wait('Writing it down.', 'This takes a few seconds.');
  try {
    const [heard, sound] = await Promise.all([api('/api/listen', { method: 'POST', headers: { 'content-type': blob.type }, body: blob }), decode(blob).catch(() => null)]);
    if (turn === mine) fix({ ...heard, sound });
  } catch (error) { if (turn === mine) trouble(error); }
}

/** Speech recognition makes mistakes, so nobody hears anything before the words are right. */
function fix(week) {
  const line = (text, n) => h('textarea', { rows: 1, 'aria-label': `Sentence ${n + 1}`, maxlength: 400, spellcheck: 'true' }, text);
  const boxes = week.sentences.map((s, n) => line(s.text, n));
  const lines = week.sentences.map((s) => s);
  const list = h('ul', { class: 'lines' }, boxes.map((b) => h('li', {}, b)));
  const count = () => boxes.reduce((n, b) => n + (b.value.match(/\S+/g) ?? []).length, 0);
  const more = () => { // something typed after the recording has no sound, and says so by having no times
    const box = line('', boxes.length);
    boxes.push(box); lines.push({ start: null, end: null });
    list.append(h('li', {}, box));
    box.addEventListener('input', () => fit(box));
    box.focus();
  };
  const fit = (box) => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight}px`; };
  const go = () => {
    const sentences = lines.map((s, n) => ({ start: s.start, end: s.end, text: boxes[n].value }));
    tuneIn({ ...week, sentences });
  };
  screen([], [], { at: 1 });
  const short = count() < 45;
  const sheet = h('section', { class: 'sheet', role: 'dialog', 'aria-label': 'Check your words' },
    h('div', {}, h('h2', {}, 'Is this what you said?'), h('p', { class: 'small' }, 'Tap a line to fix it. Clear a line to leave it out.')),
    h('div', { class: 'scroll' }, list, h('button', { class: 'plain', onclick: more }, 'Add a line'),
      short && h('p', { class: 'small' }, 'This is a short week, so some listeners may stay quiet. Add who was there, what you finished, or what is still open.')),
    h('div', { class: 'foot' }, main('Yes, let them listen', go), alt('Tell it again', week.sound ? talk : write)));
  document.body.append(sheet);
  for (const box of boxes) { fit(box); box.addEventListener('input', () => fit(box)); }
  sheet.querySelector('.main').focus({ preventScroll: true });
}

async function tuneIn(week) {
  const names = [['read', 'Reading your week'], state.mode === 'home' && state.weeks.length ? ['remember', 'Looking through your earlier weeks'] : null, ['listen', 'Five listeners choose what to ask']].filter(Boolean);
  const steps = names.map(([, text]) => h('li', {}, text));
  const drift = h('div', { class: 'drift', 'aria-hidden': 'true' });
  restNeedle(0);
  const mine = screen([h('h1', {}, 'They are listening.'), h('ul', { class: 'steps' }, steps), drift], [], { at: 2 });
  const reach = (step) => { const n = names.findIndex(([id]) => id === step); if (n >= 0) steps.forEach((li, k) => { li.className = k < n ? 'done' : k === n ? 'now' : ''; }); };
  reach('read');
  const own = week.sentences.map((s) => s.text.trim()).filter(Boolean);
  let at = 0;
  const pass = () => { if (turn !== mine) { clearInterval(sweep); return; } needle(ANGLES[at % 5]); drift.replaceChildren(h('p', {}, own[at % own.length] ?? '')); at++; };
  const sweep = setInterval(pass, 2000);
  pass();
  try {
    const round = await stream('/api/hear', { id: week.id, sentences: week.sentences, again }, reach);
    again = false;
    clearInterval(sweep);
    if (turn !== mine) return;
    if (round.heavy) { if (state.mode === 'home') await refresh(); care(); return; }
    if (state.mode === 'home') await refresh();
    if (!round.listeners.some((l) => l.question)) { allQuiet(); return; }
    const clip = async (quote) => (week.sound && quote.start !== null ? { buffer: week.sound, from: quote.start, to: quote.end } : null);
    listen({ round, clip, at: 2, earlier: earlierHome, voice: (l) => `/api/voice/${l.voice}`, label: state.mode === 'home' ? `Week ${round.week}` : 'Your week',
      keep: (l) => keepMine(round, l), done: () => (state.mode === 'home' ? start() : finishDemo(null)) });
  } catch (error) { clearInterval(sweep); if (turn === mine) trouble(error, error.code === 'start-again' ? talk : () => tuneIn(week)); }
}

/** Reads the answer line by line, so each step on screen is one that really happened. */
async function stream(path, value, onStep) {
  let res;
  try { res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' }, body: JSON.stringify(value) }); } catch { throw new Error('No connection. Check your internet and try again.'); }
  const fail = (code) => Object.assign(new Error(ERRORS[code] ?? 'Something went wrong on our side. Try again.'), { code });
  if (!res.ok) throw fail((await res.json().catch(() => ({}))).error);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value: part, done } = await reader.read();
    rest += part ?? '';
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const text of lines) {
      const line = JSON.parse(text);
      if (line.step) onStep(line.step);
      if (line.error) throw fail(line.error);
      if (line.done) return line.done;
    }
    if (done) throw fail();
  }
}

let again = false;
function allQuiet() {
  dial(false); restNeedle(0);
  screen([h('h1', {}, 'All five stayed quiet.'), h('p', { class: 'sub' }, 'They only ask when you give them something real, and this week was very short.'),
    h('p', { class: 'small' }, 'Try one thing you finished, one person, and one thing that is still open.')],
  [main('Tell it again', () => { again = true; dial(true); talk(); }), state.mode === 'demo' ? alt('Hear Mira’s twelve weeks', () => mira(0)) : alt('Leave it like this', start),
    h('button', { class: 'plain', onclick: () => { again = true; dial(true); write(); } }, 'Type it instead')], { at: 2 });
}

/* ---------- The five listeners ---------- */

const sounds = new Map();
async function load(url) {
  if (!sounds.has(url)) {
    sounds.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error('no sound'); return r.blob(); }).then(decode));
    sounds.get(url).catch(() => sounds.delete(url));
    if (sounds.size > 40) sounds.delete(sounds.keys().next().value);
  }
  return sounds.get(url);
}

function listen(show) {
  const { round } = show;
  const lines = WHO.map((who) => round.listeners.find((l) => l.who === who));
  for (const l of lines) if (l.question) load(show.voice(l)).catch(() => {});
  const first = lines.findIndex((l) => l.question);
  all(true);

  /** The same week, five ways: what each one listens for and what each one caught. */
  function all(fresh = false) {
    dial(first >= 0);
    const rows = lines.map((l, n) => h('li', { style: fresh ? `animation-delay:${0.25 + n * 0.45}s` : 'animation:none' },
      h('button', { class: l.question ? '' : 'hush', onclick: () => open(n) },
        h('span', { class: 'ear' }, h('b', {}, nameOf(l)), ` hears ${HEARS[n]}`),
        h('span', { class: 'caught' }, l.question ? h('mark', {}, l.quote.text) : 'Nothing to ask this week'))));
    const mine = screen([h('h1', { class: 'low' }, 'One week, heard five ways.'), h('ul', { class: 'five' }, rows)],
      [first >= 0 ? main(`Hear ${SHORT[first]}`, () => open(first)) : null, alt(show.last ?? 'Finish', show.done)], { where: show.label, at: show.at });
    restNeedle(fresh ? ANGLES[0] : 0);
    if (fresh) for (let n = 0; n < 6; n++) setTimeout(() => { if (turn === mine) needle(ANGLES[n] ?? 0); }, 250 + n * 450);
  }

  function open(n) {
    const line = lines[n];
    dial(Boolean(line.question));
    restNeedle(ANGLES[n]);
    const tuner = h('div', { class: 'tuner', role: 'group', 'aria-label': 'Listeners' },
      lines.map((l, k) => h('button', { 'aria-pressed': String(k === n), class: l.question ? '' : 'hush', onclick: () => open(k), 'aria-label': `${nameOf(l)}${l.question ? '' : ', quiet'}` }, SHORT[k])));
    const next = () => (n < 4 ? open(n + 1) : all());
    const back = h('button', { class: 'plain', onclick: () => all() }, 'See all five');
    if (!line.question) {
      screen([h('p', { class: 'who' }, `${nameOf(line)} hears ${HEARS[n]}`), h('h1', {}, 'Nothing to ask this week.'), h('p', { class: 'sub' }, 'A listener with no real question stays quiet.')],
        [tuner, main(n < 4 ? 'Next listener' : 'See all five', next), n < 4 ? back : null], { where: show.label, at: show.at });
      return;
    }
    const mineBtn = h('button', { class: 'play', onclick: () => toggle(mineBtn, () => playClip(line.quote)) }, 'Hear yourself');
    if (show.other) mineBtn.textContent = `Hear ${show.other}`;
    const askBtn = h('button', { class: 'play', onclick: () => toggle(askBtn, () => playVoice(line)) }, `Hear ${SHORT[n]}`);
    const past = (line.earlier ?? [])[0];
    const pastBtn = past && h('button', { class: 'play', onclick: () => toggle(pastBtn, async () => { const c = await show.earlier(past); return c && play(c.buffer, c); }) }, `Week ${past.week}: “${past.text}”`);
    if (pastBtn) pastBtn.classList.add('earlier');
    if (past?.start === null) pastBtn.disabled = true;
    const mine = screen([
      h('p', { class: 'who' }, `${nameOf(line)} heard this`),
      h('p', { class: `quote${line.quote.text.length > 95 ? ' long' : ''}` }, h('mark', {}, line.quote.text)),
      line.quote.start === null ? null : mineBtn, pastBtn, h('p', { class: 'ask' }, neat(line.question)), askBtn,
    ], [tuner, h('div', { class: 'row' }, main('Keep this', () => show.keep(line, n)), alt('Not for me', next)), back], { where: show.label, at: show.at });
    (async () => { // first your own words, then the question
      if (await toggle(mineBtn, () => playClip(line.quote)) && turn === mine) await toggle(askBtn, () => playVoice(line));
    })();
  }
  async function playClip(quote) { if (quote.start === null) return true; const c = await show.clip(quote); return c ? play(c.buffer, { from: c.from - 0.08, to: c.to + 0.15 }) : true; }
  async function playVoice(line) { return play(await load(show.voice(line)), { radio: true }); }
  async function toggle(button, action) {
    if (button.classList.contains('on')) { stop(); return false; }
    button.classList.add('on');
    try { return await action(); } catch { return false; } finally { button.classList.remove('on'); }
  }
}

function care() {
  dial(false); restNeedle(0);
  screen([h('h1', {}, 'This needs a person, not a radio.'),
    h('p', { class: 'sub' }, 'What you said sounds heavy, so the five listeners stay quiet. If you may be in danger now, call your local emergency number.'),
    h('p', { class: 'small' }, 'You can also talk to someone trained to listen, free, in most countries. If I got this wrong, I’m sorry. I would rather be too careful.')],
  [h('a', { class: 'alt', href: 'https://findahelpline.com', target: '_blank', rel: 'noopener noreferrer' }, 'Find a helpline'), alt('Back to the start', start)]);
}

/* ---------- Keeping a question ---------- */

function finishDemo(line) {
  dial(true); restNeedle(0); light(1, 1);
  screen([h('h1', {}, line ? 'I would ask you again on Sunday.' : 'One window is lit.'),
    line && h('p', { class: 'ask' }, neat(line.question)),
    h('p', { class: 'sub' }, 'Every week you tell lights a window across the street. On your own Tell Week Agent it stays lit. Here, nothing was kept.')],
  [main('See twelve weeks', () => { wakeSound(); mira(0); }), alt('Start again', start)], { at: 3 });
}

async function keepMine(round, line) {
  if (state.mode === 'demo') { finishDemo(line); return; }
  try { await post('/api/keep', { week: round.week, who: line.who }); await refresh(); } catch (error) { trouble(error, start); return; }
  dial(true); restNeedle(0); light(state.weeks.length, round.week);
  const canKnock = await phoneReady();
  screen([h('h1', {}, 'See you on Sunday.'), h('p', { class: 'sub' }, 'I will ask you this again:'), h('p', { class: 'ask' }, neat(line.question))],
    [canKnock === 'on' ? null : main('Let me knock on Sunday', knock), canKnock === 'on' ? main('Done', start) : alt('Not now', start)], { at: 3 });
}

/* ---------- Mira, a made-up person ---------- */

let story = null;
async function mira(n) {
  try { story ??= await (await fetch('/demo/mira.json')).json(); } catch { trouble(new Error('Mira’s weeks did not load. Try again.'), () => mira(n)); return; }
  const week = story.weeks[n];
  const before = story.weeks[n - 1]?.kept;
  dial(true); restNeedle(0); light(n);
  const mine = screen([h('p', { class: 'who' }, n ? `Mira, week ${week.week} of ${story.weeks.length}` : 'Mira is made up, and so is her voice'),
    before ? h('p', { class: 'ask' }, `${nameOf(before)} asks again: ${neat(before.question)}`) : h('h1', {}, 'Twelve Sundays, one minute each.'),
    h('p', { class: 'sub' }, before ? 'She kept this question last week.' : 'Listen to her week, then hear what five people noticed.')],
  [main(n ? 'Hear her week' : 'Hear week 1', () => tell(n)), n ? alt('Leave Mira', start) : alt('Back', start)], { where: n ? 'Made-up person' : '', at: [n, story.weeks.length] });
  if (turn === mine) load(`/demo/${week.audio}`).catch(() => {});
}

async function tell(n) {
  const week = story.weeks[n];
  const spans = week.words.map((w) => h('span', {}, `${w.text} `));
  const mine = screen([h('p', { class: 'who' }, `Mira, week ${week.week}`), h('p', { class: 'words' }, spans)], [main('Skip to the listeners', () => heard(n))], { where: 'Made-up person', at: [n, story.weeks.length] });
  try {
    const buffer = await load(`/demo/${week.audio}`);
    if (turn !== mine) return;
    let at = 0;
    const over = await play(buffer, { onTime: (t) => {
      while (at < spans.length && week.words[at].start <= t) spans[at++].classList.add('said');
      const box = spans[Math.min(at, spans.length - 1)];
      if (box.offsetTop - say.offsetTop > say.scrollTop + say.clientHeight - 60) say.scrollTop = box.offsetTop - say.offsetTop - 40;
      listenNeedle(week.words.some((w) => t >= w.start && t <= w.end) ? 0.35 + 0.3 * Math.abs(Math.sin(t * 7)) : 0.05);
    } });
    if (over && turn === mine) heard(n);
  } catch { if (turn === mine) heard(n); }
}

function heard(n) {
  const week = story.weeks[n];
  light(n + 1, n + 1);
  const clip = (w) => async (quote) => ({ buffer: await load(`/demo/${w.audio}`), from: quote.start, to: quote.end });
  const after = () => (n + 1 < story.weeks.length ? mira(n + 1) : endStory());
  listen({ round: week, at: [n, story.weeks.length], label: `Mira, week ${week.week}`, other: 'Mira', clip: clip(week), voice: (l) => `/demo/${l.audio}`,
    earlier: (past) => clip(story.weeks[past.week - 1])(past), keep: after, done: after, last: n + 1 < story.weeks.length ? `Go to week ${n + 2}` : 'Finish' });
}

function endStory() {
  dial(true); restNeedle(0); light(12);
  screen([h('h1', {}, 'Twelve weeks, twelve windows.'), h('p', { class: 'sub' }, 'Nobody gave Mira advice. They only played back what she said.')],
    [main('Now tell yours', talk, { disabled: !state.open }), alt('Back to the start', start)]);
}

/* ---------- Your own agent: code, phone, settings ---------- */

const refresh = async () => { state = await api('/api/state'); };
const earlierHome = async (past) => ({ buffer: await load(`/api/audio/${past.week}`), from: past.start, to: past.end });

function door() {
  lamp(true); dial(false); light(0);
  const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
  const first = !state.claimed;
  if (first && !invite) { screen([h('h1', {}, 'This radio has an owner.'), h('p', { class: 'sub' }, 'Open it once with the private link you were given.')], []); return; }
  const code = h('input', { type: 'password', id: 'code', autocomplete: first ? 'new-password' : 'current-password', minlength: 6, 'aria-label': 'Code' });
  const wrong = h('p', { class: 'wrong', role: 'alert' });
  const enter = async () => {
    wrong.textContent = '';
    if (code.value.length < 6) { wrong.textContent = 'Use at least 6 characters.'; return; }
    try {
      await post('/api/enter', { code: code.value, ...(first ? { invite } : {}) });
      history.replaceState(null, '', '/');
      await refresh();
      start();
    } catch (error) { wrong.textContent = { 'wrong-code': first ? 'This link was already used.' : 'That code is not right.', wait: 'Too many tries. Wait an hour.' }[error.code] ?? error.message; }
  };
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); });
  screen([h('h1', {}, first ? 'Choose your code.' : 'Your code, please.'), h('p', { class: 'sub' }, first ? 'You will need it on every new phone or browser. It cannot be sent to you again.' : 'Only you can hear your weeks.')],
    [wrong, code, main(first ? 'Keep this code' : 'Open', enter)], { focus: false });
}

const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function phoneReady() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return apple && !installed ? 'install' : 'never';
  if (Notification.permission === 'denied') return 'blocked';
  const worker = await navigator.serviceWorker.ready.catch(() => null);
  return (await worker?.pushManager.getSubscription()) ? 'on' : 'off';
}
async function knock() {
  const ready = await phoneReady();
  if (ready === 'install') {
    screen([h('h1', {}, 'First, put it on your Home Screen.'), h('p', { class: 'sub' }, 'Tap Share, then Add to Home Screen. Open Tell Week from there, enter your code, and turn this on in Settings.')], [main('Got it', start)]);
    return;
  }
  if (ready === 'never' || ready === 'blocked') {
    screen([h('h1', {}, 'No knocking here.'), h('p', { class: 'sub' }, ready === 'blocked' ? 'Notifications are blocked for this page. Allow them in your phone’s settings.' : 'This browser cannot show notifications. Your question will wait here on Sunday.')], [main('Got it', start)]);
    return;
  }
  try {
    if (await Notification.requestPermission() !== 'granted') { start(); return; }
    const worker = await navigator.serviceWorker.ready;
    const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: state.pushKey });
    await post('/api/push', { subscription: subscription.toJSON() });
    screen([h('h1', {}, 'I will knock on Sunday.'), h('p', { class: 'sub' }, 'One question, once a week. Nothing else.')], [main('Done', start)]);
  } catch (error) { trouble(error, knock); }
}

$('menu').addEventListener('click', () => {
  stop();
  const status = h('p', { class: 'wrong', role: 'alert' });
  let sure = false;
  const wipe = alt('Delete everything', async () => {
    if (!sure) { sure = true; wipe.textContent = 'Really delete every week?'; return; }
    try { await post('/api/forget', {}); await refresh(); start(); } catch (error) { status.textContent = error.message; }
  });
  document.body.append(h('section', { class: 'sheet', role: 'dialog', 'aria-label': 'Settings' },
    h('h2', {}, 'Settings'),
    h('div', { class: 'scroll' },
      h('h3', {}, 'Your weeks'),
      state.weeks.length ? h('ul', { class: 'lines' }, [...state.weeks].reverse().map((w) => h('li', {}, w.heavy ? h('p', {}, `Week ${w.week}: the listeners stayed quiet`)
        : h('button', { class: 'plain', onclick: () => listen({ round: w, label: `Week ${w.week}`, clip: (q) => earlierHome({ ...q, week: w.week }), earlier: earlierHome, voice: (l) => `/api/voice/${l.voice}`, keep: (l) => keepMine(w, l), done: start }) },
          `Week ${w.week}, ${new Date(w.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`)))) : h('p', {}, 'Nothing told yet.'),
      h('h3', {}, 'Sunday question'), h('button', { class: 'plain', onclick: knock }, 'Turn on notifications'),
      h('h3', {}, 'Where your words are'),
      h('p', {}, 'Recordings and sentences stay on your own Fly.io Sprite. Deepgram turns speech into text. A language model reads the text to ask. Pinecone keeps the meaning as numbers, not the words.'),
      h('h3', {}, 'Delete'), wipe, status),
    h('div', { class: 'foot' }, main('Close', start))));
});

/* ---------- Begin ---------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
try {
  await refresh();
  setTimeout(() => (state.locked ? door() : start()), 350);
} catch (error) { lamp(true); trouble(error, () => location.reload()); }
