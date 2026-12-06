import { describe, expect, it } from 'vitest'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import {
  createPiston,
  createWindmill,
  PISTON_CYCLE_F,
  PISTON_EXTEND_PX,
  PISTON_H,
  PISTON_HALF_F,
  PISTON_W,
  PISTON_WARN_F,
  pistonBox,
  pistonCrushing,
  pistonExtension,
  pistonSolid,
  pistonWarning,
  WINDMILL_CYCLE_F,
  WINDMILL_H,
  windmillAngle,
  WINDMILL_RADIUS,
  WINDMILL_TREAD_H,
  WINDMILL_TREAD_W,
  WINDMILL_TREADS,
  windmillTreadBox,
} from './props.ts'
import { createSim, stepSim, type SimInput } from './sim.ts'

const STILL: SimInput = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  sprint: false,
  echoPressed: false,
}

/**
 * A level whose tiles place two pistons and two windmills, each at its own column and row:
 *   piston   p: (col 2, row 2), (col 3, row 4)
 *   windmill m: (col 8, row 2), (col 8, row 4)
 * A floor and a spawn/goal keep `createSim` happy; the goal is far enough right that an idle run
 * never finishes.
 */
const PROPS_LEVEL = parseLevel([
  '............',
  '............',
  '..p.....m...',
  '............',
  'S..p....m..F',
  '############',
])

/** A level with no prop tiles at all — the control. */
const BARE_LEVEL = parseLevel(['S..........F', '############'])

describe('props are built from the level once, at load', () => {
  it('yields exactly the props its tiles place, by kind and coordinates', () => {
    const sim = createSim(PROPS_LEVEL)

    expect(sim.props.props).toHaveLength(4)
    expect(sim.props.props.map((p) => ({ kind: p.kind, x: p.x, y: p.y }))).toEqual([
      { kind: 'piston', x: 2 * TILE, y: 3 * TILE - PISTON_H },
      { kind: 'piston', x: 3 * TILE, y: 5 * TILE - PISTON_H },
      { kind: 'windmill', x: 8 * TILE, y: 3 * TILE - WINDMILL_H },
      { kind: 'windmill', x: 8 * TILE, y: 5 * TILE - WINDMILL_H },
    ])
  })

  it('holds no props on a level without a prop tile', () => {
    expect(createSim(BARE_LEVEL).props.props).toEqual([])
  })
})

/** One run of `frames` idle steps over the props level, recording every prop's derived state. */
function record(frames: number): { ext: number[]; ang: number[] } {
  const sim = createSim(PROPS_LEVEL)
  const piston = sim.props.props.find((p) => p.kind === 'piston')!
  const mill = sim.props.props.find((p) => p.kind === 'windmill')!

  const ext: number[] = []
  const ang: number[] = []
  for (let i = 0; i < frames; i++) {
    stepSim(sim, STILL)
    ext.push(pistonExtension(piston, sim.frames))
    ang.push(windmillAngle(mill, sim.frames))
  }
  return { ext, ang }
}

describe('pistons and windmills on a loaded level', () => {
  it('gives identical per-frame state across two runs of the same input', () => {
    const a = record(200)
    const b = record(200)

    expect(a.ext).toEqual(b.ext)
    expect(a.ang).toEqual(b.ang)
    // A run that never moves would also be "identical"; the positive checks below are what make
    // this a determinism test rather than a test that two arrays of zeroes match.
    expect(new Set(a.ext).size).toBeGreaterThan(1)
    expect(new Set(a.ang).size).toBeGreaterThan(1)
  })

  it('extends the loaded piston to 48 px, and is solid from full extension through the retraction half', () => {
    const sim = createSim(PROPS_LEVEL)
    const piston = sim.props.props.find((p) => p.kind === 'piston')!
    const half = PISTON_CYCLE_F / 2

    const seen: { frame: number; extension: number; solid: boolean }[] = []
    for (let i = 0; i < PISTON_CYCLE_F; i++) {
      stepSim(sim, STILL)
      seen.push({
        frame: sim.frames,
        extension: pistonExtension(piston, sim.frames),
        solid: pistonSolid(piston, sim.frames),
      })
    }

    const full = seen.filter((s) => s.extension >= PISTON_EXTEND_PX - 1e-9)
    expect(full).toHaveLength(1)
    expect(full[0].frame).toBe(half)

    // Solid from full extension through the retraction half — the window the decision fixed
    // (t ∈ [60, 120)). It is not solid while extending, before full reach.
    const solidFrames = seen.filter((s) => s.solid).map((s) => s.frame)
    expect(solidFrames).toHaveLength(PISTON_HALF_F)
    expect(solidFrames[0]).toBe(half) // first solid frame = full extension
    expect(solidFrames[solidFrames.length - 1]).toBe(PISTON_CYCLE_F - 1) // last = one before the wrap
    expect(pistonSolid(piston, half - 1)).toBe(false) // not solid just before full reach
    expect(pistonSolid(piston, PISTON_CYCLE_F)).toBe(false) // not solid at the wrap (fully retracted)

    // Solid and crushing never overlap: a piston is one or the other, never both.
    for (const frame of solidFrames) expect(pistonCrushing(piston, frame)).toBe(false)

    // It retracts again rather than staying out.
    expect(seen[seen.length - 1].extension).toBeLessThan(PISTON_EXTEND_PX)
  })

  it('turns the loaded windmill through a full period and back to its starting angle', () => {
    const sim = createSim(PROPS_LEVEL)
    const mill = sim.props.props.find((p) => p.kind === 'windmill')!

    expect(windmillAngle(mill, sim.frames)).toBe(0)

    for (let i = 0; i < WINDMILL_CYCLE_F; i++) stepSim(sim, STILL)

    // Back where it started after one full period, not merely moved.
    expect(sim.frames).toBe(WINDMILL_CYCLE_F)
    expect(windmillAngle(mill, sim.frames)).toBeCloseTo(0, 6)
    // And it genuinely advanced on the way: a quarter of the period is a quarter turn.
    expect(windmillAngle(mill, WINDMILL_CYCLE_F / 4)).toBeCloseTo(Math.PI / 2, 6)
  })
})

describe('piston contract', () => {
  it('extends 48 px at the middle of its 2 s cycle and returns to zero', () => {
    const p = createPiston(0, 0)
    expect(pistonExtension(p, 0)).toBe(0)
    expect(pistonExtension(p, 60)).toBe(PISTON_EXTEND_PX)
    expect(pistonExtension(p, 120)).toBe(0)
  })

  it('is solid only when fully extended, and crushes only while extending', () => {
    const p = createPiston(0, 0)
    expect(pistonSolid(p, 60)).toBe(true)
    expect(pistonSolid(p, 0)).toBe(false)
    expect(pistonCrushing(p, 30)).toBe(true)
    expect(pistonCrushing(p, 60)).toBe(false)
  })

  it('warns for exactly the last 18 frames of the descent, and moves nothing by warning (D2)', () => {
    const p = createPiston(0, 0)
    const warning = []
    for (let frame = 0; frame < PISTON_CYCLE_F; frame++) {
      if (pistonWarning(p, frame)) warning.push(frame)
    }
    expect(warning).toHaveLength(PISTON_WARN_F)
    expect(warning[0]).toBe(PISTON_CYCLE_F - PISTON_WARN_F)
    expect(warning[warning.length - 1]).toBe(PISTON_CYCLE_F - 1)

    // The cue is presentation only: the stroke at a warning frame is the same stroke it always was.
    expect(pistonExtension(p, PISTON_CYCLE_F - PISTON_WARN_F)).toBeCloseTo(
      ((PISTON_WARN_F / PISTON_HALF_F) * PISTON_EXTEND_PX),
      6,
    )
  })

  it('starts each piston at the phase its own tile names (D3)', () => {
    const phased = parseLevel(['............', 'S.p.q.....F.', '############'])
    const pistons = createSim(phased).props.props.filter((p) => p.kind === 'piston')
    expect(pistons.map((p) => p.phase)).toEqual([0, PISTON_CYCLE_F / 2])
    // Half a cycle apart: one rests while the other is at full reach.
    expect(pistonExtension(pistons[0], 0)).toBe(0)
    expect(pistonExtension(pistons[1], 0)).toBe(PISTON_EXTEND_PX)
  })
})

describe('piston box', () => {
  // A piston bolted to a floor: `y + h` is the line it stands on, and the body is drawn up from it.
  const PISTON_X = 80
  const FLOOR_Y = 192
  const p = createPiston(PISTON_X, FLOOR_Y - PISTON_H)

  it('translates the retracted rectangle along the rod instead of growing it', () => {
    const rest = pistonBox(p, 0)
    const full = pistonBox(p, PISTON_CYCLE_F / 2)

    // The same rectangle, moved: width and height never change across the cycle.
    expect(full.w).toBe(rest.w)
    expect(full.h).toBe(rest.h)
    expect(full.w).toBe(PISTON_W)
    expect(full.h).toBe(PISTON_H)

    // At full extension it has moved up by exactly the travel, and sideways by nothing.
    expect(full.x).toBe(rest.x)
    expect(full.y).toBe(rest.y - PISTON_EXTEND_PX)
  })

  it('never reaches below the prop floor, at any frame of the cycle', () => {
    const floor = p.y + p.h
    for (let frame = 0; frame <= PISTON_CYCLE_F; frame += 1) {
      const box = pistonBox(p, frame)
      expect(box.y + box.h).toBeLessThanOrEqual(floor)
    }
  })
})

describe('windmill contract', () => {
  it('turns once per 5 s, clockwise on screen', () => {
    const w = createWindmill(0, 0)
    expect(windmillAngle(w, 0)).toBe(0)
    expect(windmillAngle(w, 75)).toBeCloseTo(Math.PI / 2, 6)
    expect(windmillAngle(w, 150)).toBeCloseTo(Math.PI, 6)
    // A full turn wraps back to 0 at the end of the 300-frame cycle.
    expect(windmillAngle(w, 300)).toBeCloseTo(0, 6)

    // Clockwise with y down: the tread that starts at 3 o'clock is at 6 o'clock a quarter turn later.
    const hub = { x: w.x + w.w / 2, y: w.y + w.h / 2 }
    const start = windmillTreadBox(w, 0, 0)
    expect(start.x + start.w / 2).toBeCloseTo(hub.x + WINDMILL_RADIUS, 6)
    expect(start.y).toBeCloseTo(hub.y, 6)
    const quarter = windmillTreadBox(w, 75, 0)
    expect(quarter.x + quarter.w / 2).toBeCloseTo(hub.x, 6)
    expect(quarter.y).toBeCloseTo(hub.y + WINDMILL_RADIUS, 6)
  })

  it('carries four level treads a quarter turn apart, each a fixed size at every angle', () => {
    const w = createWindmill(0, 0)
    expect(WINDMILL_TREADS).toBe(4)
    for (const frame of [0, 17, 100, 299]) {
      for (let k = 0; k < WINDMILL_TREADS; k++) {
        const tread = windmillTreadBox(w, frame, k)
        // Level: a tread is always the same flat box, wherever it is on the circle.
        expect(tread.w).toBe(WINDMILL_TREAD_W)
        expect(tread.h).toBe(WINDMILL_TREAD_H)
        // Tread k is where tread 0 will be k quarter turns later.
        const later = windmillTreadBox(w, frame + k * 75, 0)
        expect(tread.x).toBeCloseTo(later.x, 6)
        expect(tread.y).toBeCloseTo(later.y, 6)
      }
    }
  })
})
