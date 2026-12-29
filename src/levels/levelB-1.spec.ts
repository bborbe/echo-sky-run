/**
 * Level B-1 "The Bell Stair" — its declarative spec, read by `make level-check`.
 *
 * It is the accepted room's own spec (`test/test-b-1.spec.ts`) under the level's id and rows, with the
 * level's own metadata rules: the beats, the difficulty estimates and the no-Echo notes are the room's
 * and stand there.
 */
import { profileRules } from './level-rules.ts'
import { LEVEL_B_1_ROWS, LEVEL_META } from './levelB-1.level.ts'
import { TEST_B_1_SPEC } from './test/test-b-1.spec.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

export const LEVEL_B_1_SPEC: LevelSpec = {
  ...TEST_B_1_SPEC,
  id: 'B-1',
  name: 'THE BELL STAIR',
  rows: LEVEL_B_1_ROWS,
  rules: profileRules(LEVEL_META),
}
