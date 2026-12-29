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
  CM4_LEDGE,
  CM4_WIND_ZONE,
  CM_CYCLE_F,
  CM_FLOOR_Y,
  CM_KEY_FROM,
  CM_KEY_TO,
  CM_ROOM1,
  CM_ROOM3,
  CM_ROOM4,
  CM1_MARK_HIGH,
  CM1_MARK_LOW,
  clockmakerKeyOpen,
  cm4EchoMouth,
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
    // Room 4's wind blows left inside the duct only (cols 1..8, rows 7..8), at 2.25 px/f.
    windZones: room === 4 ? [CM4_WIND_ZONE] : undefined,
    // Room 4's duct mouth pulls a ghost left near the slit into it; every other room keeps the plain placement.
    echoMouths: room === 4 ? [cm4EchoMouth()] : undefined,
    superSpawn: room === 3,
    boss: createClockmakerField(room),
  }
}

export function clockmakerMap(room: ClockmakerRoomId) {
  return parseLevel(CLOCKMAKER_ROOMS[room].rows)
}

/** Start the room at its flag: the room's first step is cycle frame 0 (beat 1's tick). */
export function startClockmakerRoom(room: ClockmakerRoomId, grown = false, phase = 0): SimState {
  const sim = createSim(clockmakerMap(room), NO_ASSISTS, clockmakerRules(room))
  if (phase !== 0) (sim.boss as ClockmakerField).startAtPhase(phase)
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
export function room1Plan(o: { actAt?: number; actCycle?: number; placeHold?: number; originX?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const actAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  // `originX` places the room in a joined map: the room's own x targets move by its origin.
  const originX = o.originX ?? 0
  const markX = 344 - 6 + originX // Pip's left edge so the ghost (32 px wide, 10 px left of him) sits on the mark
  const lampX = CM_ROOM1.lamp.col * TILE + 8 + originX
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
      if (!placed && sim.lampGhost === 'carried' && cycle >= actCycle && v.cycleF >= actAt && (v.outline !== null || actAt < 180)) {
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

// --- Room 4, the bellows duct: the scripted players -------------------------------------------------

/** The jump frame of the normal jump at the wall where the ghost is left (13 frames in a row work: 19..31). */
export const ROOM4_PLACE_FRAME = 23
/** The dodge lead: jump this many frames before a blow's hit window opens (11 f to spare at the worst). */
export const ROOM4_DODGE_LEAD = 14
/** Cycle frame the scripted player acts: 0.6 s (36 f) after the show starts at cycle frame 180. */
export const ROOM4_ACT_F = 216
/** Where he stands under the key: the key's left edge + 6 (his 12 px box stays clear of the boss's body). */
export const ROOM4_KEY_STAND_X = CM_ROOM4.key.x + 6

/** Cycle frames of the three floor blows' hit windows: [42,60), [102,120), [162,180). */
export const ROOM4_BLOW_HITS = [42, 102, 162] as const

/** True while the clock is inside a blow's hit window. */
export function room4InBlowWindow(cycleF: number): boolean {
  const f = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
  return ROOM4_BLOW_HITS.some((hit) => f >= hit && f < hit + 18)
}

/** Frames from the next blow's hit start to now (0 inside a hit window); 480 when none is near. */
export function room4FramesToBlow(cycleF: number): number {
  const f = ((cycleF % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
  if (room4InBlowWindow(f)) return 0
  for (const hit of ROOM4_BLOW_HITS) {
    const d = (((hit - f) % CM_CYCLE_F) + CM_CYCLE_F) % CM_CYCLE_F
    if (d < 60) return d
  }
  return 480
}

export interface Room4RunState {
  jumpAt: number
  holdUntil: number
  jumpDir: -1 | 0 | 1
  kind: 'none' | 'full' | 'key' | 'dodge'
}

/** Steering toward a target x: right while the braking distance still stops short of it, else brake. */
function room4ApproachDir(p: SimState['player'], target: number): -1 | 0 | 1 {
  const brake = (p.vx * p.vx) / (2 * 0.09375)
  if (p.x + (p.vx > 0 ? brake : 0) < target - 1) return 1
  if (p.x - (p.vx < 0 ? brake : 0) > target + 1) return -1
  return Math.abs(p.vx) > 0.25 ? (p.vx > 0 ? -1 : 1) : 0
}

/** One frame of the way back: run right to the key spot, dodge floor blows, jump onto the key. */
export function room4WayBackInput(sim: SimState, f: number, st: Room4RunState, originX = 0): SimInput {
  const p = sim.player
  const v = clockmakerField(sim).view
  const feet = p.y + p.h
  // Grounded on the floor or the ledge only: standing on the ghost (his own feet high) is not a dodge place.
  const grounded = p.grounded && (Math.abs(feet - CM_FLOOR_Y) < 0.01 || Math.abs(feet - CM4_LEDGE.y) < 0.01)
  const d = room4FramesToBlow(v.cycleF)
  const keyX = ROOM4_KEY_STAND_X + originX
  const atKey = Math.abs(p.x - keyX) < 4
  const keyJump = grounded && v.keyOpen && atKey
  const dodge = grounded && d > 0 && d <= ROOM4_DODGE_LEAD && !keyJump
  const dir = keyJump ? 0 : room4ApproachDir(p, keyX)
  if (keyJump || dodge) {
    st.jumpAt = f
    st.holdUntil = f + 30
    st.kind = keyJump ? 'key' : 'dodge'
    st.jumpDir = dir
    // The key jump is a normal jump: its shorter airtime lands on the key inside the 240-420 window.
    return key(dir, true, true, !keyJump)
  }
  if (f < st.holdUntil) return key(dir, true, false, st.kind === 'dodge')
  return key(dir, false, false, true)
}

/**
 * Room 4's scripted player: from the flag on the ledge, take the lamp, drop off the ledge, run to
 * the wall, watch the beat 4 show and act 0.6 s late (cycle frame `actAt`), jump against the wall
 * and leave the ghost at `ROOM4_PLACE_FRAME` of the normal jump (10 px into the slit), then run the
 * way back under the ledge and stomp the key. `actCycle` = complete cycles to wait first.
 */
export function room4Plan(o: { actAt?: number; actCycle?: number; originX?: number } = {}): (sim: SimState, f: number) => SimInput {
  const actAt = o.actAt ?? ROOM4_ACT_F
  const actCycle = o.actCycle ?? 0
  // `originX` places the room in a joined map: the room's own x targets move by its origin.
  const originX = o.originX ?? 0
  const ledgeX = CM4_LEDGE.x + originX
  const wallX = 9 * TILE + originX
  type Mode = 'toLamp' | 'toWall' | 'wait' | 'jumpPlace' | 'run'
  let mode: Mode = 'toLamp'
  let jumpAt = -1
  let holdUntil = -1
  let jumpDir: -1 | 0 | 1 = 0
  const run: Room4RunState = { jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  let cycles = 0
  let lastCycleF = -1
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    const feet = p.y + p.h
    if (lastCycleF >= 0 && v.cycleF < lastCycleF) cycles += 1
    lastCycleF = v.cycleF
    const onLedge = p.grounded && Math.abs(feet - CM4_LEDGE.y) < 0.01 && p.x + 12 > ledgeX && p.x < ledgeX + CM4_LEDGE.w
    const onFloor = p.grounded && Math.abs(feet - CM_FLOOR_Y) < 0.01
    const inJump = f < holdUntil
    const d = room4FramesToBlow(v.cycleF)
    const startJump = (dir: -1 | 0 | 1, hold: number): SimInput => {
      holdUntil = f + hold
      jumpDir = dir
      return key(dir, true, true)
    }
    // On the ledge: walking left off the edge and falling (36 f to the floor) can carry him over a
    // whole blow window; otherwise he waits on the ledge for the dodge moment and jumps in place.
    const tLeave = Math.max(0, (p.x - (ledgeX - 12)) / 2.25)
    const walkSafe = d > 0 && ((d >= tLeave + 1 && d + 18 <= tLeave + 32) || d >= tLeave + 37)
    const ledgeStep = (): SimInput => {
      if (d > 0 && !walkSafe) {
        if (d <= ROOM4_DODGE_LEAD) return startJump(0, 30)
        return key(0) // wait on the ledge for the dodge moment
      }
      return key(-1)
    }
    // The lamp stands right of the flag: fetch it first (dodging the ledge blows as on the way left).
    const lampX = CM_ROOM4.lamp.col * TILE + 8 + originX
    const lampStep = (): SimInput => {
      if (d > 0 && !walkSafe) {
        // The flag stands at the ledge's left end: the dodge jump goes toward the lamp (right), so the
        // jump never drifts off the ledge's left edge.
        if (d <= ROOM4_DODGE_LEAD) return startJump(1, 30)
        return key(0)
      }
      return key(p.x + 6 < lampX ? 1 : -1)
    }
    if (mode === 'toLamp') {
      if (sim.lampGhost === 'carried') mode = 'toWall'
      else if (inJump) return key(jumpDir, true)
      else if (onLedge) return lampStep()
      else return key(-1)
    }
    if (mode === 'toWall') {
      if (onFloor && p.x <= wallX + 0.01) {
        mode = 'wait'
        holdUntil = -1
      } else if (inJump) return key(jumpDir, true)
      else if (onLedge) return ledgeStep()
      else if (onFloor && d > 0 && d <= ROOM4_DODGE_LEAD) return startJump(-1, 30)
      else return key(-1)
    }
    if (mode === 'wait') {
      if (inJump) return key(jumpDir, true)
      if (d > 0 && d <= ROOM4_DODGE_LEAD) return startJump(0, 30)
      if (v.cycleF === actAt && cycles >= actCycle) {
        mode = 'jumpPlace'
        jumpAt = f
        return startJump(-1, 45)
      }
      return key(0)
    }
    if (mode === 'jumpPlace') {
      if (f - jumpAt === ROOM4_PLACE_FRAME) {
        mode = 'run'
        holdUntil = -1
        return key(-1, true, false, false, true)
      }
      return key(-1, true)
    }
    return room4WayBackInput(sim, f, run, originX)
  }
}

/** A plain standing run: Pip does nothing at all. Returns the room's state after `frames` frames. */
/**
 * Room 2's scripted player. He takes the lamp beside the flag, walks to the near bank's edge (the
 * mark), jumps over the gears that roll at him, and at `actAt` (cycle frame, in cycle `actCycle`)
 * jumps right and leaves the ghost at the mark at the cart's height (a normal jump's top, ~64 px),
 * without the run key held so the ghost glides at 1.25 px/f. He lands on the ghost, rides it, and
 * jumps onto the key as soon as the ghost is under it (108-144 f after it starts).
 */
export function room2Plan(o: { actAt?: number; actCycle?: number; originX?: number; joinedHop?: boolean; fullJump?: boolean } = {}): (sim: SimState, f: number) => SimInput | null {
  const placeAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  const originX = o.originX ?? 0
  const waitX = 72 + originX
  const edgeX = 7 * TILE - 8 + originX // 104: Pip's left edge at the bank's edge
  let mode: 'toWait' | 'wait' | 'toEdge' | 'placing' | 'onGhost' | 'hopping' | 'hopRide' = 'toWait'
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
      mode = 'onGhost'
      jumpF = -1
    }
    lastEchoes = echoes
    if (echoes === 0 && placed) {
      placed = false
      mode = 'wait'
      jumpF = -1
    }
    const groundedFloor = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01
    const gearNear = () => {
      for (const g of v.gears) if (g.alive && g.x + 12 > p.x - 4 && g.x < p.x + 34) return true
      return false
    }
    if (mode !== 'placing' && mode !== 'hopping' && groundedFloor && jumpF < 0 && gearNear()) {
      jumpF = f
      hold = 12
      return key(0, true, true)
    }
    if (jumpF >= 0 && mode !== 'placing' && mode !== 'hopping' && mode !== 'hopRide') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      else return key(0, j < hold, j === 0)
    }
    if (mode === 'toWait') {
      if (sim.lampGhost !== 'carried') return key(1)
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      return Math.abs(p.x - waitX) < 2 && p.vx === 0 ? ((mode = 'wait'), key(0)) : Math.abs(stop - waitX) < 2 ? key(0) : key(stop < waitX ? 1 : -1)
    }
    if (mode === 'toEdge') {
      // Run right to the edge without braking, and jump there: the ghost is left at the mark (x 128).
      // fullJump: the sprint jump, and the ghost is left at the top of that full jump instead.
      if (p.x >= edgeX) {
        mode = 'placing'
        jumpF = f
        hold = 30
        return o.fullJump === true ? key(1, true, true, true) : key(1, true, true)
      }
      return key(1)
    }
    if (mode === 'wait') {
      if (!placed && sim.lampGhost === 'carried' && cycle >= actCycle && v.cycleF >= placeAt - 50) {
        mode = 'toEdge'
        return key(1)
      }
      if (Math.abs(p.x - waitX) < 2) return key(0)
      return key(p.x < waitX ? 1 : -1)
    }
    if (mode === 'placing') {
      const j = f - jumpF
      const h = feetHeight(sim)
      // The mark: the top of a normal jump, 60-68 px above the floor; run key NOT held so the ghost
      // glides at a walk (1.25 px/f). fullJump: the ghost at the top of the sprint jump (j 30).
      const atTop = o.fullJump === true ? j >= 30 : h >= 60 && h <= 68
      if (atTop && v.cycleF >= placeAt - 2 && sim.field.airCharges > 0 && sim.lampGhost === 'carried') {
        mode = 'onGhost'
        return key(1, true, false, false, true)
      }
      if (p.grounded && j > 4) {
        mode = 'wait'
        jumpF = -1
      }
      return key(1, j < hold, false, o.fullJump === true)
    }
    if (mode === 'onGhost') {
      // Ride the ghost; as soon as the ghost is under the key (ghost x >= 270, key 288..333), step off
      // its left edge and fall the 2 px onto the key.
      const e = sim.field.echoes[0]
      if (e === undefined) return key(0)
      // fullJump: the ghost is above the key; the fall drifts him left at the walk (1.25 px/f), so hop later.
      const fallF = Math.sqrt(Math.max(0, (2 * (CM_FLOOR_Y - 64 - e.y)) / 0.375))
      const hopX = o.fullJump === true ? 270 + 1.25 * fallF + 0.1 * fallF * fallF + 6 : 270
      if (p.grounded && p.onPlatform && v.keyOpen && e.x >= hopX + originX) {
        if (o.joinedHop === true) {
          // In the joined room the fight goes on after the stomp: jump straight up off the ghost (the
          // momentum Echo gives the jump its 1.25 px/f), fall onto the key and land back on the ghost.
          mode = 'hopRide'
          jumpF = f
          hold = 3
          // Hold right on the jump frame: the Echo grips at 1.5, so a neutral jump would zero the
          // speed the Echo hands the jump; right on this frame keeps it and nothing more is pressed.
          return key(1, true, true)
        }
        mode = 'hopping'
        jumpF = f
      }
      return key(0)
    }
    if (mode === 'hopRide') {
      // The jump holds 3 f and nothing else is pressed: the jump keeps the ghost's 1.25 px/f, so Pip
      // falls onto the key and bounces back onto the ghost beside him.
      const j = f - jumpF
      if (j === 0) return key(1, true, true)
      return key(0, j < 3, false)
    }
    if (mode === 'hopping') {
      // Walk off the ghost's left edge onto the key; no jump needed: the key is at the ghost's height.
      if (p.grounded && p.onPlatform) {
        if (!v.keyOpen) mode = 'wait'
        return key(-1)
      }
      if (p.grounded && !p.onPlatform) {
        // Landed on the key (or back on a bank): if not won, go back to the wait spot.
        if (!v.roomWon) mode = 'wait'
        return key(0)
      }
      return key(-1)
    }
    return key(0)
  }
}

/**
 * Room 3's scripted player. He steps left off the strip to the lamp (col 12) and waits clear of the
 * bob at x 180; at `placeAt` (cycle frame in `actCycle`, e.g. 242 on time or 322 0.6 s late) he walks
 * onto the strip, jumps and leaves the ghost at the mark (height ~24 px) just as the bob's low pass
 * takes it. The bob carries the ghost to the left set-down place above the boss's head (the well);
 * when it is set down he holds the Echo key to warp to it, falls 48 px onto the key and stomps it.
 */
export function room3Plan(o: { placeAt?: number; actCycle?: number; warpDelay?: number; originX?: number; waitX?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const placeAt = o.placeAt ?? 242
  const actCycle = o.actCycle ?? 0
  const warpDelay = o.warpDelay ?? 0
  const originX = o.originX ?? 0
  // The waiting spot: x 161 (left of the strip, just right of the lamp's box 144..160) or the well
  // (x 296, right of the strip). Both never touch the lamp's box on the way to the mark.
  const well = (o.waitX ?? 161) === 296
  const waitX = (o.waitX ?? 161) + originX
  const markX = (well ? 208 : 206) + originX // Pip's left edge at the mark: the ghost (x - 10) sits left of the pivot, on the low centre
  // On time: walk from the wait spot early enough to jump the 162 sweep and reach the mark by 234. Late:
  // wait until after the 242 pass's throw window (233-251), then walk to the mark for the 322 pass.
  // The walk from the well (296) to the mark (208) is 88 px, ~18 f longer than from x 161 to 206.
  const walkAt = well ? (placeAt <= 242 ? placeAt - 118 : Math.max(placeAt - 100, 252)) : placeAt <= 242 ? placeAt - 100 : Math.max(placeAt - 100, 252)
  let mode: 'toWait' | 'wait' | 'toMark' | 'atMark' | 'placing' | 'warps' | 'warping' = 'toWait'
  let jumpF = -1
  let hold = 0
  let cycle = 0
  let lastCycleF = 0
  let placed = false
  let lastEchoes = 0
  let holdF = 0
  let setF = -1
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    const settle = (target: number, sprint = false): SimInput => {
      if (Math.abs(p.x - target) < 2 && Math.abs(p.vx) < 0.1) return key(0)
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(stop - target) < 2) return key(0)
      return key(stop < target ? 1 : -1, false, false, sprint)
    }
    if (v.cycleF < lastCycleF) cycle += 1
    lastCycleF = v.cycleF
    const echoes = sim.field.echoes.length
    if (echoes > lastEchoes) {
      placed = true
      if (mode === 'placing') mode = 'wait'
      jumpF = -1
    }
    lastEchoes = echoes
    // The floor sweep at 162 and the late sweep at 322: a grounded Pip anywhere on the floor is hit,
    // so jump over them (keeping right while walking to the mark).
    const sweepComing = (v.cycleF >= 156 && v.cycleF <= 161) || (v.cycleF >= 316 && v.cycleF <= 321)
    const toMarkDir = p.x < markX ? 1 : -1
    if (mode !== 'placing' && mode !== 'warps' && mode !== 'warping' && sweepComing && p.grounded && jumpF < 0) {
      jumpF = f
      hold = 14
      return key(mode === 'toMark' ? toMarkDir : 0, true, true)
    }
    if (jumpF >= 0 && mode !== 'placing' && mode !== 'warps' && mode !== 'warping') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      else return key(mode === 'toMark' ? toMarkDir : 0, j < hold, j === 0)
    }
    if (mode === 'toWait') {
      // Fetch the lamp (right of the flag) and wait in the well at x 296 (right of the lamp, clear of the bob).
      const target = sim.lampGhost !== 'carried' ? CM_ROOM3.lamp.col * TILE + 4 + originX : waitX
      if (sim.lampGhost === 'carried' && Math.abs(p.x - waitX) < 2 && Math.abs(p.vx) < 0.1) {
        mode = 'wait'
        return key(0)
      }
      return settle(target, true)
    }
    if (mode === 'wait') {
      // The ghost set down in the well (right drop, x 350): warp to it.
      const e0 = sim.field.echoes[0]
      if (placed && e0 !== undefined && e0.pendulumSide === undefined && e0.x > 300 + originX) {
        mode = 'warps'
        if (setF < 0) setF = f
        return key(0)
      }
      // Once the ghost is left, step back off the strip (the 322 sweep would hit a grounded Pip there).
      if (placed && Math.abs(p.x - waitX) > 2) return settle(waitX)
      // Walk to the mark in time for the placement jump (placeAt - 8); the settle takes ~50 f.
      if (!placed && sim.lampGhost === 'carried' && cycle >= actCycle && v.cycleF >= walkAt) {
        mode = 'toMark'
        return key(1)
      }
      if (!placed && Math.abs(p.x - waitX) > 2) return settle(waitX)
      return key(0)
    }
    if (mode === 'toMark') {
      if (Math.abs(p.x - markX) < 3 && Math.abs(p.vx) < 0.1) {
        mode = 'atMark'
        return key(0)
      }
      return settle(markX)
    }
    if (mode === 'atMark') {
      // The bob throws a Pip it touches: if he was thrown off the mark, walk back to it.
      if (Math.abs(p.x - markX) > 8 && p.grounded) {
        mode = 'toMark'
        return key(p.x < markX ? 1 : -1)
      }
      if (Math.abs(p.x - markX) <= 8 && v.cycleF >= placeAt - 8 && v.cycleF < placeAt + 20) {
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
      // The ghost left at the low centre, 18-36 px up (the bob's low box is 152..184); static Echo.
      if (h >= 18 && h <= 36 && sim.field.airCharges > 0 && sim.lampGhost === 'carried') {
        mode = 'wait'
        return key(0, true, false, false, true)
      }
      if (p.grounded && j > 4) {
        mode = 'atMark'
        jumpF = -1
      }
      return key(0, j < hold)
    }
    if (mode === 'warps') {
      const e = sim.field.echoes[0]
      if (e === undefined) return key(0)
      if (setF >= 0 && f - setF < warpDelay) return key(0)
      if (e.pendulumSide === undefined) {
        mode = 'warping'
        holdF = 1
        return key(0, false, false, false, false, 1)
      }
      return key(0)
    }
    if (mode === 'warping') {
      holdF += 1
      if (holdF > 20) return key(0)
      return key(0, false, false, false, false, holdF)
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
 * Room 4's ghostless probe: from the spawn (or a given column on the floor), Pip holds a style for
 * `frames` frames with no ghost; the result reports how far right he got, whether he stomped the key
 * and whether he died. The shutter is a real solid until the lever is held.
 */
export function room4WindProbe(
  grown: boolean,
  style: 'stand' | 'walk' | 'sprint' | 'sprint-jump',
  startCol: number | null,
  frames = 480,
  startVx = 0,
): { readonly maxX: number; readonly won: boolean; readonly deaths: number; readonly endX: number } {
  const sim = startClockmakerRoom(4, grown)
  if (startCol !== null) {
    const p = sim.player
    p.x = startCol * TILE
    p.y = CM_FLOOR_Y - p.h
    p.vx = startVx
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

/**
 * Room 4's entrance-ghost player: take the lamp on the ledge, leave the ghost at the flag, at the
 * lamp or jumping off the ledge's left edge, at `jumpFrame` of the jump (-1 = standing), then only
 * try to win from there (the way back; never going to the slit). With `dodges` he jumps the blows.
 */
export function room4EntrancePlan(o: { placeAt: 'flag' | 'lamp' | 'ledge-edge'; jumpFrame: number; dodges: boolean }): (sim: SimState, f: number) => SimInput {
  const spotX = o.placeAt === 'flag' ? CM_ROOM4.spawn.col * TILE : o.placeAt === 'lamp' ? CM_ROOM4.lamp.col * TILE + 4 : CM4_LEDGE.x + 1
  let phase: 'toLamp' | 'toPlace' | 'jump' | 'run' = 'toLamp'
  let jumpF = -1
  let dodgeF = -1
  let placed = false
  const run: Room4RunState = { jumpAt: -1, holdUntil: -1, jumpDir: 0, kind: 'none' }
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    const grounded = p.grounded
    if (o.dodges && !placed && grounded && dodgeF < 0 && phase !== 'jump') {
      const d = room4FramesToBlow(v.cycleF)
      if (d > 0 && d <= ROOM4_DODGE_LEAD) {
        dodgeF = f
        return key(0, true, true)
      }
    }
    if (dodgeF >= 0) {
      const j = f - dodgeF
      if (grounded && j > 2) dodgeF = -1
      else return key(0, j < 30, j === 0)
    }
    if (phase === 'toLamp') {
      if (sim.lampGhost === 'carried') phase = 'toPlace'
      else return key(p.x + 6 < CM_ROOM4.lamp.col * TILE + 8 ? 1 : -1)
    }
    if (phase === 'toPlace') {
      if (Math.abs(p.x - spotX) > 1.5 || !grounded) return key(p.x < spotX ? 1 : -1)
      if (o.jumpFrame < 0) {
        placed = true
        phase = 'run'
        return key(0, false, false, false, true)
      }
      phase = 'jump'
      jumpF = f
      return key(o.placeAt === 'ledge-edge' ? -1 : 0, true, true)
    }
    if (phase === 'jump') {
      const j = f - jumpF
      // Steer off the ledge only while the jump is held; once he lands he stays where he is (a
      // late jumpFrame leaves the ghost at the landing spot, not walking on into the slit's mouth).
      const dir: -1 | 0 | 1 = o.placeAt === 'ledge-edge' && j < 30 ? -1 : 0
      const echo = j === o.jumpFrame
      if (echo) {
        placed = true
        phase = 'run'
      }
      return key(dir, j < 30, j === 0, false, echo)
    }
    return room4WayBackInput(sim, f, run)
  }
}
