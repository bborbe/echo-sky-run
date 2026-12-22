/**
 * Level 1-2 varies within itself, measured off the real tile grid on every storey (`storeyRuns`).
 *
 * The old 1-2 was one floor of some 300 columns and its limit was 45 flat ones, which a level 57 columns
 * wide could hardly break. The limit here is one view: a player never has a whole screen of flat floor
 * before him. The old level's two pits, which had to differ, are three gates now.
 */

import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { logicalViewWidth } from '../render/camera.ts'
import { TOOLKIT_VIEWPORT } from '../toolkit/autopilot.ts'
import { storeyRuns } from '../toolkit/flatness.ts'
import { CELLAR_ROW, GATE, GRANARY_ROW, LEVEL_1_2_ROWS, LOFT_ROW, RACE_ROW, STREET_ROW, SWITCH } from './level1-2.level.ts'

/** Whole tiles across the narrowest view the toolkit uses. */
const VIEW_COLS = Math.floor(logicalViewWidth(TOOLKIT_VIEWPORT.width, TOOLKIT_VIEWPORT.height) / TILE)

const tooLong = (rows: readonly string[]): string[] =>
  storeyRuns(parseLevel(rows)).filter((run) => run.cols >= VIEW_COLS).map((run) => `row ${run.row}, cols ${run.firstCol}-${run.lastCol}`)

describe('level 1-2 varies within itself', () => {
  it('has no flat floor as wide as the view, on any storey', () => {
    expect(VIEW_COLS).toBe(24)
    // The measure sees the rooms: the street, the race through its open gate, and the long cellar.
    const runs = storeyRuns(parseLevel(LEVEL_1_2_ROWS))
    for (const row of [STREET_ROW, GRANARY_ROW, LOFT_ROW, RACE_ROW, CELLAR_ROW]) expect(runs.some((run) => run.row === row), `row ${row}`).toBe(true)
    expect(tooLong(LEVEL_1_2_ROWS)).toEqual([])
  })

  it('would flag the long cellar with its steps and planks levelled (control)', () => {
    const levelled = LEVEL_1_2_ROWS.map((row, r) =>
      r >= 24 && r < CELLAR_ROW ? row.slice(0, 26) + row.slice(26, 56).replace(/[#=]/g, '.') + row.slice(56) : row,
    )
    expect(tooLong(levelled)).toEqual([`row ${CELLAR_ROW}, cols 20-55`])
  })

  it('counts planks as floor, also where they carry on a solid one', () => {
    const run = (row: string): unknown => storeyRuns(parseLevel(['......', row]))
    expect(run('.====.')).toEqual([{ firstCol: 1, lastCol: 4, cols: 4, row: 1 }])
    expect(run('##==..')).toEqual([{ firstCol: 0, lastCol: 3, cols: 4, row: 1 }])
  })

  it('asks something else at each of its three gates: no two alike in the drop, the way or the width', () => {
    // From the floor a gear is jumped at from: how far down to its gate, how far along, how wide the gate is.
    const floors = { granary: GRANARY_ROW, cellar: CELLAR_ROW - 4, race: LOFT_ROW }
    const asks = (['granary', 'cellar', 'race'] as const).map((name) => {
      const gate = GATE[name]
      const gear = SWITCH[name].col
      return {
        drop: gate.toRow + 1 - floors[name],
        way: gear > gate.toCol ? gear - gate.toCol : gate.fromCol - gear,
        width: gate.toCol - gate.fromCol + 1,
      }
    })
    expect(asks).toEqual([
      { drop: 0, way: 5, width: 1 },
      { drop: 4, way: 8, width: 1 },
      { drop: 3, way: 12, width: 3 },
    ])
  })
})
