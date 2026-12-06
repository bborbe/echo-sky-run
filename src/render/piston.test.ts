// The piston's two halves must agree. The brass body the painter draws and the 32×32 box
// `pistonBox` collides with are one rectangle at every frame of the 2 s cycle — a body that stands
// still while its box travels up is a solid the player walks through with an invisible block up in
// the rod, which is the criterion-9 (readability) defect this file exists to rule out.
//
// A canvas needs a browser, so the evidence is a recording double: the prop painter takes a frame
// lookup and a draw context, and the boxes it would blit are measured here.

import { describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimInput } from '../game/sim.ts'
import {
  PISTON_CYCLE_F,
  PISTON_EXTEND_PX,
  PISTON_HALF_F,
  PISTON_W,
  PISTON_WARN_F,
  pistonBox,
  type Prop,
} from '../game/props.ts'
import { PLAYER_W } from '../physics/constants.ts'
import { PISTON, parseLevel } from '../physics/tilemap.ts'
import { LEVEL_ROWS } from '../levels/test/test-piston-gym.level.ts'
import { PROP_TILES, type FrameLookup, type PropCell, type WorldState } from './world.ts'

/**
 * One piston at (col 2, row 2) whose rest box hangs two rows above the floor — a **floating** piston,
 * which draws no floor housing. The gym's ride column is the same shape.
 */
const LEVEL = parseLevel(['..........', '..........', '..p.......', '..........', 'S........F', '##########'])

/** One piston at (col 2, row 4) whose base sits on the floor at row 5 — it draws the housing. */
const GROUND = parseLevel(['..........', '..........', '..........', 'S........F', '..p.......', '##########'])

/**
 * The art is 4 px wider than its hitbox (2 px a side) — the hazard convention the spec's hitbox table
 * names. It is **not** taller: a piston's head is a surface a rider stands on, so the drawn top must be
 * the solid top, exactly. The operator's 2026-12-06 report — *"character is not on top of piston"* — is
 * what a 4 px top overhang looks like once Pip's feet rest on the solid top: he reads as sunk in.
 */
const ART_WIDER_PX = 4

/** A draw destination, as the recording context captures it. */
interface Recorded {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** A context that records `drawImage`'s destination box instead of painting. */
function recorder(): { ctx: CanvasRenderingContext2D; draws: Recorded[] } {
  const draws: Recorded[] = []
  const ctx = {
    globalAlpha: 1,
    drawImage(img: { width: number; height: number }, ...args: number[]) {
      // The source-rect form is `(img, sx, sy, sw, sh, dx, dy, dw, dh)`; the destination is the tail.
      // The 3-arg form takes its size from the sprite itself.
      if (args.length === 2) draws.push({ x: args[0], y: args[1], w: img.width, h: img.height })
      else draws.push({ x: args[4], y: args[5], w: args[6], h: args[7] })
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws }
}

/** The real sprite sizes, so the painter's box maths is the thing measured. */
const frameLookup = ((name: string) => {
  if (name === 'piston-extended') return { width: 36, height: 44 }
  if (name === 'piston-lamp') return { width: 8, height: 8 }
  if (name === 'piston-housing') return { width: 36, height: 5 }
  return { width: 36, height: 32 }
}) as unknown as FrameLookup

function cellOf(col: number, row: number): PropCell {
  return { x: col * 16, floor: (row + 1) * 16, wave: 0 }
}

function stateOf(sim: ReturnType<typeof createSim>, frames: number): WorldState {
  return {
    props: sim.props,
    frames,
    switches: sim.switches,
    nimbus: sim.nimbus,
    player: sim.player,
    echoes: sim.field.echoes,
    map: sim.map,
  } as unknown as WorldState
}

/** The body rectangle the painter blits for the piston standing in `(col, row)` at `frame`. */
function drawnBody(sim: ReturnType<typeof createSim>, col: number, row: number, frame: number): Recorded {
  const { ctx, draws } = recorder()
  PROP_TILES.get(PISTON)!(ctx, cellOf(col, row), frameLookup, stateOf(sim, frame))
  // A floating piston draws no housing, so the body is the first thing blitted.
  return draws[0]
}

describe('the piston body is drawn on the box the sim collides with', () => {
  const sim = createSim(LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 2)

  /** This piston floats, so no housing is drawn: the body is first and the rod follows it. */
  function bodyAt(frame: number): Recorded {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    return draws[0]
  }

  it('puts the body on the box exactly on the vertical axis, at every frame of a full cycle', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const body = bodyAt(frame)
      const box = pistonBox(piston, frame)

      // The top edge is the surface a rider stands on: drawn top == solid top, or Pip reads as sunk in.
      expect(body.y, `frame ${frame} top`).toBe(box.y)
      // The bottom edge is the line the prop stands on, and the rod's start: exact too.
      expect(body.y + body.h, `frame ${frame} bottom`).toBe(box.y + box.h)

      // Centred on the box, and only the horizontal axis carries the art's overhang (2 px a side).
      expect(body.x + body.w / 2, `frame ${frame} centre`).toBe(box.x + box.w / 2)
      expect(body.w - box.w, `frame ${frame} width`).toBe(ART_WIDER_PX)
    }
  })

  it('is exact at rest, where the body and the box are the same place', () => {
    // The known-positive control: at frame 0 the extension is zero, so the body sits on the box with no
    // vertical overhang at all — the check can pass, and it is not always red.
    const body = bodyAt(0)
    const box = pistonBox(piston, 0)
    expect(body.y).toBe(box.y)
    expect(body.y + body.h).toBe(box.y + box.h)
    expect(body.x + body.w / 2).toBe(box.x + box.w / 2)
  })

  it('carries the body up by the full travel at full extension', () => {
    const body = bodyAt(PISTON_CYCLE_F / 2)
    const box = pistonBox(piston, PISTON_CYCLE_F / 2)
    expect(body.y).toBe(box.y)
    expect(body.y + body.h).toBe(box.y + box.h)
    expect(box.y).toBe(piston.y - PISTON_EXTEND_PX)
  })
})

describe('the warning lamp (D2)', () => {
  const sim = createSim(LEVEL)
  const cell = cellOf(2, 2)

  function drawsAt(frame: number): Recorded[] {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    return draws
  }

  /** The warning frames still carry a rod (the head is 14.4 px out at t 102), so body + rod + lamp. */
  const WARN = PISTON_CYCLE_F - PISTON_WARN_F

  it('lights on the first frame of the warning window and stays dark outside it', () => {
    expect(drawsAt(WARN)).toHaveLength(3) // body + lamp + rod
    expect(drawsAt(WARN - 1)).toHaveLength(2) // body + rod, no lamp
  })

  it('blinks in 3-frame beats through the window', () => {
    expect(drawsAt(WARN)).toHaveLength(3)
    expect(drawsAt(WARN + 3)).toHaveLength(2)
    expect(drawsAt(WARN + 6)).toHaveLength(3)
  })

  it('sits on the body base, centred, never moving the drawn body', () => {
    const [body, lamp] = drawsAt(WARN)
    expect(lamp.x + lamp.w / 2).toBe(body.x + body.w / 2)
    // The body's y is the fractional box edge; the lamp is blitted on whole pixels.
    expect(Math.abs(lamp.y + lamp.h - (body.y + body.h))).toBeLessThanOrEqual(1)
  })
})

/** The gym's ride column: the one piston a rider stands on under open sky. */
const GYM = parseLevel(LEVEL_ROWS)
const RIDE_COL = 14
const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * The floor housing: a static plate whose top edge sits on the box's floor line (`prop.y + prop.h`),
 * drawn first so the body and rod read on top of it. It never moves with the stroke — the same
 * rectangle on every frame of the cycle — so visible rod length becomes the stroke position.
 */
describe('the piston floor housing is a static plate on the floor line', () => {
  const sim = createSim(GROUND)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 4)

  /** The painter draws the housing first; the body and rod follow it. */
  function housingAt(frame: number): Recorded {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    return draws[0]
  }

  it('sits its top edge on the box floor, 36×5, centred on the box, at every frame', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const housing = housingAt(frame)
      const box = pistonBox(piston, frame)
      expect(housing.y, `frame ${frame} top`).toBe(piston.y + piston.h)
      expect(housing.w, `frame ${frame} width`).toBe(36)
      expect(housing.h, `frame ${frame} height`).toBe(5)
      expect(housing.x + housing.w / 2, `frame ${frame} centre`).toBe(box.x + box.w / 2)
    }
  })

  it('is the same rectangle at frame 0, 30, 60 and 90 (it does not move with the stroke)', () => {
    const base = housingAt(0)
    for (const frame of [30, 60, 90]) expect(housingAt(frame), `frame ${frame}`).toEqual(base)
  })

  it('is not drawn at all for a piston whose base hangs in the air', () => {
    // A plate under a floating piston reads as a base with nothing holding it up (operator, 2026-12-07).
    const floating = createSim(LEVEL)
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cellOf(2, 2), frameLookup, stateOf(floating, 0))
    expect(draws.some((d) => d.w === 36 && d.h === 5)).toBe(false)
    expect(draws).toHaveLength(1) // the body alone at rest
  })
})

/**
 * Interaction 3, measured against the drawn head rather than the collision box: ride the extend half
 * to full reach and compare Pip's feet with the top edge of the body the painter blits. The box can be
 * right and the picture still wrong — that is the defect this file exists to rule out.
 */
describe('the gym ride: Pip\'s feet rest on the drawn head, not inside it', () => {
  it('sits his feet on the head top at full extension', () => {
    const sim = createSim(GYM)
    const rod: Prop = sim.props.props.find((p) => p.kind === 'piston' && p.x === RIDE_COL * 16)!
    const rest = pistonBox(rod, 0)
    sim.player.x = rest.x + (PISTON_W - PLAYER_W) / 2
    sim.player.y = rest.y - sim.player.h
    sim.player.vx = 0
    sim.player.vy = 0
    sim.player.grounded = true

    for (let i = 0; i < PISTON_HALF_F; i++) stepSim(sim, STILL)
    expect(sim.frames).toBe(PISTON_HALF_F)

    const feet = sim.player.y + sim.player.h
    const head = drawnBody(sim, RIDE_COL, 7, sim.frames)
    // A pixel of tolerance for the ride's own rounding; the defect was four.
    expect(Math.abs(feet - head.y), `feet ${feet} vs drawn top ${head.y}`).toBeLessThanOrEqual(1)
  })
})
