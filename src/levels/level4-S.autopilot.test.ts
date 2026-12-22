import { describe, expect, it } from 'vitest'
import {
  ALL_FORCES,
  rowsWithout,
  runStormworksAutopilot,
} from './level4-S.autopilot.ts'
import { LEVEL_4_S_BEATS, LEVEL_META } from './level4-S.level.ts'

// SC2 of the set piece: the Stormworks is clearable with its forces on, and the same script cannot
// clear it with any enabling force removed. The saw-blade beat is gated by its cycle — the same
// script walking straight in is hit.

describe('the Stormworks beat table', () => {
  it('declares four beats and the level header names the set piece', () => {
    expect(LEVEL_4_S_BEATS.map((beat) => beat.id)).toEqual([
      'beat-gale',
      'beat-sluice',
      'beat-belt',
      'beat-saw-gate',
    ])
    expect(LEVEL_META.setPiece).toBe('The Stormworks')
  })
})

describe('the Stormworks autopilot', () => {
  const run = runStormworksAutopilot()

  it('clears all four beats, in order, with the forces on', () => {
    expect(run.won).toBe(true)
    expect(run.died).toBe(false)
    expect(run.crossed).toEqual(['beat-gale', 'beat-sluice', 'beat-belt', 'beat-saw-gate'])
    expect(run.sawHit).toBe(false)
  })

  it('cannot clear the room with the wind off', () => {
    const r = runStormworksAutopilot(rowsWithout('wind'))
    expect(r.won).toBe(false)
  })

  it('cannot clear the room with the water off', () => {
    const r = runStormworksAutopilot(rowsWithout('water'))
    expect(r.won).toBe(false)
  })

  it('cannot clear the room with the conveyor off', () => {
    const r = runStormworksAutopilot(rowsWithout('conveyor'))
    expect(r.won).toBe(false)
  })

  it('is hit when it walks into the blade row instead of waiting out the cycle', () => {
    const r = runStormworksAutopilot(undefined, { ...ALL_FORCES, waitForSaw: false })
    expect(r.won).toBe(false)
    expect(r.sawHit).toBe(true)
  })
})
