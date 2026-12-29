# AGENTS.md

Instructions for coding agents working on Echo Sky Run. Read `VISION.md` first when it exists; until
then the game description is the source of truth.

## What this is

A 2D side-scrolling platformer in the spirit of *Super Mario World* with one twist: the player leaves a
**Ghost Echo**, a translucent copy of themselves that stays solid for 4 s. It is a browser game —
Vite + TypeScript, no framework, no game engine.

## Commands

Use the Makefile targets; each installs dependencies first when `node_modules` is missing or stale.

| Command | Wraps | What it does |
|---|---|---|
| `make run` | `npm run dev` | Start the Vite dev server |
| `make test` | `make test-unit` + `make e2e` | **The gate.** The fast tier *and* the browser playthrough, because those are the level toolkit's two required checks: either half going red fails the target. Slower than the tier alone, deliberately — needs `npx playwright install chromium` once. |
| `make test-unit` | `npm test` | The fast test tier (vitest project `fast`) alone — the quick loop while editing |
| `make test-all` | `npm run test:all` | Both tiers, fast + slow — run it before merging any physics change |
| `make build` | `npm run build` | Typecheck (`tsc`) and production build |
| `make e2e` | `npm run build` + `npm run e2e` | Build, serve it, and play level 1-1 in a muted headless browser. Also measures the p99 of the game's own work per frame and the input-to-frame latency, and checks the debug spawn URL. CI runs it in six parts side by side; `E2E_PART=2 make e2e` runs only that part. Part 6 (`scripts/graphics-reset.mjs`) resets the browser's graphics memory and checks that the picture comes back whole and the game waits meanwhile. Needs the browser binary once: `npx playwright install chromium` |
| `make frame-check [LEVEL=<id>] [SCENES=<list>]` | `vite build` + `npm run frame-check` | The frame-time rule on the operator's laptop: work per frame **and** time between frames, at the level's start (default 1-1), with music, in the pause menu and in the tile view (about 15 s after the build). Uses the browser with the machine's graphics card, as the player does. Each scene has its own result: a pass counts at any load, a late frame above a load of one per core is `NO RESULT`, and `SCENES=pause,tiles` repeats those scenes alone. |
| `make rate LEVEL=<id>` | `node src/levels/rate-cli.ts` | Score a level against the Platformer Level Rating Guide with no operator input (~30 s). `OUT=` writes the JSON scorecard, `BASELINE= TARGET=` prints `DECISION: KEEP`/`REVERT`. The headless improvement loop that drives it is `docs/improve-loop.md` |
| `make shots` | `npm run build` + `npm run shots` | Build, serve it, and write `shots/1-1-960x540.png` and `shots/1-1-1920x1080.png` from the debug spawn URL (`shots/` is gitignored) |
| `make fun` | `npm run fun` | Print the per-section fun table for all World 1 levels, then write the per-section review artifacts under `artifacts/sections/` — one autopilot screenshot strip (PNG) and a dead-time timeline per reached section. Runs at the end of `npm run build` (`make build`), so every build produces them; skips loudly when there is no browser (the browserless CI build jobs). |
| `make review LEVEL=<id>` | `node src/toolkit/review-bundle-cli.ts` | Assemble a build's perception-review bundle into `artifacts/review/<sha>/<level>/`: that level's strips and timeline from `artifacts/sections/`, the level file, and `review/perception-review.md`, plus `bundle.json` and `review.template.json`. Makes **no model call** — the bundle is the input, a Claude Code session feeds it to an image-capable reviewer. `SHA=` names the build (default `git rev-parse --short=7 HEAD`). |
| `make review-check LEVEL=<id> REVIEW=<path>` | `node src/toolkit/review-bundle-cli.ts --check` | Gate a reviewer's `review.json` against the build: exits non-zero on a bare score, an entry naming no rubric signal, or an entry citing frames/columns outside its own section. A fabricated or boilerplate list cannot pass. |
| `make play-card LEVEL=<id> [SHA=] [VERDICT=]` | `node src/toolkit/play-card-cli.ts` | Post a round's play card, or record the operator's verdict on one. Refuses — naming every missing piece — unless the build carries the rubric result, a ranked review list for a build this one contains, and a green regression lock, and unless the deployed page's `<meta name="commit">` reports this exact SHA. Writes `review/play-cards/<sha7>/<level>.md`; `VERDICT=` appends the operator's words and writes `verdict.json` beside it. `docs/improve-loop.md` § 6 is the step. |

**Debug spawn URL:** `?level=1-1&x=<px>&y=<px>` starts Pip at that spot (pixel coordinates, not
tiles). Add `&freeze=1` to hold the simulation on the frame the page loaded — it renders one still
frame without the PAUSED banner, which is what makes a screenshot reproducible. `?lead=<px>` dials the
camera's look-ahead on a running build (`0` is no lead; absent uses `CAMERA_LEAD_X`), and any debug URL
starts in the level rather than on the tile view. The debug overlay's
P copies the current spot as that URL.

## Layout

| Path | Role |
|---|---|
| `src/physics/` | Fixed-timestep simulation: the 60 Hz accumulator loop, player movement and tile collision. Pure TypeScript. |
| `src/echo/` | Ghost Echo rules: mid-air placement, the air charge, the 240 f lifetime, the one-way top, the wall refusal, and the reason a placement is refused (`echoRefusal`). Pure and tested. |
| `src/render/` | Canvas renderer filling the browser window: a fixed 224 px logical height, a logical width derived from the window's aspect, and a fractional nearest-neighbour scale. The only place that touches the DOM or a canvas context. Every picture painted in advance is made through `src/render/art-store.ts` (`artCanvas`, `scratchCanvas`, `context2d`), which keeps its recipe and repaints it after a graphics reset; no other file may create a canvas or take a 2d context (`art-store.guard.test.ts`). |
| `src/render/camera.ts` | The camera as a pure value — scroll offset, deadzone and a small speed-scaled look-ahead. DOM-free, so the framing is a unit test. Whether it settles under Pip is `view-rest.ts`, which everything that moves a camera with him asks: not in the air, and not on an Echo that moves. |
| `src/levels/art-kit.ts` | A world's shared look, opted into per level by `artKit` in `LEVEL_META`: the kit's name, which solids are mill stone, and where decoration stands. Drawn by `src/render/art/meadow.ts` (terrain and decoration, pure) and `src/render/meadow-scene.ts` (the painted horizon); colours in `palette.ts`. The clock room of 1-B and the relic vault of 1-S are `src/render/art/vault.ts`. Decoration never carries a dark edge — that is what marks a solid. A kit level's windmill is painted on the background canvas on the prop's own angle, with only its treads in the play layer, and its `i` sign is a board that shows the live Echo key as a picture. `?level=test-meadow` is the showcase, `?level=1-1` the first whole level. Brasswater Harbour is the second kit: `src/render/art/harbour.ts` and `src/render/harbour-scene.ts`, showcase `?level=test-harbour`, first whole level `?level=2-1`; its water is the only scenery allowed below `HAZE_TOP`. Its bell buoys (listed by column) and shallows are watched by `src/game/harbour-watch.ts`, which reads the sim after each step and never changes it; so is the sea a Hook-Gull's dive ends in (`gullSea`). The airship from close by, her sails and what loose nets hang from are `src/render/art/harbour-ship.ts` (`aloft`, `sails`), showcase `?level=test-2-3`. A harbour map keeps nine free rows above its highest deck, net or cargo, because the view stops at the map's top row (`src/levels/headroom.test.ts`). What the kits share is `src/render/art/kit-grid.ts` and `src/render/scene-brush.ts`. Prism Hollow (World 3) is `src/render/art/prism.ts` and `src/render/prism-scene.ts`, showcase `?level=test-prism-hollow`. It is set in the dark, so its solids are marked by one bright line on top instead of a dark edge. What a single room asks for beyond that (clock doors, slab walls, lit and bottomless holes, a great clock) is `src/render/closing-draw.ts` with its masks in `src/render/art/closing.ts`, each switched on by a `PrismKit` field; first used by `?level=test-closing-time`. Live slimes, the guard, weight gates and their plates are in `src/render/reflections-draw.ts` (masks in `src/render/art/reflections.ts`), first used by `?level=test-reflections`. Tempest Works (World 4) is `src/render/art/tempest.ts` (play layer), `src/render/tempest-draw.ts` (air, fan signals, light, board) and `src/render/tempest-scene.ts` (the night outside, with its landmarks and weather beside it). Its halls have a tiled back wall with windows (`halls`), showcase `?level=test-4-1`; `setting: 'roof'` is the same night outside, showcase `?level=test-tempest-roof`. Its Echo is held to the glass, not the edge, in `echo-visibility.test.ts`, and `tempest.test.ts` measures what must stand out against wall, windows and moon. Water, belts, saws and doors have no drawing of their own there yet: they get one in `drawTempestForce`. Crown of Hours (World 5) is `src/render/art/crown.ts` (ground, pits, fences, halls), `src/render/crown-scene.ts` and `crown-palace.ts` (the evening sky and its five palace fronts), `crown-draw.ts` (the Echo's rim of night, the dusk in the pits) and `crown-machines.ts`, `crown-guards.ts`, `crown-pendulum.ts` with their masks in `art/`; showcase `?level=test-crown`. Its sky is light, so no scenery behind the play height is as pale as the Echo's glass, light blue is for what belongs to the ghost alone, and on the play layer crimson hangs only above heads (the palace's banners in the background are scenery, not the rule). The lamp and the Royal Beetle have rules in 5-1 (ghost lamps and `royal-beetle` enemies, first used by `?level=test-5-1` and `?level=5-1`); the Royal Chaser has rules in 5-2 (`royal-chaser` enemies, first used by `?level=test-5-2` and `?level=5-2`), where the Crown also draws the moving containers (`crown-machines.ts`) and the hanging plate (`plateMask`). The pendulum has no rules yet: `CrownKit.shown` plays it as a picture, and `art/crown-guards.ts` repeats the boxes they are drawn to. |
| `src/render/warp-fx.ts` | How World 3's warp looks, advanced once per fixed step and never read by the simulation: the rope (`rope.ts`), the trip back, the hint. Glow wells are `src/game/glow-well.ts` (rules, opted into by `wells`) and `src/render/well-draw.ts`; showcase `?level=test-warp-well`. |
| `src/levels/` | Level tile strings, one character per tile, plus the level's own playthrough tests and its level-toolkit gate (`<level>.toolkit.test.ts`). A level whose way turns round (1-1 to 1-4), or that rides moving Echoes or climbs nets (2-1 to 2-4), or waits for a fan, an eel or a saw (4-1 to 4-4), or borrows its ghost from a lamp room by room (5-1, 5-2), lists its clear as waypoints in `<level>.route.ts`, played by `scripted-route.ts`; `autopilot-routes.ts` hands it to every tool that plays a level by itself. |
| `src/toolkit/` | The level toolkit every level must pass: `level.ts` (pits, the measured sprint-jump reach, and which pits are Echo beats), `autopilot.ts` (a scripted clear of the populated level, recording every take-off), `no-echo.ts` (the launch sweep that proves an Echo beat cannot be crossed without the Echo) and `blind-jump.ts` (a landing outside the view at take-off). Pure and DOM-free; the browser playthrough is the toolkit's fourth check and lives in `scripts/e2e.mjs`. |
| `src/save/` | The versioned save and its migration: `save.ts` owns the key, the schema version and `migrate`, so G1's unversioned `{ bestSeconds }` store is upgraded in place. Settings are not part of it — they live under their own key. |
| `src/game/sim.ts` | The whole-game fixed step: places the Echo, steps the player, ages the Echoes, refreshes the air charge and checks the goal. Deterministic — the level's test and the browser check both drive it. |
| `scripts/` | `e2e.mjs`, the browser playthrough check (`npm run e2e`, `make e2e`), `graphics-reset.mjs` (its part 6), `graphics-reset-real.mjs` (the real GPU process reset against any URL), and `shots.mjs`, the screenshot tool (`npm run shots`, `make shots`). |
| `scripts/section-artifacts.mjs` | Replays the fun plan in chromium and composites the per-section strips + dead-time timelines into `artifacts/sections/` (`npm run fun`, run by `npm run build`). `artifacts/sections/` is generated and gitignored. |
| `review/` | Checked-in review prompts. `perception-review.md` is the one the perception-review bundle carries: per section, rank where a player gets bored or confused, each entry naming a fun-rubric signal and the frames/columns it read off that build's strip. |
| `src/toolkit/review-bundle.ts` | Assembles a build's review bundle from the section artifacts and validates a reviewer's answer against it (`make review`, `make review-check`). Pure and DOM-free; `artifacts/review/` is generated and gitignored. |
| `src/levels/level1-1.replay.ts` | A golden replay fixture: a recorded run of that level, RLE-encoded — one per level that has a recorded clear (`level1-2` to `level1-4`, `level2-1` to `level2-4`, `3-1` to `3-4`, `4-1` to `4-4`, `5-1`, `5-2` too). Generated by `make record LEVEL=<id>`, never hand-edited. |
| `src/audio/` | Sound, all synthesised (no sample files). `synth.ts`, `recipes.ts` and `score.ts` are pure, so vitest renders and measures every sound. `events.ts` maps a fixed step to its sound events. `engine.ts` is the only Web Audio code; the bank renders in `render.worker.ts`. A track outside the bank renders only when a level that plays it is highlighted or started; a new one is a name in `MUSIC_TRACKS` and an entry in `EXTRA_TRACKS` (`bank.ts`). `?audiolog=1` traces every sound; `?vol=0` mutes. |
| `src/ui/` | The game's own UI shell: `controls-card.ts` (the DOM controls card), `gamepad.ts` / `gamepad-shell.ts` (the pad presses the game's keys), `fullscreen.ts` (F), and `screens.ts` — the game loop's screens (title, pause, settings, results) as a pure state machine, so the navigation rules are a unit test and the renderer only draws what it decides. |
| `src/main.ts` | Browser shell: wires input → simulation → renderer, and owns the `requestAnimationFrame` loop. |
| `src/build-info.ts` | Build label (short SHA · build time · version), fed by `define` in `vite.config.ts` — the same value as `<meta name="commit">`. |

## Rules

- **Physics isolation:** nothing under `src/physics/` or `src/echo/` may import the DOM, a canvas, or
  any browser API. They stay pure and deterministic — no `Math.random`, `Date`, or `performance.now`.
  Time enters only as the fixed `DT`.
- **Determinism is tested:** the same input sequence over the same number of ticks must produce
  bit-identical state. Any physics change keeps that test green.
- **Rendering is decoupled:** the renderer draws interpolated state and never advances the simulation.
  A frame-rate change must not change what the simulation does.
- **A picture painted in advance goes through the art store:** `artCanvas(w, h, paint)` makes the canvas and
  keeps the recipe that paints the whole picture from blank; the store watches every canvas's
  `contextlost`/`contextrestored`, pauses the game while any is lost, and paints a dirty picture again on the
  first `drawImage` that needs it. Never create a canvas or take a 2d context anywhere else — the guard test
  fails, because such a picture would stay blank after a graphics reset.
- **Tuning values live in one place.** `RUN_MAX` 2.25 px/f, `SPRINT_MAX` 3.0 px/f at meter 112,
  `METER_MAX` 112, coyote time `COYOTE_F` 6 f, jump buffer `JUMP_BUFFER_F` 6 f, Echo life `ECHO_LIFE_F`
  240 f, one air charge `ECHO_AIR_CHARGES` 1, camera lead `CAMERA_LEAD_X` 64 px once moving. Never
  loosen a test to make a constant pass.
- **Tests drive the real path:** go through the simulation's own step function, never a hand-set flag
  the game does not produce.
- **Every level passes the toolkit:** `make test` runs the autopilot clear and the browser
  playthrough, and a level's `<level>.toolkit.test.ts` runs the no-Echo sweep and the blind-jump
  check. A new level gets the same file. A check that cannot fire is worse than no check, so each one
  ships with a known-positive control (a synthetic gap a sprint jump clears, a planted off-screen
  landing).
- **A tool plays a level under the level's own rules.** Pass them to `createSim`: `simRulesFor(id)` when
  you have an id (once per run, because a boss in them is one fight), `profile.rules` when you have a
  profile, and `rules: profileRules(LEVEL_META)` when you write a profile or a spec.
  Profiles, specs and the toolkit's functions require them, so leaving them out does not compile.
  `createSim` does not, so `src/levels/level-rules.guard.test.ts` fails on a call outside the tests that
  passes none, and on a new optional parameter typed as rules. Nothing checks that the rules you pass
  are the right level's.
- **A failing toolkit check is a finding, not a threshold to move.** If the blind-jump check flags a
  landing, the level or its sign changes; the check does not get a wider view.
- **Driven browsers are cheap:** every browser an agent drives launches with `--mute-audio` and a
  960×540 viewport, and the session is closed as soon as its shots are taken. Audio on the operator's
  speakers is a defect, not noise.

## Feel and performance budgets

These are the numbers from [[Exceptional Platformer Design Guide]] that this level must hold. Each is
a test, not a note — a regression fails `make test` or `make e2e` instead of surfacing at a play gate.

| Budget | Value | Where it is enforced |
|---|---|---|
| Input-to-frame | ≤ 3 frames | `src/physics/input-latency.test.ts` (fixed-step sampling, 30–165 Hz), and a real key press measured in `make e2e` |
| Corner correction | ≤ 4 px | `src/physics/corner.test.ts` — a rising jump that clips a ceiling corner slips past; a 6 px overlap still stops |
| Camera framing | A 64 px look-ahead (`CAMERA_LEAD_X`) in the direction of travel, speed-independent across the running range (full by a walk, ramping in only from rest) — 48 px ahead of centre at a sprint, well short of the 30%-of-view version the operator rejected | `src/render/camera.test.ts`, over view widths 224–800 px at 1 px and 3 px steps, at the default and a configured lead, and asserting a walk and a sprint frame identically |
| Frame time | p99 < 18 ms, menus 16.8 ms | Two readings over a 120-frame window of the live `requestAnimationFrame` loop. The game's own work per frame (update plus drawing calls): `make e2e`, on GitHub too. The time between frames: `make frame-check`, on the operator's laptop |
| Heap allocations | zero per frame in the fixed step | `src/game/alloc.test.ts` — asserts the per-frame scratch objects and arrays keep their identity |
| Golden replay | frame-exact | `src/levels/<level>.replay.test.ts` — a recorded run of that level must land on the same frame, position and velocity |

**A budget is met by retuning a constant, never by loosening a test.** If the camera misses the
dead zone, change `CAMERA_DEADZONE_X`; if a jump clips a corner it should not, change
`CORNER_CORRECTION_PX`. Widening a threshold moves the bar the guide set.

**The frame time is judged in two places** (operator, attention card
`cb415404b5f0e694c95acc8128cf14ef`, 2026-12-22). A GitHub runner shares its machine, so the time
between two frames there jumps to 33 ms with nothing wrong in the game. The browser job therefore
fails on the game's own work per frame and only prints the time between frames; it also slows every
frame down on purpose and requires that the check notices. The work reading ends when the drawing
calls return, so what the browser does with them afterwards shows only in the time between frames.
That rule stays: run `make frame-check LEVEL=<id>` on the laptop before a new level replaces an old
one. A pass there counts at any load, because a busy machine can only make a frame later; a failure
on a busy machine is no result and is repeated (operator, attention card
`510422ee969a077811833cebd84a3af0`, 2026-12-22).
It draws with the graphics card, as the player's browser does. The browser job on GitHub has none, and
there the work reading has a cliff: once the pictures laid on one canvas in a frame take too much
memory, the browser stops and draws on the spot, and the frame jumps from under 1 ms to 12 ms and more.
Empty pixels count like painted ones, so `background.ts` cuts every kit strip to its painted part. If
the check turns red, look at the size of the pictures first, not at how often they are drawn.
No other budget has a second place.

**The allocation budget is enforced structurally, not by a heap measurement.** V8 optimises
short-lived objects away and scavenges the rest between two `memoryUsage()` samples, so an
allocating loop and an allocation-free one both measure ~0 bytes per iteration — a test built on
that number passes whatever the code does. What the code guarantees instead is object reuse, which
is observable: every scratch box and per-frame array keeps its identity across calls. A
re-introduced `map`/`filter`/object literal changes an identity and the test fails.

**The golden replay is a fixture, not a driver.** `src/levels/<level>.replay.ts` holds the recorded
per-frame input of a run that clears the level. When a physics or level change is intended, re-record
it with `make record LEVEL=<id>` (the recorder plays the autopilot's own input stream, or the level's scripted route for 1-1 to 1-4, 2-1 to 2-4, 3-1 to 3-4, 4-1 to 4-4, 5-1 and 5-2, and re-derives
the finish through the physics) and review the fixture diff — a fixture updated without a look is a
test that no longer guards anything.

**Re-recording uses the enemy-free map** (3-3 alone keeps its enemies: its slimes hold the gate), the same one `level1-1.test.ts` uses: enemies and the ?
block change a scripted run's shape, and both have their own tests. The shipped level's playthrough
is the browser check's job. `enemyFreeRows` (`src/levels/record.ts`) is the one stripper.

## Workflow

Feature branch + pull request into `master`, merged with a merge commit (`gh pr merge --merge`).

- **Every PR adds a CHANGELOG bullet** under `## Unreleased` (`feat:` / `fix:` / `chore:` …), which
  drives the automatic release.
- **PRs merge on green CI:** `.github/workflows/ci.yml` runs `npm ci`, `npm test` (fast tier) and
  `npm run build` on every pull request. `pages.yml` deploys production on push to `master` and a
  playable preview per open PR at `https://bborbe.github.io/echo-sky-run/pr-<n>/`.
- **Verify a deploy by `<meta name="commit">`**, never by the Pages run's colour: a `cancelled` Pages
  run is a queued run replaced by a newer one, which deploys the live master head.

## Test tiers

Tests are split into two vitest projects in `vite.config.ts`: `slow` is every
`src/**/*.slow.test.ts`, `fast` is every other `src/**/*.test.ts`. A test that takes ≥ 2 s in the `ci.yml`
log belongs in a file named `*.slow.test.ts`. The nightly run spreads the slow files over parallel jobs, and
tests in one file never run side by side: give each level its own file (`level-check.<level>.slow.test.ts`).
`level-check.coverage.test.ts` fails for a shipped level without one.

| Tier | Runs | Where |
|---|---|---|
| fast | `npm test` / `make test` | every PR and master commit (`ci.yml`; a branch without a PR gets no run, a draft PR is enough, but one that conflicts with master gets none until master is merged into it), before every commit locally |
| fast + slow | `npm run test:all` / `make test-all` | every `v*` tag (`release.yml`, the slow tier in parallel jobs), locally before merging a physics change |
| slow | `npm run test:slow` | nightly on master (`nightly.yml`); red opens or comments a `nightly-failure` issue |

Releases are automatic (`.maintainer.yaml` `release.autoRelease`). Every PR adds a bullet under
`## Unreleased` in `CHANGELOG.md` — the releaser cuts a release only when that section is non-empty.
Never cut a release by hand.

## Lessons from the 1-1 play gate

Each rule below came out of a row the operator judged not ok during the play gate; the commit in
parentheses is where it was learned.

- **Standing on a spawned Echo must behave like standing on solid ground.** The Echo's edges act as
  walls, so Pip does not slide off at sprint speed, and a landing with jump still held re-arms the jump
  buffer so the same hold lifts him off without a release-and-press (`d729080`).
- **Camera lead is small, tunable and speed-independent.** A lead of `CAMERA_LEAD_X = 64` reads as "a
  little bit ahead" rather than "too extreme"; expose it as a URL parameter so the operator can dial it
  in on the running build, and keep the lead constant in pixels regardless of travel speed (`2f0edf1`,
  `536a44c`).
- **Level tiles need a rendered still in the level's own colours.** Use a hero crop of the level's
  distinctive moment, chosen at level design, so a player recognises a level by look rather than by
  label — one renderer serves both the tile thumbnail and the background preview (`cfd4645`).
- **Gamepad: read analog triggers by `value >= 0.5`, never `pressed` alone.** Sprint sits on the left
  trigger and Echo on the right, so the pair is symmetric; the controls card renders pad button names
  whenever a pad is connected, and no panel may draw over another (`0a078d1`).
