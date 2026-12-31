# Tell Week Agent

**One week. Five people heard it differently.**

Talk about your week for one minute. Five listeners hear the same words, and each one hears something else:

| | Hears |
|---|---|
| **Strategist** | where your time went |
| **Recharger** | how much energy you had |
| **Socializer** | who is waiting for you |
| **Historian** | what you said before |
| **Optimist** | the good you skipped |

Each one plays back a single sentence you said, in your own voice, and asks one question. If a listener has nothing real to ask, it stays quiet.

They never give advice, and they never put words in your mouth.

A personal agent that lives on a [Fly.io Sprite](https://fly.io/sprites), for students and young professionals who want to keep growing.

**[Try it](https://tw-agent-cau66.sprites.app)**, on a phone or a computer. Talk about your own week, or hear twelve weeks of Mira, who is made up. The demo keeps nothing you say.

![One week heard five ways: three listeners each show a sentence Mira said, two stay quiet](docs/five.jpg)

**[Watch the 76-second video](https://x.com/realhalil_/status/2138630214167015546)**

Built for [Fly.io Hack-mas 2026](https://fly.io/hackmas/).

## What each part does

- **Fly.io Sprites:** your agent has its own small computer. Your recordings stay on its disk, it sleeps when you are away, and an automation wakes it every Sunday to ask the question you kept.
- **Sprites connectors:** Deepgram, Pinecone and OpenRouter are called without a key ever being on that computer.
- **Deepgram:** turns speech into words with times, so the app can play only the seconds of one sentence. It also speaks the listeners' questions.
- **Pinecone:** finds what you said weeks ago by meaning, not by words, and does not store the text.

- [How it works](docs/how-it-works.md)
- [Test results](docs/results.md), including what went wrong

## Run it

```bash
npm test
```

```bash
npm run dev
```

The second one opens the app with stand-ins for every service, so it costs nothing. Needs Node 22 or newer. No packages to install.

## Put your own on a Sprite

1. In your Fly.io organisation, add connectors for Deepgram, Pinecone and OpenRouter, open to Sprites whose names start with `tw-`.
2. Make a Pinecone index called `tellweek` with the schema in [`src/memory.js`](src/memory.js).
3. Run this on your own computer, with your Sprites token in `SPRITES_TOKEN` and your time zone at the end:

```bash
node scripts/deploy.js home tw-home Europe/Istanbul
```

It prints a one-time link. Open it on your phone and choose a code. On Sundays at seven in the evening the agent wakes and asks.
