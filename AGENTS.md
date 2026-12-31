# Tell Week Agent: instructions for coding agents

Read this first, whichever agent you are. `CLAUDE.md` only points here.

- **Contest:** Fly.io Hack-mas 2026. Submissions close 1 January 2027, 23:59 Pacific (2 January, 10:59 Istanbul).
- **Hard requirements:** a personal agent on a Fly.io Sprite, at least one Sprites connector, all code written 26 December to 1 January.
- **Connectors used:** Deepgram for speech, Pinecone for finding moments by meaning, OpenRouter for the model.
- **Where things are:** `src/` the agent, `public/` the app, `demo/` made-up Mira, `eval/` the tests with real models, `dev/fake.js` a free local copy, `scripts/deploy.js` the way to a Sprite.
- **What it is:** five listeners hear one spoken week. Read `docs/how-it-works.md` before changing anything.

## Rules that are never broken

1. **This repository is public.** No keys, tokens, email addresses, account or organisation names, private links or strategy notes. A committed secret counts as leaked: revoke it.
2. **Keys stay in Sprites connectors.** They never reach the Sprite, the code or a log. The live Sprite holds no Fly.io token.
3. **Only what the person really said.** The agent quotes and finds. It never invents a memory or predicts a future. The model picks sentence numbers, code looks up the words. No advice, no professional titles.
4. **Voice is private.** A visitor's recording is not stored. The demo person and their weeks are made up, and the screen says so.
5. **No invented results.** Every published number comes from a stored run.
6. **Spending is limited in code**, per visitor, per day and in total: at most $2 for models. Nothing is spent without the owner's yes.
7. **Do not copy code or design from other Hack-mas entries.**

## Working style

- One screen, one question. Plain, short English in the product.
- No music and no chimes.
- Try the riskiest part first. Commit when tests pass, on `main`.
