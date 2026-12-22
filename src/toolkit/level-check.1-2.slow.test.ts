/** The full level check of the shipped 1-2. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_SPEC } from '../levels/level1-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-2, the shipped Millrace', () => {
  it('passes: finished by its own route, sealed without the Echo, and one listed way round the first gate', () => {
    const report = levelCheck(LEVEL_1_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'pass',
      // The search finds no way to either with an Echo inside its cap. The route above goes through both.
      'beat "cellar-gate" with Echo': 'unverified',
      'beat "cellar-gate" without Echo': 'pass',
      'beat "big-sluice" with Echo': 'unverified',
      'beat "big-sluice" without Echo': 'pass',
      'forbidden "sprint-over-the-first-gate" (expect found)': 'pass',
      // The margins at each gate are read in `level1-2.toolkit.test.ts`.
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  })
})
