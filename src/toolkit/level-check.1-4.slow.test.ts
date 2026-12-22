/** The full level check of the shipped 1-4. Slow by design: it runs the level's space to its caps. */
import { describe, expect, it } from 'vitest'
import { LEVEL_1_4_SPEC } from '../levels/level1-4.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 1-4, the shipped Red Mill', () => {
  it('passes: finished by its own route, and sealed without the Echo', () => {
    const report = levelCheck(LEVEL_1_4_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'pass',
      // The search finds no way with an Echo inside its cap. The route above goes through the gate, and the
      // time left on its Echoes is read in `level1-4.toolkit.test.ts`.
      'beat "mill-gate" with Echo': 'unverified',
      'beat "mill-gate" without Echo': 'pass',
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(true)
  })
})
