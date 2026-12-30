/**
 * The `make level-check LEVEL=<id>` entry point.
 *
 *   node --experimental-strip-types src/toolkit/level-check-cli.ts 1-2
 *
 * Prints one report for the level and exits non-zero when any check failed. `unverified` lines do not
 * fail the run — they say the search could not decide, which is a different thing from a defect.
 */

import { LEVEL_1_1_SPEC } from '../levels/level1-1.spec.ts'
import { LEVEL_1_2_SPEC } from '../levels/level1-2.spec.ts'
import { LEVEL_1_3_SPEC } from '../levels/level1-3.spec.ts'
import { LEVEL_1_4_SPEC } from '../levels/level1-4.spec.ts'
import { LEVEL_2_1_SPEC } from '../levels/level2-1.spec.ts'
import { LEVEL_2_2_SPEC } from '../levels/level2-2.spec.ts'
import { LEVEL_2_3_SPEC } from '../levels/level2-3.spec.ts'
import { LEVEL_3_1_SPEC } from '../levels/level3-1.spec.ts'
import { LEVEL_3_2_SPEC } from '../levels/level3-2.spec.ts'
import { LEVEL_3_3_SPEC } from '../levels/level3-3.spec.ts'
import { LEVEL_3_4_SPEC } from '../levels/level3-4.spec.ts'
import { LEVEL_4_1_SPEC } from '../levels/level4-1.spec.ts'
import { LEVEL_4_2_SPEC } from '../levels/level4-2.spec.ts'
import { LEVEL_4_3_SPEC } from '../levels/level4-3.spec.ts'
import { LEVEL_4_4_SPEC } from '../levels/level4-4.spec.ts'
import { LEVEL_5_1_SPEC } from '../levels/level5-1.spec.ts'
import { LEVEL_5_2_SPEC } from '../levels/level5-2.spec.ts'
import { LEVEL_5_3_SPEC } from '../levels/level5-3.spec.ts'
import { LEVEL_B_1_SPEC } from '../levels/levelB-1.spec.ts'
import { LEVEL_B_2_SPEC } from '../levels/levelB-2.spec.ts'
import { LEVEL_B_3_SPEC } from '../levels/levelB-3.spec.ts'
import { LEVEL_B_4_SPEC } from '../levels/levelB-4.spec.ts'
import { TEST_B_1_SPEC } from '../levels/test/test-b-1.spec.ts'
import { TEST_B_2_SPEC } from '../levels/test/test-b-2.spec.ts'
import { TEST_B_3_SPEC } from '../levels/test/test-b-3.spec.ts'
import { TEST_B_4_SPEC } from '../levels/test/test-b-4.spec.ts'
import { levelCheck, renderReport, renderWorldRule } from './level-check.ts'
import type { LevelSpec } from './level-spec.ts'

/** Every level that carries a spec, in catalogue order. */
export const LEVEL_SPECS: readonly LevelSpec[] = [
  LEVEL_1_1_SPEC, LEVEL_1_2_SPEC, LEVEL_1_3_SPEC, LEVEL_1_4_SPEC,
  LEVEL_2_1_SPEC, LEVEL_2_2_SPEC, LEVEL_2_3_SPEC,
  LEVEL_3_1_SPEC, LEVEL_3_2_SPEC, LEVEL_3_3_SPEC, LEVEL_3_4_SPEC,
  LEVEL_4_1_SPEC, LEVEL_4_2_SPEC, LEVEL_4_3_SPEC, LEVEL_4_4_SPEC,
  LEVEL_5_1_SPEC, LEVEL_5_2_SPEC, LEVEL_5_3_SPEC,
]

/** The bonus world's live levels B-1 to B-4: their specs are the accepted rooms' own, under the level's id. */
export const BONUS_LEVEL_SPECS: readonly LevelSpec[] = [LEVEL_B_1_SPEC, LEVEL_B_2_SPEC, LEVEL_B_3_SPEC, LEVEL_B_4_SPEC]

/** The test rooms that carry a spec, outside the catalogue. */
export const TEST_ROOM_SPECS: readonly LevelSpec[] = [TEST_B_1_SPEC, TEST_B_2_SPEC, TEST_B_3_SPEC, TEST_B_4_SPEC]

const ALL_SPECS: readonly LevelSpec[] = [...LEVEL_SPECS, ...BONUS_LEVEL_SPECS, ...TEST_ROOM_SPECS]

const id = process.argv[2]
if (id === undefined || id === '') {
  process.stderr.write('usage: level-check <level-id>\n')
  process.exit(2)
}

const spec = ALL_SPECS.find((candidate) => candidate.id === id)
if (spec === undefined) {
  process.stderr.write(`no spec for level ${id}; known: ${ALL_SPECS.map((s) => s.id).join(', ')}\n`)
  process.exit(2)
}

const report = levelCheck(spec)
process.stdout.write(`${renderReport(report, spec)}\n`)

const index = LEVEL_SPECS.indexOf(spec)
if (index > 0) {
  process.stdout.write(`\n${renderWorldRule(LEVEL_SPECS[index - 1], spec)}\n`)
}

process.exit(report.ok ? 0 : 1)
