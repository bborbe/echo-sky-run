import { describe, expect, it } from 'vitest'
import { medalTimesFor } from './medal-times.ts'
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
import { LEVEL_B_1_MEDAL_TIMES } from './levelB-1.times.ts'
import { LEVEL_B_2_MEDAL_TIMES } from './levelB-2.times.ts'
import { LEVEL_B_3_MEDAL_TIMES } from './levelB-3.times.ts'
import { LEVEL_B_4_MEDAL_TIMES } from './levelB-4.times.ts'
import { TEST_B_1_MEDAL_TIMES } from './test/test-b-1.times.ts'
import { TEST_B_2_MEDAL_TIMES } from './test/test-b-2.times.ts'
import { TEST_B_3_MEDAL_TIMES } from './test/test-b-3.times.ts'
import { TEST_B_4_MEDAL_TIMES } from './test/test-b-4.times.ts'

// The results screen asks this list. A level missing in it shows no medal line, and no other test notices.
describe('the medal table the results screen reads', () => {
  it.each([
    ['3-1', LEVEL_3_1_MEDAL_TIMES],
    ['3-2', LEVEL_3_2_MEDAL_TIMES],
    ['3-3', LEVEL_3_3_MEDAL_TIMES],
    ['3-4', LEVEL_3_4_MEDAL_TIMES],
    ['4-1', LEVEL_4_1_MEDAL_TIMES],
    ['4-2', LEVEL_4_2_MEDAL_TIMES],
    ['4-3', LEVEL_4_3_MEDAL_TIMES],
    ['4-4', LEVEL_4_4_MEDAL_TIMES],
    ['5-1', LEVEL_5_1_MEDAL_TIMES],
    ['5-2', LEVEL_5_2_MEDAL_TIMES],
    ['5-3', LEVEL_5_3_MEDAL_TIMES],
    ['B-1', LEVEL_B_1_MEDAL_TIMES],
    ['B-2', LEVEL_B_2_MEDAL_TIMES],
    ['B-3', LEVEL_B_3_MEDAL_TIMES],
    ['B-4', LEVEL_B_4_MEDAL_TIMES],
    ['test-b-1', TEST_B_1_MEDAL_TIMES],
    ['test-b-2', TEST_B_2_MEDAL_TIMES],
    ['test-b-3', TEST_B_3_MEDAL_TIMES],
    ['test-b-4', TEST_B_4_MEDAL_TIMES],
  ])('has the times of %s', (id, times) => {
    expect(medalTimesFor(id)).toBe(times)
  })

  it('answers null for a level without calibrated times', () => {
    expect(medalTimesFor('no-such-level')).toBeNull()
  })
})
