/** The full level check of the shipped 2-2. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_2_2_SPEC } from '../levels/level2-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 2-2, the shipped Heavy Lifting', () => {
  it('passes: finished by its own route, with its Echoes timed and its beats unverified under the deaths cap', () => {
    const report = levelCheck(LEVEL_2_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // The search hits its cap on the level's cargo and called lifts; the route above reaches the goal.
      // The beats and the no-Echo goal stop at the deaths cap: a dropped death on the open water carries
      // state that survives the respawn, which the search does not follow. `level2-2.test.ts` and
      // `level2-2.toolkit.test.ts` measure the two Echo gaps and the moment instead.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "the-switch" with Echo': 'unverified',
      'beat "the-switch" without Echo': 'unverified',
      'beat "the-practice-ride" with Echo': 'unverified',
      'beat "the-practice-ride" without Echo': 'unverified',
      'beat "the-moment" with Echo': 'unverified',
      'beat "the-moment" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  })
})
