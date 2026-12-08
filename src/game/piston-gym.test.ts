import { describe, expect, it } from 'vitest'
import { PLAYER_W, TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import type { Box } from '../physics/collision.ts'
import { ECHO_H, placeEcho } from '../echo/echo.ts'
import { LEVEL_ROWS } from '../levels/test/test-piston-gym.level.ts'
import { heightOf } from './power.ts'
import {
  pistonBox,
  pistonCycleT,
  pistonExtension,
  PISTON_CYCLE_F,
  PISTON_EXTEND_PX,
  PISTON_H,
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
/** Jump pressed this frame. */
const JUMP: SimInput = { ...STILL, jump: true, jumpPressed: true }
/** Jump held (no fresh press), so a held jump rises and then falls under its own gravity. */
const HOLD: SimInput = { ...STILL, jump: true }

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

  it('crushes a player standing under it on the descent too — a pin in both directions', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // the step advances into the retraction half
    standOnFloor(sim, 9)

    // Reopened D5 (2026-12-07): a descending head presses a player under it into the floor, exactly as
    // the rising head crushes one under a ceiling. The old reading — "the same body contact is harmless
    // while the rod is not crushing [extending]" — is superseded; the descent is a crush against the
    // floor. This rod is clipped to a short stroke by the row-6 ceiling and still reaches the floor.
    const diedAt = stepUntilDeath(sim, PISTON_HALF_F)
    expect(diedAt).toBeGreaterThan(0)
    expect(sim.lastDeath).toBe('hazard')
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
  /** Place an Echo whose platform top is `echoTop`, over the rod's own columns. */
  function placeEchoAbove(sim: SimState, rod: Prop, echoTop: number): void {
    const placed = placeEcho(
      sim.field,
      { x: rod.x, y: echoTop - sim.player.h, w: PLAYER_W, h: sim.player.h },
      sim.map,
    )
    expect(placed).toBe(true)
  }

  it('stops the rod at an Echo above its head instead of passing through it', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 32)
    expect(rod.clearance).toBe(PISTON_EXTEND_PX) // the Echo is not terrain: it stops the rod per frame

    // An Echo top at y 64, 28 px above the rod's rest top: the stroke is 48 px, so only the Echo can
    // stop it short. Its underside is where the head's top must come to rest.
    const echoTop = 64
    placeEchoAbove(sim, rod, echoTop)
    const underside = echoTop + ECHO_H

    for (let i = 0; i < PISTON_HALF_F; i++) {
      stepSim(sim, STILL)
      expect(pistonBox(rod, sim.frames).y, `frame ${sim.frames}`).toBeGreaterThanOrEqual(underside)
    }
    // It reached the Echo: the head is stopped at the underside at full reach, not at its own 48 px.
    expect(pistonBox(rod, PISTON_HALF_F).y).toBe(underside)
    expect(sim.field.echoes).toHaveLength(1)
    expect(sim.deaths).toBe(0)
  })

  it('carries a rider up to the Echo and holds him under it, never through it', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 32)
    const echoTop = 64
    placeEchoAbove(sim, rod, echoTop)
    standOnHead(sim, rod, 0)

    for (let i = 0; i < PISTON_HALF_F; i++) {
      stepSim(sim, STILL)
      expect(sim.player.y + sim.player.h, `frame ${sim.frames}`).toBeGreaterThanOrEqual(echoTop + ECHO_H - 0.5)
    }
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

describe('10 — adjacent pistons', () => {
  it('runs two flush rods independently, carrying a rider on one by its own head', () => {
    const sim = createSim(GYM)
    const left = pistonAt(sim, 47)
    const right = pistonAt(sim, 49)
    // Flush, not overlapping: the boxes share an edge at x 784 and never interpenetrate.
    expect(left.x + left.w).toBe(right.x)
    expect(left.phase).toBe(right.phase)

    standOnHead(sim, left, 0)
    for (let i = 0; i < PISTON_CYCLE_F; i++) {
      stepSim(sim, STILL)
      const feet = sim.player.y + sim.player.h
      expect(feet, `frame ${sim.frames}`).toBeLessThanOrEqual(pistonBox(left, sim.frames).y + 0.5)
      expect(feet, `frame ${sim.frames}`).toBeGreaterThanOrEqual(pistonBox(left, sim.frames).y - 0.5)
    }
    expect(sim.deaths).toBe(0)
  })
})

describe('11 — per-piston phase offsets (D3)', () => {
  it('starts the half-cycle tile half a cycle later, so the two rods never move together', () => {
    const sim = createSim(GYM)
    const first = pistonAt(sim, 52)
    const second = pistonAt(sim, 54)
    expect(first.phase).toBe(0)
    expect(second.phase).toBe(PISTON_CYCLE_F / 2)

    // At frame 0 one rests and the other is at full reach.
    expect(pistonBox(first, 0).y).toBe(first.y)
    expect(pistonBox(second, 0).y).toBe(second.y - PISTON_EXTEND_PX)

    // Every later frame keeps the 60-frame offset: the second is where the first was half a cycle ago.
    for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
      const later = (frame + PISTON_HALF_F) % PISTON_CYCLE_F
      expect(pistonExtension(second, frame), `frame ${frame}`).toBeCloseTo(pistonExtension(first, later), 6)
    }
  })
})

describe('12 — a one-way ledge inside the stroke (D6 scoop)', () => {
  /** The ledge's top edge: row 7's top, the surface Pip stands on. */
  const LEDGE_TOP = 7 * TILE

  it('does not clip the stroke — a one-way tile is not solid terrain', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 57)
    expect(rod.clearance).toBe(PISTON_EXTEND_PX)
    expect(pistonBox(rod, PISTON_HALF_F).y).toBe(rod.y - PISTON_EXTEND_PX)
  })

  it('scoops a standing player onto the head as it rises through his feet', () => {
    const sim = createSim(GYM)
    const rod = pistonAt(sim, 57)

    // He stands on the ledge, the rod's rest head 16 px below his feet and rising.
    sim.player.x = rod.x + (PISTON_W - PLAYER_W) / 2
    sim.player.y = LEDGE_TOP - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true

    let lifted = 0
    for (let i = 0; i < PISTON_HALF_F; i++) {
      stepSim(sim, STILL)
      const feet = sim.player.y + sim.player.h
      expect(feet, `frame ${sim.frames}`).toBeLessThanOrEqual(pistonBox(rod, sim.frames).y + 0.5)
      lifted = Math.max(lifted, LEDGE_TOP - feet)
    }

    // He rode the head: at full reach he stands 32 px above the ledge he started on.
    expect(lifted).toBeGreaterThanOrEqual(8)
    expect(sim.deaths).toBe(0)
  })
})

describe('13 — respawn state', () => {
  it('respawns at the checkpoint without resetting the piston clock', () => {
    const sim = createSim(GYM)
    // Claim the checkpoint beside the rod at col 61.
    sim.player.x = 60 * TILE
    sim.player.y = FLOOR_TOP - sim.player.h
    stepSim(sim, STILL)
    expect(sim.respawn.x).toBe(60 * TILE)

    const rod = pistonAt(sim, 61)
    const startExtension = pistonExtension(rod, 0)

    // Die in the crush column: the respawn runs on the death frame, and `frames` keeps counting. He is
    // put back to Small first — a Super Pip absorbs the crush as a tier drop and never dies.
    sim.power = 'small'
    sim.player.h = heightOf('small')
    standOnFloor(sim, 9)
    const diedAt = stepUntilDeath(sim, PISTON_HALF_F)
    expect(diedAt).toBeGreaterThan(0)
    expect(sim.player.x).toBe(sim.respawn.x)

    // The rod is where this frame's clock says, not back at the level's opening state.
    expect(pistonCycleT(rod, sim.frames)).toBe((sim.frames + rod.phase) % PISTON_CYCLE_F)
    expect(pistonExtension(rod, sim.frames)).not.toBe(startExtension)
  })
})

describe('D5 — only pinning kills', () => {
  it('never kills a standing player a rod sweeps in open sky', () => {
    const sim = createSim(GYM)
    standOnFloor(sim, 41)

    // The rod's whole extend half sweeps through his cell; with no ceiling above, nothing pins him.
    for (let i = 0; i < PISTON_HALF_F; i++) stepSim(sim, STILL)
    expect(sim.deaths).toBe(0)
  })
})

describe('9 — a descending rod over a standing player', () => {
  it('crushes him against the floor instead of popping him onto its top', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // the step advances into the retract half, fully extended
    const rod = pistonAt(sim, 43)
    standOnFloor(sim, 43)

    let diedAt = -1
    for (let i = 0; i < PISTON_HALF_F - 1; i++) {
      stepSim(sim, STILL)
      if (sim.deaths > 0) {
        diedAt = sim.frames
        break
      }
      const box = pistonBox(rod, sim.frames)
      // He is never lifted onto the head: his feet stay below its top on every frame before the crush.
      expect(sim.player.y + sim.player.h, `frame ${sim.frames}`).toBeGreaterThan(box.y + 0.5)
    }

    // The head rests on the floor, so its descent presses him into it and kills — the reopened D5
    // floor crush, not the old pop-onto-the-top teleport.
    expect(diedAt).toBeGreaterThan(0)
    expect(sim.lastDeath).toBe('hazard')
  })
})

// --- D5 reopened: collision from every direction. The three stations below pin the direction rule:
// the underside blocks only while the head descends, the rise stays passable, and a descent that
// reaches the floor kills.

/** True when Pip's box overlaps the rod's column in x. */
function underRod(sim: SimState, box: Box): boolean {
  return sim.player.x + PLAYER_W > box.x + 0.01 && sim.player.x < box.x + box.w - 0.01
}

describe('14 — a descending head stops a player jumping into its underside (D5)', () => {
  it('blocks him at the underside, drops him back down and does not kill him', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // next step 61: the head is descending from full reach
    const rod = pistonAt(sim, 66)
    // The elevated head's rest box sits clear of a standing Pip, so being stopped and dropped is not a
    // floor crush — this station is the stop, not the kill.
    expect(rod.y + PISTON_H).toBeLessThan(FLOOR_TOP)
    standOnFloor(sim, 66)

    let stoppedUnderHead = false
    for (let i = 0; i < 30; i++) {
      stepSim(sim, i === 0 ? JUMP : HOLD)
      const box = pistonBox(rod, sim.frames)
      if (!underRod(sim, box)) continue
      // He never gets above the underside: a descending head is solid to the player beneath it.
      expect(sim.player.y, `frame ${sim.frames}`).toBeGreaterThanOrEqual(box.y + box.h - 0.6)
      // He was rising, met the head, and was stopped (his fall velocity is no longer upward).
      if (sim.player.vy >= 0) stoppedUnderHead = true
    }

    expect(stoppedUnderHead).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('15 — a rising head is passable from below (D5 negative control)', () => {
  it('lets a jumping player get inside the head — not blocked, not killed', () => {
    const sim = createSim(GYM)
    sim.frames = 0 // next step 1: the head is rising
    const rod = pistonAt(sim, 69)
    standOnFloor(sim, 69)

    let gotInside = false
    for (let i = 0; i < 30; i++) {
      stepSim(sim, i === 0 ? JUMP : HOLD)
      const box = pistonBox(rod, sim.frames)
      if (!underRod(sim, box)) continue
      // He rose past the underside — the rising head did not block him. If the underside were made
      // solid in every direction this never happens, which is exactly what the control guards.
      if (sim.player.y < box.y + box.h) gotInside = true
    }

    expect(gotInside).toBe(true)
    expect(sim.deaths).toBe(0)
  })
})

describe('16 — a descending head that reaches the floor crushes (D5)', () => {
  it('kills a player standing on the floor beneath it', () => {
    const sim = createSim(GYM)
    sim.frames = PISTON_HALF_F // next step 61: the head is descending
    const rod = pistonAt(sim, 72)
    // Its rest box sits on the floor, so the descent presses Pip into it — the "piston goes to the
    // floor and squishes me" case.
    expect(rod.y + PISTON_H).toBe(FLOOR_TOP)
    standOnFloor(sim, 72)

    const diedAt = stepUntilDeath(sim, PISTON_CYCLE_F)
    expect(diedAt).toBeGreaterThan(0)
    expect(sim.lastDeath).toBe('hazard')
  })
})
