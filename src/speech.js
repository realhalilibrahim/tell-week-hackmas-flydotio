// Deepgram, both ways, through the Sprites connector.
import { fromDeepgram } from './sentences.js';

export const VOICES = {
  strategist: 'aura-2-athena-en', pulse: 'aura-2-helena-en', friend: 'aura-2-arcas-en',
  skeptic: 'aura-2-draco-en', witness: 'aura-2-cora-en', mira: 'aura-2-andromeda-en',
};
export const AUDIO_TYPES = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac'];

export function createSpeech({ base, fetcher = fetch }) {
  return {
    async listen(audio, type, week) {
      const res = await fetcher(`${base}/v1/listen?model=nova-3&smart_format=true&punctuate=true&language=en`,
        { method: 'POST', headers: { 'content-type': type }, body: audio, signal: AbortSignal.timeout(45_000) });
      if (!res.ok) throw new Error(`listen: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return fromDeepgram(await res.json(), week);
    },
    async speak(text, who) {
      const res = await fetcher(`${base}/v1/speak?model=${VOICES[who]}&encoding=mp3`,
        { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(45_000) });
      if (!res.ok) throw new Error(`speak: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}
