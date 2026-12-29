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
import { clockmakerRoomSpec, CM2_FAR_X, CM4_LEDGE, CM4_SLIT, CM_FLOOR_Y, type ClockmakerRoomId } from '../../boss/clockmaker.ts'
import {
  CM_JOINED_LAYOUT,
  joinedStairSteps,
  joinedWayStepCols,
  type ClockmakerJoinedField,
  type ClockmakerJoinedLayout,
} from '../../boss/clockmaker-joined.ts'
import { simRulesFor } from '../sim-rules.ts'
import { LEVEL_ROWS } from './test-5-B.level.ts'
import { IDLE, key, room1Plan, room2Plan, room3Plan, room4Plan } from './test-clockmaker-player.ts'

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

/** The whole level from the entrance, optionally starting big. */
export function startJoinedLevel(grown: boolean): SimState {
  const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
  if (grown) {
    const p = sim.player
    sim.player = createPlayer(p.x, p.y + p.h - SUPER_H, SUPER_H)
    sim.player.grounded = true
    sim.power = 'super'
  }
  return sim
}

/**
 * The joined sim as if Pip had walked from the entrance through rooms 1 to 3 and now stands on room
 * 4's corridor at its right edge (the wall face): every flag up to room 3 claimed (echo room 3, the
 * respawn at room 3's flag), room 4's own flag not yet reached. For the falls before room 4's flag.
 */
export function startJoinedCorridor(grown = false): SimState {
  const sim = createSim(joinedMap(), NO_ASSISTS, joinedRules())
  const field = joinedField(sim)
  const origin = field.originOf(4)
  const x = origin + CM4_SLIT.x + CM4_SLIT.w - 12
  const y = CM4_LEDGE.y - 14
  // The room 4 rules already apply on its corridor (its lamp, its supply and no warp): the game's own
  // room lookup puts the corridor in room 4 from its first column, while the respawn stays at room 3's
  // flag until the room 4 flag is claimed.
  const prior = echoRoomAtColumn(sim.rules.echoRooms ?? [], sim.checkpoints, origin - TILE)
  sim.echoRoom = echoRoomAtColumn(sim.rules.echoRooms ?? [], sim.checkpoints, x)
  sim.echoesLeft = roomStartSupply(sim.rules.echoRooms, sim.echoRoom)
  sim.lampGhosts = roomLamps(sim.rules.echoRooms, sim.echoRoom).map(() => 'home')
  sim.lampClears = sim.lampGhosts.map(() => true)
  sim.lampEchoes = sim.lampGhosts.map(() => null)
  sim.lampGhost = 'home'
  sim.lampClear = true
  const cp = sim.checkpoints[prior - 1]
  sim.nextCheckpointIndex = Math.min(prior, sim.checkpoints.length - 1)
  sim.nextCheckpoint = sim.checkpoints[sim.nextCheckpointIndex] ?? null
  sim.checkpoint = cp ?? null
  sim.respawn = cp !== undefined ? { x: cp.x, y: cp.y } : { x, y }
  const p = sim.player
  p.x = x
  p.y = y
  p.vx = 0
  p.vy = 0
  p.grounded = true
  if (grown) {
    p.h = SUPER_H
    p.y = CM4_LEDGE.y - SUPER_H
    sim.power = 'super'
  }
  return sim
}

/** The single-room plan of a room, placed in the joined map at the room's origin. */
export function joinedRoomPlan(
  room: 1 | 2 | 3 | 4,
  layout: ClockmakerJoinedLayout,
  o: { watch?: boolean; joinedHop?: boolean } = {},
): (sim: SimState, f: number) => SimInput | null {
  const originX = layout.rooms.find((r) => r.room === room)!.col * TILE
  if (room === 1) return room1Plan({ originX, actAt: o.watch === true ? 180 : 240, actCycle: o.watch === true ? 1 : 0 })
  if (room === 2) return room2Plan({ originX, actAt: 240, actCycle: o.watch === true ? 1 : 0, joinedHop: o.joinedHop === true })
  if (room === 3) return room3Plan({ originX, placeAt: 242, actCycle: o.watch === true ? 1 : 0 })
  // Room 4's clock starts at cycle frame 0; the plan acts at 216 of the first (or watched) cycle.
  return room4Plan({ originX, actAt: 216, actCycle: o.watch === true ? 1 : 0 })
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
    // The stair way into room 4 is climbed step by step (stairAhead), not jumped as a one-tile step.
    if (joinedStairSteps(layout, i).length > 0) continue
    const step = joinedWayStepCols(layout, i)
    const leftX = step.first * TILE
    if (p.x + 12 >= leftX - 10 && p.x < leftX + 4) return leftX
  }
  return -1
}

/**
 * The next landing of the stair way into room 4 the walker is at the face of, or null: each of the
 * stair's steps and then room 4's corridor floor (its own wall block's row at the ledge's height).
 */
function stairAhead(sim: SimState, layout: ClockmakerJoinedLayout): { readonly faceX: number; readonly topY: number } | null {
  const p = sim.player
  if (!p.grounded) return null
  const feet = p.y + p.h
  const r4Index = layout.rooms.findIndex((r) => r.room === 4)
  if (r4Index < 0) return null
  const r4 = layout.rooms[r4Index]!
  const landings = [
    ...joinedStairSteps(layout, r4Index - 1).map((st) => ({ faceX: st.col * TILE, topY: st.row * TILE })),
    { faceX: r4.col * TILE, topY: CM4_LEDGE.y },
  ]
  for (const l of landings) {
    if (p.x >= r4.col * TILE) break
    if (l.topY >= feet - 0.01) continue
    if (p.x + 12 >= l.faceX - 2 && p.x + 12 <= l.faceX + 4) return l
  }
  return null
}

/** The corridor gap: the walker at the corridor's right edge (the duct mouth, the wall face) jumps onto the ledge. */
function corridorGapAhead(sim: SimState, layout: ClockmakerJoinedLayout): boolean {
  const p = sim.player
  if (!p.grounded) return false
  if (Math.abs(p.y + p.h - CM4_LEDGE.y) > 0.01) return false
  const r4 = layout.rooms.find((r) => r.room === 4)
  if (r4 === undefined) return false
  const ledgeX = r4.col * TILE + CM4_LEDGE.x
  const corridorEnd = r4.col * TILE + CM4_SLIT.x + CM4_SLIT.w // the corridor floor's right end: the wall face
  if (p.x < r4.col * TILE || p.x >= ledgeX) return false
  return p.x + 12 >= corridorEnd - 4
}

/**
 * Play the whole plain room from the entrance to the goal: walk in, play each room with its own
 * scripted plan (acting at once, or after watching one whole cycle with `watch`), walk each way
 * (jumping its step), ride room 2's ghost over the pit after its win, and walk to the goal.
 */
export function playJoinedRun(
  sim: SimState,
  o: { watch?: boolean; cap?: number; layout?: ClockmakerJoinedLayout; onInput?: (input: SimInput) => void } = {},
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
    o.onInput?.(input)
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
  if (stairAhead(sim, layout) !== null) {
    jump.f = f
    jump.hold = 12
    return key(1, true, true)
  }
  if (corridorGapAhead(sim, layout)) {
    // The gap from the corridor's right edge to the ledge: a held jump clears it at a run.
    jump.f = f
    jump.hold = 30
    return key(1, true, true)
  }
  // Room 4 starts at its flag on the ledge: come to the flag slowly, so the room's own plan (written
  // for a standing start at the flag) takes over with the fox at rest, not sliding off the ledge.
  const r4 = layout.rooms.find((r) => r.room === 4)
  if (r4 !== undefined && p.grounded && Math.abs(p.y + p.h - CM4_LEDGE.y) < 0.01) {
    const ledgeX = r4.col * TILE + CM4_LEDGE.x
    const flagX = r4.col * TILE + clockmakerRoomSpec(4).spawn.col * TILE
    if (p.x >= ledgeX && p.x < flagX - 0.5) return p.vx > 0.5 ? key(0) : key(1)
  }
  return key(1)
}
