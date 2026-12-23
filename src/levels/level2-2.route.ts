/**
 * Level 2-2's scripted routes. Heavy Lifting rides moving Echoes and called lifts, so the general
 * rightward autopilot cannot play it: the level has its own waypoint plans, driven by `scripted-route.ts`
 * wherever it needs an automatic clear.
 *
 * `LEVEL_2_2_ROUTE` is the careful one: slow Echoes everywhere, the run key only for the jumps that need
 * it, and a stop to look before the pen and the moment. It is the clear the medals, the preview and the
 * tools read. `LEVEL_2_2_FAST_ROUTE` is the expert's line: the run key held from the first step, and no
 * wait for the pen crab. `LEVEL_2_2_COIN_ROUTE` takes all three Relic Coins in one run: it rides the
 * crab's container under the first, and hops off the Echo for the second and the third.
 * `LEVEL_2_2_MISS_ROUTE` misses the moment on purpose with a fast Echo, drops to the dock, walks back to
 * the lift and lands the next try. Every wait looks at the thing it waits for (`ready`), never at a frame
 * count, so a late jump costs time and not the run.
 *
 * Re-derive the waypoints after a change to the physics, an enemy, the cargo or the layout.
 */

import type { SimInput, SimState } from '../game/sim.ts'
import type { HungCargo } from '../game/cargo.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { CARGO, CARGO_INDEX, DOCK_ROW, LEVEL_2_2_ROWS, LEVEL_2_2_SECTION_BOUNDS, LEVEL_META } from './level2-2.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'

/** A piece of moving cargo on a path. */
const piece = (index: number): HungCargo => CARGO[index] as HungCargo
/** Where a piece stands at the far end of its path, in px. */
const farY = (index: number): number => (piece(index).row + piece(index).path.tiles) * TILE
/** Where a piece stands at the start of its path, in px. */
const homeX = (index: number): number => piece(index).col * TILE

/** The lift or stack `index` stands at the far end of its path. */
const liftAt = (index: number) => (sim: SimState): boolean => sim.cargo.cargo[index].y === farY(index)
/** The shuttle rests at its home end. */
const shuttleHome = (sim: SimState): boolean => sim.cargo.cargo[CARGO_INDEX.shuttle].x === homeX(CARGO_INDEX.shuttle)
/** The shuttle rests at its far end, over the water's far side. */
const shuttleFar = (sim: SimState): boolean => sim.cargo.cargo[CARGO_INDEX.shuttle].x === homeX(CARGO_INDEX.shuttle) + 6 * TILE
/** The walk-under stack stands at the top of its shaft. */
const stackUp = (sim: SimState): boolean => sim.cargo.cargo[CARGO_INDEX.walkUnder].y === farY(CARGO_INDEX.walkUnder)
/** The crab's container has just arrived at its home end (its previous frame was still on the way back). */
const containerArrived = (sim: SimState): boolean =>
  sim.cargo.cargo[CARGO_INDEX.crab].x === homeX(CARGO_INDEX.crab) && sim.cargo.cargo[CARGO_INDEX.crab].prevX > homeX(CARGO_INDEX.crab)
/** He is past `col`. */
const past = (col: number) => (sim: SimState): boolean => sim.player.x >= col * TILE
/** The pen's crab is on the right half of its pen and walking away from the left wall. */
const crabAway = (sim: SimState): boolean => {
  const crab = sim.enemies.enemies.find((e) => e.kind === 'crate-crab' && e.x >= 75 * TILE && e.x < 84 * TILE)
  return crab === undefined || (crab.x > 79 * TILE && (crab.vx ?? 0) > 0)
}
/** He stands on the dock. */
const onDock = (sim: SimState): boolean => sim.player.grounded && !sim.player.onPlatform && sim.player.y + sim.player.h === DOCK_ROW * TILE
/** The lift of the moment is back in its hatch. */
const liftHome = (sim: SimState): boolean =>
  sim.cargo.cargo[CARGO_INDEX.lift].y === DOCK_ROW * TILE && sim.cargo.cargo[CARGO_INDEX.lift].callState === 0

/** The start of every route: up the first lift, across the goods and down to the dock, to the water's edge. */
const TO_THE_WATER: readonly RouteWaypoint[] = [
  { dir: 'right', x: 14.5 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 19 * TILE, stop: true, ready: liftAt(CARGO_INDEX.firstLift), end: 'stop' },
  { dir: 'right', x: 28.5 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 50.8 * TILE, stop: true, end: 'stop' },
]

/** The shuttle: hop on while it waits at its home end, ride it, jump off at its far end onto the dock. */
const ACROSS_THE_WATER: readonly RouteWaypoint[] = [
  { dir: 'right', x: 51.2 * TILE, jump: true, holdF: 10, ready: shuttleHome, end: 'cargo' },
  { dir: 'right', x: 0, jump: true, holdF: 40, sprint: true, ready: shuttleFar, end: 'grounded' },
]

/** The crab's pen: stop before it, wait for the crab to be far and walking away, jump in. */
const PEN_IN: readonly RouteWaypoint[] = [
  { dir: 'right', x: 74.2 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 74.25 * TILE, jump: true, holdF: 10, sprint: true, ready: crabAway, end: 'grounded' },
]
/** Out over the crab, past the pen's far wall. */
const PEN_OUT: readonly RouteWaypoint[] = [{ dir: 'right', x: 78.8 * TILE, jump: true, sprint: true, end: 'grounded' }]

/** The switch and the gate: an Echo left on the switch, a hop onto the crates, and a jump past the turtle. */
const THROUGH_THE_GATE: readonly RouteWaypoint[] = [
  { dir: 'left', x: 90.6 * TILE, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: 34 * TILE + 2, end: 'standing' },
  { dir: 'right', x: 91.9 * TILE, jump: true, holdF: 6, sprint: true, end: 'grounded' },
  { dir: 'right', x: 94.2 * TILE, jump: true, sprint: true, end: 'grounded' },
  { dir: 'right', x: 107 * TILE, stop: true, end: 'stop' },
]

/** Under the walk-under stack while it stands up, onto the practice lift and up. */
const TO_THE_PRACTICE_LIFT: readonly RouteWaypoint[] = [
  { dir: 'right', x: 118.5 * TILE, stop: true, ready: stackUp, end: 'stop' },
]

/** Off the raised practice lift: the Echo is left at the top of the jump, slow. */
const PRACTICE_LAUNCH: RouteWaypoint = {
  dir: 'right', x: 121 * TILE - 12, jump: true, echo: true, ready: liftAt(CARGO_INDEX.practiceLift), end: 'standing',
}
/** The practice ride, slow: the Echo glides to the goods and he hops off it onto them. */
const PRACTICE_RIDE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 0, ready: past(127.5), jump: true, holdF: 30, end: 'grounded' },
]

/** Off the goods past the midpoint flag in the air, onto the lift of the moment and up. */
const TO_THE_MOMENT: readonly RouteWaypoint[] = [
  { dir: 'right', x: 139 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 152.8 * TILE, stop: true, end: 'stop' },
]

/** The moment's jump: from the raised lift, standing still, the run key let go, the Echo left slow on the way down. */
const MOMENT_LAUNCH: RouteWaypoint = {
  dir: 'right', x: 0, jump: true, echo: true, echoFrom: 469, ready: liftAt(CARGO_INDEX.lift), end: 'standing',
}
/** Off the gliding Echo, onto the far dock. */
const MOMENT_HOP: RouteWaypoint = { dir: 'right', x: 0, ready: past(162.5), jump: true, holdF: 30, end: 'grounded' }

/** Down from the far dock to the goal. */
const TO_THE_GOAL: readonly RouteWaypoint[] = [{ dir: 'right', x: 190 * TILE, end: 'goal' }]

/** The careful route: slow Echoes everywhere, and the run key only where a jump needs it. */
export const LEVEL_2_2_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_WATER,
  ...ACROSS_THE_WATER,
  ...PEN_IN,
  ...PEN_OUT,
  ...THROUGH_THE_GATE,
  ...TO_THE_PRACTICE_LIFT,
  PRACTICE_LAUNCH,
  ...PRACTICE_RIDE,
  ...TO_THE_MOMENT,
  MOMENT_LAUNCH,
  MOMENT_HOP,
  ...TO_THE_GOAL,
]

/** All three Relic Coins in one run: the crab's container for the first, two hops for the second and the third. */
export const LEVEL_2_2_COIN_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 14.5 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 19 * TILE, stop: true, ready: liftAt(CARGO_INDEX.firstLift), end: 'stop' },
  // Across the goods to its edge, and onto the crab's container as it arrives home: he comes down on the crab.
  { dir: 'right', x: 26.5 * TILE, stop: true, end: 'stop' },
  { dir: 'right', x: 26.5 * TILE, jump: true, holdF: 30, ready: containerArrived, end: 'cargo' },
  // Under the first coin, a jump straight up for it, and down on the container again.
  { dir: 'none', jump: true, holdF: 30, ready: (sim) => sim.player.x >= 41.5 * TILE, end: 'platform' },
  { dir: 'right', x: 50.8 * TILE, stop: true, end: 'stop' },
  ...ACROSS_THE_WATER,
  ...PEN_IN,
  ...PEN_OUT,
  ...THROUGH_THE_GATE,
  ...TO_THE_PRACTICE_LIFT,
  PRACTICE_LAUNCH,
  // The second coin above the ride: a full jump that bumps the roof, comes down on the Echo still holding
  // the jump key and springs off it onto the goods.
  { dir: 'right', x: 0, ready: past(125.1), jump: true, end: 'grounded' },
  ...TO_THE_MOMENT,
  MOMENT_LAUNCH,
  // The third coin above the glide: a jump off the Echo for it, and down on the Echo again.
  { dir: 'right', x: 0, ready: past(156.9), jump: true, holdF: 30, end: 'platform' },
  MOMENT_HOP,
  ...TO_THE_GOAL,
]

/** The moment missed on purpose: a fast Echo stops at the stack, he drops to the dock, walks back, and the next try lands. */
export const LEVEL_2_2_MISS_ROUTE: readonly RouteWaypoint[] = [
  ...TO_THE_WATER,
  ...ACROSS_THE_WATER,
  ...PEN_IN,
  ...PEN_OUT,
  ...THROUGH_THE_GATE,
  ...TO_THE_PRACTICE_LIFT,
  PRACTICE_LAUNCH,
  ...PRACTICE_RIDE,
  ...TO_THE_MOMENT,
  // A fast Echo: the run key held, over the lift and jumped near its edge. It reaches the stack too early and stops.
  { dir: 'right', x: 153.6 * TILE, jump: true, echo: true, sprint: true, ready: liftAt(CARGO_INDEX.lift), end: 'standing' },
  // Down on the dock once it fades, back to the lift, and the careful launch.
  { dir: 'left', x: 156 * TILE, stop: true, ready: onDock, end: 'stop' },
  { dir: 'left', x: 152.8 * TILE, stop: true, ready: liftHome, end: 'stop' },
  MOMENT_LAUNCH,
  MOMENT_HOP,
  ...TO_THE_GOAL,
]

/** Holds the run key through every move of a route. */
const sprinting = (route: readonly RouteWaypoint[]): RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

/**
 * The expert's line: the run key held from the first step, and no wait for the pen crab. The two Echoes
 * the level asks for are still left slowly — the practice ride's hop and the moment's glide both need a
 * slow Echo, so the run key is let go for those two jumps alone.
 */
export const LEVEL_2_2_FAST_ROUTE: readonly RouteWaypoint[] = [
  ...sprinting(TO_THE_WATER),
  ...sprinting(ACROSS_THE_WATER),
  // The pen at a sprint, with no stop to wait for the crab: he jumps in as he arrives and straight out again.
  ...sprinting([PEN_IN[0] as RouteWaypoint, { ...(PEN_IN[1] as RouteWaypoint), ready: undefined }, ...PEN_OUT]),
  ...sprinting(THROUGH_THE_GATE),
  ...sprinting(TO_THE_PRACTICE_LIFT),
  { ...PRACTICE_LAUNCH, sprint: false },
  ...sprinting(PRACTICE_RIDE),
  ...sprinting(TO_THE_MOMENT),
  { ...MOMENT_LAUNCH, sprint: false },
  ...sprinting([MOMENT_HOP]),
  ...sprinting(TO_THE_GOAL),
]

/** The fast route's measured clear, in frames. */
export const LEVEL_2_2_FAST_FRAMES = 1918

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_2_2_PROFILE: LevelToolkitProfile = {
  id: '2-2',
  rows: LEVEL_2_2_ROWS,
  // The toolkit names the open water (cols 52-69) an Echo beat because it is wider than a jump; the
  // shuttle crosses it, not an Echo. The level's first Echo is the one left on the switch at col 91.
  echoAtX: 91 * TILE,
  sectionBounds: LEVEL_2_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel22RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_2_2_ROUTE)
}

/** Play 2-2 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel22Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_2_ROUTE, { rows: LEVEL_2_2_ROWS, rules: LEVEL_2_2_PROFILE.rules, ...options })
}

/** Play 2-2's coin route on the populated level. */
export function runLevel22CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_2_COIN_ROUTE, { rows: LEVEL_2_2_ROWS, rules: LEVEL_2_2_PROFILE.rules, ...options })
}

/** Play 2-2's missed-moment route on the populated level. */
export function runLevel22MissRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_2_MISS_ROUTE, { rows: LEVEL_2_2_ROWS, rules: LEVEL_2_2_PROFILE.rules, ...options })
}

/** Play 2-2 along the expert's line. */
export function runLevel22FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_2_2_FAST_ROUTE, { rows: LEVEL_2_2_ROWS, rules: LEVEL_2_2_PROFILE.rules, ...options })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level22RouteInputs(rows: readonly string[] = LEVEL_2_2_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_2_ROUTE, rows, LEVEL_2_2_PROFILE.rules)
}

/** The fast route's per-frame input stream, for the tests and the browser check. */
export function level22FastRouteInputs(rows: readonly string[] = LEVEL_2_2_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_2_2_FAST_ROUTE, rows, LEVEL_2_2_PROFILE.rules)
}
