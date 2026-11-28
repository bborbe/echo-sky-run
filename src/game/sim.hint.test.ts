/**
 * The hint stone: the feature that introduces the plate by being jumped at rather than by being
 * walked past. Its `?` floats one tile above the stone, so only a jump reaches it — walking by does
 * not set the latch, which is what makes the meeting an act rather than a wall of text.
 */

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from './sim.ts'
import { TILE, PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'

/** Sky, a `?`-high cell, the stone, and the floor: the stone's `?` sits one tile above its cell. */
const MAP = parseLevel([
  '......',
  '...?..',
  '...H..',
  '...S.F',
  '######',
])

const IDLE: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const STONE_X = 3 * TILE
/** The cell the stone is written in; its `?` is one tile above. */
const STONE_Y = 2 * TILE

describe('the hint stone', () => {
  it('is placed from the level, with its `?` one tile above it', () => {
    const sim = createSim(MAP)
    expect(sim.hintStone).toEqual({ x: STONE_X, y: STONE_Y })
    expect(sim.hintSeen).toBe(false)
  })

  it('does not fire for a player who walks past it on the floor', () => {
    const sim = createSim(MAP)
    // Standing on the floor under the stone: his body reaches the stone's row, never the `?` row.
    sim.player.x = STONE_X
    sim.player.y = 3 * TILE - sim.player.h
    for (let i = 0; i < 10; i++) stepSim(sim, IDLE)
    expect(sim.hintSeen).toBe(false)
  })

  it('fires when Pip jumps into the `?` above it', () => {
    const sim = createSim(MAP)
    sim.player.x = STONE_X
    // Airborne in the `?` cell, the height a jump from the floor reaches.
    sim.player.y = TILE + 2
    stepSim(sim, IDLE)
    expect(sim.hintSeen).toBe(true)
  })

  it('latches: leaving and coming back does not clear it', () => {
    const sim = createSim(MAP)
    sim.player.x = STONE_X
    sim.player.y = TILE + 2
    stepSim(sim, IDLE)
    expect(sim.hintSeen).toBe(true)

    sim.player.x = 5 * TILE + PLAYER_W
    for (let i = 0; i < 5; i++) stepSim(sim, IDLE)
    expect(sim.hintSeen).toBe(true)
  })
})
