/** The full level check of the shipped 1-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_SPEC } from '../levels/level1-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-1, the shipped First Flight', () => {
  it('passes, records the no-Echo expert route as listed, and claims no margin it did not measure', () => {
    const report = levelCheck(LEVEL_1_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: reachable)': 'pass',
      'forbidden "expert-roof-without-echo" (expect found)': 'pass',
      // The search finds no clear with an Echo inside its cap. The margins of the level's own route are
      // read in `level1-1.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.ok).toBe(true)
  })
})
