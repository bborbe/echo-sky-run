/** The full level check of 4-2. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_4_2_SPEC } from '../levels/level4-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 4-2, The Spillway', () => {
  // Unverified, all of it but the route: every search stops at its cap, and check M reads a search's own clear on a
  // level with a plain Echo. What must not be possible is searched with key presses in
  // `levels/test/test-4-2.slow.test.ts`, on the same map, and the margins are read off the routes in `level4-2.toolkit.test.ts`.
  it('finds nothing wrong, and claims no more than its own route proves', () => {
    const report = levelCheck(LEVEL_4_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_4_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
    expect(report.ok).toBe(true)
  })
})
