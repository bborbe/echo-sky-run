.PHONY: install run test test-unit test-all lock build e2e frame-check shots solve level-check fun rate record train agent-verify agent-video imperfect imperfect-sweep imperfect-video review review-check play-card rebuild-log

node_modules: package.json package-lock.json
	npm install
	touch node_modules

install: node_modules

run: node_modules
	npm run dev

# The level toolkit's two required checks (Platformer Level Rating Guide § Required on Every Level
# Change), on every run: the fast tier — which carries the autopilot clear, the no-Echo bypass search
# and the blind-jump check — and the browser playthrough against the production build. Either half
# going red fails this target. Slower than the tier alone, and deliberately so: these are the checks
# that caught a goal flag triggering over one tile and a level too short to land on.
test: test-unit e2e

test-unit: node_modules
	npm test

test-all: node_modules
	npm run test:all

# The regression lock. Replays every golden replay and fails on the first divergence, naming the level
# and — for a level that declares section bounds — the section whose checkpoint moved. `make test`
# already runs these inside the fast tier; this target is what the improvement loop's verify step
# (§ 4) calls explicitly, so a locked section cannot be dropped from the round's gate by an edit to
# the test command. The files are named, never globbed: a filter that matches nothing would report a
# green lock over zero recordings.
lock: node_modules
	npx vitest run \
		src/levels/level1-1.replay.test.ts \
		src/levels/level1-2.replay.test.ts \
		src/levels/level1-3.replay.test.ts \
		src/levels/level1-4.replay.test.ts \
		src/levels/level2-1.replay.test.ts

build: node_modules
	npm run build

# Trains the level-1-1 agent with evolution strategies in the deterministic simulator and writes
# src/agent/model-level1-1.ts. Seeded end to end, so the same run reproduces the same weights,
# episode count and best reward. Exits non-zero if the best policy does not clear the level.
train: node_modules
	npm run train

# Plays the committed model through the same episode path the trainer scored it with, plus a random
# baseline it has to beat. The SC1/SC2 evidence, runnable without a browser.
agent-verify: node_modules
	npm run agent-verify

# Plays level 1-1 in a headless browser against the production build. Needs the browser binary once:
# `npx playwright install chromium`.
#
# The preview port is picked free at run time, not fixed: several worktrees of this repo run this
# target at once, and with a fixed port the second run's preview fails to bind while the readiness
# curl then succeeds against the first worktree's server — so the browser check silently measures
# someone else's `dist`. `--strictPort` still makes a lost race fail loudly rather than quietly.
e2e: node_modules
	npm run build
	@port=$$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'); \
	echo "e2e preview on port $$port"; \
	npx vite preview --port $$port --strictPort > /tmp/echo-e2e-preview-$$port.log 2>&1 & pid=$$!; trap "kill $$pid 2>/dev/null" EXIT INT TERM; for i in $$(seq 1 30); do curl -sf -o /dev/null http://localhost:$$port/echo-sky-run/ && break; sleep 1; done; E2E_URL=http://localhost:$$port/echo-sky-run/ npm run e2e

# The frame-time rule on the laptop: the time between frames as well as the game's own work. The
# browser job on GitHub judges the work alone, because a shared runner makes the gaps itself.
# `LEVEL=<id>` names the level to play (default 1-1), `SCENES=pause,tiles` repeats single scenes. It builds the page alone: the reports of
# `npm run build` start browsers of their own and would make the laptop busy.
frame-check: node_modules
	npx vite build
	@port=$$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'); \
	npx vite preview --port $$port --strictPort > /tmp/echo-frame-check-$$port.log 2>&1 & pid=$$!; trap "kill $$pid 2>/dev/null" EXIT INT TERM; for i in $$(seq 1 30); do curl -sf -o /dev/null http://localhost:$$port/echo-sky-run/ && break; sleep 1; done; E2E_URL=http://localhost:$$port/echo-sky-run/ LEVEL="$(LEVEL)" SCENES="$(SCENES)" npm run frame-check

# Screenshots from the debug spawn URL at 960x540 and 1920x1080, written to shots/ (gitignored).
shots: node_modules
	npm run build
	@npx vite preview --port 4189 --strictPort > /tmp/echo-shots-preview.log 2>&1 & pid=$$!; trap "kill $$pid 2>/dev/null" EXIT INT TERM; for i in $$(seq 1 30); do curl -sf -o /dev/null http://localhost:4189/echo-sky-run/ && break; sleep 1; done; SHOTS_URL=http://localhost:4189/echo-sky-run/ npm run shots

# Records the learned agent clearing level 1-1 in a real browser through the ?agent=1 playback path,
# writing artifacts/agent-level1-1.webm (gitignored). Builds and serves the production bundle first,
# so the recording is of the shipped build. Needs the browser binary once: `npx playwright install chromium`.
agent-video: node_modules
	npm run build
	@npx vite preview --port 4190 --strictPort > /tmp/echo-agent-preview.log 2>&1 & pid=$$!; trap "kill $$pid 2>/dev/null" EXIT INT TERM; for i in $$(seq 1 30); do curl -sf -o /dev/null http://localhost:4190/echo-sky-run/ && break; sleep 1; done; AGENT_URL="http://localhost:4190/echo-sky-run/?agent=1&level=test-old-1-1&vol=0&debug=0" npm run agent-video

# The seeded imperfect player: the scripted autopilot made human-shaped on a fixed seed, so "where does
# a player die, hesitate, retry" is agent-measurable evidence without a human play. Prints clears /
# attempts, per-section times against the operator pace (MEDAL_FACTOR × the autopilot clear), deaths by
# cause and location, and retries per section; `--save` writes each seed's input stream under
# artifacts/imperfect/ for a browser replay. The small fixed seed set is what the fast tier runs; the
# broader sweep is `make imperfect-sweep`, off the merge path. Usage: make imperfect [LEVEL=test-old-1-1] [SEED=2] [SEEDS=8]
imperfect: node_modules
	node --experimental-strip-types src/toolkit/imperfect-cli.ts --level $(if $(LEVEL),$(LEVEL),test-old-1-1) $(if $(SEED),--seed $(SEED)) $(if $(SEEDS),--seeds $(SEEDS)) --save

# The broader imperfect sweep — 64 seeds, off the merge path. Usage: make imperfect-sweep [LEVEL=test-old-1-1]
imperfect-sweep: node_modules
	node --experimental-strip-types src/toolkit/imperfect-cli.ts --level $(if $(LEVEL),$(LEVEL),test-old-1-1) --sweep

# Record one imperfect run in a real browser through the ?imperfect=<seed> playback path, writing
# artifacts/imperfect-<level>-<seed>.webm (gitignored). Needs the browser binary once:
# `npx playwright install chromium`. Usage: make imperfect-video SEED=2 [LEVEL=test-old-1-1]
imperfect-video: node_modules
	@test -n "$(SEED)" || { echo "usage: make imperfect-video SEED=<n>  (e.g. SEED=2)"; exit 2; }
	@case "$(LEVEL)" in 1-1|1-2|1-3|1-4|2-1) echo "no imperfect player for $(LEVEL): it only runs right and jumps, and this level needs a way of its own"; exit 2;; esac
	npm run build
	@npx vite preview --port 4191 --strictPort > /tmp/echo-imperfect-preview.log 2>&1 & pid=$$!; trap "kill $$pid 2>/dev/null" EXIT INT TERM; for i in $$(seq 1 30); do curl -sf -o /dev/null http://localhost:4191/echo-sky-run/ && break; sleep 1; done; AGENT_URL="http://localhost:4191/echo-sky-run/?imperfect=$(SEED)&level=$(if $(LEVEL),$(LEVEL),test-old-1-1)&vol=0&debug=0" AGENT_VIDEO=artifacts/imperfect-$(if $(LEVEL),$(LEVEL),test-old-1-1)-$(SEED).webm npm run agent-video

# The reachability solver's own checks. Deliberately separate from `make test`: the solver is slow, and a
# solver in the default suite gets deleted the first time it is slow. Runs the slow tier only.
solve: node_modules
	npm run test:slow

# Re-record a level's golden replay (`src/levels/level<id>.replay.ts`) from the autopilot's own input
# stream on the enemy-free map (1-1 to 1-4 and 2-1: from their scripted routes). Run it after an intended physics or geometry change and review the
# fixture diff. Usage: make record LEVEL=1-2
record: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make record LEVEL=<id>  (e.g. LEVEL=1-2)"; exit 2; }
	node --experimental-strip-types src/levels/record-cli.ts $(LEVEL)

# One report per level, read against the level's spec (src/levels/<id>.spec.ts): structure, reachability,
# the no-Echo result, each Echo beat, each forbidden solution and the Echo timing margin (check M).
# Exits non-zero when a check fails. Usage: make level-check LEVEL=1-2
level-check: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make level-check LEVEL=<id>  (e.g. LEVEL=1-2)"; exit 2; }
	node --experimental-strip-types src/toolkit/level-check-cli.ts $(LEVEL)

# The level rater: the Platformer Level Rating Guide's fourteen-criterion scorecard, computed with no
# operator input (src/toolkit/rate.ts scores, src/levels/rate-measure.ts measures). The human criteria
# 9 and 12 stay n/r unless HUMAN passes the operator's readings. OUT writes the JSON scorecard; BASELINE
# compares against an earlier one and prints DECISION: KEEP / REVERT (exit 1 on REVERT). E2E=1 attests a
# green `make test` at this SHA (the guide verdict cannot read `ship` without it). SOLVER=0 skips
# the ~20 s reachability solver (gate 1 and criterion 5 then read n/r or the scripted probes).
# Usage: make rate LEVEL=1-2 [OUT=/tmp/1-2.json] [BASELINE=/tmp/1-2.json TARGET=13] [E2E=1] [HUMAN=9=4,12=3]
rate: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make rate LEVEL=<id> [OUT=file] [BASELINE=file TARGET=n] [SOLVER=0] [HUMAN=9=4,12=3]"; exit 2; }
	node --experimental-strip-types src/levels/rate-cli.ts $(LEVEL) \
		$(if $(OUT),--out $(OUT)) $(if $(BASELINE),--baseline $(BASELINE)) $(if $(TARGET),--target $(TARGET)) \
		$(if $(filter 0,$(SOLVER)),--no-solver) $(if $(filter 1,$(E2E)),--e2e-green) $(if $(HUMAN),--human $(HUMAN))

# The per-section fun rubric: the Platformer Level Fun Rubric's five engagement signals for every
# World 1 level, whole level and every section (src/toolkit/fun.ts measures). Prints only — three of
# the four levels fail it today, and a FAIL is a finding for the improvement loop, not a broken build.
# The same table is printed by `npm run build`, so every build's output carries the signals — and that
# same step writes the per-section review artifacts (artifacts/sections/): one autopilot screenshot
# strip per section and its dead-time timeline. The artifacts need a browser; the browserless build
# jobs skip them loudly, so only a build with Playwright installed produces them.
fun: node_modules
	node --experimental-strip-types src/toolkit/fun-cli.ts
	node --experimental-strip-types src/toolkit/section-artifacts-cli.ts
	node scripts/section-artifacts.mjs

# Assemble a build's perception-review bundle: the strips and dead-time timelines `npm run build`
# wrote, beside the level file and the checked-in prompt (review/perception-review.md), in one
# directory — artifacts/review/<sha>/<level>/. No model call: the bundle is the input, and a Claude
# Code session feeds it to an image-capable reviewer, which is what keeps this step credential-free.
# The SHA defaults to HEAD; pass SHA=<sha> to name the build explicitly.
# Usage: make review LEVEL=1-4 [SHA=4e1d719]
review: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make review LEVEL=<id> [SHA=<sha>]"; exit 2; }
	node --experimental-strip-types src/toolkit/review-bundle-cli.ts --level $(LEVEL) $(if $(SHA),--sha $(SHA))

# The gate on a reviewer's answer: exits non-zero on a bare score, an entry with no rubric signal, or
# an entry whose frame/column range is not inside its own section — the last one is what a fabricated
# or boilerplate list cannot pass.
# Usage: make review-check LEVEL=1-4 REVIEW=artifacts/review/<sha>/1-4/review.json
review-check: node_modules
	@test -n "$(LEVEL)" -a -n "$(REVIEW)" || { echo "usage: make review-check LEVEL=<id> REVIEW=<path>"; exit 2; }
	node --experimental-strip-types src/toolkit/review-bundle-cli.ts --level $(LEVEL) --check $(REVIEW)

# Post a round's play card, or record the operator's verdict on one.
#
# The card is the operator's one half-day per round, so this target refuses to produce it until the
# round has all three pieces of evidence — the per-section rubric result, the perception review's
# ranked list, and a green regression lock — and until the deployed build at URL reports a commit that
# contains this SHA in its `<meta name="commit">`. A refusal names every missing piece, not just
# the first.
#
# VERDICT= records what the operator answered, beside the card, in the file the next round reads
# (docs/improve-loop.md § 2). OUT= writes the card somewhere else — for rehearsing the record path
# without putting a verdict in the repo.
# Usage: make play-card LEVEL=1-4 [SHA=<sha>] [URL=<url>] [REVIEW=<path>]
#        make play-card LEVEL=1-4 SHA=<sha> VERDICT="ok — not boring"
play-card: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make play-card LEVEL=<id> [SHA=<sha>] [URL=<url>] [VERDICT=<text>]"; exit 2; }
	node --experimental-strip-types src/toolkit/play-card-cli.ts --level $(LEVEL) \
		$(if $(SHA),--sha $(SHA)) $(if $(URL),--url $(URL)) $(if $(REVIEW),--review $(REVIEW)) \
		$(if $(OUT),--out $(OUT)) $(if $(VERDICT),--verdict "$(VERDICT)")

# Render a level whole: one PNG at native scale (16 px per tile) with column ticks, a legend and a
# two-SHA stamp, plus overlapping section crops — artifacts/level-map/<renderer-sha>/<level-rev>/<level>/.
# Works for any level id, the `test-` gym rooms included. `LEVEL_REV=<sha>` renders an older geometry on
# top of the current renderer (the pre-rebuild pilot); the renderer SHA stays the checkout's HEAD, which
# is why the map stamps both. `LEVEL_MAP_OVERLAYS=none|all|<list>` picks the evidence overlays
# (sections, checkpoints, path, echoes, deaths, human); `LEVEL_MAP_RECORD_DEATHS=1` captures a real
# death recording first. Two runs on one build are byte-identical.
# Usage: make level-map LEVEL=1-4 [LEVEL_REV=225bedf] [LEVEL_MAP_OVERLAYS=all]
level-map: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make level-map LEVEL=<id> [LEVEL_REV=<sha>]"; exit 2; }
	npm run build
	LEVEL_MAP_LEVELS=$(LEVEL) $(if $(LEVEL_REV),LEVEL_REV=$(LEVEL_REV),) \
		$(if $(LEVEL_MAP_OVERLAYS),LEVEL_MAP_OVERLAYS=$(LEVEL_MAP_OVERLAYS),) \
		$(if $(LEVEL_MAP_RECORD_DEATHS),LEVEL_MAP_RECORD_DEATHS=$(LEVEL_MAP_RECORD_DEATHS),) \
		node scripts/level-map.mjs

# The shape a whole-level map review must fill: every section with its column span, and an empty list.
# Usage: make level-map-review-template LEVEL=1-4 > review/lists/<sha>/1-4.map.json
level-map-review-template: node_modules
	@test -n "$(LEVEL)" || { echo "usage: make level-map-review-template LEVEL=<id>"; exit 2; }
	node --experimental-strip-types src/toolkit/level-map-review-cli.ts --level $(LEVEL) --template

# The gate on a whole-level map review: exits non-zero on a bare score, an entry naming no rubric
# signal, an entry whose evidence names nothing the map draws, a column span outside its own section,
# or a section missing from the answer.
# Usage: make level-map-review-check LEVEL=1-4 REVIEW=review/lists/<sha>/1-4.map.json
level-map-review-check: node_modules
	@test -n "$(LEVEL)" -a -n "$(REVIEW)" || { echo "usage: make level-map-review-check LEVEL=<id> REVIEW=<path>"; exit 2; }
	node --experimental-strip-types src/toolkit/level-map-review-cli.ts --level $(LEVEL) --check $(REVIEW)

# Rebuild a recorded play session: replay its inputs, check its key frames, print the readable
# timeline and draw each level's map with deaths, Echoes, warps and notes. `FILE=<session.json>` is
# the file `?track=1`'s SAVE LOG button writes; `OUT=<dir>` is where the map SVGs go (default: beside
# the file). Exits non-zero on a commit mismatch or a key-frame mismatch, naming the frame.
# ALLOW_COMMIT_MISMATCH=1 rebuilds a log from an earlier build of the same levels with a warning
# (the files from 52b20ff0 and 95baef76).
# Usage: make rebuild-log FILE=session.json [OUT=dir] [ALLOW_COMMIT_MISMATCH=1]
rebuild-log: node_modules
	@test -n "$(FILE)" || { echo "usage: make rebuild-log FILE=<session.json> [OUT=<dir>]"; exit 2; }
	node --experimental-strip-types src/toolkit/session-rebuild-cli.ts $(FILE) $(if $(OUT),--out $(OUT),) $(if $(ALLOW_COMMIT_MISMATCH),--allow-commit-mismatch,)
