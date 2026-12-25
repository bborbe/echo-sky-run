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
    windZones:
      room === 4
        ? [
            // The windbreak roof splits the weak wind: full height left of the platform (cols 1..9)
            // and right of the roof (cols 14..21), only ABOVE the roof over it (cols 10..13, rows 0..8).
            { col: 1, row: 0, cols: 9, rows: 12, dir: -1 as const },
            { col: 10, row: 0, cols: 4, rows: 9, dir: -1 as const },
            { col: 14, row: 0, cols: 8, rows: 12, dir: -1 as const },
            { col: 22, row: 0, cols: 7, rows: 12, dir: -1 as const },
          ]
        : undefined,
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

/**
 * Room 4's scripted player. He holds right and sprints so the steady wind does not carry him off the
 * near edge, takes the lamp at col 14, and at `actAt` (cycle frame, in cycle `actCycle`) jumps and
 * leaves the ghost in the wind (height ~40 px). The ghost is blown left to the lever; the wind stops.
 * Pip runs right to under the key, jumps over any tin bird in the way, waits for the key to stand out
 * and jumps straight up onto it.
 */
export function room4Plan(o: { actAt?: number; actCycle?: number; stopAtX?: number; noJumpAfterPlace?: boolean; placeFrame?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const actAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  const stopAtX = o.stopAtX ?? Infinity
  const noJumpAfterPlace = o.noJumpAfterPlace === true
  const keyX = 428 - 6
  const standX = 13 * TILE // the flag at the standing line (x 208), 48 px from the near edge
  let mode: 'toLamp' | 'toStand' | 'wait' | 'toEdge' | 'placing' | 'toKey' | 'atKey' = 'toLamp'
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
    // Tin birds only hurt while the wind blows; after the ghost is placed the no-jump run ignores them.
    // The dodge windows measured under the roof (jump start, frames from the blow): small flag -9..0,
    // lamp -3..6, edge -9..-1; big flag -2..0, lamp 4..6, edge -2..-1. The tell's last frame (-1)
    // covers the small at all three and the big at the flag and the edge; the big at the lamp jumps
    // when the bird is at his right edge (the blow +4..6).
    const birdNear = () => {
      if (noJumpAfterPlace && placed) return false
      const bx = p.x + 6
      for (const b of v.birds) if (b.x + 16 > bx + 2 && b.x < bx + 34) return true
      return false
    }
    // Tin birds only hurt while the wind blows: with the lever held they hang harmless, and a jump
    // near the key would carry him into the boss's body box.
    if (mode !== 'placing' && groundedFloor && jumpF < 0 && !v.leverHeld && birdNear()) {
      jumpF = f
      hold = 30
      // Under the roof the dodge is a standing jump (the wind at the roof's edge would push a jump
      // right back into the calm, into the bird); beyond it, the run's right jump.
      return p.x < 224 ? key(0, true, true, false) : key(1, true, true, true)
    }
    // The tin birds launch at the mark at frame 42 of beats 1 to 3: jump on the tell's last frames
    // (the blow's 42 f warning) while the wind still blows.
    const blowTell = (v.cycleF >= 35 && v.cycleF <= 41) || (v.cycleF >= 95 && v.cycleF <= 101) || (v.cycleF >= 155 && v.cycleF <= 161)
    if (mode !== 'placing' && mode !== 'atKey' && !v.leverHeld && groundedFloor && jumpF < 0 && blowTell) {
      jumpF = f
      hold = 30
      return p.x < 224 ? key(0, true, true, false) : key(1, true, true, true)
    }
    if (jumpF >= 0 && mode !== 'placing') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      // Under the roof: a standing jump; near the key the jump stops pushing right, so he lands with
      // room to brake before the body box.
      else return p.x < 224 ? key(0, j < hold, j === 0, false) : key(p.x < 370 ? 1 : 0, j < hold, j === 0, true)
    }
    if (mode === 'toLamp') {
      // Fetch the lamp behind the standing line (col 11, x 176..192): under the roof it is calm, so
      // he walks left onto it, then walks right to the standing line.
      if (sim.lampGhost === 'carried') {
        mode = 'toStand'
        return key(1)
      }
      return key(-1)
    }
    if (mode === 'toStand' || mode === 'wait') {
      // The roof is calm: hover at the standing line (x 208) and wait for the placement.
      if (mode === 'toStand') {
        if (Math.abs(p.x - standX) < 3) mode = 'wait'
        else if (p.x < standX) return key(1)
        else return key(-1)
      }
      const placedNow = placed
      // Run right beyond the roof's open edge (x 224) and jump there: the ghost is placed above the
      // roof at the normal jump's top (feet <= 132, the roof top is 136) and the wind over the roof
      // carries it to the lever.
      // The run to the jump spot beyond the roof's open edge: from the standing line he creeps right
      // into the weak wind (sprint 3.0 vs 2.25 = 0.75 px/f) and takes about 56 f to reach x 232.
      if (!placedNow && sim.lampGhost === 'carried' && cycle >= actCycle && v.cycleF >= actAt - 90) {
        mode = 'toEdge'
        return key(1, false, false, true)
      }
      if (p.x < standX - 1) return key(1)
      if (p.x > standX + 1) return key(-1)
      return key(0)
    }
    if (mode === 'toEdge') {
      // Run right to the jump spot beyond the roof's open edge (x 232); the actAt is a target, a
      // few frames late is fine.
      if (p.x < 232) return key(1, false, false, true)
      mode = 'placing'
      jumpF = f
      hold = 30
      // A NORMAL jump (no sprint key): its top is feet 127.81 (small) / 125.81 (big), above the
      // roof's top 136.
      return key(1, true, true, false)
    }
    if (mode === 'placing') {
      const j = f - jumpF
      const h = feetHeight(sim)
      // Place the ghost at the jump's top: feet <= 132 (height >= 60), above the roof's top 136 (or
      // at a fixed frame of the jump, for the frames-of-the-jump measurement).
      if ((o.placeFrame !== undefined ? j === o.placeFrame : h >= 60) && sim.field.airCharges > 0 && sim.lampGhost === 'carried') {
        mode = 'toKey'
        return key(1, j < hold, false, false, true)
      }
      if (p.grounded && j > 4) {
        mode = 'toEdge'
        jumpF = -1
      }
      return key(1, j < hold, false, false)
    }
    if (mode === 'toKey') {
      if (!v.leverHeld) {
        // The wind is still on: hold right and sprint (stays off the near edge and away from the lamp).
        return key(1, false, false, true)
      }
      // The wind is off: run right to under the key. No jump is needed (the lamp is behind).
      if (p.x >= stopAtX) return key(0)
      if (p.x < keyX - 2 || p.vx > 0.25) {
        // Stop 4 px left of the key spot (box x..x+12 stays clear of the boss's body box at x 440).
        const target = Math.min(keyX - 4, stopAtX)
        if (p.vx > 0.25) {
          // Brake left early enough: holding left decelerates at the leftward accel 0.09375 px/f^2
          // (friction only acts with no direction held), so the braking distance is vx^2/0.1875.
          const brake = (p.vx * p.vx) / (2 * 0.09375)
          if (p.x + brake >= target - 1.5) return key(-1, false, false, true)
          return key(1, false, false, true)
        }
        if (p.x < target - 2) return key(1, false, false, true)
        if (p.x > target + 2) return key(-1, false, false, true)
      }
      mode = 'atKey'
      return key(0)
    }
    if (mode === 'atKey') {
      // Brake before anything else: the run arrives at the key with speed, and a slide carries him
      // into the boss's body box (x 440).
      if (p.vx > 0.25) return key(-1, false, false, false)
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
/**
 * Room 2's scripted player. He takes the lamp beside the flag, walks to the near bank's edge (the
 * mark), jumps over the gears that roll at him, and at `actAt` (cycle frame, in cycle `actCycle`)
 * jumps right and leaves the ghost at the mark at the cart's height (a normal jump's top, ~64 px),
 * without the run key held so the ghost glides at 1.25 px/f. He lands on the ghost, rides it, and
 * jumps onto the key as soon as the ghost is under it (108-144 f after it starts).
 */
export function room2Plan(o: { actAt?: number; actCycle?: number; fullJump?: boolean } = {}): (sim: SimState, f: number) => SimInput | null {
  const placeAt = o.actAt ?? CM_KEY_FROM
  const actCycle = o.actCycle ?? 0
  const waitX = 72
  const edgeX = 7 * TILE - 8 // 104: Pip's left edge at the bank's edge
  let mode: 'toWait' | 'wait' | 'toEdge' | 'placing' | 'onGhost' | 'hopping' = 'toWait'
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
    if (jumpF >= 0 && mode !== 'placing' && mode !== 'hopping') {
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
      if (p.grounded && p.onPlatform && v.keyOpen && e.x >= hopX) {
        mode = 'hopping'
        jumpF = f
      }
      return key(0)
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
export function room3Plan(o: { placeAt?: number; actCycle?: number; warpDelay?: number } = {}): (sim: SimState, f: number) => SimInput | null {
  const placeAt = o.placeAt ?? 242
  const actCycle = o.actCycle ?? 0
  const warpDelay = o.warpDelay ?? 0
  const waitX = 161
  const markX = 206 // Pip's left edge at the mark: the ghost (x - 10) sits left of the pivot, on the low centre
  // On time: walk from the wait spot early enough to jump the 162 sweep and reach the mark by 234. Late:
  // wait until after the 242 pass's throw window (233-251), then walk to the mark for the 322 pass.
  const walkAt = placeAt <= 242 ? placeAt - 100 : Math.max(placeAt - 100, 252)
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
    if (mode !== 'placing' && mode !== 'warps' && mode !== 'warping' && sweepComing && p.grounded && jumpF < 0) {
      jumpF = f
      hold = 14
      return key(mode === 'toMark' ? 1 : 0, true, true)
    }
    if (jumpF >= 0 && mode !== 'placing' && mode !== 'warps' && mode !== 'warping') {
      const j = f - jumpF
      if (p.grounded && j > 2) jumpF = -1
      else return key(mode === 'toMark' ? 1 : 0, j < hold, j === 0)
    }
    if (mode === 'toWait') {
      // Fetch the lamp (col 9, x 144..160) and wait at x 161 (clear of the bob and the lamp).
      const target = sim.lampGhost !== 'carried' ? 150 : waitX
      if (sim.lampGhost === 'carried' && Math.abs(p.x - waitX) < 2 && Math.abs(p.vx) < 0.1) {
        mode = 'wait'
        return key(0)
      }
      return settle(target, true)
    }
    if (mode === 'wait') {
      // The ghost set down in the well (right drop, x 350): warp to it.
      const e0 = sim.field.echoes[0]
      if (placed && e0 !== undefined && e0.pendulumSide === undefined && e0.x > 300) {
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
 * Room 4's steady-wind probe: from the spawn (or a given column on the floor), Pip holds a style for
 * `frames` frames with no ghost, and the result reports how far right he got, whether he stomped the
 * key, and whether he died. The wind is the room's real wind (the sim's own force pass).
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
 * Room 4's entrance-ghost question: Pip takes the ghost at the lamp, leaves it at once at the flag,
 * the lamp or the roof's open edge (x 216, under the roof), standing or with one simple jump (the
 * Echo pressed at `jumpFrame` of the jump, -1 for a standing press), then only holds right plus
 * sprint, stops at the key and jumps once when the key is out. With `dodges` he also jumps on the
 * blow tells and at the tin birds while the wind still blows.
 */
export function room4EntrancePlan(o: { placeAt: 'flag' | 'lamp' | 'roof-edge'; jumpFrame: number; dodges: boolean }): (sim: SimState, f: number) => SimInput {
  const placeX = o.placeAt === 'flag' ? 208 : o.placeAt === 'lamp' ? 184 : 216
  let phase: 'toLamp' | 'toPlace' | 'jump' | 'run' = 'toLamp'
  let jumpF = -1
  let dodgeF = -1
  let keyJumpF = -1
  let placed = false
  return (sim, f) => {
    const p = sim.player
    const v = clockmakerField(sim).view
    const grounded = p.grounded && Math.abs(p.y + p.h - CM_FLOOR_Y) < 0.01
    if (o.dodges && !v.leverHeld && grounded && phase !== 'jump' && dodgeF < 0 && keyJumpF < 0) {
      const blowTell = (v.cycleF >= 35 && v.cycleF <= 41) || (v.cycleF >= 95 && v.cycleF <= 101) || (v.cycleF >= 155 && v.cycleF <= 161)
      let birdNear = false
      const bx = p.x + 6
      for (const b of v.birds) if (b.x + 16 > bx + 2 && b.x < bx + 34) birdNear = true
      if (blowTell || birdNear) {
        dodgeF = f
        return key(placed ? 1 : 0, true, true, placed)
      }
    }
    if (dodgeF >= 0) {
      const j = f - dodgeF
      if (grounded && j > 2) dodgeF = -1
      else return key(placed ? 1 : 0, j < 30, j === 0, placed)
    }
    if (!placed) {
      if (phase === 'toLamp') {
        if (sim.lampGhost !== 'carried') return key(-1)
        phase = 'toPlace'
      }
      if (phase === 'toPlace') {
        if (Math.abs(p.x - placeX) > 1) return key(p.x < placeX ? 1 : -1)
        if (o.jumpFrame < 0) {
          placed = true
          return key(0, false, false, false, true)
        }
        phase = 'jump'
        jumpF = f
        return key(0, true, true, false)
      }
      if (phase === 'jump') {
        const j = f - jumpF
        const echo = j === o.jumpFrame
        if (echo) {
          placed = true
          phase = 'run'
        }
        return key(0, j < 30, j === 0, false, echo)
      }
    }
    if (keyJumpF >= 0) {
      const j = f - keyJumpF
      if (j < 30) return key(1, true, j === 0, true)
      if (grounded) keyJumpF = -1
      return key(1, false, false, true)
    }
    if (grounded && p.x >= 420 && v.keyOpen) {
      keyJumpF = f
      return key(1, true, true, true)
    }
    if (p.x >= 416) return key(p.vx > 0.25 ? -1 : 0)
    return key(1, false, false, true)
  }
}
