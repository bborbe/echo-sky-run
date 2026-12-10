# The Level Improvement Loop — Headless Procedure

One turn of Measure → Analyze → Improve → Verify on one level, with no operator step. A headless worker
runs it end to end; the rater (`make rate`) is the only judge of "did it improve". It is the agent half of
the vault runbook *Echo Sky Run - Improve a Level*. The operator's play stays outside the loop — nothing
here simulates one — but the card that asks for it is posted by § 6, and only once the round has the
evidence for it.

Inputs: a level id `L` (`1-1` … `1-4`) and the vault task whose `# Progress` takes the record.

## Rules

- **One change per turn**, in the level's own file (`src/levels/level<L>.level.ts`) and its own level data
  (route, times). Never edit `src/physics/`, `src/echo/`, `src/game/`, `src/render/` or `src/toolkit/` —
  an engine or toolkit gap is reported, not worked around.
- **Never loosen a test or move a check's threshold** (`AGENTS.md` § Rules). A constant a test pins —
  autopilot frames, medal times, fast-route frames — changes only by re-measuring it after the level
  change, and the commit message says so.
- **No new mechanic, keep the hazard grammar and the level's one question** (Platformer World Design Guide).
- **Rapid-prototype mode:** work on a branch off local `master`, merge `--no-ff` to local `master`,
  push nothing.
- **Known limit — stale designer runs:** criteria 10 and 11 read the operator's recorded designer run
  (1-1 only today). A layout change does not re-record it, so after editing 1-1's geometry those two rows
  describe the old layout; never target them, and say so in the record.
- **Stop, don't stall:** every stop below ends the turn with a record, never a question to the operator.

## 0. Set up

```bash
cd ~/Documents/workspaces/echo-sky-run
git worktree add ../echo-sky-run-improve-<L> -b feat/improve-<L> master
```

Run every later command from `../echo-sky-run-improve-<L>`. Reuse the worktree across turns. Remove it
when the level stops: `git -C ~/Documents/workspaces/echo-sky-run worktree remove ../echo-sky-run-improve-<L>`.

## 1. Measure

```bash
git rev-parse HEAD                                   # the pinned SHA, 40 chars
make rate LEVEL=<L> OUT=/tmp/esr-<L>-before.json     # ~30 s; prints the scorecard
```

Read three lines of the output: `Total`, `agent verdict`, `Next change`.

## 2. Analyze — pick one constraint

Read the previous round's play verdict first — `review/play-cards/<sha>/<L>.verdict.json`, written by
§ 6. It is the operator's only direct statement about the level, and a `not ok` naming a section and a
feeling is the constraint to work before any number is consulted. A verdict that names a section
overrides the rater's `Next change` for this turn; say so in the record.

Then take the first that applies:

1. `Required: autopilot clear FAIL`, or any agent gate (1, 2, 3, 4, 7) scored `0` → that criterion.
2. Otherwise the rater's `Next change: criterion <n>` — the largest `weight × (ceiling − score)`.
3. `Next change: none` → **stop** (§ 5): every agent criterion is at its ceiling, so what remains is
   toolkit or operator work, named by the `n/r` rows and the "capped at" evidence.

Write the constraint as one sentence with its evidence row, e.g. *"criterion 14 = 3: the `?` at col 210
sits after the checkpoint with a hazard between, so it grants Super only after a hit (check O
marginal)."*

## 3. Improve — one change

Make the one change aimed at the constraint and state the hypothesis: *"moving the `?` before the
checkpoint makes it earned, so criterion 14 rises 3 → 5."* Do not commit yet.

## 4. Verify

```bash
make lock                                                         # every golden replay, section by section; names the section on a break
make test                                                         # unit + browser e2e; must exit 0
make rate LEVEL=<L> BASELINE=/tmp/esr-<L>-before.json TARGET=<n> E2E=1  # E2E=1 only after make test exit 0
```

`make lock` is the regression lock and it runs **first**: a change that breaks a section the operator
already approved fails here, naming the section, before a round spends time on the rater. It is inside
`make test` too, but calling it explicitly is what stops an edit to the test command from quietly
dropping the lock out of the round's gate.

The rater keeps the change only when the total did not drop, no gate fell to 0, no scored criterion went
`n/r` (that shrinks the denominator and can hide a regression), and criterion `<n>` rose.

- **`make test` red** → fix it only if the failure is a pinned constant the change legitimately moved
  (re-measure, never loosen). Otherwise treat it as REVERT.
- **KEEP** →
  ```bash
  git add -A src/levels && git commit -m "<hypothesis> — criterion <n> <before> → <after>, total <before> → <after>"
  git merge --no-edit master          # pick up other levels' merged turns; resolve here, never on master
  make test                           # in this worktree — must exit 0 again on the merged state
  git -C ~/Documents/workspaces/echo-sky-run merge --no-ff feat/improve-<L> -m "Merge branch 'feat/improve-<L>': <one line>"
  ```
  **Parallel workers (one per level) share the main checkout**, so never run `make test` there — the
  re-test above, in your own worktree on the merged state, is the master gate. If the final merge fails
  with `index.lock` or `Your local changes … would be overwritten`, another worker is mid-merge: wait
  30 s and retry the same merge, at most 5 times, then stop (§ 5) and report it. If `master` moved between
  the re-test and the merge (`git -C ~/Documents/workspaces/echo-sky-run rev-parse master` differs from
  the one you merged), repeat the `git merge master` + `make test` pair first. Then record the turn.
- **REVERT** → `git -C ../echo-sky-run-improve-<L> checkout -- src` and record the turn as a finding.
  Return to § 2 with a *different* change for the same constraint. After **three** reverts on one
  constraint, stop (§ 5): the constraint needs a design call, not another attempt.

Then start the next turn at § 1. The new baseline is the kept state.

## 5. Stop and record

Stop when any of these holds, and say which:

- `agent verdict: meets-bar` and `Next change: none` — the level is at the agent bar; the guide verdict
  stays `unverified` until the operator plays it (gate 9).
- `Next change: none` below the bar — list the `n/r` and capped rows as the blockers (toolkit or operator).
- Three reverts on one constraint.

## 6. P4 — post the play card

The operator's play is the only measurement the sim cannot take, and it costs half a day. So the card
that asks for it is gated, and the gate is a command rather than a rule in this file:

```bash
make play-card LEVEL=<L> SHA=<the deployed build's commit>
```

It refuses unless the round has all three pieces of evidence, naming every missing one:

1. **rubric** — the per-section fun table for this level (`measureFun`, the same numbers `make fun`
   prints). A level with no row in `src/levels/fun-levels.ts` has no pre-registered target, so it cannot
   have a card.
2. **review** — a perception-review ranked list for this level, from a build this one contains
   (`review/lists/<sha>/<L>.json`). Checked against the section timeline when the build's artifacts are
   present, and shape-checked (a ranked list, every entry naming a rubric signal, no bare score) when
   they are not.
3. **lock** — the level's own golden replay (`src/levels/level<L>.replay.test.ts`, what `make lock`
   runs). A break in a section the operator already approved stops the card here, before it reaches
   them.

It also reads the deployed page's `<meta name="commit">` and refuses a build link whose commit does not
*contain* this SHA. Equality is the common case; a live build that has moved past it still carries the
round's work, and demanding equality would expire every card the moment master took another merge —
while demanding nothing would let a card point at a build without the round in it. The card names the
commit the page actually reports, so it never claims a build the operator is not about to play.

On pass it writes `review/play-cards/<sha7>/<L>.md` and prints it. The card is text; the session that
owns the round puts it where the operator reads it, and posts nothing from this repo.

When the operator answers, record it on the same card:

```bash
make play-card LEVEL=<L> SHA=<sha> VERDICT="<the operator's words>"
```

That appends a `## Verdict` block to the card and writes `review/play-cards/<sha7>/<L>.verdict.json` —
the file § 2 reads as the next round's first input. Both are committed, so the verdict survives the
build it was about.

## Record (one per turn, in the task's `# Progress`)

```
- <YYYY-MM-DD> — **<L> turn <k>: <KEEP|REVERT>.** SHA before `<40 chars>` → after `<40 chars>` (merge `<short>`).
  Constraint: <one sentence with the evidence row>. Change: <one line>. Hypothesis: <one line>.
  Rater: criterion <n> <before> → <after>; total <before> → <after> (rated weight <w>); agent verdict <before> → <after>.
  `make test`: exit <rc> (<unit count> unit, e2e <pass/fail>). Decision reasons: <the rater's bullet lines>.
```
