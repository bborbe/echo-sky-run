/**
 * The completion predicates: what a world has collected, and whether the bonus world is unlocked.
 *
 * Two different questions live here and they are deliberately not the same one.
 *
 *  - `worldCleared` asks "has the player finished this world's levels" — the map's per-world marker.
 *  - `worldCompletion` asks "how much of this world has the player *collected*" — Relic Coins and
 *    secret exits — which is what the map's `n/m` header reads and what the bonus world gates on.
 *
 * A level is cleared when the save holds a best time for it, **or** when it was skipped with the
 * assist — operator decision 2026-12-11: a skipped level counts as cleared for the marker, while its
 * best-time entry stays empty. A level cleared before its layout was rebuilt stays cleared, although
 * it has no best time on the new layout yet. The set is a parameter so the predicate reads the catalogue's own
 * grouping, and a test can add a synthetic level and watch a total move without editing this file.
 */
import { bonusTileGroup, groupBySet, LEVEL_CATALOGUE, tileGroups, type LevelEntry, type TileGroup } from './catalogue.ts'
import { levelHasSecretExit, MAP_NODE_IDS, relicCoinsInLevel } from './map.ts'
import { BONUS_WORLD_SET } from './world-paths.ts'
import { hasClearTime, isSkipped, recordSecretExit, relicsFor, secretExitsFor, type Save } from '../save/save.ts'

/** True when `id` is cleared: a clear time on any of its layouts, or a skip with the assist. */
export function isLevelCleared(save: Save, id: string): boolean {
  return hasClearTime(save, id) || isSkipped(save, id)
}

/**
 * True when every id in `ids` is cleared. Defaults to world 1's drawn nodes (`MAP_NODE_IDS`), so the
 * map's marker and the goal's "all levels done" agree on the same set.
 */
export function worldCleared(save: Save, ids: readonly string[] = MAP_NODE_IDS): boolean {
  return ids.every((id) => isLevelCleared(save, id))
}

/** The set's secret level — the level the set's secret exit unlocks — or undefined when it has none. */
function secretLevelOfSet(set: string, levels: readonly LevelEntry[]): LevelEntry | undefined {
  return levels.find((level) => level.set === set && level.role === 'secret')
}

/**
 * True when the player has found `level`'s secret exit.
 *
 * Two shapes count, and the second is what keeps an older save honest. The record is the direct
 * evidence: `secretExits[level.id] > 0`, written when the switch is touched. But a save written
 * before this schema carries no record at all, and yet a player who unlocked the set's secret level
 * necessarily touched that set's switch — so an explicitly unlocked secret level, on a level that
 * carries a switch, is the same event seen from the other side. Reading only the record would show a
 * veteran's 100 % world as incomplete.
 *
 * World 1 has two switches, 1-3's and 1-4's, and either opens 1-S. So the unlock speaks for one of them only:
 * for the set's first, the only one there was when such saves were written, and only while the save records no
 * exit in the set. With a record, the unlock came from there.
 *
 * The second shape reads `unlockedLevels` directly rather than through `isUnlocked`, and that
 * distinction is load-bearing: `isUnlocked` answers "may this be started", and an *untracked* save
 * (no list at all) answers yes to everything — so going through it would report a brand-new or
 * legacy save as having found every secret exit. Only an id the list actually names is evidence.
 */
export function secretExitFound(save: Save, level: LevelEntry, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): boolean {
  if (secretExitsFor(save, level.id) > 0) return true
  if (!levelHasSecretExit(level)) return false
  const secret = secretLevelOfSet(level.set, levels)
  if (secret === undefined || save.unlockedLevels?.includes(secret.id) !== true) return false
  const exits = levels.filter((other) => other.set === level.set && levelHasSecretExit(other))
  return exits[0]?.id === level.id && exits.every((other) => secretExitsFor(save, other.id) === 0)
}

/**
 * Record that `id`'s secret exit was found. An exit an older save only implies is written down first: the new
 * record would otherwise be read as where the unlock came from, and the old find would vanish from the map.
 */
export function recordFoundExit(save: Save, id: string, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): Save {
  const implied = levels.filter((level) => secretExitFound(save, level, levels))
  return recordSecretExit(implied.reduce((next, level) => recordSecretExit(next, level.id), save), id)
}

/** A `found / total` pair, as the map header draws it. */
export interface CompletionCount {
  readonly found: number
  readonly total: number
}

/** One level's collection state: its Relic Coins, and whether its secret exit is found. */
export interface LevelCompletion {
  /** Relic Coins collected, against the coins the level's own map places. */
  readonly relics: CompletionCount
  /** True once the exit is found, false while it is still hidden, null when the level holds no switch. */
  readonly secretExit: boolean | null
}

/**
 * The one Relic Coin count the coin bubble, the LEVEL CLEAR line and the level selection share: the
 * larger of the save's and this run's haul, floored, and clamped to the coins the level places. A
 * fractional or oversized saved value (the save reader accepts any finite number) reads the same here
 * as on the tile.
 */
export function relicFoundOf(saved: number, run: number, placed: number): number {
  const best = Math.max(Number.isFinite(saved) ? saved : 0, Number.isFinite(run) ? run : 0)
  return Math.max(0, Math.min(Math.max(0, placed), Math.floor(best)))
}

/**
 * One level's Relic Coin tally with this run's haul counted in: the rule `levelCompletion` reads with
 * no run, and the coin cue and the clear panel read with the run's own count.
 */
export function relicCountWithRun(save: Save, level: LevelEntry, runCollected = 0): CompletionCount {
  const placed = relicCoinsInLevel(level)
  return { found: relicFoundOf(relicsFor(save, level.id), runCollected, placed), total: placed }
}

/**
 * One level's collection state, read from the save against the coins its own map places. The single
 * per-level source the level selection draws from, and the one `worldCompletion` sums — so a level's
 * tile and its world's total can never count the same save two different ways.
 */
export function levelCompletion(save: Save, level: LevelEntry, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): LevelCompletion {
  return {
    relics: relicCountWithRun(save, level),
    secretExit: levelHasSecretExit(level) ? secretExitFound(save, level, levels) : null,
  }
}

/** One world's collection state, as the map's `n/m` header reads it. */
export interface WorldCompletion {
  /** The catalogue's `LevelMeta.set` for this world — `WORLD 1`, `WORLD 2`, … */
  readonly set: string
  /** Relic Coins collected across the world, against the coins its level maps place. */
  readonly relics: CompletionCount
  /** Secret exits found across the world, against the levels that place a switch. */
  readonly secretExits: CompletionCount
  /** Levels cleared across the world. Displayed alongside, but not part of the 100 % predicate. */
  readonly levels: CompletionCount
}

/**
 * Every world's collection state, derived from the catalogue's own set grouping.
 *
 * The denominator is `groupBySet(levels)` — the distinct `LevelMeta.set` values — so a new world
 * needs no edit here, and a level added to a world moves that world's total on the next read. The
 * Relic-Coin denominator is the coins the level maps really place (`relicCoinsInLevel`), so a level
 * without coins adds nothing. A set's secret level is included in its level list and its Relic Coins;
 * it contributes no secret exit of its own, because it *is* the exit's destination rather than a level
 * that holds a switch. The bonus world's set (`BONUS WORLD`) is left out entirely: it is the reward
 * for 100 %, never part of any total, so its levels can neither move the 100 % that opens it nor
 * show a tally of their own.
 */
export function worldCompletion(save: Save, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): readonly WorldCompletion[] {
  // The bonus world is the reward for 100 %, never part of a total: its own levels are left out of
  // every world's tally and of the 100 % sum, so nothing behind the gate can hold it shut or move
  // what a player has collected in Worlds 1 to 5 (the circular-gate trap).
  return groupBySet(levels.filter((level) => level.set !== BONUS_WORLD_SET)).map((group) => {
    let relicsFound = 0
    let relicsTotal = 0
    let secretExitsFound = 0
    let secretExitsTotal = 0
    let levelsCleared = 0
    for (const level of group.levels) {
      const one = levelCompletion(save, level, levels)
      relicsTotal += one.relics.total
      relicsFound += one.relics.found
      if (one.secretExit !== null) {
        secretExitsTotal += 1
        if (one.secretExit) secretExitsFound += 1
      }
      if (isLevelCleared(save, level.id)) levelsCleared += 1
    }
    return {
      set: group.set,
      relics: { found: relicsFound, total: relicsTotal },
      secretExits: { found: secretExitsFound, total: secretExitsTotal },
      levels: { found: levelsCleared, total: group.levels.length },
    }
  })
}

/** One world's tile row with its collection totals, as the level selection draws it. */
export interface LevelGroupView {
  readonly set: string
  readonly items: TileGroup['items']
  /**
   * The world's tally. Absent on the bonus world's row: the bonus set never counts into a total, so
   * its heading carries no `n/m` at all.
   */
  readonly completion?: WorldCompletion
  /** The row's own look, as `TileGroup.look`: the bonus world's snow, night and lamps. */
  readonly look?: TileGroup['look']
}

/**
 * The level selection's rows for a save: each tile carries its level's Relic Coins and secret-exit
 * state, and each world its totals — all read from `levelCompletion` / `worldCompletion`, so the
 * display never recounts a number of its own. A world that places no coins or exits still returns
 * its row with zero totals; the renderer draws no tally for it.
 *
 * The bonus world's row is appended after World 5 only once the save has unlocked it — before that
 * the grid is exactly the five worlds' rows. Its four tiles are B-1 to B-4, in The Thirteenth Hour's
 * own look; it carries no completion tally, because the bonus set stays out of every total.
 */
export function tileGroupsWithCompletion(
  save: Save,
  unlocked: (levelId: string) => boolean,
  levels: readonly LevelEntry[] = LEVEL_CATALOGUE,
  bonusUnlocked: boolean = bonusWorldUnlocked(save, levels),
): readonly LevelGroupView[] {
  const bySet = new Map(worldCompletion(save, levels).map((world) => [world.set, world]))
  const groups: LevelGroupView[] = []
  for (const group of tileGroups(unlocked, (level) => levelCompletion(save, level, levels))) {
    const completion = bySet.get(group.set)
    if (completion !== undefined) groups.push({ set: group.set, items: group.items, completion })
  }
  if (bonusUnlocked) {
    const bonus = bonusTileGroup()
    groups.push({ set: bonus.set, items: bonus.items, look: bonus.look })
  }
  return groups
}

/**
 * True when every Relic Coin the worlds' level maps place and every secret exit a player can reach
 * have been found — the bonus world's gate. One missing coin or one missing exit keeps it shut.
 *
 * Vacuous truth is refused on purpose. A catalogue with nothing to collect would otherwise report
 * 100 % and unlock the bonus world on a first run; requiring at least one collectable keeps the gate
 * real.
 *
 * The sum is over Worlds 1 to 5 alone: `worldCompletion` leaves the bonus set out of every total, so a
 * bonus level played, or even a coin placed in one, can never move the gate that opens it.
 */
export function bonusWorldUnlocked(save: Save, levels: readonly LevelEntry[] = LEVEL_CATALOGUE): boolean {
  const worlds = worldCompletion(save, levels)
  if (worlds.length === 0) return false
  const relicsTotal = worlds.reduce((n, world) => n + world.relics.total, 0)
  const relicsFound = worlds.reduce((n, world) => n + world.relics.found, 0)
  const exitsTotal = worlds.reduce((n, world) => n + world.secretExits.total, 0)
  const exitsFound = worlds.reduce((n, world) => n + world.secretExits.found, 0)
  return relicsTotal + exitsTotal > 0 && relicsFound === relicsTotal && exitsFound === exitsTotal
}
