/**
 * Level 3-1's scripted routes. Leave a Light turns round in every well (down for the treasure, then back
 * to the ghost), so the general rightward autopilot cannot play it: its routes are the room's own
 * scripted player (`test/leave-a-light-player.ts`), wrapped as drivers.
 *
 * `LEVEL_3_1_ROUTE` is the careful one: a warp back from every well, with 0.6 s to react to the treasure
 * before the Echo key goes down. It is the clear the medals, the preview and the tools read.
 * `LEVEL_3_1_COIN_ROUTE` takes all three Relic Coins in one run: the two at the bottom of the first and
 * last wells, and the one on the slab ledge above the beetle stretch (a jump with an Echo in it and a
 * second jump off that Echo). `LEVEL_3_1_FAST_ROUTE` is the same careful clear with no pause to react.
 */
import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_3_1_ROWS, LEVEL_3_1_SECTION_BOUNDS, LEVEL_META } from './level3-1.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import { LeaveALightPlayer, type LeaveALightOptions } from './test/leave-a-light-player.ts'

/** The careful clear's options: a warp in every well, and 0.6 s to react before the Echo key goes down. */
const CAREFUL: LeaveALightOptions = { warp: true, reactF: 36 }
/** The expert's line: the same clear with no pause to react. */
const FAST: LeaveALightOptions = { warp: true, reactF: 0 }
/** The fast route's measured clear, in frames. */
export const LEVEL_3_1_FAST_FRAMES = 1775
/** All three Relic Coins in one run. */
const COINS: LeaveALightOptions = { warp: true, reactF: 36, coins: true }

/** A fresh driver for one run of the room's player with `options`. */
function leaveALightDriver(options: LeaveALightOptions): AutopilotDriver {
  let player = new LeaveALightPlayer(options)
  let echoes = 0
  return {
    input(sim): SimInput {
      const input = player.input(sim)
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      player = new LeaveALightPlayer(options)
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

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_3_1_PROFILE: LevelToolkitProfile = {
  id: '3-1',
  rows: LEVEL_3_1_ROWS,
  // The first step up is the level's Echo beat: the ghost left in the air at the foot of the block.
  echoAtX: 155,
  sectionBounds: LEVEL_3_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel31RouteDriver(): AutopilotDriver {
  return leaveALightDriver(CAREFUL)
}

/** Play 3-1 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel31Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(leaveALightDriver(CAREFUL), { rows: LEVEL_3_1_ROWS, rules: LEVEL_3_1_PROFILE.rules, ...options })
}

/** Play 3-1's coin route on the populated level. */
export function runLevel31CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(leaveALightDriver(COINS), { rows: LEVEL_3_1_ROWS, rules: LEVEL_3_1_PROFILE.rules, ...options })
}

/** Play 3-1 along the expert's line. */
export function runLevel31FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(leaveALightDriver(FAST), { rows: LEVEL_3_1_ROWS, rules: LEVEL_3_1_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level31RouteInputs(rows: readonly string[] = LEVEL_3_1_ROWS): SimInput[] {
  return driverRouteInputs(leaveALightDriver(CAREFUL), rows, LEVEL_3_1_PROFILE.rules)
}

/** The fast route's per-frame input stream, for the tests and the browser check. */
export function level31FastRouteInputs(rows: readonly string[] = LEVEL_3_1_ROWS): SimInput[] {
  return driverRouteInputs(leaveALightDriver(FAST), rows, LEVEL_3_1_PROFILE.rules)
}
