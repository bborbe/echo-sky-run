/**
 * The level toolkit, applied to level 2-2 — the wall-stop teach. The level's own invariant (nothing in
 * it can kill Pip) is a property of the rows; this file is the run-level gate.
 *
 * The requirement here is not a gap: the level has no pit and no survivable beat to declare. It is a
 * **height** only a parked Echo reaches, so the no-Echo proof is the same run with no Echo at all.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_2_2_ECHO_AT_X, LEVEL_2_2_ECHO_AT_Y, LEVEL_2_2_ROWS } from './level2-2.level.ts'
import { runAutopilot } from '../toolkit/autopilot.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { type LevelToolkitProfile } from '../toolkit/level.ts'

const LEVEL: LevelToolkitProfile = {
  id: '2-2',
  rows: LEVEL_2_2_ROWS,
  echoAtX: LEVEL_2_2_ECHO_AT_X,
  echoAtY: LEVEL_2_2_ECHO_AT_Y,
}

describe('level 2-2 passes the level toolkit', () => {
  it('is cleared by the autopilot, with no deaths', () => {
    const run = runAutopilot(LEVEL)
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(1)
  })

  it('cannot be finished without the momentum Echo', () => {
    const withoutEcho = runAutopilot(LEVEL, { echoAtX: null })
    expect(withoutEcho.won).toBe(false)
  })

  it('reports the checkpoint check as n/r, because its route needs the Echo', () => {
    // The checkpoint walk drives a casual route with no Echo. This level cannot be finished that way —
    // the ledge needs the parked Echo — so the report is `applicable: false` by its own rule ("a route
    // that never finishes cannot be judged"), never a guessed pass. Recording the n/r here is the
    // honest form: SC5's checkpoint clause is unscoreable for this level by this tool, and 2-2 has no
    // checkpoint tile to space anyway.
    const report = checkpointReport(LEVEL)
    expect(report.applicable).toBe(false)
    expect(report.passes).toBe(false)
  })
})
