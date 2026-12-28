import { beforeEach, describe, expect, it } from 'vitest'
import { createSim, stepSim, type SimState } from '../../game/sim.ts'
import { wayIsClear } from '../../levels/guarded-way.ts'
import { HATCH, LEVEL_META, LEVEL_ROWS } from '../../levels/level1-3.level.ts'
import { RUN } from '../../levels/level1-3.runs.ts'
import { decodeInputs } from '../../levels/replay-format.ts'
import { TILE } from '../../physics/constants.ts'
import { isSolid, parseLevel, tileAt } from '../../physics/tilemap.ts'
import { VIEW_H } from '../camera.ts'
import { worldStateOf } from '../preview.ts'
import { WorldPainter } from '../world.ts'
import { PICTURE_H, PICTURE_W, paintGuardedWay, paintWayPicture, type PaintRect } from './hatch.ts'
import { INK, MEADOW_PAINT, MEADOW_TERRAIN, MEADOW_THEME } from './palette.ts'

const MAP = parseLevel(LEVEL_ROWS)
const WAY = LEVEL_META.artKit.guardedWay!

/** Every pixel the hatch, its marks, the trail and the picture paint, with the colour that ends up there. */
function pixels(clear: boolean, frames = 0): Map<string, string> {
  const out = new Map<string, string>()
  const rect: PaintRect = (x, y, w, h, colour) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.set(`${x + i},${y + j}`, colour)
  }
  paintGuardedWay(rect, WAY, clear, frames)
  paintWayPicture(rect, WAY)
  return out
}
const look = (clear: boolean, frames = 0): string => JSON.stringify([...pixels(clear, frames)])
/** The pixels of one colour between two columns, as positions. */
function where(of: Map<string, string>, colour: string, from: number, to: number): [number, number][] {
  return [...of].flatMap(([key, c]) => {
    const [x, y] = key.split(',').map(Number)
    return c === colour && x >= from * TILE && x < to * TILE ? [[x, y] as [number, number]] : []
  })
}

describe('the guarded hatch', () => {
  it('is never painted over a solid, and leaves the dark edge of its planks alone', () => {
    for (const clear of [false, true]) {
      for (let frames = 0; frames < 60; frames += 5) {
        for (const key of pixels(clear, frames).keys()) {
          const [x, y] = key.split(',').map(Number)
          const tile = tileAt(MAP, Math.floor(x / TILE), Math.floor(y / TILE))
          if (isSolid(tile)) throw new Error(`a solid at ${key}`)
          if (tile === '=' && y % TILE === 0) throw new Error(`the edge at ${key}`)
        }
      }
    }
  })

  it('uses scenery colours only, none of them a terrain colour', () => {
    const paint = new Set<string>(Object.values(MEADOW_PAINT))
    const solids = new Set<string>([INK.outline, ...Object.values(MEADOW_TERRAIN), ...Object.values(MEADOW_THEME.ink)])
    for (const clear of [false, true]) {
      for (const colour of new Set(pixels(clear).values())) {
        expect(paint.has(colour), colour).toBe(true)
        expect(solids.has(colour), colour).toBe(false)
      }
    }
  })

  it('shows the way up before it is clear: chevrons through the planks, over the head of Super Pip and beside him', () => {
    const { hatch } = WAY
    const pale = where(pixels(false), MEADOW_PAINT.fenceShade, hatch.fromCol, hatch.toCol + 1)
    const planks = hatch.row * TILE
    const floor = hatch.floorRow * TILE
    expect(pale.some(([, y]) => y < floor - 28 && y > planks), 'over his head').toBe(true)
    expect(pale.some(([x]) => Math.abs(x - WAY.col * TILE) > 8), 'beside him').toBe(true)
    expect(where(pixels(false), MEADOW_PAINT.path, hatch.fromCol, hatch.toCol + 1).some(([, y]) => y < planks), 'over the planks').toBe(true)
  })

  it('leads right in blue, and back left in red once the way is clear', () => {
    const { col, tiles } = WAY.trail
    const top = WAY.trail.floorRow * TILE - TILE
    const trail = (clear: boolean, colour: string): [number, number][] => where(pixels(clear), colour, col, col + tiles).filter(([, y]) => y >= top)
    expect(trail(false, MEADOW_PAINT.waterShade).length).toBeGreaterThan(100)
    expect(trail(false, MEADOW_PAINT.poppy)).toEqual([])
    expect(trail(true, MEADOW_PAINT.waterShade)).toEqual([])
    const red = trail(true, MEADOW_PAINT.poppy)
    expect(red.length).toBeGreaterThan(100)
    // It points left: the middle of the last chevron is ahead of its arms.
    const last = (row: number): number => Math.max(...red.filter(([, y]) => y === row).map(([x]) => x))
    const mid = WAY.trail.floorRow * TILE - 11
    expect(last(mid)).toBeLessThan(last(mid - 5))
    expect(last(mid)).toBeLessThan(last(mid + 5))
  })

  it('shows the next step, up on to the balcony, only once the way is clear', () => {
    const next = WAY.marks.find((mark) => mark.onlyClear)!
    const up = (clear: boolean): number[] =>
      where(pixels(clear), MEADOW_PAINT.poppy, next.col - 0.8, next.col + 0.8).map(([, y]) => y).filter((y) => y < next.floorRow * TILE)
    expect(up(false)).toEqual([])
    expect(Math.min(...up(true))).toBeLessThan(next.plankRow * TILE)
    expect(Math.max(...up(true))).toBeGreaterThan(next.plankRow * TILE + TILE)
  })

  it('stands still until the way is clear, then runs, and tells the two apart with reduced motion', () => {
    for (let frames = 0; frames < 60; frames += 5) expect(look(false, frames)).toBe(look(false))
    expect(look(true, 5)).not.toBe(look(true, 0))
    expect(look(true, 60), 'round to where it began').toBe(look(true, 0))
    expect(look(true)).not.toBe(look(false))
  })

  it('hangs the picture between the hatch and the bay, over the trail', () => {
    const bay = LEVEL_META.artKit.decor!.find((d) => d.kind === 'echobay')!
    const x = Math.round(WAY.picture.col * TILE)
    const y = Math.round(WAY.picture.row * TILE)
    expect(x).toBeGreaterThanOrEqual((WAY.hatch.toCol + 1) * TILE)
    expect(x + PICTURE_W).toBeLessThanOrEqual(bay.col * TILE)
    expect(y + PICTURE_H).toBeLessThanOrEqual(WAY.trail.floorRow * TILE - 16)
  })
})

describe('the guarded hatch as the world painter draws it', () => {
  type Rect = [number, number, number, number]
  function recorder(each: () => void = () => {}): { ctx: CanvasRenderingContext2D; reds: Rect[] } {
    const reds: Rect[] = []
    const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
    const ctx = new Proxy(target, {
      get(object, property) {
        if (property in object) return object[property as string]
        if (property === 'fillRect') {
          return (...rect: Rect): void => {
            each()
            if (object.fillStyle === MEADOW_PAINT.poppy) reds.push(rect)
          }
        }
        if (property === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
        return (): void => {}
      },
      set(object, property, value) {
        object[property as string] = value
        return true
      },
    })
    return { ctx: ctx as unknown as CanvasRenderingContext2D, reds }
  }

  beforeEach(() => {
    ;(globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => recorder().ctx }),
    }
  })

  /** The recorded run, stopped on the first frame on which the way is clear, or on the one before it. */
  function at(lit: boolean): SimState {
    const inputs = decodeInputs(RUN)
    const play = (steps: number): { sim: SimState; clear: number } => {
      const sim = createSim(MAP)
      for (let i = 0; i < steps; i++) {
        stepSim(sim, inputs[i])
        if (wayIsClear(WAY, sim.enemies.enemies, sim.field.echoes, sim.player)) return { sim, clear: i }
      }
      return { sim, clear: -1 }
    }
    const { sim, clear } = play(inputs.length)
    expect(clear).toBeGreaterThan(0)
    return lit ? sim : play(clear).sim
  }

  it('lights chevrons and trail together on that frame, and holds them still with reduced motion', () => {
    const painter = new WorldPainter(undefined, LEVEL_META.artKit)
    const drawn = (lit: boolean, frames: number, reducedMotion: boolean): Rect[] => {
      const { ctx, reds } = recorder()
      const sim = at(lit)
      const state = { ...worldStateOf(sim, sim.player.x, sim.player.y), frames }
      state.juice.reducedMotion = reducedMotion
      painter.draw(ctx, 480, 640, 140, state)
      // The board on the square has red of its own.
      return reds.filter(([x]) => x >= WAY.hatch.fromCol * TILE)
    }
    expect(drawn(false, 0, false)).toEqual([])
    const reds = drawn(true, 0, false)
    const low = WAY.trail.floorRow * TILE - TILE
    expect(reds.some(([, y]) => y >= low)).toBe(true)
    expect(reds.some(([, y]) => y < low)).toBe(true)
    expect(drawn(true, 25, false)).not.toEqual(reds)
    expect(drawn(true, 25, true)).toEqual(reds)
  })

  it('is not drawn at all where it is out of view, and whole as soon as an edge of it is in view', () => {
    const { guardedWay: _, ...bare } = LEVEL_META.artKit
    const [withWay, without] = [LEVEL_META.artKit, bare].map((kit) => new WorldPainter(undefined, kit))
    for (const lit of [false, true]) {
      const sim = at(lit)
      const painted = (camX: number, camY: number): number => {
        const count = (painter: WorldPainter): number => {
          let rects = 0
          const { ctx } = recorder(() => rects++)
          painter.draw(ctx, 480, camX, camY, { ...worldStateOf(sim, sim.player.x, sim.player.y), frames: 0 })
          return rects
        }
        return count(withWay) - count(without)
      }
      // Every pixel of it, lit or not: it comes into view as one piece.
      const all = [...pixels(false).keys(), ...Array.from({ length: 12 }, (_, i) => [...pixels(true, i * 5).keys()]).flat()].map((key) => key.split(',').map(Number))
      const xs = all.map(([x]) => x)
      const ys = all.map(([, y]) => y)
      const [left, right] = [Math.min(...xs), Math.max(...xs) + 1]
      const [top, bottom] = [Math.min(...ys), Math.max(...ys) + 1]
      // Two views that move with the hatch: it is well inside the one, and off the left edge of the other.
      const [inside, beyond] = [(HATCH.fromCol - 9) * TILE, (HATCH.fromCol + 19) * TILE]
      const whole = painted(inside, 140)
      expect(whole).toBeGreaterThan(100)
      for (const [camX, camY] of [[left - 479, 140], [right - 1, 140], [inside, top - VIEW_H + 1], [inside, bottom - 1]]) expect(painted(camX, camY), `in view at ${camX},${camY}`).toBe(whole)
      for (const [camX, camY] of [[0, 140], [left - 482, 140], [right + 2, 140], [beyond, 140], [inside, top - VIEW_H - 2], [inside, bottom + 2]]) expect(painted(camX, camY), `out of view at ${camX},${camY}`).toBe(0)
    }
  })
})
