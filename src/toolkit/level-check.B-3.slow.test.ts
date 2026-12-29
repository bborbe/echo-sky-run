/** The level check of B-3 "The Clockmaker's Yard" as the live level B-3 (its accepted room `test-b-3`). Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_B_3_SPEC } from '../levels/levelB-3.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check B-3, The Clockmaker’s Yard', () => {
  // Decided: the structure, that the goal is reachable with the Echo — the room's own scripted route,
  // replayed, reaches the bell in 2120 f — and check M: the route's own Echo timing leaves 31 % of the
  // Goggles' 360 f at the end of its tightest Echo-dependent sequence (floor 20 %; step 3's running Echo
  // f821→f1071; 5 Echoes hold a switch and are timed at their gates). Unverified: the rest, exactly as on
  // the room `test-b-3`. The check plays the map without its Dream-Eater; the room's Echo-gated crossings
  // put every search at its states cap before deciding. That no step can be left without its Echo is
  // searched on the populated room in `levels/test/test-b-3-no-echo-step-{2,5,6}-*.slow.test.ts`,
  // `test-b-3-no-echo.slow.test.ts` and the fine search in `test-b-3-no-echo-fine.ts`.
  it('finds nothing wrong, decides the structure, the Echo reach and check M, and leaves the capped searches unverified', () => {
    const report = levelCheck(LEVEL_B_3_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_B_3_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'pass',
    })
  })
})
