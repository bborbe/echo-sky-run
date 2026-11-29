/**
 * Level 1-2's idea density, measured off its own segment and ground tables — the two tests
 * [[Platformer Level Rating Guide]] criterion 13 adds, and the pair the previous rebuild was missing.
 *
 * The previous criterion ("longest flat run ≤ 45 columns") was satisfiable by a uniform staircase:
 * every stretch was 24 columns, so nothing was flat and the level was still one repeated step. These
 * two read the *purpose* of each stretch instead — how many distinct ideas the level contains, and
 * whether its floor repeats one height change.
 */

import { describe, expect, it } from 'vitest'
import { LEVEL_1_2_COLS, LEVEL_1_2_GROUND, LEVEL_1_2_SECTION_BOUNDS, LEVEL_1_2_SEGMENTS } from './level1-2.level.ts'
import { heightDeltas, ideaReport, longestRepeat } from '../toolkit/variety.ts'

const IDEAS = ideaReport(LEVEL_1_2_SEGMENTS, 100, 'echo-door')
const DELTAS = heightDeltas(LEVEL_1_2_GROUND)

describe('level 1-2 carries several distinct ideas', () => {
  it('declares at least four distinct segment labels', () => {
    expect(IDEAS.distinct.length, JSON.stringify(IDEAS.counts)).toBeGreaterThanOrEqual(4)
  })

  it('uses no idea more than twice', () => {
    const overused = Object.entries(IDEAS.counts).filter(([, count]) => count > 2)
    expect(overused, JSON.stringify(IDEAS.counts)).toEqual([])
  })

  it('puts at least two ideas besides the door challenge in the first third', () => {
    // "Only the opening is real" is the failure this measures: the first 100 columns must teach more
    // than the level's own opener.
    expect(IDEAS.earlyLabels.length, JSON.stringify(IDEAS.earlyLabels)).toBeGreaterThanOrEqual(2)
  })

  it('covers the level from end to end, in order, with no overlap', () => {
    const sorted = [...LEVEL_1_2_SEGMENTS].sort((a, b) => a.firstCol - b.firstCol)
    expect(sorted[0].firstCol).toBe(0)
    expect(sorted[sorted.length - 1].lastCol).toBe(LEVEL_1_2_COLS - 1)
    // A gap is legal only where a pit sits between two beats; two segments sharing a column is not.
    for (let i = 1; i < sorted.length; i++) expect(sorted[i].firstCol).toBeGreaterThan(sorted[i - 1].lastCol)
  })

  it('has no run of three identical consecutive row-deltas', () => {
    // "Only stairs" is a run of identical height changes. Three in a row is the bar; the previous
    // level had eight `-1`s.
    expect(longestRepeat(DELTAS), JSON.stringify(DELTAS)).toBeLessThanOrEqual(2)
  })

  it('has a height-delta sequence that is not empty, so the check can actually fire', () => {
    expect(DELTAS.length).toBeGreaterThanOrEqual(6)
  })

  it('splits the run at every beat after the opening, so the section sheet has sections', () => {
    // Without these the results screen reports no per-beat durations for 1-2, and the section sheet
    // the level ships on has nothing to attach to its rows. One boundary per beat, at the beat's own
    // first column, strictly ascending and inside the level.
    expect(LEVEL_1_2_SECTION_BOUNDS.length).toBe(LEVEL_1_2_SEGMENTS.length - 1)
    const beatStarts = LEVEL_1_2_SEGMENTS.slice(1).map((segment) => segment.firstCol)
    expect(LEVEL_1_2_SECTION_BOUNDS).toEqual(beatStarts.map((col) => col * 16))
    for (let i = 1; i < LEVEL_1_2_SECTION_BOUNDS.length; i++) {
      expect(LEVEL_1_2_SECTION_BOUNDS[i]).toBeGreaterThan(LEVEL_1_2_SECTION_BOUNDS[i - 1])
    }
    expect(LEVEL_1_2_SECTION_BOUNDS[LEVEL_1_2_SECTION_BOUNDS.length - 1]).toBeLessThan(LEVEL_1_2_COLS * 16)
  })
})
