/**
 * Level B-2 "The Sleeping Fountain" — its declarative spec, read by `make level-check`.
 *
 * It is the accepted room's own spec (`test/test-b-2.spec.ts`) under the level's id and rows, with the
 * level's own metadata rules: the beats, the difficulty estimates and the no-Echo notes are the room's
 * and stand there.
 */
import { profileRules } from './level-rules.ts'
import { LEVEL_B_2_ROWS, LEVEL_META } from './levelB-2.level.ts'
import { TEST_B_2_SPEC } from './test/test-b-2.spec.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

export const LEVEL_B_2_SPEC: LevelSpec = {
  ...TEST_B_2_SPEC,
  id: 'B-2',
  name: 'THE SLEEPING FOUNTAIN',
  rows: LEVEL_B_2_ROWS,
  rules: profileRules(LEVEL_META),
}
