/**
 * Level 3-4's scripted routes. Shattered Cathedral warps back to a ghost to get past its moving wall and
 * its last door, and draws the two bats down with a ghost, so the general rightward autopilot cannot play
 * it: its routes are the room's own scripted player (`test/cathedral-player.ts`), wrapped as drivers.
 *
 * The careful route (`runLevel34Route`, `createLevel34RouteDriver`) leaves a ghost before every step that
 * asks for one, with 0.6 s to react before the Echo key goes down; it is the clear the medals, the preview
 * and the tools read. The fast route (`runLevel34FastRoute`, `createLevel34FastRouteDriver`) is the
 * expert's line: the shortest pause to react the bats' window lets the clear survive (9 frames, not 0:
 * with none he jumps into them), and it warps at the last door as soon as the bat's dive is over instead
 * of waiting until it has flown off. The coin route (`runLevel34CoinRoute`) takes all three Relic Coins in
 * one run: the tower's from a run down the corridor and a jump off its end (the lane's he takes on his own
 * jump), and the hall's from the hole's floor before the warp.
 */
import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_3_4_ROWS, LEVEL_3_4_SECTION_BOUNDS, LEVEL_META } from './level3-4.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import { CathedralPlayer, type CathedralOptions } from './test/cathedral-player.ts'

/** The careful clear's options: the player's own clear, with 0.6 s to react before the Echo key goes down. */
const CAREFUL: CathedralOptions = {}
/** The expert's line: the shortest pause that clears, and the warp at the door as soon as the bat's dive is over. */
const FAST: CathedralOptions = { reactF: 9, early4: true }
/** The fast route's measured clear, in frames. */
export const LEVEL_3_4_FAST_FRAMES = 1500
/** All three Relic Coins in one run. */
const COINS: CathedralOptions = { coins: true }

/** A fresh driver for one run of the room's player with `options`. */
function cathedralDriver(options: CathedralOptions): AutopilotDriver {
  let player = new CathedralPlayer(options)
  let echoes = 0
  return {
    input(sim): SimInput {
      const input = player.input(sim)
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      player = new CathedralPlayer(options)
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
export const LEVEL_3_4_PROFILE: LevelToolkitProfile = {
  id: '3-4',
  rows: LEVEL_3_4_ROWS,
  // No bottomless pit: the level's beats are the wall, the two bats and the last door.
  echoAtX: null,
  sectionBounds: LEVEL_3_4_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel34RouteDriver(): AutopilotDriver {
  return cathedralDriver(CAREFUL)
}

/** A stateful driver for one fast run. */
export function createLevel34FastRouteDriver(): AutopilotDriver {
  return cathedralDriver(FAST)
}

/** Play 3-4 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel34Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(cathedralDriver(CAREFUL), { rows: LEVEL_3_4_ROWS, rules: LEVEL_3_4_PROFILE.rules, ...options })
}

/** Play 3-4's coin route on the populated level. */
export function runLevel34CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(cathedralDriver(COINS), { rows: LEVEL_3_4_ROWS, rules: LEVEL_3_4_PROFILE.rules, ...options })
}

/** Play 3-4 along the expert's line. */
export function runLevel34FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(cathedralDriver(FAST), { rows: LEVEL_3_4_ROWS, rules: LEVEL_3_4_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level34RouteInputs(rows: readonly string[] = LEVEL_3_4_ROWS): SimInput[] {
  return driverRouteInputs(cathedralDriver(CAREFUL), rows, LEVEL_3_4_PROFILE.rules)
}
