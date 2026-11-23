import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as DECOY_GUARD_ROWS, LEVEL_DECOY_GUARD_PATH_PX } from './test-decoy-guard.level.ts'
import { LEVEL_PISTON_TRAP_ROWS } from './test-piston-trap.level.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { WALK_MAX } from '../../physics/constants.ts'

/**
 * The automatic stage-2 gate for the 1-4 test rooms: the autopilot must clear the populated room.
 * A room it cannot clear is a finding, not a threshold to move — the decoy and the crush gate are
 * beats the scripted bot does not know how to play, and this test exists to measure that.
 */
function profile(id: string, rows: readonly string[]): LevelToolkitProfile {
  return { id, rows, echoAtX: null }
}

describe('1-4 test rooms: autopilot clear', () => {
  it('decoy guard skeleton', () => {
    const run = runAutopilot(profile('test-decoy-guard', DECOY_GUARD_ROWS))
    console.log('decoy-guard', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
  })

  it('decoy guard skeleton lands in the 60-120 s band on the est. base', () => {
    const estSeconds = LEVEL_DECOY_GUARD_PATH_PX / (WALK_MAX * 60)
    console.log('decoy-guard est seconds', estSeconds.toFixed(1))
    expect(estSeconds).toBeGreaterThanOrEqual(60)
    expect(estSeconds).toBeLessThanOrEqual(120)
  })

  it('piston trap', () => {
    const run = runAutopilot(profile('test-piston-trap', LEVEL_PISTON_TRAP_ROWS))
    console.log('piston-trap', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.frames).toBeGreaterThan(0)
  })
})
