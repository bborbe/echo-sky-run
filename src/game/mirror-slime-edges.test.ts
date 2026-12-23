// What a Mirror-Slime does today where it meets a gate, a wall or a piston. Level 3-3 is built around these
// answers, so a change to any of them has to be seen here first.
import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { NO_INPUT } from '../physics/player.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { MIRROR_SLIME_ANNOUNCE_F, MIRROR_SLIME_LEAP_F, MIRROR_SLIME_REFORM_F, type Enemy } from './enemies.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

const IDLE: SimInput = { ...NO_INPUT, echoPressed: false }
const TRIP_F = MIRROR_SLIME_ANNOUNCE_F + MIRROR_SLIME_LEAP_F + 2
const FLOOR_Y = 11 * TILE

/** A floor at row 11 under open sky, with the row above it given. */
const room = (row: string, over: readonly string[] = []): SimState => {
  const sky = Array.from({ length: 10 - over.length }, () => '.'.repeat(row.length))
  return createSim(parseLevel([...sky, ...over, row, '#'.repeat(row.length)]), undefined, { warp: true, oneEcho: true })
}

const slimeOf = (sim: SimState): Enemy => sim.enemies.enemies.find((e) => e.kind === 'mirror-slime')!

function idle(sim: SimState, frames: number): void {
  for (let i = 0; i < frames; i++) stepSim(sim, IDLE)
}

/** Stand Pip at `fromX` on the floor and warp him to a ghost at `toX`, a tile over the floor. */
function warp(sim: SimState, fromX: number, toX: number): void {
  Object.assign(sim.player, { x: fromX, y: FLOOR_Y - sim.player.h, vx: 0, vy: 0, grounded: true })
  sim.field.echoes.push({ x: toX - 10, y: FLOOR_Y - TILE, w: 32, h: 4, life: 240 })
  stepSim(sim, IDLE)
  for (let i = 1; i <= 12; i++) stepSim(sim, { ...IDLE, echoPressed: i === 1, echoHeldF: i })
  expect(sim.warpRefused).toBe(false)
  stepSim(sim, IDLE)
}

describe('a gate and a Mirror-Slime', () => {
  //                      0         1         2
  //                      0123456789012345678901234567
  const DOORWAY = () => room('.S......M...D.........s..F..')
  const DOOR_X = 12 * TILE

  /** The slime leaps into the open doorway Pip warps out of. */
  function slimeInTheDoorway(offset: number): SimState {
    const sim = DOORWAY()
    const door = sim.switches.doors[0]
    // Pip stands in the doorway, and it stays open for as long as he does.
    door.open = true
    warp(sim, DOOR_X + offset, 3 * TILE)
    idle(sim, TRIP_F)
    return sim
  }

  it('shuts over the slime, which neither holds it open nor moves', () => {
    const sim = slimeInTheDoorway(2)
    const slime = slimeOf(sim)
    expect([slime.slimeState, slime.x, slime.y]).toEqual(['rest', DOOR_X, FLOOR_Y - TILE])
    expect(sim.switches.doors[0].open).toBe(false)
    idle(sim, 300)
    expect([slime.slimeState, slime.x, slime.y]).toEqual(['rest', DOOR_X, FLOOR_Y - TILE])
    expect(sim.switches.doors[0].open).toBe(false)
  })

  it('leaves the part of the slime that stands out of it dangerous, and hides one that does not', () => {
    for (const [offset, deaths] of [[2, 0], [-6, 1]] as const) {
      const sim = slimeInTheDoorway(offset)
      Object.assign(sim.player, { x: DOOR_X - 40, y: FLOOR_Y - sim.player.h, vx: 0, vy: 0 })
      for (let i = 0; i < 60 && sim.deaths === 0; i++) stepSim(sim, { ...IDLE, right: true })
      expect(sim.deaths, `offset ${offset}`).toBe(deaths)
    }
  })

  it('lets the slime out again: the next warp in range lures it through the shut gate', () => {
    const sim = slimeInTheDoorway(2)
    warp(sim, 9 * TILE, 3 * TILE)
    idle(sim, TRIP_F)
    expect(slimeOf(sim).x).toBe(9 * TILE - 2)
    expect(sim.switches.doors[0].open).toBe(false)
  })
})

describe('a leap', () => {
  it('goes through a shut gate, which stays shut', () => {
    const sim = room('.S......M...D.........s..F..')
    let opened = false
    warp(sim, 15 * TILE, 18 * TILE)
    for (let i = 0; i < TRIP_F; i++) {
      stepSim(sim, IDLE)
      opened ||= sim.switches.doors[0].open
    }
    expect(slimeOf(sim).x).toBe(15 * TILE - 2)
    expect(opened).toBe(false)
  })

  it('goes through rock from floor to ceiling, and lands as on open ground', () => {
    const wall = Array.from({ length: 10 }, () => '............##..............')
    const sim = room('.S......M...##.........s.F..', wall)
    warp(sim, 15 * TILE, 18 * TILE)
    idle(sim, TRIP_F)
    const slime = slimeOf(sim)
    expect([slime.slimeState, slime.x, slime.y]).toEqual(['rest', 15 * TILE - 2, FLOOR_Y - TILE])
  })

  it('stomped on the far side of a wall, the slime still comes back whole at its home', () => {
    const wall = Array.from({ length: 10 }, () => '............##..............')
    const sim = room('.S......M...##.........s.F..', wall)
    warp(sim, 15 * TILE, 18 * TILE)
    idle(sim, TRIP_F)
    const slime = slimeOf(sim)
    Object.assign(sim.player, { x: slime.x, y: slime.y - sim.player.h - 8, vx: 0, vy: 2, grounded: false })
    for (let i = 0; i < 20 && slime.slimeState !== 'squashed'; i++) stepSim(sim, IDLE)
    expect(slime.slimeState).toBe('squashed')
    idle(sim, MIRROR_SLIME_REFORM_F)
    expect([slime.slimeState, slime.x]).toEqual(['rest', 8 * TILE])
  })
})

describe('a piston under a Mirror-Slime', () => {
  it('removes it for good: it does not come back at its home', () => {
    const sim = room('.S......M...p...........F..')
    warp(sim, 12 * TILE + 2, 3 * TILE)
    idle(sim, TRIP_F + 240)
    expect(sim.enemies.enemies).toHaveLength(0)
    idle(sim, 2 * MIRROR_SLIME_REFORM_F)
    expect(sim.enemies.enemies).toHaveLength(0)
  })
})
