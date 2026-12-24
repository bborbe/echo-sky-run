// Level 5-2's plain room, "MINUTE HAND" (all eight rooms: step 1 "The shadow", step 1b "As slow as
// my ghost", the crossing on the crates, the far bank with its lamp and its hanging plate, step 2b
// "The bait is me", step 3 "To the wall", and step 4's two rooms, the ride and the throw), proved
// through the real `stepSim`:
//
//   1. the intended way clears all eight rooms in one script, with no death and no restart;
//   2. step 1 needs the ghost: without a ghost left near the plate the chaser never holds the gate
//      open long enough to pass (a scripted try and a frame-by-frame search), and the plate holds
//      only while he stands still on it (rule 9); with the ghost it works when left within 15 px of
//      the plate's middle, and the coin is reachable with the ghost as a step;
//   3. step 1b needs the slow ghost and the right moment: jumping off at sketch cols 15 to 18 works
//      for all four leaving moments tried, grown and with a full meter too; the wrong ideas the page
//      names are caught: waiting on the bank leaves him at the post, a fast ghost is followed and
//      caught, and staying on the slow one until it is over the lane is caught;
//   4. the crossing (no lamp, no ghost) works from the crates' moments when the player waits for them
//      to meet; the far bank's hanging plate needs the ghost (a jump only brushes it, and a wasted
//      ghost costs only the walk back to the lamp on the bank, never the room); a ghost let go before
//      the tunnel raises the beetle and shuts it until the ghost fades; step 2b needs the lift and the
//      ghost as a step; step 3 the fast ghost and the spring onto the wall; step 4 the ride's ghost to
//      reach the island and the thrown ghost to draw the Chaser away from the exit, the Chaser after
//      the ghost in the ride too (the ride's ledge closes the easy way under the island; one
//      frame-exact shortcut is known and pinned below, 2338 f);
//   5. every room's random runs, and the whole run's scripted numbers, are asserted.
//
// The page's measured figures are quoted beside each test; where the engine measures differently the
// test asserts the engine's number and says so.

import { describe, expect, it } from 'vitest'
import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { PLAYER_W, SMALL_H, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { switchNudged } from '../../game/switches.ts'
import { ROOM_5_2_COLS as C } from './test-5-2.level.ts'
import { createLevel52FastRouteDriver } from '../level5-2.route.ts'
import { lampBox } from '../../game/echo-rooms.ts'
import {
  rules,
  map,
  key,
  type Move,
  wait,
  runTo,
  settle,
  jump,
  play,
  room0Plan,
  room1bPlan,
  clearRoom1b,
  seeded,
  crossingPlan,
  farBankPlan,
  room2Plan,
  climbStairs,
  clearRoom2,
  PIT3,
  JUMP3,
  room3Plan,
  room2bPlan,
  toRoom3,
  toRoom2b,
  chasers,
  enterRoom,
  room4Plan,
  room5Plan,
  room2Gate,
  room2Back,
  downToFloor,
  onIsland,
  chaser4,
  rideUntilGhostX,
} from './test-5-2-player.ts'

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

describe('the intended way through step 2: the crossing, then the far bank', () => {
  it('crosses the crates with no lamp and no ghost, then takes the far bank’s lamp, stomps the folded beetle, leaves the ghost at the plate and runs through the gate, small and grown', () => {
    for (const grown of [false, true]) {
      // The crossing (room 2, no lamp, no ghost): from 1b's flag to the far-bank flag at col 119.
      const sim = enterRoom(2, grown)
      const from = sim.frames
      play(sim, crossingPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
      const crossingFrames = sim.frames - from
      expect([sim.echoRoom, sim.deaths, sim.lampGhost], `crossing, grown ${grown}`).toEqual([3, 0, 'home'])
      // The far bank (room 3): from its flag through the lamp, the tunnel and the gate to 2b's flag.
      const from2 = sim.frames
      play(sim, farBankPlan(), { cap: 3000, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
      const farBankFrames = sim.frames - from2
      expect([sim.echoRoom, sim.deaths], `far bank, grown ${grown}`).toEqual([4, 0])
      console.log(`MINUTE HAND crossing (${grown ? 'grown' : 'small'}): ${crossingFrames} f; far bank: ${farBankFrames} f`)
      // The whole of step 2 in one plan, as clearRoom2 plays it.
      const r = clearRoom2({ grown })
      expect([r.ok, r.deaths], `grown ${grown}`).toEqual([true, 0])
      console.log(`MINUTE HAND step 2 (${grown ? 'grown' : 'small'}): ${r.frames} f`)
      expect(r.frames).toBeLessThan(1000)
    }
  })

  it('the crossing works from at least half of the crates’ moments when the player waits for them to meet, small and grown', () => {
    // The containers' clock is 346 f (2 x 128 f of travel at 0.75 px/f + 2 x 45 f standing still). The player waits on
    // the dock for container A, rides it to the meeting and jumps from the middle of the crate: every second frame of
    // the clock is tried.
    for (const grown of [false, true]) {
      let ok = 0
      let n = 0
      for (let late = 0; late < 346; late += 2) {
        const sim = enterRoom(2, grown)
        play(sim, [wait(late), ...crossingPlan()], { cap: 3000, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
        n += 1
        if (sim.echoRoom >= 3 && sim.deaths === 0) ok += 1
      }
      console.log(`crossing phases (${grown ? 'grown' : 'small'}): ${ok} of ${n} crates' moments get over`)
      expect(ok, `grown ${grown}`).toBeGreaterThanOrEqual(Math.ceil(n / 2))
    }
  })

  it('the Relic Coin between the containers is taken by a full jump at their closest', () => {
    const r = clearRoom2({ highAtoB: true })
    expect([r.ok, r.deaths, r.coins[1], r.coins[0]]).toEqual([true, 0, true, false])
  })
})

describe('step 2’s gate: only the ghost holds its plate', () => {
  const door = (s: SimState) => s.switches.doors.find((d) => d.x === C.gate2.col * TILE)!
  /** Pip in the chamber before the gate, the ghost still in his hand or never taken. */
  const inChamber = (grown: boolean, noGhost: boolean): SimState => {
    const sim = enterRoom(2, grown)
    play(sim, room2Plan({ noGhost }), {
      cap: 3000,
      stop: (s) => s.deaths > 0 || (s.player.grounded && s.player.x > C.chamberFirst * TILE + 8 && s.player.y + s.player.h === C.dock2Row * TILE),
    })
    expect([sim.deaths, sim.echoRoom, sim.lampGhost]).toEqual([0, 3, noGhost ? 'home' : 'carried'])
    return sim
  }

  it('hangs in the air: from the floor Pip never presses it, in a jump he only brushes it', () => {
    for (const grown of [false, true]) {
      const sim = inChamber(grown, true)
      let onFloor = 0
      let inJump = 0
      const watch = (s: SimState): void => {
        if (door(s).open && s.player.grounded) onFloor += 1
        if (door(s).open && !s.player.grounded) inJump += 1
      }
      play(sim, [settle(C.chamberFirst * TILE + 8), settle(C.gate2.col * TILE - 16), settle(C.plate2.col * TILE + 16), wait(60)], { cap: 900, watch })
      expect([onFloor, inJump], `grown ${grown}: walking and standing under it`).toEqual([0, 0])
      play(sim, [jump(0, { hold: 30 })], { cap: 100, watch })
      expect(inJump, `grown ${grown}: a jump brushes it`).toBeGreaterThan(5)
      expect(door(sim).open, 'and the gate is shut when he is down').toBe(false)
    }
  })

  it('no way through without the ghost: a jump from every place, at every speed, and 300 random runs', () => {
    for (const grown of [false, true]) {
      const start = inChamber(grown, true)
      let farthest = 0
      const watch = (s: SimState): void => {
        farthest = Math.max(farthest, s.player.x + PLAYER_W)
      }
      for (let x = C.chamberFirst * TILE; x <= C.gate2.col * TILE - 20; x += 4) {
        for (const sprint of [false, true]) {
          for (const hold of [4, 12, 30]) {
            const sim = cloneSim(start)
            play(sim, [settle(C.chamberFirst * TILE + 4), runTo(x, 1, sprint), jump(1, { sprint, hold }), runTo(C.gate2.col * TILE + 40, 1, true)], { cap: 220, watch })
          }
        }
      }
      for (let i = 0; i < 300; i++) {
        const sim = cloneSim(start)
        const rnd = seeded(7000 + i)
        let dir: -1 | 0 | 1 = 1
        let hold = 0
        for (let f = 0; f < 400; f++) {
          if (rnd() < 0.12) dir = rnd() < 0.6 ? 1 : rnd() < 0.7 ? -1 : 0
          let pressed = false
          if (hold > 0) hold -= 1
          else if (sim.player.grounded && rnd() < 0.1) {
            pressed = true
            hold = 4 + Math.floor(rnd() * 26)
          }
          // The lamp is a whole pit away: he never has a ghost here.
          stepSim(sim, key(dir, hold > 0, pressed, rnd() < 0.7, rnd() < 0.05))
          watch(sim)
          if (sim.deaths > 0) break
        }
      }
      expect(farthest, `grown ${grown}: never past the shut gate`).toBeLessThanOrEqual(C.gate2.col * TILE)
      expect(farthest, `grown ${grown}: but at it`).toBeGreaterThan(C.gate2.col * TILE - 2)
    }
  })

  it('forgives: the ghost may be left standing or flying right, over half the jump', () => {
    for (const grown of [false, true]) {
      const start = inChamber(grown, false)
      for (const echoAt of [10, 16, 22, 28]) {
        for (let atX = C.plate2.col * TILE - 4; atX <= (C.plate2.col + 2) * TILE + 8; atX += 6) {
          const sim = cloneSim(start)
          play(sim, [...room2Gate({ echoAt, atX }), climbStairs], { cap: 700, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
          expect([sim.echoRoom, sim.deaths], `grown ${grown}, ghost at ${echoAt} f, from x ${atX}`).toEqual([4, 0])
        }
      }
      // Leaving it on the walk: it flies right, the lintel stops it, and it hangs at the plate.
      const sim = cloneSim(start)
      play(sim, [runTo(C.plate2.col * TILE, 1, false), jump(1, { echoAt: 12, hold: 30 }), downToFloor, runTo((C.gate2.col + 1) * TILE, 1, true), climbStairs], { cap: 700, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
      expect([sim.echoRoom, sim.deaths], `grown ${grown}: left on the walk`).toEqual([4, 0])
    }
  })

  it('a wasted ghost never locks the room: from every part of the far bank he walks back to its lamp, without dying, and wins', () => {
    const waste = (echoAt: number): Move => jump(0, { echoAt, hold: 8 })
    const reachLamp = runTo(C.lamp2.col * TILE + 12, 1, false)
    const spots = (): Record<string, Move[]> => ({
      'the far bank, before the tunnel': [reachLamp, settle((C.tunnelFirst - 2) * TILE + 8), waste(4)],
      'the tunnel mouth': [reachLamp, settle((C.tunnelFirst - 1) * TILE - 12), waste(4)],
      'the chamber, too low': [reachLamp, ...farBankPlan().slice(1, 3), settle((C.chamberFirst + 1) * TILE), waste(3)],
      'the plate, and he waited too long': [reachLamp, ...farBankPlan().slice(1, 5)],
      'right before the gate': [reachLamp, ...farBankPlan().slice(1, 3), settle((C.gate2.col - 2) * TILE), waste(3)],
    })
    for (const grown of [false, true]) {
      for (const [where, plan] of Object.entries(spots())) {
        const sim = enterRoom(3, grown)
        const dead = (s: SimState): boolean => s.echoRoom >= 4 || s.deaths > 0
        const from = sim.frames
        play(sim, plan, { cap: 2500, stop: (s) => dead(s) || (s.lampGhost === 'out' && s.player.grounded) })
        expect(sim.lampGhost, where).toBe('out')
        play(sim, [wait(400)], { cap: 400, stop: (s) => dead(s) || (s.lampGhost === 'home' && s.player.grounded) })
        expect([sim.lampGhost, sim.deaths, sim.echoRoom], where).toEqual(['home', 0, 3])
        play(sim, room2Back(), { cap: 2500, stop: (s) => dead(s) || s.lampGhost === 'carried' })
        expect([sim.lampGhost, sim.deaths], `${where}: back at the lamp`).toEqual(['carried', 0])
        play(sim, farBankPlan(), { cap: 3000, stop: dead })
        expect([sim.echoRoom, sim.deaths], `${where}: won`).toEqual([4, 0])
        console.log(`far bank, ghost wasted at ${where} (${grown ? 'grown' : 'small'}): ${sim.frames - from} f in all, no death`)
      }
    }
  })
})

describe('the far bank wrong idea: a ghost let go before the tunnel raises the beetle', () => {
  it('raises the beetle and shuts the tunnel while the ghost lives; the lamp relights, the beetle folds and the way opens', () => {
    for (const grown of [false, true]) {
      const sim = enterRoom(3, grown)
      const beetle = (s: SimState) => s.enemies.enemies.find((e) => e.kind === 'royal-beetle')
      let spikedAt = -1
      play(sim, [runTo(C.lamp2.col * TILE + 12, 1, false), settle((C.tunnelFirst - 2) * TILE + 8), jump(0, { echoAt: 4, hold: 8 }), wait(80)], {
        cap: 300,
        stop: (s) => s.deaths > 0 || (beetle(s)?.royalState === 'spiked' && s.player.grounded),
        watch: (s, f) => {
          if (beetle(s)?.royalState === 'spiked' && spikedAt < 0) spikedAt = f
        },
      })
      expect(sim.lampGhost, 'the ghost is out').toBe('out')
      expect(spikedAt, 'the beetle raised its spikes').toBeGreaterThan(0)
      // Walking into the tunnel: the raised beetle is solid and hurts; nobody gets past it to the chamber. Small
      // Pip dies at it (the room restarts at its flag); grown Pip is stopped without a death.
      const waitHere = cloneSim(sim)
      let maxX = 0
      const walk: Move = (s) => {
        maxX = Math.max(maxX, s.player.x)
        return key(1, false, false, false)
      }
      play(sim, [walk], { cap: 90, stop: (s) => s.deaths > 0 || s.player.x >= C.chamberFirst * TILE })
      expect(sim.player.x, `grown ${grown}: not past the tunnel`).toBeLessThan(C.chamberFirst * TILE)
      expect(maxX + PLAYER_W, `grown ${grown}: stopped at the raised beetle`).toBeLessThanOrEqual(C.tunnelLast * TILE + TILE + 4)
      if (grown) expect(sim.deaths, 'grown Pip is stopped without a death').toBe(0)
      else expect(sim.deaths, 'small Pip dies at the raised beetle').toBe(1)
      console.log(`far bank spent ghost (${grown ? 'grown' : 'small'}): beetle spiked at ${spikedAt} f; stopped at x ${maxX.toFixed(0)} (tunnel ${C.tunnelFirst * TILE}..${(C.tunnelLast + 1) * TILE}), deaths ${sim.deaths}`)
      // Wait for the ghost to fade (from the bank, where he stood when he let it go): the lamp relights, the beetle
      // folds, and the way opens again.
      let foldsAt = -1
      play(waitHere, [wait(300)], { cap: 320, stop: (s) => s.deaths > 0 || (s.lampGhost === 'home' && beetle(s)?.royalState === 'walk') })
      foldsAt = waitHere.frames
      expect(waitHere.deaths, 'no death waiting on the bank').toBe(0)
      expect(beetle(waitHere)?.royalState, 'the beetle folds once the ghost fades').toBe('walk')
      expect(waitHere.lampGhost, 'the lamp relights').toBe('home')
      console.log(`far bank after the ghost fades: folds at frame ${foldsAt}; the tunnel opens`)
      // Back at the lamp, the ghost in hand, the way through works again.
      play(waitHere, room2Back(), { cap: 1500, stop: (s) => s.deaths > 0 || s.lampGhost === 'carried' })
      play(waitHere, farBankPlan(), { cap: 3000, stop: (s) => s.deaths > 0 || s.echoRoom >= 4 })
      expect([waitHere.echoRoom, waitHere.deaths], `grown ${grown}: won after the wait`).toEqual([4, 0])
    }
  })

  it('1,500 random runs from the tunnel mouth with the lamp dark get 0 through while it stays dark (a quarter grown)', () => {
    // A run that walks back to the lamp and takes the ghost again (2 tiles behind him) folds the beetle and walks
    // through with the ghost in hand: that is the recovery the page describes, and it costs a few steps.
    let through = 0
    let recovered = 0
    for (let i = 0; i < 1500; i++) {
      const sim = enterRoom(3, false)
      const rnd = seeded(1000 + i)
      // Take the lamp, stand before the tunnel and leave the ghost straight up: the beetle spikes while it lives.
      play(sim, [runTo(C.lamp2.col * TILE + 12, 1, false), settle((C.tunnelFirst - 2) * TILE + 8), jump(0, { echoAt: 4, hold: 8 }), wait(80)], {
        cap: 300,
        stop: (s) => s.enemies.enemies.find((e) => e.kind === 'royal-beetle')?.royalState === 'spiked' && s.player.grounded,
      })
      expect(sim.lampGhost, `run ${i}: the ghost is out`).toBe('out')
      const b = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle')
      expect(b?.royalState, `run ${i}: the beetle is spiked`).toBe('spiked')
      // Start at the tunnel mouth (as the debug spawn URL does), small for three runs in four.
      const grow = i % 4 === 0
      sim.player = createPlayer((C.tunnelFirst - 1) * TILE - 12, 21 * TILE - (grow ? SUPER_H : SMALL_H), grow ? SUPER_H : SMALL_H)
      sim.player.grounded = true
      sim.power = grow ? 'super' : 'small'
      let dir: -1 | 0 | 1 = 1
      let jumpHold = 0
      for (let f = 0; f < 120 && sim.player.x < C.chamberFirst * TILE; f++) {
        if (rnd() < 0.12) dir = rnd() < 0.5 ? 1 : rnd() < 0.75 ? 0 : -1
        let pressed = false
        if (jumpHold > 0) jumpHold -= 1
        else if (sim.player.grounded && rnd() < 0.08) {
          pressed = true
          jumpHold = 8
        }
        stepSim(sim, key(dir, jumpHold > 0, pressed, rnd() < 0.5))
      }
      // A death restarts the room at the far-bank flag (the lamp relights, the beetle folds): not through. A run
      // that re-takes the ghost at the lamp has the ghost in hand again: that is the recovery, not a way through dark.
      if (sim.deaths === 0 && sim.player.x >= C.chamberFirst * TILE) {
        if (sim.lampGhost === 'out') through += 1
        else recovered += 1
      }
    }
    console.log(`far bank spent ghost random runs: ${through} of 1500 through with the lamp still dark, ${recovered} re-took the ghost at the lamp (page 0 of 1500)`)
    expect(through).toBe(0)
  })
})

type Outcome = 'lamp' | 'exit' | 'died' | 'fail'

/** Each room's own lamp: room 2 is the crossing, which has none (the far bank's lamp comes after its flag). */
const ROOM_LAMP: readonly ({ readonly col: number; readonly row: number } | undefined)[] = [
  C.lamp0,
  C.lamp1,
  undefined,
  C.lamp2,
  C.lamp2b,
  C.lamp3,
  C.lamp4a,
  C.lamp4b,
]
const ALL_LAMPS = ROOM_LAMP.filter((l): l is { readonly col: number; readonly row: number } => l !== undefined)
/** The room each entry of `ALL_LAMPS` belongs to. */
const ALL_LAMP_ROOMS = ROOM_LAMP.flatMap((lamp, room) => (lamp === undefined ? [] : [room]))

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
  /**
   * True when lamp `lampRoom` gives a ghost here: the current room's own lamp by its per-lamp state, or
   * an earlier room's lamp (sharing the current room's first lamp). A room with no lamp of its own
   * (the crossing) has nothing to give, even at an earlier room's lamp. The ghost must be home or
   * carried — a lamp whose ghost is out is dark and gives nothing until it is home or recalled.
   * Touching a home lamp moves its ghost to carried in the same step, so a lamp that gave its ghost
   * reads carried at the lamp box.
   */
  const lampGives = (lampRoom: number): boolean => {
    if (ROOM_LAMP[sim.echoRoom] === undefined) return false
    if (lampRoom === sim.echoRoom) {
      const state = sim.lampGhosts?.[0] ?? sim.lampGhost
      return state === 'home' || state === 'carried'
    }
    if (lampRoom < sim.echoRoom) return sim.lampGhost === 'home' || sim.lampGhost === 'carried'
    return false
  }
  const reached = (): Outcome | null => {
    if (sim.goalReached || sim.echoRoom > room) return 'exit'
    if (sim.deaths > deaths || sim.roomRestarts > restarts) return 'died'
    const p = sim.player
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!
      if (p.x + PLAYER_W > box.x && p.x < box.x + box.w && p.y + p.h > box.y && p.y < box.y + box.h && lampGives(ALL_LAMP_ROOMS[i]!)) {
        return 'lamp'
      }
    }
    return null
  }
  const p0 = sim.player
  const own = ROOM_LAMP[room]
  const targets = (own === undefined ? [...ALL_LAMPS] : [own, ...ALL_LAMPS])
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
  it.each([0, 1, 2, 3, 4, 5, 6, 7])('room %i: 1,500 random runs, small and grown', (room) => {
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

describe('the intended way through step 2b', () => {
  it('clears step 2b: the lift sinks with the Chaser, the ghost is the step to the ledge, small and grown', () => {
    for (const grown of [false, true]) {
      const sim = toRoom2b(grown)
      let liftAt = -1
      let sunkAt = -1
      const frames = play(sim, room2bPlan(), {
        cap: 1500,
        stop: (s) => s.echoRoom >= 5 || s.deaths > 0,
        watch: (s, f) => {
          if (liftAt < 0 && s.cargo.cargo[2]!.callState === 1) liftAt = f
          if (liftAt >= 0 && sunkAt < 0 && s.cargo.cargo[2]!.callState === 2) sunkAt = f
        },
      })
      expect(sim.echoRoom, `grown ${grown}: the exit flag at (181,16) ends 2b`).toBe(5)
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
      const frames = play(sim, room2bPlan({ hesitate: 36 }), { cap: 1500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
      expect(sim.echoRoom, `grown ${grown}: the exit was reached`).toBe(5)
      expect(sim.deaths).toBe(0)
      console.log(`MINUTE HAND step 2b + 0.6 s x 3 (${grown ? 'grown' : 'small'}): ${frames} f (page 646-663)`)
    }
  })

  it('leaving the ghost 8 to 36 f after the last jump works, small and grown', () => {
    for (const grown of [false, true]) {
      for (const echoAt of [8, 12, 16, 20, 24, 28, 32, 36]) {
        const sim = toRoom2b(grown)
        play(sim, room2bPlan({ echoAt }), { cap: 1500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
        expect(sim.echoRoom, `grown ${grown}, echoAt ${echoAt}`).toBe(5)
        expect(sim.deaths, `grown ${grown}, echoAt ${echoAt}`).toBe(0)
      }
    }
  })

  it('wrong idea: drop into the lane while the Chaser is still up — he catches Pip', () => {
    for (const grown of [false, true]) {
      const sim = toRoom2b(grown)
      play(sim, room2bPlan({ dropEarly: true }), { cap: 600, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
      expect(sim.echoRoom, `grown ${grown}: the exit was not reached`).toBeLessThan(5)
      expect(sim.deaths, `grown ${grown}: he is caught in the lane`).toBeGreaterThan(0)
      console.log(`step 2b drop early (${grown ? 'grown' : 'small'}): deaths ${sim.deaths}, room ${sim.echoRoom}, x ${sim.player.x.toFixed(0)}`)
    }
  })

  /** Pip on a floor row, standing, small or grown. */
  const stand = (sim: SimState, x: number, floorRow: number, grown: boolean): SimState => {
    const h = grown ? SUPER_H : SMALL_H
    sim.player = createPlayer(x, floorRow * TILE - h, h)
    sim.player.grounded = true
    sim.power = grown ? 'super' : 'small'
    return sim
  }

  it('the shaft can be jumped without a run-up, from 22 px before its edge to its very edge', () => {
    // The old shaft, three tiles under four rows: from standing 5 of 18 take-offs small, 0 of 18 grown; with any
    // run-up grown 7 to 11 of 18. Now two tiles under five rows.
    for (const grown of [false, true]) {
      const down = toRoom2b(grown)
      play(down, room2bPlan(), { cap: 1200, stop: (s) => s.cargo.cargo[2]!.callState === 2 })
      for (const runUp of [0, 8, 16, 32, 64, 96]) {
        let over = 0
        for (let before = -10; before <= 24; before += 2) {
          const x = C.shaftFirst * TILE - PLAYER_W - before
          const sim = stand(cloneSim(down), x - runUp, C.lane2bFloorRow, grown)
          play(sim, [wait(3), runTo(x, 1, false), jump(1, { hold: 30 })], { cap: 200, stop: (s) => s.deaths > 0 })
          if (sim.deaths === 0 && sim.player.x + PLAYER_W > (C.shaftLast + 1) * TILE && sim.player.y + sim.player.h === C.lane2bFloorRow * TILE) over += 1
        }
        expect(over, `grown ${grown}, run-up ${runUp} px, of 18 take-offs`).toBeGreaterThanOrEqual(grown && runUp === 0 ? 16 : 18)
      }
    }
  })

  it('the lift takes the Chaser for the same places of Pip as the old one: from 7 px left of it to the wall', () => {
    for (const grown of [false, true]) {
      const start = toRoom2b(grown)
      const sinks: number[] = []
      for (let x = (C.shaftFirst - 3) * TILE; x <= C.wall2b * TILE - PLAYER_W; x += 1) {
        const sim = stand(cloneSim(start), x, C.deckRow, grown)
        play(sim, [wait(200)], { cap: 200 })
        if (sim.cargo.cargo[2]!.callState === 2) sinks.push(x + PLAYER_W / 2 - C.shaftFirst * TILE)
      }
      const last = C.wall2b * TILE - PLAYER_W / 2 - C.shaftFirst * TILE
      expect([sinks[0], sinks.at(-1), sinks.length], `grown ${grown}`).toEqual([-7, last, last + 8])
    }
  })

  it('luring him onto the lift stays the way: nobody gets over the shaft while he is up, in 2 x 750 random runs', () => {
    for (const grown of [false, true]) {
      const start = toRoom2b(grown)
      let past = 0
      let pastAfter = 0
      for (let i = 0; i < 750; i++) {
        const sim = cloneSim(start)
        const rnd = seeded(100 + i)
        // Every other run begins in the lane, left of the shaft.
        if (i % 2 === 1) stand(sim, C.lane2bFirst * TILE + 4 + rnd() * 170, C.lane2bFloorRow, grown)
        let dir: -1 | 0 | 1 = 1
        let hold = 0
        for (let f = 0; f < 600 && sim.deaths === 0; f++) {
          if (rnd() < 0.08) dir = rnd() < 0.7 ? 1 : rnd() < 0.7 ? -1 : 0
          let pressed = false
          if (hold > 0) hold -= 1
          else if (sim.player.grounded && rnd() < 0.08) {
            pressed = true
            hold = 4 + Math.floor(rnd() * 26)
          }
          const up = sim.cargo.cargo[2]!.callState === 0
          stepSim(sim, key(dir, hold > 0, pressed, rnd() < 0.8, rnd() < 0.01))
          const p = sim.player
          if (sim.deaths === 0 && p.grounded && p.y > (C.deckRow + 1) * TILE && p.x > (C.shaftLast + 1) * TILE) {
            if (up) past += 1
            else pastAfter += 1
            break
          }
        }
      }
      console.log(`step 2b random (${grown ? 'grown' : 'small'}): over the shaft with him up ${past}, with him down ${pastAfter} of 750`)
      expect(past).toBe(0)
    }
  })

  it('1,500 random runs from the lane while the Chaser is up get 0 out', () => {
    // Page: "from the lane while he is up 0 out."
    let out = 0
    for (let i = 0; i < 1500; i++) {
      const sim = toRoom2b(false)
      const rnd = seeded(9000 + i)
      // Start in the lane (as the debug spawn URL does) with the Chaser still at his start.
      sim.player = createPlayer(C.lane2bFirst * TILE + 34, C.lane2bFloorRow * TILE - SMALL_H, SMALL_H)
      sim.player.grounded = true
      sim.power = 'small'
      let dir: -1 | 0 | 1 = 1
      let jumpHold = 0
      for (let f = 0; f < 300 && sim.echoRoom < 5; f++) {
        if (rnd() < 0.15) dir = rnd() < 0.5 ? 1 : rnd() < 0.75 ? 0 : -1
        let pressed = false
        if (jumpHold > 0) jumpHold -= 1
        else if (sim.player.grounded && rnd() < 0.08) {
          pressed = true
          jumpHold = 8
        }
        stepSim(sim, key(dir, jumpHold > 0, pressed, rnd() < 0.4, rnd() < 0.005))
      }
      if (sim.echoRoom >= 5) out += 1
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
        stop: (s) => s.echoRoom >= 6 || s.deaths > 0,
        watch: (s, f) => {
          if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
        },
      })
      expect(sim.echoRoom, `grown ${grown}: the flag at (215,14) ends step 3`).toBe(6)
      expect(sim.deaths, `grown ${grown}: no death`).toBe(0)
      // Page: step 3 clean 2.2 s = 132 f. Engine: 230 f small, 213 f grown from the flag to the goal
      // (the walk to the lamp and the run-up included).
      console.log(`MINUTE HAND step 3 (${grown ? 'grown' : 'small'}): ${frames} f (page 132); ghost to goal ${frames - echoAt} f`)
      expect(frames).toBe(grown ? 213 : 230)
    }
  })

  it('run-up 2, 5 or 12 tiles, ghost left 8 to 36 f after the jump, spring 2 to 38 f after the bump: 192 of 192', () => {
    // Page: "run key held, run-up 2, 5 or 12 tiles, ghost left 8 to 36 f after the jump, spring 2 to
    // 38 f after the bump: 192 of 192 get up, small and grown." Engine: grown is clean in 192 of 192;
    // small is hit by the gull in 48 of 192 (144 arrive).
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
              stop: (s) => s.echoRoom >= 6 || s.deaths > 0,
              watch: (s) => {
                if (s.power !== before) shrunk = true
              },
            })
            if (shrunk || sim.deaths > 0) hit += 1
            if (sim.echoRoom >= 6) arrived += 1
            if (sim.echoRoom >= 6 && sim.deaths === 0 && !shrunk) clean += 1
          }
        }
      }
      console.log(`step 3 grid (${grown ? 'grown' : 'small'}): clean ${clean} of 192, arrived ${arrived}, hit ${hit} (page 192 of 192)`)
      // Page: 192 of 192 get up, small and grown. Engine: grown is clean in 192 of 192; small is hit by
      // the gull in 48 of 192 (144 arrive), because the room now starts on 2b's exit ledge and the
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
          stop: (s) => s.echoRoom >= 6 || s.deaths > 0,
          watch: (s) => {
            if (s.power !== before) shrank = true
          },
        })
        if (shrank) shrunk += 1
        if (shrank || sim.deaths > 0) hit += 1
        if (sim.echoRoom >= 6) arrived += 1
      }
      console.log(`step 3 slow ghost (${grown ? 'grown' : 'small'}): hit ${hit} of 24, shrunk ${shrunk}, arrived ${arrived} (page: hit 23 of 24, grown arrives)`)
      expect(hit, `grown ${grown}: the gull hits`).toBe(24)
      if (grown) {
        expect(shrunk, 'grown Pip takes the hit and shrinks').toBe(24)
        expect(arrived).toBe(12)
      } else {
        expect(arrived, 'small Pip dies to the gull').toBe(0)
        // The map's midpoint is now 2b's start flag (143), not its exit flag: a small Pip forced small here never
        // grows on the way, so his power never changes (12 of 24 before the far bank grew).
        expect(shrunk, 'small Pip never grows here').toBe(0)
      }
    }
  })

  it('springing 50 or 54 f after the bump: 12 of 48 fail (page: 6 of 48)', () => {
    let fail = 0
    for (const jumpX of JUMP3) {
      for (const echoAt of [8, 12, 16, 20, 24, 28, 32, 36]) {
        for (const springDelay of [50, 54]) {
          const sim = toRoom3(false)
          play(sim, room3Plan({ jumpX, echoAt, springDelay }), { cap: 1500, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
          if (sim.echoRoom < 6) fail += 1
        }
      }
    }
    console.log(`step 3 spring 50 f after the bump: ${fail} of 48 fail (page 6 of 48)`)
    expect(fail).toBe(12)
  })

  it('step 3 needs the ghost: the 16-tile pit is wider than the measured sprint jump and the wall is above the jump apex', () => {
    // Pit cols 190..205 = 16 tiles; the measured sprint-jump reach is well under 16 tiles.
    const pit = (C.pit3Last - C.pit3First + 1) * TILE
    expect(pit).toBe(256)
    expect(pit).toBeGreaterThan(7 * TILE)
    // The far wall's top is 6 tiles above the dock floor row 21: 96 px, above the jump apex (66 px).
    expect((21 - C.wall3Top) * TILE).toBe(96)
    expect((21 - C.wall3Top) * TILE).toBeGreaterThan(4 * TILE)
    // A scripted jump at the pit edge without a ghost falls and dies.
    const sim = toRoom3(false)
    play(sim, [runTo(PIT3 - 30, 1, true), jump(1, { sprint: true, hold: 30 }), wait(120)], { cap: 300 })
    expect(sim.echoRoom).toBe(5)
    expect(sim.deaths, 'the pit kills').toBe(1)
  })
})

describe('step 4, the ride and the throw: two rooms over one floor', () => {
  const over = (s: SimState): boolean => s.goalReached || s.deaths > 0

  it('clears both, small and grown: he runs along below the ride after Pip, and storms after the thrown ghost', () => {
    for (const grown of [false, true]) {
      const sim = enterRoom(6, grown)
      const ch = chaser4(sim)
      let under = 0
      let pipWhileLampBurns = 0
      let ghostWhileOut = 0
      let pipWhileOut = 0
      const rode = play(sim, room4Plan(), {
        cap: 1200,
        stop: (s) => onIsland(s) || s.deaths > 0,
        watch: (s) => {
          // Rule 4 holds in the ride too: while the ride's lamp burns he is after Pip; once the ghost is out
          // he follows the ghost (blue eyes), as everywhere — Pip rides the ghost, so he runs along below it.
          if (s.lampGhost === 'out') {
            if (ch.chaserPrey === 'ghost') ghostWhileOut += 1
            else pipWhileOut += 1
          } else if (ch.chaserPrey === 'pip') pipWhileLampBurns += 1
          if (ch.chaserWay !== 0 && s.player.x > C.lane4First * TILE && Math.abs(ch.x + ch.w / 2 - s.player.x - PLAYER_W / 2) < 24) under += 1
        },
      })
      expect([sim.echoRoom, sim.deaths, sim.lampGhost, sim.field.echoes.length]).toEqual([7, 0, 'home', 0])
      expect(pipWhileLampBurns, 'after Pip while the ride lamp burns').toBeGreaterThan(20)
      expect(ghostWhileOut, 'after the ghost once it is out, also in the ride').toBeGreaterThan(50)
      expect(pipWhileOut, 'never after Pip while the ride ghost is out').toBe(0)
      expect(under, 'frames he visibly runs right below Pip').toBeGreaterThan(20)
      expect(ch.chaserState, 'awake in the second room too').toBe('hunt')
      let farthest = ch.x
      const threw = play(sim, room5Plan(), {
        cap: 1200,
        stop: over,
        watch: () => {
          if (ch.chaserPrey === 'ghost') farthest = Math.min(farthest, ch.x)
        },
      })
      expect([sim.goalReached, sim.deaths], `grown ${grown}`).toEqual([true, 0])
      expect(farthest, 'he runs to the far end of his floor after the ghost').toBe(C.lane4First * TILE)
      console.log(`step 4 (${grown ? 'grown' : 'small'}): ride ${rode} f, throw ${threw} f, right below Pip ${under} f`)
    }
  })

  it('has no hidden clock: after 10 s on the island the throw works the same', () => {
    for (const grown of [false, true]) {
      const sim = enterRoom(7, grown)
      play(sim, room5Plan({ waitFirst: 600 }), { cap: 2000, stop: over })
      expect([sim.goalReached, sim.deaths], `grown ${grown}`).toEqual([true, 0])
    }
  })

  it.each(['stand', 'right', 'none'] as const)('wrong idea "%s" is not a win, and Pip is back on the island, from where he can win', (wrong) => {
    for (const grown of [false, true]) {
      const sim = enterRoom(7, grown)
      play(sim, room5Plan({ wrong }), { cap: 1200, stop: over })
      // 'stand': the ghost left standing over the island is a wasted ghost, not a death — the ride's ledge (cols
      // 248..254, rows 14..16) sends his drop off the island's left edge onto the ledge and back onto the island,
      // so the Chaser waiting under the ghost never reaches him; the ghost fades, the lamp relights and the island
      // is his again. 'right' and 'none' are caught in the lane as before.
      const deaths = wrong === 'stand' ? 0 : 1
      expect([sim.goalReached, sim.deaths, sim.echoRoom], `grown ${grown}`).toEqual([false, deaths, 7])
      expect(onIsland(sim) || sim.player.x > C.islandFirst * TILE, 'back on the island').toBe(true)
      play(sim, room5Plan(), { cap: 1200, stop: (s) => s.goalReached || s.deaths > deaths })
      expect([sim.goalReached, sim.deaths], `grown ${grown}: won on the next try`).toEqual([true, deaths])
    }
  })

  /** Play on from any state as a player would: from the shoulder the ride, from the island the throw. */
  const winFrom = (sim: SimState): void => {
    for (let tries = 0; tries < 6 && !sim.goalReached; tries++) {
      const deaths = sim.deaths
      const stop = (s: SimState): boolean => s.goalReached || s.deaths > deaths
      play(sim, [(s) => (s.player.grounded ? null : key(0))], { cap: 200, stop })
      if (sim.deaths > deaths) continue
      if (sim.echoRoom >= 7) play(sim, room5Plan(), { cap: 1200, stop })
      else if (sim.player.x > C.islandFirst * TILE) play(sim, [runTo(C.checkpoint4.col * TILE, 1, false)], { cap: 200, stop })
      else if (sim.player.x > C.pit4Last * TILE) {
        // Between the pit and the island — on the post (col 247) or on the ride's ledge (cols 248..254): the ledge
        // blocks the old walk into the lane, so jump up onto it and run right; the drop slot at col 255 sets him
        // down on the island, where its flag and the throw wait.
        play(sim, [jump(1, { sprint: true, hold: 30 }), (s) => (onIsland(s) ? null : key(1, false, false, true))], { cap: 600, stop: (s) => stop(s) || onIsland(s) })
      } else play(sim, room4Plan(), { cap: 1200, stop: (s) => stop(s) || onIsland(s) })
    }
  }

  it('can be won from wherever the ride’s ghost is lost: in the air, before the island, on landing, long after', () => {
    // The ghost is taken away `lost` frames after it was left, on every fourth frame of the ride and beyond.
    for (const grown of [false, true]) {
      const where = { pit: 0, island: 0 }
      for (let lost = 1; lost <= 240; lost += 4) {
        const sim = enterRoom(6, grown)
        let out = 0
        play(sim, room4Plan(), {
          cap: 1200,
          stop: (s) => onIsland(s) || s.deaths > 0 || out > lost,
          watch: (s) => {
            if (s.lampGhost === 'out') out += 1
            if (out === lost && s.field.echoes.length > 0) s.field.echoes[0]!.life = 1
          },
        })
        winFrom(sim)
        expect(sim.goalReached, `grown ${grown}, ghost lost after ${lost} f`).toBe(true)
        expect(sim.deaths, `grown ${grown}, ghost lost after ${lost} f`).toBeLessThanOrEqual(1)
        if (sim.deaths > 0) where.pit += 1
        else where.island += 1
      }
      console.log(`step 4, ride's ghost lost (${grown ? 'grown' : 'small'}): ${where.pit} fell and rode again, ${where.island} went on; all won`)
      expect(where.pit).toBeGreaterThan(0)
      expect(where.island).toBeGreaterThan(0)
    }
  })

  it('jumping off the ride ahead of the Chaser into the lane: none of these swept jumps reaches the goal', () => {
    // Rule 4 holds in the ride too: while the ride ghost is out the Chaser follows it, so the slow ghost (run key
    // released: it crawls at 1.25 px/f from the pit's edge) leaves him waiting at the left end of his floor. Before
    // the ride's ledge that let a jumper land in the lane and run under the island to the goal, skipping the
    // island's flag and the throw (the slow ghost leaked 67 of 108). The ledge (cols lane4First..islandFirst-2,
    // rows 14..16, one tile above the island top) leaves only the one-tile drop slot at islandFirst-1 open over
    // the lane's left approach: a jumper lands on the ledge and comes down on the island, where the flag claims
    // the room and the throw waits. This sweep (the echo frame and the jump-off column wider than the room's own
    // plan, the jump-off taken at once) finds none that reaches the goal: the ledge closes the easy way. ONE
    // frame-exact shortcut is known and pinned below (slow ghost, echoAt 20, col 220, 15 frames sprint right, 1
    // frame left, 49 frames no key after the first landing on the ledge: 2338 f, the throw skipped). Small and
    // grown alike.
    for (const grown of [false, true]) {
      const leaks = { fast: 0, slow: 0 }
      let runs = 0
      for (const slow of [true, false]) {
        for (const echoAt of [4, 8, 14, 20, 26]) {
          for (let col = C.pit4First + 1; col < C.islandFirst; col++) {
            runs += 1
            const sim = enterRoom(6, grown)
            play(
              sim,
              [
                runTo(C.lamp4a.col * TILE + 12, 1, false),
                runTo(C.pit4First * TILE - 24, 1, true),
                jump(1, { sprint: true, echoAt, echoNoSprint: slow, dirTo: echoAt + 1, hold: 30 }),
                rideUntilGhostX(col * TILE),
                jump(1, { sprint: true, hold: 30 }),
                runTo(C.wall4 * TILE - 20, 1, true),
                jump(1, { hold: 10 }),
                runTo(C.goal4.col * TILE + 8, 1, true),
              ],
              { cap: 1500, stop: (s) => over(s) || s.echoRoom >= 7 },
            )
            if (sim.goalReached) leaks[slow ? 'slow' : 'fast'] += 1
          }
        }
      }
      console.log(`ride jump-off (${grown ? 'grown' : 'small'}): fast ghost ${leaks.fast} of ${runs / 2} get past, slow ghost ${leaks.slow} of ${runs / 2}`)
      expect(leaks.fast, `grown ${grown}: the fast ghost leaves nobody past`).toBe(0)
      expect(leaks.slow, `grown ${grown}: the slow ghost leaves nobody past`).toBe(0)
    }
  })

  /**
   * The known frame-exact shortcut out of the ride: slow ghost, echoAt 20, col 220, then after the first landing
   * on the ledge `sprintRight` frames of run-right, `brakeLeft` frames of left and `idle` frames of no key, then
   * the sweep's lane and exit inputs, from the fast route's own entry into room 6.
   */
  const rideShortcut = (sprintRight: number, brakeLeft: number, idle: number): { frames: number; goal: boolean; deaths: number; echoRoom: number } => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const driver = createLevel52FastRouteDriver()
    for (let i = 0; i < 4000 && sim.echoRoom < 6 && !sim.goalReached; i++) stepSim(sim, driver.input(sim))
    let phase = 0
    let at = 0
    const timed: Move = (s) => {
      if (phase === 0) {
        if (s.player.grounded && Math.abs(s.player.y + s.player.h - 14 * TILE) < 0.6) {
          phase = 1
          at = 0
        } else return key(0)
      }
      if (phase === 1) {
        if (at < sprintRight) {
          at++
          return key(1, false, false, true)
        }
        phase = 2
        at = 0
      }
      if (phase === 2) {
        if (at < brakeLeft) {
          at++
          return key(-1)
        }
        phase = 3
        at = 0
      }
      if (phase === 3) {
        if (at < idle) {
          at++
          return key(0)
        }
        return null
      }
      return null
    }
    play(
      sim,
      [
        runTo(C.lamp4a.col * TILE + 12, 1, false),
        runTo(C.pit4First * TILE - 24, 1, true),
        jump(1, { sprint: true, echoAt: 20, echoNoSprint: true, dirTo: 21, hold: 30 }),
        rideUntilGhostX(220 * TILE),
        jump(1, { sprint: true, hold: 30 }),
        timed,
        runTo(C.wall4 * TILE - 20, 1, true),
        jump(1, { hold: 10 }),
        runTo(C.goal4.col * TILE + 8, 1, true),
      ],
      { cap: 1500, stop: (s) => s.goalReached || s.deaths > 0 || s.echoRoom >= 7 },
    )
    return { frames: sim.frames, goal: sim.goalReached, deaths: sim.deaths, echoRoom: sim.echoRoom }
  }

  it('known expert shortcut, frame-exact: slow ghost, ledge, 15 frames sprint right, 1 left, 49 no key, the lane run — 2338 f, the throw skipped', () => {
    // The ride's ledge closes the easy way; this one frame-exact line still gets under the island to the goal
    // without the island's flag or the throw, from the fast route's own entry into room 6. It is named, not
    // hidden: the level ships with it known.
    expect(rideShortcut(15, 1, 49)).toEqual({ frames: 2338, goal: true, deaths: 0, echoRoom: 6 })
  })

  it('the known shortcut stays hard: of the sprint shifted -2, -1, +1, +2 frames and the brake 0 and 2 frames, only two still win', () => {
    // A later change that widens the window turns this red.
    const variants: [string, { frames: number; goal: boolean }][] = [
      ['sprint -2', rideShortcut(13, 1, 49)],
      ['sprint -1', rideShortcut(14, 1, 49)],
      ['sprint +1', rideShortcut(16, 1, 49)],
      ['sprint +2', rideShortcut(17, 1, 49)],
      ['brake 0', rideShortcut(15, 0, 49)],
      ['brake 2', rideShortcut(15, 2, 49)],
    ]
    const wins = variants.filter(([, run]) => run.goal).map(([name, run]) => [name, run.frames])
    expect(wins).toEqual([['sprint -1', 2338], ['brake 2', 2339]])
  })
})

describe('the whole run through all eight rooms', () => {
  it('one scripted run from the spawn to the goal: the rooms in order 1, 1b, the crossing, the far bank, 2b, 3, the ride, the throw, small then grown', () => {
    const sim = createSim(map, NO_ASSISTS, rules)
    const roomFrames: number[] = []
    let mark = 0
    const step = (plan: Move[], stop: (s: SimState) => boolean): void => {
      play(sim, plan, {
        cap: 4000,
        stop: (s) => stop(s) || s.deaths > 0 || s.goalReached,
      })
      roomFrames.push(sim.frames - mark)
      mark = sim.frames
    }
    step(room0Plan(), (s) => s.echoRoom >= 1)
    expect(sim.echoRoom, 'room 1b begins').toBe(1)
    expect(sim.power, 'small in 1b').toBe('small')
    step(room1bPlan(), (s) => s.echoRoom >= 2)
    expect(sim.echoRoom, 'the crossing begins').toBe(2)
    expect(sim.power, 'small in the crossing').toBe('small')
    step(crossingPlan(), (s) => s.echoRoom >= 3)
    expect(sim.echoRoom, 'the far bank begins').toBe(3)
    expect(sim.power, 'small on the far bank (the midpoint flag is 2b’s start)').toBe('small')
    step(farBankPlan(), (s) => s.echoRoom >= 4)
    expect(sim.echoRoom, 'step 2b begins').toBe(4)
    expect(sim.power, 'grown at 2b’s start flag (the midpoint)').toBe('super')
    step(room2bPlan(), (s) => s.echoRoom >= 5)
    expect(sim.echoRoom, 'step 3 begins').toBe(5)
    expect(sim.power, 'grown in step 3').toBe('super')
    step(room3Plan(), (s) => s.echoRoom >= 6)
    expect(sim.echoRoom, 'the ride begins').toBe(6)
    step(room4Plan(), (s) => onIsland(s))
    expect(sim.echoRoom, 'the throw begins on the island').toBe(7)
    step(room5Plan(), (s) => s.goalReached)
    expect(sim.goalReached, 'the goal was reached').toBe(true)
    expect(sim.deaths, 'no death in the whole run').toBe(0)
    expect(sim.roomRestarts, 'no room restart').toBe(0)
    expect(sim.relicCoins.coins.map((c) => c.collected), 'no coin on the clean run').toEqual([false, false, false])
    const total = sim.frames
    // Page: the six steps sum to 43 s (2580 f), ways between included (room 0 264, 1b 276, 2 480,
    // 2b 538-555, 3 132, step 4 474 for its ride and throw together; ways 414). Engine: measured per
    // room below (eight rooms: step 2 split into the crossing and the far bank, step 4 into the ride and the throw).
    // Before the far bank grew (seven rooms): 254, 299, 814, 629, 213, 277, 265 = 2751 f (45.9 s); after (eight
    // rooms): 254, 299, 550 (crossing), 359 (far bank), 629, 213, 277, 265 = 2846 f (47.4 s), +95 f. With the ride's
    // ledge the throw drops through the one-tile slot and lands 17 f sooner: 248 for the throw, 2829 f in all (47.2 s).
    console.log(`MINUTE HAND whole run: ${total} f (${(total / 60).toFixed(1)} s; page about 43 s = 2580 f); rooms ${roomFrames.join(', ')}`)
    expect(roomFrames).toHaveLength(8)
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

  it('no sequence of keys without the ghost reaches past the door in a rounded-state search or 2,000 random runs', () => {
    // What this shows, and what it does not: a frame-by-frame breadth-first search over rounded states
    // (Pip's x, y, vx and vy rounded to whole numbers; the booleans, doors and clock kept) finds no way
    // past the door without the Echo key, and neither do 2,000 random key sequences from the room start
    // that never press it. The rounded key can merge two distinct exact states into one, so this is a
    // strong search, not an exhaustive proof: a branch that differs only below the rounding may be
    // dropped (for example two states whose next neutral step lands on 242.5625 and 242.4375, rounding
    // to 243 and 242, and so opening the forced door in one branch and not the other).
    //
    // The door is opened at worst: without a ghost the only thing besides Pip that can press the plate
    // is the Chaser, and he presses only while he stands still on it (`chaserWay === 0` and his 16 px
    // box over the plate at x 224..240, so e.x in (208, 240)). In his hunt he stands still only when
    // |delta| < ROYAL_CHASER_ARRIVE_PX — his centre under Pip's, so e.x = player.x - 2 — or at an end of
    // his floor (x 128 or 400), and neither floor end overlaps the plate. So on every frame the real
    // door is open, player.x is within 0.01 px of e.x + 2 with e.x in (208, 240), i.e. in (210, 242) —
    // rounded x in [210, 242]. (He is in 'hunt' throughout: 'home' is at x 320, 'stand' only follows a
    // death, and 'turn' needs a ghost as prey.) The search therefore opens the door on every frame whose
    // keyed (rounded) Pip x is in [210, 242], whether or not the Chaser is there — at least as often as
    // the real Chaser can, and a function of the keyed Pip x alone, so two states the key merges agree
    // on the door every frame. The Chaser is therefore not in the key at all (the old 1 px
    // `Math.round(e.x)` merged distinct Chaser positions on either side of the plate's edge), and he
    // cannot reach Pip otherwise: the trench is sealed by the one-way grating, and the search stops on
    // any death. The runtime guard below checks on every explored step that the real door never opened
    // away from the range (the overlap hold at switches.ts:217 needs Pip at the door, already past it).
    //
    // The key is finite (no frame counter is keyed while there are no timed doors), so the frontier
    // empties at frame 575 and the search runs to exhaustion rather than a frame cap.
    const sim = createSim(map, NO_ASSISTS, rules)
    const door = sim.switches.doors[0]!
    const id = (s: SimState): string => {
      // The doors, the timed doors and their clock are the rest of what the next step reads; the
      // Chaser is deliberately absent (see above), so no two Chaser positions are merged.
      const doors = s.switches.doors.map((d) => `${d.open ? 1 : 0}${d.latched ? 1 : 0}`).join('')
      const timed = s.timedDoors.map((d) => `${d.openUntil < 0 ? -1 : d.openUntil - s.frames},${d.armed ? 1 : 0}`).join(';')
      const clock = s.timedDoors.length > 0 ? s.frames : 0
      return (
        `${Math.round(s.player.x)},${Math.round(s.player.y)},${Math.round(s.player.vx)},${Math.round(s.player.vy)},` +
        `${s.player.grounded ? 1 : 0},${s.player.coyote > 0 ? 1 : 0},${s.player.jumpBuffer > 0 ? 1 : 0},${s.echoRoom},` +
        `${doors}|${timed}|${clock}`
      )
    }
    const seen = new Set<string>([id(sim)])
    let layer: SimState[] = [sim]
    let found = false
    while (layer.length > 0 && !found) {
      const next: SimState[] = []
      for (const s of layer) {
        for (const dir of [1, 0, -1] as const) {
          for (const held of [false, true]) {
            for (const pressed of held ? [false, true] : [false]) {
              for (const sprint of [false, true]) {
                const c = cloneSim(s)
                stepSim(c, key(dir, held, pressed, sprint, false))
                const rx = Math.round(c.player.x)
                const openByRange = rx >= 210 && rx <= 242
                if (c.switches.doors[0]!.open && !openByRange) {
                  throw new Error(`the Chaser opened the door away from the plate range: player x ${c.player.x}`)
                }
                // The over-approximated door: open on every frame Pip's keyed x is in the plate range.
                c.switches.doors[0]!.open = openByRange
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
    expect(found, 'no key sequence without a ghost gets past the door in the search').toBe(false)
    expect(seen.size, 'the search explored a real state space').toBeGreaterThan(5000)

    // 2,000 random key sequences from the room start, never pressing the Echo key: random directions,
    // jumps and sprint, 600 frames each. None gets past the door, and the runs do reach it.
    let farthest = 0
    let past = 0
    let died = 0
    for (let i = 0; i < 2000; i++) {
      const r = createSim(map, NO_ASSISTS, rules)
      const rnd = seeded(13000 + i)
      let dir: -1 | 0 | 1 = 0
      let jumpHold = 0
      for (let f = 0; f < 600; f++) {
        if (rnd() < 0.25) dir = rnd() < 0.4 ? 1 : rnd() < 0.6 ? -1 : 0
        let pressed = false
        if (jumpHold > 0) jumpHold -= 1
        else if (r.player.grounded && rnd() < 0.05) {
          pressed = true
          jumpHold = 8 + Math.floor(rnd() * 8)
        }
        stepSim(r, key(dir, jumpHold > 0, pressed, rnd() < 0.35, false))
        farthest = Math.max(farthest, r.player.x + PLAYER_W)
        if (r.player.x + PLAYER_W > door.x || r.echoRoom > 0) {
          past += 1
          break
        }
        if (r.deaths > 0) {
          died += 1
          break
        }
      }
    }
    expect(past, 'no random run without a ghost gets past the door').toBe(0)
    expect(died, 'no random run without a ghost dies').toBe(0)
    expect(farthest, 'the random runs reached the shut door').toBeGreaterThan(door.x - 2)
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
