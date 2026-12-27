/**
 * Level 2-1's scripted routes. Running the Pier only runs right, but the general autopilot does not know that
 * an Echo moves: it jumps off one as soon as it stands on it. So the level has its own waypoint plans, driven
 * by `scripted-route.ts` wherever it needs an automatic clear.
 *
 * `LEVEL_2_1_ROUTE` is the careful one: slow Echoes at the two teaching crossings and over the beetle yard, and
 * the run key only for the moment. It is the clear the medals, the preview and the tools read.
 * `LEVEL_2_1_FAST_ROUTE` is the expert's line: the run key held from the first step, but for the run-up to the
 * switch, and over the beetle yard on a fast Echo. The others each prove one thing: that small Pip gets there, that the yard can be
 * played on foot, that all three coins can be had in one run, and that a missed moment costs the way back and no
 * life.
 *
 * Only the coin route and the one on foot look at an enemy, the Gust-Wing and the beetles. Re-derive the waypoints after a change to the physics,
 * an enemy or the layout.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { DRY_DOCK, FIRST_WATER, DOCK_ROW, FLAG, LEVEL_2_1_ROWS, LEVEL_2_1_SECTION_BOUNDS, LEVEL_META, MOMENT, ROLL, YARD, type Crossing } from './level2-1.level.ts'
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
const launch = (from: Crossing, sprint?: boolean): RouteWaypoint => ({
  dir: 'right', x: (from.edgeCol + 1) * TILE - 12, jump: true, echo: true, sprint, end: 'standing',
})
/** Stand still on it until `col`, then jump on. */
const hop = (col: number, sprint?: boolean): RouteWaypoint => ({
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
/** Up the stairs behind the stack and off the casting plank: a slow Echo towards the switch, down into the way in, and through the gate. */
const PAST_THE_GATE: readonly RouteWaypoint[] = [
  { dir: 'right', x: (ROLL.fromCol + 0.4) * TILE, jump: true, landX: (ROLL.fromCol + 3) * TILE, end: 'grounded' },
  { dir: 'right', x: (ROLL.fromCol + 3.2) * TILE, jump: true, landX: (ROLL.plank.fromCol + 0.2) * TILE, end: 'grounded' },
  { dir: 'right', x: (ROLL.plank.fromCol + 0.8) * TILE, jump: true, echo: true, end: 'standing' },
  { dir: 'right', x: (ROLL.mouthCol + 0.5) * TILE, stop: true, end: 'when', when: (sim) => ashore(sim) && sim.player.y + sim.player.h === DOCK_ROW * TILE },
  { dir: 'right', x: LEVEL_2_1_ROWS[0].length * TILE, end: 'when', when: (sim) => ashore(sim) && past(ROLL.wallCol + 0.2)(sim) },
]
/** An Echo over the beetle yard, slow. */
const YARD_LAUNCH: RouteWaypoint = { dir: 'right', x: 167.6 * TILE, jump: true, echo: true, end: 'standing' }
/** Off it and down at the last flag. */
const TO_THE_FLAG: RouteWaypoint = { dir: 'right', x: 0, ready: past(185), jump: true, holdF: 12, landX: (FLAG.moment + 0.2) * TILE, end: 'grounded' }
/** The run-up, the moment, and the deck. */
const ABOARD: readonly RouteWaypoint[] = [launch(MOMENT, true), hop(230, true), { dir: 'right', x: 249 * TILE, end: 'goal' }]

export const LEVEL_2_1_ROUTE: readonly RouteWaypoint[] = [...TO_THE_STACK, ...PAST_THE_GATE, YARD_LAUNCH, TO_THE_FLAG, ...ABOARD]

/** The careful route over the yard's flag instead of through it: that flag would make him Super. */
export const LEVEL_2_1_SMALL_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...PAST_THE_GATE,
  { dir: 'right', x: 158.2 * TILE, jump: true, holdF: 6, end: 'grounded' },
  YARD_LAUNCH,
  TO_THE_FLAG,
  ...ABOARD,
]

/** Whether the beetle that walks between two columns is at least three tiles from `landCol` and walks away from it. */
const beetleFar = (fromCol: number, toCol: number, landCol: number) => (sim: SimState): boolean => {
  const beetle = sim.enemies.enemies.find((e) => e.kind === 'spike-beetle' && e.y < DOCK_ROW * TILE && e.x >= fromCol * TILE && e.x < (toCol + 1) * TILE)
  if (beetle === undefined) return true
  const away = beetle.x + beetle.w / 2 - landCol * TILE
  return Math.abs(away) >= 3 * TILE && away * (beetle.vx ?? 0) > 0
}

/**
 * The beetle yard on foot, the way it is meant: onto the first crate, a look, over the lone beetle to the next
 * crate, a look, and down beside the Gear-Goomba when the beetle is at the far end. No Echo in the yard.
 */
export const LEVEL_2_1_YARD_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...PAST_THE_GATE,
  { dir: 'right', x: 166.4 * TILE, jump: true, landX: 169.2 * TILE, end: 'grounded' },
  { dir: 'right', x: 170.4 * TILE, ready: beetleFar(YARD.alone.fromCol, YARD.alone.toCol, 177), jump: true, end: 'grounded' },
  { dir: 'right', x: 175 * TILE, jump: true, landX: 178.4 * TILE, end: 'grounded' },
  { dir: 'right', x: 179.4 * TILE, ready: beetleFar(YARD.pair.fromCol, YARD.pair.toCol, 185), jump: true, end: 'grounded' },
  { dir: 'right', x: 184 * TILE, jump: true, end: 'grounded' },
  ...ABOARD,
]

/** The same on the map without enemies and items: the clear that places only the three Echoes the level asks for. */
export function level21OnFootInputs(rows: readonly string[]): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_1_YARD_ROUTE, rows, LEVEL_2_1_PROFILE.rules)
}

/** The moment missed on purpose: a slow Echo, down into the shallows, back up the planks, and then the ride. */
export const LEVEL_2_1_MISS_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_STACK,
  ...PAST_THE_GATE,
  YARD_LAUNCH,
  TO_THE_FLAG,
  launch(MOMENT),
  { dir: 'left', x: 210.5 * TILE, ready: ashore, jump: true, landX: 207 * TILE, end: 'grounded' },
  { dir: 'left', x: 207 * TILE, jump: true, landX: 204 * TILE, end: 'grounded' },
  { dir: 'left', x: 190.5 * TILE, stop: true, end: 'stop' },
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
  ...PAST_THE_GATE,
  // Over the yard: from a crate onto an Echo, off it through the coin, and down on the next crate.
  { dir: 'right', x: 168.2 * TILE, jump: true, landX: 171 * TILE + 2, end: 'grounded' },
  { dir: 'right', x: 171.3 * TILE, jump: true, echo: true, end: 'standing' },
  { dir: 'right', x: 0, ready: riding, jump: true, landX: 178.1 * TILE, end: 'grounded' },
  { dir: 'right', x: 178.3 * TILE, jump: true, echo: true, end: 'standing' },
  TO_THE_FLAG,
  ...ABOARD,
]

/**
 * The expert's way through the gate: up to the casting plank in one jump, off it at a run and not a sprint, and the run key
 * down again for the press alone. That Echo goes at his own 2.25 px a frame, between the slow one and the fast one: the
 * gate opens as he gets there, and not much later it is shut.
 */
const FAST_PAST_THE_GATE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 128.5 * TILE, jump: true, landX: (ROLL.fromCol + 3) * TILE, end: 'grounded' },
  { dir: 'right', x: (ROLL.fromCol + 1.8) * TILE, jump: true, landX: (ROLL.plank.fromCol - 0.2) * TILE, end: 'grounded' },
  { dir: 'right', x: ROLL.plank.fromCol * TILE, jump: true, sprint: false, end: 'when', when: (sim) => sim.player.vy >= -0.5 },
  { dir: 'none', echoHold: true, end: 'when', when: (sim) => sim.field.airCharges === 0 },
  // Back over the slab's edge: he turns round while he still slides left, and falls past it.
  { dir: 'left', x: ROLL.plank.fromCol * TILE, end: 'when', when: (sim) => sim.player.vx < 0 && sim.player.x <= (ROLL.slab.fromCol + 1.1) * TILE },
  { dir: 'right', x: LEVEL_2_1_ROWS[0].length * TILE, end: 'when', when: (sim) => ashore(sim) && past(ROLL.wallCol + 0.2)(sim) },
]

/** The run key held through every move that does not say otherwise. */
const sprinting = (route: readonly RouteWaypoint[]): readonly RouteWaypoint[] => route.map((move) => ({ ...move, sprint: move.sprint ?? true }))

export const LEVEL_2_1_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  // Onto the Echo and straight off it, and from the quay over crate and pen.
  launch(DRY_DOCK),
  hop(45),
  { dir: 'right', x: 60 * TILE - 2, jump: true, holdF: 20, end: 'grounded' },
  // The second Echo flies on over the bank, up to the warehouse stack.
  launch(FIRST_WATER),
  hop(104),
  ...FAST_PAST_THE_GATE,
  // Over the flag's ground at a sprint, and over the whole beetle yard on a fast Echo.
  { dir: 'right', x: 165 * TILE, jump: true, echo: true, end: 'standing' },
  hop(182),
  launch(MOMENT),
  hop(229),
  { dir: 'right', x: 249 * TILE, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_2_1_FAST_FRAMES = 1495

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
