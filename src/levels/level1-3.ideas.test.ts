/**
 * Level 1-3's idea density, measured off its own segment and ground tables — the two tests
 * [[Platformer Level Rating Guide]] criterion 13 adds. The old climb was one 12×3 riser played
 * twenty times and passed a "shape variety" check; these read how many distinct ideas the level
 * contains and whether its floor repeats one height change.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_1_3_COLS, LEVEL_1_3_GROUND, LEVEL_1_3_SEGMENTS, LEVEL_1_3_SECTION_BOUNDS } from './level1-3.level.ts'
import { heightDeltas, ideaReport, longestRepeat } from '../toolkit/variety.ts'

const IDEAS = ideaReport(LEVEL_1_3_SEGMENTS, 100, 'drop-in')
const DELTAS = heightDeltas(LEVEL_1_3_GROUND)

describe('level 1-3 carries several distinct ideas', () => {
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
    const sorted = [...LEVEL_1_3_SEGMENTS].sort((a, b) => a.firstCol - b.firstCol)
    expect(sorted[0].firstCol).toBe(0)
    expect(sorted[sorted.length - 1].lastCol).toBe(LEVEL_1_3_COLS - 1)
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
    expect(LEVEL_1_3_SECTION_BOUNDS.length).toBe(LEVEL_1_3_SEGMENTS.length - 1)
    const beatStarts = LEVEL_1_3_SEGMENTS.slice(1).map((segment) => segment.firstCol)
    expect(LEVEL_1_3_SECTION_BOUNDS).toEqual(beatStarts.map((col) => col * 16))
    for (let i = 1; i < LEVEL_1_3_SECTION_BOUNDS.length; i++) {
      expect(LEVEL_1_3_SECTION_BOUNDS[i]).toBeGreaterThan(LEVEL_1_3_SECTION_BOUNDS[i - 1])
    }
    expect(LEVEL_1_3_SECTION_BOUNDS[LEVEL_1_3_SECTION_BOUNDS.length - 1]).toBeLessThan(LEVEL_1_3_COLS * 16)
  })
})
