/**
 * A static proof that a target sealed behind an Echo door cannot be reached without an Echo.
 *
 * The search cannot answer this one: without an Echo the exact state space of a 300-tile level is far
 * past any cap. The proof floods the map with the generous Pip of `climb-seal.ts` without gravity: he
 * goes anywhere that is not solid, over the top of the map too, and claims every checkpoint whose
 * column he touches. Every door is open except those that could seal the target: a group of touching
 * doors stays shut only while no switch is within a player box plus a frame of any of them, no death
 * or spawn puts him inside it, and — for a latched door, which is open to a Pip on its right — he
 * reaches neither the cells right of it nor, with anything further right in reach, the cell over or
 * under it. Groups that fail are opened and the flood runs again until nothing changes.
 */

import { createSim, type SimRules } from '../game/sim.ts'
import { MAX_FALL, PLAYER_H, PLAYER_W, SPRINT_MAX, TILE } from '../physics/constants.ts'
import { findCheckpoints, findTile, SPAWN, type TileMap } from '../physics/tilemap.ts'
import { cellKey, cellsOf, covered, flood, targetCells } from './climb-seal.ts'
import type { ReachTarget } from './reachability.ts'

/**
 * The distance a switch and a door must exceed, horizontally or vertically, so that no player box can
 * span both, read from the engine's own constants.
 */
const HORIZONTAL_GAP_LIMIT = PLAYER_W + SPRINT_MAX
const VERTICAL_GAP_LIMIT = PLAYER_H + MAX_FALL

/**
 * What else this proof covers, because without gravity only a door matters. None of these presses or
 * holds a switch (`switchPressed` takes the Mirror-Slime alone), opens a door, changes a solid tile or
 * carries Pip through one; a hit only shrinks or kills him. The Mirror-Slime `M` is left out.
 */
const DOOR_ALSO = [
  'g', // gear-goomba: walks and turns at walls
  't', // steam-turtle: its shell slides or is carried, and only kills enemies
  'b', // spike-beetle: walks, unstompable
  'w', // gust-wing: flies its own path
  'r', // chaser-bot: walks towards Pip or an Echo; a stomp only costs it a hit point
  'x', // crate-crab: walks its platform and snaps
  'k', // hook-gull: dives at moving Echoes
  'G', // glow-bat: dives at Echoes, flies home through terrain without taking anything along
  'n', // Nimbus, not an enemy: a mount that slows the fall and pecks enemies, with Pip's collision
  'y', // royal-beetle: walks its floor; raised, solid to Pip and hurts, but presses nothing
].join('')

export interface DoorSealProof {
  /** The closest switch to the door that seals the target, in pixels. */
  readonly switchDistancePx: number
  readonly door: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly reason: string
}

interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** The gap between two boxes on each axis: 0 when they overlap on it. */
function gap(a: Box, b: Box): { dx: number; dy: number } {
  return {
    dx: Math.max(0, b.x - a.x - a.w, a.x - b.x - b.w),
    dy: Math.max(0, b.y - a.y - a.h, a.y - b.y - b.h),
  }
}

export function proveDoorSealed(map: TileMap, target: ReachTarget, rules: SimRules): DoorSealProof | null {
  if (!covered(map, rules, DOOR_ALSO)) return null
  const { doors, switches } = createSim(map, undefined, rules).switches
  const spawn = findTile(map, SPAWN)
  const cells = targetCells(map, target)
  if (doors.length === 0 || switches.length === 0 || spawn === null || cells.length === 0) return null

  // Touching doors open as one gate.
  const groups: (typeof doors)[number][][] = []
  for (const door of doors) {
    const beside = groups.filter((group) => group.some((other) => gap(door, other).dx === 0 && gap(door, other).dy === 0))
    for (const group of beside) groups.splice(groups.indexOf(group), 1)
    groups.push([door, ...beside.flat()])
  }

  const starts = new Set([spawn, ...findCheckpoints(map)].map((at) => cellKey(at.x / TILE, at.y / TILE)))
  const cellsIn = (group: (typeof doors)[number][]): string[] => group.flatMap(cellsOf).map((c) => cellKey(c.col, c.row))
  let shut = groups.filter(
    (group) =>
      !cellsIn(group).some((key) => starts.has(key)) &&
      !group.some((door) =>
        switches.some((sw) => gap(door, sw).dx <= HORIZONTAL_GAP_LIMIT && gap(door, sw).dy <= VERTICAL_GAP_LIMIT),
      ),
  )
  for (;;) {
    const reached = flood(map, Infinity, new Set(shut.flatMap(cellsIn)))
    const rightmost = Math.max(...[...reached].map((key) => Number(key.split(',')[0])))
    const openFromRight = (door: (typeof doors)[number]): boolean => {
      const own = cellsOf(door)
      const col = door.x / TILE
      const rows = own.map((cell) => cell.row)
      const overOrUnder = [Math.min(...rows) - 1, Math.max(...rows) + 1].some((row) => reached.has(cellKey(col, row)))
      return own.some((cell) => reached.has(cellKey(col + 1, cell.row))) || (overOrUnder && rightmost > col)
    }
    const still = shut.filter((group) => !group.some((door) => door.latches && openFromRight(door)))
    if (still.length < shut.length) {
      shut = still
      continue
    }
    if (cells.some((cell) => reached.has(cellKey(cell.col, cell.row)))) return null
    // Name a shut door Pip can walk up to; with none, it is not a door that seals the target.
    const door = shut.flat().find((d) => cellsOf(d).some((c) => reached.has(cellKey(c.col - 1, c.row)) || reached.has(cellKey(c.col + 1, c.row))))
    if (door === undefined) return null
    const distance = Math.round(Math.min(...switches.map((sw) => Math.hypot(gap(door, sw).dx, gap(door, sw).dy))))
    return {
      switchDistancePx: distance,
      door: { x: door.x, y: door.y, w: door.w, h: door.h },
      reason:
        `static proof: the target is sealed behind a door (${door.w}×${door.h} at ${door.x},${door.y}) whose nearest ` +
        `switch is ${distance} px away, more than a player box (${PLAYER_W}×${PLAYER_H}) plus a frame of travel spans, ` +
        `so no Echo-free input reaches it`,
    }
  }
}
