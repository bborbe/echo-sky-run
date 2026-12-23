/**
 * Level 3-2's scripted routes. Closing Time opens doors from switches and warps back to the ghost beside
 * them, so the general rightward autopilot cannot play it: its routes are the room's own scripted player
 * (`test/closing-time-player.ts`), wrapped as drivers.
 *
 * `LEVEL_3_2_ROUTE` is the careful one: a warp back at every door and the wall, with 0.6 s to react before
 * the Echo key goes down. It is the clear the medals, the preview and the tools read.
 * `LEVEL_3_2_COIN_ROUTE` takes all three Relic Coins in one run: down the hole and up the stairs for the
 * pocket's coin on the way to door 2, the coin in the wall's path, and the one on the shelf past the wall.
 * `LEVEL_3_2_FAST_ROUTE` is the same careful clear with no pause to react.
 */
import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_3_2_ROWS, LEVEL_3_2_SECTION_BOUNDS, LEVEL_META } from './level3-2.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import { ClosingTimePlayer, type ClosingTimeOptions } from './test/closing-time-player.ts'

/** The careful clear's options: the player's own clear, with 0.6 s to react before the Echo key goes down. */
const CAREFUL: ClosingTimeOptions = {}
/** The expert's line: the same clear with no pause to react. */
const FAST: ClosingTimeOptions = { reactF: 0 }
/** The fast route's measured clear, in frames. */
export const LEVEL_3_2_FAST_FRAMES = 2068
/** All three Relic Coins in one run. */
const COINS: ClosingTimeOptions = { coins: true }

/** A fresh driver for one run of the room's player with `options`. */
function closingTimeDriver(options: ClosingTimeOptions): AutopilotDriver {
  let player = new ClosingTimePlayer(options)
  let echoes = 0
  return {
    input(sim): SimInput {
      const input = player.input(sim)
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      player = new ClosingTimePlayer(options)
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
export const LEVEL_3_2_PROFILE: LevelToolkitProfile = {
  id: '3-2',
  rows: LEVEL_3_2_ROWS,
  // No pit is wider than a jump: the level's beats are the warp doors, the bat and the moving wall.
  echoAtX: null,
  sectionBounds: LEVEL_3_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel32RouteDriver(): AutopilotDriver {
  return closingTimeDriver(CAREFUL)
}

/** Play 3-2 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel32Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(closingTimeDriver(CAREFUL), { rows: LEVEL_3_2_ROWS, rules: LEVEL_3_2_PROFILE.rules, ...options })
}

/** Play 3-2's coin route on the populated level. */
export function runLevel32CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(closingTimeDriver(COINS), { rows: LEVEL_3_2_ROWS, rules: LEVEL_3_2_PROFILE.rules, ...options })
}

/** Play 3-2 along the expert's line. */
export function runLevel32FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(closingTimeDriver(FAST), { rows: LEVEL_3_2_ROWS, rules: LEVEL_3_2_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level32RouteInputs(rows: readonly string[] = LEVEL_3_2_ROWS): SimInput[] {
  return driverRouteInputs(closingTimeDriver(CAREFUL), rows, LEVEL_3_2_PROFILE.rules)
}

/** The fast route's per-frame input stream, for the tests and the browser check. */
export function level32FastRouteInputs(rows: readonly string[] = LEVEL_3_2_ROWS): SimInput[] {
  return driverRouteInputs(closingTimeDriver(FAST), rows, LEVEL_3_2_PROFILE.rules)
}
