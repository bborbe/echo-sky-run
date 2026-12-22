/**
 * Level 4-1's casual baseline and its fast route: the two autopilot runs the toolkit measures.
 *
 * - **Casual** is the no-sprint autopilot clear (`sprint: false`). It places the Echo lower in the
 *   chasm (echo y 205) and rides the wind at the pit's own height, collecting the three Relic Coins
 *   that sit on that line. Clears in 490 f.
 * - **Fast route** holds the sprint (`sprint: true`). It places the Echo higher (echo y 112), rides
 *   above the coins, and clears in 425 f. The designer-equivalent the 40–50 % band is measured against
 *   is the operator's recorded designer run (`designerFrames`), added at play gate 2.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_4_1_ECHO_AT_X, LEVEL_4_1_ECHO_PLACEMENTS, LEVEL_META, LEVEL_ROWS } from './level4-1.level.ts'
import { profileRules } from './level-rules.ts'

/** The toolkit profile the route and its tests run. */
export const LEVEL_4_1_PROFILE: LevelToolkitProfile = {
  id: '4-1',
  rows: LEVEL_ROWS,
  echoAtX: LEVEL_4_1_ECHO_AT_X,
  echoPlacements: LEVEL_4_1_ECHO_PLACEMENTS,
  rules: profileRules(LEVEL_META),
}

/** Play 4-1 along the casual baseline (no sprint) through the real `stepSim`. */
export function runLevel41Casual(): AutopilotRun {
  return runAutopilot(LEVEL_4_1_PROFILE, { sprint: false })
}

/** Play 4-1 along the fast route through the real `stepSim`: the sprint line above the coins. */
export function runLevel41FastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_4_1_PROFILE, { sprint: true })
}

/** The fast route's measured clear, in frames. */
export const LEVEL_4_1_FAST_FRAMES = 425
