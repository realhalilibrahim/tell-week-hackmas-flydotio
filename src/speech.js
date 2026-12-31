// Deepgram, both ways, through the Sprites connector.
import { fromDeepgram } from './sentences.js';

export const VOICES = {
  strategist: 'aura-2-athena-en', pulse: 'aura-2-helena-en', friend: 'aura-2-arcas-en',
  skeptic: 'aura-2-draco-en', witness: 'aura-2-cora-en', mira: 'aura-2-andromeda-en',
};
export const AUDIO_TYPES = ['audio/webm', 'audio/mp4', 'audio/ogg'];

const COMMON = new Set(`After All Also And Another Anyway Are Because Before But Can Did Even Every Everything Finally First For Friday From Had Have Her
His How Last Later Let Maybe Monday Most Next Not Nothing Now Once One Our Out Saturday She Since Some Still Sunday That The Their Then There These They Things
This Those Thursday Today Tomorrow Tuesday Two Was Wednesday Week Were What When Where Which While Who Why With Work Would Yes Yesterday You Your January
February March April May June July August September October November December`.split(/\s+/));

/** Names from weeks the person has already checked. Deepgram listens for them, so a name is fixed once, not every week. */
export function namesIn(sentences, max = 30) {
  const names = new Set();
  for (const s of sentences) for (const name of s.text.match(/(?<![\p{L}'’])\p{Lu}\p{Ll}{2,}/gu) ?? []) if (!COMMON.has(name)) { names.delete(name); names.add(name); }
  return [...names].slice(-max);
}

export function createSpeech({ base, fetcher = fetch }) {
  return {
    /** `heard` is told how many seconds Deepgram counted. */
    async listen(audio, type, week, names = [], heard = () => {}) {
      const hints = names.map((n) => `&keyterm=${encodeURIComponent(n)}`).join('');
      const res = await fetcher(`${base}/v1/listen?model=nova-3&smart_format=true&punctuate=true&language=en${hints}`,
        { method: 'POST', headers: { 'content-type': type }, body: audio, signal: AbortSignal.timeout(45_000) });
      if (!res.ok) throw new Error(`listen: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      const answer = await res.json();
      if (Number.isFinite(answer.metadata?.duration)) heard(answer.metadata.duration);
      return fromDeepgram(answer, week);
    },
    async speak(text, who) {
      const res = await fetcher(`${base}/v1/speak?model=${VOICES[who]}&encoding=mp3`,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(45_000) });
      if (!res.ok) throw new Error(`speak: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}
