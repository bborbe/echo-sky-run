/**
 * B-1 "The Bell Stair": the designer's scripted route through the real `stepSim`, and the fast line.
 *
 * The careful route is the designer's own paper run (`~/.local/share/echo-sky-run-plain-rooms/b-1/route.mjs`,
 * read from the designer's paper before the room was built) ported to the engine's own step: seven steps,
 * one move list per step, reading the live sim every frame and giving back the next frame's keys. It is
 * the recorded designer run the medal table is calibrated from (`test-b-1.times.ts`): 2587 f at 60 Hz.
 * The paper route read 2382 f before step 3's low corridor was made safe with every jump up to 3 f
 * late: the route waits on the flag's floor for the corridor's Dream-Eater to be at the pocket's near
 * side walking right, so it is at the far side when Pip lands, and the step's Echo is left only then
 * (188 f of its 240 f are needed, 22 % left — over check M's floor).
 *
 * The fast line is the same route with the run key held wherever it can be held, the first safe frame
 * taken at each window, and the Dream-Eater of step 1b stomped on the first pass instead of waiting for
 * it to walk back to the trough's left edge: 2342 f, 9.5 % shorter. Both clear the populated room with
 * no death.
 */

import type { AutopilotDriver } from '../../autopilot-driver.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, TILE } from '../../physics/constants.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import type { AutopilotRun } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { LEVEL_META, LEVEL_ROWS } from './test-b-1.level.ts'
import { profileRules } from '../level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from '../scripted-route.ts'

/** The keys of one frame after another, each decided from the sim as it stands when it is asked for. */
export type Script<Result = void> = Generator<SimInput, Result, void>

const T = TILE

export const key = (
  dir: -1 | 0 | 1,
  o: { j?: boolean; jp?: boolean; c?: boolean; sprint?: boolean } = {},
): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump: o.j === true,
  jumpPressed: o.jp === true,
  sprint: o.sprint === true,
  echoPressed: o.c === true,
})

/** One move: the next frame's keys from the live sim and the frames since the move began; null when done. */
export type Move = (sim: SimState, f: number) => SimInput | null

/**
 * Stand still for `n` frames. `wait(0)` keeps the designer's pause points (`P(o)` in the paper route)
 * in place with no pause: the recorded run is the one without hesitations.
 */
export const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)

/** Run in `dir` until Pip reaches `x` tiles (not waiting for him to stop). */
export const go = (dir: 1 | -1, x: number, sprint: boolean): Move => (s) => {
  if (dir > 0 ? s.player.x >= x * T : s.player.x <= x * T) return null
  return key(dir, { sprint })
}

/** Brake to a standstill at `x` tiles (within `tol` px); the braking distance is the player's own. */
export const settle = (x: number, tol = 0.4): Move => (s, f) => {
  const p = s.player
  const dx = x * T - p.x
  if (Math.abs(dx) <= tol && Math.abs(p.vx) < 0.1) return null
  if (f > 300) return null
  const dirTo = Math.sign(dx)
  const vToward = p.vx * dirTo
  const stopDist = (vToward * vToward) / (2 * 0.09375)
  if (vToward > 0.02 && Math.abs(dx) <= stopDist + 0.5) return dirTo > 0 ? key(-1) : key(1)
  if (Math.abs(dx) > tol) return dirTo > 0 ? key(1) : key(-1)
  if (Math.abs(p.vx) > 0.1) return p.vx > 0 ? key(-1) : key(1)
  return key(0)
}

/**
 * Jump once, holding the jump for `hold` frames (all of it when absent) and pressing C on frame `c`.
 * `dir` may read the live sim (step 4 steers onto the shelf). Holding the jump through the landing on an
 * Echo springs off it again, so one hop is the step up to the shelf.
 */
export const hop = (
  dir: -1 | 0 | 1 | ((s: SimState) => -1 | 0 | 1),
  o: { hold?: number; c?: number; sprint?: boolean } = {},
): Move => {
  let air = false
  return (s, f) => {
    if (f === 0) air = false
    if (f > 0 && s.player.grounded && air) return null
    if (!s.player.grounded) air = true
    if (f > 160) return null
    const d = typeof dir === 'function' ? dir(s) : dir
    return key(d, { j: f < (o.hold ?? 999), jp: f === 0, c: o.c === f, sprint: o.sprint ?? false })
  }
}

export const waitFor = (pred: (s: SimState) => boolean, cap = 300): Move => (s, f) =>
  pred(s) || f >= cap ? null : key(0)

/** Run right and hop whatever blocks the way (a step, a stair) until `x` tiles, on the ground. */
const RUNHOP = (x: number, sprint: boolean): Move => {
  let j = 0
  let lx = 0
  return (s, f) => {
    if (f === 0) {
      j = 0
      lx = -1
    }
    const p = s.player
    if (p.x >= x * T && p.grounded) return null
    if (f > 500) return null
    const blocked = Math.abs(p.x - lx) < 0.01 && p.grounded && f > 2
    lx = p.x
    if (blocked) j = 26
    const jp = j === 26
    if (j > 0) j--
    return key(1, { j: j > 0, jp, sprint })
  }
}

/**
 * The high gear hop: run under the gear, jump three frames and press C on the way down as the feet
 * first pass the gear's band — high enough to press it, high enough to stay out of the Dream-Eater's reach.
 */
const HI = (): Move => {
  let left = false
  let done = false
  return (s, f) => {
    if (f === 0) {
      left = false
      done = false
    }
    if (!s.player.grounded) left = true
    if (left && s.player.grounded) return null
    if (f > 200) return null
    const r = 15 * T - s.player.y - s.player.h
    const c = !done && s.player.vy > 0 && r < 33
    if (c) done = true
    return key(done ? 0 : 1, { j: f < 3, jp: f === 0, c })
  }
}

/** The Dream-Eater of step 1b (the trough at cols 34-40), alive or dead. */
const eaterOf = (s: SimState) => s.enemies.enemies.find((e) => e.kind === 'dream-eater' && e.baseX > 34 * T && e.baseX < 41 * T)

/** The designer's stomp: wait at 33 for the eater to reach the trough's left end walking left, then jump on it. */
const STOMP = (): Move => {
  let left = false
  return (s, f) => {
    if (f === 0) left = false
    if (!s.player.grounded) left = true
    const e = eaterOf(s)
    if ((left && s.player.grounded) || f > 400 || !e || e.dead) return null
    const dx = e.x + 2 - s.player.x - s.player.vx * 6
    if (!left) {
      const want = e.x < 35.3 * T && e.vx < 0
      return want ? key(1, { j: true, jp: s.player.grounded }) : key(0)
    }
    return key(dx > 2 ? 1 : dx < -2 ? -1 : 0, { j: f < 9 })
  }
}

/**
 * The fast stomp: run into the trough to 36.5, wait there for the eater to come back to 37.5 walking
 * left, and jump onto it at the first pass — no wait for the trough's far end.
 */
const STOMP_FAST = (): Move => {
  let phase = 0
  let waitF = 0
  let air = false
  let jumpF = -1
  return (s) => {
    const p = s.player
    const e = eaterOf(s)
    if (phase === 0) {
      if (p.x >= 36.5 * T) {
        phase = 1
        return key(0)
      }
      return key(1)
    }
    if (phase === 1) {
      const dx = 36.5 * T - p.x
      if (Math.abs(dx) <= 0.5 && Math.abs(p.vx) < 0.1) {
        phase = 2
        return key(0)
      }
      const dirTo = Math.sign(dx)
      const vt = p.vx * dirTo
      const sd = (vt * vt) / (2 * 0.09375)
      if (vt > 0.02 && Math.abs(dx) <= sd + 0.5) return dirTo > 0 ? key(-1) : key(1)
      if (Math.abs(dx) > 0.4) return dirTo > 0 ? key(1) : key(-1)
      return p.vx > 0 ? key(-1) : key(1)
    }
    if (phase === 2) {
      waitF += 1
      if (e !== undefined && e.x >= 37.45 * T && e.x <= 37.55 * T && e.vx < 0) {
        phase = 3
        jumpF = 0
      }
      if (waitF > 400) return null
      return key(0)
    }
    // Phase 3: the jump onto the eater, steering over its middle and letting go on the way down.
    if (jumpF > 0 && p.grounded && air) return null
    if (!p.grounded) air = true
    if (e === undefined || e.dead) return p.grounded && air ? null : key(0)
    if (jumpF === 0) {
      jumpF = 1
      return key(1, { j: true, jp: true })
    }
    const target = e.x + e.w / 2 - PLAYER_W / 2
    const dx = target - p.x
    const dir = p.vy > 0 ? (dx > 1.5 ? 1 : dx < -1.5 ? -1 : 0) : dx > 0 ? 1 : 0
    const j = jumpF < 6
    jumpF += 1
    return key(dir, { j })
  }
}

/** One step's moves. Each `part` is a fresh list: the moves inside carry their own frame counters. */
function parts(fast: boolean): readonly (readonly Move[])[] {
  const sprint = fast
  const run = (dir: 1 | -1, x: number, sp = sprint): Move => go(dir, x, sp)
  const hopUp = (dir: -1 | 0 | 1 | ((s: SimState) => -1 | 0 | 1), o: { hold?: number; c?: number; sprint?: boolean } = {}): Move =>
    hop(dir, { ...o, sprint: o.sprint ?? sprint })
  const stairs = (): Move => RUNHOP(99.2, sprint)
  const bell = (): Move => RUNHOP(207, sprint)
  const rh = (x: number): Move => RUNHOP(x, sprint)
  const climb = fast ? STOMP_FAST() : STOMP()
  const hop2 = fast ? hopUp(1, { c: 7, hold: 8 }) : hopUp(0, { c: 7, hold: 8 })
  return [
    // Step 1a "Don't feed it" (cols 0-27): lamp, trough, high gear hop, gate 23, flag 28.
    [
      wait(0),
      wait(0),
      run(1, 11.2, false),
      HI(),
      hopUp(1, { hold: 9, sprint: false }),
      rh(28.1),
    ],
    // Step 1b "It lies too low" (cols 28-49): stomp the eater, ghost low on gear 37, gate 45, flag 50.
    [
      wait(0),
      wait(0),
      run(1, 32.2, false),
      settle(33),
      climb,
      settle(37.2, 3),
      hopUp(0, { hold: 3, c: 5, sprint: false }),
      wait(1),
      hopUp(1, { hold: 6, sprint: false }),
      rh(50.1),
    ],
    // Step 2 "The chain carries you" (cols 50-74): ghost over the chain, ride it over the Chaser's lane.
    [
      wait(0),
      wait(0),
      run(1, 59.4),
      hop2,
      waitFor((s) => s.player.x >= 68.6 * T || s.deaths > 0, 260),
      hopUp(1, { hold: 8 }),
      run(1, 75.1),
    ],
    // Step 3 "Send it ahead" (cols 75-101): ghost rides alone to gear 90, down the shaft, gate 88, stairs, flag 102.
    [
      wait(0),
      run(1, 76.0),
      settle(76.0),
      // Wait on the flag's floor for the low corridor's Dream-Eater to be at the pocket's near side
      // walking right: it is at the far side when Pip lands, so the Echo's life starts only now —
      // the belt takes about 120 f to bring it from the lip to gear 90.
      waitFor((s) => {
        const e = s.enemies.enemies.find((e) => e.kind === 'dream-eater' && e.baseX > 82 * T && e.baseX < 99 * T)
        return e === undefined || e.dead || (e.x <= 83.4 * T && e.vx > 0)
      }, 200),
      run(1, 78.2),
      hopUp(1, { hold: 12 }),
      run(1, 82.9),
      hopUp(0, { c: 7, hold: 7 }),
      (s) => (s.player.x < 81.4 * T ? null : key(-1)),
      // Drop down the shaft to the low corridor's floor at its foot (col 81), left of the pocket
      // between the hurdles at 82 and 86 where the Dream-Eater patrols; wait for the eater to be at
      // the pocket's far side before running: the lane is narrow, and the wait keeps the pass safe
      // with every jump up to 3 f late.
      (s, f) => {
        if (!s.player.grounded) return s.player.x > 80.9 * T ? key(-1) : key(0)
        if (f > 400) return null
        const e = s.enemies.enemies.find((e) => e.kind === 'dream-eater' && e.baseX > 82 * T && e.baseX < 99 * T)
        if (e !== undefined && !e.dead && e.x < 84.6 * T) return key(0)
        return null
      },
      stairs(),
      run(1, 102.1),
    ],
    // Step 4 "Both lamps dark" (cols 102-127): ghost at lamp A as a step, shelf, lamp B, both lamps out, gate 123, flag 128.
    [
      wait(0),
      run(1, 106.4),
      settle(108.8),
      wait(0),
      hopUp(0, { c: 28 }),
      (_, f) => (f < 4 ? key(0) : null),
      hopUp((s) => (s.player.y + s.player.h < 8 * T + 2 || s.player.x < 109.9 * T ? 1 : 0)),
      run(1, 113.2),
      settle(113.6),
      hopUp(1, { c: 10, hold: 6 }),
      run(1, 121.4),
      waitFor((s) => s.switches.doors.find((d) => d.x === 123 * T)?.open === true, 200),
      run(1, 128.1),
    ],
    // Step 5 "The combination" (cols 128-160): ride the first ghost over the beetle, leave the second at the far lamp, gate 157, flag 161.
    step5(fast),
    // Step 6 "The race" (cols 161-202): high ghost on gear 171, gate 178, ghost over the belt at the C window,
    // ride over the beetle and the pit, bell gate 197, the bell at 200.
    [
      wait(0),
      wait(0),
      run(1, 11.2 + 156),
      HI(),
      hopUp(1, { hold: 9 }),
      rh(177),
      run(1, 184),
      hopUp(0, { c: 6, hold: 8 }),
      waitFor((s) => s.player.x >= 193.7 * T || s.deaths > 0, 260),
      hopUp(1, { hold: 8 }),
      bell(),
    ],
  ]
}

/**
 * Step 5 "The combination" (cols 128-160): ride the first ghost over the beetle, leave the second at
 * the far lamp, gate 157, flag 161. `firstGhostRunTo` is the column Pip runs to before the hop that
 * leaves the first ghost (the designer's 138.9); `standAtFarLamp` frames are stood on the far lamp
 * before the second ghost is left (0 in the designer's run). The lamp-life test plays the room at the
 * operator's pace through the two.
 */
function step5(fast: boolean, firstGhostRunTo = 138.9, standAtFarLamp = 0, firstPressF = 6): readonly Move[] {
  const sprint = fast
  const run = (dir: 1 | -1, x: number, sp = sprint): Move => go(dir, x, sp)
  const hopUp = (dir: -1 | 0 | 1 | ((s: SimState) => -1 | 0 | 1), o: { hold?: number; c?: number; sprint?: boolean } = {}): Move =>
    hop(dir, { ...o, sprint: o.sprint ?? sprint })
  return [
    wait(0),
    wait(0),
    run(1, firstGhostRunTo),
    hopUp(0, { c: firstPressF, hold: 8 }),
    waitFor((s) => s.player.x >= 148.7 * T || s.deaths > 0, 260),
    hopUp(1, { hold: 8 }),
    run(1, 151.1),
    (s) => (s.player.grounded && !s.player.onPlatform ? null : key(0)),
    wait(standAtFarLamp),
    hopUp(0, { c: 5, hold: 8 }),
    run(1, 155.9),
    waitFor((s) => s.switches.doors.find((d) => d.x === 157 * T)?.open === true, 200),
    run(1, 161.1),
  ]
}

/** The step 5 moves alone, for the longer-life test: `firstGhostRunTo`, `standAtFarLamp` and `firstPressF` as `step5` takes them. */
export function testB1Step5Moves(firstGhostRunTo = 138.9, standAtFarLamp = 0, firstPressF = 6): readonly Move[] {
  return step5(false, firstGhostRunTo, standAtFarLamp, firstPressF)
}

/** Play the designer route's first `steps` steps (1-7) through the real step: the sim is left where that step ends. */
export function playTestB1Steps(sim: SimState, steps: number): void {
  for (const part of parts(false).slice(0, steps)) for (const input of follow(sim, part)) stepSim(sim, input)
}

/** Play the designer route's steps 1-4 (cols 0-127) through the real step: the sim is left at step 5's flag. */
export function playTestB1ToStep5(sim: SimState): void {
  playTestB1Steps(sim, 5)
}

/** Play a list of moves through the real step, calling `onFrame` after each step (the lamp-life test's timing read). */
export function playTestB1Moves(sim: SimState, plan: readonly Move[], onFrame?: (sim: SimState) => void): void {
  for (const input of follow(sim, plan)) {
    stepSim(sim, input)
    onFrame?.(sim)
  }
}

/** The per-frame inputs a plan gives from the sim's current state, one at a time (the caller steps the sim). */
export function* testB1Follow(sim: SimState, plan: readonly Move[]): Generator<SimInput, void, void> {
  yield* follow(sim, plan)
}

/** The per-frame inputs of the designer route's first `steps` steps (1-7), recorded from the level's own start. */
export function testB1StepsInputs(steps: number): SimInput[] {
  const sim = createSim(parseLevel(LEVEL_ROWS), undefined, TEST_B_1_PROFILE.rules)
  const inputs: SimInput[] = []
  for (const part of parts(false).slice(0, steps)) {
    for (const input of follow(sim, part)) {
      inputs.push(input)
      stepSim(sim, input)
    }
  }
  return inputs
}

/** Play a list of moves through the real step, stopping on a death or the goal. */
function* follow(sim: SimState, plan: readonly Move[], cap = 1500): Script {
  let i = 0
  let at = 0
  for (let f = 0; f < cap; f++) {
    let input: SimInput | null = i < plan.length ? plan[i]!(sim, at) : key(0)
    while (input === null && i < plan.length) {
      i++
      at = 0
      input = i < plan.length ? plan[i]!(sim, 0) : key(0)
    }
    if (i >= plan.length) return
    yield input as SimInput
    at++
    if (sim.deaths > 0 || sim.goalReached) return
  }
}

/** The whole room: the seven steps in order. */
function* wholeLevel(sim: SimState, fast: boolean): Script {
  for (const part of parts(fast)) yield* follow(sim, part)
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function testB1Driver(fast: boolean): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      script ??= wholeLevel(sim, fast)
      const next = script.next()
      const input = next.done === true ? key(0) : next.value
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      script = null
      echoes = 0
    },
    get echoPlaced(): boolean {
      return echoes > 0
    },
    get echoesPlaced(): number {
      return echoes
    },
  }
}

/** The fast line's measured clear, in frames. */
export const TEST_B_1_FAST_FRAMES = 2342

/** The toolkit profile the routes run against: the room's own rows and rules. */
export const TEST_B_1_PROFILE: LevelToolkitProfile = {
  id: 'test-b-1',
  rows: LEVEL_ROWS,
  // The designer route's first Echo: the gear at 15 in step 1a's trough.
  echoAtX: 242,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful designer run: the tests and the tools use this. */
export function createTestB1RouteDriver(): AutopilotDriver {
  return testB1Driver(false)
}

/** A stateful driver for one fast run. */
export function createTestB1FastRouteDriver(): AutopilotDriver {
  return testB1Driver(true)
}

/** Play B-1 to the bell along the designer's route through the real `stepSim`, recording take-offs. */
export function runTestB1Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB1Driver(false), { rows: LEVEL_ROWS, rules: TEST_B_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play B-1 along the fast line: the run key held, the first safe frame of each window. */
export function runTestB1FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(testB1Driver(true), { rows: LEVEL_ROWS, rules: TEST_B_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function testB1RouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB1Driver(false), rows, TEST_B_1_PROFILE.rules)
}

/** The fast route's per-frame input stream. */
export function testB1FastRouteInputs(rows: readonly string[] = LEVEL_ROWS): SimInput[] {
  return driverRouteInputs(testB1Driver(true), rows, TEST_B_1_PROFILE.rules)
}
