import { beforeEach, describe, expect, it } from 'vitest'
import type { Enemy } from '../game/enemies.ts'
import { createSim, type SimState } from '../game/sim.ts'
import { profileRules } from '../levels/level-rules.ts'
import { Run, approach, beat1, beat2, HATCH_LURE, lure, MOMENT_LURE } from '../levels/test/test-2-3-player.ts'
import { GULL_DOCK_ROW, HATCH, LEVEL_META, LEVEL_ROWS, MOMENT, QUAY_ROW } from '../levels/test/test-2-3.level.ts'
import { TILE } from '../physics/constants.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { worldStateOf } from './preview.ts'
import { AIM_BOX_PX, AIM_LINE_PX, LURE_H, LURE_W, lureAt, WorldPainter, type WorldState } from './world.ts'

// A Hook-Gull's signs: the `!` and the sight say that it aims, and the board before the first one says at what.

/** The red of the `!`. */
const ALARM = '#FF4A3D'

interface Fill {
  readonly colour: string
  readonly x: number
  readonly y: number
}

function makeContext(fills: Fill[] = []): CanvasRenderingContext2D {
  const object: Record<string, unknown> = { fillStyle: '' }
  return new Proxy(object, {
    get(_, property) {
      if (property === 'fillRect') return (x: number, y: number): void => void fills.push({ colour: String(object.fillStyle), x, y })
      if (property === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (property in object) return object[property as string]
      return (): void => {}
    },
    set(_, property, value) {
      object[property as string] = value
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext()
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = { createElement: (): StubCanvas => new StubCanvas() }
})

const MAP = parseLevel(LEVEL_ROWS)

/** One painter for the file: each new one paints the whole level first, which takes a second on a slow machine. */
let shared: WorldPainter | undefined
const painter = (): WorldPainter => (shared ??= new WorldPainter(undefined, LEVEL_META.artKit))

/** The room with Pip standing at `x` on `row`, and the gull whose place is at `col`. */
function standing(x: number, row: number, col: number): { sim: SimState; gull: Enemy } {
  const sim = createSim(MAP, undefined, profileRules(LEVEL_META))
  sim.player.x = x
  sim.player.y = row * TILE - sim.player.h
  return { sim, gull: sim.enemies.enemies.find((e) => e.kind === 'hook-gull' && e.homeX === col * TILE)! }
}

/** Where a red sign is painted over this gull. */
function signs(sim: SimState, gull: Enemy, over: Partial<WorldState> = {}): Fill[] {
  const fills: Fill[] = []
  painter().draw(makeContext(fills), 480, 0, 0, { ...worldStateOf(sim, sim.player.x, sim.player.y), ...over })
  return fills.filter((f) => f.colour === ALARM && Math.abs(f.x - gull.x - gull.w / 2) <= 2)
}

describe('the `!` of a Hook-Gull', () => {
  it.each([
    ['the hatch', HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col],
    ['the moment', MOMENT_LURE.from, QUAY_ROW, MOMENT.gullCol],
  ])('is not there while it hovers at its place, however near he stands: %s', (_name, x, row, col) => {
    const { sim, gull } = standing(x, row, col)
    expect(signs(sim, gull)).toEqual([])
    sim.player.x = gull.x - 20
    sim.player.y = gull.y
    expect(signs(sim, gull)).toEqual([])
  })

  it('stands over its head from the first to the last frame it aims, with the rule and without', () => {
    const { sim, gull } = standing(HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col)
    for (const lock of [1, 15, 30]) {
      gull.lock = lock
      for (const over of [{}, { gullGuards: undefined }]) {
        const red = signs(sim, gull, over)
        expect(red.length, `lock ${lock}`).toBeGreaterThan(0)
        for (const f of red) expect(f.y).toBeLessThan(gull.y)
      }
    }
  })

  it('is gone once it dives, and while it flies home', () => {
    const { sim, gull } = standing(HATCH_LURE.from, GULL_DOCK_ROW, HATCH.col)
    gull.lock = 30
    gull.dive = 40
    expect(signs(sim, gull)).toEqual([])
    gull.lock = 0
    gull.dive = 0
    gull.y += 20
    expect(signs(sim, gull)).toEqual([])
  })
})

describe('the board before the first gull', () => {
  const KIT = LEVEL_META.artKit
  if (KIT.name !== 'brasswater-harbour') throw new Error('no harbour kit')
  const [board] = KIT.lureBoards!
  const left = board!.col * TILE

  it('stands on the gull’s dock between the flag and the net, clear of both, of the deck and of the way up', () => {
    expect(KIT.lureBoards).toHaveLength(1)
    expect(board!.floorRow).toBe(GULL_DOCK_ROW)
    expect(left).toBeGreaterThanOrEqual(46 * TILE)
    expect(left + LURE_W).toBeLessThan(HATCH.netFromCol * TILE)
    expect(GULL_DOCK_ROW * TILE - LURE_H - 12).toBeGreaterThan(HATCH.gullRow * TILE)
  })

  it('is wholly in the picture as he comes to the flag, before he can jump at the gull', () => {
    const run = new Run()
    beat1(run)
    beat2(run)
    expect(run.sim.player.x).toBeLessThan(HATCH_LURE.from)
    expect(left).toBeGreaterThanOrEqual(run.camera.x)
    expect(left + LURE_W).toBeLessThanOrEqual(run.camera.x + run.camera.width)
    expect(GULL_DOCK_ROW * TILE - LURE_H).toBeGreaterThan(run.camera.y)
  })

  it('shows the gull leave only once the ghost flies, and Pip go up only once the gull is on its way', () => {
    expect(lureAt(0)).toEqual({ ghost: 0, gull: 0, pip: 0 })
    const all = Array.from({ length: 200 }, (_, f) => lureAt(f))
    for (const at of all) {
      if (at.gull > 0) expect(at.ghost).toBeGreaterThan(0)
      if (at.pip > 0) expect(at.gull).toBeGreaterThan(0)
    }
    expect(all[199]).toEqual({ ghost: 1, gull: 1, pip: 1 })
  })
})

describe('the sight of a gull that aims at a ghost', () => {
  interface Mark {
    readonly what: 'strokeRect' | 'stroke' | 'image'
    readonly colour: string
    readonly width: number
    readonly at: readonly number[]
  }

  /** Everything stroked and every picture laid down, in order. */
  function marks(sim: SimState): Mark[] {
    const seen: Mark[] = []
    const plain = makeContext()
    const ctx = new Proxy(plain as unknown as Record<string, unknown>, {
      get(object, property) {
        const note = (what: Mark['what']) => (...at: unknown[]): void => {
          seen.push({ what, colour: String(object.strokeStyle), width: Number(object.lineWidth), at: at.filter((v): v is number => typeof v === 'number') })
        }
        if (property === 'strokeRect' || property === 'stroke') return note(property)
        if (property === 'drawImage') return note('image')
        return object[property as string]
      },
      set(object, property, value) {
        object[property as string] = value
        return true
      },
    }) as unknown as CanvasRenderingContext2D
    painter().draw(ctx, 480, 0, 0, worldStateOf(sim, sim.player.x, sim.player.y))
    return seen
  }

  /** The first gull with its lock-on half done, as the real run brings it there. */
  function aiming(): SimState {
    // The painter keeps what it painted per map, so this run plays on the same one.
    const run = new Run(createSim(MAP, undefined, profileRules(LEVEL_META)))
    beat1(run)
    beat2(run)
    approach(run, HATCH_LURE)
    lure(run, 'right', HATCH_LURE)
    run.must('the lock-on', () => run.sim.enemies.enemies.some((e) => (e.lock ?? 0) === 15), { right: true, up: true }, 60)
    return run.sim
  }

  it('boxes the spot on a dark edge, in a line of two pixels, and over the ghost', () => {
    const sim = aiming()
    const gull = sim.enemies.enemies.find((e) => (e.lock ?? 0) > 0)!
    const seen = marks(sim)
    const boxes = seen.filter((m) => m.what === 'strokeRect' && m.at[2] === AIM_BOX_PX)
    expect(boxes.map((m) => m.width)).toEqual([AIM_LINE_PX + 2, AIM_LINE_PX])
    expect(new Set(boxes.map((m) => m.colour)).size).toBe(2)
    for (const box of boxes) {
      expect(box.at[0]! + AIM_BOX_PX / 2).toBe(Math.round(gull.targetX!))
      expect(box.at[1]! + AIM_BOX_PX / 2).toBe(Math.round(gull.targetY!))
    }
    expect(seen.filter((m) => m.what === 'stroke' && m.width >= AIM_LINE_PX).length).toBeGreaterThanOrEqual(2)
    // The ghost's own pictures are all laid down before it.
    const echo = sim.field.echoes[0]!
    const ghost = seen.findIndex((m) => m.what === 'image' && Math.abs(m.at[0]! - echo.x) < 24 && Math.abs(m.at[1]! - echo.y) < 40)
    expect(ghost).toBeGreaterThan(0)
    expect(seen.indexOf(boxes[0]!)).toBeGreaterThan(ghost)
  })

  it('is gone while the gull hovers', () => {
    const sim = aiming()
    for (const enemy of sim.enemies.enemies) enemy.lock = 0
    expect(marks(sim).filter((m) => m.what === 'strokeRect' && m.at[2] === AIM_BOX_PX)).toEqual([])
  })
})
