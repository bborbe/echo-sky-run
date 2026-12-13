/**
 * The level toolkit, applied to level 2-1. Same checks the 1-1 template runs, narrowed to the ones
 * this level's design can answer: the autopilot clears it, the gap cannot be crossed without the
 * momentum Echo, and every respawn gap is within the 45 s bar.
 *
 * The gap here is a **survivable** beat — a floor under it, so a missed jump costs a retry rather than
 * a life — which the goal's no-fail rule requires and `echoBeats` cannot derive. The level declares
 * it; this file is where the declaration is held to its promise.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_2_1_ECHO_AT_X, LEVEL_2_1_GAP, LEVEL_2_1_ROWS, LEVEL_2_1_SURVIVABLE_BEAT } from './level2-1.level.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { autopilotDecision, runAutopilot } from '../toolkit/autopilot.ts'
import { checkpointReport } from '../toolkit/checkpoints.ts'
import { beatsFor, floorTop, profileMap, type LevelToolkitProfile } from '../toolkit/level.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'

const LEVEL: LevelToolkitProfile = {
  id: '2-1',
  rows: LEVEL_2_1_ROWS,
  echoAtX: LEVEL_2_1_ECHO_AT_X,
  survivableBeats: [LEVEL_2_1_SURVIVABLE_BEAT],
}

const MAP = profileMap(LEVEL)

describe('level 2-1 passes the level toolkit', () => {
  it('is cleared by the autopilot, with no deaths', () => {
    const run = runAutopilot(LEVEL)
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBe(1)
  })

  it('has exactly one beat, and it is the gap the level was built around', () => {
    const beats = beatsFor(LEVEL)
    expect(beats).toHaveLength(1)
    expect(beats[0].firstCol).toBe(LEVEL_2_1_GAP.firstCol)
    expect(beats[0].lastCol).toBe(LEVEL_2_1_GAP.lastCol)
  })

  it('cannot be crossed without the momentum Echo, from any launch state', () => {
    const beats = beatsFor(LEVEL)
    expect(beats.length).toBeGreaterThan(0)

    for (const beat of beats) {
      // The far lip's own level: a launch that drops into the gap and walks along the lower tier is
      // not a crossing, and without this the sweep counts every such run as one.
      const atTopPx = floorTop(MAP, beat.lastCol + 1)
      const sweep = sweepNoEcho(MAP, beat, undefined, atTopPx)
      expect(sweep.attempts).toBeGreaterThan(1000)
      expect(sweep.clears).toEqual([])
    }
    // The launch space is enumerated in full, which takes seconds: a 5 s default reports the sweep's
    // size as a failure rather than its result.
  }, 60_000)

  it('passes the checkpoint-gap check: every respawn gap ≤ 45 s', () => {
    const report = checkpointReport(LEVEL)
    expect(report.applicable).toBe(true)
    expect(report.passes, JSON.stringify(report)).toBe(true)
    for (const gap of report.gaps) expect(gap.seconds).toBeLessThanOrEqual(45)
  })

  it('lets a player who missed the jump walk back and retry — no soft lock', () => {
    // The same failure as 2-3's: a missed jump leaves the player on the lower walkway with no
    // Echo left. A step built under the upper floor's own row can never reach it, and measured
    // as a player who never rose above row 12.9.
    const sim = createSim(MAP, undefined, { momentumEcho: true })
    sim.player.x = 1 * TILE
    sim.player.y = 14 * TILE - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true
    sim.field.airCharges = 0
    sim.field.echoes.length = 0

    let minFeet = sim.player.y + sim.player.h
    for (let frame = 0; frame < 2000; frame++) {
      const d = autopilotDecision(sim, null, true, {}, null)
      stepSim(sim, {
        left: d.left,
        right: d.right,
        jump: d.jump,
        jumpPressed: d.jumpPressed,
        echoPressed: false,
        sprint: true,
      })
      minFeet = Math.min(minFeet, sim.player.y + sim.player.h)
    }
    // The upper floor's top row is the bar: reaching it means he is back on the route.
    expect(minFeet).toBeLessThanOrEqual(11 * TILE)
  }, 60_000)
})
