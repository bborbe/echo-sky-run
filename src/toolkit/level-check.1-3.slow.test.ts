/** The full level check of the shipped 1-3. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_3_SPEC } from '../levels/level1-3.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-3, the shipped Rooftop Ruse', () => {
  it('passes: finished by its own route, needs the Echo, and claims nothing its search did not settle', () => {
    const report = levelCheck(LEVEL_1_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Its cap is reached here; `level1-3.search.slow.test.ts` searches the guarded roof alone, to the end.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'forbidden "sprint-onto-the-glasshouse" (expect found)': 'pass',
      // The search has no clear with an Echo to measure. The margins of the level's own route are read in
      // `level1-3.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.ok).toBe(true)
  })
})
