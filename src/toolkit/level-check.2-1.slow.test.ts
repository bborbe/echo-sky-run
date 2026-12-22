/** The full level check of the shipped 2-1. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_2_1_SPEC } from '../levels/level2-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 2-1, the shipped Running the Pier', () => {
  it('passes: finds the ship and all three rides with the Echo, and each ride leaves time on it', () => {
    const report = levelCheck(LEVEL_2_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Without the Echo the search runs into its cap. `level2-1.test.ts` and `level2-1.toolkit.test.ts` measure
      // that no jump crosses any of the three.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "dry-dock" with Echo': 'pass',
      'beat "dry-dock" without Echo': 'unverified',
      'beat "first-water" with Echo': 'pass',
      'beat "first-water" without Echo': 'unverified',
      'beat "the-moment" with Echo': 'pass',
      'beat "the-moment" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.ok).toBe(true)
  })
})
