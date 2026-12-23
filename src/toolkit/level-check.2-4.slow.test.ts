/** The full level check of the shipped 2-4. Slow by design: it runs the level's space to the spec's cap. */
import { describe, expect, it } from 'vitest'
import { LEVEL_2_4_SPEC } from '../levels/level2-4.spec.ts'
import { levelCheck } from './level-check.ts'

describe('level-check 2-4, the shipped Last Departure', () => {
  it('passes every line but the Echo timing margin, which reads none on the two Echoes that land on a ship', () => {
    const report = levelCheck(LEVEL_2_4_SPEC)
    const status = Object.fromEntries(report.lines.map((line) => [line.check, line.status]))
    expect(status, JSON.stringify(report.lines, null, 1)).toEqual({
      structure: 'pass',
      'reachable (goal, Echo)': 'pass',
      // Not found, and not proved: every search stops at the cap, or at the deaths cap on the no-Echo side,
      // exactly as on 2-2. `level2-4.toolkit.test.ts` sweeps the three pits without the Echo and the
      // level's own tests measure the moment with its enemies in place.
      'no-Echo goal (spec: unreachable)': 'unverified',
      'beat "the-gate" with Echo': 'unverified',
      'beat "the-gate" without Echo': 'unverified',
      'beat "the-way-out" with Echo': 'unverified',
      'beat "the-way-out" without Echo': 'unverified',
      'beat "the-last-departure" with Echo': 'unverified',
      'beat "the-last-departure" without Echo': 'unverified',
      // A FINDING, and the check is not loosened: the tender's Echo and the last departure's Echo end their
      // sequence on a ship's deck, which check M counts as a platform, so it reads them to the pier and the
      // quay — 313 and 364 frames after placement — and finds no life left. 2-3's moment Echo ends in the
      // ship's rigging, a net, which counts as ground, and read 20–60 %. The Echoes here that end on ground
      // read 34 % and 59 %. See `level2-4.toolkit.test.ts`.
      'Echo timing margin (check M)': 'fail',
    })
    expect(report.lines[1]!.detail).toContain('scripted route')
    expect(report.ok).toBe(false)
  })
})
