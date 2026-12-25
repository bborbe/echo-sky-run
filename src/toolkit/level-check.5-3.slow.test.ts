/** The full level check of 5-3. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_5_3_SPEC } from '../levels/level5-3.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 5-3, The Pendulum', () => {
  // The structure and the goal's reachability pass; the beats and check M stay unverified. The check plays the map
  // without its enemies, and here the pendulums, the Royal Chasers, the glow-bats and the glow seed are the mechanism
  // of every room: the route in `levels/level5-3.test.ts` and the no-shortcut searches in
  // `levels/test/test-5-3-shortcut.slow.test.ts` and `levels/test/test-5-3.slow.test.ts` are the level's own proofs.
  it('finds nothing wrong, claims the structure and the goal’s reachability, and leaves the beats unverified', () => {
    const report = levelCheck(LEVEL_5_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_5_3_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
