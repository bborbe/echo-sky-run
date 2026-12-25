import { hasClearTime, isSkipped, isUnlocked, unlockLevel, type Save } from '../save/save.ts'
import { LEVEL_CATALOGUE } from './catalogue.ts'
import { areaForLevel, completeLevel } from './map.ts'
import { WORLD5_PATH } from './world-paths.ts'

/**
 * A save brought up to date with the levels added since it was written: whatever a finished (or skipped)
 * level opens today is open. Clearing a level writes the unlock once, so without this a player who
 * finished 2-2 before 2-3 existed would find 2-3 locked until 2-2 is won again.
 *
 * What a level opens is asked of `completeLevel` itself, on an empty save, so there is no second rule
 * here to keep in step with the paths. Only finished levels count, never merely open ones.
 * A finished level on a world's path is open itself, too: a link starts any level, so a save can hold the time of
 * one it never unlocked, as every save with a time of Gale Crossing, the old 4-1, does.
 * A save whose 5-1 is unlocked, has a clear time or is skipped also opens 4-B: 5-1's direct link lets a
 * player reach World 5 without ever finishing 4-4, and the Stormwright's rig stands behind 4-4 on the path.
 * That 4-B is inserted just before the first World 5 entry, not appended, so the list stays in progression
 * order and the tile list still opens on the newest level reached (5-1, not 4-B).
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
  if (isUnlocked(save, '5-1') || hasClearTime(save, '5-1') || isSkipped(save, '5-1')) next = unlockBeforeWorld5(next, '4-B')
  return next
}

/**
 * Puts `id` just before the first World 5 entry in the list, or at its end when there is none. A list
 * that already holds `id` before every World 5 entry is returned unchanged; one that holds it after a
 * World 5 entry is repaired by moving it, since an earlier build appended it there.
 */
function unlockBeforeWorld5(save: Save, id: string): Save {
  if (save.unlockedLevels === undefined) return unlockLevel(save, id)
  const list = save.unlockedLevels
  const at = list.findIndex((entry) => WORLD5_PATH.includes(entry))
  const held = list.indexOf(id)
  if (held >= 0 && (at < 0 || held < at)) return save
  const rest = held >= 0 ? list.filter((_, i) => i !== held) : list
  const target = at < 0 ? rest.length : rest.findIndex((entry) => WORLD5_PATH.includes(entry))
  const unlockedLevels = target < 0 ? [...rest, id] : [...rest.slice(0, target), id, ...rest.slice(target)]
  return { ...save, unlockedLevels }
}
