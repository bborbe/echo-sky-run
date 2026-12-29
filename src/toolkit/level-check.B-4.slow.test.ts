/** The level check of B-4 "The Thirteenth Hour" as the live level B-4 (its accepted room `test-b-4`). Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_B_4_SPEC } from '../levels/levelB-4.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check B-4, The Thirteenth Hour', () => {
  // Decided: the structure, and that the goal is reachable with the Echo — the room's own scripted route,
  // replayed, reaches the bell in 2376 f. Unverified: the rest, exactly as on the room `test-b-4`. The
  // check plays the map without its enemies; the room's blades put every search at its deaths cap before
  // deciding. That no step can be left without its Echo is searched on the populated room in
  // `levels/test/test-b-4-no-echo-step-{2,3,4,5}.slow.test.ts`, `test-b-4-no-echo.slow.test.ts` and
  // `test-b-4-windows.slow.test.ts`.
  it('finds nothing wrong, decides the structure and the Echo reach, and leaves the capped searches unverified', () => {
    const report = levelCheck(LEVEL_B_4_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_B_4_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
