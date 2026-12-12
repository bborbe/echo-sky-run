/**
 * What the level toolkit reads off a level's tile grid before any check runs: where the pits are,
 * how far a sprint jump actually carries, and therefore which pits are Echo beats — the gaps wider
 * than a jump, which only a mid-air Echo can cross.
 *
 * Pure and DOM-free, like the physics it measures. Every distance here comes from the real
 * `stepPlayer`, never from a constant copied out of the tuning table: a reach measured against the
 * engine is the only one that stays true when a constant is retuned.
 */

import {
  METER_MAX,
  PLAYER_H,
  SMALL_H,
  SPRINT_MAX,
  SUPER_H,
  TILE,
} from '../physics/constants.ts'
import { createPlayer, stepPlayer } from '../physics/player.ts'
import { findTile, isSolid, parseLevel, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'

/** A run of columns the player can fall out of. */
export interface Pit {
  readonly firstCol: number
  readonly lastCol: number
  /** Width in pixels: how far the player must carry himself to cross it. */
  readonly widthPx: number
}

/**
 * The Echo placements a level's autopilot makes, per speed profile, in the order it makes them.
 *
 * A vertical lift needs one placement on the sprint arc and a different one on the no-sprint arc:
 * the clearing window is tuned to the sprint jump, and the slower arc carries Pip past it, so a
 * single `echoAtX` cannot express both. Two entries are the whole model — one list per speed the
 * toolkit rates, not a general solver.
 */
export interface EchoPlacements {
  /** Placement X positions while the sprint key is held, consumed in order. */
  readonly sprint: readonly number[]
  /** Placement X positions on the no-sprint baseline, consumed in order. */
  readonly noSprint: readonly number[]
}

/** What the toolkit needs from a level before it can check it. */
export interface LevelToolkitProfile {
  readonly id: string
  readonly rows: readonly string[]
  /**
   * Where this level's autopilot places its one Echo. Required when the level has an Echo beat —
   * `requireEchoAnswer` enforces that, so a later level cannot quietly ship without an answer to
   * its own gap.
   */
  readonly echoAtX: number | null
  /**
   * A per-speed ordered placement list. When present it supersedes `echoAtX` for a run: the list for
   * the run's speed is consumed in order, so a vertical lift can place one Echo on each arc.
   */
  readonly echoPlacements?: EchoPlacements
  /**
   * Where the level's sections end, in x pixels — the same bounds the results screen splits at. When
   * present, a golden replay records the frame each bound was crossed at, so a divergence is
   * reported against the section it happened in rather than only against the level's final frame.
   */
  readonly sectionBounds?: readonly number[]
  /**
   * Beats the level declares that `echoBeats` cannot derive: a wide drop with a **floor under it**, so
   * a missed jump costs a retry rather than a life. A no-fail teach room needs exactly that shape — it
   * must still need the Echo, and it must not be able to kill — but the same geometry is a walkable
   * dip in a level that routes around it, so it cannot be detected, only declared. Absent (the default)
   * means `beatsFor` returns `echoBeats` alone, which is why no existing level changes.
   */
  readonly survivableBeats?: readonly Pit[]
  /**
   * The altitude the declared placement must be made at, in world pixels — Pip's top edge when the Echo
   * is placed. Absent means "wherever Pip is when he crosses `echoAtX`", which is what every level so
   * far wants.
   *
   * It exists because the Echo's other uses are height-based: a wall-stop parks the Echo against a wall
   * at the height it was placed at, so a level that needs a platform part-way up has to say *where*, not
   * only *when*. The autopilot jumps early enough to be at that height when it crosses `echoAtX`.
   */
  readonly echoAtY?: number | null
}

/** Pip's hitbox height for a power tier. */
export function tierHeight(tier: 'small' | 'super'): number {
  return tier === 'super' ? SUPER_H : SMALL_H
}

/** The row the player stands on in `col`, searching from `fromRow` down; null when there is none. */
function floorRow(map: TileMap, col: number, fromRow: number): number | null {
  for (let row = fromRow; row < map.rows; row++) if (isSolid(tileAt(map, col, row))) return row
  return null
}

/**
 * Every contiguous run of columns with no floor, from the spawn row to the bottom of the map. A
 * ledge above the spawn row does not count as floor: standing on it is optional, falling past it is
 * not.
 */
export function findPits(map: TileMap): Pit[] {
  const spawn = findTile(map, SPAWN)
  const fromRow = spawn === null ? 0 : Math.floor(spawn.y / TILE)

  const pits: Pit[] = []
  let first = -1
  for (let col = 0; col <= map.cols; col++) {
    const open = col < map.cols && floorRow(map, col, fromRow) === null
    if (open && first < 0) first = col
    if (!open && first >= 0) {
      pits.push({ firstCol: first, lastCol: col - 1, widthPx: (col - first) * TILE })
      first = -1
    }
  }
  return pits
}

/** The y of the floor's top edge in `col` — where a player standing there has his feet. */
export function floorTop(map: TileMap, col: number): number {
  const spawn = findTile(map, SPAWN)
  const fromRow = spawn === null ? 0 : Math.floor(spawn.y / TILE)
  const row = floorRow(map, col, fromRow)
  return row === null ? map.rows * TILE : row * TILE
}

/** A wide, flat floor for measuring a jump: one empty row above one solid row. */
const FLAT_COLS = 400
function flatMap(): TileMap {
  return parseLevel(['.'.repeat(FLAT_COLS), '#'.repeat(FLAT_COLS)])
}

/** The frames a measured jump may take before the measurement gives up. */
const MEASURE_FRAMES = 600

/**
 * The horizontal distance a sprint jump carries from flat ground, measured through `stepPlayer`.
 * This is the bar a pit must beat to be an Echo beat, and the sweep's own search radius.
 */
export function maxJumpReach(): number {
  const map = flatMap()
  const player = createPlayer(TILE, TILE - PLAYER_H)
  player.vx = SPRINT_MAX
  player.meter = METER_MAX
  player.grounded = true

  const startX = player.x
  let best = 0
  for (let frame = 0; frame < MEASURE_FRAMES; frame++) {
    stepPlayer(
      player,
      { left: false, right: true, jump: true, jumpPressed: frame === 0, sprint: true },
      map,
    )
    best = Math.max(best, player.x - startX)
    if (frame > 0 && player.grounded) break
  }
  return best
}

/**
 * The pits wider than a sprint jump: the gaps only a mid-air Echo can cross.
 *
 * This stays **lethal-pit only**. A survivable gap — a wide drop with a floor under it — is declared
 * by the level itself (see `beatsFor`), because static geometry cannot tell one from a walkable dip in
 * the path: both are a run of columns whose floor is lower than the spawn's. Measured on 1-2, whose
 * speed trough at columns 148–159 is exactly that shape (192 px wide, floor four rows down, walled at
 * both ends), any geometry heuristic flags it and changes a world 1 level's beat set.
 */
export function echoBeats(map: TileMap): Pit[] {
  const reach = maxJumpReach()
  return findPits(map).filter((pit) => pit.widthPx > reach)
}

/**
 * Every beat a level must answer, for the level's own profile: the lethal pits `echoBeats` finds,
 * then any survivable beat the level **declares**.
 *
 * A survivable beat is a wide drop with a floor under it — the shape a no-fail teach room needs, where
 * a missed jump costs a retry instead of a life. It cannot be derived: the same geometry is a walkable
 * dip in a level that routes around it. So the level names it, and the toolkit trusts the name. A
 * profile that declares none gets exactly `echoBeats`, which is why no world 1 level changes.
 */
export function beatsFor(profile: LevelToolkitProfile): Pit[] {
  const declared = profile.survivableBeats ?? []
  return [...echoBeats(profileMap(profile)), ...declared]
}

/** The level's map, parsed once. */
export function profileMap(profile: LevelToolkitProfile): TileMap {
  return parseLevel(profile.rows)
}

/**
 * Refuse a level that has an Echo beat and no declared answer for it. The toolkit cannot invent the
 * spot, and an autopilot that silently never places an Echo would report the level unclearable for
 * a reason that is the profile's fault, not the level's.
 */
export function requireEchoAnswer(profile: LevelToolkitProfile): void {
  if (beatsFor(profile).length === 0) return
  const placements = profile.echoPlacements
  const hasPlacements =
    placements !== undefined && (placements.sprint.length > 0 || placements.noSprint.length > 0)
  if (profile.echoAtX === null && !hasPlacements) {
    throw new Error(`level ${profile.id} has an Echo beat but declares no echoAtX`)
  }
}
