// The five listeners. Each one hears a single thing and has one reason to stay quiet.
// `id` is only used inside (files, stored weeks, the model). `name` is what people see.
export const LISTENERS = [
  { id: 'strategist', name: 'Strategist', hears: 'where the time and attention went: too many things at once, or no clear main thing',
    quiet: 'the week has one clear main thing, or no choice between things is visible' },
  { id: 'pulse', name: 'Recharger', hears: 'energy: sleep, tiredness, rest, stress, feeling well. Read negations with care: "I am not tired" is not tiredness',
    quiet: 'nothing was said about energy, sleep, rest or stress' },
  { id: 'friend', name: 'Socializer', hears: 'the other people in the week: someone waiting for an answer, something promised to a person, someone being avoided or missed',
    quiet: 'nothing is open or unsaid between the speaker and another person' },
  { id: 'skeptic', name: 'Historian', hears: 'something said again: the same delay, excuse or plan in an EARLIER week. Must link at least one earlier sentence about the same thing',
    quiet: 'no earlier sentence is truly about the same thing. A shared name or word is not enough' },
  { id: 'witness', name: 'Optimist', hears: 'something good or brave the speaker passed over quickly, played down, or did not stop to notice',
    quiet: 'nothing good was played down' },
];
export const LISTENER_IDS = LISTENERS.map((l) => l.id);
export const nameOf = (id) => LISTENERS.find((l) => l.id === id)?.name;
