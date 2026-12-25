/**
 * The x boundaries a level splits its run at, in pixels, read from the level's own catalogue entry.
 * A level declares its bounds beside its rows (`LEVEL_META.sectionBounds`), so the results screen
 * resolves them from the catalogue and a new level needs no edit here or in `main.ts`.
 */
import { findLevel } from './catalogue.ts'

/** The section boundaries a level splits its run at, in x pixels. Empty for a level with none. */
export function sectionBoundsFor(levelId: string): readonly number[] {
  return findLevel(levelId)?.sectionBounds ?? []
}

/** The boundaries that record on the flag's claim rather than the first x crossing. Empty for a level with none. */
export function sectionClaimBoundsFor(levelId: string): readonly number[] {
  return findLevel(levelId)?.sectionClaimBounds ?? []
}
