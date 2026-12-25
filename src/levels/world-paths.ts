/**
 * Each world's linear completion path, in play order, keyed by the world's set name.
 *
 * The map draws these nodes whether or not each one is built, and the catalogue reads the same lists to
 * tell whether a world has finished: a world whose path still has unbuilt levels has no last level yet.
 * They live here rather than in `map.ts` so `catalogue.ts` can read them without importing the map, which
 * imports the catalogue.
 */
import { LEVEL_2_B_ID } from './level2-B.level.ts'
import { LEVEL_3_B_ID } from './level3-B.level.ts'
import { LEVEL_4_B_ID } from './level4-B.level.ts'
import { LEVEL_BARON_ID } from './levelBaron.level.ts'

/** World 1's path, in play order. The map shows these nodes whether or not each one is built. */
export const WORLD1_PATH: readonly string[] = ['1-1', '1-2', '1-3', '1-4', LEVEL_BARON_ID]

/** World 2's path, in play order — the momentum world's four levels and the Ferrier's berth. */
export const WORLD2_PATH: readonly string[] = ['2-1', '2-2', '2-3', '2-4', LEVEL_2_B_ID]

/** World 3's path, in play order — Prism Hollow's four levels and the Prism Keeper. */
export const WORLD3_PATH: readonly string[] = ['3-1', '3-2', '3-3', '3-4', LEVEL_3_B_ID]

/** World 4's path, in play order — Tempest Works' four levels and the Stormwright's rig. */
export const WORLD4_PATH: readonly string[] = ['4-1', '4-2', '4-3', '4-4', LEVEL_4_B_ID]

/**
 * World 5's path, in play order — the Crown of Hours' four levels and the Clockmaker's tile 5-B after them,
 * as World 4's path ends on the Stormwright's 4-B. While 5-B is not built the path still has an unbuilt
 * level, so 5-4 is not the world's last level: its clear shows the ordinary results, never a world clear.
 */
export const WORLD5_PATH: readonly string[] = ['5-1', '5-2', '5-3', '5-4', '5-B']

/** Every world's path by its set name — the catalogue's `LevelMeta.set`. */
export const WORLD_PATHS: Readonly<Record<string, readonly string[]>> = {
  'WORLD 1': WORLD1_PATH,
  'WORLD 2': WORLD2_PATH,
  'WORLD 3': WORLD3_PATH,
  'WORLD 4': WORLD4_PATH,
  'WORLD 5': WORLD5_PATH,
}
