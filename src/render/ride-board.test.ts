import { describe, expect, it } from 'vitest'
import { BRINK, FLAG, LEVEL_4_2_ROWS, LEVEL_META, STREAM } from '../levels/level4-2.level.ts'
import { SUPER_H, TILE } from '../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { RIDE_F, rideBoardBox, ridePicture } from './ride-board.ts'

describe('the board before the pit of 4-2', () => {
  const map = parseLevel(LEVEL_4_2_ROWS)
  const [spec] = LEVEL_META.artKit.rides!
  const box = rideBoardBox(spec)

  it('hangs in the open over the bank, over the flag and over his head, and not over the pool', () => {
    for (let x = box.x; x < box.x + box.w; x += 4) for (let y = box.y; y < STREAM * TILE; y += 4) expect(isSolid(tileAt(map, Math.floor(x / TILE), Math.floor(y / TILE))), `${x},${y}`).toBe(false)
    expect(spec.floorRow).toBe(STREAM)
    expect(box.x + box.w).toBeLessThanOrEqual(BRINK.from * TILE)
    const foot = box.y + box.h
    expect(foot).toBeLessThanOrEqual((STREAM - 3) * TILE)
    expect(foot).toBeLessThan(STREAM * TILE - SUPER_H)
    expect(FLAG.pit * TILE).toBeGreaterThan(box.x)
  })

  it('tells it in order: the jump, the key and the ghost, the arrow turns, the ride, the jump onto the ledge', () => {
    const all = Array.from({ length: RIDE_F }, (_, t) => ridePicture(t))
    const first = (is: (p: ReturnType<typeof ridePicture>) => boolean): number => all.findIndex(is)
    const steps = [first((p) => p.inAir), first((p) => p.pressed), first((p) => p.ghost !== null), first((p) => p.right), first((p) => p.ghost !== null && p.ghost > 38), first((p) => p.pip[0] === 90)]
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(steps.every((t) => t >= 0)).toBe(true)
    for (let t = 1; t < RIDE_F; t++) {
      // He never leaps from one place to another, and the ghost only moves while the arrow points his way.
      expect(Math.hypot(all[t].pip[0] - all[t - 1].pip[0], all[t].pip[1] - all[t - 1].pip[1]), `at ${t}`).toBeLessThan(4)
      if (all[t].ghost !== all[t - 1].ghost && all[t - 1].ghost !== null) expect(all[t].right).toBe(true)
    }
    expect(ridePicture(RIDE_F + 20)).toEqual(ridePicture(20))
  })

  it('stands still with reduced motion, on the ride itself', () => {
    const still = ridePicture(null)
    expect(still).toMatchObject({ pressed: false, right: true, inAir: false })
    expect(still.ghost).toBeGreaterThan(40)
    expect(still.pip[0]).toBe(still.ghost)
  })
})
