/**
 * Level 1-2's fast route: the designed expert line, and the frame count it measures.
 *
 * 1-2 has no recorded designer run, so the casual baseline is the autopilot's no-sprint clear
 * (2051 f — `level1-2.times.ts`), and the designer-equivalent the 40–50 % band is measured against is
 * that base scaled by `MEDAL_FACTOR` (3874 f). The route is a *route*, not "hold the sprint key": it
 * names one sprint window — the flat, enemy-free opening up to the first enemy, the turtle at column
 * 46 — and runs the rest (both pits, the checkpoint and every enemy cluster) at `RUN_MAX`. That plan clears
 * in 2053 f, 48.5 % below the designer-equivalent baseline, inside the 40–50 % band.
 *
 * Measured for context, not as the target: the no-sprint autopilot clears in 2051 f (47.1 % below)
 * and a bot that holds sprint from the first frame clears in 1645 f (57.5 % below). The held-sprint
 * clear sits below the band's lower edge; the band is the route's design target, not a claim about
 * the engine's fastest possible clear.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_1_2_ROWS, LEVEL_1_2_SECTION_BOUNDS, LEVEL_META } from './level1-2.level.ts'
import { profileRules } from './level-rules.ts'

/**
 * The tile the route stops sprinting at: the shell lane's turtle stands on column 46, so the sprint
 * window ends on flat, enemy-free ground one tile before it.
 */
export const LEVEL_1_2_FAST_ROUTE_SPRINT_UNTIL_TILE = 44

/** The route's sprint plan: sprint the enemy-free opening, run the rest. */
export function level12FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_2_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/** The toolkit profile the route and its test run. */
export const LEVEL_1_2_PROFILE: LevelToolkitProfile = {
  id: '1-2',
  rows: LEVEL_1_2_ROWS,
  echoAtX: null,
  sectionBounds: LEVEL_1_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** Play 1-2 along the fast route through the real `stepSim`, exactly as the autopilot plays it. */
export function runLevel12FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_2_PROFILE, { sprintPlan: level12FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is
 * a failing test rather than a silent drift, and so the results screen's medal comparison has one
 * number to check against.
 */
export const LEVEL_1_2_FAST_FRAMES = 1992
