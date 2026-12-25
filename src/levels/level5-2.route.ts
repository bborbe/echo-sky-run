/**
 * Level 5-2's scripted routes. Minute Hand waits for a Royal Chaser to stand on a plate, rides two moving containers,
 * holds a hanging plate with a borrowed ghost, sinks a lift under the Chaser and throws its last ghost to draw him
 * off the exit, so the general rightward autopilot cannot play it. Its routes are the room's own scripted player
 * (`test/test-5-2-player.ts`): one plan per room that reads the live sim every frame and gives back the next frame's
 * keys, driven through the real `stepSim`.
 *
 * `runLevel52Route` goes for the goal alone; it is the clear the medals, the preview and the tools read.
 * `runLevel52CoinRoute` takes all three Relic Coins in one run. `runLevel52FastRoute` is the expert's line: the run key
 * held through every walk and jump it can be held through, taking the first safe frame of each window.
 */

import type { AutopilotDriver } from '../autopilot-driver.ts'
import { stepSim, type SimInput, type SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import { cloneSim } from '../toolkit/reachability.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_5_2_ROWS, LEVEL_5_2_SECTION_BOUNDS, LEVEL_META } from './level5-2.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import {
  cargoX,
  climbStairs,
  crossingPlan,
  downToFloor,
  dropOffLeft,
  jump,
  key,
  onIsland,
  rideCargoUntil,
  rideToCargoMiddle,
  rideUntilGhostX,
  room2Gate,
  room3Plan,
  room4Plan,
  room5Plan,
  runTo,
  settle,
  throwLeft,
  wait,
  waitCargo,
  type Move,
} from './test/test-5-2-player.ts'
import { ROOM_5_2_COLS as C } from './test/test-5-2.level.ts'

/** The keys of one frame after another, each decided from the sim as it stands when it is asked for. */
export type Script<Result = void> = Generator<SimInput, Result, void>

/** The keys of a plan of moves, one after the other, until `stop` holds or nothing has been left to do for 400 frames. */
function* follow(sim: SimState, plan: readonly Move[], stop: (s: SimState) => boolean, cap = 5000): Script {
  let i = 0
  let at = 0
  for (let f = 0; f < cap; f++) {
    let input: SimInput | null = i < plan.length ? plan[i]!(sim, at) : key(0)
    while (input === null && i < plan.length) {
      i++
      at = 0
      input = i < plan.length ? plan[i]!(sim, 0) : key(0)
    }
    yield input as SimInput
    at++
    if (stop(sim) || sim.deaths > 0 || sim.goalReached) break
    if (i >= plan.length && at > 400) break
  }
}

/** Hold the run key on a move's own keys, except on an Echo press (the ghost's speed is the press frame's). */
const spr = (move: Move): Move => (sim: SimState, f: number): SimInput | null => {
  const input = move(sim, f)
  if (input === null) return null
  return input.echoPressed || !(input.left || input.right || input.jump) ? input : { ...input, sprint: true }
}

/** The dock's edge before the crossing's pit: where Pip waits for container A. */
const DOCK_EDGE = (C.dockLast + 1) * TILE - 16
/** Where container A stands at its far end: there the two containers meet, one tile apart. */
const A_FAR = (C.containerA.col + 6) * TILE
/** Where container B stands at home, next to the far bank. */
const B_HOME = C.containerB.col * TILE

/**
 * The fast route's plans: the careful plans with the run key held wherever it can be held and the earliest safe frame
 * taken at each window. The crossing's crate walk and every settle are left as the careful route has them: their
 * braking is measured for a walk, and the run key carries a landing off a crate.
 */
function fastRoom0(): Move[] {
  return [runTo(90, 1, true), spr(settle(216)), jump(0, { echoAt: 12, hold: 1 }), runTo(700, 1, true)]
}

function fastCrossing(): Move[] {
  return [
    settle(DOCK_EDGE),
    waitCargo(0, (x) => x <= C.containerA.col * TILE + 0.01),
    jump(1, { sprint: true, hold: 12 }),
    rideToCargoMiddle(0, 48),
    // Off A twenty px before its far end, at a full sprint jump: the two crates are still closing and he lands on B.
    rideCargoUntil(0, (x) => x >= A_FAR - 20),
    jump(1, { hold: 30, sprint: true }),
    // Off B while it is still 68 px short of home: sprint to 50 px from B's (moving) left edge and jump, and the
    // far bank arrives under him as B docks — a shorter run than riding B home and hopping the one-tile gap.
    rideCargoUntil(1, (x) => x >= B_HOME - 68),
    (s) => (s.player.x >= cargoX(s, 1) + 50 ? null : key(1, false, false, true)),
    jump(1, { sprint: true, hold: 8 }),
    runTo(C.checkpoint2a.col * TILE - 12, 1, true),
  ]
}

/**
 * The slow ghost carries Pip to the post, and he steps off its right end into the lane: no jump from a moving ghost
 * above a pit (a blind take-off whose landing the view did not show, and a fall with nothing below it to see).
 */
function stepOffGhost(x: number): Move {
  let phase = 0
  return (s: SimState): SimInput | null => {
    const p = s.player
    const e = s.field.echoes[0]
    if (phase === 0) {
      if (e === undefined) return key(0)
      phase = 1
    }
    if (phase === 1) {
      if (e === undefined) return key(0)
      if (!p.grounded) return key(0)
      if (e.x >= x) {
        phase = 2
        return key(1, false, false, true)
      }
      // Walk to the ghost's right end and stand there while it carries him on.
      return p.x < e.x + 19 ? key(1, false, false, true) : key(0)
    }
    if (phase === 2 && !p.grounded) phase = 3
    if (phase === 3 && p.grounded) return null
    return key(1, false, false, true)
  }
}

/** 1b: the slow ghost, then off its end at the post, the lane, the exit step and the flag. */
function room1b(echoAt: number, dirTo: number, offAt: number): Move[] {
  return [
    runTo(660, 1, true),
    jump(1, { sprint: true, echoAt, echoNoSprint: true, dirTo, hold: 30 }),
    stepOffGhost(offAt),
    runTo(1040, 1, true),
    jump(1, { sprint: true, hold: 2 }),
    runTo(1320, 1, true),
  ]
}

/** The careful 1b: the room's own jump and slow ghost, stepping off at the post. */
function carefulRoom1b(): Move[] {
  return room1b(10, 11, 840)
}

/** 1b with the slow ghost left a little earlier and Pip steering right a few frames longer: he lands on it further on. */
function fastRoom1b(): Move[] {
  return room1b(8, 14, 840)
}

/**
 * The room's own beetle hop, but jumping only on a frame where the stomp works with the jump press up to three
 * frames late (the toolkit's jitter tolerance): the room's player picks the first frame it works, which a late
 * press misses by a few px and the beetle's side is hit.
 */
function carefulOntoBeetle(): Move {
  let start = -1
  let hold = 0
  const input = (f: number, h: number, pressAt: number): SimInput => key(1, f < h, f === pressAt)
  const stompsAt = (s: SimState, h: number, delay: number): boolean => {
    const c = cloneSim(s)
    for (let f = 0; f < 70; f++) {
      stepSim(c, input(f, h, delay))
      if (c.power !== s.power || c.deaths !== s.deaths) return false
      if (c.enemies.enemies.every((e) => e.kind !== 'royal-beetle' || e.dead)) return true
    }
    return false
  }
  return (s, f) => {
    if (start < 0) {
      const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && !e.dead)
      if (b === undefined) {
        start = f
        hold = 4
      } else if (s.player.vx !== 0 || s.player.x < C.tunnelFirst * TILE - 13) return key(1)
      else {
        hold = [4, 7, 10].find((h) => [0, 1, 2, 3].every((d) => stompsAt(s, h, d))) ?? 0
        if (hold === 0) return key(0)
        start = f
      }
    }
    if (f - start < 10) return input(f - start, hold, 0)
    return s.player.grounded && s.player.y + s.player.h >= C.tunnelFloorRow * TILE ? null : key(1)
  }
}

/** The careful far bank: the room's own plan, with the beetle hop that holds for a jump pressed up to 3 frames late. */
function carefulFarBank(): Move[] {
  return [
    runTo(C.lamp2.col * TILE + 12, 1, false),
    runTo((C.tunnelFirst - 2) * TILE, 1, false),
    carefulOntoBeetle(),
    ...room2Gate({ echoAt: 28 }),
    climbStairs,
  ]
}

/** The careful 2b: the room's own plan, stopping under the exit ledge with one settle (no sprint overshoot and walk back). */
function carefulRoom2b(): Move[] {
  const waitLift: Move = (s) => (s.cargo.cargo[2]!.y >= C.lift.row * TILE + C.lift.tiles * TILE - 1 ? null : key(0))
  return [
    runTo(C.holeFirst * TILE - 2, 1, false),
    jump(1, { hold: 10 }),
    settle(C.shaftFirst * TILE + 12),
    waitLift,
    runTo(C.holeFirst * TILE + 23, -1, false),
    wait(20),
    runTo(C.shaftFirst * TILE - 23, 1, true),
    jump(1, { sprint: true, hold: 12 }),
    settle(C.exitLedgeFirst * TILE - 42),
    jump(0, { hold: 30, echoAt: 14 }),
    wait(20),
    jump(0, { hold: 30 }),
    jump(1, { hold: 30 }),
    runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true),
  ]
}

/** Hop onto the tunnel's raised floor, then hop over the folded beetle into the chamber without waiting for him. */
function overBeetle(): Move {
  let start = -1
  return (s: SimState, f: number): SimInput | null => {
    const p = s.player
    if (p.grounded && p.x >= C.chamberFirst * TILE + 8) return null
    if (start >= 0) return key(1, f - start < 1, false, true)
    const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle')
    if (b === undefined) return key(1, false, false, true)
    const dx = b.x - (p.x + 12)
    if (p.grounded && dx > 0 && dx < 10) {
      start = f
      return key(1, true, true, true)
    }
    return key(1, false, false, true)
  }
}

function fastFarBank(): Move[] {
  return [
    // Four frames' wait: the Royal Beetle is then walking back toward the tunnel's mouth, and the hop over him lands at
    // the chamber's first tiles rather than past the plate.
    wait(4),
    runTo(C.lamp2.col * TILE + 12, 1, true),
    runTo((C.tunnelFirst - 1) * TILE + 4, 1, true),
    jump(1, { hold: 8, sprint: true }),
    overBeetle(),
    // Off the landing straight into the jump: the ghost is left in the air at the plate, flies on to the lintel and
    // holds the gate, and Pip lands beside the gate.
    jump(1, { sprint: true, echoAt: 16, hold: 30 }),
    downToFloor,
    runTo((C.gate2.col + 1) * TILE, 1, true),
    // One sprint jump from the chamber's floor up the four-tile stair and onto the deck.
    jump(1, { sprint: true, hold: 20 }),
    runTo(C.checkpoint2b.col * TILE + 20, 1, true),
  ]
}

function fastRoom2b(): Move[] {
  const waitLift: Move = (s) => (s.cargo.cargo[2]!.y >= C.lift.row * TILE + C.lift.tiles * TILE - 1 ? null : key(0))
  return [
    runTo(C.holeFirst * TILE - 2, 1, true),
    jump(1, { sprint: true, hold: 10 }),
    spr(settle(C.shaftFirst * TILE + 12)),
    waitLift,
    runTo(C.holeFirst * TILE + 23, -1, true),
    runTo(C.shaftFirst * TILE - 23, 1, true),
    jump(1, { sprint: true, hold: 12 }),
    spr(settle(C.exitLedgeFirst * TILE - 42)),
    // The ghost is left at the top of the jump (its apex) and he springs straight from it onto the ledge.
    jump(0, { hold: 30, echoAt: 26 }),
    jump(1, { hold: 30, sprint: true }),
    runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true),
  ]
}

function fastRoom3(): Move[] {
  return [
    runTo(C.lamp3.col * TILE + 28, 1, true),
    runTo(C.pit3First * TILE - 2 * TILE, 1, true),
    jump(1, { sprint: true, echoAt: 10, hold: 30 }),
    rideUntilGhostX(C.wall3First * TILE - 32),
    wait(2),
    jump(1, { sprint: true, hold: 30 }),
    runTo(C.checkpoint3.col * TILE + 8, 1, true),
  ]
}

function fastRoom4(): Move[] {
  return [
    runTo(C.lamp4a.col * TILE + 12, 1, true),
    runTo(C.pit4First * TILE - 24, 1, true),
    jump(1, { sprint: true, echoAt: 10, hold: 30 }),
    (s) => (onIsland(s) ? null : key(0)),
  ]
}

function fastThrow(): Move[] {
  return [
    runTo(C.lamp4b.col * TILE + 12, -1, true),
    throwLeft(10, true),
    spr(dropOffLeft()),
    runTo(C.wall4 * TILE - 20, 1, true),
    jump(1, { hold: 10, sprint: true }),
    runTo(C.goal4.col * TILE + 8, 1, true),
  ]
}

const past = (room: number) => (s: SimState): boolean => s.echoRoom > room || s.deaths > 0

/** The careful room 0: the room's own plan, its ghost left in a short hop (the ghost stays where it is left). */
function carefulRoom0(): Move[] {
  return [runTo(90, 1, false), settle(226), jump(0, { echoAt: 8, hold: 1 }), runTo(700, 1, true)]
}

/** Room 0 with the Relic Coin 8 rows up taken first: the ghost is left as a step, then it comes home for the gate. */
function room0CoinPlan(): Move[] {
  return [
    settle(82),
    jump(0, { echoAt: 12, hold: 30 }),
    wait(20),
    jump(0, { hold: 30 }),
    // He stands on the lamp while the Echo is out: when it fades the ghost comes home and is his again.
    (s) => (s.lampGhost === 'carried' ? null : key(0)),
    // The ghost is his again: leave it over the plate and run through the gate.
    runTo(90, 1, false),
    settle(226),
    jump(0, { echoAt: 8, hold: 30 }),
    runTo(700, 1, true),
  ]
}

/** The throw with the lane's Relic Coin taken: off the island's left edge, left to the coin, then right to the exit. */
function throwCoinPlan(echoAt: number, runKey: boolean): Move[] {
  return [
    runTo(C.lamp4b.col * TILE + 12, -1, false),
    throwLeft(echoAt, runKey),
    (() => {
      let fell = false
      return (s: SimState): SimInput | null => {
        if (!fell) {
          if (!s.player.grounded) fell = true
          return key(-1, false, false, true)
        }
        if (!s.player.grounded) return key(1)
        // In the lane: left to the coin at col 251, then right. A walk, not a sprint: the Chaser waits at the
        // lane's left end (col 248), and a sprint's braking slides into him.
        return s.player.x <= (C.coin4.col + 0.5) * TILE ? null : key(-1)
      }
    })(),
    runTo(C.wall4 * TILE - 20, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.goal4.col * TILE + 8, 1, true),
  ]
}

/** Options of one run of the level's scripted player. */
export interface Level52Options {
  /** Take all three Relic Coins on the way. */
  readonly coins?: boolean
  /** Hold the run key through every walk and jump it can be held through. */
  readonly fast?: boolean
}

/** From the spawn to the goal: every room's plan in order. */
function* wholeLevel(sim: SimState, o: Level52Options): Script {
  const fast = o.fast === true
  const coins = o.coins === true
  yield* follow(sim, fast ? fastRoom0() : coins ? room0CoinPlan() : carefulRoom0(), past(0))
  yield* follow(sim, fast ? fastRoom1b() : carefulRoom1b(), past(1))
  yield* follow(sim, fast ? fastCrossing() : crossingPlan({ highAtoB: coins }), past(2))
  yield* follow(sim, fast ? fastFarBank() : carefulFarBank(), past(3))
  yield* follow(sim, fast ? fastRoom2b() : carefulRoom2b(), past(4))
  yield* follow(sim, fast ? fastRoom3() : room3Plan(), past(5))
  yield* follow(sim, fast ? fastRoom4() : room4Plan(), (s) => onIsland(s) || s.deaths > 0)
  yield* follow(sim, fast ? fastThrow() : coins ? throwCoinPlan(10, true) : room5Plan(), (s) => s.goalReached || s.deaths > 0)
}

/** The fast route's measured clear, in frames. */
export const LEVEL_5_2_FAST_FRAMES = 2430

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_5_2_PROFILE: LevelToolkitProfile = {
  id: '5-2',
  rows: LEVEL_5_2_ROWS,
  // The level's first Echo is the one left over room 0's plate.
  echoAtX: 226,
  sectionBounds: LEVEL_5_2_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function level52Driver(options: Level52Options): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      script ??= wholeLevel(sim, options)
      const next = script.next()
      const input = next.done === true ? key(0) : next.value
      if (input.echoPressed) echoes += 1
      return input
    },
    reset(): void {
      script = null
      echoes = 0
    },
    get echoPlaced(): boolean {
      return echoes > 0
    },
    get echoesPlaced(): number {
      return echoes
    },
  }
}

/** A stateful driver for one careful run to the goal: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel52RouteDriver(): AutopilotDriver {
  return level52Driver({})
}

/** A stateful driver for one fast run. */
export function createLevel52FastRouteDriver(): AutopilotDriver {
  return level52Driver({ fast: true })
}

/** A stateful driver for one all-coins run. */
export function createLevel52CoinDriver(): AutopilotDriver {
  return level52Driver({ coins: true })
}

/** Play 5-2 to the goal through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel52Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level52Driver({}), { rows: LEVEL_5_2_ROWS, rules: LEVEL_5_2_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-2 with all three Relic Coins in one run. */
export function runLevel52CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level52Driver({ coins: true }), { rows: LEVEL_5_2_ROWS, rules: LEVEL_5_2_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-2 along the expert's line: the run key held, the first safe frame of each window. */
export function runLevel52FastRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level52Driver({ fast: true }), { rows: LEVEL_5_2_ROWS, rules: LEVEL_5_2_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level52RouteInputs(rows: readonly string[] = LEVEL_5_2_ROWS): SimInput[] {
  return driverRouteInputs(level52Driver({}), rows, LEVEL_5_2_PROFILE.rules)
}
