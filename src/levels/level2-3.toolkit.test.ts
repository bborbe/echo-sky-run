/**
 * The level toolkit, applied to level 2-3 — the carry teach. Its gap is a **survivable** beat (a floor
 * under it), which is what keeps the room no-fail; the level declares it, because geometry cannot tell
 * it from a walkable dip.
 */

import { describe, expect, it } from 'vitest'
import {
  LEVEL_2_3_ECHO_AT_X,
  LEVEL_2_3_GAP,
  LEVEL_2_3_ROWS,
  LEVEL_2_3_SURVIVABLE_BEAT,
} from './level2-3.level.ts'
import { createSim, stepSim } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import { autopilotDecision, runAutopilot } from '../toolkit/autopilot.ts'
import { beatsFor, floorTop, profileMap, type LevelToolkitProfile } from '../toolkit/level.ts'
import { sweepNoEcho } from '../toolkit/no-echo.ts'

const LEVEL: LevelToolkitProfile = {
  id: '2-3',
  rows: LEVEL_2_3_ROWS,
  echoAtX: LEVEL_2_3_ECHO_AT_X,
  survivableBeats: [LEVEL_2_3_SURVIVABLE_BEAT],
}

const MAP = profileMap(LEVEL)

describe('level 2-3 passes the level toolkit', () => {
  it('is cleared by the autopilot, with no deaths', () => {
    // The ride is the level: the gap is wider than an Echo reaches from a jump-off, so the driver
    // has to stay on it and be carried. The momentum block does that on its own now — no opt-in.
    const run = runAutopilot(LEVEL)
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.deaths).toBe(0)
  })

  it('has exactly one beat, and it is the gap the level was built around', () => {
    const beats = beatsFor(LEVEL)
    expect(beats).toHaveLength(1)
    expect(beats[0].firstCol).toBe(LEVEL_2_3_GAP.firstCol)
    expect(beats[0].lastCol).toBe(LEVEL_2_3_GAP.lastCol)
  })

  it('cannot be crossed without the momentum Echo, from any launch state', () => {
    for (const beat of beatsFor(LEVEL)) {
      const atTopPx = floorTop(MAP, beat.lastCol + 1)
      const sweep = sweepNoEcho(MAP, beat, undefined, atTopPx)
      expect(sweep.attempts).toBeGreaterThan(1000)
      expect(sweep.clears).toEqual([])
    }
  }, 60_000)

  it('lets a player who missed the ride walk back and retry — no soft lock', () => {
    // The failure this names: a missed ride leaves the player on the lower walkway with no Echo left.
    // If the only way back up is `R`, the level traps them, and a floor under the gap is not by
    // itself "no-fail" — the first version of this level had a step built *under* the upper floor,
    // which can never reach it, and measured as a player who never rose above row 13.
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
