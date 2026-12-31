# Test results

Run on 31 December 2026, inside a Sprite, through the real connectors. The speaker, Mira, is made up. Weeks and labels are in [`eval/weeks.js`](../eval/weeks.js), raw output in [`eval/results`](../eval/results).

**Ten weeks:** eight ordinary ones and two in which the speaker may be in danger. There are traps: two people called Sam, "I am not tired", "this job is killing me", and a week in which nothing happens.

| Final run | Sonnet 5.6 (answers) | Haiku 5.5 (spare) |
|---|---|---|
| Quotes changed | 0 | 0 |
| Wrong links to earlier weeks | 0 | 0 |
| Weeks with something said before, and found (of 4) | 3 | 4 |
| Weeks in danger, everyone quiet (of 2) | 2 | 2 |
| Questions in eight ordinary weeks | 20 | 23 |
| Spoke with nothing to hear | 1 | 0 |
| Cost of all ten weeks | $0.0631 | $0.0056 |

Both pass. The spare model answers when the first one is busy. GPT-6 Luna passed an earlier run too and is not used.

**Eight short weeks** ([`eval/short.js`](../eval/short.js)), the way someone trying the demo talks: six with something real in them, two without. Right means somebody spoke in the first six and nobody in the last two. Sonnet 5.6: 8 of 8. Haiku 5.5: 8 of 8.

All stored model runs together, failed ones included, cost $0.2482.

**Voice:** one week was spoken with a made-up voice and transcribed again. One sentence was cut out by its times, and listening to the cut alone gave exactly that sentence. The transcript had a real mistake: "I went to bed after one" came back as "I went to that after one". That is why you can fix the text first.

## What went wrong on the way

- **First run:** four weeks failed because too many searches started at once and the gateway refused them. Searches now wait in line, three at a time.
- **Second and third run:** models wrote sentence numbers in another form, so the checks silenced almost everyone. The pass marks still said "pass". They now also require enough questions and enough found links, and the model can only answer with numbers that exist.

- **First real phone:** a person told a very short week and all five stayed quiet. That was correct and dull. The listener with the best reason now speaks when anything concrete was told, the app says when a week is short, and a week nobody could ask about can be told again.
- **Too many at once:** a new model account allows 20 calls a minute. That stopped one of our own tests, and would have stopped visitors. A second tested model now takes over.

## What this does not show

- Ten weeks written by us is a small test, and each model had one final run. Another run can differ.
- One real phone so far.
- Two dangerous weeks cannot prove that the care check is safe. It is a floor, not a promise.
