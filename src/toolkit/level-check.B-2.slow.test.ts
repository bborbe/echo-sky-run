/** The level check of B-2 "The Sleeping Fountain" as the live level B-2 (its accepted room `test-b-2`). Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_B_2_SPEC } from '../levels/levelB-2.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check B-2, The Sleeping Fountain', () => {
  // Decided: the structure, and that the goal is reachable with the Echo — the room's own scripted route,
  // replayed, reaches the bell in 2668 f. Unverified: the rest, exactly as on the room `test-b-2`. The
  // check plays the map without its Dream-Eater, and the Echo Goggles' two-lamp crossings put every
  // search at its cap before deciding. That no step can be left without its Echo is searched on the
  // populated room in `levels/test/test-b-2-no-echo-step-*.slow.test.ts`,
  // `test-b-2-no-echo.slow.test.ts` and `test-b-2-step6-back.slow.test.ts`.
  it('finds nothing wrong, decides the structure and the Echo reach, and leaves the capped searches unverified', () => {
    const report = levelCheck(LEVEL_B_2_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_B_2_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
