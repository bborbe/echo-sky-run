/**
 * Level 1-3's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-3 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2239 f — `level1-3.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (2239 × 1.889 = 4229 f). The route is a *route*, not "hold the
 * sprint key": it names one sprint window — the base and the wind lesson, through tile 51 — and
 * climbs the rest at `RUN_MAX`. That plan clears in 2101 f, 50.3 % below the designer-equivalent
 * baseline, 0.3 points over the 40–50 % band's upper edge (the deviation the fast-route test
 * documents; every route waits for a tread at the windmill's lift, which quantises the clear times).
 *
 * Measured for context, not as the target: the no-sprint autopilot clears in 2239 f (47.1 % below)
 * and a bot that holds sprint from the first frame clears in 1830 f (56.7 % below). The held-sprint
 * clear sits below the band's lower edge; the band is the route's design target, not a claim about
 * the engine's fastest possible clear.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_3_ECHO_X, LEVEL_ROWS } from './level1-3.level.ts'

/**
 * The tile the route stops sprinting at. Measured by a sweep of windows ending at tiles 20-128: this
 * is the slowest clearing window (2101 f), which is what keeps the route nearest the medal band.
 * Windows ending at tiles 60-112 clear in 2011-2016 f, past 116 in 1936 f.
 */
export const LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE = 52

/** The route's sprint plan: sprint the low terraces, climb the rest at `RUN_MAX`. */
export function level13FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/**
 * The no-sprint arc's Echo placement for the first lift. One placement serves every speed on the
 * rebuilt lift (x 1406 to 1416 clears sprinting and not), so this is the same x as the sprint one.
 */
export const LEVEL_1_3_NO_SPRINT_ECHO_X = LEVEL_1_3_ECHO_X

/** The toolkit profile the route and its test run. */
export const LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_ROWS,
  // The first lift's Echo: the landing is six tiles above the step at cols 84-86, past any jump, so
  // the Echo placed over the gap at col 88 is the only way up. A gate, with a catch floor under it.
  echoAtX: LEVEL_1_3_ECHO_X,
  // One placement serves both arcs on the rebuilt lift.
  echoPlacements: {
    sprint: [LEVEL_1_3_ECHO_X],
    noSprint: [LEVEL_1_3_NO_SPRINT_ECHO_X],
  },
}

/**
 * Play 1-3 along the fast route through the real `stepSim`, exactly as the autopilot plays it. The
 * route sprints the base and the wind lesson and runs the rest at `RUN_MAX`.
 */
export function runLevel13FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_3_PROFILE, { sprintPlan: level13FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const LEVEL_1_3_FAST_FRAMES = 2101
