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

import { PISTON_EXTEND_PX, PISTON_H, PISTON_W } from '../game/props.ts'
import type { SimRules } from '../game/sim.ts'
import { SUPER_H, TILE } from '../physics/constants.ts'
import { jumpDxMax, jumpEnvelope } from '../physics/jump-envelope.ts'
import { DOOR_TILES_H, findCheckpoints, findTile, findTiles, GOAL, isOneWay, isSolid, SPAWN, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { ReachTarget } from './reachability.ts'

/**
 * Cells Pip climbs from a floor. The best real jump lifts his feet under 5.4 (`climb-seal.test.ts`).
 *
 * Known gap: a second jump from an exact top — a windmill tread's crest or a piston head at full
 * stretch — lifts him 110.31 px (6.89 tiles) above it, with a Super head of 26 px on top. Only a
 * one-way top (`=`) gets the higher climb below; giving the same climb to the windmill's and the
 * piston's cells made the retired old 1-3 lose its proof, so the windmill tread and the piston head
 * are NOT covered here: a proof on a map with either device may be false.
 */
export const CLIMB_TILES = 6

/**
 * Cells the generous Pip climbs from a one-way top (`=`). Rising through a one-way top with his feet
 * on its edge counts as grounded, so he can jump again inside the coyote window. The largest rise
 * measured above an exact top is 110.31 px (6.89 tiles; 108.25 px in the run of `climb-seal.test.ts`),
 * which the open-floor climb of 6 does not cover. Seven tiles (112 px) is above that rise, and the
 * extra tile is also what covers a grown Pip's 26 px head (SUPER_H) over the one row `targetCells`
 * adds under a target.
 */
export const ONEWAY_CLIMB_TILES = CLIMB_TILES + 1

/**
 * Rows the flood lets the generous Pip climb above the top of the map. A door is `DOOR_TILES_H` (3)
 * tiles tall and feet-anchored, so a door written in row 0 or 1 reaches up to row -2; Pip jumps over
 * it through the open sky above the map. Crossing above such a door needs row -(DOOR_TILES_H - 1),
 * and one more row of spare keeps the sky open above it.
 */
const SKY_ROWS = DOOR_TILES_H + 1

/** Terrain, flags, signs, switches, doors, coins, belts, wind, windmills and pistons. */
const COVERED_TILES = new Set('.#=?FSCfiHXsDdc><ABmpPqQ')
/**
 * World 4's force tiles, which the flood does not model: water, flowing water and an updraft lift
 * Pip (a column of either rises without limit), a Spark-Eel's cell is water too, and a fan or wind
 * carries him sideways across a gap. A map with any of them may be climbed in a way the flood never
 * sees, so it gets no climb proof.
 */
const FORCE_TILES = new Set('~}{^ZEezAB')
/** Rules that only change the Echo, which these proofs never use. */
const COVERED_RULES = new Set(['oneEcho', 'momentumEcho', 'echoBudget', 'echoLifeF', 'echoByRunKey', 'echoRooms', 'wholeGhostPresses'])

/**
 * How close two pistons may stand and still get no proof: the rod's own width sideways (`PISTON_W`,
 * 2 columns), and its body plus full stroke and two rows vertically (`PISTON_H + PISTON_EXTEND_PX`
 * is 5 rows, plus 2). `stepPistons` carries a rider with NO_BOXES, so a rising head lifts Pip into
 * the body of a second, sinking piston, and the next sideways step snaps him to the far edge of that
 * 32 px body even through a wall inside its columns; two rods that can meet around one Pip are not
 * modelled.
 */
const PISTON_PAIR_COLS = PISTON_W
const PISTON_PAIR_ROWS = PISTON_H + PISTON_EXTEND_PX + 2 * TILE

/** True when the flood is known to cover everything in this level, with `also` the caller's own tiles. */
export function covered(map: TileMap, rules: SimRules, also = ''): boolean {
  if (Object.entries(rules).some(([rule, value]) => Boolean(value) && !COVERED_RULES.has(rule))) return false
  const rods = [...'pPqQ'].flatMap((ch) => findTiles(map, ch))
  if (rods.some((a, i) => rods.some((b, j) => i !== j && Math.abs(a.x - b.x) <= PISTON_PAIR_COLS && Math.abs(a.y - b.y) <= PISTON_PAIR_ROWS))) {
    return false
  }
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
  if (target.kind === 'death') return []
  if (target.kind === 'claim') {
    const flag = findCheckpoints(map)[target.room]
    if (flag === undefined) return []
    const col = Math.floor(flag.x / TILE)
    // The cells Pip's body can occupy while claiming: the whole column for a plain flag, and the
    // claim band (from the ceiling above down to the flag's own floor) for an at-height flag.
    const top = flag.atHeight ? Math.max(0, Math.floor(flag.ceiling / TILE)) : 0
    const bottom = flag.atHeight ? Math.min(map.rows - 1, Math.floor(flag.y / TILE)) : map.rows - 1
    const cells: Cell[] = []
    for (let row = top; row <= bottom; row++) {
      if (!isSolid(tileAt(map, col, row))) cells.push({ col, row })
    }
    return cells
  }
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
 * one column wider on each side and `SKY_ROWS` rows above it; below it is death.
 */
export function flood(
  map: TileMap,
  climb: number,
  shut: ReadonlySet<string> = new Set(),
  extraStarts: readonly Cell[] = [],
  includeSpawn = true,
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
    if (col < -1 || col > map.cols || row < -SKY_ROWS || row >= map.rows) return
    const key = cellKey(col, row)
    if (shut.has(key) || isSolid(tileAt(map, col, row))) return
    // A one-way top lets a second jump: it gets the one-way climb. No gravity (`Infinity`) stays so.
    const now = floor(col, row)
      ? climb === Infinity || !isOneWay(tileAt(map, col, row + 1))
        ? climb
        : ONEWAY_CLIMB_TILES
      : left
    if (now <= (best.get(key) ?? -1)) return
    best.set(key, now)
    stack.push({ col, row, left: now })
  }
  const start = (at: { x: number; y: number }): void => enter(at.x / TILE, at.y / TILE, climb)

  const spawn = findTile(map, SPAWN)
  if (includeSpawn && spawn !== null) start(spawn)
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
      // The pit kills only once Pip's box is wholly past the bottom row (`player.y > rows * TILE`), so
      // for a frame he can slide sideways under the bottom row and under a wall to claim a flag one
      // column either side of the column the flood stands in.
      const underBottom = row === map.rows - 1 && Math.abs(flag.x / TILE - col) === 1
      if (flag.x / TILE !== col && !underBottom) continue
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
  if (map.tiles.some((row) => [...row].some((ch) => FORCE_TILES.has(ch)))) return null
  // Started from a particular standing spot, the flood starts there alone: the spawn's own way
  // through the room says nothing about what is reachable from this spot.
  const reached = flood(map, CLIMB_TILES, new Set(), from === undefined ? [] : [from], from === undefined)
  if (cells.some((cell) => reached.has(cellKey(cell.col, cell.row)))) return null
  const barrierRow = Math.min(...[...reached].map((key) => Number(key.split(',')[1])))
  return {
    barrierRow,
    reason:
      `static proof: without an Echo a Pip who drifts any distance and climbs ${CLIMB_TILES} tiles from every floor, ` +
      `with every checkpoint he can touch claimed, gets no higher than row ${barrierRow} and never to the target`,
  }
}

/** True when the flood's generous Pip covers every tile and rule of the map (no forces, devices, nets). */
export function floodCovers(map: TileMap, rules: SimRules): boolean {
  if (!covered(map, rules)) return false
  return !map.tiles.some((row) => [...row].some((ch) => FORCE_TILES.has(ch)))
}

/**
 * True when the flood without gravity (`climb` = `Infinity`) may say that a place is walled off. It
 * accepts more maps than `floodCovers`, because it needs less: it only follows open cells, so a timed door
 * (`K`), which is no solid tile and may stand open, is simply walked through.
 */
export function openSpaceCovers(map: TileMap, rules: SimRules): boolean {
  if (!covered(map, rules, 'K')) return false
  return !map.tiles.some((row) => [...row].some((ch) => FORCE_TILES.has(ch)))
}

/**
 * Prove that Pip cannot die without the Echo: the generous flood from `from` (or from the spawn and
 * every checkpoint it can claim, when `from` is absent) never reaches a free cell in the map's bottom
 * row, so he cannot fall out of the map. Enemies are stripped from the map the caller passes, as the
 * geometry checks do. Returns false when the proof does not apply (a tile or rule the flood does not
 * model).
 */
export function proveDeathUnreachable(map: TileMap, rules: SimRules, from?: Cell): boolean {
  if (!floodCovers(map, rules)) return false
  const reached = flood(map, CLIMB_TILES, new Set(), from === undefined ? [] : [from], from === undefined)
  for (const key of reached) {
    if (Number(key.split(',')[1]) === map.rows - 1) return false
  }
  return true
}

/** Tiles the jump proof does not model: forces and devices that move Pip beyond a jump. */
const JUMP_UNCOVERED_TILES = new Set('><AB~}{^ZEezmpPqQ')

/** True when the jump proof covers every tile and rule of the map: no forces, devices or nets. */
export function jumpProofCovers(map: TileMap, rules: SimRules): boolean {
  if (!covered(map, rules)) return false
  return map.tiles.every((row) => [...row].every((ch) => !JUMP_UNCOVERED_TILES.has(ch)))
}

/** A surface Pip can stand on: its top row and whether the top is a one-way plank. */
export interface JumpFoothold {
  readonly col: number
  readonly row: number
  readonly oneWay: boolean
}

/** The extra height, in px, a second jump off a one-way top gives over an open-floor jump. */
const ONEWAY_EXTRA_PX = 110.31 - 85.3125

/**
 * Every surface Pip can stand on in the jump proof: solid and one-way tops with an open cell above,
 * and the tops of shut doors and hatches (a door's box is three tiles tall).
 */
export function jumpFootholds(map: TileMap): JumpFoothold[] {
  const out: JumpFoothold[] = []
  for (let col = 0; col < map.cols; col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!isSolid(top) && !isOneWay(top)) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      out.push({ col, row, oneWay: isOneWay(top) })
    }
  }
  for (const ch of 'Dd') {
    for (const at of findTiles(map, ch)) {
      const col = at.x / TILE
      const row = at.y / TILE - (DOOR_TILES_H - 1)
      if (row < 1 || row >= map.rows || col < 0 || col >= map.cols) continue
      if (isSolid(tileAt(map, col, row - 1))) continue
      out.push({ col, row, oneWay: false })
    }
  }
  return out
}

/**
 * The foothold keys (`col,row`) the generous jump model reaches from the surface at `from`. It
 * over-approximates: every standing surface is a foothold, walls and doors are ignored, and a jump
 * goes as high as the measured sprint jump (plus the one-way second jump) and as far as `jumpDxMax`
 * allows at that height. Any real Echo-free move is one of its moves.
 */
export function jumpReachable(map: TileMap, from: { readonly col: number; readonly row: number }): Set<string> {
  const footholds = jumpFootholds(map)
  const index = new Map<string, number>()
  for (let i = 0; i < footholds.length; i++) index.set(cellKey(footholds[i]!.col, footholds[i]!.row), i)
  const startAt = index.get(cellKey(from.col, from.row))
  if (startAt === undefined) return new Set()
  const apex = jumpEnvelope().apexPx
  const canReach = (a: JumpFoothold, toCol: number, toRow: number): boolean => {
    const dx = Math.abs(toCol - a.col) * TILE
    const gain = (a.row - toRow) * TILE
    const extra = a.oneWay ? ONEWAY_EXTRA_PX : 0
    if (gain > apex + extra) return false
    const maxDx = jumpDxMax(Math.min(gain, gain - extra))
    return maxDx >= 0 && dx <= maxDx
  }
  const reached = new Set<number>([startAt])
  const queue = [startAt]
  while (queue.length > 0) {
    const at = queue.pop()!
    const a = footholds[at]!
    for (let j = 0; j < footholds.length; j++) {
      if (reached.has(j)) continue
      const b = footholds[j]!
      if (!canReach(a, b.col, b.row)) continue
      reached.add(j)
      queue.push(j)
    }
  }
  const out = new Set<string>()
  for (const at of reached) out.add(cellKey(footholds[at]!.col, footholds[at]!.row))
  return out
}

/**
 * Prove that `target` cannot be touched by an Echo-free jump or fall from the standing surface at
 * `from` (its top row `from.row`). True only when the generous jump model of `jumpReachable` cannot
 * reach any target cell; false when it can, or when the map holds something the model does not cover.
 */
export function proveJumpSealed(
  map: TileMap,
  rules: SimRules,
  target: ReachTarget,
  from: { readonly col: number; readonly row: number },
): boolean {
  if (!jumpProofCovers(map, rules)) return false
  const cells = targetCells(map, target).filter((cell) => !isSolid(tileAt(map, cell.col, cell.row)))
  if (cells.length === 0) return false
  const footholds = jumpFootholds(map)
  const index = new Map<string, number>()
  for (let i = 0; i < footholds.length; i++) index.set(cellKey(footholds[i]!.col, footholds[i]!.row), i)
  const startAt = index.get(cellKey(from.col, from.row))
  if (startAt === undefined) return false
  const apex = jumpEnvelope().apexPx
  const canReach = (a: JumpFoothold, toCol: number, toRow: number): boolean => {
    const dx = Math.abs(toCol - a.col) * TILE
    const gain = (a.row - toRow) * TILE
    const extra = a.oneWay ? ONEWAY_EXTRA_PX : 0
    if (gain > apex + extra) return false
    const maxDx = jumpDxMax(Math.min(gain, gain - extra))
    return maxDx >= 0 && dx <= maxDx
  }
  const reached = new Set<number>([startAt])
  const queue = [startAt]
  while (queue.length > 0) {
    const at = queue.pop()!
    const a = footholds[at]!
    for (let j = 0; j < footholds.length; j++) {
      if (reached.has(j)) continue
      const b = footholds[j]!
      if (!canReach(a, b.col, b.row)) continue
      reached.add(j)
      queue.push(j)
    }
  }
  for (const at of reached) {
    const a = footholds[at]!
    for (const cell of cells) {
      // A body cell `cell.row` has its feet at the bottom of that cell, (cell.row + 1) * TILE.
      if (canReach(a, cell.col, cell.row + 1)) return false
    }
  }
  return true
}
