/** The full level check of the shipped 2-3. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_2_3_SPEC } from '../levels/level2-3.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 2-3, the shipped Hook and Sail', () => {
  it('passes: the search itself climbs to the goal with the Echo, and finds no way without one under its cap', () => {
    const report = levelCheck(LEVEL_2_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Not found, and not proved: both searches stop at the cap. The sweep of every launch off the quay, which
      // catches the rigging when it hangs nearer, is in `level2-3.toolkit.test.ts`, the search with the gulls in place in `test/test-2-3.slow.test.ts`.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "the-moment" with Echo': 'pass',
      'beat "the-moment" without Echo': 'unverified',
      'Echo timing margin (check M)': 'pass',
    })
    expect(report.ok).toBe(true)
  })
})
