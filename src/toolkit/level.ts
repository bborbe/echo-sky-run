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
import type { SimInput, SimState } from '../game/sim.ts'
import { findTile, isOneWay, isSolid, parseLevel, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { SimRules } from '../game/sim.ts'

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

/**
 * A level's own scripted driver, for a level the general rightward autopilot cannot play (1-1 turns
 * round at the mill). The toolkit checks that walk a route take one of these instead of the autopilot.
 */
export interface ScriptedDriver {
  input(sim: SimState): SimInput
  reset(): void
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
  /** Section bounds that record on the flag's claim rather than the first x crossing. */
  readonly sectionClaimBounds?: readonly number[]
  /**
   * The sim rules the shipped level runs with, so the toolkit's sims play the level the way the game
   * does. A level's profile derives them: `rules: profileRules(LEVEL_META)` (`src/levels/level-rules.ts`).
   * Required, so a profile that leaves them out does not compile. A synthetic map that belongs to no
   * level says `rules: {}`.
   */
  readonly rules: ProfileRules
}

/**
 * Sim rules that one object can hand to any number of runs. A boss is excluded by type: it is a running
 * fight, mutated by the sim that holds it, so a second run on the same object would start inside the
 * first run's fight. A tool that must fight one builds the rules per run (`simRulesFor`).
 */
export type ProfileRules = Omit<SimRules, 'boss'> & { readonly boss?: never }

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
 * The columns whose bottom cell the open air around the spawn connects to: where a fall out of the level is
 * possible at all. A one-way tile holds a fall from above, and there is no key to drop through it.
 *
 * The air reaches one row over the map, for the way over whatever ends in the top row: a ? block, a belt. A
 * wall of `#` does not end there (`tileAt`), so it shuts off what lies behind it, and a hole there is no pit:
 * nobody gets to it.
 */
function fallColumns(map: TileMap, spawnCol: number, spawnRow: number): ReadonlySet<number> {
  const seen = new Uint8Array(map.cols * (map.rows + 1))
  const falls = new Set<number>()
  const queue: [number, number][] = []
  const visit = (col: number, row: number): void => {
    if (col < 0 || row < -1 || col >= map.cols || row >= map.rows) return
    const cell = (row + 1) * map.cols + col
    if (seen[cell] === 1 || isSolid(tileAt(map, col, row))) return
    seen[cell] = 1
    if (row === map.rows - 1) falls.add(col)
    queue.push([col, row])
  }
  visit(spawnCol, spawnRow)
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const [col, row] = next
    visit(col - 1, row)
    visit(col + 1, row)
    visit(col, row - 1)
    if (row + 1 < map.rows && !isOneWay(tileAt(map, col, row + 1))) visit(col, row + 1)
  }
  return falls
}

/**
 * Every contiguous run of columns with no floor, from the spawn row to the bottom of the map. A
 * ledge above the spawn row does not count as floor: standing on it is optional, falling past it is
 * not. A run nobody can fall into is no pit either: 1-3's high roofs stand on hollow houses, shut in by
 * their walls, with nothing drawn below.
 */
export function findPits(map: TileMap): Pit[] {
  const spawn = findTile(map, SPAWN)
  const fromRow = spawn === null ? 0 : Math.floor(spawn.y / TILE)
  const falls = spawn === null ? null : fallColumns(map, Math.floor(spawn.x / TILE), fromRow)

  const pits: Pit[] = []
  let first = -1
  for (let col = 0; col <= map.cols; col++) {
    const open = col < map.cols && floorRow(map, col, fromRow) === null && (falls === null || falls.has(col))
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

/** The pits wider than a sprint jump: the gaps only a mid-air Echo can cross. */
export function echoBeats(map: TileMap): Pit[] {
  const reach = maxJumpReach()
  return findPits(map).filter((pit) => pit.widthPx > reach)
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
  if (echoBeats(profileMap(profile)).length === 0) return
  const placements = profile.echoPlacements
  const hasPlacements =
    placements !== undefined && (placements.sprint.length > 0 || placements.noSprint.length > 0)
  if (profile.echoAtX === null && !hasPlacements) {
    throw new Error(`level ${profile.id} has an Echo beat but declares no echoAtX`)
  }
}
