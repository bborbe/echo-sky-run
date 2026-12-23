/**
 * The level-tool check for World 5's per-room Echo rules (`echoRooms`).
 *
 * For every room with an Echo limit it asks the real solver two questions:
 *   1. from inside every won place, the room's exit can be reached without an Echo; and
 *   2. with no Echo left, from no other place in the room where Pip can stand can the exit be reached.
 *
 * A "place where Pip can stand" is a tile cell whose top is solid or a one-way plank with an open
 * cell above it, on the room's own columns. The search starts from a sim placed on that cell, in that
 * room, with the room's Echo count (question 1) or zero Echoes (question 2). The Echo key is never
 * pressed, and enemies/items are stripped as the rating guide's geometry checks do.
 *
 * A question the solver cannot settle within its cap is reported as `inconclusive` with the solver's
 * own reason — "no answer within the limit" — and never as a pass. `fail` is only ever a real
 * `reachable` answer where the exit must not be, or a real `unreachable` answer where it must be.
 *
 * Pure and DOM-free.
 */

import { PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid } from '../physics/collision.ts'
import { createPlayer } from '../physics/player.ts'
import { findCheckpoints, isOneWay, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { inTileBox, type EchoRoomRule } from '../game/echo-rooms.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { solve, type ReachTarget } from './reachability.ts'
import type { ProfileRules } from './level.ts'

export interface EchoRoomSpotCheck {
  readonly col: number
  readonly row: number
  /** True for a spot inside a won place (the exit must be reachable), false for any other spot. */
  readonly won: boolean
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
  readonly won: boolean
}

/** The room's column span: from the previous checkpoint (or the left edge) to the exit column. */
function roomColumns(map: TileMap, checkpoints: readonly { readonly x: number }[], room: number): { first: number; last: number } {
  const first = room === 0 ? 0 : Math.floor((checkpoints[room - 1]?.x ?? 0) / TILE)
  // The exit's own column is the exit, not a standing place of the room it ends.
  const last =
    room < checkpoints.length
      ? Math.floor((checkpoints[room]?.x ?? map.cols * TILE) / TILE) - 1
      : map.cols - 1
  return { first, last }
}

/** Every cell in the room where Pip can stand (small Pip: 14 px in a 16 px cell). */
function standableSpots(map: TileMap, rule: EchoRoomRule, firstCol: number, lastCol: number): Spot[] {
  const spots: Spot[] = []
  for (let col = Math.max(0, firstCol); col <= Math.min(map.cols - 1, lastCol); col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!isSolid(top) && !isOneWay(top)) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      const x = col * TILE + (TILE - PLAYER_W) / 2
      const y = row * TILE - 14
      if (overlapsSolid({ x, y, w: PLAYER_W, h: 14 }, map)) continue
      spots.push({ col, row, won: inWon(rule, x, y) })
    }
  }
  return spots
}

function inWon(rule: EchoRoomRule, x: number, y: number): boolean {
  for (let i = 0; i < rule.won.length; i++) if (inTileBox(rule.won[i], x, y, 14)) return true
  return false
}

/** A sim placed on one standing spot in `room`, with the room's Echo supply set as asked. */
function startOnSpot(
  map: TileMap,
  rules: ProfileRules,
  room: number,
  spot: { readonly col: number; readonly row: number },
  echoesLeft: number,
): SimState {
  const sim = createSim(map, undefined, rules)
  const checkpoints = findCheckpoints(map)
  const exit = checkpoints[room]
  sim.echoRoom = room
  sim.echoesLeft = echoesLeft
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
  const start = room === 0 ? sim.respawn : { x: checkpoints[room - 1]!.x, y: checkpoints[room - 1]!.y }
  sim.respawn = { x: start.x, y: start.y }
  sim.nextCheckpoint = exit ?? checkpoints[checkpoints.length - 1] ?? null
  sim.nextCheckpointIndex = exit !== undefined ? room : Math.max(0, checkpoints.length - 1)
  sim.checkpoint = room === 0 ? (checkpoints[0] ?? null) : (checkpoints[room - 1] ?? null)
  const x = spot.col * TILE + (TILE - PLAYER_W) / 2
  const y = spot.row * TILE - 14
  const player = createPlayer(x, y, 14)
  player.grounded = true
  sim.player = player
  return sim
}

/** The room's exit: the next checkpoint's column (claimed at any height) or the goal. */
function exitTarget(map: TileMap, checkpoints: readonly { readonly x: number }[], room: number): ReachTarget {
  const checkpoint = checkpoints[room]
  if (checkpoint !== undefined) {
    return { kind: 'rect', x: checkpoint.x, y: 0, w: TILE, h: map.rows * TILE }
  }
  return { kind: 'goal' }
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
    const limit = rule.echoes
    const { first, last } = roomColumns(map, checkpoints, room)
    const spots = standableSpots(map, rule, first, last)
    const target = exitTarget(map, checkpoints, room)
    const results: EchoRoomSpotCheck[] = []
    let failed = false
    let inconclusive: string | null = null
    for (const spot of spots) {
      const echoesLeft = spot.won ? limit : 0
      const start = startOnSpot(map, rules, room, spot, echoesLeft)
      const result = solve({
        rows: input.rows,
        target,
        echo: false,
        strip: true,
        caps: options.caps,
        rules,
        start,
      })
      const verdict = result.verdict
      results.push({ col: spot.col, row: spot.row, won: spot.won, verdict, reason: result.reason })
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
  const verdict: EchoRoomCheckReport['verdict'] = roomChecks.some((r) => r.verdict === 'fail')
    ? 'fail'
    : roomChecks.some((r) => r.verdict === 'inconclusive')
      ? 'inconclusive'
      : 'pass'
  const reason = roomChecks.find((r) => r.verdict === 'inconclusive')?.reason ?? null
  return { verdict, rooms: roomChecks, reason }
}
