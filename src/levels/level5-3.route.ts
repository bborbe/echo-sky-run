/**
 * Level 5-3's scripted routes. The Pendulum waits for a bob's swing, carries a ghost through a fence, lets the wind lift
 * it and throws Pip up a wall, so the general rightward autopilot cannot play it. Its routes are the room's own scripted
 * player (`test/test-5-3-player.ts`): one plan per room that reads the live sim every frame and gives back the next
 * frame's keys, driven through the real `stepSim`.
 *
 * `runLevel53Route` goes for the goal alone; it is the clear the medals, the preview and the tools read.
 * `runLevel53CoinRoute` takes all three Relic Coins in one run.
 */

import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_5_3_ROWS, LEVEL_5_3_SECTION_BOUNDS, LEVEL_5_3_SECTION_CLAIM_BOUNDS, LEVEL_META } from './level5-3.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import {
  key,
  room0CoinPlan,
  room0Plan,
  room1Plan,
  room2CoinPlan,
  room2Plan,
  room3Plan,
  room4Plan,
  room4ThrowPlan,
  room5Plan,
  room6Plan,
  room7CoinPlan,
  room7Plan,
  type Move,
} from './test/test-5-3-player.ts'

/** The keys of one frame after another, each decided from the sim as it stands when it is asked for. */
export type Script<Result = void> = Generator<SimInput, Result, void>

/** The keys of a plan of moves, one after the other, until `stop` holds or nothing has been left to do for 400 frames. */
function* follow(sim: SimState, plan: readonly Move[], stop: (s: SimState) => boolean, cap = 5000): Script {
  let i = 0
  let at = 0
  for (let f = 0; f < cap; f++) {
    let input: SimInput | null = i < plan.length ? plan[i]!(sim, at) : key(0)
    while (input === null && i < plan.length) {
      i++
      at = 0
      input = i < plan.length ? plan[i]!(sim, 0) : key(0)
    }
    yield input as SimInput
    at++
    if (stop(sim) || sim.deaths > 0 || sim.goalReached) break
    if (i >= plan.length && at > 400) break
  }
}

const past = (room: number) => (s: SimState): boolean => s.echoRoom > room || s.deaths > 0
const goal = (s: SimState): boolean => s.goalReached || s.deaths > 0

/** Options of one run of the level's scripted player. */
export interface Level53Options {
  /** Take all three Relic Coins on the way. */
  readonly coins?: boolean
  /** The expert's line: 3b part 2 (room 4) is taken the thrown way (452 f against the intended 501 f). Room 6's swing
   * wait absorbs the 49 f of phase, so the whole run's total matches the careful route's; against the normal clear
   * (silver, 6341 f) it is 0.53. */
  readonly fast?: boolean
}

/** From the spawn to the goal: every room's plan in order, the eight rooms of THE PENDULUM. */
function* wholeLevel(sim: SimState, o: Level53Options): Script {
  const coins = o.coins === true
  const fast = o.fast === true
  yield* follow(sim, coins ? room0CoinPlan() : room0Plan(), past(0))
  yield* follow(sim, room1Plan(), past(1))
  yield* follow(sim, coins ? room2CoinPlan() : room2Plan(), past(2))
  yield* follow(sim, room3Plan(), past(3))
  yield* follow(sim, fast ? room4ThrowPlan() : room4Plan(), past(4))
  yield* follow(sim, room5Plan(), past(5))
  yield* follow(sim, room6Plan(), past(6))
  yield* follow(sim, coins ? room7CoinPlan() : room7Plan(), goal)
}

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_5_3_PROFILE: LevelToolkitProfile = {
  id: '5-3',
  rows: LEVEL_5_3_ROWS,
  // The level's first Echo is the one left in step 1's bob path.
  echoAtX: 10 * 16,
  sectionBounds: LEVEL_5_3_SECTION_BOUNDS,
  sectionClaimBounds: LEVEL_5_3_SECTION_CLAIM_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function level53Driver(options: Level53Options): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      script ??= wholeLevel(sim, options)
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

/** A stateful driver for one careful run to the goal: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel53RouteDriver(): AutopilotDriver {
  return level53Driver({})
}

/** A stateful driver for one all-coins run. */
export function createLevel53CoinDriver(): AutopilotDriver {
  return level53Driver({ coins: true })
}

/** A stateful driver for one fast run. */
export function createLevel53FastRouteDriver(): AutopilotDriver {
  return level53Driver({ fast: true })
}

/** The fast route's measured clear, in frames. */
export const LEVEL_5_3_FAST_FRAMES = 3357

/** Play 5-3 to the goal through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel53Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level53Driver({}), { rows: LEVEL_5_3_ROWS, rules: LEVEL_5_3_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-3 with all three Relic Coins in one run. */
export function runLevel53CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level53Driver({ coins: true }), { rows: LEVEL_5_3_ROWS, rules: LEVEL_5_3_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-3 along the expert's line: 3b part 2 is thrown through the window instead of carried and warped. */
export function runLevel53FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level53Driver({ fast: true }), { rows: LEVEL_5_3_ROWS, rules: LEVEL_5_3_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level53RouteInputs(rows: readonly string[] = LEVEL_5_3_ROWS): SimInput[] {
  return driverRouteInputs(level53Driver({}), rows, LEVEL_5_3_PROFILE.rules)
}

