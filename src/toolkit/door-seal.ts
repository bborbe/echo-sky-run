/**
 * A static proof that a target sealed behind an Echo door cannot be reached without an Echo.
 *
 * The search cannot answer this one: without an Echo the exact state space of a 300-tile level is far
 * past any cap. The proof floods the map with the generous Pip of `climb-seal.ts` without gravity: he
 * goes anywhere that is not solid, over the top of the map too, and claims every checkpoint whose
 * column he touches. Every door is open except those that could seal the target: a group of touching
 * doors stays shut only while no switch is within a player box plus a frame of any of them, no death
 * or spawn puts him inside it, the flood reaches neither the cell under the door (a grown Pip's head
 * or a piston's carry opens it from there) nor the cell over it (a Pip growing down from a low
 * ceiling or pressed down by a piston opens it from there), and — for
 * a latched door, which is open to a Pip on its right — he reaches neither the cells right of it nor,
 * with anything further right in reach, the cell over or under it. Groups that fail are opened and
 * the flood runs again until nothing changes.
 */

import { STOMP_BOUNCE } from '../game/enemies.ts'
import {
  CONVEYOR_ECHO_SPEED_PX_F,
  CONVEYOR_PIP_SPEED_PX_F,
  FAN_ECHO_DRIFT_PX_F,
  FAN_PIP_PX_F,
  FLOW_ECHO_DRIFT_PX_F,
  FLOW_ECHO_FLOAT_PX_F,
  FLOW_PIP_FLOAT_PX_F,
  FLOW_PIP_PUSH_PX_F,
  UPDRAFT_ECHO_RISE_PX_F,
  UPDRAFT_PIP_PX_F,
  WATER_ECHO_FLOAT_PX_F,
  WATER_PIP_FLOAT_PX_F,
  WIND_ECHO_DRIFT_PX_F,
  WIND_PIP_PX_F,
} from '../game/forces.ts'
import { PISTON_STEP_PX, WINDMILL_CYCLE_F, WINDMILL_RADIUS } from '../game/props.ts'
import { createSim, type SimRules } from '../game/sim.ts'
import { CORNER_CORRECTION_PX, JUMP_V_SPRINT, PLAYER_H, PLAYER_W, SPRINT_MAX, SUPER_H, TILE } from '../physics/constants.ts'
import { findCheckpoints, findTile, SPAWN, type TileMap } from '../physics/tilemap.ts'
import { cellKey, cellsOf, covered, flood, targetCells, type Cell } from './climb-seal.ts'
import type { ReachTarget } from './reachability.ts'

/**
 * How far a windmill tread travels in one frame at most: its top centre moves on a circle of
 * `WINDMILL_RADIUS` once per `WINDMILL_CYCLE_F`, and `rideTreads` carries a rider by that travel.
 */
const TREAD_SPEED_PX_F = (WINDMILL_RADIUS * 2 * Math.PI) / WINDMILL_CYCLE_F

/**
 * The fastest Pip can rise in one frame: a sprint jump, or the stomp bounce (a little slower) and the
 * two lifts, plus the rods and treads that carry him.
 */
const RISE_PX_F = Math.max(JUMP_V_SPRINT, STOMP_BOUNCE) + UPDRAFT_PIP_PX_F + Math.max(WATER_PIP_FLOAT_PX_F, FLOW_PIP_FLOAT_PX_F) + PISTON_STEP_PX + TREAD_SPEED_PX_F

/**
 * The fastest an Echo that carries a standing Pip moves in one frame, sideways and up: a static Echo
 * is displaced by the force directly (`moveEcho`), and the rider travels by exactly that distance. The
 * currents and a fan or a belt move it `1` px/f; an updraft raises it `1` px/f. Pip on a jumping
 * frame also takes the Echo's sideways drift on top of his own sprint, which the horizontal sum below
 * covers by adding both.
 */
const ECHO_CARRY_H_PX_F = Math.max(WIND_ECHO_DRIFT_PX_F, CONVEYOR_ECHO_SPEED_PX_F, FAN_ECHO_DRIFT_PX_F, FLOW_ECHO_DRIFT_PX_F)
const ECHO_CARRY_V_PX_F = Math.max(UPDRAFT_ECHO_RISE_PX_F, WATER_ECHO_FLOAT_PX_F, FLOW_ECHO_FLOAT_PX_F)

/**
 * The distance a switch and a door must exceed, horizontally or vertically, so that no player box can
 * span both, read from the engine's own constants. A switch opens a door only while Pip overlaps the
 * switch, and the door stays open next frame only while he overlaps the door itself, so a gap is
 * reachable only if one frame of travel plus a player box bridges it. Horizontal: the box is
 * `PLAYER_W` wide and a frame moves him at most `SPRINT_MAX` (his own step), `CORNER_CORRECTION_PX`
 * (the corner slip of a rising jump), `TREAD_SPEED_PX_F` (a windmill tread's carry),
 * `CONVEYOR_PIP_SPEED_PX_F` (a belt), `WIND_PIP_PX_F` and `FAN_PIP_PX_F` (wind and fan),
 * `FLOW_PIP_PUSH_PX_F` (a flowing current) and `ECHO_CARRY_H_PX_F` (an Echo carrying him). Vertical:
 * the tallest box is `SUPER_H` and a frame rises at most `RISE_PX_F` (a sprint jump plus updraft,
 * water or flowing-water float, piston rod and tread carry; a stomp bounce is lower) and
 * `ECHO_CARRY_V_PX_F` (an Echo carrying him up). Falling is slower than a jump, so it is covered by
 * the same bound.
 */
export const HORIZONTAL_GAP_LIMIT =
  PLAYER_W + SPRINT_MAX + CORNER_CORRECTION_PX + TREAD_SPEED_PX_F + CONVEYOR_PIP_SPEED_PX_F + WIND_PIP_PX_F + FAN_PIP_PX_F + FLOW_PIP_PUSH_PX_F + ECHO_CARRY_H_PX_F
export const VERTICAL_GAP_LIMIT = SUPER_H + RISE_PX_F + ECHO_CARRY_V_PX_F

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

export function proveDoorSealed(map: TileMap, target: ReachTarget, rules: SimRules, from?: Cell): DoorSealProof | null {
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

  // Started from a particular standing spot, the proof starts there alone (the spawn's own way in
  // says nothing about this spot); a checkpoint the flood touches still claims as it goes.
  const starts = new Set(
    from === undefined
      ? [spawn, ...findCheckpoints(map)].map((at) => cellKey(at.x / TILE, at.y / TILE))
      : [cellKey(from.col, from.row)],
  )
  const cellsIn = (group: (typeof doors)[number][]): string[] => group.flatMap(cellsOf).map((c) => cellKey(c.col, c.row))
  let shut = groups.filter(
    (group) =>
      !cellsIn(group).some((key) => starts.has(key)) &&
      !group.some((door) =>
        switches.some((sw) => gap(door, sw).dx <= HORIZONTAL_GAP_LIMIT && gap(door, sw).dy <= VERTICAL_GAP_LIMIT),
      ),
  )
  for (;;) {
    const reached = flood(map, Infinity, new Set(shut.flatMap(cellsIn)), from === undefined ? [] : [from], from === undefined)
    const rightmost = Math.max(...[...reached].map((key) => Number(key.split(',')[0])))
    const openFromRight = (door: (typeof doors)[number]): boolean => {
      const own = cellsOf(door)
      const col = door.x / TILE
      const rows = own.map((cell) => cell.row)
      const overOrUnder = [Math.min(...rows) - 1, Math.max(...rows) + 1].some((row) => reached.has(cellKey(col, row)))
      return own.some((cell) => reached.has(cellKey(col + 1, cell.row))) || (overOrUnder && rightmost > col)
    }
    // A door opens when Pip's box overlaps it (`stepSwitches`), so a group cannot stay shut when the
    // flood reaches a cell from which that can happen without walking through the door:
    //  - the cell under the door: a Super Pip standing there (grown on a midpoint flag or a Mushroom)
    //    has his 26 px head in the door's bottom row, and a rising piston carries or lifts him into it
    //    without looking at doors (`stepPistons` passes NO_BOXES);
    //  - the cell over the door: `setTier` slides a growing Pip down into the door when the ceiling is
    //    low, and a descending piston head presses a Pip standing on the door down into it.
    const doorColumn = (door: (typeof doors)[number]): { col: number; top: number; bottom: number } => {
      const rows = cellsOf(door).map((cell) => cell.row)
      return { col: door.x / TILE, top: Math.min(...rows), bottom: Math.max(...rows) }
    }
    const pokesIn = (door: (typeof doors)[number]): boolean => {
      const { col, top, bottom } = doorColumn(door)
      return reached.has(cellKey(col, bottom + 1)) || reached.has(cellKey(col, top - 1))
    }
    const still = shut.filter((group) => !group.some((door) => pokesIn(door) || (door.latches && openFromRight(door))))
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
