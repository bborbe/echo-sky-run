/**
 * The World 1 levels the fun rubric measures on every build — one adapter row per level, so
 * `src/toolkit/fun.ts` stays generic and each level keeps exporting its own names.
 *
 * This is deliberately not `RATING_INPUTS`: the fun rubric needs only a level's tile grid, its
 * autopilot Echo spot and its declared section bounds, and reading the rater's much larger adapter
 * would couple the engagement score to the correctness score.
 */

import type { FunInput } from '../toolkit/fun.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_META as META_1_1 } from './level1-1.level.ts'
import { LEVEL_1_1_PROFILE, level11RouteInputs } from './level1-1.route.ts'
import { LEVEL_META as META_1_2 } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE, level12RouteInputs } from './level1-2.route.ts'
import { LEVEL_META as META_1_3 } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE, level13RouteInputs } from './level1-3.route.ts'
import { LEVEL_ROWS as ROWS_1_4 } from './level1-4.level.ts'
import { LEVEL_2_S_PROFILE } from './level2-S.route.ts'
import { LEVEL_META as META_1_S } from './level1-S.level.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'

/** 1-4's autopilot crosses its gap on the casual route with no Echo, so it declares none. */
const PROFILE_1_4: LevelToolkitProfile = { id: '1-4', rows: ROWS_1_4, echoAtX: null }

/** Every measured level: World 1's five, then World 2's set piece. */
export const FUN_LEVELS: readonly FunInput[] = [
  { id: '1-1', profile: LEVEL_1_1_PROFILE, declaredBounds: META_1_1.sectionBounds, inputs: level11RouteInputs() },
  { id: '1-2', profile: LEVEL_1_2_PROFILE, declaredBounds: META_1_2.sectionBounds, inputs: level12RouteInputs() },
  { id: '1-3', profile: LEVEL_1_3_PROFILE, declaredBounds: META_1_3.sectionBounds, inputs: level13RouteInputs() },
  { id: '1-4', profile: PROFILE_1_4 },
  { id: '1-S', profile: LEVEL_1_S_PROFILE, declaredBounds: META_1_S.sectionBounds },
  { id: '2-S', profile: LEVEL_2_S_PROFILE, rules: { momentumEcho: true } },
]
