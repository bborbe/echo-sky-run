/**
 * The medal table a level's results screen reads, keyed by level id.
 *
 * A level ships a medal table only when its times are calibrated; a level without one shows no medal
 * line rather than a misleading empty one. Today that is World 1's 1-1, 1-2, 1-3, 1-4
 * and 1-S, World 2's 2-1 to 2-4, World 3's 3-1 to 3-4, World 4's 4-1 to 4-4, World 5's 5-1 to 5-4,
 * the bonus world's finished levels B-1 to B-4, and their test rooms `test-b-1` to `test-b-4`, each
 * with its own fast route and its own table.
 */

import type { MedalTimes } from '../game/medals.ts'
import { LEVEL_1_1_MEDAL_TIMES } from './level1-1.times.ts'
import { LEVEL_1_2_MEDAL_TIMES } from './level1-2.times.ts'
import { LEVEL_1_3_MEDAL_TIMES } from './level1-3.times.ts'
import { LEVEL_1_4_MEDAL_TIMES } from './level1-4.times.ts'
import { LEVEL_2_1_MEDAL_TIMES } from './level2-1.times.ts'
import { LEVEL_2_2_MEDAL_TIMES } from './level2-2.times.ts'
import { LEVEL_2_3_MEDAL_TIMES } from './level2-3.times.ts'
import { LEVEL_2_4_MEDAL_TIMES } from './level2-4.times.ts'
import { LEVEL_3_1_MEDAL_TIMES } from './level3-1.times.ts'
import { LEVEL_3_2_MEDAL_TIMES } from './level3-2.times.ts'
import { LEVEL_3_3_MEDAL_TIMES } from './level3-3.times.ts'
import { LEVEL_3_4_MEDAL_TIMES } from './level3-4.times.ts'
import { LEVEL_4_1_MEDAL_TIMES } from './level4-1.times.ts'
import { LEVEL_4_2_MEDAL_TIMES } from './level4-2.times.ts'
import { LEVEL_4_3_MEDAL_TIMES } from './level4-3.times.ts'
import { LEVEL_4_4_MEDAL_TIMES } from './level4-4.times.ts'
import { LEVEL_5_1_MEDAL_TIMES } from './level5-1.times.ts'
import { LEVEL_5_2_MEDAL_TIMES } from './level5-2.times.ts'
import { LEVEL_5_3_MEDAL_TIMES } from './level5-3.times.ts'
import { LEVEL_5_4_MEDAL_TIMES } from './level5-4.times.ts'
import { LEVEL_1_S_MEDAL_TIMES } from './level1-S.times.ts'
import { LEVEL_B_1_MEDAL_TIMES } from './levelB-1.times.ts'
import { LEVEL_B_2_MEDAL_TIMES } from './levelB-2.times.ts'
import { LEVEL_B_3_MEDAL_TIMES } from './levelB-3.times.ts'
import { LEVEL_B_4_MEDAL_TIMES } from './levelB-4.times.ts'
import { TEST_B_1_MEDAL_TIMES } from './test/test-b-1.times.ts'
import { TEST_B_2_MEDAL_TIMES } from './test/test-b-2.times.ts'
import { TEST_B_3_MEDAL_TIMES } from './test/test-b-3.times.ts'
import { TEST_B_4_MEDAL_TIMES } from './test/test-b-4.times.ts'

const MEDAL_TIMES_BY_LEVEL: Readonly<Record<string, MedalTimes>> = {
  '1-1': LEVEL_1_1_MEDAL_TIMES,
  '1-2': LEVEL_1_2_MEDAL_TIMES,
  '1-3': LEVEL_1_3_MEDAL_TIMES,
  '1-4': LEVEL_1_4_MEDAL_TIMES,
  '1-S': LEVEL_1_S_MEDAL_TIMES,
  '2-1': LEVEL_2_1_MEDAL_TIMES,
  '2-2': LEVEL_2_2_MEDAL_TIMES,
  '2-3': LEVEL_2_3_MEDAL_TIMES,
  '2-4': LEVEL_2_4_MEDAL_TIMES,
  '3-1': LEVEL_3_1_MEDAL_TIMES,
  '3-2': LEVEL_3_2_MEDAL_TIMES,
  '3-3': LEVEL_3_3_MEDAL_TIMES,
  '3-4': LEVEL_3_4_MEDAL_TIMES,
  '4-1': LEVEL_4_1_MEDAL_TIMES,
  '4-2': LEVEL_4_2_MEDAL_TIMES,
  '4-3': LEVEL_4_3_MEDAL_TIMES,
  '4-4': LEVEL_4_4_MEDAL_TIMES,
  '5-1': LEVEL_5_1_MEDAL_TIMES,
  '5-2': LEVEL_5_2_MEDAL_TIMES,
  '5-3': LEVEL_5_3_MEDAL_TIMES,
  '5-4': LEVEL_5_4_MEDAL_TIMES,
  // The bonus world's finished levels: B-1 The Bell Stair and B-2 The Sleeping Fountain, as real
  // levels of the set BONUS WORLD.
  'B-1': LEVEL_B_1_MEDAL_TIMES,
  'B-2': LEVEL_B_2_MEDAL_TIMES,
  'B-3': LEVEL_B_3_MEDAL_TIMES,
  'B-4': LEVEL_B_4_MEDAL_TIMES,
  // The bonus world's first room, B-1 The Bell Stair, as a test room (`?level=test-b-1`).
  'test-b-1': TEST_B_1_MEDAL_TIMES,
  // The bonus world's second room, B-2 The Sleeping Fountain, as a test room (`?level=test-b-2`).
  'test-b-2': TEST_B_2_MEDAL_TIMES,
  // The bonus world's third room, B-3 The Clockmaker's Yard, as a test room (`?level=test-b-3`).
  'test-b-3': TEST_B_3_MEDAL_TIMES,
  // The bonus world's fourth room, B-4 The Thirteenth Hour, as a test room (`?level=test-b-4`).
  'test-b-4': TEST_B_4_MEDAL_TIMES,
}

/** The medal thresholds for a level, or null when the level has no calibrated table. */
export function medalTimesFor(levelId: string): MedalTimes | null {
  return MEDAL_TIMES_BY_LEVEL[levelId] ?? null
}
