/**
 * Level 1-1's scripted route: First Flight goes out to the mill and comes back over the roofs, so the
 * general rightward autopilot cannot play it. This is 1-1's own waypoint plan, driven by
 * `scripted-route.ts` through the real `stepSim` wherever 1-1 needs an automatic clear: its toolkit
 * gate, the golden replay, the tile preview, `?autopilot=1`, the fun/section reports, the browser
 * playthrough and the agent baseline.
 *
 * It is bound to its timing. The positions come from one recorded clear, and nothing in the plan looks at
 * the wheel or at an enemy: it meets the sails and the pens on the frames that clear met them. Expect to
 * re-derive the waypoints after a change to the physics, the mill's speed, an enemy or the layout.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_1_ROWS, LEVEL_1_1_SECTION_BOUNDS, LEVEL_META, WELL } from './level1-1.level.ts'
import { profileRules } from './level-rules.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'

/** He stands on this row of the well. */
const inTheWellOn = (row: number) => (sim: SimState): boolean =>
  sim.player.grounded && !sim.player.onPlatform && Math.abs(sim.player.y + sim.player.h - row * TILE) < 0.5
const onThePlank = inTheWellOn(WELL.plankRow)
const onTheGrass = inTheWellOn(WELL.floorRow)

/**
 * The route, in order. Positions are the take-off and stop x values of the recorded clear (the
 * operator-approved First Flight run), expressed as waypoints so the driver can re-derive them.
 */
export const LEVEL_1_1_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 100.625, jump: true, end: 'grounded' },
  { dir: 'right', x: 195.063, jump: true, end: 'grounded' },
  { dir: 'left', x: 324.844, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  { dir: 'right', x: 402.531, jump: true, holdJump: true, end: 'grounded' },
  // The well: down past the perch onto the grass, an Echo at the top of a jump, and up through the plank.
  { dir: 'right', x: 584, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  { dir: 'left', x: 576, stop: true, holdJump: true, end: 'when', when: onThePlank },
  // Back to the plank's near end for a run-up, and over the pit.
  { dir: 'left', x: 578, stop: true, end: 'stop' },
  { dir: 'right', x: 611.594, jump: true, echo: true, end: 'grounded' },
  { dir: 'right', x: 1162.656, jump: true, end: 'grounded' },
  { dir: 'left', x: 1208.063, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'left', x: 1176.063, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  { dir: 'left', x: 1104.1, stop: true, end: 'stop' },
  { dir: 'left', x: 1037.688, jump: true, echo: true, end: 'grounded' },
  { dir: 'left', x: 603.5, jump: true, end: 'grounded' },
  { dir: 'left', x: 430, jump: true, end: 'grounded' },
  { dir: 'left', x: 176.875, jump: true, end: 'grounded' },
  { dir: 'left', x: 100, end: 'goal' },
]

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_1_1_PROFILE: LevelToolkitProfile = {
  id: '1-1',
  rows: LEVEL_1_1_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel11RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_1_1_ROUTE)
}

/** Play 1-1 along the scripted route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel11Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_1_ROUTE, { rows: LEVEL_1_1_ROWS, rules: LEVEL_1_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The route's per-frame input stream, recorded through the real step — for replays and the browser. */
export function level11RouteInputs(rows: readonly string[] = LEVEL_1_1_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_1_ROUTE, rows, LEVEL_1_1_PROFILE.rules)
}

/** The route's no-sprint clear — 1-1's automatic-clear reference, in frames. */
export const LEVEL_1_1_ROUTE_FRAMES = 1570

/**
 * The fast route: a full sprint from the first step, and another way through the level than the route
 * above. The sprint clears the first plank and the pit without an Echo and goes up to the launch ledge from the grass on its
 * near side, not round behind the mill. The well and the leap through the sails take an Echo each.
 */
export const LEVEL_1_1_FAST_ROUTE: readonly RouteWaypoint[] = [
  { dir: 'right', x: 39, jump: true, end: 'grounded' },
  { dir: 'right', x: 138, jump: true, end: 'grounded' },
  // Off the terrace onto the first plank, and over the gallery.
  { dir: 'right', x: 238, jump: true, end: 'grounded' },
  // Down the well and up again from the grass. A full sprint clears the pit from the plank.
  { dir: 'right', x: 394, jump: true, landX: 528, end: 'grounded' },
  { dir: 'right', x: 532, stop: true, end: 'stop' },
  { dir: 'right', x: 577, stop: true, end: 'when', when: onTheGrass },
  { dir: 'right', x: 577, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  { dir: 'left', x: 576, stop: true, holdJump: true, end: 'when', when: onThePlank },
  { dir: 'left', x: 584, stop: true, end: 'stop' },
  { dir: 'right', x: 620, jump: true, end: 'grounded' },
  // Under the mill, up on the grass and on up to the ledge.
  { dir: 'right', x: 862, jump: true, end: 'grounded' },
  { dir: 'right', x: 910, jump: true, end: 'grounded' },
  { dir: 'right', x: 1021, jump: true, end: 'grounded' },
  // Off the ledge, the Echo at the top of the jump, as on the walking route: it springs him through the
  // wheel and down onto the roof. The sprint jump's top is a few pixels higher than the walk's, and an
  // Echo left there would bounce him above the level's top row, so it is left seven tiles down instead.
  { dir: 'left', x: 1037.688, jump: true, echo: true, echoFrom: 7 * TILE, end: 'grounded' },
  // Home over the pens. No jump off the first roof: from there a sprint jump leaves the top of the level.
  { dir: 'left', x: 580, jump: true, end: 'grounded' },
  { dir: 'left', x: 406, jump: true, end: 'grounded' },
  { dir: 'left', x: 40, end: 'goal' },
]

/** The fast route's clear, in frames. A measurement of its own: no medal time is derived from it. */
export const LEVEL_1_1_FAST_FRAMES = 997

/** Play 1-1's fast route on the populated level. */
export function runLevel11FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_1_FAST_ROUTE, { rows: LEVEL_1_1_ROWS, rules: LEVEL_1_1_PROFILE.rules, looks: LEVEL_META.looks, sprint: true, ...options })
}

/** The fast route's per-frame input stream, for the tests and the browser check. */
export function level11FastRouteInputs(): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_1_FAST_ROUTE, LEVEL_1_1_ROWS, LEVEL_1_1_PROFILE.rules, true)
}
