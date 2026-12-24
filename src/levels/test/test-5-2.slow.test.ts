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
import { PLAYER_W, SUPER_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { switchNudged } from '../../game/switches.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_2_COLS as C } from './test-5-2.level.ts'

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
    stop: (s) => s.goalReached || s.deaths > 0,
    watch: (s, f) => {
      if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
    },
  })
  return { ok: sim.goalReached, deaths: sim.deaths, frames, echoAt, ghostToExit: frames - echoAt }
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
    expect(sim.relicCoins.coins.map((c) => c.collected), 'no coin on the clean run').toEqual([false])
    const toGate = gateAt - echoAt
    // Page: step 1 clean 4.4 s = 264 f; last ghost to gate 82, late 118. Engine: 254 f, 101 f to the gate.
    console.log(`MINUTE HAND room 0: ${room0Frames} f (page 264); last ghost to gate ${toGate} f (page 82, late 118)`)
    expect(room0Frames).toBe(254)
    expect(toGate).toBe(101)
    expect(toGate).toBeLessThanOrEqual(118)

    // Room 1b (step 1b): from the flag to the goal F at map col 82.
    const r = clearRoom1b()
    expect(r.ok, 'the goal was reached').toBe(true)
    expect(r.deaths, 'no death in room 1b').toBe(0)
    // Page: step 1b clean 4.6 s = 276 f; ghost to exit 153-214, late 164-240.
    // Engine: 299 f; ghost to exit 229 f (inside the page's late range, above its normal one).
    console.log(`MINUTE HAND room 1b: ${r.frames} f (page 276); ghost to exit ${r.ghostToExit} f (page 153-214, late 164-240)`)
    expect(r.frames).toBe(299)
    expect(r.ghostToExit).toBe(229)
    expect(r.ghostToExit).toBeLessThanOrEqual(240)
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
    const chaser = chasers(sim)[1]!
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
