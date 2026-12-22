import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }

// A flat floor with two Relic Coins on the row above it, and the goal at the end.
const ROWS = [
  '..........',
  '..........',
  '..........',
  '..S.c.c.F.',
  '##########',
]
const map = parseLevel(ROWS)
const FIRST_COIN = { col: 4, row: 3 }
const SECOND_COIN = { col: 6, row: 3 }

/** Stand Pip in the cell `col,row`, the way a run that walked there would. */
function standIn(sim: SimState, col: number, row: number): void {
  sim.player.x = col * TILE
  sim.player.y = (row + 1) * TILE - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
}

describe('collecting a Relic Coin', () => {
  it('counts the first touch once, and keeps it collected while Pip stands on its cell', () => {
    const sim = createSim(map)
    expect(sim.relicCoins.collected).toBe(0)

    standIn(sim, FIRST_COIN.col, FIRST_COIN.row)
    stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(1)
    expect(sim.relicCoins.coins[0].collected).toBe(true)

    // Standing on the same cell for a whole second never counts it a second time.
    for (let i = 0; i < 60; i++) stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(1)
  })

  it('does not count the same coin again after leaving and coming back', () => {
    const sim = createSim(map)
    standIn(sim, FIRST_COIN.col, FIRST_COIN.row)
    stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(1)

    // Away to the empty floor before the coin, then back onto its cell.
    standIn(sim, 1, FIRST_COIN.row)
    for (let i = 0; i < 10; i++) stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(1)

    standIn(sim, FIRST_COIN.col, FIRST_COIN.row)
    for (let i = 0; i < 10; i++) stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(1)
  })

  it('counts two different coins separately', () => {
    const sim = createSim(map)
    standIn(sim, FIRST_COIN.col, FIRST_COIN.row)
    stepSim(sim, IDLE)
    standIn(sim, SECOND_COIN.col, SECOND_COIN.row)
    stepSim(sim, IDLE)
    expect(sim.relicCoins.collected).toBe(2)
  })
})
