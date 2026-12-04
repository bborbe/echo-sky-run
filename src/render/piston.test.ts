// The piston's two halves must agree. The brass body the painter draws and the 32×32 box
// `pistonBox` collides with are one rectangle at every frame of the 2 s cycle — a body that stands
// still while its box travels up is a solid the player walks through with an invisible block up in
// the rod, which is the criterion-9 (readability) defect this file exists to rule out.
//
// A canvas needs a browser, so the evidence is a recording double: the prop painter takes a frame
// lookup and a draw context, and the boxes it would blit are measured here.

import { describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { PISTON_CYCLE_F, PISTON_EXTEND_PX, pistonBox } from '../game/props.ts'
import { PISTON, parseLevel } from '../physics/tilemap.ts'
import { PROP_TILES, type FrameLookup, type PropCell, type WorldState } from './world.ts'

/** One piston at (col 2, row 2), standing on the floor row. */
const LEVEL = parseLevel(['..........', '..........', '..p.......', '..........', 'S........F', '##########'])

/**
 * The art's own overhang: the sprite is 36 px against a 32 px box — 2 px each side and 4 px on top —
 * so equal pixels is impossible by construction, and this is the widest tolerance that still fails a
 * body left behind at the floor (48 px away at full extension).
 */
const ART_OVERHANG_PX = 4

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
  if (name === 'piston-extended') return { width: 36, height: 48 }
  return { width: 36, height: 36 }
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
  } as unknown as WorldState
}

describe('the piston body is drawn on the box the sim collides with', () => {
  const sim = createSim(LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 2)

  /** The first thing the painter draws is the body; the rod, when there is one, follows it. */
  function bodyAt(frame: number): Recorded {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    return draws[0]
  }

  it('holds at every frame of a full cycle, 0 through 119', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const body = bodyAt(frame)
      const box = pistonBox(piston, frame)

      // Same rectangle within the art's own overhang — x, y and both dimensions.
      expect(Math.abs(body.x - box.x)).toBeLessThanOrEqual(ART_OVERHANG_PX)
      expect(Math.abs(body.y - box.y)).toBeLessThanOrEqual(ART_OVERHANG_PX)
      expect(Math.abs(body.w - box.w)).toBeLessThanOrEqual(ART_OVERHANG_PX)
      expect(Math.abs(body.h - box.h)).toBeLessThanOrEqual(ART_OVERHANG_PX)

      // The bottom edge is the one the player stands on: it must not drift from the box's.
      expect(Math.abs(body.y + body.h - (box.y + box.h))).toBeLessThanOrEqual(ART_OVERHANG_PX)
    }
  })

  it('is exact at rest, where the body and the box are the same place', () => {
    // The known-positive control: at frame 0 the extension is zero, so the body sits on the box with
    // only the art's 4 px top overhang between them — the check can pass, and it is not always red.
    const body = bodyAt(0)
    const box = pistonBox(piston, 0)
    expect(body.y + body.h).toBe(box.y + box.h)
    expect(body.y).toBe(box.y - ART_OVERHANG_PX)
    expect(body.x + body.w / 2).toBe(box.x + box.w / 2)
  })

  it('carries the body up by the full travel at full extension', () => {
    const body = bodyAt(PISTON_CYCLE_F / 2)
    const box = pistonBox(piston, PISTON_CYCLE_F / 2)
    expect(body.y + body.h).toBe(box.y + box.h)
    expect(box.y).toBe(piston.y - PISTON_EXTEND_PX)
  })
})
