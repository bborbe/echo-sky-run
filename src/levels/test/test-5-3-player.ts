// The scripted player of `test-5-3` "THE PENDULUM": the moves, one plan per room and the ways into each
// room, all through the real `stepSim`. The tests play these plans.

import { NO_ASSISTS } from '../../game/assists.ts'
import { createSim, stepSim, type SimInput, type SimState } from '../../game/sim.ts'
import { SUPER_H, SMALL_H, TILE } from '../../physics/constants.ts'
import { createPlayer } from '../../physics/player.ts'
import { parseLevel } from '../../physics/tilemap.ts'
import { cloneSim } from '../../toolkit/reachability.ts'
import { flagRules } from '../level-rules.ts'
import { LEVEL_META, LEVEL_ROWS, ROOM_5_3_COLS as C } from './test-5-3.level.ts'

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
/** Wait until the frame's swing (mod 160) reaches `swing`. */
export const waitSwing = (swing: number): Move => (s) => (s.frames % 160 === swing ? null : key(0))
export interface JumpOptions {
  readonly hold?: number
  readonly echoAt?: number
  readonly sprint?: boolean
  readonly dirFrom?: number
  readonly dirTo?: number
  readonly echoHeldAt?: number
  readonly echoHeldFrames?: number
}
export const jump = (dir: -1 | 0 | 1, o: JumpOptions = {}): Move => {
  let left = false
  return (s, f) => {
    if (f > 0 && !s.player.grounded) left = true
    if (left && s.player.grounded) return null
    if (f > 300) return null
    const d = f >= (o.dirFrom ?? 0) && f < (o.dirTo ?? 1e9) ? dir : 0
    const held = o.echoHeldAt !== undefined && f >= o.echoHeldAt && f < o.echoHeldAt + (o.echoHeldFrames ?? 1) ? f - o.echoHeldAt + 1 : 0
    return key(d, f < (o.hold ?? 1e9), f === 0, o.sprint ?? false, f === o.echoAt, held)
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
/** Set Pip's tier by hand, keeping his feet and speed (the joined map's midpoint is 4b's exit flag). */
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

/**
 * Room 0 (step 1): walk through the lamp at col 5, stop at col 10, wait for the bob to come back to its
 * left end, jump and leave the ghost in its path, wait for the bob to carry it through the fence and set
 * it down behind it, warp to it, and walk to the flag at col 27.
 */
export function room0Plan(o: { leaveSwing?: number; echoDelay?: number } = {}): Move[] {
  const leaveSwing = o.leaveSwing ?? 100
  const delay = o.echoDelay ?? 24
  return [
    runTo(10 * TILE, 1, false),
    waitSwing(leaveSwing),
    jump(0, { hold: 30, echoAt: delay }),
    waitSwing(80),
    holdEcho(14),
    runTo((C.checkpoint0.col - 0) * TILE + 4, 1, false),
  ]
}

export interface RoomResult {
  readonly ok: boolean
  readonly deaths: number
  readonly frames: number
  readonly room: number
  readonly ghostToWarp: number
}

/** Clear room 0 from the spawn, small or grown. */
export function clearRoom0(o: { grown?: boolean } = {}): RoomResult {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (o.grown === true) forceTier(sim, true)
  let echoAt = -1
  let warpAt = -1
  const frames = play(sim, room0Plan(), {
    cap: 2000,
    stop: (s) => s.echoRoom >= 1 || s.deaths > 0,
    watch: (s, f) => {
      if (echoAt < 0 && s.lampGhost === 'out') echoAt = f
      if (warpAt < 0 && s.warpFired && !s.warpRefused && s.echoRoom === 0) warpAt = f
    },
  })
  return { ok: sim.echoRoom >= 1, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: warpAt - echoAt }
}

/**
 * Room 1 (step 2): take the lamp at col 30, jump and leave the ghost over cols 38..41 (the Chaser goes to
 * it), walk back left and drop through the hole at cols 35..36, run left to the switch at (32,53), warp
 * to the ghost, and run right through the gate K at col 43 to the flag at col 46.
 */
export function room1Plan(o: { echoAt?: number; holdAt?: number } = {}): Move[] {
  return [
    runTo(C.lamp1.col * TILE + 8, 1, false),
    runTo(C.holeFirst * TILE - 6, 1, false),
    jump(1, { hold: 8 }),
    settle(39 * TILE + 8),
    jump(0, { hold: 30, echoAt: o.echoAt ?? 24 }),
    runTo(C.holeFirst * TILE + 6, -1, false),
    (s) => (s.player.grounded && s.player.y + s.player.h === (C.floorRow + 6) * TILE ? null : key(0)),
    runTo(C.switch2.col * TILE + 4, -1, true),
    holdEcho(o.holdAt ?? 14),
    (s) => (s.player.grounded && s.player.y + s.player.h === C.deckRow * TILE ? null : key(0)),
    runTo(C.checkpoint1.col * TILE + 4, 1, true),
  ]
}

/** Enter room 1 by clearing room 0 (room 1 starts at the flag at col 27). */
export const toRoom1 = entered((grown) => {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (grown) forceTier(sim, true)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom1(o: { grown?: boolean; echoAt?: number } = {}): RoomResult {
  const sim = toRoom1(o.grown === true)
  const frames = play(sim, room1Plan({ echoAt: o.echoAt }), { cap: 2000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 2, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/** Walk right along the Echo he stands on until at its right edge. */
export const toGhostRight: Move = (s) => {
  const e = s.field.echoes[0]
  if (e === undefined) return null
  return s.player.x >= e.x + e.w - 12 - 0.5 ? null : key(1)
}

/**
 * Wait for the bob's blow, then leave the ghost once he is `after` frames past it or at `x` (whichever
 * comes later, so the ghost lands at a fixed place whatever the blow's exact frame), jump held until then.
 */
export const throwLeave = (after: number, x?: number): Move => {
  let blownAt = -1
  let left = false
  return (s) => {
    if (blownAt < 0 && s.thrown) blownAt = s.frames
    if (blownAt < 0) return key(0)
    const at = s.frames - blownAt
    const press = !left && at >= after && (x === undefined || s.player.x >= x)
    if (press) left = true
    if (left && s.player.grounded) return null
    return key(0, !left, false, false, press)
  }
}

/**
 * Room 2 (step 3): take the lamp at col 49, stand on the worn strip cols 54..57, be thrown right by the
 * bob, leave the ghost near the top of the flight, land on it, spring right onto the ledge (row 37),
 * step up to the flag at (71,35).
 */
export function room2Plan(o: { stripX?: number; leaveAfter?: number; springDelay?: number; springHold?: number } = {}): Move[] {
  return [
    runTo(C.lamp2.col * TILE + 8, 1, false),
    // Stand clear of the bob (left of its lowest sweep), wait for it to head left, then step on the strip
    // as it turns back right, so the blow comes from the left and throws him right.
    settle(50 * TILE + 8),
    waitSwing(150),
    runTo(o.stripX ?? 55 * TILE - 24, 1, false),
    throwLeave(o.leaveAfter ?? 36, 970),
    wait(o.springDelay ?? 2),
    toGhostRight,
    jump(1, { hold: o.springHold ?? 28 }),
    runTo(69 * TILE + 4, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.checkpoint2.col * TILE - 8, 1, false),
  ]
}

export const toRoom2 = entered((grown) => {
  const sim = createSim(map, NO_ASSISTS, rules)
  if (grown) forceTier(sim, true)
  play(sim, room0Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 1 || s.deaths > 0 })
  forceTier(sim, grown)
  play(sim, room1Plan(), { cap: 2000, stop: (s) => s.echoRoom >= 2 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom2(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom2(o.grown === true)
  const frames = play(sim, room2Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 3, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/**
 * Step 3's Echo placement sweep: stand on the strip at `stripX`, wait for the rightward pass, brake
 * left to a stop after the blow, leave the Echo `after` frames after the blow, drop onto it, walk to
 * its right edge and spring to the ledge. `coast` frames pass before the brake starts (0 brakes at once).
 */
export function room2PlacePlan(o: { stripX: number; after: number; coast?: number }): Move[] {
  let blownAt = -1
  let pressed = false
  const throwAndLand: Move = (s) => {
    if (blownAt < 0 && s.thrown) blownAt = s.frames
    if (blownAt < 0) return key(0)
    const at = s.frames - blownAt
    if (!pressed && at >= o.after) {
      pressed = true
      return key(0, false, false, false, true)
    }
    if (!pressed) return at >= (o.coast ?? 0) && s.player.vx > 0 ? key(-1) : key(0)
    const e = s.field.echoes[0]
    if (e === undefined) return null
    if (s.player.grounded) return s.player.x >= e.x + e.w - 12 - 0.5 ? null : key(1)
    if (s.thrown && s.player.vx > 0) return key(-1)
    return key(0)
  }
  return [
    runTo(C.lamp2.col * TILE + 8, 1, false),
    settle(50 * TILE + 8),
    waitSwing(130),
    runTo(o.stripX, 1, false),
    throwAndLand,
    jump(1, { hold: 28 }),
    runTo(69 * TILE + 4, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.checkpoint2.col * TILE - 8, 1, false),
  ]
}

/** One placement attempt of step 3's sweep: did it clear, the frames from the blow to the Echo, and the blow's swing. */
export function tryRoom2Place(o: { stripX: number; after: number; coast?: number; grown?: boolean }): {
  readonly ok: boolean
  readonly delay: number
  readonly blowSwing: number
} {
  const sim = toRoom2(o.grown === true)
  let blown = -1
  let echoAt = -1
  let blowSwing = -1
  play(sim, room2PlacePlan(o), {
    cap: 1800,
    stop: (s) => s.echoRoom >= 3 || s.deaths > 0,
    watch: (s) => {
      if (blown < 0 && s.thrown) {
        blown = s.frames
        blowSwing = s.frames % 160
      }
      if (echoAt < 0 && s.field.echoes.length > 0) echoAt = s.frames
    },
  })
  return { ok: sim.echoRoom >= 3 && sim.deaths === 0, delay: echoAt - blown, blowSwing }
}

/**
 * Step 1's coin (23,35): clear the fence delivery up to the warp, jump left onto the stone (cols 17-18),
 * and let the bob throw him right through the coin.
 */
export function room0CoinPlan(): Move[] {
  return [
    runTo(10 * TILE, 1, false),
    waitSwing(100),
    jump(0, { hold: 30, echoAt: 24 }),
    waitSwing(80),
    holdEcho(14),
    (s) => (s.player.grounded ? null : key(0)),
    runTo(18 * TILE + 16, -1, false),
    (s) => (Math.abs(s.player.x - (18 * TILE + 16)) < 2 && s.player.vx === 0 ? null : key(0)),
    waitSwing(90),
    jump(-1, { hold: 20 }),
    (s) => (s.player.grounded ? null : key(0)),
    (s) => (s.thrown ? null : key(0)),
    (s) => (s.player.grounded ? null : key(0)),
    runTo(C.checkpoint0.col * TILE + 8, 1, true),
  ]
}

/**
 * Step 3's coin (60,33): stand on the strip, brake and leave the Echo near the crest, land on it, jump
 * straight up for the coin, land on it again, then walk to its right edge and spring to the ledge.
 */
export function room2CoinPlan(): Move[] {
  let blownAt = -1
  let pressed = false
  let phase = 0
  const placeAndRise: Move = (s) => {
    if (blownAt < 0 && s.thrown) blownAt = s.frames
    if (blownAt < 0) return key(0)
    const at = s.frames - blownAt
    if (!pressed && at >= 30) {
      pressed = true
      return key(0, false, false, false, true)
    }
    if (!pressed) return s.player.vx > 0 ? key(-1) : key(0)
    const e = s.field.echoes[0]
    if (e === undefined) return null
    if (phase === 0) {
      if (s.player.grounded) {
        phase = 1
        return key(0, true, true)
      }
      return s.thrown && s.player.vx > 0 ? key(-1) : key(0)
    }
    if (phase === 1) {
      if (s.player.grounded) {
        phase = 2
        return key(-1)
      }
      return key(0, true)
    }
    // Walk back to the Echo's left end, then run the whole platform and spring off its right edge.
    if (phase === 2) {
      if (s.player.x <= e.x + 2) {
        phase = 3
        return key(1)
      }
      return key(-1)
    }
    return s.player.x >= e.x + e.w - 12 - 0.5 ? null : key(1)
  }
  return [
    runTo(C.lamp2.col * TILE + 8, 1, false),
    settle(50 * TILE + 8),
    waitSwing(130),
    runTo(56 * TILE, 1, false),
    placeAndRise,
    jump(1, { hold: 28 }),
    runTo(69 * TILE + 4, 1, true),
    jump(1, { hold: 10 }),
    runTo(C.checkpoint2.col * TILE - 8, 1, false),
  ]
}

/** Step 5's coin (189,34): fall past the coin in the wind before leaving the last ghost, ride up, jump to the ledge. */
export function room7CoinPlan(o: { leaveY?: number } = {}): Move[] {
  return room7Plan({ windY: o.leaveY ?? 560 })
}

/** Hold jump until he has landed after a pendulum's blow (the blow itself is `thrown` or a knock). */
export const flyUntilLanded = (): Move => {
  let blown = false
  return (s) => {
    if (s.thrown || (blown && !s.player.grounded)) blown = true
    if (!blown) return key(0)
    if (s.player.grounded) return null
    return key(0, true)
  }
}

/** Settle at `x`, then hold jump until landed after the blow that comes. */
export const settleThenFly = (x: number): Move => {
  let blown = false
  return (s) => {
    if (s.thrown) blown = true
    if (blown) return s.player.grounded ? null : key(0, true)
    const p = s.player
    if (Math.abs(p.x - x) < 2 && p.vx === 0) return key(0)
    const stop = p.x + Math.sign(p.vx) * ((p.vx * p.vx) / (2 * 0.0625))
    return Math.abs(stop - x) < 2 ? key(0) : key(stop < x ? 1 : -1)
  }
}

/** Run in `dir` until `x`, then hold jump until landed after the blow that comes. */
export const runThenFly = (dir: -1 | 1, x: number): Move => {
  let blown = false
  return (s) => {
    if (s.thrown) blown = true
    if (!blown) return (dir > 0 ? s.player.x >= x : s.player.x <= x) ? key(0) : key(dir)
    if (s.player.grounded) return null
    return key(0, true)
  }
}

/** Wait until the current Echo has been taken by a bob and set down (or there is none). */
export const waitEchoSetDown = (): Move => {
  let carried = false
  return (s) => {
    const e = s.field.echoes[0]
    if (e === undefined) return null
    if (e.pendulumSide !== undefined) carried = true
    return carried && e.pendulumSide === undefined ? null : key(0)
  }
}

/** Wait until the current Echo has risen to `y` or above. */
export const waitEchoAt = (y: number): Move => (s) => {
  const e = s.field.echoes[0]
  return e === undefined || e.y <= y ? null : key(0)
}

/** Wait until the Royal Chaser is at or left of `x`. */
export const waitChaserAt = (x: number): Move => (s) => {
  const c = s.enemies.enemies.find((e) => e.kind === 'royal-chaser' && !e.dead)
  return c === undefined || c.x <= x ? null : key(0)
}

/** Fall in the wind, press Echo once at or below `y`, and land on it. */
export const leaveInWind = (y: number): Move => {
  let left = false
  return (s) => {
    if (!left && s.player.y >= y) {
      left = true
      return key(0, false, false, false, true)
    }
    if (left && s.player.grounded) return null
    return key(0)
  }
}

/** Ride the rising Echo until its top reaches `y`, then jump right onto the ledge. */
export const waitRideAt = (y: number): Move => (s) => {
  const e = s.field.echoes[0]
  if (e === undefined) return null
  return s.player.grounded && e.y <= y ? null : key(0)
}

/**
 * Room 3 (3b's first room): from the flag at (71,35) jump the wall at col 72, walk the ceiling top to its
 * end and fall into the right chamber, wait there clear of the bob, step into it while it swings left and
 * be thrown through the window into the left chamber, then walk to the flag at (77,51).
 */
export function room3Plan(): Move[] {
  return [
    (s) => (s.player.grounded ? null : key(0)),
    settle(C.checkpoint2.col * TILE + 4),
    jump(1, { hold: 40 }),
    runTo(90 * TILE + 4, 1, false),
    (s) => (s.player.grounded ? null : key(0)),
    waitSwing(60),
    runThenFly(-1, 1360),
    runTo(C.flag3bLeft.col * TILE + 8, -1, false),
  ]
}

export const toRoom3 = entered((grown) => {
  const sim = toRoom2(grown)
  play(sim, room2Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 3 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom3(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom3(o.grown === true)
  const frames = play(sim, room3Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 4, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/**
 * Room 4 (3b's second room): from the flag at (77,51) fetch the seed at col 74, take the lamp at col 78,
 * jump and leave the ghost at cols 79..80 in the bob's path, wait for it to be set down on the right,
 * warp to it, and go out through the gate at col 98 to the flag at (110,49).
 */
export function room4Plan(): Move[] {
  return [
    runTo(C.seed3b.col * TILE + 8, -1, false),
    runTo(C.lamp3b.col * TILE + 12, 1, false),
    settle(79 * TILE + 6),
    jump(0, { hold: 30, echoAt: 24 }),
    toGhostRight,
    (s) => (s.player.grounded && s.player.y + s.player.h === 52 * TILE ? null : key(0)),
    waitEchoSetDown(),
    holdEcho(14),
    (s) => (s.player.grounded ? null : key(0)),
    runTo(C.checkpoint3b.col * TILE + 8, 1, true),
  ]
}

/**
 * Room 4's second correct way: being thrown by the ball is this level's own idea, so standing on an Echo in the
 * left chamber and being thrown through the window is a second way. From the flag at (77,51) fetch the seed at
 * col 74, settle at col 80, jump with a short hold and leave the Echo near the top, land on it, wait to be thrown
 * right through the window into the right chamber, and run out through the open gate to the flag at (110,49).
 */
export function room4ThrowPlan(): Move[] {
  return [
    runTo(C.seed3b.col * TILE + 8, -1, false),
    settle(80 * TILE),
    jump(0, { hold: 8, echoAt: 12 }),
    (s) => (s.player.grounded ? null : key(0)),
    (s) => {
      const e = s.field.echoes[0]
      return s.player.grounded && e !== undefined && Math.abs(e.y - (s.player.y + s.player.h)) < 0.6 ? null : key(0)
    },
    (s) => (s.thrown ? null : key(0)),
    (s) => (s.player.grounded ? null : key(0)),
    runTo(C.checkpoint3b.col * TILE + 8, 1, true),
  ]
}

export const toRoom4 = entered((grown) => {
  const sim = toRoom3(grown)
  play(sim, room3Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 4 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom4(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom4(o.grown === true)
  const frames = play(sim, room4Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 5, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/**
 * Room 5 (step 4): from the flag at (110,49) take the lamp at col 112, stand in the middle of the shaft
 * (col 118.6), jump and leave the ghost at the top of the jump, step left off it, wait until the wind has
 * raised it through the plank to the tunnel floor, warp onto it and walk to the flag at (125,37).
 */
export function room5Plan(o: { shaftX?: number } = {}): Move[] {
  const x = o.shaftX ?? C.shaftFirst * TILE + 26
  return [
    runTo(C.lamp4.col * TILE + 12, 1, false),
    settle(x),
    jump(0, { hold: 30, echoAt: 24 }),
    runTo(C.chamber4Last * TILE + 8, -1, false),
    waitEchoAt(C.tunnelRow * TILE + TILE),
    holdEcho(14),
    runTo(C.checkpoint4.col * TILE + 8, 1, true),
  ]
}

/**
 * Room 5's second correct way: riding the Echo up the wind. From the flag at (110,49) take the lamp at
 * col 112, jump in the shaft and leave the Echo while rising so he lands on it, stand on it while the
 * updraft lifts it through the plank to the tunnel floor, and walk right to the flag at (125,37).
 * No warp is used. The page says it openly: two ways, warp or ride.
 */
export function room5RidePlan(o: { shaftX?: number; echoAt?: number } = {}): Move[] {
  const x = o.shaftX ?? C.shaftFirst * TILE + 26
  return [
    runTo(C.lamp4.col * TILE + 12, 1, false),
    settle(x),
    jump(0, { hold: 30, echoAt: o.echoAt ?? 10 }),
    (s) => (s.player.grounded ? null : key(0)),
    (s) => {
      const e = s.field.echoes[0]
      return s.player.grounded && e !== undefined && Math.abs(e.y - (s.player.y + s.player.h)) < 0.6 ? null : key(0)
    },
    (s) => {
      const e = s.field.echoes[0]
      return e !== undefined && e.y <= C.tunnelRow * TILE ? null : key(0)
    },
    runTo(C.checkpoint4.col * TILE + 8, 1, true),
  ]
}

export const toRoom5 = entered((grown) => {
  const sim = toRoom4(grown)
  play(sim, room4Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 5 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom5(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom5(o.grown === true)
  const frames = play(sim, room5Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 6, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/**
 * Room 6 (4b): from the flag at (125,37) take the lamp at col 126, wait for the beat, jump and leave the
 * ghost over cols 127..129, wait until the Chaser is held under it, drop through the hole, run to the
 * strip and be thrown right onto the ledge, then walk to the flag at (161,33).
 */
export function room6Plan(o: { leaveSwing?: number; waitSwing?: number } = {}): Move[] {
  return [
    runTo(C.lamp4b.col * TILE + 12, 1, false),
    settle(128 * TILE + 8),
    waitSwing(o.waitSwing ?? 102),
    jump(0, { hold: 26, echoAt: 24 }),
    (s) => (s.player.grounded ? null : key(0)),
    waitChaserAt(2070),
    // Walk slowly off the ghost onto the deck at col 130, then run into the hole and drop into the hall.
    settle(130 * TILE),
    runTo(C.hole4bFirst * TILE + 6, 1, false),
    (s) => (s.player.grounded && s.player.y + s.player.h === C.hall4bFloorRow * TILE ? null : key(0)),
    settle(134 * TILE + 8),
    waitSwing(130),
    settleThenFly(C.pivot4b.col * TILE - 6),
    runTo(C.checkpoint4b.col * TILE + 8, 1, true),
  ]
}

export const toRoom6 = entered((grown) => {
  const sim = toRoom5(grown)
  play(sim, room5Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 6 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom6(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom6(o.grown === true)
  const frames = play(sim, room6Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 7 || s.deaths > 0 })
  return { ok: sim.echoRoom >= 7, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

/**
 * Room 7 (step 5, the shaft): from the flag at (161,33) take both lamps on the bank, jump off the lip and
 * leave the first ghost in the bob's path, land on it, hop back to the bank, wait until the bob has set it
 * down over the wind, warp, fall, leave the last ghost, ride it up and jump right onto the ledge to the goal.
 */
export function room7Plan(o: { lipX?: number; windY?: number; rideY?: number } = {}): Move[] {
  return [
    runTo(C.lamp5a.col * TILE + 12, 1, false),
    runTo(C.lamp5b.col * TILE + 12, 1, false),
    settle(o.lipX ?? C.bank5Last * TILE - 28),
    waitSwing(20),
    jump(1, { hold: 30, echoAt: 24, dirTo: 25 }),
    (s) => (s.player.grounded ? null : key(0)),
    wait(4),
    jump(-1, { hold: 1 }),
    waitEchoSetDown(),
    holdEcho(14),
    leaveInWind(o.windY ?? 452),
    waitRideAt(o.rideY ?? C.ledge5Row * TILE),
    jump(1, { hold: 30 }),
    runTo(C.goal.col * TILE + 4, 1, true),
  ]
}

export const toRoom7 = entered((grown) => {
  const sim = toRoom6(grown)
  play(sim, room6Plan(), { cap: 2500, stop: (s) => s.echoRoom >= 7 || s.deaths > 0 })
  forceTier(sim, grown)
  return sim
})

export function clearRoom7(o: { grown?: boolean } = {}): RoomResult {
  const sim = toRoom7(o.grown === true)
  const frames = play(sim, room7Plan(), { cap: 3500, stop: (s) => s.goalReached || s.deaths > 0 })
  return { ok: sim.goalReached, deaths: sim.deaths, frames, room: sim.echoRoom, ghostToWarp: 0 }
}

export interface FullRun {
  readonly frames: readonly number[]
  readonly total: number
  readonly deaths: number
  readonly goal: boolean
}

/** Play all eight rooms in one run from the spawn to the goal, one plan after the other. */
export function fullRun(grown = false): FullRun {
  const sim = createSim(map, NO_ASSISTS, rules)
  const plans = [room0Plan(), room1Plan(), room2Plan(), room3Plan(), room4Plan(), room5Plan(), room6Plan(), room7Plan()]
  const frames: number[] = []
  for (let r = 0; r < plans.length; r++) {
    const before = sim.frames
    if (r === 1) forceTier(sim, grown)
    play(sim, plans[r]!, {
      cap: 3000,
      stop: (s) => (r < plans.length - 1 ? s.echoRoom >= r + 1 : s.goalReached) || s.deaths > 0,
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
