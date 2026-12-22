import { describe, expect, it } from 'vitest'
import { overlapsSolid } from '../physics/collision.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { FAIR_COLS, LEVEL_ROWS } from '../levels/test/test-fair-warp.level.ts'
import { simRulesFor } from '../levels/sim-rules.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'
import { pistonBox } from './props.ts'
import { placeEcho } from '../echo/echo.ts'
import { timedDoorOpen } from './timed-door.ts'
import { movingWallX } from './walls.ts'

// The fair-warp test room, driven through the real `stepSim`: a scripted clear of the whole room,
// and the mistimed sweeps of each part — the warp moment and the Echo position — proving that every
// run either succeeds or fails in a way the player can see and retry, never stuck or inside a solid.
//
// "Stuck" is the room's own definition: no input leads on and nothing restarts the part. Every swept
// run is followed by a recovery that only uses ordinary play — walk into the pit, step off the switch
// and back on, wait for the shutter — and must end in a clear or a room restart.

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

/** How many Echoes are live (a function, so TypeScript does not narrow the array's length). */
function liveEchoes(sim: SimState): number {
  return sim.field.echoes.length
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

/**
 * A room driver: steps the sim, counts frames, and fails loudly on the two states the room must
 * never produce — inside a tile solid, or inside the moving wall.
 */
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
}

function newRoom(): SimState {
  return createSim(MAP, undefined, RULES)
}

// ---- the scripted clear of each part, from the part's checkpoint.

function clearA(r: Runner): void {
  const sim = r.sim
  r.until(RIGHT, () => sim.player.x >= 116)
  r.tick({ ...RIGHT, jump: true, jumpPressed: true })
  for (let i = 1; i <= 7; i++) r.tick({ ...RIGHT, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
  expect(sim.field.echoes.length, 'Echo placed in the doorway').toBe(1)
  while (!sim.player.grounded) r.tick({ ...RIGHT, jump: sim.player.vy < 0 })
  r.until(LEFT, () => sim.player.x <= 34)
  r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 170)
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
  // Wait for the shutter's cycle so the Echo is fresh when the door opens: it is placed as the
  // shut phase ends, and the warp fires inside the open window.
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

function clearD(r: Runner): void {
  const sim = r.sim
  r.until(RUN_RIGHT, () => sim.player.x >= 1376)
  r.jumpPlaceLand(RUN_RIGHT, 35)
  expect(sim.player.onPlatform, 'standing on the first Echo').toBe(true)
  r.jumpPlaceLand(RUN_RIGHT, 0)
  expect(sim.player.x + PLAYER_W, 'landed past the first gap').toBeGreaterThan(1552)
  r.until(RUN_RIGHT, () => sim.player.x >= 1760)
  r.jumpPlaceLand(RUN_RIGHT, 35)
  expect(sim.player.onPlatform, 'standing on the second Echo').toBe(true)
  r.jumpPlaceLand(RUN_RIGHT, 0)
  r.until(RIGHT, () => sim.goalReached)
}

/** Bring a new sim to the start of part `part`, clearing the parts before it. */
function reachPart(part: 'a' | 'b' | 'c' | 'd'): Runner {
  const r = new Runner(newRoom())
  if (part === 'a') return r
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

describe('part (a) timed door: every mistimed warp fails clearly and can be retried', () => {
  /** Walk off the lower floor's end into the pit: the room restarts at its checkpoint with all Echoes. */
  function pitRestartA(r: Runner): void {
    const sim = r.sim
    const deaths0 = sim.deaths
    let guard = 0
    // On the ledge left of the door: walk left off it onto the switch floor first.
    if (sim.player.y + sim.player.h <= 170 && sim.player.x < 140) {
      while (sim.player.x > 34 && guard++ < 400) r.tick(LEFT)
    }
    while (!sim.player.grounded && guard++ < 800) r.tick(STILL)
    // The lower floor ends at col 9: walking right off it drops out of the map.
    if (sim.player.y + sim.player.h > 170) {
      while (sim.deaths === deaths0 && guard++ < 1200) r.tick(RIGHT)
    }
    expect(sim.deaths).toBeGreaterThan(deaths0)
    expect(sim.echoesLeft).toBe(2)
  }

  /** Jump at the door and tap C to leave the Echo in the doorway. */
  function placeAtDoorA(r: Runner): void {
    const sim = r.sim
    if (sim.player.x < 116) r.until(RIGHT, () => sim.player.x >= 116)
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
  }

  /** Step off the switch plate and back onto it, so the switch-started door opens again. */
  function retriggerA(r: Runner): void {
    const sim = r.sim
    const sw = sim.switches.switches[0]
    const before = doorA(sim).openUntil
    // Let the slide from the last walk die out first: a held key slides ~40 px and would carry Pip
    // past the plate instead of stepping off and back on.
    let guard = 0
    while (sim.player.vx !== 0 && guard++ < 200) r.tick(STILL)
    if (overlapsPlayer(sim, sw)) {
      r.until(LEFT, () => !overlapsPlayer(sim, sw) || doorA(sim).openUntil !== before)
      if (doorA(sim).openUntil === before) {
        guard = 0
        while (sim.player.vx !== 0 && guard++ < 200) r.tick(STILL)
        r.until(RIGHT, () => doorA(sim).openUntil !== before)
      }
    } else if (sim.player.x < sw.x) {
      r.until(RIGHT, () => doorA(sim).openUntil !== before)
    } else {
      r.until(LEFT, () => doorA(sim).openUntil !== before)
    }
  }

  /** The ordinary retry from wherever the failed attempt left Pip: the switch, a new Echo, or the pit. */
  function retryA(r: Runner): void {
    const sim = r.sim
    const through = (): boolean => sim.player.x >= 484 && sim.player.grounded && sim.deaths === 0
    // Past the door (on the ledge right of it): part (a) is crossed; walk on to part (b)'s checkpoint.
    if (sim.player.x >= 140 && sim.player.y + sim.player.h <= 170) {
      r.until(RIGHT, () => through() || sim.deaths > 0 || sim.player.y + sim.player.h > 170)
      if (through()) return
    }
    // On the switch floor with an Echo still alive: step off the switch and back on, then warp.
    if (sim.player.y + sim.player.h > 170 && sim.field.echoes.length > 0) {
      retriggerA(r)
      r.holdC()
      if (!sim.warpRefused) {
        r.tick(STILL)
        r.until(RIGHT, () => through() || sim.player.y + sim.player.h > 170 || sim.deaths > 0)
      }
    }
    if (through()) return
    // On the ledge with an Echo still in the supply: leave a fresh Echo in the doorway and retry.
    if (sim.player.y + sim.player.h <= 170 && sim.echoesLeft > 0 && sim.field.echoes.length === 0 && sim.deaths === 0) {
      r.until(STILL, () => sim.player.grounded || sim.deaths > 0)
      if (sim.deaths === 0) {
        placeAtDoorA(r)
        if (liveEchoes(sim) === 1) {
          r.until(LEFT, () => sim.player.x <= 34)
          r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 170)
          r.until(RIGHT, () => doorA(sim).openUntil >= 0)
          r.holdC()
          if (!sim.warpRefused) {
            r.tick(STILL)
            r.until(RIGHT, () => through() || sim.player.y + sim.player.h > 170 || sim.deaths > 0)
          }
        }
      }
    }
    if (through()) return
    // Still not through: the pit restarts the room at its checkpoint, and the scripted clear runs.
    if (sim.deaths === 0) pitRestartA(r)
    clearA(r)
  }

  it('sweeps the Echo position and the warp moment: clears, refuses with NO ROOM, or restarts by the pit', () => {
    for (const standX of [104, 110, 116]) {
      for (const placeDelay of [3, 7, 11, 15]) {
        for (const warpDelay of [0, 20, 45, 70, 95, 130]) {
          const r = reachPart('a')
          const sim = r.sim
          r.until(RIGHT, () => sim.player.x >= standX)
          r.tick(STILL)
          r.tick({ ...STILL, jump: true, jumpPressed: true })
          for (let i = 1; i <= placeDelay; i++) {
            r.tick({ ...STILL, jump: true, ...(i === placeDelay ? { echoPressed: true } : {}) })
          }
          while (!sim.player.grounded) r.tick({ ...STILL, jump: sim.player.vy < 0 })
          r.tick(STILL)
          r.until(LEFT, () => sim.player.x <= 34)
          r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 170)
          r.until(RIGHT, () => doorA(sim).openUntil >= 0)
          r.hold(STILL, warpDelay)
          r.holdC()
          if (sim.warpRefused) {
            // Refused: the Echo is not consumed (or it had expired), and the room can still be retried.
            expect(sim.echoesLeft > 0 || sim.field.echoes.length > 0 || sim.roomRestarts > 0).toBe(true)
          } else if (sim.field.echoes.length === 0) {
            expectArrivalClear(sim)
          }
          const cleared = sim.player.x >= 484 && sim.deaths === 0 && sim.roomRestarts === 0
          if (!cleared) retryA(r)
          expect(sim.player.x).toBeGreaterThanOrEqual(484)
          expect(sim.deaths).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('a refused warp keeps the Echo, and stepping off and back on the switch clears the part', () => {
    const r = reachPart('a')
    const sim = r.sim
    placeAtDoorA(r)
    expect(sim.field.echoes.length).toBe(1)
    r.until(LEFT, () => sim.player.x <= 34)
    r.until(STILL, () => sim.player.grounded && sim.player.y + sim.player.h > 170)
    r.until(RIGHT, () => doorA(sim).openUntil >= 0)
    r.tick(STILL)
    // Wait for the door to shut while the Echo is still alive, then hold C: refused with NO ROOM.
    r.until(STILL, () => !timedDoorOpen(doorA(sim), sim.frames))
    r.holdC()
    expect(sim.warpRefused).toBe(true)
    expect(sim.field.echoes.length).toBe(1)
    expect(sim.echoesLeft).toBe(1)
    expect(timedDoorOpen(doorA(sim), sim.frames)).toBe(false)
    // Step off the switch and back on: the door opens again, and the warp goes through.
    retriggerA(r)
    r.holdC()
    expect(sim.warpRefused).toBe(false)
    expectArrivalClear(sim)
    r.tick(STILL)
    r.until(RIGHT, () => sim.player.x >= 484 && sim.player.grounded)
    expect(sim.player.x).toBeGreaterThanOrEqual(484)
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
        // Recovery with ordinary play: if the warp crossed (the wall is left of Pip), run to the
        // exit; if it was refused, wait for the wall to clear the Echo and warp again; if it landed
        // on the near side, wait for the wall to push Pip left and try again with a fresh Echo.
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
            // Wait until the wall is at its left end, clear of the Echo by enough that the 12-frame
            // hold still fires clear; an Echo too near the left end never gets that window and
            // simply expires, and the loop tries a fresh one at the clear spot.
            r.until(STILL, () => {
              const wall = wallOf(sim)
              return movingWallX(wall, sim.frames) + wall.w <= live.x - 30 || sim.field.echoes.length === 0 || sim.roomRestarts > 0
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
          if (sim.echoesLeft <= 0) {
            // Spent and nothing alive: reaching for an Echo (a tap) restarts the room at once.
            r.tick({ ...STILL, echoPressed: true, echoHeldF: 1 })
            r.tick(STILL)
            break
          }
          // Fresh Echo in the wall's path on the next sweep window, then back to the left side.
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
        const inDoorway = echo !== undefined && echo.x < shutterC(sim).x + shutterC(sim).w && echo.x + echo.w > shutterC(sim).x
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

describe('part (d) Echo limit: a wasted Echo restarts the room at once', () => {
  it('sweeps the Echo position on the first gap: clears, or falls and restarts with both Echoes', () => {
    for (const placeDelay of [22, 28, 32, 36, 40, 44, 50]) {
      const r = reachPart('d')
      const sim = r.sim
      r.until(RUN_RIGHT, () => sim.player.x >= 1376)
      r.jumpPlaceLand(RUN_RIGHT, placeDelay)
      if (sim.player.onPlatform) r.jumpPlaceLand(RUN_RIGHT, 0)
      if (sim.deaths > 0 || sim.roomRestarts > 0) {
        expect(sim.echoesLeft).toBe(2)
        expect(sim.respawn.x).toBe(FAIR_COLS.checkpointD * 16)
        clearD(r)
        expect(sim.goalReached).toBe(true)
        continue
      }
      // He landed past the first gap: finish the room with the standard second gap.
      expect(sim.player.x + PLAYER_W).toBeGreaterThan(1552)
      r.until(RUN_RIGHT, () => sim.player.x >= 1760 || sim.deaths > 0 || sim.roomRestarts > 0)
      if (sim.deaths === 0 && sim.roomRestarts === 0) {
        r.jumpPlaceLand(RUN_RIGHT, 35)
        if (sim.player.onPlatform) r.jumpPlaceLand(RUN_RIGHT, 0)
        r.until(RIGHT, () => sim.goalReached || sim.deaths > 0 || sim.roomRestarts > 0)
      }
      if (!sim.goalReached) {
        expect(sim.echoesLeft).toBe(2)
        clearD(r)
      }
      expect(sim.goalReached).toBe(true)
    }
  })

  it('wasting one Echo restarts the room at once when the last is spent and the player reaches for another', () => {
    const r = reachPart('d')
    const sim = r.sim
    // Jump in place and tap C: an Echo placed on the start platform, wasted.
    r.tick({ ...STILL, jump: true, jumpPressed: true })
    for (let i = 1; i <= 7; i++) r.tick({ ...STILL, jump: true, ...(i === 7 ? { echoPressed: true } : {}) })
    expect(sim.echoesLeft).toBe(1)
    expect(sim.field.echoes.length).toBe(1)
    // Let it expire: one Echo left, no live Echo — the room is not failed yet.
    while (sim.field.echoes.length > 0) r.tick(STILL)
    expect(sim.echoesLeft).toBe(1)
    expect(sim.roomRestarts).toBe(0)
    // Spend the last Echo on the first gap and land on the middle platform: still no restart, even
    // with nothing left in the supply while the Echo is alive.
    r.until(RUN_RIGHT, () => sim.player.x >= 1376)
    r.jumpPlaceLand(RUN_RIGHT, 35)
    expect(sim.player.onPlatform).toBe(true)
    r.jumpPlaceLand(RUN_RIGHT, 0)
    expect(sim.echoesLeft).toBe(0)
    // At the second gap the player reaches for an Echo the room no longer has: the tap is refused
    // and the room restarts at once at its checkpoint with both Echoes back.
    r.until(RUN_RIGHT, () => sim.player.x >= 1760)
    r.tick({ ...RUN_RIGHT, jump: true, jumpPressed: true })
    r.tick({ ...RUN_RIGHT, jump: true, echoPressed: true, echoHeldF: 1 })
    expect(sim.echoLimitRefused).toBe(true)
    r.tick({ ...RUN_RIGHT, jump: true, echoHeldF: 0 })
    expect(sim.roomRestarts).toBe(1)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.respawn.x).toBe(FAIR_COLS.checkpointD * 16)
    expect(sim.field.echoes.length).toBe(0)
    clearD(r)
    expect(sim.goalReached).toBe(true)
  })

  it('refuses a placement with no Echoes left, and the released press restarts the room', () => {
    const sim = newRoom()
    // Put Pip in part (d)'s room directly, on its checkpoint, with the supply spent and an Echo alive.
    sim.checkpoint = { x: FAIR_COLS.checkpointD * 16, y: 8 * 16 }
    sim.respawn = { x: FAIR_COLS.checkpointD * 16, y: 8 * 16 }
    sim.nextCheckpointIndex = 3
    sim.nextCheckpoint = sim.checkpoints[3]
    sim.player.x = FAIR_COLS.checkpointD * 16
    sim.player.y = 8 * 16
    sim.field.echoes.push({ x: 1320, y: 140, w: 32, h: 4, life: 240 })
    sim.echoesLeft = 0
    stepSim(sim, { ...STILL, jump: true, jumpPressed: true })
    stepSim(sim, { ...STILL, jump: true, echoPressed: true, echoHeldF: 1 })
    expect(sim.echoLimitRefused).toBe(true)
    expect(sim.field.echoes.length).toBe(1)
    expect(sim.roomRestarts).toBe(0)
    // Released without warping: the room restarts at once with every Echo back.
    stepSim(sim, { ...STILL, jump: true, echoHeldF: 0 })
    expect(sim.roomRestarts).toBe(1)
    expect(sim.echoesLeft).toBe(2)
    expect(sim.field.echoes.length).toBe(0)
    expect(sim.player.x).toBe(FAIR_COLS.checkpointD * 16)
  })
})

describe('a closed door, wall or shutter blocks a warp into it', () => {
  it('a shut timed door refuses the warp even while the player overlaps the door', () => {
    // Pip stands in the doorway as the cyclic shutter closes on him. The door is skipped from his
    // own collision (a door never closes on the player), so the unfiltered warp list is what must
    // still refuse the warp into it.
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
    // An Echo placed in the doorway earlier, live and in the door's box.
    sim.field.echoes.push({ x: door.x, y: door.y + 20, w: 32, h: 4, life: 240 })
    const before = { x: sim.player.x, y: sim.player.y }
    for (let i = 1; i <= 12; i++) stepSim(sim, { ...STILL, echoHeldF: i })
    expect(sim.warpRefused).toBe(true)
    expect(sim.player.x).toBe(before.x)
    expect(sim.player.y).toBe(before.y)
    expect(sim.field.echoes.length).toBe(1)
  })

  it('a warp is refused when a solid sits in the arrival box above the Echo, not only in the Echo box', () => {
    // A piston at col 3 (its head's retracted box is y 0..32, the floor top at 32). An Echo is placed
    // mid-air 10 px above the floor (its 4 px box is y 22..26). On the descent at t = 95 the head's
    // box is y -20..12: it overlaps Pip's arrival box (y 8..22) but NOT the Echo's own box — the
    // check on the Echo box alone would seat Pip inside the descending rod.
    const map = parseLevel(['................', 'S..p...........F', '################'])
    const sim = createSim(map, undefined, { warp: true })
    const piston = sim.props.props[0]
    expect(piston.kind).toBe('piston')
    const placed = placeEcho(sim.field, { x: piston.x + 10, y: 32 - 10 - 14, w: 12, h: 14 }, sim.map)
    expect(placed).toBe(true)
    const echo = sim.field.echoes[0]
    // Step to t = 95 of the piston's cycle (the head descending at 20 px of extension).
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
