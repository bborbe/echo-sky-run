// B-2's stored fine no-Echo results: the checksum of the level's rows and machine fields (the fast
// test fails when the room changes, so whoever changes it runs `npm run no-echo-fine` again and
// stores the new results), and the stored verdicts themselves: every step small and Super empties
// its frontier, nothing found (step 6 Super too, whose full search is the stored one: the nightly
// keeps only small and the seeded runs with the Dream-Eater alive), and step 6 from the water right
// of the stone finds its way back to the bank from each start. See test-b-2-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { LEVEL_META, LEVEL_ROWS } from './test-b-2.level.ts'
import {
  BACK_RESULTS,
  BACK_VERDICT,
  FINE_CHECKSUM,
  FINE_RESULTS,
  FINE_VERDICT,
  STEP6_SUPER_COARSE,
  fineChecksum,
} from './test-b-2-no-echo-fine.ts'

describe('B-2 fine no-Echo search: stored results and the level checksum', () => {
  it('the level rows and machine fields are the ones the fine search was run on', () => {
    const now = fineChecksum(LEVEL_ROWS, LEVEL_META)
    expect(
      now,
      `the room changed since the fine search: stored checksum ${FINE_CHECKSUM}, present ${now} — run \`npm run no-echo-fine -- <step> <small|super>\` for every step and size and store the results in test-b-2-no-echo-fine.ts`,
    ).toBe(FINE_CHECKSUM)
  })

  it('every step, small and Super, is stored: frontier empty, nothing found', () => {
    for (let room = 0; room < 7; room++) {
      for (const size of ['small', 'Super']) {
        const key = `step ${room + 1} ${size}`
        const r = FINE_RESULTS[key]
        expect(r, `${key}: stored`).toBeDefined()
        expect(r!.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
        expect(r!.states, `${key}: states`).toBeGreaterThan(0)
        expect(r!.holds, `${key}: the fine move lengths`).toBe('1, 2, 6')
      }
    }
    expect(STEP6_SUPER_COARSE.verdict).toBe(FINE_VERDICT)
    expect(STEP6_SUPER_COARSE.holds).toBe('6')
  })

  it('step 6 from the water right of the stone: each start, small and Super, is stored as a way back to the bank', () => {
    for (const col of ['157.2', '160', '162', '165']) {
      for (const size of ['small', 'Super']) {
        const key = `col ${col} ${size}`
        const r = BACK_RESULTS[key]
        expect(r, `${key}: stored`).toBeDefined()
        expect(r!.verdict, `${key}: verdict`).toBe(BACK_VERDICT)
        expect(r!.states, `${key}: states`).toBeGreaterThan(0)
      }
    }
  })
})
