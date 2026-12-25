/**
 * Level 5-1's scripted routes. The level turns round, waits for two Royal Beetles and a turtle, and spends one borrowed
 * ghost in every room, so the general rightward autopilot cannot play it. Its routes are the room's own scripted player:
 * one generator per room that reads the live sim every frame and gives back the next frame's keys.
 * `test/test-5-1-long.runs.ts` drives the same generators for the room's proofs, so there is one script, not two.
 *
 * `runLevel51Route` goes for the goal alone; it is the clear the medals, the preview and the tools read.
 * `runLevel51CoinRoute` takes all three Relic Coins in one run.
 */

import type { AutopilotDriver } from '../autopilot-driver.ts'
import type { SimInput, SimState } from '../game/sim.ts'
import { TILE } from '../physics/constants.ts'
import type { AutopilotRun } from '../toolkit/autopilot.ts'
import type { LevelToolkitProfile } from '../toolkit/level.ts'
import { LEVEL_5_1_ROWS, LEVEL_5_1_SECTION_BOUNDS, LEVEL_META } from './level5-1.level.ts'
import { profileRules } from './level-rules.ts'
import { driverRouteInputs, runWithDriver, type ScriptedRunOptions } from './scripted-route.ts'
import { ROOM_5_1_COLS as C } from './test/test-5-1.level.ts'

/** The keys of one frame after another, each decided from the sim as it stands when it is asked for. */
export type Script<Result = void> = Generator<SimInput, Result, void>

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
export const jump = (
  dir: -1 | 0 | 1,
  o: { hold?: number; echoAt?: number; sprint?: boolean; dirFrom?: number; dirTo?: number } = {},
): Move => {
  let left = false
  return (s, f) => {
    if (f > 0 && !s.player.grounded) left = true
    if (left && s.player.grounded) return null
    if (f > 200) return null
    const d = f >= (o.dirFrom ?? 0) && f < (o.dirTo ?? 1e9) ? dir : 0
    return key(d, f < (o.hold ?? 1e9), f === 0, o.sprint ?? false, f === o.echoAt)
  }
}
/** The keys of a plan of moves, one after the other, until `stop` holds or nothing has been left to do for 400 frames. */
export function* follow(sim: SimState, plan: readonly Move[], stop: (s: SimState) => boolean = () => false, cap = 2000): Script {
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
    if (stop(sim)) break
    if (i >= plan.length && at > 400) break
  }
}

/** The stop for a room script: the room has advanced (or the goal is reached). */
const past = (room: number) => (s: SimState): boolean => (room >= 6 ? s.goalReached || s.deaths > 0 : s.echoRoom > room || s.deaths > 0)

// --- Room 0 "One lamp" (cols 0..30): fetch, the coin over the start, fetch again, the ledge, C0.
function* room0(sim: SimState, hesitate = 0, coins = true): Script {
  yield* follow(
    sim,
    [
      runTo(236, 1, false),
      ...(coins ? [settle(194), jump(0, { echoAt: 24, hold: 24 }), jump(0), wait(3), runTo(236, 1, false)] : []),
      wait(hesitate),
      settle(290),
      jump(0, { echoAt: 24, hold: 24 }),
      jump(1),
      runTo(540, 1, false),
    ],
    past(0),
  )
}

// --- Room 1 "The bait" (cols 32..79): fetch at the lamp (col 35), the plank, over the wall, the pit.
//
// Two ways across the pit. `coins` (the room's own way, the long test's proofs): the Echo is left high in the
// jump from the back plank, and the bounce off it reaches the Relic Coin over the pit and the far bank. Without
// the coin (the goal route): he drops off the back plank to the floor at the pit's edge, where the view settles
// to the level's bottom; the Echo is left at the floor's own height over the pit, so the jump off it to the far
// bank is level and its landing is in view — no long drop to a landing the view did not show at take-off.
function* room1(sim: SimState, hesitate = 0, coins = true): Script {
  const L = 512
  const upToWall = (overWall: Move): Move[] => [
    runTo(730, 1, false),
    settle(150 + L),
    wait(hesitate),
    jump(0),
    runTo(150 + L, 1, true),
    runTo(192 + L, 1, true),
    overWall,
  ]
  if (coins) {
    yield* follow(
      sim,
      [
        ...upToWall(jump(1, { sprint: true })),
        jump(1, { sprint: true, echoAt: 43, hold: 30, dirTo: 44 }),
        jump(1, { sprint: true, hold: 34 }),
        wait(5),
        runTo(80 * TILE + 4, 1, true),
        wait(5),
      ],
      past(1),
    )
    return
  }
  // Down off the back plank onto the floor at the pit's edge: the view settles to the level's bottom there,
  // so the whole drop to the far bank is in view before the jump is made.
  const downToEdge: Move = (() => {
    let fell = false
    return (s, f) => {
      const p = s.player
      if (!p.grounded) fell = true
      if (fell && p.grounded) return null
      if (f > 200) return null
      return fell ? key(0) : key(-1)
    }
  })()
  // Wait at the pit's edge until the view has settled to the level's bottom.
  const atEdge: Move = (() => {
    let waited = -1
    return (s, f) => {
      const p = s.player
      if (!p.grounded || p.vx !== 0) return key(0)
      if (waited < 0) waited = f
      return f - waited >= 14 ? null : key(0)
    }
  })()
  // The jump from the floor at the pit's edge: the Echo is left as he comes down to floor height over the
  // pit, at the floor's own level, so the jump off it to the bank is level and the view has the bottom.
  const pitJump: Move = (() => {
    let left = false
    let placed = false
    return (s, f) => {
      const p = s.player
      if (f > 0 && !p.grounded) left = true
      if (left && p.grounded) return null
      if (f > 200) return null
      const echo = !placed && !p.grounded && p.vy > 0 && p.y + p.h >= 286 && p.x > C.pitFirst * TILE + 2 * TILE
      if (echo) placed = true
      const pressed = p.grounded && !placed && !left
      const held = p.grounded ? !placed : p.vy < 0
      return key(p.grounded && !left ? 0 : 1, held, pressed, true, echo)
    }
  })()
  // Off the Echo at once: a level sprint jump across the rest of the pit, landing on the far bank.
  const across: Move = (() => {
    let left = false
    return (s, f) => {
      const p = s.player
      if (f > 0 && !p.grounded) left = true
      if (left && p.grounded) return null
      if (f > 200) return null
      if (p.grounded) return key(1, true, true, true)
      return key(1, true, false, true)
    }
  })()
  // Over the wall and down onto the left half of the back plank: the run is let go part-way, so a late press
  // still lands on the plank and not at its far edge, and he can walk left off it onto the floor.
  yield* follow(
    sim,
    [
      ...upToWall(jump(1, { sprint: true, dirTo: 32 })),
      downToEdge,
      settle(C.pitFirst * TILE - 6),
      atEdge,
      pitJump,
      across,
      wait(5),
      runTo(80 * TILE + 4, 1, true),
      wait(5),
    ],
    past(1),
  )
}

// --- Room 2 "Beetle first" (cols 80..105): stomp the beetle, the Echo on the switch, the tunnel, C2.
function* room2(sim: SimState, hesitate = 0): Script {
  const S3 = C.step3 * TILE
  const home: Move = (() => {
    let at = -99
    let air = 0
    return (s, n) => {
      const p = s.player
      if (p.x >= S3 + 290) return null
      if (p.grounded && !p.onPlatform && p.x > S3 + 148 && p.x < S3 + 182 && n - at > 8) {
        at = n
        air = 0
      }
      if (p.grounded && !p.onPlatform && p.x > S3 + 148 && p.x < S3 + 182 && n - at <= 8) return key(1, true, true, false)
      if (!p.grounded) air++
      return key(1, !p.grounded && air <= 6, false, false)
    }
  })()
  const stompBeetle: Move = (() => {
    let at = -99
    let jumping = false
    let air = 0
    return (s, n) => {
      const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > S3 && e.x < S3 + 400)
      if (b === undefined || b.dead) return null
      const p = s.player
      if (!jumping && p.grounded && b.x < 1478 && b.vx > 0 && n - at > 20) {
        at = n
        jumping = true
        air = 0
      }
      if (jumping) {
        // Hold the press and the jump until he is off the ground (a late press still fires with the jump held),
        // then let the jump go after two airborne frames: a short hop onto the beetle's back.
        if (p.grounded) {
          if (air > 0) {
            jumping = false
            return null
          }
          return key(1, true, true, false)
        }
        air++
        return key(1, air <= 2, false, false)
      }
      return key(0)
    }
  })()
  yield* follow(
    sim,
    [
      runTo(1450, 1, false),
      stompBeetle,
      wait(8),
      runTo(S3 + 140, -1, false),
      settle(S3 + 104),
      wait(hesitate),
      jump(0, { echoAt: 16, hold: 16 }),
      wait(20),
      home,
      runTo(106 * TILE + 4, 1, true),
      wait(5),
    ],
    past(2),
  )
}

// --- Room 3 "Make it big" (cols 104..128): leave the Echo as the beetle walks to the switch, run over
// the cage to the gate. The Echo is left when the beetle walks right near the cage's left wall, so
// the gate is open when Pip arrives (and 0.6 s later still in time).
function* room3b(sim: SimState, hesitate = 0): Script {
  const b = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 105 * TILE && e.x < 130 * TILE)!
  const lampX = C.lamp3b.col * TILE
  const roofY = C.cage3bRoofRow * TILE
  const takeoff = 109 * TILE
  let phase = 0
  let waited = 0
  let left = false
  let echoed = false
  let f = 0
  const settleTo = (x: number): SimInput | null => {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
    const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
    return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
  }
  while (f < 2500 && sim.echoRoom === 3 && sim.deaths === 0) {
    const p = sim.player
    let input = key(0)
    if (phase === 0) {
      if (p.x + 6 >= lampX) phase = 1
      else input = key(1)
    }
    if (phase === 1) {
      const m = settleTo(takeoff)
      if (m === null) phase = 2
      else input = m
    }
    if (phase === 2) {
      if (p.grounded && left) phase = 3
      else if (!(b.vx > 0 && b.x <= 1812)) input = key(0)
      else if (waited < hesitate) {
        waited++
        input = key(0)
      } else if (p.grounded) {
        // Hold the press and the jump until he is off the ground, so a late press still fires with the jump held.
        input = key(1, true, true)
      } else {
        left = true
        // Leave the Echo on the first airborne frame: it keeps the caged beetle raised while Pip runs the roof.
        input = key(1, true, false, false, !echoed)
        echoed = true
      }
    }
    if (phase === 3) {
      if (p.grounded) phase = p.y < roofY - 4 ? 6 : 4
      else input = key(1, true)
    }
    if (phase === 4) {
      if (!p.grounded) {
        phase = 5
        input = key(1, true)
      } else if (p.x >= takeoff) input = key(1, true, true)
      else input = key(1, false, false, false)
    }
    if (phase === 5) {
      if (p.grounded) phase = p.y < roofY - 4 ? 6 : 4
      else input = key(1, p.vy < 0, false, false)
    }
    if (phase === 6) input = key(1, false, false, true)
    yield input
    f++
  }
}

// --- Room 4 "Two jumps" (cols 127..148): the Echo under the switch, jump to the switch, land on the
// Echo, jump to the ledge, through K, C4.
function* room3c(sim: SimState, hesitate = 0): Script {
  const lampX = C.lamp3c.col * TILE
  const switchX = C.switch3c.col * TILE + 4
  const ledgeY = 12 * TILE
  let phase = 0
  let waited = 0
  let echoed = false
  let bounced = false
  let touched = false
  let f = 0
  const settleTo = (x: number): SimInput | null => {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
    const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
    return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
  }
  while (f < 1500 && sim.echoRoom === 4 && sim.deaths === 0) {
    const p = sim.player
    let input = key(0)
    if (phase === 0) {
      if (p.x + 6 >= lampX) phase = 1
      else input = key(1)
    }
    if (phase === 1) {
      const m = settleTo(switchX)
      if (m === null) phase = 2
      else input = m
    }
    if (phase === 2) {
      // Jump straight up and leave the Echo near the top of the jump: by his own rise, not by a frame count,
      // so a late press puts the Echo at the same height.
      if (waited < hesitate) {
        waited++
        input = key(0)
      } else if (p.grounded) {
        if (echoed) {
          phase = 3
          bounced = false
        } else input = key(0, true, true)
      } else if (!echoed && p.vy >= -1.3) {
        echoed = true
        input = key(0, true, false, false, true)
      } else input = key(0, true)
    }
    if (phase === 3) {
      if (p.grounded) {
        phase = 4
        bounced = false
      } else input = key(0, true)
    }
    if (phase === 4) {
      // Bounce off the Echo up to the switch. Keep the press held while he stands on the Echo; once the
      // door is open, hold the jump through the rise and let him settle back on the Echo.
      if (p.grounded && !bounced) {
        input = key(0, true, true)
      } else {
        bounced = true
        if (!touched) {
          input = key(0, true)
          if (sim.timedDoors[0].openUntil >= 0) touched = true
        } else if (!p.grounded) input = key(0, p.vy < 0)
        else {
          phase = 5
          bounced = false
        }
      }
    }
    if (phase === 5) {
      // Jump from the Echo to the ledge; a missed landing puts him back on the Echo and he tries again.
      if (p.grounded && p.y < ledgeY - 2 && !p.onPlatform) phase = 6
      else if (p.grounded) input = key(1, true, true)
      else input = key(1, true)
    }
    if (phase === 6) input = key(1, false, false, false)
    yield input
    f++
  }
}

// --- Room 5 "The shell" (cols 148..182): stomp a fresh turtle, carry the shell over the low wall,
// fetch the ghost, leave the Echo on the switch, carry the shell through gate d, let it go, follow
// it through gate D, cross the pit, C5.
//
// `fresh`: wait on the block for the turtle to come under it and drop onto it (a fresh stomp); when
// the room is entered already running off the block (`fresh` false), stomp the turtle on the floor.
// `waste`: leave the Echo at the lamp once, step clear and fetch it back, before the real Echo.
function* room3d(
  sim: SimState,
  hesitate = 0,
  fresh = true,
  waste = false,
  stop?: (s: SimState) => boolean,
  doorJump = false,
): Script<boolean> {
  const turtle = sim.enemies.enemies.find((e) => e.kind === 'steam-turtle')!
  const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 160 * TILE)!
  const switchX = C.switch3d.col * TILE + 4
  const wallX = C.lowWall3d * TILE
  const lampX = C.lamp3d.col * TILE
  const gateDD3dX = C.gateDD3d * TILE
  const penFloor = C.penFloorRow * TILE
  let phase = 0
  let jf = 0
  let waited = 0
  let released = -1
  let wasted = false
  let jumpedInDoor = false
  let f = 0
  const settleTo = (x: number, sprint = false): SimInput | null => {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
    const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
    return Math.abs(stop - x) < 2 ? key(0, false, false, sprint) : key(stop < x ? 1 : -1, false, false, sprint)
  }
  while (f < 2500 && sim.echoRoom === 5 && sim.deaths === 0 && !(stop?.(sim) ?? false)) {
    const p = sim.player
    let input = key(0)
    if (phase === 0) {
      const win = fresh && ((turtle.vx < 0 && turtle.x >= 2450 && turtle.x <= 2466) || (turtle.vx > 0 && turtle.x >= 2412 && turtle.x <= 2444))
      if (win) {
        input = key(1)
        phase = 1
      } else if (!fresh) {
        input = key(1)
        phase = 1
      } else input = key(0)
    } else if (phase === 1) {
      if (turtle.mode !== 'walk') phase = 2
      else if (p.grounded && p.y + p.h >= penFloor - 0.5) {
        const dx = turtle.x - p.x
        if (Math.abs(dx) < 24) input = key(dx > 0 ? 1 : -1, true, true, false)
        else input = key(dx > 0 ? 1 : -1, false, false, false)
      } else input = key(p.x < turtle.x ? 1 : -1, p.vy < 0, false, false)
    } else if (phase === 2) {
      if (sim.enemies.carried === null) {
        input = key(turtle.x > p.x ? 1 : -1, false, false, true)
      } else if (sim.lampGhost !== 'carried') {
        // Run up to the low wall, then jump straight up beside it and drift right onto its top: jumping in
        // place from where the turtle was stomped only inches toward the wall a jump at a time.
        if (p.grounded && p.x < wallX - 16) input = key(1, false, false, true)
        else if (p.grounded && p.x < wallX) {
          input = key(0, true, true, true)
          jf = 1
        } else if (!p.grounded) {
          jf++
          input = key(jf >= 12 && jf <= 22 ? 1 : 0, p.vy < 0, false, true)
        } else input = key(1, false, false, true)
      } else if (waste && !wasted) {
        // Waste the ghost at the lamp: jump straight up and leave the Echo there, step clear, fetch.
        input = key(0, false, false, true)
        wasted = true
        phase = 25
        jf = 0
      } else if (p.x < switchX - 4) {
        input = key(1, false, false, true)
      } else {
        const m = settleTo(switchX, true)
        if (m === null) {
          input = key(0, false, false, true)
          phase = 3
          jf = 0
        } else input = m
      }
    } else if (phase === 25) {
      // Waste at the lamp: jump, leave the Echo on frame 6 (still touching the lamp), land.
      if (jf === 0) {
        input = key(0, true, true, true)
        jf = 1
      } else if (jf <= 6) {
        input = key(0, true, false, true, jf === 6)
        jf++
      } else if (!p.grounded) input = key(0, true, false, true)
      else {
        input = key(0, false, false, true)
        phase = 26
        jf = 0
      }
    } else if (phase === 26) {
      // Step clear of the lamp, then walk back to it: the dark lamp takes the ghost back.
      if (p.x < lampX + 2 * TILE - 2) input = key(1, false, false, true)
      else {
        input = key(0, false, false, true)
        phase = 27
        jf = 0
      }
    } else if (phase === 27) {
      if (sim.lampGhost === 'carried') {
        input = key(0, false, false, true)
        phase = 2
      } else input = key(-1, false, false, true)
    } else if (phase === 3) {
      if (waited < hesitate) {
        waited++
        input = key(0, false, false, true)
      } else if (jf === 0) {
        input = key(0, true, true, true)
        jf = 1
      } else if (sim.lampGhost !== 'out') {
        const feet = p.y + p.h
        input = key(0, true, false, true, feet > 220 && feet < 240)
        jf++
      } else {
        input = key(0, true, false, true)
        phase = 4
      }
    } else if (phase === 4) {
      if (p.x < (C.gateD3d + 1) * TILE - 8) input = key(1, false, false, true)
      else if (doorJump && !jumpedInDoor && p.grounded) {
        // The player's way in the doorway: jump under the ceiling and let go in the air.
        input = key(0, true, true, true)
        jumpedInDoor = true
        jf = 0
      } else if (doorJump && !p.grounded && jf < 8) {
        jf++
        input = key(0, true, false, true)
      } else if (!doorJump && !p.grounded) input = key(0, false, false, true)
      else {
        input = key(0, false, false, false)
        released = f
        phase = 5
      }
    } else if (phase === 5) {
      if (!beetle.dead && f - released < 50) input = key(0, false, false, false)
      else if (p.x < gateDD3dX - 20 && p.grounded) {
        input = key(1, true, true, true)
        phase = 6
      } else input = key(1, p.vy < 0, false, true)
    } else if (phase === 6) {
      const nearNotch =
        (p.x >= C.notch3dFirst * TILE - 16 && p.x <= C.notch3dFirst * TILE + 4) ||
        (p.x >= C.notch3dLast * TILE - 16 && p.x <= C.notch3dLast * TILE + 4)
      if (p.x < gateDD3dX + 8 && p.grounded && nearNotch) input = key(1, true, true, true)
      else if (p.x >= C.pit3dFirst * TILE - 12 && p.grounded) input = key(1, true, true, true)
      else input = key(1, p.vy < 0, false, true)
    }
    yield input
    f++
  }
  return wasted
}

// --- Room 6 "The gallery" (cols 183..215): fetch at the lamp (188), the Echo on the switch, the
// gallery, the nook coin, the hatch, the chamber.
function* room6(sim: SimState, hesitate = 0, coins = true): Script {
  const B4 = C.step4 * TILE
  const HATCH = C.hatchFirst - C.step4
  yield* follow(
    sim,
    [
      settle(150 + B4),
      wait(hesitate),
      jump(0, { echoAt: 12, hold: 12, sprint: true }),
      jump(1, { sprint: true }),
      runTo(B4 + (HATCH - 1) * 16, 1, true),
      ...(coins ? [jump(1, { sprint: true, dirTo: 40, hold: 14 }), runTo(B4 + (HATCH + 4) * 16 - 8, 1, true), runTo(B4 + (HATCH + 3) * 16 + 2, -1, true)] : []),
      wait(10),
      runTo(1e9, 1, true),
      wait(10),
    ],
    past(6),
  )
}

/** How a room's script is played. */
export interface RoomOptions {
  /** Frames he stands still before the room's Echo: a player who hesitates. */
  readonly hesitate?: number
  /** Take the room's Relic Coin when it lies off the way. */
  readonly coins?: boolean
  /** Room 6: wait for the turtle to come under the ledge and drop onto it, instead of running after it. */
  readonly fresh?: boolean
  /** Room 6: leave the ghost at the lamp once and fetch it back first. The script gives back whether it did. */
  readonly waste?: boolean
  readonly stop?: (s: SimState) => boolean
  readonly doorJump?: boolean
}

/** One room's own script, by its number from 0, for a sim that stands at the room's start. */
export function roomScript(sim: SimState, room: number, o: RoomOptions = {}): Script<boolean | void> {
  const hesitate = o.hesitate ?? 0
  if (room === 0) return room0(sim, hesitate, o.coins)
  if (room === 1) return room1(sim, hesitate, o.coins ?? true)
  if (room === 2) return room2(sim, hesitate)
  if (room === 3) return room3b(sim, hesitate)
  if (room === 4) return room3c(sim, hesitate)
  if (room === 5) return room3d(sim, hesitate, o.fresh, o.waste, o.stop, o.doorJump)
  return room6(sim, hesitate, o.coins)
}

/** The seven rooms in a row. */
function* wholeLevel(sim: SimState, coins: boolean): Script {
  for (let room = 0; room < 7; room++) yield* roomScript(sim, room, { coins, fresh: false })
}

/** The toolkit profile the routes run against: the level's own rows, rules and declared section bounds. */
export const LEVEL_5_1_PROFILE: LevelToolkitProfile = {
  id: '5-1',
  rows: LEVEL_5_1_ROWS,
  // The level's first Echo is the step to the ledge.
  echoAtX: 290,
  sectionBounds: LEVEL_5_1_SECTION_BOUNDS,
  rules: profileRules(LEVEL_META),
}

/** A driver for one run: the script begins on the first frame it is asked for and stands still once it is over. */
function level51Driver(coins: boolean): AutopilotDriver {
  let script: Script | null = null
  let echoes = 0
  return {
    input(sim: SimState): SimInput {
      script ??= wholeLevel(sim, coins)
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

/** A stateful driver for one run to the goal: the preview, `?autopilot=1` and the tests all use this. */
export function createLevel51RouteDriver(): AutopilotDriver {
  return level51Driver(false)
}

/** A stateful driver for one all-coins run. */
export function createLevel51CoinDriver(): AutopilotDriver {
  return level51Driver(true)
}

/** Play 5-1 to the goal through the real `stepSim`, recording take-offs for the toolkit. */
export function runLevel51Route(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level51Driver(false), { rows: LEVEL_5_1_ROWS, rules: LEVEL_5_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** Play 5-1 with all three Relic Coins in one run. */
export function runLevel51CoinRoute(options: Partial<ScriptedRunOptions> = {}): AutopilotRun {
  return runWithDriver(level51Driver(true), { rows: LEVEL_5_1_ROWS, rules: LEVEL_5_1_PROFILE.rules, looks: LEVEL_META.looks, ...options })
}

/** The route's per-frame input stream, recorded through the real step, for replays and the browser. */
export function level51RouteInputs(rows: readonly string[] = LEVEL_5_1_ROWS): SimInput[] {
  return driverRouteInputs(level51Driver(false), rows, LEVEL_5_1_PROFILE.rules)
}
