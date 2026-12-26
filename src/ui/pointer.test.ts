import { describe, expect, it } from 'vitest'
import { clipRow, mouseWorksOn, rowAt, toPicture } from './pointer.ts'

const ROWS = [
  { x: 10, y: 20, w: 40, h: 12 },
  { x: 10, y: 32, w: 40, h: 12 },
]

describe('the row under the mouse', () => {
  it('is the one whose box holds the point; a shared edge belongs to the lower row', () => {
    expect(rowAt(ROWS, 10, 20)).toBe(0)
    expect(rowAt(ROWS, 49.9, 31.9)).toBe(0)
    expect(rowAt(ROWS, 30, 32)).toBe(1)
  })

  it('is none beside, above and below the rows', () => {
    for (const [x, y] of [[9.9, 25], [50, 25], [30, 19.9], [30, 44]] as const) expect(rowAt(ROWS, x, y), `${x},${y}`).toBe(-1)
  })

  it('is found in a picture that is stretched over the window, and beside its corner', () => {
    const shown = { left: 100, top: 50, width: 1194, height: 672 }
    expect(toPicture(100, 50, shown, 398, 224)).toEqual({ x: 0, y: 0 })
    expect(toPicture(100 + 3 * 30, 50 + 3 * 32, shown, 398, 224)).toEqual({ x: 30, y: 32 })
  })

  it('is never one that is scrolled out of view, and only the visible part of one that is cut', () => {
    // The list shows y 24 to 40: the first row is cut at the top, the second at the bottom, the third is gone.
    const rows = [...ROWS, { x: 10, y: 44, w: 40, h: 12 }].map((row) => clipRow(row, { x: 0, y: 24, w: 100, h: 16 }))
    expect(rows.map((row) => row.h)).toEqual([8, 8, 0])
    expect(rowAt(rows, 30, 22)).toBe(-1)
    expect(rowAt(rows, 30, 24)).toBe(0)
    expect(rowAt(rows, 30, 39.9)).toBe(1)
    for (const y of [40, 44, 50]) expect(rowAt(rows, 30, y)).toBe(-1)
  })

  it('is only the drawn part of one that is wider than its panel', () => {
    const rows = ROWS.map((row) => clipRow(row, { x: 15, y: 0, w: 30, h: 100 }))
    expect(rows[0]).toEqual({ x: 15, y: 20, w: 30, h: 12 })
    for (const [x, row] of [[14.9, -1], [15, 0], [44.9, 0], [45, -1]] as const) expect(rowAt(rows, x, 25), `${x}`).toBe(row)
  })
})

describe('the screens the mouse works on', () => {
  it('are the level selection, the pause menu, the results and the ending', () => {
    const screens = ['tiles', 'level', 'pause', 'settings', 'results', 'ending'] as const
    expect(screens.filter(mouseWorksOn)).toEqual(['tiles', 'pause', 'results', 'ending'])
  })
})
