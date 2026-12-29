/**
 * Level B-4 "The Thirteenth Hour" — its declarative spec, read by `make level-check`.
 *
 * It is the accepted room's own spec (`test/test-b-4.spec.ts`) under the level's id and rows, with the
 * level's own metadata rules: the beats, the difficulty estimates and the no-Echo notes are the room's
 * and stand there.
 */
import { profileRules } from './level-rules.ts'
import { LEVEL_B_4_ROWS, LEVEL_META } from './levelB-4.level.ts'
import { TEST_B_4_SPEC } from './test/test-b-4.spec.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

export const LEVEL_B_4_SPEC: LevelSpec = {
  ...TEST_B_4_SPEC,
  id: 'B-4',
  name: 'THE THIRTEENTH HOUR',
  rows: LEVEL_B_4_ROWS,
  rules: profileRules(LEVEL_META),
}
