/**
 * Check O (rating guide criterion 14): a power-up reached while Super grants nothing. The controls
 * below differ only in whether the `?` block sits before or after the checkpoint, and whether a
 * hazard stands between — the three cases the criterion scores.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_2_ROWS } from '../levels/fixtures/old-level1-2.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { classifyPowerUps, powerUpColumns, powerUpReport } from './powerup.ts'

const COLS = 24

/**
 * A two-row grid: the `?` and an optional hazard on the top row, spawn/checkpoint/goal on the bottom.
 * Only the columns matter to the check, so the grid needs no floor or playability.
 */
function tinyLevel(checkpointCol: number, powerUpCol: number, hazardCol?: number): string[] {
  const top = Array.from({ length: COLS }, () => '.')
  top[powerUpCol] = '?'
  if (hazardCol !== undefined) top[hazardCol] = 'g'
  const bottom = Array.from({ length: COLS }, () => '.')
  bottom[1] = 'S'
  bottom[checkpointCol] = 'C'
  bottom[COLS - 2] = 'F'
  return [top.join(''), bottom.join('')]
}

describe('power-up utility (check O)', () => {
  it('flags a power-up reached while Super as dead (known-positive control)', () => {
    const report = classifyPowerUps([10], 4, [])
    expect(report.dead).toEqual([10])
    expect(report.earned).toEqual([])
  })

  it('passes a power-up reached while Small', () => {
    const report = classifyPowerUps([10], 12, [])
    expect(report.earned).toEqual([10])
    expect(report.dead).toEqual([])
  })

  it('marks a power-up after the checkpoint with a hazard between as marginal', () => {
    expect(classifyPowerUps([12], 4, [8]).marginal).toEqual([12])
  })

  it('earns every power-up when the level has no checkpoint', () => {
    expect(classifyPowerUps([10], null, []).earned).toEqual([10])
  })

  it('fails a level whose power-up sits after the midpoint flag with no enemy between', () => {
    // The midpoint flag (column 12 of 24) makes Pip Super, so the `?` at column 16 grants nothing.
    expect(powerUpReport(parseLevel(tinyLevel(12, 16))).dead).toEqual([16])
  })

  it('passes a corrected layout that moves the power-up before the midpoint flag', () => {
    // Reaching column 4 while still Small, the `?` grants Super — the layout criterion 14 rewards.
    expect(powerUpReport(parseLevel(tinyLevel(12, 4))).earned).toEqual([4])
  })

  it('goes by the flag a level names: a `?` between the first flag past the middle and the named one still grants Super', () => {
    const rows = ['........................', 'S...........C..?....C.F.', '########################']
    expect(powerUpReport(parseLevel(rows)).dead).toEqual([15])
    expect(powerUpReport(parseLevel(rows), { superFlagCol: 20 })).toEqual({ dead: [], marginal: [], earned: [15] })
  })

  it('earns a power-up after an early respawn point, which grants no Super', () => {
    // A `C` before the midpoint is a pure respawn: Pip passes it Small, so the `?` still matters.
    expect(powerUpReport(parseLevel(tinyLevel(4, 16))).earned).toEqual([16])
  })

  it("reads every `?` block column from a level's grid", () => {
    expect(powerUpColumns(parseLevel(OLD_LEVEL_1_2_ROWS))).toEqual([23, 114, 133])
  })
})
