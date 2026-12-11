/**
 * The world-completion predicate: true when every level in a world's drawn node set is cleared.
 *
 * A level is cleared when the save holds a best time for it, **or** when it was skipped with the
 * assist — operator decision 2026-12-11: a skipped level counts as cleared for the 100 % marker,
 * while its best-time entry stays empty. The set is a parameter (defaulting to world 1's drawn
 * nodes) so the predicate reads the map's own list, and a test can add a synthetic level and watch
 * the marker turn off without editing the predicate.
 */
import { MAP_NODE_IDS } from './map.ts'
import { bestTimeFor, isSkipped, type Save } from '../save/save.ts'

/** True when `id` is cleared: a recorded best time, or a skip with the assist. */
export function isLevelCleared(save: Save, id: string): boolean {
  return bestTimeFor(save, id) !== null || isSkipped(save, id)
}

/**
 * True when every id in `ids` is cleared. Defaults to world 1's drawn nodes (`MAP_NODE_IDS`), so the
 * map's marker and the goal's "all levels done" agree on the same set.
 */
export function worldCleared(save: Save, ids: readonly string[] = MAP_NODE_IDS): boolean {
  return ids.every((id) => isLevelCleared(save, id))
}
