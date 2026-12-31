# How Tell Week Agent works

You talk about your week for one minute. Five listeners hear it. Each one either plays back **one sentence you said, in your own voice**, and asks **one question** about it, or stays quiet. You keep one question. A week later, the agent asks how it went.

## The five listeners

| Listener | Hears | Stays quiet when |
|---|---|---|
| Strategist | Where your time and attention went | Your week had one clear main thing |
| Recharger | Sleep, tiredness, rest, stress | You said nothing about energy |
| Socializer | People waiting, promised or avoided | Nothing is open between you and someone |
| Historian | Something you also said in an earlier week | Nothing earlier is truly about the same thing |
| Optimist | Something good you passed over | Nothing good was played down |

They are characters, not professionals. None of them is a doctor, a therapist or a lawyer, and none gives advice.

## One week, step by step

1. **Record.** The browser records up to 60 seconds. You can also type, but then there is no voice of yours to play back.
2. **Transcribe.** Deepgram returns every word with its time. `src/sentences.js` turns the words into numbered sentences.
3. **Check the text.** You see what was heard and can fix it before anyone listens. Speech recognition does make mistakes.
4. **Care check.** A word list and a model look for a person in danger. If either one says yes, all five stay quiet and the screen shows where to find real help. If the check does not answer, that counts as yes. No check catches everything.
5. **Remember.** Pinecone finds earlier sentences with a similar meaning.
6. **Listen.** One model call returns, for each listener, a sentence *number* and a question. If the model is busy, a second tested model answers.
7. **Prove it.** `src/round.js` looks up the sentence and throws away anything it cannot prove: advice, a second listener on the same sentence, names or numbers you never said, an earlier link that does not exist.
8. **See all five.** One screen shows the same week heard five ways: what each listener hears, the sentence it caught, or that it stayed quiet.
9. **Play it back.** Open a listener. The browser plays only the seconds in which you said that sentence, then the listener asks.
10. **Come back.** A Sprites automation wakes the Sprite once a week to prepare the question you kept.

The model never writes a quote. It can only point to a sentence by number, so your words cannot be changed.

## Where your words go

| | Where it stays | Who else handles it |
|---|---|---|
| Your recording | Your own Sprite | Deepgram, to turn it into text |
| Your sentences | Your own Sprite | The language model, through OpenRouter, to choose and ask |
| The meaning of a sentence | Pinecone, as numbers | Pinecone reads the text once and is told not to store it (`store_text: false`) |

On the public demo a visitor's recording and text are not kept.

## Keys

The Sprite holds no keys. Deepgram, Pinecone and OpenRouter are called through Sprites connectors, which add the key outside the Sprite. The Pinecone connector is limited to the `tellweek` index.

## Two versions, one program

- **demo** is open to everyone. A recording is sent to Deepgram and forgotten. Nothing a visitor says is written to disk. Each visitor has four turns a day, everyone together eighty, and there is a fixed total budget. Recordings over 75 seconds are refused, and all recordings of a day together may last 100 minutes.
- **home** belongs to one person. It opens with a code that the owner chooses once. Weeks stay on the Sprite until the owner presses "Delete everything", which also removes their meaning from Pinecone.

Both Sprites are closed to the open internet. They reach only the Sprites gateway and, for "home", the push services of phones.

## What is tested

- [x] The five listeners, on ten made-up weeks: [results](results.md)
- [x] The live demo with a recorded voice in a real browser, and with the audio format iPhones use
- [x] A sleeping Sprite woken by its automation, which prepared the kept question and went back to sleep
- [x] The microphone of a real Android phone
- [ ] Notifications on a real phone. The code is there and its encryption is tested, but no phone has received one yet. It is off until you turn it on in Settings.
