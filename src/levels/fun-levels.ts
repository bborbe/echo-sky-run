/**
 * The levels the fun rubric measures on every build — one adapter row per level, so
 * `src/toolkit/fun.ts` stays generic and each level keeps exporting its own names.
 *
 * This is deliberately not `RATING_INPUTS`: the fun rubric needs only a level's tile grid, its
 * autopilot Echo spot and its declared section bounds, and reading the rater's much larger adapter
 * would couple the engagement score to the correctness score.
 */

import type { FunInput } from '../toolkit/fun.ts'
import { LEVEL_META as META_1_1 } from './level1-1.level.ts'
import { LEVEL_1_1_PROFILE, level11RouteInputs } from './level1-1.route.ts'
import { LEVEL_META as META_1_2 } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE, level12RouteInputs } from './level1-2.route.ts'
import { LEVEL_META as META_1_3 } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE, level13RouteInputs } from './level1-3.route.ts'
import { LEVEL_META as META_1_4 } from './level1-4.level.ts'
import { LEVEL_1_4_PROFILE, level14RouteInputs } from './level1-4.route.ts'
import { LEVEL_META as META_2_1 } from './level2-1.level.ts'
import { LEVEL_2_1_PROFILE, level21RouteInputs } from './level2-1.route.ts'
import { LEVEL_META as META_2_2 } from './level2-2.level.ts'
import { LEVEL_2_2_PROFILE, level22RouteInputs } from './level2-2.route.ts'
import { LEVEL_META as META_2_3 } from './level2-3.level.ts'
import { LEVEL_2_3_PROFILE, level23RouteInputs } from './level2-3.route.ts'
import { LEVEL_META as META_2_4 } from './level2-4.level.ts'
import { LEVEL_2_4_PROFILE, level24RouteInputs } from './level2-4.route.ts'
import { LEVEL_META as META_3_1 } from './level3-1.level.ts'
import { LEVEL_3_1_PROFILE, level31RouteInputs } from './level3-1.route.ts'
import { LEVEL_META as META_3_2 } from './level3-2.level.ts'
import { LEVEL_3_2_PROFILE, level32RouteInputs } from './level3-2.route.ts'
import { LEVEL_META as META_3_3 } from './level3-3.level.ts'
import { LEVEL_3_3_PROFILE, level33RouteInputs } from './level3-3.route.ts'
import { LEVEL_META as META_3_4 } from './level3-4.level.ts'
import { LEVEL_3_4_PROFILE, level34RouteInputs } from './level3-4.route.ts'
import { LEVEL_META as META_4_1 } from './level4-1.level.ts'
import { LEVEL_4_1_PROFILE, level41RouteInputs } from './level4-1.route.ts'
import { LEVEL_META as META_4_2 } from './level4-2.level.ts'
import { LEVEL_4_2_PROFILE, level42RouteInputs } from './level4-2.route.ts'
import { LEVEL_META as META_4_3 } from './level4-3.level.ts'
import { LEVEL_4_3_PROFILE, level43RouteInputs } from './level4-3.route.ts'
import { LEVEL_META as META_4_4 } from './level4-4.level.ts'
import { LEVEL_4_4_PROFILE, level44RouteInputs } from './level4-4.route.ts'
import { LEVEL_META as META_5_1 } from './level5-1.level.ts'
import { LEVEL_5_1_PROFILE, level51RouteInputs } from './level5-1.route.ts'
import { LEVEL_META as META_5_2 } from './level5-2.level.ts'
import { LEVEL_5_2_PROFILE, level52RouteInputs } from './level5-2.route.ts'
import { LEVEL_META as META_5_3 } from './level5-3.level.ts'
import { LEVEL_5_3_PROFILE, level53RouteInputs } from './level5-3.route.ts'
import { LEVEL_META as META_5_4 } from './level5-4.level.ts'
import { LEVEL_5_4_PROFILE, level54RouteInputs } from './level5-4.route.ts'
import { LEVEL_2_S_PROFILE } from './level2-S.route.ts'
import { LEVEL_META as META_1_S } from './level1-S.level.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'

/** Every measured level: World 1's five, World 2's 2-1 to 2-4 and its set piece, World 3's 3-1 to 3-4, World 4's 4-1 to 4-4, and World 5's 5-1 and 5-2. */
export const FUN_LEVELS: readonly FunInput[] = [
  { id: '1-1', profile: LEVEL_1_1_PROFILE, declaredBounds: META_1_1.sectionBounds, inputs: level11RouteInputs() },
  { id: '1-2', profile: LEVEL_1_2_PROFILE, declaredBounds: META_1_2.sectionBounds, inputs: level12RouteInputs() },
  { id: '1-3', profile: LEVEL_1_3_PROFILE, declaredBounds: META_1_3.sectionBounds, inputs: level13RouteInputs() },
  { id: '1-4', profile: LEVEL_1_4_PROFILE, declaredBounds: META_1_4.sectionBounds, inputs: level14RouteInputs() },
  { id: '1-S', profile: LEVEL_1_S_PROFILE, declaredBounds: META_1_S.sectionBounds },
  { id: '2-1', profile: LEVEL_2_1_PROFILE, declaredBounds: META_2_1.sectionBounds, inputs: level21RouteInputs() },
  { id: '2-2', profile: LEVEL_2_2_PROFILE, declaredBounds: META_2_2.sectionBounds, inputs: level22RouteInputs() },
  { id: '2-3', profile: LEVEL_2_3_PROFILE, declaredBounds: META_2_3.sectionBounds, inputs: level23RouteInputs() },
  { id: '2-4', profile: LEVEL_2_4_PROFILE, declaredBounds: META_2_4.sectionBounds, inputs: level24RouteInputs() },
  { id: '2-S', profile: LEVEL_2_S_PROFILE },
  { id: '3-1', profile: LEVEL_3_1_PROFILE, declaredBounds: META_3_1.sectionBounds, inputs: level31RouteInputs() },
  { id: '3-2', profile: LEVEL_3_2_PROFILE, declaredBounds: META_3_2.sectionBounds, inputs: level32RouteInputs() },
  { id: '3-3', profile: LEVEL_3_3_PROFILE, declaredBounds: META_3_3.sectionBounds, inputs: level33RouteInputs() },
  { id: '3-4', profile: LEVEL_3_4_PROFILE, declaredBounds: META_3_4.sectionBounds, inputs: level34RouteInputs() },
  { id: '4-1', profile: LEVEL_4_1_PROFILE, declaredBounds: META_4_1.sectionBounds, inputs: level41RouteInputs() },
  { id: '4-2', profile: LEVEL_4_2_PROFILE, declaredBounds: META_4_2.sectionBounds, inputs: level42RouteInputs() },
  { id: '4-3', profile: LEVEL_4_3_PROFILE, declaredBounds: META_4_3.sectionBounds, inputs: level43RouteInputs() },
  { id: '4-4', profile: LEVEL_4_4_PROFILE, declaredBounds: META_4_4.sectionBounds, inputs: level44RouteInputs() },
  { id: '5-1', profile: LEVEL_5_1_PROFILE, declaredBounds: META_5_1.sectionBounds, inputs: level51RouteInputs() },
  { id: '5-2', profile: LEVEL_5_2_PROFILE, declaredBounds: META_5_2.sectionBounds, inputs: level52RouteInputs() },
  { id: '5-3', profile: LEVEL_5_3_PROFILE, declaredBounds: META_5_3.sectionBounds, inputs: level53RouteInputs() },
  { id: '5-4', profile: LEVEL_5_4_PROFILE, declaredBounds: META_5_4.sectionBounds, inputs: level54RouteInputs() },
]
