// The plain boss room's players: start a room at its own flag inside the joined map (for the
// frame-by-frame proof against the single rooms), and play the whole level from the entrance to the
// goal — once acting at once, once after watching one whole cycle in each room. Only the real
// `stepSim` and real key presses are used.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { echoRoomAtColumn, roomLamps, roomStartSupply } from '../../game/echo-rooms.ts'
import { clockmakerRoomSpec, CM2_FAR_X, CM_FLOOR_Y, type ClockmakerRoomId } from '../../boss/clockmaker.ts'
import {
  CM_JOINED_LAYOUT,
  joinedWayStepCols,
  type ClockmakerJoinedField,
  type ClockmakerJoinedLayout,
} from '../../boss/clockmaker-joined.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LEVEL_ROWS } from './test-5-B.level.ts'
import { IDLE, key, room1Plan, room2Plan, room3Plan } from './test-clockmaker-player.ts'

/** The joined map, parsed. */
export function joinedMap() {
  return parseLevel(LEVEL_ROWS)
}

/** The plain room's own rules (the joined boss, its echo rooms). */
export function joinedRules() {
  return simRulesFor('test-5-B')
}

export function joinedField(sim: SimState): ClockmakerJoinedField {
  return sim.boss as ClockmakerJoinedField
}

/** The joined sim placed at `room`'s flag, as a player who walked there would have it. */
export function startJoinedRoom(room: ClockmakerRoomId, grown = false, phase = 0): SimState {
  const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
  const field = joinedField(sim)
  const origin = field.originOf(room)
  const spec = clockmakerRoomSpec(room)
  const x = origin + spec.spawn.col * TILE
  const y = spec.spawn.row * TILE
  // Claim every flag at or left of this room's flag (the debug spawn's own rule).
  const echoRoom = echoRoomAtColumn(sim.rules.echoRooms ?? [], sim.checkpoints, x)
  sim.echoRoom = echoRoom
  sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, echoRoom)
  sim.lampGhosts = roomLamps(sim.rules.echoRooms, echoRoom).map(() => 'home')
  sim.lampClears = sim.lampGhosts.map(() => true)
  sim.lampEchoes = sim.lampGhosts.map(() => null)
  sim.lampGhost = 'home'
  sim.lampClear = true
  sim.nextCheckpointIndex = Math.min(echoRoom, sim.checkpoints.length - 1)
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
  sim.checkpoint = echoRoom > 0 ? (sim.checkpoints[echoRoom - 1] ?? null) : (sim.checkpoints[0] ?? null)
  sim.respawn = { x, y }
  sim.player = createPlayer(x, y, 14)
  if (grown) {
    const p = createPlayer(x, y + 14 - SUPER_H, SUPER_H)
    p.grounded = true
    sim.player = p
    sim.power = 'super'
  }
  sim.player.meter = METER_MAX
  if (phase !== 0) {
    // Tell the field where Pip stands (a debug start's `prime`) so the phase lands on this room.
    field.prime?.(sim.cargo, x)
    field.startAtPhase(phase)
  }
  return sim
}

/** The single-room plan of a room, placed in the joined map at the room's origin. */
export function joinedRoomPlan(
  room: 1 | 2 | 3,
  layout: ClockmakerJoinedLayout,
  o: { watch?: boolean; joinedHop?: boolean } = {},
): (sim: SimState, f: number) => SimInput | null {
  const originX = layout.rooms.find((r) => r.room === room)!.col * TILE
  if (room === 1) return room1Plan({ originX, actAt: o.watch === true ? 180 : 240, actCycle: o.watch === true ? 1 : 0 })
  if (room === 2) return room2Plan({ originX, actAt: 240, actCycle: o.watch === true ? 1 : 0, joinedHop: o.joinedHop === true })
  return room3Plan({ originX, placeAt: 242, actCycle: o.watch === true ? 1 : 0 })
}

export interface JoinedRunResult {
  /** Steps from the level's first step to the step the goal was reached on (inclusive). */
  readonly total: number
  readonly deaths: number
  readonly goalReached: boolean
  /** Per room: won or not. */
  readonly won: readonly boolean[]
  /** Steps of the entrance before room 1's first step. */
  readonly entrance: number
  /** Steps of each room, from its first step (cycle frame 0) to its win step inclusive. */
  readonly perRoom: readonly number[]
  /** Steps of each way, after room i's win step up to (not including) the next room's first step. */
  readonly perWay: readonly number[]
  /** Steps after the last room's win step through the goal step inclusive. */
  readonly goal: number
}

interface JumpState {
  f: number
  hold: number
}

/** The way's step to jump (when the walker is on the floor just before a way step), or -1. */
function stepAhead(sim: SimState, layout: ClockmakerJoinedLayout): number {
  const p = sim.player
  if (!p.grounded) return -1
  if (Math.abs(p.y + p.h - CM_FLOOR_Y) > 0.01) return -1
  for (let i = 0; i < layout.rooms.length - 1; i++) {
    const step = joinedWayStepCols(layout, i)
    const leftX = step.first * TILE
    if (p.x + 12 >= leftX - 10 && p.x < leftX + 4) return leftX
  }
  return -1
}

/**
 * Play the whole plain room from the entrance to the goal: walk in, play each room with its own
 * scripted plan (acting at once, or after watching one whole cycle with `watch`), walk each way
 * (jumping its step), ride room 2's ghost over the pit after its win, and walk to the goal.
 */
export function playJoinedRun(
  sim: SimState,
  o: { watch?: boolean; cap?: number; layout?: ClockmakerJoinedLayout } = {},
): JoinedRunResult {
  const field = joinedField(sim)
  const layout = o.layout ?? CM_JOINED_LAYOUT
  const cap = o.cap ?? 6000
  const rooms = layout.rooms.map((r) => r.room)
  const plans = new Map<ClockmakerRoomId, (s: SimState, f: number) => SimInput | null>()
  const startStep: Record<number, number> = {}
  const wonStep: Record<number, number> = {}
  let current: ClockmakerRoomId | null = null
  let lastWon: ClockmakerRoomId | null = null
  let jump: JumpState = { f: -1, hold: 0 }
  let goalStep = -1
  let steps = 0
  for (let f = 0; f < cap; f++) {
    if (sim.goalReached) break
    const active = field.active
    let input: SimInput
    if (active !== null) {
      let plan = plans.get(active)
      if (plan === undefined) {
        plan = joinedRoomPlan(active as 1 | 2 | 3, layout, { watch: o.watch === true, joinedHop: true })
        plans.set(active, plan)
      }
      input = plan(sim, f) ?? IDLE
    } else {
      input = walkerInput(sim, f, jump, layout, lastWon)
    }
    stepSim(sim, input)
    steps = f + 1
    const after = field.active
    if (after !== null && after !== current) {
      current = after
      startStep[after] = f
    }
    if (current !== null && field.roomWon(current) && wonStep[current] === undefined) {
      wonStep[current] = f
      lastWon = current
      current = null
    }
    if (sim.goalReached) {
      goalStep = f
      break
    }
  }
  const perRoom: number[] = []
  const perWay: number[] = []
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i]!
    const start = startStep[room]
    const won = wonStep[room]
    perRoom.push(start === undefined || won === undefined ? 0 : won - start + 1)
    if (i < rooms.length - 1) {
      const next = startStep[rooms[i + 1]!]
      perWay.push(won === undefined || next === undefined ? 0 : next - won - 1)
    }
  }
  const last = rooms[rooms.length - 1]!
  const lastWonStep = wonStep[last]
  const firstStart = startStep[rooms[0]!]
  return {
    total: steps,
    deaths: sim.deaths,
    goalReached: sim.goalReached,
    won: rooms.map((r) => wonStep[r] !== undefined),
    entrance: firstStart === undefined ? steps : firstStart,
    perRoom,
    perWay,
    goal: goalStep < 0 || lastWonStep === undefined ? 0 : goalStep - lastWonStep,
  }
}

/** The walker between rooms: walk right, jump the way's step, and ride room 2's ghost over its pit. */
function walkerInput(sim: SimState, f: number, jump: JumpState, layout: ClockmakerJoinedLayout, lastWon: ClockmakerRoomId | null): SimInput {
  const p = sim.player
  // Room 2's win leaves Pip over the pit: stay over the ghost until it reaches the far bank, then walk off.
  if (lastWon === 2) {
    const r2 = layout.rooms.find((r) => r.room === 2)
    if (r2 !== undefined) {
      const bankX = r2.col * TILE + CM2_FAR_X
      if (p.x < bankX + 8) {
        const e = sim.field.echoes[0]
        if (e !== undefined) {
          if (e.x >= bankX) return key(1)
          // Stay where he landed on the ghost (the jump kept the ghost's 1.25 px/f, so he rides at the
          // same offset): steer only when the bounce or a drift took him off that spot.
          const target = e.x + e.w / 2
          if (p.x < target - 1.5) return key(1)
          if (p.x > target + 1.5) return key(-1)
          return key(0)
        }
      }
    }
  }
  if (jump.f >= 0) {
    const j = f - jump.f
    if (p.grounded && j > 2) jump.f = -1
    else return key(1, j < jump.hold, j === 0)
  }
  if (stepAhead(sim, layout) >= 0) {
    jump.f = f
    jump.hold = 12
    return key(1, true, true)
  }
  return key(1)
}
