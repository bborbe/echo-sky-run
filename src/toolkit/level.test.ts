import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { echoBeats, findPits, maxJumpReach, requireEchoAnswer } from './level.ts'

/**
 * A 40-column strip with one gap starting at column 10. The spawn sits on the floor two columns in,
 * so `findPits` has the row to search from.
 */
function stripWithGap(gapCols: number): string[] {
  const cols = 40
  const floor = Array.from({ length: cols }, (_, c) => (c < 10 || c >= 10 + gapCols ? '#' : '.')).join('')
  const top = Array.from({ length: cols }, (_, c) => (c === 2 ? 'S' : '.')).join('')
  return [top, floor]
}

describe('the level grammar', () => {
  it('measures a sprint jump from the real step, not from a copied constant', () => {
    const reach = maxJumpReach()
    // A sprint jump clears roughly ten tiles. The exact number is the engine's; the bounds only have
    // to be tight enough to catch a measurement that silently returned zero or ran away.
    expect(reach).toBeGreaterThan(TILE * 8)
    expect(reach).toBeLessThan(TILE * 12)
  })

  it('finds the pit in a level, in tiles', () => {
    const pits = findPits(parseLevel(stripWithGap(3)))
    expect(pits).toHaveLength(1)
    expect(pits[0]).toEqual({ firstCol: 10, lastCol: 12, widthPx: 3 * TILE })
  })

  it('counts no pit where nobody can fall: a roof over a hollow house, shut in by its walls', () => {
    const house = [
      '.......####..',
      '..S....#..#..',
      '########..###',
    ]
    expect(findPits(parseLevel(house))).toEqual([])
    // One tile out of its wall, and the way down is open.
    expect(findPits(parseLevel([house[0]!, '..S.......#..', house[2]!]))).toEqual([{ firstCol: 8, lastCol: 9, widthPx: 2 * TILE }])
    // Cloth holds a fall, unless he can walk off its end under the next roof, as he once could in 1-3.
    const lane = ['...........', '.S....#####', '####.......', '...#===.###']
    expect(findPits(parseLevel(lane)).map((pit) => [pit.firstCol, pit.lastCol])).toEqual([[4, 5]])
    const walled = ['...........', '.S....#####', '####...#...', '...#===.###']
    expect(findPits(parseLevel(walled))).toEqual([])
  })

  it('counts no pit behind a wall that reaches the top row: it goes on above the map, and nobody gets there', () => {
    const behind = (top: string): string[] => [`......${top}......`, '......#......', '..S...#......', '#######...###']
    const cols = (rows: string[]): number[][] => findPits(parseLevel(rows)).map((pit) => [pit.firstCol, pit.lastCol])
    expect(cols(behind('#'))).toEqual([])
    // A wall that ends below the top row, or in a ? block or a belt, can be crossed, and then the hole counts.
    for (const top of ['.', '?', '>', '<']) expect(cols(behind(top)), `top tile ${top}`).toEqual([[7, 9]])
    // Before the wall it counts as ever.
    expect(cols(['......#......', '......#......', '..S...#......', '###..########'])).toEqual([[3, 4]])
  })

  it('counts a pit as an Echo beat only when it is wider than a sprint jump', () => {
    const narrow = parseLevel(stripWithGap(3))
    const wide = parseLevel(stripWithGap(14))

    expect(echoBeats(narrow)).toEqual([])
    expect(echoBeats(wide)).toHaveLength(1)
  })

  it('refuses a level that has an Echo beat but no declared Echo spot', () => {
    expect(() =>
      requireEchoAnswer({ id: 'synthetic', rows: stripWithGap(14), echoAtX: null, rules: {} }),
    ).toThrow(/has an Echo beat but declares no echoAtX/)
    expect(() =>
      requireEchoAnswer({ id: 'synthetic', rows: stripWithGap(14), echoAtX: 200, rules: {} }),
    ).not.toThrow()
  })
})
