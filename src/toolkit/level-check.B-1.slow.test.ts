/** The level check of B-1 "The Bell Stair" as the live level B-1 (its accepted room `test-b-1`). Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_B_1_SPEC } from '../levels/levelB-1.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check B-1, The Bell Stair', () => {
  // Unverified, all but the structure, exactly as on the room `test-b-1`: the check plays the map without
  // its enemies, and here they are the mechanism — the Royal Beetles press the glass-case plates, the
  // Royal Chasers close steps 2 and 5's lanes and the Dream-Eaters hold the troughs, so on the check's
  // map the searches hit their cap before deciding. That the bell can be reached is proven by the
  // designer route on the real room (`levels/test/test-b-1.toolkit.test.ts`); that no step can be left
  // without its Echo is searched on the populated room in `levels/test/test-b-1-no-echo-step-*.slow.test.ts`,
  // `test-b-1-chaser.slow.test.ts` and `test-b-1-never-stuck.slow.test.ts`.
  it('finds nothing wrong, and claims only the structure', () => {
    const report = levelCheck(LEVEL_B_1_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'unverified',
      'no-Echo goal (spec: unreachable)': 'unverified',
      ...Object.fromEntries(LEVEL_B_1_SPEC.beats.flatMap(({ id }) => [[`beat "${id}" with Echo`, 'unverified'], [`beat "${id}" without Echo`, 'unverified']])),
      'Echo timing margin (check M)': 'unverified',
    })
  })
})
