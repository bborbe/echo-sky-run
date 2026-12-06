import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { Box } from '../physics/collision.ts'
import { placeEcho } from '../echo/echo.ts'
import { LEVEL_ROWS } from '../levels/test/test-piston-gym.level.ts'
import { heightOf } from './power.ts'
import {
  pistonBox,
  PISTON_CYCLE_F,
  PISTON_EXTEND_PX,
  PISTON_HALF_F,
  PISTON_W,
  type Prop,
} from './props.ts'
import { createSim, stepSim, type SimInput, type SimState } from './sim.ts'

// The gym's own tests: one per interaction the room shows, each driven through the real `stepSim`
// seam — never a prop function in isolation. The room is `test-piston-gym.level.ts`, and its columns
// are documented there; the column numbers below are that file's.

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}
const RIGHT: SimInput = { ...STILL, right: true }

const GYM = parseLevel(LEVEL_ROWS)
/** The walkway's floor top: row 10, the row every prop in the gym stands on. */
const FLOOR_TOP = 10 * TILE

function pistonAt(sim: SimState, col: number): Prop {
  const prop = sim.props.props.find((p) => p.kind === 'piston' && p.x === col * TILE)
  if (prop === undefined) throw new Error(`no piston at col ${col}`)
  return prop
}

function playerBox(sim: SimState): Box {
  return { x: sim.player.x, y: sim.player.y, w: PLAYER_W, h: sim.player.h }
}

function overlaps(a: Box, b: Box): boolean {
  return a.x + a.w > b.x && a.x < b.x + b.w && a.y + a.h > b.y && a.y < b.y + b.h
}

/** Put Pip on the floor of `col`, centred in the tile. */
function standOnFloor(sim: SimState, col: number): void {
  sim.player.x = col * TILE + (TILE - PLAYER_W) / 2
  sim.player.y = FLOOR_TOP - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

/** Put Pip's feet on the piston's head at `frame`. */
function standOnHead(sim: SimState, prop: Prop, frame: number): void {
  const box = pistonBox(prop, frame)
  sim.player.x = box.x + (PISTON_W - PLAYER_W) / 2
  sim.player.y = box.y - sim.player.h
  sim.player.vx = 0
  sim.player.vy = 0
  sim.player.grounded = true
}

/** Run until a death or `frames` steps, returning the frame the death landed on, or -1. */
function stepUntilDeath(sim: SimState, frames: number, input: SimInput = STILL): number {
  for (let i = 0; i < frames; i++) {
    stepSim(sim, input)
    if (sim.deaths > 0) return sim.frames
  }
  return -1
}

describe('1 — walk under a retracted piston', () => {
  it('lets Pip walk the walkway beneath the rod with no contact, no crush and no kill', () => {
    const sim = createSim(GYM)
    standOnFloor(sim, 3)
    const rod = pistonAt(sim, 4)

    for (let i = 0; i < 40; i++) {
      stepSim(sim, RIGHT)
      // The retracted head hangs clear of the walkway on every frame of the walk.
      expect(overlaps(playerBox(sim), pistonBox(rod, sim.frames))).toBe(false)
    }

    expect(sim.deaths).toBe(0)
    // He crossed the rod's column (x 64..96) and did not reach the crush column at col 9.
    expect(sim.player.x).toBeGreaterThan(100)
    expect(sim.player.x).toBeLessThan(140)
  })
})

describe('2 — be crushed by an extending piston', () => {
  it('kills a Small player the rod pins against the ceiling', () => {
    const sim = createSim(GYM)
    standOnFloor(sim, 9)

    const diedAt = stepUntilDeath(sim, PISTON_HALF_F)
    expect(diedAt).toBeGreaterThan(0)
    expect(diedAt).toBeLessThanOrEqual(PISTON_HALF_F)
  })

  it('drops a Super player to Small on the same crush — the damage rule, not a second rule', () => {
    const sim = createSim(GYM)
    sim.power = 'super'
    sim.player.h = heightOf('super')
    standOnFloor(sim, 9)

    // The crush lands within the first frames; INVULN_F (90) outlasts this window, so the hit shows as
    // a tier drop rather than a death — exactly how every other hit treats Super.
    for (let i = 0; i < 10; i++) stepSim(sim, STILL)

    expect(sim.deaths).toBe(0)
    expect(sim.power).toBe('small')
    expect(sim.invuln).toBeGreaterThan(0)
  })

  it('leaves the same body contact harmless while the rod is not crushing', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // the step advances into the retraction half
    standOnFloor(sim, 9)

    for (let i = 0; i < PISTON_HALF_F - 1; i++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(0)
  })
})

describe('3 — stand on top and ride it up and down', () => {
  it('carries a player on the head through the whole extend half, not only the retract half', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 14)
    standOnHead(sim, rod, 0)

    for (let i = 0; i < PISTON_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const box = pistonBox(rod, sim.frames)
      const feet = sim.player.y + sim.player.h
      // His feet track the head's top on every frame: never falling through it, never floating free.
      expect(feet, `frame ${sim.frames}`).toBeLessThanOrEqual(box.y + 0.5)
      expect(feet, `frame ${sim.frames}`).toBeGreaterThanOrEqual(box.y - 0.5)
    }
    expect(sim.deaths).toBe(0)
  })

  it('carries him back down on the retract half without pushing him through the floor', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 14)
    standOnHead(sim, rod, 0)

    for (let i = 0; i < PISTON_CYCLE_F; i++) {
      stepSim(sim, STILL)
      expect(sim.player.y + sim.player.h).toBeLessThanOrEqual(FLOOR_TOP + 0.5)
    }
    expect(sim.deaths).toBe(0)
  })
})

describe('4 — ride up into a ceiling', () => {
  it('crushes a rider the rod carries into solid terrain instead of letting him fall through', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 17)
    standOnHead(sim, rod, 0)
    const startFeet = sim.player.y + sim.player.h

    // The crush has to come from the ride: he must have been lifted off his starting spot before he
    // dies. A player who fell through the head and was killed where he started is the old behaviour.
    let liftedAtDeath = 0
    for (let i = 0; i < PISTON_HALF_F; i++) {
      const feet = sim.player.y + sim.player.h
      stepSim(sim, STILL)
      if (sim.deaths > 0) {
        liftedAtDeath = startFeet - feet
        break
      }
    }

    expect(liftedAtDeath).toBeGreaterThanOrEqual(8)
  })
})

describe('5 — touch its side', () => {
  it('blocks a walking player while the rod is out', () => {
    const sim = createSim(GYM)
    sim.frames = 109 // the step advances to 110: the retract half, so the body is solid
    const rod = pistonAt(sim, 22)
    const box = pistonBox(rod, 110)

    sim.player.x = box.x - PLAYER_W - 1
    sim.player.y = FLOOR_TOP - sim.player.h
    sim.player.vx = 2
    stepSim(sim, RIGHT)

    expect(sim.player.x).toBeCloseTo(box.x - PLAYER_W, 6)
    expect(sim.deaths).toBe(0)
  })

  it('does not trap a walking player while the rod is retracted', () => {
    const sim = createSim(GYM)
    sim.frames = -1 // the step advances to 0: fully retracted, so neither solid nor crushing
    const rod = pistonAt(sim, 22)
    const box = pistonBox(rod, 0)

    sim.player.x = box.x - PLAYER_W - 1
    sim.player.y = FLOOR_TOP - sim.player.h
    sim.player.vx = 2
    stepSim(sim, RIGHT)

    expect(sim.player.x).toBeGreaterThan(box.x - PLAYER_W)
    expect(sim.deaths).toBe(0)
  })
})

describe('6 — an enemy under it', () => {
  it('crushes the walker that crosses the crush corridor, not only the player', () => {
    const sim = createSim(GYM)
    const walker = sim.enemies.enemies[0]
    expect(walker).toBeDefined()
    expect(walker?.dead).toBe(false)

    // Pip stays at the spawn, far from the corridor; only the walker crosses the rod.
    for (let i = 0; i < 200 && walker?.dead !== true; i++) stepSim(sim, STILL)

    expect(walker?.dead).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('7 — the Echo ghost platform', () => {
  it('lets the rod pass through the Echo top and carries a rider up through it', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 32)
    expect(rod.clearance).toBe(PISTON_EXTEND_PX) // an Echo top clips no stroke

    standOnHead(sim, rod, 0)
    // An Echo top at y 64, halfway through the 48 px stroke: the rider crosses it on the way up.
    const echoTop = 64
    const placed = placeEcho(sim.field, { x: rod.x, y: echoTop - sim.player.h, w: PLAYER_W, h: sim.player.h }, sim.map)
    expect(placed).toBe(true)

    let crossed = false
    for (let i = 0; i < PISTON_HALF_F; i++) {
      stepSim(sim, STILL)
      if (sim.player.y + sim.player.h < echoTop) crossed = true
    }

    expect(crossed).toBe(true)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.deaths).toBe(0)
  })
})

describe('8 — every orientation and timing the levels use', () => {
  it('clips the ceiling piston at the ceiling on all 120 phases, for both tiers', () => {
    for (const tier of ['small', 'super'] as const) {
      const sim = createSim(GYM)
      sim.power = tier
      sim.player.h = heightOf(tier)
      const rod = pistonAt(sim, 37)
      // The row-6 ceiling's bottom edge is the stroke's limit: the head may reach it, never enter it.
      const ceilingBottom = 7 * TILE

      expect(rod.clearance).toBe(rod.y - ceilingBottom)
      for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
        const box = pistonBox(rod, frame)
        expect(box.y, `${tier} frame ${frame}`).toBeGreaterThanOrEqual(ceilingBottom)
        expect(box.y + box.h).toBeLessThanOrEqual(rod.y + rod.h)
      }
    }
  })

  it('gives the open-floor piston its full 48 px stroke, so the ceiling is the only thing that clips', () => {
    const sim = createSim(GYM)
    const open = pistonAt(sim, 41)
    expect(open.clearance).toBe(PISTON_EXTEND_PX)
    expect(pistonBox(open, PISTON_HALF_F).y).toBe(open.y - PISTON_EXTEND_PX)
  })
})

describe('9 — a descending rod over a standing player', () => {
  it('never pops a player beneath it onto its top', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // the step advances into the retract half, fully extended
    const rod = pistonAt(sim, 43)
    standOnFloor(sim, 43)
    const startY = sim.player.y

    for (let i = 0; i < PISTON_HALF_F - 1; i++) {
      stepSim(sim, STILL)
      const box = pistonBox(rod, sim.frames)
      // He is never lifted onto the head: his feet stay below its top on every frame of the descent.
      expect(sim.player.y + sim.player.h, `frame ${sim.frames}`).toBeGreaterThan(box.y + 0.5)
    }

    expect(sim.player.y).toBeCloseTo(startY, 6)
    expect(sim.deaths).toBe(0)
  })
})
