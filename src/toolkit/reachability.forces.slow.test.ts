/**
 * The solver on the reviewer's fan map: a five-tile ledge, a gap of nine tiles with a fan `e` in its
 * air, and the goal ledge two tiles lower. The fan blows left on frame 0 and only carries Pip right
 * from frame 120, so the way is to wait on the ledge for the fan to turn and then jump. Without the
 * fan's clock in the solver's keys the old search ends `inconclusive`; with it the way is found.
 *
 * Slow: the foothold search waits out the fan's turn, about 4 s.
 */
import { describe, expect, it } from 'vitest'
import { solve } from './reachability.ts'

function fanGapMap(): string[] {
  const cols = 24
  const H = 14
  const g: string[][] = Array.from({ length: H }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (r === 0 || c === 0 || c === cols - 1 ? '#' : '.')),
  )
  for (let r = 7; r <= H - 1; r++) for (let c = 1; c <= 5; c++) g[r]![c] = '#'
  for (let r = 9; r <= H - 1; r++) for (let c = 15; c <= 22; c++) g[r]![c] = '#'
  for (let r = 1; r <= 8; r++) for (let c = 6; c <= 16; c++) g[r]![c] = 'e'
  g[6]![2] = 'S'
  g[8]![16] = 'F'
  return g.map((r) => r.join(''))
}

describe('the solver waits for a fan to turn', () => {
  it('finds the way across the fan gap the old search could not', () => {
    const result = solve({ rows: fanGapMap(), target: { kind: 'goal' }, echo: false, strip: true, rules: {}, caps: { maxStates: 3000 } })
    expect(result.verdict).toBe('reachable')
    expect(result.frames).toBeGreaterThan(120)
  }, 120000)
})
