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

import type { SimInput, SimState } from '../game/sim.ts'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { DIP, GUARD, LEVEL_1_3_ROWS, LEVEL_1_3_SECTION_BOUNDS, LEVEL_META } from './level1-3.level.ts'
import {
  createRouteDriver,
  runScriptedRoute,
  scriptedRouteInputs,
  type RouteDriver,
  type RouteWaypoint,
  type ScriptedRunOptions,
} from './scripted-route.ts'
import { profileRules } from './level-rules.ts'

/** Pip's left edge when his middle is at `col`. */
const at = (col: number): number => col * TILE - PLAYER_W / 2

/**
 * The Gust-Wing is where a jump from the high roof does not meet it: coming back in the middle of the dip or
 * at its far end, or flying off through the first third. Measured over its whole lap, with a margin.
 */
function wingOutOfTheWay(sim: SimState): boolean {
  const wing = sim.enemies.enemies.find((e) => e.kind === 'gust-wing' && !e.dead)
  if (wing === undefined) return true
  const col = wing.x / TILE - DIP.fromCol
  return wing.vx < 0 ? (col > 3.6 && col < 7) || col > 10 : col > 3.8 && col < 5.3
}

export const LEVEL_1_3_ROUTE: readonly RouteWaypoint[] = [
  // The first roofs: over the lane, onto the kerb of the pen, and out of it.
  { dir: 'right', x: 125, jump: true, end: 'grounded' },
  { dir: 'right', x: 194, jump: true, end: 'grounded' },
  { dir: 'right', x: 290, jump: true, unlessPast: 309, end: 'grounded' },
  // In front of the glasshouse: an Echo at the top of the jump, and off it onto the glass.
  { dir: 'right', x: 382, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'bounced' },
  // Over the glass, down to the square and up on to the awning.
  { dir: 'right', x: 722, jump: true, holdJump: true, landX: 770, end: 'grounded' },
  // Off its end with an Echo in the gear, near the top of the jump: at a sprint he goes higher than the gear, and
  // leaves it on the way down. The bot runs to it, off its roof; he springs off it and comes down there.
  { dir: 'right', x: at(GUARD.cloth.toCol - 0.4), stop: true, end: 'stop' },
  { dir: 'right', x: at(GUARD.cloth.toCol - 0.3), jump: true, echo: true, echoFrom: (GUARD.gear.row - 0.15) * TILE, landX: at(GUARD.gear.col + 1.2), end: 'bounced' },
  // Under the shutter with a hop over the step behind it, and up the step under the tower.
  { dir: 'right', x: at(GUARD.shutter.col + 0.3), jump: true, end: 'grounded' },
  { dir: 'right', x: 930, jump: true, end: 'grounded' },
  // Past the hatch to the blue bay. The Echo stays there; he goes back.
  { dir: 'right', x: 1120, stop: true, end: 'stop' },
  { dir: 'none', jump: true, echo: true, end: 'standing' },
  { dir: 'left', x: 1058, jump: true, landX: 1020, end: 'grounded' },
  { dir: 'left', x: 1022, stop: true, end: 'stop' },
  { dir: 'none', jump: true, end: 'grounded' },
  // Out from under the porch and up: balcony, two awnings, the high roof.
  { dir: 'right', x: 1044, jump: true, landX: 1066, end: 'grounded' },
  { dir: 'right', x: 1070, jump: true, landX: 1132, end: 'grounded' },
  { dir: 'right', x: 1146, jump: true, landX: 1198, end: 'grounded' },
  { dir: 'right', x: 1208, jump: true, end: 'grounded' },
  // He looks where the Gust-Wing is before he goes. Then through its dip, and to the flag.
  { dir: 'right', x: 1244, stop: true, end: 'stop' },
  { dir: 'right', x: 1506, jump: true, ready: wingOutOfTheWay, end: 'grounded' },
  { dir: 'right', x: 1551, jump: true, unlessPast: 1572.2, end: 'grounded' },
  { dir: 'right', x: 1631, jump: true, end: 'grounded' },
  { dir: 'right', x: 1824, end: 'goal' },
]

const sprinting = (route: readonly RouteWaypoint[]): readonly RouteWaypoint[] => route.map((move) => ({ ...move, sprint: true }))

export const LEVEL_1_3_FAST_ROUTE: readonly RouteWaypoint[] = sprinting([
  // Over the lane onto the ? block, and from there past the whole pen.
  { dir: 'right', x: 125, jump: true, end: 'grounded' },
  { dir: 'right', x: 194, jump: true, end: 'grounded' },
  // The Echo goes out at the glasshouse wall, without a stop.
  { dir: 'right', x: 340, jump: true, echo: true, end: 'bounced' },
  // From the square in one jump: at a full sprint its top is where the guard's gear hangs. The Echo goes out
  // there, and he comes down on the roof as the bot runs off it.
  { dir: 'right', x: at(46), jump: true, holdJump: true, echo: true, end: 'grounded' },
  { dir: 'right', x: at(GUARD.shutter.col - 0.4), jump: true, end: 'grounded' },
  { dir: 'right', x: 930, jump: true, end: 'grounded' },
  // The lure at a run: the Echo flies into the bay, and he is on his way back when the bot comes.
  { dir: 'right', x: 1120, jump: true, echo: true, end: 'standing' },
  { dir: 'left', x: 1058, jump: true, landX: 1020, end: 'grounded' },
  { dir: 'left', x: 1027, jump: true, landX: 1020, end: 'grounded' },
  // Straight to the first awning, the next, the roof.
  { dir: 'right', x: 1044, jump: true, end: 'grounded' },
  { dir: 'right', x: 1154, jump: true, end: 'grounded' },
  { dir: 'right', x: 1208, jump: true, unlessPast: 1220.2, end: 'grounded' },
  // Through the dip, ahead of the Gust-Wing, and out of it in one jump, past the plank.
  { dir: 'right', x: 1444, jump: true, end: 'grounded' },
  { dir: 'right', x: 1631, jump: true, end: 'grounded' },
  { dir: 'right', x: 1824, end: 'goal' },
])

/** The fast route's measured clear, in frames. */
export const LEVEL_1_3_FAST_FRAMES = 990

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
