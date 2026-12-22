/**
 * Level 1-3's idea density, measured off its own segment and ground tables — the two tests
 * [[Platformer Level Rating Guide]] criterion 13 adds. The old climb was one 12×3 riser played
 * twenty times and passed a "shape variety" check; these read how many distinct ideas the level
 * contains and whether its floor repeats one height change.
 */

import { describe, expect, it } from 'vitest'
import { OLD_LEVEL_1_3_COLS, OLD_LEVEL_1_3_GROUND, OLD_LEVEL_1_3_SEGMENTS, OLD_LEVEL_1_3_SECTION_BOUNDS } from './old-level1-3.ts'
import { OLD_LEVEL_1_3_ROWS } from './old-level1-3.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { heightDeltas, ideaReport, longestRepeat } from '../../toolkit/variety.ts'

const IDEAS = ideaReport(OLD_LEVEL_1_3_SEGMENTS, 100, 'drop-in')
const DELTAS = heightDeltas(OLD_LEVEL_1_3_GROUND)

describe("the old level 1-3's shape, asserted rather than quoted", () => {
  // The floor of each column: scanning down from the terrace's own row, the first solid tile. A carved
  // gap lowers its columns' floor to the catch floor; a kerb stands on the floor and does not move it.
  const map = parseLevel(OLD_LEVEL_1_3_ROWS)
  const nominal = new Map<number, number>()
  for (const run of OLD_LEVEL_1_3_GROUND) {
    for (let col = run.firstCol; col <= run.lastCol; col++) nominal.set(col, run.row)
  }
  const floorOf = (col: number): number | null => {
    for (let row = nominal.get(col) ?? 0; row < map.rows; row++) if (isSolid(tileAt(map, col, row))) return row
    return null
  }
  const runs: { first: number; last: number; row: number }[] = []
  let first = 0
  let row = floorOf(0)
  for (let col = 1; col <= map.cols; col++) {
    const next = col < map.cols ? floorOf(col) : Number.NaN
    if (next !== row) {
      if (row !== null) runs.push({ first, last: col - 1, row })
      first = col
      row = next
    }
  }

  it('is 240 columns of walk and 55 tiles of ascent', () => {
    expect(OLD_LEVEL_1_3_COLS).toBe(240)
    const rows = runs.map((run) => run.row)
    expect(Math.max(...rows) - Math.min(...rows)).toBe(55)
  })

  it('has eight major landings: contiguous floors of six columns or more', () => {
    // Eight, at the top of SC1's 6-8. The fork's row-49 floor is not one: the lift's landing carve
    // (cols 90-93) and the bridge's gap (99-108) leave only 87-89 and 94-98. The bridge's catch floor
    // (101-108 at row 55) is one — it is 8 columns wide, which is what makes the miss forgiving. The
    // side room's entrance (col 31) breaks the wind-lesson landing in two. The one-way lip over the
    // crest is not a solid floor, so the rim, the summit and the run-out are one floor at row 20.
    const major = runs.filter((run) => run.last - run.first + 1 >= 6).map((run) => `${run.first}-${run.last}@${run.row}`)
    expect(major).toEqual([
      '0-25@75',
      '32-54@68',
      '58-83@61',
      '101-108@55',
      '109-123@46',
      '124-149@42',
      '153-170@35',
      '171-239@20',
    ])
  })

  it('splits into the seven beats the task quotes, at their first columns', () => {
    expect(OLD_LEVEL_1_3_SEGMENTS.map((segment) => `${segment.firstCol}-${segment.lastCol}`)).toEqual([
      '0-28',
      '29-57',
      '58-93',
      '94-123',
      '124-152',
      '153-173',
      '174-239',
    ])
  })
})

describe('the old level 1-3 carries several distinct ideas', () => {
  it('declares at least four distinct segment labels', () => {
    expect(IDEAS.distinct.length, JSON.stringify(IDEAS.counts)).toBeGreaterThanOrEqual(4)
  })

  it('uses no idea more than twice', () => {
    const overused = Object.entries(IDEAS.counts).filter(([, count]) => count > 2)
    expect(overused, JSON.stringify(IDEAS.counts)).toEqual([])
  })

  it('puts at least two ideas besides the opener in the first third', () => {
    expect(IDEAS.earlyLabels.length, JSON.stringify(IDEAS.earlyLabels)).toBeGreaterThanOrEqual(2)
  })

  it('covers the level from end to end, in order, with no overlap', () => {
    const sorted = [...OLD_LEVEL_1_3_SEGMENTS].sort((a, b) => a.firstCol - b.firstCol)
    expect(sorted[0].firstCol).toBe(0)
    expect(sorted[sorted.length - 1].lastCol).toBe(OLD_LEVEL_1_3_COLS - 1)
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].firstCol).toBe(sorted[i - 1].lastCol + 1)
  })

  it('has no run of three identical consecutive row-deltas', () => {
    expect(longestRepeat(DELTAS), JSON.stringify(DELTAS)).toBeLessThanOrEqual(2)
  })

  it('has a height-delta sequence that is not empty, so the check can actually fire', () => {
    expect(DELTAS.length).toBeGreaterThanOrEqual(6)
  })

  it('splits the run at every beat after the opening, so the section sheet has sections', () => {
    // Without these the results screen reports no per-beat durations for 1-3, and the section sheet
    // the level ships on has nothing to attach to its rows. One boundary per beat, at the beat's own
    // first column, strictly ascending and inside the level.
    expect(OLD_LEVEL_1_3_SECTION_BOUNDS.length).toBe(OLD_LEVEL_1_3_SEGMENTS.length - 1)
    const beatStarts = OLD_LEVEL_1_3_SEGMENTS.slice(1).map((segment) => segment.firstCol)
    expect(OLD_LEVEL_1_3_SECTION_BOUNDS).toEqual(beatStarts.map((col) => col * 16))
    for (let i = 1; i < OLD_LEVEL_1_3_SECTION_BOUNDS.length; i++) {
      expect(OLD_LEVEL_1_3_SECTION_BOUNDS[i]).toBeGreaterThan(OLD_LEVEL_1_3_SECTION_BOUNDS[i - 1])
    }
    expect(OLD_LEVEL_1_3_SECTION_BOUNDS[OLD_LEVEL_1_3_SECTION_BOUNDS.length - 1]).toBeLessThan(OLD_LEVEL_1_3_COLS * 16)
  })
})
