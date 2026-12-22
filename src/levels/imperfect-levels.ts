/**
 * Which levels the imperfect player (`make imperfect`, `?imperfect=<seed>`) can play, and with which
 * Echo spots. The command line and the browser read the same answer, so a seed plays the same stream in
 * both.
 *
 * It is the rightward autopilot made human-shaped, so it cannot play a level that turns round: on 1-1 it
 * would run past the mill and never clear, and its report would describe the bot instead of the level.
 * It refuses there and on 1-2, 1-3 and 1-4, whose ways turn round too, and on 2-1, where it cannot ride a moving
 * Echo. Its default is the old 1-1, the layout the
 * learned agent plays too.
 */
import { resolveEchoPlacements } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { levelRouteFor } from './autopilot-routes.ts'
import { OLD_LEVEL_1_1_PROFILE } from './fixtures/old-level1-1.ts'
import { FUN_LEVELS } from './fun-levels.ts'

export const IMPERFECT_DEFAULT_LEVEL = 'test-old-1-1'

/** False for a level the imperfect player has no way to clear: one only its own scripted route can. */
export function imperfectPlays(levelId: string): boolean {
  return levelRouteFor(levelId) === undefined
}

/** What to tell somebody who asks for a level it cannot play. */
export function imperfectRefusal(levelId: string): string {
  return `No imperfect player for ${levelId}: it only runs right and jumps, and this level needs a way of its own. Try ${IMPERFECT_DEFAULT_LEVEL}.`
}

/** The profile and section bounds a run is measured with, or undefined when there is no such run. */
export function imperfectLevel(
  levelId: string,
): { readonly profile: LevelToolkitProfile; readonly beatsPx: readonly number[] } | undefined {
  if (levelId === IMPERFECT_DEFAULT_LEVEL) {
    return { profile: OLD_LEVEL_1_1_PROFILE, beatsPx: OLD_LEVEL_1_1_PROFILE.sectionBounds ?? [] }
  }
  if (!imperfectPlays(levelId)) return undefined
  const level = FUN_LEVELS.find((entry) => entry.id === levelId)
  return level === undefined ? undefined : { profile: level.profile, beatsPx: level.declaredBounds ?? [] }
}

/** The Echo spots of the casual (no-sprint) run; none for a room without a profile. */
export function imperfectPlacementsFor(levelId: string): readonly number[] {
  const level = imperfectLevel(levelId)
  return level === undefined ? [] : resolveEchoPlacements(level.profile, {}, false)
}
