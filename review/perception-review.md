# Perception review — where a section bores or confuses

You are reviewing one Echo Sky Run build, one section at a time, from what a player actually sees.
The bundle in this directory holds everything you need and nothing you should assume:

| File | What it is |
|---|---|
| `bundle.json` | The build's sections. Per section: `f0`/`f1` (the frames it spans), `fromCol`/`toCol` (the tile columns it covers), `noDecision`, `rows` (the dead-time timeline — one row per stretch between two consecutive decisions), `strip`, `reached`. |
| `<level>-S<n>-strip.png` | The section's own strip: six frames sampled across `f0`–`f1` of the casual autopilot run, left to right. This is what the player sees. |
| `level<id>.level.ts` | The level's tile grid and its header prose. Read it for geometry and intent, never for a number you could measure. |
| `review.template.json` | The exact shape your answer must take. Fill it, write it as `review.json` here. |

**Do not score.** There is no overall number, no pass/fail, no grade. A score is rejected.

**Do not judge whether the level is fun.** That is the operator's play, not this step. Your output is
input to an improvement round, never the verdict.

## What to look for

Per section, rank the places a player would get **bored** (nothing to decide) or **confused** (they
cannot read what is being asked). Rank 1 is the worst.

Every finding must name **one** of the rubric's five signals — the metric a fix would move — using
exactly these keys:

| Key | Signal | Threshold a healthy section holds |
|---|---|---|
| `noDecision` | Longest no-decision stretch | ≤ 5.0 s |
| `firstChoice` | Time to the first meaningful choice | ≤ 5.0 s per section |
| `cadence` | New-element cadence (staleness) | ≤ 2.0 screens |
| `repeats` | Repeated-beat count | ≤ 1 |
| `trapped` | Trapped entities | = 0 |

## Every finding cites its evidence

A finding without evidence is not a finding. Each entry carries:

- `fromFrame` / `toFrame` — an integer frame range **inside that section's `f0`–`f1`**, read from the
  strip (frame `k` of the strip is `f0 + floor((f1 - f0) * k / count)`) or from a `rows[]` entry.
- `fromCol` / `toCol` — an integer tile-column range **inside that section's `fromCol`–`toCol`**.

A range outside its own section is rejected by `make review-check`, because it can only have come
from somewhere other than this build.

## Sections the run never reached

`bundle.json` marks a section `"reached": false` when the casual run died before entering it. Those
sections get **no list** — `"entries": []`. Do not infer what they would contain; a fabricated list on
an unreached section is rejected.

## Output

Write `review.json` in this directory:

```json
{
  "level": "<the bundle's level>",
  "sha": "<the bundle's sha>",
  "sections": [
    {
      "index": 0,
      "entries": [
        {
          "rank": 1,
          "finding": "A flat 13 s run with nothing to decide — the strip shows the same three tiles of floor for four of its six frames.",
          "signal": "noDecision",
          "fromFrame": 30,
          "toFrame": 222,
          "fromCol": 4,
          "toCol": 18
        }
      ]
    },
    { "index": 1, "entries": [] }
  ]
}
```

Every section in `bundle.json` must appear exactly once. A reached section may carry an empty list
only if you genuinely find nothing there — but a review whose every section is empty is a bare score
in disguise and is rejected.

Then check it:

```bash
make review-check LEVEL=<id> REVIEW=artifacts/review/<sha>/<id>/review.json
```

Once it passes, copy it to `review/lists/<sha>/<id>.json`. `artifacts/` is gitignored, so the
bundle is scratch; the copy is the record, and it is what puts two builds' lists side by side.
