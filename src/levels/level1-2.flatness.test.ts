/**
 * Level 1-2 varies within itself: no flat stretch longer than 45 columns, and two pits that are not
 * the same jump twice. These are the two invariants [[Rebuild the Repetitive Stretches in Echo Sky
 * Run Levels 1-2 and 1-3]] adds, measured off the real tile grid rather than the builder's intent.
 *
 * The flat-run measure is `src/toolkit/flatness.ts`: a maximal run of columns sharing one floor row,
 * broken by a pit or a height change. The old level sat on one row for 89 columns (and longer); the
 * rebuild breaks the route every ~24 columns, so the longest run is well under the 45-column bar.
 */

import { describe, expect, it } from 'vitest'
import { isSolid, parseLevel, tileAt } from '../physics/tilemap.ts'
import { findPits } from '../toolkit/level.ts'
import { flatRuns, longestFlatRun } from '../toolkit/flatness.ts'
import { LEVEL_1_2_PITS, LEVEL_1_2_ROWS } from './level1-2.level.ts'

const MAP = parseLevel(LEVEL_1_2_ROWS)

/** The first solid row in `col`, searching from the top — the landing row after a pit. */
function floorRowFromTop(col: number): number {
  for (let row = 0; row < MAP.rows; row++) if (isSolid(tileAt(MAP, col, row))) return row
  return MAP.rows
}

describe('level 1-2 varies within itself', () => {
  it('has no flat stretch longer than 45 columns', () => {
    const longest = longestFlatRun(MAP)
    const cols = longest?.cols ?? Number.POSITIVE_INFINITY
    expect(cols, JSON.stringify(flatRuns(MAP))).toBeLessThanOrEqual(45)
  })

  it('has exactly two pits, and they are not the same jump twice', () => {
    const pits = findPits(MAP)
    expect(pits).toHaveLength(2)
    // The declared pits are the measured ones, so the metadata cannot drift from the grid.
    expect(pits.map((pit) => ({ firstCol: pit.firstCol, lastCol: pit.lastCol }))).toEqual(
      LEVEL_1_2_PITS.map((pit) => ({ firstCol: pit.firstCol, lastCol: pit.lastCol })),
    )

    const [first, second] = pits
    const firstWidth = first.lastCol - first.firstCol + 1
    const secondWidth = second.lastCol - second.firstCol + 1
    const firstLanding = floorRowFromTop(first.lastCol + 1)
    const secondLanding = floorRowFromTop(second.lastCol + 1)

    // Different width OR different landing height: the two crossings are two different actions.
    const differ = firstWidth !== secondWidth || firstLanding !== secondLanding
    expect(differ, JSON.stringify({ firstWidth, secondWidth, firstLanding, secondLanding })).toBe(true)
  })
})
