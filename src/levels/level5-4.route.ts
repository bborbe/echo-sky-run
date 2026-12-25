/**
 * Level 5-4's scripted routes. The Eleventh Hour changes the ghost's behaviour at every flag (it stands, moves with the
 * run key, warps, drifts) and its rooms wait on a windmill, a Royal Chaser, a Mirror-Slime, an eel and the crown's
 * pendulum, so the general rightward autopilot cannot play it. Its routes are the room's own scripted player
 * (`test/test-5-4-player.ts`): one plan per room that reads the live sim every frame and gives back the next frame's
 * keys, driven through the real `stepSim`.
 *
 * `runLevel54Route` goes for the goal alone; it is the clear the medals, the preview and the tools read.
 * `runLevel54CoinRoute` takes all three Relic Coins in one run: the wheel's (16,28), the shelf's (71,24) in the slime's
 * empty nest, and the stream's (158,23) under the walk.
 */

import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_5_4_ROWS, LEVEL_5_4_SECTION_BOUNDS, LEVEL_5_4_SECTION_CLAIM_BOUNDS, LEVEL_META } from './level5-4.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import {
  key,
  room0CoinPlan,
  room0Plan,
  room1Plan,
  room2CoinPlan,
  room2Plan,
  room5CoinPlan,
  room5Plan,
  room6Plan,
  stair3bPlan,
  type Move,
} from './test/test-5-4-player.ts'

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
export interface Level54Options {
  /** Take all three Relic Coins on the way. */
  readonly coins?: boolean
}

/** From the spawn to the goal: every room's plan in order, the seven rooms of THE ELEVENTH HOUR. */
function* wholeLevel(sim: SimState, o: Level54Options): Script {
  const coins = o.coins === true
  yield* follow(sim, coins ? room0CoinPlan() : room0Plan(), past(0))
  yield* follow(sim, room1Plan(), past(1))
  yield* follow(sim, coins ? room2CoinPlan() : room2Plan(), past(2))
  // The stair (room 3) and 3b's deck (room 4) are one plan, from the stair's foot to the exit flag.
  yield* follow(sim, stair3bPlan(), past(4))
  yield* follow(sim, coins ? room5CoinPlan() : room5Plan(), past(5))
  yield* follow(sim, room6Plan(), goal)
}

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_5_4_PROFILE: LevelToolkitProfile = {
  id: '5-4',
  rows: LEVEL_5_4_ROWS,
  // The level's first Echo is the one left in the air over the pit off the wheel in step 1.
  echoAtX: 449,
  sectionBounds: LEVEL_5_4_SECTION_BOUNDS,
  sectionClaimBounds: LEVEL_5_4_SECTION_CLAIM_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function level54Driver(options: Level54Options): AutopilotDriver {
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
export function createLevel54RouteDriver(): AutopilotDriver {
  return level54Driver({})
}

/** A stateful driver for one all-coins run. */
export function createLevel54CoinDriver(): AutopilotDriver {
  return level54Driver({ coins: true })
}

/** Play 5-4 to the goal through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel54Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level54Driver({}), { rows: LEVEL_5_4_ROWS, rules: LEVEL_5_4_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-4 with all three Relic Coins in one run. */
export function runLevel54CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level54Driver({ coins: true }), { rows: LEVEL_5_4_ROWS, rules: LEVEL_5_4_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level54RouteInputs(rows: readonly string[] = LEVEL_5_4_ROWS): SimInput[] {
  return driverRouteInputs(level54Driver({}), rows, LEVEL_5_4_PROFILE.rules)
}
