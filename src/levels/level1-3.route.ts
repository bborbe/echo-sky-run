/**
 * Level 1-3's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-3 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2161 f — `level1-3.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (2161 × 1.889 = 4082 f). The route is a *route*, not "hold the
 * sprint key": it names one sprint window — the low terraces through tile 92, before the first
 * Gust-Wing chamber — and climbs the rest at `RUN_MAX`. That plan clears in 2015 f, 50.6 % below the
 * designer-equivalent baseline, 0.6 points over the 40–50 % band's upper edge (the deviation the
 * fast-route test documents; every route waits for a tread at the windmill's lift, which is what
 * holds the gap that close).
 *
 * Measured for context, not as the target: the no-sprint autopilot clears in 2161 f (47.1 % below)
 * and a bot that holds sprint from the first frame clears in 1831 f (55.1 % below). The held-sprint
 * clear sits below the band's lower edge; the band is the route's design target, not a claim about
 * the engine's fastest possible clear.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_3_ECHO_X, LEVEL_ROWS } from './level1-3.level.ts'

/**
 * The tile the route stops sprinting at. Measured: the seven-beat level clears only when the sprint
 * carries the opening climb — the first 93 tiles — and everything below that stalls at the first
 * lift. It is the slowest clearing window, which is what keeps the route inside the medal band.
 */
export const LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE = 93

/** The route's sprint plan: sprint the low terraces, climb the rest at `RUN_MAX`. */
export function level13FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/**
 * The no-sprint arc's Echo placement for the first lift. The sprint window (`LEVEL_1_3_ECHO_X`) is
 * tuned to the sprint jump: the slower arc carries Pip past it, so the platform lands where the
 * second hop cannot use it. Measured by sweeping the lift at `sprint: false` — only this window
 * clears (2161 f, 0 deaths); the sprint window stalls.
 */
export const LEVEL_1_3_NO_SPRINT_ECHO_X = 1472

/** The toolkit profile the route and its test run. */
export const LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_ROWS,
  // The first lift's Echo foothold: an 8-tile rise from the step at cols 84-86, placed in the carved
  // shaft at col 94. A foothold, not a gate — the lift also clears on the mid-height ledge without it.
  echoAtX: LEVEL_1_3_ECHO_X,
  // Two arcs, two placements: the vertical lift needs the sprint window on the sprint run and its
  // own window on the no-sprint baseline.
  echoPlacements: {
    sprint: [LEVEL_1_3_ECHO_X],
    noSprint: [LEVEL_1_3_NO_SPRINT_ECHO_X],
  },
}

/**
 * Play 1-3 along the fast route through the real `stepSim`, exactly as the autopilot plays it. The
 * route sprints the opening climb and runs the rest at `RUN_MAX`; because the sprint is still on at
 * the lift, it takes the sprint placement.
 */
export function runLevel13FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_3_PROFILE, { sprintPlan: level13FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const LEVEL_1_3_FAST_FRAMES = 2015
