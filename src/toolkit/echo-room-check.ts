/**
 * The level-tool check for World 5's per-room Echo rules (`echoRooms`).
 *
 * For every room with an Echo limit it asks the real solver two questions, for small (14 px) and
 * grown (26 px) Pip alike:
 *   1. from inside every won place, the room's exit can be claimed without an Echo; and
 *   2. with no Echo left, from no other place in the room where Pip can stand can the exit be claimed.
 *
 * The exit is the claim itself: the room number moving on (`echoRoom > room`), or the goal — never
 * the flag's column, which an at-height flag only claims from its own floor up. The places asked
 * about run from the left edge of the map (Pip can step back left of the room's start) to the room's
 * last column: the exit column and everything right of it for an at-height flag, the column before
 * the exit for a plain one, and the whole map for the last room.
 *
 * A "place where Pip can stand" is a tile cell whose top is solid or a one-way plank with an open
 * cell above it, where the height in question fits. Both the won places and every other place are
 * started with a supply of 0, as in the game, and a search branch ends when the room restarts. The
 * Echo key is never pressed, and enemies/items are stripped as the rating guide's geometry checks do.
 *
 * Anything the check cannot answer is reported as `inconclusive` with the reason — "no answer within
 * the limit" for a solver cap, or the non-tile standing places (cargo, treads, piston heads, door
 * tops) it does not ask about — and never as a pass. `fail` is only ever a real `reachable` answer
 * where the exit must not be, or a real `unreachable` answer where it must be.
 *
 * Pure and DOM-free.
 */

import { PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { createPlayer } from '../physics/player.ts'
import { findCheckpoints, isOneWay, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import type { Box } from '../physics/collision.ts'
import { inWonPlace, type EchoRoomRule } from '../game/echo-rooms.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { solve, stripEnemiesAndItems, type ReachTarget } from './reachability.ts'
import { jumpDxMax, jumpEnvelope } from '../physics/jump-envelope.ts'
import { targetCells } from './climb-seal.ts'
import type { ProfileRules } from './level.ts'

export interface EchoRoomSpotCheck {
  readonly col: number
  readonly row: number
  /** The height of Pip asked about: 14 (small) or 26 (grown). */
  readonly height: number
  /** True for a spot inside a won place (the exit must be reachable), false for any other spot. */
  readonly won: boolean
  /** The Echo supply the search started from: 0 for every place, as in the game. */
  readonly supply: number
  readonly verdict: 'reachable' | 'unreachable' | 'inconclusive'
  /** The solver's reason, set when inconclusive ("no answer within the limit"). */
  readonly reason: string | null
}

export interface EchoRoomCheck {
  readonly room: number
  readonly verdict: 'pass' | 'fail' | 'inconclusive'
  readonly spots: readonly EchoRoomSpotCheck[]
  /** Why the room is inconclusive, when it is. */
  readonly reason: string | null
}

export interface EchoRoomCheckReport {
  readonly verdict: 'pass' | 'fail' | 'inconclusive'
  readonly rooms: readonly EchoRoomCheck[]
  readonly reason: string | null
}

export interface EchoRoomCheckOptions {
  /** Caps handed to the solver; an inconclusive answer is reported, never counted as a pass. */
  readonly caps?: Partial<{ readonly maxStates: number; readonly maxFrames: number }>
  /** Only check these room indices; default is every room with an Echo limit. */
  readonly rooms?: readonly number[]
}

export interface EchoRoomCheckInput {
  readonly rows: readonly string[]
  readonly rules: ProfileRules
}

interface Spot {
  readonly col: number
  readonly row: number
  readonly height: number
  readonly won: boolean
}

/**
 * What in the room this check cannot ask about, or null when everything in it is a tile or a door it
 * asks about. Room by room: a door, a pool or a cargo piece in another room does not stop this room.
 */
function roomCannotAsk(map: TileMap, rules: ProfileRules, firstCol: number, lastCol: number): string | null {
  const first = Math.max(0, firstCol)
  const last = Math.min(map.cols - 1, lastCol)
  for (let row = 0; row < map.rows; row++) {
    for (let col = first; col <= last; col++) {
      const ch = tileAt(map, col, row)
      if ('TUVWK'.includes(ch)) {
        return `the timed door at col ${col}, row ${row} can be open without an Echo`
      }
      if ('mpPqQ'.includes(ch)) {
        return `the room holds a piston or windmill at col ${col}, row ${row}, a place to stand on that is not a tile`
      }
      if ('~{}Z'.includes(ch)) {
        return `the room holds water or a Spark-Eel at col ${col}, row ${row}, whose surface is not a tile`
      }
    }
  }
  for (const cargo of rules.cargo ?? []) {
    const spec = cargo as { readonly col: number; readonly cols: number }
    if (spec.col + spec.cols - 1 >= first && spec.col <= last) {
      return `the room holds cargo at col ${spec.col}, a place to stand on that is not a tile`
    }
  }
  return null
}

/** True when two boxes overlap on both axes. */
function boxesOverlap(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/**
 * The standing places on the tops of shut doors and hatches in the room: a door's box is three tiles
 * tall, and its top is ground when there is room for Pip above it. A door is asked about with the
 * door shut, no Echo alive and a supply of 0; a cell inside an open doorway is not a place of its own.
 */
function doorTopSpots(map: TileMap, rule: EchoRoomRule, doors: readonly Box[], firstCol: number, lastCol: number): Spot[] {
  const spots: Spot[] = []
  for (const door of doors) {
    const col = Math.floor(door.x / TILE)
    if (col < Math.max(0, firstCol) || col > Math.min(map.cols - 1, lastCol)) continue
    const row = Math.round(door.y / TILE)
    const x = col * TILE + (TILE - PLAYER_W) / 2
    for (const height of [14, 26] as const) {
      const y = door.y - height
      if (y < 0) continue
      const body = { x, y, w: PLAYER_W, h: height }
      if (overlapsSolid(body, map)) continue
      let blocked = false
      for (const other of doors) if (boxesOverlap(body, other)) blocked = true
      if (blocked) continue
      spots.push({ col, row, height, won: inWonPlace(rule, x, y, height) })
    }
  }
  return spots
}

/** Every place in the room where Pip of `height` can stand. */
function standableSpots(map: TileMap, rule: EchoRoomRule, firstCol: number, lastCol: number): Spot[] {
  const spots: Spot[] = []
  for (let col = Math.max(0, firstCol); col <= Math.min(map.cols - 1, lastCol); col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!isSolid(top) && !isOneWay(top)) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      const x = col * TILE + (TILE - PLAYER_W) / 2
      for (const height of [14, 26] as const) {
        const y = row * TILE - height
        if (y < 0 || overlapsSolid({ x, y, w: PLAYER_W, h: height }, map)) continue
        spots.push({ col, row, height, won: inWonPlace(rule, x, y, height) })
      }
    }
  }
  return spots
}

/** A sim placed on one standing spot in `room`, with the room's Echo supply at 0 as in the game. */
function startOnSpot(
  map: TileMap,
  rules: ProfileRules,
  room: number,
  spot: { readonly col: number; readonly row: number; readonly height: number },
  supply: number,
): SimState {
  const sim = createSim(map, undefined, rules)
  const checkpoints = findCheckpoints(map)
  const exit = checkpoints[room]
  sim.echoRoom = room
  sim.echoesLeft = supply
  sim.rewindOff = true
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
  const start = room === 0 ? sim.respawn : { x: checkpoints[room - 1]!.x, y: checkpoints[room - 1]!.y }
  sim.respawn = { x: start.x, y: start.y }
  sim.nextCheckpoint = exit ?? checkpoints[checkpoints.length - 1] ?? null
  sim.nextCheckpointIndex = exit !== undefined ? room : Math.max(0, checkpoints.length - 1)
  sim.checkpoint = room === 0 ? (checkpoints[0] ?? null) : (checkpoints[room - 1] ?? null)
  const x = spot.col * TILE + (TILE - PLAYER_W) / 2
  const y = spot.row * TILE - spot.height
  const player = createPlayer(x, y, spot.height)
  player.grounded = true
  sim.player = player
  sim.power = spot.height === 26 ? 'super' : 'small'
  return sim
}

/** A foothold cell: its surface row (the solid top or a shut door's top) and whether it is one-way. */
interface Foothold {
  readonly col: number
  readonly row: number
  readonly oneWay: boolean
}

/** The extra height a second jump off a one-way top gives over an open-floor jump, in px. */
const ONEWAY_EXTRA_PX = 110.31 - 85.3125

/**
 * The standing surfaces of a map for the conservative foothold proof: solid and one-way tops with an
 * open cell above, and the tops of shut doors. Obstacles are ignored (a jump may pass through a wall),
 * so the graph is a superset of what Pip can do.
 */
function footholdsOf(map: TileMap, doors: readonly Box[]): Foothold[] {
  const out: Foothold[] = []
  for (let col = 0; col < map.cols; col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!isSolid(top) && !isOneWay(top)) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      out.push({ col, row, oneWay: isOneWay(top) })
    }
  }
  for (const door of doors) {
    const col = Math.floor(door.x / TILE)
    const row = Math.round(door.y / TILE)
    if (row < 1 || row >= map.rows || col < 0 || col >= map.cols) continue
    if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
    out.push({ col, row, oneWay: false })
  }
  return out
}

/**
 * A conservative static proof that no Echo-free route leads from the standing place at `start`
 * (surface row `row`, column `col`) to any target cell. It over-approximates: footholds only, any
 * jump up to the measured sprint envelope ignoring walls and doors, and the one-way second jump's
 * extra height. Returns true when the target is out of reach even for that Pip.
 */
function proveFootholdsSealed(
  map: TileMap,
  target: ReachTarget,
  doors: readonly Box[],
  start: { readonly col: number; readonly row: number },
): boolean {
  const footholds = footholdsOf(map, doors)
  const apex = jumpEnvelope().apexPx
  const index = new Map<string, number>()
  for (let i = 0; i < footholds.length; i++) index.set(`${footholds[i]!.col},${footholds[i]!.row}`, i)
  const startAt = index.get(`${start.col},${start.row}`)
  if (startAt === undefined) return false
  const reached = new Set<number>([startAt])
  const queue = [startAt]
  // A conservative path check: some feet height inside the jump's band must be free of solid tiles
  // and shut doors in every crossed column (a body 14 px tall), and the landing column must be free
  // from that height down or up to the landing feet — so a jump cannot pass through a wall or a door.
  const freeAt = (col: number, feet: number): boolean => {
    if (col < 0 || col >= map.cols) return false
    const body = { x: col * TILE + (TILE - PLAYER_W) / 2, y: feet - 14, w: PLAYER_W, h: 14 }
    if (overlapsSolid(body, map)) return false
    for (const door of doors) if (boxesOverlap(body, door)) return false
    return true
  }
  const pathClear = (from: Foothold, toCol: number, toRow: number): boolean => {
    const top0 = from.row * TILE
    const top1 = toRow * TILE
    const gain = top0 - top1
    const feetLow = Math.ceil(gain >= 0 ? top0 - apex : top0)
    const feetHigh = Math.floor(gain >= 0 ? top0 : top1)
    const first = Math.min(from.col, toCol)
    const last = Math.max(from.col, toCol)
    for (let feet = feetLow; feet <= feetHigh; feet++) {
      let common = true
      for (let col = first; col <= last && common; col++) if (!freeAt(col, feet)) common = false
      if (!common) continue
      // The take-off and landing columns must each be free between this height and their feet.
      let vertical = true
      const tLo = Math.min(feet, top0)
      const tHi = Math.max(feet, top0)
      for (let f = tLo; f <= tHi && vertical; f++) if (!freeAt(from.col, f)) vertical = false
      const lo = Math.min(feet, top1)
      const hi = Math.max(feet, top1)
      for (let f = lo; f <= hi && vertical; f++) if (!freeAt(toCol, f)) vertical = false
      if (vertical) return true
    }
    return false
  }
  const jumpReach = (from: Foothold, toCol: number, toRow: number): boolean => {
    const dx = Math.abs(toCol - from.col) * TILE
    const gain = (from.row - toRow) * TILE
    const extra = from.oneWay ? ONEWAY_EXTRA_PX : 0
    if (gain > apex + extra) return false
    const effective = Math.min(gain, gain - extra)
    const maxDx = jumpDxMax(effective)
    return maxDx >= 0 && dx <= maxDx && pathClear(from, toCol, toRow)
  }
  while (queue.length > 0) {
    const at = queue.pop()!
    const from = footholds[at]!
    for (let j = 0; j < footholds.length; j++) {
      if (reached.has(j)) continue
      const to = footholds[j]!
      // A jump lands on the top surface: feet on `to.row`, body cell `to.row - 1`.
      if (!jumpReach(from, to.col, to.row)) continue
      reached.add(j)
      queue.push(j)
    }
  }
  const cells = targetCells(map, target).filter((cell) => !isSolid(tileAt(map, cell.col, cell.row)))
  if (cells.length === 0) return false
  for (const at of reached) {
    const from = footholds[at]!
    for (const cell of cells) {
      // A body cell `cell.row` has its feet at the bottom of that cell, (cell.row + 1) * TILE.
      if (jumpReach(from, cell.col, cell.row + 1)) return false
    }
  }
  return true
}

/** True when the map holds nothing the foothold proof does not model: water, current, eel, devices, timed doors, cargo. */
function footholdProofCovers(map: TileMap, rules: ProfileRules): boolean {
  if ((rules.cargo ?? []).length > 0) return false
  for (const row of map.tiles) for (const ch of row) if ('~{}ZmpPqQTUVWK'.includes(ch)) return false
  return true
}

/** The room's exit: the claim of its checkpoint flag, or the goal. */
function exitTarget(checkpoints: readonly { readonly x: number; readonly atHeight: boolean }[], room: number): ReachTarget {
  if (checkpoints[room] !== undefined) return { kind: 'claim', room }
  return { kind: 'goal' }
}

/** The columns whose standing places belong to the room: from the left edge to its last column. */
function roomColumns(
  map: TileMap,
  checkpoints: readonly { readonly x: number; readonly atHeight: boolean }[],
  room: number,
): { first: number; last: number } {
  const exit = checkpoints[room]
  const first = 0
  // A plain flag claims on its column, so that column and beyond are the next room; an at-height
  // flag can be passed under or over, so its column and what lies right of it are still this room.
  const last =
    exit === undefined
      ? map.cols - 1
      : exit.atHeight
        ? map.cols - 1
        : Math.floor(exit.x / TILE) - 1
  return { first, last }
}

/**
 * Check the per-room Echo rooms of a level. `input.rows` is the level's rows and `input.rules` its
 * own rules (which must carry `echoRooms`). Returns one report per limited room.
 */
export function checkEchoRooms(input: EchoRoomCheckInput, options: EchoRoomCheckOptions = {}): EchoRoomCheckReport {
  const rules = input.rules
  const rooms = rules.echoRooms
  if (rooms === undefined) {
    return { verdict: 'inconclusive', rooms: [], reason: 'the level declares no echoRooms rule to check' }
  }
  const map = parseLevel(input.rows)
  const checkpoints = findCheckpoints(map)
  const roomChecks: EchoRoomCheck[] = []
  for (let room = 0; room < rooms.length; room++) {
    const rule = rooms[room]
    if (rule.echoes === null) continue
    if (options.rooms !== undefined && !options.rooms.includes(room)) continue
    const { first, last } = roomColumns(map, checkpoints, room)
    const cannotAsk = roomCannotAsk(map, rules, first, last)
    if (cannotAsk !== null) {
      roomChecks.push({ room, verdict: 'inconclusive', spots: [], reason: cannotAsk })
      continue
    }
    const doors = createSim(map, undefined, rules).switches.doors
    const spots = [
      ...standableSpots(map, rule, first, last),
      ...doorTopSpots(map, rule, doors, first, last),
    ]
    const strippedMap = parseLevel(stripEnemiesAndItems(input.rows))
    const proofMap = footholdProofCovers(strippedMap, rules) ? strippedMap : null
    const proofDoors = proofMap === null ? [] : createSim(proofMap, undefined, rules).switches.doors
    const target = exitTarget(checkpoints, room)
    const results: EchoRoomSpotCheck[] = []
    let failed = false
    let inconclusive: string | null = null
    for (const spot of spots) {
      const supply = 0
      const start = startOnSpot(map, rules, room, spot, supply)
      const provedUnreachable =
        proofMap !== null &&
        proveFootholdsSealed(proofMap, target, proofDoors, { col: spot.col, row: spot.row })
      const result = provedUnreachable
        ? { verdict: 'unreachable' as const, reason: 'static foothold proof: no Echo-free jump or fall reaches the target' }
        : solve({
            rows: input.rows,
            target,
            echo: false,
            strip: true,
            caps: options.caps,
            rules,
            start,
          })
      const verdict = result.verdict
      results.push({ col: spot.col, row: spot.row, height: spot.height, won: spot.won, supply, verdict, reason: result.reason })
      if (spot.won) {
        if (verdict === 'unreachable') failed = true
        else if (verdict === 'inconclusive') inconclusive ??= `no answer within the limit: ${result.reason ?? 'unknown'}`
      } else {
        if (verdict === 'reachable') failed = true
        else if (verdict === 'inconclusive') inconclusive ??= `no answer within the limit: ${result.reason ?? 'unknown'}`
      }
    }
    const verdict: EchoRoomCheck['verdict'] = failed ? 'fail' : inconclusive !== null ? 'inconclusive' : 'pass'
    roomChecks.push({ room, verdict, spots: results, reason: inconclusive })
  }
  if (roomChecks.length === 0) {
    return { verdict: 'inconclusive', rooms: [], reason: 'no limited room was checked' }
  }
  const verdict: EchoRoomCheckReport['verdict'] = roomChecks.some((r) => r.verdict === 'fail')
    ? 'fail'
    : roomChecks.some((r) => r.verdict === 'inconclusive')
      ? 'inconclusive'
      : 'pass'
  const reason = roomChecks.find((r) => r.verdict === 'inconclusive')?.reason ?? null
  return { verdict, rooms: roomChecks, reason }
}
