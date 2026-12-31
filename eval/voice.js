// Checks the voice path once: speak a made-up week, turn it back into sentences, cut one out by its times,
// and listen to the cut alone. The cut must contain that sentence and nothing else.
import { mkdirSync, writeFileSync } from 'node:fs';
import { WEEKS } from './weeks.js';
import { findConnectors } from '../src/connectors.js';
import { fromDeepgram, fromText } from '../src/sentences.js';

const { deepgram } = await findConnectors();
const RATE = 24000;
const plain = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const wav = (pcm) => {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
const speak = async (text, voice) => {
  const r = await fetch(`${deepgram}/v1/speak?model=${voice}&encoding=linear16&sample_rate=${RATE}&container=none`,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error(`speak ${r.status} ${await r.text()}`);
  return Buffer.from(await r.arrayBuffer());
};
const listen = async (pcm) => {
  const r = await fetch(`${deepgram}/v1/listen?model=nova-3&smart_format=true&punctuate=true&language=en`,
    { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav(pcm) });
  if (!r.ok) throw new Error(`listen ${r.status} ${await r.text()}`);
  return r.json();
};

const week = WEEKS[1];
const pcm = await speak(week.say, 'aura-2-andromeda-en');
const heard = fromDeepgram(await listen(pcm), week.week);
const meant = fromText(week.say, week.week);
const target = heard.find((s) => /budgeting/i.test(s.text));
const at = (t) => Math.max(0, Math.round(t * RATE) * 2);
const cut = pcm.subarray(at(target.start - 0.08), at(target.end + 0.15));
const back = fromDeepgram(await listen(cut), 0).map((s) => s.text).join(' ');
const result = { seconds: pcm.length / RATE / 2, meant: meant.map((s) => s.text), heard,
  sentencesSame: heard.filter((s, i) => plain(s.text) === plain(meant[i]?.text ?? '')).length, of: meant.length,
  cut: { wanted: target.text, heard: back, same: plain(back) === plain(target.text) } };
mkdirSync('eval/results', { recursive: true });
writeFileSync('eval/results/voice.json', JSON.stringify(result, null, 1));
writeFileSync('/tmp/cut.wav', wav(cut));
console.log(JSON.stringify(result, null, 1));
