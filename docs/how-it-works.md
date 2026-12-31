# How Tellweek works

You talk about your week for one minute. Five listeners hear it. Each one either plays back **one sentence you said, in your own voice**, and asks **one question** about it, or stays quiet. You keep one question. A week later, the agent asks how it went.

This page describes the design. The list at the end says which parts exist today.

## The five listeners

| Listener | Hears | Stays quiet when |
|---|---|---|
| The Strategist | Where your time and attention went | Your week had one clear main thing |
| The Pulse | Sleep, tiredness, rest, stress | You said nothing about energy |
| The Friend | People waiting, promised or avoided | Nothing is open between you and someone |
| The Skeptic | Something you also said in an earlier week | Nothing earlier is truly about the same thing |
| The Witness | Something good you passed over | Nothing good was played down |

They are characters, not professionals. None of them is a doctor, a therapist or a lawyer, and none gives advice.

## One week, step by step

1. **Record.** The browser records up to 60 seconds.
2. **Transcribe.** Deepgram returns every word with its time. `src/sentences.js` turns the words into numbered sentences.
3. **Check the text.** You see what was heard and can fix it before anyone listens. Speech recognition does make mistakes.
4. **Care check.** A word list and a model look for a person in danger. If either one says yes, all five stay quiet and the screen shows where to find real help. If the check does not answer, that counts as yes. No check catches everything.
5. **Remember.** Pinecone finds earlier sentences with a similar meaning.
6. **Listen.** One model call returns, for each listener, a sentence *number* and a question.
7. **Prove it.** `src/round.js` looks up the sentence and throws away anything it cannot prove: advice, a second listener on the same sentence, names or numbers you never said, an earlier link that does not exist.
8. **Play it back.** The browser plays only the seconds in which you said that sentence.
9. **Come back.** A Sprites automation wakes the Sprite once a week to prepare the question you kept.

The model never writes a quote. It can only point to a sentence by number, so your words cannot be changed.

## Where your words go

| | Where it stays | Who else handles it |
|---|---|---|
| Your recording | Your own Sprite | Deepgram, to turn it into text |
| Your sentences | Your own Sprite | The language model, through OpenRouter, to choose and ask |
| The meaning of a sentence | Pinecone, as numbers | Pinecone reads the text once and is told not to store it (`store_text: false`) |

On the public demo a visitor's recording and text will not be kept.

## Keys

The Sprite holds no keys. Deepgram, Pinecone and OpenRouter are called through Sprites connectors, which add the key outside the Sprite. The Pinecone connector is limited to the `tellweek` index.

## What is built

- [x] Sentences, five listeners, checks, care check, memory, spending limit
- [x] Ten-week test with stored results: [results](results.md)
- [ ] Server and screens
- [ ] Recording in the browser
- [ ] Weekly wake-up
- [ ] Public demo
