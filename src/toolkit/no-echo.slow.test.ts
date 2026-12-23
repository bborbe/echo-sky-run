/**
 * The no-Echo sweep on maps whose clocks or water carry a flight further than one frame-0 launch
 * reaches. Each case is a crossing the real sim makes and the sweep used to miss: it started every
 * flight on frame 0 of every clock and ended it after 200 frames.
 *
 * Slow: the sweep tries several phases of each clock on the map, so these take seconds.
 */
import { describe, expect, it } from 'vitest'
import { parseLevel } from '../physics/tilemap.ts'
import { findPits } from './level.ts'
import { sweepNoEcho } from './no-echo.ts'

/** Ceiling row 0, blade rows `r0..r1` over the gap, floor row 9 with a gap of `gapCols` at col 10. */
function sawRoom(gapCols: number, r0: number, r1: number): string[] {
  const cols = 40
  const H = 10
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: cols }, () => '.'))
  for (let c = 0; c < cols; c++) {
    g[0]![c] = '#'
    g[H - 1]![c] = c < 10 || c >= 10 + gapCols ? '#' : '.'
  }
  for (let r = r0; r <= r1; r++) for (let c = 10; c < 10 + gapCols; c++) g[r]![c] = 'z'
  g[H - 2]![2] = 'S'
  g[H - 2]![37] = 'F'
  return g.map((r) => r.join(''))
}

/** Ceiling row 0, fan air `fan` over the gap, floor row 9 with a gap of `gapCols` at col 10. */
function fanRoom(gapCols: number, fan: string): string[] {
  const cols = 40
  const H = 10
  const g: string[][] = Array.from({ length: H }, () => Array.from({ length: cols }, () => '.'))
  for (let c = 0; c < cols; c++) {
    g[0]![c] = '#'
    g[H - 1]![c] = c < 10 || c >= 10 + gapCols ? '#' : '.'
  }
  for (let r = 1; r <= 8; r++) for (let c = 10; c < 10 + gapCols; c++) g[r]![c] = fan
  g[H - 2]![2] = 'S'
  g[H - 2]![37] = 'F'
  return g.map((r) => r.join(''))
}

/** A water column beside a ledge `height` tiles above the floor: the column floats Pip up to it. */
function waterRoom(height: number): string[] {
  const W = 14
  const H = height + 6
  const floorRow = H - 2
  const g: string[][] = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (r === 0 || c === 0 || c === W - 1 ? '#' : '.')))
  for (let r = floorRow; r <= H - 1; r++) for (let c = 1; c <= 4; c++) g[r]![c] = '#'
  const ledgeTop = floorRow - height
  for (let r = ledgeTop; r <= H - 1; r++) for (let c = 7; c <= 12; c++) g[r]![c] = '#'
  for (let r = ledgeTop - 1; r <= floorRow - 1; r++) for (let c = 5; c <= 6; c++) g[r]![c] = '~'
  g[floorRow - 1]![1] = 'S'
  g[ledgeTop - 1]![11] = 'F'
  return g.map((row) => row.join(''))
}

/** The same shaft with a Spark-Eel in its water, two rows above the floor. */
function eelShaft(height: number): string[] {
  const rows = waterRoom(height).map((row) => row.split(''))
  rows[height + 6 - 4]![5] = 'Z'
  return rows.map((row) => row.join(''))
}

describe('the no-Echo sweep tries the clocks and the water', () => {
  it('finds a crossing past a saw-blade curtain that cuts on frame 0', () => {
    for (const gap of [6, 8]) {
      const map = parseLevel(sawRoom(gap, 5, 5))
      const clears = sweepNoEcho(map, findPits(map)[0]!).clears
      expect(clears.some((c) => c.tier === 'small'), `gap ${gap} small`).toBe(true)
      expect(clears.some((c) => c.tier === 'super'), `gap ${gap} super`).toBe(true)
    }
  })

  it('finds a crossing over a fan that blows the wrong way on frame 0', () => {
    for (const gap of [10, 11]) {
      const map = parseLevel(fanRoom(gap, 'e'))
      expect(sweepNoEcho(map, findPits(map)[0]!).clears.length, `gap ${gap}`).toBeGreaterThan(0)
    }
  })

  it('finds the lift up a 12- and a 16-tile water shaft, longer than a jump flight', () => {
    for (const height of [12, 16]) {
      const map = parseLevel(waterRoom(height))
      expect(sweepNoEcho(map, findPits(map)[0]!).clears.length, `height ${height}`).toBeGreaterThan(0)
    }
  })

  it('finds the lift up a water shaft with an eel while the hit invulnerability runs', () => {
    // A Super Pip hit in the shaft is invulnerable for 90 frames; the water must still float him up.
    // The launch window is the last two tiles before the lip, so the four shafts stay quick.
    for (const height of [12, 13, 14, 16]) {
      const map = parseLevel(eelShaft(height))
      const clears = sweepNoEcho(map, findPits(map)[0]!, 16).clears
      expect(clears.some((c) => c.tier === 'super'), `height ${height}`).toBe(true)
    }
  })
})
