// Turns speech or text into numbered sentences. Everything the agent quotes is one of these.
const END = /[.!?]["')\]]?$/;
const ABBREVIATION = /^(mr|mrs|ms|dr|st|vs|etc|e\.g|i\.e)\.$/i;

/** words: [{ text, start, end }] in order, times in seconds. */
export function fromWords(words, week) {
  const out = [];
  let run = [];
  const close = () => {
    if (!run.length) return;
    out.push({ id: `w${week}s${out.length + 1}`, week, text: run.map((w) => w.text).join(' '),
      start: run[0].start, end: run[run.length - 1].end });
    run = [];
  };
  for (const word of words) {
    run.push(word);
    if (END.test(word.text) && !ABBREVIATION.test(word.text)) close();
  }
  close();
  return out;
}

export function fromText(text, week) {
  const words = text.trim().split(/\s+/).filter(Boolean).map((t) => ({ text: t, start: null, end: null }));
  return fromWords(words, week);
}

/** Deepgram /v1/listen response to sentences with the time each one was spoken. */
export function fromDeepgram(response, week) {
  const words = response?.results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
  return fromWords(words.map((w) => ({ text: w.punctuated_word ?? w.word, start: w.start, end: w.end })), week);
}
