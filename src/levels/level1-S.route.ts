/**
 * Level 1-S's toolkit profile, its fast route, and its casual baseline — the two frame counts the
 * medal table and the results screen read.
 *
 * The goggles let two Echoes live at once, but the run crosses the two gaps with one placement each:
 * the first Echo is placed over the first gap, the player lands on it and jumps to the landing, and the
 * second gap is crossed the same way at the far end. The goggles' longer 6 s life keeps the first Echo
 * alive across the vault, so the casual (no-sprint) and fast (sprint) routes differ only in the first
 * gap's placement tile — a sprinter's jump peaks one tile later.
 *
 * The fast route is the held-sprint clear; the casual baseline is the no-sprint clear. Both are
 * measured through the real `stepSim`, so a level or physics change that moves the line is a failing
 * test rather than a silent drift.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_1_S_ECHO_PLACEMENTS, LEVEL_META, LEVEL_ROWS } from './level1-S.level.ts'
import { profileRules } from './level-rules.ts'

/** The toolkit profile the routes and their tests run. */
export const LEVEL_1_S_PROFILE: LevelToolkitProfile = {
  id: '1-S',
  rows: LEVEL_ROWS,
  echoAtX: LEVEL_1_S_ECHO_PLACEMENTS.sprint[0],
  echoPlacements: LEVEL_1_S_ECHO_PLACEMENTS,
  rules: profileRules(LEVEL_META),
}

/** Play 1-S along the casual baseline (no sprint) through the real `stepSim`. */
export function runLevel1SCasual(): AutopilotRun {
  return runAutopilot(LEVEL_1_S_PROFILE, { sprint: false })
}

/** Play 1-S along the fast route (held sprint) through the real `stepSim`. */
export function runLevel1SFastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_1_S_PROFILE, { sprint: true })
}

/** The fast route's measured clear, in frames. */
export const LEVEL_1_S_FAST_FRAMES = 1823
