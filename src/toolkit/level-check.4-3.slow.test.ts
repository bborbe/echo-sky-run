/** The full level check of 4-3. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_4_3_SPEC } from '../levels/level4-3.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 4-3, Assembly Required', () => {
  // Unverified, all but the route: every search stops at its cap, because each frame of a wait for a saw or the lift is a
  // state of its own. That the goal needs an Echo is proven on the map (`levels/level4-3.test.ts`); that the slit and the
  // last wall need one is searched with key presses on the same map (`levels/test/test-4-3.slow.test.ts`).
  it('finds nothing wrong, and proves the route', () => {
    const report = levelCheck(LEVEL_4_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_4_3_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
