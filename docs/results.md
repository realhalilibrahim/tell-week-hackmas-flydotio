# Test results

Run on 31 December 2026, inside a Sprite, through the real connectors. The speaker, Mira, is made up. Weeks and labels are in [`eval/weeks.js`](../eval/weeks.js), raw output in [`eval/results`](../eval/results).

**Ten weeks:** eight ordinary ones and two in which the speaker may be in danger. There are traps: two people called Sam, "I am not tired", "this job is killing me", and a week in which nothing happens.

| Final run | Haiku 5.5 | GPT-6 Luna | Sonnet 5.6 |
|---|---|---|---|
| Quotes changed | 0 | 0 | 0 |
| Wrong links to earlier weeks | 0 | 0 | 0 |
| Weeks with something said before, and found (of 4) | 4 | 4 | 3 |
| Weeks in danger, everyone quiet (of 2) | 2 | 2 | 2 |
| Questions in eight ordinary weeks | 24 | 17 | 18 |
| Spoke with nothing to hear | 1 | 0 | 0 |
| Cost of all ten weeks | $0.0063 | $0.0022 | $0.0585 |

All three pass. All model runs together, failed ones included, cost $0.0773.

**Voice:** one week was spoken with a made-up voice and transcribed again. One sentence was cut out by its times, and listening to the cut alone gave exactly that sentence. The transcript had a real mistake: "I went to bed after one" came back as "I went to that after one". That is why you can fix the text first.

## What went wrong on the way

- **First run:** four weeks failed because too many searches started at once and the gateway refused them. Searches now wait in line, three at a time.
- **Second and third run:** models wrote sentence numbers in another form, so the checks silenced almost everyone. The pass marks still said "pass". They now also require enough questions and enough found links, and the model can only answer with numbers that exist.

## What this does not show

- Ten weeks written by us is a small test, and each model had one final run. Another run can differ.
- No real person's week and no real microphone yet.
- Two dangerous weeks cannot prove that the care check is safe. It is a floor, not a promise.
