/**
 * The save: everything the game remembers between runs. Versioned, and migrated on read.
 *
 * The storage key keeps the name it has carried since G1 (`echo-sky-run.v1`), so a store written by
 * the previous build is found exactly where it was left. The version lives in the *payload*, not in
 * the key: bumping the schema must not orphan a player's best time.
 *
 * Settings are deliberately not here. They sit under their own key (`echo-sky-run.settings.v1`), so
 * a save migration never has to know about them — and a settings change never has to bump the save.
 *
 * Pure and DOM-free: the storage is passed in, so the migration rules are unit tests.
 */

import { sectionKey } from '../game/splits.ts'
import { encodedFrameCount } from '../levels/replay-format.ts'
import { isTimeOfLevel, relicsKey, timesKey } from '../levels/revisions.ts'

export const SAVE_KEY = 'echo-sky-run.v1'

/**
 * The longest best run kept as a ghost: five minutes at 60 fixed steps per second. A longer clear
 * still sets the best time, but its inputs are not stored (and an older stored run is dropped), so
 * the save never keeps a ghost the replay validation would have to expand past this bound.
 */
export const MAX_BEST_RUN_FRAMES = 60 * 60 * 5

/**
 * The schema this build writes. Version 0 is G1's unversioned `{ "bestSeconds": 42 }` store;
 * version 1 added the unlock list; version 2 adds per-level Relic Coins and best times; version 3
 * adds the skip-a-level list; version 4 adds the Baron-defeated flag; version 5 adds the per-level
 * secret-exit record and the optional best-run inputs map (absent on a save that recorded no run, so
 * adding it does not bump the version), and since then the optional Clockmaker-defeated flag, absent
 * until he is beaten.
 *
 * Raising this number is dangerous: a build reads a newer save as empty, and every preview shares its save with
 * the live game (one address), so a player who looks at a preview would find an empty live game. Add an optional
 * field instead.
 */
export const SAVE_VERSION = 5

/** The newest save this build reads: an early preview of the ending wrote the same schema as version 6. */
const NEWEST_READABLE_VERSION = 6

/** A per-level number keyed by level id — Relic Coins collected, or a best time in seconds. */
export type LevelCounts = Readonly<Record<string, number>>

export interface Save {
  readonly version: number
  /**
   * The fastest clear of level 1-1's **first** layout in seconds, or null. Legacy and read-only: it
   * predates `bestTimes`, and 1-1 has been rebuilt since, so nothing writes a new time here. It is
   * kept as proof that 1-1 was cleared, and for an older build reading the same save.
   */
  readonly bestSeconds: number | null
  /**
   * The level ids the player has unlocked, or absent before this build tracked unlocks. Absent means
   * "not tracked yet" and leaves every level open; a list narrows that to exactly the ids it holds,
   * so an explicit empty list means nothing is unlocked.
   */
  readonly unlockedLevels?: readonly string[]
  /**
   * Relic Coins collected per level, under `relicsKey(id)`; a level with no entry has collected none. Read a
   * level's count with `relicsFor`, never by indexing this map with an id.
   */
  readonly relics?: LevelCounts
  /**
   * The fastest clear per level, in seconds, under `timesKey(id)`: the level id, plus its layout
   * revision once the level has been rebuilt (`1-1@2`). Section bests sit beside it (`1-1@2#0`).
   * Read a level's time with `bestTimeFor`, never by indexing this map with an id.
   */
  readonly bestTimes?: LevelCounts
  /**
   * The level ids the player skipped with the assist. A skipped level counts as visited for the
   * world path but records no best time and is not cleared.
   */
  readonly skipped?: readonly string[]
  /**
   * True once the Clockwork Baron has been beaten — the last hit landed (the old fight's ninth, the
   * FISTS fight's sixth). Set by the boss level's own completion, and the flag the ending reads.
   * Absent (the default) means the fight is not won.
   */
  readonly baronDefeated?: boolean
  /**
   * Secret exits found per level; a level with no entry has found none. The count is what the map
   * reads to draw a node's secret marker, and what the 100 % predicate sums. Kept as a count rather
   * than a boolean so a level that ever ships a second exit needs no schema change.
   */
  readonly secretExits?: LevelCounts
  /**
   * The encoded inputs of a level's best run, under the same revision key as `bestTimes` (`1-1@2`).
   * Optional and absent until a best run is recorded: a save without it, or with a value that does
   * not decode, reads as "no best run" and keeps everything else. Read with `bestRunFor`, never by
   * indexing this map with an id.
   */
  readonly bestRuns?: Readonly<Record<string, string>>
}

/** A save with nothing in it: what a first run starts from. */
export const EMPTY_SAVE: Save = { version: SAVE_VERSION, bestSeconds: null }

/**
 * The save a first run writes: 1-1 open and nothing else. Seeded explicitly rather than left
 * untracked, because `isUnlocked` is default-open — an untracked save would leave the lock gate
 * inert for every new player.
 */
export function freshSave(): Save {
  return {
    version: SAVE_VERSION,
    bestSeconds: null,
    unlockedLevels: ['1-1'],
    relics: {},
    bestTimes: {},
    skipped: [],
    baronDefeated: false,
    secretExits: {},
  }
}

/** What a store may hold before migration. Every field is unknown until it has been checked. */
interface StoredSave {
  readonly version?: unknown
  readonly bestSeconds?: unknown
  readonly unlockedLevels?: unknown
  readonly relics?: unknown
  readonly bestTimes?: unknown
  readonly skipped?: unknown
  readonly baronDefeated?: unknown
  readonly secretExits?: unknown
  readonly bestRuns?: unknown
}

function isRecord(value: unknown): value is StoredSave {
  return typeof value === 'object' && value !== null
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * A version the payload declares, or 0 for a payload that has none. A non-integer, a negative or a
 * string is treated as "no version" rather than as a version this build understands.
 */
function storedVersion(stored: StoredSave): number {
  const v = stored.version
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

/**
 * A stored best time, or null. Only a finite positive number counts: a zero or a negative could not
 * have come from a finished run, and a string is a shape this build never wrote.
 */
function storedBest(stored: StoredSave): number | null {
  const v = stored.bestSeconds
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
}

/**
 * A stored unlock list, or undefined when the payload carries none. An absent list is how a save
 * written before unlock tracking looks, and it means "everything is open". A list holding anything
 * that is not a non-empty string is not guessed at — it degrades to undefined rather than bricking
 * every tile, the same way a malformed version falls back instead of throwing.
 */
function storedUnlocked(stored: StoredSave): readonly string[] | undefined {
  const v = stored.unlockedLevels
  if (!Array.isArray(v)) return undefined
  if (!v.every((id): id is string => typeof id === 'string' && id !== '')) return undefined
  return v
}

/**
 * A stored per-level count map, or undefined when the payload carries none or holds anything this
 * build could not have written. A negative, a non-finite number or an empty key degrades the whole
 * map to undefined rather than half-reading it.
 */
function storedCounts(value: unknown): LevelCounts | undefined {
  if (!isPlainObject(value)) return undefined
  const out: Record<string, number> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (key === '' || typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return undefined
    out[key] = raw
  }
  return out
}

/**
 * A stored skip list, or undefined when the payload carries none or holds anything this build could
 * not have written. A malformed list degrades to undefined rather than bricking the save.
 */
function storedSkipped(stored: StoredSave): readonly string[] | undefined {
  const v = stored.skipped
  if (!Array.isArray(v)) return undefined
  if (!v.every((id): id is string => typeof id === 'string' && id !== '')) return undefined
  return v
}

/**
 * True only when the payload carries an explicit `true`. A missing, false, or non-boolean value means
 * the fight is not won — the same "do not invent a win" rule the other readers follow.
 */
function storedBaronDefeated(stored: StoredSave): boolean {
  return stored.baronDefeated === true
}

/** The Clockmaker's level (`CLOCKMAKER_LEVEL_ID`; the catalogue is not loaded here, a test holds the two together). */
const CLOCKMAKER_LEVEL = '5-B'
/** Seconds no win over him is faster than; a clean run takes about 40. */
export const CLOCKMAKER_WIN_MIN_SECONDS = 20

/**
 * The stored times without one of the Clockmaker's level that no fight can have. A build from before the ending
 * stored the second a debug start beside his flag takes; kept, it would read as the win and hide the real time.
 */
function withoutFalseWin(bestTimes: LevelCounts | undefined): LevelCounts | undefined {
  if (bestTimes === undefined) return undefined
  return Object.fromEntries(
    Object.entries(bestTimes).filter(([key, seconds]) => !isTimeOfLevel(key, CLOCKMAKER_LEVEL) || seconds >= CLOCKMAKER_WIN_MIN_SECONDS),
  )
}

/**
 * A stored best-run inputs map, or undefined when the payload carries none, holds an entry this build
 * could not have written, or holds inputs that do not decode. One broken value degrades the whole map
 * to "no best run" — the rest of the save is still read — rather than throwing on load or building a
 * ghost from garbage.
 */
function storedBestRuns(value: unknown): Readonly<Record<string, string>> | undefined {
  if (!isPlainObject(value)) return undefined
  const out: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (key === '' || typeof raw !== 'string' || raw === '') return undefined
    try {
      if (encodedFrameCount(raw, MAX_BEST_RUN_FRAMES) === 0) return undefined
    } catch {
      return undefined
    }
    out[key] = raw
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * The per-level best-time map with the entry for 1-1's first layout (`1-1`) materialised from
 * `bestSeconds`. That time predates the map, so it is the one entry that can exist without a map key;
 * filling it on every read and write means a round-trip is stable. The key is the old layout's, so
 * the time never shows on the rebuilt level.
 */
function bestTimesWithAlias(bestSeconds: number | null, bestTimes: LevelCounts | undefined): LevelCounts {
  const merged: Record<string, number> = { ...(bestTimes ?? {}) }
  if (bestSeconds !== null && merged['1-1'] === undefined) merged['1-1'] = bestSeconds
  return merged
}

/**
 * Bring any payload this build has ever written up to `SAVE_VERSION`.
 *
 * Version 0 → 1: the unversioned `{ bestSeconds }` store gains its version field and keeps its best
 * time. Version 1 → 2: the single best time becomes 1-1's entry in `bestTimes`, and a save that never
 * tracked unlocks starts with 1-1 open — so the lock gate is real for a returning player instead of
 * inert. Version 2 → 3: adds the `skipped` list (empty on an older save). A payload from a *newer*
 * build is not guessed at — it becomes `EMPTY_SAVE`, and `loadSave` leaves the store alone so a later
 * build still finds what it wrote.
 */
export function migrate(raw: unknown): Save {
  if (!isRecord(raw)) return EMPTY_SAVE
  const version = storedVersion(raw)
  if (version > NEWEST_READABLE_VERSION) return EMPTY_SAVE

  const bestSeconds = storedBest(raw)
  const storedList = storedUnlocked(raw)
  const relics = storedCounts(raw.relics)
  const bestTimes = withoutFalseWin(storedCounts(raw.bestTimes))
  const skipped = storedSkipped(raw)
  const baronDefeated = storedBaronDefeated(raw)
  const secretExits = storedCounts(raw.secretExits)
  const bestRuns = storedBestRuns(raw.bestRuns)

  // A payload carrying nothing this build understands is not a save at all: it degrades to the empty
  // save rather than inventing a 1-1-only lock state from garbage.
  const hasContent =
    version > 0 ||
    bestSeconds !== null ||
    storedList !== undefined ||
    relics !== undefined ||
    bestTimes !== undefined ||
    skipped !== undefined ||
    baronDefeated ||
    secretExits !== undefined ||
    bestRuns !== undefined
  if (!hasContent) return EMPTY_SAVE

  // A v0/v1 save that never carried an unlock list starts with 1-1 open. A list that is present but
  // malformed stays untracked (every level open), so a corrupt list cannot lock a player out.
  const listAbsent = raw.unlockedLevels === undefined
  const looksLegacy = version > 0 || bestSeconds !== null
  const unlockedLevels = storedList ?? (listAbsent && version < 2 && looksLegacy ? ['1-1'] : undefined)

  return {
    version: SAVE_VERSION,
    bestSeconds,
    ...(unlockedLevels === undefined ? {} : { unlockedLevels }),
    relics: relics ?? {},
    bestTimes: bestTimesWithAlias(bestSeconds, bestTimes),
    skipped: skipped ?? [],
    baronDefeated,
    secretExits: secretExits ?? {},
    ...(bestRuns === undefined ? {} : { bestRuns }),
  }
}

/** True when `raw` is an older payload that `migrate` upgrades, so `loadSave` can rewrite it once. */
function isLegacy(raw: unknown): boolean {
  return isRecord(raw) && storedVersion(raw) !== SAVE_VERSION && storedVersion(raw) <= NEWEST_READABLE_VERSION
}

function write(storage: Pick<Storage, 'setItem'>, save: Save): void {
  storage.setItem(
    SAVE_KEY,
    JSON.stringify({
      version: save.version,
      bestSeconds: save.bestSeconds,
      ...(save.unlockedLevels === undefined ? {} : { unlockedLevels: save.unlockedLevels }),
      relics: save.relics ?? {},
      bestTimes: bestTimesWithAlias(save.bestSeconds, save.bestTimes),
      skipped: save.skipped ?? [],
      baronDefeated: save.baronDefeated === true,
      secretExits: save.secretExits ?? {},
      ...(save.bestRuns === undefined || Object.keys(save.bestRuns).length === 0 ? {} : { bestRuns: save.bestRuns }),
    }),
  )
}

/** How a read of the store came out: a save to play with, nothing yet, or a payload to leave alone. */
export type SaveReadStatus = 'ok' | 'missing' | 'corrupt' | 'newer' | 'unavailable'

export interface SaveRead {
  readonly save: Save
  readonly status: SaveReadStatus
}

/**
 * The stored save and how the read came out. Every access is guarded: a browser in private mode, or
 * with storage disabled, throws on the first read, and a game that cannot start is worse than one
 * that forgets its best time.
 *
 * `newer` means the payload declares a schema this build does not read: it is left in the store
 * untouched (a later build still finds what it wrote) and reads as `EMPTY_SAVE`. `missing` is a key
 * that was never written, so a first run can seed `freshSave()` without clobbering a corrupt or
 * future payload. `corrupt` is text that is not a save at all — unparseable, or valid JSON that is
 * not a save object (null, a number, a list, an object with no save content) — so the next commit
 * rebuilds the store from the visit's save. `unavailable` is a store that cannot be read at all.
 *
 * A legacy payload is written back in the current shape, so the migration runs once rather than on
 * every load.
 */
export function readSave(storage: Pick<Storage, 'getItem' | 'setItem'> | null): SaveRead {
  if (storage === null) return { save: EMPTY_SAVE, status: 'unavailable' }
  let raw: string | null
  try {
    raw = storage.getItem(SAVE_KEY)
  } catch {
    return { save: EMPTY_SAVE, status: 'unavailable' }
  }
  if (raw == null) return { save: EMPTY_SAVE, status: 'missing' }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return { save: EMPTY_SAVE, status: 'corrupt' }
    if (storedVersion(parsed) > NEWEST_READABLE_VERSION) {
      return { save: EMPTY_SAVE, status: 'newer' }
    }
    const save = migrate(parsed)
    if (save === EMPTY_SAVE) return { save: EMPTY_SAVE, status: 'corrupt' }
    if (isLegacy(parsed)) {
      try {
        write(storage, save)
      } catch {
        // Full or read-only storage: what was read still counts for this visit.
      }
    }
    return { save, status: 'ok' }
  } catch {
    return { save: EMPTY_SAVE, status: 'corrupt' }
  }
}

/** The stored save, or `EMPTY_SAVE` — the read half of `readSave` for callers that need no status. */
export function loadSave(storage: Pick<Storage, 'getItem' | 'setItem'> | null): Save {
  return readSave(storage).save
}

/** Persist a save. Storage being unavailable is not an error: the run still counts, it is not kept. */
export function storeSave(storage: Pick<Storage, 'setItem'> | null, save: Save): void {
  try {
    if (storage !== null) write(storage, save)
  } catch {
    // Storage unavailable: the run still counts, it just is not remembered.
  }
}

/** How a commit came out: written to the store, or kept in memory only and why. */
export type SaveWriteStatus = 'saved' | 'newer-version' | 'unavailable'

export interface SaveCommitResult {
  readonly save: Save
  readonly status: SaveWriteStatus
}

/**
 * Apply the unsaved progress changes to the save in storage: read the latest save, let `change`
 * apply the changes to it, and write the result back in one synchronous read–merge–write. The
 * changes are merged into what is stored now rather than into a copy read at boot, so two open tabs
 * cannot erase each other's progress. `change` must be pure and safe to re-apply, and the caller
 * holds a cross-tab lock (Web Locks) around the call so two commits cannot interleave between the
 * read and the write.
 *
 * `current` is the visit's save — the boot save plus every change made in it, stored or not. A
 * failed write returns it unchanged, so a full storage keeps every change for this visit; a missing
 * or corrupt store is rebuilt from it rather than from the empty save. A payload a newer build
 * wrote is never overwritten: the stored bytes stay as they are and the changes stay in memory only
 * (`newer-version`).
 */
export function commitSave(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  current: Save,
  change: (latest: Save) => Save,
): SaveCommitResult {
  const read = readSave(storage)
  if (read.status === 'newer') return { save: current, status: 'newer-version' }
  if (read.status === 'unavailable') return { save: current, status: 'unavailable' }
  // A store with nothing readable to merge into (missing or corrupt) is rebuilt from the visit's
  // save, which already carries every change made in it.
  const next = read.status === 'ok' ? change(read.save) : current
  if (next === read.save) return { save: next, status: 'saved' }
  try {
    if (storage !== null) write(storage, next)
    return { save: next, status: 'saved' }
  } catch {
    return { save: current, status: 'unavailable' }
  }
}

/**
 * The save with a level's best time recorded if it beats that level's stored best. Returns the same
 * object when it does not, so a caller can skip the write. Only the current layout's entry is read
 * and written; an older layout's time stays as it was, and so does the legacy `bestSeconds`.
 */
export function recordLevelBest(save: Save, id: string, seconds: number): Save {
  if (id === '') return save
  const times = save.bestTimes ?? {}
  const key = timesKey(id)
  const current = times[key]
  if (current !== undefined && seconds >= current) return save
  return { ...save, bestTimes: { ...times, [key]: seconds } }
}

/**
 * The encoded inputs of `id`'s stored best run on its current layout, or null when there is none.
 * Only the current revision's key is read, so a run recorded on an older layout is never replayed
 * on the rebuilt level.
 */
export function bestRunFor(save: Save, id: string): string | null {
  const raw = save.bestRuns?.[timesKey(id)]
  return typeof raw === 'string' && raw !== '' ? raw : null
}

/**
 * The save with `id`'s best-run inputs recorded when this run beats the level's stored best — the
 * same rule `recordLevelBest` applies, and the two are called together so the time and the run it
 * belongs to can never disagree. Returns the same object when the run did not beat the best, so a
 * caller can skip the write. An inputs string that does not decode or is longer than
 * `MAX_BEST_RUN_FRAMES` is refused: a faster clear with one drops the stale run instead, so a new
 * best time is never paired with an older ghost.
 */
export function recordBestRun(save: Save, id: string, seconds: number, inputs: string): Save {
  if (id === '') return save
  // The beat check is `recordLevelBest`'s own, so the time and the run it belongs to can never
  // disagree about which clear was faster.
  if (recordLevelBest(save, id, seconds) === save) return save
  let valid = false
  if (inputs !== '') {
    try {
      valid = encodedFrameCount(inputs, MAX_BEST_RUN_FRAMES) > 0
    } catch {
      valid = false
    }
  }
  if (!valid) return clearBestRun(save, id)
  const key = timesKey(id)
  return { ...save, bestRuns: { ...(save.bestRuns ?? {}), [key]: inputs } }
}

/**
 * The save with `id`'s stored best-run inputs removed. An assisted clear that sets a new best time
 * cannot be replayed under the default rules, so its ghost is not kept; returns the same object when
 * there is nothing to remove, so a caller can skip the write.
 */
export function clearBestRun(save: Save, id: string): Save {
  if (id === '' || save.bestRuns?.[timesKey(id)] === undefined) return save
  const remaining: Record<string, string> = {}
  for (const [key, inputs] of Object.entries(save.bestRuns ?? {})) {
    if (key !== timesKey(id)) remaining[key] = inputs
  }
  if (Object.keys(remaining).length > 0) return { ...save, bestRuns: remaining }
  const rest: { -readonly [K in keyof Save]: Save[K] } = { ...save }
  delete rest.bestRuns
  return rest
}

/**
 * The save with a level's per-section best durations recorded where this run beat them. Section
 * bests live in `bestTimes` under `${timesKey(id)}#${index}` (see `sectionKey`), so the results screen can show
 * time lost per section without a schema change. Returns the same object when nothing improved, so a
 * caller can skip the write.
 */
export function recordSectionBests(save: Save, id: string, durations: readonly number[]): Save {
  if (id === '') return save
  const times = { ...(save.bestTimes ?? {}) }
  let changed = false
  durations.forEach((seconds, index) => {
    if (!Number.isFinite(seconds) || seconds < 0) return
    const key = sectionKey(timesKey(id), index)
    const current = times[key]
    if (current === undefined || seconds < current) {
      times[key] = seconds
      changed = true
    }
  })
  return changed ? { ...save, bestTimes: times } : save
}

/**
 * A level's stored per-section best durations, in section order, with null where a section has no
 * stored best yet. `count` is the number of sections the level has today, so a save recorded against
 * an older layout cannot report a delta for a section that no longer exists.
 */
export function sectionBests(save: Save, id: string, count: number): (number | null)[] {
  const out: (number | null)[] = []
  for (let index = 0; index < count; index++) {
    const value = save.bestTimes?.[sectionKey(timesKey(id), index)]
    out.push(typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null)
  }
  return out
}

/** The Relic Coins collected on a level; a level with no entry has none. */
export function relicsFor(save: Save, id: string): number {
  return save.relics?.[relicsKey(id)] ?? 0
}

/** The Relic Coin counts of `ids`, by level id: what the overworld map draws. */
export function relicCountsFor(save: Save, ids: readonly string[]): LevelCounts {
  return Object.fromEntries(ids.map((id) => [id, relicsFor(save, id)]))
}

/**
 * The save with a level's Relic Coin count raised to `collected` when this run gathered more than the
 * save holds. A replay that collects fewer never lowers it — the save keeps the most any run found —
 * and the same object comes back when nothing improved, so a caller can skip the write exactly as
 * `recordLevelBest` does. An empty id or a non-finite count is refused: neither could come from a
 * finished run, and the count map's readers match keys to level ids.
 */
export function recordRelics(save: Save, id: string, collected: number): Save {
  if (id === '' || !Number.isFinite(collected)) return save
  const relics = save.relics ?? {}
  const key = relicsKey(id)
  const current = relics[key] ?? 0
  const next = Math.max(current, Math.floor(collected))
  if (next <= current) return save
  return { ...save, relics: { ...relics, [key]: next } }
}

/** The secret exits found on a level; a level with no entry has found none. */
export function secretExitsFor(save: Save, id: string): number {
  return save.secretExits?.[id] ?? 0
}

/**
 * The save with a secret exit recorded on `id` — one per level, so a replay is a no-op and returns
 * the same object, which lets the caller skip the write exactly as `unlockLevel` does.
 *
 * An empty id is refused for the same reason `unlockLevel` refuses one: the count map would hold a
 * key the readers cannot match to a level.
 */
export function recordSecretExit(save: Save, id: string): Save {
  if (id === '' || secretExitsFor(save, id) > 0) return save
  return { ...save, secretExits: { ...(save.secretExits ?? {}), [id]: 1 } }
}

function isTime(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
}

/**
 * The test rooms the finished bonus levels B-1 and B-2 first shipped as. An older save may hold a best
 * time under the room's id (`test-b-1`, `test-b-2`); a bonus level shows the better of its own time
 * and that one, read only — the old key is never rewritten or deleted, so nothing a player recorded is
 * lost. The old time is shown as a best time only: it is not a clear of the level (`hasClearTime`
 * reads the level's own keys), so it never proves a clear and never writes an unlock.
 */
const LEGACY_TIME_IDS: Readonly<Record<string, string>> = {
  'B-1': 'test-b-1',
  'B-2': 'test-b-2',
  'B-3': 'test-b-3',
  'B-4': 'test-b-4',
}

/**
 * The best time on a level's current layout in seconds, or null before that layout has been cleared.
 * Null does not mean "never cleared": the level may have been rebuilt since. Ask `hasClearTime`.
 *
 * A bonus level (B-1 to B-4) also reads the test room's own time under its old id and reports the
 * faster of the two — a read-only alias, so an old save's `test-b-1` time shows on B-1's tile and
 * results screen without the old key ever being moved.
 */
export function bestTimeFor(save: Save, id: string): number | null {
  const times = bestTimesWithAlias(save.bestSeconds, save.bestTimes)
  const own = times[timesKey(id)]
  const legacyId = LEGACY_TIME_IDS[id]
  const legacy = legacyId === undefined ? undefined : times[timesKey(legacyId)]
  const best = [own, legacy].filter(isTime)
  return best.length === 0 ? null : Math.min(...best)
}

/** The best times to show for `ids`, keyed by level id; a level with none is left out. */
export function bestTimesFor(save: Save, ids: readonly string[]): LevelCounts {
  const out: Record<string, number> = {}
  for (const id of ids) {
    const best = bestTimeFor(save, id)
    if (best !== null) out[id] = best
  }
  return out
}

/**
 * True when the save holds a clear time for `id` on any layout it has had, the current one or older.
 * A bonus level's old room key (`test-b-1`, `test-b-2`) is not counted here: it is only shown as a
 * best time (`bestTimeFor`), never proof that the level itself was cleared.
 */
export function hasClearTime(save: Save, id: string): boolean {
  const times = bestTimesWithAlias(save.bestSeconds, save.bestTimes)
  return Object.entries(times).some(([key, seconds]) => isTimeOfLevel(key, id) && isTime(seconds))
}

/**
 * True when `id` may be started. A save written before unlock tracking carries no list, and then
 * every level is open — that is what keeps a first run (and the browser check) playable. A list
 * narrows the set to exactly the ids it holds, so the tile view's lock state is read from the save
 * and never from a hardcoded catalogue.
 */
export function isUnlocked(save: Save, id: string): boolean {
  return save.unlockedLevels === undefined || save.unlockedLevels.includes(id)
}

/**
 * The save with `id` added to its unlock list, or the same object when it needs nothing. An untracked
 * save already has every level open, so the first unlock is a no-op rather than a list that would
 * suddenly narrow — the list is only ever extended on a save that already tracks unlocks.
 *
 * An empty id is refused: `storedUnlocked` treats a list holding one as malformed, so writing it
 * would degrade the whole list to "untracked" on the next load.
 */
export function unlockLevel(save: Save, id: string): Save {
  if (id === '' || isUnlocked(save, id)) return save
  return { ...save, unlockedLevels: [...(save.unlockedLevels ?? []), id] }
}

/** True when the player skipped `id` with the assist. */
export function isSkipped(save: Save, id: string): boolean {
  return save.skipped?.includes(id) === true
}

/**
 * The save with `id` marked skipped. A skip records no best time and does not clear the level, so
 * nothing else on the save changes. Returns the same object when `id` is already skipped or empty, so
 * a caller can skip the write.
 */
export function markSkipped(save: Save, id: string): Save {
  if (id === '' || isSkipped(save, id)) return save
  return { ...save, skipped: [...(save.skipped ?? []), id] }
}

/** True once the Clockwork Baron has been beaten. */
export function isBaronDefeated(save: Save): boolean {
  return save.baronDefeated === true
}

/**
 * The save with the Baron marked defeated. Returns the same object when it already is, so a caller
 * can skip the write — the same shape `markSkipped` uses.
 */
export function recordBaronDefeated(save: Save): Save {
  if (isBaronDefeated(save)) return save
  return { ...save, baronDefeated: true }
}

/**
 * True once The Clockmaker has been beaten: the game is finished. Read from the time of his level, which only a
 * win writes, so the save needs no field that an older build sharing it would drop.
 */
export function isClockmakerDefeated(save: Save): boolean {
  return Object.keys(save.bestTimes ?? {}).some((key) => isTimeOfLevel(key, CLOCKMAKER_LEVEL))
}
