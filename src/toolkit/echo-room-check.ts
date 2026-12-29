/**
 * The level-tool check for World 5's per-room Echo rules (`echoRooms`).
 *
 * For every room with an Echo limit it asks the real solver, for small (14 px) and grown (26 px) Pip
 * alike, with the room's Echo supply at 0 and every gate shut:
 *
 *   - A room without a lamp:
 *     1. from inside every won place, the room's exit can be claimed without an Echo; and
 *     2. from no other place in the room where Pip can stand can the exit be claimed.
 *   - A room with a ghost lamp (`lamp`, or several in `lamps`): the ghost sits in the lamp, so without one Pip cannot leave
 *     through an Echo gate. It must prove that the room is never stuck and that its won places are
 *     honest:
 *     1. from every place where Pip can stand, he gets back to the lamp of this room or an earlier
 *        one, or to the exit, or he can die and start again at the room's flag (whose landing place
 *        itself reaches a lamp or the exit); and
 *     2. from inside every won place, the exit can be claimed without an Echo.
 *     A place outside the won places that reaches the exit without a ghost is allowed: in a lamp room
 *     reaching the exit is never stuck. Reaching a lamp also counts as not stuck even when the exit
 *     cannot be reached with its ghost: the check needs a scripted clear beside it.
 *
 * The exit is the claim itself: the room number moving on (`echoRoom > room`), or the goal — never
 * the flag's column, which an at-height flag only claims from its own floor up. The places asked
 * about run from the left edge of the map (Pip can step back left of the room's start) to the room's
 * last column: the exit column and everything right of it for an at-height flag, the column before
 * the exit for a plain one, and the whole map for the last room. A lamp room's places are filtered
 * by a flood that climbs without limit, so a place only an Echo could reach is still asked about.
 *
 * A "place where Pip can stand" is a tile cell whose top is solid or a one-way plank with an open
 * cell above it, where the height in question fits, plus the tops of shut doors and hatches (a door's
 * box is three tiles tall). The floor inside a shut door's own box is not a standing place: Pip's body
 * does not fit there while the gate is shut. A search branch ends when the room restarts. The Echo
 * key is never pressed. Enemies and items are stripped as the rating guide's geometry checks do; a
 * `?` block stays solid, as it is in the game. There is no static shortcut of the check's own: every
 * spot is asked of the real solver.
 *
 * Anything the check cannot answer is reported as `inconclusive` with the reason — "no answer within
 * the limit" for a solver cap, or the non-tile standing places (cargo, treads, piston heads, timed
 * doors, water and current) it does not ask about — and never as a pass. `fail` is only ever a real
 * `reachable` answer where it must not be, or a real `unreachable` answer where it must be.
 *
 * Each room has its own budget of solver states (`ECHO_ROOM_CHECK_ROOM_STATE_BUDGET`), so one heavy
 * room cannot eat the rooms after it. A room that spends its budget before its last spot is reported
 * inconclusive, naming the room and the budget — never a pass, never a fail; a fail found before the
 * budget stays a fail.
 *
 * Pure and DOM-free.
 */

import { PLAYER_W, TILE } from '../physics/constants.ts'
import { overlapsSolid, type Box } from '../physics/collision.ts'
import { createPlayer } from '../physics/player.ts'
import { findCheckpoints, isOneWay, isSolid, parseLevel, tileAt, type TileMap } from '../physics/tilemap.ts'
import { inWonPlace, lampBox, roomLamps, type EchoLamp, type EchoRoomRule } from '../game/echo-rooms.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { solve, stripEnemiesAndItems, type ReachTarget, type ReachVerdict } from './reachability.ts'
import { flood, openSpaceCovers, proveDeathUnreachable, proveJumpSealed } from './climb-seal.ts'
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
  /**
   * The answer for this place. In a room without a lamp it is the exit's answer; in a room with a
   * lamp, a won place's is the exit's answer and any other place's is `reachable` when the lamp, the
   * exit or a death (back at a good flag) can be reached.
   */
  readonly verdict: ReachVerdict
  /** The solver's reason, set when inconclusive ("no answer within the limit"). */
  readonly reason: string | null
}

export interface EchoRoomCheck {
  readonly room: number
  readonly verdict: 'pass' | 'fail' | 'inconclusive'
  readonly spots: readonly EchoRoomSpotCheck[]
  /** Why the room is inconclusive, when it is. */
  readonly reason: string | null
  /** The solver states the room's questions spent (visited states, the unit of the room's state budget). */
  readonly states: number
}

export interface EchoRoomCheckReport {
  readonly verdict: 'pass' | 'fail' | 'inconclusive'
  readonly rooms: readonly EchoRoomCheck[]
  readonly reason: string | null
}

/**
 * The caps the check hands the solver when none are given. The check asks about many places and every
 * question must be bounded: a place the solver cannot decide within them is reported inconclusive,
 * never counted as a pass.
 */
export const ECHO_ROOM_CHECK_CAPS = { maxStates: 3000, maxFrames: 400 } as const

/**
 * The solver states one room may spend across all its spots. Counted in visited states (the same unit
 * as `caps.maxStates`), per room, so one heavy room cannot eat the rooms after it; chosen so a whole
 * level stays well under five minutes on a quiet laptop. A room that reaches it before its last spot
 * is reported inconclusive with the room and the budget in the reason, never a pass and never a fail.
 */
export const ECHO_ROOM_CHECK_ROOM_STATE_BUDGET = 15_000

export interface EchoRoomCheckOptions {
  /** Caps handed to the solver; an inconclusive answer is reported, never counted as a pass. */
  readonly caps?: Partial<{ readonly maxStates: number; readonly maxFrames: number }>
  /**
   * Caps for a second try, in a lamp room only: a place (or the flag's landing place) no answer decided within `caps` is asked once more with these, a
   * death first (the short way out behind a gate), then a lamp, then the exit. Absent: no second try.
   */
  readonly retryCaps?: Partial<{ readonly maxStates: number; readonly maxFrames: number }>
  /** Solver states one room may spend; default is ECHO_ROOM_CHECK_ROOM_STATE_BUDGET. */
  readonly roomStateBudget?: number
  /** Rooms with a budget of their own, by room number; every other room keeps `roomStateBudget`. */
  readonly roomStateBudgets?: Readonly<Record<number, number>>
  /**
   * Wall-clock milliseconds one room may spend across all its questions. Absent: no time limit (the
   * state budget alone bounds it). A room that reaches it is reported inconclusive with the time cap
   * in its reason — never a pass, never a fail — so a slow-tier run ends inside its own limit.
   */
  readonly roomTimeLimitMs?: number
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

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }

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

/**
 * Every place in the room where Pip of `height` can stand. The floor inside a shut door's box is not
 * one: with the gate shut Pip's body does not fit there.
 */
function standableSpots(
  map: TileMap,
  rule: EchoRoomRule,
  doors: readonly Box[],
  firstCol: number,
  lastCol: number,
): Spot[] {
  const spots: Spot[] = []
  for (let col = Math.max(0, firstCol); col <= Math.min(map.cols - 1, lastCol); col++) {
    for (let row = 1; row < map.rows; row++) {
      const top = tileAt(map, col, row)
      if (!isSolid(top) && !isOneWay(top)) continue
      if (isSolid(tileAt(map, col, row - 1)) || isOneWay(tileAt(map, col, row - 1))) continue
      const x = col * TILE + (TILE - PLAYER_W) / 2
      for (const height of [14, 26] as const) {
        const y = row * TILE - height
        const body = { x, y, w: PLAYER_W, h: height }
        if (y < 0 || overlapsSolid(body, map)) continue
        if (doors.some((door) => boxesOverlap(body, door))) continue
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

/**
 * Where Pip lands after a death in `room`: the room's own start (its flag, or the spawn for the first
 * room), falling to the ground. Null when the start itself kills him or he never lands.
 */
function respawnLanding(
  map: TileMap,
  rules: ProfileRules,
  room: number,
): { readonly col: number; readonly row: number; readonly height: number } | null {
  const sim = createSim(map, undefined, rules)
  const checkpoints = findCheckpoints(map)
  const exit = checkpoints[room]
  sim.echoRoom = room
  sim.echoesLeft = 0
  sim.restartHold = 0
  sim.echoLampFlashF = 0
  sim.echoRelightF = -1
  const start = room === 0 ? sim.respawn : { x: checkpoints[room - 1]!.x, y: checkpoints[room - 1]!.y }
  sim.respawn = { x: start.x, y: start.y }
  sim.nextCheckpoint = exit ?? checkpoints[checkpoints.length - 1] ?? null
  sim.nextCheckpointIndex = exit !== undefined ? room : Math.max(0, checkpoints.length - 1)
  sim.checkpoint = room === 0 ? (checkpoints[0] ?? null) : (checkpoints[room - 1] ?? null)
  sim.player = createPlayer(start.x, start.y, 14)
  sim.power = 'small'
  for (let i = 0; i < 240; i++) {
    stepSim(sim, STILL)
    if (sim.deaths > 0) return null
    if (sim.player.grounded) break
  }
  if (!sim.player.grounded) return null
  const p = sim.player
  return {
    col: Math.floor((p.x + PLAYER_W / 2) / TILE),
    row: Math.round((p.y + p.h) / TILE),
    height: p.h,
  }
}

/** The room's exit: the claim of its checkpoint flag, or the goal. */
function exitTarget(checkpoints: readonly { readonly x: number; readonly atHeight: boolean }[], room: number): ReachTarget {
  if (checkpoints[room] !== undefined) return { kind: 'claim', room }
  return { kind: 'goal' }
}

/** The lamp's touch box as a solver target: Pip touching the lamp takes its ghost. */
function lampTarget(lamp: EchoLamp): ReachTarget {
  const box = lampBox(lamp)
  return { kind: 'rect', x: box.x, y: box.y, w: box.w, h: box.h }
}

/**
 * The columns whose standing places belong to the room. Every room, lamp or not, is asked from the
 * left edge of the map: Pip can step back left of the room's start and still reach its exit, and in a
 * lamp room he can go back to an earlier room's lamp for the one ghost.
 */
function roomColumns(
  map: TileMap,
  checkpoints: readonly { readonly x: number; readonly atHeight: boolean }[],
  room: number,
  _lampRoom: boolean,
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
  const caps = options.caps ?? ECHO_ROOM_CHECK_CAPS
  const defaultBudget = options.roomStateBudget ?? ECHO_ROOM_CHECK_ROOM_STATE_BUDGET
  const roomChecks: EchoRoomCheck[] = []
  for (let room = 0; room < rooms.length; room++) {
    const rule = rooms[room]
    if (rule.echoes === null) continue
    if (options.rooms !== undefined && !options.rooms.includes(room)) continue
    const { first, last } = roomColumns(map, checkpoints, room, roomLamps(rooms, room).length > 0)
    const cannotAsk = roomCannotAsk(map, rules, first, last)
    if (cannotAsk !== null) {
      roomChecks.push({ room, verdict: 'inconclusive', spots: [], reason: cannotAsk, states: 0 })
      continue
    }
    // The geometry the search runs on: enemies and items gone, but `?` kept solid as it is in the
    // game (written as `#` so the solver's own strip does not remove it again).
    const geometryRows = stripEnemiesAndItems(input.rows.map((row) => row.replaceAll('?', '#')))
    const geometryMap = parseLevel(geometryRows)
    const doors = createSim(geometryMap, undefined, rules).switches.doors
    const allSpots = [
      ...standableSpots(geometryMap, rule, doors, first, last),
      ...doorTopSpots(geometryMap, rule, doors, first, last),
    ]
    const lamp = roomLamps(rooms, room)[0]
    // Any lamp of this room or an earlier one gives the one ghost: Pip can walk back to it.
    const lampTargets: ReachTarget[] = []
    for (let i = 0; i <= room && i < rooms.length; i++) {
      for (const l of roomLamps(rooms, i)) lampTargets.push(lampTarget(l))
    }
    // In a lamp room, a place walled off from the room's start (a sealed pocket) is no place Pip can
    // reach, so it is not asked about. The flood climbs without limit (with an Echo Pip can climb
    // anything he can hold on to), so a place it does not reach is certainly unreachable.
    let spots = allSpots
    if (lamp !== undefined) {
      const landing = respawnLanding(geometryMap, rules, room)
      if (landing !== null && openSpaceCovers(geometryMap, rules)) {
        const reached = flood(geometryMap, Infinity, new Set(), [{ col: landing.col, row: landing.row - 1 }], false)
        spots = allSpots.filter((spot) => reached.has(`${spot.col},${spot.row - 1}`))
      }
    }
    const target = exitTarget(checkpoints, room)
    // The solver states this room has spent so far; the room's own budget bounds them, so a heavy room
    // cannot eat the rooms after it.
    let spent = 0
    const roomStateBudget = options.roomStateBudgets?.[room] ?? defaultBudget
    // The room's own wall-clock deadline, when the caller sets one: every question is bounded by what
    // is left of it, so an unfinished room ends inside its limit and reports the time cap.
    const deadline = options.roomTimeLimitMs === undefined ? undefined : performance.now() + options.roomTimeLimitMs
    const timeReason = `hit the time cap (${options.roomTimeLimitMs} ms, ${spent} states); the room reached its time limit and no new question was asked`
    const ask = (start: SimState, askTarget: ReachTarget, askCaps = caps) => {
      // One deadline: once it has passed, no new question is started; the time cap stays the reason.
      if (deadline !== undefined && performance.now() >= deadline) {
        return {
          verdict: 'inconclusive' as const,
          frames: null,
          inputs: null,
          cap: 'time' as const,
          reason: timeReason,
          stats: { expanded: 0, visited: 0, ms: 0, engine: 'proof' as const },
        }
      }
      const bounded = deadline === undefined ? askCaps : { ...askCaps, maxMs: Math.max(0, deadline - performance.now()) }
      const result = solve({ rows: geometryRows, target: askTarget, echo: false, strip: true, caps: bounded, rules, start })
      spent += result.stats.visited
      return result
    }
    // A sound static proof before the search: the jump model (walls ignored, measured jump envelope)
    // or the flood (no fall out of the map) shows the target out of reach at once.
    const provedUnreachable = (spot: Spot, askTarget: ReachTarget): string | null => {
      if (proveJumpSealed(geometryMap, rules, askTarget, { col: spot.col, row: spot.row })) {
        return 'static proof: no Echo-free jump or fall from this place reaches the target'
      }
      if (askTarget.kind === 'death' && proveDeathUnreachable(geometryMap, rules, { col: spot.col, row: spot.row - 1 })) {
        return 'static proof: no fall out of the map is reachable from this place'
      }
      return null
    }
    const askWithProof = (spot: Spot, askTarget: ReachTarget): { verdict: ReachVerdict; reason: string | null } => {
      const proof = provedUnreachable(spot, askTarget)
      if (proof !== null) return { verdict: 'unreachable', reason: proof }
      const r = ask(startOnSpot(geometryMap, rules, room, spot, 0), askTarget)
      return { verdict: r.verdict, reason: r.reason }
    }

    // Any lamp of rooms 0..room: reachable when one of them is; unreachable only when every one is.
    const askAnyLamp = (spot: Spot): { verdict: ReachVerdict; reason: string | null } => {
      let inconclusive: { verdict: ReachVerdict; reason: string | null } | null = null
      let unreachable: { verdict: ReachVerdict; reason: string | null } | null = null
      for (const lampAsk of lampTargets) {
        const r = askWithProof(spot, lampAsk)
        if (r.verdict === 'reachable') return r
        if (r.verdict === 'inconclusive') inconclusive ??= r
        else unreachable ??= r
      }
      return inconclusive ?? unreachable ?? { verdict: 'unreachable', reason: 'no lamp in this room or an earlier one' }
    }

    // In a lamp room, a death puts Pip back at the room's flag: that landing place must itself reach
    // the lamp or the exit, or dying would return him to a place that is stuck too.
    let respawnCanLeave: 'yes' | 'no' | 'unknown' = 'unknown'
    if (lamp !== undefined) {
      const landing = respawnLanding(geometryMap, rules, room)
      if (landing === null) {
        respawnCanLeave = 'unknown'
      } else {
        const start = startOnSpot(geometryMap, rules, room, landing, 0)
        let toLamp: { verdict: ReachVerdict } = { verdict: 'unreachable' }
        for (const lampAsk of lampTargets) {
          const r = ask(start, lampAsk)
          if (r.verdict === 'reachable') {
            toLamp = r
            break
          }
          if (r.verdict === 'inconclusive') toLamp = r
        }
        if (toLamp.verdict === 'reachable') respawnCanLeave = 'yes'
        else {
          const toExit = ask(startOnSpot(geometryMap, rules, room, landing, 0), target)
          if (toExit.verdict === 'reachable') respawnCanLeave = 'yes'
          else if (toLamp.verdict === 'unreachable' && toExit.verdict === 'unreachable') respawnCanLeave = 'no'
          else {
            // Undecided within the caps: the same second try as a place gets, a lamp first, then the exit.
            const again = (t: ReachTarget): boolean =>
              options.retryCaps !== undefined && ask(startOnSpot(geometryMap, rules, room, landing, 0), t, options.retryCaps).verdict === 'reachable'
            respawnCanLeave = lampTargets.some(again) || again(target) ? 'yes' : 'unknown'
          }
        }
      }
    }

    const results: EchoRoomSpotCheck[] = []
    let failed = false
    let inconclusive: string | null = null
    let budgetHit = false
    const budgetReason = `no answer within the limit: room ${room} used its state budget (${roomStateBudget} states)`
    const noteInconclusive = (reason: string | null): void => {
      inconclusive ??= `no answer within the limit: ${reason ?? 'unknown'}`
    }
    for (const spot of spots) {
      // Out of the room's state budget: the rest of the room is not asked, and the room is
      // inconclusive for the budget (a fail already found stays a fail).
      if (spent >= roomStateBudget) {
        budgetHit = true
        break
      }
      // Past the room's time limit: no new spot is asked; the time cap is the room's reason (a fail
      // already found stays a fail).
      if (deadline !== undefined && performance.now() >= deadline) {
        noteInconclusive(timeReason)
        break
      }
      const supply = 0
      const start = startOnSpot(geometryMap, rules, room, spot, supply)
      let verdict: ReachVerdict
      let reason: string | null = null
      if (lamp === undefined) {
        // A room without a lamp: won places must reach the exit, every other place must not.
        const result = ask(start, target)
        verdict = result.verdict
        reason = result.reason
        if (spot.won) {
          if (verdict === 'unreachable') failed = true
          else if (verdict === 'inconclusive') noteInconclusive(reason)
        } else {
          if (verdict === 'reachable') failed = true
          else if (verdict === 'inconclusive') noteInconclusive(reason)
        }
      } else if (spot.won) {
        // A won place must lead to the exit without a ghost.
        const result = askWithProof(spot, target)
        verdict = result.verdict
        reason = result.reason
        if (verdict === 'unreachable') failed = true
        else if (verdict === 'inconclusive') noteInconclusive(reason)
      } else {
        // Any other place: the lamp, the exit, or a death back at a flag that can leave.
        const toLamp = askAnyLamp(spot)
        if (toLamp.verdict === 'reachable') {
          verdict = 'reachable'
        } else {
          const toExit = askWithProof(spot, target)
          if (toExit.verdict === 'reachable') {
            verdict = 'reachable'
          } else {
            const toDeath = askWithProof(spot, { kind: 'death' })
            if (toDeath.verdict === 'reachable' && respawnCanLeave === 'yes') {
              verdict = 'reachable'
            } else if (toDeath.verdict === 'reachable' && respawnCanLeave === 'unknown') {
              verdict = 'inconclusive'
              reason = 'can die here, but the flag landing place could not be shown to reach the lamp or the exit'
              noteInconclusive(reason)
            } else if (toLamp.verdict === 'unreachable' && toExit.verdict === 'unreachable' && toDeath.verdict === 'unreachable') {
              verdict = 'unreachable'
              reason = `stuck: neither the lamp nor the exit nor a death is reachable from col ${spot.col}, row ${spot.row} (height ${spot.height})`
              failed = true
            } else {
              const again = (t: ReachTarget): boolean =>
                options.retryCaps !== undefined && ask(startOnSpot(geometryMap, rules, room, spot, 0), t, options.retryCaps).verdict === 'reachable'
              const decided = (respawnCanLeave === 'yes' && again({ kind: 'death' })) || lampTargets.some(again) || again(target)
              verdict = decided ? 'reachable' : 'inconclusive'
              if (!decided) reason =
                [toLamp, toExit, toDeath].find((r) => r.verdict === 'inconclusive')?.reason ??
                'no answer within the limit'
              if (!decided) noteInconclusive(reason)
            }
          }
        }
      }
      results.push({ col: spot.col, row: spot.row, height: spot.height, won: spot.won, supply, verdict, reason })
    }
    const verdict: EchoRoomCheck['verdict'] =
      failed ? 'fail' : budgetHit || inconclusive !== null ? 'inconclusive' : 'pass'
    roomChecks.push({ room, verdict, spots: results, reason: budgetHit ? budgetReason : inconclusive, states: spent })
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
