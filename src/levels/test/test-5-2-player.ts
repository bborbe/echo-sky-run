// The scripted player of `test-5-2` "MINUTE HAND": the moves, one plan per room and the ways into each
// room, all through the real `stepSim`. The proofs in `test-5-2.slow.test.ts` play these plans.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'

export const rules = flagRules(LEVEL_META as never)
export const map = parseLevel(LEVEL_ROWS)
export const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

export type Move = (sim: SimState, f: number) => SimInput | null
export const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)
export const runTo = (x: number, dir: -1 | 1, sprint: boolean): Move => (s) =>
  (dir > 0 ? s.player.x >= x : s.player.x <= x) ? null : key(dir, false, false, sprint)
export const settle = (x: number): Move => (s) => {
  const p = s.player
  if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
  const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
  return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
}
export interface JumpOptions {
  readonly hold?: number
  readonly echoAt?: number
  /** Release the run key on the Echo frame (a slow ghost): the page's "leave the ghost without the run key". */
  readonly echoNoSprint?: boolean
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
    const sprint = (o.sprint ?? false) && !(o.echoNoSprint === true && f === o.echoAt)
    return key(d, f < (o.hold ?? 1e9), f === 0, sprint, f === o.echoAt)
  }
}
/** Ride the moving ghost standing still until its left edge reaches `x`, then hand over to the next move. */
export const rideUntilGhostX = (x: number): Move => (s) => {
  const e = s.field.echoes[0]
  if (e === undefined) return key(0)
  return e.x >= x ? null : key(0)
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

/** Room 0 (step 1): fetch the ghost at the lamp, stop over col 14, jump and leave it there, run through the gate. */
export function room0Plan(echoAt = 8, stopX = 226): Move[] {
  return [runTo(90, 1, false), settle(stopX), jump(0, { echoAt, hold: 30 }), runTo(700, 1, true)]
}

/** Room 0, then room 1b from the flag at col 31, as the page's way has it. */
export function room1bPlan(o: { offAtX?: number; echoFrame?: number; fast?: boolean; runKey?: boolean } = {}): Move[] {
  const echoFrame = o.echoFrame ?? 10
  return [
    runTo(660, 1, true),
    jump(1, { sprint: true, echoAt: echoFrame, echoNoSprint: !(o.fast ?? false), dirTo: echoFrame + 1, hold: 30 }),
    rideUntilGhostX(o.offAtX ?? (30 + 15) * TILE),
    jump(1, { sprint: o.runKey ?? true, hold: 30 }),
    runTo(1040, 1, true),
    jump(1, { sprint: true, hold: 2 }),
    runTo(1320, 1, true),
  ]
}

export interface Room1bResult {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly echoAt: number
  readonly ghostToExit: number
}

/** Clear room 0, then play room 1b from its flag; grown and full meter optional. */
export function clearRoom1b(
  o: { offAtX?: number; echoFrame?: number; fast?: boolean; runKey?: boolean; grown?: boolean; meter?: boolean } = {},
): Room1bResult {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  if (o.grown === true) {
    sim.power = 'super'
    const p = createPlayer(sim.player.x, sim.player.y + 14 - SUPER_H, SUPER_H)
    p.grounded = true
    sim.player = p
  }
  if (o.meter === true) sim.player.meter = 112
  let echoAt = -1
  const frames = play(sim, room1bPlan(o), {
    cap: 3000,
    stop: (s) => s.echoRoom >= 2 || s.deaths > 0,
    watch: (s, f) => {
      if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
    },
  })
  return { ok: sim.echoRoom >= 2, deaths: sim.deaths, frames, echoAt, ghostToExit: frames - echoAt }
}

/** A small deterministic generator, as the toolkit's own random runs use. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

export const cargoX = (s: SimState, i: number): number => s.cargo.cargo[i]!.x
export const waitCargo = (i: number, pred: (x: number) => boolean): Move => (s) => (pred(cargoX(s, i)) ? null : key(0))
export const rideCargoUntil = (i: number, pred: (x: number) => boolean): Move => (s) => (pred(cargoX(s, i)) ? null : key(0))

const beetleOf = (s: SimState) => s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && !e.dead)

/** Up against the tunnel's step: wait for the frame a jump lands on the folded beetle, and take it (or go on when it is gone). */
export const ontoBeetle = (): Move => {
  let start = -1
  let hold = 0
  const input = (f: number, h: number): SimInput => key(1, f < h, f === 0)
  /** Would this jump, begun now, stomp it unhurt? Tried on a copy. */
  const stomps = (s: SimState, h: number): boolean => {
    const c = cloneSim(s)
    for (let f = 0; f < 60; f++) {
      stepSim(c, input(f, h))
      if (c.power !== s.power || c.deaths !== s.deaths) return false
      if (beetleOf(c) === undefined) return true
    }
    return false
  }
  return (s, f) => {
    if (start < 0) {
      if (beetleOf(s) === undefined) {
        start = f
        hold = 4
      } else if (s.player.vx !== 0 || s.player.x < C.tunnelFirst * TILE - 13) return key(1)
      else {
        hold = [4, 7, 10].find((h) => stomps(s, h)) ?? 0
        if (hold === 0) return key(0)
        start = f
      }
    }
    if (f - start < 10) return input(f - start, hold)
    return s.player.grounded && s.player.y + s.player.h >= C.tunnelFloorRow * TILE ? null : key(1)
  }
}

/** Wait for the frame a container comes home to `x`: he steps on with its whole wait ahead of him. */
export const waitDocked = (i: number, x: number): Move => {
  let before = x
  return (s) => {
    const now = cargoX(s, i)
    const docks = now === x && before !== x
    before = now
    return docks ? null : key(0)
  }
}

/** The dock's edge before step 2's pit: Pip stands here to wait for container A. */
const DOCK_EDGE = (C.dockLast + 1) * TILE - 16
/** Where container A stands at its far end: there the two containers meet, one tile apart. */
export const A_FAR = (C.containerA.col + 6) * TILE
/** Where container B stands at its far end: the same meeting. */
export const B_FAR = (C.containerB.col - 6) * TILE
/** Where container B stands at home, next to the far bank. */
export const B_HOME = C.containerB.col * TILE

/**
 * The crossing on the crates (room 2, no lamp and no ghost): run to the dock's edge, wait for container A to be home,
 * board it, ride it to the meeting, walk to the middle of the crate, jump over to B, ride B home, hop onto the far
 * bank and walk to the flag. `highAtoB` takes the Relic Coin between the containers with a full jump.
 */
/** Walk on cargo `i` to `offset` px from its left edge (its middle at 40 px) and stand there. */
export const rideToCargoMiddle = (i: number, offset = 40): Move => (s) => {
  const want = cargoX(s, i) + offset - PLAYER_W / 2
  const p = s.player
  if (Math.abs(p.x - want) < 2 && Math.abs(p.vx) < 0.1) return null
  const stop = p.x + (Math.sign(p.vx) * (p.vx * p.vx)) / (2 * 0.0625)
  return Math.abs(stop - want) < 2 ? key(0) : key(stop < want ? 1 : -1)
}

export function crossingPlan(o: { highAtoB?: boolean } = {}): Move[] {
  return [
    settle(DOCK_EDGE),
    waitCargo(0, (x) => x <= C.containerA.col * TILE + 0.01),
    jump(1, { sprint: true, hold: 12 }),
    rideToCargoMiddle(0, 48),
    rideCargoUntil(0, (x) => x >= A_FAR - 0.01),
    // At the meeting A covers cols 99..103: he jumps from the middle of the crate the moment the two stand still.
    o.highAtoB === true ? jump(1, { sprint: true, hold: 6 }) : jump(1, { hold: 6 }),
    rideCargoUntil(1, (x) => x >= B_FAR - 0.01),
    rideCargoUntil(1, (x) => x >= B_HOME - 0.01),
    // Off B's right end (cols 111..115): a short hop over the one-tile gap onto the far bank, then the walk to its flag.
    runTo(B_HOME + 5 * TILE - 30, 1, false),
    jump(1, { hold: 2 }),
    runTo(C.checkpoint2a.col * TILE - 12, 1, false),
  ]
}

/**
 * The far bank (room 3, the lamp on it): touch the lamp at col 121 so the ghost comes along, walk to the beetle's
 * step, hop onto the raised tunnel floor and stomp the still folded beetle; under the plate leave the ghost and run
 * through the gate, up the stair to the flag. `noGhost` jumps over the lamp and stands before the gate.
 */
export function farBankPlan(o: { echoAt?: number; noGhost?: boolean } = {}): Move[] {
  return [
    ...(o.noGhost === true
      ? [jump(1, { hold: 8 })]
      : [runTo(C.lamp2.col * TILE + 12, 1, false)]),
    runTo((C.tunnelFirst - 2) * TILE, 1, false),
    ontoBeetle(),
    ...(o.noGhost === true ? [] : room2Gate({ echoAt: o.echoAt })),
    climbStairs,
  ]
}

/** Step 2's clean way: the crossing, then the far bank. */
export function room2Plan(o: { highAtoB?: boolean; echoAt?: number; noGhost?: boolean } = {}): Move[] {
  return [...crossingPlan({ highAtoB: o.highAtoB }), ...farBankPlan(o)]
}

/** Down from the ghost in the niche to the chamber's floor: off its left end, for the lintel is on the right. */
export const downToFloor: Move = (s) => {
  const p = s.player
  if (!p.grounded) return key(p.vx < 0 ? 1 : 0)
  return p.y + p.h >= C.tunnelFloorRow * TILE ? null : key(-1)
}

/** Under the plate: jump, leave the ghost at it, get down to the floor and run through the gate. */
export const room2Gate = (o: { echoAt?: number; atX?: number } = {}): Move[] => [
  settle(o.atX ?? (C.plate2.col + C.plate2.tiles / 2) * TILE - 6),
  jump(0, { echoAt: o.echoAt ?? 20, hold: 30 }),
  downToFloor,
  runTo((C.gate2.col + 1) * TILE, 1, true),
]

/**
 * From anywhere right of the far-bank lamp back to it: through the beetle's tunnel (jumping the raised step and
 * the folded beetle) and left onto the bank, where the lamp stands at col 121. The ghost is gone, so the lamp
 * burns again and the beetle folds: a wasted ghost costs a few steps, never the crossing.
 */
export const room2Back = (): Move[] => [
  (s) => {
    const p = s.player
    if (p.x <= C.lamp2.col * TILE + 12) return null
    const step = p.grounded && Math.abs(p.vx) < 0.1 && p.x > C.tunnelFirst * TILE
    return key(-1, step || p.vy < 0, step)
  },
  runTo(C.lamp2.col * TILE + 8, -1, false),
]

/** Run right up the four-tile stair to 2b's deck: jump whenever a step stops him. */
export const climbStairs: Move = (() => {
  let blocked = 0
  let hold = 0
  return (s) => {
    if (hold > 0) {
      hold -= 1
      return key(1, true)
    }
    const p = s.player
    if (p.grounded && Math.abs(p.vx) < 0.1) {
      blocked += 1
      if (blocked > 2) {
        blocked = 0
        hold = 8
        return key(1, true, true)
      }
    } else blocked = 0
    return key(1)
  }
})()

export interface Room2Result {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly lamp: 'home' | 'carried' | 'out'
  readonly coins: readonly boolean[]
}

/** Play rooms 0, 1b and step 2 in one run; grown leaves the test room's own midpoint growth. */
export function clearRoom2(o: { grown?: boolean; highAtoB?: boolean } = {}): Room2Result {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  if (o.grown !== true) {
    // The full 268-wide map's midpoint flag is step 4's, so Pip is small here and keeps his speed.
    // This 130-wide test room's midpoint is 1b's flag at 82, so the tier is set back by hand.
    sim.power = 'small'
    const p = createPlayer(sim.player.x, sim.player.y + sim.player.h - SMALL_H, SMALL_H)
    p.grounded = sim.player.grounded
    p.vx = sim.player.vx
    sim.player = p
  }
  const frames = play(sim, room2Plan(o), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 4, deaths: sim.deaths, frames, lamp: sim.lampGhost, coins: sim.relicCoins.coins.map((c) => c.collected) }
}

/**
 * Step 3's way: touch the lamp at col 132, run to the jump point with the run key held, jump and
 * leave the ghost 8 to 36 f after the jump (it moves at Pip's sprint speed, stops at the wall), ride
 * it across the 16-tile pit, spring onto the wall top 2 to 38 f after it bumps the wall, run to the
 * flag. `jumpX` is 2, 5 or 12 tiles before the pit edge (2208, 2160, 2048).
 */
export const PIT3 = C.pit3First * TILE
/** The three run-ups: 12, 5 and 2 tiles before the pit edge. */
export const JUMP3 = [PIT3 - 12 * TILE, PIT3 - 5 * TILE, PIT3 - 2 * TILE] as const
export const WALL3 = C.wall3First * TILE - 32
export const GOAL3 = C.checkpoint3.col * TILE + 8

export function room3Plan(o: { jumpX?: number; echoAt?: number; slow?: boolean; springDelay?: number } = {}): Move[] {
  return [
    runTo(C.lamp3.col * TILE + 28, 1, false),
    runTo(o.jumpX ?? JUMP3[2], 1, true),
    jump(1, { sprint: true, echoAt: o.echoAt ?? 14, echoNoSprint: o.slow === true, hold: 30 }),
    rideUntilGhostX(WALL3),
    wait(o.springDelay ?? 2),
    jump(1, { sprint: true, hold: 30 }),
    runTo(GOAL3, 1, true),
  ]
}

/**
 * Step 2b's way: jump the hole in the deck, stand still over the lift (the Chaser comes along below
 * and stands on it), wait until it has sunk with him, walk back to the hole and drop into the lane,
 * run right, jump the open shaft, touch the lamp, stand at the lane's end under the exit ledge, jump
 * and leave the ghost at the top (a static step), jump onto it and spring right onto the ledge.
 */
export function room2bPlan(o: { echoAt?: number; dropEarly?: boolean; hesitate?: number } = {}): Move[] {
  const waitLift: Move = (s) => (s.cargo.cargo[2]!.y >= C.lift.row * TILE + C.lift.tiles * TILE - 1 ? null : key(0))
  const hes = o.hesitate ?? 0
  if (o.dropEarly === true) {
    // Walk straight into the hole while the Chaser is still up, then run on along the lane.
    return [runTo(C.holeFirst * TILE + 18, 1, false), wait(30), runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true)]
  }
  return [
    runTo(C.holeFirst * TILE - 2, 1, false),
    jump(1, { hold: 10 }),
    settle(C.shaftFirst * TILE + 12),
    ...(hes > 0 ? [wait(hes)] : []),
    waitLift,
    runTo(C.holeFirst * TILE + 23, -1, false),
    wait(20 + (hes > 0 ? hes : 0)),
    runTo(C.shaftFirst * TILE - 23, 1, true),
    jump(1, { sprint: true, hold: 12 }),
    runTo(C.exitLedgeFirst * TILE - 42, 1, true),
    settle(C.exitLedgeFirst * TILE - 42),
    ...(hes > 0 ? [wait(hes)] : []),
    jump(0, { hold: 30, echoAt: o.echoAt ?? 14 }),
    wait(20),
    jump(0, { hold: 30 }),
    jump(1, { hold: 30 }),
    runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true),
  ]
}

/** Set Pip's tier by hand, keeping his feet and speed (the full map's midpoint is step 4's). */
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

/** Enter room 5 (step 3) through rooms 0, 1b, the crossing, the far bank and 2b. */
export const toRoom3 = entered((grown) => {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  if (grown) {
    forceTier(sim, true)
  } else {
    // The midpoint flag of the joined map is 2b's start flag at (143,16): a small Pip is grown from
    // there, so he steps off its tile and is set small again by hand.
    play(sim, [runTo(C.exitLedgeLast * TILE + 4, 1, false)], { cap: 60 })
    forceTier(sim, false)
  }
  return sim
})

/** Enter room 4 (step 2b) through rooms 0, 1b, the crossing and the far bank. */
export const toRoom2b = entered((grown) => {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})
export const chasers = (sim: SimState) => sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser')
/** Step 4's Chaser, awake in the ride and in the throw. */
export const chaser4 = (sim: SimState) => chasers(sim).find((e) => e.chaserRoom === 6)!

/**
 * Enter room `room` through the real step: 0 spawn, 1 after step 1, 2 after 1b (the crossing), 3 on the far
 * bank, 4 after step 2 (2b), 5 after 2b (step 3), 6 after step 3 (the ride), 7 on the island (the throw).
 */
export function enterRoom(room: number, grown: boolean): SimState {
  return (entries[room] ??= entered((g) => playTo(room, g)))(grown)
}
const entries: ((grown: boolean) => SimState)[] = []

function playTo(room: number, grown: boolean): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (room >= 1) play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  if (room >= 2) play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  if (room >= 2) forceTier(sim, grown)
  if (room >= 3) play(sim, crossingPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  if (room >= 3) forceTier(sim, grown)
  if (room >= 4) play(sim, farBankPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  if (room >= 4) forceTier(sim, grown)
  if (room >= 5) play(sim, room2bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  if (room >= 5) forceTier(sim, grown)
  if (room >= 6) play(sim, room3Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
  if (room >= 6) forceTier(sim, grown)
  if (room >= 7) play(sim, room4Plan(), { cap: 3000, stop: (s) => onIsland(s) || s.deaths > 0 })
  if (room >= 7) forceTier(sim, grown)
  return sim
}

/**
 * Step 4's ride (room 5): take the shoulder lamp, run to the pit with the run key and leave the ghost in the
 * jump (it moves at sprint speed and carries Pip over the pit and the lane). The island's flag ends the ride:
 * the ghost fades as he passes it and he comes down on the island.
 */
export function room4Plan(o: { echoAt?: number; slow?: boolean } = {}): Move[] {
  const echoAt = o.echoAt ?? 20
  return [
    runTo(C.lamp4a.col * TILE + 12, 1, false),
    runTo(C.pit4First * TILE - 24, 1, true),
    jump(1, { sprint: true, echoAt, echoNoSprint: o.slow === true, hold: 30 }),
    (s) => (onIsland(s) ? null : key(0)),
  ]
}

/** Pip stands on the island and its flag is his: the ride is over and the throw begins. */
export const onIsland = (s: SimState): boolean =>
  s.echoRoom >= 7 && s.player.grounded && s.player.y + s.player.h === C.islandTopRow * TILE

/** Hold left and the run key off an edge, then steer back right under it until he lands. */
export const dropOffLeft = (): Move => {
  let fell = false
  return (s) => {
    if (!fell) {
      if (!s.player.grounded) fell = true
      return key(-1, false, false, true)
    }
    return s.player.grounded ? null : key(1)
  }
}

/**
 * Jump left, leave the ghost `echoAt` frames after the jump and steer back onto the island. The ghost flies as
 * fast as he does, so he may come down on it: then he jumps off it, back to the right.
 */
export const throwLeft = (echoAt: number, runKey = true): Move => {
  const left = C.islandFirst * TILE
  let at = 0
  let airborne = false
  let back = 0
  return (s) => {
    const p = s.player
    if (airborne && p.grounded) {
      if (p.y + p.h === C.islandTopRow * TILE) return null
      back = 9
    }
    if (!p.grounded) airborne = true
    if (back > 0) {
      back -= 1
      return key(1, true, back === 8, true)
    }
    const stop = p.x + (Math.sign(p.vx) * (p.vx * p.vx)) / (2 * 0.09)
    const dir = at <= echoAt ? -1 : stop < left + 14 ? 1 : stop > left + 34 ? -1 : 0
    const input = key(dir, at < 20, at === 0, runKey, at === echoAt)
    at += 1
    return input
  }
}

/**
 * Step 4's throw (room 6), from the island's flag: walk left into the island's lamp, jump and leave the ghost
 * moving left (the Chaser storms after it, away from the exit), come back down on the island, drop off its left
 * edge into the lane, run right under the island, hop up the exit step and run to the flag. `wrong` plays the
 * page's wrong ideas instead: the ghost left standing over the island, thrown right, or not left at all.
 */
export function room5Plan(o: { echoAt?: number; runKey?: boolean; waitFirst?: number; wrong?: 'stand' | 'right' | 'none' } = {}): Move[] {
  const leave: Move =
    o.wrong === 'stand'
      ? jump(0, { hold: 20, echoAt: 12 })
      : o.wrong === 'right'
        ? jump(1, { sprint: true, hold: 20, echoAt: 8 })
        : o.wrong === 'none'
          ? wait(1)
          : throwLeft(o.echoAt ?? 10, o.runKey ?? true)
  return [
    wait(o.waitFirst ?? 0),
    runTo(C.lamp4b.col * TILE + 12, -1, false),
    leave,
    dropOffLeft(),
    runTo(C.wall4 * TILE - 20, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.goal4.col * TILE + 8, 1, true),
  ]
}
