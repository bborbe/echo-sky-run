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
import { runAutopilot } from '../toolkit/autopilot.ts'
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
})
