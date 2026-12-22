/** The full level check of the secret 1-S. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_S_SPEC } from '../levels/level1-S.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-S, the secret Relic Vault', () => {
  it('passes: finished with one Echo a gap and time to spare, and no way without the Echo found', () => {
    const report = levelCheck(LEVEL_1_S_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Sixty tiles of flat floor before the first gap fill the search's cap: it finds no way without the
      // Echo, and does not run out of ways to try either, so it claims no seal.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'forbidden "cross-first-gap-without-echo" (expect blocked)': 'unverified',
      'forbidden "reach-goal-without-echo" (expect blocked)': 'unverified',
      // Capped as well. The clear above goes over both bridges.
      'beat "first-bridge" with Echo': 'unverified',
      'beat "first-bridge" without Echo': 'unverified',
      'beat "second-bridge" with Echo': 'unverified',
      'beat "second-bridge" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    const margin = report.lines.find((line) => line.check === 'Echo timing margin (check M)')
    expect(margin?.detail).toContain('84% of 360 f')
    expect(margin?.detail).toContain('goal, 2 Echoes')
    expect(report.ok).toBe(true)
  })
})
