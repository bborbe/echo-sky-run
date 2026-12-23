import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { findPits, maxJumpReach } from './level.ts'
import { sweepNoEcho } from './no-echo.ts'

/** A 40-column strip with one gap starting at column 10. */
function stripWithGap(gapCols: number): string[] {
  const cols = 40
  const floor = Array.from({ length: cols }, (_, c) => (c < 10 || c >= 10 + gapCols ? '#' : '.')).join('')
  const top = Array.from({ length: cols }, (_, c) => (c === 2 ? 'S' : '.')).join('')
  return [top, floor]
}

const pitOf = (gapCols: number) => {
  const pits = findPits(parseLevel(stripWithGap(gapCols)))
  expect(pits).toHaveLength(1)
  return pits[0]
}

describe('the no-Echo bypass sweep', () => {
  it('finds the crossing on a gap a sprint jump clears, so a clean sweep means something', () => {
    // The known positive: without it, "zero clears" on the real level could come from a sweep that
    // can never fire, which is the failure mode the whole check exists to avoid.
    const sweep = sweepNoEcho(parseLevel(stripWithGap(3)), pitOf(3))

    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears.length).toBeGreaterThan(0)
  })

  it('finds no crossing on a gap wider than a sprint jump', () => {
    const sweep = sweepNoEcho(parseLevel(stripWithGap(14)), pitOf(14))

    expect(sweep.attempts).toBeGreaterThan(100)
    expect(sweep.clears).toEqual([])
  })

  it('searches back exactly as far as a sprint jump carries', () => {
    const sweep = sweepNoEcho(parseLevel(stripWithGap(14)), pitOf(14))
    expect(sweep.reachPx).toBe(maxJumpReach())
  })

  it('covers both power tiers, every speed and a bounce from each height', () => {
    const sweep = sweepNoEcho(parseLevel(stripWithGap(14)), pitOf(14), 32)
    // A 32 px search window back from the lip, less the player's width, inclusive at both ends.
    const columns = 32 - PLAYER_W + 1
    // Per tier: three ground launches at each of four speeds, plus three bounce heights on each of
    // the three moving speeds.
    const perColumn = 2 * (4 * 3 + 3 * 3)
    expect(sweep.attempts).toBe(columns * perColumn)
  })

  it('finds a water column’s lift as a bypass, where the same room without the water has none', () => {
    // A ledge 7 tiles above the floor is out of a jump's reach; a water column beside it floats Pip up
    // to the ledge's top. Before the sweep applied the forces the water was invisible and the room read
    // as no bypass; the dry control proves the lift is what makes the clear.
    const room = (water: boolean): string[] => {
      const W = 14
      const g: string[][] = Array.from({ length: 12 }, (_, r) =>
        Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || c === W - 1 ? '#' : '.')),
      )
      for (let r = 10; r <= 11; r++) for (let c = 1; c <= 4; c++) g[r]![c] = '#'
      for (let r = 3; r <= 11; r++) for (let c = 7; c <= 12; c++) g[r]![c] = '#'
      if (water) for (let r = 2; r <= 10; r++) for (let c = 5; c <= 6; c++) g[r]![c] = '~'
      g[9]![1] = 'S'
      g[2]![11] = 'F'
      return g.map((row) => row.join(''))
    }
    const wet = parseLevel(room(true))
    const dry = parseLevel(room(false))
    expect(findPits(wet)).toHaveLength(1)
    expect(sweepNoEcho(wet, findPits(wet)[0]!).clears.length).toBeGreaterThan(0)
    expect(sweepNoEcho(dry, findPits(dry)[0]!).clears).toEqual([])
  })

  it('launches from the top of a bank that rises over the spawn’s row, and from the plank at its end', () => {
    const pit = { firstCol: 14, lastCol: 26, widthPx: 13 * TILE }
    const at = (net: number): readonly string[] =>
      Array.from({ length: 14 }, (_, row) =>
        Array.from({ length: 40 }, (_, col) => {
          if (row >= 6 && ((col >= 8 && col < 14) || col > 26)) return '#'
          if (row === 6 && col === 14) return '='
          if (row === 13 && col < 8) return '#'
          if (row === 12 && col === 2) return 'S'
          return col === net && row >= 2 && row <= 7 ? 'R' : '.'
        }).join(''))
    // Twelve tiles of air behind the plank: too far for a jump, and near enough to catch a net on the way.
    expect(sweepNoEcho(parseLevel(at(-1)), pit, 40).clears).toEqual([])
    expect(sweepNoEcho(parseLevel(at(18)), pit, 40).clears.length).toBeGreaterThan(0)
  })
})
