// The wide-window rule: a room narrower than the view (1-B and 4-B are 24 columns, 384 px) bakes its
// own edge material out to the view's edge — through the normal tile painter, so masonry runs on and
// no inner outline is repeated — and the painted backdrop is never visible beside a wall that stops
// short. A level at least as wide as the view is drawn exactly as before.

import { beforeEach, describe, expect, it } from 'vitest'
import { artKitFor } from '../levels/art-kit.ts'
import { createSim } from '../game/sim.ts'
import { LEVEL_ROWS as BARON_ROWS } from '../levels/levelBaron.level.ts'
import { LEVEL_ROWS as FOUR_B_ROWS } from '../levels/level4-B.level.ts'
import { LEVEL_ROWS as MILL_ROWS } from '../levels/level1-4.level.ts'
import { parseLevel } from '../physics/tilemap.ts'
import { TILE } from '../physics/constants.ts'
import { paletteFor } from './art/palette.ts'
import { worldStateOf } from './preview.ts'
import { painterForLevel } from './painters.ts'
import { kitGrid, widePad } from './world.ts'

interface Blit {
  readonly img: unknown
  readonly sx: number | null
  readonly dx: number
  readonly dy: number
  readonly dw: number
  readonly dh: number
}

function makeContext(): { ctx: CanvasRenderingContext2D; blits: Blit[] } {
  const blits: Blit[] = []
  const target: Record<string, unknown> = { fillStyle: '', globalAlpha: 1 }
  const proxy = new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property as string]
      if (property === 'drawImage') {
        return (img: { width: number; height: number }, ...args: number[]): void => {
          if (args.length === 2) blits.push({ img, sx: null, dx: args[0]!, dy: args[1]!, dw: img.width, dh: img.height })
          else blits.push({ img, sx: args[0]!, dx: args[4]!, dy: args[5]!, dw: args[6]!, dh: args[7]! })
        }
      }
      if (property === 'createImageData') {
        return (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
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

/** The context the painter is drawing into this call: every canvas it creates reports the same one,
 * so the tiles baked into the level canvas are recorded beside the blits onto the screen. */
let recording: CanvasRenderingContext2D | null = null

class StubCanvas {
  width = 0
  height = 0
  getContext(): CanvasRenderingContext2D {
    return recording as CanvasRenderingContext2D
  }
}

beforeEach(() => {
  recording = null
  ;(globalThis as unknown as { document: unknown }).document = {
    createElement: (): StubCanvas => new StubCanvas(),
  }
})

function drawLevel(levelId: string, rows: readonly string[], viewW: number): Blit[] {
  const sim = createSim(parseLevel(rows))
  const state = worldStateOf(sim, sim.player.x, sim.player.y)
  const { ctx, blits } = makeContext()
  recording = ctx
  painterForLevel(levelId).draw(ctx, viewW, 0, 0, state)
  return blits
}

describe('widePad', () => {
  const baron = parseLevel(BARON_ROWS)

  it('is zero for a room at least as wide as the view, and for every wide level at any view', () => {
    expect(baron.cols * TILE).toBe(384)
    expect(widePad(baron, 384)).toBe(0)
    for (const viewW of [384, 412, 800]) {
      expect(widePad(parseLevel(MILL_ROWS), viewW), `1-4 at ${viewW}`).toBe(0)
    }
  })

  it('pads a 24-column room by enough columns to fill 412 and 800 px, plus one for the shake', () => {
    expect(widePad(baron, 412)).toBe(Math.ceil(412 / TILE) - 24 + 1)
    expect(widePad(baron, 412)).toBe(3)
    expect(widePad(baron, 800)).toBe(27)
    expect(widePad(parseLevel(FOUR_B_ROWS), 412)).toBe(3)
  })
})

describe('the padded kit grid', () => {
  const map = parseLevel(BARON_ROWS)
  const kit = artKitFor('1-B')!
  const palette = paletteFor('1-B')

  function colourAt(grid: { w: number; data: Uint8Array }, colours: readonly string[], x: number, y: number): string | undefined {
    const v = grid.data[y * grid.w + x]!
    return v === 0 ? undefined : colours[v]
  }

  for (const viewW of [412, 800]) {
    it(`1-B at ${viewW}: room pixels unchanged, no inner outline outside the room, masonry runs on`, () => {
      const pad = widePad(map, viewW)
      const plain = kitGrid(map, kit, palette)
      const padded = kitGrid(map, kit, palette, { left: pad, right: pad })
      expect(padded.grid.w).toBe((map.cols + pad * 2) * TILE)
      // Nothing inside the room changes.
      for (let y = 0; y < padded.grid.h; y++) {
        for (let x = 0; x < map.cols * TILE; x++) {
          expect(padded.grid.data[y * padded.grid.w + pad * TILE + x], `${x},${y}`).toBe(plain.grid.data[y * plain.grid.w + x])
        }
      }
      // The outline the room's wall wears on its inner face, read from the room's own grid.
      const outline = palette.outline
      const innerX = (map.cols - 1) * TILE
      expect(colourAt(plain.grid, plain.colours, innerX, 100)).toBe(outline)
      // No extra column repeats that dark inner line.
      for (let y = 0; y < padded.grid.h; y++) {
        for (let x = 0; x < pad * TILE; x++) {
          expect(colourAt(padded.grid, padded.colours, x, y), `left ${x},${y}`).not.toBe(outline)
        }
        for (let x = (pad + map.cols) * TILE; x < padded.grid.w; x++) {
          expect(colourAt(padded.grid, padded.colours, x, y), `right ${x},${y}`).not.toBe(outline)
        }
      }
      // The extra columns are not a copy of the edge column: the masonry runs on.
      let differ = 0
      let total = 0
      for (let y = 0; y < padded.grid.h; y++) {
        for (let lx = 0; lx < TILE; lx++) {
          const a = padded.grid.data[y * padded.grid.w + (pad + map.cols) * TILE + lx]
          const b = padded.grid.data[y * padded.grid.w + (pad + map.cols - 1) * TILE + lx]
          if (a !== b) differ += 1
          total += 1
        }
      }
      expect(differ / total).toBeGreaterThan(0.1)
    })
  }

  it('a brick floor with no wall at the edge continues as brick, not a repeated strip', () => {
    const floor = parseLevel(['........', '........', '........', '........', '########', '########'])
    const brickKit = {
      ...kit,
      stone: [],
      brick: [{ fromCol: 0, toCol: 7, fromRow: 4, toRow: 5 }],
      decor: [],
      windows: [],
      dials: [],
      cogs: [],
      horizon: kit.horizon,
    }
    const pad = 3
    const plain = kitGrid(floor, brickKit, palette)
    const padded = kitGrid(floor, brickKit, palette, { left: pad, right: pad })
    // The floor's brick continues past both edges, in the floor's own rows only.
    for (const col of [pad - 1, pad + floor.cols]) {
      for (let row = 4; row <= 5; row++) {
        for (let lx = 0; lx < TILE; lx++) {
          const px = col * TILE + lx
          const ink = colourAt(padded.grid, padded.colours, px, row * TILE + 8)
          expect(ink, `col ${col} row ${row}`).toBeDefined()
          expect(ink).not.toBe(palette.outline)
        }
      }
      for (let y = 0; y < 4 * TILE; y++) {
        for (let lx = 0; lx < TILE; lx++) expect(padded.grid.data[y * padded.grid.w + col * TILE + lx], `sky ${col},${y}`).toBe(0)
      }
    }
    // Not the edge column copied pixel for pixel.
    const edge = padded.grid.data
    let differ = 0
    for (let y = 4 * TILE; y < 6 * TILE; y++) {
      for (let lx = 0; lx < TILE; lx++) {
        if (edge[y * padded.grid.w + (pad + floor.cols) * TILE + lx] !== edge[y * padded.grid.w + (pad + floor.cols - 1) * TILE + lx]) differ += 1
      }
    }
    expect(differ).toBeGreaterThan(0)
    expect(plain.grid.w).toBe(floor.cols * TILE)
  })
})

describe('the painter draws the padded room for a narrow view', () => {
  for (const viewW of [412, 800]) {
    it(`1-B at ${viewW}: one padded canvas at its own offset, no source-crop of the room`, () => {
      const blits = drawLevel('1-B', BARON_ROWS, viewW)
      const pad = widePad(parseLevel(BARON_ROWS), viewW)
      const canvasBlit = blits.find((b) => b.sx === null && b.dw === (24 + pad * 2) * TILE)
      expect(canvasBlit).toBeDefined()
      expect(canvasBlit!.dx).toBe(-pad * TILE)
      expect(blits.filter((b) => b.img === canvasBlit!.img && b.sx !== null)).toEqual([])
    })

    it(`a plain-tile 24-column room at ${viewW}: bakes solid columns of its own material beside it`, () => {
      // The ox's room rows without a kit: the plain painter pads a room narrower than the view with
      // tiles of the room's own edge material, column by column.
      const blits = drawLevel('plain-room', FOUR_B_ROWS, viewW)
      const pad = widePad(parseLevel(FOUR_B_ROWS), viewW)
      const tiles = blits.filter((b) => b.img instanceof StubCanvas && b.dw === TILE && b.dh === TILE && b.sx === null)
      // In the padded canvas the left pad sits at 0.., the room at pad*TILE, the right pad past it;
      // the canvas itself is drawn at -pad*TILE.
      const xs = new Set(tiles.map((b) => b.dx))
      for (const x of [0, (pad - 1) * TILE, pad * TILE, (pad + 23) * TILE, (pad + 24) * TILE, (pad + 23 + pad) * TILE]) {
        expect(xs.has(x), `x ${x}`).toBe(true)
      }
      const canvas = blits.find((b) => b.sx === null && b.dw === (24 + pad * 2) * TILE)
      expect(canvas).toBeDefined()
      expect(canvas!.dx).toBe(-pad * TILE)
      expect(blits.filter((b) => b.img === canvas!.img && b.sx !== null)).toEqual([])
    })
  }

  it('a wide level is drawn exactly as before at 384, 412 and 800 px', () => {
    for (const viewW of [384, 412, 800]) {
      const blits = drawLevel('1-4', MILL_ROWS, viewW)
      const canvasBlit = blits.find((b) => b.sx === null && b.dw === 82 * TILE)
      expect(canvasBlit, `1-4 at ${viewW}`).toBeDefined()
      expect(Math.abs(canvasBlit!.dx)).toBe(0)
      expect(blits.filter((b) => b.img === canvasBlit!.img && b.sx !== null)).toEqual([])
    }
  })
})
