/**
 * The no-Echo climb seal's own checks.
 *
 * The seal must never prove a REACHABLE target unreachable, so the tests here are two-sided:
 *   - it proves the three no-Echo lines of the old 1-3 unreachable on its geometry;
 *   - it returns null on a target the Echo-free climb genuinely reaches, and on a target that a
 *     device (windmill) could lift Pip to;
 *   - and that verdict is DERIVED from the map: build a staircase to the niche and the same
 *     target stops being provable, which a seal hard-coded per target would fail.
 *
 * The end-to-end `solve()` verdicts live in `climb-seal.slow.test.ts` — they run the exact search to
 * its cap and belong in the slow tier.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_3_NICHE as LEVEL_1_3_NICHE, OLD_LEVEL_1_3_ROWS as LEVEL_ROWS } from '../levels/fixtures/old-level1-3.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { proveClimbSealed } from './climb-seal.ts'
import type { ReachTarget } from './reachability.ts'

const NICHE: ReachTarget = {
  kind: 'rect',
  x: LEVEL_1_3_NICHE.firstCol * TILE,
  y: (LEVEL_1_3_NICHE.ledgeRow - 1) * TILE,
  w: (LEVEL_1_3_NICHE.lastCol - LEVEL_1_3_NICHE.firstCol + 1) * TILE,
  h: TILE,
}
const GOAL: ReachTarget = { kind: 'goal' }

/** A flat level: one empty row above one solid row, with the tiles the given columns carry. */
function flatRow(top: string): string[] {
  return [top, '#'.repeat(top.length)]
}

describe('the no-Echo climb seal', () => {
  it('proves the old 1-3 goal unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(LEVEL_ROWS), GOAL)
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
    // The barrier is well above the run-out: the climb cannot leave the lower level.
    expect(proof?.barrierRow).toBeGreaterThan(LEVEL_1_3_NICHE.ledgeRow)
  })

  it('proves the old 1-3 secret niche unreachable without an Echo', () => {
    const proof = proveClimbSealed(parseLevel(LEVEL_ROWS), NICHE)
    expect(proof).not.toBeNull()
    expect(proof?.reason).toContain('static proof')
  })

  it('refuses on a target the Echo-free climb genuinely reaches, never a false unreachable', () => {
    // A flat floor with the goal eight tiles along it. Walking there needs no Echo at all, so a seal
    // that proved this unreachable would be the one output it must never produce.
    const proof = proveClimbSealed(parseLevel(flatRow('S.......F')), GOAL)
    expect(proof).toBeNull()
  })

  it('refuses when a windmill could lift Pip past the barrier', () => {
    // A windmill one row above the floor, inside the spawn's own reach. The climb closure does not
    // model the wheel, so it must decline rather than claim a proof it cannot stand behind.
    const proof = proveClimbSealed(parseLevel(flatRow('S...m...F')), GOAL)
    expect(proof).toBeNull()
  })

  it('derives the verdict from the map: a staircase to the niche removes the proof', () => {
    // Same target, same seal, different map. If the seal were keyed on the target's identity rather
    // than its geometry, this mutation would leave it proving `unreachable` — a hard-coded seal.
    const staircased = staircaseToNiche(LEVEL_ROWS)
    expect(proveClimbSealed(parseLevel(LEVEL_ROWS), NICHE)).not.toBeNull()
    expect(proveClimbSealed(parseLevel(staircased), NICHE)).toBeNull()
  })
})

/**
 * The old 1-3's rows with a solid staircase cut from the first-lift step (col 86, row 57) up to a flat shelf at
 * row 14 running to the niche's mouth. Every step is one or two rows — trivially within an Echo-free
 * jump — so the niche becomes reachable and the seal must stop proving it.
 *
 * The shelf is at row 14, sixteen rows above the windmill's hub (row 30), so the mutation does not
 * land inside the wheel's influence and the null it produces is reachability, not the device bail-out.
 */
function staircaseToNiche(rows: readonly string[]): string[] {
  const grid = rows.map((row) => row.split(''))
  const startCol = 86
  const startRow = 57
  const shelfCol = 150
  const shelfRow = 14
  const lastCol = LEVEL_1_3_NICHE.firstCol + 2
  for (let col = startCol; col <= lastCol; col++) {
    const top =
      col <= shelfCol
        ? startRow - Math.round(((col - startCol) * (startRow - shelfRow)) / (shelfCol - startCol))
        : shelfRow
    for (let row = top; row < grid.length; row++) grid[row][col] = '#'
  }
  return grid.map((row) => row.join(''))
}
