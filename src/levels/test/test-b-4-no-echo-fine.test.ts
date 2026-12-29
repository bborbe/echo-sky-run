// B-4's stored fine no-Echo results: the checksum of the level's rows and machine fields (the fast
// test fails when the room changes, so whoever changes it runs `npm run no-echo-fine-b4` again and
// stores the new results), and the stored verdicts themselves: steps 2, 3, 4 and 5, small and Super,
// each empties its frontier, nothing found. See test-b-4-no-echo-fine.ts.

import { describe, expect, it } from 'vitest'
import { LEVEL_META, LEVEL_ROWS } from './test-b-4.level.ts'
import { FINE_CAP_RESULTS, FINE_CHECKSUM, FINE_RESULTS, FINE_VERDICT, NIGHTLY_STORED, fineChecksum } from './test-b-4-no-echo-fine.ts'

describe('B-4 fine no-Echo search: stored results and the level checksum', () => {
  it('the level rows and machine fields are the ones the fine search was run on', () => {
    const now = fineChecksum(LEVEL_ROWS, LEVEL_META)
    expect(
      now,
      `the room changed since the fine search: stored checksum ${FINE_CHECKSUM}, present ${now} — run \`npm run no-echo-fine-b4 -- <2..5> <small|super>\` for every step and size and store the results in test-b-4-no-echo-fine.ts`,
    ).toBe(FINE_CHECKSUM)
  })

  it('steps 2..5, small and Super, are stored: frontier empty, nothing found (step 2 Super passes the fine cap and stores its 6-frame proof)', () => {
    for (const step of [2, 3, 4, 5]) {
      for (const size of ['small', 'Super']) {
        const key = `step ${step} ${size}`
        if (key === 'step 2 Super') {
          const cap = FINE_CAP_RESULTS[key]
          expect(cap, `${key}: the fine cap result`).toBeDefined()
          expect(cap!.states, `${key}: states at the cap`).toBeGreaterThan(2_000_000)
          expect(cap!.verdict, `${key}: unfinished at the cap`).toMatch(/cap/)
          expect(cap!.holds).toBe('1, 2, 6')
          continue
        }
        const r = FINE_RESULTS[key]
        expect(r, `${key}: stored`).toBeDefined()
        expect(r!.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
        expect(r!.states, `${key}: states`).toBeGreaterThan(0)
        expect(r!.holds, `${key}: the fine move lengths`).toBe('1, 2, 6')
      }
    }
  })

  it('steps 2, 4 and 5 Super with the nightly 6-frame search are stored too (too big for the nightly)', () => {
    for (const key of ['step 2 Super', 'step 4 Super', 'step 5 Super']) {
      const r = NIGHTLY_STORED[key]
      expect(r, `${key}: stored`).toBeDefined()
      expect(r!.verdict, `${key}: verdict`).toBe(FINE_VERDICT)
      expect(r!.states, `${key}: states`).toBeGreaterThan(0)
      expect(r!.holds, `${key}: the coarser nightly move length`).toBe('6')
    }
  })
})
