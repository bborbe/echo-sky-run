/**
 * `sectionBoundsFor` reads each level's bounds from its own catalogue entry, so the results screen
 * splits a run per beat for every shipped level and a new level needs no edit to the shell.
 */
import { describe, expect, it } from 'vitest'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { LEVEL_1_1_SECTION_BOUNDS } from './level1-1.level.ts'
import { LEVEL_1_2_SECTION_BOUNDS } from './level1-2.level.ts'
import { LEVEL_1_3_SECTION_BOUNDS } from './level1-3.level.ts'
import { sectionBoundsFor } from './section-bounds.ts'

describe('sectionBoundsFor reads the catalogue', () => {
  it('resolves each shipped level to its own declared bounds', () => {
    expect(sectionBoundsFor('1-1')).toEqual(LEVEL_1_1_SECTION_BOUNDS)
    expect(sectionBoundsFor('1-2')).toEqual(LEVEL_1_2_SECTION_BOUNDS)
    expect(sectionBoundsFor('1-3')).toEqual(LEVEL_1_3_SECTION_BOUNDS)
  })

  it('gives 1-3 its ten per-beat bounds rather than an empty list', () => {
    // Before this fix 1-3 fell through the shell's if-chain to [], so the results screen drew one
    // whole-run section and the per-beat sheet had nothing to attach to.
    expect(sectionBoundsFor('1-3').length).toBe(10)
  })

  it("agrees with every level's own catalogue entry, so a new level needs no shell edit", () => {
    // Iterating the catalogue — not a hardcoded id list — is what makes this discriminating: a level
    // added to the catalogue resolves its bounds with no change to sectionBoundsFor.
    for (const level of LEVEL_CATALOGUE) {
      expect(sectionBoundsFor(level.id), level.id).toEqual(level.sectionBounds ?? [])
    }
  })

  it('returns no bounds for an unknown level', () => {
    expect(sectionBoundsFor('9-9')).toEqual([])
  })
})
