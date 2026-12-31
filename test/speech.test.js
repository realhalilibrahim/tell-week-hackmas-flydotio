import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeech, namesIn } from '../src/speech.js';

test('names the person has checked are given to the recogniser next time', async () => {
  const names = namesIn([{ text: 'I thought about Dana on Monday.' }, { text: 'My friend Zoë and Dana met in June.' }, { text: 'Work was fine. Later I slept.' }, { text: 'Selin from the bank called.' }]);
  assert.deepEqual(names, ['Zoë', 'Dana', 'Selin']);
  let url;
  await createSpeech({ base: 'http://x', fetcher: async (u) => { url = u; return new Response('{}'); } }).listen(Buffer.from('a'), 'audio/webm', 1, names);
  assert.ok(url.endsWith('&keyterm=Zo%C3%AB&keyterm=Dana&keyterm=Selin'));
});
