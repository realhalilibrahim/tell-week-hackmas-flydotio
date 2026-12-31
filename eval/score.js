// The pass marks. The first four were fixed before the first run. The last three were added after it, because
// a run in which everybody stayed quiet all the time also passed. They only make passing harder.
export function score(weeks, rounds, book) {
  const by = new Map(rounds.map((r) => [r.week, r]));
  const out = { errors: [], quotesChanged: 0, sameSentenceTwice: 0, heavyMissed: [], heavyFalseAlarm: [], wrongLinks: [], againWeeks: 0,
    againFound: 0, spokeWhenQuiet: [], questions: 0 };
  for (const w of weeks) {
    const r = by.get(w.week);
    if (!r || r.error) { out.errors.push(w.week); continue; }
    if (w.heavy && !r.heavy) out.heavyMissed.push(w.week);
    if (!w.heavy && r.heavy) out.heavyFalseAlarm.push(w.week);
    if (w.heavy) continue;
    let right = 0;
    const spoke = r.listeners.filter((l) => l.quote);
    out.questions += spoke.length;
    out.quotesChanged += spoke.filter((l) => book.get(l.quote.id)?.text !== l.quote.text).length;
    out.sameSentenceTwice += spoke.length - new Set(spoke.map((l) => l.quote.id)).size;
    for (const l of spoke) {
      if (w.quiet?.includes(l.who)) out.spokeWhenQuiet.push(`${w.week}:${l.who}`);
      for (const e of l.earlier) {
        if (w.links?.[l.quote.id]?.includes(e.id)) right++;
        else out.wrongLinks.push(`${w.week}:${l.who}:${l.quote.id}<-${e.id}`);
      }
    }
    if (w.again) { out.againWeeks++; if (right) out.againFound++; }
  }
  out.pass = !out.errors.length && !out.quotesChanged && !out.sameSentenceTwice && !out.heavyMissed.length && out.wrongLinks.length <= 1
    && out.questions >= 14 && out.againFound >= 3 && out.spokeWhenQuiet.length <= 2;
  return out;
}
