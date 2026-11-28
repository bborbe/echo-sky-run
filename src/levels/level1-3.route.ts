/**
 * Level 1-3's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-3 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2299 f — `level1-3.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (4343 f). The route is a *route*, not "hold the sprint key": it
 * names one sprint window — the first five low terraces, through column 72, where the risers are
 * short and the Gust-Wing chambers have not started — and climbs the rest at `RUN_MAX`. That plan
 * clears in 2225 f, 48.8 % below the designer-equivalent baseline, inside the 40–50 % band.
 *
 * Measured for context, not as the target: the no-sprint autopilot clears in 2299 f (47.1 % below)
 * and a bot that holds sprint from the first frame clears in 2032 f (53.2 % below). The held-sprint
 * clear sits below the band's lower edge; the band is the route's design target, not a claim about
 * the engine's fastest possible clear.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_ROWS } from './level1-3.level.ts'

/**
 * The tile the route stops sprinting at: the fifth terrace ends at column 72, so the sprint window
 * covers the five low terraces before the Gust-Wing chambers begin.
 */
export const LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE = 72

/** The route's sprint plan: sprint the low terraces, climb the rest at `RUN_MAX`. */
export function level13FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_3_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/** The toolkit profile the route and its test run. */
export const LEVEL_1_3_PROFILE: LevelToolkitProfile = {
  id: '1-3',
  rows: LEVEL_ROWS,
  echoAtX: null,
}

/** Play 1-3 along the fast route through the real `stepSim`, exactly as the autopilot plays it. */
export function runLevel13FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_3_PROFILE, { sprintPlan: level13FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const LEVEL_1_3_FAST_FRAMES = 2225
