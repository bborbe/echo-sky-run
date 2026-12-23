/**
 * The static proofs' shared flood, and the no-Echo proof for a target that is too HIGH to reach.
 *
 * A proof does not model what Pip can do: it assumes he can do more. If the target stays out of reach
 * even for this Pip, the real one cannot get there either, and no detail of the engine has to be
 * right for that. This Pip moves on tile cells: any distance sideways, any fall, and `CLIMB_TILES` up
 * from the last floor (more than the best real jump). Every door cell is floor, a windmill's or a
 * piston's surroundings can be climbed freely, and every checkpoint whose column he touches is claimed
 * — at any height, or, for an at-height flag, near the band the game claims it in. A death puts him
 * there, and the flood goes on from it.
 *
 * "Assumes too much" only holds for things the model knows. So a proof is given only when every tile
 * and every rule of the level is on the short lists below; anything else — an enemy, a new device, the
 * warp, a well, cargo, a boss — means no proof, and the search's `inconclusive` stands.
 */

import type { SimRules } from '../game/sim.ts'
import { SUPER_H, TILE } from '../physics/constants.ts'
import { findCheckpoints, findTile, findTiles, GOAL, isOneWay, isSolid, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { ReachTarget } from './reachability.ts'

/** Cells Pip climbs from a floor. The best real jump lifts his feet under 5.4 (`climb-seal.test.ts`). */
export const CLIMB_TILES = 6

/** Terrain, flags, signs, switches, doors, coins, belts, wind, windmills and pistons. */
const COVERED_TILES = new Set('.#=?FSCfiHXsDdc><ABmpPqQ')
/** Rules that only change the Echo, which these proofs never use. */
const COVERED_RULES = new Set(['oneEcho', 'momentumEcho', 'echoBudget', 'echoLifeF', 'echoByRunKey', 'echoRooms'])

/** True when the flood is known to cover everything in this level, with `also` the caller's own tiles. */
export function covered(map: TileMap, rules: SimRules, also = ''): boolean {
  if (Object.entries(rules).some(([rule, value]) => Boolean(value) && !COVERED_RULES.has(rule))) return false
  return map.tiles.every((row) => [...row].every((ch) => COVERED_TILES.has(ch) || also.includes(ch)))
}

export interface Cell {
  readonly col: number
  readonly row: number
}

export const cellKey = (col: number, row: number): string => `${col},${row}`

/** The cells a box covers. */
export function cellsOf(box: { x: number; y: number; w: number; h: number }): Cell[] {
  const cells: Cell[] = []
  for (let row = Math.floor(box.y / TILE); row <= Math.floor((box.y + box.h - 1e-9) / TILE); row++) {
    for (let col = Math.floor(box.x / TILE); col <= Math.floor((box.x + box.w - 1e-9) / TILE); col++) cells.push({ col, row })
  }
  return cells
}

/**
 * The cells that touch the target: the goal flag three tiles tall, as it is drawn, and one row under
 * every target, because a grown Pip's head is a cell above the one his feet are counted in. None for a
 * target wholly inside solid tiles: nobody gets in there, so "sealed" would say nothing about the Echo.
 */
export function targetCells(map: TileMap, target: ReachTarget): Cell[] {
  const goal = findTile(map, GOAL)
  if (target.kind === 'goal' && goal === null) return []
  const box = target.kind === 'goal' ? { x: goal!.x, y: goal!.y - 2 * TILE, w: TILE, h: 3 * TILE } : target
  if (cellsOf(box).every((cell) => isSolid(tileAt(map, cell.col, cell.row)))) return []
  return cellsOf({ x: box.x, y: box.y, w: box.w, h: box.h + TILE })
}

/** Cells around a windmill or a piston, which the flood climbs freely. */
function deviceCells(map: TileMap): Set<string> {
  const free = new Set<string>()
  const around = (ch: string, side: number, up: number, down: number): void => {
    for (const at of findTiles(map, ch)) {
      for (let row = at.y / TILE - up; row <= at.y / TILE + down; row++) {
        for (let col = at.x / TILE - side; col <= at.x / TILE + side; col++) free.add(cellKey(col, row))
      }
    }
  }
  // A tread circles 4 tiles out from the hub; a piston's head stands at most 5 rows over its tile.
  around('m', 6, 4, 4)
  for (const piston of 'pPqQ') around(piston, 2, 5, 0)
  return free
}

/**
 * Every cell the generous Pip can be in, from the spawn and from every checkpoint he can claim.
 * `climb` is `Infinity` for no gravity at all; `shut` are door cells he cannot pass. The map is taken
 * one column wider on each side and one row higher; below it is death.
 */
export function flood(
  map: TileMap,
  climb: number,
  shut: ReadonlySet<string> = new Set(),
  extraStarts: readonly Cell[] = [],
): Set<string> {
  const doors = new Set<string>()
  for (const ch of 'Dd') {
    for (const at of findTiles(map, ch)) {
      for (const cell of cellsOf({ x: at.x, y: at.y - 2 * TILE, w: TILE, h: 3 * TILE })) doors.add(cellKey(cell.col, cell.row))
    }
  }
  const free = deviceCells(map)
  const floor = (col: number, row: number): boolean => {
    const below = tileAt(map, col, row + 1)
    return isSolid(below) || isOneWay(below) || doors.has(cellKey(col, row + 1)) || free.has(cellKey(col, row))
  }
  /** The most climb left that each reached cell has been entered with. */
  const best = new Map<string, number>()
  const stack: (Cell & { left: number })[] = []
  const enter = (col: number, row: number, left: number): void => {
    if (col < -1 || col > map.cols || row < -1 || row >= map.rows) return
    const key = cellKey(col, row)
    if (shut.has(key) || isSolid(tileAt(map, col, row))) return
    const now = floor(col, row) ? climb : left
    if (now <= (best.get(key) ?? -1)) return
    best.set(key, now)
    stack.push({ col, row, left: now })
  }
  const start = (at: { x: number; y: number }): void => enter(at.x / TILE, at.y / TILE, climb)

  const spawn = findTile(map, SPAWN)
  if (spawn !== null) start(spawn)
  for (const cell of extraStarts) enter(cell.col, cell.row, climb)
  const unclaimed = new Set(findCheckpoints(map))
  while (stack.length > 0) {
    const { col, row, left } = stack.pop() as Cell & { left: number }
    enter(col - 1, row, left)
    enter(col + 1, row, left)
    // A falling Pip cannot rise again; with no gravity (`Infinity`) there is no falling.
    enter(col, row + 1, climb === Infinity ? climb : 0)
    if (left > 0) enter(col, row - 1, left - 1)
    for (const flag of unclaimed) {
      if (flag.x / TILE !== col) continue
      // An at-height flag claims with the feet in (ceiling, flag floor] (`claimsCheckpoint`); the band
      // is taken wider by a grown Pip and one tile each way.
      const slack = SUPER_H + TILE
      if (flag.atHeight && ((row + 1) * TILE <= flag.ceiling - slack || row * TILE >= flag.y + TILE + slack)) continue
      unclaimed.delete(flag)
      start(flag)
    }
  }
  return new Set(best.keys())
}

export interface ClimbSealProof {
  /** The highest row (smallest number) the generous Pip reaches. */
  readonly barrierRow: number
  readonly reason: string
}

/**
 * Prove that `target` cannot be reached without the Echo, or return null when the proof does not
 * apply. It only ever proves `unreachable`; it never claims `reachable`.
 */
export function proveClimbSealed(map: TileMap, target: ReachTarget, rules: SimRules, from?: Cell): ClimbSealProof | null {
  const cells = targetCells(map, target)
  if (!covered(map, rules) || findTile(map, SPAWN) === null || cells.length === 0) return null
  const reached = flood(map, CLIMB_TILES, new Set(), from === undefined ? [] : [from])
  if (cells.some((cell) => reached.has(cellKey(cell.col, cell.row)))) return null
  const barrierRow = Math.min(...[...reached].map((key) => Number(key.split(',')[1])))
  return {
    barrierRow,
    reason:
      `static proof: without an Echo a Pip who drifts any distance and climbs ${CLIMB_TILES} tiles from every floor, ` +
      `with every checkpoint he can touch claimed, gets no higher than row ${barrierRow} and never to the target`,
  }
}
