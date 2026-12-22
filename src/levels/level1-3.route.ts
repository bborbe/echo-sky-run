/**
 * Level 1-3's scripted routes. Rooftop Ruse runs left to right, but its one hard spot turns round: past the
 * hatch into the cellar, leave an Echo, back and up. The general rightward autopilot would run on into the
 * cellar's end, so this is 1-3's own waypoint plan, driven by `scripted-route.ts` wherever the level needs an
 * automatic clear.
 *
 * There are two. `LEVEL_1_3_ROUTE` is the careful one, without a sprint: it stops where a player stops, and
 * it is the clear the medals, the preview and the tools read. `LEVEL_1_3_FAST_ROUTE` is the expert's line:
 * it sprints from the first step, leaves both Echoes at a run and takes two awnings in one jump.
 *
 * Neither looks at an enemy, so where the Goomba and the Gust-Wing are decides whether a jump meets them:
 * re-derive the waypoints after a change to the physics, an enemy or the layout.
 */

import type { SimInput } from '../game/sim.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_1_3_ROWS, LEVEL_1_3_SECTION_BOUNDS, LEVEL_META } from './level1-3.level.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'
import { profileRules } from './level-rules.ts'

export const LEVEL_1_3_ROUTE: readonly RouteWaypoint[] = [
  // The first roofs: over the lane, onto the kerb of the pen, and out of it.
  { dir: 'right', x: 125, jump: true, end: 'grounded' },
  { dir: 'right', x: 194, jump: true, end: 'grounded' },
  { dir: 'right', x: 290, jump: true, unlessPast: 309, end: 'grounded' },
  // In front of the glasshouse: an Echo at the top of the jump, and off it onto the glass.
  { dir: 'right', x: 382, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  // Over the glass and down to the square, and up the step under the tower.
  { dir: 'right', x: 690, jump: true, holdJump: true, end: 'grounded' },
  // Past the hatch to the blue bay. The Echo stays there; he goes back.
  { dir: 'right', x: 896, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'standing' },
  { dir: 'left', x: 834, jump: true, landX: 796, end: 'grounded' },
  { dir: 'left', x: 798, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  // Out from under the porch and up: balcony, two awnings, the high roof.
  { dir: 'right', x: 820, jump: true, landX: 842, end: 'grounded' },
  { dir: 'right', x: 846, jump: true, landX: 908, end: 'grounded' },
  { dir: 'right', x: 922, jump: true, landX: 974, end: 'grounded' },
  { dir: 'right', x: 984, jump: true, end: 'grounded' },
  // A breath on the roof lets the Gust-Wing go by. Then through its dip, and to the flag.
  { dir: 'right', x: 1020, stop: true, end: 'stop' },
  { dir: 'right', x: 1284, jump: true, end: 'grounded' },
  { dir: 'right', x: 1327, jump: true, unlessPast: 1348.2, end: 'grounded' },
  { dir: 'right', x: 1407, jump: true, end: 'grounded' },
  { dir: 'right', x: 1600, end: 'goal' },
]

const sprinting = (route: readonly RouteWaypoint[]): readonly RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

export const LEVEL_1_3_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  // Over the lane onto the ? block, and from there past the whole pen.
  { dir: 'right', x: 125, jump: true, end: 'grounded' },
  { dir: 'right', x: 194, jump: true, end: 'grounded' },
  // The Echo goes out at the glasshouse wall, without a stop.
  { dir: 'right', x: 340, jump: true, echo: true, end: 'bounced' },
  { dir: 'right', x: 690, jump: true, holdJump: true, end: 'grounded' },
  // The lure at a run: the Echo flies into the bay, and he is on his way back when the bot comes.
  { dir: 'right', x: 900, jump: true, echo: true, end: 'standing' },
  { dir: 'left', x: 834, jump: true, landX: 796, end: 'grounded' },
  { dir: 'left', x: 803, jump: true, landX: 796, end: 'grounded' },
  // Straight to the first awning, the next, the roof.
  { dir: 'right', x: 820, jump: true, end: 'grounded' },
  { dir: 'right', x: 930, jump: true, end: 'grounded' },
  { dir: 'right', x: 984, jump: true, unlessPast: 996.2, end: 'grounded' },
  // Through the dip, and out of it in one jump, past the plank.
  { dir: 'right', x: 1225, jump: true, end: 'grounded' },
  { dir: 'right', x: 1407, jump: true, end: 'grounded' },
  { dir: 'right', x: 1600, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_1_3_FAST_FRAMES = 848

/** The toolkit profile the route runs against: the level's own rows and declared section bounds. */
export const LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_1_3_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_3_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A stateful driver for one route run: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel13RouteDriver(): RouteDriver {
  return createRouteDriver(LEVEL_1_3_ROUTE)
}

/** Play 1-3 along the careful route through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel13Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runScriptedRoute(LEVEL_1_3_ROUTE, { rows: LEVEL_1_3_ROWS, rules: LEVEL_1_3_PROFILE.rules, ...options })
}

/** Play 1-3 along the expert's line. */
export function runLevel13FastRoute(): AutopilotRun {
  return runScriptedRoute(LEVEL_1_3_FAST_ROUTE, { rows: LEVEL_1_3_ROWS, rules: LEVEL_1_3_PROFILE.rules })
}

/** The careful route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level13RouteInputs(rows: readonly string[] = LEVEL_1_3_ROWS): SimInput[] {
  return scriptedRouteInputs(LEVEL_1_3_ROUTE, rows, LEVEL_1_3_PROFILE.rules)
}
