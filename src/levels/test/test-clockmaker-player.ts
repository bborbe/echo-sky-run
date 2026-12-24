// The Clockmaker model's player: the rooms' rules, the room start, and the scripted players driven
// through the real `stepSim` with key presses only. The scripts read only what the picture shows: the
// boss's view (`ClockmakerView`) and Pip's own body.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { METER_MAX, SUPER_H, TILE } from '../../physics/constants.ts'
import { createClockmakerField, type ClockmakerField } from '../../boss/clockmaker-field.ts'
import {
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_ROOM1,
  CM_ROOM4,
  CM1_MARK_HIGH,
  CM1_MARK_LOW,
  clockmakerKeyOpen,
  type ClockmakerRoomId,
} from '../../boss/clockmaker.ts'
import { CLOCKMAKER_ROOMS } from './test-clockmaker.level.ts'

export const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false, echoHeldF = 0): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
  echoHeldF,
})

export const IDLE: SimInput = key(0)

/** The room's sim rules: its Echo rule (one lamp, one ghost; momentum in room 2, warp in room 3), its
 * wind (room 4), and the Clockmaker's own field for the room. */
export function clockmakerRules(room: ClockmakerRoomId): Parameters<typeof createSim>[2] {
  const { spec } = CLOCKMAKER_ROOMS[room]
  return {
    echoRooms: [
      {
        echoes: 1,
        picture: room === 2 ? 'moves' : room === 3 ? 'warps' : 'stands',
        sign: spec.sign,
        won: [{ col: 0, row: 0, cols: spec.cols, rows: spec.rows }],
        lamp: spec.lamp,
        ...(room === 2 ? { momentumEcho: true, echoByRunKey: true, echoRunSpeed: 3.0 } : {}),
        ...(room === 3 ? { warp: true } : {}),
      },
    ],
    windZones: room === 4 ? [{ col: 1, row: 0, cols: 28, rows: 12, dir: -1 as const }] : undefined,
    boss: createClockmakerField(room),
  }
}

export function clockmakerMap(room: ClockmakerRoomId) {
  return parseLevel(CLOCKMAKER_ROOMS[room].rows)
}

/** Start the room at its flag: the room's first step is cycle frame 0 (beat 1's tick). */
export function startClockmakerRoom(room: ClockmakerRoomId, grown = false): SimState {
  const sim = createSim(clockmakerMap(room), NO_ASSISTS, clockmakerRules(room))
  if (grown) {
    const p = createPlayer(sim.player.x, sim.player.y + sim.player.h - SUPER_H, SUPER_H)
    p.grounded = true
    sim.player = p
    sim.power = 'super'
  }
  sim.player.meter = METER_MAX
  return sim
}

export function clockmakerField(sim: SimState): ClockmakerField {
  return sim.boss as ClockmakerField
}

export interface RoomRun {
  readonly won: boolean
  readonly deaths: number
  readonly frames: number
  readonly wonF: number
  readonly wonAt: number
}

/** Play a plan (a move per frame, or null to hand over) until the room is won, Pip dies, or the cap. */
export function playClockmaker(
  sim: SimState,
  plan: (sim: SimState, f: number) => SimInput | null,
  o: { cap?: number; stopOnDeath?: boolean; watch?: (s: SimState, f: number) => void } = {},
): { frames: number; deaths: number; won: boolean; wonAt: number } {
  const cap = o.cap ?? 2400
  let f = 0
  for (; f < cap; f++) {
    if (sim.goalReached) break
    if (o.stopOnDeath === true && sim.deaths > 0) break
    const input = plan(sim, f) ?? IDLE
    stepSim(sim, input)
    o.watch?.(sim, f)
  }
  return { frames: f, deaths: sim.deaths, won: sim.goalReached || clockmakerField(sim).state.roomWon, wonAt: clockmakerField(sim).state.wonF }
}

/** Feet height above the floor, px (the room's floor is flat at CM_FLOOR_Y). */
export function feetHeight(sim: SimState): number {
  return CM_FLOOR_Y - (sim.player.y + sim.player.h)
}

/** True when a wave front is near Pip's x (either side) and coming at him. */
export function waveNear(sim: SimState, dist = 26): boolean {
  const p = sim.player
  for (const w of clockmakerField(sim).view.waves) {
    if (Math.abs(w.x - (p.x + 6)) <= dist) return true
  }
  return false
}

/**
 * Room 1's scripted player. `actAt` is the cycle frame in which he starts the placement jump (the
 * player's own choice: 180 + reaction, or an early ghost in beat 3). He runs to the mark (col 21,
 * x 344), jumps over every hammer wave that reaches him, jumps and leaves the ghost at the stool's
 * height (56-72 px) on the mark, lands on it, waits for the key to stand out (cycle frame 240) and
 * jumps from the ghost onto it. If the ghost fades before the key is stomped, he fetches the lamp and
 * tries again.
 */
export function room1Plan(o: { actAt?: number; actCycle?: number; placeHold?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const actAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  const markX = 344 - 6 // Pip's left edge so the ghost (32 px wide, 10 px left of him) sits on the mark
  const lampX = CM_ROOM1.lamp.col * TILE + 8
  let mode: 'toMark' | 'atMark' | 'placing' | 'onGhost' | 'toLamp' = 'toMark'
  let jumpF = -1
  let hold = 0
  let placed = false
  let lastEchoes = 0
  let retries = 0
  let cycle = 0
  let lastCycleF = 0
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    if (v.cycleF < lastCycleF) cycle += 1
    lastCycleF = v.cycleF
    const echoes = sim.field.echoes.length
    if (echoes > lastEchoes) {
      placed = true
      mode = 'onGhost'
      jumpF = -1
    }
    lastEchoes = echoes
    if (echoes === 0 && placed) {
      placed = false
      retries += 1
      mode = retries > 4 ? 'atMark' : 'toLamp'
      jumpF = -1
    }
    const groundedFloor = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01
    // A wave at Pip's feet while he stands on the floor: jump it (never during the placement jump).
    if (mode !== 'placing' && mode !== 'onGhost' && groundedFloor && jumpF < 0 && waveNear(sim, 24)) {
      jumpF = f
      hold = 12
    }
    if (jumpF >= 0 && mode !== 'placing' && mode !== 'onGhost') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      else return key(0, j < hold, j === 0)
    }
    if (mode === 'toMark' || mode === 'toLamp') {
      const target = mode === 'toMark' ? markX : lampX
      if (Math.abs(p.x - target) < 2) {
        mode = mode === 'toMark' ? 'atMark' : 'toMark'
        return key(0)
      }
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      return Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
    }
    if (mode === 'atMark') {
      if (!placed && sim.lampGhost === 'carried' && v.outline !== null && cycle >= actCycle && v.cycleF >= actAt) {
        mode = 'placing'
        jumpF = f
        hold = 30
        return key(0, true, true)
      }
      return key(0)
    }
    if (mode === 'placing') {
      const j = f - jumpF
      const h = feetHeight(sim)
      if (h >= CM1_MARK_LOW && h <= CM1_MARK_HIGH && sim.field.airCharges > 0 && sim.lampGhost === 'carried') {
        mode = 'onGhost'
        return key(0, true, false, false, true)
      }
      if (p.grounded && j > 4) {
        mode = 'atMark'
        jumpF = -1
      }
      return key(0, j < hold)
    }
    if (mode === 'onGhost') {
      // Standing on the ghost, wait for the key; then jump straight up onto it.
      if (jumpF >= 0) {
        const j = f - jumpF
        if (p.grounded && j > 2) jumpF = -1
        else return key(0, j < hold, j === 0)
      }
      if (p.grounded && p.onPlatform && v.keyOpen) {
        jumpF = f
        hold = 22
        return key(0, true, true)
      }
      return key(0)
    }
    return key(0)
  }
}

/**
 * Room 4's scripted player. He holds right and sprints so the steady wind does not carry him off the
 * near edge, takes the lamp at col 14, and at `actAt` (cycle frame, in cycle `actCycle`) jumps and
 * leaves the ghost in the wind (height ~40 px). The ghost is blown left to the lever; the wind stops.
 * Pip runs right to under the key, jumps over any tin bird in the way, waits for the key to stand out
 * and jumps straight up onto it.
 */
export function room4Plan(o: { actAt?: number; actCycle?: number; stopAtX?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const actAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  const stopAtX = o.stopAtX ?? Infinity
  const keyX = 428 - 6
  let mode: 'wait' | 'placing' | 'toKey' | 'atKey' = 'wait'
  let jumpF = -1
  let hold = 0
  let cycle = 0
  let lastCycleF = 0
  let placed = false
  let lastEchoes = 0
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    if (v.cycleF < lastCycleF) cycle += 1
    lastCycleF = v.cycleF
    const echoes = sim.field.echoes.length
    if (echoes > lastEchoes) {
      placed = true
      mode = 'toKey'
      jumpF = -1
    }
    lastEchoes = echoes
    const groundedFloor = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01
    // A tin bird in the way: jump it.
    const birdNear = () => {
      const bx = p.x + 6
      // Only a bird still to his right and close: one already behind him is flying away.
      for (const b of v.birds) if (b.x + 16 > bx + 2 && b.x < bx + 34) return true
      return false
    }
    if (mode !== 'placing' && groundedFloor && jumpF < 0 && birdNear()) {
      jumpF = f
      hold = 12
    }
    if (jumpF >= 0 && mode !== 'placing') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      else return key(1, j < hold, j === 0, true)
    }
    if (mode === 'wait') {
      // Hold right and sprint so the steady wind does not carry him off; take the lamp on the way.
      const birdComing = v.birds.some((b) => b.x + 16 > p.x - 10 && b.x < p.x + 200)
      if (!placed && sim.lampGhost === 'carried' && cycle >= actCycle && v.cycleF >= actAt && !birdComing) {
        mode = 'placing'
        jumpF = f
        hold = 30
        return key(0, true, true)
      }
      // Take the lamp beside the flag (to his left), then hold right and sprint against the wind:
      // he drifts left only 0.05 px/f.
      if (sim.lampGhost !== 'carried' && !placed) return key(-1, false, false, true)
      return key(1, false, false, true)
    }
    if (mode === 'placing') {
      const j = f - jumpF
      const h = feetHeight(sim)
      if (h >= 24 && h <= 60 && sim.field.airCharges > 0 && sim.lampGhost === 'carried') {
        mode = 'wait'
        jumpF = -1
        return key(1, true, false, true, true)
      }
      if (p.grounded && j > 4) {
        mode = 'wait'
        jumpF = -1
      }
      return key(1, j < hold, false, true)
    }
    if (mode === 'toKey') {
      if (!v.leverHeld && !v.frozen) {
        // The wind is on again: hold right to stay on the floor.
        return key(1, false, false, true)
      }
      // Jump over the lamp beside the flag: touching it while the ghost is out recalls the ghost.
      const lampX = CM_ROOM4.lamp.col * TILE
      if (groundedFloor && jumpF < 0 && p.x > lampX - 40 && p.x < lampX - 2) {
        jumpF = f
        hold = 16
        return key(1, true, true, true)
      }
      if (p.x >= stopAtX) return key(0)
      if (p.x < keyX - 2) {
        const target = Math.min(keyX, stopAtX)
        const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
        return Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1, false, false, true)
      }
      mode = 'atKey'
      return key(0)
    }
    if (mode === 'atKey') {
      // Stand under the key; wait for it to stand out, then jump straight up onto it.
      if (p.x < keyX - 3) return key(1, false, false, false)
      if (p.x > keyX + 3) return key(-1, false, false, false)
      if (p.grounded && v.keyOpen && jumpF < 0) {
        jumpF = f
        hold = 22
        return key(0, true, true)
      }
      return key(0)
    }
    return key(0)
  }
}

/** A plain standing run: Pip does nothing at all. Returns the room's state after `frames` frames. */
export function standingRun(room: ClockmakerRoomId, grown: boolean, frames = 3 * 480): SimState {
  const sim = startClockmakerRoom(room, grown)
  for (let f = 0; f < frames && !sim.goalReached; f++) stepSim(sim, IDLE)
  return sim
}

/** The key-out cycle frames of one cycle (240 to 419). */
export const KEY_OUT = { from: CM_KEY_FROM, to: CM_KEY_TO } as const

export { CM_FLOOR_Y, CM_ROOM1, CM_ROOM4, clockmakerKeyOpen }

/**
 * Room 4's steady-wind probe: from the spawn (or a given column on the floor), Pip holds a style for
 * `frames` frames with no ghost, and the result reports how far right he got, whether he stomped the
 * key, and whether he died. The wind is the room's real wind (the sim's own force pass).
 */
export function room4WindProbe(
  grown: boolean,
  style: 'stand' | 'walk' | 'sprint' | 'sprint-jump',
  startCol: number | null,
  frames = 480,
): { readonly maxX: number; readonly won: boolean; readonly deaths: number; readonly endX: number } {
  const sim = startClockmakerRoom(4, grown)
  if (startCol !== null) {
    const p = sim.player
    p.x = startCol * TILE
    p.y = CM_FLOOR_Y - p.h
    p.vx = 0
    p.vy = 0
    p.grounded = true
  }
  let maxX = sim.player.x
  for (let f = 0; f < frames && !sim.goalReached; f++) {
    let input: SimInput = key(0)
    if (style === 'walk') input = key(1)
    else if (style === 'sprint') input = key(1, false, false, true)
    else if (style === 'sprint-jump') {
      const jumping = !sim.player.grounded
      input = key(1, jumping || f % 24 < 18, f % 24 === 0, true)
    }
    stepSim(sim, input)
    maxX = Math.max(maxX, sim.player.x)
  }
  return { maxX, won: sim.goalReached || clockmakerField(sim).state.roomWon, deaths: sim.deaths, endX: sim.player.x }
}
