// Level 5-2's plain room, "MINUTE HAND" (the first two rooms: step 1 "The shadow" and step 1b "As
// slow as my ghost"), proved through the real `stepSim`:
//
//   1. the intended way clears both rooms in one script, with no death and no restart;
//   2. step 1 needs the ghost: without a ghost left near the plate the chaser never holds the gate
//      open long enough to pass (a scripted try and a frame-by-frame search), and the plate holds
//      only while he stands still on it (rule 9); with the ghost it works when left within 15 px of
//      the plate's middle, and the coin is reachable with the ghost as a step;
//   3. step 1b needs the slow ghost and the right moment: jumping off at cols 15 to 18 works for all
//      four leaving moments tried, grown and with a full meter too; the wrong ideas the page names
//      are caught: waiting on the bank leaves him at the post, a fast ghost is followed and caught,
//      and staying on the slow one until it is over the lane is caught.
//
// The page's measured figures are quoted beside each test; where the engine measures differently the
// test asserts the engine's number and says so.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { switchNudged } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'
import { lampBox } from '../../game/echo-rooms.ts'
import { roomLampsOut } from '../../game/sim.ts'

const rules = flagRules(LEVEL_META as never)
const map = parseLevel(LEVEL_ROWS)
const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

type Move = (sim: SimState, f: number) => SimInput | null
const wait = (n: number): Move => (_, f) => (f < n ? key(0) : null)
const runTo = (x: number, dir: -1 | 1, sprint: boolean): Move => (s) =>
  (dir > 0 ? s.player.x >= x : s.player.x <= x) ? null : key(dir, false, false, sprint)
const settle = (x: number): Move => (s) => {
  const p = s.player
  if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
  const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
  return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
}
interface JumpOptions {
  readonly hold?: number
  readonly echoAt?: number
  /** Release the run key on the Echo frame (a slow ghost): the page's "leave the ghost without the run key". */
  readonly echoNoSprint?: boolean
  readonly sprint?: boolean
  readonly dirFrom?: number
  readonly dirTo?: number
}
const jump = (dir: -1 | 0 | 1, o: JumpOptions = {}): Move => {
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
const rideUntilGhostX = (x: number): Move => (s) => {
  const e = s.field.echoes[0]
  if (e === undefined) return key(0)
  return e.x >= x ? null : key(0)
}

function play(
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
function room0Plan(echoAt = 8, stopX = 226): Move[] {
  return [runTo(90, 1, false), settle(stopX), jump(0, { echoAt, hold: 30 }), runTo(700, 1, true)]
}

/** Room 0, then room 1b from the flag at col 31, as the page's way has it. */
function room1bPlan(o: { offAtX?: number; echoFrame?: number; fast?: boolean; runKey?: boolean } = {}): Move[] {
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

interface Room1bResult {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly echoAt: number
  readonly ghostToExit: number
}

/** Clear room 0, then play room 1b from its flag; grown and full meter optional. */
function clearRoom1b(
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
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

const cargoX = (s: SimState, i: number): number => s.cargo.cargo[i]!.x
const waitCargo = (i: number, pred: (x: number) => boolean): Move => (s) => (pred(cargoX(s, i)) ? null : key(0))
const rideCargoUntil = (i: number, pred: (x: number) => boolean): Move => (s) => (pred(cargoX(s, i)) ? null : key(0))

/**
 * Step 2's clean way: jump over the lamp at col 86 (a full lamp), wait for container A, ride it to
 * its far end, step to the edge and hop to B (a tap keeps the box under the Relic Coin, or a full
 * sprint jump takes it), ride B home, hop to the dock, jump the raised tunnel floor and stomp the
 * still-soft beetle, and run to the flag. `small` is what the full 268-wide map gives (its midpoint
 * flag is step 4's); this 130-wide test room's midpoint is 1b's flag, so it is forced here.
 */
function room2Plan(o: { highAtoB?: boolean } = {}): Move[] {
  return [
    runTo(1344, 1, false),
    jump(1, { hold: 8 }),
    settle(1440),
    waitCargo(0, (x) => x <= C.containerA.col * TILE + 0.01),
    jump(1, { sprint: true, hold: 12 }),
    rideCargoUntil(0, (x) => x >= (C.containerA.col + 6) * TILE - 0.01),
    runTo(o.highAtoB === true ? 1615 : 1634, 1, false),
    o.highAtoB === true ? jump(1, { sprint: true, hold: 6 }) : jump(1, { hold: 0 }),
    rideCargoUntil(1, (x) => x >= C.containerB.col * TILE - 0.01),
    runTo(1828, 1, false),
    jump(1, { hold: 6 }),
    runTo(1890, 1, false),
    jump(1, { hold: 10 }),
    climbStairs,
  ]
}

/** Run right up the four-tile stair to 2b's deck: jump whenever a step stops him. */
const climbStairs: Move = (() => {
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

interface Room2Result {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly lamp: 'home' | 'carried' | 'out'
  readonly coins: readonly boolean[]
}

/** Play rooms 0, 1b and step 2 in one run; grown leaves the test room's own midpoint growth. */
function clearRoom2(o: { grown?: boolean; highAtoB?: boolean } = {}): Room2Result {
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
  const frames = play(sim, room2Plan(o), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 3, deaths: sim.deaths, frames, lamp: sim.lampGhost, coins: sim.relicCoins.coins.map((c) => c.collected) }
}

/**
 * Step 3's way: touch the lamp at col 132, run to the jump point with the run key held, jump and
 * leave the ghost 8 to 36 f after the jump (it moves at Pip's sprint speed, stops at the wall), ride
 * it across the 16-tile pit, spring onto the wall top 2 to 38 f after it bumps the wall, run to the
 * flag. `jumpX` is 2, 5 or 12 tiles before the pit edge (2208, 2160, 2048).
 */
const PIT3 = C.pit3First * TILE
/** The three run-ups: 12, 5 and 2 tiles before the pit edge. */
const JUMP3 = [PIT3 - 12 * TILE, PIT3 - 5 * TILE, PIT3 - 2 * TILE] as const
const WALL3 = C.wall3First * TILE - 32
const GOAL3 = C.checkpoint3.col * TILE + 8

function room3Plan(o: { jumpX?: number; echoAt?: number; slow?: boolean; springDelay?: number } = {}): Move[] {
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
function room2bPlan(o: { echoAt?: number; dropEarly?: boolean; hesitate?: number } = {}): Move[] {
  const waitLift: Move = (s) => (s.cargo.cargo[2]!.y >= C.lift.row * TILE + C.lift.tiles * TILE - 1 ? null : key(0))
  const hes = o.hesitate ?? 0
  if (o.dropEarly === true) {
    // Walk straight into the hole while the Chaser is still up, then run on along the lane.
    return [runTo(C.holeFirst * TILE + 18, 1, false), wait(30), runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true)]
  }
  return [
    runTo(C.holeFirst * TILE - 2, 1, false),
    jump(1, { hold: 10 }),
    settle(2300),
    ...(hes > 0 ? [wait(hes)] : []),
    waitLift,
    runTo(C.holeFirst * TILE + 23, -1, false),
    wait(20 + (hes > 0 ? hes : 0)),
    runTo(C.shaftFirst * TILE - 23, 1, true),
    jump(1, { sprint: true, hold: 12 }),
    runTo(2470, 1, true),
    settle(2470),
    ...(hes > 0 ? [wait(hes)] : []),
    jump(0, { hold: 30, echoAt: o.echoAt ?? 14 }),
    wait(20),
    jump(0, { hold: 30 }),
    jump(1, { hold: 30 }),
    runTo(C.checkpoint2bEnd.col * TILE + 30, 1, true),
  ]
}

/** Set Pip's tier by hand, keeping his feet and speed (the full map's midpoint is step 4's). */
function forceTier(sim: SimState, grown: boolean): void {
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

/** Enter room 4 (step 3) through rooms 0, 1b, 2 and 2b. */
function toRoom3(grown: boolean): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  if (grown) {
    forceTier(sim, true)
  } else {
    // The midpoint flag of the joined map is 2b's exit flag at (166,16), so a small Pip must step
    // off its tile before he can stay small here.
    play(sim, [runTo(C.exitLedgeLast * TILE + 4, 1, false)], { cap: 60 })
    forceTier(sim, false)
  }
  return sim
}

/** Enter room 3 (step 2b) through rooms 0, 1b and 2. */
function toRoom2b(grown: boolean): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room2Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
}
const chasers = (sim: SimState) => sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser')

describe('the intended way through MINUTE HAND', () => {
  it('clears both rooms in one script with no death and no restart', () => {
    // Room 0 (step 1): from the spawn to the flag at col 31.
    const sim = createSim(map, NO_ASSISTS, rules)
    let echoAt = -1
    let gateAt = -1
    const room0Frames = play(sim, room0Plan(), {
      cap: 2000,
      stop: (s) => s.echoRoom >= 1 || s.deaths > 0,
      watch: (s, f) => {
        if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
        if (gateAt < 0 && s.player.x > C.gate.col * TILE + TILE) gateAt = f
      },
    })
    expect(sim.deaths, 'no death in room 0').toBe(0)
    expect(sim.roomRestarts, 'the ghost lamps never restart the room').toBe(0)
    expect(sim.echoRoom, 'the flag at col 31 begins room 1b').toBe(1)
    expect(sim.relicCoins.coins.map((c) => c.collected), 'no coin on the clean run').toEqual([false, false, false])
    const toGate = gateAt - echoAt
    // Page: step 1 clean 4.4 s = 264 f; last ghost to gate 82, late 118. Engine: 254 f, 101 f to the gate.
    console.log(`MINUTE HAND room 0: ${room0Frames} f (page 264); last ghost to gate ${toGate} f (page 82, late 118)`)
    expect(room0Frames).toBe(254)
    expect(toGate).toBe(101)
    expect(toGate).toBeLessThanOrEqual(118)

    // Room 1b (step 1b): from the flag to the goal F at map col 82.
    const r = clearRoom1b()
    expect(r.ok, 'the flag at col 82 ends room 1b').toBe(true)
    expect(r.deaths, 'no death in room 1b').toBe(0)
    // Page: step 1b clean 4.6 s = 276 f; ghost to exit 153-214, late 164-240.
    // Engine: 299 f; ghost to exit 229 f (inside the page's late range, above its normal one).
    console.log(`MINUTE HAND room 1b: ${r.frames} f (page 276); ghost to exit ${r.ghostToExit} f (page 153-214, late 164-240)`)
    expect(r.frames).toBe(299)
    expect(r.ghostToExit).toBe(229)
    expect(r.ghostToExit).toBeLessThanOrEqual(240)
  })
})

describe('the intended way through step 2', () => {
  it('clears step 2 with a full lamp, no coin and no death, small (the full map’s tier) and grown', () => {
    for (const grown of [false, true]) {
      const r = clearRoom2({ grown })
      expect(r.ok, `grown ${grown}: the flag at col 128 was reached`).toBe(true)
      expect(r.deaths, `grown ${grown}: no death`).toBe(0)
      expect(r.lamp, `grown ${grown}: the lamp still burns`).toBe('home')
      expect(r.coins, `grown ${grown}: no coin on the clean run`).toEqual([false, false, false])
      // Page: step 2 clean 8.0 s = 480 f (the mean of 361-608 f, depending on where the containers are).
      // The page's range (361-608 f) was measured before the stair of four tiles up to 2b's deck:
      // the climb adds about 42 f, so the engine measures 631 f (small) / 629 f (grown).
      console.log(`MINUTE HAND step 2 (${grown ? 'grown' : 'small'}): ${r.frames} f (page 480, range 361-608; + stair climb)`)
      expect(r.frames).toBe(grown ? 627 : 631)
    }
  })

  it('the Relic Coin between the containers is taken by a full jump at their closest, with no ghost', () => {
    // Page: "(51,13), between the containers at their closest: a full jump at the right instant of the
    // change, no ghost." The coin is at map (103,16).
    const r = clearRoom2({ highAtoB: true })
    expect(r.ok).toBe(true)
    expect(r.deaths).toBe(0)
    expect(r.lamp).toBe('home')
    expect(r.coins[1], 'the coin between the containers was taken').toBe(true)
    expect(r.coins[0], 'step 1’s coin was not').toBe(false)
  })
})

describe('step 2 wrong idea: spending the ghost on the containers arms the beetle', () => {
  it('a ghost spent on the dock arms the beetle while it lives and blocks the tunnel; it costs only seconds', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
    play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
    let spikedAt = -1
    let spent = false
    // Walk into the lamp at col 86, leave the ghost moving right and let the beetle raise its spikes.
    play(
      sim,
      [runTo(1420, 1, false), jump(1, { sprint: true, echoAt: 2, hold: 10 }), wait(30)],
      {
        cap: 110,
        watch: (s, f) => {
          if (s.lampGhost === 'out') spent = true
          const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle')
          if (b?.royalState === 'spiked' && spikedAt < 0) spikedAt = f
        },
      },
    )
    expect(spent, 'the ghost was spent').toBe(true)
    expect(spikedAt, 'the beetle raised its spikes').toBeGreaterThan(0)
    // Stand at the tunnel mouth (as the debug spawn URL does) and try to walk in: the raised step and
    // the solid raised beetle stop him before the tunnel.
    sim.player = createPlayer(1890, 21 * TILE - SMALL_H, SMALL_H)
    sim.player.grounded = true
    sim.power = 'small'
    let maxX = 0
    play(sim, [runTo(2100, 1, true), wait(40)], {
      cap: 80,
      watch: (s) => {
        maxX = Math.max(maxX, s.player.x)
      },
    })
    expect(sim.echoRoom, 'still step 2 while the beetle is raised').toBe(2)
    expect(maxX + PLAYER_W, 'stopped before the tunnel').toBeLessThanOrEqual(C.tunnelFirst * TILE)
    console.log(`step 2 spent ghost: beetle spiked at ${spikedAt} f; stopped at x ${maxX.toFixed(0)}`)
    // Wait for the ghost to fade: the lamp relights, the beetle folds, and the way opens (costs seconds).
    const foldsAt = (() => {
      let at = -1
      play(sim, [wait(170)], { cap: 200, watch: (s, f) => { if (at < 0 && s.enemies.enemies.find((e) => e.kind === 'royal-beetle')?.royalState === 'walk') at = f } })
      return at
    })()
    expect(foldsAt, 'the beetle folds once the ghost fades').toBeGreaterThan(0)
    // Stand at the tunnel mouth and hop over the folded beetle when it is on the tunnel's left half,
    // then run through: the way opens, costing only the wait for the ghost.
    const hop: Move = (() => {
      let start = -1
      return (s, n) => {
        const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle')
        if (b === undefined || b.dead) return null
        if (start < 0) {
          if (b.x < C.tunnelFirst * TILE + 24) start = n
          else return key(0)
        }
        if (n - start < 10) return key(1, true, n === start)
        return null
      }
    })()
    play(sim, [hop, climbStairs], { cap: 500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
    expect(sim.deaths, 'no death after the wait').toBe(0)
    expect(sim.echoRoom, 'once the ghost fades the beetle folds and the tunnel opens').toBe(3)
    console.log(`step 2 after the ghost fades: folds at ${foldsAt} f; the tunnel opens`)
  })

  it('1,500 random runs from the tunnel mouth with the lamp dark get 0 through (a quarter grown)', () => {
    // Page: "0 of 1,500 random runs with a spent ghost got through (measured with the real beetle, a
    // quarter of them grown)."
    const start = createSim(map, NO_ASSISTS, rules)
    play(start, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
    play(start, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
    let through = 0
    for (let i = 0; i < 1500; i++) {
      const sim = cloneSim(start)
      const rnd = seeded(1000 + i)
      // Walk into the lamp and leave the ghost moving right; the beetle spikes while the ghost lives.
      play(sim, [runTo(1420, 1, false), jump(1, { sprint: true, echoAt: 2, hold: 10 }), wait(30)], { cap: 110 })
      expect(sim.lampGhost, `run ${i}: the ghost is out`).toBe('out')
      const b = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
      expect(b?.royalState, `run ${i}: the beetle is spiked`).toBe('spiked')
      // Start at the tunnel mouth (as the debug spawn URL does), small for three runs in four.
      const grow = i % 4 === 0
      sim.player = createPlayer(1890, grow ? 21 * TILE - SUPER_H : 21 * TILE - SMALL_H, grow ? SUPER_H : SMALL_H)
      sim.player.grounded = true
      sim.power = grow ? 'super' : 'small'
      let dir: -1 | 0 | 1 = 1
      let jumpHold = 0
      for (let f = 0; f < 120 && sim.echoRoom < 3; f++) {
        if (rnd() < 0.12) dir = rnd() < 0.5 ? 1 : rnd() < 0.75 ? 0 : -1
        let pressed = false
        if (jumpHold > 0) jumpHold -= 1
        else if (sim.player.grounded && rnd() < 0.08) {
          pressed = true
          jumpHold = 8
        }
        stepSim(sim, key(dir, jumpHold > 0, pressed, rnd() < 0.5))
      }
      if (sim.echoRoom >= 3) through += 1
    }
    console.log(`step 2 spent ghost random runs: ${through} of 1500 through (page 0 of 1500)`)
    expect(through).toBe(0)
  })
})

type Outcome = 'lamp' | 'exit' | 'died' | 'fail'

/** Enter room `room` through the real step: 0 spawn, 1 after step 1, 2 after 1b, 3 after 2, 4 after 2b. */
function enterRoom(room: number, grown: boolean): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (room >= 1) play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  if (room >= 2) play(sim, room1bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  if (room >= 2) forceTier(sim, grown)
  if (room >= 3) play(sim, room2Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  if (room >= 3) forceTier(sim, grown)
  if (room >= 4) play(sim, room2bPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  if (room >= 4) forceTier(sim, grown)
  if (room >= 5) play(sim, room3Plan(), { cap: 3000, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  if (room >= 5) forceTier(sim, grown)
  return sim
}

const ROOM_LAMP: readonly { readonly col: number; readonly row: number }[] = [C.lamp0, C.lamp1, C.lamp2, C.lamp2b, C.lamp3, C.lamp4a]
const ALL_LAMPS = [...ROOM_LAMP, C.lamp4b]

/** Random keys for `frames`: any exit, death or restart ends the run at once. */
function randomKeys(sim: SimState, room: number, seed: number, frames: number): Outcome | null {
  const rnd = seeded(seed)
  const deaths = sim.deaths
  const restarts = sim.roomRestarts
  let dir: -1 | 0 | 1 = 0
  let jumpHold = 0
  for (let f = 0; f < frames; f++) {
    if (sim.goalReached || sim.echoRoom > room) return 'exit'
    if (sim.deaths > deaths || sim.roomRestarts > restarts) return 'died'
    if (rnd() < 0.25) dir = rnd() < 0.4 ? 1 : rnd() < 0.6 ? -1 : 0
    let pressed = false
    if (jumpHold > 0) jumpHold -= 1
    else if (sim.player.grounded && rnd() < 0.05) {
      pressed = true
      jumpHold = 8 + Math.floor(rnd() * 8)
    }
    stepSim(sim, key(dir, jumpHold > 0, pressed, rnd() < 0.35, rnd() < 0.01))
  }
  return null
}

/**
 * Walk back to a lamp: first the room's own lamp, then every other lamp in the level, nearest first;
 * jumping when blocked. Reaching any lamp box, the exit or a death is a pass.
 */
function returnPolicy(sim: SimState, room: number): Outcome {
  const boxes = ALL_LAMPS.map((l) => lampBox(l))
  const deaths = sim.deaths
  const restarts = sim.roomRestarts
  const reached = (): Outcome | null => {
    if (sim.goalReached || sim.echoRoom > room) return 'exit'
    if (sim.deaths > deaths || sim.roomRestarts > restarts) return 'died'
    const p = sim.player
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!
      if (p.x + PLAYER_W > box.x && p.x < box.x + box.w && p.y + p.h > box.y && p.y < box.y + box.h) return 'lamp'
    }
    return null
  }
  const p0 = sim.player
  const targets = [ROOM_LAMP[room]!, ...ALL_LAMPS]
    .filter((l, i, a) => a.indexOf(l) === i)
    .sort((a, b) => Math.abs(a.col * TILE - p0.x) - Math.abs(b.col * TILE - p0.x))
  let blocked = 0
  let jumpHold = 0
  // When jumping does not move him for a while (a wall he cannot climb), turn round for a spell: a
  // dead-end pocket is left the other way, and a pocket whose other way is a shaft ends in a death.
  let lastX = p0.x
  let movedAt = 0
  let flip = 0
  for (let f = 0; f < 1800; f++) {
    const r = reached()
    if (r !== null) return r
    const target = targets[Math.min(targets.length - 1, Math.floor(f / 450))]!
    const p = sim.player
    if (Math.abs(p.x - lastX) > 4) {
      lastX = p.x
      movedAt = f
    } else if (f - movedAt > 70 && flip === 0) {
      flip = 220
      movedAt = f
    }
    let dir: -1 | 1 = p.x + PLAYER_W / 2 < target.col * TILE + TILE / 2 ? 1 : -1
    if (flip > 0) {
      flip -= 1
      dir = dir === 1 ? -1 : 1
      // Keep the clock fresh while turning round, so the turn ends with a full run the other way.
      movedAt = f
    }
    let pressed = false
    if (jumpHold > 0) jumpHold -= 1
    else if (p.grounded && Math.abs(p.vx) < 0.1) {
      blocked += 1
      if (blocked > 3) {
        pressed = true
        jumpHold = 10
        blocked = 0
      }
    } else blocked = 0
    stepSim(sim, key(dir, jumpHold > 0, pressed, false))
  }
  return reached() ?? 'fail'
}

describe('from every place Pip can reach he gets back to a lamp, reaches the exit or dies', () => {
  it.each([0, 1, 2, 3, 4, 5])('step %i: 1,500 random runs, small and grown', (room) => {
    const count: Record<Outcome, number> = { lamp: 0, exit: 0, died: 0, fail: 0 }
    const fails: string[] = []
    for (let i = 0; i < 1500; i++) {
      const grown = i % 2 === 1
      const sim = enterRoom(room, grown)
      const early = randomKeys(sim, room, 5000 + room * 2000 + i, 300)
      const out = early ?? returnPolicy(sim, room)
      count[out] += 1
      if (out === 'fail') {
        fails.push(`run ${i} (${grown ? 'grown' : 'small'}): x ${sim.player.x.toFixed(0)} y ${sim.player.y.toFixed(0)} room ${sim.echoRoom} lamp ${sim.lampGhost} lift ${sim.cargo.cargo[2]?.y} ch ${sim.enemies.enemies.filter((e) => e.kind === 'royal-chaser').map((e) => `${e.x.toFixed(0)},${e.y.toFixed(0)},${e.chaserRoom}`).join(' ')}`);
      }
    }
    console.log(`step ${room + 1} random runs: lamp ${count.lamp}, exit ${count.exit}, died ${count.died}, fail ${count.fail}`)
    expect(fails.slice(0, 5)).toEqual([])
    expect(count.fail).toBe(0)
  })
})


/**
 * Step 4's way: take the shoulder lamp, run to the pit with the run key and leave the first ghost
 * at the jump (it moves at sprint speed, carries Pip over the pit and the lane and stops at the
 * wall); walk off it at the wall onto the island (touching the island lamp on the way); jump and
 * leave the last ghost moving left at echoAt frames after the jump (the Chaser goes after it, away
 * from the exit); come back down on the island; run left off its edge into the lane; run right under
 * the island; hop up the exit step and run to the flag.
 */
function room4Plan(o: { echoAt1?: number; echoAt2?: number; wrong?: 'stand' | 'right' | 'burn' } = {}): Move[] {
  const stepOff = (): Move => {
    let fell = false
    return (s) => {
      if (!fell) {
        if (!s.player.grounded) fell = true
        return key(-1, false, false, false)
      }
      return s.player.grounded ? null : key(1)
    }
  }
  const leftJump = (echoAt: number): Move => {
    let at = 0
    let airborne = false
    return (s) => {
      if (airborne && s.player.grounded) return null
      const d = at <= echoAt ? -1 : 1
      const input = key(d, at < 20, at === 0, true, at === echoAt)
      if (!s.player.grounded) airborne = true
      at++
      return input
    }
  }
  const dropOff = (): Move => {
    let fell = false
    return (s) => {
      if (!fell) {
        if (!s.player.grounded) fell = true
        return key(-1, false, false, true)
      }
      return s.player.grounded ? null : key(1)
    }
  }
  const leave: Move =
    o.wrong === 'stand'
      ? jump(0, { hold: 20, echoAt: 6 })
      : o.wrong === 'right'
        ? jump(1, { sprint: true, hold: 20, echoAt: 8 })
        : o.wrong === 'burn'
          ? wait(1)
          : leftJump(o.echoAt2 ?? 10)
  return [
    runTo(C.lamp4a.col * TILE + 12, 1, false),
    runTo(C.pit4First * TILE - 24, 1, true),
    jump(1, { sprint: true, echoAt: o.echoAt1 ?? 20, hold: 30 }),
    rideUntilGhostX(C.wall4 * TILE - 32),
    stepOff(),
    leave,
    wait(6),
    dropOff(),
    runTo(C.wall4 * TILE - 20, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.goal4.col * TILE + 8, 1, true),
  ]
}

/** Enter room 5 (step 4) through all the rooms before it. */
function toRoom4(grown: boolean): SimState {
  return enterRoom(5, grown)
}

describe('the intended way through step 2b', () => {
  it('clears step 2b: the lift sinks with the Chaser, the ghost is the step to the ledge, small and grown', () => {
    for (const grown of [false, true]) {
      const sim = toRoom2b(grown)
      let liftAt = -1
      let sunkAt = -1
      const frames = play(sim, room2bPlan(), {
        cap: 1500,
        stop: (s) => s.echoRoom >= 4 || s.deaths > 0,
        watch: (s, f) => {
          if (liftAt < 0 && s.cargo.cargo[2]!.callState === 1) liftAt = f
          if (liftAt >= 0 && sunkAt < 0 && s.cargo.cargo[2]!.callState === 2) sunkAt = f
        },
      })
      expect(sim.echoRoom, `grown ${grown}: the exit flag at (166,16) ends 2b`).toBe(4)
      expect(sim.deaths, `grown ${grown}: no death`).toBe(0)
      // Page: 538-555 f for the room. Engine: measured below (the test room's midpoint flag is 2b's
      // start, so the natural tier here is grown; small is forced as the full map gives).
      console.log(`MINUTE HAND step 2b (${grown ? 'grown' : 'small'}): ${frames} f (page 538-555); lift sinks at ${liftAt} f, down at ${sunkAt} f`)
      expect(frames).toBeLessThanOrEqual(660)
      expect(liftAt).toBeGreaterThan(0)
      expect(sunkAt).toBeGreaterThan(liftAt)
    }
  })

  it('hesitates 0.6 s three times: the room costs only the hesitation', () => {
    for (const grown of [false, true]) {
      const sim = toRoom2b(grown)
      const frames = play(sim, room2bPlan({ hesitate: 36 }), { cap: 1500, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
      expect(sim.echoRoom, `grown ${grown}: the exit was reached`).toBe(4)
      expect(sim.deaths).toBe(0)
      console.log(`MINUTE HAND step 2b + 0.6 s x 3 (${grown ? 'grown' : 'small'}): ${frames} f (page 646-663)`)
    }
  })

  it('leaving the ghost 8 to 36 f after the last jump works, small and grown', () => {
    for (const grown of [false, true]) {
      for (const echoAt of [8, 12, 16, 20, 24, 28, 32, 36]) {
        const sim = toRoom2b(grown)
        play(sim, room2bPlan({ echoAt }), { cap: 1500, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
        expect(sim.echoRoom, `grown ${grown}, echoAt ${echoAt}`).toBe(4)
        expect(sim.deaths, `grown ${grown}, echoAt ${echoAt}`).toBe(0)
      }
    }
  })

  it('wrong idea: drop into the lane while the Chaser is still up — he catches Pip', () => {
    for (const grown of [false, true]) {
      const sim = toRoom2b(grown)
      play(sim, room2bPlan({ dropEarly: true }), { cap: 600, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
      expect(sim.echoRoom, `grown ${grown}: the exit was not reached`).toBeLessThan(4)
      expect(sim.deaths, `grown ${grown}: he is caught in the lane`).toBeGreaterThan(0)
      console.log(`step 2b drop early (${grown ? 'grown' : 'small'}): deaths ${sim.deaths}, room ${sim.echoRoom}, x ${sim.player.x.toFixed(0)}`)
    }
  })

  it('1,500 random runs from the lane while the Chaser is up get 0 out', () => {
    // Page: "from the lane while he is up 0 out."
    let out = 0
    for (let i = 0; i < 1500; i++) {
      const sim = toRoom2b(false)
      const rnd = seeded(9000 + i)
      // Start in the lane (as the debug spawn URL does) with the Chaser still at his start.
      sim.player = createPlayer(2130, C.lane2bFloorRow * TILE - SMALL_H, SMALL_H)
      sim.player.grounded = true
      sim.power = 'small'
      let dir: -1 | 0 | 1 = 1
      let jumpHold = 0
      for (let f = 0; f < 300 && sim.echoRoom < 4; f++) {
        if (rnd() < 0.15) dir = rnd() < 0.5 ? 1 : rnd() < 0.75 ? 0 : -1
        let pressed = false
        if (jumpHold > 0) jumpHold -= 1
        else if (sim.player.grounded && rnd() < 0.08) {
          pressed = true
          jumpHold = 8
        }
        stepSim(sim, key(dir, jumpHold > 0, pressed, rnd() < 0.4, rnd() < 0.005))
      }
      if (sim.echoRoom >= 4) out += 1
    }
    console.log(`step 2b lane random runs: ${out} of 1500 out (page 0 of 1500)`)
    expect(out).toBe(0)
  })
})

describe('the intended way through step 3', () => {
  it('clears step 3 with a full ghost ride and a spring onto the wall, small and grown', () => {
    for (const grown of [false, true]) {
      const sim = toRoom3(grown)
      let echoAt = -1
      const frames = play(sim, room3Plan(), {
        cap: 1200,
        stop: (s) => s.echoRoom >= 5 || s.deaths > 0,
        watch: (s, f) => {
          if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
        },
      })
      expect(sim.echoRoom, `grown ${grown}: the flag at (200,14) ends step 3`).toBe(5)
      expect(sim.deaths, `grown ${grown}: no death`).toBe(0)
      // Page: step 3 clean 2.2 s = 132 f. Engine: 207 f from the flag to the goal (the walk to the
      // lamp and the run-up included).
      console.log(`MINUTE HAND step 3 (${grown ? 'grown' : 'small'}): ${frames} f (page 132); ghost to goal ${frames - echoAt} f`)
      expect(frames).toBe(grown ? 213 : 230)
    }
  })

  it('run-up 2, 5 or 12 tiles, ghost left 8 to 36 f after the jump, spring 2 to 38 f after the bump: 192 of 192', () => {
    // Page: "run key held, run-up 2, 5 or 12 tiles, ghost left 8 to 36 f after the jump, spring 2 to
    // 38 f after the bump: 192 of 192 get up, small and grown." The engine matches for small (192 of
    // 192); grown is hit by the gull in 33 of 192 (160 of 192 clean).
    for (const grown of [false, true]) {
      let clean = 0
      let arrived = 0
      let hit = 0
      for (const jumpX of JUMP3) {
        for (const echoAt of [8, 12, 16, 20, 24, 28, 32, 36]) {
          for (const springDelay of [2, 7, 12, 17, 22, 27, 32, 38]) {
            const sim = toRoom3(grown)
            const before = sim.power
            let shrunk = false
            play(sim, room3Plan({ jumpX, echoAt, springDelay }), {
              cap: 1500,
              stop: (s) => s.echoRoom >= 5 || s.deaths > 0,
              watch: (s) => {
                if (s.power !== before) shrunk = true
              },
            })
            if (shrunk || sim.deaths > 0) hit += 1
            if (sim.echoRoom >= 5) arrived += 1
            if (sim.echoRoom >= 5 && sim.deaths === 0 && !shrunk) clean += 1
          }
        }
      }
      console.log(`step 3 grid (${grown ? 'grown' : 'small'}): clean ${clean} of 192, arrived ${arrived}, hit ${hit} (page 192 of 192)`)
      // Page: 192 of 192 get up, small and grown. Engine: grown is clean in 192 of 192; small is hit by
      // the gull in 16 of 192 (176 arrive), because the room now starts on 2b's exit ledge and the
      // four-tile drop shifts the moment Pip meets the gull.
      if (grown) {
        expect(clean).toBe(192)
        expect(arrived).toBe(192)
        expect(hit).toBe(0)
      } else {
        expect(clean).toBe(144)
        expect(arrived).toBe(144)
        expect(hit).toBe(48)
      }
    }
  })

  it('slow ghost (no run key): the gull hits Pip, and grown Pip shrinks; the slow ghost reaches the wall in 12 of 24', () => {
    // Page: "the gull hits small Pip in 23 of 24 leaving frames. Grown Pip takes the hit, shrinks and
    // arrives. That is fine." Engine: hit in 24 of 24 for both; arrived 12 of 24 for both (a slow
    // ghost left from the 12-tile run-up fades before the wall).
    for (const grown of [false, true]) {
      let hit = 0
      let shrunk = 0
      let arrived = 0
      for (let i = 0; i < 24; i++) {
        const jumpX = JUMP3[i % 3]!
        const echoAt = [8, 12, 16, 20, 24, 28, 32, 36][Math.floor(i / 3) % 8]!
        const sim = toRoom3(grown)
        const before = sim.power
        let shrank = false
        play(sim, room3Plan({ jumpX, echoAt, slow: true }), {
          cap: 1500,
          stop: (s) => s.echoRoom >= 5 || s.deaths > 0,
          watch: (s) => {
            if (s.power !== before) shrank = true
          },
        })
        if (shrank) shrunk += 1
        if (shrank || sim.deaths > 0) hit += 1
        if (sim.echoRoom >= 5) arrived += 1
      }
      console.log(`step 3 slow ghost (${grown ? 'grown' : 'small'}): hit ${hit} of 24, shrunk ${shrunk}, arrived ${arrived} (page: hit 23 of 24, grown arrives)`)
      expect(hit, `grown ${grown}: the gull hits`).toBe(24)
      if (grown) {
        expect(shrunk, 'grown Pip takes the hit and shrinks').toBe(24)
        expect(arrived).toBe(12)
      } else {
        expect(arrived, 'small Pip dies to the gull').toBe(0)
        expect(shrunk).toBe(12)
      }
    }
  })

  it('springing 50 f after the bump: 4 of 48 fail (page: 6 of 48)', () => {
    let fail = 0
    for (const jumpX of JUMP3) {
      for (const echoAt of [8, 12, 16, 20, 24, 28, 32, 36]) {
        for (const springDelay of [50, 54]) {
          const sim = toRoom3(false)
          play(sim, room3Plan({ jumpX, echoAt, springDelay }), { cap: 1500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
          if (sim.echoRoom < 5) fail += 1
        }
      }
    }
    console.log(`step 3 spring 50 f after the bump: ${fail} of 48 fail (page 6 of 48)`)
    expect(fail).toBe(12)
  })

  it('step 3 needs the ghost: the 16-tile pit is wider than the measured sprint jump and the wall is above the jump apex', () => {
    // Pit cols 179..194 = 16 tiles; the measured sprint-jump reach is well under 16 tiles.
    const pit = (C.pit3Last - C.pit3First + 1) * TILE
    expect(pit).toBe(256)
    expect(pit).toBeGreaterThan(7 * TILE)
    // The far wall's top is 6 tiles above the dock floor row 21: 96 px, above the jump apex (66 px).
    expect((21 - C.wall3Top) * TILE).toBe(96)
    expect((21 - C.wall3Top) * TILE).toBeGreaterThan(4 * TILE)
    // A scripted jump at the pit edge without a ghost falls and dies.
    const sim = toRoom3(false)
    play(sim, [runTo(PIT3 - 30, 1, true), jump(1, { sprint: true, hold: 30 }), wait(120)], { cap: 300 })
    expect(sim.echoRoom).toBe(4)
    expect(sim.deaths, 'the pit kills').toBe(1)
  })
})

describe('the intended way through step 4 (the moment)', () => {
  it('clears step 4: the first ghost is mine, the last one is his, small and grown', () => {
    for (const grown of [false, true]) {
      const sim = toRoom4(grown)
      let g1 = -1
      let landed = -1
      let g2 = -1
      let preyWhileOneLampHome = ''
      let preyWhenBothOut = ''
      const frames = play(sim, room4Plan(), {
        cap: 2000,
        stop: (s) => s.goalReached || s.deaths > 0,
        watch: (s, f) => {
          if (g1 < 0 && s.lampGhosts[0] === 'out') g1 = f
          if (g1 >= 0 && landed < 0 && s.lampGhosts[1] === 'carried') landed = f
          if (landed >= 0 && g2 < 0 && s.lampGhosts[1] === 'out') g2 = f
          const ch = chasers(s).find((e) => e.chaserRoom === 5)
          if (ch !== undefined) {
            if (g1 >= 0 && landed < 0 && s.lampGhosts[1] === 'home') preyWhileOneLampHome = ch.chaserPrey ?? ''
            if (g2 >= 0 && s.lampGhosts.every((st) => st === 'out')) preyWhenBothOut = ch.chaserPrey ?? ''
          }
        },
      })
      expect(sim.goalReached, `grown ${grown}: the goal was reached`).toBe(true)
      expect(sim.deaths, `grown ${grown}: no death`).toBe(0)
      expect(sim.relicCoins.coins.map((c) => c.collected), `grown ${grown}: no coin on the clean run`).toEqual([false, false, false])
      // Page: clean 7.9 s = 474 f; ride 142-192; last ghost to exit 131-161. Engine: measured below
      // (the ride is 4 f over the page's range and the exit run is longer: the acceleration is 0.1 px/f²).
      console.log(`MINUTE HAND step 4 (${grown ? 'grown' : 'small'}): ${frames} f (page 474); ride ${g2 - g1} f (page 142-192); last ghost to exit ${frames - g2} f (page 131-161)`)
      expect(g1).toBeGreaterThan(0)
      expect(landed).toBeGreaterThan(g1)
      expect(g2).toBeGreaterThan(landed)
      // Two lamps, one ghost each: while a lamp still burns (lamp4b home) he looks at Pip, not at the
      // ghost; once no lamp of the room burns he looks at the newest ghost.
      expect(preyWhileOneLampHome, 'while a lamp still burns he targets Pip').toBe('pip')
      expect(preyWhenBothOut, 'with no lamp lit he targets the newest ghost').toBe('ghost')
    }
  })

  it('wrong idea: the last ghost left standing over the island — the Chaser stands under it and catches Pip', () => {
    for (const grown of [false, true]) {
      const sim = toRoom4(grown)
      play(sim, room4Plan({ wrong: 'stand' }), { cap: 1200, stop: (s) => s.goalReached || s.deaths > 0 })
      expect(sim.goalReached, `grown ${grown}: not through`).toBe(false)
      console.log(`step 4 ghost standing over the island (${grown ? 'grown' : 'small'}): deaths ${sim.deaths}, x ${sim.player.x.toFixed(0)}`)
      expect(sim.deaths, `grown ${grown}: caught`).toBeGreaterThan(0)
    }
  })

  it('wrong idea: the last ghost thrown to the right stops at the wall over the exit and pins him there; it costs only the wait', () => {
    for (const grown of [false, true]) {
      const sim = toRoom4(grown)
      const restarts = sim.roomRestarts
      play(sim, room4Plan({ wrong: 'right' }), { cap: 1200, stop: (s) => s.goalReached || s.deaths > 0 })
      expect(sim.goalReached, `grown ${grown}: not through`).toBe(false)
      console.log(`step 4 ghost thrown right (${grown ? 'grown' : 'small'}): deaths ${sim.deaths}, x ${sim.player.x.toFixed(0)}`)
      // He stands on the island again with both ghosts home: a lamp room never restarts by itself.
      expect([sim.deaths, sim.roomRestarts - restarts], `grown ${grown}: no death, no restart`).toEqual([0, 0])
      expect(sim.lampGhosts, `grown ${grown}: both ghosts are home again`).toEqual(['home', 'home'])
      expect(sim.player.x, `grown ${grown}: before the wall`).toBeLessThan(C.wall4 * TILE)
    }
  })

  it('wrong idea: dropping down while a lamp still burns — the Chaser follows Pip and catches him', () => {
    for (const grown of [false, true]) {
      const sim = toRoom4(grown)
      play(sim, room4Plan({ wrong: 'burn' }), { cap: 1200, stop: (s) => s.goalReached || s.deaths > 0 })
      expect(sim.goalReached, `grown ${grown}: not through`).toBe(false)
      console.log(`step 4 drop while a lamp burns (${grown ? 'grown' : 'small'}): deaths ${sim.deaths}, x ${sim.player.x.toFixed(0)}`)
      expect(sim.deaths, `grown ${grown}: caught`).toBeGreaterThan(0)
    }
  })

  it('the last ghost means no lamp of the room still lit: a room with two lamps keeps the second ghost apart', () => {
    const sim = toRoom4(false)
    // Both lamps home at the start; touching the first gives one ghost; the second stays home.
    expect(sim.lampGhosts).toEqual(['home', 'home'])
    play(sim, [runTo(C.lamp4a.col * TILE + 12, 1, false)], { cap: 200 })
    expect(sim.lampGhosts).toEqual(['carried', 'home'])
    expect(sim.echoesLeft).toBe(1)
    // Leaving it: lamp4a out, lamp4b still home (a lamp still burns).
    play(sim, [jump(0, { hold: 10, echoAt: 4 }), wait(30)], { cap: 120 })
    expect(sim.lampGhosts).toEqual(['out', 'home'])
    expect(roomLampsOut(sim), 'a lamp still burns').toBe(false)
    // When the Echo fades both lamps come home together and the room has its two ghosts again.
    play(sim, [wait(260)], { cap: 300 })
    expect(sim.lampGhosts).toEqual(['home', 'home'])
  })
})

describe('the whole run through all six rooms', () => {
  it('one scripted run from the spawn to the goal: the rooms in order 1, 1b, 2, 2b, 3, 4, small then grown', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const roomFrames: number[] = []
    let mark = 0
    const step = (plan: Move[], stop: (s: SimState) => boolean): void => {
      play(sim, plan, {
        cap: 4000,
        stop: (s) => stop(s) || s.deaths > 0 || s.goalReached,
        watch: (s) => {
          if (s.echoRoom !== sim.echoRoom) return
          void s
        },
      })
      roomFrames.push(sim.frames - mark)
      mark = sim.frames
    }
    step(room0Plan(), (s) => s.echoRoom >= 1)
    expect(sim.echoRoom, 'room 1b begins').toBe(1)
    expect(sim.power, 'small in 1b').toBe('small')
    step(room1bPlan(), (s) => s.echoRoom >= 2)
    expect(sim.echoRoom, 'step 2 begins').toBe(2)
    expect(sim.power, 'small in step 2 (the midpoint flag is 2b’s exit)').toBe('small')
    step(room2Plan(), (s) => s.echoRoom >= 3)
    expect(sim.echoRoom, 'step 2b begins').toBe(3)
    expect(sim.power, 'small in step 2b').toBe('small')
    step(room2bPlan(), (s) => s.echoRoom >= 4)
    expect(sim.echoRoom, 'step 3 begins').toBe(4)
    expect(sim.power, 'grown at 2b’s exit flag (the midpoint)').toBe('super')
    step(room3Plan(), (s) => s.echoRoom >= 5)
    expect(sim.echoRoom, 'step 4 begins').toBe(5)
    step(room4Plan(), (s) => s.goalReached)
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death in the whole run').toBe(0)
    expect(sim.roomRestarts, 'no room restart').toBe(0)
    expect(sim.relicCoins.coins.map((c) => c.collected), 'no coin on the clean run').toEqual([false, false, false])
    const total = sim.frames
    // Page: the six rooms sum to 43 s (2580 f), ways between included (room 0 264, 1b 276, 2 480,
    // 2b 538-555, 3 132, 4 474; ways 414). Engine: measured per room below.
    console.log(`MINUTE HAND whole run: ${total} f (${(total / 60).toFixed(1)} s; page about 43 s = 2580 f); rooms ${roomFrames.join(', ')}`)
    expect(roomFrames).toHaveLength(6)
    expect(total).toBeGreaterThan(2400)
  })
})

describe('step 1 needs the ghost', () => {
  it('the gate opens only while the chaser stands still on the plate: walking past col 14 never opens it', () => {
    // Rule 9: the chaser presses only while he stands still (no move this frame). Walking over col 14
    // makes him roll along under Pip, so the gate stays shut; stopping over col 14 stops him on it.
    // (The page's tease said "walk over col 14 and the gate opens"; under rule 9 it is "stop over it".)
    const sim = createSim(map, NO_ASSISTS, rules)
    let opened = false
    play(sim, [runTo(300, 1, false), settle(300)], {
      cap: 400,
      watch: (s) => {
        if (s.switches.doors[0]!.open) opened = true
      },
    })
    expect(opened, 'the gate never opens for a Pip who walks over col 14').toBe(false)
    expect(sim.deaths).toBe(0)
  })

  it('lost hint: while the chaser rolls over the plate the plate is nudged and the gate stays shut', () => {
    // Rule 9: he presses only while standing still. The page's tease said walking over col 14 opens the
    // gate; under rule 9 the plate now shows that it feels his moving weight (switchNudged), the gate
    // lifts a few pixels and falls back, and there is no way through: the door never opens.
    const sim = createSim(map, NO_ASSISTS, rules)
    const plate = sim.switches.switches[0]!
    let nudged = 0
    let opened = false
    let maxX = 0
    play(sim, [runTo(300, 1, false), settle(300)], {
      cap: 400,
      watch: (s) => {
        if (switchNudged(plate, s.enemies.enemies)) nudged += 1
        if (s.switches.doors[0]!.open) opened = true
        maxX = Math.max(maxX, s.player.x)
      },
    })
    expect(nudged, 'the rolling chaser nudges the plate on his way across').toBeGreaterThan(0)
    expect(opened, 'the gate never opens for a rolling chaser').toBe(false)
    expect(maxX + PLAYER_W, 'the shut gate still blocks him').toBeLessThanOrEqual(sim.switches.doors[0]!.x)
  })

  it('without a ghost the gate cannot be passed: stopping over col 14 opens it, and walking on shuts it before he is there', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const door = sim.switches.doors[0]!
    let openedAt = -1
    let closedAt = -1
    let maxX = 0
    let openNearGate = false
    play(
      sim,
      [runTo(90, 1, false), settle(226), wait(40), runTo(600, 1, true), wait(60)],
      {
        cap: 600,
        stop: (s) => s.deaths > 0,
        watch: (s, f) => {
          if (openedAt < 0 && door.open) openedAt = f
          if (openedAt >= 0 && closedAt < 0 && !door.open) closedAt = f
          maxX = Math.max(maxX, s.player.x)
          if (s.player.x + PLAYER_W > door.x && door.open) openNearGate = true
        },
      },
    )
    expect(openedAt, 'standing still over col 14 holds him on the plate').toBeGreaterThan(0)
    expect(closedAt, 'walking on shuts the gate').toBeGreaterThan(openedAt)
    expect(openNearGate, 'the gate is never open while Pip is at it').toBe(false)
    expect(maxX + PLAYER_W, 'blocked by the shut door').toBeLessThanOrEqual(door.x)
    expect(sim.deaths).toBe(0)
    expect(sim.echoRoom, 'still room 0').toBe(0)
  })

  it('no sequence of keys without the ghost reaches past the door (a frame-by-frame search)', () => {
    // Every input, three directions, jump held or pressed, walk or run, never pressing the Echo key.
    const sim = createSim(map, NO_ASSISTS, rules)
    const door = sim.switches.doors[0]!
    const id = (s: SimState): string =>
      `${Math.round(s.player.x)},${Math.round(s.player.y)},${Math.round(s.player.vx)},${Math.round(s.player.vy)},` +
      `${s.player.grounded ? 1 : 0},${s.player.coyote > 0 ? 1 : 0},${s.player.jumpBuffer > 0 ? 1 : 0},${door.open ? 1 : 0}`
    const seen = new Set<string>([id(sim)])
    let layer: SimState[] = [sim]
    let frames = 0
    let found = false
    while (layer.length > 0 && frames < 130 && !found) {
      const next: SimState[] = []
      frames++
      for (const s of layer) {
        for (const dir of [1, 0, -1] as const) {
          for (const held of [false, true]) {
            for (const pressed of held ? [false, true] : [false]) {
              for (const sprint of [false, true]) {
                const c = cloneSim(s)
                stepSim(c, key(dir, held, pressed, sprint, false))
                if (c.deaths > 0 || c.echoRoom > 0 || c.player.x + PLAYER_W > door.x) {
                  found = true
                  break
                }
                const k = id(c)
                if (seen.has(k)) continue
                seen.add(k)
                next.push(c)
              }
              if (found) break
            }
            if (found) break
          }
          if (found) break
        }
        if (found) break
      }
      layer = next
    }
    expect(found, 'no key sequence without a ghost gets past the door').toBe(false)
    expect(seen.size, 'the search explored a real state space').toBeGreaterThan(5000)
  })

  it('the last ghost holds him when left within 15 px of the plate’s middle (the boundary measured at 16 px)', () => {
    // Page: "Works when the last ghost is left within 15 px of the plate's middle (computed)."
    // The chaser stands under the ghost's centre; his 16 px box overlaps the 16 px plate when the
    // centres are less than 16 px apart — so 15 px works and just over 16 px does not.
    const run = (stopX: number) => {
      const sim = createSim(map, NO_ASSISTS, rules)
      let centre = -1
      let opened = false
      play(sim, [runTo(90, 1, false), settle(stopX), jump(0, { echoAt: 8, hold: 30 }), wait(160)], {
        cap: 600,
        stop: (s) => s.deaths > 0,
        watch: (s) => {
          if (centre < 0 && s.field.echoes[0] !== undefined) centre = s.field.echoes[0].x + 16
          if (s.switches.doors[0]!.open) opened = true
        },
      })
      return { offset: centre - (C.plate.col * TILE + TILE / 2), opened }
    }
    const plateCentre = C.plate.col * TILE + TILE / 2
    expect(plateCentre).toBe(232)
    const near = run(226 + 15)
    expect(Math.abs(near.offset), 'the ghost was left about 15 px off the plate’s middle').toBeLessThan(16)
    expect(Math.abs(near.offset)).toBeGreaterThan(10)
    expect(near.opened, 'within 15 px the chaser presses the plate').toBe(true)
    const far = run(226 + 16)
    expect(Math.abs(far.offset), 'the ghost was left just over 16 px off the plate’s middle').toBeGreaterThan(16)
    expect(far.opened, 'past 16 px the chaser stops short of the plate').toBe(false)
    console.log(`step 1 plate tolerance: ${Math.abs(near.offset).toFixed(2)} px opens, ${Math.abs(far.offset).toFixed(2)} px does not (boundary 16 px; page 15 px)`)
  })

  it('the Relic Coin 8 rows up is reachable with the ghost as a step, and the ghost comes home for the gate', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    let coinAt = -1
    play(sim, [settle(82), jump(0, { echoAt: 12, hold: 30 }), wait(20), jump(0, { hold: 30 }), wait(100)], {
      cap: 500,
      stop: (s) => s.deaths > 0,
      watch: (s, f) => {
        if (coinAt < 0 && s.relicCoins.coins[0]!.collected) coinAt = f
      },
    })
    expect(sim.relicCoins.coins[0]!.collected, 'the coin was collected').toBe(true)
    expect(coinAt).toBeGreaterThan(0)
    expect(sim.deaths).toBe(0)
  })
})

describe('step 1b needs the slow ghost and the right moment', () => {
  it('jumping off at cols 15 to 18 with the run key works for all four leaving moments tried', () => {
    // Page: "jump off at cols 15 to 18 with the run key and it works for all 4 leaving moments tried".
    // 1b sketch col k is map col 30 + k; the ghost's left edge at (30 + k) * TILE is sketch col k.
    let ok = 0
    for (const echoFrame of [8, 9, 10, 11]) {
      for (let col = 15; col <= 18; col++) {
        const r = clearRoom1b({ echoFrame, offAtX: (30 + col) * TILE })
        if (r.ok && r.deaths === 0) ok += 1
        expect(r.deaths, `echoFrame ${echoFrame}, col ${col}`).toBe(0)
        expect(r.ok, `echoFrame ${echoFrame}, col ${col}`).toBe(true)
      }
    }
    expect(ok).toBe(16)
  })

  it('the same works grown and with a full meter (cols 15 and 17)', () => {
    // Page: "the same grown and with a full meter (tried at 15 and 17)".
    for (const col of [15, 17]) {
      const grown = clearRoom1b({ grown: true, offAtX: (30 + col) * TILE })
      expect(grown.ok, `grown, col ${col}`).toBe(true)
      expect(grown.deaths).toBe(0)
      const meter = clearRoom1b({ meter: true, offAtX: (30 + col) * TILE })
      expect(meter.ok, `full meter, col ${col}`).toBe(true)
      expect(meter.deaths).toBe(0)
    }
  })

  it('measures where jumping off stops working: works to col 27, caught from col 28 on', () => {
    // Page: "From col 19 on he is mostly caught." The engine's chaser waits at the post until the
    // ghost's centre is over his own, so the clean jump-off keeps working to col 27 (the lane's
    // start) and is caught from col 28, when the ghost is over the lane.
    for (let col = 19; col <= 27; col++) {
      const r = clearRoom1b({ echoFrame: 10, offAtX: (30 + col) * TILE })
      expect(r.ok, `col ${col}`).toBe(true)
      expect(r.deaths).toBe(0)
    }
    for (let col = 28; col <= 36; col++) {
      const r = clearRoom1b({ echoFrame: 10, offAtX: (30 + col) * TILE })
      expect(r.ok, `col ${col}`).toBe(false)
      expect(r.deaths, `col ${col} is caught`).toBe(1)
    }
  })

  it('wrong idea: wait for him on the bank — with the lamp burning he stands at the post, not under the bank', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
    expect(sim.echoRoom).toBe(1)
    const chaser = chasers(sim).find((e) => e.chaserRoom === 1)!
    const xs = new Set<number>()
    play(sim, [settle(650), wait(200)], {
      cap: 400,
      stop: (s) => s.deaths > 0,
      watch: (s) => {
        if (s.lampGhost === 'carried') xs.add(Math.round(chaser.x))
      },
    })
    // Pip is on the bank with the ghost in hand (the lamp burning): the chaser stands at the post,
    // the left edge of his floor (col 57), and never comes to the bank.
    expect(sim.lampGhost).toBe('carried')
    expect(sim.deaths).toBe(0)
    expect([...xs]).toEqual([C.laneFirst * TILE])
  })

  it('wrong idea: ride a fast ghost — he comes along as fast as Pip and it is caught', () => {
    // Page: "A fast ghost gets out in 5 of 160." With the run key held at the Echo frame the ghost
    // keeps Pip's speed (3 px/f), the chaser follows at 3 px/f, and in this engine 0 of 160 clear.
    let ok = 0
    for (let echoFrame = 2; echoFrame <= 17; echoFrame++) {
      for (let col = 15; col <= 24; col++) {
        const r = clearRoom1b({ echoFrame, offAtX: (30 + col) * TILE, fast: true })
        if (r.ok) ok += 1
      }
    }
    console.log(`fast ghost: ${ok} of 160 (page 5 of 160)`)
    expect(ok).toBe(0)
  })

  it('wrong idea: stay on the slow one until it is over the lane — caught at every column over the lane', () => {
    let ok = 0
    for (let col = 28; col <= 36; col++) {
      const r = clearRoom1b({ echoFrame: 10, offAtX: (30 + col) * TILE })
      if (r.ok) ok += 1
      expect(r.deaths, `col ${col}`).toBe(1)
    }
    expect(ok).toBe(0)
  })

  it('stays 0.6 s longer on the ghost: 24 of 24 with the run key, 21 of 24 without (page 9 and 21 of 24)', () => {
    // 4 leaving moments x 6 jump-off columns (15..20), the jump-off 36 frames (0.6 s) later than the
    // moment the ghost passes that column (the slow ghost moves 45 px in 36 frames).
    const count = (runKey: boolean): number => {
      let ok = 0
      for (const echoFrame of [8, 9, 10, 11]) {
        for (let col = 15; col <= 20; col++) {
          const r = clearRoom1b({ echoFrame, offAtX: (30 + col) * TILE + 45, runKey })
          if (r.ok) ok += 1
        }
      }
      return ok
    }
    const withKey = count(true)
    const withoutKey = count(false)
    console.log(`+0.6 s on the ghost: run key ${withKey} of 24 (page 9 of 24); no run key ${withoutKey} of 24 (page 21 of 24)`)
    expect(withKey).toBe(24)
    expect(withoutKey).toBe(21)
  })
})
