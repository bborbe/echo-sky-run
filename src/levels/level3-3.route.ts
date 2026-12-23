/**
 * Level 3-3's scripted routes. Reflections leaves a ghost for the Mirror-Slimes to leap to and warps back
 * to it, so the general rightward autopilot cannot play it: its routes are the room's own scripted player
 * (`test/reflections-player.ts`), wrapped as drivers.
 *
 * The careful route (`runLevel33Route`, `createLevel33RouteDriver`) leaves a ghost before every step that
 * asks for one, with 0.6 s to react before the Echo key goes down; it is the clear the medals, the preview
 * and the tools read. The fast route (`runLevel33FastRoute`, `createLevel33FastRouteDriver`) is the same
 * careful clear with no pause to react. The coin route (`runLevel33CoinRoute`) takes all three Relic Coins
 * in one run: a ghost-jump over the bridge's left end, one in step 4's shaft, and a plain jump on step 5's
 * upper gallery.
 */
import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_3_3_ROWS, LEVEL_3_3_SECTION_BOUNDS, LEVEL_META } from './level3-3.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import { ReflectionsPlayer, type ReflectionsOptions } from './test/reflections-player.ts'

/** The careful clear's options: the player's own clear, with 0.6 s to react before the Echo key goes down. */
const CAREFUL: ReflectionsOptions = {}
/** The expert's line: the same clear with no pause to react. */
const FAST: ReflectionsOptions = { reactF: 0 }
/** The fast route's measured clear, in frames. */
export const LEVEL_3_3_FAST_FRAMES = 2197
/** All three Relic Coins in one run. */
const COINS: ReflectionsOptions = { coins: true }

/** A fresh driver for one run of the room's player with `options`. */
function reflectionsDriver(options: ReflectionsOptions): AutopilotDriver {
  let player = new ReflectionsPlayer(options)
  let echoes = 0
  return {
    input(sim): SimInput {
      const input = player.input(sim)
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      player = new ReflectionsPlayer(options)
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
export const LEVEL_3_3_PROFILE: LevelToolkitProfile = {
  id: '3-3',
  rows: LEVEL_3_3_ROWS,
  // No bottomless pit: the level's beats are the slimes' leaps and the plates' gates.
  echoAtX: null,
  sectionBounds: LEVEL_3_3_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one careful run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel33RouteDriver(): AutopilotDriver {
  return reflectionsDriver(CAREFUL)
}

/** A stateful driver for one fast run. */
export function createLevel33FastRouteDriver(): AutopilotDriver {
  return reflectionsDriver(FAST)
}

/** Play 3-3 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel33Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(reflectionsDriver(CAREFUL), { rows: LEVEL_3_3_ROWS, rules: LEVEL_3_3_PROFILE.rules, ...options })
}

/** Play 3-3's coin route on the populated level. */
export function runLevel33CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(reflectionsDriver(COINS), { rows: LEVEL_3_3_ROWS, rules: LEVEL_3_3_PROFILE.rules, ...options })
}

/** Play 3-3 along the expert's line. */
export function runLevel33FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(reflectionsDriver(FAST), { rows: LEVEL_3_3_ROWS, rules: LEVEL_3_3_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level33RouteInputs(rows: readonly string[] = LEVEL_3_3_ROWS): SimInput[] {
  return driverRouteInputs(reflectionsDriver(CAREFUL), rows, LEVEL_3_3_PROFILE.rules)
}
