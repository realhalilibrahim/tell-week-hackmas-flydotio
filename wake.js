// Run once a week by a Sprites automation. The Sprite may be asleep: the automation wakes it, this asks, and it sleeps again.
//   node wake.js          asks the question that was kept
//   node wake.js --test   sends a hello to the phones instead
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { send } from './src/push.js';
import { createStore } from './src/store.js';

/** Decides what to say. Kept apart from sending so it can be tested. */
export function nextQuestion(weeks) {
  const week = weeks.filter((w) => w.kept && !w.kept.asked).at(-1);
  if (week) return { week: week.week, who: week.kept.who, name: week.kept.name, question: week.kept.question };
  return weeks.length ? { week: null, question: 'How was your week?' } : null;
}

export async function wake({ store, sendTo = send, now = Date.now(), test = false }) {
  const due = test ? { week: null, question: 'It works. I will knock like this on Sunday.' } : nextQuestion(store.weeks());
  if (!due) return { asked: null, sent: 0 };
  if (!test) {
    if (due.week) store.updateWeek(due.week, { kept: { who: due.who, name: due.name, question: due.question, asked: true } });
    store.write('due', { ...due, at: new Date(now).toISOString() });
  }
  const keys = store.read('push', null);
  const phones = store.read('phones', []);
  const left = [];
  let sent = 0;
  for (const phone of phones) {
    try {
      const result = await sendTo(phone, { title: due.name ? `${due.name} has one question for you` : 'Tell Week Agent', body: due.question }, keys, 'https://github.com/realhalilibrahim/tell-week-hackmas-flydotio');
      if (result === 'sent') sent++;
      if (result !== 'gone') left.push(phone);
    } catch (error) { console.error(error.message); left.push(phone); }
  }
  if (left.length !== phones.length) store.write('phones', left);
  return { asked: due.question, sent };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const store = createStore(process.env.DATA ?? '/home/sprite/data');
  const { asked, sent } = await wake({ store, test: process.argv.includes('--test') });
  console.log(`asked: ${asked ? 'yes' : 'nothing to ask'}, phones reached: ${sent}`); // not the question itself: logs are not private
  if (!process.argv.includes('--test')) {
    await promisify(execFile)('sprite-env', ['checkpoints', 'create', '--comment', 'weekly'], { timeout: 60_000 })
      .then(() => console.log('checkpoint saved'), (e) => console.error('checkpoint:', String(e.stderr || e.message).slice(0, 200)));
  }
}
