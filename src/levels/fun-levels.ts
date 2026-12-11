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
import { LEVEL_1_1_PROFILE } from './level1-1.route.ts'
import { LEVEL_META as META_1_2 } from './level1-2.level.ts'
import { LEVEL_1_2_PROFILE } from './level1-2.route.ts'
import { LEVEL_META as META_1_3 } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE } from './level1-3.route.ts'
import { LEVEL_ROWS as ROWS_1_4 } from './level1-4.level.ts'
import { LEVEL_ROWS as ROWS_2_S } from './level2-setpiece.level.ts'
import { SETPIECE_BEATS } from './setpiece.ts'
import { LEVEL_META as META_1_S } from './level1-S.level.ts'
import { LEVEL_1_S_PROFILE } from './level1-S.route.ts'

/** 1-4's autopilot crosses its gap on the casual route with no Echo, so it declares none. */
const PROFILE_1_4: LevelToolkitProfile = { id: '1-4', rows: ROWS_1_4, echoAtX: null }

/**
 * World 2's set piece. Its four gaps are crossed one Echo per beat, so the placements are the beat
 * lips; the run has to carry the level's own `momentumEcho` rule, or the autopilot plays world 1's
 * static Echo and never leaves the first deck.
 */
const PROFILE_2_S: LevelToolkitProfile = {
  id: '2-S',
  rows: ROWS_2_S,
  echoAtX: null,
  echoPlacements: {
    sprint: SETPIECE_BEATS.map((beat) => beat.gapFrom),
    noSprint: SETPIECE_BEATS.map((beat) => beat.gapFrom),
  },
}

/** Every measured level: World 1's five, then World 2's set piece. */
export const FUN_LEVELS: readonly FunInput[] = [
  { id: '1-1', profile: LEVEL_1_1_PROFILE, declaredBounds: META_1_1.sectionBounds },
  { id: '1-2', profile: LEVEL_1_2_PROFILE, declaredBounds: META_1_2.sectionBounds },
  { id: '1-3', profile: LEVEL_1_3_PROFILE, declaredBounds: META_1_3.sectionBounds },
  { id: '1-4', profile: PROFILE_1_4 },
  { id: '1-S', profile: LEVEL_1_S_PROFILE, declaredBounds: META_1_S.sectionBounds },
  { id: '2-S', profile: PROFILE_2_S, rules: { momentumEcho: true } },
]
