import { hasClearTime, isSkipped, unlockLevel, type Save } from '../save/save.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { areaForLevel, completeLevel } from './map.ts'

/**
 * A save brought up to date with the levels added since it was written: whatever a finished (or skipped)
 * level opens today is open. Clearing a level writes the unlock once, so without this a player who
 * finished 2-2 before 2-3 existed would find 2-3 locked until 2-2 is won again.
 *
 * What a level opens is asked of `completeLevel` itself, on an empty save, so there is no second rule
 * here to keep in step with the paths. Only finished levels count, never merely open ones.
 * A finished level on a world's path is open itself, too: a link starts any level, so a save can hold the time of
 * one it never unlocked, as every save with a time of Gale Crossing, the old 4-1, does.
 * Returns the same object when there is nothing to add, so a caller can skip the write.
 */
export function openBehindFinished(save: Save): Save {
  let next = save
  for (const { id } of LEVEL_CATALOGUE) {
    if (!hasClearTime(save, id) && !isSkipped(save, id)) continue
    if (areaForLevel(id)?.path.includes(id) === true) next = unlockLevel(next, id)
    const opened = completeLevel({ version: save.version, bestSeconds: null, unlockedLevels: [] }, id, 1).unlockedLevels
    for (const after of opened ?? []) next = unlockLevel(next, after)
  }
  return next
}
