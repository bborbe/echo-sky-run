// The scripted player of `test-5-4` "THE ELEVENTH HOUR": the moves, one plan per room and the ways
// into each room, all through the real `stepSim`. The tests play these plans.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import type { Enemy } from '../../game/enemies.ts'
import { SUPER_H, SMALL_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_4_COLS as C } from './test-5-4.level.ts'

export const rules = flagRules(LEVEL_META as never)
export const map = parseLevel(LEVEL_ROWS)
export const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false, echoHeldF = 0): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
  echoHeldF,
})

/** A small deterministic generator, as the toolkit's own random runs use. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

export type Move = (sim: SimState, f: number) => SimInput | null
export const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)
/** Hold an Echo key for `n` frames (a warp needs 12), then hand over. */
export const holdEcho = (n: number): Move => (_, f) => (f < n ? key(0, false, false, false, false, f + 1) : null)
export const runTo = (x: number, dir: -1 | 1, sprint: boolean): Move => (s) =>
  (dir > 0 ? s.player.x >= x : s.player.x <= x) ? null : key(dir, false, false, sprint)
export const settle = (x: number): Move => (s) => {
  const p = s.player
  if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
  const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
  return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
}
export interface JumpOptions {
  readonly hold?: number
  readonly echoAt?: number
  readonly sprint?: boolean
  readonly dirFrom?: number
  readonly dirTo?: number
}
export const jump = (dir: -1 | 0 | 1, o: JumpOptions = {}): Move => {
  let left = false
  return (s, f) => {
    if (f > 0 && !s.player.grounded) left = true
    if (left && s.player.grounded) return null
    if (f > 300) return null
    const d = f >= (o.dirFrom ?? 0) && f < (o.dirTo ?? 1e9) ? dir : 0
    return key(d, f < (o.hold ?? 1e9), f === 0, o.sprint ?? false, f === o.echoAt)
  }
}
export function play(
  sim: SimState,
  plan: readonly Move[],
  o: { cap?: number; stop?: (s: SimState) => boolean; watch?: (s: SimState, f: number, i: number) => void } = {},
): number {
  let f = 0
  let i = 0
  let at = 0
  const cap = o.cap ?? 6000
  while (f < cap) {
    let input: SimInput | null = i < plan.length ? plan[i]!(sim, at) : key(0)
    while (input === null && i < plan.length) {
      i++
      at = 0
      input = i < plan.length ? plan[i]!(sim, 0) : key(0)
    }
    stepSim(sim, input as SimInput)
    f++
    at++
    o.watch?.(sim, f, i)
    if (o.stop?.(sim)) break
    if (i >= plan.length && at > 400) break
  }
  return f
}
/** Set Pip's tier by hand, keeping his feet and speed (the joined map's midpoint is the flag at (173,16)). */
export function forceTier(sim: SimState, grown: boolean): void {
  const h = grown ? SUPER_H : SMALL_H
  if (sim.player.h === h) {
    sim.power = grown ? 'super' : 'small'
    return
  }
  const p = createPlayer(sim.player.x, sim.player.y + sim.player.h - h, h)
  p.grounded = sim.player.grounded
  p.vx = sim.player.vx
  sim.player = p
  sim.power = grown ? 'super' : 'small'
}

/** Play a way in once per tier and hand out copies: the random runs enter a room thousands of times. */
function entered(way: (grown: boolean) => SimState): (grown: boolean) => SimState {
  const small: { sim?: SimState } = {}
  const big: { sim?: SimState } = {}
  return (grown) => {
    const kept = grown ? big : small
    return cloneSim((kept.sim ??= way(grown)))
  }
}

export interface RoomResult {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly room: number
  readonly ghostToBank: number
}

/**
 * Room 0 (step 1): run to the pit's edge, jump onto the turning wheel, ride it to its top, jump off to
 * the right with the run key held, stomp the Royal Beetle on the pillar, leave the ghost 24 f after the
 * stomp, land on it, spring right to the far bank and walk to the flag at (44,35).
 */
export const boardWheel: Move = (s) => {
  if (s.riding >= 0) return null
  if (s.player.grounded && s.player.x > 9 * TILE + 2) return key(1, true, true)
  return key(1)
}

export function room0Plan(o: { rideF?: number; echoAfterStomp?: number } = {}): Move[] {
  const echoAfter = o.echoAfterStomp ?? 24
  let stompedAt = -1
  let jumped = false
  const afterStomp: Move = (s, f) => {
    if (s.stomped.length > 0 && stompedAt < 0) stompedAt = s.frames
    const since = stompedAt < 0 ? -1 : s.frames - stompedAt
    const echo = s.field.echoes[0]
    const onEcho = echo !== undefined && s.player.grounded && Math.abs(s.player.y + s.player.h - echo.y) < 1
    const pressJump = (f === 0 && stompedAt < 0) || (onEcho && !jumped && s.frames - stompedAt > echoAfter + 2)
    if (onEcho && !jumped) jumped = true
    return key(1, true, pressJump, true, since === echoAfter && s.field.echoes.length === 0)
  }
  return [boardWheel, wait(o.rideF ?? 75), afterStomp]
}

/**
 * Room 0 with the wheel's Relic Coin (16,28): ride to the top, jump straight up for it (16 f hold), land
 * back on the wheel, ride to the top again, then the normal way off it.
 */
export function room0CoinPlan(): Move[] {
  let left = false
  const jumpUp: Move = (s, f) => {
    if (f > 0 && !s.player.grounded && s.riding < 0) left = true
    if (left && s.player.grounded) return null
    if (f > 100) return null
    return key(0, f < 16, f === 0)
  }
  const backOnWheel: Move = (s) => (s.riding >= 0 ? null : key(0))
  return [boardWheel, wait(63), jumpUp, backOnWheel, wait(72), room0Plan()[2]!]
}

export function clearRoom0(o: { grown?: boolean; rideF?: number; echoAfterStomp?: number } = {}): RoomResult {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (o.grown === true) forceTier(sim, true)
  let echoAt = -1
  let stompedAt = -1
  let bankAt = -1
  const frames = play(sim, room0Plan(o), {
    cap: 2000,
    stop: (s) => s.echoRoom >= 1 || s.deaths > 0,
    watch: (s, f) => {
      if (echoAt < 0 && s.field.echoes.length > 0) echoAt = f
      if (stompedAt < 0 && s.stomped.length > 0) stompedAt = f
      if (bankAt < 0 && s.player.grounded && s.player.x >= C.bank1First * TILE) bankAt = f
    },
  })
  return { ok: sim.echoRoom >= 1, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: bankAt - echoAt }
}

/** The Royal Chaser whose start cell is in `room`'s columns (the joined map has two). */
export function chaserInRoom(sim: SimState, room: number): Enemy | undefined {
  return sim.enemies.enemies.find((e) => e.kind === 'royal-chaser' && e.chaserRoom === room)
}

export interface Room1Options {
  readonly startCol?: number
  readonly echoDelay?: number
  readonly followChaserX?: number
}

/**
 * Room 1 (step 2): take the lamp at col 49, run right with the run key, jump low from `startCol`,
 * leave the moving ghost `echoDelay` frames later so it slides out through the doorway under the
 * lintel, step back off it onto the chamber floor, let the Chaser chase the ghost to the right,
 * follow through the doorway into the hall, grab the net at cols 63..64, climb to the deck row 28 and
 * run to the flag at (67,27).
 */
export const room1Way = (o: Room1Options = {}): Move => {
  const startCol = o.startCol ?? 50
  const echoDelay = o.echoDelay ?? 14
  const followChaserX = o.followChaserX ?? 66 * TILE
  let phase = 0
  let jumpF = -1
  let echoF = -1
  let f = 0
  return (s) => {
    const p = s.player
    const chaser = chaserInRoom(s, 1)
    let input: SimInput
    if (phase === 0) {
      if (p.x >= startCol * TILE) {
        jumpF = f
        phase = 1
        input = key(1, true, true, true)
      } else input = key(1, false, false, true)
    } else if (phase === 1) {
      const jf = f - jumpF
      if (echoF < 0 && jf === echoDelay) {
        echoF = f
        input = key(1, jf < 12, false, true, true)
      } else input = key(1, jf < 12, false, true)
    } else if (phase === 2) {
      if (p.grounded && p.y + p.h === C.chamberFloorRow * TILE && p.x < 57 * TILE) {
        phase = 3
        input = key(0)
      } else input = key(-1, false, false, true)
    } else if (phase === 3) {
      if (chaser !== undefined && chaser.x > followChaserX) {
        phase = 4
        input = key(1, false, false, true)
      } else input = key(0)
    } else if (phase === 4) {
      if (p.climb) {
        if (p.y + p.h <= C.deckRow * TILE) {
          phase = 5
          input = { ...key(1), up: true }
        } else input = { ...key(0), up: true }
      } else if (p.grounded && p.x >= 62 * TILE && p.x < C.netLast * TILE) {
        // A jump onto the net: its bottom row is one tile over the hall floor, out of a small Pip's reach.
        input = { ...key(1, true, true, true), up: true }
      } else input = { ...key(1, false, false, true), up: true }
    } else {
      input = key(1, false, false, true)
    }
    if (phase === 1 && echoF >= 0 && f > echoF) phase = 2
    f++
    return input
  }
}

export function room1Plan(o: Room1Options = {}): Move[] {
  return [room1Way(o)]
}

export const toRoom1 = entered((grown) => {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (grown) forceTier(sim, true)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom1(o: { grown?: boolean } & Room1Options = {}): RoomResult {
  const sim = toRoom1(o.grown === true)
  const frames = play(sim, room1Plan(o), { cap: 2000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 2, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: 0 }
}

export interface Room2Options {
  /** The column the player jumps at to leave the ghost: the page's col 91. */
  readonly ghostCol?: number
  /** Frames after the jump the first ghost is left (the second ghost stays 10). */
  readonly echoDelay?: number
}

/**
 * Room 2 (step 3): take the lamp at col 80, run right to col 91, jump and leave the ghost high, run
 * back and hop over the lamp (touching its dark glass would recall the ghost), holding the Echo key
 * from col 79.75 on so the warp fires while he is still coming down into the ring — about 135 f
 * after the ghost was left, a little over half its 240 f life (the slime leaps to the ring); walk
 * back to the lamp for the ghost again, leave a second ghost at col 91, walk back to the plate at
 * col 84, warp (the slime leaps onto the plate and the gate opens); then run through the gate and
 * jump up the stair to the midpoint flag at (103,20).
 */
export const room2Way = (o: Room2Options = {}): Move => {
  const ghostX = (o.ghostCol ?? 90.5) * TILE
  const echoDelay = o.echoDelay ?? 10
  const plateX = C.plate3.col * TILE + 8
  let phase = 0
  let jumpF = -1
  let hopF = -1
  let holdCount = 0
  let f = 0
  return (s) => {
    const p = s.player
    const slime = s.enemies.enemies.find((e) => e.kind === 'mirror-slime')
    const gate = s.switches.doors.find((d) => d.x === C.gate3.col * TILE)
    let input: SimInput
    if (phase === 0) {
      if (s.lampGhost === 'carried' && p.x >= ghostX) {
        jumpF = f
        phase = 1
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 1) {
      const jf = f - jumpF
      input = key(0, jf < 20, false, false, jf === echoDelay)
      if (s.field.echoes.length > 0 && jf > 12) phase = 2
    } else if (phase === 2) {
      // Run back to the lamp at col 82; hop over it so its dark glass does not recall the ghost.
      if (hopF < 0 && p.x <= 84.5 * TILE && p.grounded) {
        hopF = f
        phase = 3
        holdCount = 0
        input = key(-1, true, true)
      } else input = key(-1)
    } else if (phase === 3) {
      // The hop: a short held jump (6 f) clears the lamp and lands in the ring. The Echo key is held
      // from col 79.75 on, so the warp fires in the air over the ring about 135 f after the ghost was
      // left — half its 240 f life, where braking to a stop first took 235 f.
      const holding = p.x <= 79.75 * TILE
      if (holding) holdCount++
      input = key(-1, f - hopF < 10, false, false, false, holding ? holdCount : 0)
      if (s.warpFired) {
        phase = 4
        holdCount = 0
      }
    } else if (phase === 4) {
      if (s.lampGhost === 'carried' && p.x >= ghostX) {
        jumpF = f
        phase = 5
        input = key(1, true, true)
      } else if (s.lampGhost !== 'carried') input = key(p.x > C.lamp2.col * TILE + 8 ? -1 : 1)
      else input = key(1)
    } else if (phase === 5) {
      const jf = f - jumpF
      input = key(0, jf < 20, false, false, jf === 10)
      if (s.field.echoes.length > 0 && jf > 12) phase = 6
    } else if (phase === 6) {
      // Walk back onto the plate at col 84 and brake to a stop on it.
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(p.x - plateX) < 2 && p.vx === 0) {
        phase = 7
        holdCount = 0
        input = key(0)
      } else input = Math.abs(stop - plateX) < 2 ? key(0) : key(stop < plateX ? 1 : -1)
    } else if (phase === 7) {
      holdCount++
      input = key(0, false, false, false, false, holdCount)
      if (s.warpFired) phase = 8
    } else if (phase === 8) {
      input = key(0)
      if (slime !== undefined && slime.slimeState === 'rest' && Math.abs(slime.x - C.plate3.col * TILE) < 30 && gate?.open === true) phase = 9
    } else if (phase === 9) {
      if (p.grounded) {
        jumpF = f
        phase = 10
        input = key(1, true, true)
      } else input = key(1)
    } else {
      // Up the stair: hold right and jump, and jump again on every landing.
      if (p.grounded && f - jumpF > 4) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, f - jumpF < 30)
    }
    f++
    return input
  }
}

export function room2Plan(o: Room2Options = {}): Move[] {
  return [room2Way(o)]
}

/**
 * Room 2 with the shelf's Relic Coin (71,24), in the slime's empty nest. After the first warp (the slime
 * rests on the ring at cols 78..79) Pip takes the ghost at the lamp, walks back to col 79.5, jumps left
 * over the slime onto the shelf (cols 71..73, top row 25), takes the coin at col 71, walks off the shelf,
 * jumps right over the slime again and goes on with the room's second ghost and the plate.
 */
export const room2CoinWay = (): Move => {
  const ghostX = 90.5 * TILE
  const echoDelay = 10
  const plateX = C.plate3.col * TILE + 8
  const jumpFrom = 1272
  const shelfStop = 1140
  const backJumpFrom = 1200
  let phase = 0
  let jumpF = -1
  let hopF = -1
  let holdCount = 0
  let f = 0
  let sub = 0
  let coinJumpF = -1
  let backJumpF = -1
  return (s) => {
    const p = s.player
    const slime = s.enemies.enemies.find((e) => e.kind === 'mirror-slime')
    const gate = s.switches.doors.find((d) => d.x === C.gate3.col * TILE)
    let input: SimInput
    if (phase === 0) {
      if (s.lampGhost === 'carried' && p.x >= ghostX) {
        jumpF = f
        phase = 1
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 1) {
      const jf = f - jumpF
      input = key(0, jf < 20, false, false, jf === echoDelay)
      if (s.field.echoes.length > 0 && jf > 12) phase = 2
    } else if (phase === 2) {
      if (hopF < 0 && p.x <= 84.5 * TILE && p.grounded) {
        hopF = f
        phase = 3
        holdCount = 0
        input = key(-1, true, true)
      } else input = key(-1)
    } else if (phase === 3) {
      const holding = p.x <= 79.75 * TILE
      if (holding) holdCount++
      input = key(-1, f - hopF < 10, false, false, false, holding ? holdCount : 0)
      if (s.warpFired) {
        phase = 4
        sub = 0
        holdCount = 0
        input = key(0)
      }
    } else if (phase === 4) {
      if (sub === 0) {
        // Walk left to the lamp (taking its ghost) and on to the jump spot at col 79.5.
        const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
        if (s.lampGhost === 'carried' && Math.abs(p.x - jumpFrom) < 2 && p.vx === 0) {
          sub = 1
          input = key(0)
        } else if (Math.abs(stop - jumpFrom) < 2) input = key(0)
        else input = key(stop < jumpFrom ? 1 : -1)
      } else if (sub === 1) {
        // Jump left over the slime onto the shelf; a jump that lands on the floor tries again.
        if (coinJumpF < 0) coinJumpF = f
        const cf = f - coinJumpF
        if (p.grounded && cf > 4) {
          if (p.y + p.h <= 25 * TILE + 1) {
            sub = 2
            input = key(0)
          } else {
            sub = 0
            coinJumpF = -1
            input = key(0)
          }
        } else input = key(-1, cf < 30, cf === 0, true)
      } else if (sub === 2) {
        // On the shelf: walk left to the coin at col 71.
        if (s.relicCoins.collected >= 2) {
          sub = 3
          input = key(0)
        } else input = key(p.x > shelfStop ? -1 : 0)
      } else if (sub === 3) {
        // Walk right off the shelf and drop to the floor.
        if (p.grounded && p.x >= backJumpFrom) {
          sub = 4
          backJumpF = f + 1
          input = key(0)
        } else input = key(1)
      } else if (sub === 4) {
        // Jump right over the slime again.
        const bf = f - backJumpF
        if (p.grounded && bf > 4 && p.x >= 1290) {
          sub = 5
          input = key(0)
        } else input = key(1, bf >= 0 && bf < 30, bf === 0, true)
      } else {
        if (s.lampGhost === 'carried' && p.x >= ghostX) {
          jumpF = f
          phase = 5
          input = key(1, true, true)
        } else if (s.lampGhost !== 'carried') input = key(p.x > C.lamp2.col * TILE + 8 ? -1 : 1)
        else input = key(1)
      }
    } else if (phase === 5) {
      const jf = f - jumpF
      input = key(0, jf < 20, false, false, jf === 10)
      if (s.field.echoes.length > 0 && jf > 12) phase = 6
    } else if (phase === 6) {
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(p.x - plateX) < 2 && p.vx === 0) {
        phase = 7
        holdCount = 0
        input = key(0)
      } else input = Math.abs(stop - plateX) < 2 ? key(0) : key(stop < plateX ? 1 : -1)
    } else if (phase === 7) {
      holdCount++
      input = key(0, false, false, false, false, holdCount)
      if (s.warpFired) phase = 8
    } else if (phase === 8) {
      input = key(0)
      if (slime !== undefined && slime.slimeState === 'rest' && Math.abs(slime.x - C.plate3.col * TILE) < 30 && gate?.open === true) phase = 9
    } else if (phase === 9) {
      if (p.grounded) {
        jumpF = f
        phase = 10
        input = key(1, true, true)
      } else input = key(1)
    } else {
      if (p.grounded && f - jumpF > 4) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, f - jumpF < 30)
    }
    f++
    return input
  }
}

export function room2CoinPlan(): Move[] {
  return [room2CoinWay()]
}

export const toRoom2 = entered((grown) => {
  const sim = toRoom1(grown)
  play(sim, room1Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom2(o: { grown?: boolean } & Room2Options = {}): RoomResult {
  const sim = toRoom2(o.grown === true)
  const frames = play(sim, room2Plan(o), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 3, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: 0 }
}

export interface Stair3bOptions {
  /** The x the jump off the deck's end starts from (the deck's end is col 126, x 2016). */
  readonly jumpX?: number
  /** Frames the jump brakes left before letting go. */
  readonly brakeF?: number
  readonly echoDelay?: number
  /** The x the walk back to lure the Chaser left ends at (the page's cols 4-10, map 108-114). */
  readonly backX?: number
  /** Frames the tunnel jump holds right, and the distance the beetle is jumped at. */
  readonly stepRight?: number
  readonly trig?: number
  /** Start at the deck (room 4's entry, the flag at (106,17) claimed): skip the stair, as from `startRoom(4)`. */
  readonly deckOnly?: boolean
  /**
   * A player in a hurry: sprint the deck run, brake to the jump spot, sprint the walk back and brake to
   * the warp spot. The jumps and the warp are the same; only the running between them is faster.
   */
  readonly sprint?: boolean
}

/**
 * The stair and 3b (the echo rooms from the midpoint flag at (103,20) to the exit flag at (144,23)):
 * jump up the stair to col 104, jump over the back lamp at col 105 so the deck flag at col 106 is
 * claimed in the air and the back lamp stays lit, take the front lamp at col 107, run along the boards
 * with the Chaser below, jump at the deck's end and leave the ghost over it, land on the boards, walk
 * back to lure the Chaser left, warp to the ghost, step off the deck into the lane, run under the wall
 * and jump up the step into the beetle's tunnel, stomp the beetle, and walk out to the exit flag.
 */
export const stair3bWay = (o: Stair3bOptions = {}): Move => {
  const jumpX = o.jumpX ?? 1988
  const brakeF = o.brakeF ?? 14
  const echoDelay = o.echoDelay ?? 14
  const backX = o.backX ?? 110 * TILE
  const stepRight = o.stepRight ?? 8
  const trig = o.trig ?? 16
  let phase = o.deckOnly === true ? 3 : 0
  let jumpF = -1
  let holdCount = 0
  let f = 0
  return (s) => {
    const p = s.player
    // The tunnel's beetle only (step 1's dead beetle at col 24 is in the list too); undefined once stomped.
    const beetle = s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && !e.dead && e.x > 120 * TILE && e.x < 145 * TILE)
    let input: SimInput
    if (phase === 0) {
      // The stair: a short jump up to col 104 (row 19), then a jump over the back lamp to the landing.
      if (p.grounded && p.x >= 1652) {
        jumpF = f
        phase = 1
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 1) {
      const jf = f - jumpF
      input = key(jf < 10 ? 1 : 0, jf < 3)
      if (p.grounded && jf > 4) {
        phase = 2
        jumpF = f
        input = key(1, true, true)
      }
    } else if (phase === 2) {
      const jf = f - jumpF
      input = key(1, jf < 30)
      if (p.grounded && jf > 4) phase = 3
    } else if (phase === 3) {
      // Run right along the boards to the deck's end (sprinting, braking to the jump spot if asked).
      if (p.x >= jumpX - (o.sprint === true ? 4 : 0)) {
        jumpF = f
        phase = 4
        input = key(1, true, true)
      } else if (o.sprint === true) {
        const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
        input = stop + 4 >= jumpX ? key(0) : key(1, false, false, true)
      } else input = key(1)
    } else if (phase === 4) {
      // Jump at the deck's end: brake left, leave the ghost over it, land back on the boards.
      const jf = f - jumpF
      input = key(jf <= brakeF ? -1 : 0, jf < 30, false, false, jf === echoDelay)
      if (p.grounded && jf > 4) phase = 5
    } else if (phase === 5) {
      // Walk back left to lure the Chaser away from the deck's end (sprinting and braking if asked).
      if (p.x <= backX + (o.sprint === true ? 4 : 0)) {
        phase = 6
        holdCount = 0
        input = key(0)
      } else if (o.sprint === true) {
        const stop = p.x - (p.vx * p.vx) / (2 * 0.0625)
        input = stop <= backX + 4 ? key(0) : key(-1, false, false, true)
      } else input = key(-1)
    } else if (phase === 6) {
      holdCount++
      input = key(0, false, false, false, false, holdCount)
      if (s.warpFired) phase = 7
    } else if (phase === 7) {
      // Step right off the ghost, fall into the lane, run right to the step at col 132 and jump.
      if (p.grounded && p.y + p.h === C.laneFloorRow * TILE && p.x >= 130.5 * TILE) {
        jumpF = f
        phase = 8
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 8) {
      // Up the step and into the tunnel: hold right a few frames, then jump again on every landing.
      const jf = f - jumpF
      if (p.grounded && jf > 4) {
        if (p.x >= C.tunnelFirst * TILE) {
          phase = 9
          input = key(0)
        } else {
          jumpF = f
          input = key(1, true, true)
        }
      } else input = key(jf < stepRight ? 1 : 0, jf < 30)
    } else if (phase === 9) {
      // Wait in the tunnel, brake to a stop, and jump straight up as the beetle walks under him. The
      // jump up the step may already have stomped him: then walk straight out.
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      const target = 135.25 * TILE
      if (beetle === undefined) {
        phase = 11
        input = key(1)
      } else if (p.grounded && Math.abs(p.vx) < 0.05 && beetle.x - p.x <= trig && beetle.x - p.x > -8) {
        jumpF = f
        phase = 10
        input = key(0, true, true)
      } else if (p.grounded && (Math.abs(p.x - target) > 2 || Math.abs(p.vx) >= 0.05)) {
        input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
      } else input = key(0)
    } else if (phase === 10) {
      const jf = f - jumpF
      input = key(0, jf < 30)
      if (s.stomped.length > 0 || (p.grounded && jf > 6)) phase = 11
    } else {
      input = key(1)
    }
    f++
    return input
  }
}

export function stair3bPlan(o: Stair3bOptions = {}): Move[] {
  return [stair3bWay(o)]
}

export interface Lure3bOptions {
  /**
   * Take both lamps, leave both ghosts on the deck, then change your mind: wait for the ghosts to
   * fade (the lamps come home), take the front lamp again and go out by the warp way. Shows there is
   * no dead end on the lure way.
   */
  readonly changeMind?: boolean
}

/**
 * Room 4 (3b)'s second way through, from the room's entry (the flag at (106,17) claimed, both lamps
 * home): the lure. Walk left and take the back lamp as well as the front one (both ghosts in hand),
 * run right along the boards and leave BOTH ghosts on the deck (a jump and Echo at col 115, a second
 * at col 119): with both lamps out the Chaser goes after the newest ghost and parks on his lane under
 * it. Land, run right along the boards to the end and drop into the lane, run to the step's foot
 * (col 131) and wait there while the ghosts are out (the armed beetle blocks the tunnel): when they
 * fade the lamps come home, the beetle folds and the Chaser turns back to Pip, who climbs the step
 * and walks out. No warp. With `changeMind` the player waits for the ghosts to fade (the lamps come
 * home), takes the front lamp again and goes out by the warp way: changing your mind is no dead end.
 */
export const lure3bWay = (o: Lure3bOptions = {}): Move => {
  const jumpX = 1988
  const brakeF = 14
  const echoDelay = 14
  const backX = 110 * TILE
  const trig = 16
  // Phases 0..8: the lure. Phases 20..28: changed mind (recall), then 30..38: the warp way.
  let phase = 0
  let jumpF = -1
  let holdCount = 0
  let f = 0
  return (s) => {
    const p = s.player
    // 3b's tunnel beetle only: step 1's beetle (col 24) is also in the list.
    const beetle = s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 120 * TILE && e.x < 145 * TILE)
    let input: SimInput
    if (phase === 0) {
      // Walk left to the back lamp at col 105 and take it: both lamps carried.
      if (s.lampGhosts[0] === 'carried') phase = 1
      input = key(-1)
    } else if (phase === 1) {
      // Run right: jump back up the stair step, take the front lamp at col 107, hop onto the boards,
      // then run to col 115 and jump.
      if (p.x >= 115 * TILE) {
        jumpF = f
        phase = 2
        input = key(1, true, true)
      } else if (p.grounded && p.x < 106 * TILE) {
        jumpF = f
        input = key(1, true, true)
      } else if (p.grounded && p.x >= 107.4 * TILE) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, p.grounded && p.x >= 107.4 * TILE && f - jumpF < 14)
    } else if (phase === 2) {
      // Jump and leave the ghost on the deck; the Chaser parks under it.
      const jf = f - jumpF
      input = key(1, jf < 14, false, false, jf === 10)
      if (s.field.echoes.length > 0 && jf > 12) phase = 10
    } else if (phase === 10) {
      // Land on the boards and run to col 119; jump and leave the second ghost (the back lamp's).
      if (p.grounded && p.x >= 119 * TILE) {
        jumpF = f
        phase = 11
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 11) {
      const jf = f - jumpF
      input = key(1, jf < 14, false, false, jf === 10)
      if (s.field.echoes.length >= 2 && jf > 12) phase = o.changeMind === true ? 20 : 3
    } else if (phase === 3) {
      // Run right along the boards to the end and drop into the lane; run to the step's foot.
      input = key(1)
      if (p.grounded && p.y + p.h === C.laneFloorRow * TILE && p.x >= 130.5 * TILE) phase = 4
    } else if (phase === 4) {
      // Wait at the step's foot while the ghost is out (the armed beetle blocks the tunnel); when the
      // ghost fades the lamp comes home and the beetle folds: climb the step and go out.
      if (s.field.echoes.length > 0) input = key(0)
      else if (p.grounded) {
        jumpF = f
        phase = 5
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 5) {
      // Up the step in as few jumps as the ceiling allows: hold right while the jump rises (the wall
      // over the lane leaves 34 px above the step top), so the first jump lands on the step top and
      // the second inside the tunnel.
      const jf = f - jumpF
      if (p.grounded && jf > 4) {
        if (p.x >= C.tunnelFirst * TILE) {
          phase = 6
          input = key(0)
        } else {
          jumpF = f
          input = key(1, true, true)
        }
      } else input = key(p.x < 135.0 * TILE ? 1 : 0, jf < 30)
    } else if (phase === 6) {
      // Wait in the tunnel, brake to a stop, and jump straight up as the beetle walks under him. The
      // jump up the step may already have stomped him: then walk straight out.
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      const target = 135.25 * TILE
      if (beetle === undefined) {
        phase = 8
        input = key(1)
      } else if (p.grounded && Math.abs(p.vx) < 0.05 && beetle.x - p.x <= trig && beetle.x - p.x > -8) {
        jumpF = f
        phase = 7
        input = key(0, true, true)
      } else if (p.grounded && (Math.abs(p.x - target) > 2 || Math.abs(p.vx) >= 0.05)) {
        input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
      } else input = key(0)
    } else if (phase === 7) {
      const jf = f - jumpF
      input = key(0, jf < 30)
      if (s.stomped.length > 0 || (p.grounded && jf > 6)) phase = 8
    } else if (phase === 8) {
      // Walk out; hop over (or stomp) the soft beetle if it is in the way.
      const near = beetle !== undefined && beetle.x - p.x < 28 && beetle.x - p.x > -8
      if (near && p.grounded) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, p.grounded && f - jumpF < 14)
    } else if (phase === 20) {
      // Changed mind: wait on the deck for the ghosts to fade (the lamps come home), then take the
      // front lamp at col 107 again and go out by the warp way.
      if (s.field.echoes.length === 0 && s.lampGhosts[0] === 'home' && s.lampGhosts[1] === 'home') {
        phase = 29
      }
      input = key(0)
    } else if (phase === 29) {
      // Walk left to the front lamp at col 107 (home -> carried; the back lamp stays lit).
      if (s.lampGhosts[1] === 'carried') {
        phase = 30
        jumpF = -1
      }
      input = key(-1)
    } else if (phase === 30) {
      // The warp way, as stair3bWay plays it: run right to the deck's end, jump and leave the ghost
      // over it, land, walk back to col 110, warp, step off the deck, run to the step, wait for the
      // beetle, stomp it and walk out.
      if (p.x >= jumpX) {
        jumpF = f
        phase = 31
        input = key(1, true, true)
      } else if (p.grounded && p.x < 108 * TILE) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, p.grounded && p.x < 108 * TILE && f - jumpF < 14)
    } else if (phase === 31) {
      const jf = f - jumpF
      input = key(jf <= brakeF ? -1 : 0, jf < 30, false, false, jf === echoDelay)
      if (p.grounded && jf > 4) phase = 32
    } else if (phase === 32) {
      if (p.x <= backX) {
        phase = 33
        holdCount = 0
        input = key(0)
      } else input = key(-1)
    } else if (phase === 33) {
      holdCount++
      input = key(0, false, false, false, false, holdCount)
      if (s.warpFired && !s.warpRefused) phase = 34
    } else if (phase === 34) {
      if (p.grounded && p.y + p.h === C.laneFloorRow * TILE && p.x >= 130.5 * TILE) {
        jumpF = f
        phase = 35
        input = key(1, true, true)
      } else input = key(1)
    } else if (phase === 35) {
      const jf = f - jumpF
      if (p.grounded && jf > 4) {
        if (p.x >= C.tunnelFirst * TILE) {
          phase = 36
          input = key(0)
        } else {
          jumpF = f
          input = key(1, true, true)
        }
      } else input = key(jf < 8 ? 1 : 0, jf < 30)
    } else if (phase === 36) {
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      const target = 135.25 * TILE
      if (beetle === undefined) {
        phase = 38
        input = key(1)
      } else if (p.grounded && Math.abs(p.vx) < 0.05 && beetle.x - p.x <= trig && beetle.x - p.x > -8) {
        jumpF = f
        phase = 37
        input = key(0, true, true)
      } else if (p.grounded && (Math.abs(p.x - target) > 2 || Math.abs(p.vx) >= 0.05)) {
        input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
      } else input = key(0)
    } else if (phase === 37) {
      const jf = f - jumpF
      input = key(0, jf < 30)
      if (s.stomped.length > 0 || (p.grounded && jf > 6)) phase = 38
    } else if (phase === 38) {
      const near = beetle !== undefined && beetle.x - p.x < 28 && beetle.x - p.x > -8
      if (near && p.grounded) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, p.grounded && f - jumpF < 14)
    } else {
      input = key(1)
    }
    f++
    return input
  }
}

/** The way into the stair room: the midpoint flag at (103,20) claimed on the stair's last step. */
export const toRoom3 = entered((grown) => {
  const sim = toRoom2(grown)
  play(sim, room2Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

/** The way into 3b's deck room: the landing at cols 105..107 with the front lamp's ghost in hand. */
export const toDeck3b = entered((grown) => {
  const sim = toRoom3(grown)
  play(sim, stair3bPlan(), { cap: 2500, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  for (let f = 0; f < 60 && !sim.player.grounded; f++) stepSim(sim, key(0))
  forceTier(sim, grown)
  return sim
})

export function clearStep3b(o: { grown?: boolean } & Stair3bOptions = {}): RoomResult {
  const sim = toRoom3(o.grown === true)
  const frames = play(sim, stair3bPlan(o), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 5, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: 0 }
}

export interface Room5Options {
  /** The frame of the eel's cycle the water is entered at (after the shock has ended). */
  readonly eelPhaseF?: number
  readonly jumpDelay?: number
}

/**
 * Step 4 (the bank, the stream and the gate): take the lamp at col 147, wait at the water's edge for
 * the eel's shock to end, walk into the stream at col 152 and leave the ghost on its surface, stand
 * on it, jump up onto the walk, run to the gate at col 163 and wait there, slip in when the ghost's
 * body presses the switch, then jump up the steps to the flag at (173,16).
 */
export const room5Way = (o: Room5Options = {}): Move => {
  const eelPhaseF = o.eelPhaseF ?? 20
  const jumpDelay = o.jumpDelay ?? 5
  let phase = 0
  let f0 = -1
  let jumpF = -1
  let f = 0
  return (s) => {
    const p = s.player
    const gate = s.switches.doors.find((d) => d.x === C.gate4.col * TILE)
    let input: SimInput
    if (phase === 0) {
      const target = 150 * TILE
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(p.x - target) < 2 && p.vx === 0) {
        phase = 1
        input = key(0)
      } else input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
    } else if (phase === 1) {
      if (s.frames % 240 === eelPhaseF) {
        phase = 2
        input = key(1)
      } else input = key(0)
    } else if (phase === 2) {
      if (p.x >= 152 * TILE) {
        f0 = f
        phase = 3
        input = key(0, false, false, false, true)
      } else input = key(1)
    } else if (phase === 3) {
      if (f - f0 === jumpDelay) {
        jumpF = f
        phase = 4
        input = key(1, true, true)
      } else input = key(0)
    } else if (phase === 4) {
      const d = f - jumpF
      input = key(1, d < 30)
      if (p.grounded && d > 4) phase = 5
    } else if (phase === 5) {
      if (p.x >= C.gate4.col * TILE - 16) {
        phase = 6
        input = key(0)
      } else input = key(1)
    } else if (phase === 6) {
      input = gate?.open === true ? key(1) : key(0)
      if (p.x >= (C.gate4.col + 1) * TILE + 4) phase = 7
    } else {
      if (p.grounded) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, f - jumpF < 30)
    }
    f++
    return input
  }
}

export function room5Plan(o: Room5Options = {}): Move[] {
  return [room5Way(o)]
}

/**
 * Step 4 with the stream's Relic Coin (158,23): wait at the water's edge for the eel's shock to end,
 * swim right under the walk to the coin's column, and swim back out onto the bank before the next shock;
 * then the room's own way: wait for the next calm, leave the ghost in the stream, stand on it, jump up
 * to the walk, wait at the gate and slip in.
 */
export const room5CoinWay = (o: Room5Options = {}): Move => {
  const eelPhaseF = o.eelPhaseF ?? 10
  const jumpX = 2528
  const jumpDelay = o.jumpDelay ?? 5
  let phase = 0
  let f0 = -1
  let jumpF = -1
  let f = 0
  return (s) => {
    const p = s.player
    const gate = s.switches.doors.find((d) => d.x === C.gate4.col * TILE)
    let input: SimInput
    if (phase === 0) {
      const target = 150 * TILE
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(p.x - target) < 2 && p.vx === 0) {
        phase = 1
        input = key(0)
      } else input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
    } else if (phase === 1) {
      if (s.frames % 240 === eelPhaseF) {
        phase = 2
        input = key(1)
      } else input = key(0)
    } else if (phase === 2) {
      if (p.x >= jumpX) {
        phase = 3
        input = key(-1)
      } else input = key(1)
    } else if (phase === 3) {
      input = key(-1)
      if (p.grounded && p.x < 151 * TILE && p.y + p.h <= 24 * TILE + 1) {
        phase = 4
        input = key(0)
      }
    } else if (phase === 4) {
      if (s.frames % 240 === eelPhaseF) {
        phase = 5
        input = key(1)
      } else input = key(0)
    } else if (phase === 5) {
      if (p.x >= 152 * TILE) {
        f0 = f
        phase = 6
        input = key(0, false, false, false, true)
      } else input = key(1)
    } else if (phase === 6) {
      if (f - f0 === jumpDelay) {
        jumpF = f
        phase = 7
        input = key(1, true, true)
      } else input = key(0)
    } else if (phase === 7) {
      const d = f - jumpF
      input = key(1, d < 30)
      if (p.grounded && d > 4) phase = 8
    } else if (phase === 8) {
      if (p.x >= C.gate4.col * TILE - 16) {
        phase = 9
        input = key(0)
      } else input = key(1)
    } else if (phase === 9) {
      input = gate?.open === true ? key(1) : key(0)
      if (p.x >= (C.gate4.col + 1) * TILE + 4) phase = 10
    } else {
      if (p.grounded) {
        jumpF = f
        input = key(1, true, true)
      } else input = key(1, f - jumpF < 30)
    }
    f++
    return input
  }
}

export function room5CoinPlan(o: Room5Options = {}): Move[] {
  return [room5CoinWay(o)]
}

export const toRoom5 = entered((grown) => {
  const sim = toRoom3(grown)
  play(sim, stair3bPlan(), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearStep4(o: { grown?: boolean } & Room5Options = {}): RoomResult {
  const sim = toRoom5(o.grown === true)
  const frames = play(sim, room5Plan(o), { cap: 2500, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 6, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: 0 }
}

export interface Room6Options {
  readonly startCol?: number
  readonly startDelay?: number
  readonly echoDelay?: number
  readonly jumpAt?: number
}

/**
 * Step 5 (the crown): take the lamp at col 177, wait 3 to 4 tiles before the lip for the strike at
 * the pendulum's left end, run to the lip, jump, leave the ghost 18 to 30 f after the jump, spring
 * straight up from it before the bob comes back, and land on the crown's plank at the goal.
 */
export const room6Way = (o: Room6Options = {}): Move => {
  const startCol = o.startCol ?? 179
  const startDelay = o.startDelay ?? 8
  const echoDelay = o.echoDelay ?? 26
  const jumpAt = o.jumpAt ?? 2924
  let phase = 0
  let jumpF = -1
  let springF = -1
  let f = 0
  return (s) => {
    const p = s.player
    let input: SimInput
    if (phase === 0) {
      const target = startCol * TILE
      const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
      if (Math.abs(p.x - target) < 2 && p.vx === 0) {
        phase = 1
        input = key(0)
      } else input = Math.abs(stop - target) < 2 ? key(0) : key(stop < target ? 1 : -1)
    } else if (phase === 1) {
      if (s.frames % 160 === startDelay) {
        phase = 2
        input = key(1)
      } else input = key(0)
    } else if (phase === 2) {
      if (p.grounded && p.x >= jumpAt) {
        jumpF = f
        phase = 3
        input = key(1, true, true)
      } else input = key(1)
    } else {
      const d = f - jumpF
      const echo = s.field.echoes[0]
      const onEcho = echo !== undefined && p.grounded && Math.abs(p.y + p.h - echo.y) < 1
      // Spring from the ghost toward the crown: holding right carries the landing onto the plank's
      // goal column (with no direction only 2 of 4 ghost delays land there).
      if (springF >= 0) input = key(1, f - springF < 30)
      else if (onEcho) {
        springF = f
        input = key(1, true, true)
      } else input = key(1, d < 30, false, false, d === echoDelay)
    }
    f++
    return input
  }
}

export function room6Plan(o: Room6Options = {}): Move[] {
  return [room6Way(o)]
}

export const toRoom6 = entered((grown) => {
  const sim = toRoom5(grown)
  play(sim, room5Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearStep5(o: { grown?: boolean } & Room6Options = {}): RoomResult {
  const sim = toRoom6(o.grown === true)
  const frames = play(sim, room6Plan(o), { cap: 2000, stop: (s) => s.goalReached || s.deaths > 0 })
  return { ok: sim.goalReached, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToBank: 0 }
}

export interface FullRun {
  readonly frames: readonly number[]
  readonly total: number
  readonly deaths: number
  readonly goal: boolean
}

/** Play all the rooms in one run from the spawn to the goal, one plan after the other. */
export function fullRun(grown = false): FullRun {
  const sim = createSim(map, NO_ASSISTS, rules)
  const plans = [room0Plan(), room1Plan(), room2Plan(), stair3bPlan(), room5Plan(), room6Plan()]
  const stops = [1, 2, 3, 5, 6, 7]
  const frames: number[] = []
  for (let r = 0; r < plans.length; r++) {
    const before = sim.frames
    if (r === 1) forceTier(sim, grown)
    const target = stops[r]!
    play(sim, plans[r]!, {
      cap: 3000,
      stop: (s) => (r < plans.length - 1 ? s.echoRoom >= target : s.goalReached) || s.deaths > 0,
    })
    frames.push(sim.frames - before)
  }
  return { frames, total: sim.frames, deaths: sim.deaths, goal: sim.goalReached }
}

/** A seeded random-key run of `frames` frames from a state, never pressing the Echo key. */
export function randomRun(start: SimState, seed: number, frames: number): SimState {
  const sim = cloneSim(start)
  const rnd = seeded(seed)
  let dir: -1 | 0 | 1 = 1
  let hold = 0
  for (let f = 0; f < frames; f++) {
    if (rnd() < 0.12) dir = rnd() < 0.6 ? 1 : rnd() < 0.7 ? -1 : 0
    let pressed = false
    if (hold > 0) hold -= 1
    else if (sim.player.grounded && rnd() < 0.1) {
      pressed = true
      hold = 4 + Math.floor(rnd() * 26)
    }
    stepSim(sim, key(dir, hold > 0, pressed, rnd() < 0.7, false))
    if (sim.deaths > 0) break
  }
  return sim
}
