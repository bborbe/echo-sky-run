import { describe, expect, it } from 'vitest'
import { LEVEL_ROWS as ROWS_4_3 } from '../levels/level4-3.level.ts'
import { GROUND } from '../levels/test/test-4-3.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { DEATH_HOLD_F, Juice } from './juice.ts'
import { deathDrop } from './world.ts'

const MAP = parseLevel(ROWS_4_3)
const FLOOR_Y = GROUND * TILE
/** Pip under the lift in 4-3: centre at col 69, on the floor's top row. */
const CRUSH_X = 69 * TILE + 7
/** A column over 4-3's pit (HOLES_A = [133, 135]): nothing solid below. */
const PIT_X = 133 * TILE + 8

describe('the death pop over the floor', () => {
  it('holds the pose on the floor: a crush on the floor never drops below the floor top, in any frame', () => {
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const { dy } = Juice.deathPose(age)
      const drop = deathDrop(dy, CRUSH_X, FLOOR_Y, MAP)
      expect(drop, `age ${age}`).toBeLessThanOrEqual(0)
      expect(FLOOR_Y + drop, `age ${age} bottom`).toBeLessThanOrEqual(FLOOR_Y)
    }
    // The last held frame is the one that sank deepest before: its drop of 13 px is held at 0.
    expect(Juice.deathPose(DEATH_HOLD_F - 1).dy).toBe(13)
    expect(deathDrop(13, CRUSH_X, FLOOR_Y, MAP)).toBe(0)
  })

  it('leaves a death over a pit exactly as it was: the whole drop', () => {
    for (let age = 0; age < DEATH_HOLD_F; age++) {
      const { dy } = Juice.deathPose(age)
      expect(deathDrop(dy, PIT_X, FLOOR_Y - 64, MAP), `age ${age}`).toBe(dy)
    }
  })

  it('leaves a death in the air or in water exactly as it was: no floor at the spot', () => {
    // 5 px above the floor: the drop is the pop's own, unchanged.
    expect(deathDrop(13, CRUSH_X, FLOOR_Y - 5, MAP)).toBe(13)
    // The pop's hop up is never changed, wherever he died.
    expect(deathDrop(-6, CRUSH_X, FLOOR_Y, MAP)).toBe(-6)
  })

  it('finds the floor at the nearest tile edge, half a pixel either side of the floor’s top', () => {
    // Half a pixel above the floor's top: the pose still settles on the floor's top.
    expect(deathDrop(13, CRUSH_X, FLOOR_Y - 0.5, MAP)).toBe(0.5)
    expect(FLOOR_Y - 0.5 + deathDrop(13, CRUSH_X, FLOOR_Y - 0.5, MAP)).toBe(FLOOR_Y)
    // Half a pixel into the floor: lifted back to the floor's top, never left inside it.
    expect(deathDrop(13, CRUSH_X, FLOOR_Y + 0.5, MAP)).toBe(-0.5)
    expect(FLOOR_Y + 0.5 + deathDrop(13, CRUSH_X, FLOOR_Y + 0.5, MAP)).toBe(FLOOR_Y)
  })

  it('holds the pose up at the edge of a pit: one solid column under his body is enough', () => {
    // Centre on the pit's left edge (col 133): his left half stands over the floor at col 132.
    expect(deathDrop(13, 133 * TILE, FLOOR_Y, MAP)).toBe(0)
    // Over the middle of the pit (col 134), both feet are over the gap: the whole drop, as before.
    expect(deathDrop(13, 134 * TILE + 8, FLOOR_Y, MAP)).toBe(13)
  })
})
