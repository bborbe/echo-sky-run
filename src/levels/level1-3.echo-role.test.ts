/**
 * The Echo's role on 1-3, as the operator reworded it on 2026-12-02: a main-path FOOTHOLD, not a
 * gate — "1-3 the Echo as a main-path foothold with the switch demoted to a secret".
 *
 * The producer is the first lift: the level must clear with the Echo key never pressed (the
 * mid-height ledge is the plain-jump route), and it must also clear with the Echo placed in the pit
 * (the one-hop line). A level that quietly re-gates the lift on the Echo fails the first case.
 *
 * The windmill prop is stripped for the search only. The solver cannot model frame-dependent prop
 * geometry, and the windmill stands on the balcony at col 136 — far from the lift at cols 84-112 —
 * so removing it cannot manufacture the lift route.
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { LEVEL_1_3_ECHO_X, LEVEL_1_3_FIRST_LIFT, LEVEL_ROWS } from './level1-3.level.ts'
import { LEVEL_1_3_PROFILE, level13FastRouteSprintAt, runLevel13FastRoute } from './level1-3.route.ts'
import { solve, type ReachTarget } from '../toolkit/reachability.ts'

/** The fork landing the lift climbs to: the 26-column terrace at the first lift's landing row. */
const LIFT_LANDING: ReachTarget = {
  kind: 'rect',
  x: LEVEL_1_3_FIRST_LIFT.landingCol * TILE,
  y: LEVEL_1_3_FIRST_LIFT.landingRow * TILE,
  w: 26 * TILE,
  h: 3 * TILE,
}

const ROWS_WITHOUT_WINDMILL = LEVEL_ROWS.map((row) => row.replaceAll('m', '.'))

describe('level 1-3 — the Echo is a foothold, not a gate', () => {
  it('clears the first lift with the Echo key never pressed', () => {
    const result = solve({ rows: ROWS_WITHOUT_WINDMILL, target: LIFT_LANDING, echo: false, strip: true })
    expect(result.verdict).toBe('reachable')
  })

  it('also clears the first lift on the Echo line', () => {
    const result = solve({ rows: ROWS_WITHOUT_WINDMILL, target: LIFT_LANDING, echo: true, strip: true })
    expect(result.verdict).toBe('reachable')
  })

  it('depends on WHERE the Echo is placed: the same route dies with the placement moved out of its window', () => {
    // The pinned placement is the measured one; the control moves it 32 px right, where the Echo
    // lands past the ledge and the second hop cannot use it. Measured sweep: +16 px and beyond dies
    // at frame 938 with no Echo placed, -16 px clears, so the window is narrow and real.
    const shifted = LEVEL_1_3_ECHO_X + 32
    const misplaced = {
      ...LEVEL_1_3_PROFILE,
      echoAtX: shifted,
      echoPlacements: { sprint: [shifted], noSprint: [shifted] },
    }
    expect(runLevel13FastRoute().won).toBe(true)
    const control = runAutopilot(misplaced, { sprintPlan: level13FastRouteSprintAt })
    expect(control.won).toBe(false)
  })
})
