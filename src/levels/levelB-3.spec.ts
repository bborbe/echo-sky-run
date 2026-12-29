/**
 * Level B-3 "The Clockmaker's Yard" — its declarative spec, read by `make level-check`.
 *
 * It is the accepted room's own spec (`test/test-b-3.spec.ts`) under the level's id and rows, with the
 * level's own metadata rules: the beats, the difficulty estimates and the no-Echo notes are the room's
 * and stand there.
 */
import { profileRules } from './level-rules.ts'
import { LEVEL_B_3_ROWS, LEVEL_META } from './levelB-3.level.ts'
import { TEST_B_3_SPEC } from './test/test-b-3.spec.ts'
import type { LevelSpec } from '../toolkit/level-spec.ts'

export const LEVEL_B_3_SPEC: LevelSpec = {
  ...TEST_B_3_SPEC,
  id: 'B-3',
  name: "THE CLOCKMAKER'S YARD",
  rows: LEVEL_B_3_ROWS,
  rules: profileRules(LEVEL_META),
}
