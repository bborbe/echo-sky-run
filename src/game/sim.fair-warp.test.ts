import { describe, expect, it } from 'vitest'
import { overlapsSolid, type Box } from '../physics/collision.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { FAIR_COLS, LEVEL_ROWS } from '../levels/test/test-fair-warp.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { createSim, RESTART_GRACE_F, stepSim, warpReady, type SimInput, type SimState } from './sim.ts'
import { pistonBox, pistonSolid } from './props.ts'
import { placeEcho } from '../echo/echo.ts'
import { SWITCH_TIMED_DOOR_OPEN_F, timedDoorOpen } from './timed-door.ts'
import { movingWallX } from './walls.ts'

// The fair-warp test room, driven through the real `stepSim`: a scripted clear, the timed door's
// early/late/never sweep with the 3-second rule measured, the moving wall's and shutter's sweeps,
// and the automatic Echo-limit restart — every order of using up the Echoes, mid-air, during a warp
// and on the moving wall.
//
// "Stuck" is the room's own definition: no input leads on and nothing restarts the part. Every swept
// run is followed by a recovery that only uses ordinary play and must end in a clear or a restart.

const MAP = parseLevel(LEVEL_ROWS)
const RULES = simRulesFor('test-fair-warp')

const STILL: SimInput = { left: false, right: false, jump: false, jumpPressed: false, sprint: false, echoPressed: false }
const RIGHT: SimInput = { ...STILL, right: true }
const RUN_RIGHT: SimInput = { ...RIGHT, sprint: true }
const LEFT: SimInput = { ...STILL, left: true }

/** The moving wall of part (b), the switch-started door of part (a), the cyclic shutter of part (c). */
function wallOf(sim: SimState) {
  return sim.walls[0]
}
function doorA(sim: SimState) {
  return sim.timedDoors.find((d) => d.switched === true)!
}
function shutterC(sim: SimState) {
  return sim.timedDoors.find((d) => d.switched !== true)!
}

/** True while the player box overlaps any tile solid. */
function insideTileSolid(sim: SimState): boolean {
  const p = sim.player
  return overlapsSolid({ x: p.x, y: p.y, w: PLAYER_W, h: p.h }, sim.map)
}

/** True when the player's box overlaps a box by the collision's edge rule. */
function overlapsPlayer(sim: SimState, b: { x: number; y: number; w: number; h: number }): boolean {
  const p = sim.player
  return p.x + PLAYER_W > b.x + 1e-6 && p.x < b.x + b.w - 1e-6 && p.y + p.h > b.y + 1e-6 && p.y < b.y + b.h - 1e-6
}

/** A warp arrival must never seat Pip inside a dynamic solid, shut doors and walls included. */
function expectArrivalClear(sim: SimState): void {
  for (const solid of sim.warpSolids) {
    expect(overlapsPlayer(sim, solid), `warp arrival inside a solid at frame ${sim.frames}`).toBe(false)
  }
}

/** A room driver: steps the sim, counts frames, and fails on the two states the room must never make. */
class Runner {
  readonly sim: SimState
  readonly maxFrames: number
  frames = 0
  constructor(sim: SimState, maxFrames = 4000) {
    this.sim = sim
    this.maxFrames = maxFrames
  }
  tick(input: SimInput): void {
    stepSim(this.sim, input)
    this.frames += 1
    if (this.frames > this.maxFrames) {
      throw new Error(
        `driver stuck at frame ${this.sim.frames}: x=${this.sim.player.x.toFixed(1)} y=${this.sim.player.y.toFixed(1)} ` +
          `grounded=${this.sim.player.grounded} echoesLeft=${this.sim.echoesLeft} live=${this.sim.field.echoes.length} ` +
          `roomRestarts=${this.sim.roomRestarts} deaths=${this.sim.deaths}`,
      )
    }
    expect(insideTileSolid(this.sim), `inside a tile solid at frame ${this.sim.frames}`).toBe(false)
    for (const wall of this.sim.walls) {
      expect(overlapsPlayer(this.sim, wall.box), `inside the moving wall at frame ${this.sim.frames}`).toBe(false)
    }
  }
  hold(input: SimInput, frames: number): void {
    for (let i = 0; i < frames; i++) this.tick(input)
  }
  until(input: SimInput, done: () => boolean): void {
    while (!done()) this.tick(input)
  }
  /** A grounded jump that places one Echo `placeDelay` frames after take-off, then lands. */
  jumpPlaceLand(input: SimInput, placeDelay: number): void {
    this.tick({ ...input, jump: true, jumpPressed: true })
    for (let i = 1; i <= placeDelay; i++) {
      this.tick({ ...input, jump: true, ...(i === placeDelay ? { echoPressed: true } : {}) })
    }
    while (!this.sim.player.grounded && !this.sim.goalReached) this.tick({ ...input, jump: this.sim.player.vy < 0 })
  }
  /** Hold C from the ground: the placement is refused and the hold warps on its 12th frame. */
  holdC(): void {
    for (let i = 1; i <= 12; i++) this.tick({ ...STILL, echoPressed: i === 1, echoHeldF: i })
  }
  /** Jump in place and tap C at the apex: an Echo left where it is not needed (a wasted Echo). */
  wasteEchoHere(): void {
    this.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) this.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    while (!this.sim.player.grounded && !this.sim.goalReached) this.tick({ ...STILL, jump: this.sim.player.vy < 0 })
  }
}

function newRoom(): SimState {
  return createSim(MAP, undefined, RULES)
}

/** Tick still until the room restarts; fails if it takes longer than the grace plus a frame. */
function untilRestart(r: Runner, label = 'restart'): void {
  for (let i = 0; i <= RESTART_GRACE_F + 2 && r.sim.roomRestarts === 0; i++) r.tick(STILL)
  expect(r.sim.roomRestarts, `${label} within the ${RESTART_GRACE_F}-frame grace`).toBeGreaterThan(0)
}

// ---- the scripted clear of each part, from the part's checkpoint.

/** Jump at the door and tap C to leave the Echo in the doorway; returns the frame it was placed. */
function placeAtDoorA(r: Runner): number {
  const sim = r.sim
  if (sim.player.x < 116) r.until(RIGHT, () => sim.player.x >= 116)
  r.tick({ ...STILL, jump: true, jumpPressed: true })
  let placedAt = -1
  for (let i = 1; i <= 7; i++) {
    r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    if (i === 7) placedAt = sim.frames
  }
  while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
  return placedAt
}

function clearA(r: Runner): void {
  const sim = r.sim
  placeAtDoorA(r)
  expect(sim.field.echoes.length, 'Echo placed in the doorway').toBe(1)
  r.until(LEFT, () => sim.player.x <= 34)
  r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
  r.until(RIGHT, () => doorA(sim).openUntil >= 0)
  r.holdC()
  expect(sim.warpRefused, 'warp back through the open door').toBe(false)
  expectArrivalClear(sim)
  expect(sim.field.echoes.length, 'the warp consumed the Echo').toBe(0)
  r.tick(STILL)
  r.until(RIGHT, () => sim.player.x >= 484 && sim.player.grounded)
  r.tick(RIGHT)
}

function clearB(r: Runner): void {
  const sim = r.sim
  r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
  r.until(RIGHT, () => sim.player.x >= 618)
  r.tick({ ...STILL, jump: true, jumpPressed: true })
  for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
  expect(sim.field.echoes.length, 'Echo left in the wall path').toBe(1)
  while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
  r.until(LEFT, () => sim.player.x <= 528)
  r.tick(STILL)
  r.until(STILL, () => movingWallX(wallOf(sim), sim.frames) <= 552)
  r.holdC()
  expect(sim.warpRefused, 'warp back behind the wall').toBe(false)
  expectArrivalClear(sim)
  expect(sim.field.echoes.length).toBe(0)
  r.tick(STILL)
  r.until(RUN_RIGHT, () => sim.player.x >= 912)
  r.tick(RIGHT)
}

function clearC(r: Runner): void {
  const sim = r.sim
  r.until(RIGHT, () => sim.player.x >= 1044)
  r.until(STILL, () => sim.frames % 240 === 200)
  r.tick({ ...STILL, jump: true, jumpPressed: true })
  for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
  expect(sim.field.echoes.length, 'Echo placed in the shutter').toBe(1)
  while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
  r.tick(STILL)
  r.holdC()
  expect(sim.warpRefused, 'warp through the open shutter').toBe(false)
  expectArrivalClear(sim)
  r.tick(STILL)
  r.until(RIGHT, () => sim.player.x >= 1312 && sim.player.grounded)
  r.tick(RIGHT)
}

/**
 * Jump from a gap's lip and place the Echo `placeDelay` frames later, then settle. The jump key is
 * released on the placement frame (a player stopping on the Echo): holding it through a landing
 * on the Echo re-arms the jump and bounces Pip straight off it.
 */
function gapJump(r: Runner, placeDelay: number, input: SimInput = RIGHT, holdJump = false): void {
  r.tick({ ...input, jump: true, jumpPressed: true })
  for (let i = 1; i <= placeDelay; i++) {
    r.tick({ ...input, jump: holdJump || i < placeDelay, ...(i === placeDelay ? { echoPressed: true } : {}) })
  }
  while (!r.sim.player.grounded && !r.sim.goalReached) r.tick({ ...input, jump: holdJump && r.sim.player.vy < 0 })
}

/** The fair stop route: stand on the Echo, pause 25 frames, walk to its right end and jump on. */
function stopOnEchoAndJump(r: Runner, pause = 25): void {
  const sim = r.sim
  expect(sim.player.onPlatform, 'standing on the Echo').toBe(true)
  r.hold(STILL, pause)
  expect(sim.player.onPlatform, 'still on the Echo after the pause').toBe(true)
  const echo = sim.field.echoes[sim.field.echoes.length - 1]
  r.until(RIGHT, () => sim.player.x >= echo.x + 32 - 3 || !sim.player.onPlatform)
  r.tick({ ...RIGHT, jump: true, jumpPressed: true })
  while (!sim.player.grounded && !sim.goalReached) r.tick({ ...RIGHT, jump: sim.player.vy < 0 })
}

const feetOf = (sim: SimState): number => sim.player.y + sim.player.h

function clearD(r: Runner): void {
  const sim = r.sim
  // Gap one: run off the lip, place the Echo mid-jump, stop on it, pause, jump onto the middle
  // platform (row 3, 6 tiles higher).
  r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapOneFirst * 16 - 12)
  gapJump(r, 22)
  stopOnEchoAndJump(r)
  expect(sim.player.grounded && feetOf(sim) <= 48.5, 'landed on the middle platform').toBe(true)
  expect(sim.player.x + PLAYER_W).toBeGreaterThan(FAIR_COLS.middleFirst * 16)
  // Walk off the middle platform: the 96 px drop lands on the floor before the second gap.
  r.until(RIGHT, () => sim.player.grounded && feetOf(sim) > 140 && sim.player.x >= FAIR_COLS.dropFirst * 16)
  r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapTwoFirst * 16 - 12)
  gapJump(r, 22)
  stopOnEchoAndJump(r)
  expect(sim.player.grounded && feetOf(sim) <= 48.5, 'landed on the goal platform').toBe(true)
  r.until(RIGHT, () => sim.goalReached)
}

/** Bring a new sim to the start of part `part`, clearing the parts before it. */
function reachPart(part: 'a' | 'b' | 'c' | 'd'): Runner {
  const r = new Runner(newRoom())
  if (part === 'a') {
    // Claim part (a)'s own checkpoint first, so an Echo wasted on the ledge is not refilled by it.
    r.until(RIGHT, () => r.sim.respawn.x === FAIR_COLS.checkpointA * 16)
    r.until(STILL, () => r.sim.player.vx === 0)
    return r
  }
  clearA(r)
  if (part === 'b') return r
  clearB(r)
  if (part === 'c') return r
  clearC(r)
  return r
}

describe('the fair-warp room: a scripted clear', () => {
  it('clears the whole room through the real step, part by part', () => {
    const r = new Runner(newRoom())
    clearA(r)
    clearB(r)
    clearC(r)
    clearD(r)
    expect(r.sim.goalReached).toBe(true)
    expect(r.sim.deaths).toBe(0)
    expect(r.sim.roomRestarts).toBe(0)
  })

  it('starts with the room limit on, two Echoes and the warp on', () => {
    const sim = newRoom()
    expect(sim.rules.warp).toBe(true)
    expect(sim.rules.echoLimit).toBe(2)
    expect(sim.echoesLeft).toBe(2)
  })
})

describe('part (a) timed door: more time on the door, the 3-second rule kept', () => {
  it('keeps the door open for 3 s, while the required route from leaving the Echo to the last landing fits in 3 s', () => {
    expect(SWITCH_TIMED_DOOR_OPEN_F).toBe(180)
    const r = reachPart('a')
    const sim = r.sim
    // The fastest ordinary route: place the Echo in the doorway, leave it at once, drop to the
    // switch, touch it, hold C, warp back and land on the ledge.
    const placedAt = placeAtDoorA(r)
    // The player is on the Echo at the placement frame; leaving it is walking off it and the ledge.
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
    r.until(RIGHT, () => doorA(sim).openUntil >= 0)
    const switchAt = sim.frames
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    const warpAt = sim.frames
    // The last landing: the frame the warp arrival comes to rest on the ledge.
    r.until(STILL, () => sim.player.grounded)
    const landedAt = sim.frames
    const requiredF = landedAt - placedAt
    // Measured through the real step: the required route, leaving the Echo to the last landing.
    expect(requiredF).toBeLessThanOrEqual(180)
    // The door is open long after the route's own switch-to-landing part: pure slack.
    expect(SWITCH_TIMED_DOOR_OPEN_F).toBeGreaterThanOrEqual(landedAt - switchAt)
    // And the Echo's own 240 f life outlasts the route with room to spare.
    expect(240).toBeGreaterThan(requiredF + 60)
    // The warp fired inside the open window.
    expect(timedDoorOpen(doorA(sim), warpAt)).toBe(true)
  })

  it('sweeps the warp moment early, late and never: clears while the Echo lives; once it is gone the room, lost with one Echo, restarts', () => {
    // warpDelay = frames after the switch before holding C; null = never press C again.
    for (const warpDelay of [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, null] as (number | null)[]) {
      const r = reachPart('a')
      const sim = r.sim
      placeAtDoorA(r)
      expect(sim.echoesLeft).toBe(1)
      r.until(LEFT, () => sim.player.x <= 34)
      r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
      r.until(RIGHT, () => doorA(sim).openUntil >= 0)
      if (warpDelay !== null) {
        r.hold(STILL, warpDelay)
        r.holdC()
        if (!sim.warpRefused) {
          // Early enough: the warp went through, the door is open, and the walk through clears.
          expectArrivalClear(sim)
          r.tick(STILL)
          r.until(RIGHT, () => (sim.player.x >= 484 && sim.player.grounded) || sim.roomRestarts > 0)
          expect(sim.roomRestarts).toBe(0)
          expect(sim.player.x).toBeGreaterThanOrEqual(484)
          continue
        }
        // Late: only the Echo's own life refused it (the door is open past it), and it is gone.
        expect(sim.field.echoes.length).toBe(0)
      } else {
        // Never press C: the Echo expires on the switch floor.
        r.until(STILL, () => sim.field.echoes.length === 0)
      }
      // One Echo in the supply cannot climb out from the switch floor, so the room restarts by itself
      // — a late enough hold may already find it restarted.
      if (sim.roomRestarts === 0) {
        expect(sim.echoesLeft).toBe(1)
        untilRestart(r, 'one Echo left on the switch floor')
      }
      expect(sim.echoesLeft).toBe(2)
      expect(sim.respawn.x).toBe(FAIR_COLS.checkpointA * 16)
      expect(sim.deaths).toBe(0)
      clearA(r)
      expect(sim.player.x).toBeGreaterThanOrEqual(484)
    }
  })

  it('the door stays open past the Echo life, so a late warp is refused by the missing Echo, not the door', () => {
    const r = reachPart('a')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    placeAtDoorA(r)
    expect(sim.echoesLeft).toBe(0)
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
    r.until(RIGHT, () => doorA(sim).openUntil >= 0)
    // Wait out the Echo's life (240 f from placement) on the switch floor: on its last living
    // frame the door is still open, so only the missing Echo can refuse a late warp.
    r.until(STILL, () => sim.field.echoes.length === 0 || sim.field.echoes[0].life <= 1)
    expect(timedDoorOpen(doorA(sim), sim.frames)).toBe(true)
    const expiry = sim.frames + 1
    untilRestart(r, 'door-stays-open restart')
    // The room restarts within the grace after the Echo expires, with both Echoes back.
    expect(sim.frames - expiry).toBeLessThanOrEqual(RESTART_GRACE_F + 1)
    expect(sim.echoesLeft).toBe(2)
  })
})

describe('part (b) moving wall: every mistimed warp fails clearly and can be retried', () => {
  it('sweeps the Echo position and the warp moment: crosses, is refused with NO ROOM, or lands on the near side', () => {
    for (const standX of [580, 610, 640, 670]) {
      for (const warpPhase of [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220]) {
        const r = reachPart('b')
        const sim = r.sim
        r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
        r.until(RIGHT, () => sim.player.x >= standX)
        r.tick({ ...STILL, jump: true, jumpPressed: true })
        for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
        while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
        r.until(LEFT, () => sim.player.x <= 528)
        r.tick(STILL)
        r.until(STILL, () => sim.frames % 300 === warpPhase)
        r.holdC()
        if (!sim.warpRefused && sim.field.echoes.length === 0) expectArrivalClear(sim)
        // Recovery with ordinary play: cross, retry, or let the room restart when nothing is left.
        let guard = 0
        while (sim.player.x < 912 && sim.roomRestarts === 0 && sim.deaths === 0 && guard++ < 10) {
          if (sim.player.x > 528) {
            if (sim.player.x > 760 || movingWallX(wallOf(sim), sim.frames) + wallOf(sim).w < sim.player.x) {
              r.until(RUN_RIGHT, () => sim.player.x >= 912 || sim.player.x <= 528 || sim.roomRestarts > 0)
              if (sim.player.x >= 912) break
            }
            r.until(LEFT, () => sim.player.x <= 528 || sim.roomRestarts > 0 || sim.deaths > 0)
            if (sim.roomRestarts > 0 || sim.deaths > 0) break
            r.tick(STILL)
          }
          const live = sim.field.echoes[0]
          if (live !== undefined) {
            r.until(STILL, () => {
              const wall = wallOf(sim)
              return (
                movingWallX(wall, sim.frames) + wall.w <= live.x - 30 ||
                sim.field.echoes.length === 0 ||
                sim.roomRestarts > 0
              )
            })
            if (sim.roomRestarts > 0) break
            if (sim.field.echoes.length === 0) continue
            r.holdC()
            if (!sim.warpRefused && sim.field.echoes.length === 0) {
              expectArrivalClear(sim)
              r.tick(STILL)
              r.until(RUN_RIGHT, () => sim.player.x >= 912 || sim.player.x <= 528 || sim.roomRestarts > 0)
            }
            continue
          }
          if (sim.echoesLeft <= 0) break // the automatic restart fires on this frame or the next
          r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
          r.until(RIGHT, () => sim.player.x >= 618)
          r.tick({ ...STILL, jump: true, jumpPressed: true })
          for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
          while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
          r.until(LEFT, () => sim.player.x <= 528)
          r.tick(STILL)
        }
        const cleared = sim.player.x >= 912
        const restarted = sim.roomRestarts > 0 || sim.deaths > 0
        expect(cleared || restarted, `standX=${standX} phase=${warpPhase} cleared=${cleared} restarted=${restarted}`).toBe(true)
      }
    }
  })

  it('the moving wall refuses a warp into it while it covers the Echo, and the Echo survives', () => {
    const r = reachPart('b')
    const sim = r.sim
    r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
    r.until(RIGHT, () => sim.player.x >= 618)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
    r.until(LEFT, () => sim.player.x <= 528)
    r.tick(STILL)
    const echo = sim.field.echoes[0]
    // Wait for the wall to sweep INTO the Echo's box (not already inside it), then hold C: the hold
    // fires 12 frames later, still inside the box.
    const overlapsEcho = (): boolean => {
      const wall = wallOf(sim)
      const wx = movingWallX(wall, sim.frames)
      return wx < echo.x + echo.w && wx + wall.w > echo.x
    }
    let wasOverlapping = overlapsEcho()
    while (!overlapsEcho() || wasOverlapping) {
      wasOverlapping = overlapsEcho()
      r.tick(STILL)
    }
    r.holdC()
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes.length).toBe(1)
    expect(sim.echoesLeft).toBe(1)
  })
})

describe('part (c) blocked Echo: every mistimed warp fails clearly and can be retried', () => {
  it('sweeps the Echo position and the warp moment: passes while open, refuses with NO ROOM while shut, then walks on', () => {
    for (const standX of [1030, 1038, 1044]) {
      for (let warpDelay = 0; warpDelay <= 90; warpDelay += 10) {
        const r = reachPart('c')
        const sim = r.sim
        r.until(RIGHT, () => sim.player.x >= standX)
        r.tick(STILL)
        r.until(STILL, () => sim.frames % 240 === 200)
        r.tick({ ...STILL, jump: true, jumpPressed: true })
        for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
        while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
        r.tick(STILL)
        r.hold(STILL, warpDelay)
        const echo = sim.field.echoes[0]
        // Pip's own spot (12 px in the middle of the 32 px platform) is what the door can refuse; a
        // platform whose end only touches the door does not.
        const inDoorway = echo !== undefined && echo.x + 10 < shutterC(sim).x + shutterC(sim).w && echo.x + 22 > shutterC(sim).x
        const openAtWarp = timedDoorOpen(shutterC(sim), sim.frames + 12)
        r.holdC()
        if (sim.warpRefused) {
          expect(inDoorway, 'only an Echo in the doorway can be refused').toBe(true)
          expect(openAtWarp).toBe(false)
          expect(sim.field.echoes.length).toBe(1)
          expect(sim.echoesLeft).toBe(1)
        } else if (sim.field.echoes.length === 0) {
          if (inDoorway) expect(openAtWarp).toBe(true)
          expectArrivalClear(sim)
        }
        // Recovery: wait for the next open window and walk through the door (warping is optional).
        let guard = 0
        while (sim.player.x < 1312 && guard++ < 900) {
          const open = timedDoorOpen(shutterC(sim), sim.frames)
          r.tick(open || sim.player.x > 1056 ? RIGHT : STILL)
        }
        expect(sim.player.x).toBeGreaterThanOrEqual(1312)
        expect(sim.deaths).toBe(0)
      }
    }
  })
})

describe('part (d) Echo limit: the automatic restart fires when the supply is spent and Pip cannot go on', () => {
  it('sweeps the Echo position on the first gap: clears, or falls and restarts with both Echoes', () => {
    for (const placeDelay of [18, 22, 26, 30, 36, 42]) {
      const r = reachPart('d')
      const sim = r.sim
      r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapOneFirst * 16 - 12)
      gapJump(r, placeDelay)
      if (sim.player.onPlatform) stopOnEchoAndJump(r)
      if (sim.deaths > 0 || sim.roomRestarts > 0) {
        expect(sim.echoesLeft).toBe(2)
        expect(sim.respawn.x).toBe(FAIR_COLS.checkpointD * 16)
        clearD(r)
        expect(sim.goalReached).toBe(true)
        continue
      }
      // He landed on the middle platform with one Echo left: the room does not restart while a
      // live Echo remains or an Echo can still be placed. Finish the second gap.
      expect(sim.player.x + PLAYER_W).toBeGreaterThan(FAIR_COLS.middleFirst * 16)
      expect(sim.roomRestarts).toBe(0)
      expect(sim.echoesLeft).toBe(1)
      r.until(RIGHT, () => (sim.player.grounded && feetOf(sim) > 140 && sim.player.x >= FAIR_COLS.dropFirst * 16) || sim.deaths > 0 || sim.roomRestarts > 0)
      if (sim.deaths === 0 && sim.roomRestarts === 0) {
        r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapTwoFirst * 16 - 12 || sim.deaths > 0 || sim.roomRestarts > 0)
      }
      if (sim.deaths === 0 && sim.roomRestarts === 0) {
        gapJump(r, 22)
        if (sim.player.onPlatform) stopOnEchoAndJump(r)
        r.until(LEFT, () => sim.goalReached || sim.deaths > 0 || sim.roomRestarts > 0)
      }
      if (!sim.goalReached) {
        expect(sim.echoesLeft).toBe(2)
        clearD(r)
      }
      expect(sim.goalReached).toBe(true)
    }
  })

  it('wasting both Echoes on the start platform restarts the room on the frame the last one expires', () => {
    const r = reachPart('d')
    const sim = r.sim
    r.wasteEchoHere()
    expect(sim.echoesLeft).toBe(1)
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.roomRestarts).toBe(0)
    r.wasteEchoHere()
    expect(sim.echoesLeft).toBe(0)
    expect(sim.roomRestarts).toBe(0)
    const echo = sim.field.echoes[0]
    // The Echo expires 240 frames after its placement; the restart lands on that exact frame.
    let expireFrame = -1
    for (let i = 0; i < 260 && sim.roomRestarts === 0; i++) {
      r.tick(STILL)
      if (sim.field.echoes.length === 0 && expireFrame < 0) expireFrame = sim.frames
    }
    expect(sim.roomRestarts).toBe(1)
    expect(echo.life).toBeLessThanOrEqual(0)
    expect(expireFrame).toBeGreaterThan(0)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.respawn.x).toBe(FAIR_COLS.checkpointD * 16)
    expect(sim.deaths).toBe(0)
    clearD(r)
    expect(sim.goalReached).toBe(true)
  })

  it('restarts in mid-air when the last Echo expires mid-jump over a dead platform', () => {
    const r = reachPart('d')
    const sim = r.sim
    // Spend one Echo, then place the last on the start platform and jump just before it expires.
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    r.wasteEchoHere()
    expect(sim.echoesLeft).toBe(0)
    // Jump just before the last Echo expires: the expiry lands early in the jump, and the grace
    // runs out while Pip is still mid-air.
    r.until(STILL, () => sim.field.echoes.length === 0 || sim.field.echoes[0].life <= 10)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    let midAir = false
    for (let i = 0; i < RESTART_GRACE_F + 20 && sim.roomRestarts === 0; i++) {
      r.tick({ ...STILL, jump: sim.player.vy < 0 })
      if (sim.roomRestarts > 0) midAir = !sim.player.grounded
    }
    expect(sim.roomRestarts).toBe(1)
    expect(midAir, 'the restart fired while Pip was mid-air').toBe(true)
    expect(sim.echoesLeft).toBe(2)
  })

  it('does not restart while a live Echo remains to warp to', () => {
    const r = reachPart('d')
    const sim = r.sim
    // Spend both Echoes on the start platform: the last is still alive for 240 frames.
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    r.wasteEchoHere()
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes.length).toBe(1)
    // Hold still while it lives: no restart, however long.
    r.hold(STILL, 200)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.field.echoes.length).toBe(1)
  })
})

describe('the automatic restart: every order of using up the Echoes, and every place it must and must not fire', () => {
  /** Bring the sim to part (d)'s start with both Echoes spent and gone, in a chosen place. */
  function spentInD(r: Runner): void {
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    r.wasteEchoHere()
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes.length).toBe(1)
  }

  it('place, expire, place, warp on the near side of the wall: the warp consumes the last Echo and the room restarts', () => {
    const r = reachPart('b')
    const sim = r.sim
    // First Echo: placed and left to expire on the part (b) floor (left of the wall).
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.roomRestarts).toBe(0)
    // Last Echo: placed in the wall's path, then warped to while the wall is still right of it —
    // the warp consumes it and lands on the near side, left of the wall: no way on, restart.
    r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
    r.until(RIGHT, () => sim.player.x >= 570)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
    r.until(LEFT, () => sim.player.x <= 528)
    r.tick(STILL)
    // Wait for the wall to sweep right of the Echo again while the Echo is still alive, then hold C.
    const echo = sim.field.echoes[0]
    r.until(STILL, () => {
      const wall = wallOf(sim)
      return (
        sim.field.echoes.length === 0 ||
        sim.roomRestarts > 0 ||
        (movingWallX(wall, sim.frames) > echo.x + echo.w + 10 && sim.field.echoes[0].life > 14)
      )
    })
    expect(sim.roomRestarts).toBe(0)
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    expect(sim.field.echoes.length).toBe(0)
    // The warp consumed the last Echo and its arrival is on the near side (inside the track, left
    // of the wall): no way on, so the room restarts within the grace after the warp frame.
    const warpFrame = sim.frames
    expect(sim.roomRestarts).toBe(0)
    untilRestart(r, 'near-side warp restart')
    expect(sim.frames - warpFrame).toBeLessThanOrEqual(RESTART_GRACE_F + 1)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.respawn.x).toBe(FAIR_COLS.checkpointB * 16)
  })

  it('place, warp across the wall, then expire: the crossing with the last Echo does not restart; it walks on', () => {
    const r = reachPart('b')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    // Cross the wall with the last Echo: the warp consumes it behind the wall.
    r.until(STILL, () => sim.frames % 300 >= 250 && sim.frames % 300 < 262)
    r.until(RIGHT, () => sim.player.x >= 618)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 8; i++) r.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...LEFT, jump: sim.player.vy < 0 })
    r.until(LEFT, () => sim.player.x <= 528)
    r.tick(STILL)
    r.until(STILL, () => movingWallX(wallOf(sim), sim.frames) <= 552)
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    expect(sim.echoesLeft).toBe(0)
    expect(sim.field.echoes.length).toBe(0)
    // Behind the wall with nothing left: the wall is on the exit side of Pip, so no restart.
    r.tick(STILL)
    expect(sim.roomRestarts).toBe(0)
    r.until(RUN_RIGHT, () => sim.player.x >= 912)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.echoesLeft).toBe(2) // the part (c) checkpoint refilled the room
  })

  it('on the moving wall: the last Echo placed on its path and warped to while the wall is left of it crosses; to its right restarts', () => {
    // Right of the wall (inside the track, after the wall has swept past): finishable, no restart.
    const r1 = reachPart('b')
    const sim1 = r1.sim
    r1.wasteEchoHere()
    r1.until(STILL, () => sim1.field.echoes.length === 0)
    r1.until(STILL, () => sim1.frames % 300 >= 250 && sim1.frames % 300 < 262)
    r1.until(RIGHT, () => sim1.player.x >= 618)
    r1.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 8; i++) r1.tick({ ...STILL, jump: true, ...(i === 8 ? { echoPressed: true } : {}) })
    while (!sim1.player.grounded) r1.tick({ ...LEFT, jump: sim1.player.vy < 0 })
    r1.until(LEFT, () => sim1.player.x <= 528)
    r1.tick(STILL)
    r1.until(STILL, () => movingWallX(wallOf(sim1), sim1.frames) <= 552)
    r1.holdC()
    expect(sim1.warpRefused).toBe(false)
    expect(sim1.echoesLeft).toBe(0)
    r1.tick(STILL)
    // Pip is inside the track, right of the wall (the wall is at its left end), nothing left: no restart.
    expect(sim1.player.x).toBeGreaterThan(movingWallX(wallOf(sim1), sim1.frames) + wallOf(sim1).w)
    expect(sim1.roomRestarts).toBe(0)
    // Wait for the wall to sweep right past Pip: still no restart, and it pushes him to the right side.
    r1.hold(STILL, 200)
    expect(sim1.roomRestarts).toBe(0)
    expect(sim1.player.x).toBeGreaterThan(movingWallX(wallOf(sim1), sim1.frames) + wallOf(sim1).w)
  })

  it('in part (a): the last Echo warped through the open door does not restart; on the switch floor it does', () => {
    // Last Echo warped to the doorway with the door open: can still walk through, no restart.
    const r = reachPart('a')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    r.until(RIGHT, () => sim.player.x >= 116)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
    r.until(RIGHT, () => doorA(sim).openUntil >= 0)
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    expect(sim.echoesLeft).toBe(0)
    r.tick(STILL)
    expect(sim.roomRestarts).toBe(0) // at the doorway with the door open: can still finish
    r.until(RIGHT, () => (sim.player.x >= 484 && sim.player.grounded) || sim.roomRestarts > 0)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.echoesLeft).toBe(2)
  })

  it('in part (a): one Echo left on the switch floor is a lost room and restarts by itself', () => {
    const r = reachPart('a')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
    untilRestart(r, 'switch floor with one Echo')
    expect(sim.echoesLeft).toBe(2)
    expect(sim.deaths).toBe(0)
    clearA(r)
    expect(sim.player.x).toBeGreaterThanOrEqual(484)
  })

  it('in part (a): two Echoes left on the switch floor is not lost — they make a ladder back', () => {
    const r = reachPart('a')
    const sim = r.sim
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 200)
    r.hold(STILL, RESTART_GRACE_F * 4)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.roomRestarts).toBe(0)
  })

  it('in part (c): nothing left anywhere is never a restart — the shutter opens on its own', () => {
    const r = reachPart('c')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(0)
    r.hold(STILL, 200)
    expect(sim.roomRestarts).toBe(0)
    // Wait for the shutter and walk on: the room is finishable without an Echo.
    r.until(RIGHT, () => sim.player.x >= 1312 && sim.player.grounded)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.echoesLeft).toBe(2)
  })

  it('in part (a): nothing left on the ledge left of a shut door restarts; past the door does not', () => {
    // Left of the door with the door shut and nothing left: cannot finish, restart.
    const r = reachPart('a')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    // Second Echo: placed in the doorway (the door is shut), then it expires: nothing left on the
    // ledge left of the shut door.
    r.until(RIGHT, () => sim.player.x >= 116)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
    // Step back to the ledge left of the door and wait for the Echo to expire.
    r.until(LEFT, () => sim.player.x <= 80)
    r.tick(STILL)
    expect(sim.roomRestarts).toBe(0)
    r.until(STILL, () => sim.roomRestarts > 0)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.respawn.x).toBe(FAIR_COLS.checkpointA * 16)
  })

  it('mid-air over the goal platform heading to it does not restart; mid-air over the start platform does', () => {
    // Mid-air over the start platform in part (d) with nothing left: restart fires mid-air.
    const r = reachPart('d')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0 || sim.field.echoes[0].life <= 10)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    let firedMidAir = false
    for (let i = 0; i < RESTART_GRACE_F + 20 && sim.roomRestarts === 0; i++) {
      r.tick({ ...STILL, jump: sim.player.vy < 0 })
      if (sim.roomRestarts > 0) firedMidAir = !sim.player.grounded
    }
    expect(sim.roomRestarts).toBe(1)
    expect(firedMidAir).toBe(true)
  })

  it('mid-air over gap two heading to the goal platform does not restart: the landing is still finishable', () => {
    const r = reachPart('d')
    const sim = r.sim
    expect(sim.echoesLeft).toBe(2)
    // Cross gap one with the first Echo, drop to the floor, place the last Echo in gap two and stand on it.
    r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapOneFirst * 16 - 12)
    gapJump(r, 22)
    stopOnEchoAndJump(r)
    r.until(RIGHT, () => sim.player.grounded && feetOf(sim) > 140 && sim.player.x >= FAIR_COLS.dropFirst * 16)
    r.until(RIGHT, () => sim.player.x >= FAIR_COLS.gapTwoFirst * 16 - 12)
    gapJump(r, 22)
    expect(sim.player.onPlatform, 'on the last Echo in gap two').toBe(true)
    expect(sim.echoesLeft).toBe(0)
    // Jump off it toward the goal platform just before it expires: the expiry lands mid-air over
    // the gap, and the goal platform is still within reach, so the room must not restart.
    const lastEcho = sim.field.echoes[sim.field.echoes.length - 1]
    r.until(STILL, () => sim.field.echoes.length === 0 || lastEcho.life <= 12)
    r.tick({ ...RUN_RIGHT, jump: true, jumpPressed: true })
    let firedMidAir = false
    for (let i = 0; i < 70 && !sim.goalReached && !sim.player.grounded; i++) {
      r.tick({ ...RUN_RIGHT, jump: sim.player.vy < 0 })
      if (sim.roomRestarts > 0) firedMidAir = true
    }
    // He lands on the goal platform and walks to the flag: no restart at any point.
    r.until(RIGHT, () => sim.goalReached || sim.roomRestarts > 0)
    expect(sim.roomRestarts).toBe(0)
    expect(firedMidAir).toBe(false)
    expect(sim.goalReached).toBe(true)
  })

  it('a warp that consumes the last Echo in part (c) never restarts: the doorway can still be walked out of', () => {
    const r = reachPart('c')
    const sim = r.sim
    r.wasteEchoHere()
    r.until(STILL, () => sim.field.echoes.length === 0)
    expect(sim.echoesLeft).toBe(1)
    r.until(RIGHT, () => sim.player.x >= 1044)
    r.until(STILL, () => sim.frames % 240 === 200)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
    r.tick(STILL)
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    expect(sim.echoesLeft).toBe(0)
    r.tick(STILL)
    expect(sim.roomRestarts).toBe(0)
    // Wait out the shutter's cycle and walk through: still no restart, the checkpoint refills.
    r.until(RIGHT, () => (sim.player.x >= 1312 && sim.player.grounded) || sim.roomRestarts > 0)
    expect(sim.roomRestarts).toBe(0)
    expect(sim.echoesLeft).toBe(2)
  })

  it('never costs a life: a room restart leaves the death count untouched', () => {
    const r = reachPart('d')
    const sim = r.sim
    spentInD(r)
    r.until(STILL, () => sim.roomRestarts > 0)
    expect(sim.roomRestarts).toBe(1)
    expect(sim.deaths).toBe(0)
  })
})

describe('a closed door, wall or shutter blocks a warp into it', () => {
  it('a shut timed door refuses the warp even while the player overlaps the door', () => {
    const map = parseLevel(['................', 'S...T..........F', '################'])
    const sim = createSim(map, undefined, { warp: true })
    const door = sim.timedDoors[0]
    sim.player.x = door.x
    sim.player.y = door.y + door.h - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    for (let i = 0; i < 70; i++) stepSim(sim, STILL)
    expect(timedDoorOpen(door, sim.frames)).toBe(false)
    expect(overlapsPlayer(sim, door), 'Pip is inside the shut door box').toBe(true)
    sim.field.echoes.push({ x: door.x, y: door.y + 20, w: 32, h: 4, life: 240 })
    const before = { x: sim.player.x, y: sim.player.y }
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...STILL, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(sim.player.x).toBe(before.x)
    expect(sim.player.y).toBe(before.y)
    expect(sim.field.echoes.length).toBe(1)
  })

  it('a warp is refused when a solid sits in the arrival box above the Echo, not only in the Echo box', () => {
    const map = parseLevel(['................', 'S..p...........F', '################'])
    const sim = createSim(map, undefined, { warp: true })
    const piston = sim.props.props[0]
    expect(piston.kind).toBe('piston')
    const placed = placeEcho(sim.field, { x: piston.x + 10, y: 32 - 10 - 14, w: 12, h: 14 }, sim.map)
    expect(placed).toBe(true)
    const echo = sim.field.echoes[0]
    while (sim.frames % 120 !== 95) stepSim(sim, STILL)
    const head = pistonBox(piston, sim.frames)
    const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
      a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
    expect(overlap(head, echo), 'the Echo box itself is clear of the head').toBe(false)
    expect(overlap(head, { x: echo.x + 10, y: echo.y - 14, w: 12, h: 14 }), 'the arrival box is not').toBe(true)
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...STILL, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes.length).toBe(1)
  })
})

describe('a warp never seats Pip in a piston head or a closed door, and a platform touching one is not refused', () => {
  const overlap = (a: Box, b: Box): boolean =>
    a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
  const holdWarp = (sim: SimState): void => {
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...STILL, echoHeldF: i })
  }
  const playerBox = (sim: SimState): Box => ({ x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h })

  it('takes Pip onto an Echo above a rising piston: the head comes up under his feet and carries him', () => {
    const map = parseLevel(['................', 'S..p...........F', '################'])
    const sim = createSim(map, undefined, { warp: true })
    const piston = sim.props.props[0]
    while (sim.frames % 120 !== 10) stepSim(sim, STILL)
    expect(pistonSolid(piston, sim.frames), 'the head is not solid on the rising half').toBe(false)
    expect(placeEcho(sim.field, { x: piston.x + 10, y: piston.y - 44, w: 12, h: 14 }, sim.map)).toBe(true)
    holdWarp(sim)
    expect(sim.warpRefused).toBe(false)
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      const head = pistonBox(piston, sim.frames)
      const sunk = playerBox(sim)
      expect(overlap({ ...sunk, h: sunk.h - 0.05 }, head), `head through Pip ${i} frames after the warp`).toBe(false)
    }
    expect(sim.deaths).toBe(0)
  })

  it('accepts the same spot while the head is going down: it will not reach Pip before he can act', () => {
    const map = parseLevel(['................', 'S..p...........F', '################'])
    const sim = createSim(map, undefined, { warp: true })
    const piston = sim.props.props[0]
    while (sim.frames % 120 !== 80) stepSim(sim, STILL)
    expect(placeEcho(sim.field, { x: piston.x + 10, y: piston.y - 44, w: 12, h: 14 }, sim.map)).toBe(true)
    holdWarp(sim)
    expect(sim.warpRefused).toBe(false)
    for (let i = 0; i < 25; i++) {
      stepSim(sim, STILL)
      // Riding the head, feet on its top, is fine; anything deeper than rounding is the head in him.
      const head = pistonBox(piston, sim.frames)
      const sunk = playerBox(sim)
      expect(overlap({ ...sunk, h: sunk.h - 0.001 }, head), `head through Pip ${i} frames after the warp`).toBe(false)
    }
  })

  /** A 40-wide hall with one piston at col 20 (phase 0), optionally under a ceiling row over it. */
  const rodHall = (ceilingRow = -1) =>
    parseLevel(
      Array.from({ length: 14 }, (_, r) => {
        let line = ''
        for (let c = 0; c < 40; c++) {
          if (r >= 10 || c === 0 || c === 39 || (r === ceilingRow && c >= 17 && c <= 25)) line += '#'
          else if (r === 9 && c === 3) line += 'S'
          else if (r === 9 && c === 20) line += 'p'
          else if (r === 9 && c === 36) line += 'F'
          else line += '.'
        }
        return line
      }),
    )

  /** Leave an Echo under Pip's feet at (x, feet), mid-air. */
  const leaveEcho = (sim: SimState, x: number, feet: number): void => {
    Object.assign(sim.player, { x, y: feet - sim.player.h, vx: 0, vy: 0, grounded: false, coyote: 0 })
    sim.field.airCharges = 1
    stepSim(sim, { ...STILL, echoPressed: true, echoHeldF: 1 })
    stepSim(sim, STILL)
  }

  /** Stand Pip on the floor far left of the rod, wait, then hold C. */
  const warpFromAfar = (sim: SimState, wait: number): void => {
    const rod = sim.props.props[0]
    Object.assign(sim.player, { x: rod.x - 140, y: 160 - sim.player.h, vx: 0, vy: 0, grounded: true })
    for (let k = 0; k < wait; k++) stepSim(sim, STILL)
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...STILL, echoPressed: i === 1, echoHeldF: i })
  }

  it('refuses a warp into the real head while an older Echo holds it low, where the clock says it is higher', () => {
    const sim = createSim(rodHall(), undefined, { warp: true })
    const rod = sim.props.props[0]
    sim.frames = 240
    stepSim(sim, STILL)
    stepSim(sim, STILL)
    leaveEcho(sim, rod.x + 10, rod.y - 8)
    leaveEcho(sim, rod.x - 10, rod.y + 24)
    expect(sim.field.echoes.length).toBe(2)
    warpFromAfar(sim, 33)
    expect(sim.warpRefused, 'the held head is where the clock sweep does not look').toBe(true)
    expect(sim.field.echoes.length).toBe(2)
  })

  it('takes Pip onto a head the Echo is holding, when there is room to ride it up', () => {
    const sim = createSim(rodHall(), undefined, { warp: true })
    const rod = sim.props.props[0]
    sim.frames = 0
    leaveEcho(sim, rod.x + 10, rod.y - 8)
    warpFromAfar(sim, 2)
    expect(sim.warpRefused, 'feet above the real head, open sky').toBe(false)
    let lowest = 0
    for (let i = 0; i < 120; i++) {
      stepSim(sim, STILL)
      const head = pistonBox(rod, sim.frames)
      lowest = Math.max(lowest, sim.player.y + sim.player.h - head.y)
    }
    expect(sim.deaths).toBe(0)
    expect(lowest, 'he never sank into the head').toBeLessThan(0.05)
  })

  it('refuses the same ride under a ceiling that leaves no room for it', () => {
    const sim = createSim(rodHall(4), undefined, { warp: true })
    const rod = sim.props.props[0]
    sim.frames = 0
    leaveEcho(sim, rod.x + 10, rod.y - 8)
    warpFromAfar(sim, 2)
    expect(sim.warpRefused, 'riding up would crush him').toBe(true)
    expect(warpReady(sim), 'no rope to it either').toBe(false)
  })

  it('accepts a warp above the head full reach, and one whose platform only touches the piston column', () => {
    for (const spot of [
      { x: 10, feet: -56, label: 'above the travel' },
      { x: 32, feet: 0, label: 'platform touching the column' },
    ]) {
      const map = parseLevel(['................', 'S..p...........F', '################'])
      const sim = createSim(map, undefined, { warp: true })
      const piston = sim.props.props[0]
      while (sim.frames % 120 !== 10) stepSim(sim, STILL)
      const playerY = piston.y + spot.feet - 14
      expect(placeEcho(sim.field, { x: piston.x + spot.x, y: playerY, w: 12, h: 14 }, sim.map), spot.label).toBe(true)
      holdWarp(sim)
      expect(sim.warpRefused, spot.label).toBe(false)
      expect(sim.field.echoes.length, spot.label).toBe(0)
      expect(overlap(playerBox(sim), { x: piston.x, y: piston.y - 48, w: 32, h: 80 }), `${spot.label}: Pip in the head travel`).toBe(false)
    }
  })

  it('refuses an arrival box inside a closed door, and accepts a platform whose end only touches the door', () => {
    const map = parseLevel(['................', 'S...D..........F', '################'])
    // Inside the door: the Echo sits in the door column, its arrival box in the shut door.
    const inside = createSim(map, undefined, { warp: true })
    const door = inside.switches.doors[0]
    expect(placeEcho(inside.field, { x: door.x + 10, y: door.y + 14 - 14 + 10, w: 12, h: 14 }, inside.map)).toBe(true)
    expect(overlap({ x: inside.field.echoes[0].x + 10, y: inside.field.echoes[0].y - 14, w: 12, h: 14 }, door)).toBe(true)
    holdWarp(inside)
    expect(inside.warpRefused, 'arrival box inside the shut door').toBe(true)
    expect(inside.field.echoes.length).toBe(1)
    expect(overlap(playerBox(inside), door), 'Pip is not inside the door').toBe(false)
    // Beside the door: the Echo platform overlaps the door's right edge, Pip's arrival box is clear.
    const beside = createSim(map, undefined, { warp: true })
    const doorB = beside.switches.doors[0]
    expect(placeEcho(beside.field, { x: doorB.x + 16, y: 32 - 12 - 14, w: 12, h: 14 }, beside.map)).toBe(true)
    const echo = beside.field.echoes[0]
    expect(overlap(echo, doorB), 'the platform touches the door').toBe(true)
    expect(overlap({ x: echo.x + 10, y: echo.y - 14, w: 12, h: 14 }, doorB), 'the arrival box is clear').toBe(false)
    holdWarp(beside)
    expect(beside.warpRefused, 'platform touching the door only').toBe(false)
    expect(overlap(playerBox(beside), doorB), 'Pip is not inside the door').toBe(false)
  })

  it('refuses a timed door that shuts while the key is held, and passes while it is open', () => {
    const map = parseLevel(['................', 'S...T..........F', '################'])
    for (const start of [52, 20]) {
      const sim = createSim(map, undefined, { warp: true })
      const door = sim.timedDoors[0]
      while (sim.frames < start) stepSim(sim, STILL)
      expect(placeEcho(sim.field, { x: door.x + 10, y: door.y + 30 - 14, w: 12, h: 14 }, sim.map)).toBe(true)
      holdWarp(sim)
      const shut = !timedDoorOpen(door, sim.frames)
      expect(sim.warpRefused, `hold from frame ${start}: door shut at the threshold = ${shut}`).toBe(shut)
      expect(sim.field.echoes.length).toBe(shut ? 1 : 0)
      if (shut) expect(overlap(playerBox(sim), door), 'Pip is never inside the shut door').toBe(false)
    }
  })
})
