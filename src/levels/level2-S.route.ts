/**
 * Level 2-S's fast route: the designed expert line, and the frame count it measures.
 *
 * 2-S is ride-dominated — its time is the four Echo crossings, and the only lever is the speed the
 * platform enters at. Sprinting *everywhere* is slower, not faster (1018 f vs 906 f casual): at
 * sprint the Echo carries Pip past a landing before he can step off, and the recovery costs more than
 * the speed buys. The designed line therefore sprints the two beats built for it — the ferry and the
 * launch, which are the two the level's beat table marks `sprint: true` — and runs the other two.
 *
 * Measured through the real `stepSim`: 795 f, 12.3 % below the 906 f casual clear. That is a narrower
 * band than 1-1's 40–50 %, and honestly so: a level whose length is four fixed rides has little left
 * for a route to win.
 */

import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_META, LEVEL_ROWS } from './level2-S.level.ts'
import { profileRules } from './level-rules.ts'
import { SETPIECE_BEATS } from './setpiece.ts'

/** The beats the route sprints: the two the beat table marks `sprint: true`. */
const SPRINT_BEATS = SETPIECE_BEATS.filter((beat) => beat.sprint)

/** The route's sprint plan: hold sprint inside the two sprint beats, run everywhere else. */
export function level2SFastRouteSprintAt(x: number): boolean {
  return SPRINT_BEATS.some((beat) => x >= beat.gapFrom - 200 && x < beat.gapTo)
}

/** The toolkit profile the route, the fun rubric and their tests run. */
export const LEVEL_2_S_PROFILE: LevelToolkitProfile = {
  id: '2-S',
  rows: LEVEL_ROWS,
  echoAtX: null,
  echoPlacements: {
    sprint: SETPIECE_BEATS.map((beat) => beat.gapFrom),
    noSprint: SETPIECE_BEATS.map((beat) => beat.gapFrom),
  },
  rules: profileRules(LEVEL_META),
}

/** Play 2-S along the fast route through the real `stepSim`, exactly as the autopilot plays it. */
export function runLevel2SFastRoute(): AutopilotRun {
  return runAutopilot(LEVEL_2_S_PROFILE, {
    sprintPlan: level2SFastRouteSprintAt,
    maxFrames: 12000,
  })
}

/**
 * The route's measured clear, in frames. Pinned so a level or physics change that moves the line is a
 * failing test rather than a silent drift.
 */
export const LEVEL_2_S_FAST_FRAMES = 795
