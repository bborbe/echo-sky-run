/**
 * Level 2-1's scripted routes. Running the Pier only runs right, but the general autopilot does not know that
 * an Echo moves: it jumps off one as soon as it stands on it. So the level has its own waypoint plans, driven
 * by `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_2_1_ROUTE` is the careful one: slow Echoes at the two teaching crossings and over the beetle yard, and
 * the run key only for the moment. It is the clear the medals, the preview and the tools read.
 * `LEVEL_2_1_FAST_ROUTE` is the expert's line: the run key held from the first step, and off the warehouse stack
 * over the whole beetle yard. The other three each prove one thing: that small Pip gets there, that all three
 * coins can be had in one run, and that a missed moment costs the way back and no life.
 *
 * Only the coin route looks at an enemy, the Gust-Wing. Re-derive the waypoints after a change to the physics,
 * an enemy or the layout.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { DRY_DOCK, FIRST_WATER, LEVEL_2_1_ROWS, LEVEL_2_1_SECTION_BOUNDS, LEVEL_META, MOMENT, type Crossing } from './level2-1.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'

/** How long a jump is held when it may come down on the Echo again: to its top, and no longer. */
const HOP_F = 30
const past = (col: number) => (sim: SimState): boolean => sim.player.x >= col * TILE
const riding = (sim: SimState): boolean => sim.player.onPlatform
const ashore = (sim: SimState): boolean => sim.player.grounded && !sim.player.onPlatform

/** Jump off the bank's edge, leave an Echo at the top, and stand on it. */
const launch = (from: Crossing, sprint = false): RouteWaypoint => ({
  dir: 'right', x: (from.edgeCol + 1) * TILE - 12, jump: true, echo: true, sprint, end: 'standing',
})
/** Stand still on it until `col`, then jump on. */
const hop = (col: number, sprint = false): RouteWaypoint => ({
  dir: 'right', x: 0, ready: past(col), jump: true, holdF: HOP_F, sprint, end: 'grounded',
})

/** Two slow rides, over the dry dock and the first water, with the crates between them; up to the warehouse stack. */
const TO_THE_STACK: readonly RouteWaypoint[] = [
  launch(DRY_DOCK),
  hop(49),
  // Off the quay onto the great crate, and from it over the pen.
  { dir: 'right', x: 59 * TILE, jump: true, landX: 62.6 * TILE, end: 'grounded' },
  { dir: 'right', x: 64.6 * TILE, jump: true, end: 'grounded' },
  launch(FIRST_WATER),
  hop(96),
  { dir: 'right', x: 108 * TILE, jump: true, end: 'grounded' },
  { dir: 'right', x: 112 * TILE, jump: true, end: 'grounded' },
]
/** An Echo over the beetle yard, slow. */
const YARD_LAUNCH: RouteWaypoint = { dir: 'right', x: 140.2 * TILE, jump: true, echo: true, end: 'standing' }
/** Off it and down at the last flag. */
const TO_THE_FLAG: RouteWaypoint = { dir: 'right', x: 0, ready: past(156), jump: true, holdF: 12, landX: 160.2 * TILE, end: 'grounded' }
/** The run-up, the moment, and the deck. */
const ABOARD: readonly RouteWaypoint[] = [launch(MOMENT, true), hop(201, true), { dir: 'right', x: 220 * TILE, end: 'goal' }]

export const LEVEL_2_1_ROUTE: readonly RouteWaypoint[] = [...TO_THE_STACK, YARD_LAUNCH, TO_THE_FLAG, ...ABOARD]

/** The careful route past the last flag instead of through it: that flag would make him Super before the moment. */
export const LEVEL_2_1_SMALL_ROUTE: readonly RouteWaypoint[] = [...TO_THE_STACK, YARD_LAUNCH, hop(157.4), ...ABOARD]

/** The moment missed on purpose: a slow Echo, down into the shallows, back up the planks, and then the ride. */
export const LEVEL_2_1_MISS_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  YARD_LAUNCH,
  TO_THE_FLAG,
  launch(MOMENT),
  { dir: 'left', x: 181.5 * TILE, ready: ashore, jump: true, landX: 178 * TILE, end: 'grounded' },
  { dir: 'left', x: 178 * TILE, jump: true, landX: 175 * TILE, end: 'grounded' },
  { dir: 'left', x: 161.5 * TILE, stop: true, end: 'stop' },
  ...ABOARD,
]

/** The Gust-Wing flies away from the coin, so the jump at it is clear. */
const wingAway = (sim: SimState): boolean => {
  const wing = sim.enemies.enemies.find((e) => e.kind === 'gust-wing')
  return wing === undefined || ((wing.vx ?? 0) > 0 && wing.x >= 121 * TILE && wing.x <= 122.4 * TILE)
}

/** All three Relic Coins in one run. */
export const LEVEL_2_1_COIN_ROUTE: readonly RouteWaypoint[] = [
  // Down into the dry dock for the first, and back up the planks.
  { dir: 'right', x: 47 * TILE, stop: true, end: 'stop' },
  { dir: 'left', x: 41.5 * TILE, jump: true, landX: 39.2 * TILE, end: 'grounded' },
  { dir: 'left', x: 39 * TILE, jump: true, landX: 36.5 * TILE, end: 'grounded' },
  { dir: 'left', x: 22 * TILE, stop: true, end: 'stop' },
  ...TO_THE_STACK,
  // Beside the Gust-Wing.
  { dir: 'right', x: 119.1 * TILE, stop: true, end: 'stop' },
  { dir: 'none', ready: wingAway, jump: true, end: 'grounded' },
  // Over the yard: from a crate onto an Echo, off it through the coin, and down on the next crate.
  { dir: 'right', x: 139.2 * TILE, jump: true, landX: 142 * TILE + 2, end: 'grounded' },
  { dir: 'right', x: 142.3 * TILE, jump: true, echo: true, end: 'standing' },
  { dir: 'right', x: 0, ready: riding, jump: true, landX: 149.1 * TILE, end: 'grounded' },
  { dir: 'right', x: 149.3 * TILE, jump: true, echo: true, end: 'standing' },
  TO_THE_FLAG,
  ...ABOARD,
]

const sprinting = (route: readonly RouteWaypoint[]): readonly RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

export const LEVEL_2_1_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  // Onto the Echo and straight off it, and from the quay over crate and pen.
  launch(DRY_DOCK),
  hop(45),
  { dir: 'right', x: 60 * TILE - 2, jump: true, holdF: 20, end: 'grounded' },
  // The second Echo flies on over the bank, up to the warehouse stack.
  launch(FIRST_WATER),
  hop(104),
  // Off the stack, over the whole beetle yard. Left at the top of the jump, the Echo would fly over the picture.
  { dir: 'right', x: 126.6 * TILE, jump: true, echo: true, echoFrom: 3 * TILE, end: 'standing' },
  hop(144),
  launch(MOMENT),
  hop(200),
  { dir: 'right', x: 220 * TILE, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_2_1_FAST_FRAMES = 1159

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_2_1_PROFILE: LevelToolkitProfile = {
  id: '2-1',
  rows: LEVEL_2_1_ROWS,
  // Where the Echo goes at the level's one pit. The other two rides have ground below them.
  echoAtX: (FIRST_WATER.edgeCol + 3) * TILE,
  sectionBounds: LEVEL_2_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel21RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_2_1_ROUTE)
}

/** Play 2-1 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel21Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_1_ROUTE, { rows: LEVEL_2_1_ROWS, rules: LEVEL_2_1_PROFILE.rules, ...options })
}

/** Play 2-1 along the expert's line. */
export function runLevel21FastRoute(): AutopilotRun {
  return runScriptedRoute(LEVEL_2_1_FAST_ROUTE, { rows: LEVEL_2_1_ROWS, rules: LEVEL_2_1_PROFILE.rules })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level21RouteInputs(rows: readonly string[] = LEVEL_2_1_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_1_ROUTE, rows, LEVEL_2_1_PROFILE.rules)
}
