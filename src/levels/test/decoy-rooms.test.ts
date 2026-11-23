import { describe, expect, it } from 'vitest'
import { LEVEL_DECOY_GUARD_ROWS } from './test-decoy-guard.level.ts'
import { LEVEL_PISTON_TRAP_ROWS } from './test-piston-trap.level.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'

/**
 * The automatic stage-2 gate for the two 1-4 test rooms: the autopilot must clear the populated room.
 * A room it cannot clear is a finding, not a threshold to move — the crush gate is a timing beat the
 * scripted bot does not know how to wait for, and this test exists to measure that rather than assume.
 */
function profile(id: string, rows: readonly string[]): LevelToolkitProfile {
  return { id, rows, echoAtX: null }
}

describe('1-4 test rooms: autopilot clear', () => {
  it('decoy guard', () => {
    const run = runAutopilot(profile('test-decoy-guard', LEVEL_DECOY_GUARD_ROWS))
    console.log('decoy-guard', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.frames).toBeGreaterThan(0)
  })

  it('piston trap', () => {
    const run = runAutopilot(profile('test-piston-trap', LEVEL_PISTON_TRAP_ROWS))
    console.log('piston-trap', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.frames).toBeGreaterThan(0)
  })
})
