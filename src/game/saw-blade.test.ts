// Where a blade is, and what it touches.

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { SAW_GRACE_PX, findSaws, sawTouches } from './saw-blade.ts'

const sawsOf = (rows: readonly string[]): ReturnType<typeof findSaws> => findSaws(parseLevel(['S.........F', ...rows]))
/** One blade of so many tiles on a floor. */
const onFloor = (cols: number, rows: number): ReturnType<typeof findSaws>[number] =>
  sawsOf([...Array.from({ length: rows }, () => `...${'z'.repeat(cols)}`.padEnd(11, '.')), '###########'])[0]

describe('a blade', () => {
  it('is one for each group of cells that touch, on the surface that runs all along it', () => {
    const rows = ['###########', '.zz.......#', '.........z#', '#........z#', '#z.......z#', '#z.zz......', '###########']
    expect(sawsOf(rows).map((s) => [s.side, s.x / TILE, s.y / TILE, s.w / TILE, s.h / TILE, s.fault])).toEqual([
      ['ceiling', 1, 2, 2, 1, null],
      ['right', 9, 3, 1, 3, null],
      ['left', 1, 5, 1, 2, null],
      ['floor', 3, 6, 2, 1, null],
    ])
  })

  it.each([[1, 1], [2, 1], [3, 1], [2, 2], [3, 2], [3, 3]])('of %s by %s tiles is as wide as its cells and stands out as far as they do', (cols, rows) => {
    const s = onFloor(cols, rows)
    const floor = s.y + s.h
    expect(s.cy - s.r).toBeCloseTo(s.y)
    // Its widest place in the open: at its middle, or at the floor when its middle lies below it.
    const half = Math.sqrt(s.r ** 2 - Math.max(0, s.cy - floor) ** 2)
    expect([s.cx - half, s.cx + half]).toEqual([expect.closeTo(s.x), expect.closeTo(s.x + s.w)])
  })

  it('says what is wrong with it as a piece of a level', () => {
    expect(onFloor(1, 3).fault).toMatch('further than it is long')
    expect([onFloor(3, 1).fault, onFloor(4, 1).fault]).toEqual([null, expect.stringMatching('longer than three tiles')])
    expect(sawsOf(['...........', '...zz......', '...........'])[0].fault).toMatch('no surface')
    expect(sawsOf(['...z.......', '...zz......', '###########'])[0].fault).toMatch('full box')
  })
})

describe('what a blade touches', () => {
  it('is its circle less the tolerance: he may pass over its shoulder, where its cells would have caught him', () => {
    const s = onFloor(3, 2)
    const pip = (x: number, foot: number): boolean => sawTouches(s, { x, y: foot - 16, w: 12, h: 16 })
    const floor = s.y + s.h
    expect(pip(s.cx - 6, s.y + SAW_GRACE_PX)).toBe(false)
    expect(pip(s.cx - 6, s.y + SAW_GRACE_PX + 1)).toBe(true)
    // On the floor, from the side: at the edge of its cells, to the tolerance.
    expect(pip(s.x - 12 + SAW_GRACE_PX, floor)).toBe(false)
    expect(pip(s.x - 12 + SAW_GRACE_PX + 1, floor)).toBe(true)
    // In the empty corner of its cells.
    expect(pip(s.x - 6, s.y + 6)).toBe(false)
  })

  it('ends at its surface: below a thin floor, over a thin ceiling and behind a thin wall nothing hurts', () => {
    // A flat blade is part of a big circle whose middle lies deep below the floor.
    const [flat] = sawsOf(['...........', '...zzz.....', '###########', '...........', '...........'])
    expect([flat.side, flat.fault, flat.mid < 0]).toEqual(['floor', null, true])
    const floor = flat.y + flat.h
    for (let under = 0; under < 40; under++) expect(sawTouches(flat, { x: flat.cx - 6, y: floor + TILE + under, w: 12, h: 16 }), `${under} px below`).toBe(false)
    expect(sawTouches(flat, { x: flat.cx - 6, y: floor - 16, w: 12, h: 16 })).toBe(true)
    const [hanging] = sawsOf(['...........', '###########', '...zzz.....', '...........'])
    expect([hanging.side, sawTouches(hanging, { x: hanging.cx - 6, y: hanging.y - TILE - 16, w: 12, h: 16 })]).toEqual(['ceiling', false])
    const [beside] = sawsOf(['....#......', '....#z.....', '....#z.....', '....#z.....', '....#......'])
    expect([beside.side, sawTouches(beside, { x: beside.x - TILE - 12, y: beside.cy - 8, w: 12, h: 16 })]).toEqual(['left', false])
  })
})
