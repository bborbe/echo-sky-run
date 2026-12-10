# Whole-level map review — where the level bores or confuses, read from one image

You are reviewing one Echo Sky Run level from a **single whole-level map**: every tile at native scale
(16 px per tile), left to right, with the evidence overlays drawn on it. This is the sibling of
`perception-review.md`. That prompt reads a build one section at a time from screenshot strips; this one
reads the level **whole**, so repeated geometry, a long empty connector and a badly placed branch are
visible at a glance.

**Do not score.** There is no overall number, no pass/fail, no grade. A score is rejected.

**Do not judge whether the level is fun.** That is the operator's play, not this step. Your output is
input to an improvement round, never the verdict.

## What is on the image

The map is the level's own tile grid, drawn by the game's renderer, so it is the real level. Above it
runs a column ruler: a tick every 10 tiles, a number every 20. Below it runs the legend, and at the far
right the build stamp (`renderer <sha> · level <sha>`).

The legend names every mark. The overlays, when drawn, are:

| Mark | What it is |
|---|---|
| `\| section` | a dashed vertical line where the fun rubric cuts the level into sections, labelled `S0`, `S1`, … |
| `[C] checkpoint` | the checkpoint tile, ringed |
| `~ sprint path` | the sprint autopilot's route, green, traced along Pip's feet |
| `* echo place/use/expiry` | where the Echo was placed (filled dot), stood on (ring), or expired (cross) |
| `x death pit/hazard` | a recorded death — hollow for a pit, filled for a hazard |
| `- human trace` | a human run, dashed violet, distinct from the bot's green |

## What to look for

Per section, rank the places a player would get **bored** (nothing to decide) or **confused** (they
cannot read what is being asked). Rank 1 is the worst in that section.

Every finding must name **one** of the rubric's five signals — the metric a fix would move — using
exactly these keys:

| Key | Signal | Threshold a healthy section holds |
|---|---|---|
| `noDecision` | Longest no-decision stretch | ≤ 5.0 s |
| `firstChoice` | Time to the first meaningful choice | ≤ 5.0 s per section |
| `cadence` | New-element cadence (staleness) | ≤ 2.0 screens |
| `repeats` | Repeated-beat count | ≤ 1 |
| `trapped` | Trapped entities | = 0 |

## Every finding cites its evidence — twice

A finding without evidence is not a finding. Each entry carries:

- `fromCol` / `toCol` — an integer tile-column span **inside that section's own span**. A span outside
  its section is rejected by `make level-map-review-check`, because it can only have come from
  somewhere other than this level.
- `evidence` — a short phrase naming **what on the map shows it**: an overlay (`sprint path`,
  `section`, `checkpoint`, `echo`, `death`, `human trace`) or a tile feature (`solid`, `one-way`,
  `spawn`, `goal`, `piston`, `Chaser-Bot`, `Gear-Goomba`, `Steam-Turtle`, `Spike-Beetle`, `? block`,
  `pit`). An entry that names none of these is rejected: it did not read the map.
- `confidence` — `low`, `medium` or `high`. Be honest; a low-confidence finding is still a finding.
- `needsPlay` — `true` when only a human play can confirm it (a timing feel, a camera moment). The
  operator's play is the only fun sensor, so flag those rather than guessing.

## Output

Write one JSON file:

```json
{
  "level": "<the map's level id>",
  "sha": "<the build stamp's level sha>",
  "sections": [
    {
      "index": 0,
      "fromCol": 0,
      "toCol": 34,
      "entries": [
        {
          "rank": 1,
          "finding": "the lead-in runs flat for two screens before the first enemy",
          "signal": "noDecision",
          "fromCol": 4,
          "toCol": 18,
          "confidence": "high",
          "evidence": "sprint path flat along the floor; no checkpoint, no pit",
          "needsPlay": false
        }
      ]
    }
  ]
}
```

Every section of the level appears in `sections`, even one you find nothing wrong in — it carries
`"entries": []`. An unreached section is still on the map, so it still gets a list; do not invent one
you cannot see.

Gate your answer with `make level-map-review-check LEVEL=<id> REVIEW=<path>` before you hand it over.
