// The wide-window rule: a room narrower than the view (1-B and 4-B are 24 columns, 384 px) draws its
// own edge column out to the view's edge, so the backdrop is never visible beside a wall that stops
// short. A level wider than the view draws no column outside its map and stays the same to the pixel.

import { beforeEach, describe, expect, it } from 'vitest'
import { createSim } from '../game/sim.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { LEVEL_ROWS as FOUR_B_ROWS } from '../levels/level4-B.level.ts'
import { LEVEL_ROWS as MILL_ROWS } from '../levels/level1-4.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { worldStateOf } from './preview.ts'
import { painterForLevel } from './painters.ts'
import { edgeColumns } from './world.ts'

interface Blit {
  readonly img: unknown
  /** Destination box; a two-argument drawImage fills the canvas's own size. */
  readonly dx: number
  readonly dy: number
  readonly dw: number
  readonly dh: number
  /** Source column in pixels, or null for a whole-image blit. */
  readonly sx: number | null
}

function makeContext(): { ctx: CanvasRenderingContext2D; blits: Blit[] } {
  const blits: Blit[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, ...args: number[]): void => {
          if (args.length === 2) blits.push({ img, dx: args[0], dy: args[1], dw: img.width, dh: img.height, sx: null })
          else blits.push({ img, sx: args[0], dx: args[4], dy: args[5], dw: args[6], dh: args[7] })
        }
      }
      if (property === 'createImageData') {
        return (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
      }
      if (property === 'getImageData') {
        return (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
      }
      return (): void => {}
    },
    set(object, property, value) {
      object[property as string] = value
      return true
    },
  })
  return { ctx: proxy as unknown as CanvasRenderingContext2D, blits }
}

class StubCanvas {
  width = 0
  height = 0
  readonly context = makeContext().ctx
  getContext(): CanvasRenderingContext2D {
    return this.context
  }
}

beforeEach(() => {
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

/** The level's terrain canvas blits: the whole-map draw and any repeated edge columns. */
function terrainBlits(levelId: string, rows: readonly string[], viewW: number, camX = 0): Blit[] {
  const sim = createSim(parseLevel(rows))
  const state = worldStateOf(sim, sim.player.x, sim.player.y)
  const { ctx, blits } = makeContext()
  painterForLevel(levelId).draw(ctx, viewW, camX, 0, state)
  const mapW = rows[0]!.length * TILE
  const mapH = rows.length * TILE
  // The terrain canvas is the map's full size; the repeated columns are TILE-wide crops of that canvas.
  const img = blits.find((b) => b.sx === null && (b.img as { width: number; height: number }).width === mapW && (b.img as { height: number }).height === mapH)?.img
  return blits.filter((b) => b.img === img)
}

describe('edgeColumns', () => {
  const baron = parseLevel(BARON_ROWS)

  it('is empty when the room is at least as wide as the view', () => {
    expect(baron.cols * TILE).toBe(384)
    expect(edgeColumns(baron, 384, 0)).toEqual([])
    expect(edgeColumns(parseLevel(MILL_ROWS), 384, 0)).toEqual([])
    expect(edgeColumns(parseLevel(MILL_ROWS), 412, 0)).toEqual([])
    expect(edgeColumns(parseLevel(MILL_ROWS), 800, 0)).toEqual([])
  })

  it('repeats the right-hand edge column out to the view edge at 412 and 800 px', () => {
    expect(edgeColumns(baron, 412, 0)).toEqual([
      { srcCol: 23, dstCol: 24 },
      { srcCol: 23, dstCol: 25 },
    ])
    const wide = edgeColumns(baron, 800, 0)
    expect(wide).toHaveLength(Math.ceil(800 / TILE) - baron.cols)
    expect(wide[0]).toEqual({ srcCol: 23, dstCol: 24 })
    expect(wide.at(-1)).toEqual({ srcCol: 23, dstCol: Math.ceil(800 / TILE) - 1 })
    expect(wide.every((c) => c.srcCol === 23)).toBe(true)
  })

  it('repeats the left-hand edge column too when a view starts left of the map', () => {
    expect(edgeColumns(baron, 224, -16)).toEqual([{ srcCol: 0, dstCol: -1 }])
  })
})

describe('a narrow room in a wide window paints its own wall to the view edge', () => {
  for (const viewW of [384, 412, 800]) {
    it(`1-B at view width ${viewW}: the terrain canvas plus the repeated wall columns`, () => {
      const blits = terrainBlits('1-B', BARON_ROWS, viewW)
      const whole = blits.filter((b) => b.sx === null)
      expect(whole).toHaveLength(1)
      expect(whole[0]!.dw).toBe(24 * TILE)
      const repeats = blits.filter((b) => b.sx !== null)
      const expected = edgeColumns(parseLevel(BARON_ROWS), viewW, 0)
      expect(repeats.map((b) => b.dx)).toEqual(expected.map((c) => c.dstCol * TILE))
      expect(repeats.every((b) => b.sx === 23 * TILE && b.dw === TILE && b.dh === BARON_ROWS.length * TILE)).toBe(true)
      // The last repeated column reaches the view's edge.
      if (expected.length > 0) expect((repeats.at(-1)!.dx) + TILE).toBeGreaterThanOrEqual(viewW)
    })
  }

  it('4-B, also 24 columns, has the same rule', () => {
    const repeats = terrainBlits('4-B', FOUR_B_ROWS, 412).filter((b) => b.sx !== null)
    expect(repeats.map((b) => b.dx)).toEqual([24 * TILE, 25 * TILE])
    expect(repeats.every((b) => b.sx === 23 * TILE)).toBe(true)
  })
})

describe('a level wider than the view is drawn exactly as before', () => {
  for (const viewW of [384, 412, 800]) {
    it(`1-4 at view width ${viewW}: one whole-map blit and no repeated column`, () => {
      const blits = terrainBlits('1-4', MILL_ROWS, viewW)
      expect(blits.filter((b) => b.sx !== null)).toEqual([])
      expect(blits.filter((b) => b.sx === null)).toHaveLength(1)
    })
  }
})
