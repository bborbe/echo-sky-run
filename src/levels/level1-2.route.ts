/**
 * Level 1-2's scripted route: The Millrace is one turn round its big sluice, left, down, right, up and
 * left again, so the general rightward autopilot cannot play it. This is 1-2's own waypoint plan, driven
 * by `scripted-route.ts` wherever the level needs an automatic clear.
 *
 * It never sprints. It jumps over the pen without its planks and without the kick at the turtle, and it looks at no
 * enemy, so where a walker stands decides whether a jump bounces off it: re-derive the waypoints after a
 * change to the physics, an enemy or the layout.
 */

import type { SimInput } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { CELLAR_ROW, LEVEL_1_2_ROWS, LEVEL_1_2_SECTION_BOUNDS, LEVEL_META, SWITCH } from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'

/** The highest feet at which an Echo still stands in the gear at `row`. */
const atGear = (row: number): number => row * TILE - 3

export const LEVEL_1_2_ROUTE: readonly RouteWaypoint[] = [
  // The street: over the walker's bed, off the end of it, and to a stand under the first gear.
  { dir: 'left', x: 512, jump: true, end: 'grounded' },
  { dir: 'left', x: 440, jump: true, end: 'grounded' },
  { dir: 'left', x: 209.5, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: atGear(SWITCH.granary.row), end: 'standing' },
  // Through the first gate, down the shaft, and up the cellar's steps to the second gear.
  { dir: 'left', x: 31, stop: true, end: 'stop' },
  { dir: 'right', x: 150, stop: true, end: 'stop' },
  { dir: 'right', x: 150, jump: true, end: 'grounded' },
  { dir: 'right', x: 211, jump: true, unlessPast: 224, end: 'grounded' },
  { dir: 'right', x: 273.5, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: atGear(SWITCH.cellar.row), end: 'standing' },
  // Under the second gate, over the pen in long jumps, to the wheel pit.
  { dir: 'right', x: 418, jump: true, end: 'grounded' },
  { dir: 'right', x: 482, jump: true, end: 'grounded' },
  { dir: 'right', x: 568, jump: true, unlessPast: 700, end: 'grounded' },
  { dir: 'right', x: 830, stop: true, end: 'stop' },
  // Up the pit: the first ledge off an Echo, the others by jumps.
  { dir: 'none', jump: true, echo: true, echoFrom: atGear(CELLAR_ROW - 4), end: 'standing' },
  { dir: 'right', x: 829, jump: true, end: 'grounded' },
  { dir: 'left', x: 852, jump: true, end: 'grounded' },
  { dir: 'right', x: 831, jump: true, end: 'grounded' },
  { dir: 'left', x: 860, jump: true, landX: 770, end: 'grounded' },
  // The race.
  { dir: 'left', x: 738, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, echoFrom: atGear(SWITCH.race.row), end: 'standing' },
  { dir: 'left', x: 440, end: 'goal' },
]

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_1_2_PROFILE: LevelToolkitProfile = {
  id: '1-2',
  rows: LEVEL_1_2_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel12RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_1_2_ROUTE)
}

/** Play 1-2 along the scripted route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel12Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_2_ROUTE, { rows: LEVEL_1_2_ROWS, rules: LEVEL_1_2_PROFILE.rules, ...options })
}

/** The route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level12RouteInputs(rows: readonly string[] = LEVEL_1_2_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_2_ROUTE, rows, LEVEL_1_2_PROFILE.rules)
}

/**
 * The fast route: the same turn round the sluice at a full sprint. It leaves the Echo in each gear on the
 * run instead of from a stand, and takes the wheel pit's first ledge off the last step behind the pen,
 * so it needs three Echoes, not four. It does not take the way through the attic, which skips the first gate.
 */
export const LEVEL_1_2_FAST_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'left', x: 574, jump: true, end: 'grounded' },
  { dir: 'left', x: 487, jump: true, end: 'grounded' },
  // Off the street's ledge past the first gear, and through the gate into the shaft.
  { dir: 'left', x: 268, jump: true, echo: true, echoFrom: atGear(SWITCH.granary.row), end: 'standing' },
  { dir: 'left', x: 31, stop: true, end: 'stop' },
  // From the shaft's last ledge straight to the second gear: he flies on, so the Echo is left late.
  { dir: 'right', x: 119, jump: true, echo: true, echoFrom: SWITCH.cellar.row * TILE + 9, end: 'standing' },
  { dir: 'right', x: 409, jump: true, end: 'grounded' },
  { dir: 'right', x: 547, jump: true, end: 'grounded' },
  { dir: 'right', x: 703, jump: true, end: 'grounded' },
  // Up the pit.
  { dir: 'right', x: 856, stop: true, end: 'stop' },
  { dir: 'left', x: 852, jump: true, end: 'grounded' },
  { dir: 'right', x: 831, jump: true, end: 'grounded' },
  { dir: 'left', x: 860, jump: true, landX: 800, end: 'grounded' },
  // The race, already running.
  { dir: 'left', x: 805, jump: true, echo: true, echoFrom: atGear(SWITCH.race.row), end: 'standing' },
  { dir: 'left', x: 430, end: 'goal' },
]

/** The fast route's clear, in frames. A measurement of its own: no medal time is derived from it. */
export const LEVEL_1_2_FAST_FRAMES = 973

/** Play 1-2's fast route on the populated level. */
export function runLevel12FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_2_FAST_ROUTE, { rows: LEVEL_1_2_ROWS, rules: LEVEL_1_2_PROFILE.rules, sprint: true, ...options })
}

/** The fast route's per-frame input stream, for the tests and the browser check. */
export function level12FastRouteInputs(): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_2_FAST_ROUTE, LEVEL_1_2_ROWS, LEVEL_1_2_PROFILE.rules, true)
}
