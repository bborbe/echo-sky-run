/** The full level check of the shipped 1-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_1_SPEC } from '../levels/level1-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-1, the shipped First Flight', () => {
  it('passes with its own route, needs the Echo, and claims nothing its search did not settle', () => {
    const report = levelCheck(LEVEL_1_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "the-well" with Echo': 'pass',
      // Its cap is reached here; `level1-1.well.slow.test.ts` searches the well alone, to the end.
      'beat "the-well" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.ok).toBe(true)
  })
})
