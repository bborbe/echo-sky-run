// The scripts that play the seven rooms of `test-5-1` "BORROWED TIME" through the real `stepSim`:
// the intended way of each room, the clean run of the whole level with its three Relic Coins, and
// the run that wastes the ghost once in every room and fetches it at the dark lamp. Shared by the
// fast proof test and the slow no-ghost search; pure and DOM-free.

import { NO_ASSISTS } from '../../game/assists.ts'
import { inWonPlace, type EchoRoomRule } from '../../game/echo-rooms.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { METER_MAX, PLAYER_W, SPRINT_MAX } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { findCheckpoints, parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_1_COLS as C } from './test-5-1.level.ts'

export const TILE = 16

/** The frame watcher, set while a room script runs (null outside). */
let WATCH: ((s: SimState) => void) | null = null
/** One step of the real `stepSim`, then the active watcher. */
function step(s: SimState, input: SimInput): void {
  stepSim(s, input)
  WATCH?.(s)
}
export const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
export const key = (dir: -1 | 0 | 1, jump = false, pressed = false, sprint = false, echo = false): SimInput => ({
  left: dir < 0,
  right: dir > 0,
  jump,
  jumpPressed: pressed,
  sprint,
  echoPressed: echo,
})

export const rules = flagRules(LEVEL_META as never)
export const map = parseLevel(LEVEL_ROWS)
export const checkpoints = findCheckpoints(map)
export const roomRule = (room: number): EchoRoomRule => LEVEL_META.echoRooms[room] as EchoRoomRule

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
export function play(
  sim: SimState,
  plan: readonly Move[],
  o: { cap?: number; stop?: (s: SimState) => boolean; watch?: (s: SimState, f: number) => void } = {},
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
    step(sim, input as SimInput)
    f++
    at++
    o.watch?.(sim, f)
    if (o.stop?.(sim)) break
    if (i >= plan.length && at > 400) break
  }
  return f
}

/** A fresh sim standing at the start of `room` (small or grown), the ghost home in the room's lamp. */
export function startRoom(room: number, grown = false): SimState {
  const sim = createSim(map, NO_ASSISTS, rules)
  const cp = room > 0 ? checkpoints[room - 1]! : null
  sim.echoRoom = room
  sim.echoesLeft = 0
  sim.lampGhost = 'home'
  sim.lampClear = true
  if (cp !== null) sim.respawn = { x: cp.x, y: cp.y }
  sim.checkpoint = cp ?? checkpoints[0] ?? null
  sim.nextCheckpoint = checkpoints[room] ?? null
  sim.nextCheckpointIndex = room
  const h = grown ? 26 : 14
  const x = room === 0 ? 3 * TILE + 2 : cp!.x + 2
  const y = room === 0 ? 18 * TILE - h : cp!.y + 16 - h + 2
  const p = createPlayer(x, y, h)
  sim.player = p
  sim.power = grown ? 'super' : 'small'
  return sim
}

/** The stop for a room script: the room has advanced (or the goal is reached). */
const past = (room: number) => (s: SimState): boolean => (room >= 6 ? s.goalReached || s.deaths > 0 : s.echoRoom > room || s.deaths > 0)

// --- Room 0 "One lamp" (cols 0..30): fetch, the coin over the start, fetch again, the ledge, C0.
function room0(sim: SimState, hesitate = 0): void {
  play(
    sim,
    [
      runTo(236, 1, false),
      settle(194),
      jump(0, { echoAt: 24, hold: 24 }),
      jump(0),
      wait(3),
      runTo(236, 1, false),
      wait(hesitate),
      settle(290),
      jump(0, { echoAt: 24, hold: 24 }),
      jump(1),
      runTo(540, 1, false),
    ],
    { cap: 2000, stop: past(0) },
  )
}

// --- Room 1 "The bait" (cols 32..79): fetch at the lamp (col 35), the plank, over the wall, the pit.
function room1(sim: SimState, hesitate = 0): void {
  const L = 512
  play(
    sim,
    [
      runTo(730, 1, false),
      settle(150 + L),
      wait(hesitate),
      jump(0),
      runTo(150 + L, 1, true),
      runTo(192 + L, 1, true),
      jump(1, { sprint: true }),
      jump(1, { sprint: true, echoAt: 43, hold: 30, dirTo: 44 }),
      jump(1, { sprint: true, hold: 34 }),
      wait(5),
      runTo(80 * TILE + 4, 1, true),
      wait(5),
    ],
    { cap: 2000, stop: past(1) },
  )
}

/**
 * The best sprint jump over step 2's pit: Pip's right edge where his feet fall back to the floor's
 * height, swept over every run-up the room offers — the floor right of the gate wall at full sprint,
 * and the back plank's right edge, jumping on the ground or on any coyote frame after leaving it.
 */
export function step2SprintReach(): { rightEdge: number; nearEdge: number; farEdge: number; short: number; crossed: boolean } {
  const nearEdge = C.pitFirst * TILE
  const farEdge = C.farFirst * TILE
  let best = -1
  let crossed = false
  const jump = (x: number, y: number, delay: number): void => {
    const sim = startRoom(1, false)
    sim.enemies.enemies.length = 0
    sim.player.x = x
    sim.player.y = y
    sim.player.vx = SPRINT_MAX
    sim.player.vy = 0
    sim.player.grounded = true
    sim.player.meter = METER_MAX
    let left = -1
    let jumped = false
    let rightAtFloor = -1
    for (let f = 0; f < 300; f++) {
      if (left < 0 && !sim.player.grounded) left = f
      const doJump = !jumped && ((delay < 0 && sim.player.grounded && sim.player.x >= nearEdge - PLAYER_W) || (delay >= 0 && left >= 0 && f - left === delay))
      if (doJump) jumped = true
      stepSim(sim, key(1, jumped, doJump, true))
      if (sim.deaths > 0) break
      const feet = sim.player.y + sim.player.h
      if (jumped && feet >= 18 * TILE && sim.player.vy > 0 && rightAtFloor < 0) rightAtFloor = sim.player.x + PLAYER_W
      if (jumped && sim.player.grounded && sim.player.x > nearEdge) crossed = true
    }
    if (rightAtFloor > best) best = rightAtFloor
  }
  for (let delay = -1; delay <= 6; delay++) {
    jump(nearEdge - 126, 18 * TILE - 14, delay)
    jump(C.plankBackLast * TILE + TILE - PLAYER_W, 15 * TILE - 14, delay)
  }
  return { rightEdge: best, nearEdge, farEdge, short: farEdge - best, crossed }
}

/** Step 2's ghost way, measured: where the Echo stands over the pit, where Pip lands across and by how much. */
export function step2GhostWay(): { echoX: number; echoY: number; landed: number; margin: number; coin: boolean } {
  const sim = startRoom(1, false)
  let echoX = -1
  let echoY = -1
  let landed = -1
  WATCH = (s: SimState): void => {
    if (echoX < 0 && s.field.echoes.length > 0) {
      echoX = s.field.echoes[0]!.x
      echoY = s.field.echoes[0]!.y
    }
    if (landed < 0 && s.player.grounded && s.player.x + PLAYER_W > C.farFirst * TILE) landed = s.player.x
  }
  try {
    room1(sim, 0)
  } finally {
    WATCH = null
  }
  const coin = sim.relicCoins.coins.find((c) => c.x === C.coin2.col * TILE && c.y === C.coin2.row * TILE)!.collected
  return { echoX, echoY, landed, margin: landed + PLAYER_W - C.farFirst * TILE, coin }
}

// --- Room 2 "Beetle first" (cols 80..105): stomp the beetle, the Echo on the switch, the tunnel, C2.
function room2(sim: SimState, hesitate = 0): void {
  const S3 = C.step3 * TILE
  const home: Move = (() => {
    let at = -99
    return (s, n) => {
      const p = s.player
      if (p.x >= S3 + 290) return null
      if (p.grounded && !p.onPlatform && p.x > S3 + 148 && p.x < S3 + 182 && n - at > 8) at = n
      return key(1, n - at < 6, n === at, false)
    }
  })()
  const stompBeetle: Move = (() => {
    let at = -99
    let jumping = false
    return (s, n) => {
      const b = s.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > S3 && e.x < S3 + 400)
      if (b === undefined || b.dead) return null
      const p = s.player
      if (!jumping && p.grounded && b.x < 1478 && b.vx > 0 && n - at > 20) {
        at = n
        jumping = true
      }
      if (jumping) {
        if (n - at < 3) return key(1, true, n === at, false)
        if (p.grounded && n - at > 3) {
          jumping = false
          return null
        }
        return key(1)
      }
      return key(0)
    }
  })()
  play(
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
    { cap: 2000, stop: past(2) },
  )
}

// --- Room 3 "Make it big" (cols 104..128): leave the Echo as the beetle walks to the switch, run over
// the cage to the gate. The Echo is left when the beetle walks right near the cage's left wall, so
// the gate is open when Pip arrives (and 0.6 s later still in time).
function room3b(sim: SimState, hesitate = 0): void {
  const b = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 105 * TILE && e.x < 130 * TILE)!
  const lampX = C.lamp3b.col * TILE
  const roofY = C.cage3bRoofRow * TILE
  const takeoff = 109 * TILE
  let phase = 0
  let jf = 0
  let waited = 0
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
      if (!(b.vx > 0 && b.x <= 1812)) input = key(0)
      else if (waited < hesitate) {
        waited++
        input = key(0)
      } else if (jf === 0) {
        input = key(1, true, true)
        jf = 1
      } else if (jf <= 6) {
        input = key(1, true, false, false, jf === 3)
        jf++
      } else {
        input = key(1, true)
        phase = 3
      }
    }
    if (phase === 3) {
      if (p.grounded) phase = p.y < roofY - 4 ? 6 : 4
      else input = key(1, true)
    }
    if (phase === 4) {
      if (p.x >= takeoff && p.grounded) {
        input = key(1, true, true, false)
        phase = 5
      } else input = key(1, false, false, false)
    }
    if (phase === 5) {
      if (p.grounded) phase = p.y < roofY - 4 ? 6 : 4
      else input = key(1, p.vy < 0, false, false)
    }
    if (phase === 6) input = key(1, false, false, true)
    step(sim, input)
    f++
  }
}

// --- Room 4 "Two jumps" (cols 127..148): the Echo under the switch, jump to the switch, land on the
// Echo, jump to the ledge, through K, C4.
function room3c(sim: SimState, hesitate = 0): void {
  const lampX = C.lamp3c.col * TILE
  const switchX = C.switch3c.col * TILE + 4
  const ledgeY = 12 * TILE
  let phase = 0
  let jf = 0
  let waited = 0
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
      if (waited < hesitate) {
        waited++
        input = key(0)
      } else if (jf === 0) {
        input = key(0, true, true)
        jf = 1
      } else if (jf <= 20) {
        input = key(0, true, false, false, jf === 20)
        jf++
      } else {
        input = key(0, true)
        phase = 3
      }
    }
    if (phase === 3) {
      if (p.grounded) {
        phase = 4
        jf = 0
      } else input = key(0, true)
    }
    if (phase === 4) {
      if (jf === 0) {
        input = key(0, true, true)
        jf = 1
      } else if (!touched) {
        input = key(0, true)
        if (sim.timedDoors[0].openUntil >= 0) touched = true
      } else if (!p.grounded) input = key(0, p.vy < 0)
      else {
        phase = 5
        jf = 0
      }
    }
    if (phase === 5) {
      if (jf === 0) {
        input = key(1, true, true)
        jf = 1
      } else if (!p.grounded) input = key(1, true)
      else if (p.y < ledgeY - 2) phase = 6
      else {
        phase = 5
        jf = 0
      }
    }
    if (phase === 6) input = key(1, false, false, false)
    step(sim, input)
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
export function room3d(
  sim: SimState,
  hesitate = 0,
  fresh = true,
  waste = false,
  stop?: (s: SimState) => boolean,
  doorJump = false,
): boolean {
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
        if (p.grounded && p.x < wallX - 8) {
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
    step(sim, input)
    f++
  }
  return wasted
}

// --- Room 6 "The gallery" (cols 183..215): fetch at the lamp (188), the Echo on the switch, the
// gallery, the nook coin, the hatch, the chamber.
function room6(sim: SimState, hesitate = 0): void {
  const B4 = C.step4 * TILE
  const HATCH = C.hatchFirst - C.step4
  play(
    sim,
    [
      settle(150 + B4),
      wait(hesitate),
      jump(0, { echoAt: 12, hold: 12, sprint: true }),
      jump(1, { sprint: true }),
      runTo(B4 + (HATCH - 1) * 16, 1, true),
      jump(1, { sprint: true, dirTo: 40, hold: 14 }),
      runTo(B4 + (HATCH + 4) * 16 - 8, 1, true),
      runTo(B4 + (HATCH + 3) * 16 + 2, -1, true),
      wait(10),
      runTo(1e9, 1, true),
      wait(10),
    ],
    { cap: 2000, stop: past(6) },
  )
}

/** Play one room's own script on a running sim (the room scripts themselves). */
export function playRoomScript(sim: SimState, room: number, hesitate = 0, watch?: (s: SimState) => void): void {
  if (watch !== undefined) WATCH = watch
  try {
    if (room === 0) room0(sim, hesitate)
    else if (room === 1) room1(sim, hesitate)
    else if (room === 2) room2(sim, hesitate)
    else if (room === 3) room3b(sim, hesitate)
    else if (room === 4) room3c(sim, hesitate)
    else if (room === 5) room3d(sim, hesitate, false, false)
    else room6(sim, hesitate)
  } finally {
    if (watch !== undefined) WATCH = null
  }
}

/** Play one room from its start to its exit. Returns the frames from the last Echo left to the won place. */
export function playRoom(
  room: number,
  grown: boolean,
  hesitate: number,
): { frames: number; need: number; deaths: number; echoRoom: number } {
  const sim = startRoom(room, grown)
  const rule = roomRule(room)
  let lastEcho = -1
  let wonAt = -1
  let prevLeft = sim.echoesLeft
  const before = sim.frames
  WATCH = (s: SimState): void => {
    if (s.echoesLeft < prevLeft) lastEcho = s.frames
    prevLeft = s.echoesLeft
    if (wonAt < 0 && lastEcho >= 0 && s.player.grounded && inWonPlace(rule, s.player.x, s.player.y, s.player.h)) wonAt = s.frames
  }
  try {
    if (room === 0) room0(sim, hesitate)
    else if (room === 1) room1(sim, hesitate)
    else if (room === 2) room2(sim, hesitate)
    else if (room === 3) room3b(sim, hesitate)
    else if (room === 4) room3c(sim, hesitate)
    else if (room === 5) room3d(sim, hesitate, true, false)
    else room6(sim, hesitate)
  } finally {
    WATCH = null
  }
  return {
    frames: sim.frames - before,
    need: lastEcho >= 0 && wonAt >= 0 ? wonAt - lastEcho : -1,
    deaths: sim.deaths,
    echoRoom: sim.echoRoom,
  }
}

/** The clean run of the whole level: one script, all three Relic Coins, no death. */
export function cleanRun(): { sim: SimState; perRoom: number[]; rooms: number[] } {
  const sim = createSim(map, NO_ASSISTS, rules)
  const marks: { room: number; frame: number }[] = [{ room: 0, frame: 0 }]
  WATCH = (s: SimState): void => {
    if (s.echoRoom !== marks[marks.length - 1]!.room) marks.push({ room: s.echoRoom, frame: s.frames })
  }
  try {
    room0(sim, 0)
    room1(sim, 0)
    room2(sim, 0)
    room3b(sim, 0)
    room3c(sim, 0)
    room3d(sim, 0, false, false)
    room6(sim, 0)
  } finally {
    WATCH = null
  }
  const perRoom: number[] = []
  for (let i = 1; i < marks.length; i++) perRoom.push(marks[i]!.frame - marks[i - 1]!.frame)
  if (marks[marks.length - 1]!.room === 6) perRoom.push(sim.frames - marks[marks.length - 1]!.frame)
  return { sim, perRoom, rooms: marks.map((m) => m.room) }
}

/** The second script: waste the ghost once in every room, fetch it at the dark lamp, then clear it. */
export function wasteRun(): { sim: SimState; wasted: number } {
  const sim = createSim(map, NO_ASSISTS, rules)
  let wasted = 0
  // Rooms 0..2, 3b and 3c: waste at the room's lamp, fetch, then the room's own script.
  const wasteAt = (lampCol: number, dir: 1 | -1): void => {
    let guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 400) step(sim, key(sim.player.x + 6 < lampCol * TILE ? 1 : -1))
    // Jump straight up and leave the Echo at the lamp (still touching it): lampClear is false.
    step(sim, key(0, true, true))
    for (let i = 1; i < 6; i++) step(sim, key(0, true))
    step(sim, key(0, true, false, false, true))
    guard = 0
    while (!sim.player.grounded && guard++ < 80) step(sim, STILL)
    // Step clear of the lamp (two tiles), then walk back to it: the dark lamp fetches the ghost.
    const clearX = lampCol * TILE + dir * 2 * TILE
    guard = 0
    while ((dir > 0 ? sim.player.x < clearX : sim.player.x > clearX) && guard++ < 120) step(sim, key(dir))
    guard = 0
    while (sim.lampGhost !== 'carried' && guard++ < 200) step(sim, key(dir > 0 ? -1 : 1))
    if (sim.lampGhost !== 'carried')
      throw new Error(`the dark lamp did not take the ghost back at col ${lampCol}: room ${sim.echoRoom} x ${Math.round(sim.player.x)} ghost ${sim.lampGhost} clear ${sim.lampClear} echo ${sim.field.echoes.length} deaths ${sim.deaths}`)
    wasted++
  }
  wasteAt(C.lamp0.col, 1)
  room0(sim, 0)
  wasteAt(C.lamp1.col, 1)
  room1(sim, 0)
  wasteAt(C.lamp2.col, 1)
  room2(sim, 0)
  wasteAt(C.lamp3b.col, 1)
  room3b(sim, 0)
  wasteAt(C.lamp3c.col, 1)
  room3c(sim, 0)
  if (room3d(sim, 0, false, true)) wasted++
  wasteAt(C.lamp3.col, 1)
  room6(sim, 0)
  return { sim, wasted }
}

/** True when Pip's box touches the current room's lamp (one tile wide, two tiles high above its foot). */
export function touchesRoomLamp(s: SimState): boolean {
  const room = LEVEL_META.echoRooms[s.echoRoom]
  const lamp = room?.lamp
  if (lamp === undefined) return false
  const bx = lamp.col * TILE
  const by = (lamp.row - 2) * TILE
  const p = s.player
  return p.x + 12 > bx && p.x < bx + TILE && p.y + p.h > by && p.y < by + 2 * TILE
}

export interface SelfShutRow {
  readonly room: number
  readonly lampCol: number
  readonly echoCol: number
  readonly walked: number
  readonly fetched: boolean
  readonly doorsOpenBefore: number
  readonly doorsOpenAfter: number
}
/**
 * On the intended way of every room, watch for any frame with the ghost out and Pip touching the
 * lamp (a self-shut); then from the first such frame's clone, walk straight back toward the lamp and
 * record whether the dark lamp fetches the ghost and what it shuts.
 */
export function selfShutProbe(): { violations: number[]; rows: SelfShutRow[] } {
  const violations: number[] = []
  const rows: SelfShutRow[] = []
  for (let room = 0; room < 7; room++) {
    const sim = startRoom(room, false)
    let echoState: SimState | null = null
    let echoCol = 0
    const openBefore = (s: SimState): number => s.switches.doors.filter((d) => d.open).length
    let doorsBefore = 0
    let prevGhost: SimState['lampGhost'] = sim.lampGhost
    WATCH = (s: SimState): void => {
      // A self-shut is the faster fetch firing while the ghost is out: the lamp touches him and he has
      // been clear once (or the Echo is ended by the fetch at all).
      if (prevGhost === 'out' && s.lampGhost === 'carried' && room !== 0) violations.push(room)
      if (s.lampGhost === 'out' && s.lampClear && touchesRoomLamp(s) && room !== 0) violations.push(room)
      prevGhost = s.lampGhost
      if (echoState === null && s.lampGhost === 'out') {
        echoState = cloneSim(s)
        echoCol = Math.floor(s.player.x / TILE)
        doorsBefore = openBefore(s)
      }
    }
    try {
      if (room === 0) room0(sim, 0)
      else if (room === 1) room1(sim, 0)
      else if (room === 2) room2(sim, 0)
      else if (room === 3) room3b(sim, 0)
      else if (room === 4) room3c(sim, 0)
      else if (room === 5) room3d(sim, 0, true, false)
      else room6(sim, 0)
    } finally {
      WATCH = null
    }
    if (echoState === null) continue
    const lamp = LEVEL_META.echoRooms[room]!.lamp!
    const probe = echoState as SimState
    const lampX = lamp.col * TILE + TILE / 2
    let walked = 0
    let fetched = false
    while (walked < 400) {
      const dir: -1 | 1 = probe.player.x + 6 < lampX ? 1 : -1
      stepSim(probe, key(dir))
      walked++
      if (probe.lampGhost === 'carried') {
        fetched = true
        break
      }
      if (probe.deaths > 0) break
    }
    rows.push({
      room,
      lampCol: lamp.col,
      echoCol,
      walked,
      fetched,
      doorsOpenBefore: doorsBefore,
      doorsOpenAfter: probe.switches.doors.filter((d) => d.open).length,
    })
  }
  return { violations, rows }
}

/** Room 4 "Two jumps" with a short first jump (the Echo left on an earlier frame): does it still clear? */
export function shortJump3c(echoFrame: number): { cleared: boolean; lampTouchedWhileOut: boolean; doorOpened: boolean } {
  const sim = startRoom(4, false)
  const lampX = C.lamp3c.col * TILE
  const switchX = C.switch3c.col * TILE + 4
  const ledgeY = 12 * TILE
  let phase = 0
  let jf = 0
  let touched = false
  let lampTouched = false
  let f = 0
  const settleTo = (x: number): SimInput | null => {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
    const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
    return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
  }
  while (f < 900 && sim.echoRoom === 4 && sim.deaths === 0) {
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
      if (jf === 0) {
        input = key(0, true, true)
        jf = 1
      } else if (jf <= echoFrame) {
        input = key(0, true, false, false, jf === echoFrame)
        jf++
      } else {
        input = key(0, true)
        phase = 3
      }
    }
    if (phase === 3) {
      if (p.grounded) {
        phase = 4
        jf = 0
      } else input = key(0, true)
    }
    if (phase === 4) {
      if (jf === 0) {
        input = key(0, true, true)
        jf = 1
      } else if (!touched) {
        input = key(0, true)
        if (sim.timedDoors[0].openUntil >= 0) touched = true
      } else if (!p.grounded) input = key(0, p.vy < 0)
      else {
        phase = 5
        jf = 0
      }
    }
    if (phase === 5) {
      if (jf === 0) {
        input = key(1, true, true)
        jf = 1
      } else if (!p.grounded) input = key(1, true)
      else if (p.y < ledgeY - 2) phase = 6
      else {
        phase = 5
        jf = 0
      }
    }
    if (phase === 6) input = key(1, false, false, false)
    stepSim(sim, input)
    f++
    if (sim.lampGhost === 'out' && touchesRoomLamp(sim)) lampTouched = true
  }
  return { cleared: sim.echoRoom > 4, lampTouchedWhileOut: lampTouched, doorOpened: sim.timedDoors[0].openUntil >= 0 }
}

/**
 * The player's other way through 3d "The shell", without the shell: fetch the ghost at the lamp,
 * leave it on the switch, run through the open gate d into the first notch, wait there until the
 * ghost is gone and the beetle's spikes have folded, stomp the beetle from the notch, climb out and
 * walk back through the latched gate d to the lamp, fetch the ghost again, leave it on the switch
 * and run through both gates, across the pit and up to the flag.
 */
export function room3dOtherWay(): { cleared: boolean; deaths: number; frames: number; reason: string } {
  const sim = startRoom(5, false)
  const beetle = sim.enemies.enemies.find((e) => e.kind === 'royal-beetle' && e.x > 160 * TILE)!
  const switchX = C.switch3d.col * TILE + 4
  const lampX = C.lamp3d.col * TILE
  const notchX = C.notch3dFirst * TILE
  const wallX = C.lowWall3d * TILE
  const penFloor = C.penFloorRow * TILE
  let phase = 0
  let jf = 0
  let f = 0
  const settleTo = (x: number): SimInput | null => {
    const p = sim.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return null
    const stop = p.x + Math.sign(p.vx) * (p.vx * p.vx) / (2 * 0.0625)
    return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
  }
  while (f < 3000 && sim.echoRoom === 5 && sim.deaths === 0) {
    const p = sim.player
    let input = key(0)
    if (phase === 0) {
      // walk right off the ledge into the pen, then jump the low wall
      if (p.grounded && p.y + p.h >= penFloor - 0.5 && p.x > wallX - 40 && p.x < wallX - 8) {
        input = key(1, true, true, false)
        jf = 1
        phase = 1
      } else input = key(1)
    } else if (phase === 1) {
      if (!p.grounded) {
        jf++
        input = key(1, p.vy < 0, false, false)
      } else if (p.y + p.h >= 18 * TILE - 0.5) phase = 2
      else input = key(1)
    } else if (phase === 2) {
      // fetch the ghost at the lamp, then settle under the switch
      if (sim.lampGhost !== 'carried') input = key(p.x + 6 > lampX + 8 ? -1 : 1)
      else {
        const m = settleTo(switchX)
        if (m === null) {
          phase = 3
          jf = 0
        } else input = m
      }
    } else if (phase === 3) {
      // jump straight up and leave the Echo on the switch
      if (jf === 0) {
        input = key(0, true, true, false)
        jf = 1
      } else if (sim.lampGhost !== 'out') {
        const feet = p.y + p.h
        input = key(0, true, false, false, feet > 220 && feet < 240)
        jf++
      } else {
        input = key(0, true, false, false)
        phase = 4
        jf = 0
      }
    } else if (phase === 4) {
      // run through the open gate d into the first notch
      if (!p.grounded) input = key(0, false, false, false)
      else if (p.x < notchX + 1) input = key(1)
      else {
        input = key(0)
        phase = 5
      }
    } else if (phase === 5) {
      // wait in the notch until the Echo is gone and the beetle's spikes have folded
      if (p.x > notchX + 3) input = key(-1)
      else if (sim.lampGhost !== 'home' || beetle.royalState !== 'walk') input = key(0)
      else {
        phase = 6
        jf = 0
      }
    } else if (phase === 6) {
      // stomp the beetle as it walks past the notch
      if (beetle.dead) {
        phase = 7
        jf = 0
      } else if (p.grounded && p.x <= notchX + 3) {
        if (beetle.x <= notchX + 22 && beetle.vx < 0) {
          input = key(1, true, true, false)
          jf = 1
        } else input = key(0)
      } else if (!p.grounded) input = key(1, p.vy < 0, false, false)
      else input = key(0)
    } else if (phase === 7) {
      // climb out of the notch, walk back out through the latched gate d to the lamp, fetch the ghost
      if (sim.lampGhost !== 'carried') {
        if (p.grounded && p.y > 280) input = key(-1, true, true, false)
        else if (!p.grounded) input = key(-1, p.vy < 0, false, false)
        else input = key(-1)
      } else {
        phase = 8
        jf = 0
      }
    } else if (phase === 8) {
      // carry the ghost to the switch
      if (p.x < switchX - 2) input = key(1)
      else {
        const m = settleTo(switchX)
        if (m === null) {
          phase = 9
          jf = 0
        } else input = m
      }
    } else if (phase === 9) {
      // leave the Echo on the switch again
      if (jf === 0) {
        input = key(0, true, true, false)
        jf = 1
      } else if (sim.lampGhost !== 'out') {
        const feet = p.y + p.h
        input = key(0, true, false, false, feet > 220 && feet < 240)
        jf++
      } else {
        input = key(0, true, false, false)
        phase = 10
      }
    } else if (phase === 10) {
      // jump out of the notch, run through both gates, across the pit and up to the flag
      if (p.grounded && p.y > 280) input = key(1, true, true, true)
      else if (!p.grounded) input = key(1, p.vy < 0, false, true)
      else if (p.x >= C.pit3dFirst * TILE - 14) input = key(1, true, true, true)
      else input = key(1, false, false, true)
    }
    stepSim(sim, input)
    f++
  }
  const cleared = sim.echoRoom > 5 && sim.deaths === 0
  const reason = cleared
    ? 'cleared'
    : sim.deaths > 0
      ? `died in phase ${phase} at x ${sim.player.x.toFixed(1)}`
      : `stuck in phase ${phase} at x ${sim.player.x.toFixed(1)} y ${sim.player.y.toFixed(1)}`
  return { cleared, deaths: sim.deaths, frames: f, reason }
}

export { createSim, stepSim, NO_ASSISTS, cloneSim }
