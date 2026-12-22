import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as DECOY_GUARD_ROWS, LEVEL_DECOY_GUARD_PATH_PX } from './test-decoy-guard.level.ts'
import { LEVEL_PISTON_TRAP_ROWS } from './test-piston-trap.level.ts'
import { runAutopilot } from '../../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../../toolkit/level.ts'
import { WALK_MAX } from '../../physics/constants.ts'

/**
 * The automatic stage-2 gate for the 1-4 test rooms, and the positive/negative control pair for the
 * decoy and the piston wait. A room the autopilot cannot clear is a finding, not a threshold to move.
 */
function profile(id: string, rows: readonly string[]): LevelToolkitProfile {
  return { id, rows, echoAtX: null, rules: {} }
}

const PISTON_TRAP = profile('test-piston-trap', LEVEL_PISTON_TRAP_ROWS)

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
})

describe('piston trap: the decoy and the wait are both necessary', () => {
  it('clears with the decoy and the piston wait', () => {
    const run = runAutopilot(PISTON_TRAP)
    console.log('piston-trap', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames, echoes: run.echoesPlaced }))
    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBeGreaterThanOrEqual(1)
  })

  it('does not clear without the Echo — the bot catches Pip', () => {
    const run = runAutopilot(PISTON_TRAP, { decoy: false })
    console.log('piston-trap no-echo', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.won).toBe(false)
    expect(run.died).toBe(true)
    expect(run.echoesPlaced).toBe(0)
  })

  it('does not clear without the piston wait — the rod crushes Pip', () => {
    const run = runAutopilot(PISTON_TRAP, { waitForPiston: false })
    console.log('piston-trap no-wait', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.won).toBe(false)
    expect(run.died).toBe(true)
  })

  it('is deterministic — two runs give identical frames', () => {
    const a = runAutopilot(PISTON_TRAP)
    const b = runAutopilot(PISTON_TRAP)
    expect(b.frames).toBe(a.frames)
    expect(b.echoesPlaced).toBe(a.echoesPlaced)
  })
})

describe('decoy guard: the full candidate needs the decoy', () => {
  const CANDIDATE = profile('test-decoy-guard', DECOY_GUARD_ROWS)

  it('clears with the decoy and the piston waits, placing an Echo', () => {
    const run = runAutopilot(CANDIDATE)
    console.log('candidate', JSON.stringify({ won: run.won, deaths: run.deaths, frames: run.frames, echoes: run.echoesPlaced }))
    expect(run.won).toBe(true)
    expect(run.deaths).toBe(0)
    expect(run.echoesPlaced).toBeGreaterThanOrEqual(1)
  })

  it('does not clear without the decoy — the bot catches Pip at the gauntlet', () => {
    const run = runAutopilot(CANDIDATE, { decoy: false })
    console.log('candidate no-echo', JSON.stringify({ won: run.won, died: run.died, deaths: run.deaths, frames: run.frames }))
    expect(run.won).toBe(false)
    expect(run.echoesPlaced).toBe(0)
  })
})
