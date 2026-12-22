/**
 * Level 1-4's fast route and its casual baseline: the two designed sprint plans, and the frame counts
 * they measure.
 *
 * 1-4 has no no-sprint clear — a walker is squashed by the second intro piston (see
 * `level1-4.times.ts`) — so both plans sprint the lead-in and differ in where the sprint is released.
 * That release point is the whole route: it sets the cycle phase at which the run meets each of the
 * five piston walls, and the waits at those walls are what the frame count is made of.
 *
 * - **Casual** releases at tile 24, before the second intro piston (col 28): the run walks into the
 *   piston pair and the decoy gap. Clears in 2130 f. Sweeping the release tile from 19 to 100 leaves a
 *   plateau at 21-27 (2128-2133 f) — 24 is its middle.
 * - **Fast route** holds the sprint through the second piston and the decoy gap and releases at tile
 *   44, before the first catwalk's approach (col 56). Clears in 2103 f, 27 f faster than casual. The
 *   plateau there is 28-61 (2102-2103 f) — 44 is its middle.
 *
 * The designer-equivalent the 40-50 % band is measured against is the casual clear scaled by
 * `MEDAL_FACTOR` (2130 × 1.889 = 4024 f); the route clears 47.7 % below it.
 *
 * Measured for context, not as the target: a bot that holds sprint from the first frame clears in
 * 1615 f (59.9 % below the designer-equivalent) — below the band's lower edge. The band is the route's
 * design target, not a claim about the engine's fastest possible clear.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { TILE } from '../physics/constants.ts'
import { LEVEL_META, LEVEL_ROWS } from './level1-4.level.ts'
import { profileRules } from './level-rules.ts'

/**
 * The tile the casual baseline stops sprinting at. The sweep's slow plateau runs 21-27; 24 is its
 * middle, two tiles before the second intro piston at col 28.
 */
export const LEVEL_1_4_CASUAL_SPRINT_UNTIL_TILE = 24

/**
 * The tile the fast route stops sprinting at. The sweep's plateau runs 28-61; 44 is its middle, past
 * the decoy gap (cols 32-34) and short of the first catwalk (col 56).
 */
export const LEVEL_1_4_FAST_ROUTE_SPRINT_UNTIL_TILE = 44

/** The casual plan: sprint the lead-in, walk the rest at `RUN_MAX`. */
export function level14CasualSprintAt(x: number): boolean {
  return x < LEVEL_1_4_CASUAL_SPRINT_UNTIL_TILE * TILE
}

/** The route's sprint plan: hold the sprint through the intro gauntlet, walk from tile 44. */
export function level14FastRouteSprintAt(x: number): boolean {
  return x < LEVEL_1_4_FAST_ROUTE_SPRINT_UNTIL_TILE * TILE
}

/** The toolkit profile the route and its tests run. 1-4's Echo is the decoy, so no declared spot. */
export const LEVEL_1_4_PROFILE: LevelToolkitProfile = {
  id: '1-4',
  rows: LEVEL_ROWS,
  echoAtX: null,
  rules: profileRules(LEVEL_META),
}

/** Play 1-4 along the casual baseline through the real `stepSim`. */
export function runLevel14Casual(): AutopilotRun {
  return runAutopilot(LEVEL_1_4_PROFILE, { sprint: false, sprintPlan: level14CasualSprintAt })
}

/**
 * Play 1-4 along the fast route through the real `stepSim`, exactly as the autopilot plays it. The
 * route holds the sprint through the intro gauntlet and runs the rest at `RUN_MAX`; the Echo is the
 * autopilot's decoy, spent on the lead-in Chaser-Bot.
 */
export function runLevel14FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_4_PROFILE, { sprint: false, sprintPlan: level14FastRouteSprintAt })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is a
 * failing test rather than a silent drift, and so the results screen's medal comparison has one number
 * to check against.
 */
export const LEVEL_1_4_FAST_FRAMES = 2103
