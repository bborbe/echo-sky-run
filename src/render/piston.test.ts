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
import { LEVEL_1_4_ROWS } from '../levels/level1-4.level.ts'
import { LEVEL_2_4_ROWS } from '../levels/level2-4.level.ts'
import { LEVEL_4_3_ROWS } from '../levels/level4-3.level.ts'
import { INK } from './art/palette.ts'
import { PROP_TILES, type FrameLookup, type PropCell, type WorldState } from './world.ts'

/**
 * One piston at (col 2, row 2) whose rest box hangs two rows above the floor — a **floating** piston,
 * which hovers on the rotor base under its shoe. The gym's ride column is the same shape.
 */
const LEVEL = parseLevel(['..........', '..........', '..p.......', '..........', 'S........F', '##########'])

/** One piston at (col 2, row 4) whose base sits on the floor at row 5 — it draws the shoe and no rotor. */
const GROUND = parseLevel(['..........', '..........', '..........', 'S........F', '..p.......', '##########'])

/**
 * The art is 4 px wider than its hitbox (2 px a side) — the hazard convention the spec's hitbox table
 * names. It is **not** taller: a piston's head is a surface a rider stands on, so the drawn top must be
 * the solid top, exactly. The operator's 2026-12-06 report — *"character is not on top of piston"* — is
 * what a 4 px top overhang looks like once Pip's feet rest on the solid top: he reads as sunk in.
 */
const ART_WIDER_PX = 4

/** A draw destination, as the recording context captures it, and which sprite frame was blitted. */
interface Recorded {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  /** The catalogue animation the painter asked for, and the frame index it asked for. */
  readonly name: string
  readonly index: number
  /** The source rows the 9-arg form read (`sy`, `sh`); the whole sprite for the 3-arg form. */
  readonly sy: number
  readonly sh: number
}

/** A `fillRect`, with the ink and the alpha it was painted in — the needle and the loose-pixel effects. */
interface Fill {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly style: string
  readonly alpha: number
}

/** A stand-in sprite: its real size, plus the name and frame index the lookup was asked for. */
interface Sprite {
  readonly width: number
  readonly height: number
  readonly name: string
  readonly index: number
}

/** A context that records `drawImage`'s destination box and every `fillRect` instead of painting. */
function recorder(): { ctx: CanvasRenderingContext2D; draws: Recorded[]; fills: Fill[] } {
  const draws: Recorded[] = []
  const fills: Fill[] = []
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    drawImage(img: Sprite, ...args: number[]) {
      // The source-rect form is `(img, sx, sy, sw, sh, dx, dy, dw, dh)`; the destination is the tail.
      // The 3-arg form takes its size from the sprite itself.
      const { name, index } = img
      if (args.length === 2) draws.push({ x: args[0], y: args[1], w: img.width, h: img.height, name, index, sy: 0, sh: img.height })
      else draws.push({ x: args[4], y: args[5], w: args[6], h: args[7], name, index, sy: args[1], sh: args[3] })
    },
    fillRect(x: number, y: number, w: number, h: number) {
      fills.push({ x, y, w, h, style: String(this.fillStyle), alpha: this.globalAlpha })
    },
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, draws, fills }
}

/** The real sprite sizes, so the painter's box maths is the thing measured. A typo throws. */
const SPRITE_SIZES: Readonly<Record<string, { width: number; height: number }>> = {
  'piston-head': { width: 36, height: 32 },
  'piston-legs': { width: 36, height: 48 },
  'piston-shoe': { width: 36, height: 5 },
  'piston-rotor': { width: 36, height: 12 },
  'piston-symbol-up': { width: 10, height: 8 },
  'piston-symbol-calm': { width: 10, height: 8 },
  'piston-symbol-down': { width: 10, height: 8 },
  'piston-symbol-held': { width: 10, height: 8 },
}
const frameLookup = ((name: string, index: number): Sprite => {
  const size = SPRITE_SIZES[name]
  if (size === undefined) throw new Error(`the piston painter asked for ${name}`)
  return { ...size, name, index }
}) as unknown as FrameLookup

/** Everything the painter does for the piston standing in `(col, row)` at `frame`. */
function paintAt(
  sim: ReturnType<typeof createSim>,
  col: number,
  row: number,
  frame: number,
): { draws: Recorded[]; fills: Fill[]; alphaAfter: number } {
  const { ctx, draws, fills } = recorder()
  PROP_TILES.get(PISTON)!(ctx, cellOf(col, row), frameLookup, stateOf(sim, frame))
  return { draws, fills, alphaAfter: ctx.globalAlpha }
}

/** The one blit of a named sprite — exactly one, or the test fails. */
function only(draws: readonly Recorded[], name: string): Recorded {
  const found = draws.filter((d) => d.name === name)
  expect(found, `${name} blits`).toHaveLength(1)
  return found[0]
}

function cellOf(col: number, row: number): PropCell {
  return { x: col * 16, floor: (row + 1) * 16, wave: 0 }
}

function stateOf(sim: ReturnType<typeof createSim>, frames: number, reducedMotion = false): WorldState {
  return {
    props: sim.props,
    frames,
    switches: sim.switches,
    nimbus: sim.nimbus,
    player: sim.player,
    echoes: sim.field.echoes,
    map: sim.map,
    juice: { reducedMotion },
  } as unknown as WorldState
}

/** The body rectangle the painter blits for the piston standing in `(col, row)` at `frame`. */
function drawnBody(sim: ReturnType<typeof createSim>, col: number, row: number, frame: number): Recorded {
  // The rotor and the shoe are drawn under the head, so the head is found by name, not by position.
  return only(paintAt(sim, col, row, frame).draws, 'piston-head')
}

describe('the piston body is drawn on the box the sim collides with', () => {
  const sim = createSim(LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 2)

  /** This piston floats: the rotor and the shoe are drawn first, then the head, then the legs. */
  function bodyAt(frame: number): Recorded {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    return only(draws, 'piston-head')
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

describe('the window shows what the head really does next (D2)', () => {
  const sim = createSim(LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 2)
  /** The window in head-local pixels, and the four symbol sprites' names. */
  const WINDOW = { x: 13, y: 14, w: 10, h: 8 }
  const SYMBOLS = ['piston-symbol-up', 'piston-symbol-calm', 'piston-symbol-down', 'piston-symbol-held']
  const WARN = PISTON_CYCLE_F - PISTON_WARN_F

  function paint(frame: number, at = sim, reducedMotion = false): { draws: Recorded[]; fills: Fill[] } {
    const { ctx, draws, fills } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(at, frame, reducedMotion))
    return { draws, fills }
  }
  /** The symbol blitted on this frame, in head-local coordinates; null when the window is dark. */
  const symbolAt = (frame: number, at = sim, reducedMotion = false): { name: string; x: number; y: number; w: number; h: number } | null => {
    const { draws } = paint(frame, at, reducedMotion)
    const body = only(draws, 'piston-head')
    const marks = draws.filter((d) => SYMBOLS.includes(d.name))
    expect(marks.length, `frame ${frame} symbols`).toBeLessThanOrEqual(1)
    if (marks.length === 0) return null
    const m = marks[0]!
    return { name: m.name, x: Math.round(m.x - body.x), y: Math.round(m.y - body.y), w: m.w, h: m.h }
  }
  const atWindow = (name: string): { name: string; x: number; y: number; w: number; h: number } => ({ name, ...WINDOW })

  it('blits the arrow up while it waits to rise and rises (t 0–59), inside the head\'s window', () => {
    for (let frame = 0; frame < PISTON_HALF_F; frame += 1) expect(symbolAt(frame), `frame ${frame}`).toEqual(atWindow('piston-symbol-up'))
  })

  it('blits the calm bar at full reach (t 60)', () => {
    expect(symbolAt(PISTON_HALF_F)).toEqual(atWindow('piston-symbol-calm'))
  })

  it('blits the arrow down while it drops: steady before the warning, blinking 3 on / 3 off through it', () => {
    for (let frame = PISTON_HALF_F + 1; frame < WARN; frame += 1) expect(symbolAt(frame)?.name, `frame ${frame}`).toBe('piston-symbol-down')
    const beats: readonly (readonly [number, boolean])[] = [[0, true], [1, true], [2, true], [3, false], [6, true], [9, false], [12, true], [15, false]]
    for (const [offset, lit] of beats) {
      expect(symbolAt(WARN + offset) !== null, `warning frame ${offset}`).toBe(lit)
      if (lit) expect(symbolAt(WARN + offset)?.name).toBe('piston-symbol-down')
    }
  })

  it('keeps the arrow down steady under reduced motion', () => {
    for (let frame = WARN; frame < PISTON_CYCLE_F; frame += 1) {
      expect(symbolAt(frame, sim, true)?.name, `frame ${frame}`).toBe('piston-symbol-down')
    }
  })

  it('draws one symbol blit per frame and no loose-pixel fills for it', () => {
    const { draws, fills } = paint(WARN)
    expect(draws.filter((d) => d.name === 'piston-lamp')).toHaveLength(0)
    // Floating piston: rotor, shoe, head, symbol, legs — one blit of the symbol, never fills.
    expect(draws).toHaveLength(5)
    expect(fills.filter((f) => f.alpha === 1 && f.w === 1 && f.h === 1)).toHaveLength(0)
  })

  it('keeps the symbol inside the window and the body on the box on every frame', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const s = symbolAt(frame)
      if (s !== null) expect({ x: s.x, y: s.y, w: s.w, h: s.h }, `frame ${frame}`).toEqual(WINDOW)
      const body = only(paint(frame).draws, 'piston-head')
      const box = pistonBox(piston, frame)
      expect(body.y, `frame ${frame} top`).toBe(box.y)
      expect(body.y + body.h, `frame ${frame} bottom`).toBe(box.y + box.h)
    }
  })
})

describe('the window follows the head\'s real movement, not only the clock', () => {
  // A grounded piston at col 2, row 4: its box top is y 48 at rest (p.y = row * 16 - 16), full reach 48 px up.
  const cell = cellOf(2, 4)
  const symbolName = (sim: ReturnType<typeof createSim>, frame: number, c: PropCell = cell): string | null => {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, c, frameLookup, stateOf(sim, frame))
    const marks = draws.filter((d) => d.name.startsWith('piston-symbol-'))
    return marks.length === 0 ? null : marks[0]!.name
  }
  /** An Echo over the rod's columns that lets the head reach `travel` px: its underside at p.y - travel. */
  const echoAt = (p: Prop, travel: number): { x: number; y: number; w: number; h: number; life: number } => ({
    x: p.x,
    y: p.y - travel - 4,
    w: 32,
    h: 4,
    life: 240,
  })

  it('holds the head still under an Echo while the clock rises: the two-bar still sign', () => {
    const sim = createSim(GROUND)
    const rod = sim.props.props.find((p) => p.kind === 'piston')!
    sim.field.echoes.push(echoAt(rod, 24))
    let held = 0
    for (let frame = 1; frame < PISTON_HALF_F; frame += 1) {
      stepSim(sim, STILL)
      if (frame >= 31) {
        // From frame 31 the head sits on the Echo's underside (24 px at 0.8 px a frame) while the clock rises.
        expect(symbolName(sim, frame), `frame ${frame}`).toBe('piston-symbol-held')
        held += 1
      }
    }
    expect(held).toBeGreaterThan(0)
  })

  it('pulls the head down under a rising clock when an Echo is placed below it: the arrow down', () => {
    const sim = createSim(GROUND)
    const rod = sim.props.props.find((p) => p.kind === 'piston')!
    for (let frame = 1; frame <= 50; frame += 1) stepSim(sim, STILL) // the head is 40 px out, the clock still rising
    expect(symbolName(sim, 50)).toBe('piston-symbol-up')
    sim.field.echoes.push(echoAt(rod, 12)) // below the raised head: the Echo draws it down at 4 px a frame
    for (let frame = 51; frame <= 57; frame += 1) {
      stepSim(sim, STILL)
      expect(symbolName(sim, frame), `frame ${frame} pulled down`).toBe('piston-symbol-down')
    }
    stepSim(sim, STILL) // frame 58: seated on the Echo's underside, still
    expect(symbolName(sim, 58), 'resting on the Echo').toBe('piston-symbol-held')
  })

  it('rises again when the Echo lets go under a falling clock: the arrow up', () => {
    const sim = createSim(GROUND)
    const rod = sim.props.props.find((p) => p.kind === 'piston')!
    sim.field.echoes.push(echoAt(rod, 24))
    for (let frame = 1; frame <= 80; frame += 1) stepSim(sim, STILL) // t 80: the clock falls, the head held at 24
    expect(symbolName(sim, 80)).toBe('piston-symbol-held')
    sim.field.echoes.length = 0 // released
    stepSim(sim, STILL) // frame 81: the reach climbs 0.8 px, the head rises although the clock falls
    expect(symbolName(sim, 81), 'let go and rising').toBe('piston-symbol-up')
  })

  it('shows the same real-movement symbols on the pistons of 1-4, 2-4 and 4-3', () => {
    for (const [name, rows] of [['1-4', LEVEL_1_4_ROWS], ['2-4', LEVEL_2_4_ROWS], ['4-3', LEVEL_4_3_ROWS]] as const) {
      const sim = createSim(parseLevel(rows))
      const p = sim.props.props.find((q) => q.kind === 'piston')!
      const c: PropCell = { x: p.x, floor: p.y + p.h, wave: 0 }
      for (let frame = 1; frame <= 20; frame += 1) stepSim(sim, STILL)
      expect(symbolName(sim, 20, c), `${name} rising`).toBe('piston-symbol-up')
      sim.field.echoes.push(echoAt(p, 8)) // below the head (16 px out): pulled down at 4 px a frame
      stepSim(sim, STILL)
      expect(symbolName(sim, 21, c), `${name} pulled down`).toBe('piston-symbol-down')
      stepSim(sim, STILL)
      expect(symbolName(sim, 22, c), `${name} pulled down`).toBe('piston-symbol-down')
      stepSim(sim, STILL)
      expect(symbolName(sim, 23, c), `${name} held`).toBe('piston-symbol-held')
      sim.field.echoes.length = 0 // let go
      stepSim(sim, STILL)
      expect(symbolName(sim, 24, c), `${name} released`).toBe('piston-symbol-up')
    }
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
 * The shoe: a static slotted plate whose top edge sits on the box's floor line (`prop.y + prop.h`),
 * drawn first so the head and legs read on top of it. It never moves with the stroke — the same
 * rectangle on every frame of the cycle — so the height of the legs becomes the stroke position.
 */
describe('the piston shoe is a static plate on the floor line', () => {
  const sim = createSim(GROUND)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const cell = cellOf(2, 4)

  /** The painter draws the shoe first on the ground; the head and legs follow it. */
  function housingAt(frame: number): Recorded {
    const { ctx, draws } = recorder()
    PROP_TILES.get(PISTON)!(ctx, cell, frameLookup, stateOf(sim, frame))
    expect(draws[0].name, `frame ${frame} first blit`).toBe('piston-shoe')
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

  it('stands on the ground without a rotor: no rotor blit and no sweep, at every frame', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const { draws, fills } = paintAt(sim, 2, 4, frame)
      expect(draws.some((d) => d.name === 'piston-rotor'), `frame ${frame} rotor`).toBe(false)
      expect(fills.some((f) => f.alpha === ROTOR_SWEEP_ALPHA), `frame ${frame} sweep`).toBe(false)
    }
  })
})

/** The translucent disc a spinning blade sweeps: white at this alpha, 20×3 under each rotor hub. */
const ROTOR_SWEEP_ALPHA = 0.4

/**
 * M2, the rotor base. A piston whose base hangs in the air used to be drawn bare (a plate under it read
 * as a base with nothing holding it up); it now keeps the shoe **and** hovers on two rotors under it, so
 * the old "no plate for a floating piston" case is replaced by this one. The ground rule is unchanged
 * and still asserted above: the rotor is drawn exactly where `standsOnGround` is false.
 */
describe('a piston whose base hangs in the air hovers on the rotor base (M2)', () => {
  const sim = createSim(LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!

  it('draws the shoe on the floor line and the rotor assembly under it, at every frame', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const { draws } = paintAt(sim, 2, 2, frame)
      const box = pistonBox(piston, frame)
      const floor = piston.y + piston.h

      const shoe = only(draws, 'piston-shoe')
      expect(shoe.y, `frame ${frame} shoe top`).toBe(floor)
      expect({ w: shoe.w, h: shoe.h }, `frame ${frame} shoe size`).toEqual({ w: 36, h: 5 })
      expect(shoe.x + shoe.w / 2, `frame ${frame} shoe centre`).toBe(box.x + box.w / 2)

      // The rotor sprite's first row repeats the shoe's bottom outline row, so it starts 4 px below the
      // floor line; it is exactly as wide as the shoe, so the blades never reach past it.
      const rotor = only(draws, 'piston-rotor')
      expect(rotor.y, `frame ${frame} rotor top`).toBe(floor + 4)
      expect({ w: rotor.w, h: rotor.h }, `frame ${frame} rotor size`).toEqual({ w: 36, h: 12 })
      expect(rotor.x + rotor.w / 2, `frame ${frame} rotor centre`).toBe(box.x + box.w / 2)
      // Under everything else: the shoe and the head are painted over it.
      expect(draws.indexOf(rotor), `frame ${frame} rotor order`).toBe(0)
    }
  })

  it('is the body alone on its shoe and rotor at rest', () => {
    const { draws } = paintAt(sim, 2, 2, 0)
    expect(draws.map((d) => d.name)).toEqual(['piston-rotor', 'piston-shoe', 'piston-head', 'piston-symbol-up'])
  })

  it('alternates the wide and the narrow blade every two frames of the cycle', () => {
    const index = (frame: number): number => only(paintAt(sim, 2, 2, frame).draws, 'piston-rotor').index
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(index)).toEqual([0, 0, 1, 1, 0, 0, 1, 1])
  })

  it('paints the translucent sweep under each rotor and hands the context back opaque', () => {
    for (const frame of [0, 30, 60, 102]) {
      const { fills, alphaAfter } = paintAt(sim, 2, 2, frame)
      const sweep = fills.filter((f) => f.alpha === ROTOR_SWEEP_ALPHA)
      const floor = piston.y + piston.h
      expect(sweep, `frame ${frame}`).toEqual([
        { x: piston.x - 2 + 1, y: floor + 13, w: 16, h: 3, style: INK.white, alpha: ROTOR_SWEEP_ALPHA },
        { x: piston.x - 2 + 19, y: floor + 13, w: 16, h: 3, style: INK.white, alpha: ROTOR_SWEEP_ALPHA },
      ])
      expect(alphaAfter, `frame ${frame} alpha restored`).toBe(1)
    }
  })

  it('keeps every rotor and sweep pixel inside the shoe\'s own 36 px, at every frame', () => {
    // Two floating pistons three tiles apart stand 12 px apart as drawn; a blade that reaches past its
    // shoe meets its neighbour's and the pair reads as one long bar.
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const { draws, fills } = paintAt(sim, 2, 2, frame)
      const shoe = only(draws, 'piston-shoe')
      const rotor = only(draws, 'piston-rotor')
      const sweep = fills.filter((f) => f.alpha === ROTOR_SWEEP_ALPHA)
      expect(sweep, `frame ${frame} sweep bars`).toHaveLength(2)
      for (const part of [rotor, ...sweep]) {
        expect(part.x, `frame ${frame} left edge`).toBeGreaterThanOrEqual(shoe.x)
        expect(part.x + part.w, `frame ${frame} right edge`).toBeLessThanOrEqual(shoe.x + 36)
      }
    }
  })
})

/**
 * The scissor legs replace the rod: one precomputed frame per whole pixel of reach, blitted from the
 * head's underside down to the floor line, so the legs are exactly as tall as the head is out.
 */
describe('the scissor legs stand between the head and the floor', () => {
  const sim = createSim(GROUND)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const floor = piston.y + piston.h

  it('reaches from the head\'s underside to the floor line, at every frame the head is out', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const { draws } = paintAt(sim, 2, 4, frame)
      const box = pistonBox(piston, frame)
      const reach = piston.y - box.y
      const legs = draws.filter((d) => d.name === 'piston-legs')
      if (reach < 3) {
        expect(legs, `frame ${frame} (reach ${reach})`).toHaveLength(0)
        continue
      }
      expect(legs, `frame ${frame} (reach ${reach})`).toHaveLength(1)
      const head = only(draws, 'piston-head')
      expect(legs[0].y, `frame ${frame} top`).toBe(head.y + head.h)
      expect(legs[0].y + legs[0].h, `frame ${frame} bottom`).toBeCloseTo(floor, 9)
      expect(legs[0].h, `frame ${frame} height`).toBeCloseTo(reach, 9)
      expect(legs[0].x, `frame ${frame} left`).toBe(head.x)
      expect(legs[0].w, `frame ${frame} width`).toBe(36)
      // The frame is the one drawn for this reach, to the pixel: frame 0 is the 3 px stub, and the
      // source rows are that frame's bottom `rows` rows — the legs stand on the mask's last row.
      const rows = Math.round(reach)
      expect(legs[0].index, `frame ${frame} legs frame`).toBe(rows - 3)
      expect(legs[0].sy, `frame ${frame} source top`).toBe(48 - rows)
      expect(legs[0].sh, `frame ${frame} source rows`).toBe(rows)
    }
  })

  it('is absent at rest and below 3 px of reach, and present from 3 px on', () => {
    const legsAt = (frame: number): number => paintAt(sim, 2, 4, frame).draws.filter((d) => d.name === 'piston-legs').length
    expect(legsAt(0)).toBe(0)
    expect(legsAt(3)).toBe(0) // 2.4 px out
    expect(legsAt(4)).toBe(1) // 3.2 px out
    expect(legsAt(60)).toBe(1)
    expect(legsAt(117)).toBe(0) // 2.4 px out, sinking
    expect(legsAt(PISTON_CYCLE_F)).toBe(0)
  })

  it('stops with the head under a ceiling: the legs are the clipped stroke, not the full one', () => {
    const pinned = createSim(parseLevel(['..........', '..###.....', '..........', 'S........F', '..p.......', '##########']))
    const rod = pinned.props.props.find((p) => p.kind === 'piston')!
    const { draws } = paintAt(pinned, 2, 4, PISTON_HALF_F)
    const box = pistonBox(rod, PISTON_HALF_F)
    const legs = only(draws, 'piston-legs')
    expect(rod.y - box.y).toBeLessThan(PISTON_EXTEND_PX)
    expect(legs.h).toBe(rod.y - box.y)
    expect(legs.y).toBe(box.y + box.h)
  })
})

/** A loose-pixel effect's fills, picked out by ink and alpha. */
function fx(fills: readonly Fill[], style: string, alpha: number): Fill[] {
  return fills.filter((f) => f.style === style && f.alpha === alpha)
}

/**
 * The effects are loose pixels with no outline (spec § 9), painted as plain rectangles, and a pure
 * function of the prop's cycle `t` — the same frame always paints the same pixels.
 */
describe('the piston\'s effects are a pure function of its cycle', () => {
  const ground = createSim(GROUND)
  const piston = ground.props.props.find((p) => p.kind === 'piston')!
  const floor = piston.y + piston.h
  /** The 36-wide sprite's left edge: 2 px left of the 32-wide box. */
  const left = piston.x - 2
  const WARN = PISTON_CYCLE_F - PISTON_WARN_F

  /** FX1's two puffs a side: a cream one that rises and a white one that hugs the foot. */
  const steam = (fills: readonly Fill[]): Fill[] => [...fx(fills, INK.cream, 0.85), ...fx(fills, INK.white, 0.9)]
  /** FX2's three sparks a side, all opaque. */
  const sparks = (fills: readonly Fill[]): Fill[] =>
    fills.filter((f) => f.alpha === 1 && f.h === 1 && f.w <= 2 && [INK.brassLight, INK.white, INK.amber].includes(f.style as never))
  /** FX3's puff a side: cream, fading from 0.8. */
  const dust = (fills: readonly Fill[]): Fill[] =>
    fills.filter((f) => f.style === INK.cream && f.alpha !== 0.85 && f.alpha < 1)

  it('FX1: vents steam at both feet through the warning, and only then', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const puffs = steam(paintAt(ground, 2, 4, frame).fills)
      // Two puffs a side, each puff two overlapping rectangles.
      expect(puffs, `frame ${frame}`).toHaveLength(frame >= WARN ? 8 : 0)
    }
    // The first frame of the warning: both puffs sit at the feet, 3 px outside the shoe on each side.
    const first = steam(paintAt(ground, 2, 4, WARN).fills)
    expect(first.filter((f) => f.x + f.w <= left).length).toBe(4)
    expect(first.filter((f) => f.x >= left + 36).length).toBe(4)
    for (const f of first) expect(f.y + f.h).toBeLessThanOrEqual(floor)
    // The cream puff rises as the window runs: its top is higher on the last frame than on the first.
    const top = (frame: number): number => Math.min(...fx(paintAt(ground, 2, 4, frame).fills, INK.cream, 0.85).map((f) => f.y))
    expect(top(PISTON_CYCLE_F - 1)).toBeLessThan(top(WARN))
  })

  it('FX2: throws sparks off the head\'s top corners for 7 frames from full reach, and only then', () => {
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const lit = sparks(paintAt(ground, 2, 4, frame).fills)
      const on = frame >= PISTON_HALF_F && frame < PISTON_HALF_F + 7
      expect(lit, `frame ${frame}`).toHaveLength(on ? 6 : 0)
    }
    // On the strike frame the sparks hug the corners: within 3 px of the head's sides and top.
    const { draws, fills } = paintAt(ground, 2, 4, PISTON_HALF_F)
    const head = only(draws, 'piston-head')
    for (const f of sparks(fills)) {
      const outside = f.x + f.w <= head.x + 1 || f.x >= head.x + head.w - 1
      expect(outside, `spark at ${f.x},${f.y}`).toBe(true)
      expect(Math.abs(f.y - head.y)).toBeLessThanOrEqual(3)
    }
    // And they fly: the outermost spark is further out six frames later.
    const reach = (frame: number): number => Math.max(...sparks(paintAt(ground, 2, 4, frame).fills).map((f) => f.x))
    expect(reach(PISTON_HALF_F + 6)).toBeGreaterThan(reach(PISTON_HALF_F))
  })

  it('FX3: rolls dust out along the floor for 12 frames after the head seats, and only then', () => {
    // The second cycle: the head has just come down. The first cycle is skipped — at level load the
    // head has not landed, it has only ever been there.
    for (let t = 0; t < PISTON_CYCLE_F; t += 1) {
      const puffs = dust(paintAt(ground, 2, 4, PISTON_CYCLE_F + t).fills)
      expect(puffs, `t ${t}`).toHaveLength(t < 12 ? 4 : 0)
    }
    for (let frame = 0; frame < 12; frame += 1) {
      expect(dust(paintAt(ground, 2, 4, frame).fills), `first cycle, frame ${frame}`).toHaveLength(0)
    }
    // It rolls outward and fades.
    const at = (t: number): Fill[] => dust(paintAt(ground, 2, 4, PISTON_CYCLE_F + t).fills)
    expect(Math.min(...at(11).map((f) => f.x))).toBeLessThan(Math.min(...at(0).map((f) => f.x)))
    expect(Math.max(...at(11).map((f) => f.x + f.w))).toBeGreaterThan(Math.max(...at(0).map((f) => f.x + f.w)))
    expect(at(11)[0].alpha).toBeLessThan(at(0)[0].alpha)
    expect(at(0)[0].alpha).toBe(0.8)
    // The puff is a 8×8 blob centred 2 px above the floor line, so it laps 2 px over the shoe's top.
    for (const f of at(0)) expect(f.y + f.h).toBeLessThanOrEqual(floor + 2)
  })

  it('FX3: raises no dust under a piston that hangs in the air — there is no floor to roll along', () => {
    const floating = createSim(LEVEL)
    for (let t = 0; t < 12; t += 1) {
      expect(dust(paintAt(floating, 2, 2, PISTON_CYCLE_F + t).fills), `t ${t}`).toHaveLength(0)
    }
  })

  it('hands the context back opaque on every frame, and paints the same pixels for the same frame', () => {
    for (let frame = 0; frame < 2 * PISTON_CYCLE_F; frame += 1) {
      const a = paintAt(ground, 2, 4, frame)
      const b = paintAt(ground, 2, 4, frame)
      expect(a.alphaAfter, `frame ${frame} alpha`).toBe(1)
      expect(b.fills, `frame ${frame} fills`).toEqual(a.fills)
      expect(b.draws, `frame ${frame} draws`).toEqual(a.draws)
    }
  })

  it('FX2: under a ceiling the sparks fly from the frame the head stops against it, not from t 60', () => {
    // A ceiling 16 px above the head: the stroke reaches it on t 20 (0.8 px a frame) and is pinned there.
    const pinned = createSim(parseLevel(['..........', '..###.....', '..........', 'S........F', '..p.......', '##########']))
    const rod = pinned.props.props.find((p) => p.kind === 'piston')!
    const reachAt = (frame: number): number => rod.y - pistonBox(rod, frame).y
    let contact = -1
    for (let frame = 1; frame <= PISTON_HALF_F && contact < 0; frame += 1) {
      if (reachAt(frame) > reachAt(frame - 1) && reachAt(frame + 1) <= reachAt(frame)) contact = frame
    }
    expect(contact).toBe(20)
    expect(reachAt(contact)).toBe(16)

    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      const lit = sparks(paintAt(pinned, 2, 4, frame).fills)
      const on = frame >= contact && frame < contact + 7
      expect(lit, `frame ${frame}`).toHaveLength(on ? 6 : 0)
    }
    // At the head's corners where it actually is: against the ceiling.
    const { draws, fills } = paintAt(pinned, 2, 4, contact)
    const head = only(draws, 'piston-head')
    for (const f of sparks(fills)) expect(Math.abs(f.y - head.y)).toBeLessThanOrEqual(3)
  })

  it('FX2: a head with no room to rise at all throws no sparks', () => {
    const stuck = createSim(parseLevel(['..........', '..........', '..###.....', 'S........F', '..p.......', '##########']))
    const rod = stuck.props.props.find((p) => p.kind === 'piston')!
    expect(rod.y - pistonBox(rod, PISTON_HALF_F).y).toBe(0)
    for (let frame = 0; frame < PISTON_CYCLE_F; frame += 1) {
      expect(sparks(paintAt(stuck, 2, 4, frame).fills), `frame ${frame}`).toHaveLength(0)
    }
  })

  it('keeps a phase-shifted piston\'s effects on its own clock', () => {
    const late = createSim(parseLevel(['..........', '..........', '..........', 'S........F', '..q.......', '##########']))
    // 'q' is half a cycle on: its warning runs at frames 42–59 and its strike is frame 0.
    expect(steam(paintAt(late, 2, 4, WARN - PISTON_HALF_F).fills)).toHaveLength(8)
    expect(steam(paintAt(late, 2, 4, WARN).fills)).toHaveLength(0)
    expect(sparks(paintAt(late, 2, 4, 0).fills)).toHaveLength(6)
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
