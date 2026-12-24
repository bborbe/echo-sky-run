/** The full level check of 5-1. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_5_1_SPEC } from '../levels/level5-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 5-1, Borrowed Time', () => {
  // Unverified, all but the structure. The check plays the map without its enemies, and here they are the mechanism:
  // the Royal Beetle presses room 4's switch and the turtle's shell clears room 6, so on the check's map not even the
  // level's own route gets to the goal, and every search stops at its cap. That the goal can be reached is proven by
  // the route on the real map (`levels/level5-1.test.ts`); that no room can be left without its ghost is searched
  // there too, with random keys (`levels/test/test-5-1-long.slow.test.ts`).
  it('finds nothing wrong, and claims only the structure', () => {
    const report = levelCheck(LEVEL_5_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'unverified',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_5_1_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
