// The long half of the proofs of `test-reflections`: step 2's tunnel from places close together, and with states told
// apart twice as finely, and with one slime only; more random tries at step 4's guard, with and without its pillar, and
// at the known way with every length a little off; and step 5's open shaft for both sizes and ghosts at every height that still touch the plate.
import { describe, expect, it } from 'vitest'
import { ECHO_W } from '../../echo/echo.ts'
import { SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { guardTries, NO_PILLAR, randomTries, seeded, WAY_FROM, WAY_PAST } from './reflections-guard.ts'
import { highestInHole } from './reflections-hole.ts'
import { wayThroughTunnel } from './reflections-tunnel.ts'
import { LEVEL_ROWS, REFLECTIONS as C } from './test-reflections.level.ts'

const GOAL = C.gateFloor5 * TILE
const TOP = C.plate5.row * TILE - 3.99
const RIGHT = (C.plate5.col + 1) * TILE + ECHO_W - 0.01

describe.each([SMALL_H, SUPER_H])('a Pip %i px tall', (height) => {
  it('does not get through step 2\'s tunnel while the slimes are in it', () => {
    expect(wayThroughTunnel(height, 8).way).toBeNull()
  })

  it('nor when states half as far apart count as two', () => {
    const { way, states } = wayThroughTunnel(height, 32, C.slimes2, 2)
    expect(way).toBeNull()
    expect(states).toBeGreaterThan(1_000_000)
  })
})

it.each(C.slimes2)('a Small Pip gets through step 2\'s tunnel with only the slime of column $col there', (home) => {
  expect(wayThroughTunnel(SMALL_H, 32, [home]).way).not.toBeNull()
})

it('is not past step 4\'s guard in 100,000 random tries: right held, three jumps, no ghost', () => {
  expect(randomTries(LEVEL_ROWS, 3, 100_000)).toBe(0)
})

it('and is in 5,000 without the pillar he has to go round', () => {
  expect(randomTries(NO_PILLAR, 2, 5000)).toBeGreaterThan(5)
})

it('is past that guard by the one known way in at most one of a thousand tries with every length a little off', () => {
  const past = guardTries(LEVEL_ROWS, WAY_FROM)
  const random = seeded(1)
  let off = 0
  for (let i = 0; i < 4000; i++) if (past(WAY_PAST.map((n) => n + Math.floor(random() * 3) - 1))) off += 1
  expect(off).toBeLessThanOrEqual(4)
})

describe('step 5\'s open shaft, with the ghost on the plate', () => {
  it.each([SMALL_H, SUPER_H])('is over a tile too high for a Pip %i px tall, wherever on the plate the ghost lies', (height) => {
    let highest = Infinity
    for (let up = 0; up <= 16; up += 4) {
      for (const left of [0, 12]) {
        const found = highestInHole({ height, top: TOP + up, right: RIGHT - left, fine: 1 })
        expect(found.states).toBeGreaterThan(100_000)
        highest = Math.min(highest, found.highest)
      }
    }
    expect(highest - GOAL).toBeGreaterThan(TILE)
  })

  it('is not with the ghost in the shaft', () => {
    expect(highestInHole({ height: SMALL_H, top: C.floor5 * TILE - 56, right: (C.shaftLast5 + 1) * TILE - 8, fine: 1 }).highest).toBeLessThanOrEqual(GOAL)
  })
})
