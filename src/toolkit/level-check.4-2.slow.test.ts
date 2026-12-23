/** The full level check of 4-2. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_4_2_SPEC } from '../levels/level4-2.spec.ts'
import { levelCheck } from './level-check.ts'

const MARGIN = 'Echo timing margin (check M)'

describe('level-check 4-2, The Spillway', () => {
  // Unverified, nearly all of it: every search but the one to the first wall stops at its cap. What must not be
  // possible is searched with key presses in `levels/test/test-4-2.slow.test.ts`, on the same map.
  it('finds nothing wrong but one margin it reads off a path nobody plays', () => {
    const report = levelCheck(LEVEL_4_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_4_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, id === 'first-wall' ? 'pass' : 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      // It says nothing about the level, and the water has no part in it. On its way to the first wall the search leaves
      // a spare Echo in the air over the dry bank, at column 22.7, four tiles before the stream. That one never moves,
      // he hops on it until it is gone, and it counts as an Echo that ran out: 0 %. The Echo he gets up the wall from,
      // at column 39.7, has 93 % left. The Echoes of the level's own route are measured in `level4-2.toolkit.test.ts` (M).
      [MARGIN]: 'fail',
    })
    // The spare one and the one he uses: if this changes, the reason above is another one.
    expect(report.lines.find((line) => line.check === MARGIN)?.detail).toMatch(/beat first-wall, 2 Echoes: f313→f673 0%, f657→f673 93%/)
  })
})
