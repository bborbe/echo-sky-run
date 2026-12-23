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
 * started with a supply of 0, as in the game, and the Echo key is never pressed. Enemies and items
 * are stripped as the rating guide's geometry checks do; a `?` block stays solid, as it is in the
 * game. There is no static shortcut: every spot is asked of the real solver.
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
  /** Test seam: called with each search's starting sim, so a test can see what the search started from. */
  readonly onStart?: (sim: SimState) => void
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
    // The geometry the search runs on: enemies and items gone, but `?` kept solid as it is in the
    // game (written as `#` so the solver's own strip does not remove it again).
    const geometryRows = stripEnemiesAndItems(input.rows.map((row) => row.replaceAll('?', '#')))
    const geometryMap = parseLevel(geometryRows)
    const doors = createSim(geometryMap, undefined, rules).switches.doors
    const spots = [
      ...standableSpots(geometryMap, rule, first, last),
      ...doorTopSpots(geometryMap, rule, doors, first, last),
    ]
    const target = exitTarget(checkpoints, room)
    const results: EchoRoomSpotCheck[] = []
    let failed = false
    let inconclusive: string | null = null
    for (const spot of spots) {
      const supply = 0
      const start = startOnSpot(geometryMap, rules, room, spot, supply)
      options.onStart?.(start)
      const result = solve({
        rows: geometryRows,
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
